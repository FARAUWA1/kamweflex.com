import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { uploadBytesResumable } from 'firebase/storage';
import {
  FIREBASE_STORAGE_BUCKET,
  SUPER_ADMIN_EMAIL,
  auth,
  db,
  deleteStorageObjectByRef,
  extractStorageObjectPath,
  probeFirebaseStorageStatus,
  storage,
  storageGetBytes,
  storageGetDownloadURL,
  storageGetMetadata,
  storageRef,
  storageUploadBytes,
} from '../firebase';
import { TransferSpeedTracker } from '../utils/uploadHelpers';
import { resolveApiUrl } from '../utils/apiUrl';
import type {
  BackendStorageDiagnostics,
  BrokenMediaReference,
  DuplicateFileGroup,
  LinkedDbRecord,
  MediaReferenceAndCleanupAnalysis,
  StorageDeletionLogRecord,
  StorageFolderStat,
  StorageHealthCheckItem,
  StorageQuotaAlert,
  StorageRbacAssignment,
  StorageRoleLevel,
} from '../components/storage-center/storageTypes';
import {
  type CloudStorageObjectEntry,
  type CloudStorageUsageReport,
  SPARK_FREE_STORAGE_BYTES,
} from './storageMigrationService';

export function sanitizeBucketRelativePath(raw: string): string {
  const clean = (raw || '')
    .trim()
    .replace(/^gs:\/\/[^/]+\/+/, '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\\/g, '/');
  if (!clean) return '';
  const segments = clean
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && s !== '.' && s !== '..')
    .map((s) => s.replace(/[^a-zA-Z0-9._-]/g, '_'));
  return segments.join('/');
}

export function sanitizeFolderInputPath(raw: string): string {
  return sanitizeBucketRelativePath(raw);
}

export function extractParentFolder(fullPath: string): string {
  const idx = fullPath.lastIndexOf('/');
  return idx > 0 ? fullPath.slice(0, idx) : '';
}

export function inferMimeFromFileName(fileName: string, fallback = 'application/octet-stream'): string {
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.flac')) return 'audio/flac';
  if (lower.endsWith('.ogg') || lower.endsWith('.opus')) return 'audio/ogg';
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.txt') || lower.endsWith('.lrc') || lower.endsWith('.srt') || lower.endsWith('.json')) {
    return 'text/plain';
  }
  return fallback;
}

export function isSupportedUploadFile(file: File): { valid: boolean; reason?: string; mimeType: string } {
  const lower = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  if (file.size <= 0) {
    return { valid: false, reason: 'File is 0 bytes (empty).', mimeType: mime || 'application/octet-stream' };
  }
  if (
    lower.endsWith('.svg') ||
    lower.endsWith('.html') ||
    lower.endsWith('.htm') ||
    lower.endsWith('.js') ||
    lower.endsWith('.exe') ||
    mime.includes('svg') ||
    mime.includes('html') ||
    mime.includes('javascript')
  ) {
    return { valid: false, reason: 'Executable or active script/SVG files are blocked for security.', mimeType: mime };
  }
  if (file.size > 150 * 1024 * 1024) {
    return { valid: false, reason: 'File exceeds the 150 MB per-object limit enforced by storage.rules.', mimeType: mime };
  }
  return { valid: true, mimeType: mime || inferMimeFromFileName(file.name) };
}

// ---------------------------------------------------------------------------
// Authenticated Backend Storage Control Requests
// ---------------------------------------------------------------------------

async function getBearerHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with an authorized administrator account first.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export async function fetchBackendStorageDiagnostics(): Promise<BackendStorageDiagnostics> {
  const headers = await getBearerHeaders();
  const resp = await fetch(resolveApiUrl('/api/admin/storage/diagnostics'), { headers });
  const json = (await resp.json()) as BackendStorageDiagnostics & { error?: string };
  if (!resp.ok) {
    throw new Error(json.error || `Diagnostics failed (HTTP ${resp.status}).`);
  }
  return json;
}

export async function runBackendStorageHealthCheck(): Promise<{
  checkedAt: string;
  bucketProvisioned: boolean;
  checks: StorageHealthCheckItem[];
  bucketMetadata: BackendStorageDiagnostics['bucketMetadata'];
}> {
  const headers = await getBearerHeaders();
  const resp = await fetch(resolveApiUrl('/api/admin/storage/health-check'), {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json.error || `Health check failed (HTTP ${resp.status}).`);
  }
  return json;
}

export async function requestSignedObjectUrl(
  objectPath: string,
  expiresMinutes = 15
): Promise<{
  signedUrlSupported: boolean;
  signedUrl?: string;
  expiresAtIso?: string;
  reason?: string;
}> {
  const headers = await getBearerHeaders();
  const resp = await fetch(resolveApiUrl('/api/admin/storage/signed-url'), {
    method: 'POST',
    headers,
    body: JSON.stringify({ objectPath, expiresMinutes }),
  });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json.error || `Signed URL request failed (HTTP ${resp.status}).`);
  }
  return json;
}

// ---------------------------------------------------------------------------
// Audit Logging & Recovery Ledger (Firestore)
// ---------------------------------------------------------------------------

export async function recordStorageAuditEvent(action: string, details: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const logId = `audit_stg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      id: logId,
      actorId: user.uid,
      actorName: (user.displayName || user.email || 'KamweFlex Admin').slice(0, 118),
      action: action.slice(0, 155),
      details: details.slice(0, 990),
      adminAclUids: [user.uid],
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not write auditLog for storage action:', err);
  }
}

export async function logStorageDeletionRecord(params: {
  objectPath: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  md5Hash?: string;
  deletionSource: StorageDeletionLogRecord['deletionSource'];
  linkedDocsSummary?: string;
  versioningActive: boolean;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = `del_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const deletedAtIso = new Date().toISOString();
  try {
    await setDoc(doc(db, 'storageDeletionLogs', id), {
      id,
      objectPath: params.objectPath.slice(0, 1000),
      fileName: (params.fileName || 'object').slice(0, 250),
      bucket: FIREBASE_STORAGE_BUCKET || 'kamweflex-bf4ae.firebasestorage.app',
      contentType: (params.contentType || 'application/octet-stream').slice(0, 115),
      sizeBytes: Math.max(0, Math.round(params.sizeBytes || 0)),
      ...(params.md5Hash ? { md5Hash: params.md5Hash.slice(0, 120) } : {}),
      deletionSource: params.deletionSource,
      actorUid: user.uid,
      actorEmail: (user.email || SUPER_ADMIN_EMAIL).slice(0, 190),
      ...(params.linkedDocsSummary
        ? { linkedDocsSummary: params.linkedDocsSummary.slice(0, 480) }
        : {}),
      versioningActive: Boolean(params.versioningActive),
      deletedAtIso,
      adminAclUids: [user.uid],
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not write storageDeletionLogs entry:', err);
  }
}

export async function fetchStorageDeletionLogs(maxRows = 100): Promise<StorageDeletionLogRecord[]> {
  try {
    const q = query(
      collection(db, 'storageDeletionLogs'),
      orderBy('createdAt', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data() as Record<string, unknown>;
      return {
        id: String(x.id || d.id),
        objectPath: String(x.objectPath || ''),
        fileName: String(x.fileName || ''),
        bucket: String(x.bucket || FIREBASE_STORAGE_BUCKET),
        contentType: String(x.contentType || 'application/octet-stream'),
        sizeBytes: Number(x.sizeBytes || 0),
        md5Hash: typeof x.md5Hash === 'string' ? x.md5Hash : undefined,
        deletionSource: (x.deletionSource as StorageDeletionLogRecord['deletionSource']) || 'bucket_manager',
        actorUid: String(x.actorUid || ''),
        actorEmail: String(x.actorEmail || ''),
        linkedDocsSummary: typeof x.linkedDocsSummary === 'string' ? x.linkedDocsSummary : undefined,
        versioningActive: Boolean(x.versioningActive),
        deletedAtIso: String(x.deletedAtIso || ''),
      };
    });
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Storage RBAC Management
// ---------------------------------------------------------------------------

export async function fetchStorageRbacRoles(): Promise<StorageRbacAssignment[]> {
  try {
    const snap = await getDocs(collection(db, 'storageRbacRoles'));
    return snap.docs.map((d) => {
      const x = d.data() as Record<string, unknown>;
      return {
        uid: String(x.uid || d.id),
        email: String(x.email || ''),
        displayName: String(x.displayName || 'Admin'),
        storageRole: (x.storageRole as StorageRoleLevel) || 'read_only_admin',
        assignedByUid: String(x.assignedByUid || ''),
        updatedAtIso: String(x.updatedAtIso || ''),
      };
    });
  } catch {
    return [];
  }
}

export async function upsertStorageRbacRole(params: {
  uid: string;
  email: string;
  displayName: string;
  storageRole: StorageRoleLevel;
}): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Authentication required.');
  const nowIso = new Date().toISOString();
  const docRef = doc(db, 'storageRbacRoles', params.uid);
  const existing = await getDoc(docRef);
  await setDoc(
    docRef,
    {
      uid: params.uid,
      email: params.email.slice(0, 190),
      displayName: params.displayName.slice(0, 118),
      storageRole: params.storageRole,
      assignedByUid: actor.uid,
      updatedAtIso: nowIso,
      adminAclUids: [actor.uid, params.uid].filter((v, i, arr) => arr.indexOf(v) === i),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  await recordStorageAuditEvent(
    'STORAGE_RBAC_UPDATED',
    `Assigned ${params.storageRole} on Cloud Storage Control Center to ${params.email} (${params.uid}).`
  );
}

export async function deleteStorageRbacRole(uid: string, email: string): Promise<void> {
  await deleteDoc(doc(db, 'storageRbacRoles', uid));
  await recordStorageAuditEvent(
    'STORAGE_RBAC_REVOKED',
    `Revoked custom Cloud Storage Control Center role for ${email} (${uid}).`
  );
}

// ---------------------------------------------------------------------------
// Direct Bucket Operations (Upload, Create Folder, Copy, Rename/Move, Replace, Delete)
// ---------------------------------------------------------------------------

export async function uploadDirectFileToBucketPath(options: {
  file: File;
  folderPath: string;
  customFileName?: string;
  signal?: AbortSignal;
  onProgress?: (info: {
    bytesTransferred: number;
    totalBytes: number;
    percent: number;
    speedBytesPerSec: number;
    etaSeconds: number | null;
  }) => void;
}): Promise<{
  objectPath: string;
  storagePath: string;
  downloadUrl: string;
  sizeBytes: number;
  contentType: string;
  md5Hash?: string;
}> {
  const { file, folderPath, customFileName, signal, onProgress } = options;
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required before uploading to the bucket.');

  const probe = await probeFirebaseStorageStatus(true);
  if (!probe.available) {
    throw new Error(probe.message);
  }

  const check = isSupportedUploadFile(file);
  if (!check.valid) {
    throw new Error(check.reason || 'Unsupported file.');
  }

  const cleanFolder = sanitizeFolderInputPath(folderPath);
  const cleanName = sanitizeBucketRelativePath(customFileName || file.name)
    .split('/')
    .pop() || `upload_${Date.now()}`;
  const objectPath = cleanFolder ? `${cleanFolder}/${cleanName}` : cleanName;
  const refObj = storageRef(storage, objectPath);

  const snapshot = await new Promise<ReturnType<typeof uploadBytesResumable>['snapshot']>(
    (resolve, reject) => {
      const task = uploadBytesResumable(refObj, file, {
        contentType: check.mimeType,
        cacheControl: 'public, max-age=31536000, immutable',
        customMetadata: {
          originalFileName: file.name.slice(0, 180),
          uploadedBy: user.uid,
          uploadedByEmail: (user.email || '').slice(0, 120),
          uploadedVia: 'storage_control_center',
        },
      });

      const speedTracker = new TransferSpeedTracker(0);
      const onAbort = () => task.cancel();
      signal?.addEventListener('abort', onAbort, { once: true });

      task.on(
        'state_changed',
        (snap) => {
          const total = snap.totalBytes || file.size;
          const { speedBytesPerSec, etaSeconds } = speedTracker.update(snap.bytesTransferred, total);
          const percent = total > 0 ? Math.min(99, Math.round((snap.bytesTransferred / total) * 99)) : 0;
          onProgress?.({
            bytesTransferred: snap.bytesTransferred,
            totalBytes: total,
            percent,
            speedBytesPerSec,
            etaSeconds,
          });
        },
        (err) => {
          signal?.removeEventListener('abort', onAbort);
          reject(err);
        },
        () => {
          signal?.removeEventListener('abort', onAbort);
          resolve(task.snapshot);
        }
      );
    }
  );

  const [meta, downloadUrl] = await Promise.all([
    storageGetMetadata(snapshot.ref),
    storageGetDownloadURL(snapshot.ref),
  ]);

  onProgress?.({
    bytesTransferred: Number(meta.size || file.size),
    totalBytes: Number(meta.size || file.size),
    percent: 100,
    speedBytesPerSec: 0,
    etaSeconds: 0,
  });

  await recordStorageAuditEvent(
    'BUCKET_FILE_UPLOADED',
    `Uploaded "${objectPath}" (${meta.size} bytes) to ${FIREBASE_STORAGE_BUCKET}.`
  );

  return {
    objectPath,
    storagePath: `gs://${FIREBASE_STORAGE_BUCKET}/${objectPath}`,
    downloadUrl,
    sizeBytes: Number(meta.size || file.size),
    contentType: meta.contentType || check.mimeType,
    md5Hash: meta.md5Hash,
  };
}

export async function createBucketFolderMarker(folderPath: string): Promise<string> {
  const cleanFolder = sanitizeFolderInputPath(folderPath);
  if (!cleanFolder) {
    throw new Error('Enter a valid folder name or path (letters, numbers, -, _, /).');
  }
  const probe = await probeFirebaseStorageStatus(true);
  if (!probe.available) throw new Error(probe.message);

  const user = auth.currentUser;
  const markerPath = `${cleanFolder}/.keep`;
  await storageUploadBytes(
    storageRef(storage, markerPath),
    new TextEncoder().encode(`KamweFlex bucket folder marker created ${new Date().toISOString()}\n`),
    {
      contentType: 'text/plain',
      customMetadata: {
        folderMarker: 'true',
        createdBy: user?.email || user?.uid || 'super_admin',
      },
    }
  );
  await recordStorageAuditEvent('BUCKET_FOLDER_CREATED', `Created folder "${cleanFolder}/" in ${FIREBASE_STORAGE_BUCKET}.`);
  return cleanFolder;
}

export async function copyBucketObject(
  sourcePath: string,
  destinationPath: string
): Promise<{ objectPath: string; downloadUrl: string; sizeBytes: number }> {
  const cleanSrc = sanitizeBucketRelativePath(sourcePath);
  const cleanDest = sanitizeBucketRelativePath(destinationPath);
  if (!cleanSrc || !cleanDest) throw new Error('Source and destination paths are required.');
  if (cleanSrc === cleanDest) throw new Error('Destination path must be different from source path.');

  const srcRef = storageRef(storage, cleanSrc);
  const [srcMeta, rawBytes] = await Promise.all([
    storageGetMetadata(srcRef),
    storageGetBytes(srcRef),
  ]);

  const destRef = storageRef(storage, cleanDest);
  await storageUploadBytes(destRef, new Uint8Array(rawBytes), {
    contentType: srcMeta.contentType || inferMimeFromFileName(cleanDest),
    cacheControl: srcMeta.cacheControl || 'public, max-age=31536000, immutable',
    customMetadata: {
      ...(srcMeta.customMetadata || {}),
      copiedFrom: cleanSrc.slice(0, 200),
      copiedAt: new Date().toISOString(),
    },
  });

  const [destMeta, downloadUrl] = await Promise.all([
    storageGetMetadata(destRef),
    storageGetDownloadURL(destRef),
  ]);

  await recordStorageAuditEvent(
    'BUCKET_FILE_COPIED',
    `Copied "${cleanSrc}" to "${cleanDest}" (${destMeta.size} bytes).`
  );

  return {
    objectPath: cleanDest,
    downloadUrl,
    sizeBytes: Number(destMeta.size || rawBytes.byteLength),
  };
}

async function updateFirestoreRefsAfterPathChange(params: {
  oldObjectPath: string;
  newObjectPath: string;
  newDownloadUrl: string;
  newFileName: string;
  linkedDocs: LinkedDbRecord[];
}): Promise<number> {
  const { oldObjectPath, newObjectPath, newDownloadUrl, newFileName, linkedDocs } = params;
  const newStorageUri = `gs://${FIREBASE_STORAGE_BUCKET}/${newObjectPath}`;
  let updatedCount = 0;

  // Group updates by collection/docId
  const byDoc = new Map<string, LinkedDbRecord[]>();
  for (const l of linkedDocs) {
    if (l.collectionName === 'mediaFiles') continue;
    const key = `${l.collectionName}/${l.docId}`;
    const arr = byDoc.get(key) || [];
    arr.push(l);
    byDoc.set(key, arr);
  }

  for (const [, refs] of byDoc.entries()) {
    const first = refs[0];
    const docRef = doc(db, first.collectionName, first.docId);

    if (first.collectionName === 'tracks') {
      const snap = await getDoc(docRef);
      if (!snap.exists()) continue;
      const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      for (const r of refs) {
        if (r.role === 'cover') {
          patch[r.fieldPath] = newDownloadUrl.slice(0, 4800);
          patch.coverStoragePath = newStorageUri.slice(0, 1450);
          patch.coverFileName = newFileName.slice(0, 250);
        } else {
          patch[r.fieldPath] = newDownloadUrl.slice(0, 1450);
          patch.storagePath = newStorageUri.slice(0, 1450);
          patch.fileName = newFileName.slice(0, 250);
        }
      }
      await updateDoc(docRef, patch);
      updatedCount++;
    } else if (first.collectionName === 'users') {
      await updateDoc(docRef, {
        avatarUrl: newDownloadUrl.slice(0, 4800),
        updatedAt: serverTimestamp(),
      });
      updatedCount++;
    } else if (first.collectionName === 'docArticles') {
      const snap = await getDoc(docRef);
      if (!snap.exists()) continue;
      const data = snap.data() as { screenshots?: Array<Record<string, unknown>> };
      if (!Array.isArray(data.screenshots)) continue;
      const screenshots = data.screenshots.map((shot, idx) => {
        const hit = refs.some((r) => r.arrayIndex === idx);
        return hit ? { ...shot, src: newDownloadUrl.slice(0, 4800) } : shot;
      });
      await updateDoc(docRef, { screenshots, updatedAt: serverTimestamp() });
      updatedCount++;
    } else if (first.collectionName === 'mediaRepairRequests') {
      const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      for (const r of refs) {
        patch[r.fieldPath] = newDownloadUrl.slice(0, 4800);
        if (r.storagePathField) patch[r.storagePathField] = newStorageUri.slice(0, 490);
      }
      await updateDoc(docRef, patch);
      updatedCount++;
    }
  }

  void oldObjectPath;
  return updatedCount;
}

export async function renameOrMoveBucketObject(params: {
  sourcePath: string;
  destinationPath: string;
  linkedDocs: LinkedDbRecord[];
}): Promise<{ newObjectPath: string; newDownloadUrl: string; updatedDbDocsCount: number }> {
  const cleanSrc = sanitizeBucketRelativePath(params.sourcePath);
  const cleanDest = sanitizeBucketRelativePath(params.destinationPath);
  if (!cleanSrc || !cleanDest) throw new Error('Source and destination paths must not be empty.');
  if (cleanSrc === cleanDest) throw new Error('New path is unchanged.');

  const copied = await copyBucketObject(cleanSrc, cleanDest);
  const newFileName = cleanDest.split('/').pop() || cleanDest;

  const updatedDbDocsCount = await updateFirestoreRefsAfterPathChange({
    oldObjectPath: cleanSrc,
    newObjectPath: cleanDest,
    newDownloadUrl: copied.downloadUrl,
    newFileName,
    linkedDocs: params.linkedDocs,
  });

  await deleteStorageObjectByRef(cleanSrc);
  await recordStorageAuditEvent(
    'BUCKET_FILE_MOVED_OR_RENAMED',
    `Moved "${cleanSrc}" -> "${cleanDest}" and updated ${updatedDbDocsCount} Firestore document(s).`
  );

  return {
    newObjectPath: cleanDest,
    newDownloadUrl: copied.downloadUrl,
    updatedDbDocsCount,
  };
}

export async function replaceBucketObjectPreservingRefs(params: {
  existingObjectPath: string;
  newFile: File;
  linkedDocs: LinkedDbRecord[];
  onProgress?: (pct: number) => void;
}): Promise<{ downloadUrl: string; sizeBytes: number; updatedDbDocsCount: number }> {
  const cleanPath = sanitizeBucketRelativePath(params.existingObjectPath);
  if (!cleanPath) throw new Error('Invalid target object path.');
  const folder = extractParentFolder(cleanPath);
  const fileName = cleanPath.split('/').pop() || params.newFile.name;

  const uploaded = await uploadDirectFileToBucketPath({
    file: params.newFile,
    folderPath: folder,
    customFileName: fileName,
    onProgress: (info) => params.onProgress?.(info.percent),
  });

  const updatedDbDocsCount = await updateFirestoreRefsAfterPathChange({
    oldObjectPath: cleanPath,
    newObjectPath: cleanPath,
    newDownloadUrl: uploaded.downloadUrl,
    newFileName: fileName,
    linkedDocs: params.linkedDocs,
  });

  await recordStorageAuditEvent(
    'BUCKET_FILE_REPLACED',
    `Replaced "${cleanPath}" with ${params.newFile.name} (${uploaded.sizeBytes} bytes); refreshed ${updatedDbDocsCount} DB record(s).`
  );

  return {
    downloadUrl: uploaded.downloadUrl,
    sizeBytes: uploaded.sizeBytes,
    updatedDbDocsCount,
  };
}

export async function deleteBucketObjectWithHistory(params: {
  entry: CloudStorageObjectEntry;
  linkedDocs: LinkedDbRecord[];
  deletionSource: StorageDeletionLogRecord['deletionSource'];
  versioningActive: boolean;
}): Promise<{ deleted: boolean; reason?: string }> {
  const { entry, linkedDocs, deletionSource, versioningActive } = params;
  const res = await deleteStorageObjectByRef(entry.fullPath);
  if (!res.deleted && res.reason !== 'object_not_found') {
    return { deleted: false, reason: res.reason || 'Delete denied.' };
  }

  const linkedSummary =
    linkedDocs.length > 0
      ? linkedDocs.map((l) => `${l.collectionName}/${l.docId}`).join(', ')
      : 'No linked Firestore documents';

  await logStorageDeletionRecord({
    objectPath: entry.fullPath,
    fileName: entry.name,
    contentType: entry.contentType,
    sizeBytes: entry.sizeBytes,
    md5Hash: entry.md5Hash,
    deletionSource,
    linkedDocsSummary: linkedSummary,
    versioningActive,
  });

  await recordStorageAuditEvent(
    'BUCKET_FILE_DELETED',
    `Deleted "${entry.fullPath}" (${entry.sizeBytes} bytes) via ${deletionSource}.`
  );

  return { deleted: true };
}

// ---------------------------------------------------------------------------
// Media Library Integration & Cleanup Assistant (Cross-referencing GCS vs Firestore)
// ---------------------------------------------------------------------------

export async function analyzeMediaReferencesAndCleanup(
  bucketFiles: CloudStorageObjectEntry[]
): Promise<MediaReferenceAndCleanupAnalysis> {
  const linkedDocsByPath: Record<string, LinkedDbRecord[]> = {};
  const brokenDbReferences: BrokenMediaReference[] = [];
  const bucketPathSet = new Set(bucketFiles.map((f) => f.fullPath));
  const bucketHasRealInventory = bucketFiles.length > 0;

  const linkPath = (rawUrlOrPath: string, rec: LinkedDbRecord) => {
    const objPath = extractStorageObjectPath(rawUrlOrPath);
    if (!objPath) return;
    if (!linkedDocsByPath[objPath]) linkedDocsByPath[objPath] = [];
    const exists = linkedDocsByPath[objPath].some(
      (x) =>
        x.collectionName === rec.collectionName &&
        x.docId === rec.docId &&
        x.fieldPath === rec.fieldPath &&
        x.arrayIndex === rec.arrayIndex
    );
    if (!exists) linkedDocsByPath[objPath].push(rec);
  };

  const inspectRef = (
    collectionName: BrokenMediaReference['collectionName'],
    docId: string,
    label: string,
    fieldPath: string,
    rawVal: string,
    role: BrokenMediaReference['role'],
    storagePathField?: string,
    rawStoragePath?: string
  ) => {
    const cleanVal = (rawVal || '').trim();
    const cleanSp = (rawStoragePath || '').trim();
    if (!cleanVal && !cleanSp) return;

    if (cleanVal) linkPath(cleanVal, { collectionName, docId, titleOrName: label, fieldPath, storagePathField, currentUrl: cleanVal, role });
    if (cleanSp) linkPath(cleanSp, { collectionName, docId, titleOrName: label, fieldPath, storagePathField, currentUrl: cleanVal || cleanSp, role });

    if (cleanVal.startsWith('/uploads/')) {
      brokenDbReferences.push({
        id: `${collectionName}_${docId}_${fieldPath}`,
        collectionName,
        docId,
        label,
        fieldPath,
        storagePathField,
        brokenRef: cleanVal,
        reason: 'Legacy ephemeral /uploads/ path (breaks on server restarts — migrate or replace with Cloud Storage file).',
        role,
      });
      return;
    }

    const objPath = extractStorageObjectPath(cleanSp || cleanVal);
    if (objPath && bucketHasRealInventory && !bucketPathSet.has(objPath)) {
      brokenDbReferences.push({
        id: `${collectionName}_${docId}_${fieldPath}`,
        collectionName,
        docId,
        label,
        fieldPath,
        storagePathField,
        brokenRef: cleanSp || cleanVal,
        reason: `Target Cloud Storage object "${objPath}" was not found in "${FIREBASE_STORAGE_BUCKET}".`,
        role,
      });
    }
  };

  // Scan tracks
  try {
    const snap = await getDocs(collection(db, 'tracks'));
    for (const d of snap.docs) {
      const t = d.data() as Record<string, unknown>;
      const title = `${String(t.title || d.id)} — ${String(t.artistName || 'Unknown')}`;
      const mediaRole: 'audio' | 'video' = t.mediaType === 'video' ? 'video' : 'audio';
      inspectRef('tracks', d.id, title, 'audioUrl', String(t.audioUrl || ''), mediaRole, 'storagePath', String(t.storagePath || ''));
      if (t.videoUrl) inspectRef('tracks', d.id, title, 'videoUrl', String(t.videoUrl), 'video', 'storagePath', String(t.storagePath || ''));
      if (t.coverUrl) inspectRef('tracks', d.id, title, 'coverUrl', String(t.coverUrl), 'cover', 'coverStoragePath', String(t.coverStoragePath || ''));
    }
  } catch {
    // ignore
  }

  // Scan users (avatars)
  try {
    const snap = await getDocs(collection(db, 'users'));
    for (const d of snap.docs) {
      const u = d.data() as Record<string, unknown>;
      if (u.avatarUrl) {
        inspectRef(
          'users',
          d.id,
          String(u.stageName || u.displayName || d.id),
          'avatarUrl',
          String(u.avatarUrl),
          'avatar'
        );
      }
    }
  } catch {
    // ignore
  }

  // Scan docArticles screenshots
  try {
    const snap = await getDocs(collection(db, 'docArticles'));
    for (const d of snap.docs) {
      const art = d.data() as Record<string, unknown>;
      const shots = Array.isArray(art.screenshots) ? art.screenshots : [];
      shots.forEach((shot, idx) => {
        const src = String((shot as { src?: string } | undefined)?.src || '');
        if (!src) return;
        const objPath = extractStorageObjectPath(src);
        if (objPath) {
          if (!linkedDocsByPath[objPath]) linkedDocsByPath[objPath] = [];
          linkedDocsByPath[objPath].push({
            collectionName: 'docArticles',
            docId: d.id,
            titleOrName: String(art.title || d.id),
            fieldPath: 'screenshots',
            currentUrl: src,
            role: 'doc',
            arrayIndex: idx,
          });
        }
      });
    }
  } catch {
    // ignore
  }

  // Scan mediaFiles for migrated refs
  try {
    const snap = await getDocs(collection(db, 'mediaFiles'));
    for (const d of snap.docs) {
      const m = d.data() as Record<string, unknown>;
      const migPath = String(m.migratedToStoragePath || '');
      if (migPath) {
        linkPath(migPath, {
          collectionName: 'mediaFiles',
          docId: d.id,
          titleOrName: String(m.fileName || d.id),
          fieldPath: 'migratedToStoragePath',
          currentUrl: String(m.migratedDownloadUrl || migPath),
          role: 'vault',
        });
      }
    }
  } catch {
    // ignore
  }

  // Orphans: real bucket objects not referenced by any DB doc (excluding folder markers .keep)
  const orphanedBucketFiles = bucketFiles.filter(
    (f) => f.name !== '.keep' && (!linkedDocsByPath[f.fullPath] || linkedDocsByPath[f.fullPath].length === 0)
  );

  // Duplicate groups: real MD5 hash matches with >= 2 files
  const byMd5 = new Map<string, CloudStorageObjectEntry[]>();
  for (const f of bucketFiles) {
    if (!f.md5Hash || f.name === '.keep' || f.sizeBytes <= 0) continue;
    const arr = byMd5.get(f.md5Hash) || [];
    arr.push(f);
    byMd5.set(f.md5Hash, arr);
  }
  const duplicateGroups: DuplicateFileGroup[] = [];
  for (const [md5Hash, group] of byMd5.entries()) {
    if (group.length > 1) {
      const wastedBytes = (group.length - 1) * group[0].sizeBytes;
      duplicateGroups.push({
        md5Hash,
        sizeBytes: group[0].sizeBytes,
        wastedBytes,
        files: group,
      });
    }
  }
  duplicateGroups.sort((a, b) => b.wastedBytes - a.wastedBytes);

  // Temporary / zero-byte / stale temp files
  const tempOrIncompleteFiles = bucketFiles.filter(
    (f) =>
      f.name !== '.keep' &&
      (f.sizeBytes === 0 ||
        f.fullPath.startsWith('tmp/') ||
        f.fullPath.startsWith('temp/') ||
        f.name.endsWith('.tmp') ||
        f.name.endsWith('.part'))
  );

  const orphanBytes = orphanedBucketFiles.reduce((s, f) => s + f.sizeBytes, 0);
  const dupBytes = duplicateGroups.reduce((s, g) => s + g.wastedBytes, 0);
  const tempBytes = tempOrIncompleteFiles.reduce((s, f) => s + f.sizeBytes, 0);

  return {
    analyzedAt: new Date().toISOString(),
    linkedDocsByPath,
    orphanedBucketFiles,
    duplicateGroups,
    tempOrIncompleteFiles,
    brokenDbReferences,
    potentialReclaimableBytes: orphanBytes + dupBytes + tempBytes,
  };
}

// ---------------------------------------------------------------------------
// Analytics, Folder Breakdown, Quota Alerts & CSV Exports
// ---------------------------------------------------------------------------

export function computeFolderStats(files: CloudStorageObjectEntry[]): StorageFolderStat[] {
  const groups = new Map<string, StorageFolderStat>();
  for (const f of files) {
    if (f.name === '.keep') continue;
    const parts = f.fullPath.split('/');
    const topFolder =
      parts.length >= 2 && parts[0] === 'media'
        ? `media/${parts[1]}`
        : parts.length >= 2
        ? parts[0]
        : '(root)';
    const cur = groups.get(topFolder) || {
      folder: topFolder,
      label: topFolder === '(root)' ? '/ (Root)' : `${topFolder}/`,
      fileCount: 0,
      bytes: 0,
    };
    cur.fileCount += 1;
    cur.bytes += f.sizeBytes;
    groups.set(topFolder, cur);
  }
  return Array.from(groups.values()).sort((a, b) => b.bytes - a.bytes);
}

export function buildUploadTimelineSeries(
  files: CloudStorageObjectEntry[],
  granularity: 'daily' | 'weekly' | 'monthly'
): Array<{ period: string; uploads: number; megabytes: number }> {
  const buckets = new Map<string, { uploads: number; bytes: number }>();
  for (const f of files) {
    if (f.name === '.keep') continue;
    const iso = f.timeCreated || f.updatedAt;
    if (!iso) continue;
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) continue;

    let key = '';
    if (granularity === 'daily') {
      key = dt.toISOString().slice(0, 10);
    } else if (granularity === 'monthly') {
      key = dt.toISOString().slice(0, 7);
    } else {
      const startOfWeek = new Date(dt);
      const day = startOfWeek.getUTCDay();
      startOfWeek.setUTCDate(startOfWeek.getUTCDate() - day);
      key = `Wk ${startOfWeek.toISOString().slice(0, 10)}`;
    }
    const cur = buckets.get(key) || { uploads: 0, bytes: 0 };
    cur.uploads += 1;
    cur.bytes += f.sizeBytes;
    buckets.set(key, cur);
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-14)
    .map(([period, val]) => ({
      period,
      uploads: val.uploads,
      megabytes: Number((val.bytes / (1024 * 1024)).toFixed(2)),
    }));
}

export function buildStorageAlerts(params: {
  usageReport: CloudStorageUsageReport | null;
  diagnostics: BackendStorageDiagnostics | null;
  failedUploadsCount: number;
  brokenRefsCount: number;
  orphansCount: number;
}): StorageQuotaAlert[] {
  const alerts: StorageQuotaAlert[] = [];
  const { usageReport, diagnostics, failedUploadsCount, brokenRefsCount, orphansCount } = params;

  if (usageReport && !usageReport.health.available) {
    alerts.push({
      id: 'bucket_not_ready',
      severity: usageReport.health.state === 'not_initialized' ? 'warning' : 'critical',
      title:
        usageReport.health.state === 'not_initialized'
          ? 'Bucket Not Activated Yet (HTTP 404)'
          : 'Bucket CORS / Network Attention Needed',
      message: usageReport.health.message,
      actionTab: 'health',
    });
  }

  if (diagnostics && diagnostics.bucketProvisioned && diagnostics.corsConfigured === false) {
    alerts.push({
      id: 'cors_missing',
      severity: 'warning',
      title: 'Bucket CORS Rules Empty',
      message:
        'Browser streaming, PDF previewing, and direct multi-part uploads may hit CORS errors until cors.json is applied.',
      actionTab: 'config',
    });
  }

  const pct = usageReport?.usedPercentOfFreeTier ?? 0;
  if (pct >= 100) {
    alerts.push({
      id: 'quota_100',
      severity: 'critical',
      title: '100% of 5.00 GB Spark Free Quota Reached',
      message: 'Upgrade to Firebase Blaze (Pay-as-you-go) or remove unused files in Cleanup Assistant.',
      actionTab: 'cleanup',
    });
  } else if (pct >= 95) {
    alerts.push({
      id: 'quota_95',
      severity: 'critical',
      title: `Critical Quota Alert (${pct}% Used)`,
      message: 'Less than 5% of free-tier Cloud Storage remains.',
      actionTab: 'cleanup',
    });
  } else if (pct >= 85) {
    alerts.push({
      id: 'quota_85',
      severity: 'warning',
      title: `High Storage Utilization (${pct}% Used)`,
      message: 'Approaching the 5.00 GB Spark Free Tier cap.',
      actionTab: 'cleanup',
    });
  } else if (pct >= 70) {
    alerts.push({
      id: 'quota_70',
      severity: 'info',
      title: `Storage Threshold Notice (${pct}% Used)`,
      message: 'More than 70% of the 5.00 GB free storage quota is currently occupied.',
      actionTab: 'cleanup',
    });
  }

  if (failedUploadsCount > 0) {
    alerts.push({
      id: 'failed_uploads',
      severity: 'warning',
      title: `${failedUploadsCount} Upload Failure(s) Need Attention`,
      message: 'Review failed queue items in the Upload Management Center and retry.',
      actionTab: 'uploads',
    });
  }

  if (brokenRefsCount > 0) {
    alerts.push({
      id: 'broken_refs',
      severity: 'warning',
      title: `${brokenRefsCount} Broken Database Media Link(s)`,
      message: 'Some tracks or docs point to missing objects or legacy /uploads/ paths.',
      actionTab: 'health',
    });
  }

  if (orphansCount > 0) {
    alerts.push({
      id: 'orphans_found',
      severity: 'info',
      title: `${orphansCount} Unlinked Bucket File(s) Found`,
      message: 'Review unused files inside Cleanup Assistant before deleting.',
      actionTab: 'cleanup',
    });
  }

  void SPARK_FREE_STORAGE_BYTES;
  return alerts;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function triggerCsvDownload(fileName: string, headers: string[], rows: Array<Array<unknown>>): void {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  const csv = lines.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

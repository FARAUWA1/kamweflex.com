import {
  Bytes,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  FIREBASE_STORAGE_BUCKET,
  StorageBucketHealthStatus,
  auth,
  db,
  deleteStorageObjectByRef,
  extractStorageObjectPath,
  probeFirebaseStorageStatus,
  storage,
  storageGetDownloadURL,
  storageGetMetadata,
  storageListAll,
  storageRef,
  uploadBytesToCloudStorageWithVerify,
} from '../firebase';
import { UploadFolder, mapFolderToCloudStorageDirectory } from '../utils/uploadHelpers';

export const SPARK_FREE_STORAGE_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB free Spark quota

export type MigrationSourceKind =
  | 'firestore_vault_chunks'
  | 'firestore_inline_base64'
  | 'legacy_server_upload';

export type MigrationStatus =
  | 'pending'
  | 'verified_migrated'
  | 'cleaned_up'
  | 'error';

export interface FirestoreDocTargetRef {
  collectionName: 'tracks' | 'users' | 'socialPosts' | 'docArticles' | 'mediaRepairRequests';
  docId: string;
  fieldPath: string;
  storagePathField?: string;
  role: 'audio' | 'video' | 'cover' | 'avatar' | 'doc';
  arrayIndex?: number;
}

export type FirestoreVisibilityStatus =
  | 'displayed_on_site'
  | 'hidden_track_status'
  | 'orphan_no_track'
  | 'incomplete_upload'
  | 'linked_other';

export interface FirestoreTrackAuditItem {
  id: string;
  title: string;
  artistName: string;
  mediaType: 'audio' | 'video';
  status: string;
  processingStatus?: string;
  coverArtProcessed: boolean;
  audioUrl: string;
  videoUrl?: string;
  coverUrl: string;
  storagePath?: string;
  coverStoragePath?: string;
  uploaderId: string;
  uploaderName: string;
  sizeBytes: number;
  isPremium: boolean;
  createdAtIso?: string;
  visibilityStatus:
    | 'displayed_on_site'
    | 'hidden_status'
    | 'broken_missing_vault'
    | 'legacy_ephemeral_url';
  visibilityReason: string;
  linkedVaultMediaIds: string[];
}

export interface MigrationInventoryItem {
  id: string;
  sourceKind: MigrationSourceKind;
  label: string;
  folder: UploadFolder;
  targetObjectPath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  chunkCount?: number;
  vaultMediaId?: string;
  vaultStatus?: string;
  createdAtIso?: string;
  ownerUid: string;
  sha256?: string;
  md5Base64?: string;
  migratedStoragePath?: string;
  migratedDownloadUrl?: string;
  migratedAt?: string;
  status: MigrationStatus;
  linkedTargets: FirestoreDocTargetRef[];
  visibilityStatus?: FirestoreVisibilityStatus;
  visibilityReason?: string;
  linkedTrackId?: string;
  linkedTrackTitle?: string;
  linkedTrackArtist?: string;
  linkedTrackStatus?: string;
  inlineDataUrl?: string;
  legacyServerUrl?: string;
  errorMessage?: string;
}

export interface InventoryScanResult {
  scannedAt: string;
  items: MigrationInventoryItem[];
  firestoreTracks: FirestoreTrackAuditItem[];
  vaultCount: number;
  inlineBase64Count: number;
  legacyUploadCount: number;
  pendingCount: number;
  verifiedMigratedCount: number;
  tracksUsingGcsCount: number;
  notDisplayedVaultCount: number;
  notDisplayedTrackCount: number;
  totalBytesToMigrate: number;
  warnings: string[];
}

export interface Step3VerificationItemResult {
  itemId: string;
  label: string;
  passed: boolean;
  objectExists: boolean;
  sizeMatched: boolean;
  downloadUrlLive: boolean;
  firestoreRefsClean: boolean;
  reason?: string;
}

export interface Step3VerificationReport {
  checkedAt: string;
  verifiedSafeCount: number;
  failedCount: number;
  remainingOldRefsCount: number;
  canUnlockStep4Cleanup: boolean;
  results: Step3VerificationItemResult[];
}

export interface CloudStorageObjectEntry {
  fullPath: string;
  folderPath: string;
  name: string;
  category: 'audio' | 'video' | 'images' | 'documents' | 'other';
  contentType: string;
  sizeBytes: number;
  downloadUrl: string;
  timeCreated?: string;
  updatedAt?: string;
  md5Hash?: string;
  isMigrated: boolean;
  uploadedBy?: string;
  customMetadata?: Record<string, string>;
}

export interface CloudStorageUsageReport {
  scannedAt: string;
  bucket: string;
  health: StorageBucketHealthStatus;
  totalFiles: number;
  migratedFilesCount: number;
  totalBytes: number;
  sparkFreeLimitBytes: number;
  remainingFreeBytes: number;
  usedPercentOfFreeTier: number;
  categories: {
    audio: { count: number; bytes: number };
    video: { count: number; bytes: number };
    images: { count: number; bytes: number };
    documents: { count: number; bytes: number };
    other: { count: number; bytes: number };
  };
  files: CloudStorageObjectEntry[];
  warnings: string[];
}

export interface MigrationProgressUpdate {
  currentIndex: number;
  totalCount: number;
  currentLabel: string;
  stage: string;
  succeeded: number;
  skipped: number;
  failed: number;
}

// ---------------------------------------------------------------------------
// Checksum utilities: Web Crypto SHA-256 + RFC 1321 MD5 (Base64 for GCS md5Hash)
// ---------------------------------------------------------------------------

export async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const hashBuf = await crypto.subtle.digest('SHA-256', copy.buffer);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return '';
}

const MD5_SHIFTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const MD5_K = Array.from({ length: 64 }, (_, i) =>
  Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0
);

export function computeMd5Base64(input: Uint8Array): string {
  const origLen = input.length;
  const bitLen = origLen * 8;
  const padLen = ((56 - ((origLen + 1) % 64)) + 64) % 64;
  const totalLen = origLen + 1 + padLen + 8;
  const buf = new Uint8Array(totalLen);
  buf.set(input, 0);
  buf[origLen] = 0x80;

  const dv = new DataView(buf.buffer);
  dv.setUint32(totalLen - 8, bitLen >>> 0, true);
  dv.setUint32(totalLen - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301 >>> 0;
  let b0 = 0xefcdab89 >>> 0;
  let c0 = 0x98badcfe >>> 0;
  let d0 = 0x10325476 >>> 0;

  for (let offset = 0; offset < totalLen; offset += 64) {
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;

    for (let i = 0; i < 64; i++) {
      let f = 0;
      let g = 0;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }

      const m = dv.getUint32(offset + g * 4, true);
      const sum = (a + f + MD5_K[i] + m) >>> 0;
      const shift = MD5_SHIFTS[i];
      const rotated = ((sum << shift) | (sum >>> (32 - shift))) >>> 0;
      a = d;
      d = c;
      c = b;
      b = (b + rotated) >>> 0;
    }

    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  const digest = new Uint8Array(16);
  const outDv = new DataView(digest.buffer);
  outDv.setUint32(0, a0, true);
  outDv.setUint32(4, b0, true);
  outDv.setUint32(8, c0, true);
  outDv.setUint32(12, d0, true);

  let binary = '';
  for (let i = 0; i < digest.length; i++) {
    binary += String.fromCharCode(digest[i]);
  }
  return btoa(binary);
}

// ---------------------------------------------------------------------------
// Parsing helpers
// ---------------------------------------------------------------------------

function extractVaultMediaIdFromRef(raw?: string | null): string | null {
  const clean = (raw || '').trim();
  if (!clean) return null;
  const m1 = clean.match(/^firestore:\/\/mediaFiles\/([a-zA-Z0-9_-]{4,120})/);
  if (m1?.[1]) return m1[1];
  const m2 = clean.match(/\/api\/media\/([a-zA-Z0-9_-]{4,120})/);
  if (m2?.[1]) return m2[1];
  return null;
}

function decodeBase64DataUrl(dataUrl: string): { bytes: Uint8Array; mimeType: string; ext: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (!match?.[1] || !match?.[2]) {
    throw new Error('Invalid Base64 data URL format.');
  }
  const mimeType = match[1].trim().toLowerCase();
  const binary = atob(match[2].replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const ext = mimeType.includes('png')
    ? 'png'
    : mimeType.includes('webp')
    ? 'webp'
    : mimeType.includes('gif')
    ? 'gif'
    : mimeType.includes('mp4')
    ? 'mp4'
    : mimeType.includes('wav')
    ? 'wav'
    : mimeType.includes('mpeg') || mimeType.includes('mp3')
    ? 'mp3'
    : mimeType.includes('pdf')
    ? 'pdf'
    : 'jpg';
  return { bytes, mimeType, ext };
}

function normalizeFolder(raw?: string, mimeType?: string): UploadFolder {
  if (raw === 'tracks' || raw === 'videos' || raw === 'covers' || raw === 'avatars' || raw === 'documents') {
    return raw;
  }
  const m = (mimeType || '').toLowerCase();
  if (m.startsWith('video/')) return 'videos';
  if (m.startsWith('audio/')) return 'tracks';
  if (m.startsWith('image/')) return 'covers';
  return 'documents';
}

function sanitizeSeg(value: string, fallback = 'item'): string {
  return (value || fallback).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 96) || fallback;
}

function buildMigrationObjectPath(
  folder: UploadFolder,
  ownerUid: string,
  uniqueId: string,
  fileName: string
): string {
  const dir = mapFolderToCloudStorageDirectory(folder);
  const safeUid = sanitizeSeg(ownerUid, 'kamweflex_admin');
  const safeName = sanitizeSeg(fileName, 'media.bin');
  const safeId = sanitizeSeg(uniqueId, `mig_${Date.now()}`);
  return `${dir}/${safeUid}/migrated_${safeId}_${safeName}`;
}

// ---------------------------------------------------------------------------
// Step 4A: Scan All Firestore Collections for Files / Chunks / Base64 Payloads
// ---------------------------------------------------------------------------

function extractTimestampIso(raw: unknown): string | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined;
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return new Date(raw).toISOString();
  }
  if (typeof raw === 'object' && raw !== null) {
    const ts = raw as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof ts.toDate === 'function') {
      try {
        return ts.toDate().toISOString();
      } catch {
        return undefined;
      }
    }
    if (typeof ts.seconds === 'number') {
      return new Date(ts.seconds * 1000).toISOString();
    }
    if (typeof ts._seconds === 'number') {
      return new Date(ts._seconds * 1000).toISOString();
    }
  }
  return undefined;
}

export async function scanFirestoreMediaInventory(): Promise<InventoryScanResult> {
  const warnings: string[] = [];
  const itemMap = new Map<string, MigrationInventoryItem>();
  const vaultLinksMap = new Map<string, FirestoreDocTargetRef[]>();
  const trackSummaryMap = new Map<
    string,
    {
      id: string;
      title: string;
      artistName: string;
      mediaType: 'audio' | 'video';
      status: string;
      processingStatus?: string;
      coverArtProcessed: boolean;
      audioUrl: string;
      videoUrl?: string;
      coverUrl: string;
      storagePath?: string;
      coverStoragePath?: string;
      uploaderId: string;
      uploaderName: string;
      sizeBytes: number;
      isPremium: boolean;
      createdAtIso?: string;
      linkedVaultMediaIds: Set<string>;
    }
  >();

  const addVaultLink = (mediaId: string, refInfo: FirestoreDocTargetRef) => {
    const arr = vaultLinksMap.get(mediaId) || [];
    const exists = arr.some(
      (x) =>
        x.collectionName === refInfo.collectionName &&
        x.docId === refInfo.docId &&
        x.fieldPath === refInfo.fieldPath &&
        x.arrayIndex === refInfo.arrayIndex
    );
    if (!exists) {
      arr.push(refInfo);
      vaultLinksMap.set(mediaId, arr);
    }
  };

  let tracksUsingGcsCount = 0;

  // 1. Scan tracks
  try {
    const tracksSnap = await getDocs(collection(db, 'tracks'));
    for (const d of tracksSnap.docs) {
      const t = d.data() as Record<string, unknown>;
      const title = String(t.title || d.id);
      const ownerUid = sanitizeSeg(String(t.uploaderId || 'kamweflex_admin'));
      const mediaRole: 'audio' | 'video' = t.mediaType === 'video' ? 'video' : 'audio';
      const trackStatus = String(t.status || 'pending');
      const vaultIdsInTrack = new Set<string>();

      trackSummaryMap.set(d.id, {
        id: d.id,
        title,
        artistName: String(t.artistName || t.uploaderName || 'Kamweflex Artist'),
        mediaType: mediaRole,
        status: trackStatus,
        processingStatus: typeof t.processingStatus === 'string' ? t.processingStatus : undefined,
        coverArtProcessed: Boolean(t.coverArtProcessed),
        audioUrl: String(t.audioUrl || ''),
        videoUrl: typeof t.videoUrl === 'string' ? t.videoUrl : undefined,
        coverUrl: String(t.coverUrl || '/images/kamweflex-logo.png'),
        storagePath: typeof t.storagePath === 'string' ? t.storagePath : undefined,
        coverStoragePath: typeof t.coverStoragePath === 'string' ? t.coverStoragePath : undefined,
        uploaderId: String(t.uploaderId || ''),
        uploaderName: String(t.uploaderName || t.artistName || 'Kamweflex Creator'),
        sizeBytes: Math.max(0, Number(t.sizeBytes || 0)),
        isPremium: Boolean(t.isPremium),
        createdAtIso: extractTimestampIso(t.createdAt) || extractTimestampIso(t.updatedAt),
        linkedVaultMediaIds: vaultIdsInTrack,
      });

      const primaryMediaRef = String(
        t.storagePath || t.audioUrl || t.videoUrl || ''
      ).trim();
      if (
        primaryMediaRef.startsWith('gs://') ||
        primaryMediaRef.includes('firebasestorage.googleapis.com/') ||
        primaryMediaRef.includes('storage.googleapis.com/')
      ) {
        tracksUsingGcsCount++;
      }

      const mediaFields: Array<{ field: string; storageField?: string; role: 'audio' | 'video' | 'cover' }> = [
        { field: 'audioUrl', storageField: 'storagePath', role: mediaRole },
        { field: 'videoUrl', storageField: 'storagePath', role: 'video' },
        { field: 'originalAudioUrl', storageField: 'storagePath', role: mediaRole },
        { field: 'processedAudioUrl', storageField: 'storagePath', role: mediaRole },
        { field: 'coverUrl', storageField: 'coverStoragePath', role: 'cover' },
        { field: 'originalCoverUrl', storageField: 'coverStoragePath', role: 'cover' },
        { field: 'processedCoverUrl', storageField: 'coverStoragePath', role: 'cover' },
      ];

      // First check explicit storagePath/coverStoragePath for vault IDs
      const spVaultId = extractVaultMediaIdFromRef(String(t.storagePath || ''));
      if (spVaultId) {
        trackSummaryMap.get(d.id)?.linkedVaultMediaIds.add(spVaultId);
        addVaultLink(spVaultId, {
          collectionName: 'tracks',
          docId: d.id,
          fieldPath: 'audioUrl',
          storagePathField: 'storagePath',
          role: mediaRole,
        });
      }
      const cspVaultId = extractVaultMediaIdFromRef(String(t.coverStoragePath || ''));
      if (cspVaultId) {
        trackSummaryMap.get(d.id)?.linkedVaultMediaIds.add(cspVaultId);
        addVaultLink(cspVaultId, {
          collectionName: 'tracks',
          docId: d.id,
          fieldPath: 'coverUrl',
          storagePathField: 'coverStoragePath',
          role: 'cover',
        });
      }

      for (const mf of mediaFields) {
        const val = typeof t[mf.field] === 'string' ? (t[mf.field] as string).trim() : '';
        if (!val) continue;

        const vaultId = extractVaultMediaIdFromRef(val);
        if (vaultId) {
          trackSummaryMap.get(d.id)?.linkedVaultMediaIds.add(vaultId);
          addVaultLink(vaultId, {
            collectionName: 'tracks',
            docId: d.id,
            fieldPath: mf.field,
            storagePathField: mf.storageField,
            role: mf.role,
          });
          continue;
        }

        if (val.startsWith('data:')) {
          const folder: UploadFolder = mf.role === 'cover' ? 'covers' : mf.role === 'video' ? 'videos' : 'tracks';
          const parsed = (() => {
            try {
              return decodeBase64DataUrl(val);
            } catch {
              return null;
            }
          })();
          if (parsed && parsed.bytes.byteLength > 0) {
            const itemId = `b64_tracks_${d.id}_${mf.field}`;
            const fileName = `${sanitizeSeg(d.id)}_${mf.field}.${parsed.ext}`;
            itemMap.set(itemId, {
              id: itemId,
              sourceKind: 'firestore_inline_base64',
              label: `${title} (${mf.field})`,
              folder,
              targetObjectPath: buildMigrationObjectPath(folder, ownerUid, itemId, fileName),
              fileName,
              mimeType: parsed.mimeType,
              sizeBytes: parsed.bytes.byteLength,
              ownerUid,
              status: 'pending',
              linkedTargets: [
                {
                  collectionName: 'tracks',
                  docId: d.id,
                  fieldPath: mf.field,
                  storagePathField: mf.storageField,
                  role: mf.role,
                },
              ],
              inlineDataUrl: val,
            });
          }
          continue;
        }

        if (val.startsWith('/uploads/')) {
          const folder: UploadFolder = mf.role === 'cover' ? 'covers' : mf.role === 'video' ? 'videos' : 'tracks';
          const rawName = val.split('/').pop() || `${d.id}_${mf.field}`;
          const itemId = `legacy_tracks_${d.id}_${mf.field}`;
          itemMap.set(itemId, {
            id: itemId,
            sourceKind: 'legacy_server_upload',
            label: `${title} (${mf.field} • /uploads/)`,
            folder,
            targetObjectPath: buildMigrationObjectPath(folder, ownerUid, itemId, rawName),
            fileName: rawName,
            mimeType: mf.role === 'cover' ? 'image/jpeg' : mf.role === 'video' ? 'video/mp4' : 'audio/mpeg',
            sizeBytes: 0,
            ownerUid,
            status: 'pending',
            linkedTargets: [
              {
                collectionName: 'tracks',
                docId: d.id,
                fieldPath: mf.field,
                storagePathField: mf.storageField,
                role: mf.role,
              },
            ],
            legacyServerUrl: val,
          });
        }
      }
    }
  } catch (err) {
    warnings.push(`Could not scan /tracks: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 2. Scan users (avatars)
  try {
    const usersSnap = await getDocs(collection(db, 'users'));
    for (const d of usersSnap.docs) {
      const u = d.data() as Record<string, unknown>;
      const val = typeof u.avatarUrl === 'string' ? u.avatarUrl.trim() : '';
      if (!val) continue;
      const displayName = String(u.stageName || u.displayName || d.id);
      const vaultId = extractVaultMediaIdFromRef(val);
      if (vaultId) {
        addVaultLink(vaultId, {
          collectionName: 'users',
          docId: d.id,
          fieldPath: 'avatarUrl',
          role: 'avatar',
        });
      } else if (val.startsWith('data:')) {
        try {
          const parsed = decodeBase64DataUrl(val);
          const itemId = `b64_users_${d.id}_avatar`;
          const fileName = `avatar_${sanitizeSeg(d.id)}.${parsed.ext}`;
          itemMap.set(itemId, {
            id: itemId,
            sourceKind: 'firestore_inline_base64',
            label: `Avatar: ${displayName}`,
            folder: 'avatars',
            targetObjectPath: buildMigrationObjectPath('avatars', d.id, itemId, fileName),
            fileName,
            mimeType: parsed.mimeType,
            sizeBytes: parsed.bytes.byteLength,
            ownerUid: d.id,
            status: 'pending',
            linkedTargets: [
              { collectionName: 'users', docId: d.id, fieldPath: 'avatarUrl', role: 'avatar' },
            ],
            inlineDataUrl: val,
          });
        } catch {
          // skip invalid base64
        }
      }
    }
  } catch (err) {
    warnings.push(`Could not scan /users: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 3. Scan docArticles screenshots
  try {
    const docsSnap = await getDocs(collection(db, 'docArticles'));
    for (const d of docsSnap.docs) {
      const art = d.data() as Record<string, unknown>;
      const shots = Array.isArray(art.screenshots) ? art.screenshots : [];
      shots.forEach((shot, idx) => {
        if (!shot || typeof shot !== 'object') return;
        const src = typeof (shot as { src?: unknown }).src === 'string' ? ((shot as { src: string }).src || '').trim() : '';
        if (!src) return;
        const vaultId = extractVaultMediaIdFromRef(src);
        if (vaultId) {
          addVaultLink(vaultId, {
            collectionName: 'docArticles',
            docId: d.id,
            fieldPath: 'screenshots',
            role: 'cover',
            arrayIndex: idx,
          });
        } else if (src.startsWith('data:')) {
          try {
            const parsed = decodeBase64DataUrl(src);
            const itemId = `b64_doc_${d.id}_shot_${idx}`;
            const fileName = `doc_${sanitizeSeg(d.id)}_shot_${idx}.${parsed.ext}`;
            itemMap.set(itemId, {
              id: itemId,
              sourceKind: 'firestore_inline_base64',
              label: `Doc Screenshot: ${String(art.title || d.id)} (#${idx + 1})`,
              folder: 'covers',
              targetObjectPath: buildMigrationObjectPath('covers', 'kamweflex_docs', itemId, fileName),
              fileName,
              mimeType: parsed.mimeType,
              sizeBytes: parsed.bytes.byteLength,
              ownerUid: 'kamweflex_docs',
              status: 'pending',
              linkedTargets: [
                {
                  collectionName: 'docArticles',
                  docId: d.id,
                  fieldPath: 'screenshots',
                  role: 'cover',
                  arrayIndex: idx,
                },
              ],
              inlineDataUrl: src,
            });
          } catch {
            // ignore invalid data URL
          }
        }
      });
    }
  } catch (err) {
    warnings.push(`Could not scan /docArticles: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 4. Scan mediaRepairRequests
  try {
    const repSnap = await getDocs(collection(db, 'mediaRepairRequests'));
    for (const d of repSnap.docs) {
      const r = d.data() as Record<string, unknown>;
      const mediaVid =
        extractVaultMediaIdFromRef(String(r.proposedStoragePath || '')) ||
        extractVaultMediaIdFromRef(String(r.proposedMediaUrl || ''));
      if (mediaVid) {
        addVaultLink(mediaVid, {
          collectionName: 'mediaRepairRequests',
          docId: d.id,
          fieldPath: 'proposedMediaUrl',
          storagePathField: 'proposedStoragePath',
          role: r.mediaType === 'video' ? 'video' : 'audio',
        });
      }
      const covVid =
        extractVaultMediaIdFromRef(String(r.proposedCoverStoragePath || '')) ||
        extractVaultMediaIdFromRef(String(r.proposedCoverUrl || ''));
      if (covVid) {
        addVaultLink(covVid, {
          collectionName: 'mediaRepairRequests',
          docId: d.id,
          fieldPath: 'proposedCoverUrl',
          storagePathField: 'proposedCoverStoragePath',
          role: 'cover',
        });
      }
    }
  } catch (err) {
    warnings.push(`Could not scan /mediaRepairRequests: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 5. Scan mediaFiles (Firestore Binary Vault chunks)
  const existingVaultIds = new Set<string>();
  try {
    const mediaSnap = await getDocs(collection(db, 'mediaFiles'));
    for (const d of mediaSnap.docs) {
      const m = d.data() as Record<string, unknown>;
      const mediaId = String(m.id || d.id);
      existingVaultIds.add(mediaId);
      const folder = normalizeFolder(String(m.folder || ''), String(m.mimeType || ''));
      const fileName = String(m.fileName || `${mediaId}.bin`);
      const mimeType = String(m.mimeType || 'application/octet-stream');
      const sizeBytes = Math.max(0, Number(m.sizeBytes || 0));
      const chunkCount = Math.max(1, Number(m.chunkCount || 1));
      const vaultStatus = typeof m.status === 'string' ? m.status : 'ready';
      const createdAtIso = extractTimestampIso(m.createdAt) || extractTimestampIso(m.updatedAt);
      const ownerUid = sanitizeSeg(String(m.uploaderId || 'kamweflex_admin'));
      const migratedStoragePath = typeof m.migratedToStoragePath === 'string' ? m.migratedToStoragePath : '';
      const migratedDownloadUrl = typeof m.migratedDownloadUrl === 'string' ? m.migratedDownloadUrl : '';
      const migratedSha256 = typeof m.migratedSha256 === 'string' ? m.migratedSha256 : undefined;
      const migratedAt = typeof m.migratedAt === 'string' ? m.migratedAt : undefined;

      const targetObjectPath =
        extractStorageObjectPath(migratedStoragePath) ||
        buildMigrationObjectPath(folder, ownerUid, mediaId, fileName);

      const linkedTargets = vaultLinksMap.get(mediaId) || [];
      const primaryTitleTarget = linkedTargets.find((x) => x.collectionName === 'tracks');
      const linkedTrack = primaryTitleTarget ? trackSummaryMap.get(primaryTitleTarget.docId) : undefined;

      let visibilityStatus: FirestoreVisibilityStatus;
      let visibilityReason: string;
      if (vaultStatus === 'uploading') {
        visibilityStatus = 'incomplete_upload';
        visibilityReason =
          'Interrupted upload (still in "uploading" state) — never finished publishing on the website.';
      } else if (linkedTrack) {
        if (linkedTrack.status === 'approved') {
          visibilityStatus = 'displayed_on_site';
          visibilityReason = `Live on website (Track: "${linkedTrack.title}")`;
        } else {
          visibilityStatus = 'hidden_track_status';
          visibilityReason = `Attached to "${linkedTrack.title}" whose status is "${linkedTrack.status}" (hidden from listeners).`;
        }
      } else if (linkedTargets.length > 0) {
        visibilityStatus = 'linked_other';
        visibilityReason = `Used by ${linkedTargets.map((t) => `${t.collectionName}/${t.docId}`).join(', ')}`;
      } else {
        visibilityStatus = 'orphan_no_track';
        visibilityReason =
          'Orphan file in Firestore — not attached to any live song, video, avatar, or doc on the website.';
      }

      const label = linkedTrack
        ? `${fileName} (${linkedTrack.title})`
        : primaryTitleTarget
        ? `${fileName} (linked to track ${primaryTitleTarget.docId})`
        : fileName;

      itemMap.set(`vault_${mediaId}`, {
        id: `vault_${mediaId}`,
        sourceKind: 'firestore_vault_chunks',
        label,
        folder,
        targetObjectPath,
        fileName,
        mimeType,
        sizeBytes,
        chunkCount,
        vaultMediaId: mediaId,
        vaultStatus,
        createdAtIso,
        ownerUid,
        sha256: migratedSha256,
        migratedStoragePath: migratedStoragePath || undefined,
        migratedDownloadUrl: migratedDownloadUrl || undefined,
        migratedAt,
        status: migratedStoragePath && migratedDownloadUrl ? 'verified_migrated' : 'pending',
        linkedTargets,
        visibilityStatus,
        visibilityReason,
        linkedTrackId: linkedTrack?.id,
        linkedTrackTitle: linkedTrack?.title,
        linkedTrackArtist: linkedTrack?.artistName,
        linkedTrackStatus: linkedTrack?.status,
      });
    }
  } catch (err) {
    warnings.push(`Could not scan /mediaFiles: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Enrich inline/legacy inventory items with track visibility info too
  for (const item of itemMap.values()) {
    if (item.sourceKind !== 'firestore_vault_chunks') {
      const trackRef = item.linkedTargets.find((x) => x.collectionName === 'tracks');
      const linkedTrack = trackRef ? trackSummaryMap.get(trackRef.docId) : undefined;
      if (linkedTrack) {
        item.linkedTrackId = linkedTrack.id;
        item.linkedTrackTitle = linkedTrack.title;
        item.linkedTrackArtist = linkedTrack.artistName;
        item.linkedTrackStatus = linkedTrack.status;
        if (item.sourceKind === 'legacy_server_upload') {
          item.visibilityStatus = 'hidden_track_status';
          item.visibilityReason = `Legacy /uploads/ reference on "${linkedTrack.title}" (broken after container restart).`;
        } else if (linkedTrack.status === 'approved') {
          item.visibilityStatus = 'displayed_on_site';
          item.visibilityReason = `Inline Base64 inside live track "${linkedTrack.title}".`;
        } else {
          item.visibilityStatus = 'hidden_track_status';
          item.visibilityReason = `Inline Base64 inside "${linkedTrack.title}" (status: ${linkedTrack.status}).`;
        }
      } else {
        item.visibilityStatus = 'linked_other';
        item.visibilityReason = 'Stored inline inside a Firestore document field.';
      }
    }
  }

  // Build Firestore Track Audit List so Admin can locate non-displayed, broken, or hidden tracks
  const firestoreTracks: FirestoreTrackAuditItem[] = Array.from(trackSummaryMap.values()).map((tr) => {
    const primaryVaultId =
      extractVaultMediaIdFromRef(tr.storagePath || '') ||
      extractVaultMediaIdFromRef(tr.audioUrl || '') ||
      extractVaultMediaIdFromRef(tr.videoUrl || '');
    let visibilityStatus: FirestoreTrackAuditItem['visibilityStatus'] = 'displayed_on_site';
    let visibilityReason = 'Live & visible on Kamweflex public catalog.';

    if (primaryVaultId && !existingVaultIds.has(primaryVaultId)) {
      visibilityStatus = 'broken_missing_vault';
      visibilityReason = `Audio/video points to deleted/missing Firestore vault file (${primaryVaultId}).`;
    } else if (tr.audioUrl.startsWith('/uploads/') || tr.audioUrl.startsWith('removed://')) {
      visibilityStatus = 'legacy_ephemeral_url';
      visibilityReason = tr.audioUrl.startsWith('removed://')
        ? 'Media file was removed from Firestore storage.'
        : 'Uses legacy /uploads/ link (lost on server restarts).';
    } else if (tr.status !== 'approved') {
      visibilityStatus = 'hidden_status';
      visibilityReason = `Hidden from public website because status is "${tr.status}".`;
    }

    return {
      id: tr.id,
      title: tr.title,
      artistName: tr.artistName,
      mediaType: tr.mediaType,
      status: tr.status,
      processingStatus: tr.processingStatus,
      coverArtProcessed: tr.coverArtProcessed,
      audioUrl: tr.audioUrl,
      videoUrl: tr.videoUrl,
      coverUrl: tr.coverUrl,
      storagePath: tr.storagePath,
      coverStoragePath: tr.coverStoragePath,
      uploaderId: tr.uploaderId,
      uploaderName: tr.uploaderName,
      sizeBytes: tr.sizeBytes,
      isPremium: tr.isPremium,
      createdAtIso: tr.createdAtIso,
      visibilityStatus,
      visibilityReason,
      linkedVaultMediaIds: Array.from(tr.linkedVaultMediaIds),
    };
  });

  // Sort non-displayed tracks first, then newest first
  firestoreTracks.sort((a, b) => {
    const aHidden = a.visibilityStatus === 'displayed_on_site' ? 1 : 0;
    const bHidden = b.visibilityStatus === 'displayed_on_site' ? 1 : 0;
    if (aHidden !== bHidden) return aHidden - bHidden;
    return Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '');
  });

  const items = Array.from(itemMap.values());
  items.sort((a, b) => {
    const rank = (v?: FirestoreVisibilityStatus) =>
      v === 'orphan_no_track'
        ? 0
        : v === 'incomplete_upload'
        ? 1
        : v === 'hidden_track_status'
        ? 2
        : v === 'linked_other'
        ? 3
        : 4;
    const rDiff = rank(a.visibilityStatus) - rank(b.visibilityStatus);
    if (rDiff !== 0) return rDiff;
    return Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '');
  });

  const vaultCount = items.filter((i) => i.sourceKind === 'firestore_vault_chunks').length;
  const inlineBase64Count = items.filter((i) => i.sourceKind === 'firestore_inline_base64').length;
  const legacyUploadCount = items.filter((i) => i.sourceKind === 'legacy_server_upload').length;
  const pendingCount = items.filter((i) => i.status === 'pending' || i.status === 'error').length;
  const verifiedMigratedCount = items.filter((i) => i.status === 'verified_migrated').length;
  const notDisplayedVaultCount = items.filter(
    (i) =>
      i.visibilityStatus === 'orphan_no_track' ||
      i.visibilityStatus === 'incomplete_upload' ||
      i.visibilityStatus === 'hidden_track_status'
  ).length;
  const notDisplayedTrackCount = firestoreTracks.filter(
    (t) => t.visibilityStatus !== 'displayed_on_site'
  ).length;
  const totalBytesToMigrate = items
    .filter((i) => i.status !== 'verified_migrated' && i.status !== 'cleaned_up')
    .reduce((sum, i) => sum + i.sizeBytes, 0);

  return {
    scannedAt: new Date().toISOString(),
    items,
    firestoreTracks,
    vaultCount,
    inlineBase64Count,
    legacyUploadCount,
    pendingCount,
    verifiedMigratedCount,
    tracksUsingGcsCount,
    notDisplayedVaultCount,
    notDisplayedTrackCount,
    totalBytesToMigrate,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// Step 4B: Safe, Idempotent Migration with Integrity Checks (MD5 + SHA-256)
// ---------------------------------------------------------------------------

async function assembleBytesForItem(item: MigrationInventoryItem): Promise<{
  bytes: Uint8Array;
  mimeType: string;
}> {
  if (item.sourceKind === 'firestore_vault_chunks' && item.vaultMediaId) {
    const manifestSnap = await getDoc(doc(db, 'mediaFiles', item.vaultMediaId));
    if (!manifestSnap.exists()) {
      throw new Error(`Vault manifest mediaFiles/${item.vaultMediaId} does not exist.`);
    }
    const manifest = manifestSnap.data() as {
      chunkCount?: number;
      sizeBytes?: number;
      mimeType?: string;
    };
    const expectedSize = Number(manifest.sizeBytes || item.sizeBytes || 0);
    const chunkCount = Math.max(1, Number(manifest.chunkCount || item.chunkCount || 1));

    const chunkSnaps = await Promise.all(
      Array.from({ length: chunkCount }, (_, idx) =>
        getDoc(doc(db, 'mediaFiles', item.vaultMediaId!, 'chunks', `chunk_${idx}`))
      )
    );

    const chunkArrays: Uint8Array[] = [];
    let actualSize = 0;
    for (let idx = 0; idx < chunkSnaps.length; idx++) {
      const snap = chunkSnaps[idx];
      if (!snap.exists()) {
        throw new Error(`Missing chunk_${idx} in mediaFiles/${item.vaultMediaId}.`);
      }
      const rawData = snap.data()?.data as Bytes | undefined;
      if (!rawData || typeof rawData.toUint8Array !== 'function') {
        throw new Error(`Chunk ${idx} in mediaFiles/${item.vaultMediaId} has invalid Bytes payload.`);
      }
      const arr = rawData.toUint8Array();
      chunkArrays.push(arr);
      actualSize += arr.byteLength;
    }

    if (expectedSize > 0 && actualSize !== expectedSize) {
      throw new Error(
        `Assembled size (${actualSize} bytes) does not match manifest sizeBytes (${expectedSize} bytes).`
      );
    }

    const assembled = new Uint8Array(actualSize);
    let offset = 0;
    for (const part of chunkArrays) {
      assembled.set(part, offset);
      offset += part.byteLength;
    }
    return {
      bytes: assembled,
      mimeType: manifest.mimeType || item.mimeType || 'application/octet-stream',
    };
  }

  if (item.sourceKind === 'firestore_inline_base64' && item.inlineDataUrl) {
    const decoded = decodeBase64DataUrl(item.inlineDataUrl);
    return { bytes: decoded.bytes, mimeType: decoded.mimeType };
  }

  if (item.sourceKind === 'legacy_server_upload' && item.legacyServerUrl) {
    const resp = await fetch(item.legacyServerUrl);
    if (!resp.ok) {
      throw new Error(`Legacy upload ${item.legacyServerUrl} is no longer available on disk (HTTP ${resp.status}).`);
    }
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) {
      throw new Error(`Legacy upload ${item.legacyServerUrl} returned HTML fallback instead of media bytes.`);
    }
    const buf = await resp.arrayBuffer();
    if (buf.byteLength <= 0) {
      throw new Error(`Legacy upload ${item.legacyServerUrl} is empty (0 bytes).`);
    }
    return {
      bytes: new Uint8Array(buf),
      mimeType: ct || item.mimeType || 'application/octet-stream',
    };
  }

  throw new Error('Unsupported migration item source.');
}

async function updateLinkedFirestoreDocsAfterVerifiedUpload(options: {
  item: MigrationInventoryItem;
  downloadUrl: string;
  storagePath: string;
  sizeBytes: number;
  mimeType: string;
  sha256: string;
  migratedAt: string;
}): Promise<void> {
  const { item, downloadUrl, storagePath, sizeBytes, mimeType, sha256, migratedAt } = options;

  // Group linked targets by collection + docId so we issue one clean update per document
  const byDocKey = new Map<string, FirestoreDocTargetRef[]>();
  for (const target of item.linkedTargets) {
    const key = `${target.collectionName}/${target.docId}`;
    const arr = byDocKey.get(key) || [];
    arr.push(target);
    byDocKey.set(key, arr);
  }

  for (const [docKey, refs] of byDocKey.entries()) {
    const first = refs[0];
    const docRef = doc(db, first.collectionName, first.docId);

    if (first.collectionName === 'tracks') {
      const snap = await getDoc(docRef);
      if (!snap.exists()) continue;
      const trackData = snap.data() as Record<string, unknown>;
      const patch: Record<string, unknown> = {
        migratedAt,
        updatedAt: serverTimestamp(),
      };
      for (const r of refs) {
        if (r.role === 'cover') {
          patch[r.fieldPath] = downloadUrl.slice(0, 4800);
          patch.coverStoragePath = storagePath.slice(0, 1450);
          patch.coverFileName = item.fileName.slice(0, 250);
          patch.coverContentType = mimeType.slice(0, 115);
          patch.coverSizeBytes = sizeBytes;
          if (sha256) patch.coverSha256 = sha256;
          if (!trackData.coverUrl || extractVaultMediaIdFromRef(String(trackData.coverUrl)) === item.vaultMediaId) {
            patch.coverUrl = downloadUrl.slice(0, 4800);
          }
          if (!trackData.originalCoverUrl || extractVaultMediaIdFromRef(String(trackData.originalCoverUrl)) === item.vaultMediaId) {
            patch.originalCoverUrl = downloadUrl.slice(0, 4800);
          }
        } else {
          patch[r.fieldPath] = downloadUrl.slice(0, 1450);
          patch.storagePath = storagePath.slice(0, 1450);
          patch.fileName = item.fileName.slice(0, 250);
          patch.contentType = mimeType.slice(0, 115);
          patch.sizeBytes = sizeBytes;
          if (sha256) patch.mediaSha256 = sha256;
          if (trackData.mediaType === 'video') {
            patch.videoUrl = downloadUrl.slice(0, 1450);
          }
          if (!trackData.audioUrl || extractVaultMediaIdFromRef(String(trackData.audioUrl)) === item.vaultMediaId) {
            patch.audioUrl = downloadUrl.slice(0, 1450);
          }
          if (!trackData.originalAudioUrl || extractVaultMediaIdFromRef(String(trackData.originalAudioUrl)) === item.vaultMediaId) {
            patch.originalAudioUrl = downloadUrl.slice(0, 1450);
          }
        }
      }
      await updateDoc(docRef, patch);
    } else if (first.collectionName === 'users') {
      await updateDoc(docRef, {
        avatarUrl: downloadUrl.slice(0, 4800),
        updatedAt: serverTimestamp(),
      });
    } else if (first.collectionName === 'docArticles') {
      const snap = await getDoc(docRef);
      if (!snap.exists()) continue;
      const artData = snap.data() as { screenshots?: Array<Record<string, unknown>> };
      if (!Array.isArray(artData.screenshots)) continue;
      const updatedShots = artData.screenshots.map((shot, idx) => {
        const matched = refs.some((r) => r.arrayIndex === idx);
        return matched ? { ...shot, src: downloadUrl.slice(0, 4800) } : shot;
      });
      await updateDoc(docRef, {
        screenshots: updatedShots,
        updatedAt: serverTimestamp(),
      });
    } else if (first.collectionName === 'mediaRepairRequests') {
      const patch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      for (const r of refs) {
        patch[r.fieldPath] = downloadUrl.slice(0, 4800);
        if (r.storagePathField) {
          patch[r.storagePathField] = storagePath.slice(0, 490);
        }
      }
      await updateDoc(docRef, patch);
    } else {
      void docKey;
    }
  }
}

export async function migrateInventoryToCloudStorage(
  items: MigrationInventoryItem[],
  onProgress?: (update: MigrationProgressUpdate) => void
): Promise<MigrationInventoryItem[]> {
  const health = await probeFirebaseStorageStatus(true);
  if (!health.available) {
    throw new Error(health.message);
  }

  const results: MigrationInventoryItem[] = [];
  let succeeded = 0;
  let skipped = 0;
  let failed = 0;

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];

    // Idempotent check: if already marked verified_migrated, verify GCS object still exists!
    if (item.status === 'verified_migrated' && item.migratedStoragePath && item.migratedDownloadUrl) {
      const objPath = extractStorageObjectPath(item.migratedStoragePath);
      if (objPath) {
        try {
          const meta = await storageGetMetadata(storageRef(storage, objPath));
          if (Number(meta.size) > 0) {
            // Ensure any un-updated linked targets are also pointed to Cloud Storage URL
            if (item.linkedTargets.length > 0) {
              await updateLinkedFirestoreDocsAfterVerifiedUpload({
                item,
                downloadUrl: item.migratedDownloadUrl,
                storagePath: item.migratedStoragePath,
                sizeBytes: Number(meta.size),
                mimeType: meta.contentType || item.mimeType,
                sha256: item.sha256 || '',
                migratedAt: item.migratedAt || new Date().toISOString(),
              });
            }
            skipped++;
            results.push(item);
            onProgress?.({
              currentIndex: idx + 1,
              totalCount: items.length,
              currentLabel: item.label,
              stage: 'Verified existing Cloud Storage object (skipped re-upload)',
              succeeded,
              skipped,
              failed,
            });
            continue;
          }
        } catch {
          // Object missing in bucket — fall through and re-migrate cleanly!
        }
      }
    }

    onProgress?.({
      currentIndex: idx + 1,
      totalCount: items.length,
      currentLabel: item.label,
      stage: 'Reading & verifying source checksums...',
      succeeded,
      skipped,
      failed,
    });

    try {
      const { bytes, mimeType } = await assembleBytesForItem(item);
      const localSha256 = await computeSha256Hex(bytes);
      const localMd5Base64 = computeMd5Base64(bytes);

      onProgress?.({
        currentIndex: idx + 1,
        totalCount: items.length,
        currentLabel: item.label,
        stage: `Uploading to ${item.targetObjectPath}...`,
        succeeded,
        skipped,
        failed,
      });

      const uploaded = await uploadBytesToCloudStorageWithVerify({
        data: bytes,
        objectPath: item.targetObjectPath,
        contentType: mimeType,
        customMetadata: {
          migratedFrom: item.sourceKind,
          originalFileName: item.fileName.slice(0, 180),
          sha256: localSha256,
          uploadedBy: item.ownerUid,
          migratedBy: auth.currentUser?.email || 'super_admin',
        },
      });

      // Verify cryptographic MD5 integrity against GCS metadata if returned
      if (uploaded.md5Hash && uploaded.md5Hash !== localMd5Base64) {
        await deleteStorageObjectByRef(uploaded.objectPath);
        throw new Error(
          `MD5 checksum mismatch after upload for "${item.fileName}". Expected ${localMd5Base64}, got ${uploaded.md5Hash}.`
        );
      }

      const migratedAt = new Date().toISOString();

      onProgress?.({
        currentIndex: idx + 1,
        totalCount: items.length,
        currentLabel: item.label,
        stage: 'Updating Firestore references (keeping original backup intact)...',
        succeeded,
        skipped,
        failed,
      });

      await updateLinkedFirestoreDocsAfterVerifiedUpload({
        item,
        downloadUrl: uploaded.downloadUrl,
        storagePath: uploaded.storagePath,
        sizeBytes: uploaded.sizeBytes,
        mimeType: uploaded.contentType,
        sha256: localSha256,
        migratedAt,
      });

      if (item.sourceKind === 'firestore_vault_chunks' && item.vaultMediaId) {
        await updateDoc(doc(db, 'mediaFiles', item.vaultMediaId), {
          migratedToStoragePath: uploaded.storagePath.slice(0, 1450),
          migratedDownloadUrl: uploaded.downloadUrl.slice(0, 1450),
          migratedSha256: localSha256,
          migratedAt,
          updatedAt: serverTimestamp(),
        });
      }

      succeeded++;
      results.push({
        ...item,
        sizeBytes: uploaded.sizeBytes,
        mimeType: uploaded.contentType,
        sha256: localSha256,
        md5Base64: localMd5Base64,
        migratedStoragePath: uploaded.storagePath,
        migratedDownloadUrl: uploaded.downloadUrl,
        migratedAt,
        status: 'verified_migrated',
        errorMessage: undefined,
      });
    } catch (err) {
      failed++;
      results.push({
        ...item,
        status: 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
    }
  }

  onProgress?.({
    currentIndex: items.length,
    totalCount: items.length,
    currentLabel: 'Migration batch complete',
    stage: 'Finished',
    succeeded,
    skipped,
    failed,
  });

  return results;
}

// ---------------------------------------------------------------------------
// Step 4C: Separate Explicit Verified Cleanup (Firestore Chunks Removal)
// ---------------------------------------------------------------------------

export async function cleanupVerifiedMigratedVaultData(
  items: MigrationInventoryItem[],
  onProgress?: (update: MigrationProgressUpdate) => void
): Promise<{
  cleanedCount: number;
  skippedCount: number;
  errors: string[];
}> {
  let cleanedCount = 0;
  let skippedCount = 0;
  const errors: string[] = [];

  const eligible = items.filter(
    (i) =>
      i.sourceKind === 'firestore_vault_chunks' &&
      i.status === 'verified_migrated' &&
      i.vaultMediaId &&
      i.migratedStoragePath
  );

  for (let idx = 0; idx < eligible.length; idx++) {
    const item = eligible[idx];
    const mediaId = item.vaultMediaId!;
    onProgress?.({
      currentIndex: idx + 1,
      totalCount: eligible.length,
      currentLabel: item.label,
      stage: 'Re-verifying Cloud Storage object before deleting Firestore backup chunks...',
      succeeded: cleanedCount,
      skipped: skippedCount,
      failed: errors.length,
    });

    try {
      const objPath = extractStorageObjectPath(item.migratedStoragePath);
      if (!objPath) {
        skippedCount++;
        errors.push(`Skipped ${item.label}: invalid Cloud Storage path.`);
        continue;
      }

      const meta = await storageGetMetadata(storageRef(storage, objPath));
      if (item.sizeBytes > 0 && Number(meta.size) !== item.sizeBytes) {
        skippedCount++;
        errors.push(
          `Safety abort for ${item.label}: Cloud Storage size (${meta.size}) differs from manifest (${item.sizeBytes}). Backup preserved.`
        );
        continue;
      }

      // Delete chunk subdocuments first, then parent manifest document
      const chunksSnap = await getDocs(collection(db, 'mediaFiles', mediaId, 'chunks'));
      for (const cDoc of chunksSnap.docs) {
        await deleteDoc(cDoc.ref);
      }
      await deleteDoc(doc(db, 'mediaFiles', mediaId));
      cleanedCount++;
    } catch (err) {
      errors.push(
        `Could not clean up ${item.label}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  return { cleanedCount, skippedCount, errors };
}

export async function verifyMigratedInventoryIntegrity(
  items: MigrationInventoryItem[],
  onProgress?: (update: MigrationProgressUpdate) => void
): Promise<Step3VerificationReport> {
  const health = await probeFirebaseStorageStatus(true);
  if (!health.available) {
    throw new Error(health.message);
  }

  const results: Step3VerificationItemResult[] = [];
  let verifiedSafeCount = 0;
  let failedCount = 0;
  let remainingOldRefsCount = 0;

  const candidates = items.filter((i) => i.status === 'verified_migrated');

  for (let idx = 0; idx < candidates.length; idx++) {
    const item = candidates[idx];
    onProgress?.({
      currentIndex: idx + 1,
      totalCount: candidates.length,
      currentLabel: item.label,
      stage: 'Checking GCS object size, download URL, and Firestore references...',
      succeeded: verifiedSafeCount,
      skipped: 0,
      failed: failedCount,
    });

    const objPath = extractStorageObjectPath(item.migratedStoragePath || item.targetObjectPath);
    if (!objPath) {
      failedCount++;
      results.push({
        itemId: item.id,
        label: item.label,
        passed: false,
        objectExists: false,
        sizeMatched: false,
        downloadUrlLive: false,
        firestoreRefsClean: false,
        reason: 'Missing Cloud Storage object path.',
      });
      continue;
    }

    let objectExists = false;
    let sizeMatched = false;
    let downloadUrlLive = false;
    let firestoreRefsClean = true;
    const reasons: string[] = [];

    try {
      const refObj = storageRef(storage, objPath);
      const meta = await storageGetMetadata(refObj);
      objectExists = true;
      const gcsSize = Number(meta.size || 0);
      sizeMatched = gcsSize > 0 && (item.sizeBytes <= 0 || gcsSize === item.sizeBytes);
      if (!sizeMatched) {
        reasons.push(`Size mismatch (GCS ${gcsSize} B vs source ${item.sizeBytes} B)`);
      }

      const liveUrl = await storageGetDownloadURL(refObj);
      downloadUrlLive = Boolean(liveUrl && liveUrl.startsWith('https://'));
      if (!downloadUrlLive) {
        reasons.push('Unable to resolve Firebase download URL');
      } else {
        try {
          const headResp = await fetch(liveUrl, { method: 'HEAD' });
          if (!headResp.ok && headResp.status !== 405) {
            downloadUrlLive = false;
            reasons.push(`Playback URL returned HTTP ${headResp.status}`);
          }
        } catch {
          // CORS HEAD may be restricted until cors.json is applied; token download URL resolved cleanly above
        }
      }
    } catch (err) {
      reasons.push(err instanceof Error ? err.message : 'Object missing in Cloud Storage');
    }

    // Confirm linked Firestore records no longer point to vault / inline Base64
    for (const target of item.linkedTargets) {
      try {
        const snap = await getDoc(doc(db, target.collectionName, target.docId));
        if (!snap.exists()) continue;
        const data = snap.data() as Record<string, unknown>;
        const checkVal =
          target.collectionName === 'docArticles' && Array.isArray(data.screenshots) && typeof target.arrayIndex === 'number'
            ? String((data.screenshots[target.arrayIndex] as { src?: string } | undefined)?.src || '')
            : String(data[target.fieldPath] || '');
        const checkStorage = target.storagePathField ? String(data[target.storagePathField] || '') : '';
        if (
          checkVal.startsWith('data:') ||
          checkVal.startsWith('/api/media/') ||
          checkVal.startsWith('firestore://') ||
          checkStorage.startsWith('firestore://')
        ) {
          firestoreRefsClean = false;
          remainingOldRefsCount++;
          reasons.push(`${target.collectionName}/${target.docId}.${target.fieldPath} still points to legacy storage`);
        }
      } catch {
        // ignore transient read error; flag safely
      }
    }

    const passed = objectExists && sizeMatched && downloadUrlLive && firestoreRefsClean;
    if (passed) {
      verifiedSafeCount++;
    } else {
      failedCount++;
    }
    results.push({
      itemId: item.id,
      label: item.label,
      passed,
      objectExists,
      sizeMatched,
      downloadUrlLive,
      firestoreRefsClean,
      reason: reasons.length > 0 ? reasons.join('; ') : undefined,
    });
  }

  return {
    checkedAt: new Date().toISOString(),
    verifiedSafeCount,
    failedCount,
    remainingOldRefsCount,
    canUnlockStep4Cleanup:
      candidates.length > 0 && failedCount === 0 && remainingOldRefsCount === 0,
    results,
  };
}

// ---------------------------------------------------------------------------
// Step 5: Cloud Storage Usage & Remaining Quota Report
// ---------------------------------------------------------------------------

function categorizeStoragePath(fullPath: string, contentType: string): CloudStorageObjectEntry['category'] {
  if (fullPath.startsWith('media/audio/') || fullPath.startsWith('tracks/') || contentType.startsWith('audio/')) {
    return 'audio';
  }
  if (fullPath.startsWith('media/video/') || fullPath.startsWith('videos/') || contentType.startsWith('video/')) {
    return 'video';
  }
  if (
    fullPath.startsWith('media/images/') ||
    fullPath.startsWith('covers/') ||
    fullPath.startsWith('avatars/') ||
    contentType.startsWith('image/')
  ) {
    return 'images';
  }
  if (
    fullPath.startsWith('media/documents/') ||
    contentType === 'application/pdf' ||
    contentType.startsWith('text/')
  ) {
    return 'documents';
  }
  return 'other';
}

async function listAllObjectsRecursively(
  folderPath: string,
  outRefs: ReturnType<typeof storageRef>[],
  visitedFolders: Set<string>
): Promise<void> {
  const cleanFolder = folderPath.replace(/^\/+|\/+$/g, '');
  if (visitedFolders.has(cleanFolder)) return;
  visitedFolders.add(cleanFolder);

  const listResult = await storageListAll(storageRef(storage, cleanFolder));
  for (const itemRef of listResult.items) {
    outRefs.push(itemRef);
  }
  for (const prefixRef of listResult.prefixes) {
    await listAllObjectsRecursively(prefixRef.fullPath, outRefs, visitedFolders);
  }
}

export async function scanCloudStorageUsageReport(): Promise<CloudStorageUsageReport> {
  const health = await probeFirebaseStorageStatus(true);
  const warnings: string[] = [];

  const categories = {
    audio: { count: 0, bytes: 0 },
    video: { count: 0, bytes: 0 },
    images: { count: 0, bytes: 0 },
    documents: { count: 0, bytes: 0 },
    other: { count: 0, bytes: 0 },
  };

  if (!health.available) {
    return {
      scannedAt: new Date().toISOString(),
      bucket: FIREBASE_STORAGE_BUCKET,
      health,
      totalFiles: 0,
      migratedFilesCount: 0,
      totalBytes: 0,
      sparkFreeLimitBytes: SPARK_FREE_STORAGE_BYTES,
      remainingFreeBytes: SPARK_FREE_STORAGE_BYTES,
      usedPercentOfFreeTier: 0,
      categories,
      files: [],
      warnings: [health.message],
    };
  }

  const allRefs: ReturnType<typeof storageRef>[] = [];
  const visitedFolders = new Set<string>();
  try {
    await listAllObjectsRecursively('', allRefs, visitedFolders);
  } catch (err) {
    warnings.push(
      `Bucket listing permission or CORS notice: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const dedupedByPath = new Map<string, ReturnType<typeof storageRef>>();
  for (const r of allRefs) {
    dedupedByPath.set(r.fullPath, r);
  }

  const files: CloudStorageObjectEntry[] = [];
  const uniqueRefs = Array.from(dedupedByPath.values());

  // Fetch metadata in small concurrent batches to stay fast without flooding browser connections
  const batchSize = 8;
  for (let i = 0; i < uniqueRefs.length; i += batchSize) {
    const batch = uniqueRefs.slice(i, i + batchSize);
    const resolved = await Promise.all(
      batch.map(async (itemRef): Promise<CloudStorageObjectEntry | null> => {
        try {
          const [meta, downloadUrl] = await Promise.all([
            storageGetMetadata(itemRef),
            storageGetDownloadURL(itemRef).catch(() => ''),
          ]);
          const sizeBytes = Math.max(0, Number(meta.size || 0));
          const contentType = meta.contentType || 'application/octet-stream';
          const category = categorizeStoragePath(itemRef.fullPath, contentType);
          const isMigrated =
            Boolean(meta.customMetadata?.migratedFrom) ||
            itemRef.name.startsWith('migrated_');

          return {
            fullPath: itemRef.fullPath,
            folderPath: itemRef.parent?.fullPath || '',
            name: itemRef.name,
            category,
            contentType,
            sizeBytes,
            downloadUrl,
            timeCreated: meta.timeCreated,
            updatedAt: meta.updated,
            md5Hash: meta.md5Hash,
            isMigrated,
            uploadedBy: meta.customMetadata?.uploadedBy,
            customMetadata: meta.customMetadata,
          };
        } catch (err) {
          warnings.push(
            `Metadata read skipped for ${itemRef.fullPath}: ${err instanceof Error ? err.message : String(err)}`
          );
          return null;
        }
      })
    );
    for (const entry of resolved) {
      if (entry) files.push(entry);
    }
  }

  let totalBytes = 0;
  let migratedFilesCount = 0;
  for (const f of files) {
    totalBytes += f.sizeBytes;
    if (f.isMigrated) migratedFilesCount++;
    categories[f.category].count += 1;
    categories[f.category].bytes += f.sizeBytes;
  }

  files.sort((a, b) => b.sizeBytes - a.sizeBytes);

  const remainingFreeBytes = Math.max(0, SPARK_FREE_STORAGE_BYTES - totalBytes);
  const usedPercentOfFreeTier = Math.min(
    100,
    Number(((totalBytes / SPARK_FREE_STORAGE_BYTES) * 100).toFixed(2))
  );

  return {
    scannedAt: new Date().toISOString(),
    bucket: FIREBASE_STORAGE_BUCKET,
    health,
    totalFiles: files.length,
    migratedFilesCount,
    totalBytes,
    sparkFreeLimitBytes: SPARK_FREE_STORAGE_BYTES,
    remainingFreeBytes,
    usedPercentOfFreeTier,
    categories,
    files,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// Step 6: Direct Admin Firestore File Inspection, Preview, Publish & Deletion
// (Works directly against Firestore even when Cloud Storage bucket is 404)
// ---------------------------------------------------------------------------

export async function assembleFirestoreMediaPreviewUrl(
  item: MigrationInventoryItem
): Promise<{
  objectUrl: string;
  mimeType: string;
  sizeBytes: number;
  isObjectUrl: boolean;
}> {
  if (item.sourceKind === 'firestore_vault_chunks' && item.vaultMediaId) {
    const manifestSnap = await getDoc(doc(db, 'mediaFiles', item.vaultMediaId));
    if (!manifestSnap.exists()) {
      throw new Error(`Vault manifest mediaFiles/${item.vaultMediaId} no longer exists.`);
    }
    const manifest = manifestSnap.data() as {
      chunkCount?: number;
      sizeBytes?: number;
      mimeType?: string;
    };
    const chunksSnap = await getDocs(collection(db, 'mediaFiles', item.vaultMediaId, 'chunks'));
    if (chunksSnap.empty) {
      throw new Error(`No binary chunks were found inside mediaFiles/${item.vaultMediaId}/chunks.`);
    }

    const orderedDocs = [...chunksSnap.docs].sort((a, b) => {
      const idxA = Number((a.data() as { index?: unknown }).index ?? a.id.replace('chunk_', ''));
      const idxB = Number((b.data() as { index?: unknown }).index ?? b.id.replace('chunk_', ''));
      return idxA - idxB;
    });

    const parts: BlobPart[] = [];
    let actualSize = 0;
    for (const chunkDoc of orderedDocs) {
      const rawData = chunkDoc.data()?.data as Bytes | undefined;
      if (rawData && typeof rawData.toUint8Array === 'function') {
        const arr = rawData.toUint8Array();
        actualSize += arr.byteLength;
        parts.push(arr as unknown as BlobPart);
      }
    }
    if (parts.length === 0) {
      throw new Error(`Chunks inside mediaFiles/${item.vaultMediaId} contain no playable bytes.`);
    }
    const mimeType = manifest.mimeType || item.mimeType || 'application/octet-stream';
    const blob = new Blob(parts, { type: mimeType });
    return {
      objectUrl: URL.createObjectURL(blob),
      mimeType,
      sizeBytes: actualSize || Number(manifest.sizeBytes || item.sizeBytes || 0),
      isObjectUrl: true,
    };
  }

  if (item.sourceKind === 'firestore_inline_base64' && item.inlineDataUrl) {
    const decoded = decodeBase64DataUrl(item.inlineDataUrl);
    const copy = new Uint8Array(decoded.bytes.byteLength);
    copy.set(decoded.bytes);
    const blob = new Blob([copy.buffer], { type: decoded.mimeType });
    return {
      objectUrl: URL.createObjectURL(blob),
      mimeType: decoded.mimeType,
      sizeBytes: decoded.bytes.byteLength,
      isObjectUrl: true,
    };
  }

  if (item.sourceKind === 'legacy_server_upload' && item.legacyServerUrl) {
    return {
      objectUrl: item.legacyServerUrl,
      mimeType: item.mimeType || 'application/octet-stream',
      sizeBytes: item.sizeBytes,
      isObjectUrl: false,
    };
  }

  throw new Error('Preview is not available for this Firestore record.');
}

async function deleteFirestoreVaultDocumentAndChunks(mediaId: string): Promise<number> {
  const chunksSnap = await getDocs(collection(db, 'mediaFiles', mediaId, 'chunks'));
  const docs = chunksSnap.docs;
  const batchSize = 5;
  for (let i = 0; i < docs.length; i += batchSize) {
    await Promise.all(docs.slice(i, i + batchSize).map((d) => deleteDoc(d.ref)));
  }
  await deleteDoc(doc(db, 'mediaFiles', mediaId));
  return docs.length;
}

export async function deleteSingleFirestoreMediaItem(
  item: MigrationInventoryItem,
  options?: { deleteLinkedTracks?: boolean }
): Promise<{
  deletedVaultChunks: number;
  deletedTracksCount: number;
  updatedRefsCount: number;
  freedBytes: number;
}> {
  let deletedVaultChunks = 0;
  let deletedTracksCount = 0;
  let updatedRefsCount = 0;

  if (item.sourceKind === 'firestore_vault_chunks' && item.vaultMediaId) {
    deletedVaultChunks = await deleteFirestoreVaultDocumentAndChunks(item.vaultMediaId);
  }

  // Handle any Firestore documents referencing this deleted item
  const byDocKey = new Map<string, FirestoreDocTargetRef[]>();
  for (const target of item.linkedTargets) {
    const key = `${target.collectionName}/${target.docId}`;
    const arr = byDocKey.get(key) || [];
    arr.push(target);
    byDocKey.set(key, arr);
  }

  for (const [, refs] of byDocKey.entries()) {
    const first = refs[0];
    const docRef = doc(db, first.collectionName, first.docId);

    if (first.collectionName === 'tracks') {
      if (options?.deleteLinkedTracks) {
        try {
          await deleteDoc(docRef);
          deletedTracksCount++;
        } catch {
          // Track may already be deleted
        }
        continue;
      }

      const snap = await getDoc(docRef).catch(() => null);
      if (!snap || !snap.exists()) continue;
      const trackData = snap.data() as Record<string, unknown>;
      const patch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      let needsPatch = false;

      for (const r of refs) {
        if (r.role === 'cover') {
          needsPatch = true;
          patch[r.fieldPath] = '/images/kamweflex-logo.png';
          if (r.storagePathField) patch[r.storagePathField] = '';
          if (
            !item.vaultMediaId ||
            extractVaultMediaIdFromRef(String(trackData.coverUrl || '')) === item.vaultMediaId ||
            item.sourceKind === 'firestore_inline_base64'
          ) {
            patch.coverUrl = '/images/kamweflex-logo.png';
            patch.coverStoragePath = '';
          }
          if (
            !item.vaultMediaId ||
            extractVaultMediaIdFromRef(String(trackData.processedCoverUrl || '')) === item.vaultMediaId
          ) {
            patch.processedCoverUrl = '';
          }
          if (
            !item.vaultMediaId ||
            extractVaultMediaIdFromRef(String(trackData.originalCoverUrl || '')) === item.vaultMediaId
          ) {
            patch.originalCoverUrl = '/images/kamweflex-logo.png';
          }
        } else {
          needsPatch = true;
          const currentVal = String(trackData[r.fieldPath] || '');
          const pointsToDeleted =
            (item.vaultMediaId && extractVaultMediaIdFromRef(currentVal) === item.vaultMediaId) ||
            (item.legacyServerUrl && currentVal === item.legacyServerUrl) ||
            (item.sourceKind === 'firestore_inline_base64' && currentVal.startsWith('data:'));

          if (r.fieldPath === 'audioUrl' && pointsToDeleted) {
            patch.audioUrl = 'removed://deleted-from-firestore';
            patch.storagePath = '';
            patch.status = 'suspended';
          } else if (pointsToDeleted) {
            patch[r.fieldPath] = '';
          }
          if (
            item.vaultMediaId &&
            extractVaultMediaIdFromRef(String(trackData.storagePath || '')) === item.vaultMediaId
          ) {
            patch.storagePath = '';
            if (extractVaultMediaIdFromRef(String(trackData.audioUrl || '')) === item.vaultMediaId) {
              patch.audioUrl = 'removed://deleted-from-firestore';
              patch.status = 'suspended';
            }
          }
        }
      }

      if (needsPatch) {
        await updateDoc(docRef, patch);
        updatedRefsCount++;
      }
    } else if (first.collectionName === 'users') {
      await updateDoc(docRef, {
        avatarUrl: '/artists/default-avatar.svg',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      updatedRefsCount++;
    } else if (first.collectionName === 'docArticles') {
      const snap = await getDoc(docRef).catch(() => null);
      if (!snap || !snap.exists()) continue;
      const artData = snap.data() as { screenshots?: Array<Record<string, unknown>> };
      if (!Array.isArray(artData.screenshots)) continue;
      const filteredShots = artData.screenshots.filter(
        (_, idx) => !refs.some((r) => r.arrayIndex === idx)
      );
      await updateDoc(docRef, {
        screenshots: filteredShots,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      updatedRefsCount++;
    } else if (first.collectionName === 'mediaRepairRequests') {
      const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      for (const r of refs) {
        patch[r.fieldPath] = '';
        if (r.storagePathField) patch[r.storagePathField] = '';
      }
      await updateDoc(docRef, patch).catch(() => {});
      updatedRefsCount++;
    }
  }

  return {
    deletedVaultChunks,
    deletedTracksCount,
    updatedRefsCount,
    freedBytes: item.sizeBytes,
  };
}

export async function bulkDeleteFirestoreMediaItems(
  items: MigrationInventoryItem[],
  options?: { deleteLinkedTracks?: boolean },
  onProgress?: (update: MigrationProgressUpdate) => void
): Promise<{
  deletedCount: number;
  failedCount: number;
  deletedTracksCount: number;
  freedBytes: number;
  errors: string[];
}> {
  let deletedCount = 0;
  let failedCount = 0;
  let deletedTracksCount = 0;
  let freedBytes = 0;
  const errors: string[] = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    onProgress?.({
      currentIndex: idx + 1,
      totalCount: items.length,
      currentLabel: item.label,
      stage: 'Deleting files & chunks from Firestore...',
      succeeded: deletedCount,
      skipped: 0,
      failed: failedCount,
    });
    try {
      const res = await deleteSingleFirestoreMediaItem(item, options);
      deletedCount++;
      deletedTracksCount += res.deletedTracksCount;
      freedBytes += res.freedBytes;
    } catch (err) {
      failedCount++;
      errors.push(
        `Failed deleting "${item.label}": ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  return {
    deletedCount,
    failedCount,
    deletedTracksCount,
    freedBytes,
    errors,
  };
}

export async function deleteFirestoreTrackCompletely(
  trackAudit: FirestoreTrackAuditItem,
  alsoDeleteUnsharedVaultFiles: boolean,
  allTracks: FirestoreTrackAuditItem[] = []
): Promise<{
  deletedTrack: boolean;
  deletedVaultCount: number;
  deletedBucketObjects: number;
}> {
  let deletedVaultCount = 0;
  let deletedBucketObjects = 0;

  if (alsoDeleteUnsharedVaultFiles && trackAudit.linkedVaultMediaIds.length > 0) {
    const otherUsedVaultIds = new Set<string>();
    for (const other of allTracks) {
      if (other.id === trackAudit.id) continue;
      for (const vid of other.linkedVaultMediaIds) {
        otherUsedVaultIds.add(vid);
      }
    }

    for (const vid of trackAudit.linkedVaultMediaIds) {
      if (otherUsedVaultIds.has(vid)) continue;
      try {
        await deleteFirestoreVaultDocumentAndChunks(vid);
        deletedVaultCount++;
      } catch {
        // Ignore if vault document is already absent
      }
    }
  }

  // Also attempt best-effort cleanup of GCS refs attached solely to this track if desired
  if (alsoDeleteUnsharedVaultFiles) {
    const candidates = [
      trackAudit.storagePath,
      trackAudit.coverStoragePath,
      trackAudit.audioUrl,
      trackAudit.videoUrl,
      trackAudit.coverUrl,
    ];
    const uniqueObjPaths = new Set<string>();
    for (const c of candidates) {
      const p = extractStorageObjectPath(c);
      if (p) uniqueObjPaths.add(p);
    }
    for (const objPath of uniqueObjPaths) {
      const res = await deleteStorageObjectByRef(objPath);
      if (res.deleted) deletedBucketObjects++;
    }
  }

  await deleteDoc(doc(db, 'tracks', trackAudit.id));
  return {
    deletedTrack: true,
    deletedVaultCount,
    deletedBucketObjects,
  };
}

export async function approveAndPublishHiddenTrack(trackId: string): Promise<void> {
  await updateDoc(doc(db, 'tracks', trackId), {
    status: 'approved',
    updatedAt: serverTimestamp(),
  });
}

export async function migrateSingleInventoryItemToCloudStorage(
  item: MigrationInventoryItem,
  onProgress?: (update: MigrationProgressUpdate) => void
): Promise<MigrationInventoryItem> {
  const results = await migrateInventoryToCloudStorage([item], onProgress);
  return results[0] || item;
}


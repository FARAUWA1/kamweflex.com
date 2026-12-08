import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  History,
  Link2,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  FIREBASE_PROJECT_ID,
  FIREBASE_STORAGE_BUCKET,
  SUPER_ADMIN_EMAIL,
  formatBytes,
} from '../../firebase';
import type { AuditLogEntry, UserPublicProfile } from '../../types';
import type {
  CloudStorageObjectEntry,
  CloudStorageUsageReport,
  InventoryScanResult,
} from '../../services/storageMigrationService';
import {
  computeFolderStats,
  deleteBucketObjectWithHistory,
  deleteStorageRbacRole,
  triggerCsvDownload,
  uploadDirectFileToBucketPath,
  upsertStorageRbacRole,
} from '../../services/storageControlService';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import type {
  BackendStorageDiagnostics,
  BrokenMediaReference,
  ManagedUploadQueueItem,
  MediaReferenceAndCleanupAnalysis,
  StorageControlSubTab,
  StorageDeletionLogRecord,
  StorageHealthCheckItem,
  StorageRbacAssignment,
  StorageRoleLevel,
} from './storageTypes';

export const READY_CORS_JSON = `[
  {
    "origin": [
      "https://kamweflex.com",
      "https://www.kamweflex.com",
      "https://kamweflex-bf4ae.web.app",
      "https://kamweflex-bf4ae.firebaseapp.com",
      "http://localhost:3000",
      "*"
    ],
    "method": ["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS"],
    "responseHeader": [
      "Content-Type",
      "Content-Length",
      "Content-Range",
      "Accept-Ranges",
      "ETag",
      "Cache-Control",
      "Authorization",
      "X-Goog-Upload-Protocol",
      "X-Goog-Upload-Command",
      "X-Goog-Upload-Header-Content-Length",
      "X-Goog-Upload-Header-Content-Type",
      "X-Goog-Upload-Status",
      "X-Goog-Upload-URL",
      "X-Goog-Upload-Offset",
      "X-Goog-Upload-Chunk-Granularity",
      "X-Goog-Resumable",
      "x-goog-meta-*"
    ],
    "maxAgeSeconds": 3600
  }
]`;

interface StorageHealthCleanupAndConfigProps {
  activeSubTab: Extract<
    StorageControlSubTab,
    'health' | 'cleanup' | 'recovery' | 'config' | 'access' | 'reports'
  >;
  diagnostics: BackendStorageDiagnostics | null;
  healthChecks: StorageHealthCheckItem[];
  runningHealthCheck: boolean;
  onRunHealthCheck: () => void;
  usageReport: CloudStorageUsageReport | null;
  inventory: InventoryScanResult | null;
  analysis: MediaReferenceAndCleanupAnalysis | null;
  analyzingCleanup: boolean;
  onRunCleanupAnalysis: () => void;
  deletionLogs: StorageDeletionLogRecord[];
  loadingDeletionLogs: boolean;
  onRefreshDeletionLogs: () => void;
  rbacAssignments: StorageRbacAssignment[];
  users: UserPublicProfile[];
  isSuperAdmin: boolean;
  canWrite: boolean;
  canDelete: boolean;
  auditLogs: AuditLogEntry[];
  uploadQueue: ManagedUploadQueueItem[];
  onRefreshBucket: () => Promise<void>;
  onRefreshRbac: () => Promise<void>;
  onNotify: (message: string, tone: 'success' | 'info' | 'warning' | 'error') => void;
  requestConfirmation: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel: string;
    tone: 'danger' | 'warning';
  }) => Promise<boolean>;
}

export const StorageHealthCleanupAndConfig: React.FC<StorageHealthCleanupAndConfigProps> = ({
  activeSubTab,
  diagnostics,
  healthChecks,
  runningHealthCheck,
  onRunHealthCheck,
  usageReport,
  inventory,
  analysis,
  analyzingCleanup,
  onRunCleanupAnalysis,
  deletionLogs,
  loadingDeletionLogs,
  onRefreshDeletionLogs,
  rbacAssignments,
  users,
  isSuperAdmin,
  canWrite,
  canDelete,
  auditLogs,
  uploadQueue,
  onRefreshBucket,
  onRefreshRbac,
  onNotify,
  requestConfirmation,
}) => {
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const [selectedRbacUid, setSelectedRbacUid] = useState('');
  const [selectedRbacEmail, setSelectedRbacEmail] = useState('');
  const [selectedRbacName, setSelectedRbacName] = useState('');
  const [selectedRbacRole, setSelectedRbacRole] = useState<StorageRoleLevel>('storage_manager');
  const [savingRbac, setSavingRbac] = useState(false);

  const fixBrokenRefInputRef = useRef<HTMLInputElement | null>(null);
  const [fixingBrokenRef, setFixingBrokenRef] = useState<BrokenMediaReference | null>(null);

  const versioningActive = Boolean(diagnostics?.bucketMetadata?.versioningEnabled);

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} copied to clipboard.`, 'success');
    } catch {
      onNotify('Clipboard copy blocked — please copy manually.', 'warning');
    }
  };

  const handleDeleteCleanupEntries = async (
    entries: CloudStorageObjectEntry[],
    label: string
  ) => {
    if (!canDelete || entries.length === 0) return;
    const totalBytes = entries.reduce((s, e) => s + e.sizeBytes, 0);
    const confirmed = await requestConfirmation({
      title: `Confirm ${label} Cleanup`,
      message: `Permanently delete ${entries.length} file(s) totaling ${formatBytes(totalBytes)} from ${FIREBASE_STORAGE_BUCKET}? Each deletion will be recorded in the File Recovery Center log.`,
      confirmLabel: `Delete ${entries.length} File(s)`,
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;

    setCleanupBusy(true);
    try {
      let removed = 0;
      for (const entry of entries) {
        const res = await deleteBucketObjectWithHistory({
          entry,
          linkedDocs: analysis?.linkedDocsByPath[entry.fullPath] || [],
          deletionSource: 'cleanup_assistant',
          versioningActive,
        });
        if (res.deleted) removed++;
      }
      onNotify(`Cleanup removed ${removed} file(s) and logged recovery metadata.`, 'success');
      await onRefreshBucket();
      onRunCleanupAnalysis();
    } finally {
      setCleanupBusy(false);
    }
  };

  const handleAssignRbac = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    const matchedUser = users.find((u) => u.uid === selectedRbacUid);
    const uid = (selectedRbacUid || '').trim();
    const email = (selectedRbacEmail || '').trim();
    const displayName = matchedUser?.stageName || matchedUser?.displayName || selectedRbacName || email;
    if (!uid || !email) {
      onNotify('Select a user or provide both UID and verified email address.', 'warning');
      return;
    }
    setSavingRbac(true);
    try {
      await upsertStorageRbacRole({
        uid,
        email,
        displayName,
        storageRole: selectedRbacRole,
      });
      onNotify(`Assigned ${selectedRbacRole} to ${displayName}.`, 'success');
      setSelectedRbacUid('');
      setSelectedRbacEmail('');
      setSelectedRbacName('');
      await onRefreshRbac();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save RBAC assignment.', 'error');
    } finally {
      setSavingRbac(false);
    }
  };

  const storageAuditLogs = useMemo(
    () =>
      auditLogs.filter(
        (a) =>
          a.action.includes('BUCKET') ||
          a.action.includes('STORAGE') ||
          a.action.includes('MIGRAT') ||
          a.details.toLowerCase().includes('bucket') ||
          a.details.toLowerCase().includes('storage')
      ),
    [auditLogs]
  );

  // =========================================================================
  // 1. STORAGE HEALTH INSPECTOR & BROKEN MEDIA LINKS
  // =========================================================================
  if (activeSubTab === 'health') {
    return (
      <div className="space-y-4">
        <input
          ref={fixBrokenRefInputRef}
          type="file"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file || !fixingBrokenRef) return;
            try {
              const targetFolder =
                fixingBrokenRef.role === 'cover' || fixingBrokenRef.role === 'avatar'
                  ? 'media/images/repaired'
                  : fixingBrokenRef.role === 'video'
                  ? 'media/video/repaired'
                  : 'media/audio/repaired';
              const uploaded = await uploadDirectFileToBucketPath({
                file,
                folderPath: targetFolder,
              });
              const ref = doc(db, fixingBrokenRef.collectionName, fixingBrokenRef.docId);
              const patch: Record<string, unknown> = {
                [fixingBrokenRef.fieldPath]: uploaded.downloadUrl,
                updatedAt: serverTimestamp(),
              };
              if (fixingBrokenRef.storagePathField) {
                patch[fixingBrokenRef.storagePathField] = uploaded.storagePath;
              }
              await updateDoc(ref, patch);
              onNotify(
                `Repaired ${fixingBrokenRef.label} and linked to ${uploaded.objectPath}.`,
                'success'
              );
              await onRefreshBucket();
              onRunCleanupAnalysis();
            } catch (err) {
              onNotify(err instanceof Error ? err.message : 'Repair upload failed.', 'error');
            } finally {
              setFixingBrokenRef(null);
            }
          }}
        />

        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                <Activity className="w-5 h-5 text-cyan-500" />
                <span>Storage Health Inspector</span>
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Tests real backend connectivity, bucket existence, project alignment, CORS headers, and read/write permissions.
              </p>
            </div>
            <button
              type="button"
              disabled={runningHealthCheck}
              onClick={onRunHealthCheck}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${runningHealthCheck ? 'animate-spin' : ''}`} />
              <span>{runningHealthCheck ? 'Running Full Check...' : 'Run Full Storage Health Check'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {healthChecks.map((chk) => (
              <div
                key={chk.id}
                className={`p-4 rounded-2xl border space-y-1.5 ${
                  chk.status === 'pass'
                    ? 'bg-emerald-500/10 border-emerald-500/25'
                    : chk.status === 'warn'
                    ? 'bg-amber-500/10 border-amber-500/25'
                    : chk.status === 'unavailable'
                    ? 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
                    : 'bg-red-500/10 border-red-500/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-extrabold">
                  <span>{chk.label}</span>
                  <span className="uppercase text-[10px] px-2 py-0.5 rounded-lg bg-black/10 dark:bg-white/10">
                    {chk.status}
                  </span>
                </div>
                <p className="text-[11px] opacity-90 leading-relaxed">{chk.summary}</p>
                {chk.remediation && (
                  <p className="text-[11px] font-bold text-orange-500 pt-1">
                    Fix: {chk.remediation}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Media Library Integration: Broken DB Reference Finder */}
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <Link2 className="w-5 h-5 text-orange-500" />
                <span>Media Library Reference &amp; Broken Link Scanner</span>
              </h3>
              <p className="text-xs text-zinc-500">
                Cross-checks Firestore tracks, avatars, and doc screenshots against real files inside {FIREBASE_STORAGE_BUCKET}.
              </p>
            </div>
            <button
              type="button"
              disabled={analyzingCleanup}
              onClick={onRunCleanupAnalysis}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${analyzingCleanup ? 'animate-spin' : ''}`} />
              <span>Scan Linked DB References</span>
            </button>
          </div>

          {!analysis ? (
            <div className="text-xs text-zinc-500">
              Click <strong>Scan Linked DB References</strong> to check every track, artist avatar, and doc screenshot.
            </div>
          ) : analysis.brokenDbReferences.length === 0 ? (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Zero broken media links detected across scanned Firestore records.</span>
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {analysis.brokenDbReferences.map((brk) => (
                <div
                  key={brk.id}
                  className="p-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-extrabold truncate">
                      {brk.label} ({brk.collectionName}/{brk.docId}.{brk.fieldPath})
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 truncate">{brk.brokenRef}</div>
                    <div className="text-[11px] text-amber-600 dark:text-amber-300">{brk.reason}</div>
                  </div>
                  {canWrite && usageReport?.health.available && (
                    <button
                      type="button"
                      onClick={() => {
                        setFixingBrokenRef(brk);
                        fixBrokenRefInputRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-600 text-white font-bold shrink-0 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Replace File</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. STORAGE CLEANUP ASSISTANT
  // =========================================================================
  if (activeSubTab === 'cleanup') {
    const duplicateDeletes = (analysis?.duplicateGroups || []).flatMap((g) => g.files.slice(1));
    return (
      <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <RefreshCw className="w-5 h-5 text-orange-500" />
              <span>Storage Cleanup Assistant</span>
            </h3>
            <p className="text-xs text-zinc-500">
              Identifies unlinked orphaned files, exact MD5 byte duplicates, and incomplete/0-byte temp files. Nothing is deleted without your explicit confirmation.
            </p>
          </div>
          <button
            type="button"
            disabled={analyzingCleanup}
            onClick={onRunCleanupAnalysis}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${analyzingCleanup ? 'animate-spin' : ''}`} />
            <span>{analyzingCleanup ? 'Analyzing Bucket...' : 'Analyze Cleanup Savings'}</span>
          </button>
        </div>

        {!analysis ? (
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
            Run cleanup analysis to inspect orphans, MD5 duplicates, and reclaimable space.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] font-extrabold uppercase text-zinc-500">Potential Savings</div>
                <div className="text-xl font-black text-emerald-500 mt-1">
                  {formatBytes(analysis.potentialReclaimableBytes)}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] font-extrabold uppercase text-zinc-500">Orphaned Files</div>
                <div className="text-xl font-black text-amber-500 mt-1">
                  {analysis.orphanedBucketFiles.length}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] font-extrabold uppercase text-zinc-500">Duplicate Groups</div>
                <div className="text-xl font-black text-cyan-500 mt-1">
                  {analysis.duplicateGroups.length}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] font-extrabold uppercase text-zinc-500">Temp / 0-Byte Files</div>
                <div className="text-xl font-black mt-1">{analysis.tempOrIncompleteFiles.length}</div>
              </div>
            </div>

            {/* Duplicate Groups */}
            {analysis.duplicateGroups.length > 0 && (
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold">Exact MD5 Duplicates ({duplicateDeletes.length} extra copy/copies)</div>
                  {canDelete && (
                    <button
                      type="button"
                      disabled={cleanupBusy}
                      onClick={() => void handleDeleteCleanupEntries(duplicateDeletes, 'MD5 Duplicate')}
                      className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      Remove Extra Duplicates
                    </button>
                  )}
                </div>
                {analysis.duplicateGroups.map((grp) => (
                  <div key={grp.md5Hash} className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-[11px] space-y-1">
                    <div className="font-mono font-bold">
                      MD5 {grp.md5Hash} &bull; {grp.files.length} copies &bull; Wasted {formatBytes(grp.wastedBytes)}
                    </div>
                    {grp.files.map((f, idx) => (
                      <div key={f.fullPath} className="text-zinc-500 truncate">
                        {idx === 0 ? '[KEEP] ' : '[DUP] '}
                        {f.fullPath} ({formatBytes(f.sizeBytes)})
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {/* Orphaned Files */}
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="font-extrabold">
                  Unlinked Bucket Files ({analysis.orphanedBucketFiles.length})
                </div>
                {canDelete && analysis.orphanedBucketFiles.length > 0 && (
                  <button
                    type="button"
                    disabled={cleanupBusy}
                    onClick={() =>
                      void handleDeleteCleanupEntries(analysis.orphanedBucketFiles, 'Orphaned Files')
                    }
                    className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    Delete All Orphans
                  </button>
                )}
              </div>
              {analysis.orphanedBucketFiles.length === 0 ? (
                <div className="text-zinc-500">Every file inside the bucket is actively linked to a database record.</div>
              ) : (
                <div className="max-h-56 overflow-y-auto space-y-1.5">
                  {analysis.orphanedBucketFiles.map((f) => (
                    <div
                      key={f.fullPath}
                      className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-zinc-200/50 dark:border-zinc-800 last:border-0"
                    >
                      <span className="font-mono truncate">{f.fullPath}</span>
                      <span className="shrink-0 font-bold">{formatBytes(f.sizeBytes)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  // =========================================================================
  // 3. FILE RECOVERY CENTER
  // =========================================================================
  if (activeSubTab === 'recovery') {
    const verStatus = diagnostics?.bucketMetadata?.versioningEnabled;
    return (
      <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <History className="w-5 h-5 text-emerald-500" />
              <span>File Recovery Center &amp; Deletion Ledger</span>
            </h3>
            <p className="text-xs text-zinc-500">
              Tracks every deletion made through the Storage Control Center and displays real GCS Object Versioning recovery availability.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingDeletionLogs}
            onClick={onRefreshDeletionLogs}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDeletionLogs ? 'animate-spin' : ''}`} />
            <span>Refresh Ledger</span>
          </button>
        </div>

        <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 text-xs space-y-1.5">
          <div className="font-extrabold">
            Bucket Object Versioning Status:{' '}
            <span className="text-cyan-500">
              {verStatus === true
                ? 'Enabled (Previous object generations recoverable in GCP Cloud Console)'
                : verStatus === false
                ? 'Disabled (Enable GCS Soft Delete or Object Versioning to restore overwritten/deleted blobs)'
                : 'Unavailable (Verify in Google Cloud Console -> Cloud Storage -> Protection)'}
            </span>
          </div>
          <p className="text-[11px] text-zinc-500">
            KamweFlex records every deletion path, size, MD5 hash, actor, and timestamp in <span className="font-mono">/storageDeletionLogs</span> so you can restore archived generations in Google Cloud Storage or audit what changed.
          </p>
        </div>

        {deletionLogs.length === 0 ? (
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/50 text-xs text-zinc-500">
            No file deletions recorded yet.
          </div>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {deletionLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span className="font-mono truncate">{log.objectPath}</span>
                  <span className="shrink-0 text-orange-500">{formatBytes(log.sizeBytes)}</span>
                </div>
                <div className="text-[11px] text-zinc-500 flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>Source: {log.deletionSource}</span>
                  <span>By: {log.actorEmail}</span>
                  <span>At: {log.deletedAtIso ? new Date(log.deletedAtIso).toLocaleString() : '—'}</span>
                  {log.md5Hash && <span className="font-mono">MD5: {log.md5Hash}</span>}
                </div>
                {log.linkedDocsSummary && (
                  <div className="text-[11px] text-zinc-500">Links: {log.linkedDocsSummary}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 4. BUCKET CONFIGURATION & ACTIVATION / CORS GUIDE
  // =========================================================================
  if (activeSubTab === 'config') {
    const bm = diagnostics?.bucketMetadata;
    return (
      <div className="space-y-4">
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-cyan-500" />
            <h3 className="text-base sm:text-lg font-extrabold">Bucket Configuration &amp; CORS Setup</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
              <div className="text-[10px] font-extrabold uppercase text-zinc-500">Primary Bucket</div>
              <div className="font-mono font-bold mt-1 break-all">{FIREBASE_STORAGE_BUCKET}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
              <div className="text-[10px] font-extrabold uppercase text-zinc-500">Project ID</div>
              <div className="font-mono font-bold mt-1">{FIREBASE_PROJECT_ID}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
              <div className="text-[10px] font-extrabold uppercase text-zinc-500">Location &amp; Class</div>
              <div className="font-bold mt-1">
                {bm ? `${bm.location || 'Unavailable'} / ${bm.storageClass || 'Standard'}` : 'Unavailable'}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
              <div className="text-[10px] font-extrabold uppercase text-zinc-500">Public Access Prevention</div>
              <div className="font-bold mt-1">{bm?.publicAccessPrevention || 'Unavailable'}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
              <div className="text-[10px] font-extrabold uppercase text-zinc-500">Object Versioning</div>
              <div className="font-bold mt-1">
                {bm ? (bm.versioningEnabled ? 'Enabled' : 'Disabled') : 'Unavailable'}
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
              <div className="text-[10px] font-extrabold uppercase text-zinc-500">Lifecycle / CORS Rules</div>
              <div className="font-bold mt-1">
                {bm
                  ? `${bm.lifecycleRuleCount} lifecycle • ${bm.corsConfigured ? 'CORS active' : 'No CORS rules'}`
                  : 'Unavailable'}
              </div>
            </div>
          </div>

          {diagnostics?.bucketMetadataUnavailableReason && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-300">
              <strong>Live GCS Metadata Notice:</strong> {diagnostics.bucketMetadataUnavailableReason}
            </div>
          )}

          {/* Ready-to-Apply Activation & CORS Guide */}
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-3 text-xs">
            <div className="font-extrabold">
              Firebase Console Activation &amp; Browser CORS Setup ({SUPER_ADMIN_EMAIL})
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-zinc-600 dark:text-zinc-300">
              <li>
                Open Firebase Console as <strong>{SUPER_ADMIN_EMAIL}</strong> &rarr; select{' '}
                <strong>Kamweflex ({FIREBASE_PROJECT_ID})</strong> &rarr; click{' '}
                <strong>Storage &rarr; Get Started</strong>.
              </li>
              <li>
                Go to <strong>Storage &rarr; Rules</strong> and publish the repository&apos;s{' '}
                <span className="font-mono">storage.rules</span> file.
              </li>
              <li>
                Open Google Cloud Shell, save <span className="font-mono">cors.json</span>, and apply CORS to enable browser audio/video streaming &amp; direct uploads.
              </li>
            </ol>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => void copyText('cors.json', READY_CORS_JSON)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-200 dark:bg-zinc-800 font-bold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy cors.json</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    'gsutil cors command',
                    `gsutil cors set cors.json gs://${FIREBASE_STORAGE_BUCKET}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-orange-600 text-white font-bold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy gsutil cors Command</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 5. ACCESS CONTROL & RBAC PERMISSIONS
  // =========================================================================
  if (activeSubTab === 'access') {
    return (
      <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-500" />
          <h3 className="text-base sm:text-lg font-extrabold">
            Storage Access Control &amp; Role Permissions
          </h3>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-xs space-y-1">
          <div className="font-extrabold text-emerald-600 dark:text-emerald-400">
            Sole Account Owner: {SUPER_ADMIN_EMAIL}
          </div>
          <p className="text-zinc-600 dark:text-zinc-300">
            Only verified Super Admin <span className="font-bold">{SUPER_ADMIN_EMAIL}</span> can grant or revoke Storage Control roles, run Step 4 database chunk cleanup, or modify Firebase/IAM rules.
          </p>
        </div>

        {/* Permission Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 space-y-1">
            <div className="font-extrabold text-emerald-500">Super Admin</div>
            <p className="text-[11px] text-zinc-500">
              Full bucket read/write/delete, 4-step migration &amp; Step 4 cleanup, RBAC management, signed link generation, CSV exports.
            </p>
          </div>
          <div className="p-3.5 rounded-2xl border border-cyan-500/30 bg-cyan-500/5 space-y-1">
            <div className="font-extrabold text-cyan-500">Storage Manager</div>
            <p className="text-[11px] text-zinc-500">
              Browse files, upload, create folders, copy/move/rename, run Step 1–3 migration checks, cleanup duplicates (no RBAC edits or Step 4 purge).
            </p>
          </div>
          <div className="p-3.5 rounded-2xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 space-y-1">
            <div className="font-extrabold">Read-Only Admin</div>
            <p className="text-[11px] text-zinc-500">
              View bucket usage analytics, health diagnostics, browse/preview files, inspect DB links, and export audit CSV reports only.
            </p>
          </div>
        </div>

        {isSuperAdmin && (
          <form
            onSubmit={handleAssignRbac}
            className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-3 text-xs"
          >
            <div className="font-extrabold">Assign Storage Control Role</div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <select
                value={selectedRbacUid}
                onChange={(e) => {
                  const uid = e.target.value;
                  setSelectedRbacUid(uid);
                  const found = users.find((u) => u.uid === uid);
                  if (found) {
                    setSelectedRbacName(found.stageName || found.displayName);
                  }
                }}
                className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
              >
                <option value="">Select existing user...</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.stageName || u.displayName} ({u.role})
                  </option>
                ))}
              </select>
              <input
                type="email"
                value={selectedRbacEmail}
                onChange={(e) => setSelectedRbacEmail(e.target.value)}
                placeholder="Verified Gmail / Email"
                className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
              />
              <select
                value={selectedRbacRole}
                onChange={(e) => setSelectedRbacRole(e.target.value as StorageRoleLevel)}
                className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 font-bold"
              >
                <option value="storage_manager">Storage Manager</option>
                <option value="read_only_admin">Read-Only Admin</option>
              </select>
              <button
                type="submit"
                disabled={savingRbac}
                className="px-4 py-2 rounded-xl bg-orange-600 text-white font-extrabold cursor-pointer disabled:opacity-50"
              >
                {savingRbac ? 'Saving...' : 'Save Role'}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2 text-xs">
          <div className="font-extrabold">Assigned Storage Roles ({rbacAssignments.length})</div>
          {rbacAssignments.length === 0 ? (
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/50 text-zinc-500">
              Only sole Super Admin ({SUPER_ADMIN_EMAIL}) currently holds Storage Control access.
            </div>
          ) : (
            rbacAssignments.map((r) => (
              <div
                key={r.uid}
                className="p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="font-bold">
                    {r.displayName} ({r.email})
                  </div>
                  <div className="text-[11px] font-mono text-zinc-500">
                    UID: {r.uid} &bull; Role: {r.storageRole}
                  </div>
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteStorageRbacRole(r.uid, r.email);
                      onNotify(`Revoked storage access for ${r.email}.`, 'info');
                      await onRefreshRbac();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-bold cursor-pointer"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 6. CSV REPORTS & STORAGE AUDIT LOGS
  // =========================================================================
  const files = usageReport?.files || [];
  return (
    <div className="space-y-4">
      <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-cyan-500" />
          <h3 className="text-base sm:text-lg font-extrabold">
            Exportable CSV Reports &amp; Storage Audit Trail
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <button
            type="button"
            onClick={() => {
              triggerCsvDownload(
                `kamweflex-bucket-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
                ['FullPath', 'Name', 'Category', 'ContentType', 'SizeBytes', 'UpdatedAt', 'MD5Hash', 'Migrated'],
                files.map((f) => [
                  f.fullPath,
                  f.name,
                  f.category,
                  f.contentType,
                  f.sizeBytes,
                  f.updatedAt || f.timeCreated || '',
                  f.md5Hash || '',
                  f.isMigrated ? 'Yes' : 'No',
                ])
              );
              onNotify('Exported Bucket File Inventory CSV.', 'success');
            }}
            className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 hover:border-cyan-500/40 text-left space-y-1 cursor-pointer"
          >
            <div className="font-extrabold flex items-center gap-1.5">
              <Download className="w-4 h-4 text-cyan-500" />
              <span>File Inventory CSV</span>
            </div>
            <div className="text-[11px] text-zinc-500">{files.length} bucket object(s)</div>
          </button>

          <button
            type="button"
            onClick={() => {
              const stats = computeFolderStats(files);
              triggerCsvDownload(
                `kamweflex-folder-usage-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Folder', 'FileCount', 'BytesUsed', 'FormattedSize'],
                stats.map((s) => [s.label, s.fileCount, s.bytes, formatBytes(s.bytes)])
              );
              onNotify('Exported Folder Usage Summary CSV.', 'success');
            }}
            className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 hover:border-cyan-500/40 text-left space-y-1 cursor-pointer"
          >
            <div className="font-extrabold flex items-center gap-1.5">
              <Download className="w-4 h-4 text-orange-500" />
              <span>Usage Summary CSV</span>
            </div>
            <div className="text-[11px] text-zinc-500">Breakdown by bucket folder</div>
          </button>

          <button
            type="button"
            onClick={() => {
              const items = inventory?.items || [];
              triggerCsvDownload(
                `kamweflex-migration-audit-${new Date().toISOString().slice(0, 10)}.csv`,
                ['ID', 'SourceKind', 'Label', 'TargetObjectPath', 'SizeBytes', 'Status', 'SHA256', 'Error'],
                items.map((i) => [
                  i.id,
                  i.sourceKind,
                  i.label,
                  i.targetObjectPath,
                  i.sizeBytes,
                  i.status,
                  i.sha256 || '',
                  i.errorMessage || '',
                ])
              );
              onNotify('Exported Migration Audit CSV.', 'success');
            }}
            className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 hover:border-cyan-500/40 text-left space-y-1 cursor-pointer"
          >
            <div className="font-extrabold flex items-center gap-1.5">
              <Download className="w-4 h-4 text-emerald-500" />
              <span>Migration Audit CSV</span>
            </div>
            <div className="text-[11px] text-zinc-500">{inventory?.items.length || 0} scanned item(s)</div>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerCsvDownload(
                `kamweflex-upload-deletion-history-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Type', 'NameOrPath', 'SizeBytes', 'Status', 'Actor', 'Timestamp', 'Detail'],
                [
                  ...uploadQueue.map((u) => [
                    'UPLOAD',
                    u.objectPath || `${u.targetFolder}/${u.fileName}`,
                    u.sizeBytes,
                    u.status,
                    SUPER_ADMIN_EMAIL,
                    u.completedAtIso || u.createdAtIso,
                    u.errorMessage || u.statusText,
                  ]),
                  ...deletionLogs.map((d) => [
                    'DELETION',
                    d.objectPath,
                    d.sizeBytes,
                    d.deletionSource,
                    d.actorEmail,
                    d.deletedAtIso,
                    d.linkedDocsSummary || '',
                  ]),
                ]
              );
              onNotify('Exported Upload & Deletion History CSV.', 'success');
            }}
            className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 hover:border-cyan-500/40 text-left space-y-1 cursor-pointer"
          >
            <div className="font-extrabold flex items-center gap-1.5">
              <Download className="w-4 h-4 text-cyan-500" />
              <span>Upload &amp; Deletion CSV</span>
            </div>
            <div className="text-[11px] text-zinc-500">Queue failures + deletion log</div>
          </button>
        </div>

        {/* Storage Audit Log Feed */}
        <div className="space-y-2 pt-2">
          <div className="font-extrabold text-xs flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-orange-500" />
            <span>Storage Control Audit Events ({storageAuditLogs.length})</span>
          </div>
          {storageAuditLogs.length === 0 ? (
            <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/50 text-xs text-zinc-500">
              No storage events logged yet in this session history.
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {storageAuditLogs.slice(0, 50).map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 text-xs space-y-0.5"
                >
                  <div className="font-extrabold text-cyan-500">{log.action}</div>
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-300">{log.details}</div>
                  <div className="text-[10px] text-zinc-500">By {log.actorName}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

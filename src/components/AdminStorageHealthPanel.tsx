import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  FileSpreadsheet,
  Folder,
  History,
  LayoutDashboard,
  RefreshCw,
  Settings,
  Shield,
  UploadCloud,
} from 'lucide-react';
import {
  FIREBASE_PROJECT_ID,
  FIREBASE_STORAGE_BUCKET,
  SUPER_ADMIN_EMAIL,
  auth,
  formatBytes,
} from '../firebase';
import { usePlatform } from '../context/PlatformContext';
import {
  type CloudStorageUsageReport,
  type InventoryScanResult,
  type MigrationInventoryItem,
  type MigrationProgressUpdate,
  type Step3VerificationReport,
  cleanupVerifiedMigratedVaultData,
  deleteSingleFirestoreMediaItem,
  migrateInventoryToCloudStorage,
  scanCloudStorageUsageReport,
  scanFirestoreMediaInventory,
  verifyMigratedInventoryIntegrity,
} from '../services/storageMigrationService';
import {
  analyzeMediaReferencesAndCleanup,
  buildStorageAlerts,
  createBucketFolderMarker,
  fetchBackendStorageDiagnostics,
  fetchStorageDeletionLogs,
  fetchStorageRbacRoles,
  isSupportedUploadFile,
  logStorageDeletionRecord,
  recordStorageAuditEvent,
  runBackendStorageHealthCheck,
  sanitizeFolderInputPath,
  uploadDirectFileToBucketPath,
} from '../services/storageControlService';
import type {
  BackendStorageDiagnostics,
  ManagedUploadQueueItem,
  MediaReferenceAndCleanupAnalysis,
  StorageControlSubTab,
  StorageDeletionLogRecord,
  StorageHealthCheckItem,
  StorageRbacAssignment,
  StorageRoleLevel,
} from './storage-center/storageTypes';
import { StorageOverviewAndMigration } from './storage-center/StorageOverviewAndMigration';
import { FirestoreFilesManager } from './storage-center/FirestoreFilesManager';
import { BucketFileManager } from './storage-center/BucketFileManager';
import { StorageUploadCenter } from './storage-center/StorageUploadCenter';
import { StorageHealthCleanupAndConfig } from './storage-center/StorageHealthCleanupAndConfig';

const SUB_TABS: Array<{
  id: StorageControlSubTab;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'overview', label: 'Overview & Migration', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
  { id: 'firestore', label: 'Firestore Files', icon: <Database className="w-3.5 h-3.5" /> },
  { id: 'browser', label: 'Bucket File Manager', icon: <Folder className="w-3.5 h-3.5" /> },
  { id: 'uploads', label: 'Upload Center', icon: <UploadCloud className="w-3.5 h-3.5" /> },
  { id: 'health', label: 'Health Inspector', icon: <Activity className="w-3.5 h-3.5" /> },
  { id: 'cleanup', label: 'Cleanup Assistant', icon: <RefreshCw className="w-3.5 h-3.5" /> },
  { id: 'recovery', label: 'File Recovery', icon: <History className="w-3.5 h-3.5" /> },
  { id: 'config', label: 'Bucket Config', icon: <Settings className="w-3.5 h-3.5" /> },
  { id: 'access', label: 'Permissions', icon: <Shield className="w-3.5 h-3.5" /> },
  { id: 'reports', label: 'Reports & CSV', icon: <FileSpreadsheet className="w-3.5 h-3.5" /> },
];

export const AdminStorageHealthPanel: React.FC = () => {
  const {
    isAdmin,
    isSuperAdmin,
    users,
    auditLogs,
    pushToast,
    requestConfirmation,
  } = usePlatform();

  const [activeSubTab, setActiveSubTab] = useState<StorageControlSubTab>('overview');

  // Bucket Usage, Health & Backend Diagnostics
  const [usageReport, setUsageReport] = useState<CloudStorageUsageReport | null>(null);
  const [scanningUsage, setScanningUsage] = useState(false);
  const [diagnostics, setDiagnostics] = useState<BackendStorageDiagnostics | null>(null);
  const [healthChecks, setHealthChecks] = useState<StorageHealthCheckItem[]>([]);
  const [runningHealthCheck, setRunningHealthCheck] = useState(false);

  // Migration (4 Protected Steps)
  const [inventory, setInventory] = useState<InventoryScanResult | null>(null);
  const [scanningInventory, setScanningInventory] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [verifyingStep3, setVerifyingStep3] = useState(false);
  const [cleaningUp, setCleaningUp] = useState(false);
  const [deletingFirestoreItemId, setDeletingFirestoreItemId] = useState<string | null>(null);
  const [step3Report, setStep3Report] = useState<Step3VerificationReport | null>(null);
  const [progressState, setProgressState] = useState<MigrationProgressUpdate | null>(null);

  // Reference Analysis, Cleanup, Recovery, RBAC & Upload Queue
  const [analysis, setAnalysis] = useState<MediaReferenceAndCleanupAnalysis | null>(null);
  const [analyzingCleanup, setAnalyzingCleanup] = useState(false);
  const [deletionLogs, setDeletionLogs] = useState<StorageDeletionLogRecord[]>([]);
  const [loadingDeletionLogs, setLoadingDeletionLogs] = useState(false);
  const [rbacAssignments, setRbacAssignments] = useState<StorageRbacAssignment[]>([]);
  const [uploadQueue, setUploadQueue] = useState<ManagedUploadQueueItem[]>([]);
  const queueRef = useRef<ManagedUploadQueueItem[]>([]);
  queueRef.current = uploadQueue;

  const currentUid = auth.currentUser?.uid || '';
  const effectiveStorageRole: StorageRoleLevel = useMemo(() => {
    if (isSuperAdmin) return 'super_admin';
    const explicit = rbacAssignments.find((r) => r.uid === currentUid)?.storageRole;
    if (explicit) return explicit;
    return isAdmin ? 'storage_manager' : 'read_only_admin';
  }, [isSuperAdmin, rbacAssignments, currentUid, isAdmin]);

  const canWrite = effectiveStorageRole === 'super_admin' || effectiveStorageRole === 'storage_manager';
  const canDelete = effectiveStorageRole === 'super_admin' || effectiveStorageRole === 'storage_manager';

  const loadDiagnostics = useCallback(async () => {
    try {
      const diag = await fetchBackendStorageDiagnostics();
      setDiagnostics(diag);
      return diag;
    } catch {
      return null;
    }
  }, []);

  const handleScanUsage = useCallback(async () => {
    setScanningUsage(true);
    try {
      const [report] = await Promise.all([
        scanCloudStorageUsageReport(),
        loadDiagnostics(),
      ]);
      setUsageReport(report);
      if (report.health.available) {
        const refAnalysis = await analyzeMediaReferencesAndCleanup(report.files);
        setAnalysis(refAnalysis);
      }
      return report;
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Unable to inspect Cloud Storage bucket.',
        'error'
      );
      return null;
    } finally {
      setScanningUsage(false);
    }
  }, [loadDiagnostics, pushToast]);

  const handleScanFirestore = useCallback(async () => {
    setScanningInventory(true);
    try {
      const result = await scanFirestoreMediaInventory();
      setInventory(result);
      setStep3Report(null);
      return result;
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to scan Firestore media collections.',
        'error'
      );
      return null;
    } finally {
      setScanningInventory(false);
    }
  }, [pushToast]);

  const handleRunHealthCheck = useCallback(async () => {
    setRunningHealthCheck(true);
    try {
      const [backendRes, report] = await Promise.all([
        runBackendStorageHealthCheck(),
        scanCloudStorageUsageReport(),
        loadDiagnostics(),
      ]);
      setUsageReport(report);
      const clientCheck: StorageHealthCheckItem = {
        id: 'client_bucket_probe',
        label: 'Browser Direct Bucket Probe & CORS',
        status: report.health.available
          ? 'pass'
          : report.health.state === 'not_initialized'
          ? 'fail'
          : 'warn',
        summary: report.health.message,
        remediation: report.health.available
          ? undefined
          : 'Open Firebase Console -> Storage -> Get Started, then apply cors.json from Bucket Config.',
      };
      setHealthChecks([...backendRes.checks, clientCheck]);
      if (report.health.available) {
        const refAnalysis = await analyzeMediaReferencesAndCleanup(report.files);
        setAnalysis(refAnalysis);
      }
      pushToast('Storage Health Check finished.', report.health.available ? 'success' : 'warning');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Health check failed.', 'error');
    } finally {
      setRunningHealthCheck(false);
    }
  }, [loadDiagnostics, pushToast]);

  const handleRunCleanupAnalysis = useCallback(async () => {
    setAnalyzingCleanup(true);
    try {
      const report = usageReport || (await handleScanUsage());
      const result = await analyzeMediaReferencesAndCleanup(report?.files || []);
      setAnalysis(result);
      pushToast(
        `Analysis complete: ${result.orphanedBucketFiles.length} orphan(s), ${result.duplicateGroups.length} duplicate group(s), ${result.brokenDbReferences.length} broken DB link(s).`,
        'info'
      );
    } finally {
      setAnalyzingCleanup(false);
    }
  }, [usageReport, handleScanUsage, pushToast]);

  const handleRefreshDeletionLogs = useCallback(async () => {
    setLoadingDeletionLogs(true);
    try {
      const logs = await fetchStorageDeletionLogs(120);
      setDeletionLogs(logs);
    } finally {
      setLoadingDeletionLogs(false);
    }
  }, []);

  const handleRefreshRbac = useCallback(async () => {
    const roles = await fetchStorageRbacRoles();
    setRbacAssignments(roles);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void handleScanUsage();
    void handleScanFirestore();
    void handleRefreshDeletionLogs();
    void handleRefreshRbac();
    void handleRunHealthCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  // Step 2 Migration
  const handleRunMigration = async () => {
    if (!canWrite) return;
    const report = await handleScanUsage();
    if (!report?.health.available) {
      pushToast(
        'Initialize Cloud Storage in Firebase Console (Storage -> Get Started) first, then click Recheck Bucket.',
        'warning'
      );
      return;
    }

    const currentInventory = inventory || (await handleScanFirestore());
    if (!currentInventory || currentInventory.items.length === 0) {
      pushToast('No Firestore vault or Base64 media files require migration.', 'success');
      return;
    }

    setMigrating(true);
    setStep3Report(null);
    setProgressState({
      currentIndex: 0,
      totalCount: currentInventory.items.length,
      currentLabel: 'Starting migration...',
      stage: 'Preparing SHA-256 & MD5 integrity checks...',
      succeeded: 0,
      skipped: 0,
      failed: 0,
    });

    try {
      const updatedItems: MigrationInventoryItem[] = await migrateInventoryToCloudStorage(
        currentInventory.items,
        (u) => setProgressState(u)
      );
      const pendingCount = updatedItems.filter((i) => i.status === 'pending' || i.status === 'error').length;
      const verifiedMigratedCount = updatedItems.filter((i) => i.status === 'verified_migrated').length;
      const totalBytesToMigrate = updatedItems
        .filter((i) => i.status !== 'verified_migrated' && i.status !== 'cleaned_up')
        .reduce((s, i) => s + i.sizeBytes, 0);

      setInventory({
        ...currentInventory,
        scannedAt: new Date().toISOString(),
        items: updatedItems,
        pendingCount,
        verifiedMigratedCount,
        totalBytesToMigrate,
      });

      await recordStorageAuditEvent(
        'STORAGE_MIGRATION_BATCH_RUN',
        `Migrated ${verifiedMigratedCount} item(s) to ${FIREBASE_STORAGE_BUCKET}; ${pendingCount} remaining.`
      );
      pushToast(
        `Migration finished: ${verifiedMigratedCount} copied to Cloud Storage. Run Step 3 Verify Integrity before any cleanup.`,
        pendingCount > 0 ? 'warning' : 'success'
      );
      await handleScanUsage();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Migration failed.', 'error');
    } finally {
      setMigrating(false);
    }
  };

  // Step 3 Verification
  const handleRunStep3Verify = async () => {
    if (!inventory) return;
    setVerifyingStep3(true);
    setProgressState({
      currentIndex: 0,
      totalCount: inventory.items.filter((i) => i.status === 'verified_migrated').length,
      currentLabel: 'Verifying migrated objects...',
      stage: 'Checking GCS object sizes, live URLs & Firestore links...',
      succeeded: 0,
      skipped: 0,
      failed: 0,
    });
    try {
      const report = await verifyMigratedInventoryIntegrity(inventory.items, (u) =>
        setProgressState(u)
      );
      setStep3Report(report);
      await recordStorageAuditEvent(
        'STORAGE_MIGRATION_STEP3_VERIFY',
        `Step 3 Integrity Check: ${report.verifiedSafeCount} verified safe, ${report.failedCount} failed, ${report.remainingOldRefsCount} remaining old refs.`
      );
      pushToast(
        report.canUnlockStep4Cleanup
          ? `Step 3 Passed! All ${report.verifiedSafeCount} object(s) verified live & clean.`
          : `Step 3 found ${report.failedCount} issue(s) and ${report.remainingOldRefsCount} old DB ref(s). Step 4 stays safely locked.`,
        report.canUnlockStep4Cleanup ? 'success' : 'warning'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Step 3 verification failed.', 'error');
    } finally {
      setVerifyingStep3(false);
    }
  };

  // Step 4 Guarded Cleanup
  const handleRunStep4Cleanup = async () => {
    if (!isSuperAdmin || !inventory || !step3Report?.canUnlockStep4Cleanup) return;
    const eligible = inventory.items.filter(
      (i) => i.sourceKind === 'firestore_vault_chunks' && i.status === 'verified_migrated'
    );
    if (eligible.length === 0) return;

    const confirmed = await requestConfirmation({
      title: 'Clean up verified Firestore backup chunks?',
      message: `Step 3 verified ${eligible.length} file(s) inside Cloud Storage with zero remaining database references to old vault copies. Proceeding removes ONLY the old /mediaFiles chunks from Firestore.`,
      confirmLabel: `Clean ${eligible.length} Old Copies`,
      cancelLabel: 'Keep Backups',
      tone: 'warning',
    });
    if (!confirmed) return;

    setCleaningUp(true);
    try {
      const res = await cleanupVerifiedMigratedVaultData(inventory.items, (u) =>
        setProgressState(u)
      );
      for (const item of eligible) {
        await logStorageDeletionRecord({
          objectPath: `firestore://mediaFiles/${item.vaultMediaId}`,
          fileName: item.fileName,
          contentType: item.mimeType,
          sizeBytes: item.sizeBytes,
          deletionSource: 'migration_cleanup',
          linkedDocsSummary: `Replaced by ${item.migratedStoragePath || item.targetObjectPath}`,
          versioningActive: Boolean(diagnostics?.bucketMetadata?.versioningEnabled),
        });
      }
      await recordStorageAuditEvent(
        'STORAGE_STEP4_CLEANUP',
        `Removed ${res.cleanedCount} verified migrated /mediaFiles chunk sets (skipped ${res.skippedCount}).`
      );
      pushToast(
        `Cleaned ${res.cleanedCount} old Firestore backup(s). Skipped: ${res.skippedCount}.`,
        res.errors.length > 0 ? 'warning' : 'success'
      );
      await handleScanFirestore();
      await handleScanUsage();
      await handleRefreshDeletionLogs();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Step 4 cleanup failed.', 'error');
    } finally {
      setCleaningUp(false);
    }
  };

  // Direct single-item Firestore deletion from Overview inventory list
  const handleDeleteSingleInventoryItem = async (item: MigrationInventoryItem) => {
    if (!canDelete) {
      pushToast('Read-Only Admin cannot delete files from Firestore.', 'warning');
      return;
    }
    const confirmed = await requestConfirmation({
      title: 'Delete File from Firestore?',
      message: item.linkedTrackTitle
        ? `Delete "${item.fileName}" (${formatBytes(item.sizeBytes)}) from Firestore? It is currently linked to "${item.linkedTrackTitle}" (${item.linkedTrackStatus || 'track'}).`
        : `Permanently delete "${item.fileName}" (${formatBytes(item.sizeBytes)}) from Firestore? This file is not displayed live on the website.`,
      confirmLabel: 'Delete from Firestore',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;

    setDeletingFirestoreItemId(item.id);
    try {
      const res = await deleteSingleFirestoreMediaItem(item, { deleteLinkedTracks: false });
      await logStorageDeletionRecord({
        objectPath: item.vaultMediaId
          ? `firestore://mediaFiles/${item.vaultMediaId}`
          : `firestore://inline/${item.id}`,
        fileName: item.fileName,
        contentType: item.mimeType,
        sizeBytes: item.sizeBytes,
        deletionSource: 'migration_cleanup',
        linkedDocsSummary: item.visibilityReason || 'Deleted directly from Overview Inventory',
        versioningActive: Boolean(diagnostics?.bucketMetadata?.versioningEnabled),
      });
      await recordStorageAuditEvent(
        'FIRESTORE_FILE_DELETED',
        `Deleted "${item.fileName}" (${formatBytes(item.sizeBytes)}, ${res.deletedVaultChunks} chunks) from Firestore.`
      );
      pushToast(`Deleted "${item.fileName}" from Firestore.`, 'success');
      await Promise.all([handleScanFirestore(), handleRefreshDeletionLogs()]);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Unable to delete file from Firestore.',
        'error'
      );
    } finally {
      setDeletingFirestoreItemId(null);
    }
  };

  // Managed Upload Queue Runner
  const startUploadItem = useCallback(
    async (item: ManagedUploadQueueItem) => {
      const ac = new AbortController();
      setUploadQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? { ...q, status: 'uploading', abortController: ac, errorMessage: undefined, statusText: 'Starting upload...' }
            : q
        )
      );

      try {
        const res = await uploadDirectFileToBucketPath({
          file: item.file,
          folderPath: item.targetFolder,
          signal: ac.signal,
          onProgress: (info) => {
            setUploadQueue((prev) =>
              prev.map((q) =>
                q.id === item.id
                  ? {
                      ...q,
                      bytesTransferred: info.bytesTransferred,
                      percent: info.percent,
                      speedBytesPerSec: info.speedBytesPerSec,
                      etaSeconds: info.etaSeconds,
                      statusText: `Uploading... ${info.percent}%`,
                    }
                  : q
              )
            );
          },
        });

        setUploadQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'completed',
                  bytesTransferred: res.sizeBytes,
                  percent: 100,
                  speedBytesPerSec: 0,
                  etaSeconds: 0,
                  objectPath: res.objectPath,
                  downloadUrl: res.downloadUrl,
                  completedAtIso: new Date().toISOString(),
                  statusText: 'Uploaded & verified in bucket.',
                }
              : q
          )
        );
        void handleScanUsage();
      } catch (err) {
        const canceled = ac.signal.aborted;
        const msg = err instanceof Error ? err.message : String(err);
        setUploadQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: canceled ? 'canceled' : 'failed',
                  speedBytesPerSec: 0,
                  etaSeconds: null,
                  errorMessage: canceled ? undefined : msg,
                  statusText: canceled ? 'Canceled by administrator.' : 'Upload failed.',
                }
              : q
          )
        );
      }
    },
    [handleScanUsage]
  );

  const handleEnqueueUploads = useCallback(
    (files: FileList | File[], folderPath: string) => {
      if (!canWrite) {
        pushToast('Read-Only Admin cannot upload files to the bucket.', 'warning');
        return;
      }
      const cleanFolder = sanitizeFolderInputPath(folderPath) || 'media/uploads';
      const arr = Array.from(files);
      const newItems: ManagedUploadQueueItem[] = [];

      for (const file of arr) {
        const check = isSupportedUploadFile(file);
        const id = `up_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        newItems.push({
          id,
          file,
          targetFolder: cleanFolder,
          fileName: file.name,
          sizeBytes: file.size,
          mimeType: check.mimeType,
          status: check.valid ? 'queued' : 'failed',
          bytesTransferred: 0,
          percent: 0,
          speedBytesPerSec: 0,
          etaSeconds: null,
          statusText: check.valid ? 'Queued for upload...' : 'Validation error',
          errorMessage: check.valid ? undefined : check.reason,
          createdAtIso: new Date().toISOString(),
        });
      }

      setUploadQueue((prev) => [...newItems, ...prev]);
      setActiveSubTab('uploads');
      for (const item of newItems) {
        if (item.status === 'queued') {
          void startUploadItem(item);
        }
      }
    },
    [canWrite, pushToast, startUploadItem]
  );

  const handleCancelUpload = (id: string) => {
    const found = queueRef.current.find((q) => q.id === id);
    found?.abortController?.abort();
  };

  const handleRetryUpload = (id: string) => {
    const found = queueRef.current.find((q) => q.id === id);
    if (found) void startUploadItem(found);
  };

  const handleCreateFolder = async (folderPath: string) => {
    try {
      const created = await createBucketFolderMarker(folderPath);
      pushToast(`Created folder "${created}/" inside ${FIREBASE_STORAGE_BUCKET}.`, 'success');
      await handleScanUsage();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to create folder.', 'error');
    }
  };

  const alerts = useMemo(
    () =>
      buildStorageAlerts({
        usageReport,
        diagnostics,
        failedUploadsCount: uploadQueue.filter((u) => u.status === 'failed').length,
        brokenRefsCount: analysis?.brokenDbReferences.length ?? 0,
        orphansCount: analysis?.orphanedBucketFiles.length ?? 0,
      }),
    [usageReport, diagnostics, uploadQueue, analysis]
  );

  if (!isAdmin) return null;

  const isBucketReady = Boolean(usageReport?.health?.available);
  const healthState = usageReport?.health?.state;

  return (
    <div className="space-y-5">
      {/* Hero Banner Card matching Screenshots 1 & 4 */}
      <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-cyan-500/15 text-cyan-500 text-[11px] font-black tracking-wider uppercase">
              <Cloud className="w-3.5 h-3.5" />
              <span>Google Cloud Storage Control Center</span>
            </span>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Cloud Storage Health, Quota &amp; Safe Migration
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 max-w-2xl leading-relaxed">
              Plain-English storage inspector, 5.00 GB free-tier meter, direct Bucket File Manager, and 4-step zero-loss migration from Firestore into your primary Cloud Storage bucket.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleScanUsage()}
              disabled={scanningUsage}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {scanningUsage ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-500" />
              ) : isBucketReady ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              )}
              <span>
                {scanningUsage
                  ? 'Checking Bucket...'
                  : isBucketReady
                  ? 'Primary Bucket Connected'
                  : healthState === 'not_initialized'
                  ? 'Bucket Not Activated Yet (404)'
                  : 'CORS / Network Attention Needed'}
              </span>
            </button>
          </div>
        </div>

        {/* Project / Bucket / Sole Owner Strip */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-zinc-500 pt-1 border-t border-zinc-200/70 dark:border-zinc-800">
          <span>
            Bucket: <strong className="font-mono text-zinc-700 dark:text-zinc-200">{FIREBASE_STORAGE_BUCKET}</strong>
          </span>
          <span>
            Project: <strong className="font-mono text-zinc-700 dark:text-zinc-200">{FIREBASE_PROJECT_ID}</strong>
          </span>
          <span>
            Sole Owner: <strong className="text-emerald-500">{SUPER_ADMIN_EMAIL}</strong>
          </span>
          <span>
            Your Storage Role:{' '}
            <strong className="uppercase text-cyan-500">{effectiveStorageRole.replace(/_/g, ' ')}</strong>
          </span>
          {usageReport && (
            <span>
              Bucket Used: <strong className="text-orange-500">{formatBytes(usageReport.totalBytes)}</strong>
            </span>
          )}
        </div>

        {/* Control Center Sub-Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1">
          {SUB_TABS.map((tab) => {
            const active = activeSubTab === tab.id;
            const uploadBadge =
              tab.id === 'uploads'
                ? uploadQueue.filter((q) => q.status === 'uploading' || q.status === 'queued' || q.status === 'failed').length
                : 0;
            const firestoreBadge =
              tab.id === 'firestore' && inventory
                ? inventory.items.length
                : 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-orange-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {uploadBadge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-black/25 text-[10px] font-black">
                    {uploadBadge}
                  </span>
                )}
                {firestoreBadge > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-black/25 text-[10px] font-black">
                    {firestoreBadge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-View */}
      {activeSubTab === 'overview' && (
        <StorageOverviewAndMigration
          usageReport={usageReport}
          inventory={inventory}
          step3Report={step3Report}
          alerts={alerts}
          scanningUsage={scanningUsage}
          scanningInventory={scanningInventory}
          migrating={migrating}
          verifyingStep3={verifyingStep3}
          cleaningUp={cleaningUp}
          progressState={progressState}
          canWrite={canWrite}
          canDelete={canDelete}
          isSuperAdmin={isSuperAdmin}
          deletingItemId={deletingFirestoreItemId}
          onScanUsage={() => void handleScanUsage()}
          onScanFirestore={() => void handleScanFirestore()}
          onRunMigration={() => void handleRunMigration()}
          onRunStep3Verify={() => void handleRunStep3Verify()}
          onRunStep4Cleanup={() => void handleRunStep4Cleanup()}
          onDeleteInventoryItem={(item) => void handleDeleteSingleInventoryItem(item)}
          onJumpToTab={setActiveSubTab}
        />
      )}

      {activeSubTab === 'firestore' && (
        <FirestoreFilesManager
          inventory={inventory}
          scanningInventory={scanningInventory}
          isBucketReady={isBucketReady}
          canWrite={canWrite}
          canDelete={canDelete}
          isSuperAdmin={isSuperAdmin}
          versioningActive={Boolean(diagnostics?.bucketMetadata?.versioningEnabled)}
          onRescanFirestore={handleScanFirestore}
          onRefreshBucket={handleScanUsage}
          onRefreshDeletionLogs={handleRefreshDeletionLogs}
          onNotify={pushToast}
          requestConfirmation={requestConfirmation}
        />
      )}

      {activeSubTab === 'browser' && (
        <BucketFileManager
          isBucketReady={isBucketReady}
          files={usageReport?.files || []}
          linkedDocsByPath={analysis?.linkedDocsByPath || {}}
          versioningActive={Boolean(diagnostics?.bucketMetadata?.versioningEnabled)}
          canWrite={canWrite}
          canDelete={canDelete}
          onEnqueueUploads={handleEnqueueUploads}
          onCreateFolder={handleCreateFolder}
          onRefreshBucket={async () => {
            await handleScanUsage();
          }}
          onNotify={pushToast}
          requestConfirmation={requestConfirmation}
        />
      )}

      {activeSubTab === 'uploads' && (
        <StorageUploadCenter
          isBucketReady={isBucketReady}
          canWrite={canWrite}
          queue={uploadQueue}
          onEnqueueUploads={handleEnqueueUploads}
          onCancelUpload={handleCancelUpload}
          onRetryUpload={handleRetryUpload}
          onClearCompleted={() =>
            setUploadQueue((prev) => prev.filter((q) => q.status !== 'completed'))
          }
        />
      )}

      {(activeSubTab === 'health' ||
        activeSubTab === 'cleanup' ||
        activeSubTab === 'recovery' ||
        activeSubTab === 'config' ||
        activeSubTab === 'access' ||
        activeSubTab === 'reports') && (
        <StorageHealthCleanupAndConfig
          activeSubTab={activeSubTab}
          diagnostics={diagnostics}
          healthChecks={healthChecks}
          runningHealthCheck={runningHealthCheck}
          onRunHealthCheck={() => void handleRunHealthCheck()}
          usageReport={usageReport}
          inventory={inventory}
          analysis={analysis}
          analyzingCleanup={analyzingCleanup}
          onRunCleanupAnalysis={() => void handleRunCleanupAnalysis()}
          deletionLogs={deletionLogs}
          loadingDeletionLogs={loadingDeletionLogs}
          onRefreshDeletionLogs={() => void handleRefreshDeletionLogs()}
          rbacAssignments={rbacAssignments}
          users={users}
          isSuperAdmin={isSuperAdmin}
          canWrite={canWrite}
          canDelete={canDelete}
          auditLogs={auditLogs}
          uploadQueue={uploadQueue}
          onRefreshBucket={async () => {
            await handleScanUsage();
          }}
          onRefreshRbac={handleRefreshRbac}
          onNotify={pushToast}
          requestConfirmation={requestConfirmation}
        />
      )}
    </div>
  );
};

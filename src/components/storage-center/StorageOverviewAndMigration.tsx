import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Database,
  FileAudio,
  FileText,
  Folder,
  HardDrive,
  Image as ImageIcon,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Video,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatBytes } from '../../firebase';
import {
  type CloudStorageUsageReport,
  type InventoryScanResult,
  type MigrationInventoryItem,
  type MigrationProgressUpdate,
  SPARK_FREE_STORAGE_BYTES,
  type Step3VerificationReport,
} from '../../services/storageMigrationService';
import {
  buildUploadTimelineSeries,
  computeFolderStats,
} from '../../services/storageControlService';
import type {
  StorageControlSubTab,
  StorageQuotaAlert,
} from './storageTypes';

interface StorageOverviewAndMigrationProps {
  usageReport: CloudStorageUsageReport | null;
  inventory: InventoryScanResult | null;
  step3Report: Step3VerificationReport | null;
  alerts: StorageQuotaAlert[];
  scanningUsage: boolean;
  scanningInventory: boolean;
  migrating: boolean;
  verifyingStep3: boolean;
  cleaningUp: boolean;
  progressState: MigrationProgressUpdate | null;
  canWrite: boolean;
  canDelete: boolean;
  isSuperAdmin: boolean;
  deletingItemId?: string | null;
  onScanUsage: () => void;
  onScanFirestore: () => void;
  onRunMigration: () => void;
  onRunStep3Verify: () => void;
  onRunStep4Cleanup: () => void;
  onDeleteInventoryItem?: (item: MigrationInventoryItem) => void;
  onJumpToTab: (tab: StorageControlSubTab) => void;
}

export const StorageOverviewAndMigration: React.FC<StorageOverviewAndMigrationProps> = ({
  usageReport,
  inventory,
  step3Report,
  alerts,
  scanningUsage,
  scanningInventory,
  migrating,
  verifyingStep3,
  cleaningUp,
  progressState,
  canWrite,
  canDelete,
  isSuperAdmin,
  deletingItemId,
  onScanUsage,
  onScanFirestore,
  onRunMigration,
  onRunStep3Verify,
  onRunStep4Cleanup,
  onDeleteInventoryItem,
  onJumpToTab,
}) => {
  const [timelineGranularity, setTimelineGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [showStep4Preview, setShowStep4Preview] = useState(false);

  const isBucketReady = Boolean(usageReport?.health?.available);
  const usedBytes = usageReport?.totalBytes ?? 0;
  const remainingBytes = usageReport?.remainingFreeBytes ?? SPARK_FREE_STORAGE_BYTES;
  const usedPct = usageReport?.usedPercentOfFreeTier ?? 0;
  const totalBucketFiles = usageReport?.totalFiles ?? 0;

  const folderStats = useMemo(
    () => computeFolderStats(usageReport?.files || []),
    [usageReport]
  );

  const timelineData = useMemo(
    () => buildUploadTimelineSeries(usageReport?.files || [], timelineGranularity),
    [usageReport, timelineGranularity]
  );

  const largestFiles = useMemo(
    () => (usageReport?.files || []).filter((f) => f.name !== '.keep').slice(0, 5),
    [usageReport]
  );

  const recentFiles = useMemo(() => {
    const arr = [...(usageReport?.files || [])].filter((f) => f.name !== '.keep');
    arr.sort((a, b) => {
      const ta = new Date(a.updatedAt || a.timeCreated || 0).getTime();
      const tb = new Date(b.updatedAt || b.timeCreated || 0).getTime();
      return tb - ta;
    });
    return arr.slice(0, 5);
  }, [usageReport]);

  const categoryChartData = useMemo(() => {
    if (!usageReport) return [];
    return [
      {
        name: 'Audio',
        mb: Number((usageReport.categories.audio.bytes / (1024 * 1024)).toFixed(2)),
        files: usageReport.categories.audio.count,
      },
      {
        name: 'Video',
        mb: Number((usageReport.categories.video.bytes / (1024 * 1024)).toFixed(2)),
        files: usageReport.categories.video.count,
      },
      {
        name: 'Images',
        mb: Number((usageReport.categories.images.bytes / (1024 * 1024)).toFixed(2)),
        files: usageReport.categories.images.count,
      },
      {
        name: 'Docs',
        mb: Number((usageReport.categories.documents.bytes / (1024 * 1024)).toFixed(2)),
        files: usageReport.categories.documents.count,
      },
      {
        name: 'Other',
        mb: Number((usageReport.categories.other.bytes / (1024 * 1024)).toFixed(2)),
        files: usageReport.categories.other.count,
      },
    ];
  }, [usageReport]);

  const vaultItems = useMemo(
    () => (inventory?.items || []).filter((i) => i.sourceKind === 'firestore_vault_chunks'),
    [inventory]
  );
  const vaultBytesTotal = useMemo(
    () => vaultItems.reduce((s, i) => s + i.sizeBytes, 0),
    [vaultItems]
  );
  const inlineBase64Items = useMemo(
    () => (inventory?.items || []).filter((i) => i.sourceKind === 'firestore_inline_base64'),
    [inventory]
  );
  const verifiedMigratedItems = useMemo(
    () => (inventory?.items || []).filter((i) => i.status === 'verified_migrated'),
    [inventory]
  );
  const step4CleanupCandidates = useMemo(
    () =>
      (inventory?.items || []).filter(
        (i) => i.sourceKind === 'firestore_vault_chunks' && i.status === 'verified_migrated'
      ),
    [inventory]
  );
  const step4Unlocked = Boolean(
    isSuperAdmin &&
      canDelete &&
      step3Report?.canUnlockStep4Cleanup &&
      step4CleanupCandidates.length > 0
  );

  return (
    <div className="space-y-5">
      {/* Live Storage Alerts */}
      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((al) => (
            <div
              key={al.id}
              className={`rounded-2xl p-3.5 border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs ${
                al.severity === 'critical'
                  ? 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                  : al.severity === 'warning'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                  : 'bg-cyan-500/10 border-cyan-500/25 text-cyan-700 dark:text-cyan-300'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold">{al.title}</div>
                  <div className="text-[11px] opacity-90 mt-0.5">{al.message}</div>
                </div>
              </div>
              {al.actionTab && (
                <button
                  type="button"
                  onClick={() => onJumpToTab(al.actionTab!)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/15 font-extrabold text-[11px] shrink-0 cursor-pointer"
                >
                  <span>Inspect</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Card 1: Cloud Storage Usage vs. 5.00 GB Spark Free Tier (Matching Screenshot 1 & 4) */}
      <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-5 h-5 text-orange-500 shrink-0" />
            <h3 className="text-base sm:text-lg font-extrabold">
              Cloud Storage Usage vs. 5.00 GB Spark Free Tier
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-extrabold ${
                usedPct >= 85
                  ? 'text-red-500'
                  : usedPct >= 70
                  ? 'text-amber-500'
                  : 'text-orange-500'
              }`}
            >
              {scanningUsage ? 'Checking...' : `${usedPct}% Used`}
            </span>
            <button
              type="button"
              onClick={onScanUsage}
              disabled={scanningUsage}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[11px] font-bold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${scanningUsage ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-3 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              usedPct >= 95
                ? 'bg-red-500'
                : usedPct >= 70
                ? 'bg-amber-500'
                : 'bg-gradient-to-r from-orange-500 via-amber-500 to-cyan-500'
            }`}
            style={{
              width: `${Math.min(100, Math.max(usedBytes > 0 ? 2 : 0, usedPct))}%`,
            }}
          />
        </div>

        {/* 4 Metric Tiles matching Screenshot */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-extrabold text-zinc-500 uppercase tracking-wide">
              Used in Bucket
            </div>
            <div className="text-xl font-black mt-1.5 font-mono">
              {scanningUsage && !usageReport ? '—' : formatBytes(usedBytes)}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-extrabold text-zinc-500 uppercase tracking-wide">
              Remaining Free
            </div>
            <div className="text-xl font-black text-emerald-500 mt-1.5 font-mono">
              {formatBytes(remainingBytes)}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-extrabold text-zinc-500 uppercase tracking-wide">
              Free Plan Limit
            </div>
            <div className="text-xl font-black mt-1.5 font-mono">5.00 GB</div>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-extrabold text-zinc-500 uppercase tracking-wide">
              Total Bucket Files
            </div>
            <div className="text-xl font-black mt-1.5 font-mono">
              {usageReport ? totalBucketFiles.toLocaleString() : '0'}
            </div>
          </div>
        </div>

        {/* Storage Plan Note */}
        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
          <strong>Storage Plan Note:</strong> Firebase Spark (free) includes{' '}
          <strong>5.00 GB</strong> total storage and <strong>1 GB/day</strong> free
          downloads. If your catalog grows beyond 5 GB or streams heavily, upgrading to{' '}
          <strong>Blaze (Pay-as-you-go)</strong> automatically gives pay-per-GB scaling with
          zero downtime.
        </p>

        {/* Bucket Usage by Folder */}
        <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <Folder className="w-4 h-4 text-cyan-500" />
              <span>Bucket Usage by Folder</span>
            </div>
            {isBucketReady && folderStats.length > 0 && (
              <button
                type="button"
                onClick={() => onJumpToTab('browser')}
                className="text-[11px] font-extrabold text-cyan-500 hover:underline cursor-pointer"
              >
                Open in Bucket File Manager &rarr;
              </button>
            )}
          </div>

          {!isBucketReady ? (
            <div className="text-xs text-zinc-500 text-center py-3">
              Bucket not initialized yet (showing 0 bytes).
            </div>
          ) : folderStats.length === 0 ? (
            <div className="text-xs text-zinc-500 text-center py-3">
              Bucket is connected and empty (0 files stored yet).
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {folderStats.map((fs) => {
                const share =
                  usedBytes > 0 ? Math.max(2, Math.round((fs.bytes / usedBytes) * 100)) : 0;
                return (
                  <div
                    key={fs.folder}
                    className="p-3 rounded-xl bg-white dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="font-mono truncate">{fs.label}</span>
                      <span className="text-cyan-500 shrink-0">{formatBytes(fs.bytes)}</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-cyan-500 rounded-full"
                        style={{ width: `${share}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {fs.fileCount} file(s) &bull; {share}% of bucket
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Real Usage Analytics & Growth Charts (Only populated from real bucket telemetry) */}
      <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-cyan-500" />
              <span>Bucket Storage Analytics &amp; Top Files</span>
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Real-time analytics computed strictly from your active Cloud Storage object metadata.
            </p>
          </div>
          <div className="flex items-center gap-1">
            {(['daily', 'weekly', 'monthly'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setTimelineGranularity(g)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold capitalize cursor-pointer ${
                  timelineGranularity === g
                    ? 'bg-cyan-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {!isBucketReady || totalBucketFiles === 0 ? (
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
            {!isBucketReady
              ? 'Storage charts & timeline telemetry are currently Unavailable until the bucket is initialized in Firebase Console.'
              : 'No objects uploaded to Cloud Storage yet. Upload files in Bucket File Manager or migrate from Firestore to populate real usage charts.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="text-xs font-extrabold">Storage Footprint by Type (MB)</div>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="mb" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="text-xs font-extrabold">
                Upload Activity Timeline ({timelineGranularity})
              </div>
              {timelineData.length === 0 ? (
                <div className="text-xs text-zinc-500 py-12 text-center">
                  Object creation timestamps unavailable.
                </div>
              ) : (
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={timelineData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                      <XAxis dataKey="period" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="megabytes" fill="#f97316" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="text-xs font-extrabold">Largest Files in Bucket</div>
              <div className="space-y-1.5">
                {largestFiles.map((f) => (
                  <div
                    key={f.fullPath}
                    className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-zinc-200/50 dark:border-zinc-800/70 last:border-0"
                  >
                    <span className="truncate font-mono">{f.fullPath}</span>
                    <span className="font-extrabold text-orange-500 shrink-0">
                      {formatBytes(f.sizeBytes)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="text-xs font-extrabold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-cyan-500" />
                <span>Recently Uploaded / Modified</span>
              </div>
              <div className="space-y-1.5">
                {recentFiles.map((f) => {
                  const Icon =
                    f.category === 'audio'
                      ? FileAudio
                      : f.category === 'video'
                      ? Video
                      : f.category === 'images'
                      ? ImageIcon
                      : FileText;
                  return (
                    <div
                      key={f.fullPath}
                      className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-zinc-200/50 dark:border-zinc-800/70 last:border-0"
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Icon className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                        <span className="truncate">{f.name}</span>
                      </span>
                      <span className="text-zinc-500 shrink-0">
                        {f.updatedAt ? new Date(f.updatedAt).toLocaleDateString() : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Card 2: Safe Firestore -> Cloud Storage Migration (4 Protected Steps) — Matching Screenshots 2, 3, 4 */}
      <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-orange-500 shrink-0" />
            <h3 className="text-base sm:text-lg font-extrabold">
              Safe Firestore &rarr; Cloud Storage Migration (4 Protected Steps)
            </h3>
          </div>
          <p className="text-xs text-zinc-500 leading-relaxed">
            Existing Firestore files stay untouched during migration until Step 3 verifies
            every checksum, byte count, and live playback link.
          </p>
        </div>

        {/* 6 KPI Tiles matching Screenshot 4 */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-extrabold text-zinc-500 uppercase tracking-wide">
              Firestore Vault Files
            </div>
            <div className="text-2xl font-black mt-1">
              {inventory ? vaultItems.length : '—'}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {inventory ? formatBytes(vaultBytesTotal) : 'Click Scan below'}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-extrabold text-zinc-500 uppercase tracking-wide">
              Pending Migration
            </div>
            <div className="text-2xl font-black text-amber-500 mt-1">
              {inventory ? inventory.pendingCount : '—'}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">Vault + Base64</div>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-extrabold text-zinc-500 uppercase tracking-wide">
              Migrated to GCS
            </div>
            <div className="text-2xl font-black text-cyan-500 mt-1">
              {inventory ? inventory.verifiedMigratedCount : '—'}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">Ready for verify</div>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-extrabold text-zinc-500 uppercase tracking-wide">
              Verified Safe
            </div>
            <div className="text-2xl font-black text-emerald-500 mt-1">
              {step3Report ? step3Report.verifiedSafeCount : 0}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">Checksum matched</div>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-extrabold text-zinc-500 uppercase tracking-wide">
              Tracks in GCS
            </div>
            <div className="text-2xl font-black mt-1">
              {inventory ? inventory.tracksUsingGcsCount : '—'}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">Using bucket URLs</div>
          </div>

          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[11px] font-extrabold text-zinc-500 uppercase tracking-wide">
              Inline Base64
            </div>
            <div className="text-2xl font-black mt-1">
              {inventory ? inlineBase64Items.length : '—'}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              Avatars / Voices / Docs
            </div>
          </div>
        </div>

        {/* Live Migration / Verification Progress Bar */}
        {(migrating || verifyingStep3 || cleaningUp) && progressState && (
          <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 space-y-2 text-xs">
            <div className="flex items-center justify-between font-extrabold gap-2">
              <span className="truncate">
                [{progressState.currentIndex}/{progressState.totalCount}] {progressState.currentLabel}
              </span>
              <span className="shrink-0">
                ✓ {progressState.succeeded} &bull; Skipped {progressState.skipped} &bull; Errors {progressState.failed}
              </span>
            </div>
            <div className="text-[11px] text-zinc-600 dark:text-zinc-300">
              {progressState.stage}
            </div>
            <div className="w-full h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-cyan-500 transition-all"
                style={{
                  width: `${
                    progressState.totalCount > 0
                      ? Math.round((progressState.currentIndex / progressState.totalCount) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {/* 4 Protected Steps Cards matching Screenshot 2 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* STEP 1 • READ-ONLY */}
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-black tracking-wider uppercase text-zinc-500">
                Step 1 &bull; Read-Only
              </div>
              <div className="text-base font-extrabold">Scan Firestore Media</div>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Checks tracks, avatars, voice notes, repair requests &amp; docs without modifying
                anything.
              </p>
            </div>
            <button
              type="button"
              onClick={onScanFirestore}
              disabled={scanningInventory || migrating || verifyingStep3 || cleaningUp}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanningInventory ? 'animate-spin' : ''}`} />
              <span>{scanningInventory ? 'Scanning Firestore...' : '1. Scan Firestore Media'}</span>
            </button>
          </div>

          {/* STEP 2 • COPY & RE-LINK */}
          <div className="p-4 rounded-2xl bg-orange-500/10 border border-orange-500/30 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-black tracking-wider uppercase text-orange-500">
                Step 2 &bull; Copy &amp; Re-Link
              </div>
              <div className="text-base font-extrabold">Migrate to Cloud Storage</div>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                Uploads media to Google Cloud Storage with MD5 &amp; SHA-256 checks. Keeps
                Firestore backups safe.
              </p>
            </div>
            <button
              type="button"
              onClick={onRunMigration}
              disabled={!canWrite || migrating || verifyingStep3 || cleaningUp || !isBucketReady}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>
                {!isBucketReady
                  ? '2. Migrate Safely (Bucket Required)'
                  : migrating
                  ? 'Migrating...'
                  : '2. Migrate Safely'}
              </span>
            </button>
          </div>

          {/* STEP 3 • INTEGRITY CHECK */}
          <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-black tracking-wider uppercase text-cyan-500">
                Step 3 &bull; Integrity Check
              </div>
              <div className="text-base font-extrabold">Verify Files &amp; URLs</div>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                Confirms file sizes, checksums, and live playback URLs inside Cloud Storage before
                any cleanup.
              </p>
            </div>
            <button
              type="button"
              onClick={onRunStep3Verify}
              disabled={
                verifyingStep3 ||
                migrating ||
                cleaningUp ||
                !isBucketReady ||
                verifiedMigratedItems.length === 0
              }
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{verifyingStep3 ? 'Verifying...' : '3. Verify Integrity'}</span>
            </button>
          </div>

          {/* STEP 4 • GUARDED CLEANUP */}
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-black tracking-wider uppercase text-emerald-500">
                Step 4 &bull; Guarded Cleanup
              </div>
              <div className="text-base font-extrabold">Free Firestore Space</div>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                Locked until Step 3 verifies files and zero database references remain to old vault
                copies.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              {step4CleanupCandidates.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowStep4Preview((v) => !v)}
                  className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline text-left cursor-pointer"
                >
                  {showStep4Preview ? 'Hide' : 'Preview'} {step4CleanupCandidates.length} eligible backup(s)
                </button>
              )}
              <button
                type="button"
                onClick={onRunStep4Cleanup}
                disabled={!step4Unlocked || cleaningUp || migrating || verifyingStep3}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
              >
                {step4Unlocked ? <Trash2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>
                  {cleaningUp ? 'Cleaning Old Copies...' : '4. Clean Verified Old Copies'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Step 3 Results Banner */}
        {step3Report && (
          <div
            className={`p-3.5 rounded-2xl border text-xs ${
              step3Report.canUnlockStep4Cleanup
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
            }`}
          >
            <div className="font-extrabold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Step 3 Integrity Check ({new Date(step3Report.checkedAt).toLocaleTimeString()}):{' '}
                {step3Report.verifiedSafeCount} verified safe, {step3Report.failedCount} failed,{' '}
                {step3Report.remainingOldRefsCount} old DB reference(s) remaining.
              </span>
            </div>
          </div>
        )}

        {/* Step 4 Eligible Cleanup Preview */}
        {showStep4Preview && step4CleanupCandidates.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
            <div className="font-extrabold">
              Preview: Firestore /mediaFiles Backups Eligible After Step 3 Verification
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1.5">
              {step4CleanupCandidates.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-[11px] font-mono py-1 border-b border-zinc-200/50 dark:border-zinc-800 last:border-0"
                >
                  <span className="truncate">
                    /mediaFiles/{item.vaultMediaId} ({item.fileName}) &rarr; {item.migratedStoragePath}
                  </span>
                  <span className="shrink-0 font-bold">{formatBytes(item.sizeBytes)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Discovered Firestore Inventory List */}
        {inventory && inventory.items.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
              <div className="flex flex-wrap items-center gap-2">
                <span>Scanned Firestore Media Inventory ({inventory.items.length})</span>
                {inventory.notDisplayedVaultCount > 0 && (
                  <span className="px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-500 text-[10px] font-black">
                    {inventory.notDisplayedVaultCount} not displayed on site
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-zinc-500">
                  Total pending: {formatBytes(inventory.totalBytesToMigrate)}
                </span>
                <button
                  type="button"
                  onClick={() => onJumpToTab('firestore')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-extrabold cursor-pointer"
                >
                  <Database className="w-3 h-3" />
                  <span>Preview &amp; Bulk Delete Firestore Files</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {inventory.items.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-extrabold truncate flex flex-wrap items-center gap-2">
                      <span>{item.label}</span>
                      <span className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-bold">
                        {item.sourceKind === 'firestore_vault_chunks'
                          ? `Vault (${item.chunkCount || 1} chunks)`
                          : item.sourceKind === 'firestore_inline_base64'
                          ? 'Inline Base64'
                          : 'Legacy /uploads/'}
                      </span>
                      {item.visibilityStatus && item.visibilityStatus !== 'displayed_on_site' && (
                        <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-extrabold">
                          {item.visibilityStatus === 'orphan_no_track'
                            ? 'Orphan (Not on site)'
                            : item.visibilityStatus === 'incomplete_upload'
                            ? 'Interrupted Upload'
                            : item.visibilityStatus === 'hidden_track_status'
                            ? `Hidden (${item.linkedTrackStatus || 'track'})`
                            : 'Other DB Link'}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500 font-mono truncate">
                      Target: {item.targetObjectPath} &bull;{' '}
                      {item.sizeBytes > 0 ? formatBytes(item.sizeBytes) : 'Unknown size'}
                      {item.sha256 ? ` • SHA256: ${item.sha256.slice(0, 12)}...` : ''}
                    </div>
                    {item.errorMessage && (
                      <div className="text-[11px] text-red-500 font-bold">{item.errorMessage}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-xl text-[10px] font-extrabold ${
                        item.status === 'verified_migrated'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : item.status === 'error'
                          ? 'bg-red-500/15 text-red-500'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {item.status === 'verified_migrated'
                        ? 'MIGRATED'
                        : item.status === 'error'
                        ? 'ERROR'
                        : 'PENDING'}
                    </span>
                    {canDelete && onDeleteInventoryItem && (
                      <button
                        type="button"
                        onClick={() => onDeleteInventoryItem(item)}
                        disabled={deletingItemId === item.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-500/15 hover:bg-rose-600 hover:text-white text-rose-500 text-[10px] font-extrabold cursor-pointer disabled:opacity-50 transition-colors"
                        title="Delete directly from Firestore"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{deletingItemId === item.id ? 'Deleting...' : 'Delete'}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {!isBucketReady && (
        <div className="kf-surface rounded-3xl p-4 border border-cyan-500/25 bg-cyan-500/5 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cyan-500 shrink-0" />
            <span>
              Bucket returned 404 — open <strong>Health Inspector</strong> or{' '}
              <strong>Bucket Config</strong> for step-by-step activation and CORS setup.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onJumpToTab('health')}
            className="px-3 py-1.5 rounded-xl bg-cyan-600 text-white font-extrabold shrink-0 cursor-pointer"
          >
            View Activation Guide
          </button>
        </div>
      )}
    </div>
  );
};

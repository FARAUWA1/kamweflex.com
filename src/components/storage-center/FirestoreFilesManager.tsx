import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  CloudUpload,
  Database,
  Download,
  Eye,
  EyeOff,
  FileAudio,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  Music,
  RefreshCw,
  Search,
  Square,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { formatBytes } from '../../firebase';
import {
  type FirestoreTrackAuditItem,
  type InventoryScanResult,
  type MigrationInventoryItem,
  type MigrationProgressUpdate,
  approveAndPublishHiddenTrack,
  assembleFirestoreMediaPreviewUrl,
  bulkDeleteFirestoreMediaItems,
  deleteFirestoreTrackCompletely,
  deleteSingleFirestoreMediaItem,
  migrateSingleInventoryItemToCloudStorage,
} from '../../services/storageMigrationService';
import {
  logStorageDeletionRecord,
  recordStorageAuditEvent,
} from '../../services/storageControlService';

interface FirestoreFilesManagerProps {
  inventory: InventoryScanResult | null;
  scanningInventory: boolean;
  isBucketReady: boolean;
  canWrite: boolean;
  canDelete: boolean;
  isSuperAdmin: boolean;
  versioningActive: boolean;
  onRescanFirestore: () => Promise<unknown>;
  onRefreshBucket: () => Promise<unknown>;
  onRefreshDeletionLogs: () => Promise<unknown>;
  onNotify: (message: string, tone: 'success' | 'info' | 'warning' | 'error') => void;
  requestConfirmation: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel: string;
    tone: 'danger' | 'warning';
  }) => Promise<boolean>;
}

type FirestoreFilterTab = 'not_displayed' | 'vault' | 'tracks' | 'inline_legacy';

export const FirestoreFilesManager: React.FC<FirestoreFilesManagerProps> = ({
  inventory,
  scanningInventory,
  isBucketReady,
  canWrite,
  canDelete,
  isSuperAdmin,
  versioningActive,
  onRescanFirestore,
  onRefreshBucket,
  onRefreshDeletionLogs,
  onNotify,
  requestConfirmation,
}) => {
  const [filterTab, setFilterTab] = useState<FirestoreFilterTab>('not_displayed');
  const [searchQuery, setSearchQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<MigrationProgressUpdate | null>(null);

  // Preview modal state (reconstructed directly from Firestore chunks / Base64)
  const [previewState, setPreviewState] = useState<{
    item: MigrationInventoryItem;
    loading: boolean;
    objectUrl?: string;
    isObjectUrl?: boolean;
    mimeType?: string;
    sizeBytes?: number;
    error?: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (previewState?.isObjectUrl && previewState.objectUrl) {
        URL.revokeObjectURL(previewState.objectUrl);
      }
    };
  }, [previewState]);

  const closePreview = () => {
    if (previewState?.isObjectUrl && previewState.objectUrl) {
      URL.revokeObjectURL(previewState.objectUrl);
    }
    setPreviewState(null);
  };

  const allItems = useMemo(() => inventory?.items || [], [inventory]);
  const allTracks = useMemo(() => inventory?.firestoreTracks || [], [inventory]);

  const notDisplayedItems = useMemo(
    () =>
      allItems.filter(
        (i) =>
          i.visibilityStatus === 'orphan_no_track' ||
          i.visibilityStatus === 'incomplete_upload' ||
          i.visibilityStatus === 'hidden_track_status'
      ),
    [allItems]
  );

  const notDisplayedBytes = useMemo(
    () => notDisplayedItems.reduce((sum, i) => sum + i.sizeBytes, 0),
    [notDisplayedItems]
  );

  const totalVaultBytes = useMemo(
    () => allItems.reduce((sum, i) => sum + i.sizeBytes, 0),
    [allItems]
  );

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base =
      filterTab === 'not_displayed'
        ? notDisplayedItems
        : filterTab === 'vault'
        ? allItems.filter((i) => i.sourceKind === 'firestore_vault_chunks')
        : filterTab === 'inline_legacy'
        ? allItems.filter((i) => i.sourceKind !== 'firestore_vault_chunks')
        : [];

    return base.filter((item) => {
      if (folderFilter !== 'all' && item.folder !== folderFilter) return false;
      if (!q) return true;
      const hay = [
        item.fileName,
        item.label,
        item.vaultMediaId,
        item.ownerUid,
        item.linkedTrackTitle,
        item.linkedTrackArtist,
        item.visibilityReason,
        item.mimeType,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [filterTab, notDisplayedItems, allItems, folderFilter, searchQuery]);

  const visibleTracks = useMemo(() => {
    if (filterTab !== 'tracks') return [];
    const q = searchQuery.trim().toLowerCase();
    return allTracks.filter((tr) => {
      if (!q) return true;
      const hay = [
        tr.title,
        tr.artistName,
        tr.status,
        tr.uploaderName,
        tr.uploaderId,
        tr.visibilityReason,
        tr.id,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [filterTab, allTracks, searchQuery]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    const allChecked =
      visibleItems.length > 0 && visibleItems.every((i) => selectedIds.has(i.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const item of visibleItems) {
        if (allChecked) next.delete(item.id);
        else next.add(item.id);
      }
      return next;
    });
  };

  const selectOnlyOrphansAndIncomplete = () => {
    const orphanIds = allItems
      .filter(
        (i) =>
          i.visibilityStatus === 'orphan_no_track' ||
          i.visibilityStatus === 'incomplete_upload'
      )
      .map((i) => i.id);
    if (orphanIds.length === 0) {
      onNotify('No orphan or interrupted uploads found in Firestore.', 'info');
      return;
    }
    setSelectedIds(new Set(orphanIds));
    onNotify(
      `Selected ${orphanIds.length} invisible/orphan file(s) ready for safe Firestore deletion.`,
      'info'
    );
  };

  const selectedItems = useMemo(
    () => allItems.filter((i) => selectedIds.has(i.id)),
    [allItems, selectedIds]
  );
  const selectedTotalBytes = useMemo(
    () => selectedItems.reduce((sum, i) => sum + i.sizeBytes, 0),
    [selectedItems]
  );

  const handleOpenPreview = async (item: MigrationInventoryItem) => {
    if (previewState?.isObjectUrl && previewState.objectUrl) {
      URL.revokeObjectURL(previewState.objectUrl);
    }
    setPreviewState({ item, loading: true });
    try {
      const res = await assembleFirestoreMediaPreviewUrl(item);
      setPreviewState({
        item,
        loading: false,
        objectUrl: res.objectUrl,
        isObjectUrl: res.isObjectUrl,
        mimeType: res.mimeType,
        sizeBytes: res.sizeBytes,
      });
    } catch (err) {
      setPreviewState({
        item,
        loading: false,
        error: err instanceof Error ? err.message : 'Unable to preview Firestore file.',
      });
    }
  };

  const handleDeleteSingleItem = async (
    item: MigrationInventoryItem,
    deleteLinkedTracks = false
  ) => {
    if (!canDelete) {
      onNotify('Read-Only Admin cannot delete files from Firestore.', 'warning');
      return;
    }

    const hasTrackLink = item.linkedTargets.some((t) => t.collectionName === 'tracks');
    const confirmMsg = deleteLinkedTracks
      ? `This will permanently delete "${item.fileName}" (${formatBytes(
          item.sizeBytes
        )}) AND its linked track "${
          item.linkedTrackTitle || item.linkedTrackId
        }" from Firestore. This cannot be undone.`
      : hasTrackLink
      ? `"${item.fileName}" (${formatBytes(
          item.sizeBytes
        )}) is attached to "${
          item.linkedTrackTitle || item.linkedTrackId
        }". Deleting ONLY this file from Firestore will clear its link (${
          item.visibilityStatus === 'displayed_on_site' ? 'and suspend the song if its main audio is deleted' : 'safely updating the reference'
        }).`
      : `Permanently delete "${item.fileName}" (${formatBytes(
          item.sizeBytes
        )}, ${item.chunkCount || 1} chunk(s)) from Firestore? This file is not displayed on the public website and deleting it frees Firestore space immediately.`;

    const ok = await requestConfirmation({
      title: deleteLinkedTracks
        ? 'Delete File & Linked Track from Firestore?'
        : 'Delete File from Firestore?',
      message: confirmMsg,
      confirmLabel: deleteLinkedTracks ? 'Delete File + Track' : 'Delete from Firestore',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;

    setBusyId(item.id);
    try {
      const res = await deleteSingleFirestoreMediaItem(item, { deleteLinkedTracks });
      await logStorageDeletionRecord({
        objectPath: item.vaultMediaId
          ? `firestore://mediaFiles/${item.vaultMediaId}`
          : `firestore://inline/${item.id}`,
        fileName: item.fileName,
        contentType: item.mimeType,
        sizeBytes: item.sizeBytes,
        deletionSource: 'migration_cleanup',
        linkedDocsSummary: deleteLinkedTracks
          ? `Deleted file + ${res.deletedTracksCount} linked track(s)`
          : item.visibilityReason || 'Deleted directly from Firestore Manager',
        versioningActive,
      });
      await recordStorageAuditEvent(
        'FIRESTORE_FILE_DELETED',
        `Deleted "${item.fileName}" (${formatBytes(item.sizeBytes)}, ${
          res.deletedVaultChunks
        } chunks) from Firestore.`
      );
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      onNotify(
        `Deleted "${item.fileName}" from Firestore (freed ${formatBytes(res.freedBytes)}).`,
        'success'
      );
      await Promise.all([onRescanFirestore(), onRefreshDeletionLogs()]);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to delete file from Firestore.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkDeleteSelected = async () => {
    if (!canDelete || selectedItems.length === 0) return;

    const linkedLiveCount = selectedItems.filter(
      (i) => i.visibilityStatus === 'displayed_on_site'
    ).length;

    const confirmed = await requestConfirmation({
      title: `Delete ${selectedItems.length} Selected File(s) from Firestore?`,
      message:
        linkedLiveCount > 0
          ? `${linkedLiveCount} selected file(s) are linked to live tracks on the website, and ${
              selectedItems.length - linkedLiveCount
            } are orphans/hidden. Deleting them removes ${formatBytes(
              selectedTotalBytes
            )} from Firestore permanently.`
          : `Permanently delete ${selectedItems.length} file(s) (${formatBytes(
              selectedTotalBytes
            )}) from Firestore? None of these files are displayed live on the website.`,
      confirmLabel: `Delete ${selectedItems.length} File(s)`,
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;

    setBulkDeleting(true);
    setBulkProgress({
      currentIndex: 0,
      totalCount: selectedItems.length,
      currentLabel: 'Starting Firestore cleanup...',
      stage: 'Preparing...',
      succeeded: 0,
      skipped: 0,
      failed: 0,
    });

    try {
      const res = await bulkDeleteFirestoreMediaItems(
        selectedItems,
        { deleteLinkedTracks: false },
        (u) => setBulkProgress(u)
      );

      for (const item of selectedItems) {
        await logStorageDeletionRecord({
          objectPath: item.vaultMediaId
            ? `firestore://mediaFiles/${item.vaultMediaId}`
            : `firestore://inline/${item.id}`,
          fileName: item.fileName,
          contentType: item.mimeType,
          sizeBytes: item.sizeBytes,
          deletionSource: 'migration_cleanup',
          linkedDocsSummary: item.visibilityReason || 'Bulk Firestore cleanup',
          versioningActive,
        });
      }
      await recordStorageAuditEvent(
        'FIRESTORE_BULK_DELETE',
        `Bulk deleted ${res.deletedCount} Firestore file(s) totaling ${formatBytes(
          res.freedBytes
        )}.`
      );

      setSelectedIds(new Set());
      onNotify(
        `Deleted ${res.deletedCount} file(s) from Firestore (freed ${formatBytes(
          res.freedBytes
        )})${res.failedCount > 0 ? ` • ${res.failedCount} failed` : ''}.`,
        res.failedCount > 0 ? 'warning' : 'success'
      );
      await Promise.all([onRescanFirestore(), onRefreshDeletionLogs()]);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Bulk Firestore deletion failed.',
        'error'
      );
    } finally {
      setBulkDeleting(false);
      setBulkProgress(null);
    }
  };

  const handlePublishTrack = async (trackId: string, title: string) => {
    if (!canWrite) return;
    setBusyId(trackId);
    try {
      await approveAndPublishHiddenTrack(trackId);
      await recordStorageAuditEvent(
        'FIRESTORE_TRACK_APPROVED_LIVE',
        `Approved hidden Firestore track "${title}" (${trackId}) to display on website.`
      );
      onNotify(`"${title}" is now approved and live on Kamweflex!`, 'success');
      await onRescanFirestore();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to publish track live.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTrack = async (
    tr: FirestoreTrackAuditItem,
    alsoDeleteVaultFiles: boolean
  ) => {
    if (!canDelete) return;
    if (tr.isPremium && tr.status === 'approved' && !isSuperAdmin) {
      onNotify('Only Super Admin can delete approved Premium releases.', 'warning');
      return;
    }

    const ok = await requestConfirmation({
      title: alsoDeleteVaultFiles
        ? 'Delete Track & Attached Firestore Files?'
        : 'Delete Track Record Only?',
      message: alsoDeleteVaultFiles
        ? `Delete "${tr.title}" by ${tr.artistName} AND ${tr.linkedVaultMediaIds.length} unshared Firestore vault file(s) attached to it? This permanently frees Firestore space.`
        : `Delete the Firestore track record "${tr.title}" (${tr.status}) while leaving shared files untouched?`,
      confirmLabel: alsoDeleteVaultFiles ? 'Delete Track + Files' : 'Delete Track Only',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;

    setBusyId(tr.id);
    try {
      const res = await deleteFirestoreTrackCompletely(tr, alsoDeleteVaultFiles, allTracks);
      await logStorageDeletionRecord({
        objectPath: `firestore://tracks/${tr.id}`,
        fileName: `${tr.title} (${tr.mediaType})`,
        contentType: tr.mediaType === 'video' ? 'video/mp4' : 'audio/mpeg',
        sizeBytes: tr.sizeBytes || 0,
        deletionSource: 'track_delete',
        linkedDocsSummary: `Removed track + ${res.deletedVaultCount} vault file(s) + ${res.deletedBucketObjects} bucket object(s)`,
        versioningActive,
      });
      await recordStorageAuditEvent(
        'FIRESTORE_TRACK_DELETED',
        `Deleted Firestore track "${tr.title}" (${tr.id}) and ${res.deletedVaultCount} unshared vault file(s).`
      );
      onNotify(
        `Deleted "${tr.title}" from Firestore${
          res.deletedVaultCount > 0 ? ` (+ ${res.deletedVaultCount} attached vault file(s))` : ''
        }.`,
        'success'
      );
      await Promise.all([onRescanFirestore(), onRefreshDeletionLogs()]);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to delete track from Firestore.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleMigrateSingle = async (item: MigrationInventoryItem) => {
    if (!canWrite || !isBucketReady) {
      onNotify(
        'Cloud Storage bucket must be initialized first to migrate files into the bucket.',
        'warning'
      );
      return;
    }
    setBusyId(item.id);
    try {
      const result = await migrateSingleInventoryItemToCloudStorage(item);
      if (result.status === 'verified_migrated') {
        onNotify(`Migrated "${item.fileName}" to Cloud Storage safely.`, 'success');
        await Promise.all([onRescanFirestore(), onRefreshBucket()]);
      } else {
        onNotify(result.errorMessage || 'Could not migrate item.', 'error');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Migration failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const renderFileIcon = (mimeType: string, folder: string) => {
    if (mimeType.startsWith('audio/') || folder === 'tracks') {
      return <FileAudio className="w-4 h-4 text-cyan-500 shrink-0" />;
    }
    if (mimeType.startsWith('video/') || folder === 'videos') {
      return <Video className="w-4 h-4 text-purple-500 shrink-0" />;
    }
    if (mimeType.startsWith('image/') || folder === 'covers' || folder === 'avatars') {
      return <ImageIcon className="w-4 h-4 text-amber-500 shrink-0" />;
    }
    return <FileText className="w-4 h-4 text-zinc-400 shrink-0" />;
  };

  const renderVisibilityPill = (item: MigrationInventoryItem) => {
    switch (item.visibilityStatus) {
      case 'orphan_no_track':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-500 text-[10px] font-extrabold">
            <EyeOff className="w-3 h-3" /> Not on Website (Orphan)
          </span>
        );
      case 'incomplete_upload':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-500 text-[10px] font-extrabold">
            <AlertTriangle className="w-3 h-3" /> Incomplete Upload
          </span>
        );
      case 'hidden_track_status':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-500/15 text-orange-500 text-[10px] font-extrabold">
            <EyeOff className="w-3 h-3" /> Hidden Track ({item.linkedTrackStatus || 'hidden'})
          </span>
        );
      case 'linked_other':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-500 text-[10px] font-extrabold">
            <Database className="w-3 h-3" /> Avatar / Docs / Repair
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-500 text-[10px] font-extrabold">
            <Globe className="w-3 h-3" /> Displayed Live
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Summary Card */}
      <div className="kf-surface rounded-3xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-500 text-[10px] font-black uppercase tracking-wider mb-2">
              <Database className="w-3.5 h-3.5" />
              <span>Direct Firestore File Explorer &amp; Deletion</span>
            </div>
            <h3 className="text-lg font-black">
              Inspect, Publish &amp; Delete Files Stored Inside Firestore
            </h3>
            <p className="text-xs text-zinc-500 mt-1 max-w-2xl leading-relaxed">
              Locate every file saved in Firestore (<span className="font-mono">/mediaFiles</span> chunks, inline Base64, and hidden/broken tracks) — including orphaned or interrupted uploads that do not display on the website. Works directly even when Cloud Storage bucket is not activated yet.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onRescanFirestore()}
            disabled={scanningInventory || bulkDeleting}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 shrink-0 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanningInventory ? 'animate-spin' : ''}`} />
            <span>{scanningInventory ? 'Scanning Firestore...' : 'Rescan Firestore Files'}</span>
          </button>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[10px] font-bold uppercase text-zinc-500">Firestore Files</div>
            <div className="text-xl font-black mt-1">{allItems.length}</div>
            <div className="text-[11px] text-zinc-500">{formatBytes(totalVaultBytes)} stored</div>
          </div>
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25">
            <div className="text-[10px] font-bold uppercase text-rose-500">
              Not Displayed on Site
            </div>
            <div className="text-xl font-black text-rose-500 mt-1">
              {notDisplayedItems.length}
            </div>
            <div className="text-[11px] text-rose-500/80">
              {formatBytes(notDisplayedBytes)} reclaimable
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25">
            <div className="text-[10px] font-bold uppercase text-amber-500">
              Hidden / Broken Tracks
            </div>
            <div className="text-xl font-black text-amber-500 mt-1">
              {inventory?.notDisplayedTrackCount ?? 0}
            </div>
            <div className="text-[11px] text-amber-500/80">
              Out of {allTracks.length} track(s) in DB
            </div>
          </div>
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25">
            <div className="text-[10px] font-bold uppercase text-emerald-500">
              Live Displayed Files
            </div>
            <div className="text-xl font-black text-emerald-500 mt-1">
              {allItems.filter((i) => i.visibilityStatus === 'displayed_on_site').length}
            </div>
            <div className="text-[11px] text-emerald-500/80">Attached to approved songs</div>
          </div>
        </div>

        {/* Filter Sub-tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {(
            [
              {
                id: 'not_displayed' as const,
                label: `Not Displayed / Orphans (${notDisplayedItems.length})`,
              },
              {
                id: 'vault' as const,
                label: `All Vault Files (${
                  allItems.filter((i) => i.sourceKind === 'firestore_vault_chunks').length
                })`,
              },
              {
                id: 'tracks' as const,
                label: `Firestore Tracks (${allTracks.length})`,
              },
              {
                id: 'inline_legacy' as const,
                label: `Inline Base64 & Legacy (${
                  allItems.filter((i) => i.sourceKind !== 'firestore_vault_chunks').length
                })`,
              },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setFilterTab(t.id);
                setSelectedIds(new Set());
              }}
              className={`px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                filterTab === t.id
                  ? 'bg-orange-600 text-white'
                  : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Search & Bulk Action Controls */}
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                filterTab === 'tracks'
                  ? 'Search tracks by title, artist, status, or ID...'
                  : 'Search Firestore files by filename, track title, uploader UID, or ID...'
              }
              className="w-full pl-9 pr-3.5 py-2.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
            />
          </div>

          {filterTab !== 'tracks' && (
            <select
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              className="px-3 py-2.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold"
            >
              <option value="all">All Folders</option>
              <option value="tracks">Audio Tracks</option>
              <option value="videos">Videos</option>
              <option value="covers">Cover Art</option>
              <option value="avatars">Avatars</option>
              <option value="documents">Documents</option>
            </select>
          )}
        </div>

        {/* Bulk Selection Bar (for File Tabs) */}
        {filterTab !== 'tracks' && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleSelectAllVisible}
                disabled={visibleItems.length === 0 || bulkDeleting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-xs font-extrabold cursor-pointer disabled:opacity-40"
              >
                {visibleItems.length > 0 && visibleItems.every((i) => selectedIds.has(i.id)) ? (
                  <CheckSquare className="w-3.5 h-3.5 text-cyan-500" />
                ) : (
                  <Square className="w-3.5 h-3.5" />
                )}
                <span>Select Visible ({visibleItems.length})</span>
              </button>

              <button
                type="button"
                onClick={selectOnlyOrphansAndIncomplete}
                disabled={bulkDeleting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 text-xs font-extrabold cursor-pointer disabled:opacity-40"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Select All Orphans &amp; Incomplete</span>
              </button>

              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  Clear ({selectedIds.size})
                </button>
              )}
            </div>

            {canDelete && selectedItems.length > 0 && (
              <button
                type="button"
                onClick={() => void handleBulkDeleteSelected()}
                disabled={bulkDeleting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {bulkDeleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>
                  Delete Selected ({selectedItems.length} &bull; {formatBytes(selectedTotalBytes)})
                </span>
              </button>
            )}
          </div>
        )}

        {/* Live Bulk Progress */}
        {bulkProgress && (
          <div className="p-3.5 rounded-2xl border border-rose-500/30 bg-rose-500/10 space-y-2 text-xs">
            <div className="flex items-center justify-between font-extrabold">
              <span className="truncate">{bulkProgress.currentLabel}</span>
              <span>
                {bulkProgress.currentIndex} / {bulkProgress.totalCount}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-rose-500 transition-all"
                style={{
                  width: `${
                    bulkProgress.totalCount > 0
                      ? Math.round((bulkProgress.currentIndex / bulkProgress.totalCount) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* File Inventory Rows */}
      {filterTab !== 'tracks' && (
        <div className="kf-surface rounded-3xl p-4 sm:p-5 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
          {visibleItems.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <div className="text-sm font-black">
                {filterTab === 'not_displayed'
                  ? 'No hidden, interrupted, or orphaned Firestore files found!'
                  : 'No Firestore files match your current filter.'}
              </div>
              <p className="text-xs text-zinc-500">
                Click "Rescan Firestore Files" anytime to inspect freshly uploaded or failed items.
              </p>
            </div>
          ) : (
            visibleItems.map((item) => {
              const checked = selectedIds.has(item.id);
              const isBusy = busyId === item.id;
              const isTrackLinked = Boolean(item.linkedTrackId);
              const isHiddenTrack =
                item.visibilityStatus === 'hidden_track_status' && Boolean(item.linkedTrackId);

              return (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-2xl border transition-colors flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 ${
                    checked
                      ? 'border-orange-500 bg-orange-500/5'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/50'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleSelect(item.id)}
                      className="mt-0.5 text-zinc-400 hover:text-orange-500 cursor-pointer shrink-0"
                      aria-label={`Select ${item.fileName}`}
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-orange-500" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    <div className="p-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0">
                      {renderFileIcon(item.mimeType, item.folder)}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-black truncate max-w-xs sm:max-w-md">
                          {item.fileName}
                        </span>
                        {renderVisibilityPill(item)}
                        <span className="px-2 py-0.5 rounded bg-zinc-200/80 dark:bg-zinc-800 text-[10px] font-bold">
                          {item.sourceKind === 'firestore_vault_chunks'
                            ? `${item.chunkCount || 1} chunk(s)`
                            : item.sourceKind === 'firestore_inline_base64'
                            ? 'Inline Base64'
                            : 'Legacy /uploads/'}
                        </span>
                      </div>

                      <div className="text-[11px] text-zinc-500 leading-snug">
                        {item.visibilityReason}
                      </div>

                      <div className="text-[10px] text-zinc-500 font-mono flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{item.sizeBytes > 0 ? formatBytes(item.sizeBytes) : 'Unknown size'}</span>
                        <span>&bull;</span>
                        <span>Folder: {item.folder}</span>
                        <span>&bull;</span>
                        <span>MIME: {item.mimeType}</span>
                        {item.vaultMediaId && (
                          <>
                            <span>&bull;</span>
                            <span>ID: {item.vaultMediaId}</span>
                          </>
                        )}
                        {item.createdAtIso && (
                          <>
                            <span>&bull;</span>
                            <span>{new Date(item.createdAtIso).toLocaleString()}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Per-Item Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-7 lg:pl-0">
                    <button
                      type="button"
                      onClick={() => void handleOpenPreview(item)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-[11px] font-extrabold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-cyan-500" />
                      <span>Preview / Play</span>
                    </button>

                    {isHiddenTrack && item.linkedTrackId && canWrite && (
                      <button
                        type="button"
                        onClick={() =>
                          void handlePublishTrack(
                            item.linkedTrackId!,
                            item.linkedTrackTitle || item.fileName
                          )
                        }
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>Show on Website</span>
                      </button>
                    )}

                    {isBucketReady && item.status !== 'verified_migrated' && canWrite && (
                      <button
                        type="button"
                        onClick={() => void handleMigrateSingle(item)}
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        <span>Migrate</span>
                      </button>
                    )}

                    {canDelete && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSingleItem(item, false)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600/15 hover:bg-rose-600 hover:text-white text-rose-500 text-[11px] font-extrabold cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          <span>Delete File</span>
                        </button>

                        {isTrackLinked && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteSingleItem(item, true)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete File + Track</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Firestore Tracks Inspector Tab */}
      {filterTab === 'tracks' && (
        <div className="kf-surface rounded-3xl p-4 sm:p-5 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
          {visibleTracks.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500">
              No Firestore track records matched your search.
            </div>
          ) : (
            visibleTracks.map((tr) => {
              const isBusy = busyId === tr.id;
              const isDisplayed = tr.visibilityStatus === 'displayed_on_site';
              return (
                <div
                  key={tr.id}
                  className="p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/50 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0">
                      {tr.mediaType === 'video' ? (
                        <Video className="w-4 h-4 text-purple-500" />
                      ) : (
                        <Music className="w-4 h-4 text-cyan-500" />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs sm:text-sm font-black truncate">{tr.title}</span>
                        <span className="text-[11px] text-zinc-500 font-bold">
                          by {tr.artistName}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                            isDisplayed
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-rose-500/15 text-rose-500'
                          }`}
                        >
                          {isDisplayed ? (
                            <>
                              <Globe className="w-3 h-3" /> Live on Website
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" /> Not Displayed ({tr.status})
                            </>
                          )}
                        </span>
                      </div>

                      <div className="text-[11px] text-zinc-500">{tr.visibilityReason}</div>

                      <div className="text-[10px] text-zinc-500 font-mono flex flex-wrap items-center gap-x-2">
                        <span>Track ID: {tr.id}</span>
                        <span>&bull;</span>
                        <span>Uploader: {tr.uploaderName}</span>
                        {tr.linkedVaultMediaIds.length > 0 && (
                          <>
                            <span>&bull;</span>
                            <span>{tr.linkedVaultMediaIds.length} linked vault file(s)</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-9 lg:pl-0">
                    {tr.visibilityStatus === 'hidden_status' && canWrite && (
                      <button
                        type="button"
                        onClick={() => void handlePublishTrack(tr.id, tr.title)}
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        <span>Approve &amp; Show Live</span>
                      </button>
                    )}

                    {canDelete && (
                      <>
                        {tr.linkedVaultMediaIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteTrack(tr, true)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>Delete Track + Files</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteTrack(tr, false)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600/15 hover:bg-rose-600 hover:text-white text-rose-500 text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Track Only</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Reconstructed Firestore File Preview & Download Modal */}
      {previewState && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="kf-surface rounded-3xl max-w-xl w-full p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-black uppercase text-cyan-500">
                  Firestore File Preview
                </div>
                <h4 className="text-base font-black truncate">{previewState.item.fileName}</h4>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {previewState.item.visibilityReason}
                </p>
              </div>
              <button
                type="button"
                onClick={closePreview}
                className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {previewState.loading ? (
              <div className="py-12 flex flex-col items-center gap-2 text-xs text-zinc-500">
                <Loader2 className="w-6 h-6 animate-spin text-cyan-500" />
                <span>Reassembling chunks directly from Firestore...</span>
              </div>
            ) : previewState.error ? (
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-500 font-bold">
                {previewState.error}
              </div>
            ) : previewState.objectUrl ? (
              <div className="space-y-3">
                {(previewState.mimeType || '').startsWith('audio/') && (
                  <audio controls autoPlay src={previewState.objectUrl} className="w-full" />
                )}
                {(previewState.mimeType || '').startsWith('video/') && (
                  <video
                    controls
                    autoPlay
                    src={previewState.objectUrl}
                    className="w-full max-h-80 rounded-2xl bg-black"
                  />
                )}
                {(previewState.mimeType || '').startsWith('image/') && (
                  <img
                    src={previewState.objectUrl}
                    alt={previewState.item.fileName}
                    className="w-full max-h-80 object-contain rounded-2xl bg-zinc-950"
                  />
                )}
                {!(previewState.mimeType || '').startsWith('audio/') &&
                  !(previewState.mimeType || '').startsWith('video/') &&
                  !(previewState.mimeType || '').startsWith('image/') && (
                    <div className="p-4 rounded-2xl bg-zinc-100 dark:bg-zinc-900 text-xs">
                      Reconstructed {formatBytes(previewState.sizeBytes || 0)} ({previewState.mimeType}). Use Download below to inspect locally.
                    </div>
                  )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <a
                    href={previewState.objectUrl}
                    download={previewState.item.fileName}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download File ({formatBytes(previewState.sizeBytes || 0)})</span>
                  </a>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = previewState.item;
                        closePreview();
                        void handleDeleteSingleItem(target, false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete from Firestore</span>
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};

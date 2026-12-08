import React, { useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Download,
  Edit3,
  Eye,
  FileAudio,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Grid,
  Image as ImageIcon,
  Info,
  Link2,
  List,
  RefreshCw,
  Search,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { FIREBASE_STORAGE_BUCKET, formatBytes } from '../../firebase';
import type { CloudStorageObjectEntry } from '../../services/storageMigrationService';
import {
  copyBucketObject,
  deleteBucketObjectWithHistory,
  renameOrMoveBucketObject,
  replaceBucketObjectPreservingRefs,
  requestSignedObjectUrl,
  sanitizeFolderInputPath,
} from '../../services/storageControlService';
import type { LinkedDbRecord } from './storageTypes';

interface BucketFileManagerProps {
  isBucketReady: boolean;
  files: CloudStorageObjectEntry[];
  linkedDocsByPath: Record<string, LinkedDbRecord[]>;
  versioningActive: boolean;
  canWrite: boolean;
  canDelete: boolean;
  onEnqueueUploads: (files: FileList | File[], folderPath: string) => void;
  onCreateFolder: (folderPath: string) => Promise<void>;
  onRefreshBucket: () => Promise<void>;
  onNotify: (message: string, tone: 'success' | 'info' | 'warning' | 'error') => void;
  requestConfirmation: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel: string;
    tone: 'danger' | 'warning';
  }) => Promise<boolean>;
}

type SortKey = 'name' | 'size' | 'date' | 'type';

export const BucketFileManager: React.FC<BucketFileManagerProps> = ({
  isBucketReady,
  files,
  linkedDocsByPath,
  versioningActive,
  canWrite,
  canDelete,
  onEnqueueUploads,
  onCreateFolder,
  onRefreshBucket,
  onNotify,
  requestConfirmation,
}) => {
  const [currentFolder, setCurrentFolder] = useState<string>('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'audio' | 'video' | 'images' | 'documents' | 'other'>('all');
  const [dateFilter, setDateFilter] = useState<'all' | '24h' | '7d' | '30d'>('all');
  const [sizeFilter, setSizeFilter] = useState<'all' | 'lt1mb' | '1to10mb' | 'gt10mb'>('all');
  const [sortBy, setSortBy] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [isDragging, setIsDragging] = useState(false);

  // Modals / Inline Actions
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [previewEntry, setPreviewEntry] = useState<CloudStorageObjectEntry | null>(null);
  const [previewTextContent, setPreviewTextContent] = useState<string | null>(null);

  const [inspectEntry, setInspectEntry] = useState<CloudStorageObjectEntry | null>(null);
  const [signedLinkInfo, setSignedLinkInfo] = useState<{
    objectPath: string;
    loading: boolean;
    signedUrl?: string;
    expiresAtIso?: string;
    reason?: string;
  } | null>(null);

  const [renameMoveTarget, setRenameMoveTarget] = useState<{
    mode: 'rename' | 'move' | 'copy';
    entry: CloudStorageObjectEntry;
    destinationPath: string;
  } | null>(null);
  const [runningFileOp, setRunningFileOp] = useState(false);
  const [bulkMoveDestination, setBulkMoveDestination] = useState('');
  const [showBulkMovePrompt, setShowBulkMovePrompt] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingEntry, setReplacingEntry] = useState<CloudStorageObjectEntry | null>(null);

  // Compute MD5 duplicates map
  const md5Counts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of files) {
      if (f.md5Hash && f.name !== '.keep') {
        counts.set(f.md5Hash, (counts.get(f.md5Hash) || 0) + 1);
      }
    }
    return counts;
  }, [files]);

  // Immediate subfolders inside `currentFolder`
  const immediateSubfolders = useMemo(() => {
    const set = new Set<string>();
    const prefix = currentFolder ? `${currentFolder}/` : '';
    for (const f of files) {
      if (!f.fullPath.startsWith(prefix)) continue;
      const remainder = f.fullPath.slice(prefix.length);
      const slash = remainder.indexOf('/');
      if (slash > 0) {
        set.add(remainder.slice(0, slash));
      }
    }
    return Array.from(set).sort();
  }, [files, currentFolder]);

  // Filter & sort files (when searching globally or filtering inside currentFolder)
  const visibleFiles = useMemo(() => {
    const nowMs = Date.now();
    const q = searchQuery.trim().toLowerCase();
    const prefix = currentFolder ? `${currentFolder}/` : '';

    const filtered = files.filter((f) => {
      if (f.name === '.keep') return false;

      // When no search query is active, show files inside currentFolder (direct children unless recursive search is used)
      if (!q) {
        if (currentFolder && !f.fullPath.startsWith(prefix)) return false;
        const remainder = currentFolder ? f.fullPath.slice(prefix.length) : f.fullPath;
        if (remainder.includes('/')) return false;
      } else {
        const hay = `${f.name} ${f.fullPath} ${f.contentType}`.toLowerCase();
        if (!hay.includes(q)) return false;
        if (currentFolder && !f.fullPath.startsWith(prefix)) return false;
      }

      if (typeFilter !== 'all' && f.category !== typeFilter) return false;

      if (sizeFilter === 'lt1mb' && f.sizeBytes >= 1024 * 1024) return false;
      if (sizeFilter === '1to10mb' && (f.sizeBytes < 1024 * 1024 || f.sizeBytes > 10 * 1024 * 1024)) {
        return false;
      }
      if (sizeFilter === 'gt10mb' && f.sizeBytes <= 10 * 1024 * 1024) return false;

      if (dateFilter !== 'all') {
        const ts = new Date(f.updatedAt || f.timeCreated || 0).getTime();
        if (!ts) return false;
        const maxAge =
          dateFilter === '24h'
            ? 86400_000
            : dateFilter === '7d'
            ? 7 * 86400_000
            : 30 * 86400_000;
        if (nowMs - ts > maxAge) return false;
      }

      return true;
    });

    filtered.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'name') {
        cmp = a.name.localeCompare(b.name);
      } else if (sortBy === 'size') {
        cmp = a.sizeBytes - b.sizeBytes;
      } else if (sortBy === 'type') {
        cmp = a.contentType.localeCompare(b.contentType);
      } else {
        const ta = new Date(a.updatedAt || a.timeCreated || 0).getTime();
        const tb = new Date(b.updatedAt || b.timeCreated || 0).getTime();
        cmp = ta - tb;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return filtered;
  }, [files, currentFolder, searchQuery, typeFilter, sizeFilter, dateFilter, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(visibleFiles.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedFiles = useMemo(
    () => visibleFiles.slice((safePage - 1) * pageSize, safePage * pageSize),
    [visibleFiles, safePage]
  );

  const breadcrumbs = useMemo(() => {
    if (!currentFolder) return [];
    const parts = currentFolder.split('/');
    return parts.map((part, idx) => ({
      label: part,
      path: parts.slice(0, idx + 1).join('/'),
    }));
  }, [currentFolder]);

  const toggleSelect = (fullPath: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(fullPath)) next.delete(fullPath);
      else next.add(fullPath);
      return next;
    });
  };

  const toggleSelectPage = () => {
    const allSelected = pagedFiles.length > 0 && pagedFiles.every((f) => selectedPaths.has(f.fullPath));
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      for (const f of pagedFiles) {
        if (allSelected) next.delete(f.fullPath);
        else next.add(f.fullPath);
      }
      return next;
    });
  };

  const handleOpenPreview = async (entry: CloudStorageObjectEntry) => {
    setPreviewEntry(entry);
    setPreviewTextContent(null);
    if (
      entry.downloadUrl &&
      (entry.contentType.startsWith('text/') ||
        entry.contentType.includes('json') ||
        entry.name.endsWith('.lrc') ||
        entry.name.endsWith('.srt') ||
        entry.name.endsWith('.csv') ||
        entry.name.endsWith('.txt'))
    ) {
      try {
        const resp = await fetch(entry.downloadUrl);
        if (resp.ok) {
          const text = await resp.text();
          setPreviewTextContent(text.slice(0, 50_000));
        }
      } catch {
        setPreviewTextContent('Unable to fetch inline text preview (check bucket CORS configuration).');
      }
    }
  };

  const handleDownloadFile = async (entry: CloudStorageObjectEntry) => {
    if (!entry.downloadUrl) {
      onNotify('Download URL not available for this object.', 'warning');
      return;
    }
    try {
      const resp = await fetch(entry.downloadUrl);
      if (resp.ok) {
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = entry.name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
    } catch {
      // Fallback to direct anchor if CORS blocks fetch blob
    }
    const a = document.createElement('a');
    a.href = entry.downloadUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.download = entry.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`${label} copied.`, 'success');
    } catch {
      onNotify('Clipboard access blocked.', 'warning');
    }
  };

  const handleGenerateSignedLink = async (entry: CloudStorageObjectEntry) => {
    setSignedLinkInfo({ objectPath: entry.fullPath, loading: true });
    try {
      const res = await requestSignedObjectUrl(entry.fullPath, 60);
      setSignedLinkInfo({
        objectPath: entry.fullPath,
        loading: false,
        signedUrl: res.signedUrl,
        expiresAtIso: res.expiresAtIso,
        reason: res.reason,
      });
    } catch (err) {
      setSignedLinkInfo({
        objectPath: entry.fullPath,
        loading: false,
        reason: err instanceof Error ? err.message : 'Signed URL request failed.',
      });
    }
  };

  const handleSubmitFolderCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    const combined = currentFolder ? `${currentFolder}/${newFolderName}` : newFolderName;
    const clean = sanitizeFolderInputPath(combined);
    if (!clean) {
      onNotify('Enter a valid folder name.', 'warning');
      return;
    }
    setCreatingFolder(true);
    try {
      await onCreateFolder(clean);
      setNewFolderName('');
      setShowNewFolderInput(false);
      setCurrentFolder(clean);
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleSubmitRenameMoveCopy = async () => {
    if (!renameMoveTarget || !canWrite) return;
    const { mode, entry, destinationPath } = renameMoveTarget;
    setRunningFileOp(true);
    try {
      if (mode === 'copy') {
        const res = await copyBucketObject(entry.fullPath, destinationPath);
        onNotify(`Copied to ${res.objectPath}.`, 'success');
      } else {
        const linkedDocs = linkedDocsByPath[entry.fullPath] || [];
        const res = await renameOrMoveBucketObject({
          sourcePath: entry.fullPath,
          destinationPath,
          linkedDocs,
        });
        onNotify(
          `Moved to ${res.newObjectPath}${
            res.updatedDbDocsCount > 0 ? ` (${res.updatedDbDocsCount} DB record(s) updated)` : ''
          }.`,
          'success'
        );
      }
      setRenameMoveTarget(null);
      await onRefreshBucket();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bucket operation failed.', 'error');
    } finally {
      setRunningFileOp(false);
    }
  };

  const handleDeleteSingle = async (entry: CloudStorageObjectEntry) => {
    if (!canDelete) return;
    const linkedDocs = linkedDocsByPath[entry.fullPath] || [];
    const confirmed = await requestConfirmation({
      title: 'Delete file from Google Cloud Storage?',
      message: `Permanently delete "${entry.fullPath}" (${formatBytes(entry.sizeBytes)}) from ${FIREBASE_STORAGE_BUCKET}?${
        linkedDocs.length > 0
          ? ` Warning: ${linkedDocs.length} database record(s) still reference this file.`
          : ''
      }`,
      confirmLabel: 'Delete File',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;

    setRunningFileOp(true);
    try {
      const res = await deleteBucketObjectWithHistory({
        entry,
        linkedDocs,
        deletionSource: 'bucket_manager',
        versioningActive,
      });
      if (res.deleted) {
        onNotify(`Deleted ${entry.name} and logged recovery history.`, 'info');
        setSelectedPaths((prev) => {
          const next = new Set(prev);
          next.delete(entry.fullPath);
          return next;
        });
        await onRefreshBucket();
      } else {
        onNotify(res.reason || 'Unable to delete object.', 'error');
      }
    } finally {
      setRunningFileOp(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!canDelete || selectedPaths.size === 0) return;
    const targets = files.filter((f) => selectedPaths.has(f.fullPath));
    const confirmed = await requestConfirmation({
      title: `Delete ${targets.length} selected bucket file(s)?`,
      message: `This will permanently delete ${targets.length} file(s) from ${FIREBASE_STORAGE_BUCKET} and write each deletion to the recovery log.`,
      confirmLabel: `Delete ${targets.length} Files`,
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;

    setRunningFileOp(true);
    try {
      let deletedCount = 0;
      for (const entry of targets) {
        const res = await deleteBucketObjectWithHistory({
          entry,
          linkedDocs: linkedDocsByPath[entry.fullPath] || [],
          deletionSource: 'bucket_manager',
          versioningActive,
        });
        if (res.deleted) deletedCount++;
      }
      setSelectedPaths(new Set());
      onNotify(`Deleted ${deletedCount} of ${targets.length} selected file(s).`, 'info');
      await onRefreshBucket();
    } finally {
      setRunningFileOp(false);
    }
  };

  const handleBulkMove = async () => {
    if (!canWrite || selectedPaths.size === 0) return;
    const cleanDestFolder = sanitizeFolderInputPath(bulkMoveDestination);
    if (!cleanDestFolder) {
      onNotify('Enter a valid destination folder path (e.g. media/audio/archive).', 'warning');
      return;
    }
    const targets = files.filter((f) => selectedPaths.has(f.fullPath));
    setRunningFileOp(true);
    try {
      let moved = 0;
      for (const entry of targets) {
        const destPath = `${cleanDestFolder}/${entry.name}`;
        await renameOrMoveBucketObject({
          sourcePath: entry.fullPath,
          destinationPath: destPath,
          linkedDocs: linkedDocsByPath[entry.fullPath] || [],
        });
        moved++;
      }
      setShowBulkMovePrompt(false);
      setBulkMoveDestination('');
      setSelectedPaths(new Set());
      onNotify(`Moved ${moved} file(s) into "${cleanDestFolder}/".`, 'success');
      await onRefreshBucket();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk move failed.', 'error');
    } finally {
      setRunningFileOp(false);
    }
  };

  return (
    <div
      className={`kf-surface rounded-3xl p-5 sm:p-6 border transition-colors space-y-4 ${
        isDragging
          ? 'border-cyan-500 bg-cyan-500/5'
          : 'border-zinc-200 dark:border-zinc-800'
      }`}
      onDragOver={(e) => {
        if (!canWrite || !isBucketReady) return;
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        setIsDragging(false);
        if (!canWrite || !isBucketReady) return;
        e.preventDefault();
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onEnqueueUploads(e.dataTransfer.files, currentFolder || 'media/uploads');
        }
      }}
    >
      {/* Hidden File Pickers */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onEnqueueUploads(e.target.files, currentFolder || 'media/uploads');
          }
          e.target.value = '';
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file || !replacingEntry) return;
          setRunningFileOp(true);
          try {
            const res = await replaceBucketObjectPreservingRefs({
              existingObjectPath: replacingEntry.fullPath,
              newFile: file,
              linkedDocs: linkedDocsByPath[replacingEntry.fullPath] || [],
            });
            onNotify(
              `Replaced "${replacingEntry.name}" (${formatBytes(res.sizeBytes)}) and refreshed ${res.updatedDbDocsCount} DB record(s).`,
              'success'
            );
            await onRefreshBucket();
          } catch (err) {
            onNotify(err instanceof Error ? err.message : 'Replace failed.', 'error');
          } finally {
            setReplacingEntry(null);
            setRunningFileOp(false);
          }
        }}
      />

      {/* Header & Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
            <Folder className="w-5 h-5 text-cyan-500" />
            <span>BUCKET FILE MANAGER</span>
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Live Explorer for <span className="font-mono font-bold">{FIREBASE_STORAGE_BUCKET}</span>{' '}
            &bull; Drag &amp; drop files anywhere here to upload into the current folder.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefreshBucket}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Bucket</span>
          </button>

          {canWrite && (
            <>
              <button
                type="button"
                disabled={!isBucketReady}
                onClick={() => setShowNewFolderInput((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                <FolderPlus className="w-3.5 h-3.5 text-cyan-500" />
                <span>New Folder</span>
              </button>

              <button
                type="button"
                disabled={!isBucketReady}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Files</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Create Folder Inline Form */}
      {showNewFolderInput && canWrite && (
        <form
          onSubmit={handleSubmitFolderCreate}
          className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-cyan-500/30 flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder={
              currentFolder
                ? `Subfolder inside ${currentFolder}/ (e.g. masters)`
                : 'Folder path (e.g. media/audio/masters)'
            }
            className="flex-1 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-xs"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={creatingFolder}
              className="px-4 py-2 rounded-xl bg-cyan-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {creatingFolder ? 'Creating...' : 'Create Folder'}
            </button>
            <button
              type="button"
              onClick={() => setShowNewFolderInput(false)}
              className="px-3 py-2 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Breadcrumb Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs p-2.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => {
            setCurrentFolder('');
            setPage(1);
          }}
          className={`px-2 py-1 rounded-lg font-extrabold cursor-pointer ${
            currentFolder === ''
              ? 'bg-orange-600 text-white'
              : 'hover:bg-zinc-200 dark:hover:bg-zinc-800'
          }`}
        >
          / (Bucket Root)
        </button>
        {breadcrumbs.map((bc) => (
          <React.Fragment key={bc.path}>
            <span className="text-zinc-400">/</span>
            <button
              type="button"
              onClick={() => {
                setCurrentFolder(bc.path);
                setPage(1);
              }}
              className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                currentFolder === bc.path
                  ? 'bg-cyan-600 text-white'
                  : 'hover:bg-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              {bc.label}
            </button>
          </React.Fragment>
        ))}
      </div>

      {/* Subfolders Grid */}
      {isBucketReady && immediateSubfolders.length > 0 && !searchQuery.trim() && (
        <div className="flex flex-wrap gap-2">
          {immediateSubfolders.map((sub) => {
            const target = currentFolder ? `${currentFolder}/${sub}` : sub;
            return (
              <button
                key={target}
                type="button"
                onClick={() => {
                  setCurrentFolder(target);
                  setPage(1);
                }}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-cyan-500/50 text-xs font-bold cursor-pointer"
              >
                <Folder className="w-4 h-4 text-cyan-500" />
                <span>{sub}/</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Search, Filters & Sort Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
        <div className="md:col-span-4 relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search bucket filename or path..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as typeof typeFilter);
            setPage(1);
          }}
          className="md:col-span-2 px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
        >
          <option value="all">All Types</option>
          <option value="audio">Audio</option>
          <option value="video">Video</option>
          <option value="images">Images</option>
          <option value="documents">Documents</option>
          <option value="other">Other</option>
        </select>

        <select
          value={sizeFilter}
          onChange={(e) => {
            setSizeFilter(e.target.value as typeof sizeFilter);
            setPage(1);
          }}
          className="md:col-span-2 px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
        >
          <option value="all">Any Size</option>
          <option value="lt1mb">&lt; 1 MB</option>
          <option value="1to10mb">1 – 10 MB</option>
          <option value="gt10mb">&gt; 10 MB</option>
        </select>

        <select
          value={dateFilter}
          onChange={(e) => {
            setDateFilter(e.target.value as typeof dateFilter);
            setPage(1);
          }}
          className="md:col-span-2 px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
        >
          <option value="all">Any Date</option>
          <option value="24h">Last 24h</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>

        <div className="md:col-span-2 flex items-center gap-1.5">
          <select
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [k, d] = e.target.value.split(':') as [SortKey, 'asc' | 'desc'];
              setSortBy(k);
              setSortDir(d);
            }}
            className="flex-1 px-2.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
          >
            <option value="date:desc">Newest</option>
            <option value="date:asc">Oldest</option>
            <option value="size:desc">Largest</option>
            <option value="size:asc">Smallest</option>
            <option value="name:asc">Name A–Z</option>
            <option value="type:asc">Type</option>
          </select>

          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'list' ? 'grid' : 'list'))}
            className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
            title={viewMode === 'list' ? 'Switch to Grid View' : 'Switch to List View'}
          >
            {viewMode === 'list' ? <Grid className="w-4 h-4" /> : <List className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {pagedFiles.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSelectPage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 font-bold cursor-pointer"
            >
              {pagedFiles.every((f) => selectedPaths.has(f.fullPath)) ? (
                <CheckSquare className="w-3.5 h-3.5 text-orange-500" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
              <span>Select Page ({pagedFiles.length})</span>
            </button>
            {selectedPaths.size > 0 && (
              <span className="font-extrabold text-cyan-500">
                {selectedPaths.size} selected
              </span>
            )}
          </div>

          {selectedPaths.size > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {canWrite && (
                <button
                  type="button"
                  onClick={() => setShowBulkMovePrompt((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-600 text-white font-bold cursor-pointer"
                >
                  <FolderInput className="w-3.5 h-3.5" />
                  <span>Move Selected</span>
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  disabled={runningFileOp}
                  onClick={() => void handleBulkDelete()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-600 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedPaths(new Set())}
                className="text-zinc-500 font-bold hover:underline cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      )}

      {showBulkMovePrompt && selectedPaths.size > 0 && (
        <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex flex-col sm:flex-row gap-2 text-xs">
          <input
            type="text"
            value={bulkMoveDestination}
            onChange={(e) => setBulkMoveDestination(e.target.value)}
            placeholder="Destination folder (e.g. media/audio/archive)"
            className="flex-1 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
          />
          <button
            type="button"
            disabled={runningFileOp}
            onClick={() => void handleBulkMove()}
            className="px-4 py-2 rounded-xl bg-cyan-600 text-white font-extrabold cursor-pointer disabled:opacity-50"
          >
            {runningFileOp ? 'Moving...' : 'Confirm Bulk Move'}
          </button>
        </div>
      )}

      {/* Bucket Files Content */}
      {!isBucketReady ? (
        <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs space-y-1">
          <div className="font-extrabold text-amber-600 dark:text-amber-300">
            Bucket File Manager Waiting on Bucket Initialization (HTTP 404)
          </div>
          <p className="text-zinc-600 dark:text-zinc-300">
            Your bucket <span className="font-mono">{FIREBASE_STORAGE_BUCKET}</span> returned 404 from Google Cloud Storage. Once you click{' '}
            <strong>Storage &rarr; Get Started</strong> in Firebase Console, click <strong>Sync Bucket</strong> above to browse, upload, preview, rename, move, and manage all real files immediately.
          </p>
        </div>
      ) : pagedFiles.length === 0 ? (
        <div className="p-8 rounded-2xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-500">
          No files match the current folder or filter criteria.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {pagedFiles.map((entry) => {
            const Icon =
              entry.category === 'audio'
                ? FileAudio
                : entry.category === 'video'
                ? Video
                : entry.category === 'images'
                ? ImageIcon
                : FileText;
            const isDup = Boolean(entry.md5Hash && (md5Counts.get(entry.md5Hash) || 0) > 1);
            const linkedCount = (linkedDocsByPath[entry.fullPath] || []).length;

            return (
              <div
                key={entry.fullPath}
                className="p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 flex flex-col justify-between gap-2.5 text-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <input
                      type="checkbox"
                      checked={selectedPaths.has(entry.fullPath)}
                      onChange={() => toggleSelect(entry.fullPath)}
                      className="w-4 h-4 accent-orange-500 cursor-pointer"
                    />
                    <div className="flex items-center gap-1">
                      {isDup && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-black">
                          DUP MD5
                        </span>
                      )}
                      {linkedCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[9px] font-black">
                          {linkedCount} REF
                        </span>
                      )}
                    </div>
                  </div>

                  {entry.category === 'images' && entry.downloadUrl ? (
                    <button
                      type="button"
                      onClick={() => void handleOpenPreview(entry)}
                      className="w-full h-28 rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800 cursor-pointer"
                    >
                      <img
                        src={entry.downloadUrl}
                        alt={entry.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleOpenPreview(entry)}
                      className="w-full h-24 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/80 flex items-center justify-center cursor-pointer"
                    >
                      <Icon className="w-8 h-8 text-orange-500" />
                    </button>
                  )}

                  <div className="font-bold truncate" title={entry.name}>
                    {entry.name}
                  </div>
                  <div className="text-[11px] text-zinc-500 flex justify-between">
                    <span>{formatBytes(entry.sizeBytes)}</span>
                    <span className="capitalize">{entry.category}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 pt-1 border-t border-zinc-200/60 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => void handleOpenPreview(entry)}
                    className="px-2 py-1 rounded-lg bg-cyan-500/15 text-cyan-500 font-bold text-[10px] cursor-pointer"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectEntry(entry)}
                    className="px-2 py-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 font-bold text-[10px] cursor-pointer"
                  >
                    Info
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadFile(entry)}
                    className="px-2 py-1 rounded-lg bg-zinc-200 dark:bg-zinc-800 font-bold text-[10px] cursor-pointer"
                  >
                    Save
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteSingle(entry)}
                      className="px-2 py-1 rounded-lg bg-red-500/15 text-red-500 font-bold text-[10px] cursor-pointer"
                    >
                      Del
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {pagedFiles.map((entry) => {
            const Icon =
              entry.category === 'audio'
                ? FileAudio
                : entry.category === 'video'
                ? Video
                : entry.category === 'images'
                ? ImageIcon
                : FileText;
            const isDup = Boolean(entry.md5Hash && (md5Counts.get(entry.md5Hash) || 0) > 1);
            const linkedCount = (linkedDocsByPath[entry.fullPath] || []).length;

            return (
              <div
                key={entry.fullPath}
                className="p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-xs hover:border-zinc-300 dark:hover:border-zinc-700"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={selectedPaths.has(entry.fullPath)}
                    onChange={() => toggleSelect(entry.fullPath)}
                    className="w-4 h-4 accent-orange-500 shrink-0 cursor-pointer"
                  />
                  <Icon className="w-4 h-4 text-orange-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold truncate flex flex-wrap items-center gap-1.5">
                      <span className="truncate">{entry.name}</span>
                      {entry.isMigrated && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-500 text-[9px] font-black">
                          MIGRATED
                        </span>
                      )}
                      {isDup && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[9px] font-black">
                          DUPLICATE MD5
                        </span>
                      )}
                      {linkedCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[9px] font-black">
                          LINKED ({linkedCount})
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500 font-mono truncate">
                      {entry.fullPath} &bull; {formatBytes(entry.sizeBytes)} &bull; {entry.contentType}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleOpenPreview(entry)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 font-bold cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadFile(entry)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 font-bold cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectEntry(entry)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 font-bold cursor-pointer"
                  >
                    <Info className="w-3 h-3" />
                    <span>Metadata</span>
                  </button>
                  {canWrite && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setRenameMoveTarget({
                            mode: 'rename',
                            entry,
                            destinationPath: entry.fullPath,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 font-bold cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Rename/Move</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRenameMoveTarget({
                            mode: 'copy',
                            entry,
                            destinationPath: `${entry.folderPath ? `${entry.folderPath}/` : ''}copy_${entry.name}`,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 font-bold cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </button>
                    </>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      disabled={runningFileOp}
                      onClick={() => void handleDeleteSingle(entry)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs pt-2">
          <span className="text-zinc-500">
            Page {safePage} of {totalPages} ({visibleFiles.length} files)
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 font-bold cursor-pointer disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 font-bold cursor-pointer disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Preview Modal (Images, Audio, Video, PDF, Text) */}
      {previewEntry && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-extrabold text-sm truncate">{previewEntry.name}</div>
                <div className="text-[11px] font-mono text-zinc-500 truncate">
                  {previewEntry.fullPath} &bull; {formatBytes(previewEntry.sizeBytes)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEntry(null)}
                className="p-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-zinc-100 dark:bg-zinc-900 p-3 flex items-center justify-center min-h-48">
              {previewEntry.category === 'images' && previewEntry.downloadUrl ? (
                <img
                  src={previewEntry.downloadUrl}
                  alt={previewEntry.name}
                  className="max-h-96 rounded-xl object-contain"
                />
              ) : previewEntry.category === 'audio' && previewEntry.downloadUrl ? (
                <div className="w-full space-y-3 py-4">
                  <div className="text-xs font-bold text-center text-zinc-500">
                    Direct Bucket Audio Player
                  </div>
                  <audio controls autoPlay src={previewEntry.downloadUrl} className="w-full" />
                </div>
              ) : previewEntry.category === 'video' && previewEntry.downloadUrl ? (
                <video
                  controls
                  autoPlay
                  src={previewEntry.downloadUrl}
                  className="w-full max-h-96 rounded-xl bg-black"
                />
              ) : previewEntry.contentType === 'application/pdf' && previewEntry.downloadUrl ? (
                <iframe
                  src={previewEntry.downloadUrl}
                  title={previewEntry.name}
                  className="w-full h-96 rounded-xl border-0"
                />
              ) : previewTextContent !== null ? (
                <pre className="w-full max-h-96 overflow-auto text-[11px] font-mono whitespace-pre-wrap p-2">
                  {previewTextContent}
                </pre>
              ) : (
                <div className="text-xs text-zinc-500 text-center space-y-2 py-6">
                  <p>Inline browser preview is not supported for {previewEntry.contentType}.</p>
                  <button
                    type="button"
                    onClick={() => void handleDownloadFile(previewEntry)}
                    className="px-4 py-2 rounded-xl bg-orange-600 text-white font-bold cursor-pointer"
                  >
                    Download File
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inspect Metadata + Linked DB Docs + Signed Link + Replace File Modal */}
      {inspectEntry && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div className="font-extrabold text-sm truncate">File Metadata &amp; DB Links</div>
              <button
                type="button"
                onClick={() => {
                  setInspectEntry(null);
                  setSignedLinkInfo(null);
                }}
                className="p-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 space-y-1.5 font-mono text-[11px]">
              <div><strong>Path:</strong> {inspectEntry.fullPath}</div>
              <div><strong>Size:</strong> {formatBytes(inspectEntry.sizeBytes)} ({inspectEntry.sizeBytes.toLocaleString()} B)</div>
              <div><strong>MIME Type:</strong> {inspectEntry.contentType}</div>
              <div><strong>MD5 Hash:</strong> {inspectEntry.md5Hash || 'Unavailable'}</div>
              <div><strong>Created:</strong> {inspectEntry.timeCreated || 'Unavailable'}</div>
              <div><strong>Updated:</strong> {inspectEntry.updatedAt || 'Unavailable'}</div>
              {inspectEntry.uploadedBy && <div><strong>Uploaded By:</strong> {inspectEntry.uploadedBy}</div>}
            </div>

            <div className="flex flex-wrap gap-2">
              {inspectEntry.downloadUrl && (
                <button
                  type="button"
                  onClick={() => void handleCopyText('Download URL', inspectEntry.downloadUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-600 text-white font-bold cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Copy Download URL</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleGenerateSignedLink(inspectEntry)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 font-bold cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5 text-orange-500" />
                <span>Generate Signed URL</span>
              </button>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => {
                    setReplacingEntry(inspectEntry);
                    replaceInputRef.current?.click();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-orange-600 text-white font-bold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Replace File (Keep DB Links)</span>
                </button>
              )}
            </div>

            {signedLinkInfo && signedLinkInfo.objectPath === inspectEntry.fullPath && (
              <div className="p-3 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1.5 text-[11px]">
                {signedLinkInfo.loading ? (
                  <div>Requesting server-side V4 Signed URL...</div>
                ) : signedLinkInfo.signedUrl ? (
                  <>
                    <div className="font-bold text-emerald-500">
                      Temporary V4 Signed URL (Expires {new Date(signedLinkInfo.expiresAtIso!).toLocaleTimeString()}):
                    </div>
                    <div className="font-mono break-all text-zinc-500">{signedLinkInfo.signedUrl}</div>
                    <button
                      type="button"
                      onClick={() => void handleCopyText('Signed URL', signedLinkInfo.signedUrl!)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Copy Signed URL
                    </button>
                  </>
                ) : (
                  <div className="text-amber-600 dark:text-amber-300">
                    {signedLinkInfo.reason}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="font-extrabold">
                Linked Firestore Documents ({(linkedDocsByPath[inspectEntry.fullPath] || []).length})
              </div>
              {(linkedDocsByPath[inspectEntry.fullPath] || []).length === 0 ? (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-300">
                  No Firestore track, user avatar, or doc article references this object path (potential orphan).
                </div>
              ) : (
                <div className="space-y-1.5">
                  {(linkedDocsByPath[inspectEntry.fullPath] || []).map((rec, i) => (
                    <div
                      key={`${rec.collectionName}_${rec.docId}_${i}`}
                      className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex justify-between gap-2"
                    >
                      <span className="font-bold truncate">{rec.titleOrName}</span>
                      <span className="font-mono text-zinc-500 shrink-0">
                        {rec.collectionName}/{rec.docId} ({rec.role})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rename / Move / Copy Modal */}
      {renameMoveTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div className="font-extrabold text-sm capitalize">
                {renameMoveTarget.mode === 'copy'
                  ? 'Copy Bucket Object'
                  : 'Rename or Move Object (Updates DB Refs)'}
              </div>
              <button
                type="button"
                onClick={() => setRenameMoveTarget(null)}
                className="p-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-[11px] font-mono text-zinc-500 break-all">
              Source: {renameMoveTarget.entry.fullPath}
            </div>
            <input
              type="text"
              value={renameMoveTarget.destinationPath}
              onChange={(e) =>
                setRenameMoveTarget((prev) =>
                  prev ? { ...prev, destinationPath: e.target.value } : null
                )
              }
              className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 font-mono text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameMoveTarget(null)}
                className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={runningFileOp}
                onClick={() => void handleSubmitRenameMoveCopy()}
                className="px-4 py-2 rounded-xl bg-orange-600 text-white font-extrabold cursor-pointer disabled:opacity-50"
              >
                {runningFileOp ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

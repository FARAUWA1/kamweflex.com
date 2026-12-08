import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  RotateCcw,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { formatBytes, formatEta, formatUploadSpeed } from '../../firebase';
import { sanitizeFolderInputPath } from '../../services/storageControlService';
import type { ManagedUploadQueueItem } from './storageTypes';

interface StorageUploadCenterProps {
  isBucketReady: boolean;
  canWrite: boolean;
  queue: ManagedUploadQueueItem[];
  onEnqueueUploads: (files: FileList | File[], folderPath: string) => void;
  onCancelUpload: (id: string) => void;
  onRetryUpload: (id: string) => void;
  onClearCompleted: () => void;
}

const PRESET_FOLDERS = [
  { value: 'media/audio', label: 'media/audio (Music Masters)' },
  { value: 'media/video', label: 'media/video (Music Videos)' },
  { value: 'media/images', label: 'media/images (Covers & Art)' },
  { value: 'media/documents', label: 'media/documents (PDF / Docs)' },
];

export const StorageUploadCenter: React.FC<StorageUploadCenterProps> = ({
  isBucketReady,
  canWrite,
  queue,
  onEnqueueUploads,
  onCancelUpload,
  onRetryUpload,
  onClearCompleted,
}) => {
  const [targetFolder, setTargetFolder] = useState('media/audio');
  const [customFolder, setCustomFolder] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const effectiveFolder = customFolder.trim()
    ? sanitizeFolderInputPath(customFolder) || targetFolder
    : targetFolder;

  const activeCount = queue.filter((q) => q.status === 'uploading').length;
  const queuedCount = queue.filter((q) => q.status === 'queued').length;
  const completedCount = queue.filter((q) => q.status === 'completed').length;
  const failedCount = queue.filter((q) => q.status === 'failed').length;

  const handleFilesSelected = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onEnqueueUploads(files, effectiveFolder);
  };

  return (
    <div className="space-y-4">
      <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <UploadCloud className="w-5 h-5 text-cyan-500" />
              <span>Upload Management Center</span>
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Multi-file direct bucket uploader with real transfer speeds, ETA countdowns, error diagnostics, and retry controls.
            </p>
          </div>
          {completedCount > 0 && (
            <button
              type="button"
              onClick={onClearCompleted}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Completed ({completedCount})</span>
            </button>
          )}
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[10px] font-extrabold uppercase text-zinc-500">Active</div>
            <div className="text-xl font-black text-cyan-500 mt-0.5">{activeCount}</div>
          </div>
          <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[10px] font-extrabold uppercase text-zinc-500">Queued</div>
            <div className="text-xl font-black mt-0.5">{queuedCount}</div>
          </div>
          <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[10px] font-extrabold uppercase text-zinc-500">Completed</div>
            <div className="text-xl font-black text-emerald-500 mt-0.5">{completedCount}</div>
          </div>
          <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
            <div className="text-[10px] font-extrabold uppercase text-zinc-500">Failed</div>
            <div className="text-xl font-black text-red-500 mt-0.5">{failedCount}</div>
          </div>
        </div>

        {/* Target Folder Selector */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-bold text-zinc-500 mb-1">Preset Bucket Folder</label>
            <select
              value={targetFolder}
              onChange={(e) => setTargetFolder(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 font-bold"
            >
              {PRESET_FOLDERS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-zinc-500 mb-1">
              Or Custom Subfolder Path (Optional)
            </label>
            <input
              type="text"
              value={customFolder}
              onChange={(e) => setCustomFolder(e.target.value)}
              placeholder="e.g. media/audio/masters_2026"
              className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 font-mono"
            />
          </div>
        </div>

        {/* Drag & Drop + Mobile File Picker */}
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            handleFilesSelected(e.target.files);
            e.target.value = '';
          }}
        />
        <div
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
            handleFilesSelected(e.dataTransfer.files);
          }}
          className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors space-y-2 ${
            isDragging
              ? 'border-cyan-500 bg-cyan-500/10'
              : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-900/50'
          }`}
        >
          <FileUp className="w-7 h-7 mx-auto text-orange-500" />
          <div className="text-sm font-extrabold">
            Drop files here to upload directly into{' '}
            <span className="font-mono text-cyan-500">{effectiveFolder}/</span>
          </div>
          <p className="text-[11px] text-zinc-500">
            Supports MP3, WAV, FLAC, MP4, MOV, JPG, PNG, WebP, PDF, TXT, CSV up to 150 MB per file.
          </p>
          <button
            type="button"
            disabled={!canWrite || !isBucketReady}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
          >
            <UploadCloud className="w-4 h-4" />
            <span>
              {!canWrite
                ? 'Read-Only Access (Upload Disabled)'
                : !isBucketReady
                ? 'Bucket Not Activated Yet (404)'
                : 'Select One or Multiple Files'}
            </span>
          </button>
        </div>

        {/* Upload Queue List */}
        {queue.length > 0 && (
          <div className="space-y-2.5 pt-2">
            <div className="text-xs font-extrabold">Upload Queue ({queue.length})</div>
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {queue.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 space-y-2 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-extrabold truncate flex items-center gap-1.5">
                        {item.status === 'completed' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : item.status === 'failed' ? (
                          <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                        ) : null}
                        <span className="truncate">{item.fileName}</span>
                      </div>
                      <div className="text-[11px] text-zinc-500 font-mono truncate">
                        Dest: {item.targetFolder}/ &bull; {formatBytes(item.bytesTransferred)} /{' '}
                        {formatBytes(item.sizeBytes)}
                        {item.speedBytesPerSec > 0 ? ` • ${formatUploadSpeed(item.speedBytesPerSec)}` : ''}
                        {item.etaSeconds ? ` • ${formatEta(item.etaSeconds)}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase ${
                          item.status === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : item.status === 'failed'
                            ? 'bg-red-500/15 text-red-500'
                            : item.status === 'canceled'
                            ? 'bg-zinc-500/15 text-zinc-500'
                            : 'bg-cyan-500/15 text-cyan-500'
                        }`}
                      >
                        {item.status} ({item.percent}%)
                      </span>
                      {(item.status === 'uploading' || item.status === 'queued') && (
                        <button
                          type="button"
                          onClick={() => onCancelUpload(item.id)}
                          className="p-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-red-500 cursor-pointer"
                          title="Cancel upload"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      )}
                      {(item.status === 'failed' || item.status === 'canceled') && canWrite && (
                        <button
                          type="button"
                          onClick={() => onRetryUpload(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-600 text-white font-bold text-[11px] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        item.status === 'failed'
                          ? 'bg-red-500'
                          : item.status === 'completed'
                          ? 'bg-emerald-500'
                          : 'bg-cyan-500'
                      }`}
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>

                  {item.errorMessage ? (
                    <div className="text-[11px] text-red-500 font-bold">{item.errorMessage}</div>
                  ) : (
                    <div className="text-[11px] text-zinc-500">{item.statusText}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

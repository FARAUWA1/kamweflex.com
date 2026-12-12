import React from 'react';
import { CheckCircle2, AlertTriangle, RotateCcw, XCircle, Loader2, FileAudio, Image as ImageIcon } from 'lucide-react';
import {
  UploadProgressDetail,
  formatBytes,
  formatEta,
  formatUploadSpeed,
} from '../firebase';

interface UploadProgressPanelProps {
  activeDetail: UploadProgressDetail | null;
  primaryFile: File | null;
  secondaryFile?: File | null;
  secondaryLabel?: string;
  tertiaryFile?: File | null;
  tertiaryLabel?: string;
  isUploading: boolean;
  overallPercent: number;
  errorMessage: string | null;
  mediaAlreadySavedNotice?: boolean;
  onCancel?: () => void;
  onRetry?: () => void;
  completedMessage?: string | null;
}

export const UploadProgressPanel: React.FC<UploadProgressPanelProps> = ({
  activeDetail,
  primaryFile,
  secondaryFile,
  secondaryLabel = 'Cover Artwork',
  tertiaryFile,
  tertiaryLabel = 'Canvas Video',
  isUploading,
  overallPercent,
  errorMessage,
  mediaAlreadySavedNotice = false,
  onCancel,
  onRetry,
  completedMessage,
}) => {
  if (!isUploading && !errorMessage && !completedMessage && !primaryFile && !secondaryFile && !tertiaryFile) {
    return null;
  }

  const displayPct = Math.max(0, Math.min(100, Math.round(overallPercent)));
  const speedText = activeDetail ? formatUploadSpeed(activeDetail.speedBytesPerSec) : '';
  const etaText = activeDetail ? formatEta(activeDetail.etaSeconds) : '';

  return (
    <div className="space-y-2.5">
      {/* File Selection Summary Pills */}
      {(primaryFile || secondaryFile || tertiaryFile) && (
        <div className="flex flex-wrap gap-2 text-[11px]">
          {primaryFile && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-300 font-semibold max-w-full">
              <FileAudio className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
              <span className="truncate max-w-[190px]">{primaryFile.name}</span>
              <span className="font-mono-num text-zinc-500 shrink-0">
                ({formatBytes(primaryFile.size)})
              </span>
            </div>
          )}
          {secondaryFile && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-300 font-semibold max-w-full">
              <ImageIcon className="w-3.5 h-3.5 text-[#FFD000] shrink-0" />
              <span className="truncate max-w-[150px]">
                {secondaryLabel}: {secondaryFile.name}
              </span>
              <span className="font-mono-num text-zinc-500 shrink-0">
                ({formatBytes(secondaryFile.size)})
              </span>
            </div>
          )}
          {tertiaryFile && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-300 font-semibold max-w-full">
              <FileAudio className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
              <span className="truncate max-w-[190px]">{tertiaryLabel}: {tertiaryFile.name}</span>
              <span className="font-mono-num text-zinc-500 shrink-0">({formatBytes(tertiaryFile.size)})</span>
            </div>
          )}
        </div>
      )}

      {/* Active Upload Progress Telemetry Card */}
      {isUploading && (
        <div className="p-3.5 rounded-2xl bg-[#181818] border border-[#282828] text-white space-y-2">
          <div className="flex items-start justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 font-bold">
              <Loader2 className="w-4 h-4 text-[#1DB954] animate-spin shrink-0" />
              <span className="truncate">
                {activeDetail?.statusText ||
                  (displayPct >= 97
                    ? 'Registering & verifying release on Kamweflex cloud...'
                    : 'Preparing Kamweflex cloud transfer...')}
              </span>
            </div>
            <span className="font-mono-num font-black text-[#1DB954] shrink-0">
              {displayPct}%
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-[#242424] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#1DB954] to-[#1ED760] transition-all duration-200"
              style={{ width: `${displayPct}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#B3B3B3]">
            <div className="flex flex-wrap items-center gap-2 font-mono-num">
              {activeDetail && activeDetail.totalBytes > 0 && (
                <span>
                  {formatBytes(activeDetail.bytesTransferred)} / {formatBytes(activeDetail.totalBytes)}
                </span>
              )}
              {speedText && (
                <span className="text-[#1DB954] font-bold">• {speedText}</span>
              )}
              {etaText && <span>• {etaText}</span>}
            </div>

            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-[11px] font-bold cursor-pointer transition-colors"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Detailed Error & Recovery Card */}
      {errorMessage && !isUploading && (
        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-700 dark:text-rose-300 space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0 flex-1">
              <div className="font-extrabold">
                {mediaAlreadySavedNotice
                  ? 'Media Uploaded — Release Registration Pending Retry'
                  : 'Upload Interrupted — Safe Retry Ready'}
              </div>
              <div className="break-words">{errorMessage}</div>
              {mediaAlreadySavedNotice && (
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                  Your uploaded media file is preserved in cloud storage. Retrying will complete registration without re-uploading the file from 0%.
                </div>
              )}
            </div>
          </div>

          {onRetry && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Now</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Completion Confirmation Banner */}
      {completedMessage && !isUploading && !errorMessage && (
        <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/40 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2 font-bold">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{completedMessage}</span>
        </div>
      )}
    </div>
  );
};

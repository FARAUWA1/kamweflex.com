export type UploadFolder = 'tracks' | 'videos' | 'covers' | 'avatars' | 'documents';

export type UploadStage =
  | 'validating'
  | 'preparing'
  | 'uploading'
  | 'verifying'
  | 'registering'
  | 'completed'
  | 'canceled'
  | 'error';

export type UploadStorageKind = 'firebase_bucket' | 'firestore_vault';

export interface UploadProgressDetail {
  uploadId: string;
  fileName: string;
  fileSizeBytes: number;
  bytesTransferred: number;
  totalBytes: number;
  percent: number;
  speedBytesPerSec: number;
  etaSeconds: number | null;
  stage: UploadStage;
  statusText: string;
  storageKind?: UploadStorageKind;
  attempt?: number;
}

export interface UploadFileResult {
  url: string;
  downloadUrl: string;
  storagePath: string;
  objectPath?: string;
  storageKind: UploadStorageKind;
  uploadId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  fileSizeBytes: number;
  mimeType: string;
  createdAt: string;
}

export interface UploadFileOptions {
  signal?: AbortSignal;
  uploadId?: string;
  onProgress?: (percent: number) => void;
  onDetailedProgress?: (detail: UploadProgressDetail) => void;
}

export type UploadErrorCode =
  | 'AUTH_REQUIRED'
  | 'AUTH_EXPIRED'
  | 'EMPTY_FILE'
  | 'INVALID_FILE_TYPE'
  | 'FILE_TOO_LARGE'
  | 'UPLOAD_CANCELED'
  | 'STORAGE_UNAUTHORIZED'
  | 'STORAGE_BUCKET_UNAVAILABLE'
  | 'STORAGE_QUOTA'
  | 'STORAGE_CORS_OR_NETWORK'
  | 'NETWORK_STALLED'
  | 'VAULT_TIMEOUT'
  | 'VERIFICATION_FAILED';

export class UploadError extends Error {
  public readonly code: UploadErrorCode;
  public readonly stage: UploadStage;
  public readonly recoverable: boolean;

  constructor(
    code: UploadErrorCode,
    message: string,
    stage: UploadStage = 'error',
    recoverable = true
  ) {
    super(message);
    this.name = 'UploadError';
    this.code = code;
    this.stage = stage;
    this.recoverable = recoverable;
  }
}

export const MAX_BUCKET_UPLOAD_BYTES = 150 * 1024 * 1024; // 150 MB
export const MAX_VAULT_UPLOAD_BYTES = 115 * 1024 * 1024; // 115 MB (<= 200 chunks * 580 KB)
export const MAX_COVER_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB
export const MAX_AVATAR_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_DOCUMENT_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export function mapFolderToCloudStorageDirectory(folder: UploadFolder): string {
  switch (folder) {
    case 'tracks':
      return 'media/audio';
    case 'videos':
      return 'media/video';
    case 'covers':
    case 'avatars':
      return 'media/images';
    case 'documents':
      return 'media/documents';
    default:
      return 'media/documents';
  }
}

const ALLOWED_AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.wav',
  '.aac',
  '.m4a',
  '.ogg',
  '.opus',
  '.flac',
  '.webm',
  '.aiff',
  '.aif',
]);

const ALLOWED_VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.m4v',
  '.mov',
  '.webm',
  '.mkv',
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.avif',
]);

const ALLOWED_DOCUMENT_EXTENSIONS = new Set([
  '.pdf',
  '.txt',
  '.csv',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.lrc',
  '.srt',
]);

const BLOCKED_EXTENSIONS = new Set([
  '.svg',
  '.svgz',
  '.html',
  '.htm',
  '.js',
  '.mjs',
  '.cjs',
  '.php',
  '.exe',
  '.sh',
  '.bat',
  '.cmd',
  '.msi',
  '.dll',
]);

export function getFileExtension(fileName: string): string {
  const clean = (fileName || '').trim().toLowerCase();
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === clean.length - 1) return '';
  return clean.slice(dotIdx);
}

export function formatBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${safe} B`;
  const kb = safe / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 1 : 2)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function formatUploadSpeed(bytesPerSec: number): string {
  const safe = Math.max(0, Number(bytesPerSec) || 0);
  if (safe < 1) return '';
  if (safe < 1024) return `${Math.round(safe)} B/s`;
  const kb = safe / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB/s`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB/s`;
}

export function formatEta(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return '';
  }
  const rounded = Math.ceil(seconds);
  if (rounded < 60) return `~${rounded}s left`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `~${mins}m ${secs < 10 ? '0' : ''}${secs}s left`;
}

export function getFileSignature(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export function buildDeterministicUploadId(
  folder: UploadFolder,
  file?: File | null,
  explicitId?: string
): string {
  if (explicitId) {
    const clean = explicitId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
    if (clean.length >= 6) return clean;
  }
  const folderTag = folder.slice(0, 3);
  const rand = Math.random().toString(36).slice(2, 8);
  if (!file) {
    return `med_${folderTag}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96);
  }
  const baseTag = (file.name || 'media')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 18) || 'media';
  return `med_${folderTag}_${Date.now()}_${baseTag}_${rand}`
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
}

export function inferMediaMimeType(file: File, folder: UploadFolder): string {
  const ext = getFileExtension(file.name);
  const rawType = (file.type || '').trim().toLowerCase();

  // Explicit extension mapping takes precedence when browser submits generic octet-stream or x-* aliases
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.flac') return 'audio/flac';
  if (ext === '.aac') return 'audio/aac';
  if (ext === '.m4a') return 'audio/mp4';
  if (ext === '.ogg' || ext === '.opus') return 'audio/ogg';
  if (ext === '.aiff' || ext === '.aif') return 'audio/aiff';
  if (ext === '.webm') return folder === 'videos' ? 'video/webm' : 'audio/webm';
  if (ext === '.mp4' || ext === '.m4v') return 'video/mp4';
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.mkv') return 'video/x-matroska';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.avif') return 'image/avif';
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.txt' || ext === '.lrc' || ext === '.srt') return 'text/plain';
  if (ext === '.csv') return 'text/csv';
  if (ext === '.doc') return 'application/msword';
  if (ext === '.docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (ext === '.xls') return 'application/vnd.ms-excel';
  if (ext === '.xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (ext === '.ppt') return 'application/vnd.ms-powerpoint';
  if (ext === '.pptx') return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

  if (
    rawType &&
    rawType !== 'application/octet-stream' &&
    !rawType.includes('svg') &&
    !rawType.includes('xml') &&
    !rawType.includes('html')
  ) {
    if (folder === 'tracks' && rawType.startsWith('audio/')) return rawType.slice(0, 110);
    if (folder === 'videos' && rawType.startsWith('video/')) return rawType.slice(0, 110);
    if ((folder === 'covers' || folder === 'avatars') && rawType.startsWith('image/')) {
      return rawType.slice(0, 110);
    }
    if (folder === 'documents' && (rawType === 'application/pdf' || rawType.startsWith('text/'))) {
      return rawType.slice(0, 110);
    }
  }

  if (folder === 'videos') return 'video/mp4';
  if (folder === 'tracks') return 'audio/mpeg';
  if (folder === 'documents') return 'application/pdf';
  return 'image/jpeg';
}

export function validateUploadFile(
  file: File,
  folder: UploadFolder,
  maxAllowedBytes?: number
): { mimeType: string; sizeBytes: number } {
  if (!file || typeof file.size !== 'number') {
    throw new UploadError('EMPTY_FILE', 'No valid file was selected for upload.', 'validating', false);
  }
  if (file.size <= 0) {
    throw new UploadError(
      'EMPTY_FILE',
      `Selected file "${file.name || 'file'}" is empty (0 bytes). Please choose a valid media file.`,
      'validating',
      false
    );
  }

  const ext = getFileExtension(file.name);
  const rawType = (file.type || '').trim().toLowerCase();

  if (BLOCKED_EXTENSIONS.has(ext) || rawType.includes('svg') || rawType.includes('html') || rawType.includes('javascript')) {
    throw new UploadError(
      'INVALID_FILE_TYPE',
      `File type "${ext || rawType || 'unknown'}" is not permitted for security reasons.`,
      'validating',
      false
    );
  }

  if (folder === 'tracks') {
    const validAudio =
      ALLOWED_AUDIO_EXTENSIONS.has(ext) ||
      (rawType.startsWith('audio/') && (!ext || ALLOWED_AUDIO_EXTENSIONS.has(ext)));
    if (!validAudio) {
      throw new UploadError(
        'INVALID_FILE_TYPE',
        `Unsupported audio format "${ext || rawType || file.name}". Supported audio formats: MP3, WAV, AAC, M4A, FLAC, OGG, AIFF, and WebM.`,
        'validating',
        false
      );
    }
  } else if (folder === 'videos') {
    const validVideo =
      ALLOWED_VIDEO_EXTENSIONS.has(ext) ||
      (rawType.startsWith('video/') && (!ext || ALLOWED_VIDEO_EXTENSIONS.has(ext)));
    if (!validVideo) {
      throw new UploadError(
        'INVALID_FILE_TYPE',
        `Unsupported video format "${ext || rawType || file.name}". Supported video formats: MP4, WebM, MOV, M4V, and MKV.`,
        'validating',
        false
      );
    }
  } else if (folder === 'documents') {
    const validDoc =
      ALLOWED_DOCUMENT_EXTENSIONS.has(ext) ||
      rawType === 'application/pdf' ||
      rawType === 'text/plain' ||
      rawType === 'text/csv';
    if (!validDoc) {
      throw new UploadError(
        'INVALID_FILE_TYPE',
        `Unsupported document format "${ext || rawType || file.name}". Supported documents: PDF, TXT, CSV, DOC, DOCX, XLS, XLSX, PPT, PPTX, LRC, and SRT.`,
        'validating',
        false
      );
    }
  } else {
    const validImage =
      ALLOWED_IMAGE_EXTENSIONS.has(ext) ||
      (rawType.startsWith('image/') && !rawType.includes('svg') && (!ext || ALLOWED_IMAGE_EXTENSIONS.has(ext)));
    if (!validImage) {
      throw new UploadError(
        'INVALID_FILE_TYPE',
        `Unsupported image format "${ext || rawType || file.name}". Supported cover/avatar formats: JPG, PNG, WebP, GIF, and AVIF.`,
        'validating',
        false
      );
    }
  }

  const folderLimit =
    folder === 'covers'
      ? MAX_COVER_UPLOAD_BYTES
      : folder === 'avatars'
      ? MAX_AVATAR_UPLOAD_BYTES
      : folder === 'documents'
      ? MAX_DOCUMENT_UPLOAD_BYTES
      : MAX_BUCKET_UPLOAD_BYTES;
  const effectiveMax = Math.min(folderLimit, maxAllowedBytes || folderLimit);

  if (file.size > effectiveMax) {
    throw new UploadError(
      'FILE_TOO_LARGE',
      `"${file.name}" is ${formatBytes(file.size)}, which exceeds the ${formatBytes(
        effectiveMax
      )} maximum upload limit for ${folder}.`,
      'validating',
      false
    );
  }

  return {
    mimeType: inferMediaMimeType(file, folder),
    sizeBytes: file.size,
  };
}

export class TransferSpeedTracker {
  private lastSampleTimeMs: number;
  private lastSampleBytes: number;
  private emaSpeedBytesPerSec = 0;

  constructor(initialBytes = 0, nowMs = Date.now()) {
    this.lastSampleTimeMs = nowMs;
    this.lastSampleBytes = initialBytes;
  }

  public update(currentBytes: number, totalBytes: number, nowMs = Date.now()): {
    speedBytesPerSec: number;
    etaSeconds: number | null;
  } {
    const deltaBytes = Math.max(0, currentBytes - this.lastSampleBytes);
    const deltaMs = nowMs - this.lastSampleTimeMs;

    if (deltaMs >= 250 && deltaBytes > 0) {
      const instantRate = (deltaBytes / deltaMs) * 1000;
      this.emaSpeedBytesPerSec =
        this.emaSpeedBytesPerSec > 0
          ? this.emaSpeedBytesPerSec * 0.55 + instantRate * 0.45
          : instantRate;
      this.lastSampleTimeMs = nowMs;
      this.lastSampleBytes = currentBytes;
    } else if (deltaMs > 4000 && deltaBytes === 0) {
      this.emaSpeedBytesPerSec = 0;
    }

    const remainingBytes = Math.max(0, totalBytes - currentBytes);
    const etaSeconds =
      this.emaSpeedBytesPerSec > 100 && remainingBytes > 0
        ? remainingBytes / this.emaSpeedBytesPerSec
        : null;

    return {
      speedBytesPerSec: Math.round(this.emaSpeedBytesPerSec),
      etaSeconds,
    };
  }
}

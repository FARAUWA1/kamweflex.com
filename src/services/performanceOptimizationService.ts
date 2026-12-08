import { doc, getDocFromServer, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  db,
  storage,
  storageGetBytes,
  storageGetDownloadURL,
  storageGetMetadata,
  storageListAll,
  storageRef,
} from '../firebase';
import { DEFAULT_MASTER_CONTROLS } from '../constants/seedData';
import { resolveApiUrl } from '../utils/apiUrl';
import type {
  CodeStatusReport,
  MasterControls,
  PerformanceHistoryEntry,
  PerformanceOptimizationSettings,
  PerformancePreferredFormat,
  Track,
  WebVitalsSnapshot,
  WebsiteImageAssetInfo,
} from '../types';
import type {
  CloudStorageObjectEntry,
  CloudStorageUsageReport,
} from './storageMigrationService';
import {
  copyBucketObject,
  recordStorageAuditEvent,
  replaceBucketObjectPreservingRefs,
  sanitizeBucketRelativePath,
} from './storageControlService';
import type { LinkedDbRecord } from '../components/storage-center/storageTypes';
import type { UploadFolder } from '../utils/uploadHelpers';

const PERF_SETTINGS_STORAGE_KEY = 'kfx_perf_settings_v1';

export const DEFAULT_PERFORMANCE_SETTINGS: PerformanceOptimizationSettings = {
  autoOptimizeOnUpload: true,
  autoMinifyProduction: true,
  imageQuality: 84,
  maxImageDimension: 1600,
  preferredFormat: 'webp',
  responsiveImages: false,
  lazyLoadingOffscreen: true,
  preserveOriginals: true,
};

const optimizedFileWeakSet = new WeakSet<File>();
let cachedAvifSupport: boolean | null = null;
let cachedWebpSupport: boolean | null = null;

export function markFileAsPerformanceOptimized(file: File): void {
  try {
    optimizedFileWeakSet.add(file);
  } catch {
    // Non-blocking
  }
}

export function isFileAlreadyOptimized(file: File): boolean {
  if (optimizedFileWeakSet.has(file)) return true;
  if (/_kfxopt\./i.test(file.name)) return true;
  return false;
}

export function getCachedPerformanceSettings(): PerformanceOptimizationSettings {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(PERF_SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PerformanceOptimizationSettings>;
        return normalizePerfSettings(parsed);
      }
    }
  } catch {
    // Fallback to defaults
  }
  return { ...DEFAULT_PERFORMANCE_SETTINGS };
}

export function setCachedPerformanceSettings(
  next: Partial<PerformanceOptimizationSettings> | null | undefined
): PerformanceOptimizationSettings {
  const normalized = normalizePerfSettings({
    ...getCachedPerformanceSettings(),
    ...(next || {}),
  });
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PERF_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export function normalizePerfSettings(
  raw: Partial<PerformanceOptimizationSettings> | null | undefined
): PerformanceOptimizationSettings {
  const src = raw || {};
  const q = Number(src.imageQuality);
  const maxDim = Number(src.maxImageDimension);
  const fmt = src.preferredFormat;
  return {
    autoOptimizeOnUpload:
      typeof src.autoOptimizeOnUpload === 'boolean'
        ? src.autoOptimizeOnUpload
        : DEFAULT_PERFORMANCE_SETTINGS.autoOptimizeOnUpload,
    autoMinifyProduction:
      typeof src.autoMinifyProduction === 'boolean'
        ? src.autoMinifyProduction
        : DEFAULT_PERFORMANCE_SETTINGS.autoMinifyProduction,
    imageQuality: Number.isFinite(q) ? Math.min(95, Math.max(55, Math.round(q))) : 84,
    maxImageDimension:
      Number.isFinite(maxDim) && maxDim >= 0 ? Math.min(4096, Math.round(maxDim)) : 1600,
    preferredFormat:
      fmt === 'webp' || fmt === 'avif' || fmt === 'original' ? fmt : 'webp',
    responsiveImages: Boolean(src.responsiveImages),
    lazyLoadingOffscreen:
      typeof src.lazyLoadingOffscreen === 'boolean'
        ? src.lazyLoadingOffscreen
        : DEFAULT_PERFORMANCE_SETTINGS.lazyLoadingOffscreen,
    preserveOriginals:
      typeof src.preserveOriginals === 'boolean'
        ? src.preserveOriginals
        : DEFAULT_PERFORMANCE_SETTINGS.preserveOriginals,
    updatedAtIso: src.updatedAtIso,
    updatedByEmail: src.updatedByEmail,
  };
}

export async function supportsBrowserImageFormat(mime: 'image/webp' | 'image/avif'): Promise<boolean> {
  if (mime === 'image/webp' && cachedWebpSupport !== null) return cachedWebpSupport;
  if (mime === 'image/avif' && cachedAvifSupport !== null) return cachedAvifSupport;
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 4;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.8));
    const ok = Boolean(blob && blob.type === mime && blob.size > 0);
    if (mime === 'image/webp') cachedWebpSupport = ok;
    else cachedAvifSupport = ok;
    return ok;
  } catch {
    if (mime === 'image/webp') cachedWebpSupport = false;
    else cachedAvifSupport = false;
    return false;
  }
}

export function shouldAutoOptimizeUpload(file: File, folder: UploadFolder): boolean {
  if (!(folder === 'covers' || folder === 'avatars')) return false;
  const settings = getCachedPerformanceSettings();
  if (!settings.autoOptimizeOnUpload) return false;
  if (!file || file.size <= 0) return false;
  if (isFileAlreadyOptimized(file)) return false;
  const lower = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  if (lower.endsWith('.gif') || mime === 'image/gif') return false;
  if (lower.endsWith('.svg') || mime.includes('svg')) return false;
  return (
    mime.startsWith('image/') ||
    /\.(jpe?g|png|webp|avif)$/i.test(lower)
  );
}

export interface BrowserImageOptimizationResult {
  optimizedFile: File;
  originalBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  formatLabel: string;
  mimeType: string;
  skippedBecauseSmallerOriginal: boolean;
  previewDataUrl: string;
  mobileVariantFile?: File;
}

async function decodeImageSource(blob: Blob): Promise<{
  width: number;
  height: number;
  drawToCanvas: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob);
      return {
        width: bmp.width,
        height: bmp.height,
        drawToCanvas: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h),
        cleanup: () => bmp.close(),
      };
    } catch {
      // Fallback to HTMLImageElement
    }
  }

  return await new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width || 1,
        height: img.naturalHeight || img.height || 1,
        drawToCanvas: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Browser could not decode this image file.'));
    };
    img.src = objectUrl;
  });
}

function swapFileExtension(
  originalName: string,
  targetExt: string,
  tag = '_kfxopt'
): string {
  const clean = (originalName || 'image').replace(/\.[^.]+$/, '').replace(/_kfxopt$/i, '');
  return `${clean}${tag}.${targetExt}`;
}

async function renderScaledCanvasBlob(
  decoded: Awaited<ReturnType<typeof decodeImageSource>>,
  targetW: number,
  targetH: number,
  targetMime: string,
  qualityFloat: number
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  decoded.drawToCanvas(ctx, targetW, targetH);
  return await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, targetMime, qualityFloat)
  );
}

export async function optimizeImageFileInBrowser(
  file: File,
  options?: {
    quality?: number;
    maxDimension?: number;
    preferredFormat?: PerformancePreferredFormat;
    generateMobileVariant?: boolean;
    preserveExtensionIfKeepOriginal?: boolean;
  }
): Promise<BrowserImageOptimizationResult> {
  const settings = getCachedPerformanceSettings();
  const quality = Math.min(95, Math.max(55, options?.quality ?? settings.imageQuality));
  const maxDimension =
    typeof options?.maxDimension === 'number' ? options.maxDimension : settings.maxImageDimension;
  const preferredFormat = options?.preferredFormat ?? settings.preferredFormat;
  const qualityFloat = Number((quality / 100).toFixed(2));

  const decoded = await decodeImageSource(file);
  try {
    const origW = decoded.width;
    const origH = decoded.height;

    let targetW = origW;
    let targetH = origH;
    if (maxDimension > 0 && (origW > maxDimension || origH > maxDimension)) {
      const ratio = Math.min(maxDimension / origW, maxDimension / origH);
      targetW = Math.max(1, Math.round(origW * ratio));
      targetH = Math.max(1, Math.round(origH * ratio));
    }

    const origLower = (file.name || '').toLowerCase();
    const origMime =
      file.type && file.type.startsWith('image/')
        ? file.type
        : origLower.endsWith('.png')
        ? 'image/png'
        : origLower.endsWith('.webp')
        ? 'image/webp'
        : origLower.endsWith('.avif')
        ? 'image/avif'
        : 'image/jpeg';

    let targetMime = origMime;
    let targetExt = origLower.endsWith('.png')
      ? 'png'
      : origLower.endsWith('.webp')
      ? 'webp'
      : origLower.endsWith('.avif')
      ? 'avif'
      : 'jpg';

    if (preferredFormat === 'avif') {
      const avifOk = await supportsBrowserImageFormat('image/avif');
      if (avifOk) {
        targetMime = 'image/avif';
        targetExt = 'avif';
      } else if (await supportsBrowserImageFormat('image/webp')) {
        targetMime = 'image/webp';
        targetExt = 'webp';
      }
    } else if (preferredFormat === 'webp') {
      if (await supportsBrowserImageFormat('image/webp')) {
        targetMime = 'image/webp';
        targetExt = 'webp';
      } else {
        targetMime = 'image/jpeg';
        targetExt = 'jpg';
      }
    } else if (targetMime === 'image/png' && file.size > 350_000) {
      // Even in 'original' mode, if PNG has no alpha necessity and exceeds 350KB, test WebP only if keeping original is false
      if (!options?.preserveExtensionIfKeepOriginal && (await supportsBrowserImageFormat('image/webp'))) {
        targetMime = 'image/webp';
        targetExt = 'webp';
      }
    }

    let blob = await renderScaledCanvasBlob(decoded, targetW, targetH, targetMime, qualityFloat);

    // PNG toBlob ignores quality parameter and can balloon lossless scans; retry with WebP if larger and format allows
    if (
      blob &&
      blob.size >= file.size &&
      targetMime === 'image/png' &&
      preferredFormat !== 'original' &&
      (await supportsBrowserImageFormat('image/webp'))
    ) {
      const webpBlob = await renderScaledCanvasBlob(decoded, targetW, targetH, 'image/webp', qualityFloat);
      if (webpBlob && webpBlob.size < blob.size) {
        blob = webpBlob;
        targetMime = 'image/webp';
        targetExt = 'webp';
      }
    }

    const resized = targetW !== origW || targetH !== origH;
    const isSmaller = Boolean(blob && blob.size > 0 && blob.size < file.size);

    let mobileVariantFile: File | undefined;
    if ((options?.generateMobileVariant ?? settings.responsiveImages) && targetW > 720) {
      const mRatio = 720 / origW;
      const mW = 720;
      const mH = Math.max(1, Math.round(origH * mRatio));
      const mBlob = await renderScaledCanvasBlob(decoded, mW, mH, targetMime, qualityFloat);
      if (mBlob && mBlob.size > 0) {
        mobileVariantFile = new File([mBlob], swapFileExtension(file.name, targetExt, '_mobile'), {
          type: targetMime,
          lastModified: Date.now(),
        });
        markFileAsPerformanceOptimized(mobileVariantFile);
      }
    }

    // Never return a larger file when dimensions did not shrink — safely keep untouched original
    if (!blob || blob.size === 0 || (!isSmaller && !resized)) {
      const previewDataUrl = await blobToDataUrl(file);
      return {
        optimizedFile: file,
        originalBytes: file.size,
        optimizedBytes: file.size,
        savedBytes: 0,
        originalWidth: origW,
        originalHeight: origH,
        width: origW,
        height: origH,
        formatLabel: origMime.replace('image/', '').toUpperCase(),
        mimeType: origMime,
        skippedBecauseSmallerOriginal: true,
        previewDataUrl,
        mobileVariantFile,
      };
    }

    const outName = swapFileExtension(file.name, targetExt, '_kfxopt');
    const optimizedFile = new File([blob], outName, {
      type: targetMime,
      lastModified: Date.now(),
    });
    markFileAsPerformanceOptimized(optimizedFile);
    const previewDataUrl = await blobToDataUrl(optimizedFile);

    return {
      optimizedFile,
      originalBytes: file.size,
      optimizedBytes: optimizedFile.size,
      savedBytes: Math.max(0, file.size - optimizedFile.size),
      originalWidth: origW,
      originalHeight: origH,
      width: targetW,
      height: targetH,
      formatLabel: targetExt.toUpperCase(),
      mimeType: targetMime,
      skippedBecauseSmallerOriginal: false,
      previewDataUrl,
      mobileVariantFile,
    };
  } finally {
    decoded.cleanup();
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not generate image preview data URL.'));
    reader.readAsDataURL(blob);
  });
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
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

export async function fetchCodeStatus(): Promise<CodeStatusReport> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch(resolveApiUrl('/api/admin/performance/code-status'), { headers });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json.error || `Failed to inspect production build (HTTP ${resp.status}).`);
  }
  return json as CodeStatusReport;
}

export async function runCodeOptimization(
  action:
    | 'minify_js'
    | 'minify_css'
    | 'minify_html'
    | 'full_build'
    | 'unused_code_audit'
    | 'toggle_auto_minify'
    | 'trigger_deploy_hook',
  extra?: { enabled?: boolean }
): Promise<Record<string, unknown>> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch(resolveApiUrl('/api/admin/performance/code-optimize'), {
    method: 'POST',
    headers,
    body: JSON.stringify({ action, ...(extra || {}) }),
  });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json.error || `Optimization action failed (HTTP ${resp.status}).`);
  }
  return json;
}

export async function fetchWebsiteImages(): Promise<WebsiteImageAssetInfo[]> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch(resolveApiUrl('/api/admin/performance/website-images'), { headers });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json.error || `Failed to scan website images (HTTP ${resp.status}).`);
  }
  return Array.isArray(json.images) ? json.images : [];
}

export async function optimizeWebsiteImage(params: {
  relativePath: string;
  dryRun?: boolean;
  quality?: number;
  maxDimension?: number;
  preferredFormat?: PerformancePreferredFormat;
  preserveOriginals?: boolean;
}): Promise<{
  ok: boolean;
  dryRun?: boolean;
  relativePath: string;
  originalBytes: number;
  optimizedBytes: number;
  webpBytes?: number | null;
  savedBytes?: number;
  width?: number;
  height?: number;
  previewDataUrl?: string;
}> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch(resolveApiUrl('/api/admin/performance/optimize-website-image'), {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json.error || `Website image optimization failed (HTTP ${resp.status}).`);
  }
  return json;
}

export async function restoreWebsiteImage(relativePath: string): Promise<{
  ok: boolean;
  relativePath: string;
  restoredBytes: number;
}> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch(resolveApiUrl('/api/admin/performance/restore-website-image'), {
    method: 'POST',
    headers,
    body: JSON.stringify({ relativePath }),
  });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json.error || `Restore failed (HTTP ${resp.status}).`);
  }
  return json;
}

export async function fetchMediaCapabilities(): Promise<{
  sharpAvailable: boolean;
  ffmpegAvailable: boolean;
  ffmpegVersion: string | null;
  isServerlessReadOnly: boolean;
  musicProtectionActive: boolean;
}> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch(resolveApiUrl('/api/admin/performance/media-capabilities'), { headers });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json.error || `Failed to inspect media capabilities (HTTP ${resp.status}).`);
  }
  return json;
}

export async function fetchPerformanceHistory(): Promise<{
  history: PerformanceHistoryEntry[];
  settings: PerformanceOptimizationSettings;
}> {
  const headers = await getAdminAuthHeaders();
  const resp = await fetch(resolveApiUrl('/api/admin/performance/history'), { headers });
  const json = await resp.json();
  if (!resp.ok) {
    throw new Error(json.error || `Failed to load performance history (HTTP ${resp.status}).`);
  }
  return {
    history: Array.isArray(json.history) ? json.history : [],
    settings: normalizePerfSettings(json.settings),
  };
}

export async function recordPerformanceHistory(
  entry: Omit<PerformanceHistoryEntry, 'id' | 'createdAtIso'>
): Promise<void> {
  try {
    const headers = await getAdminAuthHeaders();
    await fetch(resolveApiUrl('/api/admin/performance/history'), {
      method: 'POST',
      headers,
      body: JSON.stringify(entry),
    });
  } catch {
    // Non-blocking telemetry history
  }
}

export async function loadPerformanceSettings(): Promise<PerformanceOptimizationSettings> {
  let merged = getCachedPerformanceSettings();
  try {
    const snap = await getDocFromServer(doc(db, 'settings', 'master-controls'));
    if (snap.exists()) {
      const payload = snap.data()?.payload as Partial<MasterControls> | undefined;
      if (payload?.performanceConfig) {
        merged = setCachedPerformanceSettings(payload.performanceConfig);
      }
    }
  } catch {
    // Offline or non-blocking read
  }

  try {
    if (auth.currentUser) {
      const srv = await fetchPerformanceHistory();
      if (srv.settings && !merged.updatedAtIso) {
        merged = setCachedPerformanceSettings(srv.settings);
      }
    }
  } catch {
    // Ignore backend unavailability
  }

  return merged;
}

export async function savePerformanceSettings(
  next: PerformanceOptimizationSettings
): Promise<PerformanceOptimizationSettings> {
  const user = auth.currentUser;
  const normalized = normalizePerfSettings({
    ...next,
    updatedAtIso: new Date().toISOString(),
    updatedByEmail: user?.email || undefined,
  });

  setCachedPerformanceSettings(normalized);

  // Sync inside existing settings/master-controls document (strictly compliant with firestore.rules)
  if (user) {
    try {
      const refDoc = doc(db, 'settings', 'master-controls');
      const snap = await getDocFromServer(refDoc);
      const existingPayload = snap.exists()
        ? (snap.data()?.payload as Partial<MasterControls>)
        : {};
      const nextPayload: MasterControls = {
        ...DEFAULT_MASTER_CONTROLS,
        ...(existingPayload || {}),
        performanceConfig: normalized,
      };
      await setDoc(refDoc, {
        kind: 'master_controls',
        payload: nextPayload,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Firestore performanceConfig sync warning:', err);
    }

    try {
      const headers = await getAdminAuthHeaders();
      await fetch(resolveApiUrl('/api/admin/performance/settings'), {
        method: 'POST',
        headers,
        body: JSON.stringify({ settings: normalized }),
      });
    } catch {
      // Non-blocking backend state mirror
    }

    await recordStorageAuditEvent(
      'PERFORMANCE_SETTINGS_SAVED',
      `autoUpload=${normalized.autoOptimizeOnUpload}, format=${normalized.preferredFormat}, quality=${normalized.imageQuality}%, maxDim=${normalized.maxImageDimension}px, lazy=${normalized.lazyLoadingOffscreen}`
    );

    await recordPerformanceHistory({
      category: 'settings',
      action: 'SETTINGS_UPDATED',
      summary: `Saved settings: Auto-upload=${normalized.autoOptimizeOnUpload ? 'ON' : 'OFF'}, Format=${normalized.preferredFormat.toUpperCase()}, Quality=${normalized.imageQuality}%, LazyLoading=${normalized.lazyLoadingOffscreen ? 'ON' : 'OFF'}.`,
      measured: true,
    });
  }

  return normalized;
}

/**
 * Backup + Optimize a Cloud Storage Bucket image while preserving all linked Firestore references
 */
export async function optimizeCloudStorageImageObject(params: {
  entry: CloudStorageObjectEntry;
  linkedDocs: LinkedDbRecord[];
  settings: PerformanceOptimizationSettings;
  dryRun?: boolean;
}): Promise<{
  objectPath: string;
  backupPath?: string;
  originalBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  formatLabel: string;
  previewDataUrl?: string;
  originalPreviewDataUrl?: string;
  skippedBecauseSmallerOriginal: boolean;
}> {
  const { entry, linkedDocs, settings, dryRun = false } = params;
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with an administrator account first.');

  const cleanPath = sanitizeBucketRelativePath(entry.fullPath);
  const srcRef = storageRef(storage, cleanPath);
  const rawBuf = await storageGetBytes(srcRef);
  const mimeType = entry.contentType || 'image/jpeg';
  const origBlob = new Blob([rawBuf], { type: mimeType });
  const origFile = new File([origBlob], entry.name || 'image.jpg', { type: mimeType });
  const originalPreviewDataUrl = await blobToDataUrl(origBlob);

  const result = await optimizeImageFileInBrowser(origFile, {
    quality: settings.imageQuality,
    maxDimension: settings.maxImageDimension,
    preferredFormat: settings.preferredFormat,
    generateMobileVariant: false,
    preserveExtensionIfKeepOriginal: false,
  });

  if (dryRun) {
    return {
      objectPath: cleanPath,
      originalBytes: result.originalBytes,
      optimizedBytes: result.optimizedBytes,
      savedBytes: result.savedBytes,
      formatLabel: result.formatLabel,
      previewDataUrl: result.previewDataUrl,
      originalPreviewDataUrl,
      skippedBecauseSmallerOriginal: result.skippedBecauseSmallerOriginal,
    };
  }

  if (result.skippedBecauseSmallerOriginal || result.savedBytes <= 0) {
    return {
      objectPath: cleanPath,
      originalBytes: result.originalBytes,
      optimizedBytes: result.originalBytes,
      savedBytes: 0,
      formatLabel: result.formatLabel,
      skippedBecauseSmallerOriginal: true,
    };
  }

  let backupPath: string | undefined;
  if (settings.preserveOriginals) {
    const ownerUid = user.uid.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeName = (entry.name || 'orig.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');
    const encodedRef = encodeURIComponent(cleanPath).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 90);
    backupPath = `media/images/${ownerUid}/perf_orig__${encodedRef}__${Date.now()}_${safeName}`;
    await copyBucketObject(cleanPath, backupPath);
  }

  await replaceBucketObjectPreservingRefs({
    existingObjectPath: cleanPath,
    newFile: result.optimizedFile,
    linkedDocs,
  });

  await recordPerformanceHistory({
    category: 'image',
    action: 'BUCKET_IMAGE_OPTIMIZED',
    summary: `Optimized Cloud Storage image ${cleanPath} (${result.originalBytes} B → ${result.optimizedBytes} B, ${result.formatLabel}).`,
    originalBytes: result.originalBytes,
    optimizedBytes: result.optimizedBytes,
    savedBytes: result.savedBytes,
    measured: true,
  });

  return {
    objectPath: cleanPath,
    backupPath,
    originalBytes: result.originalBytes,
    optimizedBytes: result.optimizedBytes,
    savedBytes: result.savedBytes,
    formatLabel: result.formatLabel,
    skippedBecauseSmallerOriginal: false,
  };
}

export async function findCloudStorageImageBackups(): Promise<
  Array<{
    backupPath: string;
    originalTargetHint: string;
    sizeBytes: number;
    downloadUrl: string;
    timeCreated?: string;
  }>
> {
  const user = auth.currentUser;
  if (!user) return [];
  const ownerUid = user.uid.replace(/[^a-zA-Z0-9_-]/g, '_');
  const folderRef = storageRef(storage, `media/images/${ownerUid}`);
  try {
    const listing = await storageListAll(folderRef);
    const items = listing.items.filter(
      (item) => item.name.startsWith('perf_orig__') || item.name.startsWith('orig_')
    );
    const resolved = await Promise.all(
      items.map(async (item) => {
        const [meta, downloadUrl] = await Promise.all([
          storageGetMetadata(item),
          storageGetDownloadURL(item),
        ]);
        const copiedFrom = meta.customMetadata?.copiedFrom || item.name;
        return {
          backupPath: item.fullPath,
          originalTargetHint: copiedFrom,
          sizeBytes: Number(meta.size || 0),
          downloadUrl,
          timeCreated: meta.timeCreated,
        };
      })
    );
    return resolved;
  } catch {
    return [];
  }
}

export async function restoreCloudStorageImageBackup(params: {
  backupPath: string;
  targetPath: string;
  linkedDocs: LinkedDbRecord[];
}): Promise<{ sizeBytes: number; updatedDbDocsCount: number }> {
  const cleanBackup = sanitizeBucketRelativePath(params.backupPath);
  const cleanTarget = sanitizeBucketRelativePath(params.targetPath);
  const backupRef = storageRef(storage, cleanBackup);
  const [meta, rawBuf] = await Promise.all([
    storageGetMetadata(backupRef),
    storageGetBytes(backupRef),
  ]);
  const mimeType = meta.contentType || 'image/jpeg';
  const fileName = cleanTarget.split('/').pop() || 'restored_image.jpg';
  const file = new File([new Blob([rawBuf], { type: mimeType })], fileName, { type: mimeType });

  const replaced = await replaceBucketObjectPreservingRefs({
    existingObjectPath: cleanTarget,
    newFile: file,
    linkedDocs: params.linkedDocs,
  });

  await recordPerformanceHistory({
    category: 'image',
    action: 'BUCKET_IMAGE_RESTORED',
    summary: `Restored original Cloud Storage image ${cleanTarget} (${replaced.sizeBytes} B).`,
    originalBytes: replaced.sizeBytes,
    optimizedBytes: replaced.sizeBytes,
    savedBytes: 0,
    measured: true,
  });

  return {
    sizeBytes: replaced.sizeBytes,
    updatedDbDocsCount: replaced.updatedDbDocsCount,
  };
}

/**
 * Measure live browser Web Vitals using genuine Performance APIs (zero fake random metrics)
 */
export function collectLiveWebVitals(): Promise<WebVitalsSnapshot> {
  return new Promise((resolve) => {
    let lcpMs: number | null = null;
    let fcpMs: number | null = null;
    let cls: number | null = null;
    let ttfbMs: number | null = null;
    let domInteractiveMs: number | null = null;
    let pageLoadMs: number | null = null;
    let connectionType: string | undefined;

    try {
      const navEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
      if (navEntries && navEntries.length > 0) {
        const nav = navEntries[0];
        if (nav.responseStart > 0) ttfbMs = Math.round(nav.responseStart);
        if (nav.domInteractive > 0) domInteractiveMs = Math.round(nav.domInteractive);
        if (nav.loadEventEnd > 0) {
          pageLoadMs = Math.round(nav.loadEventEnd);
        } else if (nav.domComplete > 0) {
          pageLoadMs = Math.round(nav.domComplete);
        }
      }

      const paintEntries = performance.getEntriesByType('paint');
      for (const p of paintEntries) {
        if (p.name === 'first-contentful-paint') {
          fcpMs = Math.round(p.startTime);
        }
      }

      const navAny = navigator as Navigator & {
        connection?: { effectiveType?: string };
      };
      connectionType = navAny.connection?.effectiveType;
    } catch {
      // Ignore unsupported performance entries
    }

    const observers: PerformanceObserver[] = [];
    if (typeof PerformanceObserver !== 'undefined') {
      try {
        const lcpObs = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const last = entries[entries.length - 1];
          if (last) lcpMs = Math.round(last.startTime);
        });
        lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });
        observers.push(lcpObs);
      } catch {
        // Not supported
      }

      try {
        let clsAcc = 0;
        const clsObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as Array<
            PerformanceEntry & { value?: number; hadRecentInput?: boolean }
          >) {
            if (!entry.hadRecentInput && typeof entry.value === 'number') {
              clsAcc += entry.value;
              cls = Number(clsAcc.toFixed(4));
            }
          }
        });
        clsObs.observe({ type: 'layout-shift', buffered: true });
        observers.push(clsObs);
      } catch {
        // Not supported
      }
    }

    setTimeout(() => {
      for (const obs of observers) {
        try {
          obs.disconnect();
        } catch {
          // ignore
        }
      }
      resolve({
        capturedAtIso: new Date().toISOString(),
        measured: true,
        lcpMs,
        fcpMs,
        cls: cls ?? 0,
        ttfbMs,
        domInteractiveMs,
        pageLoadMs,
        connectionType,
      });
    }, 280);
  });
}

/**
 * Browser-safe video downscale compression (only when Admin explicitly starts compression on a selected compatible video)
 * Never touches audio music masters automatically.
 */
export async function compressVideoFileInBrowser(params: {
  sourceUrl: string;
  fileName: string;
  targetMaxHeight?: number;
  videoBitsPerSecond?: number;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<{ compressedFile: File; originalWidth: number; originalHeight: number; width: number; height: number }> {
  const {
    sourceUrl,
    fileName,
    targetMaxHeight = 720,
    videoBitsPerSecond = 1_400_000,
    signal,
    onProgress,
  } = params;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('This browser does not support client-side video re-encoding.');
  }

  const mimeCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const chosenMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
  if (!chosenMime) {
    throw new Error('Browser MediaRecorder WebM codec is not available on this device.');
  }

  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = sourceUrl;

  await new Promise<void>((resolve, reject) => {
    const onAbort = () => reject(new Error('Video compression canceled.'));
    signal?.addEventListener('abort', onAbort, { once: true });
    video.onloadedmetadata = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    };
    video.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('Could not load video for compression (check CORS or video URL).'));
    };
  });

  const origW = video.videoWidth || 1280;
  const origH = video.videoHeight || 720;
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;

  let outW = origW;
  let outH = origH;
  if (origH > targetMaxHeight) {
    const ratio = targetMaxHeight / origH;
    outH = Math.round(targetMaxHeight / 2) * 2;
    outW = Math.max(2, Math.round((origW * ratio) / 2) * 2);
  }

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not allocate 2D canvas for video processing.');

  const canvasStream = canvas.captureStream(24);
  const recorder = new MediaRecorder(canvasStream, {
    mimeType: chosenMime,
    videoBitsPerSecond,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  return await new Promise((resolve, reject) => {
    let rafId = 0;
    let stopped = false;

    const cleanup = () => {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      try {
        video.pause();
        video.src = '';
      } catch {
        // ignore
      }
    };

    const onAbort = () => {
      cleanup();
      if (recorder.state !== 'inactive') recorder.stop();
      reject(new Error('Video compression canceled by administrator.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    recorder.onstop = () => {
      signal?.removeEventListener('abort', onAbort);
      cleanup();
      const blob = new Blob(chunks, { type: 'video/webm' });
      const base = (fileName || 'video').replace(/\.[^.]+$/, '');
      const compressedFile = new File([blob], `${base}_720p_opt.webm`, {
        type: 'video/webm',
        lastModified: Date.now(),
      });
      resolve({
        compressedFile,
        originalWidth: origW,
        originalHeight: origH,
        width: outW,
        height: outH,
      });
    };

    const drawFrame = () => {
      if (stopped || video.paused || video.ended) return;
      ctx.drawImage(video, 0, 0, outW, outH);
      const pct = Math.min(98, Math.round((video.currentTime / duration) * 100));
      onProgress?.(pct);
      rafId = requestAnimationFrame(drawFrame);
    };

    video.onended = () => {
      onProgress?.(99);
      if (recorder.state !== 'inactive') recorder.stop();
    };

    recorder.start(500);
    video
      .play()
      .then(() => {
        drawFrame();
      })
      .catch((err) => {
        cleanup();
        reject(new Error(`Browser playback error during video optimization: ${err?.message || err}`));
      });
  });
}

export function summarizeMediaPerformanceCatalog(
  tracks: Track[],
  bucketReport: CloudStorageUsageReport | null
): {
  oversizedVideos: Array<{
    id: string;
    title: string;
    artistName: string;
    url: string;
    storagePath?: string;
    sizeBytes: number;
    ext: string;
  }>;
  musicAudioCount: number;
  totalCatalogCoversCount: number;
  bucketImagesCount: number;
  bucketImagesBytes: number;
  bucketVideoCount: number;
  bucketVideoBytes: number;
  bucketAudioCount: number;
  bucketAudioBytes: number;
} {
  const oversizedVideos: Array<{
    id: string;
    title: string;
    artistName: string;
    url: string;
    storagePath?: string;
    sizeBytes: number;
    ext: string;
  }> = [];

  let musicAudioCount = 0;
  let totalCatalogCoversCount = 0;

  for (const t of tracks) {
    if (t.coverUrl) totalCatalogCoversCount++;
    if (t.mediaType === 'video') {
      const sizeBytes = Number(t.sizeBytes || 0);
      const ext = (t.fileName || t.videoUrl || t.audioUrl || '').split('.').pop()?.split('?')[0]?.toUpperCase() || 'MP4';
      if (sizeBytes >= 8 * 1024 * 1024 || sizeBytes === 0) {
        oversizedVideos.push({
          id: t.id,
          title: t.title,
          artistName: t.artistName,
          url: t.videoUrl || t.audioUrl,
          storagePath: t.storagePath,
          sizeBytes,
          ext,
        });
      }
    } else {
      musicAudioCount++;
    }
  }

  return {
    oversizedVideos,
    musicAudioCount,
    totalCatalogCoversCount,
    bucketImagesCount: bucketReport?.categories.images.count || 0,
    bucketImagesBytes: bucketReport?.categories.images.bytes || 0,
    bucketVideoCount: bucketReport?.categories.video.count || 0,
    bucketVideoBytes: bucketReport?.categories.video.bytes || 0,
    bucketAudioCount: bucketReport?.categories.audio.count || 0,
    bucketAudioBytes: bucketReport?.categories.audio.bytes || 0,
  };
}

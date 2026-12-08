import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Code2,
  Cpu,
  Eye,
  FileCode2,
  Film,
  Gauge,
  HardDrive,
  History,
  Image as ImageIcon,
  Layers,
  Lock,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { resolvePlayableMediaUrl } from '../firebase';
import { formatBytes } from '../utils/uploadHelpers';
import { analyzeMediaReferencesAndCleanup, replaceBucketObjectPreservingRefs } from '../services/storageControlService';
import {
  SPARK_FREE_STORAGE_BYTES,
  type CloudStorageObjectEntry,
  type CloudStorageUsageReport,
  scanCloudStorageUsageReport,
} from '../services/storageMigrationService';
import type { LinkedDbRecord } from './storage-center/storageTypes';
import type {
  CodeStatusReport,
  PerformanceHistoryEntry,
  PerformanceOptimizationSettings,
  PerformancePreferredFormat,
  WebVitalsSnapshot,
  WebsiteImageAssetInfo,
} from '../types';
import {
  DEFAULT_PERFORMANCE_SETTINGS,
  collectLiveWebVitals,
  compressVideoFileInBrowser,
  fetchCodeStatus,
  fetchMediaCapabilities,
  fetchPerformanceHistory,
  fetchWebsiteImages,
  findCloudStorageImageBackups,
  optimizeCloudStorageImageObject,
  optimizeImageFileInBrowser,
  optimizeWebsiteImage,
  recordPerformanceHistory,
  restoreCloudStorageImageBackup,
  restoreWebsiteImage,
  runCodeOptimization,
  savePerformanceSettings,
  summarizeMediaPerformanceCatalog,
} from '../services/performanceOptimizationService';

type PerfSubTab = 'code' | 'images' | 'auto_upload' | 'media' | 'storage' | 'monitoring';

interface UnifiedImageCandidate {
  id: string;
  source: 'website' | 'bucket';
  name: string;
  pathLabel: string;
  previewUrl: string;
  format: string;
  width?: number;
  height?: number;
  sizeBytes: number;
  eligible: boolean;
  hasBackup: boolean;
  backupPath?: string;
  websiteAsset?: WebsiteImageAssetInfo;
  bucketEntry?: CloudStorageObjectEntry;
}

interface ImagePreviewModalState {
  item: UnifiedImageCandidate;
  originalUrl: string;
  optimizedUrl: string;
  originalBytes: number;
  optimizedBytes: number;
  webpBytes?: number | null;
  width?: number;
  height?: number;
  formatLabel: string;
  skippedBecauseSmallerOriginal?: boolean;
}

interface BatchJobItem {
  id: string;
  label: string;
  status: 'queued' | 'processing' | 'done' | 'skipped' | 'failed';
  message?: string;
  savedBytes?: number;
}

const SUB_TABS: Array<{ id: PerfSubTab; label: string; icon: React.ReactNode }> = [
  { id: 'code', label: 'Code & Build', icon: <Code2 className="w-3.5 h-3.5" /> },
  { id: 'images', label: 'Images & Photos', icon: <ImageIcon className="w-3.5 h-3.5" /> },
  { id: 'auto_upload', label: 'Auto Upload', icon: <Upload className="w-3.5 h-3.5" /> },
  { id: 'media', label: 'Video & Audio', icon: <Film className="w-3.5 h-3.5" /> },
  { id: 'storage', label: 'Storage & History', icon: <HardDrive className="w-3.5 h-3.5" /> },
  { id: 'monitoring', label: 'Monitoring & Settings', icon: <Gauge className="w-3.5 h-3.5" /> },
];

export const AdminPerformanceCenter: React.FC = () => {
  const { tracks, pushToast } = usePlatform();

  const [subTab, setSubTab] = useState<PerfSubTab>('code');
  const [settings, setSettings] = useState<PerformanceOptimizationSettings>(
    DEFAULT_PERFORMANCE_SETTINGS
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Code & Build state
  const [codeReport, setCodeReport] = useState<CodeStatusReport | null>(null);
  const [loadingCode, setLoadingCode] = useState(false);
  const [runningCodeAction, setRunningCodeAction] = useState<string | null>(null);
  const [unusedAuditResult, setUnusedAuditResult] = useState<{
    scannedSourceFiles: number;
    treeShakingActive: boolean;
    unreferencedDependencies: string[];
    unreferencedPublicImages: string[];
    note: string;
  } | null>(null);

  // Images & Storage state
  const [websiteImages, setWebsiteImages] = useState<WebsiteImageAssetInfo[]>([]);
  const [bucketReport, setBucketReport] = useState<CloudStorageUsageReport | null>(null);
  const [linkedDocsByPath, setLinkedDocsByPath] = useState<Record<string, LinkedDbRecord[]>>({});
  const [bucketBackups, setBucketBackups] = useState<
    Array<{
      backupPath: string;
      originalTargetHint: string;
      sizeBytes: number;
      downloadUrl: string;
      timeCreated?: string;
    }>
  >([]);
  const [loadingImages, setLoadingImages] = useState(false);
  const [imageFilter, setImageFilter] = useState<'all' | 'website' | 'bucket'>('all');
  const [imageSearch, setImageSearch] = useState('');
  const [selectedImageIds, setSelectedImageIds] = useState<string[]>([]);
  const [previewModal, setPreviewModal] = useState<ImagePreviewModalState | null>(null);
  const [busyImageId, setBusyImageId] = useState<string | null>(null);

  // Batch queue controls
  const [batchQueue, setBatchQueue] = useState<BatchJobItem[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchPaused, setBatchPaused] = useState(false);
  const batchPausedRef = useRef(false);
  const batchCanceledRef = useRef(false);

  // Test sandbox image optimizer (Auto Upload tab)
  const [testOptResult, setTestOptResult] = useState<{
    fileName: string;
    originalBytes: number;
    optimizedBytes: number;
    width: number;
    height: number;
    formatLabel: string;
    previewUrl: string;
    skippedBecauseSmallerOriginal: boolean;
  } | null>(null);
  const [testingUploadOpt, setTestingUploadOpt] = useState(false);

  // Media capabilities & video optimizer
  const [mediaCaps, setMediaCaps] = useState<{
    sharpAvailable: boolean;
    ffmpegAvailable: boolean;
    ffmpegVersion: string | null;
    isServerlessReadOnly: boolean;
    musicProtectionActive: boolean;
  } | null>(null);
  const [videoOptTrackId, setVideoOptTrackId] = useState<string | null>(null);
  const [videoOptPercent, setVideoOptPercent] = useState(0);
  const [videoOptPreview, setVideoOptPreview] = useState<{
    trackId: string;
    title: string;
    originalBytes: number;
    compressedFile: File;
    previewUrl: string;
    resolution: string;
    storagePath?: string;
  } | null>(null);
  const videoAbortRef = useRef<AbortController | null>(null);

  // Web Vitals & History
  const [vitals, setVitals] = useState<WebVitalsSnapshot | null>(null);
  const [measuringVitals, setMeasuringVitals] = useState(false);
  const [historyList, setHistoryList] = useState<PerformanceHistoryEntry[]>([]);

  const loadCodeAndHistory = useCallback(async () => {
    setLoadingCode(true);
    try {
      const [codeRes, histRes, capsRes] = await Promise.all([
        fetchCodeStatus(),
        fetchPerformanceHistory(),
        fetchMediaCapabilities(),
      ]);
      setCodeReport(codeRes);
      setHistoryList(histRes.history);
      if (histRes.settings) {
        setSettings((prev) => ({ ...prev, ...histRes.settings }));
      }
      setMediaCaps(capsRes);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not inspect build artifacts.', 'error');
    } finally {
      setLoadingCode(false);
    }
  }, [pushToast]);

  const loadImagesAndStorage = useCallback(async () => {
    setLoadingImages(true);
    try {
      const [siteImgs, bucketRes, backups] = await Promise.all([
        fetchWebsiteImages().catch(() => [] as WebsiteImageAssetInfo[]),
        scanCloudStorageUsageReport().catch(() => null),
        findCloudStorageImageBackups().catch(() => []),
      ]);
      setWebsiteImages(siteImgs);
      setBucketReport(bucketRes);
      setBucketBackups(backups);
      if (bucketRes && bucketRes.files.length > 0) {
        try {
          const analysis = await analyzeMediaReferencesAndCleanup(bucketRes.files);
          setLinkedDocsByPath(analysis.linkedDocsByPath || {});
        } catch {
          // Non-blocking ref scan
        }
      }
    } finally {
      setLoadingImages(false);
    }
  }, []);

  const refreshVitals = useCallback(async () => {
    setMeasuringVitals(true);
    try {
      const snap = await collectLiveWebVitals();
      setVitals(snap);
    } finally {
      setMeasuringVitals(false);
    }
  }, []);

  useEffect(() => {
    void loadCodeAndHistory();
    void loadImagesAndStorage();
    void refreshVitals();
  }, [loadCodeAndHistory, loadImagesAndStorage, refreshVitals]);

  const handleSaveSettings = async (override?: PerformanceOptimizationSettings) => {
    const target = override || settings;
    setSavingSettings(true);
    try {
      const saved = await savePerformanceSettings(target);
      setSettings(saved);
      pushToast('Optimization settings saved & synced platform-wide.', 'success');
      void loadCodeAndHistory();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCodeAction = async (
    action:
      | 'minify_js'
      | 'minify_css'
      | 'minify_html'
      | 'full_build'
      | 'unused_code_audit'
      | 'trigger_deploy_hook'
  ) => {
    setRunningCodeAction(action);
    try {
      const res = await runCodeOptimization(action);
      if (action === 'unused_code_audit') {
        setUnusedAuditResult({
          scannedSourceFiles: Number(res.scannedSourceFiles || 0),
          treeShakingActive: Boolean(res.treeShakingActive),
          unreferencedDependencies: Array.isArray(res.unreferencedDependencies)
            ? (res.unreferencedDependencies as string[])
            : [],
          unreferencedPublicImages: Array.isArray(res.unreferencedPublicImages)
            ? (res.unreferencedPublicImages as string[])
            : [],
          note: String(res.note || ''),
        });
        pushToast('Safe static code audit finished.', 'success');
      } else {
        pushToast(String(res.message || 'Code optimization finished.'), 'success');
      }
      await loadCodeAndHistory();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Code optimization failed.', 'error');
    } finally {
      setRunningCodeAction(null);
    }
  };

  const handleToggleAutoMinify = async () => {
    const nextVal = !settings.autoMinifyProduction;
    const nextSettings = { ...settings, autoMinifyProduction: nextVal };
    setSettings(nextSettings);
    try {
      await runCodeOptimization('toggle_auto_minify', { enabled: nextVal });
      await savePerformanceSettings(nextSettings);
      pushToast(`Automatic Production Minification ${nextVal ? 'ENABLED' : 'PAUSED'}.`, 'success');
      await loadCodeAndHistory();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update auto-minify toggle.', 'error');
    }
  };

  // Unified image catalog (Website static assets + Cloud Storage bucket images)
  const unifiedImages = useMemo<UnifiedImageCandidate[]>(() => {
    const list: UnifiedImageCandidate[] = [];

    for (const img of websiteImages) {
      list.push({
        id: img.id,
        source: 'website',
        name: img.name,
        pathLabel: `/${img.relativePath}`,
        previewUrl: img.publicUrl,
        format: img.format,
        width: img.width,
        height: img.height,
        sizeBytes: img.sizeBytes,
        eligible: img.sizeBytes > 2_000,
        hasBackup: img.hasBackup,
        websiteAsset: img,
      });
    }

    if (bucketReport) {
      for (const obj of bucketReport.files) {
        if (obj.category !== 'images') continue;
        // Skip internal backup copies so we don't optimize backups recursively
        if (obj.name.startsWith('perf_orig__') || obj.name.startsWith('orig_')) continue;
        const matchingBackup = bucketBackups.find(
          (b) => b.originalTargetHint === obj.fullPath || b.backupPath.includes(obj.name)
        );
        const ext = obj.name.split('.').pop()?.toUpperCase() || 'IMG';
        const isGif = ext === 'GIF';
        list.push({
          id: `gcs_${obj.fullPath}`,
          source: 'bucket',
          name: obj.name,
          pathLabel: obj.fullPath,
          previewUrl: obj.downloadUrl,
          format: ext,
          sizeBytes: obj.sizeBytes,
          eligible: !isGif && obj.sizeBytes > 2_000,
          hasBackup: Boolean(matchingBackup),
          backupPath: matchingBackup?.backupPath,
          bucketEntry: obj,
        });
      }
    }

    return list.filter((item) => {
      if (imageFilter !== 'all' && item.source !== imageFilter) return false;
      if (imageSearch.trim()) {
        const q = imageSearch.trim().toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.pathLabel.toLowerCase().includes(q) ||
          item.format.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [websiteImages, bucketReport, bucketBackups, imageFilter, imageSearch]);

  const executeSingleImageOptimization = async (
    item: UnifiedImageCandidate,
    dryRun: boolean
  ) => {
    if (item.source === 'website' && item.websiteAsset) {
      const res = await optimizeWebsiteImage({
        relativePath: item.websiteAsset.relativePath,
        dryRun,
        quality: settings.imageQuality,
        maxDimension: settings.maxImageDimension,
        preferredFormat: settings.preferredFormat,
        preserveOriginals: settings.preserveOriginals,
      });
      if (dryRun && res.previewDataUrl) {
        setPreviewModal({
          item,
          originalUrl: item.previewUrl,
          optimizedUrl: res.previewDataUrl,
          originalBytes: res.originalBytes,
          optimizedBytes: res.optimizedBytes,
          webpBytes: res.webpBytes,
          width: res.width,
          height: res.height,
          formatLabel: settings.preferredFormat.toUpperCase(),
        });
      }
      return {
        savedBytes: res.savedBytes || 0,
        skipped: Boolean(res.savedBytes === 0 && !res.webpBytes),
      };
    }

    if (item.source === 'bucket' && item.bucketEntry) {
      const linked = linkedDocsByPath[item.bucketEntry.fullPath] || [];
      const res = await optimizeCloudStorageImageObject({
        entry: item.bucketEntry,
        linkedDocs: linked,
        settings,
        dryRun,
      });
      if (dryRun && res.previewDataUrl) {
        setPreviewModal({
          item,
          originalUrl: res.originalPreviewDataUrl || item.previewUrl,
          optimizedUrl: res.previewDataUrl,
          originalBytes: res.originalBytes,
          optimizedBytes: res.optimizedBytes,
          formatLabel: res.formatLabel,
          skippedBecauseSmallerOriginal: res.skippedBecauseSmallerOriginal,
        });
      }
      return {
        savedBytes: res.savedBytes,
        skipped: res.skippedBecauseSmallerOriginal,
      };
    }

    return { savedBytes: 0, skipped: true };
  };

  const handlePreviewImage = async (item: UnifiedImageCandidate) => {
    setBusyImageId(item.id);
    try {
      await executeSingleImageOptimization(item, true);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Preview generation failed.', 'error');
    } finally {
      setBusyImageId(null);
    }
  };

  const handleOptimizeSingleImage = async (item: UnifiedImageCandidate) => {
    setBusyImageId(item.id);
    try {
      const res = await executeSingleImageOptimization(item, false);
      pushToast(
        res.savedBytes > 0
          ? `Optimized ${item.name} — saved ${formatBytes(res.savedBytes)}.`
          : `Checked ${item.name}: already compact or WebP companion updated.`,
        'success'
      );
      setPreviewModal(null);
      await Promise.all([loadImagesAndStorage(), loadCodeAndHistory()]);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Image optimization failed.', 'error');
    } finally {
      setBusyImageId(null);
    }
  };

  const handleRestoreImage = async (item: UnifiedImageCandidate) => {
    setBusyImageId(item.id);
    try {
      if (item.source === 'website' && item.websiteAsset) {
        const res = await restoreWebsiteImage(item.websiteAsset.relativePath);
        pushToast(
          `Restored original ${item.name} (${formatBytes(res.restoredBytes)}).`,
          'success'
        );
      } else if (item.source === 'bucket' && item.bucketEntry && item.backupPath) {
        const linked = linkedDocsByPath[item.bucketEntry.fullPath] || [];
        const res = await restoreCloudStorageImageBackup({
          backupPath: item.backupPath,
          targetPath: item.bucketEntry.fullPath,
          linkedDocs: linked,
        });
        pushToast(
          `Restored original ${item.name} (${formatBytes(res.sizeBytes)}, ${res.updatedDbDocsCount} DB refs refreshed).`,
          'success'
        );
      }
      await Promise.all([loadImagesAndStorage(), loadCodeAndHistory()]);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to restore original.', 'error');
    } finally {
      setBusyImageId(null);
    }
  };

  const runBatchOptimization = async (items: UnifiedImageCandidate[]) => {
    if (items.length === 0) {
      pushToast('Select at least one eligible image first.', 'warning');
      return;
    }
    batchPausedRef.current = false;
    batchCanceledRef.current = false;
    setBatchPaused(false);
    setBatchRunning(true);

    const initialQueue: BatchJobItem[] = items.map((it) => ({
      id: it.id,
      label: it.name,
      status: 'queued',
    }));
    setBatchQueue(initialQueue);

    let totalSaved = 0;
    let failedCount = 0;

    for (let i = 0; i < items.length; i++) {
      if (batchCanceledRef.current) break;

      while (batchPausedRef.current && !batchCanceledRef.current) {
        await new Promise((r) => setTimeout(r, 250));
      }
      if (batchCanceledRef.current) break;

      const target = items[i];
      setBatchQueue((prev) =>
        prev.map((q) => (q.id === target.id ? { ...q, status: 'processing', message: 'Compressing...' } : q))
      );

      try {
        const res = await executeSingleImageOptimization(target, false);
        totalSaved += res.savedBytes;
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.id === target.id
              ? {
                  ...q,
                  status: res.savedBytes > 0 ? 'done' : 'skipped',
                  savedBytes: res.savedBytes,
                  message:
                    res.savedBytes > 0
                      ? `Saved ${formatBytes(res.savedBytes)}`
                      : 'WebP variant ready / already smallest',
                }
              : q
          )
        );
      } catch (err) {
        failedCount++;
        setBatchQueue((prev) =>
          prev.map((q) =>
            q.id === target.id
              ? {
                  ...q,
                  status: 'failed',
                  message: err instanceof Error ? err.message : 'Optimization error',
                }
              : q
          )
        );
      }
    }

    setBatchRunning(false);
    await Promise.all([loadImagesAndStorage(), loadCodeAndHistory()]);
    pushToast(
      batchCanceledRef.current
        ? `Batch stopped. Saved ${formatBytes(totalSaved)} so far.`
        : `Batch complete! Saved ${formatBytes(totalSaved)}${failedCount > 0 ? ` (${failedCount} failed)` : ''}.`,
      failedCount > 0 ? 'warning' : 'success'
    );
  };

  const handleRetryFailedBatch = () => {
    const failedIds = new Set(batchQueue.filter((q) => q.status === 'failed').map((q) => q.id));
    const retryItems = unifiedImages.filter((it) => failedIds.has(it.id));
    if (retryItems.length > 0) {
      void runBatchOptimization(retryItems);
    }
  };

  const handleTestBrowserImage = async (file: File) => {
    setTestingUploadOpt(true);
    try {
      const res = await optimizeImageFileInBrowser(file, {
        quality: settings.imageQuality,
        maxDimension: settings.maxImageDimension,
        preferredFormat: settings.preferredFormat,
      });
      setTestOptResult({
        fileName: file.name,
        originalBytes: res.originalBytes,
        optimizedBytes: res.optimizedBytes,
        width: res.width,
        height: res.height,
        formatLabel: res.formatLabel,
        previewUrl: res.previewDataUrl,
        skippedBecauseSmallerOriginal: res.skippedBecauseSmallerOriginal,
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Image test failed.', 'error');
    } finally {
      setTestingUploadOpt(false);
    }
  };

  const mediaSummary = useMemo(
    () => summarizeMediaPerformanceCatalog(tracks, bucketReport),
    [tracks, bucketReport]
  );

  const handleCompressVideoTrack = async (v: (typeof mediaSummary.oversizedVideos)[number]) => {
    const controller = new AbortController();
    videoAbortRef.current = controller;
    setVideoOptTrackId(v.id);
    setVideoOptPercent(2);
    setVideoOptPreview(null);
    try {
      const playableUrl = await resolvePlayableMediaUrl(v.url, v.storagePath);
      const res = await compressVideoFileInBrowser({
        sourceUrl: playableUrl,
        fileName: `${v.title}.mp4`,
        targetMaxHeight: 720,
        signal: controller.signal,
        onProgress: (pct) => setVideoOptPercent(pct),
      });
      const previewUrl = URL.createObjectURL(res.compressedFile);
      setVideoOptPreview({
        trackId: v.id,
        title: v.title,
        originalBytes: v.sizeBytes,
        compressedFile: res.compressedFile,
        previewUrl,
        resolution: `${res.width}x${res.height}`,
        storagePath: v.storagePath,
      });
      pushToast(`Video preview ready for "${v.title}" (${formatBytes(res.compressedFile.size)}).`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Video compression could not run.', 'warning');
    } finally {
      setVideoOptTrackId(null);
      videoAbortRef.current = null;
    }
  };

  const handleApplyVideoReplacement = async () => {
    if (!videoOptPreview || !videoOptPreview.storagePath) {
      pushToast('This video does not live in a Cloud Storage object path yet.', 'warning');
      return;
    }
    try {
      const objPath = videoOptPreview.storagePath.replace(/^gs:\/\/[^/]+\/+/, '');
      const linked = linkedDocsByPath[objPath] || [];
      await replaceBucketObjectPreservingRefs({
        existingObjectPath: objPath,
        newFile: videoOptPreview.compressedFile,
        linkedDocs: linked,
      });
      await recordPerformanceHistory({
        category: 'media',
        action: 'VIDEO_OPTIMIZED',
        summary: `Applied compressed 720p WebM video for "${videoOptPreview.title}" (${formatBytes(
          videoOptPreview.compressedFile.size
        )}).`,
        originalBytes: videoOptPreview.originalBytes || undefined,
        optimizedBytes: videoOptPreview.compressedFile.size,
        savedBytes:
          videoOptPreview.originalBytes > videoOptPreview.compressedFile.size
            ? videoOptPreview.originalBytes - videoOptPreview.compressedFile.size
            : 0,
        measured: true,
      });
      pushToast(`Applied optimized video for "${videoOptPreview.title}"!`, 'success');
      setVideoOptPreview(null);
      await loadCodeAndHistory();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not replace video in Cloud Storage.', 'error');
    }
  };

  const totalHistorySavedBytes = useMemo(
    () => historyList.reduce((acc, h) => acc + Math.max(0, Number(h.savedBytes || 0)), 0),
    [historyList]
  );

  const websiteImagesTotalBytes = useMemo(
    () => websiteImages.reduce((acc, i) => acc + i.sizeBytes, 0),
    [websiteImages]
  );

  const webpCoveragePct = useMemo(() => {
    if (websiteImages.length === 0) return 0;
    const ready = websiteImages.filter((i) => i.hasWebpVariant || i.format === 'WEBP').length;
    return Math.round((ready / websiteImages.length) * 100);
  }, [websiteImages]);

  return (
    <div className="space-y-5">
      {/* HEADER BANNER */}
      <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-400 text-[11px] font-black uppercase tracking-wider">
              <Zap className="w-3.5 h-3.5" />
              <span>Performance Optimization Center</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Website Code, Image &amp; Media Optimization
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-2xl">
              Control production minification, compress existing &amp; newly uploaded photos to WebP/AVIF with recoverable originals, monitor real Web Vitals, and stay cleanly within Firebase Spark free limits.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Spark Free-Tier Safe</span>
            </span>
            <button
              type="button"
              onClick={() => {
                void loadCodeAndHistory();
                void loadImagesAndStorage();
                void refreshVitals();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold cursor-pointer transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingCode || loadingImages ? 'animate-spin' : ''}`}
              />
              <span>Refresh Diagnostics</span>
            </button>
          </div>
        </div>

        {/* 4 KEY SUMMARY CARDS */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Entry JS Bundle (Gzip)
            </div>
            <div className="text-xl font-black mt-1 text-cyan-400">
              {codeReport?.distExists
                ? `${(codeReport.entryJsGzipBytes / 1024).toFixed(1)} KB`
                : 'No Build'}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {codeReport?.chunkCount || 0} split chunks &middot;{' '}
              {codeReport?.estimatedReductionPct || 0}% smaller vs monolith
            </div>
          </div>

          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Auto Upload Image Opt
            </div>
            <div
              className={`text-xl font-black mt-1 ${
                settings.autoOptimizeOnUpload ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {settings.autoOptimizeOnUpload ? 'ACTIVE (ON)' : 'PAUSED (OFF)'}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              Target: {settings.preferredFormat.toUpperCase()} &middot; {settings.imageQuality}% quality
            </div>
          </div>

          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              WebP Asset Coverage
            </div>
            <div className="text-xl font-black mt-1 text-orange-400">{webpCoveragePct}%</div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              {websiteImages.length} site images ({formatBytes(websiteImagesTotalBytes)})
            </div>
          </div>

          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Live LCP / TTFB
            </div>
            <div className="text-xl font-black mt-1 text-amber-400">
              {vitals?.lcpMs ? `${vitals.lcpMs} ms` : vitals?.fcpMs ? `${vitals.fcpMs} ms` : '—'}
            </div>
            <div className="text-[11px] text-zinc-500 mt-0.5">
              Measured &middot; TTFB {vitals?.ttfbMs ? `${vitals.ttfbMs} ms` : '—'}
            </div>
          </div>
        </div>

        {/* SUB-NAVIGATION BAR */}
        <div className="flex flex-wrap gap-2 pt-1 border-t border-zinc-200 dark:border-zinc-800">
          {SUB_TABS.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-extrabold cursor-pointer transition-all ${
                  active
                    ? 'kfx-neon-btn text-[#050505] shadow-sm'
                    : 'bg-zinc-100 dark:bg-[#242424] text-zinc-600 dark:text-[#B3B3B3] hover:bg-zinc-200 dark:hover:bg-[#282828] border border-zinc-200 dark:border-[#282828]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: WEBSITE CODE & PRODUCTION BUILD OPTIMIZATION                 */}
      {/* =================================================================== */}
      {subTab === 'code' && (
        <div className="space-y-5">
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-[#282828] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <FileCode2 className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                  <span>Website Code Minification &amp; Production Build</span>
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Triggers genuine Vite production minification, chunk splitting, HTML compaction, and safe unused dependency auditing without altering your site layout.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleAutoMinify}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer border transition-colors ${
                  settings.autoMinifyProduction
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                    : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 text-zinc-400'
                }`}
              >
                <span>
                  Automatic Production Minification:{' '}
                  {settings.autoMinifyProduction ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>

            {codeReport?.limitationNote && (
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-300 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <div>
                  <span className="font-bold">Runtime Notice: </span>
                  {codeReport.limitationNote}
                </div>
              </div>
            )}

            {/* ACTION BUTTONS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <button
                type="button"
                disabled={Boolean(runningCodeAction) || !codeReport?.canRunLocalBuild}
                onClick={() => void handleCodeAction('minify_js')}
                className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 hover:border-cyan-500/40 disabled:opacity-50 cursor-pointer text-left transition-all"
              >
                <div>
                  <div className="text-xs font-black text-cyan-400">Minify JavaScript</div>
                  <div className="text-[11px] text-zinc-500">Rebuild &amp; esbuild-minify JS chunks</div>
                </div>
                <Code2 className="w-4 h-4 text-cyan-400 shrink-0" />
              </button>

              <button
                type="button"
                disabled={Boolean(runningCodeAction) || !codeReport?.canRunLocalBuild}
                onClick={() => void handleCodeAction('minify_css')}
                className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/40 disabled:opacity-50 cursor-pointer text-left transition-all"
              >
                <div>
                  <div className="text-xs font-black text-emerald-400">Minify CSS</div>
                  <div className="text-[11px] text-zinc-500">Purge &amp; compress Tailwind CSS</div>
                </div>
                <Layers className="w-4 h-4 text-emerald-400 shrink-0" />
              </button>

              <button
                type="button"
                disabled={Boolean(runningCodeAction) || codeReport?.isServerlessReadOnly}
                onClick={() => void handleCodeAction('minify_html')}
                className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 hover:border-orange-500/40 disabled:opacity-50 cursor-pointer text-left transition-all"
              >
                <div>
                  <div className="text-xs font-black text-orange-400">Minify HTML</div>
                  <div className="text-[11px] text-zinc-500">Compact dist/index.html safely</div>
                </div>
                <FileCode2 className="w-4 h-4 text-orange-400 shrink-0" />
              </button>

              <button
                type="button"
                disabled={Boolean(runningCodeAction) || !codeReport?.canRunLocalBuild}
                onClick={() => void handleCodeAction('full_build')}
                className="flex items-center justify-between px-4 py-3.5 rounded-2xl kfx-neon-btn text-[#050505] font-black disabled:opacity-50 cursor-pointer text-left shadow-lg"
              >
                <div>
                  <div className="text-xs font-black">
                    {runningCodeAction === 'full_build'
                      ? 'Building Production Bundle...'
                      : 'Optimize Production Build'}
                  </div>
                  <div className="text-[11px] text-black/75 font-semibold">
                    Full Vite + HTML minification pass
                  </div>
                </div>
                <Zap className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                disabled={Boolean(runningCodeAction)}
                onClick={() => void handleCodeAction('unused_code_audit')}
                className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 hover:border-amber-500/40 disabled:opacity-50 cursor-pointer text-left transition-all"
              >
                <div>
                  <div className="text-xs font-black text-amber-400">
                    Unused Code Audit
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Safe tree-shaking &amp; orphan check
                  </div>
                </div>
                <Trash2 className="w-4 h-4 text-amber-400 shrink-0" />
              </button>

              {codeReport?.deployHookConfigured && (
                <button
                  type="button"
                  disabled={Boolean(runningCodeAction)}
                  onClick={() => void handleCodeAction('trigger_deploy_hook')}
                  className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 cursor-pointer text-left"
                >
                  <div>
                    <div className="text-xs font-black">Trigger Cloud Deploy Hook</div>
                    <div className="text-[11px] text-cyan-200/75">
                      Server-side webhook build trigger
                    </div>
                  </div>
                  <Zap className="w-4 h-4 shrink-0" />
                </button>
              )}
            </div>

            {/* BEFORE / AFTER STATS */}
            {codeReport && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-[11px] font-bold uppercase text-zinc-500">
                    JavaScript Output
                  </div>
                  <div className="text-sm font-black mt-1">
                    {formatBytes(codeReport.totalJsRawBytes)} raw ({formatBytes(codeReport.totalJsGzipBytes)} gzip)
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    {codeReport.previousBuild
                      ? `Previous build: ${formatBytes(codeReport.previousBuild.totalJsRawBytes)}`
                      : `Monolith baseline: ${formatBytes(codeReport.baselineSingleBundleBytes)}`}
                  </div>
                </div>

                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-[11px] font-bold uppercase text-zinc-500">
                    Stylesheets &amp; HTML
                  </div>
                  <div className="text-sm font-black mt-1">
                    CSS {formatBytes(codeReport.totalCssRawBytes)} &middot; HTML{' '}
                    {formatBytes(codeReport.htmlRawBytes)}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    CSS gzip: {formatBytes(codeReport.totalCssGzipBytes)} &middot; HTML gzip:{' '}
                    {formatBytes(codeReport.htmlGzipBytes)}
                  </div>
                </div>

                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="text-[11px] font-bold uppercase text-zinc-500">
                    Last Optimization Run
                  </div>
                  <div className="text-sm font-black mt-1 text-emerald-400">
                    {codeReport.lastOptimizationAction || 'Vite Production Minified'}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-1">
                    {codeReport.lastOptimizationAtIso
                      ? new Date(codeReport.lastOptimizationAtIso).toLocaleString()
                      : codeReport.lastBuildAtIso
                      ? `Build: ${new Date(codeReport.lastBuildAtIso).toLocaleString()}`
                      : 'Ready to run build'}
                  </div>
                </div>
              </div>
            )}

            {/* UNUSED CODE DIAGNOSTIC REPORT */}
            {unusedAuditResult && (
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-2 text-xs">
                <div className="font-black text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Safe Unused Code Audit ({unusedAuditResult.scannedSourceFiles} source files scanned)
                  </span>
                </div>
                <p className="text-zinc-500">{unusedAuditResult.note}</p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <div>
                    <span className="font-bold">Unreferenced dependencies: </span>
                    {unusedAuditResult.unreferencedDependencies.length > 0
                      ? unusedAuditResult.unreferencedDependencies.join(', ')
                      : 'None'}
                  </div>
                  <div>
                    <span className="font-bold">Static doc images unlinked in source: </span>
                    {unusedAuditResult.unreferencedPublicImages.length}
                  </div>
                </div>
              </div>
            )}

            {/* GENERATED CHUNK BREAKDOWN */}
            {codeReport && codeReport.files.length > 0 && (
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                <div className="px-4 py-2.5 bg-zinc-100 dark:bg-zinc-900/90 text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 flex justify-between">
                  <span>Generated Production Chunks ({codeReport.files.length})</span>
                  <span>Raw / Gzip Size</span>
                </div>
                <div className="max-h-64 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800/80">
                  {codeReport.files.slice(0, 20).map((f) => (
                    <div
                      key={f.relativePath}
                      className="px-4 py-2 text-xs flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                            f.kind === 'js'
                              ? 'bg-cyan-500/15 text-cyan-400'
                              : f.kind === 'css'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-orange-500/15 text-orange-400'
                          }`}
                        >
                          {f.kind}
                        </span>
                        <span className="truncate font-mono text-[11px]">{f.name}</span>
                        {f.isEntry && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-bold">
                            ENTRY
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-bold text-zinc-500 shrink-0">
                        {formatBytes(f.rawBytes)} &middot;{' '}
                        <span className="text-zinc-300">{formatBytes(f.gzipBytes)} gz</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: EXISTING IMAGE & PHOTO OPTIMIZATION (WEBSITE + BUCKET)       */}
      {/* =================================================================== */}
      {subTab === 'images' && (
        <div className="space-y-5">
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-orange-400" />
                  <span>Image &amp; Photo Optimization Manager</span>
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Compress &amp; convert website photos and Cloud Storage covers to WebP/AVIF, preview side-by-side before applying, and restore untouched originals anytime.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={batchRunning}
                  onClick={() => {
                    const eligible = unifiedImages.filter((i) => i.eligible).map((i) => i.id);
                    setSelectedImageIds(eligible);
                  }}
                  className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold cursor-pointer"
                >
                  Select All Eligible
                </button>
                <button
                  type="button"
                  disabled={batchRunning || selectedImageIds.length === 0}
                  onClick={() => {
                    const chosen = unifiedImages.filter((i) => selectedImageIds.includes(i.id));
                    void runBatchOptimization(chosen);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-extrabold cursor-pointer disabled:opacity-40"
                >
                  Optimize Selected ({selectedImageIds.length})
                </button>
                <button
                  type="button"
                  disabled={batchRunning}
                  onClick={() => {
                    const eligible = unifiedImages.filter((i) => i.eligible);
                    void runBatchOptimization(eligible);
                  }}
                  className="px-3.5 py-2 rounded-full kfx-neon-btn text-[#050505] text-xs font-black cursor-pointer disabled:opacity-40"
                >
                  Optimize All Eligible
                </button>
              </div>
            </div>

            {/* COMPRESSION PARAMETER CONTROLS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-xs">
              <div>
                <label className="font-bold text-zinc-400 block mb-1">
                  Quality Level ({settings.imageQuality}%)
                </label>
                <input
                  type="range"
                  min={55}
                  max={95}
                  value={settings.imageQuality}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, imageQuality: Number(e.target.value) }))
                  }
                  className="w-full accent-[#1DB954]"
                />
              </div>
              <div>
                <label className="font-bold text-zinc-400 block mb-1">Max Dimensions</label>
                <select
                  value={settings.maxImageDimension}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, maxImageDimension: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 font-semibold"
                >
                  <option value={0}>Keep Original Size</option>
                  <option value={2048}>2048px Max</option>
                  <option value={1600}>1600px Max (Recommended)</option>
                  <option value={1200}>1200px Max</option>
                  <option value={800}>800px Max (Compact)</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-zinc-400 block mb-1">Output Format</label>
                <select
                  value={settings.preferredFormat}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      preferredFormat: e.target.value as PerformancePreferredFormat,
                    }))
                  }
                  className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 font-semibold"
                >
                  <option value="webp">WebP (Recommended)</option>
                  <option value="avif">AVIF (WebP Fallback)</option>
                  <option value="original">Keep Original Format</option>
                </select>
              </div>
              <div className="flex items-center justify-between px-2">
                <span className="font-bold text-zinc-300">Preserve Originals</span>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((p) => ({ ...p, preserveOriginals: !p.preserveOriginals }))
                  }
                  className={`px-3 py-1 rounded-lg font-extrabold cursor-pointer ${
                    settings.preserveOriginals
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/35'
                      : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {settings.preserveOriginals ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {/* BATCH QUEUE PROGRESS */}
            {batchQueue.length > 0 && (
              <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold">
                    Batch Queue:{' '}
                    {batchQueue.filter((q) => q.status === 'done' || q.status === 'skipped').length}
                    /{batchQueue.length} completed
                  </div>
                  <div className="flex items-center gap-2">
                    {batchRunning && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !batchPausedRef.current;
                            batchPausedRef.current = next;
                            setBatchPaused(next);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-400 text-xs font-bold cursor-pointer"
                        >
                          {batchPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                          <span>{batchPaused ? 'Resume' : 'Pause'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            batchCanceledRef.current = true;
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/15 text-red-400 text-xs font-bold cursor-pointer"
                        >
                          <Square className="w-3 h-3" />
                          <span>Cancel</span>
                        </button>
                      </>
                    )}
                    {!batchRunning && batchQueue.some((q) => q.status === 'failed') && (
                      <button
                        type="button"
                        onClick={handleRetryFailedBatch}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-400 text-xs font-bold cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Retry Failed</span>
                      </button>
                    )}
                  </div>
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1 text-[11px]">
                  {batchQueue.map((q) => (
                    <div key={q.id} className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono">{q.label}</span>
                      <span
                        className={`font-bold shrink-0 ${
                          q.status === 'done'
                            ? 'text-emerald-400'
                            : q.status === 'failed'
                            ? 'text-red-400'
                            : q.status === 'processing'
                            ? 'text-cyan-400'
                            : 'text-zinc-500'
                        }`}
                      >
                        {q.message || q.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* FILTER & SEARCH */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex gap-1.5">
                {(
                  [
                    ['all', 'All Sources'],
                    ['website', 'Website Assets'],
                    ['bucket', 'Cloud Storage'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setImageFilter(key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      imageFilter === key
                        ? 'bg-orange-500/20 text-orange-400 border border-orange-500/35'
                        : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={imageSearch}
                onChange={(e) => setImageSearch(e.target.value)}
                placeholder="Search image name or path..."
                className="flex-1 px-3.5 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs outline-none"
              />
            </div>

            {bucketReport && !bucketReport.health.available && (
              <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-3 text-[11px] text-zinc-400">
                Cloud Storage Bucket status: {bucketReport.health.message} Website static images and catalog metadata remain fully inspectable below.
              </div>
            )}

            {/* IMAGE TABLE */}
            <div className="space-y-2">
              {unifiedImages.length === 0 ? (
                <div className="text-center py-8 text-xs text-zinc-500">
                  {loadingImages ? 'Scanning images...' : 'No matching images found.'}
                </div>
              ) : (
                unifiedImages.map((item) => {
                  const selected = selectedImageIds.includes(item.id);
                  const isBusy = busyImageId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() =>
                            setSelectedImageIds((prev) =>
                              selected ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                            )
                          }
                          className="w-4 h-4 accent-[#1DB954] shrink-0"
                        />
                        <img
                          src={item.previewUrl}
                          alt={item.name}
                          loading="lazy"
                          className="w-12 h-12 rounded-xl object-cover bg-zinc-950 border border-zinc-800 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-extrabold truncate">{item.name}</span>
                            <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] font-bold text-zinc-300">
                              {item.format}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                item.source === 'website'
                                  ? 'bg-cyan-500/15 text-cyan-400'
                                  : 'bg-orange-500/15 text-orange-400'
                              }`}
                            >
                              {item.source === 'website' ? 'Website' : 'Cloud Storage'}
                            </span>
                            {item.websiteAsset?.hasWebpVariant && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                                WebP Ready ({formatBytes(item.websiteAsset.webpSizeBytes || 0)})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500 truncate">
                            {item.pathLabel} &middot; {formatBytes(item.sizeBytes)}
                            {item.width && item.height ? ` &middot; ${item.width}x${item.height}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handlePreviewImage(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 text-[11px] font-bold cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Preview</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || !item.eligible}
                          onClick={() => void handleOptimizeSingleImage(item)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 text-[11px] font-extrabold cursor-pointer disabled:opacity-40"
                        >
                          <Zap className="w-3 h-3" />
                          <span>{isBusy ? 'Working...' : 'Optimize'}</span>
                        </button>
                        {item.hasBackup && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRestoreImage(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restore</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: AUTOMATIC IMAGE OPTIMIZATION FOR FUTURE UPLOADS              */}
      {/* =================================================================== */}
      {subTab === 'auto_upload' && (
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-base font-black flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-400" />
                <span>Automatic Optimization for All Future Uploads</span>
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                When ON, every cover artwork and avatar uploaded via Artist Dashboard, Music Release Modal, or Admin Dashboard is compressed &amp; converted before upload.
              </p>
            </div>
            <button
              type="button"
              disabled={savingSettings}
              onClick={() => {
                const next = {
                  ...settings,
                  autoOptimizeOnUpload: !settings.autoOptimizeOnUpload,
                };
                void handleSaveSettings(next);
              }}
              className={`px-4 py-2.5 rounded-2xl text-xs font-black cursor-pointer border transition-all ${
                settings.autoOptimizeOnUpload
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
              }`}
            >
              Auto-Optimize New Uploads: {settings.autoOptimizeOnUpload ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
              <div className="font-black text-cyan-400">Active Upload Pipeline Rules</div>
              <ul className="space-y-1.5 text-zinc-400">
                <li>&bull; Applies cleanly to Cover Artwork &amp; Artist/User Avatars</li>
                <li>
                  &bull; Max dimensions capped at{' '}
                  {settings.maxImageDimension > 0 ? `${settings.maxImageDimension}px` : 'original'}
                </li>
                <li>
                  &bull; Output format: {settings.preferredFormat.toUpperCase()} at{' '}
                  {settings.imageQuality}% quality
                </li>
                <li>&bull; Animated GIFs &amp; SVGs are safely skipped untouched</li>
                <li>&bull; Double-optimization guard (`WeakSet` + `_kfxopt` tag) active</li>
                <li>
                  &bull; Untouched originals backed up when Preserve Originals is{' '}
                  {settings.preserveOriginals ? 'ON' : 'OFF'}
                </li>
              </ul>
            </div>

            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="font-black text-orange-400">
                Test Upload Compression Live (Sandbox)
              </div>
              <p className="text-zinc-500">
                Choose any photo on your device to verify real compression savings before artists upload.
              </p>
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full kfx-neon-btn text-[#050505] font-black cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{testingUploadOpt ? 'Compressing...' : 'Select Image to Test'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleTestBrowserImage(f);
                    e.target.value = '';
                  }}
                />
              </label>

              {testOptResult && (
                <div className="p-3 rounded-xl bg-zinc-950/60 border border-zinc-800 flex items-center gap-3">
                  <img
                    src={testOptResult.previewUrl}
                    alt={testOptResult.fileName}
                    className="w-12 h-12 rounded-lg object-cover border border-zinc-800"
                  />
                  <div className="text-[11px]">
                    <div className="font-bold text-white">{testOptResult.fileName}</div>
                    <div className="text-emerald-400 font-bold">
                      {formatBytes(testOptResult.originalBytes)} &rarr;{' '}
                      {formatBytes(testOptResult.optimizedBytes)} ({testOptResult.formatLabel},{' '}
                      {testOptResult.width}x{testOptResult.height})
                    </div>
                    {testOptResult.skippedBecauseSmallerOriginal && (
                      <div className="text-zinc-400">Original was already smaller and kept.</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: VIDEO & AUDIO OPTIMIZATION (MUSIC QUALITY PROTECTED)         */}
      {/* =================================================================== */}
      {subTab === 'media' && (
        <div className="space-y-5">
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 flex items-start gap-3">
              <Lock className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <div className="font-black text-emerald-400">
                  Music Audio Quality Strictly Protected
                </div>
                <p className="text-zinc-400">
                  All {mediaSummary.musicAudioCount} music audio masters (MP3, WAV, FLAC, AAC) are strictly protected from automatic re-encoding so original studio sound quality is never degraded.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="text-zinc-500 font-bold uppercase text-[10px]">Music Audio Masters</div>
                <div className="text-lg font-black mt-1 flex items-center gap-1.5">
                  <Music className="w-4 h-4 text-cyan-400" />
                  <span>{mediaSummary.musicAudioCount}</span>
                </div>
                <div className="text-[11px] text-emerald-400">Protected (No Lossy Re-encode)</div>
              </div>
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="text-zinc-500 font-bold uppercase text-[10px]">Flagged Large Videos</div>
                <div className="text-lg font-black mt-1 flex items-center gap-1.5 text-orange-400">
                  <Film className="w-4 h-4" />
                  <span>{mediaSummary.oversizedVideos.length}</span>
                </div>
                <div className="text-[11px] text-zinc-500">Videos &ge; 8 MB or uninspected</div>
              </div>
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="text-zinc-500 font-bold uppercase text-[10px]">Server Sharp Image Engine</div>
                <div className="text-lg font-black mt-1 text-emerald-400">
                  {mediaCaps?.sharpAvailable ? 'Active' : 'Browser Fallback'}
                </div>
                <div className="text-[11px] text-zinc-500">Lossless/WebP binary codec</div>
              </div>
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="text-zinc-500 font-bold uppercase text-[10px]">Server FFmpeg Engine</div>
                <div className="text-lg font-black mt-1 text-amber-400">
                  {mediaCaps?.ffmpegAvailable ? 'Installed' : 'Browser WebM Transcoder'}
                </div>
                <div className="text-[11px] text-zinc-500">
                  {mediaCaps?.ffmpegVersion || 'Uses safe client MediaRecorder preview'}
                </div>
              </div>
            </div>

            {videoOptPreview && (
              <div className="rounded-2xl bg-cyan-500/10 border border-cyan-500/35 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-cyan-300">
                      Compressed Video Preview Ready: {videoOptPreview.title}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {videoOptPreview.resolution} WebM &middot;{' '}
                      {videoOptPreview.originalBytes > 0
                        ? `${formatBytes(videoOptPreview.originalBytes)} → `
                        : ''}
                      {formatBytes(videoOptPreview.compressedFile.size)}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleApplyVideoReplacement()}
                      className="px-3.5 py-2 rounded-full kfx-neon-btn text-[#050505] text-xs font-black cursor-pointer"
                    >
                      Apply to Cloud Storage
                    </button>
                    <button
                      type="button"
                      onClick={() => setVideoOptPreview(null)}
                      className="px-3 py-2 rounded-xl bg-zinc-800 text-xs font-bold cursor-pointer"
                    >
                      Discard Preview
                    </button>
                  </div>
                </div>
                <video
                  src={videoOptPreview.previewUrl}
                  controls
                  className="w-full max-h-56 rounded-xl bg-black"
                />
              </div>
            )}

            <div className="space-y-2">
              {mediaSummary.oversizedVideos.length === 0 ? (
                <div className="text-center py-6 text-xs text-zinc-500">
                  No oversized videos flagged in catalog.
                </div>
              ) : (
                mediaSummary.oversizedVideos.map((v) => {
                  const isRunning = videoOptTrackId === v.id;
                  return (
                    <div
                      key={v.id}
                      className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">
                          {v.title} &mdash; <span className="text-zinc-400">{v.artistName}</span>
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          Format: {v.ext} &middot;{' '}
                          {v.sizeBytes > 0 ? formatBytes(v.sizeBytes) : 'Size recorded on bucket'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {isRunning ? (
                          <>
                            <span className="text-xs font-bold text-cyan-400">
                              Compressing {videoOptPercent}%...
                            </span>
                            <button
                              type="button"
                              onClick={() => videoAbortRef.current?.abort()}
                              className="px-3 py-1.5 rounded-xl bg-red-500/15 text-red-400 text-xs font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(videoOptTrackId)}
                            onClick={() => void handleCompressVideoTrack(v)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 text-xs font-extrabold cursor-pointer disabled:opacity-40"
                          >
                            <Film className="w-3.5 h-3.5" />
                            <span>Optimize Video Preview (720p)</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 5: STORAGE MANAGEMENT & OPTIMIZATION HISTORY                    */}
      {/* =================================================================== */}
      {subTab === 'storage' && (
        <div className="space-y-5">
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
            <h3 className="text-base font-black flex items-center gap-2">
              <Archive className="w-4 h-4 text-cyan-400" />
              <span>Storage Footprint &amp; Optimization History</span>
            </h3>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="text-zinc-500 font-bold uppercase text-[10px]">Cloud Bucket Used</div>
                <div className="text-lg font-black mt-1 text-cyan-400">
                  {formatBytes(bucketReport?.totalBytes || 0)}
                </div>
                <div className="text-[11px] text-zinc-500">
                  of {formatBytes(SPARK_FREE_STORAGE_BYTES)} Spark limit ({bucketReport?.totalFiles || 0} files)
                </div>
              </div>
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="text-zinc-500 font-bold uppercase text-[10px]">Website Images</div>
                <div className="text-lg font-black mt-1 text-orange-400">
                  {formatBytes(websiteImagesTotalBytes)}
                </div>
                <div className="text-[11px] text-zinc-500">{websiteImages.length} static assets</div>
              </div>
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="text-zinc-500 font-bold uppercase text-[10px]">
                  Bucket Images / Video / Audio
                </div>
                <div className="text-sm font-black mt-1">
                  {mediaSummary.bucketImagesCount} img &middot; {mediaSummary.bucketVideoCount} vid &middot;{' '}
                  {mediaSummary.bucketAudioCount} aud
                </div>
                <div className="text-[11px] text-zinc-500">
                  Catalog covers tracked: {mediaSummary.totalCatalogCoversCount}
                </div>
              </div>
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="text-zinc-500 font-bold uppercase text-[10px]">
                  Measured Savings Recorded
                </div>
                <div className="text-lg font-black mt-1 text-emerald-400">
                  {formatBytes(totalHistorySavedBytes)}
                </div>
                <div className="text-[11px] text-zinc-500">{historyList.length} logged actions</div>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
              <div className="px-4 py-2.5 bg-zinc-100 dark:bg-zinc-900/90 text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 flex items-center gap-2">
                <History className="w-3.5 h-3.5" />
                <span>Optimization History Log</span>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800/70">
                {historyList.length === 0 ? (
                  <div className="p-6 text-center text-xs text-zinc-500">
                    No optimization actions logged yet. Run a production build or optimize images to log entries.
                  </div>
                ) : (
                  historyList.map((entry) => (
                    <div key={entry.id} className="px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-black uppercase">
                            {entry.action}
                          </span>
                          <span className="font-semibold">{entry.summary}</span>
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5">
                          {new Date(entry.createdAtIso).toLocaleString()}
                          {entry.actorEmail ? ` &middot; ${entry.actorEmail}` : ''}
                        </div>
                      </div>
                      {typeof entry.savedBytes === 'number' && entry.savedBytes > 0 && (
                        <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-400 text-[11px] font-black shrink-0">
                          -{formatBytes(entry.savedBytes)}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 6: PERFORMANCE MONITORING (REAL WEB VITALS) & SETTINGS          */}
      {/* =================================================================== */}
      {subTab === 'monitoring' && (
        <div className="space-y-5">
          {/* LIVE MEASURED WEB VITALS */}
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  <span>Live Performance Monitoring (Real Measured Web Vitals)</span>
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Captured directly from this browser&apos;s Navigation Timing &amp; PerformanceObserver APIs.
                </p>
              </div>
              <button
                type="button"
                disabled={measuringVitals}
                onClick={() => void refreshVitals()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${measuringVitals ? 'animate-spin' : ''}`} />
                <span>Measure Now</span>
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
              {[
                ['LCP (Largest Paint)', vitals?.lcpMs !== null && vitals?.lcpMs !== undefined ? `${vitals.lcpMs} ms` : 'Pending interaction'],
                ['FCP (First Paint)', vitals?.fcpMs !== null && vitals?.fcpMs !== undefined ? `${vitals.fcpMs} ms` : '—'],
                ['CLS (Layout Shift)', vitals?.cls !== null && vitals?.cls !== undefined ? String(vitals.cls) : '0'],
                ['TTFB (Server Response)', vitals?.ttfbMs !== null && vitals?.ttfbMs !== undefined ? `${vitals.ttfbMs} ms` : '—'],
                ['Page Load Time', vitals?.pageLoadMs !== null && vitals?.pageLoadMs !== undefined ? `${vitals.pageLoadMs} ms` : '—'],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-3.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold uppercase text-zinc-500">{label}</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[9px] font-black">
                      MEASURED
                    </span>
                  </div>
                  <div className="text-base font-black mt-1">{val}</div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px] font-black uppercase mr-2">
                  ESTIMATED
                </span>
                <span className="text-zinc-300 font-semibold">
                  At 1,000 monthly visits, current JS/CSS code-splitting saves ~
                  {formatBytes(
                    Math.max(
                      0,
                      ((codeReport?.baselineSingleBundleBytes || 4152600) -
                        (codeReport?.entryJsRawBytes || 918000)) *
                        1000
                    )
                  )}{' '}
                  of monthly visitor bandwidth compared to an unsplit bundle.
                </span>
              </div>
              {vitals?.connectionType && (
                <span className="text-[11px] font-bold text-zinc-400 shrink-0">
                  Network: {vitals.connectionType.toUpperCase()}
                </span>
              )}
            </div>
          </div>

          {/* OPTIMIZATION SETTINGS PANEL */}
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black flex items-center gap-2">
                  <Settings className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                  <span>Platform Optimization Settings</span>
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Persisted cleanly in Firebase Firestore (`master-controls`) &amp; server configuration without requiring any Blaze upgrade.
                </p>
              </div>
              <button
                type="button"
                disabled={savingSettings}
                onClick={() => void handleSaveSettings()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full kfx-neon-btn text-[#050505] text-xs font-black cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingSettings ? 'Saving...' : 'Save Optimization Settings'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {(
                [
                  [
                    'autoOptimizeOnUpload',
                    'Automatically Optimize Newly Uploaded Images',
                    'Compresses covers & avatars cleanly before upload.',
                  ],
                  [
                    'autoMinifyProduction',
                    'Automatic Code Minification in Production',
                    'Keeps JS/CSS/HTML minified on builds.',
                  ],
                  [
                    'responsiveImages',
                    'Generate Responsive Mobile Variants',
                    'Produces lightweight 720px mobile copies alongside desktop artwork.',
                  ],
                  [
                    'lazyLoadingOffscreen',
                    'Lazy-Loading for Offscreen Images',
                    'Applies native loading="lazy" across ResilientImage cards.',
                  ],
                  [
                    'preserveOriginals',
                    'Keep Original Uncompressed Backups',
                    'Stores untouched originals safely so any image can be restored.',
                  ],
                ] as const
              ).map(([field, title, desc]) => {
                const enabled = Boolean(settings[field]);
                return (
                  <div
                    key={field}
                    className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-extrabold">{title}</div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">{desc}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSettings((prev) => ({ ...prev, [field]: !prev[field] }))
                      }
                      className={`px-3 py-1.5 rounded-xl font-black cursor-pointer shrink-0 ${
                        enabled
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/35'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                );
              })}

              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-2">
                <div className="font-extrabold">Default Image Quality &amp; Format</div>
                <div className="flex flex-wrap gap-3 items-center">
                  <div className="flex-1 min-w-[140px]">
                    <span className="text-[11px] text-zinc-500 block">
                      Quality: {settings.imageQuality}%
                    </span>
                    <input
                      type="range"
                      min={55}
                      max={95}
                      value={settings.imageQuality}
                      onChange={(e) =>
                        setSettings((p) => ({ ...p, imageQuality: Number(e.target.value) }))
                      }
                      className="w-full accent-[#1DB954]"
                    />
                  </div>
                  <select
                    value={settings.preferredFormat}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        preferredFormat: e.target.value as PerformancePreferredFormat,
                      }))
                    }
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 font-semibold"
                  >
                    <option value="webp">WebP</option>
                    <option value="avif">AVIF</option>
                    <option value="original">Original</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-cyan-500/10 border border-cyan-500/25 p-3.5 text-xs text-cyan-200 flex items-center gap-2.5">
              <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>
                Zero paid Firebase upgrades required: all client image compression, Web Vitals telemetry, static bundle optimization, and safe original backups run within Firebase Spark (free-tier) limits.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SIDE-BY-SIDE VISUAL PREVIEW MODAL BEFORE APPLYING IMAGE OPTIMIZATION */}
      {/* =================================================================== */}
      {previewModal && (
        <div className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="kf-surface w-full max-w-3xl rounded-3xl border border-zinc-800 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-black uppercase text-amber-400">
                  Preview Before Applying
                </div>
                <h4 className="text-lg font-black">{previewModal.item.name}</h4>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                className="px-3 py-1.5 rounded-xl bg-zinc-800 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-3 space-y-2">
                <div className="text-xs font-extrabold text-zinc-300">
                  Original ({formatBytes(previewModal.originalBytes)})
                </div>
                <img
                  src={previewModal.originalUrl}
                  alt="Original preview"
                  className="w-full h-56 object-contain rounded-xl bg-black"
                />
              </div>
              <div className="rounded-2xl bg-zinc-900 border border-emerald-500/35 p-3 space-y-2">
                <div className="text-xs font-extrabold text-emerald-400">
                  Optimized ({formatBytes(previewModal.optimizedBytes)} &middot;{' '}
                  {previewModal.formatLabel})
                  {previewModal.webpBytes
                    ? ` &middot; WebP ${formatBytes(previewModal.webpBytes)}`
                    : ''}
                </div>
                <img
                  src={previewModal.optimizedUrl}
                  alt="Optimized preview"
                  className="w-full h-56 object-contain rounded-xl bg-black"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
              <div className="text-xs text-zinc-400">
                {previewModal.originalBytes > previewModal.optimizedBytes
                  ? `Reduces file size by ${formatBytes(
                      previewModal.originalBytes - previewModal.optimizedBytes
                    )} (${Math.round(
                      ((previewModal.originalBytes - previewModal.optimizedBytes) /
                        previewModal.originalBytes) *
                        100
                    )}%).`
                  : 'Original is already compact; WebP twin will be generated if smaller.'}
              </div>
              <button
                type="button"
                disabled={busyImageId === previewModal.item.id}
                onClick={() => void handleOptimizeSingleImage(previewModal.item)}
                className="px-4 py-2 rounded-full kfx-neon-btn text-[#050505] text-xs font-black cursor-pointer"
              >
                Apply Optimization Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

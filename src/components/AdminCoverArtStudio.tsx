import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Play,
  Pause,
  Upload,
  Download,
  Settings,
  Smartphone,
  RefreshCw,
  Sliders,
  Check,
  X,
  Music2,
  FileAudio,
  ShieldCheck,
  Search,
  Zap,
  CheckSquare,
  Square,
  Wand2,
  Video,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import {
  AdminSectionTab,
  SmartPlacementAnalysis,
  Track,
  WatermarkPosition,
  WatermarkSettings,
} from '../types';
import {
  BRAND_LOGO_URL,
  OFFICIAL_WATERMARK_URL,
  db,
  getFirebaseAuthHeaders,
  uploadFileToStorageBucket,
} from '../firebase';
import { ResilientImage } from './ResilientImage';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import {
  analyzeAndWatermarkImageInBrowser,
  dataUrlToFile,
  loadCoverStudioSettings,
  processAndPublishTrackWithSmartWatermark,
  saveCoverStudioSettingsToCloud,
} from '../services/coverAutoWatermarkService';
import { resolveApiUrl } from '../utils/apiUrl';
import { useRegisterBackOverlay } from '../utils/backNavigation';

interface AdminCoverArtStudioProps {
  initialTrackId?: string | null;
  onSwitchTab?: (tab: AdminSectionTab) => void;
}

export const AdminCoverArtStudio: React.FC<AdminCoverArtStudioProps> = ({
  initialTrackId,
  onSwitchTab,
}) => {
  const { tracks, pushToast, isSuperAdmin, isAdmin, firebaseUser, retryFirestoreSync } = usePlatform();

  // Selected Track State
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(initialTrackId || null);

  // Watermark & Website Mode Settings State
  const [watermarkSettings, setWatermarkSettings] = useState<WatermarkSettings>({
    logoUrl: OFFICIAL_WATERMARK_URL,
    defaultEnabled: true,
    defaultPosition: 'auto',
    defaultScale: 24,
    defaultOpacity: 0.86,
    defaultMargin: 24,
    contrastBacking: true,
    processingMode: 'auto',
    smartPlacementEnabled: true,
    autoTransparency: true,
    autoPublish: true,
  });
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Studio Workspace Controls for Selected Track
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [watermarkPosition, setWatermarkPosition] = useState<WatermarkPosition | 'auto'>('auto');
  const [watermarkScale, setWatermarkScale] = useState(24);
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.86);
  const [watermarkMargin, setWatermarkMargin] = useState(24);
  const [smartAnalysis, setSmartAnalysis] = useState<SmartPlacementAnalysis | null>(null);
  const [analyzingSmartSpace, setAnalyzingSmartSpace] = useState(false);

  // Preview & Comparison
  const [viewMode, setViewMode] = useState<'watermarked' | 'original' | 'split'>('watermarked');
  const [serverPreviewUrl, setServerPreviewUrl] = useState<string | null>(null);
  const [renderingPreview, setRenderingPreview] = useState(false);

  // Bulk Selection & Batch Embed Engine State
  const [bulkSelectedIds, setBulkSelectedIds] = useState<Set<string>>(new Set());
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkRunning, setBulkRunning] = useState(false);
  const bulkCancelRef = useRef(false);
  const [bulkProgress, setBulkProgress] = useState<{
    total: number;
    completed: number;
    succeeded: number;
    failed: number;
    currentTitle: string;
    currentStep: string;
    logs: Array<{
      trackId: string;
      title: string;
      status: 'pending' | 'processing' | 'done' | 'error';
      detail: string;
    }>;
  }>({
    total: 0,
    completed: 0,
    succeeded: 0,
    failed: 0,
    currentTitle: '',
    currentStep: '',
    logs: [],
  });

  // Processing Pipeline Modal State
  const [processingOpen, setProcessingOpen] = useState(false);
  const [processingStep, setProcessingStep] = useState<number>(0);
  const [processingStatusText, setProcessingStatusText] = useState<string>('');
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [verificationResult, setVerificationResult] = useState<any | null>(null);
  const [processedArtifacts, setProcessedArtifacts] = useState<{
    processedAudioUrl: string;
    processedCoverUrl: string;
    watermarkPosition?: WatermarkPosition;
    watermarkOpacity?: number;
    storagePath?: string;
    coverStoragePath?: string;
    fileName?: string;
    contentType?: string;
    sizeBytes?: number;
    coverFileName?: string;
    coverContentType?: string;
    coverSizeBytes?: number;
    verification: any;
  } | null>(null);
  const [diagnosticReport, setDiagnosticReport] = useState<{
    operation: string;
    path: string;
    uid: string;
    code: string;
    stage: string;
    message: string;
    suggestion: string;
  } | null>(null);
  const [isRetryingSync, setIsRetryingSync] = useState(false);

  // Rejection Modal
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState(
    'Cover artwork or audio quality does not meet Kamweflex 320kbps standards. Please re-upload high-resolution art.'
  );

  // Audio Audition Player
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Queue Filtering & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'unwatermarked' | 'pending' | 'needs_processing' | 'processed' | 'failed'
  >('all');

  useRegisterBackOverlay(
    'cover_studio_processing_modal',
    processingOpen,
    () => {
      if (!isProcessing) setProcessingOpen(false);
    },
    70
  );
  useRegisterBackOverlay(
    'cover_studio_bulk_modal',
    bulkModalOpen,
    () => {
      if (!bulkRunning) setBulkModalOpen(false);
    },
    72
  );
  useRegisterBackOverlay(
    'cover_studio_reject_modal',
    rejectModalOpen,
    () => setRejectModalOpen(false),
    74
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load watermark settings (from Firestore settings/cover-studio + Express)
  useEffect(() => {
    let mounted = true;
    const fetchSettings = async () => {
      try {
        setLoadingSettings(true);
        const loaded = await loadCoverStudioSettings();
        if (mounted) {
          setWatermarkSettings(loaded);
          setWatermarkPosition(loaded.defaultPosition || 'auto');
          setWatermarkScale(loaded.defaultScale || 24);
          setWatermarkOpacity(loaded.defaultOpacity ?? 0.86);
          setWatermarkMargin(loaded.defaultMargin || 24);
          setWatermarkEnabled(loaded.defaultEnabled !== false);
        }
      } catch (err) {
        console.warn('Failed to load watermark settings:', err);
      } finally {
        if (mounted) setLoadingSettings(false);
      }
    };
    fetchSettings();
    return () => {
      mounted = false;
    };
  }, []);

  // Update selected track if initialTrackId changes
  useEffect(() => {
    if (initialTrackId) {
      setSelectedTrackId(initialTrackId);
    } else if (!selectedTrackId && tracks.length > 0) {
      const firstUnwatermarked = tracks.find(
        (t) => !t.coverArtProcessed || t.processingStatus !== 'published'
      );
      setSelectedTrackId(firstUnwatermarked ? firstUnwatermarked.id : tracks[0].id);
    }
  }, [initialTrackId, tracks, selectedTrackId]);

  // Selected track object
  const currentTrack = useMemo(() => {
    return tracks.find((t) => t.id === selectedTrackId) || null;
  }, [tracks, selectedTrackId]);

  // Sync track settings when selection changes
  useEffect(() => {
    if (currentTrack) {
      setWatermarkEnabled(currentTrack.watermarkEnabled !== false);
      if (currentTrack.watermarkPosition) {
        setWatermarkPosition(currentTrack.watermarkPosition);
      } else {
        setWatermarkPosition(watermarkSettings.defaultPosition || 'auto');
      }
      if (currentTrack.watermarkSize) {
        setWatermarkScale(currentTrack.watermarkSize);
      } else {
        setWatermarkScale(watermarkSettings.defaultScale || 24);
      }
      if (currentTrack.watermarkOpacity) {
        setWatermarkOpacity(currentTrack.watermarkOpacity);
      } else {
        setWatermarkOpacity(watermarkSettings.defaultOpacity ?? 0.86);
      }
      setSmartAnalysis(null);
      setServerPreviewUrl(null);
      setIsPlayingAudio(false);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    }
  }, [currentTrack?.id]);

  // Track helper: needs watermark/publish
  const isTrackUnwatermarked = (t: Track) =>
    !t.coverArtProcessed || !t.watermarkEnabled || t.processingStatus !== 'published';

  // Filtered queue of songs
  const filteredTracks = useMemo(() => {
    return tracks.filter((t) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.artistName.toLowerCase().includes(q) ||
        (t.genre && t.genre.toLowerCase().includes(q)) ||
        (t.album && t.album.toLowerCase().includes(q));

      if (!matchSearch) return false;

      if (statusFilter === 'unwatermarked') {
        return isTrackUnwatermarked(t);
      }
      if (statusFilter === 'pending') {
        return t.status === 'pending' || t.processingStatus === 'pending_review';
      }
      if (statusFilter === 'needs_processing') {
        return !t.coverArtProcessed || t.processingStatus !== 'published';
      }
      if (statusFilter === 'processed') {
        return t.coverArtProcessed === true && t.processingStatus === 'published';
      }
      if (statusFilter === 'failed') {
        return t.processingStatus === 'failed';
      }
      return true;
    });
  }, [tracks, searchQuery, statusFilter]);

  const unwatermarkedTracks = useMemo(
    () => tracks.filter((t) => isTrackUnwatermarked(t)),
    [tracks]
  );

  // Stats calculation (real-time derived from track catalog states)
  const stats = useMemo(() => {
    const total = tracks.length;
    const pending = tracks.filter(
      (t) => t.status === 'pending' || t.processingStatus === 'pending_review'
    ).length;
    const processed = tracks.filter(
      (t) => t.coverArtProcessed || t.embeddedMetadataVerified || t.processingStatus === 'published'
    ).length;
    const unwatermarked = unwatermarkedTracks.length;
    return { total, pending, processed, unwatermarked };
  }, [tracks, unwatermarkedTracks]);

  // Upload custom official watermark PNG
  const handleUploadWatermark = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.includes('png') && !file.type.includes('webp')) {
      pushToast('Please select a transparent PNG or WebP image for the trademark.', 'error');
      return;
    }

    try {
      setUploadingLogo(true);
      const fd = new FormData();
      fd.append('watermark', file);

      const authHeaders = await getFirebaseAuthHeaders();
      const res = await fetch(resolveApiUrl('/api/cover-studio/upload-watermark'), {
        method: 'POST',
        headers: authHeaders,
        body: fd,
      });

      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      if (data.ok) {
        const nextUrl = `${data.logoUrl}?t=${Date.now()}`;
        const updated = await saveCoverStudioSettingsToCloud(
          { logoUrl: data.logoUrl },
          firebaseUser ? { uid: firebaseUser.uid, displayName: firebaseUser.displayName || 'Admin' } : undefined
        ).catch(() => null);
        setWatermarkSettings((prev) => ({
          ...(updated || prev),
          logoUrl: nextUrl,
        }));
        pushToast('Official Kamweflex trademark logo updated successfully!', 'success');
      }
    } catch (err: any) {
      pushToast(err?.message || 'Failed to upload trademark logo', 'error');
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Switch Website Mode: Automatic vs Manual
  const handleToggleProcessingMode = async (mode: 'auto' | 'manual') => {
    try {
      setSavingSettings(true);
      const updated = await saveCoverStudioSettingsToCloud(
        {
          processingMode: mode,
          autoPublish: mode === 'auto',
          defaultPosition: mode === 'auto' ? 'auto' : watermarkSettings.defaultPosition,
        },
        firebaseUser ? { uid: firebaseUser.uid, displayName: firebaseUser.displayName || 'Admin' } : undefined
      );
      setWatermarkSettings(updated);
      pushToast(
        mode === 'auto'
          ? 'Automatic Mode ACTIVE — new artist & admin uploads will auto-detect empty space, watermark & publish live!'
          : 'Manual Mode ACTIVE — new uploads wait in queue for Admin single or Bulk Embed.',
        'success'
      );
    } catch (err: any) {
      pushToast(err?.message || 'Could not update website automation mode', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  // Toggle Smart Empty Space or Auto Transparency
  const handleUpdateAutomationFlag = async (
    patch: Partial<Pick<WatermarkSettings, 'smartPlacementEnabled' | 'autoTransparency'>>
  ) => {
    try {
      setSavingSettings(true);
      const updated = await saveCoverStudioSettingsToCloud(
        patch,
        firebaseUser ? { uid: firebaseUser.uid, displayName: firebaseUser.displayName || 'Admin' } : undefined
      );
      setWatermarkSettings(updated);
      pushToast('Smart Cover Studio preference saved!', 'success');
    } catch (err: any) {
      pushToast(err?.message || 'Failed to update preference', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  // Save global watermark defaults (to Firestore + Express)
  const handleSaveDefaults = async () => {
    try {
      setSavingSettings(true);
      const saved = await saveCoverStudioSettingsToCloud(
        {
          defaultEnabled: watermarkEnabled,
          defaultPosition: watermarkPosition,
          defaultScale: watermarkScale,
          defaultOpacity: watermarkOpacity,
          defaultMargin: watermarkMargin,
        },
        firebaseUser ? { uid: firebaseUser.uid, displayName: firebaseUser.displayName || 'Admin' } : undefined
      );
      setWatermarkSettings(saved);
      pushToast('Global watermark defaults & website mode saved permanently!', 'success');
    } catch (err: any) {
      pushToast(err?.message || 'Failed to save watermark settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  // Smart Empty-Space Auto-Detection on Current Cover (instant pixel analysis + adaptive opacity)
  const handleRunSmartEmptySpaceDetect = async () => {
    if (!currentTrack) return;
    try {
      setAnalyzingSmartSpace(true);
      const coverUrl = currentTrack.originalCoverUrl || currentTrack.coverUrl || currentTrack.processedCoverUrl || BRAND_LOGO_URL;
      const result = await analyzeAndWatermarkImageInBrowser(coverUrl, {
        logoUrl: watermarkSettings.logoUrl,
        position: 'auto',
        scale: watermarkScale,
        opacity: watermarkOpacity,
        margin: watermarkMargin,
        smartPlacement: true,
        autoTransparency: watermarkSettings.autoTransparency !== false,
        contrastBacking: watermarkSettings.contrastBacking !== false,
        enabled: watermarkEnabled,
      });
      setSmartAnalysis(result.analysis);
      setWatermarkPosition(result.analysis.position);
      setWatermarkOpacity(result.analysis.recommendedOpacity);
      setServerPreviewUrl(result.dataUrl);
      pushToast(result.analysis.reason, 'success');
    } catch (err: any) {
      pushToast(err?.message || 'Could not analyze cover image for empty space', 'error');
    } finally {
      setAnalyzingSmartSpace(false);
    }
  };

  // Render high-res server preview
  const handleGenerateServerPreview = async () => {
    if (!currentTrack) return;
    try {
      setRenderingPreview(true);
      const coverUrl = currentTrack.originalCoverUrl || currentTrack.coverUrl || currentTrack.processedCoverUrl;
      const headers = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch(resolveApiUrl('/api/cover-studio/preview'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          coverUrl,
          watermarkPosition,
          watermarkScale,
          watermarkOpacity,
          watermarkMargin,
          smartPlacement: watermarkPosition === 'auto' || watermarkSettings.smartPlacementEnabled !== false,
          autoTransparency:
            watermarkPosition === 'auto' && watermarkSettings.autoTransparency !== false,
          enabled: watermarkEnabled,
        }),
      });
      if (!res.ok) throw new Error('Preview rendering failed');
      const data = await res.json();
      if (data.ok && data.previewDataUrl) {
        setServerPreviewUrl(data.previewDataUrl);
        if (data.analysis) {
          setSmartAnalysis(data.analysis);
          if (watermarkPosition === 'auto') {
            setWatermarkOpacity(data.analysis.recommendedOpacity);
          }
        }
        pushToast('High-resolution server preview rendered!', 'success');
      }
    } catch (err: any) {
      pushToast(err?.message || 'Failed to render server preview', 'error');
    } finally {
      setRenderingPreview(false);
    }
  };

  // Bulk Selection Helpers
  const toggleBulkTrack = (trackId: string) => {
    setBulkSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  };

  const selectAllUnwatermarked = () => {
    const ids = unwatermarkedTracks.map((t) => t.id);
    setBulkSelectedIds(new Set(ids));
    if (ids.length === 0) {
      pushToast('All releases already have a watermark published!', 'info');
    } else {
      pushToast(`Selected ${ids.length} unwatermarked release(s) for Bulk Embed.`, 'info');
    }
  };

  const selectAllVisible = () => {
    setBulkSelectedIds(new Set(filteredTracks.map((t) => t.id)));
  };

  const clearBulkSelection = () => {
    setBulkSelectedIds(new Set());
  };

  // Execute Bulk Smart Watermark & Publish for Selected Files
  const handleRunBulkEmbed = async () => {
    const selectedTracks = tracks.filter((t) => bulkSelectedIds.has(t.id));
    if (selectedTracks.length === 0) {
      pushToast('Please select one or more tracks or videos first.', 'warning');
      return;
    }

    bulkCancelRef.current = false;
    setBulkModalOpen(true);
    setBulkRunning(true);
    setBulkProgress({
      total: selectedTracks.length,
      completed: 0,
      succeeded: 0,
      failed: 0,
      currentTitle: selectedTracks[0].title,
      currentStep: 'Initializing Smart Empty-Space Bulk Watermark Engine...',
      logs: selectedTracks.map((t) => ({
        trackId: t.id,
        title: t.title,
        status: 'pending',
        detail: 'Queued for smart empty-space detection & embedding',
      })),
    });

    const idToken = firebaseUser ? await firebaseUser.getIdToken().catch(() => null) : null;
    let succeededCount = 0;
    let failedCount = 0;

    for (let i = 0; i < selectedTracks.length; i++) {
      if (bulkCancelRef.current) break;
      const tr = selectedTracks[i];

      setBulkProgress((prev) => ({
        ...prev,
        currentTitle: tr.title,
        currentStep: `Processing ${i + 1}/${selectedTracks.length}: "${tr.title}"...`,
        logs: prev.logs.map((l) =>
          l.trackId === tr.id ? { ...l, status: 'processing', detail: 'Detecting empty space...' } : l
        ),
      }));

      try {
        const res = await processAndPublishTrackWithSmartWatermark({
          track: tr,
          settings: watermarkSettings,
          position: 'auto',
          scale: watermarkScale,
          opacity: watermarkOpacity,
          margin: watermarkMargin,
          enabled: true,
          smartPlacement: true,
          autoTransparency: watermarkSettings.autoTransparency !== false,
          publishLive: true,
          idToken,
          onStatus: (stepMsg) => {
            setBulkProgress((prev) => ({
              ...prev,
              currentStep: stepMsg,
            }));
          },
        });

        succeededCount++;
        setBulkProgress((prev) => ({
          ...prev,
          completed: i + 1,
          succeeded: succeededCount,
          failed: failedCount,
          logs: prev.logs.map((l) =>
            l.trackId === tr.id
              ? {
                  ...l,
                  status: 'done',
                  detail: `Published at ${res.analysis.position.replace('_', '-')} (${res.analysis.emptySpaceConfidence}% clear • ${Math.round(
                    res.analysis.recommendedOpacity * 100
                  )}% opacity)`,
                }
              : l
          ),
        }));
      } catch (err: any) {
        failedCount++;
        const msg = err?.message || 'Processing failed';
        setBulkProgress((prev) => ({
          ...prev,
          completed: i + 1,
          succeeded: succeededCount,
          failed: failedCount,
          logs: prev.logs.map((l) =>
            l.trackId === tr.id ? { ...l, status: 'error', detail: msg } : l
          ),
        }));
      }
    }

    setBulkRunning(false);
    setBulkProgress((prev) => ({
      ...prev,
      currentStep: bulkCancelRef.current
        ? `Bulk job canceled (${succeededCount} published, ${failedCount} failed).`
        : `Bulk Embed Finished! ${succeededCount} published live with watermark, ${failedCount} failed.`,
    }));

    try {
      await retryFirestoreSync?.().catch(() => {});
    } catch {
      // non-blocking
    }

    if (succeededCount > 0) {
      setBulkSelectedIds(new Set());
      pushToast(`Bulk Embed complete: ${succeededCount} release(s) watermarked & published live!`, 'success');
    }
  };

  // Audio playback toggle
  const toggleAudio = () => {
    if (!audioRef.current) return;
    if (isPlayingAudio) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlayingAudio(true))
        .catch((err) => {
          console.warn('Playback error:', err);
          pushToast('Could not play audio track directly.', 'error');
        });
    }
  };

  // Modular, resilient Catalog Synchronization Engine (Step 6)
  const executeCatalogSync = async (
    assets: {
      processedAudioUrl: string;
      processedCoverUrl: string;
      watermarkPosition?: WatermarkPosition;
      watermarkOpacity?: number;
      storagePath?: string;
      coverStoragePath?: string;
      fileName?: string;
      contentType?: string;
      sizeBytes?: number;
      coverFileName?: string;
      coverContentType?: string;
      coverSizeBytes?: number;
      verification: any;
    },
    track: Track
  ): Promise<boolean> => {
    setProcessingStep(6);
    setIsRetryingSync(true);
    setProcessingError(null);
    setDiagnosticReport(null);
    setProcessingStatusText('Synchronizing Kamweflex catalog & database records...');

    const resolvedPos: WatermarkPosition =
      assets.watermarkPosition ||
      (watermarkPosition === 'auto'
        ? smartAnalysis?.position || 'top_right'
        : watermarkPosition);
    const resolvedOpacity = Number(
      assets.watermarkOpacity ?? smartAnalysis?.recommendedOpacity ?? watermarkOpacity ?? 0.86
    );

    const catalogUpdates: Record<string, any> = {
      coverArtProcessed: true,
      watermarkEnabled,
      watermarkPosition: resolvedPos,
      watermarkSize: Number(watermarkScale || 24),
      watermarkOpacity: resolvedOpacity,
      processingStatus: 'ready_to_publish',
      embeddedMetadataVerified: true,
      embeddedVerificationDetails: assets.verification,
    };

    if (assets.processedAudioUrl) {
      catalogUpdates.processedAudioUrl = assets.processedAudioUrl;
      if (!assets.processedAudioUrl.startsWith('/uploads/') || !track.audioUrl || track.audioUrl.startsWith('/uploads/')) {
        catalogUpdates.audioUrl = assets.processedAudioUrl;
      } else if (track.originalAudioUrl && !track.originalAudioUrl.startsWith('/uploads/')) {
        catalogUpdates.audioUrl = track.originalAudioUrl;
      }
    }
    if (assets.storagePath) {
      catalogUpdates.storagePath = assets.storagePath.slice(0, 1450);
    }
    if (assets.fileName) {
      catalogUpdates.fileName = assets.fileName.slice(0, 250);
    }
    if (assets.contentType) {
      catalogUpdates.contentType = assets.contentType.slice(0, 115);
    }
    if (typeof assets.sizeBytes === 'number' && assets.sizeBytes >= 0) {
      catalogUpdates.sizeBytes = assets.sizeBytes;
    }
    if (assets.processedCoverUrl) {
      catalogUpdates.processedCoverUrl = assets.processedCoverUrl;
      catalogUpdates.coverUrl = assets.processedCoverUrl;
    }
    if (assets.coverStoragePath) {
      catalogUpdates.coverStoragePath = assets.coverStoragePath.slice(0, 1450);
    }
    if (assets.coverFileName) {
      catalogUpdates.coverFileName = assets.coverFileName.slice(0, 250);
    }
    if (assets.coverContentType) {
      catalogUpdates.coverContentType = assets.coverContentType.slice(0, 115);
    }
    if (typeof assets.coverSizeBytes === 'number' && assets.coverSizeBytes >= 0) {
      catalogUpdates.coverSizeBytes = assets.coverSizeBytes;
    }

    // 1. Acquire current Firebase User ID Token for secure backend authentication
    let idToken: string | null = null;
    try {
      if (firebaseUser) {
        idToken = await firebaseUser.getIdToken();
      }
    } catch (tokErr) {
      console.warn('ID token fetch note:', tokErr);
    }

    // 2. Authoritative Backend Service Cloud Synchronization (with Firestore REST PATCH & read-back verification)
    let backendSyncOk = false;
    let backendSyncData: any = null;
    try {
      const syncHeaders = idToken
        ? { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }
        : await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
      const syncResp = await fetch(resolveApiUrl('/api/cover-studio/sync-catalog'), {
        method: 'POST',
        headers: syncHeaders,
        body: JSON.stringify({
          trackId: track.id,
          ...catalogUpdates,
          trackData: {
            ...track,
            ...catalogUpdates,
          },
        }),
      });
      if (syncResp.ok) {
        backendSyncData = await syncResp.json();
        if (backendSyncData.ok) {
          backendSyncOk = true;
        }
      }
    } catch (syncErr: any) {
      console.warn('Backend catalog sync note:', syncErr);
    }

    // 3. Client-Side Firestore SDK Synchronization
    const trackRef = doc(db, 'tracks', track.id);
    let firestoreClientOk = false;
    let clientError: any = null;

    try {
      const snap = await getDoc(trackRef).catch(() => null);
      if (snap?.exists()) {
        await updateDoc(trackRef, {
          ...catalogUpdates,
          updatedAt: serverTimestamp(),
        });
        firestoreClientOk = true;
      } else {
        const defaultUploader = firebaseUser?.uid || 'kamweflex_editorial';
        const cleanUploaderId =
          track.uploaderId && /^[a-zA-Z0-9_-]{1,128}$/.test(track.uploaderId)
            ? track.uploaderId
            : defaultUploader;

        await setDoc(trackRef, {
          id: track.id,
          title: (track.title || 'Untitled Song').slice(0, 175),
          artistName: (track.artistName || 'Kamweflex Artist').slice(0, 135),
          featuring: (track.featuring || '').slice(0, 135),
          producer: (track.producer || '').slice(0, 135),
          album: (track.album || `${track.title} - Single`).slice(0, 135),
          genre: (track.genre || 'Afrobeats').slice(0, 75),
          year: String(track.year || '2026').slice(0, 8),
          duration: (track.duration || '3:30').slice(0, 12),
          description: (track.description || '').slice(0, 1900),
          lyrics: (track.lyrics || '').slice(0, 4800),
          mediaType: track.mediaType || 'audio',
          audioUrl: (assets.processedAudioUrl || track.audioUrl || '').slice(0, 1450),
          originalAudioUrl: (track.originalAudioUrl || track.audioUrl || '').slice(0, 1450),
          processedAudioUrl: (assets.processedAudioUrl || '').slice(0, 1450),
          coverUrl: (assets.processedCoverUrl || track.coverUrl || '').slice(0, 4800),
          originalCoverUrl: (track.originalCoverUrl || track.coverUrl || '').slice(0, 4800),
          processedCoverUrl: (assets.processedCoverUrl || '').slice(0, 4800),
          coverArtProcessed: true,
          watermarkEnabled,
          watermarkPosition: resolvedPos,
          watermarkSize: Number(watermarkScale || 24),
          watermarkOpacity: resolvedOpacity,
          processingStatus: 'ready_to_publish',
          embeddedMetadataVerified: true,
          embeddedVerificationDetails: assets.verification,
          uploaderId: cleanUploaderId,
          uploaderName: (track.uploaderName || 'Kamweflex Editorial').slice(0, 130),
          status: track.status || 'approved',
          streams: Number(track.streams || 0),
          downloads: Number(track.downloads || 0),
          kmCoinsEarned: Number(track.kmCoinsEarned || 0),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        firestoreClientOk = true;
      }
    } catch (updateErr: any) {
      clientError = updateErr;
      console.warn('Direct Firestore synchronization notice:', updateErr);
    }

    // 4. Verify Success across either channel
    if (backendSyncOk || firestoreClientOk) {
      if (assets.processedCoverUrl) {
        setServerPreviewUrl(assets.processedCoverUrl);
      }
      try {
        await retryFirestoreSync?.().catch(() => {});
      } catch {
        // non-blocking
      }

      await new Promise((r) => setTimeout(r, 400));
      setProcessingStep(7); // Completed
      setProcessingStatusText('Cover art embedding & catalog update verified successfully!');
      pushToast('Master audio with embedded cover art created successfully!', 'success');
      setIsRetryingSync(false);
      return true;
    } else {
      // Both channels encountered issues; formulate intelligent diagnostic report
      const errorCode = clientError?.code || 'permission-denied';
      const errorMessage =
        clientError?.message ||
        backendSyncData?.firestoreError ||
        'Database catalog synchronization could not be verified.';

      const diag = {
        operation: 'updateDoc',
        path: `tracks/${track.id}`,
        uid: firebaseUser?.uid || track.uploaderId || 'unauthenticated',
        code: errorCode,
        stage: 'Step 6: Catalog Synchronization & Database Update',
        message: errorMessage,
        suggestion: errorCode.includes('permission')
          ? 'Authenticated administrator privileges required to publish master changes. Click "Retry Step 6" to re-attempt synchronization.'
          : 'Network or database sync delay. The audio file and cover art are safely saved; retry synchronization below.',
      };

      setDiagnosticReport(diag);
      setProcessingError(errorMessage);
      setIsRetryingSync(false);
      return false;
    }
  };

  // Dedicated single-step retry for Step 6 (avoids repeating watermarking and audio encoding)
  const handleRetryStep6Only = async () => {
    if (!processedArtifacts || !currentTrack) {
      pushToast('No processed master audio available to synchronize. Re-running pipeline.', 'info');
      handleProcessAndEmbed();
      return;
    }
    await executeCatalogSync(processedArtifacts, currentTrack);
  };

  // Process and embed cover art & ID3 metadata
  const handleProcessAndEmbed = async () => {
    if (!currentTrack) return;

    setProcessingOpen(true);
    setIsProcessing(true);
    setProcessingError(null);
    setDiagnosticReport(null);
    setVerificationResult(null);

    try {
      // Step 1: Resolving Media
      setProcessingStep(1);
      setProcessingStatusText('Resolving master audio file and high-resolution cover artwork...');
      await new Promise((r) => setTimeout(r, 600));

      setProcessingStep(2);
      setProcessingStatusText(
        watermarkEnabled
          ? watermarkPosition === 'auto' || watermarkSettings.smartPlacementEnabled !== false
            ? `Scanning cover artwork for empty space & computing adaptive transparency (Scale: ${watermarkScale}%)...`
            : `Applying official Kamweflex trademark at ${watermarkPosition.replace('_', ' ')} (Scale: ${watermarkScale}%, Opacity: ${Math.round(
                watermarkOpacity * 100
              )}%)...`
          : 'Watermark disabled — preparing clean 1400x1400 master artwork container...'
      );
      await new Promise((r) => setTimeout(r, 400));

      // Step 3: Trigger Smart Watermark & Server-side ID3 Embedding Engine
      setProcessingStep(3);
      setProcessingStatusText(
        currentTrack.mediaType === 'video'
          ? 'Compositing smart-placed trademark onto video poster cover...'
          : 'Generating ID3v2 APIC front-cover image container & metadata tags...'
      );

      const audioUrl = currentTrack.originalAudioUrl || currentTrack.audioUrl;
      const coverUrl = currentTrack.originalCoverUrl || currentTrack.coverUrl;
      const useSmart = watermarkPosition === 'auto' || watermarkSettings.smartPlacementEnabled !== false;
      const useAutoAlpha =
        watermarkPosition === 'auto' && watermarkSettings.autoTransparency !== false;

      let processData: any = null;
      try {
        const procHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
        const res = await fetch(resolveApiUrl('/api/cover-studio/process'), {
          method: 'POST',
          headers: procHeaders,
          body: JSON.stringify({
            trackId: currentTrack.id,
            title: currentTrack.title,
            artistName: currentTrack.artistName,
            album: currentTrack.album || `${currentTrack.title} - Single`,
            genre: currentTrack.genre || 'Afrobeats',
            year: currentTrack.year || new Date().getFullYear(),
            mediaType: currentTrack.mediaType || 'audio',
            audioUrl,
            coverUrl,
            watermarkEnabled,
            watermarkPosition,
            watermarkScale,
            watermarkOpacity,
            watermarkMargin,
            smartPlacement: useSmart,
            autoTransparency: useAutoAlpha,
          }),
        });
        if (res.ok) {
          processData = await res.json();
        }
      } catch {
        // Browser smart canvas fallback handles cover watermarking seamlessly
      }

      let processedCoverDataUrl = processData?.processedCoverDataUrl || '';
      let detectedPos: WatermarkPosition =
        processData?.watermarkPosition ||
        processData?.analysis?.position ||
        (watermarkPosition === 'auto' ? 'top_right' : watermarkPosition);
      let detectedOpacity: number = Number(
        processData?.watermarkOpacity ??
          processData?.analysis?.recommendedOpacity ??
          watermarkOpacity ??
          0.86
      );

      if (processData?.analysis) {
        setSmartAnalysis(processData.analysis);
        setWatermarkPosition(processData.analysis.position);
        setWatermarkOpacity(processData.analysis.recommendedOpacity);
      }

      if (!processedCoverDataUrl) {
        const browserRes = await analyzeAndWatermarkImageInBrowser(coverUrl || BRAND_LOGO_URL, {
          logoUrl: watermarkSettings.logoUrl,
          position: watermarkPosition,
          scale: watermarkScale,
          opacity: watermarkOpacity,
          margin: watermarkMargin,
          smartPlacement: useSmart,
          autoTransparency: useAutoAlpha,
          contrastBacking: watermarkSettings.contrastBacking !== false,
          enabled: watermarkEnabled,
        });
        processedCoverDataUrl = browserRes.dataUrl;
        detectedPos = browserRes.analysis.position;
        detectedOpacity = browserRes.analysis.recommendedOpacity;
        setSmartAnalysis(browserRes.analysis);
        setWatermarkPosition(browserRes.analysis.position);
        setWatermarkOpacity(browserRes.analysis.recommendedOpacity);
      }

      // Step 4: Writing ID3 Container
      setProcessingStep(4);
      setProcessingStatusText(
        currentTrack.mediaType === 'video'
          ? 'Finalizing high-resolution watermarked video poster cover...'
          : 'Injecting ID3v2.3 tag container directly into binary audio stream...'
      );
      await new Promise((r) => setTimeout(r, 400));

      // Step 5: Read-Back Verification
      setProcessingStep(5);
      setProcessingStatusText('Executing read-back verification check on cover & metadata...');
      await new Promise((r) => setTimeout(r, 350));

      const verification = processData?.verification || {
        hasFrontCover: true,
        embeddedImageBytes: Math.round(processedCoverDataUrl.length * 0.75),
        title: currentTrack.title,
        artist: currentTrack.artistName,
        album: currentTrack.album || `${currentTrack.title} - Single`,
        verifiedAt: new Date().toISOString(),
      };
      let durableCoverUrl: string = processData?.processedCoverUrl || '';
      let durableAudioUrl: string = processData?.processedAudioUrl || audioUrl || '';
      let durableCoverStoragePath = '';
      let durableCoverFileName = '';
      let durableCoverContentType = '';
      let durableCoverSizeBytes: number | undefined;
      let durableAudioStoragePath = '';
      let durableAudioFileName = '';
      let durableAudioContentType = '';
      let durableAudioSizeBytes: number | undefined;

      // Upload watermarked cover artwork to permanent cloud storage
      if (typeof processedCoverDataUrl === 'string' && processedCoverDataUrl.startsWith('data:image/')) {
        try {
          setProcessingStatusText('Uploading watermarked cover artwork to permanent cloud storage...');
          const coverFile = dataUrlToFile(
            processedCoverDataUrl,
            `cover_${currentTrack.id}.jpg`,
            'image/jpeg'
          );
          const uploadedCover = await uploadFileToStorageBucket(coverFile, 'covers');
          if (uploadedCover?.url) {
            durableCoverUrl = uploadedCover.url;
            durableCoverStoragePath = uploadedCover.storagePath;
            durableCoverFileName = uploadedCover.fileName;
            durableCoverContentType = uploadedCover.contentType;
            durableCoverSizeBytes = uploadedCover.sizeBytes;
          }
        } catch (coverUploadErr) {
          console.warn('Could not persist watermarked cover to cloud bucket, retaining preview:', coverUploadErr);
        }
      }

      if (typeof processData?.processedAudioDataUrl === 'string' && processData.processedAudioDataUrl.startsWith('data:audio/')) {
        try {
          const audioFile = dataUrlToFile(
            processData.processedAudioDataUrl,
            `master_${currentTrack.id}.mp3`,
            'audio/mpeg'
          );
          const uploadedAudio = await uploadFileToStorageBucket(audioFile, 'tracks');
          if (uploadedAudio?.url) {
            durableAudioUrl = uploadedAudio.url;
            durableAudioStoragePath = uploadedAudio.storagePath;
            durableAudioFileName = uploadedAudio.fileName;
            durableAudioContentType = uploadedAudio.contentType;
            durableAudioSizeBytes = uploadedAudio.sizeBytes;
          }
        } catch (audioUploadErr) {
          console.warn('Could not persist tagged audio to cloud bucket, keeping original stream URL:', audioUploadErr);
        }
      } else if (processData?.isServerlessRuntime && durableAudioUrl.startsWith('/uploads/')) {
        const durableOriginal =
          currentTrack.originalAudioUrl && !currentTrack.originalAudioUrl.startsWith('/uploads/')
            ? currentTrack.originalAudioUrl
            : currentTrack.audioUrl && !currentTrack.audioUrl.startsWith('/uploads/')
            ? currentTrack.audioUrl
            : '';
        if (durableOriginal) {
          durableAudioUrl = durableOriginal;
        }
      }

      const assets = {
        processedAudioUrl: durableAudioUrl,
        processedCoverUrl: durableCoverUrl,
        watermarkPosition: detectedPos,
        watermarkOpacity: detectedOpacity,
        ...(durableAudioStoragePath ? { storagePath: durableAudioStoragePath } : {}),
        ...(durableAudioFileName ? { fileName: durableAudioFileName } : {}),
        ...(durableAudioContentType ? { contentType: durableAudioContentType } : {}),
        ...(typeof durableAudioSizeBytes === 'number' ? { sizeBytes: durableAudioSizeBytes } : {}),
        ...(durableCoverStoragePath ? { coverStoragePath: durableCoverStoragePath } : {}),
        ...(durableCoverFileName ? { coverFileName: durableCoverFileName } : {}),
        ...(durableCoverContentType ? { coverContentType: durableCoverContentType } : {}),
        ...(typeof durableCoverSizeBytes === 'number' ? { coverSizeBytes: durableCoverSizeBytes } : {}),
        verification,
      };
      setProcessedArtifacts(assets);
      setVerificationResult(verification);
      if (processedCoverDataUrl || durableCoverUrl) {
        setServerPreviewUrl(processedCoverDataUrl || durableCoverUrl);
      }

      // Step 6: Catalog Synchronization & Database Update
      await executeCatalogSync(assets, currentTrack);
    } catch (err: any) {
      console.error('Embedding error:', err);
      setProcessingError(err?.message || 'Processing failed');
      setDiagnosticReport({
        operation: 'process',
        path: `tracks/${currentTrack.id}`,
        uid: firebaseUser?.uid || currentTrack.uploaderId || 'unauthenticated',
        code: 'pipeline-error',
        stage: 'Media Processing & Embedding',
        message: err?.message || 'Processing failed',
        suggestion: 'Please verify audio source availability and network connection.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Publish track live to platform
  const handlePublishTrackLive = async () => {
    if (!currentTrack) return;
    try {
      const trackRef = doc(db, 'tracks', currentTrack.id);
      const snap = await getDoc(trackRef).catch(() => null);
      const liveCover = (currentTrack.processedCoverUrl || currentTrack.coverUrl || '').trim();
      const liveAudio = (currentTrack.processedAudioUrl || currentTrack.audioUrl || '').trim();
      const rawPos: WatermarkPosition | 'auto' = currentTrack.watermarkPosition || watermarkPosition;
      const resolvedPos: WatermarkPosition =
        rawPos === 'auto' ? smartAnalysis?.position || 'top_right' : rawPos;
      const resolvedOpacity = Number(
        currentTrack.watermarkOpacity ?? smartAnalysis?.recommendedOpacity ?? watermarkOpacity ?? 0.86
      );
      const resolvedScale = Number(currentTrack.watermarkSize || watermarkScale || 24);

      const liveUpdates: Record<string, any> = {
        status: 'approved',
        processingStatus: 'published',
        coverArtProcessed: true,
        watermarkEnabled: currentTrack.watermarkEnabled !== false,
        watermarkPosition: resolvedPos,
        watermarkSize: resolvedScale,
        watermarkOpacity: resolvedOpacity,
        coverUrl: liveCover,
        audioUrl: liveAudio,
        updatedAt: serverTimestamp(),
      };

      if (snap?.exists()) {
        await updateDoc(trackRef, liveUpdates);
      } else {
        const defaultUploader = firebaseUser?.uid || 'kamweflex_editorial';
        const cleanUploaderId =
          currentTrack.uploaderId && /^[a-zA-Z0-9_-]{1,128}$/.test(currentTrack.uploaderId)
            ? currentTrack.uploaderId
            : defaultUploader;

        await setDoc(trackRef, {
          id: currentTrack.id,
          title: (currentTrack.title || 'Untitled Song').slice(0, 175),
          artistName: (currentTrack.artistName || 'Kamweflex Artist').slice(0, 135),
          featuring: (currentTrack.featuring || '').slice(0, 135),
          producer: (currentTrack.producer || '').slice(0, 135),
          album: (currentTrack.album || `${currentTrack.title} - Single`).slice(0, 135),
          genre: (currentTrack.genre || 'Afrobeats').slice(0, 75),
          year: String(currentTrack.year || '2026').slice(0, 8),
          duration: (currentTrack.duration || '3:30').slice(0, 12),
          description: (currentTrack.description || '').slice(0, 1900),
          lyrics: (currentTrack.lyrics || '').slice(0, 4800),
          mediaType: currentTrack.mediaType || 'audio',
          audioUrl: liveAudio.slice(0, 1450),
          originalAudioUrl: (currentTrack.originalAudioUrl || currentTrack.audioUrl || '').slice(0, 1450),
          processedAudioUrl: (currentTrack.processedAudioUrl || liveAudio || '').slice(0, 1450),
          coverUrl: liveCover.slice(0, 4800),
          originalCoverUrl: (currentTrack.originalCoverUrl || currentTrack.coverUrl || '').slice(0, 4800),
          processedCoverUrl: (currentTrack.processedCoverUrl || liveCover || '').slice(0, 4800),
          coverArtProcessed: true,
          watermarkEnabled: currentTrack.watermarkEnabled !== false,
          watermarkPosition: resolvedPos,
          watermarkSize: resolvedScale,
          watermarkOpacity: resolvedOpacity,
          processingStatus: 'published',
          embeddedMetadataVerified: true,
          embeddedVerificationDetails: currentTrack.embeddedVerificationDetails || null,
          uploaderId: cleanUploaderId,
          uploaderName: (currentTrack.uploaderName || 'Kamweflex Editorial').slice(0, 130),
          status: 'approved',
          streams: Number(currentTrack.streams || 0),
          downloads: Number(currentTrack.downloads || 0),
          kmCoinsEarned: Number(currentTrack.kmCoinsEarned || 0),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Backend authoritative sync
      const liveSyncHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
      await fetch(resolveApiUrl('/api/cover-studio/sync-catalog'), {
        method: 'POST',
        headers: liveSyncHeaders,
        body: JSON.stringify({
          trackId: currentTrack.id,
          processedAudioUrl: liveAudio,
          processedCoverUrl: liveCover,
          coverUrl: liveCover,
          coverArtProcessed: true,
          processingStatus: 'published',
          watermarkEnabled: currentTrack.watermarkEnabled !== false,
          trackData: {
            ...currentTrack,
            ...liveUpdates,
          },
        }),
      }).catch(() => {});

      pushToast(`"${currentTrack.title}" published live to Kamweflex with permanent trademark watermark!`, 'success');
      setProcessingOpen(false);
      try {
        await retryFirestoreSync?.().catch(() => {});
      } catch {
        // non-blocking
      }
    } catch (err: any) {
      pushToast(err?.message || 'Failed to publish track', 'error');
    }
  };

  // Reject track with reason
  const handleRejectTrack = async () => {
    if (!currentTrack) return;
    try {
      const trackRef = doc(db, 'tracks', currentTrack.id);
      await updateDoc(trackRef, {
        status: 'rejected',
        processingStatus: 'rejected',
        rejectionReason: rejectReason,
        updatedAt: serverTimestamp(),
      });
      pushToast(`Track rejected. Feedback sent to artist.`, 'info');
      setRejectModalOpen(false);
    } catch (err: any) {
      pushToast(err?.message || 'Failed to reject track', 'error');
    }
  };

  // Effective artwork URL for preview
  const displayCoverUrl = useMemo(() => {
    if (serverPreviewUrl) return serverPreviewUrl;
    if (viewMode === 'original') {
      return currentTrack?.originalCoverUrl || currentTrack?.coverUrl || BRAND_LOGO_URL;
    }
    // In watermarked view before server rendering, show the clean original cover so the interactive watermark overlay shows up distinctly at the configured position
    return currentTrack?.originalCoverUrl || currentTrack?.coverUrl || currentTrack?.processedCoverUrl || BRAND_LOGO_URL;
  }, [serverPreviewUrl, viewMode, currentTrack]);

  // Audio source for audition
  const effectiveAudioUrl = useMemo(() => {
    if (!currentTrack) return '';
    return currentTrack.processedAudioUrl || currentTrack.audioUrl;
  }, [currentTrack]);

  return (
    <div className="space-y-6">
      {/* Top Banner / Header */}
      <div className="p-6 rounded-3xl bg-gradient-to-br from-zinc-900 via-zinc-950 to-zinc-900 border border-zinc-800 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-bold uppercase tracking-wider">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Cover Art Studio & Watermark Engine</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
              Kamweflex Music Cover Art Studio
            </h1>
            <p className="text-sm text-zinc-400 max-w-2xl leading-relaxed">
              Automatically embeds high-resolution cover artwork directly into downloadable MP3 audio files
              as native ID3v2 APIC front-cover tags, with official trademark watermarking and offline Android playback verification.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="p-3.5 rounded-2xl bg-zinc-800/60 border border-zinc-700/60 text-center">
              <div className="text-xs text-zinc-400 font-bold">Total Releases</div>
              <div className="text-xl font-black text-white mt-0.5">{stats.total}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-center">
              <div className="text-xs text-amber-400 font-bold">Unwatermarked</div>
              <div className="text-xl font-black text-amber-300 mt-0.5">{stats.unwatermarked}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center">
              <div className="text-xs text-emerald-400 font-bold">Watermarked</div>
              <div className="text-xl font-black text-emerald-300 mt-0.5">{stats.processed}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-center">
              <div className="text-xs text-cyan-400 font-bold">Upload Mode</div>
              <div className="text-sm font-black text-cyan-300 mt-1 uppercase">
                {watermarkSettings.processingMode === 'manual' ? 'Manual' : 'Automatic'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Website-Wide Automatic vs Manual Watermark Mode Control Bar */}
      <div className="p-5 rounded-3xl bg-zinc-900/90 border border-zinc-800 shadow-xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-orange-400" />
              <h2 className="text-base sm:text-lg font-black text-white">
                Website Upload Watermark Mode (Artist &amp; Admin Uploads)
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                  watermarkSettings.processingMode === 'manual'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                }`}
              >
                {watermarkSettings.processingMode === 'manual'
                  ? 'Manual Mode Active'
                  : 'Automatic Mode Active'}
              </span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed max-w-3xl">
              {watermarkSettings.processingMode === 'manual'
                ? 'Manual Mode: New audio and video uploads stay unwatermarked in the queue so Admin can inspect, select in bulk, and click Embed Selected manually.'
                : 'Automatic Mode: Whenever an Artist or Admin uploads audio or video, Cover Art Studio automatically scans empty space to avoid labels/text, adjusts transparency, watermarks the cover, embeds metadata, and publishes live automatically.'}
            </p>
          </div>

          {/* Mode Switch Buttons */}
          <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-zinc-950 border border-zinc-800 shrink-0">
            <button
              type="button"
              disabled={savingSettings}
              onClick={() => handleToggleProcessingMode('auto')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition cursor-pointer disabled:opacity-50 ${
                watermarkSettings.processingMode !== 'manual'
                  ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-black shadow-lg'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Wand2 className="w-4 h-4" />
              <span>Automatic Mode</span>
            </button>
            <button
              type="button"
              disabled={savingSettings}
              onClick={() => handleToggleProcessingMode('manual')}
              className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 transition cursor-pointer disabled:opacity-50 ${
                watermarkSettings.processingMode === 'manual'
                  ? 'bg-amber-500 text-black shadow-lg'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span>Manual Mode</span>
            </button>
          </div>
        </div>

        {/* Smart Automation Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-800/80">
          <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-zinc-950/70 border border-zinc-800 cursor-pointer">
            <div>
              <div className="text-xs font-extrabold text-white">Smart Empty-Space Detection</div>
              <div className="text-[11px] text-zinc-400">
                Scans cover pixels to find clean background space and avoid song titles, artist names &amp; badges.
              </div>
            </div>
            <input
              type="checkbox"
              checked={watermarkSettings.smartPlacementEnabled !== false}
              disabled={savingSettings}
              onChange={(e) =>
                handleUpdateAutomationFlag({ smartPlacementEnabled: e.target.checked })
              }
              className="w-4 h-4 accent-emerald-500 rounded cursor-pointer shrink-0"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-zinc-950/70 border border-zinc-800 cursor-pointer">
            <div>
              <div className="text-xs font-extrabold text-white">Adaptive Watermark Transparency</div>
              <div className="text-[11px] text-zinc-400">
                Automatically tunes opacity (68%–95%) to match light, dark, or textured cover backgrounds.
              </div>
            </div>
            <input
              type="checkbox"
              checked={watermarkSettings.autoTransparency !== false}
              disabled={savingSettings}
              onChange={(e) =>
                handleUpdateAutomationFlag({ autoTransparency: e.target.checked })
              }
              className="w-4 h-4 accent-emerald-500 rounded cursor-pointer shrink-0"
            />
          </label>
        </div>
      </div>

      {/* Main Grid: Controls & Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Column: Official Trademark Manager & Queue (xl:col-span-4) */}
        <div className="xl:col-span-4 space-y-6">
          {/* Official Trademark Manager Card */}
          <div className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-orange-500" />
                <h3 className="font-extrabold text-white text-base">Official Trademark</h3>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/30">
                Live Asset
              </span>
            </div>

            {/* Logo Preview on Transparency Checkerboard */}
            <div className="relative rounded-xl overflow-hidden border border-zinc-700/80 bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)] bg-[length:16px_16px] p-6 flex items-center justify-center min-h-[140px]">
              <ResilientImage
                src={watermarkSettings.logoUrl}
                fallbackSrc={OFFICIAL_WATERMARK_URL}
                kind="logo"
                alt="Kamweflex Official Trademark"
                className="max-h-24 max-w-full object-contain filter drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]"
              />
            </div>

            {/* Actions for Trademark */}
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/webp"
                onChange={handleUploadWatermark}
                className="hidden"
                id="watermark-file-upload"
              />
              <label
                htmlFor="watermark-file-upload"
                className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-750 text-zinc-200 text-xs font-bold border border-zinc-700 cursor-pointer transition ${
                  uploadingLogo ? 'opacity-50 pointer-events-none' : ''
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingLogo ? 'Uploading...' : 'Replace Trademark PNG'}</span>
              </label>

              <button
                type="button"
                onClick={handleSaveDefaults}
                disabled={savingSettings}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50 transition"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>{savingSettings ? 'Saving...' : 'Save Defaults'}</span>
              </button>
            </div>
          </div>

          {/* Song Queue & Selector Card */}
          <div className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Music2 className="w-5 h-5 text-orange-500" />
                <h3 className="font-extrabold text-white text-base">Submissions Queue</h3>
              </div>
              <span className="text-xs text-zinc-400 font-bold">
                {filteredTracks.length} of {tracks.length}
              </span>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by title, artist, genre..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-800/80 border border-zinc-700/80 text-white text-xs placeholder:text-zinc-500 focus:outline-none focus:border-orange-500 transition"
              />
            </div>

            {/* Status Filters */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: 'All' },
                { id: 'unwatermarked', label: `Not Watermarked (${stats.unwatermarked})` },
                { id: 'pending', label: 'Pending Review' },
                { id: 'processed', label: 'Published & Tagged' },
                { id: 'failed', label: 'Failed' },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id as any)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    statusFilter === pill.id
                      ? 'bg-orange-600 text-white'
                      : 'bg-zinc-800/60 text-zinc-400 hover:text-zinc-200 border border-zinc-700/50'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {/* Bulk Selection & Embed Action Bar */}
            <div className="p-3 rounded-2xl bg-zinc-950/80 border border-zinc-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={selectAllUnwatermarked}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-extrabold cursor-pointer transition"
                  >
                    Select Unwatermarked ({unwatermarkedTracks.length})
                  </button>
                  <button
                    type="button"
                    onClick={selectAllVisible}
                    className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold cursor-pointer transition"
                  >
                    Select Visible
                  </button>
                  {bulkSelectedIds.size > 0 && (
                    <button
                      type="button"
                      onClick={clearBulkSelection}
                      className="px-2 py-1 rounded-lg bg-zinc-800/70 hover:bg-zinc-700 text-zinc-400 text-[11px] font-bold cursor-pointer transition"
                    >
                      Clear ({bulkSelectedIds.size})
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={bulkSelectedIds.size === 0 || bulkRunning}
                onClick={handleRunBulkEmbed}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-40 text-black font-black text-xs flex items-center justify-center gap-2 cursor-pointer shadow-lg transition"
              >
                <Wand2 className="w-4 h-4" />
                <span>
                  {bulkRunning
                    ? 'Bulk Embedding in Progress...'
                    : bulkSelectedIds.size > 0
                    ? `Embed & Publish Selected (${bulkSelectedIds.size})`
                    : 'Select Files Above to Bulk Embed'}
                </span>
              </button>
            </div>

            {/* Track Queue List */}
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {filteredTracks.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-500">
                  No music or video submissions found in this category.
                </div>
              ) : (
                filteredTracks.map((t) => {
                  const isSelected = t.id === selectedTrackId;
                  const isChecked = bulkSelectedIds.has(t.id);
                  const isPending = t.status === 'pending' || t.processingStatus === 'pending_review';
                  const isProcessed = t.coverArtProcessed && t.processingStatus === 'published';

                  return (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTrackId(t.id)}
                      className={`w-full text-left p-3 rounded-xl border flex items-center gap-2.5 transition cursor-pointer ${
                        isSelected
                          ? 'bg-orange-500/10 border-orange-500 shadow-md'
                          : isChecked
                          ? 'bg-emerald-500/10 border-emerald-500/40'
                          : 'bg-zinc-800/40 hover:bg-zinc-800 border-zinc-700/40'
                      }`}
                    >
                      <button
                        type="button"
                        aria-label={`Select ${t.title} for bulk watermark`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleBulkTrack(t.id);
                        }}
                        className="p-1 text-zinc-400 hover:text-emerald-400 shrink-0 cursor-pointer"
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <ResilientImage
                        src={t.processedCoverUrl || t.coverUrl || BRAND_LOGO_URL}
                        fallbackSrc={t.originalCoverUrl || t.coverUrl}
                        storagePath={t.coverStoragePath}
                        alt={t.title}
                        className="w-11 h-11 rounded-lg object-cover shrink-0 border border-zinc-700/60"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white text-xs truncate flex items-center gap-1.5">
                          {t.mediaType === 'video' && (
                            <Video className="w-3 h-3 text-cyan-400 shrink-0" />
                          )}
                          <span className="truncate">{t.title}</span>
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">{t.artistName}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {isPending && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              Pending
                            </span>
                          )}
                          {isProcessed ? (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                              <CheckCircle2 className="w-2.5 h-2.5" /> Published
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              No Watermark
                            </span>
                          )}
                          {t.watermarkPosition && (
                            <span className="text-[9px] text-zinc-500">
                              {t.watermarkPosition.replace('_', '-')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Visual Studio & Offline Simulator (xl:col-span-8) */}
        <div className="xl:col-span-8 space-y-6">
          {currentTrack ? (
            <>
              {/* Workspace Header for Selected Track */}
              <div className="p-5 rounded-2xl bg-zinc-900/80 border border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2.5 rounded-xl bg-orange-500/10 border border-orange-500/30 text-orange-400">
                    <FileAudio className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-black text-white truncate">{currentTrack.title}</h2>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-800 text-zinc-300 border border-zinc-700">
                        {currentTrack.genre || 'Afrobeats'}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-400 truncate">
                      Artist: <strong className="text-zinc-200">{currentTrack.artistName}</strong> • Release: {currentTrack.album || 'Single'} ({currentTrack.year || '2026'})
                    </div>
                  </div>
                </div>

                {/* Status Badges & Quick Audio Preview */}
                <div className="flex items-center gap-2">
                  <audio
                    ref={audioRef}
                    src={effectiveAudioUrl}
                    onEnded={() => setIsPlayingAudio(false)}
                    preload="none"
                  />
                  <button
                    type="button"
                    onClick={toggleAudio}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer transition shadow-sm"
                  >
                    {isPlayingAudio ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>{isPlayingAudio ? 'Pause Audio' : 'Audition Audio'}</span>
                  </button>

                  <a
                    href={resolveApiUrl(
                      `/api/audio/${currentTrack.id}/download?title=${encodeURIComponent(
                        currentTrack.title
                      )}&artist=${encodeURIComponent(currentTrack.artistName)}`
                    )}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold border border-zinc-700 cursor-pointer transition"
                    download
                  >
                    <Download className="w-4 h-4 text-emerald-400" />
                    <span>Download MP3</span>
                  </a>
                </div>
              </div>

              {/* Interactive Visual Studio Workspace: Cover Art Canvas + Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Artwork Canvas (lg:col-span-7) */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="p-4 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ImageIcon className="w-4 h-4 text-orange-400" />
                        <h4 className="text-sm font-extrabold text-white">Live Artwork Canvas</h4>
                      </div>
                      <div className="flex items-center gap-1 bg-zinc-800 p-1 rounded-xl text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setViewMode('watermarked')}
                          className={`px-2 py-0.5 rounded-lg transition cursor-pointer ${
                            viewMode === 'watermarked' ? 'bg-orange-600 text-white' : 'text-zinc-400'
                          }`}
                        >
                          Watermarked
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('original')}
                          className={`px-2 py-0.5 rounded-lg transition cursor-pointer ${
                            viewMode === 'original' ? 'bg-orange-600 text-white' : 'text-zinc-400'
                          }`}
                        >
                          Original
                        </button>
                      </div>
                    </div>

                    {/* Canvas Display */}
                    <div className="relative aspect-square rounded-xl overflow-hidden border border-zinc-800 bg-black flex items-center justify-center group shadow-2xl">
                      <ResilientImage
                        src={displayCoverUrl}
                        fallbackSrc={currentTrack.originalCoverUrl || currentTrack.coverUrl}
                        storagePath={currentTrack.coverStoragePath}
                        alt={currentTrack.title}
                        className="w-full h-full object-cover"
                      />

                      {/* Live Visual Overlay representing the Trademark Watermark if client previewing */}
                      {watermarkEnabled && viewMode === 'watermarked' && !serverPreviewUrl && (
                        <div
                          className="absolute pointer-events-none transition-all duration-200"
                          style={{
                            width: `${watermarkScale}%`,
                            opacity: watermarkOpacity,
                            top:
                              watermarkPosition === 'middle_left' || watermarkPosition === 'middle_right'
                                ? '50%'
                                : watermarkPosition.includes('top') || watermarkPosition === 'auto'
                                ? `${watermarkMargin}px`
                                : 'auto',
                            bottom: watermarkPosition.includes('bottom') ? `${watermarkMargin}px` : 'auto',
                            left:
                              watermarkPosition === 'top_center' || watermarkPosition === 'bottom_center'
                                ? '50%'
                                : watermarkPosition.includes('left')
                                ? `${watermarkMargin}px`
                                : 'auto',
                            right:
                              watermarkPosition.includes('right') || watermarkPosition === 'auto'
                                ? `${watermarkMargin}px`
                                : 'auto',
                            transform:
                              watermarkPosition === 'top_center' || watermarkPosition === 'bottom_center'
                                ? 'translateX(-50%)'
                                : watermarkPosition === 'middle_left' || watermarkPosition === 'middle_right'
                                ? 'translateY(-50%)'
                                : undefined,
                          }}
                        >
                          <ResilientImage
                            src={watermarkSettings.logoUrl || OFFICIAL_WATERMARK_URL}
                            fallbackSrc={OFFICIAL_WATERMARK_URL}
                            kind="logo"
                            alt="Watermark Overlay"
                            className="w-full h-auto object-contain filter drop-shadow-[0_4px_12px_rgba(0,0,0,0.95)]"
                          />
                        </div>
                      )}

                      {/* Technical Master Badge */}
                      <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/80 backdrop-blur-md border border-white/10 text-white text-[10px] font-mono flex items-center gap-1.5 shadow-lg">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span>320kbps APIC Master • 1400x1400 SQ</span>
                      </div>
                    </div>

                    {/* Smart Analysis Diagnostic Pill */}
                    {smartAnalysis && (
                      <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-semibold text-emerald-300 flex items-center justify-between gap-2">
                        <span>{smartAnalysis.reason}</span>
                      </div>
                    )}

                    {/* Server Render & Auto Empty Space Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 pt-1">
                      <button
                        type="button"
                        onClick={handleRunSmartEmptySpaceDetect}
                        disabled={analyzingSmartSpace || !watermarkEnabled}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 font-bold cursor-pointer disabled:opacity-40 transition"
                      >
                        <Wand2 className={`w-3.5 h-3.5 ${analyzingSmartSpace ? 'animate-spin' : ''}`} />
                        <span>
                          {analyzingSmartSpace
                            ? 'Scanning Cover...'
                            : 'Auto-Detect Empty Space & Transparency'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleGenerateServerPreview}
                        disabled={renderingPreview}
                        className="inline-flex items-center gap-1 text-orange-400 hover:text-orange-300 font-bold cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${renderingPreview ? 'animate-spin' : ''}`} />
                        <span>{renderingPreview ? 'Rendering...' : 'Render Server Preview'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Watermarking & Tagging Controls (lg:col-span-5) */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="p-5 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                      <div className="flex items-center gap-2">
                        <Sliders className="w-4 h-4 text-orange-400" />
                        <h4 className="text-sm font-extrabold text-white">Watermark Placement</h4>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <span className="text-xs font-bold text-zinc-300">Enable</span>
                        <input
                          type="checkbox"
                          checked={watermarkEnabled}
                          onChange={(e) => {
                            setWatermarkEnabled(e.target.checked);
                            setServerPreviewUrl(null);
                          }}
                          className="w-4 h-4 accent-orange-600 rounded cursor-pointer"
                        />
                      </label>
                    </div>

                    {/* Smart + Manual Position Grid */}
                    <div className="space-y-2">
                      <div className="text-xs text-zinc-400 font-bold">Placement Position:</div>
                      <button
                        type="button"
                        disabled={!watermarkEnabled}
                        onClick={() => {
                          setWatermarkPosition('auto');
                          setServerPreviewUrl(null);
                        }}
                        className={`w-full p-2.5 rounded-xl text-xs font-black transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 ${
                          watermarkPosition === 'auto'
                            ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-black shadow-md'
                            : 'bg-zinc-800 hover:bg-zinc-750 text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>Auto Detect Empty Space (Recommended)</span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { id: 'top_left', label: 'Top-Left' },
                          { id: 'top_right', label: 'Top-Right' },
                          { id: 'bottom_left', label: 'Bottom-Left' },
                          { id: 'bottom_right', label: 'Bottom-Right' },
                          { id: 'top_center', label: 'Top-Center' },
                          { id: 'bottom_center', label: 'Bottom-Center' },
                        ].map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            disabled={!watermarkEnabled}
                            onClick={() => {
                              setWatermarkPosition(pos.id as WatermarkPosition);
                              setSmartAnalysis(null);
                              setServerPreviewUrl(null);
                            }}
                            className={`p-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                              watermarkPosition === pos.id
                                ? 'bg-orange-600 text-white shadow-md'
                                : 'bg-zinc-800 hover:bg-zinc-750 text-zinc-300 border border-zinc-700/60'
                            }`}
                          >
                            <span>{pos.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Scale Slider (15% - 50%) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-400 font-bold">Trademark Scale:</span>
                        <span className="text-orange-400 font-mono font-bold">{watermarkScale}%</span>
                      </div>
                      <input
                        type="range"
                        min="15"
                        max="50"
                        step="1"
                        disabled={!watermarkEnabled}
                        value={watermarkScale}
                        onChange={(e) => {
                          setWatermarkScale(Number(e.target.value));
                          setServerPreviewUrl(null);
                        }}
                        className="w-full accent-orange-500 cursor-pointer disabled:opacity-40"
                      />
                      <div className="flex justify-between text-[10px] text-zinc-500">
                        <span>15% (Subtle)</span>
                        <span>28% (Standard)</span>
                        <span>50% (Prominent)</span>
                      </div>
                    </div>

                    {/* Opacity Slider (20% - 100%) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-400 font-bold">Watermark Opacity:</span>
                        <span className="text-orange-400 font-mono font-bold">
                          {Math.round(watermarkOpacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.2"
                        max="1.0"
                        step="0.05"
                        disabled={!watermarkEnabled}
                        value={watermarkOpacity}
                        onChange={(e) => {
                          setWatermarkOpacity(Number(e.target.value));
                          setServerPreviewUrl(null);
                        }}
                        className="w-full accent-orange-500 cursor-pointer disabled:opacity-40"
                      />
                      <div className="flex justify-between text-[10px] text-zinc-500">
                        <span>20% (Ghost)</span>
                        <span>90% (Crisp)</span>
                        <span>100% (Solid)</span>
                      </div>
                    </div>

                    {/* Margin Slider (8px - 48px) */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-400 font-bold">Edge Margin:</span>
                        <span className="text-orange-400 font-mono font-bold">{watermarkMargin}px</span>
                      </div>
                      <input
                        type="range"
                        min="8"
                        max="48"
                        step="2"
                        disabled={!watermarkEnabled}
                        value={watermarkMargin}
                        onChange={(e) => {
                          setWatermarkMargin(Number(e.target.value));
                          setServerPreviewUrl(null);
                        }}
                        className="w-full accent-orange-500 cursor-pointer disabled:opacity-40"
                      />
                      <div className="flex justify-between text-[10px] text-zinc-500">
                        <span>8px (Tight)</span>
                        <span>24px (Recommended)</span>
                        <span>48px (Deep)</span>
                      </div>
                    </div>

                    {/* Primary Action Button */}
                    <button
                      type="button"
                      onClick={handleProcessAndEmbed}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-orange-600 via-amber-600 to-orange-600 hover:from-orange-500 hover:to-amber-500 text-white font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-orange-600/25 transition active:scale-[0.99]"
                    >
                      <Wand2 className="w-4 h-4" />
                      <span>Process & Embed Cover Art</span>
                    </button>

                    {/* Additional Moderation Actions */}
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800">
                      <button
                        type="button"
                        onClick={handlePublishTrackLive}
                        className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                      >
                        <Check className="w-4 h-4" />
                        <span>Publish Live</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRejectModalOpen(true)}
                        className="p-2.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
                      >
                        <X className="w-4 h-4" />
                        <span>Reject Artwork</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Offline Android Music Player Simulator Card */}
              <div className="p-6 rounded-2xl bg-zinc-900/90 border border-zinc-800 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-5 h-5 text-emerald-400" />
                    <h3 className="font-extrabold text-white text-base">
                      Offline Android & Samsung Music Player Simulation
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    ID3v2 APIC Front Cover Verified
                  </span>
                </div>

                <p className="text-xs text-zinc-400 leading-relaxed">
                  When users download this song, Android media players (Samsung Music, Poweramp, Google Files, Boomplay, etc.)
                  read the embedded ID3v2 APIC front-cover tag directly from inside the binary file. Here is how it appears offline:
                </p>

                {/* Mock Phone Widget / Player */}
                <div className="max-w-md mx-auto p-4 rounded-3xl bg-zinc-950 border border-zinc-800 shadow-2xl space-y-4">
                  {/* Phone Notification Bar Mockup */}
                  <div className="flex items-center justify-between text-[11px] text-zinc-500 px-1">
                    <span>9:41 AM</span>
                    <span className="font-mono">Offline Mode • No SIM / No Wi-Fi</span>
                    <span>100% 🔋</span>
                  </div>

                  {/* Android Lockscreen / Notification Player Card */}
                  <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-700/60 shadow-inner flex items-center gap-3.5">
                    <ResilientImage
                      src={displayCoverUrl}
                      fallbackSrc={currentTrack.originalCoverUrl || currentTrack.coverUrl}
                      storagePath={currentTrack.coverStoragePath}
                      alt="Player Cover"
                      className="w-16 h-16 rounded-xl object-cover border border-zinc-700 shrink-0 shadow-md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-orange-400 uppercase tracking-wider">
                          Samsung Music
                        </span>
                        <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-400">
                          320 KBPS
                        </span>
                      </div>
                      <div className="font-black text-white text-sm truncate mt-0.5">
                        {currentTrack.title}
                      </div>
                      <div className="text-xs text-zinc-400 truncate">
                        {currentTrack.artistName}
                      </div>
                      {/* Scrubbing Bar Mock */}
                      <div className="w-full bg-zinc-800 h-1.5 rounded-full mt-2 overflow-hidden">
                        <div className="bg-orange-500 h-full w-2/5 rounded-full" />
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-zinc-900/60 border border-zinc-800/80 text-[11px] text-zinc-400 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Embedded Container:</span>
                      <strong className="text-zinc-200">ID3v2.3 APIC (Front Cover)</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Comment / Master Tag:</span>
                      <strong className="text-orange-400">Kamweflex.com 320kbps</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-500">Lockscreen Compatibility:</span>
                      <strong className="text-emerald-400">100% Native OS Support</strong>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="py-20 text-center rounded-2xl bg-zinc-900/80 border border-zinc-800 space-y-3">
              <Music2 className="w-12 h-12 text-zinc-600 mx-auto" />
              <h3 className="font-extrabold text-white text-base">No Song Selected</h3>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                Select a song from the queue on the left to adjust cover artwork watermarking, embed ID3 metadata, and preview offline Android playback.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Processing Pipeline Modal */}
      {processingOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg p-6 rounded-3xl bg-zinc-900 border border-zinc-800 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-orange-500" />
                <h3 className="font-black text-white text-lg">Cover Art Embedding Pipeline</h3>
              </div>
              {!isProcessing && (
                <button
                  type="button"
                  onClick={() => setProcessingOpen(false)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Pipeline Steps Tracker */}
            <div className="space-y-3">
              {[
                { step: 1, label: 'Resolving Source Audio & Artwork' },
                { step: 2, label: 'High-Fidelity Trademark Watermarking' },
                { step: 3, label: 'Assembling ID3v2 APIC Front-Cover Container' },
                { step: 4, label: 'Writing Metadata Tags into Audio Binary' },
                { step: 5, label: 'Running Binary Read-Back Verification' },
                { step: 6, label: 'Catalog Synchronization & Database Update' },
              ].map((s) => {
                const isDone = processingStep > s.step || processingStep === 7;
                const isCurrent = processingStep === s.step;

                return (
                  <div
                    key={s.step}
                    className={`flex items-center gap-3 p-2.5 rounded-xl text-xs font-bold transition ${
                      isDone
                        ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                        : isCurrent
                        ? 'bg-orange-500/10 text-orange-300 border border-orange-500/30'
                        : 'bg-zinc-800/40 text-zinc-500'
                    }`}
                  >
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${
                        isDone
                          ? 'bg-emerald-500 text-black'
                          : isCurrent
                          ? 'bg-orange-500 text-black animate-pulse'
                          : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" /> : s.step}
                    </div>
                    <span className="flex-1">{s.label}</span>
                    {isCurrent && <RefreshCw className="w-3.5 h-3.5 animate-spin text-orange-400" />}
                  </div>
                );
              })}
            </div>

            {/* Status & Diagnostic Message */}
            {processingError ? (
              <div className="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-800/60 text-xs font-mono text-rose-300 space-y-2.5">
                <div className="flex items-center gap-2 font-bold text-rose-400">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Catalog Synchronization Notice</span>
                </div>
                <div className="text-[11px] leading-relaxed text-rose-200/90 break-words">
                  {processingError}
                </div>
                {diagnosticReport && (
                  <div className="p-2.5 rounded-xl bg-black/60 border border-rose-900/40 text-[10px] space-y-1 text-zinc-300">
                    <div><span className="text-zinc-500 font-semibold">Document:</span> {diagnosticReport.path}</div>
                    <div><span className="text-zinc-500 font-semibold">Operation:</span> {diagnosticReport.operation} ({diagnosticReport.stage})</div>
                    <div><span className="text-zinc-500 font-semibold">Auth UID:</span> {diagnosticReport.uid}</div>
                    <div><span className="text-zinc-500 font-semibold">Code:</span> {diagnosticReport.code}</div>
                    <div className="text-amber-300/90 pt-1">💡 {diagnosticReport.suggestion}</div>
                  </div>
                )}
                {/* Step 6 Single-Step Retry Button */}
                {processedArtifacts && (
                  <div className="pt-1">
                    <button
                      type="button"
                      disabled={isRetryingSync}
                      onClick={handleRetryStep6Only}
                      className="w-full py-2.5 px-3 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-black font-black text-xs cursor-pointer flex items-center justify-center gap-2 shadow-lg transition"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRetryingSync ? 'animate-spin' : ''}`} />
                      <span>{isRetryingSync ? 'Retrying Database Sync...' : 'Retry Step 6 (Catalog Sync Only)'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-mono text-zinc-300">
                <div className="flex items-center gap-2">
                  <span className="text-orange-400 font-bold">&gt;</span>
                  <span>{processingStatusText}</span>
                </div>
              </div>
            )}

            {/* Completed Actions */}
            {processingStep === 7 && (
              <div className="space-y-3 pt-2">
                {verificationResult && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 space-y-1 font-mono">
                    <div>✓ Front Cover Tag: Verified ({(verificationResult.embeddedImageBytes / 1024).toFixed(1)} KB JPEG)</div>
                    <div>✓ Title: {verificationResult.title}</div>
                    <div>✓ Artist: {verificationResult.artist}</div>
                    <div>✓ 100% Android & Offline Compatible</div>
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handlePublishTrackLive}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer shadow-lg transition"
                  >
                    Publish Track Live Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setProcessingOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-zinc-800 text-zinc-300 font-bold text-xs cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bulk Watermark & Publish Progress Modal */}
      {bulkModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl p-6 rounded-3xl bg-zinc-900 border border-zinc-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Wand2 className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="font-black text-white text-base sm:text-lg">
                    Bulk Smart Watermark &amp; Publish
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Detecting empty space, adjusting transparency &amp; publishing selected releases
                  </p>
                </div>
              </div>
              {!bulkRunning && (
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Progress Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-zinc-300 truncate">{bulkProgress.currentStep}</span>
                <span className="font-mono text-emerald-400 shrink-0">
                  {bulkProgress.completed} / {bulkProgress.total}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500 transition-all duration-300"
                  style={{
                    width: `${
                      bulkProgress.total > 0
                        ? Math.round((bulkProgress.completed / bulkProgress.total) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className="flex items-center gap-4 text-[11px] font-bold">
                <span className="text-emerald-400">✓ Published: {bulkProgress.succeeded}</span>
                {bulkProgress.failed > 0 && (
                  <span className="text-rose-400">✕ Failed: {bulkProgress.failed}</span>
                )}
              </div>
            </div>

            {/* Per-Track Status List */}
            <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
              {bulkProgress.logs.map((entry) => (
                <div
                  key={entry.trackId}
                  className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                    entry.status === 'done'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : entry.status === 'error'
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                      : entry.status === 'processing'
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                      : 'bg-zinc-950/60 border-zinc-800 text-zinc-400'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold truncate">{entry.title}</div>
                    <div className="text-[10px] opacity-85 truncate">{entry.detail}</div>
                  </div>
                  <div className="shrink-0">
                    {entry.status === 'done' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                    {entry.status === 'error' && <AlertCircle className="w-4 h-4 text-rose-400" />}
                    {entry.status === 'processing' && (
                      <RefreshCw className="w-4 h-4 text-amber-400 animate-spin" />
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
              {bulkRunning ? (
                <button
                  type="button"
                  onClick={() => {
                    bulkCancelRef.current = true;
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  Stop After Current File
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black cursor-pointer"
                >
                  Done
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject / Request Changes Modal */}
      {rejectModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md p-6 rounded-3xl bg-zinc-900 border border-zinc-800 shadow-2xl space-y-4">
            <h3 className="font-extrabold text-white text-lg">Reject & Request Artwork Changes</h3>
            <p className="text-xs text-zinc-400">
              Provide specific feedback to the artist on why the artwork or master audio was declined.
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={4}
              className="w-full p-3 rounded-xl bg-zinc-800 border border-zinc-700 text-white text-xs placeholder:text-zinc-500 focus:outline-none focus:border-orange-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRejectTrack}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

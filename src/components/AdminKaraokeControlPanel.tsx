import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Ban,
  BarChart3,
  CheckCircle2,
  CheckSquare,
  Clock,
  Coins,
  Download,
  Eye,
  FileText,
  History,
  Layers,
  Loader2,
  Lock,
  Mic2,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  Shield,
  Sliders,
  Square,
  Trash2,
  UserCheck,
  Wand2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { DEFAULT_KARAOKE_AI_CONFIG, usePlatform } from '../context/PlatformContext';
import { resolvePlayableMediaUrl } from '../firebase';
import { ResilientImage } from './ResilientImage';
import { resolveApiUrl } from '../utils/apiUrl';
import {
  AiSyncMonitoringSnapshot,
  AiSystemHealthSnapshot,
  ArtistAiUsageSummaryRow,
  CloudLyricsVersionRecord,
  KaraokeAiSyncSettings,
  KaraokeChargeMode,
  KaraokeLyricLine,
  LyricConfidenceLevel,
  LyricsSyncMethod,
  LyricsSyncStatus,
  SongLyricsRecord,
  SongLyricsVisibility,
  Track,
  formatNairaFromCoins,
  getSafeNairaRate,
} from '../types';
import {
  KaraokeLyricsStudio,
  formatStudioLinesToLrc,
  parseTrackDurationSec,
} from './KaraokeLyricsStudio';
import { KaraokeLyricsViewer, formatLyricTimestamp } from './KaraokeLyricsViewer';

type ControlPanelSubTab = 'catalog' | 'queue' | 'config' | 'telemetry' | 'health';

interface BulkQueueJobItem {
  songId: string;
  track: Track;
  artistName: string;
  lyricsSourceText: string;
  existingLines: KaraokeLyricLine[];
  status: 'queued' | 'processing' | 'completed' | 'skipped' | 'failed' | 'cancelled';
  progressPct: number;
  stageLabel: string;
  avgConfidence?: number;
  alignedCount?: number;
  totalLines?: number;
  errorMessage?: string;
}

interface UnifiedCatalogRow {
  songId: string;
  track: Track;
  record: SongLyricsRecord | null;
  effectiveStatus: LyricsSyncStatus;
  visibility: SongLyricsVisibility;
  confidenceBucket: LyricConfidenceLevel | 'none';
  confidencePct: number | null;
  hasManualEdits: boolean;
  hasLyricsText: boolean;
  updatedAtMs: number;
}

function getRecordUpdatedMs(rec: SongLyricsRecord | null): number {
  if (!rec) return 0;
  if (rec.updatedAtIso) {
    const parsed = Date.parse(rec.updatedAtIso);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (rec.approvedAtIso) {
    const parsed = Date.parse(rec.approvedAtIso);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (rec.submittedAtIso) {
    const parsed = Date.parse(rec.submittedAtIso);
    if (Number.isFinite(parsed)) return parsed;
  }
  const u = rec.updatedAt as { toMillis?: () => number; seconds?: number } | undefined;
  if (typeof u?.toMillis === 'function') return u.toMillis();
  if (typeof u?.seconds === 'number') return u.seconds * 1000;
  return 0;
}

function computeRecordConfidence(rec: SongLyricsRecord | null): {
  bucket: LyricConfidenceLevel | 'none';
  pct: number | null;
} {
  if (!rec || !Array.isArray(rec.syncedLyrics) || rec.syncedLyrics.length === 0) {
    return { bucket: 'none', pct: null };
  }
  if (typeof rec.aiSyncConfidenceAvg === 'number' && Number.isFinite(rec.aiSyncConfidenceAvg)) {
    const pct = Math.round(
      rec.aiSyncConfidenceAvg <= 1 ? rec.aiSyncConfidenceAvg * 100 : rec.aiSyncConfidenceAvg
    );
    const bucket: LyricConfidenceLevel = pct >= 80 ? 'high' : pct >= 55 ? 'medium' : 'low';
    return { bucket, pct };
  }
  const scored = rec.syncedLyrics.filter((l) => typeof l.confidenceScore === 'number');
  if (scored.length > 0) {
    const avg =
      scored.reduce((acc, l) => acc + Number(l.confidenceScore || 0), 0) / scored.length;
    const pct = Math.round(avg <= 1 ? avg * 100 : avg);
    const bucket: LyricConfidenceLevel = pct >= 80 ? 'high' : pct >= 55 ? 'medium' : 'low';
    return { bucket, pct };
  }
  const byLabel = rec.syncedLyrics.filter((l) => Boolean(l.confidence));
  if (byLabel.length > 0) {
    const mapScore = (c?: LyricConfidenceLevel) => (c === 'high' ? 90 : c === 'medium' ? 68 : 40);
    const pct = Math.round(
      byLabel.reduce((acc, l) => acc + mapScore(l.confidence), 0) / byLabel.length
    );
    const bucket: LyricConfidenceLevel = pct >= 80 ? 'high' : pct >= 55 ? 'medium' : 'low';
    return { bucket, pct };
  }
  return { bucket: 'none', pct: null };
}

function statusBadgeStyle(status: LyricsSyncStatus, isLight: boolean): { label: string; cls: string } {
  switch (status) {
    case 'published':
      return {
        label: 'Published',
        cls: isLight
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      };
    case 'pending_review':
      return {
        label: 'Pending Review',
        cls: isLight
          ? 'bg-amber-50 text-amber-800 border-amber-200'
          : 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      };
    case 'synced':
      return {
        label: 'Synced',
        cls: isLight
          ? 'bg-cyan-50 text-cyan-800 border-cyan-200'
          : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
      };
    case 'draft':
      return {
        label: 'Draft',
        cls: isLight
          ? 'bg-blue-50 text-blue-700 border-blue-200'
          : 'bg-blue-500/15 text-blue-300 border-blue-500/30',
      };
    case 'rejected':
      return {
        label: 'Needs Correction',
        cls: isLight
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      };
    default:
      return {
        label: 'Not Synced',
        cls: isLight
          ? 'bg-zinc-100 text-zinc-600 border-zinc-200'
          : 'bg-zinc-800/80 text-zinc-400 border-zinc-700',
      };
  }
}

function buildInitialLinesFromPlainText(
  plainText: string,
  existing: KaraokeLyricLine[]
): KaraokeLyricLine[] {
  const rawLines = plainText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const used = new Set<number>();
  return rawLines.map((text, idx) => {
    let matched: KaraokeLyricLine | null = null;
    if (existing[idx] && existing[idx].text.trim().toLowerCase() === text.toLowerCase()) {
      matched = existing[idx];
      used.add(idx);
    } else {
      const fIdx = existing.findIndex(
        (c, cIdx) => !used.has(cIdx) && c.text.trim().toLowerCase() === text.toLowerCase()
      );
      if (fIdx >= 0) {
        matched = existing[fIdx];
        used.add(fIdx);
      }
    }
    return {
      id: matched?.id || `ln_bulk_${idx + 1}`,
      text,
      startMs: matched ? matched.startMs : null,
      endMs: matched ? matched.endMs : null,
      ...(matched?.manuallyEdited ? { manuallyEdited: true } : {}),
      ...(matched?.confidence ? { confidence: matched.confidence } : {}),
      ...(typeof matched?.confidenceScore === 'number'
        ? { confidenceScore: matched.confidenceScore }
        : {}),
      ...(matched?.words ? { words: matched.words } : {}),
    };
  });
}

export const AdminKaraokeControlPanel: React.FC = () => {
  const {
    tracks,
    users,
    teamAdmins,
    currentProfile,
    firebaseUser,
    coinEconomy,
    karaokeAiConfig,
    songLyricsMap,
    focusedLyricsReviewSongId,
    setFocusedLyricsReviewSongId,
    reviewSongLyrics,
    saveKaraokeAiConfig,
    adminBulkUpdateSongLyrics,
    adminSaveAiSyncedSongLyrics,
    fetchSongLyricsVersions,
    restoreSongLyricsVersion,
    requestConfirmation,
    pushToast,
    effectiveColorMode,
    isPlaying: globalPlaying,
    togglePlayPause: toggleGlobal,
  } = usePlatform();

  const isLight = effectiveColorMode === 'light';
  const nairaPerCoin = getSafeNairaRate(coinEconomy.nairaPerCoin);

  const [subTab, setSubTab] = useState<ControlPanelSubTab>('catalog');
  const [studioOverrideSongId, setStudioOverrideSongId] = useState<string | null>(null);

  // ============================================================================
  // 1. CATALOG & BULK MANAGEMENT STATE
  // ============================================================================
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LyricsSyncStatus>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | LyricsSyncMethod>('all');
  const [confidenceFilter, setConfidenceFilter] = useState<'all' | LyricConfidenceLevel>('all');
  const [manualEditsFilter, setManualEditsFilter] = useState<'all' | 'edited' | 'unedited'>('all');
  const [reviewerFilter, setReviewerFilter] = useState<string>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | SongLyricsVisibility>('all');
  const [errorOnlyFilter, setErrorOnlyFilter] = useState(false);

  const [selectedSongIds, setSelectedSongIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

  // Modals for Bulk Correction Note, Reviewer Assignment, Audition Drawer, and Cloud Versions
  const [correctionModal, setCorrectionModal] = useState<{
    songIds: string[];
    mode: 'send_for_correction' | 'reject';
    sharedReason: string;
    usePerSongNotes: boolean;
    perSongReasons: Record<string, string>;
  } | null>(null);

  const [reviewerModal, setReviewerModal] = useState<{
    songIds: string[];
    reviewerId: string;
    reviewerName: string;
  } | null>(null);

  const [auditionRowId, setAuditionRowId] = useState<string | null>(null);
  const [auditionAudioUrl, setAuditionAudioUrl] = useState('');
  const [auditionTimeSec, setAuditionTimeSec] = useState(0);
  const [auditionPlayheadSec, setAuditionPlayheadSec] = useState(0);
  const [auditionPlaying, setAuditionPlaying] = useState(false);
  const [auditionFullscreen, setAuditionFullscreen] = useState(false);
  const [auditionNote, setAuditionNote] = useState('');
  const [auditionNoteError, setAuditionNoteError] = useState(false);
  const auditionAudioRef = useRef<HTMLAudioElement | null>(null);

  // Open the exact submitted song's Lyric Review & Audition Drawer when routed from an Admin Notification
  useEffect(() => {
    if (!focusedLyricsReviewSongId) return;
    setStudioOverrideSongId(null);
    setSubTab('catalog');
    setStatusFilter('all');
    setMethodFilter('all');
    setConfidenceFilter('all');
    setManualEditsFilter('all');
    setReviewerFilter('all');
    setVisibilityFilter('all');
    setErrorOnlyFilter(false);
    setSearchQuery('');
    setAuditionNote('');
    setAuditionNoteError(false);
    setAuditionRowId(focusedLyricsReviewSongId);
    setFocusedLyricsReviewSongId(null);
  }, [focusedLyricsReviewSongId, setFocusedLyricsReviewSongId]);

  useEffect(() => {
    setAuditionPlayheadSec(auditionTimeSec);
  }, [auditionTimeSec]);

  useEffect(() => {
    if (!auditionPlaying) {
      const el = auditionAudioRef.current;
      if (el && Number.isFinite(el.currentTime)) {
        setAuditionPlayheadSec(el.currentTime);
      }
      return;
    }
    let rafId = 0;
    const tick = () => {
      const el = auditionAudioRef.current;
      if (el && Number.isFinite(el.currentTime)) {
        setAuditionPlayheadSec(el.currentTime);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [auditionPlaying]);

  const [versionModalSongId, setVersionModalSongId] = useState<string | null>(null);
  const [versionModalItems, setVersionModalItems] = useState<CloudLyricsVersionRecord[]>([]);
  const [versionModalLoading, setVersionModalLoading] = useState(false);
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);

  // ============================================================================
  // 2. BULK AI SYNC QUEUE STATE
  // ============================================================================
  const [queueItems, setQueueItems] = useState<BulkQueueJobItem[]>([]);
  const [queueRunning, setQueueRunning] = useState(false);
  const [queuePaused, setQueuePaused] = useState(false);
  const [batchWordSync, setBatchWordSync] = useState(true);
  const [batchPreserveManual, setBatchPreserveManual] = useState(true);
  const [batchSkipPublished, setBatchSkipPublished] = useState(true);
  const [batchPreserveStatus, setBatchPreserveStatus] = useState(true);
  const [batchLanguage, setBatchLanguage] = useState('English');

  const queuePausedRef = useRef(false);
  const queueCancelledRef = useRef(false);
  const activeJobAbortRef = useRef<AbortController | null>(null);
  const activeJobSongIdRef = useRef<string | null>(null);

  // ============================================================================
  // 3. AI SYNC CONFIGURATION FORM STATE
  // ============================================================================
  const [configDraft, setConfigDraft] = useState<KaraokeAiSyncSettings>(karaokeAiConfig);
  const [durationUnit, setDurationUnit] = useState<'seconds' | 'minutes'>('minutes');
  const [durationInputRaw, setDurationInputRaw] = useState<string>(() =>
    karaokeAiConfig.maxDurationSec % 60 === 0
      ? String(karaokeAiConfig.maxDurationSec / 60)
      : String(Number((karaokeAiConfig.maxDurationSec / 60).toFixed(2)))
  );
  const [savingConfigMode, setSavingConfigMode] = useState<'save' | 'apply' | 'reset' | null>(null);

  useEffect(() => {
    setConfigDraft(karaokeAiConfig);
    if (durationUnit === 'minutes') {
      setDurationInputRaw(
        karaokeAiConfig.maxDurationSec % 60 === 0
          ? String(karaokeAiConfig.maxDurationSec / 60)
          : String(Number((karaokeAiConfig.maxDurationSec / 60).toFixed(2)))
      );
    } else {
      setDurationInputRaw(String(karaokeAiConfig.maxDurationSec));
    }
  }, [karaokeAiConfig]);

  // ============================================================================
  // 4. MONITORING, ARTIST GOVERNANCE & HEALTH STATE
  // ============================================================================
  const [monitoring, setMonitoring] = useState<AiSyncMonitoringSnapshot | null>(null);
  const [monitoringLoading, setMonitoringLoading] = useState(false);
  const [periodView, setPeriodView] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [artistSearch, setArtistSearch] = useState('');
  const [onlyApproachingLimits, setOnlyApproachingLimits] = useState(false);
  const [policyBusyArtistId, setPolicyBusyArtistId] = useState<string | null>(null);

  const [artistSuspendModal, setArtistSuspendModal] = useState<{
    artistId: string;
    artistName: string;
    reason: string;
  } | null>(null);

  const [artistLimitsModal, setArtistLimitsModal] = useState<{
    artistId: string;
    artistName: string;
    hourly: string;
    daily: string;
    bonusAdd: string;
  } | null>(null);

  const [health, setHealth] = useState<AiSystemHealthSnapshot | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [testingAiConnection, setTestingAiConnection] = useState(false);

  // ============================================================================
  // UNIFIED CATALOG COMPUTATION
  // ============================================================================
  const catalogRows: UnifiedCatalogRow[] = useMemo(() => {
    const audioTracks = tracks.filter(
      (t) => t.mediaType !== 'video' && !t.id.startsWith('seed-')
    );
    const seenIds = new Set<string>();
    const list: UnifiedCatalogRow[] = [];

    for (const track of audioTracks) {
      seenIds.add(track.id);
      const rec = songLyricsMap[track.id] || null;
      const conf = computeRecordConfidence(rec);
      const hasManual =
        Boolean(rec?.hasManualEdits) ||
        Boolean(rec?.syncedLyrics?.some((l) => Boolean(l.manuallyEdited)));
      const hasPlain =
        Boolean(rec?.lyricsText && rec.lyricsText.trim().length > 0) ||
        Boolean(track.lyrics && track.lyrics.trim().length > 0);

      list.push({
        songId: track.id,
        track,
        record: rec,
        effectiveStatus: rec ? rec.status : 'not_synced',
        visibility: rec?.visibility || 'public',
        confidenceBucket: conf.bucket,
        confidencePct: conf.pct,
        hasManualEdits: hasManual,
        hasLyricsText: hasPlain,
        updatedAtMs: getRecordUpdatedMs(rec),
      });
    }

    // Sort: Pending Review first, then recently updated lyrics, then newest tracks
    return list.sort((a, b) => {
      const aPending = a.effectiveStatus === 'pending_review' ? 1 : 0;
      const bPending = b.effectiveStatus === 'pending_review' ? 1 : 0;
      if (aPending !== bPending) return bPending - aPending;
      if (a.updatedAtMs !== b.updatedAtMs) return b.updatedAtMs - a.updatedAtMs;
      return a.track.title.localeCompare(b.track.title);
    });
  }, [tracks, songLyricsMap]);

  const catalogStats = useMemo(() => {
    let pending = 0;
    let published = 0;
    let syncedOrDraft = 0;
    let notSynced = 0;
    let aiSynced = 0;
    let errorCount = 0;

    for (const r of catalogRows) {
      if (r.effectiveStatus === 'pending_review') pending += 1;
      else if (r.effectiveStatus === 'published') published += 1;
      else if (r.effectiveStatus === 'synced' || r.effectiveStatus === 'draft') syncedOrDraft += 1;
      else if (r.effectiveStatus === 'not_synced') notSynced += 1;
      if (r.record?.synchronizationMethod === 'ai') aiSynced += 1;
      if (r.record?.lastAiSyncError) errorCount += 1;
    }

    return {
      total: catalogRows.length,
      pending,
      published,
      syncedOrDraft,
      notSynced,
      aiSynced,
      errorCount,
    };
  }, [catalogRows]);

  const availableReviewers = useMemo(() => {
    const map = new Map<string, string>();
    if (currentProfile?.uid) {
      map.set(currentProfile.uid, currentProfile.displayName || 'Current Admin');
    }
    for (const adm of teamAdmins) {
      if (adm.uid) {
        map.set(adm.uid, adm.displayName || adm.email || adm.uid);
      }
    }
    for (const r of catalogRows) {
      if (r.record?.assignedReviewerId && r.record?.assignedReviewerName) {
        map.set(r.record.assignedReviewerId, r.record.assignedReviewerName);
      }
    }
    return Array.from(map.entries()).map(([uid, name]) => ({ uid, name }));
  }, [teamAdmins, currentProfile, catalogRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalogRows.filter((row) => {
      if (statusFilter !== 'all' && row.effectiveStatus !== statusFilter) return false;
      if (methodFilter !== 'all') {
        if (!row.record || row.record.synchronizationMethod !== methodFilter) return false;
      }
      if (confidenceFilter !== 'all' && row.confidenceBucket !== confidenceFilter) return false;
      if (manualEditsFilter === 'edited' && !row.hasManualEdits) return false;
      if (manualEditsFilter === 'unedited' && row.hasManualEdits) return false;
      if (reviewerFilter === 'unassigned' && row.record?.assignedReviewerId) return false;
      if (
        reviewerFilter !== 'all' &&
        reviewerFilter !== 'unassigned' &&
        row.record?.assignedReviewerId !== reviewerFilter
      ) {
        return false;
      }
      if (visibilityFilter !== 'all' && row.visibility !== visibilityFilter) return false;
      if (errorOnlyFilter && !row.record?.lastAiSyncError) return false;

      if (q) {
        const hay = `${row.track.title} ${row.track.artistName} ${row.songId} ${
          row.record?.lyricsText || row.track.lyrics || ''
        } ${row.record?.assignedReviewerName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    catalogRows,
    searchQuery,
    statusFilter,
    methodFilter,
    confidenceFilter,
    manualEditsFilter,
    reviewerFilter,
    visibilityFilter,
    errorOnlyFilter,
  ]);

  const allFilteredSelected =
    filteredRows.length > 0 && filteredRows.every((r) => selectedSongIds.has(r.songId));

  const toggleSelectRow = (songId: string) => {
    setSelectedSongIds((prev) => {
      const next = new Set(prev);
      if (next.has(songId)) next.delete(songId);
      else next.add(songId);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    setSelectedSongIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const r of filteredRows) next.delete(r.songId);
      } else {
        for (const r of filteredRows) next.add(r.songId);
      }
      return next;
    });
  };

  // ============================================================================
  // AUDITION DRAWER AUDIO RESOLUTION
  // ============================================================================
  const auditionRow = useMemo(
    () => (auditionRowId ? catalogRows.find((r) => r.songId === auditionRowId) || null : null),
    [auditionRowId, catalogRows]
  );

  useEffect(() => {
    setAuditionPlaying(false);
    setAuditionTimeSec(0);
    setAuditionAudioUrl('');
    setAuditionNote(auditionRow?.record?.rejectionReason || '');
    if (!auditionRow) return;
    let cancelled = false;
    void resolvePlayableMediaUrl(
      auditionRow.track.audioUrl,
      auditionRow.track.storagePath
    ).then((url) => {
      if (!cancelled) setAuditionAudioUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [auditionRow?.songId, auditionRow?.track.audioUrl, auditionRow?.track.storagePath]);

  // ============================================================================
  // VERSION HISTORY LOADER
  // ============================================================================
  const openVersionModal = useCallback(
    async (songId: string) => {
      setVersionModalSongId(songId);
      setVersionModalLoading(true);
      setVersionModalItems([]);
      try {
        const list = await fetchSongLyricsVersions(songId);
        setVersionModalItems(list);
      } finally {
        setVersionModalLoading(false);
      }
    },
    [fetchSongLyricsVersions]
  );

  const handleRestoreVersion = async (ver: CloudLyricsVersionRecord) => {
    if (!versionModalSongId) return;
    const confirmed = await requestConfirmation({
      title: `Restore Version v${ver.versionNumber}?`,
      message: `Current lyrics for this song will first be archived as a safety snapshot before restoring "${ver.label}".`,
      confirmLabel: 'Archive Current & Restore',
      tone: 'warning',
    });
    if (!confirmed) return;
    setRestoringVersionId(ver.id);
    try {
      const ok = await restoreSongLyricsVersion(versionModalSongId, ver);
      if (ok) {
        const refreshed = await fetchSongLyricsVersions(versionModalSongId);
        setVersionModalItems(refreshed);
      }
    } finally {
      setRestoringVersionId(null);
    }
  };

  // ============================================================================
  // BULK CATALOG ACTIONS
  // ============================================================================
  const runDirectBulkAction = async (
    songIds: string[],
    action: 'approve' | 'publish' | 'unpublish' | 'delete',
    visibility?: SongLyricsVisibility
  ) => {
    if (songIds.length === 0) return;
    if (action === 'delete') {
      const ok = await requestConfirmation({
        title: `Safely Delete ${songIds.length} Synchronized Lyrics Record(s)?`,
        message:
          'Each record will first be archived in immutable Cloud Version History before removal so data is never permanently lost.',
        confirmLabel: 'Archive Snapshot & Delete',
        tone: 'danger',
      });
      if (!ok) return;
    } else if (action === 'unpublish' && songIds.length > 1) {
      const ok = await requestConfirmation({
        title: `Unpublish ${songIds.length} Live Karaoke Lyrics?`,
        message:
          'Selected songs will transition out of public karaoke playback until re-published.',
        confirmLabel: 'Unpublish Selected',
        tone: 'warning',
      });
      if (!ok) return;
    }

    setBulkBusy(true);
    try {
      await adminBulkUpdateSongLyrics({
        songIds,
        action,
        visibility,
      });
      if (action === 'delete') {
        setSelectedSongIds((prev) => {
          const next = new Set(prev);
          for (const id of songIds) next.delete(id);
          return next;
        });
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkVisibility = async (songIds: string[], visibility: SongLyricsVisibility) => {
    if (songIds.length === 0) return;
    setBulkBusy(true);
    try {
      await adminBulkUpdateSongLyrics({
        songIds,
        action: 'set_visibility',
        visibility,
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportLrcSelection = (songIds: string[]) => {
    const targets = catalogRows.filter(
      (r) => songIds.includes(r.songId) && r.record && r.record.syncedLyrics.length > 0
    );
    if (targets.length === 0) {
      pushToast('Select at least one song with synchronized timestamps to export .LRC.', 'warning');
      return;
    }

    for (const row of targets) {
      if (!row.record) continue;
      const content = formatStudioLinesToLrc({
        title: row.track.title,
        artistName: row.track.artistName,
        durationSec: parseTrackDurationSec(row.track.duration),
        lines: row.record.syncedLyrics,
        includeWordTags: Boolean(row.record.wordSyncEnabled),
      });
      const safeName = `${row.track.artistName}-${row.track.title}`
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .slice(0, 72);
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName || row.songId}.lrc`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
    pushToast(`Exported ${targets.length} .LRC karaoke file(s).`, 'success');
  };

  // ============================================================================
  // BULK AI SYNC QUEUE MANAGEMENT & RUNNER
  // ============================================================================
  const enqueueSongsForBulkAiSync = (songIds: string[], switchTab = true) => {
    const rowsToAdd = catalogRows.filter((r) => songIds.includes(r.songId));
    if (rowsToAdd.length === 0) {
      pushToast('Select one or more songs to add to the Bulk AI Sync Queue.', 'warning');
      return;
    }

    setQueueItems((prev) => {
      const existingMap = new Map(prev.map((item) => [item.songId, item]));
      const next = [...prev];
      let addedCount = 0;

      for (const row of rowsToAdd) {
        const lyricsSource = (row.record?.lyricsText || row.track.lyrics || '').trim();
        const existingItem = existingMap.get(row.songId);
        if (existingItem && existingItem.status === 'processing') continue;

        const job: BulkQueueJobItem = {
          songId: row.songId,
          track: row.track,
          artistName: row.track.artistName,
          lyricsSourceText: lyricsSource,
          existingLines: row.record?.syncedLyrics || [],
          status: 'queued',
          progressPct: 0,
          stageLabel: lyricsSource
            ? 'Queued for AI audio alignment'
            : 'No lyrics text on track yet (will report & skip safely)',
        };

        if (existingItem) {
          const idx = next.findIndex((i) => i.songId === row.songId);
          if (idx >= 0) next[idx] = job;
        } else {
          next.push(job);
          addedCount += 1;
        }
      }

      if (addedCount > 0) {
        pushToast(`Added ${addedCount} song(s) to Bulk AI Sync Queue.`, 'info');
      }
      return next;
    });

    if (switchTab) {
      setSubTab('queue');
    }
  };

  const runBulkQueue = async () => {
    if (queueRunning || !firebaseUser) return;
    queuePausedRef.current = false;
    queueCancelledRef.current = false;
    setQueuePaused(false);
    setQueueRunning(true);

    try {
      const snapshotQueue = [...queueItems];

      for (let i = 0; i < snapshotQueue.length; i += 1) {
        if (queueCancelledRef.current) break;

        while (queuePausedRef.current && !queueCancelledRef.current) {
          await new Promise((r) => window.setTimeout(r, 350));
        }
        if (queueCancelledRef.current) break;

        const item = snapshotQueue[i];
        if (item.status !== 'queued') continue;

        const latestRecord = songLyricsMap[item.songId] || null;
        if (batchSkipPublished && latestRecord?.status === 'published') {
          setQueueItems((prev) =>
            prev.map((q) =>
              q.songId === item.songId
                ? {
                    ...q,
                    status: 'skipped',
                    progressPct: 100,
                    stageLabel: 'Skipped (already Published live)',
                  }
                : q
            )
          );
          continue;
        }

        const plainLyrics = (
          latestRecord?.lyricsText ||
          item.lyricsSourceText ||
          item.track.lyrics ||
          ''
        ).trim();

        if (!plainLyrics) {
          setQueueItems((prev) =>
            prev.map((q) =>
              q.songId === item.songId
                ? {
                    ...q,
                    status: 'failed',
                    progressPct: 0,
                    stageLabel: 'Missing plain lyrics text',
                    errorMessage: 'Track has no lyrics text entered yet.',
                  }
                : q
            )
          );
          continue;
        }

        const preparedLines = buildInitialLinesFromPlainText(
          plainLyrics,
          latestRecord?.syncedLyrics || item.existingLines
        );

        const controller = new AbortController();
        activeJobAbortRef.current = controller;
        activeJobSongIdRef.current = item.songId;

        setQueueItems((prev) =>
          prev.map((q) =>
            q.songId === item.songId
              ? {
                  ...q,
                  status: 'processing',
                  progressPct: 8,
                  stageLabel: 'Initializing AI audio alignment...',
                  errorMessage: undefined,
                }
              : q
          )
        );

        try {
          const idToken = await firebaseUser.getIdToken();
          const resp = await fetch(resolveApiUrl('/api/lyrics/ai-sync'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            signal: controller.signal,
            body: JSON.stringify({
              songId: item.songId,
              language: batchLanguage,
              wordSyncEnabled: batchWordSync,
              preserveManualLocks: batchPreserveManual,
              adminBulkMode: true,
              clientDurationSec: parseTrackDurationSec(item.track.duration),
              lines: preparedLines,
            }),
          });

          if (!resp.ok || !resp.body) {
            let errText = `Server error (${resp.status})`;
            try {
              const j = await resp.json();
              if (j?.error) errText = String(j.error);
            } catch {
              // ignore json parse
            }
            throw new Error(errText);
          }

          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let finishedSong = false;

          while (!finishedSong) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const chunks = buffer.split('\n');
            buffer = chunks.pop() || '';

            for (const rawLine of chunks) {
              const trimmed = rawLine.trim();
              if (!trimmed) continue;
              let ev: Record<string, unknown>;
              try {
                ev = JSON.parse(trimmed) as Record<string, unknown>;
              } catch {
                continue;
              }

              if (ev.type === 'progress') {
                const pct = Math.max(5, Math.min(98, Number(ev.percent || 25)));
                const msg = String(ev.message || 'Aligning audio & lyrics...');
                setQueueItems((prev) =>
                  prev.map((q) =>
                    q.songId === item.songId
                      ? { ...q, progressPct: pct, stageLabel: msg }
                      : q
                  )
                );
              } else if (ev.type === 'error') {
                throw new Error(String(ev.error || 'AI synchronization failed for this track.'));
              } else if (ev.type === 'complete' && Array.isArray(ev.syncedLines)) {
                finishedSong = true;
                const syncedLines = ev.syncedLines as KaraokeLyricLine[];
                const scored = syncedLines.filter((l) => typeof l.confidenceScore === 'number');
                const avgConf =
                  scored.length > 0
                    ? scored.reduce((a, b) => a + Number(b.confidenceScore || 0), 0) /
                      scored.length
                    : 0.82;
                const normalizedPct = Math.round(avgConf <= 1 ? avgConf * 100 : avgConf);

                await adminSaveAiSyncedSongLyrics({
                  track: item.track,
                  syncedLines,
                  plainLyrics: syncedLines.map((l) => l.text).join('\n'),
                  wordSyncEnabled: batchWordSync,
                  avgConfidence: avgConf <= 1 ? avgConf : avgConf / 100,
                  preserveStatus: batchPreserveStatus,
                });

                const summaryObj = (ev.summary || {}) as {
                  alignedCount?: number;
                  totalLines?: number;
                };

                setQueueItems((prev) =>
                  prev.map((q) =>
                    q.songId === item.songId
                      ? {
                          ...q,
                          status: 'completed',
                          progressPct: 100,
                          stageLabel: `Synced (${normalizedPct}% avg confidence)`,
                          avgConfidence: normalizedPct,
                          alignedCount: summaryObj.alignedCount ?? syncedLines.length,
                          totalLines: summaryObj.totalLines ?? syncedLines.length,
                        }
                      : q
                  )
                );
              }
            }
          }
        } catch (err) {
          const isAbort =
            queueCancelledRef.current ||
            (err instanceof DOMException && err.name === 'AbortError');
          const msg = isAbort
            ? 'Cancelled by administrator.'
            : err instanceof Error
            ? err.message
            : 'Unexpected AI alignment failure.';

          setQueueItems((prev) =>
            prev.map((q) =>
              q.songId === item.songId
                ? {
                    ...q,
                    status: isAbort ? 'cancelled' : 'failed',
                    stageLabel: isAbort ? 'Cancelled' : 'Failed (batch continued)',
                    errorMessage: msg,
                  }
                : q
            )
          );

          if (!isAbort && latestRecord) {
            await adminSaveAiSyncedSongLyrics({
              track: item.track,
              syncedLines: latestRecord.syncedLyrics,
              plainLyrics: latestRecord.lyricsText || plainLyrics,
              wordSyncEnabled: Boolean(latestRecord.wordSyncEnabled),
              avgConfidence: latestRecord.aiSyncConfidenceAvg || 0,
              preserveStatus: true,
              syncError: msg,
            });
          }
        } finally {
          activeJobAbortRef.current = null;
          activeJobSongIdRef.current = null;
        }
      }
    } finally {
      setQueueRunning(false);
      setQueuePaused(false);
      queuePausedRef.current = false;
    }
  };

  const handleCancelBulkQueue = async () => {
    queueCancelledRef.current = true;
    queuePausedRef.current = false;
    setQueuePaused(false);
    const activeSongId = activeJobSongIdRef.current;
    activeJobAbortRef.current?.abort();

    if (activeSongId && firebaseUser) {
      try {
        const idToken = await firebaseUser.getIdToken();
        await fetch(resolveApiUrl('/api/admin/karaoke/cancel-job'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ songId: activeSongId }),
        });
      } catch {
        // non-blocking server abort signal
      }
    }

    setQueueItems((prev) =>
      prev.map((q) =>
        q.status === 'queued' || q.status === 'processing'
          ? { ...q, status: 'cancelled', stageLabel: 'Cancelled by administrator' }
          : q
      )
    );
    pushToast('Bulk AI Sync batch cancelled.', 'info');
  };

  // ============================================================================
  // CONFIGURATION SAVE / APPLY / RESET HANDLERS
  // ============================================================================
  const handleDurationUnitSwitch = (nextUnit: 'seconds' | 'minutes') => {
    setDurationUnit(nextUnit);
    if (nextUnit === 'minutes') {
      const mins = configDraft.maxDurationSec / 60;
      setDurationInputRaw(
        configDraft.maxDurationSec % 60 === 0 ? String(mins) : String(Number(mins.toFixed(2)))
      );
    } else {
      setDurationInputRaw(String(configDraft.maxDurationSec));
    }
  };

  const handleDurationValueChange = (rawVal: string) => {
    setDurationInputRaw(rawVal);
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const seconds =
      durationUnit === 'minutes'
        ? Math.max(30, Math.min(3600, Math.round(parsed * 60)))
        : Math.max(30, Math.min(3600, Math.round(parsed)));
    setConfigDraft((prev) => ({ ...prev, maxDurationSec: seconds }));
  };

  const handlePersistConfig = async (mode: 'save' | 'apply' | 'reset') => {
    if (mode === 'reset') {
      const ok = await requestConfirmation({
        title: 'Reset AI Sync Configuration to Platform Defaults?',
        message:
          'This restores default audio limits (25 MB, 600s / 10 min), rate quotas (12/hr, 40/day), free trial (2 runs), and moderation settings.',
        confirmLabel: 'Reset to Defaults',
        tone: 'warning',
      });
      if (!ok) return;
    }

    setSavingConfigMode(mode);
    try {
      const targetPayload = mode === 'reset' ? DEFAULT_KARAOKE_AI_CONFIG : configDraft;
      await saveKaraokeAiConfig(targetPayload, mode);
    } finally {
      setSavingConfigMode(null);
    }
  };

  // ============================================================================
  // TELEMETRY, ARTIST POLICY & HEALTH FETCHERS
  // ============================================================================
  const fetchMonitoringData = useCallback(async () => {
    if (!firebaseUser) return;
    setMonitoringLoading(true);
    try {
      const idToken = await firebaseUser.getIdToken();
      const resp = await fetch(resolveApiUrl('/api/admin/karaoke/monitoring'), {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (resp.ok) {
        const data = (await resp.json()) as AiSyncMonitoringSnapshot;
        setMonitoring(data);
      }
    } catch {
      pushToast('Unable to load AI Sync telemetry right now.', 'error');
    } finally {
      setMonitoringLoading(false);
    }
  }, [firebaseUser, pushToast]);

  const fetchHealthData = useCallback(async () => {
    if (!firebaseUser) return;
    setHealthLoading(true);
    try {
      const idToken = await firebaseUser.getIdToken();
      const resp = await fetch(resolveApiUrl('/api/admin/karaoke/health'), {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (resp.ok) {
        const data = (await resp.json()) as AiSystemHealthSnapshot;
        setHealth(data);
      }
    } catch {
      pushToast('Unable to load AI System Health diagnostics.', 'error');
    } finally {
      setHealthLoading(false);
    }
  }, [firebaseUser, pushToast]);

  useEffect(() => {
    if (subTab === 'telemetry') {
      void fetchMonitoringData();
    } else if (subTab === 'health') {
      void fetchHealthData();
    }
  }, [subTab, fetchMonitoringData, fetchHealthData]);

  const executeArtistPolicyAction = async (payload: {
    artistId: string;
    artistName: string;
    action: 'suspend' | 'restore' | 'grant_bonus' | 'set_limits' | 'reset_quota';
    suspendReason?: string;
    bonusDelta?: number;
    customHourlyLimit?: number | null;
    customDailyLimit?: number | null;
    resetFreeTrial?: boolean;
  }) => {
    if (!firebaseUser) return false;
    setPolicyBusyArtistId(payload.artistId);
    try {
      const idToken = await firebaseUser.getIdToken();
      const resp = await fetch(resolveApiUrl('/api/admin/karaoke/artist-policy'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        pushToast(String(err?.error || 'Failed to update artist AI policy.'), 'error');
        return false;
      }
      pushToast(`Updated AI Sync policy for ${payload.artistName}.`, 'success');
      await fetchMonitoringData();
      return true;
    } catch {
      pushToast('Network error updating artist AI policy.', 'error');
      return false;
    } finally {
      setPolicyBusyArtistId(null);
    }
  };

  const handleTestAiConnection = async () => {
    if (!firebaseUser) return;
    setTestingAiConnection(true);
    try {
      const idToken = await firebaseUser.getIdToken();
      const resp = await fetch(resolveApiUrl('/api/admin/karaoke/test-ai'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = await resp.json();
      if (data?.ok) {
        pushToast(String(data.test?.message || 'AI alignment engine connected.'), 'success');
      } else {
        pushToast(String(data?.test?.message || 'AI connection test failed.'), 'error');
      }
      await fetchHealthData();
    } catch {
      pushToast('Could not reach AI connection test endpoint.', 'error');
    } finally {
      setTestingAiConnection(false);
    }
  };

  // Merge telemetry artist rows with registered artists so admins can manage any artist
  const mergedArtistGovernanceRows: ArtistAiUsageSummaryRow[] = useMemo(() => {
    const byId = new Map<string, ArtistAiUsageSummaryRow>();
    for (const r of monitoring?.artistUsageRows || []) {
      byId.set(r.artistId, r);
    }
    for (const u of users) {
      if (u.role !== 'artist') continue;
      if (!byId.has(u.uid)) {
        byId.set(u.uid, {
          artistId: u.uid,
          artistName: u.displayName || 'Artist',
          hourlyUsed: 0,
          effectiveHourlyLimit: karaokeAiConfig.hourlyLimitEnabled
            ? karaokeAiConfig.hourlyLimit
            : null,
          dailyUsed: 0,
          effectiveDailyLimit: karaokeAiConfig.dailyLimitEnabled
            ? karaokeAiConfig.dailyLimit
            : null,
          totalRequests: 0,
          successfulRequests: 0,
          failedRequests: 0,
          coinsCharged: 0,
          coinsRefunded: 0,
          audioMinutesProcessed: 0,
          freeTrialUsed: 0,
          bonusRequestsRemaining: 0,
          suspended: false,
          customHourlyLimit: null,
          customDailyLimit: null,
          approachingLimit: false,
        });
      }
    }

    const q = artistSearch.trim().toLowerCase();
    return Array.from(byId.values())
      .filter((row) => {
        if (onlyApproachingLimits && !row.approachingLimit && !row.suspended) return false;
        if (q) {
          const hay = `${row.artistName} ${row.artistId}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.suspended !== b.suspended) return a.suspended ? -1 : 1;
        if (a.approachingLimit !== b.approachingLimit) return a.approachingLimit ? -1 : 1;
        if (a.totalRequests !== b.totalRequests) return b.totalRequests - a.totalRequests;
        return a.artistName.localeCompare(b.artistName);
      });
  }, [monitoring, users, karaokeAiConfig, artistSearch, onlyApproachingLimits]);

  // ============================================================================
  // FULL STUDIO INLINE OVERRIDE VIEW (FOR DIRECT ADMIN LINE/WORD/TAP EDITING)
  // ============================================================================
  if (studioOverrideSongId) {
    const targetTrack = tracks.find((t) => t.id === studioOverrideSongId);
    return (
      <div className="space-y-4">
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            isLight
              ? 'bg-white border-zinc-200 text-zinc-900'
              : 'bg-zinc-900 border-zinc-800 text-white'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setStudioOverrideSongId(null)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                isLight
                  ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-800'
                  : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-100'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Karaoke Control Panel</span>
            </button>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">
                Admin Full Studio Override{targetTrack ? ` · ${targetTrack.title}` : ''}
              </div>
              <div className="text-[11px] text-zinc-500 truncate">
                Tap-to-Sync, Manual Timestamps, Word Timing &amp; .LRC Import/Export (cloud snapshots preserved automatically)
              </div>
            </div>
          </div>
        </div>

        <KaraokeLyricsStudio initialSongId={studioOverrideSongId} />
      </div>
    );
  }

  const cardSurface = isLight
    ? 'bg-white border-zinc-200 text-zinc-900'
    : 'bg-zinc-900 border-zinc-800 text-zinc-100';
  const inputSurface = isLight
    ? 'bg-zinc-50 border-zinc-300 text-zinc-900 focus:border-amber-500'
    : 'bg-zinc-950 border-zinc-800 text-zinc-100 focus:border-amber-500';
  const mutedText = isLight ? 'text-zinc-600' : 'text-zinc-400';

  const queueCompletedCount = queueItems.filter(
    (q) => q.status === 'completed' || q.status === 'skipped'
  ).length;
  const queueOverallPct =
    queueItems.length > 0
      ? Math.round(
          queueItems.reduce((acc, q) => acc + (q.progressPct || 0), 0) / queueItems.length
        )
      : 0;

  return (
    <div className="space-y-5">
      {/* TOP WORKSPACE HEADER & NAVIGATION */}
      <div className={`rounded-xl border p-5 space-y-4 ${cardSurface}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                Karaoke Control Panel &amp; Bulk Lyrics Management
              </h2>
              {catalogStats.pending > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-400 border border-amber-500/30 text-xs font-semibold tabular-nums">
                  {catalogStats.pending} Pending Review
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${
                  karaokeAiConfig.chargeCoinsEnabled
                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                    : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                }`}
              >
                {karaokeAiConfig.chargeCoinsEnabled
                  ? `AI Sync: ${karaokeAiConfig.coinCost} KM Coins (${karaokeAiConfig.chargeMode.replace(/_/g, ' ')})`
                  : 'AI Sync: Free'}
              </span>
            </div>
            <p className={`text-xs sm:text-sm ${mutedText}`}>
              Govern AI synchronization limits, KM Coin pricing, bulk review workflows, immutable version snapshots, artist quotas, and Gemini alignment diagnostics.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                const firstTrack = catalogRows[0]?.songId || null;
                if (firstTrack) {
                  setStudioOverrideSongId(firstTrack);
                } else {
                  pushToast('No uploaded audio tracks found in catalog yet.', 'info');
                }
              }}
              className={`px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                isLight
                  ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-900'
                  : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-100'
              }`}
            >
              <Mic2 className="w-3.5 h-3.5 text-amber-400" />
              <span>Open Full Karaoke Studio</span>
            </button>
          </div>
        </div>

        {/* SUB-NAVIGATION TABS */}
        <div
          className={`flex items-center gap-1.5 overflow-x-auto pt-3 border-t ${
            isLight ? 'border-zinc-200' : 'border-zinc-800'
          }`}
        >
          {(
            [
              {
                id: 'catalog',
                label: 'Bulk Lyrics Catalog',
                badge: catalogStats.pending > 0 ? String(catalogStats.pending) : undefined,
                icon: <Layers className="w-3.5 h-3.5" />,
              },
              {
                id: 'queue',
                label: 'Bulk AI Sync Queue',
                badge: queueItems.length > 0 ? String(queueItems.length) : undefined,
                icon: <Wand2 className="w-3.5 h-3.5" />,
              },
              {
                id: 'config',
                label: 'AI Sync Configuration',
                icon: <Sliders className="w-3.5 h-3.5" />,
              },
              {
                id: 'telemetry',
                label: 'Usage & Artist Quotas',
                icon: <BarChart3 className="w-3.5 h-3.5" />,
              },
              {
                id: 'health',
                label: 'AI System Health',
                icon: <Server className="w-3.5 h-3.5" />,
              },
            ] as Array<{
              id: ControlPanelSubTab;
              label: string;
              badge?: string;
              icon: React.ReactNode;
            }>
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-zinc-950 border-amber-400 font-bold'
                    : isLight
                    ? 'bg-zinc-50 hover:bg-zinc-100 border-zinc-200 text-zinc-700'
                    : 'bg-zinc-950 hover:bg-zinc-800 border-zinc-800 text-zinc-300'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                      active
                        ? 'bg-zinc-950 text-amber-400'
                        : 'bg-amber-500/20 text-amber-400'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          SUB-TAB 1: BULK LYRICS CATALOG & MODERATION
         ===================================================================== */}
      {subTab === 'catalog' && (
        <div className="space-y-4">
          {/* KPI METRIC CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Catalog Tracks', val: catalogStats.total },
              { label: 'Pending Review', val: catalogStats.pending, highlight: catalogStats.pending > 0 },
              { label: 'Published Live', val: catalogStats.published },
              { label: 'Synced / Draft', val: catalogStats.syncedOrDraft },
              { label: 'Not Synced', val: catalogStats.notSynced },
              { label: 'AI-Aligned', val: catalogStats.aiSynced },
            ].map((kpi) => (
              <div key={kpi.label} className={`rounded-xl border p-3.5 ${cardSurface}`}>
                <div className={`text-[11px] font-medium ${mutedText}`}>{kpi.label}</div>
                <div
                  className={`mt-1 text-xl font-bold tabular-nums ${
                    kpi.highlight ? 'text-amber-400' : ''
                  }`}
                >
                  {kpi.val.toLocaleString()}
                </div>
              </div>
            ))}
          </div>

          {/* SEARCH & MULTI-DIMENSIONAL FILTERS */}
          <div className={`rounded-xl border p-4 space-y-3 ${cardSurface}`}>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search song title, artist, lyrics text, reviewer, or ID..."
                  className={`w-full pl-9 pr-3 py-2 rounded-lg border text-xs outline-none ${inputSurface}`}
                />
              </div>

              <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | LyricsSyncStatus)}
                  className={`px-2.5 py-2 rounded-lg border text-xs outline-none ${inputSurface}`}
                >
                  <option value="all">All Statuses</option>
                  <option value="pending_review">Pending Review</option>
                  <option value="published">Published</option>
                  <option value="synced">Synced</option>
                  <option value="draft">Draft</option>
                  <option value="rejected">Needs Correction</option>
                  <option value="not_synced">Not Synced</option>
                </select>

                <select
                  value={methodFilter}
                  onChange={(e) => setMethodFilter(e.target.value as 'all' | LyricsSyncMethod)}
                  className={`px-2.5 py-2 rounded-lg border text-xs outline-none ${inputSurface}`}
                >
                  <option value="all">All Sync Methods</option>
                  <option value="ai">AI Assisted</option>
                  <option value="word">Word Karaoke</option>
                  <option value="tap">Tap-to-Sync</option>
                  <option value="manual">Manual Timestamp</option>
                </select>

                <select
                  value={confidenceFilter}
                  onChange={(e) =>
                    setConfidenceFilter(e.target.value as 'all' | LyricConfidenceLevel)
                  }
                  className={`px-2.5 py-2 rounded-lg border text-xs outline-none ${inputSurface}`}
                >
                  <option value="all">Any Confidence</option>
                  <option value="high">High (&ge;80%)</option>
                  <option value="medium">Medium (55–79%)</option>
                  <option value="low">Low (&lt;55%)</option>
                </select>

                <select
                  value={manualEditsFilter}
                  onChange={(e) =>
                    setManualEditsFilter(e.target.value as 'all' | 'edited' | 'unedited')
                  }
                  className={`px-2.5 py-2 rounded-lg border text-xs outline-none ${inputSurface}`}
                >
                  <option value="all">Manual Edits: Any</option>
                  <option value="edited">Manually Locked</option>
                  <option value="unedited">No Manual Edits</option>
                </select>

                <select
                  value={reviewerFilter}
                  onChange={(e) => setReviewerFilter(e.target.value)}
                  className={`px-2.5 py-2 rounded-lg border text-xs outline-none ${inputSurface}`}
                >
                  <option value="all">All Reviewers</option>
                  <option value="unassigned">Unassigned</option>
                  {availableReviewers.map((rev) => (
                    <option key={rev.uid} value={rev.uid}>
                      {rev.name}
                    </option>
                  ))}
                </select>

                <select
                  value={visibilityFilter}
                  onChange={(e) =>
                    setVisibilityFilter(e.target.value as 'all' | SongLyricsVisibility)
                  }
                  className={`px-2.5 py-2 rounded-lg border text-xs outline-none ${inputSurface}`}
                >
                  <option value="all">All Visibility</option>
                  <option value="public">Public</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="hidden">Hidden</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  className={`px-2.5 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    isLight
                      ? 'bg-zinc-100 border-zinc-300 text-zinc-800'
                      : 'bg-zinc-800 border-zinc-700 text-zinc-200'
                  }`}
                >
                  {allFilteredSelected ? (
                    <CheckSquare className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Square className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {allFilteredSelected
                      ? `Deselect Filtered (${filteredRows.length})`
                      : `Select All Filtered (${filteredRows.length})`}
                  </span>
                </button>

                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={errorOnlyFilter}
                    onChange={(e) => setErrorOnlyFilter(e.target.checked)}
                    className="rounded accent-amber-500"
                  />
                  <span className={mutedText}>
                    Only songs with AI sync errors ({catalogStats.errorCount})
                  </span>
                </label>
              </div>

              <div className={`tabular-nums ${mutedText}`}>
                Showing <strong className="font-bold">{filteredRows.length}</strong> of{' '}
                {catalogRows.length} tracks
                {selectedSongIds.size > 0 && (
                  <span className="ml-2 text-amber-400 font-bold">
                    · {selectedSongIds.size} selected
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* BULK ACTION BAR WHEN SONGS ARE SELECTED */}
          {selectedSongIds.size > 0 && (
            <div
              className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                isLight
                  ? 'bg-amber-50/90 border-amber-300 text-zinc-900'
                  : 'bg-zinc-900 border-amber-500/40 text-zinc-100'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-amber-500 text-zinc-950 text-xs font-bold tabular-nums">
                  {selectedSongIds.size} Selected
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSongIds(new Set())}
                  className="text-xs underline text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  Clear
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void runDirectBulkAction(Array.from(selectedSongIds), 'approve')
                  }
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Approve</span>
                </button>

                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void runDirectBulkAction(Array.from(selectedSongIds), 'publish')
                  }
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Publish Live</span>
                </button>

                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void runDirectBulkAction(Array.from(selectedSongIds), 'unpublish')
                  }
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <span>Unpublish</span>
                </button>

                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => {
                    const ids = Array.from(selectedSongIds);
                    setCorrectionModal({
                      songIds: ids,
                      mode: 'send_for_correction',
                      sharedReason:
                        'Please review uncertain chorus timestamps and re-verify alignment with vocal entry.',
                      usePerSongNotes: false,
                      perSongReasons: {},
                    });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Send for Correction</span>
                </button>

                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => {
                    const ids = Array.from(selectedSongIds);
                    const defaultRev = availableReviewers[0] || {
                      uid: currentProfile?.uid || '',
                      name: currentProfile?.displayName || 'Admin',
                    };
                    setReviewerModal({
                      songIds: ids,
                      reviewerId: defaultRev.uid,
                      reviewerName: defaultRev.name,
                    });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Assign Reviewer</span>
                </button>

                <select
                  defaultValue=""
                  disabled={bulkBusy}
                  onChange={(e) => {
                    const val = e.target.value as SongLyricsVisibility | '';
                    if (!val) return;
                    void handleBulkVisibility(Array.from(selectedSongIds), val);
                    e.currentTarget.value = '';
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-100 text-xs font-semibold cursor-pointer"
                >
                  <option value="" disabled>
                    Set Visibility...
                  </option>
                  <option value="public">Public</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="hidden">Hidden</option>
                </select>

                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => enqueueSongsForBulkAiSync(Array.from(selectedSongIds), true)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Queue Bulk AI Sync</span>
                </button>

                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => handleExportLrcSelection(Array.from(selectedSongIds))}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export .LRC</span>
                </button>

                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void runDirectBulkAction(Array.from(selectedSongIds), 'delete')
                  }
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Safe Delete</span>
                </button>
              </div>
            </div>
          )}

          {/* CATALOG TABLE */}
          <div className={`rounded-xl border overflow-hidden ${cardSurface}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={`border-b text-[11px] font-semibold uppercase tracking-wider ${
                      isLight
                        ? 'bg-zinc-50 border-zinc-200 text-zinc-600'
                        : 'bg-zinc-950/70 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <th className="py-3 px-3 w-9">
                      <input
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAllFiltered}
                        className="rounded accent-amber-500 cursor-pointer"
                      />
                    </th>
                    <th className="py-3 px-3">Song &amp; Artist</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Sync Method</th>
                    <th className="py-3 px-3">Confidence</th>
                    <th className="py-3 px-3">Visibility &amp; Reviewer</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody
                  className={`divide-y ${
                    isLight ? 'divide-zinc-200' : 'divide-zinc-800/80'
                  }`}
                >
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={`py-10 text-center ${mutedText}`}>
                        No catalog songs match the current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const badge = statusBadgeStyle(row.effectiveStatus, isLight);
                      const checked = selectedSongIds.has(row.songId);
                      const lineCount = row.record?.syncedLyrics?.length || 0;
                      return (
                        <tr
                          key={row.songId}
                          className={`transition ${
                            checked
                              ? isLight
                                ? 'bg-amber-50/60'
                                : 'bg-amber-500/5'
                              : isLight
                              ? 'hover:bg-zinc-50'
                              : 'hover:bg-zinc-800/40'
                          }`}
                        >
                          <td className="py-3 px-3 align-middle">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSelectRow(row.songId)}
                              className="rounded accent-amber-500 cursor-pointer"
                            />
                          </td>

                          <td className="py-3 px-3 align-middle">
                            <div className="flex items-center gap-3 min-w-[210px]">
                              {row.track.coverUrl ? (
                                <ResilientImage
                                  src={row.track.coverUrl}
                                  fallbackSrc={row.track.originalCoverUrl}
                                  storagePath={row.track.coverStoragePath}
                                  kind={row.track.mediaType === 'video' ? 'video' : 'cover'}
                                  alt={row.track.title}
                                  className="w-10 h-10 rounded-lg object-cover shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-zinc-800 flex items-center justify-center text-amber-400 shrink-0">
                                  <Music className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-bold truncate max-w-[220px]">
                                  {row.track.title}
                                </div>
                                <div className={`text-[11px] truncate max-w-[220px] ${mutedText}`}>
                                  {row.track.artistName} ·{' '}
                                  <span className="tabular-nums">
                                    {row.track.duration || '0:00'}
                                  </span>
                                  {lineCount > 0 ? (
                                    <span className="tabular-nums"> · {lineCount} lines</span>
                                  ) : row.hasLyricsText ? (
                                    <span> · Plain text ready</span>
                                  ) : (
                                    <span> · No lyrics text</span>
                                  )}
                                </div>
                                {row.record?.lastAiSyncError && (
                                  <div className="mt-0.5 text-[10px] text-rose-400 truncate max-w-[240px]">
                                    AI Error: {row.record.lastAiSyncError}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 align-middle">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${badge.cls}`}
                              >
                                {badge.label}
                              </span>
                              {row.record?.version && (
                                <span className={`text-[10px] tabular-nums ${mutedText}`}>
                                  v{row.record.version}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 align-middle">
                            {row.record ? (
                              <div className="space-y-0.5">
                                <div className="font-semibold capitalize">
                                  {row.record.synchronizationMethod === 'ai'
                                    ? 'AI Alignment'
                                    : row.record.synchronizationMethod === 'word'
                                    ? 'Word Karaoke'
                                    : row.record.synchronizationMethod}
                                </div>
                                <div className="flex items-center gap-1.5 text-[10px]">
                                  {row.record.wordSyncEnabled && (
                                    <span className="text-emerald-400 font-semibold">
                                      Word-level
                                    </span>
                                  )}
                                  {row.hasManualEdits && (
                                    <span className="inline-flex items-center gap-0.5 text-amber-400 font-semibold">
                                      <Lock className="w-2.5 h-2.5" /> Edited
                                    </span>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <span className={mutedText}>—</span>
                            )}
                          </td>

                          <td className="py-3 px-3 align-middle tabular-nums">
                            {row.confidencePct !== null ? (
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                  row.confidenceBucket === 'high'
                                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                    : row.confidenceBucket === 'medium'
                                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                    : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                                }`}
                              >
                                {row.confidencePct}% ({row.confidenceBucket})
                              </span>
                            ) : (
                              <span className={mutedText}>—</span>
                            )}
                          </td>

                          <td className="py-3 px-3 align-middle">
                            <div className="space-y-0.5">
                              <div className="text-[11px] font-semibold capitalize">
                                {row.visibility}
                              </div>
                              <div className={`text-[10px] truncate max-w-[140px] ${mutedText}`}>
                                {row.record?.assignedReviewerName
                                  ? `Reviewer: ${row.record.assignedReviewerName}`
                                  : 'Unassigned'}
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 align-middle text-right">
                            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                              {row.record && row.record.syncedLyrics.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAuditionNote('');
                                    setAuditionNoteError(false);
                                    setAuditionRowId(row.songId);
                                  }}
                                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                                    row.effectiveStatus === 'pending_review'
                                      ? 'bg-amber-500 hover:bg-amber-400 border-amber-400 text-zinc-950 font-bold'
                                      : isLight
                                      ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-900'
                                      : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-100'
                                  }`}
                                >
                                  <Eye
                                    className={`w-3 h-3 ${
                                      row.effectiveStatus === 'pending_review'
                                        ? 'text-zinc-950'
                                        : 'text-emerald-400'
                                    }`}
                                  />
                                  <span>
                                    {row.effectiveStatus === 'pending_review'
                                      ? 'Review Request'
                                      : 'Audition'}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setStudioOverrideSongId(row.songId)}
                                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                                  isLight
                                    ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-900'
                                    : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-100'
                                }`}
                              >
                                <Mic2 className="w-3 h-3 text-amber-400" />
                                <span>Studio</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => enqueueSongsForBulkAiSync([row.songId], true)}
                                title="Queue song for AI Sync"
                                className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-400 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Wand2 className="w-3 h-3" />
                                <span>AI Sync</span>
                              </button>

                              {row.record && (
                                <button
                                  type="button"
                                  onClick={() => void openVersionModal(row.songId)}
                                  title="View Cloud Version History & Restore"
                                  className={`p-1.5 rounded-lg border cursor-pointer ${
                                    isLight
                                      ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-700'
                                      : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-300'
                                  }`}
                                >
                                  <History className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 2: BULK AI SYNC QUEUE RUNNER
         ===================================================================== */}
      {subTab === 'queue' && (
        <div className="space-y-4">
          <div className={`rounded-xl border p-5 space-y-4 ${cardSurface}`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold">Sequential Bulk AI Synchronization Queue</h3>
                <p className={`text-xs ${mutedText}`}>
                  Runs genuine Gemini acoustic alignment sequentially per song. Individual track errors are logged without stopping the remaining batch, and previously published lyrics are snapshotted before any update.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={queueRunning}
                  onClick={() => {
                    const eligibleIds = catalogRows
                      .filter(
                        (r) =>
                          r.hasLyricsText &&
                          (r.effectiveStatus === 'not_synced' || r.effectiveStatus === 'draft')
                      )
                      .map((r) => r.songId);
                    if (eligibleIds.length === 0) {
                      pushToast(
                        'No unsynced/draft tracks with plain lyrics found. Select songs from Catalog.',
                        'info'
                      );
                      return;
                    }
                    enqueueSongsForBulkAiSync(eligibleIds, false);
                  }}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                    isLight
                      ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-800'
                      : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Unsynced Tracks with Lyrics</span>
                </button>

                {!queueRunning ? (
                  <button
                    type="button"
                    disabled={queueItems.filter((q) => q.status === 'queued').length === 0}
                    onClick={() => void runBulkQueue()}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>
                      Start Batch ({queueItems.filter((q) => q.status === 'queued').length})
                    </span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const nextPaused = !queuePaused;
                        queuePausedRef.current = nextPaused;
                        setQueuePaused(nextPaused);
                      }}
                      className="px-3.5 py-2 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {queuePaused ? (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>Resume Batch</span>
                        </>
                      ) : (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause After Current</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCancelBulkQueue()}
                      className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Batch</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* BATCH OPTIONS */}
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-3 border-t text-xs ${
                isLight ? 'border-zinc-200' : 'border-zinc-800'
              }`}
            >
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={batchWordSync}
                  disabled={queueRunning}
                  onChange={(e) => setBatchWordSync(e.target.checked)}
                  className="rounded accent-amber-500"
                />
                <span>Word-level karaoke timing</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={batchPreserveManual}
                  disabled={queueRunning}
                  onChange={(e) => setBatchPreserveManual(e.target.checked)}
                  className="rounded accent-amber-500"
                />
                <span>Preserve manual line locks</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={batchSkipPublished}
                  disabled={queueRunning}
                  onChange={(e) => setBatchSkipPublished(e.target.checked)}
                  className="rounded accent-amber-500"
                />
                <span>Skip already-published songs</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={batchPreserveStatus}
                  disabled={queueRunning}
                  onChange={(e) => setBatchPreserveStatus(e.target.checked)}
                  className="rounded accent-amber-500"
                />
                <span>Keep existing review status</span>
              </label>

              <div className="flex items-center gap-2">
                <span className={mutedText}>Language:</span>
                <input
                  type="text"
                  value={batchLanguage}
                  disabled={queueRunning}
                  onChange={(e) => setBatchLanguage(e.target.value)}
                  className={`px-2.5 py-1 rounded border text-xs w-full ${inputSurface}`}
                />
              </div>
            </div>

            {/* LIVE BATCH PROGRESS BAR */}
            {queueItems.length > 0 && (
              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-semibold">
                    Batch Progress: {queueCompletedCount} / {queueItems.length} processed
                  </span>
                  <span className="font-mono font-bold text-amber-400">{queueOverallPct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-all duration-300"
                    style={{ width: `${queueOverallPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* QUEUE ITEMS LIST */}
          <div className={`rounded-xl border overflow-hidden ${cardSurface}`}>
            <div
              className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                isLight ? 'border-zinc-200 bg-zinc-50' : 'border-zinc-800 bg-zinc-950/60'
              }`}
            >
              <span className="text-xs font-bold tabular-nums">
                Queued Songs ({queueItems.length})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={
                    queueRunning ||
                    !queueItems.some((q) => q.status === 'failed' || q.status === 'cancelled')
                  }
                  onClick={() =>
                    setQueueItems((prev) =>
                      prev.map((q) =>
                        q.status === 'failed' || q.status === 'cancelled'
                          ? {
                              ...q,
                              status: 'queued',
                              progressPct: 0,
                              stageLabel: 'Re-queued for retry',
                              errorMessage: undefined,
                            }
                          : q
                      )
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                >
                  Retry Failed / Cancelled
                </button>
                <button
                  type="button"
                  disabled={queueRunning || queueItems.length === 0}
                  onClick={() => setQueueItems([])}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                >
                  Clear Queue
                </button>
              </div>
            </div>

            {queueItems.length === 0 ? (
              <div className={`p-10 text-center text-xs ${mutedText}`}>
                Queue is empty. Select tracks in <strong>Bulk Lyrics Catalog</strong> and click{' '}
                <strong>Queue Bulk AI Sync</strong>, or click{' '}
                <strong>Add Unsynced Tracks with Lyrics</strong> above.
              </div>
            ) : (
              <div className={`divide-y ${isLight ? 'divide-zinc-200' : 'divide-zinc-800'}`}>
                {queueItems.map((item) => (
                  <div
                    key={item.songId}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold truncate">{item.track.title}</span>
                        <span className={mutedText}>· {item.artistName}</span>
                      </div>
                      <div className={`text-[11px] ${mutedText}`}>{item.stageLabel}</div>
                      {item.errorMessage && (
                        <div className="text-[11px] text-rose-400">{item.errorMessage}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-xs font-bold tabular-nums w-12 text-right">
                        {item.progressPct}%
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold capitalize min-w-[92px] text-center ${
                          item.status === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : item.status === 'processing'
                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                            : item.status === 'failed'
                            ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                            : 'bg-zinc-800 text-zinc-300 border-zinc-700'
                        }`}
                      >
                        {item.status}
                      </span>
                      {!queueRunning && (
                        <button
                          type="button"
                          onClick={() =>
                            setQueueItems((prev) => prev.filter((q) => q.songId !== item.songId))
                          }
                          className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 3: AI SYNC CONFIGURATION & KM COIN PRICING
         ===================================================================== */}
      {subTab === 'config' && (
        <div className="space-y-4">
          <div className={`rounded-xl border p-5 space-y-6 ${cardSurface}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4 border-zinc-800/60">
              <div>
                <h3 className="text-base font-bold">
                  Karaoke Control Panel &rarr; AI Sync Configuration
                </h3>
                <p className={`text-xs ${mutedText}`}>
                  Configure file limits, song duration caps, artist hourly/daily quotas, KM Coin pricing, free trials, automatic refunds, and moderation workflow.
                </p>
              </div>
              {karaokeAiConfig.updatedAtIso && (
                <div className={`text-[11px] tabular-nums ${mutedText}`}>
                  Last saved by <strong>{karaokeAiConfig.updatedByName || 'Admin'}</strong> ·{' '}
                  {new Date(karaokeAiConfig.updatedAtIso).toLocaleString()}
                </div>
              )}
            </div>

            {/* SECTION A: AUDIO & RATE LIMITS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. AI_SYNC_MAX_AUDIO_MB */}
              <div
                className={`rounded-xl border p-4 space-y-2 ${
                  isLight ? 'border-zinc-200 bg-zinc-50/60' : 'border-zinc-800 bg-zinc-950/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold">1. AI_SYNC_MAX_AUDIO_MB</label>
                  <span className="font-mono text-xs text-amber-400 font-bold tabular-nums">
                    {configDraft.maxAudioMb} MB
                  </span>
                </div>
                <p className={`text-[11px] ${mutedText}`}>
                  Maximum permitted audio file size in megabytes accepted by AI synchronization.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={1}
                    max={250}
                    step={1}
                    value={configDraft.maxAudioMb}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        maxAudioMb: Math.max(1, Math.min(250, Number(e.target.value) || 1)),
                      }))
                    }
                    className={`w-32 px-3 py-2 rounded-lg border text-xs font-mono tabular-nums ${inputSurface}`}
                  />
                  <span className={`text-xs font-semibold ${mutedText}`}>MB maximum</span>
                </div>
              </div>

              {/* 2. AI_SYNC_MAX_DURATION_SEC */}
              <div
                className={`rounded-xl border p-4 space-y-2 ${
                  isLight ? 'border-zinc-200 bg-zinc-50/60' : 'border-zinc-800 bg-zinc-950/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold">2. AI_SYNC_MAX_DURATION_SEC</label>
                  <span className="font-mono text-xs text-amber-400 font-bold tabular-nums">
                    {configDraft.maxDurationSec}s (
                    {Number((configDraft.maxDurationSec / 60).toFixed(2))} min)
                  </span>
                </div>
                <p className={`text-[11px] ${mutedText}`}>
                  Enter in seconds or minutes. Minutes convert automatically into seconds (e.g. 8 minutes = 480 seconds).
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={durationUnit === 'minutes' ? 0.5 : 30}
                    max={durationUnit === 'minutes' ? 60 : 3600}
                    step={durationUnit === 'minutes' ? 0.5 : 10}
                    value={durationInputRaw}
                    onChange={(e) => handleDurationValueChange(e.target.value)}
                    className={`w-32 px-3 py-2 rounded-lg border text-xs font-mono tabular-nums ${inputSurface}`}
                  />
                  <div className="inline-flex rounded-lg border border-zinc-700 overflow-hidden text-xs">
                    <button
                      type="button"
                      onClick={() => handleDurationUnitSwitch('minutes')}
                      className={`px-3 py-2 font-semibold cursor-pointer ${
                        durationUnit === 'minutes'
                          ? 'bg-amber-500 text-zinc-950 font-bold'
                          : 'bg-zinc-900 text-zinc-300'
                      }`}
                    >
                      Minutes
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDurationUnitSwitch('seconds')}
                      className={`px-3 py-2 font-semibold cursor-pointer ${
                        durationUnit === 'seconds'
                          ? 'bg-amber-500 text-zinc-950 font-bold'
                          : 'bg-zinc-900 text-zinc-300'
                      }`}
                    >
                      Seconds
                    </button>
                  </div>
                </div>
              </div>

              {/* 3. AI_SYNC_HOURLY_LIMIT */}
              <div
                className={`rounded-xl border p-4 space-y-2 ${
                  isLight ? 'border-zinc-200 bg-zinc-50/60' : 'border-zinc-800 bg-zinc-950/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold">3. AI_SYNC_HOURLY_LIMIT</label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={configDraft.hourlyLimitEnabled}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          hourlyLimitEnabled: e.target.checked,
                        }))
                      }
                      className="rounded accent-amber-500"
                    />
                    <span>{configDraft.hourlyLimitEnabled ? 'Limit Enabled' : 'Unlimited'}</span>
                  </label>
                </div>
                <p className={`text-[11px] ${mutedText}`}>
                  Maximum AI synchronization requests permitted per artist per rolling hour.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    disabled={!configDraft.hourlyLimitEnabled}
                    value={configDraft.hourlyLimit}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        hourlyLimit: Math.max(1, Math.min(1000, Number(e.target.value) || 1)),
                      }))
                    }
                    className={`w-32 px-3 py-2 rounded-lg border text-xs font-mono tabular-nums disabled:opacity-40 ${inputSurface}`}
                  />
                  <span className={`text-xs ${mutedText}`}>requests / artist / hour</span>
                </div>
              </div>

              {/* 4. AI_SYNC_DAILY_LIMIT */}
              <div
                className={`rounded-xl border p-4 space-y-2 ${
                  isLight ? 'border-zinc-200 bg-zinc-50/60' : 'border-zinc-800 bg-zinc-950/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold">4. AI_SYNC_DAILY_LIMIT</label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={configDraft.dailyLimitEnabled}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          dailyLimitEnabled: e.target.checked,
                        }))
                      }
                      className="rounded accent-amber-500"
                    />
                    <span>{configDraft.dailyLimitEnabled ? 'Limit Enabled' : 'Unlimited'}</span>
                  </label>
                </div>
                <p className={`text-[11px] ${mutedText}`}>
                  Maximum AI synchronization requests permitted per artist per 24-hour window.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    disabled={!configDraft.dailyLimitEnabled}
                    value={configDraft.dailyLimit}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        dailyLimit: Math.max(1, Math.min(5000, Number(e.target.value) || 1)),
                      }))
                    }
                    className={`w-32 px-3 py-2 rounded-lg border text-xs font-mono tabular-nums disabled:opacity-40 ${inputSurface}`}
                  />
                  <span className={`text-xs ${mutedText}`}>requests / artist / day</span>
                </div>
              </div>
            </div>

            {/* SECTION B: KM COIN PRICING, TRIALS, REFUNDS & APPROVAL GOVERNANCE */}
            <div
              className={`rounded-xl border p-4 space-y-4 ${
                isLight ? 'border-zinc-200 bg-zinc-50/60' : 'border-zinc-800 bg-zinc-950/50'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800/60">
                <div>
                  <div className="text-xs font-bold">
                    5. AI_SYNC_CHARGE_COINS_ENABLED (KM Coin Billing Switch)
                  </div>
                  <div className={`text-[11px] ${mutedText}`}>
                    OFF = AI synchronization is free for artists. ON = Deducts KM Coins according to the pricing rules below.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setConfigDraft((prev) => ({
                      ...prev,
                      chargeCoinsEnabled: !prev.chargeCoinsEnabled,
                    }))
                  }
                  className={`px-4 py-2 rounded-lg border text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                    configDraft.chargeCoinsEnabled
                      ? 'bg-amber-500 text-zinc-950 border-amber-400'
                      : 'bg-zinc-800 text-zinc-200 border-zinc-700'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>
                    {configDraft.chargeCoinsEnabled
                      ? 'ON · Charging KM Coins'
                      : 'OFF · Free AI Sync'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold block">AI_SYNC_COIN_COST</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      step={1}
                      value={configDraft.coinCost}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          coinCost: Math.max(0, Math.min(10000, Number(e.target.value) || 0)),
                        }))
                      }
                      className={`w-28 px-3 py-2 rounded-lg border text-xs font-mono tabular-nums ${inputSurface}`}
                    />
                    <span className="text-xs font-mono tabular-nums text-amber-400 font-semibold">
                      &asymp; {formatNairaFromCoins(configDraft.coinCost, nairaPerCoin)}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold block">AI_SYNC_CHARGE_MODE</label>
                  <select
                    value={configDraft.chargeMode}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        chargeMode: e.target.value as KaraokeChargeMode,
                      }))
                    }
                    className={`w-full px-3 py-2 rounded-lg border text-xs ${inputSurface}`}
                  >
                    <option value="per_successful_sync">Per Successful Synchronization</option>
                    <option value="per_request">Per Request</option>
                    <option value="per_song">Per Song (Re-syncs on same song free)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold block">
                    AI_SYNC_FREE_TRIAL_LIMIT (per artist)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={configDraft.freeTrialEnabled}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          freeTrialEnabled: e.target.checked,
                        }))
                      }
                      className="rounded accent-amber-500"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      disabled={!configDraft.freeTrialEnabled}
                      value={configDraft.freeTrialLimit}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          freeTrialLimit: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                        }))
                      }
                      className={`w-24 px-3 py-2 rounded-lg border text-xs font-mono tabular-nums disabled:opacity-40 ${inputSurface}`}
                    />
                    <span className={`text-xs ${mutedText}`}>free runs</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <label
                  className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer ${
                    isLight ? 'border-zinc-200 bg-white' : 'border-zinc-800 bg-zinc-900'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={configDraft.freeForVerifiedArtists}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        freeForVerifiedArtists: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded accent-amber-500"
                  />
                  <div>
                    <div className="text-xs font-bold">AI_SYNC_FREE_FOR_VERIFIED_ARTISTS</div>
                    <div className={`text-[11px] ${mutedText}`}>
                      Verified artists bypass KM Coin AI Sync charges automatically.
                    </div>
                  </div>
                </label>

                <label
                  className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer ${
                    isLight ? 'border-zinc-200 bg-white' : 'border-zinc-800 bg-zinc-900'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={configDraft.failedRequestRefund}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        failedRequestRefund: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded accent-amber-500"
                  />
                  <div>
                    <div className="text-xs font-bold">AI_SYNC_FAILED_REQUEST_REFUND</div>
                    <div className={`text-[11px] ${mutedText}`}>
                      Automatically refund deducted KM Coins if AI alignment fails.
                    </div>
                  </div>
                </label>

                <label
                  className={`p-3 rounded-lg border flex items-start gap-2.5 cursor-pointer ${
                    isLight ? 'border-zinc-200 bg-white' : 'border-zinc-800 bg-zinc-900'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={configDraft.requireApproval}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        requireApproval: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded accent-amber-500"
                  />
                  <div>
                    <div className="text-xs font-bold">AI_SYNC_REQUIRE_APPROVAL</div>
                    <div className={`text-[11px] ${mutedText}`}>
                      {configDraft.requireApproval
                        ? 'Artist submissions enter Pending Review before going live.'
                        : 'Artist submissions publish directly to listeners.'}
                    </div>
                  </div>
                </label>
              </div>
            </div>

            {/* ACTION BAR */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={savingConfigMode !== null}
                onClick={() => void handlePersistConfig('reset')}
                className={`px-3.5 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  isLight
                    ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-800'
                    : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Defaults</span>
              </button>

              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  disabled={savingConfigMode !== null}
                  onClick={() => void handlePersistConfig('save')}
                  className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {savingConfigMode === 'save' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>Save Configuration</span>
                </button>

                <button
                  type="button"
                  disabled={savingConfigMode !== null}
                  onClick={() => void handlePersistConfig('apply')}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {savingConfigMode === 'apply' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Zap className="w-3.5 h-3.5" />
                  )}
                  <span>Apply Live Immediately</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 4: USAGE TELEMETRY & PER-ARTIST GOVERNANCE
         ===================================================================== */}
      {subTab === 'telemetry' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold">Real-Time AI Sync Telemetry &amp; Artist Governance</h3>
            <button
              type="button"
              disabled={monitoringLoading}
              onClick={() => void fetchMonitoringData()}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${monitoringLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Telemetry</span>
            </button>
          </div>

          {/* KPI STRIP */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className={`rounded-xl border p-3.5 ${cardSurface}`}>
              <div className={`text-[11px] ${mutedText}`}>Total Requests</div>
              <div className="mt-1 text-lg font-bold tabular-nums">
                {monitoring?.totalRequests ?? 0}
              </div>
              <div className="text-[10px] text-emerald-400 tabular-nums">
                {monitoring?.successfulRequests ?? 0} ok · {monitoring?.failedRequests ?? 0} failed
              </div>
            </div>

            <div className={`rounded-xl border p-3.5 ${cardSurface}`}>
              <div className={`text-[11px] ${mutedText}`}>Audio Processed</div>
              <div className="mt-1 text-lg font-bold tabular-nums">
                {monitoring?.totalAudioMinutesProcessed ?? 0} min
              </div>
              <div className={`text-[10px] tabular-nums ${mutedText}`}>
                Active jobs: {monitoring?.activeProcessingJobs ?? 0}
              </div>
            </div>

            <div className={`rounded-xl border p-3.5 ${cardSurface}`}>
              <div className={`text-[11px] ${mutedText}`}>Avg Processing</div>
              <div className="mt-1 text-lg font-bold tabular-nums">
                {monitoring?.avgProcessingTimeMs
                  ? `${(monitoring.avgProcessingTimeMs / 1000).toFixed(1)}s`
                  : '0.0s'}
              </div>
              <div className={`text-[10px] ${mutedText}`}>
                Model: {monitoring?.aiModelName || 'gemini-3.8-flash'}
              </div>
            </div>

            <div className={`rounded-xl border p-3.5 ${cardSurface}`}>
              <div className={`text-[11px] ${mutedText}`}>KM Coins Charged</div>
              <div className="mt-1 text-lg font-bold tabular-nums text-amber-400">
                {monitoring?.totalCoinsCharged ?? 0}
              </div>
              <div className={`text-[10px] tabular-nums ${mutedText}`}>
                Refunded: {monitoring?.totalCoinsRefunded ?? 0} coins
              </div>
            </div>

            <div className={`rounded-xl border p-3.5 ${cardSurface}`}>
              <div className={`text-[11px] ${mutedText}`}>API Cost (Estimated)</div>
              <div className="mt-1 text-lg font-bold tabular-nums">
                ${(monitoring?.estimatedApiCostUsd ?? 0).toFixed(4)}
              </div>
              <div className={`text-[10px] tabular-nums ${mutedText}`}>
                {monitoring?.totalApiCalls ?? 0} Gemini calls (Estimated)
              </div>
            </div>

            <div className={`rounded-xl border p-3.5 ${cardSurface}`}>
              <div className={`text-[11px] ${mutedText}`}>Near Rate Limit</div>
              <div className="mt-1 text-lg font-bold tabular-nums">
                {monitoring?.artistsApproachingLimits?.length ?? 0}
              </div>
              <div className={`text-[10px] ${mutedText}`}>Artists &ge;75% quota</div>
            </div>
          </div>

          {/* PERIOD BREAKDOWN TABLE */}
          <div className={`rounded-xl border p-4 space-y-3 ${cardSurface}`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs font-bold">Period Usage Breakdown</div>
              <div className="inline-flex rounded-lg border border-zinc-700 overflow-hidden text-xs">
                {(['daily', 'weekly', 'monthly'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriodView(p)}
                    className={`px-3 py-1.5 capitalize font-semibold cursor-pointer ${
                      periodView === p
                        ? 'bg-amber-500 text-zinc-950 font-bold'
                        : 'bg-zinc-900 text-zinc-300'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse tabular-nums">
                <thead>
                  <tr
                    className={`border-b text-[11px] uppercase ${
                      isLight ? 'border-zinc-200 text-zinc-500' : 'border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <th className="py-2 pr-3">Period</th>
                    <th className="py-2 px-3">Requests</th>
                    <th className="py-2 px-3">Success / Fail</th>
                    <th className="py-2 px-3">Audio Min</th>
                    <th className="py-2 px-3">Coins Charged / Refunded</th>
                    <th className="py-2 px-3">Est. API Cost</th>
                    <th className="py-2 pl-3 text-right">Avg Time</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-zinc-200' : 'divide-zinc-800'}`}>
                  {(() => {
                    const list =
                      periodView === 'daily'
                        ? monitoring?.dailyBreakdown || []
                        : periodView === 'weekly'
                        ? monitoring?.weeklyBreakdown || []
                        : monitoring?.monthlyBreakdown || [];
                    if (list.length === 0) {
                      return (
                        <tr>
                          <td colSpan={7} className={`py-6 text-center ${mutedText}`}>
                            No AI synchronization requests recorded in this period yet.
                          </td>
                        </tr>
                      );
                    }
                    return list.map((b) => (
                      <tr key={b.periodLabel}>
                        <td className="py-2 pr-3 font-mono font-semibold">{b.periodLabel}</td>
                        <td className="py-2 px-3 font-bold">{b.totalRequests}</td>
                        <td className="py-2 px-3">
                          <span className="text-emerald-400">{b.successfulRequests}</span> /{' '}
                          <span className="text-rose-400">{b.failedRequests}</span>
                        </td>
                        <td className="py-2 px-3">{b.audioMinutes}m</td>
                        <td className="py-2 px-3">
                          {b.coinsCharged} / {b.coinsRefunded}
                        </td>
                        <td className="py-2 px-3">${b.estimatedApiCostUsd.toFixed(4)}</td>
                        <td className="py-2 pl-3 text-right">
                          {(b.avgProcessingTimeMs / 1000).toFixed(1)}s
                        </td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
          </div>

          {/* PER-ARTIST QUOTA & GOVERNANCE TABLE */}
          <div className={`rounded-xl border p-4 space-y-3 ${cardSurface}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold">
                  Per-Artist AI Sync Quotas, Custom Limits &amp; Isolated Suspension
                </h4>
                <p className={`text-[11px] ${mutedText}`}>
                  Suspending AI Sync pauses only automated AI alignment for that artist—Tap-to-Sync, Manual Sync, and main artist uploads remain unaffected.
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  value={artistSearch}
                  onChange={(e) => setArtistSearch(e.target.value)}
                  placeholder="Filter artist..."
                  className={`px-3 py-1.5 rounded-lg border text-xs ${inputSurface}`}
                />
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyApproachingLimits}
                    onChange={(e) => setOnlyApproachingLimits(e.target.checked)}
                    className="rounded accent-amber-500"
                  />
                  <span>Near limit / Suspended</span>
                </label>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse tabular-nums">
                <thead>
                  <tr
                    className={`border-b text-[11px] uppercase ${
                      isLight ? 'border-zinc-200 text-zinc-500' : 'border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <th className="py-2.5 pr-3">Artist</th>
                    <th className="py-2.5 px-3">Hourly Quota</th>
                    <th className="py-2.5 px-3">Daily Quota</th>
                    <th className="py-2.5 px-3">Bonus / Trial</th>
                    <th className="py-2.5 px-3">Total Runs</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3 text-right">Governance</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isLight ? 'divide-zinc-200' : 'divide-zinc-800'}`}>
                  {mergedArtistGovernanceRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={`py-6 text-center ${mutedText}`}>
                        No artist accounts match the filter.
                      </td>
                    </tr>
                  ) : (
                    mergedArtistGovernanceRows.map((art) => {
                      const busy = policyBusyArtistId === art.artistId;
                      return (
                        <tr key={art.artistId}>
                          <td className="py-2.5 pr-3">
                            <div className="font-bold">{art.artistName}</div>
                            <div className={`text-[10px] font-mono ${mutedText}`}>
                              {art.artistId.slice(0, 14)}
                            </div>
                          </td>

                          <td className="py-2.5 px-3">
                            {art.hourlyUsed} /{' '}
                            {art.effectiveHourlyLimit === null ? '∞' : art.effectiveHourlyLimit}
                            {art.customHourlyLimit !== null && (
                              <span className="ml-1 text-[10px] text-amber-400">(custom)</span>
                            )}
                          </td>

                          <td className="py-2.5 px-3">
                            {art.dailyUsed} /{' '}
                            {art.effectiveDailyLimit === null ? '∞' : art.effectiveDailyLimit}
                            {art.customDailyLimit !== null && (
                              <span className="ml-1 text-[10px] text-amber-400">(custom)</span>
                            )}
                          </td>

                          <td className="py-2.5 px-3">
                            +{art.bonusRequestsRemaining} bonus · {art.freeTrialUsed} trial used
                          </td>

                          <td className="py-2.5 px-3">
                            {art.totalRequests} ({art.audioMinutesProcessed}m)
                          </td>

                          <td className="py-2.5 px-3">
                            {art.suspended ? (
                              <span
                                title={art.suspendReason}
                                className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[11px] font-semibold"
                              >
                                AI Paused
                              </span>
                            ) : art.approachingLimit ? (
                              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[11px] font-semibold">
                                Near Limit
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[11px] font-semibold">
                                Active
                              </span>
                            )}
                          </td>

                          <td className="py-2.5 pl-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void executeArtistPolicyAction({
                                    artistId: art.artistId,
                                    artistName: art.artistName,
                                    action: 'reset_quota',
                                  })
                                }
                                className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Reset Quota
                              </button>

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void executeArtistPolicyAction({
                                    artistId: art.artistId,
                                    artistName: art.artistName,
                                    action: 'grant_bonus',
                                    bonusDelta: 5,
                                  })
                                }
                                className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-400 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                +5 Bonus
                              </button>

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  setArtistLimitsModal({
                                    artistId: art.artistId,
                                    artistName: art.artistName,
                                    hourly:
                                      art.customHourlyLimit !== null
                                        ? String(art.customHourlyLimit)
                                        : '',
                                    daily:
                                      art.customDailyLimit !== null
                                        ? String(art.customDailyLimit)
                                        : '',
                                    bonusAdd: '0',
                                  })
                                }
                                className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Custom Limits
                              </button>

                              {art.suspended ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void executeArtistPolicyAction({
                                      artistId: art.artistId,
                                      artistName: art.artistName,
                                      action: 'restore',
                                    })
                                  }
                                  className="px-2 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Restore AI
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    setArtistSuspendModal({
                                      artistId: art.artistId,
                                      artistName: art.artistName,
                                      reason: 'Temporary AI Sync cooldown due to repeated abuse.',
                                    })
                                  }
                                  className="px-2 py-1 rounded bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  Pause AI
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 5: AI SYSTEM HEALTH & DIAGNOSTIC ERROR LOGS
         ===================================================================== */}
      {subTab === 'health' && (
        <div className="space-y-4">
          <div className={`rounded-xl border p-5 space-y-4 ${cardSurface}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold">AI Alignment Engine Health &amp; Diagnostics</h3>
                <p className={`text-xs ${mutedText}`}>
                  Verify live connectivity to Google Gemini audio forced-alignment, Firestore configuration sync, latency, and recent processing errors.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={healthLoading}
                  onClick={() => void fetchHealthData()}
                  className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>

                <button
                  type="button"
                  disabled={testingAiConnection}
                  onClick={() => void handleTestAiConnection()}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {testingAiConnection ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Activity className="w-3.5 h-3.5" />
                  )}
                  <span>Test AI Connection</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="rounded-lg border border-zinc-800 p-3">
                <div className={`text-[11px] ${mutedText}`}>Provider &amp; Model</div>
                <div className="mt-1 text-xs font-bold">
                  {health?.modelName || 'gemini-3.8-flash'}
                </div>
                <div
                  className={`mt-1 text-[11px] font-semibold ${
                    health?.providerConnected ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {health?.providerConnected ? 'Operational' : 'Check Credentials / Test'}
                </div>
              </div>

              <div className="rounded-lg border border-zinc-800 p-3">
                <div className={`text-[11px] ${mutedText}`}>Firestore Config Bridge</div>
                <div className="mt-1 text-xs font-bold">
                  {health?.firebaseRestReachable ? 'Connected' : 'Unverified'}
                </div>
                <div className={`mt-1 text-[11px] tabular-nums ${mutedText}`}>
                  Active jobs: {health?.activeJobsCount ?? 0}
                </div>
              </div>

              <div className="rounded-lg border border-zinc-800 p-3 tabular-nums">
                <div className={`text-[11px] ${mutedText}`}>Alignment Latency</div>
                <div className="mt-1 text-xs font-bold">
                  Avg: {health?.avgLatencyMs ? `${health.avgLatencyMs} ms` : '—'}
                </div>
                <div className={`mt-1 text-[11px] ${mutedText}`}>
                  Last: {health?.lastRequestLatencyMs ? `${health.lastRequestLatencyMs} ms` : '—'}
                </div>
              </div>

              <div className="rounded-lg border border-zinc-800 p-3 tabular-nums">
                <div className={`text-[11px] ${mutedText}`}>24h Error Breakdown</div>
                <div className="mt-1 text-xs font-bold">
                  Rate: {health?.rateLimitErrorCount24h ?? 0} · Audio:{' '}
                  {health?.audioFailureCount24h ?? 0}
                </div>
                <div className={`mt-1 text-[11px] ${mutedText}`}>
                  Provider errors: {health?.aiErrorCount24h ?? 0}
                </div>
              </div>
            </div>

            {health?.lastConnectionTest && (
              <div
                className={`rounded-lg border p-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
                  health.lastConnectionTest.ok
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                }`}
              >
                <span>
                  <strong>Last Connection Ping:</strong> {health.lastConnectionTest.message}
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  {new Date(health.lastConnectionTest.testedAtIso).toLocaleTimeString()} ·{' '}
                  {health.lastConnectionTest.testedBy || 'Admin'}
                </span>
              </div>
            )}
          </div>

          {/* RECENT ERRORS LOG */}
          <div className={`rounded-xl border p-4 space-y-3 ${cardSurface}`}>
            <h4 className="text-xs font-bold">Recent AI Processing &amp; Validation Errors</h4>
            {!health?.recentErrors || health.recentErrors.length === 0 ? (
              <div className={`py-8 text-center text-xs ${mutedText}`}>
                Zero recent AI synchronization errors recorded.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse tabular-nums">
                  <thead>
                    <tr
                      className={`border-b text-[11px] uppercase ${
                        isLight ? 'border-zinc-200 text-zinc-500' : 'border-zinc-800 text-zinc-400'
                      }`}
                    >
                      <th className="py-2 pr-3">Time</th>
                      <th className="py-2 px-3">Song &amp; Artist</th>
                      <th className="py-2 px-3">Category / Code</th>
                      <th className="py-2 px-3">Diagnostic Message</th>
                      <th className="py-2 pl-3 text-right">Latency</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isLight ? 'divide-zinc-200' : 'divide-zinc-800'}`}>
                    {health.recentErrors.map((err) => (
                      <tr key={err.id}>
                        <td className="py-2.5 pr-3 font-mono text-[11px] whitespace-nowrap">
                          {new Date(err.timestampIso).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold">{err.trackTitle || err.songId}</div>
                          <div className={`text-[10px] ${mutedText}`}>
                            {err.artistName || err.artistId}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30 text-[10px] font-mono">
                            {err.code}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 max-w-md">{err.message}</td>
                        <td className="py-2.5 pl-3 text-right font-mono">{err.latencyMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: AUDITION & SINGLE-SONG MODERATION DRAWER
         ===================================================================== */}
      {auditionRow && auditionRow.record && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <audio
            ref={auditionAudioRef}
            src={auditionAudioUrl}
            preload="auto"
            onTimeUpdate={(e) => setAuditionTimeSec(e.currentTarget.currentTime || 0)}
            onPlay={() => setAuditionPlaying(true)}
            onPause={() => setAuditionPlaying(false)}
            onEnded={() => setAuditionPlaying(false)}
          />

          {auditionFullscreen && (
            <KaraokeLyricsViewer
              songTitle={auditionRow.track.title}
              artistName={auditionRow.track.artistName}
              coverUrl={auditionRow.track.coverUrl}
              lines={auditionRow.record.syncedLyrics}
              currentTimeSec={auditionPlayheadSec}
              isPlaying={auditionPlaying}
              wordSyncEnabled={Boolean(auditionRow.record.wordSyncEnabled)}
              mode="fullscreen"
              onSeekSec={(s) => {
                if (auditionAudioRef.current) auditionAudioRef.current.currentTime = s;
                setAuditionTimeSec(s);
              }}
              onToggleFullscreen={() => setAuditionFullscreen(false)}
              onClose={() => setAuditionFullscreen(false)}
            />
          )}

          <div className={`w-full max-w-3xl rounded-2xl border p-5 space-y-4 max-h-[92dvh] overflow-y-auto ${cardSurface}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-400 text-[10px] font-extrabold uppercase tracking-wider">
                    Lyric Publication Request
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                      statusBadgeStyle(auditionRow.effectiveStatus, isLight).cls
                    }`}
                  >
                    {statusBadgeStyle(auditionRow.effectiveStatus, isLight).label}
                  </span>
                </div>
                <h3 className="text-base font-bold truncate">
                  {auditionRow.track.title}
                </h3>
                <p className={`text-xs ${mutedText}`}>
                  {auditionRow.record.syncedLyrics.length} synchronized lines · Method:{' '}
                  <span className="uppercase font-semibold">
                    {auditionRow.record.synchronizationMethod}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  auditionAudioRef.current?.pause();
                  setAuditionRowId(null);
                  setAuditionNoteError(false);
                }}
                className="p-2 rounded-lg hover:bg-zinc-800 text-zinc-400 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Submission Metadata Summary (Artist Name/ID, Song Title/ID, Submission Timestamp) */}
            <div
              className={`grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl border p-3 text-[11px] ${
                isLight
                  ? 'bg-zinc-50 border-zinc-200 text-zinc-800'
                  : 'bg-zinc-950/75 border-zinc-800 text-zinc-200'
              }`}
            >
              <div className="min-w-0">
                <div className={`font-semibold ${mutedText}`}>Artist &amp; User ID</div>
                <div className="font-bold truncate">
                  {auditionRow.record.artistName || auditionRow.track.artistName}
                </div>
                <div className="font-mono text-[10px] text-zinc-500 truncate">
                  ID: {auditionRow.record.artistId || auditionRow.track.uploaderId}
                </div>
              </div>
              <div className="min-w-0">
                <div className={`font-semibold ${mutedText}`}>Song Title &amp; Song ID</div>
                <div className="font-bold truncate">{auditionRow.track.title}</div>
                <div className="font-mono text-[10px] text-zinc-500 truncate">
                  ID: {auditionRow.songId}
                </div>
              </div>
              <div className="min-w-0">
                <div className={`font-semibold ${mutedText}`}>Submitted Date &amp; Time</div>
                <div className="font-bold tabular-nums">
                  {auditionRow.record.submittedAtIso
                    ? new Date(auditionRow.record.submittedAtIso).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : auditionRow.record.updatedAtIso
                    ? new Date(auditionRow.record.updatedAtIso).toLocaleString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Recorded'}
                </div>
                <div className="text-[10px] text-amber-400 font-semibold">
                  Version v{auditionRow.record.version || 1}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const el = auditionAudioRef.current;
                    if (!el) return;
                    if (el.paused) {
                      if (globalPlaying) toggleGlobal();
                      void el.play().catch(() => {});
                    } else {
                      el.pause();
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {auditionPlaying ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>{auditionPlaying ? 'Pause Audio' : 'Play & Audition Sync'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    auditionAudioRef.current?.pause();
                    const id = auditionRow.songId;
                    setAuditionRowId(null);
                    setStudioOverrideSongId(id);
                  }}
                  className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Mic2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Edit Timestamps in Studio</span>
                </button>
              </div>

              <span className="font-mono text-xs font-bold text-amber-400 tabular-nums">
                {formatLyricTimestamp(Math.round(auditionPlayheadSec * 1000))}
              </span>
            </div>

            <KaraokeLyricsViewer
              songTitle={auditionRow.track.title}
              artistName={auditionRow.track.artistName}
              coverUrl={auditionRow.track.coverUrl}
              lines={auditionRow.record.syncedLyrics}
              currentTimeSec={auditionPlayheadSec}
              isPlaying={auditionPlaying}
              wordSyncEnabled={Boolean(auditionRow.record.wordSyncEnabled)}
              lightMode={isLight}
              onSeekSec={(s) => {
                if (auditionAudioRef.current) auditionAudioRef.current.currentTime = s;
                setAuditionTimeSec(s);
              }}
              onToggleFullscreen={() => setAuditionFullscreen(true)}
              compactHeightClass="max-h-[280px]"
            />

            <div className="space-y-3 pt-2 border-t border-zinc-800">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold block">
                  Rejection / Revision Reason{' '}
                  <span className="text-rose-400">(required if rejecting)</span>
                </label>
                <input
                  type="text"
                  value={auditionNote}
                  onChange={(e) => {
                    setAuditionNote(e.target.value);
                    if (auditionNoteError && e.target.value.trim().length >= 3) {
                      setAuditionNoteError(false);
                    }
                  }}
                  placeholder="Explain clearly what needs adjustment (e.g., Chorus 2 timestamps start 1.5s early)..."
                  className={`w-full px-3 py-2 rounded-lg border text-xs ${
                    auditionNoteError ? 'border-rose-500 ring-1 ring-rose-500/40' : ''
                  } ${inputSurface}`}
                />
                {auditionNoteError && (
                  <p className="text-[11px] font-semibold text-rose-400">
                    Please enter a rejection reason (at least 3 characters) before rejecting so the artist knows what to fix.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    if (auditionNote.trim().length < 3) {
                      setAuditionNoteError(true);
                      pushToast(
                        'Please enter a rejection / correction reason before rejecting lyrics.',
                        'warning'
                      );
                      return;
                    }
                    setBulkBusy(true);
                    try {
                      auditionAudioRef.current?.pause();
                      const ok = await reviewSongLyrics(
                        auditionRow.songId,
                        'rejected',
                        auditionNote.trim()
                      );
                      if (ok) {
                        setAuditionNote('');
                        setAuditionNoteError(false);
                        setAuditionRowId(null);
                      }
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Reject &amp; Notify Artist</span>
                </button>

                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={async () => {
                    setBulkBusy(true);
                    try {
                      auditionAudioRef.current?.pause();
                      const ok = await reviewSongLyrics(auditionRow.songId, 'published');
                      if (ok) {
                        setAuditionNote('');
                        setAuditionNoteError(false);
                        setAuditionRowId(null);
                      }
                    } finally {
                      setBulkBusy(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Approve &amp; Publish Live</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: BULK SEND FOR CORRECTION / REJECT WITH NOTES
         ===================================================================== */}
      {correctionModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className={`w-full max-w-lg rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Send {correctionModal.songIds.length} Song(s) Back for Correction
              </h3>
              <button
                type="button"
                onClick={() => setCorrectionModal(null)}
                className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold block">Shared Reviewer Note</label>
              <textarea
                rows={3}
                value={correctionModal.sharedReason}
                onChange={(e) =>
                  setCorrectionModal((prev) =>
                    prev ? { ...prev, sharedReason: e.target.value } : null
                  )
                }
                className={`w-full px-3 py-2 rounded-lg border text-xs ${inputSurface}`}
              />
            </div>

            {correctionModal.songIds.length > 1 && (
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={correctionModal.usePerSongNotes}
                  onChange={(e) =>
                    setCorrectionModal((prev) =>
                      prev ? { ...prev, usePerSongNotes: e.target.checked } : null
                    )
                  }
                  className="rounded accent-amber-500"
                />
                <span>Customize note per individual song</span>
              </label>
            )}

            {correctionModal.usePerSongNotes && (
              <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                {correctionModal.songIds.map((id) => {
                  const t = tracks.find((tr) => tr.id === id);
                  return (
                    <div key={id} className="space-y-1">
                      <div className="text-[11px] font-semibold truncate">
                        {t?.title || id}
                      </div>
                      <input
                        type="text"
                        placeholder={correctionModal.sharedReason}
                        value={correctionModal.perSongReasons[id] || ''}
                        onChange={(e) =>
                          setCorrectionModal((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  perSongReasons: {
                                    ...prev.perSongReasons,
                                    [id]: e.target.value,
                                  },
                                }
                              : null
                          )
                        }
                        className={`w-full px-2.5 py-1.5 rounded border text-xs ${inputSurface}`}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCorrectionModal(null)}
                className="px-3 py-2 rounded-lg bg-zinc-800 text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkBusy || correctionModal.sharedReason.trim().length < 3}
                onClick={async () => {
                  if (correctionModal.sharedReason.trim().length < 3) {
                    pushToast(
                      'Please enter a shared rejection/correction reason (at least 3 characters).',
                      'warning'
                    );
                    return;
                  }
                  setBulkBusy(true);
                  try {
                    await adminBulkUpdateSongLyrics({
                      songIds: correctionModal.songIds,
                      action: correctionModal.mode,
                      rejectionReason: correctionModal.sharedReason.trim(),
                      perSongReasons: correctionModal.usePerSongNotes
                        ? correctionModal.perSongReasons
                        : undefined,
                    });
                    setCorrectionModal(null);
                  } finally {
                    setBulkBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-45"
              >
                Send Correction Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: ASSIGN MODERATOR / REVIEWER
         ===================================================================== */}
      {reviewerModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Assign Reviewer ({reviewerModal.songIds.length} Song(s))
              </h3>
              <button
                type="button"
                onClick={() => setReviewerModal(null)}
                className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <select
              value={reviewerModal.reviewerId}
              onChange={(e) => {
                const found = availableReviewers.find((r) => r.uid === e.target.value);
                setReviewerModal((prev) =>
                  prev
                    ? {
                        ...prev,
                        reviewerId: e.target.value,
                        reviewerName: found?.name || 'Admin Reviewer',
                      }
                    : null
                );
              }}
              className={`w-full px-3 py-2 rounded-lg border text-xs ${inputSurface}`}
            >
              {availableReviewers.map((rev) => (
                <option key={rev.uid} value={rev.uid}>
                  {rev.name}
                </option>
              ))}
            </select>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewerModal(null)}
                className="px-3 py-2 rounded-lg bg-zinc-800 text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkBusy || !reviewerModal.reviewerId}
                onClick={async () => {
                  setBulkBusy(true);
                  try {
                    await adminBulkUpdateSongLyrics({
                      songIds: reviewerModal.songIds,
                      action: 'assign_reviewer',
                      reviewerId: reviewerModal.reviewerId,
                      reviewerName: reviewerModal.reviewerName,
                    });
                    setReviewerModal(null);
                  } finally {
                    setBulkBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer"
              >
                Assign Reviewer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: CLOUD VERSION HISTORY & 1-CLICK RESTORE
         ===================================================================== */}
      {versionModalSongId && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className={`w-full max-w-xl rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Immutable Cloud Lyrics Version History</h3>
                <p className={`text-xs ${mutedText}`}>
                  Restore any prior version safely—current state is snapshotted before restoring.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVersionModalSongId(null)}
                className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {versionModalLoading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs">
                <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                <span>Loading cloud snapshots...</span>
              </div>
            ) : versionModalItems.length === 0 ? (
              <div className={`py-8 text-center text-xs ${mutedText}`}>
                No archived cloud snapshots yet for this song. Snapshots are created automatically before AI re-syncs, edits, or deletions.
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-zinc-800">
                {versionModalItems.map((ver) => (
                  <div
                    key={ver.id}
                    className="py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">
                        v{ver.versionNumber} · {ver.label}
                      </div>
                      <div className={`text-[11px] tabular-nums ${mutedText}`}>
                        {new Date(ver.createdAtIso).toLocaleString()} · {ver.actorName} (
                        {ver.actorRole}) · {ver.syncedLyrics.length} lines · Status:{' '}
                        {ver.previousStatus}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={restoringVersionId !== null}
                      onClick={() => void handleRestoreVersion(ver)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {restoringVersionId === ver.id ? 'Restoring...' : 'Restore'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 5: PAUSE ARTIST AI SYNC ACCESS
         ===================================================================== */}
      {artistSuspendModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Pause AI Sync for {artistSuspendModal.artistName}
              </h3>
              <button
                type="button"
                onClick={() => setArtistSuspendModal(null)}
                className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className={`text-xs ${mutedText}`}>
              This pauses automated AI Sync only. The artist can still use Tap-to-Sync, Manual Timestamp Editor, and all normal account features.
            </p>
            <input
              type="text"
              value={artistSuspendModal.reason}
              onChange={(e) =>
                setArtistSuspendModal((prev) =>
                  prev ? { ...prev, reason: e.target.value } : null
                )
              }
              className={`w-full px-3 py-2 rounded-lg border text-xs ${inputSurface}`}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArtistSuspendModal(null)}
                className="px-3 py-2 rounded-lg bg-zinc-800 text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await executeArtistPolicyAction({
                    artistId: artistSuspendModal.artistId,
                    artistName: artistSuspendModal.artistName,
                    action: 'suspend',
                    suspendReason: artistSuspendModal.reason,
                  });
                  if (ok) setArtistSuspendModal(null);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Pause AI Sync
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 6: CUSTOM ARTIST HOURLY / DAILY LIMITS
         ===================================================================== */}
      {artistLimitsModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Custom AI Limits · {artistLimitsModal.artistName}
              </h3>
              <button
                type="button"
                onClick={() => setArtistLimitsModal(null)}
                className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className={`text-xs ${mutedText}`}>
              Leave blank to inherit global AI Sync Configuration limits.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold block">Custom Hourly Limit</label>
                <input
                  type="number"
                  min={0}
                  max={2000}
                  placeholder="Inherit global"
                  value={artistLimitsModal.hourly}
                  onChange={(e) =>
                    setArtistLimitsModal((prev) =>
                      prev ? { ...prev, hourly: e.target.value } : null
                    )
                  }
                  className={`w-full px-3 py-2 rounded-lg border text-xs font-mono ${inputSurface}`}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold block">Custom Daily Limit</label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  placeholder="Inherit global"
                  value={artistLimitsModal.daily}
                  onChange={(e) =>
                    setArtistLimitsModal((prev) =>
                      prev ? { ...prev, daily: e.target.value } : null
                    )
                  }
                  className={`w-full px-3 py-2 rounded-lg border text-xs font-mono ${inputSurface}`}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArtistLimitsModal(null)}
                className="px-3 py-2 rounded-lg bg-zinc-800 text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await executeArtistPolicyAction({
                    artistId: artistLimitsModal.artistId,
                    artistName: artistLimitsModal.artistName,
                    action: 'set_limits',
                    customHourlyLimit:
                      artistLimitsModal.hourly.trim() === ''
                        ? null
                        : Number(artistLimitsModal.hourly),
                    customDailyLimit:
                      artistLimitsModal.daily.trim() === ''
                        ? null
                        : Number(artistLimitsModal.daily),
                  });
                  if (ok) setArtistLimitsModal(null);
                }}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer"
              >
                Save Custom Limits
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

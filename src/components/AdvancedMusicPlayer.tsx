import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Coins,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Flag,
  ListMusic,
  Lock,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BRAND_LOGO_URL, DEFAULT_COVER_URL, resolvePlayableMediaUrl } from '../firebase';
import { ResilientImage } from './ResilientImage';
import { KamweflexSaveIcon } from './KamweflexSaveIcon';
import { usePlatform } from '../context/PlatformContext';
import { ActivePageView, Track, formatNairaFromCoins } from '../types';
import { KaraokeLyricsViewer } from './KaraokeLyricsViewer';
import { useRegisterBackOverlay } from '../utils/backNavigation';

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

interface AudioAnalyserEntry {
  ctx: AudioContext;
  analyser: AnalyserNode;
  bins: Uint8Array<ArrayBuffer>;
}

const audioAnalyserRegistry = new WeakMap<HTMLAudioElement, AudioAnalyserEntry>();

function isSameOriginOrBlobAudio(src: string): boolean {
  if (!src) return false;
  if (src.startsWith('blob:') || src.startsWith('data:')) return true;
  if (typeof window === 'undefined') return false;
  try {
    const parsed = new URL(src, window.location.href);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}

function estimateTrackBpm(genre?: string, trackId?: string): number {
  const g = (genre || '').toLowerCase();
  let base = 108;
  if (g.includes('amapiano')) base = 114;
  else if (g.includes('afro') || g.includes('naija')) base = 108;
  else if (g.includes('gospel') || g.includes('worship')) base = 84;
  else if (g.includes('hip') || g.includes('rap') || g.includes('trap')) base = 94;
  else if (g.includes('dance') || g.includes('house') || g.includes('edm')) base = 124;
  else if (g.includes('fuji') || g.includes('highlife') || g.includes('traditional')) base = 118;

  if (!trackId) return base;
  let hash = 0;
  for (let i = 0; i < trackId.length; i++) {
    hash = (hash * 31 + trackId.charCodeAt(i)) % 11;
  }
  return base + (hash - 5);
}

export const AdvancedMusicPlayer: React.FC = () => {
  const {
    audioElementRef,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    playbackRate,
    playerExpanded,
    setPlayerExpanded,
    coinStatusBanner,
    isAdmin,
    currentProfile,
    coinEconomy,
    favoriteIds,
    playlists,
    activePlaylistId,
    playQueue,
    shuffleEnabled,
    toggleShuffle,
    repeatMode,
    cycleRepeatMode,
    playTrack,
    removeFromQueue,
    clearQueue,
    setActivePage,
    streamCharges,
    togglePlayPause,
    seekTo,
    getPreciseAudioTimeSec,
    setVolume,
    setPlaybackRate,
    playNextTrack,
    playPrevTrack,
    exitPlayer,
    downloadTrack,
    downloadingTrackIds,
    getPremiumDownloadUnlockStatus,
    toggleFavorite,
    flagTrack,
    setSelectedLyricsTrack,
    openArtistProfilePage,
    users,
    songLyricsMap,
    createPlaylist,
    toggleTrackInPlaylist,
    deletePlaylist,
    playPlaylist,
    clearActivePlaylist,
    activePage,
    distributionReleases,
  } = usePlatform();

  // Minimized floating artwork shortcut, expand origin, & smooth collapse transition state
  const [minimizedToPill, setMinimizedToPill] = useState(false);
  const [expandOrigin, setExpandOrigin] = useState<'bar' | 'corner'>('bar');
  const [collapseMode, setCollapseMode] = useState<null | 'to-bar' | 'to-corner'>(null);
  const collapseTimerRef = useRef<number | null>(null);

  // Smooth slide-up / slide-down lifecycle for Mini Player when tracks start or stop
  const [renderedTrack, setRenderedTrack] = useState<Track | null>(currentTrack);
  const [miniPlayerExiting, setMiniPlayerExiting] = useState(false);
  const miniExitTimerRef = useRef<number | null>(null);
  const renderedTrackRef = useRef<Track | null>(currentTrack);
  renderedTrackRef.current = renderedTrack;

  const [showPlaylistDrawer, setShowPlaylistDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'queue' | 'playlists'>('queue');
  const [showInlineKaraoke, setShowInlineKaraoke] = useState(false);
  const [showExpandedMoreMenu, setShowExpandedMoreMenu] = useState(false);
  const lastAutoLyricsTrackRef = useRef<{ id: string; hadLyrics: boolean } | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [creatingPl, setCreatingPl] = useState(false);
  const [karaokePlayheadSec, setKaraokePlayheadSec] = useState<number>(currentTime);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number>(0);
  const sleepTimerIdRef = useRef<number | null>(null);
  const [miniShouldAnimateEnter, setMiniShouldAnimateEnter] = useState(false);
  const hadMiniMountedRef = useRef(false);
  const [jumpIndicator, setJumpIndicator] = useState<string | null>(null);
  const jumpFeedbackTimerRef = useRef<number | null>(null);

  // Additive Spotify Canvas-style background video state (expanded player only, strictly muted & non-blocking)
  const canvasVideoRef = useRef<HTMLVideoElement | null>(null);
  const [resolvedCanvasUrl, setResolvedCanvasUrl] = useState<string>('');
  const [canvasVideoReady, setCanvasVideoReady] = useState(false);
  const [canvasVideoFailed, setCanvasVideoFailed] = useState(false);

  const clearPendingCollapse = () => {
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
    setCollapseMode(null);
  };

  useEffect(() => {
    return () => {
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
        collapseTimerRef.current = null;
      }
      if (miniExitTimerRef.current !== null) {
        window.clearTimeout(miniExitTimerRef.current);
        miniExitTimerRef.current = null;
      }
      if (sleepTimerIdRef.current !== null) {
        window.clearTimeout(sleepTimerIdRef.current);
        sleepTimerIdRef.current = null;
      }
      if (jumpFeedbackTimerRef.current !== null) {
        window.clearTimeout(jumpFeedbackTimerRef.current);
        jumpFeedbackTimerRef.current = null;
      }
    };
  }, []);

  // Sleep Timer Effect (auto-pauses playback after chosen minutes)
  useEffect(() => {
    if (sleepTimerIdRef.current !== null) {
      window.clearTimeout(sleepTimerIdRef.current);
      sleepTimerIdRef.current = null;
    }
    if (sleepTimerMinutes <= 0) return;
    sleepTimerIdRef.current = window.setTimeout(() => {
      sleepTimerIdRef.current = null;
      const audio = audioElementRef.current;
      if (audio && !audio.paused) {
        audio.pause();
      }
      setSleepTimerMinutes(0);
    }, sleepTimerMinutes * 60_000);
    return () => {
      if (sleepTimerIdRef.current !== null) {
        window.clearTimeout(sleepTimerIdRef.current);
        sleepTimerIdRef.current = null;
      }
    };
  }, [sleepTimerMinutes, audioElementRef]);

  useEffect(() => {
    if (!playerExpanded) {
      setExpandOrigin('bar');
    }
  }, [playerExpanded]);

  useRegisterBackOverlay(
    'music_player_expanded',
    Boolean(currentTrack && playerExpanded),
    () => setPlayerExpanded(false),
    56
  );
  useRegisterBackOverlay(
    'music_player_inline_lyrics',
    Boolean(currentTrack && playerExpanded && showInlineKaraoke),
    () => setShowInlineKaraoke(false),
    64
  );
  useRegisterBackOverlay(
    'music_player_playlist_drawer',
    Boolean(currentTrack && showPlaylistDrawer),
    () => setShowPlaylistDrawer(false),
    68
  );
  useRegisterBackOverlay(
    'music_player_more_menu',
    Boolean(currentTrack && playerExpanded && showExpandedMoreMenu),
    () => setShowExpandedMoreMenu(false),
    72
  );

  const pubLyricsForCurrent = currentTrack?.id ? songLyricsMap[currentTrack.id] : undefined;
  const hasPublishedKaraokeForCurrent = Boolean(
    pubLyricsForCurrent &&
      pubLyricsForCurrent.status === 'published' &&
      Array.isArray(pubLyricsForCurrent.syncedLyrics) &&
      pubLyricsForCurrent.syncedLyrics.length > 0
  );
  const currentPlainLyrics = (currentTrack?.lyrics || '').trim();
  const currentTrackHasAnyLyrics = hasPublishedKaraokeForCurrent || currentPlainLyrics.length > 0;
  const hasWordSyncForCurrent = Boolean(
    hasPublishedKaraokeForCurrent &&
      (pubLyricsForCurrent?.synchronizationMethod === 'word' ||
        pubLyricsForCurrent?.syncedLyrics.some((l) => Array.isArray(l.words) && l.words.length > 0))
  );

  // Show lyrics immediately whenever playback starts or switches to a track with synced or plain lyrics
  useEffect(() => {
    if (!currentTrack?.id) {
      lastAutoLyricsTrackRef.current = null;
      return;
    }
    const prev = lastAutoLyricsTrackRef.current;
    if (!prev || prev.id !== currentTrack.id) {
      lastAutoLyricsTrackRef.current = {
        id: currentTrack.id,
        hadLyrics: currentTrackHasAnyLyrics,
      };
      setShowInlineKaraoke(currentTrackHasAnyLyrics);
    } else if (!prev.hadLyrics && currentTrackHasAnyLyrics) {
      lastAutoLyricsTrackRef.current = {
        id: currentTrack.id,
        hadLyrics: true,
      };
      setShowInlineKaraoke(true);
    }
  }, [currentTrack?.id, currentTrackHasAnyLyrics]);

  // Lazy-load Canvas video only for the currently active expanded song (never in lyrics view or mini-player)
  const canvasTrack = currentTrack ?? renderedTrack;
  const rawCanvasVideoUrl = (canvasTrack?.canvasVideoUrl || '').trim();
  const canvasLyricsBackdropActive = Boolean(
    showInlineKaraoke && currentTrack && currentTrackHasAnyLyrics
  );
  const shouldLoadCanvasVideo = Boolean(
    playerExpanded && !canvasLyricsBackdropActive && rawCanvasVideoUrl
  );

  useEffect(() => {
    setCanvasVideoReady(false);
    setCanvasVideoFailed(false);
    if (!shouldLoadCanvasVideo || !rawCanvasVideoUrl) {
      setResolvedCanvasUrl('');
      return;
    }

    let cancelled = false;
    void resolvePlayableMediaUrl(rawCanvasVideoUrl)
      .then((url) => {
        if (cancelled) return;
        const clean = (url || '').trim();
        if (!clean) {
          setResolvedCanvasUrl('');
          setCanvasVideoFailed(true);
          return;
        }
        setResolvedCanvasUrl(clean);
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedCanvasUrl('');
          setCanvasVideoFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [shouldLoadCanvasVideo, rawCanvasVideoUrl, canvasTrack?.id]);

  // Keep muted Canvas background video synced with existing play/pause state without ever touching audio playback
  useEffect(() => {
    const vid = canvasVideoRef.current;
    if (!vid) return;
    vid.muted = true;
    vid.defaultMuted = true;
    vid.volume = 0;

    const shouldPlay = Boolean(
      playerExpanded &&
        !canvasLyricsBackdropActive &&
        resolvedCanvasUrl &&
        !canvasVideoFailed &&
        isPlaying
    );

    if (shouldPlay) {
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    } else if (!vid.paused) {
      vid.pause();
    }

    return () => {
      if (vid && !vid.paused) {
        vid.pause();
      }
    };
  }, [
    playerExpanded,
    canvasLyricsBackdropActive,
    resolvedCanvasUrl,
    canvasVideoFailed,
    isPlaying,
    canvasTrack?.id,
  ]);

  const getPreciseAudioTimeSecRef = useRef(getPreciseAudioTimeSec);
  getPreciseAudioTimeSecRef.current = getPreciseAudioTimeSec;

  // Sync karaoke playhead immediately on pause/seek/track switch/reopen without restarting rAF mid-playback
  useEffect(() => {
    const exact = getPreciseAudioTimeSecRef.current();
    setKaraokePlayheadSec(Number.isFinite(exact) && exact >= 0 ? exact : currentTime);
  }, [currentTime, currentTrack?.id, playerExpanded]);

  useEffect(() => {
    const audioEl = audioElementRef.current;
    if (!audioEl) return;
    const handleAudioSeeked = () => {
      const exact = getPreciseAudioTimeSecRef.current();
      if (Number.isFinite(exact) && exact >= 0) {
        setKaraokePlayheadSec(exact);
      }
    };
    audioEl.addEventListener('seeked', handleAudioSeeked);
    return () => audioEl.removeEventListener('seeked', handleAudioSeeked);
  }, [audioElementRef, currentTrack?.id]);

  // Continuous 60fps drift-free rAF playhead clock active while published karaoke lyrics are visible & playing
  useEffect(() => {
    if (!isPlaying || !hasPublishedKaraokeForCurrent || !playerExpanded || !showInlineKaraoke) {
      return;
    }
    let rafId = 0;
    const minStepSec = hasWordSyncForCurrent ? 0.016 : 0.025;
    const tick = () => {
      const exact = getPreciseAudioTimeSecRef.current();
      if (Number.isFinite(exact) && exact >= 0) {
        setKaraokePlayheadSec((prev) => (Math.abs(prev - exact) >= minStepSec ? exact : prev));
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    isPlaying,
    hasPublishedKaraokeForCurrent,
    hasWordSyncForCurrent,
    playerExpanded,
    showInlineKaraoke,
    audioElementRef,
  ]);

  // Reset corner pill & pending collapse state when track ID changes or clears,
  // preserving renderedTrack briefly for the slide-down exit transition on Mini Player stop
  useEffect(() => {
    clearPendingCollapse();
    if (currentTrack) {
      if (miniExitTimerRef.current !== null) {
        window.clearTimeout(miniExitTimerRef.current);
        miniExitTimerRef.current = null;
      }
      const isMiniNow =
        !playerExpanded && !minimizedToPill && activePage !== ActivePageView.LIVE_BROADCAST;
      if (isMiniNow && !hadMiniMountedRef.current) {
        setMiniShouldAnimateEnter(true);
      } else if (!isMiniNow) {
        setMiniShouldAnimateEnter(false);
      }
      hadMiniMountedRef.current = isMiniNow;
      setMiniPlayerExiting(false);
      setRenderedTrack(currentTrack);
      setMinimizedToPill(false);
      return;
    }

    setShowPlaylistDrawer(false);
    setMiniShouldAnimateEnter(false);
    hadMiniMountedRef.current = false;

    const hadVisibleMiniBar = Boolean(
      renderedTrackRef.current &&
        !playerExpanded &&
        !minimizedToPill &&
        activePage !== ActivePageView.LIVE_BROADCAST
    );
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (hadVisibleMiniBar && !reducedMotion) {
      setMiniPlayerExiting(true);
      if (miniExitTimerRef.current !== null) {
        window.clearTimeout(miniExitTimerRef.current);
      }
      miniExitTimerRef.current = window.setTimeout(() => {
        miniExitTimerRef.current = null;
        setRenderedTrack(null);
        setMiniPlayerExiting(false);
      }, 240);
    } else {
      setMiniPlayerExiting(false);
      setRenderedTrack(null);
      setMinimizedToPill(false);
    }
  }, [currentTrack, playerExpanded, minimizedToPill, activePage]);

  // Spacebar shortcut for play/pause when not typing in an input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!currentTrack) return;
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlayPause();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentTrack, togglePlayPause]);

  // Beat-synced ambient glow refs (updated cleanly via rAF without 60fps React re-renders)
  const primaryGlowRef = useRef<HTMLDivElement | null>(null);
  const secondaryGlowRef = useRef<HTMLDivElement | null>(null);
  const smoothedBeatRef = useRef<number>(0);

  useEffect(() => {
    const setIdleGlow = () => {
      if (primaryGlowRef.current) {
        primaryGlowRef.current.style.opacity = '0.09';
        primaryGlowRef.current.style.transform = 'scale(1)';
      }
      if (secondaryGlowRef.current) {
        secondaryGlowRef.current.style.opacity = '0.07';
        secondaryGlowRef.current.style.transform = 'scale(1)';
      }
    };

    if (!currentTrack) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!isPlaying || prefersReducedMotion) {
      smoothedBeatRef.current = 0;
      setIdleGlow();
      return;
    }

    const audioEl = audioElementRef.current;
    let analyserEntry: AudioAnalyserEntry | null = null;

    if (audioEl && isSameOriginOrBlobAudio(audioEl.currentSrc || audioEl.src || '')) {
      const existing = audioAnalyserRegistry.get(audioEl);
      if (existing) {
        analyserEntry = existing;
      } else {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const source = ctx.createMediaElementSource(audioEl);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 128;
            analyser.smoothingTimeConstant = 0.72;
            source.connect(analyser);
            analyser.connect(ctx.destination);
            analyserEntry = {
              ctx,
              analyser,
              bins: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
            };
            audioAnalyserRegistry.set(audioEl, analyserEntry);
          }
        } catch {
          analyserEntry = null;
        }
      }

      if (analyserEntry && analyserEntry.ctx.state === 'suspended') {
        void analyserEntry.ctx.resume().catch(() => {});
      }
    }

    const bpm = estimateTrackBpm(currentTrack.genre, currentTrack.id);
    let rafId = 0;
    const startWallMs = performance.now();

    const updateBeatFrame = (nowMs: number) => {
      let rawIntensity = 0;
      let usedRealtimeFft = false;

      if (analyserEntry && audioEl && !audioEl.paused) {
        analyserEntry.analyser.getByteFrequencyData(analyserEntry.bins);
        const bassSliceCount = Math.min(10, analyserEntry.bins.length);
        let bassSum = 0;
        for (let i = 0; i < bassSliceCount; i++) {
          bassSum += analyserEntry.bins[i];
        }
        const bassAvg = bassSliceCount > 0 ? bassSum / (bassSliceCount * 255) : 0;
        if (bassAvg > 0.015) {
          usedRealtimeFft = true;
          rawIntensity = Math.min(1, Math.pow(bassAvg * 1.45, 1.15));
        }
      }

      if (!usedRealtimeFft) {
        const mediaSec =
          audioEl && Number.isFinite(audioEl.currentTime)
            ? audioEl.currentTime
            : (nowMs - startWallMs) / 1000;
        const effectiveBpm = bpm * Math.max(0.7, Math.min(1.6, playbackRate || 1));
        const beatPhase = ((mediaSec * effectiveBpm) / 60) % 1;
        // Sharp percussive kick envelope + softer half-beat off-pulse for organic groove
        const downbeatPulse = Math.exp(-beatPhase * 5.2);
        const halfBeatPhase = (beatPhase + 0.5) % 1;
        const offbeatPulse = 0.36 * Math.exp(-halfBeatPhase * 6.5);
        rawIntensity = Math.min(1, Math.max(downbeatPulse, offbeatPulse));
      }

      const prev = smoothedBeatRef.current;
      const smooth =
        rawIntensity > prev
          ? prev + (rawIntensity - prev) * 0.48
          : prev + (rawIntensity - prev) * 0.16;
      smoothedBeatRef.current = smooth;

      const primaryOpacity = (0.09 + smooth * 0.21).toFixed(3);
      const primaryScale = (0.98 + smooth * 0.11).toFixed(3);
      const secondaryOpacity = (0.07 + smooth * 0.17).toFixed(3);
      const secondaryScale = (1 + smooth * 0.09).toFixed(3);

      if (primaryGlowRef.current) {
        primaryGlowRef.current.style.opacity = primaryOpacity;
        primaryGlowRef.current.style.transform = `scale(${primaryScale})`;
      }
      if (secondaryGlowRef.current) {
        secondaryGlowRef.current.style.opacity = secondaryOpacity;
        secondaryGlowRef.current.style.transform = `scale(${secondaryScale})`;
      }

      rafId = window.requestAnimationFrame(updateBeatFrame);
    };

    rafId = window.requestAnimationFrame(updateBeatFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [audioElementRef, currentTrack, isPlaying, playbackRate, playerExpanded, minimizedToPill]);

  const activeTrack = currentTrack ?? renderedTrack;

  if (!activeTrack) {
    return null;
  }

  const handleCloseMusicPlayer = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    clearPendingCollapse();
    setShowPlaylistDrawer(false);
    // Closing from expanded modal or corner pill unmounts immediately;
    // closing from the bottom Mini Player bar lets the smooth 240ms slide-down animation run.
    if (playerExpanded || minimizedToPill) {
      setRenderedTrack(null);
      setMiniPlayerExiting(false);
      setMinimizedToPill(false);
    }
    exitPlayer();
  };

  // Minimize shrinks the expanded player smoothly into the bottom-left clickable album artwork while audio keeps playing
  const handleMinimizeExpandedToCorner = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (collapseMode) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setMinimizedToPill(true);
      setPlayerExpanded(false);
      return;
    }
    setCollapseMode('to-corner');
    collapseTimerRef.current = window.setTimeout(() => {
      collapseTimerRef.current = null;
      setMinimizedToPill(true);
      setPlayerExpanded(false);
      setCollapseMode(null);
    }, 220);
  };

  const handleMinimizeExpandedToBar = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (collapseMode) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setMinimizedToPill(false);
      setPlayerExpanded(false);
      return;
    }
    setCollapseMode('to-bar');
    collapseTimerRef.current = window.setTimeout(() => {
      collapseTimerRef.current = null;
      setMinimizedToPill(false);
      setPlayerExpanded(false);
      setCollapseMode(null);
    }, 220);
  };

  // Tapping the bottom-left minimized album artwork maximizes directly back into the full player at the exact playhead
  const handleMaximizeFromMinimized = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    clearPendingCollapse();
    const exact = getPreciseAudioTimeSec();
    if (Number.isFinite(exact) && exact >= 0) {
      setKaraokePlayheadSec(exact);
    }
    setExpandOrigin('corner');
    setMinimizedToPill(false);
    setPlayerExpanded(true);
  };

  const handleExpandFromBar = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    clearPendingCollapse();
    const exact = getPreciseAudioTimeSec();
    if (Number.isFinite(exact) && exact >= 0) {
      setKaraokePlayheadSec(exact);
    }
    setExpandOrigin('bar');
    setMinimizedToPill(false);
    setPlayerExpanded(true);
  };

  const isFav = favoriteIds.has(activeTrack.id);
  const safeDuration = duration > 0 ? duration : 180;
  const progressPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));
  const activePlaylist = playlists.find((p) => p.id === activePlaylistId) || null;
  const trackPaidMilestone = streamCharges[activeTrack.id]?.highestMilestonePaid || 0;
  const isOwnerOrAdmin = isAdmin || (currentProfile?.uid && currentProfile.uid === activeTrack.uploaderId);
  const activeDlUnlock = getPremiumDownloadUnlockStatus(activeTrack);
  const activeDlBusy = Boolean(downloadingTrackIds[activeTrack.id]);
  const activeDlLocked = !activeDlUnlock.unlocked;

  const handleCreatePlaylistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    setCreatingPl(true);
    try {
      await createPlaylist(newPlaylistName, newPlaylistDesc);
      setNewPlaylistName('');
      setNewPlaylistDesc('');
    } finally {
      setCreatingPl(false);
    }
  };

  const renderPlaylistDrawer = () => {
    if (!showPlaylistDrawer) return null;
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-6"
      >
        <div className="w-full max-w-lg rounded-3xl bg-[#181818] border border-[#282828] text-white p-5 sm:p-6 shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#1DB954] flex items-center justify-center">
                <ListMusic className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-extrabold text-base">
                  Queue &amp; Playlists
                </h3>
                <p className="text-[11px] text-[#B3B3B3] truncate max-w-[240px]">
                  Now playing: &ldquo;{activeTrack.title}&rdquo;
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPlaylistDrawer(false)}
              className="p-2 rounded-full bg-[#242424] hover:bg-[#282828] border border-[#383838] text-[#B3B3B3] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Tabs + Page Links */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex p-1 rounded-full bg-[#121212] border border-[#282828] gap-1">
              <button
                type="button"
                onClick={() => setDrawerTab('queue')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition ${
                  drawerTab === 'queue'
                    ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505]'
                    : 'text-[#B3B3B3] hover:text-white'
                }`}
              >
                Up Next ({playQueue.length})
              </button>
              <button
                type="button"
                onClick={() => setDrawerTab('playlists')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition ${
                  drawerTab === 'playlists'
                    ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505]'
                    : 'text-[#B3B3B3] hover:text-white'
                }`}
              >
                Playlists ({playlists.length})
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setShowPlaylistDrawer(false);
                  setPlayerExpanded(false);
                  setActivePage(ActivePageView.ALBUMS);
                }}
                className="px-3 py-1.5 rounded-full bg-[#242424] hover:bg-[#282828] border border-[#383838] text-[11px] font-bold text-[#B3B3B3] hover:text-white cursor-pointer"
              >
                Albums
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPlaylistDrawer(false);
                  setPlayerExpanded(false);
                  setActivePage(ActivePageView.PLAYLISTS);
                }}
                className="px-3 py-1.5 rounded-full bg-[#242424] hover:bg-[#282828] border border-[#383838] text-[11px] font-bold text-[#1DB954] cursor-pointer"
              >
                Manage All →
              </button>
            </div>
          </div>

          {drawerTab === 'queue' ? (
            <div className="space-y-3">
              {playQueue.length > 0 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#B3B3B3] font-bold uppercase tracking-wider text-[11px]">
                    Up Next Queue ({playQueue.length})
                  </span>
                  <button
                    type="button"
                    onClick={clearQueue}
                    className="px-2.5 py-1 rounded-full bg-[#242424] hover:bg-rose-500/20 text-[#B3B3B3] hover:text-rose-300 text-[11px] font-bold cursor-pointer"
                  >
                    Clear Queue
                  </button>
                </div>
              )}

              {playQueue.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-[#B3B3B3] border border-dashed border-[#282828] rounded-2xl space-y-2">
                  <div>Your Up Next queue is empty — next track follows catalog order.</div>
                  <div className="text-[11px] text-[#7A7A7A]">
                    Use &ldquo;Add to Queue&rdquo; or &ldquo;Play All&rdquo; on any Album or Playlist.
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {playQueue.map((qt, idx) => (
                    <div
                      key={`${qt.id}_${idx}`}
                      className="p-2.5 rounded-2xl bg-[#121212] border border-[#282828] flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          playTrack(qt);
                          removeFromQueue(qt.id);
                        }}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span className="w-4 text-[10px] font-mono-num text-[#B3B3B3] text-center shrink-0">
                          {idx + 1}
                        </span>
                        <ResilientImage
                          src={qt.coverUrl}
                          kind="cover"
                          alt={qt.title}
                          className="w-9 h-9 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">{qt.title}</div>
                          <div className="text-[11px] text-[#B3B3B3] truncate">{qt.artistName}</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromQueue(qt.id)}
                        aria-label={`Remove ${qt.title} from queue`}
                        className="p-1.5 rounded-lg bg-[#242424] hover:bg-rose-500/20 text-[#B3B3B3] hover:text-rose-400 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {activePlaylist && (
                <div className="p-3 rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/35 flex items-center justify-between gap-2 text-xs">
                  <div className="truncate">
                    <span className="text-[#1DB954] font-bold">Playing Playlist:</span>{' '}
                    <span className="font-semibold text-white">{activePlaylist.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={clearActivePlaylist}
                    className="px-2.5 py-1 rounded-full bg-[#242424] hover:bg-[#282828] text-[#B3B3B3] hover:text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    All Catalog
                  </button>
                </div>
              )}

              {/* Create New Playlist Form */}
              <form onSubmit={handleCreatePlaylistSubmit} className="space-y-2 p-3.5 rounded-2xl bg-[#121212] border border-[#282828]">
                <div className="text-xs font-extrabold text-[#B3B3B3]">Create New Playlist</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="e.g. Naija Weekend Vibes"
                    className="flex-1 px-3 py-2 rounded-xl bg-[#242424] border border-[#383838] text-xs text-white focus:outline-none focus:border-[#1DB954]"
                  />
                  <button
                    type="submit"
                    disabled={creatingPl}
                    className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create &amp; Add Song</span>
                  </button>
                </div>
              </form>

              {/* Existing Playlists List */}
              <div className="space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#B3B3B3]">
                  Saved Playlists ({playlists.length})
                </div>
                {playlists.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#B3B3B3] border border-dashed border-[#282828] rounded-2xl">
                    No playlists yet. Create one above to save your favorite Afro &amp; Naija tracks!
                  </div>
                ) : (
                  playlists.map((pl) => {
                    const hasCurrent = pl.trackIds.includes(activeTrack.id);
                    const isPlayingThis = activePlaylistId === pl.id;
                    return (
                      <div
                        key={pl.id}
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                          isPlayingThis
                            ? 'border-[#1DB954]/55 bg-[#1DB954]/10'
                            : 'border-[#282828] bg-[#121212]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                            {pl.name}
                          </div>
                          <div className="text-[11px] text-[#B3B3B3] font-mono-num">
                            {pl.trackIds.length} track{pl.trackIds.length === 1 ? '' : 's'}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void toggleTrackInPlaylist(pl.id, activeTrack.id)}
                            className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                              hasCurrent
                                ? 'bg-[#1DB954]/20 text-[#1DB954] border border-[#1DB954]/35'
                                : 'bg-[#242424] hover:bg-[#282828] text-[#B3B3B3] hover:text-white'
                            }`}
                          >
                            {hasCurrent ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                            <span>{hasCurrent ? 'Added' : 'Add'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              playPlaylist(pl);
                              setShowPlaylistDrawer(false);
                            }}
                            className="px-3 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Play</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void deletePlaylist(pl.id)}
                            aria-label={`Delete playlist ${pl.name}`}
                            className="p-1.5 rounded-full bg-[#242424] hover:bg-rose-500/20 text-[#B3B3B3] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  // 1. EXPANDED VIEWPORT PLAYER (100dvh Viewport-Responsive — Zero Overflow/Clipping Below Screen!)
  if (playerExpanded) {
    const expandedMotionClass =
      collapseMode === 'to-corner'
        ? 'kfx-player-collapse-corner'
        : collapseMode === 'to-bar'
        ? 'kfx-player-collapse-bar'
        : expandOrigin === 'corner'
        ? 'kfx-player-expand-from-corner'
        : 'kfx-player-expand-in';

    const matchedArtistUser = users.find(
      (u) =>
        (activeTrack.uploaderId && u.uid === activeTrack.uploaderId) ||
        (u.stageName || u.displayName || '').trim().toLowerCase() ===
          (activeTrack.artistName || '').trim().toLowerCase()
    );
    const isVerifiedArtist = Boolean(matchedArtistUser?.artistVerified);
    const hasPublishedSynced = Boolean(
      songLyricsMap[activeTrack.id]?.status === 'published' &&
        Array.isArray(songLyricsMap[activeTrack.id]?.syncedLyrics) &&
        songLyricsMap[activeTrack.id]?.syncedLyrics.length > 0
    );
    const plainLyricsText = (activeTrack.lyrics || '').trim();
    const activeHasLyrics = hasPublishedSynced || plainLyricsText.length > 0;
    const isLyricsBackdropActive = showInlineKaraoke && activeHasLyrics;
    const activeCoverSrc =
      activeTrack.originalCoverUrl ||
      activeTrack.processedCoverUrl ||
      activeTrack.coverUrl ||
      DEFAULT_COVER_URL;

    const openExpandedArtistProfile = () => {
      setShowExpandedMoreMenu(false);
      setPlayerExpanded(false);
      if (matchedArtistUser) {
        openArtistProfilePage(matchedArtistUser);
      } else {
        openArtistProfilePage({
          artistName: activeTrack.artistName,
          uid: activeTrack.uploaderId,
          avatarUrl: activeTrack.coverUrl,
          genre: activeTrack.genre,
          verified: false,
        });
      }
    };

    return (
      <>
        <div
          onClick={() => setShowExpandedMoreMenu(false)}
          className={`fixed inset-0 z-[70] h-[100dvh] max-h-[100dvh] bg-[#121212] ${
            isLyricsBackdropActive ? '' : 'kfx-hero-streaks'
          } text-white flex flex-col overflow-hidden ${expandedMotionClass}`}
        >
          {/* Optional Muted Looping Canvas Background Video (Expanded Player Artwork View Only) */}
          {!isLyricsBackdropActive && resolvedCanvasUrl && !canvasVideoFailed && (
            <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#121212]" aria-hidden="true">
              <video
                ref={canvasVideoRef}
                key={`player-canvas-bg-${activeTrack.id}-${resolvedCanvasUrl}`}
                src={resolvedCanvasUrl}
                muted
                loop
                playsInline
                autoPlay={isPlaying}
                preload="auto"
                disablePictureInPicture
                onLoadedData={(e) => {
                  const el = e.currentTarget;
                  el.muted = true;
                  el.defaultMuted = true;
                  el.volume = 0;
                  setCanvasVideoReady(true);
                  if (isPlaying && el.paused) {
                    el.play()?.catch(() => {});
                  }
                }}
                onError={() => {
                  setCanvasVideoReady(false);
                  setCanvasVideoFailed(true);
                }}
                className={`w-full h-full object-cover object-center transition-opacity duration-500 ${
                  canvasVideoReady ? 'opacity-100' : 'opacity-0'
                }`}
              />
              <div
                className={`absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/80 transition-opacity duration-500 ${
                  canvasVideoReady ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>
          )}

          {/* Full-Bleed Actual Song Cover Art Behind Lyrics (Clear, Original Colors, Neutral Dark Scrim) */}
          {isLyricsBackdropActive && (
            <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#121212]" aria-hidden="true">
              <ResilientImage
                key={`player-lyrics-bg-${activeTrack.id}-${activeCoverSrc}`}
                src={activeCoverSrc}
                fallbackSrc={activeTrack.processedCoverUrl || activeTrack.coverUrl || DEFAULT_COVER_URL}
                storagePath={activeTrack.coverStoragePath}
                kind="cover"
                alt=""
                loading="eager"
                className="w-full h-full object-cover object-center opacity-95 transition-opacity duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/45 to-black/80" />
            </div>
          )}

          {/* Subtle Beat-Synced Ambient Glow (Only in Artwork mode so lyric cover colors stay untouched) */}
          {!isLyricsBackdropActive && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              <div
                ref={primaryGlowRef}
                className="kfx-beat-glow-layer absolute -top-24 left-1/2 -translate-x-1/2 w-[30rem] h-[30rem] rounded-full blur-3xl opacity-[0.14]"
                style={{
                  background:
                    'radial-gradient(circle, rgba(29,185,84,0.42) 0%, rgba(30,215,96,0.12) 48%, transparent 74%)',
                }}
              />
              <div
                ref={secondaryGlowRef}
                className="kfx-beat-glow-layer absolute -bottom-24 right-[-10%] w-[26rem] h-[26rem] rounded-full blur-3xl opacity-[0.1]"
                style={{
                  background:
                    'radial-gradient(circle, rgba(255,208,0,0.34) 0%, rgba(29,185,84,0.1) 48%, transparent 74%)',
                }}
              />
            </div>
          )}

          {/* Screen 4 Top Bar: ChevronDown Minimize left, Context center, Exit X & More ⋮ right */}
          <div className="relative z-20 flex items-center justify-between gap-3 max-w-2xl w-full mx-auto px-4 sm:px-6 pt-3 pb-2 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleMinimizeExpandedToBar();
              }}
              aria-label="Minimize music player"
              title="Minimize Player"
              className="w-10 h-10 rounded-full hover:bg-white/10 active:scale-95 flex items-center justify-center text-white transition cursor-pointer shrink-0"
            >
              <ChevronDown className="w-6 h-6" />
            </button>

            <div className="min-w-0 text-center">
              <div className="text-[10px] font-extrabold tracking-widest uppercase text-[#1DB954] truncate">
                {activePlaylist
                  ? `Playing from ${activePlaylist.name}`
                  : activeTrack.album || (activeTrack.isPremium ? 'Premium Audio' : 'Now Playing')}
              </div>
            </div>

            <div className="relative flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setShowExpandedMoreMenu((v) => !v)}
                aria-label="More playback options"
                title="Playback options"
                className="w-10 h-10 rounded-full hover:bg-white/10 active:scale-95 flex items-center justify-center text-white transition cursor-pointer"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={handleCloseMusicPlayer}
                aria-label="Stop and close music player"
                title="Stop & Close Player"
                className="w-9 h-9 rounded-full bg-[#181818] hover:bg-rose-500/25 border border-[#282828] flex items-center justify-center text-[#B3B3B3] hover:text-rose-200 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              {showExpandedMoreMenu && (
                <div className="absolute right-0 top-11 w-60 rounded-2xl bg-[#181818] border border-[#282828] shadow-2xl p-2 space-y-1 text-xs z-40">
                  <button
                    type="button"
                    onClick={() => {
                      setShowExpandedMoreMenu(false);
                      handleMinimizeExpandedToCorner();
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-[#242424] flex items-center gap-2.5 text-left font-bold cursor-pointer"
                  >
                    <Minimize2 className="w-4 h-4 text-[#1DB954]" />
                    <span>Dock Floating Artwork</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExpandedMoreMenu(false);
                      setDrawerTab('playlists');
                      setShowPlaylistDrawer(true);
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-[#242424] flex items-center gap-2.5 text-left font-bold cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#1DB954]" />
                    <span>Add to Playlist</span>
                  </button>
                  <button
                    type="button"
                    disabled={activeDlLocked || activeDlBusy}
                    onClick={() => {
                      if (activeDlLocked || activeDlBusy) return;
                      setShowExpandedMoreMenu(false);
                      void downloadTrack(activeTrack);
                    }}
                    title={
                      activeDlLocked
                        ? 'Listen longer to unlock download'
                        : 'Download MP3'
                    }
                    className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-left font-bold ${
                      activeDlLocked || activeDlBusy
                        ? 'opacity-60 text-zinc-400 cursor-not-allowed'
                        : 'hover:bg-[#242424] cursor-pointer'
                    }`}
                  >
                    {activeDlLocked ? (
                      <Lock className="w-4 h-4 text-[#FFD000]" />
                    ) : (
                      <Download className="w-4 h-4 text-[#1DB954]" />
                    )}
                    <span>
                      {activeDlBusy
                        ? 'Starting Download...'
                        : activeDlLocked
                        ? 'Locked · Preview First'
                        : isOwnerOrAdmin
                        ? 'Download MP3 (Free)'
                        : `Download MP3 (${coinEconomy.downloadChargeCoins} Coins)`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExpandedMoreMenu(false);
                      setSelectedLyricsTrack(activeTrack);
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-[#242424] flex items-center gap-2.5 text-left font-bold cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-[#FFD000]" />
                    <span>View Song Text &amp; Details</span>
                  </button>
                  <div className="px-3 py-2 rounded-xl bg-[#242424] flex items-center justify-between gap-2">
                    <span className="font-bold text-[#B3B3B3]">Speed</span>
                    <select
                      value={playbackRate}
                      onChange={(e) => setPlaybackRate(Number(e.target.value))}
                      aria-label="Playback speed"
                      className="bg-[#121212] border border-[#282828] rounded-lg px-2 py-1 text-xs font-bold text-white cursor-pointer"
                    >
                      <option value={0.75}>0.75x</option>
                      <option value={1}>1.0x</option>
                      <option value={1.25}>1.25x</option>
                      <option value={1.5}>1.5x</option>
                    </select>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-[#242424] flex items-center justify-between gap-2">
                    <span className="font-bold text-[#B3B3B3]">Sleep Timer</span>
                    <select
                      value={sleepTimerMinutes}
                      onChange={(e) => setSleepTimerMinutes(Number(e.target.value))}
                      aria-label="Sleep timer"
                      className="bg-[#121212] border border-[#282828] rounded-lg px-2 py-1 text-xs font-bold text-white cursor-pointer"
                    >
                      <option value={0}>Off</option>
                      <option value={15}>15 min</option>
                      <option value={30}>30 min</option>
                      <option value={60}>60 min</option>
                    </select>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-[#242424] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setVolume(volume > 0 ? 0 : 0.9)}
                      aria-label="Mute or unmute"
                      className="text-[#B3B3B3] hover:text-white cursor-pointer"
                    >
                      {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={volume}
                      onChange={(e) => setVolume(Number(e.target.value))}
                      aria-label="Volume"
                      className="flex-1 accent-[#1DB954] cursor-pointer"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExpandedMoreMenu(false);
                      void flagTrack(activeTrack);
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-rose-500/15 text-rose-300 flex items-center gap-2.5 text-left font-bold cursor-pointer"
                  >
                    <Flag className="w-4 h-4" />
                    <span>Report Song</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Screen 4 Main Body */}
          <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain">
            <div className="min-h-full max-w-xl w-full mx-auto px-5 sm:px-8 py-2 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col justify-between gap-3">
              {/* Centered Large Square Artwork (Or Full-Bleed Cover-Backed Lyrics Stage when toggled) */}
              <div className="flex-1 flex flex-col items-center justify-center my-auto gap-3 min-h-0 w-full">
                {!isLyricsBackdropActive ? (
                  <div className="relative shrink-0">
                    <div className="absolute -inset-3 rounded-3xl bg-gradient-to-tr from-[#1DB954]/25 via-[#1ED760]/15 to-[#FFD000]/25 blur-2xl opacity-75" />
                    <ResilientImage
                      src={activeCoverSrc}
                      fallbackSrc={activeTrack.processedCoverUrl || activeTrack.coverUrl || DEFAULT_COVER_URL}
                      storagePath={activeTrack.coverStoragePath}
                      kind="cover"
                      alt={activeTrack.title}
                      loading="eager"
                      className="relative w-[min(72vw,290px)] h-[min(72vw,290px)] sm:w-64 sm:h-64 md:w-72 md:h-72 max-h-[38dvh] aspect-square rounded-2xl object-cover shadow-2xl border border-[#282828]"
                    />
                  </div>
                ) : (
                  <div className="relative w-full flex-1 flex flex-col justify-center min-h-[220px] max-h-[44dvh] my-1 overflow-hidden">
                    <div className="relative z-10 flex items-center justify-between px-1 pb-2 text-xs font-bold shrink-0">
                      <span className="text-[#1DB954] drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
                        {hasPublishedSynced ? 'Synced Lyrics' : 'Lyrics'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowInlineKaraoke(false)}
                          aria-label="Show artwork"
                          className="hover:text-white transition text-white/90 px-2.5 py-1 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md cursor-pointer"
                        >
                          Artwork
                        </button>
                      </div>
                    </div>

                    {(() => {
                      const pubLyrics = songLyricsMap[activeTrack.id];
                      if (hasPublishedSynced && pubLyrics) {
                        return (
                          <KaraokeLyricsViewer
                            songTitle={activeTrack.title}
                            artistName={activeTrack.artistName}
                            coverUrl={activeCoverSrc}
                            lines={pubLyrics.syncedLyrics}
                            currentTimeSec={karaokePlayheadSec}
                            isPlaying={isPlaying}
                            wordSyncEnabled={
                              pubLyrics.synchronizationMethod === 'word' ||
                              pubLyrics.syncedLyrics.some(
                                (l) => Array.isArray(l.words) && l.words.length > 0
                              )
                            }
                            mode="normal"
                            hideHeader={true}
                            showTimestamps={false}
                            initialDisplayStyle="slide"
                            onSeekSec={(sec) => {
                              setKaraokePlayheadSec(sec);
                              seekTo(sec);
                            }}
                            onClose={() => setShowInlineKaraoke(false)}
                            compactHeightClass="max-h-[260px] sm:max-h-[300px]"
                          />
                        );
                      }

                      if (plainLyricsText) {
                        const lyricLines = plainLyricsText.split(/\r?\n/);
                        return (
                          <div
                            style={{
                              maskImage:
                                'linear-gradient(to bottom, transparent 0%, black 10%, black 88%, transparent 100%)',
                              WebkitMaskImage:
                                'linear-gradient(to bottom, transparent 0%, black 10%, black 88%, transparent 100%)',
                            }}
                            className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 sm:px-4 py-6 text-center space-y-2.5"
                          >
                            {lyricLines.map((line, lineIdx) => (
                              <p
                                key={`${activeTrack.id}_pl_${lineIdx}`}
                                className={
                                  line.trim()
                                    ? 'text-base sm:text-lg font-extrabold text-white/95 leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]'
                                    : 'h-3'
                                }
                              >
                                {line}
                              </p>
                            ))}
                          </div>
                        );
                      }

                      return (
                        <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-4 py-8 gap-2">
                          <p className="text-sm sm:text-base font-bold text-white/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                            No lyrics have been published for this release yet.
                          </p>
                          <button
                            type="button"
                            onClick={() => setSelectedLyricsTrack(activeTrack)}
                            className="px-3.5 py-1.5 rounded-full bg-black/55 hover:bg-black/75 text-xs font-extrabold text-[#1DB954] backdrop-blur-md cursor-pointer"
                          >
                            View Credits &amp; Info
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* Left-Aligned Title + Clickable Artist + Right Spotify Green Save Button */}
              <div className="space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-xl sm:text-2xl font-black tracking-tight text-white truncate">
                      {activeTrack.title}
                    </h2>
                    <button
                      type="button"
                      onClick={openExpandedArtistProfile}
                      className="mt-0.5 inline-flex items-center gap-1.5 text-sm text-[#B3B3B3] hover:text-[#1DB954] font-semibold max-w-full cursor-pointer"
                    >
                      <span className="truncate">{activeTrack.artistName}</span>
                      {isVerifiedArtist && (
                        <CheckCircle2 className="w-4 h-4 text-[#1DB954] shrink-0" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void toggleFavorite(activeTrack)}
                    aria-label={isFav ? 'Remove from saved' : 'Save track'}
                    title={isFav ? 'Saved' : 'Save'}
                    className={`w-11 h-11 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
                      isFav
                        ? 'text-[#1DB954]'
                        : 'text-[#B3B3B3] hover:text-[#1DB954]'
                    }`}
                  >
                    <KamweflexSaveIcon saved={isFav} className="w-6 h-6" />
                  </button>
                </div>

                {coinStatusBanner && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFD000]/15 border border-[#FFD000]/35 text-[#FFD000] text-[10px] sm:text-[11px] font-bold max-w-full">
                    <Coins className="w-3 h-3 text-[#FFD000] shrink-0" />
                    <span className="truncate">{coinStatusBanner}</span>
                  </div>
                )}

                {(() => {
                  const dist = distributionReleases.find((r) => r.trackId === activeTrack.id);
                  const verifiedLinks = (dist?.platforms || []).filter((p) => {
                    if (p.status !== 'live_verified' || !p.externalUrl) return false;
                    try {
                      const u = new URL(p.externalUrl);
                      return u.protocol === 'https:' || u.protocol === 'http:';
                    } catch {
                      return false;
                    }
                  });
                  if (verifiedLinks.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#B3B3B3]">
                        Listen On:
                      </span>
                      {verifiedLinks.map((p) => (
                        <a
                          key={p.platformId}
                          href={p.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#242424] hover:bg-[#1DB954] border border-[#282828] text-[11px] font-bold text-white hover:text-black transition-colors"
                        >
                          <span>{p.platformName}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  );
                })()}

                {/* Progress Scrubber */}
                <div className="space-y-1.5">
                  {jumpIndicator && (
                    <div className="flex justify-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#1DB954]/20 border border-[#1DB954]/45 text-[#1DB954] text-[10px] font-mono-num font-extrabold tracking-wide">
                        Jumped {jumpIndicator}
                      </span>
                    </div>
                  )}
                  <div className="relative h-1.5 rounded-full bg-[#282828] overflow-visible cursor-pointer">
                    <div
                      className="h-full rounded-full bg-[#1DB954] relative"
                      style={{ width: `${progressPct}%` }}
                    >
                      <span className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3 h-3 rounded-full bg-[#1DB954] shadow" />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={safeDuration}
                      step={0.5}
                      value={Math.min(currentTime, safeDuration)}
                      onChange={(e) => seekTo(Number(e.target.value))}
                      aria-label="Seek audio position"
                      className="absolute -top-2 inset-x-0 h-6 w-full opacity-0 cursor-pointer"
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono-num text-[#B3B3B3] font-semibold">
                    <span>{formatTime(currentTime)}</span>
                    <span>{formatTime(safeDuration)}</span>
                  </div>
                </div>

                {/* Screen 4 Main Transport Controls: Shuffle, Prev, -10s, Big Play Circle, +10s, Next, Repeat */}
                <div className="flex items-center justify-between gap-1 sm:gap-2 py-1">
                  <button
                    type="button"
                    onClick={toggleShuffle}
                    aria-label={shuffleEnabled ? 'Disable Shuffle' : 'Enable Shuffle'}
                    title={shuffleEnabled ? 'Shuffle: On' : 'Shuffle: Off'}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
                      shuffleEnabled ? 'text-[#1DB954]' : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    <Shuffle className="w-4.5 h-4.5" />
                  </button>

                  <button
                    type="button"
                    onClick={playPrevTrack}
                    aria-label="Previous track"
                    className="w-10 h-10 rounded-full hover:bg-white/10 text-white flex items-center justify-center transition cursor-pointer"
                  >
                    <SkipBack className="w-6 h-6 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const nextSec = Math.max(0, Math.min(safeDuration, currentTime - 10));
                      seekTo(nextSec);
                      setJumpIndicator('-10s');
                      if (jumpFeedbackTimerRef.current !== null) {
                        window.clearTimeout(jumpFeedbackTimerRef.current);
                      }
                      jumpFeedbackTimerRef.current = window.setTimeout(() => {
                        setJumpIndicator(null);
                      }, 1100);
                    }}
                    aria-label="Jump back 10 seconds"
                    title="Jump back 10s"
                    className="h-10 px-2 rounded-full hover:bg-white/10 text-[#B3B3B3] hover:text-white flex items-center gap-0.5 text-[11px] font-mono-num font-extrabold transition cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>10</span>
                  </button>

                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    className="w-16 h-16 rounded-full bg-white hover:bg-zinc-100 text-[#050505] flex items-center justify-center shadow-2xl transition transform active:scale-95 cursor-pointer shrink-0"
                  >
                    {isPlaying ? (
                      <Pause className="w-7 h-7 fill-current" />
                    ) : (
                      <Play className="w-7 h-7 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const nextSec = Math.max(0, Math.min(safeDuration, currentTime + 10));
                      seekTo(nextSec);
                      setJumpIndicator('+10s');
                      if (jumpFeedbackTimerRef.current !== null) {
                        window.clearTimeout(jumpFeedbackTimerRef.current);
                      }
                      jumpFeedbackTimerRef.current = window.setTimeout(() => {
                        setJumpIndicator(null);
                      }, 1100);
                    }}
                    aria-label="Jump forward 10 seconds"
                    title="Jump forward 10s"
                    className="h-10 px-2 rounded-full hover:bg-white/10 text-[#B3B3B3] hover:text-white flex items-center gap-0.5 text-[11px] font-mono-num font-extrabold transition cursor-pointer"
                  >
                    <span>10</span>
                    <RotateCw className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={playNextTrack}
                    aria-label="Next track"
                    className="w-10 h-10 rounded-full hover:bg-white/10 text-white flex items-center justify-center transition cursor-pointer"
                  >
                    <SkipForward className="w-6 h-6 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={cycleRepeatMode}
                    aria-label={`Repeat mode: ${repeatMode}`}
                    title={
                      repeatMode === 'one'
                        ? 'Repeat: Current Track'
                        : repeatMode === 'all'
                        ? 'Repeat: All Tracks'
                        : 'Repeat: Off'
                    }
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
                      repeatMode !== 'off' ? 'text-[#1DB954]' : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    {repeatMode === 'one' ? (
                      <Repeat1 className="w-4.5 h-4.5" />
                    ) : (
                      <Repeat className="w-4.5 h-4.5" />
                    )}
                  </button>
                </div>

                {/* Screen 4 Bottom Bar: Lyrics Pill Left, Download & Queue Right */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!activeHasLyrics}
                    onClick={() => {
                      if (activeHasLyrics) setShowInlineKaraoke((v) => !v);
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border text-xs font-extrabold transition ${
                      !activeHasLyrics
                        ? 'bg-[#181818]/60 border-[#282828] text-zinc-500 cursor-not-allowed opacity-70'
                        : isLyricsBackdropActive
                        ? 'bg-[#1DB954] border-[#1DB954] text-[#050505] cursor-pointer'
                        : 'bg-[#181818]/90 hover:bg-[#242424] border-[#282828] text-white cursor-pointer'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{!activeHasLyrics ? 'No Lyrics' : isLyricsBackdropActive ? 'Artwork' : 'Lyrics'}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={activeDlLocked || activeDlBusy}
                      onClick={() => {
                        if (!activeDlLocked && !activeDlBusy) {
                          void downloadTrack(activeTrack);
                        }
                      }}
                      aria-label={activeDlLocked ? 'Download locked until previewed' : 'Download MP3'}
                      title={
                        activeDlBusy
                          ? 'Starting download...'
                          : activeDlLocked
                          ? 'Listen longer to unlock download'
                          : isOwnerOrAdmin
                          ? 'Download MP3 (Free)'
                          : `Download MP3 (${coinEconomy.downloadChargeCoins} KM Coins)`
                      }
                      className={`h-10 rounded-full flex items-center justify-center transition ${
                        activeDlLocked || activeDlBusy
                          ? 'px-3 gap-1.5 bg-[#181818]/90 border border-[#FFD000]/35 text-[#FFD000] text-[11px] font-extrabold opacity-80 cursor-not-allowed'
                          : 'w-10 hover:bg-[#242424] text-[#B3B3B3] hover:text-[#1DB954] cursor-pointer'
                      }`}
                    >
                      {activeDlLocked ? (
                        <>
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span>Preview First</span>
                        </>
                      ) : (
                        <Download className="w-5 h-5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDrawerTab('queue');
                        setShowPlaylistDrawer(true);
                      }}
                      aria-label={`Open Queue (${playQueue.length})`}
                      title={`Queue (${playQueue.length})`}
                      className="w-10 h-10 rounded-full hover:bg-[#242424] text-[#B3B3B3] hover:text-white flex items-center justify-center transition cursor-pointer relative"
                    >
                      <ListMusic className="w-5 h-5" />
                      {playQueue.length > 0 && (
                        <span className="absolute top-1 right-1 px-1 rounded-full bg-[#1DB954] text-[#050505] text-[9px] font-mono-num font-black leading-tight">
                          {playQueue.length}
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        {renderPlaylistDrawer()}
      </>
    );
  }

  // 2. MINIMIZED BOTTOM-LEFT FLOATING ALBUM ARTWORK SHORTCUT (Tapping album cover maximizes straight into expanded player)
  if (minimizedToPill) {
    return (
      <div className="kfx-floating-artwork-in fixed bottom-3 left-3 z-50 overflow-hidden max-w-[calc(100vw-1.5rem)] rounded-2xl bg-[#181818]/95 backdrop-blur-xl border border-[#282828] text-white shadow-2xl p-2 pr-2.5 flex items-center gap-2.5">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            ref={primaryGlowRef}
            className="kfx-beat-glow-layer absolute -left-8 -top-8 w-28 h-28 rounded-full blur-xl opacity-[0.1]"
            style={{
              background:
                'radial-gradient(circle, rgba(29,185,84,0.42) 0%, transparent 72%)',
            }}
          />
          <div
            ref={secondaryGlowRef}
            className="kfx-beat-glow-layer absolute -right-8 -bottom-8 w-28 h-28 rounded-full blur-xl opacity-[0.08]"
            style={{
              background:
                'radial-gradient(circle, rgba(255,208,0,0.34) 0%, transparent 72%)',
            }}
          />
        </div>

        {/* Clickable Album Artwork Shortcut -> Restores & Maximizes Expanded Player */}
        <button
          type="button"
          onClick={handleMaximizeFromMinimized}
          aria-label={`Maximize player for ${activeTrack.title}`}
          title="Tap album artwork to maximize music player"
          className="relative z-10 group w-12 h-12 rounded-xl overflow-hidden border border-[#1DB954]/55 shadow-lg shrink-0 cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95 focus-visible:ring-2 focus-visible:ring-[#1DB954]"
        >
          <ResilientImage
            src={activeTrack.processedCoverUrl || activeTrack.coverUrl || BRAND_LOGO_URL}
            fallbackSrc={activeTrack.originalCoverUrl || activeTrack.coverUrl}
            storagePath={activeTrack.coverStoragePath}
            alt={activeTrack.title}
            loading="eager"
            className="w-full h-full object-cover"
          />
          <span
            aria-hidden="true"
            className="absolute bottom-0.5 right-0.5 w-4.5 h-4.5 rounded-md bg-black/80 border border-[#1DB954]/40 text-[#1DB954] flex items-center justify-center shadow group-hover:bg-[#1DB954] group-hover:text-[#050505] transition-colors"
          >
            <Maximize2 className="w-2.5 h-2.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={handleMaximizeFromMinimized}
          className="relative z-10 min-w-0 max-w-[125px] sm:max-w-[185px] text-left cursor-pointer group"
          title="Tap to expand music player"
        >
          <div className="text-xs font-extrabold truncate group-hover:text-[#1DB954] transition-colors">
            {activeTrack.title}
          </div>
          <div className="text-[10px] text-[#B3B3B3] truncate">
            {activeTrack.artistName}
          </div>
        </button>

        <button
          type="button"
          onClick={togglePlayPause}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="relative z-10 w-9 h-9 rounded-full bg-[#1DB954] hover:bg-[#1ED760] active:scale-95 text-[#050505] flex items-center justify-center shrink-0 cursor-pointer transition-transform shadow-md shadow-[#1DB954]/20"
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={handleMaximizeFromMinimized}
          aria-label="Maximize full music player"
          title="Maximize Full Player"
          className="relative z-10 px-2.5 py-1.5 rounded-xl bg-[#242424] hover:bg-[#2E2E2E] border border-[#282828] active:scale-95 text-[#B3B3B3] hover:text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
        >
          <Maximize2 className="w-3.5 h-3.5 text-[#1DB954]" />
          <span className="hidden sm:inline">Expand</span>
        </button>

        <button
          type="button"
          onClick={handleCloseMusicPlayer}
          aria-label="Stop and close music player"
          title="Stop & Close Music Player"
          className="relative z-10 p-2 sm:px-2.5 sm:py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-95 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition"
        >
          <X className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Exit</span>
        </button>
      </div>
    );
  }

  // Do not obstruct immersive full-screen Live Broadcast stage when collapsed
  if (activePage === ActivePageView.LIVE_BROADCAST) {
    return renderPlaylistDrawer();
  }

  // 3. COMPACT MOBILE BOTTOM MINI-PLAYER (< md) + DESKTOP BOTTOM PLAYER BAR (md+)
  return (
    <>
      {/* Mobile-Only Bottom Mini-Player Bar (< md) positioned cleanly above 64px MobileBottomNav */}
      <div
        role="region"
        aria-label="Mobile Bottom Mini-Player"
        aria-hidden={miniPlayerExiting || undefined}
        className={`md:hidden fixed bottom-[calc(4.35rem+env(safe-area-inset-bottom))] inset-x-2.5 z-40 rounded-2xl overflow-hidden bg-[#181818]/95 backdrop-blur-xl border border-[#282828] text-white shadow-[0_14px_38px_rgba(0,0,0,0.8)] ${
          miniPlayerExiting
            ? 'kfx-mini-player-exit'
            : miniShouldAnimateEnter
            ? 'kfx-mini-player-enter'
            : ''
        }`}
      >
        {/* Subtle Beat-Synced Ambient Glow */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            className="kfx-beat-glow-layer absolute -top-8 left-4 w-40 h-20 rounded-full blur-2xl opacity-[0.14]"
            style={{
              background: 'radial-gradient(circle, rgba(29,185,84,0.45) 0%, transparent 72%)',
            }}
          />
        </div>

        {/* Hairline Interactive Progress Bar */}
        <div className="relative z-10 h-1 bg-[#282828] w-full">
          <div
            className="h-full bg-gradient-to-r from-[#1DB954] via-[#1ED760] to-[#FFD000] transition-all duration-150"
            style={{ width: `${progressPct}%` }}
          />
          <input
            type="range"
            min={0}
            max={safeDuration}
            step={0.5}
            value={Math.min(currentTime, safeDuration)}
            onChange={(e) => seekTo(Number(e.target.value))}
            aria-label="Seek track"
            className="absolute -top-2 inset-x-0 h-5 w-full opacity-0 cursor-pointer"
          />
        </div>

        <div className="relative z-10 px-2.5 py-2 flex items-center justify-between gap-2">
          {/* Tap Artwork / Track Meta to Open Expanded Player */}
          <button
            type="button"
            onClick={handleExpandFromBar}
            aria-label={`Expand player for ${activeTrack.title}`}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group active:scale-[0.99] transition-transform"
          >
            <div className="relative shrink-0 w-11 h-11 rounded-xl overflow-hidden border border-[#1DB954]/45 bg-[#121212]">
              <ResilientImage
                src={activeTrack.processedCoverUrl || activeTrack.coverUrl || BRAND_LOGO_URL}
                fallbackSrc={activeTrack.originalCoverUrl || activeTrack.coverUrl}
                storagePath={activeTrack.coverStoragePath}
                alt={activeTrack.title}
                loading="eager"
                className="w-full h-full object-cover"
              />
              {activeTrack.isPremium && (
                <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#FFD000] text-[#050505] flex items-center justify-center shadow">
                  <Crown className="w-2 h-2" />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display font-extrabold text-xs text-white truncate group-hover:text-[#1DB954] transition-colors">
                {activeTrack.title}
              </div>
              <div className="text-[11px] text-[#B3B3B3] truncate flex items-center gap-1.5">
                <span className="truncate">{activeTrack.artistName}</span>
                <span className="text-[#1DB954]/60">•</span>
                <span className="font-mono-num shrink-0 text-[10px]">
                  {formatTime(currentTime)} / {formatTime(safeDuration)}
                </span>
              </div>
            </div>
          </button>

          {/* Touch-Friendly Mobile Mini-Player Controls (>= 44px hit targets) */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[#1DB954] hover:bg-[#1ED760] active:scale-95 text-[#050505] flex items-center justify-center shadow-lg shadow-[#1DB954]/25 cursor-pointer transition-transform"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                playNextTrack();
              }}
              aria-label="Next track"
              className="w-10 h-11 min-h-[44px] rounded-xl hover:bg-[#242424] active:scale-95 text-[#B3B3B3] hover:text-white flex items-center justify-center cursor-pointer transition"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleCloseMusicPlayer}
              aria-label="Close music player"
              className="w-9 h-11 min-h-[44px] rounded-xl text-zinc-400 hover:text-white hover:bg-rose-600/80 active:scale-95 flex items-center justify-center cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Bottom Player Bar (md+) */}
      <div
        aria-hidden={miniPlayerExiting || undefined}
        className={`hidden md:block fixed bottom-0 inset-x-0 z-40 overflow-hidden bg-[#181818]/95 backdrop-blur-xl border-t border-[#282828] text-white shadow-2xl ${
          miniPlayerExiting
            ? 'kfx-mini-player-exit'
            : miniShouldAnimateEnter
            ? 'kfx-mini-player-enter'
            : ''
        }`}
      >
        {/* Subtle Beat-Synced Ambient Glow */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div
            ref={primaryGlowRef}
            className="kfx-beat-glow-layer absolute -top-10 left-[8%] w-64 h-28 rounded-full blur-2xl opacity-[0.1]"
            style={{
              background:
                'radial-gradient(circle, rgba(29,185,84,0.4) 0%, transparent 72%)',
            }}
          />
          <div
            ref={secondaryGlowRef}
            className="kfx-beat-glow-layer absolute -bottom-10 right-[10%] w-64 h-28 rounded-full blur-2xl opacity-[0.07]"
            style={{
              background:
                'radial-gradient(circle, rgba(255,208,0,0.32) 0%, transparent 72%)',
            }}
          />
        </div>

        {/* Top thin progress bar */}
        <div className="relative z-10 h-1.5 bg-[#282828] w-full">
          <div
            className="h-full bg-gradient-to-r from-[#1DB954] via-[#1ED760] to-[#FFD000] transition-all duration-150"
            style={{ width: `${progressPct}%` }}
          />
          <input
            type="range"
            min={0}
            max={safeDuration}
            step={0.5}
            value={Math.min(currentTime, safeDuration)}
            onChange={(e) => seekTo(Number(e.target.value))}
            aria-label="Seek track"
            className="absolute inset-0 w-full opacity-0 cursor-pointer"
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Track Info (Clicking opens Expanded Player) */}
          <div
            onClick={handleExpandFromBar}
            className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 cursor-pointer group"
            title="Expand Music Player"
          >
            <div className="relative shrink-0">
              <ResilientImage
                src={activeTrack.processedCoverUrl || activeTrack.coverUrl || BRAND_LOGO_URL}
                fallbackSrc={activeTrack.originalCoverUrl || activeTrack.coverUrl}
                storagePath={activeTrack.coverStoragePath}
                alt={activeTrack.title}
                loading="eager"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl object-cover border border-[#282828]"
              />
              {activeTrack.isPremium && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#FFD000] text-[#050505] flex items-center justify-center shadow">
                  <Crown className="w-2.5 h-2.5" />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display font-bold text-xs sm:text-sm truncate group-hover:text-[#1DB954] transition">
                  {activeTrack.title}
                </span>
              </div>
              <div className="text-[11px] text-[#B3B3B3] truncate">
                {activeTrack.artistName} ·{' '}
                <span className="font-mono-num">
                  {formatTime(currentTime)} / {formatTime(safeDuration)}
                </span>
              </div>
            </div>
          </div>

          {/* Center: Previous / -10s / Play-Pause / +10s / Next */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                playPrevTrack();
              }}
              aria-label="Previous track"
              title="Previous Music"
              className="p-2 rounded-full hover:bg-[#242424] text-[#B3B3B3] hover:text-white cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                seekTo(Math.max(0, Math.min(safeDuration, currentTime - 10)));
              }}
              aria-label="Jump back 10 seconds"
              title="Jump back 10s"
              className="hidden lg:inline-flex items-center gap-0.5 px-2 py-1 rounded-full hover:bg-[#242424] text-[#B3B3B3] hover:text-white text-[10px] font-mono-num font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>10s</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shadow-lg shadow-[#1DB954]/25 cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                seekTo(Math.max(0, Math.min(safeDuration, currentTime + 10)));
              }}
              aria-label="Jump forward 10 seconds"
              title="Jump forward 10s"
              className="hidden lg:inline-flex items-center gap-0.5 px-2 py-1 rounded-full hover:bg-[#242424] text-[#B3B3B3] hover:text-white text-[10px] font-mono-num font-bold cursor-pointer"
            >
              <span>10s</span>
              <RotateCw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                playNextTrack();
              }}
              aria-label="Next track"
              title="Next Music"
              className="p-2 rounded-full hover:bg-[#242424] text-[#B3B3B3] hover:text-white cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Right: Playlists, Live Sync, Download, Expand, Minimize & Clear Exit */}
          <div className="flex items-center justify-end gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDrawerTab('queue');
                setShowPlaylistDrawer(true);
              }}
              title="Open Queue & Playlists"
              className="p-2 rounded-xl hover:bg-[#242424] text-[#1DB954] cursor-pointer"
            >
              <ListMusic className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleShuffle();
              }}
              title={shuffleEnabled ? 'Shuffle: On' : 'Shuffle: Off'}
              aria-label="Toggle Shuffle"
              className={`hidden sm:inline-flex p-2 rounded-xl hover:bg-[#242424] cursor-pointer ${
                shuffleEnabled ? 'text-[#1DB954]' : 'text-[#B3B3B3]'
              }`}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={activeDlLocked || activeDlBusy}
              onClick={(e) => {
                e.stopPropagation();
                if (!activeDlLocked && !activeDlBusy) {
                  void downloadTrack(activeTrack);
                }
              }}
              aria-label={activeDlLocked ? 'Download locked until previewed' : 'Download MP3'}
              title={
                activeDlBusy
                  ? 'Starting download...'
                  : activeDlLocked
                  ? 'Listen longer to unlock download'
                  : isOwnerOrAdmin
                  ? 'Download MP3 (Free)'
                  : `Download MP3 (${coinEconomy.downloadChargeCoins} KM Coins / ${formatNairaFromCoins(
                      coinEconomy.downloadChargeCoins,
                      coinEconomy.nairaPerCoin
                    )})`
              }
              className={`hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border ${
                activeDlLocked || activeDlBusy
                  ? 'bg-[#242424] text-[#FFD000] border-[#FFD000]/30 opacity-80 cursor-not-allowed'
                  : 'bg-[#1DB954]/15 text-[#1DB954] hover:bg-[#1DB954]/25 border-[#1DB954]/30 cursor-pointer'
              }`}
            >
              {activeDlLocked ? <Lock className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              <span>
                {activeDlBusy
                  ? 'Starting...'
                  : activeDlLocked
                  ? 'Preview First'
                  : 'MP3'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExpandFromBar}
              aria-label="Expand player"
              title="Expand Player"
              className="p-2 rounded-xl hover:bg-[#242424] text-[#B3B3B3] hover:text-white cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMinimizedToPill(true);
              }}
              aria-label="Minimize music player"
              title="Minimize Player to Corner"
              className="p-2 rounded-xl hover:bg-[#242424] text-[#B3B3B3] hover:text-[#1DB954] cursor-pointer"
            >
              <Minimize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleCloseMusicPlayer}
              aria-label="Exit and close music player"
              title="Exit & Close Music Player"
              className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-sm cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden min-[420px]:inline">Exit</span>
            </button>
          </div>
        </div>
      </div>
      {renderPlaylistDrawer()}
    </>
  );
};

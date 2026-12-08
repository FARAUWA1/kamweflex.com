import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../firebase';
import { ResilientImage } from './ResilientImage';
import { usePlatform } from '../context/PlatformContext';
import {
  DocAiScreenshotRef,
  DocAiSourceRef,
  formatNairaFromCoins,
  getSafeNairaRate,
} from '../types';
import {
  compareByWebsiteRanking,
  computePopulatedStyleSections,
  computeRankedArtists,
} from '../utils/searchAndStyles';
import { resolveApiUrl } from '../utils/apiUrl';
import { useRegisterBackOverlay } from '../utils/backNavigation';

interface AiChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  sources?: DocAiSourceRef[];
  screenshots?: DocAiScreenshotRef[];
  latencyMs?: number;
  cached?: boolean;
  grounded?: boolean;
  viaVoice?: boolean;
  failedQuery?: string;
}

type VoiceRecorderState = 'idle' | 'recording' | 'review';

// Tiny silent WAV used during user gestures to unlock HTMLAudioElement playback across browsers
const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const WELCOME_GREETING =
  'Welcome to Kamweflex! Ask any question about uploading music, Albums & Playlists, KFX Wallet & Paystack deposits, Karaoke Studio, Live Broadcasts, or troubleshooting — every answer links directly to verified Kamweflex Help Guides and screenshots.';

// Strict refusal reply for non-admins
const ADMIN_PROHIBITED_REPLY = 'Not allowed.';

const QUICK_QUESTIONS = [
  'How do I upload music to Kamweflex?',
  'How do KM Coins, Paystack deposits, and withdrawals work?',
  'How do I use Karaoke Studio and sync lyrics?',
  'How do Live Broadcasts, Albums, and Playlists work?',
];

function isProhibitedAdminOrCoinShareQuery(rawText: string): boolean {
  const q = String(rawText || '').toLowerCase();
  if (!q) return false;

  const adminPatterns = [
    /\badmin\b/,
    /\badministrator\b/,
    /\bsuper\s*admin\b/,
    /\bmoderator\b/,
    /\bauditor\b/,
    /\bmaster\s*control/,
    /\bteam\s*&\s*admin/,
    /\baudit\s*log/,
    /\bcontrol\s*dashboard\b/,
    /\bmoderation\s*panel\b/,
    /\bdocumentation\s*manager\b/,
    /\bdoc\s*index\b/,
  ];

  const coinSharePatterns = [
    /\b(admin|platform|website|owner|company|ceo|house)\b[\s\S]{0,40}\b(share|cut|split|commission|percentage|percent|profit|revenue)\b/,
    /\b(share|cut|split|commission|percentage|percent|profit|revenue)\b[\s\S]{0,40}\b(of\s*coin|km\s*coin|coins|admin|platform|owner|website)\b/,
    /\bwhere\s+(do|does)\s+the\s+(rest|remaining|other)\s+(of\s+the\s+)?coins?\s+go\b/,
    /\bwho\s+(gets|keeps|takes|receives)\s+the\s+(rest|remaining|other|difference)\b/,
    /\bhow\s+(much|many\s+coins?)\s+does\s+(kamweflex|the\s+platform|the\s+website|the\s+owner|the\s+ceo)\s+(get|keep|take|make|earn)\b/,
  ];

  return adminPatterns.some((rx) => rx.test(q)) || coinSharePatterns.some((rx) => rx.test(q));
}

function sanitizeTextForSpeech(raw: string): string {
  return String(raw || '')
    .replace(/[*#_`~]+/g, '')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\bfarauwa\s+zira\s+chipa\b/gi, 'Farauwa Zira Chipa')
    .replace(/\bkamweflex\b/gi, 'Kamweflex')
    .replace(/\bKM\b/g, 'K M')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatTimerMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio'));
    reader.readAsDataURL(blob);
  });
}

const WAVEFORM_BAR_COUNT = 18;

export const KamweflexAiAgent: React.FC = () => {
  const {
    showAiAgentModal,
    setShowAiAgentModal,
    themeSettings,
    coinEconomy,
    tracks,
    users,
    liveBroadcasts,
    currentProfile,
    firebaseUser,
    isAdmin,
    aiInitialPrompt,
    setAiInitialPrompt,
    openHelpDoc,
  } = usePlatform();

  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome_init',
      role: 'model',
      text: WELCOME_GREETING,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');

  // Strict 3-state manual voice recorder: idle -> recording -> review
  const [voiceState, setVoiceState] = useState<VoiceRecorderState>('idle');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [waveformBars, setWaveformBars] = useState<number[]>(() =>
    Array.from({ length: WAVEFORM_BAR_COUNT }, () => 18)
  );
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string>('');
  const [recordedDurationSec, setRecordedDurationSec] = useState(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [previewCurrentSec, setPreviewCurrentSec] = useState(0);
  const [voiceSubmitting, setVoiceSubmitting] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  // Per-message manual audio TTS playback controls
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [isSpeechPaused, setIsSpeechPaused] = useState(false);
  const [loadingTtsMsgId, setLoadingTtsMsgId] = useState<string | null>(null);

  // Screenshot lightbox preview inside AI modal
  const [lightboxShot, setLightboxShot] = useState<DocAiScreenshotRef | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const ttsAudioElRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const synthKeepAliveRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Manual recorder hardware refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingStartedMsRef = useRef<number>(0);
  const discardOnStopRef = useRef<boolean>(false);

  const loadingRef = useRef(false);
  useEffect(() => {
    loadingRef.current = loading;
  }, [loading]);

  // Preload browser speech voices quietly without ever triggering auto-speech
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // ignore
      }
    }
  }, []);

  const unlockVoicePlaybackGesture = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      if (!ttsAudioElRef.current) {
        ttsAudioElRef.current = new Audio(SILENT_UNLOCK_WAV);
      }
      const el = ttsAudioElRef.current;
      el.muted = false;
      el.volume = 1;
      if (el.paused && (!el.src || el.src === SILENT_UNLOCK_WAV)) {
        el.src = SILENT_UNLOCK_WAV;
        const p = el.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            el.pause();
            el.currentTime = 0;
          }).catch(() => {
            // ignore
          });
        }
      }
    } catch {
      // ignore
    }

    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // ignore
      }
    }
  }, []);

  const stopAllTtsPlayback = useCallback(() => {
    if (ttsAbortRef.current) {
      try {
        ttsAbortRef.current.abort();
      } catch {
        // ignore
      }
      ttsAbortRef.current = null;
    }
    if (synthKeepAliveRef.current !== null) {
      window.clearInterval(synthKeepAliveRef.current);
      synthKeepAliveRef.current = null;
    }
    if (ttsAudioElRef.current) {
      try {
        ttsAudioElRef.current.onended = null;
        ttsAudioElRef.current.onerror = null;
        ttsAudioElRef.current.pause();
        ttsAudioElRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setSpeakingMessageId(null);
    setIsSpeechPaused(false);
    setLoadingTtsMsgId(null);
  }, []);

  const releaseRecorderHardware = useCallback(() => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // ignore
      }
      audioCtxRef.current = null;
    }
    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
    }
    if (mediaStreamRef.current) {
      try {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      } catch {
        // ignore
      }
      mediaStreamRef.current = null;
    }
    setWaveformBars(Array.from({ length: WAVEFORM_BAR_COUNT }, () => 18));
  }, []);

  const clearRecordedReview = useCallback(() => {
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.pause();
        previewAudioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    setIsPreviewPlaying(false);
    setPreviewCurrentSec(0);
    setRecordedBlob(null);
    setRecordedDurationSec(0);
    setRecordedPreviewUrl((prev) => {
      if (prev) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          // ignore
        }
      }
      return '';
    });
    setVoiceState('idle');
  }, []);

  const getBearerHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (firebaseUser) {
      try {
        const token = await firebaseUser.getIdToken();
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      } catch {
        // continue without Bearer header (defaults to visitor)
      }
    }
    return headers;
  }, [firebaseUser]);

  // Public live platform manifest (strictly zero Admin features or coin-split internals)
  const publicPlatformManifest = useMemo(() => {
    const rate = getSafeNairaRate(coinEconomy.nairaPerCoin);
    const approvedTracks = tracks.filter((t) => t.status === 'approved');
    const approvedSongs = approvedTracks.filter((t) => t.mediaType !== 'video');
    const approvedVideos = approvedTracks.filter((t) => t.mediaType === 'video');
    const populatedStyles = computePopulatedStyleSections(tracks);
    const topRankedReleases = [...approvedTracks]
      .sort(compareByWebsiteRanking)
      .slice(0, 8)
      .map((t, idx) => ({
        rank: idx + 1,
        title: t.title,
        artistName: t.artistName,
        genre: t.genre,
        mediaType: t.mediaType === 'video' ? 'video' : 'audio',
        streams: t.streams || 0,
        isPremium: Boolean(t.isPremium),
      }));
    const trendingArtists = computeRankedArtists(tracks, users)
      .slice(0, 6)
      .map((a) => ({
        artistName: a.artistName,
        genre: a.genre,
        releases: a.releaseCount,
        streams: a.totalStreams,
      }));

    const conversionLabel = `${coinEconomy.coinUnitAmount || 1} KM Coin = ₦${
      coinEconomy.nairaUnitAmount || rate
    } Naira (1 Coin = ${formatNairaFromCoins(1, rate)})`;

    return {
      brandName: themeSettings.brandTitle || 'Kamweflex',
      founderOwnerCeo: 'Farauwa Zira Chipa (co-founder, CEO, and owner of Kamweflex)',
      viewerAccountType:
        currentProfile?.artistVerified || currentProfile?.role === 'artist' ? 'artist' : 'listener',
      catalog: {
        approvedMusicTracks: approvedSongs.length,
        approvedVideos: approvedVideos.length,
        activeLiveBroadcastsCount: liveBroadcasts.filter((b) => b.status === 'live').length,
        activeHomepageStyles: populatedStyles.map((s) => ({
          style: s.label,
          releasesCount: s.items.length,
        })),
        topRankedReleases,
        trendingArtists,
      },
      kmCoinEconomy: {
        kmAbbreviationPronunciation: 'KM of Kamwe Coin is called K M',
        conversionDisplay: conversionLabel,
        freeUploadMode: coinEconomy.freeUploadMode,
        standardMusicUploadFeeCoins: coinEconomy.standardUploadFeeCoins,
        standardVideoUploadFeeCoins: coinEconomy.standardVideoUploadFeeCoins,
        premiumMusicUploadFeeCoins: coinEconomy.premiumUploadFeeCoins,
        premiumVideoUploadFeeCoins: coinEconomy.premiumVideoUploadFeeCoins,
        freeReleaseArtistRoyaltyRule: '1 KM Coin per 100 plays (credited silently in background)',
        premiumReleaseRetentionRule: 'Permanent forever on Kamweflex',
        premiumMusicStreamCostCoins: coinEconomy.premiumStreamTotalCoins,
        premiumVideoStreamCostCoins: coinEconomy.premiumVideoStreamTotalCoins,
        musicDownloadCostCoins: coinEconomy.downloadChargeCoins,
        videoDownloadCostCoins: coinEconomy.videoDownloadChargeCoins,
        minWithdrawalCoins: coinEconomy.minWithdrawalCoins,
        minSyncGiftCoins: coinEconomy.minSyncGiftCoins,
      },
      liveBroadcastPlatform: {
        mode: 'Vertical portrait TikTok-style Live Feed',
        activeStreams: liveBroadcasts.filter((b) => b.status === 'live').length,
      },
    };
  }, [
    themeSettings.brandTitle,
    coinEconomy,
    tracks,
    users,
    liveBroadcasts,
    currentProfile,
  ]);

  const buildClientFastFallback = useCallback(
    (question: string): string => {
      if (!isAdmin && isProhibitedAdminOrCoinShareQuery(question)) {
        return ADMIN_PROHIBITED_REPLY;
      }
      const q = question.toLowerCase();
      const econ = publicPlatformManifest.kmCoinEconomy;
      const liveInfo = publicPlatformManifest.liveBroadcastPlatform;
      const cat = publicPlatformManifest.catalog;

      const parts: string[] = [];

      if (
        /\b(owners?|founders?|co-founders?|cofounders?|ceo|farauwa|zira|chipa|who\s+(created|owns|founded|started|built|made|runs|leads))\b/.test(
          q
        )
      ) {
        parts.push('Farauwa Zira Chipa is the co-founder, CEO, and owner of Kamweflex.');
      }

      if (/\b(karaoke|lyrics?|sync\s+lyrics?|timestamp|lrc)\b/.test(q)) {
        parts.push(
          'In Karaoke Studio, open any release Lyrics panel or Artist Dashboard -> Karaoke & Lyrics Sync, import plain lyrics, press Play, and tap Sync Next Line (or Spacebar) at each vocal line start — offline edits auto-save and publish safely.'
        );
      }

      if (/\b(live|broadcast|stream|gift|calls?|video\s+calls?|voice\s+calls?|private\s+chat)\b/.test(q)) {
        parts.push(
          `Open the Live Broadcast page for the vertical portrait live feed (${liveInfo.activeStreams} active right now) to watch verified artists, send floating reactions, gift KM Coins, or open Private Chat for 1-on-1 messaging and calls.`
        );
      }

      if (/\b(uploads?|uploading|album\s*art|artist\s+dashboard|publish)\b/.test(q)) {
        parts.push(
          `Open Quick Upload or Artist Dashboard -> Upload Media, add your audio/video file, square cover artwork, title, and genre style, and submit (${
            econ.freeUploadMode === 'free'
              ? 'Standard Free Upload is currently 0 K M Coins'
              : `Standard Upload is ${econ.standardMusicUploadFeeCoins} K M Coins`
          }; Premium releases remain permanent forever).`
        );
      }

      if (/\b(coins?|naira|wallets?|withdraw|payouts?|paystack|deposits?|banks?)\b/.test(q)) {
        parts.push(
          `Live K M Coin rate: ${econ.conversionDisplay}. Fund your KFX Wallet securely via Paystack Naira checkout, and verified Artists can withdraw earnings to Nigerian banks starting from ${econ.minWithdrawalCoins} K M Coins.`
        );
      }

      if (parts.length > 0) {
        return parts.join(' ');
      }

      return `Kamweflex (${econ.conversionDisplay}), founded by Farauwa Zira Chipa, features ${cat.approvedMusicTracks} songs and ${cat.approvedVideos} videos across ${cat.activeHomepageStyles.length} active styles. Open the Kamweflex Help & Documentation Centre for step-by-step visual guides.`;
    },
    [isAdmin, publicPlatformManifest]
  );

  // Per-message manual audio TTS playback (Play / Pause / Resume / Stop)
  const handleToggleMessageVoice = useCallback(
    async (msg: AiChatMessage) => {
      unlockVoicePlaybackGesture();

      // If this message is currently playing/paused, toggle Pause <-> Resume
      if (speakingMessageId === msg.id) {
        const audio = ttsAudioElRef.current;
        const usingNativeAudio =
          audio && audio.src && audio.src !== SILENT_UNLOCK_WAV && !audio.ended;

        if (isSpeechPaused) {
          if (usingNativeAudio) {
            try {
              await audio.play();
              setIsSpeechPaused(false);
              return;
            } catch {
              // fall through
            }
          }
          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            try {
              window.speechSynthesis.resume();
              setIsSpeechPaused(false);
              return;
            } catch {
              // fall through
            }
          }
        } else {
          if (usingNativeAudio && !audio.paused) {
            audio.pause();
            setIsSpeechPaused(true);
            return;
          }
          if (
            typeof window !== 'undefined' &&
            'speechSynthesis' in window &&
            window.speechSynthesis.speaking
          ) {
            window.speechSynthesis.pause();
            setIsSpeechPaused(true);
            return;
          }
        }
      }

      // Otherwise stop previous audio and start speaking this message
      stopAllTtsPlayback();
      const clean = sanitizeTextForSpeech(msg.text);
      if (!clean) return;

      setSpeakingMessageId(msg.id);
      setIsSpeechPaused(false);
      setLoadingTtsMsgId(msg.id);

      let finished = false;
      const finishOnce = () => {
        if (finished) return;
        finished = true;
        if (synthKeepAliveRef.current !== null) {
          window.clearInterval(synthKeepAliveRef.current);
          synthKeepAliveRef.current = null;
        }
        setSpeakingMessageId((prev) => (prev === msg.id ? null : prev));
        setIsSpeechPaused(false);
        setLoadingTtsMsgId((prev) => (prev === msg.id ? null : prev));
      };

      // Try natural server neural TTS (/api/ai/tts) first, then Web Speech API fallback
      let serverTtsWorked = false;
      try {
        const controller = new AbortController();
        ttsAbortRef.current = controller;
        const timer = window.setTimeout(() => controller.abort(), 5500);
        const resp = await fetch(resolveApiUrl('/api/ai/tts'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ text: clean }),
        });
        window.clearTimeout(timer);
        ttsAbortRef.current = null;

        if (resp.ok) {
          const data = await resp.json().catch(() => ({}));
          if (data?.audioBase64) {
            if (!ttsAudioElRef.current) {
              ttsAudioElRef.current = new Audio();
            }
            const audio = ttsAudioElRef.current;
            audio.pause();
            audio.src = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
            audio.volume = 1;
            audio.muted = false;
            audio.onended = () => finishOnce();
            audio.onerror = () => finishOnce();
            setLoadingTtsMsgId(null);
            await audio.play();
            serverTtsWorked = true;
          }
        }
      } catch {
        // Fallback to Web Speech API quietly; text/sources remain untouched
      }

      if (serverTtsWorked) return;
      setLoadingTtsMsgId(null);

      // Web Speech API fallback
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          window.speechSynthesis.resume();
          const voices = window.speechSynthesis.getVoices() || [];
          const utter = new SpeechSynthesisUtterance(clean);
          const preferredVoice =
            voices.find(
              (v) =>
                v.lang.toLowerCase().startsWith('en') &&
                /(natural|google|samantha|daniel|aria|jenny|guy|nigeria)/i.test(v.name)
            ) || voices.find((v) => v.lang.toLowerCase().startsWith('en'));
          if (preferredVoice) utter.voice = preferredVoice;
          utter.rate = 1.02;
          utter.onend = () => finishOnce();
          utter.onerror = () => finishOnce();
          synthKeepAliveRef.current = window.setInterval(() => {
            try {
              if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
                window.speechSynthesis.pause();
                window.speechSynthesis.resume();
              }
            } catch {
              // ignore
            }
          }, 9500);
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // ignore
        }
      }

      finishOnce();
    },
    [isSpeechPaused, speakingMessageId, stopAllTtsPlayback, unlockVoicePlaybackGesture]
  );

  // Send written text prompt via SSE + grounded RAG fallback
  const askAgent = useCallback(
    async (questionText: string) => {
      const clean = questionText.trim();
      if (!clean || loadingRef.current) return;

      stopAllTtsPlayback();
      setVoiceError(null);

      const nowTs = Date.now();
      const userMsg: AiChatMessage = {
        id: `u_${nowTs}`,
        role: 'user',
        text: clean,
      };
      const priorHistory = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
      setMessages((prev) => [...prev, userMsg]);
      setInput('');

      if (!isAdmin && isProhibitedAdminOrCoinShareQuery(clean)) {
        setMessages((prev) => [
          ...prev,
          {
            id: `m_${Date.now()}`,
            role: 'model',
            text: ADMIN_PROHIBITED_REPLY,
            sources: [],
            screenshots: [],
            grounded: true,
          },
        ]);
        return;
      }

      setLoading(true);
      loadingRef.current = true;
      setStatusLabel('Searching Kamweflex Knowledge Base...');
      const streamModelId = `m_${nowTs + 1}`;
      let createdStreamBubble = false;
      let streamedText = '';
      let metaSources: DocAiSourceRef[] = [];
      let metaScreenshots: DocAiScreenshotRef[] = [];
      let metaLatency: number | undefined;
      let metaCached = false;

      const controller = new AbortController();
      const hardDeadline = window.setTimeout(() => controller.abort(), 14000);

      try {
        const headers = await getBearerHeaders();
        const resp = await fetch(resolveApiUrl('/api/ai/agent-stream'), {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            message: clean,
            history: priorHistory,
            platformManifest: publicPlatformManifest,
          }),
        });

        if (!resp.ok || !resp.body) {
          throw new Error('Streaming connection unavailable');
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });
          const lines = sseBuffer.split('\n');
          sseBuffer = lines.pop() || '';

          for (const rawLine of lines) {
            const trimmed = rawLine.trim();
            if (!trimmed.startsWith('data:')) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr) continue;
            try {
              const payload = JSON.parse(jsonStr) as {
                delta?: string;
                replace?: string;
                done?: boolean;
                sources?: DocAiSourceRef[];
                screenshots?: DocAiScreenshotRef[];
                latencyMs?: number;
                cached?: boolean;
                grounded?: boolean;
              };

              if (Array.isArray(payload.sources)) {
                metaSources = payload.sources;
              }
              if (Array.isArray(payload.screenshots)) {
                metaScreenshots = payload.screenshots;
              }
              if (typeof payload.latencyMs === 'number') {
                metaLatency = payload.latencyMs;
              }
              if (typeof payload.cached === 'boolean') {
                metaCached = payload.cached;
              }

              if (typeof payload.replace === 'string' && payload.replace.length > 0) {
                streamedText = payload.replace;
                if (!createdStreamBubble) {
                  createdStreamBubble = true;
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: streamModelId,
                      role: 'model',
                      text: streamedText,
                      sources: metaSources,
                      screenshots: metaScreenshots,
                      latencyMs: metaLatency,
                      cached: metaCached,
                      grounded: true,
                    },
                  ]);
                } else {
                  const snapshot = streamedText;
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === streamModelId
                        ? {
                            ...m,
                            text: snapshot,
                            sources: metaSources,
                            screenshots: metaScreenshots,
                            latencyMs: metaLatency,
                            cached: metaCached,
                            grounded: true,
                          }
                        : m
                    )
                  );
                }
              } else if (payload.delta) {
                streamedText += payload.delta;
                setStatusLabel('');
                if (!createdStreamBubble) {
                  createdStreamBubble = true;
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: streamModelId,
                      role: 'model',
                      text: streamedText,
                      sources: metaSources,
                      screenshots: metaScreenshots,
                      latencyMs: metaLatency,
                      cached: metaCached,
                      grounded: true,
                    },
                  ]);
                } else {
                  const snapshot = streamedText;
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === streamModelId
                        ? {
                            ...m,
                            text: snapshot,
                            sources: metaSources,
                            screenshots: metaScreenshots,
                            latencyMs: metaLatency,
                            cached: metaCached,
                            grounded: true,
                          }
                        : m
                    )
                  );
                }
              } else if (payload.done) {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === streamModelId
                      ? {
                          ...m,
                          sources: metaSources,
                          screenshots: metaScreenshots,
                          latencyMs: metaLatency,
                          cached: metaCached,
                          grounded: true,
                        }
                      : m
                  )
                );
              }
            } catch {
              // ignore partial SSE JSON fragment
            }
          }
        }

        const resolvedText = streamedText.trim() || buildClientFastFallback(clean);
        if (!createdStreamBubble) {
          setMessages((prev) => [
            ...prev,
            {
              id: streamModelId,
              role: 'model',
              text: resolvedText,
              sources: metaSources,
              screenshots: metaScreenshots,
              latencyMs: metaLatency,
              cached: metaCached,
              grounded: true,
            },
          ]);
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamModelId
                ? {
                    ...m,
                    text: resolvedText,
                    sources: metaSources,
                    screenshots: metaScreenshots,
                    latencyMs: metaLatency,
                    cached: metaCached,
                    grounded: true,
                  }
                : m
            )
          );
        }
      } catch {
        // Fallback to non-streaming /api/ai/agent before local client fallback
        try {
          const headers = await getBearerHeaders();
          const resp = await fetch(resolveApiUrl('/api/ai/agent'), {
            method: 'POST',
            headers,
            body: JSON.stringify({
              message: clean,
              history: priorHistory,
              platformManifest: publicPlatformManifest,
            }),
          });
          if (resp.ok) {
            const data = await resp.json();
            const replyText = String(data?.reply || '').trim() || buildClientFastFallback(clean);
            const fallbackMsg: AiChatMessage = {
              id: streamModelId,
              role: 'model',
              text: replyText,
              sources: Array.isArray(data?.sources) ? data.sources : [],
              screenshots: Array.isArray(data?.screenshots) ? data.screenshots : [],
              latencyMs: typeof data?.latencyMs === 'number' ? data.latencyMs : undefined,
              cached: Boolean(data?.cached),
              grounded: Boolean(data?.grounded),
            };
            if (!createdStreamBubble) {
              setMessages((prev) => [...prev, fallbackMsg]);
            } else {
              setMessages((prev) => prev.map((m) => (m.id === streamModelId ? fallbackMsg : m)));
            }
            return;
          }
        } catch {
          // continue to offline-resilient fallback
        }

        const offlineFallback = streamedText.trim() || buildClientFastFallback(clean);
        const offlineMsg: AiChatMessage = {
          id: streamModelId,
          role: 'model',
          text: offlineFallback,
          sources: metaSources,
          screenshots: metaScreenshots,
          failedQuery: clean,
        };
        if (!createdStreamBubble) {
          setMessages((prev) => [...prev, offlineMsg]);
        } else {
          setMessages((prev) => prev.map((m) => (m.id === streamModelId ? offlineMsg : m)));
        }
      } finally {
        window.clearTimeout(hardDeadline);
        setLoading(false);
        loadingRef.current = false;
        setStatusLabel('');
      }
    },
    [
      buildClientFastFallback,
      getBearerHeaders,
      isAdmin,
      messages,
      publicPlatformManifest,
      stopAllTtsPlayback,
    ]
  );

  // Strict manual recording start (NEVER auto-stops on silence or pauses)
  const startManualRecording = useCallback(async () => {
    unlockVoicePlaybackGesture();
    stopAllTtsPlayback();
    setVoiceError(null);
    clearRecordedReview();
    releaseRecorderHardware();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setVoiceError(
        'Microphone recording is not supported in this browser. Please type your question or try Chrome/Safari.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;
      recordedChunksRef.current = [];
      discardOnStopRef.current = false;

      const preferredMime =
        typeof MediaRecorder !== 'undefined' &&
        typeof MediaRecorder.isTypeSupported === 'function' &&
        MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : typeof MediaRecorder !== 'undefined' &&
            typeof MediaRecorder.isTypeSupported === 'function' &&
            MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalElapsedSec = Math.max(
          1,
          Math.round((Date.now() - recordingStartedMsRef.current) / 1000)
        );
        // Immediately release mic tracks & audio analyzer
        if (meterTimerRef.current !== null) {
          window.clearInterval(meterTimerRef.current);
          meterTimerRef.current = null;
        }
        if (elapsedTimerRef.current !== null) {
          window.clearInterval(elapsedTimerRef.current);
          elapsedTimerRef.current = null;
        }
        if (audioCtxRef.current) {
          try {
            void audioCtxRef.current.close();
          } catch {
            // ignore
          }
          audioCtxRef.current = null;
        }
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
          mediaStreamRef.current = null;
        }
        mediaRecorderRef.current = null;

        if (discardOnStopRef.current) {
          recordedChunksRef.current = [];
          setVoiceState('idle');
          return;
        }

        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        recordedChunksRef.current = [];

        if (blob.size < 120) {
          setVoiceError('Recording was empty. Hold your question clearly and tap Record again.');
          setVoiceState('idle');
          return;
        }

        const objectUrl = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedPreviewUrl(objectUrl);
        setRecordedDurationSec(finalElapsedSec);
        setPreviewCurrentSec(0);
        setIsPreviewPlaying(false);
        setVoiceState('review');
      };

      // Live visualizer metering ONLY — strictly ZERO silence detection or auto-stop!
      const WinAudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (WinAudioCtx) {
        try {
          const ctx = new WinAudioCtx();
          audioCtxRef.current = ctx;
          if (ctx.state === 'suspended') {
            void ctx.resume();
          }
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          analyser.smoothingTimeConstant = 0.65;
          src.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);
          meterTimerRef.current = window.setInterval(() => {
            analyser.getByteFrequencyData(bins);
            const nextBars: number[] = [];
            for (let i = 0; i < WAVEFORM_BAR_COUNT; i += 1) {
              const raw = bins[i % bins.length] || 0;
              nextBars.push(Math.max(14, Math.min(100, Math.round((raw / 255) * 100))));
            }
            setWaveformBars(nextBars);
          }, 70);
        } catch {
          // Recording works cleanly even if AudioContext meter is blocked
        }
      }

      recordingStartedMsRef.current = Date.now();
      setRecordingSeconds(0);
      elapsedTimerRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.floor((Date.now() - recordingStartedMsRef.current) / 1000));
      }, 250);

      setVoiceState('recording');
      recorder.start(200);
    } catch (err) {
      releaseRecorderHardware();
      setVoiceState('idle');
      const msg =
        err instanceof Error && /permission|denied|notallowed/i.test(err.name + err.message)
          ? 'Microphone access was denied. Allow mic permission in your browser settings to record.'
          : 'Could not access your microphone. Check device permissions and try again.';
      setVoiceError(msg);
    }
  }, [clearRecordedReview, releaseRecorderHardware, stopAllTtsPlayback, unlockVoicePlaybackGesture]);

  const handleStopManualRecording = useCallback(() => {
    discardOnStopRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
        return;
      } catch {
        // fall through to manual cleanup
      }
    }
    releaseRecorderHardware();
    setVoiceState('idle');
  }, [releaseRecorderHardware]);

  const handleCancelManualRecording = useCallback(() => {
    discardOnStopRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
        return;
      } catch {
        // fall through
      }
    }
    releaseRecorderHardware();
    setVoiceState('idle');
  }, [releaseRecorderHardware]);

  // Explicit click-only voice submission from review state -> /api/ai/voice-ask
  const handleSendRecordedVoice = useCallback(async () => {
    if (!recordedBlob || voiceSubmitting || loadingRef.current) return;

    unlockVoicePlaybackGesture();
    stopAllTtsPlayback();
    setVoiceError(null);
    setVoiceSubmitting(true);
    setLoading(true);
    loadingRef.current = true;
    setStatusLabel('Transcribing voice & searching Kamweflex Knowledge Base...');

    const blobSnapshot = recordedBlob;
    const priorHistory = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));

    try {
      const audioBase64 = await blobToBase64(blobSnapshot);
      const headers = await getBearerHeaders();
      const resp = await fetch(resolveApiUrl('/api/ai/voice-ask'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          audioBase64,
          mimeType: blobSnapshot.type || 'audio/webm',
          history: priorHistory,
          platformManifest: publicPlatformManifest,
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(String(data?.error || 'Voice transcription failed.'));
      }

      const transcript = String(data?.transcript || '').trim();
      if (!transcript) {
        setVoiceError(
          'No clear speech was detected in your recording. Keep the recording or try Record Again.'
        );
        return;
      }

      let replyText = String(data?.reply || '').trim();
      let sources: DocAiSourceRef[] = Array.isArray(data?.sources) ? data.sources : [];
      let screenshots: DocAiScreenshotRef[] = Array.isArray(data?.screenshots)
        ? data.screenshots
        : [];

      if (!isAdmin && isProhibitedAdminOrCoinShareQuery(transcript)) {
        replyText = ADMIN_PROHIBITED_REPLY;
        sources = [];
        screenshots = [];
      } else if (!replyText) {
        replyText = buildClientFastFallback(transcript);
      }

      const nowId = Date.now();
      setMessages((prev) => [
        ...prev,
        { id: `u_${nowId}`, role: 'user', text: transcript, viaVoice: true },
        {
          id: `m_${nowId + 1}`,
          role: 'model',
          text: replyText,
          sources,
          screenshots,
          latencyMs: typeof data?.latencyMs === 'number' ? data.latencyMs : undefined,
          cached: Boolean(data?.cached),
          grounded: Boolean(data?.grounded ?? true),
        },
      ]);

      // Clear reviewed clip only after successful transcription + delivery
      clearRecordedReview();
    } catch (err) {
      setVoiceError(
        err instanceof Error
          ? `${err.message} Your recording is still preserved — click SEND TO AI to retry.`
          : 'Could not send voice note. Click SEND TO AI to retry.'
      );
    } finally {
      setVoiceSubmitting(false);
      setLoading(false);
      loadingRef.current = false;
      setStatusLabel('');
    }
  }, [
    buildClientFastFallback,
    clearRecordedReview,
    getBearerHeaders,
    isAdmin,
    messages,
    publicPlatformManifest,
    recordedBlob,
    stopAllTtsPlayback,
    unlockVoicePlaybackGesture,
    voiceSubmitting,
  ]);

  // Consume deep-linked prompt when opened from any "Ask Kamweflex AI" guide button
  useEffect(() => {
    if (showAiAgentModal && aiInitialPrompt.trim()) {
      const prompt = aiInitialPrompt.trim();
      setAiInitialPrompt('');
      void askAgent(prompt);
    }
  }, [showAiAgentModal, aiInitialPrompt, setAiInitialPrompt, askAgent]);

  // Clean up mic/audio hardware cleanly whenever modal closes or component unmounts
  useEffect(() => {
    if (!showAiAgentModal) {
      discardOnStopRef.current = true;
      releaseRecorderHardware();
      clearRecordedReview();
      stopAllTtsPlayback();
      setLightboxShot(null);
      setVoiceError(null);
    }
  }, [showAiAgentModal, clearRecordedReview, releaseRecorderHardware, stopAllTtsPlayback]);

  useEffect(() => {
    return () => {
      discardOnStopRef.current = true;
      releaseRecorderHardware();
      stopAllTtsPlayback();
    };
  }, [releaseRecorderHardware, stopAllTtsPlayback]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, voiceState]);

  useRegisterBackOverlay(
    'ai_agent_modal',
    showAiAgentModal,
    () => setShowAiAgentModal(false),
    64
  );
  useRegisterBackOverlay(
    'ai_agent_lightbox',
    Boolean(showAiAgentModal && lightboxShot),
    () => setLightboxShot(null),
    82
  );

  if (!showAiAgentModal) return null;

  const togglePreviewPlayPause = () => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play().then(() => setIsPreviewPlaying(true)).catch(() => setIsPreviewPlaying(false));
    } else {
      audio.pause();
      setIsPreviewPlaying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-2.5 sm:p-4">
      <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#121212] text-white border-b border-[#282828] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0">
              <ResilientImage
                src={BRAND_LOGO_URL}
                kind="logo"
                alt="Kamweflex AI"
                className="w-10 h-10 rounded-2xl object-cover border border-[#1DB954]/50"
              />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#1DB954] border-2 border-[#121212] flex items-center justify-center">
                <Bot className="w-2.5 h-2.5 text-[#050505]" />
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-display text-sm sm:text-base font-extrabold truncate">
                  Kamweflex AI Guide
                </h3>
                <span className="text-[10px] font-bold text-[#1DB954]">· Docs & Visual Help</span>
              </div>
              <p className="text-[11px] text-[#B3B3B3] truncate">
                Grounded answers with official guides, annotated screenshots & manual voice notes
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openHelpDoc('getting-started')}
              title="Open Full Kamweflex Help & Documentation Centre"
              className="px-2.5 py-1.5 rounded-full bg-[#242424] hover:bg-[#282828] border border-[#282828] text-zinc-100 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#1DB954]" />
              <span className="hidden sm:inline">Help Centre</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopAllTtsPlayback();
                clearRecordedReview();
                setVoiceError(null);
                setMessages([
                  {
                    id: `welcome_${Date.now()}`,
                    role: 'model',
                    text: WELCOME_GREETING,
                  },
                ]);
              }}
              title="Reset Conversation"
              className="p-2 rounded-full bg-[#242424] hover:bg-[#282828] border border-[#282828] text-zinc-200 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowAiAgentModal(false)}
              aria-label="Close Kamweflex AI Agent"
              className="p-2 rounded-full bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Starter Prompts */}
        <div className="px-4 py-2.5 bg-zinc-50 dark:bg-[#242424] border-b border-zinc-200 dark:border-[#282828] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <Bot className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading || voiceState === 'recording'}
              onClick={() => {
                unlockVoicePlaybackGesture();
                void askAgent(q);
              }}
              className="px-2.5 py-1 rounded-full bg-white dark:bg-[#121212] hover:border-[#1DB954] border border-zinc-200 dark:border-[#282828] text-[11px] font-bold text-zinc-700 dark:text-zinc-200 whitespace-nowrap transition cursor-pointer disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 min-h-[260px]">
          {messages.map((m) => {
            const isAi = m.role === 'model';
            const isThisSpeaking = speakingMessageId === m.id;
            const isThisPaused = isThisSpeaking && isSpeechPaused;
            const isThisLoadingTts = loadingTtsMsgId === m.id;

            return (
              <div
                key={m.id}
                className={`flex items-start gap-2.5 ${isAi ? 'justify-start' : 'justify-end'}`}
              >
                {isAi && (
                  <div className="w-7 h-7 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#15803D] dark:text-[#1DB954] flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                    isAi
                      ? 'bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-900 dark:text-zinc-100'
                      : 'kfx-neon-btn bg-gradient-to-r from-[#1DB954] to-[#1ED760] text-[#050505] font-semibold'
                  }`}
                >
                  {!isAi && m.viaVoice && (
                    <div className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider opacity-80 mb-0.5">
                      <Mic className="w-3 h-3" />
                      <span>Voice Note</span>
                    </div>
                  )}

                  <div className="whitespace-pre-wrap">{m.text}</div>

                  {/* Grounded Guide Citations */}
                  {isAi && Array.isArray(m.sources) && m.sources.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-zinc-200/80 dark:border-[#282828] space-y-1.5">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                        Verified Help Guides
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {m.sources.map((src) => (
                          <button
                            key={src.slug}
                            type="button"
                            onClick={() => openHelpDoc(src.slug)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954] text-[11px] font-bold text-zinc-800 dark:text-zinc-200 transition cursor-pointer text-left"
                          >
                            <BookOpen className="w-3 h-3 text-[#15803D] dark:text-[#1DB954] shrink-0" />
                            <span className="truncate max-w-[190px]">{src.title}</span>
                            <ExternalLink className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Clickable Annotated Screenshots */}
                  {isAi && Array.isArray(m.screenshots) && m.screenshots.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-zinc-200/80 dark:border-[#282828] space-y-1.5">
                      <div className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                        <ImageIcon className="w-3 h-3 text-[#15803D] dark:text-[#1DB954]" />
                        <span>Visual Guide Screenshots (Click to Zoom)</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {m.screenshots.map((shot) => (
                          <button
                            key={`${m.id}_${shot.src}`}
                            type="button"
                            onClick={() => setLightboxShot(shot)}
                            className="group text-left rounded-xl overflow-hidden bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954] transition cursor-pointer"
                          >
                            <div className="relative aspect-[16/10] bg-zinc-900 overflow-hidden">
                              <img
                                src={shot.src}
                                alt={shot.alt}
                                loading="lazy"
                                className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition"
                              />
                              <span className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-black/70 text-white opacity-90 group-hover:bg-[#1DB954] group-hover:text-[#050505] transition">
                                <Maximize2 className="w-3 h-3" />
                              </span>
                            </div>
                            <div className="px-2 py-1.5 text-[10px] font-bold text-zinc-700 dark:text-zinc-300 line-clamp-2">
                              {shot.articleTitle}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Per-Message Manual Voice Playback + Retry Bar */}
                  {isAi && (
                    <div className="mt-2 pt-1.5 flex items-center justify-between gap-2 text-[10px] text-zinc-500 dark:text-[#B3B3B3]">
                      <div className="flex items-center gap-1.5 font-mono-num">
                        {typeof m.latencyMs === 'number' && (
                          <span>
                            {m.latencyMs}ms{m.cached ? ' · cached' : ''}
                          </span>
                        )}
                        {m.failedQuery && (
                          <button
                            type="button"
                            onClick={() => void askAgent(m.failedQuery!)}
                            className="px-2 py-0.5 rounded-md bg-[#FFD000]/15 text-[#D97706] dark:text-[#FFD000] font-bold cursor-pointer"
                          >
                            Retry live answer
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleToggleMessageVoice(m)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border font-bold transition cursor-pointer ${
                            isThisSpeaking
                              ? 'border-[#1DB954] bg-[#1DB954]/15 text-[#15803D] dark:text-[#1DB954]'
                              : 'border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#121212] text-zinc-700 dark:text-zinc-200 hover:border-[#1DB954]'
                          }`}
                        >
                          {isThisLoadingTts ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>Loading Audio</span>
                            </>
                          ) : isThisSpeaking && !isThisPaused ? (
                            <>
                              <Pause className="w-3 h-3" />
                              <span>Pause</span>
                            </>
                          ) : isThisSpeaking && isThisPaused ? (
                            <>
                              <Play className="w-3 h-3" />
                              <span>Resume</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" />
                              <span>Play Voice</span>
                            </>
                          )}
                        </button>

                        {isThisSpeaking && (
                          <button
                            type="button"
                            onClick={stopAllTtsPlayback}
                            title="Stop Voice Playback"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#121212] text-rose-600 dark:text-rose-400 font-bold hover:border-rose-500 cursor-pointer"
                          >
                            <Square className="w-2.5 h-2.5 fill-current" />
                            <span>Stop</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {loading && statusLabel && (
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-[#B3B3B3] font-semibold">
              <Loader2 className="w-3.5 h-3.5 text-[#1DB954] animate-spin" />
              <span>{statusLabel}</span>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Voice Error Alert */}
        {voiceError && (
          <div className="mx-3 mb-2 px-3 py-2 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center justify-between gap-2">
            <span>{voiceError}</span>
            <button
              type="button"
              onClick={() => setVoiceError(null)}
              aria-label="Dismiss voice error"
              className="p-1 rounded-lg hover:bg-rose-500/20 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* STATE 2: Strict Manual Recording Bar (Zero Silence Cutoff) */}
        {voiceState === 'recording' && (
          <div className="mx-3 mb-2 p-3 rounded-2xl bg-zinc-950 text-white border border-rose-500/50 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                <span className="text-xs font-extrabold text-rose-300 truncate">
                  Recording Manually — Take your time (stops only when you click Stop)
                </span>
              </div>
              <span className="font-mono-num text-xs font-black text-white bg-zinc-900 px-2 py-0.5 rounded-lg border border-zinc-800 shrink-0">
                {formatTimerMmSs(recordingSeconds)}
              </span>
            </div>

            {/* Live Waveform Bars */}
            <div className="h-9 px-2 rounded-xl bg-[#121212] border border-[#282828] flex items-center justify-between gap-1">
              {waveformBars.map((pct, idx) => (
                <div
                  key={idx}
                  className="flex-1 rounded-full bg-[#1DB954] transition-all duration-75"
                  style={{ height: `${Math.max(12, pct)}%`, opacity: 0.4 + pct / 160 }}
                />
              ))}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelManualRecording}
                className="px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStopManualRecording}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop Recording</span>
              </button>
            </div>
          </div>
        )}

        {/* STATE 3: Manual Review Card (Audio Preview + Delete / Record Again / SEND TO AI) */}
        {voiceState === 'review' && recordedPreviewUrl && (
          <div className="mx-3 mb-2 p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-[#1DB954]/40 space-y-2.5">
            <audio
              ref={previewAudioRef}
              src={recordedPreviewUrl}
              onTimeUpdate={() => {
                if (previewAudioRef.current) {
                  setPreviewCurrentSec(Math.floor(previewAudioRef.current.currentTime || 0));
                }
              }}
              onEnded={() => {
                setIsPreviewPlaying(false);
                setPreviewCurrentSec(0);
              }}
              className="hidden"
            />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={togglePreviewPlayPause}
                  aria-label={isPreviewPlaying ? 'Pause recording preview' : 'Play recording preview'}
                  className="w-9 h-9 rounded-full kfx-neon-btn bg-gradient-to-r from-[#1DB954] to-[#1ED760] hover:brightness-105 text-[#050505] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {isPreviewPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-zinc-900 dark:text-white truncate">
                    Voice Note Ready to Review
                  </div>
                  <div className="text-[11px] font-mono-num text-zinc-500 dark:text-[#B3B3B3]">
                    {formatTimerMmSs(previewCurrentSec)} / {formatTimerMmSs(recordedDurationSec)} · Review before sending
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={voiceSubmitting}
                  onClick={clearRecordedReview}
                  className="px-2.5 py-1.5 rounded-full bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] hover:border-rose-500 text-rose-600 dark:text-rose-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  disabled={voiceSubmitting}
                  onClick={() => void startManualRecording()}
                  className="px-2.5 py-1.5 rounded-full bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954] text-zinc-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Mic className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
                  <span>Record Again</span>
                </button>
              </div>

              <button
                type="button"
                disabled={voiceSubmitting || loading}
                onClick={() => void handleSendRecordedVoice()}
                className="px-4 py-1.5 rounded-full kfx-neon-btn bg-gradient-to-r from-[#1DB954] to-[#1ED760] hover:brightness-105 text-[#050505] text-xs font-black inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {voiceSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>SEND TO AI</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Composer Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            unlockVoicePlaybackGesture();
            void askAgent(input);
          }}
          className="p-3.5 border-t border-zinc-200 dark:border-[#282828] bg-zinc-50/80 dark:bg-[#121212] flex items-center gap-2"
        >
          <button
            type="button"
            disabled={loading || voiceSubmitting || voiceState !== 'idle'}
            onClick={() => void startManualRecording()}
            title="Record a manual voice question (review before sending)"
            className="px-3 py-2.5 rounded-full font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 bg-zinc-900 dark:bg-[#242424] hover:bg-zinc-800 dark:hover:bg-[#282828] text-white border border-[#282828] transition cursor-pointer disabled:opacity-45"
          >
            <Mic className="w-4 h-4 text-[#1DB954]" />
            <span className="hidden sm:inline">Record</span>
          </button>

          <input
            type="text"
            value={input}
            disabled={voiceState === 'recording'}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              voiceState === 'recording'
                ? 'Recording voice... click Stop Recording when finished'
                : 'Ask a question or click Record to send a voice note...'
            }
            className="flex-1 px-3.5 py-2.5 rounded-full bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-[#1DB954] disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={loading || !input.trim() || voiceState === 'recording'}
            className="px-4 py-2.5 rounded-full kfx-neon-btn bg-gradient-to-r from-[#1DB954] to-[#1ED760] hover:brightness-105 text-[#050505] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>
        </form>
      </div>

      {/* Inline Visual Guide Screenshot Lightbox */}
      {lightboxShot && (
        <div
          className="fixed inset-0 z-[85] bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setLightboxShot(null)}
        >
          <div
            className="w-full max-w-4xl rounded-3xl bg-[#181818] border border-[#282828] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#282828] flex items-center justify-between gap-2 text-white">
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#1DB954] truncate">
                  {lightboxShot.articleTitle}
                </div>
                <div className="text-[11px] text-[#B3B3B3] truncate">{lightboxShot.caption}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const slug = lightboxShot.articleSlug;
                    setLightboxShot(null);
                    openHelpDoc(slug);
                  }}
                  className="px-3 py-1.5 rounded-full kfx-neon-btn bg-gradient-to-r from-[#1DB954] to-[#1ED760] hover:brightness-105 text-[#050505] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Open Full Guide</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxShot(null)}
                  aria-label="Close screenshot preview"
                  className="p-1.5 rounded-full bg-[#242424] hover:bg-[#282828] text-zinc-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-3 flex items-center justify-center bg-black">
              <img
                src={lightboxShot.src}
                alt={lightboxShot.alt}
                className="max-w-full max-h-[76dvh] rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

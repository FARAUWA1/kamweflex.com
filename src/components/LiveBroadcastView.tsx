import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Coins,
  Crown,
  Disc3,
  Eye,
  Filter,
  Flag,
  Gift,
  Hand,
  Heart,
  History,
  Loader2,
  LogOut,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  MoreHorizontal,
  Music2,
  Pause,
  Pin,
  PinOff,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Share2,
  ShieldAlert,
  Sliders,
  Sparkles,
  SwitchCamera,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { ResilientImage } from './ResilientImage';
import {
  KAMWEFLEX_DEFAULT_GIFTS,
  KamweflexGiftSvg,
  LiveGiftCelebrationOverlay,
  resolveGiftVisualKey,
} from './LiveGiftVisuals';
import { useRegisterBackOverlay } from '../utils/backNavigation';
import { filterActiveLiveBroadcasts } from '../utils/liveBroadcastFilter';
import {
  acquireWidePortraitCameraStream,
  getVideoTrackZoomCapabilities,
  setVideoTrackZoom,
  type VideoTrackZoomCapabilities,
} from '../utils/liveCameraConstraints';
import {
  ActivePageView,
  GiftCatalogItem,
  GiftCategory,
  LiveBroadcastActivityRecap,
  LiveBroadcastCategory,
  LiveBroadcastComment,
  LiveBroadcastSession,
  LiveMusicChallengeSummaryRecord,
  formatNairaFromCoins,
} from '../types';

const BROADCAST_CATEGORIES: LiveBroadcastCategory[] = [
  'Music Showcase',
  'Acoustic',
  'DJ Set',
  'Freestyle',
  'Behind the Scenes',
  'Chat & Q&A',
];

const GIFT_CATEGORY_TABS: Array<'All' | GiftCategory> = [
  'All',
  'Popular',
  'Music',
  'Luxury',
  'Royal',
];

const REPORT_REASONS = [
  'Harassment or Hate Speech',
  'Spam or Scam Links',
  'Inappropriate or Explicit Content',
  'Copyright / Unauthorized Audio',
  'Other Safety Concern',
];

const STAGE_VIDEO_FILTERS = [
  { id: 'natural', label: 'Natural', className: '' },
  { id: 'warm', label: 'Warm Stage', className: 'brightness-105 contrast-105 saturate-125 sepia-[0.14]' },
  { id: 'studio', label: 'Studio Crisp', className: 'brightness-105 contrast-125 saturate-110' },
  { id: 'golden', label: 'Golden Hour', className: 'brightness-110 contrast-105 saturate-150 sepia-[0.22]' },
] as const;

type StageVideoFilterId = (typeof STAGE_VIDEO_FILTERS)[number]['id'];

const CHALLENGE_CATEGORIES: Array<
  'Freestyle' | 'Vocal Duel' | 'Beat Battle' | 'Acoustic Cover' | 'Lyric Clash'
> = ['Freestyle', 'Vocal Duel', 'Beat Battle', 'Acoustic Cover', 'Lyric Clash'];

const StageParticipantVideo = React.memo(function StageParticipantVideo({
  stream,
  muted,
  wideMode,
  stageZoomScale = 1,
  mirror,
  filterClassName,
  hiddenVideo,
  onAutoplayBlocked,
}: {
  stream: MediaStream | null;
  muted: boolean;
  wideMode: boolean;
  stageZoomScale?: number;
  mirror?: boolean;
  filterClassName?: string;
  hiddenVideo?: boolean;
  onAutoplayBlocked?: () => void;
}) {
  const vidRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = vidRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.muted = muted;
    if (stream) {
      el.play().catch(() => {
        if (!muted) {
          el.muted = true;
          onAutoplayBlocked?.();
          el.play().catch(() => {});
        }
      });
    }
  }, [stream, muted, onAutoplayBlocked]);

  const safeScale = wideMode ? 1 : Math.min(1.6, Math.max(1.0, stageZoomScale));
  const mirrorFactor = mirror ? -1 : 1;

  return (
    <video
      ref={vidRef}
      autoPlay
      playsInline
      muted={muted}
      style={{
        transform: `scaleX(${safeScale * mirrorFactor}) scaleY(${safeScale})`,
        transformOrigin: '50% 35%',
      }}
      className={`w-full h-full transition-opacity duration-200 ${
        wideMode ? 'object-contain' : 'object-cover'
      } ${filterClassName || ''} ${
        hiddenVideo ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    />
  );
});

type LiveFeedTab = 'for_you' | 'following' | 'popular' | 'recent';

interface StageFloatingHeart {
  id: string;
  x: number;
  y: number;
  color: string;
  drift: number;
  rot: number;
  scale: number;
}

const TIKTOK_HEART_COLORS = [
  '#FE2C55',
  '#FF4D6D',
  '#FF758F',
  '#1DB954',
  '#FFD000',
  '#25F4EE',
];

function formatEndedTimestamp(epochMs?: number): string {
  if (!epochMs || epochMs <= 0) return 'Recently ended';
  try {
    return new Date(epochMs).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recently ended';
  }
}

const BLOCKED_CREATORS_STORAGE_KEY = 'kfx_blocked_broadcasters_v1';

function readBlockedCreatorIds(): string[] {
  try {
    const raw = window.localStorage.getItem(BLOCKED_CREATORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function writeBlockedCreatorIds(ids: string[]): void {
  try {
    window.localStorage.setItem(BLOCKED_CREATORS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

function formatDurationClock(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec < 0) return '00:00';
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = Math.floor(totalSec % 60);
  const mm = mins < 10 ? `0${mins}` : `${mins}`;
  const ss = secs < 10 ? `0${secs}` : `${secs}`;
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

function formatCompactCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.floor(n));
}

const RefFlameSvg: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      d="M12.4 2.2c.6 3.6 3.9 5.5 5.4 8.7 1.3 2.7.9 6.2-1.4 8.3-1.2 1.1-2.8 1.8-4.4 1.8-3.4 0-6.2-2.6-6.2-6.1 0-2.6 1.5-5.3 3.4-7.1-.1 1.7.8 2.9 1.9 3.2-.6-2.8.1-6.2 1.3-8.8Z"
      fill="#FFD60A"
    />
    <path
      d="M12.1 11.4c1.3 1.4 2.2 2.9 2.2 4.6 0 1.6-1.1 2.9-2.5 2.9s-2.5-1.2-2.5-2.8c0-1.4.8-2.6 2.8-4.7Z"
      fill="#FF9F0A"
    />
  </svg>
);

const RefPlanetSvg: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="6.2" fill="#C084FC" />
    <circle cx="10.2" cy="9.8" r="2.2" fill="#E9D5FF" opacity="0.7" />
    <ellipse
      cx="12"
      cy="12"
      rx="10.2"
      ry="3.1"
      transform="rotate(-24 12 12)"
      fill="none"
      stroke="#E879F9"
      strokeWidth="1.9"
    />
  </svg>
);

const RefTrophySvg: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
    <path d="M8 5h12v6.5c0 3.6-2.7 6.5-6 6.5s-6-2.9-6-6.5V5Z" fill="#FFC800" />
    <path d="M8 7H5.5C4.7 7 4 7.7 4 8.5v1.3C4 12 5.7 13.7 7.8 14" fill="none" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
    <path d="M20 7h2.5c.8 0 1.5.7 1.5 1.5v1.3c0 2.2-1.7 3.9-3.8 4.2" fill="none" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
    <rect x="12.2" y="17.8" width="3.6" height="4.2" rx="0.8" fill="#F59E0B" />
    <rect x="8.8" y="21.6" width="10.4" height="3" rx="1.4" fill="#FFD60A" />
    <circle cx="14" cy="11" r="2.6" fill="none" stroke="#FFFBEB" strokeWidth="1.3" opacity="0.75" />
  </svg>
);

const RefCommentDotsSvg: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
    <path
      d="M14 4.2C8.1 4.2 3.4 8.4 3.4 13.6c0 2.3.9 4.4 2.5 6.1-.3 1.7-1.1 3.3-1.8 4.1 2.2-.1 4.3-.9 5.7-1.8 1.3.4 2.7.7 4.2.7 5.9 0 10.6-4.2 10.6-9.4S19.9 4.2 14 4.2Z"
      fill="#FFFFFF"
    />
    <circle cx="9.6" cy="13.6" r="1.55" fill="#18181B" />
    <circle cx="14" cy="13.6" r="1.55" fill="#18181B" />
    <circle cx="18.4" cy="13.6" r="1.55" fill="#18181B" />
  </svg>
);

const RefShareArrowSvg: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
    <path
      d="M15.8 5.4v5.2C9.2 10.9 5.2 14.9 3.6 22c2.8-3.7 6.8-5.6 12.2-5.6v5.2l9-8.1-9-8.1Z"
      fill="#FFFFFF"
    />
  </svg>
);

const RefGiftBoxSvg: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
    <path d="M9.4 7.6C7.5 7.6 6.7 5.2 8.6 4.4c1.9-.8 4.3 1.4 5.4 3.2Z" fill="#FF9EC4" />
    <path d="M18.6 7.6c1.9 0 2.7-2.4.8-3.2-1.9-.8-4.3 1.4-5.4 3.2Z" fill="#FF9EC4" />
    <rect x="4" y="8" width="20" height="5" rx="1.6" fill="#FF4D8D" />
    <rect x="5.6" y="12.6" width="16.8" height="11.4" rx="2" fill="#EC1D6C" />
    <rect x="12.2" y="8" width="3.6" height="16" fill="#FFD1E3" />
    <rect x="5.6" y="12.6" width="16.8" height="1.2" fill="#BE185D" opacity="0.45" />
  </svg>
);

const RefRechargeCoinSvg: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
    <circle cx="13" cy="14" r="10.2" fill="#FFB800" stroke="#FDE68A" strokeWidth="1.5" />
    <circle cx="13" cy="14" r="7.4" fill="none" stroke="#FFFBEB" strokeWidth="1.1" opacity="0.65" />
    <polygon points="13,9.2 14.3,12.2 17.5,12.5 15,14.6 15.8,17.8 13,16.1 10.2,17.8 11,14.6 8.5,12.5 11.7,12.2" fill="#FFFBEB" />
    <circle cx="21" cy="20.2" r="5.2" fill="#FE2C55" stroke="#09090B" strokeWidth="1.2" />
    <path d="M21 17.7v5M18.5 20.2h5" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" />
  </svg>
);

const RefSmileySvg: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="9" cy="10" r="1.2" fill="currentColor" />
    <circle cx="15" cy="10" r="1.2" fill="currentColor" />
    <path d="M8.5 14.2c.9 1.6 2.1 2.3 3.5 2.3s2.6-.7 3.5-2.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const QUICK_EMOJI_LIST = ['❤️', '🔥', '👏', '😂', '😍', '🙏', '💎', '🎵', '👑', '🎉', '💯', '✨'];

export const LiveBroadcastView: React.FC = () => {
  const {
    firebaseUser,
    currentProfile,
    users,
    tracks,
    isAdmin,
    setActivePage,
    liveBroadcasts,
    inactiveLiveBroadcasts,
    activeLiveBroadcast,
    isBroadcastingLive,
    isLiveKitTransportActive,
    broadcastConnectionStatus,
    localBroadcastStream,
    remoteBroadcastStream,
    remoteBroadcastStreams,
    liveStageGuests,
    liveSongRequests,
    liveChallenges,
    currentUserOnStage,
    broadcastQuality,
    broadcastDurationSec,
    broadcastMicMuted,
    broadcastCameraOff,
    broadcastFacingMode,
    broadcastComments,
    broadcastViewers,
    broadcastReactions,
    lastBroadcastSummary,
    clearLastBroadcastSummary,
    pendingBroadcastId,
    clearPendingBroadcastId,
    giftCatalog,
    activeGiftCelebration,
    coinEconomy,
    followingIds,
    toggleFollowUser,
    startLiveBroadcast,
    resumeLiveBroadcast,
    endLiveBroadcast,
    joinLiveBroadcastStream,
    leaveLiveBroadcastStream,
    flipLiveBroadcastCamera,
    toggleBroadcastMic,
    toggleBroadcastCamera,
    sendBroadcastComment,
    pinBroadcastComment,
    moderateBroadcastViewer,
    sendBroadcastReaction,
    requestToJoinStage,
    inviteOrApproveStageGuest,
    acceptStageInvite,
    leaveStageSeat,
    toggleStageGuestMedia,
    removeStageGuest,
    cheerStageGuest,
    submitLiveSongRequest,
    updateLiveSongRequestStatus,
    setLiveStageTrack,
    toggleLiveStageTrackPause,
    createLiveMusicChallenge,
    voteInLiveMusicChallenge,
    awardLiveMusicChallengeWinner,
    cancelLiveMusicChallenge,
    loadRecentLiveActivityRecap,
    reportLiveBroadcast,
    giftSyncRoomCoins,
    refreshLiveSessions,
    requestConfirmation,
    openWalletToDeposit,
    setShowAuthModal,
    setPublicArtistModalProfile,
    openPrivateChatPage,
    pushToast,
  } = usePlatform();

  // Vertical Feed navigation & discovery filters
  const [feedTab, setFeedTab] = useState<LiveFeedTab>('for_you');
  const [selectedCategory, setSelectedCategory] = useState<'All' | LiveBroadcastCategory>('All');
  const [showCategoriesBar, setShowCategoriesBar] = useState(false);
  const [activeFeedIndex, setActiveFeedIndex] = useState(0);
  const [blockedCreatorIds, setBlockedCreatorIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readBlockedCreatorIds() : []
  );
  const [refreshingList, setRefreshingList] = useState(false);

  // Pre-Live Studio state (NEVER auto-starts camera/mic on mount)
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTitle, setStudioTitle] = useState('');
  const [studioCategory, setStudioCategory] = useState<LiveBroadcastCategory>('Music Showcase');
  const [studioDescription, setStudioDescription] = useState('');
  const [studioFacingMode, setStudioFacingMode] = useState<'user' | 'environment'>('user');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState('');
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState('');
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewPermissionError, setPreviewPermissionError] = useState<string | null>(null);
  const [startingLive, setStartingLive] = useState(false);
  const [resumingLiveId, setResumingLiveId] = useState<string | null>(null);
  // Default 'fill' matches the native Android edge-to-edge Auto Fill portrait stage
  // with zero black padding borders; users can toggle 'Full 3:4 Sensor' anytime.
  const [wideFramingMode, setWideFramingMode] = useState<'wide' | 'fill'>('fill');
  const [liveStageZoomScale, setLiveStageZoomScale] = useState(1.0);
  const [heartPulseActive, setHeartPulseActive] = useState(false);
  const heartPulseTimerRef = useRef<number | null>(null);
  const [cameraZoomCaps, setCameraZoomCaps] = useState<VideoTrackZoomCapabilities>({
    supported: false,
    min: 1,
    max: 1,
    step: 0.1,
    current: 1,
  });
  const [cameraZoomRatio, setCameraZoomRatio] = useState(1);
  const [stageFilterId, setStageFilterId] = useState<StageVideoFilterId>('natural');
  const [mirrorLocalVideo, setMirrorLocalVideo] = useState(true);

  // Viewer stage & interactive sheets state
  const [viewerAudioMuted, setViewerAudioMuted] = useState(false);
  const [needsTapToUnmute, setNeedsTapToUnmute] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [commentComposerFocused, setCommentComposerFocused] = useState(false);
  const [sendingComment, setSendingComment] = useState(false);
  const [showViewersSheet, setShowViewersSheet] = useState(false);
  const [showStageBoardSheet, setShowStageBoardSheet] = useState(false);
  const [showMusicDeckSheet, setShowMusicDeckSheet] = useState(false);
  const [showChallengeSheet, setShowChallengeSheet] = useState(false);
  const [showCameraToolsSheet, setShowCameraToolsSheet] = useState(false);
  const [showRankingSheet, setShowRankingSheet] = useState(false);
  const [rankingTab, setRankingTab] = useState<'daily' | 'weekly'>('weekly');
  const [showExploreSheet, setShowExploreSheet] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const viewerCommentInputRef = useRef<HTMLInputElement | null>(null);
  const hostCommentInputRef = useRef<HTMLInputElement | null>(null);
  const [showGiftDrawer, setShowGiftDrawer] = useState(false);
  const [giftRecipient, setGiftRecipient] = useState<{ uid: string; name: string } | null>(null);
  const [liveGiftGoalCoins, setLiveGiftGoalCoins] = useState(5000);
  const [giftCategoryFilter, setGiftCategoryFilter] = useState<'All' | GiftCategory>('All');
  const [sendingGiftId, setSendingGiftId] = useState<string | null>(null);
  const [selectedComment, setSelectedComment] = useState<LiveBroadcastComment | null>(null);
  const [profileSheetBroadcast, setProfileSheetBroadcast] = useState<LiveBroadcastSession | null>(null);
  const [moreActionsBroadcast, setMoreActionsBroadcast] = useState<LiveBroadcastSession | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    broadcastId: string;
    commentId?: string;
    commentText?: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [stageTapHearts, setStageTapHearts] = useState<StageFloatingHeart[]>([]);
  const stagePointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const [votingChallengeId, setVotingChallengeId] = useState<string | null>(null);
  const [challengeTitleInput, setChallengeTitleInput] = useState('');
  const [challengeCategoryInput, setChallengeCategoryInput] = useState<
    'Freestyle' | 'Vocal Duel' | 'Beat Battle' | 'Acoustic Cover' | 'Lyric Clash'
  >('Freestyle');
  const [challengePrizeGiftId, setChallengePrizeGiftId] = useState('');
  const [challengeSelectedUids, setChallengeSelectedUids] = useState<string[]>([]);
  const [creatingChallenge, setCreatingChallenge] = useState(false);
  const [musicDeckSearch, setMusicDeckSearch] = useState('');
  const [songRequestTitleInput, setSongRequestTitleInput] = useState('');
  const [songRequestArtistInput, setSongRequestArtistInput] = useState('');
  const [submittingSongRequest, setSubmittingSongRequest] = useState(false);
  const [recentRecapTarget, setRecentRecapTarget] = useState<LiveBroadcastSession | null>(null);
  const [recentRecapData, setRecentRecapData] = useState<LiveBroadcastActivityRecap | null>(null);
  const [recentRecapLoading, setRecentRecapLoading] = useState(false);

  const triggerHeartPulse = useCallback(() => {
    setHeartPulseActive(true);
    if (heartPulseTimerRef.current !== null) {
      window.clearTimeout(heartPulseTimerRef.current);
    }
    heartPulseTimerRef.current = window.setTimeout(() => {
      setHeartPulseActive(false);
      heartPulseTimerRef.current = null;
    }, 180);
  }, []);

  useEffect(() => {
    return () => {
      if (heartPulseTimerRef.current !== null) {
        window.clearTimeout(heartPulseTimerRef.current);
      }
    };
  }, []);

  const handleStagePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    stagePointerDownRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleStageTap = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl?.closest(
          'button, a, input, textarea, select, form, [role="button"], [data-live-interactive="true"]'
        )
      ) {
        return;
      }
      const down = stagePointerDownRef.current;
      stagePointerDownRef.current = null;
      if (down) {
        const dx = e.clientX - down.x;
        const dy = e.clientY - down.y;
        if (Math.hypot(dx, dy) > 14) {
          return;
        }
      }
      if (commentComposerFocused) {
        setShowEmojiPicker(false);
        viewerCommentInputRef.current?.blur();
        hostCommentInputRef.current?.blur();
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const baseX = Math.max(24, Math.min(rect.width - 24, e.clientX - rect.left));
      const baseY = Math.max(24, Math.min(rect.height - 24, e.clientY - rect.top));
      const now = Date.now();
      const burstCount = 2;
      const newHearts: StageFloatingHeart[] = Array.from({ length: burstCount }, (_, i) => ({
        id: `th_${now}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        x: baseX + (i === 0 ? 0 : (Math.random() - 0.5) * 28),
        y: baseY + (i === 0 ? 0 : (Math.random() - 0.5) * 18),
        color: TIKTOK_HEART_COLORS[Math.floor(Math.random() * TIKTOK_HEART_COLORS.length)],
        drift: Math.round((Math.random() - 0.5) * 34),
        rot: Math.round((Math.random() - 0.5) * 32),
        scale: i === 0 ? 1.08 : 0.82 + Math.random() * 0.25,
      }));
      setStageTapHearts((prev) => [...prev.slice(-18), ...newHearts]);
      triggerHeartPulse();
      const createdIds = new Set(newHearts.map((h) => h.id));
      window.setTimeout(() => {
        setStageTapHearts((prev) => prev.filter((item) => !createdIds.has(item.id)));
      }, 1000);
      if (firebaseUser) {
        sendBroadcastReaction('❤️');
      }
    },
    [commentComposerFocused, firebaseUser, sendBroadcastReaction, triggerHeartPulse]
  );

  const handleOpenRecentActivity = useCallback(
    async (broadcast: LiveBroadcastSession) => {
      setRecentRecapTarget(broadcast);
      setRecentRecapData(null);
      setRecentRecapLoading(true);
      try {
        const recap = await loadRecentLiveActivityRecap(broadcast);
        setRecentRecapData(recap);
      } finally {
        setRecentRecapLoading(false);
      }
    },
    [loadRecentLiveActivityRecap]
  );

  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const commentsFeedRef = useRef<HTMLDivElement | null>(null);
  const stageBackingAudioRef = useRef<HTMLAudioElement | null>(null);

  const canBroadcastLive = Boolean(isAdmin || currentProfile?.role === 'artist');

  // Deduplicated, unblocked, genuinely active live streams (excluding ended or stale heartbeats)
  const feedStreams = useMemo(() => {
    const blockedSet = new Set(blockedCreatorIds);
    const activeOnly = filterActiveLiveBroadcasts(liveBroadcasts);
    const list: LiveBroadcastSession[] = [];

    for (const b of activeOnly) {
      if (blockedSet.has(b.artistId)) continue;
      if (selectedCategory !== 'All' && b.category !== selectedCategory) continue;
      if (feedTab === 'following' && !followingIds.has(b.artistId)) continue;
      list.push(b);
    }

    if (feedTab === 'popular') {
      list.sort(
        (a, b) =>
          (b.viewerCount || 0) - (a.viewerCount || 0) ||
          (b.totalGiftsCoins || 0) - (a.totalGiftsCoins || 0)
      );
    } else {
      list.sort(
        (a, b) =>
          (b.startedAtMs || 0) - (a.startedAtMs || 0) ||
          (b.viewerCount || 0) - (a.viewerCount || 0)
      );
    }
    return list;
  }, [liveBroadcasts, blockedCreatorIds, selectedCategory, feedTab, followingIds]);

  const filteredRecentBroadcasts = useMemo(() => {
    const blockedSet = new Set(blockedCreatorIds);
    return inactiveLiveBroadcasts
      .filter((b) => !blockedSet.has(b.artistId))
      .filter((b) => (selectedCategory === 'All' ? true : b.category === selectedCategory))
      .slice()
      .sort(
        (a, b) =>
          (b.endedAtMs || b.startedAtMs || 0) - (a.endedAtMs || a.startedAtMs || 0)
      );
  }, [inactiveLiveBroadcasts, blockedCreatorIds, selectedCategory]);

  // Most recent resumable broadcast owned by the current artist (or admin)
  const latestHostRecentBroadcast = useMemo(() => {
    if (!currentProfile?.uid) return null;
    return (
      inactiveLiveBroadcasts
        .filter(
          (b) =>
            (b.artistId === currentProfile.uid || isAdmin) &&
            b.endedReason !== 'ended_by_admin'
        )
        .slice()
        .sort(
          (a, b) =>
            (b.endedAtMs || b.startedAtMs || 0) - (a.endedAtMs || a.startedAtMs || 0)
        )[0] || null
    );
  }, [inactiveLiveBroadcasts, currentProfile?.uid, isAdmin]);

  // Refresh live broadcasts snapshot cleanly whenever entering Live TV feed
  useEffect(() => {
    void refreshLiveSessions();
  }, [refreshLiveSessions]);

  // Clamp activeFeedIndex cleanly when streams list shrinks/changes
  useEffect(() => {
    if (feedStreams.length === 0) {
      setActiveFeedIndex(0);
    } else if (activeFeedIndex >= feedStreams.length) {
      setActiveFeedIndex(feedStreams.length - 1);
    }
  }, [feedStreams.length, activeFeedIndex]);

  const currentFeedStream = feedStreams[activeFeedIndex] || null;
  const stageStream = isBroadcastingLive ? activeLiveBroadcast : activeLiveBroadcast || currentFeedStream;

  const activeStageFilterClass = useMemo(
    () => STAGE_VIDEO_FILTERS.find((f) => f.id === stageFilterId)?.className || '',
    [stageFilterId]
  );

  const onStageGuests = useMemo(
    () =>
      liveStageGuests
        .filter((g) => g.status === 'on_stage')
        .slice()
        .sort((a, b) => (a.seatIndex || 0) - (b.seatIndex || 0) || a.joinedAtMs - b.joinedAtMs),
    [liveStageGuests]
  );
  const requestedStageGuests = useMemo(
    () => liveStageGuests.filter((g) => g.status === 'requested'),
    [liveStageGuests]
  );
  const invitedStageGuests = useMemo(
    () => liveStageGuests.filter((g) => g.status === 'invited'),
    [liveStageGuests]
  );
  const myStageGuest = useMemo(
    () => (firebaseUser ? liveStageGuests.find((g) => g.uid === firebaseUser.uid) || null : null),
    [liveStageGuests, firebaseUser]
  );

  const activeChallenges = useMemo(
    () => liveChallenges.filter((c) => c.status === 'active'),
    [liveChallenges]
  );
  const latestCompletedChallenge = useMemo(
    () => liveChallenges.find((c) => c.status === 'completed' && Boolean(c.winnerName)) || null,
    [liveChallenges]
  );

  const stageChallengeCandidates = useMemo(() => {
    const map = new Map<string, string>();
    if (stageStream?.artistId) {
      map.set(stageStream.artistId, stageStream.artistName);
    }
    onStageGuests.forEach((g) => {
      if (g.uid) map.set(g.uid, g.displayName);
    });
    broadcastViewers.forEach((v) => {
      if (v.uid && !map.has(v.uid)) map.set(v.uid, v.displayName);
    });
    return Array.from(map.entries()).map(([uid, displayName]) => ({ uid, displayName }));
  }, [stageStream?.artistId, stageStream?.artistName, onStageGuests, broadcastViewers]);

  const handleVoteInLiveChallenge = useCallback(
    async (challenge: LiveMusicChallengeSummaryRecord, contestantUid: string) => {
      if (!firebaseUser) {
        setShowAuthModal(true);
        return;
      }
      if (challenge.status !== 'active' || challenge.voterSelections?.[firebaseUser.uid]) return;
      setVotingChallengeId(challenge.id);
      try {
        await voteInLiveMusicChallenge(challenge.id, contestantUid);
      } finally {
        setVotingChallengeId(null);
      }
    },
    [firebaseUser, setShowAuthModal, voteInLiveMusicChallenge]
  );

  // Sync stage backing audio track for active listeners/host
  const stageBackingAudioUrl = useMemo(() => {
    if (!stageStream?.nowPlayingTrackId) return '';
    return tracks.find((t) => t.id === stageStream.nowPlayingTrackId)?.audioUrl || '';
  }, [stageStream?.nowPlayingTrackId, tracks]);

  useEffect(() => {
    const audioEl = stageBackingAudioRef.current;
    if (!audioEl) return;
    if (!stageBackingAudioUrl || !stageStream || viewerAudioMuted) {
      audioEl.pause();
      if (!stageBackingAudioUrl) audioEl.removeAttribute('src');
      return;
    }
    if (audioEl.src !== stageBackingAudioUrl) {
      audioEl.src = stageBackingAudioUrl;
    }
    audioEl.volume = 0.55;
    if (stageStream.nowPlayingPaused) {
      audioEl.pause();
    } else {
      audioEl.play().catch(() => {});
    }
  }, [stageBackingAudioUrl, stageStream, viewerAudioMuted]);

  const isHostOrAdminOnStage = Boolean(
    stageStream &&
      currentProfile &&
      (stageStream.artistId === currentProfile.uid || isAdmin)
  );
  const amIMutedInBroadcast = Boolean(
    stageStream &&
      currentProfile &&
      stageStream.mutedUserIds?.includes(currentProfile.uid)
  );
  const amIBlockedInBroadcast = Boolean(
    stageStream &&
      currentProfile &&
      stageStream.blockedUserIds?.includes(currentProfile.uid)
  );

  // Stop camera preview cleanly
  const stopPreviewStream = useCallback(() => {
    setPreviewStream((prev) => {
      if (prev) {
        prev.getTracks().forEach((tr) => {
          try {
            tr.stop();
          } catch {
            // ignore
          }
        });
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (!studioOpen || isBroadcastingLive) {
      stopPreviewStream();
    }
  }, [studioOpen, isBroadcastingLive, stopPreviewStream]);

  useEffect(() => {
    return () => {
      stopPreviewStream();
    };
  }, [stopPreviewStream]);

  useEffect(() => {
    if (!isBroadcastingLive || !localBroadcastStream) return;

    const syncPublisherMediaToVisibility = (isVisible: boolean) => {
      localBroadcastStream.getVideoTracks().forEach((track) => {
        track.enabled = isVisible && !broadcastCameraOff;
      });
      localBroadcastStream.getAudioTracks().forEach((track) => {
        track.enabled = isVisible && !broadcastMicMuted;
      });
    };

    const handleVisibilityChange = () => {
      syncPublisherMediaToVisibility(document.visibilityState === 'visible');
    };
    const handlePageHide = () => syncPublisherMediaToVisibility(false);
    const handlePageShow = () => {
      syncPublisherMediaToVisibility(document.visibilityState === 'visible');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    syncPublisherMediaToVisibility(document.visibilityState === 'visible');

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [isBroadcastingLive, localBroadcastStream, broadcastCameraOff, broadcastMicMuted]);

  // Single-active-WebRTC discipline: connect ONLY to the active settled stream for signed-in viewers
  const joinedStreamIdRef = useRef<string | null>(null);
  const leaveRef = useRef(leaveLiveBroadcastStream);
  leaveRef.current = leaveLiveBroadcastStream;
  const joinRef = useRef(joinLiveBroadcastStream);
  joinRef.current = joinLiveBroadcastStream;

  useEffect(() => {
    joinedStreamIdRef.current = activeLiveBroadcast?.id || null;
  }, [activeLiveBroadcast?.id]);

  useEffect(() => {
    // Do not disrupt active broadcaster stage or Pre-Live Studio, and do not join when signed out
    if (isBroadcastingLive || studioOpen || !firebaseUser) {
      if (!firebaseUser && joinedStreamIdRef.current && !isBroadcastingLive) {
        const prev = joinedStreamIdRef.current;
        joinedStreamIdRef.current = null;
        void leaveRef.current(prev);
      }
      return;
    }

    const target = feedStreams[activeFeedIndex];
    if (!target) {
      if (joinedStreamIdRef.current) {
        const prev = joinedStreamIdRef.current;
        joinedStreamIdRef.current = null;
        void leaveRef.current(prev);
      }
      return;
    }

    if (joinedStreamIdRef.current === target.id) {
      return;
    }

    // Immediately leave previous WebRTC room before settling onto the new slide
    if (joinedStreamIdRef.current && joinedStreamIdRef.current !== target.id) {
      const prev = joinedStreamIdRef.current;
      joinedStreamIdRef.current = null;
      void leaveRef.current(prev);
    }

    const timer = window.setTimeout(() => {
      joinedStreamIdRef.current = target.id;
      void joinRef.current(target);
    }, 220);

    return () => {
      window.clearTimeout(timer);
    };
  }, [activeFeedIndex, feedStreams, isBroadcastingLive, studioOpen, firebaseUser]);

  // Cleanup active WebRTC viewer session when leaving LiveBroadcastView completely
  useEffect(() => {
    return () => {
      if (joinedStreamIdRef.current && !isBroadcastingLive) {
        void leaveRef.current(joinedStreamIdRef.current);
        joinedStreamIdRef.current = null;
      }
    };
  }, [isBroadcastingLive]);

  const scrollToFeedIndex = useCallback((idx: number) => {
    const el = feedContainerRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(idx, Math.max(0, feedStreams.length - 1)));
    setActiveFeedIndex(clamped);
    el.scrollTo({
      top: clamped * el.clientHeight,
      behavior: 'smooth',
    });
  }, [feedStreams.length]);

  // Handle pending deep-link (?page=live_broadcast&broadcast=...)
  useEffect(() => {
    if (!pendingBroadcastId) return;
    const idx = feedStreams.findIndex((b) => b.id === pendingBroadcastId);
    if (idx >= 0) {
      clearPendingBroadcastId();
      setFeedTab('for_you');
      setSelectedCategory('All');
      scrollToFeedIndex(idx);
      return;
    }
    const timer = window.setTimeout(() => {
      void refreshLiveSessions();
    }, 600);
    const clearTimer = window.setTimeout(() => {
      clearPendingBroadcastId();
    }, 3500);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clearTimer);
    };
  }, [pendingBroadcastId, feedStreams, clearPendingBroadcastId, refreshLiveSessions, scrollToFeedIndex]);

  // Sync vertical snap scroll position -> activeFeedIndex
  const handleFeedScroll = useCallback(() => {
    const el = feedContainerRef.current;
    if (!el || el.clientHeight <= 0) return;
    const approxIdx = Math.round(el.scrollTop / el.clientHeight);
    if (approxIdx !== activeFeedIndex && approxIdx >= 0 && approxIdx < feedStreams.length) {
      setActiveFeedIndex(approxIdx);
    }
  }, [activeFeedIndex, feedStreams.length]);

  // Keyboard ArrowUp / ArrowDown navigation inside the Live Feed
  useEffect(() => {
    if (isBroadcastingLive || studioOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToFeedIndex(activeFeedIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToFeedIndex(activeFeedIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isBroadcastingLive, studioOpen, activeFeedIndex, scrollToFeedIndex]);

  const requestCameraMicPreview = useCallback(
    async (opts?: {
      videoId?: string;
      audioId?: string;
      facing?: 'user' | 'environment';
    }) => {
      setPreviewPermissionError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        setPreviewPermissionError('Camera and microphone capture are unavailable in this browser.');
        return;
      }
      setPreviewLoading(true);
      try {
        stopPreviewStream();
        const vidId = opts?.videoId ?? selectedVideoDeviceId;
        const audId = opts?.audioId ?? selectedAudioDeviceId;
        const facing = opts?.facing ?? studioFacingMode;

        const stream = await acquireWidePortraitCameraStream({
          deviceId: vidId || undefined,
          facingMode: facing,
          includeAudio: true,
          audioDeviceId: audId || undefined,
        });
        setPreviewStream(stream);

        const vidTrack = stream.getVideoTracks()[0];
        const caps = getVideoTrackZoomCapabilities(vidTrack);
        setCameraZoomCaps(caps);
        setCameraZoomRatio(caps.current);

        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        const cams = devices.filter((d) => d.kind === 'videoinput');
        const mics = devices.filter((d) => d.kind === 'audioinput');
        setVideoDevices(cams);
        setAudioDevices(mics);
        if (!vidId && cams[0]?.deviceId) setSelectedVideoDeviceId(cams[0].deviceId);
        if (!audId && mics[0]?.deviceId) setSelectedAudioDeviceId(mics[0].deviceId);
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        setPreviewPermissionError(
          name === 'NotAllowedError'
            ? 'Camera/microphone permission was denied. Allow access in your browser address bar, then tap Retry.'
            : 'Unable to open camera or microphone hardware. Check permissions and connected devices.'
        );
      } finally {
        setPreviewLoading(false);
      }
    },
    [selectedVideoDeviceId, selectedAudioDeviceId, studioFacingMode, stopPreviewStream]
  );

  // Keep hardware zoom capabilities synced whenever local broadcast stream swaps (e.g. camera flip)
  useEffect(() => {
    const activeStream = isBroadcastingLive || currentUserOnStage ? localBroadcastStream : previewStream;
    const vidTrack = activeStream?.getVideoTracks()[0];
    if (!vidTrack) return;
    const caps = getVideoTrackZoomCapabilities(vidTrack);
    setCameraZoomCaps(caps);
    setCameraZoomRatio(caps.current);
  }, [localBroadcastStream, previewStream, isBroadcastingLive, currentUserOnStage]);

  const handleAdjustCameraZoom = useCallback(
    async (nextZoom: number) => {
      setCameraZoomRatio(nextZoom);
      const activeStream = isBroadcastingLive || currentUserOnStage ? localBroadcastStream : previewStream;
      const vidTrack = activeStream?.getVideoTracks()[0];
      if (vidTrack) {
        await setVideoTrackZoom(vidTrack, nextZoom);
      }
    },
    [isBroadcastingLive, currentUserOnStage, localBroadcastStream, previewStream]
  );

  // Attach preview stream cleanly to studio preview video element
  useEffect(() => {
    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = previewStream;
      if (previewStream) previewVideoRef.current.play().catch(() => {});
    }
  }, [previewStream, studioOpen]);

  const visibleBroadcastComments = useMemo(
    () => (commentComposerFocused ? broadcastComments.slice(-5) : broadcastComments),
    [broadcastComments, commentComposerFocused]
  );

  useEffect(() => {
    if (commentsFeedRef.current) {
      commentsFeedRef.current.scrollTop = commentsFeedRef.current.scrollHeight;
    }
  }, [visibleBroadcastComments.length, commentComposerFocused]);

  const handleExitLivePage = useCallback(async () => {
    if (isBroadcastingLive && activeLiveBroadcast) {
      const ok = await requestConfirmation({
        title: 'End Live Broadcast?',
        message:
          'You are currently broadcasting live to viewers. Ending your broadcast will close the stream for everyone and show your broadcast earnings summary.',
        confirmLabel: 'End Live Broadcast',
        cancelLabel: 'Continue Live',
        tone: 'danger',
      });
      if (!ok) return;
      await endLiveBroadcast(activeLiveBroadcast.id);
      return;
    }
    if (activeLiveBroadcast) {
      await leaveLiveBroadcastStream(activeLiveBroadcast.id);
    }
    setActivePage(ActivePageView.HOME);
  }, [
    isBroadcastingLive,
    activeLiveBroadcast,
    requestConfirmation,
    endLiveBroadcast,
    leaveLiveBroadcastStream,
    setActivePage,
  ]);

  // Register back overlays cleanly
  useRegisterBackOverlay('broadcast_summary_modal', Boolean(lastBroadcastSummary), clearLastBroadcastSummary, 95);
  useRegisterBackOverlay(
    'broadcast_recent_activity_modal',
    Boolean(recentRecapTarget),
    () => {
      setRecentRecapTarget(null);
      setRecentRecapData(null);
    },
    91
  );
  useRegisterBackOverlay('broadcast_report_sheet', Boolean(reportTarget), () => setReportTarget(null), 92);
  useRegisterBackOverlay('broadcast_more_sheet', Boolean(moreActionsBroadcast), () => setMoreActionsBroadcast(null), 90);
  useRegisterBackOverlay('broadcast_profile_sheet', Boolean(profileSheetBroadcast), () => setProfileSheetBroadcast(null), 89);
  useRegisterBackOverlay('broadcast_comment_actions', Boolean(selectedComment), () => setSelectedComment(null), 88);
  useRegisterBackOverlay('broadcast_gift_drawer', showGiftDrawer, () => setShowGiftDrawer(false), 85);
  useRegisterBackOverlay('broadcast_stage_board_sheet', showStageBoardSheet, () => setShowStageBoardSheet(false), 84);
  useRegisterBackOverlay('broadcast_music_deck_sheet', showMusicDeckSheet, () => setShowMusicDeckSheet(false), 84);
  useRegisterBackOverlay('broadcast_challenge_sheet', showChallengeSheet, () => setShowChallengeSheet(false), 84);
  useRegisterBackOverlay('broadcast_camera_tools_sheet', showCameraToolsSheet, () => setShowCameraToolsSheet(false), 84);
  useRegisterBackOverlay('broadcast_viewers_sheet', showViewersSheet, () => setShowViewersSheet(false), 84);
  useRegisterBackOverlay('broadcast_ranking_sheet', showRankingSheet, () => setShowRankingSheet(false), 84);
  useRegisterBackOverlay('broadcast_explore_sheet', showExploreSheet, () => setShowExploreSheet(false), 84);
  useRegisterBackOverlay(
    'broadcast_prelive_studio',
    studioOpen && !isBroadcastingLive,
    () => {
      stopPreviewStream();
      setStudioOpen(false);
    },
    65
  );

  const effectiveGiftCatalog = useMemo(() => {
    // Keep all 50 built-in gifts available while allowing Admin-managed records
    // to override or disable matching IDs without writing defaults to Firestore.
    const merged = new Map(KAMWEFLEX_DEFAULT_GIFTS.map((gift) => [gift.id, gift]));
    giftCatalog.forEach((gift) => merged.set(gift.id, gift));
    return Array.from(merged.values())
      .filter((g) => g.enabled)
      .filter((g) => (giftCategoryFilter === 'All' ? true : (g.category || 'Popular') === giftCategoryFilter))
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99) || a.priceCoins - b.priceCoins);
  }, [giftCatalog, giftCategoryFilter]);

  const handleRefreshDiscovery = async () => {
    if (refreshingList) return;
    setRefreshingList(true);
    try {
      await refreshLiveSessions();
    } finally {
      window.setTimeout(() => setRefreshingList(false), 350);
    }
  };

  const handleRetryConnection = useCallback(() => {
    if (!currentFeedStream) return;
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    void joinLiveBroadcastStream(currentFeedStream);
  }, [currentFeedStream, firebaseUser, joinLiveBroadcastStream, setShowAuthModal]);

  const handleStartLiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (startingLive) return;
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    const cleanTitle = studioTitle.trim();
    if (!cleanTitle) {
      pushToast('Please enter a title for your Live Broadcast.', 'warning');
      return;
    }
    setStartingLive(true);
    try {
      const existing = previewStream;
      setPreviewStream(null);
      const created = await startLiveBroadcast({
        title: cleanTitle,
        category: studioCategory,
        description: studioDescription.trim(),
        roomId: 'global',
        videoDeviceId: selectedVideoDeviceId || undefined,
        audioDeviceId: selectedAudioDeviceId || undefined,
        facingMode: studioFacingMode,
        existingStream: existing,
      });
      if (created) {
        setStudioOpen(false);
        setStudioTitle('');
        setStudioDescription('');
      }
    } finally {
      setStartingLive(false);
    }
  };

  const handleResumeRecentLive = async (recent: LiveBroadcastSession) => {
    if (startingLive || resumingLiveId) return;
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    setResumingLiveId(recent.id);
    try {
      const existing = previewStream;
      setPreviewStream(null);
      const resumed = await resumeLiveBroadcast(recent, {
        videoDeviceId: selectedVideoDeviceId || undefined,
        audioDeviceId: selectedAudioDeviceId || undefined,
        facingMode: studioFacingMode,
        existingStream: existing,
      });
      if (resumed) {
        setStudioOpen(false);
        setStudioTitle('');
        setStudioDescription('');
      }
    } finally {
      setResumingLiveId(null);
    }
  };

  const handleOpenGiftDrawerFor = useCallback(
    (recipient?: { uid: string; name: string }) => {
      if (!firebaseUser) {
        setShowAuthModal(true);
        return;
      }
      if (recipient) {
        setGiftRecipient(recipient);
      } else if (stageStream) {
        setGiftRecipient({ uid: stageStream.artistId, name: stageStream.artistName });
      }
      setShowGiftDrawer(true);
    },
    [firebaseUser, setShowAuthModal, stageStream]
  );

  const handleSubmitSongRequestForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingSongRequest || !songRequestTitleInput.trim()) return;
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    setSubmittingSongRequest(true);
    try {
      const ok = await submitLiveSongRequest({
        trackTitle: songRequestTitleInput.trim(),
        artistName: songRequestArtistInput.trim() || undefined,
      });
      if (ok) {
        setSongRequestTitleInput('');
        setSongRequestArtistInput('');
      }
    } finally {
      setSubmittingSongRequest(false);
    }
  };

  const handleLaunchLiveChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingChallenge || !stageStream) return;
    const allGifts = KAMWEFLEX_DEFAULT_GIFTS.concat(giftCatalog);
    const chosenGift =
      allGifts.find((g) => g.id === challengePrizeGiftId) ||
      effectiveGiftCatalog[0] ||
      KAMWEFLEX_DEFAULT_GIFTS[0];
    const cleanTitle = challengeTitleInput.trim() || `${challengeCategoryInput} Showdown`;
    const candidates = stageChallengeCandidates.filter((c) => challengeSelectedUids.includes(c.uid));
    if (candidates.length < 2 || candidates.length > 3) {
      pushToast('Pick 2 or 3 contestants to launch a Live Music Challenge.', 'warning');
      return;
    }
    setCreatingChallenge(true);
    try {
      const ok = await createLiveMusicChallenge({
        title: cleanTitle,
        category: challengeCategoryInput,
        gift: chosenGift,
        contestantUids: candidates.map((c) => c.uid),
        contestantNames: candidates.map((c) => c.displayName),
      });
      if (ok) {
        setChallengeTitleInput('');
        setChallengeSelectedUids([]);
      }
    } finally {
      setCreatingChallenge(false);
    }
  };

  const handleShareBroadcast = async (b: LiveBroadcastSession) => {
    const shareUrl = `${window.location.origin}/?page=live_broadcast&broadcast=${encodeURIComponent(b.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${b.artistName} — Live on Kamweflex`,
          text: b.title,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      pushToast('Live broadcast link copied to clipboard!', 'success');
    } catch {
      pushToast(`Share link: ${shareUrl}`, 'info');
    }
  };

  const handleBlockCreator = async (b: LiveBroadcastSession) => {
    const ok = await requestConfirmation({
      title: `Block ${b.artistName}?`,
      message: `You will no longer see live broadcasts from ${b.artistName} in your Live feed. You can unblock anytime from this menu.`,
      confirmLabel: 'Block Creator',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    setBlockedCreatorIds((prev) => {
      const next = Array.from(new Set([...prev, b.artistId]));
      writeBlockedCreatorIds(next);
      return next;
    });
    if (activeLiveBroadcast?.id === b.id && !isBroadcastingLive) {
      void leaveLiveBroadcastStream(b.id);
    }
    setMoreActionsBroadcast(null);
    setProfileSheetBroadcast(null);
    pushToast(`Blocked ${b.artistName} from your Live feed.`, 'info');
  };

  const handleUnblockAllCreators = () => {
    setBlockedCreatorIds([]);
    writeBlockedCreatorIds([]);
    pushToast('Restored all hidden creators to your Live feed.', 'success');
  };

  const handleSendCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentInput.trim() || sendingComment) return;
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    setSendingComment(true);
    try {
      const ok = await sendBroadcastComment(commentInput);
      if (ok) setCommentInput('');
    } finally {
      setSendingComment(false);
    }
  };

  const handleSendGiftWithConfirmation = async (gift: GiftCatalogItem) => {
    const targetStream = stageStream;
    if (!targetStream || sendingGiftId) return;
    if (!firebaseUser || !currentProfile) {
      setShowAuthModal(true);
      return;
    }
    const resolvedRecipientUid = giftRecipient?.uid || targetStream.artistId;
    const resolvedRecipientName = giftRecipient?.name || targetStream.artistName;
    if (resolvedRecipientUid === currentProfile.uid) {
      pushToast('Creators cannot send paid gifts to themselves.', 'warning');
      return;
    }
    if ((currentProfile.kmCoins ?? 0) < gift.priceCoins) {
      pushToast(
        `Insufficient balance (${currentProfile.kmCoins} KM Coins). Top up your KFX Wallet to send ${gift.name}.`,
        'warning'
      );
      setShowGiftDrawer(false);
      openWalletToDeposit();
      return;
    }

    const confirmed = await requestConfirmation({
      title: `Send ${gift.name}?`,
      message: `Confirm spending ${gift.priceCoins.toLocaleString()} KM Coins (${formatNairaFromCoins(
        gift.priceCoins,
        coinEconomy.nairaPerCoin
      )}) to gift ${gift.name} to ${resolvedRecipientName} during this live broadcast.`,
      confirmLabel: `Send ${gift.priceCoins.toLocaleString()} Coins`,
      cancelLabel: 'Cancel',
      tone: 'warning',
    });
    if (!confirmed) return;

    setSendingGiftId(gift.id);
    try {
      const ok = await giftSyncRoomCoins(
        resolvedRecipientUid,
        resolvedRecipientName,
        gift.priceCoins,
        gift,
        targetStream.id
      );
      if (ok) {
        setShowGiftDrawer(false);
      }
    } finally {
      setSendingGiftId(null);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || submittingReport) return;
    setSubmittingReport(true);
    try {
      const ok = await reportLiveBroadcast({
        broadcastId: reportTarget.broadcastId,
        reason: reportReason,
        details: reportDetails.trim() || undefined,
        commentId: reportTarget.commentId,
        commentText: reportTarget.commentText,
      });
      if (ok) {
        setReportTarget(null);
        setReportDetails('');
      }
    } finally {
      setSubmittingReport(false);
    }
  };

  // Helper to resolve broadcaster profile + track count for Profile Sheet
  const inspectedBroadcasterInfo = useMemo(() => {
    if (!profileSheetBroadcast) return null;
    const matchedUser = users.find((u) => u.uid === profileSheetBroadcast.artistId);
    const artistTracks = tracks.filter(
      (t) =>
        t.status === 'approved' &&
        (t.uploaderId === profileSheetBroadcast.artistId ||
          t.artistName.toLowerCase() === profileSheetBroadcast.artistName.toLowerCase())
    );
    return {
      matchedUser,
      artistTracksCount: artistTracks.length,
    };
  }, [profileSheetBroadcast, users, tracks]);

  const approvedBackingTracks = useMemo(() => {
    const q = musicDeckSearch.trim().toLowerCase();
    return tracks
      .filter(
        (t) =>
          t.status === 'approved' &&
          t.mediaType !== 'video' &&
          Boolean(t.audioUrl || t.processedAudioUrl || t.originalAudioUrl)
      )
      .filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.artistName.toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [tracks, musicDeckSearch]);

  const handleAutoplayAudioBlocked = useCallback(() => {
    setViewerAudioMuted(true);
    setNeedsTapToUnmute(true);
  }, []);

  const renderLiveChallengeFloatingPill = (stream: LiveBroadcastSession) => {
    const primaryChallenge = activeChallenges[0] || null;
    if (primaryChallenge) {
      const totalVotes = primaryChallenge.contestantUids.reduce(
        (acc, uid) => acc + (primaryChallenge.contestantVotes[uid] || 0),
        0
      );
      const mySelection = firebaseUser
        ? primaryChallenge.voterSelections?.[firebaseUser.uid]
        : '';
      return (
        <div
          data-live-interactive="true"
          className="mx-3 mt-1.5 rounded-2xl bg-black/75 backdrop-blur-md border border-[#FFD000]/50 p-2.5 space-y-2 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowChallengeSheet(true)}
              className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5 text-[#FFD000] shrink-0" />
              <span className="text-[11px] font-extrabold text-white truncate">
                {primaryChallenge.title}
              </span>
            </button>
            <span className="text-[10px] font-mono-num font-extrabold text-[#FFD000] shrink-0">
              {primaryChallenge.giftEmoji} {primaryChallenge.prizeCoins.toLocaleString()}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {primaryChallenge.contestantUids.slice(0, 2).map((uid, idx) => {
              const name = primaryChallenge.contestantNames[idx] || 'Contestant';
              const votes = primaryChallenge.contestantVotes[uid] || 0;
              const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 50;
              const selected = mySelection === uid;
              return (
                <button
                  key={uid}
                  type="button"
                  disabled={!firebaseUser || Boolean(mySelection) || votingChallengeId === primaryChallenge.id}
                  onClick={() => void handleVoteInLiveChallenge(primaryChallenge, uid)}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-75 ${
                    selected
                      ? 'border-[#1DB954] bg-[#1DB954]/20'
                      : 'border-white/15 bg-white/5 hover:border-[#FFD000]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold text-white">
                    <span className="truncate">{name}</span>
                    <span className="font-mono-num text-[#FFD000] shrink-0">{votes}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        idx === 0 ? 'bg-[#1DB954]' : 'bg-[#FFD000]'
                      }`}
                      style={{ width: `${Math.max(8, pct)}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    if (latestCompletedChallenge?.winnerName) {
      return (
        <button
          type="button"
          onClick={() => setShowChallengeSheet(true)}
          data-live-interactive="true"
          className="mx-3 mt-1.5 px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-[#FFD000]/45 text-[11px] font-extrabold text-[#FFD000] flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
        >
          <Crown className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            Challenge Winner: {latestCompletedChallenge.winnerName} ·{' '}
            {latestCompletedChallenge.giftEmoji} {stream.artistName}
          </span>
        </button>
      );
    }
    return null;
  };

  const renderStageParticipantsCanvas = (stream: LiveBroadcastSession, isHostStage: boolean) => {
    const totalBoxes = 1 + onStageGuests.length;
    const hostStream = isHostStage
      ? localBroadcastStream
      : remoteBroadcastStreams[stream.artistId] || remoteBroadcastStream;
    const hostCameraOn =
      (isHostStage ? !broadcastCameraOff : stream.hasVideo !== false) &&
      Boolean(hostStream?.getVideoTracks().some((t) => t.enabled));

    if (onStageGuests.length === 0) {
      return (
        <div className="absolute inset-0 bg-black flex items-center justify-center">
          {hostStream ? (
            <>
              <StageParticipantVideo
                stream={hostStream}
                muted={isHostStage ? true : viewerAudioMuted}
                wideMode={wideFramingMode === 'wide'}
                stageZoomScale={liveStageZoomScale}
                mirror={isHostStage && broadcastFacingMode === 'user' && mirrorLocalVideo}
                filterClassName={isHostStage ? activeStageFilterClass : ''}
                hiddenVideo={!hostCameraOn}
                onAutoplayBlocked={!isHostStage ? handleAutoplayAudioBlocked : undefined}
              />
              {!hostCameraOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 space-y-3 bg-gradient-to-b from-[#1e1e1e] via-[#121212] to-black">
                  <ResilientImage
                    src={stream.artistAvatarUrl}
                    kind="avatar"
                    alt={stream.artistName}
                    className="w-24 h-24 rounded-full object-cover border-2 border-[#1DB954] shadow-2xl"
                  />
                  <div className="text-sm font-extrabold text-white">
                    {isHostStage && broadcastCameraOff
                      ? 'Camera Paused — Audio Live'
                      : `${stream.artistName} · Audio Stage Live`}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center text-center p-6 space-y-3">
              <div className="w-24 h-24 rounded-full p-0.5 bg-gradient-to-tr from-[#1DB954] to-[#FFD000] shadow-2xl">
                <ResilientImage
                  src={stream.artistAvatarUrl}
                  kind="avatar"
                  alt={stream.artistName}
                  className="w-full h-full rounded-full object-cover bg-[#121212]"
                />
              </div>
              <div className="text-sm font-extrabold text-white">
                {isHostStage
                  ? broadcastCameraOff
                    ? 'Camera Paused — Audio Live'
                    : 'Live Broadcast Active'
                  : broadcastConnectionStatus === 'failed'
                  ? 'Live signal interrupted'
                  : broadcastConnectionStatus === 'reconnecting'
                  ? 'Reconnecting to live stream...'
                  : `Tuning into ${stream.artistName}...`}
              </div>
              {!isHostStage && broadcastConnectionStatus === 'failed' && (
                <button
                  type="button"
                  onClick={handleRetryConnection}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Retry Connection</span>
                </button>
              )}
            </div>
          )}
        </div>
      );
    }

    const gridClass =
      totalBoxes === 2
        ? 'grid-cols-1 grid-rows-2'
        : totalBoxes <= 4
        ? 'grid-cols-2 grid-rows-2'
        : 'grid-cols-2 auto-rows-[minmax(clamp(105px,17dvh,170px),1fr)] overflow-y-auto';

    return (
      <div
        className={`absolute inset-0 bg-[#0A0A0A] pt-[clamp(5.2rem,13dvh,7rem)] pb-[clamp(10rem,25dvh,13.5rem)] px-0 grid ${gridClass} gap-1`}
      >
        {/* Host Box */}
        <div className="relative rounded-[10px] overflow-hidden bg-zinc-950 border border-[#1DB954]/55 shadow-lg">
          {hostStream && (
            <StageParticipantVideo
              stream={hostStream}
              muted={isHostStage ? true : viewerAudioMuted}
              wideMode={wideFramingMode === 'wide'}
              mirror={isHostStage && broadcastFacingMode === 'user' && mirrorLocalVideo}
              filterClassName={isHostStage ? activeStageFilterClass : ''}
              hiddenVideo={!hostCameraOn}
              onAutoplayBlocked={!isHostStage ? handleAutoplayAudioBlocked : undefined}
            />
          )}
          {!hostCameraOn && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-zinc-900 to-black p-2 text-center">
              <ResilientImage
                src={stream.artistAvatarUrl}
                kind="avatar"
                alt={stream.artistName}
                className="w-14 h-14 rounded-full object-cover border-2 border-[#1DB954]"
              />
              <span className="mt-1.5 text-[11px] font-extrabold text-zinc-200 truncate max-w-full">
                {stream.artistName}
              </span>
            </div>
          )}
          <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
            <span className="px-2 py-0.5 rounded-full bg-black/70 border border-[#1DB954]/50 text-[10px] font-extrabold text-white truncate max-w-[78%]">
              HOST · {stream.artistName}
            </span>
            {((isHostStage && broadcastMicMuted) || stream.hasAudio === false) && (
              <span className="w-6 h-6 rounded-full bg-rose-600/90 text-white flex items-center justify-center shrink-0">
                <MicOff className="w-3 h-3" />
              </span>
            )}
          </div>
          {!isHostStage && currentProfile?.uid !== stream.artistId && (
            <button
              type="button"
              data-live-interactive="true"
              onClick={() => handleOpenGiftDrawerFor({ uid: stream.artistId, name: stream.artistName })}
              aria-label={`Gift ${stream.artistName}`}
              className="absolute bottom-2 right-2 min-h-[30px] px-2.5 py-1 rounded-full bg-[#FFD000] text-black text-[10px] font-extrabold inline-flex items-center gap-1 shadow cursor-pointer"
            >
              <Gift className="w-3 h-3" />
              <span>Gift</span>
            </button>
          )}
        </div>

        {/* Unlimited Co-Host Stage Boxes */}
        {onStageGuests.map((guest, guestIdx) => {
          const isSelfGuest = guest.uid === currentProfile?.uid;
          const guestStream = isSelfGuest
            ? localBroadcastStream
            : remoteBroadcastStreams[guest.uid] || null;
          const guestCamOn =
            guest.cameraEnabled !== false &&
            (!isSelfGuest || !broadcastCameraOff) &&
            Boolean(guestStream?.getVideoTracks().some((t) => t.enabled));
          const guestMuted = isSelfGuest ? broadcastMicMuted : Boolean(guest.micMuted);

          return (
            <div
              key={guest.uid}
              className={`relative rounded-[10px] overflow-hidden bg-zinc-950 border shadow-lg ${
                isSelfGuest ? 'border-[#FFD000]/75' : 'border-white/20'
              }`}
            >
              {guestStream && (
                <StageParticipantVideo
                  stream={guestStream}
                  muted={isSelfGuest || viewerAudioMuted}
                  wideMode={wideFramingMode === 'wide'}
                  mirror={isSelfGuest && broadcastFacingMode === 'user' && mirrorLocalVideo}
                  filterClassName={isSelfGuest ? activeStageFilterClass : ''}
                  hiddenVideo={!guestCamOn}
                  onAutoplayBlocked={!isSelfGuest ? handleAutoplayAudioBlocked : undefined}
                />
              )}
              {!guestCamOn && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-zinc-900 to-black p-2 text-center">
                  <ResilientImage
                    src={guest.avatarUrl}
                    kind="avatar"
                    alt={guest.displayName}
                    className="w-14 h-14 rounded-full object-cover border-2 border-cyan-400"
                  />
                  <span className="mt-1.5 text-[11px] font-extrabold text-zinc-200 truncate max-w-full">
                    {guest.displayName}
                  </span>
                  <span className="text-[9px] text-zinc-400">
                    {guestStream ? 'Camera Off' : 'Connecting cam...'}
                  </span>
                </div>
              )}

              <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
                <span className="px-2 py-0.5 rounded-full bg-black/70 border border-white/20 text-[10px] font-extrabold text-white truncate max-w-[78%]">
                  #{guestIdx + 1} · {guest.displayName}
                  {isSelfGuest ? ' (You)' : ''}
                </span>
                {guestMuted && (
                  <span className="w-6 h-6 rounded-full bg-rose-600/90 text-white flex items-center justify-center shrink-0">
                    <MicOff className="w-3 h-3" />
                  </span>
                )}
              </div>

              <div
                data-live-interactive="true"
                className="absolute bottom-2 inset-x-2 flex items-center justify-between gap-1"
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void cheerStageGuest(guest.uid)}
                    className="min-h-[28px] px-2 py-0.5 rounded-full bg-black/70 hover:bg-black border border-white/20 text-[10px] font-extrabold text-[#FFD000] cursor-pointer"
                  >
                    👏 {guest.cheersCount || 0}
                  </button>
                  {!isSelfGuest && (
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenGiftDrawerFor({ uid: guest.uid, name: guest.displayName })
                      }
                      aria-label={`Gift ${guest.displayName}`}
                      className="min-h-[28px] px-2 py-0.5 rounded-full bg-[#FFD000] text-black text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Gift className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {(isHostOrAdminOnStage || isSelfGuest) && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        isSelfGuest
                          ? toggleBroadcastMic()
                          : void toggleStageGuestMedia(guest.uid, 'micMuted', !guestMuted)
                      }
                      aria-label={guestMuted ? 'Unmute Co-Host' : 'Mute Co-Host'}
                      className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${
                        guestMuted
                          ? 'bg-rose-600 text-white'
                          : 'bg-black/75 border border-white/20 text-emerald-300'
                      }`}
                    >
                      {guestMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        isSelfGuest
                          ? toggleBroadcastCamera()
                          : void toggleStageGuestMedia(
                              guest.uid,
                              'cameraEnabled',
                              guest.cameraEnabled === false
                            )
                      }
                      aria-label="Toggle Co-Host Camera"
                      className="w-7 h-7 rounded-full bg-black/75 border border-white/20 text-cyan-300 flex items-center justify-center cursor-pointer"
                    >
                      {guest.cameraEnabled === false ? (
                        <VideoOff className="w-3.5 h-3.5 text-amber-300" />
                      ) : (
                        <Video className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        isSelfGuest ? void leaveStageSeat() : void removeStageGuest(guest.uid)
                      }
                      aria-label={isSelfGuest ? 'Step Off Stage' : 'Remove from Stage'}
                      className="w-7 h-7 rounded-full bg-rose-600/90 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderSharedStageDrawers = () => {
    const activeGiftRecipients: Array<{ uid: string; name: string; role: string }> = stageStream
      ? [
          { uid: stageStream.artistId, name: stageStream.artistName, role: 'Host' },
          ...onStageGuests
            .filter((g) => g.uid !== stageStream.artistId)
            .map((g) => ({ uid: g.uid, name: g.displayName, role: 'Co-Host' })),
        ]
      : [];
    const currentGiftCoins = stageStream?.totalGiftsCoins || 0;
    const giftGoalPct = Math.min(
      100,
      Math.round((currentGiftCoins / Math.max(1, liveGiftGoalCoins)) * 100)
    );

    return (
      <>
        <audio ref={stageBackingAudioRef} preload="none" className="hidden" />

        {/* Viewer List & Moderation Sheet */}
        {showViewersSheet && stageStream && (
          <div
            onClick={() => setShowViewersSheet(false)}
            className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-xs flex items-end justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="kfx-sheet-slide-up w-full max-w-md max-h-[75dvh] rounded-t-3xl sm:rounded-3xl bg-zinc-950 border border-white/15 p-5 flex flex-col space-y-3 text-white"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-sm font-extrabold">
                    Live Viewers (
                    {stageStream.id === activeLiveBroadcast?.id
                      ? broadcastViewers.length.toLocaleString()
                      : stageStream.viewerCount.toLocaleString()}
                    )
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowViewersSheet(false)}
                  className="min-h-[40px] min-w-[40px] rounded-full bg-zinc-900 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {broadcastViewers.length === 0 ? (
                  <div className="py-8 text-center text-xs text-zinc-400">
                    Signed-in viewers watching right now appear here.
                  </div>
                ) : (
                  broadcastViewers.map((viewer) => {
                    const isMuted = stageStream.mutedUserIds?.includes(viewer.uid);
                    const isBlocked = stageStream.blockedUserIds?.includes(viewer.uid);
                    const isSelfOrHost =
                      viewer.uid === currentProfile?.uid || viewer.uid === stageStream.artistId;
                    const alreadyGuest = liveStageGuests.some(
                      (g) => g.uid === viewer.uid && (g.status === 'on_stage' || g.status === 'invited')
                    );
                    return (
                      <div
                        key={viewer.uid}
                        className="p-2.5 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ResilientImage
                            src={viewer.avatarUrl}
                            kind="avatar"
                            alt={viewer.displayName}
                            className="w-9 h-9 rounded-full object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold truncate">{viewer.displayName}</div>
                            <div className="text-[10px] text-zinc-400 uppercase">
                              {viewer.role}
                              {isMuted ? ' · Muted' : ''}
                              {isBlocked ? ' · Blocked' : ''}
                            </div>
                          </div>
                        </div>
                        {isHostOrAdminOnStage && !isSelfOrHost && (
                          <div className="flex items-center gap-1 shrink-0">
                            {!alreadyGuest && (
                              <button
                                type="button"
                                onClick={() =>
                                  void inviteOrApproveStageGuest({
                                    uid: viewer.uid,
                                    displayName: viewer.displayName,
                                    avatarUrl: viewer.avatarUrl,
                                    role: viewer.role,
                                    mode: 'invite',
                                  })
                                }
                                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#1DB954] text-black text-[10px] font-extrabold cursor-pointer"
                              >
                                Stage
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                void moderateBroadcastViewer(
                                  isMuted ? 'unmute' : 'mute',
                                  viewer.uid,
                                  viewer.displayName
                                )
                              }
                              className="min-h-[32px] px-2 py-1 rounded-lg bg-zinc-800 text-[10px] font-extrabold cursor-pointer"
                            >
                              {isMuted ? 'Unmute' : 'Mute'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void moderateBroadcastViewer(
                                  isBlocked ? 'unblock' : 'block',
                                  viewer.uid,
                                  viewer.displayName
                                )
                              }
                              className="min-h-[32px] px-2 py-1 rounded-lg bg-rose-600/85 text-[10px] font-extrabold cursor-pointer"
                            >
                              {isBlocked ? 'Unblock' : 'Block'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* Co-Host Stage Board Sheet (Unlimited Guests) */}
        {showStageBoardSheet && stageStream && (
          <div
            onClick={() => setShowStageBoardSheet(false)}
            className="fixed inset-0 z-[82] bg-black/75 backdrop-blur-xs flex items-end justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="kfx-sheet-slide-up w-full max-w-md max-h-[82dvh] rounded-t-3xl sm:rounded-3xl bg-[#181818] border border-[#282828] p-5 flex flex-col space-y-3 text-white"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#1DB954]" />
                    <span>Co-Host Stage ({onStageGuests.length} On Stage)</span>
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Unlimited multi-cam guests · LiveKit {isLiveKitTransportActive ? 'Active' : 'P2P'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStageBoardSheet(false)}
                  className="min-h-[40px] min-w-[40px] rounded-full bg-[#242424] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {requestedStageGuests.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-black uppercase tracking-wider text-[#FFD000]">
                      Stage Seat Requests ({requestedStageGuests.length})
                    </div>
                    {requestedStageGuests.map((reqGuest) => (
                      <div
                        key={reqGuest.uid}
                        className="p-2.5 rounded-2xl bg-[#242424] border border-[#FFD000]/35 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ResilientImage
                            src={reqGuest.avatarUrl}
                            kind="avatar"
                            alt={reqGuest.displayName}
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                          />
                          <div className="text-xs font-extrabold truncate">
                            {reqGuest.displayName}
                          </div>
                        </div>
                        {isHostOrAdminOnStage && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                void inviteOrApproveStageGuest({
                                  uid: reqGuest.uid,
                                  displayName: reqGuest.displayName,
                                  avatarUrl: reqGuest.avatarUrl,
                                  role: reqGuest.role,
                                  mode: 'approve',
                                })
                              }
                              className="min-h-[34px] px-3 py-1 rounded-xl bg-[#1DB954] text-black text-[11px] font-extrabold cursor-pointer"
                            >
                              Add to Stage
                            </button>
                            <button
                              type="button"
                              onClick={() => void removeStageGuest(reqGuest.uid)}
                              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-zinc-800 text-zinc-300 text-[11px] font-bold cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-[#1DB954]">
                    Active Stage Boxes ({onStageGuests.length})
                  </div>
                  {onStageGuests.length === 0 ? (
                    <div className="p-3 rounded-2xl bg-[#242424] border border-[#2f2f2f] text-xs text-zinc-400">
                      No co-hosts are on stage yet. {isHostOrAdminOnStage ? 'Invite any viewer below!' : 'Tap Request Stage Seat to join on camera.'}
                    </div>
                  ) : (
                    onStageGuests.map((guest) => {
                      const isSelf = guest.uid === currentProfile?.uid;
                      return (
                        <div
                          key={guest.uid}
                          className="p-2.5 rounded-2xl bg-[#242424] border border-[#333] flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <ResilientImage
                              src={guest.avatarUrl}
                              kind="avatar"
                              alt={guest.displayName}
                              className="w-8 h-8 rounded-full object-cover shrink-0 border border-cyan-400"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold truncate">
                                {guest.displayName} {isSelf ? '(You)' : ''}
                              </div>
                              <div className="text-[10px] text-zinc-400">
                                {guest.cameraEnabled === false ? 'Cam Off' : 'Cam On'} ·{' '}
                                {guest.micMuted ? 'Muted' : 'Mic Live'} · 👏 {guest.cheersCount || 0}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {(isHostOrAdminOnStage || isSelf) && (
                              <button
                                type="button"
                                onClick={() =>
                                  isSelf ? void leaveStageSeat() : void removeStageGuest(guest.uid)
                                }
                                className="min-h-[34px] px-2.5 py-1 rounded-xl bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer"
                              >
                                {isSelf ? 'Leave' : 'Remove'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {isHostOrAdminOnStage && broadcastViewers.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                      Invite Viewers to Stage
                    </div>
                    {broadcastViewers
                      .filter(
                        (v) =>
                          v.uid !== stageStream.artistId &&
                          !onStageGuests.some((g) => g.uid === v.uid) &&
                          !invitedStageGuests.some((g) => g.uid === v.uid)
                      )
                      .map((viewer) => (
                        <div
                          key={viewer.uid}
                          className="p-2.5 rounded-2xl bg-[#202020] border border-[#2f2f2f] flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <ResilientImage
                              src={viewer.avatarUrl}
                              kind="avatar"
                              alt={viewer.displayName}
                              className="w-8 h-8 rounded-full object-cover shrink-0"
                            />
                            <span className="text-xs font-extrabold truncate">
                              {viewer.displayName}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void inviteOrApproveStageGuest({
                                uid: viewer.uid,
                                displayName: viewer.displayName,
                                avatarUrl: viewer.avatarUrl,
                                role: viewer.role,
                                mode: 'invite',
                              })
                            }
                            className="min-h-[34px] px-3 py-1 rounded-xl bg-[#1DB954] text-black text-[11px] font-extrabold cursor-pointer"
                          >
                            Invite to Stage
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {!isHostOrAdminOnStage && (
                <div className="pt-2 border-t border-white/10">
                  {currentUserOnStage ? (
                    <button
                      type="button"
                      onClick={() => void leaveStageSeat()}
                      className="w-full min-h-[44px] rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Step Off Stage
                    </button>
                  ) : myStageGuest?.status === 'invited' ? (
                    <button
                      type="button"
                      onClick={() => {
                        void acceptStageInvite();
                        setShowStageBoardSheet(false);
                      }}
                      className="kfx-neon-btn w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#1DB954] to-[#1ED760] text-black text-xs font-extrabold cursor-pointer"
                    >
                      Accept Invite &amp; Turn On Camera
                    </button>
                  ) : myStageGuest?.status === 'requested' ? (
                    <button
                      type="button"
                      onClick={() => void leaveStageSeat()}
                      className="w-full min-h-[44px] rounded-xl bg-zinc-800 text-zinc-200 text-xs font-extrabold cursor-pointer"
                    >
                      Stage Request Sent (Tap to Cancel)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!firebaseUser) {
                          setShowAuthModal(true);
                          return;
                        }
                        void requestToJoinStage();
                      }}
                      className="kfx-neon-btn w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#1DB954] to-[#1ED760] text-black text-xs font-extrabold cursor-pointer"
                    >
                      Request Co-Host Stage Box
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Music Backing Deck & Song Requests Sheet */}
        {showMusicDeckSheet && stageStream && (
          <div
            onClick={() => setShowMusicDeckSheet(false)}
            className="fixed inset-0 z-[82] bg-black/75 backdrop-blur-xs flex items-end justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="kfx-sheet-slide-up w-full max-w-md max-h-[84dvh] rounded-t-3xl sm:rounded-3xl bg-[#181818] border border-[#282828] p-5 flex flex-col space-y-3 text-white"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Disc3 className="w-4 h-4 text-[#1DB954]" />
                  <h3 className="text-sm font-extrabold">Music Deck &amp; Song Requests</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMusicDeckSheet(false)}
                  className="min-h-[40px] min-w-[40px] rounded-full bg-[#242424] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {stageStream.nowPlayingTrackTitle && (
                <div className="p-3 rounded-2xl bg-[#242424] border border-[#1DB954]/45 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-black uppercase text-[#1DB954]">
                      Now Playing on Stage
                    </div>
                    <div className="text-xs font-extrabold truncate">
                      {stageStream.nowPlayingTrackTitle}
                    </div>
                    {stageStream.nowPlayingArtistName && (
                      <div className="text-[11px] text-zinc-400 truncate">
                        {stageStream.nowPlayingArtistName}
                      </div>
                    )}
                  </div>
                  {isHostOrAdminOnStage && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void toggleLiveStageTrackPause(!Boolean(stageStream.nowPlayingPaused))
                        }
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#1DB954] text-black text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {stageStream.nowPlayingPaused ? (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        )}
                        <span>{stageStream.nowPlayingPaused ? 'Resume' : 'Pause'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void setLiveStageTrack(null)}
                        className="min-h-[36px] px-2.5 py-1 rounded-xl bg-zinc-800 text-zinc-200 text-xs font-bold cursor-pointer"
                      >
                        Stop
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {!isHostOrAdminOnStage && (
                  <form
                    onSubmit={handleSubmitSongRequestForm}
                    className="p-3 rounded-2xl bg-[#222] border border-[#333] space-y-2"
                  >
                    <div className="text-xs font-extrabold text-[#FFD000]">
                      Request a Song for {stageStream.artistName}
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={songRequestTitleInput}
                      onChange={(e) => setSongRequestTitleInput(e.target.value)}
                      placeholder="Song title..."
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={80}
                        value={songRequestArtistInput}
                        onChange={(e) => setSongRequestArtistInput(e.target.value)}
                        placeholder="Artist (optional)"
                        className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                      />
                      <button
                        type="submit"
                        disabled={submittingSongRequest || !songRequestTitleInput.trim()}
                        className="kfx-neon-btn min-h-[40px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#1DB954] to-[#1ED760] text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {submittingSongRequest ? 'Sending...' : 'Request'}
                      </button>
                    </div>
                  </form>
                )}

                {liveSongRequests.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-black uppercase tracking-wider text-zinc-400">
                      Audience Song Requests ({liveSongRequests.length})
                    </div>
                    {liveSongRequests.map((reqItem) => {
                      const matchedTrack =
                        (reqItem.trackId && tracks.find((t) => t.id === reqItem.trackId)) ||
                        tracks.find(
                          (t) =>
                            t.status === 'approved' &&
                            t.title.toLowerCase() ===
                              (reqItem.trackTitle || reqItem.songTitle || '').toLowerCase()
                        );
                      return (
                        <div
                          key={reqItem.id}
                          className="p-2.5 rounded-2xl bg-[#222] border border-[#303030] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-extrabold truncate">
                              {reqItem.trackTitle || reqItem.songTitle}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">
                              By {reqItem.requesterName} · {reqItem.status}
                            </div>
                          </div>
                          {isHostOrAdminOnStage && (
                            <div className="flex items-center gap-1 shrink-0">
                              {matchedTrack && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void setLiveStageTrack(matchedTrack);
                                    void updateLiveSongRequestStatus(reqItem.id, 'played');
                                  }}
                                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#1DB954] text-black text-[10px] font-extrabold cursor-pointer"
                                >
                                  Play
                                </button>
                              )}
                              {reqItem.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateLiveSongRequestStatus(reqItem.id, 'queued')
                                  }
                                  className="min-h-[30px] px-2 py-1 rounded-lg bg-zinc-800 text-zinc-200 text-[10px] font-bold cursor-pointer"
                                >
                                  Queue
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void updateLiveSongRequestStatus(reqItem.id, 'declined')
                                }
                                className="min-h-[30px] px-2 py-1 rounded-lg bg-rose-600/80 text-white text-[10px] font-bold cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {isHostOrAdminOnStage && (
                  <div className="space-y-2">
                    <div className="text-[10px] font-black uppercase tracking-wider text-[#1DB954]">
                      Pick Stage Backing Track
                    </div>
                    <input
                      type="text"
                      value={musicDeckSearch}
                      onChange={(e) => setMusicDeckSearch(e.target.value)}
                      placeholder="Search tracks on Kamweflex..."
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                    />
                    <div className="space-y-1.5">
                      {approvedBackingTracks.map((tr) => {
                        const playing = stageStream.nowPlayingTrackId === tr.id;
                        return (
                          <button
                            key={tr.id}
                            type="button"
                            onClick={() => void setLiveStageTrack(tr)}
                            className={`w-full p-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                              playing
                                ? 'bg-[#1DB954]/20 border-[#1DB954]'
                                : 'bg-[#222] border-[#303030] hover:border-[#1DB954]/50'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold truncate">{tr.title}</div>
                              <div className="text-[10px] text-zinc-400 truncate">{tr.artistName}</div>
                            </div>
                            <span className="text-[10px] font-extrabold text-[#1DB954] shrink-0">
                              {playing ? 'Playing' : 'Play'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Live Music Challenge / Battle Sheet */}
        {showChallengeSheet && stageStream && (
          <div
            onClick={() => setShowChallengeSheet(false)}
            className="fixed inset-0 z-[82] bg-black/75 backdrop-blur-xs flex items-end justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="kfx-sheet-slide-up w-full max-w-md max-h-[85dvh] rounded-t-3xl sm:rounded-3xl bg-[#181818] border border-[#282828] p-5 flex flex-col space-y-3 text-white"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Swords className="w-4 h-4 text-[#FFD000]" />
                  <h3 className="text-sm font-extrabold">Live Music Challenges</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowChallengeSheet(false)}
                  className="min-h-[40px] min-w-[40px] rounded-full bg-[#242424] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {activeChallenges.map((challenge) => {
                  const mySelection = firebaseUser
                    ? challenge.voterSelections?.[firebaseUser.uid]
                    : '';
                  return (
                    <div
                      key={challenge.id}
                      className="rounded-2xl bg-[#242424] border border-[#FFD000]/45 p-3 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-extrabold text-white">{challenge.title}</div>
                          <div className="text-[10px] text-zinc-400">
                            {challenge.category} · Prize: {challenge.giftEmoji} {challenge.giftName} (
                            {challenge.prizeCoins.toLocaleString()} KM Coins)
                          </div>
                        </div>
                        {isHostOrAdminOnStage && (
                          <button
                            type="button"
                            onClick={() => void cancelLiveMusicChallenge(challenge.id)}
                            className="min-h-[28px] px-2 py-0.5 rounded-lg bg-zinc-800 text-rose-300 text-[10px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        {challenge.contestantUids.map((uid, idx) => {
                          const name = challenge.contestantNames[idx] || 'Contestant';
                          const votes = challenge.contestantVotes[uid] || 0;
                          const selected = mySelection === uid;
                          return (
                            <div
                              key={uid}
                              className="p-2 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold truncate">{name}</div>
                                <div className="text-[10px] font-mono-num text-[#FFD000]">
                                  {votes.toLocaleString()} votes
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={
                                    !firebaseUser ||
                                    Boolean(mySelection) ||
                                    votingChallengeId === challenge.id
                                  }
                                  onClick={() => void handleVoteInLiveChallenge(challenge, uid)}
                                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-55 ${
                                    selected
                                      ? 'bg-[#1DB954] text-black'
                                      : 'bg-white/10 hover:bg-white/20 text-white'
                                  }`}
                                >
                                  <Hand className="w-3 h-3" />
                                  <span>{selected ? 'Voted' : 'Vote'}</span>
                                </button>
                                {isHostOrAdminOnStage && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void awardLiveMusicChallengeWinner(challenge.id, uid)
                                    }
                                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#FFD000] text-black text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Crown className="w-3 h-3" />
                                    <span>Crown</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {isHostOrAdminOnStage && (
                  <form
                    onSubmit={handleLaunchLiveChallenge}
                    className="rounded-2xl bg-[#202020] border border-[#333] p-3 space-y-2.5"
                  >
                    <div className="text-xs font-extrabold text-[#1DB954]">
                      Launch New Battle / Challenge
                    </div>
                    <input
                      type="text"
                      maxLength={80}
                      value={challengeTitleInput}
                      onChange={(e) => setChallengeTitleInput(e.target.value)}
                      placeholder="Battle title (e.g. 60-Sec Freestyle Clash)"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={challengeCategoryInput}
                        onChange={(e) =>
                          setChallengeCategoryInput(
                            e.target.value as (typeof CHALLENGE_CATEGORIES)[number]
                          )
                        }
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                      >
                        {CHALLENGE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <select
                        value={challengePrizeGiftId || effectiveGiftCatalog[0]?.id || ''}
                        onChange={(e) => setChallengePrizeGiftId(e.target.value)}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
                      >
                        {effectiveGiftCatalog.slice(0, 12).map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.iconEmoji} {g.name} ({g.priceCoins})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-zinc-400 mb-1">
                        Select 2–3 Contestants ({challengeSelectedUids.length}/3):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {stageChallengeCandidates.map((cand) => {
                          const picked = challengeSelectedUids.includes(cand.uid);
                          return (
                            <button
                              key={cand.uid}
                              type="button"
                              onClick={() =>
                                setChallengeSelectedUids((prev) =>
                                  prev.includes(cand.uid)
                                    ? prev.filter((id) => id !== cand.uid)
                                    : prev.length >= 3
                                    ? prev
                                    : [...prev, cand.uid]
                                )
                              }
                              className={`min-h-[30px] px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                                picked
                                  ? 'bg-[#FFD000] text-black'
                                  : 'bg-zinc-900 border border-zinc-700 text-zinc-200'
                              }`}
                            >
                              {picked && <Check className="w-3 h-3" />}
                              <span>{cand.displayName}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={creatingChallenge || challengeSelectedUids.length < 2}
                      className="kfx-warm-btn w-full min-h-[42px] rounded-xl bg-gradient-to-r from-[#FFD000] to-[#FFA42B] text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {creatingChallenge ? 'Launching Battle...' : 'Start Live Battle'}
                    </button>
                  </form>
                )}

                {!isHostOrAdminOnStage && activeChallenges.length === 0 && (
                  <div className="py-8 text-center text-xs text-zinc-400">
                    No active battle right now. When the host launches a music challenge, live voting appears here.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Host & On-Stage Camera Filter, Wide Framing & FOV Zoom Tools Sheet */}
        {showCameraToolsSheet && (
          <div
            onClick={() => setShowCameraToolsSheet(false)}
            className="fixed inset-0 z-[82] bg-black/75 backdrop-blur-xs flex items-end justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="kfx-sheet-slide-up w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#181818] border border-[#282828] p-5 space-y-4 text-white"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#1DB954]" />
                  <h3 className="text-sm font-extrabold">Camera Framing &amp; Stage Filters</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCameraToolsSheet(false)}
                  className="min-h-[40px] min-w-[40px] rounded-full bg-[#242424] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {cameraZoomCaps.supported && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>Camera Wide Field-of-View Zoom</span>
                    <span className="font-mono-num text-[#1DB954]">
                      {cameraZoomRatio.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={cameraZoomCaps.min}
                    max={cameraZoomCaps.max}
                    step={cameraZoomCaps.step}
                    value={cameraZoomRatio}
                    onChange={(e) => void handleAdjustCameraZoom(Number(e.target.value))}
                    className="w-full accent-[#1DB954] cursor-pointer"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-zinc-300">Portrait Sensor Framing (All Phones)</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setWideFramingMode('fill')}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer ${
                      wideFramingMode === 'fill'
                        ? 'bg-[#1DB954] text-black'
                        : 'bg-[#242424] text-white'
                    }`}
                  >
                    Auto Fill (Full Screen)
                  </button>
                  <button
                    type="button"
                    onClick={() => setWideFramingMode('wide')}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-full text-[11px] font-extrabold cursor-pointer ${
                      wideFramingMode === 'wide'
                        ? 'bg-[#1DB954] text-black'
                        : 'bg-[#242424] text-white'
                    }`}
                  >
                    Full 3:4 Sensor
                  </button>
                </div>
              </div>

              {onStageGuests.length === 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-zinc-300">Stage Zoom (No Black Borders)</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { val: 1.0, lbl: '1.0x Auto' },
                      { val: 1.1, lbl: '1.1x' },
                      { val: 1.25, lbl: '1.25x' },
                      { val: 1.4, lbl: '1.4x' },
                    ].map(({ val, lbl }) => {
                      const active = Math.abs(liveStageZoomScale - val) < 0.04;
                      return (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => setLiveStageZoomScale(val)}
                          className={`min-h-[34px] px-1.5 py-1 rounded-full text-[10px] font-extrabold cursor-pointer ${
                            active ? 'bg-[#FFD000] text-black' : 'bg-[#242424] text-white'
                          }`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-zinc-300">Mirror &amp; Camera Lens</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMirrorLocalVideo((v) => !v)}
                    className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold cursor-pointer ${
                      mirrorLocalVideo
                        ? 'bg-[#1DB954]/20 border-[#1DB954] text-[#1DB954]'
                        : 'bg-[#242424] border-[#333] text-white'
                    }`}
                  >
                    {mirrorLocalVideo ? 'Mirror Front Selfie' : 'Unmirrored'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void flipLiveBroadcastCamera()}
                    className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-[#242424] border border-[#333] text-[11px] font-extrabold cursor-pointer"
                  >
                    Flip Cam
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-zinc-300">Stage Color Look</div>
                <div className="grid grid-cols-2 gap-2">
                  {STAGE_VIDEO_FILTERS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setStageFilterId(preset.id)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${
                        stageFilterId === preset.id
                          ? 'bg-[#1DB954] border-[#1DB954] text-black'
                          : 'bg-[#242424] border-[#333] text-zinc-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Two-Way Virtual Gift Drawer + Live Gift Goal */}
        {showGiftDrawer && stageStream && (
          <div
            onClick={() => setShowGiftDrawer(false)}
            className="fixed inset-0 z-[82] bg-black/75 backdrop-blur-xs flex items-end justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="kfx-sheet-slide-up w-full max-w-md max-h-[84dvh] rounded-t-3xl sm:rounded-3xl bg-[#181818] border border-[#282828] p-5 flex flex-col space-y-3 text-white"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-white flex items-center gap-2">
                    <Gift className="w-4 h-4 text-[#FFD000]" />
                    <span>Gift {giftRecipient?.name || stageStream.artistName}</span>
                  </div>
                  <div className="text-[11px] text-[#B3B3B3]">
                    Gifts over 300 KM Coins trigger a full-stage celebration
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGiftDrawer(false)}
                  className="min-h-[40px] min-w-[40px] rounded-full bg-[#242424] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {activeGiftRecipients.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {activeGiftRecipients.map((rec) => {
                    const active = (giftRecipient?.uid || stageStream.artistId) === rec.uid;
                    return (
                      <button
                        key={rec.uid}
                        type="button"
                        onClick={() => setGiftRecipient({ uid: rec.uid, name: rec.name })}
                        className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#1DB954] text-black'
                            : 'bg-[#242424] border border-[#333] text-zinc-200'
                        }`}
                      >
                        {rec.role}: {rec.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Live Gift Goal Progress Bar */}
              <div className="p-2.5 rounded-2xl bg-[#202020] border border-[#2d2d2d] space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-zinc-300">
                    Stage Gift Goal · 🪙 {currentGiftCoins.toLocaleString()} /{' '}
                    {liveGiftGoalCoins.toLocaleString()}
                  </span>
                  <div className="flex items-center gap-1">
                    {[1000, 5000, 10000].map((goal) => (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => setLiveGiftGoalCoins(goal)}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold cursor-pointer ${
                          liveGiftGoalCoins === goal
                            ? 'bg-[#FFD000] text-black'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {goal >= 1000 ? `${goal / 1000}k` : goal}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#1DB954] to-[#FFD000] transition-all"
                    style={{ width: `${giftGoalPct}%` }}
                  />
                </div>
              </div>

              <div className="px-3 py-2 rounded-2xl bg-[#242424] border border-[#282828] flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-zinc-300 font-mono-num">
                  Balance: 🪙 {(currentProfile?.kmCoins ?? 0).toLocaleString()} KM Coins
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowGiftDrawer(false);
                    openWalletToDeposit();
                  }}
                  className="kfx-neon-btn min-h-[36px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#1DB954] to-[#1ED760] text-[#050505] font-extrabold inline-flex items-center gap-1.5 shadow-md shadow-[#1DB954]/20 cursor-pointer"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Top Up</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {GIFT_CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setGiftCategoryFilter(tab)}
                    className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
                      giftCategoryFilter === tab
                        ? 'kfx-warm-btn bg-gradient-to-r from-[#FFD000] to-[#FFA42B] text-[#050505]'
                        : 'bg-[#242424] text-zinc-300 border border-[#282828] hover:border-[#1DB954]/40'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto grid grid-cols-3 gap-2.5 pr-0.5 pb-2">
                {effectiveGiftCatalog.map((gift) => {
                  const canAfford = (currentProfile?.kmCoins ?? 0) >= gift.priceCoins;
                  const isMega = gift.priceCoins > 300;
                  return (
                    <button
                      key={gift.id}
                      type="button"
                      disabled={Boolean(sendingGiftId)}
                      onClick={() => void handleSendGiftWithConfirmation(gift)}
                      className={`kfx-live-control relative p-2.5 rounded-2xl bg-[#242424] hover:bg-[#282828] border flex flex-col items-center text-center gap-1.5 transition-all hover:-translate-y-0.5 active:scale-95 cursor-pointer disabled:opacity-50 ${
                        isMega
                          ? 'kfx-live-gift-highlight border-[#FFD000]/45 hover:border-[#FFD000]'
                          : 'border-[#282828] hover:border-[#1DB954]/60'
                      }`}
                    >
                      {isMega && (
                        <span className="text-[9px] font-black uppercase tracking-wider text-[#FFD000]">
                          Mega FX
                        </span>
                      )}
                      <KamweflexGiftSvg
                        visualKey={resolveGiftVisualKey(gift.svgKey || gift.id || gift.name)}
                        className="w-11 h-11"
                      />
                      <div className="text-[11px] font-extrabold text-white truncate w-full">
                        {gift.name}
                      </div>
                      <div
                        className={`text-[10px] font-mono-num font-extrabold ${
                          canAfford ? 'text-[#FFD000]' : 'text-amber-400/80'
                        }`}
                      >
                        🪙 {gift.priceCoins.toLocaleString()}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Kamweflex LIVE Daily / Weekly Ranking Sheet */}
        {showRankingSheet && (
          <div
            onClick={() => setShowRankingSheet(false)}
            className="fixed inset-0 z-[88] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="kfx-live-panel-enter w-full max-w-md max-h-[78dvh] rounded-t-3xl sm:rounded-3xl bg-[#141416] border border-white/15 p-4 flex flex-col gap-3 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <RefTrophySvg className="w-6 h-6 shrink-0" />
                  <div>
                    <div className="text-sm font-extrabold text-white">Kamweflex LIVE</div>
                    <div className="text-[11px] text-zinc-400">
                      {rankingTab === 'daily' ? 'Daily Ranking' : 'Weekly Ranking'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRankingSheet(false)}
                  aria-label="Close Ranking"
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 bg-black/45 p-1 rounded-full">
                {(['daily', 'weekly'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setRankingTab(tab)}
                    className={`flex-1 h-8 rounded-full text-xs font-extrabold cursor-pointer transition ${
                      rankingTab === tab
                        ? 'bg-[#FE2C55] text-white'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    {tab === 'daily' ? 'Daily Ranking' : 'Weekly Ranking'}
                  </button>
                ))}
              </div>

              <div className="overflow-y-auto overscroll-contain space-y-2 pr-1">
                {(() => {
                  const ranked = [...liveBroadcasts].sort((a, b) => {
                    const scoreA =
                      rankingTab === 'weekly'
                        ? (a.totalGiftsCoins || 0) * 10 + (a.totalLikes || 0)
                        : (a.totalLikes || 0) + (a.totalGiftsCoins || 0) * 2;
                    const scoreB =
                      rankingTab === 'weekly'
                        ? (b.totalGiftsCoins || 0) * 10 + (b.totalLikes || 0)
                        : (b.totalLikes || 0) + (b.totalGiftsCoins || 0) * 2;
                    return scoreB - scoreA;
                  });
                  if (ranked.length === 0) {
                    return (
                      <div className="py-8 text-center text-xs text-zinc-400">
                        No active live rooms ranked right now.
                      </div>
                    );
                  }
                  return ranked.map((room, idx) => {
                    const feedIdx = feedStreams.findIndex((s) => s.id === room.id);
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => {
                          setShowRankingSheet(false);
                          if (feedIdx >= 0 && !isBroadcastingLive) {
                            scrollToFeedIndex(feedIdx);
                          }
                        }}
                        className="w-full flex items-center gap-2.5 p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 text-left cursor-pointer"
                      >
                        <span
                          className={`w-6 text-center text-xs font-extrabold font-mono-num ${
                            idx === 0
                              ? 'text-amber-400'
                              : idx === 1
                              ? 'text-zinc-200'
                              : idx === 2
                              ? 'text-orange-400'
                              : 'text-zinc-400'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <ResilientImage
                          src={room.artistAvatarUrl}
                          kind="avatar"
                          alt={room.artistName}
                          className="w-10 h-10 rounded-full object-cover shrink-0 ring-1 ring-white/20"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-white truncate">
                            {room.artistName}
                          </div>
                          <div className="text-[10px] text-zinc-400 truncate">
                            {room.title || room.category || 'Kamweflex Live'}
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono-num">
                          <div className="text-[11px] font-extrabold text-amber-400">
                            {formatCompactCount(
                              rankingTab === 'weekly'
                                ? room.totalGiftsCoins || 0
                                : room.totalLikes || 0
                            )}{' '}
                            {rankingTab === 'weekly' ? 'coins' : 'likes'}
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            {formatCompactCount(room.viewerCount || 0)} watching
                          </div>
                        </div>
                      </button>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        )}

        {/* Explore & Live Room Actions Sheet (replaces floating top global header) */}
        {showExploreSheet && (
          <div
            onClick={() => setShowExploreSheet(false)}
            className="fixed inset-0 z-[88] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="kfx-live-panel-enter w-full max-w-md max-h-[82dvh] rounded-t-3xl sm:rounded-3xl bg-[#141416] border border-white/15 p-4 flex flex-col gap-3.5 shadow-2xl overflow-y-auto"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-4 h-4 rounded-full bg-gradient-to-tr from-[#FE2C55] via-fuchsia-500 to-purple-500" />
                  <div className="text-sm font-extrabold text-white">Explore Kamweflex LIVE</div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExploreSheet(false)}
                  aria-label="Close Explore"
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!isBroadcastingLive && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'for_you', label: 'For You' },
                        { id: 'following', label: 'Following' },
                        { id: 'popular', label: 'Popular' },
                        {
                          id: 'recent',
                          label: `Recent Lives${filteredRecentBroadcasts.length > 0 ? ` (${filteredRecentBroadcasts.length})` : ''}`,
                        },
                      ] as const
                    ).map((tab) => {
                      const active = feedTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setFeedTab(tab.id);
                            setActiveFeedIndex(0);
                            setShowExploreSheet(false);
                            feedContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                          }}
                          className={`h-10 px-3 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                            active
                              ? 'bg-[#FE2C55] text-white'
                              : 'bg-white/8 hover:bg-white/15 text-zinc-200'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
                      Categories
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['All', ...BROADCAST_CATEGORIES] as const).map((cat) => {
                        const active = selectedCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              setSelectedCategory(cat);
                              setActiveFeedIndex(0);
                              setShowExploreSheet(false);
                              feedContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                            }}
                            className={`h-8 px-3 rounded-full text-xs font-bold cursor-pointer transition ${
                              active
                                ? 'bg-[#1DB954] text-black'
                                : 'bg-white/8 hover:bg-white/15 text-zinc-200'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
                  Stage &amp; Controls
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowExploreSheet(false);
                      setShowStageBoardSheet(true);
                    }}
                    className="h-10 px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#1DB954]" />
                    <span>Co-Host Stage</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExploreSheet(false);
                      setShowMusicDeckSheet(true);
                    }}
                    className="h-10 px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Disc3 className="w-3.5 h-3.5 text-cyan-300" />
                    <span>Music Deck</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExploreSheet(false);
                      setShowViewersSheet(true);
                    }}
                    className="h-10 px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-sky-300" />
                    <span>Viewers</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowExploreSheet(false);
                      setShowChallengeSheet(true);
                    }}
                    className="h-10 px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Swords className="w-3.5 h-3.5 text-amber-300" />
                    <span>LIVE Match</span>
                  </button>
                  {!isBroadcastingLive && (
                    <button
                      type="button"
                      onClick={() => {
                        setViewerAudioMuted((m) => !m);
                        setNeedsTapToUnmute(false);
                      }}
                      className="h-10 px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {viewerAudioMuted ? (
                        <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      <span>{viewerAudioMuted ? 'Unmute Audio' : 'Mute Audio'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setWideFramingMode((m) => (m === 'wide' ? 'fill' : 'wide'))}
                    className="h-10 px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {wideFramingMode === 'wide' ? (
                      <Maximize2 className="w-3.5 h-3.5 text-[#1DB954]" />
                    ) : (
                      <Minimize2 className="w-3.5 h-3.5" />
                    )}
                    <span>{wideFramingMode === 'wide' ? 'Wide Fit' : 'Zoom Fill'}</span>
                  </button>
                  {!isBroadcastingLive && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowExploreSheet(false);
                        void handleRefreshDiscovery();
                      }}
                      className="h-10 px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshingList ? 'animate-spin' : ''}`} />
                      <span>Refresh Live</span>
                    </button>
                  )}
                  {stageStream && stageStream.artistId !== currentProfile?.uid && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowExploreSheet(false);
                        setMoreActionsBroadcast(stageStream);
                      }}
                      className="h-10 px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-rose-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Report / Block</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowExploreSheet(false);
                    void handleExitLivePage();
                  }}
                  className="flex-1 h-10 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{isBroadcastingLive ? 'End Live Broadcast' : 'Exit Live Feed'}</span>
                </button>
                {canBroadcastLive && !isBroadcastingLive && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowExploreSheet(false);
                      setStudioOpen(true);
                    }}
                    className="flex-1 h-10 rounded-xl bg-[#FE2C55] hover:bg-[#e11d48] text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Go Live</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </>
    );
  };

  // =========================================================================
  // VIEW A: PRE-LIVE PORTRAIT STUDIO SETUP (EXPLICIT TRIGGER ONLY)
  // =========================================================================
  if (studioOpen && !isBroadcastingLive) {
    return (
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7">
        <div className="rounded-3xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-6 shadow-2xl space-y-5">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-[#282828]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  stopPreviewStream();
                  setStudioOpen(false);
                }}
                aria-label="Back to Live Feed"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] flex items-center justify-center text-zinc-800 dark:text-white cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
                  Pre-Live Portrait Studio
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Test your 9:16 framing and microphone before going live on Kamweflex.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleStartLiveSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Match the native camera app's wide 3:4 portrait preview so the full head, shoulders and chest stay visible. */}
            <div className="lg:col-span-5 flex flex-col items-center space-y-3">
              <div className="w-full max-w-[360px] aspect-[3/4] rounded-3xl overflow-hidden bg-black border-2 border-[#282828] relative flex items-center justify-center shadow-2xl">
                {previewStream && previewStream.getVideoTracks().length > 0 ? (
                  <video
                    ref={previewVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`w-full h-full ${
                      wideFramingMode === 'wide' ? 'object-contain' : 'object-cover'
                    } ${studioFacingMode === 'user' && mirrorLocalVideo ? '-scale-x-100' : ''} ${activeStageFilterClass}`}
                  />
                ) : (
                  <div className="p-5 text-center space-y-3 text-zinc-300">
                    <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-400 mx-auto flex items-center justify-center">
                      <Camera className="w-7 h-7" />
                    </div>
                    <div className="text-sm font-extrabold text-white">Camera Preview Off</div>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Your camera and microphone stay off until you explicitly tap the preview button below.
                    </p>
                    <button
                      type="button"
                      disabled={previewLoading}
                      onClick={() => void requestCameraMicPreview()}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Camera className="w-4 h-4" />
                      <span>
                        {previewLoading ? 'Requesting Access...' : 'Start Camera & Mic Preview'}
                      </span>
                    </button>
                  </div>
                )}

                {previewStream && (
                  <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setWideFramingMode((prev) => (prev === 'wide' ? 'fill' : 'wide'))
                      }
                      title={
                        wideFramingMode === 'wide'
                          ? 'Wide Portrait Fit active (Head & Shoulders visible)'
                          : 'Fill Portrait Screen'
                      }
                      className="min-h-[40px] px-3 py-1.5 rounded-full bg-black/75 hover:bg-black border border-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {wideFramingMode === 'wide' ? (
                        <Maximize2 className="w-3.5 h-3.5 text-[#1DB954]" />
                      ) : (
                        <Minimize2 className="w-3.5 h-3.5 text-[#FFD000]" />
                      )}
                      <span>{wideFramingMode === 'wide' ? 'Full 3:4' : 'Auto Fill'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const nextFacing = studioFacingMode === 'user' ? 'environment' : 'user';
                        setStudioFacingMode(nextFacing);
                        void requestCameraMicPreview({ videoId: '', facing: nextFacing });
                      }}
                      title="Flip Front / Rear Camera"
                      className="min-h-[44px] min-w-[44px] rounded-full bg-black/75 hover:bg-black border border-white/20 text-white flex items-center justify-center cursor-pointer"
                    >
                      <SwitchCamera className="w-5 h-5" />
                    </button>
                  </div>
                )}
              </div>

                {previewStream && (
                  <div className="w-full max-w-[360px] rounded-2xl bg-zinc-950/90 border border-[#282828] p-3 space-y-2.5 text-xs">
                    {cameraZoomCaps.supported && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold text-zinc-300">
                          <span>Wide Angle FOV Zoom</span>
                          <span className="font-mono-num text-[#1DB954]">
                            {cameraZoomRatio.toFixed(1)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min={cameraZoomCaps.min}
                          max={cameraZoomCaps.max}
                          step={cameraZoomCaps.step}
                          value={cameraZoomRatio}
                          onChange={(e) => void handleAdjustCameraZoom(Number(e.target.value))}
                          className="w-full accent-[#1DB954] cursor-pointer"
                        />
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      {STAGE_VIDEO_FILTERS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setStageFilterId(preset.id)}
                          className={`min-h-[32px] px-2.5 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap cursor-pointer ${
                            stageFilterId === preset.id
                              ? 'bg-[#1DB954] text-black'
                              : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {previewPermissionError && (
                  <div className="w-full max-w-[320px] p-3 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-xs text-rose-600 dark:text-rose-200 flex items-center justify-between gap-2">
                    <span>{previewPermissionError}</span>
                    <button
                      type="button"
                      onClick={() => void requestCameraMicPreview()}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-rose-600 text-white font-extrabold shrink-0 cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                )}
            </div>

            {/* Stream Details & Hardware Selectors */}
            <div className="lg:col-span-7 space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-zinc-700 dark:text-zinc-200 mb-1.5">
                  Broadcast Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={studioTitle}
                  onChange={(e) => setStudioTitle(e.target.value)}
                  placeholder="e.g. Late Night Acoustic Session & Beat Breakdown"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-[#1DB954]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-zinc-700 dark:text-zinc-200 mb-1.5">
                    Category
                  </label>
                  <select
                    value={studioCategory}
                    onChange={(e) => setStudioCategory(e.target.value as LiveBroadcastCategory)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm text-zinc-900 dark:text-white"
                  >
                    {BROADCAST_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-zinc-700 dark:text-zinc-200 mb-1.5">
                    Camera Orientation
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextFacing = studioFacingMode === 'user' ? 'environment' : 'user';
                      setStudioFacingMode(nextFacing);
                      if (previewStream) {
                        void requestCameraMicPreview({ videoId: '', facing: nextFacing });
                      }
                    }}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-xs font-extrabold inline-flex items-center justify-between cursor-pointer"
                  >
                    <span>
                      {studioFacingMode === 'user' ? 'Front Selfie Camera' : 'Rear Camera'}
                    </span>
                    <SwitchCamera className="w-4 h-4 text-[#1DB954]" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-extrabold text-zinc-700 dark:text-zinc-200 mb-1.5">
                  Description (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={280}
                  value={studioDescription}
                  onChange={(e) => setStudioDescription(e.target.value)}
                  placeholder="Tell viewers what you are performing or discussing..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-500 mb-1">
                    Camera Device
                  </label>
                  <select
                    value={selectedVideoDeviceId}
                    onChange={(e) => {
                      setSelectedVideoDeviceId(e.target.value);
                      void requestCameraMicPreview({ videoId: e.target.value });
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white"
                  >
                    {videoDevices.length === 0 ? (
                      <option value="">Default Camera</option>
                    ) : (
                      videoDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Camera ${idx + 1}`}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-500 mb-1">
                    Microphone Device
                  </label>
                  <select
                    value={selectedAudioDeviceId}
                    onChange={(e) => {
                      setSelectedAudioDeviceId(e.target.value);
                      void requestCameraMicPreview({ audioId: e.target.value });
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white"
                  >
                    {audioDevices.length === 0 ? (
                      <option value="">Default Microphone</option>
                    ) : (
                      audioDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Microphone ${idx + 1}`}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    stopPreviewStream();
                    setStudioOpen(false);
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-900 dark:text-white text-xs font-extrabold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={startingLive || Boolean(resumingLiveId)}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-[#F59E0B] hover:opacity-95 text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
                >
                  <Radio className="w-4 h-4" />
                  <span>{startingLive ? 'Starting Live Stream...' : 'Go Live Now'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Bottom Resume Card for Most Recent Live Broadcast */}
          {latestHostRecentBroadcast && (
            <div className="pt-4 border-t border-zinc-200 dark:border-[#282828]">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#1DB954] flex items-center gap-1.5">
                  <History className="w-4 h-4" />
                  <span>Your Most Recent Live Broadcast</span>
                </div>
                <span className="text-[11px] text-zinc-400">
                  {formatEndedTimestamp(
                    latestHostRecentBroadcast.endedAtMs || latestHostRecentBroadcast.startedAtMs
                  )}
                </span>
              </div>
              <div className="rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ResilientImage
                    src={latestHostRecentBroadcast.artistAvatarUrl}
                    kind="avatar"
                    alt={latestHostRecentBroadcast.artistName}
                    className="w-12 h-12 rounded-full object-cover border border-[#1DB954]/60 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                      {latestHostRecentBroadcast.title}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-2 mt-0.5">
                      <span>{latestHostRecentBroadcast.category || 'Music Showcase'}</span>
                      <span className="font-mono-num">
                        · {formatDurationClock(latestHostRecentBroadcast.durationSec || 0)}
                      </span>
                      <span className="font-mono-num">
                        · ❤️ {(latestHostRecentBroadcast.totalLikes || 0).toLocaleString()}
                      </span>
                      <span className="font-mono-num text-[#FFD000]">
                        · 🪙 {(latestHostRecentBroadcast.totalGiftsCoins || 0).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleOpenRecentActivity(latestHostRecentBroadcast)}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-zinc-200 dark:bg-[#242424] hover:opacity-90 text-xs font-extrabold text-zinc-900 dark:text-white cursor-pointer"
                  >
                    Recap
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(resumingLiveId) || startingLive}
                    onClick={() => void handleResumeRecentLive(latestHostRecentBroadcast)}
                    className="kfx-neon-btn min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#1DB954] to-[#1ED760] hover:brightness-105 text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                  >
                    {resumingLiveId === latestHostRecentBroadcast.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4 fill-current" />
                    )}
                    <span>
                      {resumingLiveId === latestHostRecentBroadcast.id
                        ? 'Resuming Live...'
                        : 'Resume Recent Live'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW B: HOST BROADCAST STAGE (ACTIVE ARTIST STREAMING STAGE)
  // =========================================================================
  if (isBroadcastingLive && activeLiveBroadcast) {
    return (
      <div className="fixed inset-0 z-[70] h-[100dvh] w-full bg-black text-white flex items-center justify-center sm:p-4">
        <style>{`
@keyframes kfx-live-room-enter { from { opacity: 0; transform: translateY(14px) scale(.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes kfx-live-ambient-pulse { 0%,100% { box-shadow: 0 0 0 1px rgba(57,255,20,.12), 0 0 24px rgba(57,255,20,.04); } 50% { box-shadow: 0 0 0 1px rgba(57,255,20,.36), 0 0 34px rgba(57,255,20,.12); } }
@keyframes kfx-live-heart-burst { 0% { opacity: 0; transform: translateY(8px) scale(.55) rotate(-10deg); } 18% { opacity: 1; transform: translateY(0) scale(1.12) rotate(4deg); } 70% { opacity: 1; } 100% { opacity: 0; transform: translateY(-76px) scale(.9) rotate(8deg); } }
.kfx-live-room-motion { animation: kfx-live-room-enter .38s cubic-bezier(.2,.75,.25,1) both; }
.kfx-live-stage-frame { animation: kfx-live-ambient-pulse 4.5s ease-in-out infinite; }
.kfx-live-heart-burst { animation: kfx-live-heart-burst 950ms ease-out both; }
@media (prefers-reduced-motion: reduce) { .kfx-live-room-motion, .kfx-live-stage-frame, .kfx-live-heart-burst { animation: none !important; } }
`}</style>
        <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_50%_15%,rgba(57,255,20,0.10),transparent_55%)]" aria-hidden="true" />
        <div
          onPointerDown={handleStagePointerDown}
          onClick={handleStageTap}
          className="kfx-live-stage-frame relative w-full h-full sm:h-full sm:max-h-[94dvh] sm:w-auto sm:aspect-[9/16] sm:max-w-[460px] sm:rounded-3xl overflow-hidden bg-[#050505] sm:border sm:border-white/15 shadow-2xl flex flex-col justify-between select-none"
        >
          {/* Host + Multi-Guest Portrait Stage Canvas */}
          {renderStageParticipantsCanvas(activeLiveBroadcast, true)}

          <LiveGiftCelebrationOverlay celebration={activeGiftCelebration} />

          {stageTapHearts.map((heart) => (
            <div
              key={heart.id}
              aria-hidden="true"
              style={
                {
                  left: heart.x,
                  top: heart.y,
                  color: heart.color,
                  filter: `drop-shadow(0 0 18px ${heart.color})`,
                  '--kfx-heart-drift': `${heart.drift}px`,
                  '--kfx-heart-rot': `${heart.rot}deg`,
                  '--kfx-heart-scale': heart.scale,
                } as React.CSSProperties
              }
              className="kfx-double-tap-heart pointer-events-none absolute z-35"
            >
              <Heart className="w-14 h-14 fill-current" />
            </div>
          ))}

          {/* Floating Emoji Reactions (Host Stage) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-4 bottom-40 w-24 h-64 z-20 overflow-visible"
          >
            {broadcastReactions.slice(-12).map((rx, idx) => (
              <div
                key={rx.id}
                style={{
                  right: `${(idx % 3) * 16 + 4}px`,
                }}
                className="kfx-live-reaction-float absolute bottom-0 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-xs border border-white/15 text-base shadow-lg"
              >
                {rx.emoji}
              </div>
            ))}
          </div>

          {/* Subtle top & bottom gradient scrims for legibility over real camera video */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 inset-x-0 h-32 z-10 bg-gradient-to-b from-black/62 via-black/22 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 inset-x-0 h-60 z-10 bg-gradient-to-t from-black/72 via-black/32 to-transparent"
          />

          {/* Host Top Header & Discovery Rows (Zero-Padding Native Replica) */}
          <div className="relative z-20 shrink-0 px-0 pt-[max(0.25rem,env(safe-area-inset-top))] space-y-1">
            {/* Row 1: Streamer Profile Pill | Participant Avatars | Viewer Count | Close */}
            <div className="flex items-center justify-between gap-1 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0 bg-black/35 backdrop-blur-xs rounded-none py-0.5 pl-0.5 pr-2.5 max-w-[68%]">
                <ResilientImage
                  src={activeLiveBroadcast.artistAvatarUrl}
                  kind="avatar"
                  alt={activeLiveBroadcast.artistName}
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover shrink-0"
                />
                <div className="min-w-0 leading-tight">
                  <div className="text-[12px] sm:text-[13px] font-bold text-white truncate flex items-center gap-1 [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
                    <span className="truncate">{activeLiveBroadcast.artistName}</span>
                    <CheckCircle2 className="w-3 h-3 text-[#1DB954] shrink-0" />
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-[#E4E4E7] font-mono-num truncate [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
                    {formatCompactCount(activeLiveBroadcast.totalLikes || 0)} likes
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <div className="hidden min-[360px]:flex items-center -space-x-1">
                  {broadcastViewers
                    .filter((v) => v.uid !== activeLiveBroadcast.artistId)
                    .slice(0, 2)
                    .map((v) => (
                      <ResilientImage
                        key={v.uid}
                        src={v.avatarUrl}
                        kind="avatar"
                        alt={v.displayName}
                        className="w-[26px] h-[26px] rounded-full object-cover ring-1 ring-white/60 bg-zinc-800"
                      />
                    ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowViewersSheet(true)}
                  className="h-[26px] px-2 rounded-none bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white text-[10px] sm:text-[11px] font-mono-num font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-white" />
                  <span>
                    {formatCompactCount(
                      broadcastViewers.filter((v) => v.uid !== activeLiveBroadcast.artistId).length
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleExitLivePage()}
                  aria-label="End Live Broadcast"
                  title="End Live Broadcast"
                  className="w-8 h-8 flex items-center justify-center text-white hover:opacity-80 cursor-pointer shrink-0"
                >
                  <X className="w-6 h-6 stroke-[2.2]" />
                </button>
              </div>
            </div>

            {/* Row 2: Daily Ranking | LIVE Match | Explore > */}
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  data-live-interactive="true"
                  onClick={() => {
                    setRankingTab('daily');
                    setShowRankingSheet(true);
                  }}
                  className="h-[25px] px-2 rounded-none bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefFlameSvg className="w-3.5 h-3.5" />
                  <span>Daily Ranking</span>
                </button>
                <button
                  type="button"
                  data-live-interactive="true"
                  onClick={() => setShowChallengeSheet(true)}
                  className="h-[25px] px-2 rounded-none bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefPlanetSvg className="w-3.5 h-3.5" />
                  <span>LIVE Match</span>
                </button>
              </div>

              <button
                type="button"
                data-live-interactive="true"
                onClick={() => setShowExploreSheet(true)}
                className="h-[25px] pl-2 pr-1 rounded-none bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="w-3 h-3 rounded-none bg-gradient-to-tr from-[#FF4D9E] to-[#C026D3] shrink-0" />
                <span>Explore</span>
                <ChevronRight className="w-3.5 h-3.5 text-white -ml-0.5" />
              </button>
            </div>

            {/* Row 3: Compact Host Controls (Left) + Edge-Docked Kamweflex LIVE Weekly Ranking Card (Right) */}
            <div className="flex items-start justify-between gap-1.5">
              <div
                data-live-interactive="true"
                className="flex items-center gap-1 max-w-[65%] overflow-x-auto no-scrollbar"
              >
                <button
                  type="button"
                  onClick={toggleBroadcastMic}
                  aria-label={broadcastMicMuted ? 'Unmute Microphone' : 'Mute Microphone'}
                  className={`w-7 h-7 rounded-none flex items-center justify-center shrink-0 cursor-pointer ${
                    broadcastMicMuted ? 'bg-[#FE2C55] text-white' : 'bg-white/10 text-white'
                  }`}
                >
                  {broadcastMicMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={toggleBroadcastCamera}
                  aria-label={broadcastCameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
                  className={`w-7 h-7 rounded-none flex items-center justify-center shrink-0 cursor-pointer ${
                    broadcastCameraOff ? 'bg-amber-500 text-black' : 'bg-white/10 text-white'
                  }`}
                >
                  {broadcastCameraOff ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void flipLiveBroadcastCamera()}
                  aria-label="Flip Camera"
                  className="w-7 h-7 rounded-none bg-white/10 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <SwitchCamera className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowStageBoardSheet(true)}
                  aria-label="Co-Host Stage Board"
                  className="relative w-7 h-7 rounded-none bg-white/10 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {(onStageGuests.length > 0 || requestedStageGuests.length > 0) && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-none bg-[#FE2C55] text-[8px] font-black text-white flex items-center justify-center">
                      {onStageGuests.length + requestedStageGuests.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowMusicDeckSheet(true)}
                  aria-label="Music Backing & Requests"
                  className="relative w-7 h-7 rounded-none bg-white/10 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Disc3 className="w-3.5 h-3.5" />
                  {liveSongRequests.filter((r) => r.status === 'pending').length > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-none bg-amber-400 text-[8px] font-black text-black flex items-center justify-center">
                      {liveSongRequests.filter((r) => r.status === 'pending').length}
                    </span>
                  )}
                </button>
                <span className="h-[24px] px-2 rounded-none bg-black/45 text-[#FFD66B] text-[10px] font-bold inline-flex items-center whitespace-nowrap shrink-0 font-mono-num">
                  🪙 {formatCompactCount(activeLiveBroadcast.creatorEarnedCoins || 0)} KM
                </span>
                <span className="h-[24px] px-2 rounded-none bg-black/45 text-white text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 font-mono-num">
                  <span className="w-1.5 h-1.5 rounded-none bg-[#FE2C55] animate-pulse" />
                  <span>{formatDurationClock(broadcastDurationSec)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleExitLivePage()}
                  className="h-[24px] px-2.5 rounded-none bg-[#FE2C55] hover:bg-[#e11d48] text-white text-[10px] font-extrabold shrink-0 cursor-pointer"
                >
                  End
                </button>
              </div>

              {!commentComposerFocused && onStageGuests.length === 0 && (
                <button
                  type="button"
                  data-live-interactive="true"
                  onClick={() => {
                    setRankingTab('weekly');
                    setShowRankingSheet(true);
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-none rounded-none bg-[#16161B]/62 hover:bg-[#16161B]/80 backdrop-blur-xs text-left shrink-0 cursor-pointer shadow-lg"
                >
                  <div className="leading-tight">
                    <div className="text-[10px] sm:text-[11px] font-bold text-white tracking-tight whitespace-nowrap">
                      Kamweflex LIVE
                    </div>
                    <div className="text-[9px] sm:text-[10px] text-[#D4D4D8] whitespace-nowrap">Weekly Ranking</div>
                  </div>
                  <span className="text-[11px] font-extrabold tracking-wide">Rank</span>
                </button>
              )}
            </div>

            {broadcastConnectionStatus === 'reconnecting' && (
              <div className="px-3 py-1 rounded-none bg-amber-500/25 border border-amber-400/50 text-[10px] font-bold text-amber-200 text-center">
                Reconnecting live broadcast...
              </div>
            )}

            {activeLiveBroadcast.nowPlayingTrackTitle && (
              <button
                type="button"
                onClick={() => setShowMusicDeckSheet(true)}
                data-live-interactive="true"
                className="w-fit max-w-full px-2.5 py-1 rounded-none bg-black/45 backdrop-blur-md text-[10px] font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Music2 className="w-3 h-3 text-[#1DB954] shrink-0" />
                <span className="truncate">{activeLiveBroadcast.nowPlayingTrackTitle}</span>
              </button>
            )}

            {renderLiveChallengeFloatingPill(activeLiveBroadcast)}
          </div>

          {/* Middle & Lower Region: Floating Left Comments + Right Vertical Interaction Rail */}
          <div className="relative z-20 flex-1 min-h-0 flex flex-col justify-end px-0 pb-[max(0.15rem,env(safe-area-inset-bottom))] gap-1.5">
            {activeLiveBroadcast.pinnedCommentText && (
              <div className="max-w-[78%] px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-xs flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Pin className="w-3 h-3 text-[#FE2C55] shrink-0" />
                  <span className="text-white truncate">
                    <strong className="text-white/90 mr-1">{activeLiveBroadcast.pinnedCommentAuthor || 'Pinned'}</strong>
                    {activeLiveBroadcast.pinnedCommentText}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void pinBroadcastComment(null)}
                  aria-label="Unpin comment"
                  className="text-white/75 hover:text-white shrink-0 cursor-pointer"
                >
                  <PinOff className="w-3 h-3" />
                </button>
              </div>
            )}

            <div className="flex items-end justify-between gap-1 min-h-0">
              {/* Lower-left Floating Live Comments (NO rectangular card boxes, soft top fade) */}
              <div
                ref={commentsFeedRef}
                data-live-interactive="true"
                className={`flex-1 min-w-0 ${
                  commentComposerFocused
                    ? 'max-h-[clamp(6rem,26dvh,12rem)]'
                    : 'max-h-[clamp(8.5rem,33dvh,17rem)]'
                } overflow-y-auto overscroll-contain no-scrollbar space-y-2 pr-1 [mask-image:linear-gradient(to_bottom,transparent_0%,black_16%,black_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,black_16%,black_100%)]`}
              >
                {visibleBroadcastComments.length === 0 ? (
                  <div className="flex items-center gap-2 text-[12px] text-white/75 [text-shadow:0_1px_4px_rgba(0,0,0,0.85)] py-1">
                    <span className="w-7 h-7 rounded-full bg-black/45 flex items-center justify-center text-sm shrink-0">
                      👋
                    </span>
                    <span>Waiting for viewers to chat...</span>
                  </div>
                ) : (
                  visibleBroadcastComments.map((comment) => {
                    if (comment.kind === 'system') {
                      return (
                        <div
                          key={comment.id}
                          className="kfx-live-chat-pop flex items-center gap-2 text-[12.5px] leading-snug [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]"
                        >
                          <span className="w-7 h-7 rounded-full bg-black/45 backdrop-blur-xs flex items-center justify-center text-xs shrink-0">
                            👋
                          </span>
                          <span className="text-white/80 font-medium truncate">
                            <span className="text-white/70 font-semibold mr-1">{comment.senderName}</span>
                            {comment.body}
                          </span>
                        </div>
                      );
                    }
                    const isGift = comment.kind === 'gift';
                    const isHostComment = comment.senderId === activeLiveBroadcast.artistId || comment.senderRole === 'artist';
                    return (
                      <button
                        key={comment.id}
                        type="button"
                        onClick={() => setSelectedComment(comment)}
                        className="kfx-live-chat-pop w-full text-left flex items-start gap-2 cursor-pointer [text-shadow:0_1px_4px_rgba(0,0,0,0.88)]"
                      >
                        <ResilientImage
                          src={comment.senderAvatarUrl}
                          kind="avatar"
                          alt={comment.senderName}
                          className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5 ring-1 ring-white/25"
                        />
                        <div className="min-w-0 flex-1 leading-snug">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[12px] font-semibold text-white/75 truncate max-w-[150px]">
                              {comment.senderName}
                            </span>
                            {isGift && (
                              <span className="px-1.5 py-0.5 rounded-full bg-sky-500/75 text-white text-[9.5px] font-bold inline-flex items-center gap-0.5 leading-none">
                                <span aria-hidden="true">💎</span>
                                <span>{comment.giftCoins || 1}</span>
                              </span>
                            )}
                            {!isGift && isHostComment && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#FE2C55]/85 text-white text-[9.5px] font-bold inline-flex items-center gap-0.5 leading-none">
                                <span aria-hidden="true">♥</span>
                                <span>Host</span>
                              </span>
                            )}
                          </div>
                          <div className="text-[13px] font-medium text-white break-words">
                            {isGift && comment.giftSvgKey && (
                              <KamweflexGiftSvg
                                visualKey={resolveGiftVisualKey(comment.giftSvgKey || comment.giftName)}
                                className="inline-block w-4 h-4 mr-1 align-text-bottom"
                              />
                            )}
                            <span>{comment.body}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Right-Side Vertical Interaction Rail (Exact Native Order) */}
              <div className="flex flex-col items-center gap-3 shrink-0 pb-0.5 w-[52px] sm:w-[58px] max-h-full overflow-y-auto no-scrollbar">
                {/* A. Host Avatar with White Ring + Pink + (hidden when typing) */}
                {!commentComposerFocused && (
                  <button
                    type="button"
                    onClick={() => setShowStageBoardSheet(true)}
                    aria-label="Co-Host Stage Board"
                    className="relative mb-1 cursor-pointer"
                  >
                    <ResilientImage
                      src={activeLiveBroadcast.artistAvatarUrl}
                      kind="avatar"
                      alt={activeLiveBroadcast.artistName}
                      className="w-10 h-10 sm:w-[46px] sm:h-[46px] rounded-full object-cover ring-2 ring-white shadow-lg"
                    />
                    <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#FE2C55] text-white flex items-center justify-center shadow-md">
                      <Plus className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  </button>
                )}

                {/* B. White Heart + Count (pulses pink on tap) */}
                <button
                  type="button"
                  onClick={() => {
                    triggerHeartPulse();
                    sendBroadcastReaction('❤️');
                  }}
                  aria-label="Send Heart"
                  className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                >
                  <Heart
                    className={`w-7 h-7 sm:w-8 sm:h-8 transition-transform duration-150 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)] ${
                      heartPulseActive
                        ? 'fill-[#FE2C55] text-[#FE2C55] scale-125'
                        : 'fill-white text-white scale-100'
                    }`}
                  />
                  <span className="text-[10px] sm:text-[11px] font-bold text-white font-mono-num [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]">
                    {formatCompactCount(activeLiveBroadcast.totalLikes || 0)}
                  </span>
                </button>

                {/* C. White Speech Bubble (3 dots) + Count */}
                <button
                  type="button"
                  onClick={() => hostCommentInputRef.current?.focus()}
                  aria-label="Focus Comment Input"
                  className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                >
                  <RefCommentDotsSvg className="w-7 h-7 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]" />
                  <span className="text-[11px] font-bold text-white font-mono-num [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]">
                    {formatCompactCount(broadcastComments.length)}
                  </span>
                </button>

                {/* D. White Curved Share Arrow + Share */}
                <button
                  type="button"
                  onClick={() => void handleShareBroadcast(activeLiveBroadcast)}
                  aria-label="Share Broadcast"
                  className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                >
                  <RefShareArrowSvg className="w-7 h-7 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]" />
                  <span className="text-[11px] font-bold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]">
                    Share
                  </span>
                </button>

                {/* E. Pink Gift Box + Gift */}
                <button
                  type="button"
                  onClick={() => setShowGiftDrawer(true)}
                  aria-label="Open Gifts"
                  className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                >
                  <RefGiftBoxSvg className="w-7 h-7 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]" />
                  <span className="text-[11px] font-bold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]">
                    Gift
                  </span>
                </button>
              </div>
            </div>

            {/* Inline Emoji Picker */}
            {showEmojiPicker && (
              <div
                data-live-interactive="true"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/75 backdrop-blur-md overflow-x-auto no-scrollbar"
              >
                {QUICK_EMOJI_LIST.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      setCommentInput((prev) => `${prev}${emoji}`);
                      setShowEmojiPicker(false);
                      hostCommentInputRef.current?.focus();
                    }}
                    className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-lg shrink-0 cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {/* Bottom Row: Add comment... capsule w/ Smiley | Gift | Recharge */}
            <form
              onSubmit={handleSendCommentSubmit}
              data-live-interactive="true"
              className="flex items-center gap-1 min-w-0 shrink-0"
            >
              <div className="flex-1 min-w-0 h-10 sm:h-11 rounded-full bg-[#2B2B30]/62 backdrop-blur-xs flex items-center pl-4 pr-2.5 gap-1.5">
                <input
                  ref={hostCommentInputRef}
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  onFocus={() => setCommentComposerFocused(true)}
                  onBlur={() => setCommentComposerFocused(false)}
                  placeholder="Add comment..."
                  className="flex-1 min-w-0 bg-transparent text-[13px] sm:text-[14px] text-white placeholder:text-[#D4D4D8] focus:outline-none"
                />
                {commentInput.trim().length > 0 ? (
                  <button
                    type="submit"
                    disabled={sendingComment}
                    aria-label="Send Live Comment"
                    className="w-7 h-7 rounded-full bg-[#FE2C55] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {sendingComment ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker((v) => !v)}
                    aria-label="Open Emoji Picker"
                    className="w-7 h-7 rounded-full text-white/85 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <RefSmileySvg className="w-5 h-5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowGiftDrawer(true)}
                className="flex flex-col items-center justify-center gap-0.5 shrink-0 cursor-pointer min-w-[36px]"
              >
                <RefGiftBoxSvg className="w-6 h-6" />
                <span className="text-[10px] font-semibold text-white leading-none">Gift</span>
              </button>

              <button
                type="button"
                onClick={() => openWalletToDeposit()}
                className="flex flex-col items-center justify-center gap-0.5 shrink-0 cursor-pointer min-w-[44px]"
              >
                <RefRechargeCoinSvg className="w-6 h-6" />
                <span className="text-[10px] font-semibold text-white leading-none">Recharge</span>
              </button>
            </form>
          </div>

          {/* Host Moderation / Viewer List Sheet */}
          {showViewersSheet && (
            <div
              onClick={() => setShowViewersSheet(false)}
              className="absolute inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-end justify-center"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="kfx-live-panel-enter w-full max-h-[75%] rounded-t-3xl bg-zinc-950 border-t border-white/15 p-4 flex flex-col space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-cyan-400" />
                    <h3 className="text-sm font-extrabold">
                      Live Viewers ({broadcastViewers.length.toLocaleString()})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowViewersSheet(false)}
                    className="min-h-[40px] min-w-[40px] rounded-full bg-zinc-900 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {broadcastViewers.length === 0 ? (
                    <div className="py-8 text-center text-xs text-zinc-400">
                      Viewers watching your broadcast appear here.
                    </div>
                  ) : (
                    broadcastViewers.map((viewer) => {
                      const isMuted = activeLiveBroadcast.mutedUserIds?.includes(viewer.uid);
                      const isBlocked = activeLiveBroadcast.blockedUserIds?.includes(viewer.uid);
                      const isSelfOrHost =
                        viewer.uid === currentProfile?.uid || viewer.uid === activeLiveBroadcast.artistId;
                      return (
                        <div
                          key={viewer.uid}
                          className="p-2.5 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ResilientImage
                              src={viewer.avatarUrl}
                              kind="avatar"
                              alt={viewer.displayName}
                              className="w-9 h-9 rounded-full object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold truncate">{viewer.displayName}</div>
                              <div className="text-[10px] text-zinc-400 uppercase">
                                {viewer.role}
                                {isMuted ? ' · Muted' : ''}
                                {isBlocked ? ' · Blocked' : ''}
                              </div>
                            </div>
                          </div>

                          {!isSelfOrHost && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  void moderateBroadcastViewer(
                                    isMuted ? 'unmute' : 'mute',
                                    viewer.uid,
                                    viewer.displayName
                                  )
                                }
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[10px] font-extrabold cursor-pointer"
                              >
                                {isMuted ? 'Unmute' : 'Mute'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void moderateBroadcastViewer(
                                    isBlocked ? 'unblock' : 'block',
                                    viewer.uid,
                                    viewer.displayName
                                  )
                                }
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-[10px] font-extrabold cursor-pointer"
                              >
                                {isBlocked ? 'Unblock' : 'Block'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Host Selected Comment Actions */}
          {selectedComment && (
            <div
              onClick={() => setSelectedComment(null)}
              className="absolute inset-0 z-45 bg-black/75 backdrop-blur-xs flex items-end justify-center"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full rounded-t-3xl bg-zinc-950 border-t border-white/15 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-amber-300">
                    Comment by {selectedComment.senderName}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedComment(null)}
                    className="p-1.5 rounded-full bg-zinc-900 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-zinc-200 bg-zinc-900 p-3 rounded-xl border border-zinc-800">
                  {selectedComment.body}
                </p>
                <button                  type="button"
                  onClick={() => {
                    const isAlreadyPinned = activeLiveBroadcast.pinnedCommentId === selectedComment.id;
                    void pinBroadcastComment(isAlreadyPinned ? null : selectedComment);
                    setSelectedComment(null);
                  }}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Pin className="w-4 h-4" />
                  <span>
                    {activeLiveBroadcast.pinnedCommentId === selectedComment.id
                      ? 'Unpin Comment'
                      : 'Pin Comment to Broadcast'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
        {renderSharedStageDrawers()}
      </div>
    );
  }

  // =========================================================================
  // VIEW C: TIKTOK-STYLE FULL-VIEWPORT VERTICAL SWIPEABLE LIVE FEED
  // =========================================================================
  return (
    <div className="fixed inset-0 z-[65] h-[100dvh] w-full bg-black text-white overflow-hidden select-none">
      <style>{`
@keyframes kfx-live-room-enter { from { opacity: 0; transform: translateY(14px) scale(.985); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes kfx-live-ambient-pulse { 0%,100% { box-shadow: 0 0 0 1px rgba(57,255,20,.12), 0 0 24px rgba(57,255,20,.04); } 50% { box-shadow: 0 0 0 1px rgba(57,255,20,.36), 0 0 34px rgba(57,255,20,.12); } }
@keyframes kfx-live-heart-burst { 0% { opacity: 0; transform: translateY(8px) scale(.55) rotate(-10deg); } 18% { opacity: 1; transform: translateY(0) scale(1.12) rotate(4deg); } 70% { opacity: 1; } 100% { opacity: 0; transform: translateY(-76px) scale(.9) rotate(8deg); } }
.kfx-live-room-motion { animation: kfx-live-room-enter .38s cubic-bezier(.2,.75,.25,1) both; }
.kfx-live-stage-frame { animation: kfx-live-ambient-pulse 4.5s ease-in-out infinite; }
.kfx-live-heart-burst { animation: kfx-live-heart-burst 950ms ease-out both; }
@media (prefers-reduced-motion: reduce) { .kfx-live-room-motion, .kfx-live-stage-frame, .kfx-live-heart-burst { animation: none !important; } }
`}</style>
      <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_50%_15%,rgba(57,255,20,0.10),transparent_55%)]" aria-hidden="true" />
      {/* Compact Translucent Top Navigation & Filter Header (hidden when watching live feed for exact full-bleed reference layout) */}
      {(feedTab === 'recent' || feedStreams.length === 0) && (
      <header className="absolute top-0 inset-x-0 z-30 bg-gradient-to-b from-black/90 via-black/60 to-transparent px-3 sm:px-5 pt-3 pb-4 pointer-events-none">
        <div className="max-w-5xl mx-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 pointer-events-auto">
          {/* Exit Home Button */}
          <button
            type="button"
            onClick={() => void handleExitLivePage()}
            aria-label="Exit Live Broadcast Feed"
            className="order-1 min-h-[42px] px-3 py-2 rounded-full bg-black/60 hover:bg-black/85 backdrop-blur-md border border-[#282828] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#1DB954]" />
            <span>Exit</span>
          </button>

          {/* Feed Tabs: For You | Following | Popular | Past Lives | Categories */}
          <nav
            aria-label="Live Broadcast Feed Filters"
            className="order-3 sm:order-2 w-full sm:w-auto min-w-0 flex items-center justify-start sm:justify-center gap-1.5 px-1.5 py-1 rounded-full bg-black/65 backdrop-blur-md border border-[#282828] overflow-x-auto no-scrollbar"
          >
            {(
              [
                { id: 'for_you', label: 'For You' },
                { id: 'following', label: 'Following' },
                { id: 'popular', label: 'Popular' },
                { id: 'recent', label: `Recent Lives${filteredRecentBroadcasts.length > 0 ? ` (${filteredRecentBroadcasts.length})` : ''}` },
              ] as const
            ).map((tab) => {
              const active = feedTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFeedTab(tab.id);
                    setActiveFeedIndex(0);
                    feedContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition ${
                    active
                      ? 'kfx-neon-btn bg-gradient-to-r from-[#1DB954] to-[#1ED760] text-[#050505] shadow-sm'
                      : 'text-zinc-200 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowCategoriesBar((v) => !v)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer transition ${
                showCategoriesBar || selectedCategory !== 'All'
                  ? 'kfx-warm-btn bg-gradient-to-r from-[#FFD000] to-[#FFA42B] text-[#050505]'
                  : 'text-zinc-200 hover:text-white'
              }`}
            >
              <Filter className="w-3 h-3" />
              <span>{selectedCategory === 'All' ? 'Categories' : selectedCategory}</span>
            </button>
          </nav>

          {/* Go Live CTA (Artists / Admins) or Refresh */}
          <div className="order-2 sm:order-3 flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleRefreshDiscovery()}
              aria-label="Refresh live streams"
              title="Refresh Live Streams"
              className="min-h-[42px] min-w-[42px] rounded-full bg-black/60 hover:bg-black/85 backdrop-blur-md border border-[#282828] text-white flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${refreshingList ? 'animate-spin' : ''}`} />
            </button>

            {canBroadcastLive && (
              <button
                type="button"
                onClick={() => setStudioOpen(true)}
                className="min-h-[42px] px-3.5 py-2 rounded-full bg-gradient-to-r from-rose-600 to-[#FFA42B] hover:opacity-95 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Video className="w-4 h-4" />
                <span>Go Live</span>
              </button>
            )}
          </div>
        </div>

        {/* Expandable Category Filter Bar */}
        {showCategoriesBar && (
          <div className="max-w-4xl mx-auto mt-2.5 flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto no-scrollbar pointer-events-auto pb-1">
            {(['All', ...BROADCAST_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setActiveFeedIndex(0);
                    setShowCategoriesBar(false);
                    feedContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition ${
                    active
                      ? 'kfx-neon-btn bg-gradient-to-r from-[#1DB954] to-[#1ED760] text-[#050505]'
                      : 'bg-black/70 backdrop-blur-md border border-[#282828] text-zinc-200 hover:border-[#1DB954]/60'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}
      </header>
      )}

      {/* Desktop Up / Down Vertical Swipe Controls */}
      {feedStreams.length > 1 && (
        <div className="hidden md:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-2">
          <button
            type="button"
            disabled={activeFeedIndex <= 0}
            onClick={() => scrollToFeedIndex(activeFeedIndex - 1)}
            aria-label="Previous live broadcast"
            className="kfx-live-control w-11 h-11 rounded-full bg-black/60 hover:bg-black/85 disabled:opacity-30 backdrop-blur-md border border-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <span className="text-[11px] font-mono-num font-bold text-zinc-300 bg-black/60 px-2 py-0.5 rounded-full border border-white/10">
            {activeFeedIndex + 1}/{feedStreams.length}
          </span>
          <button
            type="button"
            onClick={() => scrollToFeedIndex(activeFeedIndex + 1)}
            disabled={activeFeedIndex >= feedStreams.length - 1}
            aria-label="Next live broadcast"
            className="kfx-live-control w-11 h-11 rounded-full bg-black/60 hover:bg-black/85 disabled:opacity-30 backdrop-blur-md border border-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Main Feed: Recent Lives Archive OR Snap-Scrolling Active Live Feed */}
      {feedTab === 'recent' ? (
        <div className="h-[100dvh] w-full overflow-y-auto pt-28 sm:pt-24 pb-20 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2">
                  <History className="w-5 h-5 text-[#1DB954]" />
                  <span>Recent Lives Archive</span>
                </h1>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Every ended live broadcast is archived with its duration, hearts, gifts, challenges, co-hosts, and chat feed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRefreshDiscovery()}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-extrabold text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingList ? 'animate-spin' : ''}`} />
                <span>Refresh Archive</span>
              </button>
            </div>

            {filteredRecentBroadcasts.length === 0 ? (
              <div className="rounded-3xl bg-zinc-950/90 border border-zinc-800 p-8 text-center space-y-3 shadow-2xl">
                <div className="w-14 h-14 rounded-2xl bg-[#1DB954]/15 border border-[#1DB954]/30 text-[#1DB954] mx-auto flex items-center justify-center">
                  <History className="w-7 h-7" />
                </div>
                <div className="font-display text-lg font-extrabold text-white">
                  No Recent Lives Recorded Yet
                </div>
                <p className="text-xs sm:text-sm text-zinc-400 max-w-md mx-auto">
                  When an artist opens and closes a live stream, its complete broadcast recap and saved room activity will appear right here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredRecentBroadcasts.map((recent) => (
                  <button
                    key={recent.id}
                    type="button"
                    onClick={() => void handleOpenRecentActivity(recent)}
                    className="group text-left rounded-3xl bg-[#181818] hover:bg-[#202020] border border-[#282828] hover:border-[#1DB954]/60 p-4 space-y-3 transition shadow-xl cursor-pointer flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ResilientImage
                            src={recent.artistAvatarUrl}
                            kind="avatar"
                            alt={recent.artistName}
                            className="w-11 h-11 rounded-full object-cover border border-[#1DB954]/60 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-extrabold text-white truncate">
                              {recent.artistName}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate">
                              {formatEndedTimestamp(recent.endedAtMs || recent.startedAtMs)}
                            </div>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-zinc-800 border border-zinc-700 text-[10px] font-extrabold uppercase text-zinc-300 shrink-0">
                          Ended
                        </span>
                      </div>

                      <div>
                        <div className="text-sm font-extrabold text-white line-clamp-2 group-hover:text-[#1DB954] transition">
                          {recent.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                          <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-emerald-300 font-bold">
                            {recent.category || 'Music Showcase'}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono-num">
                            <Clock className="w-3 h-3" />
                            {formatDurationClock(
                              recent.durationSec ||
                                (recent.endedAtMs && recent.startedAtMs
                                  ? Math.max(1, Math.floor((recent.endedAtMs - recent.startedAtMs) / 1000))
                                  : 0)
                            )}
                          </span>
                        </div>
                      </div>

                      {recent.nowPlayingTrackTitle && (
                        <div className="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-[11px] text-zinc-300 flex items-center gap-1.5 truncate">
                          <Music2 className="w-3.5 h-3.5 text-[#1DB954] shrink-0" />
                          <span className="truncate">{recent.nowPlayingTrackTitle}</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-white/10 space-y-2.5">
                      <div className="grid grid-cols-4 gap-1.5 text-center text-[11px] font-mono-num">
                        <div className="px-2 py-1.5 rounded-xl bg-black/40">
                          <div className="text-zinc-400 text-[10px]">Peak</div>
                          <div className="font-extrabold text-cyan-300">
                            {Math.max(recent.peakViewerCount || 0, recent.viewerCount || 0).toLocaleString()}
                          </div>
                        </div>
                        <div className="px-2 py-1.5 rounded-xl bg-black/40">
                          <div className="text-zinc-400 text-[10px]">Hearts</div>
                          <div className="font-extrabold text-rose-400">
                            {(recent.totalLikes || 0).toLocaleString()}
                          </div>
                        </div>
                        <div className="px-2 py-1.5 rounded-xl bg-black/40">
                          <div className="text-zinc-400 text-[10px]">Coins</div>
                          <div className="font-extrabold text-[#FFD000]">
                            {(recent.totalGiftsCoins || 0).toLocaleString()}
                          </div>
                        </div>
                        <div className="px-2 py-1.5 rounded-xl bg-black/40">
                          <div className="text-zinc-400 text-[10px]">Chat</div>
                          <div className="font-extrabold text-emerald-300">
                            {(recent.commentsCount || 0).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      <div className="w-full min-h-[38px] rounded-xl bg-[#1DB954]/15 group-hover:bg-[#1DB954] border border-[#1DB954]/40 text-[#1DB954] group-hover:text-black text-xs font-extrabold flex items-center justify-center gap-1.5 transition">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>View Saved Live Activity</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : feedStreams.length === 0 ? (
        <div className="h-[100dvh] w-full overflow-y-auto pt-28 sm:pt-24 pb-16 px-4 sm:px-6 flex items-center justify-center">
          <div className="w-full max-w-2xl mx-auto">
            <div className="rounded-3xl bg-zinc-950/90 border border-zinc-800 p-7 text-center space-y-4 shadow-2xl">
              <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-400 mx-auto flex items-center justify-center">
                <Radio className="w-7 h-7" />
              </div>
              <h1 className="font-display text-xl font-extrabold text-white">
                {feedTab === 'following'
                  ? 'No Followed Artists Live Right Now'
                  : selectedCategory !== 'All'
                  ? `No Live Streams in ${selectedCategory}`
                  : 'No Artists Are Live Right Now'}
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {feedTab === 'following'
                  ? 'No followed artists are live right now. They will appear here immediately when they go live.'
                  : 'No artists are currently live. Live stages appear automatically whenever an artist goes live.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {(feedTab !== 'for_you' || selectedCategory !== 'All') && (
                  <button
                    type="button"
                    onClick={() => {
                      setFeedTab('for_you');
                      setSelectedCategory('All');
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Show For You Feed
                  </button>
                )}
                {filteredRecentBroadcasts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFeedTab('recent')}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-900 border border-[#1DB954]/50 text-xs font-extrabold text-[#1DB954] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <History className="w-4 h-4" />
                    <span>View Recent Lives ({filteredRecentBroadcasts.length})</span>
                  </button>
                )}
                {blockedCreatorIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleUnblockAllCreators}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-bold text-zinc-300 cursor-pointer"
                  >
                    Unblock Hidden Creators ({blockedCreatorIds.length})
                  </button>
                )}
                {canBroadcastLive ? (
                  <button
                    type="button"
                    onClick={() => setStudioOpen(true)}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-[#F59E0B] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                    <span>Go Live Now</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleExitLivePage()}
                    className="kfx-neon-btn min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#1DB954] to-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer"
                  >
                    Back to Music Home
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          ref={feedContainerRef}
          onScroll={handleFeedScroll}
          className="h-[100dvh] w-full overflow-y-auto snap-y snap-mandatory scroll-smooth no-scrollbar"
        >
          {feedStreams.map((stream, index) => {
            const isActiveSlide = index === activeFeedIndex;
            const isConnectedToThis = Boolean(
              firebaseUser && activeLiveBroadcast?.id === stream.id && isActiveSlide
            );
            const isFollowingThis = followingIds.has(stream.artistId);
            const hasActiveBattle = isActiveSlide && activeLiveBroadcast?.id === stream.id && activeChallenges.length > 0;

            return (
              <section
                key={stream.id}
                className="relative h-[100dvh] w-full snap-start snap-always flex items-center justify-center bg-black overflow-hidden"
              >
                {/* Ambient blurred backdrop for wide screens */}
                <div
                  aria-hidden="true"
                  className="hidden sm:block absolute inset-0 bg-gradient-to-b from-[#181818] via-[#121212] to-black opacity-95"
                />

                {/* Portrait 9:16 Stage Frame (Tap anywhere on stage for TikTok Floating Heart Burst) */}
                <div
                  onPointerDown={isActiveSlide ? handleStagePointerDown : undefined}
                  onClick={isActiveSlide ? handleStageTap : undefined}
                  className="relative w-full h-full min-h-0 sm:h-[94dvh] sm:w-auto sm:aspect-[9/16] sm:max-w-[460px] sm:rounded-3xl overflow-hidden bg-[#121212] sm:border sm:border-[#282828] shadow-2xl flex flex-col justify-between [padding-bottom:env(safe-area-inset-bottom)]"
                >
                  {/* Video / Signed-Out Poster / Multi-Guest Stage Boxes */}
                  {!firebaseUser ? (
                    <div className="absolute inset-0 bg-[#121212] flex items-center justify-center">
                      <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#242424] via-[#181818] to-[#121212]">
                        <div className="w-28 h-28 rounded-full p-1 bg-gradient-to-tr from-[#1DB954] to-[#FFD000] shadow-2xl mb-4">
                          <ResilientImage
                            src={stream.artistAvatarUrl}
                            kind="avatar"
                            alt={stream.artistName}
                            className="w-full h-full rounded-full object-cover bg-[#121212]"
                          />
                        </div>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold uppercase tracking-wider mb-3">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                          <span>LIVE NOW</span>
                        </span>
                        <h2 className="font-display text-lg font-extrabold text-white">
                          {stream.artistName}
                        </h2>
                        <p className="text-xs text-zinc-300 mt-1 max-w-xs line-clamp-2">
                          {stream.title}
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowAuthModal(true)}
                          className="kfx-neon-btn mt-5 min-h-[44px] px-5 py-2.5 rounded-full bg-gradient-to-r from-[#1DB954] to-[#1ED760] hover:brightness-105 text-[#050505] text-xs font-extrabold shadow-xl cursor-pointer"
                        >
                          Sign In to Watch &amp; Chat Live
                        </button>
                      </div>
                    </div>
                  ) : isConnectedToThis ? (
                    <>
                      {renderStageParticipantsCanvas(stream, false)}
                      {isActiveSlide && broadcastConnectionStatus === 'reconnecting' && (
                        <div className="absolute top-28 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-amber-400/55 text-amber-300 text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-lg animate-pulse">
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Reconnecting live stream...</span>
                        </div>
                      )}
                      {isActiveSlide && (viewerAudioMuted || needsTapToUnmute) && (
                        <button
                          type="button"
                          onClick={() => {
                            setViewerAudioMuted(false);
                            setNeedsTapToUnmute(false);
                          }}
                          className="absolute top-24 left-1/2 -translate-x-1/2 z-30 min-h-[40px] px-4 py-1.5 rounded-full bg-black/75 hover:bg-black backdrop-blur-md border border-[#1DB954]/60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xl cursor-pointer animate-pulse"
                        >
                          <VolumeX className="w-4 h-4 text-[#1DB954]" />
                          <span>Tap to Unmute Audio</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="absolute inset-0 bg-[#121212] flex items-center justify-center">
                      <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#242424] via-[#181818] to-[#121212] space-y-3">
                        <div className="w-24 h-24 rounded-full p-0.5 bg-gradient-to-tr from-[#1DB954] to-[#FFD000] shadow-2xl">
                          <ResilientImage
                            src={stream.artistAvatarUrl}
                            kind="avatar"
                            alt={stream.artistName}
                            className="w-full h-full rounded-full object-cover bg-[#121212]"
                          />
                        </div>
                        <div className="text-sm font-extrabold text-white">
                          {isActiveSlide && broadcastConnectionStatus === 'failed'
                            ? 'Live signal interrupted'
                            : isActiveSlide && broadcastConnectionStatus === 'reconnecting'
                            ? 'Reconnecting to live stream...'
                            : `Tuning into ${stream.artistName}...`}
                        </div>
                        {isActiveSlide && broadcastConnectionStatus === 'failed' && (
                          <button
                            type="button"
                            onClick={handleRetryConnection}
                            className="min-h-[44px] px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <RefreshCw className="w-4 h-4" />
                            <span>Retry Connection</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Gift Celebration, Double-Tap Hearts & Floating Reactions on Active Slide */}
                  {isActiveSlide && <LiveGiftCelebrationOverlay celebration={activeGiftCelebration} />}

                  {isActiveSlide &&
                    stageTapHearts.map((heart) => (
                      <div
                        key={heart.id}
                        aria-hidden="true"
                        style={
                          {
                            left: heart.x,
                            top: heart.y,
                            color: heart.color,
                            filter: `drop-shadow(0 0 18px ${heart.color})`,
                            '--kfx-heart-drift': `${heart.drift}px`,
                            '--kfx-heart-rot': `${heart.rot}deg`,
                            '--kfx-heart-scale': heart.scale,
                          } as React.CSSProperties
                        }
                        className="kfx-double-tap-heart pointer-events-none absolute z-35"
                      >
                        <Heart className="w-14 h-14 fill-current" />
                      </div>
                    ))}

                  {isActiveSlide && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute right-4 bottom-44 w-24 h-64 z-20 overflow-visible"
                    >
                      {broadcastReactions.slice(-12).map((rx, rIdx) => (
                        <div
                          key={rx.id}
                          style={{
                            right: `${(rIdx % 3) * 16 + 4}px`,
                          }}
                          className="kfx-live-reaction-float absolute bottom-0 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-xs border border-white/15 text-base shadow-lg"
                        >
                          {rx.emoji}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Subtle top & bottom translucent gradient scrims for crisp legibility over live video */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 inset-x-0 h-32 z-10 bg-gradient-to-b from-black/62 via-black/22 to-transparent"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0 inset-x-0 h-60 z-10 bg-gradient-to-t from-black/72 via-black/32 to-transparent"
                  />

                  {/* Top Section: Streamer Profile Header | Discovery Row | Edge-Docked Weekly Ranking Card (Zero Padding) */}
                  <div className="relative z-20 shrink-0 pt-[max(0.25rem,env(safe-area-inset-top))] px-0 space-y-1">
                    {/* Row 1: Streamer Profile Header */}
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 bg-black/35 backdrop-blur-xs rounded-full py-0.5 pl-0.5 pr-[3px] max-w-[68%]">
                        <button
                          type="button"
                          onClick={() => setProfileSheetBroadcast(stream)}
                          className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                        >
                          <ResilientImage
                            src={stream.artistAvatarUrl}
                            kind="avatar"
                            alt={stream.artistName}
                            className="w-8 h-8 sm:w-10 sm:h-10 rounded-full object-cover shrink-0"
                          />
                          <div className="min-w-0 leading-tight pr-0.5">
                            <div className="text-[12px] sm:text-[13px] font-bold text-white truncate flex items-center gap-1 [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
                              <span className="truncate">{stream.artistName}</span>
                              <CheckCircle2 className="w-3 h-3 text-[#1DB954] shrink-0" />
                            </div>
                            <div className="text-[10px] sm:text-[11px] text-[#E4E4E7] font-mono-num truncate [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
                              {formatCompactCount(stream.totalLikes || 0)} likes
                            </div>
                          </div>
                        </button>

                        {currentProfile?.uid !== stream.artistId && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!firebaseUser) {
                                setShowAuthModal(true);
                                return;
                              }
                              void toggleFollowUser({
                                uid: stream.artistId,
                                displayName: stream.artistName,
                                avatarUrl: stream.artistAvatarUrl,
                              });
                            }}
                            className={`h-7 px-2.5 sm:px-3 rounded-full text-[11px] sm:text-[12px] font-bold inline-flex items-center gap-0.5 shrink-0 cursor-pointer transition ${
                              isFollowingThis
                                ? 'bg-zinc-800/45 text-white'
                                : 'bg-[#FE2C55] hover:bg-[#e11d48] text-white'
                            }`}
                          >
                            {isFollowingThis ? (
                              <span>Following</span>
                            ) : (
                              <>
                                <Plus className="w-3 h-3 stroke-[3]" />
                                <span>Follow</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {/* Right Cluster: 2 participant avatars | eye viewer pill | crisp white X close */}
                      <div className="flex items-center gap-1 shrink-0">
                        <div className="hidden min-[360px]:flex items-center -space-x-1">
                          {(isConnectedToThis && broadcastViewers.length > 0
                            ? broadcastViewers
                                .filter((v) => v.uid !== stream.artistId)
                                .slice(0, 2)
                                .map((v) => ({
                                  id: v.uid,
                                  url: v.avatarUrl,
                                  name: v.displayName,
                                }))
                            : onStageGuests.slice(0, 2).map((g) => ({
                                id: g.uid,
                                url: g.avatarUrl,
                                name: g.displayName,
                              }))
                          ).map((p) => (
                            <ResilientImage
                              key={p.id}
                              src={p.url}
                              kind="avatar"
                              alt={p.name}
                              className="w-[26px] h-[26px] rounded-full object-cover bg-zinc-800 ring-1 ring-white/60"
                            />
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => setShowViewersSheet(true)}
                          className="h-[26px] px-2 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white text-[10px] sm:text-[11px] font-mono-num font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-white" />
                          <span>
                            {formatCompactCount(
                              Math.max(
                                Math.max(0, (stream.viewerCount || 0) - 1),
                                isConnectedToThis
                                  ? broadcastViewers.filter((v) => v.uid !== stream.artistId).length
                                  : 0
                              )
                            )}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleExitLivePage()}
                          aria-label="Close Live Room"
                          className="w-8 h-8 flex items-center justify-center text-white hover:opacity-80 cursor-pointer shrink-0"
                        >
                          <X className="w-6 h-6 stroke-[2.2]" />
                        </button>
                      </div>
                    </div>

                    {/* Row 2: Daily Ranking | LIVE Match | Explore > */}
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto no-scrollbar">
                        <button
                          type="button"
                          data-live-interactive="true"
                          onClick={() => {
                            setRankingTab('daily');
                            setShowRankingSheet(true);
                          }}
                          className="h-[25px] px-2 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <RefFlameSvg className="w-3.5 h-3.5" />
                          <span>Daily Ranking</span>
                        </button>
                        <button
                          type="button"
                          data-live-interactive="true"
                          onClick={() => setShowChallengeSheet(true)}
                          className="h-[25px] px-2 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <RefPlanetSvg className="w-3.5 h-3.5" />
                          <span>LIVE Match</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        data-live-interactive="true"
                        onClick={() => setShowExploreSheet(true)}
                        className="h-[25px] pl-2 pr-1 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-xs text-white text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span className="w-3 h-3 rounded-full bg-gradient-to-tr from-[#FF4D9E] to-[#C026D3] shrink-0" />
                        <span>Explore</span>
                        <ChevronRight className="w-3.5 h-3.5 text-white -ml-0.5" />
                      </button>
                    </div>

                    {/* Row 3: On-stage guest/host compact toolbar (left, only when on stage) + Floating Weekly Ranking card (right) */}
                    <div className="flex items-start justify-between gap-2 pt-0.5">
                      {isActiveSlide && (currentUserOnStage || isHostOrAdminOnStage) ? (
                        <div
                          data-live-interactive="true"
                          className="flex items-center gap-1 bg-black/45 backdrop-blur-md rounded-full p-1 border border-white/10 max-w-[60%] overflow-x-auto no-scrollbar"
                        >
                          <button
                            type="button"
                            onClick={toggleBroadcastMic}
                            aria-label={broadcastMicMuted ? 'Unmute Stage Mic' : 'Mute Stage Mic'}
                            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                              broadcastMicMuted ? 'bg-[#FE2C55] text-white' : 'bg-white/10 text-white'
                            }`}
                          >
                            {broadcastMicMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={toggleBroadcastCamera}
                            aria-label={broadcastCameraOff ? 'Enable Stage Cam' : 'Disable Stage Cam'}
                            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${
                              broadcastCameraOff ? 'bg-amber-500 text-black' : 'bg-white/10 text-white'
                            }`}
                          >
                            {broadcastCameraOff ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => void flipLiveBroadcastCamera()}
                            aria-label="Flip Stage Camera"
                            className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <SwitchCamera className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowStageBoardSheet(true)}
                            aria-label="Co-Host Stage Boxes"
                            className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowMusicDeckSheet(true)}
                            aria-label="Music Deck & Song Requests"
                            className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Disc3 className="w-3.5 h-3.5" />
                          </button>
                          {currentUserOnStage && (
                            <button
                              type="button"
                              onClick={() => void leaveStageSeat()}
                              className="h-7 px-2 rounded-full bg-[#FE2C55] text-white text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Step Down
                            </button>
                          )}
                        </div>
                      ) : (
                        <div />
                      )}

                      {!commentComposerFocused && onStageGuests.length === 0 && (
                        <button
                          type="button"
                          data-live-interactive="true"
                          onClick={() => {
                            setRankingTab('weekly');
                            setShowRankingSheet(true);
                          }}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-l-[10px] rounded-r-none bg-[#16161B]/62 hover:bg-[#16161B]/80 backdrop-blur-xs text-left shrink-0 cursor-pointer shadow-lg"
                        >
                          <div className="leading-tight">
                            <div className="text-[10px] sm:text-[11px] font-bold text-white tracking-tight whitespace-nowrap">
                              Kamweflex LIVE
                            </div>
                            <div className="text-[9px] sm:text-[10px] text-[#D4D4D8] whitespace-nowrap">Weekly Ranking</div>
                          </div>
                          <RefTrophySvg className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
                        </button>
                      )}
                    </div>

                    {/* Stage Invite Banner + Synced Track Pill + Live Battle Scoreboard */}
                    {isActiveSlide && (
                      <div className="space-y-1.5">
                        {hasActiveBattle && (
                          <button
                            type="button"
                            data-live-interactive="true"
                            onClick={() => setShowChallengeSheet(true)}
                            className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FFD000]/18 backdrop-blur-md border border-[#FFD000]/60 text-[#FFD000] text-[11px] font-extrabold flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                          >
                            <span aria-hidden="true">⚔️</span>
                            <span>LIVE BATTLE IS HAPPENING — JOIN NOW!</span>
                          </button>
                        )}
                        {myStageGuest?.status === 'invited' && !currentUserOnStage && (
                          <div
                            data-live-interactive="true"
                            className="px-3 py-2 rounded-2xl bg-[#1DB954]/20 backdrop-blur-md border border-[#1DB954]/60 flex items-center justify-between gap-2"
                          >
                            <span className="text-[11px] font-extrabold text-white">
                              {stream.artistName} invited you on stage!
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => void acceptStageInvite()}
                                className="min-h-[28px] px-2.5 py-1 rounded-full bg-[#1DB954] text-black text-[10px] font-extrabold cursor-pointer"
                              >
                                Join Stage
                              </button>
                              <button
                                type="button"
                                onClick={() => void leaveStageSeat()}
                                className="min-h-[28px] px-2 py-1 rounded-full bg-black/60 text-zinc-300 text-[10px] font-bold cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        )}
                        {stream.nowPlayingTrackTitle && (
                          <button
                            type="button"
                            onClick={() => setShowMusicDeckSheet(true)}
                            data-live-interactive="true"
                            className="w-fit max-w-full px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md text-[10px] font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Music2 className="w-3 h-3 text-[#1DB954] shrink-0" />
                            <span className="truncate">{stream.nowPlayingTrackTitle}</span>
                          </button>
                        )}
                        {renderLiveChallengeFloatingPill(stream)}
                      </div>
                    )}
                  </div>

                  {/* Lower Section: Floating Left Comments + Right Vertical Interaction Rail + Bottom Bar */}
                  <div className="relative z-20 flex-1 min-h-0 flex flex-col justify-end px-0 pb-[max(0.15rem,env(safe-area-inset-bottom))] gap-1.5">
                    {isActiveSlide && stream.pinnedCommentText && (
                      <div className="max-w-[78%] px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-xs flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Pin className="w-3 h-3 text-[#FE2C55] shrink-0" />
                          <span className="text-white truncate">
                            <strong className="text-white/90 mr-1">{stream.pinnedCommentAuthor || 'Pinned'}</strong>
                            {stream.pinnedCommentText}
                          </span>
                        </div>
                        {isHostOrAdminOnStage && (
                          <button
                            type="button"
                            onClick={() => void pinBroadcastComment(null)}
                            aria-label="Unpin comment"
                            className="text-white/75 hover:text-white shrink-0 cursor-pointer"
                          >
                            <PinOff className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex items-end justify-between gap-1 min-h-0">
                      {/* Lower-left Floating Live Comments (NO rectangular card boxes, soft top fade) */}
                      <div
                        ref={isActiveSlide ? commentsFeedRef : undefined}
                        className={`flex-1 min-w-0 ${
                          commentComposerFocused
                            ? 'max-h-[clamp(6rem,26dvh,12rem)]'
                            : 'max-h-[clamp(8.5rem,33dvh,17rem)]'
                        } overflow-y-auto overscroll-contain no-scrollbar space-y-2 pr-1 [mask-image:linear-gradient(to_bottom,transparent_0%,black_16%,black_100%)] [-webkit-mask-image:linear-gradient(to_bottom,transparent_0%,black_16%,black_100%)]`}
                      >
                        {isActiveSlide && (isConnectedToThis || activeLiveBroadcast?.id === stream.id) ? (
                          visibleBroadcastComments.length === 0 ? (
                            <div className="flex items-center gap-2 text-[12px] text-white/75 [text-shadow:0_1px_4px_rgba(0,0,0,0.85)] py-1">
                              <span className="w-7 h-7 rounded-full bg-black/45 flex items-center justify-center text-sm shrink-0">
                                👋
                              </span>
                              <span>Say hello to {stream.artistName}!</span>
                            </div>
                          ) : (
                            visibleBroadcastComments.map((comment) => {
                              if (comment.kind === 'system') {
                                return (
                                  <div
                                    key={comment.id}
                                    className="kfx-live-chat-pop flex items-center gap-2 text-[12.5px] leading-snug [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]"
                                  >
                                    <span className="w-7 h-7 rounded-full bg-black/45 backdrop-blur-xs flex items-center justify-center text-xs shrink-0">
                                      👋
                                    </span>
                                    <span className="text-white/80 font-medium truncate">
                                      <span className="text-white/70 font-semibold mr-1">{comment.senderName}</span>
                                      {comment.body}
                                    </span>
                                  </div>
                                );
                              }
                              const isGift = comment.kind === 'gift';
                              const isHostComment =
                                comment.senderId === stream.artistId || comment.senderRole === 'artist';
                              const innerCommentContent = (
                                <>
                                  <ResilientImage
                                    src={comment.senderAvatarUrl}
                                    kind="avatar"
                                    alt={comment.senderName}
                                    className="w-7 h-7 rounded-full object-cover shrink-0 mt-0.5 ring-1 ring-white/25"
                                  />
                                  <div className="min-w-0 flex-1 leading-snug">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="text-[12px] font-semibold text-white/75 truncate max-w-[150px]">
                                        {comment.senderName}
                                      </span>
                                      {isGift && (
                                        <span className="px-1.5 py-0.5 rounded-full bg-sky-500/75 text-white text-[9.5px] font-bold inline-flex items-center gap-0.5 leading-none">
                                          <span aria-hidden="true">💎</span>
                                          <span>{comment.giftCoins || 1}</span>
                                        </span>
                                      )}
                                      {!isGift && isHostComment && (
                                        <span className="px-1.5 py-0.5 rounded-full bg-[#FE2C55]/85 text-white text-[9.5px] font-bold inline-flex items-center gap-0.5 leading-none">
                                          <span aria-hidden="true">♥</span>
                                          <span>Host</span>
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[13px] font-medium text-white break-words">
                                      {isGift && comment.giftSvgKey && (
                                        <KamweflexGiftSvg
                                          visualKey={resolveGiftVisualKey(comment.giftSvgKey || comment.giftName)}
                                          className="inline-block w-4 h-4 mr-1 align-text-bottom"
                                        />
                                      )}
                                      <span>{comment.body}</span>
                                    </div>
                                  </div>
                                </>
                              );
                              return isHostOrAdminOnStage ? (
                                <button
                                  key={comment.id}
                                  type="button"
                                  data-live-interactive="true"
                                  onClick={() => setSelectedComment(comment)}
                                  className="kfx-live-chat-pop w-full text-left flex items-start gap-2 cursor-pointer [text-shadow:0_1px_4px_rgba(0,0,0,0.88)]"
                                >
                                  {innerCommentContent}
                                </button>
                              ) : (
                                <div
                                  key={comment.id}
                                  className="kfx-live-chat-pop w-full text-left flex items-start gap-2 [text-shadow:0_1px_4px_rgba(0,0,0,0.88)]"
                                >
                                  {innerCommentContent}
                                </div>
                              );
                            })
                          )
                        ) : null}
                      </div>

                      {/* Right-Side Vertical Interaction Rail (Exact Native Order) */}
                      <div className="flex flex-col items-center gap-3 shrink-0 pb-0.5 w-[52px] sm:w-[58px] max-h-full overflow-y-auto no-scrollbar">
                        {/* A. Streamer Avatar with White Ring + Pink + Follow Shortcut (hidden when typing) */}
                        {!commentComposerFocused && (
                          <button
                            type="button"
                            onClick={() => {
                              if (currentProfile?.uid === stream.artistId || isFollowingThis) {
                                setProfileSheetBroadcast(stream);
                                return;
                              }
                              if (!firebaseUser) {
                                setShowAuthModal(true);
                                return;
                              }
                              void toggleFollowUser({
                                uid: stream.artistId,
                                displayName: stream.artistName,
                                avatarUrl: stream.artistAvatarUrl,
                              });
                            }}
                            aria-label={isFollowingThis ? 'View Streamer Profile' : 'Follow Streamer'}
                            className="relative mb-1 cursor-pointer"
                          >
                            <ResilientImage
                              src={stream.artistAvatarUrl}
                              kind="avatar"
                              alt={stream.artistName}
                              className="w-10 h-10 sm:w-[46px] sm:h-[46px] rounded-full object-cover ring-2 ring-white shadow-lg"
                            />
                            {currentProfile?.uid !== stream.artistId && !isFollowingThis && (
                              <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-[#FE2C55] text-white flex items-center justify-center shadow-md">
                                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                              </span>
                            )}
                          </button>
                        )}

                        {/* B. White Heart Icon + Compact Bold Like Count (pulses pink on tap) */}
                        <button
                          type="button"
                          onClick={() => {
                            if (!firebaseUser) {
                              setShowAuthModal(true);
                              return;
                            }
                            triggerHeartPulse();
                            sendBroadcastReaction('❤️');
                          }}
                          aria-label="Send Heart Tap"
                          className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                        >
                          <Heart
                            className={`w-7 h-7 sm:w-8 sm:h-8 transition-transform duration-150 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)] ${
                              heartPulseActive
                                ? 'fill-[#FE2C55] text-[#FE2C55] scale-125'
                                : 'fill-white text-white scale-100'
                            }`}
                          />
                          <span className="text-[10px] sm:text-[11px] font-bold text-white font-mono-num [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]">
                            {formatCompactCount(stream.totalLikes || 0)}
                          </span>
                        </button>

                        {/* C. White Speech-Bubble Icon (3 dark dots) + Comment Count */}
                        <button
                          type="button"
                          onClick={() => viewerCommentInputRef.current?.focus()}
                          aria-label="Open Comment Input"
                          className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                        >
                          <RefCommentDotsSvg className="w-7 h-7 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]" />
                          <span className="text-[11px] font-bold text-white font-mono-num [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]">
                            {formatCompactCount(isConnectedToThis ? broadcastComments.length : 0)}
                          </span>
                        </button>

                        {/* D. White Curved Share Arrow + Share */}
                        <button
                          type="button"
                          onClick={() => void handleShareBroadcast(stream)}
                          aria-label="Share Broadcast"
                          className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                        >
                          <RefShareArrowSvg className="w-7 h-7 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]" />
                          <span className="text-[11px] font-bold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]">
                            Share
                          </span>
                        </button>

                        {/* E. Prominent Pink Gift Box + Gift */}
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenGiftDrawerFor({
                              uid: stream.artistId,
                              name: stream.artistName,
                            })
                          }
                          aria-label="Send Virtual Gift"
                          className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                        >
                          <RefGiftBoxSvg className="w-7 h-7 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]" />
                          <span className="text-[11px] font-bold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.85)]">
                            Gift
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Inline Emoji Picker */}
                    {isActiveSlide && showEmojiPicker && (
                      <div
                        data-live-interactive="true"
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/75 backdrop-blur-md overflow-x-auto no-scrollbar"
                      >
                        {QUICK_EMOJI_LIST.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              if (!firebaseUser) {
                                setShowAuthModal(true);
                                return;
                              }
                              setCommentInput((prev) => `${prev}${emoji}`);
                              setShowEmojiPicker(false);
                              viewerCommentInputRef.current?.focus();
                            }}
                            className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-lg shrink-0 cursor-pointer"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Bottom Row: Wide Add comment... capsule + Smiley | Gift | Recharge */}
                    {amIBlockedInBroadcast && isActiveSlide ? (
                      <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-[11px] font-bold text-rose-200 text-center">
                        You have been blocked from this live broadcast by moderation.
                      </div>
                    ) : amIMutedInBroadcast && isActiveSlide ? (
                      <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-[11px] font-bold text-amber-200 text-center">
                        Your chat messages are muted by the broadcaster.
                      </div>
                    ) : (
                      <form
                        onSubmit={handleSendCommentSubmit}
                        data-live-interactive="true"
                        className="flex items-center gap-1 min-w-0 shrink-0"
                      >
                        <div className="flex-1 min-w-0 h-10 sm:h-11 rounded-full bg-[#2B2B30]/62 backdrop-blur-xs flex items-center pl-4 pr-2.5 gap-1.5">
                          <input
                            ref={isActiveSlide ? viewerCommentInputRef : undefined}
                            type="text"
                            value={isActiveSlide ? commentInput : ''}
                            onChange={(e) => setCommentInput(e.target.value)}
                            onFocus={() => setCommentComposerFocused(true)}
                            onBlur={() => setCommentComposerFocused(false)}
                            placeholder="Add comment..."
                            className="flex-1 min-w-0 bg-transparent text-[13px] sm:text-[14px] text-white placeholder:text-[#D4D4D8] focus:outline-none"
                          />
                          {isActiveSlide && commentInput.trim().length > 0 ? (
                            <button
                              type="submit"
                              disabled={sendingComment}
                              aria-label="Send Live Comment"
                              className="w-7 h-7 rounded-full bg-[#FE2C55] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              {sendingComment ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setShowEmojiPicker((v) => !v)}
                              aria-label="Open Emoji Picker"
                              className="w-7 h-7 rounded-full text-white/85 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <RefSmileySvg className="w-5 h-5" />
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (!firebaseUser) {
                              setShowAuthModal(true);
                              return;
                            }
                            handleOpenGiftDrawerFor({
                              uid: stream.artistId,
                              name: stream.artistName,
                            });
                          }}
                          className="flex flex-col items-center justify-center gap-0.5 shrink-0 cursor-pointer min-w-[36px]"
                        >
                          <RefGiftBoxSvg className="w-6 h-6" />
                          <span className="text-[10px] font-semibold text-white leading-none">Gift</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (!firebaseUser) {
                              setShowAuthModal(true);
                              return;
                            }
                            openWalletToDeposit();
                          }}
                          className="flex flex-col items-center justify-center gap-0.5 shrink-0 cursor-pointer min-w-[44px]"
                        >
                          <RefRechargeCoinSvg className="w-6 h-6" />
                          <span className="text-[10px] font-semibold text-white leading-none">Recharge</span>
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* SHARED INTERACTIVE DRAWERS & OVERLAYS INSIDE VERTICAL FEED        */}
      {/* ================================================================= */}
      {renderSharedStageDrawers()}

      {/* Broadcaster Profile Sheet */}
      {profileSheetBroadcast && (
        <div
          onClick={() => setProfileSheetBroadcast(null)}
          className="fixed inset-0 z-[84] bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="kfx-live-panel-enter w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#181818] border border-[#282828] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ResilientImage
                  src={profileSheetBroadcast.artistAvatarUrl}
                  kind="avatar"
                  alt={profileSheetBroadcast.artistName}
                  className="w-14 h-14 rounded-full object-cover border-2 border-[#1DB954] shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-base font-extrabold text-white flex items-center gap-1.5 truncate">
                    <span className="truncate">{profileSheetBroadcast.artistName}</span>
                    <CheckCircle2 className="w-4 h-4 text-[#1DB954] shrink-0" />
                  </div>
                  <div className="text-xs text-[#B3B3B3]">
                    {profileSheetBroadcast.category || 'Kamweflex Creator'} ·{' '}
                    {inspectedBroadcasterInfo?.artistTracksCount || 0} releases
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileSheetBroadcast(null)}
                className="min-h-[40px] min-w-[40px] rounded-full bg-[#242424] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {inspectedBroadcasterInfo?.matchedUser?.bio && (
              <p className="text-xs text-zinc-300 leading-relaxed bg-[#242424] p-3 rounded-2xl border border-[#282828]">
                {inspectedBroadcasterInfo.matchedUser.bio}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              {currentProfile?.uid !== profileSheetBroadcast.artistId && (
                <button
                  type="button"
                  onClick={() => {
                    if (!firebaseUser) {
                      setShowAuthModal(true);
                      return;
                    }
                    void toggleFollowUser({
                      uid: profileSheetBroadcast.artistId,
                      displayName: profileSheetBroadcast.artistName,
                      avatarUrl: profileSheetBroadcast.artistAvatarUrl,
                    });
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    followingIds.has(profileSheetBroadcast.artistId)
                      ? 'bg-[#242424] text-white border border-[#282828]'
                      : 'kfx-neon-btn bg-gradient-to-r from-[#1DB954] to-[#1ED760] text-[#050505]'
                  }`}
                >
                  {followingIds.has(profileSheetBroadcast.artistId) ? (
                    <>
                      <UserCheck className="w-4 h-4" />
                      <span>Following</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Follow Artist</span>
                    </>
                  )}
                </button>
              )}

              {currentProfile?.uid !== profileSheetBroadcast.artistId && (
                <button                  type="button"
                  onClick={() => {
                    const b = profileSheetBroadcast;
                    setProfileSheetBroadcast(null);
                    openPrivateChatPage({
                      userId: b.artistId,
                      userName: b.artistName,
                      avatarUrl: b.artistAvatarUrl,
                      roomId: 'global',
                    });
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 text-[#06B6D4]" />
                  <span>Message Privately</span>
                </button>
              )}

              {inspectedBroadcasterInfo?.matchedUser && (
                <button
                  type="button"
                  onClick={() => {
                    const usr = inspectedBroadcasterInfo.matchedUser;
                    setProfileSheetBroadcast(null);
                    if (usr) setPublicArtistModalProfile(usr);
                  }}
                  className="col-span-2 min-h-[44px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-extrabold text-amber-300 cursor-pointer"
                >
                  View Full Creator Profile &amp; Catalog
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const target = profileSheetBroadcast;
                  setProfileSheetBroadcast(null);
                  setMoreActionsBroadcast(target);
                }}
                className="col-span-2 min-h-[40px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-rose-500/30 text-xs font-bold text-rose-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report or Block Broadcaster</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* More Actions Sheet (Report Broadcast / Block Creator) */}
      {moreActionsBroadcast && (
        <div
          onClick={() => setMoreActionsBroadcast(null)}
          className="fixed inset-0 z-[86] bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-zinc-950 border border-zinc-800 p-5 space-y-2.5"
          >
            <div className="flex items-center justify-between pb-1">
              <span className="text-xs font-extrabold text-zinc-400 uppercase tracking-wider">
                Stream Options · {moreActionsBroadcast.artistName}
              </span>
              <button
                type="button"
                onClick={() => setMoreActionsBroadcast(null)}
                className="p-1.5 rounded-full bg-zinc-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setReportTarget({ broadcastId: moreActionsBroadcast.id });
                setMoreActionsBroadcast(null);
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-rose-300 text-xs font-extrabold flex items-center gap-2 cursor-pointer"
            >
              <Flag className="w-4 h-4" />
              <span>Report Live Broadcast</span>
            </button>
            {currentProfile?.uid !== moreActionsBroadcast.artistId && (
              <button
                type="button"
                onClick={() => void handleBlockCreator(moreActionsBroadcast)}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/35 text-rose-300 text-xs font-extrabold flex items-center gap-2 cursor-pointer"
              >
                <Ban className="w-4 h-4" />
                <span>Block {moreActionsBroadcast.artistName} from Feed</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Selected Comment Action Sheet */}
      {selectedComment && stageStream && (
        <div
          onClick={() => setSelectedComment(null)}
          className="fixed inset-0 z-[87] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-zinc-950 border border-white/15 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-amber-300">
                Comment by {selectedComment.senderName}
              </span>
              <button
                type="button"
                onClick={() => setSelectedComment(null)}
                className="p-1.5 rounded-full bg-zinc-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-200 bg-zinc-900 p-3 rounded-xl border border-zinc-800">
              {selectedComment.body}
            </p>
            <div className="space-y-2">
              {isHostOrAdminOnStage && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const isAlreadyPinned = stageStream.pinnedCommentId === selectedComment.id;
                      void pinBroadcastComment(isAlreadyPinned ? null : selectedComment);
                      setSelectedComment(null);
                    }}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Pin className="w-4 h-4" />
                    <span>
                      {stageStream.pinnedCommentId === selectedComment.id
                        ? 'Unpin Comment'
                        : 'Pin Comment to Broadcast'}
                    </span>
                  </button>
                  {selectedComment.senderId !== currentProfile?.uid &&
                    selectedComment.senderId !== stageStream.artistId && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const muted = stageStream.mutedUserIds?.includes(selectedComment.senderId);
                            void moderateBroadcastViewer(
                              muted ? 'unmute' : 'mute',
                              selectedComment.senderId,
                              selectedComment.senderName
                            );
                            setSelectedComment(null);
                          }}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-zinc-800 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <MicOff className="w-4 h-4 text-amber-400" />
                          <span>
                            {stageStream.mutedUserIds?.includes(selectedComment.senderId)
                              ? 'Unmute User'
                              : 'Mute User'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const blocked = stageStream.blockedUserIds?.includes(selectedComment.senderId);
                            void moderateBroadcastViewer(
                              blocked ? 'unblock' : 'block',
                              selectedComment.senderId,
                              selectedComment.senderName
                            );
                            setSelectedComment(null);
                          }}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Ban className="w-4 h-4" />
                          <span>
                            {stageStream.blockedUserIds?.includes(selectedComment.senderId)
                              ? 'Unblock User'
                              : 'Block User'}
                          </span>
                        </button>
                      </div>
                    )}
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setReportTarget({
                    broadcastId: stageStream.id,
                    commentId: selectedComment.id,
                    commentText: selectedComment.body,
                  });
                  setSelectedComment(null);
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-rose-300 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Flag className="w-4 h-4" />
                <span>Report Comment</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Broadcast / Comment Sheet */}
      {reportTarget && (
        <div
          onClick={() => setReportTarget(null)}
          className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleSubmitReport}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-zinc-950 border border-rose-500/40 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-400 text-sm font-extrabold">
                <ShieldAlert className="w-4 h-4" />
                <span>
                  {reportTarget.commentId ? 'Report Live Comment' : 'Report Live Broadcast'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="p-1.5 rounded-full bg-zinc-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              {REPORT_REASONS.map((reason) => (
                <label
                  key={reason}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer ${
                    reportReason === reason
                      ? 'bg-rose-500/15 border-rose-500/50 text-white font-bold'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="kfx_report_reason"
                    checked={reportReason === reason}
                    onChange={() => setReportReason(reason)}
                    className="accent-rose-500"
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            <textarea
              rows={2}
              maxLength={400}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Additional details for Kamweflex moderators (optional)..."
              className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white resize-none"
            />

            <button
              type="submit"
              disabled={submittingReport}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {submittingReport ? 'Submitting Report...' : 'Submit Safety Report'}
            </button>
          </form>
        </div>
      )}

      {/* Recent Live Activity Recap Modal */}
      {recentRecapTarget && (
        <div
          onClick={() => {
            setRecentRecapTarget(null);
            setRecentRecapData(null);
          }}
          className="fixed inset-0 z-[94] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="kfx-live-panel-enter w-full max-w-2xl max-h-[88dvh] rounded-3xl bg-[#181818] border border-[#282828] shadow-2xl flex flex-col overflow-hidden text-white"
          >
            {(() => {
              const recapBroadcast = recentRecapData?.broadcast || recentRecapTarget;
              const durationVal =
                recapBroadcast.durationSec ||
                (recapBroadcast.endedAtMs && recapBroadcast.startedAtMs
                  ? Math.max(
                      1,
                      Math.floor((recapBroadcast.endedAtMs - recapBroadcast.startedAtMs) / 1000)
                    )
                  : 0);
              const comments = recentRecapData?.comments || [];
              const viewers = recentRecapData?.viewers || [];
              const guests = recentRecapData?.guests || [];
              const challenges = recentRecapData?.challenges || [];
              const songRequests = recentRecapData?.songRequests || [];

              return (
                <>
                  <div className="p-4 sm:p-5 border-b border-[#282828] flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ResilientImage
                        src={recapBroadcast.artistAvatarUrl}
                        kind="avatar"
                        alt={recapBroadcast.artistName}
                        className="w-12 h-12 rounded-full object-cover border-2 border-[#1DB954] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1DB954]">
                          {recapBroadcast.category || 'Music Showcase'} ·{' '}
                          {formatEndedTimestamp(recapBroadcast.endedAtMs || recapBroadcast.startedAtMs)}
                        </div>
                        <h3 className="font-display text-base sm:text-lg font-extrabold truncate">
                          {recapBroadcast.title}
                        </h3>
                        <div className="text-xs text-zinc-400 truncate">
                          Hosted by {recapBroadcast.artistName}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRecentRecapTarget(null);
                        setRecentRecapData(null);
                      }}
                      aria-label="Close Recent Live Activity"
                      className="min-h-[40px] min-w-[40px] rounded-full bg-[#242424] hover:bg-zinc-800 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                      <div className="p-3 rounded-2xl bg-[#222] border border-[#2d2d2d]">
                        <div className="text-[10px] uppercase font-bold text-zinc-400">Duration</div>
                        <div className="text-base font-mono-num font-extrabold mt-0.5">
                          {formatDurationClock(durationVal)}
                        </div>
                      </div>
                      <div className="p-3 rounded-2xl bg-[#222] border border-[#2d2d2d]">
                        <div className="text-[10px] uppercase font-bold text-zinc-400">Peak Viewers</div>
                        <div className="text-base font-mono-num font-extrabold text-cyan-300 mt-0.5">
                          {Math.max(
                            recapBroadcast.peakViewerCount || 0,
                            recapBroadcast.viewerCount || 0,
                            viewers.length
                          ).toLocaleString()}
                        </div>
                      </div>
                      <div className="p-3 rounded-2xl bg-[#222] border border-[#2d2d2d]">
                        <div className="text-[10px] uppercase font-bold text-zinc-400">Hearts</div>
                        <div className="text-base font-mono-num font-extrabold text-rose-400 mt-0.5">
                          {(recapBroadcast.totalLikes || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="p-3 rounded-2xl bg-[#222] border border-[#2d2d2d]">
                        <div className="text-[10px] uppercase font-bold text-zinc-400">KM Coins Gifted</div>
                        <div className="text-base font-mono-num font-extrabold text-[#FFD000] mt-0.5">
                          {(recapBroadcast.totalGiftsCoins || 0).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 font-bold">
                        💬 {Math.max(recapBroadcast.commentsCount || 0, comments.length).toLocaleString()} Comments
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 font-bold">
                        🎁 {(recapBroadcast.giftsCount || 0).toLocaleString()} Gifts
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 font-bold">
                        🏆 {Math.max(recapBroadcast.challengesCount || 0, challenges.length)} Challenges
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 font-bold">
                        🎤 {Math.max(recapBroadcast.guestsCount || 0, guests.length)} Stage Guests
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 font-bold">
                        🎵 {Math.max(recapBroadcast.songRequestsCount || 0, songRequests.length)} Song Requests
                      </span>
                    </div>

                    {recapBroadcast.nowPlayingTrackTitle && (
                      <div className="p-3 rounded-2xl bg-[#222] border border-[#1DB954]/30 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#1DB954]/15 text-[#1DB954] flex items-center justify-center shrink-0">
                          <Music2 className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase font-bold text-[#1DB954]">
                            Stage Backing Track
                          </div>
                          <div className="text-xs font-extrabold truncate">
                            {recapBroadcast.nowPlayingTrackTitle}
                            {recapBroadcast.nowPlayingArtistName
                              ? ` · ${recapBroadcast.nowPlayingArtistName}`
                              : ''}
                          </div>
                        </div>
                      </div>
                    )}

                    {recentRecapLoading && (
                      <div className="py-6 flex items-center justify-center gap-2 text-xs text-zinc-400">
                        <Loader2 className="w-4 h-4 animate-spin text-[#1DB954]" />
                        <span>Loading full saved room activity...</span>
                      </div>
                    )}

                    {!recentRecapLoading && challenges.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-[#FFD000] flex items-center gap-1.5">
                          <Trophy className="w-4 h-4" />
                          <span>Music Challenges &amp; Winners</span>
                        </div>
                        <div className="space-y-2">
                          {challenges.map((ch) => (
                            <div
                              key={ch.id}
                              className="p-3 rounded-2xl bg-[#222] border border-[#333] space-y-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="font-extrabold text-white">{ch.title}</div>
                                  <div className="text-[11px] text-zinc-400">
                                    {ch.category} · Prize: {ch.giftEmoji} {ch.giftName} (
                                    {ch.prizeCoins.toLocaleString()} KM Coins)
                                  </div>
                                </div>
                                {ch.winnerName && (
                                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFD000]/20 border border-[#FFD000]/50 text-[#FFD000] text-[10px] font-extrabold shrink-0">
                                    Winner: {ch.winnerName}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {ch.contestantUids.map((uid, idx) => (
                                  <span
                                    key={uid}
                                    className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold ${
                                      ch.winnerUid === uid
                                        ? 'bg-[#1DB954]/20 border-[#1DB954]/60 text-[#1DB954]'
                                        : 'bg-black/40 border-white/10 text-zinc-300'
                                    }`}
                                  >
                                    {ch.contestantNames[idx] || 'Contestant'} ·{' '}
                                    {(ch.contestantVotes[uid] || 0).toLocaleString()} votes
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {!recentRecapLoading && guests.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-300">
                          On-Stage Co-Hosts &amp; Guests ({guests.length})
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {guests.map((g) => (
                            <div
                              key={g.uid}
                              className="px-3 py-1.5 rounded-2xl bg-[#222] border border-[#333] text-xs flex items-center gap-2"
                            >
                              <ResilientImage
                                src={g.avatarUrl}
                                kind="avatar"
                                alt={g.displayName}
                                className="w-6 h-6 rounded-full object-cover"
                              />
                              <span className="font-bold">{g.displayName}</span>
                              {Boolean(g.cheersCount) && (
                                <span className="text-[10px] text-[#FFD000] font-mono-num">
                                  👏 {g.cheersCount}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {!recentRecapLoading && songRequests.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                          Song Requests ({songRequests.length})
                        </div>
                        <div className="space-y-1.5">
                          {songRequests.map((reqItem) => (
                            <div
                              key={reqItem.id}
                              className="px-3 py-2 rounded-xl bg-[#222] border border-[#333] text-xs flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-extrabold truncate">{reqItem.songTitle}</div>
                                <div className="text-[11px] text-zinc-400 truncate">
                                  Requested by {reqItem.requesterName}
                                  {reqItem.note ? ` · ${reqItem.note}` : ''}
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-bold uppercase text-zinc-300 shrink-0">
                                {reqItem.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {!recentRecapLoading && viewers.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                          Viewers Joined ({viewers.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {viewers.slice(0, 24).map((v) => (
                            <span
                              key={v.uid}
                              className="px-2.5 py-1 rounded-full bg-[#222] border border-[#333] text-[11px] text-zinc-200 font-semibold"
                            >
                              {v.displayName}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {!recentRecapLoading && (
                      <div className="space-y-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                          Saved Chat &amp; Gift Activity ({comments.length})
                        </div>
                        {comments.length === 0 ? (
                          <div className="p-4 rounded-2xl bg-[#222] border border-[#333] text-center text-xs text-zinc-400">
                            No chat or gift messages were recorded during this live session.
                          </div>
                        ) : (
                          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                            {comments.map((cmt) =>
                              cmt.kind === 'gift' ? (
                                <div
                                  key={cmt.id}
                                  className="px-3 py-2 rounded-2xl bg-gradient-to-r from-[#FFD000]/20 to-[#FFA42B]/15 border border-[#FFD000]/40 text-xs flex items-center gap-2"
                                >
                                  <KamweflexGiftSvg
                                    visualKey={resolveGiftVisualKey(cmt.giftSvgKey || cmt.giftName)}
                                    className="w-5 h-5 shrink-0"
                                  />
                                  <span className="font-extrabold text-[#FFD000]">{cmt.body}</span>
                                </div>
                              ) : (
                                <div
                                  key={cmt.id}
                                  className="px-3 py-2 rounded-xl bg-[#222] border border-[#303030] text-xs flex items-start gap-2"
                                >
                                  <ResilientImage
                                    src={cmt.senderAvatarUrl}
                                    kind="avatar"
                                    alt={cmt.senderName}
                                    className="w-6 h-6 rounded-full object-cover shrink-0 mt-0.5"
                                  />
                                  <div className="min-w-0 flex-1">
                                    <span className="font-extrabold text-[#1DB954] mr-1.5">
                                      {cmt.senderName}
                                    </span>
                                    <span className="text-zinc-100 break-words">{cmt.body}</span>
                                  </div>
                                </div>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Post-Broadcast Earnings & Analytics Summary Modal */}
      {lastBroadcastSummary && (
        <div
          onClick={clearLastBroadcastSummary}
          className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-6 shadow-2xl space-y-4 text-zinc-900 dark:text-white"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#1DB954] flex items-center justify-center shrink-0">
                  <Radio className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
                    Live Broadcast Completed
                  </div>
                  <h3 className="font-display text-lg font-extrabold leading-tight">
                    {lastBroadcastSummary.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={clearLastBroadcastSummary}
                aria-label="Close Broadcast Summary"
                className="p-1.5 rounded-xl bg-zinc-100 dark:bg-[#242424] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828]">
                <div className="text-[10px] uppercase font-bold text-zinc-500">Duration</div>
                <div className="text-base font-mono-num font-extrabold mt-0.5">
                  {formatDurationClock(lastBroadcastSummary.durationSec)}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828]">
                <div className="text-[10px] uppercase font-bold text-zinc-500">Peak Viewers</div>
                <div className="text-base font-mono-num font-extrabold text-[#15803D] dark:text-[#1DB954] mt-0.5">
                  {lastBroadcastSummary.peakViewers.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 font-semibold">Total Gifts Received</span>
                <span className="font-mono-num font-extrabold">
                  {lastBroadcastSummary.totalGiftsCount.toLocaleString()} gifts
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 font-semibold">Gross Gift Coins</span>
                <span className="font-mono-num font-bold">
                  🪙 {lastBroadcastSummary.grossGiftsCoins.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 font-semibold">
                  Platform Service Fee
                </span>
                <span className="font-mono-num text-rose-500 font-bold">
                  -🪙 {lastBroadcastSummary.platformCommissionCoins.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-[#282828]">
                <span className="font-extrabold text-emerald-500 flex items-center gap-1">
                  <Coins className="w-4 h-4" />
                  <span>Net Creator Earnings</span>
                </span>
                <span className="font-mono-num font-extrabold text-sm text-emerald-500">
                  +🪙 {lastBroadcastSummary.creatorEarnedCoins.toLocaleString()} (
                  {formatNairaFromCoins(
                    lastBroadcastSummary.creatorEarnedCoins,
                    coinEconomy.nairaPerCoin
                  )}
                  )
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  clearLastBroadcastSummary();
                  setActivePage(ActivePageView.HOME);
                }}
                className="min-h-[44px] py-2.5 rounded-xl bg-zinc-200 dark:bg-[#242424] text-xs font-extrabold cursor-pointer"
              >
                Home
              </button>
              <button
                type="button"
                onClick={clearLastBroadcastSummary}
                className="kfx-neon-btn min-h-[44px] py-2.5 rounded-xl bg-gradient-to-r from-[#1DB954] to-[#1ED760] hover:brightness-105 text-[#050505] text-xs font-extrabold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
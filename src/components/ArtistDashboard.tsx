import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  BarChart2,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Flame,
  Globe,
  Headphones,
  HelpCircle,
  History,
  KeyRound,
  Link2,
  Lock,
  MessageSquare,
  Music,
  Play,
  Radio,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  User,
  Video,
  X,
} from 'lucide-react';
import {
  BRAND_LOGO_URL,
  UploadProgressDetail,
  uploadFileToStorageBucket,
} from '../firebase';
import { UploadProgressPanel } from './UploadProgressPanel';
import { SharedUploadPanel } from './SharedUploadPanel';
import { ResilientImage } from './ResilientImage';
import { ArtistExternalRoyaltiesPanel } from './ArtistExternalRoyaltiesPanel';
import { filterActiveLiveBroadcasts } from '../utils/liveBroadcastFilter';
import { MUSIC_STYLES_LIST } from '../constants/seedData';
import { usePlatform } from '../context/PlatformContext';
import { resolveApiUrl } from '../utils/apiUrl';
import {
  AndroidApkServerInfo,
  downloadAndroidApkFile,
  fetchAndroidApkInfo,
  formatApkSizeMb,
  isExplicitExternalApkUrl,
  isLocalApkPath,
  isRunningInsideIframe,
  resolveDashboardApkUrl,
} from '../utils/apkDownload';
import {
  ActivePageView,
  AdminSectionTab,
  ArtistSectionTab,
  DistributionContract,
  DistributionDeliveryRecord,
  DistributionPlatformId,
  DistributionPlatformStatus,
  formatNairaFromCoins,
} from '../types';
import { COUNTRIES_LIST } from './AuthAndProfileModals';

const ARTIST_ADMIN_SCOPE_LABELS: Record<AdminSectionTab, string> = {
  [AdminSectionTab.ANALYTICS]: 'Analytics',
  [AdminSectionTab.COIN_ECONOMY]: 'KM Coin & Economy',
  [AdminSectionTab.APPROVAL_MODERATION]: 'Approval & Moderation',
  [AdminSectionTab.LYRICS_REVIEW]: 'Lyrics Review',
  [AdminSectionTab.REPAIR_MEDIA]: 'Repair Media',
  [AdminSectionTab.MUSIC_MODERATION_SUSPENSION]: 'Music Moderation & Suspension',
  [AdminSectionTab.SEARCH_DELETE_FILE]: 'Search & Delete File',
  [AdminSectionTab.MASTER_CONTROLS]: 'Master Controls',
  [AdminSectionTab.TOAST_POPUP_CONTROL]: 'Toast Pop-up Notification Control',
  [AdminSectionTab.THEME_BRANDING]: 'Theme & Branding',
  [AdminSectionTab.TOP_ANNOUNCEMENT_BANNER]: 'Top Announcement Banner',
  [AdminSectionTab.COVER_ART_STUDIO]: 'Cover Art Studio',
  [AdminSectionTab.ARTISTS_VERIFICATIONS]: 'Artists & Verifications',
  [AdminSectionTab.APPROVED_ARTISTS]: 'Approved Artists List',
  [AdminSectionTab.ALL_USERS]: 'All User Accounts',
  [AdminSectionTab.ONLINE_USERS]: 'Online Users Live',
  [AdminSectionTab.TEAM_ADMINS]: 'Team & Admins',
  [AdminSectionTab.AUDIT_LOGS]: 'Audit Logs',
  [AdminSectionTab.DOCUMENTATION_MANAGER]: 'Docs & AI Index',
  [AdminSectionTab.PERFORMANCE_OPTIMIZATION]: 'Performance Center',
  [AdminSectionTab.DISTRIBUTION_ROYALTIES]: 'Distribution & Royalties',
};
import { KfxWallet } from './KfxWallet';
import { KaraokeLyricsStudio } from './KaraokeLyricsStudio';

function readCanvasVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => { const d = Number(video.duration); URL.revokeObjectURL(url); resolve(Number.isFinite(d) && d > 0 ? d : null); };
    video.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    video.src = url;
  });
}

function isSafeHttpUrl(url?: string): boolean {
  const s = String(url || '').trim();
  if (!s) return false;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const DEFAULT_DSP_PREVIEW_NAMES: Array<{ id: DistributionPlatformId; name: string }> = [
  { id: 'spotify', name: 'Spotify' },
  { id: 'apple_music', name: 'Apple Music' },
  { id: 'youtube_music', name: 'YouTube Music' },
  { id: 'soundcloud', name: 'SoundCloud' },
  { id: 'audiomack', name: 'Audiomack' },
  { id: 'boomplay', name: 'Boomplay' },
  { id: 'deezer', name: 'Deezer' },
  { id: 'tidal', name: 'Tidal' },
  { id: 'amazon_music', name: 'Amazon Music' },
  { id: 'tiktok', name: 'TikTok' },
  { id: 'instagram_meta', name: 'Instagram / Meta Audio' },
  { id: 'shazam', name: 'Shazam' },
  { id: 'pandora', name: 'Pandora' },
  { id: 'anghami', name: 'Anghami' },
  { id: 'jiosaavn', name: 'JioSaavn' },
  { id: 'netease', name: 'NetEase Cloud Music' },
];

const ARTIST_TABS: Array<{ id: ArtistSectionTab; label: string; icon: React.ReactNode }> = [
  { id: ArtistSectionTab.ANALYTICS, label: 'Analytics & Performance', icon: <BarChart2 className="w-4 h-4" /> },
  { id: ArtistSectionTab.MY_SONGS, label: 'My Releases', icon: <Music className="w-4 h-4" /> },
  { id: ArtistSectionTab.KARAOKE_LYRICS_STUDIO, label: 'Karaoke Lyrics Studio', icon: <Music className="w-4 h-4" /> },
  { id: ArtistSectionTab.UPLOAD_TRACK, label: 'Upload Music / Video', icon: <Upload className="w-4 h-4" /> },
  { id: ArtistSectionTab.WALLET_PAYSTACK, label: 'Wallet & Paystack', icon: <CreditCard className="w-4 h-4" /> },
  { id: ArtistSectionTab.ROYALTIES_EARNINGS, label: 'External Royalties (80/20)', icon: <FileSpreadsheet className="w-4 h-4" /> },
  { id: ArtistSectionTab.DISTRIBUTION, label: 'Global Distribution (16+)', icon: <Globe className="w-4 h-4" /> },
  { id: ArtistSectionTab.MESSAGES_NOTICES, label: 'Message Admin & Notices', icon: <MessageSquare className="w-4 h-4" /> },
  { id: ArtistSectionTab.EDIT_PROFILE, label: 'Edit Artist & Avatar', icon: <User className="w-4 h-4" /> },
];

export const ArtistDashboard: React.FC = () => {
  const {
    currentProfile,
    privateInfo,
    firebaseUser,
    authReady,
    isAdmin,
    isSuperAdmin,
    adminScopes,
    openAdminDashboard,
    setShowAiAgentModal,
    inspectedArtistId,
    artistTab,
    setArtistTab,
    setActivePage,
    users,
    tracks,
    transactions,
    messages,
    masterControls,
    coinEconomy,
    presence,
    playTrack,
    playVideo,
    deleteTrackPermanently,
    repairTrackMedia,
    repairTrackStyle,
    mediaRepairRequests,
    submitMediaRepairRequest,
    updateMyProfile,
    submitArtistActivationRequest,
    requestPasswordReset,
    changeAccountPassword,
    sendDirectMessage,
    markMessageRead,
    markAllMyMessagesRead,
    pushToast,
    dataSyncError,
    retryFirestoreSync,
    openKaraokeStudio,
    openHelpDoc,
    openLiveBroadcastPage,
    isBroadcastingLive,
    liveBroadcasts,
    distributionReleases,
    distributeTrackGlobally,
    syncDistributionLinks,
    updateManualDistributionLink,
    fetchDistributionAgreement,
    acceptDistributionAgreement,
    requestDistributionTakedown,
    getAuthHeadersForApi,
  } = usePlatform();

  const tabSectionRef = useRef<HTMLElement | null>(null);
  const tabScrollRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const sectionContentRef = useRef<HTMLDivElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Smooth bi-directional auto-scroll state for Artist Dashboard category navigation
  const autoScrollDirRef = useRef<1 | -1>(1);
  const autoScrollPosRef = useRef<number | null>(null);
  const autoScrollHoverRef = useRef<boolean>(false);
  const autoScrollPointerActiveRef = useRef<boolean>(false);
  const autoScrollFocusRef = useRef<boolean>(false);
  const autoScrollPauseUntilRef = useRef<number>(0);
  const tabBarInViewRef = useRef<boolean>(true);

  const pauseTabAutoScrollTemporarily = useCallback((durationMs = 2400) => {
    autoScrollPauseUntilRef.current = Math.max(
      autoScrollPauseUntilRef.current,
      Date.now() + durationMs
    );
    autoScrollPosRef.current = null;
  }, []);

  const hasMountedDashboard = Boolean(firebaseUser && (isAdmin && inspectedArtistId ? users.find((u) => u.uid === inspectedArtistId) || currentProfile : currentProfile));

  useEffect(() => {
    if (!hasMountedDashboard || typeof window === 'undefined') return;

    const motionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let prefersReduced = Boolean(motionQuery?.matches);
    const handleMotionChange = (ev: MediaQueryListEvent) => {
      prefersReduced = ev.matches;
    };
    if (motionQuery) {
      if (typeof motionQuery.addEventListener === 'function') {
        motionQuery.addEventListener('change', handleMotionChange);
      }
    }

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && tabSectionRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            tabBarInViewRef.current = entry.isIntersecting;
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(tabSectionRef.current);
    }

    let rafId = 0;
    let lastTs = 0;
    const SCROLL_SPEED_PX_PER_SEC = 28;
    const EDGE_TURNAROUND_PAUSE_MS = 450;

    const tick = (now: number) => {
      const dtSec = lastTs > 0 ? Math.min(0.05, Math.max(0, (now - lastTs) / 1000)) : 0;
      lastTs = now;

      const el = tabScrollRef.current;
      const isDocVisible =
        typeof document === 'undefined' || document.visibilityState === 'visible';
      const isPaused =
        prefersReduced ||
        !isDocVisible ||
        !tabBarInViewRef.current ||
        autoScrollHoverRef.current ||
        autoScrollPointerActiveRef.current ||
        autoScrollFocusRef.current ||
        Date.now() < autoScrollPauseUntilRef.current;

      if (el) {
        const maxScroll = el.scrollWidth - el.clientWidth;
        if (!isPaused && maxScroll > 4 && dtSec > 0) {
          if (
            autoScrollPosRef.current === null ||
            Math.abs(autoScrollPosRef.current - el.scrollLeft) > 3
          ) {
            autoScrollPosRef.current = el.scrollLeft;
          }

          const nextPos =
            autoScrollPosRef.current + autoScrollDirRef.current * SCROLL_SPEED_PX_PER_SEC * dtSec;

          if (autoScrollDirRef.current === 1 && nextPos >= maxScroll - 0.5) {
            autoScrollPosRef.current = maxScroll;
            el.scrollLeft = maxScroll;
            autoScrollDirRef.current = -1;
            autoScrollPauseUntilRef.current = Date.now() + EDGE_TURNAROUND_PAUSE_MS;
          } else if (autoScrollDirRef.current === -1 && nextPos <= 0.5) {
            autoScrollPosRef.current = 0;
            el.scrollLeft = 0;
            autoScrollDirRef.current = 1;
            autoScrollPauseUntilRef.current = Date.now() + EDGE_TURNAROUND_PAUSE_MS;
          } else {
            autoScrollPosRef.current = nextPos;
            el.scrollLeft = nextPos;
          }
        } else {
          autoScrollPosRef.current = el.scrollLeft;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      if (motionQuery && typeof motionQuery.removeEventListener === 'function') {
        motionQuery.removeEventListener('change', handleMotionChange);
      }
    };
  }, [hasMountedDashboard]);

  const [walletAction, setWalletAction] = useState<'deposit' | 'withdraw'>('deposit');
  const [walletActionTrigger, setWalletActionTrigger] = useState(0);
  const [sectionPulse, setSectionPulse] = useState(false);
  const [apkInfo, setApkInfo] = useState<AndroidApkServerInfo | null>(null);
  const [apkLinkCopied, setApkLinkCopied] = useState(false);
  const [downloadingApk, setDownloadingApk] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [inspectedArtistId]);

  useEffect(() => {
    let active = true;
    fetchAndroidApkInfo()
      .then((data) => {
        if (active && data) {
          setApkInfo(data);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const openArtistSection = useCallback(
    (targetTab: ArtistSectionTab, walletMode?: 'deposit' | 'withdraw') => {
      pauseTabAutoScrollTemporarily(3200);
      setArtistTab(targetTab);
      if (walletMode) {
        setWalletAction(walletMode);
        setWalletActionTrigger((n) => n + 1);
      }
      setSectionPulse(true);
      window.setTimeout(() => setSectionPulse(false), 900);

      // 1. Center the active tab button horizontally inside the scrollable track
      const btn = tabButtonRefs.current[targetTab];
      if (btn && tabScrollRef.current) {
        const rail = tabScrollRef.current;
        const btnRect = btn.getBoundingClientRect();
        const railRect = rail.getBoundingClientRect();
        const scrollLeftTarget =
          rail.scrollLeft + (btnRect.left - railRect.left) - railRect.width / 2 + btnRect.width / 2;
        rail.scrollTo({ left: scrollLeftTarget, behavior: 'smooth' });
      }

      // 2. Jump down smoothly to the section content (when jumping directly to Deposit/Withdraw, KfxWallet scrolls straight to that form)
      if (!walletMode) {
        window.setTimeout(() => {
          if (sectionContentRef.current) {
            const yOffset = -90;
            const y =
              sectionContentRef.current.getBoundingClientRect().top + window.pageYOffset + yOffset;
            window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
          }
        }, 50);
      }
    },
    [setArtistTab, pauseTabAutoScrollTemporarily]
  );

  // Strict Security Guard: Only the owner (or Admin inspecting an approved artist) can view this dashboard
  const effectiveArtist = useMemo(() => {
    if (isAdmin && inspectedArtistId) {
      return users.find((u) => u.uid === inspectedArtistId) || currentProfile;
    }
    return currentProfile;
  }, [isAdmin, inspectedArtistId, users, currentProfile]);

  const isInspectingOtherArtist = Boolean(
    isAdmin && effectiveArtist && currentProfile && effectiveArtist.uid !== currentProfile.uid
  );

  const artistTracks = useMemo(() => {
    if (!effectiveArtist) return [];
    return tracks.filter(
      (t) =>
        t.uploaderId === effectiveArtist.uid ||
        (isAdmin && !isInspectingOtherArtist && t.uploaderName === 'Kamweflex Editorial')
    );
  }, [tracks, effectiveArtist, isAdmin, isInspectingOtherArtist]);

  const artistMessages = useMemo(() => {
    if (!effectiveArtist) return [];
    return messages.filter((m) => m.artistId === effectiveArtist.uid);
  }, [messages, effectiveArtist]);

  const unreadAdminNotices = useMemo(() => {
    if (!effectiveArtist) return [];
    return artistMessages.filter((m) => m.senderId !== effectiveArtist.uid && !m.read);
  }, [artistMessages, effectiveArtist]);

  // Automatically clear unseen message badge on top-right profile picture when artist views Messages tab
  useEffect(() => {
    if (
      artistTab === ArtistSectionTab.MESSAGES_NOTICES &&
      !isInspectingOtherArtist &&
      unreadAdminNotices.length > 0
    ) {
      void markAllMyMessagesRead();
    }
  }, [artistTab, isInspectingOtherArtist, unreadAdminNotices.length, markAllMyMessagesRead]);

  const totalStreams = useMemo(
    () => artistTracks.reduce((sum, item) => sum + (item.streams || 0), 0),
    [artistTracks]
  );
  const totalDownloads = useMemo(
    () => artistTracks.reduce((sum, item) => sum + (item.downloads || 0), 0),
    [artistTracks]
  );
  const liveListenersCount = useMemo(() => {
    if (!effectiveArtist) return 0;
    const stage = effectiveArtist.stageName || effectiveArtist.displayName;
    return presence.byArtist[stage] || 0;
  }, [presence.byArtist, effectiveArtist]);

  const conversionRate =
    totalStreams > 0 ? ((totalDownloads / totalStreams) * 100).toFixed(1) : '0.0';

  // Edit Profile & Activation Form
  const [editStageName, setEditStageName] = useState(
    effectiveArtist?.stageName || effectiveArtist?.displayName || ''
  );
  const [editLegalName, setEditLegalName] = useState(
    privateInfo?.legalName || effectiveArtist?.displayName || ''
  );
  const [editPhone, setEditPhone] = useState(privateInfo?.phone || '');
  const [editCountry, setEditCountry] = useState(effectiveArtist?.country || 'Nigeria');
  const [editGenre, setEditGenre] = useState(effectiveArtist?.genre || 'Afrobeats');
  const [editBio, setEditBio] = useState(effectiveArtist?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [activationNote, setActivationNote] = useState(
    'Hello Admin, requesting Artist / Creator approval for 320kbps uploads and Paystack KM Coin wallet.'
  );
  const [submittingTopUpgrade, setSubmittingTopUpgrade] = useState(false);

  // Password Reset / Change State under User Profile
  const [newAccountPassword, setNewAccountPassword] = useState('');
  const [confirmAccountPassword, setConfirmAccountPassword] = useState('');
  const [savingNewPassword, setSavingNewPassword] = useState(false);

  // Sync profile inputs when Firestore profile/privateInfo finishes loading
  useEffect(() => {
    if (!effectiveArtist) return;
    setEditStageName(effectiveArtist.stageName || effectiveArtist.displayName || '');
    setEditCountry(effectiveArtist.country || 'Nigeria');
    setEditGenre(effectiveArtist.genre || 'Afrobeats');
    setEditBio(effectiveArtist.bio || '');
  }, [effectiveArtist?.uid]);

  useEffect(() => {
    if (!privateInfo) return;
    if (privateInfo.legalName) setEditLegalName(privateInfo.legalName);
    if (privateInfo.phone) setEditPhone(privateInfo.phone);
  }, [privateInfo]);

  // Direct Message Form & Media Repair Request Form state
  const [chatText, setChatText] = useState('');
  const [repairingSongId, setRepairingSongId] = useState<string | null>(null);
  const [repairMediaFile, setRepairMediaFile] = useState<File | null>(null);
  const [repairCoverFile, setRepairCoverFile] = useState<File | null>(null);
  const [repairCanvasFile, setRepairCanvasFile] = useState<File | null>(null);
  const [repairCoverPreview, setRepairCoverPreview] = useState<string | null>(null);
  const [repairCanvasPreview, setRepairCanvasPreview] = useState<string | null>(null);
  const [repairTitle, setRepairTitle] = useState('');
  const [repairArtistName, setRepairArtistName] = useState('');
  const [repairFeaturing, setRepairFeaturing] = useState('');
  const [repairProducer, setRepairProducer] = useState('');
  const [repairAlbum, setRepairAlbum] = useState('');
  const [repairNote, setRepairNote] = useState('');
  const [repairProgress, setRepairProgress] = useState(0);
  const [repairDetail, setRepairDetail] = useState<UploadProgressDetail | null>(null);
  const [repairErrorMsg, setRepairErrorMsg] = useState<string | null>(null);
  const [savingRepair, setSavingRepair] = useState(false);
  const repairAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!repairCoverFile) {
      setRepairCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(repairCoverFile);
    setRepairCoverPreview(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [repairCoverFile]);
  useEffect(() => {
    if (!repairCanvasFile) { setRepairCanvasPreview(null); return; }
    const url = URL.createObjectURL(repairCanvasFile);
    setRepairCanvasPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [repairCanvasFile]);
  const [styleDraftByTrackId, setStyleDraftByTrackId] = useState<Record<string, string>>({});
  const [savingStyleTrackId, setSavingStyleTrackId] = useState<string | null>(null);
  const [quickStyleTrackId, setQuickStyleTrackId] = useState<string>('');
  const [quickStyleGenre, setQuickStyleGenre] = useState<string>('Afrobeats');

  // Global 16-DSP Music Distribution & Governance state
  const [selectedDistTrackId, setSelectedDistTrackId] = useState<string>('');
  const [submittingDistTrackId, setSubmittingDistTrackId] = useState<string | null>(null);
  const [syncingDistTrackId, setSyncingDistTrackId] = useState<string | null>(null);
  const [distOfficialIsrc, setDistOfficialIsrc] = useState('');
  const [distOfficialUpc, setDistOfficialUpc] = useState('');
  const [agreementStatus, setAgreementStatus] = useState<{
    agreementVersion: string;
    contract: DistributionContract | null;
    hasAcceptedCurrentVersion: boolean;
    clauses: string[];
  } | null>(null);
  const [loadingAgreement, setLoadingAgreement] = useState(false);
  const [showAgreementModal, setShowAgreementModal] = useState(false);
  const [acceptingAgreement, setAcceptingAgreement] = useState(false);
  const [agreeRetainCopyright, setAgreeRetainCopyright] = useState(false);
  const [agreeExcludePublishing, setAgreeExcludePublishing] = useState(false);
  const [agreeWarrantRights, setAgreeWarrantRights] = useState(false);
  const [agreeTakedownTerms, setAgreeTakedownTerms] = useState(false);

  const [showDeliveriesDrawer, setShowDeliveriesDrawer] = useState(false);
  const [deliveriesLoading, setDeliveriesLoading] = useState(false);
  const [deliveriesList, setDeliveriesList] = useState<DistributionDeliveryRecord[]>([]);

  const [showTakedownModal, setShowTakedownModal] = useState(false);
  const [takedownReason, setTakedownReason] = useState('');
  const [submittingTakedown, setSubmittingTakedown] = useState(false);

  const [editingManualPlatform, setEditingManualPlatform] = useState<{
    trackId: string;
    platformId: DistributionPlatformId;
    platformName: string;
    status: DistributionPlatformStatus;
  } | null>(null);
  const [manualPlatformUrl, setManualPlatformUrl] = useState('');
  const [savingManualPlatformUrl, setSavingManualPlatformUrl] = useState(false);

  useEffect(() => {
    if (artistTab !== ArtistSectionTab.DISTRIBUTION || !firebaseUser) return;
    let cancelled = false;
    setLoadingAgreement(true);
    void fetchDistributionAgreement().then((res) => {
      if (cancelled) return;
      if (res) setAgreementStatus(res);
      setLoadingAgreement(false);
    });
    return () => {
      cancelled = true;
    };
  }, [artistTab, firebaseUser, fetchDistributionAgreement]);

  if (!authReady) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-3">
        <div className="w-10 h-10 rounded-full border-2 border-[#1DB954]/30 border-t-[#1DB954] animate-spin mx-auto" />
        <h2 className="font-display text-xl font-extrabold">Restoring Artist Dashboard...</h2>
        <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">Keeping you right on your current page.</p>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-[#15803D] dark:text-[#1DB954] mx-auto" />
        <h2 className="font-display text-xl font-extrabold">Sign In Required</h2>
        <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">Please sign in to access your personal Artist Dashboard.</p>
      </div>
    );
  }

  if (!effectiveArtist) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-[#15803D] dark:text-[#1DB954] mx-auto" />
        <h2 className="font-display text-xl font-extrabold">
          {dataSyncError ? 'Syncing Your Kamweflex Profile' : 'Loading Your Kamweflex Profile...'}
        </h2>
        <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
          {dataSyncError ||
            'Connecting to your existing Kamweflex account. Your songs, coins, and earnings are preserved.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => void retryFirestoreSync()}
            className="px-5 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer shadow-sm"
          >
            Retry Kamweflex Sync
          </button>
          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.HOME)}
            className="px-4 py-2.5 rounded-full border border-zinc-300 dark:border-[#282828] hover:bg-zinc-100 dark:hover:bg-[#242424] text-xs font-extrabold cursor-pointer"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const scrollTabs = (dir: -1 | 1) => {
    pauseTabAutoScrollTemporarily(3000);
    tabScrollRef.current?.scrollBy({ left: dir * 220, behavior: 'smooth' });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isAdmin && !masterControls.allowArtistProfileEditing) {
      pushToast('Avatar editing is currently disabled by Admin Master Controls.', 'error');
      return;
    }
    try {
      pushToast('Uploading profile avatar to Kamweflex...', 'info');
      const res = await uploadFileToStorageBucket(file, 'avatars');
      await updateMyProfile({ avatarUrl: res.url });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Avatar upload failed.', 'error');
    }
  };

  const kmCoinBalance = effectiveArtist.kmCoins || 0;

  return (
    <main className="max-w-5xl mx-auto px-3.5 sm:px-6 py-5 space-y-5">
      {/* Admin Inspection Banner when Admin views an Approved Artist's Dashboard */}
      {isInspectingOtherArtist && (
        <div className="rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/35 px-4 py-3 flex items-center justify-between gap-3">
          <div className="text-xs font-bold text-[#15803D] dark:text-[#1DB954]">
            🛡️ Admin Inspection Mode: Viewing {effectiveArtist.role === 'listener' ? 'Listener' : 'Artist'} Account Dashboard of{' '}
            <span className="underline">{effectiveArtist.displayName}</span>
          </div>
          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.ADMIN_DASHBOARD)}
            className="px-3.5 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs cursor-pointer"
          >
            Return to Admin Panel
          </button>
        </div>
      )}

      {/* TOP-OF-PROFILE LISTENER ACCOUNT NOTICE + REQUEST ARTIST/CREATOR APPROVAL BUTTON */}
      {!isInspectingOtherArtist && !isAdmin && effectiveArtist.role === 'listener' && (
        <section className="rounded-3xl bg-[#FFD000]/10 border border-[#FFD000]/35 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-[#D97706] dark:text-[#FFD000] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display text-sm sm:text-base font-extrabold text-zinc-900 dark:text-white">
                Listener Account Notice: Listeners cannot upload music on Kamweflex.
              </h2>
              <p className="text-xs text-zinc-700 dark:text-[#B3B3B3] leading-relaxed">
                Your account is currently registered as a <strong>Listener Account</strong>. Click the button to request Admin approval to become a verified <strong>Artist / Creator</strong> so you can upload Free &amp; Premium MP3 releases and earn KM Coins 🪙.
              </p>
            </div>
          </div>

          {effectiveArtist.artistActivationStatus === 'pending' ? (
            <span className="px-4 py-2.5 rounded-full bg-[#FFD000]/20 border border-[#FFD000]/40 text-amber-800 dark:text-[#FFD000] text-xs font-extrabold shrink-0 text-center">
              ⏳ Pending Admin Approval
            </span>
          ) : (
            <button
              type="button"
              disabled={submittingTopUpgrade}
              onClick={async () => {
                setSubmittingTopUpgrade(true);
                try {
                  await submitArtistActivationRequest({
                    stageName: editStageName || effectiveArtist.displayName,
                    legalName: editLegalName || effectiveArtist.displayName,
                    email: firebaseUser.email || 'listener@kamweflex.com',
                    phone: editPhone,
                    country: editCountry || effectiveArtist.country || 'Nigeria',
                    genre: editGenre || effectiveArtist.genre || 'Afrobeats',
                    note: activationNote,
                  });
                } finally {
                  setSubmittingTopUpgrade(false);
                }
              }}
              className="px-5 py-3 rounded-full bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505] font-extrabold text-xs sm:text-sm shrink-0 cursor-pointer shadow-sm disabled:opacity-60"
            >
              {submittingTopUpgrade
                ? 'Sending Request...'
                : 'Request Approval to Become Artist / Creator'}
            </button>
          )}
        </section>
      )}

      {/* 1. TOP ARTIST HERO CARD (Spotify Obsidian Dark & Adaptive Light) */}
      <section className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 text-zinc-900 dark:text-white shadow-xl space-y-5">
        {/* Top Action Bar on Artist Profile */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-200 dark:border-[#282828]">
          <button
            type="button"
            onClick={() => setShowAiAgentModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1DB954]/12 hover:bg-[#1DB954]/20 border border-[#1DB954]/35 text-[#15803D] dark:text-[#1DB954] text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <span>Kamweflex AI Agent</span>
          </button>

          <button
            type="button"
            onClick={() => openHelpDoc('artist-dashboard-guide')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#282828] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <span>Artist Guide</span>
          </button>

          {!isInspectingOtherArtist && (isAdmin || effectiveArtist.role === 'artist') && (
            <button
              type="button"
              onClick={() => openLiveBroadcastPage()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isBroadcastingLive
                  ? 'bg-rose-600 hover:bg-rose-500 border-rose-400 text-white shadow-md shadow-rose-600/25'
                  : 'bg-[#1DB954]/12 hover:bg-[#1DB954]/20 border-[#1DB954]/35 text-[#15803D] dark:text-[#1DB954]'
              }`}
            >
              <Radio className={`w-3.5 h-3.5 shrink-0 ${isBroadcastingLive ? 'animate-pulse' : ''}`} />
              <span>
                {isBroadcastingLive
                  ? 'Live Broadcast On Air'
                  : filterActiveLiveBroadcasts(liveBroadcasts).length > 0
                  ? `Live Broadcast (${filterActiveLiveBroadcasts(liveBroadcasts).length} Live)`
                  : 'Go Live Broadcast'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openArtistSection(ArtistSectionTab.MESSAGES_NOTICES)}
            className="ml-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#282828] border border-zinc-200 dark:border-[#383838] text-[#15803D] dark:text-[#1DB954] text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <span>Messages with Kamweflex Admin</span>
            {unreadAdminNotices.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                {unreadAdminNotices.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-start gap-4">
          {/* Avatar with Camera Upload Trigger */}
          <div className="relative shrink-0">
            <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-2xl overflow-hidden border-2 border-[#1DB954] bg-black">
              <ResilientImage
                src={effectiveArtist.avatarUrl}
                kind="avatar"
                alt={effectiveArtist.displayName}
                className="w-full h-full object-cover"
              />
            </div>
            {!isInspectingOtherArtist && (
              <>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  title="Upload Artist Avatar"
                  className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shadow-md cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {/* Artist Identity & Live KM Coin Stats */}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-lg sm:text-2xl font-extrabold uppercase tracking-tight text-zinc-900 dark:text-white truncate">
                {effectiveArtist.stageName || effectiveArtist.displayName}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFD000] text-[#050505] text-[10px] font-extrabold uppercase tracking-wider">
                {effectiveArtist.role === 'listener' ? 'LISTENER ACCOUNT' : 'ARTIST HUB'}
              </span>
            </div>

            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-[#15803D] dark:text-[#1DB954] text-[11px] font-bold">
                <span className="w-2 h-2 rounded-full bg-[#1DB954]" />
                <span>{liveListenersCount} Live Listeners Now</span>
              </span>
            </div>

            <p className="text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
              {effectiveArtist.bio || `Official Kamweflex profile for ${effectiveArtist.displayName}`}
            </p>

            {/* Catalog · KM Coins · Naira Equivalent (1 KM Coin = ₦1.00) */}
            <div className="pt-0.5 flex flex-wrap items-center gap-2.5 text-xs font-mono-num">
              <span className="text-zinc-700 dark:text-[#B3B3B3]">{artistTracks.length} Tracks in Catalog</span>
              <span className="text-zinc-400 dark:text-[#7A7A7A]">•</span>
              <span className="text-amber-600 dark:text-[#FFD000] font-extrabold">
                🪙 {kmCoinBalance.toLocaleString()} KM Coins
              </span>
              <span className="text-zinc-400 dark:text-[#7A7A7A]">•</span>
              <span className="text-[#15803D] dark:text-[#1DB954] font-extrabold">
                {formatNairaFromCoins(kmCoinBalance, coinEconomy.nairaPerCoin)}
              </span>
            </div>
          </div>
        </div>

        {/* 2x2 Primary Action Buttons Grid (Exact 1:1 Screenshot & Spotify Parity) */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => openArtistSection(ArtistSectionTab.EDIT_PROFILE)}
            className={`py-3 px-3.5 rounded-full border bg-[#2563EB] hover:bg-[#1D4ED8] border-[#3B82F6] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm ${
              artistTab === ArtistSectionTab.EDIT_PROFILE ? 'ring-2 ring-[#93C5FD]' : ''
            }`}
          >
            <Music className="w-4 h-4 text-white shrink-0" />
            <span>My Profile</span>
          </button>

          <button
            type="button"
            onClick={() => openArtistSection(ArtistSectionTab.WALLET_PAYSTACK, 'deposit')}
            className="py-3 px-3.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
          >
            <CreditCard className="w-4 h-4 shrink-0" />
            <span>Deposit (Paystack)</span>
          </button>

          <button
            type="button"
            onClick={() => openArtistSection(ArtistSectionTab.WALLET_PAYSTACK, 'withdraw')}
            className="py-3 px-3.5 rounded-full border bg-[#0284C7] hover:bg-[#0369A1] border-[#38BDF8] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
          >
            <ArrowDownLeft className="w-4 h-4 text-white shrink-0" />
            <span>Withdraw Funds</span>
          </button>

          <button
            type="button"
            onClick={() => openArtistSection(ArtistSectionTab.UPLOAD_TRACK)}
            className="py-3 px-3.5 rounded-full bg-[#FFD000] hover:bg-[#FFA42B] text-[#050505] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Upload Track</span>
          </button>
        </div>

        {!isInspectingOtherArtist && (isAdmin || effectiveArtist.role === 'artist') && (
          <button
            type="button"
            onClick={() => openLiveBroadcastPage()}
            className={`w-full py-3 px-4 rounded-full font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer border ${
              isBroadcastingLive
                ? 'bg-rose-600 hover:bg-rose-500 border-rose-400 text-white'
                : 'bg-[#1DB954] hover:bg-[#1ED760] border-[#1DB954] text-[#050505]'
            }`}
          >
            <Radio className={`w-4 h-4 ${isBroadcastingLive ? 'animate-pulse' : ''}`} />
            <span>
              {isBroadcastingLive
                ? 'Manage Active Portrait Live Broadcast Studio'
                : 'Go Live Portrait Broadcast (Full-Screen Video & Receive Gifts)'}
            </span>
          </button>
        )}

        {/* Native Android App (APK) Download Link Card */}
        {(() => {
          const apkHref = resolveDashboardApkUrl(masterControls.androidApkUrl, apkInfo);
          const hasExplicitExternal = isExplicitExternalApkUrl(masterControls.androidApkUrl);
          const usesLocalApk = isLocalApkPath(apkHref);
          const apkVersion = String(
            (hasExplicitExternal ? masterControls.androidApkVersion : apkInfo?.compiledVersionName || apkInfo?.versionName) ||
              apkInfo?.compiledVersionName ||
              apkInfo?.versionName ||
              masterControls.androidApkVersion ||
              '2.5.6'
          ).trim();
          const apkReady = Boolean(apkHref) && (hasExplicitExternal || apkInfo?.available !== false);
          const sizeMb = formatApkSizeMb(apkInfo?.sizeBytes);
          const fullShareUrl =
            typeof window !== 'undefined' && apkHref.startsWith('/')
              ? `${window.location.origin}${apkHref}`
              : apkHref;

          return (
            <div className="rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-[#1DB954]/35 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/40 flex items-center justify-center text-[#15803D] dark:text-[#1DB954] shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white">
                      Kamweflex Android App (APK)
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        apkReady
                          ? 'bg-[#1DB954]/20 text-[#15803D] dark:text-[#1DB954]'
                          : 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {apkReady
                        ? `Ready • v${apkVersion}${sizeMb ? ` • ${sizeMb}` : ''}`
                        : `v${apkVersion} • Coming Soon`}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] mt-0.5">
                    Official Android app connected to your Artist Studio, Wallet &amp; Live TV.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={apkReady ? apkHref : '#apk-unavailable'}
                  download={apkReady ? 'Kamweflex-Android.apk' : undefined}
                  aria-busy={downloadingApk}
                  onClick={async (e) => {
                    if (!apkReady) {
                      e.preventDefault();
                      pushToast(
                        'The APK package is hosted separately from Firebase Hosting. Contact an administrator to configure the external release URL or download directly from the server.',
                        'warning'
                      );
                      return;
                    }
                    if (downloadingApk) {
                      e.preventDefault();
                      return;
                    }
                    if (isRunningInsideIframe() || usesLocalApk) {
                      e.preventDefault();
                      setDownloadingApk(true);
                      pushToast('Preparing signed Kamweflex-Android.apk download...', 'info');
                      try {
                        const result = await downloadAndroidApkFile(apkHref, 'Kamweflex-Android.apk');
                        if (result === 'unavailable') {
                          pushToast(
                            'APK binary is not hosted on this static domain. Configure an external release URL in Admin Master Controls.',
                            'warning'
                          );
                        } else {
                          pushToast('Downloading Kamweflex-Android.apk!', 'success');
                        }
                      } catch {
                        pushToast('Could not download APK file. Try Copy Link in Chrome.', 'warning');
                      } finally {
                        setDownloadingApk(false);
                      }
                    } else {
                      pushToast('Downloading Kamweflex-Android.apk...', 'success');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold shadow-sm cursor-pointer"
                >
                  <Download className={`w-3.5 h-3.5 ${downloadingApk ? 'animate-bounce' : ''}`} />
                  <span>{downloadingApk ? 'Preparing APK...' : 'Download Android APK'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof navigator !== 'undefined' && navigator.clipboard) {
                      navigator.clipboard.writeText(fullShareUrl).catch(() => undefined);
                    }
                    setApkLinkCopied(true);
                    pushToast(`Copied APK link: ${fullShareUrl}`, 'info');
                    window.setTimeout(() => setApkLinkCopied(false), 2200);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#282828] hover:bg-zinc-100 dark:hover:bg-[#333333] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-[#B3B3B3] text-xs font-bold cursor-pointer"
                >
                  {apkLinkCopied ? (
                    <Check className="w-3.5 h-3.5 text-[#1DB954]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
                  )}
                  <span>{apkLinkCopied ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
            </div>
          );
        })()}
      </section>

      {/* ASSIGNED ADMIN PERMISSIONS PANEL (For Super Admin & Delegated Team Admins) */}
      {isAdmin && !isInspectingOtherArtist && (
        <section className="rounded-3xl bg-gradient-to-r from-[#1DB954]/10 via-white dark:via-[#181818] to-[#FFD000]/10 border border-[#1DB954]/35 p-4 sm:p-5 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#15803D] dark:text-[#1DB954]">
              <Shield className="w-4 h-4 shrink-0" />
              <span>
                {isSuperAdmin
                  ? 'Super Admin Full Platform Authority'
                  : `Assigned Admin Permissions (${adminScopes.length} Section${
                      adminScopes.length === 1 ? '' : 's'
                    } Active)`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openAdminDashboard()}
              className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Open Admin Dashboard</span>
            </button>
          </div>

          {!isSuperAdmin && adminScopes.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {adminScopes.map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => openAdminDashboard(scope)}
                  className="px-3 py-1.5 rounded-full bg-white dark:bg-[#242424] hover:bg-[#1DB954] hover:text-[#050505] border border-zinc-200 dark:border-[#282828] text-zinc-900 dark:text-[#1DB954] text-xs font-extrabold transition-colors cursor-pointer"
                >
                  {ARTIST_ADMIN_SCOPE_LABELS[scope] || scope} →
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2. VERIFIED ARTIST ACCESS • ADMIN-APPROVED FEATURES CARD */}
      <section className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-3.5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-[#1DB954]/10 dark:bg-[#1DB954]/15 flex items-center justify-center text-[#15803D] dark:text-[#1DB954] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-zinc-900 dark:text-white">
              Verified Artist Access • Admin-Approved Features
            </h2>
            <p className="text-xs text-zinc-500 dark:text-[#B3B3B3] mt-0.5">
              Select any enabled capability below to manage your music, royalties, wallet, and profile.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            {
              label: 'Stream Royalties',
              enabled: true,
              target: ArtistSectionTab.ANALYTICS,
              walletMode: undefined,
            },
            {
              label: '320kbps Uploads',
              enabled:
                masterControls.allowArtistMusicUpload ||
                Boolean(effectiveArtist.freeUploadAllowed) ||
                Boolean(effectiveArtist.freePremiumUpload),
              target: ArtistSectionTab.UPLOAD_TRACK,
              walletMode: undefined,
            },
            {
              label: 'Paystack Deposit',
              enabled: masterControls.allowArtistPaystackDeposit,
              target: ArtistSectionTab.WALLET_PAYSTACK,
              walletMode: 'deposit' as const,
            },
            {
              label: 'Bank Payouts',
              enabled: masterControls.allowArtistBankWithdrawals,
              target: ArtistSectionTab.WALLET_PAYSTACK,
              walletMode: 'withdraw' as const,
            },
            {
              label: 'Admin Support',
              enabled: masterControls.allowArtistDirectMessaging,
              target: ArtistSectionTab.MESSAGES_NOTICES,
              walletMode: undefined,
            },
            {
              label: 'Edit Profile',
              enabled: masterControls.allowArtistProfileEditing,
              target: ArtistSectionTab.EDIT_PROFILE,
              walletMode: undefined,
            },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => openArtistSection(item.target, item.walletMode)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
                item.enabled
                  ? 'bg-[#1DB954]/10 border-[#1DB954]/30 text-[#15803D] dark:text-[#1DB954] hover:bg-[#1DB954]/20'
                  : 'bg-zinc-100 dark:bg-[#242424] border-zinc-200 dark:border-[#282828] text-zinc-400 line-through'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. HORIZONTAL SWIPABLE ARTIST SECTION TABS WITH ARROWS */}
      <section
        ref={tabSectionRef}
        onMouseEnter={() => {
          autoScrollHoverRef.current = true;
          autoScrollPosRef.current = null;
        }}
        onMouseLeave={() => {
          autoScrollHoverRef.current = false;
          pauseTabAutoScrollTemporarily(1800);
        }}
        onFocusCapture={() => {
          autoScrollFocusRef.current = true;
          autoScrollPosRef.current = null;
        }}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            autoScrollFocusRef.current = false;
            pauseTabAutoScrollTemporarily(1800);
          }
        }}
        className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-3.5 space-y-2 shadow-sm overflow-hidden"
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => scrollTabs(-1)}
            aria-label="Scroll left"
            className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] flex items-center justify-center text-zinc-600 dark:text-[#B3B3B3] shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            ref={tabScrollRef}
            onPointerDown={() => {
              autoScrollPointerActiveRef.current = true;
              autoScrollPosRef.current = null;
            }}
            onPointerUp={() => {
              autoScrollPointerActiveRef.current = false;
              pauseTabAutoScrollTemporarily(2400);
            }}
            onPointerCancel={() => {
              autoScrollPointerActiveRef.current = false;
              pauseTabAutoScrollTemporarily(2400);
            }}
            onTouchStart={() => {
              autoScrollPointerActiveRef.current = true;
              autoScrollPosRef.current = null;
            }}
            onTouchEnd={() => {
              autoScrollPointerActiveRef.current = false;
              pauseTabAutoScrollTemporarily(2400);
            }}
            onTouchCancel={() => {
              autoScrollPointerActiveRef.current = false;
              pauseTabAutoScrollTemporarily(2400);
            }}
            onWheel={() => {
              pauseTabAutoScrollTemporarily(2400);
            }}
            className="flex items-center gap-2 kfx-carousel-scroll flex-1 min-w-0 py-0.5"
          >
            {ARTIST_TABS.map((tab) => {
              const active = artistTab === tab.id;
              const showMsgBadge =
                tab.id === ArtistSectionTab.MESSAGES_NOTICES && unreadAdminNotices.length > 0;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabButtonRefs.current[tab.id] = el;
                  }}
                  type="button"
                  onClick={() => openArtistSection(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] shadow-sm'
                      : 'bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-[#B3B3B3] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {showMsgBadge && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono-num font-black">
                      {unreadAdminNotices.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => scrollTabs(1)}
            aria-label="Scroll right"
            className="w-8 h-8 rounded-full bg-[#1DB954]/15 border border-[#1DB954]/30 flex items-center justify-center text-[#15803D] dark:text-[#1DB954] shrink-0 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between text-[11px] text-zinc-400 px-1">
          <span>Slide right-to-left or use arrows to view all artist sections</span>
          <span className="font-bold text-[#15803D] dark:text-[#1DB954]">← Swipe / Slide →</span>
        </div>
      </section>

      {/* 4. ACTIVE ARTIST TAB CONTENT */}
      <div
        ref={sectionContentRef}
        className={`scroll-mt-20 rounded-3xl transition-shadow duration-500 ${
          sectionPulse ? 'ring-2 ring-[#1DB954]/70' : ''
        }`}
      >
      {artistTab === ArtistSectionTab.ANALYTICS && (
        <section className="space-y-4">
          {/* 2x2 KPI Cards Grid */}
          <div className="grid grid-cols-2 gap-3.5">
            <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-4 sm:p-5 space-y-2 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500 dark:text-[#B3B3B3]">Total Streams</span>
                <span className="w-8 h-8 rounded-full bg-[#1DB954]/15 flex items-center justify-center text-[#15803D] dark:text-[#1DB954]">
                  <Headphones className="w-4 h-4" />
                </span>
              </div>
              <div className="font-mono-num text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white">
                {totalStreams.toLocaleString()}
              </div>
              <div className="text-[11px] font-bold text-[#15803D] dark:text-[#1DB954]">
                ● {liveListenersCount} streaming right now
              </div>
            </div>

            <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-4 sm:p-5 space-y-2 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500 dark:text-[#B3B3B3]">MP3 Downloads</span>
                <span className="w-8 h-8 rounded-full bg-[#1DB954]/15 flex items-center justify-center text-[#15803D] dark:text-[#1DB954]">
                  <Download className="w-4 h-4" />
                </span>
              </div>
              <div className="font-mono-num text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white">
                {totalDownloads.toLocaleString()}
              </div>
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-[#B3B3B3] font-mono-num">
                Listener Conversion: {conversionRate}%
              </div>
            </div>

            <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-4 sm:p-5 space-y-2 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500 dark:text-[#B3B3B3]">Catalog Royalties</span>
                <span className="w-8 h-8 rounded-full bg-[#FFD000]/15 flex items-center justify-center text-[#D97706] dark:text-[#FFD000]">
                  <Coins className="w-4 h-4" />
                </span>
              </div>
              <div className="font-mono-num text-2xl sm:text-3xl font-extrabold text-[#15803D] dark:text-[#1DB954]">
                {formatNairaFromCoins(kmCoinBalance, coinEconomy.nairaPerCoin)}
              </div>
              <div className="text-[11px] font-bold text-[#D97706] dark:text-[#FFD000] font-mono-num">
                🪙 {kmCoinBalance.toLocaleString()} KM Coins
              </div>
            </div>

            <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-4 sm:p-5 space-y-2 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500 dark:text-[#B3B3B3]">Authentic Audio Score</span>
                <span className="w-8 h-8 rounded-full bg-[#1DB954]/15 flex items-center justify-center text-[#15803D] dark:text-[#1DB954]">
                  <ShieldCheck className="w-4 h-4" />
                </span>
              </div>
              <div className="font-mono-num text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white">
                98.8%
              </div>
              <div className="text-[11px] font-bold text-[#15803D] dark:text-[#1DB954]">
                100% Genuine 320kbps Streams
              </div>
            </div>
          </div>

          {/* Internal KamweFlex Earnings Summary (Strictly Separate from External DSP 80/20 Royalties) */}
          {(() => {
            const myInternalTxs = transactions.filter(
              (t) =>
                t.userId === effectiveArtist.uid ||
                t.recipientId === effectiveArtist.uid
            );
            const streamAndDownloadCoins = artistTracks.reduce(
              (sum, t) => sum + Number(t.kmCoinsEarned || 0),
              0
            );
            const giftIncomeCoins = myInternalTxs
              .filter(
                (t) =>
                  t.type === 'tip' &&
                  t.recipientId === effectiveArtist.uid
              )
              .reduce((sum, t) => sum + Number(t.netRecipientCoins ?? t.amountCoins ?? 0), 0);
            const pendingKmWithdrawals = myInternalTxs
              .filter(
                (t) =>
                  t.userId === effectiveArtist.uid &&
                  t.type === 'withdrawal' &&
                  t.status === 'pending'
              )
              .reduce((sum, t) => sum + Math.abs(Number(t.amountCoins || 0)), 0);
            const completedKmWithdrawals = myInternalTxs
              .filter(
                (t) =>
                  t.userId === effectiveArtist.uid &&
                  t.type === 'withdrawal' &&
                  t.status === 'completed'
              )
              .reduce((sum, t) => sum + Math.abs(Number(t.amountCoins || 0)), 0);

            return (
              <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-3.5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#D97706] dark:text-[#FFD000]">
                      <Coins className="w-3.5 h-3.5" />
                      <span>Internal KamweFlex KM Coin Economy</span>
                    </div>
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                      Internal Earnings Summary (Separate from External DSP Royalties)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => openArtistSection(ArtistSectionTab.ROYALTIES_EARNINGS)}
                    className="px-4 py-1.5 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/40 text-[#15803D] dark:text-[#1DB954] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Open External 80/20 Royalties</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/80 dark:border-[#282828]">
                    <div className="text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      Internal Streams
                    </div>
                    <div className="font-mono-num text-sm font-black text-zinc-900 dark:text-white mt-0.5">
                      {totalStreams.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/80 dark:border-[#282828]">
                    <div className="text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      Internal Downloads
                    </div>
                    <div className="font-mono-num text-sm font-black text-zinc-900 dark:text-white mt-0.5">
                      {totalDownloads.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/80 dark:border-[#282828]">
                    <div className="text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      Catalog KM Coins
                    </div>
                    <div className="font-mono-num text-sm font-black text-[#D97706] dark:text-[#FFD000] mt-0.5">
                      🪙 {streamAndDownloadCoins.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/80 dark:border-[#282828]">
                    <div className="text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      Live Gift KM Coins
                    </div>
                    <div className="font-mono-num text-sm font-black text-[#15803D] dark:text-[#1DB954] mt-0.5">
                      🪙 {giftIncomeCoins.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/80 dark:border-[#282828]">
                    <div className="text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      Withdrawable KM
                    </div>
                    <div className="font-mono-num text-sm font-black text-[#15803D] dark:text-[#1DB954] mt-0.5">
                      🪙 {kmCoinBalance.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/80 dark:border-[#282828]">
                    <div className="text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      KM Payouts (Pend/Paid)
                    </div>
                    <div className="font-mono-num text-xs font-black text-zinc-800 dark:text-zinc-200 mt-1">
                      {pendingKmWithdrawals.toLocaleString()} / {completedKmWithdrawals.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Creator Live Broadcast & Gift Earnings Breakdown */}
          {(() => {
            const receivedGiftTxs = transactions.filter(
              (t) =>
                t.type === 'tip' &&
                t.recipientId === effectiveArtist.uid &&
                t.userId !== effectiveArtist.uid
            );
            const netGiftEarnings = Number(
              effectiveArtist.creatorGiftEarningsCoins ??
                receivedGiftTxs.reduce(
                  (sum, t) => sum + Number(t.netRecipientCoins ?? t.amountCoins ?? 0),
                  0
                )
            );
            const grossGiftsReceived = Number(
              effectiveArtist.totalGiftCoinsReceived ??
                receivedGiftTxs.reduce((sum, t) => sum + Number(t.amountCoins || 0), 0)
            );
            const giftsReceivedCount = Number(
              effectiveArtist.totalGiftsReceivedCount ?? receivedGiftTxs.length
            );
            return (
              <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-3.5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-rose-500" />
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                      Creator Live Broadcast &amp; Gift Earnings
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => openLiveBroadcastPage()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>Open Live Broadcasts</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/80 dark:border-[#282828]">
                    <div className="text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      Net Gift Earnings
                    </div>
                    <div className="text-sm sm:text-base font-black font-mono-num text-[#15803D] dark:text-[#1DB954] mt-0.5">
                      🪙 {netGiftEarnings.toLocaleString()}
                    </div>
                    <div className="text-[10px] font-mono-num text-zinc-400">
                      {formatNairaFromCoins(netGiftEarnings, coinEconomy.nairaPerCoin)}
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/80 dark:border-[#282828]">
                    <div className="text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      Gross Fan Gifts
                    </div>
                    <div className="text-sm sm:text-base font-black font-mono-num text-[#D97706] dark:text-[#FFD000] mt-0.5">
                      🪙 {grossGiftsReceived.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-zinc-400">
                      Total fan support gifts
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/80 dark:border-[#282828]">
                    <div className="text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      Gifts Received
                    </div>
                    <div className="text-sm sm:text-base font-black font-mono-num text-[#15803D] dark:text-[#1DB954] mt-0.5">
                      {giftsReceivedCount.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-zinc-400">Verified live gifts</div>
                  </div>
                </div>

                {receivedGiftTxs.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {receivedGiftTxs.slice(0, 4).map((g) => (
                      <div
                        key={g.id}
                        className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/70 dark:border-[#282828] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-extrabold text-zinc-900 dark:text-white">
                            {g.userName}
                          </span>{' '}
                          <span className="text-zinc-500 dark:text-[#B3B3B3]">
                            sent {g.giftName || 'Live Gift'}
                          </span>
                        </div>
                        <span className="font-mono-num font-black text-[#15803D] dark:text-[#1DB954] shrink-0">
                          +🪙 {Number(g.netRecipientCoins ?? g.amountCoins).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Stream & Royalty Performance Breakdown */}
          <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                <h3 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                  Stream &amp; Royalty Performance Breakdown
                </h3>
              </div>
              <button
                type="button"
                onClick={() => openArtistSection(ArtistSectionTab.MY_SONGS)}
                className="text-xs font-extrabold text-[#15803D] dark:text-[#1DB954] inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span>View All Songs</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {artistTracks.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                  No uploaded songs yet. Upload your first 320kbps MP3 to begin earning KM Coins 🪙 (1 Coin = ₦1.00)!
                </p>
                <button
                  type="button"
                  onClick={() => openArtistSection(ArtistSectionTab.UPLOAD_TRACK)}
                  className="px-4 py-2 rounded-full bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505] font-extrabold text-xs cursor-pointer"
                >
                  Upload First Track
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {artistTracks.slice(0, 5).map((song) => (
                  <div
                    key={song.id}
                    className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/80 dark:border-[#282828] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ResilientImage
                        src={song.coverUrl}
                        fallbackSrc={song.originalCoverUrl}
                        storagePath={song.coverStoragePath}
                        kind={song.mediaType === 'video' ? 'video' : 'cover'}
                        alt={song.title}
                        className="w-11 h-11 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white truncate">
                          {song.title}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] font-mono-num">
                          {song.streams.toLocaleString()} streams • {song.downloads.toLocaleString()} DLs
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono-num">
                      <div className="text-xs font-extrabold text-[#15803D] dark:text-[#1DB954]">
                        ₦{song.kmCoinsEarned.toLocaleString()}.00
                      </div>
                      <div className="text-[10px] font-bold text-[#D97706] dark:text-[#FFD000]">
                        🪙 {song.kmCoinsEarned.toLocaleString()} KM Coins
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {artistTab === ArtistSectionTab.MY_SONGS && (
        <section className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-extrabold">My Uploaded Catalog ({artistTracks.length})</h3>
            <button
              type="button"
              onClick={() => openArtistSection(ArtistSectionTab.UPLOAD_TRACK)}
              className="px-4 py-2 rounded-full bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505] font-extrabold text-xs cursor-pointer"
            >
              + Upload Song
            </button>
          </div>

          {/* Dedicated Repair Style Tool in User Media Management */}
          {artistTracks.some((t) => !t.id.startsWith('seed-')) && (
            <div className="p-4 rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/30 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
                    Repair Style Tool — Re-Categorize Song or Video Genre
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-[#B3B3B3] mt-0.5">
                    Accidentally chose the wrong style during upload? Select any release below and repair its Style / Genre immediately without losing streams, downloads, or KM Coins.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                <select
                  value={quickStyleTrackId}
                  onChange={(e) => {
                    const tid = e.target.value;
                    setQuickStyleTrackId(tid);
                    const found = artistTracks.find((x) => x.id === tid);
                    if (found?.genre) setQuickStyleGenre(found.genre);
                  }}
                  className="sm:col-span-5 px-3 py-2 rounded-xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs font-bold"
                >
                  <option value="">-- Select song or video to repair style --</option>
                  {artistTracks
                    .filter((t) => !t.id.startsWith('seed-'))
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} (Current: {t.genre})
                      </option>
                    ))}
                </select>

                <select
                  value={quickStyleGenre}
                  onChange={(e) => setQuickStyleGenre(e.target.value)}
                  className="sm:col-span-4 px-3 py-2 rounded-xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs font-bold"
                >
                  {MUSIC_STYLES_LIST.filter(
                    (s) => s.id !== 'All' && s.id !== 'Hit Music' && s.id !== 'Naija Hits'
                  ).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={!quickStyleTrackId || savingStyleTrackId === quickStyleTrackId}
                  onClick={async () => {
                    if (!quickStyleTrackId) return;
                    setSavingStyleTrackId(quickStyleTrackId);
                    try {
                      await repairTrackStyle(quickStyleTrackId, quickStyleGenre);
                    } finally {
                      setSavingStyleTrackId(null);
                    }
                  }}
                  className="sm:col-span-3 py-2 px-3.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {savingStyleTrackId === quickStyleTrackId ? 'Saving Style...' : 'Repair Style Now'}
                </button>
              </div>
            </div>
          )}

          {artistTracks.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">You have not uploaded any tracks yet.</p>
          ) : (
            <div className="space-y-3">
              {artistTracks.map((song) => {
                const isLegacyLocal = (song.videoUrl || song.audioUrl || '').startsWith('/uploads/');
                const isRepairOpen = repairingSongId === song.id;
                const latestRepairReq =
                  mediaRepairRequests.find((r) => r.trackId === song.id) || null;
                const hasPendingRepair = latestRepairReq?.status === 'pending';

                return (
                  <div
                    key={song.id}
                    className={`p-3.5 rounded-2xl border space-y-2.5 ${
                      isLegacyLocal
                        ? 'border-amber-500/50 bg-amber-500/5'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <ResilientImage
                          src={song.coverUrl}
                          fallbackSrc={song.originalCoverUrl}
                          storagePath={song.coverStoragePath}
                          kind={song.mediaType === 'video' ? 'video' : 'cover'}
                          alt={song.title}
                          className="w-13 h-13 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold truncate">{song.title}</span>
                            <span
                              className={`text-[11px] font-extrabold uppercase ${
                                song.status === 'approved'
                                  ? 'text-emerald-500'
                                  : song.status === 'suspended' || song.status === 'rejected'
                                  ? 'text-rose-500'
                                  : 'text-amber-500'
                              }`}
                            >
                              · {song.status}
                            </span>
                            <span className="text-[11px] font-semibold text-zinc-500">
                              · {song.mediaType === 'video' ? 'HD Video' : 'MP3 Audio'}
                            </span>
                            {song.isPremium && (
                              <span className="text-[11px] font-extrabold text-[#D97706] dark:text-[#FFD000]">
                                · 💎 Premium · Permanent Forever
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-500 font-mono-num mt-0.5">
                            {song.genre} · {song.streams.toLocaleString()} streams · 🪙 {song.kmCoinsEarned} KM Coins
                            {song.isPremium
                              ? ' · Permanent on Kamweflex'
                              : isLegacyLocal
                              ? ' · Legacy path (repair available)'
                              : ' · 1 Coin / 100 plays'}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => (song.mediaType === 'video' ? playVideo(song) : playTrack(song))}
                          className="px-3.5 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#282828] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {song.mediaType === 'video' ? (
                            <Video className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current text-[#15803D] dark:text-[#1DB954]" />
                          )}
                          <span>Preview {song.mediaType === 'video' ? 'Video' : 'Song'}</span>
                        </button>

                        {song.mediaType !== 'video' && (
                          <button
                            type="button"
                            onClick={() => openKaraokeStudio(song.id, effectiveArtist.uid)}
                            className="px-3.5 py-2 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 text-[#15803D] dark:text-[#1DB954] border border-[#1DB954]/35 font-extrabold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Music className="w-3.5 h-3.5" />
                            <span>Karaoke Studio</span>
                          </button>
                        )}

                        {!song.id.startsWith('seed-') && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isRepairOpen) {
                                setRepairingSongId(null);
                                setRepairMediaFile(null);
                                setRepairCoverFile(null);
                                setRepairCanvasFile(null);
                                setRepairNote('');
                              } else {
                                setRepairingSongId(song.id);
                                setRepairMediaFile(null);
                                setRepairCoverFile(null);
                                setRepairCanvasFile(null);
                                setRepairTitle(song.title || '');
                                setRepairArtistName(song.artistName || '');
                                setRepairFeaturing(song.featuring || '');
                                setRepairProducer(song.producer || '');
                                setRepairAlbum(song.album || '');
                                setRepairNote('');
                                setRepairProgress(0);
                              }
                            }}
                            className={`px-3 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                              isLegacyLocal
                                ? 'bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505]'
                                : 'border border-zinc-300 dark:border-[#282828] text-zinc-700 dark:text-[#B3B3B3] hover:bg-zinc-100 dark:hover:bg-[#242424]'
                            }`}
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {isRepairOpen
                                ? 'Cancel'
                                : hasPendingRepair
                                ? 'Update Repair Request'
                                : 'Repair / Edit Media'}
                            </span>
                          </button>
                        )}

                        {!song.id.startsWith('seed-') &&
                          !(song.isPremium && song.status === 'approved') &&
                          (isAdmin || song.status === 'pending') && (
                            <button
                              type="button"
                              onClick={() => void deleteTrackPermanently(song.id)}
                              title="Delete Release"
                              className="px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-600 text-red-500 hover:text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                      </div>
                    </div>

                    {latestRepairReq && (
                      <div
                        className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                          latestRepairReq.status === 'pending'
                            ? 'bg-amber-500/10 border-amber-500/35 text-amber-800 dark:text-amber-200'
                            : latestRepairReq.status === 'approved'
                            ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-500/10 border-rose-500/35 text-rose-700 dark:text-rose-200'
                        }`}
                      >
                        <div>
                          <span className="font-extrabold">
                            {latestRepairReq.status === 'pending'
                              ? 'Repair Media Request Pending Admin Approval'
                              : latestRepairReq.status === 'approved'
                              ? 'Repair Media Approved & Applied by Admin'
                              : 'Repair Media Request Declined by Admin'}
                          </span>
                          <span className="ml-1.5 opacity-90">
                            {latestRepairReq.status === 'pending'
                              ? '— Admin will review your replacement file(s) before updating your live release.'
                              : latestRepairReq.status === 'approved'
                              ? (latestRepairReq.chargedCoins || 0) > 0
                                ? `(🪙 ${latestRepairReq.chargedCoins} KM Coins deducted from wallet)`
                                : '(0 KM Coins charged · Free Pass)'
                              : latestRepairReq.rejectionReason
                              ? `— ${latestRepairReq.rejectionReason}`
                              : ''}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono-num opacity-75">
                          {latestRepairReq.createdAtLabel}
                        </span>
                      </div>
                    )}

                    {/* Inline Per-Track Quick Repair Style Bar */}
                    {!song.id.startsWith('seed-') && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-zinc-200/70 dark:border-zinc-800/70">
                        <span className="text-[11px] font-bold text-zinc-500">
                          Repair Style (Current: <strong className="text-zinc-800 dark:text-zinc-200">{song.genre}</strong>):
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={styleDraftByTrackId[song.id] ?? song.genre}
                            onChange={(e) =>
                              setStyleDraftByTrackId((prev) => ({
                                ...prev,
                                [song.id]: e.target.value,
                              }))
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
                          >
                            {!MUSIC_STYLES_LIST.some(
                              (s) =>
                                s.id !== 'All' &&
                                s.id !== 'Hit Music' &&
                                s.id !== 'Naija Hits' &&
                                s.id === (styleDraftByTrackId[song.id] ?? song.genre)
                            ) && (
                              <option value={styleDraftByTrackId[song.id] ?? song.genre}>
                                {styleDraftByTrackId[song.id] ?? song.genre}
                              </option>
                            )}
                            {MUSIC_STYLES_LIST.filter(
                              (s) => s.id !== 'All' && s.id !== 'Hit Music' && s.id !== 'Naija Hits'
                            ).map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={
                              savingStyleTrackId === song.id ||
                              (styleDraftByTrackId[song.id] ?? song.genre) === song.genre
                            }
                            onClick={async () => {
                              const nextStyle = styleDraftByTrackId[song.id] ?? song.genre;
                              setSavingStyleTrackId(song.id);
                              try {
                                await repairTrackStyle(song.id, nextStyle);
                              } finally {
                                setSavingStyleTrackId(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-black text-xs font-extrabold cursor-pointer disabled:opacity-45"
                          >
                            {savingStyleTrackId === song.id ? 'Updating...' : 'Save Style'}
                          </button>
                        </div>
                      </div>
                    )}

                    {isRepairOpen && (
                      <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-amber-500/40 space-y-3">
                        {/* Style Repair inside Repair Media Section */}
                        <div className="p-3 rounded-xl bg-white dark:bg-zinc-950 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-extrabold text-[#D97706] dark:text-[#F59E0B]">
                              Style Repairing — Fix Music / Video Genre Immediately
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              Change &ldquo;{song.title}&rdquo; from <strong>{song.genre}</strong> to its correct style:
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              value={styleDraftByTrackId[song.id] ?? song.genre}
                              onChange={(e) =>
                                setStyleDraftByTrackId((prev) => ({
                                  ...prev,
                                  [song.id]: e.target.value,
                                }))
                              }
                              className="px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold"
                            >
                              {!MUSIC_STYLES_LIST.some(
                                (s) =>
                                  s.id !== 'All' &&
                                  s.id !== 'Hit Music' &&
                                  s.id !== 'Naija Hits' &&
                                  s.id === (styleDraftByTrackId[song.id] ?? song.genre)
                              ) && (
                                <option value={styleDraftByTrackId[song.id] ?? song.genre}>
                                  {styleDraftByTrackId[song.id] ?? song.genre}
                                </option>
                              )}
                              {MUSIC_STYLES_LIST.filter(
                                (s) => s.id !== 'All' && s.id !== 'Hit Music' && s.id !== 'Naija Hits'
                              ).map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={
                                savingStyleTrackId === song.id ||
                                (styleDraftByTrackId[song.id] ?? song.genre) === song.genre
                              }
                              onClick={async () => {
                                const nextStyle = styleDraftByTrackId[song.id] ?? song.genre;
                                setSavingStyleTrackId(song.id);
                                try {
                                  await repairTrackStyle(song.id, nextStyle);
                                } finally {
                                  setSavingStyleTrackId(null);
                                }
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-black text-xs font-extrabold cursor-pointer disabled:opacity-45"
                            >
                              {savingStyleTrackId === song.id ? 'Saving...' : 'Repair Style'}
                            </button>
                          </div>
                        </div>
                        <div className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                          {isAdmin
                            ? `Direct Admin Repair: Edit track names, repair cover art photo, or re-attach permanent ${
                                song.mediaType === 'video' ? 'MP4/WebM video' : 'MP3/WAV audio'
                              } for “${song.title}”:`
                            : `Edit track names, repair cover art photo, or upload replacement ${
                                song.mediaType === 'video' ? 'MP4/WebM video' : 'MP3/WAV audio'
                              } for “${song.title}”. An Admin will review and approve your changes (and may pass it for 0 Coins or charge a KM Coin repair fee):`}
                        </div>

                        {/* Option 1: Edit Names & Credits */}
                        <div className="p-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D97706] dark:text-[#F59E0B]">
                            Edit Track Names &amp; Credits
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-bold mb-1">
                                {song.mediaType === 'video' ? 'Video Title *' : 'Song Title *'}
                              </label>
                              <input
                                type="text"
                                value={repairTitle}
                                onChange={(e) => setRepairTitle(e.target.value)}
                                maxLength={180}
                                placeholder="Corrected song/video title"
                                className="w-full px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold mb-1">
                                Artist Stage Name *
                              </label>
                              <input
                                type="text"
                                value={repairArtistName}
                                onChange={(e) => setRepairArtistName(e.target.value)}
                                maxLength={140}
                                placeholder="Primary artist name"
                                className="w-full px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold mb-1">
                                Featuring Artists (Optional)
                              </label>
                              <input
                                type="text"
                                value={repairFeaturing}
                                onChange={(e) => setRepairFeaturing(e.target.value)}
                                maxLength={140}
                                placeholder="e.g. Wizkid, Burna Boy"
                                className="w-full px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold mb-1">
                                Producer Name (Optional)
                              </label>
                              <input
                                type="text"
                                value={repairProducer}
                                onChange={(e) => setRepairProducer(e.target.value)}
                                maxLength={140}
                                placeholder="e.g. Sarz"
                                className="w-full px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                              />
                            </div>
                            <div className="sm:col-span-2 lg:col-span-2">
                              <label className="block text-[11px] font-bold mb-1">
                                Album / EP Name (Optional)
                              </label>
                              <input
                                type="text"
                                value={repairAlbum}
                                onChange={(e) => setRepairAlbum(e.target.value)}
                                maxLength={140}
                                placeholder="e.g. Lagos Nights Deluxe"
                                className="w-full px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Option 2: Repair Cover Art Photo + Option 3: Media File */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                          <div className="p-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-orange-500">
                                Repair Cover Art Photo
                              </span>
                              {repairCoverFile && (
                                <button
                                  type="button"
                                  onClick={() => setRepairCoverFile(null)}
                                  className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                                >
                                  Clear Photo
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="text-center space-y-1 shrink-0">
                                <ResilientImage
                                  src={song.coverUrl}
                                  fallbackSrc={song.originalCoverUrl}
                                  storagePath={song.coverStoragePath}
                                  kind={song.mediaType === 'video' ? 'video' : 'cover'}
                                  alt="Current cover art"
                                  className="w-14 h-14 rounded-xl object-cover border border-zinc-200 dark:border-zinc-800"
                                />
                                <div className="text-[10px] font-semibold text-zinc-500">Current</div>
                              </div>
                              {repairCoverPreview && (
                                <div className="text-center space-y-1 shrink-0">
                                  <img
                                    src={repairCoverPreview}
                                    alt="New cover art preview"
                                    className="w-14 h-14 rounded-xl object-cover border-2 border-emerald-500"
                                  />
                                  <div className="text-[10px] font-extrabold text-emerald-500">New</div>
                                </div>
                              )}
                              <div className="flex-1 min-w-0">
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => {
                                    setRepairCoverFile(e.target.files?.[0] || null);
                                    e.target.value = '';
                                  }}
                                  className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-orange-600 file:text-white file:font-bold cursor-pointer"
                                />
                                <p className="text-[10px] text-zinc-500 mt-1">
                                  Optional: upload a replacement JPG/PNG cover photo.
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="p-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                              {song.mediaType === 'video'
                                ? 'Replacement Video (MP4 / WebM)'
                                : 'Replacement Audio (MP3 / WAV)'}
                            </div>
                            <input
                              type="file"
                              accept={song.mediaType === 'video' ? 'video/*' : 'audio/*'}
                              onChange={(e) => {
                                setRepairMediaFile(e.target.files?.[0] || null);
                                e.target.value = '';
                              }}
                              className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#F59E0B] file:text-black file:font-bold cursor-pointer"
                            />
                            <p className="text-[10px] text-zinc-500">
                              Optional: leave empty if you are only editing track names or repairing cover art photo.
                            </p>
                          </div>
                        </div>

                        {song.mediaType !== 'video' && (
                          <div className="p-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-400">Repair Canvas Background Video</span>
                              {repairCanvasFile && <button type="button" onClick={() => setRepairCanvasFile(null)} className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer">Clear Canvas</button>}
                            </div>
                            <p className="text-[10px] text-zinc-500">Optional muted looping Canvas for this audio release. MP4/WebM only, maximum 10 seconds.</p>
                            {song.canvasVideoUrl && <div className="max-w-xs"><div className="text-[10px] font-bold text-zinc-500 mb-1">Current Canvas</div><video src={song.canvasVideoUrl} muted loop playsInline controls preload="metadata" className="w-full max-h-36 rounded-lg bg-black" /></div>}
                            <input type="file" accept="video/mp4,video/webm,.mp4,.webm" onChange={async (e) => {
                              const file = e.target.files?.[0] || null; e.target.value = ''; if (!file) return;
                              if (!/\.(mp4|webm)$/i.test(file.name) || (file.type && !['video/mp4','video/webm'].includes(file.type))) { setRepairErrorMsg('Canvas must be an MP4 or WebM video.'); return; }
                              const duration = await readCanvasVideoDuration(file);
                              if (duration === null || duration > 10) { setRepairErrorMsg('Canvas video must be readable and no longer than 10 seconds.'); return; }
                              setRepairErrorMsg(null); setRepairCanvasFile(file);
                            }} className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-violet-600 file:text-white file:font-bold cursor-pointer" />
                            {repairCanvasPreview && <div className="max-w-xs"><div className="text-[10px] font-bold text-emerald-500 mb-1">New Canvas Preview</div><video src={repairCanvasPreview} muted loop playsInline controls preload="metadata" className="w-full max-h-36 rounded-lg bg-black" /></div>}
                          </div>
                        )}

                        {!isAdmin && (
                          <div>
                            <label className="block text-[11px] font-bold mb-1">
                              Note to Admin (Optional)
                            </label>
                            <input
                              type="text"
                              value={repairNote}
                              onChange={(e) => setRepairNote(e.target.value)}
                              placeholder="e.g. Updated track title, fixed featuring credit & uploaded official cover photo"
                              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
                            />
                          </div>
                        )}
                        <UploadProgressPanel
                          activeDetail={repairDetail}
                          primaryFile={repairMediaFile}
                          secondaryFile={repairCoverFile}
                          secondaryLabel="Replacement Cover"
                          tertiaryFile={repairCanvasFile}
                          tertiaryLabel="Canvas video"
                          isUploading={savingRepair}
                          overallPercent={repairProgress}
                          errorMessage={repairErrorMsg}
                          onCancel={() => repairAbortRef.current?.abort()}
                        />
                        {(() => {
                          const hasNameChanges =
                            (repairTitle.trim() !== '' && repairTitle.trim() !== song.title) ||
                            (repairArtistName.trim() !== '' && repairArtistName.trim() !== song.artistName) ||
                            repairFeaturing.trim() !== (song.featuring || '') ||
                            repairProducer.trim() !== (song.producer || '') ||
                            repairAlbum.trim() !== (song.album || '');
                          const canSubmitRepair =
                            repairTitle.trim().length > 0 &&
                            repairArtistName.trim().length > 0 &&
                            (!!repairMediaFile || !!repairCoverFile || !!repairCanvasFile || hasNameChanges);

                          return (
                            <button
                              type="button"
                              disabled={savingRepair || !canSubmitRepair}
                              onClick={async () => {
                                const ctrl = new AbortController();
                                repairAbortRef.current = ctrl;
                                setRepairErrorMsg(null);
                                setRepairDetail(null);
                                setSavingRepair(true);
                                try {
                                  const uploadOpts = {
                                    signal: ctrl.signal,
                                    onDetailedProgress: setRepairDetail,
                                  };
                                  const ok = isAdmin
                                    ? await repairTrackMedia(
                                        song.id,
                                        {
                                          mediaFile: repairMediaFile || undefined,
                                          coverFile: repairCoverFile || undefined,
                                          canvasFile: repairCanvasFile || undefined,
                                          title: repairTitle,
                                          artistName: repairArtistName,
                                          featuring: repairFeaturing,
                                          producer: repairProducer,
                                          album: repairAlbum,
                                        },
                                        setRepairProgress,
                                        uploadOpts
                                      )
                                    : await submitMediaRepairRequest(
                                        song.id,
                                        {
                                          mediaFile: repairMediaFile || undefined,
                                          coverFile: repairCoverFile || undefined,
                                          canvasFile: repairCanvasFile || undefined,
                                          title: repairTitle,
                                          artistName: repairArtistName,
                                          featuring: repairFeaturing,
                                          producer: repairProducer,
                                          album: repairAlbum,
                                          note: repairNote,
                                        },
                                        setRepairProgress,
                                        uploadOpts
                                      );
                                  if (ok) {
                                    setRepairingSongId(null);
                                    setRepairMediaFile(null);
                                    setRepairCoverFile(null);
                                    setRepairCanvasFile(null);
                                    setRepairNote('');
                                    setRepairErrorMsg(null);
                                  } else {
                                    setRepairErrorMsg('Repair submission could not be confirmed. Click Submit again to retry safely.');
                                  }
                                } catch (repErr) {
                                  setRepairErrorMsg(
                                    ctrl.signal.aborted
                                      ? 'Repair upload canceled by user.'
                                      : repErr instanceof Error
                                      ? repErr.message
                                      : 'Repair upload failed. Please retry.'
                                  );
                                } finally {
                                  repairAbortRef.current = null;
                                  setSavingRepair(false);
                                }
                              }}
                              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              {savingRepair
                                ? `Saving (${repairProgress}%)...`
                                : isAdmin
                                ? 'Save Permanent Repairs Immediately'
                                : 'Submit Repair Changes for Admin Approval'}
                            </button>
                          );
                        })()}
                      </div>
                    )}

                    {song.status === 'rejected' && song.rejectionReason && (
                      <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
                        <span className="font-extrabold uppercase text-[10px] tracking-wider block mb-0.5">
                          Admin Rejection Reason
                        </span>
                        <span>{song.rejectionReason}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {artistTab === ArtistSectionTab.KARAOKE_LYRICS_STUDIO && (
        <KaraokeLyricsStudio mode="selector" artistUidOverride={effectiveArtist.uid} />
      )}

      {artistTab === ArtistSectionTab.UPLOAD_TRACK && (
        <section className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6">
          <SharedUploadPanel
            variant="studio"
            targetProfile={effectiveArtist}
            onSuccess={() => openArtistSection(ArtistSectionTab.MY_SONGS)}
            onRequestArtistUpgrade={() => openArtistSection(ArtistSectionTab.EDIT_PROFILE)}
          />
        </section>
      )}

      {artistTab === ArtistSectionTab.WALLET_PAYSTACK && (
        <section>
          <KfxWallet
            targetUserId={effectiveArtist.uid}
            targetUserName={effectiveArtist.stageName || effectiveArtist.displayName}
            initialAction={walletAction}
            actionTrigger={walletActionTrigger}
          />
        </section>
      )}

      {artistTab === ArtistSectionTab.ROYALTIES_EARNINGS && (
        <ArtistExternalRoyaltiesPanel artistId={effectiveArtist.uid} />
      )}

      {artistTab === ArtistSectionTab.DISTRIBUTION && (() => {
        const activeDistTrack =
          artistTracks.find((t) => t.id === selectedDistTrackId) || artistTracks[0] || null;
        const activeDistRecord = activeDistTrack
          ? distributionReleases.find((r) => r.trackId === activeDistTrack.id) || null
          : null;
        const ddexUrl = activeDistTrack
          ? resolveApiUrl(`/api/distribution/ddex/${activeDistTrack.id}.xml`)
          : '';
        const catalogFeedUrl = resolveApiUrl('/api/distribution/catalog.json');
        const rssFeedUrl = resolveApiUrl('/api/distribution/feed.xml');
        const isSubmitting = Boolean(
          activeDistTrack && submittingDistTrackId === activeDistTrack.id
        );
        const isSyncingLinks = Boolean(
          activeDistTrack && syncingDistTrackId === activeDistTrack.id
        );
        const liveCount = activeDistRecord
          ? activeDistRecord.platforms.filter((p) => p.status === 'live_verified').length
          : 0;

        const openDeliveriesForTrack = async (tid: string) => {
          setShowDeliveriesDrawer(true);
          setDeliveriesLoading(true);
          try {
            const headers = await getAuthHeadersForApi();
            const resp = await fetch(
              resolveApiUrl(`/api/distribution/deliveries?trackId=${encodeURIComponent(tid)}`),
              { headers }
            );
            const json = (await resp.json().catch(() => null)) as {
              ok?: boolean;
              deliveries?: DistributionDeliveryRecord[];
            } | null;
            setDeliveriesList(Array.isArray(json?.deliveries) ? json.deliveries : []);
          } catch {
            setDeliveriesList([]);
          } finally {
            setDeliveriesLoading(false);
          }
        };

        const statusBadge = (status?: DistributionPlatformStatus) => {
          switch (status) {
            case 'live_verified':
              return 'bg-[#1DB954]/20 border-[#1DB954]/45 text-[#15803D] dark:text-[#1DB954]';
            case 'api_submitted':
              return 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300';
            case 'submitted_to_aggregator':
              return 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-[#FFD000]';
            case 'takedown_requested':
            case 'taken_down':
            case 'action_required':
              return 'bg-rose-500/15 border-rose-500/40 text-rose-600 dark:text-rose-300';
            case 'queued_ddex':
              return 'bg-zinc-200 dark:bg-[#282828] border-zinc-300 dark:border-[#383838] text-zinc-700 dark:text-[#B3B3B3]';
            default:
              return 'bg-zinc-100 dark:bg-[#242424] border-zinc-200 dark:border-[#282828] text-zinc-500 dark:text-[#7A7A7A]';
          }
        };

        const statusLabel = (status?: DistributionPlatformStatus) => {
          switch (status) {
            case 'live_verified':
              return 'Live Verified';
            case 'api_submitted':
              return 'API Submitted';
            case 'submitted_to_aggregator':
              return 'Store Dispatch';
            case 'takedown_requested':
              return 'Takedown Requested';
            case 'taken_down':
              return 'Taken Down';
            case 'action_required':
              return 'Action Required';
            case 'queued_ddex':
              return 'Ready for Delivery';
            default:
              return 'Not Queued Yet';
          }
        };

        const hasAgreement = Boolean(agreementStatus?.hasAcceptedCurrentVersion);

        return (
          <section className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 space-y-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-[#282828]">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
                  <Globe className="w-4 h-4" />
                  <span>Global Store Distribution</span>
                </div>
                <h3 className="font-display text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
                  Syndicate Releases to Spotify, Apple Music, YouTube Music &amp; 13+ Platforms
                </h3>
                <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                  Requires signed Distribution Agreement v2026.1 (80% Artist / 20% KamweFlex net master split, artist keeps 100% copyright). Tracks use verified official or distributor-assigned ISRC/UPC codes—never fabricated identifiers.
                </p>
              </div>
              {activeDistRecord && (
                <div className="px-3.5 py-2 rounded-2xl bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-xs font-mono-num shrink-0">
                  <div className="font-extrabold text-[#15803D] dark:text-[#1DB954]">
                    {liveCount} / {activeDistRecord.platforms.length} Live Verified
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">
                    Status: {statusLabel(activeDistRecord.overallStatus)}
                  </div>
                </div>
              )}
            </div>

            {/* Distribution Agreement v2026.1 Governance Banner */}
            <div
              className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                hasAgreement
                  ? 'bg-[#1DB954]/10 border-[#1DB954]/35'
                  : 'bg-[#FFD000]/10 border-[#FFD000]/40'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {hasAgreement ? (
                  <ShieldCheck className="w-5 h-5 text-[#15803D] dark:text-[#1DB954] shrink-0 mt-0.5" />
                ) : (
                  <FileText className="w-5 h-5 text-[#D97706] dark:text-[#FFD000] shrink-0 mt-0.5" />
                )}
                <div className="space-y-0.5 text-xs">
                  <div className="font-extrabold text-zinc-900 dark:text-white">
                    {loadingAgreement
                      ? 'Checking Distribution Agreement v2026.1...'
                      : hasAgreement
                      ? `Distribution Agreement v${agreementStatus?.agreementVersion || '2026.1'} Active`
                      : 'Action Required: Review & Sign Distribution Agreement v2026.1'}
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-[#B3B3B3]">
                    {hasAgreement && agreementStatus?.contract
                      ? `Signed ${new Date(agreementStatus.contract.acceptedAtMs).toLocaleDateString()} • 80% Artist / 20% KamweFlex net external master royalties • Publishing excluded • You retain 100% copyright.`
                      : 'External DSP distribution requires digital acceptance of the 80/20 net master royalty split, copyright retention, and takedown terms.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAgreementModal(true)}
                className={`px-4 py-2 rounded-full text-xs font-extrabold cursor-pointer shrink-0 ${
                  hasAgreement
                    ? 'bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-zinc-800 dark:text-white'
                    : 'bg-[#FFD000] hover:bg-[#FFE047] text-[#050505]'
                }`}
              >
                {hasAgreement ? 'View Signed Contract' : 'Review & Sign Agreement'}
              </button>
            </div>

            {artistTracks.length === 0 ? (
              <div className="rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] p-8 text-center space-y-3">
                <p className="text-xs sm:text-sm font-bold text-zinc-700 dark:text-[#B3B3B3]">
                  Upload at least one track first to enroll it across 16 global music platforms.
                </p>
                <button
                  type="button"
                  onClick={() => openArtistSection(ArtistSectionTab.UPLOAD_TRACK)}
                  className="px-5 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer"
                >
                  Upload Track Now
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-5">
                    <label className="block text-xs font-bold mb-1.5 text-zinc-700 dark:text-[#B3B3B3]">
                      Select Release from Your Catalog
                    </label>
                    <select
                      value={activeDistTrack?.id || ''}
                      onChange={(e) => setSelectedDistTrackId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs sm:text-sm font-bold"
                    >
                      {artistTracks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} — {t.artistName} ({t.genre}) [{t.status}]
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-7 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!activeDistTrack || isSubmitting}
                      onClick={async () => {
                        if (!activeDistTrack) return;
                        if (!hasAgreement) {
                          setShowAgreementModal(true);
                          return;
                        }
                        setSubmittingDistTrackId(activeDistTrack.id);
                        try {
                          await distributeTrackGlobally(activeDistTrack.id, {
                            officialIsrc: distOfficialIsrc.trim() || undefined,
                            officialUpc: distOfficialUpc.trim() || undefined,
                          });
                        } finally {
                          setSubmittingDistTrackId(null);
                        }
                      }}
                      className="px-4 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-55"
                    >
                      <Globe className="w-4 h-4 shrink-0" />
                      <span>
                        {isSubmitting
                          ? 'Submitting Package...'
                          : activeDistRecord
                          ? 'Refresh 16+ Platform Dispatch'
                          : 'Distribute to 16+ Platforms'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!activeDistTrack || isSyncingLinks}
                      onClick={async () => {
                        if (!activeDistTrack) return;
                        setSyncingDistTrackId(activeDistTrack.id);
                        try {
                          await syncDistributionLinks(activeDistTrack.id);
                        } finally {
                          setSyncingDistTrackId(null);
                        }
                      }}
                      className="px-4 py-2.5 rounded-full bg-[#EAEAEA] hover:bg-[#E0E0E0] dark:bg-[#282828] dark:hover:bg-[#333333] border border-zinc-300 dark:border-[#383838] text-zinc-900 dark:text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-55"
                    >
                      <RefreshCw className={`w-4 h-4 text-[#15803D] dark:text-[#1DB954] shrink-0 ${isSyncingLinks ? 'animate-spin' : ''}`} />
                      <span>{isSyncingLinks ? 'Syncing...' : 'Sync Links (Read-Only)'}</span>
                    </button>

                    {activeDistTrack && activeDistRecord && (
                      <>
                        <button
                          type="button"
                          onClick={() => void openDeliveriesForTrack(activeDistTrack.id)}
                          className="px-3.5 py-2.5 rounded-full bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5 text-[#1DB954]" />
                          <span>Delivery History</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTakedownReason('');
                            setShowTakedownModal(true);
                          }}
                          className="px-3.5 py-2.5 rounded-full bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-rose-600 dark:text-rose-400 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Request Takedown</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Optional Official ISRC & UPC Override Inputs before Dispatch */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]">
                  <div>
                    <label className="block text-[11px] font-bold mb-1 text-zinc-600 dark:text-[#B3B3B3]">
                      Official ISRC Override (optional — leave blank for distributor assignment)
                    </label>
                    <input
                      type="text"
                      value={distOfficialIsrc}
                      onChange={(e) => setDistOfficialIsrc(e.target.value)}
                      placeholder="e.g. US-ABC-26-00001"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold mb-1 text-zinc-600 dark:text-[#B3B3B3]">
                      Official GS1 UPC/EAN Override (optional)
                    </label>
                    <input
                      type="text"
                      value={distOfficialUpc}
                      onChange={(e) => setDistOfficialUpc(e.target.value)}
                      placeholder="12-14 digit valid GS1 barcode"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-mono-num"
                    />
                  </div>
                </div>

                {activeDistRecord?.deliveryNote && (
                  <div className="px-3.5 py-2.5 rounded-2xl bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs text-zinc-700 dark:text-zinc-200 flex flex-wrap items-center justify-between gap-2">
                    <span>{activeDistRecord.deliveryNote}</span>
                    {activeDistRecord.takedownStatus && activeDistRecord.takedownStatus !== 'none' && (
                      <span className="px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-500 font-extrabold text-[10px] uppercase">
                        Takedown: {activeDistRecord.takedownStatus}
                      </span>
                    )}
                  </div>
                )}

                {/* ISRC / UPC / Feeds Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      <span>ISRC Code</span>
                      {activeDistRecord?.isrcSource && (
                        <span className="text-[9px] text-[#15803D] dark:text-[#1DB954]">
                          {activeDistRecord.isrcSource.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 font-mono-num text-sm font-extrabold text-zinc-900 dark:text-white">
                      {activeDistRecord?.isrc || 'PENDING-ASSIGNMENT'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      <span>UPC-A Barcode</span>
                      {activeDistRecord?.upcSource && (
                        <span className="text-[9px] text-[#15803D] dark:text-[#1DB954]">
                          {activeDistRecord.upcSource.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 font-mono-num text-sm font-extrabold text-zinc-900 dark:text-white">
                      {activeDistRecord?.upc || 'PENDING-UPC-ASSIGN'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3]">
                      Release &amp; Store Feeds
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] font-extrabold">
                      {activeDistTrack && isAdmin && (
                        <a
                          href={ddexUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#15803D] dark:text-[#1DB954] hover:underline inline-flex items-center gap-1"
                        >
                          <span>Release Package XML</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <a
                        href={catalogFeedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#15803D] dark:text-[#1DB954] hover:underline inline-flex items-center gap-1"
                      >
                        <span>JSON Catalog</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href={rssFeedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#15803D] dark:text-[#1DB954] hover:underline inline-flex items-center gap-1"
                      >
                        <span>RSS Feed</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>

                {/* 16-DSP Platform Matrix */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(activeDistRecord?.platforms ||
                    DEFAULT_DSP_PREVIEW_NAMES.map((d) => ({
                      platformId: d.id,
                      platformName: d.name,
                      status: undefined as DistributionPlatformStatus | undefined,
                      externalUrl: undefined as string | undefined,
                      note: 'Click "Distribute to 16+ Platforms" to enroll this track.',
                    }))
                  ).map((dsp) => {
                    const validUrl = isSafeHttpUrl(dsp.externalUrl);
                    return (
                      <div
                        key={dsp.platformId}
                        className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] flex flex-col justify-between gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-zinc-900 dark:text-white truncate">
                              {dsp.platformName}
                            </div>
                            {dsp.note && (
                              <p className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] mt-0.5 line-clamp-2">
                                {dsp.note}
                              </p>
                            )}
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold uppercase whitespace-nowrap shrink-0 ${statusBadge(
                              dsp.status
                            )}`}
                          >
                            {statusLabel(dsp.status)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-200/70 dark:border-[#282828]">
                          {validUrl ? (
                            <a
                              href={dsp.externalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline truncate max-w-[60%]"
                            >
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">Open Storefront Link</span>
                            </a>
                          ) : (
                            <span className="text-[11px] text-zinc-400 dark:text-[#7A7A7A]">
                              No public URL attached yet
                            </span>
                          )}

                          {activeDistTrack && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingManualPlatform({
                                  trackId: activeDistTrack.id,
                                  platformId: dsp.platformId,
                                  platformName: dsp.platformName,
                                  status: dsp.status || 'live_verified',
                                });
                                setManualPlatformUrl(validUrl ? String(dsp.externalUrl) : '');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EAEAEA] hover:bg-[#E0E0E0] dark:bg-[#282828] dark:hover:bg-[#333333] text-zinc-900 dark:text-white text-[11px] font-bold cursor-pointer shrink-0"
                            >
                              <Link2 className="w-3 h-3 text-[#15803D] dark:text-[#1DB954]" />
                              <span>{validUrl ? 'Edit Link' : 'Attach / Verify URL'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Distribution Agreement v2026.1 Acceptance Modal */}
            {showAgreementModal && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-[125] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                onClick={() => !acceptingAgreement && setShowAgreementModal(false)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                        KamweFlex Music Distribution Agreement (v{agreementStatus?.agreementVersion || '2026.1'})
                      </h4>
                      <p className="text-xs text-[#15803D] dark:text-[#1DB954] font-bold">
                        80% Artist / 20% KamweFlex Net Master Royalties • Artist Retains 100% Copyright
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => !acceptingAgreement && setShowAgreementModal(false)}
                      className="p-1.5 rounded-full bg-zinc-100 dark:bg-[#282828] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs text-zinc-700 dark:text-[#B3B3B3]">
                    {(agreementStatus?.clauses?.length
                      ? agreementStatus.clauses
                      : [
                          'Copyright Ownership: Artist retains 100% copyright and master ownership of the sound recordings.',
                          'Distribution Authorization: Non-exclusive worldwide authority to deliver your releases to streaming stores and collect external DSP master royalties.',
                          '80/20 Net Royalty Split: Artist receives 80% of actual net eligible master royalties reconciled; KamweFlex retains a 20% administration commission.',
                          'Publishing Excluded: Mechanical/composition publishing royalties (PROs/CMOs) are excluded unless separately contracted.',
                          'Rights Warranty & Takedown: Artist warrants 100% clearance of samples/features/artwork; takedowns honor partner DSP windows.',
                        ]
                    ).map((clause, idx) => (
                      <p key={idx} className="leading-relaxed">
                        <strong className="text-zinc-900 dark:text-white">{idx + 1}.</strong> {clause}
                      </p>
                    ))}
                  </div>

                  {hasAgreement ? (
                    <div className="p-3 rounded-2xl bg-[#1DB954]/15 border border-[#1DB954]/35 text-xs font-bold text-[#15803D] dark:text-[#1DB954]">
                      Accepted on{' '}
                      {agreementStatus?.contract?.acceptedAtIso ||
                        new Date(agreementStatus?.contract?.acceptedAtMs || Date.now()).toISOString()}
                    </div>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      {[
                        {
                          checked: agreeRetainCopyright,
                          onChange: setAgreeRetainCopyright,
                          label: 'I confirm I retain 100% copyright ownership and grant KamweFlex 80/20 external master distribution administration rights.',
                        },
                        {
                          checked: agreeExcludePublishing,
                          onChange: setAgreeExcludePublishing,
                          label: 'I acknowledge composition/publishing royalties (PROs/CMOs) are excluded unless separately contracted.',
                        },
                        {
                          checked: agreeWarrantRights,
                          onChange: setAgreeWarrantRights,
                          label: 'I warrant full legal rights and clearance for all audio, samples, features, and cover artwork.',
                        },
                        {
                          checked: agreeTakedownTerms,
                          onChange: setAgreeTakedownTerms,
                          label: 'I accept the KamweFlex takedown workflow and payout reconciliation policy.',
                        },
                      ].map((item, idx) => (
                        <label
                          key={idx}
                          className="flex items-start gap-2.5 p-2.5 rounded-xl bg-zinc-50 dark:bg-[#242424] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={item.checked}
                            onChange={(e) => item.onChange(e.target.checked)}
                            className="mt-0.5 accent-[#1DB954]"
                          />
                          <span className="text-zinc-800 dark:text-zinc-200">{item.label}</span>
                        </label>
                      ))}
                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowAgreementModal(false)}
                          className="px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#282828] text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={
                            acceptingAgreement ||
                            !agreeRetainCopyright ||
                            !agreeExcludePublishing ||
                            !agreeWarrantRights ||
                            !agreeTakedownTerms
                          }
                          onClick={async () => {
                            setAcceptingAgreement(true);
                            try {
                              const contract = await acceptDistributionAgreement({
                                retainsCopyrightOwnership: agreeRetainCopyright,
                                excludesPublishingRights: agreeExcludePublishing,
                                warrantsFullRights: agreeWarrantRights,
                                acknowledgesTakedownTerms: agreeTakedownTerms,
                              });
                              if (contract) {
                                const refreshed = await fetchDistributionAgreement();
                                if (refreshed) setAgreementStatus(refreshed);
                                setShowAgreementModal(false);
                              }
                            } finally {
                              setAcceptingAgreement(false);
                            }
                          }}
                          className="px-5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          {acceptingAgreement ? 'Signing...' : 'Accept & Sign Agreement'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Delivery History Drawer Modal */}
            {showDeliveriesDrawer && activeDistTrack && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-[125] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                onClick={() => setShowDeliveriesDrawer(false)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-display text-base font-extrabold text-zinc-900 dark:text-white">
                      Delivery History — {activeDistTrack.title}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setShowDeliveriesDrawer(false)}
                      className="p-1.5 rounded-full bg-zinc-100 dark:bg-[#282828] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {deliveriesLoading ? (
                    <p className="text-xs text-zinc-500">Loading delivery logs...</p>
                  ) : deliveriesList.length === 0 ? (
                    <p className="text-xs text-zinc-500">No delivery dispatches recorded for this track yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {deliveriesList.map((d) => (
                        <div
                          key={d.id}
                          className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold uppercase text-[#15803D] dark:text-[#1DB954]">
                              {d.eventType} • {d.status}
                            </span>
                            <span className="text-[10px] font-mono-num text-zinc-400">
                              {d.createdAtIso}
                            </span>
                          </div>
                          <p className="text-zinc-700 dark:text-[#B3B3B3]">{d.message}</p>
                          <div className="text-[10px] text-zinc-500">
                            Protocol: {d.protocol} • {d.distributorName}
                            {d.distributorRefId ? ` • Ref: ${d.distributorRefId}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Request Takedown Modal */}
            {showTakedownModal && activeDistTrack && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-[125] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                onClick={() => !submittingTakedown && setShowTakedownModal(false)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4 shadow-2xl"
                >
                  <div className="space-y-1">
                    <h4 className="font-display text-base font-extrabold text-rose-600 dark:text-rose-400">
                      Request External DSP Takedown
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                      Submit a formal takedown notice for <strong>{activeDistTrack.title}</strong>. KamweFlex administration will process removal across external DSPs.
                    </p>
                  </div>
                  <textarea
                    rows={3}
                    value={takedownReason}
                    onChange={(e) => setTakedownReason(e.target.value)}
                    placeholder="Reason for takedown (e.g., remastering, label transfer, licensing update)..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={submittingTakedown}
                      onClick={() => setShowTakedownModal(false)}
                      className="px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#282828] text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={submittingTakedown || takedownReason.trim().length < 5}
                      onClick={async () => {
                        setSubmittingTakedown(true);
                        try {
                          const res = await requestDistributionTakedown(
                            activeDistTrack.id,
                            takedownReason.trim()
                          );
                          if (res.ok) setShowTakedownModal(false);
                        } finally {
                          setSubmittingTakedown(false);
                        }
                      }}
                      className="px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {submittingTakedown ? 'Submitting...' : 'Submit Takedown Request'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {editingManualPlatform && (
              <div
                role="dialog"
                aria-modal="true"
                className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                onClick={() => !savingManualPlatformUrl && setEditingManualPlatform(null)}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4 shadow-2xl"
                >
                  <div className="space-y-1">
                    <h4 className="font-display text-base font-extrabold text-zinc-900 dark:text-white">
                      Attach Verified {editingManualPlatform.platformName} Link
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                      Paste the exact live release URL from {editingManualPlatform.platformName} (validated against official {editingManualPlatform.platformName} HTTPS domains). Leave empty to clear.
                    </p>
                  </div>
                  <input
                    type="url"
                    value={manualPlatformUrl}
                    onChange={(e) => setManualPlatformUrl(e.target.value)}
                    placeholder="https://open.spotify.com/track/..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs sm:text-sm"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingManualPlatformUrl}
                      onClick={() => setEditingManualPlatform(null)}
                      className="px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#282828] text-zinc-800 dark:text-white text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingManualPlatformUrl}
                      onClick={async () => {
                        setSavingManualPlatformUrl(true);
                        try {
                          const ok = await updateManualDistributionLink(
                            editingManualPlatform.trackId,
                            editingManualPlatform.platformId,
                            manualPlatformUrl,
                            'live_verified'
                          );
                          if (ok) {
                            setEditingManualPlatform(null);
                          }
                        } finally {
                          setSavingManualPlatformUrl(false);
                        }
                      }}
                      className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-55"
                    >
                      {savingManualPlatformUrl ? 'Validating & Saving...' : 'Save Verified Link'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        );
      })()}

      {artistTab === ArtistSectionTab.MESSAGES_NOTICES && (
        <section className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4">
          <div>
            <h3 className="font-display text-lg font-extrabold">Direct Secure Messaging with Admin &amp; Official Notices</h3>
            <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
              Real-time encrypted channel with Kamweflex Moderation &amp; Royalty Desk.
            </p>
          </div>

          <div className="rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/30 p-3.5 text-xs text-[#15803D] dark:text-[#1DB954]">
            <strong>Official Admin Notice:</strong> 1 KM Coin 🪙 = ₦1.00. Ensure your OPay or NUBAN bank account matches your legal verification name for instant payout clearance.
          </div>

          <div className="space-y-2.5 max-h-72 overflow-y-auto p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]">
            {artistMessages.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-[#B3B3B3] text-center py-6">
                Start a conversation with Admin regarding track approval, verification, or payouts.
              </p>
            ) : (
              artistMessages.map((m) => {
                const fromAdmin = m.senderRole === 'admin';
                return (
                  <div
                    key={m.id}
                    className={`p-3 rounded-2xl max-w-[85%] text-xs ${
                      fromAdmin
                        ? 'bg-[#FFD000]/15 border border-[#FFD000]/30 mr-auto'
                        : 'bg-[#1DB954]/15 border border-[#1DB954]/30 ml-auto'
                    }`}
                  >
                    <div className="font-extrabold text-[10px] uppercase mb-1 text-zinc-500 dark:text-[#B3B3B3]">
                      {fromAdmin ? `🛡️ ${m.senderName} (Admin)` : m.senderName}
                    </div>
                    <p className="text-zinc-900 dark:text-zinc-100 leading-relaxed">{m.body}</p>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!chatText.trim()) return;
              await sendDirectMessage(
                chatText,
                effectiveArtist.uid,
                effectiveArtist.stageName || effectiveArtist.displayName
              );
              setChatText('');
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Write a direct message to Kamweflex Admin..."
              className="flex-1 px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs sm:text-sm"
            />
            <button
              type="submit"
              className="px-5 py-3 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        </section>
      )}

      {artistTab === ArtistSectionTab.EDIT_PROFILE && (
        <section className="space-y-4">
          <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 space-y-4">
            <h3 className="font-display text-lg font-extrabold">Edit Artist Profile &amp; Avatar</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Stage / Artist Name</label>
                <input
                  type="text"
                  value={editStageName}
                  onChange={(e) => setEditStageName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Legal Full Name (For Payouts)</label>
                <input
                  type="text"
                  value={editLegalName}
                  onChange={(e) => setEditLegalName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Phone Number</label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="+234..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Country</label>
                <select
                  value={editCountry}
                  onChange={(e) => setEditCountry(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm font-semibold"
                >
                  {!COUNTRIES_LIST.includes(editCountry) && editCountry ? (
                    <option value={editCountry}>{editCountry}</option>
                  ) : null}
                  {COUNTRIES_LIST.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Primary Genre / Music Style</label>
                <select
                  value={editGenre}
                  onChange={(e) => setEditGenre(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm font-semibold"
                >
                  {MUSIC_STYLES_LIST.filter(
                    (s) => s.id !== 'All' && s.id !== 'Hit Music' && s.id !== 'Naija Hits'
                  ).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Artist Biography</label>
              <textarea
                rows={3}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs sm:text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={savingProfile}
                onClick={async () => {
                  setSavingProfile(true);
                  try {
                    await updateMyProfile(
                      {
                        displayName: editStageName.trim() || effectiveArtist.displayName,
                        stageName: editStageName.trim() || effectiveArtist.displayName,
                        country: editCountry,
                        genre: editGenre,
                        bio: editBio,
                      },
                      {
                        legalName: editLegalName,
                        phone: editPhone,
                      }
                    );
                  } finally {
                    setSavingProfile(false);
                  }
                }}
                className="px-5 py-3 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
              </button>

              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="px-5 py-3 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#282828] font-bold text-xs sm:text-sm cursor-pointer"
              >
                Upload New Avatar Photo
              </button>
            </div>
          </div>

          {/* Reset / Change Password Under User Profile */}
          {!isInspectingOtherArtist && (
            <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#15803D] dark:text-[#1DB954]" />
                  <div>
                    <h4 className="font-display text-base font-extrabold text-zinc-900 dark:text-white">
                      Reset or Change Account Password
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                      Set a new password immediately or send a password recovery link to {firebaseUser.email || 'your email'}.
                    </p>
                  </div>
                </div>
                {firebaseUser.email && (
                  <button
                    type="button"
                    onClick={() => void requestPasswordReset(firebaseUser.email || '')}
                    className="px-3.5 py-2 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/35 text-[#15803D] dark:text-[#1DB954] text-xs font-extrabold cursor-pointer"
                  >
                    Send Password Reset Link to Email
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">New Password (min 6 chars)</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      minLength={6}
                      value={newAccountPassword}
                      onChange={(e) => setNewAccountPassword(e.target.value)}
                      placeholder="Enter new password"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Confirm New Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      minLength={6}
                      value={confirmAccountPassword}
                      onChange={(e) => setConfirmAccountPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={savingNewPassword}
                onClick={async () => {
                  if (newAccountPassword.length < 6) {
                    pushToast('Please enter a new password of at least 6 characters.', 'warning');
                    return;
                  }
                  if (newAccountPassword !== confirmAccountPassword) {
                    pushToast('New password and confirmation password do not match.', 'warning');
                    return;
                  }
                  setSavingNewPassword(true);
                  try {
                    const ok = await changeAccountPassword(newAccountPassword);
                    if (ok) {
                      setNewAccountPassword('');
                      setConfirmAccountPassword('');
                    }
                  } finally {
                    setSavingNewPassword(false);
                  }
                }}
                className="px-5 py-3 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
              >
                {savingNewPassword ? 'Updating Password...' : 'Update Account Password'}
              </button>
            </div>
          )}

          {/* Submit Artist Upload & Deposit Activation Request to Admin */}
          <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-base font-extrabold text-[#D97706] dark:text-[#FFD000]">
                Request Upload &amp; Deposit Activation from Admin
              </h4>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFD000]/20 text-[#B45309] dark:text-[#FFD000] text-[10px] font-extrabold uppercase">
                Status: {effectiveArtist.artistActivationStatus || 'none'}
              </span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-[#B3B3B3]">
              Submit or re-submit your artist profile activation request to Admin so your catalog uploads and Paystack deposits are verified.
            </p>
            <textarea
              rows={2}
              value={activationNote}
              onChange={(e) => setActivationNote(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs"
            />
            <button
              type="button"
              onClick={() =>
                submitArtistActivationRequest({
                  stageName: editStageName || effectiveArtist.displayName,
                  legalName: editLegalName || effectiveArtist.displayName,
                  email: firebaseUser.email || 'artist@kamweflex.com',
                  phone: editPhone,
                  country: editCountry,
                  genre: editGenre,
                  note: activationNote,
                })
              }
              className="w-full py-3 rounded-full bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505] font-extrabold text-xs sm:text-sm cursor-pointer"
            >
              Submit / Re-Submit Activation Request to Admin
            </button>
          </div>
        </section>
      )}
      </div>
    </main>
  );
};

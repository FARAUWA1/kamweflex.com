import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Award,
  Ban,
  BarChart3,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Database,
  Download,
  Edit3,
  ExternalLink,
  FileAudio,
  Flag,
  FolderSearch,
  Gauge,
  Gift,
  Globe,
  Headphones,
  Landmark,
  Lock,
  Megaphone,
  MessageSquare,
  Music,
  Palette,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Smartphone,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  UploadProgressDetail,
  getFirebaseAuthHeaders,
  resolvePlayableMediaUrl,
  testFirestoreConnection,
} from '../firebase';
import { UploadProgressPanel } from './UploadProgressPanel';
import { ResilientImage } from './ResilientImage';
import { MUSIC_STYLES_LIST } from '../constants/seedData';
import { extractItemEpochMs, usePlatform } from '../context/PlatformContext';
import { resolveApiUrl } from '../utils/apiUrl';
import {
  AdminApkServerInfo,
  AndroidApkServerInfo,
  downloadAdminOnlyApkDetailed,
  downloadAndroidApkFile,
  fetchAdminApkInfo,
  fetchAndroidApkInfo,
  formatApkSizeMb,
  isExplicitExternalApkUrl,
  isLocalApkPath,
  isRunningInsideIframe,
  resolveDashboardApkUrl,
} from '../utils/apkDownload';
import { useRegisterBackOverlay } from '../utils/backNavigation';
import {
  AccountStatus,
  ActivePageView,
  AdminAlert,
  AdminSectionTab,
  FreeUploadPolicyMode,
  GiftAnimationStyle,
  GiftCatalogItem,
  GiftCategory,
  MasterControls,
  MediaRepairRequest,
  Track,
  TransactionRecord,
  UserNotificationCategory,
  UserPublicProfile,
  UserRole,
  formatNairaFromCoins,
  getSafeNairaRate,
} from '../types';
import {
  KAMWEFLEX_DEFAULT_GIFTS,
  KamweflexGiftSvg,
  resolveGiftVisualKey,
} from './LiveGiftVisuals';

const AdminThemeBrandingPanel = lazy(() =>
  import('./AdminThemeBrandingPanel').then((m) => ({ default: m.AdminThemeBrandingPanel }))
);
const AdminToastControlPanel = lazy(() =>
  import('./AdminToastControlPanel').then((m) => ({ default: m.AdminToastControlPanel }))
);
const AdminKaraokeControlPanel = lazy(() =>
  import('./AdminKaraokeControlPanel').then((m) => ({ default: m.AdminKaraokeControlPanel }))
);
const AdminAnnouncementBannerPanel = lazy(() =>
  import('./AdminAnnouncementBannerPanel').then((m) => ({
    default: m.AdminAnnouncementBannerPanel,
  }))
);
const AdminCoverArtStudio = lazy(() =>
  import('./AdminCoverArtStudio').then((m) => ({ default: m.AdminCoverArtStudio }))
);
const AdminDocsManagerPanel = lazy(() =>
  import('./AdminDocsManagerPanel').then((m) => ({ default: m.AdminDocsManagerPanel }))
);
const AdminStorageHealthPanel = lazy(() =>
  import('./AdminStorageHealthPanel').then((m) => ({ default: m.AdminStorageHealthPanel }))
);
const AdminPerformanceCenter = lazy(() =>
  import('./AdminPerformanceCenter').then((m) => ({ default: m.AdminPerformanceCenter }))
);
const AdminDistributionRoyaltyPanel = lazy(() =>
  import('./AdminDistributionRoyaltyPanel').then((m) => ({
    default: m.AdminDistributionRoyaltyPanel,
  }))
);

const AdminSubPanelFallback: React.FC = () => (
  <div className="kf-surface rounded-3xl p-8 border border-zinc-200 dark:border-[#282828] flex items-center justify-center">
    <div className="inline-flex items-center gap-2.5 text-xs font-bold text-zinc-500 dark:text-[#B3B3B3]">
      <span className="w-4 h-4 rounded-full border-2 border-[#1DB954] border-t-transparent animate-spin" />
      <span>Loading studio panel...</span>
    </div>
  </div>
);

interface UploadedServerFile {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  uploadedAt: string;
}

type AdminNavCategory = 'all' | 'overview' | 'catalog' | 'users' | 'economy';

const ADMIN_NAV_GROUPS: Array<{
  id: AdminNavCategory;
  label: string;
}> = [
  { id: 'all', label: 'All Sections' },
  { id: 'overview', label: 'Overview & Logs' },
  { id: 'catalog', label: 'Catalog & Media' },
  { id: 'users', label: 'Users & Creators' },
  { id: 'economy', label: 'Economy & Platform' },
];

const ADMIN_TABS: Array<{
  id: AdminSectionTab;
  label: string;
  shortLabel: string;
  category: Exclude<AdminNavCategory, 'all'>;
  icon: React.ReactNode;
}> = [
  { id: AdminSectionTab.ANALYTICS, label: 'Analytics', shortLabel: 'Analytics', category: 'overview', icon: <BarChart3 className="w-4 h-4" /> },
  { id: AdminSectionTab.PERFORMANCE_OPTIMIZATION, label: 'Performance Optimization Center', shortLabel: 'Performance', category: 'overview', icon: <Gauge className="w-4 h-4 text-cyan-400" /> },
  { id: AdminSectionTab.DOCUMENTATION_MANAGER, label: 'Documentation & AI Index', shortLabel: 'Docs & AI', category: 'overview', icon: <BookOpen className="w-4 h-4 text-[#1DB954]" /> },
  { id: AdminSectionTab.AUDIT_LOGS, label: 'Audit Logs', shortLabel: 'Audit Logs', category: 'overview', icon: <Activity className="w-4 h-4" /> },
  { id: AdminSectionTab.APPROVAL_MODERATION, label: 'Approval & Moderation', shortLabel: 'Approvals', category: 'catalog', icon: <CheckCircle2 className="w-4 h-4" /> },
  { id: AdminSectionTab.COVER_ART_STUDIO, label: 'Cover Art Studio', shortLabel: 'Cover Studio', category: 'catalog', icon: <Palette className="w-4 h-4 text-orange-400" /> },
  { id: AdminSectionTab.LYRICS_REVIEW, label: 'Karaoke Control Panel', shortLabel: 'Karaoke Control', category: 'catalog', icon: <Music className="w-4 h-4" /> },
  { id: AdminSectionTab.REPAIR_MEDIA, label: 'Repair Media', shortLabel: 'Repair Media', category: 'catalog', icon: <Upload className="w-4 h-4" /> },
  { id: AdminSectionTab.MUSIC_MODERATION_SUSPENSION, label: 'Music Moderation & Suspension', shortLabel: 'Suspensions', category: 'catalog', icon: <Ban className="w-4 h-4" /> },
  { id: AdminSectionTab.SEARCH_DELETE_FILE, label: 'Cloud Storage & Migration', shortLabel: 'Cloud Storage', category: 'catalog', icon: <FolderSearch className="w-4 h-4" /> },
  { id: AdminSectionTab.ONLINE_USERS, label: 'Online Users Live', shortLabel: 'Online Users', category: 'users', icon: <Activity className="w-4 h-4" /> },
  { id: AdminSectionTab.ALL_USERS, label: 'All User Accounts', shortLabel: 'All Users', category: 'users', icon: <Users className="w-4 h-4" /> },
  { id: AdminSectionTab.APPROVED_ARTISTS, label: 'Approved Artists List', shortLabel: 'Approved Artists', category: 'users', icon: <UserCheck className="w-4 h-4" /> },
  { id: AdminSectionTab.ARTISTS_VERIFICATIONS, label: 'Artists & Verifications', shortLabel: 'Payouts & Verify', category: 'users', icon: <Award className="w-4 h-4" /> },
  { id: AdminSectionTab.TEAM_ADMINS, label: 'Team & Admins', shortLabel: 'Team & Admins', category: 'users', icon: <Shield className="w-4 h-4" /> },
  { id: AdminSectionTab.COIN_ECONOMY, label: 'KM Coin & Economy', shortLabel: 'KM Coin Economy', category: 'economy', icon: <Coins className="w-4 h-4" /> },
  { id: AdminSectionTab.MASTER_CONTROLS, label: 'Master Controls', shortLabel: 'Master Controls', category: 'economy', icon: <Sliders className="w-4 h-4" /> },
  { id: AdminSectionTab.TOAST_POPUP_CONTROL, label: 'Toast Pop-up Notification Control', shortLabel: 'Toast Pop-ups', category: 'economy', icon: <Bell className="w-4 h-4" /> },
  { id: AdminSectionTab.THEME_BRANDING, label: 'Theme & Branding', shortLabel: 'Theme & Brand', category: 'economy', icon: <Palette className="w-4 h-4" /> },
  { id: AdminSectionTab.TOP_ANNOUNCEMENT_BANNER, label: 'Top Announcement Banner', shortLabel: 'Announcement', category: 'economy', icon: <Megaphone className="w-4 h-4" /> },
  { id: AdminSectionTab.DISTRIBUTION_ROYALTIES, label: 'Distribution & Royalties (80/20)', shortLabel: 'Dist & Royalties', category: 'economy', icon: <Globe className="w-4 h-4 text-[#1DB954]" /> },
];

const MASTER_CONTROL_META: Array<{
  key: keyof MasterControls;
  title: string;
  description: string;
}> = [
  {
    key: 'allowArtistMusicUpload',
    title: '1. Allow Artist Music Upload',
    description: 'Controls whether verified artists can upload new MP3 masters and cover artwork.',
  },
  {
    key: 'allowArtistPaystackDeposit',
    title: '2. Allow Artist Paystack Deposit',
    description: 'Enables KM Coin wallet funding via Paystack NGN checkout across artist accounts.',
  },
  {
    key: 'allowArtistProfileEditing',
    title: '3. Allow Artist Profile & Avatar Editing',
    description: 'Allows artists to update stage names, bios, payout bank records, and avatars.',
  },
  {
    key: 'allowArtistDirectMessaging',
    title: '4. Allow Artist Direct Messaging Admin',
    description: 'Permits real-time encrypted messaging from Artist Dashboards to Admin Support.',
  },
  {
    key: 'allowArtistBankWithdrawals',
    title: '5. Allow Artist Bank Withdrawals',
    description: 'Allows artists to request KM Coin to NGN bank payouts using the active KM Coin to Naira rate.',
  },
  {
    key: 'allowArtistSupportRequests',
    title: '6. Allow Artist Activation / Support Requests',
    description: 'Lets listeners submit verified artist portal activation applications.',
  },
  {
    key: 'allowFreeGuestDownload',
    title: '7. Allow Free Guest Download',
    description: 'Permits unauthenticated visitors to download 320kbps MP3 tracks directly.',
  },
];

export interface AdminDashboardProps {
  adminOnlyMode?: boolean;
  onAdminSignOut?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminOnlyMode = false,
  onAdminSignOut,
}) => {
  const {
    firebaseUser,
    authReady,
    isAdmin,
    isSuperAdmin,
    currentProfile,
    adminScopes,
    setActivePage,
    adminTab,
    setAdminTab,
    tracks,
    users,
    transactions,
    verificationRequests,
    messages,
    alerts,
    auditLogs,
    teamAdmins,
    masterControls,
    coinEconomy,
    songLyricsMap,
    distributionReleases,
    presence,
    onlineUsers,
    wsConnected,
    currentTrack,
    isPlaying,
    currentVideo,
    isVideoPlaying,
    playTrack,
    togglePlayPause,
    playVideo,
    toggleVideoPlayPause,
    moderateTrack,
    deleteTrackPermanently,
    repairTrackMedia,
    repairTrackStyle,
    mediaRepairRequests,
    focusedRepairRequestId,
    setFocusedRepairRequestId,
    setFocusedLyricsReviewSongId,
    reviewMediaRepairRequest,
    toggleMasterControl,
    saveAndroidApkSettings,
    saveCoinEconomySettings,
    liveBroadcasts,
    broadcastReports,
    updateBroadcastReportStatus,
    giftCatalog,
    adminSaveGiftCatalogItem,
    adminDeleteGiftCatalogItem,
    adminEndLiveBroadcast,
    reviewVerificationRequest,
    reviewTransaction,
    revokeArtistAccess,
    adminManageUser,
    adminSetUserUploadPrivileges,
    adminAdjustOrGiftUserCoins,
    adminDeleteUser,
    adminDeleteVerificationRequest,
    adminDeleteMediaRepairRequest,
    adminExecuteOnlineUsersAction,
    addTeamAdmin,
    revokeTeamAdmin,
    syncTeamAdminPermissionsNow,
    markAlertRead,
    markSelectedAlertsRead,
    deleteAdminAlerts,
    markAllAlertsRead,
    showAdminAlertsModal,
    setShowAdminAlertsModal,
    openArtistDashboard,
    setPublicArtistModalProfile,
    sendDirectMessage,
    sendAdminBroadcastNotification,
    requestConfirmation,
    pushToast,
  } = usePlatform();

  const tabBarRef = useRef<HTMLDivElement | null>(null);
  const adminContentSectionRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const handleSelectAdminTab = (targetTab: AdminSectionTab) => {
    setAdminTab(targetTab);
    const btn = tabButtonRefs.current[targetTab];
    if (btn && tabBarRef.current) {
      const rail = tabBarRef.current;
      const btnRect = btn.getBoundingClientRect();
      const railRect = rail.getBoundingClientRect();
      const scrollLeftTarget =
        rail.scrollLeft + (btnRect.left - railRect.left) - railRect.width / 2 + btnRect.width / 2;
      rail.scrollTo({ left: scrollLeftTarget, behavior: 'smooth' });
    }
    window.setTimeout(() => {
      if (adminContentSectionRef.current) {
        const yOffset = -90;
        const y =
          adminContentSectionRef.current.getBoundingClientRect().top + window.pageYOffset + yOffset;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      }
    }, 50);
  };
  const [adminNavCategory, setAdminNavCategory] = useState<AdminNavCategory>('all');
  const [adminSectionSearch, setAdminSectionSearch] = useState('');

  // Suspension panel states
  const [suspensionFilter, setSuspensionFilter] = useState<'all' | 'suspended' | 'flagged'>('all');
  const [suspensionQuery, setSuspensionQuery] = useState('');

  // Approval moderation filter — defaults to 'pending' (Unapproved Queue) so approved tracks disappear immediately
  const [approvalFilter, setApprovalFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [rejectingTrack, setRejectingTrack] = useState<Track | null>(null);
  const [trackRejectReason, setTrackRejectReason] = useState(
    'Audio bitrate is below 320kbps or release metadata/cover artwork is incomplete.'
  );
  const [selectedCoverStudioTrackId, setSelectedCoverStudioTrackId] = useState<string | null>(null);
  const [adminRepairTrackId, setAdminRepairTrackId] = useState<string | null>(null);
  const [adminRepairMediaFile, setAdminRepairMediaFile] = useState<File | null>(null);
  const [adminRepairCoverFile, setAdminRepairCoverFile] = useState<File | null>(null);
  const [adminRepairCoverPreview, setAdminRepairCoverPreview] = useState<string | null>(null);
  const [adminRepairTitle, setAdminRepairTitle] = useState('');
  const [adminRepairArtistName, setAdminRepairArtistName] = useState('');
  const [adminRepairFeaturing, setAdminRepairFeaturing] = useState('');
  const [adminRepairProducer, setAdminRepairProducer] = useState('');
  const [adminRepairAlbum, setAdminRepairAlbum] = useState('');
  const [adminRepairProgress, setAdminRepairProgress] = useState(0);
  const [adminRepairDetail, setAdminRepairDetail] = useState<UploadProgressDetail | null>(null);
  const [adminRepairError, setAdminRepairError] = useState<string | null>(null);
  const [savingAdminRepair, setSavingAdminRepair] = useState(false);
  const adminRepairAbortRef = useRef<AbortController | null>(null);
  const [repairSearchQuery, setRepairSearchQuery] = useState('');
  const [repairFilterMode, setRepairFilterMode] = useState<'all' | 'legacy'>('all');
  const [adminStyleDrafts, setAdminStyleDrafts] = useState<Record<string, string>>({});
  const [savingAdminStyleId, setSavingAdminStyleId] = useState<string | null>(null);

  useEffect(() => {
    if (!adminRepairCoverFile) {
      setAdminRepairCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(adminRepairCoverFile);
    setAdminRepairCoverPreview(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [adminRepairCoverFile]);

  const openAdminRepairForm = (track: Track) => {
    setAdminRepairTrackId(track.id);
    setAdminRepairMediaFile(null);
    setAdminRepairCoverFile(null);
    setAdminRepairTitle(track.title || '');
    setAdminRepairArtistName(track.artistName || '');
    setAdminRepairFeaturing(track.featuring || '');
    setAdminRepairProducer(track.producer || '');
    setAdminRepairAlbum(track.album || '');
    setAdminRepairProgress(0);
    setAdminRepairDetail(null);
    setAdminRepairError(null);
  };

  const closeAdminRepairForm = () => {
    setAdminRepairTrackId(null);
    setAdminRepairMediaFile(null);
    setAdminRepairCoverFile(null);
    setAdminRepairTitle('');
    setAdminRepairArtistName('');
    setAdminRepairFeaturing('');
    setAdminRepairProducer('');
    setAdminRepairAlbum('');
    setAdminRepairProgress(0);
    setAdminRepairDetail(null);
    setAdminRepairError(null);
  };

  // Android & Web Push Notification Broadcast Studio states
  const [pushCategory, setPushCategory] = useState<UserNotificationCategory>('new_release');
  const [pushTitle, setPushTitle] = useState('');
  const [pushBody, setPushBody] = useState('');
  const [pushImageUrl, setPushImageUrl] = useState('');
  const [pushDeepLinkPage, setPushDeepLinkPage] = useState<ActivePageView>(ActivePageView.HOME);
  const [pushTrackId, setPushTrackId] = useState('');
  const [sendingPushBroadcast, setSendingPushBroadcast] = useState(false);
  const [apkUrlInput, setApkUrlInput] = useState('/kamweflex.apk');
  const [apkVersionInput, setApkVersionInput] = useState('2.5.5');
  const [savingApkSettings, setSavingApkSettings] = useState(false);
  const [uploadingApkBinary, setUploadingApkBinary] = useState(false);
  const [liveApkInfo, setLiveApkInfo] = useState<AndroidApkServerInfo | null>(null);
  const [liveAdminApkInfo, setLiveAdminApkInfo] = useState<AdminApkServerInfo | null>(null);
  const [downloadingAdminApk, setDownloadingAdminApk] = useState(false);
  const [uploadingAdminApkBinary, setUploadingAdminApkBinary] = useState(false);

  useEffect(() => {
    setApkUrlInput(masterControls.androidApkUrl || '/kamweflex.apk');
    setApkVersionInput(masterControls.androidApkVersion || '2.5.5');
  }, [masterControls.androidApkUrl, masterControls.androidApkVersion]);

  useEffect(() => {
    let active = true;
    fetchAndroidApkInfo()
      .then((data) => {
        if (active && data) setLiveApkInfo(data);
      })
      .catch(() => undefined);
    if (isAdmin) {
      fetchAdminApkInfo(getFirebaseAuthHeaders)
        .then((data) => {
          if (active && data) setLiveAdminApkInfo(data);
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const handleDownloadAdminOnlyApk = async () => {
    if (!isAdmin || downloadingAdminApk) return;
    setDownloadingAdminApk(true);
    pushToast('Verifying administrator session & preparing Kamweflex-Admin.apk...', 'info');
    try {
      const result = await downloadAdminOnlyApkDetailed(getFirebaseAuthHeaders, 'Kamweflex-Admin.apk');
      if (result.outcome === 'downloaded') {
        pushToast('Downloading Kamweflex-Admin.apk (Admins Only)!', 'success');
      } else if (result.outcome === 'unauthorized') {
        pushToast(
          result.message || 'Administrator verification required to download Kamweflex-Admin.apk.',
          'error'
        );
      } else if (result.outcome === 'not_built') {
        pushToast(
          result.message ||
            'Kamweflex-Admin.apk is waiting for GitHub Actions compilation (or upload .apk below in Master Controls).',
          'warning'
        );
      } else {
        pushToast(result.message || 'Could not download Kamweflex-Admin.apk right now.', 'error');
      }
    } finally {
      setDownloadingAdminApk(false);
    }
  };

  // Artist Media Repair Approval Queue states (Review proposed files + optional KM Coin deduction)
  const [repairQueueView, setRepairQueueView] = useState<'pending' | 'history'>('pending');
  const [repairCoinInputs, setRepairCoinInputs] = useState<Record<string, string>>({});
  const [repairRejectReasons, setRepairRejectReasons] = useState<Record<string, string>>({});
  const [processingRepairReqId, setProcessingRepairReqId] = useState<string | null>(null);
  const [resolvedRepairUrls, setResolvedRepairUrls] = useState<
    Record<string, { proposedMedia?: string; proposedCover?: string; currentMedia?: string }>
  >({});

  const pendingRepairRequests = useMemo(
    () => mediaRepairRequests.filter((r) => r.status === 'pending'),
    [mediaRepairRequests]
  );
  const reviewedRepairRequests = useMemo(
    () => mediaRepairRequests.filter((r) => r.status !== 'pending'),
    [mediaRepairRequests]
  );

  useEffect(() => {
    if (adminTab !== AdminSectionTab.REPAIR_MEDIA || mediaRepairRequests.length === 0) return;
    let cancelled = false;
    (async () => {
      const updates: Record<
        string,
        { proposedMedia?: string; proposedCover?: string; currentMedia?: string }
      > = {};
      for (const req of mediaRepairRequests.slice(0, 25)) {
        const [propMedia, propCover, curMedia] = await Promise.all([
          req.proposedMediaUrl || req.proposedStoragePath
            ? resolvePlayableMediaUrl(req.proposedMediaUrl, req.proposedStoragePath)
            : Promise.resolve(''),
          req.proposedCoverUrl || req.proposedCoverStoragePath
            ? resolvePlayableMediaUrl(req.proposedCoverUrl, req.proposedCoverStoragePath)
            : Promise.resolve(''),
          req.currentMediaUrl ? resolvePlayableMediaUrl(req.currentMediaUrl) : Promise.resolve(''),
        ]);
        updates[req.id] = {
          proposedMedia: propMedia || req.proposedMediaUrl,
          proposedCover: propCover || req.proposedCoverUrl,
          currentMedia: curMedia || req.currentMediaUrl,
        };
      }
      if (!cancelled) {
        setResolvedRepairUrls((prev) => ({ ...prev, ...updates }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [adminTab, mediaRepairRequests]);

  useEffect(() => {
    if (!focusedRepairRequestId || adminTab !== AdminSectionTab.REPAIR_MEDIA) return;
    const matched = mediaRepairRequests.find((r) => r.id === focusedRepairRequestId);
    if (matched) {
      setRepairQueueView(matched.status === 'pending' ? 'pending' : 'history');
    }
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`repair-req-${focusedRepairRequestId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [focusedRepairRequestId, adminTab, mediaRepairRequests]);

  // Paystack withdrawal authentication & decline states
  const [processingTxId, setProcessingTxId] = useState<string | null>(null);
  const [rejectingTx, setRejectingTx] = useState<TransactionRecord | null>(null);
  const [txRejectReason, setTxRejectReason] = useState(
    'Bank account number and account holder name could not be matched on Paystack.'
  );

  // Search & Delete File states
  const [fileSearchQuery, setFileSearchQuery] = useState('');
  const [serverFiles, setServerFiles] = useState<UploadedServerFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);

  // User accounts management & Admin Gift/Edit Coins states
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'listener' | 'artist' | 'admin'>('all');
  const [editingUser, setEditingUser] = useState<UserPublicProfile | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editStageName, setEditStageName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('listener');
  const [editStatus, setEditStatus] = useState<AccountStatus>('active');
  const [editCoins, setEditCoins] = useState<number>(0);
  const [editRank, setEditRank] = useState<number>(1);
  const [editFreeUploadAllowed, setEditFreeUploadAllowed] = useState<boolean>(false);
  const [editFreePremiumUpload, setEditFreePremiumUpload] = useState<boolean>(false);
  const [editFreePremiumSlots, setEditFreePremiumSlots] = useState<number>(0);

  // Multi-Selection State across Admin Tasks (Notifications, Music, Files, Verifications, Transactions, Users, Online Users)
  const [selectedAlertIds, setSelectedAlertIds] = useState<string[]>([]);
  const [viewingAdminAlert, setViewingAdminAlert] = useState<AdminAlert | null>(null);
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const [selectedServerFileIds, setSelectedServerFileIds] = useState<string[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedVerificationIds, setSelectedVerificationIds] = useState<string[]>([]);
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
  const [selectedOnlineClientIds, setSelectedOnlineClientIds] = useState<string[]>([]);
  const [onlineUsersSearch, setOnlineUsersSearch] = useState<string>('');
  const [onlineUsersFilter, setOnlineUsersFilter] = useState<'all' | 'signed_in' | 'in_call'>('all');
  const [onlineDirectNoticeTitle, setOnlineDirectNoticeTitle] = useState<string>('Kamweflex Admin Notice');
  const [onlineDirectNoticeText, setOnlineDirectNoticeText] = useState<string>('');
  const [sendingOnlineAction, setSendingOnlineAction] = useState<boolean>(false);

  useEffect(() => {
    // Only scroll to top on initial component mount
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);
  const [runningBulkAction, setRunningBulkAction] = useState<boolean>(false);

  const toggleSelectionId = (
    id: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllIds = (
    allIds: string[],
    currentSelected: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    const allIn = allIds.length > 0 && allIds.every((id) => currentSelected.includes(id));
    if (allIn) {
      const removeSet = new Set(allIds);
      setter((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setter((prev) => Array.from(new Set([...prev, ...allIds])));
    }
  };

  const [coinGiftTargetUser, setCoinGiftTargetUser] = useState<UserPublicProfile | null>(null);
  const [coinGiftMode, setCoinGiftMode] = useState<'gift' | 'set'>('gift');
  const [coinGiftCoinType, setCoinGiftCoinType] = useState<'withdrawable' | 'non_withdrawable'>('withdrawable');
  const [coinGiftAmount, setCoinGiftAmount] = useState<string>('500');
  const [coinGiftNote, setCoinGiftNote] = useState<string>(
    'Free KM Coin reward from Kamweflex Admin!'
  );
  const [submittingCoinGift, setSubmittingCoinGift] = useState<boolean>(false);

  // Virtual Gift Catalog CRUD states (shown inside COIN_ECONOMY)
  const [editingGiftId, setEditingGiftId] = useState<string | null>(null);
  const [giftName, setGiftName] = useState<string>('');
  const [giftEmoji, setGiftEmoji] = useState<string>('🎁');
  const [giftCategory, setGiftCategory] = useState<GiftCategory>('Popular');
  const [giftPriceCoins, setGiftPriceCoins] = useState<string>('25');
  const [giftAnimStyle, setGiftAnimStyle] = useState<GiftAnimationStyle>('sparkle');
  const [giftDescription, setGiftDescription] = useState<string>('');
  const [giftEnabled, setGiftEnabled] = useState<boolean>(true);
  const [savingGiftItem, setSavingGiftItem] = useState<boolean>(false);
  const [restoringDefaultGifts, setRestoringDefaultGifts] = useState<boolean>(false);

  // KM Coin Economy, Two-Way Coin<->Naira Conversion & Free Upload Policy form states
  const [econCoinUnit, setEconCoinUnit] = useState<string>(
    String(coinEconomy.coinUnitAmount ?? 1)
  );
  const [econNairaUnit, setEconNairaUnit] = useState<string>(
    String(coinEconomy.nairaUnitAmount ?? coinEconomy.nairaPerCoin ?? 1)
  );
  const [econNairaPerCoin, setEconNairaPerCoin] = useState<string>(
    String(coinEconomy.nairaPerCoin)
  );
  const [calcCoinsInput, setCalcCoinsInput] = useState<string>('1000');
  const [calcNairaInput, setCalcNairaInput] = useState<string>(
    String(Math.round(1000 * getSafeNairaRate(coinEconomy.nairaPerCoin) * 100) / 100)
  );
  const [coinSectionUserSearch, setCoinSectionUserSearch] = useState<string>('');
  const [coinSectionTxFilter, setCoinSectionTxFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [econFreeUploadMode, setEconFreeUploadMode] = useState<FreeUploadPolicyMode>(
    coinEconomy.freeUploadMode
  );
  const [econStandardUploadFee, setEconStandardUploadFee] = useState<string>(
    String(coinEconomy.standardUploadFeeCoins)
  );
  const [econStandardVideoUploadFee, setEconStandardVideoUploadFee] = useState<string>(
    String(coinEconomy.standardVideoUploadFeeCoins)
  );
  const [econFreeEarn, setEconFreeEarn] = useState<string>(
    String(coinEconomy.freeStreamArtistEarnCoins)
  );
  const [econFreeVideoEarn, setEconFreeVideoEarn] = useState<string>(
    String(coinEconomy.freeVideoStreamArtistEarnCoins)
  );
  const [econPremiumUpload, setEconPremiumUpload] = useState<string>(
    String(coinEconomy.premiumUploadFeeCoins)
  );
  const [econPremiumVideoUpload, setEconPremiumVideoUpload] = useState<string>(
    String(coinEconomy.premiumVideoUploadFeeCoins)
  );
  const [econStreamTotal, setEconStreamTotal] = useState<string>(
    String(coinEconomy.premiumStreamTotalCoins)
  );
  const [econStreamArtist, setEconStreamArtist] = useState<string>(
    String(coinEconomy.premiumStreamArtistShareCoins)
  );
  const [econVideoStreamTotal, setEconVideoStreamTotal] = useState<string>(
    String(coinEconomy.premiumVideoStreamTotalCoins)
  );
  const [econVideoStreamArtist, setEconVideoStreamArtist] = useState<string>(
    String(coinEconomy.premiumVideoStreamArtistShareCoins)
  );
  const [econDownloadTotal, setEconDownloadTotal] = useState<string>(
    String(coinEconomy.downloadChargeCoins)
  );
  const [econDownloadArtist, setEconDownloadArtist] = useState<string>(
    String(coinEconomy.downloadArtistShareCoins)
  );
  const [econVideoDownloadTotal, setEconVideoDownloadTotal] = useState<string>(
    String(coinEconomy.videoDownloadChargeCoins)
  );
  const [econVideoDownloadArtist, setEconVideoDownloadArtist] = useState<string>(
    String(coinEconomy.videoDownloadArtistShareCoins)
  );
  const [econMinWithdrawal, setEconMinWithdrawal] = useState<string>(
    String(coinEconomy.minWithdrawalCoins)
  );
  const [econMinSyncGift, setEconMinSyncGift] = useState<string>(
    String(coinEconomy.minSyncGiftCoins)
  );
  const [econLiveGiftCommission, setEconLiveGiftCommission] = useState<string>(
    String(coinEconomy.liveGiftCommissionPercent ?? 15)
  );
  const [savingCoinEconomy, setSavingCoinEconomy] = useState<boolean>(false);

  useEffect(() => {
    const cUnit = coinEconomy.coinUnitAmount ?? 1;
    const nUnit = coinEconomy.nairaUnitAmount ?? coinEconomy.nairaPerCoin ?? 1;
    setEconCoinUnit(String(cUnit));
    setEconNairaUnit(String(nUnit));
    setEconNairaPerCoin(String(coinEconomy.nairaPerCoin));
    setEconFreeUploadMode(coinEconomy.freeUploadMode);
    setEconStandardUploadFee(String(coinEconomy.standardUploadFeeCoins));
    setEconStandardVideoUploadFee(String(coinEconomy.standardVideoUploadFeeCoins));
    setEconFreeEarn(String(coinEconomy.freeStreamArtistEarnCoins));
    setEconFreeVideoEarn(String(coinEconomy.freeVideoStreamArtistEarnCoins));
    setEconPremiumUpload(String(coinEconomy.premiumUploadFeeCoins));
    setEconPremiumVideoUpload(String(coinEconomy.premiumVideoUploadFeeCoins));
    setEconStreamTotal(String(coinEconomy.premiumStreamTotalCoins));
    setEconStreamArtist(String(coinEconomy.premiumStreamArtistShareCoins));
    setEconVideoStreamTotal(String(coinEconomy.premiumVideoStreamTotalCoins));
    setEconVideoStreamArtist(String(coinEconomy.premiumVideoStreamArtistShareCoins));
    setEconDownloadTotal(String(coinEconomy.downloadChargeCoins));
    setEconDownloadArtist(String(coinEconomy.downloadArtistShareCoins));
    setEconVideoDownloadTotal(String(coinEconomy.videoDownloadChargeCoins));
    setEconVideoDownloadArtist(String(coinEconomy.videoDownloadArtistShareCoins));
    setEconMinWithdrawal(String(coinEconomy.minWithdrawalCoins));
    setEconMinSyncGift(String(coinEconomy.minSyncGiftCoins));
    setEconLiveGiftCommission(String(coinEconomy.liveGiftCommissionPercent ?? 15));
  }, [
    coinEconomy.coinUnitAmount,
    coinEconomy.nairaUnitAmount,
    coinEconomy.nairaPerCoin,
    coinEconomy.freeUploadMode,
    coinEconomy.standardUploadFeeCoins,
    coinEconomy.standardVideoUploadFeeCoins,
    coinEconomy.freeStreamArtistEarnCoins,
    coinEconomy.freeVideoStreamArtistEarnCoins,
    coinEconomy.premiumUploadFeeCoins,
    coinEconomy.premiumVideoUploadFeeCoins,
    coinEconomy.premiumStreamTotalCoins,
    coinEconomy.premiumStreamArtistShareCoins,
    coinEconomy.premiumVideoStreamTotalCoins,
    coinEconomy.premiumVideoStreamArtistShareCoins,
    coinEconomy.downloadChargeCoins,
    coinEconomy.downloadArtistShareCoins,
    coinEconomy.videoDownloadChargeCoins,
    coinEconomy.videoDownloadArtistShareCoins,
    coinEconomy.minWithdrawalCoins,
    coinEconomy.minSyncGiftCoins,
    coinEconomy.liveGiftCommissionPercent,
  ]);

  // Admin-User live messaging states (Supports ANY Listener or Artist)
  const [selectedChatArtistId, setSelectedChatArtistId] = useState<string>('');
  const [dmUserFilterQuery, setDmUserFilterQuery] = useState<string>('');
  const [adminReplyText, setAdminReplyText] = useState('');

  // Team & Admins states
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'moderator' | 'auditor'>('moderator');
  const [newAdminScopes, setNewAdminScopes] = useState<AdminSectionTab[]>([
    AdminSectionTab.ANALYTICS,
    AdminSectionTab.APPROVAL_MODERATION,
    AdminSectionTab.MUSIC_MODERATION_SUSPENSION,
  ]);
  const [syncingTeamPermissions, setSyncingTeamPermissions] = useState(false);

  const [refreshingDb, setRefreshingDb] = useState(false);

  const loadServerFiles = async () => {
    setLoadingFiles(true);
    try {
      const headers = await getFirebaseAuthHeaders();
      const res = await fetch(resolveApiUrl('/api/files'), { headers });
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const data = await res.json();
        setServerFiles(Array.isArray(data.files) ? data.files : []);
      }
    } catch {
      // Non-fatal on static Firebase Hosting or when no local uploads exist
    } finally {
      setLoadingFiles(false);
    }
  };

  useEffect(() => {
    if (adminTab === AdminSectionTab.SEARCH_DELETE_FILE) {
      void loadServerFiles();
    }
  }, [adminTab]);

  useRegisterBackOverlay(
    'admin_alerts_modal',
    showAdminAlertsModal,
    () => setShowAdminAlertsModal(false),
    62
  );
  useRegisterBackOverlay(
    'admin_alert_detail_modal',
    Boolean(viewingAdminAlert),
    () => setViewingAdminAlert(null),
    72
  );
  useRegisterBackOverlay(
    'admin_coin_gift_modal',
    Boolean(coinGiftTargetUser),
    () => setCoinGiftTargetUser(null),
    66
  );
  useRegisterBackOverlay(
    'admin_edit_user_modal',
    Boolean(editingUser),
    () => setEditingUser(null),
    66
  );
  useRegisterBackOverlay(
    'admin_reject_track_modal',
    Boolean(rejectingTrack),
    () => setRejectingTrack(null),
    68
  );
  useRegisterBackOverlay(
    'admin_reject_tx_modal',
    Boolean(rejectingTx),
    () => setRejectingTx(null),
    68
  );

  // Select default artist chat thread when messages load
  useEffect(() => {
    if (!selectedChatArtistId) {
      const firstArtistMsg = messages[0]?.artistId;
      const firstVerifiedArtist = users.find((u) => u.artistVerified || u.role === 'artist')?.uid;
      if (firstArtistMsg) setSelectedChatArtistId(firstArtistMsg);
      else if (firstVerifiedArtist) setSelectedChatArtistId(firstVerifiedArtist);
    }
  }, [messages, users, selectedChatArtistId]);

  // Computed metrics (placed before conditional return to strictly satisfy Rules of Hooks)
  const totalStreams = useMemo(() => tracks.reduce((acc, t) => acc + (t.streams || 0), 0), [tracks]);
  const totalDownloads = useMemo(() => tracks.reduce((acc, t) => acc + (t.downloads || 0), 0), [tracks]);
  const totalPlatformCoins = useMemo(() => users.reduce((acc, u) => acc + (u.kmCoins || 0), 0), [users]);
  const approvedCount = useMemo(() => tracks.filter((t) => t.status === 'approved').length, [tracks]);
  const pendingTracksCount = useMemo(() => tracks.filter((t) => t.status === 'pending').length, [tracks]);
  const rejectedTracksCount = useMemo(() => tracks.filter((t) => t.status === 'rejected').length, [tracks]);
  const suspendedTracksCount = useMemo(() => tracks.filter((t) => t.status === 'suspended').length, [tracks]);
  const pendingWithdrawalsCount = useMemo(
    () => transactions.filter((t) => t.type === 'withdrawal' && t.status === 'pending').length,
    [transactions]
  );
  const unreadAlertsCount = useMemo(() => alerts.filter((a) => !a.read).length, [alerts]);

  const approvedArtists = useMemo(
    () =>
      users
        .filter((u) => u.artistVerified || u.role === 'artist')
        .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a)),
    [users]
  );

  const listenerAccounts = useMemo(
    () =>
      users
        .filter((u) => u.role === 'listener')
        .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a)),
    [users]
  );

  const pendingVerificationsCount = useMemo(
    () => verificationRequests.filter((r) => r.status === 'pending').length,
    [verificationRequests]
  );

  const visibleTabs = useMemo(
    () =>
      ADMIN_TABS.filter((t) => {
        if (t.id === AdminSectionTab.TEAM_ADMINS && !isSuperAdmin) return false;
        if (t.id === AdminSectionTab.REPAIR_MEDIA) {
          return (
            isSuperAdmin ||
            adminScopes.includes(AdminSectionTab.REPAIR_MEDIA) ||
            adminScopes.includes(AdminSectionTab.APPROVAL_MODERATION)
          );
        }
        return isSuperAdmin || adminScopes.includes(t.id);
      }),
    [isSuperAdmin, adminScopes]
  );

  const organizedVisibleTabs = useMemo(() => {
    const q = adminSectionSearch.trim().toLowerCase();
    return visibleTabs.filter((t) => {
      if (adminNavCategory !== 'all' && t.category !== adminNavCategory) return false;
      if (!q) return true;
      return (
        t.label.toLowerCase().includes(q) ||
        t.shortLabel.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [visibleTabs, adminNavCategory, adminSectionSearch]);

  const getTabBadgeCount = (tabId: AdminSectionTab): number => {
    switch (tabId) {
      case AdminSectionTab.APPROVAL_MODERATION:
        return pendingTracksCount;
      case AdminSectionTab.LYRICS_REVIEW:
        return Object.values(songLyricsMap || {}).filter((r) => r.status === 'pending_review')
          .length;
      case AdminSectionTab.REPAIR_MEDIA:
        return pendingRepairRequests.length + legacyMediaTracks.length;
      case AdminSectionTab.MUSIC_MODERATION_SUSPENSION:
        return suspendedTracksCount;
      case AdminSectionTab.ARTISTS_VERIFICATIONS:
        return pendingWithdrawalsCount + pendingVerificationsCount;
      case AdminSectionTab.APPROVED_ARTISTS:
        return approvedArtists.length;
      case AdminSectionTab.ONLINE_USERS:
        return onlineUsers.length;
      case AdminSectionTab.ALL_USERS:
        return users.length;
      case AdminSectionTab.DISTRIBUTION_ROYALTIES:
        return distributionReleases.filter((r) => r.takedownStatus === 'requested').length;
      default:
        return 0;
    }
  };

  const canAccessTab = (tab: AdminSectionTab) =>
    isSuperAdmin ||
    (tab === AdminSectionTab.REPAIR_MEDIA &&
      (adminScopes.includes(AdminSectionTab.REPAIR_MEDIA) ||
        adminScopes.includes(AdminSectionTab.APPROVAL_MODERATION))) ||
    (tab === AdminSectionTab.ONLINE_USERS &&
      (adminScopes.includes(AdminSectionTab.ONLINE_USERS) ||
        adminScopes.includes(AdminSectionTab.ALL_USERS))) ||
    (tab !== AdminSectionTab.TEAM_ADMINS && adminScopes.includes(tab));

  const uploadedMediaTracks = useMemo(
    () =>
      tracks
        .filter((t) => !t.id.startsWith('seed-'))
        .sort((a, b) => {
          const aLegacy =
            a.audioUrl?.startsWith('/uploads/') || a.videoUrl?.startsWith('/uploads/') ? 0 : 1;
          const bLegacy =
            b.audioUrl?.startsWith('/uploads/') || b.videoUrl?.startsWith('/uploads/') ? 0 : 1;
          if (aLegacy !== bLegacy) return aLegacy - bLegacy;
          return extractItemEpochMs(b) - extractItemEpochMs(a);
        }),
    [tracks]
  );

  const legacyMediaTracks = useMemo(
    () =>
      uploadedMediaTracks.filter(
        (t) => t.audioUrl?.startsWith('/uploads/') || t.videoUrl?.startsWith('/uploads/')
      ),
    [uploadedMediaTracks]
  );

  const filteredRepairTracks = useMemo(() => {
    const base = repairFilterMode === 'legacy' ? legacyMediaTracks : uploadedMediaTracks;
    const q = repairSearchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artistName.toLowerCase().includes(q) ||
        t.uploaderName.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
    );
  }, [repairFilterMode, legacyMediaTracks, uploadedMediaTracks, repairSearchQuery]);

  useEffect(() => {
    if (!isSuperAdmin && visibleTabs.length > 0 && !visibleTabs.some((t) => t.id === adminTab)) {
      setAdminTab(visibleTabs[0].id);
    }
  }, [isSuperAdmin, visibleTabs, adminTab, setAdminTab]);

  const nairaRate = getSafeNairaRate(coinEconomy.nairaPerCoin);

  const liveSyncEntryTx = useMemo(
    () => transactions.filter((t) => t.type === 'sync_entry'),
    [transactions]
  );
  const liveGiftTx = useMemo(
    () =>
      transactions.filter(
        (t) =>
          t.type === 'tip' ||
          Boolean(t.giftId) ||
          (t.reference || '').includes('GIFT')
      ),
    [transactions]
  );
  const liveEntryRevenueCoins = useMemo(
    () => liveSyncEntryTx.reduce((sum, t) => sum + Math.max(0, Number(t.amountCoins || 0)), 0),
    [liveSyncEntryTx]
  );
  const liveGiftRevenueCoins = useMemo(
    () =>
      liveGiftTx.reduce((sum, t) => sum + Math.max(0, Number(t.amountCoins || 0)), 0),
    [liveGiftTx]
  );
  const activeLiveBroadcastsList = useMemo(
    () => liveBroadcasts.filter((b) => b.status === 'live'),
    [liveBroadcasts]
  );

  const isTrackVideo = (t: Track) => t.mediaType === 'video' || Boolean(t.videoUrl);

  const isMediaActive = (t: Track) =>
    isTrackVideo(t)
      ? currentVideo?.id === t.id && isVideoPlaying
      : currentTrack?.id === t.id && isPlaying;

  const handlePreviewMedia = (t: Track) => {
    if (isTrackVideo(t)) {
      if (currentVideo?.id === t.id) toggleVideoPlayPause();
      else playVideo(t);
    } else {
      if (currentTrack?.id === t.id && isPlaying) togglePlayPause();
      else playTrack(t);
    }
  };

  const scrollTabs = (dir: 'left' | 'right') => {
    if (!tabBarRef.current) return;
    tabBarRef.current.scrollBy({ left: dir === 'left' ? -260 : 260, behavior: 'smooth' });
  };

  const handleManualSyncRefresh = async () => {
    setRefreshingDb(true);
    try {
      await testFirestoreConnection();
      await loadServerFiles();
      pushToast('Kamweflex live metrics & catalog state synchronized', 'success');
    } finally {
      setRefreshingDb(false);
    }
  };

  const handleAlertClick = async (alert: AdminAlert) => {
    await markAlertRead(alert.id);
    if (alert.type === 'repair' || alert.relatedRepairId) {
      if (canAccessTab(AdminSectionTab.REPAIR_MEDIA)) {
        setAdminTab(AdminSectionTab.REPAIR_MEDIA);
      }
      setFocusedRepairRequestId(alert.relatedRepairId || null);
      setShowAdminAlertsModal(false);
      return;
    }
    if (alert.type === 'lyrics' || alert.targetTab === AdminSectionTab.LYRICS_REVIEW) {
      if (canAccessTab(AdminSectionTab.LYRICS_REVIEW)) {
        setAdminTab(AdminSectionTab.LYRICS_REVIEW);
      }
      setFocusedLyricsReviewSongId(alert.relatedTrackId || null);
      setShowAdminAlertsModal(false);
      return;
    }
    const desiredTab = alert.targetTab as AdminSectionTab;
    if (canAccessTab(desiredTab)) {
      setAdminTab(desiredTab);
    }
    setShowAdminAlertsModal(false);
    if (alert.relatedTrackId) {
      const targetTrack = tracks.find((t) => t.id === alert.relatedTrackId);
      if (targetTrack) {
        if (isTrackVideo(targetTrack)) playVideo(targetTrack);
        else playTrack(targetTrack);
      }
    }
  };

  const handleDeleteServerFile = async (fileId: string, skipConfirm = false) => {
    if (!skipConfirm) {
      const targetFile = serverFiles.find((f) => f.id === fileId);
      const confirmed = await requestConfirmation({
        title: 'Are you sure you want to delete permanently?',
        message: `"${
          targetFile?.originalName || fileId
        }" will be permanently deleted from the server storage. This action cannot be undone.`,
        confirmLabel: 'Yes',
        cancelLabel: 'No',
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    try {
      const headers = await getFirebaseAuthHeaders();
      const res = await fetch(resolveApiUrl(`/api/files/${encodeURIComponent(fileId)}`), {
        method: 'DELETE',
        headers,
      });
      if (res.ok) {
        setServerFiles((prev) => prev.filter((f) => f.id !== fileId));
        pushToast('Media file permanently deleted from server storage', 'success');
      } else {
        pushToast('Could not remove server file', 'warning');
      }
    } catch {
      pushToast('Error deleting file from server', 'error');
    }
  };

  const openEditUserModal = (u: UserPublicProfile) => {
    setEditingUser(u);
    setEditUserName(u.displayName);
    setEditStageName(u.stageName || '');
    setEditRole(u.role);
    setEditStatus(u.status);
    setEditCoins(u.kmCoins || 0);
    setEditRank(u.rank || 1);
    setEditFreeUploadAllowed(Boolean(u.freeUploadAllowed));
    setEditFreePremiumUpload(Boolean(u.freePremiumUpload));
    setEditFreePremiumSlots(Math.max(0, Math.floor(Number(u.freePremiumUploadSlots || 0))));
  };

  const openCoinGiftModal = (
    u: UserPublicProfile,
    defaultMode: 'gift' | 'set' = 'gift',
    defaultCoinType: 'withdrawable' | 'non_withdrawable' = 'withdrawable'
  ) => {
    setCoinGiftTargetUser(u);
    setCoinGiftMode(defaultMode);
    setCoinGiftCoinType(defaultCoinType);
    setCoinGiftAmount(defaultMode === 'gift' ? '500' : String(u.kmCoins || 0));
    setCoinGiftNote(
      defaultMode === 'gift'
        ? defaultCoinType === 'withdrawable'
          ? `Withdrawable KM Coin reward from Kamweflex Admin (eligible for bank cash-out or sharing)!`
          : `In-App Promo KM Coin gift from Kamweflex Admin (in-app spend only, non-withdrawable)!`
        : 'Wallet balance updated by Kamweflex Admin.'
    );
  };

  const jumpToDirectMessageUser = (u: UserPublicProfile) => {
    setSelectedChatArtistId(u.uid);
    setDmUserFilterQuery('');
    setAdminTab(AdminSectionTab.ARTISTS_VERIFICATIONS);
    setTimeout(() => {
      document
        .getElementById('admin-direct-message-center')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const handleSaveUserEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const prevCoins = editingUser.kmCoins || 0;
    const nextCoins = Math.max(0, Math.round(Number(editCoins) || 0));
    const nextSlots = Math.max(0, Math.floor(Number(editFreePremiumSlots) || 0));
    const prevSlots = Math.max(0, Math.floor(Number(editingUser.freePremiumUploadSlots || 0)));
    const privilegeChanged =
      Boolean(editingUser.freeUploadAllowed) !== editFreeUploadAllowed ||
      Boolean(editingUser.freePremiumUpload) !== editFreePremiumUpload ||
      prevSlots !== nextSlots;

    await adminManageUser(editingUser.uid, {
      displayName: editUserName.trim() || editingUser.displayName,
      stageName: editStageName.trim(),
      role: editRole,
      status: editStatus,
      rank: Number(editRank) || 1,
      freeUploadAllowed: editFreeUploadAllowed || editFreePremiumUpload,
      freePremiumUpload: editFreePremiumUpload,
      freePremiumUploadSlots: nextSlots,
      artistVerified:
        editRole === 'artist' || editRole === 'admin'
          ? true
          : editRole === 'listener'
          ? false
          : editingUser.artistVerified,
    });
    if (privilegeChanged) {
      await adminSetUserUploadPrivileges([editingUser.uid], {
        freeUploadAllowed: editFreeUploadAllowed || editFreePremiumUpload,
        freePremiumUpload: editFreePremiumUpload,
        freePremiumUploadSlots: nextSlots,
      });
    }
    if (nextCoins !== prevCoins) {
      await adminAdjustOrGiftUserCoins({
        userId: editingUser.uid,
        mode: 'set',
        amountCoins: nextCoins,
        note:
          nextCoins > prevCoins
            ? `Kamweflex Admin added +${(nextCoins - prevCoins).toLocaleString()} KM Coins to your wallet!`
            : 'Kamweflex Admin updated your KM Coin wallet balance.',
      });
    }
    setEditingUser(null);
  };

  const handleSendAdminMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminReplyText.trim() || !selectedChatArtistId) return;
    const targetUser = users.find((u) => u.uid === selectedChatArtistId);
    await sendDirectMessage(
      adminReplyText.trim(),
      selectedChatArtistId,
      targetUser?.stageName || targetUser?.displayName || 'Kamweflex User'
    );
    setAdminReplyText('');
  };

  const handleAddTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const matchedUser = users.find(
      (u) =>
        u.uid === newAdminUid.trim() ||
        (newAdminName.trim().length > 0 &&
          (u.displayName.toLowerCase() === newAdminName.trim().toLowerCase() ||
            (u.stageName || '').toLowerCase() === newAdminName.trim().toLowerCase()))
    );
    const resolvedUid = matchedUser?.uid || newAdminUid.trim();
    if (!resolvedUid || resolvedUid.startsWith('admin_')) {
      pushToast(
        'Please select the registered Kamweflex user from the dropdown so their real account receives Admin access.',
        'warning'
      );
      return;
    }
    if (newAdminScopes.length === 0) {
      pushToast('Please select at least one permitted Admin section scope.', 'warning');
      return;
    }
    const resolvedName =
      newAdminName.trim() ||
      matchedUser?.stageName ||
      matchedUser?.displayName ||
      'Kamweflex Team Admin';
    const resolvedEmail =
      newAdminEmail.trim().toLowerCase() || `${resolvedUid.slice(0, 8)}@kamweflex.com`;

    await addTeamAdmin({
      uid: resolvedUid,
      email: resolvedEmail,
      displayName: resolvedName,
      role: newAdminRole,
      scopes: newAdminScopes,
    });
    setNewAdminUid('');
    setNewAdminEmail('');
    setNewAdminName('');
  };

  // Filtered lists — newest requests and submissions always appear at the top
  const suspensionFilteredTracks = useMemo(() => {
    return tracks
      .filter((t) => {
        if (suspensionFilter === 'suspended' && t.status !== 'suspended') return false;
        if (suspensionFilter === 'flagged' && !t.flagged) return false;
        if (suspensionQuery.trim()) {
          const q = suspensionQuery.toLowerCase();
          return (
            t.title.toLowerCase().includes(q) ||
            t.artistName.toLowerCase().includes(q) ||
            t.genre.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a));
  }, [tracks, suspensionFilter, suspensionQuery]);

  const approvalFilteredTracks = useMemo(() => {
    return tracks
      .filter((t) => {
        if (approvalFilter === 'all') return true;
        return t.status === approvalFilter;
      })
      .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a));
  }, [tracks, approvalFilter]);

  const fileFilteredTracks = useMemo(() => {
    const q = fileSearchQuery.trim().toLowerCase();
    const list = !q
      ? [...tracks]
      : tracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artistName.toLowerCase().includes(q) ||
            t.id.toLowerCase().includes(q)
        );
    return list.sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a));
  }, [tracks, fileSearchQuery]);

  const filteredServerFiles = useMemo(() => {
    const q = fileSearchQuery.trim().toLowerCase();
    const list = !q
      ? [...serverFiles]
      : serverFiles.filter(
          (f) =>
            (f.originalName || '').toLowerCase().includes(q) || (f.id || '').toLowerCase().includes(q)
        );
    return list.sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a));
  }, [serverFiles, fileSearchQuery]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users
      .filter((u) => {
        if (userRoleFilter === 'listener' && u.role !== 'listener') return false;
        if (userRoleFilter === 'artist' && !(u.role === 'artist' || (u.artistVerified && u.role !== 'admin'))) {
          return false;
        }
        if (userRoleFilter === 'admin' && u.role !== 'admin') return false;
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) ||
          (u.stageName || '').toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          extractItemEpochMs(b) - extractItemEpochMs(a) ||
          (a.rank || 99) - (b.rank || 99) ||
          a.displayName.localeCompare(b.displayName)
      );
  }, [users, userSearch, userRoleFilter]);

  const leaderboardTracks = useMemo(
    () => [...tracks].sort((a, b) => b.downloads - a.downloads).slice(0, 6),
    [tracks]
  );

  // Growth chart points derived from live totals
  const growthSeries = useMemo(() => {
    const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Live'];
    const baseS = Math.max(1000, Math.round(totalStreams / 7));
    const baseD = Math.max(500, Math.round(totalDownloads / 7));
    return labels.map((day, idx) => {
      const mult = 0.58 + idx * 0.09 + (idx % 2 === 0 ? 0.04 : 0);
      return {
        day,
        streams: Math.round(baseS * mult),
        downloads: Math.round(baseD * mult),
      };
    });
  }, [totalStreams, totalDownloads]);

  // Wait for Firebase Auth & Admin profile verification on browser refresh so Admins remain on their current dashboard page
  if (!authReady || (firebaseUser && !currentProfile && !isSuperAdmin)) {
    return (
      <div className="max-w-xl mx-auto my-16 px-4">
        <div className="kf-surface rounded-3xl p-8 border border-[#1DB954]/30 text-center space-y-4 shadow-xl">
          <div className="w-10 h-10 rounded-full border-2 border-[#1DB954]/30 border-t-[#1DB954] animate-spin mx-auto" />
          <h2 className="text-xl font-extrabold">Restoring Admin Control Center...</h2>
          <p className="text-xs sm:text-sm text-zinc-500">
            Verifying your administrator session and keeping you on this page.
          </p>
        </div>
      </div>
    );
  }

  // Strict RBAC isolation: Never render Admin Dashboard for non-admins
  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto my-16 px-4">
        <div className="kf-surface rounded-3xl p-8 border border-red-500/30 text-center space-y-4 shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold">Administrator Access Only</h2>
          <p className="text-xs sm:text-sm text-zinc-500">
            Your account does not have permission to view the Kamweflex Control Dashboard.
          </p>
          {adminOnlyMode ? (
            <button
              type="button"
              onClick={() => onAdminSignOut?.()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>Sign Out &amp; Switch Account</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActivePage(ActivePageView.HOME)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Home Feed</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const startEditGift = (item: GiftCatalogItem) => {
    setEditingGiftId(item.id);
    setGiftName(item.name);
    setGiftEmoji(item.iconEmoji);
    setGiftCategory(item.category || 'Popular');
    setGiftPriceCoins(String(item.priceCoins));
    setGiftAnimStyle(item.animationStyle);
    setGiftDescription(item.description || '');
    setGiftEnabled(item.enabled !== false);
  };

  const resetGiftForm = () => {
    setEditingGiftId(null);
    setGiftName('');
    setGiftEmoji('🎁');
    setGiftCategory('Popular');
    setGiftPriceCoins('25');
    setGiftAnimStyle('sparkle');
    setGiftDescription('');
    setGiftEnabled(true);
  };

  const [liveInspection, setLiveInspection] = useState<Record<string, any> | null>(null);
  const [liveInspectionLoading, setLiveInspectionLoading] = useState(false);
  const [liveInspectionError, setLiveInspectionError] = useState('');

  const inspectLiveBroadcast = async (broadcastId: string) => {
    setLiveInspectionLoading(true);
    setLiveInspectionError('');
    try {
      const headers = await getFirebaseAuthHeaders();
      const response = await fetch(
        resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(broadcastId)}/admin-inspect`),
        { headers: { ...headers }, cache: 'no-store' }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || 'Unable to inspect this Live room.');
      }
      setLiveInspection(data);
    } catch (error) {
      setLiveInspectionError(error instanceof Error ? error.message : 'Unable to inspect this Live room.');
    } finally {
      setLiveInspectionLoading(false);
    }
  };

  const moderateLiveRoomViewer = async (broadcastId: string, targetUid: string, action: 'mute' | 'unmute' | 'block' | 'unblock') => {
    if (action === 'block' && !window.confirm('Block this user from the Live room? They will be removed from the audience and prevented from rejoining.')) return;
    try {
      const headers = await getFirebaseAuthHeaders();
      const response = await fetch(
        resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(broadcastId)}/moderate`),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ action, targetUid }),
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.ok) throw new Error(data?.error || 'Moderation action failed.');
      await inspectLiveBroadcast(broadcastId);
    } catch (error) {
      setLiveInspectionError(error instanceof Error ? error.message : 'Moderation action failed.');
    }
  };

  const renderLiveBroadcastAndGiftPanels = () => {
    return (
      <div className="space-y-5">
        {/* LIVE BROADCAST & GIFT REVENUE SUMMARY BANNER */}
        <div className="rounded-3xl bg-gradient-to-r from-zinc-950 via-stone-950 to-emerald-950 text-white p-5 sm:p-6 border border-emerald-500/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-emerald-400 text-xs font-black uppercase tracking-wider">
              <Radio className="w-4 h-4" />
              <span>LIVE BROADCAST MONITOR &amp; VIRTUAL GIFT CATALOG</span>
            </div>
            <h3 className="text-lg sm:text-xl font-black">
              Active Portrait Live Streams &amp; Fan Gifting Economy
            </h3>
            <p className="text-xs text-zinc-300">
              Active Broadcasts: <strong>{activeLiveBroadcastsList.length}</strong> · Online Listeners:{' '}
              <strong>{presence.connectedClients}</strong>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 shrink-0">
            <div className="px-3.5 py-2.5 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-[10px] uppercase font-bold text-zinc-400">Gift Volume</div>
              <div className="text-sm font-mono-num font-black text-emerald-400">
                🪙 {liveGiftRevenueCoins.toLocaleString()}
              </div>
              <div className="text-[10px] text-zinc-400">{liveGiftTx.length} Gift Events</div>
            </div>
            <div className="px-3.5 py-2.5 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-[10px] uppercase font-bold text-zinc-400">Active Streams</div>
              <div className="text-sm font-mono-num font-black text-rose-400">
                {activeLiveBroadcastsList.length} Live
              </div>
              <div className="text-[10px] text-zinc-400">Verified Artists</div>
            </div>
          </div>
        </div>

        {/* ACTIVE LIVE BROADCASTS MONITOR */}
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <Radio className="w-4 h-4 text-rose-500" />
                <span>Active Live Artist Broadcasts Monitor ({activeLiveBroadcastsList.length})</span>
              </h3>
              <p className="text-xs text-zinc-500">
                Real-time monitoring of active artist broadcasts with viewer counts and moderation override.
              </p>
            </div>
          </div>

          {activeLiveBroadcastsList.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No artists are currently broadcasting live video/audio streams.
            </p>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {activeLiveBroadcastsList.map((b) => {
                const elapsedMins = Math.max(
                  0,
                  Math.floor((Date.now() - Number(b.startedAtMs || Date.now())) / 60_000)
                );
                return (
                  <div
                    key={b.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ResilientImage
                        src={b.artistAvatarUrl}
                        kind="avatar"
                        alt={b.artistName}
                        className="w-10 h-10 rounded-xl object-cover border border-rose-500/40 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black uppercase">
                            LIVE
                          </span>
                          <span className="font-extrabold text-sm truncate">{b.title}</span>
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          Artist: <strong>{b.artistName}</strong> • {b.viewerCount} viewers •{' '}
                          {elapsedMins}m on air • Gifts: 🪙 {(b.totalGiftsCoins || 0).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void inspectLiveBroadcast(b.id)}
                      disabled={liveInspectionLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>Inspect Room</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void adminEndLiveBroadcast(b.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Force End Stream</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {liveInspectionLoading && (
          <div className="kf-surface rounded-2xl border border-emerald-500/30 p-4 text-xs text-zinc-500">
            Loading authorized Live room inspection…
          </div>
        )}
        {liveInspectionError && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-500">
            {liveInspectionError}
          </div>
        )}
        {liveInspection && (
          <div className="kf-surface rounded-3xl p-5 border border-emerald-500/30 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold">Authorized Live Room Inspection</h3>
                <p className="text-xs text-zinc-500">
                  {liveInspection.broadcast?.title || 'Live room'} · {liveInspection.broadcast?.visibility || 'public'} · Audit: {liveInspection.auditId}
                </p>
              </div>
              <button type="button" onClick={() => setLiveInspection(null)} className="rounded-xl p-2 bg-zinc-100 dark:bg-zinc-800" aria-label="Close inspection">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl p-3 bg-zinc-100 dark:bg-zinc-900">
                <div className="text-[10px] text-zinc-500 uppercase">Connection</div>
                <div className="text-sm font-black">{liveInspection.connectionHealth?.status || 'unknown'}</div>
              </div>
              <div className="rounded-xl p-3 bg-zinc-100 dark:bg-zinc-900">
                <div className="text-[10px] text-zinc-500 uppercase">Heartbeat Age</div>
                <div className="text-sm font-black">{liveInspection.connectionHealth?.heartbeatAgeMs == null ? 'Unknown' : `${Math.round(liveInspection.connectionHealth.heartbeatAgeMs / 1000)}s`}</div>
              </div>
              <div className="rounded-xl p-3 bg-zinc-100 dark:bg-zinc-900">
                <div className="text-[10px] text-zinc-500 uppercase">Live Viewers</div>
                <div className="text-sm font-black">{liveInspection.viewers?.length || 0}</div>
              </div>
              <div className="rounded-xl p-3 bg-zinc-100 dark:bg-zinc-900">
                <div className="text-[10px] text-zinc-500 uppercase">Recent Comments</div>
                <div className="text-sm font-black">{liveInspection.recentComments?.length || 0}</div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wide">Current Viewers</h4>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {(liveInspection.viewers || []).length === 0 ? <p className="text-xs text-zinc-500">No active viewer records available from this server instance.</p> : liveInspection.viewers.map((viewer: any) => (
                    <div key={viewer.uid || viewer.clientId} className="text-xs rounded-lg bg-zinc-100 dark:bg-zinc-900 p-2">
                      <div className="min-w-0">
                        <strong>{viewer.displayName || viewer.uid || 'Viewer'}</strong>
                        <span className="text-zinc-500"> · {viewer.role || 'listener'}</span>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button type="button" onClick={() => void moderateLiveRoomViewer(liveInspection.broadcast?.id || '', String(viewer.uid || viewer.id || ''), 'mute')} className="rounded-md px-2 py-1 bg-amber-500/15 text-amber-600 font-bold">Mute</button>
                        <button type="button" onClick={() => void moderateLiveRoomViewer(liveInspection.broadcast?.id || '', String(viewer.uid || viewer.id || ''), 'block')} className="rounded-md px-2 py-1 bg-rose-500/15 text-rose-600 font-bold">Block</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wide">Recent Comments</h4>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {(liveInspection.recentComments || []).length === 0 ? <p className="text-xs text-zinc-500">No recent comments available from this server instance.</p> : liveInspection.recentComments.map((comment: any) => (
                    <div key={comment.id} className="text-xs rounded-lg bg-zinc-100 dark:bg-zinc-900 p-2">
                      <strong>{comment.senderName || 'User'}:</strong> {comment.body || ''}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="rounded-xl bg-zinc-100 dark:bg-zinc-900 p-3 space-y-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wide">Existing Moderation Restrictions</h4>
              <div className="space-y-2">
                {(liveInspection.broadcast?.mutedUserIds || []).map((uid: string) => (
                  <div key={`muted-${uid}`} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">Muted: {uid}</span>
                    <button type="button" onClick={() => void moderateLiveRoomViewer(liveInspection.broadcast?.id || '', uid, 'unmute')} className="rounded-md px-2 py-1 bg-emerald-500/15 text-emerald-600 font-bold">Unmute</button>
                  </div>
                ))}
                {(liveInspection.broadcast?.blockedUserIds || []).map((uid: string) => (
                  <div key={`blocked-${uid}`} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">Blocked: {uid}</span>
                    <button type="button" onClick={() => void moderateLiveRoomViewer(liveInspection.broadcast?.id || '', uid, 'unblock')} className="rounded-md px-2 py-1 bg-emerald-500/15 text-emerald-600 font-bold">Unblock</button>
                  </div>
                ))}
                {!(liveInspection.broadcast?.mutedUserIds || []).length && !(liveInspection.broadcast?.blockedUserIds || []).length && <p className="text-xs text-zinc-500">No current mute or block restrictions.</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wide">Private Room Invitations</h4>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {(liveInspection.invitations || []).length === 0 ? <p className="text-xs text-zinc-500">No invitation records available.</p> : liveInspection.invitations.map((invite: any) => (
                    <div key={invite.id || invite.inviteeUid} className="text-xs rounded-lg bg-zinc-100 dark:bg-zinc-900 p-2 flex items-center justify-between gap-2">
                      <span className="truncate">{invite.inviteeUid || invite.id || 'Invitee'}</span>
                      <strong className="shrink-0">{invite.status || 'unknown'}</strong>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wide">Stage Guests</h4>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {(liveInspection.stageGuests || []).length === 0 ? <p className="text-xs text-zinc-500">No stage guest records available.</p> : liveInspection.stageGuests.map((guest: any) => (
                    <div key={guest.uid || guest.id} className="text-xs rounded-lg bg-zinc-100 dark:bg-zinc-900 p-2 flex items-center justify-between gap-2">
                      <span className="truncate">{guest.displayName || guest.uid || guest.id || 'Guest'}</span>
                      <strong className="shrink-0">{guest.status || 'unknown'}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-[10px] text-zinc-500">Every inspection is recorded in the append-only admin audit log. This view combines persisted Firestore records with the active server instance snapshot.</p>
          </div>
        )}

        {/* LIVE BROADCAST & COMMENT SAFETY REPORTS */}
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <Flag className="w-4 h-4 text-amber-500" />
                <span>
                  Broadcast Safety &amp; Comment Reports (
                  {broadcastReports.filter((r) => r.status === 'open').length} Open /{' '}
                  {broadcastReports.length} Total)
                </span>
              </h3>
              <p className="text-xs text-zinc-500">
                Review viewer reports submitted inside Live Broadcasts and take moderation action.
              </p>
            </div>
          </div>

          {broadcastReports.length === 0 ? (
            <p className="text-xs text-zinc-500">No live broadcast reports submitted yet.</p>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800 max-h-72 overflow-y-auto">
              {broadcastReports.slice(0, 20).map((rep) => {
                const isLiveNow = activeLiveBroadcastsList.some(
                  (b) => b.id === rep.broadcastId
                );
                return (
                  <div
                    key={rep.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                            rep.status === 'open'
                              ? 'bg-rose-500/15 text-rose-500'
                              : rep.status === 'resolved'
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                          }`}
                        >
                          {rep.status}
                        </span>
                        <span className="font-extrabold">{rep.reason}</span>
                        {rep.broadcastTitle && (
                          <span className="text-zinc-500 truncate">• {rep.broadcastTitle}</span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Reported by <strong>{rep.reporterName}</strong>
                        {rep.artistName ? ` • Stream by ${rep.artistName}` : ''}
                      </div>
                      {rep.commentText && (
                        <div className="text-[11px] text-amber-500 font-semibold truncate">
                          Flagged comment: &ldquo;{rep.commentText}&rdquo;
                        </div>
                      )}
                      {rep.details && (
                        <div className="text-[11px] text-zinc-400 truncate">{rep.details}</div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {rep.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => void updateBroadcastReportStatus(rep.id, 'reviewed')}
                          className="px-2.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-600 dark:text-cyan-300 font-extrabold cursor-pointer"
                        >
                          Mark Reviewed
                        </button>
                      )}
                      {rep.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => void updateBroadcastReportStatus(rep.id, 'resolved')}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 font-extrabold cursor-pointer"
                        >
                          Resolve
                        </button>
                      )}
                      {rep.status !== 'dismissed' && (
                        <button
                          type="button"
                          onClick={() => void updateBroadcastReportStatus(rep.id, 'dismissed')}
                          className="px-2.5 py-1.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 font-bold cursor-pointer"
                        >
                          Dismiss
                        </button>
                      )}
                      {isLiveNow && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminEndLiveBroadcast(rep.broadcastId);
                            await updateBroadcastReportStatus(rep.id, 'resolved');
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold cursor-pointer"
                        >
                          End Stream
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* VIRTUAL GIFT CATALOG MANAGER (CREATE / EDIT / ENABLE / DELETE) */}
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold flex items-center gap-2">
                <Gift className="w-4 h-4 text-amber-500" />
                <span>Virtual Gift Catalog Manager ({giftCatalog.length} Gifts)</span>
              </h3>
              <p className="text-xs text-zinc-500">
                Manage Kamweflex virtual gifts, categories, KM Coin prices, custom artwork badges, and celebration styles shown inside Live Broadcasts.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={restoringDefaultGifts}
                onClick={async () => {
                  setRestoringDefaultGifts(true);
                  try {
                    for (const defGift of KAMWEFLEX_DEFAULT_GIFTS) {
                      await adminSaveGiftCatalogItem(defGift);
                    }
                    pushToast('Restored all 50 Kamweflex default virtual gifts.', 'success');
                  } finally {
                    setRestoringDefaultGifts(false);
                  }
                }}
                className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-600 dark:text-cyan-300 text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {restoringDefaultGifts ? 'Restoring...' : 'Restore 50 Kamweflex Default Gifts'}
              </button>
              {editingGiftId && (
                <button
                  type="button"
                  onClick={resetGiftForm}
                  className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-bold cursor-pointer"
                >
                  + New Gift Instead
                </button>
              )}
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!giftName.trim()) {
                pushToast('Gift name is required.', 'warning');
                return;
              }
              const parsedCoins = Math.max(1, Math.round(Number(giftPriceCoins) || 0));
              const resolvedSvgKey = resolveGiftVisualKey({
                id: editingGiftId || undefined,
                name: giftName.trim(),
                iconEmoji: giftEmoji.trim() || '🎁',
              });
              setSavingGiftItem(true);
              try {
                const ok = await adminSaveGiftCatalogItem({
                  ...(editingGiftId ? { id: editingGiftId } : {}),
                  name: giftName.trim(),
                  iconEmoji: giftEmoji.trim() || '🎁',
                  svgKey: resolvedSvgKey,
                  category: giftCategory,
                  priceCoins: parsedCoins,
                  animationStyle: giftAnimStyle,
                  description: giftDescription.trim(),
                  enabled: giftEnabled,
                });
                if (ok) resetGiftForm();
              } finally {
                setSavingGiftItem(false);
              }
            }}
            className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end"
          >
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-bold mb-1">Gift Name</label>
              <input
                type="text"
                required
                value={giftName}
                onChange={(e) => setGiftName(e.target.value)}
                placeholder="e.g. Golden Crown"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">Category</label>
              <select
                value={giftCategory}
                onChange={(e) => setGiftCategory(e.target.value as GiftCategory)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-bold"
              >
                <option value="Popular">Popular</option>
                <option value="Music">Music</option>
                <option value="Luxury">Luxury</option>
                <option value="Royal">Royal</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">Emoji Icon</label>
              <input
                type="text"
                required
                value={giftEmoji}
                onChange={(e) => setGiftEmoji(e.target.value)}
                placeholder="👑"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-center font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">Price (KM Coins)</label>
              <input
                type="number"
                min={1}
                required
                value={giftPriceCoins}
                onChange={(e) => setGiftPriceCoins(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold mb-1">Celebration Style</label>
              <select
                value={giftAnimStyle}
                onChange={(e) => setGiftAnimStyle(e.target.value as GiftAnimationStyle)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-bold"
              >
                <option value="sparkle">Sparkle</option>
                <option value="confetti">Confetti</option>
                <option value="fireworks">Fireworks</option>
                <option value="floating_hearts">Floating Hearts</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={giftEnabled}
                  onChange={(e) => setGiftEnabled(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 cursor-pointer"
                />
                <span>Active</span>
              </label>
              <button
                type="submit"
                disabled={savingGiftItem}
                className="flex-1 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {savingGiftItem ? 'Saving...' : editingGiftId ? 'Update Gift' : 'Add Gift'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {giftCatalog.map((item) => (
              <div
                key={item.id}
                className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 ${
                  item.enabled
                    ? 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/50'
                    : 'border-zinc-200/60 dark:border-zinc-800/50 opacity-60'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <KamweflexGiftSvg gift={item} className="w-9 h-9 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold truncate">{item.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[9px] font-bold uppercase text-zinc-500">
                        {item.category || 'Popular'}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono-num text-amber-500 font-bold">
                      🪙 {item.priceCoins} • {item.animationStyle}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditGift(item)}
                    className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-amber-500 hover:text-black cursor-pointer"
                    title="Edit Gift"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void adminDeleteGiftCatalogItem(item.id)}
                    className="p-1.5 rounded-lg bg-red-600/15 hover:bg-red-600 text-red-500 hover:text-white cursor-pointer"
                    title="Delete Gift"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* PAID ENTRY & LIVE GIFT LEDGER */}
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-3">
          <h3 className="text-base font-extrabold">
            Recent Paid Live Sync Passes &amp; Live Gifts ({liveSyncEntryTx.length + liveGiftTx.length})
          </h3>
          {liveSyncEntryTx.length === 0 && liveGiftTx.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No Live Sync paid passes or live gifts recorded yet.
            </p>
          ) : (
            <div className="max-h-60 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
              {[...liveSyncEntryTx, ...liveGiftTx].slice(0, 25).map((tx) => (
                <div
                  key={tx.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-black uppercase mr-2">
                      {tx.type.replace('_', ' ')}
                    </span>
                    <span className="font-bold">{tx.userName}</span>
                    <span className="text-zinc-500 ml-2 truncate">{tx.reference}</span>
                  </div>
                  <div className="font-mono-num font-black text-amber-500 shrink-0">
                    🪙 {Number(tx.amountCoins || 0).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      {/* Organized Executive Header + At-A-Glance Attention Strip */}
      <div className="rounded-3xl bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 text-white p-5 sm:p-6 border border-zinc-800 shadow-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <ResilientImage
              kind="logo"
              alt="Kamweflex Admin"
              loading="eager"
              className="w-12 h-12 rounded-2xl object-cover border border-orange-500/40 shadow-lg shrink-0"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-orange-600/20 border border-orange-500/40 text-orange-400 text-[10px] font-black tracking-wider uppercase">
                  <ShieldCheck className="w-3 h-3" />
                  <span>{isSuperAdmin ? 'SUPER ADMIN COMMAND' : 'DELEGATED ADMIN'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                  <Database className="w-3 h-3" />
                  <span>{wsConnected ? 'Live Sync Connected' : 'Cloud Live'}</span>
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">Kamweflex Control Center</h1>
              <p className="text-xs text-zinc-400">
                Organized workspace for catalog moderation, user &amp; artist privileges, KM Coin economy, and live platform settings
              </p>
            </div>
          </div>

          {/* Clean Primary Executive Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdminAlertsModal(true)}
              className="relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-extrabold transition cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Alerts</span>
              <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black">
                {unreadAlertsCount}
              </span>
            </button>

            <button
              type="button"
              onClick={handleManualSyncRefresh}
              disabled={refreshingDb}
              title="Refresh Real-time State"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-bold transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingDb ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadAdminOnlyApk()}
              disabled={downloadingAdminApk}
              title="Download Kamweflex Admin Android APK (Admins Only)"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/45 text-[#1DB954] text-xs font-extrabold transition cursor-pointer disabled:opacity-60"
            >
              <Download className={`w-3.5 h-3.5 ${downloadingAdminApk ? 'animate-bounce' : ''}`} />
              <span>{downloadingAdminApk ? 'Preparing APK...' : 'Admin APK'}</span>
            </button>

            {adminOnlyMode ? (
              <button
                type="button"
                onClick={() => onAdminSignOut?.()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-red-600/90 border border-zinc-700 hover:border-red-500 text-white text-xs font-extrabold shadow-lg transition cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActivePage(ActivePageView.HOME)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold shadow-lg shadow-orange-600/25 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Music</span>
              </button>
            )}
          </div>
        </div>

        {/* Organized 4-Card Live Operations Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1 border-t border-zinc-800/90">
          <button
            type="button"
            onClick={() => {
              if (canAccessTab(AdminSectionTab.ONLINE_USERS)) {
                setAdminNavCategory('all');
                handleSelectAdminTab(AdminSectionTab.ONLINE_USERS);
              } else if (canAccessTab(AdminSectionTab.ANALYTICS)) {
                setAdminNavCategory('all');
                handleSelectAdminTab(AdminSectionTab.ANALYTICS);
              }
            }}
            className="text-left p-3 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800/90 border border-zinc-800 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
              <span>Online Users Live</span>
              <Activity className="w-3.5 h-3.5" />
            </div>
            <div className="mt-1 text-lg font-black font-mono-num text-white">
              {Math.max(1, onlineUsers.length || presence.connectedClients || 1).toLocaleString()} Online
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              Tap to view &amp; manage live users • Sync: {(presence.syncParticipants || 0).toLocaleString()}
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (canAccessTab(AdminSectionTab.APPROVAL_MODERATION)) {
                setAdminNavCategory('all');
                setApprovalFilter('pending');
                handleSelectAdminTab(AdminSectionTab.APPROVAL_MODERATION);
              }
            }}
            className="text-left p-3 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800/90 border border-zinc-800 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-amber-400">
              <span>Catalog Queue</span>
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
            <div className="mt-1 text-lg font-black font-mono-num text-white">
              {pendingTracksCount} Pending
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {approvedCount} Live • {suspendedTracksCount} Suspended
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (canAccessTab(AdminSectionTab.REPAIR_MEDIA)) {
                setAdminNavCategory('all');
                handleSelectAdminTab(AdminSectionTab.REPAIR_MEDIA);
              }
            }}
            className="text-left p-3 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800/90 border border-zinc-800 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-cyan-400">
              <span>Media Repairs</span>
              <Upload className="w-3.5 h-3.5" />
            </div>
            <div className="mt-1 text-lg font-black font-mono-num text-white">
              {pendingRepairRequests.length} Requests
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {uploadedMediaTracks.length} Cloud Masters • {legacyMediaTracks.length} Legacy
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (canAccessTab(AdminSectionTab.ARTISTS_VERIFICATIONS)) {
                setAdminNavCategory('all');
                handleSelectAdminTab(AdminSectionTab.ARTISTS_VERIFICATIONS);
              } else if (canAccessTab(AdminSectionTab.COIN_ECONOMY)) {
                setAdminNavCategory('all');
                handleSelectAdminTab(AdminSectionTab.COIN_ECONOMY);
              }
            }}
            className="text-left p-3 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800/90 border border-zinc-800 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-orange-400">
              <span>Payouts &amp; Artists</span>
              <Coins className="w-3.5 h-3.5" />
            </div>
            <div className="mt-1 text-lg font-black font-mono-num text-white">
              {pendingWithdrawalsCount} Payouts
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {pendingVerificationsCount} Verifications • {users.length} Users
            </div>
          </button>
        </div>
      </div>

      {/* Organized Categorized Navigation Workspace */}
      <div className="kf-surface rounded-2xl p-3 border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-zinc-200/80 dark:border-zinc-800">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {ADMIN_NAV_GROUPS.map((grp) => {
              const countInGroup =
                grp.id === 'all'
                  ? visibleTabs.length
                  : visibleTabs.filter((t) => t.category === grp.id).length;
              if (countInGroup === 0) return null;
              const isSelectedGroup = adminNavCategory === grp.id;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => setAdminNavCategory(grp.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap transition cursor-pointer ${
                    isSelectedGroup
                      ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 shadow-sm'
                      : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {grp.label} ({countInGroup})
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-60 shrink-0">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={adminSectionSearch}
              onChange={(e) => setAdminSectionSearch(e.target.value)}
              placeholder="Find admin tool..."
              className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-zinc-100 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs focus:outline-none focus:border-[#1DB954]"
            />
            {adminSectionSearch && (
              <button
                type="button"
                onClick={() => setAdminSectionSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollTabs('left')}
            aria-label="Scroll tabs left"
            className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#242424] text-zinc-500 shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            ref={tabBarRef}
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth flex-1 py-0.5"
          >
            {organizedVisibleTabs.map((t) => {
              const active = adminTab === t.id;
              const badgeCount = getTabBadgeCount(t.id);
              return (
                <button
                  key={t.id}
                  ref={(el) => {
                    tabButtonRefs.current[t.id] = el;
                  }}
                  type="button"
                  onClick={() => handleSelectAdminTab(t.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'kfx-neon-btn text-[#050505] shadow-sm'
                      : 'bg-zinc-50 dark:bg-[#242424] text-zinc-700 dark:text-[#B3B3B3] hover:bg-zinc-100 dark:hover:bg-[#282828] border border-zinc-200/70 dark:border-[#282828]'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-black font-mono-num ${
                        active
                          ? 'bg-black/25 text-[#050505]'
                          : 'bg-[#FFD000]/20 text-amber-700 dark:text-[#FFD000]'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => scrollTabs('right')}
            aria-label="Scroll tabs right"
            className="p-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#242424] text-zinc-500 shrink-0 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Prominent Repair Media Banner if any Legacy /uploads/ Track Needs Permanent Cloud Attachment */}
      {legacyMediaTracks.length > 0 &&
        adminTab !== AdminSectionTab.REPAIR_MEDIA &&
        canAccessTab(AdminSectionTab.REPAIR_MEDIA) && (
          <div className="rounded-2xl bg-[#FFD000]/10 border border-[#FFD000]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#FFA42B] dark:text-[#FFD000] shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-extrabold text-amber-700 dark:text-[#FFD000]">
                  {legacyMediaTracks.length} Earlier Upload{legacyMediaTracks.length === 1 ? '' : 's'} Ready for Permanent Cloud Media Repair
                </div>
                <p className="text-zinc-600 dark:text-[#B3B3B3] mt-0.5">
                  Re-attach permanent MP3/MP4 or cover artwork in the <strong>Repair Media</strong> section without losing streams, downloads, or KM Coins.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleSelectAdminTab(AdminSectionTab.REPAIR_MEDIA)}
              className="px-4 py-2 rounded-xl kfx-warm-btn text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Open Repair Media ({legacyMediaTracks.length})</span>
            </button>
          </div>
        )}

      {/* Prominent Pending Artist Repair Media Approval Banner */}
      {pendingRepairRequests.length > 0 &&
        adminTab !== AdminSectionTab.REPAIR_MEDIA &&
        canAccessTab(AdminSectionTab.REPAIR_MEDIA) && (
          <div className="rounded-2xl bg-cyan-500/10 border border-cyan-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Upload className="w-5 h-5 text-cyan-500 shrink-0 mt-0.5" />
              <div className="text-xs">
                <div className="font-extrabold text-cyan-700 dark:text-cyan-300">
                  {pendingRepairRequests.length} Artist Repair Media Request
                  {pendingRepairRequests.length === 1 ? '' : 's'} Waiting for Your Review &amp; Coin Decision
                </div>
                <p className="text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Click to preview the artist&rsquo;s proposed replacement files and approve for <strong>0 KM Coins (Free Pass)</strong> or charge a KM Coin fee from their wallet.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFocusedRepairRequestId(pendingRepairRequests[0]?.id || null);
                handleSelectAdminTab(AdminSectionTab.REPAIR_MEDIA);
              }}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Review Repair Requests ({pendingRepairRequests.length})</span>
            </button>
          </div>
        )}

      {/* 5. ACTIVE ADMIN TAB CONTENT CONTAINER (Jump & Smooth Scroll Destination) */}
      <div ref={adminContentSectionRef} id="admin-active-tab-content" className="scroll-mt-24 space-y-6">

      {/* DEDICATED TAB: REPAIR MEDIA (Artist Repair Approval Queue + Permanent Cloud Audio/Video/Cover Studio) */}
      {adminTab === AdminSectionTab.REPAIR_MEDIA && (
        <div className="space-y-6">
          {/* PART A: ARTIST REPAIR MEDIA APPROVAL REQUESTS (Review Changes + Optional KM Coin Charge) */}
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-cyan-500/35 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-500 mb-1">
                  Artist Media Replacement Governance
                </div>
                <h2 className="text-lg sm:text-xl font-black">
                  Artist Repair Media Requests ({pendingRepairRequests.length} Pending)
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Inspect replacement audio, video, and cover files submitted by artists. Set KM Coins to <strong>0</strong> to allow a free pass, or enter any amount above <strong>0</strong> to deduct from the artist&rsquo;s wallet upon approval.
                </p>
              </div>

              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0 self-start lg:self-auto">
                <button
                  type="button"
                  onClick={() => setRepairQueueView('pending')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                    repairQueueView === 'pending'
                      ? 'bg-cyan-500 text-black shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  Pending Review ({pendingRepairRequests.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRepairQueueView('history')}
                  className={`px-3.5 py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                    repairQueueView === 'history'
                      ? 'bg-zinc-800 text-white shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  Reviewed History ({reviewedRepairRequests.length})
                </button>
              </div>
            </div>

            {(() => {
              const displayedRequests: MediaRepairRequest[] =
                repairQueueView === 'pending' ? pendingRepairRequests : reviewedRepairRequests;

              if (displayedRequests.length === 0) {
                return (
                  <div className="py-8 px-4 text-center text-xs text-zinc-500 border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl">
                    {repairQueueView === 'pending'
                      ? 'No pending artist media repair requests right now. When an artist submits replacement audio, video, or artwork on their dashboard, it will appear here for your approval.'
                      : 'No reviewed artist media repair requests yet.'}
                  </div>
                );
              }

              return (
                <div className="space-y-4">
                  {displayedRequests.map((req) => {
                    const artistUser = users.find((u) => u.uid === req.artistId);
                    const artistWalletCoins = artistUser?.kmCoins ?? 0;
                    const rawCoinInput = repairCoinInputs[req.id] ?? '0';
                    const parsedCoinCharge = Math.max(0, Math.floor(Number(rawCoinInput) || 0));
                    const insufficientWallet = parsedCoinCharge > artistWalletCoins;
                    const rejectNote = repairRejectReasons[req.id] ?? '';
                    const isFocused = focusedRepairRequestId === req.id;
                    const isProcessing = processingRepairReqId === req.id;
                    const preview = resolvedRepairUrls[req.id] || {};
                    const proposedMediaSrc = preview.proposedMedia || req.proposedMediaUrl || '';
                    const proposedCoverSrc = preview.proposedCover || req.proposedCoverUrl || '';
                    const currentMediaSrc = preview.currentMedia || req.currentMediaUrl || '';
                    const isVid = req.mediaType === 'video';

                    return (
                      <div
                        id={`repair-req-${req.id}`}
                        key={req.id}
                        onClick={() => {
                          if (focusedRepairRequestId === req.id) setFocusedRepairRequestId(null);
                        }}
                        className={`p-4 sm:p-5 rounded-2xl border space-y-4 transition ${
                          isFocused
                            ? 'border-cyan-500 ring-2 ring-cyan-500/40 bg-cyan-500/5'
                            : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm sm:text-base font-black text-zinc-900 dark:text-white">
                                {req.trackTitle}
                              </span>
                              <span className="text-xs font-bold text-zinc-500">
                                · {isVid ? 'HD Video' : 'MP3 Audio'} · by {req.artistName}
                              </span>
                            </div>
                            <div className="text-xs text-zinc-500 font-mono-num flex flex-wrap items-center gap-2">
                              <span>Submitted: {req.createdAtLabel}</span>
                              <span>·</span>
                              <span className="font-extrabold text-amber-600 dark:text-amber-400">
                                Artist Wallet: 🪙 {artistWalletCoins.toLocaleString()} KM Coins (
                                {formatNairaFromCoins(artistWalletCoins, nairaRate)})
                              </span>
                            </div>
                            {req.note && (
                              <div className="text-xs text-zinc-700 dark:text-zinc-300 pt-1">
                                <span className="font-extrabold text-cyan-600 dark:text-cyan-400">
                                  Artist Note:{' '}
                                </span>
                                {req.note}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {artistUser && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (adminOnlyMode) openEditUserModal(artistUser);
                                  else openArtistDashboard(artistUser.uid);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-xs font-bold cursor-pointer"
                              >
                                Inspect Artist
                              </button>
                            )}
                            <span
                              className={`text-xs font-extrabold uppercase ${
                                req.status === 'pending'
                                  ? 'text-amber-500'
                                  : req.status === 'approved'
                                  ? 'text-emerald-500'
                                  : 'text-rose-500'
                              }`}
                            >
                              {req.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => void adminDeleteMediaRepairRequest(req.id)}
                              title="Delete repair request permanently"
                              className="p-1.5 rounded-xl bg-red-600/15 hover:bg-red-600 text-red-500 hover:text-white transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Current vs Proposed Media Comparison */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                              Current Live Release
                            </div>
                            <div className="flex items-center gap-3">
                              <ResilientImage
                                src={req.currentCoverUrl}
                                kind="cover"
                                alt="Current cover"
                                className="w-14 h-14 rounded-xl object-cover border border-zinc-200 dark:border-zinc-800 shrink-0"
                              />
                              <div className="text-xs text-zinc-500 min-w-0 truncate">
                                {currentMediaSrc ? 'Current media file attached below' : 'No playable current URL'}
                              </div>
                            </div>
                            {currentMediaSrc &&
                              (isVid ? (
                                <video
                                  controls
                                  preload="metadata"
                                  src={currentMediaSrc}
                                  className="w-full max-h-40 rounded-lg bg-black"
                                />
                              ) : (
                                <audio controls preload="metadata" src={currentMediaSrc} className="w-full h-9" />
                              ))}
                          </div>

                          <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-950 border border-cyan-500/40 space-y-2.5">
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                              Artist&rsquo;s Proposed Changes
                            </div>
                            <div className="flex items-center gap-3">
                              {proposedCoverSrc ? (
                                <ResilientImage
                                  src={proposedCoverSrc}
                                  kind="cover"
                                  alt="Proposed cover"
                                  className="w-14 h-14 rounded-xl object-cover border-2 border-cyan-500 shrink-0"
                                />
                              ) : (
                                <ResilientImage
                                  src={req.currentCoverUrl}
                                  kind="cover"
                                  alt="Unchanged cover"
                                  className="w-14 h-14 rounded-xl object-cover opacity-60 border border-zinc-200 dark:border-zinc-800 shrink-0"
                                />
                              )}
                              <div className="text-xs text-zinc-700 dark:text-zinc-300 space-y-0.5 min-w-0">
                                <div>
                                  <strong>Audio/Video:</strong>{' '}
                                  {proposedMediaSrc ? 'New Replacement Uploaded' : 'Keeping Existing Media'}
                                </div>
                                <div>
                                  <strong>Cover Art Photo:</strong>{' '}
                                  {proposedCoverSrc ? 'New Artwork Photo Uploaded' : 'Keeping Existing Cover'}
                                </div>
                                {req.proposedTitle && (
                                  <div className="truncate">
                                    <strong>New Title:</strong>{' '}
                                    <span className="text-cyan-600 dark:text-cyan-400 font-bold">{req.proposedTitle}</span>
                                  </div>
                                )}
                                {req.proposedArtistName && (
                                  <div className="truncate">
                                    <strong>New Artist Name:</strong>{' '}
                                    <span className="text-cyan-600 dark:text-cyan-400 font-bold">{req.proposedArtistName}</span>
                                  </div>
                                )}
                                {req.proposedFeaturing !== undefined && (
                                  <div className="truncate">
                                    <strong>New Featuring:</strong>{' '}
                                    <span className="text-cyan-600 dark:text-cyan-400 font-bold">{req.proposedFeaturing || '(Cleared)'}</span>
                                  </div>
                                )}
                                {req.proposedProducer !== undefined && (
                                  <div className="truncate">
                                    <strong>New Producer:</strong>{' '}
                                    <span className="text-cyan-600 dark:text-cyan-400 font-bold">{req.proposedProducer || '(Cleared)'}</span>
                                  </div>
                                )}
                                {req.proposedAlbum !== undefined && (
                                  <div className="truncate">
                                    <strong>New Album:</strong>{' '}
                                    <span className="text-cyan-600 dark:text-cyan-400 font-bold">{req.proposedAlbum || '(Cleared)'}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                            {proposedMediaSrc &&
                              (isVid ? (
                                <video
                                  controls
                                  preload="metadata"
                                  src={proposedMediaSrc}
                                  className="w-full max-h-40 rounded-lg bg-black"
                                />
                              ) : (
                                <audio controls preload="metadata" src={proposedMediaSrc} className="w-full h-9" />
                              ))}
                        {req.proposedCanvasUrl && (
                          <div className="mt-3 space-y-1">
                            <div className="text-[10px] font-extrabold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                              Proposed Canvas Background Video
                            </div>
                            <video controls muted loop playsInline preload="metadata" src={req.proposedCanvasUrl} className="w-full max-h-40 rounded-lg bg-black" />
                          </div>
                        )}
                          </div>
                        </div>

                        {req.status === 'pending' ? (
                          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                              <div className="space-y-1">
                                <label className="block text-xs font-extrabold text-zinc-900 dark:text-white">
                                  KM Coins to Charge Artist Wallet (Set 0 for Free Pass, or &gt; 0 to Deduct)
                                </label>
                                <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                                  {parsedCoinCharge === 0
                                    ? '0 KM Coins selected — artist repair will pass for FREE without wallet deduction.'
                                    : `🪙 ${parsedCoinCharge.toLocaleString()} KM Coins (${formatNairaFromCoins(
                                        parsedCoinCharge,
                                        nairaRate
                                      )}) will be deducted from ${req.artistName}’s wallet.`}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {[0, 50, 100, 250, 500].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() =>
                                      setRepairCoinInputs((prev) => ({
                                        ...prev,
                                        [req.id]: String(preset),
                                      }))
                                    }
                                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono-num font-extrabold cursor-pointer ${
                                      parsedCoinCharge === preset
                                        ? 'kfx-warm-btn text-[#050505]'
                                        : 'bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-200'
                                    }`}
                                  >
                                    {preset === 0 ? '0 (Free)' : `🪙 ${preset}`}
                                  </button>
                                ))}
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  value={rawCoinInput}
                                  onChange={(e) =>
                                    setRepairCoinInputs((prev) => ({
                                      ...prev,
                                      [req.id]: e.target.value,
                                    }))
                                  }
                                  className="w-28 px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-amber-500/50 text-xs font-mono-num font-black text-center"
                                  placeholder="0"
                                />
                              </div>
                            </div>

                            {insufficientWallet && (
                              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs font-bold text-rose-600 dark:text-rose-300">
                                Artist currently has 🪙 {artistWalletCoins.toLocaleString()} KM Coins, which is less than the 🪙 {parsedCoinCharge.toLocaleString()} charge. Lower the fee (or set to 0) or ask the artist to fund their wallet first.
                              </div>
                            )}

                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                              <input
                                type="text"
                                value={rejectNote}
                                onChange={(e) =>
                                  setRepairRejectReasons((prev) => ({
                                    ...prev,
                                    [req.id]: e.target.value,
                                  }))
                                }
                                placeholder="Optional reason if declining this repair request..."
                                className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
                              />

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={isProcessing || insufficientWallet}
                                  onClick={async () => {
                                    setProcessingRepairReqId(req.id);
                                    try {
                                      await reviewMediaRepairRequest(
                                        req.id,
                                        'approved',
                                        parsedCoinCharge
                                      );
                                    } finally {
                                      setProcessingRepairReqId(null);
                                    }
                                  }}
                                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  <span>
                                    {isProcessing
                                      ? 'Applying...'
                                      : parsedCoinCharge > 0
                                      ? `Charge 🪙 ${parsedCoinCharge.toLocaleString()} & Approve`
                                      : 'Approve Free (0 Coins) & Apply'}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isProcessing}
                                  onClick={async () => {
                                    setProcessingRepairReqId(req.id);
                                    try {
                                      await reviewMediaRepairRequest(
                                        req.id,
                                        'rejected',
                                        0,
                                        rejectNote
                                      );
                                    } finally {
                                      setProcessingRepairReqId(null);
                                    }
                                  }}
                                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                  <X className="w-4 h-4" />
                                  <span>Decline</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs font-mono-num text-zinc-500 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                            <span>
                              Reviewed by {req.reviewedBy || 'Admin'} ({req.reviewedAtLabel || 'Recently'})
                            </span>
                            <span>
                              {req.status === 'approved'
                                ? (req.chargedCoins || 0) > 0
                                  ? `Charged 🪙 ${req.chargedCoins} KM Coins`
                                  : 'Passed Free (0 KM Coins)'
                                : `Declined: ${req.rejectionReason || 'Not approved'}`}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* PART B: DIRECT ADMIN CATALOG REPAIR STUDIO */}
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954] mb-1">
                Permanent Cloud Storage &amp; Vault Recovery
              </div>
              <h2 className="text-lg sm:text-xl font-black">
                Repair Media Studio (Audio, Video &amp; Cover Artwork)
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Replace or re-attach permanent cloud MP3, WAV, MP4, or cover artwork for any uploaded song or video while keeping 100% of its ID, streams, downloads, rankings, and KM Coin earnings intact.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setRepairFilterMode('all')}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  repairFilterMode === 'all'
                    ? 'kfx-neon-btn text-[#050505] shadow-sm'
                    : 'bg-zinc-100 dark:bg-[#242424] text-zinc-700 dark:text-[#B3B3B3]'
                }`}
              >
                All Uploaded Media ({uploadedMediaTracks.length})
              </button>
              <button
                type="button"
                onClick={() => setRepairFilterMode('legacy')}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  repairFilterMode === 'legacy'
                    ? 'kfx-warm-btn text-[#050505] shadow-sm'
                    : 'bg-zinc-100 dark:bg-[#242424] text-zinc-700 dark:text-[#B3B3B3]'
                }`}
              >
                Needs Cloud Repair ({legacyMediaTracks.length})
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={repairSearchQuery}
              onChange={(e) => setRepairSearchQuery(e.target.value)}
              placeholder="Search uploaded music or video by title, artist, uploader, or track ID..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs sm:text-sm"
            />
          </div>

          <div className="space-y-3">
            {filteredRepairTracks.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500 border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl">
                {repairFilterMode === 'legacy'
                  ? 'All uploaded music and videos are already backed by permanent Kamweflex Cloud Storage!'
                  : 'No uploaded tracks matched your search.'}
              </div>
            ) : (
              filteredRepairTracks.map((track) => {
                const isVideo = isTrackVideo(track);
                const activePlaying = isMediaActive(track);
                const isLegacy =
                  track.audioUrl?.startsWith('/uploads/') ||
                  track.videoUrl?.startsWith('/uploads/');
                const isOpen = adminRepairTrackId === track.id;

                return (
                  <div
                    key={track.id}
                    className={`p-4 rounded-2xl border space-y-3 transition ${
                      isLegacy
                        ? 'border-amber-500/50 bg-amber-500/5'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <ResilientImage
                          src={track.coverUrl}
                          fallbackSrc={track.originalCoverUrl}
                          storagePath={track.coverStoragePath}
                          kind={isVideo ? 'video' : 'cover'}
                          alt={track.title}
                          className="w-14 h-14 rounded-2xl object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold truncate flex flex-wrap items-center gap-2">
                            <span>{track.title}</span>
                            <span className="text-[11px] font-semibold text-zinc-500">
                              · {isVideo ? 'HD Video' : 'MP3 Audio'} · {track.status.toUpperCase()}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-500 truncate mt-0.5">
                            {track.artistName} · Uploaded by {track.uploaderName} · {track.streams.toLocaleString()} streams · {track.downloads.toLocaleString()} downloads
                          </div>
                          <div className="text-[11px] mt-1 font-semibold">
                            {isLegacy ? (
                              <span className="text-amber-600 dark:text-amber-400">
                                Legacy temporary path ({track.videoUrl || track.audioUrl}) — click Repair Media to save permanently to cloud
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                Permanent Cloud Media Verified
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePreviewMedia(track)}
                          className="px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-700 dark:text-cyan-300 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {activePlaying ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          <span>{activePlaying ? 'Pause' : isVideo ? 'Test Video' : 'Test Audio'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (isOpen) {
                              closeAdminRepairForm();
                            } else {
                              openAdminRepairForm(track);
                            }
                          }}
                          className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                            isOpen
                              ? 'bg-zinc-800 text-white'
                              : isLegacy
                              ? 'kfx-warm-btn text-[#050505] shadow-sm'
                              : 'kfx-neon-btn text-[#050505]'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{isOpen ? 'Close Repair Form' : 'Repair / Edit Media'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Inline Repair Style Row inside Admin Repair Media Studio */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200/70 dark:border-[#282828]">
                      <span className="text-xs font-bold text-zinc-500">
                        Repair Style (Current Genre:{' '}
                        <strong className="text-zinc-900 dark:text-zinc-100">{track.genre}</strong>):
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={adminStyleDrafts[track.id] ?? track.genre}
                          onChange={(e) =>
                            setAdminStyleDrafts((prev) => ({
                              ...prev,
                              [track.id]: e.target.value,
                            }))
                          }
                          className="px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs font-bold"
                        >
                          {!MUSIC_STYLES_LIST.some(
                            (s) => s.id === (adminStyleDrafts[track.id] ?? track.genre)
                          ) && (
                            <option value={adminStyleDrafts[track.id] ?? track.genre}>
                              {adminStyleDrafts[track.id] ?? track.genre}
                            </option>
                          )}
                          {MUSIC_STYLES_LIST.filter((s) => s.id !== 'All').map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={
                            savingAdminStyleId === track.id ||
                            (adminStyleDrafts[track.id] ?? track.genre) === track.genre
                          }
                          onClick={async () => {
                            const targetStyle = adminStyleDrafts[track.id] ?? track.genre;
                            setSavingAdminStyleId(track.id);
                            try {
                              await repairTrackStyle(track.id, targetStyle);
                            } finally {
                              setSavingAdminStyleId(null);
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-xl kfx-neon-btn text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-45"
                        >
                          {savingAdminStyleId === track.id ? 'Saving...' : 'Repair Style'}
                        </button>
                      </div>
                    </div>

                    {isOpen && (() => {
                      const hasNameEdits =
                        (adminRepairTitle.trim() !== '' && adminRepairTitle.trim() !== track.title) ||
                        (adminRepairArtistName.trim() !== '' && adminRepairArtistName.trim() !== track.artistName) ||
                        adminRepairFeaturing.trim() !== (track.featuring || '') ||
                        adminRepairProducer.trim() !== (track.producer || '') ||
                        adminRepairAlbum.trim() !== (track.album || '');
                      const canSaveAdminRepair =
                        adminRepairTitle.trim().length > 0 &&
                        adminRepairArtistName.trim().length > 0 &&
                        (!!adminRepairMediaFile || !!adminRepairCoverFile || hasNameEdits);

                      return (
                        <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-[#1DB954]/35 space-y-4">
                          <div className="text-xs font-extrabold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                            <Edit3 className="w-3.5 h-3.5 text-[#1DB954]" />
                            <span>
                              Repair Media, Cover Art Photo &amp; Edit Names for &ldquo;{track.title}&rdquo; (keeps ID, streams, downloads &amp; KM Coins untouched):
                            </span>
                          </div>

                          {/* Option 1: Edit Names & Credits */}
                          <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                              Edit Track Names &amp; Credits
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-bold mb-1">
                                  {isVideo ? 'Video Title *' : 'Song Title *'}
                                </label>
                                <input
                                  type="text"
                                  value={adminRepairTitle}
                                  onChange={(e) => setAdminRepairTitle(e.target.value)}
                                  maxLength={180}
                                  placeholder="Enter corrected song/video title"
                                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold mb-1">
                                  Artist Stage Name *
                                </label>
                                <input
                                  type="text"
                                  value={adminRepairArtistName}
                                  onChange={(e) => setAdminRepairArtistName(e.target.value)}
                                  maxLength={140}
                                  placeholder="Primary artist name"
                                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold mb-1">
                                  Featuring Artists (Optional)
                                </label>
                                <input
                                  type="text"
                                  value={adminRepairFeaturing}
                                  onChange={(e) => setAdminRepairFeaturing(e.target.value)}
                                  maxLength={140}
                                  placeholder="e.g. Wizkid, Burna Boy"
                                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold mb-1">
                                  Producer Name (Optional)
                                </label>
                                <input
                                  type="text"
                                  value={adminRepairProducer}
                                  onChange={(e) => setAdminRepairProducer(e.target.value)}
                                  maxLength={140}
                                  placeholder="e.g. Sarz"
                                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                                />
                              </div>
                              <div className="sm:col-span-2 lg:col-span-2">
                                <label className="block text-[11px] font-bold mb-1">
                                  Album / EP Name (Optional)
                                </label>
                                <input
                                  type="text"
                                  value={adminRepairAlbum}
                                  onChange={(e) => setAdminRepairAlbum(e.target.value)}
                                  maxLength={140}
                                  placeholder="e.g. Lagos Nights Deluxe"
                                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                                />
                              </div>
                            </div>
                          </div>

                          {/* Option 2: Repair Cover Art Photo + Option 3: Media Master */}
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                            <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-extrabold uppercase tracking-wider text-orange-500">
                                  Repair Cover Art Photo
                                </span>
                                {adminRepairCoverFile && (
                                  <button
                                    type="button"
                                    onClick={() => setAdminRepairCoverFile(null)}
                                    className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                                  >
                                    Clear Selected Photo
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="text-center space-y-1">
                                  <ResilientImage
                                    src={track.coverUrl}
                                    fallbackSrc={track.originalCoverUrl}
                                    storagePath={track.coverStoragePath}
                                    kind={isVideo ? 'video' : 'cover'}
                                    alt="Current cover art"
                                    className="w-16 h-16 rounded-xl object-cover border border-zinc-200 dark:border-zinc-800"
                                  />
                                  <div className="text-[10px] font-semibold text-zinc-500">Current</div>
                                </div>
                                {adminRepairCoverPreview && (
                                  <div className="text-center space-y-1">
                                    <img
                                      src={adminRepairCoverPreview}
                                      alt="New cover art preview"
                                      className="w-16 h-16 rounded-xl object-cover border-2 border-emerald-500 shadow-sm"
                                    />
                                    <div className="text-[10px] font-extrabold text-emerald-500">New Photo</div>
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => setAdminRepairCoverFile(e.target.files?.[0] || null)}
                                    className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-orange-600 file:text-white file:font-bold cursor-pointer"
                                  />
                                  <p className="text-[10px] text-zinc-500 mt-1">
                                    Upload a crisp JPG/PNG cover photo to replace broken or outdated artwork.
                                  </p>
                                </div>
                              </div>
                            </div>

                            <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
                              <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                                {isVideo
                                  ? 'Replacement Video File (MP4 / WebM / MOV)'
                                  : 'Replacement Audio Master (MP3 / WAV / M4A)'}
                              </div>
                              <input
                                type="file"
                                accept={isVideo ? 'video/*' : 'audio/*'}
                                onChange={(e) => setAdminRepairMediaFile(e.target.files?.[0] || null)}
                                className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#1DB954] file:text-[#050505] file:font-bold cursor-pointer"
                              />
                              <p className="text-[10px] text-zinc-500">
                                Optional: leave empty if you only want to edit names or repair cover art photo.
                              </p>
                            </div>
                          </div>

                          <UploadProgressPanel
                            activeDetail={adminRepairDetail}
                            primaryFile={adminRepairMediaFile}
                            secondaryFile={adminRepairCoverFile}
                            secondaryLabel="Replacement Cover"
                            isUploading={savingAdminRepair}
                            overallPercent={adminRepairProgress}
                            errorMessage={adminRepairError}
                            onCancel={() => adminRepairAbortRef.current?.abort()}
                          />

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={savingAdminRepair || !canSaveAdminRepair}
                              onClick={async () => {
                                const ctrl = new AbortController();
                                adminRepairAbortRef.current = ctrl;
                                setAdminRepairError(null);
                                setAdminRepairDetail(null);
                                setSavingAdminRepair(true);
                                try {
                                  const ok = await repairTrackMedia(
                                    track.id,
                                    {
                                      mediaFile: adminRepairMediaFile || undefined,
                                      coverFile: adminRepairCoverFile || undefined,
                                      title: adminRepairTitle,
                                      artistName: adminRepairArtistName,
                                      featuring: adminRepairFeaturing,
                                      producer: adminRepairProducer,
                                      album: adminRepairAlbum,
                                    },
                                    setAdminRepairProgress,
                                    {
                                      signal: ctrl.signal,
                                      onDetailedProgress: setAdminRepairDetail,
                                    }
                                  );
                                  if (ok) {
                                    setAdminRepairError(null);
                                    closeAdminRepairForm();
                                  } else {
                                    setAdminRepairError('Repair update could not be confirmed. Click Save again to retry.');
                                  }
                                } catch (repErr) {
                                  setAdminRepairError(
                                    ctrl.signal.aborted
                                      ? 'Admin repair upload canceled.'
                                      : repErr instanceof Error
                                      ? repErr.message
                                      : 'Repair upload failed. Please retry.'
                                  );
                                } finally {
                                  adminRepairAbortRef.current = null;
                                  setSavingAdminRepair(false);
                                }
                              }}
                              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                            >
                              {savingAdminRepair
                                ? `Saving Repairs (${adminRepairProgress}%)...`
                                : 'Save Permanent Repairs'}
                            </button>

                            <button
                              type="button"
                              disabled={savingAdminRepair}
                              onClick={closeAdminRepairForm}
                              className="px-3.5 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })
            )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: ANALYTICS */}
      {adminTab === AdminSectionTab.ANALYTICS && (
        <div className="space-y-5">
          {/* 4 KPI Cards matching image_Admin_dashboard.jpg */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between text-xs font-extrabold text-zinc-500 uppercase tracking-wider mb-2">
                <span>TOTAL DOWNLOADS</span>
                <Download className="w-4 h-4 text-orange-500" />
              </div>
              <div className="text-2xl sm:text-3xl font-black font-mono-num">{totalDownloads.toLocaleString()}</div>
              <div className="text-[11px] text-emerald-500 font-bold mt-1">
                +14.8% real-time MP3 velocity
              </div>
            </div>

            <div className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between text-xs font-extrabold text-zinc-500 uppercase tracking-wider mb-2">
                <span>TOTAL AUDIO STREAMS</span>
                <Headphones className="w-4 h-4 text-cyan-500" />
              </div>
              <div className="text-2xl sm:text-3xl font-black font-mono-num">{totalStreams.toLocaleString()}</div>
              <div className="text-[11px] text-cyan-500 font-bold mt-1">
                🪙 {totalPlatformCoins.toLocaleString()} KM Coins across wallets
              </div>
            </div>

            <div className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center justify-between text-xs font-extrabold text-zinc-500 uppercase tracking-wider mb-2">
                <span>MODERATION BREAKDOWN</span>
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-2xl sm:text-3xl font-black font-mono-num">
                {approvedCount} <span className="text-sm font-bold text-zinc-400">Live</span>
              </div>
              <div className="text-[11px] text-zinc-500 font-semibold mt-1">
                {pendingTracksCount} Pending • {suspendedTracksCount} Suspended
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAdminAlertsModal(true)}
              className="kf-surface rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 text-left hover:border-rose-500/50 transition cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs font-extrabold text-zinc-500 uppercase tracking-wider mb-2">
                <span>PENDING ALERTS</span>
                <Bell className="w-4 h-4 text-rose-500" />
              </div>
              <div className="text-2xl sm:text-3xl font-black text-rose-500 font-mono-num">{unreadAlertsCount}</div>
              <div className="text-[11px] text-zinc-500 font-semibold mt-1">
                {alerts.length} total notices • Click to inspect
              </div>
            </button>
          </div>

          {/* Website Live Visitor Traffic Breakdown: Online Right Now + Day, Week, Month & Year */}
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-base flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-500" />
                  <span>Website Live Audience &amp; Visitor Analytics</span>
                </h3>
                <p className="text-xs text-zinc-500">
                  Real-time people currently on Kamweflex right now plus unique visitors in the past day, week, month, and year
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Telemetry Active</span>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-1">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Online Right Now
                </div>
                <div className="text-2xl sm:text-3xl font-black font-mono-num text-emerald-600 dark:text-emerald-400">
                  {Math.max(1, presence.connectedClients).toLocaleString()}
                </div>
                <div className="text-[11px] text-zinc-500">Currently on website</div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                  Today (24 Hours)
                </div>
                <div className="text-2xl sm:text-3xl font-black font-mono-num text-zinc-900 dark:text-white">
                  {Math.max(1, presence.visitorsDay ?? presence.connectedClients).toLocaleString()}
                </div>
                <div className="text-[11px] text-zinc-500">Visited in a day</div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                  This Week (7 Days)
                </div>
                <div className="text-2xl sm:text-3xl font-black font-mono-num text-zinc-900 dark:text-white">
                  {Math.max(1, presence.visitorsWeek ?? presence.connectedClients).toLocaleString()}
                </div>
                <div className="text-[11px] text-zinc-500">Visited in a week</div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                  This Month (30 Days)
                </div>
                <div className="text-2xl sm:text-3xl font-black font-mono-num text-zinc-900 dark:text-white">
                  {Math.max(1, presence.visitorsMonth ?? presence.connectedClients).toLocaleString()}
                </div>
                <div className="text-[11px] text-zinc-500">Visited in a month</div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-1 col-span-2 sm:col-span-1">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500">
                  This Year (365 Days)
                </div>
                <div className="text-2xl sm:text-3xl font-black font-mono-num text-[#FFA42B] dark:text-[#FFD000]">
                  {Math.max(1, presence.visitorsYear ?? presence.connectedClients).toLocaleString()}
                </div>
                <div className="text-[11px] text-zinc-500">Visited in a year</div>
              </div>
            </div>
          </div>

          {/* Real-Time Activity & Growth Chart + Live Concurrent Listeners */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-base flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-orange-500" />
                    <span>Real-Time Platform Activity &amp; Growth Chart</span>
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Synchronized stream velocity vs. direct 320kbps MP3 downloads
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-bold">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" /> Streams
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> Downloads
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-48 pt-6 px-2 border-b border-zinc-200 dark:border-zinc-800">
                {growthSeries.map((pt) => {
                  const maxVal = Math.max(...growthSeries.map((g) => g.streams), 1);
                  const streamPct = Math.max(16, Math.round((pt.streams / maxVal) * 100));
                  const dlPct = Math.max(12, Math.round((pt.downloads / maxVal) * 100));
                  return (
                    <div key={pt.day} className="flex flex-col items-center gap-2 h-full justify-end">
                      <div className="w-full flex items-end justify-center gap-1 h-36">
                        <div
                          className="w-3 sm:w-4 rounded-t-md bg-cyan-500/85 transition-all"
                          style={{ height: `${streamPct}%` }}
                          title={`${pt.streams.toLocaleString()} streams`}
                        />
                        <div
                          className="w-3 sm:w-4 rounded-t-md bg-orange-500/90 transition-all"
                          style={{ height: `${dlPct}%` }}
                          title={`${pt.downloads.toLocaleString()} downloads`}
                        />
                      </div>
                      <span className="text-[11px] font-bold text-zinc-500 pb-1">{pt.day}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Music Playback & Concurrent Listeners */}
            <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-base">Live Music Playback &amp; Concurrent Listeners</h3>
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                </div>
                <p className="text-xs text-zinc-500">
                  Real-time Kamweflex session telemetry across web &amp; mobile listeners.
                </p>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="p-3.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[11px] text-zinc-500 font-bold">Connected Sockets</div>
                    <div className="text-2xl font-black text-emerald-500 mt-0.5">
                      {Math.max(1, presence.connectedClients)}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    <div className="text-[11px] text-zinc-500 font-bold">Active Streams</div>
                    <div className="text-2xl font-black text-cyan-500 mt-0.5">
                      {presence.activeListeners}
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-orange-500/10 border border-orange-500/25 space-y-1">
                  <div className="text-xs font-extrabold text-orange-500 flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5" />
                    <span>KM Coin Anti-Fraud Guard Active</span>
                  </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-300">
                    Admin streams and self-uploader streams earn <strong>0 KM Coins</strong>. Verified external listener streams credit{' '}
                    <strong>
                      +{coinEconomy.freeStreamArtistEarnCoins} KM Coin ({formatNairaFromCoins(coinEconomy.freeStreamArtistEarnCoins, nairaRate)})
                    </strong>
                    .
                  </p>
                </div>
              </div>

              <div className="text-xs text-zinc-500 flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <span>Sync Room Listeners</span>
                <span className="font-extrabold text-zinc-900 dark:text-white">{presence.syncParticipants} active</span>
              </div>
            </div>
          </div>

          {/* Real-time Download Leaderboard */}
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-base">Real-Time Download Leaderboard</h3>
                <p className="text-xs text-zinc-500">Top performing audio &amp; video releases across Kamweflex</p>
              </div>
              {canAccessTab(AdminSectionTab.APPROVAL_MODERATION) && (
                <button
                  type="button"
                  onClick={() => handleSelectAdminTab(AdminSectionTab.APPROVAL_MODERATION)}
                  className="text-xs font-extrabold text-orange-500 hover:underline cursor-pointer"
                >
                  Manage All Releases →
                </button>
              )}
            </div>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {leaderboardTracks.map((track, idx) => {
                const activePlaying = isMediaActive(track);
                const isVideo = isTrackVideo(track);
                return (
                  <div key={track.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-xs font-black text-orange-500">#{idx + 1}</span>
                      <ResilientImage
                        src={track.coverUrl}
                        fallbackSrc={track.originalCoverUrl}
                        storagePath={track.coverStoragePath}
                        kind={isVideo ? 'video' : 'cover'}
                        alt={track.title}
                        className="w-10 h-10 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold truncate flex items-center gap-1.5">
                          <span>{track.title}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                              isVideo
                                ? 'bg-purple-500/15 text-purple-500'
                                : 'bg-cyan-500/15 text-cyan-500'
                            }`}
                          >
                            {isVideo ? '🎬 VIDEO' : '🎵 MP3'}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {track.artistName} • {track.genre}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right hidden sm:block">
                        <div className="text-xs font-extrabold">{track.downloads.toLocaleString()} DLs</div>
                        <div className="text-[11px] text-zinc-500">{track.streams.toLocaleString()} streams</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePreviewMedia(track)}
                        className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-orange-600 hover:text-white transition cursor-pointer"
                        title={isVideo ? 'Watch Video' : 'Play Audio'}
                      >
                        {activePlaying ? (
                          <Pause className="w-4 h-4" />
                        ) : isVideo ? (
                          <Video className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: APPROVAL & MODERATION */}
      {adminTab === AdminSectionTab.APPROVAL_MODERATION && (
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold">Release Approval &amp; Catalog Ranking</h2>
              <p className="text-xs text-zinc-500">
                Approved tracks immediately leave the unapproved queue and go live; rejected tracks send your reason directly to the artist.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'pending', label: `Unapproved Queue (${pendingTracksCount})` },
                  { id: 'approved', label: `Approved Live (${approvedCount})` },
                  { id: 'rejected', label: `Rejected (${rejectedTracksCount})` },
                  { id: 'all', label: `All (${tracks.length})` },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setApprovalFilter(st.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    approvalFilter === st.id
                      ? 'bg-orange-600 text-white'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-Selection Bulk Action Bar for Approval & Moderation */}
          {approvalFilteredTracks.length > 0 && (
            <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-xs font-extrabold">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      approvalFilteredTracks.length > 0 &&
                      approvalFilteredTracks.every((t) => selectedTrackIds.includes(t.id))
                    }
                    onChange={() =>
                      toggleSelectAllIds(
                        approvalFilteredTracks.map((t) => t.id),
                        selectedTrackIds,
                        setSelectedTrackIds
                      )
                    }
                    className="w-4 h-4 accent-orange-600 cursor-pointer"
                  />
                  <span>Select All Visible ({approvalFilteredTracks.length})</span>
                </label>
                {selectedTrackIds.length > 0 && (
                  <>
                    <span className="px-2 py-0.5 rounded-full bg-orange-600 text-white text-[11px]">
                      {selectedTrackIds.length} Selected
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedTrackIds([])}
                      className="text-zinc-500 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>

              {selectedTrackIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedTrackIds) {
                          await moderateTrack(id, { status: 'approved' });
                        }
                        setSelectedTrackIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Approve ({selectedTrackIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedTrackIds) {
                          await moderateTrack(id, {
                            status: 'rejected',
                            rejectionReason: 'Declined during batch catalog moderation.',
                          });
                        }
                        setSelectedTrackIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Reject ({selectedTrackIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedTrackIds) {
                          await moderateTrack(id, { status: 'suspended' });
                        }
                        setSelectedTrackIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Suspend ({selectedTrackIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedTrackIds) {
                          await moderateTrack(id, { isPremium: true });
                        }
                        setSelectedTrackIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    💎 Set Premium
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedTrackIds) {
                          await moderateTrack(id, { isPremium: false });
                        }
                        setSelectedTrackIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Set Free
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      const confirmed = await requestConfirmation({
                        title: 'Are you sure you want to delete permanently?',
                        message: `${selectedTrackIds.length} selected release(s) and their media files will be permanently deleted from the server. This action cannot be undone.`,
                        confirmLabel: 'Yes',
                        cancelLabel: 'No',
                        tone: 'danger',
                      });
                      if (!confirmed) return;
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedTrackIds) {
                          await deleteTrackPermanently(id, { skipConfirm: true });
                        }
                        setSelectedTrackIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Delete ({selectedTrackIds.length})
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            {approvalFilteredTracks.length === 0 ? (
              <div className="py-10 px-4 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <div className="text-sm font-extrabold">
                  {approvalFilter === 'pending'
                    ? 'All unapproved tracks have been reviewed!'
                    : `No tracks in "${approvalFilter}" status.`}
                </div>
                <p className="text-xs text-zinc-500">
                  {approvalFilter === 'pending'
                    ? 'New artist uploads will appear here in real time.'
                    : 'Switch filter tabs above to inspect other catalog releases.'}
                </p>
              </div>
            ) : (
              approvalFilteredTracks.map((track) => {
                const activePlaying = isMediaActive(track);
                const isVideo = isTrackVideo(track);
                const isSelected = selectedTrackIds.includes(track.id);
                const isLegacyLocal = (track.videoUrl || track.audioUrl || '').startsWith('/uploads/');
                const isAdminRepairOpen = adminRepairTrackId === track.id;
                return (
                  <div
                    key={track.id}
                    className={`p-4 rounded-2xl border flex flex-col gap-3 transition ${
                      isSelected
                        ? 'border-orange-500 bg-orange-500/5'
                        : isLegacyLocal
                        ? 'border-amber-500/50 bg-amber-500/5'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectionId(track.id, setSelectedTrackIds)}
                        aria-label={`Select ${track.title}`}
                        className="w-4 h-4 accent-orange-600 shrink-0 mt-1 sm:mt-0 cursor-pointer"
                      />
                      <ResilientImage
                        src={track.coverUrl}
                        fallbackSrc={track.originalCoverUrl}
                        storagePath={track.coverStoragePath}
                        kind={isVideo ? 'video' : 'cover'}
                        alt={track.title}
                        className="w-14 h-14 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-sm truncate">{track.title}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              isVideo
                                ? 'bg-purple-500/15 text-purple-500'
                                : 'bg-cyan-500/15 text-cyan-500'
                            }`}
                          >
                            {isVideo ? '🎬 VIDEO' : '🎵 MP3'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              track.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : track.status === 'pending'
                                ? 'bg-amber-500/15 text-amber-500'
                                : 'bg-red-500/15 text-red-500'
                            }`}
                          >
                            {track.status}
                          </span>
                          {track.featured && (
                            <span className="px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-500 text-[10px] font-black">
                              FEATURED
                            </span>
                          )}
                          {track.isPremium && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-black">
                              💎 PREMIUM
                            </span>
                          )}
                          {isLegacyLocal && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 text-[10px] font-black">
                              ⚠️ Legacy /uploads Path
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-500 truncate">
                          {track.artistName} • {track.genre} • Rank #{track.rank || 99} • Earned 🪙{' '}
                          {track.kmCoinsEarned || 0} ({formatNairaFromCoins(track.kmCoinsEarned || 0, nairaRate)})
                        </div>
                        {track.status === 'rejected' && track.rejectionReason && (
                          <div className="text-[11px] font-semibold text-red-500">
                            Rejection Reason: {track.rejectionReason}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handlePreviewMedia(track)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 text-xs font-bold cursor-pointer"
                      >
                        {activePlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : isVideo ? (
                          <Video className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>{activePlaying ? 'Pause' : isVideo ? 'Watch' : 'Listen'}</span>
                      </button>

                      {!track.id.startsWith('seed-') && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isAdminRepairOpen) {
                              closeAdminRepairForm();
                            } else {
                              openAdminRepairForm(track);
                            }
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                            isLegacyLocal
                              ? 'kfx-warm-btn text-[#050505]'
                              : 'border border-zinc-300 dark:border-[#282828] text-zinc-700 dark:text-[#B3B3B3]'
                          }`}
                        >
                          {isAdminRepairOpen ? 'Cancel Repair' : 'Repair Media'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCoverStudioTrackId(track.id);
                          handleSelectAdminTab(AdminSectionTab.COVER_ART_STUDIO);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 text-orange-500 dark:text-orange-400 border border-orange-500/30 text-xs font-extrabold cursor-pointer transition"
                      >
                        <Palette className="w-3.5 h-3.5" />
                        <span>Cover Art Studio</span>
                      </button>

                      {track.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => void moderateTrack(track.id, { status: 'approved' })}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                        >
                          Approve
                        </button>
                      )}

                      {track.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingTrack(track);
                            setTrackRejectReason(
                              track.rejectionReason ||
                                'Audio bitrate is below 320kbps or release metadata/cover artwork is incomplete.'
                            );
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold cursor-pointer"
                        >
                          Reject with Reason
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void moderateTrack(track.id, { isPremium: !track.isPremium })}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${
                          track.isPremium
                            ? 'bg-amber-500 border-amber-500 text-black'
                            : 'border-amber-500/40 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {track.isPremium ? '💎 Premium ON' : 'Mark Premium'}
                      </button>

                      <button
                        type="button"
                        onClick={() => void moderateTrack(track.id, { featured: !track.featured })}
                        className="px-3 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
                      >
                        {track.featured ? 'Unfeature' : 'Feature'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void moderateTrack(track.id, { rank: Math.max(1, (track.rank || 10) - 1) })
                        }
                        className="px-2.5 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
                        title="Boost Rank"
                      >
                        Rank ↑
                      </button>

                      <button
                        type="button"
                        onClick={() => void deleteTrackPermanently(track.id)}
                        className="p-2 rounded-xl bg-red-500/15 hover:bg-red-600 hover:text-white text-red-500 transition cursor-pointer"
                        title="Delete Permanently"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    </div>

                    {isAdminRepairOpen && (() => {
                      const hasNameEdits =
                        (adminRepairTitle.trim() !== '' && adminRepairTitle.trim() !== track.title) ||
                        (adminRepairArtistName.trim() !== '' && adminRepairArtistName.trim() !== track.artistName) ||
                        adminRepairFeaturing.trim() !== (track.featuring || '') ||
                        adminRepairProducer.trim() !== (track.producer || '') ||
                        adminRepairAlbum.trim() !== (track.album || '');
                      const canSaveModRepair =
                        adminRepairTitle.trim().length > 0 &&
                        adminRepairArtistName.trim().length > 0 &&
                        (!!adminRepairMediaFile || !!adminRepairCoverFile || hasNameEdits);

                      return (
                        <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-amber-500/40 space-y-3">
                          <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-amber-600 dark:text-amber-400">
                              Repair Style for &ldquo;{track.title}&rdquo; (Current: {track.genre}):
                            </span>
                            <div className="flex items-center gap-2">
                              <select
                                value={adminStyleDrafts[track.id] ?? track.genre}
                                onChange={(e) =>
                                  setAdminStyleDrafts((prev) => ({
                                    ...prev,
                                    [track.id]: e.target.value,
                                  }))
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold"
                              >
                                {MUSIC_STYLES_LIST.filter((s) => s.id !== 'All').map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={
                                  savingAdminStyleId === track.id ||
                                  (adminStyleDrafts[track.id] ?? track.genre) === track.genre
                                }
                                onClick={async () => {
                                  const targetStyle = adminStyleDrafts[track.id] ?? track.genre;
                                  setSavingAdminStyleId(track.id);
                                  try {
                                    await repairTrackStyle(track.id, targetStyle);
                                  } finally {
                                    setSavingAdminStyleId(null);
                                  }
                                }}
                                className="px-3 py-1.5 rounded-lg kfx-neon-btn text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-45"
                              >
                                {savingAdminStyleId === track.id ? 'Saving...' : 'Save Style'}
                              </button>
                            </div>
                          </div>

                          <div className="text-xs font-extrabold text-zinc-800 dark:text-zinc-200">
                            Admin Permanent Cloud Media, Cover Photo &amp; Name Repair for &ldquo;{track.title}&rdquo; (preserves ID, streams, downloads &amp; KM Coins):
                          </div>

                          <div className="p-3 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2">
                            <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                              Edit Track Names &amp; Credits
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              <div>
                                <label className="block text-[11px] font-bold mb-1">
                                  {isVideo ? 'Video Title *' : 'Song Title *'}
                                </label>
                                <input
                                  type="text"
                                  value={adminRepairTitle}
                                  onChange={(e) => setAdminRepairTitle(e.target.value)}
                                  maxLength={180}
                                  className="w-full px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold mb-1">
                                  Artist Stage Name *
                                </label>
                                <input
                                  type="text"
                                  value={adminRepairArtistName}
                                  onChange={(e) => setAdminRepairArtistName(e.target.value)}
                                  maxLength={140}
                                  className="w-full px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold mb-1">
                                  Featuring Artists
                                </label>
                                <input
                                  type="text"
                                  value={adminRepairFeaturing}
                                  onChange={(e) => setAdminRepairFeaturing(e.target.value)}
                                  maxLength={140}
                                  placeholder="Optional"
                                  className="w-full px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-bold mb-1">
                                  Producer Name
                                </label>
                                <input
                                  type="text"
                                  value={adminRepairProducer}
                                  onChange={(e) => setAdminRepairProducer(e.target.value)}
                                  maxLength={140}
                                  placeholder="Optional"
                                  className="w-full px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-bold mb-1">
                                  Album / EP Name
                                </label>
                                <input
                                  type="text"
                                  value={adminRepairAlbum}
                                  onChange={(e) => setAdminRepairAlbum(e.target.value)}
                                  maxLength={140}
                                  placeholder="Optional"
                                  className="w-full px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-bold mb-1">
                                {isVideo ? 'Replacement Video (MP4 / WebM)' : 'Replacement Audio (MP3 / WAV)'}
                              </label>
                              <input
                                type="file"
                                accept={isVideo ? 'video/*' : 'audio/*'}
                                onChange={(e) => setAdminRepairMediaFile(e.target.files?.[0] || null)}
                                className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#1DB954] file:text-[#050505] file:font-bold"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <label className="block text-[11px] font-bold">
                                  Repair Cover Art Photo (Optional)
                                </label>
                                {adminRepairCoverFile && (
                                  <button
                                    type="button"
                                    onClick={() => setAdminRepairCoverFile(null)}
                                    className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                                  >
                                    Clear Photo
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-2.5">
                                <ResilientImage
                                  src={adminRepairCoverPreview || track.coverUrl}
                                  fallbackSrc={track.originalCoverUrl}
                                  storagePath={track.coverStoragePath}
                                  kind={isVideo ? 'video' : 'cover'}
                                  alt="Cover preview"
                                  className={`w-11 h-11 rounded-lg object-cover shrink-0 ${
                                    adminRepairCoverPreview
                                      ? 'border-2 border-emerald-500'
                                      : 'border border-zinc-200 dark:border-zinc-800'
                                  }`}
                                />
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => setAdminRepairCoverFile(e.target.files?.[0] || null)}
                                  className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-zinc-200 dark:file:bg-zinc-800 file:font-bold"
                                />
                              </div>
                            </div>
                          </div>

                          <UploadProgressPanel
                            activeDetail={adminRepairDetail}
                            primaryFile={adminRepairMediaFile}
                            secondaryFile={adminRepairCoverFile}
                            secondaryLabel="Replacement Cover"
                            isUploading={savingAdminRepair}
                            overallPercent={adminRepairProgress}
                            errorMessage={adminRepairError}
                            onCancel={() => adminRepairAbortRef.current?.abort()}
                          />
                          <button
                            type="button"
                            disabled={savingAdminRepair || !canSaveModRepair}
                            onClick={async () => {
                              const ctrl = new AbortController();
                              adminRepairAbortRef.current = ctrl;
                              setAdminRepairError(null);
                              setAdminRepairDetail(null);
                              setSavingAdminRepair(true);
                              try {
                                const ok = await repairTrackMedia(
                                  track.id,
                                  {
                                    mediaFile: adminRepairMediaFile || undefined,
                                    coverFile: adminRepairCoverFile || undefined,
                                    title: adminRepairTitle,
                                    artistName: adminRepairArtistName,
                                    featuring: adminRepairFeaturing,
                                    producer: adminRepairProducer,
                                    album: adminRepairAlbum,
                                  },
                                  setAdminRepairProgress,
                                  {
                                    signal: ctrl.signal,
                                    onDetailedProgress: setAdminRepairDetail,
                                  }
                                );
                                if (ok) {
                                  setAdminRepairError(null);
                                  closeAdminRepairForm();
                                } else {
                                  setAdminRepairError('Repair update could not be confirmed. Click Save again to retry.');
                                }
                              } catch (repErr) {
                                setAdminRepairError(
                                  ctrl.signal.aborted
                                    ? 'Admin repair upload canceled.'
                                    : repErr instanceof Error
                                    ? repErr.message
                                    : 'Repair upload failed. Please retry.'
                                );
                              } finally {
                                adminRepairAbortRef.current = null;
                                setSavingAdminRepair(false);
                              }
                            }}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            {savingAdminRepair
                              ? `Saving Permanently (${adminRepairProgress}%)...`
                              : 'Save Permanent Repairs'}
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MUSIC MODERATION & SUSPENSION (matches image_view_of_suspension.jpg) */}
      {adminTab === AdminSectionTab.MUSIC_MODERATION_SUSPENSION && (
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-red-500 text-xs font-black uppercase tracking-wider mb-1">
                <ShieldAlert className="w-4 h-4" />
                <span>CONTENT SAFETY &amp; DMCA ENFORCEMENT</span>
              </div>
              <h2 className="text-lg sm:text-xl font-black">
                Music Moderation, User Reports &amp; Suspension Panel
              </h2>
              <p className="text-xs text-zinc-500">
                Suspend reported tracks immediately from public feeds or restore verified releases.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {([
                { id: 'all', label: `All Music (${tracks.length})` },
                {
                  id: 'suspended',
                  label: `Suspended Tracks (${tracks.filter((t) => t.status === 'suspended').length})`,
                },
                {
                  id: 'flagged',
                  label: `User Flagged (${tracks.filter((t) => t.flagged).length})`,
                },
              ] as const).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setSuspensionFilter(pill.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                    suspensionFilter === pill.id
                      ? 'bg-red-600 text-white shadow-md shadow-red-600/25'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={suspensionQuery}
              onChange={(e) => setSuspensionQuery(e.target.value)}
              placeholder="Search track title, artist name, or genre to inspect or suspend..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs sm:text-sm"
            />
          </div>

          {/* Multi-Selection Bulk Action Bar for Music Moderation & Suspension */}
          {suspensionFilteredTracks.length > 0 && (
            <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-xs font-extrabold">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      suspensionFilteredTracks.length > 0 &&
                      suspensionFilteredTracks.every((t) => selectedTrackIds.includes(t.id))
                    }
                    onChange={() =>
                      toggleSelectAllIds(
                        suspensionFilteredTracks.map((t) => t.id),
                        selectedTrackIds,
                        setSelectedTrackIds
                      )
                    }
                    className="w-4 h-4 accent-red-600 cursor-pointer"
                  />
                  <span>Select All Visible ({suspensionFilteredTracks.length})</span>
                </label>
                {selectedTrackIds.length > 0 && (
                  <>
                    <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[11px]">
                      {selectedTrackIds.length} Selected
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedTrackIds([])}
                      className="text-zinc-500 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>

              {selectedTrackIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedTrackIds) {
                          await moderateTrack(id, { status: 'suspended' });
                        }
                        setSelectedTrackIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Suspend Selected ({selectedTrackIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedTrackIds) {
                          await moderateTrack(id, { status: 'approved', flagged: false });
                        }
                        setSelectedTrackIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Lift Suspension ({selectedTrackIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedTrackIds) {
                          await moderateTrack(id, { flagged: false });
                        }
                        setSelectedTrackIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Clear Flags
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      const confirmed = await requestConfirmation({
                        title: 'Are you sure you want to delete permanently?',
                        message: `${selectedTrackIds.length} selected release(s) and their media files will be permanently deleted from the server. This action cannot be undone.`,
                        confirmLabel: 'Yes',
                        cancelLabel: 'No',
                        tone: 'danger',
                      });
                      if (!confirmed) return;
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedTrackIds) {
                          await deleteTrackPermanently(id, { skipConfirm: true });
                        }
                        setSelectedTrackIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-800 hover:bg-red-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Delete ({selectedTrackIds.length})
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            {suspensionFilteredTracks.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500">
                No tracks match this moderation filter.
              </div>
            ) : (
              suspensionFilteredTracks.map((track) => {
                const isSuspended = track.status === 'suspended';
                const activePlaying = isMediaActive(track);
                const isVideo = isTrackVideo(track);
                const isSelected = selectedTrackIds.includes(track.id);
                return (
                  <div
                    key={track.id}
                    className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition ${
                      isSelected
                        ? 'border-orange-500 bg-orange-500/5'
                        : isSuspended
                        ? 'border-red-500/40 bg-red-500/5'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectionId(track.id, setSelectedTrackIds)}
                        aria-label={`Select ${track.title}`}
                        className="w-4 h-4 accent-red-600 shrink-0 cursor-pointer"
                      />
                      <ResilientImage
                        src={track.coverUrl}
                        fallbackSrc={track.originalCoverUrl}
                        storagePath={track.coverStoragePath}
                        kind={isVideo ? 'video' : 'cover'}
                        alt={track.title}
                        className="w-14 h-14 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-sm truncate">{track.title}</span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                              isVideo
                                ? 'bg-purple-500/15 text-purple-500'
                                : 'bg-cyan-500/15 text-cyan-500'
                            }`}
                          >
                            {isVideo ? '🎬 VIDEO' : '🎵 MP3'}
                          </span>
                          {isSuspended && (
                            <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black">
                              SUSPENDED
                            </span>
                          )}
                          {track.flagged && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-500 text-[10px] font-black">
                              <Flag className="w-3 h-3" /> USER FLAGGED
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-500 truncate mt-0.5">
                          {track.artistName} • {track.genre} • {track.streams.toLocaleString()} streams
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePreviewMedia(track)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-extrabold cursor-pointer"
                      >
                        {activePlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : isVideo ? (
                          <Video className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>{activePlaying ? 'Pause' : isVideo ? 'Watch Video' : 'Listen Audio'}</span>
                      </button>

                      {track.flagged && (
                        <button
                          type="button"
                          onClick={() => moderateTrack(track.id, { flagged: false })}
                          className="px-3 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
                        >
                          Clear Flag
                        </button>
                      )}

                      {isSuspended ? (
                        <button
                          type="button"
                          onClick={() => moderateTrack(track.id, { status: 'approved', flagged: false })}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Lift Suspension</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => moderateTrack(track.id, { status: 'suspended' })}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold shadow-sm shadow-red-600/20 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Put on Suspension</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SEARCH & DELETE FILE */}
      {adminTab === AdminSectionTab.SEARCH_DELETE_FILE && (
        <div className="space-y-5">
          <Suspense fallback={<AdminSubPanelFallback />}>
            <AdminStorageHealthPanel />
          </Suspense>
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold">Search, Audition &amp; Permanently Delete Files</h2>
                <p className="text-xs text-zinc-500">
                  Search all Kamweflex catalog masters and uploaded media files to listen or permanently purge.
                </p>
              </div>
            <button
              type="button"
              onClick={loadServerFiles}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`} />
              <span>Refresh Storage Bucket</span>
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={fileSearchQuery}
              onChange={(e) => setFileSearchQuery(e.target.value)}
              placeholder="Search by track title, artist, track ID, or uploaded filename..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs sm:text-sm"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <label className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-zinc-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      fileFilteredTracks.length > 0 &&
                      fileFilteredTracks.every((t) => selectedTrackIds.includes(t.id))
                    }
                    onChange={() =>
                      toggleSelectAllIds(
                        fileFilteredTracks.map((t) => t.id),
                        selectedTrackIds,
                        setSelectedTrackIds
                      )
                    }
                    className="w-4 h-4 accent-orange-600 cursor-pointer"
                  />
                  <span>Catalog Tracks ({fileFilteredTracks.length})</span>
                </label>
              </div>
              {selectedTrackIds.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedTrackIds([])}
                    className="text-xs font-bold text-zinc-500 hover:underline cursor-pointer"
                  >
                    Clear ({selectedTrackIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      const confirmed = await requestConfirmation({
                        title: 'Are you sure you want to delete permanently?',
                        message: `${selectedTrackIds.length} selected catalog track(s) and their media files will be permanently deleted from the server. This action cannot be undone.`,
                        confirmLabel: 'Yes',
                        cancelLabel: 'No',
                        tone: 'danger',
                      });
                      if (!confirmed) return;
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedTrackIds) {
                          await deleteTrackPermanently(id, { skipConfirm: true });
                        }
                        setSelectedTrackIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Selected Tracks ({selectedTrackIds.length})</span>
                  </button>
                </div>
              )}
            </div>
            {fileFilteredTracks.map((t) => {
              const activePlaying = isMediaActive(t);
              const isVideo = isTrackVideo(t);
              const isSelected = selectedTrackIds.includes(t.id);
              return (
                <div
                  key={t.id}
                  className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition ${
                    isSelected
                      ? 'border-orange-500 bg-orange-500/5'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectionId(t.id, setSelectedTrackIds)}
                      aria-label={`Select ${t.title}`}
                      className="w-4 h-4 accent-orange-600 shrink-0 cursor-pointer"
                    />
                    {isVideo ? (
                      <Video className="w-5 h-5 text-purple-500 shrink-0" />
                    ) : (
                      <FileAudio className="w-5 h-5 text-orange-500 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold truncate flex items-center gap-1.5">
                        <span>{t.title}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                            isVideo
                              ? 'bg-purple-500/15 text-purple-500'
                              : 'bg-cyan-500/15 text-cyan-500'
                          }`}
                        >
                          {isVideo ? '🎬 VIDEO' : '🎵 MP3'}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate">
                        {t.artistName} • ID: {t.id}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePreviewMedia(t)}
                      className="px-3 py-1.5 rounded-xl bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 text-xs font-bold cursor-pointer"
                    >
                      {activePlaying ? 'Pause' : isVideo ? 'Watch' : 'Listen'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTrackPermanently(t.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredServerFiles.length > 0 && (
            <div className="space-y-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-zinc-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      filteredServerFiles.length > 0 &&
                      filteredServerFiles.every((f) => selectedServerFileIds.includes(f.id))
                    }
                    onChange={() =>
                      toggleSelectAllIds(
                        filteredServerFiles.map((f) => f.id),
                        selectedServerFileIds,
                        setSelectedServerFileIds
                      )
                    }
                    className="w-4 h-4 accent-orange-600 cursor-pointer"
                  />
                  <span>Direct Uploaded Storage Objects ({filteredServerFiles.length})</span>
                </label>

                {selectedServerFileIds.length > 0 && (
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      const confirmed = await requestConfirmation({
                        title: 'Are you sure you want to delete permanently?',
                        message: `${selectedServerFileIds.length} uploaded file(s) will be permanently deleted from server storage. This action cannot be undone.`,
                        confirmLabel: 'Yes',
                        cancelLabel: 'No',
                        tone: 'danger',
                      });
                      if (!confirmed) return;
                      setRunningBulkAction(true);
                      try {
                        for (const id of selectedServerFileIds) {
                          await handleDeleteServerFile(id, true);
                        }
                        setSelectedServerFileIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Purge Selected Files ({selectedServerFileIds.length})</span>
                  </button>
                )}
              </div>

              {filteredServerFiles.map((f) => {
                const isSelected = selectedServerFileIds.includes(f.id);
                return (
                  <div
                    key={f.id}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'border-orange-500 bg-orange-500/5'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectionId(f.id, setSelectedServerFileIds)}
                        className="w-4 h-4 accent-orange-600 shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">
                          {f.originalName || f.id}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {f.mimeType} • {((f.sizeBytes || 0) / 1024).toFixed(1)} KB
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteServerFile(f.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Purge File</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </div>
      )}

      {/* TAB 5: MASTER CONTROLS (7 Toggles in Grid View) */}
      {adminTab === AdminSectionTab.MASTER_CONTROLS && (
        <div className="space-y-4">
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800">
            <h2 className="text-lg font-extrabold">Platform Master Controls (Real-Time Feature Switches)</h2>
            <p className="text-xs text-zinc-500 mt-1">
              Toggle any capability below to immediately enable or lock that workflow across all Artist Dashboards and Guest sessions.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-5">
              {MASTER_CONTROL_META.map((item) => {
                const enabled = masterControls[item.key];
                return (
                  <div
                    key={item.key}
                    className={`p-5 rounded-2xl border transition flex flex-col justify-between gap-4 ${
                      enabled
                        ? 'border-emerald-500/35 bg-emerald-500/5'
                        : 'border-red-500/35 bg-red-500/5'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            enabled
                              ? 'bg-emerald-500/20 text-emerald-500'
                              : 'bg-red-500/20 text-red-500'
                          }`}
                        >
                          {enabled ? 'ENABLED LIVE' : 'LOCKED BY ADMIN'}
                        </span>
                      </div>
                      <h3 className="font-extrabold text-sm">{item.title}</h3>
                      <p className="text-xs text-zinc-500 mt-1">{item.description}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleMasterControl(item.key)}
                      className={`w-full py-2.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                        enabled
                          ? 'bg-zinc-900 dark:bg-zinc-800 text-white hover:bg-red-600'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      {enabled ? 'Disable Feature' : 'Enable Feature'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Native Android App (APK) Release Link & Upload Panel */}
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-[#1DB954]" />
                  <span>Native Android App (APK) Distribution Link</span>
                </h2>
                <p className="text-xs text-zinc-500 mt-1">
                  Configure the download URL shown inside every Artist Dashboard, or download/upload the compiled <code>.apk</code> at <code>/kamweflex.apk</code>
                  {liveApkInfo?.available
                    ? liveApkInfo.binaryBuildPending
                      ? ` (Target: v${liveApkInfo.versionName || '2.5.5'} — currently serving v${liveApkInfo.compiledVersionName || '2.5.3'} until GitHub Actions or Admin Upload updates the compiled .apk${
                          formatApkSizeMb(liveApkInfo.sizeBytes)
                            ? ` • ${formatApkSizeMb(liveApkInfo.sizeBytes)}`
                            : ''
                        }).`
                      : ` (Connected: v${liveApkInfo.versionName || '2.5.5'}${
                          formatApkSizeMb(liveApkInfo.sizeBytes)
                            ? ` • ${formatApkSizeMb(liveApkInfo.sizeBytes)}`
                            : ''
                        }).`
                    : '.'}
                </p>
              </div>
              {(() => {
                const targetUrl = resolveDashboardApkUrl(masterControls.androidApkUrl, liveApkInfo);
                const ready =
                  Boolean(targetUrl) &&
                  (isExplicitExternalApkUrl(masterControls.androidApkUrl) || liveApkInfo?.available !== false);
                return (
                  <a
                    href={ready ? targetUrl : '#apk-unavailable'}
                    download={ready ? 'Kamweflex-Android.apk' : undefined}
                    onClick={async (e) => {
                      if (!ready) {
                        e.preventDefault();
                        pushToast(
                          'APK binary is excluded from Firebase Hosting. Enter an external https:// release URL below or download from the local/Express server.',
                          'warning'
                        );
                        return;
                      }
                      if (isRunningInsideIframe() || isLocalApkPath(targetUrl)) {
                        e.preventDefault();
                        pushToast('Preparing signed Kamweflex-Android.apk download...', 'info');
                        const res = await downloadAndroidApkFile(targetUrl, 'Kamweflex-Android.apk');
                        if (res === 'unavailable') {
                          pushToast('APK binary is not hosted on this static domain yet.', 'warning');
                        } else {
                          pushToast('Downloading Kamweflex-Android.apk!', 'success');
                        }
                      } else {
                        pushToast('Downloading Kamweflex-Android.apk...', 'success');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Connected APK</span>
                  </a>
                );
              })()}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-zinc-500 mb-1">
                  APK Download URL (leave blank to serve /kamweflex.apk)
                </label>
                <input
                  type="url"
                  value={apkUrlInput}
                  onChange={(e) => setApkUrlInput(e.target.value)}
                  placeholder="/kamweflex.apk or https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-500 mb-1">
                  App Version
                </label>
                <input
                  type="text"
                  value={apkVersionInput}
                  onChange={(e) => setApkVersionInput(e.target.value)}
                  placeholder="2.5.5"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={savingApkSettings}
                onClick={async () => {
                  setSavingApkSettings(true);
                  await saveAndroidApkSettings(apkUrlInput, apkVersionInput);
                  setSavingApkSettings(false);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {savingApkSettings ? 'Saving Link...' : 'Save Android APK Link'}
              </button>

              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 text-white text-xs font-extrabold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingApkBinary ? 'Uploading APK...' : 'Upload .apk Binary to Server'}</span>
                <input
                  type="file"
                  accept=".apk,application/vnd.android.package-archive"
                  className="hidden"
                  disabled={uploadingApkBinary}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingApkBinary(true);
                    try {
                      const headers = await getFirebaseAuthHeaders();
                      const form = new FormData();
                      form.append('apk', file);
                      const resp = await fetch(resolveApiUrl('/api/admin/android-apk/upload'), {
                        method: 'POST',
                        headers,
                        body: form,
                      });
                      const json = await resp.json().catch(() => ({}));
                      if (!resp.ok || !json.ok) {
                        pushToast(json.error || 'Could not upload APK binary.', 'error');
                      } else {
                        setApkUrlInput('/kamweflex.apk');
                        await saveAndroidApkSettings('/kamweflex.apk', apkVersionInput);
                        const refreshedInfo = await fetchAndroidApkInfo().catch(() => null);
                        if (refreshedInfo) setLiveApkInfo(refreshedInfo);
                        pushToast('Uploaded Kamweflex-Android.apk to /kamweflex.apk!', 'success');
                      }
                    } catch (err: any) {
                      pushToast(err?.message || 'APK upload failed.', 'error');
                    } finally {
                      setUploadingApkBinary(false);
                    }
                  }}
                />
              </label>
            </div>
          </div>

          {/* Dedicated Admin-Only Android App (Kamweflex Admin APK) Panel */}
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-orange-500/35 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-orange-500" />
                  <span>Kamweflex Admin App (APK — Admins Only)</span>
                </h2>
                <p className="text-xs text-zinc-500 mt-1">
                  Isolated Android admin panel app (<code>com.kamweflex.admin</code>). Protected by Firebase Administrator authentication so listeners, artists, and public visitors cannot access or download it
                  {liveAdminApkInfo?.available
                    ? ` (Ready: v${liveAdminApkInfo.versionName || '1.0.0'}${
                        formatApkSizeMb(liveAdminApkInfo.sizeBytes)
                          ? ` • ${formatApkSizeMb(liveAdminApkInfo.sizeBytes)}`
                          : ''
                      }).`
                    : ' (Push to GitHub Actions to compile Kamweflex-Admin.apk, or upload the compiled binary below).'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleDownloadAdminOnlyApk()}
                disabled={downloadingAdminApk}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold shadow-lg shadow-orange-600/20 cursor-pointer disabled:opacity-60"
              >
                <Download className={`w-3.5 h-3.5 ${downloadingAdminApk ? 'animate-bounce' : ''}`} />
                <span>{downloadingAdminApk ? 'Downloading Admin APK...' : 'Download Kamweflex-Admin.apk'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Admin-Authenticated Endpoint
                </div>
                <div className="mt-1 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 break-all">
                  {resolveApiUrl('/api/admin/android-admin-apk/download')}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Build &amp; Access Status
                </div>
                <div className="mt-1 font-bold">
                  {liveAdminApkInfo?.available
                    ? `Verified Admin Package v${liveAdminApkInfo.versionName || '1.0.0'}`
                    : 'Awaiting GitHub Build / Manual Admin Upload'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 text-white text-xs font-extrabold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingAdminApkBinary
                    ? 'Uploading Admin APK...'
                    : 'Upload Compiled Kamweflex-Admin.apk to Server'}
                </span>
                <input
                  type="file"
                  accept=".apk,application/vnd.android.package-archive"
                  className="hidden"
                  disabled={uploadingAdminApkBinary}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingAdminApkBinary(true);
                    try {
                      const headers = await getFirebaseAuthHeaders();
                      const form = new FormData();
                      form.append('apk', file);
                      const resp = await fetch(resolveApiUrl('/api/admin/android-admin-apk/upload'), {
                        method: 'POST',
                        headers,
                        body: form,
                      });
                      const json = await resp.json().catch(() => ({}));
                      if (!resp.ok || !json.ok) {
                        pushToast(json.error || 'Could not upload Admin APK binary.', 'error');
                      } else {
                        const refreshed = await fetchAdminApkInfo(getFirebaseAuthHeaders).catch(() => null);
                        if (refreshed) setLiveAdminApkInfo(refreshed);
                        pushToast('Uploaded Kamweflex-Admin.apk! Verified admins can now download it.', 'success');
                      }
                    } catch (err: any) {
                      pushToast(err?.message || 'Admin APK upload failed.', 'error');
                    } finally {
                      setUploadingAdminApkBinary(false);
                    }
                  }}
                />
              </label>
            </div>
          </div>

          {/* Android & Web Push Notification Broadcast Studio (Event-Driven FCM + Service Worker) */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!pushTitle.trim() || !pushBody.trim()) {
                pushToast('Enter a notification title and message body first.', 'warning');
                return;
              }
              setSendingPushBroadcast(true);
              try {
                await sendAdminBroadcastNotification({
                  category: pushCategory,
                  title: pushTitle.trim(),
                  body: pushBody.trim(),
                  imageUrl: pushImageUrl.trim() || undefined,
                  deepLinkPage: pushDeepLinkPage,
                  relatedTrackId: pushTrackId || undefined,
                });
                setPushTitle('');
                setPushBody('');
              } finally {
                setSendingPushBroadcast(false);
              }
            }}
            className="kf-surface rounded-3xl p-5 sm:p-6 border border-cyan-500/35 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="inline-flex items-center gap-1.5 text-cyan-500 text-xs font-black uppercase tracking-wider">
                  <Bell className="w-4 h-4" />
                  <span>ANDROID &amp; WEB PUSH NOTIFICATION STUDIO (FCM + SERVICE WORKER)</span>
                </div>
                <h3 className="text-base sm:text-lg font-extrabold mt-0.5">
                  Send New Release Alerts &amp; Platform Announcements to Phone Notification Bars
                </h3>
                <p className="text-xs text-zinc-500">
                  Event-driven notifications respect user Notification Preferences, deduplicate automatically, and deep-link straight to the song, video, or page when tapped on Android or Web.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-extrabold mb-1">Notification Channel / Type</label>
                <select
                  value={pushCategory}
                  onChange={(e) => setPushCategory(e.target.value as UserNotificationCategory)}
                  className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold"
                >
                  <option value="new_release">New Music / Video Release</option>
                  <option value="announcement">Official Platform Announcement</option>
                  <option value="account">Account &amp; Wallet Notice</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1">
                  Auto-Fill From Approved Release (Optional)
                </label>
                <select
                  value={pushTrackId}
                  onChange={(e) => {
                    const tid = e.target.value;
                    setPushTrackId(tid);
                    const found = tracks.find((t) => t.id === tid);
                    if (found) {
                      setPushCategory('new_release');
                      setPushTitle(`New ${found.mediaType === 'video' ? 'Video' : 'Music'}: ${found.title}`);
                      setPushBody(
                        `${found.artistName} just dropped "${found.title}" (${found.genre}) on Kamweflex — tap to ${
                          found.mediaType === 'video' ? 'watch' : 'play'
                        } now!`
                      );
                      setPushImageUrl(found.coverUrl || '');
                      setPushDeepLinkPage(
                        found.mediaType === 'video' ? ActivePageView.VIDEOS : ActivePageView.HOME
                      );
                    }
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold"
                >
                  <option value="">-- Custom message (no track attached) --</option>
                  {tracks
                    .filter((t) => t.status === 'approved')
                    .slice(0, 40)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} — {t.artistName} ({t.genre})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold mb-1">Deep-Link Target Page</label>
                <select
                  value={pushDeepLinkPage}
                  onChange={(e) => setPushDeepLinkPage(e.target.value as ActivePageView)}
                  className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold"
                >
                  <option value={ActivePageView.HOME}>Home Music Feed</option>
                  <option value={ActivePageView.VIDEOS}>Music Videos Hub</option>
                  <option value={ActivePageView.SPOTIFY}>Spotify Streaming Hub</option>
                  <option value={ActivePageView.ARTIST_DASHBOARD}>Artist Dashboard</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                value={pushTitle}
                onChange={(e) => setPushTitle(e.target.value)}
                placeholder="Notification Title (e.g. New Afrobeats Anthem Live Now!)"
                className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs sm:text-sm font-bold"
              />
              <input
                type="text"
                value={pushImageUrl}
                onChange={(e) => setPushImageUrl(e.target.value)}
                placeholder="Optional Cover / Banner Image URL"
                className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={pushBody}
                onChange={(e) => setPushBody(e.target.value)}
                placeholder="Notification body message displayed in the Android & Web notification tray..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={sendingPushBroadcast}
                className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {sendingPushBroadcast ? 'Dispatching Push...' : 'Send Push Notification'}
                </span>
              </button>
            </div>
          </form>

          {/* Quick Redirect Card to Dedicated KM Coin & Economy Tab */}
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-amber-500 text-xs font-black uppercase tracking-wider">
                <Coins className="w-4 h-4" />
                <span>KM COIN &amp; ECONOMY HAS ITS OWN DEDICATED SECTION</span>
              </div>
              <h3 className="text-base sm:text-lg font-extrabold">
                Active Rate: {coinEconomy.coinUnitAmount ?? 1} KM Coin = ₦
                {coinEconomy.nairaUnitAmount ?? coinEconomy.nairaPerCoin} (1 Coin = ₦
                {nairaRate.toFixed(2)})
              </h3>
              <p className="text-xs text-zinc-500">
                All coin conversion controls (Coin↔Naira), Free/Paid/Disabled upload policies, desired upload/stream/download prices, user coin gifting, and live coin transaction activities now live inside the dedicated <strong>KM Coin &amp; Economy</strong> tab.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleSelectAdminTab(AdminSectionTab.COIN_ECONOMY)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-black text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer shrink-0"
            >
              <Coins className="w-4 h-4" />
              <span>Open KM Coin &amp; Economy →</span>
            </button>
          </div>
        </div>
      )}

      {/* DEDICATED TAB: KM COIN & ECONOMY (All Coin Features, Two-Way Coin<->Naira Conversion, Prices, Wallets & Activities) */}
      {adminTab === AdminSectionTab.COIN_ECONOMY &&
        (() => {
          const safeCoinUnit = Math.max(0.01, Number(econCoinUnit) || 1);
          const safeNairaUnit = Math.max(0.01, Number(econNairaUnit) || 1);
          const liveEffectiveRate = getSafeNairaRate(safeNairaUnit / safeCoinUnit);
          const coinsPerOneNaira = Math.round((1 / liveEffectiveRate) * 10000) / 10000;

          const updateCoinUnitAndSync = (nextVal: string) => {
            setEconCoinUnit(nextVal);
            const c = Math.max(0.01, Number(nextVal) || 1);
            const n = Math.max(0.01, Number(econNairaUnit) || 1);
            const rate = Math.round((n / c) * 10000) / 10000;
            setEconNairaPerCoin(String(rate));
            setCalcNairaInput(String(Math.round((Number(calcCoinsInput) || 0) * rate * 100) / 100));
          };

          const updateNairaUnitAndSync = (nextVal: string) => {
            setEconNairaUnit(nextVal);
            const c = Math.max(0.01, Number(econCoinUnit) || 1);
            const n = Math.max(0.01, Number(nextVal) || 1);
            const rate = Math.round((n / c) * 10000) / 10000;
            setEconNairaPerCoin(String(rate));
            setCalcNairaInput(String(Math.round((Number(calcCoinsInput) || 0) * rate * 100) / 100));
          };

          const filteredCoinUsers = users.filter((u) => {
            if (!coinSectionUserSearch.trim()) return true;
            const q = coinSectionUserSearch.toLowerCase();
            return (
              u.displayName.toLowerCase().includes(q) ||
              (u.stageName || '').toLowerCase().includes(q) ||
              u.uid.toLowerCase().includes(q)
            );
          });

          const filteredCoinTransactions = transactions.filter((tx) => {
            if (coinSectionTxFilter === 'pending') return tx.status === 'pending';
            if (coinSectionTxFilter === 'completed') return tx.status === 'completed';
            return true;
          });

          return (
            <div className="space-y-6">
              {/* Top Summary Banner */}
              <div className="rounded-3xl bg-gradient-to-r from-zinc-950 via-stone-950 to-amber-950 text-white p-5 sm:p-6 border border-amber-500/35 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-amber-400 text-xs font-black uppercase tracking-wider">
                    <Coins className="w-4 h-4" />
                    <span>DEDICATED KM COIN 🪙 MONETIZATION &amp; CONVERSION COMMAND CENTER</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black">
                    {safeCoinUnit} KM Coin{safeCoinUnit === 1 ? '' : 's'} = ₦
                    {safeNairaUnit.toLocaleString()} Naira{' '}
                    <span className="text-amber-400 text-sm sm:text-base font-extrabold">
                      (1 Coin = ₦{liveEffectiveRate.toFixed(2)} • ₦1 = {coinsPerOneNaira} Coin)
                    </span>
                  </h2>
                  <p className="text-xs text-zinc-300">
                    Raise or drop the value of KM Coin or Naira anytime, configure desired upload/stream/download prices, gift coins or 1-slot free premium uploads, and audit every coin transaction in one place.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 shrink-0">
                  <div className="px-3.5 py-2.5 rounded-2xl bg-white/5 border border-white/10">
                    <div className="text-[10px] uppercase font-bold text-zinc-400">
                      Total User Coins
                    </div>
                    <div className="text-sm font-mono-num font-black text-amber-400">
                      🪙 {totalPlatformCoins.toLocaleString()}
                    </div>
                    <div className="text-[10px] font-mono-num text-emerald-400">
                      {formatNairaFromCoins(totalPlatformCoins, liveEffectiveRate)}
                    </div>
                  </div>
                  <div className="px-3.5 py-2.5 rounded-2xl bg-white/5 border border-white/10">
                    <div className="text-[10px] uppercase font-bold text-zinc-400">
                      Pending Payouts
                    </div>
                    <div className="text-sm font-mono-num font-black text-orange-400">
                      {pendingWithdrawalsCount} Request{pendingWithdrawalsCount === 1 ? '' : 's'}
                    </div>
                    <div className="text-[10px] text-zinc-400">Newest at top</div>
                  </div>
                  <div className="col-span-2 sm:col-span-1 px-3.5 py-2.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-left">
                    <div className="text-[10px] uppercase font-bold text-emerald-300">
                      Active Live Streams
                    </div>
                    <div className="text-sm font-mono-num font-black text-white">
                      {activeLiveBroadcastsList.length} Live
                    </div>
                    <div className="text-[10px] text-emerald-300">{liveGiftTx.length} Gift Events</div>
                  </div>
                </div>
              </div>

              {/* Master Coin Conversion & Desired Price Form */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingCoinEconomy(true);
                  try {
                    await saveCoinEconomySettings({
                      coinUnitAmount: safeCoinUnit,
                      nairaUnitAmount: safeNairaUnit,
                      nairaPerCoin: liveEffectiveRate,
                      freeUploadMode: econFreeUploadMode,
                      standardUploadFeeCoins: Number(econStandardUploadFee),
                      standardVideoUploadFeeCoins: Number(econStandardVideoUploadFee),
                      freeStreamArtistEarnCoins: Number(econFreeEarn),
                      freeVideoStreamArtistEarnCoins: Number(econFreeVideoEarn),
                      premiumUploadFeeCoins: Number(econPremiumUpload),
                      premiumVideoUploadFeeCoins: Number(econPremiumVideoUpload),
                      premiumStreamTotalCoins: Number(econStreamTotal),
                      premiumStreamArtistShareCoins: Number(econStreamArtist),
                      premiumVideoStreamTotalCoins: Number(econVideoStreamTotal),
                      premiumVideoStreamArtistShareCoins: Number(econVideoStreamArtist),
                      downloadChargeCoins: Number(econDownloadTotal),
                      downloadArtistShareCoins: Number(econDownloadArtist),
                      videoDownloadChargeCoins: Number(econVideoDownloadTotal),
                      videoDownloadArtistShareCoins: Number(econVideoDownloadArtist),
                      minWithdrawalCoins: Number(econMinWithdrawal),
                      minSyncGiftCoins: Number(econMinSyncGift),
                      liveGiftCommissionPercent: Math.min(
                        50,
                        Math.max(0, Number(econLiveGiftCommission || 0))
                      ),
                    });
                  } finally {
                    setSavingCoinEconomy(false);
                  }
                }}
                className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-6"
              >
                {/* SECTION 1: TWO-WAY COIN <-> NAIRA CONVERSION STUDIO */}
                <div className="p-4 sm:p-5 rounded-3xl border border-amber-500/40 bg-amber-500/5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider text-amber-500">
                        1. Two-Way Coin ↔ Naira Value Conversion (Raise or Drop Coin or Naira Anytime)
                      </span>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Adjust either the <strong>KM Coin Unit</strong> or the <strong>Naira Value (₦)</strong> below and click Save to update conversion across all wallets, Paystack deposits, and bank withdrawals.
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={savingCoinEconomy}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {savingCoinEconomy ? 'Saving...' : 'Save Coin & Naira Value'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    {/* Adjustable KM Coin Unit */}
                    <div className="lg:col-span-4 p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-amber-500/35 space-y-2">
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        Set KM Coin Unit (🪙) — Raise or Drop
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateCoinUnitAndSync(
                              String(Math.max(0.5, Math.round((safeCoinUnit - 1) * 100) / 100))
                            )
                          }
                          className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 font-black text-sm cursor-pointer"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0.01}
                          max={1000000}
                          step="any"
                          required
                          value={econCoinUnit}
                          onChange={(e) => updateCoinUnitAndSync(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-center text-base font-mono-num font-black"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateCoinUnitAndSync(
                              String(Math.round((safeCoinUnit + 1) * 100) / 100)
                            )
                          }
                          className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-sm cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                      <div className="text-[11px] text-zinc-500 font-semibold">
                        Number of KM Coins in conversion ratio
                      </div>
                    </div>

                    {/* Equals Badge */}
                    <div className="lg:col-span-1 text-center font-black text-lg text-amber-500">
                      ⇄ = ⇄
                    </div>

                    {/* Adjustable Naira Value */}
                    <div className="lg:col-span-4 p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-emerald-500/35 space-y-2">
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Set Naira Value (₦) — Raise or Drop
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateNairaUnitAndSync(
                              String(Math.max(0.5, Math.round((safeNairaUnit - 1) * 100) / 100))
                            )
                          }
                          className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 font-black text-sm cursor-pointer"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min={0.01}
                          max={1000000}
                          step="any"
                          required
                          value={econNairaUnit}
                          onChange={(e) => updateNairaUnitAndSync(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-center text-base font-mono-num font-black"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateNairaUnitAndSync(
                              String(Math.round((safeNairaUnit + 1) * 100) / 100)
                            )
                          }
                          className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-sm cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                      <div className="text-[11px] text-zinc-500 font-semibold">
                        Naira (₦) value matching those KM Coins
                      </div>
                    </div>

                    {/* Interactive Two-Way Naira <-> Coin Calculator */}
                    <div className="lg:col-span-3 p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                        Live Converter Test
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold w-14 shrink-0">🪙 Coin:</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={calcCoinsInput}
                            onChange={(e) => {
                              const v = e.target.value;
                              setCalcCoinsInput(v);
                              setCalcNairaInput(
                                String(
                                  Math.round((Number(v) || 0) * liveEffectiveRate * 100) / 100
                                )
                              );
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num font-bold"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold w-14 shrink-0">₦ Naira:</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={calcNairaInput}
                            onChange={(e) => {
                              const v = e.target.value;
                              setCalcNairaInput(v);
                              setCalcCoinsInput(
                                String(
                                  Math.round(((Number(v) || 0) / liveEffectiveRate) * 100) / 100
                                )
                              );
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num font-bold"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* SECTION 2: FREE / PAID / DISABLED UPLOAD AUTHORITY */}
                <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-orange-500">
                      2. Standard / Free Upload Policy &amp; Desired Prices (Music &amp; Video)
                    </span>
                    <span className="text-[11px] font-bold text-zinc-500">
                      Users granted 1-Slot or Unlimited Free Upload keep their free privilege
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          mode: 'free' as FreeUploadPolicyMode,
                          title: 'Free Standard Upload',
                          subtitle: 'Artists upload standard Music & Videos for 0 KM Coins.',
                          activeClass: 'border-emerald-500 bg-emerald-500/10 text-emerald-500',
                        },
                        {
                          mode: 'paid' as FreeUploadPolicyMode,
                          title: 'Make Free Upload Paid',
                          subtitle: `Charges 🪙 ${Number(econStandardUploadFee || 0)} (Music) / 🪙 ${Number(
                            econStandardVideoUploadFee || 0
                          )} (Video).`,
                          activeClass: 'border-amber-500 bg-amber-500/10 text-amber-500',
                        },
                        {
                          mode: 'disabled' as FreeUploadPolicyMode,
                          title: 'Disable Free Upload',
                          subtitle: 'Disables standard uploads; only Premium uploads remain open.',
                          activeClass: 'border-red-500 bg-red-500/10 text-red-500',
                        },
                      ] as const
                    ).map((opt) => {
                      const selected = econFreeUploadMode === opt.mode;
                      return (
                        <button
                          key={opt.mode}
                          type="button"
                          onClick={() => setEconFreeUploadMode(opt.mode)}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                            selected
                              ? opt.activeClass
                              : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700'
                          }`}
                        >
                          <div className="text-xs font-black">{opt.title}</div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 leading-snug">
                            {opt.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* SECTION 3: DESIRED UPLOAD FEES & FREE STREAM ROYALTIES */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-zinc-500">
                    3. Desired Upload Prices &amp; Free Stream Artist Royalties (Enter Any Desired Price)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Standard Music Upload Price (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econStandardUploadFee}
                        onChange={(e) => setEconStandardUploadFee(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        {formatNairaFromCoins(Number(econStandardUploadFee || 0), liveEffectiveRate)} per standard MP3 upload
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Standard Video Upload Price (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econStandardVideoUploadFee}
                        onChange={(e) => setEconStandardVideoUploadFee(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        {formatNairaFromCoins(Number(econStandardVideoUploadFee || 0), liveEffectiveRate)} per standard MP4 upload
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-amber-500/35 bg-amber-500/5 space-y-1.5">
                      <label className="block text-xs font-extrabold text-amber-600 dark:text-amber-400">
                        💎 Premium Music Upload Desired Price (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econPremiumUpload}
                        onChange={(e) => setEconPremiumUpload(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-amber-500/40 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        {formatNairaFromCoins(Number(econPremiumUpload || 0), liveEffectiveRate)} charged per Premium song upload
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-amber-500/35 bg-amber-500/5 space-y-1.5">
                      <label className="block text-xs font-extrabold text-amber-600 dark:text-amber-400">
                        💎 Premium Video Upload Desired Price (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econPremiumVideoUpload}
                        onChange={(e) => setEconPremiumVideoUpload(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-amber-500/40 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        {formatNairaFromCoins(Number(econPremiumVideoUpload || 0), liveEffectiveRate)} charged per Premium video upload
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Free Music Stream — Artist Earn (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econFreeEarn}
                        onChange={(e) => setEconFreeEarn(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        {formatNairaFromCoins(Number(econFreeEarn || 0), liveEffectiveRate)} earned per verified song stream
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Free Video Stream — Artist Earn (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econFreeVideoEarn}
                        onChange={(e) => setEconFreeVideoEarn(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        {formatNairaFromCoins(Number(econFreeVideoEarn || 0), liveEffectiveRate)} earned per verified video stream
                      </p>
                    </div>
                  </div>
                </div>

                {/* SECTION 4: PREMIUM STREAMS, DOWNLOADS & WALLET THRESHOLDS */}
                <div className="space-y-2.5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-zinc-500">
                    4. Premium Stream Milestones (25/50/75/100%), Paid Downloads &amp; Wallet Thresholds
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Premium Music Stream Total Charge (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econStreamTotal}
                        onChange={(e) => setEconStreamTotal(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        {(Number(econStreamTotal || 0) / 4).toFixed(2)} coins ({formatNairaFromCoins(Number(econStreamTotal || 0) / 4, liveEffectiveRate)}) per 25% milestone
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Premium Music Stream — Uploader Share (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econStreamArtist}
                        onChange={(e) => setEconStreamArtist(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        Uploader: 🪙 {Number(econStreamArtist || 0)} · Admin: 🪙{' '}
                        {Math.max(0, Number(econStreamTotal || 0) - Number(econStreamArtist || 0))}
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Premium Video Stream Total Charge (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econVideoStreamTotal}
                        onChange={(e) => setEconVideoStreamTotal(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        {(Number(econVideoStreamTotal || 0) / 4).toFixed(2)} coins ({formatNairaFromCoins(Number(econVideoStreamTotal || 0) / 4, liveEffectiveRate)}) per 25% milestone
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Premium Video Stream — Uploader Share (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econVideoStreamArtist}
                        onChange={(e) => setEconVideoStreamArtist(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        Uploader: 🪙 {Number(econVideoStreamArtist || 0)} · Admin: 🪙{' '}
                        {Math.max(0, Number(econVideoStreamTotal || 0) - Number(econVideoStreamArtist || 0))}
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Premium MP3 Download Charge (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econDownloadTotal}
                        onChange={(e) => setEconDownloadTotal(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        {formatNairaFromCoins(Number(econDownloadTotal || 0), liveEffectiveRate)} per MP3 download
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        MP3 Download — Song Owner Share (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econDownloadArtist}
                        onChange={(e) => setEconDownloadArtist(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        Owner: 🪙 {Number(econDownloadArtist || 0)} · Admin: 🪙{' '}
                        {Math.max(0, Number(econDownloadTotal || 0) - Number(econDownloadArtist || 0))}
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Premium Video MP4 Download Charge (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econVideoDownloadTotal}
                        onChange={(e) => setEconVideoDownloadTotal(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        {formatNairaFromCoins(Number(econVideoDownloadTotal || 0), liveEffectiveRate)} per MP4 download
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Video Download — Video Owner Share (Coins)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={econVideoDownloadArtist}
                        onChange={(e) => setEconVideoDownloadArtist(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        Owner: 🪙 {Number(econVideoDownloadArtist || 0)} · Admin: 🪙{' '}
                        {Math.max(0, Number(econVideoDownloadTotal || 0) - Number(econVideoDownloadArtist || 0))}
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Minimum Bank Withdrawal (Coins)
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={econMinWithdrawal}
                        onChange={(e) => setEconMinWithdrawal(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        Minimum cashout: {formatNairaFromCoins(Number(econMinWithdrawal || 0), liveEffectiveRate)}
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-1.5">
                      <label className="block text-xs font-extrabold">
                        Minimum Live Broadcast Gift (Coins)
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={econMinSyncGift}
                        onChange={(e) => setEconMinSyncGift(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        Minimum fan gift in Live Broadcasts ({formatNairaFromCoins(Number(econMinSyncGift || 0), liveEffectiveRate)})
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl border border-amber-500/35 bg-amber-500/5 space-y-1.5">
                      <label className="block text-xs font-extrabold text-amber-600 dark:text-amber-400">
                        Live Broadcast Gift Commission (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step="1"
                        value={econLiveGiftCommission}
                        onChange={(e) => setEconLiveGiftCommission(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-amber-500/40 text-sm font-mono-num font-bold"
                      />
                      <p className="text-[11px] text-zinc-500">
                        Platform keeps {Math.min(50, Math.max(0, Number(econLiveGiftCommission || 0)))}% · Creator keeps{' '}
                        {100 - Math.min(50, Math.max(0, Number(econLiveGiftCommission || 0)))}% (default 15%)
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <button
                    type="submit"
                    disabled={savingCoinEconomy}
                    className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {savingCoinEconomy
                      ? 'Saving All Coin Economy Settings...'
                      : 'Save Coin↔Naira Conversion, Upload Policy & Desired Prices'}
                  </button>
                </div>
              </form>

              {/* USER WALLET BALANCES, GIFT COINS & 1-SLOT FREE PREMIUM UPLOAD */}
              <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                      <Gift className="w-4 h-4 text-amber-500" />
                      <span>User KM Coin Wallets, Gifting &amp; 1-Slot Free Premium Uploads ({users.length})</span>
                    </h3>
                    <p className="text-xs text-zinc-500">
                      Gift or edit any user&apos;s KM Coin balance, grant a 1-time Free Premium Upload slot, or message them directly.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={coinSectionUserSearch}
                      onChange={(e) => setCoinSectionUserSearch(e.target.value)}
                      placeholder="Search user wallet..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs"
                    />
                  </div>
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-zinc-200 dark:divide-zinc-800">
                  {filteredCoinUsers.slice(0, 40).map((u) => {
                    const userSlots = Math.max(0, Math.floor(Number(u.freePremiumUploadSlots || 0)));
                    return (
                      <div
                        key={u.uid}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <ResilientImage
                            src={u.avatarUrl}
                            kind="avatar"
                            alt={u.displayName}
                            className="w-9 h-9 rounded-xl object-cover border border-amber-500/30 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs sm:text-sm font-extrabold truncate">
                                {u.stageName || u.displayName}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px] font-bold uppercase">
                                {u.role}
                              </span>
                              {userSlots > 0 && (
                                <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 text-[10px] font-black">
                                  🎟️ {userSlots} FREE PREMIUM SLOT{userSlots === 1 ? '' : 'S'}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono-num text-amber-500 font-bold">
                              🪙 {(u.kmCoins || 0).toLocaleString()} KM Coins ({formatNairaFromCoins(u.kmCoins || 0, liveEffectiveRate)})
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openCoinGiftModal(u, 'gift')}
                            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer"
                          >
                            🎁 Gift / Edit Coins
                          </button>
                          {u.role !== 'admin' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void adminSetUserUploadPrivileges([u.uid], {
                                    grantFreePremiumSlots: 1,
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 text-xs font-extrabold cursor-pointer"
                              >
                                🎟️ +1 Free Slot
                              </button>
                              {(u.freePremiumUploadSlots || 0) > 0 && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void adminSetUserUploadPrivileges([u.uid], {
                                        freePremiumUploadSlots: Math.max(0, (u.freePremiumUploadSlots || 0) - 1),
                                      })
                                    }
                                    title="Reduce free premium upload slots by 1"
                                    className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-extrabold cursor-pointer"
                                  >
                                    -1 Slot
                                  </button>
                                  {(u.freePremiumUploadSlots || 0) > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void adminSetUserUploadPrivileges([u.uid], {
                                          freePremiumUploadSlots: 1,
                                        })
                                      }
                                      title="Reduce free premium upload slots down to 1"
                                      className="px-2.5 py-1.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/40 text-orange-700 dark:text-orange-300 text-xs font-extrabold cursor-pointer"
                                    >
                                      Set to 1
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void adminSetUserUploadPrivileges([u.uid], {
                                        freePremiumUploadSlots: 0,
                                      })
                                    }
                                    title="Retrieve all free premium upload slots back to 0"
                                    className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-600 dark:text-rose-300 text-xs font-extrabold cursor-pointer"
                                  >
                                    Retrieve Slots (0)
                                  </button>
                                </>
                              )}
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => jumpToDirectMessageUser(u)}
                            className="px-2.5 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
                          >
                            Message
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* LIVE BROADCASTS MONITOR & VIRTUAL GIFT CATALOG CONTROLS */}
              {renderLiveBroadcastAndGiftPanels()}

              {/* LIVE COIN ACTIVITIES & PAYOUT REQUESTS LEDGER */}
              <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
                      <Activity className="w-4 h-4 text-emerald-500" />
                      <span>All Coin Activities &amp; Payout Requests ({filteredCoinTransactions.length})</span>
                    </h3>
                    <p className="text-xs text-zinc-500">
                      Every Paystack deposit, bank withdrawal request, stream/download royalty, Live Sync pass, upload fee, and Admin coin gift — newest first.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'All Activities' },
                        { id: 'pending', label: `Pending (${pendingWithdrawalsCount})` },
                        { id: 'completed', label: 'Completed' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setCoinSectionTxFilter(f.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                          coinSectionTxFilter === f.id
                            ? 'bg-orange-600 text-white'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="max-h-96 overflow-y-auto space-y-2.5">
                  {filteredCoinTransactions.length === 0 ? (
                    <p className="text-xs text-zinc-500 text-center py-6">
                      No coin transactions match this filter yet.
                    </p>
                  ) : (
                    filteredCoinTransactions.slice(0, 60).map((tx) => (
                      <div
                        key={tx.id}
                        className="p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-black uppercase">
                              {tx.type.replace('_', ' ')}
                            </span>
                            <span className="text-xs sm:text-sm font-extrabold truncate">
                              {tx.userName}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                tx.status === 'completed'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : tx.status === 'pending'
                                  ? 'bg-amber-500 text-black'
                                  : 'bg-red-500/15 text-red-500'
                              }`}
                            >
                              {tx.status}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-500 truncate">
                            Ref: {tx.reference}
                            {tx.payoutDestination ? ` • Bank: ${tx.payoutDestination}` : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <div className="text-right font-mono-num">
                            <div className="text-xs sm:text-sm font-black text-amber-500">
                              🪙 {tx.amountCoins.toLocaleString()}
                            </div>
                            <div className="text-[11px] font-bold text-emerald-500">
                              ₦{tx.amountNaira.toLocaleString()}
                            </div>
                          </div>

                          {tx.status === 'pending' && tx.type === 'withdrawal' && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={processingTxId === tx.id}
                                onClick={async () => {
                                  setProcessingTxId(tx.id);
                                  try {
                                    await reviewTransaction(tx.id, 'completed');
                                  } finally {
                                    setProcessingTxId(null);
                                  }
                                }}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                              >
                                Approve Payout
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectingTx(tx)}
                                className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })()}

      {/* TAB 6: THEME & BRANDING */}
      {adminTab === AdminSectionTab.THEME_BRANDING && (
        <Suspense fallback={<AdminSubPanelFallback />}>
          <AdminThemeBrandingPanel />
        </Suspense>
      )}

      {/* TAB 6A: TOP ANNOUNCEMENT BANNER */}
      {adminTab === AdminSectionTab.TOP_ANNOUNCEMENT_BANNER && (
        <Suspense fallback={<AdminSubPanelFallback />}>
          <AdminAnnouncementBannerPanel />
        </Suspense>
      )}

      {/* TAB 6B: TOAST POP-UP NOTIFICATION CONTROL (Isolated Floating Popups) */}
      {adminTab === AdminSectionTab.TOAST_POPUP_CONTROL && (
        <Suspense fallback={<AdminSubPanelFallback />}>
          <AdminToastControlPanel />
        </Suspense>
      )}

      {/* TAB 6C: KARAOKE CONTROL PANEL & BULK LYRICS MANAGEMENT */}
      {adminTab === AdminSectionTab.LYRICS_REVIEW && (
        <Suspense fallback={<AdminSubPanelFallback />}>
          <AdminKaraokeControlPanel />
        </Suspense>
      )}

      {/* TAB 6D: COVER ART STUDIO & WATERMARKING ENGINE */}
      {adminTab === AdminSectionTab.COVER_ART_STUDIO && (
        <Suspense fallback={<AdminSubPanelFallback />}>
          <AdminCoverArtStudio
            initialTrackId={selectedCoverStudioTrackId}
            onSwitchTab={(t) => handleSelectAdminTab(t)}
          />
        </Suspense>
      )}

      {/* TAB 6E: DOCUMENTATION & AI KNOWLEDGE INDEX MANAGER */}
      {adminTab === AdminSectionTab.DOCUMENTATION_MANAGER && (
        <Suspense fallback={<AdminSubPanelFallback />}>
          <AdminDocsManagerPanel />
        </Suspense>
      )}

      {/* TAB 6F: PERFORMANCE OPTIMIZATION CENTER */}
      {adminTab === AdminSectionTab.PERFORMANCE_OPTIMIZATION && (
        <Suspense fallback={<AdminSubPanelFallback />}>
          <AdminPerformanceCenter />
        </Suspense>
      )}

      {/* TAB 6G: EXTERNAL DISTRIBUTION & 80/20 ROYALTY TREASURY */}
      {adminTab === AdminSectionTab.DISTRIBUTION_ROYALTIES && (
        <Suspense fallback={<AdminSubPanelFallback />}>
          <AdminDistributionRoyaltyPanel />
        </Suspense>
      )}

      {/* TAB 7: ARTISTS & VERIFICATIONS (KM Coin Oversight, Paystack/Payout Approvals & Live Messaging) */}
      {adminTab === AdminSectionTab.ARTISTS_VERIFICATIONS && (
        <div className="space-y-5">
          {/* KM Coin Economy Summary Banner */}
          <div className="rounded-3xl bg-gradient-to-r from-amber-950 via-zinc-950 to-cyan-950 text-white p-5 sm:p-6 border border-amber-500/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-amber-400 text-xs font-black uppercase mb-1">
                <Coins className="w-4 h-4" />
                <span>KM COIN TREASURY &amp; PAYSTACK SUPERVISION</span>
              </div>
              <h2 className="text-xl font-black">
                Total Circulation: 🪙 {totalPlatformCoins.toLocaleString()} KM Coins (
                {formatNairaFromCoins(totalPlatformCoins, nairaRate)})
              </h2>
              <p className="text-xs text-zinc-300 mt-0.5">
                Active Conversion: 1 KM Coin = ₦{nairaRate.toFixed(2)} • Self-uploads &amp; Admin streams strictly earn 0 KM Coins.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-4 py-2.5 rounded-2xl bg-white/5 border border-white/10 text-right">
                <div className="text-[10px] text-zinc-400 uppercase font-bold">Pending Payouts/Deposits</div>
                <div className="text-lg font-black text-amber-400">
                  {transactions.filter((t) => t.status === 'pending').length}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Artist Verification Applications */}
            <div className="kf-surface rounded-3xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-extrabold text-base">Artist Activation &amp; Verification Requests</h3>
                {verificationRequests.some((r) => r.status === 'pending') && (
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        verificationRequests.filter((r) => r.status === 'pending').length > 0 &&
                        verificationRequests
                          .filter((r) => r.status === 'pending')
                          .every((r) => selectedVerificationIds.includes(r.id))
                      }
                      onChange={() =>
                        toggleSelectAllIds(
                          verificationRequests.filter((r) => r.status === 'pending').map((r) => r.id),
                          selectedVerificationIds,
                          setSelectedVerificationIds
                        )
                      }
                      className="w-4 h-4 accent-orange-600 cursor-pointer"
                    />
                    <span>Select Pending</span>
                  </label>
                )}
              </div>

              {selectedVerificationIds.length > 0 && (
                <div className="p-2.5 rounded-2xl bg-orange-500/10 border border-orange-500/30 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-orange-500">
                    {selectedVerificationIds.length} Request(s) Selected
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={runningBulkAction}
                      onClick={async () => {
                        setRunningBulkAction(true);
                        try {
                          for (const id of selectedVerificationIds) {
                            await reviewVerificationRequest(id, 'approved');
                          }
                          setSelectedVerificationIds([]);
                        } finally {
                          setRunningBulkAction(false);
                        }
                      }}
                      className="px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      Approve Selected
                    </button>
                    <button
                      type="button"
                      disabled={runningBulkAction}
                      onClick={async () => {
                        setRunningBulkAction(true);
                        try {
                          for (const id of selectedVerificationIds) {
                            await reviewVerificationRequest(id, 'rejected');
                          }
                          setSelectedVerificationIds([]);
                        } finally {
                          setRunningBulkAction(false);
                        }
                      }}
                      className="px-3 py-1 rounded-xl bg-red-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      Decline Selected
                    </button>
                  </div>
                </div>
              )}

              {verificationRequests.length === 0 ? (
                <p className="text-xs text-zinc-500">No verification requests yet.</p>
              ) : (
                <div className="space-y-3">
                  {verificationRequests.map((req) => {
                    const isSelected = selectedVerificationIds.includes(req.id);
                    return (
                      <div
                        key={req.id}
                        className={`p-4 rounded-2xl border space-y-2 ${
                          isSelected
                            ? 'border-orange-500 bg-orange-500/5'
                            : 'border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {req.status === 'pending' && (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() =>
                                  toggleSelectionId(req.id, setSelectedVerificationIds)
                                }
                                className="w-4 h-4 accent-orange-600 shrink-0 cursor-pointer"
                              />
                            )}
                            <div>
                              <div className="font-extrabold text-sm">{req.stageName}</div>
                              <div className="text-[11px] text-zinc-500">
                                {req.legalName} • {req.email} • {req.country} ({req.genre})
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                req.status === 'approved'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : req.status === 'pending'
                                  ? 'bg-amber-500/15 text-amber-500'
                                  : 'bg-red-500/15 text-red-500'
                              }`}
                            >
                              {req.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => void adminDeleteVerificationRequest(req.id)}
                              title="Delete verification request permanently"
                              className="p-1.5 rounded-lg bg-red-600/15 hover:bg-red-600 text-red-500 hover:text-white transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {req.note && <p className="text-xs text-zinc-500">{req.note}</p>}
                        {req.status === 'pending' && (
                          <div className="flex gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => reviewVerificationRequest(req.id, 'approved')}
                              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                            >
                              Approve Artist Access
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewVerificationRequest(req.id, 'rejected')}
                              className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Paystack Auto-Verified Deposits & Bank Withdrawal Disbursement Ledger */}
            <div className="kf-surface rounded-3xl p-5 border border-zinc-200 dark:border-zinc-800 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-extrabold text-base">Paystack Deposits &amp; Withdrawal Disbursements</h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Deposits verify &amp; credit wallets automatically. Clicking Approve on a withdrawal authenticates the bank account number &amp; name via Paystack and disburses funds.
                  </p>
                </div>
                {transactions.some((t) => t.status === 'pending') && (
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={
                        transactions.filter((t) => t.status === 'pending').length > 0 &&
                        transactions
                          .filter((t) => t.status === 'pending')
                          .every((t) => selectedTxIds.includes(t.id))
                      }
                      onChange={() =>
                        toggleSelectAllIds(
                          transactions.filter((t) => t.status === 'pending').map((t) => t.id),
                          selectedTxIds,
                          setSelectedTxIds
                        )
                      }
                      className="w-4 h-4 accent-orange-600 cursor-pointer"
                    />
                    <span>Select Pending</span>
                  </label>
                )}
              </div>

              {selectedTxIds.length > 0 && (
                <div className="p-2.5 rounded-2xl bg-orange-500/10 border border-orange-500/30 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-orange-500">
                    {selectedTxIds.length} Pending Transaction(s) Selected
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={runningBulkAction}
                      onClick={async () => {
                        setRunningBulkAction(true);
                        try {
                          for (const id of selectedTxIds) {
                            await reviewTransaction(id, 'completed');
                          }
                          setSelectedTxIds([]);
                        } finally {
                          setRunningBulkAction(false);
                        }
                      }}
                      className="px-3 py-1 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      Approve Selected
                    </button>
                    <button
                      type="button"
                      disabled={runningBulkAction}
                      onClick={async () => {
                        setRunningBulkAction(true);
                        try {
                          for (const id of selectedTxIds) {
                            await reviewTransaction(
                              id,
                              'rejected',
                              'Declined during batch admin transaction review.'
                            );
                          }
                          setSelectedTxIds([]);
                        } finally {
                          setRunningBulkAction(false);
                        }
                      }}
                      className="px-3 py-1 rounded-xl bg-red-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      Reject Selected
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-3 max-h-[28rem] overflow-y-auto pr-1">
                {transactions.map((tx) => {
                  const isApprovingThis = processingTxId === tx.id;
                  const isSelected = selectedTxIds.includes(tx.id);
                  return (
                    <div
                      key={tx.id}
                      className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isSelected
                          ? 'border-orange-500 bg-orange-500/5'
                          : 'border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {tx.status === 'pending' && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectionId(tx.id, setSelectedTxIds)}
                            className="w-4 h-4 accent-orange-600 shrink-0 mt-1 cursor-pointer"
                          />
                        )}
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-extrabold uppercase text-orange-500">
                              {tx.type}
                            </span>
                            <span className="text-xs font-extrabold">{tx.userName}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                tx.status === 'completed'
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : tx.status === 'pending'
                                  ? 'bg-amber-500/15 text-amber-500'
                                  : 'bg-red-500/15 text-red-500'
                              }`}
                            >
                              {tx.status}
                            </span>
                            {tx.type === 'deposit' && tx.status === 'completed' && (
                              <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-500 text-[10px] font-black uppercase">
                                Auto-Credited
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-bold">
                            🪙 {tx.amountCoins.toLocaleString()} KM Coins • ₦{tx.amountNaira.toLocaleString()}
                          </div>
                          <div className="text-[11px] text-zinc-500 break-words">
                            Ref: {tx.reference}
                            {tx.bankName || tx.accountNumber || tx.accountName
                              ? ` • ${tx.bankName || 'Bank'} • Acct: ${tx.accountNumber || 'N/A'} (${tx.accountName || 'N/A'})`
                              : tx.payoutDestination
                              ? ` • ${tx.payoutDestination}`
                              : ''}
                          </div>
                          {tx.verifiedAccountName && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Paystack Authenticated: {tx.verifiedAccountName}</span>
                            </div>
                          )}
                          {tx.status === 'rejected' && tx.rejectionReason && (
                            <div className="text-[11px] font-semibold text-red-500">
                              Declined: {tx.rejectionReason}
                            </div>
                          )}
                        </div>
                      </div>

                      {tx.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isApprovingThis}
                            onClick={async () => {
                              setProcessingTxId(tx.id);
                              try {
                                await reviewTransaction(tx.id, 'completed');
                              } finally {
                                setProcessingTxId(null);
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                          >
                            {isApprovingThis
                              ? 'Authenticating Paystack...'
                              : tx.type === 'withdrawal'
                              ? 'Approve & Disburse'
                              : 'Approve'}
                          </button>
                          <button
                            type="button"
                            disabled={isApprovingThis}
                            onClick={() => {
                              setRejectingTx(tx);
                              setTxRejectReason(
                                tx.type === 'withdrawal'
                                  ? 'Bank account number and account name did not match Paystack verification.'
                                  : 'Deposit reference was not confirmed.'
                              );
                            }}
                            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Real-Time Secure Admin <-> Any User (Listener or Artist) Messaging Center */}
          <div
            id="admin-direct-message-center"
            className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-base flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-cyan-500" />
                  <span>Direct Message Any User (Listeners &amp; Artists — Real-Time Alert + Reply)</span>
                </h3>
                <p className="text-xs text-zinc-500">
                  Select any Listener or Artist on Kamweflex to send a direct message; they receive an instant notification badge and can reply from their Profile or Dashboard.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="text"
                  value={dmUserFilterQuery}
                  onChange={(e) => setDmUserFilterQuery(e.target.value)}
                  placeholder="Filter user name..."
                  className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs"
                />
                <select
                  value={selectedChatArtistId}
                  onChange={(e) => setSelectedChatArtistId(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-extrabold"
                >
                  {users
                    .filter((u) => {
                      if (!dmUserFilterQuery.trim()) return true;
                      const q = dmUserFilterQuery.toLowerCase();
                      return (
                        u.displayName.toLowerCase().includes(q) ||
                        (u.stageName || '').toLowerCase().includes(q) ||
                        u.uid.toLowerCase().includes(q)
                      );
                    })
                    .map((u) => (
                      <option key={u.uid} value={u.uid}>
                        [{(u.role || 'listener').toUpperCase()}] {u.stageName || u.displayName} ({u.uid.slice(0, 8)})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 max-h-64 overflow-y-auto space-y-2.5">
              {messages
                .filter((m) => !selectedChatArtistId || m.artistId === selectedChatArtistId)
                .slice()
                .reverse()
                .map((msg) => {
                  const fromAdmin = msg.senderRole === 'admin';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${fromAdmin ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-lg px-3.5 py-2.5 rounded-2xl text-xs ${
                          fromAdmin
                            ? 'bg-orange-600 text-white'
                            : 'bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        <div className="font-extrabold text-[10px] opacity-80 mb-0.5">
                          {msg.senderName} ({msg.senderRole.toUpperCase()})
                        </div>
                        <div className="whitespace-pre-wrap break-words">{msg.body}</div>
                      </div>
                    </div>
                  );
                })}
            </div>

            <form onSubmit={handleSendAdminMessage} className="flex gap-2">
              <input
                type="text"
                value={adminReplyText}
                onChange={(e) => setAdminReplyText(e.target.value)}
                placeholder="Write a direct message or notification to the selected user..."
                className="flex-1 px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs sm:text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Live</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 8: APPROVED ARTISTS LIST */}
      {adminTab === AdminSectionTab.APPROVED_ARTISTS && (
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold">
                Approved Artists / Creators Directory ({approvedArtists.length})
              </h2>
              <p className="text-xs text-zinc-500">
                Inspect any approved artist&apos;s live Artist Dashboard, public profile, wallet balance, gift/edit KM Coins, or revoke creator access.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setUserRoleFilter('listener');
                handleSelectAdminTab(AdminSectionTab.ALL_USERS);
              }}
              className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-extrabold cursor-pointer shrink-0"
            >
              View Listener Accounts ({listenerAccounts.length}) →
            </button>
          </div>

          {/* Multi-Selection Bulk Action Bar for Approved Artists */}
          {approvedArtists.length > 0 && (
            <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-xs font-extrabold">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      approvedArtists.length > 0 &&
                      approvedArtists.every((a) => selectedUserIds.includes(a.uid))
                    }
                    onChange={() =>
                      toggleSelectAllIds(
                        approvedArtists.map((a) => a.uid),
                        selectedUserIds,
                        setSelectedUserIds
                      )
                    }
                    className="w-4 h-4 accent-orange-600 cursor-pointer"
                  />
                  <span>Select All Approved Artists ({approvedArtists.length})</span>
                </label>
                {selectedUserIds.length > 0 && (
                  <>
                    <span className="px-2 py-0.5 rounded-full bg-orange-600 text-white text-[11px]">
                      {selectedUserIds.length} Selected
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedUserIds([])}
                      className="text-zinc-500 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>

              {selectedUserIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          freePremiumUpload: true,
                          freeUploadAllowed: true,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    💎 Set Free Premium Upload
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          freeUploadAllowed: true,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Set Free Upload
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          grantFreePremiumSlots: 1,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    🎟️ Grant +1 Free Premium Slot
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          freePremiumUploadSlots: 1,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-700 dark:text-orange-300 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Set Slots to 1
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          freePremiumUploadSlots: 0,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-600 dark:text-rose-300 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Retrieve Slots (0)
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          freeUploadAllowed: false,
                          freePremiumUpload: false,
                          freePremiumUploadSlots: 0,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Clear Upload Privileges
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {approvedArtists.map((artist) => {
              const isSelected = selectedUserIds.includes(artist.uid);
              return (
                <div
                  key={artist.uid}
                  className={`p-4 rounded-2xl border flex flex-col justify-between gap-4 transition ${
                    isSelected
                      ? 'border-orange-500 bg-orange-500/5'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectionId(artist.uid, setSelectedUserIds)}
                        aria-label={`Select ${artist.displayName}`}
                        className="w-4 h-4 accent-orange-600 shrink-0 cursor-pointer"
                      />
                      <ResilientImage
                        src={artist.avatarUrl}
                        kind="avatar"
                        alt={artist.displayName}
                        className="w-12 h-12 rounded-2xl object-cover border border-orange-500/30 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold text-sm truncate">
                            {artist.stageName || artist.displayName}
                          </span>
                          <CheckCircle2 className="w-4 h-4 text-cyan-500 shrink-0" />
                          {artist.freePremiumUpload && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500 text-black text-[10px] font-black">
                              💎 FREE PREMIUM UPLOAD
                            </span>
                          )}
                          {(artist.freePremiumUploadSlots || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 text-[10px] font-black">
                              🎟️ {artist.freePremiumUploadSlots} FREE PREMIUM SLOT
                            </span>
                          )}
                          {!artist.freePremiumUpload && artist.freeUploadAllowed && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500 text-[10px] font-black">
                              FREE UPLOAD
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-500 truncate">
                          {artist.country || 'Nigeria'} • {artist.genre || 'Afrobeats'}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 font-mono-num">
                      <div className="text-xs font-extrabold text-amber-500">
                        🪙 {(artist.kmCoins || 0).toLocaleString()}
                      </div>
                      <div className="text-[10px] font-bold text-emerald-500">
                        {formatNairaFromCoins(artist.kmCoins || 0, nairaRate)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openCoinGiftModal(artist, 'gift')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer"
                    >
                      <Gift className="w-3.5 h-3.5" />
                      <span>Gift / Edit Coins</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void adminSetUserUploadPrivileges([artist.uid], {
                          grantFreePremiumSlots: 1,
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 text-xs font-extrabold cursor-pointer"
                    >
                      <span>🎟️ +1 Free Premium Slot</span>
                    </button>

                    {(artist.freePremiumUploadSlots || 0) > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void adminSetUserUploadPrivileges([artist.uid], {
                              freePremiumUploadSlots: Math.max(0, (artist.freePremiumUploadSlots || 0) - 1),
                            })
                          }
                          title="Reduce free premium upload slots by 1"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-extrabold cursor-pointer"
                        >
                          <span>-1 Slot</span>
                        </button>
                        {(artist.freePremiumUploadSlots || 0) > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              void adminSetUserUploadPrivileges([artist.uid], {
                                freePremiumUploadSlots: 1,
                              })
                            }
                            title="Reduce free premium upload slots down to 1"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/40 text-orange-700 dark:text-orange-300 text-xs font-extrabold cursor-pointer"
                          >
                            <span>Set to 1</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void adminSetUserUploadPrivileges([artist.uid], {
                              freePremiumUploadSlots: 0,
                            })
                          }
                          title="Retrieve all free premium upload slots back to 0"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-600 dark:text-rose-300 text-xs font-extrabold cursor-pointer"
                        >
                          <span>Retrieve Slots (0)</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        void adminSetUserUploadPrivileges([artist.uid], {
                          freePremiumUpload: !artist.freePremiumUpload,
                          ...(!artist.freePremiumUpload ? { freeUploadAllowed: true } : {}),
                        })
                      }
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${
                        artist.freePremiumUpload
                          ? 'bg-amber-500 border-amber-500 text-black'
                          : 'border-amber-500/40 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {artist.freePremiumUpload
                          ? '💎 Free Premium ON'
                          : 'Unlimited Free Premium'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void adminSetUserUploadPrivileges([artist.uid], {
                          freeUploadAllowed: !artist.freeUploadAllowed,
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${
                        artist.freeUploadAllowed
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'border-zinc-300 dark:border-zinc-700'
                      }`}
                    >
                      {artist.freeUploadAllowed ? '✓ Free Upload ON' : 'Free Upload'}
                    </button>

                    <button
                      type="button"
                      onClick={() => jumpToDirectMessageUser(artist)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-cyan-500/40 text-cyan-600 dark:text-cyan-400 text-xs font-extrabold cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Message</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (adminOnlyMode) openEditUserModal(artist);
                        else openArtistDashboard(artist.uid);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-zinc-950 text-xs font-extrabold cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{adminOnlyMode ? 'Manage Artist' : 'View Artist Dashboard'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPublicArtistModalProfile(artist)}
                      className="px-3 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
                    >
                      Profile &amp; Wallet
                    </button>

                    {artist.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => revokeArtistAccess(artist.uid)}
                        className="px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-600 hover:text-white text-red-500 text-xs font-bold transition cursor-pointer"
                      >
                        Revoke Access
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LIVE ONLINE USERS MONITOR & MULTI-SELECT ADMIN ACTION CENTER */}
      {adminTab === AdminSectionTab.ONLINE_USERS && (() => {
        const q = onlineUsersSearch.trim().toLowerCase();
        const visibleOnlineUsers = onlineUsers.filter((ou) => {
          if (onlineUsersFilter === 'signed_in' && (!ou.userId || ou.userId === 'guest')) return false;
          if (onlineUsersFilter === 'in_call' && !ou.inCall) return false;
          if (!q) return true;
          return (
            ou.userName.toLowerCase().includes(q) ||
            ou.userId.toLowerCase().includes(q) ||
            ou.userRole.toLowerCase().includes(q) ||
            (ou.activePage || '').toLowerCase().includes(q) ||
            (ou.listeningTrackTitle || '').toLowerCase().includes(q)
          );
        });

        const signedInOnlineCount = onlineUsers.filter((u) => u.userId && u.userId !== 'guest').length;
        const guestOnlineCount = Math.max(0, onlineUsers.length - signedInOnlineCount);
        const inCallOnlineCount = onlineUsers.filter((u) => u.inCall).length;

        const selectedOnlineObjects = onlineUsers.filter((u) =>
          selectedOnlineClientIds.includes(u.clientId)
        );
        const selectedSignedInUids: string[] = Array.from(
          new Set<string>(
            selectedOnlineObjects
              .map((u) => String(u.userId || ''))
              .filter((uid) => Boolean(uid) && uid !== 'guest')
          )
        );

        return (
          <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-500 mb-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <span>Real-Time Cloud Presence Roster</span>
                </div>
                <h2 className="text-lg sm:text-xl font-black">
                  Live Online Users ({onlineUsers.length} Connected Right Now)
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Select one, multiple, or all online users to send instant popup notifications, gift KM Coins, moderate Live Sync / Calls, suspend accounts, or disconnect sessions.
                </p>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={onlineUsersSearch}
                  onChange={(e) => setOnlineUsersSearch(e.target.value)}
                  placeholder="Search online user, page, or song..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs"
                />
              </div>
            </div>

            {/* Online Presence Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => setOnlineUsersFilter('all')}
                className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                  onlineUsersFilter === 'all'
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60'
                }`}
              >
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-500">
                  Total Online
                </div>
                <div className="text-xl font-black font-mono-num mt-0.5">{onlineUsers.length}</div>
              </button>

              <button
                type="button"
                onClick={() => setOnlineUsersFilter('signed_in')}
                className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                  onlineUsersFilter === 'signed_in'
                    ? 'border-amber-500 bg-amber-500/10'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60'
                }`}
              >
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-500">
                  Signed-In Accounts
                </div>
                <div className="text-xl font-black font-mono-num mt-0.5">{signedInOnlineCount}</div>
              </button>

              <div className="p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60 text-left">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                  Visitors / Guests
                </div>
                <div className="text-xl font-black font-mono-num mt-0.5">{guestOnlineCount}</div>
              </div>

              <button
                type="button"
                onClick={() => setOnlineUsersFilter('in_call')}
                className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                  onlineUsersFilter === 'in_call'
                    ? 'border-purple-500 bg-purple-500/10'
                    : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60'
                }`}
              >
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-purple-500">
                  In Live Call
                </div>
                <div className="text-xl font-black font-mono-num mt-0.5">{inCallOnlineCount}</div>
              </button>
            </div>

            {/* Select All & Multi-Select Admin Action Bar */}
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 text-xs font-extrabold">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        visibleOnlineUsers.length > 0 &&
                        visibleOnlineUsers.every((u) =>
                          selectedOnlineClientIds.includes(u.clientId)
                        )
                      }
                      onChange={() =>
                        toggleSelectAllIds(
                          visibleOnlineUsers.map((u) => u.clientId),
                          selectedOnlineClientIds,
                          setSelectedOnlineClientIds
                        )
                      }
                      className="w-4 h-4 accent-orange-600 cursor-pointer"
                    />
                    <span>Select All Online ({visibleOnlineUsers.length})</span>
                  </label>
                  {selectedOnlineClientIds.length > 0 && (
                    <>
                      <span className="px-2.5 py-0.5 rounded-full bg-orange-600 text-white text-[11px]">
                        {selectedOnlineClientIds.length} Selected
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedOnlineClientIds([])}
                        className="text-zinc-500 hover:underline cursor-pointer"
                      >
                        Clear Selection
                      </button>
                    </>
                  )}
                </div>

                {selectedOnlineClientIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedSignedInUids.length > 0 && (
                      <button
                        type="button"
                        disabled={sendingOnlineAction}
                        onClick={async () => {
                          setSendingOnlineAction(true);
                          try {
                            for (const uid of selectedSignedInUids) {
                              await adminAdjustOrGiftUserCoins({
                                userId: uid,
                                mode: 'gift',
                                amountCoins: 500,
                                note: 'Live Online Reward +500 KM Coins from Kamweflex Admin!',
                              });
                            }
                            pushToast(
                              `Gifted +500 KM Coins to ${selectedSignedInUids.length} online user(s)!`,
                              'success'
                            );
                          } finally {
                            setSendingOnlineAction(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        🪙 Gift +500 KM ({selectedSignedInUids.length})
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={sendingOnlineAction}
                      onClick={async () => {
                        setSendingOnlineAction(true);
                        try {
                          await adminExecuteOnlineUsersAction({
                            targetUserIds: selectedSignedInUids,
                            targetClientIds: selectedOnlineClientIds,
                            actionType: 'mute_call',
                            message: 'Admin muted your live call microphone.',
                          });
                        } finally {
                          setSendingOnlineAction(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      Mute Call Mic
                    </button>

                    {selectedSignedInUids.length > 0 && (
                      <>
                        <button
                          type="button"
                          disabled={sendingOnlineAction}
                          onClick={async () => {
                            setSendingOnlineAction(true);
                            try {
                              for (const uid of selectedSignedInUids) {
                                const usr = users.find((x) => x.uid === uid);
                                if (usr && usr.role !== 'admin') {
                                  await adminManageUser(uid, { status: 'suspended' });
                                }
                              }
                            } finally {
                              setSendingOnlineAction(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          Suspend Account
                        </button>
                        <button
                          type="button"
                          disabled={sendingOnlineAction}
                          onClick={async () => {
                            setSendingOnlineAction(true);
                            try {
                              for (const uid of selectedSignedInUids) {
                                await adminManageUser(uid, { status: 'active' });
                              }
                            } finally {
                              setSendingOnlineAction(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          Activate Account
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      disabled={sendingOnlineAction}
                      onClick={async () => {
                        setSendingOnlineAction(true);
                        try {
                          await adminExecuteOnlineUsersAction({
                            targetUserIds: selectedSignedInUids,
                            targetClientIds: selectedOnlineClientIds,
                            actionType: 'force_disconnect',
                            message: 'Your session was disconnected by Kamweflex Admin.',
                          });
                          setSelectedOnlineClientIds([]);
                        } finally {
                          setSendingOnlineAction(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      Force Disconnect
                    </button>
                  </div>
                )}
              </div>

              {/* Direct Instant Popup Message Sender to Selected Online Users */}
              {selectedOnlineClientIds.length > 0 && (
                <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    value={onlineDirectNoticeTitle}
                    onChange={(e) => setOnlineDirectNoticeTitle(e.target.value)}
                    placeholder="Alert title..."
                    className="sm:w-48 px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-bold"
                  />
                  <input
                    type="text"
                    value={onlineDirectNoticeText}
                    onChange={(e) => setOnlineDirectNoticeText(e.target.value)}
                    placeholder={`Write an instant popup message to ${selectedOnlineClientIds.length} selected online user(s)...`}
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs"
                  />
                  <button
                    type="button"
                    disabled={sendingOnlineAction || !onlineDirectNoticeText.trim()}
                    onClick={async () => {
                      setSendingOnlineAction(true);
                      try {
                        await adminExecuteOnlineUsersAction({
                          targetUserIds: selectedSignedInUids,
                          targetClientIds: selectedOnlineClientIds,
                          actionType: 'notify',
                          title: onlineDirectNoticeTitle.trim() || 'Kamweflex Admin Notice',
                          message: onlineDirectNoticeText.trim(),
                        });
                        setOnlineDirectNoticeText('');
                      } finally {
                        setSendingOnlineAction(false);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Instant Popup</span>
                  </button>
                </div>
              )}
            </div>

            {/* Live Connected Users Roster */}
            {visibleOnlineUsers.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-500 border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl">
                No online sessions match this filter right now.
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleOnlineUsers.map((ou) => {
                  const isSelected = selectedOnlineClientIds.includes(ou.clientId);
                  const matchedAccount =
                    ou.userId && ou.userId !== 'guest'
                      ? users.find((u) => u.uid === ou.userId)
                      : undefined;
                  const onlineMinutes = Math.max(
                    1,
                    Math.round((Date.now() - (ou.connectedAtMs || Date.now())) / 60000)
                  );

                  return (
                    <div
                      key={ou.clientId}
                      className={`p-3.5 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition ${
                        isSelected
                          ? 'border-orange-500 bg-orange-500/5'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/40'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() =>
                            toggleSelectionId(ou.clientId, setSelectedOnlineClientIds)
                          }
                          aria-label={`Select online user ${ou.userName}`}
                          className="w-4 h-4 accent-orange-600 shrink-0 cursor-pointer"
                        />

                        <div className="relative shrink-0">
                          <ResilientImage
                            src={ou.avatarUrl || matchedAccount?.avatarUrl}
                            fallbackSrc={matchedAccount?.avatarUrl}
                            kind="avatar"
                            alt={ou.userName}
                            className="w-11 h-11 rounded-full object-cover border border-emerald-500/50 bg-zinc-800"
                          />
                          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-zinc-950" />
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-extrabold text-sm truncate">
                              {matchedAccount?.stageName || ou.userName}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                ou.userRole === 'admin'
                                  ? 'bg-amber-500/20 text-amber-500'
                                  : ou.userRole === 'artist'
                                  ? 'bg-cyan-500/20 text-cyan-500'
                                  : ou.userId && ou.userId !== 'guest'
                                  ? 'bg-emerald-500/20 text-emerald-500'
                                  : 'bg-zinc-500/20 text-zinc-400'
                              }`}
                            >
                              {ou.userId && ou.userId !== 'guest' ? ou.userRole : 'guest'}
                            </span>

                            {ou.inCall && (
                              <span className="px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-400 text-[10px] font-black">
                                In {ou.callMode || 'voice'} Call
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-zinc-500 flex flex-wrap items-center gap-2 mt-0.5">
                            <span>Page: {ou.activePage || 'home'}</span>
                            <span>•</span>
                            <span>Online {onlineMinutes}m</span>
                            {ou.listeningTrackTitle && (
                              <>
                                <span>•</span>
                                <span className="text-emerald-500 font-bold truncate max-w-[220px]">
                                  Playing: {ou.listeningTrackTitle}
                                </span>
                              </>
                            )}
                            {matchedAccount && (
                              <>
                                <span>•</span>
                                <span className="text-amber-500 font-bold">
                                  🪙 {(matchedAccount.kmCoins || 0).toLocaleString()} KM
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOnlineClientIds([ou.clientId]);
                            setOnlineDirectNoticeText(
                              `Hello ${ou.userName}, Kamweflex Admin is reaching out to you live.`
                            );
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 text-orange-500 text-xs font-extrabold cursor-pointer"
                        >
                          Notify
                        </button>

                        {matchedAccount && (
                          <button
                            type="button"
                            onClick={() => openCoinGiftModal(matchedAccount, 'gift')}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 text-xs font-extrabold cursor-pointer"
                          >
                            Gift KM
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            void adminExecuteOnlineUsersAction({
                              targetUserIds:
                                ou.userId && ou.userId !== 'guest' ? [ou.userId] : [],
                              targetClientIds: [ou.clientId],
                              actionType: 'force_disconnect',
                            })
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-red-600 hover:text-white text-xs font-bold transition cursor-pointer"
                        >
                          Disconnect
                        </button>

                        {matchedAccount && matchedAccount.role !== 'admin' && (
                          <button
                            type="button"
                            onClick={() => void adminDeleteUser(matchedAccount.uid)}
                            title="Delete user account permanently"
                            className="p-1.5 rounded-xl bg-red-600/15 hover:bg-red-600 text-red-500 hover:text-white transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 9: ALL USER ACCOUNTS (Listeners, Approved Artists/Creators & Admins) */}
      {adminTab === AdminSectionTab.ALL_USERS && (
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold">
                All Kamweflex Accounts — Listeners &amp; Approved Artists / Creators
              </h2>
              <p className="text-xs text-zinc-500">
                Select single or multiple users to set <strong>Free Upload</strong> or <strong>Free Upload for Premium</strong>, gift KM Coins, approve artists, or moderate accounts.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search listener, artist, UID..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs"
              />
            </div>
          </div>

          {/* Dedicated Account Category Cards (Listeners vs Approved Artists vs All) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setUserRoleFilter('all')}
              className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                userRoleFilter === 'all'
                  ? 'border-orange-500 bg-orange-500/10'
                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60'
              }`}
            >
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                Total Website Accounts
              </div>
              <div className="text-xl font-black mt-0.5">{users.length}</div>
            </button>

            <button
              type="button"
              onClick={() => setUserRoleFilter('listener')}
              className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                userRoleFilter === 'listener'
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60'
              }`}
            >
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-500">
                Listener Accounts
              </div>
              <div className="text-xl font-black mt-0.5">{listenerAccounts.length}</div>
            </button>

            <button
              type="button"
              onClick={() => setUserRoleFilter('artist')}
              className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                userRoleFilter === 'artist'
                  ? 'border-cyan-500 bg-cyan-500/10'
                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60'
              }`}
            >
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-500">
                Approved Artists / Creators
              </div>
              <div className="text-xl font-black mt-0.5">
                {users.filter((u) => u.role === 'artist' || (u.artistVerified && u.role !== 'admin')).length}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setUserRoleFilter('admin')}
              className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                userRoleFilter === 'admin'
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60'
              }`}
            >
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-500">
                Administrators
              </div>
              <div className="text-xl font-black mt-0.5">
                {users.filter((u) => u.role === 'admin').length}
              </div>
            </button>
          </div>

          {/* Role Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All Accounts (${users.length})` },
                {
                  id: 'listener',
                  label: `Listeners Account List (${listenerAccounts.length})`,
                },
                {
                  id: 'artist',
                  label: `Approved Artists / Creators (${
                    users.filter((u) => u.role === 'artist' || (u.artistVerified && u.role !== 'admin')).length
                  })`,
                },
                {
                  id: 'admin',
                  label: `Admins (${users.filter((u) => u.role === 'admin').length})`,
                },
              ] as const
            ).map((rf) => (
              <button
                key={rf.id}
                type="button"
                onClick={() => setUserRoleFilter(rf.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  userRoleFilter === rf.id
                    ? 'bg-orange-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {rf.label}
              </button>
            ))}
          </div>

          {/* Multi-Selection Bulk Action Bar for All User Accounts */}
          {filteredUsers.length > 0 && (
            <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-xs font-extrabold">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      filteredUsers.length > 0 &&
                      filteredUsers.every((u) => selectedUserIds.includes(u.uid))
                    }
                    onChange={() =>
                      toggleSelectAllIds(
                        filteredUsers.map((u) => u.uid),
                        selectedUserIds,
                        setSelectedUserIds
                      )
                    }
                    className="w-4 h-4 accent-orange-600 cursor-pointer"
                  />
                  <span>Select All Visible ({filteredUsers.length})</span>
                </label>
                {selectedUserIds.length > 0 && (
                  <>
                    <span className="px-2 py-0.5 rounded-full bg-orange-600 text-white text-[11px]">
                      {selectedUserIds.length} Selected
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedUserIds([])}
                      className="text-zinc-500 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>

              {selectedUserIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          freePremiumUpload: true,
                          freeUploadAllowed: true,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    💎 Free Upload for Premium ({selectedUserIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          freeUploadAllowed: true,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Free Upload ({selectedUserIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          grantFreePremiumSlots: 1,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    🎟️ +1 Free Slot ({selectedUserIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          freePremiumUploadSlots: 1,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-700 dark:text-orange-300 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Set Slots to 1
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          freePremiumUploadSlots: 0,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-600 dark:text-rose-300 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Retrieve Slots (0)
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        await adminSetUserUploadPrivileges(selectedUserIds, {
                          freeUploadAllowed: false,
                          freePremiumUpload: false,
                          freePremiumUploadSlots: 0,
                        });
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Clear Upload Privilege
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const uid of selectedUserIds) {
                          const target = users.find((u) => u.uid === uid);
                          if (target && target.role === 'listener') {
                            await adminManageUser(uid, {
                              role: 'artist',
                              artistVerified: true,
                              artistActivationStatus: 'approved',
                            });
                          }
                        }
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Approve as Artist
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const uid of selectedUserIds) {
                          await adminAdjustOrGiftUserCoins({
                            userId: uid,
                            mode: 'gift',
                            amountCoins: 500,
                            note: 'Batch +500 KM Coin gift from Kamweflex Admin!',
                          });
                        }
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Gift +🪙 500
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const uid of selectedUserIds) {
                          await adminManageUser(uid, { status: 'active' });
                        }
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600/90 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Activate
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      setRunningBulkAction(true);
                      try {
                        for (const uid of selectedUserIds) {
                          const target = users.find((u) => u.uid === uid);
                          if (target && target.role !== 'admin') {
                            await adminManageUser(uid, { status: 'suspended' });
                          }
                        }
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Suspend
                  </button>
                  <button
                    type="button"
                    disabled={runningBulkAction}
                    onClick={async () => {
                      const deletableIds = selectedUserIds.filter((uid) => {
                        const target = users.find((u) => u.uid === uid);
                        return Boolean(target && target.role !== 'admin');
                      });
                      if (deletableIds.length === 0) return;
                      const confirmed = await requestConfirmation({
                        title: 'Are you sure you want to delete permanently?',
                        message: `${deletableIds.length} selected user account(s) and their uploaded releases will be permanently deleted from the server. This action cannot be undone.`,
                        confirmLabel: 'Yes',
                        cancelLabel: 'No',
                        tone: 'danger',
                      });
                      if (!confirmed) return;
                      setRunningBulkAction(true);
                      try {
                        for (const uid of deletableIds) {
                          await adminDeleteUser(uid, { skipConfirm: true });
                        }
                        setSelectedUserIds([]);
                      } finally {
                        setRunningBulkAction(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          )}

          {filteredUsers.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500 border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl">
              No accounts found in this category yet. Newly registered Listener and Artist accounts appear here automatically in real time.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredUsers.map((u) => {
                const isSelected = selectedUserIds.includes(u.uid);
                return (
                  <div
                    key={u.uid}
                    className={`p-4 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition ${
                      isSelected
                        ? 'border-orange-500 bg-orange-500/5'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectionId(u.uid, setSelectedUserIds)}
                        aria-label={`Select ${u.displayName}`}
                        className="w-4 h-4 accent-orange-600 shrink-0 cursor-pointer"
                      />
                      <ResilientImage
                        src={u.avatarUrl}
                        kind="avatar"
                        alt={u.displayName}
                        className="w-11 h-11 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-sm truncate">{u.displayName}</span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                              u.role === 'admin'
                                ? 'bg-orange-500/15 text-orange-500'
                                : u.role === 'artist'
                                ? 'bg-cyan-500/15 text-cyan-500'
                                : 'bg-emerald-500/15 text-emerald-500'
                            }`}
                          >
                            {u.role === 'listener'
                              ? 'LISTENER ACCOUNT'
                              : u.role === 'artist'
                              ? 'ARTIST / CREATOR'
                              : 'ADMIN'}
                          </span>
                          {u.role === 'listener' && u.artistActivationStatus === 'pending' && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500 text-black text-[10px] font-black uppercase">
                              Artist Upgrade Requested
                            </span>
                          )}
                          {u.freePremiumUpload && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500 text-black text-[10px] font-black uppercase">
                              💎 FREE PREMIUM UPLOAD
                            </span>
                          )}
                          {(u.freePremiumUploadSlots || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 text-[10px] font-black uppercase">
                              🎟️ {u.freePremiumUploadSlots} FREE PREMIUM SLOT
                            </span>
                          )}
                          {!u.freePremiumUpload && u.freeUploadAllowed && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500 text-[10px] font-black uppercase">
                              FREE UPLOAD
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                              u.status === 'active'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : u.status === 'suspended'
                                ? 'bg-amber-500/15 text-amber-500'
                                : 'bg-red-500/15 text-red-500'
                            }`}
                          >
                            {u.status}
                          </span>
                        </div>
                        <div className="text-xs text-zinc-500 truncate mt-0.5 font-mono-num">
                          Balance:{' '}
                          <strong className="text-amber-500">
                            🪙 {(u.kmCoins || 0).toLocaleString()} KM Coins ({formatNairaFromCoins(u.kmCoins || 0, nairaRate)})
                          </strong>{' '}
                          • Rank #{u.rank || 1} • UID: {u.uid}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openCoinGiftModal(u, 'gift')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold cursor-pointer"
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span>Gift / Edit Coins</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => jumpToDirectMessageUser(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-cyan-500/40 text-cyan-600 dark:text-cyan-400 text-xs font-extrabold cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Message</span>
                      </button>

                      {isSuperAdmin && u.uid !== currentProfile?.uid && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewAdminUid(u.uid);
                            setNewAdminName(u.stageName || u.displayName);
                            const existingAdm = teamAdmins.find((a) => a.uid === u.uid);
                            if (existingAdm) {
                              setNewAdminEmail(existingAdm.email);
                              setNewAdminRole(existingAdm.role === 'auditor' ? 'auditor' : 'moderator');
                              setNewAdminScopes(
                                existingAdm.scopes.filter((s) => s !== AdminSectionTab.TEAM_ADMINS)
                              );
                            } else if (u.assignedAdminScopes && u.assignedAdminScopes.length > 0) {
                              setNewAdminScopes(
                                u.assignedAdminScopes.filter((s) => s !== AdminSectionTab.TEAM_ADMINS)
                              );
                            }
                            handleSelectAdminTab(AdminSectionTab.TEAM_ADMINS);
                            pushToast(
                              `Select the admin features to assign to ${u.stageName || u.displayName} and click Delegate Admin Access.`,
                              'info'
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>
                            {u.role === 'admin' || (u.assignedAdminScopes && u.assignedAdminScopes.length > 0)
                              ? 'Edit Admin Features'
                              : 'Assign Admin'}
                          </span>
                        </button>
                      )}

                      {u.role !== 'admin' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void adminSetUserUploadPrivileges([u.uid], {
                                grantFreePremiumSlots: 1,
                              })
                            }
                            title="Grant 1 Free Premium Upload Slot (0 KM Coins for 1 Premium song or video)"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 text-xs font-extrabold cursor-pointer"
                          >
                            <span>🎟️ +1 Free Premium Slot</span>
                          </button>

                          {(u.freePremiumUploadSlots || 0) > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void adminSetUserUploadPrivileges([u.uid], {
                                    freePremiumUploadSlots: Math.max(0, (u.freePremiumUploadSlots || 0) - 1),
                                  })
                                }
                                title="Reduce free premium upload slots by 1"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-extrabold cursor-pointer"
                              >
                                <span>-1 Slot</span>
                              </button>
                              {(u.freePremiumUploadSlots || 0) > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void adminSetUserUploadPrivileges([u.uid], {
                                      freePremiumUploadSlots: 1,
                                    })
                                  }
                                  title="Reduce free premium upload slots down to 1"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/40 text-orange-700 dark:text-orange-300 text-xs font-extrabold cursor-pointer"
                                >
                                  <span>Set to 1</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void adminSetUserUploadPrivileges([u.uid], {
                                    freePremiumUploadSlots: 0,
                                  })
                                }
                                title="Retrieve all free premium upload slots back to 0"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-600 dark:text-rose-300 text-xs font-extrabold cursor-pointer"
                              >
                                <span>Retrieve Slots (0)</span>
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              void adminSetUserUploadPrivileges([u.uid], {
                                freePremiumUpload: !u.freePremiumUpload,
                                ...(!u.freePremiumUpload ? { freeUploadAllowed: true } : {}),
                              })
                            }
                            title="Allow user to upload Premium music for 0 KM Coins"
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${
                              u.freePremiumUpload
                                ? 'bg-amber-500 border-amber-500 text-black'
                                : 'border-amber-500/40 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {u.freePremiumUpload
                                ? '💎 Free Premium ON'
                                : 'Unlimited Free Premium'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void adminSetUserUploadPrivileges([u.uid], {
                                freeUploadAllowed: !u.freeUploadAllowed,
                              })
                            }
                            title="Allow user to upload Free music directly"
                            className={`px-2.5 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${
                              u.freeUploadAllowed
                                ? 'bg-emerald-600 border-emerald-500 text-white'
                                : 'border-zinc-300 dark:border-zinc-700'
                            }`}
                          >
                            {u.freeUploadAllowed ? '✓ Free Upload ON' : 'Free Upload'}
                          </button>
                        </>
                      )}

                      {u.role === 'listener' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminManageUser(u.uid, {
                              role: 'artist',
                              artistVerified: true,
                              artistActivationStatus: 'approved',
                            });
                            await sendDirectMessage(
                              `Congratulations ${u.displayName}! Kamweflex Admin has approved your account as a Verified Artist / Creator. You can now upload Free & Premium music directly!`,
                              u.uid,
                              u.displayName
                            );
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                        >
                          Approve as Artist
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (adminOnlyMode) openEditUserModal(u);
                          else openArtistDashboard(u.uid);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-zinc-950 text-xs font-extrabold cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{adminOnlyMode ? 'Manage User' : 'View Dashboard'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPublicArtistModalProfile(u)}
                        className="px-2.5 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
                      >
                        Profile &amp; Wallet
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void adminManageUser(u.uid, { rank: Math.max(1, (u.rank || 5) - 1) })
                        }
                        title="Promote User Rank"
                        className="px-2 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
                      >
                        Rank ↑
                      </button>

                      <button
                        type="button"
                        onClick={() => void adminManageUser(u.uid, { rank: (u.rank || 1) + 1 })}
                        title="Lower User Rank"
                        className="px-2 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
                      >
                        Rank ↓
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditUserModal(u)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-bold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Manage</span>
                      </button>

                      {u.status !== 'active' ? (
                        <button
                          type="button"
                          onClick={() => adminManageUser(u.uid, { status: 'active' })}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Activate
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => adminManageUser(u.uid, { status: 'suspended' })}
                          className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Suspend
                        </button>
                      )}

                      {u.status !== 'banned' && u.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => adminManageUser(u.uid, { status: 'banned' })}
                          className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Ban
                        </button>
                      )}

                      {u.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => adminDeleteUser(u.uid)}
                          className="p-1.5 rounded-xl bg-red-500/15 text-red-500 hover:bg-red-600 hover:text-white transition cursor-pointer"
                          title="Delete Account"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 10: TEAM & ADMINS (Super Admin Delegation up to 3 Team & Admins + Instant Profile Access) */}
      {adminTab === AdminSectionTab.TEAM_ADMINS &&
        (() => {
          const delegatedAdminsList = teamAdmins.filter((a) => a.role !== 'super_admin');
          const delegatedSlotsUsed = delegatedAdminsList.length;
          const isEditingExistingDelegated = delegatedAdminsList.some(
            (a) => a.uid === newAdminUid.trim()
          );
          const slotsFullForNewMember = delegatedSlotsUsed >= 3 && !isEditingExistingDelegated;

          return (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-extrabold">Active Administration Team</h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase ${
                          delegatedSlotsUsed >= 3
                            ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40'
                            : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/35'
                        }`}
                      >
                        {delegatedSlotsUsed} / 3 Delegated Slots Used
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Super Admin can delegate up to <strong>3 people</strong> as Team &amp; Admins. Assigned members receive instant Admin Dashboard access on their Profile &amp; Menu in real time.
                    </p>
                  </div>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      disabled={syncingTeamPermissions}
                      onClick={async () => {
                        setSyncingTeamPermissions(true);
                        try {
                          await syncTeamAdminPermissionsNow();
                        } finally {
                          setSyncingTeamPermissions(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${syncingTeamPermissions ? 'animate-spin' : ''}`}
                      />
                      <span>{syncingTeamPermissions ? 'Syncing...' : 'Sync Team Permissions'}</span>
                    </button>
                  )}
                </div>

            <div className="space-y-3">
              {teamAdmins.map((adm) => (
                <div
                  key={adm.uid}
                  className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-extrabold text-sm flex flex-wrap items-center gap-2">
                        <span>{adm.displayName}</span>
                        <span className="px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-500 text-[10px] font-black uppercase">
                          {adm.role}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-500 truncate">
                        {adm.email} • UID: <span className="font-mono-num">{adm.uid}</span>
                      </div>
                    </div>

                    {isSuperAdmin && adm.role !== 'super_admin' && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setNewAdminUid(adm.uid);
                            setNewAdminName(adm.displayName);
                            setNewAdminEmail(adm.email);
                            setNewAdminRole(
                              adm.role === 'auditor' ? 'auditor' : 'moderator'
                            );
                            setNewAdminScopes(
                              adm.scopes.filter((s) => s !== AdminSectionTab.TEAM_ADMINS)
                            );
                            pushToast(
                              `Loaded ${adm.displayName}'s assigned scopes into the editor on the right.`,
                              'info'
                            );
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-xs font-extrabold cursor-pointer"
                        >
                          Edit Scopes
                        </button>
                        <button
                          type="button"
                          onClick={() => void revokeTeamAdmin(adm.uid)}
                          className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Revoke
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {adm.role === 'super_admin' ? (
                      <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold">
                        Full Owner Access (All 13 Sections)
                      </span>
                    ) : adm.scopes.length === 0 ? (
                      <span className="text-[11px] text-rose-500 font-semibold">
                        No scopes selected yet — click Edit Scopes to grant sections.
                      </span>
                    ) : (
                      adm.scopes.map((sc) => {
                        const meta = ADMIN_TABS.find((t) => t.id === sc);
                        return (
                          <span
                            key={sc}
                            className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[10px] font-bold text-zinc-700 dark:text-zinc-300"
                          >
                            {meta?.label || sc}
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleAddTeamMember}
            className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4"
          >
            <h3 className="text-base font-extrabold flex items-center gap-2">
              <Plus className="w-4 h-4 text-orange-500" />
              <span>Delegate or Update Moderator / Auditor Scopes</span>
            </h3>
            <div className="space-y-2">
              <label className="block text-[11px] font-extrabold text-orange-500 uppercase tracking-wider">
                Select Registered Kamweflex User (Auto-fills Exact Account UID) *
              </label>
              <select
                value={newAdminUid}
                onChange={(e) => {
                  const pickedUid = e.target.value;
                  setNewAdminUid(pickedUid);
                  const found = users.find((u) => u.uid === pickedUid);
                  if (found) {
                    setNewAdminName(found.stageName || found.displayName);
                    const existingTeam = teamAdmins.find((a) => a.uid === pickedUid);
                    if (existingTeam) {
                      setNewAdminEmail(existingTeam.email);
                      setNewAdminRole(existingTeam.role === 'auditor' ? 'auditor' : 'moderator');
                      setNewAdminScopes(
                        existingTeam.scopes.filter((s) => s !== AdminSectionTab.TEAM_ADMINS)
                      );
                    } else if (
                      Array.isArray(found.assignedAdminScopes) &&
                      found.assignedAdminScopes.length > 0
                    ) {
                      setNewAdminScopes(
                        found.assignedAdminScopes.filter((s) => s !== AdminSectionTab.TEAM_ADMINS)
                      );
                    }
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-orange-500/40 bg-orange-500/5 text-xs font-extrabold"
              >
                <option value="">-- Choose an existing registered user --</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.stageName || u.displayName} ({u.role.toUpperCase()}) — UID: {u.uid}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-zinc-500">
                Selecting a registered account writes their assigned scopes directly to their profile and the Admin ACL so they can immediately access every assigned feature from the top Menu, Profile, or Artist Dashboard.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder="Display Name (Auto-filled)"
                className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs"
              />
              <input
                type="email"
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="Member Email (Optional)"
                className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs"
              />
              <input
                type="text"
                value={newAdminUid}
                onChange={(e) => setNewAdminUid(e.target.value)}
                placeholder="Account UID (Auto-filled above)"
                className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-mono-num"
              />
              <select
                value={newAdminRole}
                onChange={(e) => setNewAdminRole(e.target.value as 'moderator' | 'auditor')}
                className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
              >
                <option value="moderator">Moderator</option>
                <option value="auditor">Financial Auditor</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-zinc-500">
                  Permitted Dashboard Scopes ({newAdminScopes.length} selected):
                </span>
                <div className="flex items-center gap-2 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() =>
                      setNewAdminScopes(
                        ADMIN_TABS.filter((t) => t.id !== AdminSectionTab.TEAM_ADMINS).map(
                          (t) => t.id
                        )
                      )
                    }
                    className="text-orange-500 hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <span className="text-zinc-400">·</span>
                  <button
                    type="button"
                    onClick={() => setNewAdminScopes([])}
                    className="text-zinc-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ADMIN_TABS.filter((t) => t.id !== AdminSectionTab.TEAM_ADMINS).map((t) => {
                  const checked = newAdminScopes.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={`flex items-center gap-2 text-xs p-2 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'border-orange-500/60 bg-orange-500/10 text-zinc-900 dark:text-white'
                          : 'border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) setNewAdminScopes((p) => [...p, t.id]);
                          else setNewAdminScopes((p) => p.filter((x) => x !== t.id));
                        }}
                        className="accent-orange-600"
                      />
                      <span className="truncate font-semibold">{t.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {slotsFullForNewMember && (
              <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-xs font-bold text-amber-700 dark:text-amber-300">
                Maximum of 3 delegated Team &amp; Admins reached (3 / 3 slots active). Select one of the existing 3 Team Admins on the left to update their scopes, or click Revoke to free a slot first.
              </div>
            )}

            <button
              type="submit"
              disabled={!isSuperAdmin || slotsFullForNewMember}
              className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {isEditingExistingDelegated
                ? 'Update Existing Team Admin Scopes Instantly'
                : `Delegate Admin Access Instantly (${delegatedSlotsUsed}/3 Used)`}
            </button>
          </form>
        </div>
          );
        })()}

      {/* TAB 11: AUDIT LOGS */}
      {adminTab === AdminSectionTab.AUDIT_LOGS && (
        <div className="kf-surface rounded-3xl p-5 sm:p-6 border border-zinc-200 dark:border-zinc-800 space-y-4">
          <div>
            <h2 className="text-lg font-extrabold">Immutable Platform Supervision &amp; Audit Logs</h2>
            <p className="text-xs text-zinc-500">
              Chronological audit trail of Paystack transactions, KM Coin payouts, track suspensions, and role changes.
            </p>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-500 text-[10px] font-black uppercase mr-2">
                    {log.action}
                  </span>
                  <span className="text-xs font-bold">{log.details}</span>
                </div>
                <div className="text-[11px] text-zinc-500 shrink-0">Actor: {log.actorName}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      </div>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUserEdits}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Modify User Account</h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-zinc-500 mb-1">Display Name</label>
                <input
                  type="text"
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-zinc-500 mb-1">Artist Stage Name</label>
                <input
                  type="text"
                  value={editStageName}
                  onChange={(e) => setEditStageName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-500 mb-1">Account Role</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
                  >
                    <option value="listener">Listener</option>
                    <option value="artist">Verified Artist</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-500 mb-1">Account Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as AccountStatus)}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-bold"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="banned">Banned</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-500 mb-1">KM Coin Balance</label>
                  <input
                    type="number"
                    value={editCoins}
                    onChange={(e) => setEditCoins(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-500 mb-1">Platform Rank</label>
                  <input
                    type="number"
                    value={editRank}
                    onChange={(e) => setEditRank(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs font-bold"
                  />
                </div>
              </div>

              {/* Upload Privileges inside Modify User Modal */}
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Upload Privileges &amp; 1-Slot Free Premium Grants
                </div>
                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editFreeUploadAllowed || editFreePremiumUpload}
                    onChange={(e) => setEditFreeUploadAllowed(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                  <span>Allow Free Standard Upload (Direct MP3/MP4 upload)</span>
                </label>
                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editFreePremiumUpload}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEditFreePremiumUpload(checked);
                      if (checked) setEditFreeUploadAllowed(true);
                    }}
                    className="w-4 h-4 accent-amber-500 cursor-pointer"
                  />
                  <span>💎 Unlimited Free Upload for Premium (₦0 Premium upload fee)</span>
                </label>
                <div className="pt-1 border-t border-amber-500/20 flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-cyan-700 dark:text-cyan-300">
                    🎟️ Free Premium Upload Slots (1-Time Each):
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    step={1}
                    value={editFreePremiumSlots}
                    onChange={(e) =>
                      setEditFreePremiumSlots(Math.max(0, Math.floor(Number(e.target.value) || 0)))
                    }
                    className="w-24 px-2.5 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-cyan-500/40 text-xs font-mono-num font-black text-center"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Save Account Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Notifications & Alerts Modal (with Full Reader + Multi-Selection Bulk Actions) */}
      {showAdminAlertsModal && (
        <div className="fixed inset-0 z-[115] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 shadow-2xl space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg sm:text-xl font-black flex items-center gap-2">
                  <Bell className="w-5 h-5 text-orange-500" />
                  <span>Admin Notifications &amp; Alerts</span>
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {unreadAlertsCount} unread • New account registrations, uploads, repairs, and flags appear here in real time
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void markAllAlertsRead()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Mark All as Read</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAdminAlertsModal(false)}
                  className="px-3 py-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            {alerts.length > 0 && (
              <div className="p-2.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-extrabold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      alerts.length > 0 && alerts.every((al) => selectedAlertIds.includes(al.id))
                    }
                    onChange={() =>
                      toggleSelectAllIds(
                        alerts.map((al) => al.id),
                        selectedAlertIds,
                        setSelectedAlertIds
                      )
                    }
                    className="w-4 h-4 accent-orange-600 cursor-pointer"
                  />
                  <span>Select All ({alerts.length})</span>
                </label>

                {selectedAlertIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-extrabold text-orange-500 mr-1">
                      {selectedAlertIds.length} Selected
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await markSelectedAlertsRead(selectedAlertIds);
                        setSelectedAlertIds([]);
                      }}
                      className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Mark Selected Read
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteAdminAlerts(selectedAlertIds);
                        setSelectedAlertIds([]);
                      }}
                      className="px-3 py-1 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Delete Selected
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-3 overflow-y-auto pr-1 flex-1">
              {alerts.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">
                  No admin alerts right now. New user account sign-ups, uploads, repairs, and flags appear here in real time.
                </div>
              ) : (
                alerts.map((al) => {
                  const isSelected = selectedAlertIds.includes(al.id);
                  return (
                    <div
                      key={al.id}
                      className={`w-full p-4 rounded-2xl border transition flex items-start gap-3 ${
                        isSelected
                          ? 'border-orange-500 bg-orange-500/10'
                          : al.read
                          ? 'border-zinc-200 dark:border-zinc-800 hover:border-orange-500/40'
                          : 'border-orange-500/50 bg-orange-500/5'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectionId(al.id, setSelectedAlertIds)}
                        aria-label={`Select alert ${al.title}`}
                        className="w-4 h-4 accent-orange-600 shrink-0 mt-2.5 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void markAlertRead(al.id);
                          setViewingAdminAlert(al);
                        }}
                        className="flex-1 text-left flex items-start gap-3.5 cursor-pointer min-w-0"
                      >
                        <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0 mt-0.5">
                          {al.type === 'flag' ? (
                            <Flag className="w-4 h-4" />
                          ) : al.type === 'repair' ? (
                            <Upload className="w-4 h-4 text-cyan-500" />
                          ) : al.type === 'upload' ? (
                            <Music className="w-4 h-4" />
                          ) : al.type === 'account' ? (
                            <UserCheck className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <AlertTriangle className="w-4 h-4" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-extrabold text-sm">{al.title}</span>
                            <span className="text-[11px] text-zinc-400">{al.timeLabel}</span>
                          </div>
                          <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1 whitespace-pre-wrap break-words leading-relaxed">
                            {al.body}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            {al.trackBadge && (
                              <span className="px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 text-[11px] font-extrabold">
                                {al.trackBadge}
                              </span>
                            )}
                            <span className="text-[11px] text-zinc-400 font-semibold">
                              By {al.uploaderName}
                            </span>
                            <span className="text-[11px] font-extrabold text-orange-500">
                              Open details →
                            </span>
                          </div>
                        </div>
                      </button>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleAlertClick(al)}
                          className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          Review
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteAdminAlerts([al.id])}
                          title="Delete Alert Permanently"
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Full Admin Alert Content Reader Modal */}
      {viewingAdminAlert && (
        <div className="fixed inset-0 z-[125] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 shadow-2xl space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <span className="inline-flex px-2.5 py-0.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 text-[10px] font-extrabold uppercase tracking-wider">
                  {viewingAdminAlert.type} Alert
                </span>
                <h3 className="text-base sm:text-lg font-black mt-1 break-words">
                  {viewingAdminAlert.title}
                </h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  By {viewingAdminAlert.uploaderName} • {viewingAdminAlert.timeLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingAdminAlert(null)}
                className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {viewingAdminAlert.trackBadge && (
              <div className="px-3 py-2 rounded-xl bg-orange-500/10 border border-orange-500/30 text-xs font-extrabold text-orange-600 dark:text-orange-300">
                Linked Release: {viewingAdminAlert.trackBadge}
              </div>
            )}

            <div className="flex-1 overflow-y-auto rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words">
              {viewingAdminAlert.body}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={async () => {
                  const targetId = viewingAdminAlert.id;
                  setViewingAdminAlert(null);
                  await deleteAdminAlerts([targetId]);
                  setSelectedAlertIds((prev) => prev.filter((id) => id !== targetId));
                }}
                className="px-3.5 py-2 rounded-xl bg-red-600/15 hover:bg-red-600 text-red-600 hover:text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Alert</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingAdminAlert;
                    setViewingAdminAlert(null);
                    void handleAlertClick(target);
                  }}
                  className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Open Review Section
                </button>
                <button
                  type="button"
                  onClick={() => setViewingAdminAlert(null)}
                  className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Track with Reason Modal */}
      {rejectingTrack && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rejectingTrack) return;
              const target = rejectingTrack;
              setRejectingTrack(null);
              await moderateTrack(target.id, {
                status: 'rejected',
                rejectionReason: trackRejectReason.trim(),
              });
            }}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-base">Reject Track &amp; Notify Artist</h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  &ldquo;{rejectingTrack.title}&rdquo; by {rejectingTrack.artistName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectingTrack(null)}
                className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold">Select Quick Reason or Customize</label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Audio master is below 320kbps studio quality.',
                  'Cover artwork is blurry or contains unauthorized watermarks.',
                  'Copyright / ownership verification required before publishing.',
                  'Incomplete track metadata or wrong genre tag.',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTrackRejectReason(preset)}
                    className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 hover:bg-amber-500/15 text-[11px] font-semibold text-left cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                required
                value={trackRejectReason}
                onChange={(e) => setTrackRejectReason(e.target.value)}
                placeholder="Write clear feedback so the artist knows why this track was rejected..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectingTrack(null)}
                className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Confirm Rejection &amp; Send Reason
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Withdrawal / Transaction Modal */}
      {rejectingTx && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rejectingTx || processingTxId === rejectingTx.id) return;
              const target = rejectingTx;
              setProcessingTxId(target.id);
              setRejectingTx(null);
              try {
                await reviewTransaction(target.id, 'rejected', txRejectReason.trim());
              } finally {
                setProcessingTxId(null);
              }
            }}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-base">Decline Request &amp; Notify User</h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {rejectingTx.userName} • ₦{rejectingTx.amountNaira.toLocaleString()} ({rejectingTx.reference})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectingTx(null)}
                className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Reason Sent to {rejectingTx.userName}</label>
              <textarea
                rows={3}
                required
                value={txRejectReason}
                onChange={(e) => setTxRejectReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectingTx(null)}
                className="px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
              >
                Decline &amp; Send Notice
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Gift / Edit User KM Coins Modal (Sends Real-Time Kamweflex Notification) */}
      {coinGiftTargetUser && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!coinGiftTargetUser) return;
              setSubmittingCoinGift(true);
              try {
                const ok = await adminAdjustOrGiftUserCoins({
                  userId: coinGiftTargetUser.uid,
                  mode: coinGiftMode,
                  amountCoins: Number(coinGiftAmount || 0),
                  note: coinGiftNote.trim(),
                  coinType: coinGiftCoinType,
                });
                if (ok) {
                  setCoinGiftTargetUser(null);
                }
              } finally {
                setSubmittingCoinGift(false);
              }
            }}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto no-scrollbar"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ResilientImage
                  src={coinGiftTargetUser.avatarUrl}
                  kind="avatar"
                  alt={coinGiftTargetUser.displayName}
                  className="w-12 h-12 rounded-xl object-cover border border-amber-500/40 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-base truncate">
                      {coinGiftTargetUser.stageName || coinGiftTargetUser.displayName}
                    </h3>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-orange-500/15 text-orange-500">
                      {coinGiftTargetUser.role}
                    </span>
                  </div>
                  <div className="text-xs font-mono-num text-amber-500 font-extrabold">
                    Total Balance: 🪙 {(coinGiftTargetUser.kmCoins || 0).toLocaleString()} (
                    {formatNairaFromCoins(coinGiftTargetUser.kmCoins || 0, nairaRate)})
                  </div>
                  <div className="text-[11px] font-mono-num text-zinc-500 dark:text-zinc-400 mt-0.5 flex flex-wrap gap-x-2">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                      Withdrawable: 🪙{' '}
                      {Math.max(
                        0,
                        (coinGiftTargetUser.kmCoins || 0) - (coinGiftTargetUser.nonWithdrawableCoins || 0)
                      ).toLocaleString()}
                    </span>
                    <span>•</span>
                    <span className="text-amber-600 dark:text-amber-400">
                      Non-Withdrawable: 🪙 {(coinGiftTargetUser.nonWithdrawableCoins || 0).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCoinGiftTargetUser(null)}
                className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-500 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  setCoinGiftMode('gift');
                  setCoinGiftAmount('500');
                }}
                className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                  coinGiftMode === 'gift'
                    ? 'bg-amber-500 text-black shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                🎁 Gift / Add Coins
              </button>
              <button
                type="button"
                onClick={() => {
                  setCoinGiftMode('set');
                  setCoinGiftAmount(String(coinGiftTargetUser.kmCoins || 0));
                }}
                className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                  coinGiftMode === 'set'
                    ? 'bg-cyan-500 text-black shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                ✏️ Edit Exact Balance
              </button>
            </div>

            {/* WITHDRAWABLE VS NON-WITHDRAWABLE SELECTION (when gifting coins) */}
            {coinGiftMode === 'gift' && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  Choose Withdrawal Policy for this Coin Gift:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCoinGiftCoinType('withdrawable');
                      setCoinGiftNote(
                        'Withdrawable KM Coin reward from Kamweflex Admin (eligible for bank cash-out or sharing)!'
                      );
                    }}
                    className={`p-3 rounded-2xl text-left border transition cursor-pointer flex flex-col justify-between ${
                      coinGiftCoinType === 'withdrawable'
                        ? 'bg-emerald-500/15 border-emerald-500 ring-2 ring-emerald-500/30'
                        : 'bg-zinc-50 dark:bg-zinc-900/70 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <div className="text-xs font-extrabold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                          <Landmark className="w-3.5 h-3.5 shrink-0" />
                          <span>Withdrawable Coins</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 shrink-0">
                          Cash-Out OK
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-1.5 leading-snug">
                        Eligible for Nigerian bank cash-out. Even if the recipient shares or tips these coins to other users, they can also withdraw them.
                      </p>
                    </div>
                    {coinGiftCoinType === 'withdrawable' && (
                      <div className="mt-2 text-[10px] font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        <span>Active Selection</span>
                      </div>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCoinGiftCoinType('non_withdrawable');
                      setCoinGiftNote(
                        'In-App Promo KM Coin gift from Kamweflex Admin (in-app spend only, non-withdrawable)!'
                      );
                    }}
                    className={`p-3 rounded-2xl text-left border transition cursor-pointer flex flex-col justify-between ${
                      coinGiftCoinType === 'non_withdrawable'
                        ? 'bg-amber-500/15 border-amber-500 ring-2 ring-amber-500/30'
                        : 'bg-zinc-50 dark:bg-zinc-900/70 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <div className="text-xs font-extrabold flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                          <Gift className="w-3.5 h-3.5 shrink-0" />
                          <span>Non-Withdrawable</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                          In-App Only
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-1.5 leading-snug">
                        For in-app spending only. Even if the recipient shares or tips these coins to many people, recipients cannot withdraw them.
                      </p>
                    </div>
                    {coinGiftCoinType === 'non_withdrawable' && (
                      <div className="mt-2 text-[10px] font-black text-amber-600 dark:text-amber-400 flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        <span>Active Selection</span>
                      </div>
                    )}
                  </button>
                </div>
              </div>
            )}

            {coinGiftMode === 'gift' && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-zinc-500">Quick Presets:</span>
                <div className="flex flex-wrap gap-1.5">
                  {[100, 250, 500, 1000, 2500, 5000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCoinGiftAmount(String(preset))}
                      className={`px-3 py-1 rounded-lg text-[11px] font-mono-num font-bold cursor-pointer transition ${
                        Number(coinGiftAmount) === preset
                          ? coinGiftCoinType === 'withdrawable'
                            ? 'bg-emerald-500 text-black font-extrabold'
                            : 'bg-amber-500 text-black font-extrabold'
                          : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                      }`}
                    >
                      +🪙 {preset.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1">
                {coinGiftMode === 'gift'
                  ? `KM Coins to Gift (${coinGiftCoinType === 'withdrawable' ? 'Withdrawable' : 'Non-Withdrawable'} • 1 Coin = ₦${nairaRate.toFixed(2)})`
                  : 'New Exact KM Coin Wallet Balance'}
              </label>
              <input
                type="number"
                min={coinGiftMode === 'gift' ? 1 : 0}
                step={1}
                required
                value={coinGiftAmount}
                onChange={(e) => setCoinGiftAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-mono-num font-extrabold"
              />

              {/* Dynamic Real-Time Balance Breakdown */}
              <div className="mt-2.5 p-3 rounded-2xl bg-zinc-100 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 space-y-1.5 text-xs font-mono-num">
                <div className="flex justify-between items-center font-extrabold">
                  <span className="text-zinc-700 dark:text-zinc-300">Resulting Total Balance:</span>
                  <span className="text-sm font-black text-amber-500">
                    🪙{' '}
                    {(coinGiftMode === 'gift'
                      ? (coinGiftTargetUser.kmCoins || 0) + Math.max(0, Math.round(Number(coinGiftAmount || 0)))
                      : Math.max(0, Math.round(Number(coinGiftAmount || 0)))
                    ).toLocaleString()}{' '}
                    KM Coins
                  </span>
                </div>

                {coinGiftMode === 'gift' && (
                  <div className="pt-1.5 border-t border-zinc-200 dark:border-zinc-800/80 space-y-1 text-[11px]">
                    <div className="flex justify-between items-center">
                      <span className="text-zinc-500 flex items-center gap-1">
                        <Landmark className="w-3 h-3 text-emerald-500" />
                        <span>• Resulting Withdrawable Balance:</span>
                      </span>
                      <span
                        className={
                          coinGiftCoinType === 'withdrawable'
                            ? 'text-emerald-600 dark:text-emerald-400 font-extrabold'
                            : 'text-zinc-600 dark:text-zinc-400 font-bold'
                        }
                      >
                        🪙{' '}
                        {(
                          Math.max(
                            0,
                            (coinGiftTargetUser.kmCoins || 0) - (coinGiftTargetUser.nonWithdrawableCoins || 0)
                          ) +
                          (coinGiftCoinType === 'withdrawable'
                            ? Math.max(0, Math.round(Number(coinGiftAmount || 0)))
                            : 0)
                        ).toLocaleString()}
                        {coinGiftCoinType === 'withdrawable' &&
                          ` (+${Math.max(0, Math.round(Number(coinGiftAmount || 0))).toLocaleString()})`}
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-zinc-500 flex items-center gap-1">
                        <Gift className="w-3 h-3 text-amber-500" />
                        <span>• Resulting Non-Withdrawable:</span>
                      </span>
                      <span
                        className={
                          coinGiftCoinType === 'non_withdrawable'
                            ? 'text-amber-600 dark:text-amber-400 font-extrabold'
                            : 'text-zinc-600 dark:text-zinc-400 font-bold'
                        }
                      >
                        🪙{' '}
                        {(
                          (coinGiftTargetUser.nonWithdrawableCoins || 0) +
                          (coinGiftCoinType === 'non_withdrawable'
                            ? Math.max(0, Math.round(Number(coinGiftAmount || 0)))
                            : 0)
                        ).toLocaleString()}
                        {coinGiftCoinType === 'non_withdrawable' &&
                          ` (+${Math.max(0, Math.round(Number(coinGiftAmount || 0))).toLocaleString()})`}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                Kamweflex Notification Message Sent to {coinGiftTargetUser.displayName}
              </label>
              <textarea
                rows={2}
                value={coinGiftNote}
                onChange={(e) => setCoinGiftNote(e.target.value)}
                placeholder="Write a gift message or reason for this user..."
                className="w-full px-3.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submittingCoinGift}
                onClick={() => setCoinGiftTargetUser(null)}
                className="px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-bold cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingCoinGift}
                className={`px-5 py-2.5 rounded-xl text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition ${
                  coinGiftMode === 'gift'
                    ? coinGiftCoinType === 'withdrawable'
                      ? 'bg-emerald-600 hover:bg-emerald-500 shadow-md shadow-emerald-600/25'
                      : 'bg-amber-600 hover:bg-amber-500 shadow-md shadow-amber-600/25'
                    : 'bg-cyan-600 hover:bg-cyan-500 shadow-md shadow-cyan-600/25'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                <span>
                  {submittingCoinGift
                    ? 'Sending & Notifying...'
                    : coinGiftMode === 'gift'
                    ? coinGiftCoinType === 'withdrawable'
                      ? `Gift +🪙 ${Number(coinGiftAmount || 0).toLocaleString()} Withdrawable & Notify`
                      : `Gift +🪙 ${Number(coinGiftAmount || 0).toLocaleString()} Non-Withdrawable & Notify`
                    : 'Save Balance & Notify User'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

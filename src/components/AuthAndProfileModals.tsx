import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  Bell,
  Bot,
  Check,
  CheckCircle2,
  Coins,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Gift,
  Headphones,
  HelpCircle,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Maximize2,
  MessageSquare,
  Moon,
  Music,
  Play,
  RefreshCw,
  Send,
  Share2,
  Shield,
  ShieldAlert,
  Sliders,
  Sun,
  Zap,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { BRAND_LOGO_URL, SUPER_ADMIN_EMAIL } from '../firebase';
import { ResilientImage } from './ResilientImage';
import { SharedUploadPanel } from './SharedUploadPanel';
import { usePlatform } from '../context/PlatformContext';
import {
  ActivePageView,
  AdminSectionTab,
  ArtistSectionTab,
  UserNotificationItem,
  formatNairaFromCoins,
} from '../types';
import { KfxWallet } from './KfxWallet';
import { KaraokeLyricsViewer } from './KaraokeLyricsViewer';
import { useRegisterBackOverlay } from '../utils/backNavigation';
import {
  AndroidApkServerInfo,
  downloadAndroidApkFile,
  fetchAndroidApkInfo,
  formatApkSizeMb,
  isLocalApkPath,
  isRunningInsideIframe,
  probeApkBinaryAvailable,
  resolveDashboardApkUrl,
} from '../utils/apkDownload';

const ADMIN_SCOPE_LABELS: Record<AdminSectionTab, string> = {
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
  [AdminSectionTab.ONLINE_USERS]: 'Online Users Live',
  [AdminSectionTab.ALL_USERS]: 'All User Accounts',
  [AdminSectionTab.TEAM_ADMINS]: 'Team & Admins',
  [AdminSectionTab.AUDIT_LOGS]: 'Audit Logs',
  [AdminSectionTab.DOCUMENTATION_MANAGER]: 'Docs & AI Index',
  [AdminSectionTab.PERFORMANCE_OPTIMIZATION]: 'Performance Center',
  [AdminSectionTab.DISTRIBUTION_ROYALTIES]: 'Distribution & Royalties',
};

export const COUNTRIES_LIST: string[] = [
  'Nigeria',
  'Ghana',
  'South Africa',
  'Kenya',
  'Cameroon',
  'Tanzania',
  'Uganda',
  'Rwanda',
  'Ethiopia',
  'Senegal',
  "Côte d'Ivoire",
  'Zambia',
  'Zimbabwe',
  'Benin',
  'Togo',
  'Sierra Leone',
  'Liberia',
  'Gambia',
  'Niger',
  'Chad',
  'Egypt',
  'Morocco',
  'Algeria',
  'United Kingdom',
  'United States',
  'Canada',
  'Germany',
  'France',
  'Italy',
  'Spain',
  'Netherlands',
  'Ireland',
  'Sweden',
  'Norway',
  'Switzerland',
  'United Arab Emirates',
  'Saudi Arabia',
  'India',
  'China',
  'Japan',
  'Brazil',
  'Jamaica',
  'Trinidad and Tobago',
  'Australia',
];

export const AuthAndProfileModals: React.FC = () => {
  const {
    showAuthModal,
    setShowAuthModal,
    showProfileModal,
    setShowProfileModal,
    showUploadModal,
    setShowUploadModal,
    showWalletModal,
    setShowWalletModal,
    walletModalAction,
    walletModalTrigger,
    setShowAiAgentModal,
    selectedLyricsTrack,
    setSelectedLyricsTrack,
    publicArtistModalProfile,
    setPublicArtistModalProfile,
    firebaseUser,
    currentProfile,
    privateInfo,
    isAdmin,
    isSuperAdmin,
    adminScopes,
    favoriteIds,
    followingIds,
    toggleFollowUser,
    masterControls,
    coinEconomy,
    messages,
    markMessageRead,
    markAllMyMessagesRead,
    signInWithGoogle,
    signInWithEmail,
    registerAccount,
    requestPasswordReset,
    changeAccountPassword,
    requestEmailVerification,
    submitArtistActivationRequest,
    adminAdjustOrGiftUserCoins,
    adminSetUserUploadPrivileges,
    logoutAccount,
    setActivePage,
    openArtistDashboard,
    openAdminDashboard,
    sendDirectMessage,
    tracks,
    users,
    playTrack,
    playVideo,
    currentTrack,
    currentTime,
    seekTo,
    songLyricsMap,
    downloadTrack,
    downloadingTrackIds,
    getPremiumDownloadUnlockStatus,
    effectiveColorMode,
    toggleQuickColorMode,
    userNotifications,
    unreadUserNotificationsCount,
    hasMoreUserNotifications,
    loadingMoreUserNotifications,
    loadMoreUserNotifications,
    notificationPrefs,
    pushPermissionState,
    enablePushNotifications,
    updateNotificationPreferences,
    markUserNotificationRead,
    markAllUserNotificationsRead,
    deleteUserNotifications,
    dataSyncError,
    retryFirestoreSync,
    openHelpDoc,
    pushToast,
    distributionReleases,
  } = usePlatform();

  const [lyricsFullscreenStage, setLyricsFullscreenStage] = useState(false);
  // Auth Modal State (Defaults to Music Listener on Create Account)
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [forgotPasswordMode, setForgotPasswordMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [sendingResetLink, setSendingResetLink] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [signupRole, setSignupRole] = useState<'artist' | 'listener'>('listener');
  const [country, setCountry] = useState('Nigeria');
  const [genre, setGenre] = useState('Afrobeats');
  const [showPassword, setShowPassword] = useState(false);
  const [submittingAuth, setSubmittingAuth] = useState(false);
  const [androidApkAvailable, setAndroidApkAvailable] = useState(false);
  const [androidApkInfo, setAndroidApkInfo] = useState<AndroidApkServerInfo | null>(null);
  const [checkingAndroidApk, setCheckingAndroidApk] = useState(false);

  useEffect(() => {
    if (!showAuthModal) return;
    let active = true;
    const controller = new AbortController();
    setCheckingAndroidApk(true);
    fetchAndroidApkInfo()
      .then(async (info) => {
        if (!active) return;
        if (info && info.available) {
          setAndroidApkInfo(info);
          setAndroidApkAvailable(true);
          return;
        }
        const apkHeadUrl = resolveDashboardApkUrl(null, info);
        const reachable = apkHeadUrl ? await probeApkBinaryAvailable(apkHeadUrl) : false;
        if (active) setAndroidApkAvailable(reachable);
      })
      .catch(() => {
        if (active && !controller.signal.aborted) setAndroidApkAvailable(false);
      })
      .finally(() => {
        if (active && !controller.signal.aborted) setCheckingAndroidApk(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [showAuthModal]);

  // Profile Modal: Password Change, Theme, Notifications, Direct Message Reply & Listener Upgrade State
  const profileModalScrollRef = useRef<HTMLDivElement | null>(null);
  const [showProfilePasswordBox, setShowProfilePasswordBox] = useState(false);
  const [showProfileNotifFeed, setShowProfileNotifFeed] = useState(false);
  const [showProfileNotifPrefs, setShowProfileNotifPrefs] = useState(false);
  const [selectedUserNotifIds, setSelectedUserNotifIds] = useState<string[]>([]);
  const [viewingUserNotification, setViewingUserNotification] =
    useState<UserNotificationItem | null>(null);
  const [newProfilePassword, setNewProfilePassword] = useState('');
  const [confirmProfilePassword, setConfirmProfilePassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [submittingArtistUpgrade, setSubmittingArtistUpgrade] = useState(false);
  const [dmReplyBody, setDmReplyBody] = useState('');
  const [sendingDmReply, setSendingDmReply] = useState(false);
  const [showListenerDmModal, setShowListenerDmModal] = useState(false);
  const [expandCoverLightbox, setExpandCoverLightbox] = useState(false);

  useEffect(() => {
    if (showProfileModal && profileModalScrollRef.current) {
      profileModalScrollRef.current.scrollTop = 0;
    }
  }, [showProfileModal]);

  useEffect(() => {
    setExpandCoverLightbox(false);
  }, [selectedLyricsTrack?.id]);

  useEffect(() => {
    if (showListenerDmModal && currentProfile) {
      const hasUnread = messages.some(
        (m) => m.artistId === currentProfile.uid && m.senderId !== currentProfile.uid && !m.read
      );
      if (hasUnread) {
        void markAllMyMessagesRead();
      }
    }
  }, [showListenerDmModal, currentProfile, messages, markAllMyMessagesRead]);

  const [quickUploadBusy, setQuickUploadBusy] = useState(false);

  const isUnverifiedSuperSession = Boolean(
    firebaseUser &&
      !firebaseUser.emailVerified &&
      firebaseUser.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()
  );

  useRegisterBackOverlay('auth_modal', showAuthModal, () => setShowAuthModal(false), 60);
  useRegisterBackOverlay('profile_modal', showProfileModal, () => setShowProfileModal(false), 60);
  useRegisterBackOverlay(
    'upload_modal',
    showUploadModal,
    () => {
      if (!quickUploadBusy) setShowUploadModal(false);
    },
    60
  );
  useRegisterBackOverlay('wallet_modal', showWalletModal, () => setShowWalletModal(false), 60);
  useRegisterBackOverlay(
    'lyrics_modal',
    Boolean(selectedLyricsTrack),
    () => setSelectedLyricsTrack(null),
    62
  );
  useRegisterBackOverlay(
    'public_artist_modal',
    Boolean(publicArtistModalProfile),
    () => setPublicArtistModalProfile(null),
    62
  );
  useRegisterBackOverlay(
    'listener_dm_modal',
    Boolean(showListenerDmModal && firebaseUser && currentProfile),
    () => setShowListenerDmModal(false),
    70
  );
  useRegisterBackOverlay(
    'user_notif_detail_modal',
    Boolean(viewingUserNotification),
    () => setViewingUserNotification(null),
    75
  );
  useRegisterBackOverlay(
    'cover_lightbox_modal',
    expandCoverLightbox,
    () => setExpandCoverLightbox(false),
    80
  );
  useRegisterBackOverlay(
    'lyrics_fullscreen_stage',
    lyricsFullscreenStage,
    () => setLyricsFullscreenStage(false),
    85
  );

  // Admin Public Profile Wallet Gifting / Editing State
  const [adminCoinMode, setAdminCoinMode] = useState<'gift' | 'set'>('gift');
  const [adminCoinAmount, setAdminCoinAmount] = useState('500');
  const [adminCoinNote, setAdminCoinNote] = useState('Free KM Coin reward from Kamweflex Admin!');
  const [savingAdminCoinAction, setSavingAdminCoinAction] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      pushToast('Please enter a valid email and password (min 6 characters).', 'warning');
      return;
    }
    setSubmittingAuth(true);
    try {
      if (authTab === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await registerAccount({
          email,
          password,
          displayName: displayName.trim() || email.split('@')[0],
          role: signupRole,
          country,
          genre,
        });
      }
    } finally {
      setSubmittingAuth(false);
    }
  };

  return (
    <>
      {/* 1. SIGN IN / CREATE ACCOUNT MODAL (Exact match to image_login_page.jpg) */}
      {showAuthModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3.5 overflow-y-auto">
          <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-6 sm:p-7 shadow-2xl my-auto">
            <button
              type="button"
              onClick={() => openHelpDoc('account-signup-login')}
              title="Account & Sign In Help Guide"
              className="absolute top-5 left-5 inline-flex items-center gap-1 text-xs font-bold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
              <span>Help</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              aria-label="Close Sign In"
              className="absolute top-5 right-5 text-zinc-400 hover:text-zinc-800 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Centered Brand Lockup */}
            <div className="flex items-center justify-center gap-3 mb-4">
              <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-[#1DB954] bg-black shadow-md shrink-0">
                <ResilientImage
                  src={BRAND_LOGO_URL}
                  kind="logo"
                  alt="kamweflex.com"
                  loading="eager"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="font-display text-2xl font-extrabold tracking-tight">
                <span className="text-zinc-900 dark:text-white">kamwe</span>
                <span className="text-[#15803D] dark:text-[#1DB954]">flex.com</span>
              </div>
            </div>

            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-center text-zinc-900 dark:text-white">
              Welcome Back to Kamweflex
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-center text-zinc-500 dark:text-[#B3B3B3] leading-relaxed">
              Sign in to access your personal account, saved favorites, or verified creator tools.
            </p>

            {/* Kamweflex AI Agent Helper Button on Login / Create Account Page */}
            <div className="mt-3.5 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAiAgentModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#1DB954]/12 hover:bg-[#1DB954]/20 border border-[#1DB954]/40 text-zinc-900 dark:text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer"
              >
                <Bot className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] shrink-0" />
                <span>Ask Kamweflex AI Agent</span>
              </button>
            </div>

            {/* Native Android App Download — only enabled when a real APK is published */}
            <div className="mt-3.5">
              {androidApkAvailable ? (
                <a
                  href={resolveDashboardApkUrl(null, androidApkInfo)}
                  download="Kamweflex-Android.apk"
                  onClick={(e) => {
                    const targetUrl = resolveDashboardApkUrl(null, androidApkInfo);
                    if (isRunningInsideIframe() || isLocalApkPath(targetUrl)) {
                      e.preventDefault();
                      void downloadAndroidApkFile(
                        targetUrl,
                        'Kamweflex-Android.apk'
                      );
                    }
                  }}
                  className="w-full py-3 px-4 rounded-full bg-zinc-900 dark:bg-[#242424] hover:bg-zinc-800 dark:hover:bg-[#2E2E2E] border border-[#1DB954]/60 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-sm transition-colors"
                  aria-label="Download Kamweflex Android application"
                >
                  <Download className="w-4 h-4 text-[#1DB954]" />
                  <span>
                    Download Kamweflex Android App (v{androidApkInfo?.compiledVersionName || androidApkInfo?.versionName || '2.5.6'}
                    {formatApkSizeMb(androidApkInfo?.sizeBytes)
                      ? ` • ${formatApkSizeMb(androidApkInfo?.sizeBytes)}`
                      : ''})
                  </span>
                </a>
              ) : (
                <div
                  className="w-full py-3 px-4 rounded-full bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-zinc-500 dark:text-[#B3B3B3] font-bold text-xs flex items-center justify-center gap-2"
                  role="status"
                  aria-live="polite"
                >
                  <Download className="w-4 h-4" />
                  <span>{checkingAndroidApk ? 'Checking Android app...' : 'Android app download is being prepared'}</span>
                </div>
              )}
            </div>

            {/* Sign In / Create Account Segmented Switch */}
            <div className="mt-4 grid grid-cols-2 p-1 rounded-full bg-zinc-100 dark:bg-[#121212] border border-zinc-200/70 dark:border-[#282828]">
              <button
                type="button"
                onClick={() => {
                  setForgotPasswordMode(false);
                  setAuthTab('signin');
                }}
                className={`py-2.5 rounded-full text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                  authTab === 'signin'
                    ? 'bg-white dark:bg-[#242424] text-[#15803D] dark:text-[#1DB954] shadow-sm'
                    : 'text-zinc-600 dark:text-[#B3B3B3]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setForgotPasswordMode(false);
                  setSignupRole('listener');
                  setAuthTab('signup');
                }}
                className={`py-2.5 rounded-full text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                  authTab === 'signup'
                    ? 'bg-white dark:bg-[#242424] text-[#15803D] dark:text-[#1DB954] shadow-sm'
                    : 'text-zinc-600 dark:text-[#B3B3B3]'
                }`}
              >
                Create Account
              </button>
            </div>

            {forgotPasswordMode ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const targetEmail = (resetEmail || email).trim();
                  setSendingResetLink(true);
                  try {
                    const ok = await requestPasswordReset(targetEmail);
                    if (ok) {
                      setForgotPasswordMode(false);
                    }
                  } finally {
                    setSendingResetLink(false);
                  }
                }}
                className="mt-5 space-y-4 p-4 rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/35"
              >
                <div className="flex items-start gap-2.5">
                  <KeyRound className="w-5 h-5 text-[#15803D] dark:text-[#1DB954] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                      Forgotten Your Kamweflex Password?
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5 leading-relaxed">
                      Enter your registered email address below and Kamweflex will send an instant password reset link to your inbox.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-800 dark:text-zinc-200 mb-1.5">
                    Account Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={resetEmail || email}
                      onChange={(e) => {
                        setResetEmail(e.target.value);
                        setEmail(e.target.value);
                      }}
                      placeholder="you@kamweflex.com"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-[#1DB954]"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => setForgotPasswordMode(false)}
                    className="sm:w-1/3 py-3 rounded-full border border-zinc-300 dark:border-[#282828] text-xs font-bold text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    ← Back
                  </button>
                  <button
                    type="submit"
                    disabled={sendingResetLink}
                    className="flex-1 py-3 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
                  >
                    {sendingResetLink ? 'Sending Reset Link...' : 'Send Password Reset Link'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
                {authTab === 'signup' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-zinc-800 dark:text-zinc-200 mb-1">
                        Stage Name / Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. FARAUWA DAVID"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-bold text-zinc-800 dark:text-zinc-200 mb-1">
                          Account Type
                        </label>
                        <select
                          value={signupRole}
                          onChange={() => setSignupRole('listener')}
                          className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-900 dark:text-white"
                        >
                          <option value="listener">Music Listener</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-800 dark:text-zinc-200 mb-1">
                          Country
                        </label>
                        <select
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-900 dark:text-white"
                        >
                          {COUNTRIES_LIST.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      New accounts start as <strong>Music Listeners</strong>. Once inside your Profile, you can send a 1-tap request to become a verified <strong>Artist / Creator</strong>.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-zinc-800 dark:text-zinc-200 mb-1.5">
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@kamweflex.com"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-[#1DB954]"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-zinc-800 dark:text-zinc-200">
                      Password <span className="text-rose-500">*</span>
                    </label>
                    {authTab === 'signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(email);
                          setForgotPasswordMode(true);
                        }}
                        className="text-xs font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
                      >
                        Forgotten Password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password (min 6 chars)"
                      className="w-full pl-10 pr-16 py-3 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-[#1DB954]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>See</span>
                    </button>
                  </div>

                  <label className="mt-2.5 inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showPassword}
                      onChange={(e) => setShowPassword(e.target.checked)}
                      className="w-4 h-4 rounded border-zinc-300 accent-[#1DB954]"
                    />
                    <span>👁 Show Password as I type</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submittingAuth}
                  className="w-full py-3.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>
                    {submittingAuth
                      ? 'Signing In...'
                      : authTab === 'signin'
                      ? 'Sign In to Account'
                      : 'Create Kamweflex Account'}
                  </span>
                </button>
              </form>
            )}

            {/* Divider */}
            <div className="my-5 flex items-center gap-3">
              <div className="h-px bg-zinc-200 dark:bg-[#282828] flex-1" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-[#B3B3B3]">
                OR QUICK ACCESS
              </span>
              <div className="h-px bg-zinc-200 dark:bg-[#282828] flex-1" />
            </div>

            {/* Kamweflex One-Tap Sign-In Button */}
            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full py-3.5 px-4 rounded-full bg-zinc-100/90 dark:bg-[#242424] hover:bg-zinc-200/80 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#282828] text-zinc-900 dark:text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <Zap className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] shrink-0" />
              <span>Continue with Kamweflex One-Tap (Listener Account)</span>
            </button>

            {/* Free Guest Downloads Info Box */}
            <div className="mt-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200/80 dark:border-zinc-800 p-3.5 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <div className="font-bold text-emerald-600 dark:text-emerald-400">
                  Free Guest Downloads:
                </div>
                <p className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                  You can listen and download Naija &amp; African MP3s freely anytime without an account!
                </p>
              </div>
            </div>

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="text-xs font-bold text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                Continue Browsing as Guest
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2A. Fallback Account Profile Sheet while profile sync finishes (ensures button NEVER feels dead) */}
      {showProfileModal && firebaseUser && !currentProfile && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 shadow-2xl my-auto space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200/80 dark:border-[#282828]">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-[#1DB954] bg-[#121212] shrink-0">
                  {firebaseUser.photoURL ? (
                    <ResilientImage
                      src={firebaseUser.photoURL}
                      kind="avatar"
                      alt={firebaseUser.displayName || 'Profile'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#1DB954] text-[#050505] font-extrabold text-sm">
                      {(firebaseUser.displayName || firebaseUser.email || 'K').charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                    {firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Kamweflex Member'}
                  </div>
                  <div className="text-[11px] font-mono-num text-zinc-500 dark:text-[#B3B3B3] truncate">
                    {firebaseUser.email || 'Signed In'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                aria-label="Close Profile"
                className="p-1.5 rounded-xl bg-zinc-100 dark:bg-[#242424] text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/35 p-3.5 text-xs text-zinc-800 dark:text-zinc-200 space-y-1.5">
              <div className="font-extrabold text-[#15803D] dark:text-[#1DB954] flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>Syncing your Kamweflex account profile</span>
              </div>
              <p className="text-[11px] text-zinc-600 dark:text-[#B3B3B3]">
                {dataSyncError ||
                  'Connecting to Kamweflex to load your wallet coins, earnings, and releases. Your account data is completely safe.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void retryFirestoreSync()}
                className="flex-1 py-2.5 px-4 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync Profile Now</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileModal(false);
                    openAdminDashboard(AdminSectionTab.ANALYTICS);
                  }}
                  className="py-2.5 px-3.5 rounded-full bg-zinc-900 dark:bg-[#242424] border border-[#282828] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5 text-[#FFD000]" />
                  <span>Admin Panel</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowProfileModal(false);
                  void logoutAccount();
                }}
                className="py-2.5 px-3.5 rounded-full border border-rose-500/40 text-rose-600 dark:text-rose-400 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. WELL-ORGANIZED USER / ARTIST / ADMIN PROFILE & ACCOUNT MODAL */}
      {showProfileModal && firebaseUser && currentProfile && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div
            ref={profileModalScrollRef}
            className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-4 sm:p-6 shadow-2xl my-auto space-y-4"
          >
            {/* 1. Compact Top Utility Header */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200/80 dark:border-[#282828]">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-full overflow-hidden border border-[#1DB954] bg-black shrink-0">
                  <ResilientImage
                    src={BRAND_LOGO_URL}
                    kind="logo"
                    alt="kamweflex.com"
                    loading="eager"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-extrabold tracking-tight leading-none truncate">
                    <span className="text-zinc-900 dark:text-white">kamwe</span>
                    <span className="text-[#15803D] dark:text-[#1DB954]">flex.com</span>
                  </div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 dark:text-[#B3B3B3]">
                    Account &amp; Profile
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAiAgentModal(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/40 text-zinc-900 dark:text-[#1DB954] text-[11px] font-extrabold transition-colors cursor-pointer"
                >
                  <Bot className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
                  <span>AI Guide</span>
                </button>

                {(() => {
                  const unreadCount = messages.filter(
                    (m) =>
                      m.artistId === currentProfile.uid &&
                      m.senderId !== currentProfile.uid &&
                      !m.read
                  ).length;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        if (currentProfile.role === 'artist' || isAdmin) {
                          openArtistDashboard(currentProfile.uid, ArtistSectionTab.MESSAGES_NOTICES);
                        } else {
                          setShowListenerDmModal(true);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-800 dark:text-cyan-300 text-[11px] font-extrabold transition-colors cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      <span>Messages</span>
                      {unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-mono-num font-black">
                          {unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={() => openHelpDoc('user-dashboard-guide')}
                  title="User Profile & Account Guide"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#FFD000]/15 hover:bg-[#FFD000]/25 border border-[#FFD000]/40 text-[#D97706] dark:text-[#FFD000] text-[11px] font-extrabold transition-colors cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Guide</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  aria-label="Close Profile"
                  className="p-1.5 rounded-xl bg-zinc-100 dark:bg-[#242424] text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Unread Official Kamweflex Notifications */}
            {messages
              .filter((m) => m.artistId === currentProfile.uid && m.senderRole === 'admin' && !m.read)
              .slice(-2)
              .map((notice) => (
                <div
                  key={notice.id}
                  className="rounded-2xl bg-[#1DB954]/12 border border-[#1DB954]/40 p-3 flex items-start justify-between gap-2.5"
                >
                  <div className="text-xs text-emerald-800 dark:text-emerald-200 font-semibold leading-snug">
                    <span className="font-extrabold block text-[10px] uppercase tracking-wider text-[#15803D] dark:text-[#1DB954] mb-0.5">
                      Official Kamweflex Notice
                    </span>
                    {notice.body}
                  </div>
                  <button
                    type="button"
                    onClick={() => void markMessageRead(notice.id)}
                    className="px-2.5 py-1 rounded-full bg-zinc-900 text-white text-[10px] font-extrabold shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              ))}

            {/* Super Admin Unverified Email Warning */}
            {isUnverifiedSuperSession && !isAdmin && (
              <div className="rounded-2xl bg-[#FFD000]/12 border border-[#FFD000]/45 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-[#D97706] dark:text-[#FFD000] shrink-0 mt-0.5" />
                  <div className="text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed">
                    <div className="font-extrabold text-amber-800 dark:text-[#FFD000]">
                      Verify Email to Unlock Super Admin Permissions
                    </div>
                    <p className="mt-0.5">
                      You signed in with <strong>{firebaseUser.email}</strong> via password without email verification yet. Verify via inbox or use One-Tap Sign-In for instant Super Admin access.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void requestEmailVerification()}
                    className="px-3 py-1.5 rounded-full bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505] text-[11px] font-extrabold cursor-pointer"
                  >
                    Send Verification Email
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="px-3 py-1.5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-[#050505] text-[11px] font-extrabold cursor-pointer"
                  >
                    Switch to Verified One-Tap
                  </button>
                </div>
              </div>
            )}

            {/* 2. Identity & Account Summary Card */}
            <div className="rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/90 dark:border-[#282828] p-4 space-y-3.5">
              <div className="flex items-center gap-3.5">
                <div className="relative shrink-0">
                  <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-[#1DB954] bg-[#121212] shadow-sm">
                    {currentProfile.avatarUrl ? (
                      <ResilientImage
                        src={currentProfile.avatarUrl}
                        kind="avatar"
                        alt={currentProfile.displayName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#1DB954] text-[#050505] font-extrabold text-xl">
                        {currentProfile.displayName.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#1DB954] border-2 border-white dark:border-[#242424]" />
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white truncate">
                      {currentProfile.stageName || currentProfile.displayName}
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#15803D] dark:text-[#1DB954] text-[10px] font-extrabold uppercase">
                      <Shield className="w-3 h-3" />
                      <span>
                        {isSuperAdmin
                          ? 'SUPER ADMIN'
                          : isAdmin
                          ? 'ASSIGNED ADMIN'
                          : currentProfile.artistVerified || currentProfile.role === 'artist'
                          ? 'ARTIST'
                          : 'LISTENER'}
                      </span>
                    </span>
                  </div>

                  <p className="text-xs font-mono-num text-zinc-500 dark:text-[#B3B3B3] truncate">
                    {firebaseUser.email || 'verified@kamweflex.com'}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold text-zinc-600 dark:text-[#B3B3B3]">
                    <span>{currentProfile.country || 'Nigeria'}</span>
                    <span>•</span>
                    <span>{currentProfile.genre || 'Afrobeats'}</span>
                    <span>•</span>
                    <span className="text-[#15803D] dark:text-[#1DB954] font-bold">
                      {favoriteIds.size} Favorites
                    </span>
                  </div>
                </div>
              </div>

              {/* Integrated KFX Wallet Summary Bar */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-zinc-200/80 dark:border-[#282828]">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 dark:text-[#B3B3B3]">
                    KFX Coin Wallet Balance
                  </div>
                  <div className="font-mono-num text-sm sm:text-base font-extrabold text-zinc-900 dark:text-white">
                    🪙 {(currentProfile.kmCoins ?? 0).toLocaleString()}{' '}
                    <span className="text-xs font-bold text-[#D97706] dark:text-[#FFD000]">
                      ({formatNairaFromCoins(currentProfile.kmCoins ?? 0, coinEconomy.nairaPerCoin)})
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowProfileModal(false);
                    setShowWalletModal(true);
                  }}
                  className="px-3.5 py-2 rounded-full bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505] font-extrabold text-xs inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer shrink-0"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Open Wallet</span>
                </button>
              </div>
            </div>

            {/* 2B. Organized Display Theme & Notifications Center Inside Profile */}
            <div className="rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/90 dark:border-[#282828] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                  Preferences &amp; Alerts
                </span>
                {unreadUserNotificationsCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono-num font-black">
                    {unreadUserNotificationsCount} Unread
                  </span>
                )}
              </div>

              {/* Organized 2-Column Quick Control Row: Theme Toggle + Notifications Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Display Theme Card */}
                <button
                  type="button"
                  onClick={toggleQuickColorMode}
                  className="p-3 rounded-xl bg-white dark:bg-[#121212] hover:bg-zinc-100 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#282828] flex items-center justify-between gap-2.5 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/30 flex items-center justify-center shrink-0">
                      {effectiveColorMode === 'dark' ? (
                        <Sun className="w-4 h-4 text-[#FFD000]" />
                      ) : (
                        <Moon className="w-4 h-4 text-[#15803D]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-zinc-900 dark:text-white truncate">
                        Display Theme
                      </div>
                      <div className="text-[10px] font-semibold text-zinc-500 dark:text-[#B3B3B3]">
                        {effectiveColorMode === 'dark' ? 'Dark Mode Active' : 'Light Mode Active'}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#1DB954] text-[#050505] text-[10px] font-extrabold shrink-0">
                    {effectiveColorMode === 'dark' ? 'Light' : 'Dark'}
                  </span>
                </button>

                {/* Notifications Card */}
                <button
                  type="button"
                  onClick={() => setShowProfileNotifFeed((prev) => !prev)}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 transition-colors cursor-pointer text-left ${
                    showProfileNotifFeed
                      ? 'bg-[#1DB954]/15 border-[#1DB954]/50'
                      : 'bg-white dark:bg-[#121212] hover:bg-zinc-100 dark:hover:bg-[#2E2E2E] border-zinc-200 dark:border-[#282828]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative w-8 h-8 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/30 flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                      {unreadUserNotificationsCount > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono-num font-black flex items-center justify-center">
                          {unreadUserNotificationsCount > 99 ? '99+' : unreadUserNotificationsCount}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-zinc-900 dark:text-white truncate">
                        Notifications
                      </div>
                      <div className="text-[10px] font-semibold text-zinc-500 dark:text-[#B3B3B3] truncate">
                        {userNotifications.length > 0
                          ? `${userNotifications.length} recent alert${userNotifications.length === 1 ? '' : 's'}`
                          : 'Releases & alerts'}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-[#242424] text-zinc-800 dark:text-zinc-200 text-[10px] font-extrabold shrink-0">
                    {showProfileNotifFeed ? 'Hide' : 'Open'}
                  </span>
                </button>
              </div>

              {/* Expanded Organized Notifications & Push Preferences Drawer Inside Profile */}
              {showProfileNotifFeed && (
                <div className="rounded-xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] overflow-hidden">
                  <div className="px-3 py-2 border-b border-zinc-200 dark:border-[#282828] flex flex-wrap items-center justify-between gap-2 bg-zinc-50/80 dark:bg-[#242424]">
                    <span className="text-[11px] font-extrabold text-zinc-900 dark:text-white flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
                      <span>Notifications (Tap any item to read full message)</span>
                    </span>
                    <div className="flex items-center gap-2">
                      {unreadUserNotificationsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void markAllUserNotificationsRead()}
                          className="text-[10px] font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowProfileNotifPrefs((p) => !p)}
                        title="Alert Preferences"
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer ${
                          showProfileNotifPrefs
                            ? 'bg-[#1DB954] text-[#050505] border-[#1DB954]'
                            : 'border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        <Sliders className="w-3 h-3" />
                        <span>Settings</span>
                      </button>
                    </div>
                  </div>

                  {/* Select All & Delete Selected Controls */}
                  {userNotifications.length > 0 && (
                    <div className="px-3 py-2 border-b border-zinc-200 dark:border-[#282828] bg-zinc-50/40 dark:bg-[#181818] flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-[11px] font-extrabold text-zinc-700 dark:text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={
                            userNotifications.length > 0 &&
                            userNotifications
                              .slice(0, 40)
                              .every((n) => selectedUserNotifIds.includes(n.id))
                          }
                          onChange={() => {
                            const visibleIds = userNotifications.slice(0, 40).map((n) => n.id);
                            const allSelected = visibleIds.every((id) =>
                              selectedUserNotifIds.includes(id)
                            );
                            setSelectedUserNotifIds(allSelected ? [] : visibleIds);
                          }}
                          className="w-3.5 h-3.5 accent-[#1DB954] cursor-pointer"
                        />
                        <span>Select All ({Math.min(40, userNotifications.length)})</span>
                      </label>

                      {selectedUserNotifIds.length > 0 && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteUserNotifications(selectedUserNotifIds);
                            setSelectedUserNotifIds([]);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete Selected ({selectedUserNotifIds.length})</span>
                        </button>
                      )}
                    </div>
                  )}

                  {pushPermissionState !== 'granted' && pushPermissionState !== 'unsupported' && (
                    <div className="p-2.5 bg-[#1DB954]/10 border-b border-[#1DB954]/25 flex items-center justify-between gap-2">
                      <div className="text-[11px] text-zinc-800 dark:text-zinc-200 leading-snug">
                        <strong>Enable Phone Alerts</strong> for new releases, calls &amp; messages.
                      </div>
                      <button
                        type="button"
                        onClick={() => void enablePushNotifications()}
                        className="px-2.5 py-1 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-[10px] font-extrabold shrink-0 cursor-pointer"
                      >
                        Enable
                      </button>
                    </div>
                  )}

                  {showProfileNotifPrefs && (
                    <div className="p-3 border-b border-zinc-200 dark:border-[#282828] bg-zinc-50/60 dark:bg-[#242424] space-y-2">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                        Alert Categories
                      </div>
                      {(
                        [
                          { key: 'enabled', label: 'Master Notifications Switch' },
                          { key: 'newReleases', label: 'New Music & Video Releases' },
                          { key: 'messages', label: 'Direct Messages & Private Calls' },
                          { key: 'announcements', label: 'Official Announcements' },
                          { key: 'accountUpdates', label: 'Wallet & Account Updates' },
                        ] as const
                      ).map((pref) => (
                        <label
                          key={pref.key}
                          className="flex items-center justify-between gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200 cursor-pointer"
                        >
                          <span>{pref.label}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(notificationPrefs[pref.key])}
                            onChange={(e) =>
                              void updateNotificationPreferences({
                                [pref.key]: e.target.checked,
                              })
                            }
                            className="w-4 h-4 accent-[#1DB954] cursor-pointer"
                          />
                        </label>
                      ))}
                    </div>
                  )}

                  <div className="max-h-80 overflow-y-auto divide-y divide-zinc-100 dark:divide-[#282828]">
                    {userNotifications.length === 0 ? (
                      <div className="p-4 text-center text-xs text-zinc-500">
                        No notifications yet. New releases, messages, and account updates appear here automatically.
                      </div>
                    ) : (
                      userNotifications.map((item) => {
                        const isChecked = selectedUserNotifIds.includes(item.id);
                        return (
                          <div
                            key={item.id}
                            className={`w-full p-3 flex items-start gap-2.5 hover:bg-zinc-50 dark:hover:bg-[#242424] transition-colors ${
                              isChecked
                                ? 'bg-[#1DB954]/15'
                                : !item.read
                                ? 'bg-[#1DB954]/5'
                                : ''
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() =>
                                setSelectedUserNotifIds((prev) =>
                                  prev.includes(item.id)
                                    ? prev.filter((id) => id !== item.id)
                                    : [...prev, item.id]
                                )
                              }
                              aria-label={`Select notification ${item.title}`}
                              className="w-3.5 h-3.5 accent-[#1DB954] shrink-0 mt-2 cursor-pointer"
                            />

                            <button
                              type="button"
                              onClick={() => {
                                void markUserNotificationRead(item.id);
                                setViewingUserNotification(item);
                              }}
                              className="flex-1 min-w-0 text-left flex items-start gap-2.5 cursor-pointer"
                            >
                              <ResilientImage
                                src={item.imageUrl}
                                kind="logo"
                                alt=""
                                className="w-8 h-8 rounded-lg object-cover shrink-0 bg-[#121212] border border-zinc-200 dark:border-[#282828]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-xs font-extrabold text-zinc-900 dark:text-white break-words">
                                    {item.title}
                                  </span>
                                  {!item.read && (
                                    <span className="w-2 h-2 rounded-full bg-[#1DB954] shrink-0 mt-1" />
                                  )}
                                </div>
                                <p className="text-[11px] text-zinc-600 dark:text-zinc-300 whitespace-pre-wrap break-words leading-relaxed mt-1">
                                  {item.body}
                                </p>
                                <div className="flex items-center justify-between gap-2 mt-1">
                                  {item.createdAtLabel && (
                                    <span className="text-[10px] text-zinc-400">
                                      {item.createdAtLabel}
                                    </span>
                                  )}
                                  <span className="text-[10px] font-bold text-[#15803D] dark:text-[#1DB954]">
                                    Open details →
                                  </span>
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => void deleteUserNotifications([item.id])}
                              title="Delete notification"
                              className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                    {hasMoreUserNotifications && (
                      <div className="p-2.5 text-center bg-zinc-50/50 dark:bg-[#242424]">
                        <button
                          type="button"
                          disabled={loadingMoreUserNotifications}
                          onClick={() => void loadMoreUserNotifications()}
                          className="px-3.5 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-[11px] font-extrabold cursor-pointer disabled:opacity-60"
                        >
                          {loadingMoreUserNotifications
                            ? 'Loading notifications...'
                            : 'Load Older Notifications'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 3. Assigned Admin Control Dashboard Card (Visible to Super Admin & Every Assigned Moderator / Auditor) */}
            {isAdmin && (
              <div className="rounded-2xl bg-gradient-to-br from-orange-500/15 via-amber-500/10 to-rose-500/10 border border-orange-500/45 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400 flex items-center gap-1.5">
                    <Shield className="w-4 h-4" />
                    <span>
                      {isSuperAdmin ? 'Super Admin Control Center' : 'Assigned Admin Dashboard'}
                    </span>
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-orange-600 text-white text-[10px] font-black uppercase">
                    {isSuperAdmin ? 'All 14 Features' : `${adminScopes.length} Assigned Features`}
                  </span>
                </div>

                {!isSuperAdmin && adminScopes.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Jump directly to an assigned admin feature:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {adminScopes.map((scope) => (
                        <button
                          key={scope}
                          type="button"
                          onClick={() => openAdminDashboard(scope)}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 hover:bg-orange-600 hover:text-white border border-orange-500/40 text-orange-700 dark:text-orange-300 text-[11px] font-extrabold transition-colors cursor-pointer"
                        >
                          {ADMIN_SCOPE_LABELS[scope] || scope}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => openAdminDashboard(adminScopes[0])}
                  className="w-full py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <Shield className="w-4 h-4" />
                  <span>
                    {isSuperAdmin ? 'Open Admin Control Dashboard' : 'Open Assigned Admin Dashboard'}
                  </span>
                </button>
              </div>
            )}

            {/* 4A. Listener Upgrade Section (When Listener without Creator Privilege) */}
            {!isAdmin && currentProfile.role === 'listener' && (
              <div className="rounded-2xl bg-[#FFD000]/10 border border-[#FFD000]/35 p-4 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-[#D97706] dark:text-[#FFD000] shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed">
                    <div className="font-extrabold text-zinc-900 dark:text-[#FFD000]">
                      Upgrade to Verified Artist / Creator
                    </div>
                    <p className="text-zinc-600 dark:text-zinc-300 mt-0.5">
                      Request Artist activation to publish 320kbps MP3 songs &amp; HD music videos and access the full Artist Dashboard.
                    </p>
                  </div>
                </div>

                {currentProfile.artistActivationStatus === 'pending' ? (
                  <div className="w-full py-2.5 px-3 rounded-xl bg-[#FFD000]/20 border border-[#FFD000]/40 text-center text-xs font-extrabold text-amber-700 dark:text-[#FFD000]">
                    ⏳ Artist / Creator Approval Request Pending Review
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={submittingArtistUpgrade}
                    onClick={async () => {
                      setSubmittingArtistUpgrade(true);
                      try {
                        await submitArtistActivationRequest({
                          stageName: currentProfile.stageName || currentProfile.displayName,
                          legalName: privateInfo?.legalName || currentProfile.displayName,
                          email: firebaseUser.email || 'listener@kamweflex.com',
                          phone: privateInfo?.phone || '',
                          country: currentProfile.country || 'Nigeria',
                          genre: currentProfile.genre || 'Afrobeats',
                          note: 'Listener account requesting approval to become an Artist / Creator on Kamweflex.',
                        });
                      } finally {
                        setSubmittingArtistUpgrade(false);
                      }
                    }}
                    className="w-full py-2.5 px-3 rounded-full bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505] font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {submittingArtistUpgrade
                        ? 'Sending Request...'
                        : 'Request Artist / Creator Approval'}
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* 4B. Organized Creator & Workspace Quick Grid */}
            <div className="rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/90 dark:border-[#282828] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                  Workspace &amp; Creator Tools
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#1DB954]/15 text-[#15803D] dark:text-[#1DB954] text-[10px] font-extrabold uppercase">
                  {currentProfile.artistVerified || isAdmin ? 'Verified Access' : 'Active Account'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => openArtistDashboard(currentProfile.uid, ArtistSectionTab.ANALYTICS)}
                  className="p-3 rounded-xl bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs flex flex-col items-start gap-1 shadow-sm transition-all cursor-pointer text-left"
                >
                  <BarChart2 className="w-4 h-4" />
                  <span>Artist Dashboard</span>
                  <span className="text-[10px] font-semibold opacity-80">
                    Releases, analytics &amp; earnings
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowProfileModal(false);
                    setShowUploadModal(true);
                  }}
                  className="p-3 rounded-xl bg-[#FFD000]/15 hover:bg-[#FFD000]/25 border border-[#FFD000]/40 text-zinc-900 dark:text-[#FFD000] font-extrabold text-xs flex flex-col items-start gap-1 transition-colors cursor-pointer text-left"
                >
                  <Upload className="w-4 h-4 text-[#D97706] dark:text-[#FFD000]" />
                  <span>Upload Release</span>
                  <span className="text-[10px] font-semibold text-zinc-500 dark:text-[#B3B3B3]">
                    320kbps MP3 or HD MP4
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowProfileModal(false);
                    setPublicArtistModalProfile(currentProfile);
                  }}
                  className="p-3 rounded-xl bg-white dark:bg-[#121212] hover:bg-zinc-100 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#282828] text-zinc-900 dark:text-white font-extrabold text-xs flex flex-col items-start gap-1 transition-colors cursor-pointer text-left"
                >
                  <Music className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                  <span className="inline-flex items-center gap-1">
                    <span>Public Profile</span>
                    <ExternalLink className="w-3 h-3 text-zinc-400" />
                  </span>
                  <span className="text-[10px] font-semibold text-zinc-500 dark:text-[#B3B3B3]">
                    View public artist page
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openArtistDashboard(currentProfile.uid, ArtistSectionTab.EDIT_PROFILE)
                  }
                  className="p-3 rounded-xl bg-white dark:bg-[#121212] hover:bg-zinc-100 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#282828] text-zinc-900 dark:text-white font-extrabold text-xs flex flex-col items-start gap-1 transition-colors cursor-pointer text-left"
                >
                  <Sliders className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                  <span>Edit Bio &amp; Bank</span>
                  <span className="text-[10px] font-semibold text-zinc-500 dark:text-[#B3B3B3]">
                    Avatar, stage name &amp; payout
                  </span>
                </button>
              </div>

              {/* Compact Account Capabilities Row */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  { label: 'Uploads', enabled: masterControls.allowArtistMusicUpload },
                  { label: 'Paystack Top-Up', enabled: masterControls.allowArtistPaystackDeposit },
                  { label: 'Bank Payouts', enabled: masterControls.allowArtistBankWithdrawals },
                  { label: 'Support Chat', enabled: masterControls.allowArtistDirectMessaging },
                ].map((cap) => (
                  <span
                    key={cap.label}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#121212] border text-[10px] font-bold ${
                      cap.enabled
                        ? 'border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-300'
                        : 'border-rose-200 text-rose-500 line-through'
                    }`}
                  >
                    <Check className="w-3 h-3 text-[#1DB954]" />
                    <span>{cap.label}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* 5. Password & Account Security + Session Controls */}
            <div className="rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200/90 dark:border-[#282828] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-zinc-900 dark:text-white">
                  <KeyRound className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                  <span>Password &amp; Account Security</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowProfilePasswordBox((v) => !v)}
                  className="px-3 py-1 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 text-[#15803D] dark:text-[#1DB954] text-[11px] font-extrabold cursor-pointer"
                >
                  {showProfilePasswordBox ? 'Hide' : 'Change Password'}
                </button>
              </div>

              {showProfilePasswordBox && (
                <div className="space-y-2.5 pt-2 border-t border-zinc-200 dark:border-[#282828]">
                  <input
                    type="password"
                    minLength={6}
                    value={newProfilePassword}
                    onChange={(e) => setNewProfilePassword(e.target.value)}
                    placeholder="New password (min 6 characters)"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs"
                  />
                  <input
                    type="password"
                    minLength={6}
                    value={confirmProfilePassword}
                    onChange={(e) => setConfirmProfilePassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={updatingPassword}
                      onClick={async () => {
                        if (newProfilePassword.length < 6) {
                          pushToast('New password must be at least 6 characters.', 'warning');
                          return;
                        }
                        if (newProfilePassword !== confirmProfilePassword) {
                          pushToast('New password and confirmation do not match.', 'warning');
                          return;
                        }
                        setUpdatingPassword(true);
                        try {
                          const ok = await changeAccountPassword(newProfilePassword);
                          if (ok) {
                            setNewProfilePassword('');
                            setConfirmProfilePassword('');
                            setShowProfilePasswordBox(false);
                          }
                        } finally {
                          setUpdatingPassword(false);
                        }
                      }}
                      className="py-2.5 px-3 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs cursor-pointer disabled:opacity-60"
                    >
                      {updatingPassword ? 'Updating...' : 'Save New Password'}
                    </button>
                    {firebaseUser.email && (
                      <button
                        type="button"
                        onClick={() => void requestPasswordReset(firebaseUser.email || '')}
                        className="py-2.5 px-3 rounded-full bg-zinc-200/80 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] hover:bg-zinc-300 dark:hover:bg-[#2E2E2E] text-zinc-900 dark:text-white font-bold text-xs cursor-pointer"
                      >
                        Email Reset Link
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="flex-1 py-3 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-transparent dark:border-[#282828] text-zinc-800 dark:text-zinc-200 font-extrabold text-xs cursor-pointer"
              >
                Return to Kamweflex
              </button>
              <button
                type="button"
                onClick={logoutAccount}
                className="flex-1 py-3 rounded-full bg-[#E11D48] hover:bg-[#BE123C] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. QUICK UPLOAD MUSIC MODAL (Shared Canonical Upload Flow) */}
      {showUploadModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3.5 overflow-y-auto">
          <div className="relative w-full max-w-xl rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 shadow-2xl my-auto">
            <button
              type="button"
              disabled={quickUploadBusy}
              onClick={() => {
                if (!quickUploadBusy) setShowUploadModal(false);
              }}
              aria-label="Close Upload Modal"
              className="absolute top-5 right-5 text-zinc-400 hover:text-zinc-800 dark:hover:text-white cursor-pointer disabled:opacity-40"
            >
              <X className="w-5 h-5" />
            </button>

            <SharedUploadPanel
              variant="modal"
              onBusyChange={setQuickUploadBusy}
              onClose={() => setShowUploadModal(false)}
              onRequestArtistUpgrade={() => {
                setShowUploadModal(false);
                setShowProfileModal(true);
              }}
            />
          </div>
        </div>
      )}

      {/* 2B. DEDICATED MESSAGES WITH KAMWEFLEX ADMIN MODAL (For Listener Accounts clicking Top-Right Button) */}
      {showListenerDmModal && firebaseUser && currentProfile && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3.5 overflow-y-auto">
          <div className="relative w-full max-w-md rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 shadow-2xl my-auto space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#15803D] dark:text-[#1DB954]">
                <MessageSquare className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                <span>Messages with Kamweflex Admin</span>
              </div>
              <div className="flex items-center gap-2">
                {messages.some(
                  (m) => m.artistId === currentProfile.uid && m.senderRole === 'admin' && !m.read
                ) && (
                  <button
                    type="button"
                    onClick={() => {
                      messages
                        .filter(
                          (m) =>
                            m.artistId === currentProfile.uid &&
                            m.senderRole === 'admin' &&
                            !m.read
                        )
                        .forEach((m) => void markMessageRead(m.id));
                    }}
                    className="px-2.5 py-1 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-[10px] font-extrabold cursor-pointer"
                  >
                    Mark All Read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowListenerDmModal(false)}
                  className="p-1.5 rounded-xl bg-zinc-100 dark:bg-[#242424] text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] p-3.5">
              {messages.filter((m) => m.artistId === currentProfile.uid).length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-6">
                  No direct messages yet. Write below to message Kamweflex Admin directly.
                </p>
              ) : (
                messages
                  .filter((m) => m.artistId === currentProfile.uid)
                  .slice()
                  .reverse()
                  .map((m) => {
                    const fromAdmin = m.senderRole === 'admin';
                    return (
                      <div
                        key={m.id}
                        onClick={() => {
                          if (fromAdmin && !m.read) void markMessageRead(m.id);
                        }}
                        className={`flex flex-col ${fromAdmin ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl text-xs ${
                            fromAdmin
                              ? 'bg-[#FFD000]/15 border border-[#FFD000]/35 text-zinc-900 dark:text-zinc-100'
                              : 'bg-[#1DB954] text-[#050505] font-semibold'
                          }`}
                        >
                          <div className="text-[10px] font-extrabold opacity-75 mb-0.5 flex items-center gap-1.5">
                            <span>{fromAdmin ? 'Kamweflex Admin' : 'You'}</span>
                            {fromAdmin && !m.read && (
                              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black">
                                NEW
                              </span>
                            )}
                          </div>
                          <div className="whitespace-pre-wrap break-words">{m.body}</div>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!dmReplyBody.trim()) return;
                setSendingDmReply(true);
                try {
                  await sendDirectMessage(dmReplyBody.trim());
                  setDmReplyBody('');
                  messages
                    .filter(
                      (m) =>
                        m.artistId === currentProfile.uid &&
                        m.senderRole === 'admin' &&
                        !m.read
                    )
                    .forEach((m) => void markMessageRead(m.id));
                } finally {
                  setSendingDmReply(false);
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={dmReplyBody}
                onChange={(e) => setDmReplyBody(e.target.value)}
                placeholder="Write a message or reply to Admin..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-[#1DB954]"
              />
              <button
                type="submit"
                disabled={sendingDmReply || !dmReplyBody.trim()}
                className="px-4 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingDmReply ? '...' : 'Send'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 4. FULL MUSIC / VIDEO RELEASE DETAILS, LYRICS & SHARE MODAL */}
      {selectedLyricsTrack && (() => {
        const isVid = selectedLyricsTrack.mediaType === 'video';
        const matchedCreator = users.find(
          (u) =>
            u.uid === selectedLyricsTrack.uploaderId ||
            (u.stageName || u.displayName).toLowerCase() ===
              selectedLyricsTrack.artistName.toLowerCase()
        );
        const dlCharge = isVid
          ? coinEconomy.videoDownloadChargeCoins
          : coinEconomy.downloadChargeCoins;
        const streamInfo = selectedLyricsTrack.isPremium
          ? `💎 Permanent Premium Release · 🪙 ${
              isVid
                ? coinEconomy.premiumVideoStreamTotalCoins
                : coinEconomy.premiumStreamTotalCoins
            } / full stream`
          : isVid
          ? '🎬 Free HD Video Stream'
          : '🎵 Free 320kbps MP3 Stream & Download';

        return (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
            <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 shadow-2xl my-auto space-y-5">
              <button
                type="button"
                onClick={() => setSelectedLyricsTrack(null)}
                aria-label="Close Track Details"
                className="sticky sm:absolute top-0 sm:top-5 right-0 sm:right-5 ml-auto z-20 p-2 rounded-xl bg-zinc-100/95 dark:bg-[#242424]/95 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white shadow-sm flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Very Large Artist Album Art Showcase */}
              <div className="flex flex-col items-center text-center space-y-4">
                <button
                  type="button"
                  onClick={() => setExpandCoverLightbox(true)}
                  aria-label="Expand full-size artist album art"
                  className="group relative w-full max-w-[360px] sm:max-w-[440px] aspect-square rounded-3xl overflow-hidden border-2 border-[#1DB954]/60 shadow-[0_20px_50px_rgba(0,0,0,0.45)] bg-[#121212] cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1DB954]"
                >
                  <ResilientImage
                    src={selectedLyricsTrack.coverUrl}
                    fallbackSrc={selectedLyricsTrack.originalCoverUrl}
                    storagePath={selectedLyricsTrack.coverStoragePath}
                    kind={isVid ? 'video' : 'cover'}
                    alt={`${selectedLyricsTrack.title} — ${selectedLyricsTrack.artistName}`}
                    loading="eager"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                  />
                  <span className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/75 backdrop-blur-md border border-white/15 text-white text-[11px] font-bold inline-flex items-center gap-1.5 shadow-lg">
                    <Maximize2 className="w-3.5 h-3.5 text-[#1DB954]" />
                    <span>Full Artwork</span>
                  </span>
                </button>

                <div className="w-full space-y-1.5">
                  <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                    <span
                      className={
                        selectedLyricsTrack.isPremium
                          ? 'text-[#D97706] dark:text-[#FFD000]'
                          : 'text-[#15803D] dark:text-[#1DB954]'
                      }
                    >
                      {selectedLyricsTrack.isPremium ? 'Premium Release' : 'Free Release'}
                    </span>
                    <span aria-hidden="true" className="text-zinc-400">·</span>
                    <span className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300">
                      {isVid ? (
                        <Video className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
                      ) : (
                        <Music className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
                      )}
                      <span>{isVid ? 'HD Video' : '320kbps MP3'}</span>
                    </span>
                  </div>

                  <h3 className="font-display text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white leading-snug break-words">
                    {selectedLyricsTrack.title}
                  </h3>

                  <div className="text-sm sm:text-base font-semibold text-zinc-600 dark:text-zinc-300">
                    {matchedCreator ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLyricsTrack(null);
                          setPublicArtistModalProfile(matchedCreator);
                        }}
                        className="font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
                      >
                        {selectedLyricsTrack.artistName}
                      </button>
                    ) : (
                      <span className="font-extrabold text-zinc-900 dark:text-white">
                        {selectedLyricsTrack.artistName}
                      </span>
                    )}
                    {selectedLyricsTrack.featuring ? ` ft. ${selectedLyricsTrack.featuring}` : ''}
                  </div>

                  <div className="text-xs font-semibold text-zinc-500 dark:text-[#B3B3B3]">
                    {selectedLyricsTrack.genre} · {selectedLyricsTrack.year} · {selectedLyricsTrack.duration}
                  </div>
                </div>
              </div>

              {/* Full-Screen Artist Album Art Lightbox */}
              {expandCoverLightbox && (
                <div
                  onClick={() => setExpandCoverLightbox(false)}
                  className="fixed inset-0 z-[115] bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-4 cursor-zoom-out"
                >
                  <button
                    type="button"
                    onClick={() => setExpandCoverLightbox(false)}
                    aria-label="Close Full Artwork"
                    className="absolute top-4 right-4 p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <X className="w-6 h-6" />
                  </button>
                  <ResilientImage
                    src={selectedLyricsTrack.coverUrl}
                    fallbackSrc={selectedLyricsTrack.originalCoverUrl}
                    storagePath={selectedLyricsTrack.coverStoragePath}
                    kind={isVid ? 'video' : 'cover'}
                    alt={`${selectedLyricsTrack.title} Full Cover Art`}
                    loading="eager"
                    onClick={(e) => e.stopPropagation()}
                    className="max-w-[94vw] max-h-[82vh] aspect-square object-contain rounded-3xl border-2 border-[#1DB954]/60 shadow-2xl cursor-default"
                  />
                  <div className="mt-3 text-center">
                    <div className="font-display text-base sm:text-lg font-extrabold text-white">
                      {selectedLyricsTrack.title}
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-[#1DB954]">
                      {selectedLyricsTrack.artistName}
                    </div>
                  </div>
                </div>
              )}

              {/* Full Metadata & Live Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-2.5 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828]">
                  <div className="text-[10px] font-bold uppercase text-zinc-400 dark:text-[#B3B3B3] flex items-center gap-1">
                    <Headphones className="w-3 h-3 text-[#15803D] dark:text-[#1DB954]" />
                    <span>Streams</span>
                  </div>
                  <div className="mt-0.5 font-mono-num text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white">
                    {(selectedLyricsTrack.streams || 0).toLocaleString()}
                  </div>
                </div>

                <div className="p-2.5 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828]">
                  <div className="text-[10px] font-bold uppercase text-zinc-400 dark:text-[#B3B3B3] flex items-center gap-1">
                    <Download className="w-3 h-3 text-[#15803D] dark:text-[#1DB954]" />
                    <span>Downloads</span>
                  </div>
                  <div className="mt-0.5 font-mono-num text-xs sm:text-sm font-extrabold text-[#15803D] dark:text-[#1DB954]">
                    {(selectedLyricsTrack.downloads || 0).toLocaleString()}
                  </div>
                </div>

                <div className="col-span-2 p-2.5 rounded-2xl bg-[#FFD000]/10 border border-[#FFD000]/30">
                  <div className="text-[10px] font-bold uppercase text-[#D97706] dark:text-[#FFD000]">
                    Release Tier &amp; Style
                  </div>
                  <div className="mt-0.5 text-xs sm:text-sm font-extrabold text-[#D97706] dark:text-[#FFD000] truncate">
                    {selectedLyricsTrack.isPremium
                      ? `💎 Permanent Forever · ${selectedLyricsTrack.genre}`
                      : `🎵 Free Official Release · ${selectedLyricsTrack.genre}`}
                  </div>
                </div>
              </div>

              {/* Credits & Monetization Info */}
              <div className="rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] p-3.5 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-[#B3B3B3]">
                    <strong className="text-zinc-800 dark:text-zinc-200">Producer / Credits:</strong>{' '}
                    {selectedLyricsTrack.producer || 'Kamweflex Verified Studio'}
                  </span>
                  {selectedLyricsTrack.album && (
                    <span className="text-zinc-500 dark:text-[#B3B3B3]">
                      <strong className="text-zinc-800 dark:text-zinc-200">Album:</strong>{' '}
                      {selectedLyricsTrack.album}
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-semibold text-[#15803D] dark:text-[#1DB954]">
                  {streamInfo}
                </div>
              </div>

              {selectedLyricsTrack.description && (
                <div className="space-y-1">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400">
                    About This Release
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed">
                    {selectedLyricsTrack.description}
                  </p>
                </div>
              )}

              {(() => {
                const pubLyrics = songLyricsMap[selectedLyricsTrack.id];
                const hasPublishedKaraoke =
                  pubLyrics &&
                  pubLyrics.status === 'published' &&
                  Array.isArray(pubLyrics.syncedLyrics) &&
                  pubLyrics.syncedLyrics.length > 0;
                const isThisTrackPlaying = currentTrack?.id === selectedLyricsTrack.id;
                const modalCoverSrc =
                  selectedLyricsTrack.originalCoverUrl ||
                  selectedLyricsTrack.processedCoverUrl ||
                  selectedLyricsTrack.coverUrl ||
                  BRAND_LOGO_URL;

                if (hasPublishedKaraoke) {
                  return (
                    <>
                      {lyricsFullscreenStage && (
                        <KaraokeLyricsViewer
                          songTitle={selectedLyricsTrack.title}
                          artistName={selectedLyricsTrack.artistName}
                          coverUrl={modalCoverSrc}
                          lines={pubLyrics.syncedLyrics}
                          currentTimeSec={isThisTrackPlaying ? currentTime : 0}
                          wordSyncEnabled={pubLyrics.synchronizationMethod === 'word'}
                          mode="fullscreen"
                          onSeekSec={(sec) => {
                            if (!isThisTrackPlaying && !isVid) {
                              playTrack(selectedLyricsTrack);
                              window.setTimeout(() => seekTo(sec), 180);
                            } else {
                              seekTo(sec);
                            }
                          }}
                          onToggleFullscreen={() => setLyricsFullscreenStage(false)}
                          onClose={() => setLyricsFullscreenStage(false)}
                        />
                      )}
                      <div className="relative rounded-2xl overflow-hidden bg-[#121212]">
                        <ResilientImage
                          src={modalCoverSrc}
                          fallbackSrc={selectedLyricsTrack.processedCoverUrl || selectedLyricsTrack.coverUrl}
                          storagePath={selectedLyricsTrack.coverStoragePath}
                          kind={isVid ? 'video' : 'cover'}
                          alt=""
                          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-90"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/48 to-black/82" />
                        <div className="relative z-10">
                          <KaraokeLyricsViewer
                            songTitle={selectedLyricsTrack.title}
                            artistName={selectedLyricsTrack.artistName}
                            coverUrl={modalCoverSrc}
                            lines={pubLyrics.syncedLyrics}
                            currentTimeSec={isThisTrackPlaying ? currentTime : 0}
                            wordSyncEnabled={pubLyrics.synchronizationMethod === 'word'}
                            mode="normal"
                            lightMode={false}
                            onSeekSec={(sec) => {
                              if (!isThisTrackPlaying && !isVid) {
                                playTrack(selectedLyricsTrack);
                                window.setTimeout(() => seekTo(sec), 180);
                              } else {
                                seekTo(sec);
                              }
                            }}
                            onToggleFullscreen={() => setLyricsFullscreenStage(true)}
                            compactHeightClass="max-h-56"
                          />
                        </div>
                      </div>
                    </>
                  );
                }

                return (
                  <div className="relative rounded-2xl overflow-hidden bg-[#121212] p-4 max-h-56">
                    <ResilientImage
                      src={modalCoverSrc}
                      fallbackSrc={selectedLyricsTrack.processedCoverUrl || selectedLyricsTrack.coverUrl}
                      storagePath={selectedLyricsTrack.coverStoragePath}
                      kind={isVid ? 'video' : 'cover'}
                      alt=""
                      className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-90"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/48 to-black/82" />
                    <div className="relative z-10 max-h-48 overflow-y-auto pr-1">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1DB954] mb-1.5 drop-shadow">
                        Official Lyrics &amp; Liner Notes
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-white/95 leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
                        {selectedLyricsTrack.lyrics || 'Instrumental / Studio Master — Lyrics coming soon.'}
                      </pre>
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const dist = distributionReleases.find(
                  (r) => r.trackId === selectedLyricsTrack.id
                );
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
                  <div className="rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] p-3.5 space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                      Listen On External Platforms
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {verifiedLinks.map((p) => (
                        <a
                          key={p.platformId}
                          href={p.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-[#1DB954] border border-zinc-200 dark:border-[#282828] text-[11px] font-bold text-zinc-900 dark:text-white hover:text-[#050505] transition-colors"
                        >
                          <span>{p.platformName}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {(() => {
                const modalDlUnlock = getPremiumDownloadUnlockStatus(selectedLyricsTrack);
                const modalDlBusy = Boolean(downloadingTrackIds[selectedLyricsTrack.id]);
                const modalDlLocked = !modalDlUnlock.unlocked;
                return (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (isVid) playVideo(selectedLyricsTrack);
                        else playTrack(selectedLyricsTrack);
                        setSelectedLyricsTrack(null);
                      }}
                      className="py-3 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>{isVid ? 'Watch Now' : 'Stream Now'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={modalDlLocked || modalDlBusy}
                      onClick={() => {
                        if (!modalDlLocked && !modalDlBusy) {
                          void downloadTrack(selectedLyricsTrack);
                        }
                      }}
                      title={
                        modalDlBusy
                          ? 'Starting download...'
                          : modalDlLocked
                          ? `${isVid ? 'Watch' : 'Play'} at least 25% (${Math.floor(
                              modalDlUnlock.percentPlayed
                            )}%) to unlock premium download`
                          : 'Download'
                      }
                      className={`py-3 px-2 rounded-full font-extrabold text-xs flex items-center justify-center gap-1 min-w-0 ${
                        modalDlLocked || modalDlBusy
                          ? 'bg-zinc-200 dark:bg-[#242424] border border-[#FFD000]/40 text-[#D97706] dark:text-[#FFD000] opacity-85 cursor-not-allowed'
                          : 'bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505] cursor-pointer'
                      }`}
                    >
                      {modalDlLocked ? (
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Download className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">
                        {modalDlBusy
                          ? 'Starting...'
                          : modalDlLocked
                          ? `${isVid ? 'Watch' : 'Play'} 25% (${Math.floor(
                              modalDlUnlock.percentPlayed
                            )}%)`
                          : selectedLyricsTrack.isPremium && !isAdmin
                          ? `DL (🪙 ${dlCharge})`
                          : 'Download'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const link = `${window.location.origin}/?track=${selectedLyricsTrack.id}`;
                        await navigator.clipboard?.writeText(link).catch(() => {});
                        pushToast('Song share link copied to clipboard!', 'success');
                      }}
                      className="py-3 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-transparent dark:border-[#282828] text-zinc-900 dark:text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Share</span>
                    </button>
                  </div>
                );
              })()}
            </div>
          </div>
        );
      })()}

      {/* 5. PUBLIC ARTIST PROFILE MODAL */}
      {publicArtistModalProfile && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3.5 overflow-y-auto">
          <div className="relative w-full max-w-lg max-h-[90dvh] kfx-vertical-scroll rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 shadow-2xl my-auto space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowAiAgentModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/40 text-zinc-900 dark:text-[#1DB954] text-xs font-extrabold cursor-pointer"
              >
                <Bot className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
                <span>Kamweflex AI Agent</span>
              </button>
              <button
                type="button"
                onClick={() => setPublicArtistModalProfile(null)}
                className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-4 min-w-0">
                <ResilientImage
                  src={publicArtistModalProfile.avatarUrl}
                  kind="avatar"
                  alt={publicArtistModalProfile.displayName}
                  className="w-16 h-16 rounded-full object-cover border-2 border-[#1DB954] shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-display text-xl font-extrabold text-zinc-900 dark:text-white truncate">
                    {publicArtistModalProfile.stageName || publicArtistModalProfile.displayName}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                    {publicArtistModalProfile.country || 'Nigeria'} • {publicArtistModalProfile.genre || 'Afrobeats'}
                  </p>
                </div>
              </div>

              {firebaseUser?.uid !== publicArtistModalProfile.uid && (
                <button
                  type="button"
                  onClick={() =>
                    void toggleFollowUser({
                      uid: publicArtistModalProfile.uid,
                      displayName:
                        publicArtistModalProfile.stageName ||
                        publicArtistModalProfile.displayName,
                      avatarUrl: publicArtistModalProfile.avatarUrl,
                    })
                  }
                  className={`px-3.5 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                    followingIds.has(publicArtistModalProfile.uid)
                      ? 'bg-zinc-100 dark:bg-[#242424] border border-transparent dark:border-[#282828] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-[#2E2E2E]'
                      : 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505]'
                  }`}
                >
                  {followingIds.has(publicArtistModalProfile.uid) ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Following</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Follow</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
              {publicArtistModalProfile.bio || 'Official verified account on Kamweflex.com.'}
            </p>

            {/* ADMIN WALLET VIEW & GIFT / EDIT COINS PANEL ON ANY USER'S PROFILE */}
            {isAdmin && (() => {
              const liveTarget =
                users.find((u) => u.uid === publicArtistModalProfile.uid) || publicArtistModalProfile;
              const liveBalance = liveTarget.kmCoins || 0;
              return (
                <div className="rounded-2xl bg-[#FFD000]/10 border border-[#FFD000]/35 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#D97706] dark:text-[#FFD000]">
                      <Gift className="w-4 h-4" />
                      <span>Admin Wallet View &amp; Coin Control</span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#121212] text-[#FFD000] border border-[#282828] font-mono-num text-xs font-extrabold">
                      Balance: 🪙 {liveBalance.toLocaleString()} (
                      {formatNairaFromCoins(liveBalance, coinEconomy.nairaPerCoin)})
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAdminCoinMode('gift')}
                      className={`py-2 rounded-full text-xs font-extrabold cursor-pointer ${
                        adminCoinMode === 'gift'
                          ? 'bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505]'
                          : 'bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]'
                      }`}
                    >
                      🎁 Gift / Add Free Coins
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAdminCoinMode('set');
                        setAdminCoinAmount(String(liveBalance));
                      }}
                      className={`py-2 rounded-full text-xs font-extrabold cursor-pointer ${
                        adminCoinMode === 'set'
                          ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505]'
                          : 'bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]'
                      }`}
                    >
                      ✏️ Edit Exact Balance
                    </button>
                  </div>

                  {adminCoinMode === 'gift' && (
                    <div className="flex flex-wrap gap-1.5">
                      {[100, 500, 1000, 2500, 5000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setAdminCoinAmount(String(amt))}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-bold cursor-pointer ${
                            Number(adminCoinAmount) === amt
                              ? 'bg-[#FFD000] text-[#050505]'
                              : 'bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]'
                          }`}
                        >
                          +🪙 {amt.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={adminCoinMode === 'gift' ? 1 : 0}
                      value={adminCoinAmount}
                      onChange={(e) => setAdminCoinAmount(e.target.value)}
                      placeholder={adminCoinMode === 'gift' ? 'Coins to gift' : 'New coin balance'}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs font-mono-num font-bold"
                    />
                    <input
                      type="text"
                      value={adminCoinNote}
                      onChange={(e) => setAdminCoinNote(e.target.value)}
                      placeholder="Notification message to user..."
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingAdminCoinAction}
                    onClick={async () => {
                      setSavingAdminCoinAction(true);
                      try {
                        const ok = await adminAdjustOrGiftUserCoins({
                          userId: liveTarget.uid,
                          mode: adminCoinMode,
                          amountCoins: Number(adminCoinAmount || 0),
                          note: adminCoinNote,
                        });
                        if (ok) {
                          setPublicArtistModalProfile({
                            ...liveTarget,
                            kmCoins:
                              adminCoinMode === 'gift'
                                ? liveBalance + Math.round(Number(adminCoinAmount || 0))
                                : Math.round(Number(adminCoinAmount || 0)),
                          });
                        }
                      } finally {
                        setSavingAdminCoinAction(false);
                      }
                    }}
                    className="w-full py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    <span>
                      {savingAdminCoinAction
                        ? 'Updating & Notifying...'
                        : adminCoinMode === 'gift'
                        ? `Gift +🪙 ${Number(adminCoinAmount || 0).toLocaleString()} KM Coins & Notify User`
                        : `Set Balance to 🪙 ${Number(adminCoinAmount || 0).toLocaleString()} & Notify User`}
                    </span>
                  </button>

                  {/* Admin Upload Privilege Controls for Selected User */}
                  <div className="pt-2.5 border-t border-[#FFD000]/25 space-y-2">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-700 dark:text-zinc-200 flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
                      <span>Admin Upload Privileges for {liveTarget.displayName}</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const nextVal = !liveTarget.freeUploadAllowed;
                          await adminSetUserUploadPrivileges([liveTarget.uid], {
                            freeUploadAllowed: nextVal,
                          });
                          setPublicArtistModalProfile({
                            ...liveTarget,
                            freeUploadAllowed: nextVal,
                          });
                        }}
                        className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          liveTarget.freeUploadAllowed
                            ? 'bg-[#1DB954] border-[#1DB954] text-[#050505]'
                            : 'bg-white dark:bg-[#121212] border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-200'
                        }`}
                      >
                        {liveTarget.freeUploadAllowed
                          ? '✓ Free Upload Enabled'
                          : 'Set Free Upload'}
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          const nextVal = !liveTarget.freePremiumUpload;
                          await adminSetUserUploadPrivileges([liveTarget.uid], {
                            freePremiumUpload: nextVal,
                            ...(nextVal ? { freeUploadAllowed: true } : {}),
                          });
                          setPublicArtistModalProfile({
                            ...liveTarget,
                            freePremiumUpload: nextVal,
                            ...(nextVal ? { freeUploadAllowed: true } : {}),
                          });
                        }}
                        className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          liveTarget.freePremiumUpload
                            ? 'bg-[#FFA42B] border-[#FFA42B] text-[#050505]'
                            : 'bg-white dark:bg-[#121212] border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-200'
                        }`}
                      >
                        {liveTarget.freePremiumUpload
                          ? '💎 Unlimited Free Premium ON'
                          : 'Set Unlimited Free Premium'}
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          await adminSetUserUploadPrivileges([liveTarget.uid], {
                            grantFreePremiumSlots: 1,
                          });
                          setPublicArtistModalProfile({
                            ...liveTarget,
                            freePremiumUploadSlots:
                              Math.max(0, Math.floor(Number(liveTarget.freePremiumUploadSlots || 0))) + 1,
                          });
                        }}
                        className="sm:col-span-2 py-2 px-3 rounded-xl text-xs font-extrabold border border-[#1DB954]/45 bg-[#1DB954]/15 hover:bg-[#1DB954]/25 text-[#15803D] dark:text-[#1DB954] transition cursor-pointer"
                      >
                        🎟️ Grant +1 Free Premium Upload Slot (Active Slots:{' '}
                        {Math.max(0, Math.floor(Number(liveTarget.freePremiumUploadSlots || 0)))})
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="space-y-2 pb-2">
              <div className="text-xs font-extrabold uppercase text-zinc-400 dark:text-[#B3B3B3]">Artist Releases</div>
              {tracks
                .filter(
                  (t) =>
                    t.uploaderId === publicArtistModalProfile.uid ||
                    t.artistName.toLowerCase() ===
                      (publicArtistModalProfile.stageName || publicArtistModalProfile.displayName).toLowerCase()
                )
                .map((song) => (
                  <div
                    key={song.id}
                    className="p-2.5 rounded-xl border border-zinc-200 dark:border-[#282828] dark:bg-[#242424] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                        {song.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] font-mono-num">
                        {song.streams.toLocaleString()} streams • {song.downloads.toLocaleString()} DLs
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        song.mediaType === 'video' ? playVideo(song) : playTrack(song)
                      }
                      className="px-3.5 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-bold text-xs cursor-pointer"
                    >
                      {song.mediaType === 'video' ? 'Watch' : 'Play'}
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. KFX WALLET MODAL (Live Kamweflex Balance & Transaction History) */}
      {showWalletModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3.5 overflow-y-auto">
          <div className="relative w-full max-w-2xl rounded-3xl bg-zinc-50 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-4 sm:p-6 shadow-2xl my-auto max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FFD000]/15 text-[#D97706] dark:text-[#FFD000] flex items-center justify-center">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                    Kamweflex KFX Wallet
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">
                    Real-time KM Coin balance &amp; Kamweflex transaction ledger
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWalletModal(false)}
                aria-label="Close KFX Wallet"
                className="p-2 rounded-xl bg-zinc-200/70 dark:bg-[#242424] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-300 dark:hover:bg-[#2E2E2E] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <KfxWallet
              compact
              initialAction={walletModalAction || 'deposit'}
              actionTrigger={walletModalTrigger}
            />
          </div>
        </div>
      )}

      {/* 7. FULL NOTIFICATION CONTENT READER MODAL */}
      {viewingUserNotification && (
        <div className="fixed inset-0 z-[125] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 shadow-2xl space-y-4 my-auto max-h-[88vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-[#282828]">
              <div className="flex items-center gap-3 min-w-0">
                <ResilientImage
                  src={viewingUserNotification.imageUrl}
                  kind="logo"
                  alt=""
                  className="w-12 h-12 rounded-2xl object-cover shrink-0 bg-[#121212] border border-[#1DB954]/40"
                />
                <div className="min-w-0">
                  <span className="inline-flex px-2 py-0.5 rounded-md bg-[#1DB954]/15 text-[#15803D] dark:text-[#1DB954] text-[10px] font-extrabold uppercase tracking-wider">
                    {viewingUserNotification.category.replace('_', ' ')}
                  </span>
                  <h3 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white mt-1 break-words">
                    {viewingUserNotification.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingUserNotification(null)}
                aria-label="Close Notification Reader"
                className="p-2 rounded-xl bg-zinc-100 dark:bg-[#242424] text-zinc-600 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-zinc-500 dark:text-[#B3B3B3]">
              <span>
                From: <strong className="text-zinc-800 dark:text-zinc-200">{viewingUserNotification.senderName || 'Kamweflex'}</strong>
              </span>
              {viewingUserNotification.createdAtLabel && (
                <span>{viewingUserNotification.createdAtLabel}</span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] p-4 text-xs sm:text-sm text-zinc-800 dark:text-zinc-100 leading-relaxed whitespace-pre-wrap break-words">
              {viewingUserNotification.body}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-[#282828]">
              <button
                type="button"
                onClick={async () => {
                  const targetId = viewingUserNotification.id;
                  setViewingUserNotification(null);
                  await deleteUserNotifications([targetId]);
                  setSelectedUserNotifIds((prev) => prev.filter((id) => id !== targetId));
                }}
                className="px-3.5 py-2 rounded-full bg-rose-600/15 hover:bg-rose-600 text-rose-600 hover:text-white border border-rose-500/30 text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>

              <div className="flex items-center gap-2">
                {(viewingUserNotification.relatedTrackId ||
                  viewingUserNotification.deepLinkPage) && (
                  <button
                    type="button"
                    onClick={() => {
                      const n = viewingUserNotification;
                      setViewingUserNotification(null);
                      setShowProfileNotifFeed(false);
                      setShowProfileModal(false);
                      if (n.relatedTrackId) {
                        const tr = tracks.find((t) => t.id === n.relatedTrackId);
                        if (tr) {
                          if (tr.mediaType === 'video') playVideo(tr);
                          else playTrack(tr);
                        }
                      }
                      if (n.deepLinkPage) {
                        setActivePage(n.deepLinkPage as ActivePageView);
                      }
                    }}
                    className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{viewingUserNotification.relatedTrackId ? 'Play Release' : 'Open Section'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setViewingUserNotification(null)}
                  className="px-4 py-2 rounded-full bg-zinc-900 dark:bg-[#242424] border border-transparent dark:border-[#282828] text-white text-xs font-extrabold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

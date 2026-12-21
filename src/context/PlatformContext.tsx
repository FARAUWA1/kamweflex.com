import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  DocumentData,
  QueryDocumentSnapshot,
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BRAND_LOGO_URL,
  SUPER_ADMIN_EMAIL,
  auth,
  db,
  deleteStorageObjectByRef,
  ensureAuthReadyForFirestore,
  extractStorageObjectPath,
  extractVaultMediaId,
  fetchFirestoreDocumentViaRest,
  getFirebaseAuthHeaders,
  googleProvider,
  handleFirestoreError,
  isAndroidWebViewRuntime,
  isTokenServiceDisabledError,
  isUnrecoverableAuthTokenError,
  logFirestoreListenerWarning,
  probeLegacyUploadUrlReachable,
  resolveNativeAndroidStreamUrl,
  resolvePlayableMediaUrl,
  sanitizeKamweflexText,
  testFirestoreConnection,
  uploadFileToStorageBucket,
  UploadError,
  UploadProgressDetail,
} from '../firebase';
import {
  buildPaystackDepositTxId,
  initializeAndLaunchPaystackCheckout,
  validateWithdrawalPreflight,
  verifyPaystackReferenceWithServer,
} from '../services/paymentGateway';
import {
  clearFirestoreQuotaCooldown,
  computeBackoffWithJitterMs,
  dedupeInFlight,
  isFirestoreQuotaCooldownActive,
  isQuotaExceededError,
  readStaleCacheFallback,
  readTtlCache,
  trackFirestoreRead,
  tripFirestoreQuotaCooldown,
  writeTtlCache,
  invalidateTtlCache,
} from '../utils/firestoreDiagnostics';
import {
  useFirestoreSubscriptions,
  FirestoreSubscriptionDescriptor,
} from '../hooks/useFirestoreSubscriptions';
import {
  fetchAllWithCursorPagination,
  fetchFirestoreCursorPage,
} from '../utils/firestorePagination';
import { sanitizeAndValidateLyricSegments } from '../utils/karaokeSyncValidator';
import { ApiDiagnosticsReport, runApiDiagnostics } from '../utils/apiDiagnostics';
import {
  ExternalApiCallOptions,
  ExternalApiCallResult,
  ExternalApiErrorRecord,
  buildNonIntrusiveApiToastMessage,
  executeExternalApiCall,
  getRecentExternalApiErrors,
  registerExternalApiErrorHandler,
} from '../utils/externalApiClient';
import { resolveApiUrl } from '../utils/apiUrl';
import {
  filterActiveLiveBroadcasts,
  isLiveBroadcastSessionActive,
  mergeDeduplicatedBroadcastViewers,
} from '../utils/liveBroadcastFilter';
import {
  acquireWidePortraitCameraStream,
  applyWideFieldOfViewToVideoTrack,
} from '../utils/liveCameraConstraints';
import type { Room as LiveKitRoom } from 'livekit-client';
import {
  ActivePageView,
  AdminAlert,
  AdminRecord,
  AdminSectionTab,
  ArtistSectionTab,
  AuditLogEntry,
  BroadcastReportRecord,
  CloudLyricsVersionRecord,
  CoinEconomySettings,
  ConfirmDialogOptions,
  ConfirmDialogState,
  DirectMessage,
  DocArticleRecord,
  DocIndexStatusRecord,
  DocPublishStatus,
  DocVersionRecord,
  FreeUploadPolicyMode,
  GiftAnimationStyle,
  GiftCatalogItem,
  KaraokeAiSyncSettings,
  KaraokeLyricLine,
  LiveBroadcastCategory,
  LiveBroadcastActivityRecap,
  LiveBroadcastComment,
  LiveBroadcastConnectionStatus,
  LiveBroadcastQualityMetrics,
  LiveBroadcastReactionEvent,
  LiveBroadcastSession,
  LiveBroadcastSummary,
  LiveBroadcastViewer,
  LiveMusicChallengeSummaryRecord,
  LiveSongRequestRecord,
  LiveStageGuestRecord,
  LyricsSyncMethod,
  LyricsSyncStatus,
  MasterControls,
  MediaRepairRequest,
  NotificationPreferences,
  OnlinePresenceUser,
  OperationType,
  PendingSpotifyOpenTarget,
  PremiumDownloadUnlockStatus,
  PresenceSummary,
  PrivateChatPeerTarget,
  PushToastOptions,
  RepeatMode,
  SocialPostCommentRecord,
  SocialPostLikeRecord,
  SocialPostRecord,
  SocialPostType,
  SocialReactionType,
  SongLyricsApprovalState,
  SongLyricsRecord,
  SongLyricsVisibility,
  StreamChargeProgress,
  SyncPrivateCallSession,
  SyncPrivateChatMessage,
  ThemeSettings,
  ToastActivityKey,
  ToastPopupPriority,
  ToastPopupSettings,
  Track,
  TrackDistributionRecord,
  DistributionContract,
  DistributionPlatformId,
  DistributionPlatformStatus,
  TrackMediaType,
  TrackStatus,
  TransactionRecord,
  UserNotificationCategory,
  UserNotificationItem,
  UserFollowRecord,
  UserPlaylist,
  UserPrivateInfo,
  UserPublicProfile,
  UserRole,
  VerificationRequest,
  WatermarkPosition,
  DEFAULT_PAYSTACK_CHECKOUT_CHANNELS,
  PaystackInitOutcome,
  coinsToNaira,
  formatNairaFromCoins,
  getSafeNairaRate,
  nairaToCoins,
  sanitizeId,
} from '../types';
import {
  KAMWEFLEX_DOCS,
  filterDocsForRole,
  mergeDocArticlesWithOverrides,
} from '../data/kamweflexDocs';
import {
  DEFAULT_COIN_ECONOMY_SETTINGS,
  DEFAULT_MASTER_CONTROLS,
  DEFAULT_THEME_SETTINGS,
  SEEDED_TRACKS,
} from '../constants/seedData';
import {
  evaluateToastPopupGate,
  loadCachedToastPopupSettings,
  mergeToastPopupSettings,
  persistCachedToastPopupSettings,
  playToastPopupSound,
} from '../services/toastNotificationService';
import { KAMWEFLEX_DEFAULT_GIFTS, resolveGiftVisualKey } from '../components/LiveGiftVisuals';
import { consumeExpectedUiBackToken, hasActiveBackOverlays } from '../utils/backNavigation';

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'success' | 'warning' | 'error' | 'info';
  activityKey?: ToastActivityKey | null;
  priority?: ToastPopupPriority;
  targetPage?: ActivePageView;
  targetTrackId?: string;
}

export type { PaystackInitOutcome };

interface PlatformContextValue {
  // Auth & Identity
  firebaseUser: User | null;
  authReady: boolean;
  currentProfile: UserPublicProfile | null;
  privateInfo: UserPrivateInfo | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  adminScopes: AdminSectionTab[];

  // Navigation & Modals
  activePage: ActivePageView;
  setActivePage: (page: ActivePageView) => void;
  openLiveBroadcastPage: (broadcastId?: string) => void;
  pendingBroadcastId: string | null;
  clearPendingBroadcastId: () => void;
  adminTab: AdminSectionTab;
  setAdminTab: (tab: AdminSectionTab) => void;
  artistTab: ArtistSectionTab;
  setArtistTab: (tab: ArtistSectionTab) => void;
  inspectedArtistId: string | null;
  openArtistDashboard: (targetArtistUid?: string, initialTab?: ArtistSectionTab) => void;
  openAdminDashboard: (initialTab?: AdminSectionTab) => void;

  // Help & Documentation Centre + Grounded AI Prompt
  docSlug: string;
  setDocSlug: (slug: string) => void;
  docSearchQuery: string;
  setDocSearchQuery: (q: string) => void;
  aiInitialPrompt: string;
  setAiInitialPrompt: (q: string) => void;
  openHelpDoc: (slug?: string, searchQuery?: string) => void;
  askAiWithPrompt: (prompt: string) => void;
  docArticles: DocArticleRecord[];
  allDocArticlesRaw: DocArticleRecord[];
  docVersions: DocVersionRecord[];
  docIndexStatus: DocIndexStatusRecord | null;
  loadAdminDocsData: () => Promise<void>;
  saveDocArticle: (article: DocArticleRecord, changeSummary?: string) => Promise<boolean>;
  publishDocArticle: (articleId: string, status: DocPublishStatus) => Promise<boolean>;
  toggleDocReviewFlag: (articleId: string, flagged: boolean, note?: string) => Promise<boolean>;
  restoreDocVersion: (version: DocVersionRecord) => Promise<boolean>;
  rebuildAiKnowledgeIndex: () => Promise<boolean>;

  showAuthModal: boolean;
  setShowAuthModal: (open: boolean) => void;
  showProfileModal: boolean;
  setShowProfileModal: (open: boolean) => void;
  showUploadModal: boolean;
  setShowUploadModal: (open: boolean) => void;
  showWalletModal: boolean;
  setShowWalletModal: (open: boolean) => void;
  walletModalAction: 'deposit' | 'withdraw' | undefined;
  walletModalTrigger: number;
  openWalletToDeposit: () => void;
  showAdminAlertsModal: boolean;
  setShowAdminAlertsModal: (open: boolean) => void;
  showAiAgentModal: boolean;
  setShowAiAgentModal: (open: boolean) => void;
  selectedLyricsTrack: Track | null;
  setSelectedLyricsTrack: (track: Track | null) => void;
  publicArtistModalProfile: UserPublicProfile | null;
  setPublicArtistModalProfile: (profile: UserPublicProfile | null) => void;
  selectedArtistProfileTarget: UserPublicProfile | null;
  selectedArtistName: string;
  openArtistProfilePage: (
    target:
      | UserPublicProfile
      | string
      | { artistName: string; uid?: string; avatarUrl?: string; genre?: string; verified?: boolean }
  ) => void;
  // Full-Screen Karaoke Studio Workspace Session (Supports Minimize, Resume & Safe Exit)
  karaokeStudioSongId: string | null;
  karaokeStudioMinimized: boolean;
  karaokeStudioArtistUid: string | null;
  openKaraokeStudio: (songId: string, artistUid?: string) => void;
  minimizeKaraokeStudio: () => void;
  restoreKaraokeStudio: () => void;
  closeKaraokeStudio: () => void;
  pauseMainPlayersForStudio: () => void;

  // Filters & Search
  selectedStyle: string;
  setSelectedStyle: (style: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;

  // Live Data Collections & Sync Status
  tracks: Track[];
  distributionReleases: TrackDistributionRecord[];
  users: UserPublicProfile[];
  transactions: TransactionRecord[];
  verificationRequests: VerificationRequest[];
  mediaRepairRequests: MediaRepairRequest[];
  focusedRepairRequestId: string | null;
  setFocusedRepairRequestId: (id: string | null) => void;
  focusedLyricsReviewSongId: string | null;
  setFocusedLyricsReviewSongId: (id: string | null) => void;
  messages: DirectMessage[];
  alerts: AdminAlert[];
  auditLogs: AuditLogEntry[];
  teamAdmins: AdminRecord[];
  favoriteIds: Set<string>;
  playlists: UserPlaylist[];
  activePlaylistId: string | null;
  streamCharges: Record<string, StreamChargeProgress>;
  masterControls: MasterControls;
  coinEconomy: CoinEconomySettings;
  themeSettings: ThemeSettings;
  toastPopupSettings: ToastPopupSettings;
  karaokeAiConfig: KaraokeAiSyncSettings;
  songLyricsMap: Record<string, SongLyricsRecord>;
  settingsLoaded: boolean;
  catalogLoading: boolean;
  catalogError: string | null;
  dataSyncError: string | null;
  dismissSyncNotice: () => void;
  retryFirestoreSync: () => Promise<void>;
  refreshCurrentPage: () => Promise<void>;
  hasMoreTracks: boolean;
  loadingMoreTracks: boolean;
  loadMoreTracks: () => Promise<void>;
  hasMoreSocialPosts: boolean;
  loadingMoreSocialPosts: boolean;
  loadMoreSocialPosts: () => Promise<void>;
  hasMoreUserNotifications: boolean;
  loadingMoreUserNotifications: boolean;
  loadMoreUserNotifications: () => Promise<void>;
  effectiveColorMode: 'dark' | 'light';
  presence: PresenceSummary;
  onlineUsers: OnlinePresenceUser[];
  wsConnected: boolean;

  // Auth Actions
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerAccount: (params: {
    email: string;
    password: string;
    displayName: string;
    role: 'listener' | 'artist';
    country: string;
    genre: string;
  }) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<boolean>;
  changeAccountPassword: (newPassword: string) => Promise<boolean>;
  requestEmailVerification: () => Promise<boolean>;
  logoutAccount: () => Promise<void>;

  // Audio & Video Player, Queue, Albums & Playlists
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  playbackRate: number;
  playerExpanded: boolean;
  setPlayerExpanded: (expanded: boolean) => void;
  offlineTracks: any[];
  downloadedTrackIds: string[];
  downloadingTrackIds: Record<string, boolean>;
  coinStatusBanner: string | null;
  playQueue: Track[];
  shuffleEnabled: boolean;
  toggleShuffle: () => void;
  repeatMode: RepeatMode;
  cycleRepeatMode: () => void;
  addToQueue: (items: Track | Track[]) => void;
  playQueueNext: (track: Track) => void;
  removeFromQueue: (trackId: string) => void;
  clearQueue: () => void;
  recentlyPlayedIds: string[];
  activeAlbumKey: string | null;
  setActiveAlbumKey: (albumKey: string | null) => void;
  openAlbum: (albumKey?: string | null) => void;
  updateAlbumMetadata: (
    trackIds: string[],
    updates: { album: string; year?: string; genre?: string; coverUrl?: string }
  ) => Promise<boolean>;
  currentVideo: Track | null;
  isVideoPlaying: boolean;
  videoCurrentTime: number;
  videoDuration: number;
  videoExpanded: boolean;
  setVideoExpanded: (expanded: boolean) => void;
  audioElementRef: React.RefObject<HTMLAudioElement | null>;
  videoElementRef: React.RefObject<HTMLVideoElement | null>;
  playVideo: (videoTrack: Track) => void;
  toggleVideoPlayPause: () => void;
  seekVideoTo: (seconds: number) => void;
  playNextVideo: () => void;
  playPrevVideo: () => void;
  exitVideoPlayer: () => void;
  onVideoTimeUpdate: (cur: number, dur: number) => void;
  onVideoEnded: () => void;
  onVideoPlayStateChange: (playing: boolean) => void;
  giftSyncRoomCoins: (
    recipientUid: string,
    recipientName: string,
    coins: number,
    giftItem?: GiftCatalogItem,
    broadcastId?: string
  ) => Promise<boolean>;
  // Live Artist Broadcasting Studio & Gift Catalog
  liveBroadcasts: LiveBroadcastSession[];
  inactiveLiveBroadcasts: LiveBroadcastSession[];
  activeLiveBroadcast: LiveBroadcastSession | null;
  isBroadcastingLive: boolean;
  isLiveKitTransportActive: boolean;
  broadcastConnectionStatus: LiveBroadcastConnectionStatus;
  localBroadcastStream: MediaStream | null;
  remoteBroadcastStream: MediaStream | null;
  remoteBroadcastStreams: Record<string, MediaStream>;
  liveStageGuests: LiveStageGuestRecord[];
  liveSongRequests: LiveSongRequestRecord[];
  liveChallenges: LiveMusicChallengeSummaryRecord[];
  currentUserOnStage: boolean;
  broadcastQuality: LiveBroadcastQualityMetrics;
  broadcastDurationSec: number;
  broadcastMicMuted: boolean;
  broadcastCameraOff: boolean;
  broadcastFacingMode: 'user' | 'environment';
  broadcastComments: LiveBroadcastComment[];
  broadcastViewers: LiveBroadcastViewer[];
  broadcastReactions: LiveBroadcastReactionEvent[];
  lastBroadcastSummary: LiveBroadcastSummary | null;
  clearLastBroadcastSummary: () => void;
  broadcastReports: BroadcastReportRecord[];
  giftCatalog: GiftCatalogItem[];
  activeGiftCelebration: {
    id: string;
    senderName: string;
    recipientName: string;
    giftName: string;
    iconEmoji: string;
    svgKey?: string;
    coins: number;
    animationStyle: GiftAnimationStyle;
    streakCount?: number;
  } | null;
  startLiveBroadcast: (input: {
    title: string;
    category?: LiveBroadcastCategory;
    description?: string;
    roomId?: string;
    videoDeviceId?: string;
    audioDeviceId?: string;
    facingMode?: 'user' | 'environment';
    existingStream?: MediaStream | null;
  }) => Promise<LiveBroadcastSession | null>;
  resumeLiveBroadcast: (
    broadcast: LiveBroadcastSession,
    opts?: {
      videoDeviceId?: string;
      audioDeviceId?: string;
      facingMode?: 'user' | 'environment';
      existingStream?: MediaStream | null;
    }
  ) => Promise<LiveBroadcastSession | null>;
  endLiveBroadcast: (broadcastId?: string) => Promise<void>;
  joinLiveBroadcastStream: (broadcast: LiveBroadcastSession) => Promise<boolean>;
  leaveLiveBroadcastStream: (broadcastId?: string) => Promise<void>;
  flipLiveBroadcastCamera: () => Promise<void>;
  toggleBroadcastMic: () => void;
  toggleBroadcastCamera: () => void;
  sendBroadcastComment: (body: string) => Promise<boolean>;
  pinBroadcastComment: (comment: LiveBroadcastComment | null) => Promise<boolean>;
  moderateBroadcastViewer: (
    action: 'mute' | 'unmute' | 'block' | 'unblock',
    targetUid: string,
    targetName?: string
  ) => Promise<boolean>;
  sendBroadcastReaction: (emoji: string) => void;
  requestToJoinStage: () => Promise<boolean>;
  inviteOrApproveStageGuest: (input: {
    uid: string;
    displayName: string;
    avatarUrl?: string;
    role?: UserRole;
    mode?: 'invite' | 'approve';
  }) => Promise<boolean>;
  acceptStageInvite: () => Promise<boolean>;
  leaveStageSeat: () => Promise<boolean>;
  toggleStageGuestMedia: (
    targetUid: string,
    field: 'cameraEnabled' | 'micMuted',
    nextVal: boolean
  ) => Promise<boolean>;
  removeStageGuest: (targetUid: string) => Promise<boolean>;
  cheerStageGuest: (targetUid: string) => Promise<boolean>;
  submitLiveSongRequest: (input: {
    trackId?: string;
    trackTitle: string;
    artistName?: string;
  }) => Promise<boolean>;
  updateLiveSongRequestStatus: (
    requestId: string,
    status: 'pending' | 'queued' | 'played' | 'declined'
  ) => Promise<boolean>;
  setLiveStageTrack: (track: Track | null) => Promise<boolean>;
  toggleLiveStageTrackPause: (paused: boolean) => Promise<boolean>;
  createLiveMusicChallenge: (input: {
    title: string;
    category: 'Freestyle' | 'Vocal Duel' | 'Beat Battle' | 'Acoustic Cover' | 'Lyric Clash';
    gift: GiftCatalogItem;
    contestantUids: string[];
    contestantNames: string[];
    durationSeconds?: number;
  }) => Promise<boolean>;
  voteInLiveMusicChallenge: (challengeId: string, contestantUid: string) => Promise<boolean>;
  awardLiveMusicChallengeWinner: (challengeId: string, winnerUid?: string) => Promise<boolean>;
  cancelLiveMusicChallenge: (challengeId: string) => Promise<boolean>;
  loadRecentLiveActivityRecap: (broadcast: LiveBroadcastSession) => Promise<LiveBroadcastActivityRecap>;
  reportLiveBroadcast: (input: {
    broadcastId: string;
    reason: string;
    details?: string;
    commentId?: string;
    commentText?: string;
  }) => Promise<boolean>;
  updateBroadcastReportStatus: (
    reportId: string,
    status: BroadcastReportRecord['status']
  ) => Promise<boolean>;
  refreshLiveSessions: () => Promise<void>;
  adminSaveGiftCatalogItem: (
    item: Partial<GiftCatalogItem> & { name: string; iconEmoji: string; priceCoins: number }
  ) => Promise<boolean>;
  adminDeleteGiftCatalogItem: (giftId: string) => Promise<boolean>;
  adminEndLiveBroadcast: (broadcastId: string) => Promise<boolean>;
  // Private 1-on-1 Call & Chat
  myWsClientId: string;
  privateSyncChats: SyncPrivateChatMessage[];
  privateChatPeer: PrivateChatPeerTarget | null;
  setPrivateChatPeer: (peer: PrivateChatPeerTarget | null) => void;
  openPrivateChatPage: (peer: PrivateChatPeerTarget) => void;
  sendPrivateSyncChat: (
    toUserId: string,
    toUserName: string,
    body: string,
    toClientId?: string
  ) => void;
  sendPrivateSyncVoiceNote: (
    peer: PrivateChatPeerTarget,
    audioBlob: Blob,
    durationSec: number
  ) => Promise<boolean>;
  privateCallSession: SyncPrivateCallSession;
  localPrivateStream: MediaStream | null;
  remotePrivateStream: MediaStream | null;
  privateMicMuted: boolean;
  privateCameraOff: boolean;
  startPrivateSyncCall: (
    targetUserId: string,
    targetName: string,
    mode: 'video' | 'voice',
    targetClientId?: string
  ) => Promise<void>;
  acceptPrivateSyncCall: () => Promise<void>;
  declinePrivateSyncCall: () => void;
  endPrivateSyncCall: () => void;
  togglePrivateCallMic: () => void;
  togglePrivateCallCamera: () => Promise<void>;
  playTrack: (track: Track) => void;
  togglePlayPause: () => void;
  seekTo: (seconds: number) => void;
  getPreciseAudioTimeSec: () => number;
  setVolume: (vol: number) => void;
  setPlaybackRate: (rate: number) => void;
  playNextTrack: () => void;
  playPrevTrack: () => void;
  exitPlayer: () => void;
  createPlaylist: (
    name: string,
    description?: string,
    opts?: { coverUrl?: string; isPublic?: boolean; seedTrackIds?: string[] }
  ) => Promise<string | null>;
  updatePlaylist: (
    playlistId: string,
    updates: { name?: string; description?: string; coverUrl?: string; isPublic?: boolean }
  ) => Promise<boolean>;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;
  toggleTrackInPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  playPlaylist: (playlist: UserPlaylist, opts?: { shuffle?: boolean }) => void;
  clearActivePlaylist: () => void;

  // Platform Mutations
  downloadTrack: (track: Track) => Promise<void>;
  getPremiumDownloadUnlockStatus: (track: Track) => PremiumDownloadUnlockStatus;
  toggleFavorite: (track: Track) => Promise<void>;
  flagTrack: (track: Track) => Promise<void>;
  uploadNewTrack: (input: {
    title: string;
    artistName: string;
    featuring: string;
    producer?: string;
    album?: string;
    releaseType?: 'single' | 'album' | 'ep';
    releaseDate?: string;
    copyrightLine?: string;
    composer?: string;
    explicitContent?: boolean;
    officialIsrc?: string;
    officialUpc?: string;
    genre: string;
    year: string;
    duration: string;
    description: string;
    lyrics: string;
    mediaType?: TrackMediaType;
    audioUrl: string;
    videoUrl?: string;
    canvasVideoUrl?: string;
    coverUrl: string;
    originalCoverUrl?: string;
    processedCoverUrl?: string;
    coverArtProcessed?: boolean;
    watermarkEnabled?: boolean;
    watermarkPosition?: WatermarkPosition;
    watermarkSize?: number;
    watermarkOpacity?: number;
    processingStatus?: Track['processingStatus'];
    skipAutoWatermark?: boolean;
    storagePath?: string;
    coverStoragePath?: string;
    fileName?: string;
    contentType?: string;
    sizeBytes?: number;
    coverFileName?: string;
    coverContentType?: string;
    coverSizeBytes?: number;
    isPremium?: boolean;
    idempotencyTrackId?: string;
    autoDistribute?: boolean;
    onError?: (message: string) => void;
  }) => Promise<boolean>;
  distributeTrackGlobally: (
    trackId: string,
    opts?: {
      silent?: boolean;
      targetPlatforms?: DistributionPlatformId[];
      officialIsrc?: string;
      officialUpc?: string;
    }
  ) => Promise<TrackDistributionRecord | null>;
  syncDistributionLinks: (
    trackId: string,
    opts?: { silent?: boolean }
  ) => Promise<TrackDistributionRecord | null>;
  updateManualDistributionLink: (
    trackId: string,
    platformId: DistributionPlatformId,
    externalUrl: string,
    status?: DistributionPlatformStatus
  ) => Promise<boolean>;
  fetchDistributionAgreement: () => Promise<{
    ok: boolean;
    agreementVersion: string;
    contract: DistributionContract | null;
    hasAcceptedCurrentVersion: boolean;
    clauses: string[];
  } | null>;
  acceptDistributionAgreement: (input: {
    retainsCopyrightOwnership: boolean;
    excludesPublishingRights: boolean;
    warrantsFullRights: boolean;
    acknowledgesTakedownTerms: boolean;
  }) => Promise<DistributionContract | null>;
  requestDistributionTakedown: (
    trackId: string,
    reason: string
  ) => Promise<{ ok: boolean; error?: string }>;
  getAuthHeadersForApi: () => Promise<Record<string, string>>;
  repairTrackMedia: (
    trackId: string,
    files: {
      mediaFile?: File;
      coverFile?: File;
      canvasFile?: File;
      title?: string;
      artistName?: string;
      featuring?: string;
      producer?: string;
      album?: string;
    },
    onProgress?: (pct: number) => void,
    uploadOptions?: {
      signal?: AbortSignal;
      mediaUploadId?: string;
      coverUploadId?: string;
      canvasUploadId?: string;
      onDetailedProgress?: (detail: UploadProgressDetail) => void;
    }
  ) => Promise<boolean>;
  repairTrackStyle: (trackId: string, newGenre: string) => Promise<boolean>;
  submitMediaRepairRequest: (
    trackId: string,
    files: {
      mediaFile?: File;
      coverFile?: File;
      canvasFile?: File;
      title?: string;
      artistName?: string;
      featuring?: string;
      producer?: string;
      album?: string;
      note?: string;
    },
    onProgress?: (pct: number) => void,
    uploadOptions?: {
      signal?: AbortSignal;
      mediaUploadId?: string;
      coverUploadId?: string;
      canvasUploadId?: string;
      reqId?: string;
      onDetailedProgress?: (detail: UploadProgressDetail) => void;
    }
  ) => Promise<boolean>;
  reviewMediaRepairRequest: (
    reqId: string,
    decision: 'approved' | 'rejected',
    chargeCoins?: number,
    rejectionReason?: string
  ) => Promise<boolean>;

  // Artist Actions
  updateMyProfile: (
    pubUpdates: Partial<UserPublicProfile>,
    privUpdates?: Partial<UserPrivateInfo>
  ) => Promise<void>;
  submitArtistActivationRequest: (input: {
    stageName: string;
    legalName: string;
    email: string;
    phone: string;
    country: string;
    genre: string;
    note: string;
  }) => Promise<void>;
  createPaystackDeposit: (amountNaira: number) => Promise<PaystackInitOutcome>;
  verifyAndRecordPaystackDeposit: (
    reference: string,
    fallbackAmountNaira?: number
  ) => Promise<boolean>;
  requestBankWithdrawal: (input: {
    amountCoins: number;
    bankName: string;
    bankCode?: string;
    accountNumber: string;
    accountName: string;
  }) => Promise<void>;
  sendDirectMessage: (body: string, targetArtistId?: string, targetArtistName?: string) => Promise<void>;
  markMessageRead: (msgId: string) => Promise<void>;
  markAllMyMessagesRead: () => Promise<void>;

  // Admin Actions
  moderateTrack: (
    trackId: string,
    updates: Partial<
      Pick<Track, 'status' | 'featured' | 'rank' | 'flagged' | 'rejectionReason' | 'isPremium'>
    >
  ) => Promise<void>;
  deleteTrackPermanently: (trackId: string, opts?: { skipConfirm?: boolean }) => Promise<void>;
  toggleMasterControl: (key: keyof MasterControls) => Promise<void>;
  saveAndroidApkSettings: (apkUrl: string, apkVersion?: string) => Promise<boolean>;
  saveCoinEconomySettings: (next: CoinEconomySettings) => Promise<boolean>;
  saveThemeSettings: (nextTheme: ThemeSettings, syncToCloud?: boolean) => Promise<void>;
  toggleQuickColorMode: () => void;
  reviewVerificationRequest: (reqId: string, decision: 'approved' | 'rejected') => Promise<void>;
  reviewTransaction: (
    txId: string,
    decision: 'completed' | 'rejected',
    reason?: string
  ) => Promise<boolean>;
  revokeArtistAccess: (userId: string) => Promise<void>;
  adminManageUser: (
    userId: string,
    updates: Partial<
      Pick<
        UserPublicProfile,
        | 'displayName'
        | 'stageName'
        | 'status'
        | 'role'
        | 'rank'
        | 'kmCoins'
        | 'artistVerified'
        | 'artistActivationStatus'
        | 'freeUploadAllowed'
        | 'freePremiumUpload'
        | 'freePremiumUploadSlots'
        | 'assignedAdminScopes'
        | 'country'
        | 'genre'
      >
    >
  ) => Promise<void>;
  adminSetUserUploadPrivileges: (
    userIds: string[],
    updates: {
      freeUploadAllowed?: boolean;
      freePremiumUpload?: boolean;
      freePremiumUploadSlots?: number;
      grantFreePremiumSlots?: number;
    }
  ) => Promise<void>;
  adminAdjustOrGiftUserCoins: (input: {
    userId: string;
    mode: 'gift' | 'set';
    amountCoins: number;
    note?: string;
    coinType?: 'withdrawable' | 'non_withdrawable';
  }) => Promise<boolean>;
  adminDeleteUser: (userId: string, opts?: { skipConfirm?: boolean }) => Promise<void>;
  adminExecuteOnlineUsersAction: (input: {
    targetUserIds: string[];
    targetClientIds: string[];
    actionType: 'notify' | 'mute_call' | 'force_disconnect';
    title?: string;
    message?: string;
  }) => Promise<void>;
  adminDeleteVerificationRequest: (reqId: string) => Promise<void>;
  adminDeleteMediaRepairRequest: (reqId: string) => Promise<void>;
  addTeamAdmin: (input: {
    uid: string;
    email: string;
    displayName: string;
    role: 'moderator' | 'auditor';
    scopes: AdminSectionTab[];
  }) => Promise<void>;
  revokeTeamAdmin: (uid: string) => Promise<void>;
  syncTeamAdminPermissionsNow: () => Promise<void>;
  markAlertRead: (alertId: string) => Promise<void>;
  markSelectedAlertsRead: (alertIds: string[]) => Promise<void>;
  deleteAdminAlerts: (alertIds: string[]) => Promise<void>;
  markAllAlertsRead: () => Promise<void>;

  // User Push & In-App Notification System
  userNotifications: UserNotificationItem[];
  unreadUserNotificationsCount: number;
  notificationPrefs: NotificationPreferences;
  pushPermissionState: NotificationPermission | 'unsupported';
  enablePushNotifications: () => Promise<boolean>;
  updateNotificationPreferences: (next: Partial<NotificationPreferences>) => Promise<void>;
  markUserNotificationRead: (notifId: string) => Promise<void>;
  respondToPrivateLiveInvitation: (broadcastId: string, notificationId: string, accept: boolean) => Promise<boolean>;
  markAllUserNotificationsRead: () => Promise<void>;
  deleteUserNotifications: (notifIds: string[]) => Promise<void>;
  sendAdminBroadcastNotification: (input: {
    category: UserNotificationCategory;
    title: string;
    body: string;
    imageUrl?: string;
    deepLinkPage?: ActivePageView;
    relatedTrackId?: string;
  }) => Promise<boolean>;

  saveToastPopupSettings: (next: ToastPopupSettings) => Promise<boolean>;

  // Karaoke-Style Synchronized Lyrics Studio, AI Sync Control Panel & Bulk Management
  saveKaraokeAiConfig: (
    next: KaraokeAiSyncSettings,
    mode?: 'save' | 'apply' | 'reset'
  ) => Promise<boolean>;
  chargeCoinsForAiSync: (
    songId: string,
    trackTitle: string,
    amountCoins: number
  ) => Promise<{ ok: boolean; txId?: string; error?: string }>;
  refundCoinsForFailedAiSync: (
    songId: string,
    trackTitle: string,
    syncTxId: string,
    amountCoins: number,
    telemetryEventId?: string
  ) => Promise<boolean>;
  fetchSongLyricsVersions: (songId: string) => Promise<CloudLyricsVersionRecord[]>;
  restoreSongLyricsVersion: (
    songId: string,
    versionSnap: CloudLyricsVersionRecord
  ) => Promise<boolean>;
  adminBulkUpdateSongLyrics: (input: {
    songIds: string[];
    action:
      | 'approve'
      | 'reject'
      | 'publish'
      | 'unpublish'
      | 'send_for_correction'
      | 'assign_reviewer'
      | 'set_visibility'
      | 'delete';
    rejectionReason?: string;
    perSongReasons?: Record<string, string>;
    reviewerId?: string;
    reviewerName?: string;
    visibility?: SongLyricsVisibility;
  }) => Promise<{ succeeded: number; skipped: number }>;
  adminSaveAiSyncedSongLyrics: (input: {
    track: Track;
    syncedLines: KaraokeLyricLine[];
    plainLyrics: string;
    wordSyncEnabled: boolean;
    avgConfidence: number;
    preserveStatus?: boolean;
    syncError?: string;
  }) => Promise<boolean>;
  saveSongLyricsDraft: (input: {
    songId: string;
    plainLyrics: string;
    lines: KaraokeLyricLine[];
    wordSyncEnabled?: boolean;
    synchronizationMethod?: LyricsSyncMethod;
    language?: string;
    markSynced?: boolean;
    silentToast?: boolean;
    audioDurationMs?: number;
  }) => Promise<boolean>;
  submitSongLyricsForReview: (input: {
    songId: string;
    plainLyrics: string;
    lines: KaraokeLyricLine[];
    wordSyncEnabled?: boolean;
    synchronizationMethod?: LyricsSyncMethod;
    language?: string;
    audioDurationMs?: number;
  }) => Promise<{ ok: boolean; warnings: string[]; errors: string[] }>;
  reviewSongLyrics: (
    songId: string,
    decision: 'published' | 'rejected',
    rejectionReason?: string
  ) => Promise<boolean>;

  // Social Feed & Follower Graph
  socialPosts: SocialPostRecord[];
  socialFeedLoading: boolean;
  followingIds: Set<string>;
  followerIds: Set<string>;
  followingRecords: UserFollowRecord[];
  followerRecords: UserFollowRecord[];
  pendingSpotifyTarget: PendingSpotifyOpenTarget | null;
  clearPendingSpotifyTarget: () => void;
  openSpotifyPlaylistInView: (target: PendingSpotifyOpenTarget) => void;
  toggleFollowUser: (target: {
    uid: string;
    displayName: string;
    avatarUrl?: string;
  }) => Promise<boolean>;
  createSocialPost: (input: {
    postType: SocialPostType;
    caption: string;
    track?: Track;
    listeningPositionLabel?: string;
    spotifyPlaylist?: {
      id: string;
      name: string;
      description?: string;
      imageUrl?: string;
      externalUrl: string;
      embedUrl: string;
      tracksTotal?: number;
    };
  }) => Promise<boolean>;
  updateSocialPostCaption: (postId: string, caption: string) => Promise<boolean>;
  deleteSocialPost: (postId: string) => Promise<boolean>;
  toggleSocialPostReaction: (postId: string, reaction: SocialReactionType) => Promise<boolean>;
  addSocialPostComment: (postId: string, body: string) => Promise<boolean>;
  deleteSocialPostComment: (postId: string, commentId: string) => Promise<boolean>;

  // Confirmation Modal (Prevents Accidental Deletion)
  confirmDialog: ConfirmDialogState | null;
  requestConfirmation: (options: ConfirmDialogOptions) => Promise<boolean>;
  resolveConfirmation: (confirmed: boolean) => void;

  // Feedback Toasts (Strictly Temporary Floating Popups — Isolated from Profile Notifications)
  toasts: ToastNotice[];
  pushToast: (message: string, tone?: ToastNotice['tone'], options?: PushToastOptions) => void;
  dismissToast: (id: string) => void;

  // Centralized External API Error Boundary & Endpoint Diagnostics
  callExternalApi: <T = unknown>(
    url: string,
    options: ExternalApiCallOptions
  ) => Promise<ExternalApiCallResult<T>>;
  runApiDiagnostics: (options?: {
    forceFirebaseRecheck?: boolean;
    quiet?: boolean;
  }) => Promise<ApiDiagnosticsReport>;
  apiDiagnosticsReport: ApiDiagnosticsReport | null;
  recentApiErrors: ExternalApiErrorRecord[];
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

const ALL_ADMIN_SCOPES = Object.values(AdminSectionTab);

function canWriteUserCloudData(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() && user.emailVerified) return true;
  if (user.emailVerified) return true;
  return user.providerData.some((p) => p.providerId === 'password' || p.providerId === 'google.com');
}

function formatExpiryClock(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '3 hours';
  }
}

const THEME_CACHE_STORAGE_KEY = 'kfx_theme_cache_v1';

function isLegacyAmberDefaultTheme(parsed?: Partial<ThemeSettings> | null): boolean {
  if (!parsed) return true;
  if (parsed.presetName === 'Kamwe Amber (Gold)') return true;
  const primary = String(parsed.primaryAccent || '').toLowerCase();
  const darkBg = String(parsed.darkBgColor || '').toLowerCase();
  if (
    parsed.presetName === 'Kamweflex Neon — Default' ||
    ((primary === '#39ff00' || primary === '#39ff14') &&
      (!darkBg || darkBg === '#050505' || darkBg === '#030603' || darkBg === '#071007'))
  ) {
    return true;
  }
  return primary === '#f59e0b' && (!darkBg || darkBg === '#09090b' || darkBg === '#0d0d11');
}

function loadInitialThemeSettings(): ThemeSettings {
  const baseDarkDefault: ThemeSettings = {
    ...DEFAULT_THEME_SETTINGS,
    colorMode: 'dark',
  };
  if (typeof window === 'undefined') return baseDarkDefault;
  try {
    const cached = window.localStorage.getItem(THEME_CACHE_STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as Partial<ThemeSettings>;
      if (isLegacyAmberDefaultTheme(parsed)) {
        const migrated: ThemeSettings = {
          ...baseDarkDefault,
          brandTitle: parsed.brandTitle || baseDarkDefault.brandTitle,
          brandTagline: parsed.brandTagline || baseDarkDefault.brandTagline,
          logoDisplayText: parsed.logoDisplayText || baseDarkDefault.logoDisplayText,
          announcementText: parsed.announcementText || baseDarkDefault.announcementText,
          announcementEnabled:
            parsed.announcementEnabled !== undefined
              ? parsed.announcementEnabled
              : baseDarkDefault.announcementEnabled,
          announcementSpeed: parsed.announcementSpeed || baseDarkDefault.announcementSpeed,
          customFooterTagline: parsed.customFooterTagline || baseDarkDefault.customFooterTagline,
          michikaHeritageBadge:
            parsed.michikaHeritageBadge !== undefined
              ? parsed.michikaHeritageBadge
              : baseDarkDefault.michikaHeritageBadge,
        };
        persistThemeCache(migrated);
        return migrated;
      }
      return { ...baseDarkDefault, ...parsed };
    }
  } catch {
    // Ignore storage read errors
  }
  return baseDarkDefault;
}

function persistThemeCache(theme: ThemeSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_CACHE_STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // Ignore storage write errors
  }
}

const CACHED_TRACKS_STORAGE_KEY = 'kfx_cached_tracks_v2';
const CACHED_PROFILE_STORAGE_PREFIX = 'kfx_cached_profile_v1_';
const CACHED_ADMIN_STORAGE_PREFIX = 'kfx_cached_admin_v1_';
const PLAYER_STATE_STORAGE_KEY = 'kfx_player_state_v1';
const NOTIF_PREFS_STORAGE_KEY = 'kfx_notif_prefs_v1';
const READ_NOTIFS_STORAGE_KEY = 'kfx_read_notifs_v1';
const DISMISSED_NOTIFS_STORAGE_KEY = 'kfx_dismissed_notifs_v1';
const SETTINGS_BUNDLE_TTL_KEY = 'kfx_settings_bundle_ttl_v1';
const TOAST_CFG_TTL_KEY = 'kfx_toast_config_ttl_v1';
const PUBLISHED_LYRICS_TTL_KEY = 'kfx_published_lyrics_ttl_v1';
const TRACKS_FRESH_TTL_KEY = 'kfx_tracks_fresh_ttl_v1';
const RECENTLY_PLAYED_STORAGE_KEY = 'kfx_recently_played_v1';
const WS_BROADCAST_CHANNEL_NAME = 'kamweflex_realtime_v1';
const SETTINGS_TTL_MS = 5 * 60_000;
const LYRICS_TTL_MS = 10 * 60_000;
const TRACKS_SOFT_TTL_MS = 120_000;

interface CachedSettingsBundle {
  theme?: Partial<ThemeSettings>;
  masterControls?: Partial<MasterControls>;
  coinEconomy?: Partial<CoinEconomySettings>;
  karaokeAiConfig?: Partial<KaraokeAiSyncSettings>;
}

function loadCachedUserProfile(uid: string): UserPublicProfile | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${CACHED_PROFILE_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserPublicProfile> | null;
    if (!parsed || typeof parsed.uid !== 'string' || parsed.uid !== uid) return null;
    if (typeof parsed.displayName !== 'string' || !parsed.role) return null;
    return parsed as UserPublicProfile;
  } catch {
    return null;
  }
}

function persistCachedUserProfile(profile: UserPublicProfile | null | undefined): void {
  if (typeof window === 'undefined' || !profile?.uid) return;
  try {
    const compact: UserPublicProfile = {
      ...profile,
      avatarUrl:
        typeof profile.avatarUrl === 'string' &&
        profile.avatarUrl.startsWith('data:') &&
        profile.avatarUrl.length > 16000
          ? ''
          : profile.avatarUrl || '',
      bio: typeof profile.bio === 'string' ? profile.bio.slice(0, 800) : '',
    };
    window.localStorage.setItem(
      `${CACHED_PROFILE_STORAGE_PREFIX}${profile.uid}`,
      JSON.stringify(compact)
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function loadCachedAdminRecord(uid: string): AdminRecord | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${CACHED_ADMIN_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminRecord> | null;
    if (!parsed || typeof parsed.uid !== 'string' || parsed.uid !== uid) return null;
    return parsed as AdminRecord;
  } catch {
    return null;
  }
}

function persistCachedAdminRecord(uid: string, record: AdminRecord | null): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const key = `${CACHED_ADMIN_STORAGE_PREFIX}${uid}`;
    if (!record) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export const DEFAULT_KARAOKE_AI_CONFIG: KaraokeAiSyncSettings = {
  maxAudioMb: 25,
  maxDurationSec: 600,
  hourlyLimitEnabled: true,
  hourlyLimit: 12,
  dailyLimitEnabled: true,
  dailyLimit: 40,
  chargeCoinsEnabled: false,
  coinCost: 10,
  chargeMode: 'per_successful_sync',
  freeForVerifiedArtists: false,
  freeTrialEnabled: true,
  freeTrialLimit: 2,
  failedRequestRefund: true,
  requireApproval: true,
};

const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  newReleases: true,
  announcements: true,
  messages: true,
  accountUpdates: true,
};


function loadCachedApprovedTracks(): Track[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CACHED_TRACKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [];
    }
    return parsed.filter(
      (item): item is Track =>
        Boolean(
          item &&
            typeof item.id === 'string' &&
            typeof item.title === 'string' &&
            !item.id.startsWith('seed-') &&
            !item.id.startsWith('track-') &&
            !item.id.startsWith('video-') &&
            item.id !== 'track_1793295524457_od19v' &&
            item.title.toLowerCase().trim() !== 'test video'
        )
    );
  } catch {
    return [];
  }
}

function persistCachedApprovedTracks(list: Track[]): void {
  if (typeof window === 'undefined') return;
  try {
    const compact = list.slice(0, 150).map((t) => ({
      ...t,
      // Avoid storing huge inline data URIs in localStorage so quota never overflows
      coverUrl:
        typeof t.coverUrl === 'string' && t.coverUrl.startsWith('data:') && t.coverUrl.length > 8000
          ? BRAND_LOGO_URL
          : t.coverUrl,
      lyrics: typeof t.lyrics === 'string' ? t.lyrics.slice(0, 800) : '',
      description: typeof t.description === 'string' ? t.description.slice(0, 500) : '',
      createdAt: extractItemEpochMs(t) || Date.now(),
      updatedAt: Date.now(),
    }));
    window.localStorage.setItem(CACHED_TRACKS_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

const CACHED_LIVE_BROADCASTS_KEY = 'kfx_cached_live_broadcasts_v1';
const CACHED_RECENT_LIVES_KEY = 'kfx_cached_recent_lives_v1';
const CACHED_SOCIAL_POSTS_KEY = 'kfx_cached_social_posts_v1';

function loadCachedLiveBroadcastList(key: string): LiveBroadcastSession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LiveBroadcastSession =>
        Boolean(item && typeof item.id === 'string' && typeof item.artistId === 'string')
    );
  } catch {
    return [];
  }
}

function persistCachedLiveBroadcastList(key: string, list: LiveBroadcastSession[]): void {
  if (typeof window === 'undefined') return;
  try {
    const compact = list.slice(0, 30).map((b) => ({
      ...b,
      artistAvatarUrl:
        typeof b.artistAvatarUrl === 'string' &&
        b.artistAvatarUrl.startsWith('data:') &&
        b.artistAvatarUrl.length > 4000
          ? ''
          : b.artistAvatarUrl || '',
      nowPlayingCoverUrl:
        typeof b.nowPlayingCoverUrl === 'string' &&
        b.nowPlayingCoverUrl.startsWith('data:') &&
        b.nowPlayingCoverUrl.length > 4000
          ? ''
          : b.nowPlayingCoverUrl || '',
    }));
    window.localStorage.setItem(key, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function loadCachedSocialPosts(): SocialPostRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CACHED_SOCIAL_POSTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(
          (p): p is SocialPostRecord =>
            Boolean(p && typeof p.id === 'string' && typeof p.authorId === 'string')
        )
      : [];
  } catch {
    return [];
  }
}

function persistCachedSocialPosts(list: SocialPostRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    const compact = list.slice(0, 40).map((p) => ({
      ...p,
      authorAvatarUrl:
        typeof p.authorAvatarUrl === 'string' &&
        p.authorAvatarUrl.startsWith('data:') &&
        p.authorAvatarUrl.length > 4000
          ? ''
          : p.authorAvatarUrl || '',
      trackCoverUrl:
        typeof p.trackCoverUrl === 'string' &&
        p.trackCoverUrl.startsWith('data:') &&
        p.trackCoverUrl.length > 4000
          ? ''
          : p.trackCoverUrl,
      spotifyPlaylistImageUrl:
        typeof p.spotifyPlaylistImageUrl === 'string' &&
        p.spotifyPlaylistImageUrl.startsWith('data:') &&
        p.spotifyPlaylistImageUrl.length > 4000
          ? ''
          : p.spotifyPlaylistImageUrl,
    }));
    window.localStorage.setItem(CACHED_SOCIAL_POSTS_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function loadNotificationPreferences(): NotificationPreferences {
  if (typeof window === 'undefined') return DEFAULT_NOTIFICATION_PREFS;
  try {
    const raw = window.localStorage.getItem(NOTIF_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return { ...DEFAULT_NOTIFICATION_PREFS, ...parsed };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

function loadReadNotificationIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(READ_NOTIFS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function persistReadNotificationIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      READ_NOTIFS_STORAGE_KEY,
      JSON.stringify(Array.from(ids).slice(-250))
    );
  } catch {
    // ignore
  }
}

function loadDismissedNotificationIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(DISMISSED_NOTIFS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function persistDismissedNotificationIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DISMISSED_NOTIFS_STORAGE_KEY,
      JSON.stringify(Array.from(ids).slice(-400))
    );
  } catch {
    // ignore
  }
}

function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return `dev_${Date.now()}`;
  try {
    const existing = window.localStorage.getItem('kfx_device_id_v1');
    if (existing && /^[a-zA-Z0-9_-]{6,90}$/.test(existing)) return existing;
    const created = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem('kfx_device_id_v1', created);
    return created;
  } catch {
    return `dev_${Date.now()}`;
  }
}

function nowTimeHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function extractItemEpochMs(item: unknown): number {
  if (!item || typeof item !== 'object') return 0;
  const rec = item as Record<string, unknown>;

  const parseField = (val: unknown): number => {
    if (!val) return 0;
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (val instanceof Date) return val.getTime();
    if (typeof val === 'string') {
      const parsed = Date.parse(val);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    if (typeof val === 'object' && val !== null) {
      const ts = val as { toMillis?: () => number; seconds?: number; _seconds?: number };
      if (typeof ts.toMillis === 'function') {
        const ms = ts.toMillis();
        if (Number.isFinite(ms) && ms > 0) return ms;
      }
      if (typeof ts.seconds === 'number') return ts.seconds * 1000;
      if (typeof ts._seconds === 'number') return ts._seconds * 1000;
    }
    return 0;
  };

  const fromCreated = parseField(rec.createdAt);
  if (fromCreated > 0) return fromCreated;
  const fromUpdated = parseField(rec.updatedAt);
  if (fromUpdated > 0) return fromUpdated;
  const fromUploaded = parseField(rec.uploadedAt);
  if (fromUploaded > 0) return fromUploaded;

  // Fallback for optimistic / local IDs or references carrying 13-digit epoch ms (e.g. tx_wd_..._1761500000000)
  for (const key of ['id', 'reference']) {
    const raw = rec[key];
    if (typeof raw === 'string') {
      const matches = raw.match(/(1[6-9]\d{11}|2\d{12})/g);
      if (matches && matches.length > 0) {
        const embedded = Number(matches[matches.length - 1]);
        if (Number.isFinite(embedded) && embedded > 0) return embedded;
      }
    }
  }
  return 0;
}

function parseTrackDurationSeconds(durationLabel?: string): number {
  if (!durationLabel || typeof durationLabel !== 'string') return 30;
  const parts = durationLabel
    .trim()
    .split(':')
    .map((p) => Number(p));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    const total = parts[0] * 60 + parts[1];
    if (total > 0) return total;
  } else if (
    parts.length === 3 &&
    Number.isFinite(parts[0]) &&
    Number.isFinite(parts[1]) &&
    Number.isFinite(parts[2])
  ) {
    const total = parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (total > 0) return total;
  }
  return 30;
}

function getOrCreateBrowserVisitorId(): string {
  if (typeof window === 'undefined') {
    return `vis_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
  try {
    const existing = window.localStorage.getItem('kfx_visitor_id');
    if (existing && /^[a-zA-Z0-9_-]{6,100}$/.test(existing)) {
      return existing;
    }
    const created = `vis_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem('kfx_visitor_id', created);
    return created;
  } catch {
    return `vis_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

interface PersistedNavigationState {
  activePage: ActivePageView;
  selectedStyle: string;
  adminTab: AdminSectionTab;
  artistTab: ArtistSectionTab;
  inspectedArtistId: string | null;
  docSlug: string;
  selectedArtistName: string;
  activeAlbumKey: string | null;
  karaokeStudioSongId: string | null;
  karaokeStudioMinimized: boolean;
  karaokeStudioArtistUid: string | null;
  privateChatPeer: PrivateChatPeerTarget | null;
}

const NAV_STORAGE_KEY = 'kfx_persisted_route_v1';

function isValidEnumValue<T extends string>(val: unknown, enumObj: Record<string, T>): val is T {
  return typeof val === 'string' && (Object.values(enumObj) as string[]).includes(val);
}

function loadInitialNavigationState(): PersistedNavigationState {
  const fallback: PersistedNavigationState = {
    activePage: ActivePageView.HOME,
    selectedStyle: 'All',
    adminTab: AdminSectionTab.ANALYTICS,
    artistTab: ArtistSectionTab.ANALYTICS,
    inspectedArtistId: null,
    docSlug: 'getting-started',
    selectedArtistName: '',
    activeAlbumKey: null,
    karaokeStudioSongId: null,
    karaokeStudioMinimized: false,
    karaokeStudioArtistUid: null,
    privateChatPeer: null,
  };

  if (typeof window === 'undefined') return fallback;

  let stored: Partial<PersistedNavigationState> | null = null;
  try {
    const raw =
      window.sessionStorage.getItem(NAV_STORAGE_KEY) ||
      window.localStorage.getItem(NAV_STORAGE_KEY);
    if (raw) {
      stored = JSON.parse(raw) as Partial<PersistedNavigationState>;
    }
  } catch {
    stored = null;
  }

  let activePage = isValidEnumValue(stored?.activePage, ActivePageView)
    ? stored.activePage
    : fallback.activePage;
  let selectedStyle =
    typeof stored?.selectedStyle === 'string' && stored.selectedStyle.trim()
      ? stored.selectedStyle.trim()
      : fallback.selectedStyle;
  let adminTab = isValidEnumValue(stored?.adminTab, AdminSectionTab)
    ? stored.adminTab
    : fallback.adminTab;
  let artistTab = isValidEnumValue(stored?.artistTab, ArtistSectionTab)
    ? stored.artistTab
    : fallback.artistTab;
  const inspectedArtistId =
    typeof stored?.inspectedArtistId === 'string' && stored.inspectedArtistId.trim()
      ? stored.inspectedArtistId.trim()
      : null;
  let karaokeStudioSongId =
    typeof stored?.karaokeStudioSongId === 'string' && stored.karaokeStudioSongId.trim()
      ? stored.karaokeStudioSongId.trim()
      : null;
  const karaokeStudioMinimized = Boolean(stored?.karaokeStudioMinimized);
  const karaokeStudioArtistUid =
    typeof stored?.karaokeStudioArtistUid === 'string' && stored.karaokeStudioArtistUid.trim()
      ? stored.karaokeStudioArtistUid.trim()
      : null;
  const privateChatPeer =
    stored?.privateChatPeer &&
    typeof stored.privateChatPeer === 'object' &&
    typeof stored.privateChatPeer.userId === 'string' &&
    stored.privateChatPeer.userId.trim()
      ? stored.privateChatPeer
      : null;

  let docSlug =
    typeof stored?.docSlug === 'string' && stored.docSlug.trim()
      ? stored.docSlug.trim()
      : fallback.docSlug;
  let selectedArtistName =
    typeof stored?.selectedArtistName === 'string' && stored.selectedArtistName.trim()
      ? stored.selectedArtistName.trim()
      : fallback.selectedArtistName;
  let activeAlbumKey =
    typeof stored?.activeAlbumKey === 'string' && stored.activeAlbumKey.trim()
      ? stored.activeAlbumKey.trim()
      : null;

  // Explicit URL query parameters override stored route if present
  try {
    const params = new URLSearchParams(window.location.search);
    const qPage = params.get('page');
    const qStyle = params.get('style');
    const qAdminTab = params.get('adminTab');
    const qArtistTab = params.get('artistTab');
    const qStudioSong = params.get('studioSong');
    const qDoc = params.get('doc');
    const qArtist = params.get('artist');
    const qAlbum = params.get('album');

    if (isValidEnumValue(qPage, ActivePageView)) {
      activePage = qPage;
    } else if (
      typeof window.location?.pathname === 'string' &&
      window.location.pathname.replace(/\/+$/, '').toLowerCase() === '/about'
    ) {
      activePage = ActivePageView.ABOUT;
    }
    if (qStyle && qStyle.trim()) {
      selectedStyle = qStyle.trim();
    }
    if (isValidEnumValue(qAdminTab, AdminSectionTab)) {
      adminTab = qAdminTab;
    }
    if (isValidEnumValue(qArtistTab, ArtistSectionTab)) {
      artistTab = qArtistTab;
    }
    if (qStudioSong && qStudioSong.trim()) {
      karaokeStudioSongId = qStudioSong.trim();
    }
    if (qDoc && qDoc.trim()) {
      docSlug = qDoc.trim();
    }
    if (qArtist && qArtist.trim()) {
      selectedArtistName = qArtist.trim();
    }
    if (qAlbum && qAlbum.trim()) {
      activeAlbumKey = qAlbum.trim();
    }
  } catch {
    // ignore URL parsing issues
  }

  if (activePage === ActivePageView.PRIVATE_CHAT && !privateChatPeer) {
    activePage = ActivePageView.HOME;
  }

  return {
    activePage,
    selectedStyle,
    adminTab,
    artistTab,
    inspectedArtistId,
    docSlug,
    selectedArtistName,
    activeAlbumKey,
    karaokeStudioSongId,
    karaokeStudioMinimized,
    karaokeStudioArtistUid,
    privateChatPeer,
  };
}

export const PlatformProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialNavRef = useRef<PersistedNavigationState | null>(null);
  if (!initialNavRef.current) {
    initialNavRef.current = loadInitialNavigationState();
  }
  const initialNav = initialNavRef.current;

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Receive the native Android FCM token from the WebView bridge and register it
  // against the currently authenticated website account in the shared Firestore project.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const registerToken = async (rawToken: string) => {
      const token = String(rawToken || '').trim();
      if (!token) return;
      setPushPermissionState('granted');
      try {
        window.localStorage.setItem('kamweflex_android_fcm_token', token);
      } catch {
        // Continue with the in-memory registration attempt.
      }
      const uid = firebaseUser?.uid;
      if (!authReady || !uid) return;
      const deviceId = `android_${token.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'device'}`;
      try {
        await setDoc(
          doc(db, 'users', uid, 'devices', deviceId),
          {
            deviceId,
            uid,
            fcmToken: token,
            platform: 'android',
            enabled: notificationPrefsRef.current.enabled,
            newReleases: notificationPrefsRef.current.newReleases,
            announcements: notificationPrefsRef.current.announcements,
            messages: notificationPrefsRef.current.messages,
            accountUpdates: notificationPrefsRef.current.accountUpdates,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (error) {
        console.warn('Kamweflex Android push registration could not sync:', error);
      }
    };

    const handleNativeFcmToken = (event: Event) => {
      const token = (event as CustomEvent<{ token?: string }>).detail?.token || '';
      void registerToken(token);
    };
    window.addEventListener('kfx:fcm-token', handleNativeFcmToken as EventListener);

    try {
      const cachedToken = window.localStorage.getItem('kamweflex_android_fcm_token') || '';
      if (cachedToken) void registerToken(cachedToken);
    } catch {
      // Local storage may be unavailable in restricted browser contexts.
    }

    return () => {
      window.removeEventListener('kfx:fcm-token', handleNativeFcmToken as EventListener);
    };
  }, [authReady, firebaseUser?.uid]);

  const [currentProfile, setCurrentProfile] = useState<UserPublicProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [myAdminRecord, setMyAdminRecord] = useState<AdminRecord | null>(null);

  const [activePage, setActivePageState] = useState<ActivePageView>(initialNav.activePage);
  const [adminTab, setAdminTab] = useState<AdminSectionTab>(initialNav.adminTab);
  const [artistTab, setArtistTab] = useState<ArtistSectionTab>(initialNav.artistTab);
  const [inspectedArtistId, setInspectedArtistId] = useState<string | null>(
    initialNav.inspectedArtistId
  );

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [walletModalAction, setWalletModalAction] = useState<'deposit' | 'withdraw' | undefined>(
    undefined
  );
  const [walletModalTrigger, setWalletModalTrigger] = useState(0);
  const openWalletToDeposit = useCallback(() => {
    setWalletModalAction('deposit');
    setWalletModalTrigger((n) => n + 1);
    setShowWalletModal(true);
  }, []);
  const [showAdminAlertsModal, setShowAdminAlertsModal] = useState(false);
  const [showAiAgentModal, setShowAiAgentModal] = useState(false);
  const [docSlug, setDocSlug] = useState<string>(initialNav.docSlug || 'getting-started');
  const [docSearchQuery, setDocSearchQuery] = useState<string>('');
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string>('');
  const [docCloudOverrides, setDocCloudOverrides] = useState<DocArticleRecord[]>([]);
  const [docVersions, setDocVersions] = useState<DocVersionRecord[]>([]);
  const [docIndexStatus, setDocIndexStatus] = useState<DocIndexStatusRecord | null>(null);
  const [selectedLyricsTrack, setSelectedLyricsTrack] = useState<Track | null>(null);
  const [publicArtistModalProfile, setPublicArtistModalProfile] = useState<UserPublicProfile | null>(null);
  const [selectedArtistName, setSelectedArtistName] = useState<string>(() => {
    if (initialNav.selectedArtistName) return initialNav.selectedArtistName;
    if (typeof window === 'undefined') return '';
    try {
      return window.sessionStorage.getItem('kfx_selected_artist_name_v1') || '';
    } catch {
      return '';
    }
  });
  const [selectedArtistProfileTarget, setSelectedArtistProfileTarget] =
    useState<UserPublicProfile | null>(() => {
      if (typeof window === 'undefined') return null;
      try {
        const raw = window.sessionStorage.getItem('kfx_selected_artist_profile_v1');
        return raw ? (JSON.parse(raw) as UserPublicProfile) : null;
      } catch {
        return null;
      }
    });
  const [karaokeStudioSongId, setKaraokeStudioSongId] = useState<string | null>(
    initialNav.karaokeStudioSongId
  );
  const [karaokeStudioMinimized, setKaraokeStudioMinimized] = useState<boolean>(
    initialNav.karaokeStudioMinimized
  );
  const [karaokeStudioArtistUid, setKaraokeStudioArtistUid] = useState<string | null>(
    initialNav.karaokeStudioArtistUid
  );
  const karaokeStudioReturnPageRef = useRef<ActivePageView>(
    initialNav.activePage || ActivePageView.ARTIST_DASHBOARD
  );

  const [selectedStyle, setSelectedStyle] = useState<string>(initialNav.selectedStyle);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [cloudTracks, setCloudTracks] = useState<Track[]>(() => loadCachedApprovedTracks());
  const [cloudDistributionReleases, setCloudDistributionReleases] = useState<TrackDistributionRecord[]>([]);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(
    () => loadCachedApprovedTracks().length === 0
  );
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [dataSyncError, setDataSyncError] = useState<string | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState<boolean>(false);
  const [controlsLoaded, setControlsLoaded] = useState<boolean>(false);
  const [settingsRefreshNonce, setSettingsRefreshNonce] = useState<number>(0);
  const [tracksRefreshNonce, setTracksRefreshNonce] = useState<number>(0);

  const [cloudUsers, setCloudUsers] = useState<UserPublicProfile[]>([]);
  const [cloudTransactions, setCloudTransactions] = useState<TransactionRecord[]>([]);
  const [cloudVerifications, setCloudVerifications] = useState<VerificationRequest[]>([]);
  const [cloudRepairRequests, setCloudRepairRequests] = useState<MediaRepairRequest[]>([]);
  const [focusedRepairRequestId, setFocusedRepairRequestId] = useState<string | null>(null);
  const [focusedLyricsReviewSongId, setFocusedLyricsReviewSongId] = useState<string | null>(null);
  const [cloudMessages, setCloudMessages] = useState<DirectMessage[]>([]);
  const [cloudAlerts, setCloudAlerts] = useState<AdminAlert[]>([]);
  const [cloudAuditLogs, setCloudAuditLogs] = useState<AuditLogEntry[]>([]);
  const [teamAdmins, setTeamAdmins] = useState<AdminRecord[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [playlists, setPlaylists] = useState<UserPlaylist[]>([]);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [streamCharges, setStreamCharges] = useState<Record<string, StreamChargeProgress>>({});

  const [masterControls, setMasterControls] = useState<MasterControls>(DEFAULT_MASTER_CONTROLS);
  const [coinEconomy, setCoinEconomy] = useState<CoinEconomySettings>(DEFAULT_COIN_ECONOMY_SETTINGS);
  const [coinEconomyLoaded, setCoinEconomyLoaded] = useState<boolean>(false);
  const [themeSettings, setThemeSettings] = useState<ThemeSettings>(loadInitialThemeSettings);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const [rawPresence, setRawPresence] = useState<PresenceSummary>({
    connectedClients: 1,
    activeListeners: 0,
    syncParticipants: 0,
    byArtist: {},
  });
  const [broadcastOnlineUsers, setBroadcastOnlineUsers] = useState<OnlinePresenceUser[]>([]);
  const [firestorePresenceUsers, setFirestorePresenceUsers] = useState<
    Record<string, OnlinePresenceUser & { lastSeenMs?: number }>
  >({});
  const [serverHttpOnlineUsers, setServerHttpOnlineUsers] = useState<
    Array<OnlinePresenceUser & { lastSeenMs?: number }>
  >([]);
  const createdPresenceSessionIdsRef = useRef<Set<string>>(new Set());
  const executedOnlineCmdIdsRef = useRef<Set<string>>(new Set());
  const presenceConnectedAtMsRef = useRef<number>(Date.now());
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [serverClockTick, setServerClockTick] = useState<number>(() => Date.now());
  const serverTimeOffsetMsRef = useRef<number>(0);
  const milestoneChargeLocksRef = useRef<Set<string>>(new Set());
  const aiSyncCoinLockRef = useRef<Set<string>>(new Set());
  const lyricSubmitInFlightRef = useRef<Set<string>>(new Set());

  // Cursor-based pagination state & refs for bounded Firestore collection queries
  const [hasMoreTracks, setHasMoreTracks] = useState<boolean>(false);
  const [loadingMoreTracks, setLoadingMoreTracks] = useState<boolean>(false);
  const tracksCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const extraPaginatedTracksRef = useRef<Map<string, Track>>(new Map());

  const [socialPosts, setSocialPosts] = useState<SocialPostRecord[]>(() => loadCachedSocialPosts());
  const [socialFeedLoading, setSocialFeedLoading] = useState<boolean>(
    () => loadCachedSocialPosts().length === 0
  );
  const [hasMoreSocialPosts, setHasMoreSocialPosts] = useState<boolean>(false);
  const [loadingMoreSocialPosts, setLoadingMoreSocialPosts] = useState<boolean>(false);
  const socialPostsCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const extraSocialPostsRef = useRef<Map<string, SocialPostRecord>>(new Map());

  const [hasMoreUserNotifications, setHasMoreUserNotifications] = useState<boolean>(false);
  const [loadingMoreUserNotifications, setLoadingMoreUserNotifications] = useState<boolean>(false);
  const broadcastNotifCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const personalNotifCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const extraUserNotifsRef = useRef<Map<string, UserNotificationItem>>(new Map());

  const [followingRecords, setFollowingRecords] = useState<UserFollowRecord[]>([]);
  const [followerRecords, setFollowerRecords] = useState<UserFollowRecord[]>([]);
  const [pendingSpotifyTarget, setPendingSpotifyTarget] =
    useState<PendingSpotifyOpenTarget | null>(null);

  // Audio Player Queue, Shuffle, Repeat, Recently Played & Active Album View
  const [playQueue, setPlayQueue] = useState<Track[]>([]);
  const playQueueRef = useRef<Track[]>([]);
  const [shuffleEnabled, setShuffleEnabled] = useState<boolean>(false);
  const shuffleEnabledRef = useRef<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const repeatModeRef = useRef<RepeatMode>('off');
  const [recentlyPlayedIds, setRecentlyPlayedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENTLY_PLAYED_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [activeAlbumKey, setActiveAlbumKey] = useState<string | null>(initialNav.activeAlbumKey);

  // Audio Player, Cross-Tab BroadcastChannel & Optional Express WebSocket State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsBroadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const handleRealtimeMessageRef = useRef<(msg: { type?: string; payload?: unknown }) => void>(() => {});
  const clientSessionIdRef = useRef<string>(`sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const visitorIdRef = useRef<string>(getOrCreateBrowserVisitorId());
  const isRemoteSyncRef = useRef<boolean>(false);
  const creditedPlayKeysRef = useRef<Set<string>>(new Set());
  const localStreamCooldownRef = useRef<Map<string, number>>(new Map());
  const activePlaySessionKeyRef = useRef<string>('');
  const activePlayRequestIdRef = useRef<number>(0);
  const activeVideoRequestIdRef = useRef<number>(0);
  const isRegisteringRef = useRef<boolean>(false);
  const seenAdminMsgIdsRef = useRef<Set<string>>(new Set());
  const adminMsgInitialLoadedRef = useRef<boolean>(false);
  const deliveredUserNotifIdsRef = useRef<Set<string>>(new Set());
  const deliveredUserNotifDedupeRef = useRef<Set<string>>(new Set());
  const bcastNotifInitRef = useRef<boolean>(false);
  const personalNotifInitRef = useRef<boolean>(false);
  const deliveredAdminAlertIdsRef = useRef<Set<string>>(new Set());
  const adminAlertInitRef = useRef<boolean>(false);

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.9);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [playerExpanded, setPlayerExpandedState] = useState(false);
  const setPlayerExpanded = useCallback((expanded: boolean) => {
    setPlayerExpandedState(expanded);
  }, []);
  const [coinStatusBanner, setCoinStatusBanner] = useState<string | null>(null);

  // Android Native Media3 / ExoPlayer bridge state & helpers
  const nativePlaybackActiveRef = useRef<boolean>(false);
  const nativeCapabilitiesRef = useRef<string[]>([]);
  const nativeLastErrorRef = useRef<string>('');
  const nativePlayheadRef = useRef<{
    positionMs: number;
    durationMs: number;
    isPlaying: boolean;
    playbackSpeed: number;
    capturedPerfMs: number;
  }>({
    positionMs: 0,
    durationMs: 0,
    isPlaying: false,
    playbackSpeed: 1,
    capturedPerfMs: 0,
  });

  const getKamweflexNativeBridge = (): { postMessage: (msg: string) => void } | null => {
    if (typeof window === 'undefined') return null;
    const bridge = (window as unknown as { KamweflexNative?: { postMessage?: (m: string) => void } })
      .KamweflexNative;
    return bridge && typeof bridge.postMessage === 'function'
      ? (bridge as { postMessage: (msg: string) => void })
      : null;
  };

  const toAbsoluteHttpsForAndroid = (rawUrl?: string): string => {
    const clean = String(rawUrl || '').trim();
    if (!clean || clean.startsWith('blob:') || clean.startsWith('data:') || clean.startsWith('gs://')) {
      return '';
    }
    if (clean.startsWith('firestore://')) {
      const mediaId = clean
        .replace(/^firestore:\/\/(?:mediaFiles\/)?/i, '')
        .split(/[?#]/)[0]
        .trim();
      if (!mediaId) return '';
      try {
        const abs = new URL(
          resolveApiUrl(`/api/media/${encodeURIComponent(mediaId)}`),
          window.location.origin
        ).href;
        return abs.startsWith('https://') ? abs : '';
      } catch {
        return '';
      }
    }
    try {
      const candidate = clean.startsWith('/') ? resolveApiUrl(clean) : clean;
      const abs = new URL(candidate, window.location.origin).href;
      return abs.startsWith('https://') ? abs : '';
    } catch {
      return '';
    }
  };

  const serializeTrackForAndroidBridge = (item: Track, resolvedAudioOverride?: string) => {
    const primaryAudio = resolvedAudioOverride || toAbsoluteHttpsForAndroid(item.audioUrl);
    const processedAudio = toAbsoluteHttpsForAndroid(item.processedAudioUrl);
    const originalAudio = toAbsoluteHttpsForAndroid(item.originalAudioUrl);
    const fallbackAudio = primaryAudio || processedAudio || originalAudio;
    return {
      id: item.id,
      title: item.title,
      artistName: item.artistName,
      featuring: item.featuring || '',
      album: item.album || '',
      coverUrl: toAbsoluteHttpsForAndroid(item.coverUrl),
      originalCoverUrl: toAbsoluteHttpsForAndroid(item.originalCoverUrl),
      processedCoverUrl: toAbsoluteHttpsForAndroid(item.processedCoverUrl),
      audioUrl: fallbackAudio,
      originalAudioUrl: originalAudio,
      processedAudioUrl: processedAudio,
      storagePath: item.storagePath || '',
      coverStoragePath: item.coverStoragePath || '',
      mediaType: item.mediaType || 'audio',
      duration: item.duration || '0:00',
    };
  };

  // Offline Mode: stores strictly the last 2 actively listened-to tracks cached by Service Worker (MRU/LRU)
  const [offlineTracks, setOfflineTracks] = useState<any[]>(() => {
    try {
      const raw = localStorage.getItem('kamweflex_offline_recent_tracks');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 2) : [];
    } catch {
      return [];
    }
  });

  // Real user-downloaded track IDs (persisted locally whenever downloadTrack runs)
  const [downloadedTrackIds, setDownloadedTrackIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('kfx_downloaded_track_ids_v1');
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });

  // Per-track download lock state to block duplicate concurrent download clicks & double charges
  const downloadLocksRef = useRef<Set<string>>(new Set());
  const [downloadingTrackIds, setDownloadingTrackIds] = useState<Record<string, boolean>>({});

  // Verified genuine active playback tracker (ignores pauses, buffering stalls, timeline seeks, and invalid durations)
  type VerifiedPlaybackEntryLocal = {
    verifiedPlayedSec: number;
    durationSec: number;
    unlocked25: boolean;
  };
  const [verifiedPlaybackMap, setVerifiedPlaybackMap] = useState<
    Record<string, VerifiedPlaybackEntryLocal>
  >({});
  const verifiedPlaybackMapRef = useRef<Record<string, VerifiedPlaybackEntryLocal>>({});
  verifiedPlaybackMapRef.current = verifiedPlaybackMap;

  const audioActiveWatchRef = useRef<{
    trackId: string;
    lastPosSec: number;
    lastWallMs: number;
    unsyncedDeltaSec: number;
    lastSyncWallMs: number;
    sessionPlayedSec: number;
    cachedSessionTrackId: string;
    sessionMeta: {
      offlineItem: {
        id: string;
        title: string;
        artistName: string;
        album: string;
        genre: string;
        audioUrl: string;
        coverUrl: string;
        playedAt: number;
      };
      swAudioUrl: string;
    } | null;
  }>({
    trackId: '',
    lastPosSec: 0,
    lastWallMs: 0,
    unsyncedDeltaSec: 0,
    lastSyncWallMs: 0,
    sessionPlayedSec: 0,
    cachedSessionTrackId: '',
    sessionMeta: null,
  });

  const videoActiveWatchRef = useRef<{
    trackId: string;
    lastPosSec: number;
    lastWallMs: number;
    unsyncedDeltaSec: number;
    lastSyncWallMs: number;
  }>({
    trackId: '',
    lastPosSec: 0,
    lastWallMs: 0,
    unsyncedDeltaSec: 0,
    lastSyncWallMs: 0,
  });

  useEffect(() => {
    const handleSwMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === 'KAMWEFLEX_OFFLINE_TRACKS_SYNCED' && Array.isArray(e.data.tracks)) {
        const capped = e.data.tracks.slice(0, 2);
        setOfflineTracks(capped);
        try {
          localStorage.setItem('kamweflex_offline_recent_tracks', JSON.stringify(capped));
        } catch {
          // ignore quota error
        }
      }
    };
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
      return () => {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      };
    }
  }, []);

  // Dedicated Video Player State (separate from MP3 audio player, auto-pauses audio when video starts)
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const [currentVideo, setCurrentVideo] = useState<Track | null>(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [videoCurrentTime, setVideoCurrentTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoExpanded, setVideoExpanded] = useState(true);
  const activeVideoSessionKeyRef = useRef<string>('');

  // Private 1-on-1 Call & Chat State
  const [myWsClientId, setMyWsClientId] = useState<string>('');
  const myWsClientIdRef = useRef<string>('');
  const [privateSyncChats, setPrivateSyncChats] = useState<SyncPrivateChatMessage[]>([]);
  const [privateChatPeer, setPrivateChatPeer] = useState<PrivateChatPeerTarget | null>(
    initialNav.privateChatPeer
  );
  const privateChatPeerRef = useRef<PrivateChatPeerTarget | null>(initialNav.privateChatPeer);
  const activePageRef = useRef<ActivePageView>(initialNav.activePage);
  const [privateCallSession, setPrivateCallSession] = useState<SyncPrivateCallSession>({
    status: 'idle',
    roomId: 'global',
    callId: '',
    peerClientId: '',
    peerUserId: '',
    peerName: '',
    mode: 'video',
  });
  const privateCallSessionRef = useRef<SyncPrivateCallSession>(privateCallSession);
  const [localPrivateStream, setLocalPrivateStream] = useState<MediaStream | null>(null);
  const localPrivateStreamRef = useRef<MediaStream | null>(null);
  const [remotePrivateStream, setRemotePrivateStream] = useState<MediaStream | null>(null);
  const [privateMicMuted, setPrivateMicMuted] = useState<boolean>(false);
  const [privateCameraOff, setPrivateCameraOff] = useState<boolean>(false);
  const privatePeerConnRef = useRef<RTCPeerConnection | null>(null);
  const pendingPrivateIceRef = useRef<RTCIceCandidateInit[]>([]);
  const [liveBroadcasts, setLiveBroadcasts] = useState<LiveBroadcastSession[]>(() =>
    filterActiveLiveBroadcasts(loadCachedLiveBroadcastList(CACHED_LIVE_BROADCASTS_KEY))
  );
  const [inactiveLiveBroadcasts, setInactiveLiveBroadcasts] = useState<LiveBroadcastSession[]>(() =>
    loadCachedLiveBroadcastList(CACHED_RECENT_LIVES_KEY)
  );
  const [activeLiveBroadcast, setActiveLiveBroadcast] = useState<LiveBroadcastSession | null>(null);
  const activeLiveBroadcastRef = useRef<LiveBroadcastSession | null>(null);
  const [isBroadcastingLive, setIsBroadcastingLive] = useState<boolean>(false);
  const isBroadcastingLiveRef = useRef<boolean>(false);
  const [broadcastConnectionStatus, setBroadcastConnectionStatus] =
    useState<LiveBroadcastConnectionStatus>('idle');
  const [localBroadcastStream, setLocalBroadcastStream] = useState<MediaStream | null>(null);
  const localBroadcastStreamRef = useRef<MediaStream | null>(null);
  const [remoteBroadcastStream, setRemoteBroadcastStream] = useState<MediaStream | null>(null);
  const [remoteBroadcastStreams, setRemoteBroadcastStreams] = useState<Record<string, MediaStream>>({});
  const remoteBroadcastStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const [liveStageGuests, setLiveStageGuests] = useState<LiveStageGuestRecord[]>([]);
  const liveStageGuestsRef = useRef<LiveStageGuestRecord[]>([]);
  liveStageGuestsRef.current = liveStageGuests;
  const [liveSongRequests, setLiveSongRequests] = useState<LiveSongRequestRecord[]>([]);
  const [liveChallenges, setLiveChallenges] = useState<LiveMusicChallengeSummaryRecord[]>([]);
  const [isLiveKitTransportActive, setIsLiveKitTransportActive] = useState<boolean>(false);
  const [broadcastQuality, setBroadcastQuality] = useState<LiveBroadcastQualityMetrics>({
    tier: 'hd',
    bitrateKbps: 1200,
    packetLossPct: 0,
    rttMs: 25,
    frameRate: 30,
  });
  const [broadcastDurationSec, setBroadcastDurationSec] = useState<number>(0);
  const [broadcastMicMuted, setBroadcastMicMuted] = useState<boolean>(false);
  const [broadcastCameraOff, setBroadcastCameraOff] = useState<boolean>(false);
  const [broadcastFacingMode, setBroadcastFacingMode] = useState<'user' | 'environment'>('user');
  const [broadcastComments, setBroadcastComments] = useState<LiveBroadcastComment[]>([]);
  const broadcastCommentsRef = useRef<LiveBroadcastComment[]>([]);
  broadcastCommentsRef.current = broadcastComments;
  const [broadcastViewers, setBroadcastViewers] = useState<LiveBroadcastViewer[]>([]);
  const broadcastViewersRef = useRef<LiveBroadcastViewer[]>([]);
  broadcastViewersRef.current = broadcastViewers;
  const [broadcastReactions, setBroadcastReactions] = useState<LiveBroadcastReactionEvent[]>([]);
  const [lastBroadcastSummary, setLastBroadcastSummary] = useState<LiveBroadcastSummary | null>(null);
  const [broadcastReports, setBroadcastReports] = useState<BroadcastReportRecord[]>([]);
  const [pendingBroadcastId, setPendingBroadcastId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const qBcast = new URLSearchParams(window.location.search).get('broadcast');
      return qBcast && qBcast.trim() ? qBcast.trim() : null;
    } catch {
      return null;
    }
  });
  const [giftCatalog, setGiftCatalog] = useState<GiftCatalogItem[]>(KAMWEFLEX_DEFAULT_GIFTS);
  const [activeGiftCelebration, setActiveGiftCelebration] = useState<{
    id: string;
    senderName: string;
    recipientName: string;
    giftName: string;
    iconEmoji: string;
    svgKey?: string;
    coins: number;
    animationStyle: GiftAnimationStyle;
    streakCount?: number;
  } | null>(null);
  const rtcIceServersRef = useRef<RTCIceServer[]>([
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ]);
  const broadcastBroadcasterPcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const broadcastViewerPcRef = useRef<RTCPeerConnection | null>(null);
  const broadcastMultiPcsRef = useRef<
    Map<
      string,
      {
        pc: RTCPeerConnection;
        offerSent: boolean;
        makingOffer: boolean;
        ignoreOffer: boolean;
        remoteDescSet: boolean;
        pendingIce: RTCIceCandidateInit[];
        inboundTracks: Map<string, MediaStreamTrack>;
      }
    >
  >(new Map());
  const handledFirestoreSignalIdsRef = useRef<Set<string>>(new Set());
  const handleFirestoreRtcSignalRef = useRef<
    (broadcastId: string, signalId: string, data: Record<string, unknown>) => Promise<void>
  >(async () => {});
  const currentUserOnStage = useMemo(() => {
    const uid = currentProfile?.uid;
    if (!uid || isBroadcastingLive) return false;
    return liveStageGuests.some((g) => g.uid === uid && g.status === 'on_stage');
  }, [currentProfile?.uid, isBroadcastingLive, liveStageGuests]);
  const currentUserOnStageRef = useRef<boolean>(false);
  currentUserOnStageRef.current = currentUserOnStage;
  const liveKitBroadcastRoomRef = useRef<LiveKitRoom | null>(null);
  const liveKitBroadcastActiveRef = useRef<boolean>(false);
  const liveKitSessionEpochRef = useRef<number>(0);
  const pendingBroadcastIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const broadcastSignalCursorRef = useRef<number>(0);
  const giftCelebrationTimerRef = useRef<number | null>(null);
  const lastGiftStreakRef = useRef<{ key: string; atMs: number; count: number }>({
    key: '',
    atMs: 0,
    count: 0,
  });
  const seenBroadcastEventIdsRef = useRef<Set<string>>(new Set());
  const sendingGiftInFlightRef = useRef<boolean>(false);
  const handleBroadcastRealtimeEventRef = useRef<(type: string, payload: any) => void>(() => {});
  const serverBroadcastViewersRef = useRef<LiveBroadcastViewer[]>([]);
  const firestoreBroadcastViewersRef = useRef<LiveBroadcastViewer[]>([]);
  const joinedViewerMetaRef = useRef<{ broadcastId: string; joinedAtMs: number } | null>(null);
  // Local tombstones prevent stale Firestore snapshots or delayed API caches from resurrecting ended broadcasts
  const endedBroadcastTombstonesRef = useRef<Map<string, number>>(new Map());
  const endingBroadcastIdsRef = useRef<Set<string>>(new Set());
  const latestAuthTokenRef = useRef<string>('');
  const toastTimerRef = useRef<number | null>(null);

  // User Push & In-App Notification State
  const [userNotificationsRaw, setUserNotificationsRaw] = useState<UserNotificationItem[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(() => loadReadNotificationIds());
  const [dismissedNotifIds, setDismissedNotifIds] = useState<Set<string>>(() =>
    loadDismissedNotificationIds()
  );
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(() =>
    loadNotificationPreferences()
  );
  const notificationPrefsRef = useRef<NotificationPreferences>(notificationPrefs);
  const [pushPermissionState, setPushPermissionState] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined') return 'unsupported';
    try {
      if (window.localStorage.getItem('kamweflex_android_fcm_token')) return 'granted';
    } catch {
      // ignore storage access failure
    }
    if (isAndroidWebViewRuntime()) return 'default';
    if (!('Notification' in window)) return 'unsupported';
    return window.Notification.permission;
  });

  const [toastPopupSettings, setToastPopupSettings] = useState<ToastPopupSettings>(() =>
    loadCachedToastPopupSettings()
  );
  const toastPopupSettingsRef = useRef<ToastPopupSettings>(toastPopupSettings);
  const [karaokeAiConfig, setKaraokeAiConfig] = useState<KaraokeAiSyncSettings>(
    DEFAULT_KARAOKE_AI_CONFIG
  );
  const [songLyricsMap, setSongLyricsMap] = useState<Record<string, SongLyricsRecord>>(
    () => readStaleCacheFallback<Record<string, SongLyricsRecord>>(PUBLISHED_LYRICS_TTL_KEY) || {}
  );

  const pushToast = useCallback(
    (
      message: string,
      tone: ToastNotice['tone'] = 'info',
      options?: PushToastOptions
    ) => {
      const cleanMessage = sanitizeKamweflexText(message);
      if (!cleanMessage) return;
      const currentToastCfg = toastPopupSettingsRef.current;
      const gate = evaluateToastPopupGate(currentToastCfg, cleanMessage, tone, options);
      if (!gate.allowed) return;

      if (currentToastCfg.soundEnabled) {
        playToastPopupSound(gate.priority, tone);
      }

      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => {
        const deduped = prev.filter((item) => item.message !== cleanMessage);
        return [
          ...deduped.slice(-2),
          {
            id,
            message: cleanMessage,
            tone,
            activityKey: gate.activityKey,
            priority: gate.priority,
            targetPage: gate.targetPage,
            targetTrackId: gate.targetTrackId ?? options?.targetTrackId,
          },
        ];
      });
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, gate.durationMs);
    },
    []
  );
  const pushToastRef = useRef(pushToast);
  pushToastRef.current = pushToast;

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Centralized External API Error Boundary & Diagnostic Tracking
  const [apiDiagnosticsReport, setApiDiagnosticsReport] = useState<ApiDiagnosticsReport | null>(
    null
  );
  const [recentApiErrors, setRecentApiErrors] = useState<ExternalApiErrorRecord[]>(() =>
    getRecentExternalApiErrors()
  );
  const apiToastCooldownRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    return registerExternalApiErrorHandler((record, ctx) => {
      setRecentApiErrors(getRecentExternalApiErrors());
      if (!ctx.notifyUser) return;

      const cooldownKey = `${record.service}:${record.errorCode}`;
      const now = Date.now();
      const prevAt = apiToastCooldownRef.current.get(cooldownKey) || 0;
      if (now - prevAt < ctx.toastCooldownMs) return;
      apiToastCooldownRef.current.set(cooldownKey, now);

      if (apiToastCooldownRef.current.size > 80) {
        for (const [k, ts] of apiToastCooldownRef.current.entries()) {
          if (now - ts > 300_000) {
            apiToastCooldownRef.current.delete(k);
          }
        }
      }

      const toastMsg = buildNonIntrusiveApiToastMessage(
        record,
        ctx.operationLabel,
        ctx.userErrorMessage
      );
      pushToast(toastMsg, ctx.toastTone, {
        dedupeKey: `api_err_${record.service}_${record.errorCode}`,
        priority: 'normal',
      });
    });
  }, [pushToast]);

  const callExternalApi = useCallback(
    <T = unknown,>(
      url: string,
      options: ExternalApiCallOptions
    ): Promise<ExternalApiCallResult<T>> => {
      return executeExternalApiCall<T>(url, options);
    },
    []
  );

  const runPlatformApiDiagnostics = useCallback(
    async (options?: { forceFirebaseRecheck?: boolean; quiet?: boolean }) => {
      const report = await runApiDiagnostics(options);
      setApiDiagnosticsReport(report);
      return report;
    },
    []
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    let timerId: number | null = null;
    let idleId: number | null = null;

    const scheduleCheck = () => {
      if (cancelled) return;
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        const win = window as Window & {
          requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
          cancelIdleCallback?: (id: number) => void;
        };
        if (typeof win.requestIdleCallback === 'function') {
          idleId = win.requestIdleCallback(
            () => {
              if (!cancelled) void runPlatformApiDiagnostics({ quiet: !import.meta.env.DEV });
            },
            { timeout: 2500 }
          );
        } else {
          void runPlatformApiDiagnostics({ quiet: !import.meta.env.DEV });
        }
      }, 5000);
    };

    if (document.readyState === 'complete') {
      scheduleCheck();
    } else {
      window.addEventListener('load', scheduleCheck, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', scheduleCheck);
      if (timerId !== null) window.clearTimeout(timerId);
      const win = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
    };
  }, [runPlatformApiDiagnostics]);

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const confirmResolverRef = useRef<((confirmed: boolean) => void) | null>(null);

  const requestConfirmation = useCallback((options: ConfirmDialogOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      if (confirmResolverRef.current) {
        confirmResolverRef.current(false);
      }
      confirmResolverRef.current = resolve;
      setConfirmDialog({
        id: `cfm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: options.title,
        message: options.message,
        confirmLabel: options.confirmLabel || 'Yes, Delete',
        cancelLabel: options.cancelLabel || 'Cancel',
        tone: options.tone || 'danger',
      });
    });
  }, []);

  const resolveConfirmation = useCallback((confirmed: boolean) => {
    const resolver = confirmResolverRef.current;
    confirmResolverRef.current = null;
    setConfirmDialog(null);
    if (resolver) {
      resolver(confirmed);
    }
  }, []);

  const isSuperAdmin = useMemo(() => {
    return Boolean(
      firebaseUser &&
        firebaseUser.emailVerified === true &&
        firebaseUser.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()
    );
  }, [firebaseUser]);

  const isAdmin = useMemo(() => {
    return Boolean(
      isSuperAdmin ||
        myAdminRecord ||
        currentProfile?.role === 'admin' ||
        (currentProfile?.assignedAdminScopes && currentProfile.assignedAdminScopes.length > 0)
    );
  }, [isSuperAdmin, myAdminRecord, currentProfile]);

  const currentProfileRef = useRef<UserPublicProfile | null>(null);
  const isAdminRef = useRef<boolean>(false);
  const profileAutoHealAttemptedRef = useRef<Set<string>>(new Set());
  const currentTrackRef = useRef<Track | null>(null);
  const isPlayingRef = useRef<boolean>(false);
  const currentVideoRef = useRef<Track | null>(null);
  const isVideoPlayingRef = useRef<boolean>(false);
  const playerDismissedRef = useRef<boolean>(false);
  const tracksRef = useRef<Track[]>([]);

  useEffect(() => {
    currentProfileRef.current = currentProfile;
    isAdminRef.current = isAdmin;
    privateCallSessionRef.current = privateCallSession;
    privateChatPeerRef.current = privateChatPeer;
    activePageRef.current = activePage;
    notificationPrefsRef.current = notificationPrefs;
    toastPopupSettingsRef.current = toastPopupSettings;
    currentTrackRef.current = currentTrack;
    isPlayingRef.current = isPlaying;
    currentVideoRef.current = currentVideo;
    isVideoPlayingRef.current = isVideoPlaying;
    playQueueRef.current = playQueue;
    shuffleEnabledRef.current = shuffleEnabled;
    repeatModeRef.current = repeatMode;
  }, [
    currentProfile,
    isAdmin,
    privateCallSession,
    privateChatPeer,
    activePage,
    notificationPrefs,
    toastPopupSettings,
    currentTrack,
    isPlaying,
    currentVideo,
    isVideoPlaying,
    playQueue,
    shuffleEnabled,
    repeatMode,
  ]);

  const refreshServerTime = useCallback(async (): Promise<number> => {
    const t0 = Date.now();
    const res = await callExternalApi<{ serverNowMs?: number }>('/api/live-rooms/sessions', {
      service: 'analytics',
      operationLabel: 'Server clock synchronization',
      fetchInit: { cache: 'no-store' },
      timeoutMs: 10_000,
      retries: 0,
      notifyOnError: false,
      suppressConsoleError: true,
      toastTone: 'warning',
      toastCooldownMs: 120_000,
    });
    if (res.ok && res.data) {
      const t1 = Date.now();
      const rttHalf = Math.round((t1 - t0) / 2);
      const srvMs = Number(res.data?.serverNowMs);
      if (Number.isFinite(srvMs) && srvMs > 0) {
        serverTimeOffsetMsRef.current = srvMs + rttHalf - t1;
        const calibrated = Date.now() + serverTimeOffsetMsRef.current;
        setServerClockTick(calibrated);
        return calibrated;
      }
    }
    const est = Date.now() + serverTimeOffsetMsRef.current;
    setServerClockTick(est);
    return est;
  }, [callExternalApi]);

  const getServerNowMs = useCallback(() => {
    return Date.now() + serverTimeOffsetMsRef.current;
  }, []);

  useEffect(() => {
    const bootTimer = window.setTimeout(() => {
      void refreshServerTime();
    }, 600);
    const id = window.setInterval(() => {
      setServerClockTick(Date.now() + serverTimeOffsetMsRef.current);
    }, 10_000);
    return () => {
      window.clearTimeout(bootTimer);
      window.clearInterval(id);
    };
  }, [refreshServerTime]);

  const adminScopes = useMemo(() => {
    if (isSuperAdmin) return ALL_ADMIN_SCOPES;
    if (myAdminRecord?.scopes?.length) return myAdminRecord.scopes;
    if (currentProfile?.assignedAdminScopes?.length) return currentProfile.assignedAdminScopes;
    if (isAdmin) return [AdminSectionTab.ANALYTICS];
    return [];
  }, [isSuperAdmin, myAdminRecord, currentProfile?.assignedAdminScopes, isAdmin]);

  // Active Team Admin UIDs for Zero-Cost Secure List Query ACLs (adminAclUids array-contains)
  const activeAdminAclUids = useMemo(() => {
    const validUidRe = /^[a-zA-Z0-9_-]{1,128}$/;
    const set = new Set<string>();
    for (const adm of teamAdmins) {
      if (adm.uid && validUidRe.test(adm.uid)) set.add(adm.uid);
    }
    for (const u of cloudUsers) {
      if (
        u.uid &&
        validUidRe.test(u.uid) &&
        (u.role === 'admin' || (u.assignedAdminScopes && u.assignedAdminScopes.length > 0))
      ) {
        set.add(u.uid);
      }
    }
    if (isAdmin && currentProfile?.uid && validUidRe.test(currentProfile.uid)) {
      set.add(currentProfile.uid);
    }
    return Array.from(set).slice(0, 20);
  }, [teamAdmins, cloudUsers, isAdmin, currentProfile?.uid]);

  // Live Firestore tracks (strictly production user-generated music & video releases)
  const tracks = useMemo(() => {
    const map = new Map<string, Track>();
    for (const ct of cloudTracks) {
      if (!ct || !ct.id) continue;
      // Reversible quarantine: exclude confirmed development test uploads
      if (
        ct.id === 'track_1793295524457_od19v' ||
        ct.id.startsWith('seed-') ||
        ct.id.startsWith('track-calm-down') ||
        ct.title?.toLowerCase().trim() === 'test video'
      ) {
        continue;
      }
      map.set(ct.id, ct);
    }
    return Array.from(map.values()).sort((a, b) => {
      return (a.rank || 999) - (b.rank || 999);
    });
  }, [cloudTracks]);
  tracksRef.current = tracks;

  const users = useMemo(() => {
    const map = new Map<string, UserPublicProfile>();
    for (const cu of cloudUsers) {
      map.set(cu.uid, cu);
    }
    if (currentProfile) {
      map.set(currentProfile.uid, currentProfile);
    }
    return Array.from(map.values()).sort((a, b) => (a.rank || 999) - (b.rank || 999));
  }, [cloudUsers, currentProfile]);

  const transactions = useMemo(() => {
    const map = new Map<string, TransactionRecord>();
    for (const tx of cloudTransactions) {
      map.set(tx.id, tx);
    }
    return Array.from(map.values()).sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a));
  }, [cloudTransactions]);

  const verificationRequests = useMemo(() => {
    const map = new Map<string, VerificationRequest>();
    for (const vr of cloudVerifications) {
      map.set(vr.id, vr);
    }
    return Array.from(map.values()).sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a));
  }, [cloudVerifications]);

  const mediaRepairRequests = useMemo(() => {
    const formatEpochLabel = (raw: unknown): string => {
      if (!raw) return 'Just now';
      if (typeof raw === 'number' && raw > 0) {
        return new Date(raw).toLocaleString();
      }
      const maybeTs = raw as { toMillis?: () => number; seconds?: number };
      if (typeof maybeTs?.toMillis === 'function') {
        return new Date(maybeTs.toMillis()).toLocaleString();
      }
      if (typeof maybeTs?.seconds === 'number') {
        return new Date(maybeTs.seconds * 1000).toLocaleString();
      }
      return 'Recently';
    };

    const map = new Map<string, MediaRepairRequest>();
    for (const mr of cloudRepairRequests) {
      map.set(mr.id, {
        ...mr,
        createdAtLabel: mr.createdAtLabel || formatEpochLabel(mr.createdAt),
        reviewedAtLabel: mr.reviewedAtLabel || (mr.reviewedBy ? formatEpochLabel(mr.updatedAt) : undefined),
      });
    }
    return Array.from(map.values()).sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a));
  }, [cloudRepairRequests]);

  const messages = useMemo(() => {
    const map = new Map<string, DirectMessage>();
    for (const m of cloudMessages) {
      map.set(m.id, m);
    }
    return Array.from(map.values()).sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a));
  }, [cloudMessages]);

  const alerts = useMemo(() => {
    const map = new Map<string, AdminAlert>();
    for (const ca of cloudAlerts) {
      map.set(ca.id, ca);
    }
    return Array.from(map.values()).sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a));
  }, [cloudAlerts]);

  const auditLogs = useMemo(() => {
    const map = new Map<string, AuditLogEntry>();
    for (const cl of cloudAuditLogs) {
      map.set(cl.id, cl);
    }
    return Array.from(map.values()).sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a));
  }, [cloudAuditLogs]);

  // Track device / OS prefers-color-scheme in real time so System Auto reacts immediately on phones & desktops
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const syncOsTheme = () => {
      setSystemPrefersDark(mql.matches);
    };
    syncOsTheme();
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', syncOsTheme);
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(syncOsTheme);
    }
    window.addEventListener('focus', syncOsTheme);
    document.addEventListener('visibilitychange', syncOsTheme);
    return () => {
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', syncOsTheme);
      } else if (typeof mql.removeListener === 'function') {
        mql.removeListener(syncOsTheme);
      }
      window.removeEventListener('focus', syncOsTheme);
      document.removeEventListener('visibilitychange', syncOsTheme);
    };
  }, []);

  // Automatic Time-Based Schedule Window: 6:00 AM - 5:59 PM -> 'light', 6:00 PM - 5:59 AM -> 'dark'
  const computeScheduledColorMode = useCallback((): 'dark' | 'light' => {
    const hour = new Date().getHours();
    return hour >= 6 && hour < 18 ? 'light' : 'dark';
  }, []);

  const [scheduledColorMode, setScheduledColorMode] = useState<'dark' | 'light'>(() => {
    const hour = new Date().getHours();
    return hour >= 6 && hour < 18 ? 'light' : 'dark';
  });

  // Allow user manual quick toggle while scheduled mode is active until the next 6AM/6PM boundary
  const [manualScheduleOverride, setManualScheduleOverride] = useState<{
    mode: 'dark' | 'light';
    scheduledWindow: 'dark' | 'light';
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncSchedule = () => {
      const nextWin = computeScheduledColorMode();
      setScheduledColorMode((prev) => (prev === nextWin ? prev : nextWin));
    };
    syncSchedule();
    const timer = window.setInterval(syncSchedule, 30_000);
    window.addEventListener('focus', syncSchedule);
    document.addEventListener('visibilitychange', syncSchedule);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', syncSchedule);
      document.removeEventListener('visibilitychange', syncSchedule);
    };
  }, [computeScheduledColorMode]);

  // Clear manual override automatically when the 6:00 AM or 6:00 PM schedule boundary crosses
  useEffect(() => {
    setManualScheduleOverride((prev) =>
      prev && prev.scheduledWindow !== scheduledColorMode ? null : prev
    );
  }, [scheduledColorMode]);

  // Effective Dark / Light mode calculation
  const effectiveColorMode: 'dark' | 'light' = useMemo(() => {
    if (themeSettings.autoScheduleEnabled) {
      if (
        manualScheduleOverride &&
        manualScheduleOverride.scheduledWindow === scheduledColorMode
      ) {
        return manualScheduleOverride.mode;
      }
      return scheduledColorMode;
    }
    if (themeSettings.colorMode === 'dark') return 'dark';
    if (themeSettings.colorMode === 'light') return 'light';
    return systemPrefersDark ? 'dark' : 'light';
  }, [
    themeSettings.autoScheduleEnabled,
    themeSettings.colorMode,
    scheduledColorMode,
    manualScheduleOverride,
    systemPrefersDark,
  ]);

  // Apply real-time Theme & Branding CSS variables + custom CSS injection to DOM
  useEffect(() => {
    const root = document.documentElement;
    if (effectiveColorMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const activeBg =
      effectiveColorMode === 'dark' ? themeSettings.darkBgColor : themeSettings.lightBgColor;
    const activeSurface =
      effectiveColorMode === 'dark' ? themeSettings.darkCardSurface : themeSettings.lightCardSurface;
    const activeBorder =
      effectiveColorMode === 'dark'
        ? themeSettings.borderColor || '#282828'
        : '#E4E4E7';
    const activeMuted =
      effectiveColorMode === 'dark'
        ? themeSettings.mutedSurface || '#242424'
        : '#EAEAEA';
    const activeTextMuted =
      effectiveColorMode === 'dark' ? '#B3B3B3' : '#4B5563';

    root.style.setProperty('--kfx-primary', themeSettings.primaryAccent || '#1DB954');
    root.style.setProperty('--kfx-secondary', themeSettings.secondaryAccent || '#1ED760');
    root.style.setProperty('--kfx-highlight', themeSettings.highlightAccent || '#FFD000');
    root.style.setProperty('--kfx-warm', themeSettings.warmAccent || '#FFA42B');
    root.style.setProperty('--kfx-bg', activeBg);
    root.style.setProperty('--kfx-surface', activeSurface);
    root.style.setProperty('--kfx-border', activeBorder);
    root.style.setProperty('--kfx-muted', activeMuted);
    root.style.setProperty('--kfx-text-muted', activeTextMuted);
    root.style.setProperty('--kfx-font', `'${themeSettings.primaryFontFamily}', sans-serif`);

    if (themeSettings.globalTextScale === 'compact') {
      root.style.fontSize = '14.5px';
    } else if (themeSettings.globalTextScale === 'large') {
      root.style.fontSize = '17px';
    } else {
      root.style.fontSize = '16px';
    }

    let styleTag = document.getElementById('kfx-custom-live-css') as HTMLStyleElement | null;
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = 'kfx-custom-live-css';
      document.head.appendChild(styleTag);
    }
    styleTag.textContent = themeSettings.customCssRules || '';
  }, [themeSettings, effectiveColorMode]);

  // Real-time Cross-Tab BroadcastChannel & Cache Invalidation (Firestore onSnapshot handles cloud sync)
  const emitWs = useCallback((type: string, payload: unknown) => {
    if (type === 'platform:event' && payload && typeof payload === 'object') {
      const kind = String((payload as { kind?: unknown }).kind || '');
      if (
        kind === 'theme_synced' ||
        kind === 'master_controls_synced' ||
        kind === 'coin_economy_synced' ||
        kind === 'karaoke_ai_config_synced'
      ) {
        invalidateTtlCache(SETTINGS_BUNDLE_TTL_KEY);
      } else if (kind === 'toast_popup_config_synced') {
        invalidateTtlCache(TOAST_CFG_TTL_KEY);
      } else if (kind === 'song_lyrics_updated') {
        invalidateTtlCache(PUBLISHED_LYRICS_TTL_KEY);
      } else if (
        kind === 'track_uploaded' ||
        kind === 'track_moderated' ||
        kind === 'media_repair_reviewed'
      ) {
        invalidateTtlCache(TRACKS_FRESH_TTL_KEY);
      }
    }

    try {
      wsBroadcastChannelRef.current?.postMessage({ type, payload });
    } catch {
      // BroadcastChannel unsupported or closed
    }

    try {
      const sock = wsRef.current;
      if (sock && sock.readyState === WebSocket.OPEN) {
        sock.send(JSON.stringify({ type, payload }));
      }
    } catch {
      // Optional Express /ws send fallback ignored
    }
  }, []);

  const cleanupPrivateSyncCall = useCallback(() => {
    pendingPrivateIceRef.current = [];
    if (privatePeerConnRef.current) {
      try {
        privatePeerConnRef.current.close();
      } catch {
        // ignore
      }
      privatePeerConnRef.current = null;
    }
    if (localPrivateStreamRef.current) {
      localPrivateStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      localPrivateStreamRef.current = null;
    }
    setLocalPrivateStream(null);
    setRemotePrivateStream(null);
    setPrivateMicMuted(false);
    setPrivateCameraOff(false);
    setPrivateCallSession({
      status: 'idle',
      roomId: 'global',
      callId: '',
      peerClientId: '',
      peerUserId: '',
      peerName: '',
      mode: 'video',
    });
  }, []);

  const triggerGiftCelebration = useCallback(
    (payload: {
      id?: string;
      senderName: string;
      recipientName: string;
      giftName: string;
      iconEmoji: string;
      svgKey?: string;
      coins: number;
      animationStyle?: GiftAnimationStyle;
    }) => {
      if (giftCelebrationTimerRef.current) {
        window.clearTimeout(giftCelebrationTimerRef.current);
      }
      const now = Date.now();
      const streakKey = `${payload.senderName}::${payload.giftName}`;
      const isStreak =
        lastGiftStreakRef.current.key === streakKey && now - lastGiftStreakRef.current.atMs < 4600;
      const nextStreakCount = isStreak ? lastGiftStreakRef.current.count + 1 : 1;
      lastGiftStreakRef.current = { key: streakKey, atMs: now, count: nextStreakCount };

      setActiveGiftCelebration({
        id: payload.id || `gburst_${now}`,
        senderName: payload.senderName,
        recipientName: payload.recipientName,
        giftName: payload.giftName,
        iconEmoji: payload.iconEmoji || '🎁',
        svgKey: payload.svgKey || resolveGiftVisualKey(undefined, payload.giftName),
        coins: payload.coins,
        animationStyle: payload.animationStyle || 'sparkle',
        streakCount: nextStreakCount > 1 ? nextStreakCount : undefined,
      });
      const displayDurationMs = payload.coins > 300 ? 4600 : 3400;
      giftCelebrationTimerRef.current = window.setTimeout(() => {
        setActiveGiftCelebration(null);
      }, displayDurationMs);
    },
    []
  );

  // Fetch STUN / TURN ICE servers for reliable cross-network WebRTC live streaming
  useEffect(() => {
    let cancelled = false;
    void fetch(resolveApiUrl('/api/live-rooms/ice-servers'), { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          rtcIceServersRef.current = data.iceServers as RTCIceServer[];
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const sendBroadcastSignal = useCallback(
    async (
      broadcastId: string,
      targetClientId: string,
      targetUserId: string | undefined,
      signal: unknown
    ) => {
      const fromClientId = myWsClientIdRef.current || currentProfileRef.current?.uid || '';
      emitWs('live:broadcast-webrtc-signal', {
        broadcastId,
        targetClientId,
        targetUserId,
        fromClientId,
        signal,
      });
      try {
        const headers = await getFirebaseAuthHeaders();
        await fetch(resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(broadcastId)}/signal`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            fromClientId,
            targetClientId,
            targetUserId,
            signal,
          }),
        });
      } catch {
        // WS/BroadcastChannel delivery already attempted
      }
    },
    [emitWs]
  );

  const syncRemoteBroadcastStreamsState = useCallback((hostArtistId?: string) => {
    const nextRecord: Record<string, MediaStream> = {};
    const combinedTracks: MediaStreamTrack[] = [];
    const targetHostId = hostArtistId || activeLiveBroadcastRef.current?.artistId || '';

    for (const [uid, stream] of remoteBroadcastStreamsRef.current.entries()) {
      const liveTracks = stream.getTracks().filter((t) => t.readyState !== 'ended');
      if (liveTracks.length > 0) {
        nextRecord[uid] = stream;
      }
    }

    if (targetHostId && nextRecord[targetHostId]) {
      nextRecord[targetHostId].getTracks().forEach((t) => combinedTracks.push(t));
    }
    for (const [uid, stream] of Object.entries(nextRecord)) {
      if (uid === targetHostId) continue;
      stream.getTracks().forEach((t) => {
        if (!combinedTracks.includes(t)) combinedTracks.push(t);
      });
    }

    setRemoteBroadcastStreams(nextRecord);
    setRemoteBroadcastStream(combinedTracks.length > 0 ? new MediaStream(combinedTracks) : null);
  }, []);

  const cleanupLiveBroadcastResources = useCallback(
    (stopLocalTracks = true) => {
      liveKitSessionEpochRef.current += 1;
      liveKitBroadcastActiveRef.current = false;
      setIsLiveKitTransportActive(false);
      if (liveKitBroadcastRoomRef.current) {
        try {
          void liveKitBroadcastRoomRef.current.disconnect(true);
        } catch {
          // ignore
        }
        liveKitBroadcastRoomRef.current = null;
      }

      broadcastBroadcasterPcsRef.current.forEach((pc) => {
        try {
          pc.close();
        } catch {
          // ignore
        }
      });
      broadcastBroadcasterPcsRef.current.clear();

      broadcastMultiPcsRef.current.forEach((entry) => {
        try {
          entry.pc.close();
        } catch {
          // ignore
        }
      });
      broadcastMultiPcsRef.current.clear();
      handledFirestoreSignalIdsRef.current.clear();

      if (broadcastViewerPcRef.current) {
        try {
          broadcastViewerPcRef.current.close();
        } catch {
          // ignore
        }
        broadcastViewerPcRef.current = null;
      }

      pendingBroadcastIceRef.current.clear();
      broadcastSignalCursorRef.current = 0;
      serverBroadcastViewersRef.current = [];
      firestoreBroadcastViewersRef.current = [];
      joinedViewerMetaRef.current = null;

      if (stopLocalTracks && localBroadcastStreamRef.current) {
        localBroadcastStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        localBroadcastStreamRef.current = null;
        setLocalBroadcastStream(null);
      }

      remoteBroadcastStreamsRef.current.clear();
      setRemoteBroadcastStreams({});
      setRemoteBroadcastStream(null);
      setLiveStageGuests([]);
      setLiveSongRequests([]);
      setLiveChallenges([]);
      activeLiveBroadcastRef.current = null;
      setActiveLiveBroadcast(null);
      isBroadcastingLiveRef.current = false;
      setIsBroadcastingLive(false);
      setBroadcastConnectionStatus('idle');
      setBroadcastDurationSec(0);
    },
    []
  );

  const connectLiveKitBroadcastRoom = useCallback(
    async (opts: {
      broadcastId: string;
      hostArtistId?: string;
      asBroadcaster: boolean;
      localStream?: MediaStream | null;
    }): Promise<boolean> => {
      const epoch = ++liveKitSessionEpochRef.current;
      try {
        const participantName = (
          currentProfileRef.current?.stageName ||
          currentProfileRef.current?.displayName ||
          firebaseUser?.displayName ||
          'Kamweflex User'
        )
          .trim()
          .slice(0, 115);

        const fetchTokenData = async () => {
          const headers = await getFirebaseAuthHeaders();
          const res = await fetch(resolveApiUrl('/api/livekit/token'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({
              broadcastId: opts.broadcastId,
              participantName,
            }),
          });
          if (!res.ok) return null;
          return res.json().catch(() => null);
        };

        let data = await fetchTokenData();
        // If a viewer was just elevated to on_stage, retry token mint once after 650ms for Firestore propagation
        if (opts.asBroadcaster && data?.enabled && !data?.canPublish) {
          await new Promise((r) => window.setTimeout(r, 650));
          if (
            liveKitSessionEpochRef.current !== epoch ||
            activeLiveBroadcastRef.current?.id !== opts.broadcastId
          ) {
            return false;
          }
          data = await fetchTokenData();
        }

        if (
          !data?.enabled ||
          !data?.token ||
          !data?.url ||
          liveKitSessionEpochRef.current !== epoch ||
          activeLiveBroadcastRef.current?.id !== opts.broadcastId
        ) {
          liveKitBroadcastActiveRef.current = false;
          setIsLiveKitTransportActive(false);
          return false;
        }

        if (liveKitBroadcastRoomRef.current) {
          try {
            await liveKitBroadcastRoomRef.current.disconnect(true);
          } catch {
            // ignore
          }
          liveKitBroadcastRoomRef.current = null;
        }

        const {
          Room: LiveKitRoomCtor,
          RoomEvent: LiveKitRoomEvent,
          Track: LiveKitTrack,
        } = await import('livekit-client');

        if (
          liveKitSessionEpochRef.current !== epoch ||
          activeLiveBroadcastRef.current?.id !== opts.broadcastId
        ) {
          return false;
        }

        const room = new LiveKitRoomCtor({
          adaptiveStream: true,
          dynacast: true,
        });

        const participantTracks = new Map<string, Map<string, MediaStreamTrack>>();

        const emitRemoteParticipantStreams = () => {
          if (
            liveKitSessionEpochRef.current !== epoch ||
            liveKitBroadcastRoomRef.current !== room
          ) {
            return;
          }
          remoteBroadcastStreamsRef.current.clear();
          let hasAnyLive = false;
          for (const [identity, trackMap] of participantTracks.entries()) {
            const tracks = Array.from(trackMap.values()).filter((t) => t.readyState !== 'ended');
            if (tracks.length > 0) {
              remoteBroadcastStreamsRef.current.set(identity, new MediaStream(tracks));
              hasAnyLive = true;
            }
          }
          syncRemoteBroadcastStreamsState(opts.hostArtistId);
          if (hasAnyLive) {
            setBroadcastConnectionStatus('connected');
          }
        };

        const addParticipantTrack = (
          identity: string,
          trackSid: string,
          mediaTrack: MediaStreamTrack | undefined
        ) => {
          if (!identity || !mediaTrack) return;
          let map = participantTracks.get(identity);
          if (!map) {
            map = new Map<string, MediaStreamTrack>();
            participantTracks.set(identity, map);
          }
          map.set(trackSid || mediaTrack.id, mediaTrack);
          emitRemoteParticipantStreams();
        };

        const removeParticipantTrack = (identity: string, trackSid: string) => {
          const map = participantTracks.get(identity);
          if (!map) return;
          map.delete(trackSid);
          if (map.size === 0) participantTracks.delete(identity);
          emitRemoteParticipantStreams();
        };

        room.on(LiveKitRoomEvent.TrackSubscribed, (track, publication, participant) => {
          addParticipantTrack(
            participant.identity,
            publication.trackSid || track.mediaStreamTrack?.id || '',
            track.mediaStreamTrack
          );
        });

        room.on(LiveKitRoomEvent.TrackUnsubscribed, (track, publication, participant) => {
          removeParticipantTrack(
            participant.identity,
            publication.trackSid || track.mediaStreamTrack?.id || ''
          );
        });

        room.on(LiveKitRoomEvent.TrackMuted, (_pub, participant) => {
          if (participant?.identity) emitRemoteParticipantStreams();
        });

        room.on(LiveKitRoomEvent.TrackUnmuted, (pub, participant) => {
          const mediaTrack = pub?.track?.mediaStreamTrack;
          if (participant?.identity && mediaTrack) {
            addParticipantTrack(
              participant.identity,
              pub.trackSid || mediaTrack.id,
              mediaTrack
            );
          } else if (participant?.identity) {
            emitRemoteParticipantStreams();
          }
        });

        room.on(LiveKitRoomEvent.ParticipantDisconnected, (participant) => {
          if (participantTracks.delete(participant.identity)) {
            emitRemoteParticipantStreams();
          }
        });

        room.on(LiveKitRoomEvent.Reconnecting, () => {
          if (liveKitBroadcastRoomRef.current === room) {
            setBroadcastConnectionStatus('reconnecting');
          }
        });

        room.on(LiveKitRoomEvent.Reconnected, () => {
          if (liveKitBroadcastRoomRef.current === room) {
            setBroadcastConnectionStatus('connected');
          }
        });

        room.on(LiveKitRoomEvent.Disconnected, () => {
          if (liveKitBroadcastRoomRef.current === room) {
            liveKitBroadcastActiveRef.current = false;
            setIsLiveKitTransportActive(false);
            liveKitBroadcastRoomRef.current = null;
            setBroadcastConnectionStatus('disconnected');
          }
        });

        await room.connect(String(data.url), String(data.token));
        if (
          liveKitSessionEpochRef.current !== epoch ||
          activeLiveBroadcastRef.current?.id !== opts.broadcastId
        ) {
          await room.disconnect(true).catch(() => {});
          return false;
        }

        liveKitBroadcastRoomRef.current = room;
        liveKitBroadcastActiveRef.current = true;
        setIsLiveKitTransportActive(true);
        broadcastBroadcasterPcsRef.current.forEach((pc) => {
          try {
            pc.close();
          } catch {
            // ignore
          }
        });
        broadcastBroadcasterPcsRef.current.clear();
        broadcastMultiPcsRef.current.forEach((entry) => {
          try {
            entry.pc.close();
          } catch {
            // ignore
          }
        });
        broadcastMultiPcsRef.current.clear();
        if (broadcastViewerPcRef.current) {
          try {
            broadcastViewerPcRef.current.close();
          } catch {
            // ignore
          }
          broadcastViewerPcRef.current = null;
        }
        pendingBroadcastIceRef.current.clear();
        setBroadcastConnectionStatus('connected');

        // Seed any already-subscribed remote participants present on initial join
        room.remoteParticipants.forEach((participant) => {
          participant.trackPublications.forEach((pub) => {
            if (pub.track?.mediaStreamTrack && pub.isSubscribed) {
              addParticipantTrack(
                participant.identity,
                pub.trackSid || pub.track.mediaStreamTrack.id,
                pub.track.mediaStreamTrack
              );
            }
          });
        });

        if (opts.asBroadcaster && opts.localStream && data.canPublish) {
          for (const mediaTrack of opts.localStream.getTracks()) {
            try {
              await room.localParticipant.publishTrack(mediaTrack, {
                source:
                  mediaTrack.kind === 'video'
                    ? LiveKitTrack.Source.Camera
                    : LiveKitTrack.Source.Microphone,
              });
            } catch (pubErr) {
              console.warn('LiveKit local track publish notice:', pubErr);
            }
          }
        }
        return true;
      } catch (lkErr) {
        liveKitBroadcastActiveRef.current = false;
        setIsLiveKitTransportActive(false);
        console.warn('LiveKit SFU connect fallback to WebRTC P2P:', lkErr);
        return false;
      }
    },
    [firebaseUser?.displayName, syncRemoteBroadcastStreamsState]
  );

  const createBroadcastOfferForViewer = useCallback(
    async (broadcastId: string, viewerClientId: string, viewerUserId?: string) => {
      const stream = localBroadcastStreamRef.current;
      if (!stream || !isBroadcastingLiveRef.current) return;

      const existing = broadcastBroadcasterPcsRef.current.get(viewerClientId);
      if (existing) {
        try {
          existing.close();
        } catch {
          // ignore
        }
      }

      const pc = new RTCPeerConnection({
        iceServers: rtcIceServersRef.current,
      });
      broadcastBroadcasterPcsRef.current.set(viewerClientId, pc);

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void sendBroadcastSignal(broadcastId, viewerClientId, viewerUserId, {
            type: 'icecandidate',
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'closed' || pc.connectionState === 'failed') {
          broadcastBroadcasterPcsRef.current.delete(viewerClientId);
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendBroadcastSignal(broadcastId, viewerClientId, viewerUserId, {
          type: 'offer',
          sdp: pc.localDescription,
        });
      } catch (err) {
        console.warn('Broadcaster WebRTC offer notice:', err);
      }
    },
    [sendBroadcastSignal]
  );

  const handleBroadcastSignalAsViewer = useCallback(
    async (
      broadcastId: string,
      fromClientId: string,
      fromUserId: string | undefined,
      signal: { type?: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }
    ) => {
      if (liveKitBroadcastActiveRef.current) return;
      const flushIce = async (key: string, pc: RTCPeerConnection) => {
        const queued = pendingBroadcastIceRef.current.get(key);
        if (!queued?.length) return;
        pendingBroadcastIceRef.current.delete(key);
        for (const cand of queued) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // ignore
          }
        }
      };

      try {
        if (isBroadcastingLiveRef.current && activeLiveBroadcastRef.current?.id === broadcastId) {
          // Broadcaster receives Answer or ICE from Viewer
          const pc = broadcastBroadcasterPcsRef.current.get(fromClientId);
          if (!pc) return;
          if (signal.type === 'answer' && signal.sdp && pc.signalingState !== 'stable') {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            await flushIce(fromClientId, pc);
          } else if (signal.type === 'icecandidate' && signal.candidate) {
            if (pc.remoteDescription?.type) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } else {
              const list = pendingBroadcastIceRef.current.get(fromClientId) || [];
              list.push(signal.candidate);
              pendingBroadcastIceRef.current.set(fromClientId, list.slice(-40));
            }
          }
          return;
        }

        // Viewer receives Offer or ICE from Broadcaster
        if (signal.type === 'offer' && signal.sdp) {
          if (broadcastViewerPcRef.current) {
            try {
              broadcastViewerPcRef.current.close();
            } catch {
              // ignore
            }
          }
          const pc = new RTCPeerConnection({
            iceServers: rtcIceServersRef.current,
          });
          broadcastViewerPcRef.current = pc;

          const inboundTracks = new Map<string, MediaStreamTrack>();
          const emitRemote = () => {
            if (broadcastViewerPcRef.current !== pc) return;
            const live = Array.from(inboundTracks.values()).filter((t) => t.readyState !== 'ended');
            if (live.length > 0) {
              setRemoteBroadcastStream(new MediaStream(live));
              setBroadcastConnectionStatus('connected');
            }
          };

          pc.ontrack = (ev) => {
            if (ev.streams?.[0]) {
              ev.streams[0].getTracks().forEach((t) => {
                inboundTracks.set(t.id, t);
                t.onunmute = emitRemote;
              });
            }
            if (ev.track) {
              inboundTracks.set(ev.track.id, ev.track);
              ev.track.onunmute = emitRemote;
            }
            emitRemote();
          };

          pc.onicecandidate = (ev) => {
            if (ev.candidate && broadcastViewerPcRef.current === pc) {
              void sendBroadcastSignal(broadcastId, fromClientId, fromUserId, {
                type: 'icecandidate',
                candidate: ev.candidate.toJSON(),
              });
            }
          };

          pc.onconnectionstatechange = () => {
            if (broadcastViewerPcRef.current !== pc) return;
            if (pc.connectionState === 'connected') {
              setBroadcastConnectionStatus('connected');
            } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'connecting') {
              setBroadcastConnectionStatus('reconnecting');
            } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
              setBroadcastConnectionStatus('disconnected');
            }
          };

          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
          await flushIce(`viewer_${broadcastId}`, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendBroadcastSignal(broadcastId, fromClientId, fromUserId, {
            type: 'answer',
            sdp: pc.localDescription,
          });
        } else if (signal.type === 'icecandidate' && signal.candidate) {
          const pc = broadcastViewerPcRef.current;
          if (pc && pc.remoteDescription?.type) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } else {
            const key = `viewer_${broadcastId}`;
            const list = pendingBroadcastIceRef.current.get(key) || [];
            list.push(signal.candidate);
            pendingBroadcastIceRef.current.set(key, list.slice(-40));
          }
        }
      } catch (err) {
        console.warn('Live broadcast WebRTC notice:', err);
      }
    },
    [sendBroadcastSignal]
  );

  const markBroadcastEndedLocally = useCallback((broadcastId: string) => {
    if (!broadcastId) return;
    const now = Date.now();
    endedBroadcastTombstonesRef.current.set(broadcastId, now);
    if (endedBroadcastTombstonesRef.current.size > 150) {
      const cutoff = now - 20 * 60_000;
      for (const [id, ts] of endedBroadcastTombstonesRef.current.entries()) {
        if (ts < cutoff) endedBroadcastTombstonesRef.current.delete(id);
      }
    }
    setLiveBroadcasts((prev) => prev.filter((b) => b.id !== broadcastId));
  }, []);

  useEffect(() => {
    handleBroadcastRealtimeEventRef.current = (type: string, payload: any) => {
      if (!type) return;
      if (type === 'live:broadcast-started' && payload?.id) {
        const s = payload as LiveBroadcastSession;
        const now = getServerNowMs();
        if (!isLiveBroadcastSessionActive(s, now, endedBroadcastTombstonesRef.current)) return;
        setLiveBroadcasts((prev) =>
          filterActiveLiveBroadcasts(
            [s, ...prev.filter((b) => b.id !== s.id)],
            now,
            endedBroadcastTombstonesRef.current
          )
        );
      } else if (type === 'live:broadcast-updated' && payload?.id) {
        const s = payload as LiveBroadcastSession;
        const now = getServerNowMs();
        if (!isLiveBroadcastSessionActive(s, now, endedBroadcastTombstonesRef.current)) {
          if (s.status === 'ended' || s.endedAtMs) {
            markBroadcastEndedLocally(s.id);
          }
          return;
        }
        setLiveBroadcasts((prev) => {
          const exists = prev.some((b) => b.id === s.id);
          const merged = exists
            ? prev.map((b) => (b.id === s.id ? { ...b, ...s } : b))
            : [s, ...prev];
          return filterActiveLiveBroadcasts(merged, now, endedBroadcastTombstonesRef.current);
        });
        if (activeLiveBroadcastRef.current?.id === s.id) {
          activeLiveBroadcastRef.current = { ...activeLiveBroadcastRef.current, ...s };
          setActiveLiveBroadcast((prev) => (prev ? { ...prev, ...s } : prev));
        }
      } else if (type === 'live:broadcast-ended') {
        const bId = String(payload?.broadcastId || payload?.id || '');
        if (!bId) return;
        markBroadcastEndedLocally(bId);
        if (activeLiveBroadcastRef.current?.id === bId) {
          const endedSnap = activeLiveBroadcastRef.current;
          const wasHost = isBroadcastingLiveRef.current;
          if (wasHost && endedSnap) {
            const elapsedSec = Math.max(1, Math.floor((Date.now() - (endedSnap.startedAtMs || Date.now())) / 1000));
            setLastBroadcastSummary({
              broadcastId: endedSnap.id,
              title: endedSnap.title,
              category: endedSnap.category,
              durationSec: elapsedSec,
              peakViewers: Math.max(endedSnap.peakViewerCount || 0, endedSnap.viewerCount || 0),
              totalGiftsCount: Number(endedSnap.giftsCount || 0),
              grossGiftsCoins: Number(endedSnap.totalGiftsCoins || 0),
              platformCommissionCoins: Number(endedSnap.platformCommissionCoins || 0),
              creatorEarnedCoins: Number(endedSnap.creatorEarnedCoins || 0),
              commissionPercent:
                Number(endedSnap.totalGiftsCoins || 0) > 0
                  ? Math.round(
                      (Number(endedSnap.platformCommissionCoins || 0) /
                        Number(endedSnap.totalGiftsCoins || 1)) *
                        100
                    )
                  : undefined,
              endedAtMs: Date.now(),
            });
          }
          cleanupLiveBroadcastResources(true);
          setBroadcastComments([]);
          setBroadcastViewers([]);
          setBroadcastReactions([]);
          pushToastRef.current(
            wasHost
              ? 'Your live broadcast session ended.'
              : 'The live artist broadcast has ended.',
            'info'
          );
        }
      } else if (type === 'live:broadcast-viewer-joined') {
        const bId = String(payload?.broadcastId || '');
        const viewerCid = String(payload?.viewerClientId || '');
        const viewerUid = payload?.viewerUserId ? String(payload.viewerUserId) : undefined;
        if (
          bId &&
          viewerCid &&
          isBroadcastingLiveRef.current &&
          activeLiveBroadcastRef.current?.id === bId &&
          !liveKitBroadcastActiveRef.current
        ) {
          void createBroadcastOfferForViewer(bId, viewerCid, viewerUid);
        }
      } else if (type === 'live:broadcast-viewer-left') {
        const viewerCid = String(payload?.viewerClientId || '');
        if (viewerCid) {
          const pc = broadcastBroadcasterPcsRef.current.get(viewerCid);
          if (pc) {
            broadcastBroadcasterPcsRef.current.delete(viewerCid);
            try {
              pc.close();
            } catch {
              // ignore
            }
          }
        }
      } else if (type === 'live:broadcast-viewers-sync' && payload?.broadcastId) {
        const bId = String(payload.broadcastId);
        if (activeLiveBroadcastRef.current?.id === bId && Array.isArray(payload.viewers)) {
          const incomingViewers = payload.viewers as LiveBroadcastViewer[];
          serverBroadcastViewersRef.current = incomingViewers;
          const merged = mergeDeduplicatedBroadcastViewers(
            firestoreBroadcastViewersRef.current,
            incomingViewers,
            activeLiveBroadcastRef.current.artistId,
            getServerNowMs()
          );
          setBroadcastViewers(merged);
          const count = typeof payload.viewerCount === 'number' ? payload.viewerCount : merged.length;
          activeLiveBroadcastRef.current = {
            ...activeLiveBroadcastRef.current,
            viewerCount: count,
          };
          setActiveLiveBroadcast((prev) =>
            prev && prev.id === bId ? { ...prev, viewerCount: count } : prev
          );
          setLiveBroadcasts((prev) =>
            prev.map((b) => (b.id === bId ? { ...b, viewerCount: count } : b))
          );
        }
      } else if (type === 'live:broadcast-webrtc-signal') {
        const bId = String(payload?.broadcastId || '');
        const fromCid = String(payload?.fromClientId || '');
        const fromUid = payload?.fromUserId ? String(payload.fromUserId) : undefined;
        if (bId && fromCid && payload?.signal) {
          void handleBroadcastSignalAsViewer(bId, fromCid, fromUid, payload.signal);
        }
      } else if (type === 'live:broadcast-quality' && payload?.metrics) {
        if (activeLiveBroadcastRef.current?.id === String(payload.broadcastId || '')) {
          setBroadcastQuality(payload.metrics as LiveBroadcastQualityMetrics);
        }
      } else if (type === 'live:broadcast-comment' && payload?.id) {
        const c = payload as LiveBroadcastComment;
        const cEventKey = `cmt:${c.id}`;
        if (seenBroadcastEventIdsRef.current.has(cEventKey)) return;
        seenBroadcastEventIdsRef.current.add(cEventKey);
        if (seenBroadcastEventIdsRef.current.size > 400) {
          seenBroadcastEventIdsRef.current.clear();
        }
        if (activeLiveBroadcastRef.current?.id === c.broadcastId) {
          setBroadcastComments((prev) =>
            prev.some((x) => x.id === c.id) ? prev : [...prev.slice(-99), c]
          );
        }
      } else if (type === 'live:broadcast-reaction' && payload?.id) {
        const r = payload as LiveBroadcastReactionEvent;
        const rEventKey = `rx:${r.id}`;
        if (seenBroadcastEventIdsRef.current.has(rEventKey)) return;
        seenBroadcastEventIdsRef.current.add(rEventKey);
        if (activeLiveBroadcastRef.current?.id === r.broadcastId) {
          setBroadcastReactions((prev) =>
            prev.some((x) => x.id === r.id) ? prev : [...prev.slice(-24), r]
          );
          window.setTimeout(() => {
            setBroadcastReactions((prev) => prev.filter((item) => item.id !== r.id));
          }, 3200);
        }
      } else if (type === 'live:broadcast-gift' && payload?.broadcastId) {
        const bId = String(payload.broadcastId);
        const giftEventId = String(payload.id || '');
        if (giftEventId) {
          const gEventKey = `gift:${giftEventId}`;
          if (seenBroadcastEventIdsRef.current.has(gEventKey)) return;
          seenBroadcastEventIdsRef.current.add(gEventKey);
        }
        if (activeLiveBroadcastRef.current?.id === bId) {
          const giftCoins = Number(payload.coins || 0);
          const commCoins = Number(payload.commissionCoins || 0);
          const netCoins = Number(payload.netCreatorCoins ?? giftCoins);
          const updater = (b: LiveBroadcastSession): LiveBroadcastSession => ({
            ...b,
            totalGiftsCoins: Number(((b.totalGiftsCoins || 0) + giftCoins).toFixed(2)),
            platformCommissionCoins: Number(((b.platformCommissionCoins || 0) + commCoins).toFixed(2)),
            creatorEarnedCoins: Number(((b.creatorEarnedCoins || 0) + netCoins).toFixed(2)),
            giftsCount: Number(b.giftsCount || 0) + 1,
            lastGiftAtMs: Date.now(),
          });
          activeLiveBroadcastRef.current = updater(activeLiveBroadcastRef.current);
          setActiveLiveBroadcast((prev) => (prev ? updater(prev) : prev));
          setLiveBroadcasts((prev) => prev.map((b) => (b.id === bId ? updater(b) : b)));
          const giftFeedComment: LiveBroadcastComment = {
            id: giftEventId || `gift_cmt_${Date.now()}`,
            broadcastId: bId,
            senderId: String(payload.senderId || 'fan'),
            senderName: String(payload.senderName || 'Fan'),
            kind: 'gift',
            body: `${String(payload.iconEmoji || '🎁')} Sent ${String(payload.giftName || 'Gift')} (${giftCoins} KM Coins) to ${String(payload.recipientName || activeLiveBroadcastRef.current.artistName)}!`,
            ...(payload.giftId ? { giftId: String(payload.giftId) } : {}),
            giftName: String(payload.giftName || 'Kamweflex Gift'),
            giftEmoji: String(payload.iconEmoji || '🎁'),
            ...(payload.svgKey ? { giftSvgKey: String(payload.svgKey) } : {}),
            giftCoins,
            createdAtMs: Date.now(),
          };
          setBroadcastComments((prev) =>
            prev.some((x) => x.id === giftFeedComment.id)
              ? prev
              : [...prev.slice(-99), giftFeedComment]
          );
          triggerGiftCelebration({
            id: giftEventId || `g_${Date.now()}`,
            senderName: String(payload.senderName || 'Fan'),
            recipientName: String(payload.recipientName || activeLiveBroadcastRef.current.artistName),
            giftName: String(payload.giftName || 'Kamweflex Gift'),
            iconEmoji: String(payload.iconEmoji || '🎁'),
            svgKey: payload.svgKey ? String(payload.svgKey) : undefined,
            coins: giftCoins,
            animationStyle: (payload.animationStyle as GiftAnimationStyle) || 'sparkle',
          });
        }
      } else if (type === 'live:broadcast-moderation' && payload?.broadcastId) {
        const bId = String(payload.broadcastId);
        if (activeLiveBroadcastRef.current?.id === bId) {
          const myUid = currentProfileRef.current?.uid || '';
          const mutedIds = Array.isArray(payload.mutedUserIds) ? (payload.mutedUserIds as string[]) : undefined;
          const blockedIds = Array.isArray(payload.blockedUserIds) ? (payload.blockedUserIds as string[]) : undefined;
          const applyMod = (b: LiveBroadcastSession): LiveBroadcastSession => ({
            ...b,
            ...(mutedIds ? { mutedUserIds: mutedIds } : {}),
            ...(blockedIds ? { blockedUserIds: blockedIds } : {}),
            ...(payload.pinnedCommentId !== undefined ? { pinnedCommentId: payload.pinnedCommentId || '' } : {}),
            ...(payload.pinnedCommentText !== undefined ? { pinnedCommentText: payload.pinnedCommentText || '' } : {}),
            ...(payload.pinnedCommentAuthor !== undefined ? { pinnedCommentAuthor: payload.pinnedCommentAuthor || '' } : {}),
          });
          activeLiveBroadcastRef.current = applyMod(activeLiveBroadcastRef.current);
          setActiveLiveBroadcast((prev) => (prev ? applyMod(prev) : prev));
          if (myUid && blockedIds?.includes(myUid) && !isBroadcastingLiveRef.current) {
            cleanupLiveBroadcastResources(false);
            setBroadcastComments([]);
            setBroadcastViewers([]);
            setBroadcastReactions([]);
            pushToastRef.current('You were removed from this Live Broadcast by the host.', 'warning');
          }
        }
      }
    };
  }, [
    cleanupLiveBroadcastResources,
    createBroadcastOfferForViewer,
    getServerNowMs,
    handleBroadcastSignalAsViewer,
    markBroadcastEndedLocally,
    triggerGiftCelebration,
  ]);
  const attachAnswererTracksToTransceivers = useCallback(
    async (pc: RTCPeerConnection, stream: MediaStream | null, recvOnly: boolean) => {
      const localTracks = !recvOnly && stream ? stream.getTracks() : [];
      const usedTransceivers = new Set<RTCRtpTransceiver>();

      for (const track of localTracks) {
        const matching = pc
          .getTransceivers()
          .find(
            (t) =>
              !usedTransceivers.has(t) &&
              t.direction !== 'stopped' &&
              t.currentDirection !== 'stopped' &&
              t.receiver?.track?.kind === track.kind
          );
        if (matching) {
          usedTransceivers.add(matching);
          try {
            await matching.sender.replaceTrack(track);
            matching.direction = 'sendrecv';
          } catch {
            if (stream) {
              pc.addTrack(track, stream);
            }
          }
        } else if (stream) {
          pc.addTrack(track, stream);
        }
      }

      for (const t of pc.getTransceivers()) {
        if (!usedTransceivers.has(t) && t.direction !== 'stopped' && t.currentDirection !== 'stopped') {
          if (recvOnly || !t.sender.track) {
            if (t.direction === 'sendrecv') {
              t.direction = 'recvonly';
            }
          }
        }
      }
    },
    []
  );

  const createPrivatePeerConnection = useCallback(
    async (
      peerClientId: string,
      peerUserId: string,
      initiator: boolean
    ): Promise<RTCPeerConnection> => {
      if (privatePeerConnRef.current) {
        const stale = privatePeerConnRef.current;
        privatePeerConnRef.current = null;
        try {
          stale.close();
        } catch {
          // ignore
        }
      }

      const pc = new RTCPeerConnection({
        iceServers: rtcIceServersRef.current,
      });
      privatePeerConnRef.current = pc;

      // Unified Plan: Initiator attaches local tracks + recvonly transceivers up front;
      // Answerer attaches local tracks into the remote offer's transceivers AFTER setRemoteDescription!
      if (initiator) {
        const stream = localPrivateStreamRef.current;
        let addedAudio = false;
        let addedVideo = false;
        if (stream) {
          stream.getTracks().forEach((track) => {
            pc.addTrack(track, stream);
            if (track.kind === 'audio') addedAudio = true;
            if (track.kind === 'video') addedVideo = true;
          });
        }
        if (!addedAudio) {
          pc.addTransceiver('audio', { direction: 'recvonly' });
        }
        if (!addedVideo) {
          pc.addTransceiver('video', { direction: 'recvonly' });
        }
      }

      const inboundTracks = new Map<string, MediaStreamTrack>();
      const emitFreshRemoteStream = () => {
        if (privatePeerConnRef.current !== pc) return;
        const liveTracks = Array.from(inboundTracks.values()).filter(
          (t) => t.readyState !== 'ended'
        );
        if (liveTracks.length > 0) {
          setRemotePrivateStream(new MediaStream(liveTracks));
        }
      };

      pc.onicecandidate = (ev) => {
        if (privatePeerConnRef.current !== pc) return;
        if (ev.candidate) {
          const latestPeer = privateCallSessionRef.current;
          emitWs('sync:private-webrtc-signal', {
            roomId: 'global',
            targetClientId: peerClientId || latestPeer.peerClientId || undefined,
            targetUserId: peerUserId || latestPeer.peerUserId || undefined,
            signal: { type: 'icecandidate', candidate: ev.candidate.toJSON() },
          });
        }
      };

      pc.ontrack = (ev) => {
        if (privatePeerConnRef.current !== pc) return;
        if (ev.streams && ev.streams[0]) {
          ev.streams[0].getTracks().forEach((t) => {
            inboundTracks.set(t.id, t);
            t.onunmute = () => emitFreshRemoteStream();
          });
        }
        if (ev.track) {
          inboundTracks.set(ev.track.id, ev.track);
          ev.track.onunmute = () => {
            emitFreshRemoteStream();
          };
        }
        emitFreshRemoteStream();
      };

      pc.onconnectionstatechange = () => {
        if (privatePeerConnRef.current !== pc) return;
        if (pc.connectionState === 'closed' || pc.connectionState === 'failed') {
          setRemotePrivateStream(null);
        }
      };

      if (initiator) {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          emitWs('sync:private-webrtc-signal', {
            roomId: 'global',
            targetClientId: peerClientId || undefined,
            targetUserId: peerUserId || undefined,
            signal: { type: 'offer', sdp: pc.localDescription },
          });
        } catch (err) {
          console.warn('Private WebRTC offer notice:', err);
        }
      }

      return pc;
    },
    [emitWs]
  );

  useEffect(() => {
    let reconnectTimer: number | null = null;
    let reconnectDelayMs = 2500;
    let unmounted = false;

    const processRealtimeMsg = (msg: { type?: string; payload?: any }) => {
      if (!msg || typeof msg.type !== 'string') return;
      if (msg.type === 'init') {
        if (typeof msg.payload?.clientId === 'string') {
          myWsClientIdRef.current = msg.payload.clientId;
          setMyWsClientId(msg.payload.clientId);
        }
        if (typeof msg.payload?.serverNowMs === 'number') {
          serverTimeOffsetMsRef.current = msg.payload.serverNowMs - Date.now();
          setServerClockTick(msg.payload.serverNowMs);
        }
        if (msg.payload?.presence) setRawPresence(msg.payload.presence);
        if (Array.isArray(msg.payload?.onlineUsers)) {
          setBroadcastOnlineUsers(msg.payload.onlineUsers as OnlinePresenceUser[]);
        }
        if (Array.isArray(msg.payload?.liveBroadcasts)) {
          const now = getServerNowMs();
          const incoming = [...(msg.payload.liveBroadcasts as LiveBroadcastSession[])];
          const localActive = activeLiveBroadcastRef.current;
          if (
            localActive &&
            isBroadcastingLiveRef.current &&
            !endedBroadcastTombstonesRef.current.has(localActive.id) &&
            !incoming.some((item) => item.id === localActive.id)
          ) {
            incoming.unshift({
              ...localActive,
              lastHeartbeatMs: Math.max(localActive.lastHeartbeatMs || 0, now),
            });
          }
          setLiveBroadcasts(
            filterActiveLiveBroadcasts(
              incoming,
              now,
              endedBroadcastTombstonesRef.current
            )
          );
        }
        if (Array.isArray(msg.payload?.gifts) && msg.payload.gifts.length > 0) {
          setGiftCatalog(
            (msg.payload.gifts as GiftCatalogItem[]).map((g) => ({
              ...g,
              svgKey: g.svgKey || resolveGiftVisualKey(g.id, g.name),
              category: g.category || 'Popular',
            }))
          );
        }
      } else if (msg.type.startsWith('live:broadcast-')) {
        handleBroadcastRealtimeEventRef.current(msg.type, msg.payload);
      } else if (msg.type === 'presence:updated') {
        setRawPresence(msg.payload);
      } else if (msg.type === 'presence:online-users') {
        if (Array.isArray(msg.payload?.onlineUsers)) {
          setBroadcastOnlineUsers(msg.payload.onlineUsers as OnlinePresenceUser[]);
        }
      } else if (msg.type === 'sync:private-chat') {
        const pchat = msg.payload as SyncPrivateChatMessage;
        if (pchat?.id) {
          setPrivateSyncChats((prev) =>
            prev.some((m) => m.id === pchat.id) ? prev : [...prev.slice(-149), pchat]
          );
          const myUid = currentProfileRef.current?.uid;
          if (myUid && pchat.fromUserId !== myUid && pchat.toUserId === myUid) {
            if (!privateChatPeerRef.current) {
              setPrivateChatPeer({
                userId: pchat.fromUserId,
                userName: pchat.fromUserName,
                roomId: pchat.roomId || 'global',
              });
            }
            const alreadyViewingPeer =
              activePageRef.current === ActivePageView.PRIVATE_CHAT &&
              privateChatPeerRef.current?.userId === pchat.fromUserId;
            if (!alreadyViewingPeer) {
              pushToastRef.current(
                pchat.voiceNoteUrl
                  ? `🎤 Private voice note from ${pchat.fromUserName}`
                  : pchat.giftCoins
                  ? `🎁 ${pchat.fromUserName} sent you ${pchat.giftCoins} KM Coins in Private Chat!`
                  : `💬 Private chat from ${pchat.fromUserName}: "${pchat.body.slice(0, 70)}"`,
                'info'
              );
            }
          }
        }
      } else if (msg.type === 'user:notification') {
        const incomingNotif = msg.payload as UserNotificationItem;
        const myUid = currentProfileRef.current?.uid;
        if (
          incomingNotif?.id &&
          (incomingNotif.recipientUid === 'all' ||
            (myUid && incomingNotif.recipientUid === myUid))
        ) {
          setUserNotificationsRaw((prev) =>
            prev.some(
              (n) =>
                n.id === incomingNotif.id ||
                (incomingNotif.dedupeKey && n.dedupeKey === incomingNotif.dedupeKey)
            )
              ? prev
              : [incomingNotif, ...prev].slice(0, 80)
          );
          const prefs = notificationPrefsRef.current;
          const catAllowed =
            prefs.enabled &&
            ((incomingNotif.category === 'new_release' && prefs.newReleases) ||
              (incomingNotif.category === 'announcement' && prefs.announcements) ||
              (incomingNotif.category === 'message' && prefs.messages) ||
              (incomingNotif.category === 'account_update' && prefs.accountUpdates));
          if (
            catAllowed &&
            typeof document !== 'undefined' &&
            document.visibilityState === 'hidden' &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            window.Notification.permission === 'granted' &&
            navigator.serviceWorker?.ready
          ) {
            void navigator.serviceWorker.ready
              .then((reg) =>
                reg.showNotification(incomingNotif.title, {
                  body: incomingNotif.body,
                  icon: incomingNotif.imageUrl || BRAND_LOGO_URL,
                  tag: incomingNotif.dedupeKey || incomingNotif.id,
                  data: {
                    url: `/?page=${encodeURIComponent(
                      incomingNotif.deepLinkPage || 'home'
                    )}${
                      incomingNotif.relatedTrackId
                        ? `&trackId=${encodeURIComponent(incomingNotif.relatedTrackId)}`
                        : ''
                    }`,
                    page: incomingNotif.deepLinkPage || 'home',
                    trackId: incomingNotif.relatedTrackId || '',
                  },
                })
              )
              .catch(() => {});
          }
        }
      } else if (msg.type === 'sync:private-call-invite') {
        const curPriv = privateCallSessionRef.current;
        if (curPriv.status !== 'idle') {
          emitWs('sync:private-call-decline', {
            roomId: msg.payload?.roomId || 'global',
            targetClientId: msg.payload?.fromClientId,
            targetUserId: msg.payload?.fromUserId,
            reason: 'busy',
          });
        } else {
          const mode = msg.payload?.mode === 'voice' ? 'voice' : 'video';
          setPrivateCallSession({
            status: 'incoming',
            roomId: String(msg.payload?.roomId || 'global'),
            callId: String(msg.payload?.callId || `pcall_${Date.now()}`),
            peerClientId: String(msg.payload?.fromClientId || ''),
            peerUserId: String(msg.payload?.fromUserId || ''),
            peerName: String(msg.payload?.fromUserName || 'Kamweflex Member'),
            mode,
          });
          pushToastRef.current(
            `📞 Incoming Private ${mode === 'video' ? 'Video' : 'Voice'} Call from ${
              msg.payload?.fromUserName || 'a listener'
            }!`,
            'info',
            { activityKey: 'incoming_private_call', priority: 'important' }
          );
        }
      } else if (msg.type === 'sync:private-call-accept') {
        const curPriv = privateCallSessionRef.current;
        if (curPriv.status === 'outgoing') {
          const peerClient = String(msg.payload?.fromClientId || curPriv.peerClientId);
          const peerUser = String(msg.payload?.fromUserId || curPriv.peerUserId);
          setPrivateCallSession((prev) => ({
            ...prev,
            status: 'active',
            peerClientId: peerClient,
            peerUserId: peerUser,
          }));
          void createPrivatePeerConnection(peerClient, peerUser, true);
          pushToastRef.current(`Connected in Private 1-on-1 Call with ${curPriv.peerName}!`, 'success', {
            activityKey: 'call_connected',
          });
        }
      } else if (msg.type === 'sync:private-call-decline') {
        const curPriv = privateCallSessionRef.current;
        if (curPriv.status !== 'idle') {
          cleanupPrivateSyncCall();
          pushToastRef.current(
            msg.payload?.reason === 'busy'
              ? `${curPriv.peerName || 'Listener'} is currently in another private call.`
              : `${curPriv.peerName || 'Listener'} declined the private call.`,
            'warning',
            { activityKey: 'missed_call' }
          );
        }
      } else if (msg.type === 'sync:private-call-end') {
        if (privateCallSessionRef.current.status !== 'idle') {
          const prevName = privateCallSessionRef.current.peerName || 'Listener';
          cleanupPrivateSyncCall();
          pushToastRef.current(`Private call with ${prevName} ended.`, 'info', {
            activityKey: 'call_ended',
          });
        }
      } else if (msg.type === 'sync:private-webrtc-signal') {
        const sig = msg.payload?.signal;
        const fromClient = String(msg.payload?.fromClientId || '');
        const fromUser = String(msg.payload?.fromUserId || '');
        if (sig) {
          if (fromClient || fromUser) {
            setPrivateCallSession((prev) =>
              prev.status === 'idle'
                ? prev
                : {
                    ...prev,
                    peerClientId: fromClient || prev.peerClientId,
                    peerUserId: fromUser || prev.peerUserId,
                  }
            );
          }
          void (async () => {
            const flushQueuedPrivateIce = async (pc: RTCPeerConnection) => {
              if (pendingPrivateIceRef.current.length === 0) return;
              const queued = [...pendingPrivateIceRef.current];
              pendingPrivateIceRef.current = [];
              for (const cand of queued) {
                try {
                  await pc.addIceCandidate(new RTCIceCandidate(cand));
                } catch {
                  // ignore stale candidate
                }
              }
            };
            try {
              if (sig.type === 'offer' && sig.sdp) {
                const existingPc = privatePeerConnRef.current;
                const pc =
                  existingPc &&
                  existingPc.connectionState !== 'closed' &&
                  existingPc.connectionState !== 'failed' &&
                  existingPc.signalingState === 'stable'
                    ? existingPc
                    : await createPrivatePeerConnection(fromClient, fromUser, false);
                await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
                await attachAnswererTracksToTransceivers(
                  pc,
                  localPrivateStreamRef.current,
                  false
                );
                await flushQueuedPrivateIce(pc);
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                emitWs('sync:private-webrtc-signal', {
                  roomId: 'global',
                  targetClientId: fromClient || undefined,
                  targetUserId: fromUser || undefined,
                  signal: { type: 'answer', sdp: pc.localDescription },
                });
              } else if (sig.type === 'answer' && sig.sdp && privatePeerConnRef.current) {
                if (privatePeerConnRef.current.signalingState !== 'stable') {
                  await privatePeerConnRef.current.setRemoteDescription(
                    new RTCSessionDescription(sig.sdp)
                  );
                  await flushQueuedPrivateIce(privatePeerConnRef.current);
                }
              } else if (sig.type === 'icecandidate' && sig.candidate) {
                if (
                  privatePeerConnRef.current &&
                  privatePeerConnRef.current.remoteDescription &&
                  privatePeerConnRef.current.remoteDescription.type
                ) {
                  await privatePeerConnRef.current.addIceCandidate(
                    new RTCIceCandidate(sig.candidate)
                  );
                } else {
                  pendingPrivateIceRef.current = [
                    ...pendingPrivateIceRef.current.slice(-39),
                    sig.candidate,
                  ];
                }
              }
            } catch (err) {
              console.warn('Private WebRTC signal notice:', err);
            }
          })();
        }
      } else if (msg.type === 'admin:action-received') {
        applyAdminOnlineCommandRef.current({
          id: msg.payload?.id ? String(msg.payload.id) : undefined,
          actionType: msg.payload?.actionType,
          title: msg.payload?.title,
          message: msg.payload?.message,
        });
      } else if (msg.type === 'karaoke:config-updated' && msg.payload) {
        invalidateTtlCache(SETTINGS_BUNDLE_TTL_KEY);
        setKaraokeAiConfig((prev) => ({
          ...prev,
          ...(msg.payload as Partial<KaraokeAiSyncSettings>),
        }));
      } else if (msg.type === 'platform:event') {
        const ev = msg.payload;
        const myUid = currentProfileRef.current?.uid;
        const amIAdmin = isAdminRef.current;

        if (ev?.kind === 'theme_synced' && ev.theme) {
          invalidateTtlCache(SETTINGS_BUNDLE_TTL_KEY);
          setManualScheduleOverride(null);
          setThemeSettings(ev.theme);
          persistThemeCache(ev.theme);
        } else if (ev?.kind === 'master_controls_synced' && ev.controls) {
          invalidateTtlCache(SETTINGS_BUNDLE_TTL_KEY);
          setMasterControls(ev.controls);
        } else if (ev?.kind === 'gift_catalog_updated' && ev.gift) {
          const item = ev.gift as GiftCatalogItem;
          setGiftCatalog((prev) => {
            const map = new Map(prev.map((g) => [g.id, g]));
            map.set(item.id, item);
            return Array.from(map.values()).sort(
              (a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99) || a.priceCoins - b.priceCoins
            );
          });
        } else if (ev?.kind === 'gift_catalog_deleted' && ev.giftId) {
          setGiftCatalog((prev) => prev.filter((g) => g.id !== String(ev.giftId)));
        } else if (ev?.kind === 'coin_economy_synced' && ev.economy) {
          invalidateTtlCache(SETTINGS_BUNDLE_TTL_KEY);
          setCoinEconomy(ev.economy as CoinEconomySettings);
        } else if (ev?.kind === 'toast_popup_config_synced' && ev.settings) {
          invalidateTtlCache(TOAST_CFG_TTL_KEY);
          const mergedCfg = mergeToastPopupSettings(ev.settings as Partial<ToastPopupSettings>);
          toastPopupSettingsRef.current = mergedCfg;
          setToastPopupSettings(mergedCfg);
          persistCachedToastPopupSettings(mergedCfg);
        } else if (ev?.kind === 'karaoke_ai_config_synced' && ev.config) {
          invalidateTtlCache(SETTINGS_BUNDLE_TTL_KEY);
          setKaraokeAiConfig((prev) => ({
            ...prev,
            ...(ev.config as Partial<KaraokeAiSyncSettings>),
          }));
        } else if (ev?.kind === 'song_lyrics_updated' && ev.lyrics) {
          invalidateTtlCache(PUBLISHED_LYRICS_TTL_KEY);
          const incomingLyrics = ev.lyrics as SongLyricsRecord;
          if (
            incomingLyrics?.songId &&
            (amIAdmin ||
              incomingLyrics.status === 'published' ||
              (myUid && incomingLyrics.artistId === myUid))
          ) {
            setSongLyricsMap((prev) => ({
              ...prev,
              [incomingLyrics.songId]: incomingLyrics,
            }));
          }
        } else if (ev?.kind === 'user_registered' && ev.user) {
          if (amIAdmin) {
            const newU = ev.user as UserPublicProfile;
            setCloudUsers((prev) => {
              const idx = prev.findIndex((u) => u.uid === newU.uid);
              if (idx >= 0) {
                const copy = [...prev];
                copy[idx] = { ...copy[idx], ...newU };
                return copy;
              }
              return [newU, ...prev];
            });
          }
        } else if (ev?.kind === 'admin_coin_gift' && ev.userId) {
          if (typeof ev.newBalance === 'number') {
            const nextNW =
              typeof ev.newNonWithdrawable === 'number' ? ev.newNonWithdrawable : undefined;
            setCloudUsers((prev) =>
              prev.map((u) =>
                u.uid === ev.userId
                  ? {
                      ...u,
                      kmCoins: ev.newBalance,
                      ...(typeof nextNW === 'number' ? { nonWithdrawableCoins: nextNW } : {}),
                    }
                  : u
              )
            );
            if (myUid && ev.userId === myUid) {
              setCurrentProfile((prev) =>
                prev
                  ? {
                      ...prev,
                      kmCoins: ev.newBalance,
                      ...(typeof nextNW === 'number' ? { nonWithdrawableCoins: nextNW } : {}),
                    }
                  : prev
              );
              if (ev.transaction?.amountCoins && !amIAdmin) {
                pushToastRef.current(
                  `🎁 Kamweflex credited ${ev.transaction.amountCoins} K M Coins to your wallet!`,
                  'success',
                  { activityKey: 'coin_gifting_received' }
                );
              }
            }
          }
          if (ev.transaction && (amIAdmin || ev.userId === myUid)) {
            const giftTx = ev.transaction as TransactionRecord;
            setCloudTransactions((prev) =>
              prev.some((t) => t.id === giftTx.id) ? prev : [giftTx, ...prev]
            );
          }
        } else if (ev?.kind === 'user_role_updated' && ev.userId && ev.updates) {
          setCloudUsers((prev) =>
            prev.map((u) => (u.uid === ev.userId ? { ...u, ...ev.updates } : u))
          );
          if (myUid && ev.userId === myUid) {
            setCurrentProfile((prev) => (prev ? { ...prev, ...ev.updates } : prev));
          }
        } else if (ev?.kind === 'admin_alert' && ev.alert) {
          if (amIAdmin) {
            setCloudAlerts((prev) =>
              prev.some((a) => a.id === ev.alert.id) ? prev : [ev.alert, ...prev]
            );
            if (ev.alert.authorId !== myUid || ev.alert.type === 'activation') {
              pushToastRef.current(ev.alert.title, 'info');
            }
          }
        } else if (ev?.kind === 'direct_message' && ev.message) {
          const dm = ev.message as DirectMessage;
          if (amIAdmin || (myUid && dm.artistId === myUid)) {
            seenAdminMsgIdsRef.current.add(dm.id);
            setCloudMessages((prev) =>
              prev.some((m) => m.id === dm.id) ? prev : [...prev, dm]
            );
            if (myUid && dm.artistId === myUid && dm.senderId !== myUid) {
              pushToastRef.current(dm.body.slice(0, 160), 'success');
            }
          }
        } else if (ev?.kind === 'track_uploaded' && ev.track) {
          invalidateTtlCache(TRACKS_FRESH_TTL_KEY);
          const incomingTrack = ev.track as Track;
          if (amIAdmin || incomingTrack.status === 'approved' || incomingTrack.uploaderId === myUid) {
            setCloudTracks((prev) =>
              prev.some((t) => t.id === incomingTrack.id) ? prev : [incomingTrack, ...prev]
            );
          }
        } else if (ev?.kind === 'track_moderated' && ev.trackId && ev.updates) {
          invalidateTtlCache(TRACKS_FRESH_TTL_KEY);
          setCloudTracks((prev) =>
            prev.map((t) => (t.id === ev.trackId ? { ...t, ...ev.updates } : t))
          );
          if (myUid && ev.uploaderId === myUid && !amIAdmin) {
            if (ev.updates.status === 'approved') {
              pushToastRef.current(
                `Your track "${ev.title || 'Submission'}" was approved by Admin and is now live!`,
                'success'
              );
            } else if (ev.updates.status === 'rejected') {
              pushToastRef.current(
                `Track "${ev.title || 'Submission'}" was rejected: ${ev.updates.rejectionReason || 'See Artist Notices'}`,
                'warning'
              );
            }
          }
        } else if (ev?.kind === 'media_repair_submitted' && ev.request) {
          const incomingReq = ev.request as MediaRepairRequest;
          if (amIAdmin || (myUid && incomingReq.artistId === myUid)) {
            setCloudRepairRequests((prev) =>
              prev.some((r) => r.id === incomingReq.id) ? prev : [incomingReq, ...prev]
            );
          }
        } else if (ev?.kind === 'media_repair_reviewed' && ev.reqId) {
          invalidateTtlCache(TRACKS_FRESH_TTL_KEY);
          setCloudRepairRequests((prev) =>
            prev.map((r) =>
              r.id === ev.reqId
                ? {
                    ...r,
                    status: ev.status,
                    chargedCoins: Number(ev.chargedCoins || 0),
                    ...(ev.rejectionReason ? { rejectionReason: ev.rejectionReason } : {}),
                  }
                : r
            )
          );
          if (ev.updatedTrack && ev.trackId) {
            setCloudTracks((prev) =>
              prev.map((t) => (t.id === ev.trackId ? { ...t, ...ev.updatedTrack } : t))
            );
          }
          if (typeof ev.newBalance === 'number' && ev.artistId) {
            setCloudUsers((prev) =>
              prev.map((u) => (u.uid === ev.artistId ? { ...u, kmCoins: ev.newBalance } : u))
            );
            if (myUid && ev.artistId === myUid) {
              setCurrentProfile((prev) =>
                prev ? { ...prev, kmCoins: ev.newBalance } : prev
              );
            }
          }
          if (myUid && ev.artistId === myUid && !amIAdmin) {
            if (ev.status === 'approved') {
              const c = Number(ev.chargedCoins || 0);
              pushToastRef.current(
                c > 0
                  ? `Repair Media approved for "${ev.trackTitle || 'your release'}"! (${c} KM Coins deducted)`
                  : `Repair Media approved for "${ev.trackTitle || 'your release'}"! (Free Pass • 0 KM Coins charged)`,
                'success'
              );
            } else if (ev.status === 'rejected') {
              pushToastRef.current(
                `Repair Media request for "${ev.trackTitle || 'your release'}" was declined: ${
                  ev.rejectionReason || 'Check Messages & Notices.'
                }`,
                'warning'
              );
            }
          }
        } else if (ev?.kind === 'deposit_completed' && ev.transaction) {
          const depTx = ev.transaction as TransactionRecord;
          if (amIAdmin || depTx.userId === myUid) {
            setCloudTransactions((prev) => [
              depTx,
              ...prev.filter((t) => t.id !== depTx.id && t.reference !== depTx.reference),
            ]);
          }
          if (typeof ev.newBalance === 'number') {
            setCloudUsers((prev) =>
              prev.map((u) => (u.uid === depTx.userId ? { ...u, kmCoins: ev.newBalance } : u))
            );
            if (myUid && depTx.userId === myUid) {
              setCurrentProfile((prev) =>
                prev ? { ...prev, kmCoins: ev.newBalance, lastDepositTxId: depTx.id } : prev
              );
            }
          }
        } else if (ev?.kind === 'withdrawal_requested' && ev.transaction) {
          const wdTx = ev.transaction as TransactionRecord;
          if (amIAdmin || wdTx.userId === myUid) {
            setCloudTransactions((prev) =>
              prev.some((t) => t.id === wdTx.id) ? prev : [wdTx, ...prev]
            );
          }
        } else if (ev?.kind === 'withdrawal_reviewed' && ev.txId) {
          setCloudTransactions((prev) =>
            prev.map((t) =>
              t.id === ev.txId
                ? {
                    ...t,
                    status: ev.status,
                    ...(ev.verifiedAccountName
                      ? { verifiedAccountName: ev.verifiedAccountName }
                      : {}),
                    ...(ev.rejectionReason ? { rejectionReason: ev.rejectionReason } : {}),
                  }
                : t
            )
          );
          if (typeof ev.newBalance === 'number' && ev.userId) {
            setCloudUsers((prev) =>
              prev.map((u) => (u.uid === ev.userId ? { ...u, kmCoins: ev.newBalance } : u))
            );
            if (myUid && ev.userId === myUid) {
              setCurrentProfile((prev) =>
                prev ? { ...prev, kmCoins: ev.newBalance } : prev
              );
            }
          }
          if (myUid && ev.userId === myUid && !amIAdmin) {
            if (ev.status === 'completed') {
              pushToastRef.current(
                `Paystack Payout Approved! ₦${Number(ev.amountNaira || 0).toLocaleString()} sent to ${ev.verifiedAccountName || 'your verified bank account'}.`,
                'success'
              );
            } else if (ev.status === 'rejected') {
              pushToastRef.current(
                `Withdrawal request declined: ${ev.rejectionReason || 'Check your bank details.'}`,
                'error'
              );
            }
          }
        } else if (ev?.kind === 'premium_stream_royalty' && ev.uploaderId) {
          if (typeof ev.artistNewBalance === 'number') {
            setCloudUsers((prev) =>
              prev.map((u) =>
                u.uid === ev.uploaderId ? { ...u, kmCoins: ev.artistNewBalance } : u
              )
            );
            if (myUid && ev.uploaderId === myUid) {
              setCurrentProfile((prev) =>
                prev ? { ...prev, kmCoins: ev.artistNewBalance } : prev
              );
            }
          }
          if (ev.trackId) {
            setCloudTracks((prev) =>
              prev.map((t) =>
                t.id === ev.trackId
                  ? {
                      ...t,
                      ...(typeof ev.streams === 'number' ? { streams: ev.streams } : {}),
                      ...(typeof ev.kmCoinsEarned === 'number'
                        ? { kmCoinsEarned: ev.kmCoinsEarned }
                        : {}),
                    }
                  : t
              )
            );
          }
          if (ev.royaltyTx && (amIAdmin || (myUid && ev.uploaderId === myUid))) {
            const rTx = ev.royaltyTx as TransactionRecord;
            setCloudTransactions((prev) =>
              prev.some((t) => t.id === rTx.id) ? prev : [rTx, ...prev]
            );
          }
        }
      }
    };

    handleRealtimeMessageRef.current = processRealtimeMsg;

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(WS_BROADCAST_CHANNEL_NAME);
        wsBroadcastChannelRef.current = channel;
        channel.onmessage = (event) => {
          if (event?.data && typeof event.data === 'object') {
            handleRealtimeMessageRef.current(event.data as { type?: string; payload?: unknown });
          }
        };
      } catch {
        wsBroadcastChannelRef.current = null;
      }
    }

    // Probe /api/ping once; if the Node Express host supports /ws, attach optional live WebSocket sync
    // alongside BroadcastChannel and Firestore onSnapshot (serverless deploys safely skip /ws).
    if (!myWsClientIdRef.current) {
      const safeVisitor = sanitizeId(visitorIdRef.current || 'visitor').slice(0, 24);
      const safeSess = sanitizeId(clientSessionIdRef.current || String(Date.now())).slice(-12);
      const cloudCid = sanitizeId(`cloud_${safeVisitor}_${safeSess}`).slice(0, 96);
      myWsClientIdRef.current = cloudCid;
      setMyWsClientId(cloudCid);
    }
    setServerClockTick(Date.now());

    let socket: WebSocket | null = null;
    let attempt = 0;

    const connectExpressWs = () => {
      if (unmounted) return;
      try {
        const httpPingUrl = new URL(resolveApiUrl('/api/ping'), window.location.origin);
        const wsProtocol = httpPingUrl.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${wsProtocol}//${httpPingUrl.host}/ws`;
        const nextSock = new WebSocket(wsUrl);
        socket = nextSock;
        wsRef.current = nextSock;

        nextSock.onopen = () => {
          attempt = 0;
          const prof = currentProfileRef.current;
          try {
            nextSock.send(
              JSON.stringify({
                type: 'presence:identify',
                payload: {
                  visitorId: visitorIdRef.current,
                  userId: prof?.uid || '',
                  userName: prof?.stageName || prof?.displayName || 'Guest Listener',
                  avatarUrl: prof?.avatarUrl || '',
                  role: isAdminRef.current ? 'admin' : prof?.role || 'listener',
                  activePage: activePageRef.current || 'home',
                  listeningTrackTitle: currentTrackRef.current?.title || '',
                  listeningArtistName: currentTrackRef.current?.artistName || '',
                },
              })
            );
          } catch {
            // ignore
          }
        };

        nextSock.onmessage = (ev) => {
          try {
            const parsed = JSON.parse(String(ev.data || '{}')) as {
              type?: string;
              payload?: unknown;
            };
            if (parsed?.type) {
              handleRealtimeMessageRef.current(parsed);
            }
          } catch {
            // ignore malformed frame
          }
        };

        nextSock.onclose = () => {
          if (wsRef.current === nextSock) wsRef.current = null;
          if (!unmounted && attempt < 6) {
            const delay = Math.min(15000, 1200 * Math.pow(2, attempt++));
            reconnectTimer = window.setTimeout(connectExpressWs, delay);
          }
        };

        nextSock.onerror = () => {
          // handled by onclose
        };
      } catch {
        // Ignore WS connection failures on constrained environments
      }
    };

    void fetch(resolveApiUrl('/api/ping'), { method: 'GET', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { wsSupported?: boolean } | null) => {
        if (!unmounted && data?.wsSupported === true) {
          connectExpressWs();
        }
      })
      .catch(() => {
        // Serverless / offline: stay purely on Firestore + BroadcastChannel
      });

    const handleOnlineChange = () => {
      setIsBrowserOnline(typeof navigator === 'undefined' ? true : navigator.onLine !== false);
    };
    window.addEventListener('online', handleOnlineChange);
    window.addEventListener('offline', handleOnlineChange);

    return () => {
      unmounted = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      try {
        socket?.close();
      } catch {
        // ignore
      }
      if (wsRef.current === socket) wsRef.current = null;
      window.removeEventListener('online', handleOnlineChange);
      window.removeEventListener('offline', handleOnlineChange);
      try {
        channel?.close();
      } catch {
        // ignore
      }
      if (wsBroadcastChannelRef.current === channel) {
        wsBroadcastChannelRef.current = null;
      }
    };
  }, []);

  // Shared helper to execute instant admin moderation / notification commands from BroadcastChannel, Firestore, or HTTP polling
  const applyAdminOnlineCommand = useCallback(
    (cmd: {
      id?: string;
      actionType?: string;
      title?: string;
      message?: string;
    }) => {
      const cmdId = typeof cmd.id === 'string' && cmd.id ? cmd.id : '';
      if (cmdId) {
        if (executedOnlineCmdIdsRef.current.has(cmdId)) return;
        executedOnlineCmdIdsRef.current.add(cmdId);
      }
      const act = cmd.actionType;
      const titleStr = String(cmd.title || 'Kamweflex Admin Notice');
      const msgStr = String(cmd.message || 'Notice from Kamweflex Admin.');
      if (act === 'notify') {
        pushToastRef.current(`${titleStr}: ${msgStr}`, 'info', {
          activityKey: 'admin_announcement',
          priority: 'important',
        });
      } else if (act === 'mute_call') {
        if (localPrivateStreamRef.current) {
          localPrivateStreamRef.current.getAudioTracks().forEach((t) => {
            t.enabled = false;
          });
        }
        setPrivateMicMuted(true);
        pushToastRef.current(`${titleStr}: ${msgStr}`, 'warning', {
          activityKey: 'important_admin_action',
          priority: 'important',
        });
      } else if (act === 'force_disconnect') {
        cleanupPrivateSyncCall();
        pushToastRef.current(`${titleStr}: ${msgStr}`, 'error', {
          activityKey: 'account_temporarily_restricted',
          priority: 'critical',
        });
        if (!isAdminRef.current) {
          void signOut(auth).catch(() => {});
        }
      }
    },
    [cleanupPrivateSyncCall]
  );

  const applyAdminOnlineCommandRef = useRef(applyAdminOnlineCommand);
  useEffect(() => {
    applyAdminOnlineCommandRef.current = applyAdminOnlineCommand;
  }, [applyAdminOnlineCommand]);

  // Helper to build normalized current-session payload for Firestore + HTTP live presence
  const buildSelfPresencePayload = useCallback(() => {
    const cid = myWsClientId || myWsClientIdRef.current;
    const vid = sanitizeId(visitorIdRef.current || 'visitor').slice(0, 64);
    const uid =
      firebaseUser?.uid && canWriteUserCloudData(firebaseUser)
        ? sanitizeId(firebaseUser.uid)
        : currentProfile?.uid && currentProfile.uid !== 'guest'
        ? sanitizeId(currentProfile.uid)
        : 'guest';
    const isSignedInAccount = uid !== 'guest';
    const userRole: 'listener' | 'artist' | 'admin' = isAdmin
      ? 'admin'
      : currentProfile?.role === 'artist'
      ? 'artist'
      : 'listener';
    const activeMediaTitle =
      isPlaying && currentTrack
        ? currentTrack.title.slice(0, 180)
        : isVideoPlaying && currentVideo
        ? currentVideo.title.slice(0, 180)
        : '';
    const activeMediaArtist =
      isPlaying && currentTrack
        ? currentTrack.artistName.slice(0, 140)
        : isVideoPlaying && currentVideo
        ? currentVideo.artistName.slice(0, 140)
        : '';
    const rawAvatar = (currentProfile?.avatarUrl || '').trim();
    const safeAvatarUrl =
      rawAvatar && rawAvatar.length <= 4800 ? rawAvatar : '';
    const activeCall = privateCallSession.status === 'active';
    const activeCallMode =
      privateCallSession.status === 'active' ? privateCallSession.mode : '';

    return {
      clientId: cid,
      visitorId: vid,
      userId: uid,
      userName: (
        currentProfile?.stageName ||
        currentProfile?.displayName ||
        (isSignedInAccount ? 'Kamweflex Member' : 'Guest Listener')
      )
        .trim()
        .slice(0, 120) || 'Guest Listener',
      userRole,
      httpRole: isSignedInAccount ? userRole : 'guest',
      avatarUrl: safeAvatarUrl,
      activePage: String(activePage || 'home').slice(0, 64),
      inCall: activeCall,
      callMode: activeCallMode.slice(0, 24),
      listeningTrackTitle: activeMediaTitle,
      listeningArtistName: activeMediaArtist,
      connectedAtMs: presenceConnectedAtMsRef.current,
    };
  }, [
    myWsClientId,
    firebaseUser,
    currentProfile,
    isAdmin,
    activePage,
    privateCallSession.status,
    privateCallSession.mode,
    isPlaying,
    currentTrack,
    isVideoPlaying,
    currentVideo,
  ]);

  // Publish signed-in user's live session to Firestore /onlinePresence/{sessionId} (debounced + 60s visible heartbeat)
  useEffect(() => {
    const cid = myWsClientId;
    if (!authReady || !cid || !isBrowserOnline) return;
    if (!firebaseUser?.uid || !canWriteUserCloudData(firebaseUser) || !currentProfile?.uid) return;

    const uid = sanitizeId(firebaseUser.uid);
    const sessionRef = doc(db, 'onlinePresence', cid);
    let cancelled = false;

    const writePresenceDoc = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const info = buildSelfPresencePayload();
      if (!info.clientId || info.userId !== uid) return;

      const nowMs = Math.max(presenceConnectedAtMsRef.current, Date.now());
      const alreadyCreated = createdPresenceSessionIdsRef.current.has(cid);

      if (alreadyCreated) {
        const updatePayload: Record<string, unknown> = {
          visitorId: info.visitorId,
          userName: info.userName,
          userRole: info.userRole,
          avatarUrl: info.avatarUrl ? info.avatarUrl : deleteField(),
          activePage: info.activePage,
          inCall: info.inCall,
          callMode: info.callMode ? info.callMode : deleteField(),
          listeningTrackTitle: info.listeningTrackTitle
            ? info.listeningTrackTitle
            : deleteField(),
          listeningArtistName: info.listeningArtistName
            ? info.listeningArtistName
            : deleteField(),
          lastSeenMs: nowMs,
          updatedAt: serverTimestamp(),
        };
        try {
          await updateDoc(sessionRef, updatePayload);
          return;
        } catch (err) {
          const code = (err as { code?: string })?.code || '';
          if (code !== 'not-found') return;
          createdPresenceSessionIdsRef.current.delete(cid);
        }
      }

      const createPayload: Record<string, unknown> = {
        clientId: cid,
        visitorId: info.visitorId,
        userId: uid,
        userName: info.userName,
        userRole: info.userRole,
        ...(info.avatarUrl ? { avatarUrl: info.avatarUrl } : {}),
        activePage: info.activePage,
        inCall: info.inCall,
        ...(info.callMode ? { callMode: info.callMode } : {}),
        ...(info.listeningTrackTitle ? { listeningTrackTitle: info.listeningTrackTitle } : {}),
        ...(info.listeningArtistName ? { listeningArtistName: info.listeningArtistName } : {}),
        connectedAtMs: presenceConnectedAtMsRef.current,
        lastSeenMs: nowMs,
        ...(activeAdminAclUids.length > 0
          ? { adminAclUids: activeAdminAclUids.slice(0, 20) }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(sessionRef, createPayload);
        createdPresenceSessionIdsRef.current.add(cid);
      } catch {
        // Silent fail on transient offline / rules mismatch so presence never breaks app UX
      }
    };

    const debounceTimer = window.setTimeout(() => {
      void writePresenceDoc();
    }, 1500);

    const heartbeatTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        void writePresenceDoc();
      }
    }, 60_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void writePresenceDoc();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearTimeout(debounceTimer);
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [
    authReady,
    myWsClientId,
    isBrowserOnline,
    firebaseUser,
    currentProfile?.uid,
    activeAdminAclUids,
    buildSelfPresencePayload,
  ]);

  // Clean up current browser session on tab unload
  useEffect(() => {
    const handlePageHide = () => {
      const cid = myWsClientIdRef.current;
      if (!cid) return;
      if (auth.currentUser?.uid) {
        void deleteDoc(doc(db, 'onlinePresence', cid)).catch(() => {});
      }
      try {
        const body = JSON.stringify({
          clientId: cid,
          visitorId: visitorIdRef.current,
          disconnect: true,
        });
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          navigator.sendBeacon(
            resolveApiUrl('/api/analytics/visit'),
            new Blob([body], { type: 'application/json' })
          );
        } else {
          void fetch(resolveApiUrl('/api/analytics/visit'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
            keepalive: true,
          }).catch(() => {});
        }
      } catch {
        // ignore unload errors
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, []);

  // Record unique visitor & live session heartbeat via HTTP (covers both Guests & Signed-In Users)
  const analyticsHeartbeatInFlightRef = useRef(false);
  const syncHttpPresenceHeartbeat = useCallback(
    async (includeRoster: boolean, signal?: AbortSignal) => {
      if (analyticsHeartbeatInFlightRef.current || signal?.aborted) return;
      const info = buildSelfPresencePayload();
      if (!info.clientId) return;
      analyticsHeartbeatInFlightRef.current = true;
      try {
        const res = await callExternalApi<{
          presence?: Partial<PresenceSummary>;
          connectedClients?: number;
          visitorsDay?: number;
          visitorsWeek?: number;
          visitorsMonth?: number;
          visitorsYear?: number;
          pendingCommands?: Array<{
            id?: string;
            actionType?: string;
            title?: string;
            message?: string;
          }>;
          onlineUsers?: Array<OnlinePresenceUser & { lastSeenMs?: number }>;
        }>('/api/analytics/visit', {
          service: 'analytics',
          operationLabel: 'Visitor analytics sync',
          fetchInit: {
            method: 'POST',
            headers: includeRoster
              ? await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' })
              : { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clientId: info.clientId,
              visitorId: info.visitorId,
              userId: info.userId,
              userName: info.userName,
              userRole: info.httpRole,
              avatarUrl: info.avatarUrl,
              activePage: info.activePage,
              inCall: info.inCall,
              callMode: info.callMode,
              listeningTrackTitle: info.listeningTrackTitle,
              listeningArtistName: info.listeningArtistName,
              includeRoster,
            }),
            ...(signal ? { signal } : {}),
          },
          timeoutMs: 12_000,
          retries: 0,
          notifyOnError: false,
          suppressConsoleError: true,
          toastTone: 'warning',
          toastCooldownMs: 180_000,
        });
        if (signal?.aborted || !res.ok || !res.data) return;
        const data = res.data;
        const p = data.presence && typeof data.presence === 'object' ? data.presence : data;
        setRawPresence((prev) => ({
          ...prev,
          ...(typeof p.connectedClients === 'number'
            ? { connectedClients: Math.max(1, p.connectedClients) }
            : {}),
          ...(typeof p.visitorsDay === 'number' ? { visitorsDay: p.visitorsDay } : {}),
          ...(typeof p.visitorsWeek === 'number' ? { visitorsWeek: p.visitorsWeek } : {}),
          ...(typeof p.visitorsMonth === 'number' ? { visitorsMonth: p.visitorsMonth } : {}),
          ...(typeof p.visitorsYear === 'number' ? { visitorsYear: p.visitorsYear } : {}),
        }));
        if (Array.isArray(data.pendingCommands)) {
          for (const cmd of data.pendingCommands) {
            applyAdminOnlineCommandRef.current(cmd);
          }
        }
        if (Array.isArray(data.onlineUsers)) {
          setServerHttpOnlineUsers(
            data.onlineUsers.map((ou) => ({
              ...ou,
              userRole: ou.userRole || ou.role || 'guest',
            }))
          );
        }
      } finally {
        analyticsHeartbeatInFlightRef.current = false;
      }
    },
    [buildSelfPresencePayload, callExternalApi]
  );

  useEffect(() => {
    if (!myWsClientId || !isBrowserOnline) return;
    let cancelled = false;
    const abortController = new AbortController();
    const includeRosterNow = Boolean(isAdmin && activePage === ActivePageView.ADMIN_DASHBOARD);

    const bootTimer = window.setTimeout(() => {
      if (!cancelled) {
        void syncHttpPresenceHeartbeat(includeRosterNow, abortController.signal);
      }
    }, 2000);

    const intervalTimer = window.setInterval(() => {
      if (
        !cancelled &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible'
      ) {
        void syncHttpPresenceHeartbeat(includeRosterNow, abortController.signal);
      }
    }, 45_000);

    return () => {
      cancelled = true;
      abortController.abort();
      window.clearTimeout(bootTimer);
      window.clearInterval(intervalTimer);
    };
  }, [myWsClientId, isBrowserOnline, isAdmin, activePage, syncHttpPresenceHeartbeat]);

  // Identify current user, active page & listening track over same-browser BroadcastChannel
  useEffect(() => {
    const info = buildSelfPresencePayload();
    emitWs('presence:identify', {
      visitorId: info.visitorId,
      userId: info.userId,
      userName: info.userName,
      avatarUrl: info.avatarUrl,
      role: info.httpRole,
      activePage: info.activePage,
      listeningTrackId: isPlaying && currentTrack ? currentTrack.id : null,
      listeningTrackTitle: info.listeningTrackTitle || null,
      listeningArtistName: info.listeningArtistName || null,
    });
  }, [buildSelfPresencePayload, isPlaying, currentTrack, emitWs]);

  const dismissSyncNotice = useCallback(() => {
    setCatalogError(null);
    setDataSyncError(null);
  }, []);

  const retryFirestoreSync = useCallback(async () => {
    clearFirestoreQuotaCooldown();
    invalidateTtlCache(SETTINGS_BUNDLE_TTL_KEY);
    invalidateTtlCache(TOAST_CFG_TTL_KEY);
    invalidateTtlCache(PUBLISHED_LYRICS_TTL_KEY);
    invalidateTtlCache(TRACKS_FRESH_TTL_KEY);

    setCatalogLoading((prev) => (cloudTracks.length === 0 ? true : prev));
    setCatalogError(null);
    setDataSyncError(null);

    let profileRecovered = false;
    let quotaHit = false;
    const activeUser = auth.currentUser;
    if (activeUser) {
      const uid = activeUser.uid;
      try {
        await dedupeInFlight(`retry_profile:${uid}`, async () => {
          trackFirestoreRead('retry_profile', 1);
          const srv = await getDocFromServer(doc(db, 'users', uid));
          if (srv.exists()) {
            const prof = srv.data() as UserPublicProfile;
            setCurrentProfile(prof);
            persistCachedUserProfile(prof);
            profileRecovered = true;
          }
        });
      } catch (err) {
        if (isQuotaExceededError(err)) {
          quotaHit = true;
          tripFirestoreQuotaCooldown('retry_profile', String(err));
        } else {
          const restRes = await fetchFirestoreDocumentViaRest<UserPublicProfile>(
            ['users', uid],
            activeUser
          );
          if (restRes.status === 'found') {
            setCurrentProfile(restRes.data);
            persistCachedUserProfile(restRes.data);
            profileRecovered = true;
          } else if (restRes.status === 'quota_error') {
            quotaHit = true;
          }
        }
      }
    }

    const fetchWorkerCatalog = async (): Promise<boolean> => {
      try {
        const res = await fetch(resolveApiUrl('/api/public/catalog'), {
          method: 'GET',
          headers: { accept: 'application/json' },
        });
        if (!res.ok) return false;
        const payload = (await res.json().catch(() => null)) as {
          ok?: boolean;
          tracks?: Track[];
        } | null;
        const incoming = Array.isArray(payload?.tracks)
          ? payload.tracks.filter(
              (item): item is Track =>
                Boolean(
                  item &&
                    item.id &&
                    item.title &&
                    item.status === 'approved' &&
                    item.id !== 'track_1793295524457_od19v' &&
                    !item.id.startsWith('seed-') &&
                    !item.id.startsWith('track-calm-down') &&
                    item.title.toLowerCase().trim() !== 'test video'
                )
            )
          : [];
        if (incoming.length === 0) return false;
        persistCachedApprovedTracks(incoming);
        setCloudTracks((prev) => {
          const map = new Map<string, Track>();
          for (const item of prev) {
            if (item.status !== 'approved') map.set(item.id, item);
          }
          for (const item of incoming) map.set(item.id, item);
          return Array.from(map.values());
        });
        setCatalogLoading(false);
        setCatalogError(null);
        return true;
      } catch {
        return false;
      }
    };

    const connected = quotaHit ? false : await testFirestoreConnection(true);
    setSettingsRefreshNonce((prev) => prev + 1);
    setTracksRefreshNonce((prev) => prev + 1);

    if (quotaHit) {
      const recoveredViaWorker = await fetchWorkerCatalog();
      setCatalogLoading(false);
      if (recoveredViaWorker) {
        setDataSyncError(null);
        pushToast('Loaded latest releases from Kamweflex edge catalog!', 'success');
      } else {
        pushToast(
          'Cloud read quota is temporarily busy. Showing your locally saved data while it cools down.',
          'warning'
        );
      }
      return;
    }

    if (connected || profileRecovered) {
      setCatalogError(null);
      setDataSyncError(null);
      pushToast('Reconnected to Kamweflex! Refreshing live data...', 'success');
    } else {
      const recoveredViaWorker = await fetchWorkerCatalog();
      setCatalogLoading(false);
      if (recoveredViaWorker) {
        setCatalogError(null);
        setDataSyncError(null);
        pushToast('Loaded releases from Kamweflex cloud cache.', 'success');
      } else {
        if (cloudTracks.length === 0 && loadCachedApprovedTracks().length === 0) {
          setCatalogError(
            'Could not reach Kamweflex right now. Your existing account data is completely untouched — check your connection and try again.'
          );
        }
        pushToast('Still offline or unable to reach Kamweflex.', 'warning');
      }
    }
  }, [cloudTracks.length, pushToast]);

  // Refreshes the user's CURRENT page in place (re-syncs live data + replays carousel scroll cues) without ever redirecting to Homepage
  const refreshCurrentPage = useCallback(async () => {
    setCatalogError(null);
    setDataSyncError(null);
    invalidateTtlCache(SETTINGS_BUNDLE_TTL_KEY);
    invalidateTtlCache(TOAST_CFG_TTL_KEY);
    invalidateTtlCache(PUBLISHED_LYRICS_TTL_KEY);
    invalidateTtlCache(TRACKS_FRESH_TTL_KEY);
    void refreshServerTime();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kfx:refresh-current-page'));
    }
    const connected = isFirestoreQuotaCooldownActive()
      ? false
      : await testFirestoreConnection(true);
    setSettingsRefreshNonce((prev) => prev + 1);
    setTracksRefreshNonce((prev) => prev + 1);
    if (connected) {
      pushToast('Current page refreshed with latest live updates.', 'success');
    } else {
      pushToast('Could not reach cloud right now — showing cached data on this page.', 'warning');
    }
  }, [pushToast, refreshServerTime]);

  // Automatically recover catalog & profile listeners whenever network connectivity resumes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleReconnect = () => {
      if (navigator.onLine === false) return;
      if (isFirestoreQuotaCooldownActive()) return;
      if (!catalogError && !dataSyncError) return;
      setCatalogError(null);
      setDataSyncError(null);
      setTracksRefreshNonce((prev) => prev + 1);
    };

    window.addEventListener('online', handleReconnect);
    const handleVis = () => {
      if (document.visibilityState === 'visible' && (catalogError || dataSyncError)) {
        handleReconnect();
      }
    };
    document.addEventListener('visibilitychange', handleVis);
    return () => {
      window.removeEventListener('online', handleReconnect);
      document.removeEventListener('visibilitychange', handleVis);
    };
  }, [catalogError, dataSyncError]);

  const notifiedExpiredSessionRef = useRef<boolean>(false);

  // Public Settings & Published Lyrics: TTL-cached targeted reads (replaces 7 permanent snapshot streams)
  useEffect(() => {
    let cancelled = false;

    const applySettingsBundle = (bundle: CachedSettingsBundle) => {
      if (bundle.theme) {
        setThemeSettings((prev) => {
          const incoming = bundle.theme!;
          const merged = isLegacyAmberDefaultTheme(incoming)
            ? {
                ...DEFAULT_THEME_SETTINGS,
                ...prev,
                brandTitle: incoming.brandTitle || prev.brandTitle,
                brandTagline: incoming.brandTagline || prev.brandTagline,
                logoDisplayText: incoming.logoDisplayText || prev.logoDisplayText,
                announcementText: incoming.announcementText || prev.announcementText,
                announcementEnabled:
                  incoming.announcementEnabled !== undefined
                    ? incoming.announcementEnabled
                    : prev.announcementEnabled,
                announcementSpeed: incoming.announcementSpeed || prev.announcementSpeed,
                customFooterTagline: incoming.customFooterTagline || prev.customFooterTagline,
                michikaHeritageBadge:
                  incoming.michikaHeritageBadge !== undefined
                    ? incoming.michikaHeritageBadge
                    : prev.michikaHeritageBadge,
              }
            : { ...DEFAULT_THEME_SETTINGS, ...prev, ...incoming };
          persistThemeCache(merged);
          return merged;
        });
      }
      if (bundle.masterControls) {
        setMasterControls((prev) => ({ ...prev, ...bundle.masterControls }));
        if (bundle.masterControls.performanceConfig) {
          void import('../services/performanceOptimizationService')
            .then((m) => m.setCachedPerformanceSettings(bundle.masterControls?.performanceConfig))
            .catch(() => undefined);
        }
      }
      if (bundle.coinEconomy) {
        setCoinEconomy((prev) => ({ ...prev, ...bundle.coinEconomy }));
      }
      if (bundle.karaokeAiConfig) {
        setKaraokeAiConfig((prev) => ({
          ...DEFAULT_KARAOKE_AI_CONFIG,
          ...prev,
          ...bundle.karaokeAiConfig,
        }));
      }
      setSettingsLoaded(true);
      setControlsLoaded(true);
      setCoinEconomyLoaded(true);
    };

    const cachedBundle = readTtlCache<CachedSettingsBundle>(SETTINGS_BUNDLE_TTL_KEY, SETTINGS_TTL_MS);
    const staleBundleInitial =
      cachedBundle || readStaleCacheFallback<CachedSettingsBundle>(SETTINGS_BUNDLE_TTL_KEY);
    const cachedToastCfg = readTtlCache<ToastPopupSettings>(TOAST_CFG_TTL_KEY, SETTINGS_TTL_MS);
    const staleToastInitial =
      cachedToastCfg || readStaleCacheFallback<ToastPopupSettings>(TOAST_CFG_TTL_KEY);
    const cachedLyrics = readTtlCache<Record<string, SongLyricsRecord>>(
      PUBLISHED_LYRICS_TTL_KEY,
      LYRICS_TTL_MS
    );
    const staleLyricsInitial =
      cachedLyrics ||
      readStaleCacheFallback<Record<string, SongLyricsRecord>>(PUBLISHED_LYRICS_TTL_KEY);

    if (staleBundleInitial) {
      applySettingsBundle(staleBundleInitial);
    }
    if (staleToastInitial) {
      toastPopupSettingsRef.current = staleToastInitial;
      setToastPopupSettings(staleToastInitial);
    }
    if (staleLyricsInitial) {
      setSongLyricsMap((prev) => ({ ...staleLyricsInitial, ...prev }));
    }

    if (cachedBundle && cachedToastCfg && cachedLyrics) {
      return () => {
        cancelled = true;
      };
    }

    void ensureAuthReadyForFirestore().then(async (health) => {
      if (cancelled) return;
      if (health.tokenServiceDisabled && !notifiedExpiredSessionRef.current) {
        notifiedExpiredSessionRef.current = true;
        pushToastRef.current(
          'Your previous login session expired. Sign back in anytime to access your account.',
          'info'
        );
      }

      if (isFirestoreQuotaCooldownActive()) {
        const staleBundle = readStaleCacheFallback<CachedSettingsBundle>(SETTINGS_BUNDLE_TTL_KEY);
        if (staleBundle) applySettingsBundle(staleBundle);
        setSettingsLoaded(true);
        setControlsLoaded(true);
        setCoinEconomyLoaded(true);
        return;
      }

      // Targeted document reads for settings (firestore.rules enforces allow list: if false on /settings)
      if (!cachedBundle || !cachedToastCfg) {
        try {
          const { nextBundle, nextToastCfg } = await dedupeInFlight(
            'public:settings_bundle',
            async () => {
              const bundle: CachedSettingsBundle = {};
              const settingIds = [
                'global-settings',
                'master-controls',
                'coin-economy',
                'karaoke-ai-config',
              ] as const;
              const snaps = await Promise.all(
                settingIds.map((id) => getDoc(doc(db, 'settings', id)).catch(() => null))
              );
              trackFirestoreRead('public:settings', snaps.filter(Boolean).length || 1);
              snaps.forEach((docSnap) => {
                if (!docSnap || !docSnap.exists()) return;
                const payload = docSnap.data()?.payload as Record<string, unknown> | undefined;
                if (!payload) return;
                if (docSnap.id === 'global-settings') {
                  bundle.theme = payload as Partial<ThemeSettings>;
                } else if (docSnap.id === 'master-controls') {
                  bundle.masterControls = payload as Partial<MasterControls>;
                } else if (docSnap.id === 'coin-economy') {
                  bundle.coinEconomy = payload as Partial<CoinEconomySettings>;
                } else if (docSnap.id === 'karaoke-ai-config') {
                  bundle.karaokeAiConfig = payload as Partial<KaraokeAiSyncSettings>;
                }
              });

              let toastMerged: ToastPopupSettings | null = cachedToastCfg;
              if (!toastMerged) {
                const toastSnap = await getDoc(doc(db, 'toastPopupConfig', 'global'));
                trackFirestoreRead('public:toast_config', 1);
                if (toastSnap.exists()) {
                  toastMerged = mergeToastPopupSettings(
                    toastSnap.data() as Partial<ToastPopupSettings>
                  );
                }
              }
              return { nextBundle: bundle, nextToastCfg: toastMerged };
            }
          );

          if (!cancelled) {
            applySettingsBundle(nextBundle);
            writeTtlCache(SETTINGS_BUNDLE_TTL_KEY, nextBundle);
            if (nextToastCfg) {
              toastPopupSettingsRef.current = nextToastCfg;
              setToastPopupSettings(nextToastCfg);
              persistCachedToastPopupSettings(nextToastCfg);
              writeTtlCache(TOAST_CFG_TTL_KEY, nextToastCfg);
            }
          }
        } catch (err) {
          if (isQuotaExceededError(err)) {
            tripFirestoreQuotaCooldown('public:settings', String(err));
          } else {
            console.warn('Settings load warning:', err);
          }
          const staleBundle = readStaleCacheFallback<CachedSettingsBundle>(SETTINGS_BUNDLE_TTL_KEY);
          if (staleBundle) applySettingsBundle(staleBundle);
          setSettingsLoaded(true);
          setControlsLoaded(true);
          setCoinEconomyLoaded(true);
        }
      }

      // Bounded cursor-paginated published lyrics warm-up (capped at 80 docs, cached 10m)
      if (!cachedLyrics && !cancelled && !isFirestoreQuotaCooldownActive()) {
        try {
          const page = await fetchFirestoreCursorPage<DocumentData>({
            colRef: collection(db, 'songLyrics'),
            constraints: [where('status', '==', 'published')],
            pageSize: 80,
            label: 'public:published_lyrics',
            dedupeKey: 'public:published_lyrics',
          });
          if (!cancelled && !page.quotaBlocked) {
            const batch: Record<string, SongLyricsRecord> = {};
            page.docs.forEach((d) => {
              const rec = d.data() as SongLyricsRecord;
              if (rec?.songId && rec.visibility !== 'hidden') {
                batch[rec.songId] = rec;
              }
            });
            writeTtlCache(PUBLISHED_LYRICS_TTL_KEY, batch);
            setSongLyricsMap((prev) => ({ ...prev, ...batch }));
          }
        } catch (err) {
          if (isQuotaExceededError(err)) {
            tripFirestoreQuotaCooldown('public:published_lyrics', String(err));
          }
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [settingsRefreshNonce]);

  // Targeted On-Demand Lyrics Fetch: reads only 1 doc if user plays/opens a song not in local lyrics cache
  useEffect(() => {
    const candidateIds = Array.from(
      new Set([currentTrack?.id, karaokeStudioSongId, selectedLyricsTrack?.id].filter(Boolean))
    ) as string[];
    const missingIds = candidateIds.filter((id) => !songLyricsMap[id]);
    if (missingIds.length === 0 || isFirestoreQuotaCooldownActive()) return;

    let cancelled = false;
    void ensureAuthReadyForFirestore().then(async () => {
      if (cancelled || isFirestoreQuotaCooldownActive()) return;
      for (const songId of missingIds) {
        try {
          const rec = await dedupeInFlight(`songLyrics:${songId}`, async () => {
            trackFirestoreRead(`songLyrics:${songId}`, 1);
            const snap = await getDoc(doc(db, 'songLyrics', songId));
            return snap.exists() ? (snap.data() as SongLyricsRecord) : null;
          });
          if (
            !cancelled &&
            rec?.songId &&
            (rec.status === 'published' ||
              isAdminRef.current ||
              (currentProfileRef.current?.uid && rec.artistId === currentProfileRef.current.uid)) &&
            rec.visibility !== 'hidden'
          ) {
            setSongLyricsMap((prev) => ({ ...prev, [rec.songId]: rec }));
          }
        } catch (err) {
          if (isQuotaExceededError(err)) {
            tripFirestoreQuotaCooldown(`songLyrics:${songId}`, String(err));
            break;
          }
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, karaokeStudioSongId, selectedLyricsTrack?.id, songLyricsMap]);

  // Initial catalog loading state, edge-cache fallback on empty localStorage, & session health notification
  useEffect(() => {
    let cancelled = false;
    const hasLocalTracks = loadCachedApprovedTracks().length > 0;
    if (hasLocalTracks || isFirestoreQuotaCooldownActive()) {
      setCatalogLoading(false);
    } else {
      setCatalogLoading(true);
    }

    if (!hasLocalTracks) {
      void dedupeInFlight('worker:public:catalog', async () => {
        const res = await fetch(resolveApiUrl('/api/public/catalog'), {
          method: 'GET',
          headers: { accept: 'application/json' },
        });
        if (!res.ok) return null;
        return (await res.json().catch(() => null)) as { ok?: boolean; tracks?: Track[] } | null;
      })
        .then((payload) => {
          if (cancelled || !payload || !Array.isArray(payload.tracks)) return;
          const incoming = payload.tracks.filter(
            (item): item is Track =>
              Boolean(
                item &&
                  item.id &&
                  item.title &&
                  item.status === 'approved' &&
                  item.id !== 'track_1793295524457_od19v' &&
                  !item.id.startsWith('seed-') &&
                  !item.id.startsWith('track-calm-down') &&
                  item.title.toLowerCase().trim() !== 'test video'
              )
          );
          if (incoming.length > 0) {
            persistCachedApprovedTracks(incoming);
            setCloudTracks((prev) => {
              const map = new Map<string, Track>();
              for (const item of prev) {
                if (item.status !== 'approved') map.set(item.id, item);
              }
              for (const item of incoming) map.set(item.id, item);
              return Array.from(map.values());
            });
            setCatalogLoading(false);
            setCatalogError(null);
          }
        })
        .catch(() => {});
    }

    void ensureAuthReadyForFirestore().then((health) => {
      if (cancelled) return;
      if (health.tokenServiceDisabled && !notifiedExpiredSessionRef.current) {
        notifiedExpiredSessionRef.current = true;
        pushToastRef.current(
          'Your previous login session expired. Sign back in anytime to access your account.',
          'info'
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [tracksRefreshNonce]);

  // Auth State & Non-Destructive Profile Loading (NEVER overwrites existing users, coins, or tracks)
  useEffect(() => {
    let cancelled = false;
    let unsubAuth: (() => void) | null = null;
    let profileRetryTimer: number | null = null;

    const clearRetryTimer = () => {
      if (profileRetryTimer !== null) {
        window.clearTimeout(profileRetryTimer);
        profileRetryTimer = null;
      }
    };

    void ensureAuthReadyForFirestore().then(() => {
      if (cancelled) return;

      unsubAuth = onAuthStateChanged(auth, async (user) => {
        clearRetryTimer();
        if (cancelled) return;

        if (!user) {
          seenAdminMsgIdsRef.current = new Set();
          adminMsgInitialLoadedRef.current = false;
          setFirebaseUser(null);
          setCurrentProfile(null);
          setPrivateInfo(null);
          setMyAdminRecord(null);
          setFavoriteIds(new Set());
          setDataSyncError(null);
          setAuthReady(true);
          return;
        }

        // Verify token validity before issuing authenticated requests
        try {
          await user.getIdToken(false);
        } catch (tokenErr) {
          if (isUnrecoverableAuthTokenError(tokenErr)) {
            await signOut(auth).catch(() => {});
            if (isTokenServiceDisabledError(tokenErr) && !notifiedExpiredSessionRef.current) {
              notifiedExpiredSessionRef.current = true;
              pushToast(
                'Your previous login session expired. Sign back in anytime to continue.',
                'info'
              );
            }
            return;
          }
        }

        if (cancelled) return;
        setFirebaseUser(user);
        const uid = user.uid;

        // Instant non-blocking hydration from local cache if this user has signed in on this device before
        // Discard stale cached 'admin' role if Super Admin email is not yet verified in this session
        const rawCachedProfile = loadCachedUserProfile(uid);
        const isSuperEmailCandidate =
          user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
        const isBootstrappedSuper = Boolean(user.emailVerified === true && isSuperEmailCandidate);
        const cachedProfile =
          rawCachedProfile &&
          isSuperEmailCandidate &&
          !user.emailVerified &&
          rawCachedProfile.role === 'admin'
            ? null
            : rawCachedProfile;
        const cachedAdmin = loadCachedAdminRecord(uid);
        if (cachedProfile) {
          setCurrentProfile((prev) => (prev && prev.uid === uid ? prev : cachedProfile));
          setDataSyncError(null);
          setAuthReady(true);
        }
        if (cachedAdmin && (!isSuperEmailCandidate || user.emailVerified === true)) {
          setMyAdminRecord((prev) => prev || cachedAdmin);
        }

        const userRef = doc(db, 'users', uid);
        const privRef = doc(db, 'users', uid, 'private', 'info');
        const adminRef = doc(db, 'admins', uid);

        const hydratePrivateAndAdminDocs = async (resolvedProf: UserPublicProfile) => {
          if (cancelled || auth.currentUser?.uid !== uid || isFirestoreQuotaCooldownActive()) return;

          await dedupeInFlight(`hydrate_priv_admin:${uid}`, async () => {
            if (canWriteUserCloudData(user) && user.email) {
              let privLoaded: UserPrivateInfo | null = null;
              let privDefinitivelyMissing = false;

              const privSnap = await getDoc(privRef).catch(() => null);
              if (privSnap) {
                trackFirestoreRead(`profile_priv:${uid}`, privSnap.metadata.fromCache ? 0 : 1);
                if (privSnap.exists()) {
                  privLoaded = privSnap.data() as UserPrivateInfo;
                } else if (!privSnap.metadata.fromCache) {
                  privDefinitivelyMissing = true;
                }
              }

              if (!privLoaded && !privDefinitivelyMissing && !isFirestoreQuotaCooldownActive()) {
                const privRest = await fetchFirestoreDocumentViaRest<UserPrivateInfo>(
                  ['users', uid, 'private', 'info'],
                  user
                );
                if (privRest.status === 'found') {
                  privLoaded = privRest.data;
                } else if (privRest.status === 'not_found') {
                  privDefinitivelyMissing = true;
                }
              }

              if (privLoaded) {
                setPrivateInfo(privLoaded);
              } else if (privDefinitivelyMissing) {
                const safeName = (
                  resolvedProf.displayName ||
                  user.displayName ||
                  'Kamweflex Member'
                ).slice(0, 100);
                await setDoc(privRef, {
                  uid,
                  email: user.email.slice(0, 190),
                  phone: '',
                  legalName: safeName,
                  bankName: 'OPay Digital',
                  accountNumber: '',
                  accountName: safeName,
                  updatedAt: serverTimestamp(),
                }).catch(() => {});
              }
            }

            if (isFirestoreQuotaCooldownActive()) return;
            let adminLoaded: AdminRecord | null = null;
            let adminDefinitivelyMissing = false;
            const adminSnap = await getDoc(adminRef).catch(() => null);
            if (adminSnap) {
              trackFirestoreRead(`profile_admin:${uid}`, adminSnap.metadata.fromCache ? 0 : 1);
              if (adminSnap.exists()) {
                adminLoaded = adminSnap.data() as AdminRecord;
              } else if (!adminSnap.metadata.fromCache) {
                adminDefinitivelyMissing = true;
              }
            } else {
              const adminRest = await fetchFirestoreDocumentViaRest<AdminRecord>(
                ['admins', uid],
                user
              );
              if (adminRest.status === 'found') {
                adminLoaded = adminRest.data;
              } else if (adminRest.status === 'not_found') {
                adminDefinitivelyMissing = true;
              }
            }

            if (adminLoaded) {
              setMyAdminRecord(adminLoaded);
              persistCachedAdminRecord(uid, adminLoaded);
            } else if (adminDefinitivelyMissing) {
              setMyAdminRecord(null);
              persistCachedAdminRecord(uid, null);
            }
          });
        };

        const attemptSyncProfile = async (attemptIndex: number): Promise<void> => {
          if (cancelled || auth.currentUser?.uid !== uid) return;

          if (cachedProfile && !cancelled) {
            setAuthReady(true);
          }

          if (isFirestoreQuotaCooldownActive()) {
            if (!cancelled) setAuthReady(true);
            return;
          }

          try {
            const syncOutcome = await dedupeInFlight(`profile_sync:${uid}`, async () => {
              let liveProfile: UserPublicProfile | null = null;
              let serverConfirmedNotFound = false;
              let quotaHit = false;

              try {
                trackFirestoreRead(`profile_sync:${uid}`, 1);
                const serverUserSnap = await getDocFromServer(userRef);
                if (serverUserSnap.exists()) {
                  liveProfile = serverUserSnap.data() as UserPublicProfile;
                } else {
                  serverConfirmedNotFound = true;
                }
              } catch (sdkErr) {
                if (isUnrecoverableAuthTokenError(sdkErr)) {
                  throw sdkErr;
                }
                if (isQuotaExceededError(sdkErr)) {
                  tripFirestoreQuotaCooldown(`profile_sync:${uid}`, String(sdkErr));
                  quotaHit = true;
                } else {
                  const restRes = await fetchFirestoreDocumentViaRest<UserPublicProfile>(
                    ['users', uid],
                    user
                  );
                  if (restRes.status === 'found') {
                    liveProfile = restRes.data;
                  } else if (restRes.status === 'not_found') {
                    serverConfirmedNotFound = true;
                  } else if (restRes.status === 'quota_error') {
                    quotaHit = true;
                  } else if (restRes.status === 'auth_error') {
                    try {
                      await user.getIdToken(true);
                    } catch (refreshErr) {
                      if (isUnrecoverableAuthTokenError(refreshErr)) {
                        throw refreshErr;
                      }
                    }
                    throw sdkErr;
                  } else {
                    throw sdkErr;
                  }
                }
              }

              return { liveProfile, serverConfirmedNotFound, quotaHit };
            });

            if (cancelled || auth.currentUser?.uid !== uid) return;

            if (syncOutcome.quotaHit) {
              const fallbackCached = loadCachedUserProfile(uid);
              if (fallbackCached) {
                setCurrentProfile((prev) => (prev && prev.uid === uid ? prev : fallbackCached));
                setDataSyncError(null);
              }
              return;
            }

            const { liveProfile, serverConfirmedNotFound } = syncOutcome;

            if (liveProfile) {
              setCurrentProfile(liveProfile);
              persistCachedUserProfile(liveProfile);
              setDataSyncError(null);
              void hydratePrivateAndAdminDocs(liveProfile);
              return;
            }

            if (serverConfirmedNotFound && !isRegisteringRef.current) {
              const displayName = (
                user.displayName ||
                user.email?.split('@')[0] ||
                'Kamweflex Member'
              ).slice(0, 100);
              const initialRole: UserRole = isBootstrappedSuper ? 'admin' : 'listener';
              const newProfile: UserPublicProfile = {
                uid,
                displayName,
                stageName: displayName,
                avatarUrl: (user.photoURL || '').slice(0, 4800),
                bio: `Official Kamweflex profile for ${displayName}.`,
                country: 'Nigeria',
                genre: 'Afrobeats',
                role: initialRole,
                status: 'active',
                artistVerified: isBootstrappedSuper,
                artistActivationStatus: isBootstrappedSuper ? 'approved' : 'none',
                kmCoins: 0,
                favoritesCount: 0,
                tracksCount: 0,
                rank: 100,
                adminAclUids: [],
              };

              let profilePersistedToServer = false;
              if (canWriteUserCloudData(user)) {
                const batch = writeBatch(db);
                batch.set(userRef, {
                  ...newProfile,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                if (user.email) {
                  batch.set(privRef, {
                    uid,
                    email: user.email.slice(0, 190),
                    phone: '',
                    legalName: displayName,
                    bankName: 'OPay Digital',
                    accountNumber: '',
                    accountName: displayName,
                    updatedAt: serverTimestamp(),
                  });
                }
                try {
                  await batch.commit();
                  profilePersistedToServer = true;
                } catch (batchErr) {
                  console.warn('Profile bootstrap batch warning, retrying public user doc write:', batchErr);
                  try {
                    await setDoc(userRef, {
                      ...newProfile,
                      createdAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    });
                    profilePersistedToServer = true;
                  } catch (userWriteErr) {
                    logFirestoreListenerWarning(userWriteErr, OperationType.CREATE, `users/${uid}`);
                  }
                }

                if (profilePersistedToServer && !isBootstrappedSuper) {
                  const newAccAlertId = sanitizeId(`alert_newacc_${uid.slice(0, 12)}_${Date.now()}`);
                  const newAccAlert: AdminAlert = {
                    id: newAccAlertId,
                    authorId: uid,
                    type: 'activation',
                    title: `🆕 New Account Created: ${displayName} (${initialRole})`.slice(0, 175),
                    body: `${displayName}${user.email ? ` (${user.email})` : ''} just created a new ${initialRole} account on Kamweflex.`.slice(0, 780),
                    trackBadge: `New ${initialRole.toUpperCase()} Account`,
                    uploaderName: displayName.slice(0, 115),
                    targetTab: AdminSectionTab.ALL_USERS,
                    relatedTrackId: '',
                    timeLabel: nowTimeHHMM(),
                    read: false,
                    adminAclUids: [],
                  };
                  await setDoc(doc(db, 'notifications', newAccAlertId), {
                    ...newAccAlert,
                    createdAt: serverTimestamp(),
                  }).catch(() => {});
                  emitWs('platform:event', { kind: 'admin_alert', alert: newAccAlert });
                }
              }
              setCurrentProfile(newProfile);
              if (profilePersistedToServer) {
                persistCachedUserProfile(newProfile);
                emitWs('platform:event', { kind: 'user_registered', user: newProfile });
              }
              setDataSyncError(null);
              void hydratePrivateAndAdminDocs(newProfile);
            }
          } catch (err) {
            if (isUnrecoverableAuthTokenError(err)) {
              await signOut(auth).catch(() => {});
              return;
            }
            if (isQuotaExceededError(err)) {
              tripFirestoreQuotaCooldown(`profile_sync:${uid}`, String(err));
              const fallbackCached = loadCachedUserProfile(uid);
              if (fallbackCached) {
                setCurrentProfile((prev) => (prev && prev.uid === uid ? prev : fallbackCached));
                setDataSyncError(null);
              }
              return;
            }
            console.warn('Profile server sync temporarily unavailable:', err);

            const sdkCached = await getDoc(userRef).catch(() => null);
            const fallbackCached =
              sdkCached && sdkCached.exists()
                ? (sdkCached.data() as UserPublicProfile)
                : loadCachedUserProfile(uid);

            if (fallbackCached) {
              setCurrentProfile((prev) => (prev && prev.uid === uid ? prev : fallbackCached));
              setDataSyncError(null);
            } else if (attemptIndex >= 1) {
              setDataSyncError(
                'Unable to reach Kamweflex servers to load your profile right now. Your coins, earnings, and songs are safe — retrying automatically.'
              );
            }

            // Controlled exponential backoff with jitter ONLY for non-quota transient network errors
            if (!cancelled && auth.currentUser?.uid === uid && attemptIndex < 3 && !isFirestoreQuotaCooldownActive()) {
              const backoffMs = computeBackoffWithJitterMs(attemptIndex, 3000, 30_000);
              profileRetryTimer = window.setTimeout(() => {
                if (!cancelled && auth.currentUser?.uid === uid && !isFirestoreQuotaCooldownActive()) {
                  void attemptSyncProfile(attemptIndex + 1);
                }
              }, backoffMs);
            }
          } finally {
            if (!cancelled) {
              setAuthReady(true);
            }
          }
        };

        await attemptSyncProfile(0);
      });
    });

    return () => {
      cancelled = true;
      clearRetryTimer();
      unsubAuth?.();
    };
  }, []);

  // Proactive Pre-Expiry Token Renewal Check:
  // Renews active session ~2 minutes before the 1-hour JWT expires. If GCP Token Service API is
  // disabled on the project, signs out cleanly BEFORE expiry so Firestore streams never error.
  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    let timerId: number | null = null;

    const scheduleRenewalCheck = async () => {
      try {
        const result = await firebaseUser.getIdTokenResult(false);
        if (cancelled) return;
        const expiresAtMs = Date.parse(result.expirationTime);
        if (!Number.isFinite(expiresAtMs)) return;

        const delayMs = Math.max(15_000, expiresAtMs - Date.now() - 120_000);
        timerId = window.setTimeout(async () => {
          if (cancelled || !auth.currentUser) return;
          try {
            await auth.currentUser.getIdToken(true);
            if (!cancelled) {
              void scheduleRenewalCheck();
            }
          } catch (refreshErr) {
            if (isUnrecoverableAuthTokenError(refreshErr)) {
              await signOut(auth).catch(() => {});
              pushToast(
                'Your 1-hour session ended. Please sign in again to continue managing your account.',
                'info'
              );
            }
          }
        }, delayMs);
      } catch {
        // Ignore non-critical token inspection error
      }
    };

    void scheduleRenewalCheck();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [firebaseUser, pushToast]);

  // Parse a Firestore Social Post document consistently across listener and cursor pagination
  const parseSocialPostSnapshotDoc = useCallback(
    (docSnap: QueryDocumentSnapshot<DocumentData>): SocialPostRecord => {
      const d = docSnap.data() as Record<string, unknown>;
      const rawTs = d.createdAt as Timestamp | undefined;
      const createdAtMs =
        rawTs && typeof rawTs.toMillis === 'function' ? rawTs.toMillis() : Date.now();
      return {
        id: String(d.id || docSnap.id),
        authorId: String(d.authorId || ''),
        authorName: String(d.authorName || 'Kamweflex Listener'),
        ...(typeof d.authorAvatarUrl === 'string' && d.authorAvatarUrl
          ? { authorAvatarUrl: d.authorAvatarUrl }
          : {}),
        authorRole:
          d.authorRole === 'artist' || d.authorRole === 'admin' ? d.authorRole : 'listener',
        authorVerified: Boolean(d.authorVerified),
        postType:
          d.postType === 'favorite_track' || d.postType === 'spotify_playlist'
            ? d.postType
            : 'listening_activity',
        caption: String(d.caption || ''),
        ...(typeof d.trackId === 'string' && d.trackId ? { trackId: d.trackId } : {}),
        ...(typeof d.trackTitle === 'string' && d.trackTitle
          ? { trackTitle: d.trackTitle }
          : {}),
        ...(typeof d.trackArtist === 'string' && d.trackArtist
          ? { trackArtist: d.trackArtist }
          : {}),
        ...(typeof d.trackCoverUrl === 'string' && d.trackCoverUrl
          ? { trackCoverUrl: d.trackCoverUrl }
          : {}),
        ...(typeof d.trackGenre === 'string' && d.trackGenre
          ? { trackGenre: d.trackGenre }
          : {}),
        ...(d.trackMediaType === 'audio' || d.trackMediaType === 'video'
          ? { trackMediaType: d.trackMediaType }
          : {}),
        ...(typeof d.listeningPositionLabel === 'string' && d.listeningPositionLabel
          ? { listeningPositionLabel: d.listeningPositionLabel }
          : {}),
        ...(typeof d.spotifyPlaylistId === 'string' && d.spotifyPlaylistId
          ? { spotifyPlaylistId: d.spotifyPlaylistId }
          : {}),
        ...(typeof d.spotifyPlaylistName === 'string' && d.spotifyPlaylistName
          ? { spotifyPlaylistName: d.spotifyPlaylistName }
          : {}),
        ...(typeof d.spotifyPlaylistDescription === 'string' && d.spotifyPlaylistDescription
          ? { spotifyPlaylistDescription: d.spotifyPlaylistDescription }
          : {}),
        ...(typeof d.spotifyPlaylistImageUrl === 'string' && d.spotifyPlaylistImageUrl
          ? { spotifyPlaylistImageUrl: d.spotifyPlaylistImageUrl }
          : {}),
        ...(typeof d.spotifyExternalUrl === 'string' && d.spotifyExternalUrl
          ? { spotifyExternalUrl: d.spotifyExternalUrl }
          : {}),
        ...(typeof d.spotifyEmbedUrl === 'string' && d.spotifyEmbedUrl
          ? { spotifyEmbedUrl: d.spotifyEmbedUrl }
          : {}),
        ...(typeof d.spotifyTracksTotal === 'number'
          ? { spotifyTracksTotal: d.spotifyTracksTotal }
          : {}),
        likesCount: Math.max(0, Number(d.likesCount || 0)),
        commentsCount: Math.max(0, Number(d.commentsCount || 0)),
        ...(typeof d.lastCommentId === 'string' ? { lastCommentId: d.lastCommentId } : {}),
        status: d.status === 'hidden' ? 'hidden' : 'active',
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
        createdAtMs,
      };
    },
    []
  );

  // Firebase-native real-time user notification delivery (replaces wss://.../ws user:notification)
  const deliverRealtimeUserNotifications = useCallback(
    (
      snap: import('firebase/firestore').QuerySnapshot<DocumentData>,
      initFlagRef: { current: boolean }
    ) => {
      const isInitial = !initFlagRef.current;
      if (isInitial) {
        snap.docs.forEach((d) => {
          const item = d.data() as UserNotificationItem;
          const id = item?.id || d.id;
          deliveredUserNotifIdsRef.current.add(id);
          if (item?.dedupeKey) deliveredUserNotifDedupeRef.current.add(item.dedupeKey);
        });
        initFlagRef.current = true;
        return;
      }

      const prefs = notificationPrefsRef.current;
      const myUid = currentProfileRef.current?.uid || auth.currentUser?.uid || '';

      snap.docChanges().forEach((change) => {
        if (change.type !== 'added') return;
        const incoming = change.doc.data() as UserNotificationItem;
        const notifId = incoming?.id || change.doc.id;
        if (!notifId || deliveredUserNotifIdsRef.current.has(notifId)) return;
        if (incoming.dedupeKey && deliveredUserNotifDedupeRef.current.has(incoming.dedupeKey)) {
          deliveredUserNotifIdsRef.current.add(notifId);
          return;
        }
        deliveredUserNotifIdsRef.current.add(notifId);
        if (incoming.dedupeKey) {
          deliveredUserNotifDedupeRef.current.add(incoming.dedupeKey);
        }
        if (deliveredUserNotifIdsRef.current.size > 400) {
          const first = deliveredUserNotifIdsRef.current.values().next().value;
          if (first) deliveredUserNotifIdsRef.current.delete(first);
        }

        if (incoming.read) return;
        if (myUid && incoming.senderUid && incoming.senderUid === myUid) return;

        const catAllowed =
          prefs.enabled &&
          ((incoming.category === 'new_release' && prefs.newReleases) ||
            (incoming.category === 'announcement' && prefs.announcements) ||
            (incoming.category === 'message' && prefs.messages) ||
            (incoming.category === 'account_update' && prefs.accountUpdates) ||
            !incoming.category);
        if (!catAllowed) return;

        const activityKey: PushToastOptions['activityKey'] =
          incoming.category === 'new_release'
            ? 'music_approved_by_admin'
            : incoming.category === 'message'
            ? 'important_admin_action'
            : 'admin_announcement';

        const resolvedTargetPage =
          typeof incoming.deepLinkPage === 'string' &&
          (Object.values(ActivePageView) as string[]).includes(incoming.deepLinkPage)
            ? (incoming.deepLinkPage as ActivePageView)
            : undefined;

        pushToastRef.current(
          incoming.body
            ? `${incoming.title}: ${incoming.body.slice(0, 105)}`
            : incoming.title,
          'info',
          {
            activityKey,
            dedupeKey: incoming.dedupeKey || `unotif_${notifId}`,
            priority: 'normal',
            targetPage: resolvedTargetPage,
            targetTrackId: incoming.relatedTrackId,
          }
        );

        if (
          typeof document !== 'undefined' &&
          document.visibilityState === 'hidden' &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          window.Notification.permission === 'granted' &&
          navigator.serviceWorker?.ready
        ) {
          void navigator.serviceWorker.ready
            .then((reg) =>
              reg.showNotification(incoming.title, {
                body: incoming.body,
                icon: incoming.imageUrl || BRAND_LOGO_URL,
                tag: incoming.dedupeKey || notifId,
                data: {
                  url: `/?page=${encodeURIComponent(incoming.deepLinkPage || 'home')}${
                    incoming.relatedTrackId
                      ? `&trackId=${encodeURIComponent(incoming.relatedTrackId)}`
                      : ''
                  }`,
                  page: incoming.deepLinkPage || 'home',
                  trackId: incoming.relatedTrackId || '',
                },
              })
            )
            .catch(() => {});
        }
      });
    },
    []
  );

  // Reset user-scoped notification tracking, state cleanup, and Android native FCM bridge on auth user change
  useEffect(() => {
    personalNotifInitRef.current = false;
    personalNotifCursorRef.current = null;
    adminAlertInitRef.current = false;
    deliveredAdminAlertIdsRef.current.clear();

    if (!firebaseUser?.uid) {
      setFollowingRecords([]);
      setFollowerRecords([]);
      extraUserNotifsRef.current.forEach((val, key) => {
        if (val.recipientUid !== 'all') extraUserNotifsRef.current.delete(key);
      });
      setUserNotificationsRaw((prev) => prev.filter((n) => n.recipientUid === 'all'));
      return;
    }

    if (!authReady) return;
  }, [authReady, firebaseUser]);

  // Unified memoized Firestore onSnapshot subscription descriptors (ZERO raw scattered listeners)
  const adminAreaActive = activePage === ActivePageView.ADMIN_DASHBOARD || showAdminAlertsModal;
  const followGraphNeeded =
    activePage === ActivePageView.HOME ||
    activePage === ActivePageView.SOCIAL_FEED ||
    activePage === ActivePageView.LIVE_BROADCAST ||
    Boolean(publicArtistModalProfile);

  const firestoreSubscriptionDescriptors = useMemo<FirestoreSubscriptionDescriptor<DocumentData>[]>(() => {
    const uid = firebaseUser?.uid || '';
    const hasAuthUser = Boolean(authReady && uid);
    const list: FirestoreSubscriptionDescriptor<DocumentData>[] = [];

    // 1. Public Approved Catalog Stream (bounded limit(120) + cursor captured for pagination)
    list.push({
      key: 'public:approved_tracks',
      signature: `approved:v1:${tracksRefreshNonce}`,
      label: 'public:approved_tracks',
      operationType: OperationType.LIST,
      path: 'tracks',
      enabled: true,
      target: query(collection(db, 'tracks'), where('status', '==', 'approved'), limit(120)),
      onData: (rawSnap) => {
        const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
        if (snap.empty && snap.metadata.fromCache) {
          if (loadCachedApprovedTracks().length > 0) {
            setCatalogLoading(false);
          }
          return;
        }
        const docsList = snap.docs;
        tracksCursorRef.current = docsList.length > 0 ? docsList[docsList.length - 1] : null;
        setHasMoreTracks(docsList.length >= 120);

        const items: Track[] = [];
        docsList.forEach((docSnap) => {
          items.push(docSnap.data() as Track);
        });
        persistCachedApprovedTracks(items);
        writeTtlCache(TRACKS_FRESH_TTL_KEY, Date.now());
        setCloudTracks((prev) => {
          const map = new Map<string, Track>();
          for (const item of prev) {
            if (item.status !== 'approved') map.set(item.id, item);
          }
          extraPaginatedTracksRef.current.forEach((item) => map.set(item.id, item));
          for (const item of items) {
            map.set(item.id, item);
          }
          return Array.from(map.values());
        });
        setCatalogLoading(false);
        setCatalogError(null);
      },
      onError: (err) => {
        if (loadCachedApprovedTracks().length > 0) {
          setCatalogLoading(false);
          return;
        }
        void dedupeInFlight('worker:public:catalog', async () => {
          const res = await fetch(resolveApiUrl('/api/public/catalog'), {
            method: 'GET',
            headers: { accept: 'application/json' },
          });
          if (!res.ok) return null;
          return (await res.json().catch(() => null)) as { ok?: boolean; tracks?: Track[] } | null;
        })
          .then((payload) => {
            const incoming = Array.isArray(payload?.tracks)
              ? payload.tracks.filter(
                  (item): item is Track =>
                    Boolean(
                      item &&
                        item.id &&
                        item.title &&
                        item.status === 'approved' &&
                        item.id !== 'track_1793295524457_od19v' &&
                        !item.id.startsWith('seed-') &&
                        !item.id.startsWith('track-calm-down') &&
                        item.title.toLowerCase().trim() !== 'test video'
                    )
                )
              : [];
            if (incoming.length > 0) {
              persistCachedApprovedTracks(incoming);
              setCloudTracks((prev) => {
                const map = new Map<string, Track>();
                for (const item of prev) {
                  if (item.status !== 'approved') map.set(item.id, item);
                }
                for (const item of incoming) map.set(item.id, item);
                return Array.from(map.values());
              });
              setCatalogLoading(false);
              setCatalogError(null);
              return;
            }
            setCatalogLoading(false);
            const errorCode = String((err as Error & { code?: string }).code || 'unknown');
            const errorMessage = String(err.message || 'No additional error details were provided.')
              .replace(/https?:\/\/\S+/g, '[link]')
              .slice(0, 180);
            console.error('[KamweFlex catalog] Firestore subscription failed:', {
              code: errorCode,
              message: errorMessage,
            });
            setCatalogError(
              isQuotaExceededError(err)
                ? 'Daily cloud read quota is temporarily busy. Your uploaded tracks are safe — tap Retry Sync in a moment.'
                : `Unable to load the music catalog. Your uploaded tracks are not deleted. Error: ${errorCode} — ${errorMessage}. Tap Retry Sync.`
            );
          })
          .catch(() => {
            setCatalogLoading(false);
            setCatalogError(
              'Unable to load the music catalog right now. Your uploaded tracks are safe — tap Retry Sync.'
            );
          });
      },
    });

    // 2. Firebase-Native Real-Time Broadcast Notifications Stream (limit(60) + cursor)
    list.push({
      key: 'notifs:broadcast',
      signature: `bcast:v1:${authReady ? '1' : '0'}`,
      label: 'notifs:broadcast',
      operationType: OperationType.LIST,
      path: 'userNotifications',
      enabled: Boolean(authReady),
      target: query(
        collection(db, 'userNotifications'),
        where('recipientUid', '==', 'all'),
        limit(60)
      ),
      onData: (rawSnap) => {
        const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
        deliverRealtimeUserNotifications(snap, bcastNotifInitRef);
        const docsList = snap.docs;
        if (!broadcastNotifCursorRef.current && docsList.length > 0) {
          broadcastNotifCursorRef.current = docsList[docsList.length - 1];
        }
        setHasMoreUserNotifications(
          docsList.length >= 60 || Boolean(personalNotifCursorRef.current && hasMoreUserNotifications)
        );
        const items: UserNotificationItem[] = docsList.map(
          (d) => d.data() as UserNotificationItem
        );
        setUserNotificationsRaw((prev) => {
          const map = new Map<string, UserNotificationItem>();
          for (const p of prev) {
            if (p.recipientUid !== 'all') map.set(p.id, p);
          }
          extraUserNotifsRef.current.forEach((it) => {
            if (it.recipientUid === 'all') map.set(it.id, it);
          });
          for (const it of items) map.set(it.id, it);
          return Array.from(map.values())
            .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a))
            .slice(0, 300);
        });
      },
    });

    // 3. Social Feed Posts Stream (Mounted ONLY on Social Feed page, bounded limit(40) + cursor)
    list.push({
      key: 'social:posts',
      signature: `social_posts:v1:${activePage === ActivePageView.SOCIAL_FEED ? 'on' : 'off'}`,
      label: 'social:posts',
      operationType: OperationType.LIST,
      path: 'socialPosts',
      enabled: Boolean(authReady && activePage === ActivePageView.SOCIAL_FEED),
      target: query(collection(db, 'socialPosts'), where('status', '==', 'active'), limit(40)),
      onData: (rawSnap) => {
        const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
        const docsList = snap.docs;
        socialPostsCursorRef.current = docsList.length > 0 ? docsList[docsList.length - 1] : null;
        setHasMoreSocialPosts(docsList.length >= 40);

        const parsed = docsList.map(parseSocialPostSnapshotDoc);
        const merged = new Map<string, SocialPostRecord>();
        extraSocialPostsRef.current.forEach((item) => merged.set(item.id, item));
        parsed.forEach((item) => merged.set(item.id, item));
        const finalPosts = Array.from(merged.values()).sort(
          (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
        );
        persistCachedSocialPosts(finalPosts);
        setSocialPosts(finalPosts);
        setSocialFeedLoading(false);
      },
      onError: () => {
        setSocialFeedLoading(false);
      },
    });

    // 3b. Global 16-DSP Music Distribution Releases Stream
    list.push({
      key: 'distribution:releases',
      signature: `dist_rel:v2:${authReady ? '1' : '0'}:${uid}:${isSuperAdmin ? 'sa' : 'pub'}`,
      label: 'distribution:releases',
      operationType: OperationType.LIST,
      path: 'distributionReleases',
      enabled: Boolean(authReady),
      target: isSuperAdmin
        ? query(collection(db, 'distributionReleases'), limit(150))
        : query(
            collection(db, 'distributionReleases'),
            where('overallStatus', 'in', [
              'queued_ddex',
              'submitted_to_aggregator',
              'api_submitted',
              'live_verified',
            ]),
            limit(150)
          ),
      onData: (rawSnap) => {
        const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
        const items: TrackDistributionRecord[] = [];
        snap.forEach((d) => {
          items.push(d.data() as TrackDistributionRecord);
        });
        setCloudDistributionReleases((prev) => {
          if (isSuperAdmin) return items;
          const map = new Map<string, TrackDistributionRecord>();
          for (const existingItem of prev) {
            if (existingItem.uploaderId === uid) {
              map.set(existingItem.trackId || existingItem.id, existingItem);
            }
          }
          for (const item of items) {
            map.set(item.trackId || item.id, item);
          }
          return Array.from(map.values());
        });
      },
    });

    if (hasAuthUser && !isSuperAdmin) {
      list.push({
        key: 'distribution:own_releases',
        signature: `dist_own:v1:${uid}`,
        label: 'distribution:own_releases',
        operationType: OperationType.LIST,
        path: 'distributionReleases/own',
        enabled: Boolean(authReady && hasAuthUser),
        target: query(
          collection(db, 'distributionReleases'),
          where('uploaderId', '==', uid),
          limit(100)
        ),
        onData: (rawSnap) => {
          const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
          const ownItems: TrackDistributionRecord[] = [];
          snap.forEach((d) => {
            ownItems.push(d.data() as TrackDistributionRecord);
          });
          setCloudDistributionReleases((prev) => {
            const map = new Map<string, TrackDistributionRecord>();
            for (const existingItem of prev) {
              if (existingItem.uploaderId !== uid) {
                map.set(existingItem.trackId || existingItem.id, existingItem);
              }
            }
            for (const item of ownItems) {
              map.set(item.trackId || item.id, item);
            }
            return Array.from(map.values());
          });
        },
      });
    }

    // 4. Personal Authenticated User Listeners
    if (hasAuthUser) {
      list.push(
        {
          key: 'user:profile',
          signature: `profile:${uid}`,
          label: 'user:profile',
          operationType: OperationType.GET,
          path: `users/${uid}`,
          enabled: true,
          target: doc(db, 'users', uid),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').DocumentSnapshot<DocumentData>;
            if (snap.exists()) {
              const prof = snap.data() as UserPublicProfile;
              setCurrentProfile(prof);
              persistCachedUserProfile(prof);
              setDataSyncError(null);
              if (prof.status === 'banned') {
                pushToastRef.current(
                  'Your account has been banned by Kamweflex Administration.',
                  'error'
                );
                setActivePageState(ActivePageView.HOME);
              }
            } else if (
              !snap.metadata.fromCache &&
              !isRegisteringRef.current &&
              auth.currentUser?.uid === uid &&
              !profileAutoHealAttemptedRef.current.has(uid)
            ) {
              profileAutoHealAttemptedRef.current.add(uid);
              const u = auth.currentUser;
              const isVerifiedSuper = Boolean(
                u.emailVerified === true &&
                  u.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()
              );
              const safeName = (
                currentProfileRef.current?.displayName ||
                u.displayName ||
                u.email?.split('@')[0] ||
                'Kamweflex Member'
              )
                .trim()
                .slice(0, 100) || 'Kamweflex Member';
              const healRole: UserRole = isVerifiedSuper
                ? 'admin'
                : currentProfileRef.current?.role === 'artist'
                ? 'artist'
                : 'listener';
              const healedProfile: UserPublicProfile = {
                uid,
                displayName: safeName,
                stageName: (currentProfileRef.current?.stageName || safeName).slice(0, 100),
                avatarUrl: (currentProfileRef.current?.avatarUrl || u.photoURL || '').slice(0, 4800),
                bio: (currentProfileRef.current?.bio || `Official Kamweflex profile for ${safeName}.`).slice(0, 950),
                country: (currentProfileRef.current?.country || 'Nigeria').slice(0, 75),
                genre: (currentProfileRef.current?.genre || 'Afrobeats').slice(0, 75),
                role: healRole,
                status: 'active',
                artistVerified: isVerifiedSuper,
                artistActivationStatus: isVerifiedSuper
                  ? 'approved'
                  : healRole === 'artist'
                  ? 'approved'
                  : 'none',
                kmCoins: 0,
                favoritesCount: 0,
                tracksCount: 0,
                rank: 100,
                adminAclUids: [],
              };
              void setDoc(doc(db, 'users', uid), {
                ...healedProfile,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }).catch((healErr) => {
                logFirestoreListenerWarning(healErr, OperationType.CREATE, `users/${uid}`);
              });
            }
          },
        },
        {
          key: 'user:admin_record',
          signature: `admin_rec:${uid}`,
          label: 'user:admin_record',
          operationType: OperationType.GET,
          path: `admins/${uid}`,
          enabled: true,
          target: doc(db, 'admins', uid),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').DocumentSnapshot<DocumentData>;
            const rec = snap.exists() ? (snap.data() as AdminRecord) : null;
            setMyAdminRecord(rec);
            persistCachedAdminRecord(uid, rec);
          },
        },
        {
          key: 'user:private_info',
          signature: `priv_info:${uid}`,
          label: 'user:private_info',
          operationType: OperationType.GET,
          path: `users/${uid}/private/info`,
          enabled: true,
          target: doc(db, 'users', uid, 'private', 'info'),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').DocumentSnapshot<DocumentData>;
            if (snap.exists()) setPrivateInfo(snap.data() as UserPrivateInfo);
          },
        },
        {
          key: 'user:favorites',
          signature: `favs:${uid}`,
          label: 'user:favorites',
          operationType: OperationType.LIST,
          path: `users/${uid}/favorites`,
          enabled: true,
          target: query(collection(db, 'users', uid, 'favorites'), where('uid', '==', uid), limit(200)),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const next = new Set<string>();
            snap.forEach((d) => next.add(d.id));
            setFavoriteIds(next);
          },
        },
        {
          key: 'user:own_tracks',
          signature: `own_tracks:${uid}`,
          label: 'user:own_tracks',
          operationType: OperationType.LIST,
          path: 'tracks',
          enabled: true,
          target: query(collection(db, 'tracks'), where('uploaderId', '==', uid), limit(100)),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const ownTracks: Track[] = [];
            snap.forEach((d) => ownTracks.push(d.data() as Track));
            setCloudTracks((prev) => {
              const map = new Map<string, Track>();
              for (const item of prev) map.set(item.id, item);
              for (const item of ownTracks) map.set(item.id, item);
              return Array.from(map.values());
            });
          },
        },
        {
          key: 'user:own_lyrics',
          signature: `own_lyrics:${uid}`,
          label: 'user:own_lyrics',
          operationType: OperationType.LIST,
          path: 'songLyrics',
          enabled: true,
          target: query(collection(db, 'songLyrics'), where('artistId', '==', uid), limit(80)),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const ownLyrics: Record<string, SongLyricsRecord> = {};
            snap.forEach((d) => {
              const rec = d.data() as SongLyricsRecord;
              if (rec?.songId) ownLyrics[rec.songId] = rec;
            });
            setSongLyricsMap((prev) => ({ ...prev, ...ownLyrics }));
          },
        },
        {
          key: 'user:playlists',
          signature: `playlists:${uid}`,
          label: 'user:playlists',
          operationType: OperationType.LIST,
          path: `users/${uid}/playlists`,
          enabled: true,
          target: query(collection(db, 'users', uid, 'playlists'), where('uid', '==', uid), limit(50)),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const items: UserPlaylist[] = [];
            snap.forEach((d) => items.push(d.data() as UserPlaylist));
            setPlaylists(items);
          },
        },
        {
          key: 'user:stream_charges',
          signature: `stream_charges:${uid}`,
          label: 'user:stream_charges',
          operationType: OperationType.LIST,
          path: `users/${uid}/streamCharges`,
          enabled: true,
          target: query(
            collection(db, 'users', uid, 'streamCharges'),
            where('uid', '==', uid),
            limit(150)
          ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const map: Record<string, StreamChargeProgress> = {};
            snap.forEach((d) => {
              const item = d.data() as StreamChargeProgress;
              map[item.trackId || d.id] = item;
            });
            setStreamCharges(map);
          },
        },
        {
          key: 'notifs:states',
          signature: `notif_states:${uid}`,
          label: 'notifs:states',
          operationType: OperationType.LIST,
          path: `users/${uid}/notificationStates`,
          enabled: true,
          target: query(collection(db, 'users', uid, 'notificationStates'), limit(120)),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const cloudRead = new Set<string>();
            const cloudDismissed = new Set<string>();
            snap.forEach((d) => {
              const data = d.data();
              if (data?.read) cloudRead.add(d.id);
              if (data?.dismissed) cloudDismissed.add(d.id);
            });
            if (cloudRead.size > 0) {
              setReadNotifIds((prev) => {
                const next = new Set(prev);
                cloudRead.forEach((id) => next.add(id));
                persistReadNotificationIds(next);
                return next;
              });
            }
            if (cloudDismissed.size > 0) {
              setDismissedNotifIds((prev) => {
                const next = new Set(prev);
                cloudDismissed.forEach((id) => next.add(id));
                persistDismissedNotificationIds(next);
                return next;
              });
            }
          },
        },
        {
          key: 'notifs:personal',
          signature: `notif_personal:${uid}`,
          label: 'notifs:personal',
          operationType: OperationType.LIST,
          path: 'userNotifications',
          enabled: true,
          target: query(
            collection(db, 'userNotifications'),
            where('recipientUid', '==', uid),
            limit(60)
          ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            deliverRealtimeUserNotifications(snap, personalNotifInitRef);
            const docsList = snap.docs;
            if (!personalNotifCursorRef.current && docsList.length > 0) {
              personalNotifCursorRef.current = docsList[docsList.length - 1];
            }
            if (docsList.length >= 60) {
              setHasMoreUserNotifications(true);
            }
            const items: UserNotificationItem[] = docsList.map(
              (d) => d.data() as UserNotificationItem
            );
            setUserNotificationsRaw((prev) => {
              const map = new Map<string, UserNotificationItem>();
              for (const p of prev) {
                if (p.recipientUid === 'all') map.set(p.id, p);
              }
              extraUserNotifsRef.current.forEach((it) => {
                if (it.recipientUid === uid) map.set(it.id, it);
              });
              for (const it of items) map.set(it.id, it);
              return Array.from(map.values())
                .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a))
                .slice(0, 300);
            });
          },
        }
      );

      // 5. Follow Graph Listeners (Mounted ONLY on Social Feed or Public Artist Modal)
      list.push(
        {
          key: 'social:following',
          signature: `following:${uid}:${followGraphNeeded ? '1' : '0'}`,
          label: 'social:following',
          operationType: OperationType.LIST,
          path: 'userFollows/following',
          enabled: followGraphNeeded,
          target: query(collection(db, 'userFollows'), where('followerId', '==', uid), limit(100)),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const items: UserFollowRecord[] = snap.docs.map((dSnap) => {
              const d = dSnap.data() as Record<string, unknown>;
              return {
                id: String(d.id || dSnap.id),
                followerId: String(d.followerId || uid),
                followerName: String(d.followerName || ''),
                ...(typeof d.followerAvatarUrl === 'string' && d.followerAvatarUrl
                  ? { followerAvatarUrl: d.followerAvatarUrl }
                  : {}),
                followingId: String(d.followingId || ''),
                followingName: String(d.followingName || ''),
                ...(typeof d.followingAvatarUrl === 'string' && d.followingAvatarUrl
                  ? { followingAvatarUrl: d.followingAvatarUrl }
                  : {}),
                status: 'active',
                createdAt: d.createdAt,
              };
            });
            setFollowingRecords(items);
          },
        },
        {
          key: 'social:followers',
          signature: `followers:${uid}:${followGraphNeeded ? '1' : '0'}`,
          label: 'social:followers',
          operationType: OperationType.LIST,
          path: 'userFollows/followers',
          enabled: followGraphNeeded,
          target: query(collection(db, 'userFollows'), where('followingId', '==', uid), limit(100)),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const items: UserFollowRecord[] = snap.docs.map((dSnap) => {
              const d = dSnap.data() as Record<string, unknown>;
              return {
                id: String(d.id || dSnap.id),
                followerId: String(d.followerId || ''),
                followerName: String(d.followerName || ''),
                ...(typeof d.followerAvatarUrl === 'string' && d.followerAvatarUrl
                  ? { followerAvatarUrl: d.followerAvatarUrl }
                  : {}),
                followingId: String(d.followingId || uid),
                followingName: String(d.followingName || ''),
                ...(typeof d.followingAvatarUrl === 'string' && d.followingAvatarUrl
                  ? { followingAvatarUrl: d.followingAvatarUrl }
                  : {}),
                status: 'active',
                createdAt: d.createdAt,
              };
            });
            setFollowerRecords(items);
          },
        }
      );

      // 6. Active Live Broadcasts, Recent Ended Broadcasts, Comments, Viewers, Reports & Virtual Gift Catalog
      const liveBcastFeedEnabled = Boolean(
        authReady &&
          (adminAreaActive ||
            activePage === ActivePageView.ARTIST_DASHBOARD ||
            activePage === ActivePageView.LIVE_BROADCAST ||
            activePage === ActivePageView.HOME)
      );
      const giftCatalogEnabled = Boolean(
        authReady && (adminAreaActive || activePage === ActivePageView.LIVE_BROADCAST)
      );
      const activeBroadcastId = activeLiveBroadcast?.id || '';
      list.push(
        {
          key: 'liveBroadcasts:active',
          signature: `live_bcasts:${uid}:${liveBcastFeedEnabled ? '1' : '0'}`,
          label: 'liveBroadcasts:active',
          operationType: OperationType.LIST,
          path: 'liveBroadcasts',
          enabled: liveBcastFeedEnabled,
          target: query(
            collection(db, 'liveBroadcasts'),
            where('status', '==', 'live'),
            where('visibility', '==', 'public'),
            limit(30)
          ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const now = getServerNowMs();
            const docsList: LiveBroadcastSession[] = [];
            snap.forEach((d) => {
              const item = d.data() as LiveBroadcastSession;
              if (isLiveBroadcastSessionActive(item, now, endedBroadcastTombstonesRef.current)) {
                docsList.push(item);
              }
            });
            setLiveBroadcasts(() => {
              const localActive = activeLiveBroadcastRef.current;
              const candidates = [...docsList];
              if (
                localActive &&
                isBroadcastingLiveRef.current &&
                !endedBroadcastTombstonesRef.current.has(localActive.id) &&
                !candidates.some((item) => item.id === localActive.id)
              ) {
                candidates.unshift({
                  ...localActive,
                  lastHeartbeatMs: Math.max(localActive.lastHeartbeatMs || 0, now),
                });
              }
              const nextLive = filterActiveLiveBroadcasts(
                candidates,
                now,
                endedBroadcastTombstonesRef.current
              ).sort((a, b) => (b.startedAtMs || 0) - (a.startedAtMs || 0));
              persistCachedLiveBroadcastList(CACHED_LIVE_BROADCASTS_KEY, nextLive);
              return nextLive;
            });
          },
        },
        {
          key: 'liveBroadcasts:recent',
          signature: `recent_lives:${liveBcastFeedEnabled ? '1' : '0'}`,
          label: 'liveBroadcasts:recent',
          operationType: OperationType.LIST,
          path: 'liveBroadcasts/recent',
          enabled: liveBcastFeedEnabled,
          target: query(
            collection(db, 'liveBroadcasts'),
            where('status', '==', 'ended'),
            where('visibility', '==', 'public'),
            limit(35)
          ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const now = getServerNowMs();
            const endedList: LiveBroadcastSession[] = [];
            snap.forEach((d) => {
              const item = d.data() as LiveBroadcastSession;
              endedList.push({
                ...item,
                status: 'ended',
                endedAtMs: item.endedAtMs || item.lastHeartbeatMs || item.startedAtMs || now,
              });
            });
            setInactiveLiveBroadcasts((prev) => {
              const map = new Map<string, LiveBroadcastSession>();
              for (const b of prev) map.set(b.id, b);
              for (const b of endedList) map.set(b.id, b);
              const nextRecent = Array.from(map.values())
                .filter((b) => b.status === 'ended')
                .sort(
                  (a, b) =>
                    (b.endedAtMs || b.startedAtMs || 0) - (a.endedAtMs || a.startedAtMs || 0)
                )
                .slice(0, 30);
              persistCachedLiveBroadcastList(CACHED_RECENT_LIVES_KEY, nextRecent);
              return nextRecent;
            });
          },
        },
        {
          key: 'giftCatalog:all',
          signature: `gift_cat:${uid}:${isSuperAdmin ? 'sa' : 'std'}:${giftCatalogEnabled ? '1' : '0'}`,
          label: 'giftCatalog:all',
          operationType: OperationType.LIST,
          path: 'giftCatalog',
          enabled: giftCatalogEnabled,
          target: isSuperAdmin
            ? query(collection(db, 'giftCatalog'), limit(60))
            : query(collection(db, 'giftCatalog'), where('enabled', '==', true), limit(60)),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            if (snap.empty) {
              setGiftCatalog((prev) => (prev.length > 0 ? prev : KAMWEFLEX_DEFAULT_GIFTS));
              return;
            }
            const items: GiftCatalogItem[] = [];
            snap.forEach((d) => {
              const g = d.data() as GiftCatalogItem;
              items.push({
                ...g,
                svgKey: g.svgKey || resolveGiftVisualKey(g.id, g.name),
                category: g.category || 'Popular',
              });
            });
            items.sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99) || a.priceCoins - b.priceCoins);
            setGiftCatalog(items);
          },
        },
        {
          key: 'liveBroadcast:comments',
          signature: `bcast_comments:${uid}:${activeBroadcastId || 'none'}`,
          label: 'liveBroadcast:comments',
          operationType: OperationType.LIST,
          path: activeBroadcastId ? `liveBroadcasts/${activeBroadcastId}/comments` : 'liveBroadcasts/none/comments',
          enabled: Boolean(authReady && activeBroadcastId),
          target: query(
            collection(db, 'liveBroadcasts', activeBroadcastId || 'none', 'comments'),
            orderBy('createdAtMs', 'desc'),
            limit(100)
          ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const items: LiveBroadcastComment[] = [];
            snap.forEach((d) => {
              const raw = d.data() as LiveBroadcastComment & { createdAt?: { toMillis?: () => number } };
              items.push({
                ...raw,
                createdAtMs: raw.createdAt?.toMillis?.() || raw.createdAtMs || 0,
              });
            });
            setBroadcastComments((prev) => {
              const nowMs = Date.now();
              const byId = new Map<string, LiveBroadcastComment>();
              // Keep recent optimistic comments for 15s while Firestore echoes
              for (const existing of prev) {
                if (
                  existing.broadcastId === activeBroadcastId &&
                  nowMs - (existing.createdAtMs || 0) < 15_000
                ) {
                  byId.set(existing.id, existing);
                }
              }
              for (const item of items) {
                byId.set(item.id, item);
              }
              return Array.from(byId.values())
                .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0))
                .slice(-100);
            });
          },
        },
        {
          key: 'liveBroadcast:viewers',
          signature: `bcast_viewers:${uid}:${activeBroadcastId || 'none'}`,
          label: 'liveBroadcast:viewers',
          operationType: OperationType.LIST,
          path: activeBroadcastId ? `liveBroadcasts/${activeBroadcastId}/viewers` : 'liveBroadcasts/none/viewers',
          enabled: Boolean(authReady && hasAuthUser && activeBroadcastId),
          target: query(
            collection(db, 'liveBroadcasts', activeBroadcastId || 'none', 'viewers'),
            limit(100)
          ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const viewersList: LiveBroadcastViewer[] = [];
            snap.forEach((d) => {
              const v = d.data() as LiveBroadcastViewer;
              if (v?.uid) viewersList.push(v);
            });
            firestoreBroadcastViewersRef.current = viewersList;
            const merged = mergeDeduplicatedBroadcastViewers(
              viewersList,
              serverBroadcastViewersRef.current,
              activeLiveBroadcastRef.current?.artistId,
              getServerNowMs()
            );
            setBroadcastViewers(merged);
          },
        },
        {
          key: 'liveBroadcast:guests',
          signature: `bcast_guests:${uid}:${activeBroadcastId || 'none'}`,
          label: 'liveBroadcast:guests',
          operationType: OperationType.LIST,
          path: activeBroadcastId ? `liveBroadcasts/${activeBroadcastId}/guests` : 'liveBroadcasts/none/guests',
          enabled: Boolean(authReady && activeBroadcastId),
          target: query(
            collection(db, 'liveBroadcasts', activeBroadcastId || 'none', 'guests'),
            limit(60)
          ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const listGuests: LiveStageGuestRecord[] = [];
            snap.forEach((d) => {
              const raw = d.data() as Partial<LiveStageGuestRecord>;
              if (!raw?.status) return;
              listGuests.push({
                uid: raw.uid || d.id,
                broadcastId: raw.broadcastId || activeBroadcastId,
                displayName: raw.displayName || 'Guest',
                avatarUrl: raw.avatarUrl,
                role: raw.role || 'listener',
                status: raw.status,
                seatIndex: typeof raw.seatIndex === 'number' ? raw.seatIndex : 1,
                cameraEnabled: raw.cameraEnabled !== false,
                micMuted: Boolean(raw.micMuted),
                cheersCount: typeof raw.cheersCount === 'number' ? raw.cheersCount : 0,
                joinedAtMs: typeof raw.joinedAtMs === 'number' ? raw.joinedAtMs : 0,
              });
            });
            listGuests.sort((a, b) => (a.seatIndex - b.seatIndex) || (a.joinedAtMs - b.joinedAtMs));
            setLiveStageGuests(listGuests);
          },
        },
        {
          key: 'liveBroadcast:songRequests',
          signature: `bcast_reqs:${uid}:${activeBroadcastId || 'none'}`,
          label: 'liveBroadcast:songRequests',
          operationType: OperationType.LIST,
          path: activeBroadcastId ? `liveBroadcasts/${activeBroadcastId}/songRequests` : 'liveBroadcasts/none/songRequests',
          enabled: Boolean(authReady && activeBroadcastId),
          target: query(
            collection(db, 'liveBroadcasts', activeBroadcastId || 'none', 'songRequests'),
            limit(60)
          ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const reqs: LiveSongRequestRecord[] = [];
            snap.forEach((d) => {
              const raw = d.data() as Record<string, unknown>;
              const title = String(raw.trackTitle || raw.songTitle || '').trim();
              if (!title) return;
              reqs.push({
                id: String(raw.id || d.id),
                broadcastId: String(raw.broadcastId || activeBroadcastId),
                requesterUid: String(raw.requesterUid || raw.requesterId || ''),
                requesterId: String(raw.requesterUid || raw.requesterId || ''),
                requesterName: String(raw.requesterName || 'Fan'),
                trackId: typeof raw.trackId === 'string' ? raw.trackId : undefined,
                trackTitle: title,
                songTitle: title,
                artistName: typeof raw.artistName === 'string' ? raw.artistName : undefined,
                status: String(raw.status || 'pending'),
                createdAtMs: Number(raw.createdAtMs || 0),
              });
            });
            reqs.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
            setLiveSongRequests(reqs);
          },
        },
        {
          key: 'liveBroadcast:challenges',
          signature: `bcast_challenges:${uid}:${activeBroadcastId || 'none'}`,
          label: 'liveBroadcast:challenges',
          operationType: OperationType.LIST,
          path: activeBroadcastId ? `liveBroadcasts/${activeBroadcastId}/challenges` : 'liveBroadcasts/none/challenges',
          enabled: Boolean(authReady && activeBroadcastId),
          target: query(
            collection(db, 'liveBroadcasts', activeBroadcastId || 'none', 'challenges'),
            limit(30)
          ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const listCh: LiveMusicChallengeSummaryRecord[] = [];
            snap.forEach((d) => {
              const raw = d.data() as Record<string, unknown>;
              if (!raw?.title) return;
              listCh.push({
                id: String(raw.id || d.id),
                broadcastId: String(raw.broadcastId || activeBroadcastId),
                creatorId: typeof raw.creatorId === 'string' ? raw.creatorId : undefined,
                creatorName: typeof raw.creatorName === 'string' ? raw.creatorName : undefined,
                title: String(raw.title || 'Live Challenge'),
                category: String(raw.category || 'Freestyle'),
                status: String(raw.status || 'active'),
                giftId: typeof raw.giftId === 'string' ? raw.giftId : undefined,
                giftName: String(raw.giftName || 'Live Gift'),
                giftEmoji: String(raw.giftEmoji || '🎁'),
                prizeCoins: Number(raw.prizeCoins || 0),
                contestantUids: Array.isArray(raw.contestantUids) ? raw.contestantUids.map(String) : [],
                contestantNames: Array.isArray(raw.contestantNames) ? raw.contestantNames.map(String) : [],
                contestantVotes:
                  raw.contestantVotes && typeof raw.contestantVotes === 'object'
                    ? (raw.contestantVotes as Record<string, number>)
                    : {},
                voterSelections:
                  raw.voterSelections && typeof raw.voterSelections === 'object'
                    ? (raw.voterSelections as Record<string, string>)
                    : {},
                durationSeconds: typeof raw.durationSeconds === 'number' ? raw.durationSeconds : undefined,
                endsAtMs: typeof raw.endsAtMs === 'number' ? raw.endsAtMs : undefined,
                winnerUid: typeof raw.winnerUid === 'string' ? raw.winnerUid : undefined,
                winnerName: typeof raw.winnerName === 'string' ? raw.winnerName : undefined,
                winnerUids: Array.isArray(raw.winnerUids) ? raw.winnerUids.map(String) : undefined,
                winnerShares:
                  raw.winnerShares && typeof raw.winnerShares === 'object'
                    ? (raw.winnerShares as Record<string, number>)
                    : undefined,
                payoutTotalCoins: typeof raw.payoutTotalCoins === 'number' ? raw.payoutTotalCoins : undefined,
                createdAtMs: Number(raw.createdAtMs || 0),
                completedAtMs: typeof raw.completedAtMs === 'number' ? raw.completedAtMs : undefined,
              });
            });
            listCh.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
            setLiveChallenges(listCh);
          },
        },
        {
          key: 'liveBroadcast:rtcSignals',
          signature: `bcast_rtcsig:${uid}:${activeBroadcastId || 'none'}`,
          label: 'liveBroadcast:rtcSignals',
          operationType: OperationType.LIST,
          path: activeBroadcastId ? `liveBroadcasts/${activeBroadcastId}/rtcSignals` : 'liveBroadcasts/none/rtcSignals',
          enabled: Boolean(authReady && hasAuthUser && activeBroadcastId && !isLiveKitTransportActive),
          target: query(
            collection(db, 'liveBroadcasts', activeBroadcastId || 'none', 'rtcSignals'),
            where('toUid', '==', uid || '__none__'),
            limit(80)
          ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            snap.docChanges().forEach((change) => {
              if (change.type === 'added' || change.type === 'modified') {
                const sigId = change.doc.id;
                if (!handledFirestoreSignalIdsRef.current.has(sigId)) {
                  handledFirestoreSignalIdsRef.current.add(sigId);
                  if (handledFirestoreSignalIdsRef.current.size > 400) {
                    handledFirestoreSignalIdsRef.current.clear();
                    handledFirestoreSignalIdsRef.current.add(sigId);
                  }
                  void handleFirestoreRtcSignalRef.current(
                    activeBroadcastId,
                    sigId,
                    change.doc.data() as Record<string, unknown>
                  );
                }
              }
            });
          },
        },
        {
          key: 'user:received_tx',
          signature: `recv_tx:${uid}`,
          label: 'user:received_tx',
          operationType: OperationType.LIST,
          path: 'transactions/received',
          enabled: Boolean(hasAuthUser && !(isSuperAdmin && adminAreaActive)),
          target: query(collection(db, 'transactions'), where('recipientId', '==', uid), limit(60)),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const received: TransactionRecord[] = [];
            snap.forEach((d) => received.push(d.data() as TransactionRecord));
            setCloudTransactions((prev) => {
              const map = new Map<string, TransactionRecord>();
              for (const item of prev) {
                if (item.recipientId !== uid || item.userId === uid) {
                  map.set(item.id, item);
                }
              }
              for (const item of received) map.set(item.id, item);
              return Array.from(map.values());
            });
          },
        },
        {
          key: 'admin:broadcast_reports',
          signature: `bcast_reports:${uid}:${isSuperAdmin ? 'sa' : isAdmin ? 'adm' : 'usr'}:${adminAreaActive ? '1' : '0'}`,
          label: 'admin:broadcast_reports',
          operationType: OperationType.LIST,
          path: 'broadcastReports',
          enabled: Boolean(hasAuthUser && isAdmin && adminAreaActive),
          target: isSuperAdmin
            ? query(collection(db, 'broadcastReports'), limit(100))
            : query(
                collection(db, 'broadcastReports'),
                where('adminAclUids', 'array-contains', uid),
                limit(80)
              ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const listRep: BroadcastReportRecord[] = [];
            snap.forEach((d) => listRep.push(d.data() as BroadcastReportRecord));
            setBroadcastReports(listRep);
          },
        }
      );

      // 7. Role & Route-Scoped Listeners (Super Admin / Team Admin / Normal User)
      if (isSuperAdmin) {
        list.push({
          key: 'admin:notifications',
          signature: `adm_notifs:${uid}:${adminAreaActive ? '100' : '30'}`,
          label: 'admin:notifications',
          operationType: OperationType.LIST,
          path: 'notifications',
          enabled: true,
          target: query(collection(db, 'notifications'), limit(adminAreaActive ? 100 : 30)),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const isInit = !adminAlertInitRef.current;
            const all: AdminAlert[] = [];
            snap.forEach((d) => all.push(d.data() as AdminAlert));
            if (isInit) {
              all.forEach((a) => deliveredAdminAlertIdsRef.current.add(a.id));
              adminAlertInitRef.current = true;
            } else {
              snap.docChanges().forEach((ch) => {
                if (ch.type !== 'added') return;
                const alertItem = ch.doc.data() as AdminAlert;
                if (!alertItem?.id || deliveredAdminAlertIdsRef.current.has(alertItem.id)) return;
                deliveredAdminAlertIdsRef.current.add(alertItem.id);
                if (!alertItem.read && alertItem.authorId !== uid) {
                  pushToastRef.current(alertItem.title, 'info', {
                    dedupeKey: `admalert_${alertItem.id}`,
                    activityKey: 'admin_announcement',
                  });
                }
              });
            }
            setCloudAlerts(all);
          },
        });

        if (adminAreaActive) {
          list.push(
            {
              key: 'admin:tracks',
              signature: `adm_tracks:${uid}`,
              label: 'admin:tracks',
              operationType: OperationType.LIST,
              path: 'tracks',
              enabled: true,
              target: query(collection(db, 'tracks'), limit(150)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                if (snap.empty && snap.metadata.fromCache) return;
                const all: Track[] = [];
                snap.forEach((d) => all.push(d.data() as Track));
                setCloudTracks((prev) => {
                  const map = new Map<string, Track>();
                  for (const item of prev) map.set(item.id, item);
                  for (const item of all) map.set(item.id, item);
                  return Array.from(map.values());
                });
              },
            },
            {
              key: 'admin:users',
              signature: `adm_users:${uid}`,
              label: 'admin:users',
              operationType: OperationType.LIST,
              path: 'users',
              enabled: true,
              target: query(collection(db, 'users'), limit(150)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const all: UserPublicProfile[] = [];
                snap.forEach((d) => all.push(d.data() as UserPublicProfile));
                setCloudUsers(all);
              },
            },
            {
              key: 'admin:transactions',
              signature: `adm_tx:${uid}`,
              label: 'admin:transactions',
              operationType: OperationType.LIST,
              path: 'transactions',
              enabled: true,
              target: query(collection(db, 'transactions'), limit(150)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const all: TransactionRecord[] = [];
                snap.forEach((d) => all.push(d.data() as TransactionRecord));
                setCloudTransactions(all);
              },
            },
            {
              key: 'admin:verifications',
              signature: `adm_ver:${uid}`,
              label: 'admin:verifications',
              operationType: OperationType.LIST,
              path: 'verificationRequests',
              enabled: true,
              target: query(collection(db, 'verificationRequests'), limit(100)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const all: VerificationRequest[] = [];
                snap.forEach((d) => all.push(d.data() as VerificationRequest));
                setCloudVerifications(all);
              },
            },
            {
              key: 'admin:repair_requests',
              signature: `adm_rep:${uid}`,
              label: 'admin:repair_requests',
              operationType: OperationType.LIST,
              path: 'mediaRepairRequests',
              enabled: true,
              target: query(collection(db, 'mediaRepairRequests'), limit(100)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const all: MediaRepairRequest[] = [];
                snap.forEach((d) => all.push(d.data() as MediaRepairRequest));
                setCloudRepairRequests(all);
              },
            },
            {
              key: 'admin:messages',
              signature: `adm_msg:${uid}`,
              label: 'admin:messages',
              operationType: OperationType.LIST,
              path: 'messages',
              enabled: true,
              target: query(collection(db, 'messages'), limit(120)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const all: DirectMessage[] = [];
                snap.forEach((d) => all.push(d.data() as DirectMessage));
                setCloudMessages(all);
              },
            },
            {
              key: 'admin:audit_logs',
              signature: `adm_audit:${uid}`,
              label: 'admin:audit_logs',
              operationType: OperationType.LIST,
              path: 'auditLogs',
              enabled: true,
              target: query(collection(db, 'auditLogs'), limit(100)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const all: AuditLogEntry[] = [];
                snap.forEach((d) => all.push(d.data() as AuditLogEntry));
                setCloudAuditLogs(all);
              },
            },
            {
              key: 'admin:team_admins',
              signature: `adm_team:${uid}`,
              label: 'admin:team_admins',
              operationType: OperationType.LIST,
              path: 'admins',
              enabled: true,
              target: query(collection(db, 'admins'), limit(50)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const all: AdminRecord[] = [];
                snap.forEach((d) => all.push(d.data() as AdminRecord));
                setTeamAdmins(all);
              },
            },
            {
              key: 'admin:song_lyrics',
              signature: `adm_lyrics:${uid}`,
              label: 'admin:song_lyrics',
              operationType: OperationType.LIST,
              path: 'songLyrics',
              enabled: true,
              target: query(collection(db, 'songLyrics'), limit(120)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const allLyrics: Record<string, SongLyricsRecord> = {};
                snap.forEach((d) => {
                  const rec = d.data() as SongLyricsRecord;
                  if (rec?.songId) allLyrics[rec.songId] = rec;
                });
                setSongLyricsMap((prev) => ({ ...prev, ...allLyrics }));
              },
            }
          );
        } else {
          list.push(
            {
              key: 'admin_home:own_tx',
              signature: `adm_home_tx:${uid}`,
              label: 'admin_home:own_tx',
              operationType: OperationType.LIST,
              path: 'transactions/own',
              enabled: true,
              target: query(collection(db, 'transactions'), where('userId', '==', uid), limit(40)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const own: TransactionRecord[] = [];
                snap.forEach((d) => own.push(d.data() as TransactionRecord));
                setCloudTransactions((prev) => {
                  const map = new Map<string, TransactionRecord>();
                  for (const item of prev) {
                    if (item.userId !== uid) map.set(item.id, item);
                  }
                  for (const item of own) map.set(item.id, item);
                  return Array.from(map.values());
                });
              },
            },
            {
              key: 'admin_home:own_repairs',
              signature: `adm_home_rep:${uid}`,
              label: 'admin_home:own_repairs',
              operationType: OperationType.LIST,
              path: 'mediaRepairRequests/own',
              enabled: true,
              target: query(
                collection(db, 'mediaRepairRequests'),
                where('artistId', '==', uid),
                limit(30)
              ),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const own: MediaRepairRequest[] = [];
                snap.forEach((d) => own.push(d.data() as MediaRepairRequest));
                setCloudRepairRequests(own);
              },
            },
            {
              key: 'admin_home:own_messages',
              signature: `adm_home_msg:${uid}`,
              label: 'admin_home:own_messages',
              operationType: OperationType.LIST,
              path: 'messages/own',
              enabled: true,
              target: query(collection(db, 'messages'), where('artistId', '==', uid), limit(40)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const own: DirectMessage[] = [];
                snap.forEach((d) => own.push(d.data() as DirectMessage));
                setCloudMessages(own);
              },
            }
          );
        }
      } else if (isAdmin) {
        list.push(
          {
            key: 'team_admin:notifications',
            signature: `team_adm_notifs:${uid}:${adminAreaActive ? '80' : '30'}`,
            label: 'team_admin:notifications',
            operationType: OperationType.LIST,
            path: 'notifications/acl',
            enabled: true,
            target: query(
              collection(db, 'notifications'),
              where('adminAclUids', 'array-contains', uid),
              limit(adminAreaActive ? 80 : 30)
            ),
            onData: (rawSnap) => {
              const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
              const isInit = !adminAlertInitRef.current;
              const aclAlerts: AdminAlert[] = [];
              snap.forEach((d) => aclAlerts.push(d.data() as AdminAlert));
              if (isInit) {
                aclAlerts.forEach((a) => deliveredAdminAlertIdsRef.current.add(a.id));
                adminAlertInitRef.current = true;
              } else {
                snap.docChanges().forEach((ch) => {
                  if (ch.type !== 'added') return;
                  const alertItem = ch.doc.data() as AdminAlert;
                  if (!alertItem?.id || deliveredAdminAlertIdsRef.current.has(alertItem.id)) return;
                  deliveredAdminAlertIdsRef.current.add(alertItem.id);
                  if (!alertItem.read && alertItem.authorId !== uid) {
                    pushToastRef.current(alertItem.title, 'info', {
                      dedupeKey: `admalert_${alertItem.id}`,
                      activityKey: 'admin_announcement',
                    });
                  }
                });
              }
              setCloudAlerts(aclAlerts);
            },
          },
          {
            key: 'team_admin:own_tx',
            signature: `team_adm_tx:${uid}`,
            label: 'team_admin:own_tx',
            operationType: OperationType.LIST,
            path: 'transactions/own',
            enabled: true,
            target: query(collection(db, 'transactions'), where('userId', '==', uid), limit(40)),
            onData: (rawSnap) => {
              const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
              const ownTx: TransactionRecord[] = [];
              snap.forEach((d) => ownTx.push(d.data() as TransactionRecord));
              setCloudTransactions((prev) => {
                const map = new Map<string, TransactionRecord>();
                for (const item of prev) map.set(item.id, item);
                for (const item of ownTx) map.set(item.id, item);
                return Array.from(map.values());
              });
            },
          },
          {
            key: 'team_admin:own_repairs',
            signature: `team_adm_rep:${uid}`,
            label: 'team_admin:own_repairs',
            operationType: OperationType.LIST,
            path: 'mediaRepairRequests/own',
            enabled: true,
            target: query(
              collection(db, 'mediaRepairRequests'),
              where('artistId', '==', uid),
              limit(30)
            ),
            onData: (rawSnap) => {
              const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
              const ownRep: MediaRepairRequest[] = [];
              snap.forEach((d) => ownRep.push(d.data() as MediaRepairRequest));
              setCloudRepairRequests((prev) => {
                const map = new Map<string, MediaRepairRequest>();
                for (const item of prev) map.set(item.id, item);
                for (const item of ownRep) map.set(item.id, item);
                return Array.from(map.values());
              });
            },
          },
          {
            key: 'team_admin:own_messages',
            signature: `team_adm_msg:${uid}`,
            label: 'team_admin:own_messages',
            operationType: OperationType.LIST,
            path: 'messages/own',
            enabled: true,
            target: query(collection(db, 'messages'), where('artistId', '==', uid), limit(40)),
            onData: (rawSnap) => {
              const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
              const ownMsgs: DirectMessage[] = [];
              snap.forEach((d) => ownMsgs.push(d.data() as DirectMessage));
              setCloudMessages((prev) => {
                const map = new Map<string, DirectMessage>();
                for (const item of prev) map.set(item.id, item);
                for (const item of ownMsgs) map.set(item.id, item);
                return Array.from(map.values());
              });
            },
          }
        );

        if (adminAreaActive) {
          list.push(
            {
              key: 'team_admin:acl_tracks',
              signature: `team_acl_tracks:${uid}`,
              label: 'team_admin:acl_tracks',
              operationType: OperationType.LIST,
              path: 'tracks/acl',
              enabled: true,
              target: query(
                collection(db, 'tracks'),
                where('adminAclUids', 'array-contains', uid),
                limit(120)
              ),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const aclTracks: Track[] = [];
                snap.forEach((d) => aclTracks.push(d.data() as Track));
                setCloudTracks((prev) => {
                  const map = new Map<string, Track>();
                  for (const item of prev) map.set(item.id, item);
                  for (const item of aclTracks) map.set(item.id, item);
                  return Array.from(map.values());
                });
              },
            },
            {
              key: 'team_admin:active_users',
              signature: `team_active_users:${uid}`,
              label: 'team_admin:active_users',
              operationType: OperationType.LIST,
              path: 'users/active',
              enabled: true,
              target: query(collection(db, 'users'), where('status', '==', 'active'), limit(150)),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const allActive: UserPublicProfile[] = [];
                snap.forEach((d) => allActive.push(d.data() as UserPublicProfile));
                setCloudUsers((prev) => {
                  const map = new Map<string, UserPublicProfile>();
                  for (const item of prev) map.set(item.uid, item);
                  for (const item of allActive) map.set(item.uid, item);
                  return Array.from(map.values());
                });
              },
            },
            {
              key: 'team_admin:acl_users',
              signature: `team_acl_users:${uid}`,
              label: 'team_admin:acl_users',
              operationType: OperationType.LIST,
              path: 'users/acl',
              enabled: true,
              target: query(
                collection(db, 'users'),
                where('adminAclUids', 'array-contains', uid),
                limit(120)
              ),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const aclUsers: UserPublicProfile[] = [];
                snap.forEach((d) => aclUsers.push(d.data() as UserPublicProfile));
                setCloudUsers((prev) => {
                  const map = new Map<string, UserPublicProfile>();
                  for (const item of prev) map.set(item.uid, item);
                  for (const item of aclUsers) map.set(item.uid, item);
                  return Array.from(map.values());
                });
              },
            },
            {
              key: 'team_admin:acl_tx',
              signature: `team_acl_tx:${uid}`,
              label: 'team_admin:acl_tx',
              operationType: OperationType.LIST,
              path: 'transactions/acl',
              enabled: true,
              target: query(
                collection(db, 'transactions'),
                where('adminAclUids', 'array-contains', uid),
                limit(120)
              ),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const aclTx: TransactionRecord[] = [];
                snap.forEach((d) => aclTx.push(d.data() as TransactionRecord));
                setCloudTransactions((prev) => {
                  const map = new Map<string, TransactionRecord>();
                  for (const item of prev) map.set(item.id, item);
                  for (const item of aclTx) map.set(item.id, item);
                  return Array.from(map.values());
                });
              },
            },
            {
              key: 'team_admin:acl_verifications',
              signature: `team_acl_ver:${uid}`,
              label: 'team_admin:acl_verifications',
              operationType: OperationType.LIST,
              path: 'verificationRequests/acl',
              enabled: true,
              target: query(
                collection(db, 'verificationRequests'),
                where('adminAclUids', 'array-contains', uid),
                limit(80)
              ),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const aclVer: VerificationRequest[] = [];
                snap.forEach((d) => aclVer.push(d.data() as VerificationRequest));
                setCloudVerifications(aclVer);
              },
            },
            {
              key: 'team_admin:acl_repairs',
              signature: `team_acl_rep:${uid}`,
              label: 'team_admin:acl_repairs',
              operationType: OperationType.LIST,
              path: 'mediaRepairRequests/acl',
              enabled: true,
              target: query(
                collection(db, 'mediaRepairRequests'),
                where('adminAclUids', 'array-contains', uid),
                limit(80)
              ),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const aclRep: MediaRepairRequest[] = [];
                snap.forEach((d) => aclRep.push(d.data() as MediaRepairRequest));
                setCloudRepairRequests((prev) => {
                  const map = new Map<string, MediaRepairRequest>();
                  for (const item of prev) map.set(item.id, item);
                  for (const item of aclRep) map.set(item.id, item);
                  return Array.from(map.values());
                });
              },
            },
            {
              key: 'team_admin:acl_messages',
              signature: `team_acl_msg:${uid}`,
              label: 'team_admin:acl_messages',
              operationType: OperationType.LIST,
              path: 'messages/acl',
              enabled: true,
              target: query(
                collection(db, 'messages'),
                where('adminAclUids', 'array-contains', uid),
                limit(100)
              ),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const aclMsgs: DirectMessage[] = [];
                snap.forEach((d) => aclMsgs.push(d.data() as DirectMessage));
                setCloudMessages((prev) => {
                  const map = new Map<string, DirectMessage>();
                  for (const item of prev) map.set(item.id, item);
                  for (const item of aclMsgs) map.set(item.id, item);
                  return Array.from(map.values());
                });
              },
            },
            {
              key: 'team_admin:acl_audit_logs',
              signature: `team_acl_audit:${uid}`,
              label: 'team_admin:acl_audit_logs',
              operationType: OperationType.LIST,
              path: 'auditLogs/acl',
              enabled: true,
              target: query(
                collection(db, 'auditLogs'),
                where('adminAclUids', 'array-contains', uid),
                limit(80)
              ),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const aclLogs: AuditLogEntry[] = [];
                snap.forEach((d) => aclLogs.push(d.data() as AuditLogEntry));
                setCloudAuditLogs(aclLogs);
              },
            },
            {
              key: 'team_admin:acl_lyrics',
              signature: `team_acl_lyrics:${uid}`,
              label: 'team_admin:acl_lyrics',
              operationType: OperationType.LIST,
              path: 'songLyrics/acl',
              enabled: true,
              target: query(
                collection(db, 'songLyrics'),
                where('adminAclUids', 'array-contains', uid),
                limit(100)
              ),
              onData: (rawSnap) => {
                const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
                const aclLyrics: Record<string, SongLyricsRecord> = {};
                snap.forEach((d) => {
                  const rec = d.data() as SongLyricsRecord;
                  if (rec?.songId) aclLyrics[rec.songId] = rec;
                });
                setSongLyricsMap((prev) => ({ ...prev, ...aclLyrics }));
              },
            }
          );
        }
      } else {
        list.push(
          {
            key: 'user:own_tx',
            signature: `own_tx:${uid}`,
            label: 'user:own_tx',
            operationType: OperationType.LIST,
            path: 'transactions/own',
            enabled: true,
            target: query(collection(db, 'transactions'), where('userId', '==', uid), limit(60)),
            onData: (rawSnap) => {
              const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
              const own: TransactionRecord[] = [];
              snap.forEach((d) => own.push(d.data() as TransactionRecord));
              setCloudTransactions((prev) => {
                const map = new Map<string, TransactionRecord>();
                for (const item of prev) {
                  if (item.userId !== uid) map.set(item.id, item);
                }
                for (const item of own) map.set(item.id, item);
                return Array.from(map.values());
              });
            },
          },
          {
            key: 'user:own_verifications',
            signature: `own_ver:${uid}`,
            label: 'user:own_verifications',
            operationType: OperationType.LIST,
            path: 'verificationRequests/own',
            enabled: true,
            target: query(
              collection(db, 'verificationRequests'),
              where('userId', '==', uid),
              limit(20)
            ),
            onData: (rawSnap) => {
              const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
              const own: VerificationRequest[] = [];
              snap.forEach((d) => own.push(d.data() as VerificationRequest));
              setCloudVerifications(own);
            },
          },
          {
            key: 'user:own_repairs',
            signature: `own_rep:${uid}`,
            label: 'user:own_repairs',
            operationType: OperationType.LIST,
            path: 'mediaRepairRequests/own',
            enabled: true,
            target: query(
              collection(db, 'mediaRepairRequests'),
              where('artistId', '==', uid),
              limit(40)
            ),
            onData: (rawSnap) => {
              const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
              const own: MediaRepairRequest[] = [];
              snap.forEach((d) => own.push(d.data() as MediaRepairRequest));
              setCloudRepairRequests(own);
            },
          },
          {
            key: 'user:own_messages',
            signature: `own_msg:${uid}`,
            label: 'user:own_messages',
            operationType: OperationType.LIST,
            path: 'messages/own',
            enabled: true,
            target: query(collection(db, 'messages'), where('artistId', '==', uid), limit(60)),
            onData: (rawSnap) => {
              const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
              const own: DirectMessage[] = [];
              snap.forEach((d) => {
                const msg = d.data() as DirectMessage;
                own.push(msg);
                if (
                  adminMsgInitialLoadedRef.current &&
                  msg.senderRole === 'admin' &&
                  !msg.read &&
                  !seenAdminMsgIdsRef.current.has(msg.id)
                ) {
                  seenAdminMsgIdsRef.current.add(msg.id);
                  pushToastRef.current(msg.body.slice(0, 165), 'success');
                } else {
                  seenAdminMsgIdsRef.current.add(msg.id);
                }
              });
              adminMsgInitialLoadedRef.current = true;
              setCloudMessages(own);
            },
          }
        );
      }

      // 7.5 Real-Time Cloud Live Online Presence & Cross-Device Admin Commands
      if (hasAuthUser && myWsClientId) {
        list.push({
          key: 'user:online_presence',
          signature: `self_pres:${uid}:${myWsClientId}`,
          label: 'user:online_presence',
          operationType: OperationType.GET,
          path: `onlinePresence/${myWsClientId}`,
          enabled: true,
          target: doc(db, 'onlinePresence', myWsClientId),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').DocumentSnapshot<DocumentData>;
            if (!snap.exists()) return;
            const data = snap.data() as {
              adminCommand?: {
                id?: string;
                actionType?: string;
                title?: string;
                message?: string;
              };
            };
            if (data?.adminCommand && data.adminCommand.actionType) {
              applyAdminOnlineCommandRef.current(data.adminCommand);
              void updateDoc(doc(db, 'onlinePresence', myWsClientId), {
                adminCommand: deleteField(),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          },
        });
      }

      if (adminAreaActive && isSuperAdmin) {
        list.push({
          key: 'admin:online_presence',
          signature: `adm_online_pres:${uid}`,
          label: 'admin:online_presence',
          operationType: OperationType.LIST,
          path: 'onlinePresence',
          enabled: true,
          target: query(collection(db, 'onlinePresence'), limit(150)),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const nextMap: Record<string, OnlinePresenceUser & { lastSeenMs?: number }> = {};
            snap.forEach((d) => {
              const raw = d.data() as OnlinePresenceUser & { lastSeenMs?: number };
              const cid = raw.clientId || d.id;
              if (!cid) return;
              nextMap[cid] = {
                ...raw,
                clientId: cid,
                userRole: raw.userRole || raw.role || 'listener',
                inCall: Boolean(raw.inCall),
                connectedAtMs: Number(raw.connectedAtMs || Date.now()),
                lastSeenMs: Number(raw.lastSeenMs || raw.connectedAtMs || Date.now()),
              };
            });
            setFirestorePresenceUsers(nextMap);
          },
        });
      } else if (adminAreaActive && isAdmin) {
        list.push({
          key: 'team_admin:online_presence',
          signature: `team_online_pres:${uid}`,
          label: 'team_admin:online_presence',
          operationType: OperationType.LIST,
          path: 'onlinePresence/acl',
          enabled: true,
          target: query(
            collection(db, 'onlinePresence'),
            where('adminAclUids', 'array-contains', uid),
            limit(150)
          ),
          onData: (rawSnap) => {
            const snap = rawSnap as import('firebase/firestore').QuerySnapshot<DocumentData>;
            const nextMap: Record<string, OnlinePresenceUser & { lastSeenMs?: number }> = {};
            snap.forEach((d) => {
              const raw = d.data() as OnlinePresenceUser & { lastSeenMs?: number };
              const cid = raw.clientId || d.id;
              if (!cid) return;
              nextMap[cid] = {
                ...raw,
                clientId: cid,
                userRole: raw.userRole || raw.role || 'listener',
                inCall: Boolean(raw.inCall),
                connectedAtMs: Number(raw.connectedAtMs || Date.now()),
                lastSeenMs: Number(raw.lastSeenMs || raw.connectedAtMs || Date.now()),
              };
            });
            setFirestorePresenceUsers(nextMap);
          },
        });
      }
    }

    return list;
  }, [
    authReady,
    firebaseUser?.uid,
    myWsClientId,
    tracksRefreshNonce,
    activePage,
    followGraphNeeded,
    isSuperAdmin,
    isAdmin,
    adminAreaActive,
    activeLiveBroadcast?.id,
    deliverRealtimeUserNotifications,
    parseSocialPostSnapshotDoc,
    hasMoreUserNotifications,
  ]);

  const firestoreSubsState = useFirestoreSubscriptions(firestoreSubscriptionDescriptors, {
    paused: isFirestoreQuotaCooldownActive(),
  });

  const nextWsConnected = Boolean(
    isBrowserOnline && !firestoreSubsState.quotaPaused && firestoreSubsState.activeCount > 0
  );
  useEffect(() => {
    setWsConnected(nextWsConnected);
  }, [nextWsConnected]);

  const refreshLiveSessions = useCallback(async () => {
    try {
      const res = await fetch(resolveApiUrl('/api/live-rooms/sessions'), { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.serverNowMs === 'number' && data.serverNowMs > 0) {
        serverTimeOffsetMsRef.current = data.serverNowMs - Date.now();
      }
      if (Array.isArray(data.broadcasts)) {
        const now = getServerNowMs();
        const incoming = [...(data.broadcasts as LiveBroadcastSession[])];
        const localActive = activeLiveBroadcastRef.current;
        if (
          localActive &&
          isBroadcastingLiveRef.current &&
          !endedBroadcastTombstonesRef.current.has(localActive.id) &&
          !incoming.some((item) => item.id === localActive.id)
        ) {
          incoming.unshift({
            ...localActive,
            lastHeartbeatMs: Math.max(localActive.lastHeartbeatMs || 0, now),
          });
        }
        setLiveBroadcasts(
          filterActiveLiveBroadcasts(
            incoming,
            now,
            endedBroadcastTombstonesRef.current
          )
        );
      }
      if (Array.isArray(data.inactiveBroadcasts)) {
        setInactiveLiveBroadcasts((prev) => {
          const map = new Map<string, LiveBroadcastSession>();
          for (const item of prev) map.set(item.id, item);
          for (const item of data.inactiveBroadcasts as LiveBroadcastSession[]) {
            map.set(item.id, item);
          }
          const nextRecent = Array.from(map.values())
            .filter((b) => b.status === 'ended')
            .sort((a, b) => (b.endedAtMs || b.startedAtMs || 0) - (a.endedAtMs || a.startedAtMs || 0))
            .slice(0, 30);
          persistCachedLiveBroadcastList(CACHED_RECENT_LIVES_KEY, nextRecent);
          return nextRecent;
        });
      }
      if (Array.isArray(data.gifts) && data.gifts.length > 0 && activePage !== ActivePageView.ADMIN_DASHBOARD) {
        setGiftCatalog((prev) => {
          const map = new Map(prev.map((g) => [g.id, g]));
          for (const g of data.gifts as GiftCatalogItem[]) {
            map.set(g.id, {
              ...g,
              svgKey: g.svgKey || resolveGiftVisualKey(g.id, g.name),
              category: g.category || 'Popular',
            });
          }
          return Array.from(map.values()).sort(
            (a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99) || a.priceCoins - b.priceCoins
          );
        });
      }
    } catch {
      // non-fatal
    }
  }, [activePage, getServerNowMs]);

  useEffect(() => {
    if (
      adminAreaActive ||
      activePage === ActivePageView.ARTIST_DASHBOARD ||
      activePage === ActivePageView.LIVE_BROADCAST ||
      activePage === ActivePageView.HOME
    ) {
      void refreshLiveSessions();
    }
  }, [adminAreaActive, activePage, refreshLiveSessions]);

  // Periodic local stale-broadcast pruning so dead streams disappear without requiring manual refresh
  useEffect(() => {
    const pruneTimer = window.setInterval(() => {
      const now = getServerNowMs();
      setLiveBroadcasts((prev) => {
        if (prev.length === 0) return prev;
        const next = filterActiveLiveBroadcasts(prev, now, endedBroadcastTombstonesRef.current);
        return next.length === prev.length ? prev : next;
      });
    }, 15_000);
    return () => window.clearInterval(pruneTimer);
  }, [getServerNowMs]);

  // Live Broadcast HTTP Signal Relay Polling + Duration Clock + Broadcaster Heartbeat + Quality Stats
  useEffect(() => {
    const activeB = activeLiveBroadcast;
    if (!activeB || activeB.status !== 'live') return;
    let cancelled = false;

    const tickClock = window.setInterval(() => {
      if (!cancelled) {
        setBroadcastDurationSec(Math.max(0, Math.floor((Date.now() - activeB.startedAtMs) / 1000)));
      }
    }, 1000);

    const pollSignals = async () => {
      if (cancelled) return;
      try {
        const headers = await getFirebaseAuthHeaders();
        const myCid = encodeURIComponent(myWsClientIdRef.current || currentProfileRef.current?.uid || '');
        const res = await fetch(
          resolveApiUrl(
            `/api/live-rooms/broadcasts/${encodeURIComponent(activeB.id)}/signals?clientId=${myCid}&since=${broadcastSignalCursorRef.current}`
          ),
          { headers, cache: 'no-store' }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (typeof data.nextSince === 'number' && data.nextSince > broadcastSignalCursorRef.current) {
          broadcastSignalCursorRef.current = data.nextSince;
        }
        if (Array.isArray(data.viewers)) {
          serverBroadcastViewersRef.current = data.viewers as LiveBroadcastViewer[];
          const mergedViewers = mergeDeduplicatedBroadcastViewers(
            firestoreBroadcastViewersRef.current,
            serverBroadcastViewersRef.current,
            activeLiveBroadcastRef.current?.artistId || activeB.artistId,
            getServerNowMs()
          );
          setBroadcastViewers(mergedViewers);
        }
        if (typeof data.viewerCount === 'number') {
          setActiveLiveBroadcast((prev) =>
            prev && prev.id === activeB.id ? { ...prev, viewerCount: data.viewerCount } : prev
          );
          setLiveBroadcasts((prev) =>
            prev.map((b) => (b.id === activeB.id ? { ...b, viewerCount: data.viewerCount } : b))
          );
        }
        if (data.status === 'ended') {
          const isHostSelf = Boolean(
            isBroadcastingLiveRef.current && activeLiveBroadcastRef.current?.id === activeB.id
          );
          const explicitServerStop =
            data.endedReason === 'ended_by_admin' || data.endedReason === 'superseded_by_new_session';
          if (!isHostSelf || explicitServerStop) {
            handleBroadcastRealtimeEventRef.current('live:broadcast-ended', {
              broadcastId: activeB.id,
              reason: data.endedReason || 'ended',
            });
            return;
          }
          setBroadcastConnectionStatus('reconnecting');
        } else if (data.status === 'reconnecting') {
          setBroadcastConnectionStatus('reconnecting');
        } else if (data.status === 'live' && isBroadcastingLiveRef.current) {
          setBroadcastConnectionStatus('connected');
        }
        if (Array.isArray(data.events)) {
          for (const ev of data.events) {
            handleBroadcastRealtimeEventRef.current(ev.type, ev.payload);
          }
        }
      } catch {
        // transient network hiccup
      }
    };

    void pollSignals();
    const signalTimer = window.setInterval(() => {
      void pollSignals();
    }, 1200);

    let initialBeatTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let statsTimer: number | null = null;
    let removeUnloadListeners: (() => void) | null = null;

    if (isBroadcastingLive) {
      // Keep an up-to-date token ready for synchronous pagehide/beforeunload cleanup
      void firebaseUser?.getIdToken().then((tok) => {
        if (tok) latestAuthTokenRef.current = tok;
      }).catch(() => {});

      const sendHostHeartbeat = async (updateFirestore = false) => {
        if (cancelled) return;
        try {
          const headers = await getFirebaseAuthHeaders();
          if (headers.Authorization?.startsWith('Bearer ')) {
            latestAuthTokenRef.current = headers.Authorization.slice(7);
          }
          const stream = localBroadcastStreamRef.current;
          const snap = activeLiveBroadcastRef.current || activeB;
          const res = await fetch(
            resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(activeB.id)}/heartbeat`),
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify({
                clientId: myWsClientIdRef.current || currentProfileRef.current?.uid || '',
                hasVideo: Boolean(stream?.getVideoTracks().some((t) => t.enabled)),
                hasAudio: Boolean(stream?.getAudioTracks().some((t) => t.enabled)),
                activeChallengeId: snap.activeChallengeId || '',
                recover: {
                  title: snap.title,
                  category: snap.category || 'Music Showcase',
                  description: snap.description || '',
                  roomId: snap.roomId || 'global',
                  artistId: snap.artistId,
                  artistName: snap.artistName,
                  artistAvatarUrl: snap.artistAvatarUrl || '',
                  startedAtMs: snap.startedAtMs || Date.now(),
                },
              }),
            }
          );
          if (res.status === 404) {
            const errData = await res.json().catch(() => ({}));
            const confirmedTerminal =
              Boolean(errData?.endedByAdmin) ||
              errData?.endedReason === 'ended_by_admin' ||
              errData?.endedReason === 'superseded_by_new_session';
            if (confirmedTerminal) {
              handleBroadcastRealtimeEventRef.current('live:broadcast-ended', {
                broadcastId: activeB.id,
                reason: errData?.endedReason || 'ended',
              });
              return;
            }
            setBroadcastConnectionStatus('reconnecting');
            return;
          }
          if (res.ok) {
            const d = await res.json();
            const hbMs = Number(d.serverNowMs || getServerNowMs());
            if (typeof d.serverNowMs === 'number' && d.serverNowMs > 0) {
              serverTimeOffsetMsRef.current = d.serverNowMs - Date.now();
            }
            setBroadcastConnectionStatus('connected');
            if (activeLiveBroadcastRef.current?.id === activeB.id) {
              activeLiveBroadcastRef.current = {
                ...activeLiveBroadcastRef.current,
                lastHeartbeatMs: hbMs,
                ...(typeof d.viewerCount === 'number' ? { viewerCount: d.viewerCount } : {}),
              };
            }
            setActiveLiveBroadcast((prev) =>
              prev && prev.id === activeB.id
                ? {
                    ...prev,
                    lastHeartbeatMs: hbMs,
                    ...(typeof d.viewerCount === 'number' ? { viewerCount: d.viewerCount } : {}),
                  }
                : prev
            );
            setLiveBroadcasts((prev) =>
              prev.map((b) =>
                b.id === activeB.id
                  ? {
                      ...b,
                      lastHeartbeatMs: hbMs,
                      ...(typeof d.viewerCount === 'number' ? { viewerCount: d.viewerCount } : {}),
                    }
                  : b
              )
            );
            if (updateFirestore && firebaseUser && canWriteUserCloudData(firebaseUser)) {
              void updateDoc(doc(db, 'liveBroadcasts', activeB.id), {
                lastHeartbeatMs: hbMs,
                hasVideo: Boolean(stream?.getVideoTracks().some((t) => t.enabled)),
                hasAudio: Boolean(stream?.getAudioTracks().some((t) => t.enabled)),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          } else {
            setBroadcastConnectionStatus('reconnecting');
          }
        } catch {
          setBroadcastConnectionStatus('reconnecting');
        }
      };

      initialBeatTimer = window.setTimeout(() => {
        void sendHostHeartbeat(true);
      }, 3000);

      let beatTick = 0;
      heartbeatTimer = window.setInterval(() => {
        beatTick += 1;
        // Update server every 12s and sync Firestore freshness every ~24s
        void sendHostHeartbeat(beatTick % 2 === 1);
      }, 12_000);

      const handleHostPageExit = (ev: Event) => {
        if (ev.type === 'pagehide' && 'persisted' in ev && (ev as PageTransitionEvent).persisted) {
          return;
        }
        if (!isBroadcastingLiveRef.current || activeLiveBroadcastRef.current?.id !== activeB.id) {
          return;
        }
        endedBroadcastTombstonesRef.current.set(activeB.id, Date.now());
        emitWs('live:broadcast-end', {
          broadcastId: activeB.id,
          reason: 'broadcaster_closed_page',
        });
        const tok = latestAuthTokenRef.current;
        if (tok) {
          try {
            void fetch(
              resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(activeB.id)}/end`),
              {
                method: 'POST',
                keepalive: true,
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${tok}`,
                },
              }
            );
          } catch {
            // best-effort on unload
          }
        }
      };

      window.addEventListener('pagehide', handleHostPageExit);
      window.addEventListener('beforeunload', handleHostPageExit);
      removeUnloadListeners = () => {
        window.removeEventListener('pagehide', handleHostPageExit);
        window.removeEventListener('beforeunload', handleHostPageExit);
      };

      statsTimer = window.setInterval(() => {
        void (async () => {
          const firstPc = Array.from(broadcastBroadcasterPcsRef.current.values())[0];
          if (!firstPc) return;
          try {
            const stats = await firstPc.getStats();
            let kbps = 1200;
            let rttMs = 30;
            let fps = 30;
            stats.forEach((report) => {
              if (report.type === 'outbound-rtp' && report.kind === 'video') {
                if (typeof report.framesPerSecond === 'number') fps = Math.round(report.framesPerSecond);
              }
              if (report.type === 'candidate-pair' && report.state === 'succeeded') {
                if (typeof report.currentRoundTripTime === 'number') {
                  rttMs = Math.round(report.currentRoundTripTime * 1000);
                }
                if (typeof report.availableOutgoingBitrate === 'number') {
                  kbps = Math.round(report.availableOutgoingBitrate / 1000);
                }
              }
            });
            const tier: LiveBroadcastQualityMetrics['tier'] =
              kbps >= 900 ? 'hd' : kbps >= 400 ? 'good' : kbps >= 180 ? 'fair' : 'low';
            const nextQ: LiveBroadcastQualityMetrics = {
              tier,
              bitrateKbps: kbps,
              packetLossPct: 0,
              rttMs,
              frameRate: fps,
            };
            setBroadcastQuality(nextQ);
            emitWs('live:broadcast-quality', { broadcastId: activeB.id, metrics: nextQ });
          } catch {
            // stats optional
          }
        })();
      }, 3500);
    } else if (firebaseUser && currentProfileRef.current?.uid) {
      void firebaseUser.getIdToken().then((tok) => {
        if (tok) latestAuthTokenRef.current = tok;
      }).catch(() => {});

      const sendViewerHeartbeat = async () => {
        if (cancelled) return;
        const prof = currentProfileRef.current;
        if (!prof?.uid || prof.uid === activeB.artistId) return;
        try {
          const headers = await getFirebaseAuthHeaders();
          if (headers.Authorization?.startsWith('Bearer ')) {
            latestAuthTokenRef.current = headers.Authorization.slice(7);
          }
          const myCid = myWsClientIdRef.current || prof.uid;
          const viewerName = (prof.stageName || prof.displayName).slice(0, 115);
          const viewerAvatar = (prof.avatarUrl || '').trim().slice(0, 4800);
          const res = await fetch(
            resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(activeB.id)}/viewer-heartbeat`),
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify({
                clientId: myCid,
                viewerName,
                viewerAvatarUrl: viewerAvatar,
                viewerRole: prof.role || 'listener',
              }),
            }
          );
          if (res.status === 404) {
            const errData = await res.json().catch(() => ({}));
            if (errData?.ended) {
              handleBroadcastRealtimeEventRef.current('live:broadcast-ended', {
                broadcastId: activeB.id,
                reason: errData?.endedReason || 'ended',
              });
            }
            return;
          }
          if (res.ok && !cancelled) {
            const d = await res.json();
            if (Array.isArray(d.viewers)) {
              serverBroadcastViewersRef.current = d.viewers as LiveBroadcastViewer[];
              setBroadcastViewers(
                mergeDeduplicatedBroadcastViewers(
                  firestoreBroadcastViewersRef.current,
                  serverBroadcastViewersRef.current,
                  activeB.artistId,
                  getServerNowMs()
                )
              );
            }
            if (typeof d.viewerCount === 'number') {
              setActiveLiveBroadcast((prev) =>
                prev && prev.id === activeB.id ? { ...prev, viewerCount: d.viewerCount } : prev
              );
              setLiveBroadcasts((prev) =>
                prev.map((b) => (b.id === activeB.id ? { ...b, viewerCount: d.viewerCount } : b))
              );
            }
          }
          if (canWriteUserCloudData(firebaseUser)) {
            const nowMs = Date.now();
            const joinedAtMs =
              joinedViewerMetaRef.current?.broadcastId === activeB.id
                ? joinedViewerMetaRef.current.joinedAtMs
                : nowMs;
            joinedViewerMetaRef.current = { broadcastId: activeB.id, joinedAtMs };
            void setDoc(
              doc(db, 'liveBroadcasts', activeB.id, 'viewers', prof.uid),
              {
                uid: prof.uid,
                broadcastId: activeB.id,
                displayName: viewerName,
                ...(viewerAvatar ? { avatarUrl: viewerAvatar } : {}),
                role: prof.role || 'listener',
                joinedAtMs,
                lastSeenMs: nowMs,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            ).catch(() => {});
          }
        } catch {
          // transient viewer heartbeat error
        }
      };

      heartbeatTimer = window.setInterval(() => {
        void sendViewerHeartbeat();
      }, 18_000);

      const handleViewerPageExit = (ev: Event) => {
        if (ev.type === 'pagehide' && 'persisted' in ev && (ev as PageTransitionEvent).persisted) {
          return;
        }
        if (isBroadcastingLiveRef.current || activeLiveBroadcastRef.current?.id !== activeB.id) {
          return;
        }
        const cid = myWsClientIdRef.current || currentProfileRef.current?.uid || '';
        emitWs('live:broadcast-leave', { broadcastId: activeB.id });
        const tok = latestAuthTokenRef.current;
        if (tok) {
          try {
            void fetch(
              resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(activeB.id)}/leave-stream`),
              {
                method: 'POST',
                keepalive: true,
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${tok}`,
                },
                body: JSON.stringify({ clientId: cid }),
              }
            );
          } catch {
            // best-effort unload
          }
        }
      };

      window.addEventListener('pagehide', handleViewerPageExit);
      window.addEventListener('beforeunload', handleViewerPageExit);
      removeUnloadListeners = () => {
        window.removeEventListener('pagehide', handleViewerPageExit);
        window.removeEventListener('beforeunload', handleViewerPageExit);
      };
    }

    return () => {
      cancelled = true;
      window.clearInterval(tickClock);
      window.clearInterval(signalTimer);
      if (initialBeatTimer) window.clearTimeout(initialBeatTimer);
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      if (statsTimer) window.clearInterval(statsTimer);
      removeUnloadListeners?.();
    };
  }, [activeLiveBroadcast?.id, isBroadcastingLive, emitWs, firebaseUser, getServerNowMs]);

  // Admin Live Roster Polling (pulls HTTP guest + visitor sessions from /api/admin/online-users while Admin Dashboard is open)
  useEffect(() => {
    if (!isAdmin || !adminAreaActive || !isBrowserOnline) return;
    let cancelled = false;
    let inFlight = false;
    const abortController = new AbortController();

    const pullServerRoster = async () => {
      if (cancelled || inFlight) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      inFlight = true;
      try {
        const onlineHeaders = await getFirebaseAuthHeaders();
        const res = await callExternalApi<{
          onlineUsers?: Array<OnlinePresenceUser & { lastSeenMs?: number }>;
          presence?: Partial<PresenceSummary>;
        }>('/api/admin/online-users', {
          service: 'analytics',
          operationLabel: 'Live online users fetch',
          fetchInit: { cache: 'no-store', headers: onlineHeaders, signal: abortController.signal },
          timeoutMs: 12_000,
          retries: 0,
          notifyOnError: false,
          suppressConsoleError: true,
        });
        if (cancelled || !res.ok || !res.data) return;
        if (Array.isArray(res.data.onlineUsers)) {
          setServerHttpOnlineUsers(
            res.data.onlineUsers.map((ou) => ({
              ...ou,
              userRole: ou.userRole || ou.role || 'guest',
            }))
          );
        }
        const p = res.data.presence;
        if (p && typeof p === 'object') {
          setRawPresence((prev) => ({
            ...prev,
            ...(typeof p.visitorsDay === 'number' ? { visitorsDay: p.visitorsDay } : {}),
            ...(typeof p.visitorsWeek === 'number' ? { visitorsWeek: p.visitorsWeek } : {}),
            ...(typeof p.visitorsMonth === 'number' ? { visitorsMonth: p.visitorsMonth } : {}),
            ...(typeof p.visitorsYear === 'number' ? { visitorsYear: p.visitorsYear } : {}),
          }));
        }
      } finally {
        inFlight = false;
      }
    };

    void pullServerRoster();
    const timer = window.setInterval(() => {
      void pullServerRoster();
    }, 25_000);

    return () => {
      cancelled = true;
      abortController.abort();
      window.clearInterval(timer);
    };
  }, [isAdmin, adminAreaActive, isBrowserOnline, callExternalApi]);

  // Periodic prune tick so expired remote sessions (>180s stale) fall off live roster smoothly
  const [presencePruneTick, setPresencePruneTick] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!adminAreaActive) return;
    setPresencePruneTick(Date.now());
    const timer = window.setInterval(() => {
      setPresencePruneTick(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [adminAreaActive]);

  // Unified Live Online Users Roster & Presence Summary (Firestore + Server HTTP + BroadcastChannel + Active Sync Members + Self)
  const onlineUsers = useMemo<OnlinePresenceUser[]>(() => {
    const now = Math.max(Date.now(), presencePruneTick);
    const staleCutoff = now - 180_000;
    const deduped = new Map<string, OnlinePresenceUser & { lastSeenMs?: number }>();

    const upsert = (
      raw: Partial<OnlinePresenceUser> & { lastSeenMs?: number },
      enforceFreshness = true
    ) => {
      const cid = String(raw.clientId || raw.userId || '').trim();
      if (!cid) return;
      const seenMs = Number(raw.lastSeenMs || raw.connectedAtMs || now);
      if (enforceFreshness && seenMs < staleCutoff) return;

      const rawUid = String(raw.userId || 'guest').trim() || 'guest';
      const isSignedIn = rawUid !== 'guest' && !rawUid.startsWith('c_');
      const dedupeKey = isSignedIn
        ? `uid:${rawUid}`
        : `guest:${String(raw.visitorId || cid)}`;

      const normalized: OnlinePresenceUser & { lastSeenMs?: number } = {
        clientId: cid,
        visitorId: raw.visitorId || cid,
        userId: rawUid,
        userName: String(raw.userName || (isSignedIn ? 'Kamweflex Member' : 'Guest Listener')),
        userRole: String(raw.userRole || raw.role || (isSignedIn ? 'listener' : 'guest')),
        ...(raw.avatarUrl ? { avatarUrl: raw.avatarUrl } : {}),
        activePage: raw.activePage || 'home',
        inCall: Boolean(raw.inCall),
        ...(raw.callMode ? { callMode: raw.callMode } : {}),
        ...(raw.listeningTrackTitle ? { listeningTrackTitle: raw.listeningTrackTitle } : {}),
        ...(raw.listeningArtistName ? { listeningArtistName: raw.listeningArtistName } : {}),
        connectedAtMs: Number(raw.connectedAtMs || now),
        lastSeenMs: seenMs,
      };

      const prev = deduped.get(dedupeKey);
      if (!prev) {
        deduped.set(dedupeKey, normalized);
        return;
      }

      const prevSeen = Number(prev.lastSeenMs || 0);
      const preferNormalized = normalized.clientId.startsWith('cloud_') || seenMs >= prevSeen;
      deduped.set(dedupeKey, {
        ...prev,
        ...(preferNormalized ? normalized : {}),
        clientId: normalized.clientId.startsWith('cloud_')
          ? normalized.clientId
          : prev.clientId,
        avatarUrl: normalized.avatarUrl || prev.avatarUrl,
        inCall: prev.inCall || normalized.inCall,
        callMode: normalized.callMode || prev.callMode,
        listeningTrackTitle:
          normalized.listeningTrackTitle || prev.listeningTrackTitle,
        listeningArtistName:
          normalized.listeningArtistName || prev.listeningArtistName,
        connectedAtMs: Math.min(prev.connectedAtMs, normalized.connectedAtMs),
        lastSeenMs: Math.max(prevSeen, seenMs),
      });
    };

    for (const fsUser of Object.values(firestorePresenceUsers)) {
      upsert(fsUser, true);
    }
    for (const httpUser of serverHttpOnlineUsers) {
      upsert(httpUser, true);
    }
    for (const bcUser of broadcastOnlineUsers) {
      upsert(bcUser, true);
    }

    const selfPayload = buildSelfPresencePayload();
    if (selfPayload.clientId) {
      upsert(
        {
          clientId: selfPayload.clientId,
          visitorId: selfPayload.visitorId,
          userId: selfPayload.userId,
          userName: selfPayload.userName,
          userRole: selfPayload.userId !== 'guest' ? selfPayload.userRole : 'guest',
          avatarUrl: selfPayload.avatarUrl || currentProfile?.avatarUrl || undefined,
          activePage: selfPayload.activePage,
          inCall: selfPayload.inCall,
          callMode: selfPayload.callMode || undefined,
          listeningTrackTitle: selfPayload.listeningTrackTitle || undefined,
          listeningArtistName: selfPayload.listeningArtistName || undefined,
          connectedAtMs: selfPayload.connectedAtMs,
          lastSeenMs: now,
        },
        false
      );
    }

    return Array.from(deduped.values())
      .map(({ lastSeenMs: _omit, ...rest }) => rest)
      .sort((a, b) => {
        if (a.clientId === selfPayload.clientId) return -1;
        if (b.clientId === selfPayload.clientId) return 1;
        if (a.inCall !== b.inCall) return a.inCall ? -1 : 1;
        return a.connectedAtMs - b.connectedAtMs;
      });
  }, [
    presencePruneTick,
    firestorePresenceUsers,
    serverHttpOnlineUsers,
    broadcastOnlineUsers,
    buildSelfPresencePayload,
    currentProfile?.avatarUrl,
  ]);

  const presence = useMemo<PresenceSummary>(() => {
    const byArtist: Record<string, number> = { ...(rawPresence.byArtist || {}) };
    let activeListeners = 0;

    for (const ou of onlineUsers) {
      if (ou.listeningArtistName) {
        activeListeners += 1;
        byArtist[ou.listeningArtistName] = Math.max(
          byArtist[ou.listeningArtistName] || 0,
          1
        );
      }
    }

    const connectedClients = Math.max(onlineUsers.length, rawPresence.connectedClients || 1, 1);

    return {
      connectedClients,
      activeListeners: Math.max(activeListeners, rawPresence.activeListeners || 0),
      syncParticipants: 0,
      byArtist,
      visitorsDay: Math.max(connectedClients, rawPresence.visitorsDay || 0),
      visitorsWeek: Math.max(connectedClients, rawPresence.visitorsWeek || 0),
      visitorsMonth: Math.max(connectedClients, rawPresence.visitorsMonth || 0),
      visitorsYear: Math.max(connectedClients, rawPresence.visitorsYear || 0),
    };
  }, [onlineUsers, rawPresence]);

  // Cursor-based pagination handlers (`startAfter` + `limit`)
  const loadMoreTracks = useCallback(async () => {
    const cursor = tracksCursorRef.current;
    if (!cursor || loadingMoreTracks || !hasMoreTracks || isFirestoreQuotaCooldownActive()) return;
    setLoadingMoreTracks(true);
    try {
      const res = await fetchFirestoreCursorPage<DocumentData>({
        colRef: collection(db, 'tracks'),
        constraints: [where('status', '==', 'approved')],
        cursor,
        pageSize: 120,
        label: 'public:approved_tracks:page',
        dedupeKey: `tracks:cursor:${cursor.id}`,
      });
      if (!res.quotaBlocked) {
        tracksCursorRef.current = res.nextCursor;
        setHasMoreTracks(res.hasMore);
        if (res.docs.length > 0) {
          const loaded = res.docs.map((d) => d.data() as Track);
          loaded.forEach((t) => {
            if (t?.id) extraPaginatedTracksRef.current.set(t.id, t);
          });
          setCloudTracks((prev) => {
            const map = new Map<string, Track>();
            for (const item of prev) map.set(item.id, item);
            for (const item of loaded) map.set(item.id, item);
            return Array.from(map.values());
          });
        }
      }
    } catch (err) {
      if (isQuotaExceededError(err)) {
        tripFirestoreQuotaCooldown('public:approved_tracks:page', String(err));
      }
    } finally {
      setLoadingMoreTracks(false);
    }
  }, [loadingMoreTracks, hasMoreTracks]);

  const loadMoreSocialPosts = useCallback(async () => {
    const cursor = socialPostsCursorRef.current;
    if (!cursor || loadingMoreSocialPosts || !hasMoreSocialPosts || isFirestoreQuotaCooldownActive()) {
      return;
    }
    setLoadingMoreSocialPosts(true);
    try {
      const res = await fetchFirestoreCursorPage<DocumentData>({
        colRef: collection(db, 'socialPosts'),
        constraints: [where('status', '==', 'active')],
        cursor,
        pageSize: 40,
        label: 'social:posts:page',
        dedupeKey: `socialPosts:cursor:${cursor.id}`,
      });
      if (!res.quotaBlocked) {
        socialPostsCursorRef.current = res.nextCursor;
        setHasMoreSocialPosts(res.hasMore);
        if (res.docs.length > 0) {
          const parsed = res.docs.map(parseSocialPostSnapshotDoc);
          parsed.forEach((p) => extraSocialPostsRef.current.set(p.id, p));
          setSocialPosts((prev) => {
            const map = new Map<string, SocialPostRecord>();
            for (const p of prev) map.set(p.id, p);
            for (const p of parsed) map.set(p.id, p);
            return Array.from(map.values()).sort(
              (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
            );
          });
        }
      }
    } catch (err) {
      if (isQuotaExceededError(err)) {
        tripFirestoreQuotaCooldown('social:posts:page', String(err));
      }
    } finally {
      setLoadingMoreSocialPosts(false);
    }
  }, [loadingMoreSocialPosts, hasMoreSocialPosts, parseSocialPostSnapshotDoc]);

  const loadMoreUserNotifications = useCallback(async () => {
    if (
      loadingMoreUserNotifications ||
      !hasMoreUserNotifications ||
      isFirestoreQuotaCooldownActive()
    ) {
      return;
    }
    setLoadingMoreUserNotifications(true);
    try {
      const uid = firebaseUser?.uid || '';
      const tasks: Promise<void>[] = [];
      let moreBcast = false;
      let morePersonal = false;

      if (broadcastNotifCursorRef.current) {
        const bCursor = broadcastNotifCursorRef.current;
        tasks.push(
          fetchFirestoreCursorPage<DocumentData>({
            colRef: collection(db, 'userNotifications'),
            constraints: [where('recipientUid', '==', 'all')],
            cursor: bCursor,
            pageSize: 60,
            label: 'notifs:broadcast:page',
            dedupeKey: `notifs:bcast:${bCursor.id}`,
          }).then((res) => {
            if (!res.quotaBlocked) {
              broadcastNotifCursorRef.current = res.nextCursor;
              moreBcast = res.hasMore;
              res.docs.forEach((d) => {
                const it = d.data() as UserNotificationItem;
                if (it?.id) extraUserNotifsRef.current.set(it.id, it);
              });
            }
          })
        );
      }

      if (uid && personalNotifCursorRef.current) {
        const pCursor = personalNotifCursorRef.current;
        tasks.push(
          fetchFirestoreCursorPage<DocumentData>({
            colRef: collection(db, 'userNotifications'),
            constraints: [where('recipientUid', '==', uid)],
            cursor: pCursor,
            pageSize: 60,
            label: 'notifs:personal:page',
            dedupeKey: `notifs:personal:${uid}:${pCursor.id}`,
          }).then((res) => {
            if (!res.quotaBlocked) {
              personalNotifCursorRef.current = res.nextCursor;
              morePersonal = res.hasMore;
              res.docs.forEach((d) => {
                const it = d.data() as UserNotificationItem;
                if (it?.id) extraUserNotifsRef.current.set(it.id, it);
              });
            }
          })
        );
      }

      await Promise.all(tasks);
      setHasMoreUserNotifications(moreBcast || morePersonal);
      if (extraUserNotifsRef.current.size > 0) {
        setUserNotificationsRaw((prev) => {
          const map = new Map<string, UserNotificationItem>();
          for (const p of prev) map.set(p.id, p);
          extraUserNotifsRef.current.forEach((it) => map.set(it.id, it));
          return Array.from(map.values())
            .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a))
            .slice(0, 300);
        });
      }
    } catch (err) {
      if (isQuotaExceededError(err)) {
        tripFirestoreQuotaCooldown('notifs:page', String(err));
      }
    } finally {
      setLoadingMoreUserNotifications(false);
    }
  }, [loadingMoreUserNotifications, hasMoreUserNotifications, firebaseUser?.uid]);

  // Strict Route Guards
  const setActivePage = useCallback(
    (page: ActivePageView) => {
      if (page === ActivePageView.ADMIN_DASHBOARD && !isAdmin) {
        pushToast('Access Denied: Admin Control Center is restricted to verified Administrators.', 'error');
        return;
      }
      if (page === ActivePageView.ARTIST_DASHBOARD && !firebaseUser) {
        setShowAuthModal(true);
        return;
      }
      setActivePageState(page);
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    },
    [isAdmin, firebaseUser, pushToast]
  );

  const openLiveBroadcastPage = useCallback(
    (broadcastId?: string) => {
      if (broadcastId) {
        setPendingBroadcastId(broadcastId);
      }
      setActivePageState(ActivePageView.LIVE_BROADCAST);
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    },
    []
  );

  const openArtistProfilePage = useCallback(
    (
      target:
        | UserPublicProfile
        | string
        | { artistName: string; uid?: string; avatarUrl?: string; genre?: string; verified?: boolean }
    ) => {
      let resolvedProfile: UserPublicProfile | null = null;
      let resolvedName = '';

      if (typeof target === 'string') {
        const clean = target.trim();
        resolvedName = clean;
        const lower = clean.toLowerCase();
        resolvedProfile =
          cloudUsers.find(
            (u) =>
              u.uid === clean ||
              (u.stageName || '').trim().toLowerCase() === lower ||
              (u.displayName || '').trim().toLowerCase() === lower
          ) || null;
        if (resolvedProfile) {
          resolvedName = resolvedProfile.stageName || resolvedProfile.displayName || clean;
        }
      } else if ('displayName' in target && 'uid' in target && 'role' in target) {
        resolvedProfile = target;
        resolvedName = target.stageName || target.displayName || '';
      } else {
        resolvedName = (target.artistName || '').trim();
        const lower = resolvedName.toLowerCase();
        resolvedProfile =
          cloudUsers.find(
            (u) =>
              (target.uid && u.uid === target.uid) ||
              (u.stageName || '').trim().toLowerCase() === lower ||
              (u.displayName || '').trim().toLowerCase() === lower
          ) || null;
        if (!resolvedProfile && resolvedName) {
          resolvedProfile = {
            uid: target.uid || `artist_${resolvedName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
            displayName: resolvedName,
            stageName: resolvedName,
            avatarUrl: target.avatarUrl || '',
            genre: target.genre || 'Afrobeats',
            role: 'artist',
            status: 'active',
            artistVerified: Boolean(target.verified),
            kmCoins: 0,
          };
        }
      }

      setSelectedArtistProfileTarget(resolvedProfile);
      setSelectedArtistName(resolvedName);
      setPublicArtistModalProfile(null);
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem('kfx_selected_artist_name_v1', resolvedName);
          if (resolvedProfile) {
            window.sessionStorage.setItem(
              'kfx_selected_artist_profile_v1',
              JSON.stringify(resolvedProfile)
            );
          } else {
            window.sessionStorage.removeItem('kfx_selected_artist_profile_v1');
          }
        } catch {
          // ignore storage quota errors
        }
      }
      setActivePageState(ActivePageView.ARTIST_PROFILE);
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    },
    [cloudUsers]
  );

  const clearPendingBroadcastId = useCallback(() => setPendingBroadcastId(null), []);
  const clearLastBroadcastSummary = useCallback(() => setLastBroadcastSummary(null), []);

  const openArtistDashboard = useCallback(
    (targetArtistUid?: string, initialTab?: ArtistSectionTab) => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return;
      }
      if (currentProfile.status === 'suspended' || currentProfile.status === 'banned') {
        pushToast('Your account is currently suspended by Kamweflex Moderation.', 'error');
        return;
      }
      // Strict Isolation: Non-admins can NEVER inspect another artist's dashboard
      if (targetArtistUid && targetArtistUid !== currentProfile.uid && !isAdmin) {
        pushToast('Security Restriction: You can only view your own Artist Dashboard.', 'error');
        return;
      }
      setInspectedArtistId(isAdmin && targetArtistUid ? targetArtistUid : currentProfile.uid);
      if (initialTab) setArtistTab(initialTab);
      setActivePageState(ActivePageView.ARTIST_DASHBOARD);
      setShowProfileModal(false);
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    },
    [firebaseUser, currentProfile, isAdmin, pushToast]
  );

  const openAdminDashboard = useCallback(
    (initialTab?: AdminSectionTab) => {
      if (!isAdmin) {
        pushToast('Unauthorized: Only Administrators may access Kamweflex Control Dashboard.', 'error');
        return;
      }
      if (initialTab && (isSuperAdmin || adminScopes.includes(initialTab))) {
        setAdminTab(initialTab);
      } else if (!isSuperAdmin && adminScopes.length > 0) {
        if (!adminScopes.includes(adminTab)) {
          setAdminTab(adminScopes[0]);
        }
      }
      setActivePageState(ActivePageView.ADMIN_DASHBOARD);
      setShowProfileModal(false);
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    },
    [isAdmin, isSuperAdmin, adminScopes, adminTab, pushToast]
  );

  // Write Audit Log Helper (for Admins)
  const recordAuditLog = useCallback(
    async (action: string, details: string) => {
      const entryId = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const actorId = currentProfile?.uid || sanitizeId(firebaseUser?.uid || 'admin');
      const actorName = currentProfile?.displayName || 'Administrator';
      const entry: AuditLogEntry = {
        id: entryId,
        actorId,
        actorName,
        action: action.slice(0, 150),
        details: details.slice(0, 950),
        adminAclUids: activeAdminAclUids,
      };
      setCloudAuditLogs((prev) => [entry, ...prev]);

      if (isAdmin && canWriteUserCloudData(firebaseUser)) {
        try {
          await setDoc(doc(db, 'auditLogs', entryId), {
            ...entry,
            createdAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking audit mirror
        }
      }
    },
    [currentProfile, firebaseUser, isAdmin, activeAdminAclUids]
  );

  // Create Admin Alert Helper
  const dispatchAdminAlert = useCallback(
    async (input: Omit<AdminAlert, 'id' | 'timeLabel' | 'read' | 'authorId'>) => {
      const alertId = `alert_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const authorId = currentProfile?.uid || sanitizeId(firebaseUser?.uid || 'guest');
      const alertObj: AdminAlert = {
        id: alertId,
        authorId,
        type: input.type,
        title: input.title.slice(0, 175),
        body: input.body.slice(0, 780),
        trackBadge: input.trackBadge.slice(0, 130),
        uploaderName: input.uploaderName.slice(0, 115),
        targetTab: input.targetTab,
        relatedTrackId: input.relatedTrackId || '',
        ...(input.relatedRepairId ? { relatedRepairId: input.relatedRepairId.slice(0, 120) } : {}),
        timeLabel: nowTimeHHMM(),
        read: false,
        adminAclUids: activeAdminAclUids,
      };
      setCloudAlerts((prev) => [alertObj, ...prev]);
      emitWs('platform:event', { kind: 'admin_alert', alert: alertObj });

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          await setDoc(doc(db, 'notifications', alertId), {
            ...alertObj,
            createdAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking notification fallback
        }
      }
    },
    [currentProfile, firebaseUser, activeAdminAclUids, emitWs]
  );

  // Authentication Handlers
  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setShowAuthModal(false);
      pushToast('Signed in to Kamweflex successfully!', 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Kamweflex fast sign-in was cancelled.',
        'error'
      );
    }
  }, [pushToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        setShowAuthModal(false);
        pushToast('Welcome back to Kamweflex!', 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sign-in failed.';
        if (msg.includes('operation-not-allowed')) {
          pushToast(
            'Email/Password sign-in is currently paused on Kamweflex. Please use Fast One-Tap Sign-In right below!',
            'warning'
          );
        } else {
          pushToast(msg, 'error');
        }
      }
    },
    [pushToast]
  );

  const registerAccount = useCallback(
    async (params: {
      email: string;
      password: string;
      displayName: string;
      role: 'listener' | 'artist';
      country: string;
      genre: string;
    }) => {
      isRegisteringRef.current = true;
      try {
        const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
        const cleanName = params.displayName.trim().slice(0, 100) || params.email.split('@')[0];
        await updateProfile(cred.user, { displayName: cleanName });
        const uid = sanitizeId(cred.user.uid);
        const newProfile: UserPublicProfile = {
          uid,
          displayName: cleanName,
          stageName: cleanName,
          avatarUrl: '',
          bio: `Official Kamweflex ${params.role} account for ${cleanName}.`,
          country: (params.country || 'Nigeria').slice(0, 75),
          genre: (params.genre || 'Afrobeats').slice(0, 75),
          role: params.role,
          status: 'active',
          artistVerified: false,
          artistActivationStatus: params.role === 'artist' ? 'pending' : 'none',
          kmCoins: 0,
          favoritesCount: 0,
          tracksCount: 0,
          rank: 100,
          adminAclUids: activeAdminAclUids,
        };

        // Persist cleanly to Kamweflex cloud database so Admin immediately sees EVERY Listener & Artist account!
        const userRef = doc(db, 'users', uid);
        const privRef = doc(db, 'users', uid, 'private', 'info');
        const existingSnap = await getDocFromServer(userRef).catch(() => null);

        if (existingSnap && existingSnap.exists()) {
          await updateDoc(userRef, {
            displayName: cleanName,
            stageName: cleanName,
            bio: newProfile.bio,
            country: newProfile.country,
            genre: newProfile.genre,
            role: params.role,
            artistActivationStatus: newProfile.artistActivationStatus,
            updatedAt: serverTimestamp(),
          }).catch((e) => console.warn('Registration profile update warning:', e));
        } else {
          const batch = writeBatch(db);
          batch.set(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(privRef, {
            uid,
            email: params.email.trim().slice(0, 190),
            phone: '',
            legalName: cleanName,
            bankName: 'OPay Digital',
            accountNumber: '',
            accountName: cleanName,
            updatedAt: serverTimestamp(),
          });
          try {
            await batch.commit();
          } catch (batchErr) {
            console.warn('Registration sync warning, retrying public user doc write:', batchErr);
            await setDoc(userRef, {
              ...newProfile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).catch((uErr) => {
              logFirestoreListenerWarning(uErr, OperationType.CREATE, `users/${uid}`);
            });
          }
        }

        setCurrentProfile(newProfile);
        persistCachedUserProfile(newProfile);
        setPrivateInfo({
          uid,
          email: params.email.trim().slice(0, 190),
          phone: '',
          legalName: cleanName,
          bankName: 'OPay Digital',
          accountNumber: '',
          accountName: cleanName,
        });
        emitWs('platform:event', { kind: 'user_registered', user: newProfile });

        // Notify Admin immediately when any new account is registered
        const regAlertId = sanitizeId(`alert_reg_${uid.slice(0, 12)}_${Date.now()}`);
        const regAlert: AdminAlert = {
          id: regAlertId,
          authorId: uid,
          type: 'activation',
          title: `🆕 New Account Created: ${cleanName} (${params.role})`.slice(0, 175),
          body: `${cleanName} (${params.email.trim()}) just registered a new ${params.role} account from ${newProfile.country} (${newProfile.genre}).`.slice(0, 780),
          trackBadge: `New ${params.role.toUpperCase()} Account`,
          uploaderName: cleanName.slice(0, 115),
          targetTab: AdminSectionTab.ALL_USERS,
          relatedTrackId: '',
          timeLabel: nowTimeHHMM(),
          read: false,
          adminAclUids: activeAdminAclUids,
        };
        if (canWriteUserCloudData(cred.user)) {
          await setDoc(doc(db, 'notifications', regAlertId), {
            ...regAlert,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
        emitWs('platform:event', { kind: 'admin_alert', alert: regAlert });

        setShowAuthModal(false);
        setShowProfileModal(true);
        pushToast(
          params.role === 'listener'
            ? 'Kamweflex Listener account created! Welcome to your Profile — stream music & videos or request Artist/Creator upgrade anytime.'
            : 'Kamweflex Artist account created! Welcome to your Profile — you can now upload music & videos and manage your KFX Wallet.',
          'success'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Registration failed.';
        if (msg.includes('operation-not-allowed')) {
          pushToast(
            'Please use Fast One-Tap Sign-In right below to create your Kamweflex account.',
            'warning'
          );
        } else {
          pushToast(msg, 'error');
        }
      } finally {
        isRegisteringRef.current = false;
      }
    },
    [activeAdminAclUids, emitWs, pushToast]
  );

  const requestPasswordReset = useCallback(
    async (emailInput: string): Promise<boolean> => {
      const cleanEmail = emailInput.trim();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        pushToast('Please enter a valid email address to receive your Kamweflex password reset link.', 'warning');
        return false;
      }
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        pushToast(
          `Kamweflex password reset link sent to ${cleanEmail}! Check your inbox and spam folder.`,
          'success'
        );
        return true;
      } catch (err) {
        pushToast(
          err instanceof Error
            ? err.message
            : 'Unable to send Kamweflex password reset email right now.',
          'error'
        );
        return false;
      }
    },
    [pushToast]
  );

  const changeAccountPassword = useCallback(
    async (newPassword: string): Promise<boolean> => {
      if (!auth.currentUser) {
        pushToast('Please sign in to your Kamweflex account first.', 'warning');
        return false;
      }
      if (!newPassword || newPassword.length < 6) {
        pushToast('Your new Kamweflex password must be at least 6 characters long.', 'warning');
        return false;
      }
      try {
        await updatePassword(auth.currentUser, newPassword);
        pushToast('Your Kamweflex account password has been updated successfully!', 'success');
        return true;
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/requires-recent-login' && auth.currentUser.email) {
          await sendPasswordResetEmail(auth, auth.currentUser.email).catch(() => {});
          pushToast(
            `For your security after a long session, Kamweflex also sent a direct password reset link to ${auth.currentUser.email}.`,
            'info'
          );
          return false;
        }
        pushToast(
          err instanceof Error ? err.message : 'Unable to update your Kamweflex password right now.',
          'error'
        );
        return false;
      }
    },
    [pushToast]
  );

  const requestEmailVerification = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) {
      pushToast('Please sign in to your Kamweflex account first.', 'warning');
      return false;
    }
    await auth.currentUser.reload().catch(() => {});
    if (auth.currentUser.emailVerified) {
      setFirebaseUser(auth.currentUser);
      pushToast('Your email address is verified! Super Admin & upload permissions are active.', 'success');
      return true;
    }
    try {
      await sendEmailVerification(auth.currentUser);
      pushToast(
        `Verification link sent to ${auth.currentUser.email || 'your email'}. Open the link in your inbox, or use Kamweflex One-Tap Sign-In for instant verified access.`,
        'success'
      );
      return true;
    } catch (err) {
      pushToast(
        err instanceof Error
          ? err.message
          : 'Unable to send verification email right now. Please try Kamweflex One-Tap Sign-In.',
        'error'
      );
      return false;
    }
  }, [pushToast]);

  const logoutAccount = useCallback(async () => {
    const cid = myWsClientIdRef.current;
    if (cid && auth.currentUser?.uid) {
      createdPresenceSessionIdsRef.current.delete(cid);
      await deleteDoc(doc(db, 'onlinePresence', cid)).catch(() => {});
    }
    await signOut(auth);
    setActivePageState(ActivePageView.HOME);
    setShowProfileModal(false);
    pushToast('Logged out of Kamweflex.', 'info');
  }, [pushToast]);

  // Progressive 4-Milestone Premium Track Billing (25% / 50% / 75% / 100%)
  // Total = coinEconomy.premiumStreamTotalCoins (default 50 Naira)
  // Uploader share = coinEconomy.premiumStreamArtistShareCoins (default 20 Naira), Remainder (30 Naira) -> Admin
  const processPremiumStreamMilestone = useCallback(
    async (track: Track, milestone: 25 | 50 | 75 | 100) => {
      if (!track.isPremium) return;
      if (isAdmin) return;
      if (currentProfile?.uid && currentProfile.uid === track.uploaderId) return;

      const isVideo = track.mediaType === 'video';
      const totalSongPrice = Math.max(
        4,
        Number(
          (isVideo ? coinEconomy.premiumVideoStreamTotalCoins : coinEconomy.premiumStreamTotalCoins) ||
            (isVideo ? 60 : 50)
        )
      );
      if (!firebaseUser || !currentProfile) {
        audioRef.current?.pause();
        videoElementRef.current?.pause();
        setShowAuthModal(true);
        pushToast(
          `Sign in with your account to stream Premium ${isVideo ? 'video' : 'track'} "${track.title}".`,
          'warning'
        );
        return;
      }

      const existingProgress = streamCharges[track.id]?.highestMilestonePaid || 0;
      if (existingProgress >= milestone) return;

      const lockKey = `${currentProfile.uid}:${track.id}:${milestone}`;
      if (milestoneChargeLocksRef.current.has(lockKey)) return;
      milestoneChargeLocksRef.current.add(lockKey);

      const milestonesToBill = ([25, 50, 75, 100] as const).filter(
        (m) => m > existingProgress && m <= milestone
      );
      if (milestonesToBill.length === 0) {
        milestoneChargeLocksRef.current.delete(lockKey);
        return;
      }

      const artistFullShare = Math.min(
        totalSongPrice,
        Math.max(
          0,
          Number(
            (isVideo
              ? coinEconomy.premiumVideoStreamArtistShareCoins
              : coinEconomy.premiumStreamArtistShareCoins) ?? (isVideo ? 25 : 20)
          )
        )
      );
      const quarterTotal = Number((totalSongPrice / 4).toFixed(2));
      const quarterArtist = Number((artistFullShare / 4).toFixed(2));
      const quarterAdmin = Math.max(0, Number((quarterTotal - quarterArtist).toFixed(2)));

      const chargeNow = Number((quarterTotal * milestonesToBill.length).toFixed(2));
      const artistGain = Number((quarterArtist * milestonesToBill.length).toFixed(2));
      const adminGain = Number((quarterAdmin * milestonesToBill.length).toFixed(2));

      try {
        const uid = currentProfile.uid;
        const nowEpoch = Date.now();
        const txId = sanitizeId(
          `tx_str_${uid.slice(0, 12)}_${track.id.slice(0, 16)}_${milestone}_${nowEpoch}`
        );
        const royaltyTxId = sanitizeId(
          `tx_roy_${track.uploaderId.slice(0, 10)}_${track.id.slice(0, 12)}_${milestone}_${nowEpoch}`
        );
        const adminTarget = users.find(
          (u) =>
            u.role === 'admin' &&
            u.status === 'active' &&
            u.uid !== uid &&
            u.uid !== track.uploaderId
        );

        let updatedBalance = currentProfile.kmCoins;
        let alreadySettled = false;
        let actualCharge = chargeNow;
        let actualArtistGain = artistGain;
        let artistNewBalance: number | null = null;
        let nextTrackStreams: number | null = null;
        let nextTrackEarned: number | null = null;
        let createdPayerTx: TransactionRecord | null = null;
        let createdRoyaltyTx: TransactionRecord | null = null;

        await runTransaction(db, async (tx) => {
          const payerRef = doc(db, 'users', uid);
          const chargeRef = doc(db, 'users', uid, 'streamCharges', track.id);
          const trackRef = doc(db, 'tracks', track.id);
          const uploaderRef =
            track.uploaderId && track.uploaderId !== uid
              ? doc(db, 'users', track.uploaderId)
              : null;

          const [payerSnap, chargeSnap, trackSnap, uploaderSnap] = await Promise.all([
            tx.get(payerRef),
            tx.get(chargeRef),
            tx.get(trackRef),
            uploaderRef ? tx.get(uploaderRef) : Promise.resolve(null),
          ]);

          if (!payerSnap.exists()) throw new Error('PROFILE_MISSING');
          const srvPaidMilestone = chargeSnap.exists()
            ? Number(chargeSnap.data()?.highestMilestonePaid || 0)
            : 0;
          if (srvPaidMilestone >= milestone) {
            alreadySettled = true;
            updatedBalance = Number(payerSnap.data()?.kmCoins || 0);
            return;
          }

          const srvSteps = ([25, 50, 75, 100] as const).filter(
            (m) => m > srvPaidMilestone && m <= milestone
          ).length;
          const srvCharge = Number((quarterTotal * srvSteps).toFixed(2));
          const srvArtistGain = Number((quarterArtist * srvSteps).toFixed(2));
          const srvAdminGain = Number((quarterAdmin * srvSteps).toFixed(2));

          actualCharge = srvCharge;
          actualArtistGain = srvArtistGain;

          const srvCoins = Number(payerSnap.data()?.kmCoins || 0);
          if (srvCoins < srvCharge) {
            throw new Error(`INSUFFICIENT_COINS:${srvCoins}`);
          }
          const payerPrevNW = Math.max(0, Number(payerSnap.data()?.nonWithdrawableCoins || 0));
          const spentNW = Math.min(payerPrevNW, srvCharge);
          const payerNextNW = Number(
            Math.min(srvCoins - srvCharge, Math.max(0, payerPrevNW - spentNW)).toFixed(2)
          );
          const nwFraction = srvCharge > 0 ? spentNW / srvCharge : 0;

          let adminSnap = null;
          const adminRef = adminTarget ? doc(db, 'users', adminTarget.uid) : null;
          if (adminRef && srvAdminGain > 0) {
            adminSnap = await tx.get(adminRef);
          }

          updatedBalance = Number((srvCoins - srvCharge).toFixed(2));
          tx.update(payerRef, {
            kmCoins: updatedBalance,
            ...(payerPrevNW > 0 || payerNextNW > 0 ? { nonWithdrawableCoins: payerNextNW } : {}),
            lastWalletTxId: txId,
            updatedAt: serverTimestamp(),
          });

          const prevCoinsPaid = chargeSnap.exists()
            ? Number(chargeSnap.data()?.totalCoinsPaid || 0)
            : 0;
          tx.set(chargeRef, {
            uid,
            trackId: track.id,
            highestMilestonePaid: milestone,
            totalCoinsPaid: Number((prevCoinsPaid + srvCharge).toFixed(2)),
            updatedAt: serverTimestamp(),
          });

          const payerRefCode = `KFX_PRM_${milestone}PCT_${nowEpoch}`.slice(0, 150);
          const payerDest = `Premium ${isVideo ? 'Video' : 'Stream'} ${milestone}% Milestone (${track.title})`.slice(0, 230);
          createdPayerTx = {
            id: txId,
            userId: uid,
            userName: (currentProfile.stageName || currentProfile.displayName).slice(0, 130),
            type: 'stream_charge',
            amountCoins: srvCharge,
            amountNaira: coinsToNaira(srvCharge, coinEconomy.nairaPerCoin),
            amountLocal: coinsToNaira(srvCharge, coinEconomy.nairaPerCoin),
            currencyCode: 'NGN',
            exchangeRateToNgn: 1,
            exchangeRateCapturedAtMs: Date.now(),
            status: 'completed',
            reference: payerRefCode,
            trackId: track.id,
            recipientId: track.uploaderId,
            payoutDestination: payerDest,
            adminAclUids: activeAdminAclUids,
          };

          tx.set(doc(db, 'transactions', txId), {
            ...createdPayerTx,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (trackSnap.exists()) {
            const curStreams = Number(trackSnap.data()?.streams || 0);
            const curEarned = Number(trackSnap.data()?.kmCoinsEarned || 0);
            nextTrackStreams = srvPaidMilestone === 0 ? curStreams + 1 : curStreams;
            nextTrackEarned = Number((curEarned + srvArtistGain).toFixed(2));
            tx.update(trackRef, {
              streams: nextTrackStreams,
              kmCoinsEarned: nextTrackEarned,
              updatedAt: serverTimestamp(),
            });
          }

          if (
            uploaderRef &&
            uploaderSnap &&
            uploaderSnap.exists() &&
            uploaderSnap.data()?.status === 'active' &&
            srvArtistGain > 0
          ) {
            const upData = uploaderSnap.data();
            const upCoins = Number(upData?.kmCoins || 0);
            const upPrevNW = Math.max(0, Number(upData?.nonWithdrawableCoins || 0));
            const carriedArtistNW = Number((srvArtistGain * nwFraction).toFixed(2));
            artistNewBalance = Number((upCoins + srvArtistGain).toFixed(2));
            tx.update(uploaderRef, {
              kmCoins: artistNewBalance,
              ...(carriedArtistNW > 0
                ? { nonWithdrawableCoins: Number((upPrevNW + carriedArtistNW).toFixed(2)) }
                : {}),
              updatedAt: serverTimestamp(),
            });

            const royRefCode = `KFX_ROY_PRM_${milestone}PCT_${nowEpoch}`.slice(0, 150);
            const royDest = `Premium ${isVideo ? 'Video' : 'Stream'} ${milestone}% Royalty — "${track.title}"`.slice(0, 230);
            createdRoyaltyTx = {
              id: royaltyTxId,
              userId: track.uploaderId,
              userName: String(
                upData?.stageName || upData?.displayName || track.artistName || 'Artist'
              ).slice(0, 130),
              type: 'royalty',
              amountCoins: srvArtistGain,
              amountNaira: coinsToNaira(srvArtistGain, coinEconomy.nairaPerCoin),
              amountLocal: coinsToNaira(srvArtistGain, coinEconomy.nairaPerCoin),
              currencyCode: 'NGN',
              exchangeRateToNgn: 1,
              exchangeRateCapturedAtMs: Date.now(),
              status: 'completed',
              reference: royRefCode,
              trackId: track.id,
              payoutDestination: royDest,
              adminAclUids: activeAdminAclUids,
            };

            tx.set(doc(db, 'transactions', royaltyTxId), {
              ...createdRoyaltyTx,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          if (
            adminRef &&
            adminSnap &&
            adminSnap.exists() &&
            adminSnap.data()?.status === 'active' &&
            srvAdminGain > 0
          ) {
            const admCoins = Number(adminSnap.data()?.kmCoins || 0);
            tx.update(adminRef, {
              kmCoins: Number((admCoins + srvAdminGain).toFixed(2)),
              updatedAt: serverTimestamp(),
            });
          }
        });

        if (alreadySettled) {
          setStreamCharges((prev) => ({
            ...prev,
            [track.id]: {
              uid,
              trackId: track.id,
              highestMilestonePaid: Math.max(
                prev[track.id]?.highestMilestonePaid || 0,
                milestone
              ) as 0 | 25 | 50 | 75 | 100,
              totalCoinsPaid: prev[track.id]?.totalCoinsPaid || 0,
            },
          }));
          setCurrentProfile((prev) => (prev ? { ...prev, kmCoins: updatedBalance } : prev));
          return;
        }

        setStreamCharges((prev) => ({
          ...prev,
          [track.id]: {
            uid,
            trackId: track.id,
            highestMilestonePaid: milestone,
            totalCoinsPaid: Number(((prev[track.id]?.totalCoinsPaid || 0) + actualCharge).toFixed(2)),
          },
        }));
        setCurrentProfile((prev) =>
          prev
            ? {
                ...prev,
                kmCoins: updatedBalance,
                ...(typeof prev.nonWithdrawableCoins === 'number'
                  ? {
                      nonWithdrawableCoins: Number(
                        Math.min(
                          updatedBalance,
                          Math.max(0, prev.nonWithdrawableCoins - actualCharge)
                        ).toFixed(2)
                      ),
                    }
                  : {}),
              }
            : prev
        );

        if (createdPayerTx) {
          const pTx = createdPayerTx as TransactionRecord;
          setCloudTransactions((prev) =>
            prev.some((t) => t.id === pTx.id) ? prev : [pTx, ...prev]
          );
        }
        if (artistNewBalance !== null) {
          const newBal = artistNewBalance;
          setCloudUsers((prev) =>
            prev.map((u) => (u.uid === track.uploaderId ? { ...u, kmCoins: newBal } : u))
          );
        }
        if (nextTrackEarned !== null || nextTrackStreams !== null) {
          setCloudTracks((prev) =>
            prev.map((t) =>
              t.id === track.id
                ? {
                    ...t,
                    ...(nextTrackStreams !== null ? { streams: nextTrackStreams } : {}),
                    ...(nextTrackEarned !== null ? { kmCoinsEarned: nextTrackEarned } : {}),
                  }
                : t
            )
          );
        }

        emitWs('platform:event', {
          kind: 'premium_stream_royalty',
          trackId: track.id,
          uploaderId: track.uploaderId,
          artistNewBalance,
          streams: nextTrackStreams,
          kmCoinsEarned: nextTrackEarned,
          royaltyTx: createdRoyaltyTx,
          milestone,
          artistGain: actualArtistGain,
        });

        setCoinStatusBanner(
          milestone === 100
            ? 'Premium Track Unlocked • Unlimited Replays'
            : 'Premium Track Playing'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.startsWith('INSUFFICIENT_COINS:')) {
          audioRef.current?.pause();
          videoElementRef.current?.pause();
          setShowWalletModal(true);
          pushToast(
            `Insufficient KM Coins to continue Premium ${isVideo ? 'video' : 'stream'} "${track.title}". Top up your wallet to continue.`,
            'error'
          );
        } else {
          console.warn('Kamweflex premium milestone settlement warning:', msg);
        }
      } finally {
        milestoneChargeLocksRef.current.delete(lockKey);
      }
    },
    [
      isAdmin,
      currentProfile,
      firebaseUser,
      streamCharges,
      coinEconomy.premiumStreamTotalCoins,
      coinEconomy.premiumStreamArtistShareCoins,
      coinEconomy.premiumVideoStreamTotalCoins,
      coinEconomy.premiumVideoStreamArtistShareCoins,
      coinEconomy.nairaPerCoin,
      activeAdminAclUids,
      users,
      emitWs,
      pushToast,
    ]
  );

  // KM Coin Legitimate Free-Track / Free-Video Stream Verification (1 KM Coin per 100 plays — silent in background)
  const verifyAndCreditStream = useCallback(
    async (track: Track, listenedSec: number) => {
      if (track.isPremium) return; // Premium tracks/videos use 25/50/75/100% milestone billing
      const isVideo = track.mediaType === 'video';
      const activeKey = isVideo ? activeVideoSessionKeyRef.current : activePlaySessionKeyRef.current;
      const sessionPlayKey = `${activeKey}:${track.id}`;
      if (creditedPlayKeysRef.current.has(sessionPlayKey)) return;
      creditedPlayKeysRef.current.add(sessionPlayKey);

      // Keep artist coin earnings completely hidden from public audience (works silently in background)
      setCoinStatusBanner('');

      let eligible = false;
      let validatedViaServer = false;

      const streamRes = await callExternalApi<{ eligible?: boolean }>('/api/streams/validate', {
        service: 'streams',
        operationLabel: 'Stream telemetry validation',
        fetchInit: {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            trackId: track.id,
            uploaderId: track.uploaderId,
            listenerId: currentProfile?.uid || null,
            isAdmin,
            clientSessionId: clientSessionIdRef.current,
            listenedSeconds: listenedSec,
            earnAmountCoins: 1,
          }),
        },
        timeoutMs: 8000,
        toastTone: 'warning',
        toastCooldownMs: 120_000,
      });
      if (streamRes.ok && streamRes.data) {
        eligible = Boolean(streamRes.data.eligible);
        validatedViaServer = true;
      }

      if (!validatedViaServer) {
        const now = Date.now();
        const lastAt = localStreamCooldownRef.current.get(track.id) || 0;
        if (isAdmin) {
          eligible = false;
        } else if (currentProfile?.uid && currentProfile.uid === track.uploaderId) {
          eligible = false;
        } else if (listenedSec < 8) {
          eligible = false;
        } else if (now - lastAt < 60_000) {
          eligible = false;
        } else {
          localStreamCooldownRef.current.set(track.id, now);
          eligible = true;
        }
      }

      try {
        if (!eligible) {
          if (canWriteUserCloudData(firebaseUser) && cloudTracks.some((t) => t.id === track.id)) {
            await updateDoc(doc(db, 'tracks', track.id), {
              streams: increment(1),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          return;
        }

        // Legitimate free play: +1 stream every play, and +1 KM Coin to Artist every 100 plays (silently in background)
        if (
          canWriteUserCloudData(firebaseUser) &&
          !isAdmin &&
          currentProfile?.uid !== track.uploaderId &&
          cloudTracks.some((t) => t.id === track.id)
        ) {
          let nextStreamsOut = (track.streams || 0) + 1;
          let nextEarnedOut: number | undefined;
          let artistNewBalanceOut: number | undefined;
          let createdRoyaltyTx: TransactionRecord | undefined;

          await runTransaction(db, async (tx) => {
            const trackRef = doc(db, 'tracks', track.id);
            const trackSnap = await tx.get(trackRef);
            if (!trackSnap.exists()) return;

            const prevStreams = Math.max(0, Math.floor(Number(trackSnap.data()?.streams || 0)));
            const nextStreams = prevStreams + 1;
            nextStreamsOut = nextStreams;

            // Free release rule: Artist earns 1 KM Coin per 100 plays
            const milestoneCoins = Math.floor(nextStreams / 100) - Math.floor(prevStreams / 100);

            if (milestoneCoins > 0) {
              const uploaderRef = doc(db, 'users', track.uploaderId);
              const uploaderSnap = await tx.get(uploaderRef);
              const prevEarned = Number(trackSnap.data()?.kmCoinsEarned || 0);
              const nextEarned = Number((prevEarned + milestoneCoins).toFixed(2));
              nextEarnedOut = nextEarned;

              tx.update(trackRef, {
                streams: nextStreams,
                kmCoinsEarned: nextEarned,
                updatedAt: serverTimestamp(),
              });

              if (uploaderSnap.exists() && uploaderSnap.data()?.status === 'active') {
                const prevCoins = Number(uploaderSnap.data()?.kmCoins || 0);
                const nextCoins = Number((prevCoins + milestoneCoins).toFixed(2));
                artistNewBalanceOut = nextCoins;
                const uploaderDisplay = String(
                  uploaderSnap.data()?.stageName ||
                    uploaderSnap.data()?.displayName ||
                    track.artistName ||
                    'Artist'
                ).slice(0, 130);

                tx.update(uploaderRef, {
                  kmCoins: nextCoins,
                  updatedAt: serverTimestamp(),
                });

                const royTxId = sanitizeId(
                  `tx_roy_${track.id.slice(0, 10)}_${nextStreams}_${Date.now()}`
                );
                const royNaira = coinsToNaira(milestoneCoins, coinEconomy.nairaPerCoin);
                createdRoyaltyTx = {
                  id: royTxId,
                  userId: track.uploaderId,
                  userName: uploaderDisplay,
                  type: 'royalty',
                  amountCoins: milestoneCoins,
                  amountNaira: royNaira,
                  amountLocal: royNaira,
                  currencyCode: 'NGN',
                  exchangeRateToNgn: 1,
                  exchangeRateCapturedAtMs: Date.now(),
                  status: 'completed',
                  reference: `KFX_100PLAYS_${nextStreams}_${Date.now()}`.slice(0, 140),
                  trackId: track.id,
                  payoutDestination: `Free Release 100-Play Milestone (${nextStreams.toLocaleString()} plays): "${track.title}"`.slice(
                    0,
                    230
                  ),
                  adminAclUids: activeAdminAclUids,
                };
                tx.set(doc(db, 'transactions', royTxId), {
                  ...createdRoyaltyTx,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            } else {
              tx.update(trackRef, {
                streams: nextStreams,
                updatedAt: serverTimestamp(),
              });
            }
          });

          emitWs('platform:event', {
            kind: 'premium_stream_royalty',
            trackId: track.id,
            uploaderId: track.uploaderId,
            streams: nextStreamsOut,
            ...(typeof nextEarnedOut === 'number' ? { kmCoinsEarned: nextEarnedOut } : {}),
            ...(typeof artistNewBalanceOut === 'number'
              ? { artistNewBalance: artistNewBalanceOut }
              : {}),
            ...(createdRoyaltyTx ? { royaltyTx: createdRoyaltyTx } : {}),
          });
        }
      } catch {
        // Ignore transient network errors without touching local or cloud state
      }
    },
    [
      currentProfile,
      isAdmin,
      firebaseUser,
      cloudTracks,
      coinEconomy.nairaPerCoin,
      activeAdminAclUids,
      emitWs,
      callExternalApi,
    ]
  );

  // Hydrate per-user verified playback progress on sign-in & reset on account switch
  useEffect(() => {
    const uid = firebaseUser?.uid || 'guest';
    const storageKey = `kfx_verified_playback_v1_${uid}`;
    let localLoaded: Record<string, VerifiedPlaybackEntryLocal> = {};
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(storageKey);
        const parsed = raw ? (JSON.parse(raw) as Record<string, VerifiedPlaybackEntryLocal>) : null;
        if (parsed && typeof parsed === 'object') {
          localLoaded = parsed;
        }
      } catch {
        // ignore storage parse failure
      }
    }
    setVerifiedPlaybackMap(localLoaded);

    if (!firebaseUser) return;
    let cancelled = false;
    void (async () => {
      try {
        const headers = await getFirebaseAuthHeaders();
        if (!headers.Authorization || cancelled) return;
        const resp = await fetch(resolveApiUrl('/api/playback-progress'), {
          headers,
          cache: 'no-store',
        });
        if (!resp.ok || cancelled) return;
        const json = (await resp.json()) as {
          ok?: boolean;
          items?: Record<
            string,
            { verifiedPlayedSec?: number; durationSec?: number; unlocked25?: boolean }
          >;
        };
        if (!json?.ok || !json.items || cancelled) return;
        setVerifiedPlaybackMap((prev) => {
          const merged: Record<string, VerifiedPlaybackEntryLocal> = { ...prev };
          for (const [trackId, srv] of Object.entries(json.items || {})) {
            const existing = merged[trackId];
            const srvDur = Number(srv.durationSec || 0);
            const srvPlayed = Number(srv.verifiedPlayedSec || 0);
            merged[trackId] = {
              durationSec: Math.max(existing?.durationSec || 0, srvDur),
              verifiedPlayedSec: Math.max(existing?.verifiedPlayedSec || 0, srvPlayed),
              unlocked25: Boolean(existing?.unlocked25 || srv.unlocked25),
            };
          }
          try {
            window.localStorage.setItem(storageKey, JSON.stringify(merged));
          } catch {
            // ignore quota
          }
          return merged;
        });
      } catch {
        // ignore background sync error
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [firebaseUser]);

  const flushVerifiedPlaybackToServer = useCallback(
    async (trackId: string, deltaSec: number, durationSec: number, rate: number) => {
      if (!firebaseUser || !trackId || deltaSec <= 0 || durationSec < 3) return;
      try {
        const headers = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
        if (!headers.Authorization) return;
        const resp = await fetch(
          resolveApiUrl(`/api/tracks/${encodeURIComponent(trackId)}/playback-progress`),
          {
            method: 'POST',
            headers,
            body: JSON.stringify({
              deltaSec: Number(deltaSec.toFixed(2)),
              durationSec: Number(durationSec.toFixed(2)),
              playbackRate: rate,
              sessionId: clientSessionIdRef.current,
            }),
          }
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          ok?: boolean;
          verifiedPlayedSec?: number;
          durationSec?: number;
          unlocked25?: boolean;
        };
        if (data?.ok) {
          const uid = firebaseUser.uid;
          setVerifiedPlaybackMap((prev) => {
            const cur = prev[trackId];
            const nextEntry: VerifiedPlaybackEntryLocal = {
              verifiedPlayedSec: Math.max(
                cur?.verifiedPlayedSec || 0,
                Number(data.verifiedPlayedSec || 0)
              ),
              durationSec: Math.max(cur?.durationSec || 0, Number(data.durationSec || durationSec)),
              unlocked25: Boolean(cur?.unlocked25 || data.unlocked25),
            };
            const nextMap = { ...prev, [trackId]: nextEntry };
            try {
              window.localStorage.setItem(`kfx_verified_playback_v1_${uid}`, JSON.stringify(nextMap));
            } catch {
              // ignore storage quota
            }
            return nextMap;
          });
        }
      } catch {
        // ignore transient heartbeat failure; local verified state persists
      }
    },
    [firebaseUser]
  );

  const flushVerifiedPlaybackToServerRef = useRef(flushVerifiedPlaybackToServer);
  flushVerifiedPlaybackToServerRef.current = flushVerifiedPlaybackToServer;

  const commitActiveOfflineTrackCache = useCallback(
    (
      meta: NonNullable<(typeof audioActiveWatchRef)['current']['sessionMeta']>,
      promoteOnly = false
    ) => {
      const { offlineItem, swAudioUrl } = meta;
      if (!promoteOnly && swAudioUrl && 'serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'CACHE_LISTENED_TRACK',
          track: offlineItem,
        });
      }
      setOfflineTracks((prev) => {
        const next = [offlineItem, ...prev.filter((t) => t.id !== offlineItem.id)].slice(0, 2);
        try {
          localStorage.setItem('kamweflex_offline_recent_tracks', JSON.stringify(next));
        } catch {
          // ignore quota error
        }
        return next;
      });
    },
    []
  );
  const commitActiveOfflineTrackCacheRef = useRef(commitActiveOfflineTrackCache);
  commitActiveOfflineTrackCacheRef.current = commitActiveOfflineTrackCache;

  const recordGenuinePlaybackSample = useCallback(
    (
      kind: 'audio' | 'video',
      track: Track | null,
      curPos: number,
      mediaDur: number,
      rate: number,
      isActivelyPlaying: boolean
    ) => {
      const watch = kind === 'audio' ? audioActiveWatchRef.current : videoActiveWatchRef.current;
      const nowMs = Date.now();
      if (!track || !isActivelyPlaying) {
        watch.lastWallMs = 0;
        return;
      }

      const fallbackDur = parseTrackDurationSeconds(track.duration);
      const effDur =
        Number.isFinite(mediaDur) && mediaDur >= 3
          ? mediaDur
          : Number.isFinite(fallbackDur) && fallbackDur >= 3
          ? fallbackDur
          : 0;
      if (effDur < 3 || !Number.isFinite(curPos) || curPos < 0) {
        watch.lastWallMs = 0;
        return;
      }

      if (watch.trackId !== track.id) {
        watch.trackId = track.id;
        watch.lastPosSec = curPos;
        watch.lastWallMs = nowMs;
        watch.unsyncedDeltaSec = 0;
        watch.lastSyncWallMs = 0;
        if (kind === 'audio') {
          audioActiveWatchRef.current.sessionPlayedSec = 0;
          audioActiveWatchRef.current.cachedSessionTrackId = '';
        }
        return;
      }

      if (watch.lastWallMs <= 0) {
        watch.lastPosSec = curPos;
        watch.lastWallMs = nowMs;
        return;
      }

      const dtWall = (nowMs - watch.lastWallMs) / 1000;
      const dtMedia = curPos - watch.lastPosSec;
      const safeRate = Number.isFinite(rate) && rate > 0 ? Math.min(2, Math.max(0.5, rate)) : 1;

      // Always advance cursor so timeline seeks & jumps never accumulate false playback credit
      watch.lastPosSec = curPos;
      watch.lastWallMs = nowMs;

      const maxLegitMediaDelta = Math.max(2.5, dtWall * safeRate + 1.1);
      if (dtWall <= 0.05 || dtWall > 6 || dtMedia <= 0 || dtMedia > maxLegitMediaDelta) {
        return;
      }

      const accepted = Math.min(dtMedia, dtWall * safeRate + 0.5);
      watch.unsyncedDeltaSec += accepted;

      if (kind === 'audio') {
        const audioWatch = audioActiveWatchRef.current;
        audioWatch.sessionPlayedSec += accepted;
        if (
          audioWatch.sessionPlayedSec >= 3 &&
          audioWatch.cachedSessionTrackId !== track.id &&
          audioWatch.sessionMeta?.offlineItem.id === track.id
        ) {
          audioWatch.cachedSessionTrackId = track.id;
          commitActiveOfflineTrackCacheRef.current(audioWatch.sessionMeta, false);
        }
      }

      const uid = currentProfileRef.current?.uid || 'guest';
      let crossed25 = false;
      setVerifiedPlaybackMap((prev) => {
        const existing = prev[track.id];
        const nextDur = Math.max(existing?.durationSec || 0, effDur);
        const nextPlayed = Number(
          Math.min(nextDur, (existing?.verifiedPlayedSec || 0) + accepted).toFixed(2)
        );
        const nextUnlocked25 = Boolean(existing?.unlocked25 || nextPlayed >= nextDur * 0.25);
        if (!existing?.unlocked25 && nextUnlocked25) {
          crossed25 = true;
        }
        const nextEntry: VerifiedPlaybackEntryLocal = {
          verifiedPlayedSec: nextPlayed,
          durationSec: Number(nextDur.toFixed(2)),
          unlocked25: nextUnlocked25,
        };
        const nextMap = { ...prev, [track.id]: nextEntry };
        verifiedPlaybackMapRef.current = nextMap;
        try {
          window.localStorage.setItem(`kfx_verified_playback_v1_${uid}`, JSON.stringify(nextMap));
        } catch {
          // ignore quota error
        }
        return nextMap;
      });

      if (
        watch.unsyncedDeltaSec >= 2 ||
        crossed25 ||
        nowMs - watch.lastSyncWallMs >= 3000
      ) {
        const chunk = Math.min(10, watch.unsyncedDeltaSec);
        watch.unsyncedDeltaSec = Math.max(0, watch.unsyncedDeltaSec - chunk);
        watch.lastSyncWallMs = nowMs;
        void flushVerifiedPlaybackToServerRef.current(track.id, chunk, effDur, safeRate);
      }
    },
    []
  );
  const recordGenuinePlaybackSampleRef = useRef(recordGenuinePlaybackSample);
  recordGenuinePlaybackSampleRef.current = recordGenuinePlaybackSample;

  // Live refs for audio ended / milestone settlement so full-played tracks NEVER miss the 100% milestone
  const processPremiumStreamMilestoneRef = useRef(processPremiumStreamMilestone);
  const verifyAndCreditStreamRef = useRef(verifyAndCreditStream);
  const onAudioEndedAdvanceRef = useRef<() => void>(() => {});

  useEffect(() => {
    processPremiumStreamMilestoneRef.current = processPremiumStreamMilestone;
    verifyAndCreditStreamRef.current = verifyAndCreditStream;
  }, [processPremiumStreamMilestone, verifyAndCreditStream]);

  // Audio Element Lifecycle + MediaSession API (Phone Notification Bar)
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const resetAudioWatchCursor = () => {
      audioActiveWatchRef.current.lastWallMs = 0;
      audioActiveWatchRef.current.lastPosSec = audio.currentTime || 0;
    };

    const handleTimeUpdate = () => {
      const cur = audio.currentTime || 0;
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      setCurrentTime(cur);
      setDuration(dur);

      const activelyPlaying =
        !audio.paused && !audio.ended && !audio.seeking && audio.readyState >= 2;
      recordGenuinePlaybackSampleRef.current(
        'audio',
        currentTrackRef.current,
        cur,
        dur,
        audio.playbackRate || 1,
        activelyPlaying
      );

      if ('mediaSession' in navigator && dur > 0 && cur <= dur) {
        try {
          navigator.mediaSession.setPositionState({
            duration: dur,
            playbackRate: audio.playbackRate || 1,
            position: cur,
          });
        } catch {
          // Ignore unsupported positionState edge case
        }
      }
    };

    const handlePlay = () => {
      setIsPlaying(true);
      audioActiveWatchRef.current.lastPosSec = audio.currentTime || 0;
      audioActiveWatchRef.current.lastWallMs = Date.now();
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'playing';
      }
    };

    const handlePause = () => {
      setIsPlaying(false);
      resetAudioWatchCursor();
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'paused';
      }
    };

    const handleEnded = () => {
      resetAudioWatchCursor();
      const finishedTrack = currentTrackRef.current;
      if (finishedTrack) {
        const rec = verifiedPlaybackMapRef.current[finishedTrack.id];
        const finalDur =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration
            : rec?.durationSec || parseTrackDurationSeconds(finishedTrack.duration);
        const verifiedPlayed = rec?.verifiedPlayedSec || 0;
        if (finishedTrack.isPremium) {
          if (finalDur >= 3 && verifiedPlayed >= finalDur * 0.85) {
            void processPremiumStreamMilestoneRef.current(finishedTrack, 100);
          }
        } else if (verifiedPlayed >= 8) {
          void verifyAndCreditStreamRef.current(finishedTrack, verifiedPlayed);
        }
      }
      onAudioEndedAdvanceRef.current();
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleTimeUpdate);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('playing', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('waiting', resetAudioWatchCursor);
    audio.addEventListener('stalled', resetAudioWatchCursor);
    audio.addEventListener('seeking', resetAudioWatchCursor);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleTimeUpdate);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('playing', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('waiting', resetAudioWatchCursor);
      audio.removeEventListener('stalled', resetAudioWatchCursor);
      audio.removeEventListener('seeking', resetAudioWatchCursor);
      audio.removeEventListener('ended', handleEnded);
    };
  }, []);

  // Trigger KM Coin verification (free tracks) & 25/50/75/100% milestone billing (premium tracks)
  // Uses genuine active playback seconds rather than seek-able currentTime alone
  useEffect(() => {
    if (!isPlaying || !currentTrack) return;

    const rec = verifiedPlaybackMap[currentTrack.id];
    const verifiedSec = rec?.verifiedPlayedSec || 0;
    const effDur =
      duration >= 3
        ? duration
        : rec && rec.durationSec >= 3
        ? rec.durationSec
        : parseTrackDurationSeconds(currentTrack.duration);

    if (currentTrack.isPremium) {
      const verifiedPct = effDur >= 3 ? (verifiedSec / effDur) * 100 : 0;
      const paid = streamCharges[currentTrack.id]?.highestMilestonePaid || 0;
      if (verifiedPct >= 95 && paid < 100) {
        void processPremiumStreamMilestone(currentTrack, 100);
      } else if (verifiedPct >= 75 && paid < 75) {
        void processPremiumStreamMilestone(currentTrack, 75);
      } else if (verifiedPct >= 50 && paid < 50) {
        void processPremiumStreamMilestone(currentTrack, 50);
      } else if (verifiedPct >= 25 && paid < 25) {
        void processPremiumStreamMilestone(currentTrack, 25);
      }
      return;
    }

    if (verifiedSec >= 8) {
      void verifyAndCreditStream(currentTrack, verifiedSec);
    }
  }, [
    isPlaying,
    currentTrack,
    currentTime,
    duration,
    verifiedPlaybackMap,
    streamCharges,
    processPremiumStreamMilestone,
    verifyAndCreditStream,
  ]);

  // Trigger KM Coin verification & 25/50/75/100% milestone billing for Music Videos using genuine playback
  useEffect(() => {
    if (!isVideoPlaying || !currentVideo) return;

    const rec = verifiedPlaybackMap[currentVideo.id];
    const verifiedSec = rec?.verifiedPlayedSec || 0;
    const effDur =
      videoDuration >= 3
        ? videoDuration
        : rec && rec.durationSec >= 3
        ? rec.durationSec
        : parseTrackDurationSeconds(currentVideo.duration);

    if (currentVideo.isPremium) {
      const verifiedPct = effDur >= 3 ? (verifiedSec / effDur) * 100 : 0;
      const paid = streamCharges[currentVideo.id]?.highestMilestonePaid || 0;
      if (verifiedPct >= 95 && paid < 100) {
        void processPremiumStreamMilestone(currentVideo, 100);
      } else if (verifiedPct >= 75 && paid < 75) {
        void processPremiumStreamMilestone(currentVideo, 75);
      } else if (verifiedPct >= 50 && paid < 50) {
        void processPremiumStreamMilestone(currentVideo, 50);
      } else if (verifiedPct >= 25 && paid < 25) {
        void processPremiumStreamMilestone(currentVideo, 25);
      }
      return;
    }

    if (verifiedSec >= 8) {
      void verifyAndCreditStream(currentVideo, verifiedSec);
    }
  }, [
    isVideoPlaying,
    currentVideo,
    videoCurrentTime,
    videoDuration,
    verifiedPlaybackMap,
    streamCharges,
    processPremiumStreamMilestone,
    verifyAndCreditStream,
  ]);

  // Mirror the real Media3 state into the existing website player UI while
  // leaving browser playback untouched outside the Android native container.
  useEffect(() => {
    const handleNativePlaybackState = (event: Event) => {
      const detail = (event as CustomEvent<any>).detail;
      if (!detail || detail.type !== 'nativePlaybackState') return;

      const hasActiveNativeMedia = Boolean(
        detail.currentTrack?.id || detail.isPlaying || detail.isBuffering
      );
      nativePlaybackActiveRef.current = hasActiveNativeMedia;

      const nativeId = String(detail.currentTrack?.id || '');
      if (nativeId) {
        const existing =
          currentTrackRef.current?.id === nativeId
            ? currentTrackRef.current
            : approvedPlayableTracksRef.current.find((item) => item.id === nativeId);
        const nextTrack =
          existing ||
          ({
            ...(detail.currentTrack || {}),
            artistName: detail.currentTrack?.artist || 'Kamweflex Artist',
            coverUrl: detail.currentTrack?.artworkUrl || '',
            audioUrl: detail.currentTrack?.audioUrl || '',
            mediaType: 'audio',
          } as Track);
        currentTrackRef.current = nextTrack;
        setCurrentTrack(nextTrack);
      }

      const positionMs = Math.max(0, Number(detail.positionMs || 0));
      const durationMs = Math.max(0, Number(detail.durationMs || 0));
      const positionSec = positionMs / 1000;
      const durationSec = durationMs / 1000;
      const playing = Boolean(detail.isPlaying);
      const rate = Number(detail.playbackSpeed || 1);

      nativePlayheadRef.current = {
        positionMs,
        durationMs,
        isPlaying: playing,
        playbackSpeed: Number.isFinite(rate) && rate > 0 ? rate : 1,
        capturedPerfMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
      };

      isPlayingRef.current = playing;
      setIsPlaying(playing);
      setCurrentTime(positionSec);
      if (durationSec > 0) setDuration(durationSec);

      if (hasActiveNativeMedia) {
        if (
          typeof detail.shuffleEnabled === 'boolean' &&
          detail.shuffleEnabled !== shuffleEnabledRef.current
        ) {
          shuffleEnabledRef.current = detail.shuffleEnabled;
          setShuffleEnabled(detail.shuffleEnabled);
        }
        if (
          detail.repeatMode === 'off' ||
          detail.repeatMode === 'all' ||
          detail.repeatMode === 'one'
        ) {
          if (detail.repeatMode !== repeatModeRef.current) {
            repeatModeRef.current = detail.repeatMode;
            setRepeatMode(detail.repeatMode);
          }
        }
      }

      if (detail.errorMessage) {
        const cleanErr = sanitizeKamweflexText(String(detail.errorMessage));
        if (cleanErr && nativeLastErrorRef.current !== cleanErr) {
          nativeLastErrorRef.current = cleanErr;
          pushToastRef.current(`Playback notice: ${cleanErr}`, 'error');
        }
      } else if (playing) {
        nativeLastErrorRef.current = '';
      }

      const active = currentTrackRef.current;
      if (active && durationSec > 0) {
        recordGenuinePlaybackSampleRef.current(
          'audio',
          active,
          positionSec,
          durationSec,
          rate,
          playing
        );
      }
    };

    const handleNativeBridgeMessage = (event: Event) => {
      const detail = (event as CustomEvent<any>).detail;
      if (!detail || typeof detail !== 'object') return;

      if (detail.type === 'helloAck') {
        if (Array.isArray(detail.capabilities)) {
          nativeCapabilitiesRef.current = detail.capabilities.map((c: unknown) => String(c || ''));
        }
        if (
          detail.pushPermission === 'granted' ||
          detail.pushPermission === 'denied' ||
          detail.pushPermission === 'default'
        ) {
          setPushPermissionState((prev) => (prev === 'granted' ? prev : detail.pushPermission));
        }
        return;
      }

      if (detail.type === 'pushStatus') {
        if (
          detail.permission === 'granted' ||
          detail.permission === 'denied' ||
          detail.permission === 'default'
        ) {
          setPushPermissionState(detail.permission);
        }
        return;
      }

      if (detail.type === 'commandResult') {
        if (detail.success === false && detail.error) {
          pushToastRef.current(sanitizeKamweflexText(String(detail.error)), 'error');
        }
        return;
      }

      if (detail.type === 'nativeTrackCompleted') {
        const completedId = String(detail.track?.id || '');
        if (!completedId) return;
        const finishedTrack =
          currentTrackRef.current?.id === completedId
            ? currentTrackRef.current
            : approvedPlayableTracksRef.current.find((item) => item.id === completedId);
        if (!finishedTrack) return;

        const rec = verifiedPlaybackMapRef.current[finishedTrack.id];
        const reportedDur = Number(detail.durationSec || 0);
        const finalDur =
          reportedDur > 0
            ? reportedDur
            : rec?.durationSec || parseTrackDurationSeconds(finishedTrack.duration);
        const verifiedPlayed = rec?.verifiedPlayedSec || 0;
        if (finishedTrack.isPremium) {
          if (finalDur >= 3 && verifiedPlayed >= finalDur * 0.85) {
            void processPremiumStreamMilestoneRef.current(finishedTrack, 100);
          }
        } else if (verifiedPlayed >= 8) {
          void verifyAndCreditStreamRef.current(finishedTrack, verifiedPlayed);
        }
      }
    };

    window.addEventListener('kfx:native-playback-state', handleNativePlaybackState as EventListener);
    window.addEventListener('kfx:native-bridge-message', handleNativeBridgeMessage as EventListener);
    return () => {
      window.removeEventListener('kfx:native-playback-state', handleNativePlaybackState as EventListener);
      window.removeEventListener('kfx:native-bridge-message', handleNativeBridgeMessage as EventListener);
    };
  }, []);

  const playVideoRef = useRef<((videoTrack: Track) => void) | null>(null);

  const playTrack = useCallback(
    (track: Track) => {
      if (track.mediaType === 'video' && playVideoRef.current) {
        playVideoRef.current(track);
        return;
      }

      if (track.status === 'suspended' && !isAdmin) {
        pushToast(
          'Auditor/CEO Notice: This track is currently on official moderation suspension.',
          'error'
        );
        return;
      }

      const premTotal = Number(coinEconomy.premiumStreamTotalCoins || 50);
      const premTotalNaira = formatNairaFromCoins(premTotal, coinEconomy.nairaPerCoin);

      // Pre-check Premium access if not Admin and not the song's uploader
      if (track.isPremium && !isAdmin && currentProfile?.uid !== track.uploaderId) {
        if (!firebaseUser || !currentProfile) {
          setShowAuthModal(true);
          pushToast(
            `Sign in to stream Premium track "${track.title}".`,
            'warning'
          );
          return;
        }
        const paidSoFar = streamCharges[track.id]?.highestMilestonePaid || 0;
        const quarterNeeded = Number((premTotal / 4).toFixed(2));
        if (paidSoFar < 100 && (currentProfile.kmCoins || 0) < quarterNeeded && paidSoFar === 0) {
          openWalletToDeposit();
          pushToast(
            `Your wallet balance is too low to play Premium track "${track.title}". Deposit KM Coins to continue.`,
            'warning'
          );
          return;
        }
      }

      // Auto-pause active video & studio preview audio if user starts main music playback
      if (videoElementRef.current && !videoElementRef.current.paused) {
        videoElementRef.current.pause();
      }
      setIsVideoPlaying(false);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('kfx:pause-karaoke-studio-audio'));
      }

      playerDismissedRef.current = false;
      const playRequestId = ++activePlayRequestIdRef.current;
      activePlaySessionKeyRef.current = `play_${playRequestId}_${Date.now()}`;
      if (
        track.isPremium &&
        !isAdmin &&
        !(currentProfile?.uid && currentProfile.uid === track.uploaderId)
      ) {
        const paidPct = streamCharges[track.id]?.highestMilestonePaid || 0;
        setCoinStatusBanner(
          paidPct >= 100
            ? 'Premium Track Unlocked • Unlimited Replays'
            : 'Premium Track Playing'
        );
      } else {
        setCoinStatusBanner('');
      }

      const audio = audioRef.current;
      if (!audio) return;

      const normalizeMediaSrc = (src: string): string => {
        if (!src) return '';
        if (src.startsWith('blob:') || src.startsWith('data:')) return src;
        try {
          return new URL(src, window.location.origin).href;
        } catch {
          return src;
        }
      };

      const isAbortPlayErr = (err: unknown): boolean => {
        const name = String((err as { name?: string })?.name || '');
        const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
        return (
          name === 'AbortError' ||
          msg.includes('interrupted by a new load request') ||
          msg.includes('the play() request was interrupted') ||
          msg.includes('aborted by the user agent')
        );
      };

      const attemptAudioSourcePlay = async (srcToPlay: string): Promise<'ok' | 'aborted' | 'error'> => {
        if (activePlayRequestIdRef.current !== playRequestId || playerDismissedRef.current) {
          return 'aborted';
        }
        const normalizedTarget = normalizeMediaSrc(srcToPlay);
        const normalizedCurrent = normalizeMediaSrc(
          audio.currentSrc || audio.getAttribute('src') || ''
        );
        const sameTrackAndSource =
          currentTrackRef.current?.id === track.id && normalizedCurrent === normalizedTarget;

        currentTrackRef.current = track;
        setCurrentTrack(track);

        // In the native Android app, route HTTPS stream URLs (including Cloud Vault HTTP 206 streams)
        // to Media3/ExoPlayer. Ordinary browsers continue using the existing HTMLAudioElement.
        const nativeBridge = getKamweflexNativeBridge();
        const nativeStreamUrl = nativeBridge ? toAbsoluteHttpsForAndroid(srcToPlay) : '';
        if (nativeBridge && nativeStreamUrl) {
          if (!audio.paused) {
            audio.pause();
          }
          nativePlaybackActiveRef.current = true;
          nativeLastErrorRef.current = '';
          nativePlayheadRef.current = {
            positionMs: 0,
            durationMs: 0,
            isPlaying: false,
            playbackSpeed: playbackRate,
            capturedPerfMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
          };
          const nativeQueueSource =
            playQueueRef.current.length > 0
              ? playQueueRef.current
              : approvedPlayableTracksRef.current;
          const serializedMainTrack = serializeTrackForAndroidBridge(track, nativeStreamUrl);
          const queuePayload = nativeQueueSource
            .filter((item) => item.mediaType !== 'video' && item.id !== track.id)
            .slice(0, 79)
            .map((item) => serializeTrackForAndroidBridge(item))
            .filter((item) => Boolean(item.audioUrl));
          nativeBridge.postMessage(
            JSON.stringify({
              type: 'playTrack',
              track: serializedMainTrack,
              queue: queuePayload,
            })
          );
          return 'ok';
        }

        nativePlaybackActiveRef.current = false;

        if (!sameTrackAndSource) {
          if (!audio.paused) {
            audio.pause();
          }
          audio.src = srcToPlay;
          audio.currentTime = 0;
          audio.load();
        }

        if (activePlayRequestIdRef.current !== playRequestId || playerDismissedRef.current) {
          return 'aborted';
        }

        audio.volume = volume;
        audio.playbackRate = playbackRate;

        try {
          await audio.play();
          return 'ok';
        } catch (err) {
          if (
            isAbortPlayErr(err) ||
            activePlayRequestIdRef.current !== playRequestId ||
            playerDismissedRef.current
          ) {
            return 'aborted';
          }
          throw err;
        }
      };

      const startAudioPlayback = async () => {
        const hasNativeBridge = Boolean(getKamweflexNativeBridge());
        let candidateAudioUrl = track.audioUrl || track.processedAudioUrl || track.originalAudioUrl || '';
        if (candidateAudioUrl.startsWith('/uploads/')) {
          const reachable = await probeLegacyUploadUrlReachable(candidateAudioUrl);
          if (activePlayRequestIdRef.current !== playRequestId || playerDismissedRef.current) {
            return;
          }
          if (!reachable) {
            if (track.processedAudioUrl && !track.processedAudioUrl.startsWith('/uploads/')) {
              candidateAudioUrl = track.processedAudioUrl;
            } else if (track.originalAudioUrl && !track.originalAudioUrl.startsWith('/uploads/')) {
              candidateAudioUrl = track.originalAudioUrl;
            } else if (track.storagePath) {
              candidateAudioUrl = '';
            } else {
              pushToast(
                `Earlier upload "${track.title}" needs its audio file re-saved to permanent cloud storage via "Repair Media" in Dashboard. Your track & stats are safe.`,
                'warning'
              );
              return;
            }
          }
        }

        let resolvedSrc = hasNativeBridge
          ? await resolveNativeAndroidStreamUrl(candidateAudioUrl, track.storagePath)
          : await resolvePlayableMediaUrl(candidateAudioUrl, track.storagePath);
        if (activePlayRequestIdRef.current !== playRequestId || playerDismissedRef.current) {
          return;
        }

        if (!resolvedSrc && track.originalAudioUrl && !track.originalAudioUrl.startsWith('/uploads/')) {
          resolvedSrc = hasNativeBridge
            ? await resolveNativeAndroidStreamUrl(track.originalAudioUrl, track.storagePath)
            : await resolvePlayableMediaUrl(track.originalAudioUrl, track.storagePath);
        }
        if (!resolvedSrc && hasNativeBridge) {
          resolvedSrc = await resolvePlayableMediaUrl(candidateAudioUrl, track.storagePath);
        }
        if (activePlayRequestIdRef.current !== playRequestId || playerDismissedRef.current) {
          return;
        }

        if (!resolvedSrc) {
          pushToast(`Audio source unavailable for "${track.title}".`, 'error');
          return;
        }

        // For browser playback, warm the paired visual stream before starting the song.
        // The short fallback prevents a broken/slow visual file from blocking audio indefinitely.
        if (!hasNativeBridge && track.canvasVideoUrl?.trim() && typeof document !== 'undefined') {
          const visualSrc = await resolvePlayableMediaUrl(track.canvasVideoUrl).catch(() => '');
          if (activePlayRequestIdRef.current !== playRequestId || playerDismissedRef.current) return;
          if (visualSrc) {
            const visualPreloader = document.createElement('video');
            visualPreloader.muted = true;
            visualPreloader.defaultMuted = true;
            visualPreloader.playsInline = true;
            visualPreloader.preload = 'auto';
            visualPreloader.src = visualSrc;
            await new Promise<void>((resolve) => {
              let settled = false;
              const finish = () => {
                if (settled) return;
                settled = true;
                window.clearTimeout(timeoutId);
                visualPreloader.removeEventListener('canplay', finish);
                visualPreloader.removeEventListener('error', finish);
                resolve();
              };
              const timeoutId = window.setTimeout(finish, 3500);
              visualPreloader.addEventListener('canplay', finish, { once: true });
              visualPreloader.addEventListener('error', finish, { once: true });
              visualPreloader.load();
              if (visualPreloader.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) finish();
            });
            visualPreloader.pause();
            visualPreloader.removeAttribute('src');
            visualPreloader.load();
          }
        }
        if (activePlayRequestIdRef.current !== playRequestId || playerDismissedRef.current) return;

        let finalPlayableSrc = resolvedSrc;
        let lastPlayError: unknown = null;
        let playedOk = false;

        try {
          const outcome = await attemptAudioSourcePlay(finalPlayableSrc);
          if (outcome === 'aborted') return;
          playedOk = outcome === 'ok';
        } catch (firstErr) {
          lastPlayError = firstErr;
          // Retry with direct vault blob assembly & refreshed Storage download URL before surfacing an error
          const fallbackCandidates: Array<{ raw?: string; path?: string; opts: { forceDirectVault?: boolean; forceRefresh?: boolean } }> = [
            { raw: candidateAudioUrl, path: track.storagePath, opts: { forceDirectVault: true, forceRefresh: true } },
            ...(track.processedAudioUrl && !track.processedAudioUrl.startsWith('/uploads/')
              ? [{ raw: track.processedAudioUrl, path: track.storagePath, opts: { forceDirectVault: true } }]
              : []),
            ...(track.originalAudioUrl && !track.originalAudioUrl.startsWith('/uploads/')
              ? [{ raw: track.originalAudioUrl, path: track.storagePath, opts: { forceDirectVault: true } }]
              : []),
          ];

          for (const candidate of fallbackCandidates) {
            if (activePlayRequestIdRef.current !== playRequestId || playerDismissedRef.current) {
              return;
            }
            const nextSrc = await resolvePlayableMediaUrl(
              candidate.raw,
              candidate.path,
              candidate.opts
            ).catch(() => '');
            if (!nextSrc || normalizeMediaSrc(nextSrc) === normalizeMediaSrc(finalPlayableSrc)) {
              continue;
            }
            try {
              const retryOutcome = await attemptAudioSourcePlay(nextSrc);
              if (retryOutcome === 'aborted') return;
              if (retryOutcome === 'ok') {
                finalPlayableSrc = nextSrc;
                playedOk = true;
                lastPlayError = null;
                break;
              }
            } catch (retryErr) {
              lastPlayError = retryErr;
            }
          }
        }

        if (!playedOk) {
          if (activePlayRequestIdRef.current !== playRequestId || playerDismissedRef.current) {
            return;
          }
          if (lastPlayError && !isAbortPlayErr(lastPlayError)) {
            pushToast(
              `Playback error: ${
                lastPlayError instanceof Error
                  ? sanitizeKamweflexText(lastPlayError.message)
                  : 'Unable to play audio'
              }`,
              'error'
            );
          }
          return;
        }

        // Strict 2-track LRU offline audio caching:
        // Stage track metadata without eagerly downloading the full audio on browse/start.
        // Only cache into the 2-track SW LRU once genuine active playback reaches >= 3s (or promote MRU if already cached).
        try {
          const durableCoverForCache =
            track.processedCoverUrl && !track.processedCoverUrl.startsWith('/uploads/')
              ? track.processedCoverUrl
              : track.originalCoverUrl && !track.originalCoverUrl.startsWith('/uploads/')
              ? track.originalCoverUrl
              : track.coverUrl || '';
          const swAudioUrl = finalPlayableSrc.startsWith('blob:')
            ? candidateAudioUrl && !candidateAudioUrl.startsWith('firestore://') && !candidateAudioUrl.startsWith('gs://')
              ? resolveApiUrl(candidateAudioUrl)
              : ''
            : finalPlayableSrc;
          const offlineItem = {
            id: track.id,
            title: track.title,
            artistName: track.artistName,
            album: track.album || '',
            genre: track.genre || 'Afrobeats',
            audioUrl: swAudioUrl || finalPlayableSrc,
            coverUrl: durableCoverForCache,
            playedAt: Date.now(),
          };
          const pendingMeta = {
            offlineItem,
            swAudioUrl,
          };

          audioActiveWatchRef.current.trackId = track.id;
          audioActiveWatchRef.current.lastPosSec = audio.currentTime || 0;
          audioActiveWatchRef.current.lastWallMs = Date.now();
          audioActiveWatchRef.current.sessionPlayedSec = 0;
          audioActiveWatchRef.current.cachedSessionTrackId = '';
          audioActiveWatchRef.current.sessionMeta = pendingMeta;

          if (offlineTracks.some((t) => t.id === track.id)) {
            audioActiveWatchRef.current.cachedSessionTrackId = track.id;
            commitActiveOfflineTrackCache(pendingMeta, true);
          }
        } catch (offlineErr) {
          console.warn('Offline cache sync note:', offlineErr);
        }
      };

      void startAudioPlayback();

      setRecentlyPlayedIds((prev) => {
        const next = [track.id, ...prev.filter((id) => id !== track.id)].slice(0, 30);
        try {
          window.localStorage.setItem(RECENTLY_PLAYED_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
        return next;
      });
    },
    [
      currentTrack,
      volume,
      playbackRate,
      isAdmin,
      currentProfile,
      firebaseUser,
      streamCharges,
      coinEconomy.premiumStreamTotalCoins,
      coinEconomy.freeStreamArtistEarnCoins,
      coinEconomy.nairaPerCoin,
      offlineTracks,
      commitActiveOfflineTrackCache,
      pushToast,
    ]
  );

  const togglePlayPause = useCallback(() => {
    const nativeBridge = getKamweflexNativeBridge();
    if (nativeBridge && nativePlaybackActiveRef.current) {
      nativeBridge.postMessage(JSON.stringify({ type: 'togglePlayPause' }));
      return;
    }
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [currentTrack]);

  const seekTo = useCallback((seconds: number) => {
    const safeSec = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    audioActiveWatchRef.current.lastPosSec = safeSec;
    audioActiveWatchRef.current.lastWallMs = 0;
    const nativeBridge = getKamweflexNativeBridge();
    if (nativeBridge && nativePlaybackActiveRef.current) {
      nativePlayheadRef.current = {
        ...nativePlayheadRef.current,
        positionMs: Math.round(safeSec * 1000),
        capturedPerfMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
      };
      nativeBridge.postMessage(
        JSON.stringify({ type: 'seekTo', positionMs: Math.round(safeSec * 1000) })
      );
      setCurrentTime(safeSec);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(safeSec, audio.duration || safeSec));
    audioActiveWatchRef.current.lastPosSec = clamped;
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const getPreciseAudioTimeSec = useCallback((): number => {
    if (nativePlaybackActiveRef.current && getKamweflexNativeBridge()) {
      const ph = nativePlayheadRef.current;
      let posMs = ph.positionMs;
      if (ph.isPlaying && ph.capturedPerfMs > 0) {
        const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const elapsedMs = Math.max(0, Math.min(2000, nowPerf - ph.capturedPerfMs));
        posMs += elapsedMs * (ph.playbackSpeed || 1);
        if (ph.durationMs > 0) {
          posMs = Math.min(ph.durationMs, posMs);
        }
      }
      return Math.max(0, posMs / 1000);
    }
    const audio = audioRef.current;
    if (audio && Number.isFinite(audio.currentTime)) {
      return audio.currentTime;
    }
    return currentTime;
  }, [currentTime]);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    const nativeBridge = getKamweflexNativeBridge();
    if (nativeBridge) {
      nativeBridge.postMessage(JSON.stringify({ type: 'setVolume', volume: clamped }));
    }
    if (audioRef.current) audioRef.current.volume = clamped;
    if (videoElementRef.current) videoElementRef.current.volume = clamped;
  }, []);

  const setPlaybackRate = useCallback((rate: number) => {
    setPlaybackRateState(rate);
    const nativeBridge = getKamweflexNativeBridge();
    if (nativeBridge) {
      nativeBridge.postMessage(JSON.stringify({ type: 'setPlaybackSpeed', speed: rate }));
    }
    if (audioRef.current) audioRef.current.playbackRate = rate;
    if (videoElementRef.current) videoElementRef.current.playbackRate = rate;
  }, []);

  const approvedPlayableTracks = useMemo(() => {
    const allApproved = tracks.filter((t) => t.status === 'approved' && t.mediaType !== 'video');
    if (playQueue.length > 0) {
      const validQueue = playQueue.filter((q) =>
        allApproved.some((a) => a.id === q.id)
      );
      if (validQueue.length > 0) return validQueue;
    }
    if (activePlaylistId) {
      const pl = playlists.find((p) => p.id === activePlaylistId);
      if (pl && pl.trackIds.length > 0) {
        const ordered = pl.trackIds
          .map((id) => allApproved.find((t) => t.id === id))
          .filter((t): t is Track => Boolean(t));
        if (ordered.length > 0) return ordered;
      }
    }
    return allApproved;
  }, [tracks, playQueue, activePlaylistId, playlists]);

  const approvedPlayableTracksRef = useRef<Track[]>([]);
  useEffect(() => {
    approvedPlayableTracksRef.current = approvedPlayableTracks;
  }, [approvedPlayableTracks]);

  const approvedPlayableVideos = useMemo(() => {
    return tracks.filter((t) => t.status === 'approved' && t.mediaType === 'video');
  }, [tracks]);

  const toggleShuffle = useCallback(() => {
    setShuffleEnabled((prev) => {
      const next = !prev;
      shuffleEnabledRef.current = next;
      const nativeBridge = getKamweflexNativeBridge();
      if (nativeBridge) {
        nativeBridge.postMessage(JSON.stringify({ type: 'shuffle', enabled: next }));
      }
      pushToast(next ? 'Shuffle enabled for queue playback.' : 'Shuffle turned off.', 'info');
      return next;
    });
  }, [pushToast]);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => {
      const next: RepeatMode = prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off';
      repeatModeRef.current = next;
      const nativeBridge = getKamweflexNativeBridge();
      if (nativeBridge) {
        nativeBridge.postMessage(JSON.stringify({ type: 'repeat', mode: next }));
      }
      pushToast(
        next === 'one'
          ? 'Repeat One active.'
          : next === 'all'
          ? 'Repeat Queue/All active.'
          : 'Repeat turned off.',
        'info'
      );
      return next;
    });
  }, [pushToast]);

  const addToQueue = useCallback(
    (items: Track | Track[]) => {
      const incoming = (Array.isArray(items) ? items : [items]).filter(
        (t) => t && t.status === 'approved' && t.mediaType !== 'video'
      );
      if (incoming.length === 0) {
        pushToast('Only approved audio tracks can be added to the music queue.', 'warning');
        return;
      }
      setPlayQueue((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const additions = incoming.filter((t) => !seen.has(t.id));
        if (additions.length === 0) return prev;
        const nativeBridge = getKamweflexNativeBridge();
        if (nativeBridge && nativePlaybackActiveRef.current) {
          additions.forEach((item) => {
            const serialized = serializeTrackForAndroidBridge(item);
            if (serialized.audioUrl) {
              nativeBridge.postMessage(
                JSON.stringify({ type: 'addToQueue', track: serialized, playNext: false })
              );
            }
          });
        }
        return [...prev, ...additions].slice(0, 150);
      });
      pushToast(
        incoming.length === 1
          ? `Added "${incoming[0].title}" to Up Next queue.`
          : `Added ${incoming.length} songs to Up Next queue.`,
        'success'
      );
    },
    [pushToast]
  );

  const playQueueNext = useCallback(
    (track: Track) => {
      if (!track || track.status !== 'approved' || track.mediaType === 'video') {
        pushToast('Only approved audio tracks can be queued next.', 'warning');
        return;
      }
      setPlayQueue((prev) => {
        const base =
          prev.length > 0
            ? prev.filter((t) => t.id !== track.id)
            : approvedPlayableTracksRef.current.filter((t) => t.id !== track.id);
        const curIdx = currentTrackRef.current
          ? base.findIndex((t) => t.id === currentTrackRef.current?.id)
          : -1;
        const insertAt = curIdx >= 0 ? curIdx + 1 : 0;
        const next = [...base];
        next.splice(insertAt, 0, track);
        return next.slice(0, 150);
      });
      const nativeBridge = getKamweflexNativeBridge();
      if (nativeBridge && nativePlaybackActiveRef.current) {
        const serialized = serializeTrackForAndroidBridge(track);
        if (serialized.audioUrl) {
          nativeBridge.postMessage(
            JSON.stringify({ type: 'addToQueue', track: serialized, playNext: true })
          );
        }
      }
      pushToast(`"${track.title}" will play next.`, 'success');
    },
    [pushToast]
  );

  const removeFromQueue = useCallback((trackId: string) => {
    setPlayQueue((prev) => prev.filter((t) => t.id !== trackId));
    const nativeBridge = getKamweflexNativeBridge();
    if (nativeBridge && nativePlaybackActiveRef.current && trackId) {
      nativeBridge.postMessage(JSON.stringify({ type: 'removeFromQueue', trackId }));
    }
  }, []);

  const clearQueue = useCallback(() => {
    setPlayQueue([]);
    const nativeBridge = getKamweflexNativeBridge();
    if (nativeBridge && nativePlaybackActiveRef.current) {
      nativeBridge.postMessage(JSON.stringify({ type: 'clearQueue' }));
    }
    pushToast('Cleared custom Up Next queue.', 'info');
  }, [pushToast]);

  const openAlbum = useCallback((albumKey: string | null = null) => {
    setActiveAlbumKey(albumKey);
    setActivePageState(ActivePageView.ALBUMS);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  const updateAlbumMetadata = useCallback(
    async (
      trackIds: string[],
      updates: { album: string; year?: string; genre?: string; coverUrl?: string }
    ): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }
      const cleanIds = Array.from(new Set(trackIds.filter(Boolean)));
      const cleanAlbum = updates.album.trim().slice(0, 120);
      if (cleanIds.length === 0 || !cleanAlbum) {
        pushToast('Provide a valid album title and tracks to update.', 'warning');
        return false;
      }
      const editableIds = cleanIds.filter((id) => {
        const t = tracks.find((tr) => tr.id === id);
        return Boolean(t && (isAdmin || t.uploaderId === currentProfile.uid));
      });
      if (editableIds.length === 0) {
        pushToast('Only the album artist or an Administrator can update album metadata.', 'error');
        return false;
      }

      const patchPayload: Partial<Track> = {
        album: cleanAlbum,
        ...(updates.year?.trim() ? { year: updates.year.trim().slice(0, 10) } : {}),
        ...(updates.genre?.trim() ? { genre: updates.genre.trim().slice(0, 60) } : {}),
        ...(updates.coverUrl?.trim() ? { coverUrl: updates.coverUrl.trim().slice(0, 4800) } : {}),
      };

      const editableSet = new Set(editableIds);
      setCloudTracks((prev) =>
        prev.map((t) => (editableSet.has(t.id) ? { ...t, ...patchPayload } : t))
      );

      if (canWriteUserCloudData(firebaseUser)) {
        await Promise.allSettled(
          editableIds.map((id) =>
            updateDoc(doc(db, 'tracks', id), {
              ...patchPayload,
              updatedAt: serverTimestamp(),
            })
          )
        );
      }

      pushToast(`Updated album "${cleanAlbum}" across ${editableIds.length} track(s)!`, 'success');
      return true;
    },
    [firebaseUser, currentProfile, isAdmin, tracks, pushToast]
  );

  const playNextTrack = useCallback(() => {
    const pool = approvedPlayableTracks;
    if (!pool.length) return;
    if (!currentTrack) {
      playTrack(pool[0]);
      return;
    }
    if (shuffleEnabled && pool.length > 1) {
      const candidates = pool.filter((t) => t.id !== currentTrack.id);
      const picked = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
      playTrack(picked);
      return;
    }
    const idx = pool.findIndex((t) => t.id === currentTrack.id);
    const next = pool[(idx + 1) % pool.length];
    playTrack(next);
  }, [approvedPlayableTracks, currentTrack, shuffleEnabled, playTrack]);

  const playPrevTrack = useCallback(() => {
    const pool = approvedPlayableTracks;
    if (!pool.length) return;
    if (!currentTrack) {
      playTrack(pool[0]);
      return;
    }
    const idx = pool.findIndex((t) => t.id === currentTrack.id);
    const prev = pool[(idx - 1 + pool.length) % pool.length];
    playTrack(prev);
  }, [approvedPlayableTracks, currentTrack, playTrack]);

  useEffect(() => {
    onAudioEndedAdvanceRef.current = () => {
      const audio = audioRef.current;
      const finished = currentTrackRef.current;
      if (repeatModeRef.current === 'one' && audio && finished) {
        audio.currentTime = 0;
        audio.play().catch(() => {});
        return;
      }
      const list =
        playQueueRef.current.length > 0
          ? playQueueRef.current
          : approvedPlayableTracksRef.current;
      if (!list.length || !finished) {
        setIsPlaying(false);
        if ('mediaSession' in navigator) {
          navigator.mediaSession.playbackState = 'none';
        }
        return;
      }
      if (shuffleEnabledRef.current && list.length > 1) {
        const candidates = list.filter((t) => t.id !== finished.id);
        const picked = candidates[Math.floor(Math.random() * candidates.length)] || list[0];
        playTrack(picked);
        return;
      }
      const idx = list.findIndex((t) => t.id === finished.id);
      if (idx >= 0 && idx + 1 < list.length) {
        playTrack(list[idx + 1]);
      } else if (repeatModeRef.current === 'all') {
        playTrack(list[0]);
      } else {
        setIsPlaying(false);
        if ('mediaSession' in navigator) {
          navigator.mediaSession.playbackState = 'none';
        }
      }
    };
  }, [playTrack]);

  const exitPlayer = useCallback(() => {
    playerDismissedRef.current = true;
    nativePlaybackActiveRef.current = false;
    const nativeBridge = getKamweflexNativeBridge();
    if (nativeBridge) {
      nativeBridge.postMessage(JSON.stringify({ type: 'stop' }));
    }
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    currentTrackRef.current = null;
    isPlayingRef.current = false;
    setIsPlaying(false);
    setCurrentTime(0);
    setPlayerExpanded(false);
    setCurrentTrack(null);
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'none';
      navigator.mediaSession.metadata = null;
    }
  }, []);

  // Dedicated Music Video Player Controls
  const playVideo = useCallback(
    (videoTrack: Track) => {
      if (videoTrack.status === 'suspended' && !isAdmin) {
        pushToast(
          'Auditor/CEO Notice: This music video is currently on official moderation suspension.',
          'error'
        );
        return;
      }

      const premVideoTotal = Number(coinEconomy.premiumVideoStreamTotalCoins || 60);
      const premVideoNaira = formatNairaFromCoins(premVideoTotal, coinEconomy.nairaPerCoin);

      if (videoTrack.isPremium && !isAdmin && currentProfile?.uid !== videoTrack.uploaderId) {
        if (!firebaseUser || !currentProfile) {
          setShowAuthModal(true);
          pushToast(
            `Sign in to watch Premium video "${videoTrack.title}".`,
            'warning'
          );
          return;
        }
        const paidSoFar = streamCharges[videoTrack.id]?.highestMilestonePaid || 0;
        const quarterNeeded = Number((premVideoTotal / 4).toFixed(2));
        if (paidSoFar < 100 && (currentProfile.kmCoins || 0) < quarterNeeded && paidSoFar === 0) {
          setShowWalletModal(true);
          pushToast(
            `Your wallet balance is too low to watch Premium video "${videoTrack.title}". Deposit KM Coins to continue.`,
            'warning'
          );
          return;
        }
      }

      // Pause MP3 audio player (WebView or native Media3) so audio & video never clash
      const nativeBridge = getKamweflexNativeBridge();
      if (nativeBridge && nativePlaybackActiveRef.current) {
        nativeBridge.postMessage(JSON.stringify({ type: 'pause' }));
      }
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      setIsPlaying(false);

      const videoReqId = ++activeVideoRequestIdRef.current;
      activeVideoSessionKeyRef.current = `vplay_${videoReqId}_${Date.now()}`;
      if (
        videoTrack.isPremium &&
        !isAdmin &&
        !(currentProfile?.uid && currentProfile.uid === videoTrack.uploaderId)
      ) {
        const paidPct = streamCharges[videoTrack.id]?.highestMilestonePaid || 0;
        setCoinStatusBanner(
          paidPct >= 100
            ? 'Premium Video Unlocked • Unlimited Replays'
            : 'Premium Video Playing'
        );
      } else {
        setCoinStatusBanner('');
      }

      const startVideoPlayback = async () => {
        const rawVidUrl = videoTrack.videoUrl || videoTrack.audioUrl || '';
        let resolvedVideoTrack = videoTrack;
        if (rawVidUrl.startsWith('/uploads/')) {
          const reachable = await probeLegacyUploadUrlReachable(rawVidUrl);
          if (activeVideoRequestIdRef.current !== videoReqId) return;
          if (!reachable) {
            if (videoTrack.processedAudioUrl && !videoTrack.processedAudioUrl.startsWith('/uploads/')) {
              resolvedVideoTrack = {
                ...videoTrack,
                videoUrl: videoTrack.processedAudioUrl,
                audioUrl: videoTrack.processedAudioUrl,
              };
            } else if (videoTrack.originalAudioUrl && !videoTrack.originalAudioUrl.startsWith('/uploads/')) {
              resolvedVideoTrack = {
                ...videoTrack,
                videoUrl: videoTrack.originalAudioUrl,
                audioUrl: videoTrack.originalAudioUrl,
              };
            } else if (videoTrack.storagePath) {
              resolvedVideoTrack = {
                ...videoTrack,
                videoUrl: '',
                audioUrl: '',
              };
            } else {
              pushToast(
                `Earlier video "${videoTrack.title}" needs its MP4 file re-saved to permanent cloud storage via "Repair Media" in Dashboard. Your video record & stats are safe.`,
                'warning'
              );
              return;
            }
          }
        }

        if (activeVideoRequestIdRef.current !== videoReqId) return;
        currentVideoRef.current = resolvedVideoTrack;
        setCurrentVideo(resolvedVideoTrack);
        setVideoCurrentTime(0);
        setVideoExpanded(true);
        setIsVideoPlaying(true);
        setRecentlyPlayedIds((prev) => {
          const next = [resolvedVideoTrack.id, ...prev.filter((id) => id !== resolvedVideoTrack.id)].slice(0, 30);
          try {
            window.localStorage.setItem(RECENTLY_PLAYED_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore storage quota
          }
          return next;
        });
      };

      void startVideoPlayback();
    },
    [
      isAdmin,
      currentProfile,
      firebaseUser,
      streamCharges,
      coinEconomy.premiumVideoStreamTotalCoins,
      coinEconomy.freeVideoStreamArtistEarnCoins,
      coinEconomy.nairaPerCoin,
      volume,
      playbackRate,
      pushToast,
    ]
  );

  useEffect(() => {
    playVideoRef.current = playVideo;
  }, [playVideo]);

  const toggleVideoPlayPause = useCallback(() => {
    const vid = videoElementRef.current;
    if (!vid || !currentVideo) return;
    if (vid.paused) {
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      vid.play().catch(() => {});
      setIsVideoPlaying(true);
    } else {
      vid.pause();
      setIsVideoPlaying(false);
    }
  }, [currentVideo]);

  const seekVideoTo = useCallback((seconds: number) => {
    const vid = videoElementRef.current;
    if (!vid) return;
    const clamped = Math.max(0, Math.min(seconds, vid.duration || seconds));
    videoActiveWatchRef.current.lastPosSec = clamped;
    videoActiveWatchRef.current.lastWallMs = 0;
    vid.currentTime = clamped;
    setVideoCurrentTime(clamped);
  }, []);

  const playNextVideo = useCallback(() => {
    if (!approvedPlayableVideos.length) return;
    if (!currentVideo) {
      playVideo(approvedPlayableVideos[0]);
      return;
    }
    const idx = approvedPlayableVideos.findIndex((v) => v.id === currentVideo.id);
    const next = approvedPlayableVideos[(idx + 1) % approvedPlayableVideos.length];
    playVideo(next);
  }, [approvedPlayableVideos, currentVideo, playVideo]);

  const playPrevVideo = useCallback(() => {
    if (!approvedPlayableVideos.length) return;
    if (!currentVideo) {
      playVideo(approvedPlayableVideos[0]);
      return;
    }
    const idx = approvedPlayableVideos.findIndex((v) => v.id === currentVideo.id);
    const prev =
      approvedPlayableVideos[(idx - 1 + approvedPlayableVideos.length) % approvedPlayableVideos.length];
    playVideo(prev);
  }, [approvedPlayableVideos, currentVideo, playVideo]);

  const exitVideoPlayer = useCallback(() => {
    const vid = videoElementRef.current;
    if (vid) {
      vid.pause();
      vid.currentTime = 0;
    }
    setIsVideoPlaying(false);
    setVideoCurrentTime(0);
    setVideoDuration(0);
    setVideoExpanded(false);
    setCurrentVideo(null);
  }, []);

  const onVideoTimeUpdate = useCallback(
    (cur: number, dur: number) => {
      setVideoCurrentTime(cur);
      if (Number.isFinite(dur) && dur > 0) {
        setVideoDuration(dur);
      }
      const vid = videoElementRef.current;
      const activelyPlaying = vid
        ? !vid.paused && !vid.ended && !vid.seeking && vid.readyState >= 2
        : isVideoPlayingRef.current;
      recordGenuinePlaybackSampleRef.current(
        'video',
        currentVideoRef.current,
        cur,
        dur,
        vid?.playbackRate || playbackRate || 1,
        activelyPlaying
      );
    },
    [playbackRate]
  );

  const onVideoEnded = useCallback(() => {
    videoActiveWatchRef.current.lastWallMs = 0;
    if (currentVideo) {
      const rec = verifiedPlaybackMapRef.current[currentVideo.id];
      const effDur =
        videoDuration > 0
          ? videoDuration
          : rec?.durationSec || parseTrackDurationSeconds(currentVideo.duration);
      const verifiedPlayed = rec?.verifiedPlayedSec || 0;
      if (currentVideo.isPremium) {
        if (effDur >= 3 && verifiedPlayed >= effDur * 0.85) {
          void processPremiumStreamMilestone(currentVideo, 100);
        }
      } else if (verifiedPlayed >= 8) {
        void verifyAndCreditStream(currentVideo, verifiedPlayed);
      }
    }
    setIsVideoPlaying(false);
  }, [
    currentVideo,
    videoDuration,
    processPremiumStreamMilestone,
    verifyAndCreditStream,
  ]);

  const onVideoPlayStateChange = useCallback((playing: boolean) => {
    if (playing) {
      videoActiveWatchRef.current.lastPosSec = videoElementRef.current?.currentTime || 0;
      videoActiveWatchRef.current.lastWallMs = Date.now();
    } else {
      videoActiveWatchRef.current.lastWallMs = 0;
    }
    if (playing && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    if (playing && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kfx:pause-karaoke-studio-audio'));
    }
    setIsVideoPlaying(playing);
  }, []);

  const pauseMainPlayersForStudio = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    if (videoElementRef.current && !videoElementRef.current.paused) {
      videoElementRef.current.pause();
    }
    setIsVideoPlaying(false);
  }, []);

  const openKaraokeStudio = useCallback(
    (songId: string, artistUid?: string) => {
      const cleanSongId = String(songId || '').trim();
      if (!cleanSongId) return;
      karaokeStudioReturnPageRef.current = activePageRef.current || ActivePageView.ARTIST_DASHBOARD;
      setKaraokeStudioSongId(cleanSongId);
      setKaraokeStudioArtistUid(artistUid || currentProfile?.uid || null);
      setKaraokeStudioMinimized(false);
    },
    [currentProfile?.uid]
  );

  const minimizeKaraokeStudio = useCallback(() => {
    setKaraokeStudioMinimized(true);
  }, []);

  const restoreKaraokeStudio = useCallback(() => {
    setKaraokeStudioMinimized(false);
  }, []);

  const closeKaraokeStudio = useCallback(() => {
    setKaraokeStudioMinimized(false);
    setKaraokeStudioSongId(null);
    setKaraokeStudioArtistUid(null);
  }, []);

  // Personal Playlists Actions
  const createPlaylist = useCallback(
    async (
      name: string,
      description = '',
      opts?: { coverUrl?: string; isPublic?: boolean; seedTrackIds?: string[] }
    ): Promise<string | null> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        pushToast('Sign in to create personal playlists.', 'warning');
        return null;
      }
      const cleanName = name.trim().slice(0, 110);
      if (!cleanName) {
        pushToast('Enter a playlist name.', 'warning');
        return null;
      }
      const id = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const uid = currentProfile.uid;
      const seedIds = Array.isArray(opts?.seedTrackIds)
        ? Array.from(new Set(opts.seedTrackIds.filter(Boolean))).slice(0, 100)
        : currentTrack
        ? [currentTrack.id]
        : [];
      const cleanCover = (opts?.coverUrl || '').trim().slice(0, 4800);
      const newPl: UserPlaylist = {
        id,
        uid,
        name: cleanName,
        description: description.trim().slice(0, 380),
        trackIds: seedIds,
        ...(cleanCover ? { coverUrl: cleanCover } : {}),
        ...(typeof opts?.isPublic === 'boolean' ? { isPublic: opts.isPublic } : {}),
      };
      setPlaylists((prev) => [newPl, ...prev]);

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          await setDoc(doc(db, 'users', uid, 'playlists', id), {
            ...newPl,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Playlist create warning:', err);
        }
      }
      pushToast(`Playlist "${cleanName}" created!`, 'success');
      return id;
    },
    [firebaseUser, currentProfile, currentTrack, pushToast]
  );

  const updatePlaylist = useCallback(
    async (
      playlistId: string,
      updates: { name?: string; description?: string; coverUrl?: string; isPublic?: boolean }
    ): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return false;

      const patch: Partial<UserPlaylist> = {};
      if (typeof updates.name === 'string') {
        const cleanName = updates.name.trim().slice(0, 110);
        if (!cleanName) {
          pushToast('Playlist name cannot be empty.', 'warning');
          return false;
        }
        patch.name = cleanName;
      }
      if (typeof updates.description === 'string') {
        patch.description = updates.description.trim().slice(0, 380);
      }
      if (typeof updates.coverUrl === 'string') {
        patch.coverUrl = updates.coverUrl.trim().slice(0, 4800);
      }
      if (typeof updates.isPublic === 'boolean') {
        patch.isPublic = updates.isPublic;
      }

      setPlaylists((prev) =>
        prev.map((p) => (p.id === playlistId ? { ...p, ...patch } : p))
      );

      if (canWriteUserCloudData(firebaseUser)) {
        await updateDoc(doc(db, 'users', currentProfile.uid, 'playlists', playlistId), {
          ...patch,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      pushToast(`Updated playlist "${patch.name || target.name}".`, 'success');
      return true;
    },
    [firebaseUser, currentProfile, playlists, pushToast]
  );

  const reorderPlaylistTracks = useCallback(
    async (playlistId: string, fromIndex: number, toIndex: number) => {
      if (!firebaseUser || !currentProfile) return;
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= target.trackIds.length ||
        toIndex >= target.trackIds.length ||
        fromIndex === toIndex
      ) {
        return;
      }
      const nextIds = [...target.trackIds];
      const [moved] = nextIds.splice(fromIndex, 1);
      nextIds.splice(toIndex, 0, moved);

      setPlaylists((prev) =>
        prev.map((p) => (p.id === playlistId ? { ...p, trackIds: nextIds } : p))
      );

      if (canWriteUserCloudData(firebaseUser)) {
        await updateDoc(doc(db, 'users', currentProfile.uid, 'playlists', playlistId), {
          trackIds: nextIds,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [firebaseUser, currentProfile, playlists]
  );

  const toggleTrackInPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return;
      }
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      const existsInList = target.trackIds.includes(trackId);
      const nextIds = existsInList
        ? target.trackIds.filter((x) => x !== trackId)
        : [...target.trackIds, trackId].slice(0, 100);

      setPlaylists((prev) =>
        prev.map((p) => (p.id === playlistId ? { ...p, trackIds: nextIds } : p))
      );

      if (canWriteUserCloudData(firebaseUser)) {
        await updateDoc(doc(db, 'users', currentProfile.uid, 'playlists', playlistId), {
          trackIds: nextIds,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      pushToast(
        existsInList ? `Removed track from "${target.name}".` : `Added track to "${target.name}"!`,
        'success'
      );
    },
    [firebaseUser, currentProfile, playlists, pushToast]
  );

  const deletePlaylist = useCallback(
    async (playlistId: string) => {
      if (!firebaseUser || !currentProfile) return;
      const targetPl = playlists.find((p) => p.id === playlistId);
      const confirmed = await requestConfirmation({
        title: 'Delete Playlist?',
        message: `Are you sure you want to delete your playlist "${targetPl?.name || 'Playlist'}"? This action cannot be undone.`,
        confirmLabel: 'Delete Playlist',
        cancelLabel: 'Keep Playlist',
        tone: 'danger',
      });
      if (!confirmed) return;

      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      if (activePlaylistId === playlistId) setActivePlaylistId(null);
      if (canWriteUserCloudData(firebaseUser)) {
        await deleteDoc(doc(db, 'users', currentProfile.uid, 'playlists', playlistId)).catch(() => {});
      }
      pushToast('Playlist deleted.', 'info');
    },
    [firebaseUser, currentProfile, playlists, activePlaylistId, requestConfirmation, pushToast]
  );

  const playPlaylist = useCallback(
    (playlist: UserPlaylist, opts?: { shuffle?: boolean }) => {
      const validTracks = playlist.trackIds
        .map((id) => tracks.find((t) => t.id === id && t.status === 'approved' && t.mediaType !== 'video'))
        .filter((t): t is Track => Boolean(t));
      if (validTracks.length === 0) {
        pushToast(`Playlist "${playlist.name}" has no approved audio tracks yet. Add songs first!`, 'warning');
        return;
      }
      setActivePlaylistId(playlist.id);
      if (opts?.shuffle) {
        const shuffled = [...validTracks].sort(() => Math.random() - 0.5);
        shuffleEnabledRef.current = true;
        setShuffleEnabled(true);
        setPlayQueue(shuffled);
        playTrack(shuffled[0]);
      } else {
        setPlayQueue(validTracks);
        playTrack(validTracks[0]);
      }
      pushToast(`Playing playlist "${playlist.name}" (${validTracks.length} tracks)`, 'success');
    },
    [tracks, playTrack, pushToast]
  );

  const clearActivePlaylist = useCallback(() => {
    setActivePlaylistId(null);
  }, []);

  // Wire Phone Notification Bar / Lockscreen MediaSession Metadata & Controls (Main Player + Video Player)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    const activeMedia = currentVideo || currentTrack;

    if (!activeMedia) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
      return;
    }

    const isMainVideoMode = Boolean(currentVideo && activeMedia.id === currentVideo.id);
    if (!isMainVideoMode && nativePlaybackActiveRef.current && getKamweflexNativeBridge()) {
      // Android Media3 MediaSessionService owns the native notification & lockscreen transport controls.
      return;
    }
    const activePlaying = isMainVideoMode ? isVideoPlaying : isPlaying;

    const toAbsoluteArtworkUrl = (rawUrl?: string): string | null => {
      if (!rawUrl || rawUrl.startsWith('data:') || rawUrl.startsWith('blob:')) return null;
      try {
        return new URL(rawUrl, window.location.origin).href;
      } catch {
        return null;
      }
    };

    const brandArt = toAbsoluteArtworkUrl(BRAND_LOGO_URL);
    const coverArt = toAbsoluteArtworkUrl(activeMedia.coverUrl);
    const artworkList: MediaImage[] = [];
    if (coverArt) {
      artworkList.push(
        { src: coverArt, sizes: '96x96', type: 'image/jpeg' },
        { src: coverArt, sizes: '192x192', type: 'image/jpeg' },
        { src: coverArt, sizes: '512x512', type: 'image/jpeg' }
      );
    }
    if (brandArt) {
      artworkList.push(
        { src: brandArt, sizes: '192x192', type: 'image/png' },
        { src: brandArt, sizes: '512x512', type: 'image/png' }
      );
    }

    navigator.mediaSession.metadata = new MediaMetadata({
      title: activeMedia.title,
      artist: activeMedia.featuring
        ? `${activeMedia.artistName} ft. ${activeMedia.featuring}`
        : activeMedia.artistName,
      album: isMainVideoMode
        ? `${themeSettings.brandTitle}.com • HD Video`
        : `${themeSettings.brandTitle}.com • 320kbps`,
      artwork: artworkList,
    });

    navigator.mediaSession.playbackState = activePlaying ? 'playing' : 'paused';

    const safeSetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Ignore unsupported action on older mobile browsers
      }
    };

    safeSetHandler('play', () => {
      if (isMainVideoMode) {
        if (!isVideoPlayingRef.current) toggleVideoPlayPause();
      } else if (!isPlayingRef.current) {
        togglePlayPause();
      }
    });

    safeSetHandler('pause', () => {
      if (isMainVideoMode) {
        if (isVideoPlayingRef.current) toggleVideoPlayPause();
      } else if (isPlayingRef.current) {
        togglePlayPause();
      }
    });

    safeSetHandler('previoustrack', () => {
      if (isMainVideoMode) {
        playPrevVideo();
      } else {
        playPrevTrack();
      }
    });

    safeSetHandler('nexttrack', () => {
      if (isMainVideoMode) {
        playNextVideo();
      } else {
        playNextTrack();
      }
    });

    safeSetHandler('seekbackward', (details) => {
      const offset = details.seekOffset || 10;
      if (isMainVideoMode) {
        seekVideoTo(Math.max(0, (videoElementRef.current?.currentTime || 0) - offset));
      } else {
        seekTo(Math.max(0, getPreciseAudioTimeSec() - offset));
      }
    });

    safeSetHandler('seekforward', (details) => {
      const offset = details.seekOffset || 10;
      if (isMainVideoMode) {
        seekVideoTo((videoElementRef.current?.currentTime || 0) + offset);
      } else {
        seekTo(getPreciseAudioTimeSec() + offset);
      }
    });

    safeSetHandler('seekto', (details) => {
      if (typeof details.seekTime !== 'number') return;
      if (isMainVideoMode) {
        seekVideoTo(details.seekTime);
      } else {
        seekTo(details.seekTime);
      }
    });

    safeSetHandler('stop', () => {
      if (isMainVideoMode) {
        exitVideoPlayer();
      } else {
        exitPlayer();
      }
    });
  }, [
    tracks,
    currentTrack,
    currentVideo,
    isPlaying,
    isVideoPlaying,
    themeSettings.brandTitle,
    toggleVideoPlayPause,
    playPrevVideo,
    playNextVideo,
    seekVideoTo,
    exitVideoPlayer,
    togglePlayPause,
    playPrevTrack,
    playNextTrack,
    getPreciseAudioTimeSec,
    seekTo,
    exitPlayer,
  ]);

  // Keep Phone Notification Bar progress bar synchronized while playing in background
  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function'
    ) {
      return;
    }
    const isMainVideo = Boolean(currentVideo);
    const dur = isMainVideo ? videoDuration : duration;
    const pos = isMainVideo ? videoCurrentTime : currentTime;
    if (Number.isFinite(dur) && dur > 0 && Number.isFinite(pos) && pos >= 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: dur,
          playbackRate: Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1,
          position: Math.min(dur, Math.max(0, pos)),
        });
      } catch {
        // Ignore transient position range errors
      }
    }
  }, [currentVideo, currentTrack, duration, currentTime, videoDuration, videoCurrentTime, playbackRate]);

  // Persist local player resume state & handle online audio auto-resume
  const lastSavedPlayerAtRef = useRef<number>(0);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (currentTrack && Date.now() - lastSavedPlayerAtRef.current >= 2500) {
      lastSavedPlayerAtRef.current = Date.now();
      try {
        window.localStorage.setItem(
          PLAYER_STATE_STORAGE_KEY,
          JSON.stringify({
            trackId: currentTrack.id,
            positionSec: Math.floor(currentTime || 0),
            volume,
            savedAt: Date.now(),
          })
        );
      } catch {
        // ignore
      }
    }
  }, [currentTrack, currentTime, volume]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnlineResume = () => {
      if (
        isPlayingRef.current &&
        audioRef.current &&
        audioRef.current.paused &&
        currentTrackRef.current
      ) {
        audioRef.current.play().catch(() => {});
      }
    };
    window.addEventListener('online', handleOnlineResume);
    return () => {
      window.removeEventListener('online', handleOnlineResume);
    };
  }, []);

  // Private 1-on-1 Chat Page, Voice Notes, Video Call & Voice Call
  const openPrivateChatPage = useCallback(
    (peer: PrivateChatPeerTarget) => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return;
      }
      const matchedUser = users.find((u) => u.uid === peer.userId);
      const matchedOnline = onlineUsers.find((p) => p.userId === peer.userId);
      const resolvedAvatar =
        peer.avatarUrl ||
        matchedUser?.avatarUrl ||
        matchedOnline?.avatarUrl ||
        '';
      setPrivateChatPeer({
        ...peer,
        avatarUrl: resolvedAvatar || undefined,
        roomId: peer.roomId || 'global',
      });
      setActivePageState(ActivePageView.PRIVATE_CHAT);
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    },
    [firebaseUser, currentProfile, users, onlineUsers]
  );

  const sendPrivateSyncChat = useCallback(
    (toUserId: string, toUserName: string, body: string, toClientId?: string) => {
      if (!firebaseUser || !currentProfile) return;
      const cleanBody = body.trim().slice(0, 900);
      if (!cleanBody || !toUserId) return;

      emitWs('sync:private-chat', {
        roomId: 'global',
        fromUserId: currentProfile.uid,
        fromUserName: (currentProfile.stageName || currentProfile.displayName).slice(0, 90),
        toClientId: toClientId || undefined,
        toUserId,
        toUserName: toUserName.slice(0, 90),
        body: cleanBody,
      });
    },
    [firebaseUser, currentProfile, emitWs]
  );

  const sendPrivateSyncVoiceNote = useCallback(
    async (
      peer: PrivateChatPeerTarget,
      audioBlob: Blob,
      durationSec: number
    ): Promise<boolean> => {
      if (!firebaseUser || !currentProfile || !peer.userId) return false;
      try {
        const ext = audioBlob.type.includes('mp4')
          ? 'm4a'
          : audioBlob.type.includes('ogg')
          ? 'ogg'
          : 'webm';
        const voiceFile = new File([audioBlob], `voice_note_${Date.now()}.${ext}`, {
          type: audioBlob.type || 'audio/webm',
        });

        let voiceNoteUrl = '';
        try {
          const uploaded = await uploadFileToStorageBucket(voiceFile, 'tracks');
          voiceNoteUrl = uploaded.url;
        } catch {
          if (audioBlob.size <= 450 * 1024) {
            voiceNoteUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () =>
                typeof reader.result === 'string'
                  ? resolve(reader.result)
                  : reject(new Error('READ_FAIL'));
              reader.onerror = () => reject(new Error('READ_FAIL'));
              reader.readAsDataURL(audioBlob);
            });
          } else {
            throw new Error('Voice note upload failed — check connection and try a shorter clip.');
          }
        }

        const cleanDur = Math.max(1, Math.round(durationSec || 1));
        emitWs('sync:private-chat', {
          roomId: peer.roomId || 'global',
          fromUserId: currentProfile.uid,
          fromUserName: (currentProfile.stageName || currentProfile.displayName).slice(0, 90),
          toClientId: peer.clientId || undefined,
          toUserId: peer.userId,
          toUserName: peer.userName.slice(0, 90),
          body: `🎤 Voice note (${cleanDur}s)`,
          voiceNoteUrl,
          voiceNoteDurationSec: cleanDur,
        });
        return true;
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Unable to send voice note right now.',
          'error'
        );
        return false;
      }
    },
    [firebaseUser, currentProfile, emitWs, pushToast]
  );

  const startPrivateSyncCall = useCallback(
    async (
      targetUserId: string,
      targetName: string,
      requestedMode: 'video' | 'voice',
      targetClientId?: string
    ) => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return;
      }
      if (targetUserId === currentProfile.uid) {
        pushToast('Select another user for a private call.', 'info');
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        pushToast('Camera and microphone are not supported in this browser.', 'error');
        return;
      }

      cleanupPrivateSyncCall();

      let stream: MediaStream | null = null;
      let actualMode: 'video' | 'voice' = requestedMode;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video:
            requestedMode === 'video'
              ? { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
              : false,
        });
      } catch {
        if (requestedMode === 'video') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            actualMode = 'voice';
            pushToast('Camera unavailable — starting Private Voice Call instead.', 'info');
          } catch {
            pushToast('Please allow microphone/camera permission to place a private call.', 'error');
            return;
          }
        } else {
          pushToast('Please allow microphone permission to place a private voice call.', 'error');
          return;
        }
      }

      if (!stream) return;
      localPrivateStreamRef.current = stream;
      setLocalPrivateStream(stream);
      setPrivateMicMuted(false);
      setPrivateCameraOff(actualMode === 'voice' || stream.getVideoTracks().length === 0);

      const resolvedPeer = onlineUsers.find(
        (p) => (targetClientId && p.clientId === targetClientId) || p.userId === targetUserId
      );
      const callId = `pcall_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const roomId = 'global';

      setPrivateCallSession({
        status: 'outgoing',
        roomId,
        callId,
        peerClientId: targetClientId || resolvedPeer?.clientId || '',
        peerUserId: targetUserId,
        peerName: targetName,
        mode: actualMode,
      });

      emitWs('sync:private-call-invite', {
        roomId,
        callId,
        mode: actualMode,
        targetClientId: targetClientId || resolvedPeer?.clientId || undefined,
        targetUserId,
        fromUserId: currentProfile.uid,
        fromUserName: (currentProfile.stageName || currentProfile.displayName).slice(0, 90),
      });

      pushToast(
        `Ringing ${targetName} for a Private 1-on-1 ${actualMode === 'video' ? 'Video' : 'Voice'} Call...`,
        'info'
      );
    },
    [
      firebaseUser,
      currentProfile,
      cleanupPrivateSyncCall,
      onlineUsers,
      emitWs,
      pushToast,
    ]
  );

  const acceptPrivateSyncCall = useCallback(async () => {
    const incoming = privateCallSessionRef.current;
    if (incoming.status !== 'incoming') return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      pushToast('Camera and microphone are not supported in this browser.', 'error');
      return;
    }

    let stream: MediaStream | null = null;
    let actualMode: 'video' | 'voice' = incoming.mode;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video:
          incoming.mode === 'video'
            ? { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
            : false,
      });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        actualMode = 'voice';
      } catch {
        pushToast('Please allow microphone permission to answer the private call.', 'error');
        return;
      }
    }

    if (!stream) return;
    localPrivateStreamRef.current = stream;
    setLocalPrivateStream(stream);
    setPrivateMicMuted(false);
    setPrivateCameraOff(actualMode === 'voice' || stream.getVideoTracks().length === 0);

    setPrivateCallSession((prev) => ({
      ...prev,
      status: 'active',
      mode: actualMode,
    }));

    emitWs('sync:private-call-accept', {
      roomId: incoming.roomId || 'global',
      callId: incoming.callId,
      targetClientId: incoming.peerClientId || undefined,
      targetUserId: incoming.peerUserId || undefined,
      fromUserId: currentProfile?.uid || '',
      fromUserName: (currentProfile?.stageName || currentProfile?.displayName || 'Listener').slice(
        0,
        90
      ),
    });

    pushToast(`Joined Private 1-on-1 Call with ${incoming.peerName}!`, 'success');
  }, [currentProfile, emitWs, pushToast]);

  const declinePrivateSyncCall = useCallback(() => {
    const incoming = privateCallSessionRef.current;
    if (incoming.status === 'idle') return;
    emitWs('sync:private-call-decline', {
      roomId: incoming.roomId || 'global',
      callId: incoming.callId,
      targetClientId: incoming.peerClientId || undefined,
      targetUserId: incoming.peerUserId || undefined,
      reason: 'declined',
    });
    cleanupPrivateSyncCall();
  }, [cleanupPrivateSyncCall, emitWs]);

  const endPrivateSyncCall = useCallback(() => {
    const cur = privateCallSessionRef.current;
    if (cur.status === 'idle') return;
    emitWs('sync:private-call-end', {
      roomId: cur.roomId || 'global',
      callId: cur.callId,
      targetClientId: cur.peerClientId || undefined,
      targetUserId: cur.peerUserId || undefined,
    });
    cleanupPrivateSyncCall();
    pushToast('Ended private call.', 'info');
  }, [cleanupPrivateSyncCall, emitWs, pushToast]);

  const togglePrivateCallMic = useCallback(() => {
    const stream = localPrivateStreamRef.current;
    const nextMuted = !privateMicMuted;
    if (stream) {
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    setPrivateMicMuted(nextMuted);
  }, [privateMicMuted]);

  const togglePrivateCallCamera = useCallback(async () => {
    const stream = localPrivateStreamRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    if (videoTracks.length > 0) {
      const nextOff = !privateCameraOff;
      videoTracks.forEach((t) => {
        t.enabled = !nextOff;
      });
      setPrivateCameraOff(nextOff);
      return;
    }

    try {
      const cam = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      });
      const vTrack = cam.getVideoTracks()[0];
      if (!vTrack) return;
      stream.addTrack(vTrack);
      setLocalPrivateStream(new MediaStream(stream.getTracks()));
      setPrivateCameraOff(false);
      setPrivateCallSession((prev) =>
        prev.status === 'idle' ? prev : { ...prev, mode: 'video' }
      );
      if (privatePeerConnRef.current) {
        const pc = privatePeerConnRef.current;
        const vTransceiver = pc
          .getTransceivers()
          .find((t) => t.direction !== 'stopped' && t.currentDirection !== 'stopped' && t.receiver?.track?.kind === 'video');
        if (vTransceiver) {
          await vTransceiver.sender.replaceTrack(vTrack);
          vTransceiver.direction = 'sendrecv';
        } else {
          pc.addTrack(vTrack, stream);
        }
        const cur = privateCallSessionRef.current;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        emitWs('sync:private-webrtc-signal', {
          roomId: cur.roomId || 'global',
          targetClientId: cur.peerClientId || undefined,
          targetUserId: cur.peerUserId || undefined,
          signal: { type: 'offer', sdp: pc.localDescription },
        });
      }
    } catch {
      pushToast('Unable to enable camera — check browser permission.', 'warning');
    }
  }, [privateCameraOff, emitWs, pushToast]);

  const giftSyncRoomCoins = useCallback(
    async (
      recipientUid: string,
      recipientName: string,
      coins: number,
      giftItem?: GiftCatalogItem,
      broadcastId?: string
    ): Promise<boolean> => {
      const targetBroadcastId = broadcastId || activeLiveBroadcastRef.current?.id || '';
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }
      if (sendingGiftInFlightRef.current) {
        pushToast('Gift transaction is already processing...', 'info');
        return false;
      }

      const minGift = Math.max(1, Math.floor(Number(coinEconomy.minSyncGiftCoins || 1)));
      const cleanCoins = giftItem
        ? Math.max(1, Math.floor(Number(giftItem.priceCoins)))
        : Math.floor(Number(coins));
      if (!Number.isFinite(cleanCoins) || cleanCoins < minGift) {
        pushToast(
          `Minimum KM Coin gift is ${minGift} KM Coin${minGift === 1 ? '' : 's'} (${formatNairaFromCoins(minGift, coinEconomy.nairaPerCoin)}).`,
          'warning'
        );
        return false;
      }
      if (recipientUid === currentProfile.uid) {
        pushToast('Choose another artist or creator to gift KM Coins.', 'warning');
        return false;
      }

      sendingGiftInFlightRef.current = true;
      const senderUid = currentProfile.uid;
      const senderName = (currentProfile.stageName || currentProfile.displayName).slice(0, 115);
      const rawAv = (currentProfile.avatarUrl || '').trim();
      const senderAvatarUrl = rawAv && rawAv.length <= 4800 ? rawAv : '';
      const roomId = 'global';
      const idempotencyKey = sanitizeId(
        `gift_${senderUid.slice(0, 10)}_${recipientUid.slice(0, 10)}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
      );
      const txId = sanitizeId(`tx_tip_${senderUid.slice(0, 12)}_${Date.now()}`);
      const msgId = sanitizeId(`sgift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const giftNaira = coinsToNaira(cleanCoins, coinEconomy.nairaPerCoin);
      const giftNairaLabel = formatNairaFromCoins(cleanCoins, coinEconomy.nairaPerCoin);
      // Live gifts always use the requested fixed 10% platform commission.
      // Do not trust a stale previously saved economy setting for this transfer.
      const commissionPct = targetBroadcastId ? 10 : 0;
      const commissionCoins = Number(((cleanCoins * commissionPct) / 100).toFixed(2));
      const netCreatorCoins = Math.max(0, Number((cleanCoins - commissionCoins).toFixed(2)));
      const resolvedSvgKey = giftItem?.svgKey || resolveGiftVisualKey(giftItem?.id, giftItem?.name);

      try {
        const authHdrs = await getFirebaseAuthHeaders();
        const valRes = await fetch(resolveApiUrl('/api/live-rooms/gifts/validate'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...authHdrs },
          body: JSON.stringify({
            idempotencyKey,
            recipientUid,
            giftId: giftItem?.id,
            coins: cleanCoins,
            broadcastId: targetBroadcastId || undefined,
            commissionPercent: commissionPct,
          }),
        });
        if (!valRes.ok) {
          const valErr = await valRes.json().catch(() => ({}));
          throw new Error(String(valErr.error || 'GIFT_VALIDATION_FAILED'));
        }

        let nextSenderBalance = currentProfile.kmCoins;
        let nextSenderNonWithdrawable = currentProfile.nonWithdrawableCoins || 0;
        let nextRecipientBalance = 0;
        let nextRecipientNonWithdrawable = 0;
        let nextCreatorGiftEarnings = 0;
        let nextTotalGiftCoinsReceived = 0;
        let nextTotalGiftsReceivedCount = 0;

        await runTransaction(db, async (tx) => {
          const senderRef = doc(db, 'users', senderUid);
          const recipientRef = doc(db, 'users', recipientUid);
          const broadcastRef = targetBroadcastId ? doc(db, 'liveBroadcasts', targetBroadcastId) : null;
          const [senderSnap, recipientSnap, broadcastSnap] = await Promise.all([
            tx.get(senderRef),
            tx.get(recipientRef),
            broadcastRef ? tx.get(broadcastRef) : Promise.resolve(null),
          ]);

          if (!senderSnap.exists()) throw new Error('SENDER_MISSING');
          if (!recipientSnap.exists() || recipientSnap.data()?.status !== 'active') {
            throw new Error('RECIPIENT_UNAVAILABLE');
          }

          const senderCoins = Number(senderSnap.data()?.kmCoins || 0);
          if (senderCoins < cleanCoins) {
            throw new Error(`INSUFFICIENT_GIFT:${senderCoins}`);
          }

          const senderPrevNW = Math.max(0, Number(senderSnap.data()?.nonWithdrawableCoins || 0));
          const recipientData = recipientSnap.data() || {};
          const recipientCoins = Number(recipientData.kmCoins || 0);
          const recipientPrevNW = Math.max(0, Number(recipientData.nonWithdrawableCoins || 0));
          const prevCreatorGiftEarnings = Math.max(
            0,
            Number(recipientData.creatorGiftEarningsCoins || 0)
          );
          const prevTotalGiftCoins = Math.max(0, Number(recipientData.totalGiftCoinsReceived || 0));
          const prevGiftsCount = Math.max(0, Number(recipientData.totalGiftsReceivedCount || 0));

          const senderNwUsed = Number(Math.min(senderPrevNW, cleanCoins).toFixed(2));
          const recipientGiftNW = Number(Math.min(senderNwUsed, netCreatorCoins).toFixed(2));
          const withdrawableGiftEarned = Math.max(
            0,
            Number((netCreatorCoins - recipientGiftNW).toFixed(2))
          );

          nextSenderBalance = Number((senderCoins - cleanCoins).toFixed(2));
          nextSenderNonWithdrawable = Number(
            Math.min(nextSenderBalance, Math.max(0, senderPrevNW - senderNwUsed)).toFixed(2)
          );
          nextRecipientBalance = Number((recipientCoins + netCreatorCoins).toFixed(2));
          nextRecipientNonWithdrawable = Number((recipientPrevNW + recipientGiftNW).toFixed(2));
          nextCreatorGiftEarnings = Number(
            (prevCreatorGiftEarnings + withdrawableGiftEarned).toFixed(2)
          );
          nextTotalGiftCoinsReceived = Number((prevTotalGiftCoins + netCreatorCoins).toFixed(2));
          nextTotalGiftsReceivedCount = prevGiftsCount + 1;

          tx.update(senderRef, {
            kmCoins: nextSenderBalance,
            ...(senderPrevNW > 0 || nextSenderNonWithdrawable > 0
              ? { nonWithdrawableCoins: nextSenderNonWithdrawable }
              : {}),
            lastWalletTxId: txId,
            updatedAt: serverTimestamp(),
          });
          tx.update(recipientRef, {
            kmCoins: nextRecipientBalance,
            ...(recipientGiftNW > 0 || recipientPrevNW > 0
              ? { nonWithdrawableCoins: nextRecipientNonWithdrawable }
              : {}),
            creatorGiftEarningsCoins: nextCreatorGiftEarnings,
            totalGiftCoinsReceived: nextTotalGiftCoinsReceived,
            totalGiftsReceivedCount: nextTotalGiftsReceivedCount,
            updatedAt: serverTimestamp(),
          });
          tx.set(doc(db, 'transactions', txId), {
            id: txId,
            userId: senderUid,
            userName: senderName,
            type: 'tip',
            amountCoins: cleanCoins,
            amountNaira: giftNaira,
            amountLocal: giftNaira,
            currencyCode: 'NGN',
            exchangeRateToNgn: 1,
            exchangeRateCapturedAtMs: Date.now(),
            commissionCoins,
            netRecipientCoins: netCreatorCoins,
            idempotencyKey,
            status: 'completed',
            reference: `KFX_GIFT_${Date.now()}`.slice(0, 140),
            recipientId: recipientUid,
            payoutDestination: giftItem
              ? `${giftItem.iconEmoji} ${giftItem.name} (${cleanCoins} KM, Net ${netCreatorCoins} KM) to ${recipientName}`.slice(0, 230)
              : `Live Gift (${cleanCoins} KM, Net ${netCreatorCoins} KM) to ${recipientName}`.slice(0, 230),
            ...(giftItem ? { giftId: giftItem.id, giftName: giftItem.name } : {}),
            ...(targetBroadcastId ? { broadcastId: targetBroadcastId } : {}),
            adminAclUids: activeAdminAclUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (broadcastRef && broadcastSnap?.exists() && broadcastSnap.data()?.status === 'live') {
            const bData = broadcastSnap.data() || {};
            tx.update(broadcastRef, {
              totalGiftsCoins: Number((Number(bData.totalGiftsCoins || 0) + cleanCoins).toFixed(2)),
              platformCommissionCoins: Number(
                (Number(bData.platformCommissionCoins || 0) + commissionCoins).toFixed(2)
              ),
              creatorEarnedCoins: Number(
                (Number(bData.creatorEarnedCoins || 0) + netCreatorCoins).toFixed(2)
              ),
              giftsCount: Number(bData.giftsCount || 0) + 1,
              lastGiftAtMs: Date.now(),
              updatedAt: serverTimestamp(),
            });
          }
        });

        setCurrentProfile((prev) =>
          prev
            ? {
                ...prev,
                kmCoins: nextSenderBalance,
                nonWithdrawableCoins: nextSenderNonWithdrawable,
              }
            : prev
        );
        setCloudUsers((prev) =>
          prev.map((u) => {
            if (u.uid === senderUid) {
              return {
                ...u,
                kmCoins: nextSenderBalance,
                nonWithdrawableCoins: nextSenderNonWithdrawable,
              };
            }
            if (u.uid === recipientUid) {
              return {
                ...u,
                kmCoins: nextRecipientBalance,
                nonWithdrawableCoins: nextRecipientNonWithdrawable,
                creatorGiftEarningsCoins: nextCreatorGiftEarnings,
                totalGiftCoinsReceived: nextTotalGiftCoinsReceived,
                totalGiftsReceivedCount: nextTotalGiftsReceivedCount,
              };
            }
            return u;
          })
        );

        const giftText = giftItem
          ? `${giftItem.iconEmoji} Sent ${giftItem.name} (${cleanCoins} KM Coins • ${giftNairaLabel}) to ${recipientName}!`
          : `🎁 Gifted ${cleanCoins} KM Coins (${giftNairaLabel}) to ${recipientName}!`;

        if (targetBroadcastId) {
          const bGiftPayload = {
            id: msgId,
            broadcastId: targetBroadcastId,
            senderId: senderUid,
            senderName,
            recipientName: recipientName.slice(0, 115),
            giftId: giftItem?.id,
            giftName: giftItem?.name || `${cleanCoins} KM Coins`,
            iconEmoji: giftItem?.iconEmoji || '🎁',
            svgKey: resolvedSvgKey,
            coins: cleanCoins,
            commissionCoins,
            netCreatorCoins,
            animationStyle: giftItem?.animationStyle || ('sparkle' as GiftAnimationStyle),
          };
          seenBroadcastEventIdsRef.current.add(`gift:${msgId}`);
          seenBroadcastEventIdsRef.current.add(`cmt:${msgId}`);
          emitWs('live:broadcast-gift', bGiftPayload);
          void getFirebaseAuthHeaders().then((headers) =>
            fetch(resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(targetBroadcastId)}/gift`), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify(bGiftPayload),
            })
          ).catch(() => {});
          const bComment: LiveBroadcastComment = {
            id: msgId,
            broadcastId: targetBroadcastId,
            senderId: senderUid,
            senderName,
            ...(senderAvatarUrl ? { senderAvatarUrl } : {}),
            senderRole: isAdmin ? 'admin' : currentProfile.role === 'artist' ? 'artist' : 'listener',
            kind: 'gift',
            body: giftText.slice(0, 480),
            ...(giftItem ? { giftId: giftItem.id, giftName: giftItem.name, giftEmoji: giftItem.iconEmoji } : { giftEmoji: '🎁' }),
            giftCoins: cleanCoins,
            createdAtMs: getServerNowMs(),
          };
          setBroadcastComments((prev) => [...prev.slice(-99), bComment]);
          if (canWriteUserCloudData(firebaseUser)) {
            void setDoc(doc(db, 'liveBroadcasts', targetBroadcastId, 'comments', msgId), {
              ...bComment,
              recipientUid: sanitizeId(recipientUid),
              recipientName: recipientName.slice(0, 115),
              createdAt: serverTimestamp(),
            }).catch(() => {});
          }
          triggerGiftCelebration({
            id: msgId,
            senderName,
            recipientName,
            giftName: bGiftPayload.giftName,
            iconEmoji: bGiftPayload.iconEmoji,
            svgKey: resolvedSvgKey,
            coins: cleanCoins,
            animationStyle: bGiftPayload.animationStyle,
          });
          setActiveLiveBroadcast((prev) =>
            prev && prev.id === targetBroadcastId
              ? {
                  ...prev,
                  totalGiftsCoins: Number(((prev.totalGiftsCoins || 0) + cleanCoins).toFixed(2)),
                  platformCommissionCoins: Number(
                    ((prev.platformCommissionCoins || 0) + commissionCoins).toFixed(2)
                  ),
                  creatorEarnedCoins: Number(
                    ((prev.creatorEarnedCoins || 0) + netCreatorCoins).toFixed(2)
                  ),
                  giftsCount: Number(prev.giftsCount || 0) + 1,
                  lastGiftAtMs: Date.now(),
                }
              : prev
          );
        }

        if (
          activePageRef.current === ActivePageView.PRIVATE_CHAT ||
          privateChatPeerRef.current?.userId === recipientUid
        ) {
          emitWs('sync:private-chat', {
            roomId,
            fromUserId: senderUid,
            fromUserName: senderName,
            toClientId: privateChatPeerRef.current?.clientId || undefined,
            toUserId: recipientUid,
            toUserName: recipientName.slice(0, 90),
            body: giftText,
            giftCoins: cleanCoins,
          });
        }

        pushToast(
          giftItem
            ? `Sent ${giftItem.iconEmoji} ${giftItem.name} (${cleanCoins} KM Coins) to ${recipientName}!`
            : `Sent ${cleanCoins} KM Coins (${giftNairaLabel}) to ${recipientName}!`,
          'success'
        );
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.startsWith('INSUFFICIENT_GIFT:')) {
          pushToast('Insufficient KM Coins in your wallet for this gift. 0 KM Coins deducted.', 'error');
        } else if (msg === 'Duplicate gift request blocked.') {
          pushToast(msg, 'warning');
        } else {
          pushToast('Could not send KM Coin gift right now — 0 KM Coins deducted.', 'error');
        }
        return false;
      } finally {
        sendingGiftInFlightRef.current = false;
      }
    },
    [
      firebaseUser,
      currentProfile,
      isAdmin,
      coinEconomy.minSyncGiftCoins,
      coinEconomy.nairaPerCoin,
      coinEconomy.liveGiftCommissionPercent,
      activeAdminAclUids,
      getServerNowMs,
      emitWs,
      triggerGiftCelebration,
      pushToast,
    ]
  );

  // Start Artist Live Broadcast (Standalone Portrait Studio — WebRTC + Firestore /liveBroadcasts + Heartbeat)
  const startLiveBroadcast = useCallback(
    async (input: {
      title: string;
      category?: LiveBroadcastCategory;
      description?: string;
      roomId?: string;
      videoDeviceId?: string;
      audioDeviceId?: string;
      facingMode?: 'user' | 'environment';
      existingStream?: MediaStream | null;
    }): Promise<LiveBroadcastSession | null> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return null;
      }
      if (!isAdmin && currentProfile.role !== 'artist') {
        pushToast(
          'Only verified Kamweflex Artists or Administrators can start a live broadcast.',
          'error'
        );
        return null;
      }
      const cleanTitle = input.title.trim().slice(0, 140);
      if (!cleanTitle) {
        pushToast('Please enter a live broadcast title first.', 'warning');
        return null;
      }

      const desiredFacing: 'user' | 'environment' =
        input.facingMode === 'environment' ? 'environment' : 'user';
      setBroadcastFacingMode(desiredFacing);
      setBroadcastMicMuted(false);
      setBroadcastCameraOff(false);
      setLastBroadcastSummary(null);
      setBroadcastComments([]);
      setBroadcastViewers([]);
      setBroadcastReactions([]);
      setBroadcastConnectionStatus('connecting');

      let stream = input.existingStream || null;
      if (stream && stream.getTracks().some((t) => t.readyState === 'live')) {
        void applyWideFieldOfViewToVideoTrack(stream.getVideoTracks()[0]);
      } else {
        try {
          stream = await acquireWidePortraitCameraStream({
            deviceId: input.videoDeviceId,
            facingMode: desiredFacing,
            includeAudio: true,
            audioDeviceId: input.audioDeviceId,
          });
        } catch (mediaErr) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: input.audioDeviceId
                ? { deviceId: { exact: input.audioDeviceId }, echoCancellation: true }
                : true,
              video: false,
            });
            pushToast('Camera unavailable — starting Live Broadcast in Audio-Only mode.', 'warning');
          } catch {
            setBroadcastConnectionStatus('failed');
            const errName = mediaErr instanceof Error ? mediaErr.name : '';
            pushToast(
              errName === 'NotAllowedError'
                ? 'Camera/Microphone permission denied. Please allow access in browser settings and retry.'
                : 'Unable to access camera or microphone for Live Broadcast.',
              'error'
            );
            return null;
          }
        }
      }

      try {
        const roomId = input.roomId || 'global';
        const clientId = myWsClientIdRef.current || currentProfile.uid;
        const headers = await getFirebaseAuthHeaders();
        const artistName = (currentProfile.stageName || currentProfile.displayName).slice(0, 120);
        const artistAvatarUrl = (currentProfile.avatarUrl || '').trim().slice(0, 4800);
        const category = input.category || 'Music Showcase';

        const res = await fetch(resolveApiUrl('/api/live-rooms/broadcasts/start'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            title: cleanTitle,
            category,
            description: (input.description || '').trim().slice(0, 500),
            roomId,
            clientId,
            artistName,
            artistAvatarUrl,
            hasVideo: stream.getVideoTracks().length > 0,
            hasAudio: stream.getAudioTracks().length > 0,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.broadcast) {
          throw new Error(data.error || 'Unable to start broadcast on server.');
        }

        const session: LiveBroadcastSession = {
          ...(data.broadcast as LiveBroadcastSession),
          cameraFacing: desiredFacing === 'environment' ? 'back' : 'front',
          maxStageGuests: 1000,
        };
        session.lastHeartbeatMs = session.lastHeartbeatMs || Date.now();
        stream.getVideoTracks().forEach((vt) => {
          vt.onended = () => {
            if (isBroadcastingLiveRef.current && activeLiveBroadcastRef.current?.id === session.id) {
              setBroadcastCameraOff(true);
              pushToast('Camera feed interrupted — your audio broadcast stays live.', 'warning');
            }
          };
        });
        localBroadcastStreamRef.current = stream;
        setLocalBroadcastStream(stream);
        activeLiveBroadcastRef.current = session;
        setActiveLiveBroadcast(session);
        isBroadcastingLiveRef.current = true;
        setIsBroadcastingLive(true);
        setBroadcastConnectionStatus('connected');
        setBroadcastDurationSec(0);
        broadcastSignalCursorRef.current = 0;

        setLiveBroadcasts((prev) => [session, ...prev.filter((b) => b.id !== session.id)]);
        emitWs('live:broadcast-start', session);
        void connectLiveKitBroadcastRoom({
          broadcastId: session.id,
          hostArtistId: session.artistId,
          asBroadcaster: true,
          localStream: stream,
        });

        if (canWriteUserCloudData(firebaseUser)) {
          await setDoc(doc(db, 'liveBroadcasts', session.id), {
            id: session.id,
            roomId: session.roomId,
            artistId: session.artistId,
            artistName: session.artistName,
            ...(session.artistAvatarUrl ? { artistAvatarUrl: session.artistAvatarUrl } : {}),
            broadcasterClientId: session.broadcasterClientId || '',
            title: session.title,
            category: session.category || 'Music Showcase',
            ...(session.description ? { description: session.description } : {}),
            status: 'live',
            visibility: 'public',
            viewerCount: Number(session.viewerCount || 0),
            peakViewerCount: Number(session.peakViewerCount || 0),
            totalGiftsCoins: Number(session.totalGiftsCoins || 0),
            platformCommissionCoins: Number(session.platformCommissionCoins || 0),
            creatorEarnedCoins: Number(session.creatorEarnedCoins || 0),
            giftsCount: Number(session.giftsCount || 0),
            totalLikes: Number(session.totalLikes || 0),
            cameraFacing: desiredFacing === 'environment' ? 'back' : 'front',
            maxStageGuests: 1000,
            mutedUserIds: Array.isArray(session.mutedUserIds) ? session.mutedUserIds : [],
            blockedUserIds: Array.isArray(session.blockedUserIds) ? session.blockedUserIds : [],
            startedAtMs: Number(session.startedAtMs || Date.now()),
            lastHeartbeatMs: Number(session.lastHeartbeatMs || Date.now()),
            hasVideo: session.hasVideo !== false,
            hasAudio: session.hasAudio !== false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((fsErr) => {
            console.warn('Firestore liveBroadcasts create warning:', fsErr);
          });
        }

        pushToast(`🔴 You are LIVE now: "${session.title}"!`, 'success');
        return session;
      } catch (err) {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        setBroadcastConnectionStatus('failed');
        pushToast(
          err instanceof Error ? err.message : 'Unable to start live broadcast right now.',
          'error'
        );
        return null;
      }
    },
    [firebaseUser, currentProfile, isAdmin, emitWs, connectLiveKitBroadcastRoom, pushToast]
  );

  const resumeLiveBroadcast = useCallback(
    async (
      broadcast: LiveBroadcastSession,
      opts?: {
        videoDeviceId?: string;
        audioDeviceId?: string;
        facingMode?: 'user' | 'environment';
        existingStream?: MediaStream | null;
      }
    ): Promise<LiveBroadcastSession | null> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return null;
      }
      if (!isAdmin && broadcast.artistId !== currentProfile.uid) {
        pushToast('Only the original broadcast host can resume this live session.', 'error');
        return null;
      }
      if (broadcast.endedReason === 'ended_by_admin' && !isAdmin) {
        pushToast('This broadcast was closed by an administrator and cannot be resumed.', 'error');
        return null;
      }

      const desiredFacing: 'user' | 'environment' =
        opts?.facingMode === 'environment' ? 'environment' : 'user';
      setBroadcastFacingMode(desiredFacing);
      setBroadcastMicMuted(false);
      setBroadcastCameraOff(false);
      setLastBroadcastSummary(null);
      setBroadcastReactions([]);
      setBroadcastConnectionStatus('connecting');

      let stream = opts?.existingStream || null;
      if (stream && stream.getTracks().some((t) => t.readyState === 'live')) {
        void applyWideFieldOfViewToVideoTrack(stream.getVideoTracks()[0]);
      } else {
        try {
          stream = await acquireWidePortraitCameraStream({
            deviceId: opts?.videoDeviceId,
            facingMode: desiredFacing,
            includeAudio: true,
            audioDeviceId: opts?.audioDeviceId,
          });
        } catch (mediaErr) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: opts?.audioDeviceId
                ? { deviceId: { exact: opts.audioDeviceId }, echoCancellation: true }
                : true,
              video: false,
            });
            pushToast('Camera unavailable — resuming Live Broadcast in Audio-Only mode.', 'warning');
          } catch {
            setBroadcastConnectionStatus('failed');
            const errName = mediaErr instanceof Error ? mediaErr.name : '';
            pushToast(
              errName === 'NotAllowedError'
                ? 'Camera/Microphone permission denied. Please allow access and retry.'
                : 'Unable to access camera or microphone to resume Live.',
              'error'
            );
            return null;
          }
        }
      }

      try {
        endedBroadcastTombstonesRef.current.delete(broadcast.id);
        endingBroadcastIdsRef.current.delete(broadcast.id);
        const clientId = myWsClientIdRef.current || currentProfile.uid;
        const headers = await getFirebaseAuthHeaders();
        const nowMs = getServerNowMs();

        const res = await fetch(
          resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(broadcast.id)}/resume`),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({
              clientId,
              title: broadcast.title,
              category: broadcast.category || 'Music Showcase',
              artistId: broadcast.artistId,
              artistName: broadcast.artistName,
              artistAvatarUrl: broadcast.artistAvatarUrl || '',
              startedAtMs: broadcast.startedAtMs || nowMs,
              hasVideo: stream.getVideoTracks().length > 0,
              hasAudio: stream.getAudioTracks().length > 0,
            }),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.broadcast) {
          throw new Error(String(data?.error || 'Unable to resume live broadcast.'));
        }

        const resumedSession: LiveBroadcastSession = {
          ...broadcast,
          ...(data.broadcast as LiveBroadcastSession),
          status: 'live',
          endedAtMs: undefined,
          endedReason: undefined,
          durationSec: undefined,
          cameraFacing: desiredFacing === 'environment' ? 'back' : 'front',
          maxStageGuests: 1000,
          lastHeartbeatMs: Number(data.serverNowMs || nowMs),
        };

        localBroadcastStreamRef.current = stream;
        setLocalBroadcastStream(stream);
        activeLiveBroadcastRef.current = resumedSession;
        setActiveLiveBroadcast(resumedSession);
        isBroadcastingLiveRef.current = true;
        setIsBroadcastingLive(true);
        setBroadcastConnectionStatus('connected');
        broadcastSignalCursorRef.current = 0;

        setInactiveLiveBroadcasts((prev) => {
          const filtered = prev.filter((item) => item.id !== resumedSession.id);
          persistCachedLiveBroadcastList(CACHED_RECENT_LIVES_KEY, filtered);
          return filtered;
        });
        setLiveBroadcasts((prev) => [
          resumedSession,
          ...prev.filter((b) => b.id !== resumedSession.id),
        ]);
        emitWs('live:broadcast-start', resumedSession);

        if (canWriteUserCloudData(firebaseUser)) {
          await updateDoc(doc(db, 'liveBroadcasts', resumedSession.id), {
            status: 'live',
            endedAtMs: deleteField(),
            endedReason: deleteField(),
            durationSec: deleteField(),
            broadcasterClientId: clientId,
            cameraFacing: desiredFacing === 'environment' ? 'back' : 'front',
            maxStageGuests: 1000,
            hasVideo: stream.getVideoTracks().length > 0,
            hasAudio: stream.getAudioTracks().length > 0,
            lastHeartbeatMs: resumedSession.lastHeartbeatMs,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        void connectLiveKitBroadcastRoom({
          broadcastId: resumedSession.id,
          hostArtistId: resumedSession.artistId,
          asBroadcaster: true,
          localStream: stream,
        });

        pushToast(`🔴 Resumed LIVE: "${resumedSession.title}"!`, 'success');
        return resumedSession;
      } catch (err) {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        setBroadcastConnectionStatus('failed');
        pushToast(
          err instanceof Error ? err.message : 'Could not resume your recent live session.',
          'error'
        );
        return null;
      }
    },
    [firebaseUser, currentProfile, isAdmin, getServerNowMs, emitWs, connectLiveKitBroadcastRoom, pushToast]
  );

  const endLiveBroadcast = useCallback(
    async (broadcastId?: string) => {
      const targetId = broadcastId || activeLiveBroadcastRef.current?.id;
      const snap = activeLiveBroadcastRef.current;
      const wasHost = Boolean(snap && isBroadcastingLiveRef.current);
      const capturedCommentsCount = Math.max(
        Number(snap?.commentsCount || 0),
        broadcastCommentsRef.current.filter((c) => c.broadcastId === (targetId || snap?.id)).length
      );
      const capturedLikes = Math.max(0, Number(snap?.totalLikes || 0));
      const capturedPeakViewers = Math.max(
        Number(snap?.peakViewerCount || 0),
        Number(snap?.viewerCount || 0)
      );
      const elapsedSec = snap
        ? Math.max(1, Math.floor((Date.now() - (snap.startedAtMs || Date.now())) / 1000))
        : 0;

      if (snap && wasHost) {
        setLastBroadcastSummary({
          broadcastId: snap.id,
          title: snap.title,
          category: snap.category,
          durationSec: elapsedSec,
          peakViewers: capturedPeakViewers,
          totalGiftsCount: Number(snap.giftsCount || 0),
          grossGiftsCoins: Number(snap.totalGiftsCoins || 0),
          platformCommissionCoins: Number(snap.platformCommissionCoins || 0),
          creatorEarnedCoins: Number(snap.creatorEarnedCoins || 0),
          commissionPercent:
            Number(snap.totalGiftsCoins || 0) > 0
              ? Math.round(
                  (Number(snap.platformCommissionCoins || 0) /
                    Number(snap.totalGiftsCoins || 1)) *
                    100
                )
              : Number(coinEconomy?.liveGiftCommissionPercent ?? 10),
          endedAtMs: Date.now(),
        });
      }

      // Immediately release camera/microphone tracks and close peer connections
      cleanupLiveBroadcastResources(true);
      setBroadcastComments([]);
      setBroadcastViewers([]);
      setBroadcastReactions([]);

      if (!targetId) {
        return;
      }

      markBroadcastEndedLocally(targetId);
      if (endingBroadcastIdsRef.current.has(targetId)) {
        return;
      }
      endingBroadcastIdsRef.current.add(targetId);

      try {
        emitWs('live:broadcast-end', { broadcastId: targetId, reason: 'artist_ended' });
        const endedAtMs = getServerNowMs();

        if (snap) {
          const archivedSession: LiveBroadcastSession = {
            ...snap,
            id: targetId,
            status: 'ended',
            endedAtMs,
            endedReason: 'artist_ended',
            durationSec: elapsedSec,
            commentsCount: capturedCommentsCount,
            totalLikes: capturedLikes,
            peakViewerCount: capturedPeakViewers,
          };
          setInactiveLiveBroadcasts((prev) => {
            const nextRecent = [
              archivedSession,
              ...prev.filter((item) => item.id !== targetId),
            ].slice(0, 30);
            persistCachedLiveBroadcastList(CACHED_RECENT_LIVES_KEY, nextRecent);
            return nextRecent;
          });
        }

        const serverEndPromise = (async () => {
          try {
            const headers = await getFirebaseAuthHeaders();
            await fetch(resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(targetId)}/end`), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify({
                durationSec: elapsedSec,
                commentsCount: capturedCommentsCount,
                totalLikes: capturedLikes,
              }),
            });
          } catch {
            // continue Firestore cleanup
          }
        })();

        const firestoreEndPromise =
          firebaseUser && canWriteUserCloudData(firebaseUser)
            ? updateDoc(doc(db, 'liveBroadcasts', targetId), {
                status: 'ended',
                endedAtMs,
                endedReason: 'artist_ended',
                durationSec: elapsedSec,
                commentsCount: capturedCommentsCount,
                totalLikes: capturedLikes,
                peakViewerCount: capturedPeakViewers,
                updatedAt: serverTimestamp(),
              }).catch(() => {})
            : Promise.resolve();

        await Promise.allSettled([serverEndPromise, firestoreEndPromise]);
        pushToast('Live broadcast ended and saved to Recent Lives.', 'info');
      } finally {
        endingBroadcastIdsRef.current.delete(targetId);
      }
    },
    [
      firebaseUser,
      emitWs,
      cleanupLiveBroadcastResources,
      markBroadcastEndedLocally,
      getServerNowMs,
      coinEconomy?.liveGiftCommissionPercent,
      pushToast,
    ]
  );

  const joinLiveBroadcastStream = useCallback(
    async (broadcast: LiveBroadcastSession): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }
      if (
        !isLiveBroadcastSessionActive(
          broadcast,
          getServerNowMs(),
          endedBroadcastTombstonesRef.current
        )
      ) {
        markBroadcastEndedLocally(broadcast.id);
        pushToast('This live stream has already ended. 0 KM Coins deducted.', 'warning');
        return false;
      }
      if (broadcast.blockedUserIds?.includes(currentProfile.uid)) {
        pushToast('You cannot rejoin this Live Broadcast.', 'error');
        return false;
      }

      try {
        const headers = await getFirebaseAuthHeaders();
        setBroadcastConnectionStatus('connecting');
        setBroadcastComments([]);
        setBroadcastViewers([]);
        setBroadcastReactions([]);
        activeLiveBroadcastRef.current = broadcast;
        setActiveLiveBroadcast(broadcast);
        isBroadcastingLiveRef.current = false;
        setIsBroadcastingLive(false);
        broadcastSignalCursorRef.current = 0;

        const myCid = myWsClientIdRef.current || currentProfile.uid;
        const viewerName = (currentProfile.stageName || currentProfile.displayName).slice(0, 115);
        const viewerAvatar = (currentProfile.avatarUrl || '').trim().slice(0, 4800);
        const joinRes = await fetch(
          resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(broadcast.id)}/join-stream`),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify({
              clientId: myCid,
              viewerName,
              viewerAvatarUrl: viewerAvatar,
              viewerRole: currentProfile.role || 'listener',
            }),
          }
        );
        if (!joinRes.ok) {
          const jErr = await joinRes.json().catch(() => ({}));
          if (joinRes.status === 404) {
            markBroadcastEndedLocally(broadcast.id);
            cleanupLiveBroadcastResources(false);
            pushToast('This live broadcast has ended.', 'info');
            return false;
          }
          throw new Error(String(jErr.error || 'Unable to connect to live stream right now.'));
        }

        const joinData = await joinRes.json().catch(() => ({}));
        const joinedAtNow = Date.now();
        joinedViewerMetaRef.current = { broadcastId: broadcast.id, joinedAtMs: joinedAtNow };
        if (Array.isArray(joinData?.viewers)) {
          serverBroadcastViewersRef.current = joinData.viewers as LiveBroadcastViewer[];
          setBroadcastViewers(
            mergeDeduplicatedBroadcastViewers(
              firestoreBroadcastViewersRef.current,
              serverBroadcastViewersRef.current,
              broadcast.artistId,
              getServerNowMs()
            )
          );
        }
        if (typeof joinData?.broadcast?.viewerCount === 'number') {
          const syncedCount = joinData.broadcast.viewerCount;
          if (activeLiveBroadcastRef.current?.id === broadcast.id) {
            activeLiveBroadcastRef.current = {
              ...activeLiveBroadcastRef.current,
              viewerCount: syncedCount,
            };
          }
          setActiveLiveBroadcast((prev) =>
            prev && prev.id === broadcast.id ? { ...prev, viewerCount: syncedCount } : prev
          );
        }

        emitWs('live:broadcast-join', {
          broadcastId: broadcast.id,
          viewerUserId: currentProfile.uid,
          viewerName,
        });
        void connectLiveKitBroadcastRoom({
          broadcastId: broadcast.id,
          hostArtistId: broadcast.artistId,
          asBroadcaster: false,
        });

        if (canWriteUserCloudData(firebaseUser)) {
          void setDoc(doc(db, 'liveBroadcasts', broadcast.id, 'viewers', currentProfile.uid), {
            uid: currentProfile.uid,
            broadcastId: broadcast.id,
            displayName: viewerName,
            ...(viewerAvatar ? { avatarUrl: viewerAvatar } : {}),
            role: currentProfile.role || 'listener',
            joinedAtMs: joinedAtNow,
            lastSeenMs: joinedAtNow,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        return true;
      } catch (err) {
        cleanupLiveBroadcastResources(false);
        setBroadcastConnectionStatus('failed');
        pushToast(
          err instanceof Error ? err.message : 'Unable to connect to live stream right now.',
          'error'
        );
        return false;
      }
    },
    [
      firebaseUser,
      currentProfile,
      cleanupLiveBroadcastResources,
      connectLiveKitBroadcastRoom,
      markBroadcastEndedLocally,
      getServerNowMs,
      emitWs,
      pushToast,
    ]
  );

  const respondToPrivateLiveInvitation = useCallback(
    async (broadcastId: string, notificationId: string, accept: boolean): Promise<boolean> => {
      if (!firebaseUser || !currentProfile?.uid || !broadcastId.trim()) {
        setShowAuthModal(true);
        return false;
      }
      try {
        const inviteRef = doc(db, 'liveBroadcasts', broadcastId, 'invites', currentProfile.uid);
        const inviteSnap = await getDoc(inviteRef);
        const invite = inviteSnap.data();
        const inviteStatus = String(invite?.status || '').toLowerCase();
        if (
          !inviteSnap.exists() ||
          invite?.inviteeUid !== currentProfile.uid ||
          (inviteStatus !== 'pending' && !(accept && inviteStatus === 'accepted'))
        ) {
          throw new Error('This private Live invitation is no longer available.');
        }
        const broadcastRef = doc(db, 'liveBroadcasts', broadcastId);
        const broadcastSnap = await getDoc(broadcastRef);
        if (!broadcastSnap.exists()) {
          throw new Error('This private Live Room is no longer available.');
        }
        const broadcastData = broadcastSnap.data();
        if (
          String(broadcastData.visibility || '').toLowerCase() !== 'private' ||
          String(broadcastData.status || '').toLowerCase() !== 'live'
        ) {
          throw new Error('This private Live Room has ended or is no longer private.');
        }
        if (inviteStatus === 'pending') {
          await updateDoc(inviteRef, {
            status: accept ? 'accepted' : 'declined',
            updatedAt: serverTimestamp(),
          });
        }
        if (notificationId) {
          setReadNotifIds((prev) => {
            const next = new Set(prev);
            next.add(notificationId);
            persistReadNotificationIds(next);
            return next;
          });
          await updateDoc(doc(db, 'userNotifications', notificationId), { read: true }).catch(() => {});
        }
        if (!accept) {
          pushToast('Private Live invitation declined.', 'info');
          return true;
        }
        const session = { ...broadcastData, id: broadcastId } as LiveBroadcastSession;
        openLiveBroadcastPage(broadcastId);
        const joined = await joinLiveBroadcastStream(session);
        if (!joined) {
          if (notificationId) {
            setReadNotifIds((prev) => {
              const next = new Set(prev);
              next.delete(notificationId);
              persistReadNotificationIds(next);
              return next;
            });
            await updateDoc(doc(db, 'userNotifications', notificationId), {
              read: false,
              title: 'Private Live invitation accepted',
              body: 'Your invitation is accepted. Tap Retry Join to enter the private Live Room.',
            }).catch(() => {});
          }
          pushToast('Invitation accepted, but the room could not be joined. Your invite remains available; tap Accept & Join to retry.', 'warning');
          return false;
        }
        pushToast('Invitation accepted. Joining the private Live Room.', 'success');
        return true;
      } catch (error) {
        pushToast(error instanceof Error ? error.message : 'Unable to respond to this invitation.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile?.uid, openLiveBroadcastPage, joinLiveBroadcastStream, pushToast]
  );

  const leaveLiveBroadcastStream = useCallback(
    async (broadcastId?: string) => {
      const targetId = broadcastId || activeLiveBroadcastRef.current?.id;
      if (targetId) {
        emitWs('live:broadcast-leave', { broadcastId: targetId });
        if (firebaseUser && currentProfileRef.current?.uid) {
          void deleteDoc(
            doc(db, 'liveBroadcasts', targetId, 'viewers', currentProfileRef.current.uid)
          ).catch(() => {});
          if (currentUserOnStageRef.current) {
            void updateDoc(
              doc(db, 'liveBroadcasts', targetId, 'guests', currentProfileRef.current.uid),
              {
                status: 'left',
                updatedAt: serverTimestamp(),
              }
            ).catch(() => {});
          }
        }
        try {
          const headers = await getFirebaseAuthHeaders();
          await fetch(
            resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(targetId)}/leave-stream`),
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify({
                clientId: myWsClientIdRef.current || currentProfileRef.current?.uid || '',
              }),
            }
          );
        } catch {
          // ignore
        }
      }
      cleanupLiveBroadcastResources(true);
      setBroadcastComments([]);
      setBroadcastViewers([]);
      setBroadcastReactions([]);
    },
    [firebaseUser, emitWs, cleanupLiveBroadcastResources]
  );

  const flipLiveBroadcastCamera = useCallback(async () => {
    const stream = localBroadcastStreamRef.current;
    if (!stream || (!isBroadcastingLiveRef.current && !currentUserOnStageRef.current)) return;
    const nextFacing: 'user' | 'environment' =
      broadcastFacingMode === 'user' ? 'environment' : 'user';
    try {
      const camStream = await acquireWidePortraitCameraStream({
        facingMode: nextFacing,
        includeAudio: false,
      });
      const newVideoTrack = camStream.getVideoTracks()[0];
      if (!newVideoTrack) return;
      const oldTracks = stream.getVideoTracks();
      oldTracks.forEach((t) => {
        stream.removeTrack(t);
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      stream.addTrack(newVideoTrack);
      newVideoTrack.enabled = !broadcastCameraOff;
      for (const pc of broadcastBroadcasterPcsRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(newVideoTrack).catch(() => {});
        }
      }
      for (const entry of broadcastMultiPcsRef.current.values()) {
        const sender = entry.pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(newVideoTrack).catch(() => {});
        }
      }
      const lkRoom = liveKitBroadcastRoomRef.current;
      if (lkRoom) {
        for (const pub of lkRoom.localParticipant.trackPublications.values()) {
          if (pub.track?.kind === 'video') {
            await pub.track.replaceTrack(newVideoTrack, { userProvidedTrack: true }).catch(() => {});
          }
        }
      }
      setBroadcastFacingMode(nextFacing);
      setLocalBroadcastStream(new MediaStream(stream.getTracks()));
      const activeB = activeLiveBroadcastRef.current;
      if (activeB && isBroadcastingLiveRef.current && firebaseUser && canWriteUserCloudData(firebaseUser)) {
        void updateDoc(doc(db, 'liveBroadcasts', activeB.id), {
          cameraFacing: nextFacing === 'environment' ? 'back' : 'front',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch {
      pushToast('Unable to switch camera on this device.', 'warning');
    }
  }, [broadcastFacingMode, broadcastCameraOff, firebaseUser, pushToast]);

  const toggleBroadcastMic = useCallback(() => {
    const stream = localBroadcastStreamRef.current;
    if (!stream) return;
    const nextMuted = !broadcastMicMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    const lkRoom = liveKitBroadcastRoomRef.current;
    if (lkRoom) {
      lkRoom.localParticipant.trackPublications.forEach((pub) => {
        if (pub.track?.kind === 'audio') {
          if (nextMuted) void pub.mute().catch(() => {});
          else void pub.unmute().catch(() => {});
        }
      });
    }
    setBroadcastMicMuted(nextMuted);
    const activeB = activeLiveBroadcastRef.current;
    const myUid = currentProfileRef.current?.uid;
    if (activeB && myUid && currentUserOnStageRef.current && firebaseUser && canWriteUserCloudData(firebaseUser)) {
      void updateDoc(doc(db, 'liveBroadcasts', activeB.id, 'guests', myUid), {
        micMuted: nextMuted,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, [broadcastMicMuted, firebaseUser]);

  const toggleBroadcastCamera = useCallback(() => {
    const stream = localBroadcastStreamRef.current;
    if (!stream) return;
    const nextOff = !broadcastCameraOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    const lkRoom = liveKitBroadcastRoomRef.current;
    if (lkRoom) {
      lkRoom.localParticipant.trackPublications.forEach((pub) => {
        if (pub.track?.kind === 'video') {
          if (nextOff) void pub.mute().catch(() => {});
          else void pub.unmute().catch(() => {});
        }
      });
    }
    setBroadcastCameraOff(nextOff);
    const activeB = activeLiveBroadcastRef.current;
    const myUid = currentProfileRef.current?.uid;
    if (activeB && myUid && currentUserOnStageRef.current && firebaseUser && canWriteUserCloudData(firebaseUser)) {
      void updateDoc(doc(db, 'liveBroadcasts', activeB.id, 'guests', myUid), {
        cameraEnabled: !nextOff,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, [broadcastCameraOff, firebaseUser]);

  const sendBroadcastComment = useCallback(
    async (body: string): Promise<boolean> => {
      if (!firebaseUser) {
        setShowAuthModal(true);
        return false;
      }
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || bcast.status !== 'live') {
        pushToast('Join an active live broadcast before sending a comment.', 'warning');
        return false;
      }
      const senderUid = currentProfile?.uid || firebaseUser.uid;
      if (bcast.mutedUserIds?.includes(senderUid)) {
        pushToast('You have been muted by the broadcast host.', 'warning');
        return false;
      }
      if (bcast.blockedUserIds?.includes(senderUid)) {
        pushToast('You are blocked from commenting in this broadcast.', 'error');
        return false;
      }
      const cleanBody = body.trim().slice(0, 480);
      if (!cleanBody) return false;

      const commentId = sanitizeId(`bc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const senderName = (
        currentProfile?.stageName ||
        currentProfile?.displayName ||
        firebaseUser.displayName ||
        firebaseUser.email?.split('@')[0] ||
        'Listener'
      )
        .trim()
        .slice(0, 115) || 'Listener';
      const rawAv = (currentProfile?.avatarUrl || firebaseUser.photoURL || '').trim();
      const senderAvatarUrl = rawAv && rawAv.length <= 4800 ? rawAv : '';
      const senderRole: LiveBroadcastComment['senderRole'] = isAdmin
        ? 'admin'
        : currentProfile?.role === 'artist'
        ? 'artist'
        : 'listener';
      const nowMs = getServerNowMs();

      const comment: LiveBroadcastComment = {
        id: commentId,
        broadcastId: bcast.id,
        senderId: senderUid,
        senderName,
        ...(senderAvatarUrl ? { senderAvatarUrl } : {}),
        senderRole,
        kind: 'chat',
        body: cleanBody,
        createdAtMs: nowMs,
      };
      seenBroadcastEventIdsRef.current.add(`cmt:${commentId}`);
      setBroadcastComments((prev) =>
        prev.some((c) => c.id === commentId) ? prev : [...prev.slice(-99), comment]
      );
      emitWs('live:broadcast-comment', comment);

      const apiPublish = async (): Promise<{ ok: boolean; error?: string }> => {
        try {
          const headers = await getFirebaseAuthHeaders();
          const res = await fetch(
            resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(bcast.id)}/comment`),
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...headers },
              body: JSON.stringify(comment),
            }
          );
          if (!res.ok) {
            const payload = await res.json().catch(() => ({}));
            return { ok: false, error: String(payload?.error || `HTTP ${res.status}`) };
          }
          return { ok: true };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
        }
      };

      const firestorePayload = {
        id: commentId,
        broadcastId: bcast.id,
        senderId: senderUid,
        senderName,
        ...(senderAvatarUrl ? { senderAvatarUrl } : {}),
        senderRole,
        kind: 'chat' as const,
        body: cleanBody,
        createdAtMs: nowMs,
        createdAt: serverTimestamp(),
      };

      const firestorePublish = async (): Promise<{ ok: boolean; error?: string }> => {
        if (!canWriteUserCloudData(firebaseUser)) {
          return { ok: false, error: 'Account cannot write to Firestore.' };
        }
        try {
          await setDoc(doc(db, 'liveBroadcasts', bcast.id, 'comments', commentId), firestorePayload);
          return { ok: true };
        } catch (fsErr) {
          // If the broadcaster started on Express before Firestore parent landed, heal parent doc if current user is host
          if (bcast.artistId === senderUid) {
            try {
              const parentSnap = await getDoc(doc(db, 'liveBroadcasts', bcast.id));
              if (!parentSnap.exists()) {
                await setDoc(doc(db, 'liveBroadcasts', bcast.id), {
                  id: bcast.id,
                  roomId: bcast.roomId || 'global',
                  artistId: bcast.artistId,
                  artistName: bcast.artistName || senderName,
                  ...(bcast.artistAvatarUrl ? { artistAvatarUrl: bcast.artistAvatarUrl } : {}),
                  broadcasterClientId: bcast.broadcasterClientId || '',
                  title: (bcast.title || 'Live Session').slice(0, 140),
                  category: bcast.category || 'Music Showcase',
                  ...(bcast.description ? { description: bcast.description.slice(0, 500) } : {}),
                  status: 'live',
                  visibility: 'public',
                  viewerCount: Number(bcast.viewerCount || 0),
                  peakViewerCount: Number(bcast.peakViewerCount || 0),
                  totalGiftsCoins: Number(bcast.totalGiftsCoins || 0),
                  platformCommissionCoins: Number(bcast.platformCommissionCoins || 0),
                  creatorEarnedCoins: Number(bcast.creatorEarnedCoins || 0),
                  giftsCount: Number(bcast.giftsCount || 0),
                  totalLikes: Number(bcast.totalLikes || 0),
                  mutedUserIds: bcast.mutedUserIds || [],
                  blockedUserIds: bcast.blockedUserIds || [],
                  startedAtMs: Number(bcast.startedAtMs || nowMs),
                  lastHeartbeatMs: Number(bcast.lastHeartbeatMs || nowMs),
                  hasVideo: bcast.hasVideo !== false,
                  hasAudio: bcast.hasAudio !== false,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                await setDoc(
                  doc(db, 'liveBroadcasts', bcast.id, 'comments', commentId),
                  firestorePayload
                );
                return { ok: true };
              }
            } catch {
              // fall through
            }
          }
          return {
            ok: false,
            error: fsErr instanceof Error ? fsErr.message : 'Unable to save live comment.',
          };
        }
      };

      const [apiRes, fsRes] = await Promise.all([apiPublish(), firestorePublish()]);
      if (!apiRes.ok && !fsRes.ok) {
        setBroadcastComments((prev) => prev.filter((c) => c.id !== commentId));
        pushToast(fsRes.error || apiRes.error || 'Could not send live comment.', 'error');
        return false;
      }
      return true;
    },
    [firebaseUser, currentProfile, isAdmin, getServerNowMs, emitWs, pushToast]
  );

  const pinBroadcastComment = useCallback(
    async (comment: LiveBroadcastComment | null): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || (!isAdmin && bcast.artistId !== currentProfile.uid)) return false;

      const payload = {
        broadcastId: bcast.id,
        pinnedCommentId: comment?.id || '',
        pinnedCommentText: comment?.body?.slice(0, 480) || '',
        pinnedCommentAuthor: comment?.senderName?.slice(0, 115) || '',
      };
      activeLiveBroadcastRef.current = { ...bcast, ...payload };
      setActiveLiveBroadcast((prev) => (prev ? { ...prev, ...payload } : prev));
      emitWs('live:broadcast-moderation', payload);

      try {
        const headers = await getFirebaseAuthHeaders();
        await fetch(resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(bcast.id)}/moderate`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            action: comment ? 'pin' : 'unpin',
            commentId: comment?.id || '',
            commentText: comment?.body || '',
            commentAuthor: comment?.senderName || '',
          }),
        });
        if (canWriteUserCloudData(firebaseUser)) {
          await updateDoc(doc(db, 'liveBroadcasts', bcast.id), {
            pinnedCommentId: payload.pinnedCommentId,
            pinnedCommentText: payload.pinnedCommentText,
            pinnedCommentAuthor: payload.pinnedCommentAuthor,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        pushToast(comment ? 'Pinned comment on stage.' : 'Unpinned comment.', 'info');
        return true;
      } catch {
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin, emitWs, pushToast]
  );

  const moderateBroadcastViewer = useCallback(
    async (
      action: 'mute' | 'unmute' | 'block' | 'unblock',
      targetUid: string,
      targetName?: string
    ): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || (!isAdmin && bcast.artistId !== currentProfile.uid)) return false;
      if (!targetUid || targetUid === bcast.artistId) return false;

      const curMuted = Array.isArray(bcast.mutedUserIds) ? [...bcast.mutedUserIds] : [];
      const curBlocked = Array.isArray(bcast.blockedUserIds) ? [...bcast.blockedUserIds] : [];
      const nextMuted =
        action === 'mute'
          ? Array.from(new Set([...curMuted, targetUid])).slice(0, 200)
          : action === 'unmute'
          ? curMuted.filter((u) => u !== targetUid)
          : curMuted;
      const nextBlocked =
        action === 'block'
          ? Array.from(new Set([...curBlocked, targetUid])).slice(0, 200)
          : action === 'unblock'
          ? curBlocked.filter((u) => u !== targetUid)
          : curBlocked;

      const patch = { mutedUserIds: nextMuted, blockedUserIds: nextBlocked };

      try {
        // Firestore is the configured persistence source for live broadcasts.
        // Persist first so the UI never reports a moderation action that failed to save.
        if (!canWriteUserCloudData(firebaseUser)) {
          throw new Error('Live moderation is not permitted for this account.');
        }
        await updateDoc(doc(db, 'liveBroadcasts', bcast.id), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        if (action === 'block') {
          // Removing the viewer-presence record is cleanup; the persisted blockedUserIds
          // list is the enforcement source. Do not report failure after the block itself saved.
          await deleteDoc(doc(db, 'liveBroadcasts', bcast.id, 'viewers', targetUid)).catch(() => {});
        }

        // Only reflect moderation locally after the moderation list persists.
        activeLiveBroadcastRef.current = { ...bcast, ...patch };
        setActiveLiveBroadcast((prev) => (prev && prev.id === bcast.id ? { ...prev, ...patch } : prev));
        emitWs('live:broadcast-moderation', { broadcastId: bcast.id, ...patch });
        const label = targetName || 'Viewer';
        pushToast(
          action === 'mute'
            ? `Muted ${label} in live chat.`
            : action === 'unmute'
            ? `Unmuted ${label} in live chat.`
            : action === 'block'
            ? `Blocked ${label} from this live broadcast.`
            : `Unblocked ${label}.`,
          'info'
        );
        return true;
      } catch {
        pushToast('Moderation could not be saved. No local moderation change was applied.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin, emitWs, pushToast]
  );

  const pendingBroadcastHeartsRef = useRef<{ broadcastId: string; count: number; timer: number | null }>({
    broadcastId: '',
    count: 0,
    timer: null,
  });

  const sendBroadcastReaction = useCallback(
    (emoji: string) => {
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || bcast.status !== 'live') return;
      const ev: LiveBroadcastReactionEvent = {
        id: `breact_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        broadcastId: bcast.id,
        senderId: currentProfileRef.current?.uid || 'guest',
        senderName:
          currentProfileRef.current?.stageName ||
          currentProfileRef.current?.displayName ||
          'Listener',
        emoji: emoji.slice(0, 12),
        createdAtMs: Date.now(),
      };
      seenBroadcastEventIdsRef.current.add(`rx:${ev.id}`);
      setBroadcastReactions((prev) => [...prev.slice(-24), ev]);
      window.setTimeout(() => {
        setBroadcastReactions((prev) => prev.filter((item) => item.id !== ev.id));
      }, 3200);
      emitWs('live:broadcast-reaction', ev);

      if (emoji === '❤️') {
        const bId = bcast.id;
        setActiveLiveBroadcast((prev) =>
          prev && prev.id === bId ? { ...prev, totalLikes: Math.max(0, prev.totalLikes || 0) + 1 } : prev
        );
        setLiveBroadcasts((prev) =>
          prev.map((item) =>
            item.id === bId ? { ...item, totalLikes: Math.max(0, item.totalLikes || 0) + 1 } : item
          )
        );
        if (firebaseUser && canWriteUserCloudData(firebaseUser)) {
          const pending = pendingBroadcastHeartsRef.current;
          if (pending.broadcastId && pending.broadcastId !== bId && pending.count > 0) {
            const prevId = pending.broadcastId;
            const prevCount = pending.count;
            pending.count = 0;
            void updateDoc(doc(db, 'liveBroadcasts', prevId), {
              totalLikes: increment(prevCount),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
          pending.broadcastId = bId;
          pending.count += 1;
          if (pending.timer) {
            window.clearTimeout(pending.timer);
          }
          pending.timer = window.setTimeout(() => {
            const flushCount = pendingBroadcastHeartsRef.current.count;
            const flushId = pendingBroadcastHeartsRef.current.broadcastId;
            pendingBroadcastHeartsRef.current.count = 0;
            pendingBroadcastHeartsRef.current.timer = null;
            if (flushId && flushCount > 0) {
              void updateDoc(doc(db, 'liveBroadcasts', flushId), {
                totalLikes: increment(flushCount),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          }, 1200);
        }
      }

      void getFirebaseAuthHeaders()
        .then((headers) =>
          fetch(resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(bcast.id)}/reaction`), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            body: JSON.stringify(ev),
          })
        )
        .catch(() => {});
    },
    [emitWs, firebaseUser]
  );

  // Co-Host Stage Management (Unlimited Stage Seats), Song Requests, Backing Deck & Challenges
  const requestToJoinStage = useCallback(async (): Promise<boolean> => {
    if (!firebaseUser || !currentProfile) {
      setShowAuthModal(true);
      return false;
    }
    const bcast = activeLiveBroadcastRef.current;
    if (!bcast || bcast.status !== 'live') return false;
    if (bcast.blockedUserIds?.includes(currentProfile.uid)) {
      pushToast('You are restricted from joining stage on this live.', 'error');
      return false;
    }
    const nowMs = Date.now();
    const displayName = (currentProfile.stageName || currentProfile.displayName || 'Listener').slice(0, 115);
    const avatarUrl = (currentProfile.avatarUrl || '').trim().slice(0, 4800);
    const existingSeat = liveStageGuestsRef.current.find((g) => g.uid === currentProfile.uid);
    const seatIndex =
      existingSeat?.seatIndex && existingSeat.seatIndex >= 1
        ? existingSeat.seatIndex
        : Math.max(1, liveStageGuestsRef.current.length + 1);
    try {
      await setDoc(doc(db, 'liveBroadcasts', bcast.id, 'guests', currentProfile.uid), {
        uid: currentProfile.uid,
        broadcastId: bcast.id,
        displayName,
        ...(avatarUrl ? { avatarUrl } : {}),
        role: currentProfile.role || 'listener',
        status: 'requested',
        seatIndex,
        cameraEnabled: true,
        micMuted: false,
        cheersCount: existingSeat?.cheersCount || 0,
        joinedAtMs: existingSeat?.joinedAtMs || nowMs,
        updatedAt: serverTimestamp(),
      });
      pushToast('Stage request sent to the host!', 'success');
      return true;
    } catch {
      pushToast('Could not send stage request right now.', 'error');
      return false;
    }
  }, [firebaseUser, currentProfile, pushToast]);

  const inviteOrApproveStageGuest = useCallback(
    async (input: {
      uid: string;
      displayName: string;
      avatarUrl?: string;
      role?: UserRole;
      mode?: 'invite' | 'approve';
    }): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || (!isAdmin && bcast.artistId !== currentProfile.uid)) return false;
      const targetUid = sanitizeId(input.uid);
      if (!targetUid || targetUid === bcast.artistId) return false;
      const nowMs = Date.now();
      const existing = liveStageGuestsRef.current.find((g) => g.uid === targetUid);
      const usedSeats = new Set(
        liveStageGuestsRef.current
          .filter((g) => g.uid !== targetUid && (g.status === 'on_stage' || g.status === 'invited'))
          .map((g) => g.seatIndex)
      );
      let nextSeat = existing?.seatIndex && existing.seatIndex >= 1 ? existing.seatIndex : 1;
      while (usedSeats.has(nextSeat) && nextSeat < 1000) nextSeat += 1;
      const nextStatus = input.mode === 'invite' ? 'invited' : 'on_stage';
      try {
        await setDoc(doc(db, 'liveBroadcasts', bcast.id, 'guests', targetUid), {
          uid: targetUid,
          broadcastId: bcast.id,
          displayName: input.displayName.slice(0, 115) || 'Guest',
          ...(input.avatarUrl && input.avatarUrl.length <= 4800 ? { avatarUrl: input.avatarUrl } : {}),
          role: input.role || 'listener',
          status: nextStatus,
          seatIndex: Math.min(1000, Math.max(1, nextSeat)),
          cameraEnabled: true,
          micMuted: false,
          cheersCount: existing?.cheersCount || 0,
          joinedAtMs: existing?.joinedAtMs || nowMs,
          updatedAt: serverTimestamp(),
        });
        pushToast(
          nextStatus === 'invited'
            ? `Invited ${input.displayName} to join stage!`
            : `Added ${input.displayName} to the stage!`,
          'success'
        );
        return true;
      } catch {
        pushToast('Unable to update stage guest.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin, pushToast]
  );

  const acceptStageInvite = useCallback(async (): Promise<boolean> => {
    if (!firebaseUser || !currentProfile) return false;
    const bcast = activeLiveBroadcastRef.current;
    if (!bcast) return false;
    try {
      await updateDoc(doc(db, 'liveBroadcasts', bcast.id, 'guests', currentProfile.uid), {
        status: 'on_stage',
        cameraEnabled: true,
        micMuted: false,
        updatedAt: serverTimestamp(),
      });
      pushToast('You are now ON STAGE! Enabling camera & mic...', 'success');
      return true;
    } catch {
      pushToast('Unable to step onto the stage right now.', 'error');
      return false;
    }
  }, [firebaseUser, currentProfile, pushToast]);

  const leaveStageSeat = useCallback(async (): Promise<boolean> => {
    if (!firebaseUser || !currentProfile) return false;
    const bcast = activeLiveBroadcastRef.current;
    if (!bcast) return false;
    try {
      await updateDoc(doc(db, 'liveBroadcasts', bcast.id, 'guests', currentProfile.uid), {
        status: 'left',
        updatedAt: serverTimestamp(),
      });
      pushToast('You stepped off stage.', 'info');
      return true;
    } catch {
      return false;
    }
  }, [firebaseUser, currentProfile, pushToast]);

  const toggleStageGuestMedia = useCallback(
    async (
      targetUid: string,
      field: 'cameraEnabled' | 'micMuted',
      nextVal: boolean
    ): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast) return false;
      const isSelf = targetUid === currentProfile.uid;
      if (!isSelf && !isAdmin && bcast.artistId !== currentProfile.uid) return false;
      if (isSelf) {
        if (field === 'micMuted') setBroadcastMicMuted(nextVal);
        if (field === 'cameraEnabled') setBroadcastCameraOff(!nextVal);
        const stream = localBroadcastStreamRef.current;
        if (stream) {
          if (field === 'micMuted') stream.getAudioTracks().forEach((t) => (t.enabled = !nextVal));
          if (field === 'cameraEnabled') stream.getVideoTracks().forEach((t) => (t.enabled = nextVal));
        }
      }
      try {
        await updateDoc(doc(db, 'liveBroadcasts', bcast.id, 'guests', sanitizeId(targetUid)), {
          [field]: nextVal,
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch {
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin]
  );

  // Apply host-issued stage media controls on the guest's own device.
  // The host updates the guest document; this listener applies the requested state
  // to the guest's local tracks and LiveKit publications without trying to mutate
  // another participant's media track remotely.
  useEffect(() => {
    if (!currentUserOnStage || !currentProfile?.uid) return;
    const selfGuest = liveStageGuests.find((guest) => guest.uid === currentProfile.uid);
    const stream = localBroadcastStreamRef.current;
    if (!selfGuest || !stream) return;

    const cameraEnabled = selfGuest.cameraEnabled !== false;
    const microphoneEnabled = selfGuest.micMuted !== true;
    stream.getVideoTracks().forEach((track) => {
      track.enabled = cameraEnabled;
    });
    stream.getAudioTracks().forEach((track) => {
      track.enabled = microphoneEnabled;
    });

    const room = liveKitBroadcastRoomRef.current;
    if (room) {
      room.localParticipant.trackPublications.forEach((publication) => {
        if (publication.track?.kind === 'video') {
          if (cameraEnabled) void publication.unmute().catch(() => {});
          else void publication.mute().catch(() => {});
        } else if (publication.track?.kind === 'audio') {
          if (microphoneEnabled) void publication.unmute().catch(() => {});
          else void publication.mute().catch(() => {});
        }
      });
    }
    setBroadcastCameraOff(!cameraEnabled);
    setBroadcastMicMuted(!microphoneEnabled);
  }, [currentUserOnStage, currentProfile?.uid, liveStageGuests]);

  const removeStageGuest = useCallback(
    async (targetUid: string): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || (!isAdmin && bcast.artistId !== currentProfile.uid)) return false;
      try {
        await updateDoc(doc(db, 'liveBroadcasts', bcast.id, 'guests', sanitizeId(targetUid)), {
          status: 'removed',
          updatedAt: serverTimestamp(),
        });
        pushToast('Guest removed from stage.', 'info');
        return true;
      } catch {
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin, pushToast]
  );

  const cheerStageGuest = useCallback(
    async (targetUid: string): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast) return false;
      try {
        await updateDoc(doc(db, 'liveBroadcasts', bcast.id, 'guests', sanitizeId(targetUid)), {
          cheersCount: increment(1),
          updatedAt: serverTimestamp(),
        });
        sendBroadcastReaction('🔥');
        return true;
      } catch {
        return false;
      }
    },
    [firebaseUser, currentProfile, sendBroadcastReaction]
  );

  const submitLiveSongRequest = useCallback(
    async (input: {
      trackId?: string;
      trackTitle: string;
      artistName?: string;
    }): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || bcast.status !== 'live') return false;
      const trackTitle = input.trackTitle.trim().slice(0, 175);
      if (!trackTitle) return false;
      const reqId = sanitizeId(`sreq_${Date.now()}_${currentProfile.uid.slice(0, 6)}`);
      const nowMs = Date.now();
      try {
        await setDoc(doc(db, 'liveBroadcasts', bcast.id, 'songRequests', reqId), {
          id: reqId,
          broadcastId: bcast.id,
          requesterUid: currentProfile.uid,
          requesterName: (currentProfile.stageName || currentProfile.displayName || 'Fan').slice(0, 115),
          ...(input.trackId ? { trackId: sanitizeId(input.trackId) } : {}),
          trackTitle,
          ...(input.artistName ? { artistName: input.artistName.trim().slice(0, 115) } : {}),
          status: 'pending',
          createdAtMs: nowMs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast(`Requested "${trackTitle}"!`, 'success');
        return true;
      } catch {
        pushToast('Unable to submit song request.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile, pushToast]
  );

  const updateLiveSongRequestStatus = useCallback(
    async (
      requestId: string,
      status: 'pending' | 'queued' | 'played' | 'declined'
    ): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || (!isAdmin && bcast.artistId !== currentProfile.uid)) return false;
      try {
        await updateDoc(
          doc(db, 'liveBroadcasts', bcast.id, 'songRequests', sanitizeId(requestId)),
          {
            status,
            updatedAt: serverTimestamp(),
          }
        );
        return true;
      } catch {
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin]
  );

  const setLiveStageTrack = useCallback(
    async (track: Track | null): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || (!isAdmin && bcast.artistId !== currentProfile.uid)) return false;
      const nowMs = getServerNowMs();
      const patch = track
        ? {
            nowPlayingTrackId: track.id,
            nowPlayingTrackTitle: track.title.slice(0, 140),
            nowPlayingArtistName: track.artistName.slice(0, 120),
            ...(track.coverUrl && track.coverUrl.length <= 4900 ? { nowPlayingCoverUrl: track.coverUrl } : {}),
            nowPlayingStartedAtMs: nowMs,
            nowPlayingPaused: false,
          }
        : {
            nowPlayingTrackId: '',
            nowPlayingTrackTitle: '',
            nowPlayingArtistName: '',
            nowPlayingCoverUrl: '',
            nowPlayingPaused: true,
          };
      activeLiveBroadcastRef.current = { ...bcast, ...patch };
      setActiveLiveBroadcast((prev) => (prev && prev.id === bcast.id ? { ...prev, ...patch } : prev));
      try {
        await updateDoc(doc(db, 'liveBroadcasts', bcast.id), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch {
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin, getServerNowMs]
  );

  const toggleLiveStageTrackPause = useCallback(
    async (paused: boolean): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || (!isAdmin && bcast.artistId !== currentProfile.uid)) return false;
      activeLiveBroadcastRef.current = { ...bcast, nowPlayingPaused: paused };
      setActiveLiveBroadcast((prev) =>
        prev && prev.id === bcast.id ? { ...prev, nowPlayingPaused: paused } : prev
      );
      try {
        await updateDoc(doc(db, 'liveBroadcasts', bcast.id), {
          nowPlayingPaused: paused,
          updatedAt: serverTimestamp(),
        });
        return true;
      } catch {
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin]
  );

  const createLiveMusicChallenge = useCallback(
    async (input: {
      title: string;
      category: 'Freestyle' | 'Vocal Duel' | 'Beat Battle' | 'Acoustic Cover' | 'Lyric Clash';
      gift: GiftCatalogItem;
      contestantUids: string[];
      contestantNames: string[];
      durationSeconds?: number;
    }): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || (!isAdmin && bcast.artistId !== currentProfile.uid)) return false;
      if (input.contestantUids.length < 2 || input.contestantUids.length > 3) {
        pushToast('Select 2 or 3 contestants for a Live Challenge.', 'warning');
        return false;
      }
      const prizeCoins = Math.max(1, Math.round(Number(input.gift.priceCoins)));
      if (!Number.isFinite(prizeCoins) || prizeCoins > 1_000_000) {
        pushToast('Enter a battle prize between 1 and 1,000,000 KM Coins.', 'warning');
        return false;
      }
      if (Number(currentProfile.kmCoins || 0) < prizeCoins) {
        pushToast('Your KM Coin balance is too low to back this battle.', 'warning');
        return false;
      }
      const durationSeconds = Math.min(3600, Math.max(30, Math.floor(input.durationSeconds || 180)));
      const chId = sanitizeId(`chl_${Date.now()}_${currentProfile.uid.slice(0, 6)}`);
      const nowMs = Date.now();
      const endsAtMs = nowMs + durationSeconds * 1000;
      const initVotes: Record<string, number> = {};
      input.contestantUids.forEach((u) => {
        initVotes[u] = 0;
      });
      try {
        await setDoc(doc(db, 'liveBroadcasts', bcast.id, 'challenges', chId), {
          id: chId,
          broadcastId: bcast.id,
          creatorId: currentProfile.uid,
          creatorName: (currentProfile.stageName || currentProfile.displayName || 'Host').slice(0, 115),
          title: input.title.trim().slice(0, 115) || 'Stage Duel',
          category: input.category,
          status: 'active',
          giftId: sanitizeId(input.gift.id),
          giftName: input.gift.name.slice(0, 75),
          giftEmoji: input.gift.iconEmoji.slice(0, 20),
          prizeCoins,
          contestantUids: input.contestantUids,
          contestantNames: input.contestantNames.map((n) => n.slice(0, 60)),
          contestantVotes: initVotes,
          voterSelections: {},
          durationSeconds,
          endsAtMs,
          createdAtMs: nowMs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'liveBroadcasts', bcast.id), {
          activeChallengeId: chId,
          updatedAt: serverTimestamp(),
        });
        const challengeLiveSnapshot = { ...bcast, activeChallengeId: chId };
        activeLiveBroadcastRef.current = challengeLiveSnapshot;
        setActiveLiveBroadcast((prev) =>
          prev?.id === bcast.id ? { ...prev, activeChallengeId: chId } : prev
        );
        setLiveBroadcasts((prev) =>
          prev.map((item) => item.id === bcast.id ? { ...item, activeChallengeId: chId } : item)
        );
        void (async () => {
          try {
            const authHeaders = await getFirebaseAuthHeaders();
            await fetch(resolveApiUrl('/api/live-battle/notify-start'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...authHeaders },
              body: JSON.stringify({ broadcastId: bcast.id, challengeId: chId }),
            });
          } catch {
            // Push delivery is best-effort; challenge creation is already committed.
          }
        })();
        pushToast(`🔥 Challenge started: "${input.title}"!`, 'success');
        return true;
      } catch {
        pushToast('Unable to launch live challenge.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin, pushToast]
  );

    const voteInLiveMusicChallenge = useCallback(
    async (challengeId: string, contestantUid: string): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || !contestantUid) return false;
      try {
        const cleanChallengeId = sanitizeId(challengeId);
        const challengeRef = doc(db, 'liveBroadcasts', bcast.id, 'challenges', cleanChallengeId);
        const voteRef = doc(challengeRef, 'votes', currentProfile.uid);
        const nowMs = Date.now();
        // A single atomic batch writes the viewer's immutable vote record and
        // increments only the selected contestant's counter. This avoids a
        // serialized transaction that rewrites the entire vote map for every hand.
        const batch = writeBatch(db);
        batch.update(challengeRef, {
          [`contestantVotes.${contestantUid}`]: increment(1),
          updatedAt: serverTimestamp(),
        });
        batch.set(voteRef, {
          id: currentProfile.uid,
          broadcastId: bcast.id,
          challengeId: cleanChallengeId,
          voterUid: currentProfile.uid,
          contestantUid,
          createdAtMs: nowMs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        pushToast('Your raised hand has been counted!', 'success');
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        pushToast(
          msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('already')
            ? 'Your hand may already be counted, or this battle is no longer accepting votes.'
            : 'Unable to record raised hand. Please try again.',
          'warning'
        );
        return false;
      }
    },
    [firebaseUser, currentProfile, pushToast]
  );

    const awardLiveMusicChallengeWinner = useCallback(
    async (challengeId: string, _requestedWinnerUid?: string): Promise<boolean> => {
      void _requestedWinnerUid;
      if (!firebaseUser || !currentProfile) return false;
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || (!isAdmin && bcast.artistId !== currentProfile.uid)) return false;
      const challengeRef = doc(db, 'liveBroadcasts', bcast.id, 'challenges', sanitizeId(challengeId));
      const broadcastRef = doc(db, 'liveBroadcasts', bcast.id);
      const nowMs = Date.now();

      try {
        const settlement = await runTransaction(db, async (tx) => {
          const challengeSnap = await tx.get(challengeRef);
          if (!challengeSnap.exists()) throw new Error('Battle not found.');
          const data = challengeSnap.data() || {};
          if (data.status !== 'active') throw new Error('This battle has already been settled.');
          const endsAtMs = Number(data.endsAtMs || 0);
          if (endsAtMs > 0 && nowMs < endsAtMs) {
            throw new Error('The battle timer has not finished.');
          }

          const contestantUids = Array.isArray(data.contestantUids)
            ? Array.from(new Set(data.contestantUids.map((uid: unknown) => String(uid || '')).filter(Boolean)))
            : [];
          const contestantNames = Array.isArray(data.contestantNames) ? data.contestantNames : [];
          const voteMap = (data.contestantVotes || {}) as Record<string, number>;
          const highestHands = contestantUids.reduce(
            (highest, uid) => Math.max(highest, Math.max(0, Number(voteMap[uid] || 0))),
            0
          );
          const leaders = highestHands > 0
            ? contestantUids.map((uid, index) => ({
                uid,
                name: String(contestantNames[index] || 'Contestant'),
                hands: Math.max(0, Number(voteMap[uid] || 0)),
              })).filter((contestant) => contestant.hands === highestHands)
            : [];

          const prizeCoins = Math.max(0, Number(data.prizeCoins || 0));
          const sponsorUid = String(data.creatorId || currentProfile.uid);
          const sponsorName = String(data.creatorName || currentProfile.stageName || currentProfile.displayName || 'Host');
          const sponsorRef = doc(db, 'users', sponsorUid);
          const sponsorSnap = await tx.get(sponsorRef);
          const broadcastSnap = await tx.get(broadcastRef);
          if (!broadcastSnap.exists()) throw new Error('Live room could not be found.');

          const prizeCents = Math.max(0, Math.round(prizeCoins * 100));
          const baseCents = leaders.length > 0 ? Math.floor(prizeCents / leaders.length) : 0;
          let extraCents = leaders.length > 0 ? prizeCents - baseCents * leaders.length : 0;
          const payoutShares = new Map<string, { name: string; amount: number }>();
          leaders.forEach((leader) => {
            const cents = baseCents + (extraCents > 0 ? 1 : 0);
            if (extraCents > 0) extraCents -= 1;
            payoutShares.set(leader.uid, {
              name: leader.name,
              amount: cents / 100,
            });
          });
          const totalPayout = Array.from(payoutShares.values()).reduce((sum, share) => sum + share.amount, 0);
          if (totalPayout > 0 && !sponsorSnap.exists()) {
            throw new Error('Battle sponsor account could not be found. No prize was paid.');
          }
          const sponsorBalance = Number(sponsorSnap.data()?.kmCoins || 0);
          if (totalPayout > sponsorBalance) {
            throw new Error('The battle sponsor no longer has enough KM Coins to pay this prize.');
          }

          const recipientRefs = Array.from(payoutShares.keys()).map((uid) => doc(db, 'users', uid));
          const recipientSnaps = await Promise.all(recipientRefs.map((ref) => tx.get(ref)));
          if (recipientSnaps.some((snap) => !snap.exists())) {
            throw new Error('A winning contestant account could not be found. No prize was paid.');
          }

          const walletDeltas = new Map<string, number>();
          if (totalPayout > 0) walletDeltas.set(sponsorUid, -totalPayout);
          payoutShares.forEach((share, uid) => {
            walletDeltas.set(uid, (walletDeltas.get(uid) || 0) + share.amount);
          });

          walletDeltas.forEach((delta, uid) => {
            const share = payoutShares.get(uid);
            const updates: Record<string, any> = {
              kmCoins: increment(delta),
              updatedAt: serverTimestamp(),
            };
            if (share && share.amount > 0) {
              updates.totalGiftCoinsReceived = increment(share.amount);
              updates.totalGiftsReceivedCount = increment(1);
            }
            if (uid === sponsorUid) updates.lastWalletTxId = `battle_${challengeId}`;
            tx.update(doc(db, 'users', uid), updates);
          });

          payoutShares.forEach((share, recipientUid) => {
            if (share.amount <= 0) return;
            const transactionId = sanitizeId(`battle_${challengeId}_${recipientUid}`);
            tx.set(doc(db, 'transactions', transactionId), {
              id: transactionId,
              userId: sponsorUid,
              userName: sponsorName.slice(0, 120),
              type: 'tip',
              amountCoins: share.amount,
              amountNaira: share.amount * Number(coinEconomy.nairaPerCoin || 0),
              status: 'completed',
              reference: `BATTLE-${challengeId}-${recipientUid}`,
              recipientId: recipientUid,
              recipientName: share.name.slice(0, 120),
              giftId: String(data.giftId || ''),
              giftName: String(data.giftName || ''),
              broadcastId: bcast.id,
              commissionCoins: 0,
              netRecipientCoins: share.amount,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });

          const winnerEntries = Array.from(payoutShares.entries());
          const winnerUids = winnerEntries.map(([uid]) => uid);
          const winnerShares = Object.fromEntries(winnerEntries.map(([uid, share]) => [uid, share.amount]));
          const primaryWinner = winnerEntries[0];
          tx.update(challengeRef, {
            status: 'completed',
            winnerUid: primaryWinner?.[0] || '',
            winnerName: primaryWinner?.[1].name || '',
            winnerUids,
            winnerShares,
            payoutTotalCoins: totalPayout,
            completedAtMs: Math.max(nowMs, Number(data.createdAtMs || 0) + 1),
            updatedAt: serverTimestamp(),
          });

          const broadcastUpdates: Record<string, any> = {
            activeChallengeId: '',
            updatedAt: serverTimestamp(),
          };
          if (totalPayout > 0) {
            broadcastUpdates.totalGiftsCoins = increment(totalPayout);
            broadcastUpdates.giftsCount = increment(1);
            broadcastUpdates.lastGiftAtMs = nowMs;
          }
          tx.update(broadcastRef, broadcastUpdates);

          if (totalPayout > 0 && primaryWinner) {
            const summary = winnerEntries.map(([uid, share]) =>
              `${share.name}: ${share.amount.toFixed(2)} KM`
            ).join(', ');
            const commentId = sanitizeId(`battle_result_${challengeId}`);
            tx.set(doc(db, 'liveBroadcasts', bcast.id, 'comments', commentId), {
              id: commentId,
              broadcastId: bcast.id,
              senderId: sponsorUid,
              senderName: sponsorName.slice(0, 120),
              senderRole: isAdmin ? 'admin' : 'artist',
              kind: 'gift',
              body: `🏆 Battle finished! Highest raised hands: ${summary}`,
              giftId: String(data.giftId || ''),
              giftName: String(data.giftName || ''),
              giftEmoji: String(data.giftEmoji || ''),
              giftCoins: totalPayout,
              recipientUid: primaryWinner[0],
              recipientName: primaryWinner[1].name,
              createdAtMs: nowMs,
              createdAt: serverTimestamp(),
            });
          }
          return {
            winnerName: primaryWinner?.[1].name || '',
            winnerCount: winnerEntries.length,
            totalPayout,
          };
        });

        if (activeLiveBroadcastRef.current?.id === bcast.id) {
          activeLiveBroadcastRef.current = { ...activeLiveBroadcastRef.current, activeChallengeId: '' };
        }
        setActiveLiveBroadcast((prev) =>
          prev?.id === bcast.id ? { ...prev, activeChallengeId: '' } : prev
        );
        setLiveBroadcasts((prev) =>
          prev.map((item) => item.id === bcast.id ? { ...item, activeChallengeId: '' } : item)
        );
        if (settlement.totalPayout > 0) {
          pushToast(
            settlement.winnerCount > 1
              ? `Battle settled. ${settlement.winnerCount} tied leaders shared ${settlement.totalPayout.toLocaleString()} KM Coins.`
              : `🏆 ${settlement.winnerName} won ${settlement.totalPayout.toLocaleString()} KM Coins!`,
            'success'
          );
        } else {
          pushToast('Battle ended with no raised hands. No prize was paid.', 'info');
        }
        return true;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Unable to settle battle and pay the winner.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin, coinEconomy.nairaPerCoin, pushToast]
  );

    const cancelLiveMusicChallenge = useCallback(
    async (challengeId: string): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const bcast = activeLiveBroadcastRef.current;
      if (!bcast || (!isAdmin && bcast.artistId !== currentProfile.uid)) return false;
      try {
        await updateDoc(doc(db, 'liveBroadcasts', bcast.id, 'challenges', sanitizeId(challengeId)), {
          status: 'cancelled',
          completedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'liveBroadcasts', bcast.id), {
          activeChallengeId: '',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        if (activeLiveBroadcastRef.current?.id === bcast.id) {
          activeLiveBroadcastRef.current = { ...activeLiveBroadcastRef.current, activeChallengeId: '' };
        }
        setActiveLiveBroadcast((prev) =>
          prev?.id === bcast.id ? { ...prev, activeChallengeId: '' } : prev
        );
        setLiveBroadcasts((prev) =>
          prev.map((item) => item.id === bcast.id ? { ...item, activeChallengeId: '' } : item)
        );
        return true;
      } catch {
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin]
  );

  // Full Bidirectional Multi-Peer Firestore WebRTC Fallback (Web <-> Web & Web <-> Android interop)
  const sendFirestoreRtcSignal = useCallback(
    async (
      broadcastId: string,
      fromUid: string,
      toUid: string,
      kind: 'offer' | 'answer' | 'ice' | 'renegotiate' | 'bye',
      extra?: {
        sdp?: string;
        candidate?: RTCIceCandidateInit;
      }
    ) => {
      if (!firebaseUser || !canWriteUserCloudData(firebaseUser)) return;
      const sigId = sanitizeId(
        `sig_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
      );
      const role = isBroadcastingLiveRef.current || currentUserOnStageRef.current ? 'host' : 'viewer';
      try {
        await setDoc(doc(db, 'liveBroadcasts', broadcastId, 'rtcSignals', sigId), {
          id: sigId,
          broadcastId,
          fromUid,
          toUid,
          kind,
          sessionEpoch: liveKitSessionEpochRef.current,
          senderRole: role,
          cameraEnabled: !broadcastCameraOff,
          ...(extra?.sdp ? { sdp: extra.sdp.slice(0, 39500) } : {}),
          ...(extra?.candidate?.candidate
            ? {
                candidate: extra.candidate.candidate.slice(0, 1950),
                sdpMid: (extra.candidate.sdpMid || '').slice(0, 64),
                sdpMLineIndex: Math.min(32, Math.max(0, Number(extra.candidate.sdpMLineIndex || 0))),
              }
            : {}),
          createdAtMs: Date.now(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // non-fatal signaling retry
      }
    },
    [firebaseUser, broadcastCameraOff]
  );

  const createFirestorePeerEntry = useCallback(
    (broadcastId: string, myUid: string, remoteUid: string, asPublisher: boolean) => {
      const existing = broadcastMultiPcsRef.current.get(remoteUid);
      if (existing) {
        try {
          existing.pc.close();
        } catch {
          // ignore
        }
      }
      const pc = new RTCPeerConnection({ iceServers: rtcIceServersRef.current });
      const entry = {
        pc,
        offerSent: false,
        makingOffer: false,
        ignoreOffer: false,
        remoteDescSet: false,
        pendingIce: [] as RTCIceCandidateInit[],
        inboundTracks: new Map<string, MediaStreamTrack>(),
      };
      broadcastMultiPcsRef.current.set(remoteUid, entry);

      const syncPeerStream = () => {
        if (broadcastMultiPcsRef.current.get(remoteUid) !== entry) return;
        const live = Array.from(entry.inboundTracks.values()).filter((t) => t.readyState !== 'ended');
        if (live.length > 0) {
          remoteBroadcastStreamsRef.current.set(remoteUid, new MediaStream(live));
          syncRemoteBroadcastStreamsState();
          setBroadcastConnectionStatus('connected');
        }
      };

      pc.ontrack = (ev) => {
        if (ev.streams?.[0]) {
          ev.streams[0].getTracks().forEach((t) => {
            entry.inboundTracks.set(t.id, t);
            t.onunmute = syncPeerStream;
          });
        }
        if (ev.track) {
          entry.inboundTracks.set(ev.track.id, ev.track);
          ev.track.onunmute = syncPeerStream;
        }
        syncPeerStream();
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate && broadcastMultiPcsRef.current.get(remoteUid) === entry) {
          void sendFirestoreRtcSignal(broadcastId, myUid, remoteUid, 'ice', {
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (broadcastMultiPcsRef.current.get(remoteUid) !== entry) return;
        if (pc.connectionState === 'connected') {
          setBroadcastConnectionStatus('connected');
        } else if (pc.connectionState === 'failed') {
          broadcastMultiPcsRef.current.delete(remoteUid);
          remoteBroadcastStreamsRef.current.delete(remoteUid);
          syncRemoteBroadcastStreamsState();
        }
      };

      if (asPublisher && localBroadcastStreamRef.current) {
        const localStr = localBroadcastStreamRef.current;
        localStr.getTracks().forEach((t) => {
          pc.addTrack(t, localStr);
        });
      } else {
        pc.addTransceiver('audio', { direction: 'recvonly' });
        pc.addTransceiver('video', { direction: 'recvonly' });
      }
      return entry;
    },
    [sendFirestoreRtcSignal, syncRemoteBroadcastStreamsState]
  );

  useEffect(() => {
    handleFirestoreRtcSignalRef.current = async (
      broadcastId: string,
      signalId: string,
      data: Record<string, unknown>
    ) => {
      if (liveKitBroadcastActiveRef.current) return;
      const myUid = currentProfileRef.current?.uid || '';
      const activeB = activeLiveBroadcastRef.current;
      if (!myUid || !activeB || activeB.id !== broadcastId) return;
      const fromUid = String(data.fromUid || '').trim();
      const toUid = String(data.toUid || '').trim();
      const kind = String(data.kind || '').trim();
      if (!fromUid || fromUid === myUid || toUid !== myUid) return;

      const deleteSig = () => {
        void deleteDoc(doc(db, 'liveBroadcasts', broadcastId, 'rtcSignals', signalId)).catch(() => {});
      };

      if (kind === 'bye') {
        const prev = broadcastMultiPcsRef.current.get(fromUid);
        if (prev) {
          broadcastMultiPcsRef.current.delete(fromUid);
          try {
            prev.pc.close();
          } catch {
            // ignore
          }
          remoteBroadcastStreamsRef.current.delete(fromUid);
          syncRemoteBroadcastStreamsState();
        }
        deleteSig();
        return;
      }

      const amPublisher = isBroadcastingLiveRef.current || currentUserOnStageRef.current;
      const broadcasterSet = new Set(
        [
          activeB.artistId,
          ...liveStageGuestsRef.current.filter((g) => g.status === 'on_stage').map((g) => g.uid),
        ].filter(Boolean)
      );

      if (kind === 'offer') {
        const sdp = String(data.sdp || '');
        if (!sdp) {
          deleteSig();
          return;
        }
        const entry =
          broadcastMultiPcsRef.current.get(fromUid) ||
          createFirestorePeerEntry(broadcastId, myUid, fromUid, amPublisher);
        const collision = entry.makingOffer || entry.pc.signalingState !== 'stable';
        const polite = myUid < fromUid;
        if (collision && !polite) {
          deleteSig();
          return;
        }
        try {
          await entry.pc.setRemoteDescription({ type: 'offer', sdp });
          entry.remoteDescSet = true;
          for (const ice of entry.pendingIce) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(ice)).catch(() => {});
          }
          entry.pendingIce = [];
          await attachAnswererTracksToTransceivers(
            entry.pc,
            amPublisher ? localBroadcastStreamRef.current : null,
            !amPublisher
          );
          const answer = await entry.pc.createAnswer();
          await entry.pc.setLocalDescription(answer);
          await sendFirestoreRtcSignal(broadcastId, myUid, fromUid, 'answer', {
            sdp: entry.pc.localDescription?.sdp || answer.sdp || '',
          });
        } catch (err) {
          console.warn('Firestore P2P offer handling notice:', err);
        }
        deleteSig();
        return;
      }

      if (kind === 'answer') {
        const sdp = String(data.sdp || '');
        const entry = broadcastMultiPcsRef.current.get(fromUid);
        if (!entry || !sdp) {
          deleteSig();
          return;
        }
        try {
          await entry.pc.setRemoteDescription({ type: 'answer', sdp });
          entry.remoteDescSet = true;
          for (const ice of entry.pendingIce) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(ice)).catch(() => {});
          }
          entry.pendingIce = [];
        } catch (err) {
          console.warn('Firestore P2P answer handling notice:', err);
        }
        deleteSig();
        return;
      }

      if (kind === 'ice') {
        const candidateStr = String(data.candidate || '');
        const entry = broadcastMultiPcsRef.current.get(fromUid);
        if (!entry || !candidateStr) {
          deleteSig();
          return;
        }
        const iceInit: RTCIceCandidateInit = {
          candidate: candidateStr,
          sdpMid: typeof data.sdpMid === 'string' ? data.sdpMid : undefined,
          sdpMLineIndex: typeof data.sdpMLineIndex === 'number' ? data.sdpMLineIndex : 0,
        };
        if (entry.remoteDescSet) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(iceInit)).catch(() => {});
        } else {
          entry.pendingIce.push(iceInit);
        }
        deleteSig();
        return;
      }

      if (kind === 'renegotiate') {
        deleteSig();
        const entry = broadcastMultiPcsRef.current.get(fromUid);
        if (!entry) return;
        const remoteIsBroadcaster = broadcasterSet.has(fromUid);
        const shouldInit = (!amPublisher && remoteIsBroadcaster) || (amPublisher && remoteIsBroadcaster && myUid > fromUid);
        if (shouldInit) {
          try {
            entry.makingOffer = true;
            const offer = await entry.pc.createOffer();
            await entry.pc.setLocalDescription(offer);
            await sendFirestoreRtcSignal(broadcastId, myUid, fromUid, 'offer', {
              sdp: entry.pc.localDescription?.sdp || offer.sdp || '',
            });
          } catch {
            // ignore
          } finally {
            entry.makingOffer = false;
          }
        }
      }
    };
  }, [
    attachAnswererTracksToTransceivers,
    createFirestorePeerEntry,
    sendFirestoreRtcSignal,
    syncRemoteBroadcastStreamsState,
  ]);

  // Acquire/release local camera+mic automatically when viewer steps ON or OFF stage
  useEffect(() => {
    const activeB = activeLiveBroadcast;
    const myUid = currentProfile?.uid;
    if (!activeB || activeB.status !== 'live' || !myUid) return;
    if (isBroadcastingLive) return;

    let cancelled = false;
    const syncStagePublisherState = async () => {
      if (currentUserOnStage) {
        let stream = localBroadcastStreamRef.current;
        if (!stream || !stream.getTracks().some((t) => t.readyState === 'live')) {
          try {
            stream = await acquireWidePortraitCameraStream({
              facingMode: broadcastFacingMode,
              includeAudio: true,
            });
          } catch {
            try {
              stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
              pushToast('Camera unavailable on stage — publishing Audio-Only.', 'warning');
            } catch {
              stream = null;
            }
          }
        }
        if (cancelled) {
          stream?.getTracks().forEach((t) => t.stop());
          return;
        }
        if (stream) {
          localBroadcastStreamRef.current = stream;
          setLocalBroadcastStream(stream);
        }
        if (liveKitBroadcastActiveRef.current) {
          await connectLiveKitBroadcastRoom({
            broadcastId: activeB.id,
            hostArtistId: activeB.artistId,
            asBroadcaster: true,
            localStream: stream,
          });
        } else {
          // Reset P2P connections to advertise local publisher tracks
          broadcastMultiPcsRef.current.forEach((e) => {
            try {
              e.pc.close();
            } catch {
              // ignore
            }
          });
          broadcastMultiPcsRef.current.clear();
        }
      } else if (localBroadcastStreamRef.current) {
        localBroadcastStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // ignore
          }
        });
        localBroadcastStreamRef.current = null;
        setLocalBroadcastStream(null);
        setBroadcastCameraOff(false);
        setBroadcastMicMuted(false);
        if (liveKitBroadcastActiveRef.current) {
          await connectLiveKitBroadcastRoom({
            broadcastId: activeB.id,
            hostArtistId: activeB.artistId,
            asBroadcaster: false,
          });
        } else {
          broadcastMultiPcsRef.current.forEach((e) => {
            try {
              e.pc.close();
            } catch {
              // ignore
            }
          });
          broadcastMultiPcsRef.current.clear();
        }
      }
    };

    void syncStagePublisherState();
    return () => {
      cancelled = true;
    };
  }, [
    activeLiveBroadcast?.id,
    activeLiveBroadcast?.status,
    currentProfile?.uid,
    isBroadcastingLive,
    currentUserOnStage,
    broadcastFacingMode,
    connectLiveKitBroadcastRoom,
    pushToast,
  ]);

  // Multi-peer Firestore WebRTC P2P reconciliation when LiveKit SFU is inactive/disabled
  useEffect(() => {
    const activeB = activeLiveBroadcast;
    const myUid = currentProfile?.uid;
    if (!activeB || activeB.status !== 'live' || !myUid || isLiveKitTransportActive) {
      return;
    }

    const amPublisher = isBroadcastingLive || currentUserOnStage;
    const broadcasterUids = new Set<string>(
      [
        activeB.artistId,
        ...liveStageGuests.filter((g) => g.status === 'on_stage').map((g) => g.uid),
      ].filter((u) => Boolean(u && u !== myUid))
    );
    const viewerUids = new Set<string>(
      broadcastViewers
        .map((v) => v.uid)
        .filter((u) => Boolean(u && u !== myUid && !broadcasterUids.has(u)))
    );
    const targetUids = amPublisher
      ? new Set<string>([...broadcasterUids, ...viewerUids])
      : broadcasterUids;

    // Close removed peers
    for (const remoteUid of Array.from(broadcastMultiPcsRef.current.keys())) {
      if (!targetUids.has(remoteUid)) {
        const old = broadcastMultiPcsRef.current.get(remoteUid);
        broadcastMultiPcsRef.current.delete(remoteUid);
        try {
          old?.pc.close();
        } catch {
          // ignore
        }
        remoteBroadcastStreamsRef.current.delete(remoteUid);
        syncRemoteBroadcastStreamsState();
      }
    }

    // Create missing peer connections and send deterministic offers
    for (const remoteUid of targetUids) {
      let entry = broadcastMultiPcsRef.current.get(remoteUid);
      if (!entry) {
        entry = createFirestorePeerEntry(activeB.id, myUid, remoteUid, amPublisher);
      }
      const remoteIsBroadcaster = broadcasterUids.has(remoteUid);
      const shouldInit =
        (!amPublisher && remoteIsBroadcaster) ||
        (amPublisher && remoteIsBroadcaster && myUid > remoteUid);
      if (!entry.offerSent && shouldInit) {
        entry.offerSent = true;
        entry.makingOffer = true;
        void (async () => {
          try {
            const offer = await entry.pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: true,
            });
            await entry.pc.setLocalDescription(offer);
            await sendFirestoreRtcSignal(activeB.id, myUid, remoteUid, 'offer', {
              sdp: entry.pc.localDescription?.sdp || offer.sdp || '',
            });
          } catch (err) {
            console.warn('Firestore P2P offer failed:', err);
          } finally {
            entry.makingOffer = false;
          }
        })();
      }
    }
  }, [
    activeLiveBroadcast,
    currentProfile?.uid,
    isLiveKitTransportActive,
    isBroadcastingLive,
    currentUserOnStage,
    liveStageGuests,
    broadcastViewers,
    createFirestorePeerEntry,
    sendFirestoreRtcSignal,
    syncRemoteBroadcastStreamsState,
  ]);

  const loadRecentLiveActivityRecap = useCallback(
    async (broadcast: LiveBroadcastSession): Promise<LiveBroadcastActivityRecap> => {
      let resolvedBroadcast: LiveBroadcastSession = broadcast;
      let comments: LiveBroadcastComment[] = [];
      let viewers: LiveBroadcastViewer[] = [];
      let guests: LiveStageGuestRecord[] = [];
      let challenges: LiveMusicChallengeSummaryRecord[] = [];
      let songRequests: LiveSongRequestRecord[] = [];

      try {
        const parentRef = doc(db, 'liveBroadcasts', broadcast.id);
        const [parentSnap, commentsSnap, viewersSnap, guestsSnap, challengesSnap, requestsSnap] =
          await Promise.all([
            getDoc(parentRef).catch(() => null),
            getDocs(
              query(
                collection(db, 'liveBroadcasts', broadcast.id, 'comments'),
                orderBy('createdAtMs', 'desc'),
                limit(120)
              )
            ).catch(() => null),
            getDocs(
              query(collection(db, 'liveBroadcasts', broadcast.id, 'viewers'), limit(60))
            ).catch(() => null),
            getDocs(
              query(collection(db, 'liveBroadcasts', broadcast.id, 'guests'), limit(30))
            ).catch(() => null),
            getDocs(
              query(collection(db, 'liveBroadcasts', broadcast.id, 'challenges'), limit(20))
            ).catch(() => null),
            getDocs(
              query(collection(db, 'liveBroadcasts', broadcast.id, 'songRequests'), limit(40))
            ).catch(() => null),
          ]);

        if (parentSnap && parentSnap.exists()) {
          resolvedBroadcast = {
            ...broadcast,
            ...(parentSnap.data() as Partial<LiveBroadcastSession>),
            id: broadcast.id,
            status: 'ended',
          };
        }
        if (commentsSnap) {
          comments = commentsSnap.docs
            .map((d) => {
              const raw = d.data() as LiveBroadcastComment & {
                createdAt?: { toMillis?: () => number };
              };
              return {
                ...raw,
                id: raw.id || d.id,
                createdAtMs: raw.createdAt?.toMillis?.() || raw.createdAtMs || 0,
              };
            })
            .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
        }
        if (viewersSnap) {
          viewers = viewersSnap.docs
            .map((d) => d.data() as LiveBroadcastViewer)
            .filter((v) => Boolean(v?.uid));
        }
        if (guestsSnap) {
          guests = guestsSnap.docs
            .map((d) => d.data() as LiveStageGuestRecord)
            .sort((a, b) => (a.seatIndex || 0) - (b.seatIndex || 0));
        }
        if (challengesSnap) {
          challenges = challengesSnap.docs
            .map((d) => {
              const raw = d.data() as Record<string, unknown>;
              return {
                id: String(raw.id || d.id),
                broadcastId: broadcast.id,
                title: String(raw.title || 'Live Challenge'),
                category: String(raw.category || 'Freestyle'),
                status: String(raw.status || 'completed'),
                giftName: String(raw.giftName || 'Live Gift'),
                giftEmoji: String(raw.giftEmoji || '🎁'),
                prizeCoins: Math.max(0, Number(raw.prizeCoins || 0)),
                contestantUids: Array.isArray(raw.contestantUids)
                  ? raw.contestantUids.map(String)
                  : [],
                contestantNames: Array.isArray(raw.contestantNames)
                  ? raw.contestantNames.map(String)
                  : [],
                contestantVotes:
                  raw.contestantVotes && typeof raw.contestantVotes === 'object'
                    ? (raw.contestantVotes as Record<string, number>)
                    : {},
                winnerUid: typeof raw.winnerUid === 'string' ? raw.winnerUid : undefined,
                winnerName: typeof raw.winnerName === 'string' ? raw.winnerName : undefined,
                createdAtMs: Number(raw.createdAtMs || 0),
                completedAtMs:
                  typeof raw.completedAtMs === 'number' ? raw.completedAtMs : undefined,
              } satisfies LiveMusicChallengeSummaryRecord;
            })
            .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        }
        if (requestsSnap) {
          songRequests = requestsSnap.docs
            .map((d) => d.data() as LiveSongRequestRecord)
            .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        }
      } catch {
        // non-fatal, fall through to API fallback
      }

      if (comments.length === 0) {
        try {
          const res = await fetch(
            resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(broadcast.id)}/activity`),
            { cache: 'no-store' }
          );
          if (res.ok) {
            const payload = await res.json();
            if (payload?.session) {
              resolvedBroadcast = {
                ...resolvedBroadcast,
                ...(payload.session as Partial<LiveBroadcastSession>),
                status: 'ended',
              };
            }
            if (Array.isArray(payload?.comments) && payload.comments.length > 0) {
              comments = (payload.comments as LiveBroadcastComment[])
                .slice()
                .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
            }
          }
        } catch {
          // ignore
        }
      }

      const enrichedBroadcast: LiveBroadcastSession = {
        ...resolvedBroadcast,
        commentsCount: Math.max(Number(resolvedBroadcast.commentsCount || 0), comments.length),
        challengesCount: Math.max(
          Number(resolvedBroadcast.challengesCount || 0),
          challenges.length
        ),
        guestsCount: Math.max(Number(resolvedBroadcast.guestsCount || 0), guests.length),
        songRequestsCount: Math.max(
          Number(resolvedBroadcast.songRequestsCount || 0),
          songRequests.length
        ),
      };

      setInactiveLiveBroadcasts((prev) =>
        prev.map((item) => (item.id === enrichedBroadcast.id ? enrichedBroadcast : item))
      );

      return {
        broadcast: enrichedBroadcast,
        comments,
        viewers,
        guests,
        challenges,
        songRequests,
      };
    },
    []
  );

  const reportLiveBroadcast = useCallback(
    async (input: {
      broadcastId: string;
      reason: string;
      details?: string;
      commentId?: string;
      commentText?: string;
    }): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }
      const bcast =
        activeLiveBroadcastRef.current?.id === input.broadcastId
          ? activeLiveBroadcastRef.current
          : liveBroadcasts.find((b) => b.id === input.broadcastId);
      const reportId = sanitizeId(`brep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      try {
        await setDoc(doc(db, 'broadcastReports', reportId), {
          id: reportId,
          broadcastId: sanitizeId(input.broadcastId),
          ...(bcast?.title ? { broadcastTitle: bcast.title.slice(0, 140) } : {}),
          ...(bcast?.artistId ? { artistId: sanitizeId(bcast.artistId) } : {}),
          ...(bcast?.artistName ? { artistName: bcast.artistName.slice(0, 120) } : {}),
          ...(input.commentId ? { commentId: sanitizeId(input.commentId) } : {}),
          ...(input.commentText ? { commentText: input.commentText.slice(0, 480) } : {}),
          reporterId: firebaseUser.uid,
          reporterName: (currentProfile.stageName || currentProfile.displayName).slice(0, 115),
          reason: input.reason.trim().slice(0, 115),
          ...(input.details ? { details: input.details.trim().slice(0, 750) } : {}),
          status: 'open',
          adminAclUids: activeAdminAclUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pushToast('Report submitted to Kamweflex Moderation.', 'success');
        return true;
      } catch {
        pushToast('Unable to submit report right now.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile, liveBroadcasts, activeAdminAclUids, pushToast]
  );

  const updateBroadcastReportStatus = useCallback(
    async (reportId: string, status: BroadcastReportRecord['status']): Promise<boolean> => {
      if (!isAdmin) return false;
      try {
        await updateDoc(doc(db, 'broadcastReports', sanitizeId(reportId)), {
          status,
          updatedAt: serverTimestamp(),
        });
        setBroadcastReports((prev) =>
          prev.map((r) => (r.id === reportId ? { ...r, status } : r))
        );
        pushToast(`Broadcast report marked as ${status}.`, 'success');
        return true;
      } catch {
        pushToast('Unable to update report status.', 'error');
        return false;
      }
    },
    [isAdmin, pushToast]
  );

  const adminSaveGiftCatalogItem = useCallback(
    async (
      item: Partial<GiftCatalogItem> & { name: string; iconEmoji: string; priceCoins: number }
    ): Promise<boolean> => {
      if (!isAdmin) {
        pushToast('Only Administrators can manage the Virtual Gift Catalog.', 'error');
        return false;
      }
      const cleanId = sanitizeId(item.id || `gift_${Date.now()}`);
      const resolvedKey = item.svgKey || resolveGiftVisualKey(cleanId, item.name);
      const cleanGift: GiftCatalogItem = {
        id: cleanId,
        name: item.name.trim().slice(0, 60),
        iconEmoji: (item.iconEmoji || '🎁').trim().slice(0, 16),
        svgKey: resolvedKey,
        category: item.category || 'Popular',
        priceCoins: Math.max(1, Math.round(Number(item.priceCoins || 10))),
        animationStyle: item.animationStyle || 'sparkle',
        enabled: item.enabled !== false,
        description: (item.description || '').trim().slice(0, 200),
        sortOrder: Number(item.sortOrder ?? giftCatalog.length + 1),
      };
      try {
        const headers = await getFirebaseAuthHeaders();
        await fetch(resolveApiUrl('/api/admin/gifts'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify(cleanGift),
        });
        if (firebaseUser && canWriteUserCloudData(firebaseUser)) {
          const existingSnap = await getDoc(doc(db, 'giftCatalog', cleanId)).catch(() => null);
          const nowIso = new Date().toISOString();
          await setDoc(doc(db, 'giftCatalog', cleanId), {
            ...cleanGift,
            createdByUid: existingSnap?.data()?.createdByUid || firebaseUser.uid,
            createdAtIso: existingSnap?.data()?.createdAtIso || nowIso,
            updatedAtIso: nowIso,
            createdAt: existingSnap?.data()?.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setGiftCatalog((prev) => {
          const map = new Map(prev.map((g) => [g.id, g]));
          map.set(cleanId, cleanGift);
          return Array.from(map.values()).sort(
            (a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99) || a.priceCoins - b.priceCoins
          );
        });
        emitWs('platform:event', { kind: 'gift_catalog_updated', gift: cleanGift });
        pushToast(`Saved virtual gift "${cleanGift.iconEmoji} ${cleanGift.name}" (${cleanGift.priceCoins} KM Coins).`, 'success');
        return true;
      } catch {
        pushToast('Failed to save virtual gift item.', 'error');
        return false;
      }
    },
    [isAdmin, giftCatalog.length, firebaseUser, emitWs, pushToast]
  );

  const adminDeleteGiftCatalogItem = useCallback(
    async (giftId: string): Promise<boolean> => {
      if (!isAdmin) return false;
      try {
        const headers = await getFirebaseAuthHeaders();
        await fetch(resolveApiUrl(`/api/admin/gifts/${encodeURIComponent(giftId)}`), {
          method: 'DELETE',
          headers,
        });
        if (firebaseUser && canWriteUserCloudData(firebaseUser)) {
          await deleteDoc(doc(db, 'giftCatalog', giftId)).catch(() => {});
        }
        setGiftCatalog((prev) => prev.filter((g) => g.id !== giftId));
        emitWs('platform:event', { kind: 'gift_catalog_deleted', giftId });
        pushToast('Removed virtual gift from catalog.', 'info');
        return true;
      } catch {
        pushToast('Unable to delete virtual gift right now.', 'error');
        return false;
      }
    },
    [isAdmin, firebaseUser, emitWs, pushToast]
  );

  const adminEndLiveBroadcast = useCallback(
    async (broadcastId: string): Promise<boolean> => {
      if (!isAdmin) return false;
      try {
        markBroadcastEndedLocally(broadcastId);
        const headers = await getFirebaseAuthHeaders();
        await fetch(resolveApiUrl(`/api/live-rooms/broadcasts/${encodeURIComponent(broadcastId)}/end`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
        });
        if (firebaseUser && canWriteUserCloudData(firebaseUser)) {
          await updateDoc(doc(db, 'liveBroadcasts', broadcastId), {
            status: 'ended',
            endedAtMs: getServerNowMs(),
            endedReason: 'ended_by_admin',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        emitWs('live:broadcast-end', { broadcastId, reason: 'ended_by_admin' });
        pushToast('Ended active live broadcast cleanly as Admin.', 'info');
        return true;
      } catch {
        pushToast('Unable to end live broadcast right now.', 'error');
        return false;
      }
    },
    [isAdmin, firebaseUser, emitWs, markBroadcastEndedLocally, getServerNowMs, pushToast]
  );

  const getPremiumDownloadUnlockStatus = useCallback(
    (track: Track): PremiumDownloadUnlockStatus => {
      const isCreatorOrAdmin = Boolean(
        isAdmin || (currentProfile?.uid && currentProfile.uid === track.uploaderId)
      );
      if (!track.isPremium || isCreatorOrAdmin) {
        return {
          requiresUnlock: false,
          unlocked: true,
          percentPlayed: 100,
          remainingPercent: 0,
          targetPercent: 25,
          verifiedPlayedSec: 0,
          durationSec: 0,
        };
      }
      const rec = verifiedPlaybackMap[track.id];
      const paidMilestone = streamCharges[track.id]?.highestMilestonePaid || 0;
      const fallbackDur = parseTrackDurationSeconds(track.duration);
      const dur = rec && rec.durationSec > 0 ? rec.durationSec : fallbackDur;
      const played = rec ? rec.verifiedPlayedSec : 0;
      const rawPct = dur > 0 ? (played / dur) * 100 : 0;
      const unlocked = Boolean(
        rec?.unlocked25 || paidMilestone >= 25 || (dur >= 3 && played >= dur * 0.25)
      );
      const percentPlayed = unlocked
        ? Math.max(25, Math.min(100, Number(rawPct.toFixed(1))))
        : Math.max(0, Math.min(24.9, Number(rawPct.toFixed(1))));
      return {
        requiresUnlock: true,
        unlocked,
        percentPlayed,
        remainingPercent: unlocked ? 0 : Math.max(0.1, Number((25 - percentPlayed).toFixed(1))),
        targetPercent: 25,
        verifiedPlayedSec: Number(played.toFixed(2)),
        durationSec: Number(dur.toFixed(2)),
      };
    },
    [isAdmin, currentProfile?.uid, verifiedPlaybackMap, streamCharges]
  );

  // Download MP3 / MP4 Handler (Enforces intentional download lock, 25% genuine playback gate on Premium, and Master Control #7)
  const downloadTrack = useCallback(
    async (track: Track) => {
      const isVideo = track.mediaType === 'video';
      if (track.status === 'suspended') {
        pushToast(
          `Official Auditor/CEO Suspension Notice: This ${isVideo ? 'video' : 'track'} is suspended and blocked from downloading.`,
          'error'
        );
        return;
      }

      if (downloadLocksRef.current.has(track.id)) {
        return;
      }
      downloadLocksRef.current.add(track.id);
      setDownloadingTrackIds((prev) => ({ ...prev, [track.id]: true }));

      let releasedEarly = false;
      const releaseLockNow = () => {
        if (releasedEarly) return;
        releasedEarly = true;
        downloadLocksRef.current.delete(track.id);
        setDownloadingTrackIds((prev) => {
          if (!prev[track.id]) return prev;
          const next = { ...prev };
          delete next[track.id];
          return next;
        });
      };

      try {
        const preCheckRawUrl = isVideo ? track.videoUrl || track.audioUrl : track.audioUrl;
        let durableDownloadAudioUrl = preCheckRawUrl;
        if (preCheckRawUrl.startsWith('/uploads/')) {
          const reachable = await probeLegacyUploadUrlReachable(preCheckRawUrl);
          if (!reachable) {
            if (track.originalAudioUrl && !track.originalAudioUrl.startsWith('/uploads/')) {
              durableDownloadAudioUrl = track.originalAudioUrl;
            } else {
              pushToast(
                `Earlier upload "${track.title}" needs its file re-saved to permanent cloud storage via "Repair Media" before downloading. 0 KM Coins charged.`,
                'warning'
              );
              return;
            }
          }
        }

        const isCreatorOrAdmin = Boolean(
          isAdmin || (currentProfile?.uid && currentProfile.uid === track.uploaderId)
        );
        let authorizedDlToken = '';
        let verifiedAudioBlob: Blob | null = null;
        const buildAudioDownloadUrl = (token: string) => {
          const preferredCover =
            track.processedCoverUrl && !track.processedCoverUrl.startsWith('/uploads/')
              ? track.processedCoverUrl
              : track.originalCoverUrl && !track.originalCoverUrl.startsWith('/uploads/')
              ? track.originalCoverUrl
              : track.coverUrl || '';
          const preferredAudio =
            track.processedAudioUrl && !track.processedAudioUrl.startsWith('/uploads/')
              ? track.processedAudioUrl
              : track.originalAudioUrl && !track.originalAudioUrl.startsWith('/uploads/')
              ? track.originalAudioUrl
              : durableDownloadAudioUrl || track.audioUrl || '';
          const tokenSuffix = token ? `&dlToken=${encodeURIComponent(token)}` : '';
          return resolveApiUrl(
            `/api/audio/${encodeURIComponent(track.id)}/download?title=${encodeURIComponent(
              track.title
            )}&artist=${encodeURIComponent(track.artistName)}&audioUrl=${encodeURIComponent(
              preferredAudio
            )}&coverUrl=${encodeURIComponent(preferredCover)}${tokenSuffix}`
          );
        };
        const prepareAndValidateAudioDownload = async (token: string): Promise<boolean> => {
          try {
            const response = await fetch(buildAudioDownloadUrl(token), {
              method: 'GET',
              credentials: 'same-origin',
              cache: 'no-store',
            });
            if (!response.ok) {
              const errorJson = await response.json().catch(() => ({}));
              pushToast(
                errorJson?.error || `The original MP3 could not be retrieved (HTTP ${response.status}). No download was saved.`,
                'error'
              );
              return false;
            }
            const contentType = String(response.headers.get('content-type') || '').toLowerCase();
            const blob = await response.blob();
            if (!contentType.startsWith('audio/') || blob.size < 64 * 1024) {
              pushToast(
                'Kamweflex blocked an incomplete or invalid audio response. The original MP3 must be restored with Repair Media before downloading.',
                'error'
              );
              return false;
            }
            const head = new Uint8Array(await blob.slice(0, 3).arrayBuffer());
            const hasId3 = head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33;
            const hasMpegFrame = head[0] === 0xff && (head[1] & 0xe0) === 0xe0;
            if (!hasId3 && !hasMpegFrame) {
              pushToast('The downloaded response is not a valid MP3 audio file. No file was saved.', 'error');
              return false;
            }
            verifiedAudioBlob = blob;
            return true;
          } catch {
            pushToast('Unable to retrieve the original MP3 right now. Please try again.', 'error');
            return false;
          }
        };

        if (track.isPremium && !isCreatorOrAdmin) {
          const dlFee = Math.max(
            1,
            Number(
              (isVideo ? coinEconomy.videoDownloadChargeCoins : coinEconomy.downloadChargeCoins) ||
                (isVideo ? 150 : 100)
            )
          );
          const ownerShare = Math.min(
            dlFee,
            Math.max(
              0,
              Number(
                (isVideo
                  ? coinEconomy.videoDownloadArtistShareCoins
                  : coinEconomy.downloadArtistShareCoins) ?? (isVideo ? 60 : 40)
              )
            )
          );
          const adminShare = Math.max(0, Number((dlFee - ownerShare).toFixed(2)));
          const dlFeeNaira = coinsToNaira(dlFee, coinEconomy.nairaPerCoin);
          const dlFeeLabel = formatNairaFromCoins(dlFee, coinEconomy.nairaPerCoin);

          if (!firebaseUser || !currentProfile) {
            pushToast(
              `Sign in to preview and download "${track.title}".`,
              'warning'
            );
            setShowAuthModal(true);
            return;
          }

          const unlockStatus = getPremiumDownloadUnlockStatus(track);
          if (!unlockStatus.unlocked) {
            pushToast(
              `Listen to or watch a preview of "${track.title}" first to unlock download.`,
              'warning'
            );
            return;
          }

          // Flush any pending local playback heartbeat before requesting server download authorization
          const watch = isVideo ? videoActiveWatchRef.current : audioActiveWatchRef.current;
          if (watch.trackId === track.id && watch.unsyncedDeltaSec > 0) {
            const rec = verifiedPlaybackMapRef.current[track.id];
            const flushDur = rec?.durationSec || parseTrackDurationSeconds(track.duration);
            if (flushDur >= 3) {
              const delta = Math.min(10, watch.unsyncedDeltaSec);
              watch.unsyncedDeltaSec = Math.max(0, watch.unsyncedDeltaSec - delta);
              await flushVerifiedPlaybackToServer(track.id, delta, flushDur, playbackRate || 1);
            }
          }

          // Verify genuine playback server-side BEFORE running KM Coin transaction
          try {
            const authHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
            const authRes = await fetch(
              resolveApiUrl(`/api/tracks/${encodeURIComponent(track.id)}/authorize-download`),
              {
                method: 'POST',
                headers: authHeaders,
                body: JSON.stringify({ isPremium: Boolean(track.isPremium) }),
              }
            );
            const authJson = (await authRes.json().catch(() => ({}))) as {
              ok?: boolean;
              authorized?: boolean;
              dlToken?: string;
              error?: string;
              message?: string;
              percentPlayed?: number;
            };
            if (!authRes.ok || !authJson?.authorized) {
              pushToast(
                authJson?.message ||
                  `Listen to or watch "${track.title}" longer before downloading.`,
                'warning'
              );
              return;
            }
            authorizedDlToken = String(authJson.dlToken || '');

            // Fetch and validate the real MP3 before charging any KM Coins.
            if (!isVideo && !(await prepareAndValidateAudioDownload(authorizedDlToken))) return;
          } catch {
            pushToast('Unable to verify playback eligibility right now — 0 KM Coins deducted.', 'error');
            return;
          }

          const uid = currentProfile.uid;
          const txId = sanitizeId(`tx_dl_${uid.slice(0, 12)}_${Date.now()}`);
          const adminTarget = users.find(
            (u) => u.role === 'admin' && u.status === 'active' && u.uid !== uid && u.uid !== track.uploaderId
          );

          try {
            let nextBalance = currentProfile.kmCoins;
            await runTransaction(db, async (tx) => {
              const payerRef = doc(db, 'users', uid);
              const uploaderRef = doc(db, 'users', track.uploaderId);
              const trackRef = doc(db, 'tracks', track.id);
              const [payerSnap, uploaderSnap, trackSnap] = await Promise.all([
                tx.get(payerRef),
                tx.get(uploaderRef),
                tx.get(trackRef),
              ]);

              if (!payerSnap.exists()) throw new Error('PROFILE_MISSING');
              const srvCoins = Number(payerSnap.data()?.kmCoins || 0);
              if (srvCoins < dlFee) {
                throw new Error(`INSUFFICIENT_DL:${srvCoins}`);
              }

              let adminSnap = null;
              const adminRef = adminTarget ? doc(db, 'users', adminTarget.uid) : null;
              if (adminRef && adminShare > 0) {
                adminSnap = await tx.get(adminRef);
              }

              nextBalance = Number((srvCoins - dlFee).toFixed(2));
              const payerPrevNW = Math.max(0, Number(payerSnap.data()?.nonWithdrawableCoins || 0));
              const spentNW = Math.min(payerPrevNW, dlFee);
              const payerNextNW = Number(
                Math.min(nextBalance, Math.max(0, payerPrevNW - spentNW)).toFixed(2)
              );
              const nwFraction = dlFee > 0 ? spentNW / dlFee : 0;

              tx.update(payerRef, {
                kmCoins: nextBalance,
                ...(payerPrevNW > 0 || payerNextNW > 0 ? { nonWithdrawableCoins: payerNextNW } : {}),
                lastWalletTxId: txId,
                updatedAt: serverTimestamp(),
              });

              if (uploaderSnap.exists() && uploaderSnap.data()?.status === 'active' && ownerShare > 0) {
                const upCoins = Number(uploaderSnap.data()?.kmCoins || 0);
                const upPrevNW = Math.max(0, Number(uploaderSnap.data()?.nonWithdrawableCoins || 0));
                const carriedArtistNW = Number((ownerShare * nwFraction).toFixed(2));
                tx.update(uploaderRef, {
                  kmCoins: Number((upCoins + ownerShare).toFixed(2)),
                  ...(carriedArtistNW > 0
                    ? { nonWithdrawableCoins: Number((upPrevNW + carriedArtistNW).toFixed(2)) }
                    : {}),
                  updatedAt: serverTimestamp(),
                });
              }

              if (adminRef && adminSnap && adminSnap.exists() && adminSnap.data()?.status === 'active' && adminShare > 0) {
                const admCoins = Number(adminSnap.data()?.kmCoins || 0);
                tx.update(adminRef, {
                  kmCoins: Number((admCoins + adminShare).toFixed(2)),
                  updatedAt: serverTimestamp(),
                });
              }

              if (trackSnap.exists()) {
                const curDl = Number(trackSnap.data()?.downloads || 0);
                const curEarned = Number(trackSnap.data()?.kmCoinsEarned || 0);
                tx.update(trackRef, {
                  downloads: curDl + 1,
                  kmCoinsEarned: Number((curEarned + ownerShare).toFixed(2)),
                  updatedAt: serverTimestamp(),
                });
              }

              tx.set(doc(db, 'transactions', txId), {
                id: txId,
                userId: uid,
                userName: (currentProfile.stageName || currentProfile.displayName).slice(0, 130),
                type: 'download_charge',
                amountCoins: dlFee,
                amountNaira: dlFeeNaira,
                amountLocal: dlFeeNaira,
                currencyCode: 'NGN',
                exchangeRateToNgn: 1,
                exchangeRateCapturedAtMs: Date.now(),
                status: 'completed',
                reference: `KFX_DL_${Date.now()}`.slice(0, 140),
                trackId: track.id,
                recipientId: track.uploaderId,
                payoutDestination: `Premium ${isVideo ? 'Video' : 'MP3'} Download (${ownerShare} to Artist • ${adminShare} to Admin)`.slice(0, 230),
                adminAclUids: activeAdminAclUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            });

            setCurrentProfile((prev) =>
              prev
                ? {
                    ...prev,
                    kmCoins: nextBalance,
                    ...(typeof prev.nonWithdrawableCoins === 'number'
                      ? {
                          nonWithdrawableCoins: Number(
                            Math.min(nextBalance, Math.max(0, prev.nonWithdrawableCoins - dlFee)).toFixed(2)
                          ),
                        }
                      : {}),
                  }
                : prev
            );
            pushToast(
              `Premium ${isVideo ? 'Video' : 'MP3'} Unlocked! ${dlFee} KM Coins (${dlFeeLabel}) charged — starting download...`,
              'success'
            );
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.startsWith('INSUFFICIENT_DL:')) {
              const avail = msg.split(':')[1] || '0';
              setShowWalletModal(true);
              pushToast(
                `Insufficient KM Coins (${avail} available, ${dlFee} KM Coins required to download "${track.title}"). 0 KM Coins deducted.`,
                'error'
              );
            } else {
              pushToast('Download payment failed — 0 KM Coins deducted.', 'error');
            }
            return;
          }
        } else {
          if (!firebaseUser && !masterControls.allowFreeGuestDownload) {
            pushToast(
              'Free Guest Downloads are currently disabled by Admin. Please Sign In to download.',
              'warning'
            );
            setShowAuthModal(true);
            return;
          }
          if (track.isPremium && firebaseUser) {
            try {
              const authHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
              const authRes = await fetch(
                resolveApiUrl(`/api/tracks/${encodeURIComponent(track.id)}/authorize-download`),
                {
                  method: 'POST',
                  headers: authHeaders,
                  body: JSON.stringify({ isPremium: Boolean(track.isPremium) }),
                }
              );
              const authJson = (await authRes.json().catch(() => ({}))) as { dlToken?: string };
              if (authJson?.dlToken) authorizedDlToken = String(authJson.dlToken);
            } catch {
              // owner/admin token request non-fatal fallback
            }
          }
          // Free and creator downloads are also validated before being counted.
          if (!isVideo && !(await prepareAndValidateAudioDownload(authorizedDlToken))) return;
          pushToast(
            `Downloading "${track.title}" (${isVideo ? 'HD MP4 Video' : '320kbps Verified'})...`,
            'success'
          );
          if (canWriteUserCloudData(firebaseUser) && cloudTracks.some((t) => t.id === track.id)) {
            await updateDoc(doc(db, 'tracks', track.id), {
              downloads: increment(1),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }

        const dlTokenSuffix = authorizedDlToken
          ? `&dlToken=${encodeURIComponent(authorizedDlToken)}`
          : '';
        let dlUrl: string;
        if (!isVideo) {
          // The actual MP3 bytes were fetched and validated before any payment/count update.
          dlUrl = buildAudioDownloadUrl(authorizedDlToken);
        } else {
          const resolvedMediaUrl = await resolvePlayableMediaUrl(durableDownloadAudioUrl, track.storagePath);
          dlUrl =
            resolvedMediaUrl.startsWith('/api/audio/') || resolvedMediaUrl.startsWith('/api/media/')
              ? resolveApiUrl(
                  `${resolvedMediaUrl}${resolvedMediaUrl.includes('?') ? '&' : '?'}download=1&trackId=${encodeURIComponent(
                    track.id
                  )}&title=${encodeURIComponent(`${track.artistName} - ${track.title}`)}${dlTokenSuffix}`
                )
              : resolvedMediaUrl;
        }

        setDownloadedTrackIds((prev) => {
          const next = prev.includes(track.id) ? prev : [track.id, ...prev].slice(0, 200);
          if (typeof window !== 'undefined') {
            try {
              window.localStorage.setItem('kfx_downloaded_track_ids_v1', JSON.stringify(next));
            } catch {
              // ignore storage errors
            }
          }
          return next;
        });

        const anchor = document.createElement('a');
        const preparedBlobUrl = verifiedAudioBlob ? URL.createObjectURL(verifiedAudioBlob) : '';
        anchor.href = preparedBlobUrl || dlUrl;
        anchor.download = `${track.artistName} - ${track.title} (Kamweflex.com).${isVideo ? 'mp4' : 'mp3'}`;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        if (preparedBlobUrl) window.setTimeout(() => URL.revokeObjectURL(preparedBlobUrl), 60_000);
      } finally {
        window.setTimeout(releaseLockNow, 900);
      }
    },
    [
      isAdmin,
      currentProfile,
      firebaseUser,
      coinEconomy.downloadChargeCoins,
      coinEconomy.downloadArtistShareCoins,
      coinEconomy.videoDownloadChargeCoins,
      coinEconomy.videoDownloadArtistShareCoins,
      coinEconomy.nairaPerCoin,
      activeAdminAclUids,
      users,
      masterControls.allowFreeGuestDownload,
      cloudTracks,
      playbackRate,
      getPremiumDownloadUnlockStatus,
      flushVerifiedPlaybackToServer,
      pushToast,
    ]
  );

  // Favorite Track Toggle
  const toggleFavorite = useCallback(
    async (track: Track) => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return;
      }
      const uid = currentProfile.uid;
      const favRef = doc(db, 'users', uid, 'favorites', track.id);
      const isFav = favoriteIds.has(track.id);

      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (isFav) next.delete(track.id);
        else next.add(track.id);
        return next;
      });

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          if (isFav) {
            await deleteDoc(favRef);
          } else {
            await setDoc(favRef, {
              uid,
              trackId: track.id,
              createdAt: serverTimestamp(),
            });
          }
          await updateDoc(doc(db, 'users', uid), {
            favoritesCount: Math.max(0, (currentProfile.favoritesCount || 0) + (isFav ? -1 : 1)),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Favorite sync notice:', err);
        }
      }
      pushToast(isFav ? 'Removed from saved favorites.' : 'Saved to your favorites!', 'info');
    },
    [firebaseUser, currentProfile, favoriteIds, pushToast]
  );

  // User Flag / Report Song
  const flagTrack = useCallback(
    async (track: Track) => {
      if (!firebaseUser) {
        setShowAuthModal(true);
        return;
      }
      if (canWriteUserCloudData(firebaseUser) && cloudTracks.some((t) => t.id === track.id)) {
        await updateDoc(doc(db, 'tracks', track.id), {
          flagged: true,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      await dispatchAdminAlert({
        type: 'flag',
        title: `🚩 Track Flagged for Moderation: "${track.title}"`,
        body: `User "${currentProfile?.displayName || 'Listener'}" reported "${track.title}" by ${track.artistName} for Auditor/CEO inspection.`,
        trackBadge: `Track: ${track.title}`,
        uploaderName: track.uploaderName,
        targetTab: AdminSectionTab.MUSIC_MODERATION_SUSPENSION,
        relatedTrackId: track.id,
      });
      pushToast('Track reported to Kamweflex Moderation & Suspension Panel.', 'warning');
    },
    [firebaseUser, cloudTracks, currentProfile, dispatchAdminAlert, pushToast]
  );

  // Upload New Audio Track or Music Video (Enforces Free/Paid/Disabled Standard Upload Policy & Audio/Video Premium Upload Fees)
  const uploadNewTrack = useCallback(
    async (input: {
      title: string;
      artistName: string;
      featuring: string;
      producer?: string;
      album?: string;
      releaseType?: 'single' | 'album' | 'ep';
      releaseDate?: string;
      copyrightLine?: string;
      composer?: string;
      explicitContent?: boolean;
      officialIsrc?: string;
      officialUpc?: string;
      genre: string;
      year: string;
      duration: string;
      description: string;
      lyrics: string;
      mediaType?: TrackMediaType;
      audioUrl: string;
      videoUrl?: string;
      canvasVideoUrl?: string;
      coverUrl: string;
      originalCoverUrl?: string;
      processedCoverUrl?: string;
      coverArtProcessed?: boolean;
      watermarkEnabled?: boolean;
      watermarkPosition?: WatermarkPosition;
      watermarkSize?: number;
      watermarkOpacity?: number;
      processingStatus?: Track['processingStatus'];
      skipAutoWatermark?: boolean;
      storagePath?: string;
      coverStoragePath?: string;
      fileName?: string;
      contentType?: string;
      sizeBytes?: number;
      coverFileName?: string;
      coverContentType?: string;
      coverSizeBytes?: number;
      isPremium?: boolean;
      idempotencyTrackId?: string;
      autoDistribute?: boolean;
      onError?: (message: string) => void;
    }): Promise<boolean> => {
      const failWith = (msg: string, variant: 'error' | 'warning' = 'error') => {
        input.onError?.(msg);
        pushToast(msg, variant);
        return false;
      };

      if (!firebaseUser) {
        setShowAuthModal(true);
        return false;
      }

      if (!canWriteUserCloudData(firebaseUser)) {
        return failWith(
          'Your account session must be verified to publish releases permanently. Please sign in again and retry.'
        );
      }

      const authUid = firebaseUser.uid;
      await firebaseUser.getIdToken(false).catch(() => {});

      const isVerifiedSuper = Boolean(
        firebaseUser.emailVerified === true &&
          firebaseUser.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()
      );
      const isUnverifiedSuperEmail = Boolean(
        !firebaseUser.emailVerified &&
          firebaseUser.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()
      );

      // Always verify authoritative user document on the server before track creation
      // because Firestore security rules evaluate exists(/users/{uid}) and role/status/slots on the server.
      const userRef = doc(db, 'users', authUid);
      let serverUserSnap = await getDocFromServer(userRef).catch(() => null);

      if (serverUserSnap && !serverUserSnap.exists()) {
        const safeBootstrapName =
          (
            currentProfile?.displayName ||
            firebaseUser.displayName ||
            firebaseUser.email?.split('@')[0] ||
            'Kamweflex Creator'
          )
            .trim()
            .slice(0, 100) || 'Kamweflex Creator';
        const bootstrapRole: UserRole = isVerifiedSuper
          ? 'admin'
          : currentProfile?.role === 'artist'
          ? 'artist'
          : 'listener';
        const bootstrapProfile: UserPublicProfile = {
          uid: authUid,
          displayName: safeBootstrapName,
          stageName: (currentProfile?.stageName || safeBootstrapName).slice(0, 100),
          avatarUrl: (currentProfile?.avatarUrl || firebaseUser.photoURL || '').slice(0, 4800),
          bio: (currentProfile?.bio || `Official Kamweflex profile for ${safeBootstrapName}.`).slice(0, 950),
          country: (currentProfile?.country || 'Nigeria').slice(0, 75),
          genre: (currentProfile?.genre || 'Afrobeats').slice(0, 75),
          role: bootstrapRole,
          status: 'active',
          artistVerified: isVerifiedSuper,
          artistActivationStatus: isVerifiedSuper
            ? 'approved'
            : bootstrapRole === 'artist'
            ? 'approved'
            : 'none',
          kmCoins: 0,
          favoritesCount: 0,
          tracksCount: 0,
          rank: 100,
          adminAclUids: [],
        };
        try {
          await setDoc(userRef, {
            ...bootstrapProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setCurrentProfile(bootstrapProfile);
          persistCachedUserProfile(bootstrapProfile);
          serverUserSnap = await getDocFromServer(userRef).catch(() => null);
        } catch (bootstrapErr) {
          logFirestoreListenerWarning(bootstrapErr, OperationType.CREATE, `users/${authUid}`);
        }
      }

      const serverProfile: UserPublicProfile | null =
        serverUserSnap && serverUserSnap.exists()
          ? (serverUserSnap.data() as UserPublicProfile)
          : currentProfile;

      if (!serverProfile) {
        return failWith(
          'Your Kamweflex account profile is still syncing with cloud servers. Please wait 2 seconds and click Retry Now.'
        );
      }

      if (serverUserSnap && serverUserSnap.exists()) {
        setCurrentProfile(serverProfile);
        persistCachedUserProfile(serverProfile);
      }

      const isServerAdmin = Boolean(
        isVerifiedSuper ||
          myAdminRecord ||
          (serverProfile.status === 'active' &&
            (serverProfile.role === 'admin' ||
              (serverProfile.assignedAdminScopes && serverProfile.assignedAdminScopes.length > 0)))
      );

      if (isUnverifiedSuperEmail && !isServerAdmin) {
        return failWith(
          `Your Super Admin email (${firebaseUser.email}) is signed in without email verification in this session, so cloud rules block admin publishing. Open your inbox verification link or sign in with "Continue with Kamweflex One-Tap", then click Retry Now.`
        );
      }

      const mediaType: TrackMediaType = input.mediaType === 'video' ? 'video' : 'audio';
      const isVideo = mediaType === 'video';

      const freePremSlots = Math.max(
        0,
        Math.floor(Number(serverProfile.freePremiumUploadSlots || 0))
      );
      const hasUploadPrivilege =
        isServerAdmin ||
        serverProfile.role === 'artist' ||
        Boolean(serverProfile.freeUploadAllowed) ||
        Boolean(serverProfile.freePremiumUpload) ||
        freePremSlots > 0;
      const hasFreeStandardExemption =
        isServerAdmin ||
        Boolean(serverProfile.freeUploadAllowed) ||
        Boolean(serverProfile.freePremiumUpload);
      const hasFreePremiumPrivilege =
        isServerAdmin || Boolean(serverProfile.freePremiumUpload);

      if (!hasUploadPrivilege) {
        return failWith(
          `Listeners cannot upload ${isVideo ? 'music videos' : 'music'} unless granted Free Upload access by Admin or upgraded to Artist level!`,
          'warning'
        );
      }
      if (
        !isServerAdmin &&
        !masterControls.allowArtistMusicUpload &&
        !serverProfile.freeUploadAllowed &&
        !serverProfile.freePremiumUpload &&
        freePremSlots <= 0
      ) {
        return failWith('Creator Uploads are temporarily paused by Admin Master Controls.');
      }
      if (serverProfile.status !== 'active') {
        return failWith('Your account is suspended and cannot upload releases.');
      }

      // If a Listener only has Free Premium Upload Slots (no Artist role / freeUploadAllowed),
      // Firestore rules require decrementing freePremiumUploadSlots atomically.
      const mustUseFreePremSlot =
        !isServerAdmin &&
        serverProfile.role === 'listener' &&
        !serverProfile.freeUploadAllowed &&
        !serverProfile.freePremiumUpload &&
        freePremSlots > 0;
      const wantPremium = mustUseFreePremSlot ? true : Boolean(input.isPremium);
      const usingFreePremSlot =
        !isServerAdmin && wantPremium && !hasFreePremiumPrivilege && freePremSlots > 0;
      const freePolicy: FreeUploadPolicyMode = coinEconomy.freeUploadMode || 'free';

      // Standard (Non-Premium) Upload Policy Check ('free' | 'paid' | 'disabled')
      if (!wantPremium && freePolicy === 'disabled' && !hasFreeStandardExemption) {
        return failWith(
          'Standard Free Uploads are currently disabled by Kamweflex Admin. Please select Premium Release to publish, or contact Admin for Free Upload exemption.'
        );
      }

      const standardFee = Math.max(
        0,
        Number(
          (isVideo ? coinEconomy.standardVideoUploadFeeCoins : coinEconomy.standardUploadFeeCoins) ??
            (isVideo ? 300 : 200)
        )
      );
      const premiumFee = Math.max(
        0,
        Number(
          (isVideo ? coinEconomy.premiumVideoUploadFeeCoins : coinEconomy.premiumUploadFeeCoins) ??
            (isVideo ? 2500 : 2000)
        )
      );

      let requiredUploadFee = 0;
      let uploadTxType: 'premium_upload' | 'standard_upload' = 'premium_upload';

      if (wantPremium) {
        requiredUploadFee = hasFreePremiumPrivilege || usingFreePremSlot ? 0 : premiumFee;
        uploadTxType = 'premium_upload';
      } else if (freePolicy === 'paid' && !hasFreeStandardExemption) {
        requiredUploadFee = standardFee;
        uploadTxType = 'standard_upload';
      }

      const requiredFeeNaira = coinsToNaira(requiredUploadFee, coinEconomy.nairaPerCoin);
      const requiredFeeLabel = formatNairaFromCoins(requiredUploadFee, coinEconomy.nairaPerCoin);

      if (requiredUploadFee > 0 && (serverProfile.kmCoins || 0) < requiredUploadFee) {
        setShowWalletModal(true);
        return failWith(
          `${wantPremium ? 'Premium' : 'Paid Standard'} ${isVideo ? 'Video' : 'Music'} Upload requires ${requiredUploadFee.toLocaleString()} KM Coins (${requiredFeeLabel}), and your wallet has ${(
            serverProfile.kmCoins || 0
          ).toLocaleString()} KM Coins. Top up your KFX Wallet to proceed.`
        );
      }

      const cleanTitle = input.title.trim().slice(0, 175);
      if (!cleanTitle) {
        return failWith(`Please enter a ${isVideo ? 'video' : 'song'} title.`, 'warning');
      }

      const id =
        input.idempotencyTrackId && sanitizeId(input.idempotencyTrackId).length >= 8
          ? sanitizeId(input.idempotencyTrackId)
          : `track_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const initialStatus: TrackStatus = 'approved';
      const resolvedVideoUrl = isVideo ? (input.videoUrl || input.audioUrl).slice(0, 1450) : '';
      const rawCanvasVideoUrl = !isVideo ? (input.canvasVideoUrl || '').trim().slice(0, 1450) : '';
      const resolvedCanvasVideoUrl =
        rawCanvasVideoUrl && !rawCanvasVideoUrl.startsWith('blob:') ? rawCanvasVideoUrl : '';
      const resolvedAudioUrl = (isVideo ? input.audioUrl || resolvedVideoUrl : input.audioUrl).slice(
        0,
        1450
      );

      if (!resolvedAudioUrl || resolvedAudioUrl.startsWith('blob:')) {
        return failWith(
          'Media upload URL is invalid or incomplete. Please wait for permanent cloud upload to finish and retry.'
        );
      }

      // Idempotent duplicate-prevention check: if caller is retrying after a partial network interruption
      // and the server already persisted this exact track document for this user, recover cleanly without double-charging!
      if (input.idempotencyTrackId) {
        try {
          const existingServerTrack = await getDocFromServer(doc(db, 'tracks', id)).catch(() => null);
          if (existingServerTrack && existingServerTrack.exists()) {
            const existingData = existingServerTrack.data() as Track;
            if (existingData.uploaderId === authUid) {
              // A previous interrupted attempt may have saved the audio release before its
              // optional Canvas upload finished. Never report a retry as complete until the
              // newly uploaded Canvas URL is attached to the existing release and verified.
              let recoveredData = existingData;
              if (
                resolvedCanvasVideoUrl &&
                String(existingData.canvasVideoUrl || '').trim() !== resolvedCanvasVideoUrl
              ) {
                try {
                  await updateDoc(doc(db, 'tracks', id), {
                    canvasVideoUrl: resolvedCanvasVideoUrl,
                    updatedAt: serverTimestamp(),
                  });
                  const verifiedCanvasTrack = await getDocFromServer(doc(db, 'tracks', id));
                  if (
                    !verifiedCanvasTrack.exists() ||
                    String(verifiedCanvasTrack.data().canvasVideoUrl || '').trim() !== resolvedCanvasVideoUrl
                  ) {
                    return failWith(
                      'The Canvas video uploaded, but Kamweflex could not confirm its attachment to this release. Your files are preserved; please retry.'
                    );
                  }
                  recoveredData = verifiedCanvasTrack.data() as Track;
                } catch {
                  return failWith(
                    'The music release is saved, but its Canvas video could not be attached yet. Your uploaded files are preserved; please retry.'
                  );
                }
              }

              const recoveredTrack = { ...recoveredData, id } as Track;
              setCloudTracks((prev) => {
                const updated = [recoveredTrack, ...prev.filter((t) => t.id !== id)];
                persistCachedApprovedTracks(updated.filter((t) => t.status === 'approved'));
                return updated;
              });
              setShowUploadModal(false);
              pushToast(
                resolvedCanvasVideoUrl
                  ? `"${recoveredTrack.title}" and its Canvas video are saved on Kamweflex cloud without duplicate charges.`
                  : `"${recoveredTrack.title}" was already saved on Kamweflex cloud! Catalog synced safely without duplicate charges.`,
                'success'
              );
              return true;
            }
          }
        } catch {
          // Proceed normally if initial existence probe is offline
        }
      }

      const cleanStoragePath = (input.storagePath || '').trim().slice(0, 1450);
      const cleanUploaderName =
        (
          serverProfile.stageName ||
          serverProfile.displayName ||
          firebaseUser.displayName ||
          'Kamweflex Creator'
        )
          .trim()
          .slice(0, 130) || 'Kamweflex Creator';
      const cleanArtistName =
        input.artistName.trim().slice(0, 135) || cleanUploaderName || 'Kamweflex Artist';
      const rawYear = (input.year || '2026').trim().slice(0, 8);
      const cleanYear = rawYear.length >= 4 ? rawYear : '2026';
      const cleanDuration = (input.duration || '3:30').trim().slice(0, 12) || '3:30';
      const cleanGenre = input.genre.trim().slice(0, 75) || 'Afrobeats';
      const cleanRank = Math.min(
        10000,
        Math.max(0, tracks.filter((t) => !t.id.startsWith('seed-')).length + 1)
      );

      let effectiveCoverUrl = input.coverUrl.slice(0, 4800);
      const effectiveOriginalCoverUrl = (input.originalCoverUrl || input.coverUrl).slice(0, 4800);
      let effectiveProcessedCoverUrl = input.processedCoverUrl
        ? input.processedCoverUrl.slice(0, 4800)
        : '';
      let effectiveCoverStoragePath = (input.coverStoragePath || '').trim().slice(0, 1450);
      let effectiveCoverFileName = input.coverFileName?.trim().slice(0, 250);
      let effectiveCoverContentType = input.coverContentType?.trim().slice(0, 115);
      let effectiveCoverSizeBytes = input.coverSizeBytes;
      let effectiveCoverProcessed = Boolean(input.coverArtProcessed);
      let effectiveWatermarkEnabled =
        input.watermarkEnabled !== undefined ? input.watermarkEnabled : true;
      let effectiveWatermarkPos = input.watermarkPosition;
      let effectiveWatermarkSize = input.watermarkSize;
      let effectiveWatermarkOpacity = input.watermarkOpacity;
      let effectiveProcessingStatus: Track['processingStatus'] =
        input.processingStatus || (effectiveCoverProcessed ? 'published' : 'pending_review');

      const coverStudioMod = await import('../services/coverAutoWatermarkService').catch(() => null);
      const studioSettings = coverStudioMod
        ? await coverStudioMod.loadCoverStudioSettings().catch(() => null)
        : null;
      const isStudioAutoMode =
        studioSettings?.processingMode !== 'manual' &&
        studioSettings?.defaultEnabled !== false;
      const shouldAutoWatermarkCover = !input.skipAutoWatermark && isStudioAutoMode;

      if (coverStudioMod && shouldAutoWatermarkCover && !effectiveCoverProcessed && effectiveCoverUrl) {
        try {
          const smartRes = await coverStudioMod.analyzeAndWatermarkImageInBrowser(effectiveCoverUrl, {
            logoUrl: studioSettings?.logoUrl,
            position: studioSettings?.defaultPosition || 'auto',
            scale: studioSettings?.defaultScale || 24,
            opacity: studioSettings?.defaultOpacity ?? 0.86,
            margin: studioSettings?.defaultMargin || 24,
            smartPlacement: studioSettings?.smartPlacementEnabled !== false,
            autoTransparency: studioSettings?.autoTransparency !== false,
            contrastBacking: studioSettings?.contrastBacking !== false,
            enabled: true,
          });
          const uploadedWatermarked = await uploadFileToStorageBucket(
            coverStudioMod.dataUrlToFile(smartRes.dataUrl, `watermarked_${id}.jpg`, 'image/jpeg'),
            'covers'
          );
          if (uploadedWatermarked?.url) {
            effectiveCoverUrl = uploadedWatermarked.url.slice(0, 4800);
            effectiveProcessedCoverUrl = uploadedWatermarked.url.slice(0, 4800);
            effectiveCoverStoragePath = uploadedWatermarked.storagePath.slice(0, 1450);
            effectiveCoverFileName = uploadedWatermarked.fileName.slice(0, 250);
            effectiveCoverContentType = uploadedWatermarked.contentType.slice(0, 115);
            effectiveCoverSizeBytes = uploadedWatermarked.sizeBytes;
            effectiveCoverProcessed = true;
            effectiveWatermarkEnabled = true;
            effectiveWatermarkPos = smartRes.analysis.position;
            effectiveWatermarkSize = studioSettings?.defaultScale || 24;
            effectiveWatermarkOpacity = smartRes.analysis.recommendedOpacity;
            effectiveProcessingStatus =
              studioSettings?.autoPublish !== false ? 'published' : 'ready_to_publish';
          }
        } catch (autoWmErr) {
          console.warn('[CoverStudio] Auto-watermark fallback notice during track registration:', autoWmErr);
        }
      }

      const newTrack: Track = {
        id,
        title: cleanTitle,
        artistName: cleanArtistName,
        featuring: input.featuring.trim().slice(0, 135),
        producer: (input.producer || '').trim().slice(0, 135),
        album: (input.album || '').trim().slice(0, 135),
        ...(input.releaseType ? { releaseType: input.releaseType } : {}),
        ...(input.releaseDate?.trim() ? { releaseDate: input.releaseDate.trim().slice(0, 32) } : {}),
        ...(input.copyrightLine?.trim() ? { copyrightLine: input.copyrightLine.trim().slice(0, 140) } : {}),
        ...(input.composer?.trim() ? { composer: input.composer.trim().slice(0, 140) } : {}),
        ...(input.explicitContent === true ? { explicitContent: true } : {}),
        ...(input.officialIsrc?.trim() ? { officialIsrc: input.officialIsrc.trim().toUpperCase().slice(0, 24) } : {}),
        ...(input.officialUpc?.trim() ? { officialUpc: input.officialUpc.trim().slice(0, 24) } : {}),
        genre: cleanGenre,
        year: cleanYear,
        duration: cleanDuration,
        description: input.description.trim().slice(0, 1900),
        lyrics: input.lyrics.trim().slice(0, 4800),
        mediaType,
        audioUrl: resolvedAudioUrl,
        originalAudioUrl: resolvedAudioUrl,
        ...(isVideo ? { videoUrl: resolvedVideoUrl } : {}),
        ...(resolvedCanvasVideoUrl ? { canvasVideoUrl: resolvedCanvasVideoUrl } : {}),
        coverUrl: effectiveCoverUrl,
        originalCoverUrl: effectiveOriginalCoverUrl,
        ...(effectiveProcessedCoverUrl ? { processedCoverUrl: effectiveProcessedCoverUrl } : {}),
        coverArtProcessed: effectiveCoverProcessed,
        watermarkEnabled: effectiveWatermarkEnabled,
        ...(effectiveWatermarkPos ? { watermarkPosition: effectiveWatermarkPos } : {}),
        ...(typeof effectiveWatermarkSize === 'number'
          ? { watermarkSize: effectiveWatermarkSize }
          : {}),
        ...(typeof effectiveWatermarkOpacity === 'number'
          ? { watermarkOpacity: effectiveWatermarkOpacity }
          : {}),
        processingStatus: effectiveProcessingStatus,
        ...(cleanStoragePath ? { storagePath: cleanStoragePath } : {}),
        ...(effectiveCoverStoragePath ? { coverStoragePath: effectiveCoverStoragePath } : {}),
        ...(input.fileName ? { fileName: input.fileName.trim().slice(0, 250) } : {}),
        ...(input.contentType ? { contentType: input.contentType.trim().slice(0, 115) } : {}),
        ...(typeof input.sizeBytes === 'number' && input.sizeBytes >= 0
          ? { sizeBytes: Math.min(2000000000, Math.round(input.sizeBytes)) }
          : {}),
        ...(effectiveCoverFileName ? { coverFileName: effectiveCoverFileName } : {}),
        ...(effectiveCoverContentType ? { coverContentType: effectiveCoverContentType } : {}),
        ...(typeof effectiveCoverSizeBytes === 'number' && effectiveCoverSizeBytes >= 0
          ? { coverSizeBytes: Math.min(100000000, Math.round(effectiveCoverSizeBytes)) }
          : {}),
        uploaderId: authUid,
        uploaderName: cleanUploaderName,
        status: initialStatus,
        isPremium: wantPremium,
        ...(wantPremium ? { permanentRetention: true } : {}),
        featured: isServerAdmin,
        flagged: false,
        rank: cleanRank,
        streams: 0,
        downloads: 0,
        kmCoinsEarned: 0,
        adminAclUids: activeAdminAclUids,
      };

      try {
        if (requiredUploadFee > 0) {
          const txPrefix = uploadTxType === 'premium_upload' ? 'tx_prm_up' : 'tx_std_up';
          const txId = sanitizeId(`${txPrefix}_${authUid.slice(0, 12)}_${Date.now()}`);
          const adminTarget = users.find(
            (u) => u.role === 'admin' && u.status === 'active' && u.uid !== authUid
          );
          let nextBalance = serverProfile.kmCoins;

          await runTransaction(db, async (tx) => {
            const txUserSnap = await tx.get(userRef);
            if (!txUserSnap.exists()) throw new Error('USER_NOT_FOUND');
            const srvCoins = Number(txUserSnap.data()?.kmCoins || 0);
            if (srvCoins < requiredUploadFee) {
              throw new Error(`INSUFFICIENT_UPLOAD_FEE:${srvCoins}`);
            }

            let adminSnap = null;
            const adminRef = adminTarget ? doc(db, 'users', adminTarget.uid) : null;
            if (adminRef) {
              adminSnap = await tx.get(adminRef);
            }

            nextBalance = Number((srvCoins - requiredUploadFee).toFixed(2));
            const prevNW = Math.max(0, Number(txUserSnap.data()?.nonWithdrawableCoins || 0));
            const nextNW = Number(
              Math.min(
                nextBalance,
                Math.max(0, prevNW - Math.min(prevNW, requiredUploadFee))
              ).toFixed(2)
            );
            const curTracks = Number(txUserSnap.data()?.tracksCount || 0);
            tx.update(userRef, {
              kmCoins: nextBalance,
              ...(prevNW > 0 || nextNW > 0 ? { nonWithdrawableCoins: nextNW } : {}),
              tracksCount: curTracks + 1,
              lastWalletTxId: txId,
              updatedAt: serverTimestamp(),
            });

            if (adminRef && adminSnap && adminSnap.exists() && adminSnap.data()?.status === 'active') {
              const admCoins = Number(adminSnap.data()?.kmCoins || 0);
              tx.update(adminRef, {
                kmCoins: Number((admCoins + requiredUploadFee).toFixed(2)),
                updatedAt: serverTimestamp(),
              });
            }

            tx.set(doc(db, 'transactions', txId), {
              id: txId,
              userId: authUid,
              userName: newTrack.uploaderName,
              type: uploadTxType,
              amountCoins: requiredUploadFee,
              amountNaira: requiredFeeNaira,
              amountLocal: requiredFeeNaira,
              currencyCode: 'NGN',
              exchangeRateToNgn: 1,
              exchangeRateCapturedAtMs: Date.now(),
              status: 'completed',
              reference: `KFX_UP_${Date.now()}`.slice(0, 140),
              trackId: id,
              payoutDestination: `${wantPremium ? 'Premium' : 'Paid Standard'} ${isVideo ? 'Video' : 'Music'} Upload Fee ("${newTrack.title}")`.slice(
                0,
                230
              ),
              adminAclUids: activeAdminAclUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });

            tx.set(doc(db, 'tracks', id), {
              ...newTrack,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          });

          // Verify server persistence before marking upload successful
          const verifiedSnap = await getDocFromServer(doc(db, 'tracks', id));
          if (!verifiedSnap.exists()) {
            throw new Error('Could not verify track record on Kamweflex cloud database.');
          }

          setCurrentProfile((prev) => (prev ? { ...prev, kmCoins: nextBalance } : prev));
        } else {
          const remainingPremSlots = usingFreePremSlot ? Math.max(0, freePremSlots - 1) : undefined;
          const freeBatch = writeBatch(db);
          freeBatch.set(doc(db, 'tracks', id), {
            ...newTrack,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          freeBatch.update(userRef, {
            tracksCount: increment(1),
            ...(typeof remainingPremSlots === 'number'
              ? { freePremiumUploadSlots: remainingPremSlots }
              : {}),
            updatedAt: serverTimestamp(),
          });

          try {
            await freeBatch.commit();
          } catch (batchErr) {
            // Isolate track creation from non-critical user counter update if no free slot decrement is required
            if (!usingFreePremSlot) {
              await setDoc(doc(db, 'tracks', id), {
                ...newTrack,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              await updateDoc(userRef, {
                tracksCount: increment(1),
                updatedAt: serverTimestamp(),
              }).catch((userUpdErr) => {
                logFirestoreListenerWarning(userUpdErr, OperationType.UPDATE, `users/${authUid}`);
              });
            } else {
              throw batchErr;
            }
          }

          // Verify server persistence before marking upload successful
          const verifiedSnap = await getDocFromServer(doc(db, 'tracks', id));
          if (!verifiedSnap.exists()) {
            throw new Error('Could not verify track record on Kamweflex cloud database.');
          }

          if (typeof remainingPremSlots === 'number') {
            setCurrentProfile((prev) =>
              prev ? { ...prev, freePremiumUploadSlots: remainingPremSlots } : prev
            );
            setCloudUsers((prev) =>
              prev.map((u) =>
                u.uid === authUid
                  ? { ...u, freePremiumUploadSlots: remainingPremSlots }
                  : u
              )
            );
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.startsWith('INSUFFICIENT_UPLOAD_FEE:')) {
          return failWith(
            `Insufficient KM Coins on server (${requiredUploadFee.toLocaleString()} KM Coins / ${requiredFeeLabel} required). 0 KM Coins deducted.`
          );
        }
        logFirestoreListenerWarning(err, OperationType.CREATE, `tracks/${id}`);
        const cleanRegErr = sanitizeKamweflexText(
          err instanceof Error
            ? `Release registration failed for "${newTrack.title}": ${err.message.replace(/\.+$/, '')}. Your uploaded media file & form details are preserved — click Retry Now.`
            : `Release registration failed for "${newTrack.title}". Your uploaded media file & form details are preserved — click Retry Now.`
        );
        return failWith(cleanRegErr);
      }

      const persistedTrack = { ...newTrack, createdAt: Date.now(), updatedAt: Date.now() } as Track;
      setCloudTracks((prev) => {
        const updated = [persistedTrack, ...prev.filter((t) => t.id !== id)];
        persistCachedApprovedTracks(updated.filter((t) => t.status === 'approved'));
        return updated;
      });
      emitWs('platform:event', { kind: 'track_uploaded', track: persistedTrack });

      if (!isServerAdmin) {
        await dispatchAdminAlert({
          type: 'upload',
          title: `${isVideo ? '🎬' : '🎵'} New ${wantPremium ? 'PREMIUM ' : ''}${isVideo ? 'Video' : 'Track'} Published Live: "${newTrack.title}"`,
          body: `Creator "${newTrack.uploaderName}" published ${isVideo ? 'music video' : 'song'} "${newTrack.title}" (${newTrack.genre}${
            requiredUploadFee > 0
              ? ` • Paid ${requiredUploadFee.toLocaleString()} KM Coins (${requiredFeeLabel})`
              : usingFreePremSlot
              ? ` • Used 1 Free Premium Upload Slot (${Math.max(0, freePremSlots - 1)} remaining)`
              : ' • Free Privilege / Free Tier (₦0)'
          }) directly to Kamweflex.`,
          trackBadge: `${isVideo ? 'Video' : 'Track'}: ${newTrack.title}`,
          uploaderName: newTrack.uploaderName,
          targetTab: AdminSectionTab.APPROVAL_MODERATION,
          relatedTrackId: newTrack.id,
        });
      }

      // In Automatic Mode, also run background ID3v2 APIC embedding for audio MP3 releases without blocking UX
      if (isStudioAutoMode && !isVideo && effectiveCoverProcessed) {
        void (async () => {
          try {
            const procHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
            const resp = await fetch(resolveApiUrl('/api/cover-studio/process'), {
              method: 'POST',
              headers: procHeaders,
              body: JSON.stringify({
                trackId: newTrack.id,
                title: newTrack.title,
                artistName: newTrack.artistName,
                album: newTrack.album || `${newTrack.title} - Single`,
                genre: newTrack.genre || 'Afrobeats',
                year: newTrack.year || new Date().getFullYear(),
                mediaType: newTrack.mediaType || 'audio',
                audioUrl: newTrack.audioUrl,
                coverUrl: effectiveCoverUrl,
                watermarkEnabled: false, // cover already smart-watermarked above
                smartPlacement: false,
                autoPublish: true,
              }),
            });
            if (!resp.ok) return;
            const proc = await resp.json();
            if (!proc?.ok) return;
            let taggedAudioUrl =
              !proc.isServerlessRuntime && proc.processedAudioUrl
                ? String(proc.processedAudioUrl)
                : '';
            if (
              typeof proc.processedAudioDataUrl === 'string' &&
              proc.processedAudioDataUrl.startsWith('data:audio/')
            ) {
              const wmMod = coverStudioMod || (await import('../services/coverAutoWatermarkService'));
              const upAudio = await uploadFileToStorageBucket(
                wmMod.dataUrlToFile(proc.processedAudioDataUrl, `master_${newTrack.id}.mp3`, 'audio/mpeg'),
                'tracks'
              ).catch(() => null);
              if (upAudio?.url) {
                taggedAudioUrl = upAudio.url;
              }
            }
            await updateDoc(doc(db, 'tracks', newTrack.id), {
              ...(taggedAudioUrl && !taggedAudioUrl.startsWith('/uploads/')
                ? { processedAudioUrl: taggedAudioUrl.slice(0, 1450) }
                : {}),
              embeddedMetadataVerified: Boolean(proc.verification?.hasFrontCover ?? true),
              ...(proc.verification ? { embeddedVerificationDetails: proc.verification } : {}),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          } catch {
            // Non-fatal background ID3 enrichment
          }
        })();
      }

      // Auto-enroll published/uploaded release into Global 16-DSP Distribution Registry if eligible (requires v2026.1 Agreement)
      if (input.autoDistribute !== false) {
        void (async () => {
          try {
            const distHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
            const resp = await fetch(resolveApiUrl('/api/distribution/submit'), {
              method: 'POST',
              headers: distHeaders,
              body: JSON.stringify({
                trackId: newTrack.id,
                ...(newTrack.officialIsrc ? { officialIsrc: newTrack.officialIsrc } : {}),
                ...(newTrack.officialUpc ? { officialUpc: newTrack.officialUpc } : {}),
              }),
            });
            const json = (await resp.json().catch(() => null)) as {
              ok?: boolean;
              code?: string;
              error?: string;
              deliveryMessage?: string;
              distribution?: TrackDistributionRecord;
            } | null;
            if (!resp.ok || !json?.ok) {
              if (json?.code === 'AGREEMENT_REQUIRED') {
                pushToast(
                  'Track saved on Kamweflex. Accept Distribution Agreement v2026.1 in Artist Studio -> Global Distribution before submitting to external DSPs.',
                  'info'
                );
              }
              return;
            }
            if (json.distribution && canWriteUserCloudData(firebaseUser)) {
              const dist = json.distribution;
              const sanitizedDoc: TrackDistributionRecord = {
                id: dist.id,
                trackId: dist.trackId,
                uploaderId: dist.uploaderId,
                artistName: dist.artistName,
                title: dist.title,
                isrc: dist.isrc,
                upc: dist.upc,
                ...(dist.isrcSource ? { isrcSource: dist.isrcSource } : {}),
                ...(dist.upcSource ? { upcSource: dist.upcSource } : {}),
                ddexXmlUrl: dist.ddexXmlUrl,
                catalogFeedUrl: dist.catalogFeedUrl,
                ...(dist.aggregatorName ? { aggregatorName: dist.aggregatorName } : {}),
                ...(dist.distributorAccountId ? { distributorAccountId: dist.distributorAccountId } : {}),
                ...(dist.distributorRefId ? { distributorRefId: dist.distributorRefId } : {}),
                ...(dist.agreementContractId ? { agreementContractId: dist.agreementContractId } : {}),
                ...(dist.agreementVersion ? { agreementVersion: dist.agreementVersion } : {}),
                ...(dist.approvalStatus ? { approvalStatus: dist.approvalStatus } : {}),
                ...(dist.takedownStatus ? { takedownStatus: dist.takedownStatus } : {}),
                ...(dist.deliveryNote ? { deliveryNote: dist.deliveryNote } : {}),
                overallStatus: dist.overallStatus,
                platforms: dist.platforms,
                adminAclUids: activeAdminAclUids,
              };
              await setDoc(doc(db, 'distributionReleases', newTrack.id), {
                ...sanitizedDoc,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
              setCloudDistributionReleases((prev) => [
                sanitizedDoc,
                ...prev.filter((d) => d.trackId !== newTrack.id),
              ]);
            }
          } catch {
            // Non-blocking background distribution enrollment
          }
        })();
      }

      const wmNote = effectiveCoverProcessed
        ? ` Cover Art Studio auto-embedded watermark (${(effectiveWatermarkPos || 'auto').replace(/_/g, ' ')}).`
        : '';
      setShowUploadModal(false);
      pushToast(
        (isServerAdmin
          ? `"${newTrack.title}" (${isVideo ? 'Music Video' : 'MP3'}) published & permanently verified on Kamweflex (Admin Free)!`
          : usingFreePremSlot
          ? `"${newTrack.title}" published live as 💎 PREMIUM using 1 Free Premium Slot (0 KM Coins charged • ${Math.max(
              0,
              freePremSlots - 1
            )} slot(s) remaining)!`
          : requiredUploadFee > 0
          ? `"${newTrack.title}" published & permanently saved on Kamweflex (${requiredUploadFee.toLocaleString()} KM Coins / ${requiredFeeLabel} deducted)!`
          : `"${newTrack.title}" (${isVideo ? 'Music Video' : 'MP3'}) published & permanently saved on Kamweflex!`) +
          wmNote,
        'success'
      );
      return true;
    },
    [
      firebaseUser,
      currentProfile,
      myAdminRecord,
      masterControls.allowArtistMusicUpload,
      coinEconomy.freeUploadMode,
      coinEconomy.standardUploadFeeCoins,
      coinEconomy.standardVideoUploadFeeCoins,
      coinEconomy.premiumUploadFeeCoins,
      coinEconomy.premiumVideoUploadFeeCoins,
      coinEconomy.nairaPerCoin,
      activeAdminAclUids,
      tracks,
      users,
      emitWs,
      dispatchAdminAlert,
      pushToast,
    ]
  );

  const persistDistributionReleaseDoc = useCallback(
    async (record: TrackDistributionRecord): Promise<void> => {
      if (!firebaseUser || !canWriteUserCloudData(firebaseUser)) return;
      const distRef = doc(db, 'distributionReleases', record.trackId);
      const sanitizedPayload = {
        id: record.id || record.trackId,
        trackId: record.trackId,
        uploaderId: record.uploaderId,
        artistName: String(record.artistName || 'Kamweflex Artist').slice(0, 140),
        title: String(record.title || 'Untitled Release').slice(0, 180),
        isrc: String(record.isrc || '').slice(0, 40),
        upc: String(record.upc || '').slice(0, 32),
        ...(record.isrcSource ? { isrcSource: record.isrcSource } : {}),
        ...(record.upcSource ? { upcSource: record.upcSource } : {}),
        ddexXmlUrl: String(record.ddexXmlUrl || '').slice(0, 1500),
        catalogFeedUrl: String(record.catalogFeedUrl || '').slice(0, 1500),
        ...(record.aggregatorName
          ? { aggregatorName: String(record.aggregatorName).slice(0, 140) }
          : {}),
        ...(record.distributorAccountId ? { distributorAccountId: record.distributorAccountId } : {}),
        ...(record.distributorRefId ? { distributorRefId: record.distributorRefId } : {}),
        ...(record.agreementContractId ? { agreementContractId: record.agreementContractId } : {}),
        ...(record.agreementVersion ? { agreementVersion: record.agreementVersion } : {}),
        ...(record.approvalStatus ? { approvalStatus: record.approvalStatus } : {}),
        ...(record.takedownStatus ? { takedownStatus: record.takedownStatus } : {}),
        ...(record.takedownReason ? { takedownReason: String(record.takedownReason).slice(0, 380) } : {}),
        ...(typeof record.takedownRequestedAtMs === 'number'
          ? { takedownRequestedAtMs: record.takedownRequestedAtMs }
          : {}),
        ...(record.deliveryNote ? { deliveryNote: String(record.deliveryNote).slice(0, 480) } : {}),
        overallStatus: record.overallStatus,
        platforms: Array.isArray(record.platforms) ? record.platforms.slice(0, 20) : [],
        adminAclUids:
          Array.isArray(record.adminAclUids) && record.adminAclUids.length > 0
            ? record.adminAclUids
            : activeAdminAclUids,
      };
      const existingSnap = await getDoc(distRef).catch(() => null);
      if (existingSnap && existingSnap.exists()) {
        await updateDoc(distRef, {
          ...sanitizedPayload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(distRef, {
          ...sanitizedPayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    },
    [firebaseUser, activeAdminAclUids]
  );

  const distributeTrackGlobally = useCallback(
    async (
      trackId: string,
      opts?: {
        silent?: boolean;
        targetPlatforms?: DistributionPlatformId[];
        officialIsrc?: string;
        officialUpc?: string;
      }
    ): Promise<TrackDistributionRecord | null> => {
      if (!firebaseUser || !currentProfile) {
        if (!opts?.silent) setShowAuthModal(true);
        return null;
      }
      try {
        const headers = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
        const resp = await fetch(resolveApiUrl('/api/distribution/submit'), {
          method: 'POST',
          headers,
          body: JSON.stringify({
            trackId,
            ...(opts?.targetPlatforms ? { targetPlatforms: opts.targetPlatforms } : {}),
            ...(opts?.officialIsrc?.trim() ? { officialIsrc: opts.officialIsrc.trim().toUpperCase() } : {}),
            ...(opts?.officialUpc?.trim() ? { officialUpc: opts.officialUpc.trim() } : {}),
          }),
        });
        const json = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          code?: string;
          error?: string;
          deliveryMessage?: string;
          aggregatorAccepted?: boolean;
          distribution?: TrackDistributionRecord;
        } | null;
        if (!resp.ok || !json?.ok || !json.distribution) {
          if (!opts?.silent) {
            pushToast(
              json?.error || 'Could not queue release for global distribution.',
              json?.code === 'AGREEMENT_REQUIRED' || json?.code === 'APPROVAL_REQUIRED' ? 'warning' : 'error'
            );
          }
          return null;
        }
        const record: TrackDistributionRecord = {
          ...json.distribution,
          adminAclUids: activeAdminAclUids,
        };
        await persistDistributionReleaseDoc(record).catch((err) => {
          handleFirestoreError(err, OperationType.WRITE, `distributionReleases/${trackId}`);
        });
        setCloudDistributionReleases((prev) => [
          record,
          ...prev.filter((item) => item.trackId !== trackId),
        ]);
        if (!opts?.silent) {
          pushToast(
            json.deliveryMessage ||
              (json.aggregatorAccepted
                ? `Submitted "${record.title}" to external music stores (${record.isrc}).`
                : `Store distribution package prepared for "${record.title}" (${record.isrc}).`),
            json.aggregatorAccepted ? 'success' : 'info'
          );
        }
        return record;
      } catch (err) {
        if (!opts?.silent) {
          pushToast(
            err instanceof Error ? err.message : 'Network error submitting distribution package.',
            'error'
          );
        }
        return null;
      }
    },
    [firebaseUser, currentProfile, activeAdminAclUids, persistDistributionReleaseDoc, pushToast]
  );

  const syncDistributionLinks = useCallback(
    async (
      trackId: string,
      opts?: { silent?: boolean }
    ): Promise<TrackDistributionRecord | null> => {
      if (!firebaseUser || !currentProfile) {
        if (!opts?.silent) setShowAuthModal(true);
        return null;
      }
      try {
        const headers = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
        const resp = await fetch(resolveApiUrl('/api/distribution/sync-links'), {
          method: 'POST',
          headers,
          body: JSON.stringify({ trackId }),
        });
        const json = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          matchedCount?: number;
          distribution?: TrackDistributionRecord;
        } | null;
        if (!resp.ok || !json?.ok || !json.distribution) {
          if (!opts?.silent) {
            pushToast(json?.error || 'Could not scan external music stores.', 'error');
          }
          return null;
        }
        const record: TrackDistributionRecord = {
          ...json.distribution,
          adminAclUids: activeAdminAclUids,
        };
        await persistDistributionReleaseDoc(record).catch((err) => {
          handleFirestoreError(err, OperationType.WRITE, `distributionReleases/${trackId}`);
        });
        setCloudDistributionReleases((prev) => [
          record,
          ...prev.filter((item) => item.trackId !== trackId),
        ]);
        if (!opts?.silent) {
          const matched = Number(json.matchedCount || 0);
          pushToast(
            matched > 0
              ? `Verified ${matched} live music store link${matched === 1 ? '' : 's'} for "${record.title}".`
              : `No public storefront matches found yet for "${record.title}". Delivery remains queued.`,
            matched > 0 ? 'success' : 'info'
          );
        }
        return record;
      } catch (err) {
        if (!opts?.silent) {
          pushToast(
            err instanceof Error ? err.message : 'Failed to scan external music platforms.',
            'error'
          );
        }
        return null;
      }
    },
    [firebaseUser, currentProfile, activeAdminAclUids, persistDistributionReleaseDoc, pushToast]
  );

  const updateManualDistributionLink = useCallback(
    async (
      trackId: string,
      platformId: DistributionPlatformId,
      externalUrl: string,
      status: DistributionPlatformStatus = 'live_verified'
    ): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }
      const trimmedUrl = String(externalUrl || '').trim();
      let validatedUrl = trimmedUrl;
      if (trimmedUrl) {
        try {
          const headers = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
          const valResp = await fetch(resolveApiUrl('/api/distribution/validate-link'), {
            method: 'POST',
            headers,
            body: JSON.stringify({ platformId, url: trimmedUrl }),
          });
          const valJson = (await valResp.json().catch(() => null)) as {
            ok?: boolean;
            valid?: boolean;
            normalizedUrl?: string;
            error?: string;
          } | null;
          if (!valResp.ok || !valJson?.valid) {
            pushToast(
              valJson?.error || `Invalid ${platformId} URL. Use an official HTTPS storefront link for this platform.`,
              'error'
            );
            return false;
          }
          validatedUrl = valJson.normalizedUrl || trimmedUrl;
        } catch (err) {
          pushToast(
            err instanceof Error ? err.message : 'Could not validate external store URL.',
            'error'
          );
          return false;
        }
      }

      let baseRecord = cloudDistributionReleases.find((item) => item.trackId === trackId) || null;
      if (!baseRecord) {
        baseRecord = await distributeTrackGlobally(trackId, { silent: true });
      }
      if (!baseRecord) return false;

      const nowMs = Date.now();
      const updatedPlatforms = baseRecord.platforms.map((entry) => {
        if (entry.platformId !== platformId) return entry;
        if (!validatedUrl) {
          const { externalUrl: _dropUrl, ...rest } = entry;
          return {
            ...rest,
            status: 'queued_ddex' as DistributionPlatformStatus,
            lastCheckedAtMs: nowMs,
            note: 'External storefront link cleared — queued for delivery.',
          };
        }
        return {
          ...entry,
          status,
          externalUrl: validatedUrl.slice(0, 1200),
          lastCheckedAtMs: nowMs,
          note: `Domain-verified ${entry.platformName} link`,
        };
      });

      const nextOverall: DistributionPlatformStatus = updatedPlatforms.some(
        (p) => p.status === 'live_verified'
      )
        ? 'live_verified'
        : baseRecord.overallStatus === 'live_verified'
        ? 'queued_ddex'
        : baseRecord.overallStatus;

      const updatedRecord: TrackDistributionRecord = {
        ...baseRecord,
        overallStatus: nextOverall,
        platforms: updatedPlatforms,
        adminAclUids: activeAdminAclUids,
      };

      try {
        await persistDistributionReleaseDoc(updatedRecord);
        setCloudDistributionReleases((prev) => [
          updatedRecord,
          ...prev.filter((item) => item.trackId !== trackId),
        ]);
        pushToast(
          validatedUrl
            ? `Saved domain-verified link for "${updatedRecord.title}".`
            : `Removed external link for "${updatedRecord.title}".`,
          'success'
        );
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `distributionReleases/${trackId}`);
        return false;
      }
    },
    [
      firebaseUser,
      currentProfile,
      cloudDistributionReleases,
      distributeTrackGlobally,
      activeAdminAclUids,
      persistDistributionReleaseDoc,
      pushToast,
    ]
  );

  const getAuthHeadersForApi = useCallback(async (): Promise<Record<string, string>> => {
    return getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
  }, []);

  const fetchDistributionAgreement = useCallback(async () => {
    if (!firebaseUser) return null;
    try {
      const headers = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
      const resp = await fetch(resolveApiUrl('/api/distribution/agreement'), { headers });
      const json = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        agreementVersion?: string;
        hasAcceptedCurrentVersion?: boolean;
        accepted?: boolean;
        clauses?: string[];
        terms?: {
          version?: string;
          clauses?: string[];
        };
        contract?: DistributionContract | null;
      } | null;
      if (!resp.ok || !json?.ok) return null;
      return {
        ok: true,
        agreementVersion: String(json.agreementVersion || json.terms?.version || '2026.1'),
        contract: json.contract || null,
        hasAcceptedCurrentVersion: Boolean(
          typeof json.hasAcceptedCurrentVersion === 'boolean'
            ? json.hasAcceptedCurrentVersion
            : json.accepted
        ),
        clauses: Array.isArray(json.clauses)
          ? json.clauses
          : Array.isArray(json.terms?.clauses)
          ? json.terms.clauses
          : [],
      };
    } catch {
      return null;
    }
  }, [firebaseUser]);

  const acceptDistributionAgreement = useCallback(
    async (input: {
      retainsCopyrightOwnership: boolean;
      excludesPublishingRights: boolean;
      warrantsFullRights: boolean;
      acknowledgesTakedownTerms: boolean;
    }): Promise<DistributionContract | null> => {
      if (!firebaseUser) {
        setShowAuthModal(true);
        return null;
      }
      try {
        const headers = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
        const resp = await fetch(resolveApiUrl('/api/distribution/agreement/accept'), {
          method: 'POST',
          headers,
          body: JSON.stringify(input),
        });
        const json = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          contract?: DistributionContract;
        } | null;
        if (!resp.ok || !json?.ok || !json.contract) {
          pushToast(json?.error || 'Could not record distribution agreement acceptance.', 'error');
          return null;
        }
        pushToast('Distribution Agreement v2026.1 accepted (80% Artist / 20% Kamweflex external split).', 'success');
        return json.contract;
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Agreement request failed.', 'error');
        return null;
      }
    },
    [firebaseUser, pushToast]
  );

  const requestDistributionTakedown = useCallback(
    async (trackId: string, reason: string): Promise<{ ok: boolean; error?: string }> => {
      if (!firebaseUser) {
        setShowAuthModal(true);
        return { ok: false, error: 'Authentication required.' };
      }
      try {
        const headers = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
        const resp = await fetch(resolveApiUrl('/api/distribution/takedown'), {
          method: 'POST',
          headers,
          body: JSON.stringify({ trackId, reason }),
        });
        const json = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          distribution?: TrackDistributionRecord;
          message?: string;
        } | null;
        if (!resp.ok || !json?.ok) {
          const msg = json?.error || 'Could not submit takedown request.';
          pushToast(msg, 'error');
          return { ok: false, error: msg };
        }
        if (json.distribution) {
          const updated = { ...json.distribution, adminAclUids: activeAdminAclUids };
          setCloudDistributionReleases((prev) => [
            updated,
            ...prev.filter((d) => d.trackId !== trackId),
          ]);
        }
        pushToast(json.message || 'Takedown request submitted.', 'success');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Takedown request failed.';
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [firebaseUser, activeAdminAclUids, pushToast]
  );

  // Non-Destructive Media Repair / Re-Attach Action (Preserves track ID, streams, downloads & KM Coins 100%)
  const repairTrackMedia = useCallback(
    async (
      trackId: string,
      files: {
        mediaFile?: File;
        coverFile?: File;
        canvasFile?: File;
        title?: string;
        artistName?: string;
        featuring?: string;
        producer?: string;
        album?: string;
      },
      onProgress?: (pct: number) => void,
    uploadOptions?: {
      signal?: AbortSignal;
      mediaUploadId?: string;
      coverUploadId?: string;
      canvasUploadId?: string;
      onDetailedProgress?: (detail: UploadProgressDetail) => void;
    }
  ): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }

      const existing = tracks.find((t) => t.id === trackId) || cloudTracks.find((t) => t.id === trackId);
      if (!existing) {
        pushToast('Track record could not be found in catalog.', 'error');
        return false;
      }

      if (!isAdmin && currentProfile.uid !== existing.uploaderId) {
        pushToast('Only the release creator or Admin can update media files for this release.', 'error');
        return false;
      }

      const titleChanged = files.title !== undefined && files.title.trim() !== '' && files.title.trim() !== existing.title;
      const artistChanged = files.artistName !== undefined && files.artistName.trim() !== '' && files.artistName.trim() !== existing.artistName;
      const featChanged = files.featuring !== undefined && files.featuring.trim() !== (existing.featuring || '');
      const prodChanged = files.producer !== undefined && files.producer.trim() !== (existing.producer || '');
      const albumChanged = files.album !== undefined && files.album.trim() !== (existing.album || '');
      const hasMedia = !!files.mediaFile;
      const hasCover = !!files.coverFile;
      const hasCanvas = !!files.canvasFile;

      if (hasCanvas && existing.mediaType === 'video') {
        pushToast('Canvas background video can only be attached to audio releases.', 'warning');
        return false;
      }
      if (!hasMedia && !hasCover && !hasCanvas && !titleChanged && !artistChanged && !featChanged && !prodChanged && !albumChanged) {
        pushToast('No changes detected. Edit names, select replacement cover/Canvas media, or choose an audio/video file.', 'info');
        return false;
      }

      const isVideo = existing.mediaType === 'video';
      if (files.canvasFile) {
        if (!/\.(mp4|webm)$/i.test(files.canvasFile.name) || (files.canvasFile.type && !['video/mp4', 'video/webm'].includes(files.canvasFile.type))) {
          pushToast('Canvas must be an MP4 or WebM video.', 'warning');
          return false;
        }
        const duration = await new Promise<number | null>((resolve) => {
          const url = URL.createObjectURL(files.canvasFile!);
          const video = document.createElement('video');
          video.preload = 'metadata';
          video.onloadedmetadata = () => { const d = video.duration; URL.revokeObjectURL(url); resolve(Number.isFinite(d) ? d : null); };
          video.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
          video.src = url;
        });
        if (duration === null || duration <= 0 || duration > 10) {
          pushToast('Canvas video must be a readable MP4/WebM video no longer than 10 seconds.', 'warning');
          return false;
        }
      }

      try {
        onProgress?.(0);
        const updates: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };

        if (files.title && files.title.trim()) {
          updates.title = files.title.trim().slice(0, 180);
        }
        if (files.artistName && files.artistName.trim()) {
          updates.artistName = files.artistName.trim().slice(0, 140);
        }
        if (files.featuring !== undefined) {
          updates.featuring = files.featuring.trim().slice(0, 140);
        }
        if (files.producer !== undefined) {
          updates.producer = files.producer.trim().slice(0, 140);
        }
        if (files.album !== undefined) {
          updates.album = files.album.trim().slice(0, 140);
        }

        if (files.mediaFile) {
          const uploadedMedia = await uploadFileToStorageBucket(
            files.mediaFile,
            isVideo ? 'videos' : 'tracks',
            {
              signal: uploadOptions?.signal,
              uploadId: uploadOptions?.mediaUploadId,
              onProgress: (pct) => {
                const scaled = files.coverFile
                  ? Math.round(pct * 0.76)
                  : Math.round(pct * 0.94);
                onProgress?.(scaled);
              },
              onDetailedProgress: uploadOptions?.onDetailedProgress,
            }
          );
          updates.audioUrl = uploadedMedia.url.slice(0, 1450);
          if (isVideo) {
            updates.videoUrl = uploadedMedia.url.slice(0, 1450);
          }
          updates.storagePath = uploadedMedia.storagePath.slice(0, 1450);
          updates.fileName = uploadedMedia.fileName.slice(0, 250);
          updates.contentType = uploadedMedia.contentType.slice(0, 115);
          updates.sizeBytes = uploadedMedia.sizeBytes;
        }

        if (files.canvasFile) {
          const uploadedCanvas = await uploadFileToStorageBucket(files.canvasFile, 'videos', {
            signal: uploadOptions?.signal,
            uploadId: uploadOptions?.canvasUploadId,
            onProgress: (pct) => onProgress?.(Math.round(96 + pct * 0.03)),
            onDetailedProgress: uploadOptions?.onDetailedProgress,
          });
          updates.canvasVideoUrl = uploadedCanvas.url.slice(0, 4800);
        }


        if (files.coverFile) {
          const uploadedCover = await uploadFileToStorageBucket(
            files.coverFile,
            'covers',
            {
              signal: uploadOptions?.signal,
              uploadId: uploadOptions?.coverUploadId,
              onProgress: (pct) => {
                const base = files.mediaFile ? 76 : 0;
                const span = files.mediaFile ? 20 : 94;
                onProgress?.(Math.round(base + (pct / 100) * span));
              },
              onDetailedProgress: uploadOptions?.onDetailedProgress,
            }
          );
          updates.coverUrl = uploadedCover.url.slice(0, 4800);
          updates.coverStoragePath = uploadedCover.storagePath.slice(0, 1450);
          updates.originalCoverUrl = uploadedCover.url.slice(0, 4800);
          updates.processedCoverUrl = uploadedCover.url.slice(0, 4800);
          updates.coverFileName = uploadedCover.fileName.slice(0, 250);
          updates.coverContentType = uploadedCover.contentType.slice(0, 115);
          updates.coverSizeBytes = uploadedCover.sizeBytes;
          updates.coverArtProcessed = false;
        }

        onProgress?.(97);
        const trackRef = doc(db, 'tracks', trackId);
        let verifiedTrack: Track;
        try {
          await updateDoc(trackRef, updates);

          const verifiedSnap = await getDocFromServer(trackRef);
          if (!verifiedSnap.exists()) {
            throw new Error('Could not verify updated track record on Kamweflex server.');
          }
          verifiedTrack = verifiedSnap.data() as Track;
        } catch (firestoreErr) {
          logFirestoreListenerWarning(firestoreErr, OperationType.UPDATE, `tracks/${trackId}`);
          throw firestoreErr;
        }

        // Clean up superseded Cloud Storage files ONLY after Firestore update succeeded
        const activePaths = new Set(
          [
            verifiedTrack.storagePath,
            verifiedTrack.coverStoragePath,
            verifiedTrack.audioUrl,
            verifiedTrack.videoUrl,
            verifiedTrack.coverUrl,
            verifiedTrack.canvasVideoUrl,
            verifiedTrack.originalAudioUrl,
            verifiedTrack.originalCoverUrl,
            verifiedTrack.processedAudioUrl,
            verifiedTrack.processedCoverUrl,
          ]
            .map((refStr) => extractStorageObjectPath(refStr))
            .filter((p): p is string => Boolean(p))
        );
        const candidateOldRefs: Array<string | undefined> = [];
        if (files.mediaFile) {
          candidateOldRefs.push(existing.storagePath, existing.audioUrl, existing.videoUrl, existing.processedAudioUrl);
        }
        if (files.coverFile) {
          candidateOldRefs.push(existing.coverStoragePath, existing.coverUrl, existing.originalCoverUrl, existing.processedCoverUrl);
        }
        if (files.canvasFile) candidateOldRefs.push(existing.canvasVideoUrl);
        const oldStorageObjectsToRemove = Array.from(
          new Set(
            candidateOldRefs
              .map((refStr) => extractStorageObjectPath(refStr))
              .filter((p): p is string => Boolean(p))
              .filter((p) => !activePaths.has(p))
          )
        );
        if (oldStorageObjectsToRemove.length > 0) {
          void Promise.allSettled(oldStorageObjectsToRemove.map((objPath) => deleteStorageObjectByRef(objPath)));
        }

        setCloudTracks((prev) => {
          const updated = prev.map((t) => (t.id === trackId ? { ...t, ...verifiedTrack } : t));
          persistCachedApprovedTracks(updated.filter((t) => t.status === 'approved'));
          return updated;
        });
        if (currentTrack?.id === trackId) {
          setCurrentTrack((prev) => (prev ? { ...prev, ...verifiedTrack } : prev));
        }
        if (currentVideo?.id === trackId) {
          setCurrentVideo((prev) => (prev ? { ...prev, ...verifiedTrack } : prev));
        }

        onProgress?.(100);
        const targetTitle = (updates.title as string) || existing.title;
        pushToast(
          `Repairs saved & verified for "${targetTitle}"! All streams, downloads & KM Coins preserved.`,
          'success'
        );
        return true;
      } catch (err) {
        if (!(err instanceof UploadError)) {
          console.error('[Kamweflex repairTrackMedia] Repair failed:', err);
        }
        pushToast(
          sanitizeKamweflexText(
            err instanceof Error
              ? `Media repair failed for "${existing.title}": ${err.message}`
              : `Media repair failed for "${existing.title}". Please retry.`
          ),
          'error'
        );
        return false;
      }
    },
    [
      firebaseUser,
      currentProfile,
      isAdmin,
      tracks,
      cloudTracks,
      currentTrack?.id,
      currentVideo?.id,
      pushToast,
    ]
  );

  // Repair Style Tool: Allows Artists (for their own tracks) and Admins (for any track) to re-categorize genre/style non-destructively
  const repairTrackStyle = useCallback(
    async (trackId: string, newGenre: string): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }
      const cleanGenre = newGenre.trim().slice(0, 75);
      if (!cleanGenre || cleanGenre === 'All') {
        pushToast('Please select a valid music style / genre.', 'warning');
        return false;
      }
      const existing =
        tracks.find((t) => t.id === trackId) || cloudTracks.find((t) => t.id === trackId);
      if (!existing) {
        pushToast('Track record could not be found in catalog.', 'error');
        return false;
      }
      if (!isAdmin && currentProfile.uid !== existing.uploaderId) {
        pushToast('Only the release creator or Admin can repair the style of this release.', 'error');
        return false;
      }
      if (existing.genre === cleanGenre) {
        pushToast(`"${existing.title}" is already categorized under ${cleanGenre}.`, 'info');
        return true;
      }

      try {
        if (canWriteUserCloudData(firebaseUser) && !trackId.startsWith('seed-')) {
          await updateDoc(doc(db, 'tracks', trackId), {
            genre: cleanGenre,
            updatedAt: serverTimestamp(),
          });
        }

        setCloudTracks((prev) => {
          const updated = prev.map((t) => (t.id === trackId ? { ...t, genre: cleanGenre } : t));
          persistCachedApprovedTracks(updated.filter((t) => t.status === 'approved'));
          return updated;
        });
        if (currentTrack?.id === trackId) {
          setCurrentTrack((prev) => (prev ? { ...prev, genre: cleanGenre } : prev));
        }
        if (currentVideo?.id === trackId) {
          setCurrentVideo((prev) => (prev ? { ...prev, genre: cleanGenre } : prev));
        }

        emitWs('platform:event', {
          kind: 'track_moderated',
          trackId,
          uploaderId: existing.uploaderId,
          title: existing.title,
          updates: { genre: cleanGenre },
        });

        pushToast(
          `Style repaired! "${existing.title}" is now categorized under "${cleanGenre}".`,
          'success'
        );
        return true;
      } catch (err) {
        logFirestoreListenerWarning(err, OperationType.UPDATE, `tracks/${trackId}`);
        pushToast(
          sanitizeKamweflexText(
            err instanceof Error
              ? `Could not update style for "${existing.title}": ${err.message}`
              : `Could not update style for "${existing.title}". Please retry.`
          ),
          'error'
        );
        return false;
      }
    },
    [
      firebaseUser,
      currentProfile,
      isAdmin,
      tracks,
      cloudTracks,
      currentTrack?.id,
      currentVideo?.id,
      emitWs,
      pushToast,
    ]
  );

  // Artist Repair Media Approval Workflow: Uploads replacement files to Storage & creates pending Admin review request
  const submitMediaRepairRequest = useCallback(
    async (
      trackId: string,
      files: {
        mediaFile?: File;
        coverFile?: File;
        title?: string;
        artistName?: string;
        featuring?: string;
        producer?: string;
        album?: string;
        note?: string;
        canvasFile?: File;
      },
      onProgress?: (pct: number) => void,
      uploadOptions?: {
        signal?: AbortSignal;
        mediaUploadId?: string;
        coverUploadId?: string;
        canvasUploadId?: string;
        reqId?: string;
        onDetailedProgress?: (detail: UploadProgressDetail) => void;
      }
    ): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }

      const existing =
        tracks.find((t) => t.id === trackId) || cloudTracks.find((t) => t.id === trackId);
      if (!existing) {
        pushToast('Track record could not be found in catalog.', 'error');
        return false;
      }

      if (currentProfile.uid !== existing.uploaderId && !isAdmin) {
        pushToast('Only the release creator can submit a media repair request.', 'error');
        return false;
      }

      // If Admin is using repair directly, apply immediately without waiting on self-approval
      if (isAdmin && currentProfile.uid !== existing.uploaderId) {
        return repairTrackMedia(trackId, files, onProgress, uploadOptions);
      }

      const titleChanged = files.title !== undefined && files.title.trim() !== '' && files.title.trim() !== existing.title;
      const artistChanged = files.artistName !== undefined && files.artistName.trim() !== '' && files.artistName.trim() !== existing.artistName;
      const featChanged = files.featuring !== undefined && files.featuring.trim() !== (existing.featuring || '');
      const prodChanged = files.producer !== undefined && files.producer.trim() !== (existing.producer || '');
      const albumChanged = files.album !== undefined && files.album.trim() !== (existing.album || '');
      const hasMedia = !!files.mediaFile;
      const hasCover = !!files.coverFile;
      const hasCanvas = !!files.canvasFile;

      if (hasCanvas && existing.mediaType === 'video') {
        pushToast('Canvas background video can only be attached to audio releases.', 'warning');
        return false;
      }
      if (!hasMedia && !hasCover && !hasCanvas && !titleChanged && !artistChanged && !featChanged && !prodChanged && !albumChanged) {
        pushToast('Please edit names, select a replacement cover/Canvas video, or upload replacement audio/video.', 'warning');
        return false;
      }

      const isVideo = existing.mediaType === 'video';
      if (files.canvasFile) {
        if (!/\.(mp4|webm)$/i.test(files.canvasFile.name) || (files.canvasFile.type && !['video/mp4', 'video/webm'].includes(files.canvasFile.type))) {
          pushToast('Canvas must be an MP4 or WebM video.', 'warning');
          return false;
        }
        const duration = await new Promise<number | null>((resolve) => {
          const url = URL.createObjectURL(files.canvasFile!);
          const video = document.createElement('video');
          video.preload = 'metadata';
          video.onloadedmetadata = () => { const d = video.duration; URL.revokeObjectURL(url); resolve(Number.isFinite(d) ? d : null); };
          video.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
          video.src = url;
        });
        if (duration === null || duration <= 0 || duration > 10) {
          pushToast('Canvas video must be a readable MP4/WebM video no longer than 10 seconds.', 'warning');
          return false;
        }
      }
      const reqId = uploadOptions?.reqId
        ? sanitizeId(uploadOptions.reqId)
        : sanitizeId(`mrep_${trackId.slice(0, 24)}_${Date.now()}`);

      try {
        onProgress?.(0);
        let proposedMediaUrl = '';
        let proposedStoragePath = '';
        let proposedCoverUrl = '';
        let proposedCoverStoragePath = '';
        let proposedCanvasUrl = '';

        if (files.mediaFile) {
          const uploadedMedia = await uploadFileToStorageBucket(
            files.mediaFile,
            isVideo ? 'videos' : 'tracks',
            {
              signal: uploadOptions?.signal,
              uploadId: uploadOptions?.mediaUploadId,
              onProgress: (pct) => {
                const scaled = files.coverFile
                  ? Math.round(pct * 0.76)
                  : Math.round(pct * 0.94);
                onProgress?.(scaled);
              },
              onDetailedProgress: uploadOptions?.onDetailedProgress,
            }
          );
          proposedMediaUrl = uploadedMedia.url.slice(0, 4800);
          proposedStoragePath = uploadedMedia.storagePath.slice(0, 490);
        }


        if (files.canvasFile) {
          const uploadedCanvas = await uploadFileToStorageBucket(files.canvasFile, 'videos', {
            signal: uploadOptions?.signal,
            uploadId: uploadOptions?.canvasUploadId,
            onProgress: (pct) => onProgress?.(Math.round(96 + pct * 0.03)),
            onDetailedProgress: uploadOptions?.onDetailedProgress,
          });
          proposedCanvasUrl = uploadedCanvas.url.slice(0, 4800);
        }

        if (files.coverFile) {
          const uploadedCover = await uploadFileToStorageBucket(
            files.coverFile,
            'covers',
            {
              signal: uploadOptions?.signal,
              uploadId: uploadOptions?.coverUploadId,
              onProgress: (pct) => {
                const base = files.mediaFile ? 76 : 0;
                const span = files.mediaFile ? 20 : 94;
                onProgress?.(Math.round(base + (pct / 100) * span));
              },
              onDetailedProgress: uploadOptions?.onDetailedProgress,
            }
          );
          proposedCoverUrl = uploadedCover.url.slice(0, 4800);
          proposedCoverStoragePath = uploadedCover.storagePath.slice(0, 490);
        }

        onProgress?.(97);
        const artistDisplay = (currentProfile.stageName || currentProfile.displayName).slice(0, 115);
        const cleanNote = (files.note || '').trim().slice(0, 580);
        const currentMediaSrc = (
          (isVideo ? existing.videoUrl || existing.audioUrl : existing.audioUrl) || ''
        ).slice(0, 4800);

        const reqRecord: MediaRepairRequest = {
          id: reqId,
          trackId: existing.id,
          trackTitle: existing.title.slice(0, 175),
          mediaType: isVideo ? 'video' : 'audio',
          artistId: currentProfile.uid,
          artistName: artistDisplay,
          currentMediaUrl: currentMediaSrc,
          ...(existing.coverUrl ? { currentCoverUrl: existing.coverUrl.slice(0, 4800) } : {}),
          ...(proposedMediaUrl ? { proposedMediaUrl } : {}),
          ...(proposedStoragePath ? { proposedStoragePath } : {}),
          ...(proposedCoverUrl ? { proposedCoverUrl } : {}),
          ...(proposedCoverStoragePath ? { proposedCoverStoragePath } : {}),
          ...(proposedCanvasUrl ? { proposedCanvasUrl } : {}),
          ...(titleChanged ? { proposedTitle: files.title!.trim().slice(0, 180) } : {}),
          ...(artistChanged ? { proposedArtistName: files.artistName!.trim().slice(0, 140) } : {}),
          ...(featChanged ? { proposedFeaturing: files.featuring!.trim().slice(0, 140) } : {}),
          ...(prodChanged ? { proposedProducer: files.producer!.trim().slice(0, 140) } : {}),
          ...(albumChanged ? { proposedAlbum: files.album!.trim().slice(0, 140) } : {}),
          ...(cleanNote ? { note: cleanNote } : {}),
          status: 'pending',
          chargedCoins: 0,
          adminAclUids: activeAdminAclUids,
        };

        const reqRef = doc(db, 'mediaRepairRequests', reqId);
        try {
          await setDoc(reqRef, {
            ...reqRecord,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const verifiedSnap = await getDocFromServer(reqRef);
          if (!verifiedSnap.exists()) {
            throw new Error('Could not verify media repair request on Kamweflex server.');
          }
        } catch (firestoreErr) {
          logFirestoreListenerWarning(firestoreErr, OperationType.CREATE, `mediaRepairRequests/${reqId}`);
          throw firestoreErr;
        }

        const savedReq = { ...reqRecord, createdAt: Date.now(), updatedAt: Date.now() };
        setCloudRepairRequests((prev) => [savedReq, ...prev.filter((r) => r.id !== reqId)]);
        emitWs('platform:event', { kind: 'media_repair_submitted', request: savedReq });

        const repairSummaryParts: string[] = [];
        if (files.mediaFile) repairSummaryParts.push(isVideo ? 'video file' : 'audio file');
        if (files.coverFile) repairSummaryParts.push('cover art photo');
        if (files.canvasFile) repairSummaryParts.push('Canvas background video');
        if (titleChanged || artistChanged || featChanged || prodChanged || albumChanged) {
          repairSummaryParts.push('track names/credits');
        }
        const repairSummaryLabel =
          repairSummaryParts.length > 0 ? repairSummaryParts.join(' + ') : 'release updates';

        await dispatchAdminAlert({
          type: 'repair',
          title: `🛠️ Repair Media Request: "${existing.title}" by ${artistDisplay}`,
          body: `${artistDisplay} submitted ${repairSummaryLabel} for "${existing.title}". Click to review changes & choose KM Coin charge (0 = Free Pass).`,
          trackBadge: `Repair: ${existing.title}`,
          uploaderName: artistDisplay,
          targetTab: AdminSectionTab.REPAIR_MEDIA,
          relatedTrackId: existing.id,
          relatedRepairId: reqId,
        });

        onProgress?.(100);
        pushToast(
          `Repair request submitted for "${existing.title}"! An Admin will review and approve your changes shortly.`,
          'success'
        );
        return true;
      } catch (err) {
        if (!(err instanceof UploadError)) {
          console.error('[Kamweflex submitMediaRepairRequest] Request failed:', err);
        }
        pushToast(
          sanitizeKamweflexText(
            err instanceof Error
              ? `Could not submit media repair request: ${err.message}`
              : 'Could not submit media repair request. Please retry.'
          ),
          'error'
        );
        return false;
      }
    },
    [
      firebaseUser,
      currentProfile,
      isAdmin,
      tracks,
      cloudTracks,
      activeAdminAclUids,
      repairTrackMedia,
      emitWs,
      dispatchAdminAlert,
      pushToast,
    ]
  );

  // Admin: Review & Approve/Reject Artist Media Repair Request with Optional KM Coin Deduction (0 = Free Pass, >0 = Charge Artist Wallet)
  const reviewMediaRepairRequest = useCallback(
    async (
      reqId: string,
      decision: 'approved' | 'rejected',
      chargeCoins = 0,
      rejectionReason = ''
    ): Promise<boolean> => {
      if (!isAdmin || !firebaseUser) {
        pushToast('Unauthorized: Only Administrators can review media repair requests.', 'error');
        return false;
      }

      let reqItem = mediaRepairRequests.find((r) => r.id === reqId);
      if (!reqItem) {
        const snap = await getDocFromServer(doc(db, 'mediaRepairRequests', reqId)).catch(() => null);
        if (snap && snap.exists()) {
          reqItem = snap.data() as MediaRepairRequest;
        }
      }
      if (!reqItem) {
        pushToast('Repair request not found.', 'error');
        return false;
      }
      if (reqItem.status !== 'pending') {
        pushToast(`This repair request was already ${reqItem.status}.`, 'info');
        return false;
      }

      const adminUid = currentProfile?.uid || sanitizeId(firebaseUser.uid);
      const adminDisplay = (currentProfile?.displayName || 'Kamweflex Admin').slice(0, 115);
      const cleanCharge =
        decision === 'approved' && Number.isFinite(Number(chargeCoins))
          ? Math.max(0, Number(Number(chargeCoins).toFixed(2)))
          : 0;
      const cleanReason =
        decision === 'rejected'
          ? (rejectionReason.trim() || 'Replacement media did not pass Admin quality review.').slice(
              0,
              580
            )
          : '';

      if (decision === 'rejected') {
        try {
          await updateDoc(doc(db, 'mediaRepairRequests', reqId), {
            status: 'rejected',
            chargedCoins: 0,
            rejectionReason: cleanReason,
            reviewedBy: adminUid,
            updatedAt: serverTimestamp(),
          });

          setCloudRepairRequests((prev) =>
            prev.map((r) =>
              r.id === reqId
                ? {
                    ...r,
                    status: 'rejected',
                    chargedCoins: 0,
                    rejectionReason: cleanReason,
                    reviewedBy: adminUid,
                  }
                : r
            )
          );

          const noticeId = sanitizeId(`msg_mrep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
          const noticeMsg: DirectMessage = {
            id: noticeId,
            artistId: sanitizeId(reqItem.artistId),
            artistName: reqItem.artistName.slice(0, 115),
            senderId: adminUid,
            senderName: adminDisplay,
            senderRole: 'admin',
            body: `⚠️ Media Repair Review for "${reqItem.trackTitle}": Your replacement media request was declined by Admin (0 KM Coins charged). Reason: ${cleanReason}`.slice(
              0,
              1450
            ),
            read: false,
            adminAclUids: activeAdminAclUids,
          };
          setCloudMessages((prev) => [...prev, noticeMsg]);
          emitWs('platform:event', { kind: 'direct_message', message: noticeMsg });
          await setDoc(doc(db, 'messages', noticeId), {
            ...noticeMsg,
            createdAt: serverTimestamp(),
          }).catch(() => {});

          emitWs('platform:event', {
            kind: 'media_repair_reviewed',
            reqId,
            trackId: reqItem.trackId,
            trackTitle: reqItem.trackTitle,
            artistId: reqItem.artistId,
            status: 'rejected',
            chargedCoins: 0,
            rejectionReason: cleanReason,
          });

          await recordAuditLog(
            'MEDIA_REPAIR_REJECTED',
            `Rejected media repair request (${reqId}) for "${reqItem.trackTitle}" by ${reqItem.artistName}. Reason: ${cleanReason}`
          );
          pushToast(`Declined media repair request for "${reqItem.trackTitle}".`, 'info');
          return true;
        } catch (err) {
          pushToast(
            err instanceof Error ? err.message : 'Failed to reject media repair request.',
            'error'
          );
          return false;
        }
      }

      // Approved flow: atomically apply replacement media to /tracks/{trackId} & deduct cleanCharge if > 0
      const trackPatch: Record<string, unknown> = {};
      if (reqItem.proposedMediaUrl) {
        trackPatch.audioUrl = reqItem.proposedMediaUrl.slice(0, 1450);
        if (reqItem.mediaType === 'video') {
          trackPatch.videoUrl = reqItem.proposedMediaUrl.slice(0, 1450);
        }
      }
      if (reqItem.proposedStoragePath) {
        trackPatch.storagePath = reqItem.proposedStoragePath.slice(0, 1450);
      }
      if (reqItem.proposedCoverUrl) {
        trackPatch.coverUrl = reqItem.proposedCoverUrl.slice(0, 4800);
      }
      if (reqItem.proposedCoverStoragePath) {
        trackPatch.coverStoragePath = reqItem.proposedCoverStoragePath.slice(0, 1450);
      }
      if (reqItem.proposedCanvasUrl) {
        trackPatch.canvasVideoUrl = reqItem.proposedCanvasUrl.slice(0, 4800);
      }
      if (reqItem.proposedTitle) {
        trackPatch.title = reqItem.proposedTitle.slice(0, 180);
      }
      if (reqItem.proposedArtistName) {
        trackPatch.artistName = reqItem.proposedArtistName.slice(0, 140);
      }
      if (reqItem.proposedFeaturing !== undefined) {
        trackPatch.featuring = reqItem.proposedFeaturing.slice(0, 140);
      }
      if (reqItem.proposedProducer !== undefined) {
        trackPatch.producer = reqItem.proposedProducer.slice(0, 140);
      }
      if (reqItem.proposedAlbum !== undefined) {
        trackPatch.album = reqItem.proposedAlbum.slice(0, 140);
      }

      const txId = sanitizeId(`tx_mrep_${reqItem.artistId.slice(0, 12)}_${Date.now()}`);
      const chargeNaira =
        cleanCharge > 0 ? Math.max(0.01, coinsToNaira(cleanCharge, coinEconomy.nairaPerCoin)) : 0;
      const adminTarget = users.find(
        (u) => u.role === 'admin' && u.status === 'active' && u.uid !== reqItem!.artistId
      );

      let nextArtistBalance: number | undefined;
      let createdRepairTx: TransactionRecord | undefined;

      try {
        await runTransaction(db, async (tx) => {
          const reqRef = doc(db, 'mediaRepairRequests', reqId);
          const trackRef = doc(db, 'tracks', reqItem!.trackId);
          const artistRef = doc(db, 'users', reqItem!.artistId);

          const [reqSnap, trackSnap, artistSnap] = await Promise.all([
            tx.get(reqRef),
            tx.get(trackRef),
            tx.get(artistRef),
          ]);

          if (!reqSnap.exists()) throw new Error('REPAIR_REQ_MISSING');
          if (!trackSnap.exists()) throw new Error('TRACK_MISSING');

          let adminSnap = null;
          const adminRef =
            cleanCharge > 0 && adminTarget ? doc(db, 'users', adminTarget.uid) : null;
          if (adminRef) {
            adminSnap = await tx.get(adminRef);
          }

          if (cleanCharge > 0) {
            if (!artistSnap.exists()) throw new Error('ARTIST_MISSING');
            const srvCoins = Number(artistSnap.data()?.kmCoins || 0);
            if (srvCoins < cleanCharge) {
              throw new Error(`INSUFFICIENT_ARTIST_COINS:${srvCoins}`);
            }
            nextArtistBalance = Number((srvCoins - cleanCharge).toFixed(2));
            const prevNW = Math.max(0, Number(artistSnap.data()?.nonWithdrawableCoins || 0));
            const nextNW = Number(
              Math.min(
                nextArtistBalance,
                Math.max(0, prevNW - Math.min(prevNW, cleanCharge))
              ).toFixed(2)
            );
            tx.update(artistRef, {
              kmCoins: nextArtistBalance,
              ...(prevNW > 0 || nextNW > 0 ? { nonWithdrawableCoins: nextNW } : {}),
              lastWalletTxId: txId,
              updatedAt: serverTimestamp(),
            });

            if (adminRef && adminSnap && adminSnap.exists() && adminSnap.data()?.status === 'active') {
              const admCoins = Number(adminSnap.data()?.kmCoins || 0);
              tx.update(adminRef, {
                kmCoins: Number((admCoins + cleanCharge).toFixed(2)),
                updatedAt: serverTimestamp(),
              });
            }

            createdRepairTx = {
              id: txId,
              userId: reqItem!.artistId,
              userName: reqItem!.artistName.slice(0, 130),
              type: 'media_repair',
              amountCoins: cleanCharge,
              amountNaira: chargeNaira,
              amountLocal: chargeNaira,
              currencyCode: 'NGN',
              exchangeRateToNgn: 1,
              exchangeRateCapturedAtMs: Date.now(),
              status: 'completed',
              reference: `KFX_REPAIR_${Date.now()}`.slice(0, 140),
              trackId: reqItem!.trackId,
              payoutDestination: `Media Repair Approval Fee ("${reqItem!.trackTitle}")`.slice(
                0,
                230
              ),
              adminAclUids: activeAdminAclUids,
            };

            tx.set(doc(db, 'transactions', txId), {
              ...createdRepairTx,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          tx.update(trackRef, {
            ...trackPatch,
            updatedAt: serverTimestamp(),
          });

          tx.update(reqRef, {
            status: 'approved',
            chargedCoins: cleanCharge,
            reviewedBy: adminUid,
            updatedAt: serverTimestamp(),
          });
        });

        setCloudTracks((prev) =>
          prev.map((t) =>
            t.id === reqItem!.trackId ? ({ ...t, ...trackPatch } as Track) : t
          )
        );
        if (currentTrack?.id === reqItem.trackId) {
          setCurrentTrack((prev) => (prev ? ({ ...prev, ...trackPatch } as Track) : prev));
        }
        if (currentVideo?.id === reqItem.trackId) {
          setCurrentVideo((prev) => (prev ? ({ ...prev, ...trackPatch } as Track) : prev));
        }

        setCloudRepairRequests((prev) =>
          prev.map((r) =>
            r.id === reqId
              ? {
                  ...r,
                  status: 'approved',
                  chargedCoins: cleanCharge,
                  reviewedBy: adminUid,
                }
              : r
          )
        );

        if (typeof nextArtistBalance === 'number') {
          setCloudUsers((prev) =>
            prev.map((u) =>
              u.uid === reqItem!.artistId ? { ...u, kmCoins: nextArtistBalance! } : u
            )
          );
          if (currentProfile?.uid === reqItem.artistId) {
            setCurrentProfile((prev) =>
              prev ? { ...prev, kmCoins: nextArtistBalance! } : prev
            );
          }
        }
        if (createdRepairTx) {
          setCloudTransactions((prev) => [createdRepairTx!, ...prev]);
        }

        const chargeLabel =
          cleanCharge > 0
            ? `${cleanCharge.toLocaleString()} KM Coins (${formatNairaFromCoins(
                cleanCharge,
                coinEconomy.nairaPerCoin
              )}) deducted from your KFX Wallet`
            : '0 KM Coins charged (Free Pass approved by Admin)';

        const noticeId = sanitizeId(`msg_mrep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
        const noticeMsg: DirectMessage = {
          id: noticeId,
          artistId: sanitizeId(reqItem.artistId),
          artistName: reqItem.artistName.slice(0, 115),
          senderId: adminUid,
          senderName: adminDisplay,
          senderRole: 'admin',
          body: `✅ Media Repair Approved for "${reqItem.trackTitle}"! Your updated media is now live on Kamweflex with all streams, downloads & earnings preserved (${chargeLabel}).`.slice(
            0,
            1450
          ),
          read: false,
          adminAclUids: activeAdminAclUids,
        };
        setCloudMessages((prev) => [...prev, noticeMsg]);
        emitWs('platform:event', { kind: 'direct_message', message: noticeMsg });
        await setDoc(doc(db, 'messages', noticeId), {
          ...noticeMsg,
          createdAt: serverTimestamp(),
        }).catch(() => {});

        emitWs('platform:event', {
          kind: 'media_repair_reviewed',
          reqId,
          trackId: reqItem.trackId,
          trackTitle: reqItem.trackTitle,
          artistId: reqItem.artistId,
          status: 'approved',
          chargedCoins: cleanCharge,
          newBalance: nextArtistBalance,
          updatedTrack: trackPatch,
        });

        await recordAuditLog(
          'MEDIA_REPAIR_APPROVED',
          `Approved media repair (${reqId}) for "${reqItem.trackTitle}" by ${reqItem.artistName} • Charged: ${cleanCharge} KM Coins.`
        );
        pushToast(
          cleanCharge > 0
            ? `Approved "${reqItem.trackTitle}" media repair & deducted ${cleanCharge.toLocaleString()} KM Coins from ${reqItem.artistName}'s wallet!`
            : `Approved "${reqItem.trackTitle}" media repair (Free Pass • 0 KM Coins charged)!`,
          'success'
        );
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.startsWith('INSUFFICIENT_ARTIST_COINS:')) {
          const avail = msg.split(':')[1] || '0';
          pushToast(
            `${reqItem.artistName} only has ${avail} KM Coins in their wallet (cannot deduct ${cleanCharge} KM Coins). Lower the coin charge or set to 0 for a free pass.`,
            'error'
          );
          return false;
        }
        pushToast(
          sanitizeKamweflexText(
            err instanceof Error
              ? `Could not approve media repair: ${err.message}`
              : 'Could not approve media repair right now.'
          ),
          'error'
        );
        return false;
      }
    },
    [
      isAdmin,
      firebaseUser,
      mediaRepairRequests,
      currentProfile,
      users,
      coinEconomy.nairaPerCoin,
      activeAdminAclUids,
      currentTrack?.id,
      currentVideo?.id,
      emitWs,
      recordAuditLog,
      pushToast,
    ]
  );

  // Artist Profile & Avatar Editing — Strict Partial Updates ONLY (Never resets kmCoins, role, or unrelated fields)
  const updateMyProfile = useCallback(
    async (pubUpdates: Partial<UserPublicProfile>, privUpdates?: Partial<UserPrivateInfo>) => {
      if (!firebaseUser || !currentProfile) return;
      if (!isAdmin && !masterControls.allowArtistProfileEditing) {
        pushToast('Profile & Avatar editing is currently locked by Admin Master Controls.', 'error');
        return;
      }

      const uid = currentProfile.uid;
      const publicPatch: Record<string, unknown> = {};
      if (pubUpdates.displayName !== undefined) {
        const cleanDisplay = pubUpdates.displayName.trim().slice(0, 115);
        if (cleanDisplay.length >= 1) publicPatch.displayName = cleanDisplay;
      }
      if (pubUpdates.stageName !== undefined) {
        publicPatch.stageName = pubUpdates.stageName.slice(0, 115);
      }
      if (pubUpdates.avatarUrl !== undefined) {
        publicPatch.avatarUrl = pubUpdates.avatarUrl.slice(0, 4800);
      }
      if (pubUpdates.bio !== undefined) {
        publicPatch.bio = pubUpdates.bio.slice(0, 950);
      }
      if (pubUpdates.country !== undefined) {
        publicPatch.country = pubUpdates.country.slice(0, 75);
      }
      if (pubUpdates.genre !== undefined) {
        publicPatch.genre = pubUpdates.genre.slice(0, 75);
      }

      const mergedPublic: UserPublicProfile = {
        ...currentProfile,
        ...(publicPatch as Partial<UserPublicProfile>),
      };
      setCurrentProfile(mergedPublic);

      const previousAvatarUrl = currentProfile.avatarUrl;
      if (canWriteUserCloudData(firebaseUser)) {
        try {
          if (Object.keys(publicPatch).length > 0) {
            await updateDoc(doc(db, 'users', uid), {
              ...publicPatch,
              updatedAt: serverTimestamp(),
            });
            if (
              typeof publicPatch.avatarUrl === 'string' &&
              previousAvatarUrl &&
              previousAvatarUrl !== publicPatch.avatarUrl
            ) {
              const oldAvatarObj = extractStorageObjectPath(previousAvatarUrl);
              if (oldAvatarObj && (oldAvatarObj.startsWith('media/images/') || oldAvatarObj.startsWith('avatars/'))) {
                void deleteStorageObjectByRef(oldAvatarObj);
              }
            }
          }

          if (privUpdates) {
            const privRef = doc(db, 'users', uid, 'private', 'info');
            const privSnap = await getDocFromServer(privRef);
            const privPatch: Record<string, unknown> = {};
            if (privUpdates.phone !== undefined) privPatch.phone = privUpdates.phone.slice(0, 38);
            if (privUpdates.legalName !== undefined) privPatch.legalName = privUpdates.legalName.slice(0, 115);
            if (privUpdates.bankName !== undefined) privPatch.bankName = privUpdates.bankName.slice(0, 115);
            if (privUpdates.accountNumber !== undefined) privPatch.accountNumber = privUpdates.accountNumber.slice(0, 28);
            if (privUpdates.accountName !== undefined) privPatch.accountName = privUpdates.accountName.slice(0, 115);

            const nextPriv: UserPrivateInfo = {
              uid,
              email: privateInfo?.email || firebaseUser.email || 'artist@kamweflex.com',
              phone: (privUpdates.phone ?? privateInfo?.phone ?? '').slice(0, 38),
              legalName: (privUpdates.legalName ?? privateInfo?.legalName ?? mergedPublic.displayName).slice(0, 115),
              bankName: (privUpdates.bankName ?? privateInfo?.bankName ?? 'OPay Digital').slice(0, 115),
              accountNumber: (privUpdates.accountNumber ?? privateInfo?.accountNumber ?? '').slice(0, 28),
              accountName: (privUpdates.accountName ?? privateInfo?.accountName ?? mergedPublic.displayName).slice(0, 115),
            };
            setPrivateInfo(nextPriv);

            if (privSnap.exists()) {
              if (Object.keys(privPatch).length > 0) {
                await updateDoc(privRef, {
                  ...privPatch,
                  updatedAt: serverTimestamp(),
                });
              }
            } else {
              await setDoc(privRef, {
                ...nextPriv,
                updatedAt: serverTimestamp(),
              });
            }
          }
        } catch (err) {
          console.warn('Profile save notice:', err);
          pushToast('Could not save profile changes to Kamweflex right now. Please check your connection.', 'warning');
          return;
        }
      }

      pushToast('Profile & avatar updated!', 'success');
    },
    [firebaseUser, currentProfile, privateInfo, isAdmin, masterControls.allowArtistProfileEditing, pushToast]
  );

  // Artist Activation / Listener->Artist Upgrade Request (Enforces Master Control #6 allowArtistSupportRequests)
  const submitArtistActivationRequest = useCallback(
    async (input: {
      stageName: string;
      legalName: string;
      email: string;
      phone: string;
      country: string;
      genre: string;
      note: string;
    }) => {
      if (!firebaseUser || !currentProfile) return;
      if (!isAdmin && !masterControls.allowArtistSupportRequests) {
        pushToast('Artist activation & upgrade requests are currently paused by Kamweflex Admin.', 'error');
        return;
      }

      const reqId = `ver_${currentProfile.uid}_${Date.now()}`;
      const record: VerificationRequest = {
        id: reqId,
        userId: currentProfile.uid,
        stageName: input.stageName.trim().slice(0, 115),
        legalName: input.legalName.trim().slice(0, 115),
        email: input.email.trim().slice(0, 190),
        phone: input.phone.trim().slice(0, 38),
        country: input.country.trim().slice(0, 75),
        genre: input.genre.trim().slice(0, 75),
        note: input.note.trim().slice(0, 580),
        status: 'pending',
        adminAclUids: activeAdminAclUids,
      };

      const isCurrentlyListener = currentProfile.role === 'listener';
      setCloudVerifications((prev) => [record, ...prev]);
      setCurrentProfile((prev) =>
        prev
          ? {
              ...prev,
              stageName: record.stageName,
              artistActivationStatus: 'pending',
            }
          : prev
      );

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          await setDoc(doc(db, 'verificationRequests', reqId), {
            ...record,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'users', currentProfile.uid), {
            stageName: record.stageName,
            artistActivationStatus: 'pending',
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Verification request notice:', err);
        }
      }

      await dispatchAdminAlert({
        type: 'activation',
        title: isCurrentlyListener
          ? '🔄 Listener Requested Approval to Become Artist / Creator'
          : '🔄 Artist Verification Submitted for Review',
        body: `"${record.stageName}" (Legal: ${record.legalName}, Email: ${record.email}, Phone: ${record.phone || 'N/A'}, Genre: ${record.genre})`,
        trackBadge: `Account: ${record.stageName} (${record.country})`,
        uploaderName: record.stageName,
        targetTab: AdminSectionTab.ARTISTS_VERIFICATIONS,
      });

      pushToast(
        isCurrentlyListener
          ? 'Request to become an Artist / Creator sent to Kamweflex Admin! You will be notified once approved.'
          : 'Artist verification request submitted to Kamweflex Admin!',
        'success'
      );
    },
    [
      firebaseUser,
      currentProfile,
      isAdmin,
      masterControls.allowArtistSupportRequests,
      activeAdminAclUids,
      dispatchAdminAlert,
      pushToast,
    ]
  );

  const recordedPaystackRefsRef = useRef<Set<string>>(new Set());

  const verifyAndRecordPaystackDeposit = useCallback(
    async (reference: string, _fallbackAmountNaira?: number): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return false;
      }
      const cleanRef = reference.trim().slice(0, 150);
      if (!cleanRef) return false;
      if (
        recordedPaystackRefsRef.current.has(cleanRef) ||
        transactions.some((t) => t.reference === cleanRef && t.status === 'completed')
      ) {
        pushToast(`Paystack reference ${cleanRef} is already credited to your KFX Wallet.`, 'info');
        return true;
      }

      try {
        // The Worker independently verifies Paystack and atomically credits Firestore.
        // The browser deliberately performs no completed-deposit write or balance increment.
        const verifyRes = await verifyPaystackReferenceWithServer({
          reference: cleanRef,
          userId: currentProfile.uid,
          userName: currentProfile.stageName || currentProfile.displayName,
        });
        if (!verifyRes.ok || !verifyRes.verified) {
          const statusState = verifyRes.paymentStatus;
          if (statusState === 'cancelled') {
            pushToast(verifyRes.error || 'Payment was cancelled on Paystack before completion.', 'info');
          } else if (statusState === 'failed') {
            pushToast(verifyRes.error || 'Paystack reported that this transaction failed. Please retry checkout.', 'error');
          } else {
            pushToast(verifyRes.error || 'Payment is still pending confirmation on Paystack.', 'warning');
          }
          return false;
        }

        const verifiedAmount = Number(verifyRes.amountNaira);
        const creditedCoins = Number(verifyRes.amountCoins);
        const nextBalance = Number(verifyRes.balance);
        const txId = String(verifyRes.transactionId || '');
        if (
          !Number.isSafeInteger(verifiedAmount) || verifiedAmount < 100 ||
          !Number.isFinite(creditedCoins) || creditedCoins <= 0 ||
          !Number.isFinite(nextBalance) || nextBalance < 0 ||
          !/^tx_dep_[a-zA-Z0-9_-]+$/.test(txId)
        ) {
          pushToast('The server returned an incomplete wallet confirmation. Please retry verification.', 'error');
          return false;
        }

        const paymentChannel = verifyRes.channel
          ? verifyRes.channel.replace(/_/g, ' ').toUpperCase()
          : 'PAYSTACK';
        const txRecord: TransactionRecord = {
          id: txId,
          userId: currentProfile.uid,
          userName: (currentProfile.stageName || currentProfile.displayName).slice(0, 130),
          type: 'deposit',
          amountCoins: creditedCoins,
          amountNaira: verifiedAmount,
          status: 'completed',
          reference: cleanRef,
          payoutDestination: `Paystack Verified (${paymentChannel})`,
          adminAclUids: activeAdminAclUids,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        const uiTxRecord: TransactionRecord = {
          ...txRecord,
          amountLocal: verifiedAmount,
          currencyCode: 'NGN',
          exchangeRateToNgn: 1,
          exchangeRateCapturedAtMs: Date.now(),
        };

        recordedPaystackRefsRef.current.add(cleanRef);
        setCloudTransactions((prev) => [
          uiTxRecord,
          ...prev.filter((t) => t.id !== txId && t.reference !== cleanRef),
        ]);
        setCurrentProfile((prev) =>
          prev ? { ...prev, kmCoins: nextBalance, lastDepositTxId: txId } : prev
        );
        setCloudUsers((prev) =>
          prev.map((u) =>
            u.uid === currentProfile.uid ? { ...u, kmCoins: nextBalance, lastDepositTxId: txId } : u
          )
        );

        emitWs('platform:event', {
          kind: 'deposit_completed',
          transaction: uiTxRecord,
          newBalance: nextBalance,
        });

        await dispatchAdminAlert({
          type: 'deposit',
          title: `✅ Auto-Credited Paystack Deposit: ₦${verifiedAmount.toLocaleString()}`,
          body: `Paystack (${paymentChannel}) verified ₦${verifiedAmount.toLocaleString()} and auto-credited +${creditedCoins.toLocaleString()} KM Coins to "${txRecord.userName}" • Ref: ${cleanRef}`,
          trackBadge: `Auto-Credited +${creditedCoins} KM Coins (${txRecord.userName})`,
          uploaderName: txRecord.userName,
          targetTab: AdminSectionTab.ARTISTS_VERIFICATIONS,
        });

        pushToast(
          verifyRes.alreadyVerified
            ? `Paystack payment already credited. Wallet balance: ${nextBalance.toLocaleString()} KM Coins.`
            : `Paystack verified (${paymentChannel})! +${creditedCoins.toLocaleString()} KM Coins (₦${verifiedAmount.toLocaleString()}) added directly to your wallet.`,
          'success'
        );
        return true;
      } catch (error) {
        console.warn('Server-side Paystack deposit verification failed:', error);
        pushToast('Unable to reach the secure Paystack wallet verification endpoint.', 'error');
        return false;
      }
    },
    [
      firebaseUser,
      currentProfile,
      isAdmin,
      transactions,
      activeAdminAclUids,
      emitWs,
      dispatchAdminAlert,
      pushToast,
    ]
  );

  // Paystack Deposit (1 KM Coin = ₦1.00; Enforces Master Control #2 allowArtistPaystackDeposit)
  const createPaystackDeposit = useCallback(
    async (amountNaira: number): Promise<PaystackInitOutcome> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return { mode: 'error' };
      }
      if (!isAdmin && !masterControls.allowArtistPaystackDeposit) {
        pushToast('Paystack Deposits are currently disabled by Admin Master Controls.', 'error');
        return { mode: 'error' };
      }

      try {
        return await initializeAndLaunchPaystackCheckout({
          amountNaira,
          email: firebaseUser.email || 'artist@kamweflex.com',
          userId: currentProfile.uid,
          displayName: currentProfile.displayName,
          onSuccessRef: (paidRef, cleanAmount) => {
            void verifyAndRecordPaystackDeposit(paidRef, cleanAmount);
          },
          onToast: (message, tone) => pushToast(message, tone),
        });
      } catch {
        pushToast('Could not initialize Paystack checkout.', 'error');
        return { mode: 'error' };
      }
    },
    [
      firebaseUser,
      currentProfile,
      isAdmin,
      masterControls.allowArtistPaystackDeposit,
      verifyAndRecordPaystackDeposit,
      pushToast,
    ]
  );

  // Bank Payout / Withdrawal (Dynamic KM Coin -> Naira rate; Enforces Master Control #5 allowArtistBankWithdrawals)
  const requestBankWithdrawal = useCallback(
    async (input: {
      amountCoins: number;
      bankName: string;
      bankCode?: string;
      accountNumber: string;
      accountName: string;
    }) => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        return;
      }
      if (!isAdmin && !masterControls.allowArtistBankWithdrawals) {
        pushToast('Artist Bank Withdrawals are temporarily disabled by Admin Master Controls.', 'error');
        return;
      }

      // Enforce non-withdrawable Admin-gifted coin policy against live server state
      let liveTotalCoins = Number(currentProfile.kmCoins || 0);
      let liveNonWithdrawable = Math.max(0, Number(currentProfile.nonWithdrawableCoins || 0));
      if (canWriteUserCloudData(firebaseUser)) {
        const freshSnap = await getDocFromServer(doc(db, 'users', currentProfile.uid)).catch(() => null);
        if (freshSnap && freshSnap.exists()) {
          liveTotalCoins = Number(freshSnap.data()?.kmCoins || 0);
          liveNonWithdrawable = Math.max(0, Number(freshSnap.data()?.nonWithdrawableCoins || 0));
        }
      }

      const preflight = validateWithdrawalPreflight({
        amountCoins: input.amountCoins,
        minWithdrawalCoins: Number(coinEconomy.minWithdrawalCoins || 100),
        nairaPerCoin: coinEconomy.nairaPerCoin,
        liveTotalCoins,
        liveNonWithdrawableCoins: liveNonWithdrawable,
        bankName: input.bankName,
        bankCode: input.bankCode,
        accountNumber: input.accountNumber,
        accountName: input.accountName,
      });

      if (!preflight.valid) {
        pushToast(preflight.reason || 'Invalid withdrawal request.', 'warning');
        return;
      }

      const {
        cleanCoins: coins,
        cleanAccountNumber: cleanAcctNumber,
        cleanAccountName: cleanAcctName,
        cleanBankName,
        cleanBankCode,
      } = preflight;

      const nairaValue = Math.max(1, Math.round(coinsToNaira(coins, coinEconomy.nairaPerCoin)));
      const txId = `tx_wd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const destination = `${cleanBankName} • ${cleanAcctNumber} • ${cleanAcctName}`.slice(0, 230);
      const txRecord: TransactionRecord = {
        id: txId,
        userId: currentProfile.uid,
        userName: (currentProfile.stageName || currentProfile.displayName).slice(0, 130),
        type: 'withdrawal',
        amountCoins: coins,
        amountNaira: nairaValue,
        status: 'pending',
        reference: `KFX_WD_${Date.now()}`.slice(0, 150),
        payoutDestination: destination,
        bankName: cleanBankName,
        ...(cleanBankCode ? { bankCode: cleanBankCode } : {}),
        accountNumber: cleanAcctNumber,
        accountName: cleanAcctName,
        adminAclUids: activeAdminAclUids,
      };

      const uiTxRecord: TransactionRecord = {
        ...txRecord,
        currencyCode: 'NGN',
        amountLocal: nairaValue,
        exchangeRateToNgn: 1,
        exchangeRateCapturedAtMs: Date.now(),
      };

      setCloudTransactions((prev) => [uiTxRecord, ...prev]);
      emitWs('platform:event', { kind: 'withdrawal_requested', transaction: uiTxRecord });

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          await setDoc(doc(db, 'transactions', txId), {
            ...txRecord,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Withdrawal ledger notice:', err);
        }
      }

      await dispatchAdminAlert({
        type: 'payout',
        title: `💰 New Artist Payout Request: ₦${nairaValue.toLocaleString()}`,
        body: `Artist "${txRecord.userName}" requested withdrawal of ${coins.toLocaleString()} KM Coins (₦${nairaValue.toLocaleString()}) to ${destination}.`,
        trackBadge: `Payout: ₦${nairaValue.toLocaleString()} (${cleanAcctNumber})`,
        uploaderName: txRecord.userName,
        targetTab: AdminSectionTab.ARTISTS_VERIFICATIONS,
      });

      pushToast(
        `Withdrawal request of ${coins.toLocaleString()} KM Coins (₦${nairaValue.toLocaleString()}) sent to Admin for Paystack disbursement!`,
        'success'
      );
    },
    [
      firebaseUser,
      currentProfile,
      isAdmin,
      masterControls.allowArtistBankWithdrawals,
      coinEconomy.minWithdrawalCoins,
      coinEconomy.nairaPerCoin,
      activeAdminAclUids,
      emitWs,
      dispatchAdminAlert,
      pushToast,
    ]
  );

  // Direct Artist <-> Admin Secure Messaging (Enforces Master Control #4 allowArtistDirectMessaging)
  const sendDirectMessage = useCallback(
    async (body: string, targetArtistId?: string, targetArtistName?: string) => {
      if (!firebaseUser || !currentProfile || !body.trim()) return;
      if (!isAdmin && !masterControls.allowArtistDirectMessaging) {
        pushToast('Direct Admin Messaging is currently disabled by Master Controls.', 'error');
        return;
      }

      const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const artistId = isAdmin && targetArtistId ? targetArtistId : currentProfile.uid;
      const artistName =
        isAdmin && targetArtistName
          ? targetArtistName
          : currentProfile.stageName || currentProfile.displayName;

      const msg: DirectMessage = {
        id: msgId,
        artistId,
        artistName: artistName.slice(0, 115),
        senderId: currentProfile.uid,
        senderName: (currentProfile.stageName || currentProfile.displayName).slice(0, 115),
        senderRole: isAdmin ? 'admin' : currentProfile.role,
        body: body.trim().slice(0, 1450),
        read: false,
        adminAclUids: activeAdminAclUids,
      };

      setCloudMessages((prev) => [...prev, msg]);
      emitWs('platform:event', { kind: 'direct_message', message: msg });

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          await setDoc(doc(db, 'messages', msgId), {
            ...msg,
            createdAt: serverTimestamp(),
          });
          if (isAdmin && artistId && artistId !== currentProfile.uid) {
            const notifId = sanitizeId(`unotif_msg_${artistId.slice(0, 10)}_${Date.now()}`);
            const firestoreMsgNotif = {
              id: notifId,
              recipientUid: artistId,
              category: 'message' as const,
              title: `💬 Message from ${msg.senderName}`.slice(0, 140),
              body: msg.body.slice(0, 220),
              deepLinkPage: ActivePageView.ARTIST_DASHBOARD,
              senderUid: currentProfile.uid,
              senderName: msg.senderName.slice(0, 115),
              dedupeKey: `dm_${msgId}`,
              read: false,
            };
            await setDoc(doc(db, 'userNotifications', notifId), {
              ...firestoreMsgNotif,
              createdAt: serverTimestamp(),
            }).catch(() => {});
            const msgNotifHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
            void callExternalApi('/api/notifications/dispatch', {
              service: 'notifications',
              operationLabel: 'Push notification dispatch',
              fetchInit: {
                method: 'POST',
                headers: msgNotifHeaders,
                body: JSON.stringify({ ...firestoreMsgNotif, createdAtMs: Date.now() }),
              },
              toastTone: 'warning',
              toastCooldownMs: 60_000,
            });
          }
        } catch (err) {
          console.warn('Message sync notice:', err);
        }
      }

      if (!isAdmin) {
        const senderLabel = currentProfile.role === 'listener' ? 'Listener' : 'Artist';
        await dispatchAdminAlert({
          type: 'message',
          title: `💬 New Message from ${senderLabel} "${artistName}"`,
          body: msg.body.slice(0, 220),
          trackBadge: 'Direct Message',
          uploaderName: artistName,
          targetTab:
            currentProfile.role === 'listener'
              ? AdminSectionTab.ALL_USERS
              : AdminSectionTab.ARTISTS_VERIFICATIONS,
        });
      }

      pushToast('Message sent securely!', 'success');
    },
    [
      firebaseUser,
      currentProfile,
      isAdmin,
      masterControls.allowArtistDirectMessaging,
      activeAdminAclUids,
      emitWs,
      dispatchAdminAlert,
      pushToast,
    ]
  );

  const markMessageRead = useCallback(
    async (msgId: string) => {
      setCloudMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, read: true } : m)));
      if (canWriteUserCloudData(firebaseUser)) {
        await updateDoc(doc(db, 'messages', msgId), { read: true }).catch(() => {});
      }
    },
    [firebaseUser]
  );

  const markAllMyMessagesRead = useCallback(async () => {
    const myUid = currentProfile?.uid || firebaseUser?.uid;
    if (!myUid) return;
    const unreadIncoming = cloudMessages.filter(
      (m) => m.artistId === myUid && m.senderId !== myUid && !m.read
    );
    if (unreadIncoming.length === 0) return;

    const idSet = new Set(unreadIncoming.map((m) => m.id));
    setCloudMessages((prev) =>
      prev.map((m) => (idSet.has(m.id) ? { ...m, read: true } : m))
    );

    if (canWriteUserCloudData(firebaseUser)) {
      const batch = writeBatch(db);
      unreadIncoming.slice(0, 350).forEach((m) => {
        batch.update(doc(db, 'messages', m.id), { read: true });
      });
      await batch.commit().catch(() => {
        unreadIncoming.forEach((m) => {
          void updateDoc(doc(db, 'messages', m.id), { read: true }).catch(() => {});
        });
      });
    }
  }, [currentProfile?.uid, firebaseUser, cloudMessages]);

  // Admin: Moderate Track (Approve / Reject with Reason / Suspend / Unsuspend / Rank / Feature / Mark Premium)
  const moderateTrack = useCallback(
    async (
      trackId: string,
      updates: Partial<
        Pick<Track, 'status' | 'featured' | 'rank' | 'flagged' | 'rejectionReason' | 'isPremium'>
      >
    ) => {
      if (!isAdmin) return;
      const existing = tracks.find((t) => t.id === trackId);
      if (!existing) return;

      const sanitizedUpdates: Partial<
        Pick<Track, 'status' | 'featured' | 'rank' | 'flagged' | 'rejectionReason' | 'isPremium'>
      > = { ...updates };

      if (updates.status === 'approved') {
        sanitizedUpdates.rejectionReason = '';
      } else if (updates.status === 'rejected') {
        sanitizedUpdates.rejectionReason = (
          updates.rejectionReason?.trim() ||
          'Track did not meet Kamweflex 320kbps audio quality or metadata guidelines.'
        ).slice(0, 580);
      }

      setCloudTracks((prev) => {
        const updated = prev.map((t) => (t.id === trackId ? { ...t, ...sanitizedUpdates } : t));
        persistCachedApprovedTracks(updated.filter((t) => t.status === 'approved'));
        return updated;
      });

      emitWs('platform:event', {
        kind: 'track_moderated',
        trackId,
        uploaderId: existing.uploaderId,
        title: existing.title,
        updates: sanitizedUpdates,
      });

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          await updateDoc(doc(db, 'tracks', trackId), {
            ...sanitizedUpdates,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Moderation cloud update notice:', err);
        }
      }

      // Send official real-time notification message to the uploader when approved or rejected
      if (
        (updates.status === 'approved' || updates.status === 'rejected') &&
        existing.uploaderId &&
        !existing.uploaderId.startsWith('editorial-')
      ) {
        const noticeId = `msg_mod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const senderUid = currentProfile?.uid || firebaseUser?.uid || 'admin';
        const senderDisplay = (currentProfile?.displayName || 'Kamweflex Admin').slice(0, 115);
        const noticeBody =
          updates.status === 'approved'
            ? `✅ Official Approval Notice: Your track "${existing.title}" has been approved by Admin and is now live on Kamweflex.com!`
            : `❌ Track Rejection Notice for "${existing.title}": ${sanitizedUpdates.rejectionReason}`;

        const noticeMsg: DirectMessage = {
          id: noticeId,
          artistId: existing.uploaderId,
          artistName: (existing.uploaderName || existing.artistName).slice(0, 115),
          senderId: senderUid,
          senderName: senderDisplay,
          senderRole: 'admin',
          body: noticeBody.slice(0, 1450),
          read: false,
          adminAclUids: activeAdminAclUids,
        };

        setCloudMessages((prev) => [...prev, noticeMsg]);
        emitWs('platform:event', { kind: 'direct_message', message: noticeMsg });

        if (canWriteUserCloudData(firebaseUser)) {
          await setDoc(doc(db, 'messages', noticeId), {
            ...noticeMsg,
            createdAt: serverTimestamp(),
          }).catch(() => {});

          if (updates.status === 'approved' && existing.status !== 'approved') {
            const relNotifId = sanitizeId(`unotif_rel_${trackId.slice(0, 18)}_${Date.now()}`);
            const relDoc = {
              id: relNotifId,
              recipientUid: 'all',
              category: 'new_release' as const,
              title: `🔥 New ${existing.mediaType === 'video' ? 'Video' : 'Song'}: ${existing.title}`.slice(0, 140),
              body: `${existing.artistName} just dropped "${existing.title}" (${existing.genre}). Tap to stream now!`.slice(0, 320),
              ...(existing.coverUrl && !existing.coverUrl.startsWith('data:')
                ? { imageUrl: existing.coverUrl.slice(0, 1500) }
                : {}),
              deepLinkPage:
                existing.mediaType === 'video' ? ActivePageView.VIDEOS : ActivePageView.HOME,
              relatedTrackId: trackId,
              dedupeKey: `new_rel_${trackId}`,
              senderUid,
              senderName: senderDisplay,
              read: false,
            };
            await setDoc(doc(db, 'userNotifications', relNotifId), {
              ...relDoc,
              createdAt: serverTimestamp(),
            }).catch(() => {});
            const relNotifHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
            void callExternalApi('/api/notifications/dispatch', {
              service: 'notifications',
              operationLabel: 'Release notification dispatch',
              fetchInit: {
                method: 'POST',
                headers: relNotifHeaders,
                body: JSON.stringify({ ...relDoc, createdAtMs: Date.now() }),
              },
              toastTone: 'warning',
              toastCooldownMs: 60_000,
            });
          }
        }
      }

      await recordAuditLog(
        'TRACK_MODERATION',
        `Updated "${existing.title}" (${trackId}): ${JSON.stringify(sanitizedUpdates)}`
      );
      pushToast(
        updates.status === 'approved'
          ? `Approved "${existing.title}" — removed from unapproved queue and published live!`
          : updates.status === 'rejected'
          ? `Rejected "${existing.title}" and sent rejection reason to ${existing.uploaderName}.`
          : `Updated "${existing.title}" successfully.`,
        'success'
      );
    },
    [
      isAdmin,
      tracks,
      currentProfile,
      activeAdminAclUids,
      emitWs,
      firebaseUser,
      recordAuditLog,
      pushToast,
    ]
  );

  const deleteTrackPermanently = useCallback(
    async (trackId: string, opts?: { skipConfirm?: boolean }) => {
      const target = tracks.find((t) => t.id === trackId);
      const isOwnTrack = Boolean(
        currentProfile?.uid &&
          target &&
          target.uploaderId === currentProfile.uid &&
          target.status !== 'suspended'
      );
      if (!isAdmin && !isOwnTrack) return;

      // Premium approved releases are permanent forever on Kamweflex (cannot be deleted by uploaders or delegated moderators)
      if (target?.isPremium && target.status === 'approved' && !isSuperAdmin) {
        pushToast(
          `"${target.title}" is a Permanent Premium Release on Kamweflex and lasts forever on the platform.`,
          'warning'
        );
        return;
      }

      if (!opts?.skipConfirm) {
        const confirmed = await requestConfirmation({
          title: 'Are you sure you want to delete permanently?',
          message: target?.isPremium
            ? `Are you sure you want to delete permanently? "${target.title}" (${target.artistName}) is a Premium release and will be permanently erased from Kamweflex servers.`
            : `Are you sure you want to delete permanently? "${
                target?.title || trackId
              }"${target?.artistName ? ` by ${target.artistName}` : ''} and its stored media files will be permanently erased from the server.`,
          confirmLabel: 'Yes',
          cancelLabel: 'No',
          tone: 'danger',
        });
        if (!confirmed) return;
      }

      setCloudTracks((prev) => {
        const updated = prev.filter((t) => t.id !== trackId);
        persistCachedApprovedTracks(updated.filter((t) => t.status === 'approved'));
        return updated;
      });

      if (currentTrack?.id === trackId) {
        exitPlayer();
      }
      if (currentVideo?.id === trackId) {
        exitVideoPlayer();
      }

      if (canWriteUserCloudData(firebaseUser)) {
        await deleteDoc(doc(db, 'tracks', trackId)).catch(() => {});
      }

      // Permanently purge associated Cloud Storage objects + vault chunks + server disk files when Admin or owner deletes!
      if (target) {
        const candidateUrls = [
          target.storagePath,
          target.coverStoragePath,
          target.audioUrl,
          target.videoUrl,
          target.canvasVideoUrl,
          target.coverUrl,
          target.originalAudioUrl,
          target.originalCoverUrl,
          target.processedAudioUrl,
          target.processedCoverUrl,
        ].filter((u): u is string => Boolean(u && typeof u === 'string'));

        const storageObjectsToDelete = Array.from(
          new Set(
            candidateUrls
              .map((u) => extractStorageObjectPath(u))
              .filter((p): p is string => Boolean(p))
          )
        );
        if (storageObjectsToDelete.length > 0) {
          await Promise.allSettled(
            storageObjectsToDelete.map((objectPath) => deleteStorageObjectByRef(objectPath))
          );
        }

        const vaultIds = new Set<string>();
        for (const u of candidateUrls) {
          const m1 = u.match(/mediaFiles\/([a-zA-Z0-9_-]{4,100})/);
          if (m1?.[1]) vaultIds.add(m1[1]);
          const m2 = u.match(/\/api\/media\/([a-zA-Z0-9_-]{4,100})/);
          if (m2?.[1]) vaultIds.add(m2[1]);
        }

        if (canWriteUserCloudData(firebaseUser) && vaultIds.size > 0) {
          for (const mid of vaultIds) {
            try {
              const chunkDocs = await fetchAllWithCursorPagination({
                colRef: collection(db, 'mediaFiles', mid, 'chunks'),
                pageSize: 200,
                maxPages: 2,
                label: 'purge:media_chunks',
              });
              await Promise.allSettled(chunkDocs.map((d) => deleteDoc(d.ref)));
              await deleteDoc(doc(db, 'mediaFiles', mid)).catch(() => {});
            } catch {
              // ignore non-critical chunk cleanup warning
            }
          }
        }

        if (candidateUrls.length > 0) {
          const purgeHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
          void callExternalApi('/api/admin/purge-media', {
            service: 'media',
            operationLabel: 'Media storage cleanup',
            fetchInit: {
              method: 'POST',
              headers: purgeHeaders,
              body: JSON.stringify({ urls: candidateUrls, mediaIds: Array.from(vaultIds) }),
            },
            toastTone: 'warning',
            toastCooldownMs: 60_000,
          });
        }
      }

      if (isAdmin) {
        await recordAuditLog(
          'TRACK_DELETED',
          `Permanently deleted track "${target?.title || trackId}" and server media files.`
        );
      }
      pushToast(`Permanently deleted "${target?.title || trackId}" from Kamweflex servers.`, 'info');
    },
    [
      isAdmin,
      isSuperAdmin,
      currentProfile?.uid,
      tracks,
      currentTrack,
      currentVideo,
      exitPlayer,
      exitVideoPlayer,
      firebaseUser,
      requestConfirmation,
      recordAuditLog,
      pushToast,
    ]
  );

  // Admin: Toggle 7 Master Controls
  const toggleMasterControl = useCallback(
    async (key: keyof MasterControls) => {
      if (!isAdmin) return;
      let baseControls = masterControls;
      if (!controlsLoaded) {
        try {
          const snap = await getDocFromServer(doc(db, 'settings', 'master-controls'));
          if (snap.exists() && snap.data()?.payload) {
            baseControls = {
              ...DEFAULT_MASTER_CONTROLS,
              ...(snap.data().payload as Partial<MasterControls>),
            };
          }
          setControlsLoaded(true);
        } catch {
          pushToast('Please wait for Master Controls to finish syncing from Kamweflex first.', 'warning');
          return;
        }
      }

      const next: MasterControls = { ...baseControls, [key]: !baseControls[key] };
      setMasterControls(next);
      emitWs('platform:event', { kind: 'master_controls_synced', controls: next });

      if (canWriteUserCloudData(firebaseUser) && firebaseUser) {
        const uid = firebaseUser.uid;
        try {
          await setDoc(doc(db, 'settings', 'master-controls'), {
            kind: 'master_controls',
            payload: next,
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Master controls sync notice:', err);
        }
      }

      await recordAuditLog(
        'MASTER_CONTROL_TOGGLED',
        `Set ${key} = ${String(next[key])}`
      );
      pushToast(`Master Control "${key}" is now ${next[key] ? 'ENABLED' : 'LOCKED'}.`, 'success');
    },
    [isAdmin, masterControls, controlsLoaded, emitWs, firebaseUser, recordAuditLog, pushToast]
  );

  // Admin: Save Native Android APK Download Link & Version to Master Controls
  const saveAndroidApkSettings = useCallback(
    async (apkUrl: string, apkVersion = '2.5.5'): Promise<boolean> => {
      if (!isAdmin) return false;
      const trimmedUrl = apkUrl.trim();
      if (
        trimmedUrl &&
        !/^(https?:\/\/|\/)/i.test(trimmedUrl)
      ) {
        pushToast('Enter a valid https:// URL or relative path like /kamweflex.apk.', 'warning');
        return false;
      }
      const next: MasterControls = {
        ...masterControls,
        androidApkUrl: trimmedUrl || '/kamweflex.apk',
        androidApkVersion: apkVersion.trim() || '2.5.5',
      };
      setMasterControls(next);
      emitWs('platform:event', { kind: 'master_controls_synced', controls: next });

      if (canWriteUserCloudData(firebaseUser) && firebaseUser) {
        try {
          await setDoc(doc(db, 'settings', 'master-controls'), {
            kind: 'master_controls',
            payload: next,
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Android APK settings sync notice:', err);
          pushToast('Saved locally; cloud sync requires Admin Firestore permissions.', 'warning');
          return false;
        }
      }
      await recordAuditLog(
        'ANDROID_APK_LINK_UPDATED',
        `Updated native Android APK link to ${trimmedUrl || '(default /kamweflex.apk)'} (v${next.androidApkVersion})`
      );
      pushToast('Native Android APK download link updated across Artist Dashboards!', 'success');
      return true;
    },
    [isAdmin, masterControls, emitWs, firebaseUser, recordAuditLog, pushToast]
  );

  // Admin: Save KM Coin Economy Pricing, Free Upload Policy & Naira Conversion Rate
  const saveCoinEconomySettings = useCallback(
    async (next: CoinEconomySettings): Promise<boolean> => {
      if (!isAdmin) return false;
      const safeMode: CoinEconomySettings['freeUploadMode'] =
        next.freeUploadMode === 'paid' || next.freeUploadMode === 'disabled'
          ? next.freeUploadMode
          : 'free';

      const safeCoinUnits = Math.max(0.01, Number(next.coinUnitAmount || 1));
      const safeNairaUnits = Math.max(
        0.01,
        Number(
          next.nairaUnitAmount ??
            Number((getSafeNairaRate(next.nairaPerCoin) * safeCoinUnits).toFixed(4))
        )
      );
      const computedRate = getSafeNairaRate(
        Number((safeNairaUnits / safeCoinUnits).toFixed(6)) || next.nairaPerCoin
      );

      const sanitized: CoinEconomySettings = {
        nairaPerCoin: computedRate,
        coinUnitAmount: Number(safeCoinUnits.toFixed(4)),
        nairaUnitAmount: Number(safeNairaUnits.toFixed(4)),
        freeUploadMode: safeMode,
        standardUploadFeeCoins: Math.max(0, Number(next.standardUploadFeeCoins ?? 200)),
        standardVideoUploadFeeCoins: Math.max(0, Number(next.standardVideoUploadFeeCoins ?? 300)),
        freeStreamArtistEarnCoins: Math.min(500, Math.max(0.01, Number(next.freeStreamArtistEarnCoins || 1))),
        freeVideoStreamArtistEarnCoins: Math.min(500, Math.max(0.01, Number(next.freeVideoStreamArtistEarnCoins || 2))),
        premiumUploadFeeCoins: Math.max(0, Number(next.premiumUploadFeeCoins ?? 2000)),
        premiumVideoUploadFeeCoins: Math.max(0, Number(next.premiumVideoUploadFeeCoins ?? 2500)),
        premiumStreamTotalCoins: Math.max(4, Number(next.premiumStreamTotalCoins ?? 50)),
        premiumStreamArtistShareCoins: Math.max(0, Number(next.premiumStreamArtistShareCoins ?? 20)),
        premiumVideoStreamTotalCoins: Math.max(4, Number(next.premiumVideoStreamTotalCoins ?? 60)),
        premiumVideoStreamArtistShareCoins: Math.max(0, Number(next.premiumVideoStreamArtistShareCoins ?? 25)),
        downloadChargeCoins: Math.max(1, Number(next.downloadChargeCoins ?? 100)),
        downloadArtistShareCoins: Math.max(0, Number(next.downloadArtistShareCoins ?? 40)),
        videoDownloadChargeCoins: Math.max(1, Number(next.videoDownloadChargeCoins ?? 150)),
        videoDownloadArtistShareCoins: Math.max(0, Number(next.videoDownloadArtistShareCoins ?? 60)),
        minWithdrawalCoins: Math.max(1, Number(next.minWithdrawalCoins ?? 100)),
        minSyncGiftCoins: Math.max(1, Number(next.minSyncGiftCoins ?? 1)),
        liveGiftCommissionPercent: 10,
      };
      if (sanitized.premiumStreamArtistShareCoins > sanitized.premiumStreamTotalCoins) {
        sanitized.premiumStreamArtistShareCoins = sanitized.premiumStreamTotalCoins;
      }
      if (sanitized.premiumVideoStreamArtistShareCoins > sanitized.premiumVideoStreamTotalCoins) {
        sanitized.premiumVideoStreamArtistShareCoins = sanitized.premiumVideoStreamTotalCoins;
      }
      if (sanitized.downloadArtistShareCoins > sanitized.downloadChargeCoins) {
        sanitized.downloadArtistShareCoins = sanitized.downloadChargeCoins;
      }
      if (sanitized.videoDownloadArtistShareCoins > sanitized.videoDownloadChargeCoins) {
        sanitized.videoDownloadArtistShareCoins = sanitized.videoDownloadChargeCoins;
      }

      if (!coinEconomyLoaded) {
        setCoinEconomyLoaded(true);
      }

      if (canWriteUserCloudData(firebaseUser) && firebaseUser) {
        try {
          await setDoc(doc(db, 'settings', 'coin-economy'), {
            kind: 'coin_economy',
            payload: sanitized,
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Coin economy save error:', err);
          pushToast('Could not save KM Coin economy settings to Kamweflex.', 'error');
          return false;
        }
      }

      setCoinEconomy(sanitized);
      emitWs('platform:event', { kind: 'coin_economy_synced', economy: sanitized });
      await recordAuditLog(
        'COIN_ECONOMY_UPDATED',
        `Conversion: ${sanitized.coinUnitAmount} KM Coin(s) = ₦${sanitized.nairaUnitAmount} (1 Coin = ₦${sanitized.nairaPerCoin}), FreeUploadMode: ${sanitized.freeUploadMode}, AudioPremUpload: ${sanitized.premiumUploadFeeCoins}, VideoPremUpload: ${sanitized.premiumVideoUploadFeeCoins}`
      );
      pushToast('KM Coin conversion, desired upload prices & economy settings saved live!', 'success');
      return true;
    },
    [isAdmin, coinEconomyLoaded, firebaseUser, emitWs, recordAuditLog, pushToast]
  );

  // Admin: Save & Live-Sync Toast Pop-Up Notification Control Settings (Strictly Isolated from Profile Notifications)
  const saveToastPopupSettings = useCallback(
    async (next: ToastPopupSettings): Promise<boolean> => {
      if (!isAdmin) {
        pushToast(
          'Unauthorized: Only Kamweflex Administrators may update Toast Pop-up Notification settings.',
          'error',
          { bypassAdminGate: true }
        );
        return false;
      }

      const actorUid = firebaseUser?.uid || currentProfile?.uid || 'admin';
      const actorName = (
        currentProfile?.stageName ||
        currentProfile?.displayName ||
        firebaseUser?.email ||
        'Kamweflex Admin'
      ).slice(0, 115);
      const nowIso = new Date().toISOString();

      const merged = mergeToastPopupSettings({
        ...next,
        updatedBy: actorUid,
        updatedByName: actorName,
        updatedAtIso: nowIso,
      });

      if (canWriteUserCloudData(firebaseUser) && firebaseUser) {
        try {
          await setDoc(doc(db, 'toastPopupConfig', 'global'), {
            ...merged,
            id: 'global',
            updatedBy: actorUid,
            updatedByName: actorName,
            updatedAtIso: nowIso,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Toast popup settings save error:', err);
          pushToast(
            'Could not save Toast Pop-up Notification settings to Kamweflex right now.',
            'error',
            { bypassAdminGate: true }
          );
          return false;
        }
      }

      toastPopupSettingsRef.current = merged;
      setToastPopupSettings(merged);
      persistCachedToastPopupSettings(merged);
      emitWs('platform:event', { kind: 'toast_popup_config_synced', settings: merged });

      const enabledCount = Object.values(merged.activities).filter(Boolean).length;
      await recordAuditLog(
        'TOAST_POPUP_SETTINGS_UPDATED',
        `Toast Pop-up Controls synced live (${enabledCount} enabled activities, ${merged.durationSec}s, ${merged.position}, sound=${merged.soundEnabled}, anim=${merged.animationEnabled}).`
      );
      pushToast(
        'Toast Pop-up Notification controls saved & synced live across all active sessions!',
        'success',
        { bypassAdminGate: true }
      );
      return true;
    },
    [isAdmin, firebaseUser, currentProfile, emitWs, recordAuditLog, pushToast]
  );

  // Immutable Cloud Version Snapshot Helper (/songLyrics/{songId}/versions/{versionId})
  // Never overwrites the sole saved copy of an existing approved/published/synced lyrics version.
  const archiveSongLyricsVersion = useCallback(
    async (songId: string, existingRec: SongLyricsRecord | undefined, label: string): Promise<void> => {
      if (!existingRec || !firebaseUser || !canWriteUserCloudData(firebaseUser)) return;
      if (
        (!Array.isArray(existingRec.syncedLyrics) || existingRec.syncedLyrics.length === 0) &&
        !String(existingRec.lyricsText || '').trim()
      ) {
        return;
      }
      const actorRole: 'artist' | 'admin' = isAdmin ? 'admin' : 'artist';
      if (actorRole === 'artist' && existingRec.artistId !== firebaseUser.uid) return;

      const actorName = (
        currentProfile?.stageName ||
        currentProfile?.displayName ||
        firebaseUser.email ||
        (isAdmin ? 'Kamweflex Admin' : 'Kamweflex Artist')
      ).slice(0, 115);
      const versionNumber = Math.max(1, Number(existingRec.version || 1));
      const versionId = sanitizeId(
        `ver_v${versionNumber}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
      );
      const nowIso = new Date().toISOString();
      const prevStatus: Exclude<LyricsSyncStatus, 'not_synced'> =
        existingRec.status &&
        ['draft', 'synced', 'pending_review', 'published', 'rejected'].includes(existingRec.status)
          ? existingRec.status
          : 'draft';
      const syncMethod: LyricsSyncMethod =
        existingRec.synchronizationMethod &&
        ['ai', 'tap', 'manual', 'word'].includes(existingRec.synchronizationMethod)
          ? existingRec.synchronizationMethod
          : 'ai';
      const syncedCopy = Array.isArray(existingRec.syncedLyrics)
        ? existingRec.syncedLyrics.slice(0, 400)
        : [];
      const hasManual =
        Boolean(existingRec.hasManualEdits) || syncedCopy.some((l) => Boolean(l.manuallyEdited));
      const wordEnabled =
        Boolean(existingRec.wordSyncEnabled) ||
        syncMethod === 'word' ||
        syncedCopy.some((l) => Array.isArray(l.words) && l.words.length > 0);

      try {
        await setDoc(doc(db, 'songLyrics', songId, 'versions', versionId), {
          id: versionId,
          songId,
          artistId: existingRec.artistId || firebaseUser.uid,
          versionNumber,
          label: String(label || `Version v${versionNumber}`).slice(0, 175),
          lyricsText: String(existingRec.lyricsText || '').slice(0, 20000),
          syncedLyrics: syncedCopy,
          synchronizationMethod: syncMethod,
          wordSyncEnabled: wordEnabled,
          hasManualEdits: hasManual,
          previousStatus: prevStatus,
          actorUid: firebaseUser.uid,
          actorName: actorName || 'User',
          actorRole,
          adminAclUids: activeAdminAclUids,
          createdAtIso: nowIso,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Archive song lyrics version snapshot warning:', err);
      }
    },
    [firebaseUser, isAdmin, currentProfile, activeAdminAclUids]
  );

  // Admin: Save, Apply, or Reset Karaoke AI Sync Configuration (/settings/karaoke-ai-config + server cache)
  const saveKaraokeAiConfig = useCallback(
    async (
      next: KaraokeAiSyncSettings,
      mode: 'save' | 'apply' | 'reset' = 'save'
    ): Promise<boolean> => {
      if (!isAdmin || !firebaseUser) {
        pushToast('Only authorized Administrators can modify Karaoke AI Sync settings.', 'error');
        return false;
      }

      const adminName = (
        currentProfile?.stageName ||
        currentProfile?.displayName ||
        firebaseUser.email ||
        'Kamweflex Admin'
      ).slice(0, 115);
      const nowIso = new Date().toISOString();

      const sanitized: KaraokeAiSyncSettings = {
        maxAudioMb: Math.max(1, Math.min(200, Math.round(Number(next.maxAudioMb) || 25))),
        maxDurationSec: Math.max(15, Math.min(7200, Math.round(Number(next.maxDurationSec) || 600))),
        hourlyLimitEnabled: Boolean(next.hourlyLimitEnabled),
        hourlyLimit: Math.max(1, Math.min(5000, Math.round(Number(next.hourlyLimit) || 12))),
        dailyLimitEnabled: Boolean(next.dailyLimitEnabled),
        dailyLimit: Math.max(1, Math.min(50000, Math.round(Number(next.dailyLimit) || 40))),
        chargeCoinsEnabled: Boolean(next.chargeCoinsEnabled),
        coinCost: Math.max(0, Math.min(100000, Number(Number(next.coinCost || 0).toFixed(2)))),
        chargeMode:
          next.chargeMode === 'per_request' ||
          next.chargeMode === 'per_song' ||
          next.chargeMode === 'per_successful_sync'
            ? next.chargeMode
            : 'per_successful_sync',
        freeForVerifiedArtists: Boolean(next.freeForVerifiedArtists),
        freeTrialEnabled: Boolean(next.freeTrialEnabled),
        freeTrialLimit: Math.max(0, Math.min(500, Math.round(Number(next.freeTrialLimit) || 0))),
        failedRequestRefund: Boolean(next.failedRequestRefund),
        requireApproval: Boolean(next.requireApproval),
        updatedBy: firebaseUser.uid,
        updatedByName: adminName,
        updatedAtIso: nowIso,
      };

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          await setDoc(doc(db, 'settings', 'karaoke-ai-config'), {
            kind: 'karaoke_ai_config',
            payload: sanitized,
            updatedBy: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Karaoke AI config Firestore save error:', err);
          pushToast('Failed to save Karaoke AI configuration to Firestore.', 'error');
          return false;
        }
      }

      setKaraokeAiConfig(sanitized);
      emitWs('platform:event', { kind: 'karaoke_ai_config_synced', config: sanitized });

      try {
        const idToken = await firebaseUser.getIdToken();
        await callExternalApi('/api/admin/karaoke/config-sync', {
          service: 'gemini',
          operationLabel: 'Karaoke AI configuration sync',
          fetchInit: {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ config: sanitized }),
          },
          toastTone: 'warning',
          toastCooldownMs: 60_000,
        });
      } catch {
        // Live server also reads directly from Firestore REST v1 if token refresh is offline
      }

      const modeVerb =
        mode === 'reset'
          ? 'Reset to default'
          : mode === 'apply'
          ? 'Applied live'
          : 'Saved';
      await recordAuditLog(
        mode === 'reset' ? 'KARAOKE_AI_CONFIG_RESET' : 'KARAOKE_AI_CONFIG_UPDATED',
        `${modeVerb} Karaoke AI Sync settings (maxAudio: ${sanitized.maxAudioMb}MB, maxDur: ${sanitized.maxDurationSec}s, hourly: ${
          sanitized.hourlyLimitEnabled ? sanitized.hourlyLimit : 'Unlimited'
        }, daily: ${
          sanitized.dailyLimitEnabled ? sanitized.dailyLimit : 'Unlimited'
        }, chargeCoins: ${sanitized.chargeCoinsEnabled ? `${sanitized.coinCost} (${sanitized.chargeMode})` : 'OFF'}, requireApproval: ${sanitized.requireApproval}).`
      );
      pushToast(
        mode === 'reset'
          ? 'Karaoke AI Sync configuration reset to defaults and applied live.'
          : mode === 'apply'
          ? 'Karaoke AI Sync configuration applied immediately across all artist sessions!'
          : 'Karaoke AI Sync configuration saved!',
        'success',
        { bypassAdminGate: true }
      );
      return true;
    },
    [isAdmin, firebaseUser, currentProfile, emitWs, recordAuditLog, pushToast]
  );

  // Artist: Atomically deduct KM Coins for AI Lyrics Synchronization
  const chargeCoinsForAiSync = useCallback(
    async (
      songId: string,
      trackTitle: string,
      amountCoins: number
    ): Promise<{ ok: boolean; txId?: string; error?: string }> => {
      if (!firebaseUser || !currentProfile) {
        return { ok: false, error: 'Sign in required.' };
      }
      const cleanCoins = Number(Number(amountCoins || 0).toFixed(2));
      if (cleanCoins <= 0) {
        return { ok: true };
      }
      if (!canWriteUserCloudData(firebaseUser)) {
        return { ok: false, error: 'Authenticated account required for KM Coin billing.' };
      }

      const uid = firebaseUser.uid;
      const lockKey = `${uid}:${sanitizeId(songId)}`;
      if (aiSyncCoinLockRef.current.has(lockKey)) {
        return {
          ok: false,
          error: 'An AI Sync coin transaction is already in progress for this song.',
        };
      }
      aiSyncCoinLockRef.current.add(lockKey);

      const txId = sanitizeId(
        `tx_aisync_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      );
      const rate = getSafeNairaRate(coinEconomy.nairaPerCoin);
      const amountNaira = Math.max(1, Number((cleanCoins * rate).toFixed(2)));
      const userNameVal = (
        currentProfile.stageName ||
        currentProfile.displayName ||
        'Kamweflex Artist'
      ).slice(0, 130);

      try {
        await runTransaction(db, async (tx) => {
          const userRef = doc(db, 'users', uid);
          const userSnap = await tx.get(userRef);
          if (!userSnap.exists()) {
            throw new Error('Artist wallet profile not found.');
          }
          const uData = userSnap.data() as UserPublicProfile;
          if (uData.status !== 'active') {
            throw new Error('Wallet transactions are unavailable while account is restricted.');
          }
          const curCoins = Number(uData.kmCoins || 0);
          if (curCoins < cleanCoins) {
            throw new Error(
              `Insufficient KM Coins: ${cleanCoins} KM Coins required for AI Sync, you have ${curCoins.toFixed(
                2
              )} KM Coins.`
            );
          }
          const nextCoins = Math.max(0, Number((curCoins - cleanCoins).toFixed(2)));
          const curNW = Math.max(0, Number(uData.nonWithdrawableCoins || 0));
          const nextNW = Math.min(nextCoins, curNW);

          const userUpdates: Record<string, unknown> = {
            kmCoins: nextCoins,
            lastWalletTxId: txId,
            updatedAt: serverTimestamp(),
          };
          if (typeof uData.nonWithdrawableCoins === 'number') {
            userUpdates.nonWithdrawableCoins = nextNW;
          }

          tx.update(userRef, userUpdates);
          tx.set(doc(db, 'transactions', txId), {
            id: txId,
            userId: uid,
            userName: userNameVal,
            type: 'ai_lyrics_sync',
            amountCoins: cleanCoins,
            amountNaira,
            status: 'completed',
            reference: `AI Lyrics Sync: "${String(trackTitle || songId).slice(0, 95)}"`,
            trackId: sanitizeId(songId),
            adminAclUids: activeAdminAclUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        setCurrentProfile((prev) =>
          prev
            ? {
                ...prev,
                kmCoins: Math.max(0, Number(((prev.kmCoins || 0) - cleanCoins).toFixed(2))),
                lastWalletTxId: txId,
              }
            : prev
        );
        return { ok: true, txId };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to process KM Coin charge.';
        return { ok: false, error: msg };
      } finally {
        aiSyncCoinLockRef.current.delete(lockKey);
      }
    },
    [firebaseUser, currentProfile, coinEconomy.nairaPerCoin, activeAdminAclUids]
  );

  // Artist: Atomically refund KM Coins when AI Sync fails and failedRequestRefund is enabled
  const refundCoinsForFailedAiSync = useCallback(
    async (
      songId: string,
      trackTitle: string,
      syncTxId: string,
      amountCoins: number,
      telemetryEventId?: string
    ): Promise<boolean> => {
      if (!firebaseUser || !currentProfile || !syncTxId.startsWith('tx_aisync_')) return false;
      const cleanCoins = Number(Number(amountCoins || 0).toFixed(2));
      if (cleanCoins <= 0 || !canWriteUserCloudData(firebaseUser)) return false;

      const uid = firebaseUser.uid;
      const refundTxId = `tx_airf_${syncTxId}`;
      const rate = getSafeNairaRate(coinEconomy.nairaPerCoin);
      const amountNaira = Math.max(1, Number((cleanCoins * rate).toFixed(2)));
      const userNameVal = (
        currentProfile.stageName ||
        currentProfile.displayName ||
        'Kamweflex Artist'
      ).slice(0, 130);

      try {
        await runTransaction(db, async (tx) => {
          const userRef = doc(db, 'users', uid);
          const refundRef = doc(db, 'transactions', refundTxId);
          const [userSnap, existingRefundSnap] = await Promise.all([
            tx.get(userRef),
            tx.get(refundRef),
          ]);
          if (existingRefundSnap.exists() || !userSnap.exists()) {
            return;
          }
          const uData = userSnap.data() as UserPublicProfile;
          const curCoins = Number(uData.kmCoins || 0);
          const nextCoins = Number((curCoins + cleanCoins).toFixed(2));

          tx.update(userRef, {
            kmCoins: nextCoins,
            lastRefundTxId: refundTxId,
            updatedAt: serverTimestamp(),
          });
          tx.set(refundRef, {
            id: refundTxId,
            userId: uid,
            userName: userNameVal,
            type: 'ai_lyrics_refund',
            amountCoins: cleanCoins,
            amountNaira,
            status: 'completed',
            reference: `Auto-Refund (Failed AI Sync): "${String(trackTitle || songId).slice(0, 85)}"`,
            trackId: sanitizeId(songId),
            relatedSyncTxId: syncTxId,
            adminAclUids: activeAdminAclUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        setCurrentProfile((prev) =>
          prev
            ? {
                ...prev,
                kmCoins: Number(((prev.kmCoins || 0) + cleanCoins).toFixed(2)),
                lastRefundTxId: refundTxId,
              }
            : prev
        );

        try {
          const idToken = await firebaseUser.getIdToken();
          await callExternalApi('/api/lyrics/ai-sync/record-billing', {
            service: 'gemini',
            operationLabel: 'AI Sync billing reconciliation',
            fetchInit: {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                kind: 'refund',
                txId: refundTxId,
                eventId: telemetryEventId,
                songId,
              }),
            },
            toastTone: 'warning',
            toastCooldownMs: 60_000,
          });
        } catch {
          // non-blocking telemetry update
        }

        pushToast(
          `Automatic Refund: ${cleanCoins} KM Coins returned to your wallet after failed AI Sync.`,
          'info'
        );
        return true;
      } catch (err) {
        console.warn('AI Sync coin refund error:', err);
        return false;
      }
    },
    [firebaseUser, currentProfile, coinEconomy.nairaPerCoin, activeAdminAclUids, pushToast]
  );

  // Fetch immutable Cloud Version History snapshots for a song (/songLyrics/{songId}/versions)
  const fetchSongLyricsVersions = useCallback(
    async (songId: string): Promise<CloudLyricsVersionRecord[]> => {
      if (!firebaseUser || !songId) return [];
      try {
        const versionsCol = collection(db, 'songLyrics', songId, 'versions');
        const versionDocs = await fetchAllWithCursorPagination({
          colRef: versionsCol,
          constraints: isSuperAdmin
            ? []
            : isAdmin
            ? [where('adminAclUids', 'array-contains', firebaseUser.uid)]
            : [where('artistId', '==', firebaseUser.uid)],
          pageSize: 50,
          maxPages: 4,
          label: 'songLyrics:versions',
        });

        const list: CloudLyricsVersionRecord[] = [];
        versionDocs.forEach((d) => {
          const data = d.data() as CloudLyricsVersionRecord;
          if (data?.id) list.push(data);
        });
        list.sort((a, b) => {
          const tA = Date.parse(a.createdAtIso || '') || 0;
          const tB = Date.parse(b.createdAtIso || '') || 0;
          if (tB !== tA) return tB - tA;
          return (b.versionNumber || 0) - (a.versionNumber || 0);
        });
        return list;
      } catch (err) {
        console.warn('Fetch song lyrics versions warning:', err);
        return [];
      }
    },
    [firebaseUser, isSuperAdmin, isAdmin]
  );

  // Restore a previous Cloud Lyrics Version safely (archives current version first!)
  const restoreSongLyricsVersion = useCallback(
    async (songId: string, versionSnap: CloudLyricsVersionRecord): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const targetTrack = tracks.find((t) => t.id === songId);
      const existing = songLyricsMap[songId];
      const isOwner =
        targetTrack?.uploaderId === firebaseUser.uid || existing?.artistId === firebaseUser.uid;
      if (!isAdmin && !isOwner) {
        pushToast('Not authorized to restore lyrics versions for this song.', 'error');
        return false;
      }

      if (existing) {
        await archiveSongLyricsVersion(
          songId,
          existing,
          `Pre-Restore Backup (before restoring v${versionSnap.versionNumber})`
        );
      }

      const actorName = (
        currentProfile.stageName ||
        currentProfile.displayName ||
        firebaseUser.email ||
        (isAdmin ? 'Kamweflex Admin' : 'Artist')
      ).slice(0, 115);
      const actorRole: 'artist' | 'admin' = isAdmin ? 'admin' : 'artist';
      const nowIso = new Date().toISOString();
      const nextVersion = Math.max(
        1,
        Number(existing?.version || versionSnap.versionNumber || 0) + 1
      );
      const restoredStatus: Exclude<LyricsSyncStatus, 'not_synced'> = isAdmin
        ? existing?.status === 'published'
          ? 'published'
          : 'synced'
        : 'synced';
      const restoredApproval: SongLyricsApprovalState =
        restoredStatus === 'published' ? 'approved' : 'draft';

      const artistIdVal =
        existing?.artistId || targetTrack?.uploaderId || versionSnap.artistId || firebaseUser.uid;
      const artistNameVal = (
        existing?.artistName ||
        targetTrack?.artistName ||
        'Kamweflex Artist'
      ).slice(0, 140);
      const trackTitleVal = (
        existing?.trackTitle ||
        targetTrack?.title ||
        'Untitled Track'
      ).slice(0, 180);
      const restoredLines = Array.isArray(versionSnap.syncedLyrics)
        ? versionSnap.syncedLyrics.slice(0, 400)
        : [];

      const nextRecord: SongLyricsRecord = {
        ...(existing || {}),
        songId,
        artistId: artistIdVal,
        artistName: artistNameVal,
        trackTitle: trackTitleVal,
        lyricsText: String(versionSnap.lyricsText || '').slice(0, 20000),
        syncedLyrics: restoredLines,
        synchronizationMethod: versionSnap.synchronizationMethod || 'ai',
        language: existing?.language || 'English',
        status: restoredStatus,
        approvalState: restoredApproval,
        visibility: existing?.visibility || 'public',
        wordSyncEnabled: Boolean(versionSnap.wordSyncEnabled),
        hasManualEdits: Boolean(versionSnap.hasManualEdits),
        lastEditedByUid: firebaseUser.uid,
        lastEditedByName: actorName,
        lastEditedByRole: actorRole,
        version: nextVersion,
        updatedAtIso: nowIso,
        adminAclUids: activeAdminAclUids,
      };

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          const docRef = doc(db, 'songLyrics', songId);
          const snap = await getDoc(docRef);
          if (snap.exists()) {
            await updateDoc(docRef, {
              lyricsText: nextRecord.lyricsText,
              syncedLyrics: nextRecord.syncedLyrics,
              synchronizationMethod: nextRecord.synchronizationMethod,
              status: restoredStatus,
              approvalState: restoredApproval,
              wordSyncEnabled: Boolean(nextRecord.wordSyncEnabled),
              hasManualEdits: Boolean(nextRecord.hasManualEdits),
              lastEditedByUid: firebaseUser.uid,
              lastEditedByName: actorName,
              lastEditedByRole: actorRole,
              version: nextVersion,
              updatedAtIso: nowIso,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(docRef, {
              songId,
              artistId: artistIdVal,
              artistName: artistNameVal,
              trackTitle: trackTitleVal,
              lyricsText: nextRecord.lyricsText,
              syncedLyrics: nextRecord.syncedLyrics,
              synchronizationMethod: nextRecord.synchronizationMethod,
              language: nextRecord.language,
              status: restoredStatus,
              approvalState: restoredApproval,
              visibility: 'public',
              wordSyncEnabled: Boolean(nextRecord.wordSyncEnabled),
              hasManualEdits: Boolean(nextRecord.hasManualEdits),
              lastEditedByUid: firebaseUser.uid,
              lastEditedByName: actorName,
              lastEditedByRole: actorRole,
              version: nextVersion,
              updatedAtIso: nowIso,
              adminAclUids: activeAdminAclUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('Restore song lyrics version error:', err);
          pushToast('Unable to restore selected lyrics version right now.', 'error');
          return false;
        }
      }

      setSongLyricsMap((prev) => ({ ...prev, [songId]: nextRecord }));
      emitWs('platform:event', { kind: 'song_lyrics_updated', lyrics: nextRecord });
      if (isAdmin) {
        await recordAuditLog(
          'KARAOKE_VERSION_RESTORED',
          `Restored lyrics version v${versionSnap.versionNumber} ("${versionSnap.label}") for "${trackTitleVal}".`
        );
      }
      pushToast(
        `Restored version v${versionSnap.versionNumber} ("${versionSnap.label}") for "${trackTitleVal}".`,
        'success'
      );
      return true;
    },
    [
      firebaseUser,
      currentProfile,
      tracks,
      songLyricsMap,
      isAdmin,
      archiveSongLyricsVersion,
      activeAdminAclUids,
      emitWs,
      recordAuditLog,
      pushToast,
    ]
  );

  // Admin: Save AI-Synchronized Lyrics from Bulk Queue or Admin Studio (archives existing version first!)
  const adminSaveAiSyncedSongLyrics = useCallback(
    async (input: {
      track: Track;
      syncedLines: KaraokeLyricLine[];
      plainLyrics: string;
      wordSyncEnabled: boolean;
      avgConfidence: number;
      preserveStatus?: boolean;
      syncError?: string;
    }): Promise<boolean> => {
      if (!isAdmin || !firebaseUser) return false;
      const songId = input.track.id;
      const existing = songLyricsMap[songId];
      const nowIso = new Date().toISOString();
      const adminName = (
        currentProfile?.stageName ||
        currentProfile?.displayName ||
        firebaseUser.email ||
        'Kamweflex Admin'
      ).slice(0, 115);

      if (input.syncError) {
        if (existing && canWriteUserCloudData(firebaseUser)) {
          try {
            await updateDoc(doc(db, 'songLyrics', songId), {
              lastAiSyncStatus: 'failed',
              lastAiSyncError: String(input.syncError).slice(0, 480),
              updatedAtIso: nowIso,
              updatedAt: serverTimestamp(),
            });
            setSongLyricsMap((prev) =>
              prev[songId]
                ? {
                    ...prev,
                    [songId]: {
                      ...prev[songId],
                      lastAiSyncStatus: 'failed',
                      lastAiSyncError: String(input.syncError).slice(0, 480),
                      updatedAtIso: nowIso,
                    },
                  }
                : prev
            );
          } catch {
            // ignore non-critical error badge write
          }
        }
        return false;
      }

      if (existing) {
        await archiveSongLyricsVersion(
          songId,
          existing,
          `Pre-Bulk AI Sync Backup (v${existing.version || 1})`
        );
      }

      const cleanLines = (input.syncedLines || []).slice(0, 400);
      const hasManual = cleanLines.some((l) => Boolean(l.manuallyEdited));
      const syncMethod: LyricsSyncMethod = input.wordSyncEnabled ? 'word' : 'ai';
      const nextStatus: Exclude<LyricsSyncStatus, 'not_synced'> =
        input.preserveStatus && existing?.status === 'published' ? 'published' : 'synced';
      const nextApproval: SongLyricsApprovalState =
        nextStatus === 'published'
          ? 'approved'
          : existing?.approvalState === 'approved'
          ? 'approved'
          : 'draft';
      const nextVersion = Math.max(1, Number(existing?.version || 0) + 1);
      const artistIdVal = existing?.artistId || input.track.uploaderId || firebaseUser.uid;
      const artistNameVal = (
        existing?.artistName ||
        input.track.artistName ||
        'Kamweflex Artist'
      ).slice(0, 140);
      const trackTitleVal = (
        existing?.trackTitle ||
        input.track.title ||
        'Untitled Track'
      ).slice(0, 180);
      const plainVal = String(input.plainLyrics || '').slice(0, 20000);
      const avgConf = Math.max(0, Math.min(1, Number((input.avgConfidence || 0).toFixed(3))));

      const updatedRec: SongLyricsRecord = {
        ...(existing || {}),
        songId,
        artistId: artistIdVal,
        artistName: artistNameVal,
        trackTitle: trackTitleVal,
        lyricsText: plainVal,
        syncedLyrics: cleanLines,
        synchronizationMethod: syncMethod,
        language: existing?.language || 'English',
        status: nextStatus,
        approvalState: nextApproval,
        visibility: existing?.visibility || 'public',
        aiSyncConfidenceAvg: avgConf,
        lastAiSyncStatus: 'completed',
        lastAiSyncError: '',
        hasManualEdits: hasManual,
        wordSyncEnabled: Boolean(input.wordSyncEnabled),
        lastEditedByUid: firebaseUser.uid,
        lastEditedByName: adminName,
        lastEditedByRole: 'admin',
        version: nextVersion,
        updatedAtIso: nowIso,
        adminAclUids: activeAdminAclUids,
      };

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          const docRef = doc(db, 'songLyrics', songId);
          const snap = await getDoc(docRef);
          if (snap.exists()) {
            await updateDoc(docRef, {
              artistName: artistNameVal,
              trackTitle: trackTitleVal,
              lyricsText: plainVal,
              syncedLyrics: cleanLines,
              synchronizationMethod: syncMethod,
              status: nextStatus,
              approvalState: nextApproval,
              aiSyncConfidenceAvg: avgConf,
              lastAiSyncStatus: 'completed',
              lastAiSyncError: '',
              hasManualEdits: hasManual,
              wordSyncEnabled: Boolean(input.wordSyncEnabled),
              lastEditedByUid: firebaseUser.uid,
              lastEditedByName: adminName,
              lastEditedByRole: 'admin',
              version: nextVersion,
              updatedAtIso: nowIso,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(docRef, {
              songId,
              artistId: artistIdVal,
              artistName: artistNameVal,
              trackTitle: trackTitleVal,
              lyricsText: plainVal,
              syncedLyrics: cleanLines,
              synchronizationMethod: syncMethod,
              language: 'English',
              status: nextStatus,
              approvalState: nextApproval,
              visibility: 'public',
              aiSyncConfidenceAvg: avgConf,
              lastAiSyncStatus: 'completed',
              lastAiSyncError: '',
              hasManualEdits: hasManual,
              wordSyncEnabled: Boolean(input.wordSyncEnabled),
              lastEditedByUid: firebaseUser.uid,
              lastEditedByName: adminName,
              lastEditedByRole: 'admin',
              version: nextVersion,
              updatedAtIso: nowIso,
              adminAclUids: activeAdminAclUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('adminSaveAiSyncedSongLyrics Firestore error:', err);
          return false;
        }
      }

      setSongLyricsMap((prev) => ({ ...prev, [songId]: updatedRec }));
      emitWs('platform:event', { kind: 'song_lyrics_updated', lyrics: updatedRec });
      return true;
    },
    [
      isAdmin,
      firebaseUser,
      songLyricsMap,
      currentProfile,
      archiveSongLyricsVersion,
      activeAdminAclUids,
      emitWs,
    ]
  );

  // Admin: Execute Bulk Lyrics Actions safely with Version Archiving & Audit Logging
  const adminBulkUpdateSongLyrics = useCallback(
    async (input: {
      songIds: string[];
      action:
        | 'approve'
        | 'reject'
        | 'publish'
        | 'unpublish'
        | 'send_for_correction'
        | 'assign_reviewer'
        | 'set_visibility'
        | 'delete';
      rejectionReason?: string;
      perSongReasons?: Record<string, string>;
      reviewerId?: string;
      reviewerName?: string;
      visibility?: SongLyricsVisibility;
    }): Promise<{ succeeded: number; skipped: number }> => {
      if (!isAdmin || !firebaseUser) {
        pushToast('Only authorized Administrators can execute bulk karaoke actions.', 'error');
        return { succeeded: 0, skipped: input.songIds.length };
      }

      const adminName = (
        currentProfile?.stageName ||
        currentProfile?.displayName ||
        firebaseUser.email ||
        'Kamweflex Admin'
      ).slice(0, 115);
      const nowIso = new Date().toISOString();
      let succeeded = 0;
      let skipped = 0;

      for (const songId of input.songIds) {
        const existing = songLyricsMap[songId];
        if (!existing) {
          skipped += 1;
          continue;
        }

        try {
          if (input.action === 'delete') {
            await archiveSongLyricsVersion(
              songId,
              existing,
              `Pre-Delete Recovery Archive (v${existing.version || 1})`
            );
            if (canWriteUserCloudData(firebaseUser)) {
              await deleteDoc(doc(db, 'songLyrics', songId));
            }
            setSongLyricsMap((prev) => {
              const copy = { ...prev };
              delete copy[songId];
              return copy;
            });
            succeeded += 1;
            continue;
          }

          await archiveSongLyricsVersion(
            songId,
            existing,
            `Before Bulk ${input.action.replace(/_/g, ' ')} (v${existing.version || 1})`
          );

          const updates: Record<string, unknown> = {
            lastEditedByUid: firebaseUser.uid,
            lastEditedByName: adminName,
            lastEditedByRole: 'admin',
            updatedAtIso: nowIso,
          };

          const songSpecificReason = String(
            input.perSongReasons?.[songId] ?? input.rejectionReason ?? ''
          )
            .trim()
            .slice(0, 580);

          if (input.action === 'approve') {
            updates.approvalState = 'approved';
            updates.reviewedBy = firebaseUser.uid;
            updates.reviewedByName = adminName;
            updates.approvedAtIso = nowIso;
            updates.rejectionReason = '';
            if (existing.status === 'pending_review' || existing.status === 'rejected') {
              updates.status = 'synced';
            }
          } else if (input.action === 'publish') {
            updates.status = 'published';
            updates.approvalState = 'approved';
            updates.visibility = existing.visibility === 'hidden' ? 'public' : existing.visibility || 'public';
            updates.reviewedBy = firebaseUser.uid;
            updates.reviewedByName = adminName;
            updates.approvedAtIso = nowIso;
            updates.rejectionReason = '';
          } else if (input.action === 'unpublish') {
            updates.status = 'synced';
            updates.visibility = 'hidden';
          } else if (input.action === 'reject' || input.action === 'send_for_correction') {
            if (songSpecificReason.length < 3) {
              pushToast(
                `Please enter a specific reason (at least 3 characters) before rejecting "${existing.trackTitle}".`,
                'warning'
              );
              skipped += 1;
              continue;
            }
            updates.status = 'rejected';
            updates.approvalState = 'rejected';
            updates.reviewedBy = firebaseUser.uid;
            updates.reviewedByName = adminName;
            updates.rejectionReason = songSpecificReason;
          } else if (input.action === 'assign_reviewer') {
            updates.assignedReviewerId = String(input.reviewerId || '').slice(0, 120);
            updates.assignedReviewerName = String(input.reviewerName || '').slice(0, 115);
          } else if (input.action === 'set_visibility' && input.visibility) {
            updates.visibility = input.visibility;
            if (input.visibility === 'hidden' && existing.status === 'published') {
              updates.status = 'synced';
            } else if (
              (input.visibility === 'public' || input.visibility === 'unlisted') &&
              existing.approvalState === 'approved' &&
              existing.status === 'synced'
            ) {
              updates.status = 'published';
            }
          }

          if (
            input.action === 'publish' ||
            input.action === 'approve' ||
            input.action === 'reject' ||
            input.action === 'send_for_correction'
          ) {
            try {
              const idToken = await firebaseUser.getIdToken();
              const srvDecision =
                input.action === 'reject' || input.action === 'send_for_correction'
                  ? 'rejected'
                  : 'published';
              const srvRes = await callExternalApi<{ error?: string }>(
                '/api/lyrics/publication/validate-review',
                {
                  service: 'lyrics',
                  operationLabel: 'Lyrics review validation',
                  fetchInit: {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${idToken}`,
                    },
                    body: JSON.stringify({
                      songId,
                      decision: srvDecision,
                      rejectionReason: songSpecificReason,
                    }),
                  },
                  toastTone: 'warning',
                  toastCooldownMs: 45_000,
                  handledHttpStatuses: [400, 401, 403],
                }
              );
              if (srvRes.status === 401 || srvRes.status === 403 || srvRes.status === 400) {
                pushToast(
                  String(srvRes.data?.error || 'Review validation failed.'),
                  'error'
                );
                skipped += 1;
                continue;
              }
            } catch {
              // Offline fallback — Firestore security rules enforce isAdmin() directly
            }
          }

          if (canWriteUserCloudData(firebaseUser)) {
            await updateDoc(doc(db, 'songLyrics', songId), {
              ...updates,
              updatedAt: serverTimestamp(),
            });
            if (input.action === 'publish' && existing.lyricsText.trim()) {
              await updateDoc(doc(db, 'tracks', songId), {
                lyrics: existing.lyricsText.slice(0, 5000),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          }

          // Mark any unread Admin lyric publication alerts for this song as read
          if (
            input.action === 'publish' ||
            input.action === 'approve' ||
            input.action === 'reject' ||
            input.action === 'send_for_correction'
          ) {
            const matchingAlerts = alerts.filter(
              (a) => !a.read && a.type === 'lyrics' && a.relatedTrackId === songId
            );
            if (matchingAlerts.length > 0) {
              const matchedIds = new Set(matchingAlerts.map((a) => a.id));
              setCloudAlerts((prev) =>
                prev.map((a) => (matchedIds.has(a.id) ? { ...a, read: true } : a))
              );
              if (canWriteUserCloudData(firebaseUser)) {
                await Promise.allSettled(
                  matchingAlerts.map((a) =>
                    updateDoc(doc(db, 'notifications', a.id), { read: true })
                  )
                );
              }
            }
          }

          const mergedRecord: SongLyricsRecord = {
            ...existing,
            ...(updates as Partial<SongLyricsRecord>),
          };
          setSongLyricsMap((prev) => ({ ...prev, [songId]: mergedRecord }));
          emitWs('platform:event', { kind: 'song_lyrics_updated', lyrics: mergedRecord });

          if (
            existing.artistId &&
            (input.action === 'publish' ||
              input.action === 'approve' ||
              input.action === 'reject' ||
              input.action === 'send_for_correction')
          ) {
            const isApprovedAction = input.action === 'publish' || input.action === 'approve';
            const msgId = sanitizeId(
              `msg_blk_${songId.slice(0, 12)}_${Date.now()}_${Math.random()
                .toString(36)
                .slice(2, 5)}`
            );
            const dm: DirectMessage = {
              id: msgId,
              artistId: existing.artistId,
              artistName: (existing.artistName || 'Artist').slice(0, 115),
              senderId: firebaseUser.uid,
              senderName: adminName,
              senderRole: 'admin',
              body: isApprovedAction
                ? `🎤 Karaoke Lyrics Approved & Published! Your synchronized lyrics for "${existing.trackTitle}" are now live on Kamweflex.`
                : `🎤 Karaoke Lyrics Rejected / Revision Needed for "${existing.trackTitle}": ${String(
                    updates.rejectionReason || ''
                  )}`,
              read: false,
              adminAclUids: activeAdminAclUids,
            };
            setCloudMessages((prev) => [...prev, dm]);
            emitWs('platform:event', { kind: 'direct_message', message: dm });
            if (canWriteUserCloudData(firebaseUser)) {
              await setDoc(doc(db, 'messages', msgId), {
                ...dm,
                createdAt: serverTimestamp(),
              }).catch(() => {});

              const notifId = sanitizeId(
                `unotif_lyr_${songId.slice(0, 14)}_${Date.now()}_${Math.random()
                  .toString(36)
                  .slice(2, 5)}`
              );
              const notifTitle = isApprovedAction
                ? `🎤 Lyrics Published: "${existing.trackTitle}"`.slice(0, 175)
                : `🎤 Lyrics Feedback: "${existing.trackTitle}"`.slice(0, 175);
              const notifBody = isApprovedAction
                ? `Your synchronized karaoke lyrics for "${existing.trackTitle}" were approved by ${adminName} and published live for all listeners!`.slice(
                    0,
                    950
                  )
                : `Admin feedback on "${existing.trackTitle}": ${String(
                    updates.rejectionReason || ''
                  )} — Open Karaoke Studio in Artist Dashboard to edit and resubmit.`.slice(0, 950);
              const userNotifDoc = {
                id: notifId,
                recipientUid: sanitizeId(existing.artistId),
                category: 'account_update' as const,
                title: notifTitle,
                body: notifBody,
                deepLinkPage: ActivePageView.ARTIST_DASHBOARD,
                relatedTrackId: songId,
                dedupeKey: `lyrics_review_${songId}_${Date.now()}`.slice(0, 175),
                senderUid: sanitizeId(firebaseUser.uid),
                senderName: adminName.slice(0, 115),
                read: false,
              };
              await setDoc(doc(db, 'userNotifications', notifId), {
                ...userNotifDoc,
                createdAt: serverTimestamp(),
              }).catch(() => {});
            }
          }

          succeeded += 1;
        } catch (err) {
          console.warn(`Bulk karaoke action (${input.action}) failed on ${songId}:`, err);
          skipped += 1;
        }
      }

      await recordAuditLog(
        `KARAOKE_BULK_${input.action.toUpperCase()}`,
        `Executed bulk karaoke action "${input.action}" across ${input.songIds.length} selected song(s): ${succeeded} succeeded, ${skipped} skipped.`
      );
      return { succeeded, skipped };
    },
    [
      isAdmin,
      firebaseUser,
      currentProfile,
      songLyricsMap,
      alerts,
      archiveSongLyricsVersion,
      activeAdminAclUids,
      emitWs,
      recordAuditLog,
      pushToast,
    ]
  );

  // Artist / Admin: Save Karaoke Synchronized Lyrics Draft or Synced Copy to /songLyrics/{songId}
  const saveSongLyricsDraft = useCallback(
    async (input: {
      songId: string;
      plainLyrics: string;
      lines: KaraokeLyricLine[];
      wordSyncEnabled?: boolean;
      synchronizationMethod?: LyricsSyncMethod;
      language?: string;
      markSynced?: boolean;
      silentToast?: boolean;
      audioDurationMs?: number;
    }): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        pushToast('Sign in to save synchronized song lyrics.', 'warning');
        return false;
      }
      const targetTrack = tracks.find((t) => t.id === input.songId);
      if (!targetTrack) {
        pushToast('Could not locate the selected song in the catalog.', 'error');
        return false;
      }
      const isOwner = targetTrack.uploaderId === firebaseUser.uid;
      if (!isOwner && !isAdmin) {
        pushToast('You can only edit synchronized lyrics for your own uploaded songs.', 'error');
        return false;
      }

      const catalogDurMs = (() => {
        const raw = String(targetTrack.duration || '').trim();
        if (!raw) return 0;
        const parts = raw.split(':').map((p) => Number(p));
        if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) {
          return Math.max(0, Math.round((parts[0] * 60 + parts[1]) * 1000));
        }
        if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
          return Math.max(0, Math.round((parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000));
        }
        const n = Number(raw);
        return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) : 0;
      })();
      const resolvedDraftDurationMs =
        typeof input.audioDurationMs === 'number' &&
        Number.isFinite(input.audioDurationMs) &&
        input.audioDurationMs > 0
          ? Math.round(input.audioDurationMs)
          : catalogDurMs;

      const rawCleanLines: KaraokeLyricLine[] = (input.lines || []).slice(0, 400).map((ln, idx) => ({
        id: sanitizeId(ln.id || `ln_${idx + 1}`),
        text: String(ln.text || '').slice(0, 500),
        startMs:
          typeof ln.startMs === 'number' && Number.isFinite(ln.startMs)
            ? Math.max(0, Math.round(ln.startMs))
            : null,
        endMs:
          typeof ln.endMs === 'number' && Number.isFinite(ln.endMs)
            ? Math.max(0, Math.round(ln.endMs))
            : null,
        ...(ln.confidence === 'high' || ln.confidence === 'medium' || ln.confidence === 'low'
          ? { confidence: ln.confidence }
          : {}),
        ...(typeof ln.confidenceScore === 'number' && Number.isFinite(ln.confidenceScore)
          ? { confidenceScore: Math.max(0, Math.min(1, Number(ln.confidenceScore.toFixed(3)))) }
          : {}),
        ...(typeof ln.confidenceNote === 'string' && ln.confidenceNote.trim()
          ? { confidenceNote: ln.confidenceNote.trim().slice(0, 180) }
          : {}),
        ...(ln.manuallyEdited ? { manuallyEdited: true } : {}),
        ...(Array.isArray(ln.words) && ln.words.length > 0
          ? {
              words: ln.words.slice(0, 80).map((w) => ({
                word: String(w.word || '').slice(0, 120),
                startMs: Math.max(0, Math.round(Number(w.startMs || 0))),
                endMs: Math.max(0, Math.round(Number(w.endMs || 0))),
                ...(typeof w.confidence === 'number' && Number.isFinite(w.confidence)
                  ? { confidence: Math.max(0, Math.min(1, Number(w.confidence.toFixed(3)))) }
                  : {}),
              })),
            }
          : {}),
      }));

      const cleanLines = sanitizeAndValidateLyricSegments(rawCleanLines, {
        audioDurationMs: resolvedDraftDurationMs,
        preserveLockedLines: true,
        allowUntimedLines: true,
      }).lines;

      const nonEmptyLines = cleanLines.filter((l) => l.text.trim().length > 0);
      const allTimed =
        nonEmptyLines.length > 0 && nonEmptyLines.every((l) => typeof l.startMs === 'number');
      const existing = songLyricsMap[targetTrack.id];

      // Preserve previously approved/published lyrics in immutable version history before overwriting!
      if (existing && (existing.status === 'published' || existing.approvalState === 'approved')) {
        await archiveSongLyricsVersion(
          targetTrack.id,
          existing,
          `Archived Published Version (v${existing.version || 1})`
        );
      }

      const nextStatus: Exclude<LyricsSyncStatus, 'not_synced'> =
        input.markSynced && allTimed ? 'synced' : 'draft';
      const syncMethod: LyricsSyncMethod =
        input.synchronizationMethod &&
        ['ai', 'tap', 'manual', 'word'].includes(input.synchronizationMethod)
          ? input.synchronizationMethod
          : input.wordSyncEnabled
          ? 'word'
          : 'tap';
      const nextVersion = Math.max(1, Number(existing?.version || 0) + 1);
      const artistNameVal = (
        targetTrack.artistName ||
        currentProfile.stageName ||
        currentProfile.displayName ||
        'Kamweflex Artist'
      ).slice(0, 140);
      const trackTitleVal = (targetTrack.title || 'Untitled Track').slice(0, 180);
      const lyricsTextVal = String(input.plainLyrics || '').slice(0, 20000);
      const languageVal = (input.language || existing?.language || 'English').slice(0, 40) || 'English';
      const nowIso = new Date().toISOString();
      const actorName = (
        currentProfile.stageName ||
        currentProfile.displayName ||
        firebaseUser.email ||
        (isAdmin ? 'Kamweflex Admin' : 'Artist')
      ).slice(0, 115);
      const actorRole: 'artist' | 'admin' = isAdmin ? 'admin' : 'artist';
      const hasManual = cleanLines.some((l) => Boolean(l.manuallyEdited));
      const scoredLines = cleanLines.filter((l) => typeof l.confidenceScore === 'number');
      const avgConf =
        scoredLines.length > 0
          ? Math.max(
              0,
              Math.min(
                1,
                Number(
                  (
                    scoredLines.reduce((acc, l) => acc + Number(l.confidenceScore || 0), 0) /
                    scoredLines.length
                  ).toFixed(3)
                )
              )
            )
          : existing?.aiSyncConfidenceAvg;

      const record: SongLyricsRecord = {
        ...(existing || {}),
        songId: targetTrack.id,
        artistId: targetTrack.uploaderId || firebaseUser.uid,
        artistName: artistNameVal,
        trackTitle: trackTitleVal,
        lyricsText: lyricsTextVal,
        syncedLyrics: cleanLines,
        synchronizationMethod: syncMethod,
        language: languageVal,
        status: nextStatus,
        approvalState: 'draft',
        visibility: existing?.visibility || 'public',
        hasManualEdits: hasManual,
        wordSyncEnabled: Boolean(input.wordSyncEnabled),
        ...(typeof avgConf === 'number' ? { aiSyncConfidenceAvg: avgConf } : {}),
        ...(syncMethod === 'ai' ? { lastAiSyncStatus: 'completed' } : {}),
        lastEditedByUid: firebaseUser.uid,
        lastEditedByName: actorName,
        lastEditedByRole: actorRole,
        version: nextVersion,
        updatedAtIso: nowIso,
        adminAclUids: activeAdminAclUids,
      };

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          const docRef = doc(db, 'songLyrics', targetTrack.id);
          const existingSnap = await getDoc(docRef);
          if (existingSnap.exists()) {
            await updateDoc(docRef, {
              artistName: artistNameVal,
              trackTitle: trackTitleVal,
              lyricsText: lyricsTextVal,
              syncedLyrics: cleanLines,
              synchronizationMethod: syncMethod,
              language: languageVal,
              status: nextStatus,
              approvalState: 'draft',
              hasManualEdits: hasManual,
              wordSyncEnabled: Boolean(input.wordSyncEnabled),
              ...(typeof avgConf === 'number' ? { aiSyncConfidenceAvg: avgConf } : {}),
              ...(syncMethod === 'ai' ? { lastAiSyncStatus: 'completed' } : {}),
              lastEditedByUid: firebaseUser.uid,
              lastEditedByName: actorName,
              lastEditedByRole: actorRole,
              version: nextVersion,
              updatedAtIso: nowIso,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(docRef, {
              songId: record.songId,
              artistId: record.artistId,
              artistName: artistNameVal,
              trackTitle: trackTitleVal,
              lyricsText: lyricsTextVal,
              syncedLyrics: cleanLines,
              synchronizationMethod: syncMethod,
              language: languageVal,
              status: nextStatus,
              approvalState: 'draft',
              visibility: 'public',
              hasManualEdits: hasManual,
              wordSyncEnabled: Boolean(input.wordSyncEnabled),
              ...(typeof avgConf === 'number' ? { aiSyncConfidenceAvg: avgConf } : {}),
              ...(syncMethod === 'ai' ? { lastAiSyncStatus: 'completed' } : {}),
              lastEditedByUid: firebaseUser.uid,
              lastEditedByName: actorName,
              lastEditedByRole: actorRole,
              version: nextVersion,
              updatedAtIso: nowIso,
              adminAclUids: activeAdminAclUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.warn('Song lyrics draft save error:', err);
          pushToast('Unable to save synchronized lyrics draft right now.', 'error');
          return false;
        }
      }

      setSongLyricsMap((prev) => ({ ...prev, [targetTrack.id]: record }));
      emitWs('platform:event', { kind: 'song_lyrics_updated', lyrics: record });
      if (!input.silentToast) {
        pushToast(
          nextStatus === 'synced'
            ? `Synchronized lyrics saved for "${targetTrack.title}"!`
            : `Lyrics draft saved for "${targetTrack.title}".`,
          'success'
        );
      }
      return true;
    },
    [
      firebaseUser,
      currentProfile,
      tracks,
      isAdmin,
      songLyricsMap,
      archiveSongLyricsVersion,
      activeAdminAclUids,
      emitWs,
      pushToast,
    ]
  );

  // Artist / Admin: Validate & Submit Synchronized Karaoke Lyrics (honors AI_SYNC_REQUIRE_APPROVAL)
  const submitSongLyricsForReview = useCallback(
    async (input: {
      songId: string;
      plainLyrics: string;
      lines: KaraokeLyricLine[];
      wordSyncEnabled?: boolean;
      synchronizationMethod?: LyricsSyncMethod;
      language?: string;
      audioDurationMs?: number;
    }): Promise<{ ok: boolean; warnings: string[]; errors: string[] }> => {
      if (!firebaseUser || !currentProfile) {
        pushToast('Sign in to submit synchronized lyrics.', 'warning');
        return { ok: false, warnings: [], errors: ['Not signed in.'] };
      }
      const targetTrack = tracks.find((t) => t.id === input.songId);
      if (!targetTrack) {
        return { ok: false, warnings: [], errors: ['Selected song not found.'] };
      }
      const isOwner = targetTrack.uploaderId === firebaseUser.uid;
      if (!isOwner && !isAdmin) {
        return { ok: false, warnings: [], errors: ['Not authorized for this song.'] };
      }

      if (lyricSubmitInFlightRef.current.has(targetTrack.id)) {
        return {
          ok: false,
          warnings: [],
          errors: ['A lyric publication request is already being submitted for this song.'],
        };
      }
      lyricSubmitInFlightRef.current.add(targetTrack.id);

      try {
        const rawCleanLines: KaraokeLyricLine[] = (input.lines || [])
          .filter((l) => String(l.text || '').trim().length > 0)
          .slice(0, 400)
          .map((ln, idx) => ({
            id: sanitizeId(ln.id || `ln_${idx + 1}`),
            text: String(ln.text || '').trim().slice(0, 500),
            startMs:
              typeof ln.startMs === 'number' && Number.isFinite(ln.startMs)
                ? Math.max(0, Math.round(ln.startMs))
                : null,
            endMs:
              typeof ln.endMs === 'number' && Number.isFinite(ln.endMs)
                ? Math.max(0, Math.round(ln.endMs))
                : null,
            ...(ln.confidence === 'high' || ln.confidence === 'medium' || ln.confidence === 'low'
              ? { confidence: ln.confidence }
              : {}),
            ...(typeof ln.confidenceScore === 'number' && Number.isFinite(ln.confidenceScore)
              ? { confidenceScore: Math.max(0, Math.min(1, Number(ln.confidenceScore.toFixed(3)))) }
              : {}),
            ...(typeof ln.confidenceNote === 'string' && ln.confidenceNote.trim()
              ? { confidenceNote: ln.confidenceNote.trim().slice(0, 180) }
              : {}),
            ...(ln.manuallyEdited ? { manuallyEdited: true } : {}),
            ...(Array.isArray(ln.words) && ln.words.length > 0
              ? {
                  words: ln.words.slice(0, 80).map((w) => ({
                    word: String(w.word || '').slice(0, 120),
                    startMs: Math.max(0, Math.round(Number(w.startMs || 0))),
                    endMs: Math.max(0, Math.round(Number(w.endMs || 0))),
                    ...(typeof w.confidence === 'number' && Number.isFinite(w.confidence)
                      ? { confidence: Math.max(0, Math.min(1, Number(w.confidence.toFixed(3)))) }
                      : {}),
                  })),
                }
              : {}),
          }));

        // Prevent accidental duplicate submission when identical synchronized lyrics are already Pending Review
        const existingPreCheck = songLyricsMap[targetTrack.id];
        if (!isAdmin && existingPreCheck?.status === 'pending_review') {
          const prevSig = JSON.stringify(
            (existingPreCheck.syncedLyrics || []).map((l) => [l.text, l.startMs, l.endMs])
          );
          const nextSig = JSON.stringify(
            rawCleanLines.map((l) => [l.text, l.startMs, l.endMs])
          );
          if (prevSig === nextSig) {
            pushToast(
              `Your synchronized lyrics for "${targetTrack.title}" are already Pending Review with Administrators.`,
              'info'
            );
            return {
              ok: false,
              warnings: [],
              errors: ['This exact lyric synchronization is already Pending Review.'],
            };
          }
        }

        const catalogDurSec = (() => {
          const raw = String(targetTrack.duration || '').trim();
          if (!raw) return 0;
          const parts = raw.split(':').map((p) => Number(p));
          if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) {
            return Math.max(0, parts[0] * 60 + parts[1]);
          }
          if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
            return Math.max(0, parts[0] * 3600 + parts[1] * 60 + parts[2]);
          }
          const n = Number(raw);
          return Number.isFinite(n) && n > 0 ? n : 0;
        })();

        const parsedDurMs =
          typeof input.audioDurationMs === 'number' &&
          Number.isFinite(input.audioDurationMs) &&
          input.audioDurationMs > 0
            ? catalogDurSec > 0
              ? Math.min(Math.round(input.audioDurationMs), Math.round(catalogDurSec * 1000))
              : Math.round(input.audioDurationMs)
            : Math.round(catalogDurSec * 1000);
        const parsedDurSec = parsedDurMs > 0 ? parsedDurMs / 1000 : catalogDurSec;

        const warnings: string[] = [];
        const errors: string[] = [];

        if (rawCleanLines.length === 0) {
          errors.push('Add at least one lyric line before submitting for publication.');
        }
        const missingCount = rawCleanLines.filter((l) => typeof l.startMs !== 'number').length;
        if (missingCount > 0) {
          errors.push(
            `${missingCount} lyric line${missingCount === 1 ? ' is' : 's are'} missing a synchronized timestamp.`
          );
        }

        const clientSanitized = sanitizeAndValidateLyricSegments(rawCleanLines, {
          audioDurationMs: parsedDurMs,
          preserveLockedLines: true,
          allowUntimedLines: false,
        });
        let finalizedLines: KaraokeLyricLine[] = clientSanitized.lines;
        for (const w of clientSanitized.warnings) {
          if (!warnings.includes(w)) warnings.push(w);
        }
        if (errors.length === 0 && !clientSanitized.isValid) {
          for (const e of clientSanitized.errors) {
            if (!errors.includes(e)) errors.push(e);
          }
        }

        // Backend authenticated ownership & segment validation check
        if (errors.length === 0) {
          try {
            const idToken = await firebaseUser.getIdToken();
            const vRes = await callExternalApi<{
              error?: string;
              sanitizedLines?: KaraokeLyricLine[];
              warnings?: unknown[];
              errors?: unknown[];
            }>('/api/lyrics/publication/validate-submit', {
              service: 'lyrics',
              operationLabel: 'Lyrics submission validation',
              fetchInit: {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({
                  songId: targetTrack.id,
                  lines: finalizedLines,
                  durationSec: parsedDurSec,
                }),
              },
              toastTone: 'warning',
              toastCooldownMs: 45_000,
              handledHttpStatuses: [400, 401, 403],
            });
            if (vRes.status === 401 || vRes.status === 403) {
              errors.push(
                String(vRes.data?.error || 'You are not authorized to publish lyrics for this song.')
              );
            } else if (vRes.data) {
              const vData = vRes.data;
              if (
                Array.isArray(vData?.sanitizedLines) &&
                vData.sanitizedLines.length === finalizedLines.length
              ) {
                const serverReverified = sanitizeAndValidateLyricSegments(
                  vData.sanitizedLines as KaraokeLyricLine[],
                  {
                    audioDurationMs: parsedDurMs,
                    preserveLockedLines: true,
                    allowUntimedLines: false,
                  }
                );
                if (serverReverified.isValid) {
                  finalizedLines = serverReverified.lines;
                }
              }
              if (Array.isArray(vData?.warnings)) {
                for (const w of vData.warnings) {
                  if (!warnings.includes(String(w))) warnings.push(String(w));
                }
              }
              if (Array.isArray(vData?.errors)) {
                for (const e of vData.errors) {
                  if (!errors.includes(String(e))) errors.push(String(e));
                }
              }
            }
          } catch {
            // Offline fallback — client-side validation + Firestore rules enforce ownership
          }
        }

        if (errors.length > 0) {
          pushToast(errors[0], 'warning');
          return { ok: false, warnings, errors };
        }

        const existing = songLyricsMap[targetTrack.id];
        if (existing) {
          await archiveSongLyricsVersion(
            targetTrack.id,
            existing,
            `Before Publication Submission (v${existing.version || 1})`
          );
        }

        const nowDate = new Date();
        const nowIso = nowDate.toISOString();
        const submittedDisplayStamp = `${nowDate.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })} at ${nowDate.toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
        })}`;

        // Artist submissions always enter Pending Review so Administrators review & approve/reject.
        // Only direct Admin submissions publish immediately.
        const autoPublishAllowed = isAdmin;
        const finalStatus: Exclude<LyricsSyncStatus, 'not_synced'> = autoPublishAllowed
          ? 'published'
          : 'pending_review';
        const finalApproval: SongLyricsApprovalState = autoPublishAllowed ? 'approved' : 'pending';
        const syncMethod: LyricsSyncMethod =
          input.synchronizationMethod &&
          ['ai', 'tap', 'manual', 'word'].includes(input.synchronizationMethod)
            ? input.synchronizationMethod
            : input.wordSyncEnabled
            ? 'word'
            : existing?.synchronizationMethod === 'ai'
            ? 'ai'
            : 'tap';
        const nextVersion = Math.max(1, Number(existing?.version || 0) + 1);
        const artistNameVal = (
          targetTrack.artistName ||
          currentProfile.stageName ||
          currentProfile.displayName ||
          'Kamweflex Artist'
        ).slice(0, 140);
        const trackTitleVal = (targetTrack.title || 'Untitled Track').slice(0, 180);
        const lyricsTextVal = String(input.plainLyrics || '').slice(0, 20000);
        const languageVal =
          (input.language || existing?.language || 'English').slice(0, 40) || 'English';
        const actorName = (
          currentProfile.stageName ||
          currentProfile.displayName ||
          firebaseUser.email ||
          (isAdmin ? 'Kamweflex Admin' : 'Artist')
        ).slice(0, 115);
        const actorRole: 'artist' | 'admin' = isAdmin ? 'admin' : 'artist';
        const hasManual = finalizedLines.some((l) => Boolean(l.manuallyEdited));
        const scoredLines = finalizedLines.filter((l) => typeof l.confidenceScore === 'number');
        const avgConf =
          scoredLines.length > 0
            ? Math.max(
                0,
                Math.min(
                  1,
                  Number(
                    (
                      scoredLines.reduce((acc, l) => acc + Number(l.confidenceScore || 0), 0) /
                      scoredLines.length
                    ).toFixed(3)
                  )
                )
              )
            : existing?.aiSyncConfidenceAvg;

        const record: SongLyricsRecord = {
          ...(existing || {}),
          songId: targetTrack.id,
          artistId: targetTrack.uploaderId || firebaseUser.uid,
          artistName: artistNameVal,
          trackTitle: trackTitleVal,
          lyricsText: lyricsTextVal,
          syncedLyrics: finalizedLines,
          synchronizationMethod: syncMethod,
          language: languageVal,
          status: finalStatus,
          approvalState: finalApproval,
          rejectionReason: '',
          visibility: existing?.visibility || 'public',
          hasManualEdits: hasManual,
          wordSyncEnabled: Boolean(input.wordSyncEnabled),
          ...(typeof avgConf === 'number' ? { aiSyncConfidenceAvg: avgConf } : {}),
          lastEditedByUid: firebaseUser.uid,
          lastEditedByName: actorName,
          lastEditedByRole: actorRole,
          version: nextVersion,
          submittedAtIso: nowIso,
          updatedAtIso: nowIso,
          ...(autoPublishAllowed ? { approvedAtIso: nowIso } : {}),
          ...(isAdmin
            ? {
                reviewedBy: firebaseUser.uid,
                reviewedByName: actorName,
              }
            : {}),
          adminAclUids: activeAdminAclUids,
        };

        if (canWriteUserCloudData(firebaseUser)) {
          try {
            const docRef = doc(db, 'songLyrics', targetTrack.id);
            const existingSnap = await getDoc(docRef);
            if (existingSnap.exists()) {
              await updateDoc(docRef, {
                artistName: artistNameVal,
                trackTitle: trackTitleVal,
                lyricsText: lyricsTextVal,
                syncedLyrics: finalizedLines,
                synchronizationMethod: syncMethod,
                language: languageVal,
                status: finalStatus,
                approvalState: finalApproval,
                rejectionReason: '',
                visibility: existing?.visibility || 'public',
                hasManualEdits: hasManual,
                wordSyncEnabled: Boolean(input.wordSyncEnabled),
                ...(typeof avgConf === 'number' ? { aiSyncConfidenceAvg: avgConf } : {}),
                lastEditedByUid: firebaseUser.uid,
                lastEditedByName: actorName,
                lastEditedByRole: actorRole,
                version: nextVersion,
                submittedAtIso: nowIso,
                updatedAtIso: nowIso,
                ...(autoPublishAllowed ? { approvedAtIso: nowIso } : {}),
                ...(isAdmin
                  ? {
                      reviewedBy: firebaseUser.uid,
                      reviewedByName: actorName,
                    }
                  : {}),
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(docRef, {
                songId: record.songId,
                artistId: record.artistId,
                artistName: artistNameVal,
                trackTitle: trackTitleVal,
                lyricsText: lyricsTextVal,
                syncedLyrics: finalizedLines,
                synchronizationMethod: syncMethod,
                language: languageVal,
                status: finalStatus,
                approvalState: finalApproval,
                rejectionReason: '',
                visibility: 'public',
                hasManualEdits: hasManual,
                wordSyncEnabled: Boolean(input.wordSyncEnabled),
                ...(typeof avgConf === 'number' ? { aiSyncConfidenceAvg: avgConf } : {}),
                lastEditedByUid: firebaseUser.uid,
                lastEditedByName: actorName,
                lastEditedByRole: actorRole,
                version: nextVersion,
                submittedAtIso: nowIso,
                updatedAtIso: nowIso,
                ...(autoPublishAllowed ? { approvedAtIso: nowIso } : {}),
                ...(isAdmin
                  ? {
                      reviewedBy: firebaseUser.uid,
                      reviewedByName: actorName,
                    }
                  : {}),
                adminAclUids: activeAdminAclUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }

            if (!isAdmin) {
              const alertId = sanitizeId(
                `alert_lyrics_${targetTrack.id.slice(0, 24)}_${Date.now()}`
              );
              const artistIdVal = record.artistId || firebaseUser.uid;
              const newAlert: AdminAlert = {
                id: alertId,
                authorId: firebaseUser.uid,
                type: 'lyrics',
                title: `🎤 Lyric Publication Request: "${targetTrack.title}"`.slice(0, 175),
                body: `Lyric Publication Request • Artist: ${artistNameVal} (User ID: ${artistIdVal}) • Song: "${targetTrack.title}" (Song ID: ${targetTrack.id}) • Submitted: ${submittedDisplayStamp} • ${finalizedLines.length} synchronized lines (${syncMethod.toUpperCase()}). Click to open Lyric Review & Audition.`.slice(
                  0,
                  780
                ),
                trackBadge: 'Lyric Publication Request',
                uploaderName: artistNameVal.slice(0, 115),
                targetTab: AdminSectionTab.LYRICS_REVIEW,
                relatedTrackId: targetTrack.id,
                timeLabel: nowTimeHHMM(),
                read: false,
                adminAclUids: activeAdminAclUids,
              };
              await setDoc(doc(db, 'notifications', alertId), {
                ...newAlert,
                createdAt: serverTimestamp(),
              }).catch(() => {});
              setCloudAlerts((prev) => [newAlert, ...prev.filter((a) => a.id !== alertId)]);
              emitWs('platform:event', { kind: 'admin_alert', alert: newAlert });
            }
          } catch (err) {
            console.warn('Song lyrics submit error:', err);
            pushToast('Could not submit synchronized lyrics right now.', 'error');
            return { ok: false, warnings, errors: ['Cloud save failed.'] };
          }
        }

        setSongLyricsMap((prev) => ({ ...prev, [targetTrack.id]: record }));
        emitWs('platform:event', { kind: 'song_lyrics_updated', lyrics: record });
        pushToast(
          autoPublishAllowed
            ? `Karaoke lyrics for "${targetTrack.title}" published live to all listeners!`
            : `Lyric Publication Request submitted for "${targetTrack.title}"! Status is now Pending Review and Administrators have been notified.`,
          'success'
        );
        return { ok: true, warnings, errors: [] };
      } finally {
        lyricSubmitInFlightRef.current.delete(targetTrack.id);
      }
    },
    [
      firebaseUser,
      currentProfile,
      tracks,
      isAdmin,
      songLyricsMap,
      archiveSongLyricsVersion,
      activeAdminAclUids,
      emitWs,
      pushToast,
    ]
  );

  // Admin: Approve & Publish or Request Corrections / Reject Synchronized Karaoke Lyrics
  const reviewSongLyrics = useCallback(
    async (
      songId: string,
      decision: 'published' | 'rejected',
      rejectionReason?: string
    ): Promise<boolean> => {
      if (!isAdmin || !firebaseUser) {
        pushToast('Only Kamweflex Administrators can review synchronized lyrics.', 'error');
        return false;
      }
      const existing = songLyricsMap[songId];
      if (!existing) {
        pushToast('Lyrics submission record not found.', 'error');
        return false;
      }

      const cleanReason = String(rejectionReason || '').trim().slice(0, 600);
      if (decision === 'rejected' && cleanReason.length < 3) {
        pushToast(
          'Please enter a clear rejection / correction reason (at least 3 characters) so the artist knows what to fix.',
          'warning'
        );
        return false;
      }

      try {
        const idToken = await firebaseUser.getIdToken();
        const srvRes = await callExternalApi<{ error?: string }>(
          '/api/lyrics/publication/validate-review',
          {
            service: 'lyrics',
            operationLabel: 'Lyrics review validation',
            fetchInit: {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                songId,
                decision,
                rejectionReason: cleanReason,
              }),
            },
            toastTone: 'warning',
            toastCooldownMs: 45_000,
            handledHttpStatuses: [400, 401, 403],
          }
        );
        if (srvRes.status === 401 || srvRes.status === 403 || srvRes.status === 400) {
          pushToast(
            String(srvRes.data?.error || 'Could not validate lyric review decision.'),
            'error'
          );
          return false;
        }
      } catch {
        // Offline fallback — Firestore rules enforce isAdmin() directly
      }

      await archiveSongLyricsVersion(
        songId,
        existing,
        `Before Admin ${decision === 'published' ? 'Publish' : 'Rejection'} (v${existing.version || 1})`
      );

      const reviewerName = (
        currentProfile?.stageName ||
        currentProfile?.displayName ||
        firebaseUser.email ||
        'Kamweflex Admin'
      ).slice(0, 120);
      const nowIso = new Date().toISOString();
      const finalReason = decision === 'rejected' ? cleanReason : '';
      const approvalState: SongLyricsApprovalState =
        decision === 'published' ? 'approved' : 'rejected';

      const updated: SongLyricsRecord = {
        ...existing,
        status: decision,
        approvalState,
        visibility: decision === 'published' ? existing.visibility || 'public' : existing.visibility,
        reviewedBy: firebaseUser.uid,
        reviewedByName: reviewerName,
        rejectionReason: finalReason,
        updatedAtIso: nowIso,
        ...(decision === 'published' ? { approvedAtIso: nowIso } : {}),
      };

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          await updateDoc(doc(db, 'songLyrics', songId), {
            status: decision,
            approvalState,
            ...(decision === 'published' ? { visibility: existing.visibility || 'public' } : {}),
            reviewedBy: firebaseUser.uid,
            reviewedByName: reviewerName,
            rejectionReason: finalReason,
            updatedAtIso: nowIso,
            ...(decision === 'published' ? { approvedAtIso: nowIso } : {}),
            updatedAt: serverTimestamp(),
          });
          if (decision === 'published' && existing.lyricsText.trim()) {
            await updateDoc(doc(db, 'tracks', songId), {
              lyrics: existing.lyricsText.slice(0, 5000),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        } catch (err) {
          console.warn('Admin lyrics review save error:', err);
          pushToast('Could not save lyrics review decision.', 'error');
          return false;
        }
      }

      // Mark unread Admin lyric publication alerts for this song as read
      const matchingAlerts = alerts.filter(
        (a) => !a.read && a.type === 'lyrics' && a.relatedTrackId === songId
      );
      if (matchingAlerts.length > 0) {
        const matchedIds = new Set(matchingAlerts.map((a) => a.id));
        setCloudAlerts((prev) =>
          prev.map((a) => (matchedIds.has(a.id) ? { ...a, read: true } : a))
        );
        if (canWriteUserCloudData(firebaseUser)) {
          await Promise.allSettled(
            matchingAlerts.map((a) =>
              updateDoc(doc(db, 'notifications', a.id), { read: true })
            )
          );
        }
      }

      setSongLyricsMap((prev) => ({ ...prev, [songId]: updated }));
      emitWs('platform:event', { kind: 'song_lyrics_updated', lyrics: updated });

      if (existing.artistId) {
        const msgId = sanitizeId(`msg_lyrics_${songId.slice(0, 14)}_${Date.now()}`);
        const dm: DirectMessage = {
          id: msgId,
          artistId: existing.artistId,
          artistName: (existing.artistName || 'Artist').slice(0, 115),
          senderId: firebaseUser.uid,
          senderName: reviewerName,
          senderRole: 'admin',
          body:
            decision === 'published'
              ? `🎤 Karaoke Lyrics Approved & Published! Your synchronized lyrics for "${existing.trackTitle}" are now live for all Kamweflex listeners.`
              : `🎤 Karaoke Lyrics Rejected / Revision Requested for "${existing.trackTitle}": ${cleanReason}`,
          read: false,
          adminAclUids: activeAdminAclUids,
        };
        setCloudMessages((prev) => [...prev, dm]);
        emitWs('platform:event', { kind: 'direct_message', message: dm });
        if (canWriteUserCloudData(firebaseUser)) {
          await setDoc(doc(db, 'messages', msgId), {
            ...dm,
            createdAt: serverTimestamp(),
          }).catch(() => {});

          const notifId = sanitizeId(
            `unotif_lyr_${songId.slice(0, 14)}_${Date.now()}_${Math.random()
              .toString(36)
              .slice(2, 5)}`
          );
          const notifTitle =
            decision === 'published'
              ? `🎤 Lyrics Published: "${existing.trackTitle}"`.slice(0, 175)
              : `🎤 Lyrics Rejected: "${existing.trackTitle}"`.slice(0, 175);
          const notifBody =
            decision === 'published'
              ? `Your synchronized karaoke lyrics for "${existing.trackTitle}" were approved by ${reviewerName} and published live for all listeners!`.slice(
                  0,
                  950
                )
              : `Your lyric publication request for "${existing.trackTitle}" requires revision. Reason: ${cleanReason} — Open Karaoke Studio in Artist Dashboard to edit and resubmit.`.slice(
                  0,
                  950
                );
          const userNotifDoc = {
            id: notifId,
            recipientUid: sanitizeId(existing.artistId),
            category: 'account_update' as const,
            title: notifTitle,
            body: notifBody,
            deepLinkPage: ActivePageView.ARTIST_DASHBOARD,
            relatedTrackId: songId,
            dedupeKey: `lyrics_review_${songId}_${Date.now()}`.slice(0, 175),
            senderUid: sanitizeId(firebaseUser.uid),
            senderName: reviewerName.slice(0, 115),
            read: false,
          };
          await setDoc(doc(db, 'userNotifications', notifId), {
            ...userNotifDoc,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      await recordAuditLog(
        decision === 'published' ? 'KARAOKE_LYRICS_PUBLISHED' : 'KARAOKE_LYRICS_REJECTED',
        `${decision === 'published' ? 'Published' : 'Requested corrections on'} synchronized lyrics for "${existing.trackTitle}" by ${existing.artistName}.`
      );
      pushToast(
        decision === 'published'
          ? `Synchronized karaoke lyrics for "${existing.trackTitle}" published live!`
          : `Sent correction request to ${existing.artistName} for "${existing.trackTitle}".`,
        decision === 'published' ? 'success' : 'info'
      );
      return true;
    },
    [
      isAdmin,
      firebaseUser,
      songLyricsMap,
      alerts,
      currentProfile,
      archiveSongLyricsVersion,
      activeAdminAclUids,
      emitWs,
      recordAuditLog,
      pushToast,
    ]
  );

  // Admin: Save & Sync 11-Section Theme & Branding Settings
  const saveThemeSettings = useCallback(
    async (nextTheme: ThemeSettings, syncToCloud = true) => {
      if (!isAdmin) return;
      if (syncToCloud && !settingsLoaded) {
        pushToast('Theme settings are still loading from Kamweflex — please wait a moment before saving.', 'warning');
        return;
      }
      setManualScheduleOverride(null);
      setThemeSettings(nextTheme);
      persistThemeCache(nextTheme);
      emitWs('platform:event', { kind: 'theme_synced', theme: nextTheme });

      if (syncToCloud && canWriteUserCloudData(firebaseUser) && firebaseUser) {
        const uid = firebaseUser.uid;
        try {
          await setDoc(doc(db, 'settings', 'global-settings'), {
            kind: 'theme',
            payload: nextTheme,
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'settings', 'theme'), {
            kind: 'theme',
            payload: nextTheme,
            updatedBy: uid,
            updatedAt: serverTimestamp(),
          });
          persistThemeCache(nextTheme);
        } catch (err) {
          console.warn('Theme sync notice:', err);
          pushToast('Failed to sync theme to Kamweflex. Check your connection.', 'error');
          return;
        }
        await recordAuditLog(
          'THEME_BRANDING_SYNCED',
          `Synced global theme (${nextTheme.presetName}, mode: ${nextTheme.colorMode}, autoSchedule: ${Boolean(nextTheme.autoScheduleEnabled)}, primary: ${nextTheme.primaryAccent}).`
        );
        pushToast('Theme & Branding synced live across Kamweflex!', 'success');
      }
    },
    [isAdmin, settingsLoaded, emitWs, firebaseUser, recordAuditLog, pushToast]
  );

  const toggleQuickColorMode = useCallback(() => {
    const nextMode: 'dark' | 'light' = effectiveColorMode === 'dark' ? 'light' : 'dark';
    if (themeSettings.autoScheduleEnabled) {
      setManualScheduleOverride({
        mode: nextMode,
        scheduledWindow: scheduledColorMode,
      });
      return;
    }
    setThemeSettings((prev) => {
      const updated: ThemeSettings = {
        ...prev,
        colorMode: nextMode,
      };
      persistThemeCache(updated);
      return updated;
    });
  }, [effectiveColorMode, themeSettings.autoScheduleEnabled, scheduledColorMode]);

  // Admin: Approve / Reject Artist Verification & Listener->Artist Upgrade Request + Notify User
  const reviewVerificationRequest = useCallback(
    async (reqId: string, decision: 'approved' | 'rejected') => {
      if (!isAdmin) return;
      const req = verificationRequests.find((r) => r.id === reqId);
      if (!req) return;

      setCloudVerifications((prev) =>
        prev.map((r) => (r.id === reqId ? { ...r, status: decision } : r))
      );

      const userRoleUpdates: Partial<UserPublicProfile> =
        decision === 'approved'
          ? {
              role: 'artist',
              stageName: req.stageName,
              artistVerified: true,
              artistActivationStatus: 'approved',
            }
          : {
              artistVerified: false,
              artistActivationStatus: 'rejected',
            };

      setCloudUsers((prev) =>
        prev.map((u) => (u.uid === req.userId ? { ...u, ...userRoleUpdates } : u))
      );

      if (canWriteUserCloudData(firebaseUser)) {
        await updateDoc(doc(db, 'verificationRequests', reqId), {
          status: decision,
          updatedAt: serverTimestamp(),
        }).catch(() => {});

        await updateDoc(doc(db, 'users', req.userId), {
          ...userRoleUpdates,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      emitWs('platform:event', {
        kind: 'user_role_updated',
        userId: req.userId,
        updates: userRoleUpdates,
      });

      // Notify user immediately via Kamweflex Official Notification
      const noticeId = sanitizeId(`msg_ver_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const senderUid = currentProfile?.uid || sanitizeId(firebaseUser?.uid || 'admin');
      const senderDisplay = (currentProfile?.displayName || 'Kamweflex Admin').slice(0, 115);
      const noticeBody =
        decision === 'approved'
          ? `🎉 Kamweflex Official Notice: Congratulations "${req.stageName}"! Your account has been approved as a Verified Artist / Creator on Kamweflex. You can now upload Free & Premium 320kbps MP3s directly and earn KM Coins!`
          : `Kamweflex Official Notice: Your Artist / Creator upgrade request for "${req.stageName}" was not approved yet. Please review your profile details and re-submit anytime.`;

      const noticeMsg: DirectMessage = {
        id: noticeId,
        artistId: sanitizeId(req.userId),
        artistName: req.stageName.slice(0, 115),
        senderId: senderUid,
        senderName: senderDisplay,
        senderRole: 'admin',
        body: noticeBody.slice(0, 1450),
        read: false,
        adminAclUids: activeAdminAclUids,
      };
      setCloudMessages((prev) => [...prev, noticeMsg]);
      emitWs('platform:event', { kind: 'direct_message', message: noticeMsg });
      if (canWriteUserCloudData(firebaseUser)) {
        await setDoc(doc(db, 'messages', noticeId), {
          ...noticeMsg,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }

      await recordAuditLog(
        'ARTIST_VERIFICATION_REVIEW',
        `Marked artist "${req.stageName}" (${req.userId}) verification as ${decision.toUpperCase()} and notified user.`
      );
      pushToast(`Artist "${req.stageName}" ${decision} and notified on Kamweflex!`, 'success');
    },
    [
      isAdmin,
      verificationRequests,
      currentProfile,
      activeAdminAclUids,
      emitWs,
      firebaseUser,
      recordAuditLog,
      pushToast,
    ]
  );

  // Admin: Review Withdrawal (Authenticate Account Number & Account Name via Paystack & Disburse) or Supervised Deposit
  const reviewTransaction = useCallback(
    async (txId: string, decision: 'completed' | 'rejected', reason?: string): Promise<boolean> => {
      if (!isAdmin) return false;
      const tx = transactions.find((t) => t.id === txId);
      if (!tx || tx.status !== 'pending') return false;

      const targetUser = users.find((u) => u.uid === tx.userId);
      if (tx.type === 'withdrawal' && decision === 'completed' && targetUser) {
        const cachedTotal = Number(targetUser.kmCoins || 0);
        const cachedNW = Math.max(0, Number(targetUser.nonWithdrawableCoins || 0));
        const cachedWithdrawable = Math.max(0, Number((cachedTotal - cachedNW).toFixed(2)));
        if (cachedWithdrawable < tx.amountCoins) {
          pushToast(
            cachedNW > 0
              ? `Cannot disburse: ${tx.userName} only has ${cachedWithdrawable.toLocaleString()} withdrawable KM Coins (${cachedNW.toLocaleString()} KM Coins are non-withdrawable Admin gift coins).`
              : `Cannot disburse: ${tx.userName} only has ${cachedTotal} KM Coins available.`,
            'error'
          );
          return false;
        }
      }

      let verifiedAccountName = tx.verifiedAccountName || '';
      let disburseTransferStatus = '';
      let disburseTransferReference = tx.payoutTransferReference || tx.reference;
      let disburseTransferMessage = tx.payoutTransferMessage || '';
      if (
        tx.type === 'withdrawal' &&
        decision === 'completed' &&
        tx.payoutTransferStatus &&
        !['transfer_failed', 'recipient_creation_failed'].includes(tx.payoutTransferStatus.toLowerCase())
      ) {
        pushToast(
          `A Paystack transfer already has status "${tx.payoutTransferStatus}" (reference: ${tx.payoutTransferReference || tx.reference}). Do not approve or resend it again until its final status is reconciled in Paystack.`,
          'warning'
        );
        return false;
      }
      const cleanRejectionReason =
        decision === 'rejected'
          ? (reason?.trim() || 'Declined during Admin Paystack account audit.').slice(0, 580)
          : '';

      // When Admin clicks Approve on a Withdrawal, authenticate account number & account name on Paystack and disburse!
      if (tx.type === 'withdrawal' && decision === 'completed') {
        const disburseHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
        const disburseRes = await callExternalApi<{
          authenticated?: boolean;
          verifiedAccountName?: string;
          transferStatus?: string;
          transferMessage?: string;
          transferReference?: string;
          payoutConfirmed?: boolean;
          error?: string;
        }>('/api/paystack/disburse', {
          service: 'paystack',
          operationLabel: 'Paystack payout disbursement',
          fetchInit: {
            method: 'POST',
            headers: disburseHeaders,
            body: JSON.stringify({
              txId: tx.id,
              reference: tx.reference,
              amountNaira: tx.amountNaira,
              bankCode: tx.bankCode,
              bankName: tx.bankName,
              accountNumber: tx.accountNumber,
              accountName: tx.accountName,
              payoutDestination: tx.payoutDestination,
              reason: `Kamweflex Royalty Payout (${tx.reference})`,
            }),
          },
          notifyOnError: true,
          toastTone: 'error',
          userErrorMessage: 'Unable to complete Paystack payout disbursement.',
          handledHttpStatuses: [400, 404],
        });
        const disburseData = disburseRes.data;
        if (!disburseRes.ok || !disburseData?.authenticated) {
          if (disburseRes.ok || disburseRes.status === 400 || disburseRes.status === 404) {
            pushToast(
              disburseData?.error ||
                'Paystack could not authenticate the account number and account name. Payout kept pending.',
              'error'
            );
          }
          return false;
        }
        verifiedAccountName = String(
          disburseData.verifiedAccountName || tx.accountName || ''
        ).slice(0, 135);
        disburseTransferStatus = String(disburseData.transferStatus || 'recipient_verified');
        disburseTransferReference = String(disburseData.transferReference || tx.reference).slice(0, 150);
        disburseTransferMessage = String(disburseData.transferMessage || '').slice(0, 500);

        // A verified bank account or an accepted/pending transfer is NOT proof
        // that funds reached the beneficiary. Keep the wallet ledger pending and
        // do not deduct creator coins until Paystack confirms transfer success.
        if (disburseData.payoutConfirmed !== true || disburseTransferStatus.toLowerCase() !== 'success') {
          const transferSnapshot = {
            payoutTransferStatus: disburseTransferStatus.toLowerCase(),
            payoutTransferReference: disburseTransferReference,
            payoutTransferMessage: disburseTransferMessage ||
              `Paystack transfer status: ${disburseTransferStatus}. No completed payout has been confirmed.`,
          };
          setCloudTransactions((prev) =>
            prev.map((item) => item.id === txId ? { ...item, ...transferSnapshot } : item)
          );
          if (canWriteUserCloudData(firebaseUser)) {
            await updateDoc(doc(db, 'transactions', txId), {
              ...transferSnapshot,
              updatedAt: serverTimestamp(),
            }).catch((err) => console.warn('Payout status snapshot sync notice:', err));
          }
          pushToast(
            `Payout is not marked completed. Paystack status: ${disburseTransferStatus}. ${transferSnapshot.payoutTransferMessage}`,
            'warning'
          );
          return false;
        }
        // Persist the external success receipt before changing the internal wallet
        // balance. This receipt also prevents a second transfer if later steps fail.
        const confirmedTransferSnapshot = {
          payoutTransferStatus: 'success',
          payoutTransferReference: disburseTransferReference,
          payoutTransferMessage: disburseTransferMessage || 'Paystack confirmed transfer success.',
        };
        setCloudTransactions((prev) =>
          prev.map((item) => item.id === txId ? { ...item, ...confirmedTransferSnapshot } : item)
        );
        if (canWriteUserCloudData(firebaseUser)) {
          try {
            await updateDoc(doc(db, 'transactions', txId), {
              ...confirmedTransferSnapshot,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            pushToast(
              'Paystack reports the transfer succeeded, but KamweFlex could not save its receipt. Do not retry this payout; reconcile it in Paystack first.',
              'error'
            );
            console.error('Confirmed payout receipt persistence failed:', err);
            return false;
          }
        }
      }

      const updatedTx: TransactionRecord = {
        ...tx,
        ...(tx.type === 'withdrawal' && decision === 'completed' ? {
          payoutTransferStatus: 'success',
          payoutTransferReference: disburseTransferReference,
          payoutTransferMessage: disburseTransferMessage || 'Paystack confirmed transfer success.',
        } : {}),
        status: decision,
        ...(verifiedAccountName ? { verifiedAccountName } : {}),
        ...(cleanRejectionReason ? { rejectionReason: cleanRejectionReason } : {}),
      };

      setCloudTransactions((prev) => {
        if (!prev.some((item) => item.id === txId)) {
          return [updatedTx, ...prev];
        }
        return prev.map((item) => (item.id === txId ? updatedTx : item));
      });

      let nextUserBalance: number | undefined;
      if (decision === 'completed' && canWriteUserCloudData(firebaseUser)) {
        const delta =
          tx.type === 'deposit'
            ? tx.amountCoins
            : tx.type === 'withdrawal'
            ? -tx.amountCoins
            : 0;
        if (delta !== 0) {
          try {
            const freshUserSnap = await getDocFromServer(doc(db, 'users', tx.userId));
            if (freshUserSnap.exists()) {
              const serverCoins = Number(freshUserSnap.data()?.kmCoins || 0);
              const serverNonWithdrawable = Math.max(
                0,
                Number(freshUserSnap.data()?.nonWithdrawableCoins || 0)
              );
              const serverWithdrawable = Math.max(
                0,
                Number((serverCoins - serverNonWithdrawable).toFixed(2))
              );
              if (tx.type === 'withdrawal' && serverWithdrawable < tx.amountCoins) {
                pushToast(
                  serverNonWithdrawable > 0
                    ? `Cannot complete withdrawal: ${tx.userName} only has ${serverWithdrawable.toLocaleString()} withdrawable KM Coins on the server (${serverNonWithdrawable.toLocaleString()} KM Coins are non-withdrawable gift coins).`
                    : `Cannot complete withdrawal: ${tx.userName} only has ${serverCoins} KM Coins on the server.`,
                  'error'
                );
                return false;
              }
              nextUserBalance = Math.max(0, serverCoins + delta);
              await updateDoc(doc(db, 'users', tx.userId), {
                kmCoins: increment(delta),
                updatedAt: serverTimestamp(),
              });
              setCloudUsers((prev) =>
                prev.map((u) => (u.uid === tx.userId ? { ...u, kmCoins: nextUserBalance! } : u))
              );
              if (currentProfile?.uid === tx.userId) {
                setCurrentProfile((prev) => (prev ? { ...prev, kmCoins: nextUserBalance! } : prev));
              }
            }
          } catch (err) {
            console.warn('User balance update error during transaction supervision:', err);
            pushToast('Could not verify wallet balance on Kamweflex right now. Try again.', 'error');
            return false;
          }
        }
      }

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          await updateDoc(doc(db, 'transactions', txId), {
            status: decision,
            ...(verifiedAccountName ? { verifiedAccountName } : {}),
            ...(cleanRejectionReason ? { rejectionReason: cleanRejectionReason } : {}),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Transaction supervision sync notice:', err);
        }
      }

      // Send real-time Official Notification message to the person who requested the withdrawal/transaction
      if (tx.userId) {
        const noticeId = `msg_tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const senderUid = currentProfile?.uid || sanitizeId(firebaseUser?.uid || 'admin');
        const senderDisplay = (currentProfile?.displayName || 'Kamweflex Treasury').slice(0, 115);

        const noticeBody =
          decision === 'completed'
            ? tx.type === 'withdrawal'
              ? `✅ Official Payout Notification: Your withdrawal of ₦${tx.amountNaira.toLocaleString()} (${tx.amountCoins.toLocaleString()} KM Coins) has been authenticated by Paystack (Verified Account: ${verifiedAccountName || tx.accountName || 'Matched'} • ${tx.bankName || tx.payoutDestination || 'Bank'}) and approved for disbursement! Ref: ${tx.reference}`
              : `✅ Wallet Credit Approved: ₦${tx.amountNaira.toLocaleString()} (+${tx.amountCoins.toLocaleString()} KM Coins) has been added to your KFX Wallet. Ref: ${tx.reference}`
            : `⚠️ Payout Request Update (Ref: ${tx.reference}): Your ${tx.type} of ₦${tx.amountNaira.toLocaleString()} was declined. Reason: ${cleanRejectionReason}`;

        const noticeMsg: DirectMessage = {
          id: noticeId,
          artistId: sanitizeId(tx.userId),
          artistName: tx.userName.slice(0, 115),
          senderId: senderUid,
          senderName: senderDisplay,
          senderRole: 'admin',
          body: noticeBody.slice(0, 1450),
          read: false,
          adminAclUids: activeAdminAclUids,
        };

        setCloudMessages((prev) => [...prev, noticeMsg]);
        emitWs('platform:event', { kind: 'direct_message', message: noticeMsg });

        if (canWriteUserCloudData(firebaseUser)) {
          await setDoc(doc(db, 'messages', noticeId), {
            ...noticeMsg,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      emitWs('platform:event', {
        kind: 'withdrawal_reviewed',
        txId,
        userId: tx.userId,
        status: decision,
        verifiedAccountName,
        rejectionReason: cleanRejectionReason,
        amountNaira: tx.amountNaira,
        newBalance: nextUserBalance,
      });

      await recordAuditLog(
        'TRANSACTION_SUPERVISION',
        `${decision.toUpperCase()} ${tx.type} of ${tx.amountCoins} KM Coins (₦${tx.amountNaira}) for ${tx.userName}${
          verifiedAccountName ? ` • Paystack Verified Name: ${verifiedAccountName} (${disburseTransferStatus})` : ''
        }${cleanRejectionReason ? ` • Reason: ${cleanRejectionReason}` : ''}.`
      );

      pushToast(
        decision === 'completed' && tx.type === 'withdrawal'
          ? `Paystack authenticated "${verifiedAccountName}"! Approved & notified ${tx.userName}.`
          : `Transaction (${tx.reference}) marked as ${decision} and user notified!`,
        'success'
      );
      return true;
    },
    [
      isAdmin,
      transactions,
      users,
      currentProfile,
      activeAdminAclUids,
      emitWs,
      firebaseUser,
      recordAuditLog,
      pushToast,
    ]
  );

  const revokeArtistAccess = useCallback(
    async (userId: string) => {
      if (!isAdmin) return;
      const target = users.find((u) => u.uid === userId);
      const confirmed = await requestConfirmation({
        title: 'Revoke Verified Artist Access?',
        message: `Are you sure you want to revoke Verified Artist access for "${
          target?.stageName || target?.displayName || userId
        }"?`,
        confirmLabel: 'Yes, Revoke Access',
        cancelLabel: 'Cancel',
        tone: 'warning',
      });
      if (!confirmed) return;

      setCloudUsers((prev) =>
        prev.map((u) =>
          u.uid === userId
            ? { ...u, artistVerified: false, artistActivationStatus: 'revoked', role: 'listener' }
            : u
        )
      );
      if (canWriteUserCloudData(firebaseUser)) {
        await updateDoc(doc(db, 'users', userId), {
          artistVerified: false,
          artistActivationStatus: 'revoked',
          role: 'listener',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      await recordAuditLog('ARTIST_ACCESS_REVOKED', `Revoked verified artist portal access for ${userId}.`);
      pushToast('Artist verified portal access has been revoked.', 'warning');
    },
    [isAdmin, users, firebaseUser, requestConfirmation, recordAuditLog, pushToast]
  );

  const adminManageUser = useCallback(
    async (
      userId: string,
      updates: Partial<
        Pick<
          UserPublicProfile,
          | 'displayName'
          | 'stageName'
          | 'status'
          | 'role'
          | 'rank'
          | 'kmCoins'
          | 'artistVerified'
          | 'artistActivationStatus'
          | 'freeUploadAllowed'
          | 'freePremiumUpload'
          | 'freePremiumUploadSlots'
          | 'assignedAdminScopes'
          | 'country'
          | 'genre'
        >
      >
    ) => {
      if (!isAdmin) return;
      const existing = users.find((u) => u.uid === userId);
      if (!existing) return;

      const defaultDelegatedScopes: AdminSectionTab[] = [
        AdminSectionTab.ANALYTICS,
        AdminSectionTab.APPROVAL_MODERATION,
        AdminSectionTab.MUSIC_MODERATION_SUSPENSION,
        AdminSectionTab.ARTISTS_VERIFICATIONS,
        AdminSectionTab.APPROVED_ARTISTS,
        AdminSectionTab.ALL_USERS,
        AdminSectionTab.COIN_ECONOMY,
        AdminSectionTab.TOP_ANNOUNCEMENT_BANNER,
        AdminSectionTab.COVER_ART_STUDIO,
      ];

      const resolvedUpdates = { ...updates };
      if (updates.role === 'admin') {
        const existingDelegated = teamAdmins.filter(
          (a) => a.role !== 'super_admin' && !a.uid.startsWith('admin_') && a.uid !== userId
        );
        if (existingDelegated.length >= 3) {
          pushToast(
            'Super Admin can delegate up to 3 Team & Admins maximum. Revoke one of the 3 active admins first to add another.',
            'warning'
          );
          return;
        }
        const existingAdminRec = teamAdmins.find((a) => a.uid === userId);
        const targetScopes =
          updates.assignedAdminScopes?.length
            ? updates.assignedAdminScopes
            : existingAdminRec?.scopes?.length
            ? existingAdminRec.scopes
            : existing.assignedAdminScopes?.length
            ? existing.assignedAdminScopes
            : defaultDelegatedScopes;
        resolvedUpdates.assignedAdminScopes = targetScopes;

        if (isSuperAdmin && canWriteUserCloudData(firebaseUser)) {
          const adminRecord: AdminRecord = {
            uid: userId,
            email: existingAdminRec?.email || `${userId.slice(0, 12)}@kamweflex.com`,
            displayName: (updates.displayName || existing.displayName || 'Team Admin').slice(0, 115),
            role: existingAdminRec?.role === 'auditor' ? 'auditor' : 'moderator',
            scopes: targetScopes,
          };
          const nextTeam = [...teamAdmins.filter((a) => a.uid !== userId), adminRecord];
          setTeamAdmins(nextTeam);
          const admRef = doc(db, 'admins', userId);
          const existingAdmSnap = await getDocFromServer(admRef).catch(() =>
            getDoc(admRef).catch(() => null)
          );
          if (existingAdmSnap && existingAdmSnap.exists()) {
            await updateDoc(admRef, {
              email: adminRecord.email,
              displayName: adminRecord.displayName,
              role: adminRecord.role,
              scopes: adminRecord.scopes,
            }).catch(() => {});
          } else {
            await setDoc(admRef, {
              ...adminRecord,
              createdAt: serverTimestamp(),
            }).catch(() => {});
          }
        }
      } else if (updates.role && existing.role === 'admin') {
        resolvedUpdates.assignedAdminScopes = [];
        if (isSuperAdmin && canWriteUserCloudData(firebaseUser)) {
          setTeamAdmins((prev) => prev.filter((a) => a.uid !== userId));
          await deleteDoc(doc(db, 'admins', userId)).catch(() => {});
        }
      }

      setCloudUsers((prev) => {
        if (!prev.some((u) => u.uid === userId)) {
          return [{ ...existing, ...resolvedUpdates }, ...prev];
        }
        return prev.map((u) => (u.uid === userId ? { ...u, ...resolvedUpdates } : u));
      });
      if (currentProfile?.uid === userId) {
        setCurrentProfile((prev) => (prev ? { ...prev, ...resolvedUpdates } : prev));
      }

      if (canWriteUserCloudData(firebaseUser)) {
        await updateDoc(doc(db, 'users', userId), {
          ...resolvedUpdates,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      emitWs('platform:event', {
        kind: 'user_role_updated',
        userId,
        updates: resolvedUpdates,
      });

      await recordAuditLog(
        'USER_ACCOUNT_MODIFIED',
        `Modified user "${existing.displayName}" (${userId}): ${JSON.stringify(resolvedUpdates)}`
      );
      pushToast(`Updated account for "${existing.displayName}".`, 'success');
    },
    [isAdmin, isSuperAdmin, teamAdmins, users, currentProfile, firebaseUser, emitWs, recordAuditLog, pushToast]
  );

  // Admin: Set Single or Multiple Users for Free Upload / Unlimited Free Premium / 1-Slot Free Premium Upload + Notify Users
  const adminSetUserUploadPrivileges = useCallback(
    async (
      userIds: string[],
      updates: {
        freeUploadAllowed?: boolean;
        freePremiumUpload?: boolean;
        freePremiumUploadSlots?: number;
        grantFreePremiumSlots?: number;
      }
    ) => {
      if (!isAdmin || userIds.length === 0) return;

      const cleanIds = Array.from(new Set(userIds.filter(Boolean)));
      const senderUid = currentProfile?.uid || sanitizeId(firebaseUser?.uid || 'admin');
      const senderDisplay = (currentProfile?.displayName || 'Kamweflex Admin').slice(0, 115);

      for (const uid of cleanIds) {
        const target = users.find((u) => u.uid === uid);
        const targetName = (target?.stageName || target?.displayName || 'Kamweflex Member').slice(
          0,
          115
        );

        const prevSlots = Math.max(0, Math.floor(Number(target?.freePremiumUploadSlots || 0)));
        const resolvedSlots =
          typeof updates.grantFreePremiumSlots === 'number'
            ? Math.max(0, prevSlots + Math.floor(updates.grantFreePremiumSlots))
            : typeof updates.freePremiumUploadSlots === 'number'
            ? Math.max(0, Math.floor(updates.freePremiumUploadSlots))
            : undefined;

        const docUpdates: Partial<UserPublicProfile> = {
          ...(typeof updates.freeUploadAllowed === 'boolean'
            ? { freeUploadAllowed: updates.freeUploadAllowed }
            : {}),
          ...(typeof updates.freePremiumUpload === 'boolean'
            ? { freePremiumUpload: updates.freePremiumUpload }
            : {}),
          ...(typeof resolvedSlots === 'number' ? { freePremiumUploadSlots: resolvedSlots } : {}),
        };

        setCloudUsers((prev) =>
          prev.map((u) => (u.uid === uid ? { ...u, ...docUpdates } : u))
        );
        if (currentProfile && currentProfile.uid === uid) {
          setCurrentProfile((prev) => (prev ? { ...prev, ...docUpdates } : prev));
        }

        if (canWriteUserCloudData(firebaseUser)) {
          await updateDoc(doc(db, 'users', uid), {
            ...docUpdates,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }

        emitWs('platform:event', {
          kind: 'user_role_updated',
          userId: uid,
          updates: docUpdates,
        });

        const nextFree =
          typeof docUpdates.freeUploadAllowed === 'boolean'
            ? docUpdates.freeUploadAllowed
            : Boolean(target?.freeUploadAllowed);
        const nextPrem =
          typeof docUpdates.freePremiumUpload === 'boolean'
            ? docUpdates.freePremiumUpload
            : Boolean(target?.freePremiumUpload);

        const noticeBody =
          typeof resolvedSlots === 'number' && prevSlots > 0 && resolvedSlots === 0 && !nextPrem
            ? `🎟️ Kamweflex Upload Slot Update: Kamweflex Admin retrieved your unused Free Premium Upload Slot${
                prevSlots === 1 ? '' : 's'
              } (adjusted from ${prevSlots} to 0).`
            : typeof resolvedSlots === 'number' && resolvedSlots > 0 && resolvedSlots < prevSlots && !nextPrem
            ? `🎟️ Kamweflex Upload Slot Update: Kamweflex Admin adjusted your Free Premium Upload Slots from ${prevSlots} to ${resolvedSlots}. You currently have ${resolvedSlots} Free Premium Upload Slot${
                resolvedSlots === 1 ? '' : 's'
              } available.`
            : typeof resolvedSlots === 'number' && resolvedSlots > 0 && !nextPrem
            ? `🎟️ Kamweflex Free Premium Slot Granted: Kamweflex Admin granted you ${resolvedSlots} Free Premium Upload Slot${
                resolvedSlots === 1 ? '' : 's'
              }! You can upload ${resolvedSlots} 💎 Premium song or music video for 0 KM Coins (once used, your next Premium upload returns to normal pricing).`
            : nextPrem
            ? `🎉 Kamweflex Upload Privilege Granted: Kamweflex Admin enabled UNLIMITED FREE UPLOAD FOR PREMIUM (₦0) & Free Upload on your account!`
            : nextFree
            ? `🎵 Kamweflex Upload Privilege Granted: Kamweflex Admin enabled FREE UPLOAD on your account! You can now upload standard songs & videos free of charge.`
            : `Kamweflex Notice: Your custom upload fee exemption / free slot balance was updated to standard account settings by Kamweflex Admin.`;

        const noticeId = sanitizeId(
          `msg_uppriv_${uid.slice(0, 10)}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`
        );
        const noticeMsg: DirectMessage = {
          id: noticeId,
          artistId: sanitizeId(uid),
          artistName: targetName,
          senderId: senderUid,
          senderName: senderDisplay,
          senderRole: 'admin',
          body: noticeBody.slice(0, 1450),
          read: false,
          adminAclUids: activeAdminAclUids,
        };

        setCloudMessages((prev) => [...prev, noticeMsg]);
        emitWs('platform:event', { kind: 'direct_message', message: noticeMsg });
        if (canWriteUserCloudData(firebaseUser)) {
          await setDoc(doc(db, 'messages', noticeId), {
            ...noticeMsg,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      await recordAuditLog(
        'USER_UPLOAD_PRIVILEGE_SET',
        `Updated upload privileges (${JSON.stringify(updates)}) for ${cleanIds.length} user(s).`
      );
      pushToast(
        `Updated upload privileges for ${cleanIds.length} user${
          cleanIds.length === 1 ? '' : 's'
        } & sent Kamweflex notification!`,
        'success'
      );
    },
    [
      isAdmin,
      users,
      currentProfile,
      activeAdminAclUids,
      firebaseUser,
      emitWs,
      recordAuditLog,
      pushToast,
    ]
  );

  // Admin: Gift Free KM Coins (Withdrawable or Non-Withdrawable) or Edit Any User's Wallet Balance + Instant Kamweflex User Notification
  const adminAdjustOrGiftUserCoins = useCallback(
    async (input: {
      userId: string;
      mode: 'gift' | 'set';
      amountCoins: number;
      note?: string;
      coinType?: 'withdrawable' | 'non_withdrawable';
    }): Promise<boolean> => {
      if (!isAdmin) {
        pushToast('Unauthorized: Only Kamweflex Administrators may gift or adjust KM Coins.', 'error');
        return false;
      }
      const rawAmount = Number(input.amountCoins);
      if (!Number.isFinite(rawAmount) || (input.mode === 'gift' ? rawAmount <= 0 : rawAmount < 0)) {
        pushToast(
          input.mode === 'gift'
            ? 'Enter a positive KM Coin amount to gift.'
            : 'Enter a valid non-negative KM Coin wallet balance.',
          'warning'
        );
        return false;
      }

      const targetUser = users.find((u) => u.uid === input.userId);
      const userRef = doc(db, 'users', input.userId);

      try {
        const srvSnap = await getDocFromServer(userRef).catch(() => getDoc(userRef).catch(() => null));
        const prevBalance = srvSnap && srvSnap.exists()
          ? Number(srvSnap.data()?.kmCoins || 0)
          : Number(targetUser?.kmCoins || 0);
        const prevNonWithdrawable = srvSnap && srvSnap.exists()
          ? Math.max(0, Number(srvSnap.data()?.nonWithdrawableCoins || 0))
          : Math.max(0, Number(targetUser?.nonWithdrawableCoins || 0));
        const targetDisplay =
          (srvSnap?.exists() ? (srvSnap.data()?.stageName || srvSnap.data()?.displayName) : '') ||
          targetUser?.stageName ||
          targetUser?.displayName ||
          'Kamweflex Member';

        const isWithdrawableGift = input.mode === 'gift' && input.coinType === 'withdrawable';
        const isNonWithdrawableGift = input.mode === 'gift' && input.coinType !== 'withdrawable';

        const nextBalance =
          input.mode === 'gift'
            ? Number((prevBalance + rawAmount).toFixed(2))
            : Number(Math.max(0, rawAmount).toFixed(2));
        const delta = Number((nextBalance - prevBalance).toFixed(2));

        // When gifting Withdrawable Coins: nonWithdrawableCoins remains untouched so coins are 100% withdrawable (and stay withdrawable even if shared)
        // When gifting Non-Withdrawable Coins: nonWithdrawableCoins increases by delta so coins cannot be withdrawn (and stay non-withdrawable even if shared)
        // When setting exact balance: nonWithdrawableCoins is safely capped by the new balance
        const nextNonWithdrawable =
          input.mode === 'gift'
            ? isWithdrawableGift
              ? prevNonWithdrawable
              : Number((prevNonWithdrawable + Math.max(0, delta)).toFixed(2))
            : Number(Math.min(prevNonWithdrawable, nextBalance).toFixed(2));

        const cleanNote = (input.note?.trim() || 'Special gift from Kamweflex Admin').slice(0, 220);

        if (canWriteUserCloudData(firebaseUser)) {
          await updateDoc(userRef, {
            kmCoins: nextBalance,
            nonWithdrawableCoins: nextNonWithdrawable,
            updatedAt: serverTimestamp(),
          });
        }

        setCloudUsers((prev) =>
          prev.map((u) =>
            u.uid === input.userId
              ? { ...u, kmCoins: nextBalance, nonWithdrawableCoins: nextNonWithdrawable }
              : u
          )
        );
        if (currentProfile?.uid === input.userId) {
          setCurrentProfile((prev) =>
            prev
              ? { ...prev, kmCoins: nextBalance, nonWithdrawableCoins: nextNonWithdrawable }
              : prev
          );
        }

        let createdTx: TransactionRecord | undefined;
        if (delta > 0) {
          const txId = sanitizeId(`tx_gift_${input.userId.slice(0, 12)}_${Date.now()}`);
          const refCode = `KFX_GIFT_${Date.now()}`.slice(0, 140);
          const giftLabel = isWithdrawableGift ? 'Withdrawable' : 'Non-Withdrawable';
          createdTx = {
            id: txId,
            userId: input.userId,
            userName: String(targetDisplay).slice(0, 130),
            type: 'admin_gift',
            amountCoins: delta,
            amountNaira: coinsToNaira(delta, coinEconomy.nairaPerCoin),
            amountLocal: coinsToNaira(delta, coinEconomy.nairaPerCoin),
            currencyCode: 'NGN',
            exchangeRateToNgn: 1,
            exchangeRateCapturedAtMs: Date.now(),
            status: 'completed',
            reference: refCode,
            payoutDestination: `Kamweflex Admin Coin Gift (${giftLabel}): ${cleanNote}`.slice(0, 230),
            adminAclUids: activeAdminAclUids,
          };
          setCloudTransactions((prev) => [createdTx!, ...prev]);
          if (canWriteUserCloudData(firebaseUser)) {
            await setDoc(doc(db, 'transactions', txId), {
              ...createdTx,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }

        // Send Official Kamweflex Notification to the recipient so they are notified immediately!
        const noticeId = sanitizeId(`msg_gift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
        const senderUid = currentProfile?.uid || sanitizeId(firebaseUser?.uid || 'admin');
        const senderDisplay = (currentProfile?.displayName || 'Kamweflex Admin').slice(0, 115);

        const deltaNairaStr = formatNairaFromCoins(Math.abs(delta), coinEconomy.nairaPerCoin);
        const nextNairaStr = formatNairaFromCoins(nextBalance, coinEconomy.nairaPerCoin);
        const withdrawableTag = isWithdrawableGift
          ? '(These coins are 100% eligible for Nigerian bank cash-out and remain withdrawable even if you share or gift them to others).'
          : '(These coins are strictly for in-app spending on Kamweflex and cannot be withdrawn to bank, even if shared with others).';

        const noticeBody =
          input.mode === 'gift'
            ? `🎁 Kamweflex Coin Gift Notification: You just received +${Math.abs(delta).toLocaleString()} ${isWithdrawableGift ? 'Withdrawable' : 'Non-Withdrawable'} Free KM Coins (${deltaNairaStr}) from Kamweflex Admin! Your updated KFX Wallet balance is 🪙 ${nextBalance.toLocaleString()} (${nextNairaStr}). Note: "${cleanNote}" ${withdrawableTag}`
            : `🪙 Kamweflex Wallet Update: Your KFX Wallet balance was updated by Kamweflex Admin from 🪙 ${prevBalance.toLocaleString()} to 🪙 ${nextBalance.toLocaleString()} (${nextNairaStr}). Note: "${cleanNote}"`;

        const noticeMsg: DirectMessage = {
          id: noticeId,
          artistId: sanitizeId(input.userId),
          artistName: String(targetDisplay).slice(0, 115),
          senderId: senderUid,
          senderName: senderDisplay,
          senderRole: 'admin',
          body: noticeBody.slice(0, 1450),
          read: false,
          adminAclUids: activeAdminAclUids,
        };

        setCloudMessages((prev) => [...prev, noticeMsg]);
        emitWs('platform:event', {
          kind: 'admin_coin_gift',
          userId: input.userId,
          newBalance: nextBalance,
          newNonWithdrawable: nextNonWithdrawable,
          transaction: createdTx,
        });
        emitWs('platform:event', { kind: 'direct_message', message: noticeMsg });

        if (canWriteUserCloudData(firebaseUser)) {
          await setDoc(doc(db, 'messages', noticeId), {
            ...noticeMsg,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }

        await recordAuditLog(
          input.mode === 'gift'
            ? isWithdrawableGift
              ? 'ADMIN_GIFTED_WITHDRAWABLE_COINS'
              : 'ADMIN_GIFTED_NON_WITHDRAWABLE_COINS'
            : 'ADMIN_ADJUSTED_WALLET',
          `${input.mode === 'gift' ? `Gifted +${rawAmount} (${isWithdrawableGift ? 'Withdrawable' : 'Non-Withdrawable'})` : `Adjusted balance (${prevBalance} -> ${nextBalance})`} KM Coins for "${targetDisplay}" (${input.userId}). Note: ${cleanNote}`
        );

        pushToast(
          input.mode === 'gift'
            ? `Gifted +${rawAmount.toLocaleString()} ${isWithdrawableGift ? 'Withdrawable' : 'Non-Withdrawable'} KM Coins (${formatNairaFromCoins(rawAmount, coinEconomy.nairaPerCoin)}) to ${targetDisplay} & sent Kamweflex notification!`
            : `Updated ${targetDisplay}'s wallet to ${nextBalance.toLocaleString()} KM Coins & sent Kamweflex notification!`,
          'success'
        );
        return true;
      } catch (err) {
        console.warn('Admin coin gift/adjust error:', err);
        pushToast('Unable to update user KM Coin balance on Kamweflex right now.', 'error');
        return false;
      }
    },
    [
      isAdmin,
      users,
      firebaseUser,
      currentProfile,
      coinEconomy.nairaPerCoin,
      activeAdminAclUids,
      emitWs,
      recordAuditLog,
      pushToast,
    ]
  );

  const adminDeleteUser = useCallback(
    async (userId: string, opts?: { skipConfirm?: boolean }) => {
      if (!isAdmin) return;
      if (userId === currentProfile?.uid) {
        pushToast('Cannot delete your own active Super Admin session.', 'error');
        return;
      }
      const targetUser = users.find((u) => u.uid === userId);
      if (!opts?.skipConfirm) {
        const confirmed = await requestConfirmation({
          title: 'Are you sure you want to delete permanently?',
          message: `Are you sure you want to delete permanently? Account "${
            targetUser?.stageName || targetUser?.displayName || userId
          }" will be permanently removed from the server.`,
          confirmLabel: 'Yes',
          cancelLabel: 'No',
          tone: 'danger',
        });
        if (!confirmed) return;
      }

      setCloudUsers((prev) => prev.filter((u) => u.uid !== userId));
      if (canWriteUserCloudData(firebaseUser)) {
        await deleteDoc(doc(db, 'users', userId)).catch(() => {});
        await deleteDoc(doc(db, 'users', userId, 'private', 'info')).catch(() => {});
        await deleteDoc(doc(db, 'admins', userId)).catch(() => {});
      }
      emitWs('admin:online-action', {
        targetUserIds: [userId],
        targetClientIds: [],
        actionType: 'force_disconnect',
        title: 'Account Deleted',
        message: 'Your account has been permanently removed by Kamweflex Administration.',
      });
      await recordAuditLog('USER_DELETED', `Permanently deleted user account ${userId}.`);
      pushToast('User account permanently deleted from server.', 'info');
    },
    [isAdmin, currentProfile, users, firebaseUser, requestConfirmation, emitWs, recordAuditLog, pushToast]
  );

  const adminExecuteOnlineUsersAction = useCallback(
    async (input: {
      targetUserIds: string[];
      targetClientIds: string[];
      actionType: 'notify' | 'mute_call' | 'force_disconnect';
      title?: string;
      message?: string;
    }) => {
      if (!isAdmin) return;
      const cleanUserIds = Array.from(new Set(input.targetUserIds.filter(Boolean)));
      const cleanClientIds = Array.from(new Set(input.targetClientIds.filter(Boolean)));
      if (cleanUserIds.length === 0 && cleanClientIds.length === 0) {
        pushToast('Select at least one online user first.', 'warning');
        return;
      }

      const cleanTitle = (input.title || 'Kamweflex Admin Notice').trim().slice(0, 130);
      const cleanMessage = (input.message || 'Official action from Kamweflex Admin.').trim().slice(0, 500);
      const cleanByName = (currentProfile?.stageName || currentProfile?.displayName || 'Admin')
        .trim()
        .slice(0, 80) || 'Admin';
      const cmdId = sanitizeId(`cmd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

      emitWs('admin:online-action', {
        id: cmdId,
        targetUserIds: cleanUserIds,
        targetClientIds: cleanClientIds,
        actionType: input.actionType,
        title: cleanTitle,
        message: cleanMessage,
        byName: cleanByName,
      });

      // Dispatch command via Firestore /onlinePresence/{sessionId} for active signed-in users
      if (canWriteUserCloudData(firebaseUser)) {
        const matchedFirestoreIds = new Set<string>(
          cleanClientIds.filter((cid) => Boolean(firestorePresenceUsers[cid]))
        );
        const uidSet = new Set(cleanUserIds.filter((uid) => uid !== 'guest'));
        for (const [cid, fsSess] of Object.entries(firestorePresenceUsers)) {
          if (fsSess.userId && uidSet.has(fsSess.userId)) {
            matchedFirestoreIds.add(cid);
          }
        }
        await Promise.allSettled(
          Array.from(matchedFirestoreIds).map((cid) =>
            updateDoc(doc(db, 'onlinePresence', cid), {
              adminCommand: {
                id: cmdId,
                actionType: input.actionType,
                title: cleanTitle || 'Kamweflex Admin Notice',
                message: cleanMessage || 'Official action from Kamweflex Admin.',
                byName: cleanByName,
                issuedAtMs: Date.now(),
              },
              updatedAt: serverTimestamp(),
            })
          )
        );
      }

      // Queue command for HTTP/guest visitor sessions via server REST endpoint
      const actionHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
      void callExternalApi('/api/admin/online-action', {
        service: 'analytics',
        operationLabel: 'Online user moderation dispatch',
        fetchInit: {
          method: 'POST',
          headers: actionHeaders,
          body: JSON.stringify({
            targetUserIds: cleanUserIds,
            targetClientIds: cleanClientIds,
            actionType: input.actionType,
            title: cleanTitle,
            message: cleanMessage,
            byName: cleanByName,
          }),
        },
        timeoutMs: 10_000,
        retries: 0,
        notifyOnError: false,
        suppressConsoleError: true,
      });

      if (input.actionType === 'force_disconnect') {
        const cidSet = new Set(cleanClientIds);
        const uidSet = new Set(cleanUserIds.filter((u) => u !== 'guest'));
        setFirestorePresenceUsers((prev) => {
          const next = { ...prev };
          for (const [cid, item] of Object.entries(next)) {
            if (cidSet.has(cid) || (item.userId && uidSet.has(item.userId))) {
              delete next[cid];
            }
          }
          return next;
        });
        setServerHttpOnlineUsers((prev) =>
          prev.filter((u) => !cidSet.has(u.clientId) && !(u.userId && uidSet.has(u.userId)))
        );
      }

      // Also persist an in-app notification for targeted signed-in accounts when notifying
      if (input.actionType === 'notify' && canWriteUserCloudData(firebaseUser) && currentProfile) {
        const registeredUids = cleanUserIds.filter((uid) => uid !== 'guest');
        for (const uid of registeredUids) {
          const notifId = sanitizeId(`unotif_adm_${uid.slice(0, 10)}_${Date.now()}`);
          await setDoc(doc(db, 'userNotifications', notifId), {
            id: notifId,
            recipientUid: uid,
            category: 'announcement',
            title: cleanTitle,
            body: cleanMessage,
            deepLinkPage: ActivePageView.HOME,
            senderUid: currentProfile.uid,
            senderName: (currentProfile.stageName || currentProfile.displayName).slice(0, 115),
            dedupeKey: `adm_direct_${uid}_${Math.floor(Date.now() / 3000)}`,
            read: false,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      const totalTargets = Math.max(cleanClientIds.length, cleanUserIds.length);
      await recordAuditLog(
        'ONLINE_USERS_ADMIN_ACTION',
        `Executed "${input.actionType}" on ${totalTargets} online session(s): ${cleanMessage}`
      );
      pushToast(
        `Applied "${input.actionType.replace('_', ' ')}" to ${totalTargets} online user${
          totalTargets === 1 ? '' : 's'
        }!`,
        'success'
      );
    },
    [
      isAdmin,
      firebaseUser,
      currentProfile,
      firestorePresenceUsers,
      callExternalApi,
      emitWs,
      recordAuditLog,
      pushToast,
    ]
  );

  const adminDeleteVerificationRequest = useCallback(
    async (reqId: string) => {
      if (!isAdmin || !reqId) return;
      const target = verificationRequests.find((r) => r.id === reqId);
      const confirmed = await requestConfirmation({
        title: 'Are you sure you want to delete permanently?',
        message: `Are you sure you want to delete permanently? Verification request for "${
          target?.stageName || reqId
        }" will be permanently removed from the server.`,
        confirmLabel: 'Yes',
        cancelLabel: 'No',
        tone: 'danger',
      });
      if (!confirmed) return;
      setCloudVerifications((prev) => prev.filter((r) => r.id !== reqId));
      if (canWriteUserCloudData(firebaseUser)) {
        await deleteDoc(doc(db, 'verificationRequests', reqId)).catch(() => {});
      }
      await recordAuditLog('VERIFICATION_DELETED', `Permanently deleted verification request ${reqId}.`);
      pushToast('Verification request permanently deleted from server.', 'info');
    },
    [isAdmin, verificationRequests, firebaseUser, requestConfirmation, recordAuditLog, pushToast]
  );

  const adminDeleteMediaRepairRequest = useCallback(
    async (reqId: string) => {
      if (!isAdmin || !reqId) return;
      const target = mediaRepairRequests.find((r) => r.id === reqId);
      const confirmed = await requestConfirmation({
        title: 'Are you sure you want to delete permanently?',
        message: `Are you sure you want to delete permanently? Media repair request for "${
          target?.trackTitle || reqId
        }" will be permanently removed from the server.`,
        confirmLabel: 'Yes',
        cancelLabel: 'No',
        tone: 'danger',
      });
      if (!confirmed) return;
      setCloudRepairRequests((prev) => prev.filter((r) => r.id !== reqId));
      if (canWriteUserCloudData(firebaseUser)) {
        await deleteDoc(doc(db, 'mediaRepairRequests', reqId)).catch(() => {});
      }
      if (target && target.status !== 'approved') {
        const proposedStorageRefs = Array.from(
          new Set(
            [
              target.proposedStoragePath,
              target.proposedMediaUrl,
              target.proposedCoverStoragePath,
              target.proposedCoverUrl,
            ]
              .map((refStr) => extractStorageObjectPath(refStr))
              .filter((p): p is string => Boolean(p))
          )
        );
        if (proposedStorageRefs.length > 0) {
          void Promise.allSettled(proposedStorageRefs.map((p) => deleteStorageObjectByRef(p)));
        }
      }
      await recordAuditLog('MEDIA_REPAIR_DELETED', `Permanently deleted media repair request ${reqId}.`);
      pushToast('Media repair request permanently deleted from server.', 'info');
    },
    [isAdmin, mediaRepairRequests, firebaseUser, requestConfirmation, recordAuditLog, pushToast]
  );

  const syncAdminAclAcrossCollections = useCallback(
    async (nextAclUids: string[]) => {
      if (!isSuperAdmin || !canWriteUserCloudData(firebaseUser)) return;
      const boundedAcl = Array.from(new Set(nextAclUids.filter(Boolean))).slice(0, 20);
      const targets: Array<{ col: string; id: string }> = [
        ...cloudTracks.map((d) => ({ col: 'tracks', id: d.id })),
        ...cloudUsers.map((d) => ({ col: 'users', id: d.uid })),
        ...cloudTransactions.map((d) => ({ col: 'transactions', id: d.id })),
        ...cloudVerifications.map((d) => ({ col: 'verificationRequests', id: d.id })),
        ...cloudRepairRequests.map((d) => ({ col: 'mediaRepairRequests', id: d.id })),
        ...cloudMessages.map((d) => ({ col: 'messages', id: d.id })),
        ...cloudAlerts.map((d) => ({ col: 'notifications', id: d.id })),
        ...cloudAuditLogs.map((d) => ({ col: 'auditLogs', id: d.id })),
      ];

      for (let i = 0; i < targets.length; i += 350) {
        const chunk = targets.slice(i, i + 350);
        const batch = writeBatch(db);
        chunk.forEach(({ col, id }) => {
          batch.update(doc(db, col, id), { adminAclUids: boundedAcl });
        });
        try {
          await batch.commit();
        } catch {
          // Resilient per-doc fallback so one legacy document never blocks ACL sync on other records
          await Promise.allSettled(
            chunk.map(({ col, id }) =>
              updateDoc(doc(db, col, id), { adminAclUids: boundedAcl })
            )
          );
        }
      }
    },
    [
      isSuperAdmin,
      firebaseUser,
      cloudTracks,
      cloudUsers,
      cloudTransactions,
      cloudVerifications,
      cloudRepairRequests,
      cloudMessages,
      cloudAlerts,
      cloudAuditLogs,
    ]
  );

  const addTeamAdmin = useCallback(
    async (input: {
      uid: string;
      email: string;
      displayName: string;
      role: 'moderator' | 'auditor';
      scopes: AdminSectionTab[];
    }) => {
      if (!isSuperAdmin) {
        pushToast('Only the Super Admin can assign Team Admin roles.', 'error');
        return;
      }
      const cleanUid = input.uid.trim();
      if (!cleanUid || cleanUid.startsWith('admin_')) {
        pushToast(
          'Please select a registered Kamweflex user account so their real UID receives permissions.',
          'error'
        );
        return;
      }

      // Enforce maximum of 3 delegated Team & Admins (updating scopes on an existing one of the 3 is always allowed!)
      const existingDelegated = teamAdmins.filter(
        (a) => a.role !== 'super_admin' && !a.uid.startsWith('admin_') && a.uid !== cleanUid
      );
      if (existingDelegated.length >= 3) {
        pushToast(
          'Super Admin can delegate up to 3 Team & Admins maximum (3/3 slots filled). Revoke one first to delegate another person.',
          'warning'
        );
        return;
      }

      const cleanScopes = Array.from(new Set(input.scopes)).slice(0, 15);
      const record: AdminRecord = {
        uid: cleanUid,
        email: (input.email.trim() || `${cleanUid.slice(0, 12)}@kamweflex.com`).slice(0, 190),
        displayName: input.displayName.trim().slice(0, 115),
        role: input.role,
        scopes: cleanScopes,
      };
      const updatedTeam = [...teamAdmins.filter((a) => a.uid !== cleanUid), record];
      setTeamAdmins(updatedTeam);
      setCloudUsers((prev) =>
        prev.map((u) =>
          u.uid === cleanUid
            ? { ...u, role: 'admin', assignedAdminScopes: cleanScopes }
            : u
        )
      );
      if (currentProfile?.uid === cleanUid) {
        setCurrentProfile((prev) =>
          prev ? { ...prev, role: 'admin', assignedAdminScopes: cleanScopes } : prev
        );
      }

      // Broadcast instant role + Admin Dashboard access over WebSocket immediately so active sessions unlock in 0ms!
      emitWs('platform:event', {
        kind: 'user_role_updated',
        userId: cleanUid,
        updates: { role: 'admin', assignedAdminScopes: cleanScopes },
      });

      if (canWriteUserCloudData(firebaseUser) && firebaseUser) {
        const admRef = doc(db, 'admins', cleanUid);
        const existingAdmSnap = await getDocFromServer(admRef).catch(() =>
          getDoc(admRef).catch(() => null)
        );
        if (existingAdmSnap && existingAdmSnap.exists()) {
          await updateDoc(admRef, {
            email: record.email,
            displayName: record.displayName,
            role: record.role,
            scopes: record.scopes,
          }).catch((err) => {
            console.warn('Update team admin record warning:', err);
          });
        } else {
          await setDoc(admRef, {
            ...record,
            createdAt: serverTimestamp(),
          }).catch((err) => {
            console.warn('Set team admin record warning:', err);
          });
        }

        await updateDoc(doc(db, 'users', cleanUid), {
          role: 'admin',
          assignedAdminScopes: cleanScopes,
          updatedAt: serverTimestamp(),
        }).catch(async () => {
          await setDoc(
            doc(db, 'users', cleanUid),
            {
              role: 'admin',
              assignedAdminScopes: cleanScopes,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {});
        });

        const allTeamUids = Array.from(
          new Set([
            ...updatedTeam.map((a) => a.uid),
            ...cloudUsers
              .filter(
                (u) =>
                  u.role === 'admin' ||
                  (u.assignedAdminScopes && u.assignedAdminScopes.length > 0)
              )
              .map((u) => u.uid),
          ])
        );
        void syncAdminAclAcrossCollections(allTeamUids);

        // Send instant notification to the delegated admin listing their assigned features
        const noticeId = sanitizeId(`msg_admrole_${cleanUid.slice(0, 10)}_${Date.now()}`);
        const noticeMsg: DirectMessage = {
          id: noticeId,
          artistId: cleanUid,
          artistName: record.displayName,
          senderId: currentProfile?.uid || firebaseUser.uid,
          senderName: (currentProfile?.displayName || 'Kamweflex Super Admin').slice(0, 115),
          senderRole: 'admin',
          body: `🛡️ Official Admin Assignment: You have been granted ${
            record.role === 'moderator' ? 'Moderator' : 'Auditor'
          } Admin access on Kamweflex with ${
            cleanScopes.length
          } assigned section(s)! Open your Profile or top Menu to launch your Assigned Admin Dashboard immediately.`,
          read: false,
          adminAclUids: allTeamUids.slice(0, 20),
        };
        setCloudMessages((prev) => [...prev, noticeMsg]);
        emitWs('platform:event', { kind: 'direct_message', message: noticeMsg });
        await setDoc(doc(db, 'messages', noticeId), {
          ...noticeMsg,
          createdAt: serverTimestamp(),
        }).catch(() => {});

        // Also dispatch real-time User Push/In-App Notification
        const notifId = sanitizeId(`unotif_adm_${cleanUid.slice(0, 10)}_${Date.now()}`);
        const roleNotifDoc = {
          id: notifId,
          recipientUid: cleanUid,
          category: 'account_update' as const,
          title: '🛡️ Admin Access Enabled on Your Profile',
          body: `You were delegated as a Kamweflex ${
            record.role === 'moderator' ? 'Moderator' : 'Auditor'
          } with ${cleanScopes.length} section(s). Tap to open your Admin Dashboard!`.slice(0, 350),
          deepLinkPage: ActivePageView.ADMIN_DASHBOARD,
          senderUid: currentProfile?.uid || firebaseUser.uid,
          senderName: (currentProfile?.displayName || 'Kamweflex Super Admin').slice(0, 115),
          dedupeKey: `adm_${cleanUid}_${cleanScopes.length}_${Math.floor(Date.now() / 5000)}`,
          read: false,
        };
        await setDoc(doc(db, 'userNotifications', notifId), {
          ...roleNotifDoc,
          createdAt: serverTimestamp(),
        }).catch(() => {});
        const roleNotifHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
        void callExternalApi('/api/notifications/dispatch', {
          service: 'notifications',
          operationLabel: 'Role update notification dispatch',
          fetchInit: {
            method: 'POST',
            headers: roleNotifHeaders,
            body: JSON.stringify({ ...roleNotifDoc, createdAtMs: Date.now() }),
          },
          toastTone: 'warning',
          toastCooldownMs: 60_000,
        });
      }

      await recordAuditLog(
        'TEAM_ADMIN_ADDED',
        `Assigned ${record.role} to ${record.displayName} (${record.email}) with scopes: ${record.scopes.join(', ')}`
      );
      pushToast(
        `Instantly granted Admin access (${cleanScopes.length} feature(s)) to ${record.displayName}'s profile!`,
        'success'
      );
    },
    [
      isSuperAdmin,
      teamAdmins,
      cloudUsers,
      currentProfile,
      firebaseUser,
      syncAdminAclAcrossCollections,
      emitWs,
      recordAuditLog,
      pushToast,
    ]
  );

  const revokeTeamAdmin = useCallback(
    async (uid: string) => {
      if (!isSuperAdmin) {
        pushToast('Only the Super Admin can revoke Team Admin roles.', 'error');
        return;
      }
      const targetAdm = teamAdmins.find((a) => a.uid === uid);
      const targetUsr = cloudUsers.find((u) => u.uid === uid);
      const restoredRole: UserRole = targetUsr?.artistVerified ? 'artist' : 'listener';
      const confirmed = await requestConfirmation({
        title: 'Revoke Team Admin Permissions?',
        message: `Are you sure you want to remove Admin permissions from "${
          targetAdm?.displayName || uid
        }"?`,
        confirmLabel: 'Yes, Revoke Admin',
        cancelLabel: 'Cancel',
        tone: 'danger',
      });
      if (!confirmed) return;

      const updatedTeam = teamAdmins.filter((a) => a.uid !== uid);
      setTeamAdmins(updatedTeam);
      setCloudUsers((prev) =>
        prev.map((u) =>
          u.uid === uid ? { ...u, role: restoredRole, assignedAdminScopes: [] } : u
        )
      );
      emitWs('platform:event', {
        kind: 'user_role_updated',
        userId: uid,
        updates: { role: restoredRole, assignedAdminScopes: [] },
      });
      if (canWriteUserCloudData(firebaseUser)) {
        await deleteDoc(doc(db, 'admins', uid)).catch(() => {});
        await updateDoc(doc(db, 'users', uid), {
          role: restoredRole,
          assignedAdminScopes: [],
          updatedAt: serverTimestamp(),
        }).catch(() => {});
        void syncAdminAclAcrossCollections(updatedTeam.map((a) => a.uid));
      }
      await recordAuditLog('TEAM_ADMIN_REVOKED', `Revoked admin privileges for UID ${uid}.`);
      pushToast('Revoked team admin permissions.', 'warning');
    },
    [isSuperAdmin, teamAdmins, cloudUsers, firebaseUser, requestConfirmation, syncAdminAclAcrossCollections, emitWs, recordAuditLog, pushToast]
  );

  const syncTeamAdminPermissionsNow = useCallback(async () => {
    if (!isSuperAdmin || !canWriteUserCloudData(firebaseUser) || !firebaseUser) {
      pushToast('Only the Super Admin can run full Team Admin permission sync.', 'error');
      return;
    }

    const defaultDelegatedScopes: AdminSectionTab[] = [
      AdminSectionTab.ANALYTICS,
      AdminSectionTab.APPROVAL_MODERATION,
      AdminSectionTab.MUSIC_MODERATION_SUSPENSION,
      AdminSectionTab.ARTISTS_VERIFICATIONS,
      AdminSectionTab.APPROVED_ARTISTS,
      AdminSectionTab.ALL_USERS,
      AdminSectionTab.COIN_ECONOMY,
      AdminSectionTab.TOP_ANNOUNCEMENT_BANNER,
      AdminSectionTab.COVER_ART_STUDIO,
    ];

    const mergedTeamMap = new Map<string, AdminRecord>();
    for (const adm of teamAdmins) {
      if (adm.uid && !adm.uid.startsWith('admin_')) {
        mergedTeamMap.set(adm.uid, adm);
      }
    }

    // Reconcile any user whose profile has role === 'admin' or non-empty assignedAdminScopes (excluding Super Admin) into /admins/{uid}
    for (const u of cloudUsers) {
      if (
        (u.role === 'admin' || (u.assignedAdminScopes && u.assignedAdminScopes.length > 0)) &&
        u.uid !== firebaseUser.uid &&
        !mergedTeamMap.has(u.uid)
      ) {
        const scopes = u.assignedAdminScopes?.length ? u.assignedAdminScopes : defaultDelegatedScopes;
        const reconciled: AdminRecord = {
          uid: u.uid,
          email: `${u.uid.slice(0, 12)}@kamweflex.com`,
          displayName: (u.stageName || u.displayName || 'Team Admin').slice(0, 115),
          role: 'moderator',
          scopes,
        };
        mergedTeamMap.set(u.uid, reconciled);
        await setDoc(doc(db, 'admins', u.uid), {
          ...reconciled,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    }

    // Ensure every /admins/{uid} has matching role: 'admin' & assignedAdminScopes on /users/{uid}
    for (const [uid, rec] of mergedTeamMap.entries()) {
      await updateDoc(doc(db, 'users', uid), {
        role: 'admin',
        assignedAdminScopes: rec.scopes,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    const allAclUids = Array.from(mergedTeamMap.keys());
    await syncAdminAclAcrossCollections(allAclUids);
    pushToast(
      `Synchronized permissions & ACL access for ${allAclUids.length} assigned Team Admin(s)!`,
      'success'
    );
  }, [isSuperAdmin, firebaseUser, teamAdmins, cloudUsers, syncAdminAclAcrossCollections, pushToast]);

  // Automatic one-time background reconciliation when Super Admin opens the platform so existing assigned admins immediately work
  const autoReconciledAdminsRef = useRef<string>('');
  useEffect(() => {
    if (!isSuperAdmin || !canWriteUserCloudData(firebaseUser) || !firebaseUser || cloudUsers.length === 0) return;
    const adminUsersWithoutDoc = cloudUsers.filter(
      (u) =>
        (u.role === 'admin' || (u.assignedAdminScopes && u.assignedAdminScopes.length > 0)) &&
        u.uid !== firebaseUser.uid &&
        !teamAdmins.some((a) => a.uid === u.uid)
    );
    const activeUids = Array.from(
      new Set([
        ...teamAdmins.filter((a) => !a.uid.startsWith('admin_')).map((a) => a.uid),
        ...adminUsersWithoutDoc.map((u) => u.uid),
      ])
    ).sort();

    if (activeUids.length === 0) return;
    const signature = `${activeUids.join(',')}:${adminUsersWithoutDoc.length}`;
    if (autoReconciledAdminsRef.current === signature) return;

    const sampleMissingAcl =
      adminUsersWithoutDoc.length > 0 ||
      cloudTracks.some((t) => activeUids.some((id) => !t.adminAclUids?.includes(id))) ||
      cloudVerifications.some((v) => activeUids.some((id) => !v.adminAclUids?.includes(id))) ||
      cloudTransactions.some((tx) => activeUids.some((id) => !tx.adminAclUids?.includes(id)));

    autoReconciledAdminsRef.current = signature;
    if (sampleMissingAcl) {
      void (async () => {
        for (const u of adminUsersWithoutDoc) {
          const scopes = u.assignedAdminScopes?.length
            ? u.assignedAdminScopes
            : [
                AdminSectionTab.ANALYTICS,
                AdminSectionTab.APPROVAL_MODERATION,
                AdminSectionTab.MUSIC_MODERATION_SUSPENSION,
                AdminSectionTab.ARTISTS_VERIFICATIONS,
                AdminSectionTab.APPROVED_ARTISTS,
                AdminSectionTab.ALL_USERS,
                AdminSectionTab.COIN_ECONOMY,
                AdminSectionTab.TOP_ANNOUNCEMENT_BANNER,
                AdminSectionTab.COVER_ART_STUDIO,
              ];
          await setDoc(doc(db, 'admins', u.uid), {
            uid: u.uid,
            email: `${u.uid.slice(0, 12)}@kamweflex.com`,
            displayName: (u.stageName || u.displayName || 'Team Admin').slice(0, 115),
            role: 'moderator',
            scopes,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
        for (const adm of teamAdmins) {
          if (!adm.uid.startsWith('admin_')) {
            const usr = cloudUsers.find((u) => u.uid === adm.uid);
            if (usr && (usr.role !== 'admin' || !usr.assignedAdminScopes?.length)) {
              await updateDoc(doc(db, 'users', adm.uid), {
                role: 'admin',
                assignedAdminScopes: adm.scopes,
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          }
        }
        await syncAdminAclAcrossCollections(activeUids);
      })();
    }
  }, [
    isSuperAdmin,
    firebaseUser,
    teamAdmins,
    cloudUsers,
    cloudTracks,
    cloudVerifications,
    cloudTransactions,
    syncAdminAclAcrossCollections,
  ]);

  const markAlertRead = useCallback(
    async (alertId: string) => {
      setCloudAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, read: true } : a)));
      if (isAdmin && canWriteUserCloudData(firebaseUser)) {
        await updateDoc(doc(db, 'notifications', alertId), { read: true }).catch(() => {});
      }
    },
    [isAdmin, firebaseUser]
  );

  const markSelectedAlertsRead = useCallback(
    async (alertIds: string[]) => {
      if (alertIds.length === 0) return;
      const idSet = new Set(alertIds);
      setCloudAlerts((prev) => prev.map((a) => (idSet.has(a.id) ? { ...a, read: true } : a)));
      if (isAdmin && canWriteUserCloudData(firebaseUser)) {
        for (const id of idSet) {
          await updateDoc(doc(db, 'notifications', id), { read: true }).catch(() => {});
        }
      }
      pushToast(`Marked ${idSet.size} notification(s) as read.`, 'info');
    },
    [isAdmin, firebaseUser, pushToast]
  );

  const deleteAdminAlerts = useCallback(
    async (alertIds: string[]) => {
      if (!isAdmin || alertIds.length === 0) return;
      const idSet = new Set(alertIds);
      const confirmed = await requestConfirmation({
        title: 'Are you sure you want to delete permanently?',
        message: `Are you sure you want to delete permanently? ${
          idSet.size === 1 ? 'This notification' : `These ${idSet.size} notifications`
        } will be permanently deleted from the server.`,
        confirmLabel: 'Yes',
        cancelLabel: 'No',
        tone: 'danger',
      });
      if (!confirmed) return;

      setCloudAlerts((prev) => prev.filter((a) => !idSet.has(a.id)));
      if (canWriteUserCloudData(firebaseUser)) {
        for (const id of idSet) {
          await deleteDoc(doc(db, 'notifications', id)).catch(() => {});
        }
      }
      pushToast(`Deleted ${idSet.size} notification(s).`, 'info');
    },
    [isAdmin, firebaseUser, requestConfirmation, pushToast]
  );

  const markAllAlertsRead = useCallback(async () => {
    setCloudAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
    if (isAdmin && canWriteUserCloudData(firebaseUser)) {
      for (const item of cloudAlerts) {
        if (!item.read) {
          await updateDoc(doc(db, 'notifications', item.id), { read: true }).catch(() => {});
        }
      }
    }
    pushToast('All notifications marked as read.', 'info');
  }, [isAdmin, firebaseUser, cloudAlerts, pushToast]);

  // Notification subscriptions are managed centrally via useFirestoreSubscriptions above.

  const userNotifications = useMemo(() => {
    return userNotificationsRaw
      .filter((n) => {
        if (dismissedNotifIds.has(n.id)) return false;
        if (!notificationPrefs.enabled) return false;
        if (n.category === 'new_release') return notificationPrefs.newReleases;
        if (n.category === 'announcement') return notificationPrefs.announcements;
        if (n.category === 'message') return notificationPrefs.messages;
        if (n.category === 'account_update') return notificationPrefs.accountUpdates;
        return true;
      })
      .map((n) => {
        const tsMs = n.createdAtMs || extractItemEpochMs(n);
        let createdAtLabel = n.createdAtLabel || '';
        if (!createdAtLabel && tsMs > 0) {
          try {
            createdAtLabel = new Date(tsMs).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });
          } catch {
            createdAtLabel = '';
          }
        }
        return {
          ...n,
          read: Boolean(n.read || readNotifIds.has(n.id)),
          createdAtLabel,
        };
      })
      .sort(
        (a, b) =>
          (b.createdAtMs || extractItemEpochMs(b)) - (a.createdAtMs || extractItemEpochMs(a))
      );
  }, [userNotificationsRaw, dismissedNotifIds, notificationPrefs, readNotifIds]);

  const unreadUserNotificationsCount = useMemo(
    () => userNotifications.filter((n) => !n.read).length,
    [userNotifications]
  );

  const enablePushNotifications = useCallback(async (): Promise<boolean> => {
    const cleanPrefs: NotificationPreferences = {
      enabled: Boolean(notificationPrefs.enabled),
      newReleases: Boolean(notificationPrefs.newReleases),
      announcements: Boolean(notificationPrefs.announcements),
      messages: Boolean(notificationPrefs.messages),
      accountUpdates: Boolean(notificationPrefs.accountUpdates),
    };

    const nativeBridge = getKamweflexNativeBridge();
    if (nativeBridge || isAndroidWebViewRuntime()) {
      try {
        let permGranted = pushPermissionState === 'granted';
        if (nativeBridge) {
          permGranted = await new Promise<boolean>((resolve) => {
            let settled = false;
            const finish = (ok: boolean) => {
              if (settled) return;
              settled = true;
              window.removeEventListener('kfx:native-bridge-message', onNativeMsg as EventListener);
              window.clearTimeout(timer);
              resolve(ok);
            };
            const onNativeMsg = (ev: Event) => {
              const detail = (ev as CustomEvent<any>).detail;
              if (detail?.type === 'pushStatus') {
                const perm: NotificationPermission =
                  detail.permission === 'granted'
                    ? 'granted'
                    : detail.permission === 'denied'
                    ? 'denied'
                    : 'default';
                setPushPermissionState(perm);
                finish(perm === 'granted');
              }
            };
            const timer = window.setTimeout(() => {
              let cachedToken = '';
              try {
                cachedToken = window.localStorage.getItem('kamweflex_android_fcm_token') || '';
              } catch {
                // ignore
              }
              finish(pushPermissionState === 'granted' || Boolean(cachedToken));
            }, 8000);
            window.addEventListener('kfx:native-bridge-message', onNativeMsg as EventListener);
            nativeBridge.postMessage(JSON.stringify({ type: 'requestPushPermission' }));
          });
        }

        if (!permGranted) {
          pushToast(
            'Notification permission was not granted. Enable alerts in your Android settings anytime.',
            'warning'
          );
          return false;
        }

        setPushPermissionState('granted');
        let fcmToken = '';
        try {
          fcmToken = window.localStorage.getItem('kamweflex_android_fcm_token') || '';
        } catch {
          // ignore
        }

        if (firebaseUser && currentProfile && canWriteUserCloudData(firebaseUser)) {
          const deviceId = fcmToken
            ? `android_${fcmToken.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'device'}`
            : getOrCreateDeviceId();
          await setDoc(
            doc(db, 'users', currentProfile.uid, 'devices', deviceId),
            {
              deviceId,
              uid: currentProfile.uid,
              fcmToken: fcmToken || `android_pending_${deviceId}`,
              platform: 'android',
              enabled: true,
              newReleases: cleanPrefs.newReleases,
              announcements: cleanPrefs.announcements,
              messages: cleanPrefs.messages,
              accountUpdates: cleanPrefs.accountUpdates,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {});
        }

        pushToast(
          'Native Android push notifications enabled! You will receive new release, message, and account alerts.',
          'success'
        );
        return true;
      } catch {
        pushToast('Unable to enable Android push notifications right now.', 'error');
        return false;
      }
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      pushToast('System push notifications are not supported in this browser.', 'warning');
      return false;
    }
    try {
      const perm = await window.Notification.requestPermission();
      setPushPermissionState(perm);
      if (perm !== 'granted') {
        pushToast(
          'Notification permission was not granted. Enable notifications in your browser/phone settings anytime.',
          'warning'
        );
        return false;
      }

      let fcmToken = '';
      try {
        const vapidKey = (import.meta as unknown as { env?: Record<string, string> }).env
          ?.VITE_FCM_VAPID_KEY;
        if (vapidKey && navigator.serviceWorker) {
          const swReg = await navigator.serviceWorker.ready;
          const messagingMod = await import('firebase/messaging');
          if (await messagingMod.isSupported()) {
            const messaging = messagingMod.getMessaging();
            fcmToken = await messagingMod.getToken(messaging, {
              vapidKey,
              serviceWorkerRegistration: swReg,
            });
          }
        }
      } catch {
        // Optional WebPush VAPID token — SW + WebSocket background notifications remain active
      }

      if (firebaseUser && currentProfile && canWriteUserCloudData(firebaseUser)) {
        const deviceId = getOrCreateDeviceId();
        await setDoc(
          doc(db, 'users', currentProfile.uid, 'devices', deviceId),
          {
            deviceId,
            uid: currentProfile.uid,
            fcmToken: fcmToken || `webpush_${deviceId}`,
            platform: /android/i.test(navigator.userAgent) ? 'android' : 'web',
            enabled: true,
            newReleases: cleanPrefs.newReleases,
            announcements: cleanPrefs.announcements,
            messages: cleanPrefs.messages,
            accountUpdates: cleanPrefs.accountUpdates,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      }

      pushToast(
        'Push notifications enabled! You will receive new release, message, and account alerts.',
        'success'
      );
      return true;
    } catch {
      pushToast('Unable to enable push notifications right now.', 'error');
      return false;
    }
  }, [firebaseUser, currentProfile, notificationPrefs, pushPermissionState, pushToast]);

  const updateNotificationPreferences = useCallback(
    async (next: Partial<NotificationPreferences>) => {
      const mergedRaw = {
        ...notificationPrefs,
        ...next,
      };
      const merged: NotificationPreferences = {
        enabled: Boolean(mergedRaw.enabled),
        newReleases: Boolean(mergedRaw.newReleases),
        announcements: Boolean(mergedRaw.announcements),
        messages: Boolean(mergedRaw.messages),
        accountUpdates: Boolean(mergedRaw.accountUpdates),
      };
      notificationPrefsRef.current = merged;
      setNotificationPrefs(merged);
      try {
        window.localStorage.setItem(NOTIF_PREFS_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore
      }
      if (firebaseUser && currentProfile && canWriteUserCloudData(firebaseUser)) {
        let cachedAndroidToken = '';
        try {
          cachedAndroidToken = window.localStorage.getItem('kamweflex_android_fcm_token') || '';
        } catch {
          // ignore
        }
        const deviceId =
          cachedAndroidToken && (isAndroidWebViewRuntime() || getKamweflexNativeBridge())
            ? `android_${cachedAndroidToken.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'device'}`
            : getOrCreateDeviceId();
        await setDoc(
          doc(db, 'users', currentProfile.uid, 'devices', deviceId),
          {
            deviceId,
            uid: currentProfile.uid,
            platform:
              isAndroidWebViewRuntime() || /android/i.test(navigator.userAgent)
                ? 'android'
                : 'web',
            ...merged,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      }
    },
    [notificationPrefs, firebaseUser, currentProfile]
  );

  const markUserNotificationRead = useCallback(
    async (notifId: string) => {
      if (!notifId) return;
      // 1. Immediate optimistic update (decrements badge count instantly with zero lag)
      setReadNotifIds((prev) => {
        const next = new Set(prev);
        next.add(notifId);
        persistReadNotificationIds(next);
        return next;
      });

      // 2. Persistent cloud write to /users/{uid}/notificationStates/{notifId}
      if (currentProfile?.uid && canWriteUserCloudData(firebaseUser)) {
        void setDoc(
          doc(db, 'users', currentProfile.uid, 'notificationStates', notifId),
          {
            userId: currentProfile.uid,
            notifId,
            read: true,
            readAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch((err) => console.warn('Persist notif read state notice:', err));
      }

      // 3. If direct personal notification, also update document in userNotifications
      const target = userNotificationsRaw.find((n) => n.id === notifId);
      if (
        target &&
        currentProfile?.uid &&
        target.recipientUid === currentProfile.uid &&
        canWriteUserCloudData(firebaseUser)
      ) {
        await updateDoc(doc(db, 'userNotifications', notifId), { read: true }).catch(() => {});
      }
    },
    [userNotificationsRaw, currentProfile?.uid, firebaseUser]
  );

  const markAllUserNotificationsRead = useCallback(async () => {
    // 1. Immediate optimistic UI update
    setReadNotifIds((prev) => {
      const next = new Set(prev);
      for (const n of userNotificationsRaw) next.add(n.id);
      persistReadNotificationIds(next);
      return next;
    });

    // 2. Batch write read state to /users/{uid}/notificationStates/{notifId}
    if (currentProfile?.uid && canWriteUserCloudData(firebaseUser)) {
      const batch = writeBatch(db);
      let count = 0;
      for (const n of userNotificationsRaw) {
        if (!readNotifIds.has(n.id)) {
          const stateRef = doc(db, 'users', currentProfile.uid, 'notificationStates', n.id);
          batch.set(
            stateRef,
            {
              userId: currentProfile.uid,
              notifId: n.id,
              read: true,
              readAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          count++;
          if (n.recipientUid === currentProfile.uid && !n.read) {
            batch.update(doc(db, 'userNotifications', n.id), { read: true });
          }
          if (count >= 400) break;
        }
      }
      if (count > 0) {
        await batch.commit().catch((err) => console.warn('Batch mark all read notice:', err));
      }
    }
  }, [userNotificationsRaw, readNotifIds, currentProfile?.uid, firebaseUser]);

  const deleteUserNotifications = useCallback(
    async (notifIds: string[]) => {
      const cleanIds = Array.from(new Set(notifIds.filter(Boolean)));
      if (cleanIds.length === 0) return;

      const confirmed = await requestConfirmation({
        title: 'Are you sure you want to delete permanently?',
        message: `Are you sure you want to delete permanently? ${
          cleanIds.length === 1
            ? 'This selected notification'
            : `These ${cleanIds.length} selected notifications`
        } will be permanently deleted.`,
        confirmLabel: 'Yes',
        cancelLabel: 'No',
        tone: 'danger',
      });
      if (!confirmed) return;

      const idSet = new Set(cleanIds);
      setDismissedNotifIds((prev) => {
        const next = new Set(prev);
        cleanIds.forEach((id) => next.add(id));
        persistDismissedNotificationIds(next);
        return next;
      });
      setUserNotificationsRaw((prev) => prev.filter((n) => !idSet.has(n.id)));

      if (currentProfile?.uid && canWriteUserCloudData(firebaseUser)) {
        const batch = writeBatch(db);
        let count = 0;
        for (const id of cleanIds) {
          const stateRef = doc(db, 'users', currentProfile.uid, 'notificationStates', id);
          batch.set(
            stateRef,
            {
              userId: currentProfile.uid,
              notifId: id,
              read: true,
              dismissed: true,
              dismissedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          count++;
          const target = userNotificationsRaw.find((n) => n.id === id);
          if (target && target.recipientUid === currentProfile.uid) {
            batch.delete(doc(db, 'userNotifications', id));
          }
        }
        if (count > 0) {
          await batch.commit().catch((err) => console.warn('Batch delete notif notice:', err));
        }
      }
      pushToast(
        `Deleted ${cleanIds.length} notification${cleanIds.length === 1 ? '' : 's'}.`,
        'info'
      );
    },
    [userNotificationsRaw, currentProfile?.uid, isAdmin, firebaseUser, requestConfirmation, pushToast]
  );

  const sendAdminBroadcastNotification = useCallback(
    async (input: {
      category: UserNotificationCategory;
      title: string;
      body: string;
      imageUrl?: string;
      deepLinkPage?: ActivePageView;
      relatedTrackId?: string;
    }): Promise<boolean> => {
      if (!isAdmin || !firebaseUser || !currentProfile) {
        pushToast('Only Kamweflex Admins can send broadcast push notifications.', 'error');
        return false;
      }
      const cleanTitle = input.title.trim().slice(0, 140);
      const cleanBody = input.body.trim().slice(0, 600);
      if (!cleanTitle || !cleanBody) {
        pushToast('Please enter both a notification title and message.', 'warning');
        return false;
      }

      const notifId = sanitizeId(`unotif_bcast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      const dedupeKey = `bcast_${cleanTitle.toLowerCase().slice(0, 32)}_${Math.floor(Date.now() / 15000)}`;
      const firestoreDoc = {
        id: notifId,
        recipientUid: 'all',
        category: input.category,
        title: cleanTitle,
        body: cleanBody,
        ...(input.imageUrl ? { imageUrl: input.imageUrl.trim().slice(0, 1500) } : {}),
        deepLinkPage: input.deepLinkPage || ActivePageView.HOME,
        ...(input.relatedTrackId ? { relatedTrackId: input.relatedTrackId } : {}),
        senderUid: currentProfile.uid,
        senderName: (currentProfile.stageName || currentProfile.displayName).slice(0, 115),
        dedupeKey,
        read: false,
      };
      const item: UserNotificationItem = {
        ...firestoreDoc,
        createdAtMs: Date.now(),
      };

      try {
        if (canWriteUserCloudData(firebaseUser)) {
          await setDoc(doc(db, 'userNotifications', notifId), {
            ...firestoreDoc,
            createdAt: serverTimestamp(),
          });
        }

        // Gather opted-in FCM tokens from device docs if Admin has access, and dispatch via backend
        const bcastHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
        await callExternalApi('/api/notifications/dispatch', {
          service: 'notifications',
          operationLabel: 'Broadcast push dispatch',
          fetchInit: {
            method: 'POST',
            headers: bcastHeaders,
            body: JSON.stringify(item),
          },
          toastTone: 'warning',
          toastCooldownMs: 45_000,
        });

        await recordAuditLog(
          'PUSH_BROADCAST_SENT',
          `Sent ${input.category} push notification: "${cleanTitle}"`
        );
        pushToast(`Broadcast push notification "${cleanTitle}" sent to Kamweflex users!`, 'success');
        return true;
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Unable to send broadcast notification.',
          'error'
        );
        return false;
      }
    },
    [isAdmin, firebaseUser, currentProfile, recordAuditLog, pushToast]
  );

  // ============================================================================
  // KAMWEFLEX SOCIAL FEED & FOLLOWER GRAPH (Managed via useFirestoreSubscriptions)
  // ============================================================================
  const followingIds = useMemo(
    () => new Set(followingRecords.map((r) => r.followingId)),
    [followingRecords]
  );
  const followerIds = useMemo(
    () => new Set(followerRecords.map((r) => r.followerId)),
    [followerRecords]
  );

  const clearPendingSpotifyTarget = useCallback(() => {
    setPendingSpotifyTarget(null);
  }, []);

  const openSpotifyPlaylistInView = useCallback((target: PendingSpotifyOpenTarget) => {
    setPendingSpotifyTarget(target);
    setActivePageState(ActivePageView.SPOTIFY);
  }, []);

  const toggleFollowUser = useCallback(
    async (target: { uid: string; displayName: string; avatarUrl?: string }): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        pushToast('Sign in to follow listeners and artists on Kamweflex.', 'info');
        return false;
      }
      if (!canWriteUserCloudData(firebaseUser)) {
        pushToast('Verify your account email to follow users.', 'warning');
        return false;
      }
      const targetUid = String(target.uid || '').trim();
      if (!targetUid || !/^[a-zA-Z0-9_-]{1,60}$/.test(targetUid)) {
        pushToast('This profile cannot be followed right now.', 'warning');
        return false;
      }
      if (targetUid === firebaseUser.uid) {
        pushToast('You cannot follow your own account.', 'info');
        return false;
      }

      const followId = `${firebaseUser.uid}_${targetUid}`;
      const followRef = doc(db, 'userFollows', followId);
      const alreadyFollowing = followingIds.has(targetUid);

      try {
        if (alreadyFollowing) {
          await deleteDoc(followRef);
          pushToast(`Unfollowed ${target.displayName}.`, 'info');
          return true;
        }

        const myName = (
          currentProfile.stageName ||
          currentProfile.displayName ||
          'Kamweflex Listener'
        )
          .trim()
          .slice(0, 118);
        const theirName = (target.displayName || 'Kamweflex Member').trim().slice(0, 118);

        await setDoc(followRef, {
          id: followId,
          followerId: firebaseUser.uid,
          followerName: myName,
          ...(currentProfile.avatarUrl
            ? { followerAvatarUrl: currentProfile.avatarUrl.slice(0, 4900) }
            : {}),
          followingId: targetUid,
          followingName: theirName,
          ...(target.avatarUrl ? { followingAvatarUrl: target.avatarUrl.slice(0, 4900) } : {}),
          status: 'active',
          createdAt: serverTimestamp(),
        });

        // Notify the followed user in-app (non-blocking)
        const notifId = sanitizeId(`unotif_fol_${firebaseUser.uid.slice(0, 12)}_${targetUid.slice(0, 12)}_${Date.now()}`);
        void setDoc(doc(db, 'userNotifications', notifId), {
          id: notifId,
          recipientUid: targetUid,
          category: 'account_update',
          title: `${myName} started following you`,
          body: `${myName} now follows your listening activity, favorite tracks, and shared playlists in the Social Feed.`,
          ...(currentProfile.avatarUrl
            ? { imageUrl: currentProfile.avatarUrl.slice(0, 4900) }
            : {}),
          deepLinkPage: ActivePageView.SOCIAL_FEED,
          dedupeKey: `follow_${firebaseUser.uid}_${targetUid}_${Math.floor(Date.now() / 60000)}`,
          senderUid: firebaseUser.uid,
          senderName: myName,
          read: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});

        pushToast(`Following ${theirName}! Their posts now appear in your Following feed.`, 'success');
        return true;
      } catch (err) {
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(
            err,
            alreadyFollowing ? OperationType.DELETE : OperationType.CREATE,
            `userFollows/${followId}`
          );
        }
        pushToast('Unable to update follow status right now.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile, followingIds, pushToast]
  );

  const createSocialPost = useCallback(
    async (input: {
      postType: SocialPostType;
      caption: string;
      track?: Track;
      listeningPositionLabel?: string;
      spotifyPlaylist?: {
        id: string;
        name: string;
        description?: string;
        imageUrl?: string;
        externalUrl: string;
        embedUrl: string;
        tracksTotal?: number;
      };
    }): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        pushToast('Sign in to share posts in the Kamweflex Social Feed.', 'info');
        return false;
      }
      if (!canWriteUserCloudData(firebaseUser)) {
        pushToast('Please verify your account email before posting.', 'warning');
        return false;
      }

      const cleanCaption = input.caption.trim().slice(0, 600);
      const postId = sanitizeId(
        `spost_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      );
      const authorName = (
        currentProfile.stageName ||
        currentProfile.displayName ||
        'Kamweflex Listener'
      )
        .trim()
        .slice(0, 118);
      const authorRole: UserRole = isAdmin
        ? 'admin'
        : currentProfile.role === 'artist'
        ? 'artist'
        : 'listener';

      const payload: Record<string, unknown> = {
        id: postId,
        authorId: firebaseUser.uid,
        authorName,
        ...(currentProfile.avatarUrl
          ? { authorAvatarUrl: currentProfile.avatarUrl.slice(0, 4900) }
          : {}),
        authorRole,
        authorVerified: Boolean(currentProfile.artistVerified || isAdmin),
        postType: input.postType,
        caption: cleanCaption,
        likesCount: 0,
        commentsCount: 0,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (input.track) {
        const safeTrackId = sanitizeId(input.track.id);
        payload.trackId = safeTrackId;
        payload.trackTitle = (input.track.title || 'Untitled Track').trim().slice(0, 178);
        payload.trackArtist = (input.track.artistName || 'Unknown Artist').trim().slice(0, 138);
        if (input.track.coverUrl) {
          payload.trackCoverUrl = input.track.coverUrl.slice(0, 4900);
        }
        if (input.track.genre) {
          payload.trackGenre = input.track.genre.slice(0, 78);
        }
        payload.trackMediaType = input.track.mediaType === 'video' ? 'video' : 'audio';
        if (input.listeningPositionLabel) {
          payload.listeningPositionLabel = input.listeningPositionLabel.trim().slice(0, 38);
        }
      }

      if (input.spotifyPlaylist) {
        const sp = input.spotifyPlaylist;
        const safeSpId = sanitizeId(sp.id || 'playlist');
        payload.spotifyPlaylistId = safeSpId;
        payload.spotifyPlaylistName = (sp.name || 'Spotify Playlist').trim().slice(0, 178);
        if (sp.description) {
          payload.spotifyPlaylistDescription = sp.description.trim().slice(0, 495);
        }
        if (sp.imageUrl) {
          payload.spotifyPlaylistImageUrl = sp.imageUrl.slice(0, 4900);
        }
        payload.spotifyExternalUrl = (
          sp.externalUrl || `https://open.spotify.com/playlist/${safeSpId}`
        )
          .trim()
          .slice(0, 495);
        payload.spotifyEmbedUrl = (
          sp.embedUrl ||
          `https://open.spotify.com/embed/playlist/${safeSpId}?utm_source=generator&theme=0`
        )
          .trim()
          .slice(0, 495);
        if (typeof sp.tracksTotal === 'number' && Number.isFinite(sp.tracksTotal)) {
          payload.spotifyTracksTotal = Math.max(0, Math.min(20000, Math.round(sp.tracksTotal)));
        }
      }

      if (
        input.postType === 'favorite_track' &&
        (!payload.trackId || !payload.trackTitle)
      ) {
        pushToast('Select a favorite track to share.', 'warning');
        return false;
      }
      if (
        input.postType === 'spotify_playlist' &&
        (!payload.spotifyPlaylistId || !payload.spotifyPlaylistName || !payload.spotifyEmbedUrl)
      ) {
        pushToast('Select or paste a valid public Spotify playlist first.', 'warning');
        return false;
      }
      if (
        input.postType === 'listening_activity' &&
        !payload.trackId &&
        !payload.spotifyPlaylistId
      ) {
        pushToast('Play or select a track or Spotify stream to share your listening activity.', 'warning');
        return false;
      }

      try {
        await setDoc(doc(db, 'socialPosts', postId), payload);
        pushToast('Shared to the Social Feed!', 'success');
        return true;
      } catch (err) {
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.CREATE, `socialPosts/${postId}`);
        }
        pushToast('Could not publish post right now. Please try again.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin, pushToast]
  );

  const updateSocialPostCaption = useCallback(
    async (postId: string, caption: string): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) return false;
      const cleanPostId = sanitizeId(postId);
      try {
        await updateDoc(doc(db, 'socialPosts', cleanPostId), {
          caption: caption.trim().slice(0, 600),
          updatedAt: serverTimestamp(),
        });
        pushToast('Post caption updated.', 'success');
        return true;
      } catch (err) {
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.UPDATE, `socialPosts/${cleanPostId}`);
        }
        pushToast('Unable to update caption.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile, pushToast]
  );

  const deleteSocialPost = useCallback(
    async (postId: string): Promise<boolean> => {
      if (!firebaseUser) return false;
      const confirmed = await requestConfirmation({
        title: 'Delete Social Feed Post?',
        message: 'This post will be permanently removed from the Social Feed.',
        confirmLabel: 'Delete Post',
        cancelLabel: 'Cancel',
        tone: 'danger',
      });
      if (!confirmed) return false;

      const cleanPostId = sanitizeId(postId);
      try {
        await deleteDoc(doc(db, 'socialPosts', cleanPostId));
        pushToast('Post deleted.', 'info');
        return true;
      } catch (err) {
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.DELETE, `socialPosts/${cleanPostId}`);
        }
        pushToast('Unable to delete post.', 'error');
        return false;
      }
    },
    [firebaseUser, requestConfirmation, pushToast]
  );

  const toggleSocialPostReaction = useCallback(
    async (postId: string, reaction: SocialReactionType): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        pushToast('Sign in to react to Social Feed posts.', 'info');
        return false;
      }
      if (!canWriteUserCloudData(firebaseUser)) {
        pushToast('Please verify your account email to react.', 'warning');
        return false;
      }

      const cleanPostId = sanitizeId(postId);
      const postRef = doc(db, 'socialPosts', cleanPostId);
      const likeRef = doc(db, 'socialPosts', cleanPostId, 'likes', firebaseUser.uid);
      const myName = (
        currentProfile.stageName ||
        currentProfile.displayName ||
        'Kamweflex Listener'
      )
        .trim()
        .slice(0, 118);

      try {
        const existingSnap = await getDoc(likeRef);
        if (existingSnap.exists()) {
          const existingReaction = existingSnap.data()?.reaction as SocialReactionType | undefined;
          if (existingReaction === reaction) {
            // Same reaction clicked -> atomic unlike (-1)
            const batch = writeBatch(db);
            batch.delete(likeRef);
            batch.update(postRef, {
              likesCount: increment(-1),
              updatedAt: serverTimestamp(),
            });
            await batch.commit();
            return true;
          }
          // Different reaction emoji -> update reaction in place without altering likesCount
          await updateDoc(likeRef, {
            reaction,
            userName: myName,
          });
          return true;
        }

        // New reaction -> atomic like (+1)
        const batch = writeBatch(db);
        batch.set(likeRef, {
          postId: cleanPostId,
          userId: firebaseUser.uid,
          userName: myName,
          reaction,
          status: 'active',
          createdAt: serverTimestamp(),
        });
        batch.update(postRef, {
          likesCount: increment(1),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return true;
      } catch (err) {
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(
            err,
            OperationType.WRITE,
            `socialPosts/${cleanPostId}/likes/${firebaseUser.uid}`
          );
        }
        pushToast('Unable to update reaction right now.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile, pushToast]
  );

  const addSocialPostComment = useCallback(
    async (postId: string, body: string): Promise<boolean> => {
      if (!firebaseUser || !currentProfile) {
        setShowAuthModal(true);
        pushToast('Sign in to comment on Social Feed posts.', 'info');
        return false;
      }
      if (!canWriteUserCloudData(firebaseUser)) {
        pushToast('Please verify your account email to comment.', 'warning');
        return false;
      }
      const cleanBody = body.trim().slice(0, 500);
      if (!cleanBody) {
        pushToast('Write a comment before sending.', 'warning');
        return false;
      }

      const cleanPostId = sanitizeId(postId);
      const commentId = sanitizeId(
        `scmt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      );
      const myName = (
        currentProfile.stageName ||
        currentProfile.displayName ||
        'Kamweflex Listener'
      )
        .trim()
        .slice(0, 118);
      const authorRole: UserRole = isAdmin
        ? 'admin'
        : currentProfile.role === 'artist'
        ? 'artist'
        : 'listener';

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'socialPosts', cleanPostId, 'comments', commentId), {
          id: commentId,
          postId: cleanPostId,
          authorId: firebaseUser.uid,
          authorName: myName,
          ...(currentProfile.avatarUrl
            ? { authorAvatarUrl: currentProfile.avatarUrl.slice(0, 4900) }
            : {}),
          authorRole,
          body: cleanBody,
          status: 'active',
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'socialPosts', cleanPostId), {
          commentsCount: increment(1),
          lastCommentId: commentId,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        // Notify post author if commenting on someone else's post
        const targetPost = socialPosts.find((p) => p.id === cleanPostId);
        if (targetPost && targetPost.authorId && targetPost.authorId !== firebaseUser.uid) {
          const notifId = sanitizeId(`unotif_scmt_${commentId}`);
          void setDoc(doc(db, 'userNotifications', notifId), {
            id: notifId,
            recipientUid: targetPost.authorId,
            category: 'message',
            title: `${myName} commented on your Social Feed post`,
            body: cleanBody.slice(0, 240),
            ...(currentProfile.avatarUrl
              ? { imageUrl: currentProfile.avatarUrl.slice(0, 4900) }
              : {}),
            deepLinkPage: ActivePageView.SOCIAL_FEED,
            dedupeKey: `scmt_${commentId}`,
            senderUid: firebaseUser.uid,
            senderName: myName,
            read: false,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }

        return true;
      } catch (err) {
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(
            err,
            OperationType.CREATE,
            `socialPosts/${cleanPostId}/comments/${commentId}`
          );
        }
        pushToast('Unable to post comment right now.', 'error');
        return false;
      }
    },
    [firebaseUser, currentProfile, isAdmin, socialPosts, pushToast]
  );

  const deleteSocialPostComment = useCallback(
    async (postId: string, commentId: string): Promise<boolean> => {
      if (!firebaseUser) return false;
      const cleanPostId = sanitizeId(postId);
      const cleanCommentId = sanitizeId(commentId);
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'socialPosts', cleanPostId, 'comments', cleanCommentId));
        batch.update(doc(db, 'socialPosts', cleanPostId), {
          commentsCount: increment(-1),
          lastCommentId: cleanCommentId,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        return true;
      } catch (err) {
        if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
          handleFirestoreError(
            err,
            OperationType.DELETE,
            `socialPosts/${cleanPostId}/comments/${cleanCommentId}`
          );
        }
        pushToast('Unable to delete comment.', 'error');
        return false;
      }
    },
    [firebaseUser, pushToast]
  );

  // Chronological browser history stack & route persistence (keeps Android/Desktop hardware Back true-to-history)
  const historyInitializedRef = useRef<boolean>(false);
  const lastPushedRouteKeyRef = useRef<string>('');
  const isApplyingRoutePopRef = useRef<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const snapshot: PersistedNavigationState = {
      activePage,
      selectedStyle,
      adminTab,
      artistTab,
      inspectedArtistId,
      docSlug,
      selectedArtistName,
      activeAlbumKey,
      karaokeStudioSongId,
      karaokeStudioMinimized,
      karaokeStudioArtistUid,
      privateChatPeer,
    };
    try {
      const serialized = JSON.stringify(snapshot);
      window.sessionStorage.setItem(NAV_STORAGE_KEY, serialized);
      window.localStorage.setItem(NAV_STORAGE_KEY, serialized);
    } catch {
      // ignore storage quota issues
    }

    try {
      const params = new URLSearchParams(window.location.search);
      params.delete('page');
      params.delete('style');
      params.delete('adminTab');
      params.delete('artistTab');
      params.delete('studioSong');
      params.delete('doc');
      params.delete('artist');
      params.delete('album');

      if (activePage !== ActivePageView.HOME) {
        params.set('page', activePage);
      }
      if (
        selectedStyle &&
        selectedStyle !== 'All' &&
        (activePage === ActivePageView.STYLE_PAGE || activePage === ActivePageView.VIDEOS)
      ) {
        params.set('style', selectedStyle);
      }
      if (activePage === ActivePageView.ADMIN_DASHBOARD) {
        params.set('adminTab', adminTab);
      }
      if (activePage === ActivePageView.ARTIST_DASHBOARD) {
        params.set('artistTab', artistTab);
      }
      if (activePage === ActivePageView.HELP_DOCS && docSlug) {
        params.set('doc', docSlug);
      }
      if (activePage === ActivePageView.ARTIST_PROFILE && selectedArtistName) {
        params.set('artist', selectedArtistName);
      }
      if (activePage === ActivePageView.ALBUMS && activeAlbumKey) {
        params.set('album', activeAlbumKey);
      }
      if (karaokeStudioSongId) {
        params.set('studioSong', karaokeStudioSongId);
      }

      const qs = params.toString();
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash || ''}`;
      const routeKey = JSON.stringify({
        activePage,
        selectedStyle,
        adminTab: activePage === ActivePageView.ADMIN_DASHBOARD ? adminTab : '',
        artistTab: activePage === ActivePageView.ARTIST_DASHBOARD ? artistTab : '',
        inspectedArtistId: inspectedArtistId || '',
        docSlug: activePage === ActivePageView.HELP_DOCS ? docSlug : '',
        selectedArtistName: activePage === ActivePageView.ARTIST_PROFILE ? selectedArtistName : '',
        activeAlbumKey: activePage === ActivePageView.ALBUMS ? (activeAlbumKey || '') : '',
        privateChatUserId: privateChatPeer?.userId || '',
      });

      if (!historyInitializedRef.current) {
        historyInitializedRef.current = true;
        lastPushedRouteKeyRef.current = routeKey;
        window.history.replaceState(
          { kfxHistory: 'route', kfxRoute: snapshot },
          '',
          nextUrl
        );
      } else if (isApplyingRoutePopRef.current) {
        isApplyingRoutePopRef.current = false;
        lastPushedRouteKeyRef.current = routeKey;
      } else if (routeKey !== lastPushedRouteKeyRef.current) {
        lastPushedRouteKeyRef.current = routeKey;
        window.history.pushState(
          { kfxHistory: 'route', kfxRoute: snapshot },
          '',
          nextUrl
        );
      } else {
        window.history.replaceState(
          { ...(window.history.state || {}), kfxHistory: 'route', kfxRoute: snapshot },
          '',
          nextUrl
        );
      }
    } catch {
      isApplyingRoutePopRef.current = false;
    }
  }, [
    activePage,
    selectedStyle,
    adminTab,
    artistTab,
    inspectedArtistId,
    docSlug,
    selectedArtistName,
    activeAlbumKey,
    karaokeStudioSongId,
    karaokeStudioMinimized,
    karaokeStudioArtistUid,
    privateChatPeer,
  ]);

  // Support chronological browser & Android hardware Back/Forward navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = (ev: PopStateEvent) => {
      if (hasActiveBackOverlays() || consumeExpectedUiBackToken(ev.state)) {
        return;
      }
      try {
        isApplyingRoutePopRef.current = true;
        const routeState = (ev.state as { kfxRoute?: Partial<PersistedNavigationState> } | null)
          ?.kfxRoute;
        if (routeState && typeof routeState === 'object') {
          if (isValidEnumValue(routeState.activePage, ActivePageView)) {
            setActivePageState(routeState.activePage);
          } else {
            setActivePageState(ActivePageView.HOME);
          }
          if (typeof routeState.selectedStyle === 'string' && routeState.selectedStyle.trim()) {
            setSelectedStyle(routeState.selectedStyle.trim());
          }
          if (isValidEnumValue(routeState.adminTab, AdminSectionTab)) {
            setAdminTab(routeState.adminTab);
          }
          if (isValidEnumValue(routeState.artistTab, ArtistSectionTab)) {
            setArtistTab(routeState.artistTab);
          }
          if (routeState.inspectedArtistId !== undefined) {
            setInspectedArtistId(routeState.inspectedArtistId || null);
          }
          if (typeof routeState.docSlug === 'string' && routeState.docSlug.trim()) {
            setDocSlug(routeState.docSlug.trim());
          }
          if (routeState.selectedArtistName !== undefined) {
            setSelectedArtistName(routeState.selectedArtistName || '');
          }
          if (routeState.activeAlbumKey !== undefined) {
            setActiveAlbumKey(routeState.activeAlbumKey || null);
          }
          if (routeState.privateChatPeer !== undefined) {
            setPrivateChatPeer(routeState.privateChatPeer || null);
          }
          return;
        }

        const params = new URLSearchParams(window.location.search);
        const qPage = params.get('page');
        const qStyle = params.get('style');
        const qAdminTab = params.get('adminTab');
        const qArtistTab = params.get('artistTab');
        const qDoc = params.get('doc');
        const qArtist = params.get('artist');
        const qAlbum = params.get('album');
        if (isValidEnumValue(qPage, ActivePageView)) {
          setActivePageState(qPage);
        } else if (!qPage) {
          setActivePageState(ActivePageView.HOME);
        }
        if (qStyle && qStyle.trim()) {
          setSelectedStyle(qStyle.trim());
        } else if (!qPage) {
          setSelectedStyle('All');
        }
        if (isValidEnumValue(qAdminTab, AdminSectionTab)) {
          setAdminTab(qAdminTab);
        }
        if (isValidEnumValue(qArtistTab, ArtistSectionTab)) {
          setArtistTab(qArtistTab);
        }
        if (qDoc && qDoc.trim()) {
          setDocSlug(qDoc.trim());
        }
        if (qArtist !== null) {
          setSelectedArtistName(qArtist.trim());
        }
        if (qAlbum !== null) {
          setActiveAlbumKey(qAlbum.trim() || null);
        }
      } catch {
        isApplyingRoutePopRef.current = false;
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Handle Deep-Link Query Parameters (?page=...&trackId=... / ?track=... / ?broadcast=...), SW taps & Native Android Deep Links
  const handledInitialDeepLinkRef = useRef<boolean>(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const applyDeepLink = async (
      pageRaw?: string | null,
      trackIdRaw?: string | null,
      broadcastIdRaw?: string | null
    ) => {
      if (broadcastIdRaw) {
        setPendingBroadcastId(broadcastIdRaw);
        setActivePageState(ActivePageView.LIVE_BROADCAST);
      }
      if (trackIdRaw) {
        let found = tracks.find((t) => t.id === trackIdRaw);
        // The public catalog is paginated. Resolve a shared item by its exact
        // Firestore document ID when it is not in the first loaded page.
        if (!found) {
          try {
            const sharedTrackSnap = await getDoc(doc(db, 'tracks', trackIdRaw));
            if (sharedTrackSnap.exists()) {
              const sharedTrackData = sharedTrackSnap.data() as Track;
              found = { ...sharedTrackData, id: sharedTrackData.id || sharedTrackSnap.id };
            }
          } catch (error) {
            console.warn('[KamweFlex share link] Could not resolve shared media:', error);
          }
        }
        if (found && found.status === 'approved') {
          if (found.mediaType === 'video' || Boolean(found.videoUrl && !found.audioUrl)) {
            playVideo(found);
          } else {
            playTrack(found);
            if (!pageRaw || pageRaw === ActivePageView.HOME) {
              setPlayerExpanded(true);
            }
          }
        }
      }
      if (pageRaw && !broadcastIdRaw) {
        const validPages = Object.values(ActivePageView) as string[];
        if (validPages.includes(pageRaw)) {
          setActivePageState(pageRaw as ActivePageView);
        }
      }
    };

    if (!handledInitialDeepLinkRef.current && (tracks.length > 0 || !catalogLoading)) {
      const params = new URLSearchParams(window.location.search);
      const qPage = params.get('page');
      const qTrack = params.get('trackId') || params.get('track') || params.get('video');
      const qBroadcast = params.get('broadcast');
      if (qTrack || qBroadcast || qPage) {
        handledInitialDeepLinkRef.current = true;
        void applyDeepLink(qPage, qTrack, qBroadcast).finally(() => {
          try {
            params.delete('trackId');
            params.delete('track');
            params.delete('video');
            params.delete('broadcast');
            const qs = params.toString();
            window.history.replaceState(
              window.history.state,
              '',
              `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash || ''}`
            );
          } catch {
            // ignore
          }
        });
      } else {
        handledInitialDeepLinkRef.current = true;
      }
    }

    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'KAMWEFLEX_NOTIFICATION_CLICK') {
        applyDeepLink(ev.data.page, ev.data.trackId, ev.data.broadcastId);
      }
    };
    const onNativeDeepLink = (ev: Event) => {
      const detail = (ev as CustomEvent<{ page?: string; trackId?: string; broadcastId?: string }>).detail;
      if (detail) {
        applyDeepLink(detail.page, detail.trackId, detail.broadcastId);
      }
    };
    navigator.serviceWorker?.addEventListener?.('message', onSwMessage);
    window.addEventListener('kfx:native-deep-link', onNativeDeepLink as EventListener);
    return () => {
      navigator.serviceWorker?.removeEventListener?.('message', onSwMessage);
      window.removeEventListener('kfx:native-deep-link', onNativeDeepLink as EventListener);
    };
  }, [tracks, playTrack, playVideo, catalogLoading]);

  const refreshPublicDocsFromServer = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (firebaseUser) {
        try {
          const tok = await firebaseUser.getIdToken();
          if (tok) headers.Authorization = `Bearer ${tok}`;
        } catch {
          // ignore
        }
      }
      const res = await fetch(resolveApiUrl('/api/docs'), { headers });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.articles)) {
        setDocCloudOverrides(data.articles as DocArticleRecord[]);
      }
    } catch {
      // Fall back silently to static baseline docs
    }
  }, [firebaseUser]);

  useEffect(() => {
    void refreshPublicDocsFromServer();
  }, [refreshPublicDocsFromServer]);

  const loadAdminDocsData = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const token = firebaseUser ? await firebaseUser.getIdToken() : '';
      try {
        const res = await fetch(resolveApiUrl('/api/admin/docs/index-status'), {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const payload = await res.json();
          if (payload?.status) {
            setDocIndexStatus(payload.status as DocIndexStatusRecord);
          }
        }
      } catch {
        // non-blocking
      }

      if (canWriteUserCloudData(firebaseUser)) {
        try {
          const artSnap = await getDocs(collection(db, 'docArticles'));
          if (!artSnap.empty) {
            const loaded = artSnap.docs.map((d) => ({
              ...(d.data() as DocArticleRecord),
              id: d.id,
            }));
            setDocCloudOverrides(loaded);
          }
        } catch {
          // Scoped admins fallback gracefully to server /api/docs
        }

        try {
          const verSnap = await getDocs(
            query(collection(db, 'docVersions'), orderBy('createdAtIso', 'desc'), limit(60))
          );
          setDocVersions(
            verSnap.docs.map((d) => ({
              ...(d.data() as DocVersionRecord),
              id: d.id,
            }))
          );
        } catch {
          // Optional permissions
        }
      }
    } catch {
      // Non-blocking
    }
  }, [isAdmin, firebaseUser]);

  useEffect(() => {
    if (isAdmin && activePage === ActivePageView.ADMIN_DASHBOARD) {
      void loadAdminDocsData();
    }
  }, [isAdmin, activePage, loadAdminDocsData]);

  const allDocArticlesRaw = useMemo<DocArticleRecord[]>(() => {
    return mergeDocArticlesWithOverrides(KAMWEFLEX_DOCS, docCloudOverrides);
  }, [docCloudOverrides]);

  const docArticles = useMemo<DocArticleRecord[]>(() => {
    const role: 'visitor' | UserRole = !firebaseUser
      ? 'visitor'
      : isAdmin
      ? 'admin'
      : currentProfile?.role || 'listener';
    return filterDocsForRole(allDocArticlesRaw, role, {
      includeUnpublishedForAdmin: Boolean(isAdmin),
    });
  }, [allDocArticlesRaw, firebaseUser, isAdmin, currentProfile?.role]);

  const openHelpDoc = useCallback(
    (slug?: string, searchQ?: string) => {
      if (slug) setDocSlug(slug);
      if (typeof searchQ === 'string') setDocSearchQuery(searchQ);
      else if (slug) setDocSearchQuery('');
      setActivePageState(ActivePageView.HELP_DOCS);
      setShowAuthModal(false);
      setShowProfileModal(false);
      setShowUploadModal(false);
      setShowWalletModal(false);
      setShowAiAgentModal(false);
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    },
    []
  );

  const askAiWithPrompt = useCallback((prompt: string) => {
    setAiInitialPrompt(prompt);
    setShowAiAgentModal(true);
  }, []);

  const rebuildAiKnowledgeIndex = useCallback(async (): Promise<boolean> => {
    if (!isAdmin || !firebaseUser) {
      pushToast('Only authorized Administrators can rebuild the AI Knowledge Index.', 'error');
      return false;
    }
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch(resolveApiUrl('/api/admin/docs/rebuild-index'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          articles: allDocArticlesRaw,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(payload?.error || 'Failed to rebuild AI Knowledge Index.', 'error');
        return false;
      }
      if (payload?.status) {
        const nextStatus = payload.status as DocIndexStatusRecord;
        setDocIndexStatus(nextStatus);
        if (canWriteUserCloudData(firebaseUser)) {
          try {
            await setDoc(doc(db, 'docIndexStatus', 'global'), {
              id: 'global',
              totalArticles: nextStatus.totalArticles,
              totalChunks: nextStatus.totalChunks,
              embeddingsReadyCount: nextStatus.embeddingsReadyCount,
              embeddingModel: nextStatus.embeddingModel,
              cachedQueriesCount: nextStatus.cachedQueriesCount,
              lastRebuiltIso: nextStatus.lastRebuiltIso,
              rebuiltByUid: firebaseUser.uid,
              rebuiltByName: currentProfile?.displayName || firebaseUser.email || 'Admin',
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Non-blocking telemetry mirror
          }
        }
      }
      pushToast('AI Knowledge Index rebuilt and synchronized with Documentation.', 'success');
      return true;
    } catch {
      pushToast('Network error while rebuilding AI Knowledge Index.', 'error');
      return false;
    }
  }, [isAdmin, firebaseUser, allDocArticlesRaw, currentProfile?.displayName, pushToast]);

  const saveDocArticle = useCallback(
    async (article: DocArticleRecord, changeSummary = 'Updated documentation guide'): Promise<boolean> => {
      if (!isAdmin || !firebaseUser || !canWriteUserCloudData(firebaseUser)) {
        pushToast('Only authorized Administrators may edit documentation.', 'error');
        return false;
      }
      const nextVersion = Math.max(1, Number(article.version || 1) + 1);
      const nowIso = new Date().toISOString();
      const editorName = currentProfile?.displayName || firebaseUser.email || 'Admin';
      const { createdAt: existingCreatedAt, updatedAt: _dropUpdated, ...articleRest } = article;
      const plainUpdatedSnapshot: DocArticleRecord = {
        ...articleRest,
        version: nextVersion,
        lastUpdatedIso: nowIso,
        updatedByUid: firebaseUser.uid,
        updatedByName: editorName,
        adminAclUids: activeAdminAclUids,
      };
      const firestoreArticleDoc = {
        ...plainUpdatedSnapshot,
        createdAt: existingCreatedAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const verId = `docv_${sanitizeId(article.id)}_v${nextVersion}_${Date.now()}`;
      const verSnap: DocVersionRecord = {
        id: verId,
        articleId: article.id,
        slug: article.slug,
        versionNumber: nextVersion,
        title: article.title,
        status: article.status,
        audience: article.audience,
        changeSummary: changeSummary.slice(0, 240) || 'Updated documentation guide',
        actorUid: firebaseUser.uid,
        actorName: editorName,
        createdAtIso: nowIso,
        snapshot: plainUpdatedSnapshot,
        adminAclUids: activeAdminAclUids,
      };
      try {
        await setDoc(doc(db, 'docArticles', article.id), firestoreArticleDoc);
        await setDoc(doc(db, 'docVersions', verId), {
          ...verSnap,
          createdAt: serverTimestamp(),
        });
        setDocCloudOverrides((prev) => {
          const others = prev.filter((item) => item.id !== article.id);
          return [...others, plainUpdatedSnapshot];
        });
        setDocVersions((prev) => [verSnap, ...prev]);
        void recordAuditLog('doc_article_saved', `${article.title} (v${nextVersion}): ${changeSummary}`);
        try {
          const token = await firebaseUser.getIdToken();
          const mergedForRebuild = mergeDocArticlesWithOverrides(KAMWEFLEX_DOCS, [
            ...docCloudOverrides.filter((d) => d.id !== article.id),
            plainUpdatedSnapshot,
          ]);
          const res = await fetch(resolveApiUrl('/api/admin/docs/rebuild-index'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ articles: mergedForRebuild }),
          });
          const payload = await res.json().catch(() => ({}));
          if (res.ok && payload?.status) {
            setDocIndexStatus(payload.status as DocIndexStatusRecord);
          }
        } catch {
          // Non-blocking index sync
        }
        pushToast(`Saved "${article.title}" (v${nextVersion}) & synced AI Index.`, 'success');
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `docArticles/${article.id}`);
        return false;
      }
    },
    [
      isAdmin,
      firebaseUser,
      currentProfile?.displayName,
      activeAdminAclUids,
      docCloudOverrides,
      recordAuditLog,
      pushToast,
    ]
  );

  const publishDocArticle = useCallback(
    async (articleId: string, status: DocPublishStatus): Promise<boolean> => {
      const target = allDocArticlesRaw.find((d) => d.id === articleId);
      if (!target) return false;
      return saveDocArticle(
        { ...target, status },
        status === 'published' ? 'Published documentation article' : 'Moved article to draft'
      );
    },
    [allDocArticlesRaw, saveDocArticle]
  );

  const toggleDocReviewFlag = useCallback(
    async (articleId: string, flagged: boolean, note?: string): Promise<boolean> => {
      const target = allDocArticlesRaw.find((d) => d.id === articleId);
      if (!target) return false;
      return saveDocArticle(
        {
          ...target,
          reviewFlagged: flagged,
          reviewNote: note ?? target.reviewNote ?? '',
        },
        flagged ? `Flagged for review${note ? `: ${note}` : ''}` : 'Cleared review flag'
      );
    },
    [allDocArticlesRaw, saveDocArticle]
  );

  const restoreDocVersion = useCallback(
    async (ver: DocVersionRecord): Promise<boolean> => {
      if (!ver?.snapshot) return false;
      return saveDocArticle(
        { ...ver.snapshot, id: ver.articleId },
        `Restored snapshot from v${ver.versionNumber}`
      );
    },
    [saveDocArticle]
  );

  const value: PlatformContextValue = {
    firebaseUser,
    authReady,
    currentProfile,
    privateInfo,
    isAdmin,
    isSuperAdmin,
    adminScopes,
    activePage,
    setActivePage,
    openLiveBroadcastPage,
    pendingBroadcastId,
    clearPendingBroadcastId,
    adminTab,
    setAdminTab,
    artistTab,
    setArtistTab,
    inspectedArtistId,
    openArtistDashboard,
    openAdminDashboard,
    docSlug,
    setDocSlug,
    docSearchQuery,
    setDocSearchQuery,
    aiInitialPrompt,
    setAiInitialPrompt,
    openHelpDoc,
    askAiWithPrompt,
    docArticles,
    allDocArticlesRaw,
    docVersions,
    docIndexStatus,
    loadAdminDocsData,
    saveDocArticle,
    publishDocArticle,
    toggleDocReviewFlag,
    restoreDocVersion,
    rebuildAiKnowledgeIndex,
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
    openWalletToDeposit,
    showAdminAlertsModal,
    setShowAdminAlertsModal,
    showAiAgentModal,
    setShowAiAgentModal,
    selectedLyricsTrack,
    setSelectedLyricsTrack,
    publicArtistModalProfile,
    setPublicArtistModalProfile,
    selectedArtistProfileTarget,
    selectedArtistName,
    openArtistProfilePage,
    karaokeStudioSongId,
    karaokeStudioMinimized,
    karaokeStudioArtistUid,
    openKaraokeStudio,
    minimizeKaraokeStudio,
    restoreKaraokeStudio,
    closeKaraokeStudio,
    pauseMainPlayersForStudio,
    selectedStyle,
    setSelectedStyle,
    searchQuery,
    setSearchQuery,
    tracks,
    distributionReleases: cloudDistributionReleases,
    users,
    transactions,
    verificationRequests,
    mediaRepairRequests,
    focusedRepairRequestId,
    setFocusedRepairRequestId,
    focusedLyricsReviewSongId,
    setFocusedLyricsReviewSongId,
    messages,
    alerts,
    auditLogs,
    teamAdmins,
    favoriteIds,
    playlists,
    activePlaylistId,
    streamCharges,
    masterControls,
    coinEconomy,
    themeSettings,
    toastPopupSettings,
    songLyricsMap,
    settingsLoaded,
    catalogLoading,
    catalogError,
    dataSyncError,
    dismissSyncNotice,
    retryFirestoreSync,
    refreshCurrentPage,
    hasMoreTracks,
    loadingMoreTracks,
    loadMoreTracks,
    hasMoreSocialPosts,
    loadingMoreSocialPosts,
    loadMoreSocialPosts,
    hasMoreUserNotifications,
    loadingMoreUserNotifications,
    loadMoreUserNotifications,
    effectiveColorMode,
    presence,
    onlineUsers,
    wsConnected,
    signInWithGoogle,
    signInWithEmail,
    registerAccount,
    requestPasswordReset,
    changeAccountPassword,
    requestEmailVerification,
    logoutAccount,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    playbackRate,
    playerExpanded,
    setPlayerExpanded,
    offlineTracks,
    downloadedTrackIds,
    downloadingTrackIds,
    coinStatusBanner,
    playQueue,
    shuffleEnabled,
    toggleShuffle,
    repeatMode,
    cycleRepeatMode,
    addToQueue,
    playQueueNext,
    removeFromQueue,
    clearQueue,
    recentlyPlayedIds,
    activeAlbumKey,
    setActiveAlbumKey,
    openAlbum,
    updateAlbumMetadata,
    currentVideo,
    isVideoPlaying,
    videoCurrentTime,
    videoDuration,
    videoExpanded,
    setVideoExpanded,
    audioElementRef: audioRef,
    videoElementRef,
    playVideo,
    toggleVideoPlayPause,
    seekVideoTo,
    playNextVideo,
    playPrevVideo,
    exitVideoPlayer,
    onVideoTimeUpdate,
    onVideoEnded,
    onVideoPlayStateChange,
    giftSyncRoomCoins,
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
    broadcastReports,
    giftCatalog,
    activeGiftCelebration,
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
    updateBroadcastReportStatus,
    refreshLiveSessions,
    adminSaveGiftCatalogItem,
    adminDeleteGiftCatalogItem,
    adminEndLiveBroadcast,
    myWsClientId,
    privateSyncChats,
    privateChatPeer,
    setPrivateChatPeer,
    openPrivateChatPage,
    sendPrivateSyncChat,
    sendPrivateSyncVoiceNote,
    privateCallSession,
    localPrivateStream,
    remotePrivateStream,
    privateMicMuted,
    privateCameraOff,
    startPrivateSyncCall,
    acceptPrivateSyncCall,
    declinePrivateSyncCall,
    endPrivateSyncCall,
    togglePrivateCallMic,
    togglePrivateCallCamera,
    playTrack,
    togglePlayPause,
    seekTo,
    getPreciseAudioTimeSec,
    setVolume,
    setPlaybackRate,
    playNextTrack,
    playPrevTrack,
    exitPlayer,
    createPlaylist,
    updatePlaylist,
    reorderPlaylistTracks,
    toggleTrackInPlaylist,
    deletePlaylist,
    playPlaylist,
    clearActivePlaylist,
    downloadTrack,
    getPremiumDownloadUnlockStatus,
    toggleFavorite,
    flagTrack,
    uploadNewTrack,
    distributeTrackGlobally,
    syncDistributionLinks,
    updateManualDistributionLink,
    fetchDistributionAgreement,
    acceptDistributionAgreement,
    requestDistributionTakedown,
    getAuthHeadersForApi,
    repairTrackMedia,
    repairTrackStyle,
    submitMediaRepairRequest,
    reviewMediaRepairRequest,
    updateMyProfile,
    submitArtistActivationRequest,
    createPaystackDeposit,
    verifyAndRecordPaystackDeposit,
    requestBankWithdrawal,
    sendDirectMessage,
    markMessageRead,
    markAllMyMessagesRead,
    moderateTrack,
    deleteTrackPermanently,
    toggleMasterControl,
    saveAndroidApkSettings,
    saveCoinEconomySettings,
    saveThemeSettings,
    toggleQuickColorMode,
    reviewVerificationRequest,
    reviewTransaction,
    revokeArtistAccess,
    adminManageUser,
    adminSetUserUploadPrivileges,
    adminAdjustOrGiftUserCoins,
    adminDeleteUser,
    adminExecuteOnlineUsersAction,
    adminDeleteVerificationRequest,
    adminDeleteMediaRepairRequest,
    addTeamAdmin,
    revokeTeamAdmin,
    syncTeamAdminPermissionsNow,
    markAlertRead,
    markSelectedAlertsRead,
    deleteAdminAlerts,
    markAllAlertsRead,
    userNotifications,
    unreadUserNotificationsCount,
    notificationPrefs,
    pushPermissionState,
    enablePushNotifications,
    updateNotificationPreferences,
    markUserNotificationRead,
    respondToPrivateLiveInvitation,
    markAllUserNotificationsRead,
    deleteUserNotifications,
    sendAdminBroadcastNotification,
    saveToastPopupSettings,
    karaokeAiConfig,
    saveKaraokeAiConfig,
    chargeCoinsForAiSync,
    refundCoinsForFailedAiSync,
    fetchSongLyricsVersions,
    restoreSongLyricsVersion,
    adminBulkUpdateSongLyrics,
    adminSaveAiSyncedSongLyrics,
    saveSongLyricsDraft,
    submitSongLyricsForReview,
    reviewSongLyrics,
    socialPosts,
    socialFeedLoading,
    followingIds,
    followerIds,
    followingRecords,
    followerRecords,
    pendingSpotifyTarget,
    clearPendingSpotifyTarget,
    openSpotifyPlaylistInView,
    toggleFollowUser,
    createSocialPost,
    updateSocialPostCaption,
    deleteSocialPost,
    toggleSocialPostReaction,
    addSocialPostComment,
    deleteSocialPostComment,
    confirmDialog,
    requestConfirmation,
    resolveConfirmation,
    toasts,
    pushToast,
    dismissToast,
    callExternalApi,
    runApiDiagnostics: runPlatformApiDiagnostics,
    apiDiagnosticsReport,
    recentApiErrors,
  };

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
};

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}

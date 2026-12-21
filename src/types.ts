export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export enum ActivePageView {
  HOME = 'home',
  SEARCH = 'search',
  LIBRARY = 'library',
  ARTIST_PROFILE = 'artist_profile',
  USER_PROFILE = 'user_profile',
  STYLE_PAGE = 'style_page',
  VIDEOS = 'videos',
  ALBUMS = 'albums',
  PLAYLISTS = 'playlists',
  SOCIAL_FEED = 'social_feed',
  SPOTIFY = 'spotify',
  ARTIST_DASHBOARD = 'artist_dashboard',
  ADMIN_DASHBOARD = 'admin_dashboard',
  PRIVATE_CHAT = 'private_chat',
  LIVE_BROADCAST = 'live_broadcast',
  HELP_DOCS = 'help_docs',
  ABOUT = 'about',
}

export enum AdminSectionTab {
  ANALYTICS = 'analytics',
  APPROVAL_MODERATION = 'approval_moderation',
  LYRICS_REVIEW = 'lyrics_review',
  REPAIR_MEDIA = 'repair_media',
  MUSIC_MODERATION_SUSPENSION = 'music_moderation_suspension',
  SEARCH_DELETE_FILE = 'search_delete_file',
  MASTER_CONTROLS = 'master_controls',
  TOAST_POPUP_CONTROL = 'toast_popup_control',
  COIN_ECONOMY = 'coin_economy',
  THEME_BRANDING = 'theme_branding',
  TOP_ANNOUNCEMENT_BANNER = 'top_announcement_banner',
  COVER_ART_STUDIO = 'cover_art_studio',
  ARTISTS_VERIFICATIONS = 'artists_verifications',
  APPROVED_ARTISTS = 'approved_artists',
  ALL_USERS = 'all_users',
  ONLINE_USERS = 'online_users',
  TEAM_ADMINS = 'team_admins',
  AUDIT_LOGS = 'audit_logs',
  DOCUMENTATION_MANAGER = 'documentation_manager',
  PERFORMANCE_OPTIMIZATION = 'performance_optimization',
  DISTRIBUTION_ROYALTIES = 'distribution_royalties',
}

export enum ArtistSectionTab {
  ANALYTICS = 'analytics',
  MY_SONGS = 'my_songs',
  KARAOKE_LYRICS_STUDIO = 'karaoke_lyrics_studio',
  UPLOAD_TRACK = 'upload_track',
  WALLET_PAYSTACK = 'wallet_paystack',
  DISTRIBUTION = 'distribution',
  ROYALTIES_EARNINGS = 'royalties_earnings',
  MESSAGES_NOTICES = 'messages_notices',
  EDIT_PROFILE = 'edit_profile',
}

export type UserRole = 'listener' | 'artist' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'banned';
export type TrackStatus = 'approved' | 'pending' | 'suspended' | 'rejected';
export type TrackMediaType = 'audio' | 'video';
export type RepeatMode = 'off' | 'all' | 'one';
export type FreeUploadPolicyMode = 'free' | 'paid' | 'disabled';

export interface UserPublicProfile {
  uid: string;
  displayName: string;
  stageName?: string;
  avatarUrl?: string;
  bio?: string;
  country?: string;
  genre?: string;
  role: UserRole;
  status: AccountStatus;
  artistVerified: boolean;
  artistActivationStatus?: 'none' | 'pending' | 'approved' | 'rejected' | 'revoked';
  freeUploadAllowed?: boolean;
  freePremiumUpload?: boolean;
  freePremiumUploadSlots?: number;
  assignedAdminScopes?: AdminSectionTab[];
  kmCoins: number;
  nonWithdrawableCoins?: number;
  creatorGiftEarningsCoins?: number;
  totalGiftCoinsReceived?: number;
  totalGiftsReceivedCount?: number;
  lastDepositTxId?: string;
  lastWalletTxId?: string;
  lastRefundTxId?: string;
  favoritesCount?: number;
  tracksCount?: number;
  rank?: number;
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone?: string;
  legalName?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  updatedAt?: unknown;
}

export interface AdminRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'moderator' | 'auditor';
  scopes: AdminSectionTab[];
  createdAt?: unknown;
}

export interface Track {
  id: string;
  title: string;
  artistName: string;
  featuring?: string;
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
  description?: string;
  lyrics?: string;
  mediaType?: TrackMediaType;
  audioUrl: string;
  originalAudioUrl?: string;
  processedAudioUrl?: string;
  videoUrl?: string;
  canvasVideoUrl?: string;
  coverUrl?: string;
  originalCoverUrl?: string;
  processedCoverUrl?: string;
  coverArtProcessed?: boolean;
  watermarkEnabled?: boolean;
  watermarkPosition?: WatermarkPosition;
  watermarkSize?: number;
  watermarkOpacity?: number;
  processingStatus?:
    | 'pending_review'
    | 'queued'
    | 'processing'
    | 'verifying'
    | 'ready_to_publish'
    | 'published'
    | 'rejected'
    | 'failed';
  processingError?: string;
  embeddedMetadataVerified?: boolean;
  embeddedVerificationDetails?: {
    hasFrontCover: boolean;
    embeddedImageBytes: number;
    title: string;
    artist: string;
    album?: string;
    verifiedAt: string;
  };
  storagePath?: string;
  coverStoragePath?: string;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
  coverFileName?: string;
  coverContentType?: string;
  coverSizeBytes?: number;
  mediaSha256?: string;
  coverSha256?: string;
  migratedAt?: string;
  uploaderId: string;
  uploaderName: string;
  status: TrackStatus;
  isPremium?: boolean;
  permanentRetention?: boolean;
  rejectionReason?: string;
  featured?: boolean;
  flagged?: boolean;
  rank?: number;
  rating?: number;
  averageRating?: number;
  ratingCount?: number;
  streams: number;
  downloads: number;
  kmCoinsEarned: number;
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WatermarkPosition =
  | 'top_left'
  | 'top_right'
  | 'bottom_left'
  | 'bottom_right'
  | 'top_center'
  | 'bottom_center'
  | 'middle_left'
  | 'middle_right';

export interface SmartPlacementAnalysis {
  position: WatermarkPosition;
  leftPx: number;
  topPx: number;
  leftPercent: number;
  topPercent: number;
  recommendedOpacity: number;
  emptySpaceConfidence: number; // 0 - 100
  clutterScore: number;
  meanLuminance: number; // 0 - 255
  reason: string;
}

export interface WatermarkSettings {
  logoUrl: string;
  defaultEnabled: boolean;
  defaultPosition: WatermarkPosition | 'auto';
  defaultScale: number; // percentage (15 - 50)
  defaultOpacity: number; // 0.1 - 1.0
  defaultMargin: number; // px (8 - 64)
  contrastBacking: boolean; // subtle backdrop glow
  processingMode?: 'auto' | 'manual'; // auto = watermark & publish immediately on upload; manual = queue for admin/bulk embed
  smartPlacementEnabled?: boolean; // detect empty space avoiding cover labels/text
  autoTransparency?: boolean; // dynamically adjust opacity based on background brightness/detail
  autoPublish?: boolean; // publish automatically once watermarked in auto mode
}

export type DistributionPlatformId =
  | 'spotify'
  | 'apple_music'
  | 'youtube_music'
  | 'soundcloud'
  | 'audiomack'
  | 'boomplay'
  | 'deezer'
  | 'tidal'
  | 'amazon_music'
  | 'tiktok'
  | 'instagram_meta'
  | 'shazam'
  | 'pandora'
  | 'anghami'
  | 'jiosaavn'
  | 'netease';

export type DistributionPlatformStatus =
  | 'queued_ddex'
  | 'submitted_to_aggregator'
  | 'api_submitted'
  | 'live_verified'
  | 'action_required'
  | 'takedown_requested'
  | 'taken_down';

export type IdentifierSource =
  | 'artist_supplied'
  | 'distributor_assigned'
  | 'admin_assigned'
  | 'pending_assignment';

export interface DistributionPlatformEntry {
  platformId: DistributionPlatformId;
  platformName: string;
  status: DistributionPlatformStatus;
  externalUrl?: string;
  externalReleaseId?: string;
  lastCheckedAtMs?: number;
  note?: string;
}

export interface TrackDistributionRecord {
  id: string;
  trackId: string;
  uploaderId: string;
  artistName: string;
  title: string;
  isrc: string;
  upc: string;
  isrcSource?: IdentifierSource;
  upcSource?: IdentifierSource;
  ddexXmlUrl: string;
  catalogFeedUrl: string;
  aggregatorName?: string;
  distributorAccountId?: string;
  distributorRefId?: string;
  agreementContractId?: string;
  agreementVersion?: string;
  approvalStatus?: 'pending_review' | 'approved' | 'rejected';
  takedownStatus?: 'none' | 'requested' | 'approved' | 'completed' | 'rejected';
  takedownReason?: string;
  takedownRequestedAtMs?: number;
  deliveryNote?: string;
  overallStatus: DistributionPlatformStatus;
  platforms: DistributionPlatformEntry[];
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TransactionType =
  | 'deposit'
  | 'withdrawal'
  | 'royalty'
  | 'tip'
  | 'admin_gift'
  | 'sync_entry'
  | 'premium_upload'
  | 'standard_upload'
  | 'stream_charge'
  | 'download_charge'
  | 'media_repair'
  | 'ai_lyrics_sync'
  | 'ai_lyrics_refund';

export interface TransactionRecord {
  id: string;
  userId: string;
  userName: string;
  type: TransactionType;
  /** Canonical platform value: number of KM Coins, independent of fiat currency. */
  amountCoins: number;
  /** Legacy NGN field retained for backwards compatibility with existing records. */
  amountNaira: number;
  /** Currency snapshot for the real-world cash amount on this transaction (ISO 4217). */
  currencyCode?: string;
  amountLocal?: number;
  /** Number of NGN represented by one unit of currencyCode at transaction time, when known. */
  exchangeRateToNgn?: number;
  exchangeRateCapturedAtMs?: number;
  /** Paystack's transfer state is tracked separately from the internal review status. */
  payoutTransferStatus?: string;
  payoutTransferReference?: string;
  payoutTransferMessage?: string;
  status: 'pending' | 'completed' | 'rejected';
  reference: string;
  recipientId?: string;
  trackId?: string;
  relatedSyncTxId?: string;
  payoutDestination?: string;
  bankName?: string;
  bankCode?: string;
  accountNumber?: string;
  accountName?: string;
  verifiedAccountName?: string;
  rejectionReason?: string;
  giftId?: string;
  giftName?: string;
  broadcastId?: string;
  commissionCoins?: number;
  netRecipientCoins?: number;
  idempotencyKey?: string;
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VerificationRequest {
  id: string;
  userId: string;
  stageName: string;
  legalName: string;
  email: string;
  phone?: string;
  country: string;
  genre: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DirectMessage {
  id: string;
  artistId: string;
  artistName: string;
  senderId: string;
  senderName: string;
  senderRole: 'artist' | 'admin' | 'listener';
  body: string;
  read: boolean;
  adminAclUids?: string[];
  createdAt?: unknown;
}

export interface MediaRepairRequest {
  id: string;
  trackId: string;
  trackTitle: string;
  artistId: string;
  artistName: string;
  mediaType: TrackMediaType;
  currentMediaUrl: string;
  currentCoverUrl?: string;
  proposedMediaUrl?: string;
  proposedStoragePath?: string;
  proposedCoverUrl?: string;
  proposedCoverStoragePath?: string;
  proposedCanvasUrl?: string;
  proposedTitle?: string;
  proposedArtistName?: string;
  proposedFeaturing?: string;
  proposedProducer?: string;
  proposedAlbum?: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  chargedCoins: number;
  rejectionReason?: string;
  reviewedBy?: string;
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtLabel?: string;
  reviewedAtLabel?: string;
}

export interface AdminAlert {
  id: string;
  authorId: string;
  type:
    | 'message'
    | 'payout'
    | 'activation'
    | 'upload'
    | 'deposit'
    | 'flag'
    | 'repair'
    | 'account'
    | 'lyrics'
    | 'distribution'
    | 'royalty';
  title: string;
  body: string;
  trackBadge: string;
  uploaderName: string;
  targetTab: AdminSectionTab;
  relatedTrackId?: string;
  relatedRepairId?: string;
  timeLabel: string;
  read: boolean;
  adminAclUids?: string[];
  createdAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  details: string;
  adminAclUids?: string[];
  createdAt?: unknown;
}

/**
 * The 7 Master Controls in Admin Dashboard (Grid View)
 */
export interface MasterControls {
  allowArtistMusicUpload: boolean;
  allowArtistPaystackDeposit: boolean;
  allowArtistProfileEditing: boolean;
  allowArtistDirectMessaging: boolean;
  allowArtistBankWithdrawals: boolean;
  allowArtistSupportRequests: boolean;
  allowFreeGuestDownload: boolean;
  androidApkUrl?: string;
  androidApkVersion?: string;
  performanceConfig?: PerformanceOptimizationSettings;
}

/**
 * Admin-adjustable KM Coin Economy, Free/Paid Upload Policy & Naira Conversion Rate
 */
export interface CoinEconomySettings {
  /** Canonical coin balance is currency-neutral; this is the default display/settlement currency. */
  baseCurrencyCode?: string;
  nairaPerCoin: number; // effective 1 KM Coin = ₦X, derived from nairaUnitAmount / coinUnitAmount
  coinUnitAmount?: number; // default 1 KM Coin
  nairaUnitAmount?: number; // default ₦1.00 Naira
  freeUploadMode: FreeUploadPolicyMode; // 'free' | 'paid' | 'disabled'
  standardUploadFeeCoins: number; // default 200 KM Coins when freeUploadMode === 'paid' (Music)
  standardVideoUploadFeeCoins: number; // default 300 KM Coins when freeUploadMode === 'paid' (Video)
  freeStreamArtistEarnCoins: number; // default 1 KM Coin (Music)
  freeVideoStreamArtistEarnCoins: number; // default 2 KM Coins (Video)
  premiumUploadFeeCoins: number; // default 2000 KM Coins (Music)
  premiumVideoUploadFeeCoins: number; // default 2500 KM Coins (Video)
  premiumStreamTotalCoins: number; // default 50 KM Coins (Music across 25/50/75/100%)
  premiumStreamArtistShareCoins: number; // default 20 KM Coins to uploader, remainder to admin
  premiumVideoStreamTotalCoins: number; // default 60 KM Coins (Video across 25/50/75/100%)
  premiumVideoStreamArtistShareCoins: number; // default 25 KM Coins to uploader, remainder to admin
  downloadChargeCoins: number; // default 100 KM Coins (Music)
  downloadArtistShareCoins: number; // default 40 KM Coins to uploader, remainder to admin
  videoDownloadChargeCoins: number; // default 150 KM Coins (Video)
  videoDownloadArtistShareCoins: number; // default 60 KM Coins to uploader, remainder to admin
  minWithdrawalCoins: number; // default 100 KM Coins
  minSyncGiftCoins: number; // default 1 KM Coin
  liveGiftCommissionPercent?: number; // default 10% platform commission on creator live gifts
}

export function getSafeNairaRate(nairaPerCoin?: number): number {
  const rate = Number(nairaPerCoin);
  return Number.isFinite(rate) && rate > 0 ? rate : 1;
}

export function coinsToNaira(coins: number, nairaPerCoin = 1): number {
  const safeCoins = Number.isFinite(Number(coins)) ? Number(coins) : 0;
  return Number((safeCoins * getSafeNairaRate(nairaPerCoin)).toFixed(2));
}

export function nairaToCoins(naira: number, nairaPerCoin = 1): number {
  const safeNaira = Number.isFinite(Number(naira)) ? Number(naira) : 0;
  return Number((safeNaira / getSafeNairaRate(nairaPerCoin)).toFixed(2));
}

export function formatNairaFromCoins(coins: number, nairaPerCoin = 1): string {
  const val = coinsToNaira(coins, nairaPerCoin);
  return val.toLocaleString(undefined, {
    minimumFractionDigits: Number.isInteger(val) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}



export type GiftAnimationStyle = 'sparkle' | 'confetti' | 'fireworks' | 'floating_hearts';
export type GiftCategory = 'Popular' | 'Music' | 'Luxury' | 'Royal';

export interface GiftCatalogItem {
  id: string;
  name: string;
  iconEmoji: string;
  svgKey?: string;
  category?: GiftCategory;
  priceCoins: number;
  animationStyle: GiftAnimationStyle;
  enabled: boolean;
  description?: string;
  sortOrder?: number;
  createdByUid?: string;
  createdAtIso?: string;
  updatedAtIso?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LiveBroadcastStatus = 'live' | 'ended';
export type LiveBroadcastCategory =
  | 'Music Showcase'
  | 'Acoustic'
  | 'DJ Set'
  | 'Freestyle'
  | 'Behind the Scenes'
  | 'Chat & Q&A';

export type LiveBroadcastConnectionStatus =
  | 'idle'
  | 'requesting_permissions'
  | 'previewing'
  | 'connecting'
  | 'connected'
  | 'live'
  | 'reconnecting'
  | 'disconnected'
  | 'ended'
  | 'failed'
  | 'error';

export interface LiveBroadcastQualityMetrics {
  tier: 'hd' | 'good' | 'fair' | 'low';
  bitrateKbps: number;
  rttMs: number;
  packetLossPct: number;
  frameRate?: number;
  qualityLabel?: 'HD' | 'Good' | 'Fair' | 'Poor' | 'Checking';
}

export interface LiveBroadcastSession {
  id: string;
  roomId: string;
  artistId: string;
  artistName: string;
  artistAvatarUrl?: string;
  broadcasterClientId: string;
  title: string;
  category?: LiveBroadcastCategory | string;
  description?: string;
  status: LiveBroadcastStatus;
  /** Public rooms are discoverable; private rooms are invite-only and never enter public feeds. */
  visibility?: 'public' | 'private';
  viewerCount: number;
  peakViewerCount?: number;
  totalGiftsCoins?: number;
  platformCommissionCoins?: number;
  creatorEarnedCoins?: number;
  giftsCount?: number;
  totalLikes?: number;
  lastGiftAtMs?: number;
  pinnedCommentId?: string;
  pinnedCommentText?: string;
  pinnedCommentAuthor?: string;
  mutedUserIds?: string[];
  blockedUserIds?: string[];
  startedAtMs: number;
  endedAtMs?: number;
  lastHeartbeatMs: number;
  hasVideo?: boolean;
  hasAudio?: boolean;
  endedReason?: string;
  durationSec?: number;
  commentsCount?: number;
  challengesCount?: number;
  guestsCount?: number;
  songRequestsCount?: number;
  cameraFacing?: 'front' | 'back';
  nowPlayingTrackId?: string;
  nowPlayingTrackTitle?: string;
  nowPlayingArtistName?: string;
  nowPlayingCoverUrl?: string;
  nowPlayingStartedAtMs?: number;
  nowPlayingPaused?: boolean;
  activeChallengeId?: string;
  maxStageGuests?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveBroadcastComment {
  id: string;
  broadcastId: string;
  senderId: string;
  senderName: string;
  senderAvatarUrl?: string;
  senderRole?: UserRole;
  kind: 'chat' | 'gift' | 'system';
  body: string;
  giftId?: string;
  giftName?: string;
  giftEmoji?: string;
  giftSvgKey?: string;
  giftCoins?: number;
  isPinned?: boolean;
  hiddenByHost?: boolean;
  createdAtMs: number;
  createdAt?: unknown;
}

export interface LiveBroadcastViewer {
  uid: string;
  broadcastId: string;
  displayName: string;
  avatarUrl?: string;
  role?: UserRole;
  joinedAtMs: number;
  lastSeenMs: number;
  updatedAt?: unknown;
}

export interface LiveBroadcastReactionEvent {
  id: string;
  broadcastId: string;
  emoji: string;
  senderId: string;
  senderName: string;
  createdAtMs: number;
}

export interface BroadcastReportRecord {
  id: string;
  broadcastId: string;
  broadcastTitle?: string;
  artistId?: string;
  artistName?: string;
  commentId?: string;
  commentText?: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details?: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveBroadcastSummary {
  broadcastId: string;
  title: string;
  category?: string;
  durationSec: number;
  peakViewers: number;
  totalGiftsCount: number;
  grossGiftsCoins: number;
  platformCommissionCoins: number;
  creatorEarnedCoins: number;
  commissionPercent?: number;
  endedReason?: string;
  endedAtMs: number;
}

export interface LiveStageGuestRecord {
  uid: string;
  broadcastId: string;
  displayName: string;
  avatarUrl?: string;
  role?: UserRole;
  status: string;
  seatIndex: number;
  cameraEnabled?: boolean;
  micMuted?: boolean;
  cheersCount?: number;
  joinedAtMs: number;
}

export interface LiveSongRequestRecord {
  id: string;
  broadcastId: string;
  requesterUid: string;
  requesterId?: string;
  requesterName: string;
  trackId?: string;
  trackTitle: string;
  songTitle?: string;
  artistName?: string;
  note?: string;
  status: string;
  createdAtMs: number;
}

export interface LiveMusicChallengeSummaryRecord {
  id: string;
  broadcastId: string;
  creatorId?: string;
  creatorName?: string;
  title: string;
  category: string;
  status: string;
  giftId?: string;
  giftName: string;
  giftEmoji: string;
  prizeCoins: number;
  contestantUids: string[];
  contestantNames: string[];
  contestantVotes: Record<string, number>;
  voterSelections?: Record<string, string>;
  durationSeconds?: number;
  endsAtMs?: number;
  winnerUid?: string;
  winnerName?: string;
  winnerUids?: string[];
  winnerShares?: Record<string, number>;
  payoutTotalCoins?: number;
  createdAtMs: number;
  completedAtMs?: number;
}

export interface LiveBroadcastActivityRecap {
  broadcast: LiveBroadcastSession;
  comments: LiveBroadcastComment[];
  viewers: LiveBroadcastViewer[];
  guests: LiveStageGuestRecord[];
  challenges: LiveMusicChallengeSummaryRecord[];
  songRequests: LiveSongRequestRecord[];
}

export interface UserPlaylist {
  id: string;
  uid: string;
  name: string;
  description?: string;
  coverUrl?: string;
  isPublic?: boolean;
  trackIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StreamChargeProgress {
  uid: string;
  trackId: string;
  highestMilestonePaid: number; // 0 | 25 | 50 | 75 | 100
  totalCoinsPaid: number;
  updatedAt?: unknown;
}

export interface PremiumDownloadUnlockStatus {
  requiresUnlock: boolean;
  unlocked: boolean;
  percentPlayed: number;
  remainingPercent: number;
  targetPercent: number;
  verifiedPlayedSec: number;
  durationSec: number;
}

/**
 * All 11 Theme & Branding Control Sections matching image_theme_and_branding_view.jpg
 */
export interface ThemeSettings {
  // 1. Color Mode & Atmosphere
  colorMode: 'dark' | 'light' | 'system';
  autoScheduleEnabled?: boolean;

  // 2. Primary & Secondary Accent Colors
  presetName: string;
  primaryAccent: string;
  secondaryAccent: string;
  highlightAccent?: string;
  warmAccent?: string;

  // 3. Website Background Color & Card Surfaces
  customBgColor: string;
  curatedBgPalette: string;
  darkBgColor: string;
  darkCardSurface: string;
  lightBgColor: string;
  lightCardSurface: string;
  borderColor?: string;
  mutedSurface?: string;

  // 4. Buttons & Action Styling
  buttonCornerRadius: 'rounded-full' | 'rounded-2xl' | 'rounded-xl' | 'rounded-lg' | 'rounded-md';
  buttonVisualStyle: 'solid' | 'gradient' | 'outline';
  buttonFontWeight: '700' | '600' | '800';

  // 5. Platform Branding & Hero Titles
  brandTitle: string;
  brandTagline: string;
  logoDisplayText: string;
  logoQualityBadge: string;
  heroBannerHeading: string;
  heroBannerSubtitle: string;
  announcementText?: string;
  announcementEnabled?: boolean;
  announcementSpeed?: 'slow' | 'normal' | 'fast';
  announcementTheme?: 'flame' | 'sunset' | 'emerald' | 'midnight';

  // 6. Layout, Density & Containers
  cardCornerRadius: 'rounded-3xl' | 'rounded-2xl' | 'rounded-xl';
  heroBannerStyle: 'vibrant_glow' | 'minimal_dark' | 'split_showcase';
  musicPlayerStyle: 'bottom_docked' | 'floating_glass' | 'compact_mini';

  // 7. Typography & Font Families
  primaryFontFamily: 'Plus Jakarta Sans' | 'Outfit' | 'Manrope' | 'DM Sans';
  globalTextScale: 'compact' | 'normal' | 'large';

  // 8. Audio Player Visual Theme & Glow
  playerAppearanceTheme: 'glass_dark' | 'obsidian_gold' | 'pure_minimal';
  playerGlowIntensity: 'none' | 'subtle' | 'medium' | 'high';

  // 9. Song Cards & Badge Visuals
  songCardStyle: 'classic' | 'elevated' | 'minimal';
  badgeStyle: 'pill_glow' | 'clean_text' | 'solid_tag';

  // 10. Hero Atmosphere & Ambient Lighting
  heroCtaLabel: string;
  ambientRadialGlow: boolean;
  geometricPatternOverlay: 'none' | 'afro_grid' | 'acoustic_dots';

  // 11. Footer, Heritage Badge & Custom CSS
  footerStyle: 'deep_onyx' | 'clean_adaptive' | 'warm_obsidian';
  michikaHeritageBadge: boolean;
  customFooterTagline: string;
  customCssRules: string;
}

export interface SpotifyPlaylist {
  id: string;
  name: string;
  description: string;
  tracksTotal: number;
  imageUrl: string;
  externalUrl: string;
  embedUrl?: string;
}

export interface PresenceSummary {
  connectedClients: number;
  activeListeners: number;
  syncParticipants: number;
  byArtist: Record<string, number>;
  visitorsDay?: number;
  visitorsWeek?: number;
  visitorsMonth?: number;
  visitorsYear?: number;
}



export interface PrivateChatPeerTarget {
  userId: string;
  userName: string;
  clientId?: string;
  avatarUrl?: string;
  role?: string;
  roomId?: string;
}

export interface SyncPrivateChatMessage {
  id: string;
  roomId: string;
  fromClientId: string;
  fromUserId: string;
  fromUserName: string;
  toClientId?: string;
  toUserId: string;
  toUserName: string;
  body: string;
  voiceNoteUrl?: string;
  voiceNoteDurationSec?: number;
  giftCoins?: number;
  createdAtMs: number;
}

export interface SyncPrivateCallSession {
  status: 'idle' | 'outgoing' | 'incoming' | 'active';
  roomId: string;
  callId: string;
  peerClientId: string;
  peerUserId: string;
  peerName: string;
  peerAvatar?: string;
  mode: 'video' | 'voice';
}



export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
}

export interface ConfirmDialogState extends ConfirmDialogOptions {
  id: string;
}

export type UserNotificationCategory =
  | 'new_release'
  | 'announcement'
  | 'message'
  | 'account_update';

export interface NotificationPreferences {
  enabled: boolean;
  newReleases: boolean;
  announcements: boolean;
  messages: boolean;
  accountUpdates: boolean;
}

export interface UserNotificationItem {
  id: string;
  recipientUid: string; // 'all' for admin broadcast/new_release, or specific user uid
  category: UserNotificationCategory;
  title: string;
  body: string;
  imageUrl?: string;
  deepLinkPage?: ActivePageView | string;
  relatedTrackId?: string;
  dedupeKey: string;
  senderUid: string;
  senderName: string;
  read: boolean;
  createdAt?: unknown;
  createdAtMs?: number;
  createdAtLabel?: string;
}

export interface OnlinePresenceUser {
  clientId: string;
  visitorId?: string;
  userId: string;
  userName: string;
  userRole: UserRole | 'guest' | string;
  role?: UserRole | 'guest' | string;
  avatarUrl?: string;
  activePage?: string;
  inCall: boolean;
  callMode?: string;
  listeningTrackTitle?: string;
  listeningArtistName?: string;
  connectedAtMs: number;
}

/**
 * Admin-Controlled Temporary Toast Pop-Up Notification System
 * Strictly governs temporary floating toast popups ONLY (never touches Profile Notifications).
 */
export type ToastActivityCategory =
  | 'account_profile'
  | 'financial'
  | 'music_video'
  | 'calls_comm'
  | 'security_admin';

export type ToastActivityKey =
  // A. Account and Profile Activities (6)
  | 'profile_info_updated'
  | 'profile_picture_changed'
  | 'password_changed'
  | 'account_settings_changed'
  | 'email_updated'
  | 'phone_updated'
  // B. Financial Activities (12)
  | 'deposit_initiated'
  | 'deposit_successful'
  | 'deposit_failed'
  | 'withdrawal_initiated'
  | 'withdrawal_successful'
  | 'withdrawal_failed'
  | 'coin_purchase_initiated'
  | 'coin_purchase_successful'
  | 'coin_purchase_failed'
  | 'coin_gifting_sent'
  | 'coin_gifting_received'
  | 'payment_confirmation'
  // C. Music and Video Activities (9)
  | 'music_upload_initiated'
  | 'music_upload_successful'
  | 'music_upload_failed'
  | 'video_upload_initiated'
  | 'video_upload_successful'
  | 'video_upload_failed'
  | 'music_approved_by_admin'
  | 'music_rejected_by_admin'
  | 'music_processing_completed'
  // D. Calls and Communication (9)
  | 'private_call_initiated'
  | 'incoming_private_call'
  | 'outgoing_call'
  | 'group_call_initiated'
  | 'incoming_group_call'
  | 'call_connected'
  | 'call_ended'
  | 'missed_call'
  | 'call_income_received'
  // E. Security and Administration (6)
  | 'new_login_detected'
  | 'suspicious_activity_detected'
  | 'account_temporarily_restricted'
  | 'account_suspended'
  | 'important_admin_action'
  | 'admin_announcement';

export type ToastPopupDurationSec = 2 | 3 | 5 | 10;
export type ToastPopupPosition = 'top' | 'bottom';
export type ToastPopupPriority = 'normal' | 'important' | 'critical';
export type ToastThemeAppearance = 'adaptive' | 'elevated_glass' | 'high_contrast';

export interface ToastPopupSettings {
  durationSec: ToastPopupDurationSec;
  position: ToastPopupPosition;
  soundEnabled: boolean;
  animationEnabled: boolean;
  lightModeAppearance: ToastThemeAppearance;
  darkModeAppearance: ToastThemeAppearance;
  defaultPriority: ToastPopupPriority;
  activities: Record<ToastActivityKey, boolean>;
  updatedBy?: string;
  updatedByName?: string;
  updatedAtIso?: string;
}

export interface PushToastOptions {
  activityKey?: ToastActivityKey;
  priority?: ToastPopupPriority;
  targetPage?: ActivePageView;
  targetTrackId?: string;
  dedupeKey?: string;
  bypassAdminGate?: boolean;
}

/**
 * KamweFlex Karaoke-Style Lyrics Synchronization Studio Types (/songLyrics/{songId})
 */
export type LyricsSyncStatus =
  | 'not_synced'
  | 'draft'
  | 'synced'
  | 'pending_review'
  | 'published'
  | 'rejected';

export type LyricsSyncMethod = 'ai' | 'tap' | 'manual' | 'word';

export type LyricConfidenceLevel = 'high' | 'medium' | 'low';

export interface KaraokeWordTiming {
  word: string;
  startMs: number;
  endMs?: number;
  confidence?: number;
}

export interface KaraokeLyricLine {
  id: string;
  text: string;
  startMs: number | null;
  endMs?: number | null;
  words?: KaraokeWordTiming[];
  confidence?: LyricConfidenceLevel;
  confidenceScore?: number;
  confidenceNote?: string;
  manuallyEdited?: boolean;
}

export interface LyricsVersionSnapshot {
  id: string;
  label: string;
  createdAtMs: number;
  synchronizationMethod: LyricsSyncMethod;
  plainLyrics: string;
  lines: KaraokeLyricLine[];
  wordSyncEnabled: boolean;
}

export type SongLyricsApprovalState = 'draft' | 'pending' | 'approved' | 'rejected';
export type SongLyricsVisibility = 'public' | 'unlisted' | 'hidden';
export type AiSyncJobProcessingStatus = 'idle' | 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface SongLyricsRecord {
  songId: string;
  artistId: string;
  artistName: string;
  trackTitle: string;
  lyricsText: string;
  syncedLyrics: KaraokeLyricLine[];
  synchronizationMethod: LyricsSyncMethod;
  language: string;
  status: Exclude<LyricsSyncStatus, 'not_synced'>;
  approvalState?: SongLyricsApprovalState;
  visibility?: SongLyricsVisibility;
  assignedReviewerId?: string;
  assignedReviewerName?: string;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  aiSyncConfidenceAvg?: number;
  lastAiSyncStatus?: Exclude<AiSyncJobProcessingStatus, 'queued'>;
  lastAiSyncError?: string;
  hasManualEdits?: boolean;
  wordSyncEnabled?: boolean;
  lastEditedByUid?: string;
  lastEditedByName?: string;
  lastEditedByRole?: 'artist' | 'admin';
  version: number;
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
  submittedAtIso?: string;
  approvedAtIso?: string;
  updatedAtIso?: string;
}

export interface CloudLyricsVersionRecord {
  id: string;
  songId: string;
  artistId: string;
  versionNumber: number;
  label: string;
  lyricsText: string;
  syncedLyrics: KaraokeLyricLine[];
  synchronizationMethod: LyricsSyncMethod;
  wordSyncEnabled: boolean;
  hasManualEdits: boolean;
  previousStatus: Exclude<LyricsSyncStatus, 'not_synced'>;
  actorUid: string;
  actorName: string;
  actorRole: 'artist' | 'admin';
  adminAclUids?: string[];
  createdAtIso: string;
  createdAt?: unknown;
}

export type KaraokeChargeMode = 'per_request' | 'per_song' | 'per_successful_sync';

export interface KaraokeAiSyncSettings {
  aiSyncEnabled?: boolean;
  maxConcurrentAiRequests?: number;
  requestPacingDelayMs?: number;
  maxRetryCount?: number;
  initialRetryDelayMs?: number;
  maxBackoffMs?: number;
  segmentDurationSec?: number;
  maxAudioMb: number;
  maxDurationSec: number;
  hourlyLimitEnabled: boolean;
  hourlyLimit: number;
  dailyLimitEnabled: boolean;
  dailyLimit: number;
  chargeCoinsEnabled: boolean;
  coinCost: number;
  chargeMode: KaraokeChargeMode;
  freeForVerifiedArtists: boolean;
  freeTrialEnabled: boolean;
  freeTrialLimit: number;
  failedRequestRefund: boolean;
  requireApproval: boolean;
  updatedBy?: string;
  updatedByName?: string;
  updatedAtIso?: string;
}

export interface ArtistAiUsagePolicy {
  artistId: string;
  artistName?: string;
  suspended: boolean;
  suspendReason?: string;
  bonusRequests: number;
  customHourlyLimit: number | null;
  customDailyLimit: number | null;
  freeTrialUsed: number;
  chargedSongIds: string[];
  updatedAtIso?: string;
  updatedByName?: string;
}

export interface ArtistAiUsageSummaryRow {
  artistId: string;
  artistName: string;
  hourlyUsed: number;
  effectiveHourlyLimit: number | null;
  dailyUsed: number;
  effectiveDailyLimit: number | null;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  coinsCharged: number;
  coinsRefunded: number;
  audioMinutesProcessed: number;
  freeTrialUsed: number;
  bonusRequestsRemaining: number;
  suspended: boolean;
  suspendReason?: string;
  customHourlyLimit: number | null;
  customDailyLimit: number | null;
  approachingLimit: boolean;
  lastRequestAtIso?: string;
}

export interface AiSyncPeriodBreakdown {
  periodLabel: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  audioMinutes: number;
  estimatedApiCostUsd: number;
  coinsCharged: number;
  coinsRefunded: number;
  avgProcessingTimeMs: number;
}

export interface AiSyncMonitoringSnapshot {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  activeProcessingJobs: number;
  activeSongIds: string[];
  avgProcessingTimeMs: number;
  totalAudioMinutesProcessed: number;
  aiModelName: string;
  totalApiCalls: number;
  estimatedApiCostUsd: number;
  isCostEstimated: boolean;
  totalCoinsCharged: number;
  totalCoinsRefunded: number;
  artistsApproachingLimits: ArtistAiUsageSummaryRow[];
  artistUsageRows: ArtistAiUsageSummaryRow[];
  dailyBreakdown: AiSyncPeriodBreakdown[];
  weeklyBreakdown: AiSyncPeriodBreakdown[];
  monthlyBreakdown: AiSyncPeriodBreakdown[];
  generatedAtIso: string;
}

export interface AiProcessingErrorLogItem {
  id: string;
  timestampIso: string;
  songId: string;
  trackTitle?: string;
  artistId: string;
  artistName?: string;
  code: string;
  category: 'rate_limit' | 'audio_processing' | 'ai_provider' | 'auth_validation';
  message: string;
  latencyMs: number;
}

export interface AiSystemHealthSnapshot {
  providerName: string;
  modelName: string;
  providerConnected: boolean;
  apiConfigured: boolean;
  backendAvailable: boolean;
  firebaseRestReachable: boolean;
  avgLatencyMs: number;
  lastRequestLatencyMs: number | null;
  rateLimitErrorCount24h: number;
  audioFailureCount24h: number;
  aiErrorCount24h: number;
  activeJobsCount: number;
  recentErrors: AiProcessingErrorLogItem[];
  lastConnectionTest?: {
    testedAtIso: string;
    ok: boolean;
    latencyMs: number;
    message: string;
    testedBy?: string;
  } | null;
  checkedAtIso: string;
}


/**
 * KamweFlex Social Feed & Follower Graph Types
 */
export type SocialPostType = 'listening_activity' | 'favorite_track' | 'spotify_playlist';
export type SocialReactionType = 'like' | 'heart' | 'fire' | 'clap';

export interface UserFollowRecord {
  id: string;
  followerId: string;
  followerName: string;
  followerAvatarUrl?: string;
  followingId: string;
  followingName: string;
  followingAvatarUrl?: string;
  status: 'active';
  createdAt?: unknown;
}

export interface SocialPostRecord {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  authorRole: UserRole;
  authorVerified: boolean;
  postType: SocialPostType;
  caption: string;
  trackId?: string;
  trackTitle?: string;
  trackArtist?: string;
  trackCoverUrl?: string;
  trackGenre?: string;
  trackMediaType?: TrackMediaType;
  listeningPositionLabel?: string;
  spotifyPlaylistId?: string;
  spotifyPlaylistName?: string;
  spotifyPlaylistDescription?: string;
  spotifyPlaylistImageUrl?: string;
  spotifyExternalUrl?: string;
  spotifyEmbedUrl?: string;
  spotifyTracksTotal?: number;
  likesCount: number;
  commentsCount: number;
  lastCommentId?: string;
  status: 'active' | 'hidden';
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtMs?: number;
}

export interface SocialPostLikeRecord {
  postId: string;
  userId: string;
  userName: string;
  reaction: SocialReactionType;
  status: 'active';
  createdAt?: unknown;
}

export interface SocialPostCommentRecord {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  authorRole: UserRole;
  body: string;
  status: 'active';
  createdAt?: unknown;
  createdAtMs?: number;
}

export interface PendingSpotifyOpenTarget {
  id: string;
  spotifyType: string;
  title: string;
  subtitle: string;
  embedUrl: string;
  canonicalUrl: string;
  thumbnailUrl?: string;
}

/**
 * KamweFlex Help & Documentation Centre, Versioning & RAG Visual Citation Types
 */
export type DocAudience = 'public' | 'listener' | 'artist' | 'admin';
export type DocPublishStatus = 'published' | 'draft' | 'archived';
export type DocVerificationStatus = 'verified' | 'conditional' | 'partial';

export interface DocScreenshotCallout {
  num: number;
  title: string;
  detail: string;
}

export interface DocScreenshotSpec {
  id: string;
  src: string;
  alt: string;
  caption: string;
  viewport: 'desktop' | 'mobile';
  requiresAdmin?: boolean;
  callouts: DocScreenshotCallout[];
}

export interface DocTutorialStep {
  stepNumber: number;
  title: string;
  instruction: string;
  clickTarget: string;
  expectedOutcome: string;
  behindTheScenes?: string;
}

export interface DocTroubleshootingItem {
  id: string;
  symptom: string;
  cause: string;
  fixSteps: string[];
}

export interface DocFaqItem {
  question: string;
  answer: string;
}

export interface DocArticleRecord {
  id: string;
  slug: string;
  order: number;
  category: string;
  title: string;
  audience: DocAudience;
  status: DocPublishStatus;
  verifiedStatus: DocVerificationStatus;
  verifiedNote?: string;
  version: number;
  lastUpdatedIso: string;
  reviewFlagged?: boolean;
  reviewNote?: string;
  summary: string;
  whatItDoes: string;
  whoCanAccess: string;
  locationInUi: string;
  steps: DocTutorialStep[];
  behindTheScenes: {
    services: string[];
    collections: string[];
    permissions: string;
    notes?: string;
  };
  troubleshooting: DocTroubleshootingItem[];
  faqs: DocFaqItem[];
  screenshots: DocScreenshotSpec[];
  relatedSlugs: string[];
  keywords: string[];
  adminAclUids?: string[];
  updatedByUid?: string;
  updatedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DocVersionRecord {
  id: string;
  articleId: string;
  slug: string;
  versionNumber: number;
  title: string;
  status: DocPublishStatus;
  audience: DocAudience;
  snapshot: Omit<DocArticleRecord, 'createdAt' | 'updatedAt'>;
  changeSummary: string;
  actorUid: string;
  actorName: string;
  adminAclUids?: string[];
  createdAtIso: string;
  createdAt?: unknown;
}

export interface DocIndexStatusRecord {
  id: string;
  totalArticles: number;
  totalChunks: number;
  embeddingsReadyCount: number;
  embeddingModel: string;
  cachedQueriesCount: number;
  lastRebuiltIso: string;
  rebuiltByUid: string;
  rebuiltByName: string;
  updatedAt?: unknown;
}

export interface DocAiSourceRef {
  articleId?: string;
  slug: string;
  title: string;
  category: string;
  summary?: string;
  score?: number;
}

export interface DocAiScreenshotRef {
  id?: string;
  src: string;
  alt: string;
  caption: string;
  articleSlug: string;
  articleTitle: string;
  requiresAdmin?: boolean;
}

export type PerformancePreferredFormat = 'webp' | 'avif' | 'original';

export interface PerformanceOptimizationSettings {
  autoOptimizeOnUpload: boolean;
  autoMinifyProduction: boolean;
  imageQuality: number; // 55 - 95
  maxImageDimension: number; // 800 | 1200 | 1600 | 2048 | 0 (0 = keep original)
  preferredFormat: PerformancePreferredFormat;
  responsiveImages: boolean;
  lazyLoadingOffscreen: boolean;
  preserveOriginals: boolean;
  updatedAtIso?: string;
  updatedByEmail?: string;
}

export interface CodeBundleFileInfo {
  name: string;
  relativePath: string;
  kind: 'js' | 'css' | 'html' | 'other';
  rawBytes: number;
  gzipBytes: number;
  isEntry: boolean;
}

export interface CodeStatusReport {
  checkedAtIso: string;
  distExists: boolean;
  lastBuildAtIso: string | null;
  lastOptimizationAction: string | null;
  lastOptimizationAtIso: string | null;
  autoMinifyProduction: boolean;
  canRunLocalBuild: boolean;
  isServerlessReadOnly: boolean;
  deployHookConfigured: boolean;
  limitationNote: string | null;
  totalJsRawBytes: number;
  totalJsGzipBytes: number;
  totalCssRawBytes: number;
  totalCssGzipBytes: number;
  htmlRawBytes: number;
  htmlGzipBytes: number;
  entryJsRawBytes: number;
  entryJsGzipBytes: number;
  baselineSingleBundleBytes: number;
  estimatedReductionPct: number;
  chunkCount: number;
  files: CodeBundleFileInfo[];
  previousBuild?: {
    totalJsRawBytes: number;
    totalCssRawBytes: number;
    htmlRawBytes: number;
    recordedAtIso: string;
  } | null;
}

export interface WebsiteImageAssetInfo {
  id: string;
  relativePath: string;
  publicUrl: string;
  name: string;
  format: string;
  width: number;
  height: number;
  sizeBytes: number;
  hasWebpVariant: boolean;
  webpUrl?: string;
  webpSizeBytes?: number;
  hasBackup: boolean;
  backupOriginalBytes?: number;
  optimizedAtIso?: string;
}

export interface PerformanceHistoryEntry {
  id: string;
  category: 'code' | 'image' | 'media' | 'settings' | 'vitals';
  action: string;
  summary: string;
  originalBytes?: number;
  optimizedBytes?: number;
  savedBytes?: number;
  actorEmail?: string;
  measured?: boolean;
  createdAtIso: string;
}

export interface WebVitalsSnapshot {
  capturedAtIso: string;
  measured: true;
  lcpMs: number | null;
  fcpMs: number | null;
  cls: number | null;
  ttfbMs: number | null;
  domInteractiveMs: number | null;
  pageLoadMs: number | null;
  connectionType?: string;
}

export interface SpotifyDevice {
  id: string;
  is_active: boolean;
  is_private_session: boolean;
  is_restricted: boolean;
  name: string;
  type: string;
  volume_percent: number | null;
}

export interface SpotifyUserAccount {
  id: string;
  display_name: string;
  email?: string;
  product: 'premium' | 'free' | 'open' | string;
  country?: string;
  images?: Array<{ url: string; width?: number; height?: number }>;
  external_urls?: { spotify?: string };
}

export interface PaystackInitOutcome {
  mode: 'inline' | 'redirect_ready' | 'supervised' | 'error';
  reference?: string;
  authorizationUrl?: string;
  amountNaira?: number;
}

export const DEFAULT_PAYSTACK_CHECKOUT_CHANNELS = [
  'card',
  'google_pay',
  'bank',
  'ussd',
  'qr',
  'bank_transfer',
] as const;

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100) || `id_${Date.now()}`;
}

export const OFFICIAL_DISTRIBUTION_ARTIST_SHARE_PCT = 80;
export const OFFICIAL_DISTRIBUTION_COMMISSION_PCT = 20;
export const CURRENT_DISTRIBUTION_AGREEMENT_VERSION = '2026.1';

export interface DistributionContractRecord {
  id: string;
  artistId: string;
  artistName: string;
  artistEmail?: string;
  agreementVersion: string;
  accepted: boolean;
  artistSharePercent: number; // 80
  kamweflexCommissionPercent: number; // 20
  retainsCopyrightOwnership: boolean; // true
  excludesPublishingRights: boolean; // true
  warrantsFullRights: boolean; // true
  acknowledgesTakedownTerms: boolean; // true
  acceptedAtIso: string;
  acceptedAtMs: number;
  userAgent?: string;
  status: 'active' | 'superseded' | 'terminated';
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DistributionContract = DistributionContractRecord;

export interface DistributionDeliveryRecord {
  id: string;
  trackId: string;
  artistId: string;
  title: string;
  distributorAccountId?: string;
  distributorName: string;
  distributorRefId?: string;
  protocol: 'ddex_ern_43' | 'partner_webhook' | 'manual_portal';
  eventType: 'submit' | 'redeliver' | 'takedown_request' | 'takedown_complete' | 'webhook_update';
  status:
    | 'pending_review'
    | 'prepared'
    | 'submitted'
    | 'accepted'
    | 'live'
    | 'rejected'
    | 'failed'
    | 'takedown_requested'
    | 'taken_down';
  acknowledged: boolean;
  message: string;
  ddexXmlUrl?: string;
  actorUid: string;
  createdAtIso: string;
  createdAtMs: number;
  adminAclUids?: string[];
  createdAt?: unknown;
}

export interface DistributorAccountRecord {
  id: string;
  name: string;
  providerType: 'aggregator_webhook' | 'ddex_sftp' | 'direct_dsp' | 'manual_reporting';
  environment: 'sandbox' | 'production';
  enabled: boolean;
  connected: boolean;
  supportsDdexErn43: boolean;
  endpointConfigured?: boolean;
  webhookSecretConfigured?: boolean;
  supportedPlatformsCount: number;
  notes?: string;
  updatedByUid: string;
  updatedAtIso: string;
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type RoyaltyRecognitionStatus = 'estimated' | 'reported' | 'confirmed' | 'reconciled';

export interface RoyaltyStatementRecord {
  id: string;
  distributorAccountId?: string;
  distributorName: string;
  statementPeriod: string; // e.g. '2026-Q3' or '2026-09'
  currency: string; // ISO 4217 e.g. 'USD', 'NGN', 'GBP', 'EUR'
  sourceFormat: 'csv' | 'json' | 'manual';
  grossAmountMinor: number;
  distributorFeeMinor: number;
  providerFeeMinor: number;
  taxWithholdingMinor: number;
  netEligibleMinor: number;
  artistShareMinor: number; // 80%
  kamweflexCommissionMinor: number; // 20%
  lineCount: number;
  status: RoyaltyRecognitionStatus;
  externalBatchRef?: string;
  paymentConfirmedRef?: string;
  importedByUid: string;
  importedByName: string;
  reconciledByUid?: string;
  reconciledAtIso?: string;
  idempotencyKey: string;
  notes?: string;
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoyaltyStatementLineRecord {
  id: string;
  statementId: string;
  artistId: string;
  artistName: string;
  trackId: string;
  releaseTitle: string;
  isrc?: string;
  platformId: string;
  platformName: string;
  territory?: string;
  currency: string;
  streams: number;
  grossAmountMinor: number;
  deductionsMinor: number;
  netEligibleMinor: number;
  artistShareMinor: number; // 80%
  kamweflexCommissionMinor: number; // 20%
  recognitionStatus: RoyaltyRecognitionStatus;
  lineHash: string; // duplicate protection per statement/period/track/platform/currency
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type RoyaltyLedgerEntryType =
  | 'reported_accrual'
  | 'confirmed_reconciliation'
  | 'payout_reserve'
  | 'payout_paid'
  | 'payout_reversed'
  | 'manual_adjustment'
  | 'commission_accrual';

export interface RoyaltyTransactionRecord {
  id: string;
  artistId: string;
  artistName: string;
  currency: string;
  entryType: RoyaltyLedgerEntryType;
  recognitionStatus: RoyaltyRecognitionStatus;
  amountMinor: number; // Artist credit/debit amount in minor units (e.g. cents / kobo)
  grossMinor?: number;
  commissionMinor?: number;
  statementId?: string;
  statementLineId?: string;
  payoutId?: string;
  trackId?: string;
  platformId?: string;
  reference: string;
  idempotencyKey: string;
  description: string;
  actorUid: string;
  createdAtIso: string;
  createdAtMs: number;
  adminAclUids?: string[];
  createdAt?: unknown;
}

export interface RoyaltyBalanceRecord {
  id: string; // `${artistId}_${currency}`
  artistId: string;
  artistName?: string;
  currency: string;
  estimatedMinor: number;
  reportedMinor: number;
  confirmedMinor: number;
  availableMinor: number;
  reservedMinor: number;
  paidOutMinor: number;
  totalGrossReportedMinor: number;
  totalArtistEntitlementMinor: number;
  totalKamweflexCommissionMinor: number;
  lastStatementId?: string;
  lastPayoutId?: string;
  updatedAtIso: string;
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DistributionCommissionRecord {
  id: string;
  statementId: string;
  artistId: string;
  trackId?: string;
  currency: string;
  netEligibleMinor: number;
  artistShareMinor: number; // 80%
  commissionMinor: number; // 20%
  commissionPercent: number; // 20
  status: 'confirmed_reconciled' | 'reversed';
  paymentConfirmedRef?: string;
  idempotencyKey: string;
  recordedAtIso: string;
  adminAclUids?: string[];
  createdAt?: unknown;
}

export type RoyaltyPayoutStatus =
  | 'pending'
  | 'approved'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'reversed';

export interface RoyaltyPayoutRecord {
  id: string;
  artistId: string;
  artistName: string;
  currency: string;
  amountMinor: number;
  providerFeeMinor?: number;
  netDisbursedMinor?: number;
  thresholdUsedMinor: number;
  status: RoyaltyPayoutStatus;
  payoutMethod: 'paystack_bank' | 'international_wire' | 'manual_verified';
  bankName?: string;
  bankCode?: string;
  accountNumber?: string;
  accountName?: string;
  payoutDestination?: string;
  providerReference?: string;
  providerStatusMessage?: string;
  failureReason?: string;
  idempotencyKey: string;
  reviewedByUid?: string;
  reviewedAtIso?: string;
  paidAtIso?: string;
  requestedAtIso: string;
  requestedAtMs: number;
  adminAclUids?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoyaltyAdjustmentRecord {
  id: string;
  artistId: string;
  artistName: string;
  currency: string;
  amountMinor: number; // positive or negative
  reason: string;
  reference: string;
  actorUid: string;
  actorName: string;
  idempotencyKey: string;
  createdAtIso: string;
  adminAclUids?: string[];
  createdAt?: unknown;
}

export interface DistributionAuditLogRecord {
  id: string;
  category: 'agreement' | 'distribution' | 'takedown' | 'statement' | 'reconciliation' | 'payout' | 'adjustment' | 'config' | 'webhook';
  actorUid: string;
  actorName: string;
  targetId?: string;
  summary: string;
  severity: 'info' | 'warning' | 'critical';
  createdAtIso: string;
  createdAtMs: number;
  adminAclUids?: string[];
  createdAt?: unknown;
}

export interface RoyaltyEconomySettings {
  id?: string;
  artistSharePercent: number; // locked at 80
  kamweflexCommissionPercent: number; // locked at 20
  currentAgreementVersion: string;
  minWithdrawalMinorByCurrency: Record<string, number>; // e.g. { USD: 2000 ($20), NGN: 1000000 (₦10,000), GBP: 1500, EUR: 2000 }
  requireAdminApprovalForPayouts: boolean;
  requireVerifiedAgreementBeforeDistribution: boolean;
  requireApprovedTrackBeforeDistribution: boolean;
  supportedPayoutCurrencies: string[];
  updatedByUid?: string;
  updatedAtIso?: string;
}



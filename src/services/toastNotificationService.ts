import {
  ActivePageView,
  PushToastOptions,
  ToastActivityCategory,
  ToastActivityKey,
  ToastPopupDurationSec,
  ToastPopupPosition,
  ToastPopupPriority,
  ToastPopupSettings,
  ToastThemeAppearance,
} from '../types';

export interface ToastActivityDefinition {
  key: ToastActivityKey;
  category: ToastActivityCategory;
  label: string;
  description: string;
  defaultEnabled: boolean;
  defaultPriority: ToastPopupPriority;
  sampleMessage: string;
  sampleTone: 'success' | 'warning' | 'error' | 'info';
  defaultTargetPage?: ActivePageView;
}

export interface ToastCategoryMeta {
  id: ToastActivityCategory;
  code: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  title: string;
  subtitle: string;
}

export const TOAST_CATEGORY_META: ToastCategoryMeta[] = [
  {
    id: 'account_profile',
    code: 'A',
    title: 'Account & Profile Activities',
    subtitle: 'Profile edits, avatar updates, password changes, email & phone updates.',
  },
  {
    id: 'financial',
    code: 'B',
    title: 'Financial & KFX Wallet Activities',
    subtitle: 'Deposits, bank withdrawals, KM Coin purchases, coin gifting & payment confirmations.',
  },
  {
    id: 'music_video',
    code: 'C',
    title: 'Music & Video Activities',
    subtitle: 'Audio/video upload lifecycle, media processing & Admin catalog moderation.',
  },
  {
    id: 'calls_comm',
    code: 'E',
    title: 'Calls & Communication',
    subtitle: 'Private 1-on-1 calls, group calls, connection state, missed calls & call income.',
  },
  {
    id: 'security_admin',
    code: 'F',
    title: 'Security & Administration',
    subtitle: 'Login alerts, suspicious activity, restrictions, suspensions & Admin broadcasts.',
  },
];

export const TOAST_ACTIVITY_CATALOG: ToastActivityDefinition[] = [
  // A. Account and Profile Activities (6)
  {
    key: 'profile_info_updated',
    category: 'account_profile',
    label: 'Profile information updated',
    description: 'Shown when a user saves changes to their display name, stage name, bio, or genre.',
    defaultEnabled: true,
    defaultPriority: 'normal',
    sampleMessage: 'Your Kamweflex profile information has been updated.',
    sampleTone: 'success',
    defaultTargetPage: ActivePageView.ARTIST_DASHBOARD,
  },
  {
    key: 'profile_picture_changed',
    category: 'account_profile',
    label: 'Profile picture changed',
    description: 'Shown when a user uploads and saves a new profile avatar photo.',
    defaultEnabled: true,
    defaultPriority: 'normal',
    sampleMessage: 'Your profile picture has been updated on Kamweflex.',
    sampleTone: 'success',
  },
  {
    key: 'password_changed',
    category: 'account_profile',
    label: 'Password changed',
    description: 'Shown when a user updates their account password or requests a reset link.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Your account password was updated securely.',
    sampleTone: 'success',
  },
  {
    key: 'account_settings_changed',
    category: 'account_profile',
    label: 'Account settings changed',
    description: 'Shown when general account preferences or payout bank settings are updated.',
    defaultEnabled: false,
    defaultPriority: 'normal',
    sampleMessage: 'Account settings saved.',
    sampleTone: 'info',
  },
  {
    key: 'email_updated',
    category: 'account_profile',
    label: 'Email address updated',
    description: 'Shown when the account email address is modified.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Your account email address has been updated.',
    sampleTone: 'success',
  },
  {
    key: 'phone_updated',
    category: 'account_profile',
    label: 'Phone number updated',
    description: 'Shown when a user updates their contact phone number.',
    defaultEnabled: false,
    defaultPriority: 'normal',
    sampleMessage: 'Your contact phone number has been updated.',
    sampleTone: 'success',
  },

  // B. Financial Activities (12)
  {
    key: 'deposit_initiated',
    category: 'financial',
    label: 'Deposit initiated',
    description: 'Shown when a Paystack NGN deposit checkout session starts.',
    defaultEnabled: false,
    defaultPriority: 'normal',
    sampleMessage: 'Paystack checkout initialized — complete payment to credit your wallet.',
    sampleTone: 'info',
  },
  {
    key: 'deposit_successful',
    category: 'financial',
    label: 'Deposit successful',
    description: 'Shown when a Paystack deposit is verified and KM Coins are credited.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Deposit verified! +1,500 KM Coins credited to your KFX Wallet.',
    sampleTone: 'success',
  },
  {
    key: 'deposit_failed',
    category: 'financial',
    label: 'Deposit failed',
    description: 'Shown when a deposit verification fails or is cancelled.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Deposit could not be verified — 0 KM Coins charged.',
    sampleTone: 'error',
  },
  {
    key: 'withdrawal_initiated',
    category: 'financial',
    label: 'Withdrawal initiated',
    description: 'Shown when an artist submits a bank payout withdrawal request.',
    defaultEnabled: true,
    defaultPriority: 'normal',
    sampleMessage: 'Bank withdrawal request submitted for Admin review.',
    sampleTone: 'info',
  },
  {
    key: 'withdrawal_successful',
    category: 'financial',
    label: 'Withdrawal successful',
    description: 'Shown when Admin approves and dispatches a bank withdrawal.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Paystack Payout Approved! Funds sent to your verified bank account.',
    sampleTone: 'success',
  },
  {
    key: 'withdrawal_failed',
    category: 'financial',
    label: 'Withdrawal failed',
    description: 'Shown when a bank withdrawal request fails or is declined.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Withdrawal request declined — check your bank account details.',
    sampleTone: 'error',
  },
  {
    key: 'coin_purchase_initiated',
    category: 'financial',
    label: 'Coin purchase initiated',
    description: 'Shown when a KM Coin top-up order is initiated.',
    defaultEnabled: false,
    defaultPriority: 'normal',
    sampleMessage: 'Initializing KM Coin purchase...',
    sampleTone: 'info',
  },
  {
    key: 'coin_purchase_successful',
    category: 'financial',
    label: 'Coin purchase successful',
    description: 'Shown when purchased KM Coins arrive in the user wallet.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'KM Coin purchase completed! Your KFX Wallet balance is updated.',
    sampleTone: 'success',
  },
  {
    key: 'coin_purchase_failed',
    category: 'financial',
    label: 'Coin purchase failed',
    description: 'Shown when a KM Coin purchase fails or times out.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'KM Coin purchase failed — please try again.',
    sampleTone: 'error',
  },
  {
    key: 'coin_gifting_sent',
    category: 'financial',
    label: 'Coin gifting sent',
    description: 'Shown to the sender after gifting KM Coins to an artist or listener.',
    defaultEnabled: true,
    defaultPriority: 'normal',
    sampleMessage: 'Sent 50 KM Coins gift to creator!',
    sampleTone: 'success',
  },
  {
    key: 'coin_gifting_received',
    category: 'financial',
    label: 'Coin gifting received',
    description: 'Shown to the recipient when they receive a KM Coin gift.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'You received a +100 KM Coins gift in your KFX Wallet!',
    sampleTone: 'success',
  },
  {
    key: 'payment_confirmation',
    category: 'financial',
    label: 'Payment confirmation',
    description: 'Shown when a paid download, stream unlock, or wallet payment completes.',
    defaultEnabled: true,
    defaultPriority: 'normal',
    sampleMessage: 'Premium release unlocked — payment confirmed!',
    sampleTone: 'success',
  },

  // C. Music and Video Activities (9)
  {
    key: 'music_upload_initiated',
    category: 'music_video',
    label: 'Music upload initiated',
    description: 'Shown when an artist starts uploading an audio master file.',
    defaultEnabled: false,
    defaultPriority: 'normal',
    sampleMessage: 'Uploading MP3 studio master to Kamweflex Cloud...',
    sampleTone: 'info',
  },
  {
    key: 'music_upload_successful',
    category: 'music_video',
    label: 'Music upload successful',
    description: 'Shown when a new MP3 track is published and verified.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Your track was published & permanently saved on Kamweflex!',
    sampleTone: 'success',
    defaultTargetPage: ActivePageView.ARTIST_DASHBOARD,
  },
  {
    key: 'music_upload_failed',
    category: 'music_video',
    label: 'Music upload failed',
    description: 'Shown if an MP3 upload encounters an error or insufficient fee.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Music upload could not be completed — your form details are preserved.',
    sampleTone: 'error',
  },
  {
    key: 'video_upload_initiated',
    category: 'music_video',
    label: 'Video upload initiated',
    description: 'Shown when an artist starts uploading an HD music video.',
    defaultEnabled: false,
    defaultPriority: 'normal',
    sampleMessage: 'Uploading HD Music Video to Kamweflex Cloud...',
    sampleTone: 'info',
  },
  {
    key: 'video_upload_successful',
    category: 'music_video',
    label: 'Video upload successful',
    description: 'Shown when a music video is published and verified.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Your HD Music Video is now live on Kamweflex!',
    sampleTone: 'success',
    defaultTargetPage: ActivePageView.VIDEOS,
  },
  {
    key: 'video_upload_failed',
    category: 'music_video',
    label: 'Video upload failed',
    description: 'Shown when a music video upload fails.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Music video upload failed — please check your connection and retry.',
    sampleTone: 'error',
  },
  {
    key: 'music_approved_by_admin',
    category: 'music_video',
    label: 'Music approved by admin',
    description: 'Shown to the creator when Admin approves a track, media repair, or synchronized lyrics.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Your submission was approved by Admin and is now live!',
    sampleTone: 'success',
    defaultTargetPage: ActivePageView.ARTIST_DASHBOARD,
  },
  {
    key: 'music_rejected_by_admin',
    category: 'music_video',
    label: 'Music rejected by admin',
    description: 'Shown to the creator when Admin rejects or requests corrections on a release.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Submission requires corrections — check Artist Notices for Admin feedback.',
    sampleTone: 'warning',
    defaultTargetPage: ActivePageView.ARTIST_DASHBOARD,
  },
  {
    key: 'music_processing_completed',
    category: 'music_video',
    label: 'Music processing completed',
    description: 'Shown when permanent cloud audio/artwork processing or style repair finishes.',
    defaultEnabled: false,
    defaultPriority: 'normal',
    sampleMessage: 'Cloud audio & cover artwork processing completed.',
    sampleTone: 'success',
  },

  // D. Calls and Communication (9)
  {
    key: 'private_call_initiated',
    category: 'calls_comm',
    label: 'Private call initiated',
    description: 'Shown when starting a 1-on-1 private voice or video call.',
    defaultEnabled: true,
    defaultPriority: 'normal',
    sampleMessage: 'Starting Private 1-on-1 Video Call...',
    sampleTone: 'info',
  },
  {
    key: 'incoming_private_call',
    category: 'calls_comm',
    label: 'Incoming private call',
    description: 'Shown when another user rings you for a 1-on-1 private call.',
    defaultEnabled: true,
    defaultPriority: 'critical',
    sampleMessage: 'Incoming Private Video Call — tap to answer!',
    sampleTone: 'info',
    defaultTargetPage: ActivePageView.PRIVATE_CHAT,
  },
  {
    key: 'outgoing_call',
    category: 'calls_comm',
    label: 'Outgoing call',
    description: 'Shown while ringing a recipient on an outgoing call.',
    defaultEnabled: false,
    defaultPriority: 'normal',
    sampleMessage: 'Ringing listener...',
    sampleTone: 'info',
  },
  {
    key: 'group_call_initiated',
    category: 'calls_comm',
    label: 'Group call initiated',
    description: 'Shown when starting a multi-guest live audio or video session.',
    defaultEnabled: true,
    defaultPriority: 'normal',
    sampleMessage: 'Started Live Group Call Session!',
    sampleTone: 'success',
  },
  {
    key: 'incoming_group_call',
    category: 'calls_comm',
    label: 'Incoming group call',
    description: 'Shown when a live audio/video session opens up.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Your Live Broadcast session is now active!',
    sampleTone: 'info',
  },
  {
    key: 'call_connected',
    category: 'calls_comm',
    label: 'Call connected',
    description: 'Shown when two-way live audio/video connects.',
    defaultEnabled: true,
    defaultPriority: 'normal',
    sampleMessage: 'Private 1-on-1 Call connected!',
    sampleTone: 'success',
  },
  {
    key: 'call_ended',
    category: 'calls_comm',
    label: 'Call ended',
    description: 'Shown when an active private or group call ends.',
    defaultEnabled: false,
    defaultPriority: 'normal',
    sampleMessage: 'Call ended.',
    sampleTone: 'info',
  },
  {
    key: 'missed_call',
    category: 'calls_comm',
    label: 'Missed call',
    description: 'Shown when an incoming call goes unanswered or is declined.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Missed private call from listener.',
    sampleTone: 'warning',
    defaultTargetPage: ActivePageView.PRIVATE_CHAT,
  },
  {
    key: 'call_income_received',
    category: 'calls_comm',
    label: 'Call income received',
    description: 'Shown when KM Coin call tips or call earnings are credited.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Call income credited to your KFX Wallet!',
    sampleTone: 'success',
  },

  // F. Security and Administration (6)
  {
    key: 'new_login_detected',
    category: 'security_admin',
    label: 'New login detected',
    description: 'Shown when signing in or creating a Kamweflex account.',
    defaultEnabled: true,
    defaultPriority: 'normal',
    sampleMessage: 'Welcome back to Kamweflex! Signed in securely.',
    sampleTone: 'success',
  },
  {
    key: 'suspicious_activity_detected',
    category: 'security_admin',
    label: 'Suspicious activity detected',
    description: 'Shown when unusual authentication or security activity is blocked.',
    defaultEnabled: true,
    defaultPriority: 'critical',
    sampleMessage: 'Security alert: Unusual sign-in attempt blocked.',
    sampleTone: 'error',
  },
  {
    key: 'account_temporarily_restricted',
    category: 'security_admin',
    label: 'Account temporarily restricted',
    description: 'Shown when an action is restricted by account status or cooldown.',
    defaultEnabled: true,
    defaultPriority: 'critical',
    sampleMessage: 'Your account has a temporary restriction on this action.',
    sampleTone: 'warning',
  },
  {
    key: 'account_suspended',
    category: 'security_admin',
    label: 'Account suspended',
    description: 'Shown if an account is suspended or banned by Administration.',
    defaultEnabled: true,
    defaultPriority: 'critical',
    sampleMessage: 'Your account is currently suspended. Contact Kamweflex Support.',
    sampleTone: 'error',
  },
  {
    key: 'important_admin_action',
    category: 'security_admin',
    label: 'Important administrator action',
    description: 'Shown when an Admin performs an action affecting the current session or user.',
    defaultEnabled: true,
    defaultPriority: 'critical',
    sampleMessage: 'Kamweflex Admin updated your account permissions.',
    sampleTone: 'info',
  },
  {
    key: 'admin_announcement',
    category: 'security_admin',
    label: 'Administrator announcement',
    description: 'Shown when an Administrator sends a live platform announcement.',
    defaultEnabled: true,
    defaultPriority: 'important',
    sampleMessage: 'Official Kamweflex Announcement: New Live Karaoke Studio is now open!',
    sampleTone: 'info',
  },
];

export const ALL_TOAST_ACTIVITY_KEYS: ToastActivityKey[] = TOAST_ACTIVITY_CATALOG.map((a) => a.key);

export function buildDefaultToastActivitiesMap(): Record<ToastActivityKey, boolean> {
  const map = {} as Record<ToastActivityKey, boolean>;
  for (const item of TOAST_ACTIVITY_CATALOG) {
    map[item.key] = item.defaultEnabled;
  }
  return map;
}

export function buildUniformToastActivitiesMap(enabled: boolean): Record<ToastActivityKey, boolean> {
  const map = {} as Record<ToastActivityKey, boolean>;
  for (const item of TOAST_ACTIVITY_CATALOG) {
    map[item.key] = enabled;
  }
  return map;
}

export const DEFAULT_TOAST_POPUP_SETTINGS: ToastPopupSettings = {
  durationSec: 5,
  position: 'top',
  soundEnabled: false,
  animationEnabled: true,
  lightModeAppearance: 'adaptive',
  darkModeAppearance: 'adaptive',
  defaultPriority: 'normal',
  activities: buildDefaultToastActivitiesMap(),
};

const TOAST_SETTINGS_CACHE_KEY = 'kfx_toast_popup_config_v1';

export function mergeToastPopupSettings(
  partial?: Partial<ToastPopupSettings> | null
): ToastPopupSettings {
  const baseActivities = buildDefaultToastActivitiesMap();
  const incomingActivities = partial?.activities && typeof partial.activities === 'object'
    ? partial.activities
    : {};
  const mergedActivities = { ...baseActivities };
  for (const key of ALL_TOAST_ACTIVITY_KEYS) {
    if (typeof (incomingActivities as Record<string, unknown>)[key] === 'boolean') {
      mergedActivities[key] = Boolean((incomingActivities as Record<string, unknown>)[key]);
    }
  }

  const validDurations: ToastPopupDurationSec[] = [2, 3, 5, 10];
  const durationSec: ToastPopupDurationSec = validDurations.includes(
    Number(partial?.durationSec) as ToastPopupDurationSec
  )
    ? (Number(partial?.durationSec) as ToastPopupDurationSec)
    : DEFAULT_TOAST_POPUP_SETTINGS.durationSec;

  const position: ToastPopupPosition =
    partial?.position === 'bottom' ? 'bottom' : 'top';

  const validAppearances: ToastThemeAppearance[] = ['adaptive', 'elevated_glass', 'high_contrast'];
  const lightModeAppearance: ToastThemeAppearance = validAppearances.includes(
    partial?.lightModeAppearance as ToastThemeAppearance
  )
    ? (partial?.lightModeAppearance as ToastThemeAppearance)
    : 'adaptive';
  const darkModeAppearance: ToastThemeAppearance = validAppearances.includes(
    partial?.darkModeAppearance as ToastThemeAppearance
  )
    ? (partial?.darkModeAppearance as ToastThemeAppearance)
    : 'adaptive';

  const validPriorities: ToastPopupPriority[] = ['normal', 'important', 'critical'];
  const defaultPriority: ToastPopupPriority = validPriorities.includes(
    partial?.defaultPriority as ToastPopupPriority
  )
    ? (partial?.defaultPriority as ToastPopupPriority)
    : 'normal';

  return {
    durationSec,
    position,
    soundEnabled:
      typeof partial?.soundEnabled === 'boolean'
        ? partial.soundEnabled
        : DEFAULT_TOAST_POPUP_SETTINGS.soundEnabled,
    animationEnabled:
      typeof partial?.animationEnabled === 'boolean'
        ? partial.animationEnabled
        : DEFAULT_TOAST_POPUP_SETTINGS.animationEnabled,
    lightModeAppearance,
    darkModeAppearance,
    defaultPriority,
    activities: mergedActivities,
    ...(partial?.updatedBy ? { updatedBy: String(partial.updatedBy) } : {}),
    ...(partial?.updatedByName ? { updatedByName: String(partial.updatedByName) } : {}),
    ...(partial?.updatedAtIso ? { updatedAtIso: String(partial.updatedAtIso) } : {}),
  };
}

export function loadCachedToastPopupSettings(): ToastPopupSettings {
  if (typeof window === 'undefined') return DEFAULT_TOAST_POPUP_SETTINGS;
  try {
    const raw = window.localStorage.getItem(TOAST_SETTINGS_CACHE_KEY);
    if (!raw) return DEFAULT_TOAST_POPUP_SETTINGS;
    return mergeToastPopupSettings(JSON.parse(raw) as Partial<ToastPopupSettings>);
  } catch {
    return DEFAULT_TOAST_POPUP_SETTINGS;
  }
}

export function persistCachedToastPopupSettings(settings: ToastPopupSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOAST_SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Classifies a toast message + tone into one of the 47 Admin-controlled ToastActivityKey buckets
 * whenever an explicit activityKey was not supplied by the caller.
 */
export function classifyToastActivityKey(
  message: string,
  tone: 'success' | 'warning' | 'error' | 'info'
): ToastActivityKey | null {
  const m = message.toLowerCase();

  // Category A: Account & Profile
  if (m.includes('password') && (m.includes('updated') || m.includes('changed') || m.includes('reset link'))) {
    return 'password_changed';
  }
  if ((m.includes('avatar') || m.includes('profile picture') || m.includes('profile photo')) && (m.includes('updated') || m.includes('saved') || m.includes('uploaded'))) {
    return 'profile_picture_changed';
  }
  if (m.includes('phone') && (m.includes('updated') || m.includes('saved'))) {
    return 'phone_updated';
  }
  if (m.includes('email') && (m.includes('updated') || m.includes('changed'))) {
    return 'email_updated';
  }
  if (m.includes('profile') && (m.includes('updated') || m.includes('saved'))) {
    return 'profile_info_updated';
  }
  if (m.includes('preferences') || m.includes('settings saved') || m.includes('bank details saved')) {
    return 'account_settings_changed';
  }

  // Category D: Calls & Communication
  if (m.includes('call income') || (m.includes('call') && m.includes('credited'))) {
    return 'call_income_received';
  }
  if (m.includes('missed') && m.includes('call')) {
    return 'missed_call';
  }
  if (m.includes('incoming') && m.includes('private') && m.includes('call')) {
    return 'incoming_private_call';
  }
  if (m.includes('incoming') && m.includes('group') && m.includes('call')) {
    return 'incoming_group_call';
  }
  if (m.includes('ringing') && m.includes('private')) {
    return 'private_call_initiated';
  }
  if (m.includes('ringing')) {
    return 'outgoing_call';
  }
  if ((m.includes('joined') || m.includes('started')) && m.includes('group') && m.includes('call')) {
    return 'group_call_initiated';
  }
  if ((m.includes('joined private') || m.includes('call connected')) && m.includes('call')) {
    return 'call_connected';
  }
  if (m.includes('ended') && m.includes('call')) {
    return 'call_ended';
  }

  // Category B: Financial Activities
  if ((m.includes('sent') || m.includes('gifted')) && m.includes('km coin') && m.includes('to ')) {
    return 'coin_gifting_sent';
  }
  if ((m.includes('received') || m.includes('gifted you')) && m.includes('km coin')) {
    return 'coin_gifting_received';
  }
  if (m.includes('payout approved') || (m.includes('withdrawal') && (m.includes('approved') || m.includes('completed') || m.includes('sent to')))) {
    return 'withdrawal_successful';
  }
  if (m.includes('withdrawal') && (m.includes('declined') || m.includes('failed') || m.includes('rejected') || tone === 'error')) {
    return 'withdrawal_failed';
  }
  if (m.includes('withdrawal') && (m.includes('submitted') || m.includes('requested') || m.includes('pending'))) {
    return 'withdrawal_initiated';
  }
  if ((m.includes('deposit') || m.includes('paystack')) && (m.includes('verified') || m.includes('credited') || m.includes('completed'))) {
    return 'deposit_successful';
  }
  if ((m.includes('deposit') || m.includes('paystack')) && (tone === 'error' || m.includes('failed') || m.includes('could not'))) {
    return 'deposit_failed';
  }
  if ((m.includes('deposit') || m.includes('paystack')) && (m.includes('initialized') || m.includes('redirecting') || m.includes('checkout'))) {
    return 'deposit_initiated';
  }
  if (m.includes('coin purchase') && tone === 'success') {
    return 'coin_purchase_successful';
  }
  if (m.includes('coin purchase') && tone === 'error') {
    return 'coin_purchase_failed';
  }
  if (m.includes('unlocked!') || (m.includes('km coins') && m.includes('charged'))) {
    return 'payment_confirmation';
  }

  // Category C: Music & Video Activities
  if ((m.includes('approved by admin') || m.includes('repair media approved') || m.includes('lyrics approved')) && tone === 'success') {
    return 'music_approved_by_admin';
  }
  if ((m.includes('was rejected') || m.includes('declined:') || m.includes('lyrics rejected')) && (tone === 'warning' || tone === 'error')) {
    return 'music_rejected_by_admin';
  }
  if (m.includes('video') && (m.includes('published') || m.includes('permanently saved'))) {
    return 'video_upload_successful';
  }
  if (m.includes('video') && m.includes('upload') && tone === 'error') {
    return 'video_upload_failed';
  }
  if (m.includes('video') && m.includes('uploading')) {
    return 'video_upload_initiated';
  }
  if ((m.includes('published & permanently') || m.includes('published live')) && tone === 'success') {
    return 'music_upload_successful';
  }
  if ((m.includes('could not publish') || m.includes('insufficient_upload_fee') || (m.includes('upload') && tone === 'error'))) {
    return 'music_upload_failed';
  }
  if (m.includes('uploading') && (m.includes('mp3') || m.includes('audio') || m.includes('track'))) {
    return 'music_upload_initiated';
  }
  if (m.includes('style repaired') || m.includes('permanent cloud media saved')) {
    return 'music_processing_completed';
  }

  // Category F: Security & Administration
  if (m.includes('welcome back') || m.includes('signed in') || m.includes('account created')) {
    return 'new_login_detected';
  }
  if (m.includes('suspended') || m.includes('banned')) {
    return 'account_suspended';
  }
  if (m.includes('restricted') || m.includes('temporarily paused')) {
    return 'account_temporarily_restricted';
  }
  if (m.includes('suspicious') || m.includes('unusual')) {
    return 'suspicious_activity_detected';
  }
  if (m.includes('broadcast push notification') || m.includes('announcement')) {
    return 'admin_announcement';
  }
  if (m.includes('admin notice') || m.includes('removed from') || m.includes('microphone was muted by') || m.includes('session was disconnected by')) {
    return 'important_admin_action';
  }

  return null;
}

const recentToastDedupeMap = new Map<string, number>();
const DEDUPE_WINDOW_MS = 3200;

export interface ToastEvaluationResult {
  allowed: boolean;
  activityKey: ToastActivityKey | null;
  priority: ToastPopupPriority;
  durationMs: number;
  targetPage?: ActivePageView;
  targetTrackId?: string;
}

export function evaluateToastPopupGate(
  settings: ToastPopupSettings,
  cleanMessage: string,
  tone: 'success' | 'warning' | 'error' | 'info',
  options?: PushToastOptions
): ToastEvaluationResult {
  const resolvedKey = options?.activityKey || classifyToastActivityKey(cleanMessage, tone);
  const meta = resolvedKey
    ? TOAST_ACTIVITY_CATALOG.find((item) => item.key === resolvedKey)
    : undefined;

  if (!options?.bypassAdminGate) {
    if (resolvedKey) {
      const isEnabled = settings.activities[resolvedKey];
      if (!isEnabled) {
        return {
          allowed: false,
          activityKey: resolvedKey,
          priority: settings.defaultPriority,
          durationMs: settings.durationSec * 1000,
        };
      }
    } else {
      // If Admin clicked "Disable All" (every single activity is OFF), suppress unclassified routine popups too
      const anyEnabled = ALL_TOAST_ACTIVITY_KEYS.some((k) => Boolean(settings.activities[k]));
      if (!anyEnabled) {
        return {
          allowed: false,
          activityKey: null,
          priority: settings.defaultPriority,
          durationMs: settings.durationSec * 1000,
        };
      }
    }

    // Deduplicate identical popups within a short window to prevent stacking spam
    const signature =
      options?.dedupeKey || `${resolvedKey || 'generic'}::${tone}::${cleanMessage.toLowerCase()}`;
    const now = Date.now();
    const prevShownAt = recentToastDedupeMap.get(signature) || 0;
    if (now - prevShownAt < DEDUPE_WINDOW_MS) {
      return {
        allowed: false,
        activityKey: resolvedKey,
        priority: settings.defaultPriority,
        durationMs: settings.durationSec * 1000,
      };
    }
    recentToastDedupeMap.set(signature, now);

    // Keep dedupe cache bounded
    if (recentToastDedupeMap.size > 150) {
      for (const [k, ts] of recentToastDedupeMap.entries()) {
        if (now - ts > DEDUPE_WINDOW_MS * 3) {
          recentToastDedupeMap.delete(k);
        }
      }
    }
  }

  const priority: ToastPopupPriority =
    options?.priority || meta?.defaultPriority || settings.defaultPriority;

  return {
    allowed: true,
    activityKey: resolvedKey,
    priority,
    durationMs: Math.max(2000, Number(settings.durationSec || 5) * 1000),
    targetPage: options?.targetPage || meta?.defaultTargetPage,
    targetTrackId: options?.targetTrackId,
  };
}

let sharedAudioCtx: AudioContext | null = null;

export function playToastPopupSound(
  priority: ToastPopupPriority,
  tone: 'success' | 'warning' | 'error' | 'info'
): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();

    const baseFreq =
      priority === 'critical' || tone === 'error'
        ? 440
        : tone === 'success'
        ? 587.33
        : 523.25;
    const secondFreq =
      priority === 'critical' || tone === 'error'
        ? 349.23
        : tone === 'success'
        ? 783.99
        : 659.25;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(secondFreq, now + 0.09);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch {
    // Ignore Web Audio autoplay restrictions silently
  }
}

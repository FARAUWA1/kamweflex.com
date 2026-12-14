import {
  AdminAlert,
  AdminSectionTab,
  AuditLogEntry,
  CoinEconomySettings,
  DirectMessage,
  MasterControls,
  ThemeSettings,
  Track,
  TransactionRecord,
  UserPublicProfile,
  VerificationRequest,
} from '../types';

/**
 * Creates rich, high-resolution SVG concert & studio cover artwork data URLs
 * so zero fragile external image hosts are ever used.
 */
function buildCoverArtwork(
  title: string,
  subtitle: string,
  c1: string,
  c2: string,
  accent: string,
  motif: 'stage' | 'crowd' | 'studio' | 'dj' | 'neon' | 'mic' | 'flute'
): string {
  const safeTitle = title.replace(/&/g, '&amp;').slice(0, 26);
  const safeSub = subtitle.replace(/&/g, '&amp;').slice(0, 28);

  const motifSvg: Record<typeof motif, string> = {
    stage: `<circle cx="200" cy="150" r="110" fill="${accent}" opacity="0.22"/><path d="M130 340 L175 215 L205 150 L225 220 L265 340 Z" fill="#09090b" opacity="0.88"/><circle cx="202" cy="135" r="22" fill="#09090b"/>`,
    crowd: `<circle cx="90" cy="95" r="75" fill="${accent}" opacity="0.32"/><circle cx="310" cy="110" r="85" fill="#22d3ee" opacity="0.28"/><path d="M0 290 Q100 245 200 285 T400 275 L400 400 L0 400 Z" fill="#050507" opacity="0.9"/>`,
    studio: `<rect x="48" y="75" width="304" height="175" rx="18" fill="#18181b" stroke="${accent}" stroke-width="3" opacity="0.85"/><circle cx="120" cy="162" r="38" fill="${accent}" opacity="0.35"/><circle cx="280" cy="162" r="38" fill="${accent}" opacity="0.35"/><rect x="172" y="128" width="56" height="68" rx="8" fill="#06b6d4" opacity="0.45"/>`,
    dj: `<circle cx="200" cy="195" r="96" fill="#09090b" stroke="${accent}" stroke-width="5"/><circle cx="200" cy="195" r="34" fill="${accent}" opacity="0.8"/><circle cx="200" cy="195" r="10" fill="#09090b"/>`,
    neon: `<rect x="44" y="88" width="312" height="150" rx="16" fill="none" stroke="${accent}" stroke-width="4" opacity="0.85"/><path d="M80 165 Q140 115 200 165 T320 165" fill="none" stroke="#fde047" stroke-width="4"/>`,
    mic: `<rect x="166" y="78" width="68" height="118" rx="34" fill="#d4d4d8" stroke="${accent}" stroke-width="4"/><line x1="168" y1="110" x2="232" y2="110" stroke="#18181b" stroke-width="5"/><line x1="168" y1="132" x2="232" y2="132" stroke="#18181b" stroke-width="5"/><line x1="200" y1="196" x2="200" y2="310" stroke="#a1a1aa" stroke-width="10"/>`,
    flute: `<circle cx="200" cy="155" r="95" fill="${accent}" opacity="0.25"/><path d="M85 235 L315 115" stroke="#fbbf24" stroke-width="14" stroke-linecap="round"/><circle cx="145" cy="204" r="4" fill="#18181b"/><circle cx="185" cy="183" r="4" fill="#18181b"/><circle cx="225" cy="162" r="4" fill="#18181b"/>`,
  };

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="38%" r="58%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.42"/>
        <stop offset="100%" stop-color="${c2}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="400" height="400" fill="url(#bg)"/>
    <rect width="400" height="400" fill="url(#glow)"/>
    ${motifSvg[motif]}
    <rect x="0" y="278" width="400" height="122" fill="rgba(9,9,11,0.72)"/>
    <text x="26" y="328" fill="#ffffff" font-family="Outfit, sans-serif" font-weight="700" font-size="21">${safeTitle}</text>
    <text x="26" y="356" fill="${accent}" font-family="Plus Jakarta Sans, sans-serif" font-weight="600" font-size="14">${safeSub}</text>
    <text x="26" y="380" fill="#a1a1aa" font-family="JetBrains Mono, monospace" font-size="11">KAMWEFLEX.COM • 320KBPS MASTER</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const MUSIC_STYLES_LIST = [
  { id: 'All', label: 'All', icon: '🎵' },
  { id: 'Hit Music', label: 'Hit Music', icon: '🔥' },
  { id: 'Afrobeats', label: 'Afrobeats', icon: '🥁' },
  { id: 'Afro-Pop', label: 'Afro-Pop', icon: '✨' },
  { id: 'Afro-Soul', label: 'Afro-Soul', icon: '🌿' },
  { id: 'Amapiano', label: 'Amapiano', icon: '🇿🇦' },
  { id: 'Gospel', label: 'Gospel', icon: '🙏' },
  { id: 'Traditional Music', label: 'Traditional Music', icon: '🪕' },
  { id: 'Michika Traditional Music', label: 'Michika Traditional Music', icon: '🏆' },
  { id: 'Hausa Traditional', label: 'Hausa Traditional', icon: '🪘' },
  { id: 'Igbo Traditional', label: 'Igbo Traditional', icon: '🪇' },
  { id: 'Yoruba Traditional', label: 'Yoruba Traditional', icon: '🥁' },
  { id: 'Kanuri Traditional', label: 'Kanuri Traditional', icon: '🪘' },
  { id: 'Tiv Traditional', label: 'Tiv Traditional', icon: '🪇' },
  { id: 'Nupe Traditional', label: 'Nupe Traditional', icon: '🪘' },
  { id: 'Idoma Traditional', label: 'Idoma Traditional', icon: '🥁' },
  { id: 'Efik/Ibibio Traditional', label: 'Efik/Ibibio Traditional', icon: '🪇' },
  { id: 'Gbagyi Traditional', label: 'Gbagyi Traditional', icon: '🪘' },
  { id: 'Fulani Traditional', label: 'Fulani Traditional', icon: '🪇' },
  { id: 'Highlife', label: 'Highlife', icon: '🎺' },
  { id: 'Fuji', label: 'Fuji', icon: '🥁' },
  { id: 'Juju', label: 'Juju', icon: '🎸' },
  { id: 'Apala', label: 'Apala', icon: '🎻' },
  { id: 'Hip-Hop', label: 'Hip-Hop', icon: '🎤' },
  { id: 'Street Hop', label: 'Street Hop', icon: '⚡' },
  { id: 'Drill', label: 'Drill', icon: '🔊' },
  { id: 'Trap', label: 'Trap', icon: '🎧' },
  { id: 'R&B / Soul', label: 'R&B / Soul', icon: '🎷' },
  { id: 'Reggae / Dancehall', label: 'Reggae / Dancehall', icon: '🌴' },
  { id: 'Jazz', label: 'Jazz', icon: '🎺' },
  { id: 'Acoustic', label: 'Acoustic', icon: '🎸' },
  { id: 'Electronic / EDM', label: 'Electronic / EDM', icon: '🎛️' },
  { id: 'Spoken Word', label: 'Spoken Word', icon: '🎙️' },
  { id: 'DJ Mixtapes', label: 'DJ Mixtapes', icon: '🎧' },
  { id: 'Instrumentals & Beats', label: 'Instrumentals & Beats', icon: '🎹' },
];

export const UPLOADABLE_MUSIC_STYLES_LIST = MUSIC_STYLES_LIST.filter(
  (s) => s.id !== 'All' && s.id !== 'Hit Music' && s.id !== 'Naija Hits'
);

export const DEFAULT_MASTER_CONTROLS: MasterControls = {
  allowArtistMusicUpload: true,
  allowArtistPaystackDeposit: true,
  allowArtistProfileEditing: true,
  allowArtistDirectMessaging: true,
  allowArtistBankWithdrawals: true,
  allowArtistSupportRequests: true,
  allowFreeGuestDownload: true,
  androidApkUrl: '/kamweflex.apk',
  androidApkVersion: '2.5.5',
};

export const COUNTRIES_LIST: string[] = [
  'Nigeria',
  'Ghana',
  'South Africa',
  'Kenya',
  'Cameroon',
  'United Kingdom',
  'United States',
  'Canada',
  'Afghanistan',
  'Algeria',
  'Angola',
  'Argentina',
  'Australia',
  'Austria',
  'Belgium',
  'Benin',
  'Botswana',
  'Brazil',
  'Burkina Faso',
  'Burundi',
  'Cabo Verde',
  'Central African Republic',
  'Chad',
  'Chile',
  'China',
  'Colombia',
  'Comoros',
  'Congo (Brazzaville)',
  'Congo (DRC)',
  "Cote d'Ivoire",
  'Denmark',
  'Djibouti',
  'Egypt',
  'Equatorial Guinea',
  'Eritrea',
  'Eswatini',
  'Ethiopia',
  'Finland',
  'France',
  'Gabon',
  'Gambia',
  'Germany',
  'Greece',
  'Guinea',
  'Guinea-Bissau',
  'India',
  'Indonesia',
  'Ireland',
  'Italy',
  'Jamaica',
  'Japan',
  'Lesotho',
  'Liberia',
  'Libya',
  'Madagascar',
  'Malawi',
  'Malaysia',
  'Mali',
  'Mauritania',
  'Mauritius',
  'Mexico',
  'Morocco',
  'Mozambique',
  'Namibia',
  'Netherlands',
  'New Zealand',
  'Niger',
  'Norway',
  'Pakistan',
  'Philippines',
  'Poland',
  'Portugal',
  'Qatar',
  'Rwanda',
  'Sao Tome and Principe',
  'Saudi Arabia',
  'Senegal',
  'Seychelles',
  'Sierra Leone',
  'Singapore',
  'Somalia',
  'South Korea',
  'South Sudan',
  'Spain',
  'Sudan',
  'Sweden',
  'Switzerland',
  'Tanzania',
  'Togo',
  'Trinidad and Tobago',
  'Tunisia',
  'Turkey',
  'Uganda',
  'United Arab Emirates',
  'Zambia',
  'Zimbabwe',
];

export const DEFAULT_COIN_ECONOMY_SETTINGS: CoinEconomySettings = {
  nairaPerCoin: 1,
  coinUnitAmount: 1,
  nairaUnitAmount: 1,
  freeUploadMode: 'free',
  standardUploadFeeCoins: 200,
  standardVideoUploadFeeCoins: 300,
  freeStreamArtistEarnCoins: 1,
  freeVideoStreamArtistEarnCoins: 2,
  premiumUploadFeeCoins: 2000,
  premiumVideoUploadFeeCoins: 2500,
  premiumStreamTotalCoins: 50,
  premiumStreamArtistShareCoins: 20,
  premiumVideoStreamTotalCoins: 60,
  premiumVideoStreamArtistShareCoins: 25,
  downloadChargeCoins: 100,
  downloadArtistShareCoins: 40,
  videoDownloadChargeCoins: 150,
  videoDownloadArtistShareCoins: 60,
  minWithdrawalCoins: 100,
  minSyncGiftCoins: 1,
  liveGiftCommissionPercent: 15,
};

export const DEFAULT_THEME_SETTINGS: ThemeSettings = {
  colorMode: 'dark',
  autoScheduleEnabled: false,
  presetName: 'Spotify Obsidian — Default',
  primaryAccent: '#1DB954',
  secondaryAccent: '#1ED760',
  highlightAccent: '#FFD000',
  warmAccent: '#FFA42B',
  customBgColor: '',
  curatedBgPalette: 'spotify_obsidian',
  darkBgColor: '#121212',
  darkCardSurface: '#181818',
  lightBgColor: '#F5F6F5',
  lightCardSurface: '#FFFFFF',
  borderColor: '#282828',
  mutedSurface: '#242424',
  buttonCornerRadius: 'rounded-full',
  buttonVisualStyle: 'solid',
  buttonFontWeight: '700',
  brandTitle: 'Kamweflex',
  brandTagline: 'Stream · Download · Enjoy',
  logoDisplayText: 'Kamweflex',
  logoQualityBadge: '320kbps',
  heroBannerHeading: 'Welcome to Kamweflex',
  heroBannerSubtitle:
    'Stream, download 320kbps MP3s, watch HD music videos, and join live creator broadcasts.',
  announcementText:
    'Download Naija & African MP3s (320kbps) & HD Videos • Live Broadcasts & Official Releases • Stream & Download Free on KAMWEFLEX.COM',
  announcementEnabled: true,
  announcementSpeed: 'normal',
  announcementTheme: 'emerald',
  cardCornerRadius: 'rounded-2xl',
  heroBannerStyle: 'vibrant_glow',
  musicPlayerStyle: 'bottom_docked',
  primaryFontFamily: 'Plus Jakarta Sans',
  globalTextScale: 'normal',
  playerAppearanceTheme: 'glass_dark',
  playerGlowIntensity: 'subtle',
  songCardStyle: 'elevated',
  badgeStyle: 'clean_text',
  heroCtaLabel: 'Explore & Stream',
  ambientRadialGlow: true,
  geometricPatternOverlay: 'none',
  footerStyle: 'deep_onyx',
  michikaHeritageBadge: true,
  customFooterTagline:
    'Empowering African Musicians & Michika Cultural Sound • High Fidelity MP3 Server',
  customCssRules: '',
};

/**
 * Production Data Guarantee:
 * Demonstration and seeded placeholder content is permanently removed for production readiness.
 * Only genuine user-uploaded audio songs, music videos, artist profiles, and legitimate
 * records are loaded from Cloud Firestore.
 */
export const SEEDED_TRACKS: Track[] = [];
export const SEEDED_USERS: UserPublicProfile[] = [];
export const SEEDED_ALERTS: AdminAlert[] = [];
export const SEEDED_TRANSACTIONS: TransactionRecord[] = [];
export const SEEDED_VERIFICATIONS: VerificationRequest[] = [];
export const SEEDED_MESSAGES: DirectMessage[] = [];
export const SEEDED_AUDIT_LOGS: AuditLogEntry[] = [];

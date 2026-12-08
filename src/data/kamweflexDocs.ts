import {
  DocAiScreenshotRef,
  DocAiSourceRef,
  DocArticleRecord,
  UserRole,
} from '../types.js';

export type DocViewerRole = 'visitor' | UserRole;

export const DOC_CATEGORIES = [
  'Getting Started',
  'Listening & Playback',
  'Creator Studio & Uploads',
  'KM Coins & Payments',
  'Karaoke & Lyrics Sync',
  'Community & Live Sync',
  'Account & Support',
  'Administration',
] as const;

export const KAMWEFLEX_DOCS: DocArticleRecord[] = [
  {
    id: 'getting-started',
    slug: 'getting-started',
    order: 1,
    category: 'Getting Started',
    title: 'Getting Started with Kamweflex',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Overview of Kamweflex.com — Nigeria and Africa’s 320kbps music streaming, HD music video, Live Synchronization Room, Karaoke Studio, Spotify Hub, and K M Coin creator platform founded by Farauwa Zira Chipa.',
    whatItDoes:
      'Introduces the main navigation areas (Music Home, Videos, Live Sync Room, Spotify Hub, Social Feed, Help & Documentation), List vs. Grid views, dynamic genre/style rows, and the AI Guide button.',
    whoCanAccess: 'All visitors, listeners, verified artists, and administrators.',
    locationInUi: 'Homepage Header (`Music | Videos | Live Sync | Spotify`), `Menu` drawer, Styles ticker bar, and Footer.',
    steps: [
      {
        stepNumber: 1,
        title: 'Explore the Main Navigation Strip',
        instruction:
          'Use the top navigation strip to switch between Music, Videos, Live Sync, and Spotify Hub on desktop or mobile.',
        clickTarget: 'Header Navigation Bar (`Music`, `Videos`, `Live Sync`, `Spotify`)',
        expectedOutcome: 'Switches instantly to the selected hub without losing active audio playback.',
        behindTheScenes: 'State switches cleanly inside the single-page shell while keeping the persistent audio queue mounted.',
      },
      {
        stepNumber: 2,
        title: 'Browse Styles & Top 5 Pulse Releases',
        instruction:
          'Scroll the horizontal STYLES bar or tap a genre heading on the homepage. Empty styles are hidden automatically so you only see genres with live releases.',
        clickTarget: 'STYLES Bar (`Hit Music`, `Afrobeats`, `Gospel`, `Michika Traditional Music`, etc.)',
        expectedOutcome: 'Opens the dedicated ranked Style Page or filters matching releases immediately.',
      },
      {
        stepNumber: 3,
        title: 'Switch Between List View & Grid View or Open a Track',
        instruction:
          'Use the List / Grid view toggle above the releases feed, or tap any track card to open large album artwork, lyrics, stream/download controls, and playback.',
        clickTarget: 'Track Card or `List / Grid` Switcher',
        expectedOutcome: 'Plays the track in the bottom/expandable player or reveals full release details.',
      },
      {
        stepNumber: 4,
        title: 'Use Instant Search or Open Help & AI Guide',
        instruction:
          'Type any artist, track title, or genre into the Search bar for debounced live suggestions, or click the floating Kamweflex AI button / Footer Help & Documentation link anytime.',
        clickTarget: 'Top Search Bar or Floating AI Guide Button',
        expectedOutcome: 'Displays ranked artist, song/video, and genre suggestions or opens interactive help.',
      },
    ],
    behindTheScenes: {
      services: ['Kamweflex Web App', 'Offline Local Catalog Cache', 'Service Worker'],
      collections: ['Public Release Catalog', 'Platform Theme & Controls'],
      permissions: 'Public read access for published releases; signing in unlocks wallets, playlists, social interactions, and artist tools.',
    },
    troubleshooting: [
      {
        id: 'gs-1',
        symptom: 'A music style does not appear in the STYLES bar.',
        cause: 'Kamweflex automatically hides empty style sections until at least one approved track or video exists for that genre.',
        fixSteps: [
          'Search for the artist or song title directly in the top Search bar.',
          'Once an approved release is published under that genre, its section appears automatically.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Who founded and owns Kamweflex?',
        answer: 'Farauwa Zira Chipa is the co-founder, CEO, and owner of Kamweflex.',
      },
      {
        question: 'Can I browse Kamweflex without signing in?',
        answer: 'Yes. Visitors can browse releases, stream free tracks, view the Help Centre, and use the AI Guide immediately.',
      },
    ],
    screenshots: [
      {
        id: 'shot-home-desktop',
        src: '/images/docs/doc-home-desktop.png',
        alt: 'Kamweflex desktop homepage showing header navigation, STYLES bar, Search bar, Pulse Top 5, and List View releases.',
        caption: 'Desktop Homepage Layout — Navigation tabs (1), STYLES ticker & search (2), Pulse Hot Releases (3), and Track Cards / AI Guide (4).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Primary Hubs & Menu', detail: 'Switch between Music, Videos, Live Sync, Spotify, Menu, and Sign In / Profile.' },
          { num: 2, title: 'STYLES & Live Search', detail: 'Auto-populated genre buttons and instant debounced track/artist search.' },
          { num: 3, title: 'Pulse Top 5 & Featured Banner', detail: 'Highlights trending African & Naija releases with one-tap Play.' },
          { num: 4, title: 'Floating Theme & AI Guide', detail: 'Switch Light/Dark theme or launch the Kamweflex AI Assistant.' },
        ],
      },
      {
        id: 'shot-home-mobile',
        src: '/images/docs/doc-home-mobile.png',
        alt: 'Kamweflex mobile viewport showing responsive header, scrollable channel chips, styles strip, and card list.',
        caption: 'Mobile Layout — Compact channel strip, thumb-friendly search, and responsive player controls.',
        viewport: 'mobile',
        callouts: [
          { num: 1, title: 'Compact Header & Profile Avatar', detail: 'Includes unread badge count on Profile icon when signed in.' },
          { num: 2, title: 'Scrollable Channel Bar', detail: 'Swipe between Music, Videos, Live Sync, and Spotify cleanly on small screens.' },
          { num: 3, title: 'Mobile Track Actions', detail: 'Tap card for artwork/lyrics, Play, or Download.' },
        ],
      },
    ],
    relatedSlugs: ['account-signup-login', 'user-dashboard-guide', 'streaming-downloading'],
    keywords: ['getting started', 'overview', 'home', 'styles', 'pulse', 'founder', 'farauwa zira chipa', 'list view', 'grid view'],
  },

  {
    id: 'account-signup-login',
    slug: 'account-signup-login',
    order: 2,
    category: 'Getting Started',
    title: 'Creating an Account and Logging In',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Step-by-step guide to creating a new Kamweflex listener account or signing in with Email/Password or Google.',
    whatItDoes:
      'Authenticates users securely, initializes a Music Listener profile with country and preferred genre, and activates KFX Wallet, Favorites, Playlists, Social Feed, and Notifications.',
    whoCanAccess: 'Any unauthenticated visitor.',
    locationInUi: 'Top-right `Sign In` button, Menu Drawer -> `Sign In / Create Account`, or Footer -> `Sign In / Create Account`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Open the Authentication Modal',
        instruction: 'Click the amber `Sign In` button in the top-right header (or open Menu -> Sign In / Create Account).',
        clickTarget: 'Header `Sign In` Button',
        expectedOutcome: 'Opens the Kamweflex Sign In / Create Account dialog.',
      },
      {
        stepNumber: 2,
        title: 'Choose Sign In or Create Account',
        instruction:
          'Select the `Create Account` tab for new registration or stay on `Sign In` if you already registered. You can also click `Continue with Google` for one-tap federated sign-in.',
        clickTarget: '`Sign In` / `Create Account` Segmented Switch',
        expectedOutcome: 'Switches form fields between login and new account registration.',
      },
      {
        stepNumber: 3,
        title: 'Complete Registration Details',
        instruction:
          'Enter your Display Name, Email address, Password (minimum 6 characters), Country from the dropdown, and Primary Music Genre, then click Create Account.',
        clickTarget: '`Create Account` Submit Button',
        expectedOutcome: 'Creates your Music Listener profile with 0 K M Coins ready and signs you in automatically.',
        behindTheScenes: 'Creates the user authentication record plus isolated public profile and private contact/banking records.',
      },
      {
        stepNumber: 4,
        title: 'Password Recovery (If Needed)',
        instruction: 'On the Sign In tab, click `Forgot password?`, enter your account email, and submit to receive a reset link.',
        clickTarget: '`Forgot password?` Link',
        expectedOutcome: 'Dispatches a password reset email to your registered inbox.',
      },
    ],
    behindTheScenes: {
      services: ['Kamweflex Account Auth', 'Kamweflex Cloud Database'],
      collections: ['Public User Profiles', 'Isolated Private Account Info'],
      permissions: 'New signups start strictly as `listener` with active status; role elevation happens only via verified workflows.',
    },
    troubleshooting: [
      {
        id: 'auth-1',
        symptom: 'Google Sign-In popup is blocked by the browser.',
        cause: 'Embedded browsers or strict popup blockers prevent third-party OAuth windows.',
        fixSteps: [
          'Allow popups for kamweflex.com in browser site settings and retry.',
          'Alternatively, register or sign in using Email and Password.',
        ],
      },
      {
        id: 'auth-2',
        symptom: 'Error stating email already in use or invalid credentials.',
        cause: 'An account already exists with that email or password casing differs.',
        fixSteps: [
          'Switch to the Sign In tab and use Forgot Password if you do not remember your password.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Can I sign up directly as an Artist?',
        answer:
          'All new accounts register first as Music Listeners. Once signed in, open My Account Profile to submit an Artist Activation Request.',
      },
    ],
    screenshots: [
      {
        id: 'shot-auth-signup',
        src: '/images/docs/doc-auth-signup.png',
        alt: 'Kamweflex Sign In and Create Account modal showing email/password inputs, country selector, and Google sign-in button.',
        caption: 'Account Authentication Modal — Tab Switch (1), Credentials & Country (2), Google One-Tap (3), and Inline Help Link (4).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Sign In / Create Account Switch', detail: 'Toggle cleanly between login and new listener registration.' },
          { num: 2, title: 'Email, Password & Country', detail: 'Select your country from the dropdown and set at least 6 password characters.' },
          { num: 3, title: 'Continue with Google', detail: 'Instant popup login using your existing Google account.' },
          { num: 4, title: 'Forgot Password & Help Link', detail: 'Reset credentials or open the Account Guide directly.' },
        ],
      },
    ],
    relatedSlugs: ['getting-started', 'user-dashboard-guide', 'artist-dashboard-guide'],
    keywords: ['sign up', 'login', 'sign in', 'create account', 'register', 'password reset', 'google login'],
  },

  {
    id: 'user-dashboard-guide',
    slug: 'user-dashboard-guide',
    order: 3,
    category: 'Listening & Playback',
    title: 'User Dashboard & Listener Hub Guide',
    audience: 'listener',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Navigate your Listener Profile hub, favorites, personal playlists, KFX Wallet balance, unread alerts, and creator activation application.',
    whatItDoes:
      'Centralizes listener account controls: profile photo/bio editing, K M Coin balance summary, notification inbox, direct support messages, security settings, and artist upgrade.',
    whoCanAccess: 'Signed-in listeners, artists, and administrators.',
    locationInUi: 'Top-right Circular Avatar Button -> `My Account Profile` modal, plus Music Player Playlists tab.',
    steps: [
      {
        stepNumber: 1,
        title: 'Open Your Profile Hub',
        instruction:
          'Click your profile avatar in the top-right header (red badge shows combined unread notifications and messages) or select `My Profile` inside Menu.',
        clickTarget: 'Header Top-Right Avatar Button',
        expectedOutcome: 'Opens the organized Account & Profile Hub modal.',
      },
      {
        stepNumber: 2,
        title: 'Check KFX Wallet & Quick Balances',
        instruction:
          'View your current K M Coin balance and Naira equivalent inside the wallet summary bar, or click `Open KFX Wallet` for deposits, payouts, and receipts.',
        clickTarget: '`Open KFX Wallet` Button',
        expectedOutcome: 'Opens the full interactive KFX Wallet panel.',
      },
      {
        stepNumber: 3,
        title: 'Manage Favorites & Personal Playlists',
        instruction:
          'Tap the Heart icon on any track card to save Favorites. Inside the Music Player drawer, create custom playlists and add/remove songs in one tap.',
        clickTarget: 'Track Card Heart Icon / Music Player -> `Playlists`',
        expectedOutcome: 'Syncs favorite tracks and custom playlists to your account across devices.',
      },
      {
        stepNumber: 4,
        title: 'Apply to Become a Verified Artist (Optional)',
        instruction:
          'In My Account Profile, locate the Artist Verification section, fill in Stage Name, Legal Name, Country, and Genre, and submit for approval.',
        clickTarget: '`Request Artist Verification` Button',
        expectedOutcome: 'Submits your creator application and unlocks Artist Dashboard once approved.',
      },
    ],
    behindTheScenes: {
      services: ['Real-Time Profile Sync', 'Playlist & Favorites Storage'],
      collections: ['User Profiles', 'User Favorites', 'User Playlists'],
      permissions: 'Strict per-user ownership ensures only you can modify your favorites, playlists, and private profile details.',
    },
    troubleshooting: [
      {
        id: 'ud-1',
        symptom: 'Favorites or playlists disappear after signing out.',
        cause: 'Favorites and playlists sync to your signed-in account and require active authentication.',
        fixSteps: ['Sign back into the same email or Google account to restore saved playlists and favorites.'],
      },
    ],
    faqs: [
      {
        question: 'Can listeners gift K M Coins or join Live Sync Rooms?',
        answer: 'Yes. Signed-in listeners can fund their KFX Wallet via Paystack, join Live Sync Rooms, and tip artists or friends.',
      },
    ],
    screenshots: [
      {
        id: 'shot-user-profile',
        src: '/images/docs/doc-user-profile.png',
        alt: 'Kamweflex Account and Profile Hub showing KFX Wallet card, notification preferences, security tools, and artist activation request.',
        caption: 'Account & Profile Hub — Profile Header (1), KFX Wallet Summary (2), Notification Center (3), and Artist Activation / Security (4).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Avatar, Role & Edit Profile', detail: 'Shows Listener or Verified Artist status and avatar upload trigger.' },
          { num: 2, title: 'KFX Wallet Strip', detail: 'Displays live K M Coin balance and quick Wallet modal launch.' },
          { num: 3, title: 'Notifications & Messages', detail: 'Read alerts, toggle push categories, or clear selected items.' },
          { num: 4, title: 'Artist Activation & Security', detail: 'Apply to upload music or update account password.' },
        ],
      },
    ],
    relatedSlugs: ['account-signup-login', 'coins-and-wallet', 'artist-dashboard-guide'],
    keywords: ['user dashboard', 'listener', 'profile', 'favorites', 'playlists', 'unread badge'],
  },

  {
    id: 'artist-dashboard-guide',
    slug: 'artist-dashboard-guide',
    order: 4,
    category: 'Creator Studio & Uploads',
    title: 'Artist Dashboard Guide',
    audience: 'artist',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Complete guide to the Artist Dashboard tabs: Analytics, My Songs & Videos, Karaoke Lyrics Studio, Upload Track, KFX Wallet & Paystack, Messages, and Edit Profile.',
    whatItDoes:
      'Provides verified creators and artists with a 7-tab workspace to inspect streams, downloads, and private K M Coin royalties, upload releases, repair wrong styles or broken media, sync karaoke lyrics, message support, and withdraw earnings.',
    whoCanAccess: 'Verified Artists (and Admins inspecting artist metrics). Listeners can preview activation prompts.',
    locationInUi: '`Menu` -> `Artist Dashboard` or Footer -> `My Artist Hub & Royalties`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Open the Artist Dashboard',
        instruction: 'Open the top-right `Menu` drawer and click the cyan `Artist Dashboard` button (or click `My Artist Hub & Royalties` in the footer).',
        clickTarget: '`Artist Dashboard` Button',
        expectedOutcome: 'Loads the Artist Workspace with 7 navigation tabs.',
      },
      {
        stepNumber: 2,
        title: 'Monitor Analytics & Private Track Earnings',
        instruction:
          'Stay on the `Analytics` tab to inspect total streams, total downloads, withdrawable vs. non-withdrawable K M Coins, and top-performing songs or videos.',
        clickTarget: '`Analytics` Tab',
        expectedOutcome: 'Displays real-time charts and creator earnings visible only to you.',
      },
      {
        stepNumber: 3,
        title: 'Manage Releases, Repair Style & Open Karaoke Studio',
        instruction:
          'Switch to `My Songs` to review approval status (`approved`, `pending`, `rejected`), click `Repair Style` to fix a wrong genre, submit a `Repair Media` request, or launch `Karaoke Studio` for any track.',
        clickTarget: '`My Songs` Tab -> Track Action Buttons',
        expectedOutcome: 'Updates genre immediately (`Repair Style`) or opens media replacement / karaoke sync.',
      },
      {
        stepNumber: 4,
        title: 'Withdraw Royalties or Message Support',
        instruction:
          'Use `Wallet & Paystack` to deposit coins or request NGN bank payouts, and `Messages & Notices` for direct support communication.',
        clickTarget: '`Wallet & Paystack` or `Messages & Notices` Tab',
        expectedOutcome: 'Processes wallet transactions or sends real-time messages to platform support.',
      },
    ],
    behindTheScenes: {
      services: ['Real-Time Release Sync', 'KM Coin Royalty Ledger', 'Direct Messaging'],
      collections: ['Catalog Tracks', 'Transactions', 'Direct Messages'],
      permissions: 'Only the owning artist account (or authorized admins) can view private per-track K M Coin earnings and submit edits.',
    },
    troubleshooting: [
      {
        id: 'ad-1',
        symptom: 'Upload button is disabled inside Artist Dashboard.',
        cause: 'Either artist verification is still pending/revoked or platform upload toggle was paused.',
        fixSteps: [
          'Check your verification badge status inside Edit Profile or Account Profile.',
          'Send a message inside `Messages & Notices` if your activation is still pending.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Can listeners see how many K M Coins each of my songs earned?',
        answer: 'No. Individual track coin earnings are private inside your Artist Dashboard Analytics and Wallet ledger.',
      },
    ],
    screenshots: [
      {
        id: 'shot-artist-dashboard',
        src: '/images/docs/doc-artist-dashboard.png',
        alt: 'Kamweflex Artist Dashboard displaying analytics KPIs, 7 navigation tabs, My Releases list, Repair Style, and Karaoke Studio buttons.',
        caption: 'Artist Dashboard — 7 Workspace Tabs (1), Private Analytics & Royalties (2), Release Actions & Repair Style (3), and Upload / Karaoke Shortcuts (4).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: '7 Artist Tabs', detail: 'Switch across Analytics, My Songs, Karaoke Studio, Upload, Wallet, Messages, and Profile.' },
          { num: 2, title: 'Private Creator Metrics', detail: 'View total streams, downloads, and private K M Coin royalties per release.' },
          { num: 3, title: 'Repair Style & Repair Media', detail: 'Fix an accidental wrong genre or replace audio/video/cover files.' },
          { num: 4, title: 'Launch Karaoke Studio', detail: 'Open line/word lyrics sync for any of your uploaded songs.' },
        ],
      },
    ],
    relatedSlugs: ['uploading-music', 'repair-media-style', 'artist-earnings', 'karaoke-studio-sync'],
    keywords: ['artist dashboard', 'creator', 'analytics', 'my songs', 'royalties', 'repair style'],
  },

  {
    id: 'uploading-music',
    slug: 'uploading-music',
    order: 5,
    category: 'Creator Studio & Uploads',
    title: 'Uploading Music & Videos (Cover Art & Resumable Pipeline)',
    audience: 'artist',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'How to upload MP3, WAV, AAC, FLAC audio tracks and MP4/WebM music videos with high-resolution album artwork using Kamweflex’s two-tier resumable cloud uploader.',
    whatItDoes:
      'Uploads audio/video masters and cover artwork reliably with byte-level progress tracking, stall recovery watchdogs, deterministic duplicate prevention, and embedded ID3 cover-art verification.',
    whoCanAccess: 'Verified Artists (or users granted direct free upload privileges).',
    locationInUi: '`Menu` -> `Upload Music or Video`, Footer -> `Upload Your Music`, or `Artist Dashboard -> Upload Track`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Choose Audio or Video Release & Tier',
        instruction:
          'Open the Upload screen, choose `Audio Track` or `Music Video`, and select either `Standard / Free Release` or `Permanent Premium Release`.',
        clickTarget: 'Media Type Switch (`Audio` / `Video`) & Tier Selector',
        expectedOutcome: 'Shows the applicable K M Coin fee (or Free / 0 Coins if eligible) before uploading.',
      },
      {
        stepNumber: 2,
        title: 'Attach Media File & Album Artwork',
        instruction:
          'Select your song (`MP3, WAV, AAC, M4A, OGG, FLAC`) or video (`MP4, WebM, MOV`) and attach a crisp square cover image (`JPG, PNG, WebP`). Cover art previews immediately before upload.',
        clickTarget: '`Select Audio/Video File` & `Select Cover Image` Pickers',
        expectedOutcome: 'Validates file format and size client-side and renders live cover art preview.',
      },
      {
        stepNumber: 3,
        title: 'Fill Track Metadata & Genre Style',
        instruction:
          'Enter Title, Artist Name, optional Featuring / Producer / Album, Genre/Style, Year, and optional Lyrics or Description.',
        clickTarget: 'Metadata Form Inputs (`Title`, `Style / Genre`, etc.)',
        expectedOutcome: 'Prepares complete release metadata for catalog ranking and search indexing.',
      },
      {
        stepNumber: 4,
        title: 'Monitor Real Resumable Progress & Auto-Retry',
        instruction:
          'Click `Submit Upload` and keep the tab active while live progress tracks cover + media transfer. If the network drops briefly, click `Resume / Retry Upload` without losing progress or duplicating the song.',
        clickTarget: '`Submit Upload` Button -> `UploadProgressPanel`',
        expectedOutcome: 'Writes the catalog release record ONLY after media + cover files complete verification and return valid playback URLs.',
        behindTheScenes:
          'Uses Tier-1 resumable cloud bucket transfer with stall watchdogs (18s initial / 40s mid-stream) and automatic Tier-2 chunked HTTPS fallback (700KB slices) if needed.',
      },
    ],
    behindTheScenes: {
      services: ['Kamweflex Cloud Storage Resumable Uploader', 'Chunked Binary Vault Fallback (/api/media/:mediaId)', 'Cover Art Studio Watermarking & ID3 Tagging'],
      collections: ['Catalog Tracks', 'Cloud Media Manifests & Chunks', 'Transaction Ledger (for paid upload fees)'],
      permissions: 'Upload requires active verified artist status or granted upload permission; coin deduction runs atomically after file upload succeeds.',
    },
    troubleshooting: [
      {
        id: 'up-1',
        symptom: 'Upload progress pauses around 3% or slow mobile networks stall.',
        cause: 'Weak mobile signal or restrictive firewall interrupting direct storage streams.',
        fixSteps: [
          'Wait 15–20 seconds: Kamweflex’s watchdog automatically switches to chunked HTTPS transfer.',
          'Do not close the browser tab; use the Retry button on the Upload Progress Panel to resume safely without creating duplicates.',
        ],
      },
      {
        id: 'up-2',
        symptom: 'Insufficient K M Coins notice when uploading Premium release.',
        cause: 'Wallet balance is below the configured Premium upload fee (default 2,000 K M Coins for music or 2,500 for video, unless you have an Admin-granted Free Premium Slot).',
        fixSteps: ['Open KFX Wallet -> Fund via Paystack, or switch to Standard Free Release if enabled.'],
      },
    ],
    faqs: [
      {
        question: 'Which audio and video file formats are supported?',
        answer: 'Audio: MP3, WAV, AAC, M4A, OGG, FLAC. Video: MP4, WebM, MOV, MKV. Artwork: JPG, PNG, WebP, AVIF.',
      },
      {
        question: 'Are Premium uploads deleted after some time?',
        answer: 'No. Premium releases carry `permanentRetention` and remain permanently on Kamweflex.',
      },
    ],
    screenshots: [
      {
        id: 'shot-upload-music',
        src: '/images/docs/doc-upload-music.png',
        alt: 'Kamweflex Music and Video upload form showing file picker, square cover art preview, genre selector, Free vs Premium toggle, and resumable progress bar.',
        caption: 'Upload Music & Artwork — Tier & Media Type (1), Cover Art & File Pickers (2), Style & Metadata (3), and Live Resumable Progress (4).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Audio / Video & Free vs. Premium', detail: 'Choose release format and see exact upload cost or free slot availability.' },
          { num: 2, title: 'Cover Artwork & Media File', detail: 'Attach high-res album art and audio/video master with instant preview.' },
          { num: 3, title: 'Style / Genre & Credits', detail: 'Pick the primary genre so the track ranks in homepage Style sections.' },
          { num: 4, title: 'Real Resumable Progress Bar', detail: 'Tracks live bytes transferred, speed, ETA, and safe retry without duplicates.' },
        ],
      },
    ],
    relatedSlugs: ['music-approval-publishing', 'repair-media-style', 'premium-vs-free-music'],
    keywords: ['upload music', 'upload video', 'album art', 'cover art', 'mp3', 'wav', 'flac', 'resumable', '3%', 'progress'],
  },

  {
    id: 'music-approval-publishing',
    slug: 'music-approval-publishing',
    order: 6,
    category: 'Creator Studio & Uploads',
    title: 'Music Approval and Publishing Workflow',
    audience: 'artist',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Understand what happens after submitting a track: pending moderation, cover-art & ID3 processing, approval notifications, and rejection reasons.',
    whatItDoes:
      'Explains track lifecycle statuses (`pending`, `approved`, `rejected`, `suspended`), processing statuses (`ready_to_publish`, `published`), and how newly approved tracks appear in Pulse and Style rows.',
    whoCanAccess: 'Artists tracking submitted releases; public listeners see only `approved` items.',
    locationInUi: '`Artist Dashboard -> My Songs` status badges and Profile / Push Notifications.',
    steps: [
      {
        stepNumber: 1,
        title: 'Initial Pending State Upon Upload',
        instruction: 'Newly uploaded releases enter `pending` review status while media integrity and metadata are checked.',
        clickTarget: '`Artist Dashboard -> My Songs`',
        expectedOutcome: 'Track displays with a `Pending Review` badge to you only (hidden from public homepage until approved).',
      },
      {
        stepNumber: 2,
        title: 'Publication & Automatic Genre Placement',
        instruction:
          'Once approved, status becomes `approved`. The song immediately appears in Kamweflex Pulse Hot Releases (newest uploads prioritized) and under its chosen Style section.',
        clickTarget: 'Homepage -> `Pulse Official Top 5` & `STYLES` Bar',
        expectedOutcome: 'All listeners receive a New Release alert (if enabled) and can stream/download immediately.',
      },
      {
        stepNumber: 3,
        title: 'Handling Rejected or Suspended Releases',
        instruction:
          'If a track is rejected or flagged, check the displayed rejection reason inside `My Songs` and use `Repair Media` or `Repair Style` to submit corrected audio/cover metadata.',
        clickTarget: '`My Songs -> View Reason / Repair Media`',
        expectedOutcome: 'Allows correcting broken audio or artwork without losing historical metrics.',
      },
    ],
    behindTheScenes: {
      services: ['Moderation Queue', 'Event-Driven New Release Notification Pipeline'],
      collections: ['Catalog Tracks', 'User Notifications'],
      permissions: 'Public catalog queries filter strictly for `status == approved`; artists can always inspect their own `pending` and `rejected` uploads.',
    },
    troubleshooting: [
      {
        id: 'pub-1',
        symptom: 'My uploaded song is not visible on the homepage yet.',
        cause: 'Track is still in `pending` moderation status or filters are set to a different genre.',
        fixSteps: [
          'Check `Artist Dashboard -> My Songs` to verify whether status is `pending` or `approved`.',
          'If `approved` and missing from your expected genre, click `Repair Style` to move it to the right category.',
        ],
      },
    ],
    faqs: [
      {
        question: 'How soon after approval does my song appear in Pulse Hot Releases?',
        answer: 'Immediately—Pulse dynamically prioritizes newly approved releases and real engagement.',
      },
    ],
    screenshots: [
      {
        id: 'shot-publish-status',
        src: '/images/docs/doc-artist-dashboard.png',
        alt: 'Artist Dashboard My Songs view showing Pending, Approved, Permanent Premium badges and quick Repair actions.',
        caption: 'Release Publishing Status — Track Badges (1), Style Assignment (2), and Moderation Notes (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Status Badge', detail: 'Shows Pending Review, Approved (Live), or Rejected with clear feedback.' },
          { num: 2, title: 'Style Section Link', detail: 'Verifies which genre shelf hosts your track on the homepage.' },
          { num: 3, title: 'Post-Publish Actions', detail: 'Open Karaoke Sync, Repair Style, or submit Repair Media anytime.' },
        ],
      },
    ],
    relatedSlugs: ['uploading-music', 'repair-media-style', 'notifications'],
    keywords: ['approval', 'publish', 'pending', 'rejected', 'moderation', 'new release', 'pulse'],
  },

  {
    id: 'streaming-downloading',
    slug: 'streaming-downloading',
    order: 7,
    category: 'Listening & Playback',
    title: 'Streaming and Downloading Music',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Stream 320kbps MP3 songs and download free or premium releases for offline listening with automatic file naming and ID3 cover artwork.',
    whatItDoes:
      'Explains one-tap streaming, guest vs. signed-in download policies, download coin charges for Premium or paid-download releases, and background playback.',
    whoCanAccess: 'All visitors can stream free songs and guest-permitted downloads; Premium tracks/downloads require a signed-in wallet.',
    locationInUi: 'Homepage Track Cards (`Play`, `Download`), Detailed Track Card modal, and Expanded Music Player.',
    steps: [
      {
        stepNumber: 1,
        title: 'Stream Any Song Immediately',
        instruction: 'Tap the `Play` button on any homepage card, Style section, or search suggestion.',
        clickTarget: 'Amber `Play` Button on Track Card',
        expectedOutcome: 'Starts instant audio playback in the persistent Music Player.',
      },
      {
        stepNumber: 2,
        title: 'Inspect Large Album Art, Credits & Lyrics',
        instruction: 'Click the song cover art or title area to open large artwork (with full-screen zoom), producer/featuring credits, stream/download counts, and lyrics.',
        clickTarget: 'Track Card Cover Image or Title',
        expectedOutcome: 'Opens the rich Track Details view.',
      },
      {
        stepNumber: 3,
        title: 'Download MP3 Audio',
        instruction:
          'Click `Download`. Free releases download directly when `Allow Free Guest Download` is active (or when signed in); Premium downloads prompt K M Coin confirmation (`100` coins default for audio, `150` coins for video).',
        clickTarget: '`Download` Button',
        expectedOutcome: 'Saves a properly named audio/video file (with embedded cover art on supported MP3s) to your device.',
      },
    ],
    behindTheScenes: {
      services: ['Media Byte-Range Proxy (/api/media/:id)', 'ID3 Cover Art Embedder', 'Master Control Guest Gate'],
      collections: ['Catalog Tracks', 'Transactions'],
      permissions: 'Free downloads honor the Master Control setting; signed-in wallet balance is validated atomically before Premium downloads.',
    },
    troubleshooting: [
      {
        id: 'sd-1',
        symptom: 'Clicking Download asks me to sign in.',
        cause: 'Either the release is Premium or Guest Free Downloads is currently disabled in platform settings.',
        fixSteps: ['Sign in with your Listener account and ensure you have enough K M Coins if downloading a Premium release.'],
      },
    ],
    faqs: [
      {
        question: 'Does replaying a song charge me again?',
        answer: 'Free songs never charge listeners. Once you unlock a Premium track in full, future replays on your account remain free.',
      },
    ],
    screenshots: [
      {
        id: 'shot-stream-dl',
        src: '/images/docs/doc-player-karaoke.png',
        alt: 'Kamweflex track card and expanded music player showing play, download button, cover art, and live lyrics.',
        caption: 'Streaming & Downloading — Track Play/Download Controls (1), Expanded Player & Seek Bar (2), and Download Status (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Play & Queue', detail: 'Start playback immediately or add song to your queue/playlist.' },
          { num: 2, title: 'Download MP3 / Video', detail: 'Instant download for free releases or confirmed K M Coin unlock for Premium.' },
          { num: 3, title: 'Offline & Lock-Screen Sync', detail: 'Playback persists seamlessly in mobile browser notification trays.' },
        ],
      },
    ],
    relatedSlugs: ['premium-vs-free-music', 'music-player-playback', 'coins-and-wallet'],
    keywords: ['stream', 'download', 'mp3', '320kbps', 'offline download', 'guest download', 'replay'],
  },

  {
    id: 'premium-vs-free-music',
    slug: 'premium-vs-free-music',
    order: 8,
    category: 'Listening & Playback',
    title: 'Premium Music and Free Music Explained',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Clear comparison of Free vs. Permanent Premium releases on Kamweflex.',
    whatItDoes:
      'Explains how Free and Premium releases work for listeners without double-charging portions you have already unlocked.',
    whoCanAccess: 'All visitors, listeners, and artists.',
    locationInUi: 'Track Cards (`Free` vs `Premium` tag), Music Player, and Upload panel tier selection.',
    steps: [
      {
        stepNumber: 1,
        title: 'Spot Free vs. Premium Releases',
        instruction: 'Look at the release metadata: Free songs stream and preview freely; Premium tracks carry a Premium label and remain permanently available on Kamweflex.',
        clickTarget: 'Track Card Tier Label',
        expectedOutcome: 'Clearly distinguishes zero-cost streaming from KM Coin Premium releases.',
      },
      {
        stepNumber: 2,
        title: 'Fair Progressive Listening',
        instruction:
          'When you stream a Premium song or video, your KM Coin balance unlocks playback progressively so stopping early never charges you for portions you did not hear.',
        clickTarget: 'Music / Video Player Progress Scrubber',
        expectedOutcome: 'Prevents charging the full price upfront if you stop listening early.',
      },
      {
        stepNumber: 3,
        title: 'Enjoy Unlimited Replays After Unlocking',
        instruction: 'Once a Premium track is unlocked on your account, every future replay on your account costs 0 KM Coins.',
        clickTarget: 'Any Previously Unlocked Premium Song',
        expectedOutcome: 'Plays seamlessly from start to finish with zero additional wallet deductions.',
      },
    ],
    behindTheScenes: {
      services: ['Progressive Stream Unlock', 'Permanent Cloud Media Retention'],
      collections: ['Account Unlock Records', 'Wallet Balances', 'Transactions'],
      permissions: 'Unlock records belong strictly to the authenticated listener.',
    },
    troubleshooting: [
      {
        id: 'pf-1',
        symptom: 'Playback pauses partway through a Premium song.',
        cause: 'Account KM Coin balance reached 0 or listener is not signed in.',
        fixSteps: ['Sign in and fund your KFX Wallet via Paystack to continue listening.'],
      },
    ],
    faqs: [
      {
        question: 'If I rewind a Premium song I paused earlier, will I be charged twice for the same part?',
        answer: 'No. Kamweflex remembers the parts of the track your account already unlocked so rewinding never double-charges.',
      },
    ],
    screenshots: [
      {
        id: 'shot-premium-milestones',
        src: '/images/docs/doc-player-karaoke.png',
        alt: 'Kamweflex player showing Premium track playback and unlock controls.',
        caption: 'Premium Releases — Tier Badge (1), Progress Scrubber (2), and Free Replay Unlock (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Premium Permanent Badge', detail: 'Identifies permanent creator releases unlocked with KM Coins.' },
          { num: 2, title: 'Fair Progressive Playback', detail: 'Already-unlocked parts of a track never charge twice.' },
          { num: 3, title: 'Free Replay Forever', detail: 'Unlocking a track lets your account replay it without extra fees.' },
        ],
      },
    ],
    relatedSlugs: ['coins-and-wallet', 'payments-and-deposits', 'streaming-downloading'],
    keywords: ['premium', 'free music', 'unlock', 'permanent', 'forever'],
  },

  {
    id: 'coins-and-wallet',
    slug: 'coins-and-wallet',
    order: 9,
    category: 'KM Coins & Payments',
    title: 'K M Coins and the KFX Wallet',
    audience: 'listener',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Everything about K M Coins ("K M" of Kamwe Coin), live Naira conversion rates, withdrawable vs. promotional non-withdrawable coins, and your KFX Wallet ledger.',
    whatItDoes:
      'Explains the K M Coin currency, how purchased/earned coins differ from promotional/gift coins, and how to inspect every deposit, stream charge, gift, and payout receipt.',
    whoCanAccess: 'All signed-in Listeners, Artists, and Admins.',
    locationInUi: 'Menu -> `KFX Wallet`, Profile Modal -> `Open KFX Wallet`, or `Artist Dashboard -> Wallet & Paystack`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Open KFX Wallet',
        instruction: 'Click `Menu` and tap the amber `KFX Wallet` pill showing your coin balance (or open it from My Profile / Artist Dashboard).',
        clickTarget: '`KFX Wallet` Pill or Button',
        expectedOutcome: 'Displays Total Coins, Naira Equivalent, Withdrawable Coins, Promotional/Non-Withdrawable Coins, and Full Transaction History.',
      },
      {
        stepNumber: 2,
        title: 'Understand Coin Types (Withdrawable vs. Promotional)',
        instruction:
          'Coins purchased via Paystack or earned from organic streams/downloads are withdrawable to Nigerian bank accounts. Promotional or gift coins granted by administration stay usable for streaming, downloads, uploads, and Live Sync Rooms, and remain non-withdrawable even if re-gifted.',
        clickTarget: 'Wallet Breakdown Banner',
        expectedOutcome: 'Prevents confusion when requesting a bank cash-out.',
      },
      {
        stepNumber: 3,
        title: 'Inspect Transaction History',
        instruction: 'Scroll to the Wallet Ledger to view timestamped statuses (`completed`, `pending`, `rejected`) and transaction references.',
        clickTarget: 'Transaction Ledger Rows',
        expectedOutcome: 'Shows every coin credit and spend transparently.',
      },
    ],
    behindTheScenes: {
      services: ['Atomic Wallet Transactions', 'Dynamic Coin Economy Config'],
      collections: ['User Balances', 'Transactions'],
      permissions: 'Balances can never be arbitrarily inflated client-side; deposits require Paystack reference validation and transfers conserve total coins.',
    },
    troubleshooting: [
      {
        id: 'cw-1',
        symptom: 'My withdrawable balance is lower than my total K M Coin balance.',
        cause: 'Part of your balance came from non-withdrawable promotional/gift coins (`nonWithdrawableCoins`).',
        fixSteps: ['Use promotional coins for Premium streams, downloads, uploads, or Live Sync Room passes; withdraw only organic earnings or Paystack deposits.'],
      },
    ],
    faqs: [
      {
        question: 'What does KM stand for in Kamwe Coin?',
        answer: 'KM of Kamwe Coin is called "K M" — the official creator and streaming currency of Kamweflex.',
      },
      {
        question: 'What is the current value of 1 K M Coin in Naira?',
        answer: 'By default, 1 K M Coin = ₦1 Naira, though exact live conversion rates are always displayed inside your KFX Wallet.',
      },
    ],
    screenshots: [
      {
        id: 'shot-wallet',
        src: '/images/docs/doc-wallet-paystack.png',
        alt: 'KFX Wallet showing total K M Coin balance, Naira conversion rate, Paystack NGN deposit card, Nigerian bank withdrawal form, and ledger.',
        caption: 'KFX Wallet Interface — Coin Balance & Rate (1), Paystack Top-Up (2), Bank Withdrawal Form (3), and Transaction Ledger (4).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Coin & Naira Balance', detail: 'Shows live K M Coin balance, Naira rate, and withdrawable breakdown.' },
          { num: 2, title: 'Fund via Paystack', detail: 'Enter Naira or Coin amount to launch Paystack NGN checkout.' },
          { num: 3, title: 'Bank Payout Request', detail: 'Select Nigerian bank, verify account name, and withdraw.' },
          { num: 4, title: 'Transaction Ledger', detail: 'Real-time receipts for deposits, royalties, gifts, and payouts.' },
        ],
      },
    ],
    relatedSlugs: ['payments-and-deposits', 'artist-earnings', 'withdrawal-requests'],
    keywords: ['km coin', 'k m coin', 'kamwe coin', 'kfx wallet', 'balance', 'naira', 'nonWithdrawableCoins', 'promotional coins'],
  },

  {
    id: 'payments-and-deposits',
    slug: 'payments-and-deposits',
    order: 10,
    category: 'KM Coins & Payments',
    title: 'Making Payments and Deposits (Paystack)',
    audience: 'listener',
    status: 'published',
    verifiedStatus: 'conditional',
    verifiedNote: 'Live real-money card/bank charges depend on production Paystack Public/Secret keys configured on the server; otherwise supervised verification applies.',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Top up your KFX Wallet in Nigerian Naira (NGN) via Paystack inline checkout or redirect verification so coins credit atomically after payment confirmation.',
    whatItDoes:
      'Initializes a secure Paystack transaction reference, opens Paystack checkout, verifies payment status on the backend, and credits exact K M Coins atomically without duplicate replay.',
    whoCanAccess: 'Any signed-in user when `Allow Artist/User Paystack Deposit` is active.',
    locationInUi: '`KFX Wallet -> Fund KFX Wallet via Paystack`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Enter Deposit Amount in Coins or Naira',
        instruction: 'Open KFX Wallet, locate `Fund KFX Wallet via Paystack`, and enter your desired coin quantity or quick-select preset.',
        clickTarget: 'Deposit Amount Input & Quick Presets',
        expectedOutcome: 'Calculates the exact NGN total using the live conversion rate.',
      },
      {
        stepNumber: 2,
        title: 'Complete Paystack Checkout',
        instruction: 'Click `Deposit via Paystack`, then complete card, bank transfer, or USSD payment inside the Paystack modal (or secure redirect tab).',
        clickTarget: '`Deposit via Paystack` Button',
        expectedOutcome: 'Returns a verified Paystack reference to Kamweflex.',
      },
      {
        stepNumber: 3,
        title: 'Automatic Verification & Instant Coin Credit',
        instruction: 'Wait briefly while Kamweflex verifies the Paystack transaction server-side and records `tx_dep_...` in your wallet ledger.',
        clickTarget: 'Automatic Verification Callback / `Verify Deposit` Button',
        expectedOutcome: 'Increases your withdrawable K M Coin balance immediately and logs a completed deposit receipt.',
      },
    ],
    behindTheScenes: {
      services: ['Paystack Inline / Redirect Checkout', 'Server Paystack Verification (/api/paystack/*)', 'Atomic Replay-Safe Credit'],
      collections: ['Transactions', 'User Wallet Balance'],
      permissions: 'Anti-replay guarantees each `tx_dep_` reference credits a wallet at most once.',
    },
    troubleshooting: [
      {
        id: 'pd-1',
        symptom: 'Payment succeeded in Paystack popup but balance has not updated yet.',
        cause: 'Network closed before the verification callback finished.',
        fixSteps: [
          'Click the `Verify Pending Reference` or refresh your Wallet view.',
          'Contact support with your Paystack reference (`tx_dep_...`) inside Messages if needed.',
        ],
      },
    ],
    faqs: [
      {
        question: 'Are Paystack-deposited K M Coins withdrawable later?',
        answer: 'Yes, legitimate organic deposits and stream/download royalties count toward your withdrawable K M Coin balance.',
      },
    ],
    screenshots: [
      {
        id: 'shot-paystack',
        src: '/images/docs/doc-wallet-paystack.png',
        alt: 'Paystack NGN deposit workflow inside KFX Wallet showing presets, Naira conversion, and verification status.',
        caption: 'Paystack Deposit Workflow — Preset Amounts (1), Paystack Checkout Trigger (2), and Verified Receipt (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Coin & NGN Calculator', detail: 'Preview exact Naira checkout total before paying.' },
          { num: 2, title: 'Paystack Checkout', detail: 'Supports card, transfer, and USSD via Paystack.' },
          { num: 3, title: 'Instant Ledger Receipt', detail: 'Completed deposits unlock immediate K M Coin spending.' },
        ],
      },
    ],
    relatedSlugs: ['coins-and-wallet', 'withdrawal-requests', 'live-sync-room'],
    keywords: ['paystack', 'deposit', 'fund wallet', 'ngn', 'payment', 'checkout', 'buy coins'],
  },

  {
    id: 'artist-earnings',
    slug: 'artist-earnings',
    order: 11,
    category: 'KM Coins & Payments',
    title: 'Artist Earnings & Royalty Streams',
    audience: 'artist',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'How artists earn KM Coins across Free releases, Premium releases, downloads, and Live TV fan gifting.',
    whatItDoes:
      'Explains every revenue channel for creators on Kamweflex while keeping individual song coin earnings private to the artist dashboard.',
    whoCanAccess: 'Verified Artists (public listeners see general creator overview without private payouts or internal platform splits).',
    locationInUi: '`Artist Dashboard -> Analytics` & `KFX Wallet -> Transaction Ledger`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Earn Silently on Free Releases',
        instruction:
          'When listeners stream your Free songs and HD videos, artist royalties accumulate automatically inside your dashboard without interrupting fan playback.',
        clickTarget: '`Artist Dashboard -> Analytics`',
        expectedOutcome: 'Total song streams and private KM Coin earnings update smoothly.',
      },
      {
        stepNumber: 2,
        title: 'Earn From Premium Streams & Paid Downloads',
        instruction:
          'When fans unlock your Permanent Premium tracks or purchase a download, your creator earnings credit directly to your wallet as a `royalty` transaction.',
        clickTarget: '`KFX Wallet -> Ledger (Royalty)`',
        expectedOutcome: 'Credits withdrawable creator royalties cleanly.',
      },
      {
        stepNumber: 3,
        title: 'Receive Live Sync Room & Private Chat Fan Tips',
        instruction: 'Listeners inside Live Sync Rooms or 1-on-1 chats can gift K M Coins directly to creators or room hosts.',
        clickTarget: 'Live Sync Room -> `Gift K M Coins`',
        expectedOutcome: 'Adds gifted coins directly to recipient’s KFX Wallet.',
      },
    ],
    behindTheScenes: {
      services: ['Background Stream Royalty Counter', 'Milestone Royalty Dispatcher', 'Fan Tip Transfers'],
      collections: ['Catalog Tracks', 'Transactions', 'User Wallet Balances'],
      permissions: 'Track-level `kmCoinsEarned` metrics remain hidden from public cards and visible only inside the owner’s Artist Dashboard.',
    },
    troubleshooting: [
      {
        id: 'ae-1',
        symptom: 'My stream count went up by 1 but my coin balance stayed the same.',
        cause: 'You may be replaying your own uploaded song (self-plays do not mint free coins) or a free song milestone threshold is accumulating.',
        fixSteps: ['Share your release link with listeners; organic non-owner streams credit creator royalties automatically.'],
      },
    ],
    faqs: [
      {
        question: 'Do I earn coins when I play my own uploaded song?',
        answer: 'No. Self-streams on your own account do not credit royalty coins.',
      },
    ],
    screenshots: [
      {
        id: 'shot-artist-earnings',
        src: '/images/docs/doc-artist-dashboard.png',
        alt: 'Artist Dashboard analytics overview showing streams, downloads, and private creator K M Coin earnings.',
        caption: 'Creator Earnings Overview — Private Royalty Totals (1), Top Tracks Performance (2), and Wallet Withdrawal Shortcut (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Private Royalty Summary', detail: 'Visible only to you inside Artist Dashboard.' },
          { num: 2, title: 'Per-Track Stream & Royalty Table', detail: 'Compare audio vs. video performance.' },
          { num: 3, title: 'Withdraw Earnings', detail: 'Jump directly to Nigerian bank payout setup.' },
        ],
      },
    ],
    relatedSlugs: ['artist-dashboard-guide', 'withdrawal-requests', 'premium-vs-free-music'],
    keywords: ['artist earnings', 'royalties', 'monetization', 'streams', '100 plays', 'tips', 'gifts'],
  },

  {
    id: 'withdrawal-requests',
    slug: 'withdrawal-requests',
    order: 12,
    category: 'KM Coins & Payments',
    title: 'Withdrawal Requests & Bank Payouts',
    audience: 'artist',
    status: 'published',
    verifiedStatus: 'conditional',
    verifiedNote: 'Automated Nigerian bank name resolution & transfers require configured server Paystack keys; manual review ledger fallback works in all environments.',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Request Nigerian Naira (NGN) bank payouts from your withdrawable K M Coin earnings in KFX Wallet.',
    whatItDoes:
      'Validates minimum withdrawal threshold (`100` K M Coins default), excludes non-withdrawable promotional coins, resolves Nigerian bank account names, and logs a pending payout request.',
    whoCanAccess: 'Signed-in Artists (or permitted users) when `Allow Artist Bank Withdrawals` is enabled.',
    locationInUi: '`KFX Wallet -> Withdraw to Bank` or `Artist Dashboard -> Wallet & Paystack`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Save or Verify Your Nigerian Bank Account',
        instruction:
          'Select your Nigerian bank from the Paystack bank dropdown, enter your 10-digit NUBAN account number, and click `Verify Account` to confirm the legal account holder name.',
        clickTarget: 'Bank Selector & `Verify Account` Button',
        expectedOutcome: 'Displays verified NUBAN account holder name before submitting payout.',
      },
      {
        stepNumber: 2,
        title: 'Enter Withdrawable Coin Amount',
        instruction:
          'Enter at least the minimum withdrawal amount (`100` K M Coins default) up to your available withdrawable coin balance, then click `Request Bank Withdrawal`.',
        clickTarget: '`Request Bank Withdrawal` Button',
        expectedOutcome: 'Reserves the coins cleanly and creates a `pending` withdrawal entry in your ledger.',
      },
      {
        stepNumber: 3,
        title: 'Track Payout Approval Status',
        instruction: 'Monitor your payout status (`pending` -> `completed` or `rejected` with automatic coin refund if rejected) in the Wallet Ledger.',
        clickTarget: 'KFX Wallet -> Transaction History',
        expectedOutcome: 'Marks transaction `completed` once settled to your bank account.',
      },
    ],
    behindTheScenes: {
      services: ['Paystack Bank & NUBAN Resolution (/api/paystack/resolve-account)', 'Withdrawal Request Ledger'],
      collections: ['Private Bank Info', 'Transactions', 'User Wallet Balance'],
      permissions: 'Bank account details are strictly stored in isolated private user records and readable only by the account owner and review staff.',
    },
    troubleshooting: [
      {
        id: 'wr-1',
        symptom: 'Bank withdrawal button shows a minimum coin warning or disabled state.',
        cause: 'Withdrawable balance is below `100` K M Coins, or only non-withdrawable gift coins are present.',
        fixSteps: ['Check your Withdrawable Coins figure inside KFX Wallet (total coins minus promotional/gift coins).'],
      },
    ],
    faqs: [
      {
        question: 'What happens if a withdrawal request is rejected?',
        answer: 'Reserved K M Coins are refunded back into your wallet automatically with a rejection note.',
      },
    ],
    screenshots: [
      {
        id: 'shot-withdraw',
        src: '/images/docs/doc-wallet-paystack.png',
        alt: 'KFX Wallet Bank Withdrawal form showing Nigerian bank dropdown, 10-digit account verification, and payout status.',
        caption: 'Bank Withdrawal Flow — Bank Selector (1), Account Verification (2), and Payout Ledger Status (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Select Bank & Enter NUBAN', detail: 'Choose from verified Nigerian banks.' },
          { num: 2, title: 'Confirm Account Holder Name', detail: 'Prevents misdirected payouts.' },
          { num: 3, title: 'Pending / Settled Status', detail: 'Track approval and NGN payout reference in real time.' },
        ],
      },
    ],
    relatedSlugs: ['coins-and-wallet', 'artist-earnings', 'payments-and-deposits'],
    keywords: ['withdraw', 'withdrawal', 'bank', 'payout', 'nuban', 'naira', 'paystack transfer', 'cash out'],
  },

  {
    id: 'notifications',
    slug: 'notifications',
    order: 13,
    category: 'Listening & Playback',
    title: 'Notifications, Reader & Push Preferences',
    audience: 'listener',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Manage persistent profile notifications, temporary screen alerts, category preferences (New Releases, Announcements, Messages, Account Updates), and bulk deletion.',
    whatItDoes:
      'Delivers persistent profile notifications (with full-content reader, Select All, and Delete Selected) plus optional browser/PWA push notifications.',
    whoCanAccess: 'Signed-in users for personal & broadcast notification inbox and device preferences.',
    locationInUi: 'Top-right Profile Avatar (unread red badge) -> `Notifications` section in Profile Modal.',
    steps: [
      {
        stepNumber: 1,
        title: 'View Unread Notifications',
        instruction: 'Click your Profile Avatar when the red unread badge appears and open the Notifications tab.',
        clickTarget: 'Top-right Avatar -> `Notifications` Section',
        expectedOutcome: 'Lists unread & read notices across New Releases, Announcements, Messages, and Account Updates.',
      },
      {
        stepNumber: 2,
        title: 'Open Full Notification Reader & Deep Link',
        instruction: 'Tap any notification to read its complete text, mark it as read persistently, and optionally jump directly to the referenced song or page.',
        clickTarget: 'Notification List Item',
        expectedOutcome: 'Updates persistent per-user read state across all devices.',
      },
      {
        stepNumber: 3,
        title: 'Select All / Delete Selected & Toggle Push Alerts',
        instruction:
          'Use checkboxes with `Select All` / `Delete Selected` to tidy your inbox, or toggle categories (`New Releases`, `Announcements`, `Messages`, `Account Updates`) and enable browser push alerts.',
        clickTarget: '`Select All` / `Delete Selected` / Category Switches',
        expectedOutcome: 'Saves notification preferences per device cleanly.',
      },
    ],
    behindTheScenes: {
      services: ['Persistent Notification State Tracker', 'Service Worker Web Push Support'],
      collections: ['User Notifications', 'Per-User Read/Dismissed States', 'User Device Preferences'],
      permissions: 'Temporary toast pop-ups and Profile Inbox notifications are strictly decoupled so transient popups never erase your inbox.',
    },
    troubleshooting: [
      {
        id: 'notif-1',
        symptom: 'Browser push alerts do not arrive when browser is closed.',
        cause: 'Notification permission was denied or browser blocks background push on HTTP.',
        fixSteps: ['Ensure `kamweflex.com` has Notifications set to Allow in browser site settings and click Enable Push Alerts in Profile.'],
      },
    ],
    faqs: [
      {
        question: 'If I dismiss a notification on mobile, will it reappear on desktop?',
        answer: 'No. Read and dismissed states persist per user account across sessions.',
      },
    ],
    screenshots: [
      {
        id: 'shot-notifs',
        src: '/images/docs/doc-user-profile.png',
        alt: 'Profile notification reader and push category toggles inside Kamweflex Account Profile modal.',
        caption: 'Notification Inbox & Preferences — Unread Indicator (1), Category Toggles (2), and Bulk Select / Delete (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Unread Counter Badge', detail: 'Tracks unread notices + direct messages on header avatar.' },
          { num: 2, title: '4 Category Toggles', detail: 'Control New Releases, Announcements, Messages, and Account Updates.' },
          { num: 3, title: 'Select All / Delete Selected', detail: 'Bulk-manage read and dismissed alerts safely.' },
        ],
      },
    ],
    relatedSlugs: ['user-dashboard-guide', 'mobile-pwa-notifications', 'profile-account-settings'],
    keywords: ['notifications', 'push', 'alerts', 'unread', 'select all', 'delete selected', 'preferences'],
  },

  {
    id: 'music-player-playback',
    slug: 'music-player-playback',
    order: 14,
    category: 'Listening & Playback',
    title: 'Music Player, Playlists & Lock-Screen Controls',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Control playback speed, volume, queue order, custom user playlists, full-screen expandable artwork, inline Karaoke viewer, and phone notification-bar controls.',
    whatItDoes:
      'Provides a persistent docked mini-player that expands into a full-screen listening deck with live lyrics highlighting, custom playlist builder, and mobile lock-screen Media Session sync.',
    whoCanAccess: 'All visitors and signed-in listeners.',
    locationInUi: 'Bottom docked Music Player bar -> tap Expand arrow for Full-Screen Player.',
    steps: [
      {
        stepNumber: 1,
        title: 'Control Playback from the Bottom Deck',
        instruction: 'Use Play/Pause, Next, Previous, Seek Scrubber, Volume, and Playback Speed (`0.75x – 1.5x`) from the bottom player bar.',
        clickTarget: 'Bottom Docked Music Player',
        expectedOutcome: 'Adjusts playback smoothly while letting you browse other Kamweflex pages.',
      },
      {
        stepNumber: 2,
        title: 'Expand Full-Screen View & Synchronized Lyrics',
        instruction: 'Tap the expand button or song title to view full-screen cover art, beat-synced ambient lighting, and real-time highlighted Karaoke lyrics.',
        clickTarget: 'Expand Player Button',
        expectedOutcome: 'Switches into full-screen listening & karaoke mode; tap any lyric line to seek directly to that moment.',
      },
      {
        stepNumber: 3,
        title: 'Create & Play Custom Playlists',
        instruction: 'Open the Playlists tab inside the expanded player (signed in), create a named playlist, and add/remove any approved song.',
        clickTarget: '`Playlists -> New Playlist`',
        expectedOutcome: 'Builds a personal queue saved to your account.',
      },
    ],
    behindTheScenes: {
      services: ['HTML5 Web Audio Deck', 'Navigator MediaSession API (Notification Bar Controls)', 'Offline Track Cache'],
      collections: ['User Playlists', 'Song Lyrics', 'Stream Charge Progress'],
      permissions: 'Public playback works for all users; saving custom playlists requires sign-in.',
    },
    troubleshooting: [
      {
        id: 'mp-1',
        symptom: 'Audio stops when switching mobile apps.',
        cause: 'Battery saver restricted background browser playback or iOS Safari required lock-screen confirmation.',
        fixSteps: ['Use the Media Session notification card on your lock screen or keep browser background activity allowed.'],
      },
    ],
    faqs: [
      {
        question: 'Can I tap a lyric line inside the player to jump to that part of the song?',
        answer: 'Yes. Synchronized karaoke lyric lines are interactive—clicking any timestamped line seeks the song straight to that line.',
      },
    ],
    screenshots: [
      {
        id: 'shot-player',
        src: '/images/docs/doc-player-karaoke.png',
        alt: 'Kamweflex Expanded Music Player with beat-reactive cover art, scrubber bar, playlist queue, and interactive karaoke lyrics.',
        caption: 'Expanded Music Player — Artwork & Beat Glow (1), Transport & Speed Controls (2), and Interactive Karaoke Lyrics (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Album Artwork & Exit/Collapse', detail: 'Minimize back to docked bar without stopping audio.' },
          { num: 2, title: 'Scrubber, Speed & Volume', detail: 'Seek cleanly, change speed, or skip Next/Previous.' },
          { num: 3, title: 'Click-to-Seek Lyrics', detail: 'Highlights sung words and lets listeners tap any line to jump.' },
        ],
      },
    ],
    relatedSlugs: ['karaoke-studio-sync', 'mobile-pwa-notifications', 'streaming-downloading'],
    keywords: ['music player', 'playback', 'queue', 'playlist', 'speed', 'seek', 'notification bar', 'media session'],
  },

  {
    id: 'karaoke-studio-sync',
    slug: 'karaoke-studio-sync',
    order: 15,
    category: 'Karaoke & Lyrics Sync',
    title: 'Karaoke Studio & Lyrics Synchronization',
    audience: 'artist',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Synchronize lyrics line-by-line or word-by-word using AI Auto-Sync, Tap-to-Sync, Floating Set Timestamp Button, ±50/100ms precision nudges, and line Lock.',
    whatItDoes:
      'Full interactive studio allowing artists (and admins) to align pasted lyrics or LRC/SRT files against the song waveform/playhead, inspect confidence scores, lock hand-tuned lines, save cloud versions, and publish to listeners.',
    whoCanAccess: 'Verified Artists (for their own tracks) and Authorized Administrators.',
    locationInUi: '`Artist Dashboard -> Karaoke Lyrics Studio`, Track Card -> `Karaoke Studio`, or `Admin -> Karaoke Control Panel`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Launch Karaoke Studio & Paste Lyrics',
        instruction: 'Open Karaoke Studio for your track, paste your plain lyrics (or import `.lrc` / `.srt` files) in the Lyrics Editor panel.',
        clickTarget: '`Karaoke Studio` Button -> Text Editor / `Import LRC/SRT`',
        expectedOutcome: 'Splits lyrics cleanly into editable lines ready for timing.',
      },
      {
        stepNumber: 2,
        title: 'Run AI Auto-Sync or Use Tap-to-Sync',
        instruction:
          'Choose `AI Auto-Sync` for automatic audio-to-text alignment with per-line confidence ratings, OR play the song in `Tap Mode` and press Spacebar / Tap Next Line as each line begins.',
        clickTarget: '`Run AI Auto-Sync` or `Tap Next Line` (Spacebar)',
        expectedOutcome: 'Populates millisecond-accurate `startMs` and optional word timings across lines.',
      },
      {
        stepNumber: 3,
        title: 'Refine Using Set Timestamp (Floating Control), ±ms Nudges & Lock',
        instruction:
          'Play or scrub to an exact vocal onset and click `Set Timestamp` on the active/selected line (or use `-100ms`, `-50ms`, `+50ms`, `+100ms` nudge buttons). Toggle the `Lock` icon on perfected lines so future AI re-syncs never overwrite them.',
        clickTarget: '`Set Timestamp` Button, `±50/100ms` Nudges, & `Lock` Toggle',
        expectedOutcome: 'Snaps the line precisely to the current audio playhead and protects manual adjustments.',
      },
      {
        stepNumber: 4,
        title: 'Minimize, Save Cloud Version & Publish / Submit for Review',
        instruction:
          'Use `Save Draft`, preview live karaoke highlighting, minimize the studio while audio plays if needed, or click `Submit / Publish Lyrics` to push Enhanced LRC lyrics live to listeners.',
        clickTarget: '`Save Draft` / `Publish Lyrics` / `Minimize Studio`',
        expectedOutcome: 'Stores an immutable cloud version snapshot and publishes synced lyrics onto the Music Player.',
      },
    ],
    behindTheScenes: {
      services: ['AI Speech-Lyrics Alignment Engine', 'LRC / Enhanced LRC / SRT Codec', 'Immutable Cloud Version Snapshots'],
      collections: ['Song Lyrics', 'Lyrics Version History', 'AI Sync Rate/Quota Settings'],
      permissions: 'Artists can edit/publish lyrics strictly for tracks where they are the uploader; moderation review applies when required.',
    },
    troubleshooting: [
      {
        id: 'ks-1',
        symptom: 'A lyric line highlights slightly early or late.',
        cause: 'Vocal timing offset differs by a few hundred milliseconds.',
        fixSteps: [
          'Pause or play right at the vocal start and click `Set Timestamp` on that line.',
          'Fine-tune with `-50ms` / `+50ms` nudges and click the `Lock` icon so it stays fixed.',
        ],
      },
      {
        id: 'ks-2',
        symptom: 'Browser refreshed in the middle of an edit.',
        cause: 'Unpublished edits were still in draft.',
        fixSteps: ['Re-open Karaoke Studio on the same song to restore your automatic local offline draft recovery checkpoint.'],
      },
    ],
    faqs: [
      {
        question: 'What happens if AI Auto-Sync fails or times out on a song?',
        answer: 'Any AI Sync K M Coin charge is automatically eligible for refund (when refund policy is active) and checkpoints allow safe resume.',
      },
    ],
    screenshots: [
      {
        id: 'shot-karaoke-studio',
        src: '/images/docs/doc-karaoke-studio.png',
        alt: 'Kamweflex Karaoke Lyrics Studio showing waveform playhead, AI Sync, Tap Mode, Floating Set Timestamp button, ±ms nudges, lock icons, and offline auto-save indicator.',
        caption: 'Karaoke Lyrics Studio — Sync Modes (1), Floating Set Timestamp & ±ms Nudges (2), Line Lock & Confidence (3), and Offline Draft & Publish (4).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'AI / Tap / Manual / Text Modes', detail: 'Switch seamlessly between AI Auto-Sync and live Spacebar Tap Sync.' },
          { num: 2, title: 'Floating Set Timestamp & ±ms Nudge', detail: 'Snap selected line to exact playhead or nudge by ±50ms / ±100ms.' },
          { num: 3, title: 'Lock Line & Confidence', detail: 'Protect hand-edited lines from being overwritten during AI re-sync.' },
          { num: 4, title: 'Offline Draft & Version History', detail: 'Auto-saves locally offline and tracks immutable cloud snapshots.' },
        ],
      },
    ],
    relatedSlugs: ['offline-lyrics-editing', 'music-player-playback', 'artist-dashboard-guide'],
    keywords: ['karaoke', 'lyrics studio', 'ai sync', 'tap sync', 'set timestamp', 'floating timestamp button', 'lrc', 'srt', 'word sync', 'lock'],
  },

  {
    id: 'offline-lyrics-editing',
    slug: 'offline-lyrics-editing',
    order: 16,
    category: 'Karaoke & Lyrics Sync',
    title: 'Offline Lyrics Editing & Draft Recovery',
    audience: 'artist',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Keep editing, tapping timestamps, and creating version snapshots inside Karaoke Studio even when your internet disconnects.',
    whatItDoes:
      'Automatically persists your working lyrics lines, timestamps, word timings, and local checkpoints into browser storage every time you edit, then lets you sync to cloud when back online.',
    whoCanAccess: 'Verified Artists and Admins inside Karaoke Studio.',
    locationInUi: 'Karaoke Studio Top Status Strip (`Offline Draft Auto-Saved`) & `Local Version Snapshots`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Continue Editing Without Internet',
        instruction:
          'When your connection drops mid-session, keep tapping timestamps, using Set Timestamp, or editing words normally—Kamweflex writes every edit to local draft storage (`kfx_karaoke_draft_*`).',
        clickTarget: 'Karaoke Studio Editor (Offline State)',
        expectedOutcome: 'Displays `Saved Offline` badge with zero data loss.',
      },
      {
        stepNumber: 2,
        title: 'Create Local Checkpoints',
        instruction: 'Click `Save Local Snapshot` anytime to store up to multiple local rollback versions before experimenting.',
        clickTarget: '`Versions / Snapshots` Drawer -> `Save Snapshot`',
        expectedOutcome: 'Preserves named drafts inside browser storage (`kfx_karaoke_versions_*`).',
      },
      {
        stepNumber: 3,
        title: 'Sync & Publish When Reconnected',
        instruction: 'Once your internet reconnects, click `Save to Cloud` or `Publish Lyrics` to push the recovered local draft to listeners.',
        clickTarget: '`Save Draft` / `Publish Lyrics` Button',
        expectedOutcome: 'Uploads the offline draft cleanly and creates a cloud version record.',
      },
    ],
    behindTheScenes: {
      services: ['Browser Local Draft Store', 'AI Sync Checkpoint Resume', 'Cloud Sync Reconciler'],
      collections: ['LocalStorage (`kfx_karaoke_draft_*`, `kfx_karaoke_versions_*`)', 'Cloud Song Lyrics'],
      permissions: 'Drafts are scoped locally per `songId` in your browser until you publish to cloud.',
    },
    troubleshooting: [
      {
        id: 'ol-1',
        symptom: 'An older offline draft loads instead of the newer cloud version.',
        cause: 'Unpublished local edits have a newer timestamp than cloud.',
        fixSteps: ['Choose `Use Cloud Version` or review Version History inside the studio to pick the exact revision you want.'],
      },
    ],
    faqs: [
      {
        question: 'Will clearing browser site data erase unpublished offline drafts?',
        answer: 'Yes. Always click Save Draft / Publish Lyrics when online so a permanent cloud copy is stored on Kamweflex.',
      },
    ],
    screenshots: [
      {
        id: 'shot-offline-lyrics',
        src: '/images/docs/doc-karaoke-studio.png',
        alt: 'Karaoke Studio offline draft auto-save banner and snapshot version list.',
        caption: 'Offline Lyrics Auto-Save — Local Save Status (1), Timestamp Editing Offline (2), and Snapshot Restore (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Offline Draft Indicator', detail: 'Confirms every keystroke and timestamp is cached safely.' },
          { num: 2, title: 'Uninterrupted Timestamping', detail: 'Spacebar tap and ±ms nudges work with zero network latency.' },
          { num: 3, title: 'Cloud Re-Sync on Reconnect', detail: 'One click pushes recovered edits live.' },
        ],
      },
    ],
    relatedSlugs: ['karaoke-studio-sync', 'mobile-pwa-notifications', 'troubleshooting'],
    keywords: ['offline lyrics', 'offline editing', 'draft recovery', 'local snapshot', 'auto-save', 'karaoke offline'],
  },

  {
    id: 'live-sync-room',
    slug: 'live-sync-room',
    order: 17,
    category: 'Community & Live Sync',
    title: 'Live Sync Room Guide (Music, HD Video, Calls & Beat Arena)',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Stream music and HD videos in perfect real-time lockstep with other listeners, join the 4-person Group Voice/Video Circle, play Beat Reflex Arena, gift K M Coins, or minimize into a draggable floating deck.',
    whatItDoes:
      'Provides timed Live Synchronization passes (default `5 K M Coins` for `3 hours` when fee-enabled, or Free Entry when toggled off), synchronized room transport, public chat + voice notes, custom artist rooms, group stage calls, and beat tap mini-game leaderboard.',
    whoCanAccess: 'All signed-in users (with active pass when Paid Entry is enabled); public header shows live participant status.',
    locationInUi: 'Top Nav `Live Sync` button (`Menu -> Live Sync Room`).',
    steps: [
      {
        stepNumber: 1,
        title: 'Confirm Your Live Sync Pass & Enter',
        instruction:
          'Tap `Live Sync`. If Paid Entry is enabled, review the entry fee (`5 K M Coins` for `3 hours` by default) and tap `Confirm & Enter Room`.',
        clickTarget: '`Live Sync` Header Button -> `Confirm & Enter Room`',
        expectedOutcome: 'Unlocks full room controls for the duration of your pass; returning before expiry requires no second fee.',
      },
      {
        stepNumber: 2,
        title: 'Control Synchronized Music or HD Video Playback',
        instruction:
          'Pick a track or video from the room queue (or create a Custom Artist Room), and use Previous, Play/Pause, Next, Scrubber, or Exit Player. Playback stays synchronized for all members in the room.',
        clickTarget: 'Room Player Controls (`Prev`, `Play/Pause`, `Next`, `Queue`)',
        expectedOutcome: 'Updates all connected listeners to the same song/video timestamp.',
      },
      {
        stepNumber: 3,
        title: 'Join Group Voice/Video Circle, Chat, Gift Coins or Play Beat Arena',
        instruction:
          'Send text/voice notes in Public Room Chat, tap `Gift K M Coins` to support friends/artists, join up to 4 active speakers in the Group Call Circle, or test your rhythm in the Beat Reflex Tap Arena game.',
        clickTarget: 'Room Chat Input, `Join Call Circle`, `Gift`, or `Beat Arena` Tab',
        expectedOutcome: 'Interacts live with room members and updates the room Beat Arena leaderboard.',
      },
      {
        stepNumber: 4,
        title: 'Minimize into Draggable Floating Mini-Player',
        instruction: 'Click the Minimize button in the Live Sync header to keep room music & chat active in a movable floating widget while browsing Kamweflex.',
        clickTarget: '`Minimize Room` Button',
        expectedOutcome: 'Docks a draggable mini-player; click `Live Sync Active` anytime to maximize again.',
      },
    ],
    behindTheScenes: {
      services: ['WebSocket Real-Time State & HTTP Presence Fallback', 'Server-Validated 3-Hour Sync Passes', 'WebRTC Peer Circle / Calls'],
      collections: ['Sync Room Passes', 'Custom Sync Rooms', 'Room Members & Messages', 'Game Scores'],
      permissions: 'Custom room creators can remove abusive members; expired passes prompt renewal cleanly based on server time.',
    },
    troubleshooting: [
      {
        id: 'ls-1',
        symptom: 'Audio or video drifts out of sync by a few seconds.',
        cause: 'Brief network jitter on mobile data.',
        fixSteps: ['Click the `Sync Now` / Play toggle inside the room deck to snap immediately back to room server time.'],
      },
      {
        id: 'ls-2',
        symptom: 'Group call mic or camera is blocked.',
        cause: 'Browser camera/microphone permission is denied.',
        fixSteps: ['Allow microphone and camera in your browser address bar permissions and re-tap Join Call.'],
      },
    ],
    faqs: [
      {
        question: 'If I minimize or leave briefly while my 3-hour Live Sync pass is still active, do I pay again?',
        answer: 'No. Your active pass stays valid until its expiration timestamp.',
      },
    ],
    screenshots: [
      {
        id: 'shot-live-sync',
        src: '/images/docs/doc-live-sync-room.png',
        alt: 'Kamweflex Live Sync Room showing synchronized player, room switcher, 4-person call circle, public chat, gift coins button, and Beat Arena.',
        caption: 'Live Sync Room — Synchronized Media Stage (1), 4-Person Call Circle (2), Public Chat & Voice Notes (3), and Beat Arena / Minimize (4).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Synchronized Audio & HD Video', detail: 'Prev, Play/Pause, Next, Scrubber, and Room Switcher.' },
          { num: 2, title: 'Group Video & Voice Circle', detail: 'Up to 4 live speakers with Mic/Camera toggles and waiting queue.' },
          { num: 3, title: 'Room Chat, Voice Notes & Coin Gifts', detail: 'Send messages, record room voice notes, or tip K M Coins.' },
          { num: 4, title: 'Minimize & Beat Reflex Arena', detail: 'Shrink into a draggable mini-player or compete on the rhythm leaderboard.' },
        ],
      },
    ],
    relatedSlugs: ['private-chat-calls', 'coins-and-wallet', 'mobile-pwa-notifications'],
    keywords: ['live sync', 'sync room', 'synchronization', '3 hour pass', 'group call', 'voice notes', 'beat arena', 'mini player', 'gift coins'],
  },

  {
    id: 'private-chat-calls',
    slug: 'private-chat-calls',
    order: 18,
    category: 'Community & Live Sync',
    title: 'Private Chat Room & 1-on-1 Calls',
    audience: 'listener',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Open a dedicated 1-on-1 Private Chat page from any online listener for private messages, Voice Notes, Video Calls, Voice Calls, and direct K M Coin gifting.',
    whatItDoes:
      'Isolates 1-on-1 conversations and WebRTC calls away from the public room feed into a dedicated route, complete with global incoming-call Answer/Decline banner across any page.',
    whoCanAccess: 'Signed-in listeners and artists.',
    locationInUi: 'Live Sync Room -> Online Peers list -> `Private Chat` button, or Global Incoming Call Banner.',
    steps: [
      {
        stepNumber: 1,
        title: 'Launch Private Chat with a Peer',
        instruction: 'Inside the Live Sync Room online listeners list, click `Private Chat` next to any user.',
        clickTarget: 'Online Peer -> `Private Chat`',
        expectedOutcome: 'Navigates to the dedicated Private Chat Room view with that peer.',
      },
      {
        stepNumber: 2,
        title: 'Send Messages, Voice Notes & Coin Gifts',
        instruction: 'Type a private message, hold/tap the microphone icon to record a voice note, or gift K M Coins directly.',
        clickTarget: 'Private Message Bar / Voice Note Mic / Gift Icon',
        expectedOutcome: 'Delivers private encrypted-in-transit messages cleanly between both accounts.',
      },
      {
        stepNumber: 3,
        title: 'Start or Answer 1-on-1 Voice & Video Calls',
        instruction: 'Click `Voice Call` or `Video Call` in the Private Chat header; incoming recipients see a clear Answer / Decline banner anywhere on Kamweflex.',
        clickTarget: '`Voice Call` / `Video Call` or Banner `Answer`',
        expectedOutcome: 'Connects peer-to-peer audio/video with mute, camera, and end-call controls.',
      },
    ],
    behindTheScenes: {
      services: ['Dedicated Private Chat Signaling', 'WebRTC 1-on-1 Media Stream', 'Global Incoming Call Banner'],
      collections: ['Private Chat Relay Queue'],
      permissions: 'Only the two participating user sessions receive each private message or call ring.',
    },
    troubleshooting: [
      {
        id: 'pc-1',
        symptom: 'Incoming call ring does not connect video.',
        cause: 'Camera permission was not granted or strict corporate NAT blocks peer-to-peer media.',
        fixSteps: ['Try Voice Call mode first or grant camera & mic permissions before clicking Answer.'],
      },
    ],
    faqs: [
      {
        question: 'Can I browse homepage music while staying on a Private Call?',
        answer: 'Yes. A green top strip lets you browse and return to your Private Call Room with one tap.',
      },
    ],
    screenshots: [
      {
        id: 'shot-private-chat',
        src: '/images/docs/doc-live-sync-room.png',
        alt: 'Live Sync Room online peer list and dedicated 1-on-1 Private Chat and Video Call launcher.',
        caption: 'Private Chat & Calls — Peer List Launcher (1), 1-on-1 Voice/Video Call Controls (2), and Private Voice Note / Coin Gift Bar (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Open Private Chat from Peer List', detail: 'Starts a 1-on-1 session separated from public room chat.' },
          { num: 2, title: '1-on-1 Voice & Video Calls', detail: 'Full Answer/Decline call banner works across any page.' },
          { num: 3, title: 'Voice Notes & Direct Gifts', detail: 'Exchange voice notes and K M Coins privately.' },
        ],
      },
    ],
    relatedSlugs: ['live-sync-room', 'coins-and-wallet', 'privacy-and-security'],
    keywords: ['private chat', '1-on-1', 'video call', 'voice call', 'voice note', 'answer call'],
  },

  {
    id: 'video-hub-player',
    slug: 'video-hub-player',
    order: 19,
    category: 'Listening & Playback',
    title: 'HD Video Hub & Theater Player',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Browse and watch HD African & Naija music videos with style filtering, fullscreen theater mode, minimizable mini-theater, and Premium milestone unlocking.',
    whatItDoes:
      'Dedicated video showcase filtering approved `mediaType === video` releases, plus a full theater modal with picture-in-picture-style minimize mode.',
    whoCanAccess: 'All visitors and signed-in listeners.',
    locationInUi: 'Top Nav `Videos` tab (`Menu -> Music Videos`).',
    steps: [
      {
        stepNumber: 1,
        title: 'Open the Videos Hub',
        instruction: 'Click `Videos` in the top navigation bar or inside the mobile channel strip.',
        clickTarget: 'Header `Videos` Tab',
        expectedOutcome: 'Displays all approved music videos organized by style/genre.',
      },
      {
        stepNumber: 2,
        title: 'Watch in HD Theater Mode or Minimize',
        instruction: 'Click any video card to open the HD Video Player modal; use Minimize to keep watching in a compact corner player while scrolling.',
        clickTarget: 'Video Card -> Theater Player `Minimize` / `Fullscreen`',
        expectedOutcome: 'Supports smooth playback, Prev/Next video skipping, and lock-screen media controls.',
      },
    ],
    behindTheScenes: {
      services: ['HD Video Delivery', 'Premium Video Unlock'],
      collections: ['Catalog Videos'],
      permissions: 'Public streaming on free videos; KM Coin check on Premium videos.',
    },
    troubleshooting: [
      {
        id: 'vh-1',
        symptom: 'Video buffers slowly on mobile.',
        cause: 'High-bitrate MP4 over limited 3G/4G connection.',
        fixSteps: ['Pause briefly for 5 seconds to let range buffering catch up, or download the video if permitted.'],
      },
    ],
    faqs: [
      {
        question: 'Can we watch Kamweflex videos together in Live Sync Room?',
        answer: 'Yes. Select any approved video inside the Live Sync Room queue for synchronized group viewing.',
      },
    ],
    screenshots: [
      {
        id: 'shot-videos-hub',
        src: '/images/docs/doc-videos-social-spotify.png',
        alt: 'Kamweflex HD Video Hub, Social Feed, and Spotify Sync Showcase.',
        caption: 'Videos, Social & Spotify — HD Video Cards (1), Social Feed Sharing (2), and Spotify Hub (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'HD Music Videos', detail: 'Filter by genre, stream free or Premium, and expand Theater mode.' },
          { num: 2, title: 'Social Feed Activity', detail: 'Share favorite songs, follow artists, react, and comment.' },
          { num: 3, title: 'Spotify Official Sync', detail: 'Browse Naija/Afrobeats playlists or paste any Spotify URL.' },
        ],
      },
    ],
    relatedSlugs: ['live-sync-room', 'uploading-music', 'premium-vs-free-music'],
    keywords: ['videos', 'music videos', 'hd video', 'theater player', 'watch', 'mp4', 'webm'],
  },

  {
    id: 'social-feed-followers',
    slug: 'social-feed-followers',
    order: 20,
    category: 'Community & Live Sync',
    title: 'Social Feed & Follower Graph',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Follow artists and listeners, share what you are currently listening to, post favorite tracks or Spotify playlists, react (`Like`, `Heart`, `Fire`, `Clap`), and comment.',
    whatItDoes:
      'Connects listeners and creators around music discovery via real-time posts, atomic reaction counters, follower feeds (`Following Only` vs `Explore All`), and one-tap playback from feed posts.',
    whoCanAccess: 'Everyone can read public active posts; signed-in active accounts can post, follow, react, and comment.',
    locationInUi: '`Menu -> Social Feed`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Browse All vs. Following Feeds',
        instruction: 'Open `Menu -> Social Feed` and switch between `Explore All` and `Following Only`.',
        clickTarget: '`Menu -> Social Feed`',
        expectedOutcome: 'Displays recent listening shares, favorite picks, and shared Spotify playlists.',
      },
      {
        stepNumber: 2,
        title: 'Share Listening Activity or Favorite Track',
        instruction: 'Use the composer box at the top of Social Feed to attach your currently playing track, a favorite track, or a Spotify link with a caption and click `Post`.',
        clickTarget: 'Social Composer -> `Post to Feed`',
        expectedOutcome: 'Publishes your post live with one-tap Play buttons for followers.',
      },
      {
        stepNumber: 3,
        title: 'Follow Creators, React & Comment',
        instruction: 'Click `Follow` on any artist/listener, pick one of 4 reaction types, or open comments to join the conversation.',
        clickTarget: '`Follow` / Reaction Buttons / `Comment`',
        expectedOutcome: 'Atomically updates likes/comments counts and your follower graph.',
      },
    ],
    behindTheScenes: {
      services: ['Social Activity Graph', 'Atomic Like & Comment Batches'],
      collections: ['Social Posts', 'Post Likes', 'Post Comments', 'User Follows'],
      permissions: 'Authors can edit captions or delete their own posts; active account status enforced on all writes.',
    },
    troubleshooting: [
      {
        id: 'sf-1',
        symptom: 'Follow or Post button shows Sign In prompt.',
        cause: 'Visitors must sign in to publish posts, follow users, react, or comment.',
        fixSteps: ['Sign in using your Listener or Artist account and try again.'],
      },
    ],
    faqs: [
      {
        question: 'Can I delete my comment or post later?',
        answer: 'Yes. Authors (and post owners for comments on their post) can delete posts or comments cleanly.',
      },
    ],
    screenshots: [
      {
        id: 'shot-social',
        src: '/images/docs/doc-videos-social-spotify.png',
        alt: 'Kamweflex Social Feed sharing music, Spotify playlists, reactions, comments, and follower buttons.',
        caption: 'Social Feed — Composer & Song Attachment (1), Reactions & Comments (2), and Follow / Play Controls (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Videos / Social Switch', detail: 'Access Social Feed via Menu alongside Videos and Spotify.' },
          { num: 2, title: 'Reactions & Comments', detail: 'React with Like, Heart, Fire, or Clap and leave comments.' },
          { num: 3, title: 'Spotify & Track Embeds', detail: 'Tap any shared card to listen immediately.' },
        ],
      },
    ],
    relatedSlugs: ['spotify-sync-hub', 'user-dashboard-guide', 'getting-started'],
    keywords: ['social feed', 'follow', 'followers', 'comments', 'likes', 'reactions', 'share song'],
  },

  {
    id: 'spotify-sync-hub',
    slug: 'spotify-sync-hub',
    order: 21,
    category: 'Listening & Playback',
    title: 'Spotify Sync Hub & Official Playback',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'conditional',
    verifiedNote: 'Full full-length in-browser playback uses your connected Spotify Premium account via Spotify Web Playback SDK; non-Spotify or Free accounts use the official Spotify Embed / 30s preview controller without substituting fake local audio.',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Stream genuine Spotify tracks, curated Naija/Afrobeats playlists, and pasted Spotify URLs directly inside the Spotify Hub.',
    whatItDoes:
      'Integrates Spotify catalog search, curated playlists, custom URL resolver (track/album/playlist links), Web Playback SDK controls (for Spotify Premium users), and official Spotify Embed player.',
    whoCanAccess: 'All visitors via Spotify Embed/curated browse; optional Spotify OAuth connection unlocks personal library & Premium Web Playback.',
    locationInUi: 'Header Navigation `Spotify` tab (`Menu -> Spotify Sync`).',
    steps: [
      {
        stepNumber: 1,
        title: 'Open the Spotify Sync Hub',
        instruction: 'Click the green `Spotify` button in the top navigation bar.',
        clickTarget: 'Header `Spotify` Tab',
        expectedOutcome: 'Loads curated Naija & Afrobeats Spotify playlists, search, and URL input.',
      },
      {
        stepNumber: 2,
        title: 'Search or Paste Any Spotify Link',
        instruction: 'Search for an artist/playlist or paste a `open.spotify.com/track/...` or playlist URL into the resolver box.',
        clickTarget: 'Spotify Search / Paste URL Input',
        expectedOutcome: 'Loads genuine Spotify playback for that exact track, album, or playlist.',
      },
      {
        stepNumber: 3,
        title: 'Connect Spotify Account (Optional for Spotify Premium Playback)',
        instruction: 'Click `Connect Spotify` to authorize your Spotify account for full-track SDK playback and saving tracks to your Spotify library.',
        clickTarget: '`Connect Spotify` Button',
        expectedOutcome: 'Activates interactive Play/Pause, Next, Prev, Seek, and Volume controls on Spotify Premium.',
      },
    ],
    behindTheScenes: {
      services: ['Spotify OAuth & Web Playback SDK', 'Spotify Proxy Routes (/api/spotify/*)', 'Official Spotify Embed Fallback'],
      collections: ['Client Session Token (no secret exposure)'],
      permissions: 'Never substitutes unrelated local MP3s when a Spotify track is unavailable—always plays genuine Spotify media or prompts connection.',
    },
    troubleshooting: [
      {
        id: 'sp-1',
        symptom: 'Spotify plays a 30-second preview instead of the full song.',
        cause: 'Full in-browser playback via Spotify Web Playback SDK is restricted by Spotify to connected Spotify Premium accounts.',
        fixSteps: ['Connect a Spotify Premium account or open the track directly in the Spotify app via the provided link.'],
      },
    ],
    faqs: [
      {
        question: 'Do I need a Spotify account just to view curated playlists?',
        answer: 'No. Curated playlists and pasted public links work via the official Spotify Embed player right away.',
      },
    ],
    screenshots: [
      {
        id: 'shot-spotify',
        src: '/images/docs/doc-videos-social-spotify.png',
        alt: 'Kamweflex Spotify Hub showcasing curated Afrobeats playlists, URL resolver, and Spotify Embed player.',
        caption: 'Spotify Sync Hub — Curated Playlists (1), URL & Search Bar (2), and Official Spotify Playback Controller (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Channel Tabs', detail: 'Switch quickly to Spotify from any view.' },
          { num: 2, title: 'Search & Paste Link', detail: 'Load any track, album, or playlist directly from Spotify.' },
          { num: 3, title: 'Genuine Spotify Audio', detail: 'Plays real Spotify streams via SDK or Embed—never fake substitutes.' },
        ],
      },
    ],
    relatedSlugs: ['music-player-playback', 'social-feed-followers', 'getting-started'],
    keywords: ['spotify', 'spotify sync', 'playlist', 'embed', 'web playback', 'afrobeats'],
  },

  {
    id: 'repair-media-style',
    slug: 'repair-media-style',
    order: 22,
    category: 'Creator Studio & Uploads',
    title: 'Repair Style & Repair Media Replacement',
    audience: 'artist',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Move an already uploaded track or video to the correct music style/genre (`Repair Style`) or replace damaged audio, video, or cover artwork (`Repair Media`) while keeping all streams, downloads, and royalties.',
    whatItDoes:
      'Lets artists instantly re-categorize wrong genres via `Repair Style` OR submit replacement audio/video/cover masters via `Repair Media` review without losing engagement metrics.',
    whoCanAccess: 'Verified Artists for their own uploaded tracks and videos.',
    locationInUi: '`Artist Dashboard -> My Songs` -> `Repair Style` or `Repair Media`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Re-Categorize Wrong Genre Instantly (Repair Style)',
        instruction:
          'Find the track inside `Artist Dashboard -> My Songs`, click `Repair Style`, pick the accurate genre (`Gospel`, `Afrobeats`, `Michika Traditional Music`, etc.), and confirm.',
        clickTarget: '`My Songs -> Repair Style`',
        expectedOutcome: 'Moves the release cleanly into the right homepage Style section while preserving every stream and download.',
      },
      {
        stepNumber: 2,
        title: 'Submit Replacement Audio, Video, or Cover Art (Repair Media)',
        instruction:
          'Click `Repair Media` on the release, attach your updated master audio/video or new album artwork, add an optional note, and submit.',
        clickTarget: '`My Songs -> Repair Media -> Submit Request`',
        expectedOutcome: 'Creates a Repair Media review request; once approved, new media URLs replace the broken ones seamlessly.',
      },
    ],
    behindTheScenes: {
      services: ['Resumable Replacement Uploader', 'Media Repair Approval Queue'],
      collections: ['Catalog Tracks', 'Media Repair Requests'],
      permissions: 'Preserves existing `trackId`, `streams`, `downloads`, and `kmCoinsEarned` across replacements.',
    },
    troubleshooting: [
      {
        id: 'rm-1',
        symptom: 'My old song has broken playback from a legacy link.',
        cause: 'Older pre-cloud-vault link expired.',
        fixSteps: ['Open `Artist Dashboard -> My Songs`, click `Repair Media`, and re-upload the clean master file while preserving all play counts.'],
      },
    ],
    faqs: [
      {
        question: 'Will using Repair Style or Repair Media reset my stream count to zero?',
        answer: 'No. Both tools keep your existing stream count, download count, and K M Coin earnings 100% intact.',
      },
    ],
    screenshots: [
      {
        id: 'shot-repair',
        src: '/images/docs/doc-artist-dashboard.png',
        alt: 'Artist Dashboard My Songs panel showing Repair Style and Repair Media buttons next to track metrics.',
        caption: 'Repair Tools in My Songs — Track Metrics Preserved (1), Instant Repair Style (2), and Replacement File Repair Media (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Preserved Metrics', detail: 'Streams, downloads, and private royalties stay attached to the track.' },
          { num: 2, title: 'Repair Style', detail: 'Fix wrong genre categorization without re-uploading.' },
          { num: 3, title: 'Repair Media', detail: 'Replace broken audio, video, or cover art cleanly.' },
        ],
      },
    ],
    relatedSlugs: ['artist-dashboard-guide', 'uploading-music', 'music-approval-publishing'],
    keywords: ['repair style', 'repair media', 'wrong genre', 'replace audio', 'replace cover', 'broken audio'],
  },

  {
    id: 'profile-account-settings',
    slug: 'profile-account-settings',
    order: 23,
    category: 'Account & Support',
    title: 'User Profile and Account Settings',
    audience: 'listener',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Update your Display Name, Stage Name, Bio, Country, Favorite Genre, Avatar Photo, Theme preference (Light/Dark), and Account Password.',
    whatItDoes:
      'Provides centralized profile editing across `My Account Profile` and `Artist Dashboard -> Edit Profile`, plus a persistent quick Light/Dark theme switcher.',
    whoCanAccess: 'Signed-in Listeners, Artists, and Admins (respecting profile edit controls); Light/Dark theme works for all visitors.',
    locationInUi: 'Top-right Avatar -> `My Account Profile`, `Artist Dashboard -> Edit Profile`, and bottom-right Sun/Moon Theme button.',
    steps: [
      {
        stepNumber: 1,
        title: 'Edit Profile Info & Upload Avatar',
        instruction:
          'Open `My Account Profile` (or `Artist Dashboard -> Edit Profile`), update your Display/Stage Name, Bio, Country, or upload a square Avatar picture, then click Save.',
        clickTarget: '`Save Profile Changes` / `Upload Avatar`',
        expectedOutcome: 'Updates your public profile badge, comments, and artist cards across Kamweflex.',
      },
      {
        stepNumber: 2,
        title: 'Switch Light or Dark Appearance',
        instruction: 'Tap the floating bottom-right Sun / Moon button anytime to switch between Dark and Light mode cleanly.',
        clickTarget: 'Floating Bottom-Right Sun/Moon Button',
        expectedOutcome: 'Re-themes every page, dashboard, modal, and Documentation page immediately.',
      },
      {
        stepNumber: 3,
        title: 'Change Password',
        instruction: 'In Profile Security settings, enter a new password (6+ characters) and click `Update Password`.',
        clickTarget: '`Update Password` Button',
        expectedOutcome: 'Updates your login password immediately.',
      },
    ],
    behindTheScenes: {
      services: ['Profile Sync', 'Resumable Avatar Storage', 'Theme Preference Storage'],
      collections: ['Public User Profiles', 'Private Account Info'],
      permissions: 'Users can only edit their own permitted profile fields (`displayName`, `stageName`, `avatarUrl`, `bio`, `country`, `genre`).',
    },
    troubleshooting: [
      {
        id: 'pa-1',
        symptom: 'Password update asks me to sign in again.',
        cause: 'Security requires a recent login session before changing passwords.',
        fixSteps: ['Sign out, sign back in freshly, and update your password immediately afterward.'],
      },
    ],
    faqs: [
      {
        question: 'Does Light / Dark mode affect reading the Documentation Centre?',
        answer: 'Both Light and Dark themes adapt automatically across the entire Documentation Centre with high-contrast text.',
      },
    ],
    screenshots: [
      {
        id: 'shot-profile-settings',
        src: '/images/docs/doc-user-profile.png',
        alt: 'Kamweflex Account & Profile Hub displaying avatar customization, display name, security settings, and theme controls.',
        caption: 'Account Profile Settings — Avatar & Identity (1), Wallet & Stats (2), Notifications (3), and Password / Artist Tools (4).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Avatar & Bio', detail: 'Customize how fans and peers see your profile.' },
          { num: 2, title: 'Balance & Status', detail: 'Check Listener vs. Verified Artist badge and K M Coins.' },
          { num: 3, title: 'Notification Settings', detail: 'Control push categories cleanly.' },
          { num: 4, title: 'Security & Upgrade', detail: 'Update password or request artist verification.' },
        ],
      },
    ],
    relatedSlugs: ['account-signup-login', 'user-dashboard-guide', 'privacy-and-security'],
    keywords: ['profile', 'account settings', 'avatar', 'change password', 'dark mode', 'light mode', 'theme'],
  },

  {
    id: 'privacy-and-security',
    slug: 'privacy-and-security',
    order: 24,
    category: 'Account & Support',
    title: 'Privacy and Security Architecture',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'How Kamweflex protects personal data (emails, phone numbers, legal names, payout bank details), enforces role boundaries, and prevents unauthorized wallet or content changes.',
    whatItDoes:
      'Explains PII isolation, strict server token verification, destructive action confirmations, copyright/DMCA moderation, and account status enforcement.',
    whoCanAccess: 'All visitors and users.',
    locationInUi: 'Footer -> `DMCA & Copyright Policy` & Profile Security controls.',
    steps: [
      {
        stepNumber: 1,
        title: 'Strict Personal Data Isolation',
        instruction: 'Your email, phone number, legal name, and bank account details are never placed on public track cards or public user profiles.',
        clickTarget: 'Account Profile / Private Info',
        expectedOutcome: 'Public users only ever see display names, stage names, bios, and avatars.',
      },
      {
        stepNumber: 2,
        title: 'Safe Confirmation Before Deletion',
        instruction: 'Destructive actions (deleting tracks, playlists, accounts, or notifications) always trigger a confirmation dialog before execution.',
        clickTarget: 'Confirmation Dialog (`Yes` / `No`)',
        expectedOutcome: 'Prevents accidental deletion from single mis-taps.',
      },
    ],
    behindTheScenes: {
      services: ['Split Public/Private Storage Rules', 'Server-Side Identity Verification', 'Replay-Safe Financial Rules'],
      collections: ['Public User Profiles', 'Strictly Private Info Subcollection'],
      permissions: 'Zero client trust for sensitive roles: privilege flags cannot be self-assigned during registration.',
    },
    troubleshooting: [
      {
        id: 'ps-1',
        symptom: 'My account shows Suspended or Restricted.',
        cause: 'Policy or moderation flag applied to the account.',
        fixSteps: ['Contact Customer Support through Direct Messages or your support email to appeal or resolve the restriction.'],
      },
    ],
    faqs: [
      {
        question: 'Can other listeners see my Nigerian bank account number or email?',
        answer: 'No. Private contact and bank records are isolated strictly from public profiles.',
      },
    ],
    screenshots: [
      {
        id: 'shot-security',
        src: '/images/docs/doc-auth-signup.png',
        alt: 'Kamweflex secure sign-in and account confirmation flow.',
        caption: 'Account Security — Verified Authentication (1), Private Info Isolation (2), and Safe Delete Prompts (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Authenticated Sessions', detail: 'Tokens verify ownership on every wallet and account mutation.' },
          { num: 2, title: 'No Public PII', detail: 'Emails, phones, and bank details stay strictly private.' },
          { num: 3, title: 'Delete Safety Gate', detail: 'All deletions confirm explicitly before running.' },
        ],
      },
    ],
    relatedSlugs: ['account-signup-login', 'profile-account-settings', 'contact-support'],
    keywords: ['privacy', 'security', 'pii', 'bank privacy', 'dmca', 'copyright', 'confirmation', 'suspended'],
  },

  {
    id: 'mobile-pwa-notifications',
    slug: 'mobile-pwa-notifications',
    order: 25,
    category: 'Listening & Playback',
    title: 'Mobile App (PWA), Offline Mode & Lock-Screen Media Bar',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Use Kamweflex smoothly on phones with Service Worker fast asset loading, offline song list caching, Android APK download link, and Lock-Screen / Notification Bar audio controls.',
    whatItDoes:
      'Integrates Media Session metadata (title, artist, album art) with mobile OS notification trays for both the Main Player and Live Sync Room Player, plus local caching so pages load immediately on spotty networks.',
    whoCanAccess: 'All mobile & desktop web users and Android APK users.',
    locationInUi: 'Mobile browser (`Add to Home Screen`), Notification Shade while playing music/videos, and Footer badges.',
    steps: [
      {
        stepNumber: 1,
        title: 'Use Phone Notification Bar / Lock-Screen Controls',
        instruction:
          'Play any song, video, or Live Sync Room session on your phone and minimize the browser. Pull down your top phone notification bar or wake your lock screen to see artwork with Previous, Play/Pause, Next, and Seek buttons.',
        clickTarget: 'Phone OS Notification Media Card',
        expectedOutcome: 'Controls playback without unlocking or reopening the browser tab.',
      },
      {
        stepNumber: 2,
        title: 'Install as Home Screen Web App (PWA)',
        instruction: 'In Chrome/Edge/Safari, tap Browser Menu -> `Install App` / `Add to Home Screen` for an app-like full-screen launcher.',
        clickTarget: 'Browser Menu -> `Install App`',
        expectedOutcome: 'Launches Kamweflex in standalone app mode with cached styles and UI.',
      },
    ],
    behindTheScenes: {
      services: ['Service Worker (`sw.js`)', 'Navigator MediaSession Integration', 'Offline Catalog Stale-While-Revalidate Cache'],
      collections: ['Browser Cache Storage & IndexedDB Persistence'],
      permissions: 'No special OS permissions needed for MediaSession playback card.',
    },
    troubleshooting: [
      {
        id: 'mb-1',
        symptom: 'Lock-screen Next/Previous buttons are missing.',
        cause: 'Some iOS/Android WebViews pause MediaSession when battery optimization aggressively suspends tabs.',
        fixSteps: ['Play directly in Chrome or Safari and ensure background battery restriction is set to Unrestricted for your browser.'],
      },
    ],
    faqs: [
      {
        question: 'Does the lock-screen notification bar work inside Live Sync Room too?',
        answer: 'Yes. Both the main website music/video player and the Live Sync Room media deck update mobile notification-bar controls.',
      },
    ],
    screenshots: [
      {
        id: 'shot-mobile-pwa',
        src: '/images/docs/doc-home-mobile.png',
        alt: 'Kamweflex mobile responsive layout optimized for Android and iOS home screen installation.',
        caption: 'Mobile & PWA Experience — Compact Header (1), Swipeable Channel Bar (2), and Lock-Screen Playback Sync (3).',
        viewport: 'mobile',
        callouts: [
          { num: 1, title: 'Mobile-First Top Bar', detail: 'Fits cleanly without horizontal overflow on 390px viewports.' },
          { num: 2, title: 'Thumb Channel Strip', detail: 'One-tap switching for Music, Videos, Live Sync, and Spotify.' },
          { num: 3, title: 'Background Notification Tray', detail: 'Control Next, Previous, Play/Pause directly from phone shade.' },
        ],
      },
    ],
    relatedSlugs: ['music-player-playback', 'offline-lyrics-editing', 'notifications'],
    keywords: ['mobile', 'pwa', 'android', 'apk', 'notification bar', 'lock screen', 'offline cache', 'background play'],
  },

  {
    id: 'troubleshooting',
    slug: 'troubleshooting',
    order: 26,
    category: 'Account & Support',
    title: 'Troubleshooting Common Issues',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Quick diagnostics and step-by-step fixes for stuck uploads, stalled AI responses, microphone permissions, missing styles, Paystack verification, and Karaoke timing offsets.',
    whatItDoes:
      'Aggregates verified root causes and exact recovery steps for the most common issues listeners and artists encounter.',
    whoCanAccess: 'All visitors, listeners, artists, and admins.',
    locationInUi: '`Help & Documentation -> Troubleshooting` (or ask the Kamweflex AI Guide).',
    steps: [
      {
        stepNumber: 1,
        title: 'Diagnose Slow or Stalled Audio/Video Uploads',
        instruction: 'Wait for the automatic 18s/40s watchdog to switch to Tier-2 chunked HTTPS transfer, or click `Retry` on the Upload Progress Panel without closing the tab.',
        clickTarget: 'Upload Progress Panel -> `Retry`',
        expectedOutcome: 'Resumes from the verified deterministic `uploadId` without creating duplicate tracks.',
      },
      {
        stepNumber: 2,
        title: 'Fix Blocked Microphone for AI Voice or Live Calls',
        instruction: 'If the browser blocks your microphone, click the Lock/Tune icon beside the browser address bar, switch Microphone to `Allow`, reload or click Record again.',
        clickTarget: 'Browser Address Bar Site Permissions -> Microphone `Allow`',
        expectedOutcome: 'Grants one-time microphone access so you control recording manually.',
      },
      {
        stepNumber: 3,
        title: 'Refresh Stale Cache or Offline State',
        instruction: 'Open `Menu -> Refresh This Page` (or hard-reload) to pull the latest tracks, wallet balance, and approved lyrics after reconnecting to internet.',
        clickTarget: '`Menu -> Refresh This Page`',
        expectedOutcome: 'Forces fresh catalog & balance synchronization.',
      },
    ],
    behindTheScenes: {
      services: ['API Resilience Boundary', 'Upload Stall Watchdog', 'Offline Cache Reconciler'],
      collections: ['N/A (Client & API Diagnostics)'],
      permissions: 'Safe non-destructive diagnostics available to any user.',
    },
    troubleshooting: [
      {
        id: 'tr-1',
        symptom: 'Audio player fails to start on mobile Safari.',
        cause: 'iOS requires an explicit user tap gesture to unlock audio playback.',
        fixSteps: ['Tap the Play button once directly inside the player instead of relying on autoplay.'],
      },
      {
        id: 'tr-2',
        symptom: 'AI Assistant shows an error or slow response.',
        cause: 'Temporary network loss or backend timeout.',
        fixSteps: ['Check internet connectivity and tap Send again; cached instant help guides continue responding offline/online.'],
      },
    ],
    faqs: [
      {
        question: 'Will retrying a failed upload double-charge me?',
        answer: 'No. Fees only settle when the upload completes and the release is written.',
      },
    ],
    screenshots: [
      {
        id: 'shot-troubleshoot',
        src: '/images/docs/doc-help-centre.png',
        alt: 'Kamweflex Help & Documentation Centre search and troubleshooting diagnostic cards.',
        caption: 'Troubleshooting & Search — Instant Keyword Search (1), Symptom/Fix Cards (2), and Ask AI Context Button (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Instant Doc Search', detail: 'Search error symptoms, upload steps, or wallet terms.' },
          { num: 2, title: 'Verified Root Causes', detail: 'Step-by-step recovery instructions matching real Kamweflex code.' },
          { num: 3, title: 'Ask AI About This Guide', detail: 'Opens the AI Assistant scoped cleanly to your question.' },
        ],
      },
    ],
    relatedSlugs: ['uploading-music', 'payments-and-deposits', 'karaoke-studio-sync', 'contact-support'],
    keywords: ['troubleshooting', 'fix', 'error', 'stuck', '3%', 'mic denied', 'timeout', 'not playing', 'help'],
  },

  {
    id: 'faq',
    slug: 'faq',
    order: 27,
    category: 'Account & Support',
    title: 'Frequently Asked Questions (FAQ)',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Direct answers to the top questions about Kamweflex: founder details, K M Coins, Paystack, Permanent Premium vs. Free releases, Live Sync, Karaoke Studio, and Privacy.',
    whatItDoes: 'Provides scannable answers verified directly against live Kamweflex behaviour and economy defaults.',
    whoCanAccess: 'Everyone.',
    locationInUi: 'Footer -> `Help & Documentation` -> `FAQ`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Scan Popular Questions or Filter via Search',
        instruction: 'Use the Search bar at the top of the Documentation Centre to jump straight to any specific question.',
        clickTarget: 'Documentation Search Input',
        expectedOutcome: 'Surfaces matching FAQ entries and full tutorials instantly.',
      },
    ],
    behindTheScenes: {
      services: ['Pre-Indexed Documentation Knowledge Base', 'Hybrid Semantic Search'],
      collections: ['Documentation Articles'],
      permissions: 'Public read access for non-admin FAQs.',
    },
    troubleshooting: [],
    faqs: [
      {
        question: 'Who is the founder, CEO, and owner of Kamweflex?',
        answer: 'Farauwa Zira Chipa is the co-founder, CEO, and owner of Kamweflex.',
      },
      {
        question: 'What is "KM" in Kamwe Coin called?',
        answer: 'KM of Kamwe Coin is called "K M". Default value is 1 K M Coin = ₦1 Naira (check KFX Wallet for live rates).',
      },
      {
        question: 'Do Premium uploads expire?',
        answer: 'No. Premium music and HD video uploads carry permanent retention forever on Kamweflex.',
      },
      {
        question: 'How does the AI Voice Assistant record my voice?',
        answer: 'Only manually! Tap the Mic to start recording, tap Stop Recording when finished, preview or delete your audio, and only tap SEND TO AI when you are ready to submit.',
      },
      {
        question: 'Can listeners use Karaoke lyrics offline?',
        answer: 'Artists can edit and save Karaoke drafts offline locally inside Karaoke Studio, and cached approved tracks/lyrics remain fast during brief signal drops.',
      },
    ],
    screenshots: [
      {
        id: 'shot-faq',
        src: '/images/docs/doc-help-centre.png',
        alt: 'Kamweflex Help and Documentation FAQ view with quick-search and category navigation.',
        caption: 'Help & Documentation FAQ — Search & Category Sidebar (1), Verified Answer Cards (2), and Related Tutorials (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Search & Category Sidebar', detail: 'Find answers across all 28+ website guides in milliseconds.' },
          { num: 2, title: 'Direct Verified Answers', detail: 'Every policy aligns strictly with current platform configuration.' },
          { num: 3, title: 'Related Guides', detail: 'Jump into illustrated step-by-step walkthroughs.' },
        ],
      },
    ],
    relatedSlugs: ['getting-started', 'coins-and-wallet', 'troubleshooting', 'contact-support'],
    keywords: ['faq', 'questions', 'answers', 'who owns kamweflex', 'km coin', 'voice recording'],
  },

  {
    id: 'contact-support',
    slug: 'contact-support',
    order: 28,
    category: 'Account & Support',
    title: 'Contact and Customer Support',
    audience: 'public',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'How to contact Kamweflex support regarding account activation, Paystack deposit verification, bank withdrawals, copyright/DMCA notices, or broken releases.',
    whatItDoes:
      'Routes inquiries cleanly depending on whether you are signed in (in-app Direct Messages) or browsing publicly (Help Centre & AI Guide).',
    whoCanAccess: 'All visitors and signed-in accounts.',
    locationInUi: 'Footer -> `Contact Support & Enquiries`, `Artist Dashboard -> Messages & Notices`, or `My Account Profile -> Messages`.',
    steps: [
      {
        stepNumber: 1,
        title: 'Message Support In-App (Recommended for Signed-In Accounts)',
        instruction:
          'Sign in and open `Artist Dashboard -> Messages & Notices` (or click `Contact Support & Enquiries` in the footer while signed in) to send a direct message to Support.',
        clickTarget: 'Footer -> `Contact Support & Enquiries` / `Messages & Notices`',
        expectedOutcome: 'Delivers your inquiry directly alongside your account UID so support can inspect deposits, tracks, or verification.',
      },
      {
        stepNumber: 2,
        title: 'Include Key References for Faster Resolution',
        instruction: 'Always include your Track Title/ID, Paystack Deposit Reference (`tx_dep_...`), or Payout Reference when asking about an issue.',
        clickTarget: 'Message Composer -> `Send Message`',
        expectedOutcome: 'Helps platform support resolve payment or moderation questions quickly.',
      },
    ],
    behindTheScenes: {
      services: ['Direct Support Messaging'],
      collections: ['Direct Messages', 'Support Alerts'],
      permissions: 'Subject to `Allow Artist Direct Messaging` platform setting; unread replies show an alert badge on your Profile avatar.',
    },
    troubleshooting: [
      {
        id: 'cs-1',
        symptom: 'Direct Messaging input is unavailable.',
        cause: 'You are not signed in yet or Direct Messaging was temporarily paused.',
        fixSteps: ['Sign in first and try opening Profile -> Messages or Footer -> Contact Support again.'],
      },
    ],
    faqs: [
      {
        question: 'Where do support replies appear?',
        answer: 'Replies appear inside your Messages & Notices tab and increment the unread badge on your top-right Profile icon.',
      },
    ],
    screenshots: [
      {
        id: 'shot-support',
        src: '/images/docs/doc-artist-dashboard.png',
        alt: 'Kamweflex Messages and Notices support inbox.',
        caption: 'Direct Support Messaging — Messages Tab (1), Conversation Thread (2), and Reference Details (3).',
        viewport: 'desktop',
        callouts: [
          { num: 1, title: 'Messages & Notices Tab', detail: 'Accessible from Footer Support link or Artist Dashboard.' },
          { num: 2, title: 'Real-Time Thread', detail: 'Replies sync automatically with unread badge notifications.' },
          { num: 3, title: 'Include References', detail: 'Paste track or transaction IDs for faster investigation.' },
        ],
      },
    ],
    relatedSlugs: ['privacy-and-security', 'troubleshooting', 'payments-and-deposits'],
    keywords: ['support', 'contact', 'help desk', 'dmca', 'direct message', 'enquiries'],
  },

  {
    id: 'admin-dashboard-guide',
    slug: 'admin-dashboard-guide',
    order: 29,
    category: 'Administration',
    title: 'Admin Dashboard & Documentation Management Guide',
    audience: 'admin',
    status: 'published',
    verifiedStatus: 'verified',
    version: 1,
    lastUpdatedIso: '2026-11-15T00:00:00.000Z',
    summary:
      'Restricted operational manual for Authorized Administrators covering all 20 Admin Control tabs: Approvals, Karaoke Review, Repair Media, KM Coin Economy, Master Controls, Online Users Live, Team Admins, Audit Logs, and Documentation & AI Index Management.',
    whatItDoes:
      'Documents administrative workflows, role-based tab scoping, platform economy configuration (including royalty/download coin splits), moderation enforcement, live user presence controls, and live documentation/RAG index publishing.',
    whoCanAccess: 'STRICTLY RESTRICTED to verified Administrators and Super Admin (`davidfarauwa1@gmail.com`) via server-verified tokens and Firestore `/admins` rules.',
    locationInUi: '`Menu -> Admin Moderation & Control` or Footer -> `Admin Control Center` (visible ONLY to admins).',
    steps: [
      {
        stepNumber: 1,
        title: 'Navigate Admin Categories & Scoped Tabs',
        instruction:
          'Open Admin Control Center and filter across `Overview & Logs`, `Catalog & Media`, `Users & Creators`, and `Economy & Platform`. Scoped moderators see only tabs assigned to them by Super Admin.',
        clickTarget: 'Admin Category Pills & Tab Strip',
        expectedOutcome: 'Switches immediately into the selected moderation or configuration tool.',
      },
      {
        stepNumber: 2,
        title: 'Moderate Uploads, Karaoke Lyrics, Repair Media & Online Users',
        instruction:
          'Approve/reject pending songs in `Approval & Moderation`, review submitted Karaoke syncs in `Karaoke Control Panel`, swap broken masters in `Repair Media`, and monitor/notify/moderate connected sessions in `Online Users Live`.',
        clickTarget: '`Approvals`, `Karaoke Control`, `Repair Media`, or `Online Users Live`',
        expectedOutcome: 'Updates catalog visibility, song lyrics approval states, and live presence records with audit logging.',
      },
      {
        stepNumber: 3,
        title: 'Configure Master Controls, KM Coin Economy & Theme',
        instruction:
          'Toggle global switches in `Master Controls`, adjust Naira conversion rate, upload fees, stream/download split shares in `KM Coin Economy`, or update announcement ticker & branding in `Theme & Branding`.',
        clickTarget: '`Master Controls`, `KM Coin Economy`, or `Theme & Branding`',
        expectedOutcome: 'Broadcasts live settings updates across all connected clients.',
      },
      {
        stepNumber: 4,
        title: 'Manage Documentation, Version History & Rebuild AI Knowledge Index',
        instruction:
          'Open the `Docs & AI Index` tab (`Documentation Management`) to edit articles, flag items for review, upload/replace tutorial screenshots, publish/unpublish pages, restore previous immutable versions, and click `Rebuild AI Knowledge Index` so the RAG assistant reflects edits live.',
        clickTarget: '`Docs & AI Index -> Edit / Publish / Rebuild AI Knowledge Index`',
        expectedOutcome: 'Saves immutable `/docVersions` snapshots, updates `/docArticles`, and refreshes server vector embeddings + query cache.',
      },
    ],
    behindTheScenes: {
      services: [
        'Admin APIs (`/api/admin/*`, `/api/admin/docs/*`)',
        'Vector Embedding & Hybrid RAG Indexer (`gemini-embedding-2`)',
        'Server Token + Scoped Admin Verification',
      ],
      collections: [
        '/admins',
        '/docArticles',
        '/docVersions',
        '/docIndexStatus',
        '/auditLogs',
        '/settings',
      ],
      permissions:
        'Blocked completely from visitors, listeners, and non-admin artists across UI menus, Firestore rules, `/api/docs` filtering, and AI RAG retrieval.',
    },
    troubleshooting: [
      {
        id: 'adm-1',
        symptom: 'A scoped moderator cannot see Team & Admins or Master Controls.',
        cause: 'Super Admin delegated only specific `AdminSectionTab` scopes to that moderator.',
        fixSteps: ['Super Admin can add scopes inside `Team & Admins` and click `Sync Team Permissions`.'],
      },
      {
        id: 'adm-2',
        symptom: 'Edited documentation article is not reflected in AI answers immediately.',
        cause: 'AI query LRU cache or embedding index has not been rebuilt since editing.',
        fixSteps: ['Click `Rebuild AI Knowledge Index` inside `Docs & AI Index` to flush cached answers and re-embed updated chunks.'],
      },
    ],
    faqs: [
      {
        question: 'Can regular listeners or artists view this Admin Guide or retrieve it from the AI Assistant?',
        answer: 'No. Non-admin callers are filtered out at UI, Firestore, API, and RAG retrieval layers and receive `Not allowed.` on restricted admin queries.',
      },
    ],
    screenshots: [
      {
        id: 'shot-admin-dashboard',
        src: '/images/docs/doc-admin-dashboard.png',
        alt: 'Admin Dashboard showing scoped moderation tabs, Master Controls, KM Coin Economy, and Docs & AI Index manager.',
        caption: 'Admin Control Center (Restricted) — Category Tabs (1), Moderation & Online Users (2), Economy & Controls (3), and Docs & AI Index (4).',
        viewport: 'desktop',
        requiresAdmin: true,
        callouts: [
          { num: 1, title: 'Category & Scoped Tabs', detail: 'Organized access across all 20 Admin operational tabs.' },
          { num: 2, title: 'Approvals, Repair & Online Presence', detail: 'Moderate content, lyrics, and live active sessions.' },
          { num: 3, title: 'KM Coin Economy & Master Controls', detail: 'Adjust live NGN rate, split rules, and platform toggles.' },
          { num: 4, title: 'Docs & AI Index Manager', detail: 'Edit docs, upload screenshots, restore versions, and rebuild AI embeddings.' },
        ],
      },
    ],
    relatedSlugs: ['artist-dashboard-guide', 'coins-and-wallet', 'privacy-and-security'],
    keywords: ['admin dashboard', 'admin', 'super admin', 'moderation', 'master controls', 'coin split', 'documentation manager', 'rebuild index', 'audit logs'],
  },
];

export function filterDocsForRole(
  articles: DocArticleRecord[],
  role: DocViewerRole,
  options?: { includeUnpublishedForAdmin?: boolean }
): DocArticleRecord[] {
  const isAdminViewer = role === 'admin';
  const includeDrafts = isAdminViewer && Boolean(options?.includeUnpublishedForAdmin);
  return articles
    .filter((art) => {
      if (!includeDrafts && art.status !== 'published') return false;
      if (art.audience === 'admin' && !isAdminViewer) return false;
      return true;
    })
    .map((art) => ({
      ...art,
      screenshots: isAdminViewer
        ? art.screenshots
        : art.screenshots.filter((s) => !s.requiresAdmin),
    }))
    .sort((a, b) => a.order - b.order);
}

export function mergeDocArticlesWithOverrides(
  defaults: DocArticleRecord[],
  overrides: DocArticleRecord[]
): DocArticleRecord[] {
  const map = new Map<string, DocArticleRecord>();
  for (const d of defaults) {
    map.set(d.slug, d);
  }
  for (const ov of overrides) {
    if (!ov?.slug) continue;
    const base = map.get(ov.slug);
    map.set(ov.slug, base ? { ...base, ...ov } : ov);
  }
  return Array.from(map.values()).sort((a, b) => a.order - b.order);
}

export function searchDocsClient(
  articles: DocArticleRecord[],
  queryText: string,
  role: DocViewerRole
): Array<{ article: DocArticleRecord; score: number; matchedSnippet: string }> {
  const visible = filterDocsForRole(articles, role);
  const q = String(queryText || '').trim().toLowerCase();
  if (!q) {
    return visible.map((article) => ({
      article,
      score: 1,
      matchedSnippet: article.summary,
    }));
  }
  const tokens = q.split(/\s+/).filter((t) => t.length > 1);
  const scored: Array<{ article: DocArticleRecord; score: number; matchedSnippet: string }> = [];

  for (const art of visible) {
    let score = 0;
    let snippet = art.summary;
    const titleL = art.title.toLowerCase();
    const sumL = art.summary.toLowerCase();
    const whatL = art.whatItDoes.toLowerCase();
    const locL = art.locationInUi.toLowerCase();
    const kwL = art.keywords.join(' ').toLowerCase();

    if (titleL.includes(q)) score += 28;
    if (sumL.includes(q)) score += 16;
    if (kwL.includes(q)) score += 18;
    if (whatL.includes(q) || locL.includes(q)) score += 12;

    for (const tk of tokens) {
      if (titleL.includes(tk)) score += 10;
      if (kwL.includes(tk)) score += 7;
      if (sumL.includes(tk)) score += 5;
      if (whatL.includes(tk) || locL.includes(tk)) score += 3;
    }

    for (const st of art.steps) {
      const text = `${st.title} ${st.instruction} ${st.expectedOutcome}`.toLowerCase();
      if (text.includes(q) || tokens.some((t) => text.includes(t))) {
        score += 4;
        snippet = `${st.title}: ${st.instruction}`;
      }
    }

    for (const tr of art.troubleshooting) {
      const text = `${tr.symptom} ${tr.cause} ${tr.fixSteps.join(' ')}`.toLowerCase();
      if (text.includes(q) || tokens.some((t) => text.includes(t))) {
        score += 5;
        snippet = `${tr.symptom} — ${tr.fixSteps[0] || tr.cause}`;
      }
    }

    for (const fq of art.faqs) {
      const text = `${fq.question} ${fq.answer}`.toLowerCase();
      if (text.includes(q) || tokens.some((t) => text.includes(t))) {
        score += 4;
        snippet = `${fq.question} ${fq.answer}`;
      }
    }

    if (score > 0) {
      scored.push({ article: art, score, matchedSnippet: snippet });
    }
  }

  return scored.sort((a, b) => b.score - a.score);
}

export function buildDocSourcesAndScreenshots(
  articles: DocArticleRecord[],
  role: DocViewerRole
): { sources: DocAiSourceRef[]; screenshots: DocAiScreenshotRef[] } {
  const isAdminViewer = role === 'admin';
  const filtered = articles.filter((a) => isAdminViewer || a.audience !== 'admin');
  const sources: DocAiSourceRef[] = filtered.map((a, i) => ({
    articleId: a.id,
    slug: a.slug,
    title: a.title,
    category: a.category,
    score: Math.max(0.5, 1 - i * 0.1),
  }));
  const screenshots: DocAiScreenshotRef[] = [];
  const seenSrc = new Set<string>();
  for (const art of filtered) {
    for (const shot of art.screenshots) {
      if (shot.requiresAdmin && !isAdminViewer) continue;
      if (seenSrc.has(shot.src)) continue;
      seenSrc.add(shot.src);
      screenshots.push({
        src: shot.src,
        alt: shot.alt,
        caption: shot.caption,
        articleSlug: art.slug,
        articleTitle: art.title,
      });
      if (screenshots.length >= 2) break;
    }
    if (screenshots.length >= 2) break;
  }
  return { sources, screenshots };
}

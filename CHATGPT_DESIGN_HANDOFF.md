# Kamweflex Architecture & ChatGPT Continuation Handoff

> **Audience**: Senior Engineers, UI Designers, and AI Coding Assistants (including **ChatGPT**) continuing work on Kamweflex across **Web** and **Native Android**.

---

## 1. Platform Identity & Non-Negotiable Architecture Rules

- **Product Name**: **Kamweflex** (`https://kamweflex.com` / `https://kamwefl.netlify.app`)
- **Android Application ID**: `com.kamweflex.app`
- **Web App (`src/`)**: Pure React 19 + TypeScript + Tailwind CSS v4 + Vite SPA served alongside an Express backend (`server.ts` -> `src/server/createApp.ts`) on port `3000`.
- **Native Android App (`android/`)**: **100% Pure Kotlin + Jetpack Compose + Material 3 + Media3 ExoPlayer + Firebase SDK + FCM**.
  - **ZERO WebView Policy**: Never embed `android.webkit.WebView` inside `android/` and never wrap the website as a WebView shell. Both platforms read/write the **exact same Firebase project** in real time.
- **Firebase Production Environment (`firebase-applet-config.json`)**:
  - `projectId`: `kamweflex-bf4ae`
  - `firestoreDatabaseId`: `ai-studio-kamweflex-3a1b0c5d-6a53-4e4c-9e4b-8a971949c167` (**Named Firestore Database — never default to `(default)`!**)
  - `storageBucket`: `kamweflex-bf4ae.firebasestorage.app`
  - `Super Admin`: `davidfarauwa1@gmail.com`

---

## 2. DANGER ZONE — DO NOT BREAK THESE ISOLATED SYSTEMS

When modifying UI/UX styles, screens, layouts, or components (especially in ChatGPT), **NEVER** bypass, inline-replace, or alter the business logic inside these isolated modules:

### 2.1 Isolated Payment Layer (Web & Android)
1. **Web Payment Engine**: `/src/services/paymentGateway.ts`
   - Owns Paystack checkout initialization (`initializeAndLaunchPaystackCheckout`), `@paystack/inline-js` popup/resume + redirect fallback, server verification (`verifyPaystackReferenceWithServer`), Nigerian bank list loading (`fetchPaystackBankDirectory`), 10-digit NUBAN resolution (`resolveNigerianBankAccount`), status polling (`pollPaystackTransactionStatus`), and withdrawal preflight validation (`validateWithdrawalPreflight`).
   - **Rule**: UI components such as `KfxWallet.tsx` and `ArtistDashboard.tsx` call helpers from `paymentGateway.ts` — keep `KfxWallet.tsx` business logic untouched and **never** credit coins on the client without `/api/paystack/verify` confirming payment.
2. **Android Payment Engine**: `/android/app/src/main/java/com/kamweflex/app/KamweflexPaymentEngine.kt`
   - Owns `KAMWEFLEX_DEPOSIT_METHODS` (dedicated single-channel entries: `card`, `bank_transfer`, `ussd`, `bank`, `google_pay`, `qr`, plus `all`), `didPaystackFallbackFromRequested`, `initializeDeposit`, `initializeDepositNaira`, `pollTransactionStatus`, `verifyAndCreditDeposit`, `fetchBanks` (all 294+ live Nigerian Paystack banks, alphanumeric codes `/^[a-zA-Z0-9_-]{1,18}$/`), `resolveBankAccount` (auto 10-digit NUBAN lookup), `extractPaystackReference` (`kamweflex://payment` deep links handled in `MainActivity.kt`), `validateWithdrawalRequest`, and `submitValidatedWithdrawal`.
   - **Rule**: `ProfileAndAuthScreens.kt` (`WalletModal`) implements the 2-step deposit (`amount` in `₦` -> 1-tap direct channel launch on `method` tap -> Chrome Custom Tabs checkout + auto status polling + transparent fallback alert if a channel like `google_pay` is disabled on the merchant Paystack dashboard; zero manual reference code entry) and automatic 10-digit NUBAN verification on Withdraw/Profile — always launch Paystack via `CustomTabsIntent` (ZERO WebView) and verify via `/api/paystack/verify`.
3. **Server Paystack Endpoints** (`/src/server/createApp.ts`):
   - `GET /api/paystack/config`
   - `GET /api/paystack/banks`
   - `GET|POST /api/paystack/resolve-account`
   - `POST /api/paystack/initialize` (`requireAuthenticatedUser`)
   - `GET /auth/paystack/callback`
   - `POST /api/paystack/webhook` (HMAC SHA-512 verified)
   - `GET /api/paystack/status/:reference` (`requireAuthenticatedUser`)
   - `GET|POST /api/paystack/verify` (`requireAuthenticatedUser`)
   - `POST /api/paystack/disburse` (`requireStorageAdmin`)

### 2.2 Playback, Media, System Insets & Deep Link Infrastructure
- **Android Media3 ExoPlayer**: `KamweflexPlaybackService.kt`, `KamweflexPlaybackBus.kt`, `KamweflexPlayerCompose.kt`. Keep foreground `MediaSessionService` notification & lock-screen controls intact.
- **Android Deep Links (`AndroidManifest.xml`)**: Preserve `kamweflex://payment` (Paystack return) and `https://kamweflex.com` intent filters in `MainActivity.kt`.
- **Edge-to-Edge Notch & Cutout Insets**: `MainActivity.kt` calls `enableEdgeToEdge()`, top bars/drawers/bottom bar/players/modals use `.statusBarsPadding()`, `.displayCutoutPadding()`, and `.navigationBarsPadding()`, and full-screen `Dialog`s set `decorFitsSystemWindows = false` so UI never collides with top notches or system bars.
- **Admin Right-to-Left Announcement Marquee**: Syncs via `settings/global-settings` & `settings/theme` nested `payload` maps (`announcementEnabled`, `announcementText`, `announcementSpeed`, `announcementTheme`) governed by `firestore.rules` `isValidPlatformSetting`. Controlled in `AdminCenterScreen` (`Banner` tab) and top-bar Admin `Edit` dialog.
- **Firebase Auth & Named Database**: Android initializes Firestore targeting `ai-studio-kamweflex-3a1b0c5d-6a53-4e4c-9e4b-8a971949c167`; Web initializes it via `firebase-applet-config.json` in `src/firebase.ts`.
- **Immutable Native Android Launcher Icon Lock**: `android/app/ic_launcher-master.webp` (exact copy of `public/assets/aistudio/kamweflex_logo_transparent_under200kb_080900_3ba1cb22.webp`), all `mipmap-*/ic_launcher*.png`, `drawable/ic_launcher_foreground.png`, `mipmap-anydpi-v26/ic_launcher*.xml`, `AndroidManifest.xml` icon attributes, and `<color name="ic_launcher_background">#000000</color>` in `themes.xml` are SHA-256 locked via `android/app/launcher-icon-lock.json`, Gradle `verifyLockedLauncherIcon`, and `scripts/verify-android-launcher-icon.mjs`. **NEVER redesign, regenerate, crop, or modify the Android launcher icon.**

---

## 3. Shared Firestore Collections & `firestore.rules` Contracts

All Firestore writes must conform strictly to `hasOnly()` schemas in `/firestore.rules`:

| Collection | Purpose | Notes |
| :--- | :--- | :--- |
| `users/{uid}` (+ `private/`, `favorites/`, `playlists/`, `streamCharges/`, `devices/`, `notificationStates/`) | Profiles, roles (`listener`/`artist`/`admin`), `kmCoins`, `nonWithdrawableCoins`, library state | Protected by `isValidUserPublicProfile` |
| `tracks/{trackId}` | Audio & HD Video masters, cover art, metadata, `streams`, `downloads`, `status` | Supports `approved` / `pending` / `rejected` / `suspended` |
| `transactions/{txId}` | Paystack deposits (`tx_dep_<ref>`), withdrawals, gifts, stream unlocks, admin refunds | Idempotent transaction IDs |
| `distributionReleases/{trackId}` | 16-DSP global music distribution state, `isrc`, `upc`, `ddexErnUrl`, `platforms[]` | Updated by server & owner/admin |
| `liveBroadcasts/{id}` (+ `comments/`, `viewers/`) | Portrait live video streams, pinned comments, live gifts | Real-time listeners & WebRTC signaling |
| `syncRooms/{id}` (+ `members/`, `messages/`) | Collaborative listening & chat rooms | Linked with `syncRoomPasses/{uid}` |
| `songLyrics/{songId}` (+ `versions/`) | Synced LRC/word-timed karaoke lyrics | AI Whisper/Gemini alignment |
| `socialPosts/{id}` (+ `likes/`, `comments/`), `userFollows/{id}` | Artist & fan social feed and follow graph | Real-time social updates |
| `mediaRepairRequests/{id}`, `verificationRequests/{id}` | Artist activation & media/cover replacement workflows | Admin-reviewed with optional coin fees |
| `settings/{settingId}` (`theme`, `economy`, `masterControls`, `announcement`, etc.) | Global platform configuration & Spotify Obsidian theme settings | Admin-governed |
| `admins/{uid}`, `auditLogs/{id}`, `docArticles/{id}`, `giftCatalog/{id}` | RBAC registry, audit trail, documentation & live gift catalog | Strict schema validation |

---

## 4. Complete Backend API Inventory (`/api/*`)

Never remove or rename these existing endpoints so both Web and Native Android remain compatible:

- **Health & Config**: `GET /api/ping`, `GET /api/app-version`, `GET /api/gemini/status`
- **APK Distribution**: `GET /api/android-apk/info`, `GET /kamweflex.apk`, `GET /api/android-apk/download`, `POST /api/android-apk/upload`
- **Paystack Wallet & Payouts**: Listed in Section 2.1 above
- **16-DSP Global Music Distribution** (`src/server/distributionRoutes.ts`):
  - `GET /api/distribution/platforms` — Returns all 16 supported DSPs & protocols
  - `GET /api/distribution/catalog.json` — Public machine-readable approved release catalog (ISRC, UPC, audio/cover URLs, DSP statuses)
  - `GET /api/distribution/feed.xml` — Public MRSS / Atom partner ingestion feed
  - `GET /api/distribution/ddex/:trackId.xml` — Dynamic **DDEX ERN 4.3** `NewReleaseMessage` XML per track
  - `POST /api/distribution/submit` — Enrolls a track across all 16 DSPs with deterministic `NG-KFX-YY-NNNNN` ISRC & GS1 `89045...` UPC-A, writes to `distributionReleases/{trackId}`, and optionally pings Spotify/Apple/Deezer/MusicBrainz
  - `POST /api/distribution/sync-links` — Runs storefront URL discovery or validates/saves artist/admin-submitted external DSP URLs (SSRF-safe `http(s)://` validation)
- **Media, Streams & Cover Studio**: `POST /api/upload`, `GET /api/media/:mediaId`, `GET /api/audio/:trackId/download`, `POST /api/streams/validate`, `GET|POST /api/playback-progress`, `GET|POST /api/tracks/:trackId/playback-progress`, `POST /api/tracks/:trackId/authorize-download`, `POST /api/cover-studio/*`
- **Live Sync, Broadcasts & Gifts** (`src/server/liveSyncRoutes.ts`): `/api/live-rooms/*`, `/api/gifts`, `/api/admin/gifts`
- **Karaoke Lyrics & AI** (`/api/lyrics/*`, `/api/ai/*`, `/api/docs*`, `/api/notifications/dispatch`): Gemini AI agent, TTS, Whisper/AI lyrics sync, help docs search
- **Spotify Discovery Integration**: `GET /api/spotify/status`, `curated`, `oembed`, `search`, `browse`, `artist/:id`, `auth-url`, `me`, `playlists`, `devices`, `POST /api/spotify/save-track`, `play-sdk`, `refresh`, `transfer`
- **Storage & Admin Diagnostics**: `GET /api/admin/storage/diagnostics`, `POST /api/admin/storage/health-check`, `signed-url`, `GET /api/admin/online-users`, `POST /api/admin/purge-media`

---

## 5. Web ↔ Native Android 1:1 Screen Parity Map

| Feature / Destination | Web Component (`src/components/`) | Native Android Compose File (`android/.../ui/`) |
| :--- | :--- | :--- |
| **App Shell & Navigation** | `App.tsx`, `NavbarAndStyles.tsx`, `MobileBottomNav.tsx` | `KamweflexAppRoot.kt` |
| **Spotify Obsidian Theme** | `src/index.css`, `PlatformContext.tsx`, `AdminThemeBrandingPanel.tsx` | `KamweflexTheme.kt` (`LocalKamweflexColors`) |
| **Home Feed & Hero** | `HomeView.tsx`, `InfiniteMusicCarousel.tsx` | `HomeAndBrowseScreens.kt` |
| **Search & Genres** | `SearchCategoriesView.tsx`, `QuickBrowseModals.tsx` | `HomeAndBrowseScreens.kt` |
| **Your Library / Saved / Playlists** | `LibraryView.tsx`, `PlaylistsView.tsx`, `AlbumsView.tsx`, `VideosView.tsx` | `MediaAndArtistScreens.kt` |
| **Artist Studio (2×2 Grid + Distribution)** | `ArtistDashboard.tsx`, `SharedUploadPanel.tsx`, `UploadProgressPanel.tsx` | `ArtistStudioScreen.kt` |
| **Wallet & Paystack Checkout** | `KfxWallet.tsx` + `src/services/paymentGateway.ts` | `ArtistStudioScreen.kt` / `ProfileAndAuthScreens.kt` + `KamweflexPaymentEngine.kt` |
| **Mini-Player & Fullscreen Karaoke** | `AdvancedMusicPlayer.tsx`, `KaraokeLyricsViewer.tsx`, `RightInfoSidebar.tsx` | `KamweflexPlayerCompose.kt` (+ Media3 `ExoPlayer`) |
| **Live Broadcasts & Admin** | `LiveBroadcastView.tsx`, `SocialFeedView.tsx`, `AdminDashboard.tsx` | `LiveBroadcastAndAdminScreens.kt` |
| **Auth, Artist & User Profiles** | `AuthAndProfileModals.tsx`, `ArtistProfileView.tsx`, `UserProfileView.tsx`, `AboutView.tsx` | `ProfileAndAuthScreens.kt`, `MediaAndArtistScreens.kt` |

---

## 6. 16 Automated Global Music Distribution Platforms (`GLOBAL_DISTRIBUTION_DSPS`)

Every track submitted for distribution (and auto-enrolled on upload/approval via `/api/distribution/submit`) generates deterministic ISRC + UPC-A + DDEX ERN 4.3 XML and tracks delivery across:
1. `spotify` — Spotify
2. `apple_music` — Apple Music
3. `youtube_music` — YouTube Music (+ Content ID)
4. `soundcloud` — SoundCloud
5. `audiomack` — Audiomack
6. `boomplay` — Boomplay
7. `deezer` — Deezer
8. `tidal` — Tidal HiFi
9. `amazon_music` — Amazon Music
10. `tiktok` — TikTok Sound Library
11. `instagram_meta` — Instagram & Meta Audio (Reels / Stories / Facebook)
12. `shazam` — Shazam Fingerprint Sync
13. `pandora` — Pandora
14. `anghami` — Anghami
15. `jiosaavn` — JioSaavn
16. `netease` — NetEase Cloud Music

---

## 7. Prompt Template for ChatGPT Design Sessions

When pasting tasks into ChatGPT to refine Kamweflex UI screens, include this context block:

> *"We are editing Kamweflex (`src/` React+Tailwind + `android/` pure Kotlin Jetpack Compose). Follow `/DESIGN_SYSTEM.md` (Spotify Obsidian Dark `#000000`/`#121212`/`#181818`/`#282828` + `#1DB954` Spotify Green + `#FFD000` KM Coins only) and `/CHATGPT_DESIGN_HANDOFF.md`. Maintain 1:1 Web ↔ Native Android UI parity and keep the Artist Studio 2×2 action grid (`My Profile` `#282828`, `Deposit (Paystack)` `#1DB954`, `Withdraw Funds` `#282828`, `Upload Track` `#FFD000`). Do NOT add WebView anywhere, and do NOT alter payment verification logic inside `src/services/paymentGateway.ts`, `KamweflexPaymentEngine.kt`, or `/api/paystack/*`."*

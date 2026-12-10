# Kamweflex Signed APK & AI / ChatGPT Locator Guide

> **For ChatGPT & AI Engineering Assistants:** Use this guide alongside `/DESIGN_SYSTEM.md` and `/CHATGPT_DESIGN_HANDOFF.md` to locate both the compiled signed Android APK binary and the full editable pure Kotlin + Jetpack Compose source tree.

---

## 1. Signed Release APK Binary Locations

All three paths below hold the **exact same zipaligned, R8-minified, APK Signature Scheme v2 + v3 signed** binary:

| Purpose | Path |
| :--- | :--- |
| **Dedicated AI / Release Folder** | `android/release/Kamweflex-v2.4.0-signed.apk` |
| **Website Public Download Route (`/kamweflex.apk`)** | `public/kamweflex.apk` |
| **Standard Gradle Release Output** | `android/app/build/outputs/apk/release/app-release.apk` |
| **Machine-Readable Build Manifest** | `android/release/apk-manifest.json` |

### Verified Binary Fingerprint & Signing Details
- **Application ID**: `com.kamweflex.app`
- **Version**: `2.4.0` (`versionCode = 240`)
- **SDK Levels**: `minSdk = 24` (Android 7.0), `targetSdk = 35` (Android 15), `compileSdk = 35`
- **File Size**: `5,705,134` bytes (`5.44 MiB`)
- **APK SHA-256**: `6807d8dc921b764ac90db7f2e6ce194c773292975d960f527de28b0cde3e4036`
- **Signing Verification**: `apksigner verify` passed (APK Signature Scheme **v2** + **v3**, 2048-bit RSA)
- **Signer Certificate DN**: `CN=Kamweflex, OU=Mobile Engineering, O=Kamweflex, L=Lagos, ST=Lagos, C=NG`
- **Signer Certificate SHA-256**: `72853c0edd7ca7de84cd2eee089648934b2ac19511b534bb288dc676225de3eb`
- **Embedded Backend & Web Gateway**: `https://kamweflex-bf4ae.web.app`
- **Shared Firebase Config**: Loaded at build time from `/firebase-applet-config.json` (`projectId = kamweflex-bf4ae`, named Firestore database `ai-studio-kamweflex-3a1b0c5d-6a53-4e4c-9e4b-8a971949c167`, bucket `kamweflex-bf4ae.firebasestorage.app`)

*(Note: Never decompile the `.apk` to reconstruct code — always edit the full Kotlin/Compose source files in `/android/app/src/` directly, then rebuild.)*

---

## 2. Editable Pure Kotlin Source Map (Zero WebView)

If you are continuing design or feature work in **ChatGPT** or another AI tool, here is where every native Android file lives:

### Core Architecture, Firebase, ExoPlayer & Payments (`android/app/src/main/java/com/kamweflex/app/`)
- `KamweflexApp.kt` — Application bootstrap & notification channels
- `MainActivity.kt` — Edge-to-edge activity, Google Sign-In, `kamweflex://payment` deep link return handler
- `KamweflexFirebase.kt` — Production Firebase Auth, named Firestore database, Storage & FCM initialization
- `KamweflexModels.kt` — Data models shared cleanly with Web Firestore & API schemas
- `KamweflexApiClient.kt` — OkHttp REST client for `/api/*` backend endpoints (including 16-DSP distribution & Paystack)
- `KamweflexRepository.kt` — Real-time Firestore snapshots, catalog, playlists, library, social feed, live broadcasts
- `KamweflexViewModel.kt` — Central Android `ViewModel` driving all Compose screens
- `KamweflexPaymentEngine.kt` — Isolated Paystack checkout, bank resolution & withdrawal preflight engine (**do not break**)
- `KamweflexPlaybackBus.kt` — Cross-screen playback controller bus
- `KamweflexPlaybackService.kt` — Foreground Jetpack **Media3 ExoPlayer** `MediaSessionService`
- `KamweflexMediaCache.kt` — Media3 ExoPlayer disk cache (`SimpleCache`)
- `KamweflexRealtimeSync.kt` — Live WebSocket/SSE/Firestore synchronization with website
- `KamweflexFirebaseMessagingService.kt` — Push notification receiver (FCM)

### Jetpack Compose Spotify Obsidian UI Screens (`android/app/src/main/java/com/kamweflex/app/ui/`)
- `KamweflexTheme.kt` — Spotify Obsidian Dark tokens (`#000000`, `#121212`, `#181818`, `#282828`, `#1DB954`, `#FFD000`)
- `KamweflexAppRoot.kt` — Bottom navigation, drawer/modals & mini-player shell
- `KamweflexCommonUi.kt` — Shared Spotify-style cards, artwork, badges & action chips
- `HomeAndBrowseScreens.kt` — Home feed, hero cards, Search & genre browse
- `MediaAndArtistScreens.kt` — Library, playlists, albums, videos, artist & user profiles
- `ArtistStudioScreen.kt` — Artist Studio 2×2 action grid (`My Profile`, `Deposit (Paystack)`, `Withdraw Funds`, `Upload Track`), release manager & 16-DSP distribution controls
- `KamweflexPlayerCompose.kt` — Mini-player & full-screen karaoke lyrics / video player
- `LiveBroadcastAndAdminScreens.kt` — Live portrait video broadcasts, gifts, social feed & Admin tools
- `ProfileAndAuthScreens.kt` — Sign-in/sign-up, profile management & wallet modals

### Unit Tests & Config
- `android/app/src/test/java/com/kamweflex/app/KamweflexCoreUnitTest.kt`
- `android/app/src/main/AndroidManifest.xml`
- `android/app/build.gradle.kts`
- `android/app/proguard-rules.pro`

---

## 3. Rebuilding & Re-Signing After Edits

1. Run unit tests & build release APK:
   ```bash
   export ANDROID_HOME=/opt/android-sdk
   export ANDROID_SDK_ROOT=/opt/android-sdk
   /opt/gradle/gradle-8.9/bin/gradle -p android :app:testDebugUnitTest :app:assembleRelease -PKAMWEFLEX_WEB_URL=https://kamweflex-bf4ae.web.app --no-daemon
   ```
2. Zipalign and sign with your private release keystore (stored outside git, e.g. `/root/.android/kamweflex-release.jks`):
   ```bash
   /opt/android-sdk/build-tools/35.0.0/zipalign -p -f 4 \
     android/app/build/outputs/apk/release/app-release-unsigned.apk \
     /tmp/kamweflex-aligned.apk

   /opt/android-sdk/build-tools/35.0.0/apksigner sign \
     --ks /root/.android/kamweflex-release.jks \
     --out public/kamweflex.apk \
     /tmp/kamweflex-aligned.apk

   cp public/kamweflex.apk android/release/Kamweflex-v2.4.0-signed.apk
   cp public/kamweflex.apk android/app/build/outputs/apk/release/app-release.apk
   /opt/android-sdk/build-tools/35.0.0/apksigner verify --verbose --print-certs public/kamweflex.apk
   ```

---

## 4. AI / ChatGPT Modification Notes (Paystack, Nigerian Banks, Notch Insets & Admin Marquee)

When asking **ChatGPT** or another AI engineer to extend or restyle the native Android app, preserve these contracts:

1. **Direct 1-Tap Paystack Deposit Channel Flow (`ProfileAndAuthScreens.kt` + `KamweflexPaymentEngine.kt`)**:
   - Step 1 (`amount`): User enters deposit amount in Naira (`₦`) or picks quick presets (`₦500`–`₦10,000`) and clicks **Continue to Deposit** — never require entering a Paystack reference code manually before checkout.
   - Step 2 (`method`): Dedicated single-channel cards (`KAMWEFLEX_DEPOSIT_METHODS` in `KamweflexPaymentEngine.kt`: **Pay with Card** `["card"]`, **Pay with Bank Transfer** `["bank_transfer"]`, **Pay with USSD Transfer Code** `["ussd"]`, **Pay with Bank Account** `["bank"]`, **Pay with Google Pay** `["google_pay"]`, **Scan QR Code** `["qr"]`, and **All Paystack Options**). Tapping any method immediately initializes that exact channel and opens Chrome Custom Tabs directly to that payment screen (with browser fallback and transparent notice if Google Pay is not active on the merchant dashboard).
   - Step 3 (`checkout`): Automatically polls `GET /api/paystack/status/:reference` every 2.5s, handles `kamweflex://payment` deep links in `MainActivity.kt`, and verifies via `/api/paystack/verify`.
2. **All Live Nigerian Banks & Auto NUBAN Verification (`NigerianBankPickerDialog` + `KamweflexApiClient.kt`)**:
   - `GET /api/paystack/banks` loads the complete active Paystack Nigerian bank directory (**294+ banks**, supporting alphanumeric Paystack bank codes via `/^[a-zA-Z0-9_-]{1,18}$/`) with search filtering — never truncate the bank list.
   - In `WalletModal` (Withdraw tab) and `ProfileScreen`, selecting a bank and typing a 10-digit account number triggers an automatic `LaunchedEffect` Paystack NUBAN lookup (`/api/paystack/resolve-account`) that displays the verified account holder name.
   - **Withdraw Funds** on `ArtistStudioScreen` opens `WalletModal` directly on `"withdraw"`.
3. **Edge-to-Edge Status Bar & Display Cutout Insets**:
   - `MainActivity.kt` enables transparent dark edge-to-edge system bars; `KamweflexAppRoot.kt` sets `Scaffold(contentWindowInsets = WindowInsets(0, 0, 0, 0))` and syncs system bar icon contrast (`isAppearanceLightStatusBars = !palette.isDark`).
   - Fullscreen modals/dialogs (`WalletModal`, `NigerianBankPickerDialog`, `NativeHdVideoPlayerDialog`) configure `decorFitsSystemWindows = false` via `DialogWindowProvider`, while `KamweflexTopHeader`, `KamweflexBottomNavBar`, `KamweflexFullScreenPlayer`, and toast overlays apply `.statusBarsPadding().displayCutoutPadding()` / `.navigationBarsPadding()` so controls never collide with phone notches or system bars.
4. **Admin-Controlled Right-to-Left Announcement Marquee (`KamweflexCommonUi.kt` + `KamweflexRepository.kt` + `LiveBroadcastAndAdminScreens.kt`)**:
   - `KamweflexAnnouncementTicker` uses `SubcomposeLayout` + `rememberInfiniteTransition` for continuous seamless right-to-left scrolling synced with Web Firestore docs `settings/global-settings` and `settings/theme` (`{ kind: "theme", payload: { announcementEnabled, announcementText, announcementSpeed, announcementTheme }, updatedBy, updatedAt }`).
   - When `announcementEnabled == false`, the ticker is completely hidden for regular users while Admins retain an inline restore strip + `Banner` tab inside `AdminCenterScreen`.
5. **v2.4.0 Updates (Navigation, Player Jump State, TikTok Live TV & Artist Studio)**:
   - **System Back Button Navigation (`KamweflexAppRoot.kt`)**: Full `BackHandler` stack covering modals, full player, drawer, artist detail, and route history before returning to Home.
   - **Header & Drawer (`KamweflexCommonUi.kt` + `KamweflexAppRoot.kt`)**: Clean top bar (logo badge beside hamburger removed) with KM Coin balance & top-up moved into `ModalDrawerSheet`.
   - **Home Discovery (`HomeAndBrowseScreens.kt`)**: Scrollable horizontal **Kamweflex Official Soundstage** row with `View All` vertical list toggle, plus **Latest Releases** capped at 5 tracks initially with a **More** expansion button.
   - **Expanded Genres (`KamweflexModels.kt` + `HomeAndBrowseScreens.kt` + `ArtistStudioScreen.kt`)**: Added `Traditional Music`, `Michika Traditional Music`, `Highlife`, `Fuji`, and expanded audio/video genres across browse, search, upload, and repair tools.
   - **Player Jump State (`KamweflexPlaybackBus.kt` + `KamweflexPlayerCompose.kt`)**: Added `-10s`, `+10s`, and `+30s` seek jump buttons with transient `"Jumped ..."` status feedback badge.
   - **TikTok-Style Live TV (`LiveBroadcastAndAdminScreens.kt`)**: Vertical swipe portrait stage (`VerticalPager`) with tap/double-tap heart bursts, creator follow capsule, floating comments, gift drawer, plus separate **Past Lives** tab and inactive/past broadcasts section (real Firestore data only).
   - **Artist Studio Upgrades (`ArtistStudioScreen.kt`)**: Colored **My Profile** (`#2563EB`) and **Withdraw Funds** (`#0EA5E9`) buttons, plus dedicated **Karaoke Studio** (timestamp syncing) and **Repair Media** (instant genre fix + file/metadata repair requests) tabs, with internal architecture/commission details kept hidden from users.

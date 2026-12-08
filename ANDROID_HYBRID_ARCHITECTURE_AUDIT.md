# KamweFlex Android Hybrid Architecture Audit

Audit date: 2026-12-02
Repository: farauwadavid2-lgtm/KAMWEFLEX
Audited ref: main @ 9b1f2c73a76d720c0018374f67f95a8cd3df6990
Development branch: android-webview-hybrid-dev

## Executive summary

The repository is an existing React 19 + TypeScript + Vite website with a substantial Kotlin Android application. The Android application currently uses Jetpack Compose as its primary UI; it is **not yet a WebView hybrid**. The required conversion should therefore be an incremental hybrid integration, not a fresh app or a rewrite of the website.

The current main branch has 299 Git tree entries. The Android CI workflow on the audited commit completed successfully on 2026-12-02: JDK 17 setup, Android SDK setup, Gradle 8.9 setup, Android unit tests, debug APK assembly, and artifact upload all passed. This verifies compilation and the existing unit-test task only; it does not prove runtime behaviour on physical phones or production Firebase access.

## Existing architecture

### Website
- React 19, TypeScript, Vite 8, Tailwind CSS 4 and Motion.
- Main UI entry: src/main.tsx -> src/App.tsx.
- Feature-rich website components include home/browse, music player, albums, artist dashboard, profiles/auth, wallet, upload, video, live broadcast, karaoke, chat, social feed, help documentation, and admin/storage management.
- Firebase client integration: src/firebase.ts.
- Server/API logic: src/server/createApp.ts and related route/service modules.
- Netlify deployment configuration: netlify.toml and netlify/functions/api.ts. A Vercel configuration is also present; preserve both until deployment ownership is confirmed.
- SPA route fallback and API/auth/upload rewrites are defined in netlify.toml.

### Android
- Native Kotlin application, package/application ID com.kamweflex.app.
- Jetpack Compose UI with MainActivity.kt and KamweflexAppRoot.
- Firebase initialization is implemented manually in KamweflexFirebase.kt.
- Media3 ExoPlayer, MediaSessionService, playback bus and cache already exist.
- Firebase Cloud Messaging service, API client, repository, view model, realtime WebSocket sync, app icon and deep-link intent filters exist.
- Android build uses JDK 17, Gradle 8.9 wrapper, compile/target SDK 35, min SDK 24.
- Existing Media3 dependencies are pinned to 1.4.1. A compatibility review and controlled upgrade to a current stable release should be a separate tested change.
- The current MainActivity explicitly describes the app as fully native Compose. No WebView integration or WebView JavaScript bridge was found in the inspected Android entrypoint and dependencies.

## Existing shared Firebase configuration

The checked-in client configuration points to:
- Firebase project: kamweflex-bf4ae
- Firestore database: ai-studio-kamweflex-3a1b0c5d-6a53-4e4c-9e4b-8a971949c167
- Storage bucket: kamweflex-bf4ae.firebasestorage.app
- Firebase config is read by both src/firebase.ts and android/app/build.gradle.kts / KamweflexFirebase.kt.

The Android app manually initializes Firebase Auth, the named Firestore database and the configured Storage bucket. The website uses the same config file and named Firestore database. This is the intended shared-backend design; do not create another Firebase project or bucket.

The repository's Firebase client config contains public client identifiers. No Admin service-account private key should be placed in the Android app or website. Server-side secrets must remain in deployment environment variables.

## Storage and security observations

- storage.rules defines primary media folders under /media/audio, /media/video, /media/images and /media/documents, plus legacy-compatible folders.
- Firestore rules are present and extensive (firestore.rules).
- A Firestore security test specification exists, but firestore.rules.test.ts currently contains a typed adversarial-case list; the package manifest does not show @firebase/rules-unit-testing or a Firebase Emulator test script. Do not treat that file alone as proof that rules were executed against the emulator.
- Rules must be reviewed and tested without weakening access controls. Do not migrate or delete existing objects during the Android integration.
- Verify actual bucket access and file retrieval with authenticated test accounts before calling storage integration complete.

## CI and current APK status

Latest workflow: Build Kamweflex Native Android APK
- Run: 46845270921
- Commit: 9b1f2c73a76d720c0018374f67f95a8cd3df6990
- Result: success
- Tasks: :app:testDebugUnitTest and :app:assembleDebug passed.
- Artifact: kamweflex-native-android-debug-apk (debug build; not a signed Play Store release).

This is an existing native Compose APK, not yet the requested website-in-WebView hybrid APK. A successful CI build does not verify real-device login, media, upload, notifications, deep links or offline recovery.

## Proposed hybrid architecture

1. Keep the React website as the source of truth for the visual interface and feature behaviour. Load the existing production website origin inside an Android WebView; preserve SPA routes and existing Firebase/API configuration.
2. Keep Kotlin as the native host for lifecycle, permissions, file chooser, camera/gallery, download handling, notifications, deep links and external URL policy.
3. Keep Media3 ExoPlayer + MediaSessionService as the native playback engine. Add a narrowly scoped, origin-validated JavaScript bridge so the website player can send track metadata and playback commands to the native service, and receive playback state/progress events. Do not expose generic JavaScript-to-native method invocation.
4. Preserve existing Compose screens and native data/repository code as optional native surfaces during migration; do not delete them merely to add WebView.
5. Continue using the exact existing Firebase project, named Firestore database and Storage bucket. Do not copy user data or media into a new backend.
6. Keep website deployment configuration untouched. Android-only changes belong on android-webview-hybrid-dev and should be delivered through reviewable commits/PRs.

## Development branch implementation update (2026-12-02)

The development branch now contains the first WebView hybrid shell in the existing MainActivity. The production website is loaded as the primary UI, with the existing Compose UI retained as a fallback. The shell includes trusted-origin navigation, progress/error/retry UI, Android back navigation, deep-link handling, WebView lifecycle cleanup, upload file selection, HTTPS DownloadManager handling, and runtime camera/microphone permission mediation for trusted website media requests. It also includes AndroidX WebKit's origin-allowlisted WebMessageListener with main-frame/source-origin validation and a versioned handshake; playback and authentication commands are intentionally not exposed yet.

The Android manifest already declares INTERNET, CAMERA, RECORD_AUDIO, notification and media-playback foreground-service permissions. No new Firebase project, database, bucket, or production configuration was introduced.

### Important playback integration finding

The website's current playback-accounting path is tightly coupled to its HTMLAudioElement. Its timeupdate handler calls recordGenuinePlaybackSampleRef, which validates wall-clock elapsed time against forward media-position movement, accumulates only genuine playback seconds, and periodically flushes verified playback to the server. Those verified seconds trigger free-stream credit and premium 25/50/75/100% milestone billing. The native Media3 bus independently emits playback ticks, but it is not yet wired into that website accounting path.

Therefore, simply starting ExoPlayer from a JavaScript bridge would make the native notification/player appear to work while risking missed or inconsistent stream accounting. Stage B must introduce a deliberate playback adapter/telemetry contract that feeds validated Media3 progress into the existing verified-playback pipeline (or moves the authoritative accounting to a server-verified Media3 event path) before native playback is enabled for monetized tracks. Do not synthesize HTML media events or trust client-supplied progress without equivalent validation.

### Additional Stage B finding — avoid duplicate playback accounting

The native Compose path already subscribes to `KamweflexPlaybackBus.playbackTicks` in `KamweflexViewModel`. It posts progress to `/api/tracks/{trackId}/playback-progress`, then applies premium milestones and free-stream credits. The website independently posts progress to the same endpoint from its HTMLAudioElement verifier and also applies its own milestone/free-stream logic.

Consequently, forwarding native ticks directly into the website verifier while leaving the native ViewModel collector active can submit the same listening session through two accounting paths. The temporary telemetry-forwarding experiment was reverted before acceptance; no duplicate-accounting bridge remains in the branch.

The safe hybrid design must assign exactly one accounting owner per playback session:
- For a WebView-originated session, native Media3 supplies real position/duration/rate events to the website UI, and the website's existing authenticated verifier remains the only client progress reporter. The native ViewModel must explicitly skip billing for that session, including completion events.
- For a Compose-originated native session, the native ViewModel remains the only client progress reporter; the WebView must not independently submit its ticks.

The bridge should accept a track ID rather than arbitrary media URLs, resolve the track from the existing approved native catalog, reject suspended/video/unapproved tracks, and validate all playback commands and numeric arguments. Session ownership must be represented explicitly in tick and completion events, not inferred from UI visibility. Acceptance tests must prove that one playback interval produces exactly one progress report and at most one applicable milestone/credit.

## Implementation stages and acceptance gates

### Stage A — hybrid shell
- Add WebView host in the existing Android app.
- Configure safe JavaScript, DOM storage, mixed-content denial, file chooser and downloads.
- Restrict the native bridge to the trusted KamweFlex origin and validate every incoming URL.
- Handle Android back navigation, loading/error/retry screens, external links and deep links.
- Preserve existing native Compose source files.

### Stage B — native media bridge
- Connect website audio/video intent and metadata to Media3.
- Synchronize play/pause/seek/queue/track metadata and player state.
- Preserve server-side playback verification and paid-playback accounting. Do not bypass existing authorization or payment logic.
- Test background playback, lock screen, audio focus, Bluetooth/headphones and interruption recovery.

### Stage C — identity, files and notifications
- Validate existing Firebase user sessions across website and native host without duplicate accounts.
- Implement WebChromeClient file selection and safe downloads.
- Verify camera/gallery and runtime permission flows.
- Verify FCM notification routing and app deep links.

### Stage D — tests and release
- Add Android instrumentation tests and Firebase Emulator rules tests.
- Run website lint/build and Android unit/instrumentation/build tasks.
- Test on physical Android devices with real test accounts and non-production test media.
- Produce debug APK for testing and separately signed release APK/AAB using a private, externally stored keystore.
- Keep production Netlify/Vercel/Firebase infrastructure unchanged unless the owner explicitly approves a change.

## Known gaps before implementation

1. The WebView host and a secure origin-scoped message channel are now present on the development branch. The channel currently supports only a versioned capability handshake; no playback/authentication commands are enabled yet.
2. Existing website player-to-native Media3 integration is not yet implemented; the website's verified-playback and billing pipeline must be preserved as described above.
3. Existing CI verifies a native Compose build, not a hybrid runtime or physical-device acceptance tests.
4. Firebase Emulator security-rule tests are not configured in package.json.
5. Current APK workflow produces a debug-signed artifact only; Play Store release signing is not configured.
6. BUILD_ANDROID_APK.md contains a stale repository path in its GitHub Actions instructions; correct documentation in a later docs-only change.
7. The Android default API URL is https://kamweflex.netlify.app. Confirm this remains the canonical production origin before making it the sole trusted WebView origin.

## Change safety

No production branch, deployment configuration, Firebase project, Firestore database, Storage bucket, security rules, users, or media objects were changed during this audit. A separate development branch was created from the audited main commit.

### Playback ownership foundation implemented (2026-12-02)

The Media3 playback bus now labels each playback session with an explicit owner:
- `COMPOSE` is the default for existing native/Compose playback and preserves its existing native progress reporting and milestone/credit behavior.
- `WEBVIEW` is available for a future WebView-originated session. Native tick and completion events carry the owner and session ID; the native ViewModel explicitly ignores WebView-owned ticks and completion events so it cannot double-report or double-settle those sessions.

This is an accounting-safety foundation only. The current WebView bridge still exposes only the versioned handshake; the website Play button is not yet connected to Media3, and the website has not yet received native position/state events. Do not describe playback integration as complete until the bridge, website adapter, catalog authorization, and end-to-end accounting tests are implemented.

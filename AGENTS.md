# Repository Agent Guardrails

## Immutable Android Launcher Icon Lock

The Kamweflex native Android launcher icon (`android:icon="@mipmap/ic_launcher"`, `android:roundIcon="@mipmap/ic_launcher_round"`) is **permanently locked** to the exact user-provided artwork in `android/app/ic_launcher-master.webp` and `public/assets/aistudio/kamweflex_logo_transparent_under200kb_080900_3ba1cb22.webp`.

- **NEVER** redesign, regenerate, crop, recolor, add badges/effects to, or replace any `ic_launcher*` asset in `android/app/src/main/res/`.
- **NEVER** change `<color name="ic_launcher_background">#000000</color>` in `android/app/src/main/res/values/themes.xml`.
- **NEVER** modify `android/app/launcher-icon-lock.json` unless the project owner explicitly instructs replacing the launcher icon itself.
- Every Android Gradle build (`verifyLockedLauncherIcon`) and GitHub Actions run (`npm run verify:android-icon`) verifies SHA-256 checksums for all 15 locked icon files and fails the build on any unauthorized change.

## Immutable Portrait Visual Music Canvas & Full-Screen Showcase Player Lock

The Kamweflex native Android Portrait Visual Music Canvas pager and Full-Screen Showcase Music Player are **permanently locked** unless the project owner explicitly asks to modify them:

- `android/app/src/main/java/com/kamweflex/app/ui/KamweflexVisualMusicCanvasLock.kt` — Portrait (`9:15.5`) single-card `HorizontalPager` Visual Music frame with viewport auto-play.
- `android/app/src/main/java/com/kamweflex/app/ui/KamweflexFullPlayerShowcase.kt` — Full-screen Showcase player layout (Canvas backdrop + translucent lyrics over Canvas video, verified artist badge, Bookmark button, `LISTEN ON: Kamweflex Showcase` website link, green scrubber, 7-button transport row, bottom Lyrics/Download/Queue bar).
- **NEVER** modify `KamweflexVisualMusicCanvasLock.kt`, `KamweflexFullPlayerShowcase.kt`, or `android/app/visual-music-player-lock.json`, and **NEVER** remove `KamweflexLockedVisualMusicPager` from `HomeAndBrowseScreens.kt` or `KamweflexLockedFullPlayerShowcase` from `KamweflexPlayerCompose.kt` unless explicitly instructed by the project owner.
- Every Android Gradle build (`verifyLockedVisualMusicAndPlayer`) and GitHub Actions run (`npm run verify:player-lock`) verifies SHA-256 checksums and call sites and fails the build on any unauthorized change.

## Immutable Native Android App View & GitHub Repository Lock

The Kamweflex Android APK (`com.kamweflex.app`) uses a **100% pure native Jetpack Compose + Media3 ExoPlayer** UI connected directly to `FARAUWA1/kamweflex.com` and is **permanently locked** unless the project owner explicitly instructs changing it:

- `android/app/src/main/java/com/kamweflex/app/MainActivity.kt` — Pure native Compose entry activity (`setContent { KamweflexAppRoot(...) }`).
- `android/app/src/main/java/com/kamweflex/app/KamweflexApp.kt` — Native application class initializing Firebase, MediaCache, notification channels, and GitHub background update scheduling.
- `android/app/src/main/java/com/kamweflex/app/ui/KamweflexAppRoot.kt` — Pure Compose root navigation drawer, bottom bar, mini-player, full-screen player, HD video player, and GitHub OTA update dialog.
- `android/app/src/main/java/com/kamweflex/app/ui/KamweflexTheme.kt` — Native Material 3 Obsidian/Light color theme.
- `android/app/src/main/java/com/kamweflex/app/KamweflexAppUpdater.kt` — GitHub repository (`FARAUWA1/kamweflex.com`) OTA release checker, SHA-256 verifier, and in-place PackageInstaller updater.
- `android/app/src/main/java/com/kamweflex/app/KamweflexUpdateWorker.kt` — WorkManager background GitHub update worker and install status receiver.
- `android/app/src/main/AndroidManifest.xml` — Native Android manifest, deep links, playback service, and install receiver.
- **NEVER** modify any of the 7 locked files above or `android/app/native-app-view-lock.json`, **NEVER** replace pure native Jetpack Compose views with a `WebView`, and **NEVER** disconnect `FARAUWA1/kamweflex.com` from `KamweflexAppUpdater.kt`, `src/worker/index.ts`, or `.github/workflows/build-android-apk.yml`.
- Every Android Gradle build (`verifyLockedNativeAppView`) and GitHub Actions run (`npm run verify:native-view`) verifies exact SHA-256 checksums, zero `WebView` patterns across `android/app/src/`, and required GitHub contracts, failing the build on any unauthorized edit.


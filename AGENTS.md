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


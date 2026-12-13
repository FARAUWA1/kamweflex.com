# Repository Agent Guardrails

## Immutable Android Launcher Icon Lock

The Kamweflex native Android launcher icon (`android:icon="@mipmap/ic_launcher"`, `android:roundIcon="@mipmap/ic_launcher_round"`) is **permanently locked** to the exact user-provided artwork in `android/app/ic_launcher-master.webp` and `public/assets/aistudio/kamweflex_logo_transparent_under200kb_080900_3ba1cb22.webp`.

- **NEVER** redesign, regenerate, crop, recolor, add badges/effects to, or replace any `ic_launcher*` asset in `android/app/src/main/res/`.
- **NEVER** change `<color name="ic_launcher_background">#000000</color>` in `android/app/src/main/res/values/themes.xml`.
- **NEVER** modify `android/app/launcher-icon-lock.json` unless the project owner explicitly instructs replacing the launcher icon itself.
- Every Android Gradle build (`verifyLockedLauncherIcon`) and GitHub Actions run (`npm run verify:android-icon`) verifies SHA-256 checksums for all 15 locked icon files and fails the build on any unauthorized change.

# KamweFlex 2.1.0 APK inspection

Inspection date: 2026-12-05
Uploaded filename: `Kamweflex_2.1.0.apk`
File size: 26,838,072 bytes (about 25.6 MiB)
SHA-256: `4721d9618016bfd91140b425338b00da6119c4dbd53406f5ebcc905078489dc2`

## What the APK contains

- This is a compiled Android APK, not a website source-code archive.
- The APK archive contains no `assets/` directory with a bundled website, and no HTML/CSS/JS website bundle was found in the APK.
- Compiled Android code includes KamweFlex application classes, WebView-related code, Firebase integration, and AndroidX Media3 / ExoPlayer components.
- Embedded website origin found in compiled strings: `https://kamwefl.netlify.app`.
- Embedded Firebase Storage bucket found in compiled strings: `kamweflex-bf4ae.firebasestorage.app`.
- Media3 version strings found: `1.4.1`.

## Relationship to this repository

The repository already contains the editable React + TypeScript + Vite website and Kotlin Android project. The website source starts at `src/main.tsx`; the Android project is under `android/`. The current repository build configuration identifies the Android app as `com.kamweflex.app` and uses `https://kamwefl.netlify.app` as its default web URL.

The APK is useful as a reference/build artifact for comparing runtime behaviour and configuration. It cannot be turned back into the original editable website source simply by unzipping it. Decompiled Kotlin/Java output, where possible, is only a reconstruction and should not replace the maintained source in this repository.

## Handling decision

Do not overwrite website or Android source files with extracted APK internals. Keep source changes in `src/` and `android/`. Keep the original APK as a separately stored reference/release artifact and use its SHA-256 above to verify the exact file.

The original APK binary has **not** been committed by this inspection note. The available GitHub write integration supports text file commits but does not provide a binary release-asset upload action. Avoid adding a 26.8 MB APK to normal Git history; upload it as a GitHub Release asset if a copy must be hosted on GitHub.

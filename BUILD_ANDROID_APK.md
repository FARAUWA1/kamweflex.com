# Building and Publishing the Kamweflex Native Android Application

The `/android` directory contains a **native Kotlin + Jetpack Compose + Media3 ExoPlayer** Android app (`com.kamweflex.app`) with **no WebView**. It connects directly to the shared production Firebase Authentication, named Firestore database, Firebase Storage bucket, Kamweflex API gateway, Paystack endpoints, and real-time sync.

## Build the APK with GitHub Actions

1. Open the private repository: `kamweflex/Kamweflex.com`.
2. Open **Actions**.
3. Select **Build Kamweflex Native Android APK**.
4. Tap **Run workflow** and select the `main` branch.
5. Wait for the workflow to finish successfully.
6. Open the completed run and download the artifact named `kamweflex-native-android-debug-apk`.

The workflow runs the Android unit tests and builds:

`android/app/build/outputs/apk/debug/app-debug.apk`

GitHub Actions artifacts in this private repository are only available to repository collaborators for 30 days. They are build artifacts, not public download links.

## Publish the APK for all Kamweflex users

Because this source repository is private, do not use its GitHub artifact or Release URL as a public app download link. After a successful build, download the `kamweflex-native-android-debug-apk` artifact, extract `app-debug.apk`, and upload it to a public HTTPS host such as the Kamweflex Firebase Storage bucket. Then set that public file URL in Admin Master Controls as **Android APK URL**.

The Artist Dashboard's **Download Android APK** button uses the Kamweflex `/kamweflex.apk` endpoint. The endpoint serves a server-hosted APK or redirects to the configured public HTTPS URL. It only enables the button when a real APK binary or external URL is configured; it does not expose a broken or private GitHub link.

**Signing note:** the automated build currently produces a debug-signed APK for installation and testing. Before distributing production updates, configure a permanent private Android release keystore and use the same key for every release. Never commit a keystore or its passwords to the repository.

## Build manually with Android Studio

1. Open the `/android` folder in Android Studio with JDK 17.
2. Gradle reads `../firebase-applet-config.json` at build time.
3. Optional: override the backend/API host with `-PKAMWEFLEX_WEB_URL=https://your-kamweflex-domain.com`.
4. Select **Build > Build Bundle(s) / APK(s) > Build APK(s)**.

## Build manually with Gradle

```bash
cd android
gradle :app:testDebugUnitTest :app:assembleDebug
```

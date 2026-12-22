import groovy.json.JsonSlurper
import java.security.MessageDigest

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Every GitHub Actions APK receives a monotonically increasing Android versionCode.
// Local builds retain the repository's current baseline version.
// Live Room follow-up build 336 must install over the previously signed build 334.
val kamweflexBuildVersionCode = maxOf(
    336,
    (
        System.getenv("KAMWEFLEX_BUILD_VERSION_CODE")?.toIntOrNull()
            ?: System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull()
            ?: 255
    )
)

val firebaseAppletConfigFile = rootProject.file("../firebase-applet-config.json")
val firebaseCfg: Map<String, Any?> = if (firebaseAppletConfigFile.exists()) {
    @Suppress("UNCHECKED_CAST")
    JsonSlurper().parseText(firebaseAppletConfigFile.readText(Charsets.UTF_8)) as Map<String, Any?>
} else {
    emptyMap()
}

fun cfgStr(key: String, fallback: String = ""): String {
    val value = firebaseCfg[key]?.toString()?.trim().orEmpty()
    return (if (value.isNotEmpty()) value else fallback).replace("\"", "\\\"")
}

// Native API calls must go to the existing Cloudflare Worker, not Firebase Hosting's SPA.
val kamweflexApiUrl = (project.findProperty("KAMWEFLEX_API_BASE_URL") as? String)
    ?.trim()
    ?.trimEnd('/')
    ?.takeIf { it.isNotEmpty() }
    ?: "https://kamweflex-backend.kamweflex.workers.dev"

// Keep relative media URLs on the existing Firebase Hosting origin unless explicitly configured otherwise.
val kamweflexMediaBaseUrl = (project.findProperty("KAMWEFLEX_MEDIA_BASE_URL") as? String)
    ?.trim()
    ?.trimEnd('/')
    ?.takeIf { it.isNotEmpty() }
    ?: "https://kamweflex-bf4ae.web.app"

android {
    namespace = "com.kamweflex.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.kamweflex.app"
        minSdk = 24
        targetSdk = 35
        versionCode = kamweflexBuildVersionCode
        versionName = "2.5.6"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables.useSupportLibrary = true
        buildConfigField("String", "KAMWEFLEX_API_URL", "\"$kamweflexApiUrl\"")
        buildConfigField("String", "KAMWEFLEX_MEDIA_BASE_URL", "\"$kamweflexMediaBaseUrl\"")
        buildConfigField("String", "FIREBASE_PROJECT_ID", "\"${cfgStr("projectId", "kamweflex-bf4ae")}\"")
        buildConfigField("String", "FIREBASE_APP_ID", "\"${cfgStr("appId")}\"")
        buildConfigField("String", "FIREBASE_API_KEY", "\"${cfgStr("apiKey")}\"")
        buildConfigField("String", "FIREBASE_AUTH_DOMAIN", "\"${cfgStr("authDomain")}\"")
        buildConfigField("String", "FIREBASE_DB_ID", "\"${cfgStr("firestoreDatabaseId", "(default)")}\"")
        buildConfigField("String", "FIREBASE_STORAGE_BUCKET", "\"${cfgStr("storageBucket")}\"")
        buildConfigField("String", "FIREBASE_SENDER_ID", "\"${cfgStr("messagingSenderId")}\"")
        buildConfigField("String", "FIREBASE_OAUTH_CLIENT_ID", "\"${cfgStr("oAuthClientId")}\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        // Compress native libraries in the APK without dropping any supported CPU ABI.
        jniLibs {
            useLegacyPackaging = true
        }
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

val verifyLockedLauncherIcon = tasks.register("verifyLockedLauncherIcon") {
    group = "verification"
    description = "Verifies SHA-256 integrity of the locked Kamweflex Android launcher icon assets."
    doLast {
        val repoRoot = rootProject.projectDir.parentFile
        val lockFile = File(repoRoot, "android/app/launcher-icon-lock.json")
        if (!lockFile.exists()) {
            throw GradleException("Missing launcher-icon-lock.json; locked Android launcher icon cannot be verified.")
        }
        @Suppress("UNCHECKED_CAST")
        val lock = JsonSlurper().parseText(lockFile.readText(Charsets.UTF_8)) as Map<String, Any?>
        @Suppress("UNCHECKED_CAST")
        val files = lock["files"] as? Map<String, Map<String, Any?>> ?: emptyMap()
        val digest = MessageDigest.getInstance("SHA-256")
        val failures = mutableListOf<String>()

        for ((relPath, expected) in files) {
            val target = File(repoRoot, relPath)
            if (!target.exists()) {
                failures.add("Missing locked icon file: $relPath")
                continue
            }
            val bytes = target.readBytes()
            val actualHash = digest.digest(bytes).joinToString("") { "%02x".format(it) }
            val expectedHash = expected["sha256"]?.toString().orEmpty()
            val expectedBytes = (expected["bytes"] as? Number)?.toInt() ?: -1
            if (actualHash != expectedHash || bytes.size != expectedBytes) {
                failures.add("Locked icon modified: $relPath (expected $expectedHash / $expectedBytes bytes, got $actualHash / ${bytes.size} bytes)")
            }
        }

        val manifestText = file("src/main/AndroidManifest.xml").readText(Charsets.UTF_8)
        val requiredIcon = lock["requiredManifestIcon"]?.toString() ?: "@mipmap/ic_launcher"
        val requiredRoundIcon = lock["requiredManifestRoundIcon"]?.toString() ?: "@mipmap/ic_launcher_round"
        if (!manifestText.contains("android:icon=\"$requiredIcon\"") || !manifestText.contains("android:roundIcon=\"$requiredRoundIcon\"")) {
            failures.add("AndroidManifest.xml must keep android:icon=\"$requiredIcon\" and android:roundIcon=\"$requiredRoundIcon\".")
        }

        val themesText = file("src/main/res/values/themes.xml").readText(Charsets.UTF_8)
        val requiredBg = lock["requiredBackgroundColor"]?.toString() ?: "#000000"
        if (!themesText.contains("<color name=\"ic_launcher_background\">$requiredBg</color>")) {
            failures.add("themes.xml must keep <color name=\"ic_launcher_background\">$requiredBg</color>.")
        }

        if (failures.isNotEmpty()) {
            throw GradleException("ANDROID LAUNCHER ICON LOCK FAILED:\n - " + failures.joinToString("\n - "))
        }
    }
}

val verifyLockedVisualMusicAndPlayer = tasks.register("verifyLockedVisualMusicAndPlayer") {
    group = "verification"
    description = "Verifies SHA-256 integrity of the locked Kamweflex Portrait Visual Music pager and Full-Screen Showcase Player."
    doLast {
        val repoRoot = rootProject.projectDir.parentFile
        val lockFile = File(repoRoot, "android/app/visual-music-player-lock.json")
        if (!lockFile.exists()) {
            throw GradleException("Missing visual-music-player-lock.json; locked Visual Music and Showcase Player cannot be verified.")
        }
        @Suppress("UNCHECKED_CAST")
        val lock = JsonSlurper().parseText(lockFile.readText(Charsets.UTF_8)) as Map<String, Any?>
        @Suppress("UNCHECKED_CAST")
        val files = lock["files"] as? Map<String, Map<String, Any?>> ?: emptyMap()
        val digest = MessageDigest.getInstance("SHA-256")
        val failures = mutableListOf<String>()

        for ((relPath, expected) in files) {
            val target = File(repoRoot, relPath)
            if (!target.exists()) {
                failures.add("Missing locked feature file: $relPath")
                continue
            }
            val bytes = target.readBytes()
            val actualHash = digest.digest(bytes).joinToString("") { "%02x".format(it) }
            val expectedHash = expected["sha256"]?.toString().orEmpty()
            val expectedBytes = (expected["bytes"] as? Number)?.toInt() ?: -1
            if (actualHash != expectedHash || bytes.size != expectedBytes) {
                failures.add("Locked feature modified: $relPath (expected $expectedHash / $expectedBytes bytes, got $actualHash / ${bytes.size} bytes)")
            }
        }

        @Suppress("UNCHECKED_CAST")
        val callSites = lock["requiredCallSites"] as? List<Map<String, Any?>> ?: emptyList()
        for (site in callSites) {
            val relFile = site["file"]?.toString().orEmpty()
            val target = File(repoRoot, relFile)
            if (!target.exists()) {
                failures.add("Missing required caller file: $relFile")
                continue
            }
            val content = target.readText(Charsets.UTF_8)
            @Suppress("UNCHECKED_CAST")
            val mustContain = site["mustContain"] as? List<String> ?: emptyList()
            for (snippet in mustContain) {
                if (!content.contains(snippet)) {
                    failures.add("$relFile must keep \"$snippet\"")
                }
            }
        }

        if (failures.isNotEmpty()) {
            throw GradleException("VISUAL MUSIC & FULL PLAYER LOCK FAILED:\n - " + failures.joinToString("\n - "))
        }
    }
}

val verifyLockedNativeAppView = tasks.register("verifyLockedNativeAppView") {
    group = "verification"
    description = "Verifies SHA-256 integrity of the pure native Android app view, GitHub repo connection, and zero WebView usage."
    doLast {
        val repoRoot = rootProject.projectDir.parentFile
        val lockFile = File(repoRoot, "android/app/native-app-view-lock.json")
        if (!lockFile.exists()) {
            throw GradleException("Missing native-app-view-lock.json; locked native Android app view cannot be verified.")
        }
        @Suppress("UNCHECKED_CAST")
        val lock = JsonSlurper().parseText(lockFile.readText(Charsets.UTF_8)) as Map<String, Any?>
        @Suppress("UNCHECKED_CAST")
        val files = lock["files"] as? Map<String, Map<String, Any?>> ?: emptyMap()
        val digest = MessageDigest.getInstance("SHA-256")
        val failures = mutableListOf<String>()

        for ((relPath, expected) in files) {
            val target = File(repoRoot, relPath)
            if (!target.exists()) {
                failures.add("Missing locked native view file: $relPath")
                continue
            }
            val bytes = target.readBytes()
            val actualHash = digest.digest(bytes).joinToString("") { "%02x".format(it) }
            val expectedHash = expected["sha256"]?.toString().orEmpty()
            val expectedBytes = (expected["bytes"] as? Number)?.toInt() ?: -1
            if (actualHash != expectedHash || bytes.size != expectedBytes) {
                failures.add("Locked native view modified: $relPath (expected $expectedHash / $expectedBytes bytes, got $actualHash / ${bytes.size} bytes)")
            }
        }

        @Suppress("UNCHECKED_CAST")
        val forbidden = lock["forbiddenWebViewPatterns"] as? List<String> ?: emptyList()
        val srcRoot = file("src")
        if (srcRoot.exists() && forbidden.isNotEmpty()) {
            srcRoot.walkTopDown()
                .filter { it.isFile && (it.extension == "kt" || it.extension == "java" || it.extension == "xml") }
                .forEach { srcFile ->
                    val content = srcFile.readText(Charsets.UTF_8)
                    val rel = srcFile.relativeTo(repoRoot).invariantSeparatorsPath
                    for (pattern in forbidden) {
                        if (content.contains(pattern)) {
                            failures.add("Forbidden WebView pattern \"$pattern\" found in $rel")
                        }
                    }
                }
        }

        @Suppress("UNCHECKED_CAST")
        val contracts = lock["requiredContracts"] as? List<Map<String, Any?>> ?: emptyList()
        for (contract in contracts) {
            val relFile = contract["file"]?.toString().orEmpty()
            val target = File(repoRoot, relFile)
            if (!target.exists()) {
                failures.add("Missing required contract file: $relFile")
                continue
            }
            val content = target.readText(Charsets.UTF_8)
            @Suppress("UNCHECKED_CAST")
            val mustContain = contract["mustContain"] as? List<String> ?: emptyList()
            for (snippet in mustContain) {
                if (!content.contains(snippet)) {
                    failures.add("$relFile must keep \"$snippet\"")
                }
            }
        }

        if (failures.isNotEmpty()) {
            throw GradleException("NATIVE ANDROID APP VIEW LOCK FAILED:\n - " + failures.joinToString("\n - "))
        }
    }
}

tasks.named("preBuild") {
    dependsOn(verifyLockedLauncherIcon)
    dependsOn(verifyLockedVisualMusicAndPlayer)
    dependsOn(verifyLockedNativeAppView)
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.browser:browser:1.8.0")
    implementation("androidx.work:work-runtime-ktx:2.9.1")

    // Pure Jetpack Compose + Material 3
    implementation(platform("androidx.compose:compose-bom:2024.10.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    debugImplementation("androidx.compose.ui:ui-tooling")

    // Jetpack Media3 ExoPlayer + MediaSession Foreground Service + OkHttp DataSource + Cache
    implementation("androidx.media3:media3-exoplayer:1.4.1")
    implementation("androidx.media3:media3-session:1.4.1")
    implementation("androidx.media3:media3-ui:1.4.1")
    implementation("androidx.media3:media3-datasource-okhttp:1.4.1")
    implementation("androidx.media3:media3-database:1.4.1")

    // Jetpack CameraX for native portrait 9:16 Live Stage broadcasting
    val cameraxVersion = "1.4.0"
    implementation("androidx.camera:camera-core:$cameraxVersion")
    implementation("androidx.camera:camera-camera2:$cameraxVersion")
    implementation("androidx.camera:camera-lifecycle:$cameraxVersion")
    implementation("androidx.camera:camera-view:$cameraxVersion")

    // Native WebRTC (org.webrtc) for P2P fallback & LiveKit Android SFU (livekit.org.webrtc) for scalable Live TV
    implementation("io.getstream:stream-webrtc-android:1.3.10")
    implementation("io.livekit:livekit-android:2.23.5")

    // SoundTouch real-time pitch shifter (pinned source commit; LGPL component).
    implementation("com.github.neboyang.VoiceChanger:voicechanger:6d327e9")

    // Shared Production Firebase (Auth, Named Firestore DB, Storage, FCM)
    implementation(platform("com.google.firebase:firebase-bom:33.5.1"))
    implementation("com.google.firebase:firebase-auth-ktx")
    implementation("com.google.firebase:firebase-firestore-ktx")
    implementation("com.google.firebase:firebase-storage-ktx")
    implementation("com.google.firebase:firebase-messaging-ktx")
    implementation("com.google.android.gms:play-services-auth:21.2.0")

    // Networking, Real-time WebSocket, Coroutines & Image Loading
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")
    implementation("io.coil-kt:coil-compose:2.7.0")

    // Unit Tests
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("androidx.test:core:1.6.1")
}

import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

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

// The existing web Firebase config is the source of truth. Never let a display label,
// whitespace, or a malformed applet value become a Cloud Storage bucket name in Android.
fun storageBucketConfig(): String {
    val configured = cfgStr("storageBucket").lowercase()
    val validBucket = configured.matches(Regex("^[a-z0-9][a-z0-9._-]*[a-z0-9]$")) &&
        !configured.contains(" ")
    return if (validBucket) configured else "kamweflex-bf4ae.firebasestorage.app"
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
        versionCode = 251
        versionName = "2.5.1"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables.useSupportLibrary = true
        buildConfigField("String", "KAMWEFLEX_API_URL", "\"$kamweflexApiUrl\"")
        buildConfigField("String", "KAMWEFLEX_MEDIA_BASE_URL", "\"$kamweflexMediaBaseUrl\"")
        buildConfigField("String", "FIREBASE_PROJECT_ID", "\"${cfgStr("projectId", "kamweflex-bf4ae")}\"")
        buildConfigField("String", "FIREBASE_APP_ID", "\"${cfgStr("appId")}\"")
        buildConfigField("String", "FIREBASE_API_KEY", "\"${cfgStr("apiKey")}\"")
        buildConfigField("String", "FIREBASE_AUTH_DOMAIN", "\"${cfgStr("authDomain")}\"")
        buildConfigField("String", "FIREBASE_DB_ID", "\"${cfgStr("firestoreDatabaseId", "(default)")}\"")
        buildConfigField("String", "FIREBASE_STORAGE_BUCKET", "\"${storageBucketConfig()}\"")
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
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.browser:browser:1.8.0")
    // Camera preview used by the native Live Studio before a broadcast starts.
    implementation("androidx.camera:camera-camera2:1.4.1")
    implementation("androidx.camera:camera-lifecycle:1.4.1")
    implementation("androidx.camera:camera-view:1.4.1")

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
}

import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val adminBuildVersionCode = maxOf(
    100,
    (System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 99)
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

val kamweflexWebBaseUrl = (project.findProperty("KAMWEFLEX_MEDIA_BASE_URL") as? String)
    ?.trim()
    ?.trimEnd('/')
    ?.takeIf { it.isNotEmpty() }
    ?: "https://kamweflex-bf4ae.web.app"

android {
    namespace = "com.kamweflex.admin"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.kamweflex.admin"
        minSdk = 24
        targetSdk = 35
        versionCode = adminBuildVersionCode
        versionName = "1.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        buildConfigField("String", "KAMWEFLEX_WEB_URL", "\"$kamweflexWebBaseUrl\"")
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
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.google.android.gms:play-services-auth:21.2.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    testImplementation("junit:junit:4.13.2")
}

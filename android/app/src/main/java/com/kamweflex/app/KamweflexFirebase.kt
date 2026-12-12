package com.kamweflex.app

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.PersistentCacheSettings
import com.google.firebase.storage.FirebaseStorage

object KamweflexFirebase {

    @Volatile
    private var initialized = false

    fun ensureInitialized(context: Context) {
        if (initialized) return
        synchronized(this) {
            if (initialized) return
            if (FirebaseApp.getApps(context).isEmpty()) {
                val options = FirebaseOptions.Builder()
                    .setProjectId(BuildConfig.FIREBASE_PROJECT_ID)
                    .setApplicationId(BuildConfig.FIREBASE_APP_ID)
                    .setApiKey(BuildConfig.FIREBASE_API_KEY)
                    .setStorageBucket(BuildConfig.FIREBASE_STORAGE_BUCKET)
                    .setGcmSenderId(BuildConfig.FIREBASE_SENDER_ID)
                    .build()
                FirebaseApp.initializeApp(context.applicationContext, options)
            }
            initialized = true
        }
    }

    val app: FirebaseApp
        get() = FirebaseApp.getInstance()

    val auth: FirebaseAuth
        get() = FirebaseAuth.getInstance(app)

    val db: FirebaseFirestore by lazy {
        val dbId = BuildConfig.FIREBASE_DB_ID.ifBlank { "(default)" }
        FirebaseFirestore.getInstance(app, dbId).apply {
            firestoreSettings = FirebaseFirestoreSettings.Builder()
                .setLocalCacheSettings(
                    PersistentCacheSettings.newBuilder()
                        .setSizeBytes(100L * 1024L * 1024L)
                        .build()
                )
                .build()
        }
    }

    val storage: FirebaseStorage by lazy {
        val bucket = BuildConfig.FIREBASE_STORAGE_BUCKET.trim()
        val instance = if (bucket.isNotEmpty()) {
            FirebaseStorage.getInstance(app, "gs://$bucket")
        } else {
            FirebaseStorage.getInstance(app)
        }
        // Match the web uploader's retry window so mobile-network interruptions do not
        // prematurely fail larger audio, cover, and video uploads.
        instance.maxUploadRetryTimeMillis = 120_000L
        instance.maxOperationRetryTimeMillis = 120_000L
        instance.maxDownloadRetryTimeMillis = 120_000L
        android.util.Log.i(
            "KamweflexFirebase",
            "Native Storage configured for project=${BuildConfig.FIREBASE_PROJECT_ID}, bucket=${instance.reference.bucket}"
        )
        instance
    }

    fun sanitizeErrorMessage(raw: String?, fallback: String = "Something went wrong. Please retry."): String {
        val cleaned = raw?.trim().orEmpty()
        if (cleaned.isEmpty()) return fallback
        val lower = cleaned.lowercase()
        return when {
            lower.contains("firebase") ||
                lower.contains("firestore") ||
                lower.contains("google") ||
                lower.contains("permission_denied") ||
                lower.contains("missing or insufficient permissions") ->
                "Account permission or cloud sync notice. Please verify sign-in and retry."
            else -> cleaned
                .replace(Regex("Firebase", RegexOption.IGNORE_CASE), "Kamweflex Cloud")
                .replace(Regex("Firestore", RegexOption.IGNORE_CASE), "Kamweflex Database")
                .take(220)
        }
    }
}

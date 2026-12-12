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

    /**
     * Keep upload failures actionable. The previous implementation hid Storage bucket,
     * object-path and permission errors behind a sign-in message, even for authenticated users.
     */
    fun sanitizeErrorMessage(raw: String?, fallback: String = "Something went wrong. Please retry."): String {
        val cleaned = raw?.trim().orEmpty()
        if (cleaned.isEmpty()) return fallback
        val lower = cleaned.lowercase()
        return when {
            lower.contains("storage/unauthorized") ||
                lower.contains("not authorized") ||
                lower.contains("permission_denied") ||
                lower.contains("missing or insufficient permissions") ||
                lower.contains("permission denied") ->
                "Kamweflex Cloud denied this upload. Your sign-in is active, but the upload path or Storage Rules may not allow this file. Ask the admin to check Storage Rules for this path."
            lower.contains("object-not-found") ||
                lower.contains("object not found") ||
                lower.contains("does not exist at location") ->
                "The file transfer may have finished, but Kamweflex Cloud could not find the uploaded object. Check the configured Storage bucket and object path, then retry."
            lower.contains("bucket-not-found") ||
                lower.contains("no bucket") ||
                lower.contains("bucket is not configured") ->
                "The Android app is not reaching the configured Kamweflex Storage bucket. Check the native Firebase bucket configuration."
            lower.contains("project-not-found") ->
                "The Android app is configured for the wrong Firebase project. It must use the existing Kamweflex project."
            lower.contains("not authenticated") ||
                lower.contains("unauthenticated") ||
                lower.contains("storage/unauthenticated") ->
                "Kamweflex Cloud did not receive a valid upload session. Your app may show you as signed in, but its Firebase Auth session was not accepted for this upload. Retry once; if it repeats, the native Auth configuration needs checking."
            lower.contains("quota") ->
                "Kamweflex Cloud rejected the upload because the Storage quota or billing limit was reached."
            lower.contains("retry limit") ||
                lower.contains("timed out") ||
                lower.contains("timeout") ||
                lower.contains("network") ->
                "The upload was interrupted by a network timeout. Keep Kamweflex open and retry on a stable connection."
            lower.contains("firebase") || lower.contains("firestore") || lower.contains("google") ->
                cleaned.replace(Regex("Firebase", RegexOption.IGNORE_CASE), "Kamweflex Cloud")
                    .replace(Regex("Firestore", RegexOption.IGNORE_CASE), "Kamweflex Database")
                    .take(220)
            else -> cleaned.take(220)
        }
    }
}

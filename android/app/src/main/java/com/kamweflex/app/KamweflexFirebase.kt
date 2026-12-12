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
        if (bucket.isNotEmpty()) {
            FirebaseStorage.getInstance(app, "gs://$bucket")
        } else {
            FirebaseStorage.getInstance(app)
        }
    }

    fun sanitizeErrorMessage(raw: String?, fallback: String = "Something went wrong. Please retry."): String {
        val cleaned = raw?.trim().orEmpty()
        if (cleaned.isEmpty()) return fallback
        val lower = cleaned.lowercase()
        val containsPrivateSystemDetail = Regex(
            "(?i)(api[_ -]?key|client[_ -]?secret|access[_ -]?token|refresh[_ -]?token|service account|stacktrace|\\\\bat\\\\s+[\\\\w.$]+\\\\(|authorization:|bearer\\\\s+[a-z0-9._-]+|localhost|127\\\\.0\\\\.0\\\\.1)"
        ).containsMatchIn(cleaned)
        if (containsPrivateSystemDetail || cleaned.contains("://")) return fallback
        return when {
            lower.contains("permission_denied") ||
                lower.contains("missing or insufficient permissions") ->
                "Account permission or cloud sync notice. Please verify sign-in and retry."
            lower.contains("bucket=") ||
                lower.contains("could not find the uploaded object") ||
                lower.contains("object does not exist") ||
                lower.contains("storage") ->
                "Cloud media transfer could not be verified. Please retry the upload."
            lower.contains("firebase") ||
                lower.contains("firestore") ||
                lower.contains("google") ->
                "Cloud sync notice. Please check your connection and retry."
            else -> cleaned
                .replace(Regex("\\bfirebase\\b", RegexOption.IGNORE_CASE), "Kamweflex Cloud")
                .replace(Regex("\\bfirestore\\b", RegexOption.IGNORE_CASE), "Kamweflex Database")
                .take(220)
        }
    }
}

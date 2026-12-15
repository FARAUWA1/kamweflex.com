package com.kamweflex.app

import android.util.Log

/**
 * Small, centralized logger used by the native Live Room/WebRTC implementation.
 * Keep logging safe for release builds and avoid throwing from diagnostic calls.
 */
object KamweflexLogger {
    private const val TAG = "Kamweflex"

    @JvmStatic
    fun warn(message: String, error: Throwable? = null) {
        try {
            if (error != null) {
                Log.w(TAG, message, error)
            } else {
                Log.w(TAG, message)
            }
        } catch (_: Throwable) {
            // Diagnostics must never interrupt live-session or media operations.
        }
    }
}

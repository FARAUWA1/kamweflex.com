package com.kamweflex.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build

class KamweflexApp : Application() {

    override fun onCreate() {
        super.onCreate()
        KamweflexFirebase.ensureInitialized(this)
        KamweflexMediaCache.ensureInitialized(this)
        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java) ?: return
            val playbackChannel = NotificationChannel(
                CHANNEL_PLAYBACK,
                getString(R.string.playback_channel_name),
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Background audio playback & lock-screen controls"
                setShowBadge(false)
            }
            val alertsChannel = NotificationChannel(
                CHANNEL_ALERTS,
                getString(R.string.alerts_channel_name),
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "New releases, wallet updates, and artist notices"
            }
            manager.createNotificationChannel(playbackChannel)
            manager.createNotificationChannel(alertsChannel)
        }
    }

    companion object {
        const val CHANNEL_PLAYBACK = "kamweflex_playback"
        const val CHANNEL_ALERTS = "kamweflex_alerts"
    }
}

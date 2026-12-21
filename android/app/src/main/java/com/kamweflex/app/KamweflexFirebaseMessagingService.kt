package com.kamweflex.app

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.google.firebase.firestore.FieldValue
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class KamweflexFirebaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        persistToken(applicationContext, token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val title = message.notification?.title ?: message.data["title"] ?: "Kamweflex"
        val body = message.notification?.body ?: message.data["body"] ?: "New update on Kamweflex"
        val deepPage = message.data["deepLinkPage"] ?: "home"
        val trackId = message.data["relatedTrackId"] ?: ""
        val broadcastId = message.data["broadcastId"]
            ?: message.data["relatedBroadcastId"]
            ?: ""

        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("deepLinkPage", deepPage)
            putExtra("trackId", trackId)
            if (broadcastId.isNotBlank()) putExtra("broadcastId", broadcastId)
        }
        val pi = PendingIntent.getActivity(
            this,
            (broadcastId.ifBlank { System.currentTimeMillis().toString() }).hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(this, KamweflexApp.CHANNEL_ALERTS)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pi)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .build()

        if (ActivityCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        ) {
            NotificationManagerCompat.from(this)
                .notify((broadcastId.ifBlank { System.currentTimeMillis().toString() }).hashCode(), notification)
        }
    }

    companion object {
        @JvmStatic
        fun persistToken(context: Context, token: String) {
            if (token.isBlank()) return
            val appContext = context.applicationContext
            runCatching {
                KamweflexFirebase.ensureInitialized(appContext)
                val uid = KamweflexFirebase.auth.currentUser?.uid ?: return
                // Battle announcements are delivered to the host's follower topic.
                // Subscribe after authentication as well as token refresh so sign-in order does not matter.
                FirebaseMessaging.getInstance().subscribeToTopic("live_battle_$uid")
                val androidId = Settings.Secure.getString(
                    appContext.contentResolver,
                    Settings.Secure.ANDROID_ID
                ).orEmpty().ifBlank { android.os.Build.MODEL }
                val deviceId = "android_${androidId.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(48)}"
                KamweflexFirebase.db.collection("users").document(uid)
                    .collection("devices").document(deviceId)
                    .set(
                        mapOf(
                            "deviceId" to deviceId,
                            "uid" to uid,
                            "fcmToken" to token,
                            "platform" to "android",
                            "enabled" to true,
                            "liveBattles" to true,
                            "newReleases" to true,
                            "announcements" to true,
                            "messages" to true,
                            "accountUpdates" to true,
                            "updatedAt" to FieldValue.serverTimestamp()
                        ),
                        com.google.firebase.firestore.SetOptions.merge()
                    )
            }
        }
    }
}

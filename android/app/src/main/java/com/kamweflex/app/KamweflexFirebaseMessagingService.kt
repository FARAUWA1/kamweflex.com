package com.kamweflex.app

import android.Manifest
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.google.firebase.firestore.FieldValue
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class KamweflexFirebaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        persistToken(token)
    }

    companion object {
        fun persistToken(token: String) {
            val uid = KamweflexFirebase.auth.currentUser?.uid ?: return
            if (token.isBlank()) return
            val deviceId = "android_${android.os.Build.MODEL.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(36)}"
            KamweflexFirebase.db.collection("users").document(uid)
                .collection("devices").document(deviceId)
                .set(
                    mapOf(
                        "deviceId" to deviceId,
                        "uid" to uid,
                        "fcmToken" to token,
                        "platform" to "android",
                        "enabled" to true,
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

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val title = message.notification?.title ?: message.data["title"] ?: "Kamweflex"
        val body = message.notification?.body ?: message.data["body"] ?: "New update on Kamweflex"
        val deepPage = message.data["deepLinkPage"] ?: "home"
        val trackId = message.data["relatedTrackId"] ?: ""

        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("deepLinkPage", deepPage)
            putExtra("trackId", trackId)
        }
        val pi = PendingIntent.getActivity(
            this,
            System.currentTimeMillis().toInt(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(this, KamweflexApp.CHANNEL_ALERTS)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title)
            .setContentText(body)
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
                .notify(System.currentTimeMillis().toInt(), notification)
        }
    }
}

package com.kamweflex.app

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import android.os.Build
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.io.File
import java.util.concurrent.TimeUnit

class KamweflexAppUpdateInstallReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_INSTALL_COMMIT) return
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        val apkPath = intent.getStringExtra(EXTRA_APK_PATH).orEmpty()
        val allowForegroundPrompt = intent.getBooleanExtra(EXTRA_ALLOW_FOREGROUND_PROMPT, false)

        when (status) {
            PackageInstaller.STATUS_SUCCESS -> {
                if (apkPath.isNotBlank()) {
                    runCatching { File(apkPath).delete() }
                }
                runCatching {
                    NotificationManagerCompat.from(context).cancel(KamweflexUpdateWorker.UPDATE_NOTIFICATION_ID)
                }
            }

            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                if (!allowForegroundPrompt || !KamweflexApp.isAppInForeground) {
                    // Respect silent background update behavior: never show notifications or hijack background screens.
                    return
                }
                val confirmIntent: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(Intent.EXTRA_INTENT)
                }
                if (confirmIntent != null) {
                    runCatching {
                        context.startActivity(confirmIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    }
                }
            }
        }
    }

    companion object {
        const val ACTION_INSTALL_COMMIT = "com.kamweflex.app.action.PACKAGE_INSTALL_COMMIT"
        const val EXTRA_APK_PATH = "extra_apk_path"
        const val EXTRA_ALLOW_FOREGROUND_PROMPT = "extra_allow_foreground_prompt"
    }
}

class KamweflexUpdateWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val updater = KamweflexAppUpdater(applicationContext)
        val checkResult = updater.checkForUpdates()
        val info = checkResult.getOrNull() ?: return Result.retry()
        if (!info.isUpdateAvailable) {
            return Result.success()
        }

        val apkFile = updater.findCachedReadyApk(info)
            ?: updater.downloadUpdateApk(info) { _, _, _ -> }.getOrElse {
                return Result.retry()
            }

        // Android may require the user to confirm an APK install. Notify them after
        // downloading so the update is not silently stranded in the background.
        notifyUpdateReady(applicationContext, info)

        if (
            shouldTriggerSilentBackgroundInstall(
                info = info,
                canRequestPackageInstalls = updater.canRequestPackageInstalls(),
                signingCertificateMatches = updater.hasMatchingSigningCertificate(apkFile)
            )
        ) {
            updater.installSilentlyInBackground(
                apkFile = apkFile,
                allowInteractiveConfirmIfForeground = KamweflexApp.isAppInForeground
            )
        }
        return Result.success()
    }

    companion object {
        const val EXTRA_OPEN_APP_UPDATE = "com.kamweflex.app.extra.OPEN_APP_UPDATE"
        const val UPDATE_NOTIFICATION_ID = 256
        private const val PERIODIC_WORK_NAME = "kamweflex_github_silent_update_periodic"
        private const val IMMEDIATE_WORK_NAME = "kamweflex_github_silent_update_now"

        private fun notifyUpdateReady(context: Context, info: AppUpdateInfo) {
            val openAppIntent = Intent(context, MainActivity::class.java).apply {
                action = "com.kamweflex.app.action.OPEN_APP_UPDATE"
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                putExtra(EXTRA_OPEN_APP_UPDATE, true)
            }
            val openAppPendingIntent = PendingIntent.getActivity(
                context,
                UPDATE_NOTIFICATION_ID,
                openAppIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val message = "Version ${info.versionName} is downloaded and ready. Tap to continue installation."
            val notification = NotificationCompat.Builder(context, KamweflexApp.CHANNEL_ALERTS)
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle("Kamweflex update ready")
                .setContentText(message)
                .setStyle(NotificationCompat.BigTextStyle().bigText(message))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(openAppPendingIntent)
                .build()
            runCatching {
                NotificationManagerCompat.from(context).notify(UPDATE_NOTIFICATION_ID, notification)
            }
        }

        fun scheduleBackgroundUpdates(context: Context) {
            runCatching {
                val manager = WorkManager.getInstance(context.applicationContext)
                val networkConstraints = Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build()

                val periodic = PeriodicWorkRequestBuilder<KamweflexUpdateWorker>(
                    6L,
                    TimeUnit.HOURS
                )
                    .setConstraints(networkConstraints)
                    .build()

                manager.enqueueUniquePeriodicWork(
                    PERIODIC_WORK_NAME,
                    ExistingPeriodicWorkPolicy.UPDATE,
                    periodic
                )

                val immediate = OneTimeWorkRequestBuilder<KamweflexUpdateWorker>()
                    .setConstraints(networkConstraints)
                    .build()

                manager.enqueueUniqueWork(
                    IMMEDIATE_WORK_NAME,
                    ExistingWorkPolicy.KEEP,
                    immediate
                )
            }
        }
    }
}

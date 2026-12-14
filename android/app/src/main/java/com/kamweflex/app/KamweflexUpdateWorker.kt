package com.kamweflex.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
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

        if (
            shouldTriggerSilentBackgroundInstall(
                info = info,
                canRequestPackageInstalls = updater.canRequestPackageInstalls(),
                signingCertificateMatches = updater.hasMatchingSigningCertificate(apkFile)
            )
        ) {
            updater.installSilentlyInBackground(
                apkFile = apkFile,
                allowInteractiveConfirmIfForeground = false
            )
        }
        return Result.success()
    }

    companion object {
        private const val PERIODIC_WORK_NAME = "kamweflex_github_silent_update_periodic"
        private const val IMMEDIATE_WORK_NAME = "kamweflex_github_silent_update_now"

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

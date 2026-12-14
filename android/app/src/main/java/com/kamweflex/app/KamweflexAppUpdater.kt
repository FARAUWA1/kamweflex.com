package com.kamweflex.app

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject

data class RemoteApkReleaseCandidate(
    val versionName: String,
    val versionCode: Int,
    val sha256: String,
    val sizeBytes: Long,
    val downloadUrl: String,
    val fallbackUrl: String = "",
    val releaseNotes: String = "",
    val updatedAt: String = "",
    val sourceLabel: String = "GitHub Repository"
)

data class AppUpdateInfo(
    val versionName: String,
    val versionCode: Int,
    val sha256: String,
    val sizeBytes: Long,
    val downloadUrl: String,
    val fallbackUrl: String = "",
    val releaseNotes: String = "",
    val updatedAt: String = "",
    val sourceLabel: String = "GitHub Repository",
    val isUpdateAvailable: Boolean,
    val installedVersionName: String,
    val installedVersionCode: Int,
    val installedSha256: String
)

sealed interface AppUpdateState {
    data object Idle : AppUpdateState
    data object Checking : AppUpdateState
    data class UpToDate(val info: AppUpdateInfo) : AppUpdateState
    data class UpdateAvailable(val info: AppUpdateInfo) : AppUpdateState
    data class Downloading(
        val info: AppUpdateInfo,
        val downloadedBytes: Long,
        val totalBytes: Long,
        val progress: Float
    ) : AppUpdateState
    data class ReadyToInstall(val info: AppUpdateInfo, val apkFile: File) : AppUpdateState
    data class NeedsInstallPermission(val info: AppUpdateInfo, val apkFile: File) : AppUpdateState
    data class InstallerLaunched(val info: AppUpdateInfo, val apkFile: File) : AppUpdateState
    data class Error(val message: String, val info: AppUpdateInfo? = null) : AppUpdateState
}

object KamweflexAppUpdaterConfig {
    const val GITHUB_REPO = "FARAUWA1/kamweflex.com"
    const val GITHUB_RAW_MANIFEST_URL =
        "https://raw.githubusercontent.com/FARAUWA1/kamweflex.com/main/public/apk-info.json"
    const val GITHUB_RAW_APK_URL =
        "https://raw.githubusercontent.com/FARAUWA1/kamweflex.com/main/public/kamweflex.apk"
    const val GITHUB_LATEST_RELEASE_API_URL =
        "https://api.github.com/repos/FARAUWA1/kamweflex.com/releases/latest"
    const val GITHUB_LATEST_RELEASE_DOWNLOAD_URL =
        "https://github.com/FARAUWA1/kamweflex.com/releases/latest/download/Kamweflex-Android.apk"
    const val HOSTING_APK_INFO_URL =
        "https://kamweflex-bf4ae.web.app/apk-info.json"
    const val HOSTING_APK_DOWNLOAD_URL =
        "https://kamweflex-bf4ae.web.app/kamweflex.apk"
    val WORKER_UPDATE_INFO_URL: String
        get() = "${BuildConfig.KAMWEFLEX_API_URL.trimEnd('/')}/api/android-apk/info"
    val WORKER_UPDATE_DOWNLOAD_URL: String
        get() = "${BuildConfig.KAMWEFLEX_API_URL.trimEnd('/')}/api/android-apk/download"
}

fun extractVersionCodeFromLabel(rawLabel: String?): Int {
    val clean = rawLabel.orEmpty().trim()
    val match = Regex("(\\d+)\\.(\\d+)\\.(\\d+)").find(clean)
    if (match != null) {
        val major = match.groupValues[1].toIntOrNull() ?: 0
        val minor = match.groupValues[2].toIntOrNull() ?: 0
        val patch = match.groupValues[3].toIntOrNull() ?: 0
        return major * 100 + minor * 10 + patch
    }
    return 0
}

fun isRemoteApkNewer(
    installedVersionCode: Int,
    installedSha256: String,
    remoteVersionCode: Int,
    remoteSha256: String
): Boolean {
    // Never replace an installed APK with a different build carrying the same or lower
    // versionCode. CI assigns a higher versionCode to every published build.
    return remoteVersionCode > installedVersionCode
}

sealed interface SilentInstallAttempt {
    data object SessionCommitted : SilentInstallAttempt
    data class Blocked(val reason: String) : SilentInstallAttempt
}

fun shouldTriggerSilentBackgroundInstall(
    info: AppUpdateInfo,
    canRequestPackageInstalls: Boolean,
    signingCertificateMatches: Boolean
): Boolean {
    return info.isUpdateAvailable && canRequestPackageInstalls && signingCertificateMatches
}

private fun JSONObject.optCleanString(key: String): String {
    if (isNull(key)) return ""
    val v = optString(key, "").trim()
    return if (v.equals("null", ignoreCase = true)) "" else v
}

fun parseApkInfoManifestJson(
    jsonText: String,
    sourceLabel: String = "GitHub Repository"
): RemoteApkReleaseCandidate? {
    return runCatching {
        val obj = JSONObject(jsonText)
        val available = obj.optBoolean("available", true)
        if (!available && obj.optCleanString("externalUrl").isBlank()) return null

        val compiledName = obj.optCleanString("compiledVersionName")
        val versionName = compiledName.ifBlank { obj.optCleanString("versionName") }
        val compiledCode = obj.optInt("compiledVersionCode", 0)
        val rawCode = if (compiledCode > 0) compiledCode else obj.optInt("versionCode", 0)
        val effectiveCode = if (rawCode > 0) rawCode else extractVersionCodeFromLabel(versionName)
        if (effectiveCode <= 0 && versionName.isBlank()) return null

        val sha256 = obj.optCleanString("sha256").lowercase()
        val sizeBytes = obj.optLong("sizeBytes", 0L)
        val externalUrl = obj.optCleanString("externalUrl")
            .takeIf { it.startsWith("https://", ignoreCase = true) }
            ?: KamweflexAppUpdaterConfig.GITHUB_LATEST_RELEASE_DOWNLOAD_URL
        val updatedAt = obj.optCleanString("updatedAt")

        RemoteApkReleaseCandidate(
            versionName = versionName.ifBlank { effectiveCode.toString() },
            versionCode = effectiveCode,
            sha256 = sha256,
            sizeBytes = sizeBytes,
            downloadUrl = externalUrl,
            fallbackUrl = KamweflexAppUpdaterConfig.GITHUB_RAW_APK_URL,
            releaseNotes = obj.optCleanString("releaseNotes"),
            updatedAt = updatedAt,
            sourceLabel = sourceLabel
        )
    }.getOrNull()
}

fun parseGitHubLatestReleaseJson(jsonText: String): RemoteApkReleaseCandidate? {
    return runCatching {
        val obj = JSONObject(jsonText)
        if (obj.optBoolean("draft", false)) return null
        val tagName = obj.optCleanString("tag_name")
        val releaseName = obj.optCleanString("name")
        val body = obj.optCleanString("body")
        val publishedAt = obj.optCleanString("published_at")

        val assets = obj.optJSONArray("assets")
        var apkDownloadUrl = ""
        var apkSizeBytes = 0L
        if (assets != null) {
            for (i in 0 until assets.length()) {
                val asset = assets.optJSONObject(i) ?: continue
                val assetName = asset.optCleanString("name")
                val browserUrl = asset.optCleanString("browser_download_url")
                if (assetName.endsWith(".apk", ignoreCase = true) && browserUrl.startsWith("https://")) {
                    apkDownloadUrl = browserUrl
                    apkSizeBytes = asset.optLong("size", 0L)
                    if (assetName.equals("Kamweflex-Android.apk", ignoreCase = true)) break
                }
            }
        }
        if (apkDownloadUrl.isBlank()) return null

        val combinedVersion = listOf(releaseName, tagName, body).firstNotNullOfOrNull { candidate ->
            Regex("v?(\\d+\\.\\d+\\.\\d+)").find(candidate)?.groupValues?.getOrNull(1)
        }.orEmpty()
        val versionCode = extractVersionCodeFromLabel(combinedVersion)
        val shaMatch = Regex("sha256[:=\\s]+([a-fA-F0-9]{64})").find(body)?.groupValues?.getOrNull(1).orEmpty()

        RemoteApkReleaseCandidate(
            versionName = combinedVersion.ifBlank { tagName.ifBlank { "Latest" } },
            versionCode = versionCode,
            sha256 = shaMatch.lowercase(),
            sizeBytes = apkSizeBytes,
            downloadUrl = apkDownloadUrl,
            fallbackUrl = KamweflexAppUpdaterConfig.GITHUB_RAW_APK_URL,
            releaseNotes = body.take(400),
            updatedAt = publishedAt,
            sourceLabel = "GitHub Releases"
        )
    }.getOrNull()
}

fun selectBestRemoteCandidate(
    manifestCandidate: RemoteApkReleaseCandidate?,
    releaseCandidate: RemoteApkReleaseCandidate?,
    hostingCandidate: RemoteApkReleaseCandidate?
): RemoteApkReleaseCandidate? {
    val all = listOfNotNull(manifestCandidate, releaseCandidate, hostingCandidate)
    if (all.isEmpty()) return null
    val best = all.maxWithOrNull(
        compareBy<RemoteApkReleaseCandidate> { it.versionCode }
            .thenBy { if (it.sha256.isNotBlank()) 1 else 0 }
            .thenBy { it.updatedAt }
    ) ?: return null

    // Merge richer release notes / release asset URL if available for the same or newer version
    val matchingRelease = releaseCandidate?.takeIf {
        it.versionCode >= best.versionCode && (it.versionCode > 0 || best.versionCode == 0)
    }
    val preferredUrl = matchingRelease?.downloadUrl?.takeIf { it.isNotBlank() }
        ?: best.downloadUrl
    val preferredNotes = matchingRelease?.releaseNotes?.takeIf { it.isNotBlank() }
        ?: best.releaseNotes
    val preferredSize = if (best.sizeBytes > 0L) best.sizeBytes else (matchingRelease?.sizeBytes ?: 0L)

    return best.copy(
        downloadUrl = preferredUrl,
        fallbackUrl = if (preferredUrl != KamweflexAppUpdaterConfig.GITHUB_RAW_APK_URL) {
            KamweflexAppUpdaterConfig.GITHUB_RAW_APK_URL
        } else {
            KamweflexAppUpdaterConfig.HOSTING_APK_DOWNLOAD_URL
        },
        releaseNotes = preferredNotes,
        sizeBytes = preferredSize
    )
}

class KamweflexAppUpdater(
    private val context: Context,
    private val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .build()
) {
    private val updatesDir: File
        get() = File(context.cacheDir, "apk_updates").apply { mkdirs() }

    @Volatile
    private var cachedInstalledSha256: String? = null

    fun installedVersionName(): String = BuildConfig.VERSION_NAME

    fun installedVersionCode(): Int = BuildConfig.VERSION_CODE

    fun computeInstalledApkSha256(): String {
        cachedInstalledSha256?.let { return it }
        return runCatching {
            val info = getPackageInfoCompat(context.packageName) ?: return ""
            val sourcePath = info.applicationInfo?.sourceDir ?: return ""
            val sha = computeFileSha256(File(sourcePath))
            cachedInstalledSha256 = sha
            sha
        }.getOrDefault("")
    }

    suspend fun checkForUpdates(): Result<AppUpdateInfo> = withContext(Dispatchers.IO) {
        try {
            val installedCode = installedVersionCode()
            val installedName = installedVersionName()
            val installedSha = computeInstalledApkSha256()

            // The repository is private. Ask the Cloudflare Worker for authenticated release
            // metadata and always download through that same proxy, never with a client-side token.
            val updateServerJson = fetchJson(
                "${KamweflexAppUpdaterConfig.WORKER_UPDATE_INFO_URL}?ts=${System.currentTimeMillis()}"
            )
            val updateServer = updateServerJson
                ?.takeIf { raw ->
                    runCatching {
                        val obj = JSONObject(raw)
                        obj.optBoolean("githubAccessConfigured", false) && obj.optBoolean("available", false)
                    }.getOrDefault(false)
                }
                ?.let { parseApkInfoManifestJson(it, "Kamweflex Update Server") }
                ?.copy(
                    downloadUrl = KamweflexAppUpdaterConfig.WORKER_UPDATE_DOWNLOAD_URL,
                    fallbackUrl = KamweflexAppUpdaterConfig.WORKER_UPDATE_DOWNLOAD_URL,
                    sourceLabel = "Kamweflex Update Server"
                )
            val githubManifest = if (updateServer == null) {
                fetchJson("${KamweflexAppUpdaterConfig.GITHUB_RAW_MANIFEST_URL}?ts=${System.currentTimeMillis()}")
                    ?.let { parseApkInfoManifestJson(it, "GitHub Repository") }
            } else null
            val githubRelease = if (updateServer == null && githubManifest == null) {
                fetchJson(
                    KamweflexAppUpdaterConfig.GITHUB_LATEST_RELEASE_API_URL,
                    headers = mapOf("Accept" to "application/vnd.github+json")
                )?.let { parseGitHubLatestReleaseJson(it) }
            } else null
            val hostingManifest = if (updateServer == null && githubManifest == null && githubRelease == null) {
                fetchJson("${KamweflexAppUpdaterConfig.HOSTING_APK_INFO_URL}?ts=${System.currentTimeMillis()}")
                    ?.let { parseApkInfoManifestJson(it, "Kamweflex Server") }
            } else null

            val best = selectBestRemoteCandidate(updateServer ?: githubManifest, githubRelease, hostingManifest)
                ?: return@withContext Result.failure(
                    IllegalStateException("Could not reach GitHub repository update feed right now.")
                )

            val effectiveRemoteCode = if (best.versionCode > 0) best.versionCode else installedCode
            val hasUpdate = isRemoteApkNewer(
                installedVersionCode = installedCode,
                installedSha256 = installedSha,
                remoteVersionCode = effectiveRemoteCode,
                remoteSha256 = best.sha256
            )

            Result.success(
                AppUpdateInfo(
                    versionName = best.versionName,
                    versionCode = effectiveRemoteCode,
                    sha256 = best.sha256,
                    sizeBytes = best.sizeBytes,
                    downloadUrl = best.downloadUrl,
                    fallbackUrl = best.fallbackUrl,
                    releaseNotes = best.releaseNotes,
                    updatedAt = best.updatedAt,
                    sourceLabel = best.sourceLabel,
                    isUpdateAvailable = hasUpdate,
                    installedVersionName = installedName,
                    installedVersionCode = installedCode,
                    installedSha256 = installedSha
                )
            )
        } catch (ce: CancellationException) {
            throw ce
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun findCachedReadyApk(info: AppUpdateInfo): File? = withContext(Dispatchers.IO) {
        val target = targetApkFile(info)
        if (!target.exists() || target.length() < 1_000_000L) return@withContext null
        if (info.sha256.isNotBlank()) {
            val actualSha = runCatching { computeFileSha256(target) }.getOrDefault("")
            if (!actualSha.equals(info.sha256, ignoreCase = true)) {
                runCatching { target.delete() }
                return@withContext null
            }
        }
        if (isArchiveMatchingPackage(target)) target else null
    }

    suspend fun downloadUpdateApk(
        info: AppUpdateInfo,
        onProgress: (downloadedBytes: Long, totalBytes: Long, progress: Float) -> Unit
    ): Result<File> = withContext(Dispatchers.IO) {
        findCachedReadyApk(info)?.let { cached ->
            onProgress(cached.length(), cached.length(), 1f)
            return@withContext Result.success(cached)
        }

        // Clean stale update files so app cache stays lean
        updatesDir.listFiles()?.forEach { old ->
            if (old.isFile) runCatching { old.delete() }
        }

        val candidates = listOf(
            info.downloadUrl,
            info.fallbackUrl,
            KamweflexAppUpdaterConfig.GITHUB_LATEST_RELEASE_DOWNLOAD_URL,
            KamweflexAppUpdaterConfig.GITHUB_RAW_APK_URL,
            KamweflexAppUpdaterConfig.HOSTING_APK_DOWNLOAD_URL
        ).map { it.trim() }.filter { it.startsWith("https://", ignoreCase = true) }.distinct()

        val target = targetApkFile(info)
        val temp = File(updatesDir, "${target.name}.part")
        var lastError: Throwable? = null

        for (url in candidates) {
            runCatching { temp.delete() }
            try {
                val downloaded = streamDownloadToFile(url, temp, info.sizeBytes, onProgress)
                if (downloaded.length() < 1_000_000L) {
                    throw IllegalStateException("Downloaded file is incomplete.")
                }
                if (info.sha256.isNotBlank()) {
                    val actualSha = computeFileSha256(downloaded)
                    if (!actualSha.equals(info.sha256, ignoreCase = true)) {
                        // A different CDN node may lag behind; try next candidate unless all fail
                        throw IllegalStateException("APK integrity verification mismatch.")
                    }
                }
                if (!isArchiveMatchingPackage(downloaded)) {
                    throw IllegalStateException("Downloaded package does not match com.kamweflex.app.")
                }
                if (target.exists()) runCatching { target.delete() }
                if (!downloaded.renameTo(target)) {
                    downloaded.copyTo(target, overwrite = true)
                    runCatching { downloaded.delete() }
                }
                return@withContext Result.success(target)
            } catch (ce: CancellationException) {
                runCatching { temp.delete() }
                throw ce
            } catch (t: Throwable) {
                runCatching { temp.delete() }
                lastError = t
            }
        }

        Result.failure(lastError ?: IllegalStateException("Unable to download Kamweflex APK update."))
    }

    fun canRequestPackageInstalls(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    fun buildUnknownSourcesSettingsIntent(): Intent {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}")
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        } else {
            Intent(Settings.ACTION_SECURITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    /**
     * Commits a background PackageInstaller session with USER_ACTION_NOT_REQUIRED (Android 12+)
     * so updates install silently in the background without notifying or prompting the user when
     * permitted by Android OS policy, with zero UI interruption.
     */
    suspend fun installSilentlyInBackground(
        apkFile: File,
        allowInteractiveConfirmIfForeground: Boolean = false
    ): SilentInstallAttempt = withContext(Dispatchers.IO) {
        if (!apkFile.exists() || apkFile.length() < 1_000_000L) {
            return@withContext SilentInstallAttempt.Blocked("Update package file is missing or incomplete.")
        }
        if (!isArchiveMatchingPackage(apkFile)) {
            return@withContext SilentInstallAttempt.Blocked("Update package does not match com.kamweflex.app.")
        }
        if (!hasMatchingSigningCertificate(apkFile)) {
            return@withContext SilentInstallAttempt.Blocked("Update signing key does not match installed app.")
        }
        if (!canRequestPackageInstalls()) {
            return@withContext SilentInstallAttempt.Blocked("Install permission not yet granted.")
        }

        val installer = context.packageManager.packageInstaller
        var sessionId = -1
        try {
            val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                setAppPackageName(context.packageName)
                setSize(apkFile.length())
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    setPackageSource(PackageInstaller.PACKAGE_SOURCE_DOWNLOADED_FILE)
                }
            }
            sessionId = installer.createSession(params)
            installer.openSession(sessionId).use { session ->
                FileInputStream(apkFile).use { input ->
                    session.openWrite("kamweflex_update.apk", 0L, apkFile.length()).use { out ->
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val read = input.read(buf)
                            if (read <= 0) break
                            out.write(buf, 0, read)
                        }
                        session.fsync(out)
                    }
                }
                val callbackIntent = Intent(context, KamweflexAppUpdateInstallReceiver::class.java).apply {
                    action = KamweflexAppUpdateInstallReceiver.ACTION_INSTALL_COMMIT
                    putExtra(KamweflexAppUpdateInstallReceiver.EXTRA_APK_PATH, apkFile.absolutePath)
                    putExtra(
                        KamweflexAppUpdateInstallReceiver.EXTRA_ALLOW_FOREGROUND_PROMPT,
                        allowInteractiveConfirmIfForeground
                    )
                }
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
                val statusReceiver = PendingIntent.getBroadcast(context, sessionId, callbackIntent, flags)
                session.commit(statusReceiver.intentSender)
            }
            SilentInstallAttempt.SessionCommitted
        } catch (ce: CancellationException) {
            if (sessionId != -1) runCatching { installer.abandonSession(sessionId) }
            throw ce
        } catch (t: Throwable) {
            if (sessionId != -1) runCatching { installer.abandonSession(sessionId) }
            SilentInstallAttempt.Blocked(t.message?.takeIf { it.isNotBlank() } ?: "Background package session failed.")
        }
    }

    /**
     * Launches Android's native system installer for an in-place upgrade over the installed app
     * without uninstalling it (preserving login, favorites, and offline tracks).
     */
    fun launchInPlaceInstaller(apkFile: File): Result<Unit> {
        return runCatching {
            val contentUri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                apkFile
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(contentUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                putExtra(Intent.EXTRA_NOT_UNKNOWN_SOURCE, true)
                putExtra(Intent.EXTRA_RETURN_RESULT, true)
            }
            context.startActivity(intent)
        }
    }

    private fun targetApkFile(info: AppUpdateInfo): File {
        val safeVer = info.versionName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val safeSha = info.sha256.take(8).ifBlank { info.versionCode.toString() }
        return File(updatesDir, "Kamweflex-$safeVer-$safeSha.apk")
    }

    private fun fetchJson(url: String, headers: Map<String, String> = emptyMap()): String? {
        val reqBuilder = Request.Builder()
            .url(url)
            .header("User-Agent", "Kamweflex-Android/${BuildConfig.VERSION_NAME}")
            .header("Cache-Control", "no-cache")
            .get()
        headers.forEach { (k, v) -> reqBuilder.header(k, v) }
        return runCatching {
            http.newCall(reqBuilder.build()).execute().use { resp ->
                if (!resp.isSuccessful) return@use null
                resp.body?.string()?.takeIf { it.isNotBlank() }
            }
        }.getOrNull()
    }

    private fun streamDownloadToFile(
        url: String,
        dest: File,
        expectedSizeHint: Long,
        onProgress: (Long, Long, Float) -> Unit
    ): File {
        val req = Request.Builder()
            .url(url)
            .header("User-Agent", "Kamweflex-Android/${BuildConfig.VERSION_NAME}")
            .header("Cache-Control", "no-cache")
            .get()
            .build()

        http.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) {
                throw IllegalStateException("Download failed (HTTP ${resp.code}).")
            }
            val contentType = resp.header("Content-Type").orEmpty().lowercase()
            if (contentType.contains("text/html") || contentType.contains("application/json")) {
                throw IllegalStateException("Update link did not return a valid Android APK file.")
            }
            val body = resp.body ?: throw IllegalStateException("Empty APK response body.")
            val total = body.contentLength().takeIf { it > 0L } ?: expectedSizeHint

            FileOutputStream(dest).use { out ->
                body.byteStream().use { input ->
                    val buf = ByteArray(32 * 1024)
                    var downloaded = 0L
                    var lastReportMs = 0L
                    onProgress(0L, total, 0f)
                    while (true) {
                        val read = input.read(buf)
                        if (read == -1) break
                        out.write(buf, 0, read)
                        downloaded += read
                        val now = System.currentTimeMillis()
                        if (now - lastReportMs >= 120L) {
                            lastReportMs = now
                            val frac = if (total > 0L) (downloaded.toFloat() / total.toFloat()).coerceIn(0f, 1f) else 0f
                            onProgress(downloaded, total, frac)
                        }
                    }
                    out.flush()
                    onProgress(downloaded, if (total > 0L) total else downloaded, 1f)
                }
            }
        }
        return dest
    }

    fun hasMatchingSigningCertificate(apkFile: File): Boolean {
        return runCatching {
            val installedDigests = getSigningCertSha256Set(installed = true, apkPath = null)
            val archiveDigests = getSigningCertSha256Set(installed = false, apkPath = apkFile.absolutePath)
            if (installedDigests.isEmpty() || archiveDigests.isEmpty()) {
                true
            } else {
                installedDigests.any { it in archiveDigests }
            }
        }.getOrDefault(true)
    }

    @Suppress("DEPRECATION")
    private fun getSigningCertSha256Set(installed: Boolean, apkPath: String?): Set<String> {
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            PackageManager.GET_SIGNATURES
        }
        val info = (if (installed) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageInfo(
                    context.packageName,
                    PackageManager.PackageInfoFlags.of(flags.toLong())
                )
            } else {
                context.packageManager.getPackageInfo(context.packageName, flags)
            }
        } else {
            val path = apkPath ?: return emptySet()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageArchiveInfo(
                    path,
                    PackageManager.PackageInfoFlags.of(flags.toLong())
                )
            } else {
                context.packageManager.getPackageArchiveInfo(path, flags)
            }
        }) ?: return emptySet()

        val rawSignatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            info.signingInfo?.let { si ->
                if (si.hasMultipleSigners()) si.apkContentsSigners else si.signingCertificateHistory
            } ?: info.signatures
        } else {
            info.signatures
        } ?: return emptySet()

        val digest = MessageDigest.getInstance("SHA-256")
        return rawSignatures.mapNotNull { sig ->
            runCatching {
                digest.reset()
                digest.digest(sig.toByteArray()).joinToString("") { "%02x".format(it) }
            }.getOrNull()
        }.toSet()
    }

    private fun isArchiveMatchingPackage(apkFile: File): Boolean {
        return runCatching {
            val archiveInfo: PackageInfo? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageArchiveInfo(
                    apkFile.absolutePath,
                    PackageManager.PackageInfoFlags.of(0L)
                )
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageArchiveInfo(apkFile.absolutePath, 0)
            }
            archiveInfo != null && archiveInfo.packageName == context.packageName
        }.getOrDefault(false)
    }

    private fun getPackageInfoCompat(pkgName: String): PackageInfo? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.packageManager.getPackageInfo(pkgName, PackageManager.PackageInfoFlags.of(0L))
        } else {
            @Suppress("DEPRECATION")
            context.packageManager.getPackageInfo(pkgName, 0)
        }
    }

    private fun computeFileSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { fis ->
            val buf = ByteArray(64 * 1024)
            while (true) {
                val n = fis.read(buf)
                if (n <= 0) break
                digest.update(buf, 0, n)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }
}

fun formatApkMbLabel(bytes: Long): String {
    if (bytes <= 0L) return ""
    val mb = bytes.toDouble() / (1024.0 * 1024.0)
    return String.format(java.util.Locale.US, "%.1f MB", mb)
}

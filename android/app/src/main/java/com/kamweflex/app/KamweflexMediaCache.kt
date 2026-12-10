package com.kamweflex.app

import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import androidx.media3.datasource.okhttp.OkHttpDataSource
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject

@OptIn(UnstableApi::class)
object KamweflexMediaCache {

    private const val MEDIA_CACHE_BYTES = 256L * 1024L * 1024L
    private const val OFFLINE_INDEX_FILE = "offline_lru_index.json"
    private const val MAX_LRU_OFFLINE_TRACKS = 2
    private const val VAULT_CACHE_MARKER = ".vault_cache_v1"

    @Volatile
    private var simpleCache: SimpleCache? = null

    @Volatile
    private var cacheDataSourceFactory: CacheDataSource.Factory? = null

    @Volatile
    private var offlineDir: File? = null

    private val _offlineTracks = MutableStateFlow<List<OfflineCachedTrack>>(emptyList())
    val offlineTracks: StateFlow<List<OfflineCachedTrack>> = _offlineTracks.asStateFlow()

    private fun getOkHttp(context: Context): OkHttpClient =
        KamweflexMediaVault.getOkHttpClient(context)

    fun ensureInitialized(context: Context) {
        if (simpleCache != null) return
        synchronized(this) {
            if (simpleCache != null) return
            val appCtx = context.applicationContext
            val cacheFolder = File(appCtx.cacheDir, "kamweflex_exo_cache").apply { mkdirs() }
            val marker = File(cacheFolder, VAULT_CACHE_MARKER)
            if (!marker.exists()) {
                cacheFolder.listFiles()?.forEach { child ->
                    if (child.name != VAULT_CACHE_MARKER) {
                        runCatching { child.deleteRecursively() }
                    }
                }
                runCatching { marker.createNewFile() }
            }
            val evictor = LeastRecentlyUsedCacheEvictor(MEDIA_CACHE_BYTES)
            val dbProvider = StandaloneDatabaseProvider(appCtx)
            val cache = SimpleCache(cacheFolder, evictor, dbProvider)
            simpleCache = cache

            val upstreamFactory = DefaultDataSource.Factory(
                appCtx,
                OkHttpDataSource.Factory(getOkHttp(appCtx))
                    .setUserAgent("KamweflexNativeAndroid/${BuildConfig.VERSION_NAME}")
            )
            cacheDataSourceFactory = CacheDataSource.Factory()
                .setCache(cache)
                .setUpstreamDataSourceFactory(upstreamFactory)
                .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR)

            val dir = File(appCtx.filesDir, "kamweflex_offline").apply { mkdirs() }
            offlineDir = dir
            loadOfflineIndex()
        }
    }

    fun getMediaSourceDataSourceFactory(context: Context): DataSource.Factory {
        ensureInitialized(context)
        return cacheDataSourceFactory!!
    }

    fun getOfflineFileIfAvailable(trackId: String): File? {
        val item = _offlineTracks.value.firstOrNull { it.id == trackId } ?: return null
        val f = File(item.localFilePath)
        return if (f.exists() && f.length() > 1024L) f else null
    }

    suspend fun cacheTrackForOfflineLru(context: Context, track: Track) {
        ensureInitialized(context)
        if (track.isVideo) return
        val remoteUrl = track.resolvedAudioUrl
        if (remoteUrl.isBlank() || !remoteUrl.startsWith("http")) return
        val dir = offlineDir ?: return

        withContext(Dispatchers.IO) {
            try {
                val safeName = track.id.replace(Regex("[^a-zA-Z0-9_-]"), "_")
                val dest = File(dir, "$safeName.mp3")
                if (!dest.exists() || dest.length() < 1024L) {
                    val req = Request.Builder().url(remoteUrl).get().build()
                    getOkHttp(context).newCall(req).execute().use { resp ->
                        if (!resp.isSuccessful) return@withContext
                        val contentType = resp.header("Content-Type")?.lowercase().orEmpty()
                        if (contentType.contains("text/html")) return@withContext
                        val body = resp.body ?: return@withContext
                        val tmp = File(dir, "$safeName.mp3.tmp")
                        body.byteStream().use { input ->
                            tmp.outputStream().use { output ->
                                input.copyTo(output, bufferSize = 16384)
                            }
                        }
                        if (tmp.length() > 1024L) {
                            tmp.renameTo(dest)
                        } else {
                            tmp.delete()
                            return@withContext
                        }
                    }
                }

                val entry = OfflineCachedTrack(
                    id = track.id,
                    title = track.title,
                    artistName = track.artistDisplay,
                    coverUrl = track.resolvedCoverUrl,
                    localFilePath = dest.absolutePath,
                    sizeBytes = dest.length(),
                    savedAtMs = System.currentTimeMillis()
                )
                val updated = listOf(entry) + _offlineTracks.value.filterNot { it.id == track.id }
                val kept = updated.take(MAX_LRU_OFFLINE_TRACKS)
                val evicted = updated.drop(MAX_LRU_OFFLINE_TRACKS)
                evicted.forEach { old ->
                    runCatching { File(old.localFilePath).delete() }
                }
                _offlineTracks.value = kept
                saveOfflineIndex()
            } catch (_: Throwable) {
                // Non-fatal background offline cache attempt
            }
        }
    }

    fun removeOfflineTrack(trackId: String) {
        val current = _offlineTracks.value
        val target = current.firstOrNull { it.id == trackId }
        if (target != null) {
            runCatching { File(target.localFilePath).delete() }
        }
        _offlineTracks.value = current.filterNot { it.id == trackId }
        saveOfflineIndex()
    }

    suspend fun saveVaultFileToDownloads(
        context: Context,
        track: Track,
        sourceFile: File,
        mimeType: String
    ): Boolean = withContext(Dispatchers.IO) {
        if (!sourceFile.exists() || sourceFile.length() <= 0L) return@withContext false
        val safeTitle = "${track.artistName} - ${track.title}"
            .replace(Regex("[\\\\/:*?\"<>|]"), "_")
            .trim()
            .ifBlank { track.id }
            .take(72)
        val ext = when {
            mimeType.contains("mp4", ignoreCase = true) || track.isVideo -> "mp4"
            mimeType.contains("m4a", ignoreCase = true) -> "m4a"
            mimeType.contains("wav", ignoreCase = true) -> "wav"
            mimeType.contains("ogg", ignoreCase = true) -> "ogg"
            else -> "mp3"
        }
        val finalMime = mimeType.ifBlank { if (track.isVideo) "video/mp4" else "audio/mpeg" }
        val fileName = "$safeTitle.$ext"

        return@withContext try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val resolver = context.contentResolver
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                    put(MediaStore.Downloads.MIME_TYPE, finalMime)
                    put(MediaStore.Downloads.RELATIVE_PATH, "${Environment.DIRECTORY_DOWNLOADS}/Kamweflex")
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: return@withContext false
                resolver.openOutputStream(itemUri)?.use { out ->
                    sourceFile.inputStream().use { input ->
                        input.copyTo(out, bufferSize = 32_768)
                    }
                } ?: run {
                    resolver.delete(itemUri, null, null)
                    return@withContext false
                }
                val doneValues = ContentValues().apply {
                    put(MediaStore.Downloads.IS_PENDING, 0)
                }
                resolver.update(itemUri, doneValues, null, null)
                true
            } else {
                val publicDir = File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                    "Kamweflex"
                )
                val targetDir = if (publicDir.exists() || publicDir.mkdirs()) {
                    publicDir
                } else {
                    File(
                        context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: context.filesDir,
                        "Kamweflex"
                    ).apply { mkdirs() }
                }
                val dest = File(targetDir, fileName)
                sourceFile.copyTo(dest, overwrite = true)
                dest.exists() && dest.length() > 0L
            }
        } catch (_: Throwable) {
            false
        }
    }

    fun enqueueAuthorizedDeviceDownload(context: Context, track: Track, downloadUrl: String): Boolean {
        return try {
            val safeTitle = "${track.artistName} - ${track.title}"
                .replace(Regex("[\\\\/:*?\"<>|]"), "_")
                .take(72)
            val ext = if (track.isVideo) "mp4" else "mp3"
            val req = DownloadManager.Request(Uri.parse(downloadUrl))
                .setTitle("${track.title} — Kamweflex")
                .setDescription("Downloading ${if (track.isVideo) "HD Video" else "320kbps MP3"} from Kamweflex")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(
                    Environment.DIRECTORY_DOWNLOADS,
                    "Kamweflex/$safeTitle.$ext"
                )
                .setAllowedOverMetered(true)
                .setAllowedOverRoaming(true)
            val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            dm.enqueue(req)
            true
        } catch (_: Throwable) {
            false
        }
    }

    private fun loadOfflineIndex() {
        val dir = offlineDir ?: return
        val file = File(dir, OFFLINE_INDEX_FILE)
        if (!file.exists()) return
        try {
            val arr = JSONArray(file.readText(Charsets.UTF_8))
            val list = mutableListOf<OfflineCachedTrack>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val path = obj.optStringOrEmpty("localFilePath")
                val localFile = File(path)
                if (path.isNotEmpty() && localFile.exists() && localFile.length() > 1024L) {
                    list.add(
                        OfflineCachedTrack(
                            id = obj.optStringOrEmpty("id"),
                            title = obj.optStringOrEmpty("title"),
                            artistName = obj.optStringOrEmpty("artistName"),
                            coverUrl = obj.optStringOrEmpty("coverUrl"),
                            localFilePath = path,
                            sizeBytes = localFile.length(),
                            savedAtMs = obj.optLong("savedAtMs", 0L)
                        )
                    )
                }
            }
            _offlineTracks.value = list.take(MAX_LRU_OFFLINE_TRACKS)
        } catch (_: Throwable) {
            _offlineTracks.value = emptyList()
        }
    }

    private fun saveOfflineIndex() {
        val dir = offlineDir ?: return
        val file = File(dir, OFFLINE_INDEX_FILE)
        try {
            val arr = JSONArray()
            _offlineTracks.value.forEach { item ->
                arr.put(
                    JSONObject().apply {
                        put("id", item.id)
                        put("title", item.title)
                        put("artistName", item.artistName)
                        put("coverUrl", item.coverUrl)
                        put("localFilePath", item.localFilePath)
                        put("sizeBytes", item.sizeBytes)
                        put("savedAtMs", item.savedAtMs)
                    }
                )
            }
            file.writeText(arr.toString(), Charsets.UTF_8)
        } catch (_: Throwable) {
            // ignore
        }
    }
}

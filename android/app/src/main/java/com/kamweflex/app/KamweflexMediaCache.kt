package com.kamweflex.app

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Environment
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
import java.util.concurrent.TimeUnit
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

    @Volatile
    private var simpleCache: SimpleCache? = null

    @Volatile
    private var cacheDataSourceFactory: CacheDataSource.Factory? = null

    @Volatile
    private var offlineDir: File? = null

    private val _offlineTracks = MutableStateFlow<List<OfflineCachedTrack>>(emptyList())
    val offlineTracks: StateFlow<List<OfflineCachedTrack>> = _offlineTracks.asStateFlow()

    private val okHttp = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .followRedirects(true)
        .build()

    fun ensureInitialized(context: Context) {
        if (simpleCache != null) return
        synchronized(this) {
            if (simpleCache != null) return
            val appCtx = context.applicationContext
            val cacheFolder = File(appCtx.cacheDir, "kamweflex_exo_cache").apply { mkdirs() }
            val evictor = LeastRecentlyUsedCacheEvictor(MEDIA_CACHE_BYTES)
            val dbProvider = StandaloneDatabaseProvider(appCtx)
            val cache = SimpleCache(cacheFolder, evictor, dbProvider)
            simpleCache = cache

            val upstreamFactory = DefaultDataSource.Factory(
                appCtx,
                OkHttpDataSource.Factory(okHttp).setUserAgent("KamweflexNativeAndroid/${BuildConfig.VERSION_NAME}")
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
                    okHttp.newCall(req).execute().use { resp ->
                        if (!resp.isSuccessful) return@withContext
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

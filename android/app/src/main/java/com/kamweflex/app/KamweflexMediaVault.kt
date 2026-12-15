package com.kamweflex.app

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import android.util.Base64
import com.google.firebase.firestore.Blob
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.ConnectionPool
import okhttp3.Dispatcher
import okhttp3.Interceptor
import okhttp3.MediaType
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.ResponseBody
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import okio.BufferedSource
import okio.Source
import okio.Timeout
import okio.buffer
import org.json.JSONArray
import org.json.JSONObject

sealed class VaultResolvedMedia {
    data class LocalFile(
        val file: File,
        val mimeType: String,
        val fileName: String
    ) : VaultResolvedMedia()

    data class RemoteUrl(
        val url: String,
        val mimeType: String,
        val fileName: String
    ) : VaultResolvedMedia()
}

private data class VaultFileMeta(
    val mimeType: String,
    val fileName: String,
    val expectedSizeBytes: Long
)

data class VaultUploadResult(
    val mediaId: String,
    val url: String,
    val storagePath: String,
    val fileName: String,
    val mimeType: String,
    val sizeBytes: Long
)

data class StagedUploadFile(
    val mediaId: String,
    val file: File,
    val fileName: String,
    val mimeType: String,
    val sizeBytes: Long
)

/**
 * Resolves and uploads Kamweflex Media Vault records (`firestore://mediaFiles/<id>` and `/api/media/<id>`)
 * directly from/to the shared Firebase Firestore database & Storage bucket without any WebView.
 */
object KamweflexMediaVault {

    private const val VAULT_CACHE_FOLDER = "kamweflex_vault_cache"
    private const val MAX_VAULT_CACHE_BYTES = 320L * 1024L * 1024L
    private const val CHUNK_BATCH_SIZE = 8
    private const val REST_BATCH_GET_SIZE = 10
    private const val SDK_MANIFEST_TIMEOUT_MS = 3_500L
    private const val MISSING_COOLDOWN_MS = 12_000L
    private const val MAX_VAULT_FILE_BYTES = 115L * 1024L * 1024L
    private const val MAX_VAULT_CHUNKS = 200
    private const val DEFAULT_UPLOAD_CHUNK_BYTES = 524_288
    private const val LARGE_UPLOAD_CHUNK_BYTES = 700_000

    private val inFlight = ConcurrentHashMap<String, CompletableDeferred<VaultResolvedMedia?>>()
    private val metaMemoryCache = ConcurrentHashMap<String, VaultFileMeta>()
    private val remoteUrlMemoryCache = ConcurrentHashMap<String, VaultResolvedMedia.RemoteUrl>()
    private val missingMediaCooldownUntil = ConcurrentHashMap<String, Long>()

    @Volatile
    private var sharedOkHttpClient: OkHttpClient? = null

    @Volatile
    private var sharedImageOkHttpClient: OkHttpClient? = null

    @Volatile
    private var sharedRawHttpClient: OkHttpClient? = null

    private fun getRawHttpClient(): OkHttpClient {
        sharedRawHttpClient?.let { return it }
        synchronized(this) {
            sharedRawHttpClient?.let { return it }
            val dispatcher = Dispatcher().apply {
                maxRequests = 48
                maxRequestsPerHost = 24
            }
            return OkHttpClient.Builder()
                .dispatcher(dispatcher)
                .connectionPool(ConnectionPool(20, 5, TimeUnit.MINUTES))
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(25, TimeUnit.SECONDS)
                .writeTimeout(15, TimeUnit.SECONDS)
                .followRedirects(true)
                .build()
                .also { sharedRawHttpClient = it }
        }
    }

    /**
     * Dedicated high-priority HTTP client for cover artwork & avatars so small image downloads
     * never stall behind large audio/video ExoPlayer buffer streams.
     */
    fun getImageOkHttpClient(context: Context): OkHttpClient {
        sharedImageOkHttpClient?.let { return it }
        synchronized(this) {
            sharedImageOkHttpClient?.let { return it }
            val appCtx = context.applicationContext
            val dispatcher = Dispatcher().apply {
                maxRequests = 72
                maxRequestsPerHost = 28
            }
            val client = OkHttpClient.Builder()
                .dispatcher(dispatcher)
                .connectionPool(ConnectionPool(24, 5, TimeUnit.MINUTES))
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(20, TimeUnit.SECONDS)
                .writeTimeout(15, TimeUnit.SECONDS)
                .followRedirects(true)
                .addInterceptor(VaultMediaInterceptor(appCtx))
                .build()
            sharedImageOkHttpClient = client
            return client
        }
    }

    fun getOkHttpClient(context: Context): OkHttpClient {
        sharedOkHttpClient?.let { return it }
        synchronized(this) {
            sharedOkHttpClient?.let { return it }
            val appCtx = context.applicationContext
            val dispatcher = Dispatcher().apply {
                maxRequests = 56
                maxRequestsPerHost = 20
            }
            val client = OkHttpClient.Builder()
                .dispatcher(dispatcher)
                .connectionPool(ConnectionPool(16, 5, TimeUnit.MINUTES))
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(90, TimeUnit.SECONDS)
                .writeTimeout(30, TimeUnit.SECONDS)
                .followRedirects(true)
                .addInterceptor(VaultMediaInterceptor(appCtx))
                .build()
            sharedOkHttpClient = client
            return client
        }
    }

    internal fun selectStartupCoverPrefetchUrls(tracks: List<Track>, limit: Int = 12): List<String> {
        if (tracks.isEmpty() || limit <= 0) return emptyList()
        val ordered = LinkedHashSet<String>()
        val featured = tracks.firstOrNull { it.isFeatured } ?: tracks.maxByOrNull { it.streams }
        featured?.resolvedCoverUrl?.takeIf { it.isNotBlank() }?.let { ordered.add(it) }
        tracks.take(6).forEach { tr ->
            tr.resolvedCoverUrl.takeIf { it.isNotBlank() }?.let { ordered.add(it) }
        }
        tracks.filter { it.isFeatured || it.isTrending }.take(8).forEach { tr ->
            tr.resolvedCoverUrl.takeIf { it.isNotBlank() }?.let { ordered.add(it) }
        }
        tracks.forEach { tr ->
            if (ordered.size >= limit) return@forEach
            tr.resolvedCoverUrl.takeIf { it.isNotBlank() }?.let { ordered.add(it) }
        }
        return ordered.take(limit)
    }

    suspend fun prewarmVaultCovers(context: Context, tracks: List<Track>, limit: Int = 8) = withContext(Dispatchers.IO) {
        val vaultIds = LinkedHashSet<String>()
        for (url in selectStartupCoverPrefetchUrls(tracks, limit = limit * 2)) {
            val id = extractVaultMediaId(url, null) ?: continue
            vaultIds.add(id)
            if (vaultIds.size >= limit) break
        }
        if (vaultIds.isEmpty()) return@withContext
        val appCtx = context.applicationContext
        vaultIds.chunked(4).forEach { batch ->
            coroutineScope {
                batch.map { mediaId ->
                    async(Dispatchers.IO) {
                        runCatching { resolveVaultMedia(appCtx, mediaId) }
                    }
                }.awaitAll()
            }
        }
    }

    internal fun isAssembledMediaSizeValid(actualSizeBytes: Long, expectedSizeBytes: Long): Boolean {
        return actualSizeBytes > 0L && (expectedSizeBytes <= 0L || actualSizeBytes == expectedSizeBytes)
    }

    internal fun computeChunkGeometry(totalBytes: Long): Pair<Int, Int> {
        val safeTotal = totalBytes.coerceAtLeast(1L)
        val preferredSize = if (safeTotal > 80L * 1024L * 1024L) {
            LARGE_UPLOAD_CHUNK_BYTES
        } else {
            DEFAULT_UPLOAD_CHUNK_BYTES
        }
        val computedSize = maxOf(
            preferredSize,
            ((safeTotal + MAX_VAULT_CHUNKS - 1) / MAX_VAULT_CHUNKS).toInt()
        ).coerceAtMost(760_000)
        val count = ((safeTotal + computedSize - 1) / computedSize).toInt().coerceIn(1, MAX_VAULT_CHUNKS)
        return computedSize to count
    }

    /**
     * Stages a user-selected Android Uri once into an internal temp file so Storage upload attempts
     * and Firestore Media Vault fallback both read cleanly without re-opening picker streams.
     */
    suspend fun stageUriToTempFile(
        context: Context,
        uri: Uri,
        folder: String,
        preferredFileName: String? = null,
        preferredMimeType: String? = null
    ): Result<StagedUploadFile> = withContext(Dispatchers.IO) {
        val appCtx = context.applicationContext
        val safeFolder = folder.takeIf { it in listOf("tracks", "videos", "covers", "avatars", "documents") }
            ?: "tracks"

        var resolvedName = preferredFileName?.trim().orEmpty()
        runCatching {
            appCtx.contentResolver.query(
                uri,
                arrayOf(OpenableColumns.DISPLAY_NAME),
                null,
                null,
                null
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (resolvedName.isBlank() && nameIdx >= 0) {
                        resolvedName = cursor.getString(nameIdx)?.trim().orEmpty()
                    }
                }
            }
        }
        if (resolvedName.isBlank()) resolvedName = uri.lastPathSegment?.substringAfterLast('/')?.trim().orEmpty()
        val cleanFileName = resolvedName.ifBlank {
            when (safeFolder) {
                "videos" -> "video.mp4"
                "covers", "avatars" -> "cover.jpg"
                else -> "track.mp3"
            }
        }.replace(Regex("[^a-zA-Z0-9._-]"), "_").take(140).ifBlank { "media_file" }

        val rawMime = preferredMimeType?.trim().orEmpty().ifBlank { appCtx.contentResolver.getType(uri).orEmpty() }
        val inferred = inferPlayableMimeType(rawMime, cleanFileName)
        val safeMime = (if (inferred == "application/octet-stream") {
            when (safeFolder) {
                "videos" -> "video/mp4"
                "covers", "avatars" -> "image/jpeg"
                else -> "audio/mpeg"
            }
        } else {
            inferred
        }).take(115)

        val mediaId = "med_${safeFolder.take(3).lowercase(Locale.US)}_${System.currentTimeMillis()}_${(System.nanoTime() and 0xFFFFFFL).toString(36)}"
            .take(96)
        val tempDir = File(appCtx.cacheDir, "kamweflex_upload_tmp").apply { mkdirs() }
        val stagedFile = File(tempDir, "${mediaId}.upload")

        try {
            val stream = appCtx.contentResolver.openInputStream(uri)
                ?: return@withContext Result.failure(IllegalStateException("Could not open selected file."))

            var totalBytes = 0L
            stream.use { input ->
                FileOutputStream(stagedFile).use { fos ->
                    val buffer = ByteArray(64 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read <= 0) break
                        totalBytes += read.toLong()
                        if (totalBytes > MAX_VAULT_FILE_BYTES) {
                            runCatching { if (stagedFile.exists()) stagedFile.delete() }
                            return@withContext Result.failure(
                                IllegalArgumentException("Selected file exceeds the 130 MB upload limit.")
                            )
                        }
                        fos.write(buffer, 0, read)
                    }
                    fos.flush()
                }
            }

            if (totalBytes <= 0L) {
                runCatching { if (stagedFile.exists()) stagedFile.delete() }
                return@withContext Result.failure(IllegalArgumentException("Selected file is empty (0 bytes)."))
            }

            Result.success(
                StagedUploadFile(
                    mediaId = mediaId,
                    file = stagedFile,
                    fileName = cleanFileName,
                    mimeType = safeMime,
                    sizeBytes = totalBytes
                )
            )
        } catch (t: Throwable) {
            runCatching { if (stagedFile.exists()) stagedFile.delete() }
            Result.failure(t)
        }
    }

    /**
     * Uploads a pre-staged Android file directly to the shared Kamweflex Firestore Media Vault
     * (`mediaFiles/{mediaId}` manifest + `chunks/chunk_{index}` blobs) so tracks, videos, covers,
     * and repair submissions synchronize seamlessly across Android and Web without failing on an
     * unavailable Cloud Storage bucket.
     */
    suspend fun uploadStagedFileToMediaVault(
        context: Context,
        staged: StagedUploadFile,
        folder: String,
        uploaderUid: String,
        onProgress: (Int) -> Unit = {}
    ): Result<VaultUploadResult> = withContext(Dispatchers.IO) {
        val appCtx = context.applicationContext
        KamweflexFirebase.ensureInitialized(appCtx)
        val safeFolder = folder.takeIf { it in listOf("tracks", "videos", "covers", "avatars", "documents") }
            ?: "tracks"

        val mediaId = staged.mediaId
        val stagedFile = staged.file
        val totalBytes = staged.sizeBytes
        val cleanFileName = staged.fileName
        val safeMime = staged.mimeType
        val storagePath = "firestore://mediaFiles/$mediaId"
        val db = KamweflexFirebase.db
        val manifestRef = db.collection("mediaFiles").document(mediaId)
        var manifestCreated = false

        try {
            if (!stagedFile.exists() || totalBytes <= 0L) {
                return@withContext Result.failure(IllegalStateException("Selected upload file is no longer available."))
            }

            val (chunkSize, chunkCount) = computeChunkGeometry(totalBytes)
            onProgress(3)

            // Step 1: Create Master-Gated manifest in 'uploading' status
            val manifestData = hashMapOf<String, Any>(
                "id" to mediaId,
                "folder" to safeFolder,
                "fileName" to cleanFileName,
                "mimeType" to safeMime,
                "sizeBytes" to totalBytes,
                "chunkCount" to chunkCount,
                "status" to "uploading",
                "uploaderId" to uploaderUid,
                "storagePath" to storagePath,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            manifestRef.set(manifestData).await()
            manifestCreated = true
            onProgress(6)

            // Step 2: Upload bounded sequential/batched chunks to /mediaFiles/{id}/chunks/chunk_{i}
            val uploadedChunks = java.util.concurrent.atomic.AtomicInteger(0)
            val concurrency = if (totalBytes > 10L * 1024L * 1024L) 3 else 2
            var batchStart = 0
            RandomAccessFile(stagedFile, "r").use { raf ->
                while (batchStart < chunkCount) {
                    val batchEnd = minOf(chunkCount, batchStart + concurrency)
                    val batchSlices = (batchStart until batchEnd).map { idx ->
                        val offset = idx.toLong() * chunkSize.toLong()
                        val remaining = (totalBytes - offset).coerceAtLeast(0L)
                        val len = minOf(chunkSize.toLong(), remaining).toInt().coerceAtLeast(1)
                        val bytes = ByteArray(len)
                        raf.seek(offset)
                        raf.readFully(bytes)
                        idx to bytes
                    }

                    coroutineScope {
                        batchSlices.map { (idx, bytes) ->
                            async(Dispatchers.IO) {
                                val chunkDocRef = manifestRef.collection("chunks").document("chunk_$idx")
                                val chunkPayload = hashMapOf<String, Any>(
                                    "mediaId" to mediaId,
                                    "index" to idx,
                                    "byteLength" to bytes.size,
                                    "uploaderId" to uploaderUid,
                                    "data" to Blob.fromBytes(bytes),
                                    "createdAt" to FieldValue.serverTimestamp()
                                )
                                var lastErr: Throwable? = null
                                for (attempt in 0 until 3) {
                                    try {
                                        chunkDocRef.set(chunkPayload).await()
                                        lastErr = null
                                        break
                                    } catch (t: Throwable) {
                                        lastErr = t
                                        if (attempt < 2) {
                                            kotlinx.coroutines.delay(450L * (attempt + 1))
                                        }
                                    }
                                }
                                if (lastErr != null) throw lastErr

                                val done = uploadedChunks.incrementAndGet()
                                val pct = 6 + ((done * 90) / chunkCount).coerceIn(1, 90)
                                onProgress(pct)
                            }
                        }.awaitAll()
                    }
                    batchStart = batchEnd
                }
            }

            // Step 3: Finalize manifest from 'uploading' -> 'ready'
            manifestRef.update(
                mapOf(
                    "status" to "ready",
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            onProgress(98)

            // Step 4: Prime local Vault cache so the uploader's cover/playback renders immediately
            runCatching {
                val dir = vaultDir(appCtx)
                val key = safeCacheFileKey(mediaId)
                val cacheFile = File(dir, "$key.bin")
                if (stagedFile.exists() && stagedFile.length() == totalBytes) {
                    stagedFile.copyTo(cacheFile, overwrite = true)
                    writeDiskMeta(dir, key, VaultFileMeta(safeMime, cleanFileName, totalBytes))
                    pruneVaultCacheIfNeeded(dir, keepKey = key)
                }
            }

            onProgress(100)
            Result.success(
                VaultUploadResult(
                    mediaId = mediaId,
                    url = "/api/media/$mediaId",
                    storagePath = storagePath,
                    fileName = cleanFileName,
                    mimeType = safeMime,
                    sizeBytes = totalBytes
                )
            )
        } catch (t: Throwable) {
            if (manifestCreated) {
                // Cleanup must outlive upload cancellation; otherwise the cancelled coroutine
                // would cancel the Firestore query/batch and leave orphaned binary chunks.
                withContext(NonCancellable) {
                    // Firestore does not cascade-delete subcollections. Remove this uploader's
                    // partial chunks before deleting the uploading manifest.
                    runCatching {
                        val partialChunks = manifestRef.collection("chunks")
                            .whereEqualTo("uploaderId", uploaderUid)
                            .get()
                            .await()
                        if (partialChunks.documents.isNotEmpty()) {
                            val cleanupBatch = db.batch()
                            partialChunks.documents.forEach { cleanupBatch.delete(it.reference) }
                            cleanupBatch.commit().await()
                        }
                        manifestRef.delete().await()
                    }.onFailure { cleanupError ->
                        android.util.Log.w(
                            "KamweflexVault",
                            "Could not fully clean partial upload $mediaId after failure.",
                            cleanupError
                        )
                    }
                }
            }
            Result.failure(t)
        } finally {
            runCatching { if (stagedFile.exists()) stagedFile.delete() }
        }
    }

    suspend fun uploadUriToMediaVault(
        context: Context,
        uri: Uri,
        folder: String,
        uploaderUid: String,
        preferredFileName: String? = null,
        preferredMimeType: String? = null,
        onProgress: (Int) -> Unit = {}
    ): Result<VaultUploadResult> = withContext(Dispatchers.IO) {
        val staged = stageUriToTempFile(
            context = context,
            uri = uri,
            folder = folder,
            preferredFileName = preferredFileName,
            preferredMimeType = preferredMimeType
        ).getOrElse { err ->
            return@withContext Result.failure(err)
        }
        uploadStagedFileToMediaVault(
            context = context,
            staged = staged,
            folder = folder,
            uploaderUid = uploaderUid,
            onProgress = onProgress
        )
    }

    fun getCachedFileForUrl(
        context: Context?,
        rawUrl: String?,
        storagePath: String? = null
    ): File? {
        if (context == null) return null
        val vaultId = extractVaultMediaId(rawUrl, storagePath) ?: return null
        return getCachedVaultFileIfReady(context, vaultId)?.file
    }

    fun resolveVaultMediaBlocking(context: Context, rawMediaId: String): VaultResolvedMedia? {
        return runBlocking(Dispatchers.IO) {
            resolveVaultMedia(context, rawMediaId)
        }
    }

    suspend fun resolveVaultMedia(context: Context, rawMediaId: String): VaultResolvedMedia? {
        val mediaId = sanitizeVaultId(rawMediaId) ?: return null
        val appCtx = context.applicationContext
        KamweflexFirebase.ensureInitialized(appCtx)

        getCachedVaultFileIfReady(appCtx, mediaId)?.let { return it }
        remoteUrlMemoryCache[mediaId]?.let { return it }

        val cooldownUntil = missingMediaCooldownUntil[mediaId] ?: 0L
        if (cooldownUntil > System.currentTimeMillis()) {
            return null
        }

        val existingFlight = inFlight[mediaId]
        if (existingFlight != null) {
            return runCatching { existingFlight.await() }.getOrNull()
        }

        val deferred = CompletableDeferred<VaultResolvedMedia?>()
        val raced = inFlight.putIfAbsent(mediaId, deferred)
        if (raced != null) {
            return runCatching { raced.await() }.getOrNull()
        }

        return try {
            val resolved = withContext(Dispatchers.IO) {
                fetchAndAssembleVaultMedia(appCtx, mediaId)
            }
            if (resolved == null) {
                missingMediaCooldownUntil[mediaId] = System.currentTimeMillis() + MISSING_COOLDOWN_MS
            } else {
                missingMediaCooldownUntil.remove(mediaId)
                if (resolved is VaultResolvedMedia.RemoteUrl) {
                    remoteUrlMemoryCache[mediaId] = resolved
                }
            }
            deferred.complete(resolved)
            resolved
        } catch (t: Throwable) {
            android.util.Log.w("KamweflexVault", "Failed resolving vault media $mediaId", t)
            missingMediaCooldownUntil[mediaId] = System.currentTimeMillis() + MISSING_COOLDOWN_MS
            deferred.complete(null)
            null
        } finally {
            inFlight.remove(mediaId, deferred)
        }
    }

    private fun sanitizeVaultId(raw: String): String? {
        val clean = raw.trim().substringBefore("?").substringBefore("/").trim()
        if (clean.isEmpty() || clean.length > 240) return null
        return clean
    }

    private fun vaultDir(context: Context): File =
        File(context.applicationContext.cacheDir, VAULT_CACHE_FOLDER).apply { mkdirs() }

    private fun safeCacheFileKey(mediaId: String): String =
        mediaId.replace(Regex("[^a-zA-Z0-9._-]"), "_")

    private fun getCachedVaultFileIfReady(context: Context, mediaId: String): VaultResolvedMedia.LocalFile? {
        val dir = vaultDir(context)
        val key = safeCacheFileKey(mediaId)
        val dataFile = File(dir, "$key.bin")
        if (!dataFile.exists() || dataFile.length() <= 0L) return null

        val meta = readDiskMeta(dir, key)
        if (meta != null && meta.expectedSizeBytes > 0L && dataFile.length() != meta.expectedSizeBytes) {
            return null
        }

        runCatching { dataFile.setLastModified(System.currentTimeMillis()) }
        val mime = meta?.mimeType?.ifBlank { null } ?: "application/octet-stream"
        val fileName = meta?.fileName?.ifBlank { null } ?: "$key.bin"
        return VaultResolvedMedia.LocalFile(dataFile, mime, fileName)
    }

    private fun readDiskMeta(dir: File, key: String): VaultFileMeta? {
        metaMemoryCache[key]?.let { return it }
        val metaFile = File(dir, "$key.meta")
        if (!metaFile.exists()) return null
        return runCatching {
            val lines = metaFile.readLines(Charsets.UTF_8)
            val mime = lines.getOrNull(0)?.trim().orEmpty()
            val fileName = lines.getOrNull(1)?.trim().orEmpty()
            val expectedSize = lines.getOrNull(2)?.trim()?.toLongOrNull() ?: 0L
            VaultFileMeta(mime, fileName, expectedSize).also {
                metaMemoryCache[key] = it
            }
        }.getOrNull()
    }

    private fun writeDiskMeta(dir: File, key: String, meta: VaultFileMeta) {
        metaMemoryCache[key] = meta
        val metaFile = File(dir, "$key.meta")
        runCatching {
            metaFile.writeText("${meta.mimeType}\n${meta.fileName}\n${meta.expectedSizeBytes}", Charsets.UTF_8)
        }
    }

    private suspend fun fetchAndAssembleVaultMedia(
        context: Context,
        mediaId: String
    ): VaultResolvedMedia? {
        val db = KamweflexFirebase.db
        val manifestDoc = withTimeoutOrNull(SDK_MANIFEST_TIMEOUT_MS) {
            runCatching {
                db.collection("mediaFiles").document(mediaId).get().await()
            }.getOrNull()
        }

        if (manifestDoc == null) {
            return fetchVaultViaFirestoreRest(context, mediaId)
        }
        if (!manifestDoc.exists()) {
            return fetchVaultViaFirestoreRest(context, mediaId)
        }

        val fileName = manifestDoc.getString("fileName")?.trim().orEmpty().ifBlank { "$mediaId.bin" }
        val rawMime = manifestDoc.getString("mimeType")?.trim().orEmpty()
        val mimeType = inferPlayableMimeType(rawMime, fileName)

        val migratedUrl = manifestDoc.getString("migratedDownloadUrl")?.trim().orEmpty()
        if (migratedUrl.startsWith("https://", ignoreCase = true) ||
            migratedUrl.startsWith("http://", ignoreCase = true)
        ) {
            return VaultResolvedMedia.RemoteUrl(migratedUrl, mimeType, fileName)
        }

        val migratedStoragePath = manifestDoc.getString("migratedToStoragePath")?.trim().orEmpty()
            .removePrefix("gs://${BuildConfig.FIREBASE_STORAGE_BUCKET}/")
            .trimStart('/')
        if (migratedStoragePath.isNotBlank() && !migratedStoragePath.startsWith("firestore://", ignoreCase = true)) {
            val resolvedStorageUrl = withTimeoutOrNull(4_000L) {
                runCatching {
                    KamweflexFirebase.storage.reference.child(migratedStoragePath).downloadUrl.await().toString()
                }.getOrNull()
            }
            if (!resolvedStorageUrl.isNullOrBlank()) {
                return VaultResolvedMedia.RemoteUrl(resolvedStorageUrl, mimeType, fileName)
            }
        }

        val status = manifestDoc.getString("status")?.trim().orEmpty()
        if (status.isNotEmpty() && !status.equals("ready", ignoreCase = true)) {
            android.util.Log.w("KamweflexVault", "Vault media $mediaId has non-ready status=$status")
        }

        val chunkCount = ((manifestDoc.get("chunkCount") as? Number)?.toInt() ?: 1).coerceAtLeast(1)
        val expectedSizeBytes = ((manifestDoc.get("sizeBytes") as? Number)?.toLong() ?: 0L).coerceAtLeast(0L)

        val dir = vaultDir(context)
        val key = safeCacheFileKey(mediaId)
        val destFile = File(dir, "$key.bin")
        val tmpFile = File(dir, "$key.bin.tmp.${System.nanoTime()}")

        var totalWritten = 0L
        var completed = false
        var fallbackToRest = false
        try {
            FileOutputStream(tmpFile).use { fos ->
                val mediaDocRef = db.collection("mediaFiles").document(mediaId)
                var batchStart = 0
                while (batchStart < chunkCount) {
                    val batchEnd = minOf(chunkCount, batchStart + CHUNK_BATCH_SIZE)
                    val chunkSnaps: List<DocumentSnapshot>? = withTimeoutOrNull(8_000L) {
                        runCatching {
                            coroutineScope {
                                (batchStart until batchEnd).map { idx ->
                                    async(Dispatchers.IO) {
                                        mediaDocRef.collection("chunks").document("chunk_$idx").get().await()
                                    }
                                }.awaitAll()
                            }
                        }.getOrNull()
                    }
                    if (chunkSnaps == null) {
                        fallbackToRest = true
                        break
                    }

                    for (snap in chunkSnaps) {
                        if (!snap.exists()) {
                            return null
                        }
                        val bytes = snap.getBlob("data")?.toBytes()
                            ?: return null
                        if (bytes.isNotEmpty()) {
                            fos.write(bytes)
                            totalWritten += bytes.size.toLong()
                        }
                    }
                    batchStart = batchEnd
                }
                fos.flush()
            }

            if (fallbackToRest) {
                runCatching { tmpFile.delete() }
                return fetchVaultViaFirestoreRest(context, mediaId)
            }

            if (!isAssembledMediaSizeValid(totalWritten, expectedSizeBytes)) {
                android.util.Log.w(
                    "KamweflexVault",
                    "Vault media $mediaId size mismatch: expected=$expectedSizeBytes actual=$totalWritten"
                )
                return null
            }
            if (destFile.exists()) {
                destFile.delete()
            }
            if (!tmpFile.renameTo(destFile)) {
                tmpFile.copyTo(destFile, overwrite = true)
            }
            completed = true
            writeDiskMeta(
                dir,
                key,
                VaultFileMeta(
                    mimeType = mimeType,
                    fileName = fileName,
                    expectedSizeBytes = if (expectedSizeBytes > 0L) expectedSizeBytes else totalWritten
                )
            )
            pruneVaultCacheIfNeeded(dir, keepKey = key)
            return VaultResolvedMedia.LocalFile(destFile, mimeType, fileName)
        } finally {
            if (!completed || tmpFile.exists()) {
                runCatching { tmpFile.delete() }
            }
        }
    }

    private suspend fun fetchVaultViaFirestoreRest(
        context: Context,
        mediaId: String
    ): VaultResolvedMedia? {
        val projectId = BuildConfig.FIREBASE_PROJECT_ID.trim()
        val dbId = BuildConfig.FIREBASE_DB_ID.trim().ifBlank { "(default)" }
        val apiKey = BuildConfig.FIREBASE_API_KEY.trim()
        if (projectId.isBlank() || apiKey.isBlank()) return null

        val encodedKey = Uri.encode(apiKey)
        val rawDocPrefix = "projects/$projectId/databases/$dbId/documents"
        val baseDocsUrl =
            "https://firestore.googleapis.com/v1/projects/${Uri.encode(projectId)}/databases/${Uri.encode(dbId)}/documents"
        val idToken = runCatching {
            withTimeoutOrNull(1_500L) { KamweflexFirebase.auth.currentUser?.getIdToken(false)?.await()?.token }
        }.getOrNull()
        val rawHttp = getRawHttpClient()

        val manifestReq = Request.Builder()
            .url("$baseDocsUrl/mediaFiles/${Uri.encode(mediaId)}?key=$encodedKey")
            .apply { if (!idToken.isNullOrBlank()) header("Authorization", "Bearer $idToken") }
            .get()
            .build()

        val manifestJson = runCatching {
            rawHttp.newCall(manifestReq).execute().use { resp ->
                if (!resp.isSuccessful) return null
                JSONObject(resp.body?.string().orEmpty())
            }
        }.getOrNull() ?: return null

        val fields = manifestJson.optJSONObject("fields") ?: return null
        fun strField(name: String): String =
            fields.optJSONObject(name)?.optString("stringValue", "").orEmpty().trim()

        fun longField(name: String, defaultVal: Long): Long {
            val f = fields.optJSONObject(name) ?: return defaultVal
            return f.optString("integerValue").toLongOrNull()
                ?: if (f.has("doubleValue")) f.optDouble("doubleValue", defaultVal.toDouble()).toLong() else defaultVal
        }

        val fileName = strField("fileName").ifBlank { "$mediaId.bin" }
        val mimeType = inferPlayableMimeType(strField("mimeType"), fileName)
        val migratedUrl = strField("migratedDownloadUrl")
        if (migratedUrl.startsWith("https://", ignoreCase = true) ||
            migratedUrl.startsWith("http://", ignoreCase = true)
        ) {
            return VaultResolvedMedia.RemoteUrl(migratedUrl, mimeType, fileName)
        }

        val migratedStoragePath = strField("migratedToStoragePath")
            .removePrefix("gs://${BuildConfig.FIREBASE_STORAGE_BUCKET}/")
            .trimStart('/')
        if (migratedStoragePath.isNotBlank() && !migratedStoragePath.startsWith("firestore://", ignoreCase = true)) {
            val resolvedStorageUrl = withTimeoutOrNull(4_000L) {
                runCatching {
                    KamweflexFirebase.storage.reference.child(migratedStoragePath).downloadUrl.await().toString()
                }.getOrNull()
            }
            if (!resolvedStorageUrl.isNullOrBlank()) {
                return VaultResolvedMedia.RemoteUrl(resolvedStorageUrl, mimeType, fileName)
            }
        }

        val chunkCount = longField("chunkCount", 1L).toInt().coerceIn(1, MAX_VAULT_CHUNKS)
        val expectedSizeBytes = longField("sizeBytes", 0L).coerceAtLeast(0L)

        val dir = vaultDir(context)
        val key = safeCacheFileKey(mediaId)
        val destFile = File(dir, "$key.bin")
        val tmpFile = File(dir, "$key.bin.tmp.rest.${System.nanoTime()}")

        var totalWritten = 0L
        var completed = false
        val jsonMediaType = "application/json; charset=utf-8".toMediaType()
        try {
            FileOutputStream(tmpFile).use { fos ->
                var batchStart = 0
                while (batchStart < chunkCount) {
                    val batchEnd = minOf(chunkCount, batchStart + REST_BATCH_GET_SIZE)
                    val docNames = JSONArray()
                    for (idx in batchStart until batchEnd) {
                        docNames.put("$rawDocPrefix/mediaFiles/$mediaId/chunks/chunk_$idx")
                    }
                    val bodyJson = JSONObject().put("documents", docNames)
                    val batchReq = Request.Builder()
                        .url("$baseDocsUrl:batchGet?key=$encodedKey")
                        .apply { if (!idToken.isNullOrBlank()) header("Authorization", "Bearer $idToken") }
                        .post(bodyJson.toString().toRequestBody(jsonMediaType))
                        .build()

                    val rowsRaw = rawHttp.newCall(batchReq).execute().use { resp ->
                        if (!resp.isSuccessful) return null
                        resp.body?.string().orEmpty()
                    }
                    val rowsArr = runCatching { JSONArray(rowsRaw) }.getOrNull() ?: return null
                    val bytesByIdx = HashMap<Int, ByteArray>()
                    for (r in 0 until rowsArr.length()) {
                        val row = rowsArr.optJSONObject(r) ?: continue
                        val found = row.optJSONObject("found") ?: continue
                        val docName = found.optString("name", "")
                        val chunkIdx = docName.substringAfterLast("chunk_", "").toIntOrNull() ?: continue
                        val b64 = found.optJSONObject("fields")
                            ?.optJSONObject("data")
                            ?.optString("bytesValue", "")
                            .orEmpty()
                        if (b64.isEmpty()) continue
                        val decoded = runCatching { Base64.decode(b64, Base64.DEFAULT) }.getOrNull() ?: continue
                        bytesByIdx[chunkIdx] = decoded
                    }
                    for (idx in batchStart until batchEnd) {
                        val bytes = bytesByIdx[idx] ?: return null
                        if (bytes.isNotEmpty()) {
                            fos.write(bytes)
                            totalWritten += bytes.size.toLong()
                        }
                    }
                    batchStart = batchEnd
                }
                fos.flush()
            }

            if (!isAssembledMediaSizeValid(totalWritten, expectedSizeBytes)) {
                return null
            }
            if (destFile.exists()) destFile.delete()
            if (!tmpFile.renameTo(destFile)) tmpFile.copyTo(destFile, overwrite = true)
            completed = true
            writeDiskMeta(
                dir,
                key,
                VaultFileMeta(
                    mimeType = mimeType,
                    fileName = fileName,
                    expectedSizeBytes = if (expectedSizeBytes > 0L) expectedSizeBytes else totalWritten
                )
            )
            pruneVaultCacheIfNeeded(dir, keepKey = key)
            return VaultResolvedMedia.LocalFile(destFile, mimeType, fileName)
        } catch (_: Throwable) {
            return null
        } finally {
            if (!completed || tmpFile.exists()) {
                runCatching { tmpFile.delete() }
            }
        }
    }

    private fun pruneVaultCacheIfNeeded(dir: File, keepKey: String) {
        val bins = dir.listFiles { f -> f.isFile && f.name.endsWith(".bin") }?.toList().orEmpty()
        var total = bins.sumOf { it.length() }
        if (total <= MAX_VAULT_CACHE_BYTES) return

        val orderedOldestFirst = bins.sortedBy { it.lastModified() }
        for (file in orderedOldestFirst) {
            if (total <= MAX_VAULT_CACHE_BYTES) break
            val key = file.name.removeSuffix(".bin")
            if (key == keepKey) continue
            val len = file.length()
            if (file.delete()) {
                total -= len
                File(dir, "$key.meta").delete()
                metaMemoryCache.remove(key)
            }
        }
    }

    fun inferPlayableMimeType(rawMime: String?, fileName: String?): String {
        val clean = rawMime?.trim()?.lowercase(Locale.US).orEmpty()
        if (clean.isNotEmpty() && clean != "application/octet-stream" && clean != "binary/octet-stream") {
            return clean
        }
        val lowerName = fileName?.trim()?.lowercase(Locale.US).orEmpty()
        return when {
            lowerName.endsWith(".mp3") -> "audio/mpeg"
            lowerName.endsWith(".m4a") -> "audio/mp4"
            lowerName.endsWith(".aac") -> "audio/aac"
            lowerName.endsWith(".wav") -> "audio/wav"
            lowerName.endsWith(".ogg") || lowerName.endsWith(".oga") -> "audio/ogg"
            lowerName.endsWith(".flac") -> "audio/flac"
            lowerName.endsWith(".mp4") || lowerName.endsWith(".m4v") -> "video/mp4"
            lowerName.endsWith(".webm") -> "video/webm"
            lowerName.endsWith(".mov") -> "video/quicktime"
            lowerName.endsWith(".mkv") -> "video/x-matroska"
            lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg") -> "image/jpeg"
            lowerName.endsWith(".png") -> "image/png"
            lowerName.endsWith(".webp") -> "image/webp"
            else -> {
                val ext = lowerName.substringAfterLast('.', "")
                if (ext.isNotEmpty()) {
                    MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "application/octet-stream"
                } else {
                    "application/octet-stream"
                }
            }
        }
    }

    private class VaultMediaInterceptor(
        private val appContext: Context
    ) : Interceptor {

        override fun intercept(chain: Interceptor.Chain): Response {
            val request = chain.request()
            val rawUrl = request.url.toString()
            val storageRoutePrefix = "/api/firebase-storage/"
            val encodedPath = request.url.encodedPath
            if (encodedPath.startsWith(storageRoutePrefix)) {
                val storagePath = android.net.Uri.decode(encodedPath.removePrefix(storageRoutePrefix))
                    .trim().trimStart('/')
                if (storagePath.isNotBlank()) {
                    val downloadUrl = runCatching {
                        runBlocking {
                            withTimeoutOrNull(8_000L) {
                                KamweflexFirebase.storage.reference.child(storagePath).downloadUrl.await().toString()
                            }
                        }
                    }.getOrNull()
                    if (!downloadUrl.isNullOrBlank()) {
                        return chain.proceed(request.newBuilder().url(downloadUrl).build())
                    }
                    android.util.Log.w("KamweflexVault", "Could not resolve Firebase Storage path for media playback.")
                }
                return Response.Builder()
                    .request(request)
                    .protocol(Protocol.HTTP_1_1)
                    .code(404)
                    .message("Firebase Storage media not available")
                    .body(ByteArray(0).toResponseBody(null))
                    .build()
            }

            val vaultId = extractVaultMediaId(rawUrl, null)
                ?: return chain.proceed(request)

            val resolved = resolveVaultMediaBlocking(appContext, vaultId)
            when (resolved) {
                is VaultResolvedMedia.LocalFile -> {
                    val file = resolved.file
                    val totalLen = file.length()
                    val mediaType = resolved.mimeType.toMediaTypeOrNull()
                    val rangeHeader = request.header("Range")?.trim().orEmpty()
                    val isHead = request.method.equals("HEAD", ignoreCase = true)

                    if (rangeHeader.startsWith("bytes=", ignoreCase = true) && totalLen > 0L) {
                        val spec = rangeHeader.substring("bytes=".length).substringBefore(",").trim()
                        val parts = spec.split('-', limit = 2)
                        val startRaw = parts.getOrNull(0)?.trim().orEmpty()
                        val endRaw = parts.getOrNull(1)?.trim().orEmpty()

                        val start: Long
                        val end: Long
                        if (startRaw.isEmpty() && endRaw.isNotEmpty()) {
                            val suffixLen = endRaw.toLongOrNull() ?: 0L
                            start = (totalLen - suffixLen).coerceAtLeast(0L)
                            end = totalLen - 1L
                        } else {
                            start = startRaw.toLongOrNull() ?: 0L
                            end = (endRaw.toLongOrNull() ?: (totalLen - 1L)).coerceAtMost(totalLen - 1L)
                        }

                        if (start < 0L || start >= totalLen || end < start) {
                            return Response.Builder()
                                .request(request)
                                .protocol(Protocol.HTTP_1_1)
                                .code(416)
                                .message("Range Not Satisfiable")
                                .header("Content-Range", "bytes */$totalLen")
                                .body(ByteArray(0).toResponseBody(mediaType))
                                .build()
                        }

                        val sliceLen = (end - start) + 1L
                        val body: ResponseBody = if (isHead) {
                            ByteArray(0).toResponseBody(mediaType)
                        } else {
                            RangeFileResponseBody(file, start, sliceLen, mediaType)
                        }
                        return Response.Builder()
                            .request(request)
                            .protocol(Protocol.HTTP_1_1)
                            .code(206)
                            .message("Partial Content")
                            .header("Accept-Ranges", "bytes")
                            .header("Content-Type", resolved.mimeType)
                            .header("Content-Range", "bytes $start-$end/$totalLen")
                            .header("Content-Length", sliceLen.toString())
                            .body(body)
                            .build()
                    }

                    val body: ResponseBody = if (isHead) {
                        ByteArray(0).toResponseBody(mediaType)
                    } else {
                        RangeFileResponseBody(file, 0L, totalLen, mediaType)
                    }
                    return Response.Builder()
                        .request(request)
                        .protocol(Protocol.HTTP_1_1)
                        .code(200)
                        .message("OK")
                        .header("Accept-Ranges", "bytes")
                        .header("Content-Type", resolved.mimeType)
                        .header("Content-Length", totalLen.toString())
                        .body(body)
                        .build()
                }

                is VaultResolvedMedia.RemoteUrl -> {
                    val redirected = request.newBuilder().url(resolved.url).build()
                    return chain.proceed(redirected)
                }

                null -> {
                    val response = chain.proceed(request)
                    val contentType = response.header("Content-Type")?.lowercase(Locale.US).orEmpty()
                    if (!response.isSuccessful || contentType.contains("text/html") || contentType.contains("application/json")) {
                        response.close()
                        return Response.Builder()
                            .request(request)
                            .protocol(Protocol.HTTP_1_1)
                            .code(404)
                            .message("Vault media not available")
                            .header("Content-Type", "application/json")
                            .body("{\"error\":\"Media not found in Firebase Vault\"}".toResponseBody("application/json".toMediaTypeOrNull()))
                            .build()
                    }
                    return response
                }
            }
        }
    }

    private class RangeFileResponseBody(
        private val file: File,
        private val startOffset: Long,
        private val byteLength: Long,
        private val mediaType: MediaType?
    ) : ResponseBody() {
        override fun contentType(): MediaType? = mediaType
        override fun contentLength(): Long = byteLength

        override fun source(): BufferedSource {
            val raf = RandomAccessFile(file, "r")
            if (startOffset > 0L) {
                raf.seek(startOffset)
            }
            val rawSource = object : Source {
                private var remaining = byteLength

                override fun read(sink: Buffer, byteCount: Long): Long {
                    if (remaining <= 0L) return -1L
                    val toRead = minOf(byteCount, remaining).coerceAtLeast(0L)
                    if (toRead == 0L) return 0L
                    val buf = ByteArray(minOf(toRead, 32_768L).toInt())
                    val readCount = raf.read(buf, 0, buf.size)
                    if (readCount <= 0) {
                        remaining = 0L
                        return -1L
                    }
                    sink.write(buf, 0, readCount)
                    remaining -= readCount.toLong()
                    return readCount.toLong()
                }

                override fun timeout(): Timeout = Timeout.NONE

                override fun close() {
                    raf.close()
                }
            }
            return rawSource.buffer()
        }
    }
}

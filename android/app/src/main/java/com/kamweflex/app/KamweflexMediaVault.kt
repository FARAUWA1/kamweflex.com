package com.kamweflex.app

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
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
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import okhttp3.Dispatcher
import okhttp3.Interceptor
import okhttp3.MediaType
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import okio.BufferedSource
import okio.Source
import okio.Timeout
import okio.buffer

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

/**
 * Resolves and uploads Kamweflex Media Vault records (`firestore://mediaFiles/<id>` and `/api/media/<id>`)
 * directly from/to the shared Firebase Firestore database & Storage bucket without any WebView.
 */
object KamweflexMediaVault {

    private const val VAULT_CACHE_FOLDER = "kamweflex_vault_cache"
    private const val MAX_VAULT_CACHE_BYTES = 320L * 1024L * 1024L
    private const val CHUNK_BATCH_SIZE = 6
    private const val MAX_VAULT_FILE_BYTES = 130L * 1024L * 1024L
    private const val MAX_VAULT_CHUNKS = 200
    private const val DEFAULT_UPLOAD_CHUNK_BYTES = 524_288
    private const val LARGE_UPLOAD_CHUNK_BYTES = 700_000

    private val inFlight = ConcurrentHashMap<String, CompletableDeferred<VaultResolvedMedia?>>()
    private val metaMemoryCache = ConcurrentHashMap<String, VaultFileMeta>()

    @Volatile
    private var sharedOkHttpClient: OkHttpClient? = null

    fun getOkHttpClient(context: Context): OkHttpClient {
        sharedOkHttpClient?.let { return it }
        synchronized(this) {
            sharedOkHttpClient?.let { return it }
            val appCtx = context.applicationContext
            val dispatcher = Dispatcher().apply {
                maxRequests = 64
                maxRequestsPerHost = 20
            }
            val client = OkHttpClient.Builder()
                .dispatcher(dispatcher)
                .connectTimeout(20, TimeUnit.SECONDS)
                .readTimeout(120, TimeUnit.SECONDS)
                .writeTimeout(30, TimeUnit.SECONDS)
                .followRedirects(true)
                .addInterceptor(VaultMediaInterceptor(appCtx))
                .build()
            sharedOkHttpClient = client
            return client
        }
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
     * Uploads a local Android content URI directly into the shared Firestore Media Vault
     * (`/mediaFiles/{mediaId}/chunks/chunk_{i}`) matching the web app's exact schema and security rules.
     */
    suspend fun uploadUriToMediaVault(
        context: Context,
        uri: Uri,
        folder: String,
        uploaderUid: String,
        preferredFileName: String? = null,
        preferredMimeType: String? = null
    ): Result<VaultUploadResult> = withContext(Dispatchers.IO) {
        val appCtx = context.applicationContext
        KamweflexFirebase.ensureInitialized(appCtx)
        val safeFolder = folder.takeIf { it in listOf("tracks", "videos", "covers", "avatars", "documents") }
            ?: "tracks"

        var resolvedName = preferredFileName?.trim().orEmpty()
        var reportedSize = 0L
        runCatching {
            appCtx.contentResolver.query(
                uri,
                arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE),
                null,
                null,
                null
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                    if (resolvedName.isBlank() && nameIdx >= 0) {
                        resolvedName = cursor.getString(nameIdx)?.trim().orEmpty()
                    }
                    if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                        reportedSize = cursor.getLong(sizeIdx).coerceAtLeast(0L)
                    }
                }
            }
        }
        if (resolvedName.isBlank()) {
            resolvedName = uri.lastPathSegment?.substringAfterLast('/')?.trim().orEmpty()
        }
        val cleanFileName = resolvedName
            .ifBlank {
                when (safeFolder) {
                    "videos" -> "video.mp4"
                    "covers", "avatars" -> "cover.jpg"
                    else -> "track.mp3"
                }
            }
            .replace(Regex("[^a-zA-Z0-9._-]"), "_")
            .take(180)
        val rawMime = preferredMimeType?.trim().orEmpty().ifBlank {
            appCtx.contentResolver.getType(uri).orEmpty()
        }
        val safeMime = inferPlayableMimeType(rawMime, cleanFileName).take(115)

        val dir = vaultDir(appCtx)
        val tempUploadFile = File(dir, "upload_${System.nanoTime()}.tmp")
        var mediaId: String? = null
        var createdManifest = false
        val db = KamweflexFirebase.db

        try {
            var totalBytes = 0L
            appCtx.contentResolver.openInputStream(uri)?.use { input ->
                FileOutputStream(tempUploadFile).use { fos ->
                    val copyBuf = ByteArray(64 * 1024)
                    while (true) {
                        val n = input.read(copyBuf)
                        if (n <= 0) break
                        totalBytes += n.toLong()
                        if (totalBytes > MAX_VAULT_FILE_BYTES) {
                            return@withContext Result.failure(
                                IllegalArgumentException("File exceeds maximum 135 MB cloud vault upload limit.")
                            )
                        }
                        fos.write(copyBuf, 0, n)
                    }
                    fos.flush()
                }
            } ?: return@withContext Result.failure(IllegalStateException("Could not open selected file."))

            if (totalBytes <= 0L) {
                return@withContext Result.failure(IllegalStateException("Selected file is empty."))
            }

            val finalTotal = if (totalBytes > 0L) totalBytes else reportedSize
            val (chunkSizeBytes, chunkCount) = computeChunkGeometry(finalTotal)
            val prefix = safeFolder.take(3).lowercase(Locale.US)
            val rand = ((System.nanoTime() and 0xFFFFFFL).toString(36)).take(6)
            val newMediaId = "med_${prefix}_${System.currentTimeMillis()}_${cleanFileName.take(24)}_$rand"
                .replace(Regex("[^a-zA-Z0-9_-]"), "_")
                .take(120)
            mediaId = newMediaId
            val storagePath = "firestore://mediaFiles/$newMediaId"

            val manifestRef = db.collection("mediaFiles").document(newMediaId)
            manifestRef.set(
                mapOf(
                    "id" to newMediaId,
                    "folder" to safeFolder,
                    "fileName" to cleanFileName,
                    "mimeType" to safeMime,
                    "sizeBytes" to finalTotal,
                    "chunkCount" to chunkCount,
                    "status" to "uploading",
                    "uploaderId" to uploaderUid,
                    "storagePath" to storagePath,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            createdManifest = true

            RandomAccessFile(tempUploadFile, "r").use { raf ->
                val sliceBuf = ByteArray(chunkSizeBytes)
                var chunkIndex = 0
                while (chunkIndex < chunkCount) {
                    val offset = chunkIndex.toLong() * chunkSizeBytes.toLong()
                    val remaining = (finalTotal - offset).coerceAtLeast(0L)
                    if (remaining <= 0L) break
                    val len = minOf(chunkSizeBytes.toLong(), remaining).toInt()
                    raf.seek(offset)
                    raf.readFully(sliceBuf, 0, len)
                    val chunkBytes = if (len == sliceBuf.size) sliceBuf.copyOf() else sliceBuf.copyOf(len)

                    manifestRef.collection("chunks").document("chunk_$chunkIndex")
                        .set(
                            mapOf(
                                "mediaId" to newMediaId,
                                "index" to chunkIndex.toLong(),
                                "byteLength" to len.toLong(),
                                "uploaderId" to uploaderUid,
                                "data" to Blob.fromBytes(chunkBytes),
                                "createdAt" to FieldValue.serverTimestamp()
                            )
                        )
                        .await()
                    chunkIndex++
                }
            }

            manifestRef.update(
                mapOf(
                    "status" to "ready",
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()

            val key = safeCacheFileKey(newMediaId)
            val cacheDest = File(dir, "$key.bin")
            if (tempUploadFile.renameTo(cacheDest)) {
                writeDiskMeta(
                    dir,
                    key,
                    VaultFileMeta(
                        mimeType = safeMime,
                        fileName = cleanFileName,
                        expectedSizeBytes = finalTotal
                    )
                )
                pruneVaultCacheIfNeeded(dir, keepKey = key)
            }

            Result.success(
                VaultUploadResult(
                    mediaId = newMediaId,
                    url = "/api/media/$newMediaId",
                    storagePath = storagePath,
                    fileName = cleanFileName,
                    mimeType = safeMime,
                    sizeBytes = finalTotal
                )
            )
        } catch (t: Throwable) {
            if (createdManifest && !mediaId.isNullOrBlank()) {
                runCatching { db.collection("mediaFiles").document(mediaId!!).delete().await() }
            }
            Result.failure(t)
        } finally {
            if (tempUploadFile.exists()) {
                runCatching { tempUploadFile.delete() }
            }
        }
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
            deferred.complete(resolved)
            resolved
        } catch (t: Throwable) {
            android.util.Log.w("KamweflexVault", "Failed resolving vault media $mediaId", t)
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
        val manifestDoc = runCatching {
            db.collection("mediaFiles").document(mediaId).get().await()
        }.getOrNull()

        if (manifestDoc == null || !manifestDoc.exists()) {
            return null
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
            val resolvedStorageUrl = runCatching {
                KamweflexFirebase.storage.reference.child(migratedStoragePath).downloadUrl.await().toString()
            }.getOrNull()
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
        try {
            FileOutputStream(tmpFile).use { fos ->
                val mediaDocRef = db.collection("mediaFiles").document(mediaId)
                var batchStart = 0
                while (batchStart < chunkCount) {
                    val batchEnd = minOf(chunkCount, batchStart + CHUNK_BATCH_SIZE)
                    val chunkSnaps: List<DocumentSnapshot> = coroutineScope {
                        (batchStart until batchEnd).map { idx ->
                            async(Dispatchers.IO) {
                                mediaDocRef.collection("chunks").document("chunk_$idx").get().await()
                            }
                        }.awaitAll()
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

            if (totalWritten <= 0L) {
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
                    if (contentType.contains("text/html")) {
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

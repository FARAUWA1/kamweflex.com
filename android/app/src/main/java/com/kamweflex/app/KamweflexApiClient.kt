package com.kamweflex.app

import android.net.Uri
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.CancellationException
import okhttp3.ConnectionPool
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject

data class PaystackInitResult(
    val ok: Boolean,
    val authorizationUrl: String = "",
    val reference: String = "",
    val effectiveChannels: List<String> = emptyList(),
    val error: String = ""
)

data class PaystackVerifyResult(
    val ok: Boolean,
    val paid: Boolean = false,
    val amountNaira: Double = 0.0,
    val coins: Double = 0.0,
    val transactionId: String = "",
    val balance: Double = -1.0,
    val alreadyVerified: Boolean = false,
    val error: String = ""
)

data class ResolvedBankAccount(
    val ok: Boolean,
    val accountName: String = "",
    val accountNumber: String = "",
    val error: String = ""
)

data class DownloadAuthResult(
    val authorized: Boolean,
    val dlToken: String = "",
    val downloadUrl: String = "",
    val error: String = ""
)

data class LiveStagePaymentResult(
    val ok: Boolean,
    val alreadyPaid: Boolean = false,
    val feeCoins: Double = 2.0,
    val hostCoins: Double = 1.4,
    val platformCoins: Double = 0.6,
    val error: String = ""
)

data class LiveKitTokenResult(
    val ok: Boolean,
    val enabled: Boolean = false,
    val url: String = "",
    val token: String = "",
    val roomName: String = "",
    val identity: String = "",
    val canPublish: Boolean = false,
    val role: String = "viewer",
    val expiresAtMs: Long = 0L,
    val error: String = ""
)

class KamweflexApiClient(
    private val http: OkHttpClient = OkHttpClient.Builder()
        .connectionPool(ConnectionPool(16, 5, TimeUnit.MINUTES))
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(18, TimeUnit.SECONDS)
        .writeTimeout(18, TimeUnit.SECONDS)
        .callTimeout(35, TimeUnit.SECONDS)
        .build()
) {
    private val baseUrl: String
        get() = KamweflexRuntimeConfig.apiBaseUrl.trimEnd('/')
    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    private suspend fun getFirebaseIdToken(): String? {
        return try {
            val user = KamweflexFirebase.auth.currentUser ?: return null
            withTimeoutOrNull(12_000L) { user.getIdToken(false).await().token }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            null
        }
    }

    private suspend fun authorizedJsonPost(path: String, body: JSONObject): JSONObject? {
        return withContext(Dispatchers.IO) {
            try {
                val token = getFirebaseIdToken()
                val reqBuilder = Request.Builder()
                    .url("$baseUrl$path")
                    .post(body.toString().toRequestBody(jsonMedia))
                if (!token.isNullOrBlank()) {
                    reqBuilder.header("Authorization", "Bearer $token")
                }
                http.newCall(reqBuilder.build()).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    val payload = if (raw.isEmpty()) JSONObject() else runCatching { JSONObject(raw) }.getOrElse { JSONObject() }
                    if (!resp.isSuccessful) {
                        payload.put("ok", false)
                        if (payload.optString("error").isBlank()) {
                            payload.put("error", "Payment service returned HTTP " + resp.code + ". Please try again.")
                        }
                    } else if (raw.isEmpty()) {
                        payload.put("ok", true)
                    }
                    payload
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                null
            }
        }
    }

    private suspend fun authorizedJsonGet(path: String): JSONObject? {
        return withContext(Dispatchers.IO) {
            try {
                val token = getFirebaseIdToken()
                val reqBuilder = Request.Builder()
                    .url("$baseUrl$path")
                    .get()
                if (!token.isNullOrBlank()) {
                    reqBuilder.header("Authorization", "Bearer $token")
                }
                http.newCall(reqBuilder.build()).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    if (raw.isEmpty()) {
                        if (resp.isSuccessful) JSONObject().put("ok", true) else JSONObject().put("ok", false)
                    } else {
                        val payload = runCatching { JSONObject(raw) }.getOrElse { JSONObject() }
                        if (!resp.isSuccessful) {
                            payload.put("ok", false)
                            if (payload.optString("error").isBlank()) {
                                payload.put("error", "Payment service returned HTTP " + resp.code + ". Please try again.")
                            }
                        }
                        payload
                    }
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                null
            }
        }
    }

    suspend fun sendLiveGift(
        broadcastId: String,
        giftId: String,
        recipientUid: String,
        recipientName: String,
        requestId: String
    ): JSONObject? = authorizedJsonPost(
        "/api/live/gifts/send",
        JSONObject().apply {
            put("broadcastId", broadcastId)
            put("giftId", giftId)
            put("recipientUid", recipientUid)
            put("recipientName", recipientName)
            put("requestId", requestId)
        }
    )

    suspend fun notifyLiveBattleStarted(broadcastId: String, challengeId: String): Boolean {
        val resp = authorizedJsonPost(
            "/api/live-battle/notify-start",
            JSONObject().apply {
                put("broadcastId", broadcastId)
                put("challengeId", challengeId)
            }
        ) ?: return false
        return resp.optBoolean("ok", false)
    }

    suspend fun settleLiveSessionEarnings(broadcastId: String): Boolean {
        val resp = authorizedJsonPost(
            "/api/live/settle-session-earnings",
            JSONObject().apply { put("broadcastId", broadcastId) }
        ) ?: return false
        return resp.optBoolean("ok", false)
    }

    suspend fun reportPlaybackProgress(
        trackId: String,
        deltaPlayedSec: Double,
        durationSec: Double,
        playbackRate: Float,
        sessionId: String
    ): Pair<Double, Boolean> {
        val body = JSONObject().apply {
            put("deltaPlayedSec", deltaPlayedSec)
            put("durationSec", durationSec)
            put("playbackRate", playbackRate.toDouble())
            put("sessionId", sessionId)
        }
        val resp = authorizedJsonPost("/api/tracks/$trackId/playback-progress", body) ?: return 0.0 to false
        val pct = resp.optDouble("percentPlayed", 0.0)
        val unlocked25 = resp.optBoolean("unlocked25", false)
        return pct to unlocked25
    }

    suspend fun authorizeDownload(track: Track): DownloadAuthResult {
        val resp = authorizedJsonPost("/api/tracks/${track.id}/authorize-download", JSONObject())
            ?: return DownloadAuthResult(
                authorized = false,
                error = "Could not verify download authorization with Kamweflex server."
            )
        val ok = resp.optBoolean("authorized", resp.optBoolean("ok", false))
        if (!ok) {
            return DownloadAuthResult(
                authorized = false,
                error = resp.optString("error", "Stream at least 25% of this release first to unlock download.")
            )
        }
        val token = resp.optStringOrEmpty("dlToken")
        val rawAudio = track.resolvedAudioUrl
        val finalUrl = when {
            rawAudio.contains("/api/media/") || rawAudio.contains("/api/audio/") -> {
                val sep = if (rawAudio.contains("?")) "&" else "?"
                if (token.isNotEmpty()) "$rawAudio${sep}download=1&dlToken=$token" else rawAudio
            }
            else -> rawAudio
        }
        return DownloadAuthResult(
            authorized = true,
            dlToken = token,
            downloadUrl = finalUrl
        )
    }

    suspend fun fetchPaystackBanks(): List<PaystackBankItem> {
        val resp = authorizedJsonGet("/api/paystack/banks") ?: return defaultNigerianBanks()
        val arr = resp.optJSONArray("banks") ?: return defaultNigerianBanks()
        val seenCodes = HashSet<String>()
        val list = mutableListOf<PaystackBankItem>()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            val name = obj.optStringOrEmpty("name").trim()
            val code = obj.optStringOrEmpty("code").trim()
            val normalizedCode = code.lowercase()
            if (name.isNotEmpty() && code.isNotEmpty() && seenCodes.add(normalizedCode)) {
                list.add(PaystackBankItem(name = name, code = code))
            }
        }
        return list.ifEmpty { defaultNigerianBanks() }
    }

    suspend fun resolveBankAccount(accountNumber: String, bankCode: String): ResolvedBankAccount {
        val cleanAccountNumber = accountNumber.filter(Char::isDigit)
        val cleanBankCode = bankCode.trim()
        if (cleanAccountNumber.length != 10 || cleanBankCode.isBlank()) {
            return ResolvedBankAccount(
                false,
                error = "Enter a valid 10-digit account number and select a bank."
            )
        }
        val resp = authorizedJsonPost(
            "/api/paystack/resolve-account",
            JSONObject().apply {
                put("accountNumber", cleanAccountNumber)
                put("bankCode", cleanBankCode)
            }
        ) ?: return ResolvedBankAccount(false, error = "Unable to verify bank account right now.")
        return if (resp.optBoolean("ok", resp.optBoolean("resolved", false))) {
            ResolvedBankAccount(
                ok = true,
                accountName = resp.optStringOrEmpty("accountName"),
                accountNumber = resp.optString("accountNumber", cleanAccountNumber)
            )
        } else {
            ResolvedBankAccount(false, error = resp.optString("error", "Bank account check failed."))
        }
    }

    suspend fun initializePaystackDeposit(
        amountNaira: Double,
        coins: Double,
        email: String,
        displayName: String,
        uid: String,
        channels: List<String> = emptyList()
    ): PaystackInitResult {
        val resp = authorizedJsonPost(
            "/api/paystack/initialize",
            JSONObject().apply {
                put("amountNaira", amountNaira)
                put("coins", coins)
                put("email", email)
                put("displayName", displayName)
                put("uid", uid)
                put("origin", baseUrl)
                put("platform", "android")
                if (channels.isNotEmpty()) {
                    put("channels", JSONArray(channels))
                }
                put("metadata", JSONObject().apply {
                    put("userId", uid)
                    put("userName", displayName)
                    put("platform", "android")
                })
            }
        ) ?: return PaystackInitResult(false, error = "Could not connect to Paystack payment gateway.")

        val authUrl = resp.optStringOrEmpty("authorizationUrl")
        val ref = resp.optStringOrEmpty("reference")
        val mode = resp.optStringOrEmpty("mode")
        val channelsArr = resp.optJSONArray("channels")
        val effectiveChannels = buildList {
            if (channelsArr != null) {
                for (i in 0 until channelsArr.length()) {
                    val item = channelsArr.optString(i, "").trim().lowercase()
                    if (item.isNotEmpty()) add(item)
                }
            }
        }
        val okFlag = resp.optBoolean("ok", mode == "live") && authUrl.isNotEmpty()
        return if (okFlag && authUrl.isNotEmpty()) {
            PaystackInitResult(
                ok = true,
                authorizationUrl = authUrl,
                reference = ref,
                effectiveChannels = effectiveChannels
            )
        } else {
            PaystackInitResult(false, error = resp.optString("error", "Payment initialization failed."))
        }
    }

    suspend fun checkPaystackTransactionStatus(reference: String): PaystackVerifyResult {
        val cleanRef = reference.trim()
        if (cleanRef.length < 4) return PaystackVerifyResult(false, paid = false)
        val resp = authorizedJsonGet("/api/paystack/status/${Uri.encode(cleanRef)}")
            ?: return PaystackVerifyResult(false, paid = false)
        val paymentStatus = resp.optStringOrEmpty("paymentStatus").lowercase()
        val verified = resp.optBoolean("verified", false)
        val paid = verified || paymentStatus == "paid" || paymentStatus == "success"
        val naira = resp.optDouble("amountNaira", 0.0)
        return PaystackVerifyResult(
            ok = true,
            paid = paid,
            amountNaira = naira,
            coins = naira
        )
    }

    suspend fun verifyPaystackReference(reference: String): PaystackVerifyResult {
        val user = KamweflexFirebase.auth.currentUser
        val body = JSONObject().apply {
            put("reference", reference.trim())
            if (user != null) {
                put("userId", user.uid)
                put("userName", user.displayName ?: "Kamweflex User")
            }
        }
        val resp = authorizedJsonPost("/api/paystack/verify", body)
            ?: authorizedJsonGet("/api/paystack/verify/${Uri.encode(reference.trim())}")
            ?: return PaystackVerifyResult(false, error = "Could not verify payment reference.")
        val status = resp.optStringOrEmpty("status").lowercase()
        val paymentStatus = resp.optStringOrEmpty("paymentStatus").lowercase()
        val verified = resp.optBoolean("verified", false)
        val paid = resp.optBoolean(
            "paid",
            verified || status == "success" || paymentStatus == "paid"
        )
        val naira = resp.optDouble("amountNaira", 0.0)
        val coinsVal = resp.optDouble("coins", resp.optDouble("amountCoins", naira))
        val txId = resp.optStringOrEmpty("transactionId")
        val balanceVal = if (resp.has("balance") && !resp.isNull("balance")) {
            resp.optDouble("balance", -1.0)
        } else {
            -1.0
        }
        return PaystackVerifyResult(
            ok = resp.optBoolean("ok", verified || paid),
            paid = paid,
            amountNaira = naira,
            coins = coinsVal,
            transactionId = txId,
            balance = balanceVal,
            alreadyVerified = resp.optBoolean("alreadyVerified", false),
            error = resp.optStringOrEmpty("error")
        )
    }

    suspend fun fetchLiveBroadcastsSnapshot(): List<LiveBroadcastSession> {
        val resp = authorizedJsonGet("/api/live-rooms/broadcasts") ?: return emptyList()
        val arr = resp.optJSONArray("broadcasts") ?: return emptyList()
        val out = mutableListOf<LiveBroadcastSession>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            val st = o.optString("status", "live")
            if (st != "live") continue
            out.add(
                LiveBroadcastSession(
                    id = o.optStringOrEmpty("id"),
                    artistId = o.optStringOrEmpty("artistId"),
                    artistName = o.optString("artistName", "Kamweflex Artist"),
                    artistAvatarUrl = resolveKamweflexUrl(o.optStringOrEmpty("artistAvatarUrl")),
                    artistVerified = o.optBoolean("artistVerified", false),
                    title = o.optString("title", "Live Stage"),
                    description = o.optStringOrEmpty("description"),
                    genre = o.optString("genre", "Afrobeats"),
                    mode = o.optString("mode", "video"),
                    status = st,
                    viewerCount = o.optInt("viewerCount", 0),
                    totalLikes = o.optInt("totalLikes", 0),
                    totalGiftsCoins = o.optDouble("totalGiftsCoins", 0.0),
                    thumbnailUrl = resolveKamweflexUrl(o.optStringOrEmpty("thumbnailUrl")),
                    startedAtMs = o.optLong("startedAtMs", System.currentTimeMillis()),
                    isLiveNow = true
                )
            )
        }
        return out
    }

    suspend fun publishLiveBroadcastComment(
        broadcastId: String,
        commentId: String,
        userName: String,
        avatarUrl: String,
        role: String,
        text: String,
        gift: GiftCatalogItem? = null
    ): Boolean {
        val kind = if (gift != null) "gift" else "chat"
        val payload = JSONObject().apply {
            if (commentId.isNotBlank()) put("id", commentId)
            put("senderName", userName)
            put("senderAvatarUrl", avatarUrl)
            put("senderRole", role)
            put("kind", kind)
            put("body", text)
            put("userName", userName)
            put("avatarUrl", avatarUrl)
            put("role", role)
            put("type", kind)
            put("text", text)
            if (gift != null) {
                put("giftId", gift.id)
                put("giftName", gift.name)
                put("giftEmoji", gift.iconEmoji)
                put("giftCoins", gift.priceCoins)
            }
        }
        val resp = authorizedJsonPost("/api/live-rooms/broadcasts/$broadcastId/comment", payload)
        return resp?.optBoolean("ok", false) == true
    }

    suspend fun distributeTrackGlobally(
        trackId: String,
        targetPlatforms: List<String>? = null
    ): TrackDistributionRecord? {
        val body = JSONObject().apply {
            put("trackId", trackId)
            if (!targetPlatforms.isNullOrEmpty()) {
                put("targetPlatforms", JSONArray(targetPlatforms))
            }
        }
        val resp = authorizedJsonPost("/api/distribution/submit", body) ?: return null
        if (!resp.optBoolean("ok", false)) return null
        return parseDistributionJson(resp.optJSONObject("distribution"))
    }

    suspend fun syncDistributionLinks(trackId: String): Pair<Int, TrackDistributionRecord?> {
        val body = JSONObject().apply { put("trackId", trackId) }
        val resp = authorizedJsonPost("/api/distribution/sync-links", body) ?: return 0 to null
        if (!resp.optBoolean("ok", false)) return 0 to null
        val matched = resp.optInt("matchedCount", 0)
        return matched to parseDistributionJson(resp.optJSONObject("distribution"))
    }

    private fun parseDistributionJson(obj: JSONObject?): TrackDistributionRecord? {
        if (obj == null) return null
        val trackId = obj.optStringOrEmpty("trackId").ifBlank { obj.optStringOrEmpty("id") }
        if (trackId.isBlank()) return null
        val platformsArr = obj.optJSONArray("platforms") ?: JSONArray()
        val platforms = buildList {
            for (i in 0 until platformsArr.length()) {
                val p = platformsArr.optJSONObject(i) ?: continue
                add(
                    DistributionPlatformEntry(
                        platformId = p.optStringOrEmpty("platformId"),
                        platformName = p.optStringOrEmpty("platformName"),
                        status = p.optString("status", "queued_ddex"),
                        externalUrl = p.optStringOrEmpty("externalUrl"),
                        externalReleaseId = p.optStringOrEmpty("externalReleaseId"),
                        note = p.optStringOrEmpty("note"),
                        lastCheckedAtMs = p.optLong("lastCheckedAtMs", 0L)
                    )
                )
            }
        }
        return TrackDistributionRecord(
            id = trackId,
            trackId = trackId,
            uploaderId = obj.optStringOrEmpty("uploaderId"),
            artistName = obj.optString("artistName", "Kamweflex Artist"),
            title = obj.optString("title", "Untitled Release"),
            isrc = obj.optStringOrEmpty("isrc"),
            upc = obj.optStringOrEmpty("upc"),
            ddexXmlUrl = obj.optStringOrEmpty("ddexXmlUrl"),
            catalogFeedUrl = obj.optStringOrEmpty("catalogFeedUrl"),
            aggregatorName = obj.optString("aggregatorName", "Kamweflex Global Distribution"),
            overallStatus = obj.optString("overallStatus", "queued_ddex"),
            platforms = platforms
        )
    }

    private fun defaultNigerianBanks(): List<PaystackBankItem> = listOf(
        PaystackBankItem("Access Bank", "044"),
        PaystackBankItem("Access Bank (Diamond)", "063"),
        PaystackBankItem("ALAT by WEMA", "035A"),
        PaystackBankItem("Carbon", "565"),
        PaystackBankItem("Citibank Nigeria", "023"),
        PaystackBankItem("Ecobank Nigeria", "050"),
        PaystackBankItem("Eyowo", "50126"),
        PaystackBankItem("Fairmoney Microfinance Bank", "51318"),
        PaystackBankItem("Fidelity Bank", "070"),
        PaystackBankItem("First Bank of Nigeria", "011"),
        PaystackBankItem("First City Monument Bank (FCMB)", "214"),
        PaystackBankItem("Globus Bank", "103"),
        PaystackBankItem("GoMoney", "100022"),
        PaystackBankItem("GTBank (Guaranty Trust Bank)", "058"),
        PaystackBankItem("Heritage Bank", "030"),
        PaystackBankItem("Jaiz Bank", "301"),
        PaystackBankItem("Keystone Bank", "082"),
        PaystackBankItem("Kuda Microfinance Bank", "50211"),
        PaystackBankItem("Lotus Bank", "303"),
        PaystackBankItem("Moniepoint MFB", "50515"),
        PaystackBankItem("OPay Digital Services", "999992"),
        PaystackBankItem("Optimus Bank", "107"),
        PaystackBankItem("PalmPay", "999991"),
        PaystackBankItem("Parallex Bank", "104"),
        PaystackBankItem("Paycom (Opay)", "100004"),
        PaystackBankItem("Polaris Bank", "076"),
        PaystackBankItem("PremiumTrust Bank", "105"),
        PaystackBankItem("Providus Bank", "101"),
        PaystackBankItem("Rubies MFB", "125"),
        PaystackBankItem("Signature Bank", "106"),
        PaystackBankItem("Sparkle Microfinance Bank", "51310"),
        PaystackBankItem("Stanbic IBTC Bank", "221"),
        PaystackBankItem("Standard Chartered Bank", "068"),
        PaystackBankItem("Sterling Bank", "232"),
        PaystackBankItem("SunTrust Bank", "100"),
        PaystackBankItem("TAJ Bank", "302"),
        PaystackBankItem("Titan Trust Bank", "102"),
        PaystackBankItem("Union Bank of Nigeria", "032"),
        PaystackBankItem("United Bank for Africa (UBA)", "033"),
        PaystackBankItem("Unity Bank", "215"),
        PaystackBankItem("VFD Microfinance Bank", "566"),
        PaystackBankItem("Wema Bank", "035"),
        PaystackBankItem("Zenith Bank", "057")
    )

    class CatalogSyncException(
        val isQuotaExceeded: Boolean,
        message: String
    ) : IllegalStateException(message)

    suspend fun fetchPublicCatalogSnapshot(
        allowFirestoreRestFallback: Boolean = true
    ): Result<PublicCatalogSnapshot> = withContext(Dispatchers.IO) {
        var workerQuotaHit = false
        var lastErrorMsg: String? = null

        val workerAttempt = runCatching {
            val req = Request.Builder()
                .url("$baseUrl/api/public/catalog")
                .header("Accept", "application/json")
                .get()
                .build()
            http.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                if (resp.code == 429) {
                    workerQuotaHit = true
                    throw CatalogSyncException(true, "Daily cloud read limit is temporarily busy.")
                }
                if (!resp.isSuccessful || raw.isBlank()) {
                    throw CatalogSyncException(false, "Catalog cache HTTP ${resp.code}")
                }
                parsePublicCatalogSnapshotJson(raw)
                    ?: throw CatalogSyncException(false, "Empty public catalog payload")
            }
        }
        workerAttempt.getOrNull()?.let { snap ->
            if (snap.tracks.isNotEmpty() || !allowFirestoreRestFallback) {
                return@withContext Result.success(snap)
            }
        }
        workerAttempt.exceptionOrNull()?.let { err ->
            if (err is CatalogSyncException && err.isQuotaExceeded) workerQuotaHit = true
            lastErrorMsg = err.message
        }

        if (allowFirestoreRestFallback) {
            val restAttempt = fetchPublicCatalogViaFirestoreRest()
            if (restAttempt.isSuccess) {
                return@withContext restAttempt
            }
            val restErr = restAttempt.exceptionOrNull()
            if (restErr is CatalogSyncException && restErr.isQuotaExceeded) {
                workerQuotaHit = true
                lastErrorMsg = restErr.message
            } else if (lastErrorMsg.isNullOrBlank()) {
                lastErrorMsg = restErr?.message
            }
        }

        val finalMsg = if (workerQuotaHit) {
            "Daily cloud read quota is temporarily busy. Tap Retry Sync shortly."
        } else {
            lastErrorMsg?.takeIf { it.isNotBlank() }
                ?: "Could not reach Kamweflex catalog right now. Check connection and tap Retry Sync."
        }
        Result.failure(CatalogSyncException(workerQuotaHit, finalMsg))
    }

    suspend fun fetchPublicCatalogViaFirestoreRest(): Result<PublicCatalogSnapshot> = withContext(Dispatchers.IO) {
        val projectId = BuildConfig.FIREBASE_PROJECT_ID.trim()
        val dbId = BuildConfig.FIREBASE_DB_ID.trim().ifBlank { "(default)" }
        val apiKey = BuildConfig.FIREBASE_API_KEY.trim()
        if (projectId.isBlank() || apiKey.isBlank()) {
            return@withContext Result.failure(
                CatalogSyncException(false, "Cloud project configuration is unavailable.")
            )
        }
        val baseDocsUrl =
            "https://firestore.googleapis.com/v1/projects/${Uri.encode(projectId)}/databases/${Uri.encode(dbId)}/documents"
        val encodedKey = Uri.encode(apiKey)

        return@withContext try {
            val tracksQueryBody = JSONObject().apply {
                put("structuredQuery", JSONObject().apply {
                    put("from", JSONArray().put(JSONObject().put("collectionId", "tracks")))
                    put("where", JSONObject().apply {
                        put("fieldFilter", JSONObject().apply {
                            put("field", JSONObject().put("fieldPath", "status"))
                            put("op", "EQUAL")
                            put("value", JSONObject().put("stringValue", "approved"))
                        })
                    })
                    put("limit", 120)
                })
            }
            val tracksReq = Request.Builder()
                .url("$baseDocsUrl:runQuery?key=$encodedKey")
                .post(tracksQueryBody.toString().toRequestBody(jsonMedia))
                .build()
            val tracksRaw = http.newCall(tracksReq).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                if (resp.code == 429 || raw.contains("RESOURCE_EXHAUSTED", ignoreCase = true) ||
                    raw.contains("quota exceeded", ignoreCase = true)
                ) {
                    throw CatalogSyncException(true, "Daily cloud read quota is temporarily busy. Tap Retry Sync shortly.")
                }
                if (!resp.isSuccessful) {
                    throw CatalogSyncException(false, "Direct cloud catalog sync returned HTTP ${resp.code}.")
                }
                raw
            }
            val tracks = parseFirestoreRestRunQueryTracks(tracksRaw)

            // Best-effort settings GETs if tracks succeeded
            val theme = runCatching {
                val req = Request.Builder().url("$baseDocsUrl/settings/theme?key=$encodedKey").get().build()
                http.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) null
                    else parseFirestoreRestSettingsTheme(resp.body?.string().orEmpty())
                }
            }.getOrNull()

            Result.success(
                PublicCatalogSnapshot(
                    source = "firestore_rest",
                    staleFallback = false,
                    tracks = tracks,
                    theme = theme
                )
            )
        } catch (ce: CatalogSyncException) {
            Result.failure(ce)
        } catch (t: Throwable) {
            Result.failure(
                CatalogSyncException(
                    false,
                    t.message?.takeIf { it.isNotBlank() } ?: "Could not sync catalog from cloud."
                )
            )
        }
    }

    suspend fun approveLiveStageRequest(
        broadcastId: String,
        guestUid: String,
        seatIndex: Int
    ): LiveStagePaymentResult {
        val cleanBroadcastId = broadcastId.trim()
        val cleanGuestUid = guestUid.trim()
        if (cleanBroadcastId.isEmpty() || cleanGuestUid.isEmpty()) {
            return LiveStagePaymentResult(ok = false, error = "Invalid live stage request.")
        }
        val body = JSONObject().apply {
            put("broadcastId", cleanBroadcastId)
            put("guestUid", cleanGuestUid)
            put("seatIndex", seatIndex.coerceIn(1, 1000))
        }
        val resp = authorizedJsonPost("/api/live/stage/approve", body)
            ?: return LiveStagePaymentResult(ok = false, error = "Could not contact the live stage payment service.")
        return LiveStagePaymentResult(
            ok = resp.optBoolean("ok", false),
            alreadyPaid = resp.optBoolean("alreadyPaid", false),
            feeCoins = resp.optDouble("feeCoins", 2.0),
            hostCoins = resp.optDouble("hostCoins", 1.4),
            platformCoins = resp.optDouble("platformCoins", 0.6),
            error = resp.optString("error").ifBlank { "The guest could not be approved for the paid stage." }
        )
    }

    suspend fun fetchLiveKitToken(
        broadcastId: String,
        participantName: String = ""
    ): LiveKitTokenResult {
        val cleanId = broadcastId.trim()
        if (cleanId.isEmpty()) {
            return LiveKitTokenResult(ok = false, enabled = false, error = "Invalid broadcast ID.")
        }
        val body = JSONObject().apply {
            put("broadcastId", cleanId)
            if (participantName.isNotBlank()) {
                put("participantName", participantName.trim().take(115))
            }
        }
        val resp = authorizedJsonPost("/api/livekit/token", body)
            ?: return LiveKitTokenResult(ok = false, enabled = false, error = "LiveKit token request failed.")
        return parseLiveKitTokenJson(resp.toString())
    }

    companion object {
        fun parseLiveKitTokenJson(rawJson: String): LiveKitTokenResult {
            if (rawJson.isBlank()) {
                return LiveKitTokenResult(ok = false, enabled = false, error = "Empty LiveKit response.")
            }
            val root = runCatching { JSONObject(rawJson) }.getOrNull()
                ?: return LiveKitTokenResult(ok = false, enabled = false, error = "Invalid JSON response.")
            val ok = root.optBoolean("ok", false)
            val rawEnabled = root.optBoolean("enabled", false)
            val url = root.optStringOrEmpty("url")
            val token = root.optStringOrEmpty("token")
            val enabled = ok && rawEnabled && url.isNotBlank() && token.isNotBlank()
            return LiveKitTokenResult(
                ok = ok,
                enabled = enabled,
                url = url,
                token = token,
                roomName = root.optStringOrEmpty("roomName"),
                identity = root.optStringOrEmpty("identity"),
                canPublish = root.optBoolean("canPublish", false),
                role = root.optStringOrEmpty("role").ifBlank { "viewer" },
                expiresAtMs = root.optLong("expiresAtMs", 0L),
                error = root.optStringOrEmpty("error")
            )
        }

        fun parsePublicCatalogSnapshotJson(rawJson: String): PublicCatalogSnapshot? {
            if (rawJson.isBlank()) return null
            val root = runCatching { JSONObject(rawJson) }.getOrNull() ?: return null
            if (!root.optBoolean("ok", true)) return null

            val tracks = mutableListOf<Track>()
            root.optJSONArray("tracks")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    parseTrackJson(o)?.let { tracks.add(it) }
                }
            }

            val now = System.currentTimeMillis()
            val liveBroadcasts = mutableListOf<LiveBroadcastSession>()
            root.optJSONArray("liveBroadcasts")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    parseLiveJson(o)?.takeIf { it.isLiveBroadcastActive(now) }?.let { liveBroadcasts.add(it) }
                }
            }

            val recentLives = mutableListOf<LiveBroadcastSession>()
            root.optJSONArray("recentLiveBroadcasts")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    parseLiveJson(o)?.let { recentLives.add(it.copy(status = "ended", isLiveNow = false)) }
                }
            }

            val socialPosts = mutableListOf<SocialPostItem>()
            root.optJSONArray("socialPosts")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val id = o.optStringOrEmpty("id").trim()
                    if (id.isBlank()) continue
                    socialPosts.add(
                        SocialPostItem(
                            id = id,
                            authorId = o.optStringOrEmpty("authorId"),
                            authorName = o.optStringOrEmpty("authorName").ifBlank { "Kamweflex Artist" },
                            authorAvatarUrl = resolveKamweflexUrl(o.optStringOrEmpty("authorAvatarUrl")),
                            authorRole = o.optStringOrEmpty("authorRole").ifBlank { "artist" },
                            authorVerified = o.optBoolean("authorVerified", false),
                            type = o.optStringOrEmpty("type").ifBlank { "post" },
                            postType = o.optStringOrEmpty("postType").ifBlank { "post" },
                            title = o.optStringOrEmpty("title"),
                            body = o.optStringOrEmpty("body"),
                            mediaUrl = resolveKamweflexUrl(o.optStringOrEmpty("mediaUrl")),
                            trackId = o.optStringOrEmpty("trackId"),
                            trackTitle = o.optStringOrEmpty("trackTitle"),
                            trackArtist = o.optStringOrEmpty("trackArtist"),
                            trackCoverUrl = resolveKamweflexUrl(o.optStringOrEmpty("trackCoverUrl")),
                            likesCount = o.optLong("likesCount", 0L),
                            commentsCount = o.optLong("commentsCount", 0L),
                            createdAtMs = o.optLong("createdAtMs", 0L)
                        )
                    )
                }
            }

            val artists = mutableListOf<UserPublicProfile>()
            root.optJSONArray("artists")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val uid = o.optStringOrEmpty("uid").trim()
                    if (uid.isBlank()) continue
                    artists.add(
                        UserPublicProfile(
                            uid = uid,
                            displayName = o.optStringOrEmpty("displayName").ifBlank { "Kamweflex User" },
                            stageName = o.optStringOrEmpty("stageName"),
                            avatarUrl = o.optStringOrEmpty("avatarUrl"),
                            bannerUrl = o.optStringOrEmpty("bannerUrl"),
                            bio = o.optStringOrEmpty("bio"),
                            country = o.optStringOrEmpty("country").ifBlank { "Nigeria" },
                            genre = o.optStringOrEmpty("genre").ifBlank { "Afrobeats" },
                            role = o.optStringOrEmpty("role").ifBlank { "listener" },
                            status = o.optStringOrEmpty("status").ifBlank { "active" },
                            artistVerified = o.optBoolean("artistVerified", false),
                            artistActivationStatus = o.optStringOrEmpty("artistActivationStatus").ifBlank { "none" },
                            favoritesCount = o.optLong("favoritesCount", 0L),
                            tracksCount = o.optLong("tracksCount", 0L),
                            updatedAtMs = o.optLong("updatedAtMs", 0L)
                        )
                    )
                }
            }

            val lyricsMap = mutableMapOf<String, SongLyricsRecord>()
            root.optJSONArray("songLyrics")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val songId = o.optStringOrEmpty("songId").ifBlank { o.optStringOrEmpty("id") }.trim()
                    if (songId.isBlank()) continue
                    lyricsMap[songId] = SongLyricsRecord(
                        id = o.optStringOrEmpty("id").ifBlank { songId },
                        songId = songId,
                        artistId = o.optStringOrEmpty("artistId"),
                        songTitle = o.optStringOrEmpty("songTitle"),
                        artistName = o.optStringOrEmpty("artistName"),
                        lyricsText = o.optStringOrEmpty("lyricsText"),
                        syncedLyrics = parseSyncedLyricsJson(o.optJSONArray("syncedLyrics")),
                        status = o.optStringOrEmpty("status").ifBlank { "published" },
                        approvalState = o.optStringOrEmpty("approvalState").ifBlank { "approved" },
                        syncStatus = o.optStringOrEmpty("syncStatus").ifBlank { "synced" },
                        syncMode = o.optStringOrEmpty("syncMode").ifBlank { "ai" },
                        language = o.optStringOrEmpty("language").ifBlank { "English" },
                        updatedAtMs = o.optLong("updatedAtMs", 0L)
                    )
                }
            }

            val settingsObj = root.optJSONObject("settings")
            val theme = settingsObj?.optJSONObject("theme")?.let { parseThemeJson(it) }
            val masterControls = settingsObj?.optJSONObject("masterControls")?.let { m ->
                MasterControls(
                    maintenanceMode = m.optBoolean("maintenanceMode", false),
                    allowUploads = m.optBoolean("allowUploads", m.optBoolean("allowArtistMusicUpload", true)),
                    allowRegistrations = m.optBoolean("allowRegistrations", true),
                    allowDownloads = m.optBoolean("allowDownloads", m.optBoolean("allowFreeGuestDownload", true)),
                    requireTrackApproval = m.optBoolean("requireTrackApproval", true),
                    announcementText = m.optStringOrEmpty("announcementText")
                        .ifBlank { theme?.announcementText ?: MasterControls().announcementText },
                    featuredBannerTitle = m.optStringOrEmpty("featuredBannerTitle")
                        .ifBlank { "KAMWEFLEX OFFICIAL SOUNDSTAGE" }
                )
            }
            val coinEconomy = settingsObj?.optJSONObject("coinEconomy")?.let { c ->
                CoinEconomySettings(
                    nairaPerCoin = c.optDouble("nairaPerCoin", 1.0),
                    minimumWithdrawalCoins = c.optDouble("minWithdrawalCoins", c.optDouble("minimumWithdrawalCoins", 100.0)),
                    artistSharePercent = c.optDouble("artistSharePercent", 65.0),
                    adminSharePercent = c.optDouble("adminSharePercent", 35.0),
                    freeStreamArtistEarnCoins = c.optDouble("freeStreamArtistEarnCoins", 1.0),
                    premiumStreamTotalCoins = c.optDouble("premiumStreamTotalCoins", 50.0),
                    freeVideoStreamArtistEarnCoins = c.optDouble("freeVideoStreamArtistEarnCoins", 2.0),
                    premiumVideoStreamTotalCoins = c.optDouble("premiumVideoStreamTotalCoins", 60.0),
                    minDepositCoins = c.optDouble("minDepositCoins", 100.0),
                    artistActivationFeeCoins = c.optDouble("artistActivationFeeCoins", 500.0),
                    paystackConfigured = c.optBoolean("paystackConfigured", true)
                )
            }
            val karaokeRequireApproval = if (settingsObj != null && settingsObj.has("karaokeRequireApproval")) {
                settingsObj.optBoolean("karaokeRequireApproval", true)
            } else null

            return PublicCatalogSnapshot(
                source = root.optStringOrEmpty("source").ifBlank { "worker_catalog_cache" },
                staleFallback = root.optBoolean("staleFallback", false),
                tracks = tracks.sortedByDescending { it.createdAtMs },
                liveBroadcasts = liveBroadcasts.sortedByDescending { it.viewerCount },
                recentLiveBroadcasts = recentLives.sortedByDescending {
                    if (it.endedAtMs > 0L) it.endedAtMs else it.startedAtMs
                },
                socialPosts = socialPosts.sortedByDescending { it.createdAtMs },
                artists = artists,
                songLyrics = lyricsMap,
                theme = theme,
                masterControls = masterControls,
                coinEconomy = coinEconomy,
                karaokeRequireApproval = karaokeRequireApproval
            )
        }

        fun parseTrackJson(o: JSONObject): Track? {
            val id = o.optStringOrEmpty("id").trim()
            val title = o.optStringOrEmpty("title").trim()
            if (id.isEmpty() || title.isEmpty() || isQuarantinedCatalogTrack(id, title)) return null
            val origAudio = o.optStringOrEmpty("originalAudioUrl")
            val procAudio = o.optStringOrEmpty("processedAudioUrl")
            val audio = o.optStringOrEmpty("audioUrl").ifBlank { procAudio.ifBlank { origAudio } }
            val video = o.optStringOrEmpty("videoUrl")
            val rawMediaType = o.optStringOrEmpty("mediaType").trim().lowercase()
            val resolvedMediaType = when {
                rawMediaType == "video" || rawMediaType == "audio" -> rawMediaType
                video.isNotBlank() -> "video"
                else -> "audio"
            }
            val rawStatus = o.optStringOrEmpty("status").trim().lowercase().ifBlank { "approved" }
            val streams = o.optLong("streams", 0L)
            return Track(
                id = id,
                title = title,
                artistName = o.optStringOrEmpty("artistName").ifBlank { "Kamweflex Artist" },
                featuring = o.optStringOrEmpty("featuring"),
                producer = o.optStringOrEmpty("producer"),
                album = o.optStringOrEmpty("album"),
                genre = o.optStringOrEmpty("genre").ifBlank { "Afrobeats" },
                year = o.optStringOrEmpty("year").ifBlank { "2025" },
                coverUrl = o.optStringOrEmpty("coverUrl"),
                originalCoverUrl = o.optStringOrEmpty("originalCoverUrl"),
                processedCoverUrl = o.optStringOrEmpty("processedCoverUrl"),
                audioUrl = audio,
                originalAudioUrl = origAudio,
                processedAudioUrl = procAudio,
                videoUrl = video,
                canvasVideoUrl = o.optStringOrEmpty("canvasVideoUrl"),
                storagePath = o.optStringOrEmpty("storagePath"),
                coverStoragePath = o.optStringOrEmpty("coverStoragePath"),
                mediaType = resolvedMediaType,
                duration = o.optStringOrEmpty("duration").ifBlank { "3:00" },
                bitrate = o.optStringOrEmpty("bitrate").ifBlank { "320kbps" },
                streams = streams,
                downloads = o.optLong("downloads", 0L),
                kmCoinsEarned = o.optDouble("kmCoinsEarned", 0.0),
                isPremium = o.optBoolean("isPremium", false),
                isFeatured = o.optBoolean("featured", o.optBoolean("isFeatured", false)),
                isTrending = o.optBoolean("isTrending", streams >= 10L),
                flagged = o.optBoolean("flagged", false),
                status = rawStatus,
                uploaderId = o.optStringOrEmpty("uploaderId"),
                uploaderName = o.optStringOrEmpty("uploaderName").ifBlank { "Kamweflex Artist" },
                lyrics = o.optStringOrEmpty("lyrics"),
                createdAtMs = o.optLong("createdAtMs", o.optLong("createdAt", 0L))
            )
        }

        private fun parseLiveJson(o: JSONObject): LiveBroadcastSession? {
            val id = o.optStringOrEmpty("id").trim()
            if (id.isBlank()) return null
            val st = o.optStringOrEmpty("status").ifBlank { "live" }
            val categoryVal = o.optStringOrEmpty("category").ifBlank { "Music Showcase" }
            val avatar = resolveKamweflexUrl(o.optStringOrEmpty("artistAvatarUrl"))
            val viewers = o.optInt("viewerCount", 0)
            return LiveBroadcastSession(
                id = id,
                roomId = o.optStringOrEmpty("roomId").ifBlank { id },
                artistId = o.optStringOrEmpty("artistId"),
                artistName = o.optStringOrEmpty("artistName").ifBlank { "Kamweflex Artist" },
                artistAvatarUrl = avatar,
                artistVerified = true,
                title = o.optStringOrEmpty("title").ifBlank { "Live Session" },
                description = o.optStringOrEmpty("description"),
                genre = categoryVal,
                category = categoryVal,
                mode = if (o.optBoolean("hasVideo", true)) "video" else "audio",
                status = st,
                viewerCount = viewers,
                totalLikes = o.optInt("totalLikes", 0),
                totalGiftsCoins = o.optDouble("totalGiftsCoins", 0.0),
                thumbnailUrl = resolveKamweflexUrl(o.optStringOrEmpty("thumbnailUrl").ifBlank { avatar }),
                startedAtMs = o.optLong("startedAtMs", 0L),
                endedAtMs = o.optLong("endedAtMs", 0L),
                lastHeartbeatMs = o.optLong("lastHeartbeatMs", 0L),
                endedReason = o.optStringOrEmpty("endedReason"),
                peakViewerCount = o.optInt("peakViewerCount", viewers),
                isLiveNow = st == "live",
                cameraFacing = o.optStringOrEmpty("cameraFacing").ifBlank { "front" },
                hasAudio = o.optBoolean("hasAudio", true),
                nowPlayingTrackId = o.optStringOrEmpty("nowPlayingTrackId"),
                nowPlayingTrackTitle = o.optStringOrEmpty("nowPlayingTrackTitle"),
                nowPlayingArtistName = o.optStringOrEmpty("nowPlayingArtistName"),
                nowPlayingCoverUrl = resolveKamweflexUrl(o.optStringOrEmpty("nowPlayingCoverUrl")),
                nowPlayingStartedAtMs = o.optLong("nowPlayingStartedAtMs", 0L),
                nowPlayingPaused = o.optBoolean("nowPlayingPaused", false),
                activeChallengeId = o.optStringOrEmpty("activeChallengeId"),
                maxStageGuests = o.optInt("maxStageGuests", 3).coerceIn(1, 3),
                durationSec = o.optLong("durationSec", 0L),
                commentsCount = o.optLong("commentsCount", 0L),
                challengesCount = o.optLong("challengesCount", 0L),
                guestsCount = o.optLong("guestsCount", 0L),
                songRequestsCount = o.optLong("songRequestsCount", 0L)
            )
        }

        private fun parseThemeJson(map: JSONObject): ThemeSettings {
            val rawPrimary = map.optStringOrEmpty("primaryAccent").trim()
            val rawDarkBg = map.optStringOrEmpty("darkBgColor").trim()
            val rawDarkCard = map.optStringOrEmpty("darkCardColor").ifBlank {
                map.optStringOrEmpty("darkCardSurface")
            }.trim()
            val rawLightBg = map.optStringOrEmpty("lightBgColor").trim()
            val isLegacy = rawPrimary.lowercase() in setOf("", "#39ff00", "#39ff14", "#f59e0b") &&
                rawDarkBg.lowercase() in setOf("", "#030603", "#050505", "#09090b", "#0d0d11")
            val defaults = ThemeSettings()
            return ThemeSettings(
                brandTitle = map.optStringOrEmpty("brandTitle").ifBlank { defaults.brandTitle },
                darkBgColor = if (isLegacy || rawDarkBg.isBlank()) "#121212" else rawDarkBg,
                darkCardColor = if (isLegacy || rawDarkCard.isBlank()) "#181818" else rawDarkCard,
                lightBgColor = if (isLegacy || rawLightBg.isBlank()) "#F5F6F5" else rawLightBg,
                primaryAccent = if (isLegacy || rawPrimary.isBlank()) "#1DB954" else rawPrimary,
                secondaryAccent = map.optStringOrEmpty("highlightAccent").ifBlank {
                    map.optStringOrEmpty("secondaryAccent").ifBlank { "#FFD000" }
                },
                defaultThemeMode = map.optStringOrEmpty("defaultThemeMode").ifBlank {
                    map.optStringOrEmpty("colorMode").ifBlank { "dark" }
                },
                allowUserThemeToggle = map.optBoolean("allowUserThemeToggle", true),
                announcementText = map.optStringOrEmpty("announcementText").ifBlank { defaults.announcementText },
                announcementEnabled = map.optBoolean("announcementEnabled", true),
                announcementSpeed = map.optStringOrEmpty("announcementSpeed").trim().lowercase()
                    .takeIf { it in listOf("slow", "normal", "fast") } ?: defaults.announcementSpeed,
                announcementTheme = map.optStringOrEmpty("announcementTheme").trim().lowercase()
                    .takeIf { it in listOf("flame", "sunset", "emerald", "midnight") } ?: defaults.announcementTheme
            )
        }

        fun parseFirestoreRestValue(v: JSONObject?): Any? {
            if (v == null) return null
            if (v.has("stringValue")) return v.optString("stringValue")
            if (v.has("integerValue")) return v.optString("integerValue").toLongOrNull() ?: 0L
            if (v.has("doubleValue")) return v.optDouble("doubleValue", 0.0)
            if (v.has("booleanValue")) return v.optBoolean("booleanValue", false)
            if (v.has("timestampValue")) return parseIsoEpochMs(v.optString("timestampValue"))
            if (v.has("mapValue")) {
                val fields = v.optJSONObject("mapValue")?.optJSONObject("fields") ?: return emptyMap<String, Any>()
                val map = LinkedHashMap<String, Any>()
                val keys = fields.keys()
                while (keys.hasNext()) {
                    val k = keys.next()
                    val parsed = parseFirestoreRestValue(fields.optJSONObject(k))
                    if (parsed != null) map[k] = parsed
                }
                return map
            }
            if (v.has("arrayValue")) {
                val arr = v.optJSONObject("arrayValue")?.optJSONArray("values") ?: return emptyList<Any>()
                val out = mutableListOf<Any>()
                for (i in 0 until arr.length()) {
                    parseFirestoreRestValue(arr.optJSONObject(i))?.let { out.add(it) }
                }
                return out
            }
            return null
        }

        private fun parseIsoEpochMs(raw: String?): Long {
            val clean = raw?.trim().orEmpty()
            if (clean.isEmpty()) return 0L
            clean.toLongOrNull()?.let { return it }
            val patterns = arrayOf(
                "yyyy-MM-dd'T'HH:mm:ss.SSSSSSSSS'Z'",
                "yyyy-MM-dd'T'HH:mm:ss.SSSSSS'Z'",
                "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
                "yyyy-MM-dd'T'HH:mm:ss'Z'",
                "yyyy-MM-dd'T'HH:mm:ssXXX"
            )
            for (p in patterns) {
                val ms = runCatching {
                    java.text.SimpleDateFormat(p, java.util.Locale.US).apply {
                        timeZone = java.util.TimeZone.getTimeZone("UTC")
                        isLenient = true
                    }.parse(clean)?.time
                }.getOrNull()
                if (ms != null) return ms
            }
            return 0L
        }

        private fun firestoreFieldsToJson(fields: JSONObject?): JSONObject {
            val out = JSONObject()
            if (fields == null) return out
            val keys = fields.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                val v = parseFirestoreRestValue(fields.optJSONObject(k)) ?: continue
                when (v) {
                    is Map<*, *> -> {
                        val sub = JSONObject()
                        v.forEach { (mk, mv) -> if (mk is String && mv != null) sub.put(mk, mv) }
                        out.put(k, sub)
                    }
                    is List<*> -> {
                        val arr = JSONArray()
                        v.forEach { if (it != null) arr.put(it) }
                        out.put(k, arr)
                    }
                    else -> out.put(k, v)
                }
            }
            return out
        }

        fun parseFirestoreRestRunQueryTracks(rawJson: String): List<Track> {
            val rows = runCatching { JSONArray(rawJson) }.getOrNull() ?: return emptyList()
            val tracks = mutableListOf<Track>()
            for (i in 0 until rows.length()) {
                val doc = rows.optJSONObject(i)?.optJSONObject("document") ?: continue
                val name = doc.optStringOrEmpty("name")
                val id = name.substringAfterLast('/').trim()
                if (id.isBlank()) continue
                val flat = firestoreFieldsToJson(doc.optJSONObject("fields"))
                flat.put("id", id)
                if (!flat.has("createdAtMs")) {
                    val cMs = flat.optLong("createdAt", 0L).takeIf { it > 0L }
                        ?: parseIsoEpochMs(doc.optStringOrEmpty("createTime"))
                    if (cMs > 0L) flat.put("createdAtMs", cMs)
                }
                parseTrackJson(flat)?.let { tracks.add(it) }
            }
            return tracks.sortedByDescending { it.createdAtMs }
        }

        private fun parseFirestoreRestSettingsTheme(rawJson: String): ThemeSettings? {
            val doc = runCatching { JSONObject(rawJson) }.getOrNull() ?: return null
            val flat = firestoreFieldsToJson(doc.optJSONObject("fields"))
            val payload = flat.optJSONObject("payload") ?: flat
            return parseThemeJson(payload)
        }
    }
}

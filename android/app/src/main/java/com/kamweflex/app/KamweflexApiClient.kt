package com.kamweflex.app

import android.net.Uri
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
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

class KamweflexApiClient(
    private val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .writeTimeout(25, TimeUnit.SECONDS)
        .build()
) {
    private val baseUrl: String
        get() = KamweflexRuntimeConfig.apiBaseUrl.trimEnd('/')
    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    private suspend fun getFirebaseIdToken(): String? {
        return try {
            val user = KamweflexFirebase.auth.currentUser ?: return null
            user.getIdToken(false).await().token
        } catch (_: Throwable) {
            null
        }
    }

    private suspend fun authorizedJsonPost(path: String, body: JSONObject): JSONObject? {
        return withContext(Dispatchers.IO) {
            val token = getFirebaseIdToken()
            val reqBuilder = Request.Builder()
                .url("$baseUrl$path")
                .post(body.toString().toRequestBody(jsonMedia))
            if (!token.isNullOrBlank()) {
                reqBuilder.header("Authorization", "Bearer $token")
            }
            try {
                http.newCall(reqBuilder.build()).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    if (raw.isEmpty()) JSONObject().put("ok", resp.isSuccessful)
                    else JSONObject(raw)
                }
            } catch (_: Throwable) {
                null
            }
        }
    }

    private suspend fun authorizedJsonGet(path: String): JSONObject? {
        return withContext(Dispatchers.IO) {
            val token = getFirebaseIdToken()
            val reqBuilder = Request.Builder()
                .url("$baseUrl$path")
                .get()
            if (!token.isNullOrBlank()) {
                reqBuilder.header("Authorization", "Bearer $token")
            }
            try {
                http.newCall(reqBuilder.build()).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    if (raw.isEmpty()) null else JSONObject(raw)
                }
            } catch (_: Throwable) {
                null
            }
        }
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
        val okFlag = resp.optBoolean("ok", false) || (mode == "live" && authUrl.isNotEmpty())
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
}

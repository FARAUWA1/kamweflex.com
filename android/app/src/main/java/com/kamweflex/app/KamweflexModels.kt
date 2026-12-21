package com.kamweflex.app

import java.text.NumberFormat
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

enum class KamweflexPage(val route: String, val label: String) {
    HOME("home", "Home"),
    SEARCH("search", "Search"),
    LIBRARY("library", "Library"),
    VIDEOS("videos", "Videos"),
    ALBUMS("albums", "Albums"),
    LIVE_TV("live_tv", "Live TV"),
    SOCIAL_FEED("social_feed", "Feed"),
    ARTIST_PROFILE("artist_profile", "Artist"),
    ARTIST_STUDIO("artist_studio", "Studio"),
    ADMIN_CENTER("admin_center", "Admin"),
    PROFILE("profile", "Profile"),
    ABOUT("about", "About")
}

enum class RepeatMode {
    OFF,
    ALL,
    ONE
}

enum class StudioJumpTarget(val tabId: String, val label: String) {
    RELEASES("releases", "My Releases"),
    UPLOAD("upload", "Upload Release"),
    KARAOKE("karaoke", "Karaoke Studio"),
    REPAIR("repair", "Repair Media"),
    DISTRIBUTION("distribution", "Global Distribution");

    companion object {
        fun fromTabId(tabId: String): StudioJumpTarget =
            entries.firstOrNull { it.tabId.equals(tabId, ignoreCase = true) } ?: RELEASES
    }
}

val KAMWEFLEX_GENRES: List<String> = listOf(
    "Afrobeats",
    "Afro-Pop",
    "Afro-Soul",
    "Amapiano",
    "Highlife",
    "Traditional Music",
    "Michika Traditional Music",
    "Hausa Traditional",
    "Igbo Traditional",
    "Yoruba Traditional",
    "Kanuri Traditional",
    "Tiv Traditional",
    "Nupe Traditional",
    "Idoma Traditional",
    "Efik/Ibibio Traditional",
    "Gbagyi Traditional",
    "Fulani Traditional",
    "Gospel",
    "Fuji",
    "Juju",
    "Apala",
    "Street Hop",
    "Hip-Hop",
    "R&B / Soul",
    "Drill",
    "Trap",
    "Afro-Fusion",
    "Reggae / Dancehall",
    "Jazz",
    "Acoustic",
    "Electronic / EDM",
    "Spoken Word"
)

private fun normalizeKamweflexGenre(value: String): String =
    value.lowercase(java.util.Locale.ROOT).replace(Regex("[^a-z0-9]+"), " ").trim()

/** Main Traditional Music includes each named traditional subgenre as well as custom folk/cultural labels. */
fun matchesKamweflexGenreFilter(trackGenre: String, selectedGenre: String): Boolean {
    val genre = normalizeKamweflexGenre(trackGenre)
    val selected = normalizeKamweflexGenre(selectedGenre)
    if (selected.isBlank() || selected == "all") return true
    if (genre == selected) return true
    if (selected != "traditional music") return false
    if (genre.contains("traditional") || genre.contains("cultural") || genre.contains("folk")) return true

    val traditionalSubgenres = KAMWEFLEX_GENRES
        .filter { it != "Traditional Music" && it.contains("Traditional", ignoreCase = true) }
        .map { normalizeKamweflexGenre(it).removeSuffix(" traditional music").removeSuffix(" traditional").trim() }
        .filter { it.isNotBlank() }
    return traditionalSubgenres.any { genre == it || genre.startsWith(it + " ") }
}

data class KaraokeWordTiming(
    val text: String,
    val startMs: Long,
    val endMs: Long
)

data class KaraokeLyricLine(
    val id: String = "",
    val text: String,
    val startMs: Long,
    val endMs: Long,
    val words: List<KaraokeWordTiming> = emptyList(),
    val timestampSet: Boolean = true
)

data class SongLyricsRecord(
    val id: String = "",
    val songId: String = "",
    val artistId: String = "",
    val songTitle: String = "",
    val artistName: String = "",
    val lyricsText: String = "",
    val syncedLyrics: List<KaraokeLyricLine> = emptyList(),
    val status: String = "published",
    val approvalState: String = "approved",
    val rejectionReason: String = "",
    val syncStatus: String = "idle",
    val syncMode: String = "ai",
    val language: String = "English",
    val updatedAtMs: Long = 0L
)

data class Track(
    val id: String = "",
    val title: String = "",
    val artistName: String = "",
    val featuring: String = "",
    val producer: String = "",
    val album: String = "",
    val genre: String = "Afrobeats",
    val year: String = "2025",
    val coverUrl: String = "",
    val originalCoverUrl: String = "",
    val processedCoverUrl: String = "",
    val audioUrl: String = "",
    val originalAudioUrl: String = "",
    val processedAudioUrl: String = "",
    val videoUrl: String = "",
    val canvasVideoUrl: String = "",
    val storagePath: String = "",
    val coverStoragePath: String = "",
    val mediaType: String = "audio",
    val duration: String = "3:00",
    val bitrate: String = "320kbps",
    val fileSize: String = "",
    val streams: Long = 0L,
    val downloads: Long = 0L,
    val kmCoinsEarned: Double = 0.0,
    val isPremium: Boolean = false,
    val isFeatured: Boolean = false,
    val isTrending: Boolean = false,
    val flagged: Boolean = false,
    val status: String = "approved",
    val suspensionReason: String = "",
    val rejectionReason: String = "",
    val uploaderId: String = "",
    val uploaderName: String = "",
    val lyrics: String = "",
    val uploadSource: String = "",
    val createdAtMs: Long = 0L
) {
    val isVideo: Boolean
        get() = mediaType.equals("video", ignoreCase = true)

    val artistDisplay: String
        get() = if (featuring.isNotBlank()) "$artistName ft. $featuring" else artistName

    val resolvedAudioUrl: String
        get() = resolveKamweflexUrl(
            audioUrl.ifBlank { processedAudioUrl.ifBlank { originalAudioUrl } },
            storagePath
        )

    val resolvedVideoUrl: String
        get() = resolveKamweflexUrl(
            videoUrl.ifBlank { audioUrl.ifBlank { processedAudioUrl.ifBlank { originalAudioUrl } } },
            storagePath
        )

    val resolvedCoverUrl: String
        get() = resolveKamweflexUrl(
            processedCoverUrl.ifBlank { originalCoverUrl.ifBlank { coverUrl } },
            coverStoragePath
        )

    val resolvedCanvasUrl: String
        get() = resolveKamweflexUrl(canvasVideoUrl, null)
}

data class UserPublicProfile(
    val uid: String = "",
    val displayName: String = "Listener",
    val stageName: String = "",
    val avatarUrl: String = "",
    val bannerUrl: String = "",
    val bio: String = "",
    val country: String = "Nigeria",
    val genre: String = "Afrobeats",
    val role: String = "listener",
    val status: String = "active",
    val artistVerified: Boolean = false,
    val artistActivationStatus: String = "none",
    val kmCoins: Double = 0.0,
    val nonWithdrawableCoins: Double = 0.0,
    val favoritesCount: Long = 0L,
    val tracksCount: Long = 0L,
    val freeUploadAllowed: Boolean = false,
    val freePremiumUpload: Boolean = false,
    val freePremiumUploadSlots: Long = 0L,
    val rank: String = "Rising",
    val lastDepositTxId: String = "",
    val adminAclUids: List<String> = emptyList(),
    val updatedAtMs: Long = 0L
) {
    val effectiveName: String
        get() = stageName.ifBlank { displayName.ifBlank { "Kamweflex User" } }

    val resolvedAvatarUrl: String
        get() = resolveKamweflexUrl(avatarUrl, null)

    val isPrivilegedAdmin: Boolean
        get() = role == "admin" || role == "auditor"
}

data class UserPrivateInfo(
    val uid: String = "",
    val email: String = "",
    val phoneNumber: String = "",
    val bankAccountName: String = "",
    val bankAccountNumber: String = "",
    val bankName: String = "",
    val bankCode: String = "",
    val paystackRecipientCode: String = ""
)

data class UserPlaylist(
    val id: String = "",
    val uid: String = "",
    val name: String = "",
    val description: String = "",
    val trackIds: List<String> = emptyList(),
    val coverUrl: String = "",
    val updatedAtMs: Long = 0L
)

data class TransactionRecord(
    val id: String = "",
    val userId: String = "",
    val userName: String = "",
    val type: String = "",
    val amountCoins: Double = 0.0,
    val amountNaira: Double = 0.0,
    val status: String = "completed",
    val description: String = "",
    val reference: String = "",
    val bankName: String = "",
    val accountNumber: String = "",
    val accountName: String = "",
    val verifiedAccountName: String = "",
    val rejectionReason: String = "",
    val payoutTransferStatus: String = "",
    val payoutTransferReference: String = "",
    val payoutTransferMessage: String = "",
    val createdAtMs: Long = 0L
)

data class ArtistVerificationRequestItem(
    val id: String = "",
    val userId: String = "",
    val stageName: String = "",
    val legalName: String = "",
    val email: String = "",
    val phone: String = "",
    val country: String = "",
    val genre: String = "",
    val note: String = "",
    val status: String = "pending",
    val createdAtMs: Long = 0L
)

data class StreamChargeState(
    val trackId: String = "",
    val highestMilestonePaid: Int = 0,
    val paidCoinsTotal: Double = 0.0
)

const val LIVE_BROADCAST_HEARTBEAT_STALE_MS: Long = 95_000L
const val LIVE_VIEWER_STALE_MS: Long = 65_000L

fun calculateLiveStagePlaybackPositionMs(
    startedAtMs: Long,
    paused: Boolean,
    pausedPositionMs: Long,
    nowMs: Long = System.currentTimeMillis()
): Long {
    if (paused) return pausedPositionMs.coerceAtLeast(0L).coerceAtMost(21_600_000L)
    if (startedAtMs <= 0L) return 0L
    return (nowMs - startedAtMs).coerceAtLeast(0L).coerceAtMost(21_600_000L)
}

data class LiveBroadcastSession(
    val id: String = "",
    val roomId: String = "",
    val artistId: String = "",
    val artistName: String = "",
    val artistAvatarUrl: String = "",
    val artistVerified: Boolean = false,
    val title: String = "",
    val description: String = "",
    val genre: String = "Afrobeats",
    val category: String = "Music Showcase",
    val mode: String = "video",
    val status: String = "live",
    val visibility: String = "public",
    val viewerCount: Int = 0,
    val totalLikes: Int = 0,
    val followersCount: Long = 0L,
    val totalGiftsCoins: Double = 0.0,
    val thumbnailUrl: String = "",
    val startedAtMs: Long = 0L,
    val endedAtMs: Long = 0L,
    val lastHeartbeatMs: Long = 0L,
    val endedReason: String = "",
    val pinnedCommentId: String = "",
    val pinnedCommentText: String = "",
    val pinnedCommentAuthor: String = "",
    val mutedUserIds: List<String> = emptyList(),
    val blockedUserIds: List<String> = emptyList(),
    val peakViewerCount: Int = 0,
    val isLiveNow: Boolean = true,
    val cameraFacing: String = "front",
    val hasAudio: Boolean = true,
    val nowPlayingTrackId: String = "",
    val nowPlayingTrackTitle: String = "",
    val nowPlayingArtistName: String = "",
    val nowPlayingCoverUrl: String = "",
    val nowPlayingStartedAtMs: Long = 0L,
    val nowPlayingPositionMs: Long = 0L,
    val nowPlayingPaused: Boolean = false,
    val activeChallengeId: String = "",
    val maxStageGuests: Int = 1000,
    val durationSec: Long = 0L,
    val commentsCount: Long = 0L,
    val challengesCount: Long = 0L,
    val guestsCount: Long = 0L,
    val songRequestsCount: Long = 0L
) {
    fun isLiveBroadcastActive(nowMs: Long = System.currentTimeMillis()): Boolean {
        if (id.isBlank()) return false
        if (status != "live") return false
        if (endedAtMs > 0L) return false
        if (endedReason.isNotBlank()) return false
        val lastActivityMs = if (lastHeartbeatMs > 0L) lastHeartbeatMs else startedAtMs
        if (lastActivityMs <= 0L) return false
        return (nowMs - lastActivityMs) <= LIVE_BROADCAST_HEARTBEAT_STALE_MS
    }
}

data class LiveBroadcastViewer(
    val uid: String = "",
    val broadcastId: String = "",
    val displayName: String = "Listener",
    val avatarUrl: String = "",
    val role: String = "listener",
    val joinedAtMs: Long = 0L,
    val lastSeenMs: Long = 0L
)

data class LiveStageGuest(
    val uid: String = "",
    val broadcastId: String = "",
    val displayName: String = "Guest",
    val avatarUrl: String = "",
    val role: String = "listener",
    val status: String = "on_stage", // requested | invited | on_stage | left | removed
    val seatIndex: Int = 1,
    val cameraEnabled: Boolean = true,
    val micMuted: Boolean = false,
    val cheersCount: Long = 0L,
    val joinedAtMs: Long = 0L
)

data class LiveMusicChallenge(
    val id: String = "",
    val broadcastId: String = "",
    val creatorId: String = "",
    val creatorName: String = "",
    val title: String = "",
    val category: String = "Freestyle",
    val status: String = "active", // active | completed | cancelled
    val giftId: String = "",
    val giftName: String = "",
    val giftEmoji: String = "🎁",
    val prizeCoins: Double = 0.0,
    val contestantUids: List<String> = emptyList(),
    val contestantNames: List<String> = emptyList(),
    val contestantVotes: Map<String, Int> = emptyMap(),
    val contestantLikes: Map<String, Int> = emptyMap(),
    val winnerUid: String = "",
    val winnerName: String = "",
    val winnerUids: List<String> = emptyList(),
    val winnerShares: Map<String, Double> = emptyMap(),
    val payoutTotalCoins: Double = 0.0,
    val createdAtMs: Long = 0L,
    val completedAtMs: Long = 0L,
    val durationSeconds: Int = 180,
    val endsAtMs: Long = 0L,
    val entryMode: String = "free",
    val entryFeeCoins: Double = 2.0
)

data class LiveSongRequest(
    val id: String = "",
    val broadcastId: String = "",
    val requesterUid: String = "",
    val requesterName: String = "",
    val trackId: String = "",
    val trackTitle: String = "",
    val artistName: String = "",
    val status: String = "pending", // pending | queued | played | declined
    val createdAtMs: Long = 0L
)

data class LiveBroadcastActivityRecap(
    val broadcast: LiveBroadcastSession,
    val comments: List<LiveBroadcastComment> = emptyList(),
    val viewers: List<LiveBroadcastViewer> = emptyList(),
    val guests: List<LiveStageGuest> = emptyList(),
    val challenges: List<LiveMusicChallenge> = emptyList(),
    val songRequests: List<LiveSongRequest> = emptyList()
)

data class MediaRepairRequestItem(
    val id: String = "",
    val trackId: String = "",
    val trackTitle: String = "",
    val artistId: String = "",
    val artistName: String = "",
    val mediaType: String = "audio",
    val status: String = "pending",
    val proposedTitle: String = "",
    val proposedArtistName: String = "",
    val proposedFeaturing: String = "",
    val proposedProducer: String = "",
    val proposedAlbum: String = "",
    val proposedMediaUrl: String = "",
    val proposedStoragePath: String = "",
    val proposedCoverUrl: String = "",
    val proposedCoverStoragePath: String = "",
    val proposedCanvasUrl: String = "",
    val note: String = "",
    val chargedCoins: Double = 0.0,
    val rejectionReason: String = "",
    val createdAtMs: Long = 0L
)

data class LiveBroadcastComment(
    val id: String = "",
    val broadcastId: String = "",
    val userId: String = "",
    val userName: String = "",
    val avatarUrl: String = "",
    val role: String = "listener",
    val type: String = "comment",
    val text: String = "",
    val giftId: String = "",
    val giftName: String = "",
    val giftIcon: String = "",
    val giftCoins: Double = 0.0,
    val recipientNetCoins: Double = 0.0,
    val recipientUid: String = "",
    val recipientName: String = "",
    val pinned: Boolean = false,
    val createdAtMs: Long = 0L
)

data class GiftCatalogItem(
    val id: String = "",
    val name: String = "",
    val iconEmoji: String = "🎁",
    val category: String = "Popular",
    val priceCoins: Double = 10.0,
    val animationStyle: String = "sparkle",
    val enabled: Boolean = true,
    val description: String = "",
    val sortOrder: Int = 99
)

data class UserNotificationItem(
    val id: String = "",
    val recipientUid: String = "all",
    val category: String = "announcement",
    val title: String = "",
    val body: String = "",
    val imageUrl: String = "",
    val relatedTrackId: String = "",
    val deepLinkPage: String = "home",
    val read: Boolean = false,
    val readByUids: List<String> = emptyList(),
    val createdAtMs: Long = 0L
) {
    fun isReadFor(uid: String): Boolean {
        if (uid.isBlank()) return false
        return read || readByUids.contains(uid)
    }
}

data class DirectMessageItem(
    val id: String = "",
    val artistId: String = "",
    val artistName: String = "",
    val senderId: String = "",
    val senderName: String = "",
    val senderRole: String = "listener",
    val body: String = "",
    val createdAtMs: Long = 0L
)

data class SocialPostCommentItem(
    val id: String = "",
    val authorId: String = "",
    val authorName: String = "Kamweflex Listener",
    val authorRole: String = "listener",
    val body: String = "",
    val createdAtMs: Long = 0L
)

data class SocialPostItem(
    val id: String = "",
    val authorId: String = "",
    val authorName: String = "",
    val authorAvatarUrl: String = "",
    val authorRole: String = "artist",
    val authorVerified: Boolean = false,
    val type: String = "post",
    val postType: String = "",
    val title: String = "",
    val body: String = "",
    val mediaUrl: String = "",
    val trackId: String = "",
    val trackTitle: String = "",
    val trackArtist: String = "",
    val trackCoverUrl: String = "",
    val likesCount: Long = 0L,
    val commentsCount: Long = 0L,
    val createdAtMs: Long = 0L
)

data class CoinEconomySettings(
    val nairaPerCoin: Double = 1.0,
    val minimumWithdrawalCoins: Double = 100.0,
    val artistSharePercent: Double = 65.0,
    val adminSharePercent: Double = 35.0,
    val freeStreamArtistEarnCoins: Double = 1.0,
    val premiumStreamTotalCoins: Double = 50.0,
    val freeVideoStreamArtistEarnCoins: Double = 2.0,
    val premiumVideoStreamTotalCoins: Double = 60.0,
    val minDepositCoins: Double = 100.0,
    val artistActivationFeeCoins: Double = 500.0,
    val paystackConfigured: Boolean = true
)

data class MasterControls(
    val maintenanceMode: Boolean = false,
    val allowUploads: Boolean = true,
    val allowRegistrations: Boolean = true,
    val allowDownloads: Boolean = true,
    val requireTrackApproval: Boolean = true,
    val announcementText: String = "Download Naija & African MP3s (320kbps) & HD Videos • Live Broadcasts & Official Releases • Stream & Download Free on KAMWEFLEX.COM",
    val featuredBannerTitle: String = "KAMWEFLEX OFFICIAL SOUNDSTAGE"
)

data class ThemeSettings(
    val brandTitle: String = "Kamweflex",
    val darkBgColor: String = "#121212",
    val darkCardColor: String = "#181818",
    val lightBgColor: String = "#F5F6F5",
    val primaryAccent: String = "#1DB954",
    val secondaryAccent: String = "#FFD000",
    val defaultThemeMode: String = "dark",
    val allowUserThemeToggle: Boolean = true,
    val announcementText: String = "Download Naija & African MP3s (320kbps) & HD Videos • Live Broadcasts & Official Releases • Stream & Download Free on KAMWEFLEX.COM",
    val announcementEnabled: Boolean = true,
    val announcementSpeed: String = "normal",
    val announcementTheme: String = "flame"
)

data class DistributionPlatformEntry(
    val platformId: String = "",
    val platformName: String = "",
    val status: String = "queued_ddex",
    val externalUrl: String = "",
    val externalReleaseId: String = "",
    val note: String = "",
    val lastCheckedAtMs: Long = 0L
)

data class TrackDistributionRecord(
    val id: String = "",
    val trackId: String = "",
    val uploaderId: String = "",
    val artistName: String = "",
    val title: String = "",
    val isrc: String = "",
    val upc: String = "",
    val ddexXmlUrl: String = "",
    val catalogFeedUrl: String = "",
    val aggregatorName: String = "Kamweflex Global Distribution",
    val overallStatus: String = "queued_ddex",
    val platforms: List<DistributionPlatformEntry> = emptyList()
)

data class OnlinePresenceUser(
    val clientId: String = "",
    val userId: String = "",
    val userName: String = "Guest Listener",
    val avatarUrl: String = "",
    val role: String = "listener",
    val activePage: String = "home",
    val listeningTrackTitle: String = "",
    val listeningArtistName: String = "",
    val lastSeenAtMs: Long = 0L
)

data class AdminPresenceCommand(
    val id: String = "",
    val actionType: String = "notify",
    val title: String = "",
    val message: String = "",
    val byName: String = "Kamweflex Admin",
    val issuedAtMs: Long = 0L
)

data class PaystackBankItem(
    val name: String,
    val code: String
)

data class OfflineCachedTrack(
    val id: String,
    val title: String,
    val artistName: String,
    val coverUrl: String,
    val localFilePath: String,
    val sizeBytes: Long,
    val savedAtMs: Long
)

data class PlayerSnapshot(
    val currentTrack: Track? = null,
    val queue: List<Track> = emptyList(),
    val currentIndex: Int = -1,
    val isPlaying: Boolean = false,
    val isBuffering: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val bufferedMs: Long = 0L,
    val shuffleEnabled: Boolean = false,
    val repeatMode: RepeatMode = RepeatMode.OFF,
    val playbackSpeed: Float = 1f,
    val lastJumpLabel: String = "",
    val lastJumpAtMs: Long = 0L,
    val errorMessage: String? = null
)

fun extractVaultMediaId(rawUrl: String?, storagePath: String?): String? {
    val cleanUrl = rawUrl?.trim().orEmpty()
    val cleanPath = storagePath?.trim().orEmpty()
    if (cleanPath.startsWith("firestore://mediaFiles/")) {
        return cleanPath.removePrefix("firestore://mediaFiles/")
            .substringBefore("?")
            .substringBefore("/")
            .trim()
            .ifEmpty { null }
    }
    if (cleanUrl.startsWith("firestore://mediaFiles/")) {
        return cleanUrl.removePrefix("firestore://mediaFiles/")
            .substringBefore("?")
            .substringBefore("/")
            .trim()
            .ifEmpty { null }
    }
    val idx = cleanUrl.indexOf("/api/media/")
    if (idx >= 0) {
        return cleanUrl.substring(idx + "/api/media/".length)
            .substringBefore("?")
            .substringBefore("/")
            .trim()
            .ifEmpty { null }
    }
    return null
}

object KamweflexRuntimeConfig {
    private val DISCONNECTED_HOSTS = listOf(
        ".netlify.app",
        ".netlify.live",
        ".pages.dev",
        ".vercel.app"
    )
    private val STATIC_SPA_HOSTS = listOf(
        ".web.app",
        ".firebaseapp.com"
    )

    @Volatile
    var apiBaseUrl: String = BuildConfig.KAMWEFLEX_API_URL.trimEnd('/')

    @Volatile
    var mediaBaseUrl: String = BuildConfig.KAMWEFLEX_MEDIA_BASE_URL.trimEnd('/')

    private fun extractHost(clean: String): String {
        if (!clean.startsWith("https://", ignoreCase = true) &&
            !clean.startsWith("http://", ignoreCase = true)
        ) return ""
        return try {
            java.net.URI(clean).host?.lowercase().orEmpty()
        } catch (_: Throwable) {
            ""
        }
    }

    private fun isValidHttpBaseUrl(clean: String): Boolean {
        val host = extractHost(clean)
        return host.isNotEmpty() &&
            DISCONNECTED_HOSTS.none { host == it.removePrefix(".") || host.endsWith(it) }
    }

    fun updateApiBaseUrl(rawUrl: String?) {
        val clean = rawUrl?.trim()?.trimEnd('/').orEmpty()
        if (!isValidHttpBaseUrl(clean)) return
        val host = extractHost(clean)
        if (STATIC_SPA_HOSTS.any { host == it.removePrefix(".") || host.endsWith(it) }) return
        apiBaseUrl = clean
    }

    fun updateMediaBaseUrl(rawUrl: String?) {
        val clean = rawUrl?.trim()?.trimEnd('/').orEmpty()
        if (isValidHttpBaseUrl(clean) && !clean.contains(".workers.dev", ignoreCase = true)) {
            mediaBaseUrl = clean
        }
    }
}

fun resolveKamweflexUrl(rawUrl: String?, storagePath: String? = null): String {
    val vaultId = extractVaultMediaId(rawUrl, storagePath)
    if (vaultId != null) {
        return "${KamweflexRuntimeConfig.apiBaseUrl.trimEnd('/')}/api/media/$vaultId"
    }
    val clean = rawUrl?.trim().orEmpty()
    if (clean.isEmpty()) {
        val path = storagePath?.trim().orEmpty()
        if (path.isEmpty()) return ""
        if (path.startsWith("https://", ignoreCase = true) || path.startsWith("http://", ignoreCase = true)) return path
        val bucketPrefix = Regex("^gs://[^/]+/")
        val relativePath = path.replace(bucketPrefix, "").trimStart('/')
        if (relativePath.isEmpty()) return ""
        // A synthetic URL is resolved by VaultMediaInterceptor through Firebase Storage SDK.
        // This supports records that store only storagePath rather than a download URL.
        return "${KamweflexRuntimeConfig.apiBaseUrl.trimEnd('/')}/api/firebase-storage/${android.net.Uri.encode(relativePath, "/")}" 
    }
    return when {
        clean.startsWith("https://", ignoreCase = true) ||
            clean.startsWith("http://", ignoreCase = true) ||
            clean.startsWith("file://", ignoreCase = true) ||
            clean.startsWith("content://", ignoreCase = true) ||
            clean.startsWith("data:", ignoreCase = true) ||
            clean.startsWith("/data/") ||
            clean.startsWith("/storage/") -> clean
        clean.startsWith("/") -> "${KamweflexRuntimeConfig.mediaBaseUrl.trimEnd('/')}$clean"
        else -> clean
    }
}

private const val KAMWEFLEX_PUBLIC_WEB_URL = "https://kamweflex-bf4ae.web.app"

fun buildKamweflexWebShowcaseUrl(
    track: Track,
    baseUrl: String = KAMWEFLEX_PUBLIC_WEB_URL
): String {
    val cleanBase = baseUrl.trim().trimEnd('/').ifBlank { KAMWEFLEX_PUBLIC_WEB_URL }
    val param = if (track.isVideo) "video" else "track"
    val cleanId = track.id.trim()
    if (cleanId.isEmpty()) return cleanBase
    val encodedId = java.net.URLEncoder.encode(cleanId, "UTF-8")
    return "$cleanBase/?$param=$encodedId"
}

fun buildKamweflexWebBroadcastUrl(
    broadcastId: String,
    baseUrl: String = KAMWEFLEX_PUBLIC_WEB_URL
): String {
    val cleanBase = baseUrl.trim().trimEnd('/').ifBlank { KAMWEFLEX_PUBLIC_WEB_URL }
    val cleanId = broadcastId.trim()
    if (cleanId.isEmpty()) return cleanBase
    val encodedId = java.net.URLEncoder.encode(cleanId, "UTF-8")
    return "$cleanBase/?page=live_broadcast&broadcast=$encodedId"
}

fun buildKamweflexWebPostUrl(
    postId: String,
    baseUrl: String = KAMWEFLEX_PUBLIC_WEB_URL
): String {
    val cleanBase = baseUrl.trim().trimEnd('/').ifBlank { KAMWEFLEX_PUBLIC_WEB_URL }
    val cleanId = postId.trim()
    if (cleanId.isEmpty()) return cleanBase
    val encodedId = java.net.URLEncoder.encode(cleanId, "UTF-8")
    return "$cleanBase/?page=social_feed&post=$encodedId"
}

fun formatDurationMs(ms: Long): String {
    if (ms <= 0L) return "0:00"
    val totalSec = ms / 1000L
    val mins = totalSec / 60L
    val secs = totalSec % 60L
    return String.format(Locale.US, "%d:%02d", mins, secs)
}

fun formatNairaFromCoins(coins: Double, nairaPerCoin: Double = 1.0): String {
    val value = coins * nairaPerCoin
    val formatter = NumberFormat.getNumberInstance(Locale.US).apply {
        maximumFractionDigits = 0
    }
    return "₦${formatter.format(value)}"
}

fun formatCompactCount(count: Long): String {
    return when {
        count >= 1_000_000L -> String.format(Locale.US, "%.1fM", count / 1_000_000.0)
        count >= 1_000L -> String.format(Locale.US, "%.1fK", count / 1_000.0)
        else -> count.toString()
    }
}

fun findActiveLyricIndex(lines: List<KaraokeLyricLine>, positionMs: Long): Int {
    if (lines.isEmpty()) return -1
    val adjustedMs = positionMs + 180L
    for (i in lines.indices.reversed()) {
        if (adjustedMs >= lines[i].startMs) return i
    }
    return -1
}

fun parseSyncedLyricsJson(raw: JSONArray?): List<KaraokeLyricLine> {
    if (raw == null) return emptyList()
    val result = mutableListOf<KaraokeLyricLine>()
    for (i in 0 until raw.length()) {
        val obj = raw.optJSONObject(i) ?: continue
        val text = obj.optString("text", "").trim()
        if (text.isEmpty() || !obj.optBoolean("timestampSet", true)) continue
        val startMs = obj.optLong("startMs", -1L).let {
            if (it >= 0L) it else (obj.optDouble("startTimeSec", 0.0) * 1000.0).toLong()
        }
        val endMs = obj.optLong("endMs", -1L).let {
            if (it > startMs) it else (obj.optDouble("endTimeSec", (startMs + 3000) / 1000.0) * 1000.0).toLong()
        }
        val wordsArr = obj.optJSONArray("words")
        val words = mutableListOf<KaraokeWordTiming>()
        if (wordsArr != null) {
            for (w in 0 until wordsArr.length()) {
                val wo = wordsArr.optJSONObject(w) ?: continue
                val wt = wo.optString("text", "").trim()
                if (wt.isNotEmpty()) {
                    words.add(
                        KaraokeWordTiming(
                            text = wt,
                            startMs = wo.optLong("startMs", startMs),
                            endMs = wo.optLong("endMs", endMs)
                        )
                    )
                }
            }
        }
        result.add(
            KaraokeLyricLine(
                id = obj.optString("id", "line_$i"),
                text = text,
                startMs = startMs.coerceAtLeast(0L),
                endMs = maxOf(endMs, startMs + 400L),
                words = words
            )
        )
    }
    return result.sortedBy { it.startMs }
}

fun JSONObject.optStringOrEmpty(key: String): String =
    if (isNull(key)) "" else optString(key, "")

fun isQuarantinedCatalogTrack(id: String, title: String): Boolean {
    val cleanId = id.trim()
    val cleanTitle = title.trim().lowercase(Locale.ROOT)
    return cleanId == "track_1793295524457_od19v" ||
        cleanId.startsWith("seed-") ||
        cleanId.startsWith("track-calm-down") ||
        cleanTitle == "test video"
}

data class PublicCatalogSnapshot(
    val source: String = "worker_catalog_cache",
    val staleFallback: Boolean = false,
    val tracks: List<Track> = emptyList(),
    val liveBroadcasts: List<LiveBroadcastSession> = emptyList(),
    val recentLiveBroadcasts: List<LiveBroadcastSession> = emptyList(),
    val socialPosts: List<SocialPostItem> = emptyList(),
    val artists: List<UserPublicProfile> = emptyList(),
    val songLyrics: Map<String, SongLyricsRecord> = emptyMap(),
    val theme: ThemeSettings? = null,
    val masterControls: MasterControls? = null,
    val coinEconomy: CoinEconomySettings? = null,
    val karaokeRequireApproval: Boolean? = null
)

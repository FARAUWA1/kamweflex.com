package com.kamweflex.app

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.Source
import com.google.firebase.storage.StorageMetadata
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class KamweflexRepository(
    private val context: Context,
    private val realtimeSync: KamweflexRealtimeSync,
    private val apiClient: KamweflexApiClient
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val liveBattleTopicSyncMutex = Mutex()
    private val subscribedLiveBattleTopics = mutableSetOf<String>()
    private val db get() = KamweflexFirebase.db
    private val auth get() = KamweflexFirebase.auth
    private val storage get() = KamweflexFirebase.storage

    private val publicRegistrations = mutableListOf<ListenerRegistration>()
    private val userRegistrations = mutableListOf<ListenerRegistration>()
    private val adminRegistrations = mutableListOf<ListenerRegistration>()
    private var adminPresenceExpiryJob: Job? = null
    private var liveRoomCommentsReg: ListenerRegistration? = null
    private var liveRoomViewersReg: ListenerRegistration? = null
    private var liveRoomTapEventsReg: ListenerRegistration? = null
    private var liveTapExpiryJob: Job? = null
    private var liveRoomGuestsReg: ListenerRegistration? = null
    private var liveRoomChallengesReg: ListenerRegistration? = null
    private var liveRoomSongRequestsReg: ListenerRegistration? = null
    private var liveUserBroadcastsReg: ListenerRegistration? = null
    private var onlinePresenceReg: ListenerRegistration? = null
    private var onlinePresenceClientId: String? = null

    private val _currentUser = MutableStateFlow<FirebaseUser?>(auth.currentUser)
    val currentUser: StateFlow<FirebaseUser?> = _currentUser.asStateFlow()

    private val _currentProfile = MutableStateFlow<UserPublicProfile?>(null)
    val currentProfile: StateFlow<UserPublicProfile?> = _currentProfile.asStateFlow()
    private val _adminPresenceCommand = MutableStateFlow<AdminPresenceCommand?>(null)
    val adminPresenceCommand: StateFlow<AdminPresenceCommand?> = _adminPresenceCommand.asStateFlow()

    private val _privateInfo = MutableStateFlow<UserPrivateInfo?>(null)
    val privateInfo: StateFlow<UserPrivateInfo?> = _privateInfo.asStateFlow()

    private val _tracks = MutableStateFlow<List<Track>>(emptyList())
    val tracks: StateFlow<List<Track>> = _tracks.asStateFlow()

    private val _allUsers = MutableStateFlow<List<UserPublicProfile>>(emptyList())
    val allUsers: StateFlow<List<UserPublicProfile>> = _allUsers.asStateFlow()

    private val _songLyricsMap = MutableStateFlow<Map<String, SongLyricsRecord>>(emptyMap())
    val songLyricsMap: StateFlow<Map<String, SongLyricsRecord>> = _songLyricsMap.asStateFlow()

    private val _favoriteIds = MutableStateFlow<Set<String>>(emptySet())
    val favoriteIds: StateFlow<Set<String>> = _favoriteIds.asStateFlow()

    private val _followedArtistIds = MutableStateFlow<Set<String>>(emptySet())
    val followedArtistIds: StateFlow<Set<String>> = _followedArtistIds.asStateFlow()

    private val _playlists = MutableStateFlow<List<UserPlaylist>>(emptyList())
    val playlists: StateFlow<List<UserPlaylist>> = _playlists.asStateFlow()

    private val _streamCharges = MutableStateFlow<Map<String, StreamChargeState>>(emptyMap())
    val streamCharges: StateFlow<Map<String, StreamChargeState>> = _streamCharges.asStateFlow()

    private val _transactions = MutableStateFlow<List<TransactionRecord>>(emptyList())
    val transactions: StateFlow<List<TransactionRecord>> = _transactions.asStateFlow()

    private val _verificationRequests = MutableStateFlow<List<ArtistVerificationRequestItem>>(emptyList())
    val verificationRequests: StateFlow<List<ArtistVerificationRequestItem>> = _verificationRequests.asStateFlow()

    private val _liveBroadcasts = MutableStateFlow<List<LiveBroadcastSession>>(emptyList())
    val liveBroadcasts: StateFlow<List<LiveBroadcastSession>> = _liveBroadcasts.asStateFlow()
    private val _recentLiveBroadcasts = MutableStateFlow<List<LiveBroadcastSession>>(emptyList())
    val recentLiveBroadcasts: StateFlow<List<LiveBroadcastSession>> = _recentLiveBroadcasts.asStateFlow()

    private val _activeBroadcastComments = MutableStateFlow<List<LiveBroadcastComment>>(emptyList())
    val activeBroadcastComments: StateFlow<List<LiveBroadcastComment>> = _activeBroadcastComments.asStateFlow()

    private val _activeBroadcastViewers = MutableStateFlow<List<LiveBroadcastViewer>>(emptyList())
    val activeBroadcastViewers: StateFlow<List<LiveBroadcastViewer>> = _activeBroadcastViewers.asStateFlow()
    private val _activeBroadcastTapNames = MutableStateFlow<List<String>>(emptyList())
    val activeBroadcastTapNames: StateFlow<List<String>> = _activeBroadcastTapNames.asStateFlow()

    private val _activeBroadcastGuests = MutableStateFlow<List<LiveStageGuest>>(emptyList())
    val activeBroadcastGuests: StateFlow<List<LiveStageGuest>> = _activeBroadcastGuests.asStateFlow()

    private val _activeBroadcastChallenges = MutableStateFlow<List<LiveMusicChallenge>>(emptyList())
    val activeBroadcastChallenges: StateFlow<List<LiveMusicChallenge>> = _activeBroadcastChallenges.asStateFlow()

    private val _activeBroadcastSongRequests = MutableStateFlow<List<LiveSongRequest>>(emptyList())
    val activeBroadcastSongRequests: StateFlow<List<LiveSongRequest>> = _activeBroadcastSongRequests.asStateFlow()

    private val _repairRequests = MutableStateFlow<List<MediaRepairRequestItem>>(emptyList())
    val repairRequests: StateFlow<List<MediaRepairRequestItem>> = _repairRequests.asStateFlow()

    private val _karaokeRequireApproval = MutableStateFlow(true)
    val karaokeRequireApproval: StateFlow<Boolean> = _karaokeRequireApproval.asStateFlow()

    private val _giftCatalog = MutableStateFlow<List<GiftCatalogItem>>(defaultGiftCatalog())
    val giftCatalog: StateFlow<List<GiftCatalogItem>> = _giftCatalog.asStateFlow()

    private val _notifications = MutableStateFlow<List<UserNotificationItem>>(emptyList())
    val notifications: StateFlow<List<UserNotificationItem>> = _notifications.asStateFlow()

    private val _socialPosts = MutableStateFlow<List<SocialPostItem>>(emptyList())
    val socialPosts: StateFlow<List<SocialPostItem>> = _socialPosts.asStateFlow()

    private val _themeSettings = MutableStateFlow(ThemeSettings())
    val themeSettings: StateFlow<ThemeSettings> = _themeSettings.asStateFlow()

    private val _distributionReleases = MutableStateFlow<Map<String, TrackDistributionRecord>>(emptyMap())
    val distributionReleases: StateFlow<Map<String, TrackDistributionRecord>> = _distributionReleases.asStateFlow()

    private val _masterControls = MutableStateFlow(MasterControls())
    val masterControls: StateFlow<MasterControls> = _masterControls.asStateFlow()

    private val _coinEconomy = MutableStateFlow(CoinEconomySettings())
    val coinEconomy: StateFlow<CoinEconomySettings> = _coinEconomy.asStateFlow()

    private val _loadingCatalog = MutableStateFlow(true)
    val loadingCatalog: StateFlow<Boolean> = _loadingCatalog.asStateFlow()

    private val _catalogError = MutableStateFlow<String?>(null)
    val catalogError: StateFlow<String?> = _catalogError.asStateFlow()

    private val approvedTracksCache = mutableMapOf<String, Track>()
    private val ownTracksCache = mutableMapOf<String, Track>()
    private val adminTracksCache = mutableMapOf<String, Track>()
    private val publishedLyricsCache = mutableMapOf<String, SongLyricsRecord>()
    private val ownLyricsCache = mutableMapOf<String, SongLyricsRecord>()
    private val adminLyricsCache = mutableMapOf<String, SongLyricsRecord>()
    private val broadcastNotifCache = mutableListOf<UserNotificationItem>()
    private val personalNotifCache = mutableListOf<UserNotificationItem>()
    private val notificationReadStateCache = mutableSetOf<String>()
    private val globalEndedBroadcastsCache = mutableMapOf<String, LiveBroadcastSession>()
    private val ownEndedBroadcastsCache = mutableMapOf<String, LiveBroadcastSession>()
    private val cachedThemePayload = mutableMapOf<String, Any>()

    private var activeBoundUid: String? = null
    private var activeAdminUid: String? = null
    private var bootstrapSaveJob: Job? = null
    private var catalogFallbackJob: Job? = null
    private var catalogWatchdogJob: Job? = null
    private var recentLiveExpiryJob: Job? = null
    private val bootstrapCacheFile: File
        get() = File(context.filesDir, "kamweflex_bootstrap_cache_v1.json")
    @Volatile private var storageBucketUnavailable = false
    @Volatile private var approvedTracksGeneration = 0L
    @Volatile private var ownTracksGeneration = 0L
    @Volatile private var adminTracksGeneration = 0L
    @Volatile private var lastCatalogFallbackAttemptMs = 0L
    @Volatile private var quotaCooldownUntilMs = 0L
    @Volatile private var workerConfigHydratedAtMs = 0L
    @Volatile private var hasLiveServerTracksSnapshot = false

    private val authStateListener = FirebaseAuthStateListenerAdapter { user ->
        _currentUser.value = user
        if (user == null) {
            syncLiveBattleTopics(emptySet())
            unbindUserListeners()
            _currentProfile.value = null
            _privateInfo.value = null
            _favoriteIds.value = emptySet()
            _followedArtistIds.value = emptySet()
            _playlists.value = emptyList()
            _streamCharges.value = emptyMap()
            _transactions.value = emptyList()
            _verificationRequests.value = emptyList()
            _repairRequests.value = emptyList()
            ownLyricsCache.clear()
            rebuildMergedLyrics()
            personalNotifCache.clear()
            notificationReadStateCache.clear()
            mergeNotifications()
        } else {
            bindUserListeners(user)
        }
    }

    private fun rebuildRecentLiveBroadcasts() {
        // Recent Lives is a private creator history, never a public replay/resume list.
        // Global ended-session cache remains available for sync, but is not exposed to viewers.
        val myUid = auth.currentUser?.uid.orEmpty()
        if (myUid.isBlank()) {
            _recentLiveBroadcasts.value = emptyList()
            return
        }
        val activeIds = _liveBroadcasts.value.map { it.id }.toSet()
        _recentLiveBroadcasts.value = ownEndedBroadcastsCache.values
            .filter { it.artistId == myUid && it.id !in activeIds && it.status == "ended" }
            .sortedByDescending { maxOf(it.endedAtMs, it.lastHeartbeatMs, it.startedAtMs) }
            .take(50)
    }

    fun start() {
        recentLiveExpiryJob?.cancel()
        recentLiveExpiryJob = scope.launch {
            while (true) {
                delay(60_000L)
                val nowMs = System.currentTimeMillis()
                val myUid = auth.currentUser?.uid.orEmpty()
                val current = _recentLiveBroadcasts.value
                // Recent Lives is visible only to the account that hosted each ended session.
                // Never retain a viewer's cached copy of another creator's previous room.
                val valid = current.filter { live ->
                    val endedAtMs = live.endedAtMs.takeIf { it > 0L } ?: live.startedAtMs
                    myUid.isNotBlank() &&
                        live.artistId == myUid &&
                        live.status == "ended" &&
                        endedAtMs > 0L &&
                        (nowMs - endedAtMs) <= (30L * 24L * 60L * 60L * 1000L)
                }
                if (valid.size != current.size) {
                    _recentLiveBroadcasts.value = valid
                    scheduleBootstrapCacheSave()
                }
            }
        }
        scope.launch {
            loadBootstrapCacheSync()
            // Always perform immediate stale-while-revalidate via edge-cached Worker
            // so fresh tracks & settings arrive fast even on cold Firestore handshake.
            syncPublicCatalogFallback(forceRefresh = false, reason = "startup_swr")
        }
        attachPublicListeners()
        startCatalogWatchdog()
        auth.addAuthStateListener(authStateListener)
        auth.currentUser?.let { bindUserListeners(it) }
    }

    private fun loadBootstrapCacheSync() {
        runCatching {
            val file = bootstrapCacheFile
            if (!file.exists() || file.length() <= 2L) return
            val root = JSONObject(file.readText())
            root.optJSONObject("theme")?.let { t ->
                _themeSettings.value = ThemeSettings(
                    brandTitle = t.optString("brandTitle", "Kamweflex"),
                    darkBgColor = t.optString("darkBgColor", "#121212"),
                    darkCardColor = t.optString("darkCardColor", "#181818"),
                    lightBgColor = t.optString("lightBgColor", "#F5F6F5"),
                    primaryAccent = t.optString("primaryAccent", "#1DB954"),
                    secondaryAccent = t.optString("secondaryAccent", "#FFD000"),
                    defaultThemeMode = t.optString("defaultThemeMode", "dark"),
                    allowUserThemeToggle = t.optBoolean("allowUserThemeToggle", true),
                    announcementText = t.optString("announcementText", _themeSettings.value.announcementText),
                    announcementEnabled = t.optBoolean("announcementEnabled", true),
                    announcementSpeed = t.optString("announcementSpeed", "normal"),
                    announcementTheme = t.optString("announcementTheme", "flame")
                )
            }
            root.optJSONObject("master")?.let { m ->
                _masterControls.value = MasterControls(
                    maintenanceMode = m.optBoolean("maintenanceMode", false),
                    allowUploads = m.optBoolean("allowUploads", true),
                    allowRegistrations = m.optBoolean("allowRegistrations", true),
                    allowDownloads = m.optBoolean("allowDownloads", true),
                    requireTrackApproval = m.optBoolean("requireTrackApproval", true),
                    announcementText = m.optString("announcementText", _masterControls.value.announcementText),
                    featuredBannerTitle = m.optString("featuredBannerTitle", _masterControls.value.featuredBannerTitle)
                )
            }
            root.optJSONArray("tracks")?.let { arr ->
                val restored = mutableListOf<Track>()
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val id = o.optString("id").trim()
                    val title = o.optString("title").trim()
                    if (id.isEmpty() || title.isEmpty()) continue
                    val tr = Track(
                        id = id,
                        title = title,
                        artistName = o.optString("artistName", "Kamweflex Artist"),
                        featuring = o.optString("featuring"),
                        producer = o.optString("producer"),
                        album = o.optString("album"),
                        genre = o.optString("genre", "Afrobeats"),
                        year = o.optString("year", "2025"),
                        coverUrl = o.optString("coverUrl"),
                        originalCoverUrl = o.optString("originalCoverUrl"),
                        processedCoverUrl = o.optString("processedCoverUrl"),
                        audioUrl = o.optString("audioUrl"),
                        originalAudioUrl = o.optString("originalAudioUrl"),
                        processedAudioUrl = o.optString("processedAudioUrl"),
                        videoUrl = o.optString("videoUrl"),
                        canvasVideoUrl = o.optString("canvasVideoUrl"),
                        storagePath = o.optString("storagePath"),
                        coverStoragePath = o.optString("coverStoragePath"),
                        mediaType = o.optString("mediaType", "audio"),
                        duration = o.optString("duration", "3:00"),
                        streams = o.optLong("streams", 0L),
                        downloads = o.optLong("downloads", 0L),
                        kmCoinsEarned = o.optDouble("kmCoinsEarned", 0.0),
                        isPremium = o.optBoolean("isPremium", false),
                        isFeatured = o.optBoolean("isFeatured", false),
                        isTrending = o.optBoolean("isTrending", false),
                        status = o.optString("status", "approved").trim().lowercase(),
                        uploaderId = o.optString("uploaderId"),
                        uploaderName = o.optString("uploaderName", "Kamweflex Artist"),
                        createdAtMs = o.optLong("createdAtMs", 0L)
                    )
                    if (!isQuarantinedCatalogTrack(tr.id, tr.title)) {
                        restored.add(tr)
                        if (tr.status == "approved") {
                            approvedTracksCache[tr.id] = tr
                        }
                    }
                }
                if (restored.isNotEmpty() && _tracks.value.isEmpty() && !hasLiveServerTracksSnapshot) {
                    _tracks.value = restored.sortedByDescending { it.createdAtMs }
                    _loadingCatalog.value = false
                }
            }
            root.optJSONArray("recentLives")?.let { arr ->
                val list = mutableListOf<LiveBroadcastSession>()
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val id = o.optString("id").trim()
                    if (id.isEmpty()) continue
                    list.add(
                        LiveBroadcastSession(
                            id = id,
                            roomId = o.optString("roomId", id),
                            artistId = o.optString("artistId"),
                            artistName = o.optString("artistName", "Kamweflex Artist"),
                            artistAvatarUrl = o.optString("artistAvatarUrl"),
                            title = o.optString("title", "Live Session"),
                            description = o.optString("description"),
                            genre = o.optString("category", "Music Showcase"),
                            category = o.optString("category", "Music Showcase"),
                            mode = o.optString("mode", "video"),
                            status = "ended",
                            viewerCount = o.optInt("viewerCount", 0),
                            totalLikes = o.optInt("totalLikes", 0),
                            totalGiftsCoins = o.optDouble("totalGiftsCoins", 0.0),
                            thumbnailUrl = o.optString("thumbnailUrl"),
                            startedAtMs = o.optLong("startedAtMs", 0L),
                            endedAtMs = o.optLong("endedAtMs", 0L),
                            lastHeartbeatMs = o.optLong("lastHeartbeatMs", 0L),
                            endedReason = o.optString("endedReason"),
                            peakViewerCount = o.optInt("peakViewerCount", 0),
                            isLiveNow = false,
                            nowPlayingTrackId = o.optString("nowPlayingTrackId"),
                            nowPlayingTrackTitle = o.optString("nowPlayingTrackTitle"),
                            nowPlayingArtistName = o.optString("nowPlayingArtistName"),
                            nowPlayingCoverUrl = o.optString("nowPlayingCoverUrl"),
                            durationSec = o.optLong("durationSec", 0L),
                            commentsCount = o.optLong("commentsCount", 0L),
                            challengesCount = o.optLong("challengesCount", 0L),
                            guestsCount = o.optLong("guestsCount", 0L),
                            songRequestsCount = o.optLong("songRequestsCount", 0L)
                        )
                    )
                }
                if (list.isNotEmpty()) {
                    list.forEach { globalEndedBroadcastsCache[it.id] = it }
                    rebuildRecentLiveBroadcasts()
                }
            }
            root.optJSONArray("socialPosts")?.let { arr ->
                val list = mutableListOf<SocialPostItem>()
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val id = o.optString("id").trim()
                    if (id.isEmpty()) continue
                    list.add(
                        SocialPostItem(
                            id = id,
                            authorId = o.optString("authorId"),
                            authorName = o.optString("authorName", "Kamweflex Artist"),
                            authorAvatarUrl = o.optString("authorAvatarUrl"),
                            authorRole = o.optString("authorRole", "artist"),
                            authorVerified = o.optBoolean("authorVerified", false),
                            type = o.optString("type", "post"),
                            postType = o.optString("postType", "post"),
                            title = o.optString("title"),
                            body = o.optString("body"),
                            mediaUrl = o.optString("mediaUrl"),
                            trackId = o.optString("trackId"),
                            trackTitle = o.optString("trackTitle"),
                            trackArtist = o.optString("trackArtist"),
                            trackCoverUrl = o.optString("trackCoverUrl"),
                            likesCount = o.optLong("likesCount", 0L),
                            commentsCount = o.optLong("commentsCount", 0L),
                            createdAtMs = o.optLong("createdAtMs", 0L)
                        )
                    )
                }
                if (list.isNotEmpty()) {
                    _socialPosts.value = list
                }
            }
        }
    }

    private fun scheduleBootstrapCacheSave() {
        bootstrapSaveJob?.cancel()
        bootstrapSaveJob = scope.launch {
            delay(850L)
            runCatching {
                val root = JSONObject()
                val t = _themeSettings.value
                root.put("theme", JSONObject().apply {
                    put("brandTitle", t.brandTitle)
                    put("darkBgColor", t.darkBgColor)
                    put("darkCardColor", t.darkCardColor)
                    put("lightBgColor", t.lightBgColor)
                    put("primaryAccent", t.primaryAccent)
                    put("secondaryAccent", t.secondaryAccent)
                    put("defaultThemeMode", t.defaultThemeMode)
                    put("allowUserThemeToggle", t.allowUserThemeToggle)
                    put("announcementText", t.announcementText)
                    put("announcementEnabled", t.announcementEnabled)
                    put("announcementSpeed", t.announcementSpeed)
                    put("announcementTheme", t.announcementTheme)
                })
                val m = _masterControls.value
                root.put("master", JSONObject().apply {
                    put("maintenanceMode", m.maintenanceMode)
                    put("allowUploads", m.allowUploads)
                    put("allowRegistrations", m.allowRegistrations)
                    put("allowDownloads", m.allowDownloads)
                    put("requireTrackApproval", m.requireTrackApproval)
                    put("announcementText", m.announcementText)
                    put("featuredBannerTitle", m.featuredBannerTitle)
                })
                val trackArr = JSONArray()
                _tracks.value.filter { it.status == "approved" }.take(140).forEach { tr ->
                    trackArr.put(JSONObject().apply {
                        put("id", tr.id)
                        put("title", tr.title)
                        put("artistName", tr.artistName)
                        put("featuring", tr.featuring)
                        put("producer", tr.producer)
                        put("album", tr.album)
                        put("genre", tr.genre)
                        put("year", tr.year)
                        put("coverUrl", tr.coverUrl)
                        put("originalCoverUrl", tr.originalCoverUrl)
                        put("processedCoverUrl", tr.processedCoverUrl)
                        put("audioUrl", tr.audioUrl)
                        put("originalAudioUrl", tr.originalAudioUrl)
                        put("processedAudioUrl", tr.processedAudioUrl)
                        put("videoUrl", tr.videoUrl)
                        put("canvasVideoUrl", tr.canvasVideoUrl)
                        put("storagePath", tr.storagePath)
                        put("coverStoragePath", tr.coverStoragePath)
                        put("mediaType", tr.mediaType)
                        put("duration", tr.duration)
                        put("streams", tr.streams)
                        put("downloads", tr.downloads)
                        put("kmCoinsEarned", tr.kmCoinsEarned)
                        put("isPremium", tr.isPremium)
                        put("isFeatured", tr.isFeatured)
                        put("isTrending", tr.isTrending)
                        put("status", tr.status)
                        put("uploaderId", tr.uploaderId)
                        put("uploaderName", tr.uploaderName)
                        put("createdAtMs", tr.createdAtMs)
                    })
                }
                root.put("tracks", trackArr)
                val recentArr = JSONArray()
                _recentLiveBroadcasts.value.take(30).forEach { b ->
                    recentArr.put(JSONObject().apply {
                        put("id", b.id)
                        put("roomId", b.roomId)
                        put("artistId", b.artistId)
                        put("artistName", b.artistName)
                        put("artistAvatarUrl", b.artistAvatarUrl)
                        put("title", b.title)
                        put("description", b.description)
                        put("category", b.category)
                        put("mode", b.mode)
                        put("viewerCount", b.viewerCount)
                        put("totalLikes", b.totalLikes)
                        put("totalGiftsCoins", b.totalGiftsCoins)
                        put("thumbnailUrl", b.thumbnailUrl)
                        put("startedAtMs", b.startedAtMs)
                        put("endedAtMs", b.endedAtMs)
                        put("lastHeartbeatMs", b.lastHeartbeatMs)
                        put("endedReason", b.endedReason)
                        put("peakViewerCount", b.peakViewerCount)
                        put("nowPlayingTrackId", b.nowPlayingTrackId)
                        put("nowPlayingTrackTitle", b.nowPlayingTrackTitle)
                        put("nowPlayingArtistName", b.nowPlayingArtistName)
                        put("nowPlayingCoverUrl", b.nowPlayingCoverUrl)
                        put("durationSec", b.durationSec)
                        put("commentsCount", b.commentsCount)
                        put("challengesCount", b.challengesCount)
                        put("guestsCount", b.guestsCount)
                        put("songRequestsCount", b.songRequestsCount)
                    })
                }
                root.put("recentLives", recentArr)
                val postsArr = JSONArray()
                _socialPosts.value.take(30).forEach { p ->
                    postsArr.put(JSONObject().apply {
                        put("id", p.id)
                        put("authorId", p.authorId)
                        put("authorName", p.authorName)
                        put("authorAvatarUrl", p.authorAvatarUrl)
                        put("authorRole", p.authorRole)
                        put("authorVerified", p.authorVerified)
                        put("type", p.type)
                        put("postType", p.postType)
                        put("title", p.title)
                        put("body", p.body)
                        put("mediaUrl", p.mediaUrl)
                        put("trackId", p.trackId)
                        put("trackTitle", p.trackTitle)
                        put("trackArtist", p.trackArtist)
                        put("trackCoverUrl", p.trackCoverUrl)
                        put("likesCount", p.likesCount)
                        put("commentsCount", p.commentsCount)
                        put("createdAtMs", p.createdAtMs)
                    })
                }
                root.put("socialPosts", postsArr)
                bootstrapCacheFile.writeText(root.toString())
            }
        }
    }

    fun stop() {
        auth.removeAuthStateListener(authStateListener)
        catalogFallbackJob?.cancel()
        catalogFallbackJob = null
        catalogWatchdogJob?.cancel()
        catalogWatchdogJob = null
        recentLiveExpiryJob?.cancel()
        recentLiveExpiryJob = null
        liveRoomCommentsReg?.remove()
        liveRoomCommentsReg = null
        liveRoomViewersReg?.remove()
        liveRoomViewersReg = null
        liveRoomTapEventsReg?.remove()
        liveRoomTapEventsReg = null
        liveTapExpiryJob?.cancel()
        liveTapExpiryJob = null
        _activeBroadcastTapNames.value = emptyList()
        onlinePresenceReg?.remove()
        onlinePresenceReg = null
        onlinePresenceClientId = null
        _adminPresenceCommand.value = null
        liveRoomGuestsReg?.remove()
        liveRoomGuestsReg = null
        liveRoomChallengesReg?.remove()
        liveRoomChallengesReg = null
        liveRoomSongRequestsReg?.remove()
        liveRoomSongRequestsReg = null
        liveUserBroadcastsReg?.remove()
        liveUserBroadcastsReg = null
        publicRegistrations.forEach { it.remove() }
        publicRegistrations.clear()
        unbindUserListeners()
    }

    private fun isFirestoreQuotaError(error: Throwable?): Boolean {
        if (error == null) return false
        val raw = error.message?.lowercase().orEmpty()
        val cause = error.cause?.message?.lowercase().orEmpty()
        val combined = "$raw $cause"
        return combined.contains("resource_exhausted") ||
            combined.contains("resource-exhausted") ||
            combined.contains("quota exceeded") ||
            combined.contains("http 429") ||
            combined.contains("429")
    }

    private fun startCatalogWatchdog() {
        catalogWatchdogJob?.cancel()
        catalogWatchdogJob = scope.launch {
            delay(4500L)
            if (approvedTracksCache.isEmpty() && _tracks.value.none { it.status == "approved" }) {
                syncPublicCatalogFallback(forceRefresh = true, reason = "watchdog")
            }
            if (_loadingCatalog.value) {
                _loadingCatalog.value = false
            }
        }
    }

    private fun triggerCatalogFallbackAsync(forceRefresh: Boolean, reason: String) {
        if (!forceRefresh && catalogFallbackJob?.isActive == true) return
        if (forceRefresh) catalogFallbackJob?.cancel()
        catalogFallbackJob = scope.launch {
            syncPublicCatalogFallback(forceRefresh = forceRefresh, reason = reason)
        }
    }

    private suspend fun syncPublicCatalogFallback(forceRefresh: Boolean, reason: String): Boolean {
        val now = System.currentTimeMillis()
        if (!forceRefresh && (now - lastCatalogFallbackAttemptMs) < 10_000L) {
            return approvedTracksCache.isNotEmpty() || _tracks.value.any { it.status == "approved" }
        }
        lastCatalogFallbackAttemptMs = now
        val allowRest = forceRefresh || now >= quotaCooldownUntilMs
        val res = apiClient.fetchPublicCatalogSnapshot(allowFirestoreRestFallback = allowRest)
        val snap = res.getOrNull()
        if (snap != null && snap.tracks.isNotEmpty()) {
            if (!hasLiveServerTracksSnapshot || forceRefresh || approvedTracksCache.isEmpty()) {
                val gen = ++approvedTracksGeneration
                approvedTracksCache.clear()
                snap.tracks.forEach { tr ->
                    cacheTrackWithBucketMedia(tr, approvedTracksCache) { approvedTracksGeneration == gen }
                }
                rebuildMergedTracks()
            }
            if (snap.liveBroadcasts.isNotEmpty() && (_liveBroadcasts.value.isEmpty() || forceRefresh)) {
                _liveBroadcasts.value = snap.liveBroadcasts
            }
            if (snap.recentLiveBroadcasts.isNotEmpty()) {
                snap.recentLiveBroadcasts.forEach { live ->
                    if (live.status == "ended") {
                        globalEndedBroadcastsCache[live.id] = live
                    }
                }
                rebuildRecentLiveBroadcasts()
            }
            if (snap.socialPosts.isNotEmpty() && _socialPosts.value.isEmpty()) {
                _socialPosts.value = snap.socialPosts
            }
            if (snap.artists.isNotEmpty() && (_allUsers.value.isEmpty() || forceRefresh) && activeAdminUid == null) {
                _allUsers.value = snap.artists
            }
            if (snap.songLyrics.isNotEmpty()) {
                snap.songLyrics.forEach { (k, v) -> publishedLyricsCache.putIfAbsent(k, v) }
                rebuildMergedLyrics()
            }
            snap.theme?.let { _themeSettings.value = it }
            snap.masterControls?.let { _masterControls.value = it }
            snap.coinEconomy?.let { _coinEconomy.value = it }
            snap.karaokeRequireApproval?.let { _karaokeRequireApproval.value = it }
            if (snap.theme != null || snap.masterControls != null || snap.coinEconomy != null) {
                workerConfigHydratedAtMs = System.currentTimeMillis()
            }
            _catalogError.value = null
            _loadingCatalog.value = false
            android.util.Log.i(
                "KamweflexCatalog",
                "Hydrated ${snap.tracks.size} releases from ${snap.source} ($reason)"
            )
            return true
        }

        val err = res.exceptionOrNull()
        if (err is KamweflexApiClient.CatalogSyncException && err.isQuotaExceeded) {
            quotaCooldownUntilMs = System.currentTimeMillis() + 75_000L
        }
        _loadingCatalog.value = false
        if (approvedTracksCache.isEmpty() && _tracks.value.none { it.status == "approved" }) {
            _catalogError.value = err?.message?.takeIf { it.isNotBlank() }
                ?: "Could not sync Kamweflex catalog right now. Tap Retry Sync."
        }
        return false
    }

    suspend fun retryCatalogSync(): Boolean {
        quotaCooldownUntilMs = 0L
        _catalogError.value = null
        if (_tracks.value.none { it.status == "approved" }) {
            _loadingCatalog.value = true
        }
        publicRegistrations.forEach { it.remove() }
        publicRegistrations.clear()
        attachPublicListeners()
        val recovered = syncPublicCatalogFallback(forceRefresh = true, reason = "manual_retry")
        if (!recovered && approvedTracksCache.isEmpty()) {
            // Also try a direct SDK get as final recovery check
            runCatching {
                val snap = db.collection("tracks")
                    .whereEqualTo("status", "approved")
                    .limit(120)
                    .get(Source.DEFAULT)
                    .await()
                if (!snap.isEmpty) {
                    val gen = ++approvedTracksGeneration
                    approvedTracksCache.clear()
                    snap.documents.forEach { d ->
                        parseTrack(d)?.let {
                            cacheTrackWithBucketMedia(it, approvedTracksCache) { approvedTracksGeneration == gen }
                        }
                    }
                    rebuildMergedTracks()
                    _catalogError.value = null
                }
            }.onFailure { err ->
                if (approvedTracksCache.isEmpty() && _catalogError.value.isNullOrBlank()) {
                    _catalogError.value = if (isFirestoreQuotaError(err)) {
                        "Daily cloud read quota is temporarily busy. Tap Retry Sync shortly."
                    } else {
                        KamweflexFirebase.sanitizeErrorMessage(
                            err.message,
                            "Unable to sync Kamweflex catalog. Check your connection and tap Retry Sync."
                        )
                    }
                }
            }
        }
        _loadingCatalog.value = false
        startCatalogWatchdog()
        return approvedTracksCache.isNotEmpty() || _tracks.value.any { it.status == "approved" }
    }

    private fun attachPublicListeners() {
        if (publicRegistrations.isNotEmpty()) return

        publicRegistrations += db.collection("tracks")
            .whereEqualTo("status", "approved")
            .limit(120)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    _loadingCatalog.value = false
                    if (isFirestoreQuotaError(error)) {
                        quotaCooldownUntilMs = System.currentTimeMillis() + 75_000L
                    }
                    android.util.Log.e(
                        "KamweflexCatalog",
                        "Could not read approved tracks from Firestore database ${BuildConfig.FIREBASE_DB_ID}",
                        error
                    )
                    if (approvedTracksCache.isEmpty() && _tracks.value.none { it.status == "approved" }) {
                        triggerCatalogFallbackAsync(forceRefresh = false, reason = "sdk_error")
                    }
                    return@addSnapshotListener
                }
                if (snap == null) {
                    _loadingCatalog.value = false
                    android.util.Log.w("KamweflexCatalog", "Approved tracks listener returned an empty snapshot handle.")
                    if (approvedTracksCache.isEmpty() && _tracks.value.none { it.status == "approved" }) {
                        triggerCatalogFallbackAsync(forceRefresh = false, reason = "null_snap")
                    }
                    return@addSnapshotListener
                }
                if (snap.isEmpty && snap.metadata.isFromCache) {
                    if (approvedTracksCache.isEmpty() && _tracks.value.isEmpty()) {
                        triggerCatalogFallbackAsync(forceRefresh = false, reason = "empty_cache_snap")
                    }
                    return@addSnapshotListener
                }
                if (!snap.metadata.isFromCache) {
                    hasLiveServerTracksSnapshot = true
                }
                _loadingCatalog.value = false
                if (!snap.isEmpty) {
                    _catalogError.value = null
                }
                approvedTracksCache.clear()
                val gen = ++approvedTracksGeneration
                snap.documents.forEach { d ->
                    parseTrack(d)?.let { cacheTrackWithBucketMedia(it, approvedTracksCache) { approvedTracksGeneration == gen } }
                }
                rebuildMergedTracks()
            }

        publicRegistrations += db.collection("songLyrics")
            .whereEqualTo("status", "published")
            .limit(80)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                publishedLyricsCache.clear()
                snap.documents.forEach { d ->
                    parseSongLyrics(d)?.let { rec ->
                        if (rec.songId.isNotBlank()) publishedLyricsCache[rec.songId] = rec
                    }
                }
                rebuildMergedLyrics()
            }

        publicRegistrations += db.collection("settings").document("theme")
            .addSnapshotListener { doc, _ -> applyThemeDocumentSnapshot(doc) }
        publicRegistrations += db.collection("settings").document("global-settings")
            .addSnapshotListener { doc, _ ->
                applyThemeDocumentSnapshot(doc)
                val settings = doc?.let { unwrapSettingsMap(it) }
                val approval = settings?.get("karaokeRequireApproval") as? Boolean
                if (approval != null) _karaokeRequireApproval.value = approval
            }
        publicRegistrations += db.collection("settings").document("master-controls")
            .addSnapshotListener { doc, _ -> applyMasterControlsDocumentSnapshot(doc) }
        publicRegistrations += db.collection("settings").document("coin-economy")
            .addSnapshotListener { doc, _ -> applyCoinEconomyDocumentSnapshot(doc) }
        publicRegistrations += db.collection("settings").document("karaoke-ai-config")
            .addSnapshotListener { doc, _ ->
                val settings = doc?.let { unwrapSettingsMap(it) }
                val approval = settings?.get("requireApproval") as? Boolean
                if (approval != null) _karaokeRequireApproval.value = approval
            }

        // Public discovery explicitly constrains visibility so private room metadata
        // can never leak into For You or related live feeds. Keep the last good feed
        // during transient listener errors instead of blanking every live card.
        publicRegistrations += db.collection("liveBroadcasts")
            .whereEqualTo("status", "live")
            .whereEqualTo("visibility", "public")
            .limit(100)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    android.util.Log.e("KamweflexLive", "Public live discovery listener failed", error)
                    return@addSnapshotListener
                }
                if (snap == null) return@addSnapshotListener
                val now = System.currentTimeMillis()
                val activeRooms = snap.documents
                    .mapNotNull { parseLiveBroadcast(it) }
                    .filter { it.isLiveBroadcastActive(now) }
                    .sortedWith(compareByDescending<LiveBroadcastSession> { it.viewerCount }.thenByDescending { it.startedAtMs })
                _liveBroadcasts.value = activeRooms
            }

        publicRegistrations += db.collection("liveBroadcasts")
            .whereEqualTo("status", "ended")
            .whereEqualTo("visibility", "public")
            .limit(40)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    android.util.Log.w("KamweflexLive", "Recent ended broadcasts listener warning", error)
                    return@addSnapshotListener
                }
                if (snap == null) return@addSnapshotListener
                globalEndedBroadcastsCache.clear()
                snap.documents
                    .mapNotNull { parseLiveBroadcast(it) }
                    .filter { it.status == "ended" }
                    .forEach { b -> globalEndedBroadcastsCache[b.id] = b }
                rebuildRecentLiveBroadcasts()
                scheduleBootstrapCacheSave()
            }

        publicRegistrations += db.collection("socialPosts")
            .whereEqualTo("status", "active")
            .limit(40)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    android.util.Log.w("KamweflexSocial", "Could not read socialPosts from Firestore", error)
                    return@addSnapshotListener
                }
                if (snap == null) return@addSnapshotListener
                val posts = snap.documents.mapNotNull { d ->
                    val createdMs = safeLong(d, "createdAtMs", 0L).takeIf { it > 0L }
                        ?: safeTimestampMs(d, "createdAt", 0L)
                    val resolvedPostType = d.getString("postType") ?: d.getString("type") ?: "post"
                    val resolvedTrackTitle = d.getString("trackTitle")
                        ?: d.getString("spotifyPlaylistName")
                        ?: ""
                    val resolvedArtist = d.getString("trackArtist") ?: ""
                    val resolvedTitle = d.getString("title")?.takeIf { it.isNotBlank() }
                        ?: when {
                            resolvedTrackTitle.isNotBlank() && resolvedArtist.isNotBlank() ->
                                "$resolvedTrackTitle — $resolvedArtist"
                            resolvedTrackTitle.isNotBlank() -> resolvedTrackTitle
                            else -> ""
                        }
                    val resolvedBody = d.getString("caption")?.takeIf { it.isNotBlank() }
                        ?: d.getString("body")
                        ?: d.getString("spotifyPlaylistDescription")
                        ?: ""
                    SocialPostItem(
                        id = d.id,
                        authorId = d.getString("authorId") ?: "",
                        authorName = d.getString("authorName") ?: "Kamweflex Artist",
                        authorAvatarUrl = resolveKamweflexUrl(d.getString("authorAvatarUrl")),
                        authorRole = d.getString("authorRole") ?: "artist",
                        authorVerified = d.getBoolean("authorVerified") ?: false,
                        type = resolvedPostType,
                        postType = resolvedPostType,
                        title = resolvedTitle,
                        body = resolvedBody,
                        mediaUrl = resolveKamweflexUrl(
                            d.getString("mediaUrl")
                                ?: d.getString("trackCoverUrl")
                                ?: d.getString("spotifyPlaylistImageUrl")
                        ),
                        trackId = d.getString("trackId") ?: "",
                        trackTitle = resolvedTrackTitle,
                        trackArtist = resolvedArtist,
                        trackCoverUrl = resolveKamweflexUrl(d.getString("trackCoverUrl")),
                        likesCount = safeLong(d, "likesCount", 0L),
                        commentsCount = safeLong(d, "commentsCount", 0L),
                        createdAtMs = createdMs
                    )
                }.sortedByDescending { it.createdAtMs }
                _socialPosts.value = posts
                scheduleBootstrapCacheSave()
            }

        publicRegistrations += db.collection("userNotifications")
            .whereEqualTo("recipientUid", "all")
            .limit(35)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                broadcastNotifCache.clear()
                snap.documents.forEach { d -> parseNotification(d)?.let { broadcastNotifCache.add(it) } }
                mergeNotifications()
            }

        // One-shot bounded reads for low-churn public settings & directory data (avoids burning daily listener quota)
        scope.launch {
            fetchStaticPublicConfigOneShot()
        }
    }

    private suspend fun fetchStaticPublicConfigOneShot() = coroutineScope {
        val recentlyHydratedByWorker = (System.currentTimeMillis() - workerConfigHydratedAtMs) < 30_000L

        if (!recentlyHydratedByWorker) {
            launch {
                runCatching {
                    val doc = db.collection("settings").document("karaoke-ai-config").get().await()
                    if (doc.exists()) {
                        val map = unwrapSettingsMap(doc)
                        if (map != null) _karaokeRequireApproval.value = (map["requireApproval"] as? Boolean) ?: true
                    }
                }
            }
            launch {
                runCatching {
                    val doc = db.collection("settings").document("theme").get().await()
                    applyThemeDocumentSnapshot(doc)
                }
            }
            launch {
                runCatching {
                    val doc = db.collection("settings").document("global-settings").get().await()
                    applyThemeDocumentSnapshot(doc)
                }
            }
            launch {
                runCatching {
                    val doc = db.collection("settings").document("master-controls").get().await()
                    if (doc.exists()) {
                        val map = unwrapSettingsMap(doc)
                        if (map != null) {
                            val customApiBase = (map["apiBaseUrl"] as? String)
                                ?: (map["backendUrl"] as? String)
                            val customMediaBase = (map["firebaseHostingUrl"] as? String)
                                ?: (map["webAppUrl"] as? String)
                            KamweflexRuntimeConfig.updateApiBaseUrl(customApiBase)
                            KamweflexRuntimeConfig.updateMediaBaseUrl(customMediaBase)
                            _masterControls.value = MasterControls(
                                maintenanceMode = (map["maintenanceMode"] as? Boolean) ?: false,
                                allowUploads = (map["allowUploads"] as? Boolean)
                                    ?: (map["allowArtistMusicUpload"] as? Boolean)
                                    ?: true,
                                allowRegistrations = (map["allowRegistrations"] as? Boolean) ?: true,
                                allowDownloads = (map["allowDownloads"] as? Boolean)
                                    ?: (map["allowFreeGuestDownload"] as? Boolean)
                                    ?: true,
                                requireTrackApproval = (map["requireTrackApproval"] as? Boolean) ?: true,
                                announcementText = (map["announcementText"] as? String)?.takeIf { it.isNotBlank() }
                                    ?: _themeSettings.value.announcementText,
                                featuredBannerTitle = (map["featuredBannerTitle"] as? String)?.takeIf { it.isNotBlank() }
                                    ?: "KAMWEFLEX OFFICIAL SOUNDSTAGE"
                            )
                            scheduleBootstrapCacheSave()
                        }
                    }
                }
            }
            launch {
                runCatching {
                    val doc = db.collection("settings").document("coin-economy").get().await()
                    if (doc.exists()) {
                        val map = unwrapSettingsMap(doc)
                        if (map != null) {
                            _coinEconomy.value = CoinEconomySettings(
                                nairaPerCoin = (map["nairaPerCoin"] as? Number)?.toDouble() ?: 1.0,
                                minimumWithdrawalCoins = (map["minWithdrawalCoins"] as? Number)?.toDouble()
                                    ?: (map["minimumWithdrawalCoins"] as? Number)?.toDouble()
                                    ?: 100.0,
                                artistSharePercent = (map["artistSharePercent"] as? Number)?.toDouble() ?: 65.0,
                                adminSharePercent = (map["adminSharePercent"] as? Number)?.toDouble() ?: 35.0,
                                freeStreamArtistEarnCoins = (map["freeStreamArtistEarnCoins"] as? Number)?.toDouble() ?: 1.0,
                                premiumStreamTotalCoins = (map["premiumStreamTotalCoins"] as? Number)?.toDouble() ?: 50.0,
                                freeVideoStreamArtistEarnCoins = (map["freeVideoStreamArtistEarnCoins"] as? Number)?.toDouble() ?: 2.0,
                                premiumVideoStreamTotalCoins = (map["premiumVideoStreamTotalCoins"] as? Number)?.toDouble() ?: 60.0,
                                minDepositCoins = (map["minDepositCoins"] as? Number)?.toDouble() ?: 100.0,
                                artistActivationFeeCoins = (map["artistActivationFeeCoins"] as? Number)?.toDouble() ?: 500.0,
                                paystackConfigured = (map["paystackConfigured"] as? Boolean) ?: true
                            )
                        }
                    }
                }
            }
        }
        launch {
            runCatching {
                val snap = db.collection("distributionReleases")
                    .whereIn(
                        "overallStatus",
                        listOf("queued_ddex", "submitted_to_aggregator", "api_submitted", "live_verified")
                    )
                    .limit(100)
                    .get()
                    .await()
                val next = mutableMapOf<String, TrackDistributionRecord>()
                snap.documents.forEach { d ->
                    parseDistributionDoc(d)?.let { rec ->
                        if (rec.trackId.isNotBlank()) next[rec.trackId] = rec
                    }
                }
                if (next.isNotEmpty()) _distributionReleases.value = next
            }
        }
        if (!recentlyHydratedByWorker || _allUsers.value.isEmpty()) {
            launch {
                runCatching {
                    if (activeAdminUid == null) {
                        val snap = db.collection("users")
                            .whereEqualTo("status", "active")
                            .limit(80)
                            .get()
                            .await()
                        if (!snap.isEmpty && activeAdminUid == null) {
                            _allUsers.value = snap.documents.map { parseUserPublicProfile(it, null) }
                        }
                    }
                }
            }
        }
    }

    private fun unbindUserListeners() {
        userRegistrations.forEach { it.remove() }
        userRegistrations.clear()
        adminRegistrations.forEach { it.remove() }
        adminRegistrations.clear()
        adminPresenceExpiryJob?.cancel()
        adminPresenceExpiryJob = null
        liveUserBroadcastsReg?.remove()
        liveUserBroadcastsReg = null
        onlinePresenceReg?.remove()
        onlinePresenceReg = null
        onlinePresenceClientId = null
        _adminPresenceCommand.value = null
        ownTracksCache.clear()
        adminTracksCache.clear()
        adminLyricsCache.clear()
        ownEndedBroadcastsCache.clear()
        rebuildRecentLiveBroadcasts()
        rebuildMergedLyrics()
        notificationReadStateCache.clear()
        activeBoundUid = null
        activeAdminUid = null
        rebuildMergedTracks()
    }

    private fun bindUserListeners(user: FirebaseUser) {
        if (activeBoundUid == user.uid) return
        unbindUserListeners()
        activeBoundUid = user.uid
        val uid = user.uid

        ensureUserProfileExists(user)
        registerFcmTokenForUser(uid)

        userRegistrations += db.collection("users").document(uid)
            .addSnapshotListener { doc, _ ->
                if (doc == null || !doc.exists()) return@addSnapshotListener
                val prof = parseUserPublicProfile(doc, user.email)
                _currentProfile.value = prof
                val isSuper = user.email.equals(SUPER_ADMIN_EMAIL, ignoreCase = true)
                if (prof.isPrivilegedAdmin || isSuper) {
                    bindAdminListeners(uid, isSuper)
                }
            }

        userRegistrations += db.collection("users").document(uid)
            .collection("private").document("info")
            .addSnapshotListener { doc, _ ->
                if (doc == null || !doc.exists()) return@addSnapshotListener
                _privateInfo.value = UserPrivateInfo(
                    uid = uid,
                    email = doc.getString("email") ?: user.email.orEmpty(),
                    phoneNumber = doc.getString("phone") ?: "",
                    bankAccountName = doc.getString("accountName") ?: "",
                    bankAccountNumber = doc.getString("accountNumber") ?: "",
                    bankName = doc.getString("bankName") ?: "",
                    bankCode = doc.getString("bankCode") ?: ""
                )
            }

        userRegistrations += db.collection("users").document(uid)
            .collection("favorites")
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                _favoriteIds.value = snap.documents.map { it.id }.toSet()
            }

        userRegistrations += db.collection("users").document(uid)
            .collection("playlists")
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                _playlists.value = snap.documents.mapNotNull { d ->
                    @Suppress("UNCHECKED_CAST")
                    val ids = (d.get("trackIds") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
                    UserPlaylist(
                        id = d.id,
                        uid = uid,
                        name = d.getString("name") ?: "My Playlist",
                        description = d.getString("description") ?: "",
                        trackIds = ids,
                        coverUrl = resolveKamweflexUrl(d.getString("coverUrl")),
                        updatedAtMs = safeTimestampMs(d, "updatedAt", 0L)
                    )
                }.sortedByDescending { it.updatedAtMs }
            }

        userRegistrations += db.collection("users").document(uid)
            .collection("streamCharges")
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                val map = mutableMapOf<String, StreamChargeState>()
                snap.documents.forEach { d ->
                    map[d.id] = StreamChargeState(
                        trackId = d.id,
                        highestMilestonePaid = (d.getLong("highestMilestonePaid") ?: 0L).toInt(),
                        paidCoinsTotal = d.getDouble("totalCoinsPaid") ?: 0.0
                    )
                }
                _streamCharges.value = map
            }

        userRegistrations += db.collection("tracks")
            .whereEqualTo("uploaderId", uid)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                ownTracksCache.clear()
                val gen = ++ownTracksGeneration
                snap.documents.forEach { d ->
                    parseTrack(d)?.let { cacheTrackWithBucketMedia(it, ownTracksCache) { ownTracksGeneration == gen } }
                }
                rebuildMergedTracks()
            }

        userRegistrations += db.collection("transactions")
            .whereEqualTo("userId", uid)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                if (activeAdminUid == null) {
                    _transactions.value = snap.documents.mapNotNull { parseTransaction(it) }
                        .sortedByDescending { it.createdAtMs }
                }
            }

        userRegistrations += db.collection("userFollows")
            .whereEqualTo("followerId", uid)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                _followedArtistIds.value = snap.documents.mapNotNull {
                    it.getString("followingId") ?: it.getString("artistId")
                }.toSet()
                syncLiveBattleTopics(_followedArtistIds.value)
            }

        userRegistrations += db.collection("userNotifications")
            .whereEqualTo("recipientUid", uid)
            .limit(35)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                personalNotifCache.clear()
                snap.documents.forEach { d -> parseNotification(d)?.let { personalNotifCache.add(it) } }
                mergeNotifications()
            }

        userRegistrations += db.collection("users").document(uid)
            .collection("notificationStates")
            .limit(100)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                notificationReadStateCache.clear()
                snap.documents.forEach { d ->
                    if (d.getBoolean("read") == true) {
                        notificationReadStateCache.add(d.id)
                    }
                }
                mergeNotifications()
            }

        userRegistrations += db.collection("songLyrics")
            .whereEqualTo("artistId", uid)
            .limit(80)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                ownLyricsCache.clear()
                snap.documents.forEach { d ->
                    parseSongLyrics(d)?.let { rec ->
                        if (rec.songId.isNotBlank()) ownLyricsCache[rec.songId] = rec
                    }
                }
                rebuildMergedLyrics()
            }

        userRegistrations += db.collection("distributionReleases")
            .whereEqualTo("uploaderId", uid)
            .limit(100)
            .addSnapshotListener { snap, error ->
                if (error != null || snap == null) return@addSnapshotListener
                val updated = _distributionReleases.value.toMutableMap()
                snap.documents.forEach { doc ->
                    parseDistributionDoc(doc)?.let { record -> updated[record.trackId] = record }
                }
                _distributionReleases.value = updated
            }

        userRegistrations += db.collection("mediaRepairRequests")
            .whereEqualTo("artistId", uid)
            .limit(50)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                _repairRequests.value = snap.documents.mapNotNull { d ->
                    val trId = d.getString("trackId") ?: return@mapNotNull null
                    MediaRepairRequestItem(
                        id = d.id,
                        trackId = trId,
                        trackTitle = d.getString("trackTitle") ?: "",
                        artistId = d.getString("artistId") ?: "",
                        artistName = d.getString("artistName") ?: "",
                        mediaType = d.getString("mediaType") ?: "audio",
                        status = d.getString("status") ?: "pending",
                        proposedTitle = d.getString("proposedTitle") ?: "",
                        proposedArtistName = d.getString("proposedArtistName") ?: "",
                        proposedFeaturing = d.getString("proposedFeaturing") ?: "",
                        proposedProducer = d.getString("proposedProducer") ?: "",
                        proposedAlbum = d.getString("proposedAlbum") ?: "",

                        proposedMediaUrl = d.getString("proposedMediaUrl") ?: "",

                        proposedStoragePath = d.getString("proposedStoragePath") ?: "",

                        proposedCoverUrl = d.getString("proposedCoverUrl") ?: "",

                        proposedCoverStoragePath = d.getString("proposedCoverStoragePath") ?: "",
                        proposedCanvasUrl = d.getString("proposedCanvasUrl") ?: "",
                        note = d.getString("note") ?: "",
                        chargedCoins = safeDouble(d, "chargedCoins", 0.0),
                        rejectionReason = d.getString("rejectionReason") ?: "",
                        createdAtMs = safeTimestampMs(d, "createdAt", System.currentTimeMillis())
                    )
                }.sortedByDescending { it.createdAtMs }
            }

        userRegistrations += db.collection("liveBroadcasts")
            .whereEqualTo("artistId", uid)
            .limit(40)
            .addSnapshotListener { snap, error ->
                if (error != null || snap == null) return@addSnapshotListener
                ownEndedBroadcastsCache.clear()
                snap.documents.mapNotNull { parseLiveBroadcast(it) }.forEach { b ->
                    if (b.status == "ended") {
                        ownEndedBroadcastsCache[b.id] = b
                    }
                }
                rebuildRecentLiveBroadcasts()
                scheduleBootstrapCacheSave()
            }

        if (user.email.equals(SUPER_ADMIN_EMAIL, ignoreCase = true)) {
            bindAdminListeners(uid, isSuperAdmin = true)
        }
    }

    fun updateOnlinePresence(
        clientId: String,
        visitorId: String,
        profile: UserPublicProfile?,
        activePage: String,
        track: Track?
    ) {
        val user = auth.currentUser ?: return
        val activeProfile = profile ?: return
        if (clientId.isBlank() || activeProfile.uid != user.uid) return
        val docRef = db.collection("onlinePresence").document(clientId)
        if (onlinePresenceClientId != clientId) {
            onlinePresenceReg?.remove()
            onlinePresenceClientId = clientId
            onlinePresenceReg = docRef.addSnapshotListener { doc, error ->
                if (error != null || doc == null || !doc.exists()) return@addSnapshotListener
                val command = doc.get("adminCommand") as? Map<*, *>
                val commandId = command?.get("id")?.toString().orEmpty()
                if (commandId.isBlank()) {
                    _adminPresenceCommand.value = null
                } else if (_adminPresenceCommand.value?.id != commandId) {
                    _adminPresenceCommand.value = AdminPresenceCommand(
                        id = commandId,
                        actionType = command?.get("actionType")?.toString() ?: "notify",
                        title = command?.get("title")?.toString().orEmpty(),
                        message = command?.get("message")?.toString().orEmpty(),
                        byName = command?.get("byName")?.toString() ?: "Kamweflex Admin",
                        issuedAtMs = (command?.get("issuedAtMs") as? Number)?.toLong() ?: 0L
                    )
                }
            }
        }
        scope.launch {
            runCatching {
                val nowMs = System.currentTimeMillis()
                val existing = docRef.get().await()
                if (existing.exists()) {
                    // Wait for the app to acknowledge an outstanding admin command before refreshing presence.
                    if (existing.get("adminCommand") is Map<*, *>) return@runCatching
                    docRef.update(
                        mapOf(
                            "visitorId" to visitorId,
                            "userName" to (activeProfile.effectiveName.takeIf { it.isNotBlank() } ?: user.displayName ?: "Kamweflex User").take(120),
                            "userRole" to when (activeProfile.role) {
                                "artist" -> "artist"
                                "admin", "auditor" -> "admin"
                                else -> "listener"
                            },
                            "avatarUrl" to activeProfile.resolvedAvatarUrl,
                            "activePage" to activePage.take(64),
                            "listeningTrackTitle" to track?.title.orEmpty().take(180),
                            "listeningArtistName" to track?.artistName.orEmpty().take(140),
                            "lastSeenMs" to nowMs,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                } else {
                    docRef.set(
                        mapOf(
                            "clientId" to clientId,
                            "visitorId" to visitorId,
                            "userId" to user.uid,
                            "userName" to (activeProfile.effectiveName.takeIf { it.isNotBlank() } ?: user.displayName ?: "Kamweflex User").take(120),
                            "userRole" to when (activeProfile.role) {
                                "artist" -> "artist"
                                "admin", "auditor" -> "admin"
                                else -> "listener"
                            },
                            "avatarUrl" to activeProfile.resolvedAvatarUrl,
                            "activePage" to activePage.take(64).ifBlank { "home" },
                            "inSync" to false,
                            "syncRoomId" to "",
                            "inCall" to false,
                            "callMode" to "",
                            "listeningTrackTitle" to track?.title.orEmpty().take(180),
                            "listeningArtistName" to track?.artistName.orEmpty().take(140),
                            "connectedAtMs" to nowMs,
                            "lastSeenMs" to nowMs,
                            "adminAclUids" to activeProfile.adminAclUids
                                .filter { it.matches(Regex("^[A-Za-z0-9_-]{1,128}$")) }
                                .distinct()
                                .take(20),
                            "createdAt" to FieldValue.serverTimestamp(),
                            "updatedAt" to FieldValue.serverTimestamp()
                        ),
                        SetOptions.merge()
                    ).await()
                }
            }.onFailure { error ->
                android.util.Log.w("KamweflexPresence", "Could not sync native app presence to Firestore", error)
            }
        }
    }

    fun acknowledgeAdminPresenceCommand(clientId: String, commandId: String) {
        if (clientId.isBlank() || commandId.isBlank()) return
        scope.launch {
            runCatching {
                val ref = db.collection("onlinePresence").document(clientId)
                val snap = ref.get().await()
                val command = snap.get("adminCommand") as? Map<*, *>
                if (command?.get("id")?.toString() == commandId) {
                    ref.update(
                        mapOf(
                            "adminCommand" to FieldValue.delete(),
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    ).await()
                }
                _adminPresenceCommand.value = null
            }
        }
    }

    private fun bindAdminListeners(uid: String, isSuperAdmin: Boolean) {
        if (activeAdminUid == uid) return
        activeAdminUid = uid
        adminPresenceExpiryJob?.cancel()
        adminPresenceExpiryJob = scope.launch {
            while (true) {
                delay(15_000L)
                realtimeSync.pruneStaleOnlineUsers()
            }
        }

        val onlinePresenceQuery = if (isSuperAdmin) {
            db.collection("onlinePresence").limit(200)
        } else {
            db.collection("onlinePresence").whereArrayContains("adminAclUids", uid).limit(200)
        }
        adminRegistrations += onlinePresenceQuery.addSnapshotListener { snap, _ ->
            if (snap == null) return@addSnapshotListener
            val users = snap.documents.mapNotNull { doc ->
                val userId = doc.getString("userId") ?: return@mapNotNull null
                OnlinePresenceUser(
                    clientId = doc.getString("clientId") ?: doc.id,
                    userId = userId,
                    userName = doc.getString("userName") ?: "Kamweflex User",
                    avatarUrl = resolveKamweflexUrl(doc.getString("avatarUrl")),
                    role = doc.getString("userRole") ?: "listener",
                    activePage = doc.getString("activePage") ?: "home",
                    listeningTrackTitle = doc.getString("listeningTrackTitle") ?: "",
                    listeningArtistName = doc.getString("listeningArtistName") ?: "",
                    lastSeenAtMs = (doc.get("lastSeenMs") as? Number)?.toLong() ?: 0L
                )
            }
            realtimeSync.updateOnlineUsersFromFirestore(users)
            realtimeSync.pruneStaleOnlineUsers()
        }

        val tracksQuery = if (isSuperAdmin) {
            db.collection("tracks").limit(150)
        } else {
            db.collection("tracks").whereArrayContains("adminAclUids", uid).limit(120)
        }
        val lyricsQuery = db.collection("songLyrics")
            .whereEqualTo("status", "pending_review")
            .limit(120)
        adminRegistrations += lyricsQuery.addSnapshotListener { snap, _ ->
            if (snap == null) return@addSnapshotListener
            adminLyricsCache.clear()
            snap.documents.forEach { doc ->
                parseSongLyrics(doc)?.let { record ->
                    if (record.songId.isNotBlank()) adminLyricsCache[record.songId] = record
                }
            }
            rebuildMergedLyrics()
        }

        adminRegistrations += tracksQuery
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                adminTracksCache.clear()
                val gen = ++adminTracksGeneration
                snap.documents.forEach { d ->
                    parseTrack(d)?.let { cacheTrackWithBucketMedia(it, adminTracksCache) { adminTracksGeneration == gen } }
                }
                rebuildMergedTracks()
            }

        val usersQuery = if (isSuperAdmin) {
            db.collection("users").limit(120)
        } else {
            db.collection("users").whereEqualTo("status", "active").limit(120)
        }
        adminRegistrations += usersQuery
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                _allUsers.value = snap.documents.map { parseUserPublicProfile(it, null) }
            }

        val verificationQuery = if (isSuperAdmin) {
            db.collection("verificationRequests").whereEqualTo("status", "pending").limit(120)
        } else {
            db.collection("verificationRequests").whereArrayContains("adminAclUids", uid).limit(120)
        }
        adminRegistrations += verificationQuery.addSnapshotListener { snap, _ ->
            if (snap == null) return@addSnapshotListener
            _verificationRequests.value = snap.documents.mapNotNull { d ->
                val userId = d.getString("userId") ?: return@mapNotNull null
                ArtistVerificationRequestItem(
                    id = d.getString("id") ?: d.id,
                    userId = userId,
                    stageName = d.getString("stageName") ?: "",
                    legalName = d.getString("legalName") ?: "",
                    email = d.getString("email") ?: "",
                    phone = d.getString("phone") ?: "",
                    country = d.getString("country") ?: "",
                    genre = d.getString("genre") ?: "",
                    note = d.getString("note") ?: "",
                    status = d.getString("status") ?: "pending",
                    createdAtMs = safeTimestampMs(d, "createdAt", System.currentTimeMillis())
                )
            }.filter { it.status == "pending" }.sortedByDescending { it.createdAtMs }
        }

        val repairQuery = if (isSuperAdmin) {
            db.collection("mediaRepairRequests").limit(120)
        } else {
            db.collection("mediaRepairRequests").whereArrayContains("adminAclUids", uid).limit(120)
        }
        adminRegistrations += repairQuery.addSnapshotListener { snap, _ ->
            if (snap == null) return@addSnapshotListener
            val adminItems = snap.documents.mapNotNull { d ->
                val trackId = d.getString("trackId") ?: return@mapNotNull null
                MediaRepairRequestItem(
                    id = d.id,
                    trackId = trackId,
                    trackTitle = d.getString("trackTitle") ?: "",
                    artistId = d.getString("artistId") ?: "",
                    artistName = d.getString("artistName") ?: "",
                    mediaType = d.getString("mediaType") ?: "audio",
                    status = d.getString("status") ?: "pending",
                    proposedTitle = d.getString("proposedTitle") ?: "",
                    proposedArtistName = d.getString("proposedArtistName") ?: "",
                    proposedFeaturing = d.getString("proposedFeaturing") ?: "",
                    proposedProducer = d.getString("proposedProducer") ?: "",
                    proposedAlbum = d.getString("proposedAlbum") ?: "",

                    proposedMediaUrl = d.getString("proposedMediaUrl") ?: "",

                    proposedStoragePath = d.getString("proposedStoragePath") ?: "",

                    proposedCoverUrl = d.getString("proposedCoverUrl") ?: "",

                    proposedCoverStoragePath = d.getString("proposedCoverStoragePath") ?: "",
                        proposedCanvasUrl = d.getString("proposedCanvasUrl") ?: "",
                    note = d.getString("note") ?: "",
                    chargedCoins = safeDouble(d, "chargedCoins", 0.0),
                    rejectionReason = d.getString("rejectionReason") ?: "",
                    createdAtMs = safeTimestampMs(d, "createdAt", System.currentTimeMillis())
                )
            }
            val merged = LinkedHashMap<String, MediaRepairRequestItem>()
            _repairRequests.value.forEach { merged[it.id] = it }
            adminItems.forEach { merged[it.id] = it }
            _repairRequests.value = merged.values.sortedByDescending { it.createdAtMs }
        }

        val distributionQuery = if (isSuperAdmin) {
            db.collection("distributionReleases").limit(120)
        } else {
            db.collection("distributionReleases").whereArrayContains("adminAclUids", uid).limit(120)
        }
        adminRegistrations += distributionQuery.addSnapshotListener { snap, _ ->
            if (snap == null) return@addSnapshotListener
            val updated = _distributionReleases.value.toMutableMap()
            snap.documents.forEach { doc ->
                parseDistributionDoc(doc)?.let { record -> updated[record.trackId] = record }
            }
            _distributionReleases.value = updated
        }

        val txQuery = if (isSuperAdmin) {
            db.collection("transactions").limit(120)
        } else {
            db.collection("transactions").whereArrayContains("adminAclUids", uid).limit(120)
        }
        adminRegistrations += txQuery
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                val incoming = snap.documents.mapNotNull { parseTransaction(it) }
                if (isSuperAdmin) {
                    _transactions.value = incoming.sortedByDescending { it.createdAtMs }
                } else {
                    val ownExisting = _transactions.value.filter { it.userId == uid }
                    val merged = LinkedHashMap<String, TransactionRecord>()
                    ownExisting.forEach { merged[it.id] = it }
                    incoming.forEach { merged[it.id] = it }
                    _transactions.value = merged.values.sortedByDescending { it.createdAtMs }
                }
            }
    }

    fun createInitialUserProfileIfNeeded(user: FirebaseUser, preferredRole: String = "listener") {
        scope.launch {
            try {
                val userRef = db.collection("users").document(user.uid)
                val snap = userRef.get().await()
                if (!snap.exists()) {
                    val isSuperAdmin = user.email.equals(SUPER_ADMIN_EMAIL, ignoreCase = true)
                    val safeRole = when {
                        isSuperAdmin -> "admin"
                        preferredRole == "artist" -> "artist"
                        else -> "listener"
                    }
                    val displayName = user.displayName?.takeIf { it.isNotBlank() }
                        ?: user.email?.substringBefore("@")?.takeIf { it.isNotBlank() }
                        ?: "Kamweflex Listener"
                    val profileData = hashMapOf<String, Any>(
                        "uid" to user.uid,
                        "displayName" to displayName.take(120),
                        "role" to safeRole,
                        "status" to "active",
                        "artistVerified" to isSuperAdmin,
                        "artistActivationStatus" to if (isSuperAdmin) "approved" else "none",
                        "kmCoins" to 0.0,
                        "favoritesCount" to 0L,
                        "tracksCount" to 0L,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                    user.photoUrl?.toString()?.takeIf { it.isNotBlank() }?.let {
                        profileData["avatarUrl"] = it.take(500)
                    }
                    userRef.set(profileData).await()
                }

                val privRef = userRef.collection("private").document("info")
                val privSnap = privRef.get().await()
                if (!privSnap.exists() && !user.email.isNullOrBlank()) {
                    privRef.set(
                        mapOf(
                            "uid" to user.uid,
                            "email" to user.email.orEmpty(),
                            "updatedAt" to FieldValue.serverTimestamp()
                        ),
                        SetOptions.merge()
                    ).await()
                }
            } catch (_: Throwable) {
                // Non-fatal auto-heal
            }
        }
    }

    private fun ensureUserProfileExists(user: FirebaseUser) = createInitialUserProfileIfNeeded(user)

    private suspend fun ensureAndGetProfile(user: FirebaseUser): UserPublicProfile? {
        _currentProfile.value?.let { existing ->
            if (existing.uid == user.uid) return existing
        }
        return runCatching {
            val userRef = db.collection("users").document(user.uid)
            var snap = userRef.get().await()
            if (!snap.exists()) {
                val isSuperAdmin = user.email.equals(SUPER_ADMIN_EMAIL, ignoreCase = true)
                val safeRole = if (isSuperAdmin) "admin" else "listener"
                val displayName = user.displayName?.takeIf { it.isNotBlank() }
                    ?: user.email?.substringBefore("@")?.takeIf { it.isNotBlank() }
                    ?: "Kamweflex Listener"
                val profileData = hashMapOf<String, Any>(
                    "uid" to user.uid,
                    "displayName" to displayName.take(120),
                    "role" to safeRole,
                    "status" to "active",
                    "artistVerified" to isSuperAdmin,
                    "artistActivationStatus" to if (isSuperAdmin) "approved" else "none",
                    "kmCoins" to 0.0,
                    "favoritesCount" to 0L,
                    "tracksCount" to 0L,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                user.photoUrl?.toString()?.takeIf { it.isNotBlank() }?.let {
                    profileData["avatarUrl"] = it.take(500)
                }
                userRef.set(profileData).await()
                snap = userRef.get(Source.SERVER).await()
            }
            if (snap.exists()) {
                parseUserPublicProfile(snap, user.email).also { parsed ->
                    _currentProfile.value = parsed
                }
            } else null
        }.getOrNull()
    }

    private fun registerFcmTokenForUser(uid: String) {
        runCatching {
            FirebaseMessaging.getInstance().token.addOnSuccessListener { token ->
                if (!token.isNullOrBlank()) {
                    val deviceId = "android_${android.os.Build.MODEL.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(36)}"
                    db.collection("users").document(uid)
                        .collection("devices").document(deviceId)
                        .set(
                            mapOf(
                                "deviceId" to deviceId,
                                "uid" to uid,
                                "fcmToken" to token,
                                "platform" to "android",
                                "enabled" to true,
                                "newReleases" to true,
                                "announcements" to true,
                                "messages" to true,
                                "accountUpdates" to true,
                                "updatedAt" to FieldValue.serverTimestamp()
                            ),
                            SetOptions.merge()
                        )
                }
            }
        }
    }

    suspend fun createCommunityPost(caption: String, track: Track?, postType: String): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to share an update."))
        val cleanCaption = caption.trim().take(600)
        if (cleanCaption.isBlank()) {
            return Result.failure(IllegalArgumentException("Write a short update before publishing."))
        }
        val cleanType = postType.takeIf { it in listOf("artist_update", "release_story", "community_post") }
            ?: return Result.failure(IllegalArgumentException("Choose a valid community post type."))
        if (cleanType == "release_story" && (track == null || track.id.isBlank() || track.status != "approved")) {
            return Result.failure(IllegalArgumentException("Choose an approved release for your release story."))
        }
        if (track != null && track.status != "approved") {
            return Result.failure(IllegalArgumentException("Only approved releases can be shared."))
        }
        return try {
            val profile = ensureAndGetProfile(user)
                ?: return Result.failure(IllegalStateException("Your profile is still loading. Try again."))
            if (profile.status != "active") {
                return Result.failure(IllegalStateException("Your account cannot publish community updates."))
            }
            val postRef = db.collection("socialPosts").document()
            val post = hashMapOf<String, Any>(
                "id" to postRef.id,
                "authorId" to user.uid,
                "authorName" to profile.effectiveName.take(120),
                "authorRole" to (profile.role.takeIf { it in listOf("listener", "artist", "admin") } ?: "listener"),
                "authorVerified" to profile.artistVerified,
                "postType" to cleanType,
                "caption" to cleanCaption,
                "likesCount" to 0L,
                "commentsCount" to 0L,
                "status" to "active",
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            profile.resolvedAvatarUrl.takeIf { it.isNotBlank() }?.let { post["authorAvatarUrl"] = it.take(5000) }
            track?.let { selected ->
                post["trackId"] = selected.id
                post["trackTitle"] = selected.title.take(240)
                post["trackArtist"] = selected.artistDisplay.take(180)
                post["trackGenre"] = selected.genre.take(80)
                post["trackMediaType"] = if (selected.isVideo) "video" else "audio"
                selected.resolvedCoverUrl.takeIf { it.isNotBlank() }?.let { post["trackCoverUrl"] = it.take(5000) }
            }
            postRef.set(post).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun toggleCommunityPostLike(postId: String): Result<Boolean> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to react to community posts."))
        return try {
            val profile = ensureAndGetProfile(user)
                ?: return Result.failure(IllegalStateException("Your profile is still loading."))
            if (profile.status != "active") {
                return Result.failure(IllegalStateException("Your account cannot react to community posts."))
            }
            val postRef = db.collection("socialPosts").document(postId)
            val likeRef = postRef.collection("likes").document(user.uid)
            val liked = db.runTransaction { transaction ->
                val postSnap = transaction.get(postRef)
                val likeSnap = transaction.get(likeRef)
                if (!postSnap.exists() || postSnap.getString("status") != "active") {
                    throw IllegalStateException("This community post is no longer available.")
                }
                val currentCount = (postSnap.getLong("likesCount") ?: 0L).coerceAtLeast(0L)
                if (likeSnap.exists()) {
                    transaction.delete(likeRef)
                    transaction.update(
                        postRef,
                        mapOf(
                            "likesCount" to (currentCount - 1L).coerceAtLeast(0L),
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    )
                    false
                } else {
                    transaction.set(
                        likeRef,
                        mapOf(
                            "postId" to postId,
                            "userId" to user.uid,
                            "userName" to profile.effectiveName.take(120).ifBlank { "Kamweflex Listener" },
                            "reaction" to "heart",
                            "status" to "active",
                            "createdAt" to FieldValue.serverTimestamp()
                        )
                    )
                    transaction.update(
                        postRef,
                        mapOf(
                            "likesCount" to (currentCount + 1L),
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    )
                    true
                }
            }.await()
            Result.success(liked)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun hasLikedCommunityPost(postId: String): Result<Boolean> {
        val user = auth.currentUser ?: return Result.success(false)
        if (postId.isBlank()) return Result.success(false)
        return try {
            val likeSnap = db.collection("socialPosts").document(postId)
                .collection("likes").document(user.uid).get().await()
            Result.success(likeSnap.exists() && likeSnap.getString("status") == "active")
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun fetchCommunityPostComments(postId: String): Result<List<SocialPostCommentItem>> {
        if (postId.isBlank()) return Result.failure(IllegalArgumentException("Community post is unavailable."))
        return try {
            val snapshot = db.collection("socialPosts").document(postId)
                .collection("comments")
                .whereEqualTo("status", "active")
                .orderBy("createdAt", Query.Direction.DESCENDING)
                .limit(30)
                .get().await()
            val comments = snapshot.documents.mapNotNull { doc ->
                if (doc.getString("status")?.let { it != "active" } == true) return@mapNotNull null
                val body = doc.getString("body")?.trim().orEmpty()
                if (body.isBlank()) return@mapNotNull null
                SocialPostCommentItem(
                    id = doc.id,
                    authorId = doc.getString("authorId") ?: "",
                    authorName = doc.getString("authorName") ?: "Kamweflex Listener",
                    authorRole = doc.getString("authorRole") ?: "listener",
                    body = body,
                    createdAtMs = safeTimestampMs(doc, "createdAt", 0L)
                )
            }
            Result.success(comments)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun addCommunityPostComment(postId: String, body: String): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to comment."))
        val cleanBody = body.trim().take(500)
        if (cleanBody.isBlank()) return Result.failure(IllegalArgumentException("Write a comment first."))
        return try {
            val profile = ensureAndGetProfile(user)
                ?: return Result.failure(IllegalStateException("Your profile is still loading."))
            if (profile.status != "active") {
                return Result.failure(IllegalStateException("Your account cannot comment on community posts."))
            }
            val postRef = db.collection("socialPosts").document(postId)
            val commentRef = postRef.collection("comments").document()
            val comment = mutableMapOf<String, Any>(
                "id" to commentRef.id,
                "postId" to postId,
                "authorId" to user.uid,
                "authorName" to profile.effectiveName.take(120).ifBlank { "Kamweflex Listener" },
                "authorRole" to (profile.role.takeIf { it in listOf("listener", "artist", "admin") } ?: "listener"),
                "body" to cleanBody,
                "status" to "active",
                "createdAt" to FieldValue.serverTimestamp()
            )
            profile.resolvedAvatarUrl.takeIf { it.isNotBlank() }?.let { comment["authorAvatarUrl"] = it.take(5000) }
            db.runBatch { batch ->
                batch.set(commentRef, comment)
                batch.update(
                    postRef,
                    mapOf(
                        "commentsCount" to FieldValue.increment(1L),
                        "lastCommentId" to commentRef.id,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }.await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun toggleFavorite(trackId: String): Boolean {
        val uid = auth.currentUser?.uid ?: return false
        val ref = db.collection("users").document(uid).collection("favorites").document(trackId)
        return try {
            val currentlyFav = _favoriteIds.value.contains(trackId)
            if (currentlyFav) {
                ref.delete().await()
            } else {
                ref.set(
                    mapOf(
                        "uid" to uid,
                        "trackId" to trackId,
                        "createdAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            true
        } catch (_: Throwable) {
            false
        }
    }

    suspend fun createPlaylist(name: String, initialTrackId: String? = null): Boolean {
        val uid = auth.currentUser?.uid ?: return false
        val clean = name.trim().take(120)
        if (clean.isEmpty()) return false
        val plId = "pl_${System.currentTimeMillis()}"
        return try {
            db.collection("users").document(uid).collection("playlists").document(plId)
                .set(
                    mapOf(
                        "id" to plId,
                        "uid" to uid,
                        "name" to clean,
                        "trackIds" to if (!initialTrackId.isNullOrBlank()) listOf(initialTrackId) else emptyList<String>(),
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            true
        } catch (_: Throwable) {
            false
        }
    }

    suspend fun toggleTrackInPlaylist(playlistId: String, trackId: String): Boolean {
        val uid = auth.currentUser?.uid ?: return false
        val pl = _playlists.value.firstOrNull { it.id == playlistId } ?: return false
        val updatedIds = if (pl.trackIds.contains(trackId)) {
            pl.trackIds.filterNot { it == trackId }
        } else {
            (pl.trackIds + trackId).take(100)
        }
        return try {
            db.collection("users").document(uid).collection("playlists").document(playlistId)
                .update(
                    mapOf(
                        "trackIds" to updatedIds,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            true
        } catch (_: Throwable) {
            false
        }
    }

    suspend fun deletePlaylist(playlistId: String): Boolean {
        val uid = auth.currentUser?.uid ?: return false
        return try {
            db.collection("users").document(uid).collection("playlists").document(playlistId).delete().await()
            true
        } catch (_: Throwable) {
            false
        }
    }

    private fun syncLiveBattleTopics(followedIds: Set<String>) {
        scope.launch {
            liveBattleTopicSyncMutex.withLock {
                val wanted = followedIds
                    .filter { it.isNotBlank() && it.matches(Regex("[a-zA-Z0-9_-]{1,128}")) }
                    .map { "live_battle_$it" }
                    .toSet()
                val messaging = FirebaseMessaging.getInstance()
                (subscribedLiveBattleTopics - wanted).toList().forEach { topic ->
                    runCatching { messaging.unsubscribeFromTopic(topic).await() }
                        .onSuccess { subscribedLiveBattleTopics.remove(topic) }
                }
                (wanted - subscribedLiveBattleTopics).forEach { topic ->
                    runCatching {
                        messaging.subscribeToTopic(topic).await()
                        subscribedLiveBattleTopics.add(topic)
                    }
                }
            }
        }
    }

    suspend fun fetchFollowedProfilesForPrivateLive(): List<UserPublicProfile> {
        val uid = auth.currentUser?.uid ?: return emptyList()
        return try {
            val followedIds = db.collection("userFollows")
                .whereEqualTo("followerId", uid)
                .get()
                .await()
                .documents
                .mapNotNull { it.getString("followingId") ?: it.getString("artistId") }
                .filter { it.isNotBlank() && it != uid }
                .distinct()
                .take(80)
            followedIds.mapNotNull { followedUid ->
                runCatching {
                    val doc = db.collection("users").document(followedUid).get().await()
                    if (!doc.exists() || doc.getString("status") != "active") null
                    else parseUserPublicProfile(doc, null)
                }.getOrNull()
            }.sortedBy { it.effectiveName.lowercase() }
        } catch (_: Throwable) {
            emptyList()
        }
    }

    suspend fun toggleFollowArtist(artistId: String, artistName: String): Boolean {
        val uid = auth.currentUser?.uid ?: return false
        if (artistId.isBlank() || artistId == uid) return false
        val docId = "${uid}_${artistId}"
        val ref = db.collection("userFollows").document(docId)
        return try {
            if (_followedArtistIds.value.contains(artistId)) {
                ref.delete().await()
            } else {
                val cleanTargetName = artistName.trim().ifBlank { "Kamweflex Artist" }.take(120)
                val followerName = (_currentProfile.value?.effectiveName ?: "Listener").trim().ifBlank { "Listener" }.take(120)
                ref.set(
                    mapOf(
                        "id" to docId,
                        "followerId" to uid,
                        "followerName" to followerName,
                        "followingId" to artistId,
                        "followingName" to cleanTargetName,
                        "status" to "active",
                        "createdAt" to FieldValue.serverTimestamp()
                    )
                ).await()
                // Fire a single admin milestone alert when a creator reaches 10,000
                // active followers. The deterministic alert ID prevents duplicates.
                runCatching { createFollowerMilestoneAlertIfReached(artistId, cleanTargetName) }
            }
            true
        } catch (_: Throwable) {
            false
        }
    }

    private suspend fun createFollowerMilestoneAlertIfReached(artistId: String, artistName: String) {
        if (artistId.isBlank()) return
        val followers = db.collection("userFollows")
            .whereEqualTo("followingId", artistId)
            .get()
            .await()
            .documents
            .count { it.getString("status") == "active" }
        if (followers < 10_000) return

        val activeAdminAclUids = runCatching {
            db.collection("users").whereEqualTo("status", "active").limit(500).get().await().documents.mapNotNull { adminDoc ->
                val role = adminDoc.getString("role").orEmpty()
                val scopes = adminDoc.get("assignedAdminScopes") as? List<*>
                val adminUid = adminDoc.getString("uid") ?: adminDoc.id
                if ((role == "admin" || !scopes.isNullOrEmpty()) && adminUid.matches(Regex("^[A-Za-z0-9_-]{1,128}$"))) adminUid else null
            }
        }.getOrDefault(emptyList()).distinct().take(20)
        val alertId = "follower_10k_$artistId"
        val alertRef = db.collection("notifications").document(alertId)
        val existing = alertRef.get().await()
        if (existing.exists()) return

        val actor = auth.currentUser ?: return
        val cleanName = artistName.trim().ifBlank { "Kamweflex Creator" }.take(120)
        alertRef.set(
            mapOf(
                "id" to alertId,
                "authorId" to actor.uid,
                "type" to "account",
                "title" to "Creator reached 10K followers",
                "body" to "$cleanName has reached 10,000 active followers on Kamweflex. Admin review is required for the milestone coin gift.",
                "trackBadge" to "10K FOLLOWERS",
                "uploaderName" to cleanName,
                "targetTab" to "users",
                "timeLabel" to "Milestone",
                "read" to false,
                "adminAclUids" to activeAdminAclUids,
                "createdAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun saveProfileAndBankDetails(
        displayName: String,
        stageName: String,
        bio: String,
        country: String,
        genre: String,
        phone: String,
        bankName: String,
        accountNumber: String,
        accountName: String,
        @Suppress("UNUSED_PARAMETER") bankCode: String = ""
    ): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        return try {
            val batch = db.batch()
            val userRef = db.collection("users").document(user.uid)
            batch.update(
                userRef,
                mapOf(
                    "displayName" to displayName.trim().ifBlank { "Kamweflex User" }.take(120),
                    "stageName" to stageName.trim().take(120),
                    "bio" to bio.trim().take(1000),
                    "country" to country.trim().ifBlank { "Nigeria" }.take(80),
                    "genre" to genre.trim().ifBlank { "Afrobeats" }.take(80),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            val privRef = userRef.collection("private").document("info")
            val privPayload = mutableMapOf<String, Any>(
                "uid" to user.uid,
                "email" to (user.email ?: "user@kamweflex.com").take(200),
                "phone" to phone.trim().take(40),
                "bankName" to bankName.trim().take(120),
                "accountNumber" to accountNumber.trim().take(30),
                "accountName" to accountName.trim().take(120),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            batch.set(privRef, privPayload, SetOptions.merge())
            batch.commit().await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun saveAnnouncementBannerSettings(
        enabled: Boolean,
        text: String,
        speed: String,
        theme: String
    ): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val prof = _currentProfile.value
        val isSuper = user.email.equals(SUPER_ADMIN_EMAIL, ignoreCase = true)
        if (prof?.isPrivilegedAdmin != true && !isSuper) {
            return Result.failure(IllegalStateException("Admin privileges required."))
        }
        val cleanText = text.trim().take(500)
        val cleanSpeed = speed.trim().lowercase().takeIf { it in listOf("slow", "normal", "fast") } ?: "normal"
        val cleanTheme = theme.trim().lowercase().takeIf { it in listOf("flame", "sunset", "emerald", "midnight") } ?: "flame"

        val nextPayload = HashMap<String, Any>(cachedThemePayload)
        if (!nextPayload.containsKey("brandTitle")) nextPayload["brandTitle"] = _themeSettings.value.brandTitle
        if (!nextPayload.containsKey("primaryAccent")) nextPayload["primaryAccent"] = _themeSettings.value.primaryAccent
        if (!nextPayload.containsKey("secondaryAccent")) nextPayload["secondaryAccent"] = _themeSettings.value.secondaryAccent
        if (!nextPayload.containsKey("darkBgColor")) nextPayload["darkBgColor"] = _themeSettings.value.darkBgColor
        if (!nextPayload.containsKey("darkCardSurface")) nextPayload["darkCardSurface"] = _themeSettings.value.darkCardColor
        if (!nextPayload.containsKey("colorMode")) nextPayload["colorMode"] = _themeSettings.value.defaultThemeMode
        nextPayload["announcementEnabled"] = enabled
        nextPayload["announcementText"] = cleanText
        nextPayload["announcementSpeed"] = cleanSpeed
        nextPayload["announcementTheme"] = cleanTheme

        val docData = mapOf(
            "kind" to "theme",
            "payload" to nextPayload,
            "updatedBy" to user.uid,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        return try {
            val batch = db.batch()
            batch.set(db.collection("settings").document("global-settings"), docData)
            batch.set(db.collection("settings").document("theme"), docData)
            batch.commit().await()
            cachedThemePayload.clear()
            cachedThemePayload.putAll(nextPayload)
            _themeSettings.value = _themeSettings.value.copy(
                announcementEnabled = enabled,
                announcementText = cleanText.ifBlank { _themeSettings.value.announcementText },
                announcementSpeed = cleanSpeed,
                announcementTheme = cleanTheme
            )
            realtimeSync.emitPlatformEvent("theme_synced") {
                put("announcementEnabled", enabled)
                put("announcementText", cleanText)
                put("announcementSpeed", cleanSpeed)
                put("announcementTheme", cleanTheme)
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    private fun unwrapSettingsMap(doc: DocumentSnapshot): Map<*, *>? {
        @Suppress("UNCHECKED_CAST")
        return (doc.get("payload") as? Map<*, *>) ?: doc.data
    }

    private fun applyThemeDocumentSnapshot(doc: DocumentSnapshot?) {
        if (doc == null || !doc.exists()) return
        val map = unwrapSettingsMap(doc) ?: return
        map.forEach { (k, v) ->
            if (k is String && v != null) {
                cachedThemePayload[k] = v
            }
        }
        val customApiBase = (map["apiBaseUrl"] as? String)
            ?: (map["backendUrl"] as? String)
        val customMediaBase = (map["firebaseHostingUrl"] as? String)
            ?: (map["webAppUrl"] as? String)
        KamweflexRuntimeConfig.updateApiBaseUrl(customApiBase)
        KamweflexRuntimeConfig.updateMediaBaseUrl(customMediaBase)
        val rawPrimary = (map["primaryAccent"] as? String)?.trim().orEmpty()
        val rawDarkBg = (map["darkBgColor"] as? String)?.trim().orEmpty()
        val rawDarkCard = ((map["darkCardColor"] ?: map["darkCardSurface"]) as? String)?.trim().orEmpty()
        val rawLightBg = (map["lightBgColor"] as? String)?.trim().orEmpty()
        val isLegacyPalette = rawPrimary.lowercase() in setOf("", "#39ff00", "#39ff14", "#f59e0b") &&
            rawDarkBg.lowercase() in setOf("", "#030603", "#050505", "#09090b", "#0d0d11")
        val cur = _themeSettings.value
        val annText = (map["announcementText"] as? String)?.trim().orEmpty().ifBlank { cur.announcementText }
        val annEnabled = (map["announcementEnabled"] as? Boolean) ?: cur.announcementEnabled
        val annSpeed = (map["announcementSpeed"] as? String)?.trim()?.lowercase()
            ?.takeIf { it in listOf("slow", "normal", "fast") } ?: cur.announcementSpeed
        val annTheme = (map["announcementTheme"] as? String)?.trim()?.lowercase()
            ?.takeIf { it in listOf("flame", "sunset", "emerald", "midnight") } ?: cur.announcementTheme

        _themeSettings.value = ThemeSettings(
            brandTitle = (map["brandTitle"] as? String)?.takeIf { it.isNotBlank() } ?: cur.brandTitle,
            darkBgColor = if (isLegacyPalette || rawDarkBg.isBlank()) "#121212" else rawDarkBg,
            darkCardColor = if (isLegacyPalette || rawDarkCard.isBlank()) "#181818" else rawDarkCard,
            lightBgColor = if (isLegacyPalette || rawLightBg.isBlank()) "#F5F6F5" else rawLightBg,
            primaryAccent = if (isLegacyPalette || rawPrimary.isBlank()) "#1DB954" else rawPrimary,
            secondaryAccent = ((map["highlightAccent"] ?: map["secondaryAccent"]) as? String)?.takeIf { it.isNotBlank() } ?: "#FFD000",
            defaultThemeMode = ((map["defaultThemeMode"] ?: map["colorMode"]) as? String) ?: "dark",
            allowUserThemeToggle = (map["allowUserThemeToggle"] as? Boolean) ?: true,
            announcementText = annText,
            announcementEnabled = annEnabled,
            announcementSpeed = annSpeed,
            announcementTheme = annTheme
        )
        scheduleBootstrapCacheSave()
    }

    private fun applyMasterControlsDocumentSnapshot(doc: DocumentSnapshot?) {
        if (doc == null || !doc.exists()) return
        val map = unwrapSettingsMap(doc) ?: return
        val customApiBase = (map["apiBaseUrl"] as? String) ?: (map["backendUrl"] as? String)
        val customMediaBase = (map["firebaseHostingUrl"] as? String) ?: (map["webAppUrl"] as? String)
        KamweflexRuntimeConfig.updateApiBaseUrl(customApiBase)
        KamweflexRuntimeConfig.updateMediaBaseUrl(customMediaBase)
        val current = _masterControls.value
        _masterControls.value = MasterControls(
            maintenanceMode = map["maintenanceMode"] as? Boolean ?: current.maintenanceMode,
            allowUploads = map["allowUploads"] as? Boolean
                ?: map["allowArtistMusicUpload"] as? Boolean ?: current.allowUploads,
            allowRegistrations = map["allowRegistrations"] as? Boolean ?: current.allowRegistrations,
            allowDownloads = map["allowDownloads"] as? Boolean
                ?: map["allowFreeGuestDownload"] as? Boolean ?: current.allowDownloads,
            requireTrackApproval = map["requireTrackApproval"] as? Boolean ?: current.requireTrackApproval,
            announcementText = (map["announcementText"] as? String)?.takeIf { it.isNotBlank() } ?: current.announcementText,
            featuredBannerTitle = (map["featuredBannerTitle"] as? String)?.takeIf { it.isNotBlank() } ?: current.featuredBannerTitle
        )
        scheduleBootstrapCacheSave()
    }

    private fun applyCoinEconomyDocumentSnapshot(doc: DocumentSnapshot?) {
        if (doc == null || !doc.exists()) return
        val map = unwrapSettingsMap(doc) ?: return
        val current = _coinEconomy.value
        fun number(key: String, fallback: Double) = (map[key] as? Number)?.toDouble() ?: fallback
        _coinEconomy.value = CoinEconomySettings(
            nairaPerCoin = number("nairaPerCoin", current.nairaPerCoin),
            minimumWithdrawalCoins = number("minWithdrawalCoins", number("minimumWithdrawalCoins", current.minimumWithdrawalCoins)),
            artistSharePercent = number("artistSharePercent", current.artistSharePercent),
            adminSharePercent = number("adminSharePercent", current.adminSharePercent),
            freeStreamArtistEarnCoins = number("freeStreamArtistEarnCoins", current.freeStreamArtistEarnCoins),
            premiumStreamTotalCoins = number("premiumStreamTotalCoins", current.premiumStreamTotalCoins),
            freeVideoStreamArtistEarnCoins = number("freeVideoStreamArtistEarnCoins", current.freeVideoStreamArtistEarnCoins),
            premiumVideoStreamTotalCoins = number("premiumVideoStreamTotalCoins", current.premiumVideoStreamTotalCoins),
            minDepositCoins = number("minDepositCoins", current.minDepositCoins),
            artistActivationFeeCoins = number("artistActivationFeeCoins", current.artistActivationFeeCoins),
            paystackConfigured = map["paystackConfigured"] as? Boolean ?: current.paystackConfigured
        )
        scheduleBootstrapCacheSave()
    }

    suspend fun completeVerifiedPaystackDeposit(
        reference: String,
        coins: Double,
        amountNaira: Double,
        transactionId: String = "",
        serverBalance: Double = -1.0
    ): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val prof = ensureAndGetProfile(user) ?: return Result.failure(IllegalStateException("Profile loading. Please try again."))
        val cleanRefId = "tx_dep_${reference.replace(Regex("[^a-zA-Z0-9_-]"), "_")}".take(120)
        val resolvedTxId = transactionId.trim().takeIf { it.startsWith("tx_dep_") } ?: cleanRefId
        return try {
            val txRef = db.collection("transactions").document(resolvedTxId)
            var confirmedCompleted = serverBalance >= 0.0 && transactionId.startsWith("tx_dep_")
            for (attempt in 0 until 3) {
                val txSnap = runCatching { txRef.get(Source.SERVER).await() }
                    .getOrNull() ?: runCatching { txRef.get().await() }.getOrNull()
                if (txSnap != null && txSnap.exists() && txSnap.getString("status") == "completed") {
                    confirmedCompleted = true
                    break
                }
                if (confirmedCompleted) break
                if (attempt < 2) delay(700L)
            }
            if (!confirmedCompleted) {
                return Result.failure(
                    IllegalStateException("Payment confirmed, awaiting server wallet credit. Tap Verify again in a moment.")
                )
            }

            // Pull fresh balance directly from server; backend Worker already wrote the deposit tx & incremented kmCoins.
            val userSnap = runCatching {
                db.collection("users").document(user.uid).get(Source.SERVER).await()
            }.getOrNull()
            if (userSnap != null && userSnap.exists()) {
                _currentProfile.value = parseUserPublicProfile(userSnap, user.email)
            } else if (serverBalance >= 0.0) {
                _currentProfile.value = prof.copy(kmCoins = serverBalance)
            }
            realtimeSync.emitPlatformEvent("deposit_completed") {
                put("userId", user.uid)
                put("txId", resolvedTxId)
                put("amountNaira", maxOf(100.0, amountNaira))
                put("amountCoins", coins)
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun requestWithdrawal(
        coins: Double,
        bankName: String,
        bankCode: String,
        accountNumber: String,
        accountName: String
    ): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val prof = ensureAndGetProfile(user) ?: return Result.failure(IllegalStateException("Profile loading. Please try again."))
        val econ = _coinEconomy.value
        if (coins < econ.minimumWithdrawalCoins) {
            return Result.failure(IllegalArgumentException("Minimum withdrawal is ${econ.minimumWithdrawalCoins.toInt()} KM Coins."))
        }

        // Verify live withdrawable balance (total kmCoins minus nonWithdrawableCoins) from Firestore
        val liveSnap = runCatching { db.collection("users").document(user.uid).get().await() }.getOrNull()
        val liveKmCoins = liveSnap?.getDouble("kmCoins") ?: prof.kmCoins
        val liveNonWithdrawable = maxOf(0.0, liveSnap?.getDouble("nonWithdrawableCoins") ?: prof.nonWithdrawableCoins)
        val withdrawableCoins = maxOf(0.0, liveKmCoins - liveNonWithdrawable)
        if (coins > withdrawableCoins) {
            return Result.failure(
                IllegalArgumentException(
                    if (liveNonWithdrawable > 0.0) {
                        "Admin-gifted KM Coins cannot be withdrawn. Withdrawable balance: ${withdrawableCoins.toInt()} KM Coins."
                    } else {
                        "Insufficient withdrawable KM Coins balance (${withdrawableCoins.toInt()} available)."
                    }
                )
            )
        }

        val txId = "tx_wd_${System.currentTimeMillis()}"
        val amountNaira = maxOf(1.0, coins * econ.nairaPerCoin)
        val activeAdminAclUids = runCatching {
            db.collection("users").whereEqualTo("status", "active").limit(500).get().await().documents.mapNotNull { adminDoc ->
                val role = adminDoc.getString("role").orEmpty()
                val scopes = adminDoc.get("assignedAdminScopes") as? List<*>
                val adminUid = adminDoc.getString("uid") ?: adminDoc.id
                if ((role == "admin" || !scopes.isNullOrEmpty()) && adminUid.matches(Regex("^[A-Za-z0-9_-]{1,128}$"))) adminUid else null
            }
        }.getOrDefault(emptyList()).let { found ->
            (found + if (prof.isPrivilegedAdmin) listOf(user.uid) else emptyList()).distinct().take(20)
        }
        return try {
            // Create ONLY pending withdrawal doc; Admin review deducts kmCoins after confirmed payout.
            db.collection("transactions").document(txId).set(
                mapOf(
                    "id" to txId,
                    "userId" to user.uid,
                    "userName" to prof.effectiveName.take(120),
                    "type" to "withdrawal",
                    "amountCoins" to coins,
                    "amountNaira" to amountNaira,
                    "status" to "pending",
                    "reference" to "KFX_WD_${System.currentTimeMillis()}".take(150),
                    "bankName" to bankName.take(120),
                    "bankCode" to bankCode.take(20),
                    "accountNumber" to accountNumber.take(20),
                    "accountName" to accountName.take(140),
                    "payoutDestination" to "$bankName • $accountNumber • $accountName".take(230),
                    "adminAclUids" to activeAdminAclUids,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            realtimeSync.emitPlatformEvent("withdrawal_requested") {
                put("userId", user.uid)
                put("txId", txId)
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun rejectPendingWithdrawal(txId: String, reason: String): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val profile = ensureAndGetProfile(user) ?: return Result.failure(IllegalStateException("Admin profile is still loading."))
        if (!profile.isPrivilegedAdmin) return Result.failure(IllegalStateException("Administrator access is required."))
        val cleanReason = reason.trim().ifBlank { "Withdrawal request declined by KamweFlex Admin." }.take(580)
        return try {
            val ref = db.collection("transactions").document(txId)
            var withdrawalUserId = ""
            db.runTransaction { transaction ->
                val snap = transaction.get(ref)
                if (!snap.exists() || snap.getString("type") != "withdrawal" || snap.getString("status") != "pending") {
                    throw IllegalStateException("This withdrawal is no longer pending.")
                }
                withdrawalUserId = snap.getString("userId").orEmpty()
                transaction.update(
                    ref,
                    mapOf(
                        "status" to "rejected",
                        "rejectionReason" to cleanReason,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }.await()
            realtimeSync.emitPlatformEvent("withdrawal_reviewed") {
                put("txId", txId)
                put("userId", withdrawalUserId)
                put("status", "rejected")
                put("rejectionReason", cleanReason)
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }
    suspend fun processPremiumMilestone(track: Track, milestonePct: Int): Boolean {
        val user = auth.currentUser ?: return false
        val prof = _currentProfile.value ?: return false
        if (!track.isPremium || prof.isPrivilegedAdmin || user.uid == track.uploaderId) return true
        val prev = _streamCharges.value[track.id]
        val prevPct = prev?.highestMilestonePaid ?: 0
        if (prevPct >= milestonePct) return true

        val econ = _coinEconomy.value
        val totalTrackCoins = if (track.isVideo) econ.premiumVideoStreamTotalCoins else econ.premiumStreamTotalCoins
        val quarterCoins = totalTrackCoins / 4.0
        if (prof.kmCoins < quarterCoins) return false

        val artistCoins = quarterCoins * (econ.artistSharePercent / 100.0)
        return try {
            val batch = db.batch()
            val chargeRef = db.collection("users").document(user.uid)
                .collection("streamCharges").document(track.id)
            batch.set(
                chargeRef,
                mapOf(
                    "uid" to user.uid,
                    "trackId" to track.id,
                    "highestMilestonePaid" to milestonePct,
                    "totalCoinsPaid" to (prev?.paidCoinsTotal ?: 0.0) + quarterCoins,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            val safeTrackPart = track.id.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(8)
            val chargeTxId = "tx_st_${user.uid.take(6)}_${safeTrackPart}_$milestonePct"
            batch.set(
                db.collection("transactions").document(chargeTxId),
                mapOf(
                    "id" to chargeTxId,
                    "userId" to user.uid,
                    "userName" to prof.effectiveName.take(120),
                    "type" to "stream_charge",
                    "amountCoins" to quarterCoins,
                    "amountNaira" to (quarterCoins * econ.nairaPerCoin),
                    "status" to "completed",
                    "reference" to "MILESTONE-${milestonePct}-${track.id}",
                    "trackId" to track.id,
                    "recipientId" to track.uploaderId.ifBlank { user.uid },
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.update(
                db.collection("users").document(user.uid),
                mapOf(
                    "kmCoins" to FieldValue.increment(-quarterCoins),
                    "lastWalletTxId" to chargeTxId,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            val trackUpdate = mutableMapOf<String, Any>(
                "kmCoinsEarned" to FieldValue.increment(artistCoins),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (prevPct == 0) trackUpdate["streams"] = FieldValue.increment(1L)
            batch.update(db.collection("tracks").document(track.id), trackUpdate)

            if (track.uploaderId.isNotBlank()) {
                batch.update(
                    db.collection("users").document(track.uploaderId),
                    mapOf(
                        "kmCoins" to FieldValue.increment(artistCoins),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }
            batch.commit().await()
            true
        } catch (_: Throwable) {
            false
        }
    }

    suspend fun creditFreeStream(track: Track) {
        auth.currentUser ?: return
        try {
            db.collection("tracks").document(track.id)
                .update(
                    mapOf(
                        "streams" to FieldValue.increment(1L),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
        } catch (_: Throwable) {
            // Non-fatal
        }
    }

    suspend fun incrementTrackDownload(trackId: String) {
        auth.currentUser ?: return
        runCatching {
            db.collection("tracks").document(trackId)
                .update(
                    mapOf(
                        "downloads" to FieldValue.increment(1L),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
        }
    }

    fun observeBroadcastComments(broadcastId: String) {
        liveRoomCommentsReg?.remove()
        if (broadcastId.isBlank()) {
            _activeBroadcastComments.value = emptyList()
            return
        }
        liveRoomCommentsReg = db.collection("liveBroadcasts")
            .document(broadcastId)
            .collection("comments")
            .orderBy("createdAtMs", Query.Direction.DESCENDING)
            .addSnapshotListener { snap, error ->
                if (error != null || snap == null) return@addSnapshotListener
                _activeBroadcastComments.value = snap.documents.mapNotNull { d ->
                    if (d.getBoolean("hiddenByHost") == true) return@mapNotNull null
                    val rawKind = d.getString("kind") ?: "chat"
                    val normalizedType = if (rawKind == "comment") "chat" else rawKind
                    LiveBroadcastComment(
                        id = d.id,
                        broadcastId = broadcastId,
                        userId = d.getString("senderId") ?: "",
                        userName = d.getString("senderName") ?: "Listener",
                        avatarUrl = resolveKamweflexUrl(d.getString("senderAvatarUrl")),
                        role = d.getString("senderRole") ?: "listener",
                        type = normalizedType,
                        text = d.getString("body") ?: "",
                        giftId = d.getString("giftId") ?: "",
                        giftName = d.getString("giftName") ?: "",
                        giftIcon = d.getString("giftEmoji") ?: "",
                        giftCoins = d.getDouble("giftCoins") ?: 0.0,
                         recipientNetCoins = d.getDouble("recipientNetCoins") ?: d.getDouble("giftCoins") ?: 0.0,
                        recipientUid = d.getString("recipientUid") ?: "",
                        recipientName = d.getString("recipientName") ?: "",
                        pinned = d.getBoolean("isPinned") ?: false,
                        createdAtMs = d.getLong("createdAtMs") ?: 0L
                    )
                }.sortedBy { it.createdAtMs }
            }
    }

    fun observeBroadcastViewers(broadcastId: String) {
        liveRoomViewersReg?.remove()
        if (broadcastId.isBlank()) {
            _activeBroadcastViewers.value = emptyList()
            return
        }
        liveRoomViewersReg = db.collection("liveBroadcasts")
            .document(broadcastId)
            .collection("viewers")
            .limit(500)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    KamweflexLogger.warn("Live viewer presence listener failed.", error)
                    return@addSnapshotListener
                }
                if (snap == null) return@addSnapshotListener
                val cutoff = System.currentTimeMillis() - LIVE_VIEWER_STALE_MS
                _activeBroadcastViewers.value = snap.documents.mapNotNull { d ->
                    val uid = d.getString("uid") ?: d.id
                    val lastSeen = d.getLong("lastSeenMs") ?: d.getLong("joinedAtMs") ?: 0L
                    if (lastSeen in 1L until cutoff) return@mapNotNull null
                    LiveBroadcastViewer(
                        uid = uid,
                        broadcastId = broadcastId,
                        displayName = d.getString("displayName") ?: "Listener",
                        avatarUrl = resolveKamweflexUrl(d.getString("avatarUrl")),
                        role = d.getString("role") ?: "listener",
                        joinedAtMs = d.getLong("joinedAtMs") ?: lastSeen,
                        lastSeenMs = lastSeen
                    )
                }.sortedByDescending { it.joinedAtMs }
            }
    }

    fun observeBroadcastTapEvents(broadcastId: String) {
        liveRoomTapEventsReg?.remove()
        liveTapExpiryJob?.cancel()
        liveTapExpiryJob = null
        _activeBroadcastTapNames.value = emptyList()
        if (broadcastId.isBlank()) return

        var latestTapEvents: List<Pair<Long, String>> = emptyList()
        liveRoomTapEventsReg = db.collection("liveBroadcasts")
            .document(broadcastId)
            .collection("tapEvents")
            .orderBy("createdAtMs", Query.Direction.DESCENDING)
            .limit(30)
            .addSnapshotListener { snap, error ->
                if (error != null || snap == null) return@addSnapshotListener
                latestTapEvents = snap.documents.mapNotNull { doc ->
                    val timestamp = doc.getLong("createdAtMs") ?: return@mapNotNull null
                    val name = doc.getString("displayName")?.trim()?.takeIf(String::isNotBlank)
                        ?: return@mapNotNull null
                    val tapCount = (doc.getLong("tapCount") ?: 1L).coerceAtLeast(1L)
                    timestamp to "$name ($tapCount likes)"
                }
                fun publishRecentTapNames() {
                    val nowMs = System.currentTimeMillis()
                    val cutoff = nowMs - 5_000L
                    _activeBroadcastTapNames.value = latestTapEvents
                        .filter { it.first in cutoff..nowMs }
                        .map { it.second }
                        .distinct()
                        .take(8)
                }
                publishRecentTapNames()
                liveTapExpiryJob?.cancel()
                liveTapExpiryJob = scope.launch {
                    while (latestTapEvents.any {
                        val nowMs = System.currentTimeMillis()
                        nowMs >= it.first && nowMs - it.first < 5_000L
                    }) {
                        delay(1_000L)
                        publishRecentTapNames()
                    }
                    _activeBroadcastTapNames.value = emptyList()
                }
            }
    }

    fun observeBroadcastGuests(broadcastId: String) {
        liveRoomGuestsReg?.remove()
        if (broadcastId.isBlank()) {
            _activeBroadcastGuests.value = emptyList()
            return
        }
        liveRoomGuestsReg = db.collection("liveBroadcasts")
            .document(broadcastId)
            .collection("guests")
            .limit(500)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                _activeBroadcastGuests.value = snap.documents.mapNotNull { d ->
                    val status = d.getString("status") ?: return@mapNotNull null
                    if (status == "left" || status == "removed") return@mapNotNull null
                    LiveStageGuest(
                        uid = d.getString("uid") ?: d.id,
                        broadcastId = broadcastId,
                        displayName = d.getString("displayName") ?: "Guest",
                        avatarUrl = resolveKamweflexUrl(d.getString("avatarUrl")),
                        role = d.getString("role") ?: "listener",
                        status = status,
                        seatIndex = safeLong(d, "seatIndex", 1L).toInt().coerceAtLeast(0),
                        cameraEnabled = d.getBoolean("cameraEnabled") ?: true,
                        micMuted = d.getBoolean("micMuted") ?: false,
                        cheersCount = safeLong(d, "cheersCount", 0L),
                        joinedAtMs = safeLong(d, "joinedAtMs", 0L)
                    )
                }.sortedWith(compareBy<LiveStageGuest> { it.seatIndex }.thenBy { it.joinedAtMs })
            }
    }

    fun observeBroadcastChallenges(broadcastId: String) {
        liveRoomChallengesReg?.remove()
        if (broadcastId.isBlank()) {
            _activeBroadcastChallenges.value = emptyList()
            return
        }
        liveRoomChallengesReg = db.collection("liveBroadcasts")
            .document(broadcastId)
            .collection("challenges")
            .limit(20)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                _activeBroadcastChallenges.value = snap.documents.mapNotNull { d ->
                    val title = d.getString("title") ?: return@mapNotNull null
                    @Suppress("UNCHECKED_CAST")
                    val uids = (d.get("contestantUids") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
                    @Suppress("UNCHECKED_CAST")
                    val names = (d.get("contestantNames") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
                    @Suppress("UNCHECKED_CAST")
                    val rawVotes = (d.get("contestantVotes") as? Map<*, *>)
                        ?.mapNotNull { (k, v) ->
                            val ks = k?.toString()?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
                            val vi = (v as? Number)?.toInt() ?: 0
                            ks to vi
                        }?.toMap() ?: emptyMap()
                    LiveMusicChallenge(
                        id = d.id,
                        broadcastId = broadcastId,
                        creatorId = d.getString("creatorId") ?: "",
                        creatorName = d.getString("creatorName") ?: "",
                        title = title,
                        category = d.getString("category") ?: "Freestyle",
                        status = d.getString("status") ?: "active",
                        giftId = d.getString("giftId") ?: "",
                        giftName = d.getString("giftName") ?: "",
                        giftEmoji = d.getString("giftEmoji") ?: "🎁",
                        prizeCoins = safeDouble(d, "prizeCoins", 0.0),
                        contestantUids = uids,
                        contestantNames = names,
                        contestantVotes = rawVotes,
                        contestantLikes = (d.get("contestantLikes") as? Map<*, *>)?.mapNotNull { (key, value) ->
                            val uid = key?.toString() ?: return@mapNotNull null
                            uid to ((value as? Number)?.toInt() ?: 0)
                        }?.toMap() ?: emptyMap(),
                        winnerUid = d.getString("winnerUid") ?: "",
                        winnerName = d.getString("winnerName") ?: "",
                        winnerUids = (d.get("winnerUids") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList(),
                        winnerShares = (d.get("winnerShares") as? Map<*, *>)?.mapNotNull { (key, value) ->
                            val uid = key?.toString() ?: return@mapNotNull null
                            uid to ((value as? Number)?.toDouble() ?: 0.0)
                        }?.toMap() ?: emptyMap(),
                        payoutTotalCoins = safeDouble(d, "payoutTotalCoins", 0.0),
                        createdAtMs = safeLong(d, "createdAtMs", 0L),
                        completedAtMs = safeLong(d, "completedAtMs", 0L),
                        durationSeconds = safeLong(d, "durationSeconds", 180L).toInt().coerceIn(30, 3600),
                        endsAtMs = safeLong(d, "endsAtMs", 0L)
                    )
                }.sortedByDescending { it.createdAtMs }
            }
    }

    fun observeBroadcastSongRequests(broadcastId: String) {
        liveRoomSongRequestsReg?.remove()
        if (broadcastId.isBlank()) {
            _activeBroadcastSongRequests.value = emptyList()
            return
        }
        liveRoomSongRequestsReg = db.collection("liveBroadcasts")
            .document(broadcastId)
            .collection("songRequests")
            .limit(40)
            .addSnapshotListener { snap, _ ->
                if (snap == null) return@addSnapshotListener
                _activeBroadcastSongRequests.value = snap.documents.mapNotNull { d ->
                    val trackTitle = d.getString("trackTitle") ?: return@mapNotNull null
                    LiveSongRequest(
                        id = d.id,
                        broadcastId = broadcastId,
                        requesterUid = d.getString("requesterUid") ?: "",
                        requesterName = d.getString("requesterName") ?: "Fan",
                        trackId = d.getString("trackId") ?: "",
                        trackTitle = trackTitle,
                        artistName = d.getString("artistName") ?: "",
                        status = d.getString("status") ?: "pending",
                        createdAtMs = safeLong(d, "createdAtMs", 0L)
                    )
                }.sortedByDescending { it.createdAtMs }
            }
    }

    suspend fun joinLiveViewer(broadcastId: String, joinedAtMs: Long) {
        val user = auth.currentUser ?: return
        val prof = _currentProfile.value ?: return
        val nowMs = System.currentTimeMillis()
        val safeRole = prof.role.takeIf { it in listOf("listener", "artist", "admin") } ?: "listener"
        val payload = mutableMapOf<String, Any>(
            "uid" to user.uid,
            "broadcastId" to broadcastId,
            "displayName" to prof.effectiveName.ifBlank { "Kamweflex Listener" }.take(120),
            "role" to safeRole,
            "joinedAtMs" to minOf(joinedAtMs, nowMs),
            "lastSeenMs" to maxOf(joinedAtMs, nowMs),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (prof.avatarUrl.isNotBlank()) {
            payload["avatarUrl"] = prof.avatarUrl.take(500)
        }
        try {
            db.collection("liveBroadcasts").document(broadcastId)
                .collection("viewers").document(user.uid)
                .set(payload, SetOptions.merge())
                .await()
        } catch (error: Exception) {
            // Keep presence failures visible in diagnostics; do not interrupt the live room.
            KamweflexLogger.warn("Live viewer presence write failed.", error)
        }
    }

    suspend fun leaveLiveViewer(broadcastId: String) {
        val user = auth.currentUser ?: return
        runCatching {
            db.collection("liveBroadcasts").document(broadcastId)
                .collection("viewers").document(user.uid)
                .delete()
                .await()
        }
    }

    suspend fun respondToPrivateLiveInvitation(broadcastId: String, accept: Boolean): Result<LiveBroadcastSession?> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to respond to this invitation."))
        if (broadcastId.isBlank()) return Result.failure(IllegalArgumentException("Invitation is invalid."))
        return try {
            val broadcastRef = db.collection("liveBroadcasts").document(broadcastId)
            val inviteRef = broadcastRef.collection("invites").document(user.uid)
            val invite = inviteRef.get().await()
            if (!invite.exists() || invite.getString("inviteeUid") != user.uid || invite.getString("status") != "pending") {
                throw IllegalStateException("This invitation is no longer available.")
            }
            inviteRef.update(
                mapOf(
                    "status" to if (accept) "accepted" else "declined",
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            if (!accept) {
                Result.success(null)
            } else {
                val broadcastDoc = broadcastRef.get().await()
                val session = parseLiveBroadcast(broadcastDoc)
                    ?: throw IllegalStateException("This private Live Room has ended or is unavailable.")
                if (session.visibility != "private" || session.status != "live") {
                    throw IllegalStateException("This private Live Room is no longer live.")
                }
                _liveBroadcasts.value = listOf(session) + _liveBroadcasts.value.filterNot { it.id == session.id }
                Result.success(session)
            }
        } catch (error: Throwable) {
            Result.failure(error)
        }
    }

    suspend fun startNativeLiveBroadcast(
        title: String,
        category: String,
        description: String,
        mode: String,
        cameraFacing: String = "front",
        isPrivate: Boolean = false,
        inviteeUids: List<String> = emptyList()
    ): Result<LiveBroadcastSession> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to go live."))
        val prof = _currentProfile.value ?: return Result.failure(IllegalStateException("Profile loading."))
        if (prof.status != "active") {
            return Result.failure(IllegalStateException("Your account is currently suspended."))
        }
        if (!prof.isPrivilegedAdmin && prof.role != "artist") {
            return Result.failure(IllegalStateException("Artist or Admin account required to start a Live TV stage."))
        }
        val cleanInviteeUids = inviteeUids.filter { it.isNotBlank() && it != user.uid }.distinct().take(30)
        if (isPrivate && cleanInviteeUids.isEmpty()) {
            return Result.failure(IllegalArgumentException("Choose at least one person to invite to a private room."))
        }
        val nowMs = System.currentTimeMillis()
        val broadcastId = "live_${nowMs}_${user.uid.take(6)}"
        val roomId = "room_${nowMs}_${user.uid.take(6)}"
        val cleanTitle = title.trim().ifBlank { "${prof.effectiveName} Live Showcase" }.take(140)
        val cleanCategory = category.trim().ifBlank { "Music Showcase" }
        val cleanDesc = description.trim().take(500)
        val hasVideo = !mode.equals("audio", ignoreCase = true)
        val safeFacing = if (cameraFacing == "back") "back" else "front"
        val payload = mutableMapOf<String, Any>(
            "id" to broadcastId,
            "roomId" to roomId,
            "artistId" to user.uid,
            "artistName" to prof.effectiveName.ifBlank { "Kamweflex Artist" }.take(120),
            "title" to cleanTitle,
            "category" to cleanCategory,
            "description" to cleanDesc,
            "status" to "live",
            "visibility" to if (isPrivate) "private" else "public",
            "viewerCount" to 1,
            "peakViewerCount" to 1,
            "totalGiftsCoins" to 0.0,
            "platformCommissionCoins" to 0.0,
            "creatorEarnedCoins" to 0.0,
            "giftsCount" to 0,
            "totalLikes" to 0,
            "hasVideo" to hasVideo,
            "hasAudio" to true,
            "cameraFacing" to safeFacing,
            "maxStageGuests" to 1000,
            "startedAtMs" to nowMs,
            "lastHeartbeatMs" to nowMs,
            "mutedUserIds" to emptyList<String>(),
            "blockedUserIds" to emptyList<String>(),
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (prof.avatarUrl.isNotBlank()) {
            payload["artistAvatarUrl"] = prof.avatarUrl.take(500)
        }
        return try {
            val broadcastRef = db.collection("liveBroadcasts").document(broadcastId)
            broadcastRef.set(payload).await()
            if (isPrivate) {
                try {
                    val inviteBatch = db.batch()
                    cleanInviteeUids.forEach { inviteeUid ->
                        val inviteRef = broadcastRef.collection("invites").document(inviteeUid)
                        inviteBatch.set(inviteRef, mapOf(
                            "id" to inviteeUid,
                            "broadcastId" to broadcastId,
                            "hostUid" to user.uid,
                            "inviteeUid" to inviteeUid,
                            "status" to "pending",
                            "createdAt" to FieldValue.serverTimestamp(),
                            "updatedAt" to FieldValue.serverTimestamp()
                        ))
                        val notificationId = "live_invite_${broadcastId}_${inviteeUid}"
                        inviteBatch.set(db.collection("userNotifications").document(notificationId), mapOf(
                            "id" to notificationId,
                            "recipientUid" to inviteeUid,
                            "category" to "account_update",
                            "title" to "Private Live invitation",
                            "body" to "${prof.effectiveName.ifBlank { "A Kamweflex host" }} invited you to a private live room: ${cleanTitle}",
                            "deepLinkPage" to "live_invite",
                            "relatedTrackId" to broadcastId,
                            "dedupeKey" to notificationId,
                            "senderUid" to user.uid,
                            "senderName" to prof.effectiveName.ifBlank { "Kamweflex Host" }.take(120),
                            "read" to false,
                            "createdAt" to FieldValue.serverTimestamp()
                        ))
                    }
                    inviteBatch.commit().await()
                } catch (inviteError: Throwable) {
                    runCatching { broadcastRef.delete().await() }
                    throw inviteError
                }
            }
            val session = LiveBroadcastSession(
                id = broadcastId,
                roomId = roomId,
                artistId = user.uid,
                artistName = prof.effectiveName,
                artistAvatarUrl = prof.resolvedAvatarUrl,
                artistVerified = prof.artistVerified,
                title = cleanTitle,
                description = cleanDesc,
                genre = cleanCategory,
                category = cleanCategory,
                mode = if (hasVideo) "video" else "audio",
                status = "live",
                visibility = if (isPrivate) "private" else "public",
                viewerCount = 1,
                totalLikes = 0,
                totalGiftsCoins = 0.0,
                thumbnailUrl = prof.resolvedAvatarUrl,
                startedAtMs = nowMs,
                lastHeartbeatMs = nowMs,
                peakViewerCount = 1,
                isLiveNow = true,
                cameraFacing = safeFacing,
                maxStageGuests = 1000
            )
            _liveBroadcasts.value = (listOf(session) + _liveBroadcasts.value.filterNot { it.id == broadcastId })
            Result.success(session)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun sendLiveHeartbeat(broadcastId: String, activeViewerCount: Int? = null) {
        if (broadcastId.isBlank() || auth.currentUser == null) return
        val updates = mutableMapOf<String, Any>(
            "lastHeartbeatMs" to System.currentTimeMillis(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (activeViewerCount != null && activeViewerCount >= 0) {
            updates["viewerCount"] = activeViewerCount
        }
        runCatching {
            db.collection("liveBroadcasts").document(broadcastId).update(updates).await()
        }
    }

    suspend fun endNativeLiveBroadcast(broadcastId: String, reason: String = "host_ended"): Result<Unit> {
        if (broadcastId.isBlank() || auth.currentUser == null) {
            return Result.failure(IllegalStateException("No active broadcast."))
        }
        val nowMs = System.currentTimeMillis()
        val existingRoom = _liveBroadcasts.value.firstOrNull { it.id == broadcastId }
        val startedMs = existingRoom?.startedAtMs?.takeIf { it > 0L } ?: nowMs
        val durationSec = ((nowMs - startedMs) / 1000L).coerceAtLeast(0L)
        val commentsCount = maxOf(
            existingRoom?.commentsCount ?: 0L,
            _activeBroadcastComments.value.count { it.broadcastId == broadcastId || it.broadcastId.isBlank() }.toLong()
        )
        val challengesCount = maxOf(
            existingRoom?.challengesCount ?: 0L,
            _activeBroadcastChallenges.value.count { it.broadcastId == broadcastId || it.broadcastId.isBlank() }.toLong()
        )
        val guestsCount = maxOf(
            existingRoom?.guestsCount ?: 0L,
            _activeBroadcastGuests.value.count { it.status == "on_stage" || it.status == "left" }.toLong()
        )
        val songRequestsCount = maxOf(
            existingRoom?.songRequestsCount ?: 0L,
            _activeBroadcastSongRequests.value.count { it.broadcastId == broadcastId || it.broadcastId.isBlank() }.toLong()
        )
        val peakCount = maxOf(
            existingRoom?.peakViewerCount ?: 0,
            existingRoom?.viewerCount ?: 0,
            _activeBroadcastViewers.value.size
        )
        return try {
            db.collection("liveBroadcasts").document(broadcastId).update(
                mapOf(
                    "status" to "ended",
                    "endedAtMs" to nowMs,
                    "endedReason" to reason.take(80),
                    "viewerCount" to 0,
                    "peakViewerCount" to peakCount,
                    "durationSec" to durationSec,
                    "commentsCount" to commentsCount,
                    "challengesCount" to challengesCount,
                    "guestsCount" to guestsCount,
                    "songRequestsCount" to songRequestsCount,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            // Settle escrowed recipient earnings only after Firestore confirms the
            // broadcast is ended. The Worker uses an atomic, idempotent wallet ledger.
            val settlementOk = runCatching { apiClient.settleLiveSessionEarnings(broadcastId) }.getOrDefault(false)
            if (!settlementOk) {
                android.util.Log.w("KamweflexLive", "Session ended; secure gift settlement is pending a Worker retry.")
            }
            _liveBroadcasts.value = _liveBroadcasts.value.filterNot { it.id == broadcastId }
            if (existingRoom != null) {
                val endedCopy = existingRoom.copy(
                    status = "ended",
                    endedAtMs = nowMs,
                    endedReason = reason.take(80),
                    viewerCount = 0,
                    peakViewerCount = peakCount,
                    isLiveNow = false,
                    durationSec = durationSec,
                    commentsCount = commentsCount,
                    challengesCount = challengesCount,
                    guestsCount = guestsCount,
                    songRequestsCount = songRequestsCount
                )
                globalEndedBroadcastsCache[broadcastId] = endedCopy
                if (endedCopy.artistId == auth.currentUser?.uid) {
                    ownEndedBroadcastsCache[broadcastId] = endedCopy
                }
                rebuildRecentLiveBroadcasts()
                scheduleBootstrapCacheSave()
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun fetchRecentLiveActivity(broadcast: LiveBroadcastSession): Result<LiveBroadcastActivityRecap> {
        if (broadcast.id.isBlank()) {
            return Result.failure(IllegalArgumentException("Broadcast details unavailable."))
        }
        return try {
            val docRef = db.collection("liveBroadcasts").document(broadcast.id)
            val parentSnap = runCatching { docRef.get().await() }.getOrNull()
            val resolvedBroadcast = parentSnap?.let { parseLiveBroadcast(it) } ?: broadcast

            val commentsSnap = runCatching {
                docRef.collection("comments").orderBy("createdAtMs", Query.Direction.ASCENDING).limit(120).get().await()
            }.getOrNull() ?: runCatching {
                docRef.collection("comments").limit(120).get().await()
            }.getOrNull()

            val comments = commentsSnap?.documents?.mapNotNull { d ->
                if (d.getBoolean("hiddenByHost") == true) return@mapNotNull null
                val rawKind = d.getString("kind") ?: "chat"
                val normalizedType = if (rawKind == "comment") "chat" else rawKind
                LiveBroadcastComment(
                    id = d.id,
                    broadcastId = broadcast.id,
                    userId = d.getString("senderId") ?: "",
                    userName = d.getString("senderName") ?: "Listener",
                    avatarUrl = resolveKamweflexUrl(d.getString("senderAvatarUrl")),
                    role = d.getString("senderRole") ?: "listener",
                    type = normalizedType,
                    text = d.getString("body") ?: "",
                    giftId = d.getString("giftId") ?: "",
                    giftName = d.getString("giftName") ?: "",
                    giftIcon = d.getString("giftEmoji") ?: "",
                    giftCoins = d.getDouble("giftCoins") ?: 0.0,
                         recipientNetCoins = d.getDouble("recipientNetCoins") ?: d.getDouble("giftCoins") ?: 0.0,
                    recipientUid = d.getString("recipientUid") ?: "",
                    recipientName = d.getString("recipientName") ?: "",
                    pinned = d.getBoolean("isPinned") ?: false,
                    createdAtMs = d.getLong("createdAtMs") ?: 0L
                )
            }?.sortedBy { it.createdAtMs } ?: emptyList()

            val viewersSnap = runCatching { docRef.collection("viewers").limit(100).get().await() }.getOrNull()
            val viewers = viewersSnap?.documents?.mapNotNull { d ->
                val uid = d.getString("uid") ?: d.id
                LiveBroadcastViewer(
                    uid = uid,
                    broadcastId = broadcast.id,
                    displayName = d.getString("displayName") ?: "Listener",
                    avatarUrl = resolveKamweflexUrl(d.getString("avatarUrl")),
                    role = d.getString("role") ?: "listener",
                    joinedAtMs = d.getLong("joinedAtMs") ?: 0L,
                    lastSeenMs = d.getLong("lastSeenMs") ?: 0L
                )
            }?.sortedByDescending { it.joinedAtMs } ?: emptyList()

            val guestsSnap = runCatching { docRef.collection("guests").limit(100).get().await() }.getOrNull()
            val guests = guestsSnap?.documents?.mapNotNull { d ->
                val status = d.getString("status") ?: return@mapNotNull null
                LiveStageGuest(
                    uid = d.getString("uid") ?: d.id,
                    broadcastId = broadcast.id,
                    displayName = d.getString("displayName") ?: "Guest",
                    avatarUrl = resolveKamweflexUrl(d.getString("avatarUrl")),
                    role = d.getString("role") ?: "listener",
                    status = status,
                    seatIndex = safeLong(d, "seatIndex", 1L).toInt().coerceIn(0, 1000),
                    cameraEnabled = d.getBoolean("cameraEnabled") ?: true,
                    micMuted = d.getBoolean("micMuted") ?: false,
                    cheersCount = safeLong(d, "cheersCount", 0L),
                    joinedAtMs = safeLong(d, "joinedAtMs", 0L)
                )
            }?.sortedWith(compareBy<LiveStageGuest> { it.seatIndex }.thenBy { it.joinedAtMs }) ?: emptyList()

            val challengesSnap = runCatching { docRef.collection("challenges").limit(30).get().await() }.getOrNull()
            val challenges = challengesSnap?.documents?.mapNotNull { d ->
                val title = d.getString("title") ?: return@mapNotNull null
                @Suppress("UNCHECKED_CAST")
                val uids = (d.get("contestantUids") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
                @Suppress("UNCHECKED_CAST")
                val names = (d.get("contestantNames") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
                @Suppress("UNCHECKED_CAST")
                val rawVotes = (d.get("contestantVotes") as? Map<*, *>)
                    ?.mapNotNull { (k, v) ->
                        val ks = k?.toString()?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
                        val vi = (v as? Number)?.toInt() ?: 0
                        ks to vi
                    }?.toMap() ?: emptyMap()
                LiveMusicChallenge(
                    id = d.id,
                    broadcastId = broadcast.id,
                    creatorId = d.getString("creatorId") ?: "",
                    creatorName = d.getString("creatorName") ?: "",
                    title = title,
                    category = d.getString("category") ?: "Freestyle",
                    status = d.getString("status") ?: "active",
                    giftId = d.getString("giftId") ?: "",
                    giftName = d.getString("giftName") ?: "",
                    giftEmoji = d.getString("giftEmoji") ?: "🎁",
                    prizeCoins = safeDouble(d, "prizeCoins", 0.0),
                    contestantUids = uids,
                    contestantNames = names,
                    contestantVotes = rawVotes,
                        contestantLikes = (d.get("contestantLikes") as? Map<*, *>)?.mapNotNull { (key, value) ->
                            val uid = key?.toString() ?: return@mapNotNull null
                            uid to ((value as? Number)?.toInt() ?: 0)
                        }?.toMap() ?: emptyMap(),
                    winnerUid = d.getString("winnerUid") ?: "",
                    winnerName = d.getString("winnerName") ?: "",
                    winnerUids = (d.get("winnerUids") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList(),
                    winnerShares = (d.get("winnerShares") as? Map<*, *>)?.mapNotNull { (key, value) ->
                        val uid = key?.toString() ?: return@mapNotNull null
                        uid to ((value as? Number)?.toDouble() ?: 0.0)
                    }?.toMap() ?: emptyMap(),
                    payoutTotalCoins = safeDouble(d, "payoutTotalCoins", 0.0),
                    createdAtMs = safeLong(d, "createdAtMs", 0L),
                    completedAtMs = safeLong(d, "completedAtMs", 0L),
                    entryMode = d.getString("entryMode")?.takeIf { it == "paid" } ?: "free",
                    entryFeeCoins = safeDouble(d, "entryFeeCoins", 2.0).coerceIn(1.0, 1000.0)
                )
            }?.sortedByDescending { it.createdAtMs } ?: emptyList()

            val requestsSnap = runCatching { docRef.collection("songRequests").limit(40).get().await() }.getOrNull()
            val songRequests = requestsSnap?.documents?.mapNotNull { d ->
                val trackTitle = d.getString("trackTitle") ?: return@mapNotNull null
                LiveSongRequest(
                    id = d.id,
                    broadcastId = broadcast.id,
                    requesterUid = d.getString("requesterUid") ?: "",
                    requesterName = d.getString("requesterName") ?: "Fan",
                    trackId = d.getString("trackId") ?: "",
                    trackTitle = trackTitle,
                    artistName = d.getString("artistName") ?: "",
                    status = d.getString("status") ?: "pending",
                    createdAtMs = safeLong(d, "createdAtMs", 0L)
                )
            }?.sortedByDescending { it.createdAtMs } ?: emptyList()

            Result.success(
                LiveBroadcastActivityRecap(
                    broadcast = resolvedBroadcast,
                    comments = comments,
                    viewers = viewers,
                    guests = guests,
                    challenges = challenges,
                    songRequests = songRequests
                )
            )
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun resumeNativeLiveBroadcast(broadcast: LiveBroadcastSession): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to resume your live."))
        if (broadcast.id.isBlank() || broadcast.artistId != user.uid) {
            return Result.failure(IllegalStateException("Only the original host can resume this live."))
        }
        val nowMs = System.currentTimeMillis()
        return try {
            db.collection("liveBroadcasts").document(broadcast.id).update(
                mapOf(
                    "status" to "live",
                    "startedAtMs" to nowMs,
                    "endedAtMs" to FieldValue.delete(),
                    "endedAt" to FieldValue.delete(),
                    "endedReason" to FieldValue.delete(),
                    "durationSec" to FieldValue.delete(),
                    "viewerCount" to 0,
                    "lastHeartbeatMs" to nowMs,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            val resumed = broadcast.copy(
                status = "live",
                startedAtMs = nowMs,
                endedAtMs = 0L,
                endedReason = "",
                durationSec = 0L,
                viewerCount = 0,
                lastHeartbeatMs = nowMs,
                isLiveNow = true
            )
            globalEndedBroadcastsCache.remove(broadcast.id)
            ownEndedBroadcastsCache.remove(broadcast.id)
            rebuildRecentLiveBroadcasts()
            _liveBroadcasts.value = (listOf(resumed) + _liveBroadcasts.value.filterNot { it.id == broadcast.id })
                .sortedByDescending { it.startedAtMs }
            scheduleBootstrapCacheSave()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun reportLiveBroadcast(
        broadcast: LiveBroadcastSession,
        reason: String,
        details: String,
        commentId: String = "",
        commentText: String = ""
    ): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to submit a report."))
        val prof = _currentProfile.value
        val reportId = "rep_${System.currentTimeMillis()}_${user.uid.take(6)}"
        val payload = mutableMapOf<String, Any>(
            "id" to reportId,
            "broadcastId" to broadcast.id,
            "broadcastTitle" to broadcast.title.ifBlank { "Live Broadcast" }.take(140),
            "artistId" to broadcast.artistId,
            "artistName" to broadcast.artistName.ifBlank { "Artist" }.take(120),
            "reporterId" to user.uid,
            "reporterName" to (prof?.effectiveName ?: user.displayName ?: "Listener").take(120),
            "reason" to reason.trim().ifBlank { "Inappropriate content" }.take(120),
            "status" to "open",
            "adminAclUids" to emptyList<String>(),
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (details.isNotBlank()) payload["details"] = details.trim().take(800)
        if (commentId.isNotBlank()) payload["commentId"] = commentId.take(120)
        if (commentText.isNotBlank()) payload["commentText"] = commentText.take(400)
        return try {
            db.collection("broadcastReports").document(reportId).set(payload).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun sendLiveComment(broadcast: LiveBroadcastSession, text: String): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to chat in Live TV."))
        if (broadcast.blockedUserIds.contains(user.uid) || broadcast.mutedUserIds.contains(user.uid)) {
            return Result.failure(IllegalStateException("You are muted or blocked from commenting in this broadcast."))
        }
        val clean = text.trim().take(500)
        if (clean.isEmpty()) return Result.failure(IllegalArgumentException("Enter a message."))
        val prof = ensureAndGetProfile(user)
        val senderName = prof?.effectiveName?.trim()?.ifBlank { null }
            ?: user.displayName?.trim()?.ifBlank { null }
            ?: user.email?.substringBefore("@")?.trim()?.ifBlank { null }
            ?: "Listener"
        val senderAvatar = prof?.avatarUrl?.takeIf { it.isNotBlank() }
            ?: user.photoUrl?.toString().orEmpty()
        val safeRole = (prof?.role ?: if (user.email.equals(SUPER_ADMIN_EMAIL, ignoreCase = true)) "admin" else "listener")
            .takeIf { it in listOf("listener", "artist", "admin") } ?: "listener"
        val nowMs = System.currentTimeMillis()
        val cId = "c_${nowMs}_${user.uid.take(6)}"
        val optimistic = LiveBroadcastComment(
            id = cId,
            broadcastId = broadcast.id,
            userId = user.uid,
            userName = senderName.take(120),
            avatarUrl = resolveKamweflexUrl(senderAvatar),
            role = safeRole,
            type = "chat",
            text = clean,
            createdAtMs = nowMs
        )
        _activeBroadcastComments.value = (_activeBroadcastComments.value.filterNot { it.id == cId } + optimistic)
            .sortedBy { it.createdAtMs }

        val docPayload = mutableMapOf<String, Any>(
            "id" to cId,
            "broadcastId" to broadcast.id,
            "senderId" to user.uid,
            "senderName" to senderName.take(120),
            "senderRole" to safeRole,
            "kind" to "chat",
            "body" to clean,
            "createdAtMs" to nowMs,
            "createdAt" to FieldValue.serverTimestamp()
        )
        if (senderAvatar.isNotBlank()) {
            docPayload["senderAvatarUrl"] = senderAvatar.take(500)
        }
        return try {
            db.collection("liveBroadcasts").document(broadcast.id)
                .collection("comments").document(cId)
                .set(docPayload).await()
            scope.launch {
                apiClient.publishLiveBroadcastComment(
                    broadcast.id,
                    cId,
                    senderName,
                    senderAvatar,
                    safeRole,
                    clean
                )
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            _activeBroadcastComments.value = _activeBroadcastComments.value.filterNot { it.id == cId }
            Result.failure(t)
        }
    }

    suspend fun sendLivePrivateMessageToHost(broadcast: LiveBroadcastSession, text: String): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to message the host."))
        if (broadcast.id.isBlank() || broadcast.artistId.isBlank() || broadcast.artistId == user.uid) {
            return Result.failure(IllegalStateException("A host message is not available for this account."))
        }
        val cleanBody = text.trim().take(1500)
        if (cleanBody.isBlank()) return Result.failure(IllegalArgumentException("Enter a private message."))
        val profile = ensureAndGetProfile(user)
            ?: return Result.failure(IllegalStateException("Your account profile is still loading."))
        val messageId = "live_dm_${broadcast.id}_${System.currentTimeMillis()}_${user.uid.take(6)}"
        return try {
            db.collection("messages").document(messageId).set(
                mapOf(
                    "id" to messageId,
                    "artistId" to broadcast.artistId,
                    "artistName" to broadcast.artistName.ifBlank { "Live Host" }.take(120),
                    "senderId" to user.uid,
                    "senderName" to profile.effectiveName.ifBlank { user.displayName ?: "Kamweflex Listener" }.take(120),
                    "senderRole" to (profile.role.takeIf { it in listOf("artist", "admin", "listener") } ?: "listener"),
                    "body" to cleanBody,
                    "read" to false,
                    "broadcastId" to broadcast.id,
                    "createdAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun fetchLiveSessionEarnedCoins(broadcastId: String, recipientUid: String): Double {
        if (broadcastId.isBlank() || recipientUid.isBlank()) return 0.0
        return runCatching {
            db.collection("liveBroadcasts").document(broadcastId)
                .collection("earnings").document(recipientUid)
                .get().await().getDouble("earnedCoins") ?: 0.0
        }.getOrDefault(0.0)
    }

    suspend fun sendLiveGift(
        broadcast: LiveBroadcastSession,
        gift: GiftCatalogItem,
        targetUid: String? = null,
        targetName: String? = null
    ): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to send gifts."))
        val prof = _currentProfile.value ?: return Result.failure(IllegalStateException("Profile loading."))
        if (prof.kmCoins < gift.priceCoins) {
            return Result.failure(IllegalArgumentException("Insufficient KM Coins (${gift.priceCoins.toInt()} required)."))
        }
        val recipientUid = targetUid?.trim()?.takeIf { it.isNotBlank() }
            ?: broadcast.artistId.ifBlank { user.uid }
        if (recipientUid == user.uid) {
            return Result.failure(IllegalArgumentException("Pick another artist, guest, or fan to gift."))
        }
        val recipientName = targetName?.trim()?.takeIf { it.isNotBlank() }
            ?: broadcast.artistName.ifBlank { "Creator" }
        val giftingRoomHost = recipientUid == broadcast.artistId
        val econ = _coinEconomy.value
        val netRecipientCoins = if (giftingRoomHost) {
            gift.priceCoins * (econ.artistSharePercent / 100.0)
        } else {
            gift.priceCoins
        }
        val commissionCoins = (gift.priceCoins - netRecipientCoins).coerceAtLeast(0.0)
        val nowMs = System.currentTimeMillis()
        val txId = "tx_gift_${nowMs}_${user.uid.take(5)}"
        val cId = "g_${nowMs}_${user.uid.take(6)}"
        val safeRole = prof.role.takeIf { it in listOf("listener", "artist", "admin") } ?: "listener"
        val giftCommentBody = if (giftingRoomHost) {
            "Sent ${gift.iconEmoji} ${gift.name} (${gift.priceCoins.toInt()} KM Coins)"
        } else {
            "Gifted $recipientName ${gift.iconEmoji} ${gift.name} (${gift.priceCoins.toInt()} KM)"
        }
        val commentDoc = mutableMapOf<String, Any>(
            "id" to cId,
            "broadcastId" to broadcast.id,
            "senderId" to user.uid,
            "senderName" to prof.effectiveName.take(120),
            "senderRole" to safeRole,
            "kind" to "gift",
            "body" to giftCommentBody.take(500),
            "giftId" to gift.id,
            "giftName" to gift.name,
            "giftEmoji" to gift.iconEmoji,
            "giftCoins" to gift.priceCoins,
            "recipientNetCoins" to netRecipientCoins,
            "transactionId" to txId,
            "recipientUid" to recipientUid,
            "recipientName" to recipientName.take(120),
            "createdAtMs" to nowMs,
            "createdAt" to FieldValue.serverTimestamp()
        )
        if (prof.avatarUrl.isNotBlank()) {
            commentDoc["senderAvatarUrl"] = prof.avatarUrl.take(500)
        }
        return try {
            val senderRef = db.collection("users").document(user.uid)
            val recipientRef = db.collection("users").document(recipientUid)
            val broadcastRef = db.collection("liveBroadcasts").document(broadcast.id)
            val transactionRef = db.collection("transactions").document(txId)
            val commentRef = broadcastRef.collection("comments").document(cId)
            val earningRef = broadcastRef.collection("earnings").document(recipientUid)
            db.runTransaction { tx ->
                val senderSnap = tx.get(senderRef)
                val recipientSnap = tx.get(recipientRef)
                val broadcastSnap = tx.get(broadcastRef)
                val earningSnap = tx.get(earningRef)
                if (!senderSnap.exists()) throw IllegalStateException("Your wallet account could not be found.")
                if (!recipientSnap.exists()) throw IllegalStateException("Gift recipient account could not be found.")
                if (!broadcastSnap.exists() || broadcastSnap.getString("status") != "live") {
                    throw IllegalStateException("This live room is no longer available.")
                }
                val liveBalance = senderSnap.getDouble("kmCoins")
                    ?: senderSnap.getLong("kmCoins")?.toDouble() ?: 0.0
                if (liveBalance < gift.priceCoins) {
                    throw IllegalArgumentException("Insufficient KM Coins (${gift.priceCoins.toInt()} required).")
                }

                tx.update(
                    senderRef,
                    mapOf(
                        "kmCoins" to FieldValue.increment(-gift.priceCoins),
                        "lastWalletTxId" to txId,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
                // Gift earnings are held against this live session. The secure Worker
                // settlement step credits the recipient wallet only after the room ends.
                val recipientUpdates = mutableMapOf<String, Any>(
                    "totalGiftCoinsReceived" to FieldValue.increment(gift.priceCoins),
                    "totalGiftsReceivedCount" to FieldValue.increment(1L),
                    "lastGiftTxId" to txId,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                if (giftingRoomHost) {
                    recipientUpdates["creatorGiftEarningsCoins"] = FieldValue.increment(netRecipientCoins)
                }
                tx.update(recipientRef, recipientUpdates)
                val previousEarned = earningSnap.getDouble("earnedCoins") ?: earningSnap.getLong("earnedCoins")?.toDouble() ?: 0.0
                val previousGiftCount = earningSnap.getLong("giftCount") ?: 0L
                val earningPayload = mutableMapOf<String, Any>(
                    "id" to recipientUid,
                    "broadcastId" to broadcast.id,
                    "recipientUid" to recipientUid,
                    "recipientName" to recipientName.take(120),
                    "earnedCoins" to (previousEarned + netRecipientCoins),
                    "giftCount" to (previousGiftCount + 1L),
                    "settled" to false,
                    "lastGiftId" to cId,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                if (earningSnap.exists()) {
                    earningPayload["createdAt"] = earningSnap.get("createdAt") ?: FieldValue.serverTimestamp()
                } else {
                    earningPayload["createdAt"] = FieldValue.serverTimestamp()
                }
                tx.set(earningRef, earningPayload)
                val broadcastUpdates = mutableMapOf<String, Any>(
                    "totalGiftsCoins" to FieldValue.increment(gift.priceCoins),
                    "giftsCount" to FieldValue.increment(1L),
                    "lastGiftAtMs" to nowMs,
                    "lastGiftTransactionId" to txId,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                if (giftingRoomHost) {
                    broadcastUpdates["creatorEarnedCoins"] = FieldValue.increment(netRecipientCoins)
                    broadcastUpdates["platformCommissionCoins"] = FieldValue.increment(commissionCoins)
                }
                tx.update(broadcastRef, broadcastUpdates)
                tx.set(
                    transactionRef,
                    mapOf(
                        "id" to txId,
                        "userId" to user.uid,
                        "userName" to prof.effectiveName.take(120),
                        "type" to "tip",
                        "amountCoins" to gift.priceCoins,
                        "amountNaira" to (gift.priceCoins * econ.nairaPerCoin),
                        "status" to "pending_live_settlement",
                        "reference" to "GIFT-${gift.id}-${broadcast.id}",
                        "recipientId" to recipientUid,
                        "giftId" to gift.id,
                        "giftName" to gift.name,
                        "giftEventId" to cId,
                        "broadcastId" to broadcast.id,
                        "commissionCoins" to commissionCoins,
                        "netRecipientCoins" to netRecipientCoins,
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
                tx.set(commentRef, commentDoc)
                Unit
            }.await()
            scope.launch {
                apiClient.publishLiveBroadcastComment(
                    broadcast.id,
                    cId,
                    prof.effectiveName,
                    prof.avatarUrl,
                    safeRole,
                    giftCommentBody,
                    gift
                )
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun updateLiveMediaControls(
        broadcastId: String,
        hasVideo: Boolean? = null,
        hasAudio: Boolean? = null,
        cameraFacing: String? = null
    ): Result<Unit> {
        if (broadcastId.isBlank() || auth.currentUser == null) return Result.failure(IllegalStateException("Not live."))
        val updates = mutableMapOf<String, Any>("updatedAt" to FieldValue.serverTimestamp())
        if (hasVideo != null) updates["hasVideo"] = hasVideo
        if (hasAudio != null) updates["hasAudio"] = hasAudio
        if (cameraFacing == "front" || cameraFacing == "back") updates["cameraFacing"] = cameraFacing
        val previousList = _liveBroadcasts.value
        _liveBroadcasts.value = previousList.map { room ->
            if (room.id != broadcastId) room
            else room.copy(
                mode = when (hasVideo) {
                    true -> "video"
                    false -> "audio"
                    null -> room.mode
                },
                hasAudio = hasAudio ?: room.hasAudio,
                cameraFacing = if (cameraFacing == "front" || cameraFacing == "back") cameraFacing else room.cameraFacing
            )
        }
        return try {
            db.collection("liveBroadcasts").document(broadcastId).update(updates).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            _liveBroadcasts.value = previousList
            Result.failure(t)
        }
    }

    suspend fun setLiveStageTrack(broadcastId: String, track: Track?): Result<Unit> {
        if (broadcastId.isBlank() || auth.currentUser == null) return Result.failure(IllegalStateException("Not live."))
        val nowMs = System.currentTimeMillis()
        val updates = if (track != null) {
            mapOf(
                "nowPlayingTrackId" to track.id.take(128),
                "nowPlayingTrackTitle" to track.title.take(180),
                "nowPlayingArtistName" to track.artistName.take(140),
                "nowPlayingCoverUrl" to track.resolvedCoverUrl.take(5000),
                "nowPlayingStartedAtMs" to nowMs,
                "nowPlayingPositionMs" to 0L,
                "nowPlayingPaused" to false,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        } else {
            mapOf(
                "nowPlayingTrackId" to "",
                "nowPlayingTrackTitle" to "",
                "nowPlayingArtistName" to "",
                "nowPlayingCoverUrl" to "",
                "nowPlayingStartedAtMs" to 0L,
                "nowPlayingPositionMs" to 0L,
                "nowPlayingPaused" to true,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        }
        val previousList = _liveBroadcasts.value
        _liveBroadcasts.value = previousList.map { room ->
            if (room.id != broadcastId) room
            else if (track != null) {
                room.copy(
                    nowPlayingTrackId = track.id,
                    nowPlayingTrackTitle = track.title,
                    nowPlayingArtistName = track.artistName,
                    nowPlayingCoverUrl = track.resolvedCoverUrl,
                    nowPlayingStartedAtMs = nowMs,
                    nowPlayingPositionMs = 0L,
                    nowPlayingPaused = false
                )
            } else {
                room.copy(
                    nowPlayingTrackId = "",
                    nowPlayingTrackTitle = "",
                    nowPlayingArtistName = "",
                    nowPlayingCoverUrl = "",
                    nowPlayingStartedAtMs = 0L,
                    nowPlayingPositionMs = 0L,
                    nowPlayingPaused = true
                )
            }
        }
        return try {
            db.collection("liveBroadcasts").document(broadcastId).update(updates).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            _liveBroadcasts.value = previousList
            Result.failure(t)
        }
    }

    suspend fun toggleLiveStageTrackPause(broadcastId: String, paused: Boolean, positionMs: Long = 0L): Result<Unit> {
        if (broadcastId.isBlank() || auth.currentUser == null) return Result.failure(IllegalStateException("Not live."))
        val nowMs = System.currentTimeMillis()
        val safePosition = positionMs.coerceAtLeast(0L)
        val previousList = _liveBroadcasts.value
        val existingStart = previousList.firstOrNull { it.id == broadcastId }?.nowPlayingStartedAtMs ?: 0L
        _liveBroadcasts.value = previousList.map { room ->
            if (room.id == broadcastId) room.copy(
                nowPlayingPaused = paused,
                nowPlayingPositionMs = safePosition,
                nowPlayingStartedAtMs = if (paused) room.nowPlayingStartedAtMs else nowMs - safePosition
            ) else room
        }
        return try {
            db.collection("liveBroadcasts").document(broadcastId).update(
                mapOf(
                    "nowPlayingPaused" to paused,
                    "nowPlayingPositionMs" to safePosition,
                    "nowPlayingStartedAtMs" to if (paused) existingStart else nowMs - safePosition,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            _liveBroadcasts.value = previousList
            Result.failure(t)
        }
    }

    suspend fun pinLiveComment(broadcastId: String, comment: LiveBroadcastComment?): Result<Unit> {
        if (broadcastId.isBlank() || auth.currentUser == null) return Result.failure(IllegalStateException("Not live."))
        val previousList = _liveBroadcasts.value
        _liveBroadcasts.value = previousList.map { room ->
            if (room.id == broadcastId) {
                room.copy(
                    pinnedCommentId = comment?.id.orEmpty(),
                    pinnedCommentText = comment?.text.orEmpty(),
                    pinnedCommentAuthor = comment?.userName.orEmpty()
                )
            } else {
                room
            }
        }
        return try {
            db.collection("liveBroadcasts").document(broadcastId).update(
                mapOf(
                    "pinnedCommentId" to (comment?.id ?: "").take(128),
                    "pinnedCommentText" to (comment?.text ?: "").take(300),
                    "pinnedCommentAuthor" to (comment?.userName ?: "").take(120),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            _liveBroadcasts.value = previousList
            Result.failure(t)
        }
    }

    suspend fun requestToJoinStage(broadcastId: String): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to join stage."))
        val prof = _currentProfile.value ?: return Result.failure(IllegalStateException("Profile loading."))
        val nowMs = System.currentTimeMillis()
        val safeRole = prof.role.takeIf { it in listOf("listener", "artist", "admin") } ?: "listener"
        val payload = mutableMapOf<String, Any>(
            "uid" to user.uid,
            "broadcastId" to broadcastId,
            "displayName" to prof.effectiveName.ifBlank { "Fan" }.take(120),
            "role" to safeRole,
            "status" to "requested",
            "seatIndex" to 0,
            "cameraEnabled" to false,
            "micMuted" to true,
            "cheersCount" to 0L,
            "joinedAtMs" to nowMs,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (prof.avatarUrl.isNotBlank()) payload["avatarUrl"] = prof.avatarUrl.take(500)
        return try {
            db.collection("liveBroadcasts").document(broadcastId)
                .collection("guests").document(user.uid)
                .set(payload).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun inviteOrApproveStageGuest(
        broadcast: LiveBroadcastSession,
        targetUid: String,
        targetName: String,
        targetAvatarUrl: String,
        targetRole: String,
        putDirectlyOnStage: Boolean = true,
        chargeForStageEntry: Boolean = false
    ): Result<Int> {
        auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        if (targetUid == broadcast.artistId) {
            return Result.failure(IllegalArgumentException("Host already holds the main stage."))
        }
        val activeOnStage = _activeBroadcastGuests.value.filter { it.status == "on_stage" || it.status == "invited" }
        val existingGuest = activeOnStage.firstOrNull { it.uid == targetUid }
        val usedSeats = activeOnStage.map { it.seatIndex }.toSet()
        // Allocate the first free positive seat without an arbitrary 1,000-seat ceiling.
        val seatIndex = existingGuest?.seatIndex?.takeIf { it > 0 }
            ?: generateSequence(1) { it + 1 }.first { it !in usedSeats }
        val nowMs = System.currentTimeMillis()
        val safeRole = targetRole.takeIf { it in listOf("listener", "artist", "admin") } ?: "listener"

        // A paid stage approval is authorized and charged atomically by the trusted Worker.
        // Never write "on_stage" from the Android client before that payment succeeds.
        if (putDirectlyOnStage && chargeForStageEntry) {
            val payment = apiClient.approveLiveStageRequest(broadcast.id, targetUid, seatIndex)
            if (!payment.ok) {
                return Result.failure(IllegalStateException(payment.error))
            }
        }

        val payload = mutableMapOf<String, Any>(
            "uid" to targetUid,
            "broadcastId" to broadcast.id,
            "displayName" to targetName.ifBlank { "Stage Guest" }.take(120),
            "role" to safeRole,
            "status" to if (putDirectlyOnStage) "on_stage" else "invited",
            "seatIndex" to seatIndex,
            "cameraEnabled" to putDirectlyOnStage,
            "micMuted" to !putDirectlyOnStage,
            "cheersCount" to (existingGuest?.cheersCount ?: 0L),
            "joinedAtMs" to (existingGuest?.joinedAtMs?.takeIf { it > 0L } ?: nowMs),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (targetAvatarUrl.isNotBlank()) payload["avatarUrl"] = targetAvatarUrl.take(500)
        val previousGuests = _activeBroadcastGuests.value
        val optimisticGuest = LiveStageGuest(
            uid = targetUid,
            broadcastId = broadcast.id,
            displayName = targetName.ifBlank { "Stage Guest" }.take(120),
            avatarUrl = resolveKamweflexUrl(targetAvatarUrl),
            role = safeRole,
            status = if (putDirectlyOnStage) "on_stage" else "invited",
            seatIndex = seatIndex,
            cameraEnabled = putDirectlyOnStage,
            micMuted = !putDirectlyOnStage,
            cheersCount = existingGuest?.cheersCount ?: 0L,
            joinedAtMs = existingGuest?.joinedAtMs?.takeIf { it > 0L } ?: nowMs
        )
        _activeBroadcastGuests.value = (previousGuests.filterNot { it.uid == targetUid } + optimisticGuest)
            .sortedWith(compareBy<LiveStageGuest> { it.seatIndex }.thenBy { it.joinedAtMs })
        return try {
            if (!chargeForStageEntry) {
                db.collection("liveBroadcasts").document(broadcast.id)
                    .collection("guests").document(targetUid)
                    .set(payload).await()
            }
            Result.success(seatIndex)
        } catch (t: Throwable) {
            _activeBroadcastGuests.value = previousGuests
            Result.failure(t)
        }
    }

    suspend fun updateGuestMediaOrStatus(
        broadcastId: String,
        guestUid: String,
        status: String? = null,
        cameraEnabled: Boolean? = null,
        micMuted: Boolean? = null
    ): Result<Unit> {
        auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val updates = mutableMapOf<String, Any>("updatedAt" to FieldValue.serverTimestamp())
        if (status != null) updates["status"] = status
        if (cameraEnabled != null) updates["cameraEnabled"] = cameraEnabled
        if (micMuted != null) updates["micMuted"] = micMuted
        val previousGuests = _activeBroadcastGuests.value
        _activeBroadcastGuests.value = previousGuests.map { guest ->
            if (guest.uid != guestUid) guest
            else guest.copy(
                status = status ?: guest.status,
                cameraEnabled = cameraEnabled ?: guest.cameraEnabled,
                micMuted = micMuted ?: guest.micMuted
            )
        }
        return try {
            db.collection("liveBroadcasts").document(broadcastId)
                .collection("guests").document(guestUid)
                .update(updates).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            _activeBroadcastGuests.value = previousGuests
            Result.failure(t)
        }
    }

    suspend fun removeStageGuest(broadcastId: String, guestUid: String): Result<Unit> {
        auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val previousGuests = _activeBroadcastGuests.value
        _activeBroadcastGuests.value = previousGuests.map { guest ->
            if (guest.uid == guestUid) guest.copy(status = "removed") else guest
        }
        return try {
            db.collection("liveBroadcasts").document(broadcastId)
                .collection("guests").document(guestUid)
                .update(
                    mapOf(
                        "status" to "removed",
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            _activeBroadcastGuests.value = previousGuests
            Result.failure(t)
        }
    }

    suspend fun cheerStageGuest(broadcastId: String, guestUid: String): Result<Unit> {
        auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        return try {
            db.collection("liveBroadcasts").document(broadcastId)
                .collection("guests").document(guestUid)
                .update(
                    mapOf(
                        "cheersCount" to FieldValue.increment(1L),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun createLiveMusicChallenge(
        broadcast: LiveBroadcastSession,
        title: String,
        category: String,
        contestants: List<Pair<String, String>>,
        gift: GiftCatalogItem,
        durationSeconds: Int = 180,
        entryMode: String = "free",
        entryFeeCoins: Double = 2.0
    ): Result<LiveMusicChallenge> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val prof = _currentProfile.value ?: return Result.failure(IllegalStateException("Profile loading."))
        if (contestants.size !in 2..10) {
            return Result.failure(IllegalArgumentException("A battle requires at least two on-stage participants (maximum 10)."))
        }
        val onStageUids = _activeBroadcastGuests.value.filter { it.status == "on_stage" }.map { it.uid }.toSet()
        if (contestants.map { it.first }.toSet().size != contestants.size || contestants.any { it.first.isBlank() || it.first == broadcast.artistId || it.first !in onStageUids }) {
            return Result.failure(IllegalArgumentException("Select at least two different participants who are already on stage."))
        }
        if (prof.kmCoins < gift.priceCoins) {
            return Result.failure(IllegalArgumentException("You need ${gift.priceCoins.toInt()} KM Coins to back ${gift.name}."))
        }
        val cleanTitle = title.trim().ifBlank { "${category} Battle" }.take(120)
        val nowMs = System.currentTimeMillis()
        val safeDurationSeconds = durationSeconds.coerceIn(30, 3600)
        val endsAtMs = nowMs + safeDurationSeconds * 1000L
        val challengeId = "chal_${nowMs}_${user.uid.take(5)}"
        val cId = "chmsg_${nowMs}_${user.uid.take(5)}"
        val uids = contestants.map { it.first }
        val names = contestants.map { it.second.ifBlank { "Contestant" }.take(80) }
        val initialVotes = uids.associateWith { 0 }
        val safeRole = prof.role.takeIf { it in listOf("listener", "artist", "admin") } ?: "artist"
        return try {
            val batch = db.batch()
            batch.set(
                db.collection("liveBroadcasts").document(broadcast.id)
                    .collection("challenges").document(challengeId),
                mapOf(
                    "id" to challengeId,
                    "broadcastId" to broadcast.id,
                    "creatorId" to user.uid,
                    "creatorName" to prof.effectiveName.ifBlank { broadcast.artistName }.take(120),
                    "title" to cleanTitle,
                    "category" to category,
                    "status" to "active",
                    "giftId" to gift.id,
                    "giftName" to gift.name.take(80),
                    "giftEmoji" to gift.iconEmoji.take(24),
                    "prizeCoins" to gift.priceCoins,
                    "contestantUids" to uids,
                    "contestantNames" to names,
                    "contestantVotes" to initialVotes,
                    "voterSelections" to emptyMap<String, String>(),
                    "durationSeconds" to safeDurationSeconds,
                    "endsAtMs" to endsAtMs,
                    "entryMode" to if (entryMode == "paid") "paid" else "free",
                    "entryFeeCoins" to entryFeeCoins.coerceIn(1.0, 1000.0),
                    "createdAtMs" to nowMs,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.update(
                db.collection("liveBroadcasts").document(broadcast.id),
                mapOf(
                    "activeChallengeId" to challengeId,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            val commentDoc = mutableMapOf<String, Any>(
                "id" to cId,
                "broadcastId" to broadcast.id,
                "senderId" to user.uid,
                "senderName" to prof.effectiveName.take(120),
                "senderRole" to safeRole,
                "kind" to "system",
                "body" to if (names.isEmpty()) {
                    "⚔️ Battle Started: $cleanTitle · No participants yet. Viewers can request to join the stage and battle while it is live.".take(500)
                } else {
                    "⚔️ Challenge Started: $cleanTitle (${names.joinToString(" vs ")}) · Top positions share ${gift.iconEmoji} ${gift.name} (${gift.priceCoins.toInt()} KM) by raised hands!".take(500)
                },
                "createdAtMs" to nowMs,
                "createdAt" to FieldValue.serverTimestamp()
            )
            if (prof.avatarUrl.isNotBlank()) commentDoc["senderAvatarUrl"] = prof.avatarUrl.take(500)
            batch.set(
                db.collection("liveBroadcasts").document(broadcast.id)
                    .collection("comments").document(cId),
                commentDoc
            )
            batch.commit().await()
            // Push delivery is best-effort and runs off the battle-start path.
            // Retry once when the Worker reports a transient send failure; its claim
            // prevents duplicate notifications if the first response was lost.
            scope.launch {
                runCatching {
                    if (!apiClient.notifyLiveBattleStarted(broadcast.id, challengeId)) {
                        delay(2_000L)
                        apiClient.notifyLiveBattleStarted(broadcast.id, challengeId)
                    }
                }
            }
            Result.success(
                LiveMusicChallenge(
                    id = challengeId,
                    broadcastId = broadcast.id,
                    creatorId = user.uid,
                    creatorName = prof.effectiveName,
                    title = cleanTitle,
                    category = category,
                    status = "active",
                    giftId = gift.id,
                    giftName = gift.name,
                    giftEmoji = gift.iconEmoji,
                    prizeCoins = gift.priceCoins,
                    contestantUids = uids,
                    contestantNames = names,
                    contestantVotes = initialVotes,
                    createdAtMs = nowMs,
                    durationSeconds = safeDurationSeconds,
                    endsAtMs = endsAtMs,
                    entryMode = if (entryMode == "paid") "paid" else "free",
                    entryFeeCoins = entryFeeCoins.coerceIn(1.0, 1000.0)
                )
            )
        } catch (t: Throwable) {
            android.util.Log.e("KamweflexLiveBattle", "Battle creation Firestore batch failed for broadcast ${broadcast.id}", t)
            Result.failure(t)
        }
    }

    suspend fun voteInLiveChallenge(
        broadcastId: String,
        challengeId: String,
        contestantUid: String
    ): Result<Unit> {
        val voter = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to raise your hand."))
        return try {
            val chalRef = db.collection("liveBroadcasts").document(broadcastId)
                .collection("challenges").document(challengeId)
            db.runTransaction { tx ->
                val snap = tx.get(chalRef)
                if (!snap.exists()) throw IllegalStateException("Challenge not found.")
                if (snap.getString("status") != "active") throw IllegalStateException("Challenge already ended.")
                @Suppress("UNCHECKED_CAST")
                val currentVotes = ((snap.get("contestantVotes") as? Map<*, *>)
                    ?.mapNotNull { (k, v) ->
                        val ks = k?.toString() ?: return@mapNotNull null
                        ks to ((v as? Number)?.toInt() ?: 0)
                    }?.toMap() ?: emptyMap()).toMutableMap()
                @Suppress("UNCHECKED_CAST")
                val voterSelections = ((snap.get("voterSelections") as? Map<*, *>)
                    ?.mapNotNull { (k, v) ->
                        val uid = k?.toString() ?: return@mapNotNull null
                        val selectedUid = v?.toString() ?: return@mapNotNull null
                        uid to selectedUid
                    }?.toMap() ?: emptyMap()).toMutableMap()
                if (voterSelections.containsKey(voter.uid)) {
                    throw IllegalStateException("You have already raised your hand for this challenge.")
                }
                if (!currentVotes.containsKey(contestantUid)) {
                    throw IllegalArgumentException("This person is not a contestant in this challenge.")
                }
                voterSelections[voter.uid] = contestantUid
                currentVotes[contestantUid] = (currentVotes[contestantUid] ?: 0) + 1
                tx.update(
                    chalRef,
                    mapOf(
                        "contestantVotes" to currentVotes,
                        "voterSelections" to voterSelections,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }.await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun likeLiveContestant(broadcastId: String, challengeId: String, contestantUid: String): Result<Int> {
        val viewer = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to like a contestant."))
        if (contestantUid.isBlank()) return Result.failure(IllegalArgumentException("Contestant not found."))
        return try {
            val challengeRef = db.collection("liveBroadcasts").document(broadcastId)
                .collection("challenges").document(challengeId)
            val updatedCount = db.runTransaction { tx ->
                val snap = tx.get(challengeRef)
                if (!snap.exists() || snap.getString("status") != "active") {
                    throw IllegalStateException("This battle has ended.")
                }
                val contestantIds = (snap.get("contestantUids") as? List<*>)?.mapNotNull { it?.toString() }.orEmpty()
                if (contestantUid !in contestantIds) throw IllegalArgumentException("This person is not in this battle.")
                val likes = ((snap.get("contestantLikes") as? Map<*, *>)?.mapNotNull { (key, value) ->
                    val uid = key?.toString() ?: return@mapNotNull null
                    uid to ((value as? Number)?.toInt() ?: 0)
                }?.toMap() ?: emptyMap()).toMutableMap()
                val count = (likes[contestantUid] ?: 0) + 1
                likes[contestantUid] = count
                tx.update(challengeRef, mapOf("contestantLikes" to likes, "updatedAt" to FieldValue.serverTimestamp()))
                count
            }.await()
            Result.success(updatedCount)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun awardChallengeWinner(
        broadcast: LiveBroadcastSession,
        challenge: LiveMusicChallenge,
        winnerUid: String,
        winnerName: String
    ): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val profile = _currentProfile.value ?: return Result.failure(IllegalStateException("Profile loading."))
        val challengeRef = db.collection("liveBroadcasts").document(broadcast.id)
            .collection("challenges").document(challenge.id)
        val broadcastRef = db.collection("liveBroadcasts").document(broadcast.id)
        val nowMs = System.currentTimeMillis()
        val economy = _coinEconomy.value

        return try {
            db.runTransaction { tx ->
                val challengeSnap = tx.get(challengeRef)
                if (!challengeSnap.exists()) throw IllegalStateException("Battle not found.")
                if (challengeSnap.getString("status") != "active") {
                    throw IllegalStateException("This battle has already been settled.")
                }
                val storedEnd = challengeSnap.getLong("endsAtMs") ?: challenge.endsAtMs
                if (storedEnd > 0L && nowMs < storedEnd) {
                    throw IllegalStateException("The battle timer has not finished.")
                }

                @Suppress("UNCHECKED_CAST")
                val voteMap = (challengeSnap.get("contestantVotes") as? Map<*, *>)
                    ?.mapNotNull { (key, value) ->
                        val uid = key?.toString()?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
                        uid to ((value as? Number)?.toInt()?.coerceAtLeast(0) ?: 0)
                    }?.toMap() ?: emptyMap()
                val contestantIds = (challengeSnap.get("contestantUids") as? List<*>)
                    ?.mapNotNull { it?.toString()?.takeIf(String::isNotBlank) }
                    ?.distinct().orEmpty()
                val contestantNames = (challengeSnap.get("contestantNames") as? List<*>)
                    ?.map { it?.toString().orEmpty() }.orEmpty()
                val prize = (challengeSnap.getDouble("prizeCoins") ?: challenge.prizeCoins).coerceAtLeast(0.0)
                val sponsorUid = challengeSnap.getString("creatorId")?.takeIf { it.isNotBlank() } ?: user.uid
                val sponsorName = challengeSnap.getString("creatorName")?.takeIf { it.isNotBlank() }
                    ?: profile.effectiveName
                val sponsorRef = db.collection("users").document(sponsorUid)

                val ranked = contestantIds.mapIndexed { index, uid ->
                    LiveBattleContestantVotes(
                        uid = uid,
                        name = contestantNames.getOrNull(index).orEmpty().ifBlank { "Contestant" },
                        raisedHands = voteMap[uid] ?: 0
                    )
                }
                // Only the top three distinct prize positions qualify. Every contestant
                // tied at a qualifying position shares that position's allocation equally.
                val payoutShares = calculateLiveBattlePrizeShares(ranked, prize)
                    .associateTo(linkedMapOf()) { share ->
                        share.contestantUid to (share.contestantName to share.amountCoins)
                    }

                val rawPayoutTotal = payoutShares.values.sumOf { it.second }
                if (rawPayoutTotal > prize && rawPayoutTotal > 0.0) {
                    val correction = prize / rawPayoutTotal
                    val correctedShares = payoutShares.mapValues { (_, share) ->
                        share.first to (share.second * correction)
                    }
                    payoutShares.clear()
                    payoutShares.putAll(correctedShares)
                }
                val totalPayout = payoutShares.values.sumOf { it.second }.coerceAtMost(prize)
                val sponsorSnap = tx.get(sponsorRef)
                if (totalPayout > 0.0) {
                    val sponsorCoins = sponsorSnap.getDouble("kmCoins")
                        ?: sponsorSnap.getLong("kmCoins")?.toDouble() ?: 0.0
                    if (sponsorCoins < totalPayout) {
                        throw IllegalArgumentException("The battle sponsor does not have enough KM Coins to award this prize.")
                    }
                }

                val recipientRefs = payoutShares.keys.associateWith { db.collection("users").document(it) }
                val recipientSnaps = recipientRefs.mapValues { (_, ref) -> tx.get(ref) }
                if (recipientSnaps.values.any { !it.exists() }) {
                    throw IllegalStateException("A battle contestant account could not be found. No prize was paid.")
                }

                val walletDeltas = linkedMapOf<String, Double>()
                if (totalPayout > 0.0) walletDeltas[sponsorUid] = -totalPayout
                payoutShares.forEach { (recipientUid, share) ->
                    walletDeltas[recipientUid] = (walletDeltas[recipientUid] ?: 0.0) + share.second
                }
                walletDeltas.forEach { (uid, delta) ->
                    val ref = db.collection("users").document(uid)
                    val updates = mutableMapOf<String, Any>(
                        "kmCoins" to FieldValue.increment(delta),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                    val received = payoutShares[uid]?.second ?: 0.0
                    if (received > 0.0) {
                        updates["totalGiftCoinsReceived"] = FieldValue.increment(received)
                        updates["totalGiftsReceivedCount"] = FieldValue.increment(1L)
                    }
                    if (uid == sponsorUid) updates["lastWalletTxId"] = "battle_${challenge.id}"
                    tx.update(ref, updates)
                }

                payoutShares.forEach { (recipientUid, share) ->
                    val amount = share.second
                    if (amount <= 0.0) return@forEach
                    val transactionId = "battle_${challenge.id}_${recipientUid}"
                    tx.set(
                        db.collection("transactions").document(transactionId),
                        mapOf(
                            "id" to transactionId,
                            "userId" to sponsorUid,
                            "userName" to sponsorName.take(120),
                            "type" to "tip",
                            "amountCoins" to amount,
                            "amountNaira" to amount * economy.nairaPerCoin,
                            "status" to "completed",
                            "reference" to "BATTLE-${challenge.id}-${recipientUid}",
                            "recipientId" to recipientUid,
                            "recipientName" to share.first.take(120),
                            "giftId" to challengeSnap.getString("giftId").orEmpty(),
                            "giftName" to challengeSnap.getString("giftName").orEmpty(),
                            "broadcastId" to broadcast.id,
                            "commissionCoins" to 0.0,
                            "netRecipientCoins" to amount,
                            "createdAt" to FieldValue.serverTimestamp(),
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    )
                }

                val topWinner = payoutShares.entries.firstOrNull()
                val winnerIds = payoutShares.keys.toList()
                val winnerLabels = payoutShares.mapValues { it.value.second }
                tx.update(
                    challengeRef,
                    mapOf(
                        "status" to "completed",
                        "winnerUid" to topWinner?.key.orEmpty(),
                        "winnerName" to topWinner?.value?.first.orEmpty(),
                        "winnerUids" to winnerIds,
                        "winnerShares" to winnerLabels,
                        "payoutTotalCoins" to totalPayout,
                        "completedAtMs" to maxOf(nowMs, (challengeSnap.getLong("createdAtMs") ?: 0L) + 1L),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
                val broadcastUpdates = mutableMapOf<String, Any>(
                    "activeChallengeId" to "",
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                if (totalPayout > 0.0) {
                    broadcastUpdates["totalGiftsCoins"] = FieldValue.increment(totalPayout)
                    broadcastUpdates["giftsCount"] = FieldValue.increment(1L)
                    broadcastUpdates["lastGiftAtMs"] = nowMs
                }
                tx.update(broadcastRef, broadcastUpdates)
                if (totalPayout > 0.0) {
                    val summary = payoutShares.entries.joinToString(", ") {
                        "${it.value.first}: ${"%.2f".format(java.util.Locale.US, it.value.second)} KM"
                    }
                    val commentId = "battle_result_${challenge.id}"
                    tx.set(
                        broadcastRef.collection("comments").document(commentId),
                        mapOf(
                            "id" to commentId,
                            "broadcastId" to broadcast.id,
                            "senderId" to user.uid,
                            "senderName" to profile.effectiveName.take(120),
                            "senderRole" to (profile.role.takeIf { it in listOf("listener", "artist", "admin") } ?: "artist"),
                            "kind" to "gift",
                            "body" to "🏆 Battle finished! Prize split: $summary",
                            "giftId" to challengeSnap.getString("giftId").orEmpty(),
                            "giftName" to challengeSnap.getString("giftName").orEmpty(),
                            "giftEmoji" to challengeSnap.getString("giftEmoji").orEmpty(),
                            "giftCoins" to totalPayout,
                            "recipientUid" to topWinner?.key.orEmpty(),
                            "recipientName" to topWinner?.value?.first.orEmpty(),
                            "createdAtMs" to nowMs,
                            "createdAt" to FieldValue.serverTimestamp()
                        )
                    )
                }
                Unit
            }.await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun cancelLiveChallenge(broadcastId: String, challengeId: String): Result<Unit> {
        auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        return try {
            val batch = db.batch()
            batch.update(
                db.collection("liveBroadcasts").document(broadcastId)
                    .collection("challenges").document(challengeId),
                mapOf(
                    "status" to "cancelled",
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.update(
                db.collection("liveBroadcasts").document(broadcastId),
                mapOf(
                    "activeChallengeId" to "",
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.commit().await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun submitLiveSongRequest(
        broadcastId: String,
        trackTitle: String,
        artistName: String,
        trackId: String = ""
    ): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in to request songs."))
        val prof = ensureAndGetProfile(user) ?: return Result.failure(IllegalStateException("Profile loading. Please try again."))
        val cleanTitle = trackTitle.trim().take(180)
        if (cleanTitle.isEmpty()) return Result.failure(IllegalArgumentException("Enter a song title."))
        val nowMs = System.currentTimeMillis()
        val reqId = "req_${nowMs}_${user.uid.take(6)}"
        val payload = mutableMapOf<String, Any>(
            "id" to reqId,
            "broadcastId" to broadcastId,
            "requesterUid" to user.uid,
            "requesterName" to prof.effectiveName.ifBlank { "Fan" }.take(120),
            "trackTitle" to cleanTitle,
            "artistName" to artistName.trim().take(140),
            "status" to "pending",
            "createdAtMs" to nowMs,
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (trackId.isNotBlank()) payload["trackId"] = trackId.take(128)
        return try {
            db.collection("liveBroadcasts").document(broadcastId)
                .collection("songRequests").document(reqId)
                .set(payload).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun updateSongRequestStatus(broadcastId: String, requestId: String, status: String): Result<Unit> {
        auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        return try {
            db.collection("liveBroadcasts").document(broadcastId)
                .collection("songRequests").document(requestId)
                .update(mapOf("status" to status, "updatedAt" to FieldValue.serverTimestamp()))
                .await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun uploadArtistRelease(
        title: String,
        artistName: String,
        featuring: String,
        album: String,
        genre: String,
        lyrics: String,
        mediaType: String,
        isPremium: Boolean,
        mediaUri: Uri,
        coverUri: Uri?,
        canvasUri: Uri? = null,
        onProgress: (Int) -> Unit = {}
    ): Result<Track> = withContext(Dispatchers.IO) {
        val user = auth.currentUser ?: return@withContext Result.failure(IllegalStateException("Sign in required."))
        val prof = ensureAndGetProfile(user) ?: return@withContext Result.failure(IllegalStateException("Profile loading. Please try again."))
        if (prof.status != "active") {
            return@withContext Result.failure(IllegalStateException("Your account is suspended and cannot upload releases."))
        }
        val hasUploadPrivilege = prof.isPrivilegedAdmin || prof.role == "artist" ||
            prof.freeUploadAllowed || prof.freePremiumUpload || prof.freePremiumUploadSlots > 0
        if (!hasUploadPrivilege) {
            return@withContext Result.failure(IllegalStateException("Artist approval is required before uploading music."))
        }
        if (!_masterControls.value.allowUploads && !prof.isPrivilegedAdmin &&
            !prof.freeUploadAllowed && !prof.freePremiumUpload && prof.freePremiumUploadSlots <= 0
        ) {
            return@withContext Result.failure(IllegalStateException("Artist uploads are temporarily paused by Admin."))
        }

        val isVideo = mediaType == "video"
        if (!isVideo && canvasUri != null) {
            val durationMs = runCatching {
                val retriever = android.media.MediaMetadataRetriever()
                try {
                    retriever.setDataSource(context, canvasUri)
                    retriever.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
                } finally {
                    retriever.release()
                }
            }.getOrNull()
            if (durationMs == null || durationMs <= 0L) {
                return@withContext Result.failure(IllegalArgumentException("We could not read the selected Canvas video. Choose a valid MP4 or WebM file."))
            }
            if (durationMs > 10_150L) {
                return@withContext Result.failure(IllegalArgumentException("Canvas videos must be 10 seconds or shorter. Please trim the video and try again."))
            }
        }
        val trackId = "track_${System.currentTimeMillis()}_${user.uid.take(8)}"
        fun fileInfo(uri: Uri): Triple<String, Long, String> {
            var name = uri.lastPathSegment?.substringAfterLast('/')?.ifBlank { null } ?: "upload"
            var size = 0L
            runCatching {
                context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)
                    ?.use { cursor ->
                        if (cursor.moveToFirst()) {
                            val nameCol = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                            val sizeCol = cursor.getColumnIndex(OpenableColumns.SIZE)
                            if (nameCol >= 0) cursor.getString(nameCol)?.takeIf { it.isNotBlank() }?.let { name = it }
                            if (sizeCol >= 0 && !cursor.isNull(sizeCol)) size = cursor.getLong(sizeCol).coerceAtLeast(0L)
                        }
                    }
            }
            val mime = context.contentResolver.getType(uri).orEmpty().ifBlank {
                if (isVideo) "video/mp4" else "audio/mpeg"
            }
            return Triple(name, size, mime)
        }
        fun safeExtension(name: String, fallback: String): String {
            val ext = name.substringAfterLast('.', "").lowercase().filter { it.isLetterOrDigit() }
            return ext.takeIf { it.isNotBlank() && it.length <= 8 } ?: fallback
        }

        val mediaInfo = fileInfo(mediaUri)
        val mediaExtension = safeExtension(mediaInfo.first, if (isVideo) "mp4" else "mp3")
        val mediaStoragePathHint = if (isVideo) {
            "media/video/${user.uid}/$trackId.$mediaExtension"
        } else {
            "media/audio/${user.uid}/$trackId.$mediaExtension"
        }
        return@withContext try {
            val uploadedMedia = uploadUriWithVaultFallback(
                uri = mediaUri,
                bucketPath = mediaStoragePathHint,
                vaultFolder = if (isVideo) "videos" else "tracks",
                uploaderUid = user.uid,
                fileNameHint = mediaInfo.first,
                mimeTypeHint = mediaInfo.third,
                onProgress = { progress -> onProgress((progress * when { canvasUri != null && coverUri != null -> 72; canvasUri != null || coverUri != null -> 82; else -> 95 }) / 100) }
            )
            val mediaDownloadUrl = uploadedMedia.url
            val resolvedStoragePath = uploadedMedia.storagePath
            val resolvedFileName = uploadedMedia.fileName
            val resolvedContentType = uploadedMedia.mimeType
            val resolvedSizeBytes = maxOf(mediaInfo.second, uploadedMedia.sizeBytes)

            var coverDownloadUrl = ""
            var coverStoragePath = ""
            var coverFileName = ""
            var coverContentType = ""
            var coverSizeBytes = 0L
            if (coverUri != null) {
                val coverInfo = fileInfo(coverUri)
                val coverExtension = safeExtension(coverInfo.first, "jpg")
                val coverStoragePathHint = "media/images/${user.uid}/${trackId}_cover.$coverExtension"
                val uploadedCover = uploadUriWithVaultFallback(
                    uri = coverUri,
                    bucketPath = coverStoragePathHint,
                    vaultFolder = "covers",
                    uploaderUid = user.uid,
                    fileNameHint = coverInfo.first,
                    mimeTypeHint = coverInfo.third,
                    onProgress = { progress -> onProgress((if (canvasUri != null) 72 else 85) + (progress * (if (canvasUri != null) 17 else 14) / 100)) }
                )
                coverDownloadUrl = uploadedCover.url
                coverStoragePath = uploadedCover.storagePath
                coverFileName = uploadedCover.fileName
                coverContentType = uploadedCover.mimeType
                coverSizeBytes = maxOf(coverInfo.second, uploadedCover.sizeBytes)
            }

            var canvasDownloadUrl = ""
            if (!isVideo && canvasUri != null) {
                val canvasInfoBase = fileInfo(canvasUri)
                val canvasMime = context.contentResolver.getType(canvasUri).orEmpty().ifBlank { "video/mp4" }
                val canvasInfo = Triple(canvasInfoBase.first, canvasInfoBase.second, canvasMime)
                val canvasExtension = safeExtension(canvasInfo.first, "mp4")
                val uploadedCanvas = uploadUriWithVaultFallback(
                    uri = canvasUri,
                    bucketPath = "media/video/${user.uid}/${trackId}_canvas.$canvasExtension",
                    vaultFolder = "videos",
                    uploaderUid = user.uid,
                    fileNameHint = canvasInfo.first,
                    mimeTypeHint = canvasInfo.third,
                    onProgress = { progress -> onProgress(90 + (progress * 9 / 100)) }
                )
                canvasDownloadUrl = uploadedCanvas.url
            }

            val requireApproval = _masterControls.value.requireTrackApproval && !prof.isPrivilegedAdmin
            val initialStatus = if (requireApproval) "pending" else "approved"
            val resolvedArtistName = artistName.trim().ifBlank { prof.effectiveName }.ifBlank { "Kamweflex Artist" }.take(140)
            val resolvedUploaderName = prof.effectiveName.ifBlank { "Kamweflex Artist" }.take(140)
            val docData = mutableMapOf<String, Any>(
                "id" to trackId,
                "title" to title.trim().take(180),
                "artistName" to resolvedArtistName,
                "genre" to genre.trim().ifBlank { "Afrobeats" }.take(80),
                "year" to java.util.Calendar.getInstance().get(java.util.Calendar.YEAR).toString(),
                "duration" to "3:20",
                "description" to "",
                "mediaType" to if (isVideo) "video" else "audio",
                "audioUrl" to mediaDownloadUrl.take(1500),
                "originalAudioUrl" to mediaDownloadUrl.take(1500),
                "storagePath" to resolvedStoragePath,
                "fileName" to resolvedFileName.take(250),
                "contentType" to resolvedContentType.take(115),
                "sizeBytes" to resolvedSizeBytes,
                "uploaderId" to user.uid,
                "uploaderName" to resolvedUploaderName,
                "status" to initialStatus,
                "isPremium" to isPremium,
                "featured" to false,
                "flagged" to false,
                "rank" to (prof.tracksCount + 1L).coerceIn(0L, 10000L),
                "streams" to 0L,
                "downloads" to 0L,
                "kmCoinsEarned" to 0.0,
                "adminAclUids" to emptyList<String>(),
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (isVideo) docData["videoUrl"] = mediaDownloadUrl.take(1500)
            if (canvasDownloadUrl.isNotBlank()) docData["canvasVideoUrl"] = canvasDownloadUrl.take(1500)
            if (featuring.isNotBlank()) docData["featuring"] = featuring.trim().take(140)
            if (album.isNotBlank()) docData["album"] = album.trim().take(140)
            if (lyrics.isNotBlank()) docData["lyrics"] = lyrics.trim().take(5000)
            if (isPremium) docData["permanentRetention"] = true
            if (coverDownloadUrl.isNotBlank()) {
                docData["coverUrl"] = coverDownloadUrl.take(5000)
                docData["originalCoverUrl"] = coverDownloadUrl.take(5000)
                docData["coverStoragePath"] = coverStoragePath
                docData["coverFileName"] = coverFileName.take(250)
                docData["coverContentType"] = coverContentType.take(115)
                docData["coverSizeBytes"] = coverSizeBytes
            }

            val consumesFreeSlot = !prof.isPrivilegedAdmin &&
                prof.role != "artist" &&
                !prof.freeUploadAllowed &&
                !prof.freePremiumUpload &&
                prof.freePremiumUploadSlots > 0
            val userUpdates = mutableMapOf<String, Any>(
                "tracksCount" to FieldValue.increment(1L),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (consumesFreeSlot) {
                userUpdates["freePremiumUploadSlots"] = FieldValue.increment(-1L)
            }

            val trackRef = db.collection("tracks").document(trackId)
            val userRef = db.collection("users").document(user.uid)
            db.runBatch { batch ->
                batch.set(trackRef, docData)
                batch.update(userRef, userUpdates)
            }.await()

            realtimeSync.emitPlatformEvent("track_uploaded") {
                put("trackId", trackId)
                put("uploaderId", user.uid)
                put("status", initialStatus)
            }
            val created = Track(
                id = trackId,
                title = title.trim(),
                artistName = resolvedArtistName,
                featuring = featuring.trim(),
                album = album.trim(),
                genre = genre.trim(),
                coverUrl = coverDownloadUrl,
                originalCoverUrl = coverDownloadUrl,
                audioUrl = mediaDownloadUrl,
                originalAudioUrl = mediaDownloadUrl,
                videoUrl = if (isVideo) mediaDownloadUrl else "",
                canvasVideoUrl = canvasDownloadUrl,
                storagePath = resolvedStoragePath,
                coverStoragePath = coverStoragePath,
                mediaType = if (isVideo) "video" else "audio",
                isPremium = isPremium,
                status = initialStatus,
                uploaderId = user.uid,
                uploaderName = resolvedUploaderName,
                lyrics = lyrics.trim()
            )
            Result.success(created)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun persistDistributionRelease(record: TrackDistributionRecord): Result<Unit> {
        auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val trackId = record.trackId.trim()
        if (trackId.isBlank()) return Result.failure(IllegalArgumentException("Missing trackId"))
        return try {
            val platformList = record.platforms.take(20).map { entry ->
                buildMap<String, Any> {
                    put("platformId", entry.platformId)
                    put("platformName", entry.platformName)
                    put("status", entry.status)
                    if (entry.externalUrl.isNotBlank()) put("externalUrl", entry.externalUrl.take(1200))
                    if (entry.externalReleaseId.isNotBlank()) put("externalReleaseId", entry.externalReleaseId.take(200))
                    if (entry.note.isNotBlank()) put("note", entry.note.take(400))
                    if (entry.lastCheckedAtMs > 0L) put("lastCheckedAtMs", entry.lastCheckedAtMs)
                }
            }
            val payload = hashMapOf<String, Any>(
                "id" to trackId,
                "trackId" to trackId,
                "uploaderId" to record.uploaderId,
                "artistName" to record.artistName.ifBlank { "Kamweflex Artist" }.take(140),
                "title" to record.title.ifBlank { "Untitled Release" }.take(180),
                "isrc" to record.isrc.take(40),
                "upc" to record.upc.take(32),
                "ddexXmlUrl" to record.ddexXmlUrl.take(1500),
                "catalogFeedUrl" to record.catalogFeedUrl.take(1500),
                "aggregatorName" to record.aggregatorName.take(140),
                "overallStatus" to record.overallStatus,
                "platforms" to platformList,
                "adminAclUids" to emptyList<String>(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            val distRef = db.collection("distributionReleases").document(trackId)
            val existing = runCatching { distRef.get().await() }.getOrNull()
            if (existing != null && existing.exists()) {
                distRef.update(payload).await()
            } else {
                payload["createdAt"] = FieldValue.serverTimestamp()
                distRef.set(payload).await()
            }
            val updatedMap = _distributionReleases.value.toMutableMap()
            updatedMap[trackId] = record
            _distributionReleases.value = updatedMap
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    fun buildFallbackDistributionRecord(trackId: String): TrackDistributionRecord? {
        val track = _tracks.value.firstOrNull { it.id == trackId } ?: return null
        val hash = trackId.hashCode().toUInt().toString(16).uppercase().padStart(8, '0').take(7)
        val isrc = "NGKFX26$hash"
        val upc = "8901${Math.abs(trackId.hashCode()).toString().padStart(8, '0').take(8)}"
        val now = System.currentTimeMillis()
        val dspList = listOf(
            "spotify" to "Spotify",
            "apple_music" to "Apple Music",
            "audiomack" to "Audiomack",
            "boomplay" to "Boomplay",
            "youtube_music" to "YouTube Music",
            "deezer" to "Deezer",
            "tidal" to "Tidal",
            "amazon_music" to "Amazon Music",
            "tiktok" to "TikTok Sounds",
            "instagram" to "Instagram Audio",
            "shazam" to "Shazam",
            "pandora" to "Pandora",
            "anghami" to "Anghami",
            "jiosaavn" to "JioSaavn",
            "napster" to "Napster",
            "kamweflex" to "Kamweflex Showcase"
        ).map { (pid, pname) ->
            DistributionPlatformEntry(
                platformId = pid,
                platformName = pname,
                status = if (pid == "kamweflex") "live_verified" else "queued_ddex",
                externalUrl = if (pid == "kamweflex") "${KamweflexRuntimeConfig.apiBaseUrl.trimEnd('/')}/?track=$trackId" else "",
                note = if (pid == "kamweflex") "Live on Kamweflex" else "Queued for store delivery",
                lastCheckedAtMs = now
            )
        }
        return TrackDistributionRecord(
            id = trackId,
            trackId = trackId,
            uploaderId = track.uploaderId,
            artistName = track.artistName,
            title = track.title,
            isrc = isrc,
            upc = upc,
            overallStatus = "queued_ddex",
            platforms = dspList
        )
    }

    suspend fun updateManualDistributionLink(
        trackId: String,
        platformId: String,
        externalUrl: String
    ): Result<Unit> {
        val cleanUrl = externalUrl.trim()
        if (cleanUrl.isNotEmpty() &&
            !cleanUrl.startsWith("https://", ignoreCase = true) &&
            !cleanUrl.startsWith("http://", ignoreCase = true)
        ) {
            return Result.failure(IllegalArgumentException("Storefront link must start with https:// or http://"))
        }
        val base = _distributionReleases.value[trackId]
            ?: apiClient.distributeTrackGlobally(trackId)
            ?: buildFallbackDistributionRecord(trackId)
            ?: return Result.failure(IllegalStateException("Could not initialize distribution package first."))
        val now = System.currentTimeMillis()
        val updatedPlatforms = base.platforms.map { entry ->
            if (entry.platformId != platformId) entry
            else if (cleanUrl.isEmpty()) entry.copy(
                status = "queued_ddex",
                externalUrl = "",
                lastCheckedAtMs = now,
                note = "Storefront link cleared — queued for store delivery."
            ) else entry.copy(
                status = "live_verified",
                externalUrl = cleanUrl.take(1200),
                lastCheckedAtMs = now,
                note = "Artist-verified ${entry.platformName} link"
            )
        }
        val nextOverall = if (updatedPlatforms.any { it.status == "live_verified" }) {
            "live_verified"
        } else if (base.overallStatus == "live_verified") {
            "queued_ddex"
        } else {
            base.overallStatus
        }
        return persistDistributionRelease(
            base.copy(
                overallStatus = nextOverall,
                platforms = updatedPlatforms
            )
        )
    }

    suspend fun refreshLiveBroadcastFollowerCount(broadcastId: String) {
        val user = auth.currentUser ?: return
        if (broadcastId.isBlank()) return
        runCatching {
            val broadcastRef = db.collection("liveBroadcasts").document(broadcastId)
            val broadcast = broadcastRef.get().await()
            if (!broadcast.exists() || broadcast.getString("artistId") != user.uid) return@runCatching
            val followers = db.collection("userFollows")
                .whereEqualTo("followingId", user.uid)
                .get()
                .await()
                .documents
                .count { it.getString("status") == "active" }
                .toLong()
            broadcastRef.update(
                mapOf(
                    "followersCount" to followers,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
        }
    }

    suspend fun sendLiveHeartTap(
        broadcastId: String,
        count: Long = 1L,
        notifyHost: Boolean = true
    ): Boolean {
        val incrementBy = count.coerceIn(1L, 500L)
        val user = auth.currentUser ?: return false
        if (broadcastId.isBlank()) return false
        return try {
            val profile = _currentProfile.value
            val broadcastRef = db.collection("liveBroadcasts").document(broadcastId)
            broadcastRef.update(
                mapOf(
                    "totalLikes" to FieldValue.increment(incrementBy),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            if (notifyHost) {
                broadcastRef.collection("tapEvents").document(user.uid).set(
                    mapOf(
                        "displayName" to (profile?.effectiveName?.takeIf { it.isNotBlank() } ?: user.displayName ?: "Listener").take(120),
                        "createdAtMs" to System.currentTimeMillis(),
                        "tapCount" to FieldValue.increment(incrementBy)
                    ),
                    SetOptions.merge()
                ).await()
            }
            true
        } catch (_: Throwable) {
            false
        }
    }

    suspend fun repairTrackGenre(trackId: String, newGenre: String): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val cleanGenre = newGenre.trim().take(75)
        if (cleanGenre.isBlank() || cleanGenre == "All") {
            return Result.failure(IllegalArgumentException("Please select a valid genre."))
        }
        return try {
            db.collection("tracks").document(trackId)
                .update(
                    mapOf(
                        "genre" to cleanGenre,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
                .await()
            realtimeSync.emitPlatformEvent("track_moderated") {
                put("trackId", trackId)
                put("uploaderId", user.uid)
                put("genre", cleanGenre)
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun submitMediaRepairRequest(
        track: Track,
        proposedTitle: String,
        proposedArtistName: String,
        proposedFeaturing: String,
        proposedProducer: String,
        proposedAlbum: String,
        note: String,
        mediaUri: Uri?,
        coverUri: Uri?,
        canvasUri: Uri? = null,
        onProgress: (Int) -> Unit = {}
    ): Result<Unit> = withContext(Dispatchers.IO) {
        val user = auth.currentUser ?: return@withContext Result.failure(IllegalStateException("Sign in required."))
        val prof = ensureAndGetProfile(user) ?: return@withContext Result.failure(IllegalStateException("Profile loading. Please try again."))
        if (track.uploaderId != user.uid && !prof.isPrivilegedAdmin) {
            return@withContext Result.failure(IllegalStateException("Only the release creator can submit a media repair request."))
        }

        val cleanTitle = proposedTitle.trim()
        val cleanArtist = proposedArtistName.trim()
        val cleanFeat = proposedFeaturing.trim()
        val cleanProd = proposedProducer.trim()
        val cleanAlbum = proposedAlbum.trim()
        val cleanNote = note.trim().take(580)

        val titleChanged = cleanTitle.isNotEmpty() && cleanTitle != track.title
        val artistChanged = cleanArtist.isNotEmpty() && cleanArtist != track.artistName
        val featChanged = cleanFeat != track.featuring
        val prodChanged = cleanProd != track.producer
        val albumChanged = cleanAlbum != track.album

        if (mediaUri == null && coverUri == null && canvasUri == null && !titleChanged && !artistChanged && !featChanged && !prodChanged && !albumChanged) {
            return@withContext Result.failure(IllegalArgumentException("Edit a detail or select replacement media, cover artwork, or Canvas video."))
        }

        val isVideo = track.isVideo
        if (canvasUri != null) {
            if (isVideo) return@withContext Result.failure(IllegalArgumentException("Canvas videos can only be added to audio releases."))
            val durationMs = runCatching {
                val retriever = android.media.MediaMetadataRetriever()
                try {
                    retriever.setDataSource(context, canvasUri)
                    retriever.extractMetadata(android.media.MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
                } finally {
                    retriever.release()
                }
            }.getOrNull()
            if (durationMs == null || durationMs <= 0L) {
                return@withContext Result.failure(IllegalArgumentException("We could not read this Canvas video. Choose a valid video file."))
            }
            if (durationMs > 10_150L) {
                return@withContext Result.failure(IllegalArgumentException("Canvas videos must be 10 seconds or shorter."))
            }
        }
        val safeTrackPrefix = track.id.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(20).ifBlank { "track" }
        val reqId = "mrep_${safeTrackPrefix}_${System.currentTimeMillis()}"

        fun fileExt(uri: Uri, fallback: String): String {
            var name = uri.lastPathSegment?.substringAfterLast('/')?.ifBlank { null } ?: "file"
            runCatching {
                context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                    ?.use { c ->
                        if (c.moveToFirst()) {
                            val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                            if (idx >= 0) c.getString(idx)?.takeIf { it.isNotBlank() }?.let { name = it }
                        }
                    }
            }
            val ext = name.substringAfterLast('.', "").lowercase().filter { it.isLetterOrDigit() }
            return ext.takeIf { it.isNotBlank() && it.length <= 8 } ?: fallback
        }

        return@withContext try {
            var proposedMediaUrl = ""
            var proposedStoragePath = ""
            var proposedFileName = ""
            var proposedContentType = ""
            var proposedSizeBytes = 0L
            if (mediaUri != null) {
                val ext = fileExt(mediaUri, if (isVideo) "mp4" else "mp3")
                val mime = context.contentResolver.getType(mediaUri).orEmpty().ifBlank {
                    if (isVideo) "video/mp4" else "audio/mpeg"
                }
                val uploaded = uploadUriWithVaultFallback(
                    uri = mediaUri,
                    bucketPath = "media/${if (isVideo) "video" else "audio"}/${user.uid}/repair_${reqId}.$ext",
                    vaultFolder = if (isVideo) "videos" else "tracks",
                    uploaderUid = user.uid,
                    fileNameHint = "repair_${reqId}.$ext",
                    mimeTypeHint = mime,
                    onProgress = { progress ->
                        onProgress((progress * if (coverUri != null) 70 else 95) / 100)
                    }
                )
                proposedMediaUrl = uploaded.url.take(4800)
                proposedStoragePath = uploaded.storagePath
                proposedFileName = uploaded.fileName.take(250)
                proposedContentType = uploaded.mimeType.take(115)
                proposedSizeBytes = uploaded.sizeBytes
            }

            var proposedCoverUrl = ""
            var proposedCoverStoragePath = ""
            var proposedCoverFileName = ""
            var proposedCoverContentType = ""
            var proposedCoverSizeBytes = 0L
            if (coverUri != null) {
                val ext = fileExt(coverUri, "jpg")
                val mime = context.contentResolver.getType(coverUri).orEmpty().ifBlank { "image/jpeg" }
                val coverBase = if (mediaUri != null) 70 else 0
                val coverSpan = if (mediaUri != null) 26 else 95
                val uploadedCover = uploadUriWithVaultFallback(
                    uri = coverUri,
                    bucketPath = "media/images/${user.uid}/repair_${reqId}_cover.$ext",
                    vaultFolder = "covers",
                    uploaderUid = user.uid,
                    fileNameHint = "repair_${reqId}_cover.$ext",
                    mimeTypeHint = mime,
                    onProgress = { progress ->
                        onProgress(coverBase + (progress * coverSpan / 100))
                    }
                )
                proposedCoverUrl = uploadedCover.url.take(4800)
                proposedCoverStoragePath = uploadedCover.storagePath
                proposedCoverFileName = uploadedCover.fileName.take(250)
                proposedCoverContentType = uploadedCover.mimeType.take(115)
                proposedCoverSizeBytes = uploadedCover.sizeBytes
            }
            
            var proposedCanvasUrl = ""
            if (canvasUri != null) {
                val ext = fileExt(canvasUri, "mp4")
                val mime = context.contentResolver.getType(canvasUri).orEmpty().ifBlank { "video/mp4" }
                val uploadedCanvas = uploadUriWithVaultFallback(
                    uri = canvasUri,
                    bucketPath = "media/video/${user.uid}/repair_${reqId}_canvas.$ext",
                    vaultFolder = "videos",
                    uploaderUid = user.uid,
                    fileNameHint = "repair_${reqId}_canvas.$ext",
                    mimeTypeHint = mime,
                    onProgress = { progress ->
                        val base = if (mediaUri != null || coverUri != null) 85 else 0
                        onProgress(base + progress * (if (base > 0) 13 else 95) / 100)
                    }
                )
                proposedCanvasUrl = uploadedCanvas.url.take(4800)
            }
            onProgress(98)

            if (prof.isPrivilegedAdmin && track.uploaderId != user.uid) {
                val directUpdates = mutableMapOf<String, Any>(
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                if (titleChanged) directUpdates["title"] = cleanTitle.take(180)
                if (artistChanged) directUpdates["artistName"] = cleanArtist.take(140)
                if (featChanged) directUpdates["featuring"] = cleanFeat.take(140)
                if (prodChanged) directUpdates["producer"] = cleanProd.take(140)
                if (albumChanged) directUpdates["album"] = cleanAlbum.take(140)
                if (proposedMediaUrl.isNotBlank()) {
                    val shortUrl = proposedMediaUrl.take(1500)
                    directUpdates["audioUrl"] = shortUrl
                    directUpdates["originalAudioUrl"] = shortUrl
                    directUpdates["processedAudioUrl"] = shortUrl
                    if (isVideo) directUpdates["videoUrl"] = shortUrl
                    if (proposedStoragePath.isNotBlank()) directUpdates["storagePath"] = proposedStoragePath.take(490)
                    if (proposedFileName.isNotBlank()) directUpdates["fileName"] = proposedFileName
                    if (proposedContentType.isNotBlank()) directUpdates["contentType"] = proposedContentType
                    if (proposedSizeBytes > 0L) directUpdates["sizeBytes"] = proposedSizeBytes
                }
                if (proposedCoverUrl.isNotBlank()) {
                    directUpdates["coverUrl"] = proposedCoverUrl
                    directUpdates["originalCoverUrl"] = proposedCoverUrl
                    directUpdates["processedCoverUrl"] = proposedCoverUrl
                    if (proposedCoverStoragePath.isNotBlank()) directUpdates["coverStoragePath"] = proposedCoverStoragePath.take(490)
                    if (proposedCoverFileName.isNotBlank()) directUpdates["coverFileName"] = proposedCoverFileName
                    if (proposedCoverContentType.isNotBlank()) directUpdates["coverContentType"] = proposedCoverContentType
                    if (proposedCoverSizeBytes > 0L) directUpdates["coverSizeBytes"] = proposedCoverSizeBytes
                }
                if (proposedCanvasUrl.isNotBlank()) directUpdates["canvasVideoUrl"] = proposedCanvasUrl
                db.collection("tracks").document(track.id).update(directUpdates).await()
                realtimeSync.emitPlatformEvent("track_moderated") {
                    put("trackId", track.id)
                    put("repairedByAdmin", true)
                }
                return@withContext Result.success(Unit)
            }

            val curMedia = (if (isVideo) track.videoUrl.ifBlank { track.audioUrl } else track.audioUrl).take(4800)
            val activeAdminAclUids = runCatching {
                db.collection("users")
                    .whereEqualTo("status", "active")
                    .limit(500)
                    .get()
                    .await()
                    .documents
                    .mapNotNull { adminDoc ->
                        val role = adminDoc.getString("role").orEmpty()
                        val adminUid = adminDoc.getString("uid") ?: adminDoc.id
                        if (
                            role in listOf("admin", "auditor") &&
                            adminUid.matches(Regex("^[A-Za-z0-9_-]{1,128}$"))
                        ) adminUid else null
                    }
            }.getOrDefault(emptyList())
                .let { found ->
                    (found + if (prof.isPrivilegedAdmin) listOf(user.uid) else emptyList())
                        .distinct()
                        .take(20)
                }

        val payload = mutableMapOf<String, Any>(
                "id" to reqId,
                "trackId" to track.id,
                "trackTitle" to track.title.ifBlank { "Untitled Track" }.take(175),
                "artistId" to user.uid,
                "artistName" to prof.effectiveName.ifBlank { track.artistName }.ifBlank { "Kamweflex Artist" }.take(115),
                "mediaType" to if (isVideo) "video" else "audio",
                "currentMediaUrl" to curMedia,
                "status" to "pending",
                "chargedCoins" to 0,
                "adminAclUids" to activeAdminAclUids,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (track.resolvedCoverUrl.isNotBlank()) payload["currentCoverUrl"] = track.resolvedCoverUrl.take(4800)
            if (proposedMediaUrl.isNotBlank()) payload["proposedMediaUrl"] = proposedMediaUrl
            if (proposedStoragePath.isNotBlank()) payload["proposedStoragePath"] = proposedStoragePath.take(490)
            if (proposedCoverUrl.isNotBlank()) payload["proposedCoverUrl"] = proposedCoverUrl
            if (proposedCoverStoragePath.isNotBlank()) payload["proposedCoverStoragePath"] = proposedCoverStoragePath.take(490)
            if (proposedCanvasUrl.isNotBlank()) payload["proposedCanvasUrl"] = proposedCanvasUrl
            if (titleChanged) payload["proposedTitle"] = cleanTitle.take(180)
            if (artistChanged) payload["proposedArtistName"] = cleanArtist.take(140)
            if (featChanged) payload["proposedFeaturing"] = cleanFeat.take(140)
            if (prodChanged) payload["proposedProducer"] = cleanProd.take(140)
            if (albumChanged) payload["proposedAlbum"] = cleanAlbum.take(140)
            if (cleanNote.isNotBlank()) payload["note"] = cleanNote

            db.collection("mediaRepairRequests").document(reqId).set(payload).await()
            realtimeSync.emitPlatformEvent("media_repair_submitted") {
                put("trackId", track.id)
                put("reqId", reqId)
            }
            onProgress(100)
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun rejectMediaRepairRequest(reqId: String, reason: String): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val profile = ensureAndGetProfile(user)
            ?: return Result.failure(IllegalStateException("Admin profile is still loading."))
        if (!profile.isPrivilegedAdmin) {
            return Result.failure(IllegalStateException("Administrator access is required."))
        }
        val cleanReason = reason.trim().ifBlank { "Replacement media did not pass Admin quality review." }.take(580)
        return try {
            val ref = db.collection("mediaRepairRequests").document(reqId)
            var repairedTrackId = ""
            db.runTransaction { transaction ->
                val snap = transaction.get(ref)
                if (!snap.exists() || snap.getString("status") != "pending") {
                    throw IllegalStateException("This repair request is no longer pending.")
                }
                repairedTrackId = snap.getString("trackId").orEmpty()
                transaction.update(
                    ref,
                    mapOf(
                        "status" to "rejected",
                        "chargedCoins" to 0,
                        "rejectionReason" to cleanReason,
                        "reviewedBy" to user.uid,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }.await()
            realtimeSync.emitPlatformEvent("media_repair_reviewed") {
                put("reqId", reqId)
                put("trackId", repairedTrackId)
                put("status", "rejected")
                put("rejectionReason", cleanReason)
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun approveMediaRepairRequestFree(reqId: String): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val profile = ensureAndGetProfile(user)
            ?: return Result.failure(IllegalStateException("Admin profile is still loading."))
        if (!profile.isPrivilegedAdmin) {
            return Result.failure(IllegalStateException("Administrator access is required."))
        }
        return try {
            val requestRef = db.collection("mediaRepairRequests").document(reqId)
            var trackId = ""
            db.runTransaction { transaction ->
                val requestSnap = transaction.get(requestRef)
                if (!requestSnap.exists() || requestSnap.getString("status") != "pending") {
                    throw IllegalStateException("This repair request is no longer pending.")
                }
                trackId = requestSnap.getString("trackId").orEmpty()
                if (trackId.isBlank()) throw IllegalStateException("The repair request has no valid release ID.")
                val trackRef = db.collection("tracks").document(trackId)
                val trackSnap = transaction.get(trackRef)
                if (!trackSnap.exists()) throw IllegalStateException("The original release could not be found.")

                val patch = mutableMapOf<String, Any>("updatedAt" to FieldValue.serverTimestamp())
                requestSnap.getString("proposedMediaUrl")?.takeIf { it.isNotBlank() }?.let { mediaUrl ->
                    patch["audioUrl"] = mediaUrl.take(1450)
                    if (requestSnap.getString("mediaType") == "video") patch["videoUrl"] = mediaUrl.take(1450)
                }
                requestSnap.getString("proposedStoragePath")?.takeIf { it.isNotBlank() }?.let { patch["storagePath"] = it.take(1450) }
                requestSnap.getString("proposedCoverUrl")?.takeIf { it.isNotBlank() }?.let { patch["coverUrl"] = it.take(4800) }
                requestSnap.getString("proposedCoverStoragePath")?.takeIf { it.isNotBlank() }?.let { patch["coverStoragePath"] = it.take(1450) }
                requestSnap.getString("proposedCanvasUrl")?.takeIf { it.isNotBlank() }?.let { patch["canvasVideoUrl"] = it.take(4800) }
                requestSnap.getString("proposedTitle")?.takeIf { it.isNotBlank() }?.let { patch["title"] = it.take(180) }
                requestSnap.getString("proposedArtistName")?.takeIf { it.isNotBlank() }?.let { patch["artistName"] = it.take(140) }
                if (requestSnap.contains("proposedFeaturing")) patch["featuring"] = requestSnap.getString("proposedFeaturing").orEmpty().take(140)
                if (requestSnap.contains("proposedProducer")) patch["producer"] = requestSnap.getString("proposedProducer").orEmpty().take(140)
                if (requestSnap.contains("proposedAlbum")) patch["album"] = requestSnap.getString("proposedAlbum").orEmpty().take(140)
                if (patch.size == 1) throw IllegalStateException("This request contains no changes to apply.")

                transaction.update(trackRef, patch)
                transaction.update(
                    requestRef,
                    mapOf(
                        "status" to "approved",
                        "chargedCoins" to 0,
                        "reviewedBy" to user.uid,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }.await()
            realtimeSync.emitPlatformEvent("media_repair_reviewed") {
                put("reqId", reqId)
                put("trackId", trackId)
                put("status", "approved")
                put("chargedCoins", 0)
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun reviewSongLyrics(songId: String, decision: String, rejectionReason: String = ""): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val profile = ensureAndGetProfile(user) ?: return Result.failure(IllegalStateException("Admin profile is still loading."))
        if (!profile.isPrivilegedAdmin) return Result.failure(IllegalStateException("Administrator access is required."))
        if (decision !in listOf("published", "rejected")) return Result.failure(IllegalArgumentException("Choose a valid lyrics review decision."))
        val cleanReason = rejectionReason.trim().take(600)
        if (decision == "rejected" && cleanReason.length < 3) {
            return Result.failure(IllegalArgumentException("Enter a clear correction reason of at least 3 characters."))
        }
        return try {
            val lyricsRef = db.collection("songLyrics").document(songId)
            val trackRef = db.collection("tracks").document(songId)
            val nowIso = java.time.Instant.now().toString()
            db.runTransaction { transaction ->
                val lyricsSnap = transaction.get(lyricsRef)
                if (!lyricsSnap.exists() || lyricsSnap.getString("status") != "pending_review") {
                    throw IllegalStateException("This lyrics submission is no longer pending review.")
                }
                val trackSnap = if (decision == "published") transaction.get(trackRef) else null
                if (decision == "published" && trackSnap?.exists() != true) {
                    throw IllegalStateException("The linked release could not be found.")
                }
                val updates = mutableMapOf<String, Any>(
                    "status" to decision,
                    "approvalState" to if (decision == "published") "approved" else "rejected",
                    "reviewedBy" to user.uid,
                    "reviewedByName" to profile.effectiveName.take(120),
                    "rejectionReason" to if (decision == "rejected") cleanReason else "",
                    "updatedAtIso" to nowIso,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                if (decision == "published") {
                    updates["visibility"] = lyricsSnap.getString("visibility")?.ifBlank { "public" } ?: "public"
                    updates["approvedAtIso"] = nowIso
                    val plainLyrics = lyricsSnap.getString("lyricsText").orEmpty().take(5000)
                    if (plainLyrics.isNotBlank()) {
                        transaction.update(trackRef, mapOf(
                            "lyrics" to plainLyrics,
                            "updatedAt" to FieldValue.serverTimestamp()
                        ))
                    }
                }
                transaction.update(lyricsRef, updates)
            }.await()
            realtimeSync.emitPlatformEvent("song_lyrics_reviewed") {
                put("songId", songId)
                put("status", decision)
                put("reviewedBy", user.uid)
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun saveTrackPlainOrSyncedLyrics(
        track: Track,
        lyricsText: String,
        syncedLines: List<KaraokeLyricLine> = emptyList(),
        syncMethod: String = if (syncedLines.isNotEmpty()) "tap" else "manual",
        submitForReview: Boolean = true
    ): Result<String> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val prof = _currentProfile.value
        val isAdmin = prof?.isPrivilegedAdmin == true
        val clean = lyricsText.trim().take(18000)
        val normalizedSynced = syncedLines
            .filter { it.text.isNotBlank() && it.timestampSet && it.endMs > it.startMs }
            .sortedBy { it.startMs }
            .take(400)
            .mapIndexed { idx, line ->
                mapOf(
                    "id" to line.id.ifBlank { "ln_${idx + 1}" },
                    "text" to line.text.trim().take(240),
                    "startMs" to line.startMs.coerceAtLeast(0L),
                    "endMs" to maxOf(line.endMs, line.startMs + 400L)
                )
            }
        val targetStatus = when {
            !submitForReview -> "draft"
            isAdmin || !_karaokeRequireApproval.value -> "published"
            else -> "pending_review"
        }
        val approvalState = when (targetStatus) {
            "published" -> "approved"
            "pending_review" -> "pending"
            else -> "draft"
        }
        val validMethod = syncMethod.takeIf { it in listOf("ai", "tap", "manual", "word") } ?: "manual"
        val nowIso = java.time.Instant.now().toString()
        val activeAdminAclUids = runCatching {
            db.collection("users").whereEqualTo("status", "active").limit(500).get().await().documents.mapNotNull { adminDoc ->
                val role = adminDoc.getString("role").orEmpty()
                val scopes = adminDoc.get("assignedAdminScopes") as? List<*>
                val adminUid = adminDoc.getString("uid") ?: adminDoc.id
                if ((role == "admin" || !scopes.isNullOrEmpty()) && adminUid.matches(Regex("^[A-Za-z0-9_-]{1,128}$"))) adminUid else null
            }
        }.getOrDefault(emptyList()).let { found ->
            (found + if (isAdmin) listOf(user.uid) else emptyList()).distinct().take(20)
        }

        return try {
            val lyricsRef = db.collection("songLyrics").document(track.id)
            val existingSnap = runCatching { lyricsRef.get().await() }.getOrNull()
            val batch = db.batch()
            if (clean.isNotBlank() && (targetStatus == "published" || isAdmin)) {
                batch.update(
                    db.collection("tracks").document(track.id),
                    mapOf(
                        "lyrics" to clean.take(5000),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            }
            if (existingSnap != null && existingSnap.exists()) {
                val nextVersion = (existingSnap.getLong("version") ?: 1L) + 1L
                val updates = mutableMapOf<String, Any>(
                    "artistName" to track.artistName.ifBlank { prof?.effectiveName ?: "Kamweflex Artist" }.take(140),
                    "trackTitle" to track.title.ifBlank { "Kamweflex Track" }.take(180),
                    "lyricsText" to clean,
                    "syncedLyrics" to normalizedSynced,
                    "synchronizationMethod" to validMethod,
                    "language" to "English",
                    "status" to targetStatus,
                    "approvalState" to approvalState,
                    "hasManualEdits" to true,
                    "lastEditedByUid" to user.uid,
                    "lastEditedByName" to (prof?.effectiveName ?: "Kamweflex Artist").take(120),
                    "lastEditedByRole" to if (isAdmin) "admin" else "artist",
                    "version" to nextVersion,
                    "updatedAtIso" to nowIso,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                if (targetStatus == "pending_review") updates["submittedAtIso"] = nowIso
                if (targetStatus == "published") updates["approvedAtIso"] = nowIso
                batch.update(lyricsRef, updates)
            } else {
                val createMap = mutableMapOf<String, Any>(
                    "songId" to track.id,
                    "artistId" to track.uploaderId.ifBlank { user.uid },
                    "artistName" to track.artistName.ifBlank { prof?.effectiveName ?: "Kamweflex Artist" }.take(140),
                    "trackTitle" to track.title.ifBlank { "Kamweflex Track" }.take(180),
                    "lyricsText" to clean,
                    "syncedLyrics" to normalizedSynced,
                    "synchronizationMethod" to validMethod,
                    "language" to "English",
                    "status" to targetStatus,
                    "approvalState" to approvalState,
                    "hasManualEdits" to true,
                    "lastEditedByUid" to user.uid,
                    "lastEditedByName" to (prof?.effectiveName ?: "Kamweflex Artist").take(120),
                    "lastEditedByRole" to if (isAdmin) "admin" else "artist",
                    "adminAclUids" to activeAdminAclUids,
                    "version" to 1,
                    "updatedAtIso" to nowIso,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                if (targetStatus == "pending_review") createMap["submittedAtIso"] = nowIso
                if (targetStatus == "published") createMap["approvedAtIso"] = nowIso
                batch.set(lyricsRef, createMap)
            }
            batch.commit().await()
            realtimeSync.emitPlatformEvent("song_lyrics_updated") {
                put("songId", track.id)
                put("status", targetStatus)
            }
            Result.success(targetStatus)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun moderateTrackStatus(trackId: String, newStatus: String, reason: String = ""): Result<Unit> {
        return try {
            val updates = mutableMapOf<String, Any>(
                "status" to newStatus,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (reason.isNotBlank()) updates["rejectionReason"] = reason.take(600)
            db.collection("tracks").document(trackId).update(updates).await()
            realtimeSync.emitPlatformEvent("track_moderated") {
                put("trackId", trackId)
                put("status", newStatus)
            }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun reviewArtistVerificationRequest(request: ArtistVerificationRequestItem, decision: String): Result<Unit> {
        val user = auth.currentUser ?: return Result.failure(IllegalStateException("Sign in required."))
        val profile = ensureAndGetProfile(user) ?: return Result.failure(IllegalStateException("Admin profile is still loading."))
        if (!profile.isPrivilegedAdmin) return Result.failure(IllegalStateException("Administrator access is required."))
        if (decision != "approved" && decision != "rejected") return Result.failure(IllegalArgumentException("Invalid review decision."))
        if (request.id.isBlank() || request.userId.isBlank()) return Result.failure(IllegalArgumentException("Invalid verification request."))
        return try {
            val requestRef = db.collection("verificationRequests").document(request.id)
            val userRef = db.collection("users").document(request.userId)
            db.runTransaction { transaction ->
                val requestSnap = transaction.get(requestRef)
                val userSnap = transaction.get(userRef)
                if (!requestSnap.exists() || requestSnap.getString("status") != "pending") {
                    throw IllegalStateException("This artist request is no longer pending.")
                }
                if (!userSnap.exists()) throw IllegalStateException("The applicant account could not be found.")
                val applicantRole = userSnap.getString("role").orEmpty()
                val applicantScopes = userSnap.get("assignedAdminScopes") as? List<*>
                if (applicantRole == "admin" || !applicantScopes.isNullOrEmpty()) {
                    throw IllegalStateException("Admin accounts cannot be processed as artist applicants.")
                }
                transaction.update(requestRef, mapOf("status" to decision, "updatedAt" to FieldValue.serverTimestamp()))
                val userUpdates = mutableMapOf<String, Any>(
                    "artistActivationStatus" to decision,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                if (decision == "approved") {
                    userUpdates["role"] = "artist"
                    userUpdates["artistVerified"] = true
                    userUpdates["stageName"] = request.stageName.take(115)
                }
                transaction.update(userRef, userUpdates)
            }.await()
            val noticeId = "msg_ver_${System.currentTimeMillis()}_${request.userId.takeLast(6)}"
            val noticeBody = if (decision == "approved") {
                "Congratulations \"${request.stageName}\"! Your KamweFlex account has been approved as an Artist / Creator. You can now access artist features."
            } else {
                "Your Artist / Creator request for \"${request.stageName}\" was not approved yet. Please review your details and submit a new request when ready."
            }
            runCatching {
                db.collection("messages").document(noticeId).set(
                    mapOf(
                        "id" to noticeId,
                        "artistId" to request.userId,
                        "artistName" to request.stageName.take(115),
                        "senderId" to user.uid,
                        "senderName" to profile.effectiveName.take(115),
                        "senderRole" to "admin",
                        "body" to noticeBody.take(1450),
                        "read" to false,
                        "createdAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            realtimeSync.emitPlatformEvent("user_role_updated") {
                put("userId", request.userId)
                put("role", if (decision == "approved") "artist" else "unchanged")
                put("artistActivationStatus", decision)
            }
            _verificationRequests.value = _verificationRequests.value.filterNot { it.id == request.id }
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    suspend fun toggleArtistVerification(uid: String, verify: Boolean): Result<Unit> {
        return try {
            db.collection("users").document(uid).update(
                mapOf(
                    "role" to if (verify) "artist" else "listener",
                    "artistVerified" to verify,
                    "artistActivationStatus" to if (verify) "approved" else "rejected",
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(Unit)
        } catch (t: Throwable) {
            Result.failure(t)
        }
    }

    private suspend fun uploadUriWithVaultFallback(
        uri: Uri,
        bucketPath: String,
        vaultFolder: String,
        uploaderUid: String,
        fileNameHint: String,
        mimeTypeHint: String,
        onProgress: (Int) -> Unit = {}
    ): VaultUploadResult {
        // All new Android uploads use the same canonical Firestore Media Vault as the website.
        // Keep bucketPath in the signature for compatibility with existing callers; legacy
        // Firebase Storage objects remain readable through the existing resolver.
        val staged = KamweflexMediaVault.stageUriToTempFile(
            context = context,
            uri = uri,
            folder = vaultFolder,
            preferredFileName = fileNameHint,
            preferredMimeType = mimeTypeHint
        ).getOrThrow()

        var vaultHandedOff = false
        return try {
            vaultHandedOff = true
            KamweflexMediaVault.uploadStagedFileToMediaVault(
                context = context,
                staged = staged,
                folder = vaultFolder,
                uploaderUid = uploaderUid,
                onProgress = onProgress
            ).getOrThrow()
        } finally {
            if (!vaultHandedOff) {
                runCatching { if (staged.file.exists()) staged.file.delete() }
            }
        }
    }

    suspend fun markNotificationRead(notifId: String) {
        val uid = auth.currentUser?.uid ?: return
        if (notifId.isBlank()) return
        notificationReadStateCache.add(notifId)
        mergeNotifications()
        runCatching {
            db.collection("users").document(uid)
                .collection("notificationStates").document(notifId)
                .set(
                    mapOf(
                        "userId" to uid,
                        "notifId" to notifId,
                        "read" to true,
                        "readAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    ),
                    SetOptions.merge()
                )
                .await()
        }
        val target = _notifications.value.firstOrNull { it.id == notifId }
        if (target != null && target.recipientUid == uid) {
            runCatching {
                db.collection("userNotifications").document(notifId)
                    .update("read", true)
                    .await()
            }
        }
    }

    /**
     * Resolve media paths written by the website against the SAME configured Firebase Storage bucket
     * only when records use raw bucket object paths (instead of HTTPS URLs or Firestore Vault refs).
     */
    private fun needsBucketLookup(rawValue: String, fallbackStoragePath: String): Boolean {
        val clean = rawValue.trim()
        if (clean.startsWith("https://", true) ||
            clean.startsWith("http://", true) ||
            clean.startsWith("/", true) ||
            clean.startsWith("firestore://", true)
        ) {
            return false
        }
        val effective = clean.ifBlank { fallbackStoragePath.trim() }
        if (effective.isBlank() || effective.startsWith("firestore://", true)) return false
        return !storageBucketUnavailable
    }

    private fun cacheTrackWithBucketMedia(
        track: Track,
        target: MutableMap<String, Track>,
        isStillCurrent: () -> Boolean = { true }
    ) {
        target[track.id] = track
        val rawAudio = track.audioUrl.ifBlank {
            track.processedAudioUrl.ifBlank { track.originalAudioUrl }
        }
        val rawCover = track.coverUrl.ifBlank {
            track.processedCoverUrl.ifBlank { track.originalCoverUrl }
        }
        val resolveAudio = needsBucketLookup(rawAudio, track.storagePath)
        val resolveVideo = track.isVideo && needsBucketLookup(track.videoUrl, track.storagePath)
        val resolveCanvas = track.canvasVideoUrl.isNotBlank() && needsBucketLookup(track.canvasVideoUrl, "")
        val resolveCover = needsBucketLookup(rawCover, track.coverStoragePath)
        if (!resolveAudio && !resolveVideo && !resolveCanvas && !resolveCover) {
            return
        }

        scope.launch {
            var resolved = track
            if (resolveAudio) {
                val audioPath = rawAudio.trim().ifBlank { track.storagePath }
                val audioUrl = resolveExistingBucketObject(audioPath)
                if (audioUrl.isNotBlank()) resolved = resolved.copy(audioUrl = audioUrl)
            }
            if (resolveVideo) {
                val videoPath = track.videoUrl.trim().ifBlank { resolved.audioUrl.ifBlank { track.storagePath } }
                val videoUrl = resolveExistingBucketObject(videoPath)
                if (videoUrl.isNotBlank()) resolved = resolved.copy(videoUrl = videoUrl)
            }
            if (resolveCanvas) {
                val canvasUrl = resolveExistingBucketObject(track.canvasVideoUrl.trim())
                if (canvasUrl.isNotBlank()) resolved = resolved.copy(canvasVideoUrl = canvasUrl)
            }
            if (resolveCover) {
                val coverPath = rawCover.trim().ifBlank { track.coverStoragePath }
                val coverUrl = resolveExistingBucketObject(coverPath)
                if (coverUrl.isNotBlank()) resolved = resolved.copy(coverUrl = coverUrl)
            }

            if (resolved != track && isStillCurrent()) {
                target[track.id] = resolved
                rebuildMergedTracks()
            }
        }
    }

    private suspend fun resolveExistingBucketObject(rawPath: String): String {
        val cleanPath = rawPath.trim()
            .removePrefix("gs://${BuildConfig.FIREBASE_STORAGE_BUCKET}/")
            .trimStart('/')
        if (cleanPath.isBlank() || cleanPath.startsWith("firestore://", true)) return ""
        if (cleanPath.startsWith("https://", true) || cleanPath.startsWith("http://", true)) {
            return cleanPath
        }
        if (storageBucketUnavailable) return ""
        return runCatching {
            storage.reference.child(cleanPath).downloadUrl.await().toString()
        }.onFailure { error ->
            android.util.Log.w("KamweflexStorage", "Could not resolve bucket object path: $cleanPath", error)
        }.getOrDefault("")
    }

    private fun rebuildMergedTracks() {
        val merged = LinkedHashMap<String, Track>()
        approvedTracksCache.values.forEach { merged[it.id] = it }
        ownTracksCache.values.forEach { merged[it.id] = it }
        adminTracksCache.values.forEach { merged[it.id] = it }
        _tracks.value = merged.values.sortedByDescending { it.createdAtMs }
        scheduleBootstrapCacheSave()
    }

    private fun rebuildMergedLyrics() {
        val merged = LinkedHashMap<String, SongLyricsRecord>()
        publishedLyricsCache.values.forEach { merged[it.songId] = it }
        ownLyricsCache.values.forEach { merged[it.songId] = it }
        adminLyricsCache.values.forEach { merged[it.songId] = it }
        _songLyricsMap.value = merged
    }

    private fun mergeNotifications() {
        val map = LinkedHashMap<String, UserNotificationItem>()
        personalNotifCache.forEach { item ->
            map[item.id] = item.copy(read = item.read || notificationReadStateCache.contains(item.id))
        }
        broadcastNotifCache.forEach { item ->
            if (!map.containsKey(item.id)) {
                map[item.id] = item.copy(read = item.read || notificationReadStateCache.contains(item.id))
            }
        }
        _notifications.value = map.values.sortedByDescending { it.createdAtMs }
    }

    private fun parseTrack(doc: DocumentSnapshot): Track? {
        val title = doc.get("title")?.toString()?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        if (isQuarantinedCatalogTrack(doc.id, title)) return null
        val origAudio = doc.getString("originalAudioUrl") ?: ""
        val procAudio = doc.getString("processedAudioUrl") ?: ""
        val audio = (doc.getString("audioUrl") ?: "").ifBlank { procAudio.ifBlank { origAudio } }
        val video = doc.getString("videoUrl") ?: ""
        val rawMediaType = (doc.getString("mediaType") ?: "").trim().lowercase()
        val resolvedMediaType = when {
            rawMediaType == "video" || rawMediaType == "audio" -> rawMediaType
            video.isNotBlank() -> "video"
            else -> "audio"
        }
        val normalizedStatus = (doc.getString("status") ?: "approved").trim().lowercase().ifBlank { "approved" }
        return Track(
            id = doc.id,
            title = title,
            artistName = doc.getString("artistName") ?: "Kamweflex Artist",
            featuring = doc.getString("featuring") ?: "",
            producer = doc.getString("producer") ?: "",
            album = doc.getString("album") ?: "",
            genre = doc.getString("genre") ?: "Afrobeats",
            year = doc.get("year")?.toString() ?: "2025",
            coverUrl = doc.getString("coverUrl") ?: "",
            originalCoverUrl = doc.getString("originalCoverUrl") ?: "",
            processedCoverUrl = doc.getString("processedCoverUrl") ?: "",
            audioUrl = audio,
            originalAudioUrl = origAudio,
            processedAudioUrl = procAudio,
            videoUrl = video,
            canvasVideoUrl = doc.getString("canvasVideoUrl") ?: "",
            storagePath = doc.getString("storagePath") ?: "",
            coverStoragePath = doc.getString("coverStoragePath") ?: "",
            mediaType = resolvedMediaType,
            duration = doc.get("duration")?.toString() ?: "3:00",
            bitrate = "320kbps",
            streams = safeLong(doc, "streams", 0L),
            downloads = safeLong(doc, "downloads", 0L),
            kmCoinsEarned = safeDouble(doc, "kmCoinsEarned", 0.0),
            isPremium = doc.getBoolean("isPremium") ?: false,
            isFeatured = doc.getBoolean("featured") ?: false,
            isTrending = safeLong(doc, "streams", 0L) >= 10L,
            flagged = doc.getBoolean("flagged") ?: false,
            status = normalizedStatus,
            rejectionReason = doc.getString("rejectionReason") ?: "",
            uploaderId = doc.getString("uploaderId") ?: "",
            uploaderName = doc.getString("uploaderName") ?: "Kamweflex Artist",
            lyrics = doc.getString("lyrics") ?: "",
            createdAtMs = safeTimestampMs(doc, "createdAt", System.currentTimeMillis())
        )
    }

    private fun parseSongLyrics(doc: DocumentSnapshot): SongLyricsRecord? {
        val songId = doc.getString("songId") ?: doc.id
        @Suppress("UNCHECKED_CAST")
        val rawArr = doc.get("syncedLyrics") as? List<Map<String, Any?>>
        val lines = rawArr?.mapIndexedNotNull { idx, item ->
            val txt = item["text"]?.toString()?.trim().orEmpty()
            if (txt.isEmpty() || item["timestampSet"] == false) null
            else {
                val startMs = (item["startMs"] as? Number)?.toLong() ?: 0L
                val endMs = (item["endMs"] as? Number)?.toLong() ?: (startMs + 3000L)
                @Suppress("UNCHECKED_CAST")
                val rawWords = item["words"] as? List<Map<String, Any?>>
                val words = rawWords?.mapNotNull { w ->
                    val wt = w["text"]?.toString()?.trim().orEmpty()
                    if (wt.isEmpty()) null
                    else KaraokeWordTiming(
                        text = wt,
                        startMs = (w["startMs"] as? Number)?.toLong() ?: startMs,
                        endMs = (w["endMs"] as? Number)?.toLong() ?: endMs
                    )
                } ?: emptyList()
                KaraokeLyricLine(
                    id = item["id"]?.toString() ?: "l_$idx",
                    text = txt,
                    startMs = startMs,
                    endMs = endMs,
                    words = words
                )
            }
        }?.sortedBy { it.startMs } ?: emptyList()

        return SongLyricsRecord(
            id = doc.id,
            songId = songId,
            artistId = doc.getString("artistId") ?: "",
            songTitle = doc.getString("trackTitle") ?: doc.getString("songTitle") ?: "",
            artistName = doc.getString("artistName") ?: "",
            lyricsText = doc.getString("lyricsText") ?: "",
            syncedLyrics = lines,
            status = doc.getString("status") ?: "published",
            approvalState = doc.getString("approvalState") ?: "approved",
            rejectionReason = doc.getString("rejectionReason") ?: "",
            syncStatus = doc.getString("lastAiSyncStatus") ?: doc.getString("syncStatus") ?: "synced",
            syncMode = doc.getString("synchronizationMethod") ?: doc.getString("syncMode") ?: "ai",
            language = doc.getString("language") ?: "English",
            updatedAtMs = safeTimestampMs(doc, "updatedAt", 0L)
        )
    }

    private fun parseUserPublicProfile(doc: DocumentSnapshot, fallbackEmail: String?): UserPublicProfile {
        val rawRole = doc.getString("role") ?: "listener"
        val isSuper = fallbackEmail.equals(SUPER_ADMIN_EMAIL, ignoreCase = true)
        return UserPublicProfile(
            uid = doc.getString("uid") ?: doc.id,
            displayName = doc.getString("displayName") ?: "Kamweflex User",
            stageName = doc.getString("stageName") ?: "",
            avatarUrl = doc.getString("avatarUrl") ?: "",
            bio = doc.getString("bio") ?: "",
            country = doc.getString("country") ?: "Nigeria",
            genre = doc.getString("genre") ?: "Afrobeats",
            role = if (isSuper) "admin" else rawRole,
            status = doc.getString("status") ?: "active",
            artistVerified = (doc.getBoolean("artistVerified") ?: false) || isSuper,
            artistActivationStatus = doc.getString("artistActivationStatus") ?: "none",
            kmCoins = safeDouble(doc, "kmCoins", 0.0),
            nonWithdrawableCoins = safeDouble(doc, "nonWithdrawableCoins", 0.0),
            favoritesCount = safeLong(doc, "favoritesCount", 0L),
            tracksCount = safeLong(doc, "tracksCount", 0L),
            freeUploadAllowed = doc.getBoolean("freeUploadAllowed") ?: false,
            freePremiumUpload = doc.getBoolean("freePremiumUpload") ?: false,
            freePremiumUploadSlots = safeLong(doc, "freePremiumUploadSlots", 0L),
            lastDepositTxId = doc.getString("lastDepositTxId") ?: "",
            updatedAtMs = safeTimestampMs(doc, "updatedAt", 0L)
        )
    }

    private fun parseTransaction(doc: DocumentSnapshot): TransactionRecord? {
        val type = doc.getString("type") ?: return null
        return TransactionRecord(
            id = doc.id,
            userId = doc.getString("userId") ?: "",
            userName = doc.getString("userName") ?: "",
            type = type,
            amountCoins = safeDouble(doc, "amountCoins", 0.0),
            amountNaira = safeDouble(doc, "amountNaira", 0.0),
            status = doc.getString("status") ?: "completed",
            description = doc.getString("payoutDestination") ?: doc.getString("reference") ?: type,
            reference = doc.getString("reference") ?: doc.id,
            bankName = doc.getString("bankName") ?: "",
            accountNumber = doc.getString("accountNumber") ?: "",
            accountName = doc.getString("accountName") ?: "",
            verifiedAccountName = doc.getString("verifiedAccountName") ?: "",
            rejectionReason = doc.getString("rejectionReason") ?: "",
            payoutTransferStatus = doc.getString("payoutTransferStatus") ?: "",
            payoutTransferReference = doc.getString("payoutTransferReference") ?: "",
            payoutTransferMessage = doc.getString("payoutTransferMessage") ?: "",
            createdAtMs = safeTimestampMs(doc, "createdAt", System.currentTimeMillis())
        )
    }

    private fun parseLiveBroadcast(doc: DocumentSnapshot): LiveBroadcastSession? {
        val status = doc.getString("status") ?: return null
        if (status != "live" && status != "ended") return null
        val categoryVal = doc.getString("category")?.ifBlank { null } ?: "Music Showcase"
        @Suppress("UNCHECKED_CAST")
        val mutedList = (doc.get("mutedUserIds") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
        @Suppress("UNCHECKED_CAST")
        val blockedList = (doc.get("blockedUserIds") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
        val startedMs = safeLong(doc, "startedAtMs", 0L).takeIf { it > 0L }
            ?: safeTimestampMs(doc, "createdAt", System.currentTimeMillis())
        val endedMs = safeLong(doc, "endedAtMs", 0L).takeIf { it > 0L }
            ?: safeTimestampMs(doc, "endedAt", 0L)
        val heartbeatMs = safeLong(doc, "lastHeartbeatMs", 0L).takeIf { it > 0L }
            ?: safeLong(doc, "startedAtMs", 0L).takeIf { it > 0L }
            ?: safeTimestampMs(doc, "updatedAt", 0L)
        val viewersCount = safeLong(doc, "viewerCount", 0L)
        val peakCount = safeLong(doc, "peakViewerCount", viewersCount)
        return LiveBroadcastSession(
            id = doc.id,
            roomId = doc.getString("roomId") ?: doc.id,
            artistId = doc.getString("artistId") ?: "",
            artistName = doc.getString("artistName") ?: "Kamweflex Artist",
            artistAvatarUrl = resolveKamweflexUrl(doc.getString("artistAvatarUrl")),
            artistVerified = true,
            title = doc.getString("title") ?: "Live Session",
            description = doc.getString("description") ?: "",
            genre = categoryVal,
            category = categoryVal,
            mode = if (doc.getBoolean("hasVideo") == false) "audio" else "video",
            status = status,
            visibility = doc.getString("visibility")?.takeIf { it == "private" } ?: "public",
            viewerCount = viewersCount.toInt(),
            totalLikes = safeLong(doc, "totalLikes", 0L).toInt(),
            followersCount = safeLong(doc, "followersCount", 0L),
            totalGiftsCoins = safeDouble(doc, "totalGiftsCoins", 0.0),
            thumbnailUrl = resolveKamweflexUrl(doc.getString("artistAvatarUrl")),
            startedAtMs = startedMs,
            endedAtMs = endedMs,
            lastHeartbeatMs = heartbeatMs,
            endedReason = doc.getString("endedReason") ?: "",
            pinnedCommentId = doc.getString("pinnedCommentId") ?: "",
            pinnedCommentText = doc.getString("pinnedCommentText") ?: "",
            pinnedCommentAuthor = doc.getString("pinnedCommentAuthor") ?: "",
            mutedUserIds = mutedList,
            blockedUserIds = blockedList,
            peakViewerCount = peakCount.toInt(),
            isLiveNow = status == "live",
            cameraFacing = doc.getString("cameraFacing") ?: "front",
            hasAudio = doc.getBoolean("hasAudio") ?: true,
            nowPlayingTrackId = doc.getString("nowPlayingTrackId") ?: "",
            nowPlayingTrackTitle = doc.getString("nowPlayingTrackTitle") ?: "",
            nowPlayingArtistName = doc.getString("nowPlayingArtistName") ?: "",
            nowPlayingCoverUrl = resolveKamweflexUrl(doc.getString("nowPlayingCoverUrl")),
            nowPlayingStartedAtMs = safeLong(doc, "nowPlayingStartedAtMs", 0L),
            nowPlayingPositionMs = safeLong(doc, "nowPlayingPositionMs", 0L),
            nowPlayingPaused = doc.getBoolean("nowPlayingPaused") ?: false,
            activeChallengeId = doc.getString("activeChallengeId") ?: "",
            maxStageGuests = safeLong(doc, "maxStageGuests", 1000L).toInt().coerceIn(1, 1000),
            durationSec = safeLong(doc, "durationSec", 0L),
            commentsCount = safeLong(doc, "commentsCount", 0L),
            challengesCount = safeLong(doc, "challengesCount", 0L),
            guestsCount = safeLong(doc, "guestsCount", 0L),
            songRequestsCount = safeLong(doc, "songRequestsCount", 0L)
        )
    }

    private fun parseNotification(doc: DocumentSnapshot): UserNotificationItem? {
        val title = doc.getString("title") ?: return null
        @Suppress("UNCHECKED_CAST")
        val reads = (doc.get("readByUids") as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
        return UserNotificationItem(
            id = doc.id,
            recipientUid = doc.getString("recipientUid") ?: "all",
            category = doc.getString("category") ?: "announcement",
            title = title,
            body = doc.getString("body") ?: "",
            imageUrl = resolveKamweflexUrl(doc.getString("imageUrl")),
            relatedTrackId = doc.getString("relatedTrackId") ?: "",
            deepLinkPage = doc.getString("deepLinkPage") ?: "home",
            read = doc.getBoolean("read") ?: false,
            readByUids = reads,
            createdAtMs = safeTimestampMs(doc, "createdAt", System.currentTimeMillis())
        )
    }

    private fun safeTimestampMs(doc: DocumentSnapshot, field: String, fallback: Long = 0L): Long {
        val raw = runCatching { doc.get(field) }.getOrNull() ?: return fallback
        return when (raw) {
            is com.google.firebase.Timestamp -> raw.toDate().time
            is Number -> raw.toLong()
            is String -> parseIsoDateMs(raw) ?: fallback
            is java.util.Date -> raw.time
            else -> fallback
        }
    }

    private fun parseIsoDateMs(raw: String): Long? {
        val clean = raw.trim()
        if (clean.isEmpty()) return null
        clean.toLongOrNull()?.let { return it }
        val patterns = arrayOf(
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ss'Z'",
            "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
            "yyyy-MM-dd'T'HH:mm:ssXXX",
            "yyyy-MM-dd'T'HH:mm:ss",
            "yyyy-MM-dd"
        )
        for (pattern in patterns) {
            val parsed = runCatching {
                java.text.SimpleDateFormat(pattern, java.util.Locale.US).apply {
                    timeZone = java.util.TimeZone.getTimeZone("UTC")
                    isLenient = true
                }.parse(clean)?.time
            }.getOrNull()
            if (parsed != null) return parsed
        }
        return null
    }

    private fun safeLong(doc: DocumentSnapshot, field: String, fallback: Long = 0L): Long {
        val raw = runCatching { doc.get(field) }.getOrNull() ?: return fallback
        return when (raw) {
            is Number -> raw.toLong()
            is String -> raw.trim().toLongOrNull() ?: fallback
            else -> fallback
        }
    }

    private fun safeDouble(doc: DocumentSnapshot, field: String, fallback: Double = 0.0): Double {
        val raw = runCatching { doc.get(field) }.getOrNull() ?: return fallback
        return when (raw) {
            is Number -> raw.toDouble()
            is String -> raw.trim().toDoubleOrNull() ?: fallback
            else -> fallback
        }
    }

    private fun parseDistributionDoc(doc: DocumentSnapshot): TrackDistributionRecord? {
        val trackId = doc.getString("trackId") ?: doc.id
        if (trackId.isBlank()) return null
        @Suppress("UNCHECKED_CAST")
        val rawPlatforms = doc.get("platforms") as? List<Map<String, Any?>>
        val platforms = rawPlatforms?.mapNotNull { item ->
            val pid = item["platformId"]?.toString()?.trim().orEmpty()
            if (pid.isEmpty()) null
            else DistributionPlatformEntry(
                platformId = pid,
                platformName = item["platformName"]?.toString()?.ifBlank { pid } ?: pid,
                status = item["status"]?.toString() ?: "queued_ddex",
                externalUrl = item["externalUrl"]?.toString().orEmpty(),
                externalReleaseId = item["externalReleaseId"]?.toString().orEmpty(),
                note = item["note"]?.toString().orEmpty(),
                lastCheckedAtMs = (item["lastCheckedAtMs"] as? Number)?.toLong() ?: 0L
            )
        } ?: emptyList()

        return TrackDistributionRecord(
            id = doc.id,
            trackId = trackId,
            uploaderId = doc.getString("uploaderId") ?: "",
            artistName = doc.getString("artistName") ?: "Kamweflex Artist",
            title = doc.getString("title") ?: "Untitled Release",
            isrc = doc.getString("isrc") ?: "",
            upc = doc.getString("upc") ?: "",
            ddexXmlUrl = doc.getString("ddexXmlUrl") ?: "",
            catalogFeedUrl = doc.getString("catalogFeedUrl") ?: "",
            aggregatorName = doc.getString("aggregatorName")?.replace("DDEX ERN 4.3 Engine", "Global Distribution") ?: "Kamweflex Global Distribution",
            overallStatus = doc.getString("overallStatus") ?: "queued_ddex",
            platforms = platforms
        )
    }

    private fun defaultGiftCatalog(): List<GiftCatalogItem> = listOf(
        GiftCatalogItem("gift_heart", "Heart", "❤️", "Popular", 10.0, "floating_hearts", true, "Show pure love", 1),
        GiftCatalogItem("gift_rose", "Rose", "🌹", "Popular", 20.0, "floating_hearts", true, "Stage rose", 2),
        GiftCatalogItem("gift_music_note", "Music Note", "🎵", "Music", 50.0, "sparkle", true, "Hype the beat", 4),
        GiftCatalogItem("gift_microphone", "Microphone", "🎤", "Music", 75.0, "confetti", true, "Studio mic salute", 5),
        GiftCatalogItem("gift_crown", "Crown", "👑", "Royal", 150.0, "confetti", true, "Crown the artist", 6),
        GiftCatalogItem("gift_diamond", "Diamond", "💎", "Luxury", 250.0, "fireworks", true, "Spotlight burst", 7),
        GiftCatalogItem("gift_tulip", "Tulip", "🌷", "Popular", 15.0, "floating_hearts", true, "Send tulip to the room", 8),
        GiftCatalogItem("gift_sunflower", "Sunflower", "🌻", "Popular", 25.0, "sparkle", true, "Send sunflower to the room", 9),
        GiftCatalogItem("gift_kiss", "Kiss", "💋", "Popular", 30.0, "floating_hearts", true, "Send kiss to the room", 10),
        GiftCatalogItem("gift_star", "Star", "⭐", "Popular", 35.0, "sparkle", true, "Send star to the room", 11),
        GiftCatalogItem("gift_clap", "Clap", "👏", "Popular", 15.0, "confetti", true, "Send clap to the room", 12),
        GiftCatalogItem("gift_fire", "Fire", "🔥", "Popular", 40.0, "fireworks", true, "Send fire to the room", 13),
        GiftCatalogItem("gift_party_popper", "Party Popper", "🎉", "Popular", 45.0, "confetti", true, "Send party popper to the room", 14),
        GiftCatalogItem("gift_balloon", "Balloon", "🎈", "Popular", 25.0, "floating_hearts", true, "Send balloon to the room", 15),
        GiftCatalogItem("gift_butterfly", "Butterfly", "🦋", "Popular", 55.0, "sparkle", true, "Send butterfly to the room", 16),
        GiftCatalogItem("gift_rainbow", "Rainbow", "🌈", "Popular", 60.0, "fireworks", true, "Send rainbow to the room", 17),
        GiftCatalogItem("gift_drum", "Drum", "🥁", "Music", 65.0, "confetti", true, "Send drum to the room", 18),
        GiftCatalogItem("gift_guitar", "Guitar", "🎸", "Music", 90.0, "sparkle", true, "Send guitar to the room", 19),
        GiftCatalogItem("gift_headphones", "Headphones", "🎧", "Music", 80.0, "floating_hearts", true, "Send headphones to the room", 20),
        GiftCatalogItem("gift_piano", "Piano", "🎹", "Music", 100.0, "confetti", true, "Send piano to the room", 21),
        GiftCatalogItem("gift_saxophone", "Saxophone", "🎷", "Music", 110.0, "sparkle", true, "Send saxophone to the room", 22),
        GiftCatalogItem("gift_violin", "Violin", "🎻", "Music", 115.0, "sparkle", true, "Send violin to the room", 23),
        GiftCatalogItem("gift_trumpet", "Trumpet", "🎺", "Music", 95.0, "confetti", true, "Send trumpet to the room", 24),
        GiftCatalogItem("gift_speaker", "Speaker", "🔊", "Music", 70.0, "fireworks", true, "Send speaker to the room", 25),
        GiftCatalogItem("gift_cassette", "Cassette", "📼", "Music", 85.0, "sparkle", true, "Send cassette to the room", 26),
        GiftCatalogItem("gift_vinyl", "Vinyl", "💿", "Music", 120.0, "fireworks", true, "Send vinyl to the room", 27),
        GiftCatalogItem("gift_silver_crown", "Silver Crown", "🤴", "Royal", 180.0, "confetti", true, "Send silver crown to the room", 28),
        GiftCatalogItem("gift_queen_crown", "Queen Crown", "👸", "Royal", 190.0, "confetti", true, "Send queen crown to the room", 29),
        GiftCatalogItem("gift_throne", "Throne", "🪑", "Royal", 220.0, "fireworks", true, "Send throne to the room", 30),
        GiftCatalogItem("gift_castle", "Castle", "🏰", "Royal", 300.0, "fireworks", true, "Send castle to the room", 31),
        GiftCatalogItem("gift_royal_orb", "Royal Orb", "🔮", "Royal", 260.0, "sparkle", true, "Send royal orb to the room", 32),
        GiftCatalogItem("gift_sceptre", "Sceptre", "🪄", "Royal", 240.0, "sparkle", true, "Send sceptre to the room", 33),
        GiftCatalogItem("gift_royal_lion", "Royal Lion", "🦁", "Royal", 280.0, "fireworks", true, "Send royal lion to the room", 34),
        GiftCatalogItem("gift_royal_phoenix", "Royal Phoenix", "🦚", "Royal", 320.0, "fireworks", true, "Send royal phoenix to the room", 35),
        GiftCatalogItem("gift_golden_trophy", "Golden Trophy", "🏆", "Royal", 350.0, "confetti", true, "Send golden trophy to the room", 36),
        GiftCatalogItem("gift_medal", "Medal", "🏅", "Royal", 200.0, "sparkle", true, "Send medal to the room", 37),
        GiftCatalogItem("gift_gold_bar", "Gold Bar", "🥇", "Luxury", 400.0, "fireworks", true, "Send gold bar to the room", 38),
        GiftCatalogItem("gift_sports_car", "Sports Car", "🏎️", "Luxury", 500.0, "fireworks", true, "Send sports car to the room", 39),
        GiftCatalogItem("gift_yacht", "Yacht", "🛥️", "Luxury", 650.0, "fireworks", true, "Send yacht to the room", 40),
        GiftCatalogItem("gift_private_jet", "Private Jet", "✈️", "Luxury", 800.0, "fireworks", true, "Send private jet to the room", 41),
        GiftCatalogItem("gift_rocket", "Rocket", "🚀", "Luxury", 450.0, "fireworks", true, "Send rocket to the room", 42),
        GiftCatalogItem("gift_money_bag", "Money Bag", "💰", "Luxury", 380.0, "confetti", true, "Send money bag to the room", 43),
        GiftCatalogItem("gift_gem", "Gem", "💠", "Luxury", 420.0, "sparkle", true, "Send gem to the room", 44),
        GiftCatalogItem("gift_watch", "Watch", "⌚", "Luxury", 360.0, "sparkle", true, "Send watch to the room", 45),
        GiftCatalogItem("gift_champagne", "Champagne", "🍾", "Luxury", 390.0, "confetti", true, "Send champagne to the room", 46),
        GiftCatalogItem("gift_planet", "Planet", "🪐", "Luxury", 700.0, "fireworks", true, "Send planet to the room", 47),
        GiftCatalogItem("gift_unicorn", "Unicorn", "🦄", "Popular", 130.0, "sparkle", true, "Send unicorn to the room", 48),
        GiftCatalogItem("gift_panda", "Panda", "🐼", "Popular", 75.0, "floating_hearts", true, "Send panda to the room", 49),
        GiftCatalogItem("gift_lion", "Lion", "🦁", "Popular", 160.0, "fireworks", true, "Send lion to the room", 50),
        GiftCatalogItem("gift_eagle", "Eagle", "🦅", "Popular", 140.0, "sparkle", true, "Send eagle to the room", 51),
    )

    companion object {
        private const val SUPER_ADMIN_EMAIL = "davidfarauwa1@gmail.com"
    }
}

private class FirebaseAuthStateListenerAdapter(
    private val onChanged: (FirebaseUser?) -> Unit
) : com.google.firebase.auth.FirebaseAuth.AuthStateListener {
    override fun onAuthStateChanged(auth: com.google.firebase.auth.FirebaseAuth) {
        onChanged(auth.currentUser)
    }
}

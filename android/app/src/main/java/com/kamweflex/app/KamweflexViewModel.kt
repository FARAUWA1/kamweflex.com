package com.kamweflex.app

import android.app.Application
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import coil.Coil
import coil.request.CachePolicy
import coil.request.ImageRequest
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.UserProfileChangeRequest
import com.google.firebase.messaging.FirebaseMessaging
import com.kamweflex.app.live.KamweflexLiveRtcManager
import com.kamweflex.app.live.KamweflexLiveVoiceEffectsProcessor
import com.kamweflex.app.live.KamweflexVoiceMicTest
import com.kamweflex.app.live.KamweflexLivePreviewController
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

enum class ToastTone { INFO, SUCCESS, WARNING, ERROR }

data class AppToastMessage(
    val id: Long = System.currentTimeMillis(),
    val text: String,
    val tone: ToastTone = ToastTone.INFO
)

class KamweflexViewModel(application: Application) : AndroidViewModel(application) {

    private val visitorId = "and_${Build.MODEL.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(24)}_${android.provider.Settings.Secure.getString(application.contentResolver, android.provider.Settings.Secure.ANDROID_ID).orEmpty().take(12)}"
    val apiClient = KamweflexApiClient()
    val realtimeSync = KamweflexRealtimeSync()
    val repository = KamweflexRepository(application, realtimeSync, apiClient)
    val paymentEngine = KamweflexPaymentEngine(apiClient, repository)
    val appUpdater = KamweflexAppUpdater(application)
    private val voiceEffectsProcessor = KamweflexLiveVoiceEffectsProcessor()
    private val voiceMicTest = KamweflexVoiceMicTest(application, voiceEffectsProcessor)
    val liveRtcManager = KamweflexLiveRtcManager(
        application,
        KamweflexFirebase.db,
        voiceEffectsProcessor = voiceEffectsProcessor,
        liveKitTokenFetcher = { broadcastId ->
            val profName = repository.currentProfile.value?.let { p ->
                p.stageName.ifBlank { p.displayName }
            }.orEmpty().ifBlank { repository.currentUser.value?.displayName.orEmpty() }
            apiClient.fetchLiveKitToken(broadcastId, profName)
        }
    )
    private val livePreviewController = KamweflexLivePreviewController(application) { broadcastId ->
        val participantName = repository.currentProfile.value?.let { p ->
            p.stageName.ifBlank { p.displayName }
        }.orEmpty().ifBlank { "Live Preview" }
        apiClient.fetchLiveKitToken(broadcastId, participantName)
    }
    val liveKitBroadcastPreview = livePreviewController.preview
    fun showLiveBroadcastPreview(broadcastId: String, artistUid: String) {
        livePreviewController.show(broadcastId, artistUid)
    }
    fun stopLiveBroadcastPreview() {
        livePreviewController.stop()
    }

    val voicePitchState = voiceEffectsProcessor.pitchState
    val voiceAutoTuneEngineReady = voiceEffectsProcessor.autoTuneEngineReady
    val voiceAutoTuneEngineFailed = voiceEffectsProcessor.autoTuneEngineFailed
    val rtcEglContext = liveRtcManager.eglContext
    val rtcLocalVideoTrack = liveRtcManager.localVideoTrack
    val rtcRemoteVideoTracks = liveRtcManager.remoteVideoTracks
    val liveKitRoom = liveRtcManager.liveKitRoom
    val liveKitLocalVideoTrack = liveRtcManager.liveKitLocalVideoTrack
    val liveKitRemoteVideoTracks = liveRtcManager.liveKitRemoteVideoTracks
    val liveKitModeActive = liveRtcManager.liveKitModeActive
    val rtcPeerConnectionState = liveRtcManager.peerConnectionState

    val currentUser = repository.currentUser
    val currentProfile = repository.currentProfile
    val privateInfo = repository.privateInfo
    val allTracks = repository.tracks
    val allUsers = repository.allUsers
    val songLyricsMap = repository.songLyricsMap
    val favoriteIds = repository.favoriteIds
    val followedArtistIds = repository.followedArtistIds
    val playlists = repository.playlists
    val streamCharges = repository.streamCharges
    val transactions = repository.transactions
    val verificationRequests = repository.verificationRequests
    val liveBroadcasts = repository.liveBroadcasts
    val recentLiveBroadcasts = repository.recentLiveBroadcasts
    val activeBroadcastComments = repository.activeBroadcastComments
    val activeBroadcastViewers = repository.activeBroadcastViewers
    val activeBroadcastGuests = repository.activeBroadcastGuests
    val activeBroadcastChallenges = repository.activeBroadcastChallenges
    val activeBroadcastSongRequests = repository.activeBroadcastSongRequests
    val repairRequests = repository.repairRequests
    val karaokeRequireApproval = repository.karaokeRequireApproval
    val giftCatalog = repository.giftCatalog
    val notifications = repository.notifications
    val socialPosts = repository.socialPosts
    val themeSettings = repository.themeSettings
    val distributionReleases = repository.distributionReleases
    val masterControls = repository.masterControls
    val coinEconomy = repository.coinEconomy
    val loadingCatalog = repository.loadingCatalog
    val catalogError = repository.catalogError
    val onlineUsers = realtimeSync.onlineUsers
    val wsConnected = realtimeSync.connected
    val playerSnapshot = KamweflexPlaybackBus.snapshot
    val sleepTimerMinutes = KamweflexPlaybackBus.sleepTimerMinutes
    val offlineTracks = KamweflexMediaCache.offlineTracks

    val approvedAudioTracks: StateFlow<List<Track>> = allTracks.map { list ->
        list.filter { it.status == "approved" && !it.isVideo }
    }.stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val approvedVideos: StateFlow<List<Track>> = allTracks.map { list ->
        list.filter { it.status == "approved" && it.isVideo }
    }.stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())
    val activeBroadcastTapNames = repository.activeBroadcastTapNames

    private data class NavHistoryEntry(
        val page: KamweflexPage,
        val artistTarget: Pair<String, String>? = null,
        val albumName: String? = null
    )

    private val navHistory = ArrayDeque<NavHistoryEntry>()

    private val _activePage = MutableStateFlow(KamweflexPage.HOME)
    val activePage: StateFlow<KamweflexPage> = _activePage.asStateFlow()

    private val _soundstageViewAllOpen = MutableStateFlow(false)
    val soundstageViewAllOpen: StateFlow<Boolean> = _soundstageViewAllOpen.asStateFlow()

    private val _darkThemeOverride = MutableStateFlow<Boolean?>(null)
    val darkThemeOverride: StateFlow<Boolean?> = _darkThemeOverride.asStateFlow()

    private val _playerExpanded = MutableStateFlow(false)
    val playerExpanded: StateFlow<Boolean> = _playerExpanded.asStateFlow()

    private val _selectedVideo = MutableStateFlow<Track?>(null)
    val selectedVideo: StateFlow<Track?> = _selectedVideo.asStateFlow()

    private val _selectedArtistTarget = MutableStateFlow<Pair<String, String>?>(null)
    val selectedArtistTarget: StateFlow<Pair<String, String>?> = _selectedArtistTarget.asStateFlow()

    private val _selectedBroadcastId = MutableStateFlow<String?>(null)
    val selectedBroadcastId: StateFlow<String?> = _selectedBroadcastId.asStateFlow()

    private val _selectedAlbumName = MutableStateFlow<String?>(null)
    val selectedAlbumName: StateFlow<String?> = _selectedAlbumName.asStateFlow()

    private val _showAuthModal = MutableStateFlow(false)
    val showAuthModal: StateFlow<Boolean> = _showAuthModal.asStateFlow()

    private val _showWalletModal = MutableStateFlow(false)
    val showWalletModal: StateFlow<Boolean> = _showWalletModal.asStateFlow()

    private val _walletInitialTab = MutableStateFlow("deposit")
    val walletInitialTab: StateFlow<String> = _walletInitialTab.asStateFlow()

    private val _walletJumpNonce = MutableStateFlow(0L)
    val walletJumpNonce: StateFlow<Long> = _walletJumpNonce.asStateFlow()

    private val _studioJumpTarget = MutableStateFlow(StudioJumpTarget.RELEASES)
    val studioJumpTarget: StateFlow<StudioJumpTarget> = _studioJumpTarget.asStateFlow()

    private val _studioJumpNonce = MutableStateFlow(0L)
    val studioJumpNonce: StateFlow<Long> = _studioJumpNonce.asStateFlow()

    private val _playlistPickerTrack = MutableStateFlow<Track?>(null)
    val playlistPickerTrack: StateFlow<Track?> = _playlistPickerTrack.asStateFlow()

    private sealed interface PendingPostLoginJump {
        data class Wallet(val tab: String) : PendingPostLoginJump
        data class Studio(val target: StudioJumpTarget) : PendingPostLoginJump
    }

    private var pendingPostLoginJump: PendingPostLoginJump? = null

    private val _toastMessage = MutableStateFlow<AppToastMessage?>(null)
    val toastMessage: StateFlow<AppToastMessage?> = _toastMessage.asStateFlow()

    private val _pendingPaystackRef = MutableStateFlow<String?>(null)
    val pendingPaystackRef: StateFlow<String?> = _pendingPaystackRef.asStateFlow()

    private val _banksList = MutableStateFlow<List<PaystackBankItem>>(emptyList())
    val banksList: StateFlow<List<PaystackBankItem>> = _banksList.asStateFlow()

    private val _appUpdateState = MutableStateFlow<AppUpdateState>(AppUpdateState.Idle)
    val appUpdateState: StateFlow<AppUpdateState> = _appUpdateState.asStateFlow()

    private val _showUpdateDialog = MutableStateFlow(false)
    val showUpdateDialog: StateFlow<Boolean> = _showUpdateDialog.asStateFlow()

    private val freeCreditedSessionTracks = mutableSetOf<String>()

    private var liveHeartbeatJob: Job? = null
    private var liveJoinedBroadcastId: String? = null
    private var liveJoinedAtMs: Long = 0L
    private var stageBackingTrackId: String? = null
    private var heartFlushJob: Job? = null
    private var pendingHeartBroadcastId: String? = null
    private var pendingHeartCount: Long = 0L
    private var pendingHeartNotifyHost = false
    private val _localPendingLikes = MutableStateFlow<Map<String, Long>>(emptyMap())
    val localPendingLikes: StateFlow<Map<String, Long>> = _localPendingLikes.asStateFlow()
    private var updateDownloadJob: Job? = null
    private var awaitingInstallPermissionApk: Pair<AppUpdateInfo, File>? = null
    private var lastPrefetchedCoverSignature: String = ""
    private var tapEventsAttachedForId: String? = null
    private val _guestUseFrontCamera = MutableStateFlow(true)
    val guestUseFrontCamera: StateFlow<Boolean> = _guestUseFrontCamera.asStateFlow()
    private val _rtcMediaSyncTick = MutableStateFlow(0L)
    private val fcmAuthStateListener = FirebaseAuth.AuthStateListener { firebaseAuth ->
        if (firebaseAuth.currentUser != null) refreshFcmToken()
    }

    init {
        KamweflexPlaybackBus.connect(application)
        KamweflexFirebase.auth.addAuthStateListener(fcmAuthStateListener)
        refreshFcmToken()
        // Check the official main-branch release feed on each app launch.
        // An available update opens the in-app installer flow; no prompt is shown when current.
        viewModelScope.launch {
            delay(3_500L)
            checkForAppUpdate(silent = false, notifyUpToDate = false, showErrorDialogOnFailure = false)
        }
        repository.start()
        realtimeSync.start()
        viewModelScope.launch(Dispatchers.IO) {
            approvedAudioTracks.collectLatest { list ->
                if (list.isEmpty()) return@collectLatest
                val urls = KamweflexMediaVault.selectStartupCoverPrefetchUrls(list, limit = 12)
                val sig = urls.joinToString("|")
                if (sig.isNotBlank() && sig != lastPrefetchedCoverSignature) {
                    lastPrefetchedCoverSignature = sig
                    val appCtx = getApplication<Application>()
                    val loader = Coil.imageLoader(appCtx)
                    val nonVaultUrls = urls.filter { extractVaultMediaId(it, null) == null }
                    val vaultUrls = urls.filter { extractVaultMediaId(it, null) != null }
                    nonVaultUrls.forEach { coverUrl ->
                        loader.enqueue(
                            ImageRequest.Builder(appCtx)
                                .data(coverUrl)
                                .size(384)
                                .memoryCachePolicy(CachePolicy.ENABLED)
                                .diskCachePolicy(CachePolicy.ENABLED)
                                .build()
                        )
                    }
                    if (vaultUrls.isNotEmpty()) {
                        KamweflexMediaVault.prewarmVaultCovers(appCtx, list, limit = 8)
                        vaultUrls.forEach { coverUrl ->
                            loader.enqueue(
                                ImageRequest.Builder(appCtx)
                                    .data(coverUrl)
                                    .size(384)
                                    .memoryCachePolicy(CachePolicy.ENABLED)
                                    .diskCachePolicy(CachePolicy.ENABLED)
                                    .build()
                            )
                        }
                    }
                }
            }
        }
        viewModelScope.launch {
            delay(2600L)
            checkForAppUpdate(silent = true)
        }

        viewModelScope.launch {
            combine(
                _selectedBroadcastId,
                liveBroadcasts,
                currentUser,
                activeBroadcastGuests,
                activeBroadcastViewers,
                _guestUseFrontCamera,
                _rtcMediaSyncTick
            ) { values ->
                @Suppress("UNCHECKED_CAST")
                // A minimized or backgrounded live remains joined. Keep its RTC
                // publisher/subscriber session alive until the explicit Exit action.
                val broadcastId = (values[0] as String?) ?: liveJoinedBroadcastId
                @Suppress("UNCHECKED_CAST")
                val broadcasts = values[1] as List<LiveBroadcastSession>
                val user = values[2] as com.google.firebase.auth.FirebaseUser?
                @Suppress("UNCHECKED_CAST")
                val guests = values[3] as List<LiveStageGuest>
                @Suppress("UNCHECKED_CAST")
                val viewers = values[4] as List<LiveBroadcastViewer>
                val guestFront = values[5] as Boolean

                val room = if (broadcastId.isNullOrBlank()) null else broadcasts.firstOrNull { it.id == broadcastId }
                val uid = user?.uid
                if (broadcastId.isNullOrBlank() || room == null || uid.isNullOrBlank()) {
                    tapEventsAttachedForId = null
                    liveRtcManager.leaveSession()
                } else {
                    val isHost = room.artistId == uid
                    if (isHost && tapEventsAttachedForId != broadcastId) {
                        tapEventsAttachedForId = broadcastId
                        repository.observeBroadcastTapEvents(broadcastId)
                    }
                    val onStageGuests = guests.filter { it.status == "on_stage" }
                    val selfGuest = onStageGuests.firstOrNull { it.uid == uid }
                    val isPublisher = isHost || selfGuest != null
                    val camEnabled = if (isHost) room.mode != "audio" else (selfGuest?.cameraEnabled == true)
                    val micEnabled = if (isHost) room.hasAudio else (selfGuest?.micMuted == false)
                    val useFront = if (isHost) room.cameraFacing != "back" else guestFront
                    val broadcasterUids = buildSet {
                        if (room.artistId.isNotBlank()) add(room.artistId)
                        onStageGuests.forEach { if (it.uid.isNotBlank()) add(it.uid) }
                    }
                    val viewerUids = viewers.mapNotNull { it.uid.takeIf { id -> id.isNotBlank() } }.toSet()
                    liveRtcManager.syncSession(
                        broadcastId = broadcastId,
                        currentUid = uid,
                        isPublisher = isPublisher,
                        cameraEnabled = camEnabled,
                        micEnabled = micEnabled,
                        useFrontCamera = useFront,
                        broadcasterUids = broadcasterUids,
                        viewerUids = viewerUids
                    )
                }
            }.collectLatest { }
        }

        viewModelScope.launch {
            KamweflexPlaybackBus.playbackTicks.collectLatest { tick ->
                val (_, unlocked25) = apiClient.reportPlaybackProgress(
                    trackId = tick.track.id,
                    deltaPlayedSec = tick.deltaSec,
                    durationSec = tick.durationSec,
                    playbackRate = tick.playbackRate,
                    sessionId = tick.sessionId
                )
                val dur = tick.durationSec
                if (tick.track.isPremium && dur > 5.0) {
                    val pct = (tick.positionSec / dur) * 100.0
                    val paidPct = streamCharges.value[tick.track.id]?.highestMilestonePaid ?: 0
                    when {
                        pct >= 96.0 && paidPct < 100 -> repository.processPremiumMilestone(tick.track, 100)
                        pct >= 75.0 && paidPct < 75 -> repository.processPremiumMilestone(tick.track, 75)
                        pct >= 50.0 && paidPct < 50 -> repository.processPremiumMilestone(tick.track, 50)
                        (pct >= 25.0 || unlocked25) && paidPct < 25 -> repository.processPremiumMilestone(tick.track, 25)
                    }
                } else if (!tick.track.isPremium && tick.positionSec >= 8.0) {
                    val key = "${tick.sessionId}:${tick.track.id}"
                    if (freeCreditedSessionTracks.add(key)) {
                        repository.creditFreeStream(tick.track)
                    }
                }
            }
        }

        viewModelScope.launch {
            KamweflexPlaybackBus.completedTracks.collectLatest { comp ->
                if (comp.track.isPremium) {
                    repository.processPremiumMilestone(comp.track, 100)
                }
            }
        }

        viewModelScope.launch {
            currentProfile.collectLatest { prof ->
                pushRealtimePresence(prof, activePage.value, playerSnapshot.value.currentTrack)
            }
        }
        viewModelScope.launch {
            while (isActive) {
                pushRealtimePresence(currentProfile.value, activePage.value, playerSnapshot.value.currentTrack)
                delay(25_000L)
            }
        }
        viewModelScope.launch {
            repository.adminPresenceCommand.collectLatest { command ->
                if (command != null) {
                    val notice = when (command.actionType) {
                        "kick_sync" -> command.message.ifBlank { "An administrator requested that you leave the sync session." }
                        "mute_call" -> command.message.ifBlank { "An administrator updated your call permissions." }
                        "force_disconnect" -> command.message.ifBlank { "An administrator requested that this session disconnect." }
                        else -> listOf(command.title, command.message).filter { it.isNotBlank() }.joinToString("\n")
                            .ifBlank { "You have a new message from Kamweflex Admin." }
                    }
                    pushToast(notice, if (command.actionType == "notify") ToastTone.INFO else ToastTone.WARNING)
                    repository.acknowledgeAdminPresenceCommand(visitorId, command.id)
                }
            }
        }
    }

    override fun onCleared() {
        stopVoiceMicTest()
        KamweflexFirebase.auth.removeAuthStateListener(fcmAuthStateListener)
        livePreviewController.stop()
        liveRtcManager.leaveSession()
        repository.stop()
        realtimeSync.stop()
        super.onCleared()
    }

    private fun refreshFcmToken() {
        runCatching {
            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { token ->
                    KamweflexFirebaseMessagingService.persistToken(getApplication(), token)
                }
        }
    }

    fun pushToast(text: String, tone: ToastTone = ToastTone.INFO) {
        _toastMessage.value = AppToastMessage(text = text, tone = tone)
    }

    fun dismissToast() {
        _toastMessage.value = null
    }

    fun retryCatalogSync() {
        viewModelScope.launch {
            val ok = repository.retryCatalogSync()
            if (!ok) {
                val err = repository.catalogError.value
                    ?: "Catalog sync is still waiting for cloud response. Please try again shortly."
                pushToast(err, ToastTone.WARNING)
            } else if (approvedAudioTracks.value.isNotEmpty() || allTracks.value.isNotEmpty()) {
                pushToast("Catalog synced from Kamweflex Cloud!", ToastTone.SUCCESS)
            }
        }
    }

    fun navigateTo(page: KamweflexPage, pushHistory: Boolean = true) {
        val currentPage = _activePage.value
        if (pushHistory && page != currentPage) {
            navHistory.addLast(
                NavHistoryEntry(
                    page = currentPage,
                    artistTarget = _selectedArtistTarget.value,
                    albumName = _selectedAlbumName.value
                )
            )
            if (navHistory.size > 30) navHistory.removeFirst()
        }
        if (page != KamweflexPage.HOME) {
            _soundstageViewAllOpen.value = false
        }
        _activePage.value = page
        // Navigating to Profile, Music, Home, or another page must not end a live
        // broadcast. Only the explicit Live Room Exit action may stop the session.
        pushRealtimePresence(currentProfile.value, page, playerSnapshot.value.currentTrack)
    }

    fun navigateBack(): Boolean {
        if (_showUpdateDialog.value) {
            _showUpdateDialog.value = false
            return true
        }
        if (_playlistPickerTrack.value != null) {
            _playlistPickerTrack.value = null
            return true
        }
        if (_showWalletModal.value) {
            _showWalletModal.value = false
            return true
        }
        if (_showAuthModal.value) {
            _showAuthModal.value = false
            return true
        }
        if (_selectedVideo.value != null) {
            _selectedVideo.value = null
            return true
        }
        if (_playerExpanded.value) {
            _playerExpanded.value = false
            return true
        }
        if (_activePage.value == KamweflexPage.HOME && _soundstageViewAllOpen.value) {
            _soundstageViewAllOpen.value = false
            return true
        }
        if (_activePage.value == KamweflexPage.LIVE_TV && !_selectedBroadcastId.value.isNullOrBlank()) {
            // System Back navigates away without disconnecting the live room.
            // The visible Exit and Minimize controls remain the only room actions
            // that can end or hide the live session.
            if (navHistory.isNotEmpty()) {
                val prev = navHistory.removeLast()
                _selectedArtistTarget.value = prev.artistTarget
                _selectedAlbumName.value = prev.albumName
                _activePage.value = prev.page
                pushRealtimePresence(currentProfile.value, prev.page, playerSnapshot.value.currentTrack)
            } else {
                _activePage.value = KamweflexPage.HOME
                pushRealtimePresence(currentProfile.value, KamweflexPage.HOME, playerSnapshot.value.currentTrack)
            }
            return true
        }
        if (_activePage.value == KamweflexPage.ALBUMS && !_selectedAlbumName.value.isNullOrBlank()) {
            _selectedAlbumName.value = null
            return true
        }
        if (navHistory.isNotEmpty()) {
            val prev = navHistory.removeLast()
            _selectedArtistTarget.value = prev.artistTarget
            _selectedAlbumName.value = prev.albumName
            _activePage.value = prev.page
            pushRealtimePresence(currentProfile.value, prev.page, playerSnapshot.value.currentTrack)
            return true
        }
        if (_activePage.value != KamweflexPage.HOME) {
            _selectedArtistTarget.value = null
            _selectedAlbumName.value = null
            navigateTo(KamweflexPage.HOME, pushHistory = false)
            return true
        }
        return false
    }

    fun setSoundstageViewAllOpen(open: Boolean) {
        _soundstageViewAllOpen.value = open
    }

    fun openArtistProfile(uid: String, artistName: String) {
        if (_activePage.value == KamweflexPage.ARTIST_PROFILE && _selectedArtistTarget.value != (uid to artistName)) {
            navHistory.addLast(
                NavHistoryEntry(
                    page = KamweflexPage.ARTIST_PROFILE,
                    artistTarget = _selectedArtistTarget.value,
                    albumName = _selectedAlbumName.value
                )
            )
            if (navHistory.size > 30) navHistory.removeFirst()
        }
        _selectedArtistTarget.value = uid to artistName
        navigateTo(KamweflexPage.ARTIST_PROFILE)
    }

    fun openAlbum(albumName: String?) {
        if (_activePage.value == KamweflexPage.ALBUMS && _selectedAlbumName.value != albumName && !albumName.isNullOrBlank()) {
            navHistory.addLast(
                NavHistoryEntry(
                    page = KamweflexPage.ALBUMS,
                    artistTarget = _selectedArtistTarget.value,
                    albumName = _selectedAlbumName.value
                )
            )
            if (navHistory.size > 30) navHistory.removeFirst()
        }
        _selectedAlbumName.value = albumName
        navigateTo(KamweflexPage.ALBUMS)
    }

    fun joinLiveBroadcast(broadcastId: String) {
        livePreviewController.stop()
        val prevId = liveJoinedBroadcastId
        if (!prevId.isNullOrBlank() && prevId != broadcastId) {
            val previousRoom = liveBroadcasts.value.firstOrNull { it.id == prevId }
            if (previousRoom?.artistId == currentUser.value?.uid) {
                viewModelScope.launch { repository.endNativeLiveBroadcast(prevId, "host_paused") }
            } else {
                viewModelScope.launch { repository.leaveLiveViewer(prevId) }
            }
        }
        _selectedBroadcastId.value = broadcastId
        repository.observeBroadcastComments(broadcastId)
        repository.observeBroadcastViewers(broadcastId)
        val joinedRoom = liveBroadcasts.value.firstOrNull { it.id == broadcastId }
        repository.observeBroadcastTapEvents(
            if (joinedRoom?.artistId == currentUser.value?.uid) broadcastId else ""
        )
        repository.observeBroadcastGuests(broadcastId)
        repository.observeBroadcastChallenges(broadcastId)
        repository.observeBroadcastSongRequests(broadcastId)
        KamweflexPlaybackBus.pausePlayback()
        if (_activePage.value != KamweflexPage.LIVE_TV) {
            navigateTo(KamweflexPage.LIVE_TV)
        }
        liveJoinedBroadcastId = broadcastId
        liveJoinedAtMs = System.currentTimeMillis()
        liveHeartbeatJob?.cancel()
        // Publish audience presence immediately so Live Match and the host's
        // participant picker do not wait for the first 20-second heartbeat.
        val joiningRoom = liveBroadcasts.value.firstOrNull { it.id == broadcastId }
        if (joiningRoom?.artistId != currentUser.value?.uid) {
            viewModelScope.launch {
                repository.joinLiveViewer(broadcastId, liveJoinedAtMs)
            }
        }
        liveHeartbeatJob = viewModelScope.launch {
            while (isActive) {
                val room = liveBroadcasts.value.firstOrNull { it.id == broadcastId }
                val isHost = room?.artistId == currentUser.value?.uid
                if (isHost) {
                    val audienceSize = activeBroadcastViewers.value.count { it.uid != currentUser.value?.uid }
                    repository.sendLiveHeartbeat(broadcastId, audienceSize + 1)
                } else {
                    repository.joinLiveViewer(broadcastId, liveJoinedAtMs)
                }
                delay(20_000L)
            }
        }
    }

    /** Hide the full Live Room UI without ending the host stream or stopping its heartbeat/RTC session. */
    fun minimizeLiveBroadcastRoom(broadcastId: String) {
        if (broadcastId.isBlank()) return
        if (liveJoinedBroadcastId != broadcastId) {
            joinLiveBroadcast(broadcastId)
            return
        }
        _selectedBroadcastId.value = null
    }

    /** Restore a minimized Live Room using the still-active RTC session when possible. */
    fun restoreMinimizedLiveBroadcastRoom(broadcastId: String) {
        if (broadcastId.isBlank()) return
        if (liveJoinedBroadcastId == broadcastId) {
            _selectedBroadcastId.value = broadcastId
        } else {
            joinLiveBroadcast(broadcastId)
        }
    }

    fun leaveLiveBroadcastRoom(markHostPaused: Boolean = true) {
        flushPendingHeartTaps()
        val prevId = liveJoinedBroadcastId ?: _selectedBroadcastId.value
        val previousRoom = prevId?.let { id -> liveBroadcasts.value.firstOrNull { it.id == id } }
        val leavingAsHost = previousRoom?.artistId == currentUser.value?.uid
        liveHeartbeatJob?.cancel()
        liveHeartbeatJob = null
        liveJoinedBroadcastId = null
        if (stageBackingTrackId != null) {
            KamweflexPlaybackBus.pausePlayback()
            stageBackingTrackId = null
        }
        if (!prevId.isNullOrBlank()) {
            if (leavingAsHost && markHostPaused) {
                viewModelScope.launch {
                    repository.endNativeLiveBroadcast(prevId, "host_paused")
                }
            } else if (!leavingAsHost) {
                viewModelScope.launch { repository.leaveLiveViewer(prevId) }
            }
        }
        _selectedBroadcastId.value = null
        tapEventsAttachedForId = null
        liveRtcManager.leaveSession()
        repository.observeBroadcastComments("")
        repository.observeBroadcastViewers("")
        repository.observeBroadcastTapEvents("")
        repository.observeBroadcastGuests("")
        repository.observeBroadcastChallenges("")
        repository.observeBroadcastSongRequests("")
    }

    fun toggleGuestCameraFacing() {
        _guestUseFrontCamera.value = !_guestUseFrontCamera.value
    }

    fun setLiveVoiceEffects(
        reverbMix: Float,
        delayMix: Float,
        delayTimeMs: Int = 220,
        autoTuneEnabled: Boolean = false,
        autoTuneStrength: Float = 0.85f,
        autoTuneRoot: Int = 0,
        autoTuneMajor: Boolean = true,
        retuneSpeed: Float = 0.72f,
        pitchShiftSemitones: Float = 0f
    ) {
        liveRtcManager.setVoiceEffects(
            reverbMix, delayMix, delayTimeMs, autoTuneEnabled,
            autoTuneStrength, autoTuneRoot, autoTuneMajor, retuneSpeed,
            pitchShiftSemitones
        )
    }

    fun startVoiceMicTest(
        reverbMix: Float, delayMix: Float, delayTimeMs: Int,
        autoTuneEnabled: Boolean, autoTuneStrength: Float,
        autoTuneRoot: Int, autoTuneMajor: Boolean, retuneSpeed: Float,
        pitchShiftSemitones: Float = 0f
    ): Boolean = voiceMicTest.start(
        reverbMix, delayMix, delayTimeMs, autoTuneEnabled,
        autoTuneStrength, autoTuneRoot, autoTuneMajor, retuneSpeed,
        pitchShiftSemitones
    )

    fun updateVoiceMicTest(
        reverbMix: Float, delayMix: Float, delayTimeMs: Int,
        autoTuneEnabled: Boolean, autoTuneStrength: Float,
        autoTuneRoot: Int, autoTuneMajor: Boolean, retuneSpeed: Float,
        pitchShiftSemitones: Float = 0f
    ) {
        voiceMicTest.update(
            reverbMix, delayMix, delayTimeMs, autoTuneEnabled,
            autoTuneStrength, autoTuneRoot, autoTuneMajor, retuneSpeed,
            pitchShiftSemitones
        )
    }

    fun stopVoiceMicTest() = voiceMicTest.stop()

    fun isVoiceMicTestRunning(): Boolean = voiceMicTest.isRunning()

    fun onAppBackgrounded() {
        stopVoiceMicTest()
        liveRtcManager.onAppBackgrounded()
    }

    fun onAppForegrounded() {
        // Re-check permission state and explicitly ask the RTC manager to reacquire capture.
        notifyLiveMediaPermissionsChanged()
        liveRtcManager.onAppForegrounded()
    }

    fun notifyLiveMediaPermissionsChanged() {
        _rtcMediaSyncTick.value += 1L
    }

    suspend fun fetchFollowedProfilesForPrivateLive(): List<UserPublicProfile> =
        repository.fetchFollowedProfilesForPrivateLive()

    fun respondToPrivateLiveInvitation(broadcastId: String, notificationId: String, accept: Boolean) {
        viewModelScope.launch {
            try {
                val result = repository.respondToPrivateLiveInvitation(broadcastId, accept)
                if (result.isSuccess) {
                    runCatching { repository.markNotificationRead(notificationId) }
                    if (accept) {
                        val session = result.getOrNull()
                        if (session != null) {
                            joinLiveBroadcast(session.id)
                            pushToast("Invitation accepted. Joining your private Live Room.", ToastTone.SUCCESS)
                        } else {
                            pushToast("The private Live Room is unavailable.", ToastTone.ERROR)
                        }
                    } else {
                        pushToast("Private Live invitation declined.", ToastTone.INFO)
                    }
                } else {
                    pushToast(
                        KamweflexFirebase.sanitizeErrorMessage(
                            result.exceptionOrNull()?.message,
                            "Could not respond to this invitation."
                        ),
                        ToastTone.ERROR
                    )
                }
            } catch (error: Exception) {
                pushToast(
                    KamweflexFirebase.sanitizeErrorMessage(error.message, "Could not respond to this invitation."),
                    ToastTone.ERROR
                )
            }
        }
    }

    fun startNativeLiveBroadcast(
        title: String,
        category: String,
        description: String,
        mode: String,
        cameraFacing: String = "front",
        isPrivate: Boolean = false,
        inviteeUids: List<String> = emptyList(),
        onDone: (Boolean, String?) -> Unit
    ) {
        stopVoiceMicTest()
        viewModelScope.launch {
            try {
                val res = repository.startNativeLiveBroadcast(title, category, description, mode, cameraFacing, isPrivate, inviteeUids)
                if (res.isSuccess) {
                    val session = res.getOrNull()
                    if (session == null) {
                        val msg = "The live room was created but its session details were missing. Please refresh and try again."
                        pushToast(msg, ToastTone.ERROR)
                        onDone(false, msg)
                        return@launch
                    }
                    runCatching { repository.refreshLiveBroadcastFollowerCount(session.id) }
                    joinLiveBroadcast(session.id)
                    pushToast("Live broadcast started!", ToastTone.SUCCESS)
                    onDone(true, null)
                } else {
                    val msg = KamweflexFirebase.sanitizeErrorMessage(
                        res.exceptionOrNull()?.message,
                        "Could not start live room."
                    )
                    pushToast(msg, ToastTone.ERROR)
                    onDone(false, msg)
                }
            } catch (error: Exception) {
                val msg = KamweflexFirebase.sanitizeErrorMessage(
                    error.message,
                    "Could not start live room. Please try again."
                )
                pushToast(msg, ToastTone.ERROR)
                onDone(false, msg)
            }
        }
    }

    fun endNativeLiveBroadcast(broadcastId: String, onDone: (Boolean) -> Unit = {}) {
        flushPendingHeartTaps()
        viewModelScope.launch {
            val res = repository.endNativeLiveBroadcast(broadcastId)
            if (res.isSuccess) {
                leaveLiveBroadcastRoom(markHostPaused = false)
                pushToast("Live broadcast ended and saved to Recent Lives.", ToastTone.INFO)
                onDone(true)
            } else {
                pushToast(
                    KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message, "Could not end broadcast."),
                    ToastTone.ERROR
                )
                onDone(false)
            }
        }
    }

    fun resumeNativeLiveBroadcast(broadcast: LiveBroadcastSession, onDone: (Boolean) -> Unit = {}) {
        viewModelScope.launch {
            try {
                val res = repository.resumeNativeLiveBroadcast(broadcast)
                if (res.isSuccess) {
                    joinLiveBroadcast(broadcast.id)
                    pushToast("Your previous live session has resumed.", ToastTone.SUCCESS)
                    onDone(true)
                } else {
                    pushToast(
                        KamweflexFirebase.sanitizeErrorMessage(
                            res.exceptionOrNull()?.message,
                            "Could not resume this live session."
                        ),
                        ToastTone.ERROR
                    )
                    onDone(false)
                }
            } catch (error: Exception) {
                pushToast(
                    KamweflexFirebase.sanitizeErrorMessage(
                        error.message,
                        "Could not resume this live session. Please try again."
                    ),
                    ToastTone.ERROR
                )
                onDone(false)
            }
        }
    }

    fun reportLiveBroadcast(
        broadcast: LiveBroadcastSession,
        reason: String,
        details: String,
        commentId: String = "",
        commentText: String = "",
        onDone: (Boolean) -> Unit
    ) {
        viewModelScope.launch {
            val res = repository.reportLiveBroadcast(broadcast, reason, details, commentId, commentText)
            if (res.isSuccess) {
                pushToast("Report submitted to moderation.", ToastTone.SUCCESS)
                onDone(true)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.ERROR)
                onDone(false)
            }
        }
    }

    private fun flushPendingHeartTaps() {
        heartFlushJob?.cancel()
        heartFlushJob = null
        val bid = pendingHeartBroadcastId
        val count = pendingHeartCount
        val notifyHost = pendingHeartNotifyHost
        pendingHeartBroadcastId = null
        pendingHeartCount = 0L
        pendingHeartNotifyHost = false
        if (!bid.isNullOrBlank() && count > 0L) {
            viewModelScope.launch {
                try {
                    repository.sendLiveHeartTap(bid, count, notifyHost)
                } finally {
                    // Firestore applies latency-compensated increment immediately to totalLikes,
                    // so decrement our local optimistic delta once the write settles or fails.
                    val current = _localPendingLikes.value.toMutableMap()
                    val remaining = ((current[bid] ?: 0L) - count).coerceAtLeast(0L)
                    if (remaining == 0L) current.remove(bid) else current[bid] = remaining
                    _localPendingLikes.value = current
                }
            }
        }
    }

    fun sendLiveHeartTap(broadcastId: String, notifyHost: Boolean = true) {
        if (broadcastId.isBlank()) return
        if (pendingHeartBroadcastId != null && pendingHeartBroadcastId != broadcastId) {
            flushPendingHeartTaps()
        }
        val current = _localPendingLikes.value.toMutableMap()
        current[broadcastId] = (current[broadcastId] ?: 0L) + 1L
        _localPendingLikes.value = current
        pendingHeartBroadcastId = broadcastId
        pendingHeartCount += 1L
        pendingHeartNotifyHost = pendingHeartNotifyHost || notifyHost
        heartFlushJob?.cancel()
        heartFlushJob = viewModelScope.launch {
            delay(700L)
            flushPendingHeartTaps()
        }
    }

    fun loadRecentLiveActivity(
        broadcast: LiveBroadcastSession,
        onDone: (Result<LiveBroadcastActivityRecap>) -> Unit
    ) {
        viewModelScope.launch {
            onDone(repository.fetchRecentLiveActivity(broadcast))
        }
    }

    fun toggleHostCameraFacing(broadcast: LiveBroadcastSession) {
        val next = if (broadcast.cameraFacing == "back") "front" else "back"
        viewModelScope.launch {
            val res = repository.updateLiveMediaControls(broadcast.id, cameraFacing = next)
            if (res.isFailure) {
                pushToast("Could not flip camera right now.", ToastTone.WARNING)
            }
        }
    }

    fun toggleHostMicMute(broadcast: LiveBroadcastSession) {
        val nextHasAudio = !broadcast.hasAudio
        viewModelScope.launch {
            val res = repository.updateLiveMediaControls(broadcast.id, hasAudio = nextHasAudio)
            if (res.isSuccess) {
                pushToast(if (nextHasAudio) "Stage microphone unmuted." else "Stage microphone muted.", ToastTone.INFO)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message, "Could not update microphone."), ToastTone.WARNING)
            }
        }
    }

    fun toggleHostVideoCamera(broadcast: LiveBroadcastSession) {
        val nextHasVideo = broadcast.mode == "audio"
        viewModelScope.launch {
            val res = repository.updateLiveMediaControls(broadcast.id, hasVideo = nextHasVideo)
            if (res.isSuccess) {
                pushToast(if (nextHasVideo) "Stage camera turned ON." else "Switched to Audio Stage.", ToastTone.INFO)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message, "Could not toggle camera."), ToastTone.WARNING)
            }
        }
    }

    fun pinLiveComment(broadcast: LiveBroadcastSession, comment: LiveBroadcastComment?) {
        val unpinning = comment != null && broadcast.pinnedCommentId == comment.id
        viewModelScope.launch {
            val res = repository.pinLiveComment(broadcast.id, if (unpinning) null else comment)
            if (res.isSuccess) {
                pushToast(if (unpinning || comment == null) "Unpinned comment." else "Comment pinned to stage!", ToastTone.INFO)
            }
        }
    }

    fun setLiveStageTrack(broadcast: LiveBroadcastSession, track: Track?) {
        viewModelScope.launch {
            val res = repository.setLiveStageTrack(broadcast.id, track)
            if (res.isSuccess) {
                if (track != null) {
                    stageBackingTrackId = track.id
                    _playerExpanded.value = false
                    KamweflexPlaybackBus.playTrack(track, approvedAudioTracks.value)
                    pushToast("Spinning \"${track.title}\" on live stage!", ToastTone.SUCCESS)
                } else {
                    stageBackingTrackId = null
                    KamweflexPlaybackBus.pausePlayback()
                    pushToast("Stopped live stage music deck.", ToastTone.INFO)
                }
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.ERROR)
            }
        }
    }

    fun toggleLiveStageTrackPause(broadcast: LiveBroadcastSession) {
        val nextPaused = !broadcast.nowPlayingPaused
        val snapshot = playerSnapshot.value
        val position = if (snapshot.currentTrack?.id == broadcast.nowPlayingTrackId) snapshot.positionMs
            else if (broadcast.nowPlayingPaused) broadcast.nowPlayingPositionMs
            else (System.currentTimeMillis() - broadcast.nowPlayingStartedAtMs).coerceAtLeast(0L)
        viewModelScope.launch {
            val res = repository.toggleLiveStageTrackPause(broadcast.id, nextPaused, position)
            if (res.isSuccess) {
                if (nextPaused) KamweflexPlaybackBus.pausePlayback()
                else {
                    val cur = playerSnapshot.value.currentTrack
                    if (cur?.id == broadcast.nowPlayingTrackId) {
                        KamweflexPlaybackBus.seekToMs(position)
                        KamweflexPlaybackBus.resumePlayback()
                    } else {
                        approvedAudioTracks.value.firstOrNull { it.id == broadcast.nowPlayingTrackId }?.let { tr ->
                            stageBackingTrackId = tr.id
                            _playerExpanded.value = false
                            KamweflexPlaybackBus.playTrack(tr, approvedAudioTracks.value, position)
                        }
                    }
                }
            }
        }
    }

    fun syncStageTrackForParticipant(broadcast: LiveBroadcastSession, autoPlayEnabled: Boolean) {
        if (!autoPlayEnabled) return
        val tid = broadcast.nowPlayingTrackId
        if (tid.isBlank()) {
            if (stageBackingTrackId != null) {
                stageBackingTrackId = null
                KamweflexPlaybackBus.pausePlayback()
            }
            return
        }
        val sharedPosition = calculateLiveStagePlaybackPositionMs(
            startedAtMs = broadcast.nowPlayingStartedAtMs,
            paused = broadcast.nowPlayingPaused,
            pausedPositionMs = broadcast.nowPlayingPositionMs
        )
        val snapshot = playerSnapshot.value
        val isSameTrack = snapshot.currentTrack?.id == tid
        val driftMs = if (isSameTrack) kotlin.math.abs(snapshot.positionMs - sharedPosition) else Long.MAX_VALUE
        if (broadcast.nowPlayingPaused) {
            if (isSameTrack) {
                if (driftMs > 1200L) KamweflexPlaybackBus.seekToMs(sharedPosition)
                KamweflexPlaybackBus.pausePlayback()
            } else {
                val matched = approvedAudioTracks.value.firstOrNull { it.id == tid }
                    ?: allTracks.value.firstOrNull { it.id == tid && !it.isVideo }
                if (matched != null) {
                    stageBackingTrackId = matched.id
                    _playerExpanded.value = false
                    KamweflexPlaybackBus.playTrack(matched, approvedAudioTracks.value, sharedPosition)
                    KamweflexPlaybackBus.pausePlayback()
                }
            }
            return
        }
        if (!isSameTrack) {
            val matched = approvedAudioTracks.value.firstOrNull { it.id == tid }
                ?: allTracks.value.firstOrNull { it.id == tid && !it.isVideo }
            if (matched != null) {
                stageBackingTrackId = matched.id
                _playerExpanded.value = false
                KamweflexPlaybackBus.playTrack(matched, approvedAudioTracks.value, sharedPosition)
            }
        } else if (!snapshot.isPlaying || driftMs > 1800L) {
            KamweflexPlaybackBus.seekToMs(sharedPosition)
            KamweflexPlaybackBus.resumePlayback()
        }
    }

    fun requestToJoinStage(broadcastId: String) {
        if (currentUser.value == null) {
            openAuthModal(true)
            pushToast("Sign in to request a live stage seat.", ToastTone.WARNING)
            return
        }
        viewModelScope.launch {
            val res = repository.requestToJoinStage(broadcastId)
            if (res.isSuccess) {
                pushToast("Stage join request sent to the artist!", ToastTone.SUCCESS)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.ERROR)
            }
        }
    }

    fun inviteOrApproveStageGuest(
        broadcast: LiveBroadcastSession,
        targetUid: String,
        targetName: String,
        targetAvatarUrl: String,
        targetRole: String,
        putDirectlyOnStage: Boolean = true,
        chargeForStageEntry: Boolean = false
    ) {
        viewModelScope.launch {
            val res = repository.inviteOrApproveStageGuest(
                broadcast = broadcast,
                targetUid = targetUid,
                targetName = targetName,
                targetAvatarUrl = targetAvatarUrl,
                targetRole = targetRole,
                putDirectlyOnStage = putDirectlyOnStage,
                chargeForStageEntry = chargeForStageEntry
            )
            if (res.isSuccess) {
                val msg = if (putDirectlyOnStage) "$targetName is now LIVE on stage!" else "Invited $targetName to join the stage!"
                pushToast(msg, ToastTone.SUCCESS)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.WARNING)
            }
        }
    }

    fun acceptStageInvite(broadcastId: String, guestUid: String) {
        viewModelScope.launch {
            val res = repository.updateGuestMediaOrStatus(
                broadcastId = broadcastId,
                guestUid = guestUid,
                status = "on_stage",
                cameraEnabled = true,
                micMuted = false
            )
            if (res.isSuccess) {
                pushToast("You're ON STAGE! Camera & Mic ready.", ToastTone.SUCCESS)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.ERROR)
            }
        }
    }

    fun leaveStageSeat(broadcastId: String, guestUid: String) {
        viewModelScope.launch {
            val res = repository.updateGuestMediaOrStatus(broadcastId = broadcastId, guestUid = guestUid, status = "left")
            if (res.isSuccess) {
                pushToast("Stepped down from stage seat.", ToastTone.INFO)
            }
        }
    }

    fun toggleGuestCamOrMic(
        broadcastId: String,
        guestUid: String,
        cameraEnabled: Boolean? = null,
        micMuted: Boolean? = null
    ) {
        viewModelScope.launch {
            val res = repository.updateGuestMediaOrStatus(
                broadcastId = broadcastId,
                guestUid = guestUid,
                cameraEnabled = cameraEnabled,
                micMuted = micMuted
            )
            if (res.isFailure) {
                pushToast(
                    KamweflexFirebase.sanitizeErrorMessage(
                        res.exceptionOrNull()?.message,
                        "Could not update stage media control."
                    ),
                    ToastTone.WARNING
                )
            }
        }
    }

    fun removeStageGuest(broadcastId: String, guestUid: String) {
        viewModelScope.launch {
            val res = repository.removeStageGuest(broadcastId, guestUid)
            if (res.isSuccess) {
                pushToast("Guest removed from stage.", ToastTone.INFO)
            }
        }
    }

    fun cheerStageGuest(broadcastId: String, guestUid: String) {
        if (currentUser.value == null) {
            openAuthModal(true)
            return
        }
        viewModelScope.launch {
            repository.cheerStageGuest(broadcastId, guestUid)
        }
    }

    fun sendTwoWayLiveGift(
        broadcast: LiveBroadcastSession,
        gift: GiftCatalogItem,
        recipientUid: String?,
        recipientName: String?,
        onDone: (Boolean) -> Unit
    ) {
        if (currentUser.value == null) {
            openAuthModal(true)
            onDone(false)
            return
        }
        viewModelScope.launch {
            val res = repository.sendLiveGift(broadcast, gift, recipientUid, recipientName)
            if (res.isSuccess) {
                val targetLabel = recipientName?.takeIf { it.isNotBlank() } ?: broadcast.artistName
                pushToast("Gifted ${gift.iconEmoji} ${gift.name} to $targetLabel!", ToastTone.SUCCESS)
                onDone(true)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.WARNING)
                onDone(false)
            }
        }
    }

    fun sendLivePrivateMessageToHost(broadcast: LiveBroadcastSession, text: String, onDone: (Boolean) -> Unit) {
        if (currentUser.value == null) {
            openAuthModal(true)
            onDone(false)
            return
        }
        viewModelScope.launch {
            val result = repository.sendLivePrivateMessageToHost(broadcast, text)
            if (result.isSuccess) {
                pushToast("Private message sent to the host.", ToastTone.SUCCESS)
                onDone(true)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(result.exceptionOrNull()?.message), ToastTone.ERROR)
                onDone(false)
            }
        }
    }

    fun createLiveMusicChallenge(
        broadcast: LiveBroadcastSession,
        title: String,
        category: String,
        contestants: List<Pair<String, String>>,
        gift: GiftCatalogItem,
        durationSeconds: Int = 180,
        entryMode: String = "free",
        onDone: (Boolean) -> Unit
    ) {
        viewModelScope.launch {
            val res = repository.createLiveMusicChallenge(broadcast, title, category, contestants, gift, durationSeconds, entryMode)
            if (res.isSuccess) {
                pushToast("Battle LIVE! The top three positions share the prize by raised hands.", ToastTone.SUCCESS)
                onDone(true)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.WARNING)
                onDone(false)
            }
        }
    }

    fun voteInLiveChallenge(broadcastId: String, challengeId: String, contestantUid: String) {
        if (currentUser.value == null) {
            openAuthModal(true)
            return
        }
        viewModelScope.launch {
            val res = repository.voteInLiveChallenge(broadcastId, challengeId, contestantUid)
            if (res.isSuccess) {
                pushToast("Vote counted!", ToastTone.SUCCESS)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.WARNING)
            }
        }
    }

    fun likeLiveContestant(broadcastId: String, challengeId: String, contestantUid: String) {
        if (currentUser.value == null) {
            openAuthModal(true)
            return
        }
        viewModelScope.launch {
            val result = repository.likeLiveContestant(broadcastId, challengeId, contestantUid)
            if (result.isFailure) {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(result.exceptionOrNull()?.message), ToastTone.WARNING)
            }
        }
    }

    fun toggleFollowArtist(artistId: String, artistName: String) {
        if (currentUser.value == null) {
            openAuthModal(true)
            return
        }
        val wasFollowing = followedArtistIds.value.contains(artistId)
        viewModelScope.launch {
            val success = repository.toggleFollowArtist(artistId, artistName)
            if (success) {
                val label = artistName.ifBlank { "creator" }
                pushToast(if (wasFollowing) "Unfollowed $label." else "Following $label!", ToastTone.SUCCESS)
            } else {
                pushToast("Could not update follow.", ToastTone.WARNING)
            }
        }
    }

    fun awardChallengeWinner(
        broadcast: LiveBroadcastSession,
        challenge: LiveMusicChallenge,
        winnerUid: String,
        winnerName: String,
        onDone: (Boolean) -> Unit = {}
    ) {
        viewModelScope.launch {
            val res = repository.awardChallengeWinner(broadcast, challenge, winnerUid, winnerName)
            if (res.isSuccess) {
                pushToast("🏆 Battle finished. The prize has been shared using the final raised-hand totals.", ToastTone.SUCCESS)
                onDone(true)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.WARNING)
                onDone(false)
            }
        }
    }

    fun cancelLiveChallenge(broadcastId: String, challengeId: String) {
        viewModelScope.launch {
            val res = repository.cancelLiveChallenge(broadcastId, challengeId)
            if (res.isSuccess) {
                pushToast("Challenge closed.", ToastTone.INFO)
            }
        }
    }

    fun submitLiveSongRequest(
        broadcastId: String,
        trackTitle: String,
        artistName: String,
        trackId: String = "",
        onDone: (Boolean) -> Unit = {}
    ) {
        if (currentUser.value == null) {
            openAuthModal(true)
            onDone(false)
            return
        }
        viewModelScope.launch {
            val res = repository.submitLiveSongRequest(broadcastId, trackTitle, artistName, trackId)
            if (res.isSuccess) {
                pushToast("Song request sent to the DJ/Host!", ToastTone.SUCCESS)
                onDone(true)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.WARNING)
                onDone(false)
            }
        }
    }

    fun updateSongRequestStatus(broadcast: LiveBroadcastSession, req: LiveSongRequest, status: String) {
        viewModelScope.launch {
            repository.updateSongRequestStatus(broadcast.id, req.id, status)
            if (status == "played") {
                val matched = approvedAudioTracks.value.firstOrNull {
                    (req.trackId.isNotBlank() && it.id == req.trackId) ||
                        it.title.equals(req.trackTitle, ignoreCase = true)
                }
                if (matched != null) {
                    setLiveStageTrack(broadcast, matched)
                }
            }
        }
    }

    fun repairTrackGenre(trackId: String, newGenre: String, onDone: (Boolean) -> Unit) {
        viewModelScope.launch {
            val res = repository.repairTrackGenre(trackId, newGenre)
            if (res.isSuccess) {
                pushToast("Genre updated to \"$newGenre\"!", ToastTone.SUCCESS)
                onDone(true)
            } else {
                pushToast(
                    KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message, "Could not update genre."),
                    ToastTone.ERROR
                )
                onDone(false)
            }
        }
    }

    fun submitMediaRepairRequest(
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
        onProgress: (Int) -> Unit = {},
        onDone: (Boolean) -> Unit
    ) {
        viewModelScope.launch {
            val res = repository.submitMediaRepairRequest(
                track = track,
                proposedTitle = proposedTitle,
                proposedArtistName = proposedArtistName,
                proposedFeaturing = proposedFeaturing,
                proposedProducer = proposedProducer,
                proposedAlbum = proposedAlbum,
                note = note,
                mediaUri = mediaUri,
                coverUri = coverUri,
                canvasUri = canvasUri,
                onProgress = onProgress
            )
            if (res.isSuccess) {
                pushToast("Media repair request sent for Admin review!", ToastTone.SUCCESS)
                onDone(true)
            } else {
                pushToast(
                    KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message, "Repair request failed."),
                    ToastTone.ERROR
                )
                onDone(false)
            }
        }
    }

    fun saveKaraokeLyrics(
        track: Track,
        lyricsText: String,
        syncedLines: List<KaraokeLyricLine>,
        syncMethod: String,
        submitForReview: Boolean,
        onDone: (Boolean) -> Unit
    ) {
        viewModelScope.launch {
            val res = repository.saveTrackPlainOrSyncedLyrics(
                track = track,
                lyricsText = lyricsText,
                syncedLines = syncedLines,
                syncMethod = syncMethod,
                submitForReview = submitForReview
            )
            if (res.isSuccess) {
                val st = res.getOrDefault("draft")
                val msg = when (st) {
                    "published" -> "Synced karaoke lyrics published live!"
                    "pending_review" -> "Lyrics submitted for Admin review!"
                    else -> "Karaoke lyrics draft saved."
                }
                pushToast(msg, ToastTone.SUCCESS)
                onDone(true)
            } else {
                pushToast(
                    KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message, "Could not save lyrics."),
                    ToastTone.ERROR
                )
                onDone(false)
            }
        }
    }

    fun setPlayerExpanded(expanded: Boolean) {
        _playerExpanded.value = expanded
    }

    fun openAuthModal(show: Boolean) {
        if (!show) pendingPostLoginJump = null
        _showAuthModal.value = show
    }

    fun jumpToStudio(target: StudioJumpTarget) {
        _studioJumpTarget.value = target
        _studioJumpNonce.value += 1L
        if (currentUser.value == null) {
            pendingPostLoginJump = PendingPostLoginJump.Studio(target)
            _showAuthModal.value = true
            pushToast("Sign in to jump straight to ${target.label}.", ToastTone.INFO)
            return
        }
        navigateTo(KamweflexPage.ARTIST_STUDIO)
    }

    fun jumpToWallet(targetTab: String = "deposit") {
        val cleanTab = when (targetTab.trim().lowercase()) {
            "withdraw" -> "withdraw"
            "history" -> "history"
            else -> "deposit"
        }
        if (currentUser.value == null) {
            pendingPostLoginJump = PendingPostLoginJump.Wallet(cleanTab)
            _showAuthModal.value = true
            pushToast(
                when (cleanTab) {
                    "withdraw" -> "Sign in to jump to Withdraw Funds."
                    "history" -> "Sign in to view Wallet History."
                    else -> "Sign in to jump to Deposit."
                },
                ToastTone.INFO
            )
            return
        }
        _walletInitialTab.value = cleanTab
        _walletJumpNonce.value += 1L
        _showWalletModal.value = true
        if (_banksList.value.size < 30) {
            refreshBanksList()
        }
    }

    fun openWalletModal(show: Boolean, initialTab: String? = null) {
        if (show) {
            jumpToWallet(initialTab ?: _walletInitialTab.value)
        } else {
            _showWalletModal.value = false
        }
    }

    private fun executePendingPostLoginJump() {
        val pending = pendingPostLoginJump ?: return
        pendingPostLoginJump = null
        when (pending) {
            is PendingPostLoginJump.Wallet -> jumpToWallet(pending.tab)
            is PendingPostLoginJump.Studio -> jumpToStudio(pending.target)
        }
    }

    fun refreshBanksList() {
        viewModelScope.launch {
            val fetched = paymentEngine.fetchBanks()
            if (fetched.isNotEmpty()) {
                _banksList.value = fetched
            }
        }
    }

    fun openPlaylistPicker(track: Track?) {
        if (track != null && currentUser.value == null) {
            _showAuthModal.value = true
            pushToast("Sign in to save songs to custom playlists.", ToastTone.WARNING)
            return
        }
        _playlistPickerTrack.value = track
    }

    fun toggleThemeMode() {
        val currentIsDark = _darkThemeOverride.value
            ?: (themeSettings.value.defaultThemeMode != "light")
        _darkThemeOverride.value = !currentIsDark
    }

    fun playTrack(track: Track, expandPlayer: Boolean = false) {
        if (track.isVideo) {
            playVideo(track)
            return
        }
        val prof = currentProfile.value
        val isAdmin = prof?.isPrivilegedAdmin == true
        if (track.status == "suspended" && !isAdmin) {
            pushToast("This release is currently suspended by moderation.", ToastTone.ERROR)
            return
        }
        if (track.isPremium && !isAdmin && prof?.uid != track.uploaderId) {
            if (currentUser.value == null || prof == null) {
                _showAuthModal.value = true
                pushToast("Sign in to stream Premium track \"${track.title}\".", ToastTone.WARNING)
                return
            }
            val paidPct = streamCharges.value[track.id]?.highestMilestonePaid ?: 0
            val quarterCoins = coinEconomy.value.premiumStreamTotalCoins / 4.0
            if (paidPct < 25 && prof.kmCoins < quarterCoins) {
                openWalletModal(true)
                pushToast("Need at least ${quarterCoins.toInt()} KM Coins to unlock \"${track.title}\".", ToastTone.WARNING)
                return
            }
        }

        _selectedVideo.value = null
        KamweflexPlaybackBus.playTrack(track, approvedAudioTracks.value)
        if (expandPlayer) _playerExpanded.value = true
        pushRealtimePresence(prof, activePage.value, track)
        viewModelScope.launch {
            KamweflexMediaCache.cacheTrackForOfflineLru(getApplication(), track)
        }
        val coverVaultId = extractVaultMediaId(track.resolvedCoverUrl, track.coverStoragePath)
        if (coverVaultId != null) {
            viewModelScope.launch(Dispatchers.IO) {
                KamweflexMediaVault.resolveVaultMedia(getApplication(), coverVaultId)
            }
        }
        val audioQueue = approvedAudioTracks.value
        val curIdx = audioQueue.indexOfFirst { it.id == track.id }
        val nextTrack = if (curIdx >= 0 && curIdx + 1 < audioQueue.size) audioQueue[curIdx + 1] else null
        val nextCoverUrl = nextTrack?.resolvedCoverUrl.orEmpty()
        if (nextCoverUrl.isNotBlank()) {
            val appCtx = getApplication<Application>()
            Coil.imageLoader(appCtx).enqueue(
                ImageRequest.Builder(appCtx)
                    .data(nextCoverUrl)
                    .size(384)
                    .memoryCachePolicy(CachePolicy.ENABLED)
                    .diskCachePolicy(CachePolicy.ENABLED)
                    .build()
            )
        }
    }

    fun playVideo(track: Track) {
        KamweflexPlaybackBus.pausePlayback()
        _selectedVideo.value = track
        viewModelScope.launch {
            repository.creditFreeStream(track)
        }
    }

    fun closeVideoPlayer() {
        _selectedVideo.value = null
    }

    fun toggleFavorite(track: Track) {
        if (currentUser.value == null) {
            _showAuthModal.value = true
            pushToast("Sign in to favorite songs across Android & Web.", ToastTone.WARNING)
            return
        }
        viewModelScope.launch {
            val wasFav = favoriteIds.value.contains(track.id)
            val ok = repository.toggleFavorite(track.id)
            if (ok) {
                pushToast(
                    if (wasFav) "Removed from Saved Favorites." else "Saved \"${track.title}\" to Favorites!",
                    ToastTone.SUCCESS
                )
            }
        }
    }

    fun downloadTrack(track: Track) {
        if (!masterControls.value.allowDownloads) {
            pushToast("Downloads are temporarily disabled by platform controls.", ToastTone.WARNING)
            return
        }
        if (currentUser.value == null) {
            _showAuthModal.value = true
            pushToast("Sign in to download 320kbps MP3 / HD Music Videos.", ToastTone.WARNING)
            return
        }
        val prof = currentProfile.value
        val isCreatorOrAdmin = prof?.isPrivilegedAdmin == true || prof?.uid == track.uploaderId
        if (track.isPremium && !isCreatorOrAdmin) {
            val paidPct = streamCharges.value[track.id]?.highestMilestonePaid ?: 0
            if (paidPct < 25) {
                pushToast("Stream at least 25% of this release first to unlock download.", ToastTone.WARNING)
                return
            }
        }
        viewModelScope.launch {
            val rawMediaUrl = if (track.isVideo) track.resolvedVideoUrl else track.resolvedAudioUrl
            val vaultId = extractVaultMediaId(rawMediaUrl, track.storagePath)
            if (vaultId != null) {
                pushToast("Downloading \"${track.title}\" from Firebase...", ToastTone.INFO)
                val vaultMedia = KamweflexMediaVault.resolveVaultMedia(getApplication(), vaultId)
                when (vaultMedia) {
                    is VaultResolvedMedia.LocalFile -> {
                        val saved = KamweflexMediaCache.saveVaultFileToDownloads(
                            getApplication(),
                            track,
                            vaultMedia.file,
                            vaultMedia.mimeType
                        )
                        if (saved) {
                            repository.incrementTrackDownload(track.id)
                            pushToast("Saved \"${track.title}\" to Downloads/Kamweflex!", ToastTone.SUCCESS)
                        } else {
                            pushToast("Could not save file to device Downloads.", ToastTone.ERROR)
                        }
                        return@launch
                    }
                    is VaultResolvedMedia.RemoteUrl -> {
                        val queued = KamweflexMediaCache.enqueueAuthorizedDeviceDownload(
                            getApplication(),
                            track,
                            vaultMedia.url
                        )
                        if (queued) {
                            repository.incrementTrackDownload(track.id)
                            pushToast("Downloading \"${track.title}\" to Downloads/Kamweflex!", ToastTone.SUCCESS)
                        } else {
                            pushToast("Could not start system download manager.", ToastTone.ERROR)
                        }
                        return@launch
                    }
                    null -> {
                        // Fall through to gateway check if not found in Firestore Vault
                    }
                }
            }

            val needsGatewayAuth = rawMediaUrl.contains("/api/media/") || rawMediaUrl.contains("/api/audio/")
            val downloadUrl = if (needsGatewayAuth) {
                val res = apiClient.authorizeDownload(track)
                if (res.authorized && res.downloadUrl.isNotBlank()) res.downloadUrl
                else {
                    pushToast(res.error.ifBlank { "Media file is unavailable in Firebase right now." }, ToastTone.WARNING)
                    return@launch
                }
            } else {
                rawMediaUrl
            }
            if (downloadUrl.isBlank()) {
                pushToast("No downloadable media file available yet.", ToastTone.WARNING)
                return@launch
            }
            val queued = KamweflexMediaCache.enqueueAuthorizedDeviceDownload(getApplication(), track, downloadUrl)
            if (queued) {
                repository.incrementTrackDownload(track.id)
                pushToast("Downloading \"${track.title}\" to Downloads/Kamweflex!", ToastTone.SUCCESS)
            } else {
                pushToast("Could not start system download manager.", ToastTone.ERROR)
            }
        }
    }

    fun createCommunityPost(caption: String, track: Track?, postType: String, onPublished: () -> Unit = {}) {
        if (currentUser.value == null) {
            _showAuthModal.value = true
            pushToast("Sign in to publish a community update.", ToastTone.WARNING)
            return
        }
        viewModelScope.launch {
            val result = repository.createCommunityPost(caption, track, postType)
            result.onSuccess {
                pushToast("Your update has been published to the Community Feed.", ToastTone.SUCCESS)
                onPublished()
            }.onFailure { error ->
                pushToast(
                    KamweflexFirebase.sanitizeErrorMessage(error.message, "Could not publish your update."),
                    ToastTone.ERROR
                )
            }
        }
    }

    fun toggleCommunityPostLike(postId: String, onResult: (Boolean) -> Unit = {}) {
        if (currentUser.value == null) {
            _showAuthModal.value = true
            pushToast("Sign in to react to community posts.", ToastTone.WARNING)
            return
        }
        viewModelScope.launch {
            repository.toggleCommunityPostLike(postId)
                .onSuccess { liked ->
                    onResult(liked)
                    pushToast(if (liked) "You liked this update." else "Like removed.", ToastTone.SUCCESS)
                }
                .onFailure { error ->
                    pushToast(KamweflexFirebase.sanitizeErrorMessage(error.message, "Could not update your reaction."), ToastTone.ERROR)
                }
        }
    }

    fun loadCommunityPostComments(postId: String, onResult: (List<SocialPostCommentItem>) -> Unit) {
        viewModelScope.launch {
            repository.fetchCommunityPostComments(postId)
                .onSuccess(onResult)
                .onFailure { error ->
                    KamweflexFirebase.sanitizeErrorMessage(error.message, "Could not load comments.").let {
                        pushToast(it, ToastTone.ERROR)
                    }
                }
        }
    }

    fun addCommunityPostComment(postId: String, body: String, onComplete: (Boolean) -> Unit = {}) {
        if (currentUser.value == null) {
            _showAuthModal.value = true
            pushToast("Sign in to comment on community posts.", ToastTone.WARNING)
            onComplete(false)
            return
        }
        viewModelScope.launch {
            repository.addCommunityPostComment(postId, body)
                .onSuccess {
                    pushToast("Comment posted.", ToastTone.SUCCESS)
                    onComplete(true)
                }
                .onFailure { error ->
                    pushToast(KamweflexFirebase.sanitizeErrorMessage(error.message, "Could not post your comment."), ToastTone.ERROR)
                    onComplete(false)
                }
        }
    }

    fun shareTrack(track: Track) {
        val url = buildKamweflexWebShowcaseUrl(track)
        val text = if (track.isVideo) {
            "Watch \"${track.title}\" HD Music Video by ${track.artistDisplay} on Kamweflex!\n$url"
        } else {
            "Stream \"${track.title}\" by ${track.artistDisplay} on Kamweflex!\n$url"
        }
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, "${track.title} — Kamweflex")
            putExtra(Intent.EXTRA_TEXT, text)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val chooser = Intent.createChooser(intent, "Share ${track.title}").apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        getApplication<Application>().startActivity(chooser)
    }

    fun signInWithGoogleIdToken(idToken: String, onDone: (Boolean, String?) -> Unit) {
        viewModelScope.launch {
            try {
                val credential = com.google.firebase.auth.GoogleAuthProvider.getCredential(idToken, null)
                KamweflexFirebase.auth.signInWithCredential(credential).await()
                _showAuthModal.value = false
                pushToast("Welcome back to Kamweflex!", ToastTone.SUCCESS)
                executePendingPostLoginJump()
                onDone(true, null)
            } catch (t: Throwable) {
                onDone(false, KamweflexFirebase.sanitizeErrorMessage(t.message, "Google sign-in failed."))
            }
        }
    }

    fun signInWithEmail(email: String, password: String, onDone: (Boolean, String?) -> Unit) {
        viewModelScope.launch {
            try {
                KamweflexFirebase.auth.signInWithEmailAndPassword(email.trim(), password).await()
                _showAuthModal.value = false
                pushToast("Welcome back to Kamweflex!", ToastTone.SUCCESS)
                executePendingPostLoginJump()
                onDone(true, null)
            } catch (t: Throwable) {
                onDone(false, KamweflexFirebase.sanitizeErrorMessage(t.message, "Invalid email or password."))
            }
        }
    }

    fun registerWithEmail(
        name: String,
        email: String,
        password: String,
        isArtist: Boolean,
        onDone: (Boolean, String?) -> Unit
    ) {
        if (!masterControls.value.allowRegistrations) {
            onDone(false, "New registrations are temporarily paused.")
            return
        }
        viewModelScope.launch {
            try {
                val res = KamweflexFirebase.auth.createUserWithEmailAndPassword(email.trim(), password).await()
                res.user?.updateProfile(
                    UserProfileChangeRequest.Builder().setDisplayName(name.trim()).build()
                )?.await()
                if (res.user != null) {
                    repository.createInitialUserProfileIfNeeded(
                        res.user!!,
                        if (isArtist) "artist" else "listener"
                    )
                }
                _showAuthModal.value = false
                pushToast("Account created & synced to Kamweflex Cloud!", ToastTone.SUCCESS)
                executePendingPostLoginJump()
                onDone(true, null)
            } catch (t: Throwable) {
                onDone(false, KamweflexFirebase.sanitizeErrorMessage(t.message, "Could not create account."))
            }
        }
    }

    fun sendPasswordReset(email: String, onDone: (Boolean, String) -> Unit) {
        viewModelScope.launch {
            try {
                KamweflexFirebase.auth.sendPasswordResetEmail(email.trim()).await()
                onDone(true, "Password reset email sent to $email.")
            } catch (t: Throwable) {
                onDone(false, KamweflexFirebase.sanitizeErrorMessage(t.message, "Could not send reset email."))
            }
        }
    }

    fun signOut() {
        KamweflexPlaybackBus.stopAndClear()
        KamweflexFirebase.auth.signOut()
        navigateTo(KamweflexPage.HOME)
        pushToast("Signed out safely.", ToastTone.INFO)
    }

    fun startPaystackDeposit(
        coins: Double,
        channels: List<String> = emptyList(),
        onUrlReady: (String?, String?) -> Unit
    ) {
        val user = currentUser.value ?: return
        val prof = currentProfile.value ?: return
        val econ = coinEconomy.value
        viewModelScope.launch {
            val init = paymentEngine.initializeDeposit(
                coins = coins,
                email = user.email ?: "user@kamweflex.com",
                displayName = prof.effectiveName,
                uid = user.uid,
                economy = econ,
                channels = channels
            )
            if (init.ok && init.authorizationUrl.isNotBlank()) {
                _pendingPaystackRef.value = init.reference
                onUrlReady(init.authorizationUrl, null)
            } else {
                onUrlReady(null, init.error.ifBlank { "Unable to initialize Paystack checkout." })
            }
        }
    }

    fun startPaystackDepositNaira(
        amountNaira: Double,
        channels: List<String>,
        onUrlReady: (String?, String?) -> Unit
    ) {
        startPaystackDepositForMethod(amountNaira, channels) { result ->
            if (result.ok && result.authorizationUrl.isNotBlank()) {
                onUrlReady(result.authorizationUrl, null)
            } else {
                onUrlReady(null, result.error.ifBlank { "Unable to initialize Paystack checkout." })
            }
        }
    }

    fun startPaystackDepositForMethod(
        amountNaira: Double,
        channels: List<String>,
        onResult: (PaystackInitResult) -> Unit
    ) {
        val user = currentUser.value ?: run {
            onResult(PaystackInitResult(false, error = "Please sign in first."))
            return
        }
        val prof = currentProfile.value ?: run {
            onResult(PaystackInitResult(false, error = "Loading your wallet profile... please try again."))
            return
        }
        val econ = coinEconomy.value
        viewModelScope.launch {
            try {
                val init = paymentEngine.initializeDepositNaira(
                    amountNaira = amountNaira,
                    channels = channels,
                    email = user.email ?: "user@kamweflex.com",
                    displayName = prof.effectiveName,
                    uid = user.uid,
                    economy = econ
                )
                if (init.ok && init.authorizationUrl.isNotBlank()) {
                    _pendingPaystackRef.value = init.reference
                    onResult(init)
                } else {
                    onResult(
                        init.copy(
                            ok = false,
                            error = init.error.ifBlank { "Unable to initialize Paystack checkout." }
                        )
                    )
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                val message = KamweflexFirebase.sanitizeErrorMessage(
                    error.message,
                    "Could not start Paystack checkout. Check your internet connection and try again."
                )
                onResult(PaystackInitResult(ok = false, error = message))
            }
        }
    }

    suspend fun pollPaystackStatusAndCredit(reference: String): Boolean {
        val cleanRef = reference.trim()
        if (cleanRef.length < 4) return false
        val statusRes = paymentEngine.pollTransactionStatus(cleanRef)
        if (!statusRes.paid) return false
        val creditRes = paymentEngine.verifyAndCreditDeposit(cleanRef, coinEconomy.value)
        return if (creditRes.isSuccess) {
            val coins = creditRes.getOrDefault(0.0)
            if (_pendingPaystackRef.value == cleanRef) _pendingPaystackRef.value = null
            pushToast("Deposit confirmed! Credited ${coins.toInt()} KM Coins.", ToastTone.SUCCESS)
            true
        } else {
            false
        }
    }

    fun verifyPendingPaystackDeposit(refOverride: String? = null) {
        val ref = (refOverride ?: _pendingPaystackRef.value)?.trim().orEmpty()
        if (ref.isEmpty()) {
            pushToast("No active Paystack payment reference found.", ToastTone.WARNING)
            return
        }
        viewModelScope.launch {
            val res = paymentEngine.verifyAndCreditDeposit(ref, coinEconomy.value)
            if (res.isSuccess) {
                val coins = res.getOrDefault(0.0)
                _pendingPaystackRef.value = null
                pushToast("Credited ${coins.toInt()} KM Coins to your wallet!", ToastTone.SUCCESS)
            } else {
                pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.WARNING)
            }
        }
    }

    fun saveAdminAnnouncementBanner(
        enabled: Boolean,
        text: String,
        speed: String,
        theme: String,
        onDone: ((Boolean, String) -> Unit)? = null
    ) {
        viewModelScope.launch {
            val res = repository.saveAnnouncementBannerSettings(enabled, text, speed, theme)
            if (res.isSuccess) {
                pushToast(
                    if (enabled) "Top announcement marquee updated live across Web & Android!"
                    else "Top announcement marquee hidden for all listeners.",
                    ToastTone.SUCCESS
                )
                onDone?.invoke(true, "Saved")
            } else {
                val msg = KamweflexFirebase.sanitizeErrorMessage(
                    res.exceptionOrNull()?.message,
                    "Failed to update announcement banner."
                )
                pushToast(msg, ToastTone.ERROR)
                onDone?.invoke(false, msg)
            }
        }
    }

    fun submitValidatedWithdrawal(
        coins: Double,
        bankName: String,
        bankCode: String,
        accountNumber: String,
        accountName: String,
        onDone: (Boolean, String) -> Unit
    ) {
        val prof = currentProfile.value ?: run {
            onDone(false, "Sign in required.")
            return
        }
        viewModelScope.launch {
            val res = paymentEngine.submitValidatedWithdrawal(
                requestedCoins = coins,
                profile = prof,
                economy = coinEconomy.value,
                bankName = bankName,
                bankCode = bankCode,
                accountNumber = accountNumber,
                accountName = accountName
            )
            if (res.isSuccess) {
                pushToast("Withdrawal request submitted for payout!", ToastTone.SUCCESS)
                onDone(true, "Withdrawal submitted")
            } else {
                val msg = KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message)
                pushToast(msg, ToastTone.ERROR)
                onDone(false, msg)
            }
        }
    }

    fun submitArtistUpload(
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
        autoDistribute: Boolean = true,
        onProgress: (Int) -> Unit = {},
        onDone: (Boolean, String) -> Unit
    ) {
        viewModelScope.launch {
            val res = try {
                repository.uploadArtistRelease(
                    title, artistName, featuring, album, genre, lyrics, mediaType, isPremium, mediaUri, coverUri, canvasUri, onProgress
                )
            } catch (t: Throwable) {
                if (t is kotlinx.coroutines.CancellationException) throw t
                Result.failure(t)
            }
            if (res.isSuccess) {
                val tr = res.getOrNull()!!
                if (autoDistribute) {
                    launch {
                        val dist = apiClient.distributeTrackGlobally(tr.id)
                            ?: repository.buildFallbackDistributionRecord(tr.id)
                        if (dist != null) {
                            repository.persistDistributionRelease(dist)
                        }
                    }
                }
                pushToast(
                    if (tr.status == "approved") "\"${tr.title}\" published live across Android & Web!"
                    else "\"${tr.title}\" uploaded for Admin approval!",
                    ToastTone.SUCCESS
                )
                onDone(true, "Upload completed")
            } else {
                val msg = KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message, "Upload failed.")
                pushToast(msg, ToastTone.ERROR)
                onDone(false, msg)
            }
        }
    }

    fun distributeTrackGlobally(trackId: String, onDone: ((Boolean) -> Unit)? = null) {
        if (currentUser.value == null) {
            _showAuthModal.value = true
            onDone?.invoke(false)
            return
        }
        viewModelScope.launch {
            val dist = apiClient.distributeTrackGlobally(trackId)
                ?: repository.buildFallbackDistributionRecord(trackId)
            if (dist != null) {
                repository.persistDistributionRelease(dist)
                pushToast("Global distribution queued for 16 platforms (ISRC ${dist.isrc}).", ToastTone.SUCCESS)
                onDone?.invoke(true)
            } else {
                pushToast("Could not generate global distribution package right now.", ToastTone.ERROR)
                onDone?.invoke(false)
            }
        }
    }

    fun syncDistributionLinks(trackId: String, onDone: ((Boolean) -> Unit)? = null) {
        if (currentUser.value == null) {
            _showAuthModal.value = true
            onDone?.invoke(false)
            return
        }
        viewModelScope.launch {
            val (matchedCount, dist) = apiClient.syncDistributionLinks(trackId)
            if (dist != null) {
                repository.persistDistributionRelease(dist)
                pushToast(
                    if (matchedCount > 0) "Verified $matchedCount live DSP storefront link(s)!"
                    else "No public storefront matches yet. Store delivery stays queued.",
                    if (matchedCount > 0) ToastTone.SUCCESS else ToastTone.INFO
                )
                onDone?.invoke(true)
            } else {
                pushToast("Could not scan external DSP platforms right now.", ToastTone.ERROR)
                onDone?.invoke(false)
            }
        }
    }

    fun updateManualDistributionLink(
        trackId: String,
        platformId: String,
        externalUrl: String,
        onDone: ((Boolean) -> Unit)? = null
    ) {
        viewModelScope.launch {
            val res = repository.updateManualDistributionLink(trackId, platformId, externalUrl)
            if (res.isSuccess) {
                pushToast("Saved verified storefront link!", ToastTone.SUCCESS)
                onDone?.invoke(true)
            } else {
                pushToast(
                    KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message, "Invalid link URL."),
                    ToastTone.ERROR
                )
                onDone?.invoke(false)
            }
        }
    }

    fun handleIncomingDeepLink(uri: Uri?) {
        if (uri == null) return
        val payRef = paymentEngine.extractPaystackReference(uri)
        if (!payRef.isNullOrBlank()) {
            verifyPendingPaystackDeposit(payRef)
            return
        }
        val bId = uri.getQueryParameter("broadcast")
        if (!bId.isNullOrBlank()) {
            joinLiveBroadcast(bId)
            return
        }
        val trackId = uri.getQueryParameter("track") ?: uri.getQueryParameter("trackId") ?: uri.getQueryParameter("video")
        if (!trackId.isNullOrBlank()) {
            viewModelScope.launch {
                val target = allTracks.value.firstOrNull { it.id == trackId }
                if (target != null) playTrack(target, expandPlayer = !target.isVideo)
            }
        }
    }

    private fun pushRealtimePresence(
        prof: UserPublicProfile?,
        page: KamweflexPage,
        track: Track?
    ) {
        realtimeSync.updatePresence(
            visitorId = visitorId,
            userId = prof?.uid,
            userName = prof?.effectiveName ?: "Guest Listener",
            avatarUrl = prof?.resolvedAvatarUrl,
            role = prof?.role ?: "listener",
            activePage = page.route,
            listeningTrackTitle = track?.title,
            listeningArtistName = track?.artistName
        )
        repository.updateOnlinePresence(
            clientId = visitorId,
            visitorId = visitorId,
            profile = prof,
            activePage = page.route,
            track = track
        )
    }

    fun openUpdateDialog() {
        _showUpdateDialog.value = true
        val current = _appUpdateState.value
        if (current !is AppUpdateState.Checking && current !is AppUpdateState.Downloading) {
            checkForAppUpdate(silent = false)
        }
    }

    fun dismissUpdateDialog() {
        _showUpdateDialog.value = false
    }

    fun checkForAppUpdate(
        silent: Boolean = false,
        notifyUpToDate: Boolean = true,
        showErrorDialogOnFailure: Boolean = true
    ) {
        val current = _appUpdateState.value
        if (current is AppUpdateState.Downloading) {
            if (!silent) _showUpdateDialog.value = true
            return
        }
        if (current is AppUpdateState.Checking) return

        viewModelScope.launch {
            _appUpdateState.value = AppUpdateState.Checking
            val res = appUpdater.checkForUpdates()
            if (res.isSuccess) {
                val info = res.getOrThrow()
                if (info.isUpdateAvailable) {
                    val cached = appUpdater.findCachedReadyApk(info)
                    if (silent) {
                        val readyApk = cached ?: appUpdater.downloadUpdateApk(info) { _, _, _ -> }.getOrNull()
                        if (readyApk != null) {
                            _appUpdateState.value = AppUpdateState.ReadyToInstall(info, readyApk)
                            if (
                                shouldTriggerSilentBackgroundInstall(
                                    info = info,
                                    canRequestPackageInstalls = appUpdater.canRequestPackageInstalls(),
                                    signingCertificateMatches = appUpdater.hasMatchingSigningCertificate(readyApk)
                                )
                            ) {
                                appUpdater.installSilentlyInBackground(
                                    apkFile = readyApk,
                                    allowInteractiveConfirmIfForeground = false
                                )
                            }
                        } else {
                            _appUpdateState.value = AppUpdateState.UpdateAvailable(info)
                        }
                    } else {
                        _appUpdateState.value = if (cached != null) {
                            AppUpdateState.ReadyToInstall(info, cached)
                        } else {
                            AppUpdateState.UpdateAvailable(info)
                        }
                        _showUpdateDialog.value = true
                    }
                } else {
                    _appUpdateState.value = AppUpdateState.UpToDate(info)
                    if (!silent && notifyUpToDate) {
                        pushToast(
                            "You're on the latest Kamweflex APK (v${info.installedVersionName}).",
                            ToastTone.SUCCESS
                        )
                    }
                }
            } else {
                val msg = res.exceptionOrNull()?.message?.takeIf { it.isNotBlank() }
                    ?: "Could not check GitHub for updates."
                if (silent || !showErrorDialogOnFailure) {
                    _appUpdateState.value = AppUpdateState.Idle
                } else {
                    _appUpdateState.value = AppUpdateState.Error(msg)
                    _showUpdateDialog.value = true
                }
            }
        }
    }

    fun startAppUpdateDownload() {
        val current = _appUpdateState.value
        val info = when (current) {
            is AppUpdateState.UpdateAvailable -> current.info
            is AppUpdateState.ReadyToInstall -> {
                installReadyApk(current.info, current.apkFile)
                return
            }
            is AppUpdateState.NeedsInstallPermission -> {
                installReadyApk(current.info, current.apkFile)
                return
            }
            is AppUpdateState.InstallerLaunched -> {
                installReadyApk(current.info, current.apkFile)
                return
            }
            is AppUpdateState.Error -> current.info
            else -> null
        } ?: run {
            checkForAppUpdate(silent = false)
            return
        }

        updateDownloadJob?.cancel()
        updateDownloadJob = viewModelScope.launch {
            _appUpdateState.value = AppUpdateState.Downloading(info, 0L, info.sizeBytes, 0f)
            val dlRes = appUpdater.downloadUpdateApk(info) { downloaded, total, progress ->
                _appUpdateState.value = AppUpdateState.Downloading(info, downloaded, total, progress)
            }
            if (dlRes.isSuccess) {
                installReadyApk(info, dlRes.getOrThrow())
            } else {
                val msg = dlRes.exceptionOrNull()?.message?.takeIf { it.isNotBlank() }
                    ?: "Failed to download Kamweflex update."
                _appUpdateState.value = AppUpdateState.Error(msg, info)
                pushToast(msg, ToastTone.ERROR)
            }
        }
    }

    fun installReadyApk(info: AppUpdateInfo, apkFile: File) {
        if (!apkFile.exists()) {
            _appUpdateState.value = AppUpdateState.UpdateAvailable(info)
            startAppUpdateDownload()
            return
        }
        if (!appUpdater.canRequestPackageInstalls()) {
            awaitingInstallPermissionApk = info to apkFile
            _appUpdateState.value = AppUpdateState.NeedsInstallPermission(info, apkFile)
            runCatching {
                getApplication<Application>().startActivity(appUpdater.buildUnknownSourcesSettingsIntent())
            }.onFailure {
                pushToast("Enable 'Install unknown apps' for Kamweflex in Settings.", ToastTone.WARNING)
            }
            return
        }
        if (!appUpdater.hasMatchingSigningCertificate(apkFile)) {
            val msg = "Update package uses a different signing key than the installed APK. Reinstall once from the Kamweflex website to unify signing keys."
            _appUpdateState.value = AppUpdateState.Error(msg, info)
            pushToast(msg, ToastTone.WARNING)
            return
        }
        awaitingInstallPermissionApk = null
        _appUpdateState.value = AppUpdateState.ReadyToInstall(info, apkFile)
        viewModelScope.launch {
            val silentAttempt = appUpdater.installSilentlyInBackground(
                apkFile = apkFile,
                allowInteractiveConfirmIfForeground = true
            )
            if (silentAttempt is SilentInstallAttempt.SessionCommitted) {
                _appUpdateState.value = AppUpdateState.InstallerLaunched(info, apkFile)
            } else {
                val launchRes = appUpdater.launchInPlaceInstaller(apkFile)
                if (launchRes.isSuccess) {
                    _appUpdateState.value = AppUpdateState.InstallerLaunched(info, apkFile)
                } else {
                    val msg = launchRes.exceptionOrNull()?.message?.takeIf { it.isNotBlank() }
                        ?: "Could not open Android package installer."
                    _appUpdateState.value = AppUpdateState.Error(msg, info)
                    pushToast(msg, ToastTone.ERROR)
                }
            }
        }
    }

    fun openInstallPermissionSettings() {
        val pending = awaitingInstallPermissionApk
            ?: (_appUpdateState.value as? AppUpdateState.NeedsInstallPermission)?.let { it.info to it.apkFile }
        if (pending != null) {
            awaitingInstallPermissionApk = pending
        }
        runCatching {
            getApplication<Application>().startActivity(appUpdater.buildUnknownSourcesSettingsIntent())
        }.onFailure {
            pushToast("Enable 'Install unknown apps' for Kamweflex in Android Settings.", ToastTone.WARNING)
        }
    }

    fun resumePendingAppInstallIfPermitted() {
        val pending = awaitingInstallPermissionApk ?: return
        if (appUpdater.canRequestPackageInstalls()) {
            awaitingInstallPermissionApk = null
            installReadyApk(pending.first, pending.second)
        }
    }

}

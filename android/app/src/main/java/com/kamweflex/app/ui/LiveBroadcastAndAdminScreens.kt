package com.kamweflex.app.ui

import android.content.Intent
import android.os.Build
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.AspectRatio
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.Cameraswitch
import androidx.compose.material.icons.filled.CardGiftcard
import androidx.compose.material.icons.filled.ChatBubble
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Flip
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.QueueMusic
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.StopCircle
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.ThumbUp
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.VideocamOff
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Divider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.scale
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.zIndex
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import coil.compose.AsyncImage
import com.kamweflex.app.GiftCatalogItem
import com.kamweflex.app.KamweflexFirebase
import com.kamweflex.app.KamweflexRuntimeConfig
import com.kamweflex.app.buildKamweflexWebBroadcastUrl
import com.kamweflex.app.KamweflexViewModel
import com.kamweflex.app.LiveBroadcastActivityRecap
import com.kamweflex.app.LiveBroadcastComment
import com.kamweflex.app.LiveBroadcastSession
import com.kamweflex.app.LiveBroadcastViewer
import com.kamweflex.app.LiveMusicChallenge
import com.kamweflex.app.LiveSongRequest
import com.kamweflex.app.MediaRepairRequestItem
import com.kamweflex.app.ArtistVerificationRequestItem
import com.kamweflex.app.LiveStageGuest
import com.kamweflex.app.OnlinePresenceUser
import com.kamweflex.app.PlayerSnapshot
import com.kamweflex.app.R
import com.kamweflex.app.SongLyricsRecord
import com.kamweflex.app.ThemeSettings
import com.kamweflex.app.ToastTone
import com.kamweflex.app.Track
import com.kamweflex.app.TransactionRecord
import com.kamweflex.app.UserPublicProfile
import com.kamweflex.app.formatCompactCount
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

private fun liveCommenterNameColor(userId: String): Color {
    val palette = listOf(
        Color(0xFFFF4D6D), // vivid rose
        Color(0xFFFF8A3D), // tangerine
        Color(0xFFFFC857), // golden amber
        Color(0xFFE6F14A), // electric lime
        Color(0xFF7DDE3A), // neon green
        Color(0xFF22C55E), // emerald
        Color(0xFF18D6A5), // mint
        Color(0xFF20C8D8), // turquoise
        Color(0xFF36A3FF), // bright blue
        Color(0xFF596BFF), // indigo
        Color(0xFF9B6BFF), // violet
        Color(0xFFD66BFF), // orchid
        Color(0xFFFF5BCB), // hot pink
        Color(0xFFFF6F91), // coral pink
        Color(0xFFB8E986)  // fresh chartreuse
    )
    val stableIndex = (userId.ifBlank { "kamweflex" }.hashCode() and Int.MAX_VALUE) % palette.size
    return palette[stableIndex]
}

private data class FloatingHeartBurst(
    val id: Long,
    val xPx: Float,
    val yPx: Float,
    val driftPx: Float,
    val risePx: Float,
    val tiltDeg: Float,
    val emoji: String
)

private val TIKTOK_HEART_EMOJIS = listOf("❤️", "💖", "💗", "💚", "💛", "🧡")

private data class GiftRecipientOption(
    val uid: String,
    val name: String,
    val roleLabel: String
)

@Composable
fun LiveTvScreen(
    vm: KamweflexViewModel,
    broadcasts: List<LiveBroadcastSession>,
    recentBroadcasts: List<LiveBroadcastSession>,
    selectedBroadcastId: String?,
    comments: List<LiveBroadcastComment>,
    viewers: List<LiveBroadcastViewer>,
    guests: List<LiveStageGuest>,
    challenges: List<LiveMusicChallenge>,
    songRequests: List<LiveSongRequest>,
    catalogTracks: List<Track>,
    playerSnapshot: PlayerSnapshot,
    giftCatalog: List<GiftCatalogItem>,
    followedIds: Set<String>,
    currentProfile: UserPublicProfile?
) {
    val palette = LocalKamweflexColors.current
    val allPublicProfiles by vm.allUsers.collectAsState()
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val density = LocalDensity.current
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    val clipboardManager = LocalClipboardManager.current
    val currentUid = currentProfile?.uid.orEmpty()
    val lifecycleOwner = LocalLifecycleOwner.current

    // Keep the live room connected, but stop publishing camera and microphone
    // whenever Android backgrounds the app. Resume the user's selected media
    // when Kamweflex returns to the foreground.
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_STOP -> vm.onAppBackgrounded()
                Lifecycle.Event.ON_RESUME -> vm.onAppForegrounded()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        if (lifecycleOwner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) {
            vm.onAppForegrounded()
        }
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }
    val activeTapNames by vm.activeBroadcastTapNames.collectAsState()
    val localPendingLikes by vm.localPendingLikes.collectAsState()
    val rtcEglContext by vm.rtcEglContext.collectAsState()
    val rtcLocalVideoTrack by vm.rtcLocalVideoTrack.collectAsState()
    val rtcRemoteVideoTracks by vm.rtcRemoteVideoTracks.collectAsState()
    val liveKitRoom by vm.liveKitRoom.collectAsState()
    val liveKitLocalVideoTrack by vm.liveKitLocalVideoTrack.collectAsState()
    val liveKitRemoteVideoTracks by vm.liveKitRemoteVideoTracks.collectAsState()
    val liveKitModeActive by vm.liveKitModeActive.collectAsState()
    val voicePitchState by vm.voicePitchState.collectAsState()
    val voiceAutoTuneEngineReady by vm.voiceAutoTuneEngineReady.collectAsState()
    val voiceAutoTuneEngineFailed by vm.voiceAutoTuneEngineFailed.collectAsState()
    val rtcPeerConnectionState by vm.rtcPeerConnectionState.collectAsState()
    val guestUseFrontCamera by vm.guestUseFrontCamera.collectAsState()
    val mediaPermissions = rememberLiveMediaPermissions { _, _ ->
        vm.notifyLiveMediaPermissionsChanged()
    }
    LaunchedEffect(mediaPermissions.hasCamera, mediaPermissions.hasAudio) {
        vm.notifyLiveMediaPermissionsChanged()
    }

    var categoryTab by remember { mutableStateOf("For You") }
    var commentDraft by remember(selectedBroadcastId) { mutableStateOf("") }
    var showGiftDrawer by remember(selectedBroadcastId) { mutableStateOf(false) }
    var giftSending by remember(selectedBroadcastId) { mutableStateOf(false) }
    var selectedGiftCategory by remember { mutableStateOf("All") }
    var selectedGiftRecipientUid by remember(selectedBroadcastId) { mutableStateOf("") }
    var selectedGiftRecipientName by remember(selectedBroadcastId) { mutableStateOf("") }
    var showViewersSheet by remember(selectedBroadcastId) { mutableStateOf(false) }
    var showStageBoardSheet by remember(selectedBroadcastId) { mutableStateOf(false) }
    var showChallengeModal by remember(selectedBroadcastId) { mutableStateOf(false) }
    var showMusicDeckModal by remember(selectedBroadcastId) { mutableStateOf(false) }
    var showMoreActionsModal by remember(selectedBroadcastId) { mutableStateOf(false) }
    var showCameraToolsModal by remember(selectedBroadcastId) { mutableStateOf(false) }
    var showVoiceStudioModal by remember { mutableStateOf(false) }
    var showGoLiveModal by remember { mutableStateOf(false) }
    var showHostMessageDialog by remember(selectedBroadcastId) { mutableStateOf(false) }
    var hostMessageDraft by remember(selectedBroadcastId) { mutableStateOf("") }
    var voiceReverbMix by remember { mutableFloatStateOf(0.07f) }
    var voiceDelayMix by remember { mutableFloatStateOf(0.0f) }
    var voiceDelayMs by remember { mutableIntStateOf(220) }
    var voicePreset by remember { mutableStateOf("Subtle") }
    var voiceAutoTuneEnabled by remember { mutableStateOf(false) }
    var voiceAutoTuneStrength by remember { mutableFloatStateOf(0.85f) }
    var voiceAutoTuneRetune by remember { mutableFloatStateOf(0.72f) }
    var voiceAutoTuneRoot by remember { mutableIntStateOf(0) }
    var voiceAutoTuneMajor by remember { mutableStateOf(true) }
    var voicePitchShiftSemitones by remember { mutableFloatStateOf(0f) }
    var voiceMicTestActive by remember { mutableStateOf(false) }
    var voiceMicPreviewPermissionPending by remember { mutableStateOf(false) }
    var voiceStudioReturnToGoLive by remember { mutableStateOf(false) }
    val closeVoiceStudio = {
        if (voiceMicTestActive) {
            vm.stopVoiceMicTest()
            voiceMicTestActive = false
        }
        showVoiceStudioModal = false
        if (voiceStudioReturnToGoLive) {
            voiceStudioReturnToGoLive = false
            showGoLiveModal = true
        }
    }
    val startVoiceMicPreview = {
        val started = vm.startVoiceMicTest(
            voiceReverbMix, voiceDelayMix, voiceDelayMs,
            voiceAutoTuneEnabled, voiceAutoTuneStrength,
            voiceAutoTuneRoot, voiceAutoTuneMajor, voiceAutoTuneRetune,
            voicePitchShiftSemitones
        )
        voiceMicTestActive = started
        if (!started) vm.pushToast(
            "Could not start microphone test. Check microphone permission and audio output.",
            ToastTone.WARNING
        )
    }
    val requestVoiceMicPreview = {
        if (!mediaPermissions.hasAudio || Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // On Android 12+, request Bluetooth CONNECT alongside mic/camera access so
            // Android can route Bluetooth headset microphones and playback correctly.
            voiceMicPreviewPermissionPending = true
            mediaPermissions.requestPermissions()
        } else {
            startVoiceMicPreview()
        }
    }

    LaunchedEffect(mediaPermissions.hasAudio, voiceMicPreviewPermissionPending) {
        if (voiceMicPreviewPermissionPending && mediaPermissions.hasAudio) {
            voiceMicPreviewPermissionPending = false
            startVoiceMicPreview()
        }
    }

    LaunchedEffect(voiceMicTestActive) {
        if (voiceMicTestActive) {
            while (true) {
                delay(400)
                if (!vm.isVoiceMicTestRunning()) {
                    voiceMicTestActive = false
                    vm.pushToast(
                        "Microphone preview stopped unexpectedly. Check microphone access or audio routing.",
                        ToastTone.WARNING
                    )
                    break
                }
            }
        }
    }

    LaunchedEffect(voiceAutoTuneEngineFailed) {
        if (voiceAutoTuneEngineFailed) {
            vm.pushToast(
                "AutoTune audio engine could not load. Voice preview will remain uncorrected until this is fixed.",
                ToastTone.WARNING
            )
        }
    }
    val applyVoiceEffects = {
        vm.setLiveVoiceEffects(
            voiceReverbMix, voiceDelayMix, voiceDelayMs,
            voiceAutoTuneEnabled, voiceAutoTuneStrength,
            voiceAutoTuneRoot, voiceAutoTuneMajor, voiceAutoTuneRetune,
            voicePitchShiftSemitones
        )
        if (voiceMicTestActive) {
            vm.updateVoiceMicTest(
                voiceReverbMix, voiceDelayMix, voiceDelayMs,
                voiceAutoTuneEnabled, voiceAutoTuneStrength,
                voiceAutoTuneRoot, voiceAutoTuneMajor, voiceAutoTuneRetune,
                voicePitchShiftSemitones
            )
        }
    }
    var showReportModal by remember(selectedBroadcastId) { mutableStateOf(false) }
    var showEndLiveConfirmDialog by remember(selectedBroadcastId) { mutableStateOf(false) }
    var showRankingModal by remember(selectedBroadcastId) { mutableStateOf(false) }
    var rankingModalTab by remember { mutableStateOf("Daily") }
    var showEmojiPicker by remember(selectedBroadcastId) { mutableStateOf(false) }
    var selectedRecentBroadcast by remember { mutableStateOf<LiveBroadcastSession?>(null) }
    var recentActivityRecap by remember { mutableStateOf<LiveBroadcastActivityRecap?>(null) }
    var recentActivityLoading by remember { mutableStateOf(false) }
    var reportReason by remember { mutableStateOf("Inappropriate or harmful content") }
    var reportDetails by remember { mutableStateOf("") }
    var userExitedStage by remember { mutableStateOf(false) }
    var minimizedBroadcastId by remember { mutableStateOf<String?>(null) }
    var stageAudioSyncEnabled by remember(selectedBroadcastId) { mutableStateOf(true) }
    var stageSizePx by remember { mutableStateOf(IntSize.Zero) }
    val heartBursts = remember { mutableStateListOf<FloatingHeartBurst>() }

    // Native Portrait Wide-Camera & TikTok Stage Look State
    var wideFramingEnabled by remember { mutableStateOf(true) }
    var selfieMirrorEnabled by remember { mutableStateOf(true) }
    var liveStageZoomScale by remember { mutableFloatStateOf(1.0f) }
    var liveStageFilter by remember { mutableStateOf("Natural") }
    var stageGiftGoalCoins by remember(selectedBroadcastId) { mutableIntStateOf(500) }

    // Go Live form state
    var goLiveTitle by remember { mutableStateOf("") }
    var goLiveCategory by remember { mutableStateOf("Music Showcase") }
    var goLiveDesc by remember { mutableStateOf("") }
    var goLiveMode by remember { mutableStateOf("video") }
    var goLiveFacing by remember { mutableStateOf("front") }
    var goLiveSubmitting by remember { mutableStateOf(false) }
    var goLiveCategoryExpanded by remember { mutableStateOf(false) }
    var goLivePrivate by remember { mutableStateOf(false) }
    var privateInviteCandidates by remember { mutableStateOf<List<UserPublicProfile>>(emptyList()) }
    var privateInviteCandidatesLoading by remember { mutableStateOf(false) }
    val selectedPrivateInviteUids = remember { mutableStateListOf<String>() }
    val goLiveCategories = remember { listOf("Music Showcase", "Acoustic", "DJ Set", "Freestyle", "Behind the Scenes", "Chat & Q&A") }

    // Challenge builder state
    var chalTitle by remember { mutableStateOf("") }
    var chalCategory by remember { mutableStateOf("Freestyle") }
    var chalDurationSeconds by remember { mutableIntStateOf(180) }
    var chalEntryMode by remember(selectedBroadcastId) { mutableStateOf("free") }
    val selectedContestantUids = remember(selectedBroadcastId) { mutableStateListOf<String>() }
    var selectedPrizeGiftId by remember(giftCatalog) {
        mutableStateOf(giftCatalog.firstOrNull()?.id.orEmpty())
    }
    var chalSubmitting by remember { mutableStateOf(false) }

    // Song deck / request state
    var deckSearchQuery by remember { mutableStateOf("") }
    var customReqTitle by remember { mutableStateOf("") }
    var customReqArtist by remember { mutableStateOf("") }

    val visibleBroadcasts = remember(broadcasts, currentUid) {
        broadcasts.filter { room ->
            currentUid.isBlank() || !room.blockedUserIds.contains(currentUid)
        }
    }
    LaunchedEffect(minimizedBroadcastId, visibleBroadcasts) {
        val minimizedId = minimizedBroadcastId
        if (minimizedId != null && visibleBroadcasts.none { it.id == minimizedId }) {
            minimizedBroadcastId = null
        }
    }

    val activeRoom = remember(visibleBroadcasts, selectedBroadcastId) {
        if (selectedBroadcastId.isNullOrBlank()) null
        else visibleBroadcasts.firstOrNull { it.id == selectedBroadcastId }
    }

    if (activeRoom != null) {
        val isActiveHost = currentUid.isNotBlank() && currentUid == activeRoom.artistId
        val myGuestRecord = remember(guests, currentUid) {
            guests.firstOrNull { it.uid == currentUid }
        }
        val isOnStageLocal = isActiveHost || myGuestRecord?.status == "on_stage"
        val localMicActive = when {
            isActiveHost -> activeRoom.hasAudio
            myGuestRecord?.status == "on_stage" -> !myGuestRecord.micMuted
            else -> false
        }
        val micAmplitude = rememberMicAmplitudeLevel(
            enabled = isOnStageLocal && localMicActive,
            hasAudioPermission = mediaPermissions.hasAudio,
            passiveWebRtcActive = isOnStageLocal
        )

        LaunchedEffect(
            activeRoom.id,
            activeRoom.nowPlayingTrackId,
            activeRoom.nowPlayingStartedAtMs,
            activeRoom.nowPlayingPositionMs,
            activeRoom.nowPlayingPaused,
            stageAudioSyncEnabled
        ) {
            vm.syncStageTrackForParticipant(activeRoom, stageAudioSyncEnabled)
        }

        val pagerRooms = remember(visibleBroadcasts, activeRoom.id) {
            if (visibleBroadcasts.any { it.id == activeRoom.id }) visibleBroadcasts else listOf(activeRoom)
        }
        val initialIdx = remember(pagerRooms, activeRoom.id) {
            pagerRooms.indexOfFirst { it.id == activeRoom.id }.coerceAtLeast(0)
        }
        val pagerState = rememberPagerState(initialPage = initialIdx) { pagerRooms.size }

        LaunchedEffect(pagerState.settledPage, pagerRooms.size) {
            val targetRoom = pagerRooms.getOrNull(pagerState.settledPage)
            if (targetRoom != null && targetRoom.id != selectedBroadcastId) {
                vm.joinLiveBroadcast(targetRoom.id)
            }
        }

        val triggerHeartBurst: (LiveBroadcastSession, Offset?) -> Unit = { room, tapOffset ->
            val burstId = System.nanoTime()
            val fallbackX = if (stageSizePx.width > 0) stageSizePx.width - with(density) { 46.dp.toPx() } else 280f
            val fallbackY = if (stageSizePx.height > 0) stageSizePx.height * 0.62f else 540f
            val xPx = tapOffset?.x ?: fallbackX
            val yPx = tapOffset?.y ?: fallbackY
            val driftPx = with(density) { ((-34)..34).random().dp.toPx() }
            val risePx = with(density) { (130..195).random().dp.toPx() }
            val tiltDeg = ((-22)..22).random().toFloat()
            val emoji = TIKTOK_HEART_EMOJIS.random()
            heartBursts.add(FloatingHeartBurst(burstId, xPx, yPx, driftPx, risePx, tiltDeg, emoji))
            if (heartBursts.size > 48) {
                heartBursts.removeAt(0)
            }
            vm.sendLiveHeartTap(room.id, notifyHost = room.artistId != currentUid)
            scope.launch {
                delay(1050L)
                heartBursts.removeAll { it.id == burstId }
            }
        }

        val openGiftSheetFor: (String, String) -> Unit = { targetUid, targetName ->
            selectedGiftRecipientUid = targetUid
            selectedGiftRecipientName = targetName
            showGiftDrawer = true
        }

        VerticalPager(
            state = pagerState,
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFF050505))
        ) { pageIdx ->
            val room = pagerRooms[pageIdx]
            val commentsListState = rememberLazyListState()
            val rightRailScrollState = rememberScrollState()
            var commentInputFocused by remember(room.id) { mutableStateOf(false) }
            val isImeVisible = WindowInsets.ime.getBottom(density) > 0
            val isTypingComment = commentInputFocused || isImeVisible
            val roomComments = remember(comments, room.id, activeRoom.id) {
                if (room.id == activeRoom.id) {
                    comments.filter { it.broadcastId.isBlank() || it.broadcastId == room.id }
                } else emptyList()
            }
            val displayedComments = roomComments
            LaunchedEffect(displayedComments.size, room.id, isTypingComment) {
                if (room.id == activeRoom.id && displayedComments.isNotEmpty()) {
                    runCatching { commentsListState.animateScrollToItem(displayedComments.lastIndex) }
                }
            }
            val isHost = currentUid.isNotBlank() && currentUid == room.artistId
            val isHostOrAdmin = isHost || (currentProfile?.isPrivilegedAdmin == true)
            LaunchedEffect(room.id, isHost, activeRoom.id) {
                if (isHost && room.id == activeRoom.id) {
                    while (true) {
                        vm.repository.refreshLiveBroadcastFollowerCount(room.id)
                        delay(30_000L)
                    }
                }
            }
            val isFollowed = followedIds.contains(room.artistId)
            val roomGuests = if (room.id == activeRoom.id) guests else emptyList()
            val onStageGuests = remember(roomGuests) {
                roomGuests.filter { it.status == "on_stage" }
            }
            val pendingRequests = remember(roomGuests) {
                roomGuests.filter { it.status == "requested" }
            }
            val myGuest = remember(roomGuests, currentUid) {
                roomGuests.firstOrNull { it.uid == currentUid }
            }
            val activeChallenge = remember(challenges, room.activeChallengeId, room.id) {
                if (room.id != activeRoom.id) null
                else challenges.firstOrNull { it.id == room.activeChallengeId && it.status == "active" }
                    ?: challenges.firstOrNull { it.status == "active" }
            }
            val latestGiftOrWin = remember(roomComments, room.id) {
                if (room.id == activeRoom.id) roomComments.lastOrNull { it.type == "gift" } else null
            }
            var sessionGiftCoins by remember(room.id, currentUid) { mutableStateOf(0.0) }
            LaunchedEffect(room.id, currentUid, latestGiftOrWin?.id) {
                sessionGiftCoins = if (currentUid.isNotBlank()) {
                    vm.repository.fetchLiveSessionEarnedCoins(room.id, currentUid)
                } else 0.0
            }
            var visibleGiftCelebration by remember(room.id) { mutableStateOf<LiveBroadcastComment?>(null) }
            var giftCelebrationCompact by remember(room.id) { mutableStateOf(false) }
            LaunchedEffect(room.id, latestGiftOrWin?.id) {
                val incomingGift = latestGiftOrWin ?: return@LaunchedEffect
                visibleGiftCelebration = incomingGift
                giftCelebrationCompact = false
                delay(850L)
                giftCelebrationCompact = true
                delay(1850L)
                if (visibleGiftCelebration?.id == incomingGift.id) {
                    visibleGiftCelebration = null
                    giftCelebrationCompact = false
                }
            }
            val displayLikes = room.totalLikes.toLong() + (localPendingLikes[room.id] ?: 0L)
            // The host is not an audience viewer. Firestore's room.viewerCount currently
            // includes the host session, so subtract one and also exclude the host UID from
            // the live audience list before showing the counter.
            val audienceCountFromRoom = (room.viewerCount - 1).coerceAtLeast(0)
            val audienceCountFromList = viewers.count { it.uid != room.artistId }
            val displayViewers = maxOf(audienceCountFromRoom, if (room.id == activeRoom.id) audienceCountFromList else 0)
            val shareLiveUrl = remember(room.id) {
                buildKamweflexWebBroadcastUrl(room.id)
            }
            var elapsedSec by remember(room.id, room.startedAtMs) {
                mutableLongStateOf(
                    if (room.startedAtMs > 0L) ((System.currentTimeMillis() - room.startedAtMs) / 1000L).coerceAtLeast(0L) else 0L
                )
            }
            LaunchedEffect(room.id, room.startedAtMs) {
                while (true) {
                    elapsedSec = if (room.startedAtMs > 0L) {
                        ((System.currentTimeMillis() - room.startedAtMs) / 1000L).coerceAtLeast(0L)
                    } else 0L
                    delay(1000L)
                }
            }

            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xFF050505))
                    .onSizeChanged { stageSizePx = it }
            ) {
                val isSmallWidth = maxWidth < 360.dp
                // Keep stage geometry independent of the IME/comment composer.
                val isCompactHeight = maxHeight < 680.dp
                val isVeryShortHeight = maxHeight < 560.dp
                val hPad = if (isSmallWidth) 6.dp else 10.dp
                val vGap = if (isVeryShortHeight || isTypingComment) 4.dp else 6.dp
                val avatarSize = when {
                    isVeryShortHeight || isSmallWidth -> 26.dp
                    isCompactHeight -> 29.dp
                    else -> 32.dp
                }
                val topIconSize = when {
                    isVeryShortHeight || isSmallWidth -> 25.dp
                    isCompactHeight -> 27.dp
                    else -> 30.dp
                }
                val railWidth = when {
                    isTypingComment && isSmallWidth -> 36.dp
                    isTypingComment -> 38.dp
                    isSmallWidth -> 40.dp
                    isCompactHeight -> 44.dp
                    else -> 50.dp
                }
                val railButtonSize = when {
                    isTypingComment || isVeryShortHeight -> 28.dp
                    isSmallWidth || isCompactHeight -> 32.dp
                    else -> 36.dp
                }
                val railIconSize = when {
                    isTypingComment || isVeryShortHeight -> 14.dp
                    isSmallWidth || isCompactHeight -> 16.dp
                    else -> 18.dp
                }
                val railSpacing = if (isTypingComment || isVeryShortHeight || isSmallWidth) 4.dp else 5.dp
                val railLabelFont = if (isSmallWidth || isCompactHeight) 8.sp else 9.sp
                val showRailLabels = !isTypingComment && !isVeryShortHeight
                val bodyFont = if (isSmallWidth) 10.sp else 11.sp
                val smallFont = if (isSmallWidth) 9.sp else 10.sp
                val tinyFont = if (isSmallWidth) 8.sp else 9.sp

                // LAYER 1: Portrait Wide Native LiveKit SFU / WebRTC Video (Solo Host background)
                val lkHostVideoTrack = remember(isHost, room.id, activeRoom.id, room.artistId, liveKitLocalVideoTrack, liveKitRemoteVideoTracks) {
                    if (room.id != activeRoom.id) null
                    else if (isHost) liveKitLocalVideoTrack
                    else liveKitRemoteVideoTracks[room.artistId]
                }
                val hasActiveLiveKitHostSurface = room.id == activeRoom.id &&
                    room.mode != "audio" &&
                    liveKitRoom != null &&
                    lkHostVideoTrack != null
                val hostVideoTrack = remember(isHost, room.id, activeRoom.id, room.artistId, rtcLocalVideoTrack, rtcRemoteVideoTracks) {
                    if (room.id != activeRoom.id) null
                    else if (isHost) rtcLocalVideoTrack
                    else rtcRemoteVideoTracks[room.artistId]
                }
                val hasActiveHostVideoSurface = room.id == activeRoom.id &&
                    room.mode != "audio" &&
                    hostVideoTrack != null &&
                    rtcEglContext != null
                val mirrorHost = isHost && selfieMirrorEnabled && room.cameraFacing != "back" // Mirror only an enabled front-camera self-preview.
                val stageLookTint = when (liveStageFilter) {
                    "Warm Stage" -> Color(0x1FF59E0B)
                    "Studio Crisp" -> Color(0x181DB954)
                    "Golden Hour" -> Color(0x22FB7185)
                    else -> Color.Transparent
                }
                val hasStageBoxes = onStageGuests.isNotEmpty() && room.id == activeRoom.id

                if (!hasStageBoxes) {
                    // Solo host camera stays centered while preserving the camera's full aspect ratio.
                    // The selected framing mode controls fit-versus-fill; the zoom selector scales
                    // only the video surface and never changes camera selection or stream capture.
                    // Profile, comments, gifts and action controls remain separate overlays.
                    val videoFramingModifier = Modifier
                        .fillMaxSize()
                        .clipToBounds()
                        .graphicsLayer {
                            scaleX = liveStageZoomScale
                            scaleY = liveStageZoomScale
                        }
                        // Heart taps belong to the video surface only. Comment rows,
                        // composer, profile and action controls keep their own gestures.
                        .pointerInput(room.id) {
                            detectTapGestures { tapOffset ->
                                triggerHeartBurst(room, tapOffset)
                            }
                        }

                    if (hasActiveLiveKitHostSurface) {
                        KamweflexLiveKitVideoSurface(
                            room = liveKitRoom,
                            videoTrack = lkHostVideoTrack,
                            mirror = mirrorHost,
                            useTextureOverlay = true,
                            wideFit = wideFramingEnabled,
                            modifier = videoFramingModifier
                        )
                    } else if (hasActiveHostVideoSurface) {
                        KamweflexWebRtcVideoSurface(
                            videoTrack = hostVideoTrack,
                            eglContext = rtcEglContext,
                            mirror = mirrorHost,
                            useTextureOverlay = true,
                            wideFit = wideFramingEnabled,
                            modifier = videoFramingModifier
                        )
                    } else if (isHost && room.id == activeRoom.id && room.mode != "audio" && !mediaPermissions.hasCamera) {
                        KamweflexPortraitCameraPreview(
                            useFrontCamera = room.cameraFacing != "back",
                            enabled = true,
                            hasCameraPermission = false,
                            onRequestPermission = mediaPermissions.requestPermissions,
                            mirrorPreview = selfieMirrorEnabled && room.cameraFacing != "back",
                            wideFit = wideFramingEnabled,
                            zoomMultiplier = 1.0f,
                            modifier = Modifier.fillMaxSize()
                        )
                    } else if (room.thumbnailUrl.isNotBlank()) {
                        AsyncImage(
                            model = room.thumbnailUrl,
                            contentDescription = room.title,
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Crop
                        )
                    } else {
                        Image(
                            painter = painterResource(id = R.drawable.kamweflex_logo),
                            contentDescription = room.title,
                            modifier = Modifier
                                .size(if (isCompactHeight) 110.dp else 150.dp)
                                .align(Alignment.Center)
                                .alpha(0.32f)
                        )
                    }
                    if (stageLookTint != Color.Transparent) {
                        Box(modifier = Modifier.fillMaxSize().background(stageLookTint))
                    }
                }


                // Center Stage Identity (shown for Audio Stage or while video stream connects in solo mode)
                if (!hasStageBoxes && !hasActiveHostVideoSurface && !hasActiveLiveKitHostSurface && !(isHost && room.id == activeRoom.id && room.mode != "audio" && !mediaPermissions.hasCamera)) {
                    Column(
                        modifier = Modifier
                            .align(Alignment.Center)
                            .padding(horizontal = 24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        val pulseGlow = if (room.hasAudio) 0.5f + micAmplitude * 0.5f else 0.25f
                        Box(
                            modifier = Modifier
                                .size(if (isCompactHeight) 72.dp else 92.dp)
                                .clip(CircleShape)
                                .border(
                                    width = if (room.mode == "audio") (2.5.dp + (micAmplitude * 3f).dp) else 2.dp,
                                    color = palette.primaryAccent.copy(alpha = pulseGlow),
                                    shape = CircleShape
                                )
                                .background(Color(0xCC121212)),
                            contentAlignment = Alignment.Center
                        ) {
                            if (room.artistAvatarUrl.isNotBlank()) {
                                AsyncImage(
                                    model = room.artistAvatarUrl,
                                    contentDescription = room.artistName,
                                    modifier = Modifier.fillMaxSize(),
                                    contentScale = ContentScale.Crop
                                )
                            } else {
                                Icon(Icons.Default.LiveTv, null, tint = palette.primaryAccent, modifier = Modifier.size(if (isCompactHeight) 28.dp else 36.dp))
                            }
                        }
                        Spacer(Modifier.height(if (isCompactHeight) 6.dp else 8.dp))
                        Text(
                            text = room.title,
                            color = Color.White,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = if (isCompactHeight) 14.sp else 17.sp,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                        val stageStatusLabel = if (room.mode == "audio") {
                            "Audio Stage"
                        } else {
                            "Live Video · Connecting camera"
                        }
                        Text(
                            text = "${room.category.ifBlank { room.genre }} · $stageStatusLabel · Tap anywhere ❤️",
                            color = Color(0xFFD4D4D8),
                            fontSize = bodyFont
                        )
                    }
                }

                // LAYER 2: EXACT REFERENCE LIVE ROOM OVERLAY
                // Edge-to-edge full-screen composition overlaying the live video feed.
                val commentInputFocusRequester = remember { FocusRequester() }
                val refPink = palette.primaryAccent
                val refCharcoal = palette.surfaceElevated.copy(alpha = 0.94f)
                val refPillDark = palette.background.copy(alpha = 0.76f)
                val refInputBg = palette.surfaceElevated.copy(alpha = 0.90f)
                val refTextShadow = Shadow(color = Color(0xCC000000), offset = Offset(0f, 1.5f), blurRadius = 4f)
                val headerAvatarSize = if (isSmallWidth) 34.dp else 40.dp
                val railMainAvatarSize = if (isSmallWidth) 40.dp else 46.dp
                val railIconDim = when {
                    isTypingComment || isVeryShortHeight -> 24.dp
                    isSmallWidth -> 28.dp
                    else -> 32.dp
                }
                val railColWidth = if (isSmallWidth) 52.dp else 58.dp
                val bottomActionColWidth = if (isSmallWidth) 46.dp else 52.dp
                // Subtle top & bottom gradient scrims for crisp readability while keeping the video bright & visible
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(148.dp)
                        .align(Alignment.TopCenter)
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(Color(0xAA000000), Color(0x40000000), Color.Transparent)
                            )
                        )
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(260.dp)
                        .align(Alignment.BottomCenter)
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(Color.Transparent, Color(0x5E000000), Color(0xC2000000))
                            )
                        )
                )

                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .statusBarsPadding()
                        .displayCutoutPadding()
                        .navigationBarsPadding()
                        .imePadding()
                        // Keep the video behind the overlay full-screen; move the composer and overlay content above the IME.
                        .padding(horizontal = if (isSmallWidth) 8.dp else 10.dp),
                    verticalArrangement = Arrangement.spacedBy(if (isCompactHeight) 5.dp else 7.dp)
                ) {
                    Spacer(Modifier.height(if (isCompactHeight) 2.dp else 4.dp))

                    // 1. STREAMER PROFILE HEADER (Avatar | Name + likes | Pink + Follow | 2 Avatars | Eye Count | X)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        // Left cluster: dark translucent capsule wrapping avatar, name/likes, and Follow button
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .weight(1f, fill = false)
                                .clip(RoundedCornerShape(50))
                                .background(Color(0x55000000))
                                .padding(
                                    start = 2.dp,
                                    end = if (isHost) 10.dp else 3.dp,
                                    top = 2.dp,
                                    bottom = 2.dp
                                )
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(headerAvatarSize)
                                    .clip(CircleShape)
                                    .background(Color(0xFF27272A))
                                    .clickable { vm.openArtistProfile(room.artistId, room.artistName) },
                                contentAlignment = Alignment.Center
                            ) {
                                if (room.artistAvatarUrl.isNotBlank()) {
                                    AsyncImage(
                                        model = room.artistAvatarUrl,
                                        contentDescription = room.artistName,
                                        modifier = Modifier.fillMaxSize(),
                                        contentScale = ContentScale.Crop
                                    )
                                } else {
                                    Icon(Icons.Default.LiveTv, null, tint = Color.White, modifier = Modifier.size(18.dp))
                                }
                            }
                            Spacer(Modifier.width(if (isSmallWidth) 5.dp else 7.dp))
                            Column(
                                modifier = Modifier
                                    .weight(1f, fill = false)
                                    .clickable { vm.openArtistProfile(room.artistId, room.artistName) }
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        text = room.artistName,
                                        color = Color.White,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = if (isSmallWidth) 12.sp else 13.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        style = TextStyle(shadow = refTextShadow)
                                    )
                                    if (room.artistVerified) {
                                        Spacer(Modifier.width(3.dp))
                                        Icon(Icons.Default.Verified, null, tint = palette.primaryAccent, modifier = Modifier.size(12.dp))
                                    }
                                }
                                Text(
                                    text = "${formatCompactCount(room.followersCount.toLong())} followers · ${formatCompactCount(displayLikes)} likes",
                                    color = Color(0xFFE4E4E7),
                                    fontSize = if (isSmallWidth) 9.sp else 10.sp,
                                    maxLines = 1,
                                    softWrap = false,
                                    overflow = TextOverflow.Ellipsis,
                                    style = TextStyle(shadow = refTextShadow)
                                )
                                if (sessionGiftCoins > 0.0) Text(
                                    text = "Session earnings: ${formatCompactCount(sessionGiftCoins.toLong())} KM · Pending",
                                    color = Color(0xFF55E58A), fontSize = if (isSmallWidth) 8.sp else 9.sp,
                                    fontWeight = FontWeight.ExtraBold, maxLines = 1, softWrap = false,
                                    style = TextStyle(shadow = refTextShadow)
                                )
                            }
                            if (!isHost) {
                                Spacer(Modifier.width(if (isSmallWidth) 5.dp else 7.dp))
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(if (isFollowed) Color(0x7027272A) else refPink)
                                        .clickable {
                                            vm.toggleFollowArtist(room.artistId, room.artistName)
                                        }
                                        .padding(
                                            horizontal = if (isSmallWidth) 8.dp else 11.dp,
                                            vertical = if (isSmallWidth) 6.dp else 7.dp
                                        )
                                ) {
                                    if (!isFollowed) {
                                        Icon(Icons.Default.Add, null, tint = Color.White, modifier = Modifier.size(13.dp))
                                        Spacer(Modifier.width(2.dp))
                                    }
                                    Text(
                                        text = if (isFollowed) "Following" else "Follow",
                                        color = Color.White,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = if (isSmallWidth) 11.sp else 12.sp,
                                        maxLines = 1,
                                        softWrap = false
                                    )
                                }
                            }
                        }

                        Spacer(Modifier.width(if (isSmallWidth) 4.dp else 6.dp))

                        // Right cluster: live duration and viewer count only. Viewer profile photos stay off the live room.
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(if (isSmallWidth) 3.dp else 5.dp)
                        ) {
                            Text(
                                text = "LIVE ${formatLiveClockLabel(elapsedSec)}",
                                color = palette.textMuted,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 9.sp,
                                maxLines = 1,
                                softWrap = false,
                                modifier = Modifier.clickable { showViewersSheet = true }
                            )

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(refPillDark)
                                    .clickable { showViewersSheet = true }
                                    .padding(horizontal = if (isSmallWidth) 6.dp else 8.dp, vertical = 5.dp)
                            ) {
                                Icon(Icons.Default.Visibility, null, tint = Color.White, modifier = Modifier.size(13.dp))
                                Spacer(Modifier.width(3.dp))
                                Text(
                                    text = formatCompactCount(displayViewers.toLong()),
                                    color = Color.White,
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = if (isSmallWidth) 10.sp else 11.sp,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }

                            if (isHost || isOnStageLocal) {
                                IconButton(onClick = { showVoiceStudioModal = true }, modifier = Modifier.size(if (isSmallWidth) 28.dp else 32.dp)) {
                                    Icon(Icons.Default.Tune, contentDescription = "Open Voice Effects Studio", tint = Color.White, modifier = Modifier.size(18.dp))
                                }
                            }
                            if (isHost) {
                                Box(
                                    modifier = Modifier.clip(RoundedCornerShape(50)).background(palette.primaryAccent)
                                        .clickable { showStageBoardSheet = true }
                                        .padding(horizontal = if (isSmallWidth) 7.dp else 9.dp, vertical = 5.dp)
                                ) { Text("Stage", color = Color.Black, fontWeight = FontWeight.ExtraBold, fontSize = if (isSmallWidth) 9.sp else 10.sp, maxLines = 1) }
                            }

                            IconButton(
                                onClick = {
                                    userExitedStage = true
                                    categoryTab = "For You"
                                    minimizedBroadcastId = room.id
                                    vm.minimizeLiveBroadcastRoom(room.id)
                                },
                                modifier = Modifier
                                    .size(if (isSmallWidth) 30.dp else 34.dp)
                                    .clip(CircleShape)
                                    .background(Color(0xA6000000))
                            ) {
                                Icon(Icons.Default.ArrowBack, contentDescription = "Minimize Live Chat", tint = Color.White, modifier = Modifier.size(19.dp))
                            }
                            Box(
                                modifier = Modifier
                                    .size(if (isSmallWidth) 30.dp else 34.dp)
                                    .clip(CircleShape)
                                    .clickable {
                                        if (isHost) {
                                            showEndLiveConfirmDialog = true
                                        } else {
                                            userExitedStage = true
                                            minimizedBroadcastId = null
                                            vm.leaveLiveBroadcastRoom()
                                        }
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    Icons.Default.Close,
                                    contentDescription = "Close Live",
                                    tint = Color.White,
                                    modifier = Modifier.size(if (isSmallWidth) 22.dp else 25.dp)
                                )
                            }
                        }
                    }

                    // 2. DISCOVERY & RANKING ROW (Daily Ranking | LIVE Match | ... | Explore >)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(if (isSmallWidth) 5.dp else 7.dp),
                            modifier = Modifier.weight(1f, fill = false)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(refPillDark)
                                    .clickable {
                                        rankingModalTab = "Daily"
                                        showRankingModal = true
                                    }
                                    .padding(horizontal = if (isSmallWidth) 7.dp else 9.dp, vertical = 5.dp)
                            ) {
                                RefFlameIcon(modifier = Modifier.size(13.dp))
                                Spacer(Modifier.width(4.dp))
                                Text(
                                    text = "Daily Ranking",
                                    color = Color.White,
                                    fontSize = if (isSmallWidth) 10.sp else 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }

                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(refPillDark)
                                    .clickable { showChallengeModal = true }
                                    .padding(horizontal = if (isSmallWidth) 7.dp else 9.dp, vertical = 5.dp)
                            ) {
                                RefPlanetIcon(
                                    planetColor = Color(0xFFB37FEB),
                                    ringColor = Color(0xFFE0BBE4),
                                    modifier = Modifier.size(13.dp)
                                )
                                Spacer(Modifier.width(4.dp))
                                Text(
                                    text = "LIVE Match",
                                    color = Color.White,
                                    fontSize = if (isSmallWidth) 10.sp else 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }


                    }

                    // 3. FLOATING WEEKLY RANKING CARD (Upper-right, below discovery row)
                    if (!hasStageBoxes) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top
                        ) {
                            // Keep one copy of each media control in the right interaction rail.
                            if (isOnStageLocal) {
                                Row(
                                    modifier = Modifier
                                        .weight(1f, fill = false)
                                        .padding(end = 6.dp)
                                        .horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    StageQuickControlIconButton(
                                        icon = Icons.Default.Group,
                                        label = "Stage Board",
                                        active = pendingRequests.isNotEmpty(),
                                        activeColor = palette.primaryAccent,
                                        buttonSize = 30.dp,
                                        iconSize = 15.dp
                                    ) { showStageBoardSheet = true }
                                    if (isHostOrAdmin) {
                                        StageQuickControlPill(
                                            icon = Icons.Default.StopCircle,
                                            label = "End",
                                            active = false,
                                            activeColor = refPink,
                                            compact = true
                                        ) {
                                            showEndLiveConfirmDialog = true
                                        }
                                    } else {
                                        StageQuickControlPill(
                                            icon = Icons.Default.Close,
                                            label = "Step Down",
                                            active = false,
                                            activeColor = refPink,
                                            compact = true
                                        ) { vm.leaveStageSeat(room.id, currentUid) }
                                    }
                                }
                            } else {
                                Spacer(Modifier.weight(1f))
                            }

                        }
                    } else if (isOnStageLocal) {
                        // Compact host/guest controls bar when multi-host stage boxes are active
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            StageQuickControlPill(
                                icon = Icons.Default.Group,
                                label = "Board ${onStageGuests.size}",
                                active = pendingRequests.isNotEmpty(),
                                activeColor = palette.primaryAccent,
                                compact = true
                            ) { showStageBoardSheet = true }
                            if (isHostOrAdmin) {
                                StageQuickControlPill(
                                    icon = Icons.Default.StopCircle,
                                    label = "End",
                                    active = false,
                                    activeColor = refPink,
                                    compact = true
                                ) {
                                    showEndLiveConfirmDialog = true
                                }
                            } else {
                                StageQuickControlPill(
                                    icon = Icons.Default.Close,
                                    label = "Step Down",
                                    active = false,
                                    activeColor = refPink,
                                    compact = true
                                ) { vm.leaveStageSeat(room.id, currentUid) }
                            }
                        }
                    }

                    // Music Stage Backing Deck Pill (only when a track is actively loaded)
                    if (room.nowPlayingTrackTitle.isNotBlank()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color(0x99101812))
                                .border(1.dp, palette.primaryAccent.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                                .clickable { showMusicDeckModal = true }
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        ) {
                            Icon(Icons.Default.MusicNote, null, tint = palette.primaryAccent, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = "${room.nowPlayingTrackTitle} · ${if (room.nowPlayingPaused) "Paused" else "Stage Deck"}",
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                                fontSize = smallFont,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            if (isHostOrAdmin) {
                                Icon(
                                    imageVector = if (room.nowPlayingPaused) Icons.Default.PlayArrow else Icons.Default.Pause,
                                    contentDescription = "Toggle Music",
                                    tint = palette.primaryAccent,
                                    modifier = Modifier
                                        .size(20.dp)
                                        .clickable { vm.toggleLiveStageTrackPause(room) }
                                )
                                Spacer(Modifier.width(4.dp))
                                Icon(
                                    Icons.Default.Close,
                                    contentDescription = "Stop Music",
                                    tint = Color.White,
                                    modifier = Modifier
                                        .size(18.dp)
                                        .clickable { vm.setLiveStageTrack(room, null) }
                                )
                            } else {
                                Text(
                                    text = if (stageAudioSyncEnabled) "Audio ON" else "Muted",
                                    color = if (stageAudioSyncEnabled) palette.primaryAccent else Color.LightGray,
                                    fontSize = tinyFont,
                                    fontWeight = FontWeight.ExtraBold,
                                    modifier = Modifier.clickable {
                                        stageAudioSyncEnabled = !stageAudioSyncEnabled
                                        if (!stageAudioSyncEnabled) com.kamweflex.app.KamweflexPlaybackBus.pausePlayback()
                                    }
                                )
                            }
                        }
                    }

                    // Host Heart-Tap Indicator
                    if (isActiveHost && activeTapNames.isNotEmpty()) {
                        val tapNotice = when {
                            activeTapNames.size > 2 -> "Multiple people are tapping"
                            activeTapNames.size == 2 -> "${activeTapNames[0]} and ${activeTapNames[1]} are tapping"
                            else -> "${activeTapNames.first()} is tapping"
                        }
                        Row(
                            modifier = Modifier
                                .align(Alignment.Start)
                                .clip(RoundedCornerShape(50))
                                .background(Color(0x99000000))
                                .padding(horizontal = 9.dp, vertical = 3.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.Favorite, null, tint = refPink, modifier = Modifier.size(11.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(tapNotice, color = Color.White, fontSize = tinyFont, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }

                    // MULTI-HOST CO-HOST STAGE BOXES (preserved cleanly when guests are on stage)
                    if (hasStageBoxes) {
                        val totalParticipants = 1 + onStageGuests.size
                        // Expand the grid as the stage fills so up to ten guests plus the host fit.
                        val columnsCount = when {
                            totalParticipants <= 4 -> 2
                            totalParticipants <= 6 -> 3
                            else -> 4
                        }
                        val stageItems = remember(room, onStageGuests) { listOf<LiveStageGuest?>(null) + onStageGuests }
                        val stageRows = remember(stageItems, columnsCount) { stageItems.chunked(columnsCount) }
                        // Square participant tiles retain their width-based size while commenting.
                        val stageAvatarSize = when {
                            totalParticipants >= 9 -> 24.dp
                            totalParticipants >= 7 -> 28.dp
                            totalParticipants >= 5 -> 34.dp
                            isVeryShortHeight -> 32.dp
                            isCompactHeight || isSmallWidth -> 40.dp
                            else -> 50.dp
                        }
                        val stageBadgeSize = if (totalParticipants >= 7 || isSmallWidth || isTypingComment) 16.dp else 22.dp
                        val stageBadgeIcon = if (totalParticipants >= 7 || isSmallWidth || isTypingComment) 9.dp else 12.dp

                        Box(modifier = Modifier.fillMaxWidth()) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .then(if (stageRows.size > 2) Modifier.verticalScroll(rememberScrollState()) else Modifier),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                stageRows.forEach { rowEntries ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(if (isSmallWidth) 6.dp else 8.dp)
                                    ) {
                                        rowEntries.forEach { guestOrNull ->
                                            if (guestOrNull == null) {
                                                Box(
                                                    modifier = Modifier
                                                        .weight(1f)
                                                        .aspectRatio(1f)
                                                        .clip(RoundedCornerShape(10.dp))
                                                        .background(Color(0xFF101512))
                                                        .border(1.dp, palette.primaryAccent.copy(alpha = 0.55f), RoundedCornerShape(10.dp))
                                                        .clickable {
                                                            if (!isHost) openGiftSheetFor(room.artistId, room.artistName)
                                                            else showCameraToolsModal = true
                                                        }
                                                ) {
                                                    if (hasActiveLiveKitHostSurface) {
                                                        KamweflexLiveKitVideoSurface(
                                                            room = liveKitRoom,
                                                            videoTrack = lkHostVideoTrack,
                                                            mirror = mirrorHost,
                                                            useTextureOverlay = true,
                                                            wideFit = wideFramingEnabled,
                                                            modifier = Modifier.fillMaxSize()
                                                        )
                                                    } else if (hasActiveHostVideoSurface) {
                                                        KamweflexWebRtcVideoSurface(
                                                            videoTrack = hostVideoTrack,
                                                            eglContext = rtcEglContext,
                                                            mirror = mirrorHost,
                                                            useTextureOverlay = true,
                                                            wideFit = wideFramingEnabled,
                                                            modifier = Modifier.fillMaxSize()
                                                        )
                                                    } else if (isHost && room.mode != "audio" && !mediaPermissions.hasCamera) {
                                                        KamweflexPortraitCameraPreview(
                                                            useFrontCamera = room.cameraFacing != "back",
                                                            enabled = true,
                                                            hasCameraPermission = false,
                                                            onRequestPermission = mediaPermissions.requestPermissions,
                                                            compactTile = true,
                                                            mirrorPreview = selfieMirrorEnabled && room.cameraFacing != "back",
                                                            modifier = Modifier.fillMaxSize()
                                                        )
                                                    } else {
                                                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                                            Box(
                                                                modifier = Modifier
                                                                    .size(stageAvatarSize)
                                                                    .clip(CircleShape)
                                                                    .border(2.dp, palette.primaryAccent, CircleShape)
                                                                    .background(Color(0xFF1B241E)),
                                                                contentAlignment = Alignment.Center
                                                            ) {
                                                                if (room.artistAvatarUrl.isNotBlank()) {
                                                                    AsyncImage(model = room.artistAvatarUrl, contentDescription = room.artistName, modifier = Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                                                                } else {
                                                                    Icon(Icons.Default.LiveTv, null, tint = palette.primaryAccent, modifier = Modifier.size(stageAvatarSize * 0.44f))
                                                                }
                                                            }
                                                        }
                                                    }
                                                    if (stageLookTint != Color.Transparent) {
                                                        Box(modifier = Modifier.fillMaxSize().background(stageLookTint))
                                                    }
                                                    Row(
                                                        modifier = Modifier.align(Alignment.TopStart).fillMaxWidth().padding(5.dp),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically
                                                    ) {
                                                        Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                                                            if (!room.hasAudio) {
                                                                Box(modifier = Modifier.size(stageBadgeSize).clip(CircleShape).background(palette.danger), contentAlignment = Alignment.Center) {
                                                                    Icon(Icons.Default.MicOff, null, tint = Color.White, modifier = Modifier.size(stageBadgeIcon))
                                                                }
                                                            }
                                                            if (room.mode == "audio") {
                                                                Box(modifier = Modifier.size(stageBadgeSize).clip(CircleShape).background(Color(0xCC27272A)), contentAlignment = Alignment.Center) {
                                                                    Icon(Icons.Default.VideocamOff, null, tint = Color.White, modifier = Modifier.size(stageBadgeIcon))
                                                                }
                                                            }
                                                        }
                                                    }
                                                    Row(
                                                        modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(Color(0xB8000000)).padding(horizontal = 6.dp, vertical = 3.dp),
                                                        verticalAlignment = Alignment.CenterVertically,
                                                        horizontalArrangement = Arrangement.SpaceBetween
                                                    ) {
                                                        Text(room.artistName, color = Color.White, fontWeight = FontWeight.Bold, fontSize = smallFont, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                                        if (!isHost) {
                                                            Text("Gift", color = palette.secondaryAccent, fontSize = tinyFont, fontWeight = FontWeight.ExtraBold, maxLines = 1, softWrap = false)
                                                        }
                                                    }
                                                }
                                            } else {
                                                val guest = guestOrNull
                                                val isSelfGuest = guest.uid == currentUid
                                                val lkGuestVideoTrack = if (isSelfGuest) liveKitLocalVideoTrack else liveKitRemoteVideoTracks[guest.uid]
                                                val canRenderLkGuestVideo = guest.cameraEnabled && lkGuestVideoTrack != null && liveKitRoom != null
                                                val guestVideoTrack = if (isSelfGuest) rtcLocalVideoTrack else rtcRemoteVideoTracks[guest.uid]
                                                val canRenderGuestVideo = guest.cameraEnabled && guestVideoTrack != null && rtcEglContext != null
                                                Box(
                                                    modifier = Modifier
                                                        .weight(1f)
                                                        .aspectRatio(1f)
                                                        .clip(RoundedCornerShape(10.dp))
                                                        .background(Color(0xFF111613))
                                                        .border(1.dp, if (isSelfGuest && !guest.micMuted) palette.primaryAccent else Color(0x44FFFFFF), RoundedCornerShape(10.dp))
                                                        .clickable {
                                                            if (!isSelfGuest) openGiftSheetFor(guest.uid, guest.displayName)
                                                            else showStageBoardSheet = true
                                                        }
                                                ) {
                                                    if (canRenderLkGuestVideo) {
                                                        KamweflexLiveKitVideoSurface(room = liveKitRoom, videoTrack = lkGuestVideoTrack, mirror = isSelfGuest && selfieMirrorEnabled && guestUseFrontCamera, useTextureOverlay = true, wideFit = wideFramingEnabled, modifier = Modifier.fillMaxSize())
                                                    } else if (canRenderGuestVideo) {
                                                        KamweflexWebRtcVideoSurface(videoTrack = guestVideoTrack, eglContext = rtcEglContext, mirror = isSelfGuest && selfieMirrorEnabled && guestUseFrontCamera, useTextureOverlay = true, wideFit = wideFramingEnabled, modifier = Modifier.fillMaxSize())
                                                    } else if (isSelfGuest && guest.cameraEnabled && !mediaPermissions.hasCamera) {
                                                        KamweflexPortraitCameraPreview(useFrontCamera = guestUseFrontCamera, enabled = true, hasCameraPermission = false, onRequestPermission = mediaPermissions.requestPermissions, compactTile = true, mirrorPreview = selfieMirrorEnabled && guestUseFrontCamera, modifier = Modifier.fillMaxSize())
                                                    } else {
                                                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                                            Box(
                                                                modifier = Modifier.size(stageAvatarSize).clip(CircleShape).border(if (guest.micMuted) 1.dp else 2.dp, if (guest.micMuted) palette.danger else palette.primaryAccent, CircleShape).background(Color(0xFF1E2923)),
                                                                contentAlignment = Alignment.Center
                                                            ) {
                                                                if (guest.avatarUrl.isNotBlank()) {
                                                                    AsyncImage(model = guest.avatarUrl, contentDescription = guest.displayName, modifier = Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                                                                } else {
                                                                    Icon(Icons.Default.Group, null, tint = palette.primaryAccent, modifier = Modifier.size(stageAvatarSize * 0.44f))
                                                                }
                                                            }
                                                        }
                                                    }
                                                    Row(
                                                        modifier = Modifier.align(Alignment.TopStart).fillMaxWidth().padding(5.dp),
                                                        horizontalArrangement = Arrangement.SpaceBetween,
                                                        verticalAlignment = Alignment.CenterVertically
                                                    ) {
                                                        Box(modifier = Modifier.clip(RoundedCornerShape(50)).background(Color(0xBF000000)).padding(horizontal = 5.dp, vertical = 1.dp)) {
                                                            Text("#${guest.seatIndex}", color = palette.secondaryAccent, fontSize = 8.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1, softWrap = false)
                                                        }
                                                        Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                                                            if (isHostOrAdmin || isSelfGuest) {
                                                                Box(
                                                                    modifier = Modifier.size(stageBadgeSize).clip(CircleShape).background(if (!guest.cameraEnabled) Color(0xCC52525B) else Color(0xBF000000)).clickable {
                                                                        if (isSelfGuest && !guest.cameraEnabled && !mediaPermissions.hasCamera) mediaPermissions.requestPermissions()
                                                                        else vm.toggleGuestCamOrMic(room.id, guest.uid, cameraEnabled = !guest.cameraEnabled)
                                                                    },
                                                                    contentAlignment = Alignment.Center
                                                                ) {
                                                                    Icon(if (guest.cameraEnabled) Icons.Default.Videocam else Icons.Default.VideocamOff, "Guest Camera", tint = Color.White, modifier = Modifier.size(stageBadgeIcon))
                                                                }
                                                            }
                                                            Box(
                                                                modifier = Modifier.size(stageBadgeSize).clip(CircleShape).background(if (guest.micMuted) palette.danger else Color(0xBF000000)).clickable {
                                                                    if (isHostOrAdmin || isSelfGuest) vm.toggleGuestCamOrMic(room.id, guest.uid, micMuted = !guest.micMuted)
                                                                },
                                                                contentAlignment = Alignment.Center
                                                            ) {
                                                                Icon(if (guest.micMuted) Icons.Default.MicOff else Icons.Default.Mic, "Guest Mic", tint = Color.White, modifier = Modifier.size(stageBadgeIcon))
                                                            }
                                                            if (isHostOrAdmin) {
                                                                Box(
                                                                    modifier = Modifier.size(stageBadgeSize).clip(CircleShape).background(Color(0xCC7F1D1D)).clickable { vm.removeStageGuest(room.id, guest.uid) },
                                                                    contentAlignment = Alignment.Center
                                                                ) {
                                                                    Icon(Icons.Default.Close, "Remove Guest", tint = Color.White, modifier = Modifier.size(stageBadgeIcon))
                                                                }
                                                            }
                                                        }
                                                    }
                                                    if (activeChallenge != null && guest.uid in activeChallenge.contestantUids) {
                                                        Column(
                                                            modifier = Modifier.align(Alignment.TopEnd).padding(5.dp)
                                                                .size(stageBadgeSize + 10.dp).clip(CircleShape)
                                                                .background(Color(0xDDFFFFFF))
                                                                .clickable { vm.likeLiveContestant(room.id, activeChallenge.id, guest.uid) },
                                                            horizontalAlignment = Alignment.CenterHorizontally,
                                                            verticalArrangement = Arrangement.Center
                                                        ) {
                                                            Icon(Icons.Default.ThumbUp, contentDescription = "Support ${guest.displayName}", tint = Color(0xFF16A34A), modifier = Modifier.size(stageBadgeIcon + 2.dp))
                                                            Text(formatCompactCount((activeChallenge.contestantLikes[guest.uid] ?: 0).toLong()), color = Color(0xFF166534), fontSize = 7.sp, fontWeight = FontWeight.Black, maxLines = 1)
                                                        }
                                                    }
                                                    Row(
                                                        modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().background(Color(0xB8000000)).padding(horizontal = 6.dp, vertical = 3.dp),
                                                        verticalAlignment = Alignment.CenterVertically,
                                                        horizontalArrangement = Arrangement.SpaceBetween
                                                    ) {
                                                        Text(guest.displayName, color = Color.White, fontWeight = FontWeight.Bold, fontSize = smallFont, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                                        if (!isSelfGuest) {
                                                            Text("👏${guest.cheersCount}", color = palette.primaryAccent, fontSize = tinyFont, fontWeight = FontWeight.ExtraBold, modifier = Modifier.clickable { vm.cheerStageGuest(room.id, guest.uid) }.padding(horizontal = 3.dp))
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        if (rowEntries.size < columnsCount) {
                                            repeat(columnsCount - rowEntries.size) { Spacer(Modifier.weight(1f)) }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Active Challenge Card (when a LIVE Match / Battle is running)
                    if (activeChallenge != null) {
                        var battleNowMs by remember(activeChallenge.id) { mutableStateOf(System.currentTimeMillis()) }
                        var battleAutoAwarded by remember(activeChallenge.id) { mutableStateOf(false) }
                        val battleSecondsLeft = if (activeChallenge.endsAtMs > 0L) ((activeChallenge.endsAtMs - battleNowMs).coerceAtLeast(0L) / 1000L).toInt() else 0
                        LaunchedEffect(activeChallenge.id, activeChallenge.endsAtMs, room.id, currentUid, battleAutoAwarded) {
                            while (activeChallenge.endsAtMs > 0L && System.currentTimeMillis() < activeChallenge.endsAtMs) {
                                battleNowMs = System.currentTimeMillis()
                                kotlinx.coroutines.delay(1000L)
                            }
                            battleNowMs = System.currentTimeMillis()
                            val canAwardBattle = currentUid == room.artistId || currentProfile?.isPrivilegedAdmin == true
                            if (!battleAutoAwarded && canAwardBattle && activeChallenge.endsAtMs > 0L && System.currentTimeMillis() >= activeChallenge.endsAtMs) {
                                val winnerIndex = activeChallenge.contestantUids.indices.maxByOrNull { idx -> activeChallenge.contestantVotes[activeChallenge.contestantUids[idx]] ?: 0 }
                                val winnerUid = winnerIndex?.let { activeChallenge.contestantUids.getOrNull(it) }.orEmpty()
                                val winnerName = winnerIndex?.let { activeChallenge.contestantNames.getOrNull(it) }.orEmpty()
                                if (activeChallenge.contestantUids.isEmpty()) {
                                    // Empty battles still end on schedule, without a nonexistent winner.
                                    battleAutoAwarded = true
                                    vm.cancelLiveChallenge(room.id, activeChallenge.id)
                                } else {
                                    battleAutoAwarded = true
                                    vm.awardChallengeWinner(room, activeChallenge, winnerUid, winnerName) { settled ->
                                        if (!settled) {
                                            scope.launch {
                                                kotlinx.coroutines.delay(5_000L)
                                                battleAutoAwarded = false
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color(0xB8181308))
                                .border(1.dp, palette.secondaryAccent.copy(alpha = 0.7f), RoundedCornerShape(10.dp))
                                .clickable { showChallengeModal = true }
                                .padding(horizontal = 9.dp, vertical = 5.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                Icon(Icons.Default.EmojiEvents, null, tint = palette.secondaryAccent, modifier = Modifier.size(14.dp))
                                Spacer(Modifier.width(5.dp))
                                Text(
                                    text = "${activeChallenge.category}: ${activeChallenge.title}",
                                    color = Color.White,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = smallFont,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(palette.secondaryAccent)
                                    .padding(horizontal = 7.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    text = "${activeChallenge.giftEmoji} ${activeChallenge.prizeCoins.toInt()} KM · ${battleSecondsLeft / 60}:${(battleSecondsLeft % 60).toString().padStart(2, '0')}",
                                    color = Color.Black,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = tinyFont,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                        }
                    }

                    // Pinned Comment Banner
                    if (room.pinnedCommentText.isNotBlank() && !isTypingComment) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color(0x9918181B))
                                .clickable { if (isHostOrAdmin) vm.pinLiveComment(room, null) }
                                .padding(horizontal = 8.dp, vertical = 3.dp)
                        ) {
                            Icon(Icons.Default.PushPin, null, tint = Color(0xFFFACC15), modifier = Modifier.size(11.dp))
                            Spacer(Modifier.width(5.dp))
                            Text(
                                text = "${room.pinnedCommentAuthor.ifBlank { room.artistName }}: ${room.pinnedCommentText}",
                                color = Color.White,
                                fontSize = smallFont,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }

                    // Gift Celebration Badge
                    AnimatedVisibility(
                        visible = visibleGiftCelebration != null && !isTypingComment,
                        enter = fadeIn(tween(180)),
                        exit = fadeOut(tween(320)),
                        modifier = Modifier
                            .align(Alignment.CenterHorizontally)
                            .zIndex(12f)
                            .padding(top = topIconSize + 18.dp)
                    ) {
                        val celebration = visibleGiftCelebration
                        if (celebration != null) {
                            val giftScale by animateFloatAsState(
                                targetValue = if (giftCelebrationCompact) 0.78f else 1.1f,
                                animationSpec = tween(durationMillis = 480),
                                label = "giftCelebrationScale"
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .scale(giftScale)
                                    .clip(RoundedCornerShape(50))
                                    .background(Brush.horizontalGradient(listOf(refPink, Color(0xFFF59E0B))))
                                    .padding(horizontal = 12.dp, vertical = 5.dp)
                            ) {
                                Text(celebration.giftIcon.ifBlank { "🎁" }, fontSize = 18.sp)
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    text = "${celebration.userName} · ${celebration.text}",
                                    color = Color.White,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 11.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }

                    // 4. FLEXIBLE MAIN INTERACTION ZONE (Floating Lower-Left Comments + Right Interaction Rail)
                    Row(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth()
                            .clipToBounds(),
                        verticalAlignment = Alignment.Bottom
                    ) {
                        // LOWER-LEFT: Floating Live Comment Feed (NO rectangular cards around comments!)
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight()
                                .padding(end = if (isSmallWidth) 6.dp else 10.dp),
                            verticalArrangement = Arrangement.Bottom
                        ) {
                            LazyColumn(
                                state = commentsListState,
                                verticalArrangement = Arrangement.spacedBy(if (isTypingComment) 6.dp else 9.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .weight(1f, fill = false)
                                    .clipToBounds()
                            ) {
                                if (displayedComments.isNotEmpty()) {
                                    items(displayedComments, key = { it.id }) { msg ->
                                        val isGift = msg.type == "gift"
                                        val isSystem = msg.type == "system"
                                        val cmtAvatarSize = if (isSmallWidth) 20.dp else 22.dp
                                        if (isSystem) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Box(
                                                    modifier = Modifier
                                                        .size(cmtAvatarSize)
                                                        .clip(CircleShape)
                                                        .background(Color(0x883F3F46)),
                                                    contentAlignment = Alignment.Center
                                                ) {
                                                    Text("👋", fontSize = if (isSmallWidth) 12.sp else 14.sp)
                                                }
                                                Spacer(Modifier.width(8.dp))
                                                val sysDisplay = if (msg.userName.isNotBlank() &&
                                                    msg.text.trim().startsWith("joined", ignoreCase = true) &&
                                                    !msg.text.contains(msg.userName, ignoreCase = true)
                                                ) {
                                                    "${msg.userName} ${msg.text.trim()}"
                                                } else msg.text
                                                Text(
                                                    text = sysDisplay,
                                                    color = Color(0xFFE4E4E7),
                                                    fontSize = if (isSmallWidth) 11.sp else 12.5.sp,
                                                    fontWeight = FontWeight.Medium,
                                                    style = TextStyle(shadow = refTextShadow),
                                                    maxLines = 2,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        } else {
                                            Row(
                                                verticalAlignment = Alignment.Top,
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Box(
                                                    modifier = Modifier
                                                        .size(cmtAvatarSize)
                                                        .clip(CircleShape)
                                                        .background(Color(0xFF27272A)),
                                                    contentAlignment = Alignment.Center
                                                ) {
                                                    if (msg.avatarUrl.isNotBlank()) {
                                                        AsyncImage(
                                                            model = msg.avatarUrl,
                                                            contentDescription = msg.userName,
                                                            modifier = Modifier.fillMaxSize(),
                                                            contentScale = ContentScale.Crop
                                                        )
                                                    } else {
                                                        Text(
                                                            text = msg.userName.take(1).uppercase().ifBlank { "K" },
                                                            color = Color.White,
                                                            fontSize = 11.sp,
                                                            fontWeight = FontWeight.Bold
                                                        )
                                                    }
                                                }
                                                Spacer(Modifier.width(4.dp))
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Row(
                                                        verticalAlignment = Alignment.CenterVertically,
                                                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                                                    ) {
                                                        Text(
                                                            text = msg.userName,
                                                            color = liveCommenterNameColor(msg.id),
                                                            fontSize = if (isSmallWidth) 11.sp else 12.sp,
                                                            fontWeight = FontWeight.Medium,
                                                            maxLines = 1,
                                                            overflow = TextOverflow.Ellipsis,
                                                            style = TextStyle(shadow = refTextShadow)
                                                        )
                                                        if (isGift && msg.giftCoins > 0.0) {
                                                            Box(
                                                                modifier = Modifier
                                                                    .clip(RoundedCornerShape(50))
                                                                    .background(Color(0xFF3B82F6))
                                                                    .padding(horizontal = 5.dp, vertical = 1.dp)
                                                            ) {
                                                                Text(
                                                                    text = "💎 ${msg.giftCoins.toInt()}",
                                                                    color = Color.White,
                                                                    fontSize = 9.sp,
                                                                    fontWeight = FontWeight.Bold,
                                                                    maxLines = 1,
                                                                    softWrap = false
                                                                )
                                                            }
                                                        }
                                                    }
                                                    Text(
                                                        text = if (isGift && msg.giftIcon.isNotBlank()) "${msg.giftIcon} ${msg.text}" else msg.text,
                                                        color = if (isGift) Color(0xFFFDE047) else liveCommenterNameColor(msg.id),
                                                        fontSize = if (isSmallWidth) 12.sp else 13.sp,
                                                        fontWeight = if (isGift) FontWeight.Bold else FontWeight.Medium,
                                                        lineHeight = if (isSmallWidth) 15.sp else 17.sp,
                                                        style = TextStyle(shadow = refTextShadow)
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // RIGHT-SIDE VERTICAL INTERACTION RAIL (Exact Order: Profile+Plus -> Heart -> Comment -> Share -> Gift)
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(if (isTypingComment || isVeryShortHeight) 8.dp else 13.dp, Alignment.Bottom),
                            modifier = Modifier
                                .width(railColWidth)
                                .fillMaxHeight()
                                .verticalScroll(rightRailScrollState)
                                .zIndex(5f)
                                .padding(bottom = 2.dp)
                        ) {
                            // A. Streamer Profile Avatar + White Ring + Overlapping Pink Plus
                            Box(
                                modifier = Modifier
                                    .size(width = railMainAvatarSize + 4.dp, height = railMainAvatarSize + 10.dp),
                                    contentAlignment = Alignment.TopCenter
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(railMainAvatarSize)
                                            .clip(CircleShape)
                                            .border(2.dp, Color.White, CircleShape)
                                            .background(Color(0xFF27272A))
                                            .clickable { vm.openArtistProfile(room.artistId, room.artistName) },
                                        contentAlignment = Alignment.Center
                                    ) {
                                        if (room.artistAvatarUrl.isNotBlank()) {
                                            AsyncImage(
                                                model = room.artistAvatarUrl,
                                                contentDescription = room.artistName,
                                                modifier = Modifier.fillMaxSize(),
                                                contentScale = ContentScale.Crop
                                            )
                                        } else {
                                            Icon(Icons.Default.LiveTv, null, tint = Color.White, modifier = Modifier.size(20.dp))
                                        }
                                    }
                                    if (!isHost) {
                                        Box(
                                            modifier = Modifier
                                                .align(Alignment.BottomCenter)
                                                .size(20.dp)
                                                .clip(CircleShape)
                                                .background(if (isFollowed) palette.primaryAccent else refPink)
                                                .clickable {
                                                    vm.toggleFollowArtist(room.artistId, room.artistName)
                                                },
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                imageVector = if (isFollowed) Icons.Default.CheckCircle else Icons.Default.Add,
                                                contentDescription = if (isFollowed) "Following" else "Follow",
                                                tint = Color.White,
                                                modifier = Modifier.size(13.dp)
                                            )
                                        }
                                    }
                                }

                            // B. Host/guest media controls stay in a compact vertical stack above viewer actions.
                            if (isOnStageLocal) {
                                val camOn = if (isHost) room.mode != "audio" else (myGuest?.cameraEnabled == true)
                                val micOn = if (isHost) room.hasAudio else (myGuest?.micMuted == false)
                                StageQuickControlIconButton(
                                    icon = if (micOn) Icons.Default.Mic else Icons.Default.MicOff,
                                    label = if (micOn) "Microphone on" else "Microphone muted",
                                    active = micOn,
                                    activeColor = palette.primaryAccent,
                                    buttonSize = railButtonSize,
                                    iconSize = railIconSize
                                ) {
                                    if (!mediaPermissions.hasAudio) mediaPermissions.requestPermissions()
                                    else if (isHost) vm.toggleHostMicMute(room)
                                    else vm.toggleGuestCamOrMic(room.id, currentUid, micMuted = micOn)
                                }
                                StageQuickControlIconButton(
                                    icon = if (camOn) Icons.Default.Videocam else Icons.Default.VideocamOff,
                                    label = if (camOn) "Camera on" else "Camera off",
                                    active = camOn,
                                    activeColor = palette.primaryAccent,
                                    buttonSize = railButtonSize,
                                    iconSize = railIconSize
                                ) {
                                    if (!mediaPermissions.hasCamera) mediaPermissions.requestPermissions()
                                    else if (isHost) vm.toggleHostVideoCamera(room)
                                    else vm.toggleGuestCamOrMic(room.id, currentUid, cameraEnabled = !camOn)
                                }
                                StageQuickControlIconButton(
                                    icon = Icons.Default.Cameraswitch,
                                    label = "Flip camera",
                                    active = camOn,
                                    activeColor = Color.White,
                                    buttonSize = railButtonSize,
                                    iconSize = railIconSize
                                ) {
                                    if (!mediaPermissions.hasCamera) mediaPermissions.requestPermissions()
                                    else if (isHost) vm.toggleHostCameraFacing(room)
                                    else vm.toggleGuestCameraFacing()
                                }
                            }
                            StageQuickControlIconButton(
                                icon = Icons.Default.MusicNote,
                                label = "Music Deck",
                                active = room.nowPlayingTrackTitle.isNotBlank(),
                                activeColor = palette.primaryAccent,
                                buttonSize = railButtonSize,
                                iconSize = railIconSize
                            ) { showMusicDeckModal = true }
                            StageQuickControlIconButton(
                                icon = Icons.Default.Mic,
                                label = if (activeChallenge != null) "Live Match" else "Battle",
                                active = activeChallenge != null,
                                activeColor = palette.secondaryAccent,
                                buttonSize = railButtonSize,
                                iconSize = railIconSize
                            ) { showChallengeModal = true }



                            // B. Like Heart + Count
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                modifier = Modifier.clickable { triggerHeartBurst(room, null) }
                            ) {
                                Box(modifier = Modifier.size(railIconDim + 4.dp), contentAlignment = Alignment.Center) {
                                    Icon(Icons.Default.Favorite, contentDescription = "Tap to like", tint = Color.White, modifier = Modifier.size(railIconDim))
                                    Text("Tap", color = Color.White, fontSize = 6.sp, fontWeight = FontWeight.Black, modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 3.dp))
                                }
                                Text(
                                    text = formatCompactCount(displayLikes),
                                    color = Color.White,
                                    fontSize = if (isSmallWidth) 10.sp else 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    softWrap = false,
                                    style = TextStyle(shadow = refTextShadow)
                                )
                            }

                            // C. Comment Bubble (3 dots) + Count
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                modifier = Modifier.clickable {
                                    showEmojiPicker = false
                                    hostMessageDraft = ""
                                    showHostMessageDialog = true
                                }
                            ) {
                                RefCommentDotsIcon(modifier = Modifier.size(railIconDim))
                                Text(
                                    text = formatCompactCount(roomComments.size.toLong()),
                                    color = Color.White,
                                    fontSize = if (isSmallWidth) 10.sp else 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    softWrap = false,
                                    style = TextStyle(shadow = refTextShadow)
                                )
                            }

                            // D. Share Curved Arrow + Label
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                modifier = Modifier.clickable {
                                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                        type = "text/plain"
                                        putExtra(Intent.EXTRA_TEXT, "Watch ${room.artistName} LIVE on Kamweflex!\n$shareLiveUrl")
                                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                    }
                                    context.startActivity(Intent.createChooser(sendIntent, "Share Live").apply {
                                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                    })
                                }
                            ) {
                                RefShareArrowIcon(modifier = Modifier.size(railIconDim))
                                Text(
                                    text = "Share",
                                    color = Color.White,
                                    fontSize = if (isSmallWidth) 10.sp else 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    softWrap = false,
                                    style = TextStyle(shadow = refTextShadow)
                                )
                            }

                            // E. Main Pink Gift Box + "Gift"
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                modifier = Modifier.clickable {
                                    if (isHost) openGiftSheetFor("", "")
                                    else openGiftSheetFor(room.artistId, room.artistName)
                                }
                            ) {
                                RefGiftBoxIcon(modifier = Modifier.size(railIconDim))
                                Text(
                                    text = "Gift",
                                    color = Color.White,
                                    fontSize = if (isSmallWidth) 10.sp else 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    softWrap = false,
                                    style = TextStyle(shadow = refTextShadow)
                                )
                            }
                        }
                    }

                    // Stage Invitation Banner if host invited this fan
                    if (myGuest?.status == "invited") {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(palette.primaryAccent)
                                .padding(horizontal = 10.dp, vertical = 6.dp)
                        ) {
                            Text(
                                text = "${room.artistName} invited you ON STAGE!",
                                color = Color.Black,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = smallFont,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                            Spacer(Modifier.width(6.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(Color.Black)
                                        .clickable {
                                            if (!mediaPermissions.hasCamera || !mediaPermissions.hasAudio) {
                                                mediaPermissions.requestPermissions()
                                                return@clickable
                                            }
                                            vm.acceptStageInvite(room.id, currentUid)
                                        }
                                        .padding(horizontal = 9.dp, vertical = 4.dp)
                                ) {
                                    Text("Join", color = palette.primaryAccent, fontSize = tinyFont, fontWeight = FontWeight.ExtraBold, maxLines = 1, softWrap = false)
                                }
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(Color(0x33000000))
                                        .clickable { vm.leaveStageSeat(room.id, currentUid) }
                                        .padding(horizontal = 8.dp, vertical = 4.dp)
                                ) {
                                    Text("Decline", color = Color.Black, fontSize = tinyFont, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false)
                                }
                            }
                        }
                    }

                    // Audience stage request control stays visible on the live room, not hidden inside the Stage Board.
                    if (!isHost && myGuest?.status != "on_stage" && myGuest?.status != "invited") {
                        val requestPending = myGuest?.status == "requested"
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                                .clip(RoundedCornerShape(50))
                                .background(if (requestPending) Color(0xCC303030) else palette.primaryAccent)
                                .clickable(enabled = !requestPending) { vm.requestToJoinStage(room.id) }
                                .padding(horizontal = 14.dp, vertical = 9.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.PersonAdd, null, tint = if (requestPending) Color.White else Color.Black, modifier = Modifier.size(17.dp))
                            Spacer(Modifier.width(7.dp))
                            Text(
                                text = when {
                                    requestPending -> "Stage Request Pending"
                                    activeChallenge != null -> "Request to Join Battle"
                                    else -> "Request to Join Stage"
                                },
                                color = if (requestPending) Color.White else Color.Black,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 12.sp
                            )
                            if (!requestPending && activeChallenge?.entryMode == "paid") {
                                Spacer(Modifier.width(6.dp))
                                Text("· 2 KM", color = Color.Black, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    // Optional Inline Emoji Picker (toggled by smiley icon in comment capsule)
                    if (showEmojiPicker) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(50))
                                .background(Color(0xD91F1F24))
                                .horizontalScroll(rememberScrollState())
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            listOf("❤️", "🔥", "👏", "😍", "🙏", "😂", "✨", "🎉", "💎", "🎵", "👑", "🙌").forEach { emoji ->
                                Text(
                                    text = emoji,
                                    fontSize = 20.sp,
                                    modifier = Modifier.clickable {
                                        commentDraft += emoji
                                        showEmojiPicker = false
                                    }
                                )
                            }
                        }
                    }

                    // 5. BOTTOM BAR: [Add comment...  ☺] + compact Gift + Recharge
                    val submitComment: () -> Unit = submit@{
                        val txt = commentDraft.trim()
                        if (txt.isEmpty()) return@submit
                        if (vm.currentUser.value == null) {
                            vm.openAuthModal(true)
                            return@submit
                        }
                        commentDraft = ""
                        showEmojiPicker = false
                        commentInputFocused = false
                        focusManager.clearFocus(force = true)
                        keyboardController?.hide()
                        scope.launch {
                            val res = vm.repository.sendLiveComment(room, txt)
                            if (res.isFailure) {
                                if (commentDraft.isEmpty()) commentDraft = txt
                                vm.pushToast(
                                    KamweflexFirebase.sanitizeErrorMessage(
                                        res.exceptionOrNull()?.message,
                                        "Could not send comment."
                                    ),
                                    ToastTone.ERROR
                                )
                            }
                        }
                    }
                    if (isOnStageLocal && !mediaPermissions.hasAudio) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(palette.secondaryAccent.copy(alpha = 0.18f))
                                .clickable { mediaPermissions.requestPermissions() }
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Default.MicOff, contentDescription = null, tint = palette.secondaryAccent, modifier = Modifier.size(17.dp))
                            Text(
                                "Allow microphone to speak with the host and stage guests",
                                color = Color.White,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.weight(1f)
                            )
                            Text("Enable", color = palette.secondaryAccent, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                        }
                    }
                    if (isHost && pendingRequests.isNotEmpty()) {
                        val newestStageRequest = pendingRequests.last()
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(palette.primaryAccent.copy(alpha = 0.18f))
                                .clickable { showStageBoardSheet = true }
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Default.PersonAdd, contentDescription = null, tint = palette.primaryAccent, modifier = Modifier.size(17.dp))
                            Text(
                                text = if (pendingRequests.size == 1) {
                                    "${newestStageRequest.displayName} requested to join your ${if (activeChallenge != null) "battle" else "stage"}"
                                } else {
                                    "${pendingRequests.size} people requested to join your ${if (activeChallenge != null) "battle" else "stage"}"
                                },
                                color = Color.White,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.weight(1f),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text("Review", color = palette.primaryAccent, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                        }
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(bottom = if (isTypingComment) 4.dp else 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(if (isSmallWidth) 6.dp else 8.dp)
                    ) {
                        // Wide translucent rounded "Add comment..." capsule
                        Row(
                            modifier = Modifier
                                .weight(1f)
                                .height(if (isSmallWidth) 40.dp else 44.dp)
                                .clip(RoundedCornerShape(50))
                                .background(refInputBg)
                                .padding(start = 16.dp, end = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .padding(end = 6.dp),
                                contentAlignment = Alignment.CenterStart
                            ) {
                                if (commentDraft.isEmpty()) {
                                    Text(
                                        text = "Add comment...",
                                        color = Color(0xFFD4D4D8),
                                        fontSize = if (isSmallWidth) 13.sp else 14.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                BasicTextField(
                                    value = commentDraft,
                                    onValueChange = { commentDraft = it },
                                    singleLine = true,
                                    textStyle = TextStyle(
                                        color = Color.White,
                                        fontSize = if (isSmallWidth) 13.sp else 14.sp
                                    ),
                                    cursorBrush = SolidColor(refPink),
                                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                                    keyboardActions = KeyboardActions(onSend = { submitComment() }),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .focusRequester(commentInputFocusRequester)
                                        .onFocusChanged { commentInputFocused = it.isFocused }
                                )
                            }
                            if (commentDraft.isNotBlank()) {
                                Box(
                                    modifier = Modifier
                                        .size(30.dp)
                                        .clip(CircleShape)
                                        .background(refPink)
                                        .clickable { submitComment() },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        Icons.AutoMirrored.Filled.Send,
                                        contentDescription = "Send Comment",
                                        tint = Color.White,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            } else {
                                Box(
                                    modifier = Modifier
                                        .size(30.dp)
                                        .clip(CircleShape)
                                        .clickable { showEmojiPicker = !showEmojiPicker },
                                    contentAlignment = Alignment.Center
                                ) {
                                    RefSmileyIcon(modifier = Modifier.size(22.dp))
                                }
                            }
                        }

                        // Gift is shown once in the right-side interaction rail.

                        // Bottom-Right Recharge Coin shortcut
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier
                                .width(bottomActionColWidth)
                                .clickable {
                                    if (vm.currentUser.value == null) vm.openAuthModal(true)
                                    else vm.openWalletModal(true, "deposit")
                                }
                        ) {
                            RefRechargeCoinIcon(modifier = Modifier.size(if (isSmallWidth) 22.dp else 25.dp))
                            Spacer(Modifier.height(1.dp))
                            Text(
                                text = "Top Up",
                                color = Color.White,
                                fontSize = if (isSmallWidth) 9.sp else 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                softWrap = false,
                                style = TextStyle(shadow = refTextShadow)
                            )
                        }
                    }
                }

                // Floating TikTok Heart Bursts spawned directly at exact finger tap (x, y) coordinates
                Box(modifier = Modifier.fillMaxSize()) {
                    heartBursts.forEach { burst ->
                        androidx.compose.runtime.key(burst.id) {
                            FloatingHeartAnimatedBadge(burst)
                        }
                    }
                }
            }
        }

        if (showHostMessageDialog && activeRoom != null) {
            Dialog(onDismissRequest = { showHostMessageDialog = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth().border(1.dp, palette.border, RoundedCornerShape(16.dp))
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text("MESSAGE THE HOST PRIVATELY", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                        Text("Only the live host can see this message. It will not appear in the public comments.", color = palette.textMuted, fontSize = 11.sp)
                        BasicTextField(
                            value = hostMessageDraft,
                            onValueChange = { hostMessageDraft = it.take(1500) },
                            textStyle = TextStyle(color = palette.textPrimary, fontSize = 14.sp),
                            cursorBrush = SolidColor(palette.primaryAccent),
                            modifier = Modifier.fillMaxWidth().heightIn(min = 100.dp).clip(RoundedCornerShape(10.dp))
                                .background(palette.surfaceElevated).padding(12.dp),
                            decorationBox = { inner ->
                                Box {
                                    if (hostMessageDraft.isBlank()) Text("Write a private message...", color = palette.textMuted, fontSize = 13.sp)
                                    inner()
                                }
                            }
                        )
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                            TextButton(onClick = { showHostMessageDialog = false }) { Text("Cancel", color = palette.textMuted) }
                            Button(
                                enabled = hostMessageDraft.isNotBlank(),
                                onClick = {
                                    val message = hostMessageDraft.trim()
                                    vm.sendLivePrivateMessageToHost(activeRoom, message) { sent ->
                                        if (sent) {
                                            hostMessageDraft = ""
                                            showHostMessageDialog = false
                                        }
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
                            ) { Text("Send privately", fontWeight = FontWeight.ExtraBold) }
                        }
                    }
                }
            }
        }

        

        // 1. TWO-WAY GIFT DRAWER (Fan -> Artist/Guest, Artist -> Fan/Guest)
        if (showGiftDrawer) {
            val recipientOptions = remember(activeRoom, guests, viewers, currentUid) {
                buildList {
                    if (activeRoom.artistId != currentUid && activeRoom.artistId.isNotBlank()) {
                        add(GiftRecipientOption(activeRoom.artistId, activeRoom.artistName, "Host Artist"))
                    }
                    guests.filter { it.status == "on_stage" && it.uid != currentUid }.forEach { g ->
                        add(GiftRecipientOption(g.uid, g.displayName, "Stage #${g.seatIndex}"))
                    }
                    viewers.filter { it.uid != currentUid && it.uid != activeRoom.artistId }.forEach { v ->
                        if (none { it.uid == v.uid }) {
                            add(GiftRecipientOption(v.uid, v.displayName, if (v.role == "artist") "Artist" else "Fan"))
                        }
                    }
                }
            }
            val effectiveTargetUid = selectedGiftRecipientUid.takeIf { uid ->
                uid.isNotBlank() && recipientOptions.any { it.uid == uid }
            } ?: recipientOptions.firstOrNull()?.uid.orEmpty()
            val effectiveTargetName = recipientOptions.firstOrNull { it.uid == effectiveTargetUid }?.name
                ?: selectedGiftRecipientName.ifBlank { activeRoom.artistName }

            val giftCategories = remember(giftCatalog) {
                listOf("All") + giftCatalog.map { it.category.ifBlank { "Popular" } }.distinct()
            }
            val visibleGifts = remember(giftCatalog, selectedGiftCategory) {
                if (selectedGiftCategory == "All") giftCatalog
                else giftCatalog.filter { it.category.equals(selectedGiftCategory, ignoreCase = true) }
            }

            Dialog(onDismissRequest = { showGiftDrawer = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(4.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(4.dp))
                ) {
                    Column(
                        modifier = Modifier
                            .padding(10.dp)
                            .verticalScroll(rememberScrollState())
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Gift $effectiveTargetName",
                                    color = palette.secondaryAccent,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 15.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "Balance: ${(currentProfile?.kmCoins ?: 0.0).toInt()} KM Coins",
                                    color = palette.textMuted,
                                    fontSize = 11.sp
                                )
                            }
                            TextButton(
                                onClick = {
                                    showGiftDrawer = false
                                    vm.openWalletModal(true, "deposit")
                                }
                            ) {
                                Text("+ Top Up", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                            }
                        }

                        // Live Stage Gift Goal Progress Bar
                        val goalPct = if (stageGiftGoalCoins > 0) {
                            (activeRoom.totalGiftsCoins / stageGiftGoalCoins.toDouble()).toFloat().coerceIn(0f, 1f)
                        } else 0f
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(bottom = 8.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(palette.surfaceElevated)
                                .padding(horizontal = 10.dp, vertical = 7.dp),
                            verticalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Stage Gift Goal: ${activeRoom.totalGiftsCoins.toInt()} / $stageGiftGoalCoins KM",
                                    color = palette.textPrimary,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 11.sp
                                )
                                Text(
                                    text = "${(goalPct * 100).toInt()}%",
                                    color = palette.secondaryAccent,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 11.sp
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(6.dp)
                                    .clip(RoundedCornerShape(50))
                                    .background(Color(0xFF27272A))
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth(goalPct.coerceAtLeast(0.03f))
                                        .fillMaxHeight()
                                        .clip(RoundedCornerShape(50))
                                        .background(palette.secondaryAccent)
                                )
                            }
                            if (activeRoom.artistId == currentUid) {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    listOf(200, 500, 1000, 5000).forEach { targetCoins ->
                                        val selectedGoal = stageGiftGoalCoins == targetCoins
                                        Text(
                                            text = "${targetCoins} KM",
                                            color = if (selectedGoal) Color.Black else palette.textMuted,
                                            fontSize = 9.sp,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(50))
                                                .background(if (selectedGoal) palette.primaryAccent else palette.surface)
                                                .clickable { stageGiftGoalCoins = targetCoins }
                                                .padding(horizontal = 8.dp, vertical = 3.dp)
                                        )
                                    }
                                }
                            }
                        }

                        if (recipientOptions.isNotEmpty()) {
                            Text("Send Gift To (Two-Way Gifting)", color = palette.textMuted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(4.dp))
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                recipientOptions.forEach { rec ->
                                    val selected = rec.uid == effectiveTargetUid
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(50))
                                            .background(if (selected) palette.secondaryAccent else palette.surfaceElevated)
                                            .clickable {
                                                selectedGiftRecipientUid = rec.uid
                                                selectedGiftRecipientName = rec.name
                                            }
                                            .padding(horizontal = 10.dp, vertical = 5.dp)
                                    ) {
                                        Text(
                                            text = "${rec.name} (${rec.roleLabel})",
                                            color = if (selected) Color.Black else palette.textPrimary,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 10.sp
                                        )
                                    }
                                }
                            }
                        } else {
                            Text(
                                text = "Waiting for fans or stage guests to join so you can gift them directly!",
                                color = palette.textMuted,
                                fontSize = 11.sp
                            )
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState())
                                .padding(vertical = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            giftCategories.forEach { cat ->
                                val active = selectedGiftCategory == cat
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                                        .clickable { selectedGiftCategory = cat }
                                        .padding(horizontal = 10.dp, vertical = 5.dp)
                                ) {
                                    Text(
                                        text = cat,
                                        color = if (active) Color.Black else palette.textPrimary,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 11.sp
                                    )
                                }
                            }
                        }

                        LazyVerticalGrid(
                            columns = GridCells.Fixed(4),
                            modifier = Modifier.fillMaxWidth().heightIn(max = 280.dp),
                            horizontalArrangement = Arrangement.spacedBy(7.dp),
                            verticalArrangement = Arrangement.spacedBy(7.dp)
                        ) {
                            items(visibleGifts, key = { it.id }) { gift ->
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(palette.surfaceElevated)
                                        .clickable(enabled = !giftSending) {
                                            if (effectiveTargetUid.isBlank()) {
                                                vm.pushToast("Wait for a participant to gift.", ToastTone.WARNING)
                                                return@clickable
                                            }
                                            if (giftSending) return@clickable
                                            giftSending = true
                                            vm.sendTwoWayLiveGift(
                                                broadcast = activeRoom,
                                                gift = gift,
                                                recipientUid = effectiveTargetUid,
                                                recipientName = effectiveTargetName
                                            ) { ok ->
                                                giftSending = false
                                                if (ok) showGiftDrawer = false
                                            }
                                        }
                                        .padding(horizontal = 5.dp, vertical = 7.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    if (giftSending) {
                                        CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = palette.primaryAccent)
                                    } else {
                                        Text(gift.iconEmoji, fontSize = 18.sp)
                                    }
                                    Spacer(Modifier.height(3.dp))
                                    Text(gift.name, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 11.sp, maxLines = 1)
                                    Text("${gift.priceCoins.toInt()} KM", color = palette.secondaryAccent, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                                }
                            }
                        }
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                            TextButton(onClick = { showGiftDrawer = false }) {
                                Text("Close", color = palette.textMuted)
                            }
                        }
                    }
                }
            }
        }

        // 2. ON-BOARD STAGE GUESTS & INVITES DIALOG (Unlimited Stage Seats)
        if (showStageBoardSheet) {
            val isHostOrAdmin = currentUid.isNotBlank() &&
                (currentUid == activeRoom.artistId || currentProfile?.isPrivilegedAdmin == true)
            val onStageList = guests.filter { it.status == "on_stage" }
            val requestsList = guests.filter { it.status == "requested" }
            val activeBattleForStage = challenges.firstOrNull { it.id == activeRoom.activeChallengeId && it.status == "active" }
            val myGuest = guests.firstOrNull { it.uid == currentUid }
            val availableWatchers = viewers.filter { v ->
                v.uid != activeRoom.artistId && guests.none { it.uid == v.uid && (it.status == "on_stage" || it.status == "invited") }
            }

            Dialog(onDismissRequest = { showStageBoardSheet = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(4.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(4.dp))
                ) {
                    Column(
                        modifier = Modifier
                            .padding(10.dp)
                            .heightIn(max = 500.dp)
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text("Live Stage Board (${onStageList.size} on stage)", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                                Text("Bring co-hosts or fans onto stage (unlimited seats)", color = palette.textMuted, fontSize = 11.sp)
                            }
                            IconButton(onClick = { showStageBoardSheet = false }, modifier = Modifier.size(28.dp)) {
                                Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
                            }
                        }

                        if (!isHostOrAdmin) {
                            if (myGuest?.status == "invited") {
                                Button(
                                    onClick = {
                                        if (!mediaPermissions.hasCamera || !mediaPermissions.hasAudio) {
                                            mediaPermissions.requestPermissions()
                                            return@Button
                                        }
                                        vm.acceptStageInvite(activeRoom.id, currentUid)
                                        showStageBoardSheet = false
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text("Accept Invite & Go On Stage", fontWeight = FontWeight.ExtraBold)
                                }
                            } else if (myGuest?.status == "on_stage") {
                                OutlinedButton(
                                    onClick = { vm.leaveStageSeat(activeRoom.id, currentUid) },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text("Leave Stage Seat", color = palette.danger, fontWeight = FontWeight.Bold)
                                }
                            } else {
                                Button(
                                    enabled = myGuest?.status != "requested",
                                    onClick = {
                                        if (!mediaPermissions.hasCamera || !mediaPermissions.hasAudio) {
                                            mediaPermissions.requestPermissions()
                                            return@Button
                                        }
                                        vm.requestToJoinStage(activeRoom.id)
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = if (myGuest?.status == "requested") "Request Pending..." else "Request to Join Live Stage",
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                }
                            }
                        }

                        if (onStageList.isNotEmpty()) {
                            Text("Currently On Stage", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                            onStageList.forEach { g ->
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(palette.surfaceElevated)
                                        .padding(8.dp)
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("#${g.seatIndex} ${g.displayName}", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                        Text("${if (g.micMuted) "Mic Muted" else "Mic Live"} · ${g.cheersCount} cheers", color = palette.textMuted, fontSize = 10.sp)
                                    }
                                    if (g.uid != currentUid) {
                                        TextButton(onClick = {
                                            showStageBoardSheet = false
                                            openGiftSheetFor(g.uid, g.displayName)
                                        }) {
                                            Text("Gift", color = palette.secondaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 11.sp)
                                        }
                                    }
                                    if (isHostOrAdmin || g.uid == currentUid) {
                                        IconButton(
                                            enabled = isHostOrAdmin || g.uid == currentUid,
                                            onClick = {
                                            if (g.uid == currentUid && !g.cameraEnabled && !mediaPermissions.hasCamera) {
                                                mediaPermissions.requestPermissions()
                                            } else {
                                                vm.toggleGuestCamOrMic(activeRoom.id, g.uid, cameraEnabled = !g.cameraEnabled)
                                            }
                                        }) {
                                            Icon(if (g.cameraEnabled) Icons.Default.Videocam else Icons.Default.VideocamOff, null, tint = if (g.cameraEnabled) palette.primaryAccent else palette.textMuted, modifier = Modifier.size(18.dp))
                                        }
                                        IconButton(
                                            enabled = isHostOrAdmin || g.uid == currentUid,
                                            onClick = {
                                                if (g.uid == currentUid && g.micMuted && !mediaPermissions.hasAudio) {
                                                    mediaPermissions.requestPermissions()
                                                } else {
                                                    vm.toggleGuestCamOrMic(activeRoom.id, g.uid, micMuted = !g.micMuted)
                                                }
                                            }
                                        ) {
                                            Icon(if (g.micMuted) Icons.Default.MicOff else Icons.Default.Mic, null, tint = if (g.micMuted) palette.danger else palette.primaryAccent, modifier = Modifier.size(18.dp))
                                        }
                                        if (g.uid == currentUid) {
                                            IconButton(onClick = {
                                                if (!mediaPermissions.hasCamera) mediaPermissions.requestPermissions()
                                                else vm.toggleGuestCameraFacing()
                                            }) {
                                                Icon(Icons.Default.Cameraswitch, "Flip Camera", tint = Color.White, modifier = Modifier.size(18.dp))
                                            }
                                        }
                                    }
                                    if (isHostOrAdmin) {
                                        IconButton(onClick = { vm.removeStageGuest(activeRoom.id, g.uid) }) {
                                            Icon(Icons.Default.Close, null, tint = palette.danger, modifier = Modifier.size(18.dp))
                                        }
                                    }
                                }
                            }
                        }

                        if (isHostOrAdmin && requestsList.isNotEmpty()) {
                            Text("Stage Requests", color = palette.secondaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                            requestsList.forEach { req ->
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(palette.surfaceElevated)
                                        .padding(8.dp)
                                ) {
                                    Text(req.displayName, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.weight(1f))
                                    Button(
                                        onClick = {
                                            vm.inviteOrApproveStageGuest(
                                                activeRoom, req.uid, req.displayName, req.avatarUrl, req.role,
                                                putDirectlyOnStage = true,
                                                chargeForStageEntry = activeBattleForStage?.entryMode == "paid"
                                            )
                                        },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                        modifier = Modifier.height(30.dp)
                                    ) {
                                        Text(if (activeBattleForStage?.entryMode == "paid") "Approve · 2 KM" else "Put On Stage", fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                                    }
                                }
                            }
                        }

                        if (isHostOrAdmin) {
                            Text("Add People to Stage", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                            if (availableWatchers.isEmpty()) {
                                Text("Audience members watching this room appear here. Add anyone directly to the stage.", color = palette.textMuted, fontSize = 11.sp)
                            } else {
                                availableWatchers.forEach { v ->
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(palette.surfaceElevated)
                                            .padding(8.dp)
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(v.displayName, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                            Text(v.role.uppercase(), color = palette.primaryAccent, fontSize = 10.sp)
                                        }
                                        Button(
                                            onClick = {
                                                vm.inviteOrApproveStageGuest(activeRoom, v.uid, v.displayName, v.avatarUrl, v.role, putDirectlyOnStage = true)
                                            },
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                            modifier = Modifier.height(30.dp)
                                        ) {
                                            Text("+ Add Now", fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // 3. MUSIC CHALLENGE DIALOG (Select 2–10 audience members + Gift Prize, Vote & Crown Winner)
        if (showChallengeModal) {
            val isHostOrAdmin = currentUid.isNotBlank() &&
                (currentUid == activeRoom.artistId || currentProfile?.isPrivilegedAdmin == true)
            val currentChallenge = challenges.firstOrNull { it.id == activeRoom.activeChallengeId && it.status == "active" }
                ?: challenges.firstOrNull { it.status == "active" }
            val candidatePeople = remember(activeRoom, guests, viewers) {
                buildList<Pair<String, String>> {
                    viewers.filter { it.uid.isNotBlank() && it.uid != activeRoom.artistId }.forEach { viewer ->
                        val stageGuest = guests.firstOrNull { it.uid == viewer.uid }
                        val stageLabel = when (stageGuest?.status) {
                            "on_stage" -> "On Stage"
                            "invited" -> "Invitation Sent"
                            "requested" -> "Requested"
                            else -> "Audience"
                        }
                        add(viewer.uid to "${viewer.displayName.ifBlank { "Audience member" }} · $stageLabel")
                    }
                    guests.filter { it.status in listOf("on_stage", "invited", "requested") }.forEach { guest ->
                        if (none { it.first == guest.uid }) {
                            val stageLabel = when (guest.status) {
                                "on_stage" -> "On Stage"
                                "invited" -> "Invitation Sent"
                                else -> "Requested"
                            }
                            add(guest.uid to "${guest.displayName.ifBlank { "Audience member" }} · $stageLabel")
                        }
                    }
                }
            }
            val selectedContestantsReady = selectedContestantUids.size in 0..10 &&
                (selectedContestantUids.isEmpty() ||
                    selectedContestantUids.all { uid -> guests.any { it.uid == uid && it.status == "on_stage" } })
            val prizeGift = giftCatalog.firstOrNull { it.id == selectedPrizeGiftId } ?: giftCatalog.firstOrNull()

            Dialog(onDismissRequest = { if (!chalSubmitting) showChallengeModal = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(4.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(4.dp))
                ) {
                    Column(
                        modifier = Modifier
                            .padding(10.dp)
                            .heightIn(max = 520.dp)
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("LIVE MATCH · BATTLE FIELD", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp)
                            IconButton(onClick = { showChallengeModal = false }, modifier = Modifier.size(28.dp)) {
                                Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
                            }
                        }

                        if (currentChallenge != null) {
                            var modalNowMs by remember(currentChallenge.id) { mutableStateOf(System.currentTimeMillis()) }
                            LaunchedEffect(currentChallenge.id, currentChallenge.endsAtMs) {
                                while (currentChallenge.endsAtMs > 0L && System.currentTimeMillis() < currentChallenge.endsAtMs) {
                                    modalNowMs = System.currentTimeMillis()
                                    delay(1000L)
                                }
                                modalNowMs = System.currentTimeMillis()
                            }
                            val modalSecsLeft = if (currentChallenge.endsAtMs > 0L) {
                                ((currentChallenge.endsAtMs - modalNowMs).coerceAtLeast(0L) / 1000L).toInt()
                            } else 0
                            val challengeTimerDone = currentChallenge.endsAtMs <= 0L || modalNowMs >= currentChallenge.endsAtMs
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(palette.surfaceElevated)
                                    .padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = "${currentChallenge.category}: ${currentChallenge.title}",
                                    color = palette.textPrimary,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 14.sp
                                )
                                Text(
                                    text = "Prize: ${currentChallenge.giftEmoji} ${currentChallenge.giftName} (${currentChallenge.prizeCoins.toInt()} KM Coins)" +
                                        if (currentChallenge.endsAtMs > 0L) {
                                            if (challengeTimerDone) " · Timer Finished"
                                            else " · ${modalSecsLeft / 60}:${(modalSecsLeft % 60).toString().padStart(2, '0')} left"
                                        } else "",
                                    color = palette.secondaryAccent,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.sp
                                )
                                if (currentChallenge.contestantUids.isEmpty()) {
                                    Text(
                                        "No participants yet. Viewers can request to join this battle while it is live.",
                                        color = palette.secondaryAccent,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                                currentChallenge.contestantUids.forEachIndexed { idx, cUid ->
                                    val cName = currentChallenge.contestantNames.getOrNull(idx) ?: "Challenger"
                                    val votes = currentChallenge.contestantVotes[cUid] ?: 0
                                    val likes = currentChallenge.contestantLikes[cUid] ?: 0
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(palette.surface)
                                            .padding(8.dp)
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(cName, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                            Text("$votes hands · $likes likes", color = palette.primaryAccent, fontSize = 11.sp)
                                        }
                                        IconButton(
                                            onClick = { vm.likeLiveContestant(activeRoom.id, currentChallenge.id, cUid) },
                                            modifier = Modifier.size(30.dp)
                                        ) {
                                            Icon(Icons.Default.Favorite, "Cheer", tint = Color(0xFFFE2C55), modifier = Modifier.size(16.dp))
                                        }
                                        OutlinedButton(
                                            onClick = { vm.voteInLiveChallenge(activeRoom.id, currentChallenge.id, cUid) },
                                            contentPadding = PaddingValues(horizontal = 8.dp),
                                            modifier = Modifier.height(30.dp)
                                        ) {
                                            Text("Raise Hand", color = palette.primaryAccent, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                        }

                                    }
                                }
                                if (isHostOrAdmin) {
                                    TextButton(onClick = { vm.cancelLiveChallenge(activeRoom.id, currentChallenge.id) }) {
                                        Text("Cancel Challenge", color = palette.danger, fontSize = 11.sp)
                                    }
                                }
                            }
                        } else if (isHostOrAdmin) {
                            OutlinedTextField(
                                value = chalTitle,
                                onValueChange = { chalTitle = it },
                                label = { Text("Challenge Title (e.g. 16-Bar Freestyle)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Text("Style", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                listOf("Freestyle", "Vocal Duel", "Beat Battle", "Acoustic Cover", "Lyric Clash").forEach { cat ->
                                    val selected = chalCategory == cat
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(50))
                                            .background(if (selected) palette.primaryAccent else Color(0xFF18201A))
                                            .clickable { chalCategory = cat }
                                            .padding(horizontal = 10.dp, vertical = 5.dp)
                                    ) {
                                        Text(cat, color = if (selected) Color.Black else palette.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                            Text("Optional participants · up to 10 (${selectedContestantUids.size}/10)", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            if (candidatePeople.isEmpty()) {
                                Text(
                                    text = "You can start this battle now with zero participants. Viewers can request to join after it starts.",
                                    color = palette.secondaryAccent,
                                    fontSize = 11.sp
                                )
                            } else if (candidatePeople.size < 2) {
                                Text(
                                    text = "You can start now with zero or one participant, or add more audience members when they appear.",
                                    color = palette.secondaryAccent,
                                    fontSize = 11.sp
                                )
                            } else {
                                candidatePeople.forEach { (uid, label) ->
                                    val chosen = selectedContestantUids.contains(uid)
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(if (chosen) palette.primaryAccent.copy(alpha = 0.2f) else palette.surfaceElevated)
                                            .clickable {
                                                if (chosen) selectedContestantUids.remove(uid)
                                                else if (selectedContestantUids.size < 10) selectedContestantUids.add(uid)
                                            }
                                            .padding(horizontal = 10.dp, vertical = 7.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.CheckCircle,
                                            contentDescription = null,
                                            tint = if (chosen) palette.primaryAccent else palette.textMuted,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(Modifier.width(8.dp))
                                        Text(label, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                    }
                                }
                            }

                            val selectedNotOnStage = selectedContestantUids.filter { uid ->
                                guests.none { it.uid == uid && it.status in listOf("on_stage", "invited") }
                            }
                            if (selectedNotOnStage.isNotEmpty()) {
                                Button(
                                    enabled = !chalSubmitting,
                                    onClick = {
                                        selectedNotOnStage.forEach { uid ->
                                            val viewer = viewers.firstOrNull { it.uid == uid }
                                            val guest = guests.firstOrNull { it.uid == uid }
                                            val name = viewer?.displayName ?: guest?.displayName.orEmpty()
                                            val avatar = viewer?.avatarUrl ?: guest?.avatarUrl.orEmpty()
                                            val role = viewer?.role ?: guest?.role.orEmpty()
                                            if (name.isNotBlank()) {
                                                vm.inviteOrApproveStageGuest(
                                                    activeRoom, uid, name, avatar, role,
                                                    putDirectlyOnStage = true,
                                                    chargeForStageEntry = false
                                                )
                                            }
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text("Invite Selected to Stage", fontWeight = FontWeight.ExtraBold)
                                }
                            }
                            Text(
                                "Accepted on stage: ${selectedContestantUids.count { uid -> guests.any { it.uid == uid && it.status == "on_stage" } }}/${selectedContestantUids.size}",
                                color = palette.textMuted,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold
                            )

                            Text("Who can join the stage?", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Row(
                                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                listOf("free" to "Free to Join", "paid" to "Paid · 2 KM").forEach { (mode, label) ->
                                    val selected = chalEntryMode == mode
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(50))
                                            .background(if (selected) palette.secondaryAccent else palette.surfaceElevated)
                                            .clickable { chalEntryMode = mode }
                                            .padding(horizontal = 12.dp, vertical = 7.dp)
                                    ) {
                                        Text(label, color = if (selected) Color.Black else palette.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                            Text(
                                if (chalEntryMode == "paid") "Viewers who request to join must pay 2 KM Coins when you approve them. People you add directly are not charged."
                                else "Stage requests and host-added guests are free. You can add viewers directly from the Stage Board.",
                                color = palette.textMuted,
                                fontSize = 10.sp
                            )
                            Text("Battle Duration", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Row(
                                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                listOf(60, 120, 180, 300, 600).forEach { seconds ->
                                    val selected = chalDurationSeconds == seconds
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(50))
                                            .background(if (selected) palette.secondaryAccent else palette.surfaceElevated)
                                            .clickable { chalDurationSeconds = seconds }
                                            .padding(horizontal = 10.dp, vertical = 6.dp)
                                    ) {
                                        Text(
                                            text = if (seconds < 60) "${seconds}s" else "${seconds / 60} min",
                                            color = if (selected) Color.Black else palette.textPrimary,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                            Text("Winner Gift Prize (Balance ${(currentProfile?.kmCoins ?: 0.0).toInt()} KM)", color = palette.secondaryAccent, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                items(giftCatalog, key = { it.id }) { g ->
                                    val chosen = prizeGift?.id == g.id
                                    Column(
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        modifier = Modifier
                                            .width(82.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(if (chosen) palette.secondaryAccent else palette.surfaceElevated)
                                            .clickable { selectedPrizeGiftId = g.id }
                                            .padding(6.dp)
                                    ) {
                                        Text(g.iconEmoji, fontSize = 20.sp)
                                        Text(g.name, color = if (chosen) Color.Black else palette.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                                        Text("${g.priceCoins.toInt()} KM", color = if (chosen) Color.Black else palette.secondaryAccent, fontSize = 9.sp, fontWeight = FontWeight.ExtraBold)
                                    }
                                }
                            }

                            if (prizeGift != null && (currentProfile?.kmCoins ?: 0.0) < prizeGift.priceCoins) {
                                Text(
                                    text = "Top up KM Coins to back ${prizeGift.name} (${prizeGift.priceCoins.toInt()} KM required).",
                                    color = palette.danger,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }

                            Button(
                                enabled = !chalSubmitting && selectedContestantsReady && prizeGift != null &&
                                    (currentProfile?.kmCoins ?: 0.0) >= (prizeGift.priceCoins),
                                onClick = {
                                    val chosenGift = prizeGift ?: return@Button
                                    val pairs = selectedContestantUids.mapNotNull { uid ->
                                        val cleanLabel = candidatePeople.firstOrNull { it.first == uid }?.second
                                            ?.substringBefore(" · ")
                                        cleanLabel?.let { uid to it }
                                    }
                                    chalSubmitting = true
                                    vm.createLiveMusicChallenge(activeRoom, chalTitle, chalCategory, pairs, chosenGift, chalDurationSeconds, chalEntryMode) { ok ->
                                        chalSubmitting = false
                                        if (ok) {
                                            chalTitle = ""
                                            selectedContestantUids.clear()
                                            showChallengeModal = false
                                        }
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = palette.secondaryAccent, contentColor = Color.Black),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = if (chalSubmitting) "Launching..." else if (selectedContestantUids.isEmpty()) "Start Battle Without Participants" else "Start Battle (${selectedContestantUids.size} Participants)",
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                        } else {
                            Text(
                                text = "When the artist launches a music battle between stage guests, you can raise your hand for your favourite contestant and watch the audience vote count live!",
                                color = palette.textMuted,
                                fontSize = 12.sp
                            )
                        }
                    }
                }
            }
        }

        // 4. MUSIC STAGE DECK & FAN SONG REQUESTS DIALOG
        if (showMusicDeckModal) {
            val isHostOrAdmin = currentUid.isNotBlank() &&
                (currentUid == activeRoom.artistId || currentProfile?.isPrivilegedAdmin == true)
            val filteredCatalog = remember(catalogTracks, deckSearchQuery) {
                val q = deckSearchQuery.trim()
                if (q.isEmpty()) catalogTracks.take(25)
                else catalogTracks.filter {
                    it.title.contains(q, ignoreCase = true) || it.artistName.contains(q, ignoreCase = true)
                }.take(25)
            }

            Dialog(onDismissRequest = { showMusicDeckModal = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(4.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(4.dp))
                ) {
                    Column(
                        modifier = Modifier
                            .padding(10.dp)
                            .heightIn(max = 520.dp)
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.QueueMusic, null, tint = palette.primaryAccent, modifier = Modifier.size(20.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Live Music Stage Deck", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                            }
                            IconButton(onClick = { showMusicDeckModal = false }, modifier = Modifier.size(28.dp)) {
                                Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
                            }
                        }

                        if (!isHostOrAdmin) {
                            OutlinedTextField(
                                value = customReqTitle,
                                onValueChange = { customReqTitle = it },
                                label = { Text("Request a song title") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                OutlinedTextField(
                                    value = customReqArtist,
                                    onValueChange = { customReqArtist = it },
                                    label = { Text("Artist (optional)") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                Button(
                                    enabled = customReqTitle.trim().isNotBlank(),
                                    onClick = {
                                        vm.submitLiveSongRequest(activeRoom.id, customReqTitle, customReqArtist) { ok ->
                                            if (ok) {
                                                customReqTitle = ""
                                                customReqArtist = ""
                                            }
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
                                ) {
                                    Text("Request", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                                }
                            }
                        }

                        if (songRequests.isNotEmpty()) {
                            Text("Fan Song Requests (${songRequests.count { it.status == "pending" }} pending)", color = palette.secondaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                            songRequests.take(10).forEach { req ->
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(palette.surfaceElevated)
                                        .padding(8.dp)
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(req.trackTitle, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp, maxLines = 1)
                                        Text("By ${req.requesterName} · ${req.status.uppercase()}", color = palette.textMuted, fontSize = 10.sp)
                                    }
                                    if (isHostOrAdmin && req.status == "pending") {
                                        Button(
                                            onClick = { vm.updateSongRequestStatus(activeRoom, req, "played") },
                                            contentPadding = PaddingValues(horizontal = 8.dp),
                                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                            modifier = Modifier.height(28.dp)
                                        ) {
                                            Text("Play", fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                                        }
                                    }
                                }
                            }
                        }

                        OutlinedTextField(
                            value = deckSearchQuery,
                            onValueChange = { deckSearchQuery = it },
                            label = { Text(if (isHostOrAdmin) "Search catalog songs to spin live" else "Pick from Kamweflex catalog") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )

                        filteredCatalog.forEach { tr ->
                            val isSpinning = activeRoom.nowPlayingTrackId == tr.id && !activeRoom.nowPlayingPaused
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (isSpinning) palette.primaryAccent.copy(alpha = 0.18f) else palette.surfaceElevated)
                                    .padding(8.dp)
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(tr.title, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(tr.artistName, color = palette.textMuted, fontSize = 10.sp, maxLines = 1)
                                }
                                if (isHostOrAdmin) {
                                    Button(
                                        onClick = { vm.setLiveStageTrack(activeRoom, tr) },
                                        contentPadding = PaddingValues(horizontal = 10.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                        modifier = Modifier.height(28.dp)
                                    ) {
                                        Text(if (isSpinning) "Playing" else "Spin", fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                                    }
                                } else {
                                    OutlinedButton(
                                        onClick = {
                                            vm.submitLiveSongRequest(activeRoom.id, tr.title, tr.artistName, tr.id)
                                        },
                                        contentPadding = PaddingValues(horizontal = 8.dp),
                                        modifier = Modifier.height(28.dp)
                                    ) {
                                        Text("Request", color = palette.primaryAccent, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // 5. MORE STAGE ACTIONS SHEET (Share, Copy Link, Watchers, Report)
        if (showMoreActionsModal) {
            val shareLiveUrl = buildKamweflexWebBroadcastUrl(activeRoom.id)
            Dialog(onDismissRequest = { showMoreActionsModal = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(16.dp))
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Stage Options", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                        Button(
                            onClick = {
                                showMoreActionsModal = false
                                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_TEXT, "Watch ${activeRoom.artistName} LIVE on Kamweflex!\n$shareLiveUrl")
                                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                }
                                context.startActivity(Intent.createChooser(sendIntent, "Share Live").apply {
                                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                })
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Share, null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Share Live Room", fontWeight = FontWeight.ExtraBold)
                        }
                        OutlinedButton(
                            onClick = {
                                clipboardManager.setText(AnnotatedString(shareLiveUrl))
                                vm.pushToast("Live broadcast link copied!", ToastTone.SUCCESS)
                                showMoreActionsModal = false
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.ContentCopy, null, tint = palette.textPrimary, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Copy Stage Link", color = palette.textPrimary)
                        }
                        OutlinedButton(
                            onClick = {
                                showMoreActionsModal = false
                                showViewersSheet = true
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Group, null, tint = palette.textPrimary, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("View Audience (${viewers.size})", color = palette.textPrimary)
                        }
                        OutlinedButton(
                            onClick = {
                                showMoreActionsModal = false
                                showCameraToolsModal = true
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Tune, null, tint = palette.primaryAccent, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Camera Framing & Wide Lens", color = palette.textPrimary)
                        }
                        OutlinedButton(
                            onClick = {
                                showMoreActionsModal = false
                                if (vm.currentUser.value == null) vm.openAuthModal(true)
                                else showReportModal = true
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Flag, null, tint = palette.danger, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Report Live Broadcast", color = palette.danger)
                        }
                    }
                }
            }
        }

        if (showCameraToolsModal) {
            val activeIsHost = currentUid.isNotBlank() && currentUid == activeRoom.artistId
            Dialog(onDismissRequest = { showCameraToolsModal = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(16.dp))
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Wide Camera & Stage Look", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                            IconButton(onClick = { showCameraToolsModal = false }, modifier = Modifier.size(28.dp)) {
                                Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
                            }
                        }

                        Text("Portrait Sensor Framing", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            listOf(true to "Wide 3:4 Fit (Uncropped)", false to "Zoom Fill").forEach { (isWide, label) ->
                                val active = wideFramingEnabled == isWide
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(50))
                                        .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                                        .clickable { wideFramingEnabled = isWide }
                                        .padding(vertical = 8.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(label, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 11.sp, maxLines = 1)
                                }
                            }
                        }

                        if (guests.none { it.status == "on_stage" }) {
                            Text("Stage Field Scale", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                                listOf(0.84f to "0.8x Wide", 1.0f to "1.0x Full", 1.15f to "1.15x", 1.3f to "1.3x").forEach { (scaleVal, lbl) ->
                                    val selected = kotlin.math.abs(liveStageZoomScale - scaleVal) < 0.04f
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clip(RoundedCornerShape(50))
                                            .background(if (selected) palette.secondaryAccent else palette.surfaceElevated)
                                            .clickable { liveStageZoomScale = scaleVal }
                                            .padding(vertical = 7.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(lbl, color = if (selected) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 10.sp)
                                    }
                                }
                            }
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(palette.surfaceElevated)
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.Flip, null, tint = palette.primaryAccent, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("Mirror Front Selfie", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                            Switch(checked = selfieMirrorEnabled, onCheckedChange = { selfieMirrorEnabled = it })
                        }

                        if (activeIsHost || myGuestRecord?.status == "on_stage") {
                            OutlinedButton(
                                onClick = {
                                    if (activeIsHost) vm.toggleHostCameraFacing(activeRoom)
                                    else vm.toggleGuestCameraFacing()
                                },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Icon(Icons.Default.Cameraswitch, null, tint = palette.primaryAccent, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("Switch Front / Back Camera", color = palette.textPrimary, fontWeight = FontWeight.Bold)
                            }
                        }

                        Text("Stage Color Look", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            listOf("Natural", "Warm Stage", "Studio Crisp", "Golden Hour").forEach { look ->
                                val active = liveStageFilter == look
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                                        .clickable { liveStageFilter = look }
                                        .padding(horizontal = 12.dp, vertical = 6.dp)
                                ) {
                                    Text(look, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                }
                            }
                        }
                    }
                }
            }
        }

        if (showViewersSheet) {
            val isHostOrAdmin = currentUid.isNotBlank() &&
                (currentUid == activeRoom.artistId || currentProfile?.isPrivilegedAdmin == true)
            Dialog(onDismissRequest = { showViewersSheet = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(4.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(4.dp))
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Watching Now (${viewers.size})", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                TextButton(onClick = {
                                    showViewersSheet = false
                                    showMoreActionsModal = true
                                }) {
                                    Text("More", color = palette.textMuted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                }
                                IconButton(onClick = { showViewersSheet = false }, modifier = Modifier.size(28.dp)) {
                                    Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        if (viewers.isEmpty()) {
                            Text("Listeners joining this live room appear here in real time.", color = palette.textMuted, fontSize = 12.sp)
                        } else {
                            LazyColumn(
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.heightIn(max = 300.dp)
                            ) {
                                items(viewers, key = { it.uid }) { viewer ->
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(palette.surfaceElevated)
                                            .padding(10.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(34.dp)
                                                .clip(CircleShape)
                                                .background(palette.surface),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            if (viewer.avatarUrl.isNotBlank()) {
                                                AsyncImage(
                                                    model = viewer.avatarUrl,
                                                    contentDescription = viewer.displayName,
                                                    modifier = Modifier.fillMaxSize(),
                                                    contentScale = ContentScale.Crop
                                                )
                                            } else {
                                                Icon(Icons.Default.Group, null, tint = palette.primaryAccent, modifier = Modifier.size(18.dp))
                                            }
                                        }
                                        Spacer(Modifier.width(10.dp))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(viewer.displayName, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1)
                                            Text(viewer.role.uppercase(), color = palette.primaryAccent, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
                                        }
                                        if (viewer.uid != currentUid) {
                                            TextButton(
                                                onClick = {
                                                    showViewersSheet = false
                                                    openGiftSheetFor(viewer.uid, viewer.displayName)
                                                }
                                            ) {
                                                Text("Gift", color = palette.secondaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 11.sp)
                                            }
                                        }
                                        if (isHostOrAdmin && viewer.uid != activeRoom.artistId) {
                                            TextButton(
                                                onClick = {
                                                    vm.inviteOrApproveStageGuest(
                                                        activeRoom,
                                                        viewer.uid,
                                                        viewer.displayName,
                                                        viewer.avatarUrl,
                                                        viewer.role,
                                                        putDirectlyOnStage = true
                                                    )
                                                }
                                            ) {
                                                Text("+ Stage", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 11.sp)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if (showReportModal) {
            Dialog(onDismissRequest = { showReportModal = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(16.dp))
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text("Report Live Broadcast", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                        Spacer(Modifier.height(8.dp))
                        listOf(
                            "Inappropriate or harmful content",
                            "Copyright / unauthorized audio",
                            "Spam or scam activity",
                            "Harassment in live room"
                        ).forEach { reason ->
                            val selected = reportReason == reason
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 3.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (selected) palette.danger.copy(alpha = 0.2f) else palette.surfaceElevated)
                                    .clickable { reportReason = reason }
                                    .padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(reason, color = palette.textPrimary, fontSize = 12.sp, fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal)
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = reportDetails,
                            onValueChange = { reportDetails = it },
                            label = { Text("Extra details (optional)") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(10.dp))
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                            TextButton(onClick = { showReportModal = false }) {
                                Text("Cancel", color = palette.textMuted)
                            }
                            Spacer(Modifier.width(8.dp))
                            Button(
                                onClick = {
                                    vm.reportLiveBroadcast(activeRoom, reportReason, reportDetails) { ok ->
                                        if (ok) {
                                            showReportModal = false
                                            reportDetails = ""
                                        }
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = palette.danger, contentColor = Color.White)
                            ) {
                                Text("Submit Report", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }

        // 7. REAL-DATA DAILY & WEEKLY RANKING DIALOG
        if (showRankingModal) {
            val rankedLives = remember(visibleBroadcasts, rankingModalTab) {
                if (rankingModalTab == "Weekly") {
                    visibleBroadcasts.sortedByDescending { it.totalGiftsCoins + (it.totalLikes * 0.1) }
                } else {
                    visibleBroadcasts.sortedByDescending { it.totalLikes + (it.totalGiftsCoins * 2.0) }
                }
            }
            Dialog(onDismissRequest = { showRankingModal = false }) {
                Surface(
                    color = Color(0xFF080B09),
                    shape = RoundedCornerShape(22.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 540.dp)
                        .border(1.dp, palette.primaryAccent.copy(alpha = 0.45f), RoundedCornerShape(18.dp))
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                RefTrophyIcon(modifier = Modifier.size(22.dp))
                                Column {
                                    Text("Kamweflex LIVE", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                                    Text("Creator leaderboard · $rankingModalTab", color = palette.primaryAccent, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                }
                            }
                            IconButton(onClick = { showRankingModal = false }, modifier = Modifier.size(28.dp)) {
                                Icon(Icons.Default.Close, contentDescription = "Close", tint = Color.White)
                            }
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(50))
                                .background(Color(0xFF1B211D))
                                .padding(3.dp),
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            listOf("Daily", "Weekly").forEach { tab ->
                                val active = rankingModalTab == tab
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(50))
                                        .background(if (active) palette.primaryAccent else Color.Transparent)
                                        .clickable { rankingModalTab = tab }
                                        .padding(vertical = 7.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = "$tab Ranking",
                                        color = if (active) Color.Black else Color.White,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 12.sp
                                    )
                                }
                            }
                        }

                        if (rankedLives.isEmpty()) {
                            Text("No active live creators to rank right now. Rankings will appear as creators go live.", color = Color(0xFFB7C1BA), fontSize = 12.sp)
                        } else {
                            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(rankedLives.take(15), key = { it.id }) { ranked ->
                                    val rankIndex = rankedLives.indexOfFirst { it.id == ranked.id } + 1
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(Color(0xFF151C17))
                                            .clickable {
                                                showRankingModal = false
                                                vm.joinLiveBroadcast(ranked.id)
                                            }
                                            .padding(horizontal = 10.dp, vertical = 8.dp)
                                    ) {
                                        Text(
                                            text = "$rankIndex",
                                            color = if (rankIndex <= 3) palette.primaryAccent else Color(0xFFA1A1AA),
                                            fontWeight = FontWeight.ExtraBold,
                                            fontSize = 14.sp,
                                            modifier = Modifier.width(24.dp)
                                        )
                                        Box(
                                            modifier = Modifier
                                                .size(36.dp)
                                                .clip(CircleShape)
                                                .background(Color(0xFF27272A)),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            if (ranked.artistAvatarUrl.isNotBlank()) {
                                                AsyncImage(
                                                    model = ranked.artistAvatarUrl,
                                                    contentDescription = ranked.artistName,
                                                    modifier = Modifier.fillMaxSize(),
                                                    contentScale = ContentScale.Crop
                                                )
                                            } else {
                                                Icon(Icons.Default.LiveTv, null, tint = Color.White, modifier = Modifier.size(16.dp))
                                            }
                                        }
                                        Spacer(Modifier.width(10.dp))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(ranked.artistName, color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Text(
                                                text = "${formatCompactCount(ranked.totalLikes.toLong())} likes · ${ranked.totalGiftsCoins.toInt()} KM",
                                                color = Color(0xFFA1A1AA),
                                                fontSize = 11.sp,
                                                maxLines = 1
                                            )
                                        }
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(50))
                                                .background(if (ranked.id == activeRoom.id) Color(0xFF354139) else palette.primaryAccent)
                                                .padding(horizontal = 10.dp, vertical = 4.dp)
                                        ) {
                                            Text(
                                                text = if (ranked.id == activeRoom.id) "Here" else "Watch",
                                                color = if (ranked.id == activeRoom.id) Color.White else Color.Black,
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        // 8. HOST END-LIVE CONFIRMATION DIALOG (Prevents accidental single-tap stream endings)
        if (showEndLiveConfirmDialog) {
            Dialog(onDismissRequest = { showEndLiveConfirmDialog = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(16.dp))
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "End Live Broadcast?",
                            color = palette.textPrimary,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 17.sp
                        )
                        Text(
                            text = "Your live session will end for all viewers and its activity recap will be saved to Recent Lives.",
                            color = palette.textMuted,
                            fontSize = 12.sp
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End
                        ) {
                            TextButton(onClick = { showEndLiveConfirmDialog = false }) {
                                Text("Stay Live", color = palette.textMuted, fontWeight = FontWeight.Bold)
                            }
                            Spacer(Modifier.width(8.dp))
                            Button(
                                onClick = {
                                    showEndLiveConfirmDialog = false
                                    userExitedStage = true
                                    minimizedBroadcastId = null
                                    vm.endNativeLiveBroadcast(activeRoom.id)
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFE2C55), contentColor = Color.White)
                            ) {
                                Text("End Live", fontWeight = FontWeight.ExtraBold)
                            }
                        }
                    }
                }
            }
        }
        return
    }

    val filteredRooms = remember(visibleBroadcasts, recentBroadcasts, categoryTab, followedIds) {
        when (categoryTab) {
            "Recent Lives" -> recentBroadcasts
            "Following" -> visibleBroadcasts.filter { followedIds.contains(it.artistId) }
            "Popular" -> visibleBroadcasts.sortedByDescending { it.viewerCount }
            "Audio" -> visibleBroadcasts.filter { it.mode == "audio" }
            "Video" -> visibleBroadcasts.filter { it.mode != "audio" }
            else -> visibleBroadcasts
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
            .padding(horizontal = 14.dp)
    ) {
        Spacer(Modifier.height(10.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text("Live TV", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 24.sp)
                Text("Portrait Music Stages, Co-Host Battles & Live Gifting", color = palette.textMuted, fontSize = 11.sp)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                if (currentProfile != null && (currentProfile.role == "artist" || currentProfile.isPrivilegedAdmin || currentProfile.artistVerified)) {
                    Button(
                        onClick = {
                            showGoLiveModal = true
                        },
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Icon(Icons.Default.Videocam, null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Go Live", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                    }
                }
                if (filteredRooms.isNotEmpty()) {
                    Button(
                        onClick = {
                            userExitedStage = false
                            vm.joinLiveBroadcast(filteredRooms.first().id)
                        },
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(containerColor = palette.danger, contentColor = Color.White),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp)
                    ) {
                        Icon(Icons.Default.PlayArrow, null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Watch Live", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                    }
                }
            }
        }

        minimizedBroadcastId?.let { minimizedId ->
            val minimizedRoom = visibleBroadcasts.firstOrNull { it.id == minimizedId }
            if (minimizedRoom != null) {
                Row(
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp))
                        .background(palette.surfaceElevated).padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("LIVE · ${minimizedRoom.title}", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text("Live room is minimized and still running.", color = palette.textMuted, fontSize = 10.sp)
                    }
                    TextButton(onClick = {
                        userExitedStage = false
                        vm.restoreMinimizedLiveBroadcastRoom(minimizedId)
                    }) { Text("Return to Live", color = palette.primaryAccent, fontWeight = FontWeight.Bold, fontSize = 11.sp) }
                }
                Spacer(Modifier.height(8.dp))
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf("For You", "Recent Lives", "Following", "Popular", "Video", "Audio").forEach { tab ->
                val active = categoryTab == tab
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                        .clickable {
                            categoryTab = tab
                            when (tab) {
                                "Recent Lives", "Following", "Popular", "Video", "Audio" -> {
                                    userExitedStage = true
                                    // Browsing another live category hides the room but never
                                    // ends the host broadcast or disconnects its media session.
                                    selectedBroadcastId?.takeIf { it.isNotBlank() }?.let { id ->
                                        minimizedBroadcastId = id
                                        vm.minimizeLiveBroadcastRoom(id)
                                    }
                                }
                                "For You" -> {
                                    // For You is a discovery feed: show the live camera preview first.
                                    // Do not auto-join a room just because the tab was selected.
                                    userExitedStage = true
                                    selectedBroadcastId?.takeIf { it.isNotBlank() }?.let { id ->
                                        minimizedBroadcastId = id
                                        vm.minimizeLiveBroadcastRoom(id)
                                    }
                                }
                            }
                        }
                        .padding(horizontal = 14.dp, vertical = 7.dp)
                ) {
                    Text(tab, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                }
            }
        }

        LazyColumn(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            contentPadding = PaddingValues(bottom = 110.dp),
            modifier = Modifier.weight(1f)
        ) {
            if (filteredRooms.isEmpty()) {
                item {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(palette.surface)
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(Icons.Default.LiveTv, null, tint = palette.primaryAccent, modifier = Modifier.size(38.dp))
                        Spacer(Modifier.height(10.dp))
                        Text(if (categoryTab == "Recent Lives") "No Recent Lives Yet" else "No Artists Are Live Right Now", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = if (categoryTab == "Recent Lives") "Completed live sessions and their saved activity will appear here." else "Active live stages appear here automatically the moment an artist starts broadcasting.",
                            color = palette.textMuted,
                            fontSize = 12.sp
                        )
                    }
                }
            } else {
                items(filteredRooms, key = { it.id }) { room ->
                    val openRecap: () -> Unit = {
                        selectedRecentBroadcast = room
                        recentActivityRecap = null
                        recentActivityLoading = true
                        vm.loadRecentLiveActivity(room) { res ->
                            recentActivityLoading = false
                            res.onSuccess { recap -> recentActivityRecap = recap }
                            res.onFailure {
                                recentActivityRecap = LiveBroadcastActivityRecap(broadcast = room)
                            }
                        }
                    }
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(palette.surface)
                            .clickable {
                                if (categoryTab != "Recent Lives") {
                                    userExitedStage = false
                                    vm.joinLiveBroadcast(room.id)
                                } else {
                                    openRecap()
                                }
                            }
                            .padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(56.dp)
                                .clip(CircleShape)
                                .border(2.dp, if (categoryTab == "Recent Lives") palette.primaryAccent else palette.danger, CircleShape)
                                .background(palette.surfaceElevated),
                            contentAlignment = Alignment.Center
                        ) {
                            if (room.artistAvatarUrl.isNotBlank()) {
                                AsyncImage(
                                    model = room.artistAvatarUrl,
                                    contentDescription = room.artistName,
                                    modifier = Modifier.fillMaxSize(),
                                    contentScale = ContentScale.Crop
                                )
                            } else {
                                Icon(Icons.Default.LiveTv, null, tint = palette.primaryAccent)
                            }
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            val durSec = if (room.durationSec > 0L) room.durationSec
                            else if (room.endedAtMs > room.startedAtMs && room.startedAtMs > 0L) ((room.endedAtMs - room.startedAtMs) / 1000L)
                            else 0L
                            Text(
                                text = if (categoryTab == "Recent Lives") {
                                    "ENDED · ${formatLiveDurationLabel(durSec)} · ${formatCompactCount(room.totalLikes.toLong())} ❤️ · ${room.totalGiftsCoins.toInt()} KM"
                                } else {
                                    "LIVE · ${room.viewerCount} watching · ${formatCompactCount(room.totalLikes.toLong())} ❤️"
                                },
                                color = if (categoryTab == "Recent Lives") palette.primaryAccent else palette.danger,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Text(room.title, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("${room.artistName} · ${room.category.ifBlank { room.genre }}", color = palette.textMuted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            if (categoryTab != "Recent Lives" && room.activeChallengeId.isNotBlank()) {
                                Text(
                                    "⚔️ LIVE BATTLE IN PROGRESS",
                                    color = Color(0xFFFFD000),
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    maxLines = 1
                                )
                            }
                        }
                        if (categoryTab != "Recent Lives") {
                            Button(
                                onClick = {
                                    userExitedStage = false
                                    vm.joinLiveBroadcast(room.id)
                                },
                                shape = RoundedCornerShape(50),
                                colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                contentPadding = PaddingValues(horizontal = 14.dp)
                            ) {
                                Text("Watch", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                            }
                        } else {
                            OutlinedButton(
                                onClick = openRecap,
                                shape = RoundedCornerShape(50),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                            ) {
                                Text("Activity", color = palette.primaryAccent, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
        }
    }

    if (selectedRecentBroadcast != null) {
        val targetRoom = recentActivityRecap?.broadcast ?: selectedRecentBroadcast!!
        val recap = recentActivityRecap
        val computedDurationSec = targetRoom.durationSec.takeIf { it > 0L }
            ?: if (targetRoom.endedAtMs > targetRoom.startedAtMs && targetRoom.startedAtMs > 0L) {
                (targetRoom.endedAtMs - targetRoom.startedAtMs) / 1000L
            } else 0L
        Dialog(onDismissRequest = {
            selectedRecentBroadcast = null
            recentActivityRecap = null
        }) {
            Surface(
                color = palette.surface,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 580.dp)
                    .border(1.dp, palette.border, RoundedCornerShape(16.dp))
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("RECENT LIVE RECAP", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 10.sp)
                            Text(targetRoom.title, color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            Text("${targetRoom.artistName} · ${targetRoom.category.ifBlank { targetRoom.genre }} · ${if (targetRoom.mode == "audio") "Audio Stage" else "Portrait Video"}", color = palette.textMuted, fontSize = 11.sp)
                        }
                        IconButton(onClick = {
                            selectedRecentBroadcast = null
                            recentActivityRecap = null
                        }) {
                            Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
                        }
                    }
                    Spacer(Modifier.height(10.dp))

                    // Summary Metrics Grid
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            "Duration" to formatLiveDurationLabel(computedDurationSec),
                            "Peak Viewers" to maxOf(targetRoom.peakViewerCount, recap?.viewers?.size ?: 0).toString(),
                            "Hearts ❤️" to formatCompactCount(targetRoom.totalLikes.toLong()),
                            "Gifts" to "${targetRoom.totalGiftsCoins.toInt()} KM"
                        ).forEach { (label, value) ->
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(palette.surfaceElevated)
                                    .padding(horizontal = 6.dp, vertical = 8.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Text(value, color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp, maxLines = 1)
                                Text(label, color = palette.textMuted, fontSize = 9.sp, maxLines = 1)
                            }
                        }
                    }
                    Spacer(Modifier.height(10.dp))

                    if (targetRoom.artistId == currentUid) {
                        Button(
                            onClick = {
                                vm.resumeNativeLiveBroadcast(targetRoom) { resumed ->
                                    if (resumed) {
                                        minimizedBroadcastId = null
                                        selectedRecentBroadcast = null
                                        recentActivityRecap = null
                                        categoryTab = "For You"
                                        userExitedStage = false
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
                        ) {
                            Icon(Icons.Default.PlayArrow, null, modifier = Modifier.size(17.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Resume My Live", fontWeight = FontWeight.ExtraBold)
                        }
                        Spacer(Modifier.height(8.dp))
                    }

                    if (recentActivityLoading) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            CircularProgressIndicator(modifier = Modifier.size(20.dp), color = palette.primaryAccent, strokeWidth = 2.dp)
                            Spacer(Modifier.width(10.dp))
                            Text("Loading saved live activity...", color = palette.textMuted, fontSize = 12.sp)
                        }
                    } else if (recap != null) {
                        LazyColumn(
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxWidth().weight(1f, fill = false)
                        ) {
                            if (targetRoom.nowPlayingTrackTitle.isNotBlank()) {
                                item {
                                    Row(
                                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(palette.surfaceElevated).padding(10.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(Icons.Default.MusicNote, null, tint = palette.primaryAccent, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(8.dp))
                                        Column {
                                            Text("Stage Backing Track", color = palette.textMuted, fontSize = 10.sp)
                                            Text("${targetRoom.nowPlayingTrackTitle} — ${targetRoom.nowPlayingArtistName}", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                        }
                                    }
                                }
                            }

                            if (recap.challenges.isNotEmpty()) {
                                item {
                                    Text("Music Battles (${recap.challenges.size})", color = palette.secondaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                                }
                                items(recap.challenges, key = { "rec_ch_${it.id}" }) { ch ->
                                    Column(
                                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(palette.surfaceElevated).padding(10.dp)
                                    ) {
                                        Text("${ch.giftEmoji} ${ch.title} (${ch.prizeCoins.toInt()} KM)", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                        if (ch.winnerName.isNotBlank()) {
                                            Text("🏆 Winner: ${ch.winnerName}", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                                        } else {
                                            Text("Status: ${ch.status}", color = palette.textMuted, fontSize = 11.sp)
                                        }
                                        if (ch.contestantNames.isNotEmpty()) {
                                            Text("Contestants: ${ch.contestantNames.joinToString(" vs ")}", color = palette.textMuted, fontSize = 11.sp)
                                        }
                                    }
                                }
                            }

                            if (recap.guests.isNotEmpty()) {
                                item {
                                    Text("Stage Guests (${recap.guests.size})", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                                    Row(
                                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(top = 4.dp),
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        recap.guests.forEach { g ->
                                            Text(
                                                text = "${g.displayName} (Seat #${g.seatIndex})",
                                                color = palette.textPrimary,
                                                fontSize = 11.sp,
                                                modifier = Modifier.clip(RoundedCornerShape(50)).background(palette.surfaceElevated).padding(horizontal = 10.dp, vertical = 5.dp)
                                            )
                                        }
                                    }
                                }
                            }

                            if (recap.viewers.isNotEmpty()) {
                                item {
                                    Text("Recorded Audience (${recap.viewers.size})", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                    Text(
                                        text = recap.viewers.joinToString(", ") { it.displayName },
                                        color = palette.textMuted,
                                        fontSize = 11.sp
                                    )
                                }
                            }

                            if (recap.songRequests.isNotEmpty()) {
                                item {
                                    Text("Song Requests (${recap.songRequests.size})", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                }
                                items(recap.songRequests, key = { "rec_sr_${it.id}" }) { sr ->
                                    Text(
                                        text = "🎵 ${sr.trackTitle} (${sr.status}) · by ${sr.requesterName}",
                                        color = palette.textMuted,
                                        fontSize = 11.sp
                                    )
                                }
                            }

                            item {
                                val countLabel = maxOf(targetRoom.commentsCount.toInt(), recap.comments.size)
                                Text("Chat & Gift Timeline ($countLabel)", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                            }
                            if (recap.comments.isEmpty()) {
                                item {
                                    Text("No chat or gift messages were posted during this session.", color = palette.textMuted, fontSize = 11.sp)
                                }
                            } else {
                                items(recap.comments, key = { "rec_cm_${it.id}" }) { msg ->
                                    val isGift = msg.type == "gift"
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(if (isGift) palette.secondaryAccent.copy(alpha = 0.16f) else palette.surfaceElevated)
                                            .padding(horizontal = 8.dp, vertical = 5.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        if (isGift && msg.giftIcon.isNotBlank()) {
                                            Text(msg.giftIcon, fontSize = 13.sp)
                                            Spacer(Modifier.width(5.dp))
                                        }
                                        Text(
                                            text = if (msg.type == "system") msg.text else "${msg.userName}: ${msg.text}",
                                            color = if (isGift) palette.secondaryAccent else palette.textPrimary,
                                            fontWeight = if (isGift) FontWeight.Bold else FontWeight.Normal,
                                            fontSize = 11.sp
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showVoiceStudioModal) {
        Dialog(onDismissRequest = { closeVoiceStudio() }) {
            Surface(
                color = palette.surface,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth().border(1.dp, palette.border, RoundedCornerShape(16.dp))
            ) {
                Column(modifier = Modifier.padding(16.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("VOICE EFFECTS STUDIO", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                        IconButton(onClick = { closeVoiceStudio() }, modifier = Modifier.size(28.dp)) {
                            Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
                        }
                    }
                    Text("Your microphone is processed in real time. Preview privately before going live; the same voice settings are used by the live capture engine.", color = palette.textMuted, fontSize = 11.sp)
                    Row(
                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                            .background(palette.surfaceElevated).padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("REAL-TIME MICROPHONE TEST", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 11.sp)
                            Text(
                                if (voiceMicTestActive) "Listening and processing your microphone. Speak or sing to hear the effects."
                                else "Headphones are recommended. Without headphones, the phone microphone and echo-controlled speaker route are used.",
                                color = palette.textMuted, fontSize = 10.sp
                            )
                        }
                        Button(
                            enabled = true,
                            onClick = {
                                if (voiceMicTestActive) {
                                    vm.stopVoiceMicTest()
                                    voiceMicTestActive = false
                                } else if (activeRoom != null) {
                                    vm.pushToast(
                                        "Live microphone effects are already active. Adjust the controls and monitor the stream on another phone.",
                                        ToastTone.INFO
                                    )
                                } else {
                                    requestVoiceMicPreview()
                                }
                            },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (voiceMicTestActive) palette.danger else palette.primaryAccent,
                                contentColor = if (voiceMicTestActive) Color.White else Color.Black
                            ),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                        ) {
                            Text(
                                if (voiceMicTestActive) "Stop test"
                                else if (activeRoom != null) "Live active"
                                else "Start test",
                                fontWeight = FontWeight.Bold,
                                fontSize = 11.sp
                            )
                        }
                    }
                    Text(
                        if (activeRoom != null) "Your live microphone is already connected to the broadcast effects engine. Use a second phone as the audience monitor instead of opening a second microphone capture."
                        else "Bluetooth headset microphone and output are preferred when supported. Playback-only Bluetooth headphones use the phone microphone. Without headphones, echo cancellation helps reduce feedback.",
                        color = palette.textMuted, fontSize = 10.sp
                    )
                    Text("Presets", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            Triple("Clean", 0.02f, 0.0f) to 220,
                            Triple("Subtle", 0.07f, 0.0f) to 220,
                            Triple("Studio", 0.09f, 0.06f) to 160,
                            Triple("Studio Vocal", 0.11f, 0.10f) to 190,
                            Triple("Hall", 0.16f, 0.12f) to 320,
                            Triple("Echo", 0.04f, 0.24f) to 420
                        ).forEach { (preset, delayTime) ->
                            val (name, reverb, delay) = preset
                            val selected = voicePreset == name
                            Box(
                                modifier = Modifier.clip(RoundedCornerShape(50))
                                    .background(if (selected) palette.primaryAccent else palette.surfaceElevated)
                                    .clickable {
                                        voicePreset = name
                                        voiceReverbMix = reverb
                                        voiceDelayMix = delay
                                        voiceDelayMs = delayTime
                                        if (name == "Studio Vocal") {
                                            voiceAutoTuneEnabled = false
                                            voicePitchShiftSemitones = 0f
                                        }
                                        applyVoiceEffects()
                                    }.padding(horizontal = 10.dp, vertical = 7.dp)
                            ) { Text(name, color = if (selected) Color.Black else palette.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.Bold) }
                        }
                    }
                    Text("Reverb · ${(voiceReverbMix * 100).toInt()}%", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Slider(value = voiceReverbMix, onValueChange = {
                        voiceReverbMix = it
                        applyVoiceEffects()
                    }, valueRange = 0f..0.22f)
                    Text("Delay · ${(voiceDelayMix * 100).toInt()}%", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Slider(value = voiceDelayMix, onValueChange = {
                        voiceDelayMix = it
                        applyVoiceEffects()
                    }, valueRange = 0f..0.30f)
                    Text("Delay time · ${voiceDelayMs} ms", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(120, 220, 320, 420).forEach { ms ->
                            val selected = voiceDelayMs == ms
                            Box(modifier = Modifier.clip(RoundedCornerShape(50)).background(if (selected) palette.primaryAccent else palette.surfaceElevated)
                                .clickable {
                                    voiceDelayMs = ms
                                    applyVoiceEffects()
                                }.padding(horizontal = 10.dp, vertical = 6.dp)) {
                                Text("${ms}ms", color = if (selected) Color.Black else palette.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    Text("Voice Pitch · ${when (voicePitchShiftSemitones) { 5f -> "Female"; 12f -> "Baby"; -5f -> "Male"; else -> "Natural" }}", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf("Natural" to 0f, "Female" to 5f, "Baby" to 12f, "Male" to -5f).forEach { (label, shift) ->
                            val selected = voicePitchShiftSemitones == shift
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(if (selected) palette.primaryAccent else palette.surfaceElevated)
                                    .clickable {
                                        voicePitchShiftSemitones = shift
                                        applyVoiceEffects()
                                    }
                                    .padding(horizontal = 11.dp, vertical = 7.dp)
                            ) {
                                Text(label, color = if (selected) Color.Black else palette.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    Text("Pitch shifting changes vocal register independently of AutoTune. Use headphones to monitor safely.", color = palette.textMuted, fontSize = 10.sp)
                    Divider(color = palette.border.copy(alpha = 0.7f))
                    // Live tuner display: detected note and selected-scale correction target.
                    Column(
                        modifier = Modifier.fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(palette.surfaceElevated)
                            .border(1.dp, palette.border.copy(alpha = 0.8f), RoundedCornerShape(14.dp))
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("REAL-TIME PITCH", color = palette.secondaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 10.sp)
                            Text(
                                if (voicePitchState.isDetecting) "● TRACKING" else "○ WAITING FOR VOICE",
                                color = if (voicePitchState.isDetecting) palette.primaryAccent else palette.textMuted,
                                fontWeight = FontWeight.Bold,
                                fontSize = 9.sp
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("DETECTED NOTE", color = palette.textMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                                Text(
                                    voicePitchState.detectedNote,
                                    color = if (voicePitchState.isDetecting) palette.primaryAccent else palette.textPrimary,
                                    fontSize = 38.sp,
                                    fontWeight = FontWeight.Black
                                )
                                Text(
                                    voicePitchState.frequencyHz?.let { "${"%.1f".format(it)} Hz" } ?: "Sing into the mic",
                                    color = palette.textMuted,
                                    fontSize = 10.sp
                                )
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text("CORRECTION TARGET", color = palette.textMuted, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                                Text(
                                    if (voicePitchState.isDetecting) voicePitchState.targetNote else "—",
                                    color = palette.secondaryAccent,
                                    fontSize = 25.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                                Text(
                                    if (voicePitchState.isDetecting) "${voicePitchState.centsOff} cents" else "No pitch yet",
                                    color = palette.textMuted,
                                    fontSize = 10.sp
                                )
                            }
                        }
                        BoxWithConstraints(
                            modifier = Modifier.fillMaxWidth().height(24.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .background(palette.background.copy(alpha = 0.8f))
                        ) {
                            Box(
                                modifier = Modifier.align(Alignment.Center).fillMaxWidth(0.5f)
                                    .height(3.dp).background(palette.border)
                            )
                            Box(
                                modifier = Modifier.align(Alignment.Center).width(2.dp)
                                    .height(18.dp).background(palette.textMuted)
                            )
                            val markerPosition = (voicePitchState.centsOff.coerceIn(-50, 50) + 50) / 100f
                            Box(
                                modifier = Modifier.align(Alignment.CenterStart)
                                    .offset(x = maxWidth * markerPosition - 4.dp)
                                    .size(width = 8.dp, height = 18.dp)
                                    .clip(RoundedCornerShape(4.dp))
                                    .background(if (voicePitchState.isDetecting) palette.primaryAccent else palette.textMuted)
                            )
                        }
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("♭ FLAT", color = palette.textMuted, fontSize = 8.sp, fontWeight = FontWeight.Bold)
                            Text("IN TUNE", color = palette.primaryAccent, fontSize = 8.sp, fontWeight = FontWeight.Bold)
                            Text("SHARP ♯", color = palette.textMuted, fontSize = 8.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("AutoTune · Live pitch correction", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                            Text(
                                if (voiceAutoTuneEnabled) "Pitch correction is active on your live microphone." else "Turn on to correct off-key singing in your live microphone.",
                                color = palette.textMuted, fontSize = 10.sp
                            )
                        }
                        Switch(
                            checked = voiceAutoTuneEnabled,
                            onCheckedChange = { enabled ->
                                voiceAutoTuneEnabled = enabled
                                applyVoiceEffects()
                            }
                        )
                    }
                    Text(
                        when {
                            !voiceAutoTuneEnabled -> "AutoTune is OFF. Original microphone audio is used."
                            voiceAutoTuneEngineReady -> "AutoTune engine ready · corrected pitch is being applied to the audio stream."
                            voiceAutoTuneEngineFailed -> "AutoTune engine unavailable · microphone audio is not being pitch-corrected."
                            else -> "Preparing AutoTune audio engine · start the mic test and sing a sustained note."
                        },
                        color = if (voiceAutoTuneEngineFailed) palette.danger else palette.textMuted,
                        fontSize = 10.sp
                    )
                    Text("Correction strength · " + (voiceAutoTuneStrength * 100).toInt() + "%", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Slider(
                        value = voiceAutoTuneStrength,
                        onValueChange = { voiceAutoTuneStrength = it; applyVoiceEffects() },
                        valueRange = 0.1f..1f,
                        enabled = voiceAutoTuneEnabled
                    )
                    Text("Retune speed · " + (voiceAutoTuneRetune * 100).toInt() + "%", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Slider(
                        value = voiceAutoTuneRetune,
                        onValueChange = { voiceAutoTuneRetune = it; applyVoiceEffects() },
                        valueRange = 0.05f..1f,
                        enabled = voiceAutoTuneEnabled
                    )
                    Text("Musical key", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        listOf("C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B").forEachIndexed { index, note ->
                            val selected = voiceAutoTuneRoot == index
                            Box(
                                modifier = Modifier.clip(RoundedCornerShape(50))
                                    .background(if (selected) palette.primaryAccent else palette.surfaceElevated)
                                    .clickable { voiceAutoTuneRoot = index; applyVoiceEffects() }
                                    .padding(horizontal = 9.dp, vertical = 7.dp)
                            ) {
                                Text(note, color = if (selected) Color.Black else palette.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                        listOf(true to "Major", false to "Minor").forEach { (major, label) ->
                            val selected = voiceAutoTuneMajor == major
                            Box(
                                modifier = Modifier.clip(RoundedCornerShape(50))
                                    .background(if (selected) palette.primaryAccent else palette.surfaceElevated)
                                    .clickable { voiceAutoTuneMajor = major; applyVoiceEffects() }
                                    .padding(horizontal = 12.dp, vertical = 7.dp)
                            ) {
                                Text(label, color = if (selected) Color.Black else palette.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    Text(
                        "AutoTune uses a rolling vocal-pitch estimate and scale-aware correction. A short processing buffer is used to keep the correction stable.",
                        color = palette.textMuted, fontSize = 10.sp
                    )
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        TextButton(onClick = {
                            voiceReverbMix = 0.07f
                            voiceDelayMix = 0f
                            voiceDelayMs = 220
                            applyVoiceEffects()
                        }) { Text("Reset", color = palette.secondaryAccent) }
                        TextButton(onClick = { closeVoiceStudio() }) { Text(if (voiceStudioReturnToGoLive) "Back to Go Live" else "Done", color = palette.primaryAccent, fontWeight = FontWeight.Bold) }
                    }
                }
            }
        }
        }

    if (showGoLiveModal) {
        Dialog(onDismissRequest = { vm.stopVoiceMicTest(); voiceMicTestActive = false; showGoLiveModal = false; goLiveSubmitting = false }) {
            Surface(
                color = palette.surface,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 620.dp)
                    .border(1.dp, palette.border, RoundedCornerShape(16.dp))
            ) {
                Column(
                    modifier = Modifier
                        .padding(16.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Create a Live Room", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp)
                        IconButton(onClick = { vm.stopVoiceMicTest(); voiceMicTestActive = false; showGoLiveModal = false; goLiveSubmitting = false }, modifier = Modifier.size(28.dp)) {
                            Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
                        }
                    }

                    Text("Set up your live room", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text("Your camera and microphone will be requested when you confirm Go Live. No camera preview runs during setup.", color = palette.textMuted, fontSize = 11.sp)
                    Row(
                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                            .background(palette.surfaceElevated).padding(horizontal = 10.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("AutoTune", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                            Text(if (voiceAutoTuneEnabled) "ON · pitch correction enabled for your live microphone" else "OFF · original microphone sound", color = palette.textMuted, fontSize = 10.sp)
                        }
                        Switch(
                            checked = voiceAutoTuneEnabled,
                            enabled = !goLiveSubmitting,
                            onCheckedChange = { enabled ->
                                voiceAutoTuneEnabled = enabled
                                applyVoiceEffects()
                            }
                        )
                    }
                    Button(
                        onClick = {
                            voiceStudioReturnToGoLive = true
                            showGoLiveModal = false
                            showVoiceStudioModal = true
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
                    ) {
                        Icon(Icons.Default.Tune, contentDescription = null, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(7.dp))
                        Text("Open Voice Effects Studio", fontWeight = FontWeight.ExtraBold)
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
                            .background(palette.surfaceElevated).padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Test your AutoTune voice", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            Text(
                                if (voiceMicTestActive) "Mic test is private. Sing now and hear your corrected voice. Audio follows your connected headset or phone output."
                                else "Sing into your microphone and hear the selected Voice Effects before going live.",
                                color = palette.textMuted, fontSize = 10.sp
                            )
                        }
                        if (voiceMicTestActive) {
                            Button(
                                onClick = { vm.stopVoiceMicTest(); voiceMicTestActive = false },
                                colors = ButtonDefaults.buttonColors(containerColor = palette.danger, contentColor = Color.White),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 7.dp)
                            ) { Text("Stop", fontWeight = FontWeight.Bold, fontSize = 11.sp) }
                        } else {
                            Button(
                                onClick = {
                                    requestVoiceMicPreview()
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 7.dp)
                            ) { Text("Start test", fontWeight = FontWeight.Bold, fontSize = 11.sp) }
                        }
                    }
                    Text(
                        "Use headphones for the clearest test. The test stops automatically when you start broadcasting or leave setup.",
                        color = palette.textMuted, fontSize = 10.sp
                    )
                    OutlinedTextField(
                        value = goLiveTitle,
                        onValueChange = { goLiveTitle = it },
                        label = { Text("Stage Title") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Box(modifier = Modifier.fillMaxWidth()) {
                        OutlinedTextField(
                            value = goLiveCategory,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Category — tap the category field to choose") },
                            singleLine = true,
                            trailingIcon = {
                                Icon(
                                    Icons.Default.ChevronRight,
                                    contentDescription = "Choose live category",
                                    tint = palette.textMuted,
                                    modifier = Modifier.graphicsLayer(rotationZ = if (goLiveCategoryExpanded) 90f else 0f)
                                )
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                        // A full-field overlay receives taps because the read-only text field
                        // otherwise consumes them before the parent Box can open the menu.
                        Box(
                            modifier = Modifier
                                .matchParentSize()
                                .zIndex(1f)
                                .clickable(
                                    indication = null,
                                    interactionSource = remember { androidx.compose.foundation.interaction.MutableInteractionSource() }
                                ) { goLiveCategoryExpanded = !goLiveCategoryExpanded }
                        )
                        DropdownMenu(
                            expanded = goLiveCategoryExpanded,
                            onDismissRequest = { goLiveCategoryExpanded = false },
                            modifier = Modifier.background(palette.surface)
                        ) {
                            goLiveCategories.forEach { category ->
                                DropdownMenuItem(
                                    text = { Text(category, color = palette.textPrimary) },
                                    onClick = { goLiveCategory = category; goLiveCategoryExpanded = false }
                                )
                            }
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Private Live Room", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text("Only people you invite can enter.", color = palette.textMuted, fontSize = 10.sp)
                        }
                        Switch(
                            checked = goLivePrivate,
                            enabled = !goLiveSubmitting,
                            onCheckedChange = { enabled ->
                                goLivePrivate = enabled
                                if (enabled && privateInviteCandidates.isEmpty() && !privateInviteCandidatesLoading) {
                                    privateInviteCandidatesLoading = true
                                    scope.launch {
                                        privateInviteCandidates = vm.fetchFollowedProfilesForPrivateLive()
                                        privateInviteCandidatesLoading = false
                                    }
                                }
                                if (!enabled) selectedPrivateInviteUids.clear()
                            }
                        )
                    }
                    if (goLivePrivate) {
                        Text("Invite people you follow", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        when {
                            privateInviteCandidatesLoading -> CircularProgressIndicator(
                                modifier = Modifier.size(22.dp),
                                color = palette.primaryAccent,
                                strokeWidth = 2.dp
                            )
                            privateInviteCandidates.isEmpty() -> Text(
                                "No eligible followed accounts were found. Follow users first, then reopen this option.",
                                color = palette.textMuted,
                                fontSize = 11.sp
                            )
                            else -> Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                privateInviteCandidates.forEach { candidate ->
                                    val selected = candidate.uid in selectedPrivateInviteUids
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(9.dp))
                                            .background(if (selected) palette.primaryAccent.copy(alpha = 0.14f) else palette.surfaceElevated)
                                            .clickable(enabled = !goLiveSubmitting) {
                                                if (selected) selectedPrivateInviteUids.remove(candidate.uid)
                                                else if (selectedPrivateInviteUids.size < 30) selectedPrivateInviteUids.add(candidate.uid)
                                            }
                                            .padding(horizontal = 10.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(candidate.effectiveName, color = palette.textPrimary, fontWeight = FontWeight.SemiBold, fontSize = 12.sp)
                                            Text(candidate.role.replaceFirstChar { it.uppercase() }, color = palette.textMuted, fontSize = 10.sp)
                                        }
                                        if (selected) Icon(Icons.Default.CheckCircle, contentDescription = "Selected", tint = palette.primaryAccent)
                                    }
                                }
                            }
                        }
                        Text("${selectedPrivateInviteUids.size}/30 invited", color = palette.textMuted, fontSize = 10.sp)
                    }
                    OutlinedTextField(
                        value = goLiveDesc,
                        onValueChange = { goLiveDesc = it },
                        label = { Text("Description") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("video" to "Portrait Video", "audio" to "Audio Stage").forEach { (m, lbl) ->
                            val active = goLiveMode == m
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(50))
                                    .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                                    .clickable { goLiveMode = m }
                                    .padding(vertical = 8.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(lbl, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                    }
                    if (goLiveMode == "video") {
                        Text("Camera", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("front" to "Front Camera", "back" to "Back Camera").forEach { (f, lbl) ->
                                val active = goLiveFacing == f
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(50))
                                        .background(if (active) palette.secondaryAccent else palette.surfaceElevated)
                                        .clickable { goLiveFacing = f }
                                        .padding(vertical = 7.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(lbl, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                }
                            }
                        }
                    }
                    val myRecentShow = remember(recentBroadcasts, currentUid) {
                        recentBroadcasts
                            .filter { it.artistId == currentUid && it.artistId.isNotBlank() }
                            .sortedByDescending { maxOf(it.endedAtMs, it.lastHeartbeatMs, it.startedAtMs) }
                            .firstOrNull()
                    }

                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        TextButton(onClick = { vm.stopVoiceMicTest(); voiceMicTestActive = false; showGoLiveModal = false; goLiveSubmitting = false }) {
                            Text("Cancel", color = palette.textMuted)
                        }
                        Spacer(Modifier.width(8.dp))
                        Button(
                            enabled = !goLiveSubmitting && (!goLivePrivate || selectedPrivateInviteUids.isNotEmpty()),
                            onClick = {
                                if (goLiveMode == "video" && !mediaPermissions.hasCamera) {
                                    mediaPermissions.requestPermissions()
                                    return@Button
                                }
                                vm.stopVoiceMicTest()
                                voiceMicTestActive = false
                                goLiveSubmitting = true
                                userExitedStage = false
                                // Start the native broadcast immediately; do not add an artificial UI delay.
                                vm.startNativeLiveBroadcast(
                                        goLiveTitle,
                                        goLiveCategory,
                                        goLiveDesc,
                                        goLiveMode,
                                        goLiveFacing,
                                        goLivePrivate,
                                        selectedPrivateInviteUids.toList()
                                ) { ok, _ ->
                                    goLiveSubmitting = false
                                    if (ok) {
                                        showGoLiveModal = false
                                        goLiveTitle = ""
                                        goLiveDesc = ""
                                    }
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = palette.danger, contentColor = Color.White)
                        ) {
                            Text(
                                if (goLiveSubmitting) "Starting..."
                                else if (goLivePrivate) "Start Private Live"
                                else "Go Live Now",
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }

                    Spacer(Modifier.height(4.dp))
                    Text("Recent Live", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    if (myRecentShow == null) {
                        Text(
                            "Your most recent live session will appear here so you can resume anytime.",
                            color = palette.textMuted,
                            fontSize = 11.sp,
                            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(palette.surfaceElevated).padding(10.dp)
                        )
                    } else {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(palette.surfaceElevated)
                                .border(1.dp, palette.primaryAccent.copy(alpha = 0.4f), RoundedCornerShape(10.dp))
                                .padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(myRecentShow.title, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                val showType = if (myRecentShow.mode == "audio") "Audio Stage" else "Portrait Video"
                                val durSec = myRecentShow.durationSec.takeIf { it > 0L }
                                    ?: if (myRecentShow.endedAtMs > myRecentShow.startedAtMs && myRecentShow.startedAtMs > 0L) {
                                        (myRecentShow.endedAtMs - myRecentShow.startedAtMs) / 1000L
                                    } else 0L
                                Text("${myRecentShow.category.ifBlank { myRecentShow.genre }} · $showType · ${formatLiveDurationLabel(durSec)}", color = palette.textMuted, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                            Button(
                                enabled = !goLiveSubmitting,
                                onClick = {
                                    if (myRecentShow.mode != "audio" && !mediaPermissions.hasCamera) {
                                        mediaPermissions.requestPermissions()
                                        return@Button
                                    }
                                    goLiveSubmitting = true
                                    userExitedStage = false
                                    vm.resumeNativeLiveBroadcast(myRecentShow) { resumed ->
                                        goLiveSubmitting = false
                                        if (resumed) {
                                            minimizedBroadcastId = null
                                            showGoLiveModal = false
                                            categoryTab = "For You"
                                            userExitedStage = false
                                        }
                                    }
                                },
                                shape = RoundedCornerShape(50),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
                            ) {
                                Text("Resume", fontWeight = FontWeight.ExtraBold, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun LiveRailActionButton(
    icon: ImageVector,
    label: String,
    iconTint: Color,
    containerColor: Color,
    labelColor: Color = Color.White,
    buttonSize: Dp = 38.dp,
    iconSize: Dp = 19.dp,
    labelFontSize: TextUnit = 9.sp,
    showLabel: Boolean = true,
    onClick: () -> Unit
) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            modifier = Modifier
                .size(buttonSize)
                .clip(CircleShape)
                .background(containerColor)
                .clickable { onClick() },
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = label, tint = iconTint, modifier = Modifier.size(iconSize))
        }
        if (showLabel) {
            Spacer(Modifier.height(1.dp))
            Text(
                text = label,
                color = labelColor,
                fontSize = labelFontSize,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun StageQuickControlIconButton(
    icon: ImageVector,
    label: String,
    active: Boolean,
    activeColor: Color,
    buttonSize: Dp = 38.dp,
    iconSize: Dp = 18.dp,
    onClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .size(buttonSize)
            .clip(CircleShape)
            .background(if (active) activeColor.copy(alpha = 0.22f) else Color(0xAA261212))
            .border(1.dp, if (active) activeColor.copy(alpha = 0.8f) else Color(0xFFEF4444), CircleShape)
            .clickable { onClick() },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = icon,
            contentDescription = label,
            tint = if (active) activeColor else Color(0xFFFCA5A5),
            modifier = Modifier.size(iconSize)
        )
    }
}

@Composable
private fun StageQuickControlPill(
    icon: ImageVector,
    label: String,
    active: Boolean,
    activeColor: Color,
    compact: Boolean = false,
    onClick: () -> Unit
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(if (active) activeColor.copy(alpha = 0.22f) else Color(0xAA261212))
            .border(1.dp, if (active) activeColor.copy(alpha = 0.7f) else Color(0xFFEF4444), RoundedCornerShape(50))
            .clickable { onClick() }
            .padding(
                horizontal = if (compact) 7.dp else 8.dp,
                vertical = if (compact) 3.dp else 4.dp
            )
    ) {
        Icon(
            icon,
            contentDescription = label,
            tint = if (active) activeColor else Color(0xFFFCA5A5),
            modifier = Modifier.size(if (compact) 11.dp else 13.dp)
        )
        Spacer(Modifier.width(if (compact) 3.dp else 4.dp))
        Text(
            text = label,
            color = Color.White,
            fontSize = if (compact) 9.sp else 10.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Ellipsis
        )
    }
}

private fun formatLiveDurationLabel(durationSec: Long): String {
    val safe = durationSec.coerceAtLeast(0L)
    val hrs = safe / 3600L
    val mins = (safe % 3600L) / 60L
    val secs = safe % 60L
    return when {
        hrs > 0L -> "${hrs}h ${mins}m"
        mins > 0L -> "${mins}m ${secs}s"
        else -> "${secs}s"
    }
}

private fun formatLiveClockLabel(durationSec: Long): String {
    val safe = durationSec.coerceAtLeast(0L)
    val hrs = safe / 3600L
    val mins = (safe % 3600L) / 60L
    val secs = safe % 60L
    val mm = mins.toString().padStart(2, '0')
    val ss = secs.toString().padStart(2, '0')
    return if (hrs > 0L) "$hrs:$mm:$ss" else "$mm:$ss"
}

@Composable
private fun FloatingHeartAnimatedBadge(burst: FloatingHeartBurst) {
    var started by remember { mutableStateOf(false) }
    LaunchedEffect(burst.id) { started = true }
    val scale by animateFloatAsState(
        targetValue = if (started) 1.18f else 0.3f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMedium
        ),
        label = "heartPopScale"
    )
    val risePx by animateFloatAsState(
        targetValue = if (started) burst.risePx else 0f,
        animationSpec = tween(durationMillis = 1000),
        label = "heartRise"
    )
    val driftPx by animateFloatAsState(
        targetValue = if (started) burst.driftPx else 0f,
        animationSpec = tween(durationMillis = 1000),
        label = "heartDrift"
    )
    val fade by animateFloatAsState(
        targetValue = if (started) 0f else 1f,
        animationSpec = tween(durationMillis = 520, delayMillis = 480),
        label = "heartAlpha"
    )
    Text(
        text = burst.emoji,
        fontSize = 28.sp,
        modifier = Modifier
            .offset {
                IntOffset(
                    x = (burst.xPx - 36f + driftPx).roundToInt(),
                    y = (burst.yPx - 36f - risePx).roundToInt()
                )
            }
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
                rotationZ = burst.tiltDeg
                alpha = fade
            }
    )
}

@Composable
fun AdminCenterScreen(
    vm: KamweflexViewModel,
    profile: UserPublicProfile?,
    allTracks: List<Track>,
    allUsers: List<UserPublicProfile>,
    transactions: List<TransactionRecord>,
    verificationRequests: List<ArtistVerificationRequestItem>,
    repairRequests: List<MediaRepairRequestItem>,
    songLyricsMap: Map<String, SongLyricsRecord> = emptyMap(),
    onlineUsers: List<OnlinePresenceUser>,
    themeSettings: ThemeSettings = ThemeSettings()
) {
    val palette = LocalKamweflexColors.current
    val scope = rememberCoroutineScope()
    var tab by remember { mutableStateOf("tracks") }
    var annEnabled by remember(themeSettings.announcementEnabled) { mutableStateOf(themeSettings.announcementEnabled) }
    var annText by remember(themeSettings.announcementText) { mutableStateOf(themeSettings.announcementText) }
    var annSpeed by remember(themeSettings.announcementSpeed) { mutableStateOf(themeSettings.announcementSpeed) }
    var annTheme by remember(themeSettings.announcementTheme) { mutableStateOf(themeSettings.announcementTheme) }
    var annSaving by remember { mutableStateOf(false) }
    var lyricsReviewReason by remember { mutableStateOf("Please correct the lyrics timing and resubmit.") }
    var reviewingLyricsId by remember { mutableStateOf("") }

    if (profile?.isPrivilegedAdmin != true) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(palette.background)
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(Icons.Default.Shield, null, tint = palette.danger, modifier = Modifier.size(38.dp))
            Spacer(Modifier.height(8.dp))
            Text("Admin privileges required.", color = palette.textPrimary, fontWeight = FontWeight.Bold)
        }
        return
    }

    val pendingTracks = remember(allTracks) {
        allTracks.sortedBy { if (it.status == "pending") 0 else 1 }
    }

    // Keep the Live TV title and category tabs fixed while only the feed scrolls.
    // Apply the phone's status-bar/cutout inset so the fixed header stays below the notch.
    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .background(palette.background)
            .padding(horizontal = 14.dp)
    ) {
        Spacer(Modifier.height(10.dp))
        Text("Admin Moderation", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 22.sp)
        Text("${onlineUsers.size} active connections across Web & Android", color = palette.textMuted, fontSize = 12.sp)

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf(
                "tracks" to "Tracks (${pendingTracks.count { it.status == "pending" }} pending)",
                "banner" to "Banner",
                "artists" to "Artists (${allUsers.size})",
                "verification" to "Artist Requests (${verificationRequests.size})",
                "payouts" to "Transactions (${transactions.size})",
                "repairs" to "Media Repairs (${repairRequests.count { it.status == "pending" }})",
                "lyrics" to "Lyrics (${songLyricsMap.values.count { it.status == "pending_review" }} pending)",
                "live" to "Online (${onlineUsers.size})"
            ).forEach { (id, label) ->
                val active = tab == id
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                        .clickable { tab = id }
                        .padding(horizontal = 14.dp, vertical = 7.dp)
                ) {
                    Text(label, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                }
            }
        }

        LazyColumn(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            contentPadding = PaddingValues(bottom = 110.dp),
            modifier = Modifier.weight(1f)
        ) {
            when (tab) {
                "tracks" -> {
                    items(pendingTracks.take(60), key = { it.id }) { tr ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(palette.surface)
                                .padding(12.dp)
                        ) {
                            Text(tr.title, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            Text("${tr.artistName} · ${tr.status.uppercase()} · ${formatCompactCount(tr.streams)} plays", color = palette.textMuted, fontSize = 11.sp)
                            Spacer(Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                if (tr.status != "approved") {
                                    Button(
                                        onClick = {
                                            scope.launch {
                                                if (vm.repository.moderateTrackStatus(tr.id, "approved").isSuccess) {
                                                    vm.pushToast("Approved \"${tr.title}\"!", ToastTone.SUCCESS)
                                                }
                                            }
                                        },
                                        shape = RoundedCornerShape(50),
                                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                        contentPadding = PaddingValues(horizontal = 12.dp),
                                        modifier = Modifier.height(32.dp)
                                    ) {
                                        Icon(Icons.Default.CheckCircle, null, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Approve", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                                if (tr.status != "suspended") {
                                    OutlinedButton(
                                        onClick = {
                                            scope.launch {
                                                if (vm.repository.moderateTrackStatus(tr.id, "suspended", "Moderation review").isSuccess) {
                                                    vm.pushToast("Suspended \"${tr.title}\".", ToastTone.WARNING)
                                                }
                                            }
                                        },
                                        shape = RoundedCornerShape(50),
                                        contentPadding = PaddingValues(horizontal = 12.dp),
                                        modifier = Modifier.height(32.dp)
                                    ) {
                                        Icon(Icons.Default.Block, null, tint = palette.danger, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Suspend", color = palette.danger, fontSize = 11.sp)
                                    }
                                }
                            }
                        }
                    }
                }

                "banner" -> {
                    item {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(palette.surface)
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                text = "Top Announcement Marquee Control",
                                color = palette.textPrimary,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 15.sp
                            )
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(palette.surfaceElevated)
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = if (annEnabled) "Banner Visible to Everyone" else "Banner Removed / Hidden",
                                        color = palette.textPrimary,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.sp
                                    )
                                    Text(
                                        text = "Turn off to remove from Android & Website, turn on anytime.",
                                        color = palette.textMuted,
                                        fontSize = 11.sp
                                    )
                                }
                                Switch(
                                    checked = annEnabled,
                                    onCheckedChange = { annEnabled = it }
                                )
                            }
                            OutlinedTextField(
                                value = annText,
                                onValueChange = { annText = it },
                                label = { Text("Sliding Right-to-Left Announcement Text") },
                                minLines = 2,
                                maxLines = 4,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Text("Marquee Speed", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                                listOf("slow" to "Slow", "normal" to "Normal", "fast" to "Fast").forEach { (id, label) ->
                                    val active = annSpeed == id
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clip(RoundedCornerShape(50))
                                            .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                                            .clickable { annSpeed = id }
                                            .padding(vertical = 7.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(label, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                    }
                                }
                            }
                            Text("Banner Color Theme", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                                listOf("flame" to "Flame", "sunset" to "Sunset", "emerald" to "Emerald", "midnight" to "Midnight").forEach { (id, label) ->
                                    val active = annTheme == id
                                    Box(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clip(RoundedCornerShape(50))
                                            .background(if (active) palette.secondaryAccent else palette.surfaceElevated)
                                            .clickable { annTheme = id }
                                            .padding(vertical = 7.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(label, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 10.sp, maxLines = 1)
                                    }
                                }
                            }
                            Button(
                                enabled = !annSaving,
                                onClick = {
                                    annSaving = true
                                    vm.saveAdminAnnouncementBanner(annEnabled, annText, annSpeed, annTheme) { _, _ ->
                                        annSaving = false
                                    }
                                },
                                shape = RoundedCornerShape(50),
                                colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(if (annSaving) "Broadcasting..." else "Save & Broadcast Live", fontWeight = FontWeight.ExtraBold)
                            }
                        }
                    }
                }

                "artists" -> {
                    items(allUsers, key = { it.uid }) { user ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(palette.surface)
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(user.effectiveName, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                    if (user.artistVerified) {
                                        Spacer(Modifier.width(4.dp))
                                        Icon(Icons.Default.Verified, null, tint = palette.primaryAccent, modifier = Modifier.size(14.dp))
                                    }
                                }
                                Text("${user.role.uppercase()} · ${user.kmCoins.toInt()} KM Coins", color = palette.textMuted, fontSize = 11.sp)
                            }
                            OutlinedButton(
                                onClick = {
                                    scope.launch {
                                        val next = !user.artistVerified
                                        if (vm.repository.toggleArtistVerification(user.uid, next).isSuccess) {
                                            vm.pushToast(
                                                if (next) "Verified ${user.effectiveName}!" else "Removed verification for ${user.effectiveName}.",
                                                ToastTone.INFO
                                            )
                                        }
                                    }
                                },
                                shape = RoundedCornerShape(50),
                                contentPadding = PaddingValues(horizontal = 12.dp),
                                modifier = Modifier.height(32.dp)
                            ) {
                                Text(if (user.artistVerified) "Revoke" else "Verify", color = palette.primaryAccent, fontSize = 11.sp)
                            }
                        }
                    }
                }

                "verification" -> {
                    if (verificationRequests.isEmpty()) {
                        item {
                            Text("No pending artist activation or verification requests.", color = palette.textMuted, modifier = Modifier.padding(16.dp))
                        }
                    } else {
                        items(verificationRequests, key = { it.id }) { request ->
                            Column(
                                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp))
                                    .background(palette.surface).padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Text(request.stageName, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                Text("Applicant: ${request.legalName}", color = palette.textPrimary, fontSize = 12.sp)
                                Text(request.email, color = palette.textMuted, fontSize = 11.sp)
                                if (request.phone.isNotBlank()) Text("Phone: ${request.phone}", color = palette.textMuted, fontSize = 11.sp)
                                Text("${request.country} · ${request.genre}", color = palette.primaryAccent, fontSize = 11.sp)
                                if (request.note.isNotBlank()) Text("Applicant note: ${request.note}", color = palette.textMuted, fontSize = 11.sp)
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = {
                                            scope.launch {
                                                vm.repository.reviewArtistVerificationRequest(request, "approved")
                                                    .onSuccess { vm.pushToast("${request.stageName} approved as an artist.", ToastTone.SUCCESS) }
                                                    .onFailure { vm.pushToast(it.message ?: "Could not approve artist request.", ToastTone.ERROR) }
                                            }
                                        },
                                        shape = RoundedCornerShape(50),
                                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                        contentPadding = PaddingValues(horizontal = 12.dp),
                                        modifier = Modifier.height(34.dp)
                                    ) {
                                        Icon(Icons.Default.CheckCircle, null, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Approve", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                    OutlinedButton(
                                        onClick = {
                                            scope.launch {
                                                vm.repository.reviewArtistVerificationRequest(request, "rejected")
                                                    .onSuccess { vm.pushToast("${request.stageName} request rejected.", ToastTone.INFO) }
                                                    .onFailure { vm.pushToast(it.message ?: "Could not reject artist request.", ToastTone.ERROR) }
                                            }
                                        },
                                        shape = RoundedCornerShape(50),
                                        contentPadding = PaddingValues(horizontal = 12.dp),
                                        modifier = Modifier.height(34.dp)
                                    ) {
                                        Icon(Icons.Default.Block, null, tint = palette.danger, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Reject", color = palette.danger, fontSize = 11.sp)
                                    }
                                }
                            }
                        }
                    }
                }

                "repairs" -> {
                    val pendingRepairs = repairRequests.filter { it.status == "pending" }
                    if (pendingRepairs.isEmpty()) {
                        item {
                            Text("No pending media repair requests.", color = palette.textMuted, modifier = Modifier.padding(16.dp))
                        }
                    } else {
                        items(pendingRepairs, key = { it.id }) { request ->
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(palette.surface)
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(request.trackTitle, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                Text("${request.artistName} · ${request.mediaType.uppercase()} · ${request.status.uppercase()}", color = palette.textMuted, fontSize = 11.sp)
                                if (request.proposedMediaUrl.isNotBlank()) Text("Replacement ${request.mediaType} file attached", color = palette.primaryAccent, fontSize = 11.sp)
                                if (request.proposedCoverUrl.isNotBlank()) Text("Replacement cover artwork attached", color = palette.primaryAccent, fontSize = 11.sp)
                                if (request.proposedCanvasUrl.isNotBlank()) Text("Replacement 10-second Canvas video attached", color = palette.primaryAccent, fontSize = 11.sp)
                                if (request.proposedTitle.isNotBlank()) Text("New title: ${request.proposedTitle}", color = palette.textPrimary, fontSize = 12.sp)
                                if (request.proposedArtistName.isNotBlank()) Text("New artist: ${request.proposedArtistName}", color = palette.textPrimary, fontSize = 12.sp)
                                if (request.proposedFeaturing.isNotBlank()) Text("Featuring: ${request.proposedFeaturing}", color = palette.textPrimary, fontSize = 12.sp)
                                if (request.proposedProducer.isNotBlank()) Text("Producer: ${request.proposedProducer}", color = palette.textPrimary, fontSize = 12.sp)
                                if (request.proposedAlbum.isNotBlank()) Text("Album: ${request.proposedAlbum}", color = palette.textPrimary, fontSize = 12.sp)
                                if (request.note.isNotBlank()) Text("Artist note: ${request.note}", color = palette.textMuted, fontSize = 11.sp)
                                Button(
                                    onClick = {
                                        scope.launch {
                                            val result = vm.repository.approveMediaRepairRequestFree(request.id)
                                            result.onSuccess {
                                                vm.pushToast("Repair approved and the release was updated. No coins charged.", ToastTone.SUCCESS)
                                            }.onFailure {
                                                vm.pushToast(it.message ?: "Could not approve repair request.", ToastTone.ERROR)
                                            }
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                    contentPadding = PaddingValues(horizontal = 12.dp),
                                    modifier = Modifier.height(34.dp)
                                ) {
                                    Text("Approve Free & Apply", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }
                                Button(
                                    onClick = {
                                        scope.launch {
                                            val result = vm.repository.rejectMediaRepairRequest(
                                                request.id,
                                                "Replacement media did not pass Admin quality review."
                                            )
                                            result.onSuccess {
                                                vm.pushToast("Repair request declined.", ToastTone.SUCCESS)
                                            }.onFailure {
                                                vm.pushToast(it.message ?: "Could not decline repair request.", ToastTone.ERROR)
                                            }
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = palette.danger, contentColor = Color.White),
                                    contentPadding = PaddingValues(horizontal = 12.dp),
                                    modifier = Modifier.height(34.dp)
                                ) {
                                    Text("Decline Request", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }

                "lyrics" -> {
                    val pendingLyrics = songLyricsMap.values.filter { it.status == "pending_review" }.sortedByDescending { it.updatedAtMs }
                    if (pendingLyrics.isEmpty()) {
                        item { Text("No karaoke lyrics are waiting for review.", color = palette.textMuted, modifier = Modifier.padding(16.dp)) }
                    } else {
                        items(pendingLyrics, key = { it.songId }) { lyrics ->
                            Column(
                                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(palette.surface).padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(lyrics.songTitle.ifBlank { "Untitled release" }, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                Text("${lyrics.artistName} · PENDING REVIEW · ${lyrics.syncedLyrics.size} synced lines", color = palette.textMuted, fontSize = 11.sp)
                                if (lyrics.lyricsText.isNotBlank()) {
                                    Text(lyrics.lyricsText.take(360), color = palette.textPrimary, fontSize = 12.sp, maxLines = 5, overflow = TextOverflow.Ellipsis)
                                }
                                OutlinedTextField(
                                    value = lyricsReviewReason,
                                    onValueChange = { lyricsReviewReason = it.take(600) },
                                    label = { Text("Correction reason (for rejection)") },
                                    modifier = Modifier.fillMaxWidth(),
                                    minLines = 2
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                    Button(
                                        enabled = reviewingLyricsId.isBlank(),
                                        onClick = {
                                            reviewingLyricsId = lyrics.songId
                                            scope.launch {
                                                vm.repository.reviewSongLyrics(lyrics.songId, "published")
                                                    .onSuccess { vm.pushToast("Karaoke lyrics approved and published.", ToastTone.SUCCESS) }
                                                    .onFailure { vm.pushToast(it.message ?: "Could not approve lyrics.", ToastTone.ERROR) }
                                                reviewingLyricsId = ""
                                            }
                                        },
                                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                        modifier = Modifier.weight(1f)
                                    ) { Text(if (reviewingLyricsId == lyrics.songId) "Reviewing…" else "Approve & Publish", fontWeight = FontWeight.Bold, fontSize = 11.sp) }
                                    OutlinedButton(
                                        enabled = reviewingLyricsId.isBlank() && lyricsReviewReason.trim().length >= 3,
                                        onClick = {
                                            reviewingLyricsId = lyrics.songId
                                            scope.launch {
                                                vm.repository.reviewSongLyrics(lyrics.songId, "rejected", lyricsReviewReason)
                                                    .onSuccess { vm.pushToast("Lyrics returned to the artist with your correction note.", ToastTone.SUCCESS) }
                                                    .onFailure { vm.pushToast(it.message ?: "Could not reject lyrics.", ToastTone.ERROR) }
                                                reviewingLyricsId = ""
                                            }
                                        },
                                        modifier = Modifier.weight(1f)
                                    ) { Text("Request Correction", color = palette.danger, fontWeight = FontWeight.Bold, fontSize = 11.sp) }
                                }
                            }
                        }
                    }
                }
                "payouts" -> {
                    val visibleTransactions = transactions.sortedByDescending { it.createdAtMs }.take(60)
                    if (visibleTransactions.isEmpty()) {
                        item { Text("No transactions are available to review.", color = palette.textMuted, modifier = Modifier.padding(16.dp)) }
                    } else {
                        items(visibleTransactions, key = { it.id }) { tx ->
                            Column(
                                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(palette.surface).padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("${tx.userName} · ${tx.type.uppercase()}", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                        Text("${tx.status.uppercase()} · ${tx.description}", color = palette.textMuted, fontSize = 11.sp)
                                    }
                                    Text("${tx.amountCoins.toInt()} KM", color = palette.secondaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                                }
                                if (tx.type == "withdrawal") {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(palette.surfaceElevated).padding(10.dp),
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Text("BANK PAYOUT DETAILS", color = palette.secondaryAccent, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                                        Text("Bank: ${tx.bankName.ifBlank { "Not supplied" }}", color = palette.textPrimary, fontSize = 11.sp)
                                        Text("Account number: ${tx.accountNumber.ifBlank { "Not supplied" }}", color = palette.textPrimary, fontSize = 11.sp)
                                        Text("Account name: ${tx.accountName.ifBlank { "Not supplied" }}", color = palette.textPrimary, fontSize = 11.sp)
                                        Text("Payout amount: ₦${tx.amountNaira.toLong()}", color = palette.textPrimary, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                                if (tx.verifiedAccountName.isNotBlank()) {
                                    Text("Paystack account name verified: ${tx.verifiedAccountName}", color = palette.primaryAccent, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                }
                                if (tx.payoutTransferStatus.isNotBlank()) {
                                    Text(
                                        "Paystack transfer: ${tx.payoutTransferStatus.uppercase()}${if (tx.payoutTransferReference.isNotBlank()) " · Ref ${tx.payoutTransferReference}" else ""}",
                                        color = if (tx.payoutTransferStatus.equals("success", ignoreCase = true)) palette.primaryAccent else palette.secondaryAccent,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                    if (tx.payoutTransferMessage.isNotBlank()) {
                                        Text(tx.payoutTransferMessage, color = palette.textMuted, fontSize = 10.sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
                                    }
                                }
                                if (tx.rejectionReason.isNotBlank()) {
                                    Text("Review note: ${tx.rejectionReason}", color = palette.danger, fontSize = 10.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                }
                                if (tx.type == "withdrawal" && tx.status == "pending") {
                                    Text(
                                        if (tx.payoutTransferStatus.isNotBlank() && !tx.payoutTransferStatus.equals("transfer_failed", true) && !tx.payoutTransferStatus.equals("recipient_creation_failed", true))
                                            "A Paystack transfer has already been attempted. Reconcile its final status in Paystack before any retry."
                                        else
                                            "Pending Paystack review. Payout completion must only be recorded after Paystack confirms a successful transfer.",
                                        color = palette.textMuted,
                                        fontSize = 11.sp
                                    )
                                    OutlinedButton(
                                        onClick = {
                                            scope.launch {
                                                vm.repository.rejectPendingWithdrawal(tx.id, "Withdrawal request declined after Admin review.")
                                                    .onSuccess { vm.pushToast("Withdrawal request declined.", ToastTone.SUCCESS) }
                                                    .onFailure { vm.pushToast(it.message ?: "Could not decline withdrawal.", ToastTone.ERROR) }
                                            }
                                        },
                                        shape = RoundedCornerShape(50),
                                        contentPadding = PaddingValues(horizontal = 12.dp),
                                        modifier = Modifier.height(34.dp)
                                    ) {
                                        Icon(Icons.Default.Block, null, tint = palette.danger, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(5.dp))
                                        Text("Decline Withdrawal", color = palette.danger, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }

                else -> {
                    items(onlineUsers, key = { it.clientId.ifBlank { "${it.userId}_${it.userName}" } }) { u ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(palette.surface)
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(u.userName, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                Text(
                                    text = if (u.listeningTrackTitle.isNotBlank()) "Listening to ${u.listeningTrackTitle}" else "Browsing ${u.activePage}",
                                    color = palette.primaryAccent,
                                    fontSize = 11.sp
                                )
                            }
                            Text(u.role.uppercase(), color = palette.textMuted, fontSize = 10.sp)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun AboutScreen(
    updateState: com.kamweflex.app.AppUpdateState = com.kamweflex.app.AppUpdateState.Idle,
    onCheckUpdate: () -> Unit = {},
    onOpenUpdateModal: () -> Unit = {},
    onBackHome: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    val hasUpdate = updateState is com.kamweflex.app.AppUpdateState.UpdateAvailable ||
        updateState is com.kamweflex.app.AppUpdateState.ReadyToInstall ||
        updateState is com.kamweflex.app.AppUpdateState.NeedsInstallPermission ||
        updateState is com.kamweflex.app.AppUpdateState.InstallerLaunched ||
        updateState is com.kamweflex.app.AppUpdateState.Downloading

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
            .padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Image(
            painter = painterResource(id = R.drawable.kamweflex_logo),
            contentDescription = "Kamweflex",
            modifier = Modifier
                .size(110.dp)
                .clip(CircleShape)
        )
        Spacer(Modifier.height(14.dp))
        Text("KAMWEFLEX", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 24.sp)
        Text(
            text = "Android Native v${com.kamweflex.app.BuildConfig.VERSION_NAME} (Build ${com.kamweflex.app.BuildConfig.VERSION_CODE})",
            color = palette.secondaryAccent,
            fontWeight = FontWeight.SemiBold,
            fontSize = 12.sp
        )
        Spacer(Modifier.height(8.dp))
        Text(
            text = "Stream African & global music, watch HD videos, join interactive live stages, and share official releases on Kamweflex.",
            color = palette.textMuted,
            fontSize = 13.sp
        )
        Spacer(Modifier.height(18.dp))
        Button(
            onClick = { if (hasUpdate) onOpenUpdateModal() else onCheckUpdate() },
            shape = RoundedCornerShape(50),
            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
        ) {
            Icon(Icons.Default.Sync, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text(
                text = when {
                    updateState is com.kamweflex.app.AppUpdateState.Checking -> "Checking GitHub..."
                    hasUpdate -> "Install GitHub Update"
                    else -> "Check GitHub for Update"
                },
                fontWeight = FontWeight.ExtraBold
            )
        }
        Spacer(Modifier.height(10.dp))
        OutlinedButton(
            onClick = onBackHome,
            shape = RoundedCornerShape(50)
        ) {
            Text("Back to Home", color = palette.textPrimary, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun RefFlameIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val outer = Path().apply {
            moveTo(w * 0.50f, h * 0.06f)
            cubicTo(w * 0.80f, h * 0.34f, w * 0.90f, h * 0.58f, w * 0.78f, h * 0.80f)
            cubicTo(w * 0.68f, h * 0.96f, w * 0.32f, h * 0.96f, w * 0.22f, h * 0.80f)
            cubicTo(w * 0.10f, h * 0.58f, w * 0.24f, h * 0.34f, w * 0.50f, h * 0.06f)
            close()
        }
        drawPath(
            path = outer,
            brush = Brush.verticalGradient(listOf(Color(0xFFFFEA00), Color(0xFFFFB300), Color(0xFFF57C00)))
        )
        drawCircle(
            color = Color(0xFFFFF59D),
            radius = w * 0.15f,
            center = Offset(w * 0.50f, h * 0.69f)
        )
    }
}

@Composable
private fun RefPlanetIcon(
    planetColor: Color,
    ringColor: Color,
    modifier: Modifier = Modifier
) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        drawCircle(
            color = planetColor,
            radius = w * 0.31f,
            center = Offset(w * 0.5f, h * 0.5f)
        )
        val ring = Path().apply {
            moveTo(w * 0.06f, h * 0.66f)
            cubicTo(w * 0.18f, h * 0.92f, w * 0.88f, h * 0.42f, w * 0.94f, h * 0.34f)
            cubicTo(w * 0.84f, h * 0.22f, w * 0.32f, h * 0.42f, w * 0.06f, h * 0.66f)
        }
        drawPath(
            path = ring,
            color = ringColor,
            style = Stroke(width = w * 0.11f, cap = StrokeCap.Round, join = StrokeJoin.Round)
        )
    }
}

@Composable
private fun RefTrophyIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val gold = Brush.verticalGradient(listOf(Color(0xFFFFF176), Color(0xFFFFC107), Color(0xFFD97706)))
        val cup = Path().apply {
            moveTo(w * 0.24f, h * 0.16f)
            lineTo(w * 0.76f, h * 0.16f)
            lineTo(w * 0.69f, h * 0.52f)
            cubicTo(w * 0.66f, h * 0.66f, w * 0.34f, h * 0.66f, w * 0.31f, h * 0.52f)
            close()
        }
        drawPath(cup, brush = gold)
        drawArc(
            color = Color(0xFFFFCA28),
            startAngle = 90f,
            sweepAngle = 180f,
            useCenter = false,
            topLeft = Offset(w * 0.10f, h * 0.22f),
            size = Size(w * 0.24f, h * 0.24f),
            style = Stroke(width = w * 0.07f, cap = StrokeCap.Round)
        )
        drawArc(
            color = Color(0xFFFFCA28),
            startAngle = -90f,
            sweepAngle = 180f,
            useCenter = false,
            topLeft = Offset(w * 0.66f, h * 0.22f),
            size = Size(w * 0.24f, h * 0.24f),
            style = Stroke(width = w * 0.07f, cap = StrokeCap.Round)
        )
        drawRect(color = Color(0xFFD97706), topLeft = Offset(w * 0.43f, h * 0.62f), size = Size(w * 0.14f, h * 0.18f))
        drawRoundRect(
            color = Color(0xFFFFB300),
            topLeft = Offset(w * 0.28f, h * 0.78f),
            size = Size(w * 0.44f, h * 0.12f),
            cornerRadius = CornerRadius(w * 0.05f, w * 0.05f)
        )
    }
}

@Composable
private fun RefCommentDotsIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val bubble = Path().apply {
            moveTo(w * 0.50f, h * 0.10f)
            cubicTo(w * 0.80f, h * 0.10f, w * 0.94f, h * 0.28f, w * 0.94f, h * 0.49f)
            cubicTo(w * 0.94f, h * 0.72f, w * 0.76f, h * 0.87f, w * 0.49f, h * 0.87f)
            lineTo(w * 0.22f, h * 0.93f)
            lineTo(w * 0.27f, h * 0.77f)
            cubicTo(w * 0.13f, h * 0.70f, w * 0.06f, h * 0.60f, w * 0.06f, h * 0.49f)
            cubicTo(w * 0.06f, h * 0.28f, w * 0.20f, h * 0.10f, w * 0.50f, h * 0.10f)
            close()
        }
        drawPath(bubble, color = Color.White)
        val dotR = w * 0.055f
        val dotY = h * 0.49f
        drawCircle(color = Color(0xFF1F1F24), radius = dotR, center = Offset(w * 0.31f, dotY))
        drawCircle(color = Color(0xFF1F1F24), radius = dotR, center = Offset(w * 0.50f, dotY))
        drawCircle(color = Color(0xFF1F1F24), radius = dotR, center = Offset(w * 0.69f, dotY))
    }
}

@Composable
private fun RefShareArrowIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val arrow = Path().apply {
            moveTo(w * 0.56f, h * 0.16f)
            lineTo(w * 0.92f, h * 0.47f)
            lineTo(w * 0.56f, h * 0.76f)
            lineTo(w * 0.56f, h * 0.57f)
            cubicTo(w * 0.34f, h * 0.57f, w * 0.18f, h * 0.65f, w * 0.08f, h * 0.84f)
            cubicTo(w * 0.10f, h * 0.50f, w * 0.28f, h * 0.33f, w * 0.56f, h * 0.33f)
            close()
        }
        drawPath(arrow, color = Color.White)
    }
}

@Composable
private fun RefGiftBoxIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val bodyColor = Color(0xFF39FF14)
        val lidColor = Color(0xFF7CFF5B)
        // Left & right bow loops
        drawOval(
            color = lidColor,
            topLeft = Offset(w * 0.20f, h * 0.08f),
            size = Size(w * 0.30f, h * 0.20f),
            style = Stroke(width = w * 0.09f)
        )
        drawOval(
            color = lidColor,
            topLeft = Offset(w * 0.50f, h * 0.08f),
            size = Size(w * 0.30f, h * 0.20f),
            style = Stroke(width = w * 0.09f)
        )
        // Lid
        drawRoundRect(
            color = lidColor,
            topLeft = Offset(w * 0.10f, h * 0.24f),
            size = Size(w * 0.80f, h * 0.20f),
            cornerRadius = CornerRadius(w * 0.07f, w * 0.07f)
        )
        // Box body
        drawRoundRect(
            color = bodyColor,
            topLeft = Offset(w * 0.15f, h * 0.44f),
            size = Size(w * 0.70f, h * 0.46f),
            cornerRadius = CornerRadius(w * 0.08f, w * 0.08f)
        )
        // Neon-green center ribbon
        drawRect(
            color = Color(0xFF0B3D0B),
            topLeft = Offset(w * 0.43f, h * 0.24f),
            size = Size(w * 0.14f, h * 0.66f)
        )
    }
}

@Composable
private fun RefRechargeCoinIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        drawCircle(
            brush = Brush.verticalGradient(listOf(Color(0xFFFFEA61), Color(0xFFF5B301))),
            radius = w * 0.42f,
            center = Offset(w * 0.46f, h * 0.50f)
        )
        drawCircle(
            color = Color(0xFFFFF8C5),
            radius = w * 0.27f,
            center = Offset(w * 0.46f, h * 0.50f),
            style = Stroke(width = w * 0.07f)
        )
        drawCircle(
            color = Color(0xFFFE2C55),
            radius = w * 0.21f,
            center = Offset(w * 0.76f, h * 0.74f)
        )
        drawLine(
            color = Color.White,
            start = Offset(w * 0.76f, h * 0.64f),
            end = Offset(w * 0.76f, h * 0.84f),
            strokeWidth = w * 0.06f,
            cap = StrokeCap.Round
        )
        drawLine(
            color = Color.White,
            start = Offset(w * 0.66f, h * 0.74f),
            end = Offset(w * 0.86f, h * 0.74f),
            strokeWidth = w * 0.06f,
            cap = StrokeCap.Round
        )
    }
}

@Composable
private fun RefSmileyIcon(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        val stroke = Stroke(width = w * 0.08f, cap = StrokeCap.Round)
        drawCircle(color = Color(0xFFE4E4E7), radius = w * 0.42f, style = stroke)
        drawCircle(color = Color(0xFFE4E4E7), radius = w * 0.055f, center = Offset(w * 0.35f, h * 0.40f))
        drawCircle(color = Color(0xFFE4E4E7), radius = w * 0.055f, center = Offset(w * 0.65f, h * 0.40f))
        drawArc(
            color = Color(0xFFE4E4E7),
            startAngle = 15f,
            sweepAngle = 150f,
            useCenter = false,
            topLeft = Offset(w * 0.28f, h * 0.40f),
            size = Size(w * 0.44f, h * 0.32f),
            style = stroke
        )
    }
}


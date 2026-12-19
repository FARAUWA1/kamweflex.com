package com.kamweflex.app.ui

import android.content.Intent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.AspectRatio
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.Cameraswitch
import androidx.compose.material.icons.filled.CardGiftcard
import androidx.compose.material.icons.filled.ChatBubble
import androidx.compose.material.icons.filled.CheckCircle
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
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.VideocamOff
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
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
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val density = LocalDensity.current
    val clipboardManager = LocalClipboardManager.current
    val currentUid = currentProfile?.uid.orEmpty()
    val activeTapNames by vm.activeBroadcastTapNames.collectAsState()
    val rtcEglContext by vm.rtcEglContext.collectAsState()
    val rtcLocalVideoTrack by vm.rtcLocalVideoTrack.collectAsState()
    val rtcRemoteVideoTracks by vm.rtcRemoteVideoTracks.collectAsState()
    val liveKitRoom by vm.liveKitRoom.collectAsState()
    val liveKitLocalVideoTrack by vm.liveKitLocalVideoTrack.collectAsState()
    val liveKitRemoteVideoTracks by vm.liveKitRemoteVideoTracks.collectAsState()
    val liveKitModeActive by vm.liveKitModeActive.collectAsState()
    val rtcPeerConnectionState by vm.rtcPeerConnectionState.collectAsState()
    val guestUseFrontCamera by vm.guestUseFrontCamera.collectAsState()
    val mediaPermissions = rememberLiveMediaPermissions { _, _ ->
        vm.notifyLiveMediaPermissionsChanged()
    }
    LaunchedEffect(mediaPermissions.hasCamera, mediaPermissions.hasAudio) {
        vm.notifyLiveMediaPermissionsChanged()
    }

    var categoryTab by remember { mutableStateOf("For You") }
    var commentDraft by remember { mutableStateOf("") }
    var showGiftDrawer by remember { mutableStateOf(false) }
    var selectedGiftCategory by remember { mutableStateOf("All") }
    var selectedGiftRecipientUid by remember(selectedBroadcastId) { mutableStateOf("") }
    var selectedGiftRecipientName by remember(selectedBroadcastId) { mutableStateOf("") }
    var showViewersSheet by remember { mutableStateOf(false) }
    var showStageBoardSheet by remember { mutableStateOf(false) }
    var showChallengeModal by remember { mutableStateOf(false) }
    var showMusicDeckModal by remember { mutableStateOf(false) }
    var showMoreActionsModal by remember { mutableStateOf(false) }
    var showCameraToolsModal by remember { mutableStateOf(false) }
    var showReportModal by remember { mutableStateOf(false) }
    var showGoLiveModal by remember { mutableStateOf(false) }
    var selectedRecentBroadcast by remember { mutableStateOf<LiveBroadcastSession?>(null) }
    var recentActivityRecap by remember { mutableStateOf<LiveBroadcastActivityRecap?>(null) }
    var recentActivityLoading by remember { mutableStateOf(false) }
    var reportReason by remember { mutableStateOf("Inappropriate or harmful content") }
    var reportDetails by remember { mutableStateOf("") }
    var userExitedStage by remember { mutableStateOf(false) }
    var stageAudioSyncEnabled by remember(selectedBroadcastId) { mutableStateOf(true) }
    var localHeartTapCount by remember(selectedBroadcastId) { mutableIntStateOf(0) }
    var stageSizePx by remember { mutableStateOf(IntSize.Zero) }
    val heartBursts = remember { mutableStateListOf<FloatingHeartBurst>() }

    // Native Portrait Wide-Camera & TikTok Stage Look State
    var wideFramingEnabled by remember { mutableStateOf(true) }
    var selfieMirrorEnabled by remember { mutableStateOf(false) }
    var liveStageZoomScale by remember { mutableFloatStateOf(0.88f) }
    var liveStageFilter by remember { mutableStateOf("Natural") }
    var stageGiftGoalCoins by remember(selectedBroadcastId) { mutableIntStateOf(500) }
    var preLiveWideFit by remember { mutableStateOf(true) }
    var preLiveZoomMultiplier by remember { mutableFloatStateOf(0.75f) }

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

    LaunchedEffect(visibleBroadcasts.size, selectedBroadcastId, userExitedStage) {
        if (selectedBroadcastId.isNullOrBlank() && visibleBroadcasts.isNotEmpty() && !userExitedStage) {
            vm.joinLiveBroadcast(visibleBroadcasts.first().id)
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
            localHeartTapCount += 1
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
            val liveBottomScrollState = rememberScrollState()
            var commentInputFocused by remember(room.id) { mutableStateOf(false) }
            val liveScreenConfig = LocalConfiguration.current
            val compactLiveLayout = liveScreenConfig.screenHeightDp < 700 || liveScreenConfig.screenWidthDp < 360
            LaunchedEffect(comments.size, room.id) {
                if (room.id == activeRoom.id && comments.isNotEmpty()) {
                    runCatching { commentsListState.animateScrollToItem(comments.lastIndex) }
                }
            }
            val isHost = currentUid.isNotBlank() && currentUid == room.artistId
            val isHostOrAdmin = isHost || (currentProfile?.isPrivilegedAdmin == true)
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
            val latestGiftOrWin = remember(comments, room.id) {
                if (room.id == activeRoom.id) comments.lastOrNull { it.type == "gift" } else null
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
            val displayLikes = room.totalLikes.toLong() + if (room.id == activeRoom.id) localHeartTapCount.toLong() else 0L
            // The host is not an audience viewer. Firestore's room.viewerCount currently
            // includes the host session, so subtract one and also exclude the host UID from
            // the live audience list before showing the counter.
            val audienceCountFromRoom = (room.viewerCount - 1).coerceAtLeast(0)
            val audienceCountFromList = viewers.count { it.uid != room.artistId }
            val displayViewers = maxOf(audienceCountFromRoom, if (room.id == activeRoom.id) audienceCountFromList else 0)
            val shareLiveUrl = remember(room.id) {
                buildKamweflexWebBroadcastUrl(room.id)
            }

            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xFF050505))
                    .onSizeChanged { stageSizePx = it }
            ) {
                // LAYER 1: Portrait Wide Native LiveKit SFU / WebRTC Video (Solo Host or Mutual Co-Host Stage Boxes)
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
                val mirrorHost = false // Keep host preview identical to the unmirrored audience stream.
                val stageLookTint = when (liveStageFilter) {
                    "Warm Stage" -> Color(0x1FF59E0B)
                    "Studio Crisp" -> Color(0x181DB954)
                    "Golden Hour" -> Color(0x22FB7185)
                    else -> Color.Transparent
                }

                if (onStageGuests.isNotEmpty() && room.id == activeRoom.id) {
                    // MULTI-HOST / UNLIMITED CO-HOST STAGE BOXES (Host + every on_stage guest visible to all)
                    val totalParticipants = 1 + onStageGuests.size
                    val columnsCount = when {
                        totalParticipants == 2 -> 2
                        totalParticipants <= 4 -> 2
                        totalParticipants <= 6 -> 2
                        else -> 3
                    }
                    val stageItems = remember(room, onStageGuests) {
                        listOf<LiveStageGuest?>(null) + onStageGuests
                    }
                    val stageRows = remember(stageItems, columnsCount) {
                        stageItems.chunked(columnsCount)
                    }

                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = if (totalParticipants <= 2) 174.dp else 244.dp)
                            .align(Alignment.TopCenter)
                            .statusBarsPadding()
                            .padding(
                                top = if (room.nowPlayingTrackTitle.isNotBlank()) 98.dp else 58.dp,
                                start = 8.dp,
                                end = 64.dp
                            )
                    ) {
                        val useScrollGrid = stageRows.size > 2
                        Column(
                            modifier = Modifier
                                .fillMaxSize()
                                .then(if (useScrollGrid) Modifier.verticalScroll(rememberScrollState()) else Modifier),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            stageRows.forEach { rowEntries ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .then(
                                            Modifier.height(if (totalParticipants <= 2) 142.dp else 112.dp)
                                        ),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    rowEntries.forEach { guestOrNull ->
                                        if (guestOrNull == null) {
                                            // HOST STAGE BOX
                                            Box(
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .fillMaxHeight()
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
                                                        modifier = Modifier.fillMaxSize()
                                                    )
                                                } else {
                                                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                                        Box(
                                                            modifier = Modifier
                                                                .size(56.dp)
                                                                .clip(CircleShape)
                                                                .border(2.dp, palette.primaryAccent, CircleShape)
                                                                .background(Color(0xFF1B241E)),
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
                                                                Icon(Icons.Default.LiveTv, null, tint = palette.primaryAccent, modifier = Modifier.size(24.dp))
                                                            }
                                                        }
                                                    }
                                                }
                                                if (stageLookTint != Color.Transparent) {
                                                    Box(modifier = Modifier.fillMaxSize().background(stageLookTint))
                                                }
                                                Row(
                                                    modifier = Modifier
                                                        .align(Alignment.TopStart)
                                                        .fillMaxWidth()
                                                        .padding(6.dp),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Box(
                                                        modifier = Modifier
                                                            .clip(RoundedCornerShape(50))
                                                            .background(palette.primaryAccent)
                                                            .padding(horizontal = 6.dp, vertical = 2.dp)
                                                    ) {
                                                        Text("HOST", color = Color.Black, fontSize = 8.sp, fontWeight = FontWeight.Black)
                                                    }
                                                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                                        if (!room.hasAudio) {
                                                            Box(
                                                                modifier = Modifier.size(20.dp).clip(CircleShape).background(palette.danger),
                                                                contentAlignment = Alignment.Center
                                                            ) {
                                                                Icon(Icons.Default.MicOff, null, tint = Color.White, modifier = Modifier.size(11.dp))
                                                            }
                                                        }
                                                        if (room.mode == "audio") {
                                                            Box(
                                                                modifier = Modifier.size(20.dp).clip(CircleShape).background(Color(0xCC27272A)),
                                                                contentAlignment = Alignment.Center
                                                            ) {
                                                                Icon(Icons.Default.VideocamOff, null, tint = Color.White, modifier = Modifier.size(11.dp))
                                                            }
                                                        }
                                                    }
                                                }
                                                Row(
                                                    modifier = Modifier
                                                        .align(Alignment.BottomCenter)
                                                        .fillMaxWidth()
                                                        .background(Color(0xB8000000))
                                                        .padding(horizontal = 8.dp, vertical = 5.dp),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.SpaceBetween
                                                ) {
                                                    Text(
                                                        text = room.artistName,
                                                        color = Color.White,
                                                        fontWeight = FontWeight.Bold,
                                                        fontSize = 10.sp,
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis,
                                                        modifier = Modifier.weight(1f)
                                                    )
                                                    if (!isHost) {
                                                        Text(
                                                            text = "Gift",
                                                            color = palette.secondaryAccent,
                                                            fontSize = 9.sp,
                                                            fontWeight = FontWeight.ExtraBold
                                                        )
                                                    }
                                                }
                                            }
                                        } else {
                                            // ON-STAGE CO-HOST / FAN STAGE BOX
                                            val guest = guestOrNull
                                            val isSelfGuest = guest.uid == currentUid
                                            val lkGuestVideoTrack = if (isSelfGuest) liveKitLocalVideoTrack else liveKitRemoteVideoTracks[guest.uid]
                                            val canRenderLkGuestVideo = guest.cameraEnabled && lkGuestVideoTrack != null && liveKitRoom != null
                                            val guestVideoTrack = if (isSelfGuest) rtcLocalVideoTrack else rtcRemoteVideoTracks[guest.uid]
                                            val canRenderGuestVideo = guest.cameraEnabled && guestVideoTrack != null && rtcEglContext != null
                                            val mirrorGuest = false // Keep stage preview identical to the unmirrored audience stream.
                                            Box(
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .fillMaxHeight()
                                                    .clip(RoundedCornerShape(10.dp))
                                                    .background(Color(0xFF111613))
                                                    .border(
                                                        width = 1.dp,
                                                        color = if (isSelfGuest && !guest.micMuted) palette.primaryAccent else Color(0x44FFFFFF),
                                                        shape = RoundedCornerShape(10.dp)
                                                    )
                                                    .clickable {
                                                        if (!isSelfGuest) openGiftSheetFor(guest.uid, guest.displayName)
                                                        else showStageBoardSheet = true
                                                    }
                                            ) {
                                                if (canRenderLkGuestVideo) {
                                                    KamweflexLiveKitVideoSurface(
                                                        room = liveKitRoom,
                                                        videoTrack = lkGuestVideoTrack,
                                                        mirror = mirrorGuest,
                                                        useTextureOverlay = true,
                                                        wideFit = wideFramingEnabled,
                                                        modifier = Modifier.fillMaxSize()
                                                    )
                                                } else if (canRenderGuestVideo) {
                                                    KamweflexWebRtcVideoSurface(
                                                        videoTrack = guestVideoTrack,
                                                        eglContext = rtcEglContext,
                                                        mirror = mirrorGuest,
                                                        useTextureOverlay = true,
                                                        wideFit = wideFramingEnabled,
                                                        modifier = Modifier.fillMaxSize()
                                                    )
                                                } else if (isSelfGuest && guest.cameraEnabled && !mediaPermissions.hasCamera) {
                                                    KamweflexPortraitCameraPreview(
                                                        useFrontCamera = guestUseFrontCamera,
                                                        enabled = true,
                                                        hasCameraPermission = false,
                                                        onRequestPermission = mediaPermissions.requestPermissions,
                                                        compactTile = true,
                                                        modifier = Modifier.fillMaxSize()
                                                    )
                                                } else {
                                                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                                        Box(
                                                            modifier = Modifier
                                                                .size(50.dp)
                                                                .clip(CircleShape)
                                                                .border(
                                                                    width = if (guest.micMuted) 1.dp else 2.dp,
                                                                    color = if (guest.micMuted) palette.danger else palette.primaryAccent,
                                                                    shape = CircleShape
                                                                )
                                                                .background(Color(0xFF1E2923)),
                                                            contentAlignment = Alignment.Center
                                                        ) {
                                                            if (guest.avatarUrl.isNotBlank()) {
                                                                AsyncImage(
                                                                    model = guest.avatarUrl,
                                                                    contentDescription = guest.displayName,
                                                                    modifier = Modifier.fillMaxSize(),
                                                                    contentScale = ContentScale.Crop
                                                                )
                                                            } else {
                                                                Icon(Icons.Default.Group, null, tint = palette.primaryAccent, modifier = Modifier.size(22.dp))
                                                            }
                                                        }
                                                    }
                                                }

                                                Row(
                                                    modifier = Modifier
                                                        .align(Alignment.TopStart)
                                                        .fillMaxWidth()
                                                        .padding(6.dp),
                                                    horizontalArrangement = Arrangement.SpaceBetween,
                                                    verticalAlignment = Alignment.CenterVertically
                                                ) {
                                                    Box(
                                                        modifier = Modifier
                                                            .clip(RoundedCornerShape(50))
                                                            .background(Color(0xBF000000))
                                                            .padding(horizontal = 6.dp, vertical = 2.dp)
                                                    ) {
                                                        Text("#${guest.seatIndex}", color = palette.secondaryAccent, fontSize = 8.sp, fontWeight = FontWeight.ExtraBold)
                                                    }
                                                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                                        if (isHostOrAdmin || isSelfGuest) {
                                                            Box(
                                                                modifier = Modifier
                                                                    .size(22.dp)
                                                                    .clip(CircleShape)
                                                                    .background(if (!guest.cameraEnabled) Color(0xCC52525B) else Color(0xBF000000))
                                                                    .clickable {
                                                                        if (isSelfGuest && !guest.cameraEnabled && !mediaPermissions.hasCamera) {
                                                                            mediaPermissions.requestPermissions()
                                                                        } else {
                                                                            vm.toggleGuestCamOrMic(room.id, guest.uid, cameraEnabled = !guest.cameraEnabled)
                                                                        }
                                                                    },
                                                                contentAlignment = Alignment.Center
                                                            ) {
                                                                Icon(
                                                                    imageVector = if (guest.cameraEnabled) Icons.Default.Videocam else Icons.Default.VideocamOff,
                                                                    contentDescription = "Guest Camera",
                                                                    tint = Color.White,
                                                                    modifier = Modifier.size(12.dp)
                                                                )
                                                            }
                                                        }
                                                        Box(
                                                            modifier = Modifier
                                                                .size(22.dp)
                                                                .clip(CircleShape)
                                                                .background(if (guest.micMuted) palette.danger else Color(0xBF000000))
                                                                .clickable {
                                                                    if (isHostOrAdmin || isSelfGuest) {
                                                                        vm.toggleGuestCamOrMic(room.id, guest.uid, micMuted = !guest.micMuted)
                                                                    }
                                                                },
                                                            contentAlignment = Alignment.Center
                                                        ) {
                                                            Icon(
                                                                imageVector = if (guest.micMuted) Icons.Default.MicOff else Icons.Default.Mic,
                                                                contentDescription = "Guest Mic",
                                                                tint = Color.White,
                                                                modifier = Modifier.size(12.dp)
                                                            )
                                                        }
                                                        if (isHostOrAdmin) {
                                                            Box(
                                                                modifier = Modifier
                                                                    .size(22.dp)
                                                                    .clip(CircleShape)
                                                                    .background(Color(0xCC7F1D1D))
                                                                    .clickable { vm.removeStageGuest(room.id, guest.uid) },
                                                                contentAlignment = Alignment.Center
                                                            ) {
                                                                Icon(Icons.Default.Close, contentDescription = "Remove Guest", tint = Color.White, modifier = Modifier.size(12.dp))
                                                            }
                                                        }
                                                    }
                                                }

                                                Row(
                                                    modifier = Modifier
                                                        .align(Alignment.BottomCenter)
                                                        .fillMaxWidth()
                                                        .background(Color(0xB8000000))
                                                        .padding(horizontal = 7.dp, vertical = 4.dp),
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    horizontalArrangement = Arrangement.SpaceBetween
                                                ) {
                                                    Text(
                                                        text = guest.displayName,
                                                        color = Color.White,
                                                        fontWeight = FontWeight.Bold,
                                                        fontSize = 10.sp,
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis,
                                                        modifier = Modifier.weight(1f)
                                                    )
                                                    if (!isSelfGuest) {
                                                        Text(
                                                            text = "👏${guest.cheersCount}",
                                                            color = palette.primaryAccent,
                                                            fontSize = 9.sp,
                                                            fontWeight = FontWeight.ExtraBold,
                                                            modifier = Modifier
                                                                .clickable { vm.cheerStageGuest(room.id, guest.uid) }
                                                                .padding(horizontal = 4.dp)
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    if (rowEntries.size < columnsCount) {
                                        repeat(columnsCount - rowEntries.size) {
                                            Spacer(Modifier.weight(1f))
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else {
                    val videoFramingModifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer {
                            val clamped = liveStageZoomScale.coerceIn(0.80f, 1.35f)
                            scaleX = clamped
                            scaleY = clamped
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
                                .size(150.dp)
                                .align(Alignment.Center)
                                .alpha(0.32f)
                        )
                    }
                    if (stageLookTint != Color.Transparent) {
                        Box(modifier = Modifier.fillMaxSize().background(stageLookTint))
                    }
                }

                // Clean TikTok Vertical Stage Scrim for high legibility
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(
                                    Color(0x99000000),
                                    Color(0x0A000000),
                                    Color(0x28000000),
                                    Color(0xDB000000)
                                )
                            )
                        )
                )

                // Center Stage Identity (shown for Audio Stage or while video stream connects)
                if (!hasActiveHostVideoSurface && !hasActiveLiveKitHostSurface && !(isHost && room.id == activeRoom.id && room.mode != "audio" && !mediaPermissions.hasCamera)) {
                    Column(
                        modifier = Modifier
                            .align(Alignment.Center)
                            .padding(horizontal = 24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        val pulseGlow = if (room.hasAudio) 0.5f + micAmplitude * 0.5f else 0.25f
                        Box(
                            modifier = Modifier
                                .size(92.dp)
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
                                Icon(Icons.Default.LiveTv, null, tint = palette.primaryAccent, modifier = Modifier.size(36.dp))
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = room.title,
                            color = Color.White,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 17.sp,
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
                            fontSize = 11.sp
                        )
                    }
                }

                // TAP-ANYWHERE HEART LAYER (Sits below Layer 2 HUD, Rail & Chat input so controls never get intercepted)
                if (onStageGuests.isEmpty()) Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .pointerInput(room.id) {
                            detectTapGestures(
                                onTap = { tapOffset ->
                                    triggerHeartBurst(room, tapOffset)
                                }
                            )
                        }
                )

                if (isActiveHost && activeTapNames.isNotEmpty()) {
                    val tapNotice = when {
                        activeTapNames.size > 2 -> "Multiple people are tapping"
                        activeTapNames.size == 2 -> "${activeTapNames[0]} and ${activeTapNames[1]} are tapping"
                        else -> "${activeTapNames.first()} is tapping"
                    }
                    Row(
                        modifier = Modifier
                            .align(Alignment.TopCenter)
                            .padding(top = 112.dp)
                            .clip(RoundedCornerShape(50))
                            .background(Color.Black.copy(alpha = 0.72f))
                            .border(1.dp, palette.primaryAccent.copy(alpha = 0.7f), RoundedCornerShape(50))
                            .padding(horizontal = 12.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.Favorite, contentDescription = null, tint = palette.danger, modifier = Modifier.size(14.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(tapNotice, color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                    }
                }

                // LAYER 2: TOP SAFE-ZONE HUD (Organized Column — Nothing Clips or Hides)
                Column(
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .displayCutoutPadding()
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    // Row 1: Creator Pill + Live Viewer Pill + End / Back
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .weight(1f, fill = false)
                                .clip(RoundedCornerShape(50))
                                .background(Color(0xA6000000))
                                .padding(start = 4.dp, end = 6.dp, top = 4.dp, bottom = 4.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(32.dp)
                                    .clip(CircleShape)
                                    .background(Color(0xFF222222))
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
                                    Icon(Icons.Default.LiveTv, null, tint = palette.primaryAccent, modifier = Modifier.size(16.dp))
                                }
                            }
                            Spacer(Modifier.width(6.dp))
                            Column(
                                modifier = Modifier
                                    .weight(1f, fill = false)
                                    .clickable { vm.openArtistProfile(room.artistId, room.artistName) }
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        text = room.artistName,
                                        color = Color.White,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 12.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    if (room.artistVerified) {
                                        Spacer(Modifier.width(3.dp))
                                        Icon(Icons.Default.Verified, null, tint = palette.primaryAccent, modifier = Modifier.size(11.dp))
                                    }
                                }
                                Text(
                                    text = "${formatCompactCount(displayLikes)} ❤️ · ${room.totalGiftsCoins.toInt()} KM",
                                    color = palette.secondaryAccent,
                                    fontSize = 10.sp,
                                    maxLines = 1
                                )
                            }
                            if (!isHost) {
                                Spacer(Modifier.width(6.dp))
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(if (isFollowed) Color(0xFF2E2E2E) else palette.primaryAccent)
                                        .clickable {
                                            if (vm.currentUser.value == null) vm.openAuthModal(true)
                                            else scope.launch {
                                                vm.repository.toggleFollowArtist(room.artistId, room.artistName)
                                            }
                                        }
                                        .padding(horizontal = 8.dp, vertical = 4.dp)
                                ) {
                                    Text(
                                        text = if (isFollowed) "Following" else "+ Follow",
                                        color = if (isFollowed) Color.White else Color.Black,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 10.sp
                                    )
                                }
                            }
                        }

                        Spacer(Modifier.width(6.dp))

                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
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
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(palette.danger)
                                    .clickable { showViewersSheet = true }
                                    .padding(horizontal = 7.dp, vertical = 4.dp)
                            ) {
                                Text("LIVE ${formatLiveClockLabel(elapsedSec)}", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 9.sp)
                                Spacer(Modifier.width(4.dp))
                                Icon(Icons.Default.Visibility, null, tint = Color.White, modifier = Modifier.size(11.dp))
                                Spacer(Modifier.width(2.dp))
                                Text(formatCompactCount(displayViewers.toLong()), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 10.sp)
                            }

                            if (isHostOrAdmin) {
                                Box(
                                    modifier = Modifier
                                        .size(30.dp)
                                        .clip(CircleShape)
                                        .background(palette.danger)
                                        .clickable {
                                            userExitedStage = true
                                            vm.endNativeLiveBroadcast(room.id)
                                        },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Default.StopCircle, contentDescription = "End Live", tint = Color.White, modifier = Modifier.size(17.dp))
                                }
                            }
                            Box(
                                modifier = Modifier
                                    .size(30.dp)
                                    .clip(CircleShape)
                                    .background(Color(0xA6000000))
                                    .clickable {
                                        userExitedStage = true
                                        vm.leaveLiveBroadcastRoom()
                                    },
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(Icons.Default.ArrowBack, contentDescription = "Exit Stage", tint = Color.White, modifier = Modifier.size(17.dp))
                            }
                        }
                    }

                    // Row 2: Music Stage Backing Deck Pill (Spinning Song Sync)
                    if (room.nowPlayingTrackTitle.isNotBlank()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color(0xBF101812))
                                .border(1.dp, palette.primaryAccent.copy(alpha = 0.45f), RoundedCornerShape(12.dp))
                                .clickable { showMusicDeckModal = true }
                                .padding(horizontal = 8.dp, vertical = 5.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(28.dp)
                                    .clip(RoundedCornerShape(6.dp))
                                    .background(Color(0xFF1F2937)),
                                contentAlignment = Alignment.Center
                            ) {
                                if (room.nowPlayingCoverUrl.isNotBlank()) {
                                    AsyncImage(
                                        model = room.nowPlayingCoverUrl,
                                        contentDescription = room.nowPlayingTrackTitle,
                                        modifier = Modifier.fillMaxSize(),
                                        contentScale = ContentScale.Crop
                                    )
                                } else {
                                    Icon(Icons.Default.MusicNote, null, tint = palette.primaryAccent, modifier = Modifier.size(16.dp))
                                }
                            }
                            Spacer(Modifier.width(8.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = room.nowPlayingTrackTitle,
                                    color = Color.White,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 11.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${room.nowPlayingArtistName.ifBlank { room.artistName }} · ${if (room.nowPlayingPaused) "Paused" else "Stage Deck Live"}",
                                    color = palette.primaryAccent,
                                    fontSize = 9.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            if (isHostOrAdmin) {
                                Box(
                                    modifier = Modifier
                                        .size(26.dp)
                                        .clip(CircleShape)
                                        .background(palette.primaryAccent)
                                        .clickable { vm.toggleLiveStageTrackPause(room) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = if (room.nowPlayingPaused) Icons.Default.PlayArrow else Icons.Default.Pause,
                                        contentDescription = "Toggle Music",
                                        tint = Color.Black,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                                Spacer(Modifier.width(4.dp))
                                Box(
                                    modifier = Modifier
                                        .size(26.dp)
                                        .clip(CircleShape)
                                        .background(Color(0xFF27272A))
                                        .clickable { vm.setLiveStageTrack(room, null) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Default.Close, contentDescription = "Stop Music", tint = Color.White, modifier = Modifier.size(14.dp))
                                }
                            } else {
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(if (stageAudioSyncEnabled) palette.primaryAccent else Color(0xFF27272A))
                                        .clickable {
                                            stageAudioSyncEnabled = !stageAudioSyncEnabled
                                            if (!stageAudioSyncEnabled) com.kamweflex.app.KamweflexPlaybackBus.pausePlayback()
                                        }
                                        .padding(horizontal = 8.dp, vertical = 4.dp)
                                ) {
                                    Text(
                                        text = if (stageAudioSyncEnabled) "Audio ON" else "Muted",
                                        color = if (stageAudioSyncEnabled) Color.Black else Color.White,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 9.sp
                                    )
                                }
                            }
                        }
                    }

                    // Compact On-Stage Count Pill when Co-Hosts are active in Layer 1 Stage Boxes
                    if (onStageGuests.isNotEmpty()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(Color(0xA6000000))
                                .clickable { showStageBoardSheet = true }
                                .padding(horizontal = 10.dp, vertical = 4.dp)
                        ) {
                            Icon(Icons.Default.Group, null, tint = palette.primaryAccent, modifier = Modifier.size(12.dp))
                            Text(
                                text = "${1 + onStageGuests.size} On Stage · Tap any box to Gift or Cheer",
                                color = Color.White,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }

                    // Row 4: Live Winner-Takes-Gift Music Challenge Card
                    if (activeChallenge != null) {
                        var battleNowMs by remember(activeChallenge.id) { mutableStateOf(System.currentTimeMillis()) }
                        var battleAutoAwarded by remember(activeChallenge.id) { mutableStateOf(false) }
                        val battleSecondsLeft = if (activeChallenge.endsAtMs > 0L) {
                            ((activeChallenge.endsAtMs - battleNowMs).coerceAtLeast(0L) / 1000L).toInt()
                        } else 0
                        LaunchedEffect(activeChallenge.id, activeChallenge.endsAtMs, activeChallenge.contestantVotes, room.id, currentUid) {
                            while (activeChallenge.endsAtMs > 0L && System.currentTimeMillis() < activeChallenge.endsAtMs) {
                                battleNowMs = System.currentTimeMillis()
                                kotlinx.coroutines.delay(1000L)
                            }
                            battleNowMs = System.currentTimeMillis()
                            val canAwardBattle = currentUid == room.artistId || currentProfile?.isPrivilegedAdmin == true
                            if (!battleAutoAwarded && canAwardBattle && activeChallenge.endsAtMs > 0L &&
                                System.currentTimeMillis() >= activeChallenge.endsAtMs
                            ) {
                                val winnerIndex = activeChallenge.contestantUids.indices.maxByOrNull { idx ->
                                    activeChallenge.contestantVotes[activeChallenge.contestantUids[idx]] ?: 0
                                }
                                val winnerUid = winnerIndex?.let { activeChallenge.contestantUids.getOrNull(it) }.orEmpty()
                                val winnerName = winnerIndex?.let { activeChallenge.contestantNames.getOrNull(it) }.orEmpty()
                                if (winnerUid.isNotBlank()) {
                                    battleAutoAwarded = true
                                    vm.awardChallengeWinner(room, activeChallenge, winnerUid, winnerName)
                                }
                            }
                        }
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color(0xCC181308))
                                .border(1.dp, palette.secondaryAccent.copy(alpha = 0.75f), RoundedCornerShape(12.dp))
                                .padding(horizontal = 9.dp, vertical = 6.dp),
                            verticalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                    Icon(Icons.Default.EmojiEvents, null, tint = palette.secondaryAccent, modifier = Modifier.size(14.dp))
                                    Spacer(Modifier.width(5.dp))
                                    Text(
                                        text = "${activeChallenge.category}: ${activeChallenge.title}",
                                        color = Color.White,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 11.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(palette.secondaryAccent)
                                        .clickable { showChallengeModal = true }
                                        .padding(horizontal = 7.dp, vertical = 2.dp)
                                ) {
                                    Text(
                                        text = "${activeChallenge.giftEmoji} ${activeChallenge.prizeCoins.toInt()} KM · ${battleSecondsLeft / 60}:${(battleSecondsLeft % 60).toString().padStart(2, '0')}",
                                        color = Color.Black,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 9.sp
                                    )
                                }
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                activeChallenge.contestantUids.forEachIndexed { idx, cUid ->
                                    val cName = activeChallenge.contestantNames.getOrNull(idx) ?: "Challenger"
                                    val votes = activeChallenge.contestantVotes[cUid] ?: 0
                                    val likes = activeChallenge.contestantLikes[cUid] ?: 0
                                    val isLocalContestant = cUid == currentUid
                                    val isHostContestant = cUid == room.artistId
                                    val guestContestant = onStageGuests.firstOrNull { it.uid == cUid }
                                    val cameraEnabled = room.mode != "audio" &&
                                        (isHostContestant || guestContestant?.cameraEnabled == true)
                                    val battleLkTrack = if (isLocalContestant) liveKitLocalVideoTrack else liveKitRemoteVideoTracks[cUid]
                                    val battleRtcTrack = if (isLocalContestant) rtcLocalVideoTrack else rtcRemoteVideoTracks[cUid]
                                    Column(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(Color(0x99262626))
                                            .padding(horizontal = 6.dp, vertical = 4.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(82.dp)
                                                .clip(RoundedCornerShape(7.dp))
                                                .background(Color(0xFF101713)),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            if (cameraEnabled && battleLkTrack != null && liveKitRoom != null) {
                                                KamweflexLiveKitVideoSurface(
                                                    room = liveKitRoom,
                                                    videoTrack = battleLkTrack,
                                                    mirror = false,
                                                    useTextureOverlay = true,
                                                    wideFit = false,
                                                    modifier = Modifier.fillMaxSize()
                                                )
                                            } else if (cameraEnabled && battleRtcTrack != null && rtcEglContext != null) {
                                                KamweflexWebRtcVideoSurface(
                                                    videoTrack = battleRtcTrack,
                                                    eglContext = rtcEglContext,
                                                    mirror = false,
                                                    useTextureOverlay = true,
                                                    wideFit = false,
                                                    modifier = Modifier.fillMaxSize()
                                                )
                                            } else {
                                                Text(
                                                    text = if (cameraEnabled) "Waiting for live video" else "Camera off",
                                                    color = Color.LightGray,
                                                    fontSize = 8.sp,
                                                    fontWeight = FontWeight.SemiBold
                                                )
                                            }
                                        }
                                        Text(
                                            text = cName,
                                            color = Color.White,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 10.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(3.dp)
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .clip(RoundedCornerShape(50))
                                                    .background(palette.primaryAccent.copy(alpha = 0.18f))
                                                    .clickable { vm.voteInLiveChallenge(room.id, activeChallenge.id, cUid) }
                                                    .padding(horizontal = 3.dp, vertical = 4.dp),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Text("✋ $votes", color = palette.primaryAccent, fontSize = 8.sp, fontWeight = FontWeight.Bold)
                                            }
                                            Box(
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .clip(RoundedCornerShape(50))
                                                    .background(Color(0x3322C55E))
                                                    .clickable { vm.likeLiveContestant(room.id, activeChallenge.id, cUid) }
                                                    .padding(horizontal = 3.dp, vertical = 4.dp),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Text("♥ $likes", color = Color(0xFF86EFAC), fontSize = 8.sp, fontWeight = FontWeight.Bold)
                                            }
                                            Box(
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .clip(RoundedCornerShape(50))
                                                    .background(Color(0x33FFFFFF))
                                                    .clickable { vm.toggleFollowArtist(cUid, cName) }
                                                    .padding(horizontal = 3.dp, vertical = 4.dp),
                                                contentAlignment = Alignment.Center
                                            ) {
                                                Text(
                                                    if (followedIds.contains(cUid)) "Following" else "Follow",
                                                    color = Color.White,
                                                    fontSize = 7.sp,
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Pinned Comment Banner
                    if (room.pinnedCommentText.isNotBlank()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color(0xB318181B))
                                .border(1.dp, palette.primaryAccent.copy(alpha = 0.5f), RoundedCornerShape(10.dp))
                                .clickable { if (isHostOrAdmin) vm.pinLiveComment(room, null) }
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        ) {
                            Icon(Icons.Default.PushPin, null, tint = palette.primaryAccent, modifier = Modifier.size(12.dp))
                            Spacer(Modifier.width(5.dp))
                            Text(
                                text = "${room.pinnedCommentAuthor.ifBlank { room.artistName }}: ${room.pinnedCommentText}",
                                color = Color.White,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }

                    // Gift celebration: briefly prominent, then compact and self-dismisses.
                    AnimatedVisibility(
                        visible = visibleGiftCelebration != null,
                        enter = fadeIn(tween(180)),
                        exit = fadeOut(tween(320))
                    ) {
                        val celebration = visibleGiftCelebration
                        if (celebration != null) {
                            val giftScale by animateFloatAsState(
                                targetValue = if (giftCelebrationCompact) 0.72f else 1.35f,
                                animationSpec = tween(durationMillis = 520),
                                label = "giftCelebrationScale"
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .scale(giftScale)
                                    .clip(RoundedCornerShape(if (giftCelebrationCompact) 50 else 22))
                                    .background(
                                        Brush.horizontalGradient(
                                            listOf(palette.secondaryAccent.copy(alpha = 0.96f), Color(0xFFF59E0B))
                                        )
                                    )
                                    .border(1.dp, Color.White.copy(alpha = 0.35f), RoundedCornerShape(if (giftCelebrationCompact) 50 else 22))
                                    .padding(
                                        horizontal = if (giftCelebrationCompact) 10.dp else 18.dp,
                                        vertical = if (giftCelebrationCompact) 4.dp else 12.dp
                                    )
                            ) {
                                Text(
                                    celebration.giftIcon.ifBlank { "🎁" },
                                    fontSize = if (giftCelebrationCompact) 14.sp else 42.sp
                                )
                                Spacer(Modifier.width(if (giftCelebrationCompact) 5.dp else 10.dp))
                                Column {
                                    if (!giftCelebrationCompact) {
                                        Text(
                                            "GIFT RECEIVED",
                                            color = Color(0xFF422006),
                                            fontWeight = FontWeight.Black,
                                            fontSize = 9.sp
                                        )
                                    }
                                    Text(
                                        text = "${celebration.userName} · ${celebration.text}",
                                        color = Color.Black,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = if (giftCelebrationCompact) 10.sp else 12.sp,
                                        maxLines = if (giftCelebrationCompact) 1 else 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                    }
                }

                // LAYER 3: BOTTOM SAFE-ZONE OVERLAY (Self Controls + Comments + Compact Right Rail + Chat Input)
                Column(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .navigationBarsPadding()
                        .imePadding()
                        .verticalScroll(liveBottomScrollState)
                        .padding(start = 10.dp, end = 10.dp, bottom = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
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
                                text = "${room.artistName} invited you ON BOARD Live Stage!",
                                color = Color.Black,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 11.sp,
                                modifier = Modifier.weight(1f)
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(Color.Black)
                                        .clickable {
                                            mediaPermissions.requestPermissions()
                                            vm.acceptStageInvite(room.id, currentUid)
                                        }
                                        .padding(horizontal = 10.dp, vertical = 4.dp)
                                ) {
                                    Text("Join Cam/Mic", color = palette.primaryAccent, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                                }
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(Color(0x33000000))
                                        .clickable { vm.leaveStageSeat(room.id, currentUid) }
                                        .padding(horizontal = 8.dp, vertical = 4.dp)
                                ) {
                                    Text("Decline", color = Color.Black, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.Bottom
                    ) {
                        // Left Column: Self Media Controls (for Host / On-Stage Guest) + Compact Live Chat Feed
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .padding(end = 8.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            if (isOnStageLocal) {
                                val camOn = if (isHost) room.mode != "audio" else (myGuest?.cameraEnabled == true)
                                val micOn = if (isHost) room.hasAudio else (myGuest?.micMuted == false)
                                Row(
                                    modifier = Modifier
                                        .horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    StageQuickControlIconButton(
                                        icon = if (micOn) Icons.Default.Mic else Icons.Default.MicOff,
                                        label = if (micOn) "Microphone on" else "Microphone muted",
                                        active = micOn,
                                        activeColor = palette.primaryAccent
                                    ) {
                                        if (!mediaPermissions.hasAudio) {
                                            mediaPermissions.requestPermissions()
                                        } else if (isHost) {
                                            vm.toggleHostMicMute(room)
                                        } else {
                                            vm.toggleGuestCamOrMic(room.id, currentUid, micMuted = micOn)
                                        }
                                    }
                                    StageQuickControlIconButton(
                                        icon = if (camOn) Icons.Default.Videocam else Icons.Default.VideocamOff,
                                        label = if (camOn) "Camera on" else "Camera off",
                                        active = camOn,
                                        activeColor = palette.primaryAccent
                                    ) {
                                        if (!mediaPermissions.hasCamera) {
                                            mediaPermissions.requestPermissions()
                                        } else if (isHost) {
                                            vm.toggleHostVideoCamera(room)
                                        } else {
                                            vm.toggleGuestCamOrMic(room.id, currentUid, cameraEnabled = !camOn)
                                        }
                                    }
                                    if (camOn) {
                                        StageQuickControlIconButton(
                                            icon = Icons.Default.Cameraswitch,
                                            label = "Flip camera",
                                            active = true,
                                            activeColor = Color.White
                                        ) {
                                            if (isHost) vm.toggleHostCameraFacing(room)
                                            else vm.toggleGuestCameraFacing()
                                        }
                                        StageQuickControlPill(
                                            icon = Icons.Default.AspectRatio,
                                            label = if (wideFramingEnabled) "Wide 3:4" else "Fill",
                                            active = wideFramingEnabled,
                                            activeColor = palette.primaryAccent
                                        ) {
                                            wideFramingEnabled = !wideFramingEnabled
                                        }
                                        StageQuickControlIconButton(
                                            icon = Icons.Default.Tune,
                                            label = "Camera framing and looks",
                                            active = showCameraToolsModal,
                                            activeColor = palette.secondaryAccent
                                        ) {
                                            showCameraToolsModal = true
                                        }
                                    }
                                    if (!isHost) {
                                        StageQuickControlPill(
                                            icon = Icons.Default.Close,
                                            label = "Step Down",
                                            active = false,
                                            activeColor = palette.danger
                                        ) {
                                            vm.leaveStageSeat(room.id, currentUid)
                                        }
                                    }
                                }
                            }

                            LazyColumn(
                                state = commentsListState,
                                verticalArrangement = Arrangement.spacedBy(5.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp, max = if (commentInputFocused) 88.dp else if (compactLiveLayout) 112.dp else 152.dp)
                            ) {
                                if (comments.isEmpty()) {
                                    item {
                                        Text(
                                            text = "Tap ❤️ for hearts, request a song, or join stage with ${room.artistName}!",
                                            color = Color.White,
                                            fontSize = 11.sp,
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(Color(0x88000000))
                                                .padding(horizontal = 8.dp, vertical = 5.dp)
                                        )
                                    }
                                } else {
                                    items(if (commentInputFocused) comments.takeLast(5) else comments, key = { it.id }) { msg ->
                                        val isGift = msg.type == "gift"
                                        val isSystem = msg.type == "system"
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(10.dp))
                                                .background(
                                                    when {
                                                        isGift -> palette.secondaryAccent.copy(alpha = 0.25f)
                                                        isSystem -> palette.primaryAccent.copy(alpha = 0.22f)
                                                        else -> Color(0x88000000)
                                                    }
                                                )
                                                .clickable {
                                                    if (isHostOrAdmin && !isSystem) {
                                                        vm.pinLiveComment(room, msg)
                                                    }
                                                }
                                                .padding(horizontal = 8.dp, vertical = 4.dp)
                                        ) {
                                            if (isGift && msg.giftIcon.isNotBlank()) {
                                                Text(msg.giftIcon, fontSize = 13.sp)
                                                Spacer(Modifier.width(4.dp))
                                            }
                                            Text(
                                                text = if (isSystem) msg.text else "${msg.userName}: ${msg.text}",
                                                color = when {
                                                    isGift -> palette.secondaryAccent
                                                    isSystem -> palette.primaryAccent
                                                    else -> Color.White
                                                },
                                                fontWeight = if (isGift || isSystem) FontWeight.Bold else FontWeight.Normal,
                                                fontSize = 11.sp
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        // Right TikTok Compact Vertical Action Rail (Sized cleanly so nothing overlaps Top HUD)
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(if (compactLiveLayout) 4.dp else 7.dp),
                            modifier = Modifier.width(if (compactLiveLayout) 42.dp else 50.dp)
                        ) {
                            LiveRailActionButton(
                                icon = Icons.Default.Favorite,
                                label = formatCompactCount(displayLikes),
                                iconTint = Color(0xFFFF2D55),
                                containerColor = Color(0x99000000)
                            ) { triggerHeartBurst(room, null) }

                            LiveRailActionButton(
                                icon = Icons.Default.CardGiftcard,
                                label = "Gift",
                                iconTint = Color.Black,
                                containerColor = palette.secondaryAccent,
                                labelColor = palette.secondaryAccent
                            ) { openGiftSheetFor(room.artistId, room.artistName) }

                            LiveRailActionButton(
                                icon = Icons.Default.Group,
                                label = "Board ${onStageGuests.size}",
                                iconTint = if (isHostOrAdmin && pendingRequests.isNotEmpty()) Color.Black else Color.White,
                                containerColor = if (isHostOrAdmin && pendingRequests.isNotEmpty()) palette.primaryAccent else Color(0x99000000),
                                labelColor = if (pendingRequests.isNotEmpty()) palette.primaryAccent else Color.White
                            ) { showStageBoardSheet = true }

                            LiveRailActionButton(
                                icon = Icons.Default.EmojiEvents,
                                label = if (activeChallenge != null) "Battle!" else "Battle",
                                iconTint = if (activeChallenge != null) Color.Black else palette.secondaryAccent,
                                containerColor = if (activeChallenge != null) palette.secondaryAccent else Color(0x99000000),
                                labelColor = palette.secondaryAccent
                            ) { showChallengeModal = true }

                            LiveRailActionButton(
                                icon = Icons.Default.MusicNote,
                                label = if (songRequests.any { it.status == "pending" }) "Deck (${songRequests.count { it.status == "pending" }})" else "Music",
                                iconTint = palette.primaryAccent,
                                containerColor = Color(0x99000000)
                            ) { showMusicDeckModal = true }

                            LiveRailActionButton(
                                icon = Icons.Default.MoreHoriz,
                                label = "More",
                                iconTint = Color.White,
                                containerColor = Color(0x99000000)
                            ) { showMoreActionsModal = true }
                        }
                    }

                    // Quick TikTok Live Reaction Bar
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        listOf("🔥 Fire!", "❤️ Love this", "👏 Bravo!", "🎵 Pull Up", "🙌 Encore!").forEach { reaction ->
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(Color(0x99141414))
                                    .border(1.dp, Color(0x33FFFFFF), RoundedCornerShape(50))
                                    .clickable {
                                        if (vm.currentUser.value == null) {
                                            vm.openAuthModal(true)
                                        } else {
                                            scope.launch { vm.repository.sendLiveComment(room, reaction) }
                                        }
                                    }
                                    .padding(horizontal = 10.dp, vertical = 4.dp)
                            ) {
                                Text(reaction, color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    // Bottom Sleek Comment Pill Bar
                    val submitComment: () -> Unit = submit@{
                        val txt = commentDraft.trim()
                        if (txt.isEmpty()) return@submit
                        if (vm.currentUser.value == null) {
                            vm.openAuthModal(true)
                            return@submit
                        }

                        // Clear the composer immediately and send in the background so the
                        // send button never blocks on a spinner while the network responds.
                        commentDraft = ""
                        scope.launch {
                            val res = vm.repository.sendLiveComment(room, txt)
                            if (res.isFailure) {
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
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(50))
                            .background(Color(0xBF0E0E0E))
                            .border(1.dp, Color(0x3DFFFFFF), RoundedCornerShape(50))
                            .padding(start = 10.dp, end = 6.dp, top = 2.dp, bottom = 2.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedTextField(
                            value = commentDraft,
                            onValueChange = { commentDraft = it },
                            placeholder = { Text("Say something...", color = Color(0xFF9CA3AF), fontSize = 12.sp) },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                            keyboardActions = KeyboardActions(onSend = { submitComment() }),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedTextColor = Color.White,
                                unfocusedTextColor = Color.White,
                                focusedBorderColor = Color.Transparent,
                                unfocusedBorderColor = Color.Transparent
                            ),
                            modifier = Modifier.weight(1f).widthIn(min = 84.dp).heightIn(min = if (compactLiveLayout) 44.dp else 52.dp).onFocusChanged { commentInputFocused = it.isFocused }
                        )
                        if (!isHost && myGuest == null) {
                            IconButton(
                                onClick = {
                                    if (!mediaPermissions.hasCamera || !mediaPermissions.hasAudio) {
                                        mediaPermissions.requestPermissions()
                                        return@IconButton
                                    }
                                    vm.requestToJoinStage(room.id)
                                },
                                modifier = Modifier.size(36.dp)
                            ) {
                                Icon(Icons.Default.PersonAdd, contentDescription = "Join Stage", tint = palette.primaryAccent, modifier = Modifier.size(18.dp))
                            }
                        }
                        IconButton(
                            onClick = { openGiftSheetFor(room.artistId, room.artistName) },
                            modifier = Modifier.size(36.dp)
                        ) {
                            Icon(Icons.Default.CardGiftcard, contentDescription = "Gift", tint = palette.secondaryAccent, modifier = Modifier.size(18.dp))
                        }
                        IconButton(
                            onClick = { submitComment() },
                            enabled = commentDraft.isNotBlank(),
                            modifier = Modifier
                                .size(42.dp)
                                .clip(CircleShape)
                                .background(
                                    if (commentDraft.isNotBlank()) palette.primaryAccent
                                    else Color(0x33FFFFFF)
                                )
                        ) {
                            Icon(
                                Icons.AutoMirrored.Filled.Send,
                                contentDescription = "Send",
                                tint = if (commentDraft.isNotBlank()) Color.Black else Color.White,
                                modifier = Modifier.size(18.dp)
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
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(16.dp))
                ) {
                    Column(
                        modifier = Modifier
                            .padding(14.dp)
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
                                        .clickable {
                                            if (effectiveTargetUid.isBlank()) {
                                                vm.pushToast("Wait for a participant to gift.", ToastTone.WARNING)
                                                return@clickable
                                            }
                                            vm.sendTwoWayLiveGift(
                                                broadcast = activeRoom,
                                                gift = gift,
                                                recipientUid = effectiveTargetUid,
                                                recipientName = effectiveTargetName
                                            ) { ok ->
                                                if (ok) showGiftDrawer = false
                                            }
                                        }
                                        .padding(horizontal = 5.dp, vertical = 7.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Text(gift.iconEmoji, fontSize = 18.sp)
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
            val myGuest = guests.firstOrNull { it.uid == currentUid }
            val availableWatchers = viewers.filter { v ->
                v.uid != activeRoom.artistId && guests.none { it.uid == v.uid && (it.status == "on_stage" || it.status == "invited") }
            }

            Dialog(onDismissRequest = { showStageBoardSheet = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(16.dp))
                ) {
                    Column(
                        modifier = Modifier
                            .padding(14.dp)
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
                                        IconButton(onClick = {
                                            if (g.uid == currentUid && !g.cameraEnabled && !mediaPermissions.hasCamera) {
                                                mediaPermissions.requestPermissions()
                                            } else {
                                                vm.toggleGuestCamOrMic(activeRoom.id, g.uid, cameraEnabled = !g.cameraEnabled)
                                            }
                                        }) {
                                            Icon(if (g.cameraEnabled) Icons.Default.Videocam else Icons.Default.VideocamOff, null, tint = if (g.cameraEnabled) palette.primaryAccent else palette.textMuted, modifier = Modifier.size(18.dp))
                                        }
                                        IconButton(onClick = { vm.toggleGuestCamOrMic(activeRoom.id, g.uid, micMuted = !g.micMuted) }) {
                                            Icon(if (g.micMuted) Icons.Default.MicOff else Icons.Default.Mic, null, tint = if (g.micMuted) palette.danger else palette.primaryAccent, modifier = Modifier.size(18.dp))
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
                                            vm.inviteOrApproveStageGuest(activeRoom, req.uid, req.displayName, req.avatarUrl, req.role, putDirectlyOnStage = true)
                                        },
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                        modifier = Modifier.height(30.dp)
                                    ) {
                                        Text("Put On Stage", fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                                    }
                                }
                            }
                        }

                        if (isHostOrAdmin) {
                            Text("Invite Viewers On Stage", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                            if (availableWatchers.isEmpty()) {
                                Text("Audience members watching this room appear here for one-tap stage invites.", color = palette.textMuted, fontSize = 11.sp)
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
                                            Text("+ Stage", fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // 3. MUSIC CHALLENGE DIALOG (Pick 2–4 Challengers + Gift Prize, Vote & Crown Winner)
        if (showChallengeModal) {
            val isHostOrAdmin = currentUid.isNotBlank() &&
                (currentUid == activeRoom.artistId || currentProfile?.isPrivilegedAdmin == true)
            val currentChallenge = challenges.firstOrNull { it.id == activeRoom.activeChallengeId && it.status == "active" }
                ?: challenges.firstOrNull { it.status == "active" }
            val candidatePeople = remember(activeRoom, guests, viewers) {
                buildList<Pair<String, String>> {
                    guests.filter { it.status == "on_stage" }.forEach { g -> add(g.uid to "${g.displayName} (On Stage)") }
                    viewers.filter { it.uid != activeRoom.artistId }.forEach { v ->
                        if (none { it.first == v.uid }) add(v.uid to v.displayName)
                    }
                    if (activeRoom.artistId.isNotBlank() && none { it.first == activeRoom.artistId }) {
                        add(activeRoom.artistId to "${activeRoom.artistName} (Host)")
                    }
                }
            }
            val prizeGift = giftCatalog.firstOrNull { it.id == selectedPrizeGiftId } ?: giftCatalog.firstOrNull()

            Dialog(onDismissRequest = { if (!chalSubmitting) showChallengeModal = false }) {
                Surface(
                    color = palette.surface,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(16.dp))
                ) {
                    Column(
                        modifier = Modifier
                            .padding(14.dp)
                            .heightIn(max = 520.dp)
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Music Challenge Battle", color = palette.secondaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                            IconButton(onClick = { showChallengeModal = false }, modifier = Modifier.size(28.dp)) {
                                Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
                            }
                        }

                        if (currentChallenge != null) {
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
                                    text = "Prize: ${currentChallenge.giftEmoji} ${currentChallenge.giftName} (${currentChallenge.prizeCoins.toInt()} KM Coins)",
                                    color = palette.secondaryAccent,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.sp
                                )
                                currentChallenge.contestantUids.forEachIndexed { idx, cUid ->
                                    val cName = currentChallenge.contestantNames.getOrNull(idx) ?: "Challenger"
                                    val votes = currentChallenge.contestantVotes[cUid] ?: 0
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
                                            Text("$votes hands raised", color = palette.primaryAccent, fontSize = 11.sp)
                                        }
                                        OutlinedButton(
                                            onClick = { vm.voteInLiveChallenge(activeRoom.id, currentChallenge.id, cUid) },
                                            contentPadding = PaddingValues(horizontal = 8.dp),
                                            modifier = Modifier.height(30.dp)
                                        ) {
                                            Text("Raise Hand", color = palette.primaryAccent, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                        }
                                        if (isHostOrAdmin) {
                                            Spacer(Modifier.width(4.dp))
                                            Button(
                                                onClick = {
                                                    vm.awardChallengeWinner(activeRoom, currentChallenge, cUid, cName) { ok ->
                                                        if (ok) showChallengeModal = false
                                                    }
                                                },
                                                colors = ButtonDefaults.buttonColors(containerColor = palette.secondaryAccent, contentColor = Color.Black),
                                                contentPadding = PaddingValues(horizontal = 8.dp),
                                                modifier = Modifier.height(30.dp)
                                            ) {
                                                Text("🏆 Crown", fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                                            }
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
                                            .background(if (selected) palette.primaryAccent else palette.surfaceElevated)
                                            .clickable { chalCategory = cat }
                                            .padding(horizontal = 10.dp, vertical = 5.dp)
                                    ) {
                                        Text(cat, color = if (selected) Color.Black else palette.textPrimary, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                            Text("Pick 2 to 4 Contestants (${selectedContestantUids.size}/4)", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            if (candidatePeople.size < 2) {
                                Text(
                                    text = "Bring 2 or 3 co-hosts/fans on board or wait for viewers to join so you can pair them in a battle!",
                                    color = Color(0xFFFFB020),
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
                                                else if (selectedContestantUids.size < 4) selectedContestantUids.add(uid)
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

                            Button(
                                enabled = !chalSubmitting && selectedContestantUids.size in 2..4 && prizeGift != null,
                                onClick = {
                                    val chosenGift = prizeGift ?: return@Button
                                    val pairs = selectedContestantUids.mapNotNull { uid ->
                                        val cleanLabel = candidatePeople.firstOrNull { it.first == uid }?.second
                                            ?.replace(" (On Stage)", "")
                                            ?.replace(" (Host)", "")
                                        cleanLabel?.let { uid to it }
                                    }
                                    chalSubmitting = true
                                    vm.createLiveMusicChallenge(activeRoom, chalTitle, chalCategory, pairs, chosenGift, chalDurationSeconds) { ok ->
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
                                    text = if (chalSubmitting) "Launching..." else "Start Challenge (${selectedContestantUids.size} Challengers)",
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
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(16.dp))
                ) {
                    Column(
                        modifier = Modifier
                            .padding(14.dp)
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
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, palette.border, RoundedCornerShape(16.dp))
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Watching Now (${viewers.size})", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                            IconButton(onClick = { showViewersSheet = false }, modifier = Modifier.size(28.dp)) {
                                Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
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
                            mediaPermissions.requestPermissions()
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
                            if (tab == "Recent Lives") {
                                userExitedStage = true
                                vm.leaveLiveBroadcastRoom()
                            } else if (tab == "For You" || tab == "Following" || tab == "Popular" || tab == "Video" || tab == "Audio") {
                                userExitedStage = true
                                vm.leaveLiveBroadcastRoom()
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

    if (showGoLiveModal) {
        Dialog(onDismissRequest = { showGoLiveModal = false; goLiveSubmitting = false }) {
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
                        Text("Start Portrait Music Live", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp)
                        IconButton(onClick = { showGoLiveModal = false; goLiveSubmitting = false }, modifier = Modifier.size(28.dp)) {
                            Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
                        }
                    }

                    if (goLiveMode == "video") {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .aspectRatio(3f / 4f)
                                .clip(RoundedCornerShape(16.dp))
                                .background(Color.Black)
                                .border(1.5.dp, palette.primaryAccent.copy(alpha = 0.45f), RoundedCornerShape(16.dp))
                        ) {
                            KamweflexPortraitCameraPreview(
                                useFrontCamera = goLiveFacing == "front",
                                enabled = !goLiveSubmitting && goLiveMode == "video",
                                hasCameraPermission = mediaPermissions.hasCamera,
                                onRequestPermission = mediaPermissions.requestPermissions,
                                wideFit = preLiveWideFit,
                                zoomMultiplier = preLiveZoomMultiplier,
                                mirrorPreview = false,
                                modifier = Modifier.fillMaxSize()
                            )
                            Row(
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .padding(8.dp),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(if (preLiveWideFit) palette.primaryAccent else Color(0xB8000000))
                                        .clickable {
                                            preLiveWideFit = !preLiveWideFit
                                            wideFramingEnabled = preLiveWideFit
                                        }
                                        .padding(horizontal = 9.dp, vertical = 5.dp)
                                ) {
                                    Text(
                                        text = if (preLiveWideFit) "Wide 3:4" else "Fill",
                                        color = if (preLiveWideFit) Color.Black else Color.White,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 10.sp
                                    )
                                }
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(Color(0xB8000000))
                                        .clickable {
                                            goLiveFacing = if (goLiveFacing == "front") "back" else "front"
                                        }
                                        .padding(horizontal = 9.dp, vertical = 5.dp)
                                ) {
                                    Text(
                                        text = if (goLiveFacing == "front") "Front" else "Back",
                                        color = Color.White,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 10.sp
                                    )
                                }
                            }
                            Row(
                                modifier = Modifier
                                    .align(Alignment.BottomCenter)
                                    .fillMaxWidth()
                                    .background(Color(0x9E000000))
                                    .padding(horizontal = 10.dp, vertical = 6.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Wide Selfie View · Head, shoulders & background",
                                    color = Color.White,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f)
                                )
                                Text(
                                    text = if (preLiveZoomMultiplier <= 0.85f) "0.75x" else "1.0x",
                                    color = palette.secondaryAccent,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    modifier = Modifier
                                        .clickable {
                                            preLiveZoomMultiplier = if (preLiveZoomMultiplier <= 0.85f) 1.0f else 0.75f
                                        }
                                        .padding(start = 8.dp)
                                )
                            }
                        }
                    }

                    Text("Or Start a New Live", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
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
                            label = { Text("Category") },
                            trailingIcon = {
                                IconButton(onClick = { goLiveCategoryExpanded = !goLiveCategoryExpanded }) {
                                    Icon(Icons.Default.Tune, contentDescription = "Choose live category", tint = palette.primaryAccent)
                                }
                            },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth().clickable { goLiveCategoryExpanded = true }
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
                        TextButton(onClick = { showGoLiveModal = false; goLiveSubmitting = false }) {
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
                                wideFramingEnabled = preLiveWideFit
                                goLiveSubmitting = true
                                userExitedStage = false
                                scope.launch {
                                    // Give CameraX preview a brief window to unbind before LiveKit/WebRTC claims Camera2
                                    delay(180L)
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
                                    wideFramingEnabled = preLiveWideFit
                                    goLiveSubmitting = true
                                    userExitedStage = false
                                    scope.launch {
                                        delay(180L)
                                        vm.resumeNativeLiveBroadcast(myRecentShow) { resumed ->
                                            goLiveSubmitting = false
                                            if (resumed) {
                                                showGoLiveModal = false
                                                categoryTab = "For You"
                                                userExitedStage = false
                                            }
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
    onClick: () -> Unit
) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            modifier = Modifier
                .size(38.dp)
                .clip(CircleShape)
                .background(containerColor)
                .clickable { onClick() },
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = label, tint = iconTint, modifier = Modifier.size(19.dp))
        }
        Spacer(Modifier.height(2.dp))
        Text(
            text = label,
            color = labelColor,
            fontSize = 9.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun StageQuickControlIconButton(
    icon: ImageVector,
    label: String,
    active: Boolean,
    activeColor: Color,
    onClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .size(38.dp)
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
            modifier = Modifier.size(18.dp)
        )
    }
}

@Composable
private fun StageQuickControlPill(
    icon: ImageVector,
    label: String,
    active: Boolean,
    activeColor: Color,
    onClick: () -> Unit
) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(if (active) activeColor.copy(alpha = 0.22f) else Color(0xAA261212))
            .border(1.dp, if (active) activeColor.copy(alpha = 0.7f) else Color(0xFFEF4444), RoundedCornerShape(50))
            .clickable { onClick() }
            .padding(horizontal = 8.dp, vertical = 4.dp)
    ) {
        Icon(icon, contentDescription = label, tint = if (active) activeColor else Color(0xFFFCA5A5), modifier = Modifier.size(13.dp))
        Spacer(Modifier.width(4.dp))
        Text(label, color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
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

    Column(
        modifier = Modifier
            .fillMaxSize()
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

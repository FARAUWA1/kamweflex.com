package com.kamweflex.app.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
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
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.VerticalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.CardGiftcard
import androidx.compose.material.icons.filled.ChatBubble
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.StopCircle
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import coil.compose.AsyncImage
import com.kamweflex.app.GiftCatalogItem
import com.kamweflex.app.KamweflexFirebase
import com.kamweflex.app.KamweflexRuntimeConfig
import com.kamweflex.app.KamweflexViewModel
import com.kamweflex.app.LiveBroadcastComment
import com.kamweflex.app.LiveBroadcastSession
import com.kamweflex.app.LiveBroadcastViewer
import com.kamweflex.app.OnlinePresenceUser
import com.kamweflex.app.R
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
    val offsetX: Int
)

@Composable
fun LiveTvScreen(
    vm: KamweflexViewModel,
    broadcasts: List<LiveBroadcastSession>,
    selectedBroadcastId: String?,
    comments: List<LiveBroadcastComment>,
    viewers: List<LiveBroadcastViewer>,
    giftCatalog: List<GiftCatalogItem>,
    followedIds: Set<String>,
    currentProfile: UserPublicProfile?
) {
    val palette = LocalKamweflexColors.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val clipboardManager = LocalClipboardManager.current
    val currentUid = currentProfile?.uid.orEmpty()

    var categoryTab by remember { mutableStateOf("For You") }
    var commentDraft by remember { mutableStateOf("") }
    var showGiftDrawer by remember { mutableStateOf(false) }
    var selectedGiftCategory by remember { mutableStateOf("All") }
    var showViewersSheet by remember { mutableStateOf(false) }
    var showReportModal by remember { mutableStateOf(false) }
    var showGoLiveModal by remember { mutableStateOf(false) }
    var reportReason by remember { mutableStateOf("Inappropriate or harmful content") }
    var reportDetails by remember { mutableStateOf("") }
    var userExitedStage by remember { mutableStateOf(false) }
    var localHeartTapCount by remember(selectedBroadcastId) { mutableIntStateOf(0) }
    val heartBursts = remember { mutableStateListOf<FloatingHeartBurst>() }

    // Go Live form state
    var goLiveTitle by remember { mutableStateOf("") }
    var goLiveCategory by remember { mutableStateOf("Music Showcase") }
    var goLiveDesc by remember { mutableStateOf("") }
    var goLiveMode by remember { mutableStateOf("video") }
    var goLiveSubmitting by remember { mutableStateOf(false) }
    var cameraPermissionGranted by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }
    var microphonePermissionGranted by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
    }
    var showCameraPreview by remember { mutableStateOf(false) }
    val cameraMicPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        cameraPermissionGranted = grants[Manifest.permission.CAMERA]
            ?: (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
        microphonePermissionGranted = grants[Manifest.permission.RECORD_AUDIO]
            ?: (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
        showCameraPreview = cameraPermissionGranted && microphonePermissionGranted && goLiveMode == "video"
        if (!showCameraPreview) {
            vm.pushToast("Allow camera and microphone access in Android Settings to use Live Video.", ToastTone.ERROR)
        }
    }

    LaunchedEffect(showGoLiveModal, goLiveMode, cameraPermissionGranted, microphonePermissionGranted) {
        if (showGoLiveModal && goLiveMode == "video") {
            if (cameraPermissionGranted && microphonePermissionGranted) {
                showCameraPreview = true
            } else {
                cameraMicPermissionLauncher.launch(
                    arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
                )
            }
        }
    }

    val visibleBroadcasts = remember(broadcasts, currentUid) {
        broadcasts.filter { room ->
            currentUid.isBlank() || !room.blockedUserIds.contains(currentUid)
        }
    }

    // Automatically open the first active live room when entering Live TV unless the user stepped back to browse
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

        val triggerHeartBurst: (LiveBroadcastSession) -> Unit = { room ->
            localHeartTapCount += 1
            val burstId = System.nanoTime()
            val xShift = ((-36)..36).random()
            heartBursts.add(FloatingHeartBurst(burstId, xShift))
            vm.sendLiveHeartTap(room.id)
            scope.launch {
                delay(900L)
                heartBursts.removeAll { it.id == burstId }
            }
        }

        VerticalPager(
            state = pagerState,
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFF050505))
        ) { pageIdx ->
            val room = pagerRooms[pageIdx]
            val commentsListState = rememberLazyListState()
            LaunchedEffect(comments.size, room.id) {
                if (room.id == activeRoom.id && comments.isNotEmpty()) {
                    runCatching { commentsListState.animateScrollToItem(comments.lastIndex) }
                }
            }
            val isFollowed = followedIds.contains(room.artistId)
            val isHostOrAdmin = currentUid.isNotBlank() &&
                (currentUid == room.artistId || currentProfile?.isPrivilegedAdmin == true)
            val displayLikes = room.totalLikes.toLong() + if (room.id == activeRoom.id) localHeartTapCount.toLong() else 0L
            val displayViewers = maxOf(room.viewerCount, if (room.id == activeRoom.id) viewers.size else 0)
            val latestGift = remember(comments) {
                comments.lastOrNull { it.type == "gift" }
            }
            val shareLiveUrl = remember(room.id) {
                "${KamweflexRuntimeConfig.apiBaseUrl.trimEnd('/')}/?broadcast=${room.id}"
            }

            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xFF050505))
                    .pointerInput(room.id) {
                        detectTapGestures(
                            onDoubleTap = { triggerHeartBurst(room) },
                            onTap = { triggerHeartBurst(room) }
                        )
                    }
            ) {
                // Full-bleed Portrait Stage Backdrop
                if (room.thumbnailUrl.isNotBlank()) {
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
                            .size(160.dp)
                            .align(Alignment.Center)
                            .alpha(0.35f)
                    )
                }

                // Atmospheric TikTok Stage Gradient Overlay
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(
                                    Color(0xB3000000),
                                    Color(0x28000000),
                                    Color(0x66000000),
                                    Color(0xEC000000)
                                )
                            )
                        )
                )

                // Center Creator Stage Identity
                Column(
                    modifier = Modifier
                        .align(Alignment.Center)
                        .padding(horizontal = 24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Box(
                        modifier = Modifier
                            .size(92.dp)
                            .clip(CircleShape)
                            .border(2.5.dp, palette.danger, CircleShape)
                            .background(Color(0xFF1A1A1A)),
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
                            Icon(Icons.Default.LiveTv, null, tint = palette.primaryAccent, modifier = Modifier.size(38.dp))
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = room.title,
                        color = Color.White,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 18.sp,
                        maxLines = 2
                    )
                    Text(
                        text = "${room.category.ifBlank { room.genre }} · Tap for hearts · Swipe up/down",
                        color = Color(0xFFD0D0D0),
                        fontSize = 11.sp
                    )
                }

                // Keep the host's local camera visible on the live stage after the studio dialog closes.
                if (
                    room.artistId == currentUid &&
                    room.mode != "audio" &&
                    showCameraPreview &&
                    cameraPermissionGranted &&
                    microphonePermissionGranted
                ) {
                    NativeLiveCameraPreview(
                        modifier = Modifier.fillMaxSize(),
                        useFrontCamera = true
                    )
                }

                // Floating Heart Bursts
                Box(
                    modifier = Modifier
                        .align(Alignment.CenterEnd)
                        .padding(end = 28.dp, bottom = 80.dp)
                ) {
                    heartBursts.forEach { burst ->
                        FloatingHeartAnimatedBadge(burst.offsetX)
                    }
                }

                // Top TikTok Creator Pill + Viewer Pill + End Live / Back
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .displayCutoutPadding()
                        .padding(horizontal = 12.dp, vertical = 10.dp)
                ) {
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
                                .background(Color(0x99000000))
                                .padding(start = 5.dp, end = 8.dp, top = 4.dp, bottom = 4.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(CircleShape)
                                    .background(Color(0xFF282828))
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
                                    Icon(Icons.Default.LiveTv, null, tint = palette.primaryAccent, modifier = Modifier.size(18.dp))
                                }
                            }
                            Spacer(Modifier.width(7.dp))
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
                                        Icon(Icons.Default.Verified, null, tint = palette.primaryAccent, modifier = Modifier.size(12.dp))
                                    }
                                }
                                Text(
                                    text = "${formatCompactCount(displayLikes)} hearts · ${room.totalGiftsCoins.toInt()} KM gifts",
                                    color = palette.secondaryAccent,
                                    fontSize = 10.sp,
                                    maxLines = 1
                                )
                            }
                            if (currentUid != room.artistId) {
                                Spacer(Modifier.width(8.dp))
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(if (isFollowed) Color(0xFF333333) else palette.danger)
                                        .clickable {
                                            if (vm.currentUser.value == null) {
                                                vm.openAuthModal(true)
                                            } else {
                                                scope.launch {
                                                    vm.repository.toggleFollowArtist(room.artistId, room.artistName)
                                                }
                                            }
                                        }
                                        .padding(horizontal = 10.dp, vertical = 4.dp)
                                ) {
                                    Text(
                                        text = if (isFollowed) "Following" else "+ Follow",
                                        color = Color.White,
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 10.sp
                                    )
                                }
                            }
                        }

                        Spacer(Modifier.width(6.dp))

                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(palette.danger)
                                    .clickable { showViewersSheet = true }
                                    .padding(horizontal = 8.dp, vertical = 4.dp)
                            ) {
                                Text("LIVE", color = Color.White, fontWeight = FontWeight.ExtraBold, fontSize = 9.sp)
                                Spacer(Modifier.width(5.dp))
                                Icon(Icons.Default.Visibility, null, tint = Color.White, modifier = Modifier.size(12.dp))
                                Spacer(Modifier.width(2.dp))
                                Text(formatCompactCount(displayViewers.toLong()), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 10.sp)
                            }
                            if (isHostOrAdmin) {
                                Spacer(Modifier.width(4.dp))
                                IconButton(
                                    onClick = {
                                        showCameraPreview = false
                                        vm.endNativeLiveBroadcast(room.id)
                                    },
                                    modifier = Modifier
                                        .size(32.dp)
                                        .clip(CircleShape)
                                        .background(palette.danger)
                                ) {
                                    Icon(Icons.Default.StopCircle, contentDescription = "End Live", tint = Color.White, modifier = Modifier.size(18.dp))
                                }
                            }
                            Spacer(Modifier.width(4.dp))
                            IconButton(
                                onClick = {
                                    userExitedStage = true
                                    vm.leaveLiveBroadcastRoom()
                                },
                                modifier = Modifier
                                    .size(32.dp)
                                    .clip(CircleShape)
                                    .background(Color(0x99000000))
                            ) {
                                Icon(Icons.Default.ArrowBack, contentDescription = "Back", tint = Color.White, modifier = Modifier.size(18.dp))
                            }
                        }
                    }

                    if (room.pinnedCommentText.isNotBlank()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .padding(top = 8.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color(0xB318181B))
                                .border(1.dp, palette.primaryAccent.copy(alpha = 0.5f), RoundedCornerShape(10.dp))
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                        ) {
                            Icon(Icons.Default.PushPin, null, tint = palette.primaryAccent, modifier = Modifier.size(13.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = "${room.pinnedCommentAuthor.ifBlank { room.artistName }}: ${room.pinnedCommentText}",
                                color = Color.White,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    AnimatedVisibility(
                        visible = latestGift != null,
                        enter = fadeIn(),
                        exit = fadeOut()
                    ) {
                        if (latestGift != null) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .padding(top = 8.dp)
                                    .clip(RoundedCornerShape(50))
                                    .background(
                                        Brush.horizontalGradient(
                                            listOf(palette.secondaryAccent.copy(alpha = 0.92f), Color(0xFFF59E0B))
                                        )
                                    )
                                    .padding(horizontal = 12.dp, vertical = 5.dp)
                            ) {
                                Text(latestGift.giftIcon.ifBlank { "🎁" }, fontSize = 16.sp)
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    text = "${latestGift.userName} · ${latestGift.text}",
                                    color = Color.Black,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 11.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }

                // Bottom Overlay: Floating Chat + Right TikTok Action Rail + Comment Bar
                Column(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .navigationBarsPadding()
                        .padding(start = 12.dp, end = 12.dp, bottom = 78.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.Bottom
                    ) {
                        // Left Floating Translucent Comments
                        LazyColumn(
                            state = commentsListState,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 70.dp, max = 150.dp)
                        ) {
                            if (comments.isEmpty()) {
                                item {
                                    Text(
                                        text = "Tap the screen for hearts or send a gift & comment to ${room.artistName}!",
                                        color = Color.White,
                                        fontSize = 12.sp,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(Color(0x7A000000))
                                            .padding(horizontal = 10.dp, vertical = 6.dp)
                                    )
                                }
                            } else {
                                items(comments, key = { it.id }) { msg ->
                                    val isGift = msg.type == "gift"
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(
                                                if (isGift) palette.secondaryAccent.copy(alpha = 0.25f)
                                                else Color(0x88000000)
                                            )
                                            .padding(horizontal = 10.dp, vertical = 6.dp)
                                    ) {
                                        if (isGift && msg.giftIcon.isNotBlank()) {
                                            Text(msg.giftIcon, fontSize = 16.sp)
                                            Spacer(Modifier.width(6.dp))
                                        }
                                        Text(
                                            text = "${msg.userName}: ",
                                            color = if (isGift) palette.secondaryAccent else palette.primaryAccent,
                                            fontWeight = FontWeight.ExtraBold,
                                            fontSize = 12.sp
                                        )
                                        Text(
                                            text = msg.text,
                                            color = Color.White,
                                            fontSize = 12.sp
                                        )
                                    }
                                }
                            }
                        }

                        Spacer(Modifier.width(10.dp))

                        // Right TikTok Vertical Action Rail (Heart, Gift, Comments, Viewers, Share, Report)
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.padding(bottom = 4.dp)
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(
                                    modifier = Modifier
                                        .size(36.dp)
                                        .clip(CircleShape)
                                        .background(Color(0x99000000))
                                        .clickable { triggerHeartBurst(room) },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Default.Favorite, contentDescription = "Heart", tint = Color(0xFFFF2D55), modifier = Modifier.size(26.dp))
                                }
                                Text(formatCompactCount(displayLikes), color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(
                                    modifier = Modifier
                                        .size(46.dp)
                                        .clip(CircleShape)
                                        .background(palette.secondaryAccent)
                                        .clickable { showGiftDrawer = true },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Default.CardGiftcard, contentDescription = "Gift", tint = Color.Black, modifier = Modifier.size(24.dp))
                                }
                                Text("Gift", color = palette.secondaryAccent, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
                            }
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(
                                    modifier = Modifier
                                        .size(40.dp)
                                        .clip(CircleShape)
                                        .background(Color(0x99000000))
                                        .clickable {
                                            if (comments.isNotEmpty()) {
                                                scope.launch { runCatching { commentsListState.animateScrollToItem(comments.lastIndex) } }
                                            }
                                        },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Default.ChatBubble, contentDescription = "Comments", tint = Color.White, modifier = Modifier.size(19.dp))
                                }
                                Text(formatCompactCount(comments.size.toLong()), color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(
                                    modifier = Modifier
                                        .size(40.dp)
                                        .clip(CircleShape)
                                        .background(Color(0x99000000))
                                        .clickable { showViewersSheet = true },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Default.Group, contentDescription = "Viewers", tint = Color.White, modifier = Modifier.size(19.dp))
                                }
                                Text(formatCompactCount(displayViewers.toLong()), color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(
                                    modifier = Modifier
                                        .size(40.dp)
                                        .clip(CircleShape)
                                        .background(Color(0x99000000))
                                        .clickable {
                                            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                                type = "text/plain"
                                                putExtra(Intent.EXTRA_TEXT, "Watch ${room.artistName} LIVE on Kamweflex!\n$shareLiveUrl")
                                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                            }
                                            context.startActivity(Intent.createChooser(sendIntent, "Share Live").apply {
                                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                            })
                                        },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Default.Share, contentDescription = "Share Live", tint = Color.White, modifier = Modifier.size(19.dp))
                                }
                                Text("Share", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Box(
                                    modifier = Modifier
                                        .size(34.dp)
                                        .clip(CircleShape)
                                        .background(Color(0x99000000))
                                        .clickable {
                                            if (vm.currentUser.value == null) vm.openAuthModal(true)
                                            else showReportModal = true
                                        },
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(Icons.Default.Flag, contentDescription = "Report", tint = Color(0xFFFCA5A5), modifier = Modifier.size(18.dp))
                                }
                            }
                        }
                    }

                    Spacer(Modifier.height(10.dp))

                    // Bottom Sleek Chat Input + Copy Link + Gift + Send CTA
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(50))
                            .background(Color(0xB30F0F0F))
                            .border(1.dp, Color(0x44FFFFFF), RoundedCornerShape(50))
                            .padding(horizontal = 10.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedTextField(
                            value = commentDraft,
                            onValueChange = { commentDraft = it },
                            placeholder = { Text("Say something nice...", color = Color(0xFFB3B3B3), fontSize = 13.sp) },
                            singleLine = true,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedTextColor = Color.White,
                                unfocusedTextColor = Color.White,
                                focusedBorderColor = Color.Transparent,
                                unfocusedBorderColor = Color.Transparent
                            ),
                            modifier = Modifier.weight(1f)
                        )
                        IconButton(
                            onClick = {
                                clipboardManager.setText(AnnotatedString(shareLiveUrl))
                                vm.pushToast("Live broadcast link copied!", ToastTone.SUCCESS)
                            }
                        ) {
                            Icon(Icons.Default.ContentCopy, contentDescription = "Copy Live Link", tint = Color(0xFFD4D4D8), modifier = Modifier.size(18.dp))
                        }
                        IconButton(onClick = { showGiftDrawer = true }) {
                            Icon(Icons.Default.CardGiftcard, contentDescription = "Send Gift", tint = palette.secondaryAccent)
                        }
                        IconButton(
                            onClick = {
                                val txt = commentDraft.trim()
                                if (txt.isEmpty()) return@IconButton
                                if (vm.currentUser.value == null) {
                                    vm.openAuthModal(true)
                                    return@IconButton
                                }
                                commentDraft = ""
                                scope.launch {
                                    val res = vm.repository.sendLiveComment(room, txt)
                                    if (res.isFailure) {
                                        vm.pushToast(KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message), ToastTone.ERROR)
                                    }
                                }
                            }
                        ) {
                            Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = palette.primaryAccent)
                        }
                    }
                }
            }
        }

        if (showGiftDrawer) {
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
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Send Gift to ${activeRoom.artistName}",
                                    color = palette.secondaryAccent,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 15.sp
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

                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(visibleGifts, key = { it.id }) { gift ->
                                Column(
                                    modifier = Modifier
                                        .width(96.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(palette.surfaceElevated)
                                        .clickable {
                                            if (vm.currentUser.value == null) {
                                                showGiftDrawer = false
                                                vm.openAuthModal(true)
                                                return@clickable
                                            }
                                            scope.launch {
                                                val res = vm.repository.sendLiveGift(activeRoom, gift)
                                                if (res.isSuccess) {
                                                    vm.pushToast("Sent ${gift.iconEmoji} ${gift.name}!", ToastTone.SUCCESS)
                                                    showGiftDrawer = false
                                                } else {
                                                    vm.pushToast(
                                                        KamweflexFirebase.sanitizeErrorMessage(res.exceptionOrNull()?.message),
                                                        ToastTone.WARNING
                                                    )
                                                }
                                            }
                                        }
                                        .padding(10.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Text(gift.iconEmoji, fontSize = 26.sp)
                                    Spacer(Modifier.height(4.dp))
                                    Text(gift.name, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp, maxLines = 1)
                                    Text("${gift.priceCoins.toInt()} KM", color = palette.secondaryAccent, fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                                }
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                            TextButton(onClick = { showGiftDrawer = false }) {
                                Text("Close", color = palette.textMuted)
                            }
                        }
                    }
                }
            }
        }

        if (showViewersSheet) {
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
                                modifier = Modifier.heightIn(max = 280.dp)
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

    val filteredRooms = remember(visibleBroadcasts, categoryTab, followedIds) {
        when (categoryTab) {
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
                Text("Only live stages on air right now", color = palette.textMuted, fontSize = 12.sp)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                if (currentProfile != null && (currentProfile.role == "artist" || currentProfile.isPrivilegedAdmin || currentProfile.artistVerified)) {
                    Button(
                        onClick = { showGoLiveModal = true },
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
            listOf("For You", "Following", "Popular", "Video", "Audio").forEach { tab ->
                val active = categoryTab == tab
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                        .clickable { categoryTab = tab }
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
                        Text("No Artists Are Live Right Now", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Active live stages appear here automatically the moment an artist starts broadcasting.",
                            color = palette.textMuted,
                            fontSize = 12.sp
                        )
                    }
                }
            } else {
                items(filteredRooms, key = { it.id }) { room ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(palette.surface)
                            .clickable {
                                userExitedStage = false
                                vm.joinLiveBroadcast(room.id)
                            }
                            .padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(56.dp)
                                .clip(CircleShape)
                                .border(2.dp, palette.danger, CircleShape)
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
                            Text(
                                text = "LIVE · ${room.viewerCount} watching · ${formatCompactCount(room.totalLikes.toLong())} ❤️",
                                color = palette.danger,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Text(room.title, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 1)
                            Text("${room.artistName} · ${room.category.ifBlank { room.genre }}", color = palette.textMuted, fontSize = 12.sp)
                        }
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
                    }
                }
            }
        }
    }

    if (showGoLiveModal) {
        Dialog(onDismissRequest = { if (!goLiveSubmitting) showGoLiveModal = false }) {
            Surface(
                color = palette.surface,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, palette.border, RoundedCornerShape(16.dp))
            ) {
                Column(
                    modifier = Modifier
                        .padding(16.dp)
                        .verticalScroll(rememberScrollState())
                ) {
                    Text("Start Live Broadcast", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp)
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = goLiveTitle,
                        onValueChange = { goLiveTitle = it },
                        label = { Text("Stage Title") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = goLiveCategory,
                        onValueChange = { goLiveCategory = it },
                        label = { Text("Category (e.g. Acoustic, Studio, Q&A)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = goLiveDesc,
                        onValueChange = { goLiveDesc = it },
                        label = { Text("Description") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("video" to "Video Stage", "audio" to "Audio Stage").forEach { (m, lbl) ->
                            val active = goLiveMode == m
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(50))
                                    .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                                    .clickable {
                                        goLiveMode = m
                                        if (m == "video") {
                                            if (cameraPermissionGranted && microphonePermissionGranted) {
                                                showCameraPreview = true
                                            } else {
                                                cameraMicPermissionLauncher.launch(
                                                    arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
                                                )
                                            }
                                        } else {
                                            showCameraPreview = false
                                        }
                                    }
                                    .padding(vertical = 8.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(lbl, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                            }
                        }
                    }
                    if (goLiveMode == "video") {
                        Spacer(Modifier.height(10.dp))
                        if (showCameraPreview && cameraPermissionGranted && microphonePermissionGranted) {
                            NativeLiveCameraPreview(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(190.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .border(1.dp, palette.primaryAccent.copy(alpha = 0.7f), RoundedCornerShape(12.dp)),
                                useFrontCamera = true
                            )
                            Spacer(Modifier.height(5.dp))
                            Text(
                                "Camera preview is active · Microphone permission granted",
                                color = palette.secondaryAccent,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        } else {
                            OutlinedButton(
                                onClick = {
                                    cameraMicPermissionLauncher.launch(
                                        arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
                                    )
                                },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Icon(Icons.Default.Videocam, null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Enable Camera & Microphone")
                            }
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        TextButton(onClick = { if (!goLiveSubmitting) showGoLiveModal = false }) {
                            Text("Cancel", color = palette.textMuted)
                        }
                        Spacer(Modifier.width(8.dp))
                        Button(
                            enabled = !goLiveSubmitting &&
                                goLiveTitle.trim().length >= 3 &&
                                (goLiveMode != "video" || (showCameraPreview && cameraPermissionGranted && microphonePermissionGranted)),
                            onClick = {
                                goLiveSubmitting = true
                                userExitedStage = false
                                vm.startNativeLiveBroadcast(goLiveTitle, goLiveCategory, goLiveDesc, goLiveMode) { ok, _ ->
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
                            Text(if (goLiveSubmitting) "Starting..." else "Go Live Now", fontWeight = FontWeight.ExtraBold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NativeLiveCameraPreview(
    modifier: Modifier = Modifier,
    useFrontCamera: Boolean
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val cameraSelector = remember(useFrontCamera) {
        if (useFrontCamera) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
    }
    val previewView = remember {
        PreviewView(context).apply {
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
            scaleType = PreviewView.ScaleType.FILL_CENTER
        }
    }

    DisposableEffect(lifecycleOwner, cameraSelector, previewView) {
        val providerFuture = ProcessCameraProvider.getInstance(context)
        providerFuture.addListener(
            {
                runCatching {
                    val provider = providerFuture.get()
                    provider.unbindAll()
                    val preview = Preview.Builder().build().also {
                        it.setSurfaceProvider(previewView.surfaceProvider)
                    }
                    provider.bindToLifecycle(lifecycleOwner, cameraSelector, preview)
                }.onFailure {
                    android.util.Log.e("KamweflexLive", "Unable to start native camera preview", it)
                }
            },
            ContextCompat.getMainExecutor(context)
        )
        onDispose {
            runCatching {
                if (providerFuture.isDone) providerFuture.get().unbindAll()
            }
        }
    }

    AndroidView(
        factory = { previewView },
        modifier = modifier
    )
}

@Composable
private fun FloatingHeartAnimatedBadge(offsetX: Int) {
    var started by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { started = true }
    val riseDp by animateFloatAsState(
        targetValue = if (started) -140f else 0f,
        animationSpec = tween(durationMillis = 850),
        label = "heartRise"
    )
    val fade by animateFloatAsState(
        targetValue = if (started) 0f else 1f,
        animationSpec = tween(durationMillis = 850),
        label = "heartAlpha"
    )
    Text(
        text = "❤️",
        fontSize = 26.sp,
        modifier = Modifier
            .offset { IntOffset(offsetX, riseDp.roundToInt()) }
            .alpha(fade)
    )
}

@Composable
fun AdminCenterScreen(
    vm: KamweflexViewModel,
    profile: UserPublicProfile?,
    allTracks: List<Track>,
    allUsers: List<UserPublicProfile>,
    transactions: List<TransactionRecord>,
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
                "payouts" to "Transactions (${transactions.size})",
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

                "payouts" -> {
                    items(transactions.take(60), key = { it.id }) { tx ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(palette.surface)
                                .padding(12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("${tx.userName} · ${tx.type.uppercase()}", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                Text("${tx.status} · ${tx.description}", color = palette.textMuted, fontSize = 11.sp)
                            }
                            Text("${tx.amountCoins.toInt()} KM", color = palette.secondaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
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
fun AboutScreen(onBackHome: () -> Unit) {
    val palette = LocalKamweflexColors.current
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
        Spacer(Modifier.height(6.dp))
        Text(
            text = "Stream African & global music, watch HD videos, join interactive live stages, and share official releases on Kamweflex.",
            color = palette.textMuted,
            fontSize = 13.sp
        )
        Spacer(Modifier.height(18.dp))
        Button(
            onClick = onBackHome,
            shape = RoundedCornerShape(50),
            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
        ) {
            Text("Back to Home", fontWeight = FontWeight.ExtraBold)
        }
    }
}

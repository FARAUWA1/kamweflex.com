package com.kamweflex.app.ui

import android.content.Intent
import android.net.Uri
import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.annotation.OptIn
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bedtime
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.BookmarkBorder
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Forward10
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PlaylistAdd
import androidx.compose.material.icons.filled.QueueMusic
import androidx.compose.material.icons.filled.Repeat
import androidx.compose.material.icons.filled.RepeatOne
import androidx.compose.material.icons.filled.Replay10
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Shuffle
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
import com.kamweflex.app.KamweflexMediaCache
import com.kamweflex.app.KamweflexPlaybackBus
import com.kamweflex.app.KamweflexRuntimeConfig
import com.kamweflex.app.PlayerSnapshot
import com.kamweflex.app.R
import com.kamweflex.app.RepeatMode
import com.kamweflex.app.SongLyricsRecord
import com.kamweflex.app.Track
import com.kamweflex.app.TrackDistributionRecord
import com.kamweflex.app.buildKamweflexWebShowcaseUrl
import com.kamweflex.app.findActiveLyricIndex
import com.kamweflex.app.formatDurationMs

private val SHOWCASE_GREEN = Color(0xFF1DB954)

/**
 * LOCKED FEATURE FILE — DO NOT MODIFY UNLESS EXPLICITLY INSTRUCTED BY THE PROJECT OWNER.
 *
 * Kamweflex Full-Screen Showcase Player:
 * - Portrait Canvas video & cover art backdrop kept active behind controls & lyrics.
 * - Track header with green verified artist checkmark + Bookmark button.
 * - "LISTEN ON: Kamweflex Showcase" button linking straight to the deployed web app (?track= / ?video=).
 * - Kamweflex green progress bar + 7-control transport row (Shuffle, Prev, -10s, White Play Circle, +10s, Next, Repeat).
 * - Lyrics rendered translucently right over the playing Canvas video + cover art when toggled.
 */
@Composable
fun KamweflexLockedFullPlayerShowcase(
    snapshot: PlayerSnapshot,
    lyricsRecord: SongLyricsRecord?,
    distributionRecord: TrackDistributionRecord? = null,
    isFavorite: Boolean,
    isVerifiedArtist: Boolean = false,
    paidMilestonePct: Int,
    sleepTimerMinutes: Int,
    onCollapse: () -> Unit,
    onToggleFavorite: (Track) -> Unit,
    onDownload: (Track) -> Unit,
    onOpenPlaylists: (Track) -> Unit,
    onShare: (Track) -> Unit,
    onArtistClick: (Track) -> Unit
) {
    val track = snapshot.currentTrack ?: return
    val context = LocalContext.current

    val syncedLines = lyricsRecord?.syncedLyrics.orEmpty()
    val plainLyrics = (lyricsRecord?.lyricsText?.takeIf { it.isNotBlank() } ?: track.lyrics).trim()
    val hasAnyLyrics = syncedLines.isNotEmpty() || plainLyrics.isNotBlank()
    val verifiedStoreLinks = remember(distributionRecord) {
        distributionRecord?.platforms?.filter {
            it.status == "live_verified" &&
                (it.externalUrl.startsWith("https://") || it.externalUrl.startsWith("http://"))
        }.orEmpty()
    }
    val showcaseWebUrl = remember(track.id, track.isVideo) {
        buildKamweflexWebShowcaseUrl(track, KamweflexRuntimeConfig.mediaBaseUrl)
    }

    var showLyricsView by remember(track.id, hasAnyLyrics) { mutableStateOf(hasAnyLyrics) }
    var showQueueSheet by remember { mutableStateOf(false) }
    var moreMenuOpen by remember { mutableStateOf(false) }
    var speedMenuOpen by remember { mutableStateOf(false) }
    var timerMenuOpen by remember { mutableStateOf(false) }

    val durationMs = snapshot.durationMs.coerceAtLeast(1L)
    val liveProgress = (snapshot.positionMs.toFloat() / durationMs.toFloat()).coerceIn(0f, 1f)
    var scrubbing by remember { mutableStateOf(false) }
    var scrubProgress by remember { mutableFloatStateOf(0f) }
    val activeProgress = if (scrubbing) scrubProgress else liveProgress

    val activeLyricIndex = remember(syncedLines, snapshot.positionMs) {
        findActiveLyricIndex(syncedLines, snapshot.positionMs)
    }
    val lyricsListState = rememberLazyListState()

    LaunchedEffect(activeLyricIndex, showLyricsView) {
        if (showLyricsView && activeLyricIndex >= 0 && activeLyricIndex < syncedLines.size) {
            runCatching {
                lyricsListState.animateScrollToItem((activeLyricIndex - 1).coerceAtLeast(0))
            }
        }
    }

    LaunchedEffect(snapshot.lastJumpAtMs) {
        if (snapshot.lastJumpAtMs > 0L) {
            kotlinx.coroutines.delay(2200L)
            KamweflexPlaybackBus.clearJumpFeedback()
        }
    }

    val lyricTextShadow = remember {
        Shadow(color = Color(0xEB000000), offset = Offset(0f, 3f), blurRadius = 10f)
    }

    Surface(
        color = Color(0xFF0A0A0A),
        modifier = Modifier.fillMaxSize()
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            // 1. Cover Art Base Layer (kept mounted behind Canvas & Lyrics)
            if (track.resolvedCoverUrl.isNotBlank()) {
                KamweflexCoverArt(
                    url = track.resolvedCoverUrl,
                    contentDescription = track.title,
                    modifier = Modifier.fillMaxSize(),
                    targetSizePx = 1024,
                    contentScale = ContentScale.Crop,
                    fallbackIconSize = 128.dp
                )
            }

            // 2. Live Portrait Canvas Video (stays visible & playing behind Lyrics and Controls)
            if (track.resolvedCanvasUrl.isNotBlank()) {
                ShowcaseCanvasVideoBackdrop(
                    url = track.resolvedCanvasUrl,
                    isPlaying = snapshot.isPlaying,
                    modifier = Modifier.fillMaxSize()
                )
            }

            // 3. Soft Readability Scrims (lighter in center when showcasing pure Canvas, subtly shaded when Lyrics active)
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            colorStops = arrayOf(
                                0.0f to Color(0x72000000),
                                0.16f to if (showLyricsView && hasAnyLyrics) Color(0x52000000) else Color(0x14000000),
                                0.50f to if (showLyricsView && hasAnyLyrics) Color(0x5E000000) else Color(0x1E000000),
                                0.72f to Color(0xB8000000),
                                1.0f to Color(0xF2000000)
                            )
                        )
                    )
            )

            // 4. Foreground Player Chrome
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .statusBarsPadding()
                    .displayCutoutPadding()
                    .navigationBarsPadding()
                    .padding(horizontal = 20.dp, vertical = 10.dp)
            ) {
                // Top Header Bar
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    IconButton(
                        onClick = onCollapse,
                        modifier = Modifier
                            .size(40.dp)
                            .clip(CircleShape)
                            .background(Color(0x6E000000))
                    ) {
                        Icon(
                            imageVector = Icons.Default.KeyboardArrowDown,
                            contentDescription = "Minimize Player",
                            tint = Color.White,
                            modifier = Modifier.size(28.dp)
                        )
                    }

                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .weight(1f)
                            .padding(horizontal = 8.dp)
                    ) {
                        Text(
                            text = if (track.isPremium && paidMilestonePct >= 0) "EXCLUSIVE AUDIO" else "NOW PLAYING",
                            color = Color.White.copy(alpha = 0.76f),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 1.sp
                        )
                        Text(
                            text = track.album.ifBlank { track.genre },
                            color = Color.White,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    Box {
                        IconButton(
                            onClick = { moreMenuOpen = true },
                            modifier = Modifier
                                .size(40.dp)
                                .clip(CircleShape)
                                .background(Color(0x6E000000))
                        ) {
                            Icon(
                                imageVector = Icons.Default.MoreVert,
                                contentDescription = "More Player Options",
                                tint = Color.White
                            )
                        }

                        DropdownMenu(
                            expanded = moreMenuOpen,
                            onDismissRequest = { moreMenuOpen = false }
                        ) {
                            DropdownMenuItem(
                                leadingIcon = { Icon(Icons.Default.PlaylistAdd, null) },
                                text = { Text("Add to Playlist") },
                                onClick = {
                                    moreMenuOpen = false
                                    onOpenPlaylists(track)
                                }
                            )
                            DropdownMenuItem(
                                leadingIcon = { Icon(Icons.Default.Share, null) },
                                text = { Text("Share Release") },
                                onClick = {
                                    moreMenuOpen = false
                                    onShare(track)
                                }
                            )
                            DropdownMenuItem(
                                leadingIcon = { Icon(Icons.Default.Speed, null) },
                                text = { Text("Playback Speed (${snapshot.playbackSpeed}x)") },
                                onClick = {
                                    moreMenuOpen = false
                                    speedMenuOpen = true
                                }
                            )
                            DropdownMenuItem(
                                leadingIcon = { Icon(Icons.Default.Bedtime, null) },
                                text = {
                                    Text(if (sleepTimerMinutes > 0) "Sleep Timer (${sleepTimerMinutes}m)" else "Sleep Timer")
                                },
                                onClick = {
                                    moreMenuOpen = false
                                    timerMenuOpen = true
                                }
                            )
                        }

                        DropdownMenu(
                            expanded = speedMenuOpen,
                            onDismissRequest = { speedMenuOpen = false }
                        ) {
                            listOf(0.75f, 1.0f, 1.25f, 1.5f).forEach { spd ->
                                DropdownMenuItem(
                                    text = { Text("${spd}x") },
                                    onClick = {
                                        KamweflexPlaybackBus.setPlaybackSpeed(spd)
                                        speedMenuOpen = false
                                    }
                                )
                            }
                        }

                        DropdownMenu(
                            expanded = timerMenuOpen,
                            onDismissRequest = { timerMenuOpen = false }
                        ) {
                            listOf(0, 15, 30, 60).forEach { mins ->
                                DropdownMenuItem(
                                    text = { Text(if (mins == 0) "Off" else "$mins minutes") },
                                    onClick = {
                                        KamweflexPlaybackBus.setSleepTimer(mins)
                                        timerMenuOpen = false
                                    }
                                )
                            }
                        }
                    }
                }

                // Middle Stage: Queue Sheet OR Translucent Lyrics Directly Over Canvas Video
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .padding(vertical = 10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    when {
                        showQueueSheet -> {
                            Column(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(Color(0xEB141414))
                                    .border(1.dp, Color(0xFF282828), RoundedCornerShape(14.dp))
                                    .padding(14.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Up Next (${snapshot.queue.size})",
                                        color = Color.White,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 15.sp
                                    )
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        TextButton(onClick = { KamweflexPlaybackBus.clearUpcomingQueue() }) {
                                            Text("Clear", color = SHOWCASE_GREEN, fontSize = 12.sp)
                                        }
                                        TextButton(onClick = { showQueueSheet = false }) {
                                            Text("Close", color = Color.White, fontSize = 12.sp)
                                        }
                                    }
                                }
                                LazyColumn(
                                    verticalArrangement = Arrangement.spacedBy(8.dp),
                                    modifier = Modifier.weight(1f)
                                ) {
                                    itemsIndexed(snapshot.queue, key = { idx, t -> "${t.id}_$idx" }) { idx, qTrack ->
                                        val isCur = qTrack.id == track.id && idx == snapshot.currentIndex
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(8.dp))
                                                .background(if (isCur) Color(0xFF282828) else Color(0xFF1F1F1F))
                                                .clickable {
                                                    KamweflexPlaybackBus.playTrack(qTrack, snapshot.queue)
                                                }
                                                .padding(10.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = qTrack.title,
                                                    color = if (isCur) SHOWCASE_GREEN else Color.White,
                                                    fontWeight = FontWeight.SemiBold,
                                                    fontSize = 13.sp,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    text = qTrack.artistDisplay,
                                                    color = Color(0xFFB3B3B3),
                                                    fontSize = 11.sp,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                            if (!isCur) {
                                                IconButton(
                                                    onClick = { KamweflexPlaybackBus.removeFromQueue(qTrack.id) },
                                                    modifier = Modifier.size(28.dp)
                                                ) {
                                                    Icon(
                                                        Icons.Default.DeleteOutline,
                                                        contentDescription = "Remove",
                                                        tint = Color(0xFFB3B3B3),
                                                        modifier = Modifier.size(16.dp)
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        showLyricsView && syncedLines.isNotEmpty() -> {
                            LazyColumn(
                                state = lyricsListState,
                                verticalArrangement = Arrangement.spacedBy(16.dp),
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(horizontal = 6.dp, vertical = 12.dp)
                            ) {
                                itemsIndexed(syncedLines) { idx, line ->
                                    val isCurrent = idx == activeLyricIndex
                                    val isPast = activeLyricIndex > idx
                                    Text(
                                        text = line.text,
                                        color = when {
                                            isCurrent -> Color.White
                                            isPast -> Color.White.copy(alpha = 0.52f)
                                            else -> Color.White.copy(alpha = 0.78f)
                                        },
                                        fontWeight = if (isCurrent) FontWeight.ExtraBold else FontWeight.SemiBold,
                                        fontSize = if (isCurrent) 23.sp else 17.sp,
                                        lineHeight = if (isCurrent) 31.sp else 25.sp,
                                        style = TextStyle(shadow = lyricTextShadow),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable {
                                                KamweflexPlaybackBus.seekToMs(line.startMs)
                                            }
                                    )
                                }
                            }
                        }

                        showLyricsView && plainLyrics.isNotBlank() -> {
                            LazyColumn(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(horizontal = 6.dp, vertical = 12.dp)
                            ) {
                                item {
                                    Text(
                                        text = plainLyrics,
                                        color = Color.White,
                                        fontSize = 18.sp,
                                        lineHeight = 28.sp,
                                        fontWeight = FontWeight.Bold,
                                        textAlign = TextAlign.Start,
                                        style = TextStyle(shadow = lyricTextShadow)
                                    )
                                }
                            }
                        }
                    }
                }

                // Bottom Overlay Section matching Reference Screenshot
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    // Track Title + Verified Artist Name + Bookmark Icon
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = track.title,
                                color = Color.White,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 20.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Spacer(Modifier.height(2.dp))
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier.clickable { onArtistClick(track) }
                            ) {
                                Text(
                                    text = track.artistDisplay,
                                    color = Color(0xFFD6D6D6),
                                    fontWeight = FontWeight.Medium,
                                    fontSize = 13.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f, fill = false)
                                )
                                if (isVerifiedArtist) {
                                    Spacer(Modifier.width(5.dp))
                                    Icon(
                                        imageVector = Icons.Default.CheckCircle,
                                        contentDescription = "Verified Artist",
                                        tint = SHOWCASE_GREEN,
                                        modifier = Modifier.size(15.dp)
                                    )
                                }
                            }
                        }

                        IconButton(onClick = { onToggleFavorite(track) }) {
                            Icon(
                                imageVector = if (isFavorite) Icons.Default.Bookmark else Icons.Default.BookmarkBorder,
                                contentDescription = if (isFavorite) "Saved" else "Save Track",
                                tint = if (isFavorite) SHOWCASE_GREEN else Color.White,
                                modifier = Modifier.size(23.dp)
                            )
                        }
                    }

                    // "LISTEN ON:  Kamweflex Showcase ↗" Website Link Pill
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "LISTEN ON:",
                            color = Color(0xFFB3B3B3),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 0.7.sp
                        )

                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(Color(0xA61A1A1A))
                                .border(1.dp, Color.White.copy(alpha = 0.18f), RoundedCornerShape(50))
                                .clickable {
                                    runCatching {
                                        val viewIntent = Intent(Intent.ACTION_VIEW, Uri.parse(showcaseWebUrl)).apply {
                                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                        }
                                        context.startActivity(viewIntent)
                                    }
                                }
                                .padding(horizontal = 11.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Kamweflex Showcase",
                                color = Color.White,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold
                            )
                            Spacer(Modifier.width(5.dp))
                            Icon(
                                imageVector = Icons.Default.OpenInNew,
                                contentDescription = "Open on Kamweflex Website",
                                tint = Color.White,
                                modifier = Modifier.size(12.dp)
                            )
                        }

                        verifiedStoreLinks.forEach { dsp ->
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(Color(0xA61A1A1A))
                                    .border(1.dp, Color.White.copy(alpha = 0.16f), RoundedCornerShape(50))
                                    .clickable {
                                        runCatching {
                                            val viewIntent = Intent(Intent.ACTION_VIEW, Uri.parse(dsp.externalUrl)).apply {
                                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                            }
                                            context.startActivity(viewIntent)
                                        }
                                    }
                                    .padding(horizontal = 10.dp, vertical = 5.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = dsp.platformName,
                                    color = Color.White,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Spacer(Modifier.width(4.dp))
                                Icon(
                                    imageVector = Icons.Default.OpenInNew,
                                    contentDescription = null,
                                    tint = SHOWCASE_GREEN,
                                    modifier = Modifier.size(12.dp)
                                )
                            }
                        }
                    }

                    // Kamweflex Green Progress Bar + Elapsed / Total Timestamps
                    Column(modifier = Modifier.fillMaxWidth()) {
                        KamweflexGreenProgressScrubber(
                            progress = activeProgress,
                            onScrubChange = { frac ->
                                scrubbing = true
                                scrubProgress = frac
                            },
                            onScrubFinished = { finalFrac ->
                                val targetMs = (finalFrac * durationMs).toLong()
                                KamweflexPlaybackBus.seekToMs(targetMs)
                                scrubbing = false
                            }
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = formatDurationMs(
                                    if (scrubbing) (scrubProgress * durationMs).toLong() else snapshot.positionMs
                                ),
                                color = Color(0xFFB3B3B3),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium
                            )
                            AnimatedVisibility(
                                visible = snapshot.lastJumpLabel.isNotBlank(),
                                enter = fadeIn(),
                                exit = fadeOut()
                            ) {
                                Text(
                                    text = "Jumped ${snapshot.lastJumpLabel}",
                                    color = Color.Black,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(50))
                                        .background(SHOWCASE_GREEN)
                                        .padding(horizontal = 10.dp, vertical = 2.dp)
                                )
                            }
                            Text(
                                text = formatDurationMs(snapshot.durationMs),
                                color = Color(0xFFB3B3B3),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }

                    // 7-Button Transport Strip over Dark Scrim (Matches Screenshot Exactly)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        IconButton(onClick = { KamweflexPlaybackBus.toggleShuffle() }) {
                            Icon(
                                imageVector = Icons.Default.Shuffle,
                                contentDescription = "Shuffle",
                                tint = if (snapshot.shuffleEnabled) SHOWCASE_GREEN else Color.White.copy(alpha = 0.72f),
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        IconButton(onClick = { KamweflexPlaybackBus.skipPrev() }) {
                            Icon(
                                imageVector = Icons.Default.SkipPrevious,
                                contentDescription = "Previous",
                                tint = Color.White,
                                modifier = Modifier.size(28.dp)
                            )
                        }
                        IconButton(onClick = { KamweflexPlaybackBus.jumpByMs(-10_000L) }) {
                            Icon(
                                imageVector = Icons.Default.Replay10,
                                contentDescription = "Jump Back 10s",
                                tint = Color.White.copy(alpha = 0.85f),
                                modifier = Modifier.size(24.dp)
                            )
                        }
                        Box(
                            modifier = Modifier
                                .size(60.dp)
                                .clip(CircleShape)
                                .background(Color.White)
                                .clickable { KamweflexPlaybackBus.togglePlayPause() },
                            contentAlignment = Alignment.Center
                        ) {
                            if (snapshot.isBuffering) {
                                CircularProgressIndicator(
                                    color = Color.Black,
                                    strokeWidth = 3.dp,
                                    modifier = Modifier.size(26.dp)
                                )
                            } else {
                                Icon(
                                    imageVector = if (snapshot.isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                                    contentDescription = "Play/Pause",
                                    tint = Color.Black,
                                    modifier = Modifier.size(32.dp)
                                )
                            }
                        }
                        IconButton(onClick = { KamweflexPlaybackBus.jumpByMs(10_000L) }) {
                            Icon(
                                imageVector = Icons.Default.Forward10,
                                contentDescription = "Jump Forward 10s",
                                tint = Color.White.copy(alpha = 0.85f),
                                modifier = Modifier.size(24.dp)
                            )
                        }
                        IconButton(onClick = { KamweflexPlaybackBus.skipNext() }) {
                            Icon(
                                imageVector = Icons.Default.SkipNext,
                                contentDescription = "Next",
                                tint = Color.White,
                                modifier = Modifier.size(28.dp)
                            )
                        }
                        IconButton(onClick = { KamweflexPlaybackBus.cycleRepeatMode() }) {
                            Icon(
                                imageVector = if (snapshot.repeatMode == RepeatMode.ONE) {
                                    Icons.Default.RepeatOne
                                } else {
                                    Icons.Default.Repeat
                                },
                                contentDescription = "Repeat",
                                tint = if (snapshot.repeatMode != RepeatMode.OFF) {
                                    SHOWCASE_GREEN
                                } else {
                                    Color.White.copy(alpha = 0.72f)
                                },
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }

                    // Bottom Bar: Lyrics Chip Left, Download & Queue Right (Matches Screenshot)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 2.dp, bottom = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(
                                    when {
                                        !hasAnyLyrics -> Color(0x8A181818)
                                        showLyricsView -> SHOWCASE_GREEN
                                        else -> Color(0x9E1C1C1C)
                                    }
                                )
                                .border(
                                    width = 1.dp,
                                    color = if (hasAnyLyrics && showLyricsView) {
                                        SHOWCASE_GREEN
                                    } else {
                                        Color.White.copy(alpha = 0.14f)
                                    },
                                    shape = RoundedCornerShape(50)
                                )
                                .clickable(enabled = hasAnyLyrics) {
                                    showLyricsView = !showLyricsView
                                    showQueueSheet = false
                                }
                                .padding(horizontal = 12.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Default.Description,
                                contentDescription = null,
                                tint = when {
                                    !hasAnyLyrics -> Color(0xFF7A7A7A)
                                    showLyricsView -> Color.Black
                                    else -> Color.White
                                },
                                modifier = Modifier.size(14.dp)
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = when {
                                    !hasAnyLyrics -> "No Lyrics"
                                    showLyricsView -> "Hide Lyrics"
                                    else -> "Lyrics"
                                },
                                color = when {
                                    !hasAnyLyrics -> Color(0xFF7A7A7A)
                                    showLyricsView -> Color.Black
                                    else -> Color.White
                                },
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            IconButton(
                                onClick = { onDownload(track) },
                                modifier = Modifier.size(36.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Download,
                                    contentDescription = "Download",
                                    tint = Color.White.copy(alpha = 0.78f),
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                            IconButton(
                                onClick = { showQueueSheet = !showQueueSheet },
                                modifier = Modifier.size(36.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.QueueMusic,
                                    contentDescription = "Up Next Queue",
                                    tint = if (showQueueSheet) SHOWCASE_GREEN else Color.White.copy(alpha = 0.78f),
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun KamweflexGreenProgressScrubber(
    progress: Float,
    onScrubChange: (Float) -> Unit,
    onScrubFinished: (Float) -> Unit
) {
    val density = LocalDensity.current
    var widthPx by remember { mutableIntStateOf(1) }
    var lastDragFrac by remember { mutableFloatStateOf(progress.coerceIn(0f, 1f)) }
    val clampedProgress = progress.coerceIn(0f, 1f)

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(24.dp)
            .onSizeChanged { widthPx = it.width.coerceAtLeast(1) }
            .pointerInput(widthPx) {
                detectTapGestures { offset ->
                    val frac = (offset.x / widthPx.toFloat()).coerceIn(0f, 1f)
                    lastDragFrac = frac
                    onScrubFinished(frac)
                }
            }
            .pointerInput(widthPx) {
                detectHorizontalDragGestures(
                    onDragStart = { offset ->
                        val frac = (offset.x / widthPx.toFloat()).coerceIn(0f, 1f)
                        lastDragFrac = frac
                        onScrubChange(frac)
                    },
                    onHorizontalDrag = { change, _ ->
                        change.consume()
                        val frac = (change.position.x / widthPx.toFloat()).coerceIn(0f, 1f)
                        lastDragFrac = frac
                        onScrubChange(frac)
                    },
                    onDragEnd = {
                        onScrubFinished(lastDragFrac)
                    },
                    onDragCancel = {
                        onScrubFinished(lastDragFrac)
                    }
                )
            },
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val trackHeightPx = with(density) { 3.dp.toPx() }
            val thumbRadiusPx = with(density) { 5.5.dp.toPx() }
            val centerY = size.height / 2f
            val usableWidth = (size.width - thumbRadiusPx * 2f).coerceAtLeast(1f)
            val activeX = thumbRadiusPx + usableWidth * clampedProgress

            drawLine(
                color = Color.White.copy(alpha = 0.28f),
                start = Offset(thumbRadiusPx, centerY),
                end = Offset(size.width - thumbRadiusPx, centerY),
                strokeWidth = trackHeightPx,
                cap = StrokeCap.Round
            )
            drawLine(
                color = SHOWCASE_GREEN,
                start = Offset(thumbRadiusPx, centerY),
                end = Offset(activeX, centerY),
                strokeWidth = trackHeightPx,
                cap = StrokeCap.Round
            )
            drawCircle(
                color = SHOWCASE_GREEN,
                radius = thumbRadiusPx,
                center = Offset(activeX, centerY)
            )
        }
    }
}

@OptIn(UnstableApi::class)
@Composable
private fun ShowcaseCanvasVideoBackdrop(
    url: String,
    isPlaying: Boolean,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    var firstFrameRendered by remember(url) { mutableStateOf(false) }
    val canvasPlayer = remember(url) {
        val factory = KamweflexMediaCache.getMediaSourceDataSourceFactory(context)
        val fastLoadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(2_000, 6_000, 350, 750)
            .build()
        ExoPlayer.Builder(context)
            .setLoadControl(fastLoadControl)
            .setMediaSourceFactory(DefaultMediaSourceFactory(factory))
            .build().apply {
                setMediaItem(MediaItem.fromUri(url))
                repeatMode = Player.REPEAT_MODE_ONE
                volume = 0f
                prepare()
            }
    }
    LaunchedEffect(isPlaying, canvasPlayer) {
        canvasPlayer.playWhenReady = isPlaying
    }
    DisposableEffect(canvasPlayer) {
        val listener = object : Player.Listener {
            override fun onRenderedFirstFrame() {
                firstFrameRendered = true
            }
        }
        canvasPlayer.addListener(listener)
        onDispose {
            firstFrameRendered = false
            canvasPlayer.removeListener(listener)
            canvasPlayer.release()
        }
    }
    AndroidView(
        factory = { ctx ->
            (LayoutInflater.from(ctx)
                .inflate(R.layout.kamweflex_texture_player_view, null, false) as PlayerView).apply {
                player = canvasPlayer
                setKeepContentOnPlayerReset(true)
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            }
        },
        update = { it.player = canvasPlayer },
        modifier = modifier.graphicsLayer { alpha = if (firstFrameRendered) 1f else 0f }
    )
}

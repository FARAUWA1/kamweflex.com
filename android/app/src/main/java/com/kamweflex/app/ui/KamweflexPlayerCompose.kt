package com.kamweflex.app.ui

import android.content.Intent
import android.net.Uri
import androidx.annotation.OptIn
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Forward10
import androidx.compose.material.icons.filled.Forward30
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Lyrics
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
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import coil.compose.AsyncImage
import com.kamweflex.app.KamweflexMediaCache
import com.kamweflex.app.KamweflexPlaybackBus
import com.kamweflex.app.PlayerSnapshot
import com.kamweflex.app.R
import com.kamweflex.app.RepeatMode
import com.kamweflex.app.SongLyricsRecord
import com.kamweflex.app.Track
import com.kamweflex.app.TrackDistributionRecord
import com.kamweflex.app.findActiveLyricIndex
import com.kamweflex.app.formatDurationMs

@Composable
fun KamweflexMiniPlayerBar(
    snapshot: PlayerSnapshot,
    isFavorite: Boolean,
    onExpand: () -> Unit,
    onToggleFavorite: () -> Unit,
    onClose: () -> Unit
) {
    val track = snapshot.currentTrack ?: return
    val palette = LocalKamweflexColors.current
    val progress = if (snapshot.durationMs > 0L) {
        (snapshot.positionMs.toFloat() / snapshot.durationMs.toFloat()).coerceIn(0f, 1f)
    } else 0f

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .background(palette.chrome)
            .padding(horizontal = 8.dp, vertical = 4.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(8.dp))
                .background(if (palette.isDark) Color(0xFF282828) else palette.surfaceElevated)
                .clickable { onExpand() }
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(Color(0xFF121212)),
                    contentAlignment = Alignment.Center
                ) {
                    if (track.resolvedCoverUrl.isNotBlank()) {
                        AsyncImage(
                            model = track.resolvedCoverUrl,
                            contentDescription = track.title,
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Crop
                        )
                    } else {
                        Image(
                            painter = painterResource(id = R.drawable.kamweflex_logo),
                            contentDescription = track.title,
                            modifier = Modifier.size(24.dp),
                            contentScale = ContentScale.Fit
                        )
                    }
                }
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = track.title,
                        color = palette.textPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = track.artistDisplay,
                        color = palette.textMuted,
                        fontSize = 11.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                IconButton(onClick = onToggleFavorite, modifier = Modifier.size(34.dp)) {
                    Icon(
                        if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                        contentDescription = "Favorite",
                        tint = if (isFavorite) palette.primaryAccent else palette.textPrimary,
                        modifier = Modifier.size(19.dp)
                    )
                }
                IconButton(onClick = { KamweflexPlaybackBus.togglePlayPause() }, modifier = Modifier.size(36.dp)) {
                    if (snapshot.isBuffering) {
                        CircularProgressIndicator(
                            color = palette.primaryAccent,
                            strokeWidth = 2.dp,
                            modifier = Modifier.size(18.dp)
                        )
                    } else {
                        Icon(
                            if (snapshot.isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                            contentDescription = "Play/Pause",
                            tint = palette.textPrimary,
                            modifier = Modifier.size(26.dp)
                        )
                    }
                }
                IconButton(onClick = { KamweflexPlaybackBus.skipNext() }, modifier = Modifier.size(32.dp)) {
                    Icon(Icons.Default.SkipNext, contentDescription = "Next", tint = palette.textMuted, modifier = Modifier.size(20.dp))
                }
                IconButton(onClick = onClose, modifier = Modifier.size(28.dp)) {
                    Icon(Icons.Default.Close, contentDescription = "Stop", tint = palette.textMuted, modifier = Modifier.size(16.dp))
                }
            }
            LinearProgressIndicator(
                progress = { progress },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(2.dp),
                color = palette.primaryAccent,
                trackColor = palette.textMuted.copy(alpha = 0.25f)
            )
        }
    }
}

@Composable
fun KamweflexFullScreenPlayer(
    snapshot: PlayerSnapshot,
    lyricsRecord: SongLyricsRecord?,
    distributionRecord: TrackDistributionRecord? = null,
    isFavorite: Boolean,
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
    val palette = LocalKamweflexColors.current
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

    var showLyricsView by remember(track.id, hasAnyLyrics) { mutableStateOf(hasAnyLyrics) }
    var showQueueSheet by remember { mutableStateOf(false) }
    var speedMenuOpen by remember { mutableStateOf(false) }
    var timerMenuOpen by remember { mutableStateOf(false) }

    var scrubbing by remember { mutableStateOf(false) }
    var scrubProgress by remember { mutableFloatStateOf(0f) }

    val durationMs = snapshot.durationMs.coerceAtLeast(1L)
    val liveProgress = (snapshot.positionMs.toFloat() / durationMs.toFloat()).coerceIn(0f, 1f)
    val sliderVal = if (scrubbing) scrubProgress else liveProgress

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

    Surface(
        color = Color(0xFF121212),
        modifier = Modifier.fillMaxSize()
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            if (track.resolvedCoverUrl.isNotBlank()) {
                AsyncImage(
                    model = track.resolvedCoverUrl,
                    contentDescription = null,
                    modifier = Modifier.fillMaxSize(),
                    contentScale = ContentScale.Crop
                )
            }
            if (track.resolvedCanvasUrl.isNotBlank()) {
                CanvasLoopingVideoBackdrop(
                    url = track.resolvedCanvasUrl,
                    isPlaying = snapshot.isPlaying,
                    modifier = Modifier.fillMaxSize()
                )
            }
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .statusBarsPadding()
                    .displayCutoutPadding()
                    .navigationBarsPadding()
                    .padding(horizontal = 20.dp, vertical = 14.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    IconButton(onClick = onCollapse, modifier = Modifier.clip(CircleShape).background(Color(0xB8000000))) {
                        Icon(
                            Icons.Default.KeyboardArrowDown,
                            contentDescription = "Minimize Player",
                            tint = Color.White,
                            modifier = Modifier.size(30.dp)
                        )
                    }

                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            text = if (track.isPremium) "KAMWEFLEX EXCLUSIVE" else "PLAYING FROM KAMWEFLEX",
                            color = if (track.isPremium) palette.secondaryAccent else Color(0xFFB3B3B3),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            letterSpacing = 1.sp
                        )
                        Text(
                            text = track.album.ifBlank { track.genre },
                            color = Color.White,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1
                        )
                        if (track.isPremium && paidMilestonePct >= 0) {
                            Text(
                                text = "Creator Exclusive Audio",
                                color = palette.primaryAccent,
                                fontSize = 10.sp
                            )
                        }
                    }

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (hasAnyLyrics) {
                            IconButton(onClick = { showLyricsView = !showLyricsView }, modifier = Modifier.clip(CircleShape).background(Color(0xB8000000))) {
                                Icon(
                                    Icons.Default.Lyrics,
                                    contentDescription = "Toggle Lyrics",
                                    tint = if (showLyricsView) palette.primaryAccent else Color.White
                                )
                            }
                        }
                        IconButton(onClick = { showQueueSheet = !showQueueSheet }, modifier = Modifier.clip(CircleShape).background(Color(0xB8000000))) {
                            Icon(
                                Icons.Default.QueueMusic,
                                contentDescription = "Up Next Queue",
                                tint = if (showQueueSheet) palette.primaryAccent else Color.White
                            )
                        }
                    }
                }

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .padding(vertical = 8.dp),
                    contentAlignment = Alignment.Center
                ) {
                    when {
                        showQueueSheet -> {
                            Column(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(Color(0xEB181818))
                                    .border(1.dp, Color(0xFF282828), RoundedCornerShape(12.dp))
                                    .padding(14.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Queue (${snapshot.queue.size})",
                                        color = Color.White,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 15.sp
                                    )
                                    TextButton(onClick = { KamweflexPlaybackBus.clearUpcomingQueue() }) {
                                        Text("Clear Upcoming", color = palette.primaryAccent, fontSize = 12.sp)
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
                                                    color = if (isCur) palette.primaryAccent else Color.White,
                                                    fontWeight = FontWeight.SemiBold,
                                                    fontSize = 13.sp,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    text = qTrack.artistDisplay,
                                                    color = Color(0xFFB3B3B3),
                                                    fontSize = 11.sp,
                                                    maxLines = 1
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
                                verticalArrangement = Arrangement.spacedBy(14.dp),
                                modifier = Modifier
                                    .fillMaxSize()
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(Color(0x99181818))
                                    .padding(horizontal = 14.dp, vertical = 14.dp)
                            ) {
                                itemsIndexed(syncedLines) { idx, line ->
                                    val isCurrent = idx == activeLyricIndex
                                    val isPast = activeLyricIndex > idx
                                    Text(
                                        text = line.text,
                                        color = when {
                                            isCurrent -> Color.White
                                            isPast -> Color.White.copy(alpha = 0.48f)
                                            else -> Color.White.copy(alpha = 0.72f)
                                        },
                                        fontWeight = if (isCurrent) FontWeight.ExtraBold else FontWeight.SemiBold,
                                        fontSize = if (isCurrent) 22.sp else 17.sp,
                                        lineHeight = if (isCurrent) 30.sp else 24.sp,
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
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(Color(0x99181818))
                                    .padding(horizontal = 14.dp, vertical = 14.dp)
                            ) {
                                item {
                                    Text(
                                        text = plainLyrics,
                                        color = Color.White,
                                        fontSize = 17.sp,
                                        lineHeight = 27.sp,
                                        fontWeight = FontWeight.Medium,
                                        textAlign = TextAlign.Start
                                    )
                                }
                            }
                        }

                        else -> {
                            if (track.resolvedCanvasUrl.isBlank()) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(310.dp)
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(Color(0xFF181818)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    if (track.resolvedCoverUrl.isNotBlank()) {
                                        AsyncImage(
                                            model = track.resolvedCoverUrl,
                                            contentDescription = track.title,
                                            modifier = Modifier.fillMaxSize(),
                                            contentScale = ContentScale.Fit
                                        )
                                    } else {
                                        Image(
                                            painter = painterResource(id = R.drawable.kamweflex_logo),
                                            contentDescription = track.title,
                                            modifier = Modifier.size(150.dp),
                                            contentScale = ContentScale.Fit
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // Verified DSP External Links Strip (only when verified external URLs exist)
                if (verifiedStoreLinks.isNotEmpty()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(bottom = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        verifiedStoreLinks.forEach { dsp ->
                            Row(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(Color(0xFF282828))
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
                                Icon(Icons.Default.OpenInNew, null, tint = palette.primaryAccent, modifier = Modifier.size(12.dp))
                                Spacer(Modifier.width(4.dp))
                                Text(dsp.platformName, color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = track.title,
                            color = Color.White,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 21.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = track.artistDisplay,
                            color = Color(0xFFB3B3B3),
                            fontWeight = FontWeight.Medium,
                            fontSize = 14.sp,
                            maxLines = 1,
                            modifier = Modifier.clickable { onArtistClick(track) }
                        )
                    }
                    IconButton(onClick = { onToggleFavorite(track) }) {
                        Icon(
                            if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                            contentDescription = "Favorite",
                            tint = if (isFavorite) palette.primaryAccent else Color.White,
                            modifier = Modifier.size(26.dp)
                        )
                    }
                }

                Slider(
                    value = sliderVal,
                    onValueChange = {
                        scrubbing = true
                        scrubProgress = it
                    },
                    onValueChangeFinished = {
                        val targetMs = (scrubProgress * durationMs).toLong()
                        KamweflexPlaybackBus.seekToMs(targetMs)
                        scrubbing = false
                    },
                    colors = SliderDefaults.colors(
                        thumbColor = Color.White,
                        activeTrackColor = Color.White,
                        inactiveTrackColor = Color(0xFF4D4D4D)
                    ),
                    modifier = Modifier.fillMaxWidth()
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
                        fontSize = 11.sp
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
                                .background(palette.secondaryAccent)
                                .padding(horizontal = 10.dp, vertical = 2.dp)
                        )
                    }
                    Text(
                        text = formatDurationMs(snapshot.durationMs),
                        color = Color(0xFFB3B3B3),
                        fontSize = 11.sp
                    )
                }

                Spacer(Modifier.height(6.dp))

                // Quick Jump State Controls (-10s, +10s, +30s)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(Color(0xFF242424))
                            .clickable { KamweflexPlaybackBus.jumpByMs(-10_000L) }
                            .padding(horizontal = 12.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.Replay10, contentDescription = "Jump Back 10s", tint = Color.White, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("-10s", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.width(10.dp))
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(Color(0xFF242424))
                            .clickable { KamweflexPlaybackBus.jumpByMs(10_000L) }
                            .padding(horizontal = 12.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.Forward10, contentDescription = "Jump Forward 10s", tint = palette.primaryAccent, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("+10s", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.width(10.dp))
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(Color(0xFF242424))
                            .clickable { KamweflexPlaybackBus.jumpByMs(30_000L) }
                            .padding(horizontal = 12.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.Forward30, contentDescription = "Jump Forward 30s", tint = palette.secondaryAccent, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("+30s", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }

                Spacer(Modifier.height(8.dp))

                // Spotify-exact transport controls: White circular center Play/Pause button
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(Color(0xB8000000))
                        .padding(horizontal = 6.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    IconButton(onClick = { KamweflexPlaybackBus.toggleShuffle() }, modifier = Modifier.clip(CircleShape).background(Color(0xFF292929))) {
                        Icon(
                            Icons.Default.Shuffle,
                            contentDescription = "Shuffle",
                            tint = if (snapshot.shuffleEnabled) palette.primaryAccent else Color(0xFFB3B3B3)
                        )
                    }
                    IconButton(onClick = { KamweflexPlaybackBus.skipPrev() }, modifier = Modifier.clip(CircleShape).background(Color(0xFF292929))) {
                        Icon(
                            Icons.Default.SkipPrevious,
                            contentDescription = "Previous",
                            tint = Color.White,
                            modifier = Modifier.size(36.dp)
                        )
                    }
                    Box(
                        modifier = Modifier
                            .size(64.dp)
                            .clip(CircleShape)
                            .background(Color.White)
                            .clickable { KamweflexPlaybackBus.togglePlayPause() },
                        contentAlignment = Alignment.Center
                    ) {
                        if (snapshot.isBuffering) {
                            CircularProgressIndicator(
                                color = Color.Black,
                                strokeWidth = 3.dp,
                                modifier = Modifier.size(28.dp)
                            )
                        } else {
                            Icon(
                                if (snapshot.isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                                contentDescription = "Play/Pause",
                                tint = Color.Black,
                                modifier = Modifier.size(36.dp)
                            )
                        }
                    }
                    IconButton(onClick = { KamweflexPlaybackBus.skipNext() }, modifier = Modifier.clip(CircleShape).background(Color(0xFF292929))) {
                        Icon(
                            Icons.Default.SkipNext,
                            contentDescription = "Next",
                            tint = Color.White,
                            modifier = Modifier.size(36.dp)
                        )
                    }
                    IconButton(onClick = { KamweflexPlaybackBus.cycleRepeatMode() }, modifier = Modifier.clip(CircleShape).background(Color(0xFF292929))) {
                        Icon(
                            if (snapshot.repeatMode == RepeatMode.ONE) Icons.Default.RepeatOne else Icons.Default.Repeat,
                            contentDescription = "Repeat",
                            tint = if (snapshot.repeatMode != RepeatMode.OFF) palette.primaryAccent else Color(0xFFB3B3B3)
                        )
                    }
                }

                Spacer(Modifier.height(6.dp))

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color(0xB8000000))
                        .padding(horizontal = 6.dp, vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Box {
                        TextButton(onClick = { speedMenuOpen = true }) {
                            Icon(Icons.Default.Speed, null, tint = Color(0xFFD0D0D0), modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("${snapshot.playbackSpeed}x", color = Color(0xFFD0D0D0), fontSize = 12.sp)
                        }
                        DropdownMenu(expanded = speedMenuOpen, onDismissRequest = { speedMenuOpen = false }) {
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
                    }

                    Box {
                        TextButton(onClick = { timerMenuOpen = true }) {
                            Icon(
                                Icons.Default.Bedtime,
                                null,
                                tint = if (sleepTimerMinutes > 0) palette.primaryAccent else Color(0xFFD0D0D0),
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(Modifier.width(4.dp))
                            Text(
                                text = if (sleepTimerMinutes > 0) "${sleepTimerMinutes}m" else "Sleep",
                                color = if (sleepTimerMinutes > 0) palette.primaryAccent else Color(0xFFD0D0D0),
                                fontSize = 12.sp
                            )
                        }
                        DropdownMenu(expanded = timerMenuOpen, onDismissRequest = { timerMenuOpen = false }) {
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

                    IconButton(onClick = { onOpenPlaylists(track) }) {
                        Icon(Icons.Default.PlaylistAdd, contentDescription = "Add to Playlist", tint = Color.White)
                    }
                    IconButton(onClick = { onDownload(track) }) {
                        Icon(Icons.Default.Download, contentDescription = "Download", tint = Color.White)
                    }
                    IconButton(onClick = { onShare(track) }) {
                        Icon(Icons.Default.Share, contentDescription = "Share", tint = Color.White)
                    }
                }
            }
        }
    }
}

@OptIn(UnstableApi::class)
@Composable
private fun CanvasLoopingVideoBackdrop(
    url: String,
    isPlaying: Boolean,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val canvasPlayer = remember(url) {
        val factory = KamweflexMediaCache.getMediaSourceDataSourceFactory(context)
        ExoPlayer.Builder(context)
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
        onDispose {
            canvasPlayer.release()
        }
    }
    AndroidView(
        factory = { ctx ->
            PlayerView(ctx).apply {
                player = canvasPlayer
                setShutterBackgroundColor(android.graphics.Color.TRANSPARENT)
                setKeepContentOnPlayerReset(true)
                useController = false
                resizeMode = AspectRatioFrameLayout.RESIZE_MODE_ZOOM
            }
        },
        modifier = modifier
    )
}

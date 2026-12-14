package com.kamweflex.app.ui

import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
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
import com.kamweflex.app.PlayerSnapshot
import com.kamweflex.app.R
import com.kamweflex.app.Track

/**
 * LOCKED FEATURE FILE — DO NOT MODIFY UNLESS EXPLICITLY INSTRUCTED BY THE PROJECT OWNER.
 *
 * Portrait Visual Music Canvas Pager:
 * - Renders strictly one portrait (9:15.5) Canvas card on screen at a time.
 * - Requires swiping horizontally to advance to the next Visual Music track.
 * - Auto-plays muted looping Canvas video only when visible on screen and settled on the active page.
 */
@OptIn(UnstableApi::class)
@Composable
fun KamweflexLockedVisualMusicPager(
    tracks: List<Track>,
    playerSnapshot: PlayerSnapshot,
    isSectionVisibleOnScreen: Boolean,
    isHostActive: Boolean,
    palette: KamweflexPalette,
    onPlayTrack: (Track) -> Unit
) {
    if (tracks.isEmpty()) return

    val pagerState = rememberPagerState(pageCount = { tracks.size })

    Column(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(horizontal = 14.dp)) {
            Text(
                text = "MUSIC VISUALS",
                color = palette.primaryAccent,
                fontSize = 10.sp,
                fontWeight = FontWeight.ExtraBold,
                letterSpacing = 0.8.sp
            )
            Text(
                text = "Visual Music",
                color = palette.textPrimary,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 18.sp
            )
            Text(
                text = if (tracks.size > 1) {
                    "Portrait Canvas • Swipe for next (${pagerState.currentPage + 1}/${tracks.size})"
                } else {
                    "Music paired with portrait looping visuals"
                },
                color = palette.textMuted,
                fontSize = 11.sp
            )
        }

        Spacer(Modifier.height(10.dp))

        HorizontalPager(
            state = pagerState,
            beyondViewportPageCount = 0,
            modifier = Modifier.fillMaxWidth()
        ) { pageIndex ->
            val track = tracks[pageIndex]
            val isActiveTrack = playerSnapshot.currentTrack?.id == track.id
            val isTrackPlaying = isActiveTrack && playerSnapshot.isPlaying
            val isPreviewAutoPlayActive = isHostActive &&
                isSectionVisibleOnScreen &&
                !pagerState.isScrollInProgress &&
                pagerState.settledPage == pageIndex

            // Full-width page slot guarantees strictly ONE Visual Music portrait card appears on screen.
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
                contentAlignment = Alignment.Center
            ) {
                KamweflexPortraitCanvasCard(
                    track = track,
                    pageIndex = pageIndex,
                    totalCount = tracks.size,
                    isActiveTrack = isActiveTrack,
                    isTrackPlaying = isTrackPlaying,
                    isPreviewAutoPlayActive = isPreviewAutoPlayActive,
                    palette = palette,
                    onPlay = { onPlayTrack(track) }
                )
            }
        }

        if (tracks.size > 1) {
            Spacer(Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically
            ) {
                tracks.forEachIndexed { index, _ ->
                    val selected = index == pagerState.currentPage
                    Box(
                        modifier = Modifier
                            .padding(horizontal = 3.dp)
                            .height(6.dp)
                            .width(if (selected) 18.dp else 6.dp)
                            .clip(CircleShape)
                            .background(
                                if (selected) palette.primaryAccent
                                else palette.textMuted.copy(alpha = 0.35f)
                            )
                    )
                }
            }
        }
    }
}

@OptIn(UnstableApi::class)
@Composable
private fun KamweflexPortraitCanvasCard(
    track: Track,
    pageIndex: Int,
    totalCount: Int,
    isActiveTrack: Boolean,
    isTrackPlaying: Boolean,
    isPreviewAutoPlayActive: Boolean,
    palette: KamweflexPalette,
    onPlay: () -> Unit
) {
    val context = LocalContext.current
    val previewUrl = track.resolvedCanvasUrl

    key(track.id, previewUrl) {
        var firstFrameRendered by remember(previewUrl, isPreviewAutoPlayActive) { mutableStateOf(false) }

        Box(
            modifier = Modifier
                .widthIn(max = 316.dp)
                .fillMaxWidth(0.84f)
                .aspectRatio(9f / 15.5f)
                .clip(RoundedCornerShape(20.dp))
                .background(palette.surfaceElevated)
                .border(
                    width = 1.dp,
                    color = if (isActiveTrack) palette.primaryAccent.copy(alpha = 0.7f) else palette.border,
                    shape = RoundedCornerShape(20.dp)
                )
                .clickable { onPlay() }
        ) {
            KamweflexCoverArt(
                url = track.resolvedCoverUrl,
                contentDescription = track.title,
                modifier = Modifier.fillMaxSize(),
                targetSizePx = 720,
                contentScale = ContentScale.Crop,
                fallbackIconSize = 96.dp
            )

            if (isPreviewAutoPlayActive && previewUrl.isNotBlank()) {
                val previewPlayer = remember(previewUrl) {
                    val previewLoadControl = DefaultLoadControl.Builder()
                        .setBufferDurationsMs(2_000, 6_000, 350, 750)
                        .build()
                    ExoPlayer.Builder(context)
                        .setLoadControl(previewLoadControl)
                        .setMediaSourceFactory(
                            DefaultMediaSourceFactory(KamweflexMediaCache.getMediaSourceDataSourceFactory(context))
                        )
                        .build().apply {
                            setMediaItem(MediaItem.fromUri(previewUrl))
                            repeatMode = Player.REPEAT_MODE_ONE
                            volume = 0f
                            playWhenReady = true
                            prepare()
                        }
                }
                DisposableEffect(previewPlayer) {
                    val listener = object : Player.Listener {
                        override fun onRenderedFirstFrame() {
                            firstFrameRendered = true
                        }
                    }
                    previewPlayer.addListener(listener)
                    onDispose {
                        firstFrameRendered = false
                        previewPlayer.removeListener(listener)
                        previewPlayer.release()
                    }
                }
                AndroidView(
                    factory = { viewContext ->
                        (LayoutInflater.from(viewContext)
                            .inflate(R.layout.kamweflex_texture_player_view, null, false) as PlayerView).apply {
                            player = previewPlayer
                            setKeepContentOnPlayerReset(true)
                            layoutParams = ViewGroup.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                            )
                        }
                    },
                    update = { it.player = previewPlayer },
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer { alpha = if (firstFrameRendered) 1f else 0f }
                )
            }

            // Subtle portrait gradient framing top & bottom overlays
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            colorStops = arrayOf(
                                0.0f to Color(0x66000000),
                                0.22f to Color.Transparent,
                                0.58f to Color.Transparent,
                                1.0f to Color(0xEC000000)
                            )
                        )
                    )
            )

            // Top badge row inside portrait Canvas
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .align(Alignment.TopCenter)
                    .padding(horizontal = 12.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(Color(0x8C000000))
                        .padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Default.GraphicEq,
                        contentDescription = null,
                        tint = palette.primaryAccent,
                        modifier = Modifier.size(13.dp)
                    )
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = if (isPreviewAutoPlayActive) "CANVAS LIVE" else "VISUAL MUSIC",
                        color = Color.White,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 0.6.sp
                    )
                }

                if (totalCount > 1) {
                    Text(
                        text = "${pageIndex + 1} / $totalCount",
                        color = Color.White,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .background(Color(0x8C000000))
                            .padding(horizontal = 9.dp, vertical = 5.dp)
                    )
                }
            }

            // Bottom track metadata + Listen Now CTA inside portrait Canvas
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .align(Alignment.BottomCenter)
                    .padding(14.dp)
            ) {
                Text(
                    text = track.title,
                    color = Color.White,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.ExtraBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = track.artistDisplay,
                    color = Color(0xFFD4D4D4),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Button(
                        onClick = onPlay,
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isTrackPlaying) Color.White else palette.primaryAccent,
                            contentColor = Color.Black
                        ),
                        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 7.dp),
                        modifier = Modifier.height(36.dp)
                    ) {
                        Icon(
                            imageVector = if (isTrackPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(Modifier.width(5.dp))
                        Text(
                            text = if (isTrackPlaying) "Playing" else "Listen now",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }

                    if (totalCount > 1) {
                        Text(
                            text = "Swipe →",
                            color = Color.White.copy(alpha = 0.78f),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }
    }
}

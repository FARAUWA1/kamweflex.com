package com.kamweflex.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kamweflex.app.KamweflexPlaybackBus
import com.kamweflex.app.PlayerSnapshot
import com.kamweflex.app.SongLyricsRecord
import com.kamweflex.app.Track
import com.kamweflex.app.TrackDistributionRecord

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
                KamweflexCoverArt(
                    url = track.resolvedCoverUrl,
                    contentDescription = track.title,
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(6.dp)),
                    targetSizePx = 160,
                    contentScale = ContentScale.Crop,
                    fallbackIconSize = 24.dp
                )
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
    KamweflexLockedFullPlayerShowcase(
        snapshot = snapshot,
        lyricsRecord = lyricsRecord,
        distributionRecord = distributionRecord,
        isFavorite = isFavorite,
        isVerifiedArtist = isVerifiedArtist,
        paidMilestonePct = paidMilestonePct,
        sleepTimerMinutes = sleepTimerMinutes,
        onCollapse = onCollapse,
        onToggleFavorite = onToggleFavorite,
        onDownload = onDownload,
        onOpenPlaylists = onOpenPlaylists,
        onShare = onShare,
        onArtistClick = onArtistClick
    )
}

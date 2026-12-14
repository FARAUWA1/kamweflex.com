package com.kamweflex.app.ui

import android.view.ViewGroup
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Album
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DownloadDone
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.ViewList
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kamweflex.app.KAMWEFLEX_GENRES
import com.kamweflex.app.KamweflexMediaCache
import com.kamweflex.app.KamweflexPage
import com.kamweflex.app.KamweflexPlaybackBus
import com.kamweflex.app.KamweflexViewModel
import com.kamweflex.app.LiveBroadcastSession
import com.kamweflex.app.OfflineCachedTrack
import com.kamweflex.app.PlayerSnapshot
import com.kamweflex.app.R
import com.kamweflex.app.ToastTone
import com.kamweflex.app.Track
import com.kamweflex.app.UserPlaylist
import com.kamweflex.app.formatCompactCount
import com.kamweflex.app.matchesKamweflexGenreFilter
import java.util.Calendar
import kotlin.math.abs
import kotlinx.coroutines.launch

private val HOME_GENRE_FILTERS = listOf("All") + KAMWEFLEX_GENRES

@Composable
private fun CanvasMusicPreviewCard(
    track: Track,
    isActive: Boolean,
    isPlaying: Boolean,
    isPreviewActive: Boolean,
    onPlay: () -> Unit,
    palette: KamweflexPalette,
    cardWidthDp: Int
) {
    val context = LocalContext.current
    val previewUrl = track.resolvedCanvasUrl
    androidx.compose.runtime.key(track.id, previewUrl) {
        val previewPlayer = remember(previewUrl) {
            val previewLoadControl = DefaultLoadControl.Builder()
                .setBufferDurationsMs(10_000, 30_000, 750, 1_500)
                .build()
            ExoPlayer.Builder(context)
                .setLoadControl(previewLoadControl)
                .setMediaSourceFactory(DefaultMediaSourceFactory(KamweflexMediaCache.getMediaSourceDataSourceFactory(context)))
                .build().apply {
                setMediaItem(MediaItem.fromUri(previewUrl))
                repeatMode = Player.REPEAT_MODE_ONE
                volume = 0f
                playWhenReady = false
                prepare()
            }
        }
        LaunchedEffect(isPreviewActive, previewPlayer) {
            previewPlayer.playWhenReady = isPreviewActive
        }
        DisposableEffect(previewPlayer) {
            onDispose { previewPlayer.release() }
        }
        Column(
            modifier = Modifier
                .width(cardWidthDp.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(palette.surface)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(278.dp)
                    .background(palette.surfaceElevated)
            ) {
                if (track.resolvedCoverUrl.isNotBlank()) {
                    AsyncImage(
                        model = track.resolvedCoverUrl,
                        contentDescription = null,
                        modifier = Modifier.fillMaxSize(),
                        contentScale = ContentScale.Crop
                    )
                } else {
                    Image(
                        painter = painterResource(id = R.drawable.kamweflex_logo),
                        contentDescription = null,
                        modifier = Modifier.fillMaxSize().padding(34.dp),
                        contentScale = ContentScale.Fit
                    )
                }
                AndroidView(
                    factory = { viewContext ->
                        PlayerView(viewContext).apply {
                            player = previewPlayer
                            setShutterBackgroundColor(android.graphics.Color.TRANSPARENT)
                            setKeepContentOnPlayerReset(true)
                            useController = false
                            resizeMode = androidx.media3.ui.AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                            layoutParams = ViewGroup.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                            )
                        }
                    },
                    update = { it.player = previewPlayer },
                    modifier = Modifier.fillMaxSize()
                )
            }
            Column(modifier = Modifier.padding(11.dp)) {
                Text(
                    text = track.title,
                    color = palette.textPrimary,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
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
                Spacer(Modifier.height(8.dp))
                Button(
                    onClick = onPlay,
                    modifier = Modifier.fillMaxWidth().height(34.dp),
                    shape = RoundedCornerShape(50),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isActive && isPlaying) palette.surfaceElevated else palette.primaryAccent,
                        contentColor = if (isActive && isPlaying) palette.primaryAccent else Color.Black
                    ),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp)
                ) {
                    Icon(Icons.Default.PlayArrow, null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(if (isActive && isPlaying) "Playing" else "Listen now", fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                }
            }
        }
    }
}

@Composable
private fun HomeCatalogLoadingFlash(palette: KamweflexPalette) {
    val transition = rememberInfiniteTransition(label = "home-catalog-shimmer")
    val phase by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(animation = tween(950), repeatMode = RepeatMode.Reverse),
        label = "home-catalog-shimmer-phase"
    )
    val flash = Brush.horizontalGradient(
        colors = listOf(
            palette.surface,
            palette.surfaceElevated.copy(alpha = 0.55f + phase * 0.4f),
            palette.surface
        )
    )
    Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp)) {
        Text(
            text = "Loading music...",
            color = palette.textMuted,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(bottom = 10.dp)
        )
        repeat(3) { row ->
            Row(
                modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                repeat(2) { column ->
                    Column(
                        modifier = Modifier.weight(1f).clip(RoundedCornerShape(12.dp))
                            .background(palette.surface).padding(9.dp)
                    ) {
                        Box(modifier = Modifier.fillMaxWidth().height(104.dp).clip(RoundedCornerShape(9.dp)).background(flash))
                        Spacer(Modifier.height(9.dp))
                        Box(modifier = Modifier.fillMaxWidth(if (column == 0) 0.82f else 0.68f).height(11.dp).clip(CircleShape).background(flash))
                        Spacer(Modifier.height(7.dp))
                        Box(modifier = Modifier.fillMaxWidth(0.48f + (row * 0.06f)).height(8.dp).clip(CircleShape).background(flash))
                    }
                }
            }
        }
    }
}


private val BROWSE_CATEGORY_CARDS = listOf(
    "Afrobeats" to Color(0xFF1E8E3E),
    "Traditional Music" to Color(0xFFB45309),
    "Michika Traditional Music" to Color(0xFF92400E),
    "Hausa Traditional" to Color(0xFF854D0E),
    "Igbo Traditional" to Color(0xFF9A3412),
    "Yoruba Traditional" to Color(0xFFB45309),
    "Kanuri Traditional" to Color(0xFF78350F),
    "Tiv Traditional" to Color(0xFF92400E),
    "Nupe Traditional" to Color(0xFF7C2D12),
    "Idoma Traditional" to Color(0xFF854D0E),
    "Efik/Ibibio Traditional" to Color(0xFF9A3412),
    "Gbagyi Traditional" to Color(0xFF78350F),
    "Fulani Traditional" to Color(0xFF92400E),
    "Afro-Pop" to Color(0xFF047857),
    "Afro-Soul" to Color(0xFF0E7490),
    "Amapiano" to Color(0xFF0369A1),
    "Highlife" to Color(0xFFC2410C),
    "Gospel" to Color(0xFF6D28D9),
    "Fuji" to Color(0xFF9A3412),
    "Juju" to Color(0xFF7C2D12),
    "Apala" to Color(0xFF854D0E),
    "Hip-Hop" to Color(0xFFB91C1C),
    "R&B / Soul" to Color(0xFF0F766E),
    "Drill" to Color(0xFF4338CA),
    "Trap" to Color(0xFF991B1B),
    "Reggae / Dancehall" to Color(0xFF15803D),
    "Jazz" to Color(0xFF1D4ED8),
    "Acoustic" to Color(0xFF3F6212),
    "Spoken Word" to Color(0xFF6B21A8),
    "All" to Color(0xFF334155)
)

private fun spotifyGreeting(): String {
    val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
    return when {
        hour < 12 -> "Good morning"
        hour < 17 -> "Good afternoon"
        else -> "Good evening"
    }
}

@Composable
fun HomeScreen(
    vm: KamweflexViewModel,
    audioTracks: List<Track>,
    videos: List<Track>,
    liveBroadcasts: List<LiveBroadcastSession>,
    favoriteIds: Set<String>,
    playerSnapshot: PlayerSnapshot,
    featuredTitle: String,
    loadingCatalog: Boolean,
    catalogError: String? = null,
    soundstageViewAllOpen: Boolean = false,
    onToggleSoundstageViewAll: (Boolean) -> Unit = {}
) {
    val palette = LocalKamweflexColors.current
    val canvasCardWidthDp = (LocalConfiguration.current.screenWidthDp - 28).coerceAtLeast(280)
    var selectedGenre by remember { mutableStateOf("All") }
    var useGrid by remember { mutableStateOf(true) }
    var showAllReleases by remember(selectedGenre) { mutableStateOf(false) }

    val filteredAudio = remember(audioTracks, selectedGenre) {
        audioTracks.filter { matchesKamweflexGenreFilter(it.genre, selectedGenre) }
    }

    // Spotlight is reserved for tracks explicitly selected as featured or trending.
    // Latest Releases remains the full approved catalog below, so the sections stay distinct.
    val canvasMusicTracks = remember(audioTracks) {
        audioTracks
            .filter { it.resolvedCanvasUrl.isNotBlank() && !it.isVideo }
            .distinctBy { it.id }
            .take(8)
    }

    val soundstageTracks = remember(audioTracks) {
        audioTracks
            .filter { it.isFeatured || it.isTrending }
            .distinctBy { it.id }
            .take(14)
    }

    val quickShortcuts = remember(audioTracks) {
        audioTracks.take(4)
    }

    val featuredTrack = remember(audioTracks) {
        audioTracks.firstOrNull { it.isFeatured }
            ?: audioTracks.maxByOrNull { it.streams }
    }

    val topTrending = remember(audioTracks) {
        audioTracks.sortedByDescending { it.streams }.take(5)
    }

    if (soundstageViewAllOpen) {
        LazyColumn(
            contentPadding = PaddingValues(bottom = 110.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            modifier = Modifier
                .fillMaxSize()
                .background(palette.background)
                .padding(horizontal = 14.dp)
        ) {
            item {
                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "KAMWEFLEX OFFICIAL SOUNDSTAGE",
                            color = palette.primaryAccent,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 1.sp
                        )
                        Text(
                            text = "Soundstage Tracks (${soundstageTracks.size})",
                            color = palette.textPrimary,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 20.sp
                        )
                    }
                    TextButton(onClick = { onToggleSoundstageViewAll(false) }) {
                        Text("Back to Home", color = palette.primaryAccent, fontWeight = FontWeight.Bold)
                    }
                }
            }
            items(soundstageTracks, key = { "ss_list_${it.id}" }) { track ->
                KamweflexSongListRow(
                    track = track,
                    isActive = playerSnapshot.currentTrack?.id == track.id,
                    isPlaying = playerSnapshot.isPlaying,
                    isFavorite = favoriteIds.contains(track.id),
                    onPlay = { vm.playTrack(track) },
                    onToggleFavorite = { vm.toggleFavorite(track) },
                    onDownload = { vm.downloadTrack(track) },
                    onQueueNext = {
                        KamweflexPlaybackBus.addToQueue(track, playNext = true)
                        vm.pushToast("\"${track.title}\" queued next.", ToastTone.SUCCESS)
                    },
                    onAddToPlaylist = { vm.openPlaylistPicker(track) },
                    onShare = { vm.shareTrack(track) },
                    onArtistClick = { vm.openArtistProfile(track.uploaderId, track.artistName) }
                )
            }
        }
        return
    }

    LazyColumn(
        contentPadding = PaddingValues(bottom = 110.dp),
        verticalArrangement = Arrangement.spacedBy(18.dp),
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
    ) {
        // 1. Spotify Top Greeting + Interactive Pill Filters
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(
                                palette.primaryAccent.copy(alpha = if (palette.isDark) 0.18f else 0.10f),
                                palette.background
                            )
                        )
                    )
                    .padding(top = 12.dp, bottom = 4.dp)
            ) {
                Text(
                    text = spotifyGreeting(),
                    color = palette.textPrimary,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 24.sp,
                    letterSpacing = (-0.5).sp,
                    modifier = Modifier.padding(horizontal = 14.dp)
                )
                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(horizontal = 14.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    HOME_GENRE_FILTERS.forEach { genre ->
                        val active = selectedGenre == genre
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                                .clickable { selectedGenre = genre }
                                .padding(horizontal = 14.dp, vertical = 7.dp)
                        ) {
                            Text(
                                text = genre,
                                color = if (active) Color.Black else palette.textPrimary,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 12.sp
                            )
                        }
                    }
                }
            }
        }

        // 2. Spotify Quick-Access 2x2 Compact Shortcut Tiles
        if (quickShortcuts.isNotEmpty() && selectedGenre == "All") {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    quickShortcuts.chunked(2).forEach { pair ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            pair.forEach { shortcut ->
                                val isCur = playerSnapshot.currentTrack?.id == shortcut.id
                                Row(
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(54.dp)
                                        .clip(RoundedCornerShape(6.dp))
                                        .background(palette.surfaceElevated)
                                        .clickable { vm.playTrack(shortcut) },
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(54.dp)
                                            .background(palette.surface),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        if (shortcut.resolvedCoverUrl.isNotBlank()) {
                                            AsyncImage(
                                                model = shortcut.resolvedCoverUrl,
                                                contentDescription = shortcut.title,
                                                modifier = Modifier.fillMaxSize(),
                                                contentScale = ContentScale.Crop
                                            )
                                        } else {
                                            Image(
                                                painter = painterResource(id = R.drawable.kamweflex_logo),
                                                contentDescription = shortcut.title,
                                                modifier = Modifier.size(30.dp)
                                            )
                                        }
                                    }
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        text = shortcut.title,
                                        color = if (isCur) palette.primaryAccent else palette.textPrimary,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 12.sp,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier
                                            .weight(1f)
                                            .padding(end = 8.dp)
                                    )
                                }
                            }
                            if (pair.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                }
            }
        }

        // 3. Featured Release Card
        if (featuredTrack != null) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(palette.surface)
                        .clickable { vm.playTrack(featuredTrack, expandPlayer = true) }
                        .padding(14.dp)
                ) {
                    Text(
                        text = featuredTitle.ifBlank { "FEATURED RELEASE" }.uppercase(),
                        color = palette.primaryAccent,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        letterSpacing = 1.sp
                    )
                    Spacer(Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(112.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(palette.surfaceElevated),
                            contentAlignment = Alignment.Center
                        ) {
                            if (featuredTrack.resolvedCoverUrl.isNotBlank()) {
                                AsyncImage(
                                    model = featuredTrack.resolvedCoverUrl,
                                    contentDescription = featuredTrack.title,
                                    modifier = Modifier.fillMaxSize(),
                                    contentScale = ContentScale.Fit
                                )
                            } else {
                                Image(
                                    painter = painterResource(id = R.drawable.kamweflex_logo),
                                    contentDescription = featuredTrack.title,
                                    modifier = Modifier.size(62.dp),
                                    contentScale = ContentScale.Fit
                                )
                            }
                        }
                        Spacer(Modifier.width(14.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = featuredTrack.title,
                                color = palette.textPrimary,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 18.sp,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                            Spacer(Modifier.height(3.dp))
                            Text(
                                text = featuredTrack.artistDisplay,
                                color = palette.textMuted,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 13.sp,
                                maxLines = 1,
                                modifier = Modifier.clickable {
                                    vm.openArtistProfile(featuredTrack.uploaderId, featuredTrack.artistName)
                                }
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = "${featuredTrack.genre} · ${formatCompactCount(featuredTrack.streams)} plays · 320kbps",
                                color = palette.textMuted,
                                fontSize = 11.sp
                            )
                            Spacer(Modifier.height(10.dp))
                            Button(
                                onClick = { vm.playTrack(featuredTrack, expandPlayer = true) },
                                shape = RoundedCornerShape(50),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = palette.primaryAccent,
                                    contentColor = Color.Black
                                ),
                                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
                                modifier = Modifier.height(34.dp)
                            ) {
                                Icon(Icons.Default.PlayArrow, null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Play", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }

        // Canvas Music: muted looping visual previews paired with native ExoPlayer music playback.
        if (canvasMusicTracks.isNotEmpty()) {
            item {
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
                            text = "Music paired with looping visuals",
                            color = palette.textMuted,
                            fontSize = 11.sp
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    val canvasListState = rememberLazyListState()
                    val centeredCanvasKey by remember(canvasListState) {
                        derivedStateOf {
                            val layout = canvasListState.layoutInfo
                            val viewportCenter = (layout.viewportStartOffset + layout.viewportEndOffset) / 2
                            val nearest = layout.visibleItemsInfo.minByOrNull { item ->
                                abs((item.offset + item.size / 2) - viewportCenter)
                            }
                            nearest?.key?.toString()
                        }
                    }
                    LazyRow(
                        state = canvasListState,
                        contentPadding = PaddingValues(horizontal = 14.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        items(canvasMusicTracks, key = { "canvas_music_${it.id}" }) { track ->
                            CanvasMusicPreviewCard(
                                track = track,
                                isActive = playerSnapshot.currentTrack?.id == track.id,
                                isPlaying = playerSnapshot.isPlaying,
                                isPreviewActive = centeredCanvasKey == "canvas_music_${track.id}",
                                onPlay = { vm.playTrack(track, expandPlayer = true) },
                                palette = palette,
                                cardWidthDp = canvasCardWidthDp
                            )
                        }
                    }
                }
            }
        }

        // 3B. Kamweflex Official Soundstage Horizontal Shelf + View All
        if (soundstageTracks.isNotEmpty()) {
            item {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "KAMWEFLEX OFFICIAL SOUNDSTAGE",
                                color = palette.primaryAccent,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                letterSpacing = 0.8.sp
                            )
                            Text(
                                text = "Curated Spotlight Picks",
                                color = palette.textPrimary,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 18.sp
                            )
                        }
                        TextButton(onClick = { onToggleSoundstageViewAll(true) }) {
                            Text(
                                text = "View All",
                                color = palette.primaryAccent,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = 14.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(soundstageTracks, key = { "ss_${it.id}" }) { track ->
                            Box(modifier = Modifier.width(156.dp)) {
                                KamweflexSongGridCard(
                                    track = track,
                                    isActive = playerSnapshot.currentTrack?.id == track.id,
                                    isPlaying = playerSnapshot.isPlaying,
                                    isFavorite = favoriteIds.contains(track.id),
                                    onPlay = { vm.playTrack(track) },
                                    onToggleFavorite = { vm.toggleFavorite(track) },
                                    onDownload = { vm.downloadTrack(track) },
                                    onAddToPlaylist = { vm.openPlaylistPicker(track) },
                                    onQueueNext = {
                                        KamweflexPlaybackBus.addToQueue(track, playNext = true)
                                        vm.pushToast("\"${track.title}\" queued next.", ToastTone.SUCCESS)
                                    },
                                    onShare = { vm.shareTrack(track) },
                                    onArtistClick = { vm.openArtistProfile(track.uploaderId, track.artistName) }
                                )
                            }
                        }
                    }
                }
            }
        }

        // 4. Latest New Releases Catalog (5 initial + More button)
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = if (selectedGenre == "All") "Latest Releases" else "$selectedGenre",
                    color = palette.textPrimary,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 19.sp
                )
                IconButton(onClick = { useGrid = !useGrid }, modifier = Modifier.size(32.dp)) {
                    Icon(
                        if (useGrid) Icons.Default.ViewList else Icons.Default.GridView,
                        contentDescription = "Toggle Layout",
                        tint = palette.textMuted
                    )
                }
            }
        }

        if (loadingCatalog && filteredAudio.isEmpty()) {
            item {
                HomeCatalogLoadingFlash(palette = palette)
            }
        } else if (filteredAudio.isEmpty()) {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 8.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(palette.surface)
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (!catalogError.isNullOrBlank()) {
                        Text(
                            text = "Could not load Kamweflex catalog",
                            color = palette.textPrimary,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 15.sp
                        )
                        Text(
                            text = catalogError,
                            color = palette.textMuted,
                            fontSize = 12.sp
                        )
                        Button(
                            onClick = { vm.retryCatalogSync() },
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = palette.primaryAccent,
                                contentColor = Color.Black
                            ),
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)
                        ) {
                            Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Retry Sync", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                        }
                    } else if (audioTracks.isEmpty()) {
                        Text(
                            text = "No releases synced yet.",
                            color = palette.textPrimary,
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp
                        )
                        Text(
                            text = "Tap Refresh Catalog to pull the latest approved songs and videos from Kamweflex Cloud.",
                            color = palette.textMuted,
                            fontSize = 12.sp
                        )
                        Button(
                            onClick = { vm.retryCatalogSync() },
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = palette.primaryAccent,
                                contentColor = Color.Black
                            ),
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)
                        ) {
                            Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Refresh Catalog", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                        }
                    } else {
                        Text(
                            text = "No approved songs match \"$selectedGenre\" yet.",
                            color = palette.textMuted,
                            fontSize = 13.sp
                        )
                        TextButton(
                            onClick = { selectedGenre = "All" },
                            contentPadding = PaddingValues(horizontal = 0.dp, vertical = 4.dp)
                        ) {
                            Text("Show All Genres", color = palette.primaryAccent, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }
                }
            }
        } else {
            val displayedReleases = if (showAllReleases) filteredAudio else filteredAudio.take(5)
            if (useGrid) {
                val rows = displayedReleases.chunked(2)
                items(rows) { pair ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        pair.forEach { track ->
                            Box(modifier = Modifier.weight(1f)) {
                                KamweflexSongGridCard(
                                    track = track,
                                    isActive = playerSnapshot.currentTrack?.id == track.id,
                                    isPlaying = playerSnapshot.isPlaying,
                                    isFavorite = favoriteIds.contains(track.id),
                                    onPlay = { vm.playTrack(track) },
                                    onToggleFavorite = { vm.toggleFavorite(track) },
                                    onDownload = { vm.downloadTrack(track) },
                                    onAddToPlaylist = { vm.openPlaylistPicker(track) },
                                    onQueueNext = {
                                        KamweflexPlaybackBus.addToQueue(track, playNext = true)
                                        vm.pushToast("\"${track.title}\" queued next.", ToastTone.SUCCESS)
                                    },
                                    onShare = { vm.shareTrack(track) },
                                    onArtistClick = { vm.openArtistProfile(track.uploaderId, track.artistName) }
                                )
                            }
                        }
                        if (pair.size == 1) Spacer(Modifier.weight(1f))
                    }
                }
            } else {
                items(displayedReleases, key = { it.id }) { track ->
                    Box(modifier = Modifier.padding(horizontal = 14.dp)) {
                        KamweflexSongListRow(
                            track = track,
                            isActive = playerSnapshot.currentTrack?.id == track.id,
                            isPlaying = playerSnapshot.isPlaying,
                            isFavorite = favoriteIds.contains(track.id),
                            onPlay = { vm.playTrack(track) },
                            onToggleFavorite = { vm.toggleFavorite(track) },
                            onDownload = { vm.downloadTrack(track) },
                            onQueueNext = {
                                KamweflexPlaybackBus.addToQueue(track, playNext = true)
                                vm.pushToast("\"${track.title}\" queued next.", ToastTone.SUCCESS)
                            },
                            onAddToPlaylist = { vm.openPlaylistPicker(track) },
                            onShare = { vm.shareTrack(track) },
                            onArtistClick = { vm.openArtistProfile(track.uploaderId, track.artistName) }
                        )
                    }
                }
            }
            if (filteredAudio.size > 5 && !showAllReleases) {
                item {
                    Button(
                        onClick = { showAllReleases = true },
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = palette.surfaceElevated,
                            contentColor = palette.primaryAccent
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp)
                    ) {
                        Text(
                            text = "More (${filteredAudio.size - 5} more releases)",
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 13.sp
                        )
                    }
                }
            }
        }

        // 5. Trending Top 5 Chart
        if (topTrending.isNotEmpty()) {
            item {
                Text(
                    text = "Trending Charts",
                    color = palette.textPrimary,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 19.sp,
                    modifier = Modifier.padding(horizontal = 14.dp)
                )
            }
            itemsIndexed(topTrending, key = { _, t -> "trend_${t.id}" }) { idx, track ->
                Box(modifier = Modifier.padding(horizontal = 14.dp)) {
                    KamweflexSongListRow(
                        track = track,
                        indexBadge = "${idx + 1}",
                        isActive = playerSnapshot.currentTrack?.id == track.id,
                        isPlaying = playerSnapshot.isPlaying,
                        isFavorite = favoriteIds.contains(track.id),
                        onPlay = { vm.playTrack(track) },
                        onToggleFavorite = { vm.toggleFavorite(track) },
                        onDownload = { vm.downloadTrack(track) },
                        onQueueNext = {
                            KamweflexPlaybackBus.addToQueue(track, playNext = true)
                            vm.pushToast("\"${track.title}\" queued next.", ToastTone.SUCCESS)
                        },
                        onAddToPlaylist = { vm.openPlaylistPicker(track) },
                        onShare = { vm.shareTrack(track) },
                        onArtistClick = { vm.openArtistProfile(track.uploaderId, track.artistName) }
                    )
                }
            }
        }

        // 6. Live TV Spotlight (Visible only when at least one artist broadcast is actively live)
        if (liveBroadcasts.isNotEmpty()) {
            item {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Live TV Stages",
                            color = palette.textPrimary,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 19.sp
                        )
                        TextButton(onClick = { vm.navigateTo(KamweflexPage.LIVE_TV) }) {
                            Text("Show all", color = palette.textMuted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = 14.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(liveBroadcasts, key = { it.id }) { room ->
                            Column(
                                modifier = Modifier
                                    .width(210.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(palette.surface)
                                    .clickable { vm.joinLiveBroadcast(room.id) }
                                    .padding(12.dp)
                            ) {
                                Text(
                                    text = "LIVE · ${room.viewerCount} watching",
                                    color = palette.primaryAccent,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = room.title,
                                    color = palette.textPrimary,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${room.artistName} · ${room.genre}",
                                    color = palette.textMuted,
                                    fontSize = 11.sp,
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }
            }
        }

        // 7. Music Videos Carousel
        if (videos.isNotEmpty()) {
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Music Videos",
                        color = palette.textPrimary,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 19.sp
                    )
                    TextButton(onClick = { vm.navigateTo(KamweflexPage.VIDEOS) }) {
                        Text("Show all", color = palette.textMuted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
            item {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 14.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(videos.take(10), key = { "vid_${it.id}" }) { vid ->
                        Box(modifier = Modifier.width(170.dp)) {
                            KamweflexSongGridCard(
                                track = vid,
                                isActive = false,
                                isPlaying = false,
                                isFavorite = favoriteIds.contains(vid.id),
                                onPlay = { vm.playVideo(vid) },
                                onToggleFavorite = { vm.toggleFavorite(vid) },
                                onDownload = { vm.downloadTrack(vid) },
                                onAddToPlaylist = {},
                                onQueueNext = {},
                                onShare = { vm.shareTrack(vid) },
                                onArtistClick = { vm.openArtistProfile(vid.uploaderId, vid.artistName) }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SearchScreen(
    vm: KamweflexViewModel,
    allApproved: List<Track>,
    favoriteIds: Set<String>,
    playerSnapshot: PlayerSnapshot
) {
    val palette = LocalKamweflexColors.current
    var query by remember { mutableStateOf("") }
    var genreFilter by remember { mutableStateOf("All") }

    val results = remember(allApproved, query, genreFilter) {
        val q = query.trim().lowercase()
        allApproved.filter { track ->
            val genreOk = matchesKamweflexGenreFilter(track.genre, genreFilter)
            val queryOk = q.isEmpty() ||
                track.title.lowercase().contains(q) ||
                track.artistName.lowercase().contains(q) ||
                track.album.lowercase().contains(q) ||
                track.genre.lowercase().contains(q)
            genreOk && queryOk
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
            .padding(horizontal = 14.dp)
    ) {
        Spacer(Modifier.height(10.dp))
        Text("Search", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 24.sp)
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            placeholder = { Text("What do you want to listen to?") },
            leadingIcon = { Icon(Icons.Default.Search, null, tint = palette.textPrimary) },
            singleLine = true,
            shape = RoundedCornerShape(10.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = palette.surfaceElevated,
                unfocusedContainerColor = palette.surfaceElevated,
                focusedBorderColor = palette.primaryAccent,
                unfocusedBorderColor = Color.Transparent,
                focusedTextColor = palette.textPrimary,
                unfocusedTextColor = palette.textPrimary
            ),
            modifier = Modifier.fillMaxWidth()
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            HOME_GENRE_FILTERS.forEach { g ->
                val active = genreFilter == g
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                        .clickable { genreFilter = g }
                        .padding(horizontal = 14.dp, vertical = 6.dp)
                ) {
                    Text(
                        text = g,
                        color = if (active) Color.Black else palette.textPrimary,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 12.sp
                    )
                }
            }
        }

        LazyColumn(
            verticalArrangement = Arrangement.spacedBy(10.dp),
            contentPadding = PaddingValues(bottom = 110.dp),
            modifier = Modifier.weight(1f)
        ) {
            if (query.isBlank() && genreFilter == "All") {
                item {
                    Text(
                        text = "Browse All",
                        color = palette.textPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                        modifier = Modifier.padding(vertical = 4.dp)
                    )
                }
                items(BROWSE_CATEGORY_CARDS.chunked(2)) { pair ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        pair.forEach { (catName, catColor) ->
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .height(78.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(catColor)
                                    .clickable { genreFilter = catName }
                                    .padding(12.dp),
                                contentAlignment = Alignment.TopStart
                            ) {
                                Text(
                                    text = if (catName == "All") "All Genres" else catName,
                                    color = Color.White,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 16.sp
                                )
                            }
                        }
                    }
                }
                item {
                    Text(
                        text = "Catalog Tracks",
                        color = palette.textPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                        modifier = Modifier.padding(top = 8.dp)
                    )
                }
            }
            items(results, key = { it.id }) { track ->
                KamweflexSongListRow(
                    track = track,
                    isActive = playerSnapshot.currentTrack?.id == track.id,
                    isPlaying = playerSnapshot.isPlaying,
                    isFavorite = favoriteIds.contains(track.id),
                    onPlay = { vm.playTrack(track) },
                    onToggleFavorite = { vm.toggleFavorite(track) },
                    onDownload = { vm.downloadTrack(track) },
                    onQueueNext = { KamweflexPlaybackBus.addToQueue(track, true) },
                    onAddToPlaylist = { vm.openPlaylistPicker(track) },
                    onShare = { vm.shareTrack(track) },
                    onArtistClick = { vm.openArtistProfile(track.uploaderId, track.artistName) }
                )
            }
        }
    }
}

@Composable
fun LibraryScreen(
    vm: KamweflexViewModel,
    audioTracks: List<Track>,
    favoriteIds: Set<String>,
    playlists: List<UserPlaylist>,
    offlineTracks: List<OfflineCachedTrack>,
    playerSnapshot: PlayerSnapshot
) {
    val palette = LocalKamweflexColors.current
    val scope = rememberCoroutineScope()
    var tab by remember { mutableStateOf("favorites") }
    var newPlaylistName by remember { mutableStateOf("") }

    val favoriteTracks = remember(audioTracks, favoriteIds) {
        audioTracks.filter { favoriteIds.contains(it.id) }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
            .padding(horizontal = 14.dp)
    ) {
        Spacer(Modifier.height(10.dp))
        Text("Your Library", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 24.sp)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf(
                "favorites" to "Liked (${favoriteTracks.size})",
                "playlists" to "Playlists (${playlists.size})",
                "offline" to "Offline (${offlineTracks.size})"
            ).forEach { (id, label) ->
                val active = tab == id
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(50))
                        .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                        .clickable { tab = id }
                        .padding(vertical = 8.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = label,
                        color = if (active) Color.Black else palette.textPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 11.sp,
                        maxLines = 1
                    )
                }
            }
        }

        when (tab) {
            "favorites" -> {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(bottom = 110.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    if (favoriteTracks.isEmpty()) {
                        item {
                            Text(
                                text = "Tap the heart icon on any track to sync it to your Liked Songs across Android & Web.",
                                color = palette.textMuted,
                                fontSize = 13.sp,
                                modifier = Modifier.padding(16.dp)
                            )
                        }
                    } else {
                        items(favoriteTracks, key = { it.id }) { track ->
                            KamweflexSongListRow(
                                track = track,
                                isActive = playerSnapshot.currentTrack?.id == track.id,
                                isPlaying = playerSnapshot.isPlaying,
                                isFavorite = true,
                                onPlay = { vm.playTrack(track) },
                                onToggleFavorite = { vm.toggleFavorite(track) },
                                onDownload = { vm.downloadTrack(track) },
                                onQueueNext = { KamweflexPlaybackBus.addToQueue(track, true) },
                                onAddToPlaylist = { vm.openPlaylistPicker(track) },
                                onShare = { vm.shareTrack(track) },
                                onArtistClick = { vm.openArtistProfile(track.uploaderId, track.artistName) }
                            )
                        }
                    }
                }
            }

            "playlists" -> {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = newPlaylistName,
                        onValueChange = { newPlaylistName = it },
                        placeholder = { Text("New playlist name") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    Spacer(Modifier.width(8.dp))
                    Button(
                        onClick = {
                            if (vm.currentUser.value == null) {
                                vm.openAuthModal(true)
                                return@Button
                            }
                            val name = newPlaylistName.trim()
                            if (name.isNotEmpty()) {
                                scope.launch {
                                    if (vm.repository.createPlaylist(name)) {
                                        newPlaylistName = ""
                                        vm.pushToast("Playlist \"$name\" created!", ToastTone.SUCCESS)
                                    }
                                }
                            }
                        },
                        shape = CircleShape,
                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
                    ) {
                        Icon(Icons.Default.Add, null)
                    }
                }
                Spacer(Modifier.height(10.dp))
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(bottom = 110.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    items(playlists, key = { it.id }) { pl ->
                        val plTracks = audioTracks.filter { pl.trackIds.contains(it.id) }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(palette.surface)
                                .clickable {
                                    if (plTracks.isNotEmpty()) {
                                        KamweflexPlaybackBus.playTrack(plTracks.first(), plTracks)
                                    } else {
                                        vm.pushToast("This playlist has no tracks yet.", ToastTone.INFO)
                                    }
                                }
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(pl.name, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                Text("${plTracks.size} tracks", color = palette.textMuted, fontSize = 12.sp)
                            }
                            IconButton(onClick = {
                                scope.launch { vm.repository.deletePlaylist(pl.id) }
                            }) {
                                Icon(Icons.Default.Delete, contentDescription = "Delete", tint = palette.danger)
                            }
                        }
                    }
                }
            }

            else -> {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(bottom = 110.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    item {
                        Text(
                            text = "Kamweflex automatically caches your last 2 listened tracks for offline playback.",
                            color = palette.textMuted,
                            fontSize = 12.sp,
                            modifier = Modifier.padding(vertical = 6.dp)
                        )
                    }
                    items(offlineTracks, key = { it.id }) { cached ->
                        val matched = audioTracks.firstOrNull { it.id == cached.id } ?: Track(
                            id = cached.id,
                            title = cached.title,
                            artistName = cached.artistName,
                            coverUrl = cached.coverUrl,
                            audioUrl = cached.localFilePath
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(palette.surface)
                                .clickable { KamweflexPlaybackBus.playTrack(matched, listOf(matched)) }
                                .padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.DownloadDone, null, tint = palette.primaryAccent)
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(cached.title, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                Text("${cached.artistName} · ${(cached.sizeBytes / 1024L)} KB cached", color = palette.textMuted, fontSize = 11.sp)
                            }
                            IconButton(onClick = { KamweflexMediaCache.removeOfflineTrack(cached.id) }) {
                                Icon(Icons.Default.Delete, null, tint = palette.textMuted)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun AlbumsScreen(
    vm: KamweflexViewModel,
    audioTracks: List<Track>,
    selectedAlbum: String?,
    favoriteIds: Set<String>,
    playerSnapshot: PlayerSnapshot
) {
    val palette = LocalKamweflexColors.current
    val grouped = remember(audioTracks) {
        audioTracks
            .groupBy { it.album.ifBlank { "${it.artistName} — Singles" } }
            .entries
            .toList()
    }
    val focused = if (!selectedAlbum.isNullOrBlank()) {
        grouped.firstOrNull { it.key.equals(selectedAlbum, ignoreCase = true) }
    } else null

    LazyColumn(
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
    ) {
        if (focused != null) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(focused.key, color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
                    TextButton(onClick = { vm.openAlbum(null) }) {
                        Text("All Albums", color = palette.primaryAccent, fontWeight = FontWeight.Bold)
                    }
                }
            }
            items(focused.value, key = { it.id }) { tr ->
                KamweflexSongListRow(
                    track = tr,
                    isActive = playerSnapshot.currentTrack?.id == tr.id,
                    isPlaying = playerSnapshot.isPlaying,
                    isFavorite = favoriteIds.contains(tr.id),
                    onPlay = { vm.playTrack(tr) },
                    onToggleFavorite = { vm.toggleFavorite(tr) },
                    onDownload = { vm.downloadTrack(tr) },
                    onQueueNext = { KamweflexPlaybackBus.addToQueue(tr, true) },
                    onAddToPlaylist = { vm.openPlaylistPicker(tr) },
                    onShare = { vm.shareTrack(tr) },
                    onArtistClick = { vm.openArtistProfile(tr.uploaderId, tr.artistName) }
                )
            }
        } else {
            item {
                Text("Albums & Collections", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 22.sp)
            }
            items(grouped, key = { it.key }) { (albumTitle, itemsList) ->
                val lead = itemsList.first()
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(palette.surface)
                        .clickable { vm.openAlbum(albumTitle) }
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(56.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .background(palette.surfaceElevated),
                        contentAlignment = Alignment.Center
                    ) {
                        if (lead.resolvedCoverUrl.isNotBlank()) {
                            AsyncImage(
                                model = lead.resolvedCoverUrl,
                                contentDescription = albumTitle,
                                modifier = Modifier.fillMaxSize(),
                                contentScale = ContentScale.Crop
                            )
                        } else {
                            Icon(Icons.Default.Album, null, tint = palette.primaryAccent)
                        }
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(albumTitle, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 1)
                        Text("${lead.artistName} · ${itemsList.size} tracks", color = palette.textMuted, fontSize = 12.sp)
                    }
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(CircleShape)
                            .background(palette.primaryAccent),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.PlayArrow, null, tint = Color.Black)
                    }
                }
            }
        }
        item { Spacer(Modifier.height(100.dp)) }
    }
}

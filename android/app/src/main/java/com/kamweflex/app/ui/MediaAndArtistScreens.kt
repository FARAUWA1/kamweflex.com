package com.kamweflex.app.ui

import android.content.Intent

import androidx.annotation.OptIn
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
import coil.compose.AsyncImage
import com.kamweflex.app.BuildConfig
import com.kamweflex.app.KAMWEFLEX_GENRES
import com.kamweflex.app.KamweflexMediaCache
import com.kamweflex.app.KamweflexPlaybackBus
import com.kamweflex.app.KamweflexViewModel
import com.kamweflex.app.PlayerSnapshot
import com.kamweflex.app.R
import com.kamweflex.app.SocialPostCommentItem
import com.kamweflex.app.SocialPostItem
import com.kamweflex.app.Track
import com.kamweflex.app.UserPublicProfile
import com.kamweflex.app.buildKamweflexWebPostUrl
import com.kamweflex.app.formatCompactCount
import kotlinx.coroutines.launch

@Composable
fun VideosScreen(
    vm: KamweflexViewModel,
    videos: List<Track>,
    favoriteIds: Set<String>
) {
    val palette = LocalKamweflexColors.current
    var selectedGenre by remember { mutableStateOf("All") }
    val videoGenres = remember { listOf("All") + KAMWEFLEX_GENRES }
    val filteredVideos = remember(videos, selectedGenre) {
        if (selectedGenre == "All") videos
        else videos.filter { it.genre.equals(selectedGenre, ignoreCase = true) }
    }

    LazyColumn(
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
    ) {
        item {
            Text(
                text = "Music Videos (${filteredVideos.size})",
                color = palette.textPrimary,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 22.sp
            )
            Spacer(Modifier.height(10.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                videoGenres.forEach { genre ->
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
        if (filteredVideos.isEmpty()) {
            item {
                Text(
                    text = "No approved videos match \"$selectedGenre\" yet.",
                    color = palette.textMuted,
                    fontSize = 13.sp,
                    modifier = Modifier.padding(vertical = 12.dp)
                )
            }
        } else {
            items(filteredVideos, key = { it.id }) { vid ->
                KamweflexSongListRow(
                    track = vid,
                    isActive = false,
                    isPlaying = false,
                    isFavorite = favoriteIds.contains(vid.id),
                    onPlay = { vm.playVideo(vid) },
                    onToggleFavorite = { vm.toggleFavorite(vid) },
                    onDownload = { vm.downloadTrack(vid) },
                    onQueueNext = {},
                    onAddToPlaylist = {},
                    onShare = { vm.shareTrack(vid) },
                    onArtistClick = { vm.openArtistProfile(vid.uploaderId, vid.artistName) }
                )
            }
        }
        item { Spacer(Modifier.height(100.dp)) }
    }
}

@OptIn(UnstableApi::class)
@Composable
fun NativeHdVideoPlayerDialog(
    video: Track,
    isFavorite: Boolean,
    onClose: () -> Unit,
    onToggleFavorite: () -> Unit,
    onDownload: () -> Unit,
    onShare: () -> Unit
) {
    val context = LocalContext.current
    val palette = LocalKamweflexColors.current
    val videoUrl = video.resolvedVideoUrl

    val exo = remember(video.id, videoUrl) {
        val factory = KamweflexMediaCache.getMediaSourceDataSourceFactory(context)
        ExoPlayer.Builder(context)
            .setMediaSourceFactory(DefaultMediaSourceFactory(factory))
            .build().apply {
                if (videoUrl.isNotBlank()) {
                    setMediaItem(MediaItem.fromUri(videoUrl))
                    prepare()
                    playWhenReady = true
                }
            }
    }

    var isBuffering by remember(video.id, videoUrl) { mutableStateOf(videoUrl.isNotBlank()) }
    var playbackError by remember(video.id, videoUrl) {
        mutableStateOf(if (videoUrl.isBlank()) "Video source is unavailable." else null)
    }

    DisposableEffect(exo) {
        val listener = object : Player.Listener {
            override fun onPlaybackStateChanged(playbackState: Int) {
                isBuffering = playbackState == Player.STATE_BUFFERING
                if (playbackState == Player.STATE_READY) {
                    playbackError = null
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                isBuffering = false
                playbackError = "Unable to play this video right now. Check your connection and try again."
            }
        }
        exo.addListener(listener)
        onDispose {
            exo.removeListener(listener)
            exo.release()
        }
    }

    Dialog(
        onDismissRequest = onClose,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)
    ) {
        Surface(color = Color(0xFF000000), modifier = Modifier.fillMaxSize()) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .statusBarsPadding()
                    .displayCutoutPadding()
                    .navigationBarsPadding()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = video.title,
                            color = Color.White,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "${video.artistDisplay} · HD Music Video",
                            color = palette.primaryAccent,
                            fontSize = 12.sp
                        )
                    }
                    IconButton(onClick = onToggleFavorite) {
                        Icon(
                            if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                            contentDescription = "Favorite",
                            tint = if (isFavorite) palette.primaryAccent else Color.White
                        )
                    }
                    IconButton(onClick = onDownload) {
                        Icon(Icons.Default.Download, contentDescription = "Download", tint = Color.White)
                    }
                    IconButton(onClick = onShare) {
                        Icon(Icons.Default.Share, contentDescription = "Share", tint = Color.White)
                    }
                    IconButton(onClick = onClose) {
                        Icon(Icons.Default.Close, contentDescription = "Close", tint = Color.White)
                    }
                }

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .background(Color.Black),
                    contentAlignment = Alignment.Center
                ) {
                    AndroidView(
                        factory = { ctx ->
                            PlayerView(ctx).apply {
                                player = exo
                                useController = true
                            }
                        },
                        modifier = Modifier.fillMaxSize()
                    )
                    if (isBuffering && playbackError == null) {
                        CircularProgressIndicator(
                            color = palette.primaryAccent,
                            strokeWidth = 3.dp,
                            modifier = Modifier.size(40.dp)
                        )
                    }
                    playbackError?.let { msg ->
                        Box(
                            modifier = Modifier
                                .padding(horizontal = 24.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color(0xDD181818))
                                .padding(16.dp)
                        ) {
                            Text(
                                text = msg,
                                color = Color.White,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ArtistProfileScreen(
    vm: KamweflexViewModel,
    artistUid: String,
    artistName: String,
    allUsers: List<UserPublicProfile>,
    allTracks: List<Track>,
    followedIds: Set<String>,
    favoriteIds: Set<String>,
    playerSnapshot: PlayerSnapshot
) {
    val palette = LocalKamweflexColors.current
    val scope = rememberCoroutineScope()

    val artistProfile = remember(allUsers, artistUid, artistName) {
        allUsers.firstOrNull { it.uid == artistUid }
            ?: allUsers.firstOrNull { it.effectiveName.equals(artistName, ignoreCase = true) }
    }
    val artistTracks = remember(allTracks, artistUid, artistName) {
        allTracks.filter {
            it.status == "approved" &&
                ((artistUid.isNotBlank() && it.uploaderId == artistUid) ||
                    it.artistName.equals(artistName, ignoreCase = true))
        }
    }
    val effectiveUid = artistProfile?.uid ?: artistUid
    val isFollowed = effectiveUid.isNotBlank() && followedIds.contains(effectiveUid)
    val coverFallback = artistProfile?.resolvedAvatarUrl?.takeIf { it.isNotBlank() }
        ?: artistTracks.firstOrNull()?.resolvedCoverUrl.orEmpty()

    LazyColumn(
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
    ) {
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(palette.surface)
                    .padding(14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(72.dp)
                        .clip(CircleShape)
                        .background(palette.surfaceElevated),
                    contentAlignment = Alignment.Center
                ) {
                    if (coverFallback.isNotBlank()) {
                        AsyncImage(
                            model = coverFallback,
                            contentDescription = artistName,
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Crop
                        )
                    } else {
                        Image(
                            painter = painterResource(id = R.drawable.kamweflex_logo),
                            contentDescription = artistName,
                            modifier = Modifier.size(44.dp)
                        )
                    }
                }
                Spacer(Modifier.width(14.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = artistProfile?.effectiveName ?: artistName,
                            color = palette.textPrimary,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 19.sp
                        )
                        if (artistProfile?.artistVerified == true) {
                            Spacer(Modifier.width(5.dp))
                            Icon(Icons.Default.Verified, null, tint = palette.primaryAccent, modifier = Modifier.size(16.dp))
                        }
                    }
                    Text(
                        text = "${artistTracks.size} releases · ${formatCompactCount(artistTracks.sumOf { it.streams })} total plays",
                        color = palette.textMuted,
                        fontSize = 12.sp
                    )
                    if (!artistProfile?.bio.isNullOrBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(artistProfile!!.bio, color = palette.textMuted, fontSize = 12.sp, maxLines = 3)
                    }
                }
            }
        }

        if (effectiveUid.isNotBlank()) {
            item {
                Button(
                    onClick = {
                        if (vm.currentUser.value == null) {
                            vm.openAuthModal(true)
                            return@Button
                        }
                        scope.launch {
                            vm.repository.toggleFollowArtist(effectiveUid, artistName)
                        }
                    },
                    shape = RoundedCornerShape(50),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isFollowed) palette.surfaceElevated else palette.primaryAccent,
                        contentColor = if (isFollowed) palette.textPrimary else Color.Black
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Default.PersonAdd, null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(if (isFollowed) "Following" else "Follow", fontWeight = FontWeight.Bold)
                }
            }
        }

        items(artistTracks, key = { it.id }) { track ->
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
                onArtistClick = {}
            )
        }
        item { Spacer(Modifier.height(100.dp)) }
    }
}

@Composable
fun SocialFeedScreen(
    vm: KamweflexViewModel,
    posts: List<SocialPostItem>,
    allTracks: List<Track>
) {
    val palette = LocalKamweflexColors.current
    val context = LocalContext.current
    var postCaption by remember { mutableStateOf("") }
    var postKind by remember { mutableStateOf("artist_update") }
    var selectedTrackId by remember(allTracks) { mutableStateOf(allTracks.firstOrNull { it.status == "approved" }?.id.orEmpty()) }
    val shareableTracks = remember(allTracks) { allTracks.filter { it.status == "approved" }.take(12) }
    val selectedTrack = shareableTracks.firstOrNull { it.id == selectedTrackId }
    LazyColumn(
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
    ) {
        item {
            Text(
                text = "Community Feed",
                color = palette.textPrimary,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 22.sp
            )
        }
        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(palette.surface)
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Share with the community", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    listOf("artist_update" to "Artist Update", "release_story" to "Release Story", "community_post" to "Community Post").forEach { (kind, label) ->
                        Column(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (postKind == kind) palette.surfaceElevated else palette.background)
                                .clickable { postKind = kind }
                                .padding(horizontal = 5.dp, vertical = 10.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(label, color = if (postKind == kind) palette.primaryAccent else palette.textMuted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
                OutlinedTextField(
                    value = postCaption,
                    onValueChange = { postCaption = it.take(600) },
                    modifier = Modifier.fillMaxWidth(),
                    placeholder = { Text(if (postKind == "release_story") "Tell everyone about this release…" else "Write an update for the community…") },
                    minLines = 2,
                    maxLines = 4
                )
                if (postKind == "release_story") {
                    Text("Choose an approved release", color = palette.textMuted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    if (shareableTracks.isEmpty()) {
                        Text("An approved release is needed for a release story.", color = palette.textMuted, fontSize = 12.sp)
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            shareableTracks.take(6).forEach { track ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(if (selectedTrackId == track.id) palette.surfaceElevated else palette.background)
                                        .clickable { selectedTrackId = track.id }
                                        .padding(horizontal = 10.dp, vertical = 9.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = if (selectedTrackId == track.id) "✓" else "○",
                                        color = palette.primaryAccent,
                                        fontWeight = FontWeight.Bold
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(track.title, color = palette.textPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text(track.artistDisplay, color = palette.textMuted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                }
                            }
                        }
                    }
                }
                Button(
                    onClick = {
                        vm.createCommunityPost(postCaption, if (postKind == "release_story") selectedTrack else null, postKind) {
                            postCaption = ""
                        }
                    },
                    enabled = postCaption.isNotBlank() && (postKind != "release_story" || selectedTrack != null),
                    modifier = Modifier.fillMaxWidth(),
                    colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
                ) {
                    Text("Publish Update", fontWeight = FontWeight.Bold)
                }
            }
        }
        if (posts.isEmpty()) {
            item {
                Text(
                    text = "New artist updates, release stories, and community posts will appear here in real time.",
                    color = palette.textMuted,
                    fontSize = 13.sp
                )
            }
        } else {
            items(posts, key = { it.id }) { post ->
                var liked by remember(post.id) { mutableStateOf(false) }
                val currentUid = vm.currentUser.value?.uid.orEmpty()
                LaunchedEffect(post.id, currentUid) {
                    liked = vm.repository.hasLikedCommunityPost(post.id).getOrDefault(false)
                }
                var commentDraft by remember(post.id) { mutableStateOf("") }
                var commentSending by remember(post.id) { mutableStateOf(false) }
                var commentsExpanded by remember(post.id) { mutableStateOf(false) }
                var commentsLoading by remember(post.id) { mutableStateOf(false) }
                var postComments by remember(post.id) { mutableStateOf<List<SocialPostCommentItem>>(emptyList()) }
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(palette.surface)
                        .padding(14.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = post.authorName,
                            color = palette.primaryAccent,
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp
                        )
                        if (post.authorVerified) {
                            Spacer(Modifier.width(4.dp))
                            Icon(Icons.Default.Verified, null, tint = palette.primaryAccent, modifier = Modifier.size(14.dp))
                        }
                    }
                    if (post.title.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(post.title, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    }
                    if (post.body.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(post.body, color = palette.textMuted, fontSize = 13.sp)
                    }
                    if (post.trackId.isNotBlank()) {
                        val linked = allTracks.firstOrNull { it.id == post.trackId }
                        if (linked != null) {
                            Spacer(Modifier.height(8.dp))
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(palette.surfaceElevated)
                                    .clickable { vm.playTrack(linked) }
                                    .padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Default.PlayArrow, null, tint = palette.primaryAccent)
                                Spacer(Modifier.width(8.dp))
                                Text(linked.title, color = palette.textPrimary, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            }
                        }
                    }

                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            modifier = Modifier.clickable { vm.toggleCommunityPostLike(post.id) { liked = it } },
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                if (liked) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                                contentDescription = "Like post",
                                tint = if (liked) palette.danger else palette.textMuted,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(Modifier.width(5.dp))
                            Text(formatCompactCount(post.likesCount), color = palette.textMuted, fontSize = 12.sp)
                        }
                        Text(
                            "💬 " + formatCompactCount(post.commentsCount) + " comments" + if (commentsExpanded) "  −" else "  +",
                            color = palette.textMuted,
                            fontSize = 12.sp,
                            modifier = Modifier.clickable {
                                commentsExpanded = !commentsExpanded
                                if (commentsExpanded && postComments.isEmpty()) {
                                    commentsLoading = true
                                    vm.loadCommunityPostComments(post.id) { loaded ->
                                        postComments = loaded
                                        commentsLoading = false
                                    }
                                }
                            }
                        )
                        Row(
                            modifier = Modifier.clickable {
                                val shareUrl = buildKamweflexWebPostUrl(post.id)
                                val shareText = "${post.title.ifBlank { post.authorName + " on Kamweflex" }}\n${post.body}\n$shareUrl"
                                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_SUBJECT, "Kamweflex community post")
                                    putExtra(Intent.EXTRA_TEXT, shareText)
                                }
                                context.startActivity(Intent.createChooser(sendIntent, "Share community post"))
                            },
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.Share, contentDescription = "Share post", tint = palette.textMuted, modifier = Modifier.size(17.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Share", color = palette.textMuted, fontSize = 12.sp)
                        }
                    }
                    if (commentsExpanded) {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            when {
                                commentsLoading -> Text("Loading comments…", color = palette.textMuted, fontSize = 11.sp)
                                postComments.isEmpty() -> Text("No comments yet. Be the first to comment.", color = palette.textMuted, fontSize = 11.sp)
                                else -> postComments.forEach { comment ->
                                    Column(
                                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(palette.surfaceElevated).padding(9.dp)
                                    ) {
                                        Text(comment.authorName, color = palette.primaryAccent, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                        Spacer(Modifier.height(3.dp))
                                        Text(comment.body, color = palette.textPrimary, fontSize = 12.sp)
                                    }
                                }
                            }
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedTextField(
                            value = commentDraft,
                            onValueChange = { commentDraft = it.take(500) },
                            modifier = Modifier.weight(1f),
                            placeholder = { Text("Write a comment…") },
                            singleLine = true
                        )
                        Button(
                            enabled = commentDraft.isNotBlank() && !commentSending,
                            onClick = {
                                commentSending = true
                                vm.addCommunityPostComment(post.id, commentDraft) { success ->
                                    if (success) {
                                        commentDraft = ""
                                        if (commentsExpanded) {
                                            commentsLoading = true
                                            vm.loadCommunityPostComments(post.id) { loaded ->
                                                postComments = loaded
                                                commentsLoading = false
                                            }
                                        }
                                    }
                                    commentSending = false
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                        ) {
                            Text(if (commentSending) "Sending…" else "Send", fontWeight = FontWeight.Bold, fontSize = 11.sp)
                        }
                    }
                }
            }
        }
        item { Spacer(Modifier.height(100.dp)) }
    }
}

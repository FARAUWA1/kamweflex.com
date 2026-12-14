package com.kamweflex.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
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
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalanceWallet
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.GraphicEq
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PlaylistAdd
import androidx.compose.material.icons.filled.QueueMusic
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.SubcomposeLayout
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import coil.compose.AsyncImagePainter
import coil.compose.rememberAsyncImagePainter
import coil.request.CachePolicy
import coil.request.ImageRequest
import com.kamweflex.app.AppToastMessage
import com.kamweflex.app.R
import com.kamweflex.app.ToastTone
import com.kamweflex.app.Track
import com.kamweflex.app.formatCompactCount

@Composable
fun KamweflexCoverArt(
    url: String,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    targetSizePx: Int = 384,
    contentScale: ContentScale = ContentScale.Crop,
    fallbackIconSize: Dp = 36.dp
) {
    val palette = LocalKamweflexColors.current
    val context = LocalContext.current
    val cleanUrl = url.trim()

    if (cleanUrl.isBlank()) {
        Box(
            modifier = modifier.background(palette.surfaceElevated),
            contentAlignment = Alignment.Center
        ) {
            Image(
                painter = painterResource(id = R.drawable.kamweflex_logo),
                contentDescription = contentDescription,
                modifier = Modifier.size(fallbackIconSize),
                contentScale = ContentScale.Fit
            )
        }
        return
    }

    val request = remember(cleanUrl, targetSizePx) {
        ImageRequest.Builder(context)
            .data(cleanUrl)
            .size(targetSizePx.coerceIn(96, 1024))
            .crossfade(120)
            .memoryCachePolicy(CachePolicy.ENABLED)
            .diskCachePolicy(CachePolicy.ENABLED)
            .build()
    }
    val painter = rememberAsyncImagePainter(model = request)
    val state = painter.state

    Box(
        modifier = modifier.background(palette.surfaceElevated),
        contentAlignment = Alignment.Center
    ) {
        Image(
            painter = painter,
            contentDescription = contentDescription,
            modifier = Modifier.fillMaxSize(),
            contentScale = contentScale
        )
        if (state is AsyncImagePainter.State.Loading) {
            val shimmerTransition = rememberInfiniteTransition(label = "coverShimmer")
            val phase by shimmerTransition.animateFloat(
                initialValue = 0f,
                targetValue = 1f,
                animationSpec = infiniteRepeatable(
                    animation = tween(durationMillis = 850, easing = LinearEasing),
                    repeatMode = RepeatMode.Reverse
                ),
                label = "coverShimmerPhase"
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.linearGradient(
                            colors = listOf(
                                palette.surfaceElevated,
                                palette.surface.copy(alpha = 0.55f + phase * 0.35f),
                                palette.surfaceElevated
                            )
                        )
                    )
            )
        } else if (state is AsyncImagePainter.State.Error) {
            Image(
                painter = painterResource(id = R.drawable.kamweflex_logo),
                contentDescription = contentDescription,
                modifier = Modifier.size(fallbackIconSize),
                contentScale = ContentScale.Fit
            )
        }
    }
}

@Composable
fun KamweflexTopHeader(
    brandTitle: String,
    unreadNotifications: Int,
    onlineCount: Int,
    allowThemeToggle: Boolean,
    isDark: Boolean,
    onOpenMenu: () -> Unit,
    onOpenSearch: () -> Unit,
    onOpenNotifications: () -> Unit,
    onToggleTheme: () -> Unit,
    onLogoClick: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    Surface(
        color = palette.chrome,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .displayCutoutPadding()
                .padding(horizontal = 10.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onOpenMenu, modifier = Modifier.size(38.dp)) {
                Icon(Icons.Default.Menu, contentDescription = "Menu", tint = palette.textPrimary)
            }

            Row(
                modifier = Modifier
                    .weight(1f)
                    .clickable { onLogoClick() }
                    .padding(start = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = brandTitle,
                        color = palette.textPrimary,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 18.sp,
                        letterSpacing = (-0.3).sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (onlineCount > 0) {
                        Text(
                            text = "$onlineCount listening now",
                            color = palette.primaryAccent,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }

            IconButton(onClick = onOpenSearch, modifier = Modifier.size(36.dp)) {
                Icon(Icons.Default.Search, contentDescription = "Search", tint = palette.textPrimary)
            }

            Box {
                IconButton(onClick = onOpenNotifications, modifier = Modifier.size(36.dp)) {
                    Icon(Icons.Default.Notifications, contentDescription = "Alerts", tint = palette.textPrimary)
                }
                if (unreadNotifications > 0) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .padding(top = 4.dp, end = 4.dp)
                            .size(15.dp)
                            .clip(CircleShape)
                            .background(palette.primaryAccent),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = unreadNotifications.coerceAtMost(9).toString(),
                            color = Color.Black,
                            fontSize = 9.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }
                }
            }

            if (allowThemeToggle) {
                IconButton(onClick = onToggleTheme, modifier = Modifier.size(34.dp)) {
                    Icon(
                        if (isDark) Icons.Default.LightMode else Icons.Default.DarkMode,
                        contentDescription = "Theme",
                        tint = palette.textMuted,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
        }
    }
}

private fun announcementBannerBrush(theme: String): Brush {
    return when (theme.lowercase()) {
        "sunset" -> Brush.horizontalGradient(listOf(Color(0xFF78350F), Color(0xFFD97706), Color(0xFFEAB308)))
        "emerald" -> Brush.horizontalGradient(listOf(Color(0xFF064E3B), Color(0xFF047857), Color(0xFF14B8A6)))
        "midnight" -> Brush.horizontalGradient(listOf(Color(0xFF09090B), Color(0xFF18181B), Color(0xFF083344)))
        else -> Brush.horizontalGradient(listOf(Color(0xFF9A3412), Color(0xFFEA580C), Color(0xFFF97316)))
    }
}

@Composable
fun KamweflexAnnouncementTicker(
    text: String,
    enabled: Boolean = true,
    speed: String = "normal",
    theme: String = "flame",
    isAdmin: Boolean = false,
    onAdminEditClick: () -> Unit = {}
) {
    if (!enabled && !isAdmin) return
    val cleanText = text.trim()
    if (cleanText.isBlank() && !isAdmin) return

    val palette = LocalKamweflexColors.current
    if (!enabled && isAdmin) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(Color(0xFF18181B))
                .clickable { onAdminEditClick() }
                .padding(horizontal = 12.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                Icon(Icons.Default.VisibilityOff, null, tint = palette.textMuted, modifier = Modifier.size(13.dp))
                Spacer(Modifier.width(6.dp))
                Text(
                    text = "Announcement Banner Hidden (Admin Only)",
                    color = palette.textMuted,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Text(
                text = "Turn On / Edit",
                color = palette.primaryAccent,
                fontSize = 11.sp,
                fontWeight = FontWeight.ExtraBold
            )
        }
        return
    }

    val durationMs = when (speed.lowercase()) {
        "fast" -> 15_000
        "slow" -> 38_000
        else -> 26_000
    }
    val textColor = if (theme.equals("midnight", ignoreCase = true)) Color(0xFFCFFAFE) else Color.White

    var singleCopyWidthPx by remember(cleanText) { mutableIntStateOf(0) }
    val transition = rememberInfiniteTransition(label = "announcementMarquee")
    val progress by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = durationMs, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "marqueeProgress"
    )

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(announcementBannerBrush(theme))
            .padding(horizontal = 8.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .weight(1f)
                .clipToBounds()
        ) {
            SubcomposeLayout(modifier = Modifier.fillMaxWidth()) { constraints ->
                val unconstrained = Constraints(
                    minWidth = 0,
                    maxWidth = Constraints.Infinity,
                    minHeight = 0,
                    maxHeight = constraints.maxHeight
                )
                val unitMeasurables = subcompose("unit_$cleanText") {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.onSizeChanged { singleCopyWidthPx = it.width }
                    ) {
                        Text(
                            text = cleanText,
                            color = textColor,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false
                        )
                        Text(
                            text = "   •   ",
                            color = Color(0xFFFCD34D),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
                val unitPlaceable = unitMeasurables.first().measure(unconstrained)
                val unitW = unitPlaceable.width.coerceAtLeast(1)
                val viewportW = constraints.maxWidth.coerceAtLeast(1)
                val copiesNeeded = ((viewportW / unitW) + 3).coerceAtLeast(2)

                val trackPlaceables = subcompose("track_${cleanText}_$copiesNeeded") {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.graphicsLayer {
                            translationX = -(progress * unitW.toFloat())
                        }
                    ) {
                        repeat(copiesNeeded) {
                            Text(
                                text = cleanText,
                                color = textColor,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false
                            )
                            Text(
                                text = "   •   ",
                                color = Color(0xFFFCD34D),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                    }
                }.map { it.measure(unconstrained) }

                val trackHeight = unitPlaceable.height
                layout(constraints.maxWidth, trackHeight) {
                    trackPlaceables.forEach { it.placeRelative(0, 0) }
                }
            }
        }

        if (isAdmin) {
            Spacer(Modifier.width(6.dp))
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(Color.Black.copy(alpha = 0.45f))
                    .border(1.dp, palette.primaryAccent.copy(alpha = 0.5f), RoundedCornerShape(50))
                    .clickable { onAdminEditClick() }
                    .padding(horizontal = 8.dp, vertical = 3.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Default.Edit, contentDescription = "Edit Announcement", tint = palette.primaryAccent, modifier = Modifier.size(11.dp))
                Spacer(Modifier.width(3.dp))
                Text("Edit", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold)
            }
        }
    }
}

@Composable
fun AdminAnnouncementEditorDialog(
    initialEnabled: Boolean,
    initialText: String,
    initialSpeed: String,
    initialTheme: String,
    onSave: (enabled: Boolean, text: String, speed: String, theme: String, onComplete: () -> Unit) -> Unit,
    onDismiss: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    var enabled by remember(initialEnabled) { mutableStateOf(initialEnabled) }
    var text by remember(initialText) { mutableStateOf(initialText) }
    var speed by remember(initialSpeed) { mutableStateOf(initialSpeed) }
    var theme by remember(initialTheme) { mutableStateOf(initialTheme) }
    var saving by remember { mutableStateOf(false) }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            color = palette.surface,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, palette.border, RoundedCornerShape(16.dp))
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Header Announcement Marquee",
                        color = palette.primaryAccent,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 16.sp
                    )
                    IconButton(onClick = onDismiss, modifier = Modifier.size(28.dp)) {
                        Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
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
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = if (enabled) "Banner Active & Live" else "Banner Hidden / Removed",
                            color = palette.textPrimary,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp
                        )
                        Text(
                            text = "Syncs immediately across Web & Android",
                            color = palette.textMuted,
                            fontSize = 11.sp
                        )
                    }
                    Switch(checked = enabled, onCheckedChange = { enabled = it })
                }

                OutlinedTextField(
                    value = text,
                    onValueChange = { text = it },
                    label = { Text("Sliding Announcement Text") },
                    minLines = 2,
                    maxLines = 4,
                    modifier = Modifier.fillMaxWidth()
                )

                Text("Scroll Speed", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    listOf("slow" to "Slow", "normal" to "Normal", "fast" to "Fast").forEach { (id, label) ->
                        val active = speed == id
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(50))
                                .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                                .clickable { speed = id }
                                .padding(vertical = 7.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(label, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                        }
                    }
                }

                Text("Banner Theme", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    listOf("flame" to "Flame", "sunset" to "Sunset", "emerald" to "Emerald", "midnight" to "Midnight").forEach { (id, label) ->
                        val active = theme == id
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(50))
                                .background(if (active) palette.secondaryAccent else palette.surfaceElevated)
                                .clickable { theme = id }
                                .padding(vertical = 7.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(label, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 10.sp, maxLines = 1)
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(
                        onClick = onDismiss,
                        shape = RoundedCornerShape(50),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Cancel", color = palette.textMuted)
                    }
                    Button(
                        enabled = !saving,
                        onClick = {
                            saving = true
                            onSave(enabled, text, speed, theme) {
                                saving = false
                                onDismiss()
                            }
                        },
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (saving) "Saving..." else "Broadcast Live", fontWeight = FontWeight.ExtraBold)
                    }
                }
            }
        }
    }
}

@Composable
fun KamweflexSongGridCard(
    track: Track,
    isActive: Boolean,
    isPlaying: Boolean,
    isFavorite: Boolean,
    onPlay: () -> Unit,
    onToggleFavorite: () -> Unit,
    onDownload: () -> Unit,
    onAddToPlaylist: () -> Unit,
    onQueueNext: () -> Unit,
    onShare: () -> Unit,
    onArtistClick: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    var menuExpanded by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(if (isActive) palette.surfaceElevated else palette.surface)
            .clickable { onPlay() }
            .padding(10.dp)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .clip(RoundedCornerShape(8.dp))
                .background(palette.surfaceElevated)
        ) {
            KamweflexCoverArt(
                url = track.resolvedCoverUrl,
                contentDescription = track.title,
                modifier = Modifier.fillMaxSize(),
                targetSizePx = 384,
                contentScale = ContentScale.Crop,
                fallbackIconSize = 68.dp
            )

            // Minimal badge only for Premium or Video (no visual clutter)
            if (track.isPremium || track.isVideo) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(6.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(
                            if (track.isPremium) palette.secondaryAccent else Color.Black.copy(alpha = 0.72f)
                        )
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = if (track.isPremium) "PREMIUM" else "VIDEO",
                        color = if (track.isPremium) Color.Black else Color.White,
                        fontSize = 9.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
            }

            // Spotify circular green Play FAB bottom-right
            Box(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(8.dp)
                    .size(38.dp)
                    .clip(CircleShape)
                    .background(palette.primaryAccent),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    if (isActive && isPlaying) Icons.Default.GraphicEq else Icons.Default.PlayArrow,
                    contentDescription = "Play",
                    tint = Color.Black,
                    modifier = Modifier.size(22.dp)
                )
            }
        }

        Spacer(Modifier.height(9.dp))
        Text(
            text = track.title,
            color = if (isActive) palette.primaryAccent else palette.textPrimary,
            fontWeight = FontWeight.Bold,
            fontSize = 13.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = track.artistDisplay,
            color = palette.textMuted,
            fontSize = 12.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.clickable { onArtistClick() }
        )

        Spacer(Modifier.height(6.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "${formatCompactCount(track.streams)} plays",
                color = palette.textMuted,
                fontSize = 11.sp
            )
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onToggleFavorite, modifier = Modifier.size(26.dp)) {
                    Icon(
                        if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                        contentDescription = "Favorite",
                        tint = if (isFavorite) palette.primaryAccent else palette.textMuted,
                        modifier = Modifier.size(16.dp)
                    )
                }
                Box {
                    IconButton(onClick = { menuExpanded = true }, modifier = Modifier.size(26.dp)) {
                        Icon(
                            Icons.Default.MoreVert,
                            contentDescription = "Options",
                            tint = palette.textMuted,
                            modifier = Modifier.size(16.dp)
                        )
                    }
                    DropdownMenu(expanded = menuExpanded, onDismissRequest = { menuExpanded = false }) {
                        if (!track.isVideo) {
                            DropdownMenuItem(
                                text = { Text("Play Next in Queue") },
                                leadingIcon = { Icon(Icons.Default.QueueMusic, null) },
                                onClick = { menuExpanded = false; onQueueNext() }
                            )
                            DropdownMenuItem(
                                text = { Text("Add to Playlist") },
                                leadingIcon = { Icon(Icons.Default.PlaylistAdd, null) },
                                onClick = { menuExpanded = false; onAddToPlaylist() }
                            )
                        }
                        DropdownMenuItem(
                            text = { Text("Download") },
                            leadingIcon = { Icon(Icons.Default.Download, null) },
                            onClick = { menuExpanded = false; onDownload() }
                        )
                        DropdownMenuItem(
                            text = { Text("Share") },
                            leadingIcon = { Icon(Icons.Default.Share, null) },
                            onClick = { menuExpanded = false; onShare() }
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun KamweflexSongListRow(
    track: Track,
    indexBadge: String? = null,
    isActive: Boolean,
    isPlaying: Boolean,
    isFavorite: Boolean,
    onPlay: () -> Unit,
    onToggleFavorite: () -> Unit,
    onDownload: () -> Unit,
    onQueueNext: () -> Unit,
    onAddToPlaylist: () -> Unit,
    onShare: () -> Unit,
    onArtistClick: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    var menuExpanded by remember { mutableStateOf(false) }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .background(if (isActive) palette.surfaceElevated else palette.surface)
            .clickable { onPlay() }
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (indexBadge != null) {
            Text(
                text = indexBadge,
                color = if (isActive) palette.primaryAccent else palette.textMuted,
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp,
                modifier = Modifier.width(26.dp)
            )
        }
        KamweflexCoverArt(
            url = track.resolvedCoverUrl,
            contentDescription = track.title,
            modifier = Modifier
                .size(48.dp)
                .clip(RoundedCornerShape(6.dp)),
            targetSizePx = 160,
            contentScale = ContentScale.Crop,
            fallbackIconSize = 30.dp
        )
        Spacer(Modifier.width(11.dp))
        Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = track.title,
                    color = if (isActive) palette.primaryAccent else palette.textPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false)
                )
                if (track.isPremium) {
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = "PRO",
                        color = Color.Black,
                        fontSize = 8.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier
                            .clip(RoundedCornerShape(3.dp))
                            .background(palette.secondaryAccent)
                            .padding(horizontal = 4.dp, vertical = 1.dp)
                    )
                }
            }
            Text(
                text = "${track.artistDisplay} · ${track.genre} · ${formatCompactCount(track.streams)} plays",
                color = palette.textMuted,
                fontSize = 12.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.clickable { onArtistClick() }
            )
        }

        IconButton(onClick = onToggleFavorite, modifier = Modifier.size(32.dp)) {
            Icon(
                if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                contentDescription = "Favorite",
                tint = if (isFavorite) palette.primaryAccent else palette.textMuted,
                modifier = Modifier.size(18.dp)
            )
        }
        IconButton(onClick = onPlay, modifier = Modifier.size(32.dp)) {
            Icon(
                if (isActive && isPlaying) Icons.Default.GraphicEq else Icons.Default.PlayArrow,
                contentDescription = "Play",
                tint = if (isActive) palette.primaryAccent else palette.textPrimary,
                modifier = Modifier.size(20.dp)
            )
        }
        Box {
            IconButton(onClick = { menuExpanded = true }, modifier = Modifier.size(28.dp)) {
                Icon(Icons.Default.MoreVert, contentDescription = "More", tint = palette.textMuted, modifier = Modifier.size(17.dp))
            }
            DropdownMenu(expanded = menuExpanded, onDismissRequest = { menuExpanded = false }) {
                if (!track.isVideo) {
                    DropdownMenuItem(text = { Text("Play Next") }, onClick = { menuExpanded = false; onQueueNext() })
                    DropdownMenuItem(text = { Text("Add to Playlist") }, onClick = { menuExpanded = false; onAddToPlaylist() })
                }
                DropdownMenuItem(text = { Text("Download") }, onClick = { menuExpanded = false; onDownload() })
                DropdownMenuItem(text = { Text("Share") }, onClick = { menuExpanded = false; onShare() })
            }
        }
    }
}

@Composable
fun KamweflexToastOverlay(
    toast: AppToastMessage?,
    onDismiss: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    AnimatedVisibility(
        visible = toast != null,
        enter = fadeIn(),
        exit = fadeOut()
    ) {
        if (toast != null) {
            val accent = when (toast.tone) {
                ToastTone.SUCCESS -> palette.primaryAccent
                ToastTone.WARNING -> palette.secondaryAccent
                ToastTone.ERROR -> palette.danger
                ToastTone.INFO -> Color(0xFF56C2FF)
            }
            Surface(
                color = Color(0xFF282828),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 10.dp)
                    .border(1.dp, accent.copy(alpha = 0.65f), RoundedCornerShape(10.dp))
                    .clickable { onDismiss() }
            ) {
                Text(
                    text = toast.text,
                    color = Color.White,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)
                )
            }
        }
    }
}

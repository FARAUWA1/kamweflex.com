package com.kamweflex.app.ui

import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Android
import androidx.compose.material.icons.filled.AudioFile
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material.icons.filled.FastForward
import androidx.compose.material.icons.filled.FastRewind
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material.icons.filled.Lyrics
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Public
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.TouchApp
import androidx.compose.material.icons.filled.Upload
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material.icons.filled.VideoLibrary
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.compose.ui.window.Dialog
import coil.compose.AsyncImage
import com.kamweflex.app.BuildConfig
import com.kamweflex.app.CoinEconomySettings
import com.kamweflex.app.DistributionPlatformEntry
import com.kamweflex.app.KAMWEFLEX_GENRES
import com.kamweflex.app.KamweflexFirebase
import com.kamweflex.app.KamweflexPage
import com.kamweflex.app.KamweflexPlaybackBus
import com.kamweflex.app.KamweflexViewModel
import com.kamweflex.app.KaraokeLyricLine
import com.kamweflex.app.MediaRepairRequestItem
import com.kamweflex.app.R
import com.kamweflex.app.SongLyricsRecord
import com.kamweflex.app.StudioJumpTarget
import com.kamweflex.app.ToastTone
import com.kamweflex.app.Track
import com.kamweflex.app.TrackDistributionRecord
import com.kamweflex.app.UserPublicProfile
import com.kamweflex.app.formatCompactCount
import com.kamweflex.app.formatDurationMs
import com.kamweflex.app.formatNairaFromCoins
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale

private val GLOBAL_DSP_LIST = listOf(
    "spotify" to "Spotify",
    "apple_music" to "Apple Music",
    "youtube_music" to "YouTube Music",
    "soundcloud" to "SoundCloud",
    "audiomack" to "Audiomack",
    "boomplay" to "Boomplay",
    "deezer" to "Deezer",
    "tidal" to "Tidal",
    "amazon_music" to "Amazon Music",
    "tiktok" to "TikTok",
    "instagram_meta" to "Instagram / Meta Audio",
    "shazam" to "Shazam",
    "pandora" to "Pandora",
    "anghami" to "Anghami",
    "jiosaavn" to "JioSaavn",
    "netease" to "NetEase Cloud Music"
)

private fun uploadUriDisplayName(context: android.content.Context, uri: Uri?): String? {
    if (uri == null) return null
    return runCatching {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(cursor.getColumnIndexOrThrow(OpenableColumns.DISPLAY_NAME)) else null
        }
    }.getOrNull()?.takeIf { it.isNotBlank() } ?: uri.lastPathSegment?.substringAfterLast('/')?.takeIf { it.isNotBlank() }
}

@Composable
fun ArtistStudioScreen(
    vm: KamweflexViewModel,
    profile: UserPublicProfile?,
    allTracks: List<Track>,
    songLyricsMap: Map<String, SongLyricsRecord>,
    distributionReleases: Map<String, TrackDistributionRecord>,
    repairRequests: List<MediaRepairRequestItem> = emptyList(),
    karaokeRequireApproval: Boolean = true,
    coinEconomy: CoinEconomySettings,
    allowUploads: Boolean
) {
    val palette = LocalKamweflexColors.current
    val uploadContext = LocalContext.current
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val playerSnapshot by vm.playerSnapshot.collectAsState()

    if (profile == null) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(palette.background)
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = "Sign in to access your Kamweflex Artist Studio, analytics, Karaoke Lyrics Studio, Media Repair, Global Distribution (16+ stores), and MP3 / HD Video uploads.",
                color = palette.textPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold
            )
            Spacer(Modifier.height(14.dp))
            Button(
                onClick = { vm.openAuthModal(true) },
                shape = RoundedCornerShape(50),
                colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
            ) {
                Text("Sign In / Join Studio", fontWeight = FontWeight.ExtraBold)
            }
        }
        return
    }

    val myReleases = remember(allTracks, profile.uid) {
        allTracks.filter { it.uploaderId == profile.uid }
    }
    val myAudioReleases = remember(myReleases) {
        myReleases.filter { !it.isVideo }
    }
    val totalStreams = remember(myReleases) { myReleases.sumOf { it.streams } }
    val totalCoinsEarned = remember(myReleases) { myReleases.sumOf { it.kmCoinsEarned } }
    val canSubmitUpload = allowUploads || profile.isPrivilegedAdmin ||
        profile.freeUploadAllowed || profile.freePremiumUpload || profile.freePremiumUploadSlots > 0

    val studioJumpTarget by vm.studioJumpTarget.collectAsState()
    val studioJumpNonce by vm.studioJumpNonce.collectAsState()
    val listState = rememberLazyListState()
    val tabRowScrollState = rememberScrollState()

    var activeTab by remember { mutableStateOf("releases") } // releases | upload | karaoke | repair | distribution
    var editingLyricsTrack by remember { mutableStateOf<Track?>(null) }

    suspend fun performStudioJump(target: StudioJumpTarget) {
        activeTab = target.tabId
        val desiredX = when (target) {
            StudioJumpTarget.RELEASES -> 0
            StudioJumpTarget.UPLOAD -> 180
            StudioJumpTarget.KARAOKE -> 430
            StudioJumpTarget.REPAIR -> 720
            StudioJumpTarget.DISTRIBUTION -> 1080
        }
        val maxScroll = tabRowScrollState.maxValue
        if (maxScroll in 1 until Int.MAX_VALUE) {
            tabRowScrollState.animateScrollTo(desiredX.coerceIn(0, maxScroll))
        }
        delay(35L)
        listState.animateScrollToItem(index = 2)
    }

    fun jumpToSection(target: StudioJumpTarget) {
        scope.launch { performStudioJump(target) }
    }

    LaunchedEffect(studioJumpNonce) {
        if (studioJumpNonce > 0L) {
            performStudioJump(studioJumpTarget)
        }
    }

    // Upload Form State
    var title by remember { mutableStateOf("") }
    var artistName by remember(profile.uid) { mutableStateOf(profile.effectiveName) }
    var featuring by remember { mutableStateOf("") }
    var album by remember { mutableStateOf("") }
    var genre by remember { mutableStateOf(profile.genre.ifBlank { "Afrobeats" }) }
    var genreMenuOpen by remember { mutableStateOf(false) }
    var mediaType by remember { mutableStateOf("audio") } // audio | video
    var isPremium by remember { mutableStateOf(false) }
    var autoDistribute by remember { mutableStateOf(true) }
    var lyricsInput by remember { mutableStateOf("") }
    var pickedMediaUri by remember { mutableStateOf<Uri?>(null) }
    var pickedCoverUri by remember { mutableStateOf<Uri?>(null) }
    var pickedCanvasUri by remember { mutableStateOf<Uri?>(null) }
    var uploading by remember { mutableStateOf(false) }
    var uploadProgress by remember { mutableIntStateOf(0) }
    var uploadErrorMessage by remember { mutableStateOf("") }
    val uploadAttemptGuard = remember { java.util.concurrent.atomic.AtomicBoolean(false) }

    // Karaoke Studio State
    var selectedKaraokeTrackId by remember(myAudioReleases) {
        mutableStateOf(
            myAudioReleases.firstOrNull { it.id == selectedKaraokeTrackIdOrNull(playerSnapshot.currentTrack?.id, myAudioReleases) }?.id
                ?: myAudioReleases.firstOrNull()?.id.orEmpty()
        )
    }
    var karaokeTrackMenuOpen by remember { mutableStateOf(false) }
    val selectedKaraokeTrack = remember(myAudioReleases, selectedKaraokeTrackId) {
        myAudioReleases.firstOrNull { it.id == selectedKaraokeTrackId } ?: myAudioReleases.firstOrNull()
    }
    val existingKaraokeRec = selectedKaraokeTrack?.let { songLyricsMap[it.id] }
    var karaokeLyricsDraft by remember(selectedKaraokeTrack?.id, existingKaraokeRec?.lyricsText) {
        mutableStateOf(existingKaraokeRec?.lyricsText?.takeIf { it.isNotBlank() } ?: selectedKaraokeTrack?.lyrics.orEmpty())
    }
    var lyricsPasteInput by remember(selectedKaraokeTrack?.id) { mutableStateOf("") }
    var syncedLinesDraft by remember(selectedKaraokeTrack?.id, existingKaraokeRec?.lyricsText, existingKaraokeRec?.syncedLyrics) {
        mutableStateOf(
            run {
                val fullLyrics = (existingKaraokeRec?.lyricsText?.takeIf { it.isNotBlank() }
                    ?: selectedKaraokeTrack?.lyrics?.takeIf { it.isNotBlank() }
                    ?: existingKaraokeRec?.syncedLyrics?.joinToString("\n") { it.text }
                    ?: "").lines().map { it.trim() }.filter { it.isNotEmpty() }
                val availableTimedLines = existingKaraokeRec?.syncedLyrics?.toMutableList() ?: mutableListOf()
                fullLyrics.mapIndexed { index, lineText ->
                    val stableId = "l_$index"
                    val idMatchIndex = availableTimedLines.indexOfFirst { it.id == stableId }
                    val matchIndex = if (idMatchIndex >= 0) idMatchIndex else {
                        availableTimedLines.indexOfFirst { it.text.trim().equals(lineText, ignoreCase = true) }
                    }
                    if (matchIndex >= 0) {
                        availableTimedLines.removeAt(matchIndex).copy(text = lineText)
                    } else {
                        KaraokeLyricLine(
                            id = "l_$index",
                            text = lineText,
                            startMs = 0L,
                            endMs = 0L,
                            timestampSet = false
                        )
                    }
                }
            }
        )
    }
    var syncCursorIndex by remember(selectedKaraokeTrack?.id) { mutableIntStateOf(0) }
    var karaokePreviewEnabled by remember(selectedKaraokeTrack?.id) { mutableStateOf(false) }
    var karaokeSaving by remember { mutableStateOf(false) }

    // Repair Media State
    var selectedRepairTrackId by remember(myReleases) { mutableStateOf(myReleases.firstOrNull()?.id.orEmpty()) }
    var repairTrackMenuOpen by remember { mutableStateOf(false) }
    val selectedRepairTrack = remember(myReleases, selectedRepairTrackId) {
        myReleases.firstOrNull { it.id == selectedRepairTrackId } ?: myReleases.firstOrNull()
    }
    var repairGenre by remember(selectedRepairTrack?.id, selectedRepairTrack?.genre) {
        mutableStateOf(selectedRepairTrack?.genre ?: "Afrobeats")
    }
    var repairGenreMenuOpen by remember { mutableStateOf(false) }
    var repairGenreBusy by remember { mutableStateOf(false) }
    var repairTitle by remember(selectedRepairTrack?.id) { mutableStateOf(selectedRepairTrack?.title.orEmpty()) }
    var repairArtist by remember(selectedRepairTrack?.id) { mutableStateOf(selectedRepairTrack?.artistName.orEmpty()) }
    var repairFeaturing by remember(selectedRepairTrack?.id) { mutableStateOf(selectedRepairTrack?.featuring.orEmpty()) }
    var repairProducer by remember(selectedRepairTrack?.id) { mutableStateOf(selectedRepairTrack?.producer.orEmpty()) }
    var repairAlbum by remember(selectedRepairTrack?.id) { mutableStateOf(selectedRepairTrack?.album.orEmpty()) }
    var repairNote by remember(selectedRepairTrack?.id) { mutableStateOf("") }
    var repairMediaUri by remember(selectedRepairTrack?.id) { mutableStateOf<Uri?>(null) }
    var repairCoverUri by remember(selectedRepairTrack?.id) { mutableStateOf<Uri?>(null) }
    var repairCanvasUri by remember(selectedRepairTrack?.id) { mutableStateOf<Uri?>(null) }
    var repairSubmitting by remember { mutableStateOf(false) }
    var repairProgress by remember { mutableIntStateOf(0) }

    // Global Distribution State
    var selectedDistTrackId by remember(myReleases) { mutableStateOf(myReleases.firstOrNull()?.id.orEmpty()) }
    var distTrackMenuOpen by remember { mutableStateOf(false) }
    var distBusy by remember { mutableStateOf(false) }
    var editingLinkPlatform by remember { mutableStateOf<Pair<String, String>?>(null) } // platformId to platformName
    var manualUrlDraft by remember { mutableStateOf("") }

    fun retainReadableUri(uri: Uri?) {
        if (uri != null) {
            runCatching {
                uploadContext.contentResolver.takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                )
            }
        }
    }

    val mediaPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            retainReadableUri(uri)
            pickedMediaUri = uri
        }
    }

    val coverPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            retainReadableUri(uri)
            pickedCoverUri = uri
        }
    }

    val canvasPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            retainReadableUri(uri)
            pickedCanvasUri = uri
        }
    }

    val repairMediaPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            retainReadableUri(uri)
            repairMediaUri = uri
        }
    }

    val repairCoverPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            retainReadableUri(uri)
            repairCoverUri = uri
        }
    }

    val repairCanvasPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            retainReadableUri(uri)
            repairCanvasUri = uri
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(palette.background)
            .padding(horizontal = 14.dp)
    ) {
        LazyColumn(
            state = listState,
            verticalArrangement = Arrangement.spacedBy(12.dp),
            contentPadding = PaddingValues(top = 10.dp, bottom = 110.dp),
            modifier = Modifier.fillMaxSize()
        ) {
            // 1. Artist Profile Hub Header + 2x2 Website-Matched Action Grid + Go Live + Native Android Card + Verified Features
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(palette.surface)
                        .padding(14.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(56.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(palette.surfaceElevated),
                            contentAlignment = Alignment.Center
                        ) {
                            if (profile.resolvedAvatarUrl.isNotBlank()) {
                                AsyncImage(
                                    model = profile.resolvedAvatarUrl,
                                    contentDescription = profile.effectiveName,
                                    modifier = Modifier.fillMaxSize(),
                                    contentScale = ContentScale.Crop
                                )
                            } else {
                                Image(
                                    painter = painterResource(id = R.drawable.kamweflex_logo),
                                    contentDescription = profile.effectiveName,
                                    modifier = Modifier.size(34.dp)
                                )
                            }
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    text = profile.effectiveName.uppercase(),
                                    color = palette.textPrimary,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 16.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f, fill = false)
                                )
                                if (profile.artistVerified) {
                                    Spacer(Modifier.width(5.dp))
                                    Icon(Icons.Default.Verified, null, tint = palette.primaryAccent, modifier = Modifier.size(16.dp))
                                }
                            }
                            Text(
                                text = "${myReleases.size} Releases · ${profile.role.uppercase()}",
                                color = palette.textMuted,
                                fontSize = 11.sp
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedButton(
                            onClick = { vm.openUpdateDialog() },
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = palette.primaryAccent),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(5.dp))
                            Text("Check for Update", fontWeight = FontWeight.Bold, fontSize = 11.sp)
                        }
                        OutlinedButton(
                            onClick = { vm.signOut() },
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = palette.danger)
                        ) {
                            Text("Log Out", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }

                    Spacer(Modifier.height(12.dp))

                    // Colored 2x2 Action Grid:
                    // My Profile (Indigo #2563EB, white) | Deposit (Paystack) (#1DB954, black)
                    // Withdraw Funds (Sky #0EA5E9, white) | Upload Track (#FFD000, black)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = { vm.navigateTo(KamweflexPage.PROFILE) },
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFF2563EB),
                                contentColor = Color.White
                            ),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Default.Person, null, tint = Color.White, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("My Profile", fontWeight = FontWeight.Bold, fontSize = 12.sp, maxLines = 1)
                        }
                        Button(
                            onClick = { vm.jumpToWallet("deposit") },
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = palette.primaryAccent,
                                contentColor = Color.Black
                            ),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Default.CreditCard, null, tint = Color.Black, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Deposit (Paystack)", fontWeight = FontWeight.ExtraBold, fontSize = 11.sp, maxLines = 1)
                        }
                    }

                    Spacer(Modifier.height(8.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = { vm.jumpToWallet("withdraw") },
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFF0EA5E9),
                                contentColor = Color.White
                            ),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Default.AccountBalance, null, tint = Color.White, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Withdraw Funds", fontWeight = FontWeight.Bold, fontSize = 12.sp, maxLines = 1)
                        }
                        Button(
                            onClick = { jumpToSection(StudioJumpTarget.UPLOAD) },
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = palette.secondaryAccent,
                                contentColor = Color.Black
                            ),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(Icons.Default.Upload, null, tint = Color.Black, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Upload Track", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp, maxLines = 1)
                        }
                    }

                    Spacer(Modifier.height(10.dp))

                    // Full-width Go Live Portrait Broadcast CTA
                    Button(
                        onClick = { vm.navigateTo(KamweflexPage.LIVE_TV) },
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = palette.primaryAccent,
                            contentColor = Color.Black
                        ),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Default.LiveTv, null, modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Go Live Broadcast", fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                    }

                    Spacer(Modifier.height(12.dp))

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        StudioStatBox("Releases", myReleases.size.toString(), palette.primaryAccent, Modifier.weight(1f))
                        StudioStatBox("Streams", formatCompactCount(totalStreams), palette.textPrimary, Modifier.weight(1f))
                        StudioStatBox("Royalties", "${totalCoinsEarned.toInt()} KM", palette.secondaryAccent, Modifier.weight(1f))
                    }
                }
            }

            // 2. Creator Benefits & Admin Access Card (User-facing copy only)
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(palette.surface)
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.MusicNote, null, tint = palette.primaryAccent, modifier = Modifier.size(20.dp))
                        Spacer(Modifier.width(8.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Kamweflex Creator Workspace", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text(
                                "Manage releases, Karaoke lyrics, media repairs, royalties, and global store links.",
                                color = palette.textMuted,
                                fontSize = 11.sp
                            )
                        }
                    }
                    if (profile.isPrivilegedAdmin) {
                        Button(
                            onClick = { vm.navigateTo(KamweflexPage.ADMIN_CENTER) },
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = palette.surfaceElevated,
                                contentColor = palette.primaryAccent
                            ),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Shield, null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Open Admin Moderation Center", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }
                    Text(
                        text = "Artist Royalties · 320kbps MP3 & HD Video · Karaoke Studio · Media Repair · 16+ Global Stores",
                        color = palette.textMuted,
                        fontSize = 11.sp
                    )
                }
            }

            // 3. Scrollable Studio Tabs (My Releases | Upload | Karaoke Studio | Repair Media | Distribution)
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(tabRowScrollState),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    listOf(
                        "releases" to "My Releases (${myReleases.size})",
                        "upload" to "Upload Release",
                        "karaoke" to "Karaoke Studio",
                        "repair" to "Repair Media",
                        "distribution" to "Global Distribution (16+)"
                    ).forEach { (id, label) ->
                        val active = activeTab == id
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                                .clickable { jumpToSection(StudioJumpTarget.fromTabId(id)) }
                                .padding(horizontal = 16.dp, vertical = 9.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = label,
                                color = if (active) Color.Black else palette.textPrimary,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                        }
                    }
                }
            }

            when (activeTab) {
                "releases" -> {
                    if (myReleases.isEmpty()) {
                        item {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(palette.surface)
                                    .padding(18.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Icon(Icons.Default.MusicNote, null, tint = palette.primaryAccent, modifier = Modifier.size(34.dp))
                                Spacer(Modifier.height(8.dp))
                                Text("No uploads yet", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                Text("Publish your first 320kbps MP3 or HD Video right from Android.", color = palette.textMuted, fontSize = 12.sp)
                                Spacer(Modifier.height(10.dp))
                                Button(
                                    onClick = { jumpToSection(StudioJumpTarget.UPLOAD) },
                                    shape = RoundedCornerShape(50),
                                    colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
                                ) {
                                    Text("Upload Track", fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    } else {
                        items(myReleases, key = { it.id }) { track ->
                            val statusColor = when (track.status) {
                                "approved" -> palette.primaryAccent
                                "pending" -> palette.secondaryAccent
                                else -> palette.danger
                            }
                            val distRec = distributionReleases[track.id]
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(palette.surface)
                                    .padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(
                                            text = track.title,
                                            color = palette.textPrimary,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 14.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f, fill = false)
                                        )
                                        Spacer(Modifier.width(6.dp))
                                        Text(
                                            text = track.status.uppercase(),
                                            color = statusColor,
                                            fontSize = 9.sp,
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                    }
                                    Text(
                                        text = "${track.genre} · ${if (track.isVideo) "HD Video" else "Audio"} · ${formatCompactCount(track.streams)} plays" +
                                            if (distRec != null) " · ISRC ${distRec.isrc}" else "",
                                        color = palette.textMuted,
                                        fontSize = 11.sp
                                    )
                                }
                                IconButton(onClick = {
                                    selectedDistTrackId = track.id
                                    jumpToSection(StudioJumpTarget.DISTRIBUTION)
                                }) {
                                    Icon(Icons.Default.Public, contentDescription = "Distribution", tint = palette.primaryAccent)
                                }
                                IconButton(onClick = { editingLyricsTrack = track }) {
                                    Icon(Icons.Default.Lyrics, contentDescription = "Edit Lyrics", tint = palette.secondaryAccent)
                                }
                                IconButton(onClick = { vm.playTrack(track) }) {
                                    Icon(Icons.Default.PlayArrow, contentDescription = "Play", tint = palette.textPrimary)
                                }
                            }
                        }
                    }
                }

                "upload" -> {
                    if (!canSubmitUpload) {
                        item {
                            Text(
                                text = "Artist uploads are temporarily paused by platform controls.",
                                color = palette.danger,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 13.sp
                            )
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            listOf("audio" to "320kbps MP3 Audio", "video" to "HD Music Video").forEach { (id, label) ->
                                val active = mediaType == id
                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .clip(RoundedCornerShape(50))
                                        .background(if (active) palette.primaryAccent else palette.surfaceElevated)
                                        .clickable {
                                            mediaType = id
                                            pickedMediaUri = null
                                        }
                                        .padding(vertical = 9.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(label, color = if (active) Color.Black else palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                }
                            }
                        }
                    }

                    item {
                        OutlinedTextField(
                            value = title,
                            onValueChange = { title = it },
                            label = { Text("Release Title *") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = artistName,
                            onValueChange = { artistName = it },
                            label = { Text("Primary Artist Name *") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedTextField(
                                value = featuring,
                                onValueChange = { featuring = it },
                                label = { Text("Featuring (optional)") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            OutlinedTextField(
                                value = album,
                                onValueChange = { album = it },
                                label = { Text("Album / EP") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Spacer(Modifier.height(8.dp))
                        Box {
                            OutlinedButton(onClick = { genreMenuOpen = true }, modifier = Modifier.fillMaxWidth()) {
                                Text("Genre: $genre", color = palette.textPrimary)
                            }
                            DropdownMenu(expanded = genreMenuOpen, onDismissRequest = { genreMenuOpen = false }) {
                                KAMWEFLEX_GENRES.forEach { g ->
                                    DropdownMenuItem(
                                        text = { Text(g) },
                                        onClick = { genre = g; genreMenuOpen = false }
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            Text("Choose Upload Type", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                listOf(false to "Free Upload", true to "Premium Upload").forEach { (premium, label) ->
                                    val selected = isPremium == premium
                                    Column(
                                        modifier = Modifier
                                            .weight(1f)
                                            .clip(RoundedCornerShape(12.dp))
                                            .background(if (selected) palette.primaryAccent.copy(alpha = 0.14f) else palette.surfaceElevated)
                                            .border(1.dp, if (selected) palette.primaryAccent else palette.textMuted.copy(alpha = 0.25f), RoundedCornerShape(12.dp))
                                            .clickable { isPremium = premium }
                                            .padding(12.dp)
                                    ) {
                                        Text(label, color = if (selected) palette.primaryAccent else palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                                        Text(
                                            if (premium) "Premium monetized release" else "Standard free-to-stream release",
                                            color = palette.textMuted,
                                            fontSize = 10.sp
                                        )
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("Auto-Distribute to 16+ Global Platforms", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                Text("Spotify, Apple Music, YouTube Music, SoundCloud, Audiomack, Boomplay & 10 more", color = palette.textMuted, fontSize = 11.sp)
                            }
                            Switch(checked = autoDistribute, onCheckedChange = { autoDistribute = it })
                        }
                        Spacer(Modifier.height(8.dp))
                        OutlinedButton(
                            onClick = {
                                mediaPickerLauncher.launch(
                                    if (mediaType == "video") arrayOf("video/*") else arrayOf("audio/*")
                                )
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.AudioFile, null, tint = palette.primaryAccent, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = if (pickedMediaUri != null) "Selected Media File ✓" else "Choose ${if (mediaType == "video") "MP4 Video" else "MP3 Audio"} File *",
                                color = if (pickedMediaUri != null) palette.primaryAccent else palette.textPrimary
                            )
                        }
                        Spacer(Modifier.height(8.dp))
                        OutlinedButton(
                            onClick = { coverPickerLauncher.launch(arrayOf("image/*")) },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Image, null, tint = palette.secondaryAccent, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = if (pickedCoverUri != null) "Selected Cover Artwork ✓" else "Select Cover Artwork (JPG/PNG)",
                                color = if (pickedCoverUri != null) palette.secondaryAccent else palette.textPrimary
                            )
                        }

                        if (mediaType == "audio") {
                            Spacer(Modifier.height(8.dp))
                            OutlinedButton(
                                onClick = { canvasPickerLauncher.launch(arrayOf("video/*")) },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Icon(Icons.Default.VideoLibrary, null, tint = palette.primaryAccent, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    text = if (pickedCanvasUri != null) "Selected 10-Second Canvas ✓" else "Add Canvas Video (Optional · Up to 10 Seconds)",
                                    color = if (pickedCanvasUri != null) palette.primaryAccent else palette.textPrimary
                                )
                            }
                            pickedCanvasUri?.let { uri ->
                                val name = remember(uri) { uploadUriDisplayName(uploadContext, uri) ?: "Canvas video" }
                                Text("Canvas: $name · Muted looping background", color = palette.primaryAccent, fontSize = 11.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        pickedMediaUri?.let { uri ->
                            val name = remember(uri) { uploadUriDisplayName(uploadContext, uri) ?: "Selected media file" }
                            Text("Media: $name", color = palette.primaryAccent, fontSize = 12.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                        pickedCoverUri?.let { uri ->
                            val name = remember(uri) { uploadUriDisplayName(uploadContext, uri) ?: "Selected cover artwork" }
                            Text("Cover artwork: $name", color = palette.secondaryAccent, fontSize = 12.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = lyricsInput,
                            onValueChange = { lyricsInput = it },
                            label = { Text("Lyrics (optional — published to Karaoke Player)") },
                            minLines = 3,
                            maxLines = 6,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(12.dp))
                        if (uploadErrorMessage.isNotBlank()) {
                            Text(
                                text = uploadErrorMessage,
                                color = Color(0xFFDC2626),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            Spacer(Modifier.height(8.dp))
                        }
                        if (uploading) {
                            LinearProgressIndicator(
                                progress = { uploadProgress / 100f },
                                modifier = Modifier.fillMaxWidth().height(4.dp),
                                color = palette.primaryAccent,
                                trackColor = palette.surfaceElevated
                            )
                            Spacer(Modifier.height(6.dp))
                            Text(
                                if (uploadProgress >= 100) "Finalizing release…" else "Uploading media${if (pickedCoverUri != null) ", cover artwork" else ""}${if (pickedCanvasUri != null) " and Canvas video" else ""}… $uploadProgress%",
                                color = palette.primaryAccent,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        Button(
                            enabled = canSubmitUpload && !uploading && !uploadAttemptGuard.get() && title.isNotBlank() && pickedMediaUri != null,
                            shape = RoundedCornerShape(50),
                            onClick = {
                                if (!uploadAttemptGuard.compareAndSet(false, true)) return@Button
                                val uri = pickedMediaUri ?: run {
                                    uploadAttemptGuard.set(false)
                                    return@Button
                                }
                                uploadErrorMessage = ""
                                uploading = true
                                uploadProgress = 0
                                vm.submitArtistUpload(
                                    title = title,
                                    artistName = artistName,
                                    featuring = featuring,
                                    album = album,
                                    genre = genre,
                                    lyrics = lyricsInput,
                                    mediaType = mediaType,
                                    isPremium = isPremium,
                                    mediaUri = uri,
                                    coverUri = pickedCoverUri,
                                    canvasUri = pickedCanvasUri,
                                    autoDistribute = autoDistribute,
                                    onProgress = { progress -> uploadProgress = progress.coerceIn(0, 100) }
                                ) { ok, message ->
                                    uploadAttemptGuard.set(false)
                                    uploading = false
                                    if (ok) {
                                        uploadErrorMessage = ""
                                        uploadProgress = 100
                                    } else {
                                        uploadErrorMessage = message.ifBlank { "Upload failed. Your selected files are still available. Tap Retry Upload to try again." }
                                    }
                                    if (ok) {
                                        title = ""
                                        featuring = ""
                                        album = ""
                                        lyricsInput = ""
                                        pickedMediaUri = null
                                        pickedCoverUri = null
                                        pickedCanvasUri = null
                                        uploadProgress = 0
                                        jumpToSection(StudioJumpTarget.RELEASES)
                                    }
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            if (uploading) {
                                CircularProgressIndicator(color = Color.Black, strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("Uploading to Kamweflex Cloud...", fontWeight = FontWeight.Bold)
                            } else {
                                Icon(Icons.Default.CloudUpload, null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text(if (uploadErrorMessage.isNotBlank()) "Retry Upload" else "Publish Release", fontWeight = FontWeight.ExtraBold)
                            }
                        }
                    }
                }

                "karaoke" -> {
                    val track = selectedKaraokeTrack
                    if (track == null) {
                        item {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(palette.surface)
                                    .padding(18.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Icon(Icons.Default.Lyrics, null, tint = palette.primaryAccent, modifier = Modifier.size(34.dp))
                                Spacer(Modifier.height(8.dp))
                                Text("No Audio Tracks Yet", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                Text("Upload an audio track first to write and synchronize Karaoke lyrics.", color = palette.textMuted, fontSize = 12.sp)
                            }
                        }
                    } else {
                        val parsedLines = karaokeLyricsDraft
                            .lines()
                            .map { it.trim() }
                            .filter { it.isNotEmpty() }
                        val isTrackPlaying = playerSnapshot.currentTrack?.id == track.id && playerSnapshot.isPlaying
                        val currentPosMs = if (playerSnapshot.currentTrack?.id == track.id) playerSnapshot.positionMs else 0L
                        val activeKaraokePreviewLine = syncedLinesDraft.firstOrNull {
                            it.timestampSet && it.endMs > it.startMs && currentPosMs in it.startMs..it.endMs
                        }
                        val nextKaraokePreviewLine = syncedLinesDraft.firstOrNull {
                            it.timestampSet && it.endMs > it.startMs && it.startMs > currentPosMs
                        }
                        val existingStatus = existingKaraokeRec?.status?.uppercase() ?: "NONE"

                        item {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(palette.surface)
                                    .padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text("Karaoke Lyrics Studio", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                                    Text(
                                        text = existingStatus,
                                        color = if (existingStatus == "PUBLISHED") palette.primaryAccent else palette.secondaryAccent,
                                        fontSize = 10.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(6.dp))
                                            .background(palette.surfaceElevated)
                                            .padding(horizontal = 8.dp, vertical = 4.dp)
                                    )
                                }
                                Text(
                                    text = if (karaokeRequireApproval) {
                                        "Edit lyrics, tap timestamps in real time with your song, and submit for quick review."
                                    } else {
                                        "Edit lyrics, tap timestamps in real time with your song, and publish straight to listeners."
                                    },
                                    color = palette.textMuted,
                                    fontSize = 11.sp
                                )
                                if (existingKaraokeRec?.status == "rejected" && existingKaraokeRec.rejectionReason.isNotBlank()) {
                                    Column(
                                        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(palette.danger.copy(alpha = 0.10f)).padding(10.dp),
                                        verticalArrangement = Arrangement.spacedBy(3.dp)
                                    ) {
                                        Text("Admin correction requested", color = palette.danger, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                        Text(existingKaraokeRec.rejectionReason, color = palette.textPrimary, fontSize = 12.sp)
                                        Text("Make the requested changes below, then submit the lyrics again.", color = palette.textMuted, fontSize = 10.sp)
                                    }
                                }

                                Box {
                                    OutlinedButton(onClick = { karaokeTrackMenuOpen = true }, modifier = Modifier.fillMaxWidth()) {
                                        Text("Track: ${track.title}", color = palette.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                    DropdownMenu(expanded = karaokeTrackMenuOpen, onDismissRequest = { karaokeTrackMenuOpen = false }) {
                                        myAudioReleases.forEach { tr ->
                                            DropdownMenuItem(
                                                text = { Text(tr.title) },
                                                onClick = {
                                                    selectedKaraokeTrackId = tr.id
                                                    karaokeTrackMenuOpen = false
                                                }
                                            )
                                        }
                                    }
                                }

                                // Live Audio Preview & Sync Bar
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(palette.surfaceElevated)
                                        .padding(10.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Button(
                                            onClick = {
                                                if (playerSnapshot.currentTrack?.id == track.id) {
                                                    KamweflexPlaybackBus.togglePlayPause()
                                                } else {
                                                    vm.playTrack(track, expandPlayer = false)
                                                }
                                            },
                                            shape = RoundedCornerShape(50),
                                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                            modifier = Modifier.height(34.dp)
                                        ) {
                                            Icon(
                                                if (isTrackPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                                                null,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Spacer(Modifier.width(4.dp))
                                            Text(if (isTrackPlaying) "Pause" else "Play Preview", fontSize = 11.sp, fontWeight = FontWeight.ExtraBold)
                                        }
                                        Text(
                                            text = formatDurationMs(currentPosMs),
                                            color = palette.secondaryAccent,
                                            fontWeight = FontWeight.ExtraBold,
                                            fontSize = 14.sp
                                        )
                                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                            OutlinedButton(
                                                onClick = {
                                                    if (playerSnapshot.currentTrack?.id == track.id) {
                                                        KamweflexPlaybackBus.jumpByMs(-500L)
                                                    }
                                                },
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                modifier = Modifier.height(30.dp)
                                            ) {
                                                Icon(Icons.Default.FastRewind, null, tint = palette.textPrimary, modifier = Modifier.size(13.dp))
                                                Text("-0.5s", color = palette.textPrimary, fontSize = 10.sp)
                                            }
                                            OutlinedButton(
                                                onClick = {
                                                    if (playerSnapshot.currentTrack?.id == track.id) {
                                                        KamweflexPlaybackBus.jumpByMs(500L)
                                                    }
                                                },
                                                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                                modifier = Modifier.height(30.dp)
                                            ) {
                                                Text("+0.5s", color = palette.textPrimary, fontSize = 10.sp)
                                                Icon(Icons.Default.FastForward, null, tint = palette.textPrimary, modifier = Modifier.size(13.dp))
                                            }
                                        }
                                    }

                                    OutlinedButton(
                                        onClick = {
                                            if (playerSnapshot.currentTrack?.id != track.id) {
                                                scope.launch {
                                                    vm.playTrack(track, expandPlayer = false)
                                                    delay(300L)
                                                    KamweflexPlaybackBus.seekToMs(0L)
                                                    KamweflexPlaybackBus.resumePlayback()
                                                }
                                            } else {
                                                KamweflexPlaybackBus.seekToMs(0L)
                                                KamweflexPlaybackBus.resumePlayback()
                                            }
                                        },
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(50)
                                    ) {
                                        Icon(Icons.Default.Refresh, null, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(5.dp))
                                        Text("Restart Track from Beginning", fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                    }

                                    // Tap-to-Sync Action Row
                                    if (parsedLines.isNotEmpty()) {
                                        val nextLineIdx = syncCursorIndex.coerceIn(0, parsedLines.lastIndex)
                                        val stampLabel = formatTimestampTag(currentPosMs)
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                            Button(
                                                onClick = {
                                                    if (playerSnapshot.currentTrack?.id != track.id) {
                                                        vm.playTrack(track, expandPlayer = false)
                                                    }
                                                    val idx = syncCursorIndex.coerceIn(0, parsedLines.lastIndex)
                                                    val nowMs = currentPosMs.coerceAtLeast(0L)
                                                    val base = syncedLinesDraft.toMutableList()
                                                    while (base.size < parsedLines.size) {
                                                        val fallbackStart = (base.lastOrNull()?.endMs ?: 0L)
                                                        base.add(
                                                            KaraokeLyricLine(
                                                                id = "l_${base.size}",
                                                                text = parsedLines[base.size],
                                                                startMs = fallbackStart,
                                                                endMs = fallbackStart + 3500L,
                                                                timestampSet = false
                                                            )
                                                        )
                                                    }
                                                    if (idx > 0 && idx - 1 < base.size) {
                                                        val prev = base[idx - 1]
                                                        base[idx - 1] = prev.copy(endMs = nowMs.coerceAtLeast(prev.startMs + 400L))
                                                    }
                                                    base[idx] = base[idx].copy(
                                                        text = parsedLines[idx],
                                                        startMs = nowMs,
                                                        endMs = (nowMs + 4000L),
                                                        timestampSet = true
                                                    )
                                                    syncedLinesDraft = base.take(parsedLines.size)
                                                    if (idx < parsedLines.lastIndex) {
                                                        syncCursorIndex = idx + 1
                                                    } else {
                                                        vm.pushToast("All ${parsedLines.size} lyric lines stamped!", ToastTone.SUCCESS)
                                                    }
                                                },
                                                shape = RoundedCornerShape(50),
                                                colors = ButtonDefaults.buttonColors(containerColor = palette.secondaryAccent, contentColor = Color.Black),
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Icon(Icons.Default.TouchApp, null, modifier = Modifier.size(16.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text(
                                                    "Tap Line ${nextLineIdx + 1}/${parsedLines.size} [$stampLabel]",
                                                    fontWeight = FontWeight.ExtraBold,
                                                    fontSize = 11.sp,
                                                    maxLines = 1
                                                )
                                            }
                                            OutlinedButton(
                                                onClick = {
                                                    syncCursorIndex = 0
                                                    syncedLinesDraft = emptyList()
                                                    karaokePreviewEnabled = false
                                                    vm.pushToast("Cleared timing stamps.", ToastTone.INFO)
                                                },
                                                shape = RoundedCornerShape(50)
                                            ) {
                                                Icon(Icons.Default.Refresh, null, tint = palette.textPrimary, modifier = Modifier.size(15.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text("Clear All", color = palette.textPrimary, fontSize = 11.sp)
                                            }
                                        }
                                        Text(
                                            text = "Next line: \"${parsedLines[nextLineIdx]}\"",
                                            color = palette.primaryAccent,
                                            fontSize = 11.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        OutlinedButton(
                                            onClick = {
                                                val previewStartMs = syncedLinesDraft.firstOrNull { it.timestampSet && it.endMs > it.startMs }?.startMs ?: 0L
                                                karaokePreviewEnabled = true
                                                if (playerSnapshot.currentTrack?.id != track.id) {
                                                    scope.launch {
                                                        vm.playTrack(track, expandPlayer = false)
                                                        delay(300L)
                                                        KamweflexPlaybackBus.seekToMs(previewStartMs)
                                                        KamweflexPlaybackBus.resumePlayback()
                                                    }
                                                } else {
                                                    KamweflexPlaybackBus.seekToMs(previewStartMs)
                                                    KamweflexPlaybackBus.resumePlayback()
                                                }
                                                vm.pushToast("Previewing karaoke timing from ${formatTimestampTag(previewStartMs)}.", ToastTone.INFO)
                                            },
                                            enabled = syncedLinesDraft.any { it.timestampSet && it.endMs > it.startMs },
                                            modifier = Modifier.fillMaxWidth(),
                                            shape = RoundedCornerShape(50)
                                        ) {
                                            Icon(Icons.Default.PlayArrow, null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(5.dp))
                                            Text("Preview Timing Before Publishing", fontWeight = FontWeight.Bold, fontSize = 11.sp)
                                        }
                                        if (karaokePreviewEnabled) {
                                            Column(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clip(RoundedCornerShape(10.dp))
                                                    .background(palette.surfaceElevated)
                                                    .border(1.dp, palette.primaryAccent.copy(alpha = 0.55f), RoundedCornerShape(10.dp))
                                                    .padding(12.dp),
                                                verticalArrangement = Arrangement.spacedBy(5.dp)
                                            ) {
                                                Text("LIVE KARAOKE PREVIEW", color = palette.primaryAccent, fontSize = 9.sp, fontWeight = FontWeight.ExtraBold)
                                                Text(
                                                    activeKaraokePreviewLine?.text
                                                        ?: nextKaraokePreviewLine?.let { "Up next: ${it.text}" }
                                                        ?: "No lyric is timed at this moment.",
                                                    color = palette.textPrimary,
                                                    fontSize = 16.sp,
                                                    fontWeight = FontWeight.ExtraBold
                                                )
                                                Text(
                                                    "Audio position ${formatTimestampTag(currentPosMs)}",
                                                    color = palette.textMuted,
                                                    fontSize = 10.sp
                                                )
                                            }
                                        }
                                    }
                                }

                                OutlinedTextField(
                                    value = lyricsPasteInput,
                                    onValueChange = { lyricsPasteInput = it },
                                    label = { Text("Paste lyrics here") },
                                    placeholder = { Text("Paste the complete lyrics. Each new line becomes an editable lyric line.") },
                                    minLines = 4,
                                    maxLines = 8,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedButton(
                                    enabled = lyricsPasteInput.isNotBlank(),
                                    onClick = {
                                        val split = lyricsPasteInput
                                            .replace("\r\n", "\n")
                                            .replace('\r', '\n')
                                            .lines()
                                            .map { it.trim() }
                                            .filter { it.isNotEmpty() }
                                            .take(400)
                                        karaokeLyricsDraft = split.joinToString("\n")
                                        syncedLinesDraft = emptyList()
                                        syncCursorIndex = 0
                                        lyricsPasteInput = ""
                                        vm.pushToast("Split ${split.size} lyric lines. You can now edit and sync each line.", ToastTone.SUCCESS)
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(Icons.Default.Lyrics, null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Split into Editable Lines")
                                }
                                Text(
                                    text = "Editable Lyric Lines (${parsedLines.size})",
                                    color = palette.textPrimary,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 12.sp
                                )
                                Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                                    parsedLines.forEachIndexed { idx, lyric ->
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(text = "${idx + 1}.", color = palette.secondaryAccent, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                            Spacer(Modifier.width(6.dp))
                                            OutlinedTextField(
                                                value = lyric,
                                                onValueChange = { edited ->
                                                    val updated = parsedLines.toMutableList()
                                                    updated[idx] = edited
                                                    karaokeLyricsDraft = updated.joinToString("\n")
                                                    if (idx < syncedLinesDraft.size) {
                                                        val synced = syncedLinesDraft.toMutableList()
                                                        synced[idx] = synced[idx].copy(text = edited)
                                                        syncedLinesDraft = synced
                                                    }
                                                },
                                                minLines = 1,
                                                maxLines = 3,
                                                modifier = Modifier.weight(1f),
                                                placeholder = { Text("Lyric line ${idx + 1}") }
                                            )
                                            IconButton(onClick = { syncCursorIndex = idx }) {
                                                Icon(Icons.Default.TouchApp, contentDescription = "Select line ${idx + 1} for timing", tint = if (syncCursorIndex == idx) palette.primaryAccent else palette.textMuted)
                                            }
                                            IconButton(
                                                onClick = {
                                                    val updated = parsedLines.toMutableList().also { it.removeAt(idx) }
                                                    karaokeLyricsDraft = updated.joinToString("\n")
                                                    if (idx < syncedLinesDraft.size) {
                                                        syncedLinesDraft = syncedLinesDraft.toMutableList().also { it.removeAt(idx) }
                                                    }
                                                    syncCursorIndex = if (updated.isEmpty()) 0 else syncCursorIndex.coerceAtMost(updated.lastIndex)
                                                },
                                                enabled = parsedLines.isNotEmpty()
                                            ) {
                                                Icon(Icons.Default.Close, contentDescription = "Remove lyric line ${idx + 1}", tint = palette.danger)
                                            }
                                        }
                                    }
                                }
                                OutlinedButton(
                                    enabled = parsedLines.size < 400,
                                    onClick = {
                                        val updated = parsedLines + "New lyric line"
                                        karaokeLyricsDraft = updated.joinToString("\n")
                                        syncCursorIndex = updated.lastIndex
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(Icons.Default.Add, null, modifier = Modifier.size(15.dp))
                                    Spacer(Modifier.width(5.dp))
                                    Text("Add Lyric Line")
                                }

                                if (syncedLinesDraft.isNotEmpty()) {
                                    Text(
                                        text = "Lyric Timing (${syncedLinesDraft.size}) — tap timed lines to jump, or clear and re-time a line:",
                                        color = palette.textPrimary,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 12.sp
                                    )
                                    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                        syncedLinesDraft.forEachIndexed { idx, line ->
                                            val isCursor = idx == syncCursorIndex
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clip(RoundedCornerShape(8.dp))
                                                    .background(if (isCursor) palette.primaryAccent.copy(alpha = 0.16f) else palette.surfaceElevated)
                                                    .clickable {
                                                        syncCursorIndex = idx
                                                        if (line.timestampSet) {
                                                            if (playerSnapshot.currentTrack?.id != track.id) {
                                                                vm.playTrack(track, expandPlayer = false)
                                                            }
                                                            KamweflexPlaybackBus.seekToMs(line.startMs)
                                                        }
                                                    }
                                                    .padding(horizontal = 10.dp, vertical = 7.dp),
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Text(
                                                    text = if (!line.timestampSet || line.endMs <= line.startMs) "UNSET" else formatTimestampTag(line.startMs),
                                                    color = palette.secondaryAccent,
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 11.sp
                                                )
                                                TextButton(
                                                    enabled = line.timestampSet,
                                                    onClick = {
                                                        val shiftedStart = (line.startMs - 100L).coerceAtLeast(0L)
                                                        val delta = shiftedStart - line.startMs
                                                        syncedLinesDraft = syncedLinesDraft.mapIndexed { lineIndex, item ->
                                                            if (lineIndex == idx) item.copy(
                                                                startMs = shiftedStart,
                                                                endMs = maxOf(shiftedStart + 400L, item.endMs + delta)
                                                            ) else item
                                                        }
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 3.dp, vertical = 0.dp),
                                                    modifier = Modifier.height(28.dp)
                                                ) {
                                                    Text("-0.1", color = palette.textMuted, fontSize = 9.sp)
                                                }
                                                TextButton(
                                                    enabled = line.timestampSet,
                                                    onClick = {
                                                        val shiftedStart = line.startMs + 100L
                                                        val delta = shiftedStart - line.startMs
                                                        syncedLinesDraft = syncedLinesDraft.mapIndexed { lineIndex, item ->
                                                            if (lineIndex == idx) item.copy(
                                                                startMs = shiftedStart,
                                                                endMs = maxOf(shiftedStart + 400L, item.endMs + delta)
                                                            ) else item
                                                        }
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 3.dp, vertical = 0.dp),
                                                    modifier = Modifier.height(28.dp)
                                                ) {
                                                    Text("+0.1", color = palette.textMuted, fontSize = 9.sp)
                                                }
                                                Spacer(Modifier.width(4.dp))
                                                TextButton(
                                                    enabled = line.timestampSet,
                                                    onClick = {
                                                        syncedLinesDraft = syncedLinesDraft.mapIndexed { lineIndex, item ->
                                                            if (lineIndex == idx) item.copy(startMs = 0L, endMs = 0L, timestampSet = false) else item
                                                        }
                                                        syncCursorIndex = idx
                                                        vm.pushToast("Timestamp cleared for line ${idx + 1}.", ToastTone.INFO)
                                                    },
                                                    contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp),
                                                    modifier = Modifier.height(28.dp)
                                                ) {
                                                    Icon(Icons.Default.Close, contentDescription = null, tint = palette.danger, modifier = Modifier.size(13.dp))
                                                    Spacer(Modifier.width(2.dp))
                                                    Text("Clear", color = palette.danger, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                                                }
                                                Text(
                                                    text = line.text,
                                                    color = palette.textPrimary,
                                                    fontSize = 12.sp,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                    modifier = Modifier.weight(1f)
                                                )
                                            }
                                        }
                                    }
                                }

                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                    OutlinedButton(
                                        enabled = !karaokeSaving && karaokeLyricsDraft.isNotBlank(),
                                        shape = RoundedCornerShape(50),
                                        onClick = {
                                            karaokeSaving = true
                                            vm.saveKaraokeLyrics(
                                                track = track,
                                                lyricsText = karaokeLyricsDraft,
                                                syncedLines = syncedLinesDraft,
                                                syncMethod = if (syncedLinesDraft.isNotEmpty()) "tap" else "manual",
                                                submitForReview = false
                                            ) { karaokeSaving = false }
                                        },
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text("Save Draft", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                    }
                                    Button(
                                        enabled = !karaokeSaving && karaokeLyricsDraft.isNotBlank(),
                                        shape = RoundedCornerShape(50),
                                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                        onClick = {
                                            karaokeSaving = true
                                            vm.saveKaraokeLyrics(
                                                track = track,
                                                lyricsText = karaokeLyricsDraft,
                                                syncedLines = syncedLinesDraft,
                                                syncMethod = if (syncedLinesDraft.isNotEmpty()) "tap" else "manual",
                                                submitForReview = true
                                            ) { karaokeSaving = false }
                                        },
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text(
                                            text = if (karaokeSaving) "Saving..." else if (karaokeRequireApproval) "Submit Lyrics" else "Publish Live",
                                            fontWeight = FontWeight.ExtraBold,
                                            fontSize = 12.sp
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                "repair" -> {
                    val track = selectedRepairTrack
                    item {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(palette.surface)
                                .padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.Build, null, tint = palette.secondaryAccent, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Repair Media & Track Info", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                            }
                            Text(
                                text = "Update your track's genre immediately, or submit corrected artwork, audio/video file, and credits for review.",
                                color = palette.textMuted,
                                fontSize = 11.sp
                            )

                            if (track == null) {
                                Text("Upload a track first to repair its media or details.", color = palette.textMuted, fontSize = 12.sp)
                            } else {
                                Box {
                                    OutlinedButton(onClick = { repairTrackMenuOpen = true }, modifier = Modifier.fillMaxWidth()) {
                                        Text("Release: ${track.title}", color = palette.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                    DropdownMenu(expanded = repairTrackMenuOpen, onDismissRequest = { repairTrackMenuOpen = false }) {
                                        myReleases.forEach { tr ->
                                            DropdownMenuItem(
                                                text = { Text("${tr.title} (${tr.genre})") },
                                                onClick = {
                                                    selectedRepairTrackId = tr.id
                                                    repairTrackMenuOpen = false
                                                }
                                            )
                                        }
                                    }
                                }

                                // Instant Genre Repair Card
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(palette.surfaceElevated)
                                        .padding(10.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text("Quick Repair Genre / Style", color = palette.primaryAccent, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Box(modifier = Modifier.weight(1f)) {
                                            OutlinedButton(onClick = { repairGenreMenuOpen = true }, modifier = Modifier.fillMaxWidth()) {
                                                Text(repairGenre, color = palette.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            }
                                            DropdownMenu(expanded = repairGenreMenuOpen, onDismissRequest = { repairGenreMenuOpen = false }) {
                                                KAMWEFLEX_GENRES.forEach { g ->
                                                    DropdownMenuItem(
                                                        text = { Text(g) },
                                                        onClick = { repairGenre = g; repairGenreMenuOpen = false }
                                                    )
                                                }
                                            }
                                        }
                                        Button(
                                            enabled = !repairGenreBusy && repairGenre != track.genre,
                                            shape = RoundedCornerShape(50),
                                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                            onClick = {
                                                repairGenreBusy = true
                                                vm.repairTrackGenre(track.id, repairGenre) {
                                                    repairGenreBusy = false
                                                }
                                            }
                                        ) {
                                            Text(if (repairGenreBusy) "Saving..." else "Save Genre", fontWeight = FontWeight.ExtraBold, fontSize = 11.sp)
                                        }
                                    }
                                }

                                OutlinedTextField(
                                    value = repairTitle,
                                    onValueChange = { repairTitle = it },
                                    label = { Text("Corrected Title") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedTextField(
                                    value = repairArtist,
                                    onValueChange = { repairArtist = it },
                                    label = { Text("Corrected Primary Artist") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    OutlinedTextField(
                                        value = repairFeaturing,
                                        onValueChange = { repairFeaturing = it },
                                        label = { Text("Featuring") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f)
                                    )
                                    OutlinedTextField(
                                        value = repairProducer,
                                        onValueChange = { repairProducer = it },
                                        label = { Text("Producer") },
                                        singleLine = true,
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                                OutlinedTextField(
                                    value = repairAlbum,
                                    onValueChange = { repairAlbum = it },
                                    label = { Text("Album / EP") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedButton(
                                    onClick = {
                                        repairMediaPickerLauncher.launch(
                                            if (track.isVideo) arrayOf("video/*") else arrayOf("audio/*")
                                        )
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(Icons.Default.AudioFile, null, tint = palette.primaryAccent, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        text = if (repairMediaUri != null) "Replacement Media Selected ✓" else "Replace ${if (track.isVideo) "Video" else "Audio"} File (optional)",
                                        color = if (repairMediaUri != null) palette.primaryAccent else palette.textPrimary
                                    )
                                }
                                OutlinedButton(
                                    onClick = { repairCoverPickerLauncher.launch(arrayOf("image/*")) },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Icon(Icons.Default.Image, null, tint = palette.secondaryAccent, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        text = if (repairCoverUri != null) "Replacement Cover Selected ✓" else "Replace Cover Artwork (optional)",
                                        color = if (repairCoverUri != null) palette.secondaryAccent else palette.textPrimary
                                    )
                                }

                                if (!track.isVideo) {
                                    OutlinedButton(
                                        onClick = { repairCanvasPickerLauncher.launch(arrayOf("video/*")) },
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Icon(Icons.Default.VideoLibrary, null, tint = palette.primaryAccent, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(8.dp))
                                        Text(
                                            text = if (repairCanvasUri != null) "Replacement Canvas Selected ✓" else "Add / Replace 10-Second Canvas (optional)",
                                            color = if (repairCanvasUri != null) palette.primaryAccent else palette.textPrimary
                                        )
                                    }
                                    if (repairCanvasUri != null) {
                                        Text("Canvas selected · muted looping background · maximum 10 seconds", color = palette.primaryAccent, fontSize = 11.sp)
                                    }
                                }
                                OutlinedTextField(
                                    value = repairNote,
                                    onValueChange = { repairNote = it },
                                    label = { Text("What needs fixing? (note)") },
                                    minLines = 2,
                                    maxLines = 4,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                if (repairSubmitting && (repairMediaUri != null || repairCoverUri != null || repairProgress > 0)) {
                                    LinearProgressIndicator(
                                        progress = { repairProgress / 100f },
                                        modifier = Modifier.fillMaxWidth().height(4.dp),
                                        color = palette.secondaryAccent,
                                        trackColor = palette.surfaceElevated
                                    )
                                    Text(
                                        text = if (repairProgress >= 98) "Finalizing repair submission…" else "Uploading replacement media… $repairProgress%",
                                        color = palette.secondaryAccent,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                                Button(
                                    enabled = !repairSubmitting &&
                                        (repairMediaUri != null || repairCoverUri != null || repairCanvasUri != null ||
                                            repairTitle.trim() != track.title ||
                                            repairArtist.trim() != track.artistName ||
                                            repairFeaturing.trim() != track.featuring ||
                                            repairProducer.trim() != track.producer ||
                                            repairAlbum.trim() != track.album ||
                                            repairNote.isNotBlank()),
                                    shape = RoundedCornerShape(50),
                                    colors = ButtonDefaults.buttonColors(containerColor = palette.secondaryAccent, contentColor = Color.Black),
                                    onClick = {
                                        repairSubmitting = true
                                        repairProgress = 0
                                        vm.submitMediaRepairRequest(
                                            track = track,
                                            proposedTitle = repairTitle,
                                            proposedArtistName = repairArtist,
                                            proposedFeaturing = repairFeaturing,
                                            proposedProducer = repairProducer,
                                            proposedAlbum = repairAlbum,
                                            note = repairNote,
                                            mediaUri = repairMediaUri,
                                            coverUri = repairCoverUri,
                                            canvasUri = repairCanvasUri,
                                            onProgress = { pct -> repairProgress = pct.coerceIn(0, 100) }
                                        ) { ok ->
                                            repairSubmitting = false
                                            if (ok) {
                                                repairNote = ""
                                                repairMediaUri = null
                                                repairCoverUri = null
                                                repairCanvasUri = null
                                            }
                                            repairProgress = 0
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    if (repairSubmitting) {
                                        CircularProgressIndicator(color = Color.Black, strokeWidth = 2.dp, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("Submitting Repair...", fontWeight = FontWeight.ExtraBold)
                                    } else {
                                        Text("Submit Media Repair Request", fontWeight = FontWeight.ExtraBold)
                                    }
                                }
                            }
                        }
                    }

                    if (repairRequests.isNotEmpty()) {
                        item {
                            Text(
                                text = "Recent Repair Requests (${repairRequests.size})",
                                color = palette.textPrimary,
                                fontWeight = FontWeight.Bold,
                                fontSize = 14.sp,
                                modifier = Modifier.padding(top = 4.dp)
                            )
                        }
                        items(repairRequests, key = { it.id }) { req ->
                            val stColor = when (req.status) {
                                "approved" -> palette.primaryAccent
                                "rejected" -> palette.danger
                                else -> palette.secondaryAccent
                            }
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(palette.surface)
                                    .padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(req.trackTitle, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                    Text(req.status.uppercase(), color = stColor, fontWeight = FontWeight.ExtraBold, fontSize = 10.sp)
                                }
                                if (req.note.isNotBlank()) {
                                    Text(req.note, color = palette.textMuted, fontSize = 11.sp)
                                }
                                if (req.rejectionReason.isNotBlank()) {
                                    Text("Reason: ${req.rejectionReason}", color = palette.danger, fontSize = 11.sp)
                                }
                            }
                        }
                    }
                }

                else -> {
                    val selectedTrack = myReleases.firstOrNull { it.id == selectedDistTrackId } ?: myReleases.firstOrNull()
                    if (selectedTrack == null) {
                        item {
                            Text(
                                text = "Upload a release first to distribute across Spotify, Apple Music, YouTube Music, SoundCloud, Audiomack, and 11+ global platforms.",
                                color = palette.textMuted,
                                fontSize = 13.sp,
                                modifier = Modifier.padding(12.dp)
                            )
                        }
                    } else {
                        val distRecord = distributionReleases[selectedTrack.id]
                        val entriesById = distRecord?.platforms?.associateBy { it.platformId }.orEmpty()

                        item {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(palette.surface)
                                    .padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text("Global Store Distribution (16+ Platforms)", color = palette.textPrimary, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                                Box {
                                    OutlinedButton(onClick = { distTrackMenuOpen = true }, modifier = Modifier.fillMaxWidth()) {
                                        Text("Release: ${selectedTrack.title}", color = palette.textPrimary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                    DropdownMenu(expanded = distTrackMenuOpen, onDismissRequest = { distTrackMenuOpen = false }) {
                                        myReleases.forEach { tr ->
                                            DropdownMenuItem(
                                                text = { Text(tr.title) },
                                                onClick = {
                                                    selectedDistTrackId = tr.id
                                                    distTrackMenuOpen = false
                                                }
                                            )
                                        }
                                    }
                                }

                                if (distRecord != null) {
                                    Text(
                                        text = "ISRC: ${distRecord.isrc} · UPC: ${distRecord.upc}",
                                        color = palette.primaryAccent,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 12.sp
                                    )
                                    Text(
                                        text = "Channel: Global Store Delivery · Status: ${distRecord.overallStatus.uppercase()}",
                                        color = palette.textMuted,
                                        fontSize = 11.sp
                                    )
                                } else {
                                    Text(
                                        text = "Not queued yet — tap Distribute below to assign ISRC/UPC & prepare your Global Store Release.",
                                        color = palette.textMuted,
                                        fontSize = 12.sp
                                    )
                                }

                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                    Button(
                                        enabled = !distBusy,
                                        shape = RoundedCornerShape(50),
                                        onClick = {
                                            distBusy = true
                                            vm.distributeTrackGlobally(selectedTrack.id) {
                                                distBusy = false
                                            }
                                        },
                                        colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Icon(Icons.Default.Language, null, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(5.dp))
                                        Text(if (distBusy) "Working..." else "Distribute", fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
                                    }
                                    OutlinedButton(
                                        enabled = !distBusy,
                                        shape = RoundedCornerShape(50),
                                        onClick = {
                                            distBusy = true
                                            vm.syncDistributionLinks(selectedTrack.id) {
                                                distBusy = false
                                            }
                                        },
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Icon(Icons.Default.Sync, null, tint = palette.textPrimary, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(5.dp))
                                        Text("Sync Links", color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                    }
                                }

                                if (distRecord != null) {
                                    val baseApi = BuildConfig.KAMWEFLEX_API_URL.trimEnd('/')
                                    val feedHref = distRecord.ddexXmlUrl.ifBlank { "/api/distribution/ddex/${selectedTrack.id}.xml" }
                                        .let { if (it.startsWith("http")) it else "$baseApi$it" }
                                    TextButton(
                                        onClick = {
                                            runCatching {
                                                val i = Intent(Intent.ACTION_VIEW, Uri.parse(feedHref)).apply {
                                                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                                }
                                                context.startActivity(i)
                                            }
                                        },
                                        contentPadding = PaddingValues(0.dp)
                                    ) {
                                        Icon(Icons.Default.OpenInNew, null, tint = palette.primaryAccent, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("View Release Metadata Feed", color = palette.primaryAccent, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                    }
                                }
                            }
                        }

                        items(GLOBAL_DSP_LIST, key = { it.first }) { (platformId, platformName) ->
                            val entry: DistributionPlatformEntry? = entriesById[platformId]
                            val st = entry?.status ?: "queued_ddex"
                            val verifiedUrl = entry?.externalUrl.orEmpty()
                            val hasValidUrl = verifiedUrl.startsWith("https://") || verifiedUrl.startsWith("http://")
                            val statusColor = when (st) {
                                "live_verified" -> palette.primaryAccent
                                "submitted_to_aggregator", "api_submitted" -> palette.secondaryAccent
                                "action_required" -> palette.danger
                                else -> palette.textMuted
                            }
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(palette.surface)
                                    .padding(horizontal = 12.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(platformName, color = palette.textPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                    Text(
                                        text = when (st) {
                                            "live_verified" -> "Live Verified"
                                            "submitted_to_aggregator" -> "Submitted to Partner Stores"
                                            "api_submitted" -> "Submitted to Store"
                                            "action_required" -> entry?.note?.ifBlank { "Action Required" } ?: "Action Required"
                                            else -> "Queued for Delivery"
                                        },
                                        color = statusColor,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                if (hasValidUrl) {
                                    TextButton(onClick = {
                                        runCatching {
                                            val i = Intent(Intent.ACTION_VIEW, Uri.parse(verifiedUrl)).apply {
                                                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                            }
                                            context.startActivity(i)
                                        }
                                    }) {
                                        Icon(Icons.Default.CheckCircle, null, tint = palette.primaryAccent, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text("Open", color = palette.primaryAccent, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                                TextButton(onClick = {
                                    manualUrlDraft = verifiedUrl
                                    editingLinkPlatform = platformId to platformName
                                }) {
                                    Text("Set Link", color = palette.textMuted, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (editingLyricsTrack != null) {
        val target = editingLyricsTrack!!
        val initialText = songLyricsMap[target.id]?.lyricsText?.takeIf { it.isNotBlank() } ?: target.lyrics
        var lyricsDraft by remember(target.id) { mutableStateOf(initialText) }
        var saving by remember { mutableStateOf(false) }

        Dialog(onDismissRequest = { editingLyricsTrack = null }) {
            Surface(
                color = palette.surface,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, palette.border, RoundedCornerShape(16.dp))
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("Publish Lyrics · ${target.title}", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = lyricsDraft,
                        onValueChange = { lyricsDraft = it },
                        label = { Text("Song Lyrics") },
                        minLines = 6,
                        maxLines = 12,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                        TextButton(onClick = {
                            selectedKaraokeTrackId = target.id
                            editingLyricsTrack = null
                            jumpToSection(StudioJumpTarget.KARAOKE)
                        }) {
                            Text("Sync in Studio", color = palette.secondaryAccent, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                        Row {
                            TextButton(onClick = { editingLyricsTrack = null }) {
                                Text("Cancel", color = palette.textMuted)
                            }
                            Spacer(Modifier.width(6.dp))
                            Button(
                                enabled = !saving && lyricsDraft.isNotBlank(),
                                shape = RoundedCornerShape(50),
                                onClick = {
                                    saving = true
                                    vm.saveKaraokeLyrics(
                                        track = target,
                                        lyricsText = lyricsDraft,
                                        syncedLines = songLyricsMap[target.id]?.syncedLyrics.orEmpty(),
                                        syncMethod = "manual",
                                        submitForReview = true
                                    ) { ok ->
                                        saving = false
                                        if (ok) editingLyricsTrack = null
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
                            ) {
                                Text(if (saving) "Saving..." else if (karaokeRequireApproval) "Submit" else "Publish", fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }
    }

    if (editingLinkPlatform != null) {
        val (platId, platName) = editingLinkPlatform!!
        val targetTrackId = myReleases.firstOrNull { it.id == selectedDistTrackId }?.id ?: myReleases.firstOrNull()?.id.orEmpty()
        var savingLink by remember { mutableStateOf(false) }

        Dialog(onDismissRequest = { editingLinkPlatform = null }) {
            Surface(
                color = palette.surface,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, palette.border, RoundedCornerShape(16.dp))
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text("$platName Verified Link", color = palette.primaryAccent, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                    Spacer(Modifier.height(6.dp))
                    Text("Paste your live https:// storefront URL once approved on $platName.", color = palette.textMuted, fontSize = 12.sp)
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = manualUrlDraft,
                        onValueChange = { manualUrlDraft = it },
                        label = { Text("https://...") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.End, modifier = Modifier.fillMaxWidth()) {
                        TextButton(onClick = { editingLinkPlatform = null }) {
                            Text("Cancel", color = palette.textMuted)
                        }
                        Spacer(Modifier.width(6.dp))
                        Button(
                            enabled = !savingLink && targetTrackId.isNotBlank() &&
                                (manualUrlDraft.trim().startsWith("https://") || manualUrlDraft.trim().startsWith("http://")),
                            shape = RoundedCornerShape(50),
                            onClick = {
                                savingLink = true
                                vm.updateManualDistributionLink(targetTrackId, platId, manualUrlDraft.trim()) { ok ->
                                    savingLink = false
                                    if (ok) editingLinkPlatform = null
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black)
                        ) {
                            Text(if (savingLink) "Saving..." else "Save Link", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StudioStatBox(
    label: String,
    value: String,
    valueColor: Color,
    modifier: Modifier = Modifier
) {
    val palette = LocalKamweflexColors.current
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(palette.surfaceElevated)
            .padding(10.dp)
    ) {
        Text(label, color = palette.textMuted, fontSize = 10.sp)
        Text(value, color = valueColor, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, maxLines = 1)
    }
}

private fun selectedKaraokeTrackIdOrNull(currentTrackId: String?, myAudio: List<Track>): String? {
    if (currentTrackId.isNullOrBlank()) return null
    return myAudio.firstOrNull { it.id == currentTrackId }?.id
}

private fun formatTimestampTag(ms: Long): String {
    val safe = ms.coerceAtLeast(0L)
    val mins = safe / 60_000L
    val secs = (safe % 60_000L) / 1000L
    val centis = (safe % 1000L) / 10L
    return String.format(Locale.US, "%02d:%02d.%02d", mins, secs, centis)
}

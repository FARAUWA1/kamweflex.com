package com.kamweflex.app.ui

import android.app.Activity
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.displayCutoutPadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalanceWallet
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Album
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.LibraryMusic
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.VideoLibrary
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.core.view.WindowCompat
import com.kamweflex.app.AppUpdateInfo
import com.kamweflex.app.AppUpdateState
import com.kamweflex.app.BuildConfig
import com.kamweflex.app.KamweflexPage
import com.kamweflex.app.KamweflexPlaybackBus
import com.kamweflex.app.KamweflexViewModel
import com.kamweflex.app.R
import com.kamweflex.app.formatApkMbLabel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KamweflexAppRoot(
    vm: KamweflexViewModel,
    onGoogleSignInClick: () -> Unit,
    onOpenArtistStudio: () -> Unit
) {
    val activePage by vm.activePage.collectAsState()
    val themeSettings by vm.themeSettings.collectAsState()
    val darkOverride by vm.darkThemeOverride.collectAsState()
    val masterControls by vm.masterControls.collectAsState()
    val coinEconomy by vm.coinEconomy.collectAsState()
    val currentProfile by vm.currentProfile.collectAsState()
    val privateInfo by vm.privateInfo.collectAsState()
    val allTracks by vm.allTracks.collectAsState()
    val audioTracks by vm.approvedAudioTracks.collectAsState()
    val videos by vm.approvedVideos.collectAsState()
    val allUsers by vm.allUsers.collectAsState()
    val songLyricsMap by vm.songLyricsMap.collectAsState()
    val favoriteIds by vm.favoriteIds.collectAsState()
    val followedIds by vm.followedArtistIds.collectAsState()
    val playlists by vm.playlists.collectAsState()
    val offlineTracks by vm.offlineTracks.collectAsState()
    val streamCharges by vm.streamCharges.collectAsState()
    val transactions by vm.transactions.collectAsState()
    val verificationRequests by vm.verificationRequests.collectAsState()
    val repairRequests by vm.repairRequests.collectAsState()
    val liveBroadcasts by vm.liveBroadcasts.collectAsState()
    val recentLiveBroadcasts by vm.recentLiveBroadcasts.collectAsState()
    val activeComments by vm.activeBroadcastComments.collectAsState()
    val activeBroadcastViewers by vm.activeBroadcastViewers.collectAsState()
    val activeBroadcastGuests by vm.activeBroadcastGuests.collectAsState()
    val activeBroadcastChallenges by vm.activeBroadcastChallenges.collectAsState()
    val activeBroadcastSongRequests by vm.activeBroadcastSongRequests.collectAsState()
    val karaokeRequireApproval by vm.karaokeRequireApproval.collectAsState()
    val giftCatalog by vm.giftCatalog.collectAsState()
    val notifications by vm.notifications.collectAsState()
    val socialPosts by vm.socialPosts.collectAsState()
    val distributionReleases by vm.distributionReleases.collectAsState()
    val onlineUsers by vm.onlineUsers.collectAsState()
    val playerSnapshot by vm.playerSnapshot.collectAsState()
    val sleepMinutes by vm.sleepTimerMinutes.collectAsState()
    val loadingCatalog by vm.loadingCatalog.collectAsState()
    val catalogError by vm.catalogError.collectAsState()
    val soundstageViewAllOpen by vm.soundstageViewAllOpen.collectAsState()

    val playerExpanded by vm.playerExpanded.collectAsState()
    val selectedVideo by vm.selectedVideo.collectAsState()
    val selectedArtist by vm.selectedArtistTarget.collectAsState()
    val selectedBroadcastId by vm.selectedBroadcastId.collectAsState()
    val selectedAlbum by vm.selectedAlbumName.collectAsState()
    val showAuthModal by vm.showAuthModal.collectAsState()
    val showWalletModal by vm.showWalletModal.collectAsState()
    val walletInitialTab by vm.walletInitialTab.collectAsState()
    val walletJumpNonce by vm.walletJumpNonce.collectAsState()
    val playlistPickerTrack by vm.playlistPickerTrack.collectAsState()
    val toast by vm.toastMessage.collectAsState()
    val banks by vm.banksList.collectAsState()
    val pendingPaystackRef by vm.pendingPaystackRef.collectAsState()
    val appUpdateState by vm.appUpdateState.collectAsState()
    val showUpdateDialog by vm.showUpdateDialog.collectAsState()
    var showAnnouncementEditor by remember { mutableStateOf(false) }
    var isPullRefreshing by remember { mutableStateOf(false) }

    LaunchedEffect(toast?.id) {
        if (toast != null) {
            delay(3600L)
            vm.dismissToast()
        }
    }

    KamweflexTheme(settings = themeSettings, darkOverride = darkOverride) {
        val palette = LocalKamweflexColors.current
        val view = LocalView.current
        SideEffect {
            val window = (view.context as? Activity)?.window
            if (window != null) {
                WindowCompat.getInsetsController(window, view).apply {
                    isAppearanceLightStatusBars = !palette.isDark
                    isAppearanceLightNavigationBars = !palette.isDark
                }
            }
        }
        val drawerState = rememberDrawerState(DrawerValue.Closed)
        val scope = rememberCoroutineScope()

        BackHandler(enabled = true) {
            when {
                drawerState.isOpen -> scope.launch { drawerState.close() }
                showAnnouncementEditor -> showAnnouncementEditor = false
                !vm.navigateBack() -> (view.context as? Activity)?.finish()
            }
        }

        val unreadCount = notifications.count { n ->
            val uid = currentProfile?.uid.orEmpty()
            uid.isNotBlank() && !n.isReadFor(uid)
        }

        val drawerNavItems = buildList {
            add(Triple(KamweflexPage.HOME, "Home", Icons.Default.Home))
            add(Triple(KamweflexPage.SEARCH, "Search", Icons.Default.Search))
            add(Triple(KamweflexPage.LIBRARY, "Your Library", Icons.Default.LibraryMusic))
            add(Triple(KamweflexPage.VIDEOS, "HD Music Videos", Icons.Default.VideoLibrary))
            add(Triple(KamweflexPage.ALBUMS, "Albums", Icons.Default.Album))
            add(Triple(KamweflexPage.LIVE_TV, "Live TV", Icons.Default.LiveTv))
            add(Triple(KamweflexPage.SOCIAL_FEED, "Community Feed", Icons.Default.Forum))
            add(Triple(KamweflexPage.ARTIST_STUDIO, "Artist Studio", Icons.Default.Mic))
            add(Triple(KamweflexPage.PROFILE, "Profile & Wallet", Icons.Default.AccountCircle))
            add(Triple(KamweflexPage.ABOUT, "About Kamweflex", Icons.Default.Info))
        }

        ModalNavigationDrawer(
            drawerState = drawerState,
            drawerContent = {
                ModalDrawerSheet(
                    drawerContainerColor = palette.chrome,
                    drawerContentColor = palette.textPrimary
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .verticalScroll(rememberScrollState())
                            .padding(bottom = 16.dp)
                    ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.kamweflex_logo),
                            contentDescription = themeSettings.brandTitle,
                            modifier = Modifier
                                .size(42.dp)
                                .clip(CircleShape)
                        )
                        Spacer(Modifier.width(12.dp))
                        Column {
                            Text(
                                themeSettings.brandTitle,
                                color = palette.textPrimary,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 18.sp
                            )
                            Text(
                                text = currentProfile?.effectiveName ?: "Sign in to sync",
                                color = palette.primaryAccent,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                    HorizontalDivider(color = palette.border)
                    // KM Coins Wallet Card inside Hamburger Menu
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(palette.surfaceElevated)
                            .clickable {
                                scope.launch { drawerState.close() }
                                vm.jumpToWallet("deposit")
                            }
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                Icons.Default.AccountBalanceWallet,
                                contentDescription = "Wallet",
                                tint = palette.secondaryAccent,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(Modifier.width(8.dp))
                            Column {
                                Text(
                                    text = "Coin Balance",
                                    color = palette.textMuted,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                                Text(
                                    text = if (currentProfile != null) "${currentProfile!!.kmCoins.toInt()} KM Coins" else "Sign in for Wallet",
                                    color = palette.secondaryAccent,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 14.sp
                                )
                            }
                        }
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(palette.primaryAccent)
                                .padding(horizontal = 10.dp, vertical = 5.dp)
                        ) {
                            Text(
                                text = "Deposit",
                                color = Color.Black,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 11.sp
                            )
                        }
                    }
                    HorizontalDivider(color = palette.border)
                    Spacer(Modifier.height(6.dp))
                    drawerNavItems.forEach { (page, label, icon) ->
                        val isSelected = activePage == page
                        NavigationDrawerItem(
                            label = { Text(label, fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium) },
                            selected = isSelected,
                            icon = { Icon(icon, null) },
                            colors = NavigationDrawerItemDefaults.colors(
                                selectedContainerColor = palette.surfaceElevated,
                                selectedIconColor = palette.primaryAccent,
                                selectedTextColor = palette.textPrimary,
                                unselectedContainerColor = Color.Transparent,
                                unselectedIconColor = palette.textMuted,
                                unselectedTextColor = palette.textMuted
                            ),
                            modifier = Modifier.padding(horizontal = 10.dp),
                            onClick = {
                                scope.launch { drawerState.close() }
                                if (page == KamweflexPage.ARTIST_STUDIO) onOpenArtistStudio()
                                else vm.navigateTo(page)
                            }
                        )
                    }
                    HorizontalDivider(
                        color = palette.border,
                        modifier = Modifier.padding(vertical = 8.dp)
                    )
                    val hasUpdateBadge = appUpdateState is AppUpdateState.UpdateAvailable ||
                        appUpdateState is AppUpdateState.ReadyToInstall ||
                        appUpdateState is AppUpdateState.NeedsInstallPermission ||
                        appUpdateState is AppUpdateState.InstallerLaunched ||
                        appUpdateState is AppUpdateState.Downloading
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 4.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(
                                if (hasUpdateBadge) palette.primaryAccent.copy(alpha = 0.14f)
                                else palette.surfaceElevated
                            )
                            .clickable {
                                scope.launch { drawerState.close() }
                                if (hasUpdateBadge) {
                                    vm.openUpdateDialog()
                                } else {
                                    vm.checkForAppUpdate(silent = false)
                                }
                            }
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                            Icon(
                                imageVector = Icons.Default.Sync,
                                contentDescription = "App Updates",
                                tint = if (hasUpdateBadge) palette.primaryAccent else palette.textMuted,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(Modifier.width(10.dp))
                            Column {
                                Text(
                                    text = if (hasUpdateBadge) "Update Ready" else "Check App Update",
                                    color = palette.textPrimary,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.sp
                                )
                                Text(
                                    text = "Installed v${BuildConfig.VERSION_NAME} • GitHub Sync",
                                    color = palette.textMuted,
                                    fontSize = 11.sp
                                )
                            }
                        }
                        if (appUpdateState is AppUpdateState.Checking) {
                            CircularProgressIndicator(
                                color = palette.primaryAccent,
                                strokeWidth = 2.dp,
                                modifier = Modifier.size(16.dp)
                            )
                        } else if (hasUpdateBadge) {
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(palette.primaryAccent)
                                    .padding(horizontal = 8.dp, vertical = 3.dp)
                            ) {
                                Text("NEW", color = Color.Black, fontWeight = FontWeight.ExtraBold, fontSize = 10.sp)
                            }
                        }
                    }
                    }
                }
            }
        ) {
            val isImmersiveLiveStage = activePage == KamweflexPage.LIVE_TV &&
                !selectedBroadcastId.isNullOrBlank() &&
                liveBroadcasts.any { it.id == selectedBroadcastId }

            Box(modifier = Modifier.fillMaxSize().background(palette.background)) {
                Scaffold(
                    containerColor = palette.background,
                    contentWindowInsets = WindowInsets(0, 0, 0, 0),
                    topBar = {
                        if (!isImmersiveLiveStage) {
                            Column {
                                KamweflexTopHeader(
                                    brandTitle = themeSettings.brandTitle,
                                    unreadNotifications = unreadCount,
                                    onlineCount = onlineUsers.size,
                                    allowThemeToggle = themeSettings.allowUserThemeToggle,
                                    isDark = palette.isDark,
                                    onOpenMenu = { scope.launch { drawerState.open() } },
                                    onOpenSearch = { vm.navigateTo(KamweflexPage.SEARCH) },
                                    onOpenNotifications = { vm.navigateTo(KamweflexPage.PROFILE) },
                                    onToggleTheme = { vm.toggleThemeMode() },
                                    onLogoClick = { vm.navigateTo(KamweflexPage.HOME) }
                                )
                                KamweflexAnnouncementTicker(
                                    text = themeSettings.announcementText.ifBlank { masterControls.announcementText },
                                    enabled = themeSettings.announcementEnabled,
                                    speed = themeSettings.announcementSpeed,
                                    theme = themeSettings.announcementTheme,
                                    isAdmin = currentProfile?.isPrivilegedAdmin == true,
                                    onAdminEditClick = { showAnnouncementEditor = true }
                                )
                            }
                        }
                    },
                    bottomBar = {
                        if (!isImmersiveLiveStage) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(palette.chrome)
                            ) {
                                if (playerSnapshot.currentTrack != null && !playerExpanded) {
                                    KamweflexMiniPlayerBar(
                                        snapshot = playerSnapshot,
                                        isFavorite = favoriteIds.contains(playerSnapshot.currentTrack?.id),
                                        onExpand = { vm.setPlayerExpanded(true) },
                                        onToggleFavorite = {
                                            playerSnapshot.currentTrack?.let { vm.toggleFavorite(it) }
                                        },
                                        onClose = { KamweflexPlaybackBus.stopAndClear() }
                                    )
                                }
                                KamweflexBottomNavBar(
                                    activePage = activePage,
                                    onNavigate = { page ->
                                        if (page == KamweflexPage.ARTIST_STUDIO) onOpenArtistStudio()
                                        else vm.navigateTo(page)
                                    }
                                )
                            }
                        }
                    }
                ) { innerPadding ->
                    PullToRefreshBox(
                        isRefreshing = isPullRefreshing,
                        onRefresh = {
                            if (!isPullRefreshing) {
                                isPullRefreshing = true
                                vm.refreshForPull { isPullRefreshing = false }
                            }
                        },
                        state = rememberPullToRefreshState(),
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding)
                    ) {
                    Box(
                        modifier = Modifier.fillMaxSize()
                    ) {
                        when (activePage) {
                            KamweflexPage.HOME -> HomeScreen(
                                vm = vm,
                                audioTracks = audioTracks,
                                videos = videos,
                                liveBroadcasts = liveBroadcasts,
                                favoriteIds = favoriteIds,
                                playerSnapshot = playerSnapshot,
                                featuredTitle = masterControls.featuredBannerTitle,
                                loadingCatalog = loadingCatalog,
                                catalogError = catalogError,
                                soundstageViewAllOpen = soundstageViewAllOpen,
                                onToggleSoundstageViewAll = { vm.setSoundstageViewAllOpen(it) },
                                isVisualMusicHostActive = !playerExpanded && selectedVideo == null
                            )
                            KamweflexPage.SEARCH -> SearchScreen(
                                vm = vm,
                                allApproved = audioTracks + videos,
                                favoriteIds = favoriteIds,
                                playerSnapshot = playerSnapshot
                            )
                            KamweflexPage.LIBRARY -> LibraryScreen(
                                vm = vm,
                                audioTracks = audioTracks,
                                favoriteIds = favoriteIds,
                                playlists = playlists,
                                offlineTracks = offlineTracks,
                                playerSnapshot = playerSnapshot
                            )
                            KamweflexPage.VIDEOS -> VideosScreen(
                                vm = vm,
                                videos = videos,
                                favoriteIds = favoriteIds
                            )
                            KamweflexPage.ALBUMS -> AlbumsScreen(
                                vm = vm,
                                audioTracks = audioTracks,
                                selectedAlbum = selectedAlbum,
                                favoriteIds = favoriteIds,
                                playerSnapshot = playerSnapshot
                            )
                            KamweflexPage.LIVE_TV -> LiveTvScreen(
                                vm = vm,
                                broadcasts = liveBroadcasts,
                                recentBroadcasts = recentLiveBroadcasts,
                                selectedBroadcastId = selectedBroadcastId,
                                comments = activeComments,
                                viewers = activeBroadcastViewers,
                                guests = activeBroadcastGuests,
                                challenges = activeBroadcastChallenges,
                                songRequests = activeBroadcastSongRequests,
                                catalogTracks = audioTracks,
                                playerSnapshot = playerSnapshot,
                                giftCatalog = giftCatalog,
                                followedIds = followedIds,
                                currentProfile = currentProfile
                            )
                            KamweflexPage.SOCIAL_FEED -> SocialFeedScreen(
                                vm = vm,
                                posts = socialPosts,
                                allTracks = allTracks
                            )
                            KamweflexPage.ARTIST_PROFILE -> ArtistProfileScreen(
                                vm = vm,
                                artistUid = selectedArtist?.first.orEmpty(),
                                artistName = selectedArtist?.second ?: "Kamweflex Artist",
                                allUsers = allUsers,
                                allTracks = allTracks,
                                followedIds = followedIds,
                                favoriteIds = favoriteIds,
                                playerSnapshot = playerSnapshot
                            )
                            KamweflexPage.ARTIST_STUDIO -> ArtistStudioScreen(
                                vm = vm,
                                profile = currentProfile,
                                allTracks = allTracks,
                                songLyricsMap = songLyricsMap,
                                distributionReleases = distributionReleases,
                                repairRequests = repairRequests,
                                karaokeRequireApproval = karaokeRequireApproval,
                                coinEconomy = coinEconomy,
                                allowUploads = masterControls.allowUploads
                            )
                            KamweflexPage.ADMIN_CENTER -> AdminCenterScreen(
                                vm = vm,
                                profile = currentProfile,
                                allTracks = allTracks,
                                allUsers = allUsers,
                                transactions = transactions,
                                verificationRequests = verificationRequests,
                                repairRequests = repairRequests,
                                songLyricsMap = songLyricsMap,
                                onlineUsers = onlineUsers,
                                themeSettings = themeSettings
                            )
                            KamweflexPage.PROFILE -> ProfileScreen(
                                vm = vm,
                                profile = currentProfile,
                                privateInfo = privateInfo,
                                notifications = notifications
                            )
                            KamweflexPage.ABOUT -> AboutScreen(
                                updateState = appUpdateState,
                                onCheckUpdate = { vm.checkForAppUpdate(silent = false) },
                                onOpenUpdateModal = { vm.openUpdateDialog() },
                                onBackHome = { vm.navigateTo(KamweflexPage.HOME) }
                            )
                        }
                    }
                    }
                }

                // Expanded Native Player Overlay
                if (playerExpanded && playerSnapshot.currentTrack != null) {
                    val curTrack = playerSnapshot.currentTrack!!
                    val matchedArtist = allUsers.firstOrNull { u ->
                        (curTrack.uploaderId.isNotBlank() && u.uid == curTrack.uploaderId) ||
                            u.effectiveName.equals(curTrack.artistName.trim(), ignoreCase = true) ||
                            u.displayName.equals(curTrack.artistName.trim(), ignoreCase = true)
                    }
                    KamweflexFullScreenPlayer(
                        snapshot = playerSnapshot,
                        lyricsRecord = songLyricsMap[curTrack.id],
                        distributionRecord = distributionReleases[curTrack.id],
                        isFavorite = favoriteIds.contains(curTrack.id),
                        isVerifiedArtist = matchedArtist?.artistVerified == true,
                        paidMilestonePct = streamCharges[curTrack.id]?.highestMilestonePaid ?: 0,
                        sleepTimerMinutes = sleepMinutes,
                        onCollapse = { vm.setPlayerExpanded(false) },
                        onToggleFavorite = { vm.toggleFavorite(it) },
                        onDownload = { vm.downloadTrack(it) },
                        onOpenPlaylists = { vm.openPlaylistPicker(it) },
                        onShare = { vm.shareTrack(it) },
                        onArtistClick = {
                            vm.setPlayerExpanded(false)
                            vm.openArtistProfile(it.uploaderId, it.artistName)
                        }
                    )
                }

                // Native HD Video ExoPlayer Dialog
                if (selectedVideo != null) {
                    val vid = selectedVideo!!
                    NativeHdVideoPlayerDialog(
                        video = vid,
                        isFavorite = favoriteIds.contains(vid.id),
                        onClose = { vm.closeVideoPlayer() },
                        onToggleFavorite = { vm.toggleFavorite(vid) },
                        onDownload = { vm.downloadTrack(vid) },
                        onShare = { vm.shareTrack(vid) }
                    )
                }

                if (showAuthModal) {
                    AuthSheetModal(
                        vm = vm,
                        onDismiss = { vm.openAuthModal(false) },
                        onGoogleSignInClick = onGoogleSignInClick
                    )
                }

                if (showWalletModal) {
                    WalletModal(
                        vm = vm,
                        profile = currentProfile,
                        privateInfo = privateInfo,
                        economy = coinEconomy,
                        banks = banks,
                        transactions = transactions,
                        pendingRef = pendingPaystackRef,
                        initialTab = walletInitialTab,
                        jumpNonce = walletJumpNonce,
                        onDismiss = { vm.openWalletModal(false) }
                    )
                }

                if (showAnnouncementEditor && currentProfile?.isPrivilegedAdmin == true) {
                    AdminAnnouncementEditorDialog(
                        initialEnabled = themeSettings.announcementEnabled,
                        initialText = themeSettings.announcementText,
                        initialSpeed = themeSettings.announcementSpeed,
                        initialTheme = themeSettings.announcementTheme,
                        onSave = { enabled, txt, spd, thm, done ->
                            vm.saveAdminAnnouncementBanner(enabled, txt, spd, thm) { _, _ -> done() }
                        },
                        onDismiss = { showAnnouncementEditor = false }
                    )
                }

                if (playlistPickerTrack != null) {
                    PlaylistPickerDialog(
                        track = playlistPickerTrack!!,
                        playlists = playlists,
                        vm = vm,
                        onDismiss = { vm.openPlaylistPicker(null) }
                    )
                }

                if (showUpdateDialog) {
                    KamweflexAppUpdateDialog(
                        state = appUpdateState,
                        onCheckAgain = { vm.checkForAppUpdate(silent = false) },
                        onDownloadAndInstall = { vm.startAppUpdateDownload() },
                        onOpenPermissionSettings = { vm.openInstallPermissionSettings() },
                        onDismiss = { vm.dismissUpdateDialog() }
                    )
                }

                Box(
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .statusBarsPadding()
                        .displayCutoutPadding()
                        .padding(top = 56.dp)
                ) {
                    KamweflexToastOverlay(toast = toast, onDismiss = { vm.dismissToast() })
                }
            }
        }
    }
}

@Composable
private fun KamweflexBottomNavBar(
    activePage: KamweflexPage,
    onNavigate: (KamweflexPage) -> Unit
) {
    val palette = LocalKamweflexColors.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(palette.chrome)
            .navigationBarsPadding()
            .displayCutoutPadding()
    ) {
        HorizontalDivider(color = palette.border.copy(alpha = 0.55f), thickness = 0.5.dp)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 4.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceAround
        ) {
            NavTabItem("Home", Icons.Default.Home, activePage == KamweflexPage.HOME) {
                onNavigate(KamweflexPage.HOME)
            }
            NavTabItem("Search", Icons.Default.Search, activePage == KamweflexPage.SEARCH) {
                onNavigate(KamweflexPage.SEARCH)
            }
            NavTabItem("Library", Icons.Default.LibraryMusic, activePage == KamweflexPage.LIBRARY) {
                onNavigate(KamweflexPage.LIBRARY)
            }
            NavTabItem("Live TV", Icons.Default.LiveTv, activePage == KamweflexPage.LIVE_TV) {
                onNavigate(KamweflexPage.LIVE_TV)
            }
            NavTabItem("Studio", Icons.Default.Mic, activePage == KamweflexPage.ARTIST_STUDIO) {
                onNavigate(KamweflexPage.ARTIST_STUDIO)
            }
        }
    }
}

@Composable
private fun NavTabItem(
    label: String,
    icon: ImageVector,
    selected: Boolean,
    onClick: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    Column(
        modifier = Modifier
            .clip(RoundedCornerShape(8.dp))
            .clickable { onClick() }
            .padding(horizontal = 10.dp, vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Icon(
            imageVector = icon,
            contentDescription = label,
            tint = if (selected) palette.textPrimary else palette.textMuted,
            modifier = Modifier.size(22.dp)
        )
        Spacer(Modifier.height(2.dp))
        Text(
            text = label,
            color = if (selected) palette.textPrimary else palette.textMuted,
            fontSize = 10.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium
        )
    }
}

@Composable
fun KamweflexAppUpdateDialog(
    state: AppUpdateState,
    onCheckAgain: () -> Unit,
    onDownloadAndInstall: () -> Unit,
    onOpenPermissionSettings: () -> Unit,
    onDismiss: () -> Unit
) {
    val palette = LocalKamweflexColors.current
    val info: AppUpdateInfo? = when (state) {
        is AppUpdateState.UpToDate -> state.info
        is AppUpdateState.UpdateAvailable -> state.info
        is AppUpdateState.Downloading -> state.info
        is AppUpdateState.ReadyToInstall -> state.info
        is AppUpdateState.NeedsInstallPermission -> state.info
        is AppUpdateState.InstallerLaunched -> state.info
        is AppUpdateState.Error -> state.info
        else -> null
    }
    val canDismiss = state !is AppUpdateState.Downloading

    Dialog(onDismissRequest = { if (canDismiss) onDismiss() }) {
        Surface(
            color = palette.surface,
            shape = RoundedCornerShape(18.dp),
            modifier = Modifier
                .fillMaxWidth()
                .border(1.dp, palette.border, RoundedCornerShape(18.dp))
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = if (state is AppUpdateState.UpToDate) Icons.Default.CheckCircle else Icons.Default.Sync,
                            contentDescription = null,
                            tint = palette.primaryAccent,
                            modifier = Modifier.size(22.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = when (state) {
                                is AppUpdateState.Checking -> "Checking GitHub..."
                                is AppUpdateState.UpToDate -> "Kamweflex Is Up To Date"
                                is AppUpdateState.Downloading -> "Downloading Update..."
                                is AppUpdateState.ReadyToInstall,
                                is AppUpdateState.InstallerLaunched -> "Installing In-Place"
                                is AppUpdateState.NeedsInstallPermission -> "Allow App Install"
                                is AppUpdateState.Error -> "Update Check Issue"
                                else -> "New Update Available"
                            },
                            color = palette.textPrimary,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 17.sp
                        )
                    }
                    if (canDismiss) {
                        IconButton(onClick = onDismiss, modifier = Modifier.size(28.dp)) {
                            Icon(Icons.Default.Close, contentDescription = "Close", tint = palette.textMuted)
                        }
                    }
                }

                Spacer(Modifier.height(10.dp))

                if (info != null) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(palette.surfaceElevated)
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = "Installed: v${info.installedVersionName} (Build ${info.installedVersionCode})",
                            color = palette.textMuted,
                            fontSize = 12.sp
                        )
                        val sizeText = formatApkMbLabel(info.sizeBytes).takeIf { it.isNotBlank() }?.let { " • $it" }.orEmpty()
                        Text(
                            text = "GitHub Latest: v${info.versionName} (Build ${info.versionCode})$sizeText",
                            color = palette.primaryAccent,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp
                        )
                        if (info.releaseNotes.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = info.releaseNotes,
                                color = palette.textPrimary,
                                fontSize = 12.sp,
                                maxLines = 4
                            )
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                }

                when (state) {
                    is AppUpdateState.Checking -> {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.padding(vertical = 12.dp)
                        ) {
                            CircularProgressIndicator(
                                color = palette.primaryAccent,
                                strokeWidth = 2.5.dp,
                                modifier = Modifier.size(22.dp)
                            )
                            Text(
                                text = "Checking GitHub Releases & main branch for a newer Kamweflex APK...",
                                color = palette.textMuted,
                                fontSize = 13.sp
                            )
                        }
                    }

                    is AppUpdateState.Downloading -> {
                        val pct = (state.progress * 100).toInt().coerceIn(0, 100)
                        LinearProgressIndicator(
                            progress = { if (state.totalBytes > 0L) state.progress else 0.15f },
                            color = palette.primaryAccent,
                            trackColor = palette.surfaceElevated,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(8.dp)
                                .clip(RoundedCornerShape(50))
                        )
                        Spacer(Modifier.height(8.dp))
                        val dlLabel = formatApkMbLabel(state.downloadedBytes).ifBlank { "0.0 MB" }
                        val totalLabel = formatApkMbLabel(state.totalBytes)
                        Text(
                            text = if (totalLabel.isNotBlank()) "Downloaded $dlLabel of $totalLabel ($pct%)" else "Downloaded $dlLabel...",
                            color = palette.textPrimary,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 12.sp
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Android will update in-place when finished — no uninstall needed.",
                            color = palette.textMuted,
                            fontSize = 11.sp
                        )
                    }

                    is AppUpdateState.NeedsInstallPermission -> {
                        Text(
                            text = "Tap \"Open Settings\" and turn ON \"Allow from this source\" for Kamweflex. When you come back, the update installer will open automatically without uninstalling.",
                            color = palette.textPrimary,
                            fontSize = 13.sp
                        )
                        Spacer(Modifier.height(12.dp))
                        Button(
                            onClick = onOpenPermissionSettings,
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Open Install Permission Settings", fontWeight = FontWeight.ExtraBold)
                        }
                        Spacer(Modifier.height(6.dp))
                        OutlinedButton(
                            onClick = onDownloadAndInstall,
                            shape = RoundedCornerShape(50),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Already Enabled — Install Now", color = palette.textPrimary)
                        }
                    }

                    is AppUpdateState.ReadyToInstall,
                    is AppUpdateState.InstallerLaunched -> {
                        Text(
                            text = "Verified APK is ready. Confirm \"Update\" on Android's system prompt to upgrade right over your existing app without losing your login or offline songs.",
                            color = palette.textPrimary,
                            fontSize = 13.sp
                        )
                        Spacer(Modifier.height(12.dp))
                        Button(
                            onClick = onDownloadAndInstall,
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Install Update Over Current App", fontWeight = FontWeight.ExtraBold)
                        }
                    }

                    is AppUpdateState.UpdateAvailable -> {
                        Text(
                            text = "A newer build was pushed to GitHub. Updating installs directly over your current app without uninstalling, keeping your account and offline tracks.",
                            color = palette.textPrimary,
                            fontSize = 13.sp
                        )
                        Spacer(Modifier.height(12.dp))
                        Button(
                            onClick = onDownloadAndInstall,
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Download & Update Now", fontWeight = FontWeight.ExtraBold)
                        }
                        TextButton(
                            onClick = onDismiss,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Later", color = palette.textMuted)
                        }
                    }

                    is AppUpdateState.UpToDate -> {
                        Text(
                            text = "Your phone already has the latest Kamweflex build published on GitHub.",
                            color = palette.textMuted,
                            fontSize = 13.sp
                        )
                        Spacer(Modifier.height(12.dp))
                        Button(
                            onClick = onDismiss,
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Done", fontWeight = FontWeight.ExtraBold)
                        }
                    }

                    is AppUpdateState.Error -> {
                        Text(
                            text = state.message,
                            color = palette.danger,
                            fontSize = 13.sp
                        )
                        Spacer(Modifier.height(12.dp))
                        Button(
                            onClick = if (state.info != null) onDownloadAndInstall else onCheckAgain,
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (state.info != null) "Retry Download" else "Retry Check", fontWeight = FontWeight.ExtraBold)
                        }
                    }

                    AppUpdateState.Idle -> {
                        Button(
                            onClick = onCheckAgain,
                            shape = RoundedCornerShape(50),
                            colors = ButtonDefaults.buttonColors(containerColor = palette.primaryAccent, contentColor = Color.Black),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Check GitHub for Update", fontWeight = FontWeight.ExtraBold)
                        }
                    }
                }
            }
        }
    }
}


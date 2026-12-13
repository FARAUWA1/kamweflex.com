package com.kamweflex.app.ui

import android.app.Activity
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalanceWallet
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Album
import androidx.compose.material.icons.filled.Forum
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.LibraryMusic
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.VideoLibrary
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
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
import androidx.core.view.WindowCompat
import com.kamweflex.app.KamweflexPage
import com.kamweflex.app.KamweflexPlaybackBus
import com.kamweflex.app.KamweflexViewModel
import com.kamweflex.app.R
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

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
    var showAnnouncementEditor by remember { mutableStateOf(false) }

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
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(innerPadding)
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
                                soundstageViewAllOpen = soundstageViewAllOpen,
                                onToggleSoundstageViewAll = { vm.setSoundstageViewAllOpen(it) }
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
                                onBackHome = { vm.navigateTo(KamweflexPage.HOME) }
                            )
                        }
                    }
                }

                // Expanded Native Player Overlay
                if (playerExpanded && playerSnapshot.currentTrack != null) {
                    val curTrack = playerSnapshot.currentTrack!!
                    KamweflexFullScreenPlayer(
                        snapshot = playerSnapshot,
                        lyricsRecord = songLyricsMap[curTrack.id],
                        distributionRecord = distributionReleases[curTrack.id],
                        isFavorite = favoriteIds.contains(curTrack.id),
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

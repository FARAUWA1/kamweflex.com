package com.kamweflex.app

import com.kamweflex.app.ui.shouldMirrorCameraPreview
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class KamweflexCoreUnitTest {

    @Test
    fun extractVaultMediaId_handlesFirestoreAndApiMediaUrls() {
        assertEquals(
            "abc123",
            extractVaultMediaId("https://kamweflex-bf4ae.web.app/api/media/abc123?download=1", null)
        )
        assertEquals(
            "vault_99",
            extractVaultMediaId("", "firestore://mediaFiles/vault_99")
        )
        assertEquals(
            "med_vid_1",
            extractVaultMediaId("/api/media/med_vid_1", null)
        )
        assertNull(extractVaultMediaId("https://cdn.example.com/song.mp3", null))

        assertEquals("audio/mpeg", KamweflexMediaVault.inferPlayableMimeType("application/octet-stream", "track.mp3"))
        assertEquals("video/mp4", KamweflexMediaVault.inferPlayableMimeType("", "video.mp4"))
        assertEquals("image/jpeg", KamweflexMediaVault.inferPlayableMimeType(null, "cover.jpg"))
    }

    @Test
    fun resolveKamweflexUrl_normalizesRelativeAndVaultUrls() {
        val apiBase = BuildConfig.KAMWEFLEX_API_URL.trimEnd('/')
        val mediaBase = BuildConfig.KAMWEFLEX_MEDIA_BASE_URL.trimEnd('/')
        assertEquals(
            "$apiBase/api/media/track_1",
            resolveKamweflexUrl("", "firestore://mediaFiles/track_1")
        )
        assertEquals(
            "$mediaBase/images/cover.png",
            resolveKamweflexUrl("/images/cover.png", null)
        )
        assertEquals(
            "https://firebasestorage.googleapis.com/track.mp3",
            resolveKamweflexUrl("https://firebasestorage.googleapis.com/track.mp3", null)
        )
    }

    @Test
    fun formatHelpers_formatNairaCountsAndDurationsAccurately() {
        assertEquals("₦2,500", formatNairaFromCoins(500.0, 5.0))
        assertEquals("0:00", formatDurationMs(0L))
        assertEquals("3:05", formatDurationMs(185_000L))
        assertEquals("1.5K", formatCompactCount(1500L))
        assertEquals("2.0M", formatCompactCount(2_000_000L))
    }

    @Test
    fun syncedLyricsParserAndLookup_returnsActiveLine() {
        val arr = JSONArray().apply {
            put(
                JSONObject().apply {
                    put("id", "l1")
                    put("text", "First chorus line")
                    put("startMs", 2000L)
                    put("endMs", 5000L)
                }
            )
            put(
                JSONObject().apply {
                    put("id", "l2")
                    put("text", "Second verse line")
                    put("startMs", 6000L)
                    put("endMs", 9000L)
                }
            )
        }
        val lines = parseSyncedLyricsJson(arr)
        assertEquals(2, lines.size)
        assertEquals(-1, findActiveLyricIndex(lines, 500L))
        assertEquals(0, findActiveLyricIndex(lines, 2500L))
        assertEquals(1, findActiveLyricIndex(lines, 6500L))
    }

    @Test
    fun settingsDefaults_matchWebPaystackAndAnnouncementContracts() {
        val economy = CoinEconomySettings()
        assertEquals(1.0, economy.nairaPerCoin, 0.001)
        assertEquals(100.0, economy.minimumWithdrawalCoins, 0.001)
        assertEquals(100.0, economy.minDepositCoins, 0.001)
        assertEquals("₦500", formatNairaFromCoins(500.0))

        val theme = ThemeSettings()
        assertEquals(true, theme.announcementEnabled)
        assertEquals("normal", theme.announcementSpeed)
        assertEquals("flame", theme.announcementTheme)
    }

    @Test
    fun depositMethods_mapSingleChannelsAndDetectFallbackCleanly() {
        val byId = KAMWEFLEX_DEPOSIT_METHODS.associateBy { it.id }
        assertEquals(listOf("card"), byId.getValue("card").channels)
        assertEquals(listOf("bank_transfer"), byId.getValue("bank_transfer").channels)
        assertEquals(listOf("ussd"), byId.getValue("ussd").channels)
        assertEquals(listOf("bank"), byId.getValue("bank").channels)
        assertEquals(listOf("google_pay"), byId.getValue("google_pay").channels)
        assertEquals(listOf("qr"), byId.getValue("qr").channels)

        assertFalse(didPaystackFallbackFromRequested(listOf("card"), listOf("card")))
        assertTrue(
            didPaystackFallbackFromRequested(
                listOf("google_pay"),
                listOf("card", "bank", "ussd", "qr", "bank_transfer")
            )
        )
    }

    @Test
    fun traditionalMusicGenreFilter_aggregatesEveryConfiguredSubgenre() {
        assertTrue(matchesKamweflexGenreFilter("Traditional Music", "Traditional Music"))
        assertTrue(matchesKamweflexGenreFilter("Michika Traditional Music", "Traditional Music"))
        assertTrue(matchesKamweflexGenreFilter("Michika", "Traditional Music"))
        assertTrue(matchesKamweflexGenreFilter("Hausa Traditional", "Traditional Music"))
        assertTrue(matchesKamweflexGenreFilter("Igbo", "Traditional Music"))
        assertTrue(matchesKamweflexGenreFilter("Yoruba Traditional", "Traditional Music"))
        assertTrue(matchesKamweflexGenreFilter("Efik/Ibibio Traditional", "Traditional Music"))
        assertTrue(matchesKamweflexGenreFilter("Folk Music", "Traditional Music"))
        assertFalse(matchesKamweflexGenreFilter("Afrobeats", "Traditional Music"))
        assertFalse(matchesKamweflexGenreFilter("Gospel", "Traditional Music"))
        assertTrue(matchesKamweflexGenreFilter("Hausa Traditional", "Hausa Traditional"))
        assertTrue(matchesKamweflexGenreFilter("Afrobeats", "All"))
    }

    @Test
    fun genresAndLiveAndJumpModels_includeTraditionalAndNewFields() {
        assertTrue(KAMWEFLEX_GENRES.contains("Traditional Music"))
        assertTrue(KAMWEFLEX_GENRES.contains("Michika Traditional Music"))
        assertTrue(KAMWEFLEX_GENRES.contains("Highlife"))
        assertTrue(KAMWEFLEX_GENRES.contains("Fuji"))

        val snap = PlayerSnapshot(lastJumpLabel = "+10s", lastJumpAtMs = 1234L)
        assertEquals("+10s", snap.lastJumpLabel)
        assertEquals(1234L, snap.lastJumpAtMs)

        val ended = LiveBroadcastSession(
            id = "live_1",
            status = "ended",
            endedAtMs = 5000L,
            peakViewerCount = 42,
            isLiveNow = false
        )
        assertEquals("ended", ended.status)
        assertEquals(42, ended.peakViewerCount)
        assertFalse(ended.isLiveNow)
        assertFalse(ended.isLiveBroadcastActive(nowMs = 6000L))
    }

    @Test
    fun liveBroadcastActiveFilter_enforcesStatusEndedReasonAndFreshHeartbeat() {
        val now = 1_700_000_000_000L
        val activeRoom = LiveBroadcastSession(
            id = "room_active",
            status = "live",
            startedAtMs = now - 30_000L,
            lastHeartbeatMs = now - 15_000L
        )
        assertTrue(activeRoom.isLiveBroadcastActive(nowMs = now))

        val staleRoom = activeRoom.copy(
            id = "room_stale",
            lastHeartbeatMs = now - LIVE_BROADCAST_HEARTBEAT_STALE_MS - 5_000L
        )
        assertFalse(staleRoom.isLiveBroadcastActive(nowMs = now))

        val hostEndedReason = activeRoom.copy(endedReason = "host_ended")
        assertFalse(hostEndedReason.isLiveBroadcastActive(nowMs = now))

        val endedTimestamp = activeRoom.copy(endedAtMs = now - 1_000L)
        assertFalse(endedTimestamp.isLiveBroadcastActive(nowMs = now))

        val viewer = LiveBroadcastViewer(
            uid = "user_1",
            broadcastId = "room_active",
            displayName = "Tolu",
            role = "listener",
            joinedAtMs = now - 10_000L,
            lastSeenMs = now
        )
        assertEquals("user_1", viewer.uid)
        assertEquals("Tolu", viewer.displayName)
    }

    @Test
    fun runtimeConfig_separatesCloudflareApiAndFirebaseMediaOrigins() {
        val originalApi = KamweflexRuntimeConfig.apiBaseUrl
        val originalMedia = KamweflexRuntimeConfig.mediaBaseUrl
        try {
            KamweflexRuntimeConfig.updateApiBaseUrl("https://kamweflex-backend.kamweflex.workers.dev/")
            assertEquals("https://kamweflex-backend.kamweflex.workers.dev", KamweflexRuntimeConfig.apiBaseUrl)

            KamweflexRuntimeConfig.updateMediaBaseUrl("https://kamweflex-bf4ae.web.app/")
            assertEquals("https://kamweflex-bf4ae.web.app", KamweflexRuntimeConfig.mediaBaseUrl)
            assertEquals(
                "https://kamweflex-bf4ae.web.app/images/logo.png",
                resolveKamweflexUrl("/images/logo.png", null)
            )
            assertEquals(
                "https://kamweflex-backend.kamweflex.workers.dev/api/media/track_1",
                resolveKamweflexUrl("", "firestore://mediaFiles/track_1")
            )

            KamweflexRuntimeConfig.updateMediaBaseUrl("https://kamwefl.netlify.app/")
            KamweflexRuntimeConfig.updateMediaBaseUrl("https://kamweflex.pages.dev/")
            KamweflexRuntimeConfig.updateMediaBaseUrl("https://kamweflex.vercel.app/")
            assertEquals("https://kamweflex-bf4ae.web.app", KamweflexRuntimeConfig.mediaBaseUrl)

            KamweflexRuntimeConfig.updateApiBaseUrl("https://kamweflex-bf4ae.web.app/")
            KamweflexRuntimeConfig.updateApiBaseUrl("https://kamweflex-bf4ae.firebaseapp.com/")
            assertEquals("https://kamweflex-backend.kamweflex.workers.dev", KamweflexRuntimeConfig.apiBaseUrl)
        } finally {
            KamweflexRuntimeConfig.updateApiBaseUrl(originalApi)
            KamweflexRuntimeConfig.updateMediaBaseUrl(originalMedia)
        }
    }

    @Test
    fun resolveKamweflexUrl_preservesLocalOfflinePathsAndContentUris() {
        assertEquals(
            "/data/user/0/com.kamweflex.app/files/kamweflex_offline/tr1.mp3",
            resolveKamweflexUrl("/data/user/0/com.kamweflex.app/files/kamweflex_offline/tr1.mp3", null)
        )
        assertEquals(
            "file:///data/local/tmp/song.mp3",
            resolveKamweflexUrl("file:///data/local/tmp/song.mp3", null)
        )
        assertEquals(
            "content://media/external/audio/media/42",
            resolveKamweflexUrl("content://media/external/audio/media/42", null)
        )
    }

    @Test
    fun notificationReadState_handlesBothPersonalReadAndBroadcastReadState() {
        val personalRead = UserNotificationItem(id = "n1", recipientUid = "u1", read = true)
        assertTrue(personalRead.isReadFor("u1"))
        assertFalse(personalRead.isReadFor(""))

        val broadcastUnread = UserNotificationItem(id = "n2", recipientUid = "all", read = false)
        assertFalse(broadcastUnread.isReadFor("u1"))

        val legacyRead = UserNotificationItem(id = "n3", recipientUid = "all", readByUids = listOf("u1"))
        assertTrue(legacyRead.isReadFor("u1"))
        assertFalse(legacyRead.isReadFor("u2"))
    }

    @Test
    fun vaultAssemblySizeValidation_rejectsTruncatedAndOversizedMedia() {
        assertTrue(KamweflexMediaVault.isAssembledMediaSizeValid(1_500_000L, 1_500_000L))
        assertFalse(KamweflexMediaVault.isAssembledMediaSizeValid(1_499_999L, 1_500_000L))
        assertFalse(KamweflexMediaVault.isAssembledMediaSizeValid(1_500_001L, 1_500_000L))
        assertFalse(KamweflexMediaVault.isAssembledMediaSizeValid(0L, 1_500_000L))
        // Legacy manifests without sizeBytes retain the previous non-empty-file behavior.
        assertTrue(KamweflexMediaVault.isAssembledMediaSizeValid(1_500_000L, 0L))
    }

    @Test
    fun vaultChunkGeometry_respectsFirestoreRulesLimits() {
        val (smallChunk, smallCount) = KamweflexMediaVault.computeChunkGeometry(1_500_000L)
        assertTrue(smallChunk <= 800_000)
        assertTrue(smallCount in 1..200)
        assertTrue(smallChunk.toLong() * smallCount >= 1_500_000L)

        val (largeChunk, largeCount) = KamweflexMediaVault.computeChunkGeometry(130L * 1024L * 1024L)
        assertTrue(largeChunk <= 800_000)
        assertTrue(largeCount in 1..200)
        assertTrue(largeChunk.toLong() * largeCount >= 130L * 1024L * 1024L)
    }

    @Test
    fun musicLiveStageChallengeAndRequestModels_preserveContracts() {
        val broadcast = LiveBroadcastSession(
            id = "live_music_1",
            artistId = "artist_1",
            status = "live"
        )
        assertEquals(1000, broadcast.maxStageGuests)

        val guest = LiveStageGuest(
            uid = "fan_1",
            broadcastId = "live_music_1",
            displayName = "Zainab",
            seatIndex = 2,
            status = "on_stage",
            micMuted = false,
            cameraEnabled = true,
            cheersCount = 15L
        )
        assertEquals(2, guest.seatIndex)
        assertEquals("on_stage", guest.status)
        assertFalse(guest.micMuted)
        assertTrue(guest.cameraEnabled)
        assertEquals(15L, guest.cheersCount)

        val eighthGuest = LiveStageGuest(
            uid = "fan_8",
            broadcastId = "live_music_1",
            displayName = "Musa",
            seatIndex = 8,
            status = "on_stage",
            micMuted = false,
            cameraEnabled = true
        )
        assertEquals(8, eighthGuest.seatIndex)
        assertEquals("on_stage", eighthGuest.status)

        val challenge = LiveMusicChallenge(
            id = "ch_1",
            broadcastId = "live_music_1",
            title = "Hook Duel",
            category = "Vocal Duel",
            giftName = "Crown",
            giftEmoji = "👑",
            prizeCoins = 500.0,
            status = "active",
            contestantUids = listOf("fan_1", "fan_2"),
            contestantVotes = mapOf("fan_1" to 8, "fan_2" to 5)
        )
        assertEquals(500.0, challenge.prizeCoins, 0.001)
        assertEquals(2, challenge.contestantUids.size)
        assertEquals(8, challenge.contestantVotes["fan_1"])

        val songReq = LiveSongRequest(
            id = "req_1",
            broadcastId = "live_music_1",
            trackId = "tr_99",
            trackTitle = "Lagos Sunset",
            artistName = "Kamweflex Artist",
            requesterName = "Tolu",
            status = "pending"
        )
        assertEquals("Lagos Sunset", songReq.trackTitle)
        assertEquals("Kamweflex Artist", songReq.artistName)
        assertEquals("pending", songReq.status)
    }

    @Test
    fun firebaseSanitizer_hidesInternalStorageBucketStrings() {
        val cleaned = KamweflexFirebase.sanitizeErrorMessage(
            "Firebase Storage could not find the uploaded object when verifying it. (bucket=kamweflex-bf4ae.firebasestorage.app)"
        )
        assertFalse(cleaned.contains("firebasestorage.app"))
        assertFalse(cleaned.contains("Firebase Storage"))
        val objNotFound = KamweflexFirebase.sanitizeErrorMessage("Object does not exist at location.")
        assertFalse(objNotFound.contains("Object does not exist"))
    }

    @Test
    fun studioJumpTarget_mapsTabIdsAndFallbackCleanly() {
        assertEquals(StudioJumpTarget.RELEASES, StudioJumpTarget.fromTabId("releases"))
        assertEquals(StudioJumpTarget.UPLOAD, StudioJumpTarget.fromTabId("UPLOAD"))
        assertEquals(StudioJumpTarget.KARAOKE, StudioJumpTarget.fromTabId("karaoke"))
        assertEquals(StudioJumpTarget.REPAIR, StudioJumpTarget.fromTabId("repair"))
        assertEquals(StudioJumpTarget.DISTRIBUTION, StudioJumpTarget.fromTabId("distribution"))
        assertEquals(StudioJumpTarget.RELEASES, StudioJumpTarget.fromTabId("unknown"))
    }

    @Test
    fun appUpdater_versionComparisonManifestAndReleaseSelectionWork() {
        assertEquals(254, extractVersionCodeFromLabel("2.5.4"))
        assertEquals(261, extractVersionCodeFromLabel("v2.6.1"))
        assertEquals(0, extractVersionCodeFromLabel("build-latest"))

        val shaOld = "a".repeat(64)
        val shaNew = "b".repeat(64)
        assertTrue(isRemoteApkNewer(254, shaOld, 255, shaOld))
        assertFalse(isRemoteApkNewer(254, shaOld, 254, shaNew))
        assertFalse(isRemoteApkNewer(254, shaOld, 254, shaOld.uppercase()))
        assertTrue(isRemoteApkNewer(254, shaOld, 255, shaNew))
        assertFalse(isRemoteApkNewer(255, shaOld, 254, shaNew))

        val manifestJson = """
            {
              "available": true,
              "compiledVersionName": "2.5.5",
              "compiledVersionCode": 255,
              "sizeBytes": 30408704,
              "sha256": "$shaNew",
              "externalUrl": "https://github.com/FARAUWA1/kamweflex.com/releases/latest/download/Kamweflex-Android.apk",
              "updatedAt": "2026-12-14T00:00:00.000Z"
            }
        """.trimIndent()
        val manifestCandidate = parseApkInfoManifestJson(manifestJson)
        assertEquals(255, manifestCandidate?.versionCode)
        assertEquals("2.5.5", manifestCandidate?.versionName)
        assertEquals(shaNew, manifestCandidate?.sha256)

        val releaseJson = """
            {
              "draft": false,
              "tag_name": "kamweflex-android-build-99",
              "name": "KamweFlex Android APK v2.5.5",
              "body": "In-place OTA update improvements.",
              "published_at": "2026-12-14T00:01:00Z",
              "assets": [
                {
                  "name": "Kamweflex-Android.apk",
                  "size": 30408704,
                  "browser_download_url": "https://github.com/FARAUWA1/kamweflex.com/releases/download/kamweflex-android-build-99/Kamweflex-Android.apk"
                }
              ]
            }
        """.trimIndent()
        val releaseCandidate = parseGitHubLatestReleaseJson(releaseJson)
        assertEquals(255, releaseCandidate?.versionCode)
        assertEquals("In-place OTA update improvements.", releaseCandidate?.releaseNotes)

        val best = selectBestRemoteCandidate(manifestCandidate, releaseCandidate, null)
        assertEquals(255, best?.versionCode)
        assertEquals(shaNew, best?.sha256)
        assertEquals(
            "https://github.com/FARAUWA1/kamweflex.com/releases/download/kamweflex-android-build-99/Kamweflex-Android.apk",
            best?.downloadUrl
        )
        assertEquals("In-place OTA update improvements.", best?.releaseNotes)
        assertEquals("29.0 MB", formatApkMbLabel(30_408_704L))
        assertEquals("", formatApkMbLabel(0L))
    }

    @Test
    fun appUpdater_handlesJsonNullFieldsAndPreservesVersionedManifestUrl() {
        val manifestWithNulls = """
            {
              "available": true,
              "compiledVersionName": "2.5.5",
              "compiledVersionCode": 255,
              "sha256": null,
              "releaseNotes": null,
              "updatedAt": null,
              "externalUrl": "https://github.com/FARAUWA1/kamweflex.com/releases/latest/download/Kamweflex-Android.apk"
            }
        """.trimIndent()
        val manifestCandidate = parseApkInfoManifestJson(manifestWithNulls)
        assertEquals("", manifestCandidate?.sha256)
        assertEquals("", manifestCandidate?.releaseNotes)
        assertEquals("", manifestCandidate?.updatedAt)

        val unversionedRelease = RemoteApkReleaseCandidate(
            versionName = "nightly",
            versionCode = 0,
            sha256 = "",
            sizeBytes = 10_000_000L,
            downloadUrl = "https://github.com/FARAUWA1/kamweflex.com/releases/download/old-untagged/Kamweflex-Android.apk",
            releaseNotes = "Old untagged build"
        )
        val selected = selectBestRemoteCandidate(manifestCandidate, unversionedRelease, null)
        assertEquals(255, selected?.versionCode)
        assertEquals(
            "https://github.com/FARAUWA1/kamweflex.com/releases/latest/download/Kamweflex-Android.apk",
            selected?.downloadUrl
        )
    }

    @Test
    fun publicCatalogParser_parsesTracksSettingsAndFiltersQuarantined() {
        val raw = """
            {
              "ok": true,
              "source": "worker_catalog_cache",
              "staleFallback": false,
              "tracks": [
                {
                  "id": "track_good_1",
                  "title": "Lagos Vibes",
                  "artistName": "DJ Kamwe",
                  "genre": "Afrobeats",
                  "audioUrl": "https://cdn.example.com/lagos.mp3",
                  "mediaType": "audio",
                  "status": "APPROVED",
                  "streams": 42,
                  "createdAtMs": 1700000002000
                },
                {
                  "id": "seed-1",
                  "title": "Seed Song",
                  "artistName": "Seed",
                  "status": "approved"
                },
                {
                  "id": "track_1793295524457_od19v",
                  "title": "Quarantined",
                  "status": "approved"
                }
              ],
              "settings": {
                "theme": {
                  "brandTitle": "Kamweflex",
                  "primaryAccent": "#1DB954",
                  "announcementText": "Welcome to Kamweflex"
                },
                "masterControls": {
                  "allowUploads": true,
                  "featuredBannerTitle": "KAMWEFLEX SOUNDSTAGE"
                },
                "coinEconomy": {
                  "nairaPerCoin": 1.0,
                  "minWithdrawalCoins": 100.0
                }
              }
            }
        """.trimIndent()

        val snap = KamweflexApiClient.parsePublicCatalogSnapshotJson(raw)
        assertEquals(1, snap?.tracks?.size)
        assertEquals("track_good_1", snap?.tracks?.first()?.id)
        assertEquals("approved", snap?.tracks?.first()?.status)
        assertEquals("Kamweflex", snap?.theme?.brandTitle)
        assertEquals("KAMWEFLEX SOUNDSTAGE", snap?.masterControls?.featuredBannerTitle)
        assertEquals(100.0, snap?.coinEconomy?.minimumWithdrawalCoins ?: 0.0, 0.001)
    }

    @Test
    fun firestoreRestRunQueryParser_parsesDocumentFieldsAndNormalizesStatus() {
        val runQueryJson = """
            [
              {
                "document": {
                  "name": "projects/kamweflex-bf4ae/databases/db/documents/tracks/tr_rest_1",
                  "createTime": "2026-12-01T10:00:00Z",
                  "fields": {
                    "title": { "stringValue": "Rest Song" },
                    "artistName": { "stringValue": "Farauwa" },
                    "genre": { "stringValue": "Traditional Music" },
                    "audioUrl": { "stringValue": "https://cdn.example.com/rest.mp3" },
                    "status": { "stringValue": " Approved " },
                    "streams": { "integerValue": "15" },
                    "isPremium": { "booleanValue": false }
                  }
                }
              },
              {
                "document": {
                  "name": "projects/kamweflex-bf4ae/databases/db/documents/tracks/track-calm-down",
                  "fields": {
                    "title": { "stringValue": "Calm Down Seed" },
                    "status": { "stringValue": "approved" }
                  }
                }
              }
            ]
        """.trimIndent()

        val tracks = KamweflexApiClient.parseFirestoreRestRunQueryTracks(runQueryJson)
        assertEquals(1, tracks.size)
        assertEquals("tr_rest_1", tracks[0].id)
        assertEquals("Rest Song", tracks[0].title)
        assertEquals("approved", tracks[0].status)
        assertEquals(15L, tracks[0].streams)
        assertTrue(tracks[0].createdAtMs > 0L)
        assertFalse(isQuarantinedCatalogTrack("tr_rest_1", "Rest Song"))
        assertTrue(isQuarantinedCatalogTrack("track-calm-down", "Calm Down"))
    }

    @Test
    fun appUpdater_silentBackgroundInstallRequiresUpdatePermissionAndMatchingCert() {
        val updateInfo = AppUpdateInfo(
            versionName = "2.5.5",
            versionCode = 255,
            sha256 = "a".repeat(64),
            sizeBytes = 29_000_000L,
            downloadUrl = "https://github.com/FARAUWA1/kamweflex.com/releases/latest/download/Kamweflex-Android.apk",
            isUpdateAvailable = true,
            installedVersionName = "2.5.3",
            installedVersionCode = 253,
            installedSha256 = "b".repeat(64)
        )
        assertTrue(shouldTriggerSilentBackgroundInstall(updateInfo, true, true))
        assertFalse(shouldTriggerSilentBackgroundInstall(updateInfo, false, true))
        assertFalse(shouldTriggerSilentBackgroundInstall(updateInfo, true, false))
        assertFalse(shouldTriggerSilentBackgroundInstall(updateInfo.copy(isUpdateAvailable = false), true, true))
    }

    @Test
    fun mediaVault_selectStartupCoverPrefetchUrlsPrioritizesFeaturedAndDeduplicates() {
        val apiBase = BuildConfig.KAMWEFLEX_API_URL.trimEnd('/')
        val tracks = listOf(
            Track(id = "t1", title = "One", coverUrl = "https://cdn.example.com/1.jpg", streams = 5),
            Track(id = "t2", title = "Two", coverUrl = "", streams = 20),
            Track(id = "t3", title = "Three", coverUrl = "https://cdn.example.com/1.jpg", streams = 12),
            Track(id = "t4", title = "Four", coverUrl = "/api/media/med_cov_4", isFeatured = true, streams = 1),
            Track(id = "t5", title = "Five", coverUrl = "https://cdn.example.com/5.jpg", isTrending = true, streams = 50),
            Track(id = "t6", title = "Six", coverUrl = "/api/media/med_cov_6", streams = 3)
        )
        val urls = KamweflexMediaVault.selectStartupCoverPrefetchUrls(tracks, limit = 4)
        assertEquals(
            listOf(
                "$apiBase/api/media/med_cov_4",
                "https://cdn.example.com/1.jpg",
                "https://cdn.example.com/5.jpg",
                "$apiBase/api/media/med_cov_6"
            ),
            urls
        )
        assertTrue(KamweflexMediaVault.selectStartupCoverPrefetchUrls(emptyList(), limit = 4).isEmpty())
    }

    @Test
    fun webShowcaseUrl_targetsDeployedWebsiteWithTrackOrVideoQuery() {
        val originalMedia = KamweflexRuntimeConfig.mediaBaseUrl
        try {
            KamweflexRuntimeConfig.updateMediaBaseUrl("https://kamweflex-bf4ae.web.app/")
            val song = Track(id = "song_123", title = "Woman", mediaType = "audio")
            val video = Track(id = "vid 99", title = "Visual Clip", mediaType = "video")

            assertEquals(
                "https://kamweflex-bf4ae.web.app/?track=song_123",
                buildKamweflexWebShowcaseUrl(song)
            )
            assertEquals(
                "https://kamweflex-bf4ae.web.app/?video=vid+99",
                buildKamweflexWebShowcaseUrl(video)
            )
            assertEquals(
                "https://custom.kamweflex.com/?track=song_123",
                buildKamweflexWebShowcaseUrl(song, "https://custom.kamweflex.com/")
            )
        } finally {
            KamweflexRuntimeConfig.updateMediaBaseUrl(originalMedia)
        }
    }

    @Test
    fun liveKitTokenParser_validatesEnabledTokenAndUnconfiguredFallback() {
        val enabledJson = """
            {
              "ok": true,
              "enabled": true,
              "url": "wss://kamweflex.livekit.cloud",
              "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1MSJ9.sig",
              "roomName": "kamweflex_live_bcast1",
              "identity": "u1",
              "canPublish": true,
              "role": "host",
              "expiresAtMs": 1800000000000
            }
        """.trimIndent()
        val parsed = KamweflexApiClient.parseLiveKitTokenJson(enabledJson)
        assertTrue(parsed.ok)
        assertTrue(parsed.enabled)
        assertEquals("wss://kamweflex.livekit.cloud", parsed.url)
        assertEquals("kamweflex_live_bcast1", parsed.roomName)
        assertEquals("u1", parsed.identity)
        assertTrue(parsed.canPublish)
        assertEquals("host", parsed.role)

        val fallbackJson = """
            {
              "ok": true,
              "enabled": false,
              "provider": "livekit"
            }
        """.trimIndent()
        val fallback = KamweflexApiClient.parseLiveKitTokenJson(fallbackJson)
        assertTrue(fallback.ok)
        assertFalse(fallback.enabled)
        assertEquals("", fallback.token)

        val missingUrlJson = """
            {
              "ok": true,
              "enabled": true,
              "url": "",
              "token": "abc.def.ghi"
            }
        """.trimIndent()
        val invalid = KamweflexApiClient.parseLiveKitTokenJson(missingUrlJson)
        assertFalse(invalid.enabled)
    }

    @Test
    fun cameraPreviewMirror_cancelsDefaultFrontMirrorWithoutMirroringRearCamera() {
        assertTrue(shouldMirrorCameraPreview(useFrontCamera = true, mirrorPreview = false))
        assertFalse(shouldMirrorCameraPreview(useFrontCamera = false, mirrorPreview = false))
        assertFalse(shouldMirrorCameraPreview(useFrontCamera = true, mirrorPreview = true))
        assertTrue(shouldMirrorCameraPreview(useFrontCamera = false, mirrorPreview = true))
    }

    @Test
    fun liveStagePlaybackPosition_tracksSharedElapsedTimeAndPausePosition() {
        assertEquals(12_500L, calculateLiveStagePlaybackPositionMs(87_500L, false, 0L, nowMs = 100_000L))
        assertEquals(4_250L, calculateLiveStagePlaybackPositionMs(87_500L, true, 4_250L, nowMs = 100_000L))
        assertEquals(0L, calculateLiveStagePlaybackPositionMs(0L, false, 9_000L, nowMs = 100_000L))
        assertEquals(0L, calculateLiveStagePlaybackPositionMs(0L, true, -10L, nowMs = 100_000L))
    }

    @Test
    fun liveBattlePrizeSplit_awardsTopThreeProportionally() {
        val shares = calculateLiveBattlePrizeShares(
            listOf(
                LiveBattleContestantVotes("a", "A", 15),
                LiveBattleContestantVotes("b", "B", 10),
                LiveBattleContestantVotes("c", "C", 5),
                LiveBattleContestantVotes("d", "D", 2)
            ),
            100.0
        )
        assertEquals(3, shares.size)
        assertEquals("a", shares[0].contestantUid)
        assertEquals(50.0, shares[0].amountCoins, 0.000001)
        assertEquals("b", shares[1].contestantUid)
        assertEquals(100.0 / 3.0, shares[1].amountCoins, 0.000001)
        assertEquals("c", shares[2].contestantUid)
        assertEquals(100.0 / 6.0, shares[2].amountCoins, 0.000001)
        assertFalse(shares.any { it.contestantUid == "d" })
        assertEquals(100.0, shares.sumOf { it.amountCoins }, 0.000001)
    }

    @Test
    fun liveBattlePrizeSplit_threeWayFirstPlaceTieSharesFirstPositionEqually() {
        val shares = calculateLiveBattlePrizeShares(
            listOf(
                LiveBattleContestantVotes("a", "A", 10),
                LiveBattleContestantVotes("b", "B", 10),
                LiveBattleContestantVotes("c", "C", 10)
            ),
            90.0
        )
        assertEquals(3, shares.size)
        assertEquals(listOf("a", "b", "c"), shares.map { it.contestantUid })
        shares.forEach { assertEquals(30.0, it.amountCoins, 0.000001) }
        assertEquals(90.0, shares.sumOf { it.amountCoins }, 0.000001)
    }

    @Test
    fun liveBattlePrizeSplit_tiedSecondPlaceSharesItsPositionAllocationEquallyWithThirdPlace() {
        val shares = calculateLiveBattlePrizeShares(
            listOf(
                LiveBattleContestantVotes("a", "A", 15),
                LiveBattleContestantVotes("b", "B", 10),
                LiveBattleContestantVotes("c", "C", 10),
                LiveBattleContestantVotes("d", "D", 5)
            ),
            100.0
        )
        assertEquals(4, shares.size)
        assertEquals(50.0, shares.first { it.contestantUid == "a" }.amountCoins, 0.000001)
        assertEquals(100.0 / 6.0, shares.first { it.contestantUid == "b" }.amountCoins, 0.000001)
        assertEquals(100.0 / 6.0, shares.first { it.contestantUid == "c" }.amountCoins, 0.000001)
        assertEquals(100.0 / 6.0, shares.first { it.contestantUid == "d" }.amountCoins, 0.000001)
        assertEquals(100.0, shares.sumOf { it.amountCoins }, 0.000001)
    }

    @Test
    fun liveBattlePrizeSplit_zeroHandsAndInvalidPrizePayNothing() {
        val contestants = listOf(
            LiveBattleContestantVotes("a", "A", 0),
            LiveBattleContestantVotes("b", "B", 0),
            LiveBattleContestantVotes("c", "C", 0)
        )
        assertTrue(calculateLiveBattlePrizeShares(contestants, 100.0).isEmpty())
        assertTrue(calculateLiveBattlePrizeShares(contestants, 0.0).isEmpty())
        assertTrue(calculateLiveBattlePrizeShares(contestants, Double.NaN).isEmpty())
    }

    @Test
    fun liveBattlePrizeSplit_singlePositiveContestantReceivesFullPrize() {
        val shares = calculateLiveBattlePrizeShares(
            listOf(LiveBattleContestantVotes("a", "A", 7)),
            25.0
        )
        assertEquals(1, shares.size)
        assertEquals(25.0, shares.single().amountCoins, 0.000001)
    }
}

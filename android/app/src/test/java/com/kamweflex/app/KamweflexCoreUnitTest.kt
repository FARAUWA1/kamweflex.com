package com.kamweflex.app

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
            extractVaultMediaId("https://kamweflex.com/api/media/abc123?download=1", null)
        )
        assertEquals(
            "vault_99",
            extractVaultMediaId("", "firestore://mediaFiles/vault_99")
        )
        assertNull(extractVaultMediaId("https://cdn.example.com/song.mp3", null))
    }

    @Test
    fun resolveKamweflexUrl_normalizesRelativeAndVaultUrls() {
        val base = BuildConfig.KAMWEFLEX_API_URL.trimEnd('/')
        assertEquals(
            "$base/api/media/track_1",
            resolveKamweflexUrl("", "firestore://mediaFiles/track_1")
        )
        assertEquals(
            "$base/images/cover.png",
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
    }
}

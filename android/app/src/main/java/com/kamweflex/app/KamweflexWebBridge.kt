package com.kamweflex.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/**
 * Trusted-origin bridge between the Kamweflex website and the native Media3 player.
 * Only attach this interface after the WebView has been restricted to the configured
 * HTTPS Firebase Hosting origin.
 */
class KamweflexWebBridge(
    private val activity: Activity,
    private val webView: WebView,
    private val onGoogleSignInRequested: () -> Unit,
    private val onPushPermissionRequested: () -> Unit
) {
    @JavascriptInterface
    fun postMessage(rawMessage: String) {
        val message = runCatching { JSONObject(rawMessage) }.getOrNull() ?: return
        activity.runOnUiThread {
            when (message.optString("type")) {
                "hello" -> {
                    emitBridgeMessage(
                        JSONObject()
                            .put("type", "helloAck")
                            .put("capabilities", JSONArray(listOf("media3", "backgroundPlayback", "pushNotifications", "nativeGoogleSignIn")))
                            .put("pushPermission", pushPermissionState())
                    )
                    emitPlaybackState()
                    refreshFcmToken()
                }
                "playTrack" -> playTrack(message)
                "togglePlayPause" -> KamweflexPlaybackBus.togglePlayPause()
                "pause" -> KamweflexPlaybackBus.pausePlayback()
                "stop" -> KamweflexPlaybackBus.stopAndClear()
                "seekTo" -> KamweflexPlaybackBus.seekToMs(message.optLong("positionMs").coerceAtLeast(0L))
                "setVolume" -> KamweflexPlaybackBus.setVolume(message.optDouble("volume", 1.0).toFloat())
                "setPlaybackSpeed" -> KamweflexPlaybackBus.setPlaybackSpeed(message.optDouble("speed", 1.0).toFloat())
                "shuffle" -> KamweflexPlaybackBus.setShuffleEnabled(message.optBoolean("enabled"))
                "repeat" -> KamweflexPlaybackBus.setRepeatMode(
                    when (message.optString("mode").lowercase()) {
                        "all" -> RepeatMode.ALL
                        "one" -> RepeatMode.ONE
                        else -> RepeatMode.OFF
                    }
                )
                "addToQueue" -> {
                    val track = parseTrack(message.optJSONObject("track"))
                    if (track != null) KamweflexPlaybackBus.addToQueue(track, message.optBoolean("playNext"))
                }
                "removeFromQueue" -> KamweflexPlaybackBus.removeFromQueue(message.optString("trackId"))
                "clearQueue" -> KamweflexPlaybackBus.clearUpcomingQueue()
                "requestPushPermission" -> onPushPermissionRequested()
                "googleSignIn" -> onGoogleSignInRequested()
            }
            emitPlaybackState()
        }
    }

    fun emitPlaybackState() {
        val state = KamweflexPlaybackBus.snapshot.value
        val track = state.currentTrack
        val current = JSONObject()
        if (track != null) {
            current.put("id", track.id)
                .put("title", track.title)
                .put("artist", track.artistDisplay)
                .put("artistName", track.artistName)
                .put("artworkUrl", track.resolvedCoverUrl)
                .put("audioUrl", track.resolvedAudioUrl)
                .put("mediaType", track.mediaType)
        }
        val detail = JSONObject()
            .put("type", "nativePlaybackState")
            .put("currentTrack", current)
            .put("positionMs", state.positionMs)
            .put("durationMs", state.durationMs)
            .put("isPlaying", state.isPlaying)
            .put("isBuffering", state.isBuffering)
            .put("playbackSpeed", state.playbackSpeed.toDouble())
            .put("shuffleEnabled", state.shuffleEnabled)
            .put("repeatMode", state.repeatMode.name.lowercase())
            .put("errorMessage", state.errorMessage ?: "")
        webView.post {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('kfx:native-playback-state',{detail:$detail}));",
                null
            )
        }
    }

    fun emitCompleted(track: Track, durationSec: Double) {
        val detail = JSONObject()
            .put("type", "nativeTrackCompleted")
            .put("track", JSONObject().put("id", track.id))
            .put("durationSec", durationSec)
        emitBridgeMessage(detail)
    }

    fun emitPushStatus() {
        emitBridgeMessage(JSONObject().put("type", "pushStatus").put("permission", pushPermissionState()))
    }

    fun injectFcmToken(token: String) {
        val safeToken = JSONObject.quote(token)
        webView.post {
            webView.evaluateJavascript(
                "try{localStorage.setItem('kamweflex_android_fcm_token',$safeToken)}catch(e){}",
                null
            )
        }
    }

    private fun emitBridgeMessage(detail: JSONObject) {
        webView.post {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('kfx:native-bridge-message',{detail:$detail}));",
                null
            )
        }
    }

    private fun playTrack(message: JSONObject) {
        val track = parseTrack(message.optJSONObject("track")) ?: return
        val queueJson = message.optJSONArray("queue") ?: JSONArray()
        val queue = buildList {
            for (i in 0 until queueJson.length()) {
                parseTrack(queueJson.optJSONObject(i))?.let { if (!it.isVideo) add(it) }
            }
        }
        KamweflexPlaybackBus.playTrack(track, queue)
    }

    private fun parseTrack(json: JSONObject?): Track? {
        if (json == null) return null
        val id = json.optString("id").trim()
        val audio = json.optString("audioUrl").trim()
        if (id.isBlank() || audio.isBlank()) return null
        return Track(
            id = id,
            title = json.optString("title", "Kamweflex Track"),
            artistName = json.optString("artistName", json.optString("artist", "Kamweflex Artist")),
            featuring = json.optString("featuring"),
            album = json.optString("album"),
            coverUrl = json.optString("coverUrl", json.optString("artworkUrl")),
            originalCoverUrl = json.optString("originalCoverUrl"),
            processedCoverUrl = json.optString("processedCoverUrl"),
            audioUrl = audio,
            originalAudioUrl = json.optString("originalAudioUrl"),
            processedAudioUrl = json.optString("processedAudioUrl"),
            canvasVideoUrl = json.optString("canvasVideoUrl"),
            storagePath = json.optString("storagePath"),
            coverStoragePath = json.optString("coverStoragePath"),
            mediaType = json.optString("mediaType", "audio"),
            duration = json.optString("duration", "3:00")
        )
    }

    private fun pushPermissionState(): String {
        return if (android.os.Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(activity, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        ) "granted" else "default"
    }

    private fun refreshFcmToken() {
        FirebaseMessaging.getInstance().token.addOnSuccessListener { injectFcmToken(it) }
    }
}

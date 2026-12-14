package com.kamweflex.app

import java.util.concurrent.TimeUnit
import kotlin.math.min
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject

data class RealtimeWsEnvelope(
    val type: String,
    val payload: JSONObject
)

class KamweflexRealtimeSync(
    private val httpClient: OkHttpClient = OkHttpClient.Builder()
        .pingInterval(25, TimeUnit.SECONDS)
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .build()
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private val _connected = MutableStateFlow(false)
    val connected: StateFlow<Boolean> = _connected.asStateFlow()

    private val _wsSupported = MutableStateFlow(false)
    val wsSupported: StateFlow<Boolean> = _wsSupported.asStateFlow()

    private val _onlineUsers = MutableStateFlow<List<OnlinePresenceUser>>(emptyList())
    val onlineUsers: StateFlow<List<OnlinePresenceUser>> = _onlineUsers.asStateFlow()

    private val _events = MutableSharedFlow<RealtimeWsEnvelope>(extraBufferCapacity = 64)
    val events: SharedFlow<RealtimeWsEnvelope> = _events.asSharedFlow()

    @Volatile
    private var activeSocket: WebSocket? = null

    @Volatile
    private var shouldRun = false

    private var connectJob: Job? = null
    private var retryCount = 0

    @Volatile
    private var lastIdentifyPayload: JSONObject = JSONObject()

    fun start() {
        if (shouldRun) return
        shouldRun = true
        connectJob?.cancel()
        connectJob = scope.launch {
            probeAndConnectLoop()
        }
    }

    fun stop() {
        shouldRun = false
        connectJob?.cancel()
        activeSocket?.close(1000, "App stopped")
        activeSocket = null
        _connected.value = false
    }

    fun updatePresence(
        visitorId: String,
        userId: String?,
        userName: String,
        avatarUrl: String?,
        role: String,
        activePage: String,
        listeningTrackTitle: String?,
        listeningArtistName: String?
    ) {
        val payload = JSONObject().apply {
            put("visitorId", visitorId)
            put("userId", userId.orEmpty())
            put("userName", userName.ifBlank { "Guest Listener" })
            put("avatarUrl", avatarUrl.orEmpty())
            put("role", role.ifBlank { "listener" })
            put("activePage", activePage)
            put("listeningTrackTitle", listeningTrackTitle.orEmpty())
            put("listeningArtistName", listeningArtistName.orEmpty())
        }
        lastIdentifyPayload = payload
        send("presence:identify", payload)
    }

    fun emitListening(trackTitle: String?, artistName: String?) {
        send(
            "presence:listening",
            JSONObject().apply {
                put("listeningTrackTitle", trackTitle.orEmpty())
                put("listeningArtistName", artistName.orEmpty())
            }
        )
    }

    fun emitPlatformEvent(kind: String, extras: JSONObject.() -> Unit = {}) {
        val payload = JSONObject().apply {
            put("kind", kind)
            extras()
        }
        send("platform:event", payload)
    }

    fun updateOnlineUsersFromFirestore(users: List<OnlinePresenceUser>) {
        if (!_connected.value || _onlineUsers.value.isEmpty()) {
            _onlineUsers.value = users
        }
    }

    fun pruneStaleOnlineUsers(nowMs: Long = System.currentTimeMillis()) {
        _onlineUsers.value = _onlineUsers.value.filter { user ->
            user.lastSeenAtMs <= 0L || nowMs - user.lastSeenAtMs in 0L..90_000L
        }
    }

    fun send(type: String, payload: JSONObject): Boolean {
        val ws = activeSocket ?: return false
        return try {
            val frame = JSONObject().apply {
                put("type", type)
                put("payload", payload)
            }
            ws.send(frame.toString())
        } catch (_: Throwable) {
            false
        }
    }

    private suspend fun probeAndConnectLoop() {
        while (shouldRun) {
            val baseHttpUrl = KamweflexRuntimeConfig.apiBaseUrl.trimEnd('/')
            if (baseHttpUrl.isEmpty()) {
                delay(10_000L)
                continue
            }
            val supportsWs = checkWsSupport(baseHttpUrl)
            _wsSupported.value = supportsWs
            if (!supportsWs) {
                // Serverless / Cloudflare static backend uses Firestore snapshot listeners directly
                delay(30_000L)
                continue
            }

            openWebSocket(baseHttpUrl)
            // Wait while connected or retrying cleanly
            while (shouldRun && activeSocket != null) {
                delay(2_500L)
            }
            if (!shouldRun) break
            val backoff = min(15_000L, 1_500L * (1L shl min(retryCount, 4)))
            retryCount++
            delay(backoff)
        }
    }

    private fun checkWsSupport(baseHttpUrl: String): Boolean {
        return try {
            val req = Request.Builder()
                .url("$baseHttpUrl/api/ping")
                .header("Cache-Control", "no-store")
                .get()
                .build()
            httpClient.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return false
                val body = resp.body?.string().orEmpty()
                val json = JSONObject(body)
                json.optBoolean("wsSupported", false)
            }
        } catch (_: Throwable) {
            false
        }
    }

    private fun openWebSocket(baseHttpUrl: String) {
        val wsUrl = baseHttpUrl
            .replaceFirst("https://", "wss://")
            .replaceFirst("http://", "ws://") + "/ws"

        val request = Request.Builder().url(wsUrl).build()
        val socket = httpClient.newWebSocket(
            request,
            object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    activeSocket = webSocket
                    retryCount = 0
                    _connected.value = true
                    if (lastIdentifyPayload.length() > 0) {
                        send("presence:identify", lastIdentifyPayload)
                    }
                }

                override fun onMessage(webSocket: WebSocket, text: String) {
                    try {
                        val root = JSONObject(text)
                        val type = root.optString("type", "")
                        val payload = root.optJSONObject("payload") ?: JSONObject()
                        when (type) {
                            "init" -> {
                                parseOnlineUsers(payload.optJSONArray("onlineUsers"))
                                _events.tryEmit(RealtimeWsEnvelope(type, payload))
                            }
                            "presence:online-users" -> {
                                parseOnlineUsers(payload.optJSONArray("onlineUsers"))
                            }
                            else -> {
                                if (type.isNotEmpty()) {
                                    _events.tryEmit(RealtimeWsEnvelope(type, payload))
                                }
                            }
                        }
                    } catch (_: Throwable) {
                        // Ignore malformed WS messages
                    }
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    if (activeSocket === webSocket) {
                        activeSocket = null
                        _connected.value = false
                    }
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    if (activeSocket === webSocket) {
                        activeSocket = null
                        _connected.value = false
                    }
                }
            }
        )
        activeSocket = socket
    }

    private fun parseOnlineUsers(arr: JSONArray?) {
        if (arr == null) return
        val out = mutableListOf<OnlinePresenceUser>()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            out.add(
                OnlinePresenceUser(
                    clientId = obj.optStringOrEmpty("clientId"),
                    userId = obj.optStringOrEmpty("userId"),
                    userName = obj.optString("userName", "Guest Listener"),
                    avatarUrl = obj.optStringOrEmpty("avatarUrl"),
                    role = obj.optString("role", "listener"),
                    activePage = obj.optString("activePage", "home"),
                    listeningTrackTitle = obj.optStringOrEmpty("listeningTrackTitle"),
                    listeningArtistName = obj.optStringOrEmpty("listeningArtistName"),
                    lastSeenAtMs = obj.optLong("lastSeenMs", System.currentTimeMillis())
                )
            )
        }
        _onlineUsers.value = out
    }
}

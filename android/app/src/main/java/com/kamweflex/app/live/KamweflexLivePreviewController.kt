package com.kamweflex.app.live

import android.content.Context
import io.livekit.android.LiveKit
import io.livekit.android.RoomOptions
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.room.Room as LiveKitRoom
import io.livekit.android.room.track.VideoTrack as LiveKitVideoTrack
import io.livekit.android.room.track.Track as LiveKitTrack
import com.kamweflex.app.LiveKitTokenResult
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

data class LiveKitBroadcastPreview(
    val broadcastId: String,
    val artistUid: String,
    val room: LiveKitRoom,
    val videoTrack: LiveKitVideoTrack? = null
)

/**
 * A single receive-only LiveKit connection used by the For You live preview.
 * It is intentionally separate from the active room RTC manager so browsing a
 * preview cannot replace or publish into the host's active live-room session.
 */
class KamweflexLivePreviewController(
    context: Context,
    private val tokenFetcher: suspend (String) -> LiveKitTokenResult
) {
    private val appContext = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mutex = Mutex()

    private var activeRoom: LiveKitRoom? = null
    private var activeBroadcastId: String? = null
    private var activeArtistUid: String? = null
    private var eventsJob: Job? = null
    private val _preview = MutableStateFlow<LiveKitBroadcastPreview?>(null)
    val preview: StateFlow<LiveKitBroadcastPreview?> = _preview.asStateFlow()

    fun show(broadcastId: String, artistUid: String) {
        val id = broadcastId.trim()
        val artist = artistUid.trim()
        if (id.isBlank() || artist.isBlank()) return
        scope.launch {
            mutex.withLock {
                if (activeBroadcastId == id && activeRoom != null) return@withLock
                releaseLocked()

                val token = runCatching { tokenFetcher(id) }.getOrNull() ?: return@withLock
                if (!token.ok || !token.enabled || token.url.isBlank() || token.token.isBlank()) {
                    return@withLock
                }

                val room = runCatching {
                    LiveKit.create(
                        appContext = appContext,
                        options = RoomOptions(adaptiveStream = true, dynacast = true)
                    )
                }.getOrNull() ?: return@withLock

                activeRoom = room
                activeBroadcastId = id
                activeArtistUid = artist
                _preview.value = LiveKitBroadcastPreview(id, artist, room, null)

                eventsJob = scope.launch {
                    room.events.collect { event ->
                        if (activeRoom !== room) return@collect
                        when (event) {
                            is RoomEvent.TrackSubscribed -> {
                                val identity = event.participant.identity?.value?.trim().orEmpty()
                                val track = event.track
                                if (identity == artist && track is LiveKitVideoTrack) {
                                    _preview.value = LiveKitBroadcastPreview(id, artist, room, track)
                                }
                            }
                            is RoomEvent.TrackUnsubscribed -> {
                                val identity = event.participant.identity?.value?.trim().orEmpty()
                                if (identity == artist && event.track is LiveKitVideoTrack) {
                                    _preview.value = LiveKitBroadcastPreview(id, artist, room, null)
                                }
                            }
                            is RoomEvent.ParticipantDisconnected -> {
                                val identity = event.participant.identity?.value?.trim().orEmpty()
                                if (identity == artist) {
                                    _preview.value = LiveKitBroadcastPreview(id, artist, room, null)
                                }
                            }
                            else -> Unit
                        }
                    }
                }

                val connected = runCatching { room.connect(token.url, token.token) }.isSuccess
                if (!connected) {
                    releaseLocked()
                } else {
                    // A fast publisher can already have a subscribed camera track by
                    // the time connect() returns. Read the current participant state as
                    // well as listening for TrackSubscribed so the feed does not wait
                    // for an event that may already have been delivered.
                    val artistParticipant = room.remoteParticipants.values.firstOrNull {
                        it.identity?.value?.trim() == artist
                    }
                    val existingTrack = artistParticipant?.let { participant ->
                        (participant.getTrackPublication(LiveKitTrack.Source.CAMERA)?.track as? LiveKitVideoTrack)
                            ?: participant.videoTrackPublications.firstOrNull { (publication, track) ->
                                !publication.muted && track is LiveKitVideoTrack
                            }?.second as? LiveKitVideoTrack
                    }
                    if (existingTrack != null && activeRoom === room) {
                        _preview.value = LiveKitBroadcastPreview(id, artistUid, room, existingTrack)
                    }
                }
            }
        }
    }

    fun stop() {
        scope.launch {
            mutex.withLock { releaseLocked() }
        }
    }

    private fun releaseLocked() {
        eventsJob?.cancel()
        eventsJob = null
        val room = activeRoom
        activeRoom = null
        activeBroadcastId = null
        activeArtistUid = null
        _preview.value = null
        if (room != null) {
            runCatching { room.disconnect() }
            runCatching { room.release() }
        }
    }
}

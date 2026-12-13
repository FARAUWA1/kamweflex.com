package com.kamweflex.app

import android.content.ComponentName
import android.content.Context
import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.PlaybackException
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.MoreExecutors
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

data class PlaybackTickEvent(
    val track: Track,
    val positionSec: Double,
    val durationSec: Double,
    val deltaSec: Double,
    val playbackRate: Float,
    val sessionId: String
)

data class PlaybackCompletedEvent(
    val track: Track,
    val durationSec: Double,
    val sessionId: String
)

object KamweflexPlaybackBus {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private val _snapshot = MutableStateFlow(PlayerSnapshot())
    val snapshot: StateFlow<PlayerSnapshot> = _snapshot.asStateFlow()

    private val _sleepTimerMinutes = MutableStateFlow(0)
    val sleepTimerMinutes: StateFlow<Int> = _sleepTimerMinutes.asStateFlow()

    private val _playbackTicks = MutableSharedFlow<PlaybackTickEvent>(extraBufferCapacity = 32)
    val playbackTicks: SharedFlow<PlaybackTickEvent> = _playbackTicks.asSharedFlow()

    private val _completedTracks = MutableSharedFlow<PlaybackCompletedEvent>(extraBufferCapacity = 8)
    val completedTracks: SharedFlow<PlaybackCompletedEvent> = _completedTracks.asSharedFlow()

    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var controller: MediaController? = null
    private var queueTracks: List<Track> = emptyList()
    private var pendingPlaybackTracks: List<Track>? = null
    private var currentSessionId: String = ""
    private var lastTickTrackId: String = ""
    private var lastTickPosMs: Long = 0L
    private var lastTickWallMs: Long = 0L
    private var pollJob: Job? = null
    private var sleepJob: Job? = null
    private var activeJumpLabel: String = ""
    private var activeJumpAtMs: Long = 0L
    private var canvasWarmupPlayer: ExoPlayer? = null
    private var canvasWarmupJob: Job? = null

    private var appContext: Context? = null

    fun connect(context: Context) {
        val ctx = context.applicationContext
        appContext = ctx
        if (controllerFuture != null) return
        val sessionToken = SessionToken(ctx, ComponentName(ctx, KamweflexPlaybackService::class.java))
        val future = MediaController.Builder(ctx, sessionToken).buildAsync()
        controllerFuture = future
        future.addListener({
            try {
                val ctrl = future.get()
                controller = ctrl
                attachPlayerListener(ctrl)
                startPositionPolling()
                val pendingTracks = pendingPlaybackTracks
                if (!pendingTracks.isNullOrEmpty()) {
                    pendingPlaybackTracks = null
                    scope.launch { setMediaItemsAndPlay(ctrl, pendingTracks, 0) }
                } else {
                    syncSnapshotFromController(ctrl)
                }
            } catch (_: Throwable) {
                // Retry next connect call
                controllerFuture = null
            }
        }, MoreExecutors.directExecutor())
    }

    fun playTrack(
        track: Track,
        catalogQueue: List<Track>
    ) {
        val ctx = appContext
        if (ctx != null && controller == null) {
            connect(ctx)
        }
        val playableList = buildList {
            add(track)
            catalogQueue.forEach { cand ->
                if (!cand.isVideo && cand.id != track.id && cand.resolvedAudioUrl.isNotBlank()) {
                    add(cand)
                }
            }
        }.take(80)

        queueTracks = playableList
        currentSessionId = "kfx_${track.id}_${System.currentTimeMillis()}"
        lastTickTrackId = track.id
        lastTickPosMs = 0L
        lastTickWallMs = 0L

        val ctrl = controller
        if (ctrl == null) {
            // Keep the requested queue until the native MediaSession controller is ready.
            // This avoids losing playback when service binding takes longer than a short polling window.
            pendingPlaybackTracks = playableList
            _snapshot.value = _snapshot.value.copy(
                currentTrack = track,
                queue = playableList,
                currentIndex = 0,
                isBuffering = true,
                errorMessage = null
            )
            if (ctx != null) connect(ctx)
            return
        }
        pendingPlaybackTracks = null
        setMediaItemsAndPlay(ctrl, playableList, 0)
    }

    private fun setMediaItemsAndPlay(ctrl: MediaController, tracks: List<Track>, startIndex: Int) {
        val mediaItems = tracks.mapNotNull { toMediaItem(it) }
        if (mediaItems.isEmpty()) return
        val selectedTrack = tracks.getOrNull(startIndex.coerceIn(0, tracks.lastIndex))
        ctrl.setMediaItems(mediaItems, startIndex.coerceIn(0, mediaItems.lastIndex), 0L)
        ctrl.prepare()
        ctrl.playWhenReady = false
        syncSnapshotFromController(ctrl)
        if (selectedTrack?.canvasVideoUrl.isNullOrBlank()) {
            ctrl.playWhenReady = true
        } else {
            prepareCanvasBeforeAudio(ctrl, selectedTrack!!)
        }
    }

    @OptIn(UnstableApi::class)
    private fun prepareCanvasBeforeAudio(ctrl: MediaController, track: Track) {
        val context = appContext
        val visualUrl = track.resolvedCanvasUrl
        if (context == null || visualUrl.isBlank()) {
            ctrl.playWhenReady = true
            return
        }

        canvasWarmupJob?.cancel()
        canvasWarmupPlayer?.release()
        canvasWarmupPlayer = null

        val requestSession = currentSessionId
        val warmup = runCatching {
            ExoPlayer.Builder(context)
                .setMediaSourceFactory(
                    DefaultMediaSourceFactory(KamweflexMediaCache.getMediaSourceDataSourceFactory(context))
                )
                .build()
        }.getOrElse {
            ctrl.playWhenReady = true
            return
        }
        canvasWarmupPlayer = warmup

        var completed = false
        lateinit var listener: Player.Listener
        val finishWarmup = {
            if (!completed) {
                completed = true
                warmup.removeListener(listener)
                if (canvasWarmupPlayer === warmup) canvasWarmupPlayer = null
                warmup.release()
                if (currentSessionId == requestSession && controller === ctrl) {
                    ctrl.playWhenReady = true
                    syncSnapshotFromController(ctrl)
                }
            }
        }
        listener = object : Player.Listener {
            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_READY) finishWarmup()
            }

            override fun onPlayerError(error: PlaybackException) {
                finishWarmup()
            }
        }
        warmup.addListener(listener)
        warmup.setMediaItem(MediaItem.fromUri(visualUrl))
        warmup.prepare()
        canvasWarmupJob = scope.launch {
            delay(3500L)
            finishWarmup()
        }
    }

    fun togglePlayPause() {
        val ctrl = controller ?: return
        if (ctrl.isPlaying) ctrl.pause() else ctrl.play()
        syncSnapshotFromController(ctrl)
    }

    fun pausePlayback() {
        controller?.pause()
        controller?.let { syncSnapshotFromController(it) }
    }

    fun resumePlayback() {
        controller?.let { ctrl ->
            if (ctrl.mediaItemCount > 0) {
                ctrl.playWhenReady = true
                ctrl.play()
                syncSnapshotFromController(ctrl)
            }
        }
    }

    fun seekToMs(posMs: Long) {
        val ctrl = controller ?: return
        val clamped = posMs.coerceAtLeast(0L)
        lastTickPosMs = clamped
        lastTickWallMs = System.currentTimeMillis()
        ctrl.seekTo(clamped)
        syncSnapshotFromController(ctrl)
    }

    fun jumpByMs(deltaMs: Long) {
        val ctrl = controller ?: return
        val dur = ctrl.duration.takeIf { it > 0L } ?: Long.MAX_VALUE
        val target = (ctrl.currentPosition + deltaMs).coerceIn(0L, dur)
        val deltaSec = deltaMs / 1000L
        activeJumpLabel = if (deltaSec >= 0L) "+${deltaSec}s" else "${deltaSec}s"
        activeJumpAtMs = System.currentTimeMillis()
        seekToMs(target)
    }

    fun clearJumpFeedback() {
        activeJumpLabel = ""
        activeJumpAtMs = 0L
        _snapshot.value = _snapshot.value.copy(lastJumpLabel = "", lastJumpAtMs = 0L)
    }

    fun skipNext() {
        val ctrl = controller ?: return
        if (ctrl.hasNextMediaItem()) {
            ctrl.seekToNextMediaItem()
            ctrl.playWhenReady = true
        } else if (ctrl.mediaItemCount > 0) {
            ctrl.seekTo(0, 0L)
            ctrl.playWhenReady = true
        }
        syncSnapshotFromController(ctrl)
    }

    fun skipPrev() {
        val ctrl = controller ?: return
        if (ctrl.currentPosition > 4_000L) {
            ctrl.seekTo(0L)
        } else if (ctrl.hasPreviousMediaItem()) {
            ctrl.seekToPreviousMediaItem()
        } else if (ctrl.mediaItemCount > 0) {
            ctrl.seekTo(ctrl.mediaItemCount - 1, 0L)
        }
        syncSnapshotFromController(ctrl)
    }

    fun toggleShuffle() {
        val ctrl = controller ?: return
        ctrl.shuffleModeEnabled = !ctrl.shuffleModeEnabled
        syncSnapshotFromController(ctrl)
    }

    fun setShuffleEnabled(enabled: Boolean) {
        val ctrl = controller ?: return
        ctrl.shuffleModeEnabled = enabled
        syncSnapshotFromController(ctrl)
    }

    fun cycleRepeatMode() {
        val ctrl = controller ?: return
        ctrl.repeatMode = when (ctrl.repeatMode) {
            Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ALL
            Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
            else -> Player.REPEAT_MODE_OFF
        }
        syncSnapshotFromController(ctrl)
    }

    fun setRepeatMode(mode: RepeatMode) {
        val ctrl = controller ?: return
        ctrl.repeatMode = when (mode) {
            RepeatMode.OFF -> Player.REPEAT_MODE_OFF
            RepeatMode.ALL -> Player.REPEAT_MODE_ALL
            RepeatMode.ONE -> Player.REPEAT_MODE_ONE
        }
        syncSnapshotFromController(ctrl)
    }

    fun setVolume(volume: Float) {
        val ctrl = controller ?: return
        ctrl.volume = volume.coerceIn(0f, 1f)
        syncSnapshotFromController(ctrl)
    }

    fun setPlaybackSpeed(speed: Float) {
        val clamped = speed.coerceIn(0.5f, 2.0f)
        val ctrl = controller ?: return
        ctrl.playbackParameters = PlaybackParameters(clamped)
        syncSnapshotFromController(ctrl)
    }

    fun addToQueue(track: Track, playNext: Boolean) {
        if (track.isVideo) return
        val ctrl = controller ?: return
        val mediaItem = toMediaItem(track) ?: return
        val mutable = queueTracks.toMutableList()
        val existingIdx = mutable.indexOfFirst { it.id == track.id }
        if (existingIdx >= 0 && existingIdx != ctrl.currentMediaItemIndex) {
            mutable.removeAt(existingIdx)
            ctrl.removeMediaItem(existingIdx)
        }
        if (mutable.any { it.id == track.id }) return

        val insertAt = if (playNext && ctrl.mediaItemCount > 0) {
            (ctrl.currentMediaItemIndex + 1).coerceAtMost(mutable.size)
        } else {
            mutable.size
        }
        mutable.add(insertAt, track)
        queueTracks = mutable
        ctrl.addMediaItem(insertAt, mediaItem)
        syncSnapshotFromController(ctrl)
    }

    fun removeFromQueue(trackId: String) {
        val ctrl = controller ?: return
        val idx = queueTracks.indexOfFirst { it.id == trackId }
        if (idx < 0 || idx == ctrl.currentMediaItemIndex) return
        val mutable = queueTracks.toMutableList()
        mutable.removeAt(idx)
        queueTracks = mutable
        ctrl.removeMediaItem(idx)
        syncSnapshotFromController(ctrl)
    }

    fun clearUpcomingQueue() {
        val ctrl = controller ?: return
        val activeIdx = ctrl.currentMediaItemIndex
        val active = queueTracks.getOrNull(activeIdx)
        if (active == null) {
            queueTracks = emptyList()
            ctrl.clearMediaItems()
        } else {
            queueTracks = listOf(active)
            for (i in ctrl.mediaItemCount - 1 downTo 0) {
                if (i != activeIdx) ctrl.removeMediaItem(i)
            }
        }
        syncSnapshotFromController(ctrl)
    }

    fun stopAndClear() {
        pendingPlaybackTracks = null
        controller?.stop()
        controller?.clearMediaItems()
        queueTracks = emptyList()
        _snapshot.value = PlayerSnapshot()
    }

    fun setSleepTimer(minutes: Int) {
        sleepJob?.cancel()
        _sleepTimerMinutes.value = minutes.coerceAtLeast(0)
        if (minutes > 0) {
            sleepJob = scope.launch {
                delay(minutes * 60_000L)
                pausePlayback()
                _sleepTimerMinutes.value = 0
            }
        }
    }

    private fun toMediaItem(track: Track): MediaItem? {
        val offlineFile = KamweflexMediaCache.getOfflineFileIfAvailable(track.id)
        val cachedAudioFile = if (offlineFile == null) {
            KamweflexMediaVault.getCachedFileForUrl(
                appContext,
                track.resolvedAudioUrl,
                track.storagePath
            )
        } else null
        val uriStr = when {
            offlineFile != null -> Uri.fromFile(offlineFile).toString()
            cachedAudioFile != null -> Uri.fromFile(cachedAudioFile).toString()
            else -> track.resolvedAudioUrl
        }
        if (uriStr.isBlank()) return null

        val cachedCoverFile = KamweflexMediaVault.getCachedFileForUrl(
            appContext,
            track.resolvedCoverUrl,
            track.coverStoragePath
        )
        val coverUri = when {
            cachedCoverFile != null -> Uri.fromFile(cachedCoverFile)
            track.resolvedCoverUrl.isNotBlank() -> Uri.parse(track.resolvedCoverUrl)
            else -> null
        }
        val meta = MediaMetadata.Builder()
            .setTitle(track.title.ifBlank { "Kamweflex Track" })
            .setArtist(track.artistDisplay.ifBlank { "Kamweflex Artist" })
            .setAlbumTitle(track.album.ifBlank { "Kamweflex" })
            .setArtworkUri(coverUri)
            .build()

        return MediaItem.Builder()
            .setMediaId(track.id)
            .setUri(uriStr)
            .setMediaMetadata(meta)
            .build()
    }

    private fun attachPlayerListener(ctrl: MediaController) {
        ctrl.addListener(object : Player.Listener {
            override fun onEvents(player: Player, events: Player.Events) {
                syncSnapshotFromController(ctrl)
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_ENDED) {
                    val active = _snapshot.value.currentTrack
                    if (active != null) {
                        val durSec = (ctrl.duration.takeIf { it > 0L } ?: 0L) / 1000.0
                        _completedTracks.tryEmit(
                            PlaybackCompletedEvent(active, durSec, currentSessionId)
                        )
                    }
                }
                syncSnapshotFromController(ctrl)
            }

            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                val prevTrack = _snapshot.value.currentTrack
                if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO && prevTrack != null) {
                    val prevDur = (_snapshot.value.durationMs.takeIf { it > 0L } ?: 0L) / 1000.0
                    _completedTracks.tryEmit(
                        PlaybackCompletedEvent(prevTrack, prevDur, currentSessionId)
                    )
                }
                lastTickPosMs = 0L
                lastTickWallMs = System.currentTimeMillis()
                syncSnapshotFromController(ctrl)
                appContext?.let { ctx ->
                    val nextTrack = findTrackForMediaId(mediaItem?.mediaId)
                    if (nextTrack != null) {
                        scope.launch { KamweflexMediaCache.cacheTrackForOfflineLru(ctx, nextTrack) }
                    }
                }
            }
        })
    }

    private fun startPositionPolling() {
        pollJob?.cancel()
        pollJob = scope.launch {
            while (true) {
                val ctrl = controller
                if (ctrl != null) {
                    syncSnapshotFromController(ctrl)
                    emitGenuineTickIfPlaying(ctrl)
                }
                delay(if (ctrl?.isPlaying == true) 250L else 800L)
            }
        }
    }

    private fun emitGenuineTickIfPlaying(ctrl: MediaController) {
        val active = _snapshot.value.currentTrack ?: return
        if (!ctrl.isPlaying) {
            lastTickWallMs = 0L
            return
        }
        val now = System.currentTimeMillis()
        val posMs = ctrl.currentPosition.coerceAtLeast(0L)
        val durMs = ctrl.duration.takeIf { it > 0L } ?: 0L
        val rate = ctrl.playbackParameters.speed

        if (lastTickTrackId != active.id || lastTickWallMs == 0L) {
            lastTickTrackId = active.id
            lastTickPosMs = posMs
            lastTickWallMs = now
            return
        }

        val wallDeltaSec = (now - lastTickWallMs) / 1000.0
        val posDeltaSec = (posMs - lastTickPosMs) / 1000.0
        // Only count forward natural playback (no large seeks)
        if (wallDeltaSec >= 1.8 && posDeltaSec in 0.2..(wallDeltaSec * rate + 1.5)) {
            lastTickPosMs = posMs
            lastTickWallMs = now
            _playbackTicks.tryEmit(
                PlaybackTickEvent(
                    track = active,
                    positionSec = posMs / 1000.0,
                    durationSec = durMs / 1000.0,
                    deltaSec = posDeltaSec,
                    playbackRate = rate,
                    sessionId = currentSessionId.ifBlank { "kfx_${active.id}" }
                )
            )
        }
    }

    private fun findTrackForMediaId(mediaId: String?): Track? {
        if (mediaId.isNullOrBlank()) return null
        return queueTracks.firstOrNull { it.id == mediaId }
    }

    private fun syncSnapshotFromController(ctrl: MediaController) {
        val activeId = ctrl.currentMediaItem?.mediaId
        val activeTrack = findTrackForMediaId(activeId) ?: _snapshot.value.currentTrack?.takeIf {
            it.id == activeId
        }
        val repeat = when (ctrl.repeatMode) {
            Player.REPEAT_MODE_ALL -> RepeatMode.ALL
            Player.REPEAT_MODE_ONE -> RepeatMode.ONE
            else -> RepeatMode.OFF
        }
        val nowMs = System.currentTimeMillis()
        val jumpVisible = activeJumpLabel.isNotBlank() && (nowMs - activeJumpAtMs) <= 2200L
        _snapshot.value = PlayerSnapshot(
            currentTrack = activeTrack,
            queue = queueTracks,
            currentIndex = ctrl.currentMediaItemIndex,
            isPlaying = ctrl.isPlaying,
            isBuffering = ctrl.playbackState == Player.STATE_BUFFERING,
            positionMs = ctrl.currentPosition.coerceAtLeast(0L),
            durationMs = ctrl.duration.takeIf { it > 0L } ?: 0L,
            bufferedMs = ctrl.bufferedPosition.coerceAtLeast(0L),
            shuffleEnabled = ctrl.shuffleModeEnabled,
            repeatMode = repeat,
            playbackSpeed = ctrl.playbackParameters.speed,
            lastJumpLabel = if (jumpVisible) activeJumpLabel else "",
            lastJumpAtMs = if (jumpVisible) activeJumpAtMs else 0L,
            errorMessage = ctrl.playerError?.localizedMessage
        )
    }
}

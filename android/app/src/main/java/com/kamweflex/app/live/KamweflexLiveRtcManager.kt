package com.kamweflex.app.live

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import kotlin.math.atan2
import kotlin.math.hypot
import androidx.core.content.ContextCompat
import com.google.firebase.firestore.DocumentChange
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.kamweflex.app.KamweflexLogger
import com.kamweflex.app.LiveKitTokenResult
import io.livekit.android.LiveKit
import io.livekit.android.RoomOptions
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.room.Room as LiveKitRoom
import io.livekit.android.room.track.CameraPosition
import io.livekit.android.room.track.LocalVideoTrack
import io.livekit.android.room.track.LocalVideoTrackOptions
import io.livekit.android.room.track.VideoPreset43
import io.livekit.android.room.track.Track as LiveKitTrack
import io.livekit.android.room.track.VideoTrack as LiveKitVideoTrack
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
import org.webrtc.AudioSource
import org.webrtc.AudioTrack
import org.webrtc.Camera1Enumerator
import org.webrtc.Camera2Enumerator
import org.webrtc.CameraEnumerator
import org.webrtc.CameraVideoCapturer
import org.webrtc.DataChannel
import org.webrtc.DefaultVideoDecoderFactory
import org.webrtc.DefaultVideoEncoderFactory
import org.webrtc.EglBase
import org.webrtc.ExternalAudioProcessingFactory
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.MediaStreamTrack
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.RtpReceiver
import org.webrtc.RtpTransceiver
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.SurfaceTextureHelper
import org.webrtc.VideoSource
import org.webrtc.VideoTrack
import org.webrtc.audio.JavaAudioDeviceModule
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * Pure native multi-party WebRTC engine (`org.webrtc.*`) for Kamweflex Live TV.
 *
 * Responsibilities:
 * - Host + every `on_stage` guest publish local audio & portrait video when enabled.
 * - Host + every `on_stage` guest receive each other's live video/audio streams.
 * - Audience viewers receive live video/audio streams from the host AND all on-stage guests.
 * - Coordinates SDP offers/answers & ICE candidates through Firestore `/liveBroadcasts/{id}/rtcSignals/{signalId}`.
 */
class KamweflexLiveRtcManager(
    context: Context,
    private val firestore: FirebaseFirestore,
    private val liveKitTokenFetcher: (suspend (broadcastId: String) -> LiveKitTokenResult)? = null,
    private val voiceEffectsProcessor: KamweflexLiveVoiceEffectsProcessor = KamweflexLiveVoiceEffectsProcessor()
) {
    private val appContext = context.applicationContext
    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val lkScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val lkMediaMutex = Mutex()

    private var eglBase: EglBase? = null
    private var factory: PeerConnectionFactory? = null
    private var p2pAudioProcessingFactory: ExternalAudioProcessingFactory? = null
    private var surfaceTextureHelper: SurfaceTextureHelper? = null
    private var cameraCapturer: CameraVideoCapturer? = null
    private var videoSource: VideoSource? = null
    private var localVideoTrackObj: VideoTrack? = null
    private var audioSource: AudioSource? = null
    private var localAudioTrackObj: AudioTrack? = null

    private var activeBroadcastId: String? = null
    private var activeUserId: String? = null
    private var activeIsPublisher: Boolean = false
    private var activeCameraEnabled: Boolean = false
    private var activeMicEnabled: Boolean = false
    private var activeUseFrontCamera: Boolean = true
    private var activeBroadcasterUids: Set<String> = emptySet()
    private var activeViewerUids: Set<String> = emptySet()
    private var capturerRunning: Boolean = false
    private var capturerFront: Boolean = true
    private var sessionEpoch: Long = 0L

    private var signalListener: ListenerRegistration? = null
    private var previousAudioMode: Int? = null
    private var previousSpeakerphone: Boolean? = null
    private var previousCommunicationDeviceId: Int? = null
    private var audioFocusRequest: AudioFocusRequest? = null

    private var lkConnectJob: Job? = null
    private var lkEventsJob: Job? = null
    private var lkMediaSyncJob: Job? = null
    private var lkActiveRoom: LiveKitRoom? = null
    private var lkModeActive: Boolean = false
    private var lkDeciding: Boolean = false
    private var lkCanPublish: Boolean = false
    private var lkAppliedFrontCamera: Boolean = true
    private var lkAppliedCameraEnabled: Boolean = false
    private var lkUpgradeAttempts: Int = 0
    private var lastLkUpgradeAttemptMs: Long = 0L
    // After LiveKit exhausts its built-in reconnect cycle, fetch a fresh token and
    // rejoin once before falling back to the existing P2P WebRTC path.
    private var lkTerminalReconnectAttempts: Int = 0

    private data class PeerEntry(
        val remoteUid: String,
        val pc: PeerConnection,
        val asPublisher: Boolean,
        var makingOffer: Boolean = false,
        var ignoreOffer: Boolean = false,
        var offerSent: Boolean = false,
        var remoteDescSet: Boolean = false,
        val pendingRemoteIce: MutableList<IceCandidate> = mutableListOf()
    )

    private val peers = ConcurrentHashMap<String, PeerEntry>()
    private val handledSignalIds = HashSet<String>()
    private val createdSignalIds = ConcurrentHashMap.newKeySet<String>()

    private val _eglContext = MutableStateFlow<EglBase.Context?>(null)
    val eglContext: StateFlow<EglBase.Context?> = _eglContext.asStateFlow()

    private val _localVideoTrack = MutableStateFlow<VideoTrack?>(null)
    val localVideoTrack: StateFlow<VideoTrack?> = _localVideoTrack.asStateFlow()

    private val _remoteVideoTracks = MutableStateFlow<Map<String, VideoTrack>>(emptyMap())
    val remoteVideoTracks: StateFlow<Map<String, VideoTrack>> = _remoteVideoTracks.asStateFlow()

    private val _liveKitRoom = MutableStateFlow<LiveKitRoom?>(null)
    val liveKitRoom: StateFlow<LiveKitRoom?> = _liveKitRoom.asStateFlow()

    private val _liveKitLocalVideoTrack = MutableStateFlow<LiveKitVideoTrack?>(null)
    val liveKitLocalVideoTrack: StateFlow<LiveKitVideoTrack?> = _liveKitLocalVideoTrack.asStateFlow()

    private val _liveKitRemoteVideoTracks = MutableStateFlow<Map<String, LiveKitVideoTrack>>(emptyMap())
    val liveKitRemoteVideoTracks: StateFlow<Map<String, LiveKitVideoTrack>> = _liveKitRemoteVideoTracks.asStateFlow()

    private val _liveKitModeActive = MutableStateFlow(false)
    val liveKitModeActive: StateFlow<Boolean> = _liveKitModeActive.asStateFlow()

    private val _peerConnectionState = MutableStateFlow("idle")
    val peerConnectionState: StateFlow<String> = _peerConnectionState.asStateFlow()

    private val iceServers = listOf(
        PeerConnection.IceServer.builder("stun:stun.l.google.com:19302").createIceServer(),
        PeerConnection.IceServer.builder("stun:stun1.l.google.com:19302").createIceServer(),
        PeerConnection.IceServer.builder("stun:stun2.l.google.com:19302").createIceServer(),
        PeerConnection.IceServer.builder("stun:stun3.l.google.com:19302").createIceServer()
    )

    fun syncSession(
        broadcastId: String?,
        currentUid: String?,
        isPublisher: Boolean,
        cameraEnabled: Boolean,
        micEnabled: Boolean,
        useFrontCamera: Boolean,
        broadcasterUids: Set<String>,
        viewerUids: Set<String>
    ) {
        executor.execute {
            runCatching {
                val cleanBroadcastId = broadcastId?.trim()?.takeIf { it.isNotEmpty() }
                val cleanUid = currentUid?.trim()?.takeIf { it.isNotEmpty() }
                if (cleanBroadcastId == null || cleanUid == null) {
                    teardownInternal()
                    return@execute
                }

                val sessionChanged = activeBroadcastId != cleanBroadcastId || activeUserId != cleanUid
                val roleChanged = activeIsPublisher != isPublisher

                if (sessionChanged) {
                    teardownInternal()
                    activeBroadcastId = cleanBroadcastId
                    activeUserId = cleanUid
                    sessionEpoch = System.currentTimeMillis()
                    activeIsPublisher = isPublisher
                    activeCameraEnabled = cameraEnabled && isPublisher
                    activeMicEnabled = micEnabled && isPublisher
                    activeUseFrontCamera = useFrontCamera
                    activeBroadcasterUids = broadcasterUids.filter { it.isNotBlank() && it != cleanUid }.toSet()
                    activeViewerUids = viewerUids.filter { it.isNotBlank() && it != cleanUid && it !in activeBroadcasterUids }.toSet()

                    configureAudioRouting(true)

                    if (liveKitTokenFetcher != null) {
                        lkDeciding = true
                        _peerConnectionState.value = "connecting"
                        startLiveKitConnectAsync(cleanBroadcastId, cleanUid, sessionEpoch)
                        return@execute
                    } else {
                        startP2PSessionOnExecutor(cleanBroadcastId, cleanUid)
                        return@execute
                    }
                }

                activeCameraEnabled = cameraEnabled && isPublisher
                activeMicEnabled = micEnabled && isPublisher
                activeUseFrontCamera = useFrontCamera
                activeBroadcasterUids = broadcasterUids.filter { it.isNotBlank() && it != cleanUid }.toSet()
                activeViewerUids = viewerUids.filter { it.isNotBlank() && it != cleanUid && it !in activeBroadcasterUids }.toSet()

                if (lkDeciding) {
                    if (roleChanged) activeIsPublisher = isPublisher
                    return@execute
                }

                if (lkModeActive) {
                    if (roleChanged) {
                        activeIsPublisher = isPublisher
                        if (!isPublisher) {
                            lkUpgradeAttempts = 0
                            lastLkUpgradeAttemptMs = 0L
                        }
                    }
                    val nowMs = System.currentTimeMillis()
                    if (activeIsPublisher && !lkCanPublish && liveKitTokenFetcher != null &&
                        lkUpgradeAttempts < 4 && (nowMs - lastLkUpgradeAttemptMs) >= 1600L
                    ) {
                        lkUpgradeAttempts += 1
                        lastLkUpgradeAttemptMs = nowMs
                        teardownLiveKitOnly()
                        lkDeciding = true
                        _peerConnectionState.value = "connecting"
                        startLiveKitConnectAsync(cleanBroadcastId, cleanUid, sessionEpoch)
                        return@execute
                    }
                    scheduleLiveKitMediaSync()
                    return@execute
                }

                if (roleChanged) {
                    clearAllPeers()
                    activeIsPublisher = isPublisher
                    if (isPublisher) {
                        ensurePublisherTracks()
                    } else {
                        releasePublisherCapturerOnly()
                        releasePublisherTracks()
                    }
                }

                if (isPublisher) {
                    updateLocalPublisherMedia(
                        wantCamera = activeCameraEnabled,
                        wantMic = activeMicEnabled,
                        wantFront = activeUseFrontCamera
                    )
                }

                reconcilePeers(cleanBroadcastId, cleanUid)
            }.onFailure { err ->
                KamweflexLogger.warn("LiveRtc syncSession failed", err)
            }
        }
    }

    private fun startP2PSessionOnExecutor(broadcastId: String, uid: String) {
        if (activeBroadcastId != broadcastId || activeUserId != uid || lkModeActive) return
        ensureFactoryInitialized()
        attachSignalListener(broadcastId, uid)
        if (activeIsPublisher) {
            ensurePublisherTracks()
            updateLocalPublisherMedia(
                wantCamera = activeCameraEnabled,
                wantMic = activeMicEnabled,
                wantFront = activeUseFrontCamera
            )
        }
        reconcilePeers(broadcastId, uid)
    }

    private fun startLiveKitConnectAsync(
        broadcastId: String,
        uid: String,
        epoch: Long
    ) {
        val fetcher = liveKitTokenFetcher ?: return
        lkConnectJob?.cancel()
        lkConnectJob = lkScope.launch {
            var tokenRes = runCatching { fetcher(broadcastId) }.getOrNull()
            // Retry briefly if guest status promotion to on_stage hasn't replicated to Worker token mint yet
            val retryDelays = longArrayOf(500L, 900L, 1300L)
            for (waitMs in retryDelays) {
                if (tokenRes == null || !tokenRes.enabled || !activeIsPublisher || tokenRes.canPublish) break
                kotlinx.coroutines.delay(waitMs)
                if (sessionEpoch != epoch || activeBroadcastId != broadcastId || activeUserId != uid) break
                val retried = runCatching { fetcher(broadcastId) }.getOrNull()
                if (retried != null) tokenRes = retried
            }
            if (sessionEpoch != epoch || activeBroadcastId != broadcastId || activeUserId != uid) {
                return@launch
            }
            if (tokenRes == null || !tokenRes.enabled || tokenRes.url.isBlank() || tokenRes.token.isBlank()) {
                executor.execute {
                    if (sessionEpoch == epoch && activeBroadcastId == broadcastId && activeUserId == uid) {
                        lkDeciding = false
                        lkModeActive = false
                        _liveKitModeActive.value = false
                        startP2PSessionOnExecutor(broadcastId, uid)
                    }
                }
                return@launch
            }

            var createdRoom: LiveKitRoom? = null
            val connected = runCatching {
                val initFacingFront = activeUseFrontCamera
                val widestCameraId = selectWidestCamera2DeviceId(initFacingFront)
                val room = LiveKit.create(
                    appContext = appContext,
                    options = RoomOptions(
                        adaptiveStream = true,
                        dynacast = true,
                        videoTrackCaptureDefaults = LocalVideoTrackOptions(
                            deviceId = widestCameraId,
                            position = if (initFacingFront) CameraPosition.FRONT else CameraPosition.BACK,
                            // Capture the camera's wider 4:3 sensor field and avoid LiveKit's
                            // default center-crop into 16:9, which makes faces look too close.
                            captureParams = VideoPreset43.H720.capture.copy(
                                adaptOutputToDimensions = false
                            )
                        )
                    )
                )
                // Attach capture-side DSP before publishing the microphone.
                room.audioProcessingController.capturePostProcessor = voiceEffectsProcessor
                room.audioProcessorIsEnabled = true
                createdRoom = room
                lkActiveRoom = room
                _liveKitRoom.value = room
                lkEventsJob?.cancel()
                lkEventsJob = lkScope.launch {
                    room.events.collect { event ->
                        if (sessionEpoch != epoch || lkActiveRoom !== room) return@collect
                        when (event) {
                            is RoomEvent.TrackSubscribed -> {
                                val track = event.track
                                val identity = event.participant.identity?.value?.trim().orEmpty()
                                if (track is LiveKitVideoTrack && identity.isNotBlank()) {
                                    val next = _liveKitRemoteVideoTracks.value.toMutableMap()
                                    next[identity] = track
                                    _liveKitRemoteVideoTracks.value = next
                                }
                            }
                            is RoomEvent.TrackUnsubscribed -> {
                                val track = event.track
                                val identity = event.participant.identity?.value?.trim().orEmpty()
                                if (track is LiveKitVideoTrack && identity.isNotBlank()) {
                                    val next = _liveKitRemoteVideoTracks.value.toMutableMap()
                                    next.remove(identity)
                                    _liveKitRemoteVideoTracks.value = next
                                }
                            }
                            is RoomEvent.ParticipantDisconnected -> {
                                val identity = event.participant.identity?.value?.trim().orEmpty()
                                if (identity.isNotBlank()) {
                                    val next = _liveKitRemoteVideoTracks.value.toMutableMap()
                                    next.remove(identity)
                                    _liveKitRemoteVideoTracks.value = next
                                }
                            }
                            is RoomEvent.TrackPublished -> {
                                if (event.participant.identity == room.localParticipant.identity) {
                                    val track = event.publication.track
                                    if (track is LiveKitVideoTrack) {
                                        _liveKitLocalVideoTrack.value = track
                                    }
                                }
                            }
                            is RoomEvent.TrackUnpublished -> {
                                if (event.participant.identity == room.localParticipant.identity &&
                                    (event.publication.track is LiveKitVideoTrack ||
                                        event.publication.kind == LiveKitTrack.Kind.VIDEO)
                                ) {
                                    _liveKitLocalVideoTrack.value = null
                                }
                            }
                            is RoomEvent.TrackUnmuted -> {
                                val pubTrack = event.publication.track
                                val identity = event.participant.identity?.value?.trim().orEmpty()
                                if (pubTrack is LiveKitVideoTrack && identity.isNotBlank() && event.participant.identity != room.localParticipant.identity) {
                                    val next = _liveKitRemoteVideoTracks.value.toMutableMap()
                                    next[identity] = pubTrack
                                    _liveKitRemoteVideoTracks.value = next
                                }
                            }
                            is RoomEvent.TrackMuted -> {
                                if (event.participant.identity != room.localParticipant.identity &&
                                    event.publication.kind == LiveKitTrack.Kind.VIDEO
                                ) {
                                    val identity = event.participant.identity?.value?.trim().orEmpty()
                                    if (identity.isNotBlank()) {
                                        val next = _liveKitRemoteVideoTracks.value.toMutableMap()
                                        next.remove(identity)
                                        _liveKitRemoteVideoTracks.value = next
                                    }
                                }
                            }
                            is RoomEvent.Reconnecting -> {
                                _peerConnectionState.value = "reconnecting"
                            }
                            is RoomEvent.Reconnected -> {
                                lkTerminalReconnectAttempts = 0
                                _peerConnectionState.value = "connected"
                            }
                            is RoomEvent.Disconnected -> {
                                if (lkActiveRoom === room && !lkDeciding) {
                                    val nextAttempt = lkTerminalReconnectAttempts + 1
                                    _peerConnectionState.value = if (nextAttempt <= 1) "reconnecting" else "waiting"
                                    lkDeciding = true
                                    lkTerminalReconnectAttempts = nextAttempt
                                    if (nextAttempt <= 1) {
                                        // The SDK already attempted its own recovery. Rejoin
                                        // with a fresh token after a short backoff; this also
                                        // recovers after Wi-Fi/mobile-network handover.
                                        lkScope.launch {
                                            kotlinx.coroutines.delay(900L)
                                            executor.execute {
                                                if (sessionEpoch == epoch &&
                                                    activeBroadcastId == broadcastId &&
                                                    activeUserId == uid &&
                                                    lkActiveRoom === room
                                                ) {
                                                    teardownLiveKitOnly()
                                                    lkTerminalReconnectAttempts = nextAttempt
                                                    lkDeciding = true
                                                    _peerConnectionState.value = "reconnecting"
                                                    startLiveKitConnectAsync(broadcastId, uid, epoch)
                                                }
                                            }
                                        }
                                    } else {
                                        // Do not loop forever on a dead connection. Fall back
                                        // to the already-supported P2P WebRTC transport.
                                        executor.execute {
                                            if (sessionEpoch == epoch &&
                                                activeBroadcastId == broadcastId &&
                                                activeUserId == uid &&
                                                lkActiveRoom === room
                                            ) {
                                                teardownLiveKitOnly()
                                                lkTerminalReconnectAttempts = 0
                                                startP2PSessionOnExecutor(broadcastId, uid)
                                            }
                                        }
                                    }
                                }
                            }
                            else -> Unit
                        }
                    }
                }

                room.connect(tokenRes.url, tokenRes.token)
                true
            }.onFailure { err ->
                KamweflexLogger.warn("LiveKit room connect failed, using P2P WebRTC fallback", err)
            }.getOrDefault(false)

            if (!connected || sessionEpoch != epoch || activeBroadcastId != broadcastId || activeUserId != uid) {
                if (lkActiveRoom === createdRoom) {
                    lkActiveRoom = null
                    _liveKitRoom.value = null
                }
                runCatching { createdRoom?.disconnect() }
                runCatching { createdRoom?.release() }
                if (!connected && sessionEpoch == epoch && activeBroadcastId == broadcastId && activeUserId == uid) {
                    executor.execute {
                        if (sessionEpoch == epoch && activeBroadcastId == broadcastId && activeUserId == uid) {
                            lkDeciding = false
                            lkModeActive = false
                            _liveKitModeActive.value = false
                            startP2PSessionOnExecutor(broadcastId, uid)
                        }
                    }
                }
                return@launch
            }

            val room = createdRoom ?: return@launch
            val existingRemote = HashMap<String, LiveKitVideoTrack>()
            room.remoteParticipants.values.forEach { participant ->
                val identity = participant.identity?.value?.trim().orEmpty()
                if (identity.isNotBlank()) {
                    val vTrack = (participant.getTrackPublication(LiveKitTrack.Source.CAMERA)?.track as? LiveKitVideoTrack)
                        ?: participant.videoTrackPublications.firstOrNull { (pub, trk) -> !pub.muted && trk is LiveKitVideoTrack }?.second as? LiveKitVideoTrack
                    if (vTrack != null) {
                        existingRemote[identity] = vTrack
                    }
                }
            }

            executor.execute {
                if (sessionEpoch != epoch || activeBroadcastId != broadcastId || activeUserId != uid) {
                    if (lkActiveRoom === room) {
                        lkActiveRoom = null
                        _liveKitRoom.value = null
                    }
                    runCatching { room.disconnect() }
                    runCatching { room.release() }
                    return@execute
                }
                lkDeciding = false
                lkTerminalReconnectAttempts = 0
                lkModeActive = true
                _liveKitModeActive.value = true
                lkCanPublish = tokenRes.canPublish
                if (lkCanPublish) {
                    lkUpgradeAttempts = 0
                }
                lkActiveRoom = room
                lkAppliedFrontCamera = activeUseFrontCamera
                lkAppliedCameraEnabled = false
                _liveKitRoom.value = room
                _liveKitRemoteVideoTracks.value = existingRemote
                _peerConnectionState.value = "connected"
                scheduleLiveKitMediaSync()
            }
        }
    }

    private fun scheduleLiveKitMediaSync() {
        val room = lkActiveRoom ?: return
        val epoch = sessionEpoch
        val wantPublish = activeIsPublisher && lkCanPublish
        val wantCam = wantPublish && activeCameraEnabled && hasCameraPermission()
        val wantMic = wantPublish && activeMicEnabled && hasAudioPermission()
        val wantFront = activeUseFrontCamera

        lkMediaSyncJob?.cancel()
        lkMediaSyncJob = lkScope.launch {
            lkMediaMutex.withLock {
                if (sessionEpoch != epoch || lkActiveRoom !== room) return@withLock
                runCatching {
                    room.localParticipant.setMicrophoneEnabled(wantMic)
                }.onFailure { err ->
                    KamweflexLogger.warn("LiveKit setMicrophoneEnabled($wantMic) notice", err)
                }

                runCatching {
                    val wasEnabled = lkAppliedCameraEnabled
                    room.localParticipant.setCameraEnabled(wantCam)
                    lkAppliedCameraEnabled = wantCam
                    val localCamTrack = room.localParticipant
                        .getTrackPublication(LiveKitTrack.Source.CAMERA)
                        ?.track as? LocalVideoTrack
                    if (wantCam) {
                        _liveKitLocalVideoTrack.value = localCamTrack
                        if (localCamTrack != null && (wasEnabled && lkAppliedFrontCamera != wantFront || !wasEnabled && !wantFront)) {
                            localCamTrack.switchCamera(
                                deviceId = selectWidestCamera2DeviceId(wantFront),
                                position = if (wantFront) CameraPosition.FRONT else CameraPosition.BACK
                            )
                        }
                        lkAppliedFrontCamera = wantFront
                    } else {
                        _liveKitLocalVideoTrack.value = null
                    }
                }.onFailure { err ->
                    KamweflexLogger.warn("LiveKit setCameraEnabled($wantCam) notice", err)
                }
            }
        }
    }

    private fun teardownLiveKitOnly() {
        lkConnectJob?.cancel()
        lkConnectJob = null
        lkEventsJob?.cancel()
        lkEventsJob = null
        lkMediaSyncJob?.cancel()
        lkMediaSyncJob = null
        lkDeciding = false
        lkModeActive = false
        _liveKitModeActive.value = false
        lkCanPublish = false
        lkAppliedCameraEnabled = false
        _liveKitLocalVideoTrack.value = null
        _liveKitRemoteVideoTracks.value = emptyMap()
        _liveKitRoom.value = null
        val room = lkActiveRoom
        lkActiveRoom = null
        if (room != null) {
            runCatching { room.disconnect() }
            runCatching { room.release() }
        }
    }

    /** Update ambience and real-time pitch correction without rebuilding the live room. */
    fun setVoiceEffects(
        reverbMix: Float,
        delayMix: Float,
        delayTimeMs: Int = 220,
        autoTuneEnabled: Boolean = false,
        autoTuneStrength: Float = 0.85f,
        autoTuneRoot: Int = 0,
        autoTuneMajor: Boolean = true,
        retuneSpeed: Float = 0.72f,
        pitchShiftSemitones: Float = 0f
    ) {
        voiceEffectsProcessor.updateSettings(
            reverb = reverbMix,
            delay = delayMix,
            delayMs = delayTimeMs,
            tuneEnabled = autoTuneEnabled,
            tuneStrength = autoTuneStrength,
            rootNote = autoTuneRoot,
            majorScale = autoTuneMajor,
            retune = retuneSpeed,
            pitchShiftSemitones = pitchShiftSemitones
        )
        executor.execute {
            lkActiveRoom?.let { room ->
                runCatching {
                    room.audioProcessingController.capturePostProcessor = voiceEffectsProcessor
                    room.audioProcessingController.bypassCapturePostProcessing = false
                    room.audioProcessorIsEnabled = true
                }.onFailure { KamweflexLogger.warn("Live voice effects update notice", it) }
            }
        }
    }

    /** Stop publishing host/guest media while the app is backgrounded, without leaving the live room. */
    fun onAppBackgrounded() {
        executor.execute {
            if (!activeIsPublisher) return@execute
            val epoch = sessionEpoch
            if (lkModeActive) {
                val room = lkActiveRoom ?: return@execute
                lkMediaSyncJob?.cancel()
                lkMediaSyncJob = lkScope.launch {
                    lkMediaMutex.withLock {
                        if (sessionEpoch != epoch || lkActiveRoom !== room) return@withLock
                        runCatching { room.localParticipant.setMicrophoneEnabled(false) }
                            .onFailure { KamweflexLogger.warn("LiveKit background microphone pause notice", it) }
                        runCatching { room.localParticipant.setCameraEnabled(false) }
                            .onFailure { KamweflexLogger.warn("LiveKit background camera pause notice", it) }
                        lkAppliedCameraEnabled = false
                        _liveKitLocalVideoTrack.value = null
                    }
                }
                return@execute
            }

            // Disable both outgoing tracks immediately, then stop camera capture to release
            // the device camera while preserving the peer connection and live-room session.
            runCatching { localAudioTrackObj?.setEnabled(false) }
                .onFailure { KamweflexLogger.warn("WebRTC background microphone pause notice", it) }
            runCatching { localVideoTrackObj?.setEnabled(false) }
                .onFailure { KamweflexLogger.warn("WebRTC background video pause notice", it) }
            if (capturerRunning) {
                runCatching { cameraCapturer?.stopCapture() }
                    .onFailure { KamweflexLogger.warn("WebRTC background camera stop notice", it) }
                capturerRunning = false
            }
        }
    }

    /** Reacquire camera resources when Android returns the app to the foreground. */
    fun onAppForegrounded() {
        executor.execute {
            val broadcastId = activeBroadcastId ?: return@execute
            val uid = activeUserId ?: return@execute
            if (!activeIsPublisher) return@execute

            if (lkModeActive) {
                val room = lkActiveRoom ?: return@execute
                val epoch = sessionEpoch
                lkMediaSyncJob?.cancel()
                lkMediaSyncJob = lkScope.launch {
                    lkMediaMutex.withLock {
                        if (sessionEpoch != epoch || lkActiveRoom !== room) return@withLock
                        // Force a fresh camera capture; setCameraEnabled(true) alone may be a no-op
                        // if Android interrupted the existing capturer while the app was backgrounded.
                        runCatching { room.localParticipant.setCameraEnabled(false) }
                            .onFailure { KamweflexLogger.warn("LiveKit foreground camera release notice", it) }
                        lkAppliedCameraEnabled = false
                        _liveKitLocalVideoTrack.value = null
                        val wantCam = activeCameraEnabled && hasCameraPermission() && lkCanPublish
                        if (wantCam && sessionEpoch == epoch && lkActiveRoom === room) {
                            runCatching {
                                room.localParticipant.setCameraEnabled(true)
                                val track = room.localParticipant
                                    .getTrackPublication(LiveKitTrack.Source.CAMERA)
                                    ?.track as? LocalVideoTrack
                                _liveKitLocalVideoTrack.value = track
                                lkAppliedCameraEnabled = true
                                if (track != null && !activeUseFrontCamera) {
                                    track.switchCamera(
                                        deviceId = selectWidestCamera2DeviceId(false),
                                        position = CameraPosition.BACK
                                    )
                                }
                                lkAppliedFrontCamera = activeUseFrontCamera
                            }.onFailure { err ->
                                KamweflexLogger.warn("LiveKit foreground camera restart failed", err)
                                mainHandler.post {
                                    _peerConnectionState.value = "camera-retry-needed"
                                }
                            }
                        }
                        runCatching {
                            room.localParticipant.setMicrophoneEnabled(activeMicEnabled && hasAudioPermission() && lkCanPublish)
                        }.onFailure { KamweflexLogger.warn("LiveKit foreground microphone sync notice", it) }
                    }
                }
                return@execute
            }

            if (activeBroadcastId != broadcastId || activeUserId != uid) return@execute
            // Recreate the capturer instead of trusting a CameraX/WebRTC capturer that may have
            // been stopped by Android while another app was in the foreground.
            releasePublisherCapturerOnly()
            updateLocalPublisherMedia(
                wantCamera = activeCameraEnabled,
                wantMic = activeMicEnabled,
                wantFront = activeUseFrontCamera
            )
            reconcilePeers(broadcastId, uid)
        }
    }

    fun leaveSession() {
        executor.execute {
            runCatching { teardownInternal() }
        }
    }

    private fun ensureFactoryInitialized() {
        if (factory != null && eglBase != null) return
        PeerConnectionFactory.initialize(
            PeerConnectionFactory.InitializationOptions.builder(appContext)
                .setEnableInternalTracer(false)
                .createInitializationOptions()
        )
        val createdEgl = EglBase.create()
        eglBase = createdEgl
        _eglContext.value = createdEgl.eglBaseContext

        val audioModule = JavaAudioDeviceModule.builder(appContext)
            .setUseHardwareAcousticEchoCanceler(true)
            .setUseHardwareNoiseSuppressor(true)
            .createAudioDeviceModule()

        // P2P fallback must process the captured microphone before WebRTC encodes it.
        // This keeps the fallback behavior aligned with the LiveKit capture chain.
        // This adapter feeds the same DSP instance used by the LiveKit capture processor.
        val externalAudioProcessing = ExternalAudioProcessingFactory().apply {
            setCapturePostProcessing(object : ExternalAudioProcessingFactory.AudioProcessing {
                override fun initialize(sampleRateHz: Int, numChannels: Int) {
                    voiceEffectsProcessor.initializeAudioProcessing(sampleRateHz, numChannels)
                }

                override fun reset(newRate: Int) {
                    voiceEffectsProcessor.resetAudioProcessing(newRate)
                }

                override fun process(numBands: Int, numFrames: Int, buffer: java.nio.ByteBuffer) {
                    voiceEffectsProcessor.processAudio(numBands, numFrames, buffer)
                }
            })
        }
        p2pAudioProcessingFactory = externalAudioProcessing

        val encoderFactory = DefaultVideoEncoderFactory(
            createdEgl.eglBaseContext,
            true,
            true
        )
        val decoderFactory = DefaultVideoDecoderFactory(createdEgl.eglBaseContext)

        factory = PeerConnectionFactory.builder()
            .setAudioDeviceModule(audioModule)
            .setAudioProcessingFactory(externalAudioProcessing)
            .setVideoEncoderFactory(encoderFactory)
            .setVideoDecoderFactory(decoderFactory)
            .createPeerConnectionFactory()

        audioModule.release()
    }

    private fun hasCameraPermission(): Boolean {
        return ContextCompat.checkSelfPermission(appContext, Manifest.permission.CAMERA) ==
            PackageManager.PERMISSION_GRANTED
    }

    private fun hasAudioPermission(): Boolean {
        return ContextCompat.checkSelfPermission(appContext, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
    }

    private fun ensurePublisherTracks() {
        val pcFactory = factory ?: return
        if (videoSource == null) {
            videoSource = pcFactory.createVideoSource(false)
        }
        if (localVideoTrackObj == null && videoSource != null) {
            val uid = activeUserId ?: "local"
            val track = pcFactory.createVideoTrack("kf_v_$uid", videoSource)
            track.setEnabled(false)
            localVideoTrackObj = track
            _localVideoTrack.value = track
        }
        if (audioSource == null) {
            val audioConstraints = MediaConstraints().apply {
                mandatory.add(MediaConstraints.KeyValuePair("googEchoCancellation", "true"))
                mandatory.add(MediaConstraints.KeyValuePair("googAutoGainControl", "true"))
                mandatory.add(MediaConstraints.KeyValuePair("googNoiseSuppression", "true"))
                mandatory.add(MediaConstraints.KeyValuePair("googHighpassFilter", "true"))
            }
            audioSource = pcFactory.createAudioSource(audioConstraints)
        }
        if (localAudioTrackObj == null && audioSource != null) {
            val uid = activeUserId ?: "local"
            val track = pcFactory.createAudioTrack("kf_a_$uid", audioSource)
            track.setEnabled(false)
            localAudioTrackObj = track
        }
    }

    private fun updateLocalPublisherMedia(
        wantCamera: Boolean,
        wantMic: Boolean,
        wantFront: Boolean
    ) {
        val micPerm = hasAudioPermission()
        localAudioTrackObj?.setEnabled(wantMic && micPerm)

        val camPerm = hasCameraPermission()
        val shouldCapture = wantCamera && camPerm
        localVideoTrackObj?.setEnabled(shouldCapture)

        if (shouldCapture) {
            if (!capturerRunning || capturerFront != wantFront) {
                startCameraCapturer(wantFront)
            }
        } else {
            releasePublisherCapturerOnly()
        }
    }

    private fun camera2IdFromEnumeratorName(name: String): String? {
        // Camera2Enumerator commonly returns a bare ID; Camera1Enumerator may
        // include descriptive text after the ID. Accept both naming formats.
        return Regex("(?:Camera\\s+)?(\\d+)", RegexOption.IGNORE_CASE)
            .find(name.trim())
            ?.groupValues
            ?.getOrNull(1)
    }

    private fun selectWidestCamera2DeviceId(preferFront: Boolean): String? {
        return runCatching {
            val camMgr = appContext.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
                ?: return@runCatching null
            val desiredFacing = if (preferFront) {
                CameraCharacteristics.LENS_FACING_FRONT
            } else {
                CameraCharacteristics.LENS_FACING_BACK
            }

            // Follow Android's documented primary-camera ordering instead of ranking
            // every rear module by megapixels. Auxiliary telephoto/IR/mono modules can
            // have larger advertised arrays than the normal colour camera.
            data class Candidate(val id: String, val colorFilter: Int?, val logical: Boolean)
            val candidates = camMgr.cameraIdList.mapNotNull { id ->
                runCatching {
                    val chars = camMgr.getCameraCharacteristics(id)
                    if (chars.get(CameraCharacteristics.LENS_FACING) != desiredFacing) {
                        return@mapNotNull null
                    }
                    val capabilities = chars.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES)
                    Candidate(
                        id = id,
                        colorFilter = chars.get(CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT),
                        logical = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
                            capabilities?.contains(
                                CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_LOGICAL_MULTI_CAMERA
                            ) == true
                    )
                }.getOrNull()
            }
            if (candidates.isEmpty()) return@runCatching null
            if (preferFront) return@runCatching candidates.first().id

            fun Candidate.isExplicitlyMonochrome(): Boolean {
                return colorFilter == CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT_MONO ||
                    (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                        colorFilter == CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT_NIR)
            }

            // Prefer a logical multi-camera device when exposed: Android routes it
            // through the OEM's camera-fusion pipeline and chooses the appropriate
            // physical lens. Never force one of its physical auxiliary children.
            val logicalPrimary = candidates.firstOrNull {
                it.logical && !it.isExplicitlyMonochrome()
            }
            val selected = logicalPrimary ?: candidates.firstOrNull {
                !it.isExplicitlyMonochrome()
            }

            // A null deviceId is intentional when every exposed rear sensor is
            // explicitly MONO/NIR. LiveKit/CameraX then use the platform default
            // rear camera instead of us forcing a monochrome/IR auxiliary module.
            selected?.id
        }.getOrNull()
    }

    private fun selectWidestCameraDevice(
        enumerator: CameraEnumerator,
        preferFront: Boolean
    ): String? {
        val candidates = enumerator.deviceNames.filter { name ->
            if (preferFront) enumerator.isFrontFacing(name) else enumerator.isBackFacing(name)
        }
        if (candidates.isEmpty()) return enumerator.deviceNames.firstOrNull()

        val preferredCam2Id = selectWidestCamera2DeviceId(preferFront)
        val preferredName = preferredCam2Id?.let { cameraId ->
            candidates.firstOrNull { camera2IdFromEnumeratorName(it) == cameraId }
        }
        if (preferredName != null) return preferredName

        // Match mainstream Android camera behaviour: use the first rear-facing
        // device reported by the platform when a specific safe ID is unavailable.
        // Do not fall back to field-of-view/megapixel ranking, which can select an
        // auxiliary monochrome or IR module on rugged multi-camera phones.
        return candidates.first()
    }

    private fun selectWide43CaptureSize(
        enumerator: CameraEnumerator,
        deviceName: String
    ): Pair<Int, Int> {
        val formats = runCatching { enumerator.getSupportedFormats(deviceName) }.getOrNull().orEmpty()
        // Android Camera2 lists landscape sensor sizes (e.g., 960x720, 1280x960) and automatically
        // delivers upright portrait frames using sensor orientation metadata. Choosing a native 4:3
        // sensor format prevents driver center-cropping from 16:9 or zooming into the face.
        val fourByThree = formats.filter { fmt ->
            fmt.width >= 640 && fmt.height >= 480 &&
                kotlin.math.abs((fmt.width.toDouble() / fmt.height.toDouble()) - (4.0 / 3.0)) < 0.08
        }
        val chosen = fourByThree
            .sortedBy { kotlin.math.abs(it.width - 960) + kotlin.math.abs(it.height - 720) }
            .firstOrNull()
        return if (chosen != null) Pair(chosen.width, chosen.height) else Pair(960, 720)
    }

    private fun startCameraCapturer(preferFront: Boolean) {
        val egl = eglBase ?: return
        val vSource = videoSource ?: return
        releasePublisherCapturerOnly()

        val enumerator: CameraEnumerator = if (Camera2Enumerator.isSupported(appContext)) {
            Camera2Enumerator(appContext)
        } else {
            Camera1Enumerator(true)
        }
        val chosenDevice = selectWidestCameraDevice(enumerator, preferFront)
        if (chosenDevice == null) {
            KamweflexLogger.warn("No camera device available for WebRTC live capture", null)
            return
        }

        val capturer = enumerator.createCapturer(chosenDevice, null) ?: return
        val texHelper = SurfaceTextureHelper.create("KamweflexRtcCapture", egl.eglBaseContext)
        surfaceTextureHelper = texHelper
        cameraCapturer = capturer
        capturer.initialize(texHelper, appContext, vSource.capturerObserver)
        val (capW, capH) = selectWide43CaptureSize(enumerator, chosenDevice)
        capturer.startCapture(capW, capH, 24)
        capturerRunning = true
        capturerFront = enumerator.isFrontFacing(chosenDevice)
    }

    private fun releasePublisherCapturerOnly() {
        capturerRunning = false
        runCatching { cameraCapturer?.stopCapture() }
        runCatching { cameraCapturer?.dispose() }
        cameraCapturer = null
        runCatching { surfaceTextureHelper?.dispose() }
        surfaceTextureHelper = null
    }

    private fun releasePublisherTracks() {
        _localVideoTrack.value = null
        runCatching { localVideoTrackObj?.setEnabled(false) }
        runCatching { localVideoTrackObj?.dispose() }
        localVideoTrackObj = null
        runCatching { videoSource?.dispose() }
        videoSource = null
        runCatching { localAudioTrackObj?.setEnabled(false) }
        runCatching { localAudioTrackObj?.dispose() }
        localAudioTrackObj = null
        runCatching { audioSource?.dispose() }
        audioSource = null
    }

    private fun reconcilePeers(broadcastId: String, myUid: String) {
        val targetUids = if (activeIsPublisher) {
            activeBroadcasterUids + activeViewerUids
        } else {
            activeBroadcasterUids
        }

        // Remove stale peer connections
        val toRemove = peers.keys.filter { it !in targetUids }
        toRemove.forEach { uid ->
            removePeer(uid)
        }

        // Create missing peer connections and initiate offers where we are the deterministic initiator
        targetUids.forEach { remoteUid ->
            val existing = peers[remoteUid]
            val entry = if (existing != null && existing.asPublisher == activeIsPublisher) {
                existing
            } else {
                if (existing != null) removePeer(remoteUid)
                createPeer(broadcastId, myUid, remoteUid) ?: return@forEach
            }
            if (!entry.offerSent && shouldInitiateOffer(myUid, remoteUid)) {
                entry.offerSent = true
                createAndSendOffer(broadcastId, myUid, entry)
            }
        }

        updateAggregateConnectionState()
    }

    private fun shouldInitiateOffer(myUid: String, remoteUid: String): Boolean {
        val remoteIsBroadcaster = remoteUid in activeBroadcasterUids
        val remoteIsViewerOnly = !remoteIsBroadcaster
        return when {
            // Audience viewer always initiates RECV_ONLY offer to each broadcaster for fastest join
            !activeIsPublisher && remoteIsBroadcaster -> true
            // Broadcaster waits for viewer offer, unless two broadcasters connect: larger UID initiates
            activeIsPublisher && remoteIsBroadcaster -> myUid > remoteUid
            // Broadcaster waits for viewer to initiate
            activeIsPublisher && remoteIsViewerOnly -> false
            else -> false
        }
    }

    private fun isPolitePeer(myUid: String, remoteUid: String): Boolean {
        return myUid < remoteUid
    }

    private fun createPeer(
        broadcastId: String,
        myUid: String,
        remoteUid: String
    ): PeerEntry? {
        val pcFactory = factory ?: return null
        val rtcConfig = PeerConnection.RTCConfiguration(iceServers).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY
            bundlePolicy = PeerConnection.BundlePolicy.MAXBUNDLE
            rtcpMuxPolicy = PeerConnection.RtcpMuxPolicy.REQUIRE
        }

        var entryRef: PeerEntry? = null
        val observer = object : PeerConnection.Observer {
            override fun onSignalingChange(state: PeerConnection.SignalingState?) {}

            override fun onIceConnectionChange(state: PeerConnection.IceConnectionState?) {
                executor.execute {
                    if (state == PeerConnection.IceConnectionState.FAILED) {
                        val current = entryRef ?: return@execute
                        if (shouldInitiateOffer(myUid, remoteUid)) {
                            current.offerSent = true
                            createAndSendOffer(broadcastId, myUid, current, iceRestart = true)
                        }
                    }
                    updateAggregateConnectionState()
                }
            }

            override fun onConnectionChange(newState: PeerConnection.PeerConnectionState?) {
                executor.execute {
                    updateAggregateConnectionState()
                }
            }

            override fun onIceConnectionReceivingChange(receiving: Boolean) {}

            override fun onIceGatheringChange(state: PeerConnection.IceGatheringState?) {}

            override fun onIceCandidate(candidate: IceCandidate?) {
                candidate ?: return
                executor.execute {
                    sendSignal(
                        broadcastId = broadcastId,
                        fromUid = myUid,
                        toUid = remoteUid,
                        kind = "ice",
                        candidate = candidate
                    )
                }
            }

            override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) {}

            override fun onAddStream(stream: MediaStream?) {
                stream?.audioTracks?.forEach { audioTrack ->
                    runCatching { audioTrack.setEnabled(true) }
                }
                val track = stream?.videoTracks?.firstOrNull() ?: return
                executor.execute {
                    setRemoteVideoTrack(remoteUid, track)
                }
            }

            override fun onRemoveStream(stream: MediaStream?) {
                executor.execute {
                    removeRemoteVideoTrack(remoteUid)
                }
            }

            override fun onTrack(transceiver: RtpTransceiver?) {
                val track = transceiver?.receiver?.track()
                if (track is AudioTrack) {
                    runCatching { track.setEnabled(true) }
                } else if (track is VideoTrack) {
                    executor.execute {
                        setRemoteVideoTrack(remoteUid, track)
                    }
                }
            }

            override fun onAddTrack(receiver: RtpReceiver?, mediaStreams: Array<out MediaStream>?) {
                val track = receiver?.track()
                if (track is AudioTrack) {
                    runCatching { track.setEnabled(true) }
                } else if (track is VideoTrack) {
                    executor.execute {
                        setRemoteVideoTrack(remoteUid, track)
                    }
                }
            }

            override fun onDataChannel(dc: DataChannel?) {}

            override fun onRenegotiationNeeded() {}
        }

        val pc = pcFactory.createPeerConnection(rtcConfig, observer) ?: return null
        val entry = PeerEntry(
            remoteUid = remoteUid,
            pc = pc,
            asPublisher = activeIsPublisher
        )
        entryRef = entry

        if (activeIsPublisher) {
            val streamIds = listOf("kf_stage_$myUid")
            localAudioTrackObj?.let { track ->
                pc.addTrack(track, streamIds)
            }
            localVideoTrackObj?.let { track ->
                pc.addTrack(track, streamIds)
            }
        } else {
            pc.addTransceiver(
                MediaStreamTrack.MediaType.MEDIA_TYPE_AUDIO,
                RtpTransceiver.RtpTransceiverInit(RtpTransceiver.RtpTransceiverDirection.RECV_ONLY)
            )
            pc.addTransceiver(
                MediaStreamTrack.MediaType.MEDIA_TYPE_VIDEO,
                RtpTransceiver.RtpTransceiverInit(RtpTransceiver.RtpTransceiverDirection.RECV_ONLY)
            )
        }

        peers[remoteUid] = entry
        return entry
    }

    private fun createAndSendOffer(
        broadcastId: String,
        myUid: String,
        entry: PeerEntry,
        iceRestart: Boolean = false
    ) {
        val constraints = MediaConstraints().apply {
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
            mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "true"))
            if (iceRestart) {
                mandatory.add(MediaConstraints.KeyValuePair("IceRestart", "true"))
            }
        }
        entry.makingOffer = true
        entry.pc.createOffer(
            object : SdpObserver {
                override fun onCreateSuccess(sdp: SessionDescription?) {
                    executor.execute {
                        if (sdp == null) {
                            entry.makingOffer = false
                            return@execute
                        }
                        entry.pc.setLocalDescription(
                            object : SdpObserver {
                                override fun onSetSuccess() {
                                    executor.execute {
                                        entry.makingOffer = false
                                        sendSignal(
                                            broadcastId = broadcastId,
                                            fromUid = myUid,
                                            toUid = entry.remoteUid,
                                            kind = "offer",
                                            sdp = sdp
                                        )
                                    }
                                }

                                override fun onSetFailure(error: String?) {
                                    executor.execute {
                                        entry.makingOffer = false
                                        KamweflexLogger.warn("WebRTC setLocalDescription(offer) failed: $error", null)
                                    }
                                }

                                override fun onCreateSuccess(p0: SessionDescription?) {}
                                override fun onCreateFailure(p0: String?) {}
                            },
                            sdp
                        )
                    }
                }

                override fun onCreateFailure(error: String?) {
                    executor.execute {
                        entry.makingOffer = false
                        KamweflexLogger.warn("WebRTC createOffer failed: $error", null)
                    }
                }

                override fun onSetSuccess() {}
                override fun onSetFailure(p0: String?) {}
            },
            constraints
        )
    }

    private fun handleIncomingSignal(
        broadcastId: String,
        myUid: String,
        signalId: String,
        data: Map<String, Any?>
    ) {
        val fromUid = data["fromUid"]?.toString()?.trim().orEmpty()
        val toUid = data["toUid"]?.toString()?.trim().orEmpty()
        val kind = data["kind"]?.toString()?.trim().orEmpty()
        val sdpStr = data["sdp"]?.toString().orEmpty()
        val candidateStr = data["candidate"]?.toString().orEmpty()
        val sdpMid = data["sdpMid"]?.toString().orEmpty()
        val sdpMLineIndex = (data["sdpMLineIndex"] as? Number)?.toInt() ?: 0

        if (fromUid.isBlank() || fromUid == myUid || toUid != myUid) return
        if (activeBroadcastId != broadcastId) return

        when (kind) {
            "bye" -> {
                removePeer(fromUid)
                deleteSignalDoc(broadcastId, signalId)
                return
            }
            "offer" -> {
                if (sdpStr.isBlank()) {
                    deleteSignalDoc(broadcastId, signalId)
                    return
                }
                val isExpectedPeer = fromUid in activeBroadcasterUids || fromUid in activeViewerUids || activeIsPublisher
                if (!isExpectedPeer) {
                    deleteSignalDoc(broadcastId, signalId)
                    return
                }
                val entry = peers[fromUid] ?: createPeer(broadcastId, myUid, fromUid) ?: return
                val collision = entry.makingOffer || entry.pc.signalingState() != PeerConnection.SignalingState.STABLE
                val polite = isPolitePeer(myUid, fromUid)
                if (collision && !polite) {
                    entry.ignoreOffer = true
                    deleteSignalDoc(broadcastId, signalId)
                    return
                }
                entry.ignoreOffer = false
                val remoteOffer = SessionDescription(SessionDescription.Type.OFFER, sdpStr)
                entry.pc.setRemoteDescription(
                    object : SdpObserver {
                        override fun onSetSuccess() {
                            executor.execute {
                                entry.makingOffer = false
                                entry.remoteDescSet = true
                                flushPendingIce(entry)
                                val answerConstraints = MediaConstraints().apply {
                                    mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveAudio", "true"))
                                    mandatory.add(MediaConstraints.KeyValuePair("OfferToReceiveVideo", "true"))
                                }
                                entry.pc.createAnswer(
                                    object : SdpObserver {
                                        override fun onCreateSuccess(answer: SessionDescription?) {
                                            executor.execute {
                                                if (answer == null) return@execute
                                                entry.pc.setLocalDescription(
                                                    object : SdpObserver {
                                                        override fun onSetSuccess() {
                                                            executor.execute {
                                                                sendSignal(
                                                                    broadcastId = broadcastId,
                                                                    fromUid = myUid,
                                                                    toUid = fromUid,
                                                                    kind = "answer",
                                                                    sdp = answer
                                                                )
                                                                deleteSignalDoc(broadcastId, signalId)
                                                            }
                                                        }

                                                        override fun onSetFailure(error: String?) {
                                                            KamweflexLogger.warn("WebRTC setLocalDescription(answer) failed: $error", null)
                                                        }

                                                        override fun onCreateSuccess(p0: SessionDescription?) {}
                                                        override fun onCreateFailure(p0: String?) {}
                                                    },
                                                    answer
                                                )
                                            }
                                        }

                                        override fun onCreateFailure(error: String?) {
                                            KamweflexLogger.warn("WebRTC createAnswer failed: $error", null)
                                        }

                                        override fun onSetSuccess() {}
                                        override fun onSetFailure(p0: String?) {}
                                    },
                                    answerConstraints
                                )
                            }
                        }

                        override fun onSetFailure(error: String?) {
                            KamweflexLogger.warn("WebRTC setRemoteDescription(offer) failed: $error", null)
                            deleteSignalDoc(broadcastId, signalId)
                        }

                        override fun onCreateSuccess(p0: SessionDescription?) {}
                        override fun onCreateFailure(p0: String?) {}
                    },
                    remoteOffer
                )
            }
            "answer" -> {
                val entry = peers[fromUid]
                if (entry == null || sdpStr.isBlank()) {
                    deleteSignalDoc(broadcastId, signalId)
                    return
                }
                val remoteAnswer = SessionDescription(SessionDescription.Type.ANSWER, sdpStr)
                entry.pc.setRemoteDescription(
                    object : SdpObserver {
                        override fun onSetSuccess() {
                            executor.execute {
                                entry.remoteDescSet = true
                                flushPendingIce(entry)
                                deleteSignalDoc(broadcastId, signalId)
                                updateAggregateConnectionState()
                            }
                        }

                        override fun onSetFailure(error: String?) {
                            KamweflexLogger.warn("WebRTC setRemoteDescription(answer) failed: $error", null)
                            deleteSignalDoc(broadcastId, signalId)
                        }

                        override fun onCreateSuccess(p0: SessionDescription?) {}
                        override fun onCreateFailure(p0: String?) {}
                    },
                    remoteAnswer
                )
            }
            "ice" -> {
                val entry = peers[fromUid]
                if (entry == null || candidateStr.isBlank()) {
                    deleteSignalDoc(broadcastId, signalId)
                    return
                }
                val ice = IceCandidate(sdpMid, sdpMLineIndex, candidateStr)
                if (entry.remoteDescSet) {
                    runCatching { entry.pc.addIceCandidate(ice) }
                } else {
                    entry.pendingRemoteIce.add(ice)
                }
                deleteSignalDoc(broadcastId, signalId)
            }
            "renegotiate" -> {
                deleteSignalDoc(broadcastId, signalId)
                val entry = peers[fromUid] ?: return
                if (shouldInitiateOffer(myUid, fromUid)) {
                    entry.offerSent = true
                    createAndSendOffer(broadcastId, myUid, entry, iceRestart = false)
                }
            }
        }
    }

    private fun flushPendingIce(entry: PeerEntry) {
        if (entry.pendingRemoteIce.isEmpty()) return
        val queued = entry.pendingRemoteIce.toList()
        entry.pendingRemoteIce.clear()
        queued.forEach { ice ->
            runCatching { entry.pc.addIceCandidate(ice) }
        }
    }

    private fun attachSignalListener(broadcastId: String, myUid: String) {
        signalListener?.remove()
        handledSignalIds.clear()
        signalListener = firestore.collection("liveBroadcasts")
            .document(broadcastId)
            .collection("rtcSignals")
            .whereEqualTo("toUid", myUid)
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    KamweflexLogger.warn("rtcSignals listener warning", err)
                    return@addSnapshotListener
                }
                if (snap == null) return@addSnapshotListener
                val changes = snap.documentChanges
                if (changes.isEmpty()) return@addSnapshotListener
                executor.execute {
                    changes.forEach { change ->
                        if (change.type == DocumentChange.Type.ADDED || change.type == DocumentChange.Type.MODIFIED) {
                            val id = change.document.id
                            if (handledSignalIds.add(id)) {
                                handleIncomingSignal(broadcastId, myUid, id, change.document.data)
                            }
                        }
                    }
                }
            }
    }

    private fun sendSignal(
        broadcastId: String,
        fromUid: String,
        toUid: String,
        kind: String,
        sdp: SessionDescription? = null,
        candidate: IceCandidate? = null
    ) {
        val id = "sig_${UUID.randomUUID().toString().replace("-", "").take(22)}"
        val role = if (!activeIsPublisher) {
            "viewer"
        } else {
            "host"
        }
        val payload = hashMapOf<String, Any>(
            "id" to id,
            "broadcastId" to broadcastId,
            "fromUid" to fromUid,
            "toUid" to toUid,
            "kind" to kind,
            "sessionEpoch" to sessionEpoch,
            "senderRole" to role,
            "cameraEnabled" to activeCameraEnabled,
            "createdAtMs" to System.currentTimeMillis(),
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (sdp != null) {
            payload["sdp"] = sdp.description.take(39500)
        }
        if (candidate != null) {
            payload["candidate"] = candidate.sdp.take(1950)
            payload["sdpMid"] = candidate.sdpMid.orEmpty().take(64)
            payload["sdpMLineIndex"] = candidate.sdpMLineIndex.coerceIn(0, 32)
        }
        createdSignalIds.add(id)
        firestore.collection("liveBroadcasts")
            .document(broadcastId)
            .collection("rtcSignals")
            .document(id)
            .set(payload)
            .addOnFailureListener { e ->
                KamweflexLogger.warn("Failed sending rtcSignal ($kind)", e)
            }
    }

    private fun deleteSignalDoc(broadcastId: String, signalId: String) {
        firestore.collection("liveBroadcasts")
            .document(broadcastId)
            .collection("rtcSignals")
            .document(signalId)
            .delete()
    }

    private fun setRemoteVideoTrack(remoteUid: String, track: VideoTrack) {
        track.setEnabled(true)
        val current = _remoteVideoTracks.value.toMutableMap()
        current[remoteUid] = track
        _remoteVideoTracks.value = current
    }

    private fun removeRemoteVideoTrack(remoteUid: String) {
        if (!_remoteVideoTracks.value.containsKey(remoteUid)) return
        val current = _remoteVideoTracks.value.toMutableMap()
        current.remove(remoteUid)
        _remoteVideoTracks.value = current
    }

    private fun removePeer(remoteUid: String) {
        val entry = peers.remove(remoteUid) ?: return
        removeRemoteVideoTrack(remoteUid)
        runCatching { entry.pc.close() }
        runCatching { entry.pc.dispose() }
    }

    private fun clearAllPeers() {
        val ids = peers.keys.toList()
        ids.forEach { removePeer(it) }
        _remoteVideoTracks.value = emptyMap()
    }

    private fun updateAggregateConnectionState() {
        val entries = peers.values.toList()
        _peerConnectionState.value = when {
            activeBroadcastId == null -> "idle"
            entries.any {
                val ice = it.pc.iceConnectionState()
                ice == PeerConnection.IceConnectionState.CONNECTED ||
                    ice == PeerConnection.IceConnectionState.COMPLETED
            } -> "connected"
            entries.isNotEmpty() -> "connecting"
            activeIsPublisher -> "hosting"
            else -> "waiting"
        }
    }

    private fun configureAudioRouting(active: Boolean) {
        mainHandler.post {
            runCatching {
                val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return@runCatching
                if (active) {
                    if (previousAudioMode == null) {
                        previousAudioMode = audioManager.mode
                    }
                    if (previousSpeakerphone == null) {
                        @Suppress("DEPRECATION")
                        previousSpeakerphone = audioManager.isSpeakerphoneOn
                    }
                    audioManager.mode = AudioManager.MODE_IN_COMMUNICATION
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        if (previousCommunicationDeviceId == null) {
                            previousCommunicationDeviceId = audioManager.communicationDevice?.id
                        }
                        val communicationDevices = runCatching {
                            audioManager.availableCommunicationDevices
                        }.getOrDefault(emptyList())
                        val headset = communicationDevices.firstOrNull {
                            it.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                                it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                        } ?: communicationDevices.firstOrNull {
                            it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                                it.type == AudioDeviceInfo.TYPE_USB_HEADSET
                        }
                        val outputDevices = runCatching {
                            audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS).toList()
                        }.getOrDefault(emptyList())
                        val playbackHeadset = outputDevices.any {
                            it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
                                it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                                it.type == AudioDeviceInfo.TYPE_USB_HEADSET
                        }
                        val communicationRouteSelected = if (headset != null) {
                            runCatching { audioManager.setCommunicationDevice(headset) }.getOrDefault(false)
                        } else false
                        // Playback-only Bluetooth/wired headphones keep the phone mic
                        // but must not be overridden by the loudspeaker route. If Android
                        // rejects a headset communication route, fall back to speaker only
                        // when no external playback device is present.
                        @Suppress("DEPRECATION")
                        audioManager.isSpeakerphoneOn = !communicationRouteSelected && !playbackHeadset
                    } else {
                        val outputDevices = runCatching {
                            audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS).toList()
                        }.getOrDefault(emptyList())
                        val headsetConnected = outputDevices.any {
                            it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                                it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                                it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                                it.type == AudioDeviceInfo.TYPE_USB_HEADSET ||
                                it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                        }
                        @Suppress("DEPRECATION")
                        audioManager.isSpeakerphoneOn = !headsetConnected
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                            .setAudioAttributes(
                                AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                    .build()
                            )
                            .build()
                        audioFocusRequest = req
                        audioManager.requestAudioFocus(req)
                    }
                } else {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        audioFocusRequest?.let { req ->
                            audioManager.abandonAudioFocusRequest(req)
                        }
                        audioFocusRequest = null
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        val previousDevice = previousCommunicationDeviceId?.let { previousId ->
                            audioManager.availableCommunicationDevices.firstOrNull { it.id == previousId }
                        }
                        if (previousDevice != null) {
                            audioManager.setCommunicationDevice(previousDevice)
                        } else {
                            audioManager.clearCommunicationDevice()
                        }
                        previousCommunicationDeviceId = null
                    }
                    previousAudioMode?.let { mode ->
                        audioManager.mode = mode
                    }
                    previousSpeakerphone?.let { sp ->
                        @Suppress("DEPRECATION")
                        audioManager.isSpeakerphoneOn = sp
                    }
                    previousAudioMode = null
                    previousSpeakerphone = null
                }
            }
        }
    }

    private fun teardownInternal() {
        teardownLiveKitOnly()
        val prevBroadcastId = activeBroadcastId
        val prevSignalIds = createdSignalIds.toList()
        createdSignalIds.clear()
        handledSignalIds.clear()

        signalListener?.remove()
        signalListener = null

        clearAllPeers()
        releasePublisherCapturerOnly()
        releasePublisherTracks()

        if (prevBroadcastId != null && prevSignalIds.isNotEmpty()) {
            prevSignalIds.takeLast(60).forEach { sigId ->
                deleteSignalDoc(prevBroadcastId, sigId)
            }
        }

        activeBroadcastId = null
        activeUserId = null
        activeIsPublisher = false
        activeCameraEnabled = false
        activeMicEnabled = false
        activeBroadcasterUids = emptySet()
        activeViewerUids = emptySet()
        lkUpgradeAttempts = 0
        lastLkUpgradeAttemptMs = 0L
        lkTerminalReconnectAttempts = 0
        _liveKitModeActive.value = false
        _remoteVideoTracks.value = emptyMap()
        _localVideoTrack.value = null
        _peerConnectionState.value = "idle"
        configureAudioRouting(false)
    }
}

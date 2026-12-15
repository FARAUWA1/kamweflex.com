package com.kamweflex.app.ui

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.SurfaceTexture
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.view.TextureView
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.VideocamOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext
import org.webrtc.EglBase
import org.webrtc.EglRenderer
import org.webrtc.GlRectDrawer
import org.webrtc.RendererCommon
import org.webrtc.SurfaceViewRenderer
import org.webrtc.ThreadUtils
import org.webrtc.VideoFrame
import org.webrtc.VideoSink
import org.webrtc.VideoTrack
import io.livekit.android.renderer.SurfaceViewRenderer as LiveKitSurfaceViewRenderer
import io.livekit.android.renderer.TextureViewRenderer as LiveKitTextureViewRenderer
import io.livekit.android.room.Room as LiveKitRoom
import io.livekit.android.room.track.VideoTrack as LiveKitVideoTrack
import livekit.org.webrtc.RendererCommon as LiveKitRendererCommon
import java.util.concurrent.CountDownLatch
import kotlin.math.sqrt

data class LiveMediaPermissionState(
    val hasCamera: Boolean,
    val hasAudio: Boolean,
    val requestPermissions: () -> Unit
)

@Composable
fun rememberLiveMediaPermissions(
    onResult: (cameraGranted: Boolean, audioGranted: Boolean) -> Unit = { _, _ -> }
): LiveMediaPermissionState {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var hasCamera by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    var hasAudio by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
                PackageManager.PERMISSION_GRANTED
        )
    }

    DisposableEffect(lifecycleOwner, context) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                hasCamera = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                    PackageManager.PERMISSION_GRANTED
                hasAudio = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
                    PackageManager.PERMISSION_GRANTED
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val launcher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        hasCamera = results[Manifest.permission.CAMERA]
            ?: (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED)
        hasAudio = results[Manifest.permission.RECORD_AUDIO]
            ?: (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
                PackageManager.PERMISSION_GRANTED)
        onResult(hasCamera, hasAudio)
    }

    return remember(hasCamera, hasAudio, launcher) {
        LiveMediaPermissionState(
            hasCamera = hasCamera,
            hasAudio = hasAudio,
            requestPermissions = {
                launcher.launch(
                    arrayOf(
                        Manifest.permission.CAMERA,
                        Manifest.permission.RECORD_AUDIO
                    )
                )
            }
        )
    }
}

private class KamweflexRtcTextureView(
    context: Context
) : TextureView(context), VideoSink, TextureView.SurfaceTextureListener {

    private val eglRenderer = EglRenderer("KamweflexGuestBox")

    fun init(sharedContext: EglBase.Context) {
        eglRenderer.init(sharedContext, EglBase.CONFIG_PLAIN, GlRectDrawer())
        surfaceTextureListener = this
    }

    fun setMirror(mirror: Boolean) {
        eglRenderer.setMirror(mirror)
    }

    fun release() {
        eglRenderer.release()
    }

    override fun onFrame(frame: VideoFrame) {
        eglRenderer.onFrame(frame)
    }

    override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) {
        if (width > 0 && height > 0) {
            eglRenderer.setLayoutAspectRatio(width.toFloat() / height.toFloat())
        }
        eglRenderer.createEglSurface(surface)
    }

    override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) {
        if (width > 0 && height > 0) {
            eglRenderer.setLayoutAspectRatio(width.toFloat() / height.toFloat())
        }
    }

    override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean {
        val latch = CountDownLatch(1)
        eglRenderer.releaseEglSurface {
            latch.countDown()
        }
        ThreadUtils.awaitUninterruptibly(latch)
        return true
    }

    override fun onSurfaceTextureUpdated(surface: SurfaceTexture) {}
}

@Composable
fun KamweflexWebRtcVideoSurface(
    videoTrack: VideoTrack?,
    eglContext: EglBase.Context?,
    mirror: Boolean,
    modifier: Modifier = Modifier,
    useTextureOverlay: Boolean = false
) {
    if (videoTrack == null || eglContext == null) return
    val context = LocalContext.current
    if (useTextureOverlay) {
        val textureRenderer = remember(context, eglContext) {
            KamweflexRtcTextureView(context).apply {
                init(eglContext)
            }
        }

        LaunchedEffect(textureRenderer, mirror) {
            runCatching { textureRenderer.setMirror(mirror) }
        }

        DisposableEffect(textureRenderer, videoTrack) {
            runCatching { videoTrack.addSink(textureRenderer) }
            onDispose {
                runCatching { videoTrack.removeSink(textureRenderer) }
            }
        }

        DisposableEffect(textureRenderer) {
            onDispose {
                runCatching { textureRenderer.release() }
            }
        }

        AndroidView(
            factory = { textureRenderer },
            modifier = modifier.fillMaxSize()
        )
    } else {
        val renderer = remember(context, eglContext) {
            SurfaceViewRenderer(context).apply {
                init(eglContext, null)
                setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FIT)
                setEnableHardwareScaler(true)
                setZOrderMediaOverlay(false)
            }
        }

        LaunchedEffect(renderer, mirror) {
            runCatching { renderer.setMirror(mirror) }
        }

        DisposableEffect(renderer, videoTrack) {
            runCatching { videoTrack.addSink(renderer) }
            onDispose {
                runCatching { videoTrack.removeSink(renderer) }
            }
        }

        DisposableEffect(renderer) {
            onDispose {
                runCatching { renderer.release() }
            }
        }

        AndroidView(
            factory = { renderer },
            modifier = modifier.fillMaxSize()
        )
    }
}

@Composable
fun KamweflexLiveKitVideoSurface(
    room: LiveKitRoom?,
    videoTrack: LiveKitVideoTrack?,
    mirror: Boolean,
    modifier: Modifier = Modifier,
    useTextureOverlay: Boolean = false
) {
    if (room == null || videoTrack == null) return
    val context = LocalContext.current
    if (useTextureOverlay) {
        val renderer = remember(context, room) {
            LiveKitTextureViewRenderer(context).apply {
                runCatching { room.initVideoRenderer(this) }
                setScalingType(LiveKitRendererCommon.ScalingType.SCALE_ASPECT_FIT)
            }
        }

        LaunchedEffect(renderer, mirror) {
            runCatching { renderer.setMirror(mirror) }
        }

        DisposableEffect(renderer, videoTrack) {
            runCatching { videoTrack.addRenderer(renderer) }
            onDispose {
                runCatching { videoTrack.removeRenderer(renderer) }
            }
        }

        DisposableEffect(renderer) {
            onDispose {
                runCatching { renderer.release() }
            }
        }

        AndroidView(
            factory = { renderer },
            modifier = modifier.fillMaxSize()
        )
    } else {
        val renderer = remember(context, room) {
            LiveKitSurfaceViewRenderer(context).apply {
                runCatching { room.initVideoRenderer(this) }
                setScalingType(LiveKitRendererCommon.ScalingType.SCALE_ASPECT_FIT)
                setEnableHardwareScaler(true)
                setZOrderMediaOverlay(false)
            }
        }

        LaunchedEffect(renderer, mirror) {
            runCatching { renderer.setMirror(mirror) }
        }

        DisposableEffect(renderer, videoTrack) {
            runCatching { videoTrack.addRenderer(renderer) }
            onDispose {
                runCatching { videoTrack.removeRenderer(renderer) }
            }
        }

        DisposableEffect(renderer) {
            onDispose {
                runCatching { renderer.release() }
            }
        }

        AndroidView(
            factory = { renderer },
            modifier = modifier.fillMaxSize()
        )
    }
}

@Composable
fun KamweflexPortraitCameraPreview(
    useFrontCamera: Boolean,
    enabled: Boolean,
    hasCameraPermission: Boolean,
    onRequestPermission: () -> Unit,
    modifier: Modifier = Modifier,
    compactTile: Boolean = false
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val palette = LocalKamweflexColors.current
    var cameraError by remember { mutableStateOf<String?>(null) }

    if (!enabled) {
        return
    }

    if (!hasCameraPermission) {
        Box(
            modifier = modifier
                .background(Color(0xFF0E1110)),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
                modifier = Modifier.padding(if (compactTile) 6.dp else 20.dp)
            ) {
                Icon(
                    imageVector = Icons.Default.VideocamOff,
                    contentDescription = "Camera permission needed",
                    tint = palette.primaryAccent,
                    modifier = Modifier.size(if (compactTile) 22.dp else 38.dp)
                )
                Spacer(Modifier.height(if (compactTile) 4.dp else 10.dp))
                Text(
                    text = if (compactTile) "Enable Cam" else "Enable Camera & Mic for Portrait Live",
                    color = Color.White,
                    fontWeight = FontWeight.Bold,
                    fontSize = if (compactTile) 10.sp else 14.sp,
                    textAlign = TextAlign.Center
                )
                Spacer(Modifier.height(if (compactTile) 4.dp else 10.dp))
                Button(
                    onClick = onRequestPermission,
                    shape = RoundedCornerShape(50),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = palette.primaryAccent,
                        contentColor = Color.Black
                    ),
                    contentPadding = PaddingValues(
                        horizontal = if (compactTile) 8.dp else 16.dp,
                        vertical = if (compactTile) 2.dp else 6.dp
                    ),
                    modifier = if (compactTile) Modifier.height(24.dp) else Modifier
                ) {
                    Text(
                        text = "Allow",
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = if (compactTile) 9.sp else 12.sp
                    )
                }
            }
        }
        return
    }

    val previewView = remember(context) {
        PreviewView(context).apply {
            scaleType = PreviewView.ScaleType.FIT_CENTER
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        }
    }

    DisposableEffect(lifecycleOwner, useFrontCamera, enabled, hasCameraPermission) {
        var activeProvider: ProcessCameraProvider? = null
        var activePreview: Preview? = null
        var disposed = false
        val future = ProcessCameraProvider.getInstance(context)
        future.addListener(
            {
                if (disposed) return@addListener
                runCatching {
                    val provider = future.get()
                    activeProvider = provider
                    val preferredSelector = if (useFrontCamera) {
                        CameraSelector.DEFAULT_FRONT_CAMERA
                    } else {
                        CameraSelector.DEFAULT_BACK_CAMERA
                    }
                    val finalSelector = when {
                        provider.hasCamera(preferredSelector) -> preferredSelector
                        provider.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA) -> CameraSelector.DEFAULT_FRONT_CAMERA
                        provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA) -> CameraSelector.DEFAULT_BACK_CAMERA
                        else -> null
                    }
                    if (finalSelector == null) {
                        cameraError = "No live camera sensor detected on this device."
                        return@runCatching
                    }
                    val preview = Preview.Builder().build().also {
                        it.surfaceProvider = previewView.surfaceProvider
                    }
                    // Only release this composable's own preview. unbindAll() can tear down
                    // another live/camera screen and leave the next session with a dead camera.
                    activePreview?.let { oldPreview -> runCatching { provider.unbind(oldPreview) } }
                    activePreview = preview
                    provider.bindToLifecycle(lifecycleOwner, finalSelector, preview)
                    cameraError = null
                }.onFailure { err ->
                    cameraError = err.localizedMessage ?: "Camera preview paused"
                }
            },
            ContextCompat.getMainExecutor(context)
        )

        onDispose {
            disposed = true
            val previewToRelease = activePreview
            activePreview = null
            if (previewToRelease != null) runCatching { activeProvider?.unbind(previewToRelease) }
        }
    }

    Box(modifier = modifier) {
        AndroidView(
            factory = { previewView },
            modifier = Modifier.fillMaxSize()
        )
        if (cameraError != null && !compactTile) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xCC0A0A0A)),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.padding(24.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Videocam,
                        contentDescription = null,
                        tint = palette.primaryAccent,
                        modifier = Modifier.size(34.dp)
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = cameraError.orEmpty(),
                        color = Color(0xFFD4D4D8),
                        fontSize = 12.sp,
                        textAlign = TextAlign.Center
                    )
                }
            }
        }
    }
}

@SuppressLint("MissingPermission")
@Composable
fun rememberMicAmplitudeLevel(
    enabled: Boolean,
    hasAudioPermission: Boolean,
    passiveWebRtcActive: Boolean = false
): Float {
    var level by remember { mutableFloatStateOf(0f) }

    LaunchedEffect(enabled, hasAudioPermission, passiveWebRtcActive) {
        if (!enabled || !hasAudioPermission) {
            level = 0f
            return@LaunchedEffect
        }
        if (passiveWebRtcActive) {
            var tick = 0
            while (isActive) {
                tick = (tick + 1) % 8
                level = if (tick % 2 == 0) 0.55f else 0.35f
                delay(280L)
            }
            return@LaunchedEffect
        }
        withContext(Dispatchers.IO) {
            val sampleRate = 16000
            val channelConfig = AudioFormat.CHANNEL_IN_MONO
            val encoding = AudioFormat.ENCODING_PCM_16BIT
            val minBuf = AudioRecord.getMinBufferSize(sampleRate, channelConfig, encoding)
            if (minBuf <= 0) {
                level = 0f
                return@withContext
            }
            var recorder: AudioRecord? = null
            try {
                recorder = AudioRecord(
                    MediaRecorder.AudioSource.MIC,
                    sampleRate,
                    channelConfig,
                    encoding,
                    minBuf * 2
                )
                if (recorder.state != AudioRecord.STATE_INITIALIZED) {
                    level = 0f
                    return@withContext
                }
                recorder.startRecording()
                val buffer = ShortArray(minOf(minBuf, 1024))
                while (isActive) {
                    val readCount = recorder.read(buffer, 0, buffer.size)
                    if (readCount > 0) {
                        var sumSq = 0.0
                        for (i in 0 until readCount) {
                            val v = buffer[i].toDouble()
                            sumSq += v * v
                        }
                        val rms = sqrt(sumSq / readCount)
                        val normalized = ((rms / 32767.0) * 5.0).toFloat().coerceIn(0f, 1f)
                        level = level * 0.45f + normalized * 0.55f
                    }
                    delay(75L)
                }
            } catch (_: Throwable) {
                level = 0f
            } finally {
                runCatching { recorder?.stop() }
                runCatching { recorder?.release() }
            }
        }
    }

    return level
}

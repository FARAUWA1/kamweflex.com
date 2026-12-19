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
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.ui.graphics.graphicsLayer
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
import kotlin.math.atan2
import kotlin.math.hypot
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
    context: Context,
    private val onFrameAspectRatioChanged: ((Float) -> Unit)? = null
) : TextureView(context), VideoSink, TextureView.SurfaceTextureListener {

    private val eglRenderer = EglRenderer("KamweflexGuestBox")
    private val uiHandler = Handler(Looper.getMainLooper())
    @Volatile
    private var lastAspect: Float = 0.75f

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
        val rw = frame.rotatedWidth
        val rh = frame.rotatedHeight
        if (rw > 0 && rh > 0) {
            val aspect = (rw.toFloat() / rh.toFloat()).coerceIn(0.35f, 2.5f)
            if (kotlin.math.abs(aspect - lastAspect) > 0.02f) {
                lastAspect = aspect
                val cb = onFrameAspectRatioChanged
                if (cb != null) {
                    uiHandler.post { cb(aspect) }
                }
            }
        }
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
    useTextureOverlay: Boolean = true,
    wideFit: Boolean = true
) {
    if (videoTrack == null || eglContext == null) return
    val context = LocalContext.current
    if (useTextureOverlay) {
        var frameAspect by remember(videoTrack) { mutableFloatStateOf(0.75f) }
        val textureRenderer = remember(context, eglContext) {
            KamweflexRtcTextureView(context) { nextAspect ->
                frameAspect = nextAspect
            }.apply {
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

        BoxWithConstraints(
            modifier = modifier
                .fillMaxSize()
                .background(Color.Black)
        ) {
            val safeAspect = frameAspect.coerceIn(0.4f, 2.2f)
            val containerAspect = if (maxHeight.value > 0f) maxWidth.value / maxHeight.value else safeAspect
            val viewModifier = if (wideFit) {
                if (containerAspect > safeAspect) {
                    Modifier
                        .align(Alignment.Center)
                        .fillMaxHeight()
                        .aspectRatio(safeAspect, matchHeightConstraintsFirst = true)
                } else {
                    Modifier
                        .align(Alignment.Center)
                        .fillMaxWidth()
                        .aspectRatio(safeAspect, matchHeightConstraintsFirst = false)
                }
            } else {
                Modifier.fillMaxSize()
            }
            AndroidView(
                factory = { textureRenderer },
                modifier = viewModifier
            )
        }
    } else {
        val renderer = remember(context, eglContext) {
            SurfaceViewRenderer(context).apply {
                init(eglContext, null)
                setScalingType(
                    if (wideFit) RendererCommon.ScalingType.SCALE_ASPECT_FIT
                    else RendererCommon.ScalingType.SCALE_ASPECT_FILL
                )
                setEnableHardwareScaler(true)
                setZOrderMediaOverlay(false)
            }
        }

        LaunchedEffect(renderer, mirror) {
            runCatching { renderer.setMirror(mirror) }
        }

        LaunchedEffect(renderer, wideFit) {
            runCatching {
                renderer.setScalingType(
                    if (wideFit) RendererCommon.ScalingType.SCALE_ASPECT_FIT
                    else RendererCommon.ScalingType.SCALE_ASPECT_FILL
                )
                renderer.requestLayout()
            }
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
    useTextureOverlay: Boolean = true,
    wideFit: Boolean = true
) {
    if (room == null || videoTrack == null) return
    val context = LocalContext.current
    if (useTextureOverlay) {
        val renderer = remember(context, room) {
            LiveKitTextureViewRenderer(context).apply {
                runCatching { room.initVideoRenderer(this) }
                setScalingType(
                    if (wideFit) LiveKitRendererCommon.ScalingType.SCALE_ASPECT_FIT
                    else LiveKitRendererCommon.ScalingType.SCALE_ASPECT_FILL
                )
            }
        }

        LaunchedEffect(renderer, mirror) {
            runCatching { renderer.setMirror(mirror) }
        }

        LaunchedEffect(renderer, wideFit) {
            runCatching {
                renderer.setScalingType(
                    if (wideFit) LiveKitRendererCommon.ScalingType.SCALE_ASPECT_FIT
                    else LiveKitRendererCommon.ScalingType.SCALE_ASPECT_FILL
                )
                renderer.requestLayout()
            }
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
                setScalingType(
                    if (wideFit) LiveKitRendererCommon.ScalingType.SCALE_ASPECT_FIT
                    else LiveKitRendererCommon.ScalingType.SCALE_ASPECT_FILL
                )
                setEnableHardwareScaler(true)
                setZOrderMediaOverlay(false)
            }
        }

        LaunchedEffect(renderer, mirror) {
            runCatching { renderer.setMirror(mirror) }
        }

        LaunchedEffect(renderer, wideFit) {
            runCatching {
                renderer.setScalingType(
                    if (wideFit) LiveKitRendererCommon.ScalingType.SCALE_ASPECT_FIT
                    else LiveKitRendererCommon.ScalingType.SCALE_ASPECT_FILL
                )
                renderer.requestLayout()
            }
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

private fun selectWidestCameraXId(context: Context, preferFront: Boolean): String? {
    return runCatching {
        val camMgr = context.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
            ?: return@runCatching null
        val desiredFacing = if (preferFront) {
            CameraCharacteristics.LENS_FACING_FRONT
        } else {
            CameraCharacteristics.LENS_FACING_BACK
        }
        val ids = camMgr.cameraIdList.filter { id ->
            runCatching {
                camMgr.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING) == desiredFacing
            }.getOrDefault(false)
        }
        if (!preferFront) {
            // Select the highest-resolution confirmed Bayer/RGB rear sensor. This
            // favours the primary normal-light camera over auxiliary IR/mono modules.
            fun pixelCount(id: String): Long = runCatching {
                val size = camMgr.getCameraCharacteristics(id)
                    .get(CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE)
                if (size == null) 0L else size.width.toLong() * size.height.toLong()
            }.getOrDefault(0L)

            val ranked = ids.mapNotNull { id ->
                runCatching {
                    val arrangement = camMgr.getCameraCharacteristics(id)
                        .get(CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT)
                    val rank = when (arrangement) {
                        CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT_RGGB,
                        CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT_GRBG,
                        CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT_GBRG,
                        CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT_BGGR -> 2
                        CameraCharacteristics.SENSOR_INFO_COLOR_FILTER_ARRANGEMENT_MONO -> 0
                        else -> 1
                    }
                    Triple(id, rank, pixelCount(id))
                }.getOrNull()
            }
            val confirmedRgb = ranked.filter { it.second == 2 }
                .maxWithOrNull(compareBy<Triple<String, Int, Long>> { it.third }
                    .thenByDescending { it.first.toIntOrNull() ?: Int.MAX_VALUE })?.first
            val metadataUnknown = ranked.filter { it.second == 1 }
                .maxByOrNull { it.third }?.first
            val largestRear = ranked.maxByOrNull { it.third }?.first
            // Never deliberately select a sensor explicitly identified as monochrome.
            // If the HAL exposes no Bayer/unknown rear sensor, let CameraX choose its
            // logical default rear camera instead of binding an auxiliary IR module.
            return@runCatching confirmedRgb ?: metadataUnknown ?: ids.firstOrNull { id ->
                ranked.none { it.first == id && it.second == 0 }
            }
        }
        if (ids.size <= 1) return@runCatching ids.firstOrNull()
        var bestId = ids.first()
        var bestFov = -1.0
        for (id in ids) {
            val chars = camMgr.getCameraCharacteristics(id)
            val sensorSize = chars.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)
            val focal = chars.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.minOrNull()?.takeIf { it > 0f }
            if (sensorSize != null && focal != null) {
                val diag = hypot(sensorSize.width.toDouble(), sensorSize.height.toDouble())
                val rawFov = 2.0 * atan2(diag, 2.0 * focal.toDouble())
                val minZoom = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    chars.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE)?.lower?.toDouble()?.coerceIn(0.4, 1.0) ?: 1.0
                } else {
                    1.0
                }
                val eff = rawFov / minZoom
                if (eff > bestFov) {
                    bestFov = eff
                    bestId = id
                }
            }
        }
        bestId
    }.getOrNull()
}

@OptIn(ExperimentalCamera2Interop::class)
@Composable
fun KamweflexPortraitCameraPreview(
    useFrontCamera: Boolean,
    enabled: Boolean,
    hasCameraPermission: Boolean,
    onRequestPermission: () -> Unit,
    modifier: Modifier = Modifier,
    compactTile: Boolean = false,
    wideFit: Boolean = true,
    zoomMultiplier: Float = 1.0f,
    mirrorPreview: Boolean = false
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val palette = LocalKamweflexColors.current
    var cameraError by remember { mutableStateOf<String?>(null) }
    var boundCameraRef by remember { mutableStateOf<Camera?>(null) }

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
            scaleType = if (wideFit) PreviewView.ScaleType.FIT_CENTER else PreviewView.ScaleType.FILL_CENTER
            implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        }
    }

    LaunchedEffect(previewView, wideFit) {
        previewView.scaleType = if (wideFit) {
            PreviewView.ScaleType.FIT_CENTER
        } else {
            PreviewView.ScaleType.FILL_CENTER
        }
        previewView.requestLayout()
    }

    LaunchedEffect(boundCameraRef, zoomMultiplier) {
        val cam = boundCameraRef ?: return@LaunchedEffect
        val zState = cam.cameraInfo.zoomState.value ?: return@LaunchedEffect
        val minZ = zState.minZoomRatio
        val maxZ = zState.maxZoomRatio.coerceAtLeast(minZ)
        // zoomMultiplier is the requested absolute zoom ratio (for example 1.30x).
        val target = zoomMultiplier.coerceIn(minZ, maxZ)
        runCatching { cam.cameraControl.setZoomRatio(target) }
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
                    val preferredId = selectWidestCameraXId(context, useFrontCamera)
                    val widestSelector = preferredId?.let { targetId ->
                        runCatching {
                            CameraSelector.Builder()
                                .addCameraFilter { infos ->
                                    val match = infos.filter {
                                        Camera2CameraInfo.from(it).cameraId == targetId
                                    }
                                    match.ifEmpty { infos }
                                }
                                .build()
                        }.getOrNull()
                    }
                    val preferredSelector = if (useFrontCamera) {
                        CameraSelector.DEFAULT_FRONT_CAMERA
                    } else {
                        CameraSelector.DEFAULT_BACK_CAMERA
                    }
                    val finalSelector = when {
                        widestSelector != null && provider.hasCamera(widestSelector) -> widestSelector
                        provider.hasCamera(preferredSelector) -> preferredSelector
                        provider.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA) -> CameraSelector.DEFAULT_FRONT_CAMERA
                        provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA) -> CameraSelector.DEFAULT_BACK_CAMERA
                        else -> null
                    }
                    if (finalSelector == null) {
                        cameraError = "No live camera sensor detected on this device."
                        return@runCatching
                    }
                    val wideResolutionSelector = ResolutionSelector.Builder()
                        .setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY)
                        .build()
                    val preview = Preview.Builder()
                        .setResolutionSelector(wideResolutionSelector)
                        .build()
                        .also {
                            it.surfaceProvider = previewView.surfaceProvider
                        }
                    activePreview?.let { oldPreview -> runCatching { provider.unbind(oldPreview) } }
                    activePreview = preview
                    val boundCamera = provider.bindToLifecycle(lifecycleOwner, finalSelector, preview)
                    boundCameraRef = boundCamera
                    val minZoom = boundCamera.cameraInfo.zoomState.value?.minZoomRatio ?: 1f
                    val maxZoom = boundCamera.cameraInfo.zoomState.value?.maxZoomRatio ?: minZoom
                    // Start at the requested absolute zoom ratio, bounded by hardware capability.
                    val desiredZoom = zoomMultiplier.coerceIn(minZoom, maxZoom.coerceAtLeast(minZoom))
                    runCatching { boundCamera.cameraControl.setZoomRatio(desiredZoom) }
                    cameraError = null
                }.onFailure { err ->
                    cameraError = err.localizedMessage ?: "Camera preview paused"
                }
            },
            ContextCompat.getMainExecutor(context)
        )

        onDispose {
            disposed = true
            boundCameraRef = null
            val previewToRelease = activePreview
            activePreview = null
            if (previewToRelease != null) runCatching { activeProvider?.unbind(previewToRelease) }
        }
    }

    Box(modifier = modifier.background(Color.Black)) {
        AndroidView(
            factory = { previewView },
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    scaleX = if (mirrorPreview) -1f else 1f
                }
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

package com.kamweflex.app.live

import io.livekit.android.audio.AudioProcessorInterface
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.max
import kotlin.math.min
import kotlin.math.ln
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class KamweflexVoicePitchState(
    val detectedNote: String = "—",
    val targetNote: String = "—",
    val frequencyHz: Float? = null,
    val centsOff: Int = 0,
    val isDetecting: Boolean = false
)

/** Pure pitch-target calculation, including cents-level intonation correction. */
internal fun calculateAutoTuneSemitoneShift(
    frequencyHz: Float,
    targetMidi: Int,
    strength: Float
): Float {
    if (!frequencyHz.isFinite() || frequencyHz <= 0f) return 0f
    val exactMidi = (69.0 + 12.0 * ln(frequencyHz.toDouble() / 440.0) / ln(2.0)).toFloat()
    return ((targetMidi.toFloat() - exactMidi) * strength.coerceIn(0f, 1f))
        .coerceIn(-6f, 6f)
}

/**
 * Shared live voice processor. The pitch detector selects the nearest musical
 * scale note, then SoundTouch performs the actual time-preserving pitch shift.
 * The same processor instance is used by the private mic preview and the live
 * publisher capture callback (LiveKit and the P2P WebRTC fallback).
 *
 * AudioProcessorInterface supplies planar Float32 bands. SoundTouch consumes
 * mono PCM16, so each band is converted and passed through its own native engine.
 * A per-band FIFO preserves the fixed frame count expected by WebRTC/LiveKit.
 */
class KamweflexLiveVoiceEffectsProcessor : AudioProcessorInterface {
    private val _pitchState = MutableStateFlow(KamweflexVoicePitchState())
    val pitchState: StateFlow<KamweflexVoicePitchState> = _pitchState.asStateFlow()
    private val _autoTuneEngineReady = MutableStateFlow(false)
    val autoTuneEngineReady: StateFlow<Boolean> = _autoTuneEngineReady.asStateFlow()
    private val _autoTuneEngineFailed = MutableStateFlow(false)
    val autoTuneEngineFailed: StateFlow<Boolean> = _autoTuneEngineFailed.asStateFlow()
    private val noteNames = arrayOf("C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B")

    private fun noteLabel(midi: Int): String = "${noteNames[midi.mod(12)]}${(midi / 12) - 1}"

    @Volatile var reverbMix: Float = 0.07f
        private set
    @Volatile var delayMix: Float = 0.0f
        private set
    @Volatile var delayTimeMs: Int = 220
        private set
    @Volatile var feedback: Float = 0.18f
        private set
    @Volatile private var autoTuneEnabled: Boolean = false
    @Volatile private var autoTuneStrength: Float = 0.85f
    @Volatile private var autoTuneRoot: Int = 0
    @Volatile private var autoTuneMajor: Boolean = true
    @Volatile private var retuneSpeed: Float = 0.72f
    @Volatile private var voicePitchShiftSemitones: Float = 0f

    @Volatile private var sampleRateHz: Int = 48_000
    private var delayLines: Array<FloatArray> = emptyArray()
    private var writePositions: IntArray = IntArray(8)
    private var delayDampingState: FloatArray = FloatArray(8)
    private var delayCapacity: Int = 1

    private val analysisWindowSize = 2048
    private val analysisRing = FloatArray(analysisWindowSize)
    private val analysisScratch = FloatArray(analysisWindowSize)
    private var analysisWrite = 0
    private var analysisCount = 0
    private var analysisTicks = 0
    private var pitchTracker: KamweflexPitchTracker? = null
    @Volatile private var currentShiftSemitones = 0f

    // SoundTouch engines and fixed-frame FIFOs are created only when AutoTune is ON.
    private var soundTouchEngines: Array<SoundTouchBridge?> = emptyArray()
    private var soundTouchInputBuffers: Array<ShortArray> = emptyArray()
    private var soundTouchOutputBuffers: Array<ShortArray> = emptyArray()
    private var soundTouchProcessedBuffers: Array<FloatArray> = emptyArray()
    private var soundTouchQueues: Array<ShortArray> = emptyArray()
    private var soundTouchQueueRead = IntArray(0)
    private var soundTouchQueueWrite = IntArray(0)
    private var soundTouchQueueCount = IntArray(0)
    private var soundTouchEnabledOnAudioThread = false
    private var soundTouchInitializationFailed = false

    fun updateSettings(
        reverb: Float,
        delay: Float,
        delayMs: Int = 220,
        feedbackAmount: Float = 0.18f,
        tuneEnabled: Boolean = false,
        tuneStrength: Float = 0.85f,
        rootNote: Int = 0,
        majorScale: Boolean = true,
        retune: Float = 0.72f,
        pitchShiftSemitones: Float = 0f
    ) {
        reverbMix = reverb.coerceIn(0f, 0.22f)
        delayMix = delay.coerceIn(0f, 0.30f)
        delayTimeMs = delayMs.coerceIn(80, 480)
        feedback = feedbackAmount.coerceIn(0f, 0.35f)
        autoTuneEnabled = tuneEnabled
        autoTuneStrength = tuneStrength.coerceIn(0f, 1f)
        autoTuneRoot = rootNote.coerceIn(0, 11)
        autoTuneMajor = majorScale
        retuneSpeed = retune.coerceIn(0.05f, 1f)
        voicePitchShiftSemitones = pitchShiftSemitones.coerceIn(-12f, 12f)
        if (!tuneEnabled) currentShiftSemitones = 0f
    }

    override fun getName(): String = "Kamweflex Live Voice Studio"
    override fun isEnabled(): Boolean = true

    override fun initializeAudioProcessing(sampleRateHz: Int, numChannels: Int) {
        resetSoundTouchEngines()
        this.sampleRateHz = sampleRateHz.coerceIn(8_000, 96_000)
        // Two seconds of ring-buffer history supports musical multi-tap repeats.
        delayCapacity = max(2, (this.sampleRateHz * 2.0f).toInt())
        delayLines = Array(8) { FloatArray(delayCapacity) }
        writePositions = IntArray(8)
        delayDampingState = FloatArray(8)
        analysisRing.fill(0f)
        analysisWrite = 0
        analysisCount = 0
        analysisTicks = 0
        currentShiftSemitones = 0f
        _pitchState.value = KamweflexVoicePitchState()
        pitchTracker = KamweflexPitchTracker(this.sampleRateHz)
    }

    override fun resetAudioProcessing(newRate: Int) {
        initializeAudioProcessing(newRate, 1)
    }

    private fun resetSoundTouchEngines() {
        soundTouchEngines.forEach { engine -> runCatching { engine?.close() } }
        soundTouchEngines = emptyArray()
        soundTouchInputBuffers = emptyArray()
        soundTouchOutputBuffers = emptyArray()
        soundTouchProcessedBuffers = emptyArray()
        soundTouchQueues = emptyArray()
        soundTouchQueueRead = IntArray(0)
        soundTouchQueueWrite = IntArray(0)
        soundTouchQueueCount = IntArray(0)
        soundTouchEnabledOnAudioThread = false
        soundTouchInitializationFailed = false
        _autoTuneEngineReady.value = false
        _autoTuneEngineFailed.value = false
    }

    /** Prepare native pitch engines before microphone capture starts when possible. */
    fun prepareAutoTuneEngine(bands: Int = 1): Boolean {
        if (!autoTuneEnabled) return false
        return ensureSoundTouchEngines(bands.coerceIn(1, 8), 960)
    }

    private fun ensureSoundTouchEngines(bands: Int, frames: Int): Boolean {
        if (soundTouchInitializationFailed) return false
        if (soundTouchEngines.size == bands && soundTouchEngines.all { it != null }) {
            ensureSoundTouchBuffers(bands, frames)
            return true
        }
        resetSoundTouchEngines()
        val created = arrayOfNulls<SoundTouchBridge>(bands)
        for (band in 0 until bands) {
            val engine = runCatching { SoundTouchBridge(sampleRateHz) }.getOrNull()
            if (engine == null) {
                created.forEach { runCatching { it?.close() } }
                _autoTuneEngineReady.value = false
                _autoTuneEngineFailed.value = true
                soundTouchInitializationFailed = true
                return false
            }
            created[band] = engine
        }
        soundTouchEngines = created
        ensureSoundTouchBuffers(bands, frames)
        soundTouchEnabledOnAudioThread = true
        _autoTuneEngineReady.value = true
        _autoTuneEngineFailed.value = false
        return true
    }

    private fun ensureSoundTouchBuffers(bands: Int, frames: Int) {
        val inputCapacity = max(2_048, frames)
        val outputCapacity = max(8_192, frames * 4)
        val needsResize = soundTouchInputBuffers.size != bands ||
            soundTouchInputBuffers.firstOrNull()?.size?.let { it < inputCapacity } != false
        if (!needsResize) return

        soundTouchInputBuffers = Array(bands) { ShortArray(inputCapacity) }
        soundTouchOutputBuffers = Array(bands) { ShortArray(outputCapacity) }
        soundTouchProcessedBuffers = Array(bands) { FloatArray(inputCapacity) }
        soundTouchQueues = Array(bands) { ShortArray(32_768) }
        soundTouchQueueRead = IntArray(bands)
        soundTouchQueueWrite = IntArray(bands)
        soundTouchQueueCount = IntArray(bands)
    }

    private fun scaleMask(): Int {
        val intervals = if (autoTuneMajor) {
            intArrayOf(0, 2, 4, 5, 7, 9, 11)
        } else {
            intArrayOf(0, 2, 3, 5, 7, 8, 10)
        }
        var mask = 0
        for (interval in intervals) mask = mask or (1 shl ((autoTuneRoot + interval) % 12))
        return mask
    }

    private fun updatePitchTarget(input: Float) {
        analysisRing[analysisWrite] = input
        analysisWrite = (analysisWrite + 1) % analysisWindowSize
        if (analysisCount < analysisWindowSize) analysisCount++
        if (analysisCount < analysisWindowSize) return
        analysisTicks++
        if (analysisTicks < analysisWindowSize) return
        analysisTicks = 0

        for (i in 0 until analysisWindowSize) {
            analysisScratch[i] = analysisRing[(analysisWrite + i) % analysisWindowSize]
        }
        val tracker = pitchTracker ?: return
        val frequency = tracker.estimateFrequency(analysisScratch)
        val detectedMidi = frequency?.let { tracker.frequencyToMidi(it) }
        val targetMidi = detectedMidi?.let { tracker.nearestScaleNote(it, scaleMask()) }
        val targetShift = if (frequency != null && targetMidi != null && autoTuneEnabled) {
            calculateAutoTuneSemitoneShift(frequency, targetMidi, autoTuneStrength)
        } else 0f

        val centsOff = if (frequency != null && detectedMidi != null) {
            ((12.0 * ln(frequency.toDouble() / 440.0) / ln(2.0) -
                (detectedMidi - 69)) * 100.0).toInt()
        } else 0

        _pitchState.value = if (detectedMidi != null && targetMidi != null && frequency != null) {
            KamweflexVoicePitchState(
                detectedNote = noteLabel(detectedMidi),
                targetNote = noteLabel(targetMidi),
                frequencyHz = frequency,
                centsOff = centsOff.coerceIn(-99, 99),
                isDetecting = true
            )
        } else {
            KamweflexVoicePitchState(isDetecting = false)
        }

        val smoothing = (0.08f + retuneSpeed * 0.72f).coerceIn(0.08f, 0.80f)
        currentShiftSemitones += (targetShift - currentShiftSemitones) * smoothing
    }

    private fun pushProcessedSamples(band: Int, samples: ShortArray, count: Int) {
        val queue = soundTouchQueues[band]
        var read = soundTouchQueueRead[band]
        var write = soundTouchQueueWrite[band]
        var queued = soundTouchQueueCount[band]
        for (i in 0 until count) {
            if (queued >= queue.size) {
                read = (read + 1) % queue.size
                queued--
            }
            queue[write] = samples[i]
            write = (write + 1) % queue.size
            queued++
        }
        soundTouchQueueRead[band] = read
        soundTouchQueueWrite[band] = write
        soundTouchQueueCount[band] = queued
    }

    private fun processSoundTouchBand(
        band: Int,
        frames: Int,
        data: ByteBuffer,
        bandStart: Int
    ): FloatArray {
        val engine = soundTouchEngines[band] ?: return soundTouchProcessedBuffers[band]
        val input = soundTouchInputBuffers[band]
        val output = soundTouchOutputBuffers[band]
        val processed = soundTouchProcessedBuffers[band]

        for (frame in 0 until frames) {
            val sample = data.getFloat(bandStart + frame * 4).takeIf { it.isFinite() } ?: 0f
            input[frame] = (sample * 32767f).toInt().coerceIn(-32768, 32767).toShort()
        }

        engine.setPitchSemiTones(
            (currentShiftSemitones + voicePitchShiftSemitones).coerceIn(-18f, 18f)
        )
        engine.putSamples(input, frames)
        while (true) {
            val received = engine.receiveSamples(output)
            if (received <= 0) break
            pushProcessedSamples(band, output, received)
        }

        var read = soundTouchQueueRead[band]
        var queued = soundTouchQueueCount[band]
        for (frame in 0 until frames) {
            if (queued > 0) {
                processed[frame] = soundTouchQueues[band][read] / 32768f
                read = (read + 1) % soundTouchQueues[band].size
                queued--
            } else {
                // SoundTouch has algorithmic latency while its FIFO fills. A short
                // dry pass-through is safer than inserting digital silence, which
                // sounds like crackling or a broken audio stream on the first frames.
                processed[frame] = data.getFloat(bandStart + frame * 4)
                    .takeIf { it.isFinite() } ?: 0f
            }
        }
        soundTouchQueueRead[band] = read
        soundTouchQueueCount[band] = queued
        return processed
    }

    override fun processAudio(numBands: Int, numFrames: Int, buffer: ByteBuffer) {
        if (!isEnabled() || numFrames <= 0 || numBands <= 0) return
        if (delayLines.isEmpty()) initializeAudioProcessing(sampleRateHz, 1)

        val bands = min(numBands, delayLines.size)
        val start = buffer.position()
        val availableFloats = buffer.remaining() / 4
        val framesPerBand = min(numFrames, availableFloats / bands)
        if (framesPerBand <= 0) return

        val data = buffer.duplicate().order(ByteOrder.nativeOrder())
        // Voice-register shifting is independent of musical AutoTune correction.
        val tuneActive = autoTuneEnabled || kotlin.math.abs(voicePitchShiftSemitones) > 0.01f
        val soundTouchReady = if (tuneActive) {
            ensureSoundTouchEngines(bands, framesPerBand)
        } else {
            // Keep native engines and their preallocated FIFOs alive when AutoTune is
            // bypassed. Closing/recreating JNI engines on the real-time audio callback
            // causes audible dropouts when users toggle effects during a live stream.
            false
        }

        // Pitch detection is only needed for AutoTune. Studio Vocal uses
        // the lightweight reverb/delay path and skips the 2048-sample pitch
        // analysis window entirely when AutoTune is off.
        if (autoTuneEnabled) {
            for (frame in 0 until framesPerBand) {
                val firstBandInput = data.getFloat(start + frame * 4).takeIf { it.isFinite() } ?: 0f
                updatePitchTarget(firstBandInput)
            }
        }

        val dryWetReverb = reverbMix
        val dryWetDelay = delayMix
        val delaySamples = (sampleRateHz * delayTimeMs / 1000).coerceIn(1, delayCapacity - 1)
        val fb = feedback
        val delayTap2 = (delaySamples * 2).coerceIn(1, delayCapacity - 1)
        val delayTap3 = (delaySamples * 3).coerceIn(1, delayCapacity - 1)
        // Dense staggered early reflections and longer musical repeats.
        val tap1 = (sampleRateHz * 0.0297f).toInt().coerceIn(1, delayCapacity - 1)
        val tap2 = (sampleRateHz * 0.0371f).toInt().coerceIn(1, delayCapacity - 1)
        val tap3 = (sampleRateHz * 0.0437f).toInt().coerceIn(1, delayCapacity - 1)
        val tap4 = (sampleRateHz * 0.0531f).toInt().coerceIn(1, delayCapacity - 1)

        for (band in 0 until bands) {
            val line = delayLines[band]
            var write = writePositions[band]
            val bandStart = start + band * framesPerBand * 4
            val processed = if (tuneActive && soundTouchReady) {
                runCatching {
                    processSoundTouchBand(band, framesPerBand, data, bandStart)
                }.getOrElse {
                    resetSoundTouchEngines()
                    soundTouchInitializationFailed = true
                    _autoTuneEngineFailed.value = true
                    null
                }
            } else null

            for (frame in 0 until framesPerBand) {
                val offset = bandStart + frame * 4
                val input = data.getFloat(offset).takeIf { it.isFinite() } ?: 0f
                val tuned = if (processed != null) processed[frame] else input
                val delayed = line[(write - delaySamples + delayCapacity) % delayCapacity]
                val delayed2 = line[(write - delayTap2 + delayCapacity) % delayCapacity]
                val delayed3 = line[(write - delayTap3 + delayCapacity) % delayCapacity]
                val room = (
                    line[(write - tap1 + delayCapacity) % delayCapacity] * 0.34f +
                    line[(write - tap2 + delayCapacity) % delayCapacity] * 0.28f +
                    line[(write - tap3 + delayCapacity) % delayCapacity] * 0.22f +
                    line[(write - tap4 + delayCapacity) % delayCapacity] * 0.16f
                )
                val echo = delayed * dryWetDelay +
                    delayed2 * dryWetDelay * 0.42f +
                    delayed3 * dryWetDelay * 0.18f
                val ambience = room * dryWetReverb
                val output = tuned * (1f - dryWetReverb * 0.72f - dryWetDelay * 0.52f) +
                    echo + ambience
                // Damped feedback smooths repeat tails; a soft knee reduces crunchy clipping.
                val feedbackInput = delayed * 0.62f + delayed2 * 0.23f + delayed3 * 0.10f + room * 0.05f
                val damped = delayDampingState[band] + (feedbackInput - delayDampingState[band]) * 0.32f
                delayDampingState[band] = damped
                val writeSample = tuned + damped * fb + room * (0.08f + dryWetReverb * 0.28f)
                val magnitude = kotlin.math.abs(output)
                val softLimited = if (magnitude > 0.88f) {
                    kotlin.math.sign(output) * (0.88f + (magnitude - 0.88f) * 0.28f)
                } else output
                data.putFloat(offset, softLimited.coerceIn(-0.97f, 0.97f))
                line[write] = writeSample.coerceIn(-0.97f, 0.97f)
                write++
                if (write >= delayCapacity) write = 0
            }
            writePositions[band] = write
        }
    }
}

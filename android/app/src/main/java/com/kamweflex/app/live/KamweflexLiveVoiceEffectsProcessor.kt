package com.kamweflex.app.live

import io.livekit.android.audio.AudioProcessorInterface
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/**
 * LiveKit capture-side ambience and real-time monophonic vocal pitch correction.
 *
 * The processor receives planar Float32 split-band audio. Pitch is estimated from
 * the low band over a rolling window; the same smoothed correction ratio is applied
 * to each band with a dual-grain delay-line shifter to retain the split-band mix.
 */
class KamweflexLiveVoiceEffectsProcessor : AudioProcessorInterface {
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

    @Volatile private var sampleRateHz: Int = 48_000
    private var delayLines: Array<FloatArray> = emptyArray()
    private var writePositions: IntArray = IntArray(8)
    private var delayCapacity: Int = 1

    // Preallocated pitch analysis and granular pitch-shift state; no per-frame allocations.
    private val analysisWindowSize = 2048
    private val analysisRing = FloatArray(analysisWindowSize)
    private val analysisScratch = FloatArray(analysisWindowSize)
    private var analysisWrite = 0
    private var analysisCount = 0
    private var analysisTicks = 0
    private var pitchTracker: KamweflexPitchTracker? = null
    private val shiftRingSize = 4096
    private val shiftRings = Array(8) { FloatArray(shiftRingSize) }
    private val shiftWrites = IntArray(8)
    private var shiftSampleCounter = 0L
    @Volatile private var currentShiftSemitones = 0f
    private val grainSize = 1024
    private val grainHop = grainSize / 2
    private val grainLatency = grainSize

    fun updateSettings(
        reverb: Float,
        delay: Float,
        delayMs: Int = 220,
        feedbackAmount: Float = 0.18f,
        tuneEnabled: Boolean = false,
        tuneStrength: Float = 0.85f,
        rootNote: Int = 0,
        majorScale: Boolean = true,
        retune: Float = 0.72f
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
        if (!tuneEnabled) currentShiftSemitones = 0f
    }

    override fun getName(): String = "Kamweflex Live Voice Studio"

    override fun isEnabled(): Boolean =
        reverbMix > 0.001f || delayMix > 0.001f || autoTuneEnabled

    override fun initializeAudioProcessing(sampleRateHz: Int, numChannels: Int) {
        this.sampleRateHz = sampleRateHz.coerceIn(8_000, 96_000)
        delayCapacity = max(2, (this.sampleRateHz * 0.65f).toInt())
        delayLines = Array(8) { FloatArray(delayCapacity) }
        writePositions = IntArray(8)
        for (ring in shiftRings) ring.fill(0f)
        shiftWrites.fill(0)
        analysisRing.fill(0f)
        analysisWrite = 0
        analysisCount = 0
        analysisTicks = 0
        shiftSampleCounter = 0L
        currentShiftSemitones = 0f
        pitchTracker = KamweflexPitchTracker(this.sampleRateHz)
    }

    override fun resetAudioProcessing(newRate: Int) {
        initializeAudioProcessing(newRate, 1)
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
        val targetShift = if (detectedMidi != null && autoTuneEnabled) {
            val targetMidi = tracker.nearestScaleNote(detectedMidi, scaleMask())
            ((targetMidi - detectedMidi).toFloat() * autoTuneStrength).coerceIn(-6f, 6f)
        } else {
            0f
        }
        // Higher retune speed follows the target more quickly; low values glide naturally.
        val smoothing = (0.08f + retuneSpeed * 0.72f).coerceIn(0.08f, 0.80f)
        currentShiftSemitones += (targetShift - currentShiftSemitones) * smoothing
    }

    private fun readInterpolated(ring: FloatArray, position: Float): Float {
        var p = position
        while (p < 0f) p += shiftRingSize
        while (p >= shiftRingSize) p -= shiftRingSize
        val i0 = floor(p).toInt()
        val i1 = (i0 + 1) % shiftRingSize
        val fraction = p - i0
        return ring[i0] + (ring[i1] - ring[i0]) * fraction
    }

    private fun pitchShiftSample(band: Int, input: Float, ratio: Float, sampleCounter: Long): Float {
        val ring = shiftRings[band]
        var write = shiftWrites[band]
        ring[write] = input
        val phase = (sampleCounter % grainSize).toInt()
        val phase2 = (phase + grainHop) % grainSize
        val offset1 = (phase - grainHop) * (ratio - 1f)
        val offset2 = (phase2 - grainHop) * (ratio - 1f)
        val base = write - grainLatency.toFloat()
        val sample1 = readInterpolated(ring, base + offset1)
        val sample2 = readInterpolated(ring, base + offset2)
        val blend = (0.5f - 0.5f * cos((2.0 * PI * phase / grainSize).toFloat())).coerceIn(0f, 1f)
        val output = sample1 * blend + sample2 * (1f - blend)
        write++
        if (write >= shiftRingSize) write = 0
        shiftWrites[band] = write
        return output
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
        val dryWetReverb = reverbMix
        val dryWetDelay = delayMix
        val delaySamples = (sampleRateHz * delayTimeMs / 1000).coerceIn(1, delayCapacity - 1)
        val fb = feedback
        val tap1 = (sampleRateHz * 0.031f).toInt().coerceIn(1, delayCapacity - 1)
        val tap2 = (sampleRateHz * 0.047f).toInt().coerceIn(1, delayCapacity - 1)
        val tap3 = (sampleRateHz * 0.061f).toInt().coerceIn(1, delayCapacity - 1)
        val tap4 = (sampleRateHz * 0.079f).toInt().coerceIn(1, delayCapacity - 1)

        for (frame in 0 until framesPerBand) {
            val firstBandInput = data.getFloat(start + frame * 4).takeIf { it.isFinite() } ?: 0f
            if (autoTuneEnabled) updatePitchTarget(firstBandInput)
        }
        val ratio = if (autoTuneEnabled) {
            2.0.pow((currentShiftSemitones / 12f).toDouble()).toFloat().coerceIn(0.7071f, 1.4142f)
        } else 1f

        for (band in 0 until bands) {
            val line = delayLines[band]
            var write = writePositions[band]
            val bandStart = start + band * framesPerBand * 4
            for (frame in 0 until framesPerBand) {
                val offset = bandStart + frame * 4
                val input = data.getFloat(offset).takeIf { it.isFinite() } ?: 0f
                val tuned = if (autoTuneEnabled) pitchShiftSample(band, input, ratio, shiftSampleCounter + frame) else input
                val delayed = line[(write - delaySamples + delayCapacity) % delayCapacity]
                val room = (
                    line[(write - tap1 + delayCapacity) % delayCapacity] +
                    line[(write - tap2 + delayCapacity) % delayCapacity] +
                    line[(write - tap3 + delayCapacity) % delayCapacity] +
                    line[(write - tap4 + delayCapacity) % delayCapacity]
                ) * 0.25f
                val echo = delayed * dryWetDelay
                val ambience = room * dryWetReverb
                val output = (tuned * (1f - dryWetReverb - dryWetDelay * 0.45f) + echo + ambience)
                    .coerceIn(-1.0f, 1.0f)
                line[write] = (tuned + delayed * fb + room * (0.10f + dryWetReverb * 0.25f))
                    .coerceIn(-1.0f, 1.0f)
                data.putFloat(offset, output)
                write++
                if (write >= delayCapacity) write = 0
            }
            writePositions[band] = write
        }
        if (autoTuneEnabled) shiftSampleCounter += framesPerBand
    }
}

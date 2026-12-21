package com.kamweflex.app.live

import io.livekit.android.audio.AudioProcessorInterface
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.max
import kotlin.math.min

/**
 * Lightweight capture-side ambience for LiveKit stage microphones.
 *
 * The processor uses the Float32 capture buffer supplied by LiveKit's external
 * audio processing hook. Delay and reverb are deliberately subtle by default.
 * All settings are volatile because the UI thread updates them while the
 * WebRTC audio thread processes 10 ms frames.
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

    @Volatile private var sampleRateHz: Int = 48_000
    private var delayLines: Array<FloatArray> = emptyArray()
    private var writePositions: IntArray = IntArray(8)
    private var delayCapacity: Int = 1

    fun updateSettings(reverb: Float, delay: Float, delayMs: Int = 220, feedbackAmount: Float = 0.18f) {
        reverbMix = reverb.coerceIn(0f, 0.22f)
        delayMix = delay.coerceIn(0f, 0.30f)
        delayTimeMs = delayMs.coerceIn(80, 480)
        feedback = feedbackAmount.coerceIn(0f, 0.35f)
    }

    override fun getName(): String = "Kamweflex Live Voice Ambience"

    override fun isEnabled(): Boolean = reverbMix > 0.001f || delayMix > 0.001f

    override fun initializeAudioProcessing(sampleRateHz: Int, numChannels: Int) {
        this.sampleRateHz = sampleRateHz.coerceIn(8_000, 96_000)
        delayCapacity = max(2, (this.sampleRateHz * 0.65f).toInt())
        // LiveKit currently supplies three split bands on the Android capture path.
        // Eight independent rings leave headroom for future channel/band layouts.
        delayLines = Array(8) { FloatArray(delayCapacity) }
        writePositions = IntArray(8)
    }

    override fun resetAudioProcessing(newRate: Int) {
        initializeAudioProcessing(newRate, 1)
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

        for (band in 0 until bands) {
            val line = delayLines[band]
            var write = writePositions[band]
            val bandStart = start + band * framesPerBand * 4
            for (frame in 0 until framesPerBand) {
                val offset = bandStart + frame * 4
                val input = data.getFloat(offset).takeIf { it.isFinite() } ?: 0f
                val delayed = line[(write - delaySamples + delayCapacity) % delayCapacity]
                val room = (
                    line[(write - tap1 + delayCapacity) % delayCapacity] +
                    line[(write - tap2 + delayCapacity) % delayCapacity] +
                    line[(write - tap3 + delayCapacity) % delayCapacity] +
                    line[(write - tap4 + delayCapacity) % delayCapacity]
                ) * 0.25f

                val echo = delayed * dryWetDelay
                val ambience = room * dryWetReverb
                val output = (input * (1f - dryWetReverb - dryWetDelay * 0.45f) + echo + ambience)
                    .coerceIn(-1.0f, 1.0f)
                line[write] = (input + delayed * fb + room * (0.10f + dryWetReverb * 0.25f))
                    .coerceIn(-1.0f, 1.0f)
                data.putFloat(offset, output)
                write++
                if (write >= delayCapacity) write = 0
            }
            writePositions[band] = write
        }
    }
}

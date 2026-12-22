package com.kamweflex.app.live

import androidx.test.ext.junit.runners.AndroidJUnit4
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class KamweflexAutoTuneAudioInstrumentedTest {
    @Test
    fun autoTuneChangesTheActualPcmPitchTowardTheSelectedScaleNote() {
        val sampleRate = 48_000
        val inputFrequency = 452.0
        val totalSamples = sampleRate * 2
        val chunkFrames = 480
        val processor = KamweflexLiveVoiceEffectsProcessor()
        processor.initializeAudioProcessing(sampleRate, 1)
        processor.updateSettings(
            reverb = 0f,
            delay = 0f,
            tuneEnabled = true,
            tuneStrength = 1f,
            rootNote = 0,
            majorScale = true,
            retune = 1f
        )

        val output = FloatArray(totalSamples)
        var sampleOffset = 0
        while (sampleOffset < totalSamples) {
            val buffer = ByteBuffer.allocateDirect(chunkFrames * 4)
                .order(ByteOrder.nativeOrder())
            for (frame in 0 until chunkFrames) {
                val sample = (0.30 * sin(
                    2.0 * PI * inputFrequency * (sampleOffset + frame) / sampleRate
                )).toFloat()
                buffer.putFloat(sample)
            }
            buffer.flip()
            processor.processAudio(1, chunkFrames, buffer)
            buffer.position(0)
            for (frame in 0 until chunkFrames) {
                output[sampleOffset + frame] = buffer.getFloat()
            }
            sampleOffset += chunkFrames
        }

        assertTrue("The native pitch engine must initialize", processor.autoTuneEngineReady.value)
        val steadyState = output.copyOfRange(sampleRate, totalSamples)
        val correctedFrequency = KamweflexPitchTracker(sampleRate).estimateFrequency(steadyState)
        assertNotNull("Processed PCM must contain a measurable voice pitch", correctedFrequency)
        assertTrue(
            "452 Hz should be corrected toward A4 (440 Hz); got $correctedFrequency Hz",
            abs((correctedFrequency ?: 0f) - 440f) < 3f
        )
    }

    @Test
    fun voicePitchShiftCanRaiseVocalRegisterWithAutoTuneOff() {
        val sampleRate = 48_000
        val inputFrequency = 220.0
        val totalSamples = sampleRate * 2
        val chunkFrames = 480
        val processor = KamweflexLiveVoiceEffectsProcessor()
        processor.initializeAudioProcessing(sampleRate, 1)
        processor.updateSettings(
            reverb = 0f,
            delay = 0f,
            tuneEnabled = false,
            pitchShiftSemitones = 12f
        )

        val output = FloatArray(totalSamples)
        var sampleOffset = 0
        while (sampleOffset < totalSamples) {
            val buffer = ByteBuffer.allocateDirect(chunkFrames * 4)
                .order(ByteOrder.nativeOrder())
            for (frame in 0 until chunkFrames) {
                buffer.putFloat(
                    (0.30 * sin(2.0 * PI * inputFrequency * (sampleOffset + frame) / sampleRate)).toFloat()
                )
            }
            buffer.flip()
            processor.processAudio(1, chunkFrames, buffer)
            buffer.position(0)
            for (frame in 0 until chunkFrames) output[sampleOffset + frame] = buffer.getFloat()
            sampleOffset += chunkFrames
        }

        val measured = KamweflexPitchTracker(sampleRate).estimateFrequency(
            output.copyOfRange(sampleRate, totalSamples)
        )
        assertNotNull("Pitch-shifted PCM must contain a measurable voice pitch", measured)
        assertTrue(
            "A +12 semitone voice shift should raise 220 Hz toward 440 Hz; got $measured Hz",
            abs((measured ?: 0f) - 440f) < 5f
        )
    }

    @Test
    fun autotuneOffKeepsTheOriginalMicrophonePitch() {
        val sampleRate = 48_000
        val inputFrequency = 452.0
        val totalSamples = sampleRate
        val chunkFrames = 480
        val processor = KamweflexLiveVoiceEffectsProcessor()
        processor.initializeAudioProcessing(sampleRate, 1)
        processor.updateSettings(
            reverb = 0f,
            delay = 0f,
            tuneEnabled = false,
            tuneStrength = 1f,
            rootNote = 0,
            majorScale = true,
            retune = 1f
        )

        val output = FloatArray(totalSamples)
        var sampleOffset = 0
        while (sampleOffset < totalSamples) {
            val buffer = ByteBuffer.allocateDirect(chunkFrames * 4)
                .order(ByteOrder.nativeOrder())
            for (frame in 0 until chunkFrames) {
                buffer.putFloat(
                    (0.30 * sin(2.0 * PI * inputFrequency * (sampleOffset + frame) / sampleRate)).toFloat()
                )
            }
            buffer.flip()
            processor.processAudio(1, chunkFrames, buffer)
            buffer.position(0)
            for (frame in 0 until chunkFrames) output[sampleOffset + frame] = buffer.getFloat()
            sampleOffset += chunkFrames
        }

        val measured = KamweflexPitchTracker(sampleRate).estimateFrequency(
            output.copyOfRange(sampleRate / 2, totalSamples)
        )
        assertNotNull(measured)
        assertTrue(
            "AutoTune OFF must pass through the original pitch; got $measured Hz",
            abs((measured ?: 0f) - inputFrequency.toFloat()) < 3f
        )
        assertFalse("Native pitch engine should stay off when AutoTune is OFF", processor.autoTuneEngineReady.value)
    }
}

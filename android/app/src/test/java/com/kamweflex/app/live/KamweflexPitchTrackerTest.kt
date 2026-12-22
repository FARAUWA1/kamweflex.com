package com.kamweflex.app.live

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.sin

class KamweflexPitchTrackerTest {
    @Test fun detects440HzTone() {
        val rate = 48_000
        val samples = FloatArray(4096) { i -> (0.4 * sin(2.0 * PI * 440.0 * i / rate)).toFloat() }
        val frequency = KamweflexPitchTracker(rate).estimateFrequency(samples)
        assertEquals(440f, frequency ?: 0f, 4f)
    }

    @Test fun rejectsSilence() {
        assertNull(KamweflexPitchTracker(48_000).estimateFrequency(FloatArray(4096)))
    }

    @Test fun snapsToNearestScalePitchClass() {
        val tracker = KamweflexPitchTracker(48_000)
        // C major pitch classes: C, D, E, F, G, A, B.
        val cMajor = (1 shl 0) or (1 shl 2) or (1 shl 4) or (1 shl 5) or
            (1 shl 7) or (1 shl 9) or (1 shl 11)
        // D (MIDI 62) is already in C major, so it must remain unchanged.
        assertEquals(62, tracker.nearestScaleNote(62, cMajor))
        // C# (MIDI 61) is exactly between C and D; ties prefer the lower note.
        assertEquals(60, tracker.nearestScaleNote(61, cMajor))
    }
    @Test fun autoTuneCorrectsCentsDriftWithinTheSameScaleNote() {
        val rate = 48_000
        val inputFrequency = 445.0 // A4, approximately 19.6 cents sharp.
        val processor = KamweflexLiveVoiceEffectsProcessor()
        processor.initializeAudioProcessing(rate, 1)
        processor.updateSettings(
            reverb = 0f,
            delay = 0f,
            tuneEnabled = true,
            tuneStrength = 1f,
            rootNote = 0,
            majorScale = true,
            retune = 1f
        )

        val output = FloatArray(rate)
        val chunkSize = 480
        var sampleIndex = 0
        while (sampleIndex < output.size) {
            val buffer = java.nio.ByteBuffer.allocateDirect(chunkSize * 4)
                .order(java.nio.ByteOrder.nativeOrder())
            for (i in 0 until chunkSize) {
                val sample = (0.35 * kotlin.math.sin(
                    2.0 * PI * inputFrequency * (sampleIndex + i) / rate
                )).toFloat()
                buffer.putFloat(sample)
            }
            buffer.flip()
            processor.processAudio(1, chunkSize, buffer)
            buffer.position(0)
            for (i in 0 until chunkSize) output[sampleIndex + i] = buffer.getFloat()
            sampleIndex += chunkSize
        }

        val measured = KamweflexPitchTracker(rate).estimateFrequency(output.copyOfRange(rate / 2, rate))
        assertNotNull("AutoTune output should retain a measurable vocal pitch", measured)
        assertTrue(
            "AutoTune should move a sharp A4 closer to 440 Hz; measured=$measured",
            kotlin.math.abs((measured ?: inputFrequency.toFloat()) - 440f) <
                kotlin.math.abs(inputFrequency.toFloat() - 440f)
        )
    }

}

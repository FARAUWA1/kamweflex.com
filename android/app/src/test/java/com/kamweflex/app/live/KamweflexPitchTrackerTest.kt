package com.kamweflex.app.live

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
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
        val cMajor = (1 shl 0) or (1 shl 2) or (1 shl 4) or (1 shl 5) or
            (1 shl 7) or (1 shl 9) or (1 shl 11)
        assertEquals(62, tracker.nearestScaleNote(62, cMajor))
        assertEquals(60, tracker.nearestScaleNote(61, cMajor))
    }

    @Test fun autotuneCorrectsCentsDriftInsideAnAllowedScaleNote() {
        val shift = calculateAutoTuneSemitoneShift(
            frequencyHz = 445f,
            targetMidi = 69, // A4 in C major.
            strength = 1f
        )
        assertTrue("A4 at 445 Hz should receive a real downward correction", shift < -0.15f)
        assertTrue("Correction should be fractional, not only whole semitones", shift > -0.25f)
        assertEquals(0f, calculateAutoTuneSemitoneShift(0f, 69, 1f), 0f)
    }
}

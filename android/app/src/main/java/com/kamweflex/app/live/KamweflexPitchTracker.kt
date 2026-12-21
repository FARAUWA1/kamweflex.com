package com.kamweflex.app.live

import kotlin.math.abs
import kotlin.math.ln
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Allocation-free YIN-style monophonic pitch estimator for voice-effect analysis.
 *
 * Call with a stable, windowed mono sample buffer (normally 20–40 ms or more).
 * Returns null for silence, low-energy input, or an unconfident estimate.
 * This class detects pitch only; it does not itself shift/correct audio.
 */
internal class KamweflexPitchTracker(
    private val sampleRateHz: Int,
    private val minFrequencyHz: Float = 70f,
    private val maxFrequencyHz: Float = 1000f,
    private val confidenceThreshold: Float = 0.82f
) {
    private val minTau = (sampleRateHz / maxFrequencyHz).toInt().coerceAtLeast(2)
    private val maxTau: Int
    private val difference: FloatArray

    init {
        require(sampleRateHz in 8_000..96_000)
        require(minFrequencyHz > 0f && maxFrequencyHz > minFrequencyHz)
        maxTau = (sampleRateHz / minFrequencyHz).toInt().coerceAtLeast(minTau + 1)
        difference = FloatArray(maxTau + 1)
    }

    /** Returns estimated fundamental frequency in Hz, or null when confidence is insufficient. */
    fun estimateFrequency(samples: FloatArray, length: Int = samples.size): Float? {
        val size = length.coerceIn(0, samples.size)
        if (size <= maxTau + 2) return null

        var energy = 0.0
        for (i in 0 until size) {
            val sample = samples[i].takeIf { it.isFinite() } ?: 0f
            energy += sample * sample
        }
        if (energy / size < 0.00002) return null

        val limit = minOf(maxTau, size / 2)
        difference[0] = 0f
        for (tau in 1..limit) {
            var sum = 0.0
            val end = size - tau
            for (i in 0 until end) {
                val a = samples[i].takeIf { it.isFinite() } ?: 0f
                val b = samples[i + tau].takeIf { it.isFinite() } ?: 0f
                val delta = a - b
                sum += delta * delta
            }
            difference[tau] = sum.toFloat()
        }

        var running = 0.0
        for (tau in 1..limit) {
            running += difference[tau]
            difference[tau] = if (running <= 1e-12) {
                1f
            } else {
                (difference[tau].toDouble() * tau.toDouble() / running)
                    .toFloat()
                    .coerceIn(0f, 2f)
            }
        }

        var selectedTau = -1
        var tau = minTau
        while (tau <= limit) {
            if (difference[tau] < (1f - confidenceThreshold)) {
                while (tau + 1 <= limit && difference[tau + 1] < difference[tau]) tau++
                selectedTau = tau
                break
            }
            tau++
        }
        if (selectedTau < 0) return null

        // Parabolic interpolation reduces quantisation error between adjacent lag values.
        val left = difference[(selectedTau - 1).coerceAtLeast(1)]
        val center = difference[selectedTau]
        val right = difference[(selectedTau + 1).coerceAtMost(limit)]
        val denominator = 2f * (2f * center - right - left)
        val correction = if (abs(denominator) > 1e-8f) (right - left) / denominator else 0f
        val refinedTau = selectedTau.toFloat() + correction.coerceIn(-1f, 1f)
        if (refinedTau <= 0f) return null
        return (sampleRateHz.toFloat() / refinedTau)
            .takeIf { it.isFinite() && it in minFrequencyHz..maxFrequencyHz }
    }

    /** Converts a detected frequency to the nearest equal-tempered MIDI note number. */
    fun frequencyToMidi(frequencyHz: Float): Int? {
        if (!frequencyHz.isFinite() || frequencyHz <= 0f) return null
        return (69.0 + 12.0 * ln(frequencyHz.toDouble() / 440.0) / ln(2.0)).roundToInt()
            .takeIf { it in 0..127 }
    }

    /** Finds the nearest MIDI note in a 12-bit pitch-class scale mask. */
    fun nearestScaleNote(midiNote: Int, scaleMask: Int, preferLowerOnTie: Boolean = true): Int {
        require(midiNote in 0..127)
        require(scaleMask in 1..0xFFF)
        var best = midiNote
        var bestDistance = Int.MAX_VALUE
        for (candidate in (midiNote - 12).coerceAtLeast(0)..(midiNote + 12).coerceAtMost(127)) {
            val pitchClass = candidate % 12
            if ((scaleMask and (1 shl pitchClass)) == 0) continue
            val distance = abs(candidate - midiNote)
            if (distance < bestDistance ||
                (distance == bestDistance && preferLowerOnTie && candidate < best)
            ) {
                best = candidate
                bestDistance = distance
            }
        }
        return best
    }

    fun midiToFrequency(midiNote: Int): Float {
        require(midiNote in 0..127)
        return (440.0 * 2.0.pow((midiNote - 69) / 12.0)).toFloat()
    }
}

private fun Double.pow(exponent: Double): Double = kotlin.math.exp(this * exponent)

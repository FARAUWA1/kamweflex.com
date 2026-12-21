package com.kamweflex.app.live

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.os.Process
import androidx.core.content.ContextCompat
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max

/**
 * Private, local microphone monitor for Voice Effects Studio.
 * This recorder is deliberately independent of LiveKit and is stopped before
 * a broadcast is started. It feeds the same DSP implementation/settings as live.
 */
class KamweflexVoiceMicTest(context: Context) {
    private val appContext = context.applicationContext
    private val running = AtomicBoolean(false)
    @Volatile private var worker: Thread? = null
    @Volatile private var recorder: AudioRecord? = null
    @Volatile private var player: AudioTrack? = null
    @Volatile private var audioManager: AudioManager? = null
    private val processor = KamweflexLiveVoiceEffectsProcessor()

    @Synchronized
    fun start(
        reverb: Float,
        delay: Float,
        delayMs: Int,
        tuneEnabled: Boolean,
        tuneStrength: Float,
        rootNote: Int,
        majorScale: Boolean,
        retune: Float
    ): Boolean {
        if (running.get()) {
            update(reverb, delay, delayMs, tuneEnabled, tuneStrength, rootNote, majorScale, retune)
            return true
        }
        if (ContextCompat.checkSelfPermission(appContext, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return false

        val rate = 48_000
        val minIn = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        val minOut = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
        if (minIn <= 0 || minOut <= 0) return false
        val chunkSamples = max(480, max(minIn, minOut) / 2)
        val input = runCatching {
            AudioRecord(
                MediaRecorder.AudioSource.MIC, rate,
                AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT,
                max(minIn * 2, chunkSamples * 2)
            )
        }.getOrNull() ?: return false
        if (input.state != AudioRecord.STATE_INITIALIZED) {
            input.release()
            return false
        }
        val output = runCatching {
            AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setSampleRate(rate)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()
                )
                .setTransferMode(AudioTrack.MODE_STREAM)
                .setBufferSizeInBytes(max(minOut * 2, chunkSamples * 2))
                .build()
        }.getOrNull() ?: run { input.release(); return false }
        if (output.state != AudioTrack.STATE_INITIALIZED) {
            input.release()
            output.release()
            return false
        }

        processor.initializeAudioProcessing(rate, 1)
        update(reverb, delay, delayMs, tuneEnabled, tuneStrength, rootNote, majorScale, retune)
        recorder = input
        player = output
        audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        running.set(true)
        val thread = Thread({
            Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)
            val shorts = ShortArray(chunkSamples)
            val floatBuffer = ByteBuffer.allocateDirect(chunkSamples * 4).order(ByteOrder.nativeOrder())
            val audioManagerLocal = audioManager
            val oldMode = audioManagerLocal?.mode ?: AudioManager.MODE_NORMAL
            try {
                audioManagerLocal?.mode = AudioManager.MODE_IN_COMMUNICATION
                // Android routes to a connected wired/Bluetooth headset when available;
                // otherwise the normal communication output is the phone speaker/earpiece.
                input.startRecording()
                output.play()
                while (running.get()) {
                    val count = input.read(shorts, 0, shorts.size, AudioRecord.READ_BLOCKING)
                    if (count <= 0) continue
                    floatBuffer.clear()
                    for (i in 0 until count) floatBuffer.putFloat(shorts[i] / 32768f)
                    floatBuffer.flip()
                    processor.processAudio(1, count, floatBuffer)
                    floatBuffer.position(0)
                    for (i in 0 until count) {
                        val sample = (floatBuffer.getFloat() * 32767f).toInt().coerceIn(-32768, 32767)
                        shorts[i] = sample.toShort()
                    }
                    output.write(shorts, 0, count, AudioTrack.WRITE_BLOCKING)
                }
            } catch (_: Throwable) {
                // A route change or device audio failure ends this private test safely.
            } finally {
                runCatching { input.stop() }
                runCatching { output.pause() }
                runCatching { output.flush() }
                runCatching { output.stop() }
                runCatching { audioManagerLocal?.mode = oldMode }
                input.release()
                output.release()
                recorder = null
                player = null
                running.set(false)
            }
        }, "Kamweflex-Voice-Mic-Test")
        worker = thread
        thread.start()
        return true
    }

    fun update(
        reverb: Float, delay: Float, delayMs: Int,
        tuneEnabled: Boolean, tuneStrength: Float, rootNote: Int,
        majorScale: Boolean, retune: Float
    ) {
        processor.updateSettings(
            reverb = reverb, delay = delay, delayMs = delayMs,
            tuneEnabled = tuneEnabled, tuneStrength = tuneStrength,
            rootNote = rootNote, majorScale = majorScale, retune = retune
        )
    }

    @Synchronized
    fun stop() {
        if (!running.getAndSet(false)) return
        runCatching { recorder?.stop() }
        runCatching { player?.pause() }
        val thread = worker
        if (thread !== Thread.currentThread()) runCatching { thread?.join(700) }
        worker = null
        recorder = null
        player = null
        audioManager = null
    }

    fun isRunning(): Boolean = running.get()
}
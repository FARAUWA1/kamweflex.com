package com.kamweflex.app.live

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.os.Build
import android.os.Process
import androidx.core.content.ContextCompat
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max

/**
 * Private, local microphone monitor for Voice Effects Studio.
 *
 * Uses the same DSP processor as the live publisher. It prefers Bluetooth or wired
 * headsets, but also supports the built-in phone microphone and speaker. The latter
 * enables Android's communication-mode echo cancellation to reduce acoustic feedback.
 */
class KamweflexVoiceMicTest(
    context: Context,
    private val processor: KamweflexLiveVoiceEffectsProcessor
) {
    private val appContext = context.applicationContext
    private val running = AtomicBoolean(false)
    @Volatile private var worker: Thread? = null
    @Volatile private var recorder: AudioRecord? = null
    @Volatile private var player: AudioTrack? = null
    @Volatile private var audioManager: AudioManager? = null

    @Synchronized
    fun start(
        reverb: Float,
        delay: Float,
        delayMs: Int,
        tuneEnabled: Boolean,
        tuneStrength: Float,
        rootNote: Int,
        majorScale: Boolean,
        retune: Float,
        pitchShiftSemitones: Float = 0f
    ): Boolean {
        if (running.get()) {
            update(reverb, delay, delayMs, tuneEnabled, tuneStrength, rootNote, majorScale, retune, pitchShiftSemitones)
            return true
        }
        if (ContextCompat.checkSelfPermission(appContext, Manifest.permission.RECORD_AUDIO) !=
            PackageManager.PERMISSION_GRANTED
        ) return false

        // Try common device-native rates instead of failing on phones that do not
        // support a 48 kHz mono record/playback pair.
        var selectedRate = 0
        var minInputBytes = 0
        var minOutputBytes = 0
        var input: AudioRecord? = null
        var output: AudioTrack? = null
        val chunkSamples = 960 // 20 ms at 48 kHz; bounded latency at fallback rates too.

        for (candidateRate in intArrayOf(48_000, 44_100, 16_000)) {
            val candidateMinInput = AudioRecord.getMinBufferSize(
                candidateRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
            )
            val candidateMinOutput = AudioTrack.getMinBufferSize(
                candidateRate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT
            )
            if (candidateMinInput <= 0 || candidateMinOutput <= 0) continue

            val candidateInput = runCatching {
                AudioRecord(
                    MediaRecorder.AudioSource.VOICE_COMMUNICATION,
                    candidateRate,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    max(candidateMinInput * 2, chunkSamples * 4)
                )
            }.getOrNull() ?: continue

            if (candidateInput.state != AudioRecord.STATE_INITIALIZED) {
                candidateInput.release()
                continue
            }

            val candidateOutput = runCatching {
                AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build()
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setSampleRate(candidateRate)
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build()
                    )
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .setBufferSizeInBytes(max(candidateMinOutput * 2, chunkSamples * 2))
                    .build()
            }.getOrNull()

            if (candidateOutput == null || candidateOutput.state != AudioTrack.STATE_INITIALIZED) {
                candidateInput.release()
                candidateOutput?.release()
                continue
            }

            selectedRate = candidateRate
            minInputBytes = candidateMinInput
            minOutputBytes = candidateMinOutput
            input = candidateInput
            output = candidateOutput
            break
        }

        val activeInput = input ?: return false
        val activeOutput = output ?: run {
            activeInput.release()
            return false
        }
        if (selectedRate == 0 || minInputBytes <= 0 || minOutputBytes <= 0) {
            activeInput.release()
            activeOutput.release()
            return false
        }

        processor.initializeAudioProcessing(selectedRate, 1)
        update(reverb, delay, delayMs, tuneEnabled, tuneStrength, rootNote, majorScale, retune, pitchShiftSemitones)
        // Load the native DSP before the real-time capture loop starts.
        if (tuneEnabled) processor.prepareAutoTuneEngine(1)
        recorder = activeInput
        player = activeOutput
        audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        running.set(true)

        val ready = CountDownLatch(1)
        val startupFailed = AtomicBoolean(false)
        val thread = Thread({
            Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)
            val shorts = ShortArray(chunkSamples)
            val floatBuffer = ByteBuffer.allocateDirect(chunkSamples * 4).order(ByteOrder.nativeOrder())
            val manager = audioManager
            val previousMode = manager?.mode ?: AudioManager.MODE_NORMAL
            @Suppress("DEPRECATION")
            val previousSpeakerphone = manager?.isSpeakerphoneOn ?: false
            var communicationDeviceSelected = false
            var bluetoothScoStarted = false
            var headsetRouteSelected = false
            var preferredPlaybackDeviceSelected = false
            var echoCanceler: AcousticEchoCanceler? = null
            var startupReported = false

            try {
                manager?.mode = AudioManager.MODE_IN_COMMUNICATION

                // Prefer a real Bluetooth or wired communication headset when Android exposes one.
                if (manager != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val communicationDevices = runCatching {
                        manager.availableCommunicationDevices
                    }.getOrDefault(emptyList())

                    val headset = communicationDevices.firstOrNull {
                        it.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                            it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                    } ?: communicationDevices.firstOrNull {
                        it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                            it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                            it.type == AudioDeviceInfo.TYPE_USB_HEADSET
                    }

                    if (headset != null) {
                        communicationDeviceSelected = runCatching {
                            manager.setCommunicationDevice(headset)
                        }.getOrDefault(false)
                        headsetRouteSelected = communicationDeviceSelected
                    }
                } else if (manager != null) {
                    @Suppress("DEPRECATION")
                    if (manager.isBluetoothScoAvailableOffCall) {
                        bluetoothScoStarted = runCatching {
                            manager.startBluetoothSco()
                            manager.isBluetoothScoOn = true
                            true
                        }.getOrDefault(false)
                        headsetRouteSelected = bluetoothScoStarted
                    }
                }

                // Playback-only Bluetooth headphones use the phone microphone.
                // Keep this attempt ahead of the built-in speaker fallback.
                if (!communicationDeviceSelected && !bluetoothScoStarted) {
                    val outputs: List<AudioDeviceInfo> = runCatching {
                        if (manager != null) {
                            manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS).toList()
                        } else {
                            emptyList()
                        }
                    }.getOrDefault(emptyList<AudioDeviceInfo>())
                    val bluetoothOutput = outputs.firstOrNull {
                        it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                    }
                    val wiredOutput = outputs.firstOrNull {
                        it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                            it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                            it.type == AudioDeviceInfo.TYPE_USB_HEADSET
                    }
                    if (bluetoothOutput != null) {
                        preferredPlaybackDeviceSelected = runCatching {
                            activeOutput.setPreferredDevice(bluetoothOutput)
                        }.getOrDefault(false)
                        headsetRouteSelected = preferredPlaybackDeviceSelected
                    } else if (wiredOutput != null) {
                        headsetRouteSelected = true
                    } else if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                        @Suppress("DEPRECATION")
                        runCatching { manager?.isSpeakerphoneOn = true }
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        val speaker = runCatching {
                            manager?.availableCommunicationDevices?.firstOrNull {
                                it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                            }
                        }.getOrNull()
                        if (speaker != null) {
                            communicationDeviceSelected = runCatching {
                                manager?.setCommunicationDevice(speaker) == true
                            }.getOrDefault(false)
                        }
                        if (!communicationDeviceSelected) {
                            @Suppress("DEPRECATION")
                            runCatching { manager?.isSpeakerphoneOn = true }
                        }
                    }
                }

                activeInput.startRecording()
                if (activeInput.recordingState != AudioRecord.RECORDSTATE_RECORDING) {
                    throw IllegalStateException("Android did not start microphone capture")
                }

                // Echo cancellation is useful on the phone speaker, but can colour
                // a clean headset signal. Enable it only for speaker monitoring.
                if (!headsetRouteSelected && AcousticEchoCanceler.isAvailable()) {
                    echoCanceler = runCatching {
                        AcousticEchoCanceler.create(activeInput.audioSessionId)?.apply {
                            enabled = true
                        }
                    }.getOrNull()
                }

                activeOutput.play()
                if (activeOutput.playState != AudioTrack.PLAYSTATE_PLAYING) {
                    throw IllegalStateException("Android did not start processed audio playback")
                }

                ready.countDown()
                startupReported = true

                while (running.get()) {
                    val count = activeInput.read(shorts, 0, shorts.size, AudioRecord.READ_BLOCKING)
                    if (count < 0) throw IllegalStateException("Microphone read failed: $count")
                    if (count == 0) continue

                    floatBuffer.clear()
                    for (i in 0 until count) floatBuffer.putFloat(shorts[i] / 32768f)
                    floatBuffer.flip()

                    // Same DSP instance/settings as the audience-facing live publisher.
                    processor.processAudio(1, count, floatBuffer)

                    floatBuffer.position(0)
                    for (i in 0 until count) {
                        val sample = (floatBuffer.getFloat() * 32767f).toInt().coerceIn(-32768, 32767)
                        shorts[i] = sample.toShort()
                    }
                    val written = activeOutput.write(shorts, 0, count, AudioTrack.WRITE_BLOCKING)
                    if (written < 0) throw IllegalStateException("Processed audio playback failed: $written")
                }
            } catch (_: Throwable) {
                startupFailed.set(true)
            } finally {
                if (!startupReported) ready.countDown()
                runCatching { activeInput.stop() }
                runCatching { activeOutput.pause() }
                runCatching { activeOutput.flush() }
                runCatching { activeOutput.stop() }
                runCatching { activeOutput.setPreferredDevice(null) }
                runCatching { echoCanceler?.release() }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && communicationDeviceSelected) {
                    runCatching { manager?.clearCommunicationDevice() }
                } else if (bluetoothScoStarted) {
                    @Suppress("DEPRECATION")
                    runCatching {
                        manager?.isBluetoothScoOn = false
                        manager?.stopBluetoothSco()
                    }
                }
                @Suppress("DEPRECATION")
                runCatching { manager?.isSpeakerphoneOn = previousSpeakerphone }
                runCatching { manager?.mode = previousMode }

                runCatching { activeInput.release() }
                runCatching { activeOutput.release() }
                recorder = null
                player = null
                running.set(false)
            }
        }, "Kamweflex-Voice-Mic-Test")

        worker = thread
        thread.start()
        val started = runCatching { ready.await(2, TimeUnit.SECONDS) }.getOrDefault(false) &&
            !startupFailed.get() && running.get()
        if (!started) {
            stop()
            return false
        }
        return true
    }

    fun update(
        reverb: Float,
        delay: Float,
        delayMs: Int,
        tuneEnabled: Boolean,
        tuneStrength: Float,
        rootNote: Int,
        majorScale: Boolean,
        retune: Float,
        pitchShiftSemitones: Float = 0f
    ) {
        processor.updateSettings(
            reverb = reverb,
            delay = delay,
            delayMs = delayMs,
            tuneEnabled = tuneEnabled,
            tuneStrength = tuneStrength,
            rootNote = rootNote,
            majorScale = majorScale,
            retune = retune,
            pitchShiftSemitones = pitchShiftSemitones
        )
    }

    @Synchronized
    fun stop() {
        running.set(false)
        runCatching { recorder?.stop() }
        runCatching { player?.pause() }
        val activeWorker = worker
        if (activeWorker !== Thread.currentThread()) {
            runCatching { activeWorker?.join(1_500) }
        }
        worker = null
        recorder = null
        player = null
        audioManager = null
    }

    fun isRunning(): Boolean = running.get()
}

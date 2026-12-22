package com.kamweflex.app.live;

import io.github.neboyang.voicechanger.SoundTouch;

/**
 * Java boundary for the SoundTouch AAR. Keeping Kotlin metadata out of the
 * app's Kotlin compilation lets this project remain on its current Kotlin plugin.
 * Each instance is used only by the audio-processing thread.
 */
public final class SoundTouchBridge implements AutoCloseable {
    private final SoundTouch engine;

    public SoundTouchBridge(int sampleRateHz) {
        engine = new SoundTouch(sampleRateHz, 1);
    }

    public void setPitchSemiTones(float semitones) {
        engine.setPitchSemiTones(semitones);
    }

    public void putSamples(short[] samples, int frames) {
        engine.putSamples(samples, frames);
    }

    public int receiveSamples(short[] output) {
        return engine.receiveSamples(output);
    }

    @Override
    public void close() {
        engine.close();
    }
}

/**
 * Portrait Wide-FOV Camera Capture Utilities for Kamweflex Live TV.
 *
 * Mobile cameras natively have 4:3 physical sensors (3:4 when held portrait).
 * Requesting narrow 16:9 / 9:16 dimensions or default crop modes frequently forces
 * mobile browsers to digitally crop/zoom into the center of the face.
 * Requesting 3:4 portrait (720x960) with resizeMode: 'none' and resetting hardware
 * zoom to its widest capability preserves head + shoulders even at close range.
 */

export interface WidePortraitCameraOptions {
  deviceId?: string;
  facingMode?: 'user' | 'environment';
  includeAudio?: boolean;
  audioDeviceId?: string;
}

type ExtendedTrackConstraints = MediaTrackConstraints & {
  resizeMode?: 'none' | 'crop-and-scale';
};

type ExtendedCapabilities = MediaTrackCapabilities & {
  zoom?: { min?: number; max?: number; step?: number };
};

export async function applyWideFieldOfViewToVideoTrack(
  track: MediaStreamTrack | null | undefined
): Promise<void> {
  if (!track || track.kind !== 'video') return;
  try {
    const caps = (typeof track.getCapabilities === 'function'
      ? track.getCapabilities()
      : {}) as ExtendedCapabilities;

    const advancedConstraints: Record<string, unknown>[] = [];
    if (caps?.zoom && typeof caps.zoom.min === 'number' && Number.isFinite(caps.zoom.min)) {
      const minZoom = caps.zoom.min;
      const maxZoom = typeof caps.zoom.max === 'number' ? caps.zoom.max : minZoom;
      // Pick the widest field of view supported (clamp >= 0.55 to avoid extreme barrel distortion)
      const targetZoom = minZoom <= 1 ? Math.max(minZoom, 0.55) : minZoom;
      if (targetZoom <= maxZoom) {
        advancedConstraints.push({ zoom: targetZoom });
      }
    }

    const baseConstraints: ExtendedTrackConstraints = {
      aspectRatio: { ideal: 3 / 4 },
      resizeMode: 'none',
    };

    if (advancedConstraints.length > 0) {
      await track
        .applyConstraints({
          ...baseConstraints,
          advanced: advancedConstraints as MediaTrackConstraintSet[],
        })
        .catch(async () => {
          await track
            .applyConstraints({
              advanced: advancedConstraints as MediaTrackConstraintSet[],
            })
            .catch(() => {});
        });
    } else {
      await track.applyConstraints(baseConstraints).catch(() => {});
    }
  } catch {
    // Hardware zoom/resizeMode constraints not supported on all browsers; safe no-op
  }
}

export async function acquireWidePortraitCameraStream(
  opts: WidePortraitCameraOptions
): Promise<MediaStream> {
  const facing: 'user' | 'environment' = opts.facingMode === 'environment' ? 'environment' : 'user';
  const audioConstraint: boolean | MediaTrackConstraints = opts.includeAudio
    ? opts.audioDeviceId
      ? { deviceId: { exact: opts.audioDeviceId }, echoCancellation: true, noiseSuppression: true }
      : { echoCancellation: true, noiseSuppression: true }
    : false;

  const widePortraitVideo: ExtendedTrackConstraints = opts.deviceId
    ? {
        deviceId: { exact: opts.deviceId },
        aspectRatio: { ideal: 3 / 4 },
        width: { ideal: 720, max: 1440 },
        height: { ideal: 960, max: 1920 },
        resizeMode: 'none',
      }
    : {
        facingMode: { ideal: facing },
        aspectRatio: { ideal: 3 / 4 },
        width: { ideal: 720, max: 1440 },
        height: { ideal: 960, max: 1920 },
        resizeMode: 'none',
      };

  const standardPortraitVideo: MediaTrackConstraints = opts.deviceId
    ? {
        deviceId: { exact: opts.deviceId },
        width: { ideal: 720 },
        height: { ideal: 960 },
      }
    : {
        facingMode: facing,
        width: { ideal: 720 },
        height: { ideal: 960 },
      };

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: widePortraitVideo,
      audio: audioConstraint,
    });
  } catch {
    stream = await navigator.mediaDevices.getUserMedia({
      video: standardPortraitVideo,
      audio: audioConstraint,
    });
  }

  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack) {
    await applyWideFieldOfViewToVideoTrack(videoTrack);
  }

  return stream;
}

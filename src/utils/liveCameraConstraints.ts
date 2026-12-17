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
      // Use the device's minimum supported zoom ratio: that is the widest field of view available.
      const targetZoom = minZoom;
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

export interface VideoTrackZoomCapabilities {
  supported: boolean;
  min: number;
  max: number;
  step: number;
  current: number;
}

/** Read the camera's real hardware zoom range without assuming every browser exposes it. */
export function getVideoTrackZoomCapabilities(
  track: MediaStreamTrack | null | undefined
): VideoTrackZoomCapabilities {
  const fallback: VideoTrackZoomCapabilities = {
    supported: false,
    min: 1,
    max: 1,
    step: 0.1,
    current: 1,
  };
  if (!track || track.kind !== 'video') return fallback;

  try {
    const capabilities = (typeof track.getCapabilities === 'function'
      ? track.getCapabilities()
      : {}) as ExtendedCapabilities;
    const settings = (typeof track.getSettings === 'function'
      ? track.getSettings()
      : {}) as MediaTrackSettings & { zoom?: number };
    const zoom = capabilities.zoom;
    if (!zoom || typeof zoom.min !== 'number' || typeof zoom.max !== 'number') {
      return fallback;
    }
    const min = Number.isFinite(zoom.min) ? zoom.min : 1;
    const max = Number.isFinite(zoom.max) ? Math.max(min, zoom.max) : min;
    const step = typeof zoom.step === 'number' && Number.isFinite(zoom.step) && zoom.step > 0
      ? zoom.step
      : 0.1;
    const current = typeof settings.zoom === 'number' && Number.isFinite(settings.zoom)
      ? Math.min(max, Math.max(min, settings.zoom))
      : min;
    return { supported: max > min, min, max, step, current };
  } catch {
    return fallback;
  }
}

/** Apply a clamped hardware zoom value; unsupported devices safely remain unchanged. */
export async function setVideoTrackZoom(
  track: MediaStreamTrack | null | undefined,
  requestedZoom: number
): Promise<void> {
  if (!track || track.kind !== 'video' || !Number.isFinite(requestedZoom)) return;
  const capabilities = getVideoTrackZoomCapabilities(track);
  if (!capabilities.supported) return;
  const target = Math.min(capabilities.max, Math.max(capabilities.min, requestedZoom));
  try {
    await track.applyConstraints({
      advanced: [{ zoom: target } as MediaTrackConstraintSet],
    });
  } catch {
    // Hardware zoom is optional; unsupported constraints must not interrupt a live session.
  }
}

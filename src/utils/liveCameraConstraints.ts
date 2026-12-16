/**
 * Wide-field-of-view portrait capture for Kamweflex Live.
 *
 * Prefer a 9:16 1080x1920 camera mode (or 720x1280) when the device can provide it
 * without cropping. Some phone cameras only expose their uncropped 4:3 sensor mode;
 * in that case, preserve the wider 3:4 portrait source and let the 9:16 stage render
 * it with contain/fit rather than cropping the head and shoulders.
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

const PORTRAIT_9_16 = 9 / 16;
const PORTRAIT_3_4 = 3 / 4;

export interface VideoTrackZoomCapabilities {
  supported: boolean;
  min: number;
  max: number;
  step: number;
  current: number;
}

const DEFAULT_ZOOM_CAPABILITIES: VideoTrackZoomCapabilities = {
  supported: false,
  min: 1,
  max: 1,
  step: 0.1,
  current: 1,
};

export function getVideoTrackZoomCapabilities(
  track: MediaStreamTrack | null | undefined
): VideoTrackZoomCapabilities {
  if (!track || track.kind !== 'video') return { ...DEFAULT_ZOOM_CAPABILITIES };
  try {
    const caps = (typeof track.getCapabilities === 'function'
      ? track.getCapabilities()
      : {}) as ExtendedCapabilities;
    const zoom = caps.zoom;
    if (!zoom || typeof zoom.min !== 'number' || typeof zoom.max !== 'number') {
      return { ...DEFAULT_ZOOM_CAPABILITIES };
    }
    const settings = track.getSettings() as MediaTrackSettings & { zoom?: number };
    const min = zoom.min;
    const max = Math.max(min, zoom.max);
    const current = typeof settings.zoom === 'number'
      ? Math.min(max, Math.max(min, settings.zoom))
      : min;
    return {
      supported: max > min,
      min,
      max,
      step: typeof zoom.step === 'number' && zoom.step > 0 ? zoom.step : 0.1,
      current,
    };
  } catch {
    return { ...DEFAULT_ZOOM_CAPABILITIES };
  }
}

export async function setVideoTrackZoom(
  track: MediaStreamTrack | null | undefined,
  requestedZoom: number
): Promise<void> {
  if (!track || track.kind !== 'video' || !Number.isFinite(requestedZoom)) return;
  try {
    const caps = getVideoTrackZoomCapabilities(track);
    if (!caps.supported) return;
    const zoom = Math.min(caps.max, Math.max(caps.min, requestedZoom));
    await track.applyConstraints({
      advanced: [{ zoom } as MediaTrackConstraintSet],
    }).catch(async () => {
      await track.applyConstraints({ advanced: [{ zoom } as MediaTrackConstraintSet] });
    });
  } catch {
    // Unsupported zoom controls should not interrupt the live stream.
  }
}

export async function applyWideFieldOfViewToVideoTrack(
  track: MediaStreamTrack | null | undefined
): Promise<void> {
  if (!track || track.kind !== 'video') return;

  try {
    const caps = (typeof track.getCapabilities === 'function'
      ? track.getCapabilities()
      : {}) as ExtendedCapabilities;

    const minZoom = caps?.zoom?.min;
    if (typeof minZoom === 'number' && Number.isFinite(minZoom)) {
      const maxZoom = typeof caps.zoom?.max === 'number' ? caps.zoom.max : minZoom;
      if (minZoom <= maxZoom) {
        await track.applyConstraints({
          advanced: [{ zoom: minZoom } as MediaTrackConstraintSet],
        }).catch(() => undefined);
      }
    }

    // Do not force a new aspect ratio after capture: that can cause a browser to
    // crop the camera's wider sensor mode. Keep the source's actual aspect ratio.
    await track.applyConstraints({ resizeMode: 'none' } as ExtendedTrackConstraints)
      .catch(() => undefined);
  } catch {
    // Hardware zoom and resizeMode constraints are not supported by every browser.
  }
}

export async function acquireWidePortraitCameraStream(
  opts: WidePortraitCameraOptions
): Promise<MediaStream> {
  const facing: 'user' | 'environment' =
    opts.facingMode === 'environment' ? 'environment' : 'user';
  const audioConstraint: boolean | MediaTrackConstraints = opts.includeAudio
    ? opts.audioDeviceId
      ? {
          deviceId: { exact: opts.audioDeviceId },
          echoCancellation: true,
          noiseSuppression: true,
        }
      : { echoCancellation: true, noiseSuppression: true }
    : false;

  const cameraSelector: Pick<MediaTrackConstraints, 'deviceId' | 'facingMode'> =
    opts.deviceId
      ? { deviceId: { exact: opts.deviceId } }
      : { facingMode: { ideal: facing } };

  // Preferred spec: portrait 9:16, 1080x1920, with no forced crop/scale.
  const preferredVideo: ExtendedTrackConstraints = {
    ...cameraSelector,
    aspectRatio: { ideal: PORTRAIT_9_16 },
    width: { ideal: 1080, max: 1440 },
    height: { ideal: 1920, max: 1920 },
    resizeMode: 'none',
  };

  // Lower-bandwidth 9:16 mode for devices that cannot open the preferred mode.
  const standardVideo: ExtendedTrackConstraints = {
    ...cameraSelector,
    aspectRatio: { ideal: PORTRAIT_9_16 },
    width: { ideal: 720, max: 1080 },
    height: { ideal: 1280, max: 1920 },
  };

  // Last-resort uncropped sensor mode. A 3:4 portrait source often shows more
  // of the person than a digitally cropped 9:16 mode, so the stage must contain it.
  const wideSensorVideo: ExtendedTrackConstraints = {
    ...cameraSelector,
    aspectRatio: { ideal: PORTRAIT_3_4 },
    width: { ideal: 720, max: 1440 },
    height: { ideal: 960, max: 1920 },
    resizeMode: 'none',
  };

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: preferredVideo,
      audio: audioConstraint,
    });
  } catch {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: standardVideo,
        audio: audioConstraint,
      });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({
        video: wideSensorVideo,
        audio: audioConstraint,
      });
    }
  }

  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack) await applyWideFieldOfViewToVideoTrack(videoTrack);
  return stream;
}

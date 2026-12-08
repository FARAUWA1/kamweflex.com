import React, { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Download,
  Lock,
  Maximize2,
  Minimize2,
  MonitorPlay,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BRAND_LOGO_URL,
  DEFAULT_VIDEO_POSTER_URL,
  extractVaultMediaId,
  isBrowserPlayableMediaUrl,
  resolvePlayableMediaUrl,
} from '../firebase';
import { ResilientImage } from './ResilientImage';
import { KamweflexSaveIcon } from './KamweflexSaveIcon';
import { usePlatform } from '../context/PlatformContext';
import { formatNairaFromCoins } from '../types';
import { useRegisterBackOverlay } from '../utils/backNavigation';

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const VideoPlayerModal: React.FC = () => {
  const {
    currentVideo,
    isVideoPlaying,
    videoCurrentTime,
    videoDuration,
    videoExpanded,
    setVideoExpanded,
    videoElementRef,
    toggleVideoPlayPause,
    seekVideoTo,
    playNextVideo,
    playPrevVideo,
    exitVideoPlayer,
    onVideoTimeUpdate,
    onVideoEnded,
    onVideoPlayStateChange,
    volume,
    setVolume,
    playbackRate,
    setPlaybackRate,
    downloadTrack,
    downloadingTrackIds,
    getPremiumDownloadUnlockStatus,
    favoriteIds,
    toggleFavorite,
    coinStatusBanner,
    coinEconomy,
    isAdmin,
  } = usePlatform();

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackAttemptRef = useRef<{ videoId: string; step: number }>({ videoId: '', step: 0 });
  const [hasNativeFrames, setHasNativeFrames] = useState(false);
  const [muted, setMuted] = useState(false);
  const [resolvedSrcUrl, setResolvedSrcUrl] = useState<string>('');

  useRegisterBackOverlay(
    'video_player_expanded',
    Boolean(currentVideo && videoExpanded),
    () => setVideoExpanded(false),
    58
  );

  useEffect(() => {
    setHasNativeFrames(false);
    fallbackAttemptRef.current = { videoId: currentVideo?.id || '', step: 0 };
    if (!currentVideo) {
      setResolvedSrcUrl('');
      return;
    }
    const raw = (currentVideo.videoUrl || currentVideo.audioUrl || '').trim();
    const isDirectPlayableNonVault =
      isBrowserPlayableMediaUrl(raw) &&
      !extractVaultMediaId(raw, currentVideo.storagePath) &&
      !raw.startsWith('/uploads/');
    setResolvedSrcUrl(isDirectPlayableNonVault ? raw : '');

    let cancelled = false;
    void (async () => {
      let resolved = await resolvePlayableMediaUrl(raw, currentVideo.storagePath);
      if (!resolved && currentVideo.processedAudioUrl && !currentVideo.processedAudioUrl.startsWith('/uploads/')) {
        resolved = await resolvePlayableMediaUrl(currentVideo.processedAudioUrl, currentVideo.storagePath);
      }
      if (!resolved && currentVideo.originalAudioUrl && !currentVideo.originalAudioUrl.startsWith('/uploads/')) {
        resolved = await resolvePlayableMediaUrl(currentVideo.originalAudioUrl, currentVideo.storagePath);
      }
      if (!cancelled && resolved) {
        setResolvedSrcUrl(resolved);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    currentVideo?.id,
    currentVideo?.videoUrl,
    currentVideo?.audioUrl,
    currentVideo?.processedAudioUrl,
    currentVideo?.originalAudioUrl,
    currentVideo?.storagePath,
  ]);

  // Trigger autoplay only after resolvedSrcUrl is ready so play() is never interrupted mid-resolution
  useEffect(() => {
    if (!currentVideo || !resolvedSrcUrl || !isVideoPlaying) return;
    const vid = videoElementRef.current;
    if (!vid) return;
    vid.volume = muted ? 0 : volume;
    vid.playbackRate = playbackRate;
    if (vid.paused) {
      void vid.play().catch((err) => {
        const name = String((err as { name?: string })?.name || '');
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (name === 'AbortError' || msg.includes('interrupted by a new load request')) {
          return;
        }
      });
    }
  }, [currentVideo?.id, resolvedSrcUrl, isVideoPlaying, muted, volume, playbackRate, videoElementRef]);

  // Live 60fps HD Studio Stage & Equalizer Visuals for Showcase Videos
  useEffect(() => {
    if (!currentVideo || hasNativeFrames) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const renderFrame = () => {
      const w = canvas.width;
      const h = canvas.height;
      const t = (videoElementRef.current?.currentTime || 0) + phase;
      if (isVideoPlaying) {
        phase += 0.018;
      }

      // Deep concert stage backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, w, h);
      bgGrad.addColorStop(0, '#000000');
      bgGrad.addColorStop(0.5, '#121212');
      bgGrad.addColorStop(1, '#181818');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Sweeping stage spotlights
      for (let i = 0; i < 3; i++) {
        const beamX = w * (0.2 + i * 0.3) + Math.sin(t * (1.1 + i * 0.35) + i) * 120;
        const radial = ctx.createRadialGradient(beamX, h * 0.18, 10, beamX, h * 0.55, 290);
        radial.addColorStop(
          0,
          i === 1 ? 'rgba(29, 185, 84, 0.32)' : 'rgba(255, 208, 0, 0.22)'
        );
        radial.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = radial;
        ctx.fillRect(0, 0, w, h);
      }

      // Pulsing concentric soundwave rings
      const pulse = isVideoPlaying ? Math.abs(Math.sin(t * 4.2)) : 0.2;
      for (let r = 0; r < 3; r++) {
        ctx.beginPath();
        ctx.arc(w / 2, h * 0.44, 72 + r * 34 + pulse * 18, 0, Math.PI * 2);
        ctx.strokeStyle =
          r % 2 === 0
            ? `rgba(29, 185, 84, ${0.32 - r * 0.07})`
            : `rgba(255, 208, 0, ${0.24 - r * 0.06})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Bottom 40-bar stereo spectrum analyzer
      const barCount = 40;
      const totalBarW = w * 0.78;
      const startX = (w - totalBarW) / 2;
      const stepW = totalBarW / barCount;
      for (let b = 0; b < barCount; b++) {
        const waveA = Math.sin(t * 6.5 + b * 0.45);
        const waveB = Math.cos(t * 3.8 - b * 0.28);
        const energy = isVideoPlaying
          ? 14 + Math.abs(waveA * 46 + waveB * 28)
          : 8 + Math.abs(Math.sin(b * 0.5)) * 10;
        const bx = startX + b * stepW;
        const by = h - 18 - energy;
        ctx.fillStyle = b % 3 === 0 ? '#1DB954' : b % 3 === 1 ? '#1ED760' : '#FFD000';
        ctx.fillRect(bx, by, Math.max(3, stepW - 4), energy);
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [currentVideo, hasNativeFrames, isVideoPlaying, videoElementRef]);

  useEffect(() => {
    const vid = videoElementRef.current;
    if (!vid) return;
    vid.volume = muted ? 0 : volume;
    vid.playbackRate = playbackRate;
  }, [volume, muted, playbackRate, videoElementRef, currentVideo?.id]);

  if (!currentVideo) return null;

  const srcUrl = resolvedSrcUrl;
  const isFav = favoriteIds.has(currentVideo.id);
  const progressPct =
    videoDuration > 0 ? Math.min(100, Math.max(0, (videoCurrentTime / videoDuration) * 100)) : 0;

  const handleToggleNativeFullscreen = () => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div
      className={
        videoExpanded
          ? 'fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-6 overflow-y-auto'
          : 'fixed bottom-20 right-3 sm:right-5 z-50 w-[310px] sm:w-[360px] rounded-2xl overflow-hidden bg-[#181818] border border-[#1DB954]/45 shadow-2xl text-white'
      }
    >
      <div
        className={
          videoExpanded
            ? 'w-full max-w-4xl rounded-3xl overflow-hidden bg-[#181818] border border-[#282828] shadow-2xl text-white flex flex-col'
            : 'w-full flex flex-col'
        }
      >
        {/* Top Bar */}
        <div className="px-3.5 py-2.5 bg-[#181818]/95 border-b border-[#282828] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`px-2 py-0.5 rounded-full text-[#050505] text-[10px] font-extrabold uppercase shrink-0 ${currentVideo.isPremium ? 'bg-[#FFD000]' : 'bg-[#1DB954]'}`}>
              {currentVideo.isPremium ? '💎 Premium HD' : '🎬 HD Video'}
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                {currentVideo.title}
              </div>
              <div className="text-[11px] text-[#B3B3B3] truncate">
                {currentVideo.artistName}
                {currentVideo.featuring ? ` ft. ${currentVideo.featuring}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setVideoExpanded(!videoExpanded)}
              title={videoExpanded ? 'Minimize Video Player' : 'Expand Theater View'}
              className="px-2.5 py-1.5 rounded-full bg-[#242424] hover:bg-[#2E2E2E] border border-[#383838] text-[#B3B3B3] hover:text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              {videoExpanded ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5 text-[#1DB954]" />
                  <span className="hidden sm:inline">Minimize</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5 text-[#1DB954]" />
                  <span>Expand</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={exitVideoPlayer}
              title="Close & Exit Video Player"
              className="px-2.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Exit</span>
            </button>
          </div>
        </div>

        {/* Video Stage (Single persistent <video> element so minimize/expand never resets playback!) */}
        <div
          ref={stageContainerRef}
          onClick={toggleVideoPlayPause}
          className="relative aspect-video w-full bg-black overflow-hidden cursor-pointer select-none"
        >
          <video
            ref={videoElementRef}
            src={srcUrl || undefined}
            poster={
              (currentVideo.coverUrl?.startsWith('/uploads/')
                ? currentVideo.originalCoverUrl
                : currentVideo.coverUrl) || DEFAULT_VIDEO_POSTER_URL
            }
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setHasNativeFrames(v.videoWidth > 0 && v.videoHeight > 0);
              onVideoTimeUpdate(v.currentTime || 0, v.duration || 0);
            }}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              onVideoTimeUpdate(v.currentTime || 0, v.duration || 0);
            }}
            onPlay={() => onVideoPlayStateChange(true)}
            onPause={() => onVideoPlayStateChange(false)}
            onEnded={onVideoEnded}
            onError={() => {
              if (!currentVideo) return;
              const tracker = fallbackAttemptRef.current;
              if (tracker.videoId !== currentVideo.id) {
                fallbackAttemptRef.current = { videoId: currentVideo.id, step: 0 };
              }
              const step = fallbackAttemptRef.current.step;
              if (step >= 3) return;
              fallbackAttemptRef.current.step = step + 1;
              const raw = currentVideo.videoUrl || currentVideo.audioUrl || '';
              void (async () => {
                let candidate = '';
                if (step === 0) {
                  candidate = await resolvePlayableMediaUrl(raw, currentVideo.storagePath, {
                    forceDirectVault: true,
                    forceRefresh: true,
                  });
                } else if (
                  step === 1 &&
                  currentVideo.processedAudioUrl &&
                  !currentVideo.processedAudioUrl.startsWith('/uploads/')
                ) {
                  candidate = await resolvePlayableMediaUrl(
                    currentVideo.processedAudioUrl,
                    currentVideo.storagePath,
                    { forceDirectVault: true }
                  );
                } else if (
                  currentVideo.originalAudioUrl &&
                  !currentVideo.originalAudioUrl.startsWith('/uploads/')
                ) {
                  candidate = await resolvePlayableMediaUrl(
                    currentVideo.originalAudioUrl,
                    currentVideo.storagePath,
                    { forceDirectVault: true }
                  );
                }
                if (candidate && candidate !== resolvedSrcUrl) {
                  setResolvedSrcUrl(candidate);
                }
              })();
            }}
            className={`w-full h-full object-contain ${hasNativeFrames ? 'opacity-100' : 'opacity-0'}`}
          />

          {/* Live Animated HD Concert Visual Stage when playing showcase video stream */}
          {!hasNativeFrames && (
            <div className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden">
              <canvas
                ref={canvasRef}
                width={960}
                height={540}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <ResilientImage
                src={currentVideo.coverUrl || BRAND_LOGO_URL}
                fallbackSrc={currentVideo.originalCoverUrl}
                storagePath={currentVideo.coverStoragePath}
                kind="video"
                alt={currentVideo.title}
                className={`absolute inset-0 w-full h-full object-cover blur-2xl opacity-25 transition-transform duration-700 ${
                  isVideoPlaying ? 'scale-110' : 'scale-100'
                }`}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/45" />

              <div className="relative z-10 flex flex-col items-center text-center px-4">
                <div
                  className={`w-20 h-20 sm:w-28 sm:h-28 rounded-full overflow-hidden border-2 border-[#1DB954] shadow-2xl transition-transform duration-500 ${
                    isVideoPlaying ? 'ring-4 ring-[#1DB954]/35 scale-105' : ''
                  }`}
                >
                  <ResilientImage
                    src={currentVideo.coverUrl || BRAND_LOGO_URL}
                    fallbackSrc={currentVideo.originalCoverUrl}
                    storagePath={currentVideo.coverStoragePath}
                    kind="video"
                    alt={currentVideo.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                {videoExpanded && (
                  <div className="mt-2.5 space-y-1 max-w-lg">
                    <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#1DB954]/20 border border-[#1DB954]/40 text-[#1DB954] text-[11px] font-bold">
                      <MonitorPlay className="w-3.5 h-3.5" />
                      <span>Kamweflex HD Visual Stream</span>
                    </div>
                    {currentVideo.lyrics && (
                      <p className="text-xs sm:text-sm text-zinc-100 line-clamp-2 italic drop-shadow">
                        &ldquo;{currentVideo.lyrics}&rdquo;
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Center Play Indicator when Paused */}
          {!isVideoPlaying && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/30">
              <div className="w-14 h-14 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shadow-2xl transition">
                <Play className="w-6 h-6 fill-current ml-0.5" />
              </div>
            </div>
          )}

          {/* Live KM Coin Royalty Status Pill */}
          {coinStatusBanner && videoExpanded && (
            <div className="absolute bottom-3 left-3 right-3 pointer-events-none flex justify-center">
              <div className="px-3.5 py-1.5 rounded-full bg-black/80 backdrop-blur-md border border-[#FFD000]/40 text-[#FFD000] text-[11px] font-bold inline-flex items-center gap-1.5 shadow-lg">
                <Coins className="w-3.5 h-3.5 text-[#FFD000] shrink-0" />
                <span className="truncate">{coinStatusBanner}</span>
              </div>
            </div>
          )}
        </div>

        {/* Scrubber & Controls */}
        <div className="p-3 sm:p-4 bg-[#121212] space-y-3">
          {/* Progress Bar */}
          <div className="space-y-1">
            <input
              type="range"
              min={0}
              max={videoDuration > 0 ? videoDuration : 100}
              step={0.1}
              value={Math.min(videoCurrentTime, videoDuration || 100)}
              onChange={(e) => seekVideoTo(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, #1DB954 ${progressPct}%, #282828 ${progressPct}%)`,
              }}
              className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-[#1DB954]"
            />
            <div className="flex items-center justify-between text-[11px] font-mono-num text-[#B3B3B3]">
              <span>{formatClock(videoCurrentTime)}</span>
              <span>{videoDuration > 0 ? formatClock(videoDuration) : currentVideo.duration}</span>
            </div>
          </div>

          {/* Primary Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={playPrevVideo}
                title="Previous Video"
                className="w-9 h-9 rounded-full bg-[#181818] hover:bg-[#242424] border border-[#282828] flex items-center justify-center text-[#B3B3B3] hover:text-white cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleVideoPlayPause}
                className="w-10 h-10 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center font-extrabold shadow cursor-pointer transition"
              >
                {isVideoPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={playNextVideo}
                title="Next Video"
                className="w-9 h-9 rounded-full bg-[#181818] hover:bg-[#242424] border border-[#282828] flex items-center justify-center text-[#B3B3B3] hover:text-white cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>

              {videoExpanded && (
                <div className="hidden sm:flex items-center gap-2 pl-2">
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className="text-[#B3B3B3] hover:text-white cursor-pointer"
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="w-4 h-4 text-rose-400" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    onChange={(e) => {
                      setMuted(false);
                      setVolume(Number(e.target.value));
                    }}
                    className="w-20 accent-[#1DB954] cursor-pointer"
                  />
                </div>
              )}
            </div>

            {videoExpanded && (
              <div className="flex flex-wrap items-center gap-2">
                {/* Speed Selector */}
                <select
                  value={playbackRate}
                  onChange={(e) => setPlaybackRate(Number(e.target.value))}
                  aria-label="Playback Speed"
                  className="px-2.5 py-1.5 rounded-full bg-[#181818] border border-[#282828] text-xs font-bold text-[#B3B3B3] cursor-pointer"
                >
                  <option value={0.75}>0.75x</option>
                  <option value={1}>1.0x</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                  <option value={2}>2.0x</option>
                </select>

                <button
                  type="button"
                  onClick={() => toggleFavorite(currentVideo)}
                  className={`p-2 rounded-full bg-[#181818] hover:bg-[#242424] border border-[#282828] cursor-pointer transition-colors ${
                    isFav ? 'text-[#1DB954]' : 'text-[#B3B3B3] hover:text-[#1DB954]'
                  }`}
                  aria-label={isFav ? 'Remove from Saved Videos' : 'Save Video'}
                  title={isFav ? 'Saved' : 'Save Video'}
                >
                  <KamweflexSaveIcon saved={isFav} className="w-4 h-4" />
                </button>

                {(() => {
                  const vidDlUnlock = getPremiumDownloadUnlockStatus(currentVideo);
                  const vidDlBusy = Boolean(downloadingTrackIds[currentVideo.id]);
                  const vidDlLocked = !vidDlUnlock.unlocked;
                  return (
                    <button
                      type="button"
                      disabled={vidDlLocked || vidDlBusy}
                      onClick={() => {
                        if (!vidDlLocked && !vidDlBusy) {
                          void downloadTrack(currentVideo);
                        }
                      }}
                      title={
                        vidDlBusy
                          ? 'Starting download...'
                          : vidDlLocked
                          ? 'Watch longer to unlock download'
                          : 'Download MP4'
                      }
                      className={`px-3.5 py-2 rounded-full font-extrabold text-xs inline-flex items-center gap-1.5 transition ${
                        vidDlLocked || vidDlBusy
                          ? 'bg-[#181818] border border-[#FFD000]/40 text-[#FFD000] opacity-85 cursor-not-allowed'
                          : 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] cursor-pointer'
                      }`}
                    >
                      {vidDlLocked ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {vidDlBusy
                          ? 'Starting...'
                          : vidDlLocked
                          ? 'Watch to Unlock'
                          : currentVideo.isPremium
                          ? isAdmin
                            ? 'Download MP4 (Free)'
                            : `Download MP4 (🪙 ${coinEconomy.videoDownloadChargeCoins} • ${formatNairaFromCoins(
                                coinEconomy.videoDownloadChargeCoins,
                                coinEconomy.nairaPerCoin
                              )})`
                          : 'Download MP4 (Free)'}
                      </span>
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={handleToggleNativeFullscreen}
                  title="Browser Fullscreen"
                  className="p-2 rounded-full bg-[#181818] hover:bg-[#242424] border border-[#282828] text-[#B3B3B3] hover:text-white cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

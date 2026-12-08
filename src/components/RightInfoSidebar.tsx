import React, { useMemo } from 'react';
import {
  ChevronRight,
  Crown,
  Eye,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Radio,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Upload,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../firebase';
import { usePlatform } from '../context/PlatformContext';
import { compareByWebsiteRanking } from '../utils/searchAndStyles';
import { filterActiveLiveBroadcasts } from '../utils/liveBroadcastFilter';
import { ResilientImage } from './ResilientImage';

function formatTimerMMSS(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const RightInfoSidebar: React.FC = () => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    shuffleEnabled,
    repeatMode,
    toggleShuffle,
    cycleRepeatMode,
    playPrevTrack,
    togglePlayPause,
    playNextTrack,
    seekTo,
    tracks,
    playTrack,
    setSelectedLyricsTrack,
    setPlayerExpanded,
    liveBroadcasts,
    openLiveBroadcastPage,
    firebaseUser,
    setShowUploadModal,
    setShowAuthModal,
  } = usePlatform();

  const fallbackTrack = useMemo(() => {
    const approvedAudio = tracks.filter(
      (t) => t.status === 'approved' && (t.mediaType || 'audio') !== 'video'
    );
    if (approvedAudio.length === 0) return null;
    return [...approvedAudio].sort(compareByWebsiteRanking)[0] || null;
  }, [tracks]);

  const activeLiveStreams = useMemo(
    () =>
      filterActiveLiveBroadcasts(liveBroadcasts).sort(
        (a, b) => (b.viewerCount || 0) - (a.viewerCount || 0)
      ),
    [liveBroadcasts]
  );

  const displayTrack = currentTrack || fallbackTrack;
  const safeDuration = currentTrack ? Math.max(duration || 0, currentTime || 0, 1) : 0;
  const progressPct = currentTrack
    ? Math.min(100, Math.max(0, (currentTime / safeDuration) * 100))
    : 0;

  const handlePrimaryPlay = () => {
    if (currentTrack) {
      togglePlayPause();
    } else if (fallbackTrack) {
      playTrack(fallbackTrack);
    }
  };

  return (
    <aside
      aria-label="Now Playing, Live TV & Creator Highlights"
      style={{
        top: 'var(--kfx-header-h, 72px)',
        maxHeight: 'calc(100vh - var(--kfx-header-h, 72px))',
      }}
      className="hidden xl:flex xl:flex-col w-72 2xl:w-80 shrink-0 sticky self-start overflow-y-auto border-l border-zinc-200/90 dark:border-[#282828] bg-white/95 dark:bg-[#000000] p-3.5 space-y-3.5 z-20"
    >
      {/* 1. NOW PLAYING WIDGET */}
      <section className="rounded-2xl bg-zinc-50 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-3.5 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-zinc-900 dark:text-white">
            <Radio className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
            <span>Now Playing</span>
          </div>
          {currentTrack && (
            <button
              type="button"
              onClick={() => setPlayerExpanded(true)}
              title="Open Full Player"
              aria-label="Open Full Music Player"
              className="p-1 rounded-lg text-zinc-500 hover:text-zinc-900 dark:text-[#B3B3B3] dark:hover:text-[#1DB954] hover:bg-zinc-200/70 dark:hover:bg-[#282828] transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Cover Art Showcase */}
        <button
          type="button"
          onClick={() => {
            if (displayTrack) setSelectedLyricsTrack(displayTrack);
          }}
          className="w-full flex flex-col items-center text-center group cursor-pointer"
        >
          <div className="relative w-32 h-32 rounded-2xl overflow-hidden border border-[#282828] bg-[#121212] shadow-lg">
            {currentTrack ? (
              <ResilientImage
                src={currentTrack.coverUrl}
                fallbackSrc={currentTrack.originalCoverUrl}
                storagePath={currentTrack.coverStoragePath}
                kind="cover"
                alt={currentTrack.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            ) : (
              <ResilientImage
                src={BRAND_LOGO_URL}
                kind="logo"
                alt="Kamweflex Music"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            )}
          </div>

          <div className="mt-2.5 w-full min-w-0">
            <div className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white truncate group-hover:text-[#15803D] dark:group-hover:text-[#1DB954] transition-colors">
              {currentTrack ? currentTrack.title : fallbackTrack?.title || 'Kamweflex Music'}
            </div>
            <div className="text-[11px] font-medium text-zinc-500 dark:text-[#B3B3B3] truncate mt-0.5">
              {currentTrack
                ? currentTrack.artistName
                : fallbackTrack
                ? `${fallbackTrack.artistName} · Tap to Stream`
                : 'Enjoy the Vibes'}
            </div>
          </div>
        </button>

        {/* Interactive Progress Bar */}
        <div className="space-y-1">
          <div className="relative h-2 flex items-center">
            <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-[#282828] overflow-hidden">
              <div
                style={{ width: `${progressPct}%` }}
                className="h-full bg-[#1DB954] rounded-full transition-[width] duration-150"
              />
            </div>
            <input
              type="range"
              min={0}
              max={safeDuration || 100}
              step={0.5}
              disabled={!currentTrack}
              value={currentTrack ? Math.min(currentTime, safeDuration) : 0}
              onChange={(e) => seekTo(Number(e.target.value))}
              aria-label="Seek audio position"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono-num tabular-nums text-zinc-500 dark:text-[#B3B3B3]">
            <span>{currentTrack ? formatTimerMMSS(currentTime) : '00:00'}</span>
            <span>
              {currentTrack
                ? duration > 0
                  ? formatTimerMMSS(duration)
                  : currentTrack.duration || '00:00'
                : fallbackTrack?.duration || '00:00'}
            </span>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex items-center justify-between gap-1 pt-0.5">
          <button
            type="button"
            onClick={toggleShuffle}
            aria-label="Toggle shuffle"
            title={shuffleEnabled ? 'Shuffle On' : 'Shuffle Off'}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              shuffleEnabled
                ? 'text-[#15803D] dark:text-[#1DB954] bg-[#1DB954]/15'
                : 'text-zinc-500 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={playPrevTrack}
            disabled={!currentTrack}
            aria-label="Previous track"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-700 dark:text-white hover:text-[#15803D] dark:hover:text-[#1DB954] disabled:opacity-40 cursor-pointer"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={handlePrimaryPlay}
            disabled={!displayTrack}
            aria-label={isPlaying && currentTrack ? 'Pause' : 'Play'}
            className="w-10 h-10 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#000000] shadow-lg shadow-[#1DB954]/20 active:scale-95 flex items-center justify-center transition cursor-pointer disabled:opacity-40"
          >
            {isPlaying && currentTrack ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={playNextTrack}
            disabled={!currentTrack}
            aria-label="Next track"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-700 dark:text-white hover:text-[#15803D] dark:hover:text-[#1DB954] disabled:opacity-40 cursor-pointer"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={cycleRepeatMode}
            aria-label="Cycle repeat mode"
            title={`Repeat: ${repeatMode}`}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              repeatMode !== 'off'
                ? 'text-[#15803D] dark:text-[#1DB954] bg-[#1DB954]/15'
                : 'text-zinc-500 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? (
              <Repeat1 className="w-3.5 h-3.5" />
            ) : (
              <Repeat className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </section>

      {/* 2. LIVE TV WIDGET (Strictly Bound to Real Active Live Broadcasts) */}
      <section className="rounded-2xl bg-zinc-50 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-3.5 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-zinc-900 dark:text-white">
            <Radio className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
            <span>Live TV</span>
            {activeLiveStreams.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black uppercase">
                {activeLiveStreams.length}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => openLiveBroadcastPage()}
            className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
          >
            <span>See All</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {activeLiveStreams.length > 0 ? (
          (() => {
            const topStream = activeLiveStreams[0];
            return (
              <button
                type="button"
                onClick={() => openLiveBroadcastPage(topStream.id)}
                className="w-full text-left group space-y-2 cursor-pointer"
              >
                <div className="relative aspect-video rounded-xl overflow-hidden bg-[#121212] border border-[#282828]">
                  <ResilientImage
                    src={topStream.artistAvatarUrl || BRAND_LOGO_URL}
                    kind="avatar"
                    alt={topStream.title || topStream.artistName}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                  <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    <span>LIVE</span>
                  </span>
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-mono-num font-bold">
                    <Eye className="w-3 h-3 text-[#1DB954]" />
                    <span>{(topStream.viewerCount || 0).toLocaleString()}</span>
                  </span>
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="w-10 h-10 rounded-full bg-[#000000]/80 border border-[#1DB954] text-[#1DB954] flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-zinc-900 dark:text-white truncate">
                    {topStream.title || `${topStream.artistName} Live`}
                  </div>
                  <div className="text-[11px] text-[#15803D] dark:text-[#1DB954] font-semibold flex items-center gap-1 truncate mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1DB954] shrink-0" />
                    <span className="truncate">
                      {topStream.artistName} · Join the Live Stream Now
                    </span>
                  </div>
                </div>
              </button>
            );
          })()
        ) : (
          <div className="rounded-xl border border-zinc-200/80 dark:border-[#282828] bg-white/80 dark:bg-[#121212] p-3 text-center space-y-2">
            <p className="text-[11px] font-semibold text-zinc-600 dark:text-[#B3B3B3]">
              No active live streams right now. Start or discover broadcasts in the Live Feed.
            </p>
            <button
              type="button"
              onClick={() => openLiveBroadcastPage()}
              className="w-full py-2 px-3 rounded-full bg-[#EAEAEA] hover:bg-[#E0E0E0] dark:bg-[#282828] dark:hover:bg-[#333333] border border-zinc-300 dark:border-[#383838] text-zinc-900 dark:text-[#1DB954] text-[11px] font-extrabold transition-colors cursor-pointer"
            >
              Open Live TV Feed
            </button>
          </div>
        )}
      </section>

      {/* 3. BE A STAR / UPLOAD CTA */}
      <section className="rounded-2xl bg-gradient-to-br from-[#181818] via-[#121212] to-[#000000] border border-[#282828] p-4 text-white shadow-sm relative overflow-hidden space-y-3">
        <div
          aria-hidden="true"
          className="pointer-events-none -right-3 -bottom-3 absolute w-24 h-24 rounded-full bg-[#1DB954]/15 blur-xl"
        />
        <div className="flex items-start justify-between gap-2 relative z-10">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-white">
              <Crown className="w-4 h-4 text-[#FFD000] shrink-0" />
              <span>Be a Star</span>
            </div>
            <p className="text-[11px] text-[#B3B3B3] leading-snug max-w-[165px]">
              Share your music with the world and earn KM Coins per stream
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-[#242424] border border-[#282828] flex items-center justify-center text-[#1DB954] shrink-0">
            <Mic2 className="w-5 h-5" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => (firebaseUser ? setShowUploadModal(true) : setShowAuthModal(true))}
          className="relative z-10 w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-[#FFD000] to-[#FFA42B] hover:brightness-105 text-[#000000] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-lg shadow-[#FFD000]/20 transition cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload Music</span>
        </button>
      </section>
    </aside>
  );
};

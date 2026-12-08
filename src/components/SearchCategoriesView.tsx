import React, { useMemo, useState } from 'react';
import {
  AudioLines,
  CheckCircle2,
  ChevronRight,
  Disc3,
  Download,
  Flame,
  Headphones,
  ListMusic,
  Lock,
  Mic2,
  Music2,
  Pause,
  Play,
  Radio,
  Search,
  TrendingUp,
  Video,
  Waves,
  X,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../firebase';
import { usePlatform } from '../context/PlatformContext';
import { ActivePageView, Track } from '../types';
import {
  compareByWebsiteRanking,
  computePopulatedStyleSections,
  computeRankedArtists,
  matchesMusicStyleSection,
  rankTracksForQuery,
  useDebouncedValue,
} from '../utils/searchAndStyles';
import { ResilientImage } from './ResilientImage';
import { KamweflexSaveIcon } from './KamweflexSaveIcon';

interface CategoryTileSpec {
  id: string;
  title: string;
  styleMatch: string;
  gradientClass: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const BROWSE_CATEGORY_TILES: CategoryTileSpec[] = [
  {
    id: 'afrobeats',
    title: 'Afrobeats',
    styleMatch: 'Afrobeats',
    gradientClass: 'from-[#E13300] via-[#F05E16] to-[#FFA42B]',
    Icon: Headphones,
  },
  {
    id: 'hip-hop',
    title: 'Hip Hop',
    styleMatch: 'Hip-Hop & Rap',
    gradientClass: 'from-[#15803D] via-[#1DB954] to-[#1ED760]',
    Icon: Mic2,
  },
  {
    id: 'gospel',
    title: 'Gospel',
    styleMatch: 'Gospel',
    gradientClass: 'from-[#166534] via-[#1DB954] to-[#4ADE80]',
    Icon: AudioLines,
  },
  {
    id: 'rnb',
    title: 'R&B',
    styleMatch: 'R&B & Soul',
    gradientClass: 'from-[#B45309] via-[#D97706] to-[#FFD000]',
    Icon: Music2,
  },
  {
    id: 'amapiano',
    title: 'Amapiano',
    styleMatch: 'Amapiano',
    gradientClass: 'from-[#0F766E] via-[#14B8A6] to-[#1DB954]',
    Icon: Disc3,
  },
  {
    id: 'traditional-music',
    title: 'Traditional Music',
    styleMatch: 'Traditional Music',
    gradientClass: 'from-[#92400E] via-[#D97706] to-[#FBBF24]',
    Icon: AudioLines,
  },
  {
    id: 'highlife',
    title: 'Highlife & Fuji',
    styleMatch: 'Highlife',
    gradientClass: 'from-[#B45309] via-[#EA580C] to-[#F59E0B]',
    Icon: Music2,
  },
  {
    id: 'afro-pop',
    title: 'Afro-Pop',
    styleMatch: 'Afro-Pop',
    gradientClass: 'from-[#047857] via-[#10B981] to-[#34D399]',
    Icon: Flame,
  },
  {
    id: 'reggae-dancehall',
    title: 'Reggae / Dancehall',
    styleMatch: 'Reggae / Dancehall',
    gradientClass: 'from-[#166534] via-[#15803D] to-[#EAB308]',
    Icon: Waves,
  },
  {
    id: 'party-mix',
    title: 'Party Mix',
    styleMatch: 'DJ Mixtapes',
    gradientClass: 'from-[#C2410C] via-[#EA580C] to-[#FFA42B]',
    Icon: Radio,
  },
];

type SearchFilterTab = 'all' | 'songs' | 'artists' | 'albums' | 'playlists' | 'videos';

export const SearchCategoriesView: React.FC = () => {
  const {
    tracks,
    catalogLoading,
    users,
    playlists,
    searchQuery,
    setSearchQuery,
    setSelectedStyle,
    setActivePage,
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    playVideo,
    playPlaylist,
    openAlbum,
    openArtistProfilePage,
    setSelectedLyricsTrack,
    downloadTrack,
    downloadingTrackIds,
    getPremiumDownloadUnlockStatus,
    favoriteIds,
    toggleFavorite,
    addToQueue,
  } = usePlatform();

  const [filterBarOpen, setFilterBarOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<SearchFilterTab>('all');

  const debouncedQuery = useDebouncedValue(searchQuery, 200);
  const hasQuery = debouncedQuery.trim().length > 0;

  const approvedTracks = useMemo(
    () => tracks.filter((t) => t.status === 'approved'),
    [tracks]
  );

  const rankedTracks = useMemo(
    () => rankTracksForQuery(tracks, debouncedQuery),
    [tracks, debouncedQuery]
  );

  const rankedAudioSongs = useMemo(
    () => rankedTracks.filter((t) => (t.mediaType || 'audio') !== 'video'),
    [rankedTracks]
  );

  const rankedVideos = useMemo(
    () => rankedTracks.filter((t) => t.mediaType === 'video'),
    [rankedTracks]
  );

  const matchingArtists = useMemo(() => {
    if (!hasQuery) return [];
    return computeRankedArtists(tracks, users, debouncedQuery).slice(0, 12);
  }, [tracks, users, debouncedQuery, hasQuery]);

  const matchingAlbums = useMemo(() => {
    if (!hasQuery) return [];
    const q = debouncedQuery.trim().toLowerCase();
    const map = new Map<
      string,
      { key: string; title: string; artistName: string; coverUrl: string; trackCount: number; firstTrack: Track }
    >();
    for (const tr of approvedTracks) {
      const alb = (tr.album || '').trim();
      if (!alb) continue;
      if (!alb.toLowerCase().includes(q) && !tr.artistName.toLowerCase().includes(q)) continue;
      const key = `album::${alb.toLowerCase()}::${tr.artistName.toLowerCase()}`;
      const existing = map.get(key);
      if (existing) existing.trackCount += 1;
      else {
        map.set(key, {
          key,
          title: alb,
          artistName: tr.artistName,
          coverUrl: tr.coverUrl || BRAND_LOGO_URL,
          trackCount: 1,
          firstTrack: tr,
        });
      }
    }
    return Array.from(map.values()).slice(0, 8);
  }, [approvedTracks, debouncedQuery, hasQuery]);

  const matchingPlaylists = useMemo(() => {
    if (!hasQuery) return [];
    const q = debouncedQuery.trim().toLowerCase();
    return playlists
      .filter((p) => p.name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [playlists, debouncedQuery, hasQuery]);

  const populatedStyles = useMemo(() => computePopulatedStyleSections(tracks), [tracks]);

  // Resolve real cover images & track counts for each category card
  const categoryCards = useMemo(() => {
    return BROWSE_CATEGORY_TILES.map((cat) => {
      const matched = approvedTracks
        .filter((t) => matchesMusicStyleSection(t, cat.styleMatch, cat.title))
        .sort(compareByWebsiteRanking);
      return {
        ...cat,
        count: matched.length,
        coverUrl: matched[0]?.coverUrl || '',
        firstTrack: matched[0] || null,
      };
    });
  }, [approvedTracks]);

  // Extra populated genres beyond the 6 main cards (e.g. Hit Music, Michika Traditional Music)
  const extraPopulatedCategories = useMemo(() => {
    const mainNames = new Set(
      BROWSE_CATEGORY_TILES.flatMap((c) => [c.title.toLowerCase(), c.styleMatch.toLowerCase()])
    );
    return populatedStyles.filter(
      (sec) => !mainNames.has(sec.id.toLowerCase()) && !mainNames.has(sec.label.toLowerCase())
    );
  }, [populatedStyles]);

  // Top Charts ranked tracks
  const topChartTracks = useMemo(() => {
    return approvedTracks
      .filter((t) => (t.mediaType || 'audio') !== 'video')
      .sort(compareByWebsiteRanking);
  }, [approvedTracks]);

  const topChartLeader = topChartTracks[0] || null;
  const isChartPlaying = Boolean(topChartLeader && currentTrack?.id === topChartLeader.id && isPlaying);

  const openCategory = (styleId: string) => {
    setSelectedStyle(styleId);
    setActivePage(ActivePageView.STYLE_PAGE);
  };

  const handlePlayTopCharts = () => {
    if (!topChartLeader) return;
    if (isChartPlaying) {
      togglePlayPause();
      return;
    }
    playTrack(topChartLeader);
    if (topChartTracks.length > 1) {
      addToQueue(topChartTracks.slice(1, 20));
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-6 pb-28 md:pb-10">
      {/* Screen 2 Header + Rounded Search Input */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-black tracking-tight text-zinc-900 dark:text-white">
              Search &amp; Browse
            </h1>
            <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
              Find songs, artists, albums, playlists &amp; trending charts
            </p>
          </div>
          {hasQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-[38px] px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-xs font-bold text-zinc-700 dark:text-[#B3B3B3] hover:text-zinc-950 dark:hover:text-white cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="relative flex items-center">
          <Search className="w-4.5 h-4.5 text-zinc-400 dark:text-[#B3B3B3] absolute left-4 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search songs, artists, albums..."
            aria-label="Search songs, artists, and albums"
            className="w-full min-h-[48px] pl-11 pr-20 py-3 rounded-2xl bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-sm text-zinc-900 dark:text-white placeholder:text-zinc-500 dark:placeholder:text-[#7A7A7A] focus:outline-none focus:border-[#1DB954] transition"
          />
          <div className="absolute right-2.5 flex items-center gap-1">
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFilterBarOpen((v) => !v)}
              aria-label="Toggle search filters"
              aria-pressed={filterBarOpen}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition cursor-pointer ${
                filterBarOpen
                  ? 'bg-[#1DB954] text-[#050505]'
                  : 'bg-[#1DB954]/15 text-[#15803D] dark:text-[#1ED760] hover:bg-[#1DB954]/25'
              }`}
            >
              <AudioLines className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Expandable Real Filter Chips */}
        {(filterBarOpen || hasQuery) && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'songs', label: `Songs (${rankedAudioSongs.length})` },
                { id: 'artists', label: `Artists (${matchingArtists.length})` },
                { id: 'albums', label: `Albums (${matchingAlbums.length})` },
                { id: 'playlists', label: `Playlists (${matchingPlaylists.length})` },
                { id: 'videos', label: `Videos (${rankedVideos.length})` },
              ] as Array<{ id: SearchFilterTab; label: string }>
            ).map((tab) => {
              const active = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
                    active
                      ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505]'
                      : 'bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-[#B3B3B3] hover:border-[#1DB954]/50'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* LIVE SEARCH RESULTS */}
      {hasQuery ? (
        catalogLoading && approvedTracks.length === 0 ? (
          <div aria-label="Loading search results" className="space-y-4">
            <div className="h-5 w-28 rounded bg-zinc-200 dark:bg-[#242424] animate-pulse" />
            <div className="space-y-2">
              {[0, 1, 2, 3, 4].map((idx) => (
                <div
                  key={`search_skel_${idx}`}
                  className="p-2.5 sm:p-3 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] flex items-center justify-between gap-3 animate-pulse"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-12 h-12 rounded-xl bg-zinc-200 dark:bg-[#242424] shrink-0" />
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="h-3.5 w-44 max-w-full rounded bg-zinc-200 dark:bg-[#242424]" />
                      <div className="h-3 w-28 rounded bg-zinc-200 dark:bg-[#2E2E2E]" />
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-[#242424] shrink-0" />
                </div>
              ))}
            </div>
          </div>
        ) : (
        <div className="space-y-6">
          {(activeFilter === 'all' || activeFilter === 'artists') && matchingArtists.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                Artists
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {matchingArtists.map((art) => (
                  <button
                    key={art.key}
                    type="button"
                    onClick={() =>
                      openArtistProfilePage(
                        art.matchedProfile || {
                          artistName: art.artistName,
                          avatarUrl: art.avatarUrl,
                          genre: art.genre,
                          verified: art.verified,
                        }
                      )
                    }
                    className="p-3 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ResilientImage
                        src={art.avatarUrl}
                        kind="avatar"
                        alt={art.artistName}
                        className="w-12 h-12 rounded-full object-cover border-2 border-[#1DB954]/70 shrink-0 bg-[#121212]"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-zinc-900 dark:text-white truncate inline-flex items-center gap-1">
                          <span className="truncate">{art.artistName}</span>
                          {art.verified && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#1DB954] shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                          {art.genre} · {art.releaseCount} release{art.releaseCount === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {(activeFilter === 'all' || activeFilter === 'songs') && rankedAudioSongs.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                Songs ({rankedAudioSongs.length})
              </h2>
              <div className="space-y-2">
                {rankedAudioSongs.slice(0, 24).map((track) => {
                  const playing = currentTrack?.id === track.id && isPlaying;
                  const fav = favoriteIds.has(track.id);
                  return (
                    <div
                      key={track.id}
                      onClick={() => setSelectedLyricsTrack(track)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedLyricsTrack(track);
                        }
                      }}
                      className="p-2.5 sm:p-3 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/55 flex items-center justify-between gap-3 transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <ResilientImage
                          src={track.coverUrl}
                          fallbackSrc={track.originalCoverUrl}
                          storagePath={track.coverStoragePath}
                          kind="cover"
                          alt={track.title}
                          className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#121212]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                            {track.title}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openArtistProfilePage({
                                artistName: track.artistName,
                                uid: track.uploaderId,
                                avatarUrl: track.coverUrl,
                                genre: track.genre,
                              });
                            }}
                            className="text-xs text-zinc-500 dark:text-[#B3B3B3] hover:text-[#15803D] dark:hover:text-[#1ED760] truncate block text-left cursor-pointer"
                          >
                            {track.artistName} · {track.genre}
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void toggleFavorite(track);
                          }}
                          aria-label={fav ? 'Remove from saved' : 'Save song'}
                          className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
                            fav
                              ? 'text-[#1DB954]'
                              : 'text-zinc-400 hover:text-[#1DB954]'
                          }`}
                        >
                          <KamweflexSaveIcon saved={fav} className="w-4 h-4" />
                        </button>
                        {(() => {
                          const dlUnlock = getPremiumDownloadUnlockStatus(track);
                          const dlBusy = Boolean(downloadingTrackIds[track.id]);
                          const dlLocked = !dlUnlock.unlocked;
                          return (
                            <button
                              type="button"
                              disabled={dlLocked || dlBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!dlLocked && !dlBusy) {
                                  void downloadTrack(track);
                                }
                              }}
                              title={
                                dlBusy
                                  ? 'Starting download...'
                                  : dlLocked
                                  ? 'Listen longer to unlock download'
                                  : `Download ${track.title}`
                              }
                              aria-label={
                                dlLocked
                                  ? `Download ${track.title} locked until previewed`
                                  : `Download ${track.title}`
                              }
                              className={`h-9 rounded-xl flex items-center justify-center ${
                                dlLocked || dlBusy
                                  ? 'px-2 gap-1 bg-zinc-100 dark:bg-[#242424] text-[#D97706] dark:text-[#FFD000] border border-[#FFD000]/30 text-[10px] font-extrabold opacity-80 cursor-not-allowed'
                                  : 'w-9 bg-zinc-100 dark:bg-[#242424] text-zinc-700 dark:text-white hover:text-[#15803D] dark:hover:text-[#1ED760] cursor-pointer'
                              }`}
                            >
                              {dlLocked ? (
                                <>
                                  <Lock className="w-3.5 h-3.5 shrink-0" />
                                  <span>Lock</span>
                                </>
                              ) : (
                                <Download className="w-4 h-4" />
                              )}
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (playing) togglePlayPause();
                            else playTrack(track);
                          }}
                          aria-label={playing ? 'Pause' : 'Play'}
                          className="w-10 h-10 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shadow cursor-pointer"
                        >
                          {playing ? (
                            <Pause className="w-4 h-4 fill-current" />
                          ) : (
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {(activeFilter === 'all' || activeFilter === 'albums') && matchingAlbums.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                Albums
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {matchingAlbums.map((alb) => (
                  <button
                    key={alb.key}
                    type="button"
                    onClick={() => openAlbum(alb.key)}
                    className="p-3 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ResilientImage
                        src={alb.coverUrl}
                        kind="cover"
                        alt={alb.title}
                        className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#121212]"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                          {alb.title}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                          {alb.artistName} · {alb.trackCount} track{alb.trackCount === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {(activeFilter === 'all' || activeFilter === 'playlists') && matchingPlaylists.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                Playlists
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {matchingPlaylists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => playPlaylist(pl)}
                    className="p-3 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/35 flex items-center justify-center text-[#15803D] dark:text-[#1DB954] shrink-0">
                        <ListMusic className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                          {pl.name}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                          {pl.trackIds.length} song{pl.trackIds.length === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>
                    <span className="w-9 h-9 rounded-full bg-[#1DB954] text-[#050505] flex items-center justify-center shrink-0">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {(activeFilter === 'all' || activeFilter === 'videos') && rankedVideos.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                HD Videos ({rankedVideos.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {rankedVideos.slice(0, 9).map((vid) => (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => playVideo(vid)}
                    className="p-2.5 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <div className="relative w-20 aspect-video rounded-xl overflow-hidden bg-[#121212] shrink-0">
                      <ResilientImage
                        src={vid.coverUrl}
                        kind="video"
                        alt={vid.title}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                        <Video className="w-4 h-4 text-[#1DB954]" />
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white truncate">
                        {vid.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                        {vid.artistName}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {matchingArtists.length === 0 &&
            rankedAudioSongs.length === 0 &&
            matchingAlbums.length === 0 &&
            matchingPlaylists.length === 0 &&
            rankedVideos.length === 0 && (
              <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-10 text-center space-y-3">
                <p className="font-bold text-zinc-900 dark:text-white">
                  No matches found for &ldquo;{debouncedQuery.trim()}&rdquo;
                </p>
                <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                  Try another artist name, track title, or browse categories below.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer"
                >
                  Reset Search
                </button>
              </div>
            )}
        </div>
        )
      ) : (
        /* DEFAULT BROWSE STATE MATCHING SCREEN 2 */
        <>
          <section className="space-y-3.5">
            <h2 className="font-display text-lg sm:text-xl font-black text-zinc-900 dark:text-white tracking-tight">
              Browse Categories
            </h2>

            {catalogLoading && approvedTracks.length === 0 ? (
              <div
                aria-label="Loading category cards"
                className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4"
              >
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <div
                    key={`cat_skel_${idx}`}
                    className="relative h-28 sm:h-32 rounded-2xl overflow-hidden bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-3.5 flex flex-col justify-between animate-pulse"
                  >
                    <div className="space-y-2">
                      <div className="h-5 w-24 sm:w-28 rounded-md bg-zinc-200 dark:bg-[#242424]" />
                      <div className="h-3 w-16 rounded bg-zinc-200 dark:bg-[#2E2E2E]" />
                    </div>
                    <div className="absolute right-2 -bottom-2 w-16 h-16 sm:w-20 sm:h-20 rounded-xl rotate-12 bg-zinc-200 dark:bg-[#242424] border border-zinc-300/40 dark:border-[#282828]" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {categoryCards.map((cat) => {
                const Icon = cat.Icon;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => openCategory(cat.styleMatch)}
                    className={`group relative h-28 sm:h-32 rounded-2xl overflow-hidden bg-gradient-to-br ${cat.gradientClass} p-3.5 text-left shadow-md hover:brightness-105 transition cursor-pointer flex flex-col justify-between`}
                  >
                    <div className="relative z-10">
                      <h3 className="font-display text-base sm:text-lg font-black text-white drop-shadow-sm">
                        {cat.title}
                      </h3>
                      <span className="text-[11px] font-bold text-white/90 font-mono-num">
                        {cat.count > 0 ? `${cat.count} tracks` : 'Explore genre'}
                      </span>
                    </div>

                    {/* Decorative tilted artwork or icon graphic on bottom right matching Screen 2 */}
                    <div className="absolute right-2 -bottom-2 w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden rotate-12 shadow-xl border border-white/25 bg-black/30 flex items-center justify-center group-hover:scale-105 transition-transform">
                      {cat.coverUrl ? (
                        <ResilientImage
                          src={cat.coverUrl}
                          kind="cover"
                          alt={cat.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Icon className="w-8 h-8 text-white/90" />
                      )}
                    </div>
                  </button>
                );
              })}
              </div>
            )}

            {extraPopulatedCategories.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {extraPopulatedCategories.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => openCategory(sec.id)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 text-xs font-bold text-zinc-900 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{sec.icon}</span>
                    <span>{sec.label}</span>
                    <span className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] font-mono-num">
                      ({sec.items.length})
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Top Charts Banner Card Matching Screen 2 */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg sm:text-xl font-black text-zinc-900 dark:text-white tracking-tight">
                Top Charts
              </h2>
              <button
                type="button"
                onClick={() => openCategory('All')}
                className="inline-flex items-center gap-0.5 text-xs sm:text-sm font-extrabold text-[#15803D] dark:text-[#1ED760] hover:underline cursor-pointer"
              >
                <span>See All</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {catalogLoading && approvedTracks.length === 0 ? (
              <div
                aria-label="Loading top charts"
                className="rounded-2xl bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-4 sm:p-5 flex items-center justify-between gap-4 animate-pulse"
              >
                <div className="flex items-center gap-3.5 sm:gap-4 flex-1 min-w-0">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-zinc-200 dark:bg-[#242424] shrink-0" />
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-[#242424]" />
                    <div className="h-6 w-48 max-w-full rounded bg-zinc-200 dark:bg-[#242424]" />
                    <div className="h-3.5 w-64 max-w-full rounded bg-zinc-200 dark:bg-[#2E2E2E]" />
                  </div>
                </div>
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-zinc-200 dark:bg-[#242424] shrink-0" />
              </div>
            ) : (
            <div
              onClick={() => openCategory('All')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openCategory('All');
                }
              }}
              className="kfx-hero-streaks relative rounded-2xl border border-[#282828] p-4 sm:p-5 flex items-center justify-between gap-4 overflow-hidden shadow-xl cursor-pointer group"
            >
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-[#166534] via-[#1DB954]/30 to-[#121212] border border-[#1DB954]/35 flex flex-col items-center justify-center shrink-0 shadow-lg">
                  <TrendingUp className="w-6 h-6 sm:w-7 sm:h-7 text-[#1ED760]" />
                  <Waves className="w-6 h-3 text-[#FFD000] mt-0.5" />
                </div>
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#FFD000]">
                    <Flame className="w-3 h-3" />
                    <span>Official Ranking</span>
                  </div>
                  <h3 className="font-display text-lg sm:text-2xl font-black text-white leading-tight truncate">
                    Kamweflex Top {Math.max(10, Math.min(100, topChartTracks.length || 100))}
                  </h3>
                  <p className="text-xs text-[#B3B3B3] truncate mt-0.5">
                    {topChartLeader
                      ? `#1 Now: ${topChartLeader.title} — ${topChartLeader.artistName}`
                      : 'Stream the highest-ranked African releases'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePlayTopCharts();
                }}
                aria-label={isChartPlaying ? 'Pause Top Charts' : 'Play Top Charts'}
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shrink-0 shadow-[0_6px_24px_rgba(29,185,84,0.35)] group-hover:scale-105 transition-transform cursor-pointer"
              >
                {isChartPlaying ? (
                  <Pause className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
                ) : (
                  <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current ml-0.5" />
                )}
              </button>
            </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Disc3,
  Download,
  Edit3,
  FileText,
  Headphones,
  ListPlus,
  Lock,
  Pause,
  Play,
  Plus,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import { extractItemEpochMs, usePlatform } from '../context/PlatformContext';
import { BRAND_LOGO_URL } from '../firebase';
import { ActivePageView, Track } from '../types';
import { compareByWebsiteRanking } from '../utils/searchAndStyles';
import { ResilientImage } from './ResilientImage';
import { KamweflexSaveIcon } from './KamweflexSaveIcon';

interface ComputedAlbum {
  key: string;
  title: string;
  artistName: string;
  uploaderIds: string[];
  coverUrl: string;
  year: string;
  genre: string;
  tracks: Track[];
  totalStreams: number;
  newestMs: number;
  isCollectionFallback: boolean;
}

export const AlbumsView: React.FC = () => {
  const {
    tracks,
    users,
    currentProfile,
    isAdmin,
    currentTrack,
    isPlaying,
    favoriteIds,
    activeAlbumKey,
    setActiveAlbumKey,
    playTrack,
    togglePlayPause,
    toggleShuffle,
    shuffleEnabled,
    addToQueue,
    playQueueNext,
    clearQueue,
    downloadTrack,
    downloadingTrackIds,
    getPremiumDownloadUnlockStatus,
    toggleFavorite,
    setSelectedLyricsTrack,
    updateAlbumMetadata,
    setPublicArtistModalProfile,
    setActivePage,
    pushToast,
  } = usePlatform();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'popular' | 'newest' | 'az'>('popular');

  // Edit Album Metadata Modal state (verified artist owner / admin only)
  const [editingAlbum, setEditingAlbum] = useState<ComputedAlbum | null>(null);
  const [editAlbumTitle, setEditAlbumTitle] = useState('');
  const [editAlbumYear, setEditAlbumYear] = useState('');
  const [editAlbumGenre, setEditAlbumGenre] = useState('');
  const [editAlbumCover, setEditAlbumCover] = useState('');
  const [savingAlbum, setSavingAlbum] = useState(false);

  const allAlbums = useMemo<ComputedAlbum[]>(() => {
    const audioTracks = tracks
      .filter((t) => t.status === 'approved' && (t.mediaType || 'audio') !== 'video')
      .sort(compareByWebsiteRanking);

    const taggedMap = new Map<string, ComputedAlbum>();

    for (const tr of audioTracks) {
      const explicitAlbum = (tr.album || '').trim();
      if (!explicitAlbum) continue;
      const ownerScope = (tr.uploaderId || tr.artistName || 'artist').toLowerCase();
      const key = `album::${explicitAlbum.toLowerCase()}::${ownerScope}`;
      const existing = taggedMap.get(key);
      const trackMs = extractItemEpochMs(tr);
      if (existing) {
        existing.tracks.push(tr);
        existing.totalStreams += tr.streams || 0;
        existing.newestMs = Math.max(existing.newestMs, trackMs);
        if (tr.uploaderId && !existing.uploaderIds.includes(tr.uploaderId)) {
          existing.uploaderIds.push(tr.uploaderId);
        }
      } else {
        taggedMap.set(key, {
          key,
          title: explicitAlbum,
          artistName: tr.artistName,
          uploaderIds: tr.uploaderId ? [tr.uploaderId] : [],
          coverUrl: tr.processedCoverUrl || tr.coverUrl || BRAND_LOGO_URL,
          year: tr.year || '2026',
          genre: tr.genre || 'Afrobeats',
          tracks: [tr],
          totalStreams: tr.streams || 0,
          newestMs: trackMs,
          isCollectionFallback: false,
        });
      }
    }

    const explicitAlbums = Array.from(taggedMap.values());
    if (explicitAlbums.length > 0) {
      return explicitAlbums;
    }

    // Fallback to Artist Singles Collections when tracks have not yet been tagged with an album
    const byArtist = new Map<string, ComputedAlbum>();
    for (const tr of audioTracks) {
      const artistKey = (tr.uploaderId || tr.artistName || 'kamweflex-artist').trim().toLowerCase();
      const existing = byArtist.get(artistKey);
      const trackMs = extractItemEpochMs(tr);
      if (existing) {
        existing.tracks.push(tr);
        existing.totalStreams += tr.streams || 0;
        existing.newestMs = Math.max(existing.newestMs, trackMs);
        if (tr.uploaderId && !existing.uploaderIds.includes(tr.uploaderId)) {
          existing.uploaderIds.push(tr.uploaderId);
        }
      } else {
        byArtist.set(artistKey, {
          key: `collection::${artistKey}`,
          title: `${tr.artistName} — Singles Collection`,
          artistName: tr.artistName,
          uploaderIds: tr.uploaderId ? [tr.uploaderId] : [],
          coverUrl: tr.processedCoverUrl || tr.coverUrl || BRAND_LOGO_URL,
          year: tr.year || '2026',
          genre: tr.genre || 'Afrobeats',
          tracks: [tr],
          totalStreams: tr.streams || 0,
          newestMs: trackMs,
          isCollectionFallback: true,
        });
      }
    }
    return Array.from(byArtist.values());
  }, [tracks]);

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    allAlbums.forEach((a) => {
      if (a.genre) set.add(a.genre);
    });
    return ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [allAlbums]);

  const filteredAlbums = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allAlbums.filter((a) => {
      if (selectedGenre !== 'All' && a.genre.toLowerCase() !== selectedGenre.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.artistName.toLowerCase().includes(q) ||
        a.genre.toLowerCase().includes(q) ||
        a.tracks.some((tr) => tr.title.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'newest') return b.newestMs - a.newestMs;
      if (sortBy === 'az') return a.title.localeCompare(b.title);
      return b.totalStreams - a.totalStreams;
    });
  }, [allAlbums, searchQuery, selectedGenre, sortBy]);

  const selectedAlbum = useMemo(
    () => (activeAlbumKey ? allAlbums.find((a) => a.key === activeAlbumKey) || null : null),
    [allAlbums, activeAlbumKey]
  );

  const handlePlayAlbum = (alb: ComputedAlbum, shuffle = false) => {
    if (alb.tracks.length === 0) return;
    clearQueue();
    const list = shuffle ? [...alb.tracks].sort(() => Math.random() - 0.5) : alb.tracks;
    if (shuffle && !shuffleEnabled) {
      toggleShuffle();
    }
    playTrack(list[0]);
    if (list.length > 1) {
      addToQueue(list.slice(1));
    }
  };

  const openEditAlbumModal = (alb: ComputedAlbum) => {
    setEditingAlbum(alb);
    setEditAlbumTitle(alb.isCollectionFallback ? '' : alb.title);
    setEditAlbumYear(alb.year);
    setEditAlbumGenre(alb.genre);
    setEditAlbumCover(alb.coverUrl);
  };

  const handleSaveAlbumMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAlbum || savingAlbum) return;
    const cleanTitle = editAlbumTitle.trim();
    if (!cleanTitle) {
      pushToast('Please enter an album title.', 'warning');
      return;
    }
    setSavingAlbum(true);
    try {
      const ok = await updateAlbumMetadata(
        editingAlbum.tracks.map((t) => t.id),
        {
          album: cleanTitle,
          year: editAlbumYear.trim() || undefined,
          genre: editAlbumGenre.trim() || undefined,
          coverUrl: editAlbumCover.trim() || undefined,
        }
      );
      if (ok) {
        const ownerScope = (
          editingAlbum.uploaderIds[0] ||
          editingAlbum.artistName ||
          'artist'
        ).toLowerCase();
        setActiveAlbumKey(`album::${cleanTitle.toLowerCase()}::${ownerScope}`);
        setEditingAlbum(null);
      }
    } finally {
      setSavingAlbum(false);
    }
  };

  // =========================================================================
  // ALBUM DETAIL VIEW
  // =========================================================================
  if (selectedAlbum) {
    const artistProfile = users.find(
      (u) =>
        selectedAlbum.uploaderIds.includes(u.uid) ||
        (u.stageName || u.displayName || '').toLowerCase() ===
          selectedAlbum.artistName.toLowerCase()
    );
    const canEditThisAlbum = Boolean(
      currentProfile &&
        (isAdmin ||
          selectedAlbum.tracks.some((t) => t.uploaderId === currentProfile.uid))
    );
    const firstTrack = selectedAlbum.tracks[0];
    const isThisAlbumPlaying = Boolean(
      currentTrack &&
        selectedAlbum.tracks.some((t) => t.id === currentTrack.id) &&
        isPlaying
    );

    return (
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveAlbumKey(null)}
            className="min-h-[44px] px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
            <span>Back to All Albums</span>
          </button>

          {canEditThisAlbum && (
            <button
              type="button"
              onClick={() => openEditAlbumModal(selectedAlbum)}
              className="min-h-[44px] px-4 py-2 rounded-full bg-zinc-900 dark:bg-[#242424] hover:bg-[#1DB954] hover:text-[#050505] border border-transparent dark:border-[#383838] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Album Details</span>
            </button>
          )}
        </div>

        {/* Album Hero Card */}
        <div className="rounded-3xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-7 shadow-xl flex flex-col md:flex-row gap-6 items-start md:items-end">
          <ResilientImage
            src={selectedAlbum.coverUrl}
            kind="cover"
            alt={selectedAlbum.title}
            loading="eager"
            className="w-40 h-40 sm:w-48 sm:h-48 rounded-2xl object-cover shadow-2xl border border-zinc-200 dark:border-[#282828] shrink-0"
          />

          <div className="flex-1 min-w-0 space-y-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
              {selectedAlbum.isCollectionFallback ? 'Artist Release Collection' : 'Kamweflex Album'}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight break-words">
              {selectedAlbum.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-zinc-600 dark:text-[#B3B3B3] font-semibold">
              <button
                type="button"
                onClick={() => {
                  if (artistProfile) setPublicArtistModalProfile(artistProfile);
                }}
                className={`inline-flex items-center gap-1 font-extrabold text-zinc-900 dark:text-white ${
                  artistProfile ? 'hover:text-[#15803D] dark:hover:text-[#1ED760] cursor-pointer' : ''
                }`}
              >
                <span>{selectedAlbum.artistName}</span>
                {artistProfile?.artistVerified && (
                  <CheckCircle2 className="w-4 h-4 text-[#1DB954]" />
                )}
              </button>
              <span>·</span>
              <span>{selectedAlbum.year}</span>
              <span>·</span>
              <span>{selectedAlbum.genre}</span>
              <span>·</span>
              <span className="font-mono-num">
                {selectedAlbum.tracks.length} {selectedAlbum.tracks.length === 1 ? 'track' : 'tracks'}
              </span>
              <span>·</span>
              <span className="font-mono-num inline-flex items-center gap-1">
                <Headphones className="w-3.5 h-3.5 text-[#1DB954]" />
                {selectedAlbum.totalStreams.toLocaleString()} plays
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (isThisAlbumPlaying) togglePlayPause();
                  else handlePlayAlbum(selectedAlbum, false);
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-lg whitespace-nowrap cursor-pointer"
              >
                {isThisAlbumPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
                <span>{isThisAlbumPlaying ? 'Pause' : 'Play All'}</span>
              </button>

              <button
                type="button"
                onClick={() => handlePlayAlbum(selectedAlbum, true)}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Shuffle className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                <span>Shuffle</span>
              </button>

              <button
                type="button"
                onClick={() => addToQueue(selectedAlbum.tracks)}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <ListPlus className="w-4 h-4 text-[#D97706] dark:text-[#FFD000]" />
                <span>Add to Queue</span>
              </button>
            </div>
          </div>
        </div>

        {/* Album Tracklist */}
        <div className="rounded-3xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] overflow-hidden shadow-lg">
          <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-[#282828] flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
            <span>Tracklist ({selectedAlbum.tracks.length})</span>
            {firstTrack && <span>Duration &amp; Actions</span>}
          </div>

          <div className="divide-y divide-zinc-200/70 dark:divide-[#282828]">
            {selectedAlbum.tracks.map((tr, index) => {
              const isTrackActive = currentTrack?.id === tr.id;
              const isTrackPlaying = isTrackActive && isPlaying;
              const isFav = favoriteIds.has(tr.id);

              return (
                <div
                  key={tr.id}
                  className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-3 transition ${
                    isTrackActive
                      ? 'bg-[#1DB954]/10'
                      : 'hover:bg-zinc-50 dark:hover:bg-[#242424]'
                  }`}
                >
                  <div
                    onClick={() => (isTrackActive ? togglePlayPause() : playTrack(tr))}
                    className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                  >
                    <span className="w-6 text-xs font-mono-num font-bold text-zinc-400 text-center shrink-0">
                      {index + 1}
                    </span>
                    <ResilientImage
                      src={tr.processedCoverUrl || tr.coverUrl}
                      kind="cover"
                      alt={tr.title}
                      className="w-11 h-11 rounded-xl object-cover shrink-0 border border-zinc-200 dark:border-[#282828]"
                    />
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-extrabold truncate ${
                          isTrackActive ? 'text-[#15803D] dark:text-[#1DB954]' : ''
                        }`}
                      >
                        {tr.title}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                        {tr.artistName}
                        {tr.featuring ? ` ft. ${tr.featuring}` : ''} ·{' '}
                        <span className="font-mono-num">{tr.streams.toLocaleString()} plays</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => (isTrackActive ? togglePlayPause() : playTrack(tr))}
                      aria-label={isTrackPlaying ? `Pause ${tr.title}` : `Play ${tr.title}`}
                      className="w-9 h-9 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center cursor-pointer"
                    >
                      {isTrackPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => playQueueNext(tr)}
                      title="Play Next"
                      aria-label="Play Next"
                      className="hidden sm:flex w-9 h-9 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] items-center justify-center text-zinc-600 dark:text-[#B3B3B3] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => addToQueue(tr)}
                      title="Add to Queue"
                      aria-label="Add to Queue"
                      className="hidden sm:flex w-9 h-9 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] items-center justify-center text-zinc-600 dark:text-[#B3B3B3] cursor-pointer"
                    >
                      <ListPlus className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void toggleFavorite(tr)}
                      title={isFav ? 'Saved' : 'Save'}
                      aria-label={isFav ? 'Remove from saved' : 'Save track'}
                      className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                        isFav
                          ? 'bg-[#1DB954]/15 text-[#1DB954] border border-[#1DB954]/35'
                          : 'bg-zinc-100 dark:bg-[#242424] text-zinc-500 hover:text-[#1DB954]'
                      }`}
                    >
                      <KamweflexSaveIcon saved={isFav} className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedLyricsTrack(tr)}
                      title="Lyrics, Credits & Listen On"
                      aria-label="View Lyrics & Listen On Platforms"
                      className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] flex items-center justify-center text-zinc-500 dark:text-[#B3B3B3] cursor-pointer"
                    >
                      <FileText className="w-4 h-4" />
                    </button>

                    {(() => {
                      const dlUnlock = getPremiumDownloadUnlockStatus(tr);
                      const dlBusy = Boolean(downloadingTrackIds[tr.id]);
                      const dlLocked = !dlUnlock.unlocked;
                      return (
                        <button
                          type="button"
                          disabled={dlLocked || dlBusy}
                          onClick={() => {
                            if (!dlLocked && !dlBusy) {
                              void downloadTrack(tr);
                            }
                          }}
                          title={
                            dlBusy
                              ? 'Starting download...'
                              : dlLocked
                              ? 'Listen longer to unlock download'
                              : 'Download MP3'
                          }
                          aria-label={dlLocked ? 'Download locked until previewed' : 'Download MP3'}
                          className={`h-9 rounded-full flex items-center justify-center ${
                            dlLocked || dlBusy
                              ? 'px-2.5 gap-1 bg-zinc-100 dark:bg-[#242424] text-[#D97706] dark:text-[#FFD000] border border-[#FFD000]/30 text-[10px] font-extrabold opacity-80 cursor-not-allowed'
                              : 'w-9 bg-[#1DB954]/15 hover:bg-[#1DB954]/25 text-[#15803D] dark:text-[#1DB954] cursor-pointer'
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
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Edit Album Metadata Modal */}
        {editingAlbum && (
          <div
            onClick={() => setEditingAlbum(null)}
            className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleSaveAlbumMetadata}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-extrabold">Edit Album Metadata</h3>
                <button
                  type="button"
                  onClick={() => setEditingAlbum(null)}
                  className="p-1.5 rounded-full bg-zinc-100 dark:bg-[#242424] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold mb-1">Album Title *</label>
                  <input
                    type="text"
                    required
                    value={editAlbumTitle}
                    onChange={(e) => setEditAlbumTitle(e.target.value)}
                    placeholder="e.g. Lagos Nights Deluxe"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm focus:outline-none focus:border-[#1DB954]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-extrabold mb-1">Release Year</label>
                    <input
                      type="text"
                      value={editAlbumYear}
                      onChange={(e) => setEditAlbumYear(e.target.value)}
                      placeholder="2026"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm focus:outline-none focus:border-[#1DB954]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold mb-1">Genre</label>
                    <input
                      type="text"
                      value={editAlbumGenre}
                      onChange={(e) => setEditAlbumGenre(e.target.value)}
                      placeholder="Afrobeats"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm focus:outline-none focus:border-[#1DB954]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-extrabold mb-1">Album Cover URL</label>
                  <input
                    type="url"
                    value={editAlbumCover}
                    onChange={(e) => setEditAlbumCover(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs focus:outline-none focus:border-[#1DB954]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAlbum(null)}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAlbum}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {savingAlbum ? 'Saving...' : 'Save Album'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // ALBUMS GRID BROWSER VIEW
  // =========================================================================
  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
      {/* Header Banner */}
      <div className="rounded-3xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
            <Disc3 className="w-4 h-4" />
            <span>Kamweflex Albums &amp; Collections</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            Albums &amp; Curated Releases
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-[#B3B3B3] max-w-2xl">
            Stream complete albums, queue entire projects with gapless playback, or discover curated artist singles collections.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActivePage(ActivePageView.PLAYLISTS)}
          className="min-h-[44px] px-4 py-2.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
        >
          Open My Playlists →
        </button>
      </div>

      {/* Search, Sort & Genre Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search albums, artists, or song titles..."
              className="w-full min-h-[44px] pl-10 pr-9 py-2 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-xs sm:text-sm focus:outline-none focus:border-[#1DB954]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'popular' | 'newest' | 'az')}
            aria-label="Sort albums"
            className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-xs font-extrabold cursor-pointer"
          >
            <option value="popular">Most Streamed</option>
            <option value="newest">Newest Releases</option>
            <option value="az">Title (A–Z)</option>
          </select>
        </div>

        {availableGenres.length > 2 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {availableGenres.map((genre) => {
              const active = selectedGenre === genre;
              return (
                <button
                  key={genre}
                  type="button"
                  onClick={() => setSelectedGenre(genre)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition ${
                    active
                      ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] shadow-sm'
                      : 'bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-[#B3B3B3] hover:border-[#1DB954]/50'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Albums Grid */}
      {filteredAlbums.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-300 dark:border-[#282828] bg-zinc-50/70 dark:bg-[#181818]/60 px-6 py-14 text-center space-y-3">
          <Disc3 className="w-10 h-10 text-[#15803D] dark:text-[#1DB954] mx-auto opacity-80" />
          <h2 className="font-display text-lg font-extrabold">No Matching Albums Found</h2>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-[#B3B3B3] max-w-md mx-auto">
            Try clearing your search or switching back to all genres to browse every Kamweflex album and collection.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {filteredAlbums.map((alb) => {
            const isAlbPlaying = Boolean(
              currentTrack &&
                alb.tracks.some((t) => t.id === currentTrack.id) &&
                isPlaying
            );
            return (
              <div
                key={alb.key}
                onClick={() => setActiveAlbumKey(alb.key)}
                className="group rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] hover:border-[#1DB954]/60 p-3 space-y-3 transition shadow-sm hover:shadow-xl cursor-pointer flex flex-col"
              >
                <div className="relative aspect-square rounded-xl overflow-hidden bg-[#121212]">
                  <ResilientImage
                    src={alb.coverUrl}
                    kind="cover"
                    alt={alb.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isAlbPlaying) togglePlayPause();
                      else handlePlayAlbum(alb, false);
                    }}
                    aria-label={isAlbPlaying ? `Pause ${alb.title}` : `Play ${alb.title}`}
                    className="absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shadow-xl transition transform group-hover:scale-105 cursor-pointer"
                  >
                    {isAlbPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>
                </div>

                <div className="min-w-0 space-y-1 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="font-display text-sm font-extrabold truncate group-hover:text-[#15803D] dark:group-hover:text-[#1ED760] transition-colors">
                      {alb.title}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                      {alb.artistName}
                    </div>
                  </div>
                  <div className="text-[11px] text-zinc-400 font-mono-num truncate">
                    {alb.tracks.length} {alb.tracks.length === 1 ? 'track' : 'tracks'} · {alb.year}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

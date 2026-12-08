import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Disc3,
  Download,
  FileText,
  Heart,
  ListMusic,
  MoreVertical,
  Pause,
  Play,
  Plus,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../firebase';
import { usePlatform } from '../context/PlatformContext';
import { ActivePageView, Track } from '../types';
import { compareByWebsiteRanking, computeRankedArtists } from '../utils/searchAndStyles';
import { ResilientImage } from './ResilientImage';

type LibraryTab = 'playlists' | 'albums' | 'downloads' | 'artists';

export const LibraryView: React.FC = () => {
  const {
    firebaseUser,
    tracks,
    users,
    playlists,
    favoriteIds,
    followingIds,
    downloadedTrackIds,
    offlineTracks,
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    playVideo,
    playPlaylist,
    createPlaylist,
    deletePlaylist,
    openAlbum,
    openArtistProfilePage,
    setSelectedLyricsTrack,
    setActivePage,
    setShowAuthModal,
    pushToast,
  } = usePlatform();

  const [activeTab, setActiveTab] = useState<LibraryTab>('playlists');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [creatingPl, setCreatingPl] = useState(false);
  const [filterVisible, setFilterVisible] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const q = filterText.trim().toLowerCase();

  const approvedTracks = useMemo(
    () => tracks.filter((t) => t.status === 'approved'),
    [tracks]
  );

  const likedTracks = useMemo(
    () => approvedTracks.filter((t) => favoriteIds.has(t.id)),
    [approvedTracks, favoriteIds]
  );

  const filteredPlaylists = useMemo(() => {
    if (!q) return playlists;
    return playlists.filter((pl) => pl.name.toLowerCase().includes(q));
  }, [playlists, q]);

  const realAlbums = useMemo(() => {
    const map = new Map<
      string,
      { key: string; title: string; artistName: string; coverUrl: string; trackCount: number; firstTrack: Track }
    >();
    const audio = approvedTracks
      .filter((t) => (t.mediaType || 'audio') !== 'video')
      .sort(compareByWebsiteRanking);

    for (const tr of audio) {
      const alb = (tr.album || '').trim() || `${tr.artistName} — Singles`;
      const key = `${(tr.album || '').trim() ? 'album' : 'collection'}::${alb.toLowerCase()}::${tr.artistName.toLowerCase()}`;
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
    const list = Array.from(map.values());
    if (!q) return list;
    return list.filter(
      (a) => a.title.toLowerCase().includes(q) || a.artistName.toLowerCase().includes(q)
    );
  }, [approvedTracks, q]);

  // Strictly real downloaded / offline-cached tracks (never fabricated!)
  const realDownloadedTracks = useMemo(() => {
    const byId = new Map<string, Track>();
    for (const tr of approvedTracks) {
      byId.set(tr.id, tr);
    }
    const result: Track[] = [];
    const seen = new Set<string>();

    for (const id of downloadedTrackIds) {
      const found = byId.get(id);
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        result.push(found);
      }
    }
    for (const off of offlineTracks) {
      if (!off) continue;
      const oid = String(off.id || '');
      if (oid && seen.has(oid)) continue;
      const fromCatalog = oid ? byId.get(oid) : undefined;
      if (fromCatalog) {
        seen.add(fromCatalog.id);
        result.push(fromCatalog);
      } else if (off.title && off.audioUrl) {
        const synthesized: Track = {
          id: oid || `offline_${result.length}`,
          title: String(off.title),
          artistName: String(off.artistName || 'Kamweflex Artist'),
          featuring: '',
          genre: String(off.genre || 'Offline'),
          year: '2026',
          duration: String(off.duration || ''),
          description: '',
          lyrics: '',
          audioUrl: String(off.audioUrl),
          coverUrl: String(off.coverUrl || BRAND_LOGO_URL),
          uploaderId: '',
          uploaderName: String(off.artistName || ''),
          status: 'approved',
          streams: 0,
          downloads: 0,
          rank: 0,
          isPremium: false,
          featured: false,
          kmCoinsEarned: 0,
          flagged: false,
        };
        seen.add(synthesized.id);
        result.push(synthesized);
      }
    }
    if (!q) return result;
    return result.filter(
      (t) => t.title.toLowerCase().includes(q) || t.artistName.toLowerCase().includes(q)
    );
  }, [approvedTracks, downloadedTrackIds, offlineTracks, q]);

  const artistDirectory = useMemo(() => {
    const all = computeRankedArtists(tracks, users, q);
    // Prioritize artists the user follows first
    return [...all].sort((a, b) => {
      const aFol = a.matchedProfile && followingIds.has(a.matchedProfile.uid) ? 1 : 0;
      const bFol = b.matchedProfile && followingIds.has(b.matchedProfile.uid) ? 1 : 0;
      return bFol - aFol;
    });
  }, [tracks, users, q, followingIds]);

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    const clean = newPlaylistName.trim();
    if (!clean) return;
    setCreatingPl(true);
    try {
      await createPlaylist(clean);
      setNewPlaylistName('');
      setShowCreateForm(false);
    } finally {
      setCreatingPl(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-5 pb-28 md:pb-10">
      {/* Screen 5 Top Bar: Library Header + Search & + Buttons */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-black text-zinc-900 dark:text-white tracking-tight">
            Your Library
          </h1>
          <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
            Playlists, albums, offline downloads &amp; followed artists
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setFilterVisible((v) => !v)}
            aria-label="Filter library"
            className={`w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer transition ${
              filterVisible
                ? 'bg-[#1DB954] border-[#1DB954] text-[#050505]'
                : 'bg-zinc-100 dark:bg-[#181818] border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-white'
            }`}
          >
            <Search className="w-4.5 h-4.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (!firebaseUser) {
                setShowAuthModal(true);
                return;
              }
              setActiveTab('playlists');
              setShowCreateForm((v) => !v);
            }}
            aria-label="Create playlist"
            className="w-10 h-10 rounded-full bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954] text-zinc-800 dark:text-white flex items-center justify-center cursor-pointer transition"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Expandable Library Search Bar */}
      {filterVisible && (
        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter playlists, albums, downloads, or artists..."
            className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-[#1DB954]"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText('')}
              aria-label="Clear filter"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Filter Pills Row: Playlists | Albums | Downloads | Artists */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'playlists', label: 'Playlists' },
            { id: 'albums', label: 'Albums' },
            { id: 'downloads', label: `Downloads (${realDownloadedTracks.length})` },
            { id: 'artists', label: 'Artists' },
          ] as Array<{ id: LibraryTab; label: string }>
        ).map((pill) => {
          const active = activeTab === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setActiveTab(pill.id)}
              className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 transition cursor-pointer ${
                active
                  ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505]'
                  : 'bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PLAYLISTS */}
      {activeTab === 'playlists' && (
        <div className="space-y-3">
          {/* + Create Playlist Interactive Row */}
          {!showCreateForm ? (
            <button
              type="button"
              onClick={() => {
                if (!firebaseUser) {
                  setShowAuthModal(true);
                  return;
                }
                setShowCreateForm(true);
              }}
              className="w-full p-2.5 rounded-2xl hover:bg-zinc-100 dark:hover:bg-[#181818] flex items-center gap-3.5 text-left transition cursor-pointer"
            >
              <div className="w-14 h-14 rounded-xl bg-zinc-200 dark:bg-[#242424] border border-zinc-300 dark:border-[#282828] flex items-center justify-center text-zinc-800 dark:text-white shrink-0">
                <Plus className="w-6 h-6" />
              </div>
              <div>
                <div className="font-extrabold text-sm sm:text-base text-zinc-900 dark:text-white">
                  Create Playlist
                </div>
                <div className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                  Organize your favorite songs
                </div>
              </div>
            </button>
          ) : (
            <form
              onSubmit={handleCreatePlaylist}
              className="p-4 rounded-2xl bg-white dark:bg-[#181818] border border-[#1DB954]/40 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1ED760]">
                  New Playlist
                </span>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  required
                  autoFocus
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="e.g. Afrobeats Vibes, Gospel Mix..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm focus:outline-none focus:border-[#1DB954]"
                />
                <button
                  type="submit"
                  disabled={creatingPl}
                  className="px-5 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {creatingPl ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          )}

          {/* Liked Songs Special Purple Gradient Tile Matching Screen 5 */}
          <div className="relative p-2.5 rounded-2xl hover:bg-zinc-100 dark:hover:bg-[#181818] flex items-center justify-between gap-3 transition">
            <button
              type="button"
              onClick={() => {
                if (likedTracks.length === 0) {
                  setActivePage(ActivePageView.SEARCH);
                  return;
                }
                const first = likedTracks[0];
                if (first.mediaType === 'video') playVideo(first);
                else playTrack(first);
              }}
              className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-[#6D28D9] via-[#9333EA] to-[#EC4899] flex items-center justify-center text-white shadow-md shrink-0">
                <Heart className="w-6 h-6 fill-white" />
              </div>
              <div className="min-w-0">
                <div className="font-extrabold text-sm sm:text-base text-zinc-900 dark:text-white truncate">
                  Liked Songs
                </div>
                <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] font-mono-num">
                  {likedTracks.length} {likedTracks.length === 1 ? 'song' : 'songs'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActivePage(ActivePageView.PLAYLISTS)}
              aria-label="Open liked songs and playlists"
              className="w-9 h-9 rounded-full hover:bg-zinc-200 dark:hover:bg-[#242424] text-zinc-500 dark:text-[#B3B3B3] flex items-center justify-center cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>

          {/* Saved User Playlists */}
          {filteredPlaylists.map((pl) => {
            const firstCover =
              pl.coverUrl ||
              approvedTracks.find((t) => pl.trackIds.includes(t.id))?.coverUrl ||
              BRAND_LOGO_URL;
            const menuOpen = openMenuId === pl.id;

            return (
              <div
                key={pl.id}
                className="relative p-2.5 rounded-2xl hover:bg-zinc-100 dark:hover:bg-[#181818] flex items-center justify-between gap-3 transition"
              >
                <button
                  type="button"
                  onClick={() => playPlaylist(pl)}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <ResilientImage
                    src={firstCover}
                    kind="cover"
                    alt={pl.name}
                    className="w-14 h-14 rounded-xl object-cover shrink-0 bg-[#121212] border border-zinc-200 dark:border-[#282828]"
                  />
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm sm:text-base text-zinc-900 dark:text-white truncate">
                      {pl.name}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] font-mono-num">
                      {pl.trackIds.length} {pl.trackIds.length === 1 ? 'song' : 'songs'}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenMenuId(menuOpen ? null : pl.id)}
                  aria-label={`More actions for ${pl.name}`}
                  className="w-9 h-9 rounded-full hover:bg-zinc-200 dark:hover:bg-[#242424] text-zinc-500 dark:text-[#B3B3B3] flex items-center justify-center cursor-pointer"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {menuOpen && (
                  <div className="absolute right-3 top-16 w-48 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] shadow-2xl p-1.5 z-30 text-xs space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        playPlaylist(pl);
                        setOpenMenuId(null);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#242424] flex items-center gap-2 text-left cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 text-[#1DB954]" />
                      <span>Play Playlist</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        setActivePage(ActivePageView.PLAYLISTS);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#242424] flex items-center gap-2 text-left cursor-pointer"
                    >
                      <ListMusic className="w-3.5 h-3.5 text-[#1DB954]" />
                      <span>Open Full Editor</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setOpenMenuId(null);
                        await navigator.clipboard
                          ?.writeText(`Listen to "${pl.name}" playlist on Kamweflex.com`)
                          .catch(() => {});
                        pushToast(`Copied playlist info for "${pl.name}"`, 'success');
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#242424] flex items-center gap-2 text-left cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#FFD000]" />
                      <span>Share</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        void deletePlaylist(pl.id);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-rose-500/15 text-rose-500 flex items-center gap-2 text-left cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Playlist</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setActivePage(ActivePageView.PLAYLISTS)}
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#15803D] dark:text-[#1ED760] hover:underline cursor-pointer"
            >
              <span>Open Advanced Playlist Manager</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: ALBUMS */}
      {activeTab === 'albums' && (
        <div className="space-y-3">
          {realAlbums.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-10 text-center text-xs text-zinc-500 dark:text-[#B3B3B3]">
              No albums available yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {realAlbums.map((alb) => (
                <button
                  key={alb.key}
                  type="button"
                  onClick={() => openAlbum(alb.key)}
                  className="p-3 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ResilientImage
                      src={alb.coverUrl}
                      kind="cover"
                      alt={alb.title}
                      className="w-14 h-14 rounded-xl object-cover shrink-0 bg-[#121212]"
                    />
                    <div className="min-w-0">
                      <div className="font-extrabold text-sm text-zinc-900 dark:text-white truncate">
                        {alb.title}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                        {alb.artistName} · {alb.trackCount} track{alb.trackCount === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                  <Disc3 className="w-5 h-5 text-[#1DB954] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DOWNLOADS (Strictly Real Downloads + Offline Cached Audio) */}
      {activeTab === 'downloads' && (
        <div className="space-y-3">
          {realDownloadedTracks.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-10 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#1DB954]/15 text-[#15803D] dark:text-[#1DB954] flex items-center justify-center">
                <Download className="w-6 h-6" />
              </div>
              <div>
                <p className="font-extrabold text-sm text-zinc-900 dark:text-white">
                  No downloaded tracks yet
                </p>
                <p className="text-xs text-zinc-500 dark:text-[#B3B3B3] mt-1">
                  Download any track on Kamweflex to access your saved library here.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePage(ActivePageView.SEARCH)}
                className="px-5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer"
              >
                Discover Music
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {realDownloadedTracks.map((tr) => {
                const playing = currentTrack?.id === tr.id && isPlaying;
                return (
                  <div
                    key={tr.id}
                    onClick={() =>
                      tr.mediaType === 'video'
                        ? playVideo(tr)
                        : playing
                        ? togglePlayPause()
                        : playTrack(tr)
                    }
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        playTrack(tr);
                      }
                    }}
                    className="p-3 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ResilientImage
                        src={tr.coverUrl}
                        kind="cover"
                        alt={tr.title}
                        className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#121212]"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-zinc-900 dark:text-white truncate">
                          {tr.title}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                          {tr.artistName} · Downloaded
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLyricsTrack(tr);
                        }}
                        title="Lyrics & Listen On"
                        aria-label={`Lyrics and Listen On links for ${tr.title}`}
                        className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] text-zinc-600 dark:text-[#B3B3B3] hover:text-[#15803D] dark:hover:text-[#1ED760] flex items-center justify-center cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                      <span className="w-10 h-10 rounded-full bg-[#1DB954] text-[#050505] flex items-center justify-center shrink-0">
                        {playing ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ARTISTS */}
      {activeTab === 'artists' && (
        <div className="space-y-3">
          {artistDirectory.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-8 text-center text-xs text-zinc-500 dark:text-[#B3B3B3]">
              No artists found.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {artistDirectory.map((art) => {
                const isFollowed = Boolean(
                  art.matchedProfile && followingIds.has(art.matchedProfile.uid)
                );
                return (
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
                    className="p-3 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ResilientImage
                        src={art.avatarUrl}
                        kind="avatar"
                        alt={art.artistName}
                        className="w-12 h-12 rounded-full object-cover border-2 border-[#1DB954]/65 shrink-0 bg-[#121212]"
                      />
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-zinc-900 dark:text-white truncate inline-flex items-center gap-1">
                          <span className="truncate">{art.artistName}</span>
                          {art.verified && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#1DB954] shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                          {isFollowed ? 'Following · ' : ''}
                          {art.genre} · {art.releaseCount} release
                          {art.releaseCount === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

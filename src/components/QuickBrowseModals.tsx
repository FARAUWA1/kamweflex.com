import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Disc3,
  FileText,
  Headphones,
  ListMusic,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { BRAND_LOGO_URL } from '../firebase';
import { ActivePageView, Track } from '../types';
import { compareByWebsiteRanking, computeRankedArtists } from '../utils/searchAndStyles';
import { ResilientImage } from './ResilientImage';
import { KamweflexSaveIcon } from './KamweflexSaveIcon';

export type QuickBrowseModalKind = 'playlists' | 'artists' | 'albums' | null;

interface QuickBrowseModalsProps {
  activeModal: QuickBrowseModalKind;
  onClose: () => void;
  onBrowseArtistCatalog?: (artistName: string) => void;
}

export const QuickBrowseModals: React.FC<QuickBrowseModalsProps> = ({
  activeModal,
  onClose,
  onBrowseArtistCatalog,
}) => {
  const {
    firebaseUser,
    tracks,
    users,
    playlists,
    activePlaylistId,
    favoriteIds,
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    playVideo,
    createPlaylist,
    toggleTrackInPlaylist,
    deletePlaylist,
    playPlaylist,
    clearActivePlaylist,
    setSelectedLyricsTrack,
    openArtistProfilePage,
    setShowAuthModal,
    setActivePage,
    openAlbum,
  } = usePlatform();

  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [creatingPl, setCreatingPl] = useState(false);
  const [expandedPlaylistId, setExpandedPlaylistId] = useState<string | null>(null);
  const [artistFilter, setArtistFilter] = useState('');
  const [albumFilter, setAlbumFilter] = useState('');
  const [selectedAlbumKey, setSelectedAlbumKey] = useState<string | null>(null);

  const approvedTracks = useMemo(
    () => tracks.filter((t) => t.status === 'approved'),
    [tracks]
  );

  const favoriteTracks = useMemo(
    () => approvedTracks.filter((t) => favoriteIds.has(t.id)),
    [approvedTracks, favoriteIds]
  );

  const rankedArtists = useMemo(
    () => computeRankedArtists(tracks, users, artistFilter),
    [tracks, users, artistFilter]
  );

  // Build real albums from explicit `track.album` metadata, falling back cleanly to Artist Releases collections if none have album tags
  const albumGroups = useMemo(() => {
    const audioTracks = approvedTracks
      .filter((t) => (t.mediaType || 'audio') !== 'video')
      .sort(compareByWebsiteRanking);

    const taggedMap = new Map<
      string,
      {
        key: string;
        title: string;
        artistName: string;
        coverUrl: string;
        year: string;
        genre: string;
        tracks: Track[];
        totalStreams: number;
        isCollectionFallback: boolean;
      }
    >();

    for (const tr of audioTracks) {
      const explicitAlbum = (tr.album || '').trim();
      if (!explicitAlbum) continue;
      const key = `album::${explicitAlbum.toLowerCase()}::${(tr.artistName || '').toLowerCase()}`;
      const existing = taggedMap.get(key);
      if (existing) {
        existing.tracks.push(tr);
        existing.totalStreams += tr.streams || 0;
      } else {
        taggedMap.set(key, {
          key,
          title: explicitAlbum,
          artistName: tr.artistName,
          coverUrl: tr.coverUrl || BRAND_LOGO_URL,
          year: tr.year || '2026',
          genre: tr.genre || 'Afrobeats',
          tracks: [tr],
          totalStreams: tr.streams || 0,
          isCollectionFallback: false,
        });
      }
    }

    const explicitAlbums = Array.from(taggedMap.values());
    if (explicitAlbums.length === 0) {
      const byArtist = new Map<
        string,
        {
          key: string;
          title: string;
          artistName: string;
          coverUrl: string;
          year: string;
          genre: string;
          tracks: Track[];
          totalStreams: number;
          isCollectionFallback: boolean;
        }
      >();
      for (const tr of audioTracks) {
        const artistKey = (tr.artistName || 'Kamweflex Artist').trim().toLowerCase();
        const existing = byArtist.get(artistKey);
        if (existing) {
          existing.tracks.push(tr);
          existing.totalStreams += tr.streams || 0;
        } else {
          byArtist.set(artistKey, {
            key: `collection::${artistKey}`,
            title: `${tr.artistName} — Singles Collection`,
            artistName: tr.artistName,
            coverUrl: tr.coverUrl || BRAND_LOGO_URL,
            year: tr.year || '2026',
            genre: tr.genre || 'Afrobeats',
            tracks: [tr],
            totalStreams: tr.streams || 0,
            isCollectionFallback: true,
          });
        }
      }
      const collections = Array.from(byArtist.values()).sort(
        (a, b) => b.totalStreams - a.totalStreams
      );
      const q = albumFilter.trim().toLowerCase();
      return q
        ? collections.filter(
            (c) =>
              c.title.toLowerCase().includes(q) ||
              c.artistName.toLowerCase().includes(q) ||
              c.genre.toLowerCase().includes(q)
          )
        : collections;
    }

    const sorted = explicitAlbums.sort((a, b) => b.totalStreams - a.totalStreams);
    const q = albumFilter.trim().toLowerCase();
    return q
      ? sorted.filter(
          (a) =>
            a.title.toLowerCase().includes(q) ||
            a.artistName.toLowerCase().includes(q) ||
            a.genre.toLowerCase().includes(q)
        )
      : sorted;
  }, [approvedTracks, albumFilter]);

  if (!activeModal) return null;

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      onClose();
      setShowAuthModal(true);
      return;
    }
    const clean = newPlaylistName.trim();
    if (!clean) return;
    setCreatingPl(true);
    try {
      const createdId = await createPlaylist(clean);
      if (createdId && currentTrack) {
        await toggleTrackInPlaylist(createdId, currentTrack.id);
      }
      setNewPlaylistName('');
    } finally {
      setCreatingPl(false);
    }
  };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={
        activeModal === 'playlists'
          ? 'Playlists'
          : activeModal === 'artists'
          ? 'Artists Directory'
          : 'Albums & Collections'
      }
      className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[86vh] rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] shadow-2xl flex flex-col overflow-hidden text-zinc-900 dark:text-white"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-[#282828] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#15803D] dark:text-[#1DB954] flex items-center justify-center shrink-0">
              {activeModal === 'playlists' ? (
                <ListMusic className="w-5 h-5" />
              ) : activeModal === 'artists' ? (
                <Users className="w-5 h-5" />
              ) : (
                <Disc3 className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold truncate">
                {activeModal === 'playlists'
                  ? 'My Playlists & Favorites'
                  : activeModal === 'artists'
                  ? 'Kamweflex Artists'
                  : 'Albums & Collections'}
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                {activeModal === 'playlists'
                  ? `${playlists.length} saved playlist${playlists.length === 1 ? '' : 's'} · ${favoriteTracks.length} liked track${favoriteTracks.length === 1 ? '' : 's'}`
                  : activeModal === 'artists'
                  ? `${rankedArtists.length} active creator${rankedArtists.length === 1 ? '' : 's'}`
                  : `${albumGroups.length} curated release collection${albumGroups.length === 1 ? '' : 's'}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(activeModal === 'playlists' || activeModal === 'albums') && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setActivePage(
                    activeModal === 'playlists' ? ActivePageView.PLAYLISTS : ActivePageView.ALBUMS
                  );
                }}
                className="px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-[#1DB954] hover:text-[#050505] border border-zinc-200 dark:border-[#383838] text-[11px] font-extrabold cursor-pointer transition"
              >
                Full Page →
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] text-zinc-600 dark:text-[#B3B3B3] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* PLAYLISTS VIEW */}
          {activeModal === 'playlists' && (
            <>
              {activePlaylistId && (
                <div className="p-3 rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/35 flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#15803D] dark:text-[#1DB954] truncate">
                    Active playlist queue playing
                  </span>
                  <button
                    type="button"
                    onClick={clearActivePlaylist}
                    className="px-3 py-1 rounded-full bg-[#121212] border border-[#282828] text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    Return to Full Catalog
                  </button>
                </div>
              )}

              {/* Saved Favorites Quick Card */}
              <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#1DB954] flex items-center justify-center shrink-0">
                    <KamweflexSaveIcon saved className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm truncate">Liked Songs &amp; Videos</div>
                    <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">
                      {favoriteTracks.length} saved item{favoriteTracks.length === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>
                {favoriteTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const first = favoriteTracks[0];
                      if (first.mediaType === 'video') playVideo(first);
                      else playTrack(first);
                      onClose();
                    }}
                    className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play</span>
                  </button>
                )}
              </div>

              {/* Create Playlist Form */}
              <form
                onSubmit={handleCreatePlaylist}
                className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] space-y-2"
              >
                <div className="text-xs font-extrabold">Create New Playlist</div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="e.g. Naija Afrobeats Vibes"
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#383838] text-xs focus:outline-none focus:border-[#1DB954]"
                  />
                  <button
                    type="submit"
                    disabled={creatingPl}
                    className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{firebaseUser ? 'Create Playlist' : 'Sign In to Create'}</span>
                  </button>
                </div>
              </form>

              {/* Saved Playlists */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                  Saved Playlists ({playlists.length})
                </div>

                {playlists.length === 0 ? (
                  <div className="py-8 text-center text-xs text-zinc-500 dark:text-[#B3B3B3] border border-dashed border-zinc-300 dark:border-[#282828] rounded-2xl">
                    {firebaseUser
                      ? 'No saved playlists yet. Create one above to collect your favorite songs!'
                      : 'Sign in to create and sync your custom playlists across devices.'}
                  </div>
                ) : (
                  playlists.map((pl) => {
                    const plTracks = pl.trackIds
                      .map((id) => approvedTracks.find((t) => t.id === id))
                      .filter((t): t is Track => Boolean(t));
                    const isPlayingThis = activePlaylistId === pl.id;
                    const hasCurrent = Boolean(currentTrack && pl.trackIds.includes(currentTrack.id));
                    const expanded = expandedPlaylistId === pl.id;

                    return (
                      <div
                        key={pl.id}
                        className={`rounded-2xl border overflow-hidden ${
                          isPlayingThis
                            ? 'border-[#1DB954]/55 bg-[#1DB954]/10'
                            : 'border-zinc-200 dark:border-[#282828] bg-zinc-50/70 dark:bg-[#242424]'
                        }`}
                      >
                        <div className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedPlaylistId(expanded ? null : pl.id)}
                            className="min-w-0 text-left flex-1 cursor-pointer"
                          >
                            <div className="font-extrabold text-sm truncate">{pl.name}</div>
                            <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] font-mono-num">
                              {pl.trackIds.length} track{pl.trackIds.length === 1 ? '' : 's'}
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {currentTrack && (
                              <button
                                type="button"
                                onClick={() => void toggleTrackInPlaylist(pl.id, currentTrack.id)}
                                className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                                  hasCurrent
                                    ? 'bg-[#1DB954]/20 text-[#15803D] dark:text-[#1DB954] border border-[#1DB954]/35'
                                    : 'bg-zinc-200 dark:bg-[#2E2E2E] hover:bg-zinc-300 dark:hover:bg-[#383838]'
                                }`}
                              >
                                {hasCurrent ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                <span>{hasCurrent ? 'Added' : 'Add Playing'}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                playPlaylist(pl);
                                onClose();
                              }}
                              className="px-3.5 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Play</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void deletePlaylist(pl.id)}
                              aria-label={`Delete playlist ${pl.name}`}
                              className="p-1.5 rounded-full bg-zinc-200/80 dark:bg-[#2E2E2E] hover:bg-rose-500/20 text-zinc-500 hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {expanded && plTracks.length > 0 && (
                          <div className="px-3.5 pb-3 pt-1 border-t border-zinc-200/70 dark:border-[#282828] space-y-1.5">
                            {plTracks.map((tr) => (
                              <div
                                key={tr.id}
                                className="w-full p-2 rounded-xl hover:bg-zinc-200/60 dark:hover:bg-[#2E2E2E] flex items-center justify-between gap-2"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (tr.mediaType === 'video') playVideo(tr);
                                    else playTrack(tr);
                                  }}
                                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <ResilientImage
                                    src={tr.coverUrl}
                                    kind="cover"
                                    alt={tr.title}
                                    className="w-8 h-8 rounded-lg object-cover shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold truncate">{tr.title}</div>
                                    <div className="text-[10px] text-zinc-500 dark:text-[#B3B3B3] truncate">{tr.artistName}</div>
                                  </div>
                                </button>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedLyricsTrack(tr);
                                      onClose();
                                    }}
                                    title="Lyrics & Listen On"
                                    aria-label={`Lyrics & Listen On for ${tr.title}`}
                                    className="p-1.5 rounded-full bg-zinc-200/80 dark:bg-[#181818] hover:text-[#1DB954] text-zinc-600 dark:text-[#B3B3B3] cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (tr.mediaType === 'video') playVideo(tr);
                                      else playTrack(tr);
                                    }}
                                    aria-label={`Play ${tr.title}`}
                                    className="p-1.5 rounded-full text-[#15803D] dark:text-[#1DB954] hover:bg-[#1DB954]/15 cursor-pointer"
                                  >
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {/* ARTISTS VIEW */}
          {activeModal === 'artists' && (
            <>
              <div className="relative">
                <Search className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={artistFilter}
                  onChange={(e) => setArtistFilter(e.target.value)}
                  placeholder="Search artists by stage name or genre..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-full bg-zinc-100 dark:bg-[#121212] border border-zinc-200 dark:border-[#383838] text-xs sm:text-sm focus:outline-none focus:border-[#1DB954]"
                />
              </div>

              {rankedArtists.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-500">
                  No artists matched &ldquo;{artistFilter}&rdquo;.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {rankedArtists.map((art) => (
                    <div
                      key={art.key}
                      onClick={() => {
                        onClose();
                        if (art.matchedProfile) {
                          openArtistProfilePage(art.matchedProfile);
                        } else if (onBrowseArtistCatalog) {
                          onBrowseArtistCatalog(art.artistName);
                        } else {
                          openArtistProfilePage({
                            artistName: art.artistName,
                            avatarUrl: art.avatarUrl,
                            genre: art.genre,
                            verified: art.verified,
                          });
                        }
                      }}
                      className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#242424] hover:bg-zinc-100 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#282828] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ResilientImage
                          src={art.avatarUrl}
                          kind="avatar"
                          alt={art.artistName}
                          className="w-11 h-11 rounded-full object-cover border-2 border-[#1DB954]/70 shrink-0 bg-[#121212]"
                        />
                        <div className="min-w-0">
                          <div className="font-extrabold text-xs sm:text-sm truncate inline-flex items-center gap-1">
                            <span className="truncate">{art.artistName}</span>
                            {art.verified && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#1DB954] shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                            {art.genre} · {art.releaseCount} release{art.releaseCount === 1 ? '' : 's'}
                          </div>
                        </div>
                      </div>

                      {art.topTrack && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (art.topTrack?.mediaType === 'video') playVideo(art.topTrack);
                            else if (art.topTrack) playTrack(art.topTrack);
                          }}
                          title={`Play ${art.topTrack.title}`}
                          className="w-8 h-8 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shrink-0 cursor-pointer transition"
                        >
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* ALBUMS VIEW */}
          {activeModal === 'albums' && (
            <>
              <div className="relative">
                <Search className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={albumFilter}
                  onChange={(e) => setAlbumFilter(e.target.value)}
                  placeholder="Search albums, collections, or artists..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-full bg-zinc-100 dark:bg-[#121212] border border-zinc-200 dark:border-[#383838] text-xs sm:text-sm focus:outline-none focus:border-[#1DB954]"
                />
              </div>

              {albumGroups.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-500">
                  No albums or collections matched &ldquo;{albumFilter}&rdquo;.
                </div>
              ) : (
                <div className="space-y-3">
                  {albumGroups.map((alb) => {
                    const isOpen = selectedAlbumKey === alb.key;
                    const firstTrack = alb.tracks[0];
                    const isAlbPlaying = Boolean(
                      firstTrack && currentTrack?.id === firstTrack.id && isPlaying
                    );

                    return (
                      <div
                        key={alb.key}
                        className="rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] overflow-hidden"
                      >
                        <div className="p-3 flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              openAlbum(alb.key);
                            }}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <ResilientImage
                              src={alb.coverUrl}
                              kind="cover"
                              alt={alb.title}
                              className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#121212] border border-zinc-200 dark:border-[#383838]"
                            />
                            <div className="min-w-0">
                              <div className="font-extrabold text-xs sm:text-sm truncate">
                                {alb.title}
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                                {alb.artistName} · {alb.tracks.length}{' '}
                                {alb.tracks.length === 1 ? 'track' : 'tracks'} · {alb.genre}
                              </div>
                            </div>
                          </button>

                          {firstTrack && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isAlbPlaying) togglePlayPause();
                                else playTrack(firstTrack);
                              }}
                              className="px-3.5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer transition"
                            >
                              {isAlbPlaying ? (
                                <Pause className="w-3.5 h-3.5 fill-current" />
                              ) : (
                                <Play className="w-3.5 h-3.5 fill-current" />
                              )}
                              <span>{isAlbPlaying ? 'Pause' : 'Play'}</span>
                            </button>
                          )}
                        </div>

                        {isOpen && (
                          <div className="px-3 pb-3 pt-1.5 border-t border-zinc-200/80 dark:border-[#282828] space-y-1">
                            {alb.tracks.map((tr, i) => (
                              <div
                                key={tr.id}
                                onClick={() => {
                                  setSelectedLyricsTrack(tr);
                                  onClose();
                                }}
                                className="p-2 rounded-xl hover:bg-zinc-200/60 dark:hover:bg-[#2E2E2E] flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="w-4 text-[10px] font-mono-num text-zinc-400 text-center">
                                    {i + 1}
                                  </span>
                                  <Music className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold truncate">{tr.title}</div>
                                    <div className="text-[10px] text-zinc-500 truncate inline-flex items-center gap-1">
                                      <Headphones className="w-2.5 h-2.5" />
                                      <span>{tr.streams.toLocaleString()}</span>
                                    </div>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    playTrack(tr);
                                  }}
                                  className="px-3 py-1 rounded-full bg-zinc-200 dark:bg-[#181818] hover:bg-[#1DB954] hover:text-[#050505] text-[10px] font-extrabold cursor-pointer transition"
                                >
                                  Play
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

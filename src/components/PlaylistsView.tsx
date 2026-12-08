import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Edit3,
  FileText,
  Globe,
  ListMusic,
  ListPlus,
  Lock,
  Pause,
  Play,
  Plus,
  Search,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { BRAND_LOGO_URL } from '../firebase';
import { ActivePageView, Track, UserPlaylist } from '../types';
import { ResilientImage } from './ResilientImage';
import { KamweflexSaveIcon } from './KamweflexSaveIcon';

export const PlaylistsView: React.FC = () => {
  const {
    firebaseUser,
    tracks,
    playlists,
    activePlaylistId,
    favoriteIds,
    currentTrack,
    isPlaying,
    playTrack,
    playVideo,
    togglePlayPause,
    addToQueue,
    playQueueNext,
    clearQueue,
    createPlaylist,
    updatePlaylist,
    reorderPlaylistTracks,
    toggleTrackInPlaylist,
    deletePlaylist,
    playPlaylist,
    clearActivePlaylist,
    setSelectedLyricsTrack,
    requestConfirmation,
    setShowAuthModal,
    setActivePage,
  } = usePlatform();

  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Create Playlist Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCoverUrl, setNewCoverUrl] = useState('');
  const [newIsPublic, setNewIsPublic] = useState(false);
  const [creating, setCreating] = useState(false);

  // Edit Playlist Modal
  const [editingPlaylist, setEditingPlaylist] = useState<UserPlaylist | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Add Songs Drawer Modal
  const [addSongsTarget, setAddSongsTarget] = useState<UserPlaylist | null>(null);
  const [songPickerSearch, setSongPickerSearch] = useState('');

  const approvedTracks = useMemo(
    () => tracks.filter((t) => t.status === 'approved'),
    [tracks]
  );

  const favoriteTracks = useMemo(
    () => approvedTracks.filter((t) => favoriteIds.has(t.id)),
    [approvedTracks, favoriteIds]
  );

  const filteredPlaylists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return playlists;
    return playlists.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
    );
  }, [playlists, searchQuery]);

  const activeDetailPlaylist = useMemo(
    () => (selectedPlaylistId ? playlists.find((p) => p.id === selectedPlaylistId) || null : null),
    [playlists, selectedPlaylistId]
  );

  const pickerTracks = useMemo(() => {
    const q = songPickerSearch.trim().toLowerCase();
    const audioOnly = approvedTracks.filter((t) => (t.mediaType || 'audio') !== 'video');
    if (!q) return audioOnly.slice(0, 50);
    return audioOnly
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artistName.toLowerCase().includes(q) ||
          (t.genre || '').toLowerCase().includes(q)
      )
      .slice(0, 50);
  }, [approvedTracks, songPickerSearch]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    const clean = newName.trim();
    if (!clean || creating) return;
    setCreating(true);
    try {
      const createdId = await createPlaylist(clean, newDesc.trim(), {
        coverUrl: newCoverUrl.trim() || undefined,
        isPublic: newIsPublic,
      });
      if (createdId) {
        setCreateOpen(false);
        setNewName('');
        setNewDesc('');
        setNewCoverUrl('');
        setNewIsPublic(false);
        setSelectedPlaylistId(createdId);
      }
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (pl: UserPlaylist) => {
    setEditingPlaylist(pl);
    setEditName(pl.name);
    setEditDesc(pl.description || '');
    setEditCoverUrl(pl.coverUrl || '');
    setEditIsPublic(Boolean(pl.isPublic));
  };

  const handleSaveEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlaylist || savingEdit) return;
    const clean = editName.trim();
    if (!clean) return;
    setSavingEdit(true);
    try {
      const ok = await updatePlaylist(editingPlaylist.id, {
        name: clean,
        description: editDesc.trim(),
        coverUrl: editCoverUrl.trim(),
        isPublic: editIsPublic,
      });
      if (ok) {
        setEditingPlaylist(null);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePlaylistWithConfirm = async (pl: UserPlaylist) => {
    const confirmed = await requestConfirmation({
      title: `Delete "${pl.name}"?`,
      message: `This will permanently delete this playlist (${pl.trackIds.length} track${
        pl.trackIds.length === 1 ? '' : 's'
      }). Your uploaded tracks or liked songs will not be affected.`,
      confirmLabel: 'Delete Playlist',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!confirmed) return;
    if (selectedPlaylistId === pl.id) setSelectedPlaylistId(null);
    await deletePlaylist(pl.id);
  };

  const resolvePlaylistCover = (pl: UserPlaylist, plTracks: Track[]): string => {
    if (pl.coverUrl) return pl.coverUrl;
    if (plTracks[0]) return plTracks[0].processedCoverUrl || plTracks[0].coverUrl || BRAND_LOGO_URL;
    return BRAND_LOGO_URL;
  };

  // =========================================================================
  // PLAYLIST DETAIL WORKSPACE
  // =========================================================================
  if (activeDetailPlaylist) {
    const plTracks = activeDetailPlaylist.trackIds
      .map((id) => approvedTracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
    const coverSrc = resolvePlaylistCover(activeDetailPlaylist, plTracks);
    const isPlayingThis = activePlaylistId === activeDetailPlaylist.id && isPlaying;

    return (
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedPlaylistId(null)}
            className="min-h-[44px] px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
            <span>Back to All Playlists</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openEditModal(activeDetailPlaylist)}
              className="min-h-[44px] px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
              <span>Edit Details</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDeletePlaylistWithConfirm(activeDetailPlaylist)}
              className="min-h-[44px] px-4 py-2 rounded-full bg-rose-500/10 hover:bg-rose-600 text-rose-500 hover:text-white border border-rose-500/30 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Playlist Hero Card */}
        <div className="rounded-3xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-7 shadow-xl flex flex-col md:flex-row gap-6 items-start md:items-end">
          <ResilientImage
            src={coverSrc}
            kind="cover"
            alt={activeDetailPlaylist.name}
            loading="eager"
            className="w-40 h-40 sm:w-48 sm:h-48 rounded-2xl object-cover shadow-2xl border border-zinc-200 dark:border-[#282828] shrink-0"
          />

          <div className="flex-1 min-w-0 space-y-3">
            <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
              {activeDetailPlaylist.isPublic ? (
                <Globe className="w-3.5 h-3.5 text-[#1DB954]" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-zinc-400" />
              )}
              <span>{activeDetailPlaylist.isPublic ? 'Public Playlist' : 'Private Playlist'}</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight break-words">
              {activeDetailPlaylist.name}
            </h1>

            {activeDetailPlaylist.description && (
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-[#B3B3B3] max-w-2xl">
                {activeDetailPlaylist.description}
              </p>
            )}

            <div className="text-xs font-mono-num text-zinc-500 dark:text-[#B3B3B3]">
              {plTracks.length} {plTracks.length === 1 ? 'track' : 'tracks'}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={plTracks.length === 0}
                onClick={() => {
                  if (isPlayingThis) togglePlayPause();
                  else playPlaylist(activeDetailPlaylist);
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] disabled:opacity-45 text-[#050505] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-lg cursor-pointer"
              >
                {isPlayingThis ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
                <span>{isPlayingThis ? 'Pause' : 'Play All'}</span>
              </button>

              <button
                type="button"
                disabled={plTracks.length === 0}
                onClick={() => playPlaylist(activeDetailPlaylist, { shuffle: true })}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] disabled:opacity-45 border border-zinc-200 dark:border-[#383838] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <Shuffle className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                <span>Shuffle</span>
              </button>

              <button
                type="button"
                disabled={plTracks.length === 0}
                onClick={() => addToQueue(plTracks)}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] disabled:opacity-45 border border-zinc-200 dark:border-[#383838] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <ListPlus className="w-4 h-4 text-[#D97706] dark:text-[#FFD000]" />
                <span>Add to Queue</span>
              </button>

              <button
                type="button"
                onClick={() => setAddSongsTarget(activeDetailPlaylist)}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Songs</span>
              </button>
            </div>
          </div>
        </div>

        {/* Tracklist with Reorder Controls */}
        <div className="rounded-3xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] overflow-hidden shadow-lg">
          {plTracks.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <ListMusic className="w-10 h-10 text-[#15803D] dark:text-[#1DB954] mx-auto opacity-80" />
              <div className="font-display text-base font-extrabold">This Playlist Is Empty</div>
              <p className="text-xs text-zinc-500 dark:text-[#B3B3B3] max-w-sm mx-auto">
                Add songs from the Kamweflex catalog to start building your playlist.
              </p>
              <button
                type="button"
                onClick={() => setAddSongsTarget(activeDetailPlaylist)}
                className="min-h-[44px] px-5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Browse &amp; Add Songs</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200/70 dark:divide-[#282828]">
              {plTracks.map((tr, idx) => {
                const isActive = currentTrack?.id === tr.id;
                const isTrackPlaying = isActive && isPlaying;
                return (
                  <div
                    key={tr.id}
                    className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-3 ${
                      isActive ? 'bg-[#1DB954]/10' : 'hover:bg-zinc-50 dark:hover:bg-[#242424]'
                    }`}
                  >
                    <div
                      onClick={() =>
                        isActive
                          ? togglePlayPause()
                          : tr.mediaType === 'video'
                          ? playVideo(tr)
                          : playTrack(tr)
                      }
                      className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                    >
                      <span className="w-6 text-xs font-mono-num font-bold text-zinc-400 text-center shrink-0">
                        {idx + 1}
                      </span>
                      <ResilientImage
                        src={tr.processedCoverUrl || tr.coverUrl}
                        kind="cover"
                        alt={tr.title}
                        className="w-11 h-11 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold truncate">{tr.title}</div>
                        <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                          {tr.artistName} · {tr.genre}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          void reorderPlaylistTracks(activeDetailPlaylist.id, idx, idx - 1)
                        }
                        title="Move Up"
                        aria-label="Move track up"
                        className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === plTracks.length - 1}
                        onClick={() =>
                          void reorderPlaylistTracks(activeDetailPlaylist.id, idx, idx + 1)
                        }
                        title="Move Down"
                        aria-label="Move track down"
                        className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedLyricsTrack(tr)}
                        title="Lyrics, Credits & Listen On"
                        aria-label={`View details and Listen On platforms for ${tr.title}`}
                        className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] flex items-center justify-center text-zinc-600 dark:text-[#B3B3B3] cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => playQueueNext(tr)}
                        title="Play Next"
                        aria-label="Play Next"
                        className="hidden sm:flex w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] items-center justify-center cursor-pointer"
                      >
                        <ListPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isActive
                            ? togglePlayPause()
                            : tr.mediaType === 'video'
                            ? playVideo(tr)
                            : playTrack(tr)
                        }
                        aria-label={isTrackPlaying ? 'Pause' : 'Play'}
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
                        onClick={() =>
                          void toggleTrackInPlaylist(activeDetailPlaylist.id, tr.id)
                        }
                        title="Remove from playlist"
                        aria-label="Remove from playlist"
                        className="w-8 h-8 rounded-full bg-rose-500/10 hover:bg-rose-600 text-rose-500 hover:text-white flex items-center justify-center cursor-pointer transition"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add Songs Picker Modal */}
        {addSongsTarget && (
          <div
            onClick={() => setAddSongsTarget(null)}
            className="fixed inset-0 z-[112] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[84dvh] rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-zinc-200 dark:border-[#282828] flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-extrabold">
                    Add Songs to {activeDetailPlaylist.name}
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">
                    Tap any song to add or remove it immediately
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddSongsTarget(null)}
                  className="p-2 rounded-full bg-zinc-100 dark:bg-[#242424] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 border-b border-zinc-200 dark:border-[#282828]">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={songPickerSearch}
                    onChange={(e) => setSongPickerSearch(e.target.value)}
                    placeholder="Search Kamweflex catalog..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs sm:text-sm focus:outline-none focus:border-[#1DB954]"
                  />
                </div>
              </div>

              <div className="p-4 overflow-y-auto space-y-2 flex-1">
                {pickerTracks.map((tr) => {
                  const inPl = activeDetailPlaylist.trackIds.includes(tr.id);
                  return (
                    <div
                      key={tr.id}
                      onClick={() =>
                        void toggleTrackInPlaylist(activeDetailPlaylist.id, tr.id)
                      }
                      className={`p-2.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition ${
                        inPl
                          ? 'bg-[#1DB954]/10 border-[#1DB954]/45'
                          : 'bg-zinc-50 dark:bg-[#121212] border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ResilientImage
                          src={tr.coverUrl}
                          kind="cover"
                          alt={tr.title}
                          className="w-10 h-10 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">{tr.title}</div>
                          <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                            {tr.artistName} · {tr.genre}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 ${
                          inPl
                            ? 'bg-[#1ED760] text-[#050505]'
                            : 'bg-[#1DB954] text-[#050505]'
                        }`}
                      >
                        {inPl ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                        <span>{inPl ? 'Added' : 'Add'}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Edit Details Modal */}
        {editingPlaylist && (
          <div
            onClick={() => setEditingPlaylist(null)}
            className="fixed inset-0 z-[112] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleSaveEditSubmit}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-extrabold">Edit Playlist</h3>
                <button
                  type="button"
                  onClick={() => setEditingPlaylist(null)}
                  className="p-1.5 rounded-full bg-zinc-100 dark:bg-[#242424] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold mb-1">Playlist Name *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm focus:outline-none focus:border-[#1DB954]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm resize-none focus:outline-none focus:border-[#1DB954]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold mb-1">Cover Image URL (optional)</label>
                  <input
                    type="url"
                    value={editCoverUrl}
                    onChange={(e) => setEditCoverUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs focus:outline-none focus:border-[#1DB954]"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editIsPublic}
                    onChange={(e) => setEditIsPublic(e.target.checked)}
                    className="w-4 h-4 accent-[#1DB954]"
                  />
                  <span>Make playlist public</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPlaylist(null)}
                  className="min-h-[44px] px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // PLAYLISTS LIBRARY WORKSPACE
  // =========================================================================
  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-7 space-y-5">
      {/* Header Banner */}
      <div className="rounded-3xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
            <ListMusic className="w-4 h-4" />
            <span>Kamweflex Playlists Library</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            Your Playlists &amp; Favorites
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-[#B3B3B3] max-w-2xl">
            Create, organize, reorder, and stream your personal playlists seamlessly across your devices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.ALBUMS)}
            className="min-h-[44px] px-4 py-2.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-xs font-extrabold cursor-pointer"
          >
            Browse Albums
          </button>
          <button
            type="button"
            onClick={() => {
              if (!firebaseUser) {
                setShowAuthModal(true);
                return;
              }
              setCreateOpen(true);
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{firebaseUser ? 'New Playlist' : 'Sign In to Create'}</span>
          </button>
        </div>
      </div>

      {/* Active Playlist Queue Banner */}
      {activePlaylistId && (
        <div className="p-3.5 rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/35 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-extrabold text-[#15803D] dark:text-[#1DB954]">
            Currently playing from saved playlist queue
          </span>
          <button
            type="button"
            onClick={clearActivePlaylist}
            className="px-3.5 py-1.5 rounded-full bg-[#121212] border border-[#282828] text-white text-xs font-bold cursor-pointer"
          >
            Return to Full Catalog
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search your playlists..."
          className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-xs sm:text-sm focus:outline-none focus:border-[#1DB954]"
        />
      </div>

      {/* Liked Songs & Videos Card */}
      <div className="rounded-2xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#15803D] dark:text-[#1DB954] flex items-center justify-center shrink-0">
            <KamweflexSaveIcon saved className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-extrabold text-base truncate">
              Liked Songs &amp; Videos
            </div>
            <div className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
              {favoriteTracks.length} saved item{favoriteTracks.length === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        {favoriteTracks.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                clearQueue();
                const first = favoriteTracks[0];
                if (first.mediaType === 'video') playVideo(first);
                else {
                  playTrack(first);
                  if (favoriteTracks.length > 1) {
                    addToQueue(favoriteTracks.slice(1).filter((t) => t.mediaType !== 'video'));
                  }
                }
              }}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play Liked</span>
            </button>
          </div>
        )}
      </div>

      {/* Playlists Grid */}
      {filteredPlaylists.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-300 dark:border-[#282828] bg-zinc-50/70 dark:bg-[#181818]/60 px-6 py-14 text-center space-y-3">
          <ListMusic className="w-10 h-10 text-[#15803D] dark:text-[#1DB954] mx-auto opacity-80" />
          <h2 className="font-display text-lg font-extrabold">
            {firebaseUser ? 'No Playlists Created Yet' : 'Sign In to Save Playlists'}
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-[#B3B3B3] max-w-md mx-auto">
            {firebaseUser
              ? 'Create your first playlist to organize favorite tracks, reorder songs, and queue them anytime.'
              : 'Sign into your Kamweflex account to create, edit, and sync playlists across all devices.'}
          </p>
          <button
            type="button"
            onClick={() => (firebaseUser ? setCreateOpen(true) : setShowAuthModal(true))}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{firebaseUser ? 'Create Playlist' : 'Sign In'}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPlaylists.map((pl) => {
            const plTracks = pl.trackIds
              .map((id) => approvedTracks.find((t) => t.id === id))
              .filter((t): t is Track => Boolean(t));
            const coverSrc = resolvePlaylistCover(pl, plTracks);
            const isPlayingThis = activePlaylistId === pl.id;

            return (
              <div
                key={pl.id}
                onClick={() => setSelectedPlaylistId(pl.id)}
                className={`rounded-2xl border p-4 space-y-3 cursor-pointer transition shadow-sm hover:shadow-xl ${
                  isPlayingThis
                    ? 'border-[#1DB954] bg-[#1DB954]/5'
                    : 'border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] hover:border-[#1DB954]/60'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <ResilientImage
                    src={coverSrc}
                    kind="cover"
                    alt={pl.name}
                    className="w-16 h-16 rounded-xl object-cover shrink-0 border border-zinc-200 dark:border-[#282828]"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="font-display text-base font-extrabold truncate">{pl.name}</div>
                    {pl.description && (
                      <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] line-clamp-2">
                        {pl.description}
                      </div>
                    )}
                    <div className="text-[11px] font-mono-num text-zinc-400">
                      {plTracks.length} {plTracks.length === 1 ? 'track' : 'tracks'} ·{' '}
                      {pl.isPublic ? 'Public' : 'Private'}
                    </div>
                  </div>
                </div>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200/70 dark:border-[#282828]"
                >
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={plTracks.length === 0}
                      onClick={() => playPlaylist(pl)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] disabled:opacity-40 text-[#050505] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Play</span>
                    </button>
                    <button
                      type="button"
                      disabled={plTracks.length === 0}
                      onClick={() => playPlaylist(pl, { shuffle: true })}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] disabled:opacity-40 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Shuffle className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPlaylistId(pl.id)}
                      className="min-h-[36px] px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] text-xs font-bold cursor-pointer"
                    >
                      Open
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDeletePlaylistWithConfirm(pl)}
                    aria-label={`Delete playlist ${pl.name}`}
                    className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-rose-600 text-zinc-500 hover:text-white flex items-center justify-center cursor-pointer transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Playlist Modal */}
      {createOpen && (
        <div
          onClick={() => setCreateOpen(false)}
          className="fixed inset-0 z-[112] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCreateSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold">Create New Playlist</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-full bg-zinc-100 dark:bg-[#242424] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-extrabold mb-1">Playlist Name *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Naija Night Drive"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm focus:outline-none focus:border-[#1DB954]"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold mb-1">Description (optional)</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Vibes, mood, or theme..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm resize-none focus:outline-none focus:border-[#1DB954]"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold mb-1">Cover Image URL (optional)</label>
                <input
                  type="url"
                  value={newCoverUrl}
                  onChange={(e) => setNewCoverUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs focus:outline-none focus:border-[#1DB954]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIsPublic}
                  onChange={(e) => setNewIsPublic(e.target.checked)}
                  className="w-4 h-4 accent-[#1DB954]"
                />
                <span>Make playlist public</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="min-h-[44px] px-5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Playlist'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

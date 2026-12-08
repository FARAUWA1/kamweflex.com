import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Coins,
  Disc3,
  Download,
  FileText,
  Gift,
  Headphones,
  ListMusic,
  ListPlus,
  Lock,
  MessageSquare,
  MoreVertical,
  Pause,
  Play,
  Share2,
  Upload,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../firebase';
import { usePlatform } from '../context/PlatformContext';
import { ActivePageView, Track, UserPublicProfile, formatNairaFromCoins } from '../types';
import { compareByWebsiteRanking } from '../utils/searchAndStyles';
import { ResilientImage } from './ResilientImage';
import { KamweflexSaveIcon } from './KamweflexSaveIcon';

type ArtistProfileTab = 'popular' | 'about' | 'albums' | 'playlists';

function formatCompactCount(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toLocaleString();
}

export const ArtistProfileView: React.FC = () => {
  const {
    selectedArtistProfileTarget,
    selectedArtistName,
    users,
    tracks,
    playlists,
    firebaseUser,
    currentProfile,
    isAdmin,
    followingIds,
    toggleFollowUser,
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    playVideo,
    addToQueue,
    playQueueNext,
    downloadTrack,
    downloadingTrackIds,
    getPremiumDownloadUnlockStatus,
    favoriteIds,
    toggleFavorite,
    setSelectedLyricsTrack,
    playPlaylist,
    openAlbum,
    setActivePage,
    setShowAuthModal,
    openPrivateChatPage,
    adminAdjustOrGiftUserCoins,
    adminSetUserUploadPrivileges,
    coinEconomy,
    pushToast,
  } = usePlatform();

  const [activeTab, setActiveTab] = useState<ArtistProfileTab>('popular');
  const [openTrackMenuId, setOpenTrackMenuId] = useState<string | null>(null);
  const [headerMoreOpen, setHeaderMoreOpen] = useState(false);

  // Admin coin gift state (preserved from PublicArtistModal)
  const [adminCoinMode, setAdminCoinMode] = useState<'gift' | 'set'>('gift');
  const [adminCoinAmount, setAdminCoinAmount] = useState('500');
  const [adminCoinNote, setAdminCoinNote] = useState('Official Kamweflex Artist Bonus');
  const [savingAdminCoin, setSavingAdminCoin] = useState(false);

  // Resolve canonical live user profile if present in Firestore `users`
  const resolvedProfile: UserPublicProfile | null = useMemo(() => {
    const targetNameLower = (
      selectedArtistProfileTarget?.stageName ||
      selectedArtistProfileTarget?.displayName ||
      selectedArtistName ||
      ''
    )
      .trim()
      .toLowerCase();

    if (selectedArtistProfileTarget?.uid) {
      const liveByUid = users.find((u) => u.uid === selectedArtistProfileTarget.uid);
      if (liveByUid) return liveByUid;
    }
    if (targetNameLower) {
      const liveByName = users.find(
        (u) =>
          (u.stageName || '').trim().toLowerCase() === targetNameLower ||
          (u.displayName || '').trim().toLowerCase() === targetNameLower
      );
      if (liveByName) return liveByName;
    }
    return selectedArtistProfileTarget;
  }, [selectedArtistProfileTarget, selectedArtistName, users]);

  const artistDisplayName =
    resolvedProfile?.stageName ||
    resolvedProfile?.displayName ||
    selectedArtistName ||
    'Kamweflex Artist';

  const artistTracks = useMemo(() => {
    const targetUid = resolvedProfile?.uid;
    const nameLower = artistDisplayName.trim().toLowerCase();
    return tracks
      .filter((t) => {
        if (t.status !== 'approved') return false;
        if (targetUid && t.uploaderId === targetUid) return true;
        return (t.artistName || '').trim().toLowerCase() === nameLower;
      })
      .sort(compareByWebsiteRanking);
  }, [tracks, resolvedProfile?.uid, artistDisplayName]);

  const popularAudioTracks = useMemo(
    () => artistTracks.filter((t) => (t.mediaType || 'audio') !== 'video'),
    [artistTracks]
  );

  const heroImageUrl =
    resolvedProfile?.avatarUrl || artistTracks[0]?.coverUrl || BRAND_LOGO_URL;
  const topArtistPickTrack = popularAudioTracks[0] || artistTracks[0] || null;
  const totalStreams = useMemo(
    () => artistTracks.reduce((sum, t) => sum + (t.streams || 0), 0),
    [artistTracks]
  );

  const artistAlbums = useMemo(() => {
    const map = new Map<
      string,
      { key: string; title: string; coverUrl: string; year: string; tracks: Track[] }
    >();
    for (const tr of popularAudioTracks) {
      const alb = (tr.album || '').trim() || `${artistDisplayName} Singles`;
      const k = `album::${alb.toLowerCase()}::${artistDisplayName.toLowerCase()}`;
      const existing = map.get(k);
      if (existing) existing.tracks.push(tr);
      else {
        map.set(k, {
          key: k,
          title: alb,
          coverUrl: tr.coverUrl || heroImageUrl,
          year: tr.year || '2026',
          tracks: [tr],
        });
      }
    }
    return Array.from(map.values());
  }, [popularAudioTracks, artistDisplayName, heroImageUrl]);

  const artistTrackIdSet = useMemo(() => new Set(artistTracks.map((t) => t.id)), [artistTracks]);
  const relatedPlaylists = useMemo(
    () => playlists.filter((pl) => pl.trackIds.some((id) => artistTrackIdSet.has(id))),
    [playlists, artistTrackIdSet]
  );

  // Real follow eligibility: true Firestore uid (not synthetic fallback)
  const canFollowRealUid =
    Boolean(resolvedProfile?.uid) && !String(resolvedProfile?.uid).startsWith('artist_');
  const isFollowing = Boolean(resolvedProfile?.uid && followingIds.has(resolvedProfile.uid));
  const isStrictlyVerified = Boolean(resolvedProfile?.artistVerified);

  const isPlayingArtist = Boolean(
    currentTrack &&
      artistTracks.some((t) => t.id === currentTrack.id) &&
      isPlaying
  );

  const handlePlayAllArtist = () => {
    const list = popularAudioTracks.length > 0 ? popularAudioTracks : artistTracks;
    if (list.length === 0) {
      pushToast(`No playable releases found for ${artistDisplayName} yet.`, 'info');
      return;
    }
    if (isPlayingArtist) {
      togglePlayPause();
      return;
    }
    const first = list[0];
    if (first.mediaType === 'video') playVideo(first);
    else playTrack(first);
    if (list.length > 1) {
      addToQueue(list.slice(1, 20).filter((t) => (t.mediaType || 'audio') !== 'video'));
    }
  };

  const handleShareArtist = async () => {
    const url = window.location.href;
    const text = `Listen to ${artistDisplayName} on Kamweflex.com!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: artistDisplayName, text, url });
        return;
      } catch {
        // fallback clipboard
      }
    }
    await navigator.clipboard?.writeText(`${text} ${url}`).catch(() => {});
    pushToast(`Copied share link for ${artistDisplayName}!`, 'success');
  };

  const handleFollowToggle = async () => {
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    if (!resolvedProfile || !canFollowRealUid) {
      pushToast(`Follow works on registered Kamweflex artist accounts.`, 'info');
      return;
    }
    await toggleFollowUser({
      uid: resolvedProfile.uid,
      displayName: artistDisplayName,
      avatarUrl: heroImageUrl,
    });
  };

  return (
    <div className="max-w-6xl mx-auto pb-28 md:pb-10">
      {/* Screen 3: Full-Bleed Artist Hero Banner */}
      <section className="kfx-hero-streaks relative min-h-[280px] sm:min-h-[340px] flex flex-col justify-between overflow-hidden md:rounded-b-3xl border-b border-[#282828]">
        {/* Background Portrait / Cover Image with Dark Gradient Overlay */}
        <div className="absolute inset-0 pointer-events-none">
          <ResilientImage
            src={heroImageUrl}
            kind="avatar"
            alt={artistDisplayName}
            className="w-full h-full object-cover object-top opacity-65"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#121212] via-[#121212]/55 to-black/50" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#121212]/85 via-transparent to-[#1DB954]/15" />
        </div>

        {/* Floating Top Navigation Row (< Back | Share + More) */}
        <div className="relative z-20 flex items-center justify-between gap-3 px-4 sm:px-6 pt-4">
          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.HOME)}
            aria-label="Back to Home"
            className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center backdrop-blur-md cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleShareArtist()}
              aria-label={`Share ${artistDisplayName}`}
              className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center backdrop-blur-md cursor-pointer"
            >
              <Share2 className="w-4.5 h-4.5" />
            </button>

            <button
              type="button"
              onClick={() => setHeaderMoreOpen((v) => !v)}
              aria-label="More artist options"
              className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center backdrop-blur-md cursor-pointer"
            >
              <MoreVertical className="w-4.5 h-4.5" />
            </button>

            {headerMoreOpen && (
              <div className="absolute right-0 top-12 w-52 rounded-2xl bg-[#181818] border border-[#282828] shadow-2xl p-1.5 z-30 text-xs text-white space-y-1">
                {canFollowRealUid && resolvedProfile && resolvedProfile.uid !== firebaseUser?.uid && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderMoreOpen(false);
                      if (!firebaseUser) {
                        setShowAuthModal(true);
                        return;
                      }
                      openPrivateChatPage({
                        userId: resolvedProfile.uid,
                        userName: artistDisplayName,
                        avatarUrl: resolvedProfile.avatarUrl,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl hover:bg-[#242424] flex items-center gap-2 text-left cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#1DB954]" />
                    <span>Message Artist</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMoreOpen(false);
                    setActiveTab('about');
                  }}
                  className="w-full px-3 py-2 rounded-xl hover:bg-[#242424] flex items-center gap-2 text-left cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#FFD000]" />
                  <span>About &amp; Bio</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Hero Identity & Actions (Artist Name + Verified + Real Streams + Follow + Play Circle) */}
        <div className="relative z-10 px-4 sm:px-6 pb-5 pt-16 space-y-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-3xl sm:text-5xl font-black text-white tracking-tight leading-none">
                {artistDisplayName}
              </h1>
              {isStrictlyVerified && (
                <CheckCircle2
                  aria-label="Verified Artist"
                  className="w-6 h-6 sm:w-7 sm:h-7 text-[#1DB954] fill-[#050505] shrink-0"
                />
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#B3B3B3] font-medium mt-1.5 font-mono-num">
              {formatCompactCount(totalStreams)} total streams · {artistTracks.length}{' '}
              {artistTracks.length === 1 ? 'release' : 'releases'}
              {resolvedProfile?.genre ? ` · ${resolvedProfile.genre}` : ''}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              {(!resolvedProfile || resolvedProfile.uid !== firebaseUser?.uid) && (
                <button
                  type="button"
                  onClick={() => void handleFollowToggle()}
                  className={`min-h-[42px] px-5 py-2 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    isFollowing
                      ? 'bg-[#1DB954]/15 border border-[#1DB954] text-[#1ED760]'
                      : 'bg-black/45 hover:bg-black/75 border border-white/40 text-white'
                  }`}
                >
                  {isFollowing ? (
                    <>
                      <UserCheck className="w-4 h-4" />
                      <span>Following</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Follow</span>
                    </>
                  )}
                </button>
              )}

              {canFollowRealUid && resolvedProfile && resolvedProfile.uid !== firebaseUser?.uid && (
                <button
                  type="button"
                  onClick={() => {
                    if (!firebaseUser) {
                      setShowAuthModal(true);
                      return;
                    }
                    openPrivateChatPage({
                      userId: resolvedProfile.uid,
                      userName: artistDisplayName,
                      avatarUrl: resolvedProfile.avatarUrl,
                    });
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-black/45 hover:bg-black/75 border border-[#282828] text-xs font-bold text-[#B3B3B3] hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#1DB954]" />
                  <span>Message</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handlePlayAllArtist}
              aria-label={isPlayingArtist ? `Pause ${artistDisplayName}` : `Play ${artistDisplayName}`}
              className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shadow-[0_6px_24px_rgba(29,185,84,0.35)] hover:scale-105 active:scale-95 transition-transform shrink-0 cursor-pointer"
            >
              {isPlayingArtist ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current ml-0.5" />
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Screen 3: Underline Tabs (Popular | About | Albums | Playlists) */}
      <div className="px-4 sm:px-6 border-b border-zinc-200 dark:border-[#282828] flex items-center gap-6 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'popular', label: 'Popular' },
            { id: 'about', label: 'About' },
            { id: 'albums', label: 'Albums' },
            { id: 'playlists', label: 'Playlists' },
          ] as Array<{ id: ArtistProfileTab; label: string }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative py-3.5 text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'text-zinc-900 dark:text-white'
                  : 'text-zinc-500 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <span>{tab.label}</span>
              {active && (
                <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-[#1DB954]" />
              )}
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT */}
      <div className="px-4 sm:px-6 py-5 space-y-6">
        {/* POPULAR TAB */}
        {activeTab === 'popular' && (
          <>
            {artistTracks.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-10 text-center space-y-2">
                <p className="font-bold text-zinc-900 dark:text-white">
                  No published tracks from {artistDisplayName} yet.
                </p>
                <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                  Check back soon for new official releases on Kamweflex.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {artistTracks.map((track, idx) => {
                  const isVid = track.mediaType === 'video';
                  const playing = currentTrack?.id === track.id && isPlaying;
                  const fav = favoriteIds.has(track.id);
                  const menuOpen = openTrackMenuId === track.id;

                  return (
                    <div
                      key={track.id}
                      onClick={() => (isVid ? playVideo(track) : playing ? togglePlayPause() : playTrack(track))}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (isVid) playVideo(track);
                          else playTrack(track);
                        }
                      }}
                      className={`relative p-2.5 sm:p-3 rounded-2xl flex items-center justify-between gap-3 transition cursor-pointer ${
                        playing
                          ? 'bg-[#1DB954]/10 border border-[#1DB954]/45'
                          : 'hover:bg-zinc-100 dark:hover:bg-[#181818] border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`w-5 text-center text-xs sm:text-sm font-mono-num font-extrabold shrink-0 ${
                            playing ? 'text-[#15803D] dark:text-[#1ED760]' : 'text-zinc-500 dark:text-[#B3B3B3]'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <ResilientImage
                          src={track.coverUrl}
                          fallbackSrc={track.originalCoverUrl}
                          storagePath={track.coverStoragePath}
                          kind={isVid ? 'video' : 'cover'}
                          alt={track.title}
                          className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#121212]"
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-sm font-bold truncate ${
                              playing
                                ? 'text-[#15803D] dark:text-[#1ED760]'
                                : 'text-zinc-900 dark:text-white'
                            }`}
                          >
                            {track.title}
                          </div>
                          <div className="text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                            {track.artistName} · {formatCompactCount(track.streams)} streams
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {track.duration && (
                          <span className="text-xs font-mono-num text-zinc-500 dark:text-[#B3B3B3]">
                            {track.duration}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLyricsTrack(track);
                          }}
                          title="Lyrics, Details & Listen On"
                          aria-label={`Lyrics and Listen On links for ${track.title}`}
                          className="w-9 h-9 rounded-full hover:bg-zinc-200 dark:hover:bg-[#242424] text-zinc-500 dark:text-[#B3B3B3] hover:text-[#15803D] dark:hover:text-[#1ED760] flex items-center justify-center cursor-pointer"
                        >
                          <FileText className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenTrackMenuId(menuOpen ? null : track.id);
                          }}
                          aria-label={`More actions for ${track.title}`}
                          className="w-9 h-9 rounded-full hover:bg-zinc-200 dark:hover:bg-[#242424] text-zinc-500 dark:text-[#B3B3B3] flex items-center justify-center cursor-pointer"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </div>

                      {menuOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-3 top-14 w-48 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] shadow-2xl p-1.5 z-30 text-xs space-y-0.5"
                        >
                          {!isVid && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  playQueueNext(track);
                                  setOpenTrackMenuId(null);
                                }}
                                className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#242424] flex items-center gap-2 text-left cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5 text-[#1DB954]" />
                                <span>Play Next</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  addToQueue(track);
                                  setOpenTrackMenuId(null);
                                }}
                                className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#242424] flex items-center gap-2 text-left cursor-pointer"
                              >
                                <ListPlus className="w-3.5 h-3.5 text-[#1DB954]" />
                                <span>Add to Queue</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              void toggleFavorite(track);
                              setOpenTrackMenuId(null);
                            }}
                            className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#242424] flex items-center gap-2 text-left cursor-pointer"
                          >
                            <KamweflexSaveIcon saved={fav} className="w-3.5 h-3.5 text-[#1DB954]" />
                            <span>{fav ? 'Remove Saved' : 'Save Track'}</span>
                          </button>
                          {(() => {
                            const dlUnlock = getPremiumDownloadUnlockStatus(track);
                            const dlBusy = Boolean(downloadingTrackIds[track.id]);
                            const dlLocked = !dlUnlock.unlocked;
                            return (
                              <button
                                type="button"
                                disabled={dlLocked || dlBusy}
                                onClick={() => {
                                  if (dlLocked || dlBusy) return;
                                  void downloadTrack(track);
                                  setOpenTrackMenuId(null);
                                }}
                                title={
                                  dlBusy
                                    ? 'Starting download...'
                                    : dlLocked
                                    ? `${(track.mediaType || 'audio') === 'video' ? 'Watch' : 'Play'} at least 25% (${Math.floor(
                                        dlUnlock.percentPlayed
                                      )}%) to unlock premium download`
                                    : 'Download'
                                }
                                className={`w-full px-3 py-2 rounded-xl flex items-center gap-2 text-left ${
                                  dlLocked || dlBusy
                                    ? 'text-[#D97706] dark:text-[#FFD000] opacity-75 cursor-not-allowed'
                                    : 'hover:bg-zinc-100 dark:hover:bg-[#242424] cursor-pointer'
                                }`}
                              >
                                {dlLocked ? (
                                  <Lock className="w-3.5 h-3.5 text-[#FFD000] shrink-0" />
                                ) : (
                                  <Download className="w-3.5 h-3.5 text-[#1DB954] shrink-0" />
                                )}
                                <span>
                                  {dlBusy
                                    ? 'Starting...'
                                    : dlLocked
                                    ? `Play 25% (${Math.floor(dlUnlock.percentPlayed)}%)`
                                    : (track.mediaType || 'audio') === 'video'
                                    ? 'Download MP4'
                                    : 'Download MP3'}
                                </span>
                              </button>
                            );
                          })()}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLyricsTrack(track);
                              setOpenTrackMenuId(null);
                            }}
                            className="w-full px-3 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#242424] flex items-center gap-2 text-left cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#FFD000]" />
                            <span>Lyrics &amp; Listen On</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Artist's Pick Card Matching Screen 3 */}
            {topArtistPickTrack && (
              <section className="space-y-2.5 pt-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base sm:text-lg font-black text-zinc-900 dark:text-white">
                    Artist&apos;s Pick
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('albums')}
                    className="inline-flex items-center gap-0.5 text-xs font-extrabold text-[#15803D] dark:text-[#1ED760] hover:underline cursor-pointer"
                  >
                    <span>See All</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div
                  onClick={() =>
                    topArtistPickTrack.mediaType === 'video'
                      ? playVideo(topArtistPickTrack)
                      : playTrack(topArtistPickTrack)
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      playTrack(topArtistPickTrack);
                    }
                  }}
                  className="kfx-hero-streaks rounded-2xl border border-[#282828] hover:border-[#1DB954]/60 p-3.5 sm:p-4 flex items-center justify-between gap-3 shadow-lg cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ResilientImage
                      src={topArtistPickTrack.coverUrl}
                      kind="cover"
                      alt={topArtistPickTrack.title}
                      className="w-16 h-16 rounded-xl object-cover border border-[#1DB954]/40 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-[#1ED760] uppercase tracking-wider">
                        Top Pick by {artistDisplayName}
                      </div>
                      <div className="text-sm sm:text-base font-extrabold text-white truncate">
                        {topArtistPickTrack.title}
                      </div>
                      <div className="text-xs text-[#B3B3B3] inline-flex items-center gap-2 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Headphones className="w-3 h-3 text-[#1DB954]" />
                          {formatCompactCount(topArtistPickTrack.streams)}
                        </span>
                        <span>· {topArtistPickTrack.genre}</span>
                      </div>
                    </div>
                  </div>
                  <span className="w-10 h-10 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shrink-0">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </span>
                </div>
              </section>
            )}
          </>
        )}

        {/* ABOUT TAB */}
        {activeTab === 'about' && (
          <div className="space-y-5">
            <div className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-3">
              <h2 className="font-display text-base font-black text-zinc-900 dark:text-white">
                About {artistDisplayName}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-[#B3B3B3] leading-relaxed">
                {resolvedProfile?.bio ||
                  `Official artist catalog for ${artistDisplayName} on Kamweflex.com. Stream 320kbps MP3 audio and HD music videos.`}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-zinc-200 dark:border-[#282828]">
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">Country</div>
                  <div className="text-sm font-bold text-zinc-900 dark:text-white">
                    {resolvedProfile?.country || 'Nigeria'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">Primary Sound</div>
                  <div className="text-sm font-bold text-zinc-900 dark:text-white">
                    {resolvedProfile?.genre || artistTracks[0]?.genre || 'Afrobeats'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">Releases</div>
                  <div className="text-sm font-bold font-mono-num text-zinc-900 dark:text-white">
                    {artistTracks.length}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">Total Plays</div>
                  <div className="text-sm font-bold font-mono-num text-[#15803D] dark:text-[#1ED760]">
                    {totalStreams.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            {/* Preserved Admin Wallet & Upload Privileges Panel */}
            {isAdmin && resolvedProfile && !String(resolvedProfile.uid).startsWith('artist_') && (
              <div className="rounded-2xl bg-[#FFD000]/10 border border-[#FFD000]/35 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-700 dark:text-[#FFD000]">
                    <Gift className="w-4 h-4" />
                    <span>Admin Wallet &amp; Upload Controls</span>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#121212] text-[#FFD000] border border-[#282828] font-mono-num text-xs font-extrabold">
                    Balance: 🪙 {(resolvedProfile.kmCoins || 0).toLocaleString()} (
                    {formatNairaFromCoins(resolvedProfile.kmCoins || 0, coinEconomy.nairaPerCoin)})
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdminCoinMode('gift')}
                    className={`py-2 rounded-full text-xs font-extrabold cursor-pointer ${
                      adminCoinMode === 'gift'
                        ? 'bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505]'
                        : 'bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]'
                    }`}
                  >
                    Gift / Add Coins
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminCoinMode('set');
                      setAdminCoinAmount(String(resolvedProfile.kmCoins || 0));
                    }}
                    className={`py-2 rounded-full text-xs font-extrabold cursor-pointer ${
                      adminCoinMode === 'set'
                        ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505]'
                        : 'bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]'
                    }`}
                  >
                    Edit Exact Balance
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={adminCoinMode === 'gift' ? 1 : 0}
                    value={adminCoinAmount}
                    onChange={(e) => setAdminCoinAmount(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs font-mono-num font-bold"
                  />
                  <input
                    type="text"
                    value={adminCoinNote}
                    onChange={(e) => setAdminCoinNote(e.target.value)}
                    placeholder="Notification message..."
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs"
                  />
                </div>

                <button
                  type="button"
                  disabled={savingAdminCoin}
                  onClick={async () => {
                    setSavingAdminCoin(true);
                    try {
                      await adminAdjustOrGiftUserCoins({
                        userId: resolvedProfile.uid,
                        mode: adminCoinMode,
                        amountCoins: Number(adminCoinAmount || 0),
                        note: adminCoinNote,
                      });
                    } finally {
                      setSavingAdminCoin(false);
                    }
                  }}
                  className="w-full py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Coins className="w-4 h-4" />
                  <span>{savingAdminCoin ? 'Updating...' : 'Apply Coin Update & Notify'}</span>
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#FFD000]/25">
                  <button
                    type="button"
                    onClick={() =>
                      void adminSetUserUploadPrivileges([resolvedProfile.uid], {
                        freeUploadAllowed: !resolvedProfile.freeUploadAllowed,
                      })
                    }
                    className={`py-2 px-3 rounded-full text-xs font-extrabold border cursor-pointer ${
                      resolvedProfile.freeUploadAllowed
                        ? 'bg-[#1DB954] border-[#1DB954] text-[#050505]'
                        : 'bg-white dark:bg-[#121212] border-zinc-200 dark:border-[#282828]'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 inline mr-1.5" />
                    {resolvedProfile.freeUploadAllowed ? 'Free Upload ON' : 'Allow Free Upload'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void adminSetUserUploadPrivileges([resolvedProfile.uid], {
                        grantFreePremiumSlots: 1,
                      })
                    }
                    className="py-2 px-3 rounded-full text-xs font-extrabold border border-[#1DB954]/45 bg-[#1DB954]/15 text-[#15803D] dark:text-[#1ED760] cursor-pointer"
                  >
                    +1 Free Premium Slot (
                    {Math.max(0, Math.floor(Number(resolvedProfile.freePremiumUploadSlots || 0)))})
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ALBUMS TAB */}
        {activeTab === 'albums' && (
          <div className="space-y-3">
            {artistAlbums.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-8 text-center text-xs text-zinc-500 dark:text-[#B3B3B3]">
                No albums or collections yet for {artistDisplayName}.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {artistAlbums.map((alb) => (
                  <button
                    key={alb.key}
                    type="button"
                    onClick={() => openAlbum(alb.key)}
                    className="p-3 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <ResilientImage
                      src={alb.coverUrl}
                      kind="cover"
                      alt={alb.title}
                      className="w-16 h-16 rounded-xl object-cover shrink-0 bg-[#121212]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-sm text-zinc-900 dark:text-white truncate">
                        {alb.title}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                        {alb.year} · {alb.tracks.length} track{alb.tracks.length === 1 ? '' : 's'}
                      </div>
                    </div>
                    <Disc3 className="w-5 h-5 text-[#1DB954] shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PLAYLISTS TAB */}
        {activeTab === 'playlists' && (
          <div className="space-y-3">
            {relatedPlaylists.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-8 text-center space-y-2">
                <p className="text-sm font-bold text-zinc-900 dark:text-white">
                  No playlists featuring {artistDisplayName} yet
                </p>
                <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                  Add songs from the Popular tab to your personal playlists.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {relatedPlaylists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => playPlaylist(pl)}
                    className="p-3 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#15803D] dark:text-[#1DB954] flex items-center justify-center shrink-0">
                        <ListMusic className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-extrabold text-sm text-zinc-900 dark:text-white truncate">
                          {pl.name}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                          {pl.trackIds.length} songs
                        </div>
                      </div>
                    </div>
                    <Play className="w-4 h-4 text-[#1DB954] fill-current shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

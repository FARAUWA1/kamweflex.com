import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart2,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Disc3,
  Download,
  Headphones,
  Info,
  ListMusic,
  LogIn,
  LogOut,
  Radio,
  Settings,
  Shield,
  Smartphone,
  Upload,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../firebase';
import { usePlatform } from '../context/PlatformContext';
import { ActivePageView, ArtistSectionTab, formatNairaFromCoins } from '../types';
import { ResilientImage } from './ResilientImage';
import {
  AndroidApkServerInfo,
  downloadAndroidApkFile,
  fetchAndroidApkInfo,
  formatApkSizeMb,
  isExplicitExternalApkUrl,
  isLocalApkPath,
  isRunningInsideIframe,
  resolveDashboardApkUrl,
} from '../utils/apkDownload';

function formatCompactCount(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`;
  return val.toLocaleString();
}

export const UserProfileView: React.FC = () => {
  const {
    firebaseUser,
    currentProfile,
    isAdmin,
    tracks,
    playlists,
    downloadedTrackIds,
    offlineTracks,
    recentlyPlayedIds,
    coinEconomy,
    masterControls,
    setActivePage,
    setShowAuthModal,
    setShowProfileModal,
    setShowUploadModal,
    setShowWalletModal,
    openArtistDashboard,
    openAdminDashboard,
    openLiveBroadcastPage,
    openHelpDoc,
    logoutAccount,
    playPlaylist,
    pushToast,
  } = usePlatform();

  const [profileApkInfo, setProfileApkInfo] = useState<AndroidApkServerInfo | null>(null);
  useEffect(() => {
    let active = true;
    fetchAndroidApkInfo()
      .then((data) => {
        if (active && data) setProfileApkInfo(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const displayName =
    currentProfile?.stageName ||
    currentProfile?.displayName ||
    firebaseUser?.displayName ||
    'Kamweflex Listener';

  const handleLabel = useMemo(() => {
    if (!firebaseUser) return '@guest';
    const raw =
      currentProfile?.stageName ||
      currentProfile?.displayName ||
      firebaseUser.email?.split('@')[0] ||
      'kamweflex';
    return `@${raw.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'kamweflex'}`;
  }, [firebaseUser, currentProfile?.stageName, currentProfile?.displayName, firebaseUser?.email]);

  // Strictly real downloaded count (local downloads + SW offline cached)
  const realDownloadsCount = useMemo(() => {
    const ids = new Set<string>(downloadedTrackIds);
    for (const off of offlineTracks) {
      if (off?.id) ids.add(String(off.id));
    }
    return ids.size;
  }, [downloadedTrackIds, offlineTracks]);

  // Strictly real plays count (artist stream sum if creator + user's listening history)
  const realPlaysCount = useMemo(() => {
    const myStreams = currentProfile?.uid
      ? tracks
          .filter((t) => t.uploaderId === currentProfile.uid)
          .reduce((sum, t) => sum + (t.streams || 0), 0)
      : 0;
    return Math.max(myStreams, recentlyPlayedIds.length);
  }, [currentProfile?.uid, tracks, recentlyPlayedIds.length]);

  const isStrictlyVerified = Boolean(currentProfile?.artistVerified || isAdmin);
  const avatarSrc = currentProfile?.avatarUrl || firebaseUser?.photoURL || BRAND_LOGO_URL;

  const approvedTracks = useMemo(
    () => tracks.filter((t) => t.status === 'approved'),
    [tracks]
  );

  return (
    <div className="max-w-4xl mx-auto pb-28 md:pb-10">
      {/* Profile Hero Backdrop w/ Back Arrow, Settings Gear, Avatar Ring & Stats */}
      <section className="kfx-hero-streaks relative overflow-hidden md:rounded-b-3xl border-b border-[#282828] px-4 sm:px-6 pt-4 pb-6 space-y-5">
        {/* Top Action Bar (< Back | Settings Gear) */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.HOME)}
            aria-label="Back to Home"
            className="w-10 h-10 rounded-full bg-black/50 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => (firebaseUser ? setShowProfileModal(true) : setShowAuthModal(true))}
            aria-label="Profile Settings"
            className="w-10 h-10 rounded-full bg-black/50 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        {/* Centered Avatar Ring + Display Name + Verified + @handle */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="relative p-1 rounded-full bg-gradient-to-tr from-[#1DB954] via-[#FFD000] to-[#1DB954] shadow-[0_0_24px_rgba(29,185,84,0.3)]">
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-[#121212] border-2 border-[#121212]">
              <ResilientImage
                src={avatarSrc}
                kind="avatar"
                alt={displayName}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div>
            <div className="inline-flex items-center gap-1.5 justify-center">
              <h1 className="font-display text-2xl sm:text-3xl font-black text-white tracking-tight">
                {displayName}
              </h1>
              {isStrictlyVerified && (
                <CheckCircle2
                  aria-label="Verified Account"
                  className="w-5 h-5 text-[#1DB954] shrink-0"
                />
              )}
            </div>
            <p className="text-xs sm:text-sm text-[#B3B3B3] font-medium">{handleLabel}</p>
          </div>
        </div>

        {/* 3-Column Real Stats Row: Playlists | Downloads | Plays */}
        <div className="grid grid-cols-3 gap-2 max-w-md mx-auto pt-1 text-center">
          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.LIBRARY)}
            className="p-2 rounded-2xl hover:bg-white/5 transition cursor-pointer"
          >
            <div className="font-display text-xl sm:text-2xl font-black font-mono-num text-white">
              {playlists.length}
            </div>
            <div className="text-[11px] font-semibold text-[#B3B3B3]">Playlists</div>
          </button>

          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.LIBRARY)}
            className="p-2 rounded-2xl hover:bg-white/5 transition cursor-pointer"
          >
            <div className="font-display text-xl sm:text-2xl font-black font-mono-num text-white">
              {formatCompactCount(realDownloadsCount)}
            </div>
            <div className="text-[11px] font-semibold text-[#B3B3B3]">Downloads</div>
          </button>

          <div className="p-2 rounded-2xl">
            <div className="font-display text-xl sm:text-2xl font-black font-mono-num text-white">
              {formatCompactCount(realPlaysCount)}
            </div>
            <div className="text-[11px] font-semibold text-[#B3B3B3]">Plays</div>
          </div>
        </div>

        {/* Full-Width Outlined Spotify-Green Edit Profile Pill Button */}
        <div className="max-w-md mx-auto">
          <button
            type="button"
            onClick={() => (firebaseUser ? setShowProfileModal(true) : setShowAuthModal(true))}
            className="w-full min-h-[46px] py-2.5 px-5 rounded-full bg-black/45 hover:bg-[#1DB954]/15 border-2 border-[#1DB954] text-white font-extrabold text-sm transition cursor-pointer"
          >
            {firebaseUser ? 'Edit Profile' : 'Sign In / Create Account'}
          </button>
        </div>
      </section>

      {/* Main Profile Body */}
      <div className="px-4 sm:px-6 py-5 space-y-6">
        {/* Become an Artist / Creator Upload Promo Card */}
        <div className="kfx-hero-streaks rounded-2xl border border-[#1DB954]/35 p-4 sm:p-5 flex items-center justify-between gap-4 shadow-xl overflow-hidden">
          <div className="space-y-2.5 min-w-0 flex-1">
            <div>
              <h2 className="font-display text-base sm:text-xl font-black text-white">
                {currentProfile?.role === 'artist' ? 'Creator Studio' : 'Become an Artist'}
              </h2>
              <p className="text-xs text-[#B3B3B3] mt-0.5 leading-snug">
                Upload your music and earn from your streams
              </p>
            </div>

            <button
              type="button"
              onClick={() => (firebaseUser ? setShowUploadModal(true) : setShowAuthModal(true))}
              className="min-h-[40px] px-5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-black text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-lg shadow-[#1DB954]/20 transition cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
          </div>

          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#181818]/90 border border-[#1DB954]/40 flex items-center justify-center shrink-0 shadow-lg">
            <Headphones className="w-10 h-10 sm:w-12 sm:h-12 text-[#1DB954]" />
          </div>
        </div>

        {/* My Playlists Horizontal Strip */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base sm:text-lg font-black text-zinc-900 dark:text-white">
              My Playlists
            </h2>
            <button
              type="button"
              onClick={() => setActivePage(ActivePageView.LIBRARY)}
              className="inline-flex items-center gap-0.5 text-xs font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
            >
              <span>See All</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {playlists.length === 0 ? (
            <button
              type="button"
              onClick={() => setActivePage(ActivePageView.LIBRARY)}
              className="w-full p-4 rounded-2xl bg-white dark:bg-[#181818] border border-dashed border-zinc-300 dark:border-[#282828] text-xs text-zinc-500 dark:text-[#B3B3B3] hover:border-[#1DB954]/60 text-center cursor-pointer"
            >
              No playlists created yet. Tap here to create your first playlist!
            </button>
          ) : (
            <div className="flex gap-3 overflow-x-auto kfx-carousel-scroll pb-1">
              {playlists.slice(0, 8).map((pl) => {
                const cover =
                  pl.coverUrl ||
                  approvedTracks.find((t) => pl.trackIds.includes(t.id))?.coverUrl ||
                  BRAND_LOGO_URL;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => playPlaylist(pl)}
                    className="w-28 sm:w-32 shrink-0 text-left space-y-1.5 group cursor-pointer"
                  >
                    <div className="aspect-square rounded-2xl overflow-hidden bg-[#181818] border border-zinc-200 dark:border-[#282828] group-hover:border-[#1DB954]">
                      <ResilientImage
                        src={cover}
                        kind="cover"
                        alt={pl.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                      {pl.name}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Wallet & Monetization Card (Paystack + Google Pay) */}
        <section className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#FFD000]/15 border border-[#FFD000]/35 text-[#D97706] dark:text-[#FFD000] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                KFX Coin Wallet
              </div>
              <div className="font-display text-lg font-black text-zinc-900 dark:text-white font-mono-num truncate">
                {firebaseUser
                  ? `🪙 ${(currentProfile?.kmCoins ?? 0).toLocaleString()} (${formatNairaFromCoins(
                      currentProfile?.kmCoins ?? 0,
                      coinEconomy.nairaPerCoin
                    )})`
                  : 'Sign in to fund & withdraw'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => (firebaseUser ? setShowWalletModal(true) : setShowAuthModal(true))}
            className="min-h-[40px] px-4 py-2 rounded-full bg-[#FFA42B] hover:bg-[#FFB54D] text-[#050505] text-xs font-extrabold cursor-pointer whitespace-nowrap transition"
          >
            {firebaseUser ? 'Wallet & Paystack' : 'Sign In'}
          </button>
        </section>

        {/* Native Android App (APK) Download Card */}
        {(() => {
          const apkHref = resolveDashboardApkUrl(masterControls.androidApkUrl, profileApkInfo);
          const hasExplicitExternal = isExplicitExternalApkUrl(masterControls.androidApkUrl);
          const usesLocalApk = isLocalApkPath(apkHref);
          const apkVersion = String(
            (hasExplicitExternal ? masterControls.androidApkVersion : profileApkInfo?.compiledVersionName || profileApkInfo?.versionName) ||
              profileApkInfo?.compiledVersionName ||
              profileApkInfo?.versionName ||
              masterControls.androidApkVersion ||
              '2.5.5'
          ).trim();
          const apkReady = Boolean(apkHref) && (hasExplicitExternal || profileApkInfo?.available !== false);
          const sizeMb = formatApkSizeMb(profileApkInfo?.sizeBytes);
          return (
            <section className="rounded-2xl bg-white dark:bg-[#181818] border border-[#1DB954]/35 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#1DB954]/15 border border-[#1DB954]/40 text-[#15803D] dark:text-[#1DB954] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white">
                      Kamweflex Android App (APK)
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#1DB954]/20 text-[#15803D] dark:text-[#1DB954] text-[10px] font-extrabold uppercase">
                      v{apkVersion}{sizeMb ? ` • ${sizeMb}` : ''}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                    Official Android app synced with your wallet &amp; library
                  </p>
                </div>
              </div>

              <a
                href={apkReady ? apkHref : '#apk-unavailable'}
                download={apkReady ? 'Kamweflex-Android.apk' : undefined}
                onClick={async (e) => {
                  if (!apkReady) {
                    e.preventDefault();
                    pushToast(
                      'APK binary is hosted separately from Firebase Hosting. Ask an admin to link the release URL or download via the backend server.',
                      'warning'
                    );
                    return;
                  }
                  if (isRunningInsideIframe() || usesLocalApk) {
                    e.preventDefault();
                    pushToast('Preparing signed Kamweflex-Android.apk download...', 'info');
                    const result = await downloadAndroidApkFile(apkHref, 'Kamweflex-Android.apk');
                    if (result === 'unavailable') {
                      pushToast('APK binary is not hosted on this static domain yet.', 'warning');
                    } else {
                      pushToast('Downloading Kamweflex-Android.apk!', 'success');
                    }
                  } else {
                    pushToast('Downloading Kamweflex-Android.apk...', 'success');
                  }
                }}
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download APK</span>
              </a>
            </section>
          );
        })()}

        {/* Quick Platform Tools & Destinations */}
        <section className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {firebaseUser && (
            <button
              type="button"
              onClick={() => openArtistDashboard(currentProfile?.uid, ArtistSectionTab.ANALYTICS)}
              className="p-3.5 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
            >
              <BarChart2 className="w-4.5 h-4.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold truncate">Artist Studio</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => openAdminDashboard()}
              className="p-3.5 rounded-2xl bg-white dark:bg-[#181818] border border-[#FFD000]/45 hover:border-[#FFD000] flex items-center gap-2.5 text-left cursor-pointer transition-colors"
            >
              <Shield className="w-4.5 h-4.5 text-[#D97706] dark:text-[#FFD000] shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold truncate">Admin Center</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.VIDEOS)}
            className="p-3.5 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <Video className="w-4.5 h-4.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold truncate">HD Videos</span>
          </button>

          <button
            type="button"
            onClick={() => openLiveBroadcastPage()}
            className="p-3.5 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-rose-500/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <Radio className="w-4.5 h-4.5 text-rose-500 shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold truncate">Live TV</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.ALBUMS)}
            className="p-3.5 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <Disc3 className="w-4.5 h-4.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold truncate">Albums</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.SOCIAL_FEED)}
            className="p-3.5 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <Users className="w-4.5 h-4.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold truncate">Social Feed</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.SPOTIFY)}
            className="p-3.5 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <ListMusic className="w-4.5 h-4.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold truncate">Spotify Sync</span>
          </button>

          <button
            type="button"
            onClick={() => openHelpDoc('getting-started')}
            className="p-3.5 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <BookOpen className="w-4.5 h-4.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold truncate">Help &amp; Docs</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.ABOUT)}
            className="p-3.5 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <Info className="w-4.5 h-4.5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <span className="text-xs sm:text-sm font-extrabold truncate">About</span>
          </button>
        </section>

        {/* Sign Out / Sign In Footer Action */}
        <div className="pt-2">
          {firebaseUser ? (
            <button
              type="button"
              onClick={() => void logoutAccount()}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-rose-600/10 hover:bg-rose-600/20 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In or Register</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

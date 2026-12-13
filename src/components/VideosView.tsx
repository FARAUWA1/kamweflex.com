import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc3,
  Download,
  Eye,
  Film,
  Flag,
  Flame,
  Headphones,
  HeartHandshake,
  LayoutGrid,
  Lock,
  Mic2,
  Music,
  Music2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  TrendingUp,
  Upload,
  UserCheck,
  Video,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../firebase';
import { ResilientImage } from './ResilientImage';
import { KamweflexSaveIcon } from './KamweflexSaveIcon';
import { MUSIC_STYLES_LIST } from '../constants/seedData';
import { extractItemEpochMs, usePlatform } from '../context/PlatformContext';
import { ActivePageView, Track } from '../types';
import {
  compareByWebsiteRanking,
  matchesMusicStyleSection,
  useDebouncedValue,
} from '../utils/searchAndStyles';

function formatCompactCount(val: number): string {
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
  return String(val);
}

interface GenreBadgeVisualSpec {
  Icon: React.ComponentType<{ className?: string }>;
  medallionIdleClass: string;
}

function getGenreBadgeVisualSpec(styleId: string, styleLabel: string): GenreBadgeVisualSpec {
  const key = `${styleId} ${styleLabel}`.toLowerCase();
  if (styleId === 'All') {
    return {
      Icon: LayoutGrid,
      medallionIdleClass:
        'bg-[#1DB954]/15 text-[#15803D] dark:text-[#1ED760] border border-[#1DB954]/35',
    };
  }
  if (key.includes('naija') || key.includes('hit music')) {
    return {
      Icon: Flame,
      medallionIdleClass:
        'bg-[#FFA42B]/15 text-[#D97706] dark:text-[#FFD000] border border-[#FFA42B]/35',
    };
  }
  if (key.includes('afrobeat')) {
    return {
      Icon: Disc3,
      medallionIdleClass:
        'bg-[#1DB954]/15 text-[#15803D] dark:text-[#1ED760] border border-[#1DB954]/35',
    };
  }
  if (key.includes('amapiano')) {
    return {
      Icon: Waves,
      medallionIdleClass:
        'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30',
    };
  }
  if (key.includes('gospel')) {
    return {
      Icon: HeartHandshake,
      medallionIdleClass:
        'bg-[#1DB954]/15 text-[#15803D] dark:text-[#1ED760] border border-[#1DB954]/35',
    };
  }
  if (
    key.includes('michika') ||
    key.includes('traditional') ||
    key.includes('highlife') ||
    key.includes('folk')
  ) {
    return {
      Icon: Award,
      medallionIdleClass:
        'bg-[#FFD000]/15 text-yellow-700 dark:text-[#FFD000] border border-[#FFD000]/35',
    };
  }
  if (key.includes('hip-hop') || key.includes('hip hop') || key.includes('rap') || key.includes('drill')) {
    return {
      Icon: Mic2,
      medallionIdleClass:
        'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30',
    };
  }
  if (key.includes('street')) {
    return {
      Icon: Zap,
      medallionIdleClass:
        'bg-orange-500/15 text-orange-600 dark:text-amber-300 border border-orange-500/30',
    };
  }
  if (key.includes('r&b') || key.includes('soul') || key.includes('jazz')) {
    return {
      Icon: Music2,
      medallionIdleClass:
        'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30',
    };
  }
  if (key.includes('mixtape') || key.includes('dj')) {
    return {
      Icon: Headphones,
      medallionIdleClass:
        'bg-teal-500/15 text-teal-600 dark:text-teal-400 border border-teal-500/30',
    };
  }
  if (key.includes('instrumental') || key.includes('beat')) {
    return {
      Icon: Sliders,
      medallionIdleClass:
        'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30',
    };
  }
  return {
    Icon: Music,
    medallionIdleClass:
      'bg-[#1DB954]/15 text-[#15803D] dark:text-[#1ED760] border border-[#1DB954]/35',
  };
}

export const VideosView: React.FC = () => {
  const {
    tracks,
    users,
    selectedStyle,
    setSelectedStyle,
    searchQuery,
    setSearchQuery,
    currentVideo,
    isVideoPlaying,
    playVideo,
    toggleVideoPlayPause,
    setVideoExpanded,
    downloadTrack,
    downloadingTrackIds,
    getPremiumDownloadUnlockStatus,
    favoriteIds,
    followingIds,
    recentlyPlayedIds,
    toggleFavorite,
    flagTrack,
    setSelectedLyricsTrack,
    setPublicArtistModalProfile,
    setShowUploadModal,
    setShowAuthModal,
    setActivePage,
    firebaseUser,
    isAdmin,
    themeSettings,
    coinEconomy,
    pushToast,
    catalogLoading,
    catalogError,
    dataSyncError,
    dismissSyncNotice,
    retryFirestoreSync,
  } = usePlatform();

  const [sortMode, setSortMode] = useState<'trending' | 'most_downloaded' | 'newest'>('trending');
  const [spotlightIndex, setSpotlightIndex] = useState(0);

  const genreNavScrollRef = useRef<HTMLDivElement | null>(null);
  const followedScrollRef = useRef<HTMLDivElement | null>(null);
  const recentScrollRef = useRef<HTMLDivElement | null>(null);
  const trendingScrollRef = useRef<HTMLDivElement | null>(null);
  const newScrollRef = useRef<HTMLDivElement | null>(null);
  const popularScrollRef = useRef<HTMLDivElement | null>(null);
  const recommendedScrollRef = useRef<HTMLDivElement | null>(null);
  const catalogSectionRef = useRef<HTMLElement | null>(null);

  const debouncedSearch = useDebouncedValue(searchQuery, 150);

  const scrollStrip = (el: HTMLDivElement | null, dir: -1 | 1) => {
    if (!el) return;
    el.scrollBy({
      left: dir * Math.max(220, Math.round(el.clientWidth * 0.72)),
      behavior: 'smooth',
    });
  };

  // All genuine catalog videos (approved + suspended for moderation visibility)
  const allRealVideos = useMemo(() => {
    return tracks.filter(
      (t) => t.mediaType === 'video' && (t.status === 'approved' || t.status === 'suspended')
    );
  }, [tracks]);

  const approvedVideos = useMemo(() => {
    return allRealVideos.filter((t) => t.status === 'approved');
  }, [allRealVideos]);

  // Video genre badges: include populated catalog styles + Traditional Music & core genres
  const videoGenreBadges = useMemo(() => {
    const badges: Array<{ id: string; label: string; count: number }> = [
      { id: 'All', label: 'All Videos', count: approvedVideos.length },
    ];
    const coreVisibleGenres = new Set([
      'Afrobeats',
      'Afro-Pop',
      'Amapiano',
      'Gospel',
      'Traditional Music',
      'Michika Traditional Music',
      'Highlife',
      'Hip-Hop',
      'Street Hop',
      'R&B / Soul',
    ]);

    for (const style of MUSIC_STYLES_LIST) {
      if (style.id === 'All') continue;
      const count = approvedVideos.filter((t) =>
        matchesMusicStyleSection(t, style.id, style.label)
      ).length;
      if (count > 0 || coreVisibleGenres.has(style.id)) {
        badges.push({ id: style.id, label: style.label, count });
      }
    }

    // Include custom upload genres not covered by default style presets
    const extraGenreCounts = new Map<string, { label: string; count: number }>();
    for (const vid of approvedVideos) {
      const g = (vid.genre || '').trim();
      if (!g) continue;
      const alreadyCovered = MUSIC_STYLES_LIST.some(
        (style) => style.id !== 'All' && matchesMusicStyleSection(vid, style.id, style.label)
      );
      if (alreadyCovered) continue;
      const key = g.toLowerCase();
      const prev = extraGenreCounts.get(key);
      if (prev) prev.count += 1;
      else extraGenreCounts.set(key, { label: g, count: 1 });
    }
    for (const [, item] of extraGenreCounts) {
      badges.push({ id: item.label, label: item.label, count: item.count });
    }

    return badges;
  }, [approvedVideos]);

  // Featured Videos Carousel (up to 3 top/featured approved videos)
  const featuredSpotlightVideos = useMemo(() => {
    if (approvedVideos.length === 0) return [];
    return [...approvedVideos]
      .sort((a, b) => {
        if (Boolean(b.featured) !== Boolean(a.featured)) return b.featured ? 1 : -1;
        return compareByWebsiteRanking(a, b);
      })
      .slice(0, 3);
  }, [approvedVideos]);

  const safeSpotlightIndex =
    featuredSpotlightVideos.length > 0 ? spotlightIndex % featuredSpotlightVideos.length : 0;

  // Videos from Followed Artists
  const followedArtistVideos = useMemo(() => {
    if (!firebaseUser || followingIds.size === 0) return [];
    return approvedVideos
      .filter((t) => Boolean(t.uploaderId) && followingIds.has(t.uploaderId))
      .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a))
      .slice(0, 10);
  }, [approvedVideos, firebaseUser, followingIds]);

  // Recently Watched Videos (strictly mapped from recentlyPlayedIds for video items)
  const recentlyWatchedVideos = useMemo(() => {
    if (!recentlyPlayedIds || recentlyPlayedIds.length === 0) return [];
    const byId = new Map(approvedVideos.map((v) => [v.id, v]));
    const list: Track[] = [];
    for (const id of recentlyPlayedIds) {
      const match = byId.get(id);
      if (match) list.push(match);
      if (list.length >= 8) break;
    }
    return list;
  }, [approvedVideos, recentlyPlayedIds]);

  // Trending Videos
  const trendingVideos = useMemo(() => {
    return [...approvedVideos].sort(compareByWebsiteRanking).slice(0, 10);
  }, [approvedVideos]);

  // New Videos
  const newVideos = useMemo(() => {
    return [...approvedVideos]
      .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a) || b.id.localeCompare(a.id))
      .slice(0, 10);
  }, [approvedVideos]);

  // Popular Music Videos (streams + download engagement)
  const popularVideos = useMemo(() => {
    return [...approvedVideos]
      .sort((a, b) => {
        const scoreB = (b.streams || 0) + (b.downloads || 0) * 2;
        const scoreA = (a.streams || 0) + (a.downloads || 0) * 2;
        return scoreB - scoreA || compareByWebsiteRanking(a, b);
      })
      .slice(0, 10);
  }, [approvedVideos]);

  // Recommended Videos (personalized by genres of saved/recently watched videos + catalog depth)
  const recommendedVideos = useMemo(() => {
    if (approvedVideos.length === 0) return [];
    const preferredGenres = new Set<string>();
    for (const v of approvedVideos) {
      if (favoriteIds.has(v.id) || recentlyPlayedIds.includes(v.id)) {
        if (v.genre) preferredGenres.add(v.genre.toLowerCase());
      }
    }
    if (selectedStyle && selectedStyle !== 'All') {
      preferredGenres.add(selectedStyle.toLowerCase());
    }

    const spotlightIdSet = new Set(featuredSpotlightVideos.map((v) => v.id));
    const candidates =
      approvedVideos.length > featuredSpotlightVideos.length
        ? approvedVideos.filter((v) => !spotlightIdSet.has(v.id))
        : approvedVideos;

    return [...candidates]
      .sort((a, b) => {
        const aPref = preferredGenres.has((a.genre || '').toLowerCase()) ? 1 : 0;
        const bPref = preferredGenres.has((b.genre || '').toLowerCase()) ? 1 : 0;
        if (bPref !== aPref) return bPref - aPref;
        const aRecent = recentlyPlayedIds.includes(a.id) ? 0 : 1;
        const bRecent = recentlyPlayedIds.includes(b.id) ? 0 : 1;
        if (bRecent !== aRecent) return bRecent - aRecent;
        return compareByWebsiteRanking(a, b);
      })
      .slice(0, 10);
  }, [approvedVideos, favoriteIds, recentlyPlayedIds, selectedStyle, featuredSpotlightVideos]);

  // Filtered & Sorted Catalog Grid
  const visibleCatalogVideos = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return allRealVideos
      .filter((t) => {
        if (selectedStyle === 'All') return true;
        const matchedPreset = MUSIC_STYLES_LIST.find(
          (s) => s.id.toLowerCase() === selectedStyle.toLowerCase()
        );
        return matchesMusicStyleSection(
          t,
          selectedStyle,
          matchedPreset ? matchedPreset.label : selectedStyle
        );
      })
      .filter((t) => {
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.artistName.toLowerCase().includes(q) ||
          (t.featuring || '').toLowerCase().includes(q) ||
          t.genre.toLowerCase().includes(q) ||
          (t.album || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortMode === 'most_downloaded') {
          return b.downloads - a.downloads || compareByWebsiteRanking(a, b);
        }
        if (sortMode === 'newest') {
          return extractItemEpochMs(b) - extractItemEpochMs(a) || b.id.localeCompare(a.id);
        }
        return compareByWebsiteRanking(a, b);
      });
  }, [allRealVideos, selectedStyle, debouncedSearch, sortMode]);

  const handleOpenArtistProfile = (video: Track, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const uploaderKey = (video.uploaderId || '').trim();
    const artistLower = (video.artistName || '').trim().toLowerCase();
    const matched =
      users.find((u) => uploaderKey && u.uid === uploaderKey) ||
      users.find(
        (u) =>
          (u.stageName || '').trim().toLowerCase() === artistLower ||
          (u.displayName || '').trim().toLowerCase() === artistLower
      );

    if (matched) {
      setPublicArtistModalProfile(matched);
      return;
    }

    setPublicArtistModalProfile({
      uid: uploaderKey || `artist_${artistLower.replace(/[^a-z0-9]+/g, '_')}`,
      displayName: video.artistName || 'Kamweflex Artist',
      stageName: video.artistName || 'Kamweflex Artist',
      avatarUrl: video.coverUrl || undefined,
      role: 'artist',
      status: 'active',
      artistVerified: !video.id.startsWith('seed-'),
      genre: video.genre,
      kmCoins: 0,
    });
  };

  const handleShareVideo = async (video: Track) => {
    const shareUrl = `${window.location.origin}/?trackId=${encodeURIComponent(video.id)}`;
    const shareText = `Watch & download "${video.title}" HD Music Video by ${video.artistName} on kamweflex.com!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: video.title, text: shareText, url: shareUrl });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(`${shareText} ${shareUrl}`).catch(() => {});
    pushToast(`Copied video link for "${video.title}"!`, 'success');
  };

  const jumpToAllVideos = (presetSort?: 'trending' | 'most_downloaded' | 'newest') => {
    if (presetSort) setSortMode(presetSort);
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const isFilteredView = selectedStyle !== 'All' || debouncedSearch.trim().length > 0;

  const renderVideoCard = (
    video: Track,
    rankIdx: number,
    options?: { carouselSizing?: boolean; badgeLabel?: string; showRank?: boolean }
  ) => {
    const activePlaying = currentVideo?.id === video.id && isVideoPlaying;
    const isFav = favoriteIds.has(video.id);
    const isSuspended = video.status === 'suspended';
    const displayRank =
      typeof video.rank === 'number' && video.rank > 0 ? video.rank : rankIdx + 1;

    return (
      <article
        key={`${options?.carouselSizing ? 'row_' : 'grid_'}${video.id}`}
        onClick={() => setSelectedLyricsTrack(video)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedLyricsTrack(video);
          }
        }}
        className={`${
          options?.carouselSizing
            ? 'w-[78%] min-[480px]:w-[58%] sm:w-[44%] lg:w-[31%] shrink-0'
            : 'min-w-0 max-w-full'
        } ${themeSettings.cardCornerRadius} overflow-hidden bg-white dark:bg-[#181818] border border-zinc-200/90 dark:border-[#282828] p-2.5 sm:p-3 flex flex-col justify-between shadow-sm hover:border-[#1DB954]/65 transition-colors cursor-pointer`}
      >
        <div className="min-w-0">
          {/* 16:9 Video Thumbnail */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (!isSuspended) {
                if (activePlaying) toggleVideoPlayPause();
                else playVideo(video);
              }
            }}
            className="relative aspect-video rounded-2xl overflow-hidden bg-[#121212] mb-2.5 group cursor-pointer"
          >
            <ResilientImage
              src={video.coverUrl || BRAND_LOGO_URL}
              fallbackSrc={video.originalCoverUrl}
              storagePath={video.coverStoragePath}
              kind="video"
              alt={video.title}
              draggable={false}
              className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${
                isSuspended ? 'grayscale opacity-40' : ''
              }`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

            {/* Top Left Badge */}
            <div className="absolute top-2 left-2 flex items-center gap-1.5">
              {video.isPremium && !isSuspended ? (
                <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#FFD000] to-[#FFA42B] text-[#050505] text-[9px] sm:text-[10px] font-extrabold uppercase shadow">
                  PREMIUM · 🪙{coinEconomy.premiumVideoStreamTotalCoins}
                </span>
              ) : options?.badgeLabel && !isSuspended ? (
                <span className="px-2 py-0.5 rounded-md bg-black/80 border border-[#1DB954]/35 text-[#1ED760] text-[9px] sm:text-[10px] font-extrabold uppercase">
                  {options.badgeLabel}
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-black/80 border border-[#1DB954]/35 text-[#1ED760] text-[9px] sm:text-[10px] font-extrabold uppercase">
                  HD VIDEO
                </span>
              )}
            </div>

            {/* Save Button with KamweflexSaveIcon */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void toggleFavorite(video);
              }}
              aria-label={isFav ? 'Remove from saved' : 'Save video'}
              title={isFav ? 'Saved' : 'Save Video'}
              className={`absolute top-2 right-2 w-8 h-8 rounded-xl bg-black/65 hover:bg-black/90 flex items-center justify-center transition-colors cursor-pointer ${
                isFav ? 'text-[#1DB954]' : 'text-white hover:text-[#1ED760]'
              }`}
            >
              <KamweflexSaveIcon saved={isFav} className="w-4 h-4" />
            </button>

            {/* Bottom-Left Rank */}
            {options?.showRank !== false && !isSuspended && (
              <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/80 text-white text-[10px] font-mono-num font-extrabold">
                #{displayRank}
              </span>
            )}

            {/* Center Play Button */}
            {!isSuspended && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#1DB954] group-hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform">
                  {activePlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </div>
              </div>
            )}

            {isSuspended && (
              <div className="absolute inset-0 bg-red-950/80 flex flex-col items-center justify-center p-2 text-center">
                <ShieldAlert className="w-6 h-6 text-red-400 mb-1" />
                <span className="text-[10px] font-extrabold uppercase text-red-200">Suspended</span>
              </div>
            )}

            {/* Duration */}
            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/80 text-white text-[10px] sm:text-[11px] font-mono-num font-bold">
              {video.duration || 'HD'}
            </span>
          </div>

          {/* Title & Clickable Artist */}
          <h3 className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-white truncate hover:text-[#15803D] dark:hover:text-[#1ED760]">
            {video.title}
          </h3>

          <div className="flex items-center gap-1 min-w-0 mt-0.5 text-[11px] sm:text-xs text-zinc-600 dark:text-[#B3B3B3]">
            <button
              type="button"
              onClick={(e) => handleOpenArtistProfile(video, e)}
              className="font-semibold text-zinc-800 dark:text-zinc-200 hover:text-[#15803D] dark:hover:text-[#1ED760] hover:underline underline-offset-2 truncate text-left cursor-pointer"
              title={`View ${video.artistName} artist profile`}
            >
              {video.artistName}
            </button>
            {video.featuring && (
              <span className="truncate text-zinc-500 dark:text-[#7A7A7A]">
                ft. {video.featuring}
              </span>
            )}
          </div>

          <div className="mt-1 text-[11px] font-semibold text-[#15803D] dark:text-[#1ED760] truncate">
            {video.genre} · {video.year}
          </div>

          {/* Stats + Quick Actions */}
          <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px] font-mono-num tabular-nums">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-[#1ED760] font-semibold">
                <Eye className="w-3.5 h-3.5 shrink-0" />
                {formatCompactCount(video.streams)}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-[#1DB954] font-semibold">
                <Download className="w-3.5 h-3.5 shrink-0" />
                {formatCompactCount(video.downloads)}
              </span>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleShareVideo(video);
                }}
                title="Share Video"
                aria-label={`Share ${video.title}`}
                className="p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-white cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void flagTrack(video);
                }}
                title="Report Video"
                aria-label={`Report ${video.title}`}
                className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Action Row */}
        <div className="mt-2.5 flex items-center gap-2">
          <button
            type="button"
            disabled={isSuspended}
            onClick={(e) => {
              e.stopPropagation();
              if (activePlaying) toggleVideoPlayPause();
              else playVideo(video);
            }}
            className={`px-3 py-2 rounded-full font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
              activePlaying
                ? 'bg-[#1DB954] text-[#050505]'
                : 'bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-transparent dark:border-[#282828] text-zinc-900 dark:text-white'
            }`}
          >
            {activePlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{activePlaying ? 'Pause' : 'Watch'}</span>
          </button>

          {(() => {
            const dlUnlock = getPremiumDownloadUnlockStatus(video);
            const dlBusy = Boolean(downloadingTrackIds[video.id]);
            const dlLocked = !dlUnlock.unlocked;
            const isDisabled = isSuspended || dlLocked || dlBusy;
            return (
              <button
                type="button"
                disabled={isDisabled}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isDisabled) {
                    void downloadTrack(video);
                  }
                }}
                title={
                  isSuspended
                    ? 'Track suspended'
                    : dlBusy
                    ? 'Starting download...'
                    : dlLocked
                    ? 'Watch longer to unlock download'
                    : 'Download MP4'
                }
                style={
                  !isDisabled ? { backgroundColor: themeSettings.primaryAccent || '#1DB954' } : undefined
                }
                className={`flex-1 min-w-0 py-2 px-2.5 rounded-full font-extrabold text-xs flex items-center justify-center gap-1.5 transition-opacity ${
                  isSuspended
                    ? 'bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 cursor-not-allowed'
                    : dlLocked || dlBusy
                    ? 'bg-zinc-200 dark:bg-[#242424] border border-[#FFD000]/35 text-[#D97706] dark:text-[#FFD000] opacity-85 cursor-not-allowed'
                    : 'text-[#050505] hover:opacity-90 cursor-pointer'
                }`}
              >
                {dlLocked ? (
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Download className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">
                  {isSuspended
                    ? 'Suspended'
                    : dlBusy
                    ? 'Starting...'
                    : dlLocked
                    ? 'Watch to Unlock'
                    : video.isPremium
                    ? isAdmin
                      ? 'Free MP4'
                      : `MP4 (🪙 ${coinEconomy.videoDownloadChargeCoins})`
                    : 'Download MP4'}
                </span>
              </button>
            );
          })()}
        </div>
      </article>
    );
  };

  const renderVideoSectionCarousel = (
    title: string,
    icon: React.ReactNode,
    items: Track[],
    scrollRef: React.RefObject<HTMLDivElement | null>,
    opts?: {
      badgeLabel?: string;
      showRank?: boolean;
      onSeeAll?: () => void;
      seeAllLabel?: string;
    }
  ) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#15803D] dark:text-[#1ED760] flex items-center justify-center shrink-0">
              {icon}
            </span>
            <h2 className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight truncate">
              {title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {items.length >= 2 && (
              <div className="hidden sm:inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollStrip(scrollRef.current, -1)}
                  aria-label={`Scroll ${title} left`}
                  className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#181818] hover:bg-zinc-200 dark:hover:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollStrip(scrollRef.current, 1)}
                  aria-label={`Scroll ${title} right`}
                  className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#181818] hover:bg-zinc-200 dark:hover:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
            {opts?.onSeeAll && (
              <button
                type="button"
                onClick={opts.onSeeAll}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold text-[#15803D] dark:text-[#1ED760] hover:bg-[#1DB954]/10 transition-colors cursor-pointer"
              >
                <span>{opts.seeAllLabel || 'See All'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div ref={scrollRef} role="region" aria-label={title} className="flex gap-3 sm:gap-4 kfx-carousel-scroll pb-1">
          {items.map((vid, idx) =>
            renderVideoCard(vid, idx, {
              carouselSizing: true,
              badgeLabel: opts?.badgeLabel,
              showRank: opts?.showRank,
            })
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="min-w-0">
      {/* STICKY HORIZONTAL VIDEO GENRE FILTER HEADER (Matching Music Section) */}
      {videoGenreBadges.length > 1 && (
        <div
          role="region"
          aria-label="Video Genre Filter Bar"
          className="sticky top-[var(--kfx-header-h,64px)] z-30 w-full bg-white/95 dark:bg-[#121212]/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-[#282828]"
        >
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollStrip(genreNavScrollRef.current, -1)}
              aria-label="Scroll video genres left"
              className="hidden sm:flex w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#181818] hover:bg-zinc-200 dark:hover:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-200 items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div
              ref={genreNavScrollRef}
              role="group"
              aria-label="Filter videos by genre"
              className="flex-1 flex items-center gap-1.5 sm:gap-2 kfx-carousel-scroll py-0.5"
            >
              {videoGenreBadges.map((badge) => {
                const isSelected =
                  badge.id === 'All'
                    ? selectedStyle === 'All'
                    : selectedStyle.toLowerCase() === badge.id.toLowerCase();
                const { Icon, medallionIdleClass } = getGenreBadgeVisualSpec(badge.id, badge.label);

                return (
                  <button
                    key={`video_genre_${badge.id}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedStyle(badge.id)}
                    className={`min-h-[38px] pl-1.5 pr-3 py-1 rounded-full border inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[#1DB954] hover:bg-[#1ED760] border-[#1DB954] text-[#050505]'
                        : 'bg-zinc-100/90 dark:bg-[#181818] hover:bg-zinc-200/80 dark:hover:bg-[#242424] border-zinc-200/90 dark:border-[#282828] text-zinc-800 dark:text-[#B3B3B3]'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        isSelected ? 'bg-black/15 text-[#050505]' : medallionIdleClass
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs font-bold">{badge.label}</span>
                    <span
                      className={`text-[10px] font-mono-num tabular-nums font-bold ${
                        isSelected ? 'text-[#050505]/80' : 'text-zinc-500 dark:text-[#B3B3B3]/80'
                      }`}
                    >
                      {badge.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedStyle !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedStyle('All')}
                className="min-h-[36px] px-2.5 py-1 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/35 text-[11px] font-extrabold text-[#15803D] dark:text-[#1ED760] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => scrollStrip(genreNavScrollRef.current, 1)}
              aria-label="Scroll video genres right"
              className="hidden sm:flex w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#181818] hover:bg-zinc-200 dark:hover:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-200 items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-7 sm:space-y-8">
        {(catalogError || dataSyncError) && (
          <div className="rounded-2xl border border-[#FFD000]/40 bg-[#FFD000]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-[#D97706] dark:text-[#FFD000] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-zinc-900 dark:text-zinc-100">
                <span className="font-extrabold">Kamweflex Sync Notice: </span>
                <span>{catalogError || dataSyncError}</span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void retryFirestoreSync()}
                className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Sync</span>
              </button>
              <button
                type="button"
                onClick={dismissSyncNotice}
                aria-label="Dismiss sync notice"
                className="px-3 py-2 rounded-full border border-[#FFD000]/40 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-[#FFD000]/15 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Top Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setActivePage(ActivePageView.HOME)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-xs font-bold text-zinc-800 dark:text-[#B3B3B3] hover:bg-zinc-200 dark:hover:bg-[#242424] shrink-0 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to Home</span>
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white flex items-center gap-2 truncate">
                <Video className="w-5 h-5 text-[#15803D] dark:text-[#1ED760] shrink-0" />
                <span className="truncate">Kamweflex Music Videos</span>
              </h1>
              <p className="text-[11px] sm:text-xs text-zinc-500 dark:text-[#7A7A7A] truncate">
                Stream &amp; download Free and 💎 Permanent Premium African Music Videos in HD
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1ED760] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search videos or artists..."
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#1DB954]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear video search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => (firebaseUser ? setShowUploadModal(true) : setShowAuthModal(true))}
              style={{ backgroundColor: themeSettings.primaryAccent || '#1DB954' }}
              className="px-4 py-2 rounded-full text-[#050505] font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 shrink-0 shadow-sm hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload Video</span>
            </button>
            <button
              type="button"
              onClick={() => void retryFirestoreSync()}
              title="Refresh Videos"
              aria-label="Refresh Videos"
              className="w-9 h-9 rounded-full border border-zinc-200 dark:border-[#282828] dark:bg-[#181818] flex items-center justify-center text-zinc-600 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-[#1ED760] shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${catalogLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Loading Skeleton */}
        {catalogLoading && allRealVideos.length === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map((skeletonIdx) => (
              <div
                key={`vid_skel_${skeletonIdx}`}
                className={`${themeSettings.cardCornerRadius} border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-3 space-y-3 animate-pulse`}
              >
                <div className="aspect-video rounded-2xl bg-zinc-200 dark:bg-[#242424]" />
                <div className="h-4 w-3/4 rounded bg-zinc-200 dark:bg-[#242424]" />
                <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-[#242424]" />
              </div>
            ))}
          </div>
        )}

        {/* Featured Videos Hero Showcase (Matching HomeView Spotlight Styling) */}
        {!isFilteredView && featuredSpotlightVideos.length > 0 && (
          <section
            className={`relative overflow-hidden ${themeSettings.cardCornerRadius} border border-[#282828] bg-gradient-to-br from-[#181818] via-[#121212] to-[#000000] text-white shadow-2xl`}
          >
            {themeSettings.ambientRadialGlow && (
              <>
                <div
                  className="pointer-events-none absolute -top-20 -right-10 w-[340px] h-[260px] rounded-full blur-3xl opacity-20 z-0"
                  style={{ backgroundColor: themeSettings.primaryAccent || '#1DB954' }}
                />
                <div
                  className="pointer-events-none absolute -bottom-24 left-1/4 w-[280px] h-[200px] rounded-full blur-3xl opacity-15 z-0"
                  style={{ backgroundColor: themeSettings.secondaryAccent || '#FFD000' }}
                />
              </>
            )}

            <div className="relative z-10 flex items-center justify-between gap-2 px-5 sm:px-8 pt-4 sm:pt-5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1DB954]/15 border border-[#1DB954]/40 text-[#1ED760] text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider">
                <Film className="w-3.5 h-3.5" />
                <span>FEATURED MUSIC VIDEOS</span>
              </div>

              {featuredSpotlightVideos.length > 1 && (
                <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#121212]/80 border border-[#282828]">
                  <button
                    type="button"
                    onClick={() =>
                      setSpotlightIndex(
                        (prev) =>
                          (prev - 1 + featuredSpotlightVideos.length) %
                          featuredSpotlightVideos.length
                      )
                    }
                    aria-label="Previous Featured Video"
                    className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex items-center gap-1 px-1">
                    {featuredSpotlightVideos.map((fv, idx) => (
                      <button
                        key={`spot_dot_${fv.id}`}
                        type="button"
                        onClick={() => setSpotlightIndex(idx)}
                        aria-label={`View Featured Video ${idx + 1}: ${fv.title}`}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          idx === safeSpotlightIndex
                            ? 'w-4 bg-[#1DB954]'
                            : 'w-1.5 bg-white/40 hover:bg-white/70'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSpotlightIndex((prev) => (prev + 1) % featuredSpotlightVideos.length)
                    }
                    aria-label="Next Featured Video"
                    className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {(() => {
              const spotlightVideo = featuredSpotlightVideos[safeSpotlightIndex];
              if (!spotlightVideo) return null;
              const isSpotlightPlaying = Boolean(
                currentVideo?.id === spotlightVideo.id && isVideoPlaying
              );
              const isSpotlightFav = favoriteIds.has(spotlightVideo.id);

              return (
                <div className="relative z-10 p-5 sm:p-8 pt-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-6 space-y-3.5">
                    <div className="inline-flex items-center gap-2 flex-wrap">
                      {spotlightVideo.isPremium ? (
                        <span className="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#FFD000] to-[#FFA42B] text-[#050505] text-[10px] font-extrabold uppercase">
                          💎 Premium Video · 🪙 {coinEconomy.premiumVideoStreamTotalCoins} Stream
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-[#1DB954]/20 border border-[#1DB954]/40 text-[#1ED760] text-[10px] font-extrabold uppercase">
                          Free HD Video
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-full bg-white/10 text-xs font-bold text-zinc-200">
                        {spotlightVideo.genre} · {spotlightVideo.duration}
                      </span>
                    </div>

                    <h2
                      onClick={() => setSelectedLyricsTrack(spotlightVideo)}
                      className="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight hover:text-[#1ED760] transition-colors cursor-pointer"
                    >
                      {spotlightVideo.title}
                    </h2>

                    <p className="text-sm sm:text-lg font-bold text-[#B3B3B3]">
                      by{' '}
                      <button
                        type="button"
                        onClick={(e) => handleOpenArtistProfile(spotlightVideo, e)}
                        className="text-[#1ED760] hover:underline underline-offset-4 cursor-pointer"
                      >
                        {spotlightVideo.artistName}
                      </button>
                      {spotlightVideo.featuring ? ` ft. ${spotlightVideo.featuring}` : ''}
                    </p>

                    {spotlightVideo.description && (
                      <p className="text-xs sm:text-sm text-[#B3B3B3] leading-relaxed line-clamp-2">
                        {spotlightVideo.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num text-[#B3B3B3]">
                      <span className="inline-flex items-center gap-1 text-[#FFD000] font-bold">
                        <Eye className="w-3.5 h-3.5" />
                        {spotlightVideo.streams.toLocaleString()} Video Views
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-[#1ED760] font-bold">
                        <Download className="w-3.5 h-3.5" />
                        {spotlightVideo.downloads.toLocaleString()} Downloads
                      </span>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (isSpotlightPlaying) {
                            setVideoExpanded(true);
                          } else {
                            playVideo(spotlightVideo);
                          }
                        }}
                        style={{ backgroundColor: themeSettings.primaryAccent || '#1DB954' }}
                        className="px-5 py-3 rounded-full text-[#050505] font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 shadow-lg hover:opacity-95 transition-opacity cursor-pointer"
                      >
                        {isSpotlightPlaying ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current" />
                        )}
                        <span>{isSpotlightPlaying ? 'Open Active Video Player' : 'Watch HD Video'}</span>
                      </button>

                      {(() => {
                        const spotDlUnlock = getPremiumDownloadUnlockStatus(spotlightVideo);
                        const spotDlBusy = Boolean(downloadingTrackIds[spotlightVideo.id]);
                        const spotDlLocked = !spotDlUnlock.unlocked;
                        return (
                          <button
                            type="button"
                            disabled={spotDlLocked || spotDlBusy}
                            onClick={() => {
                              if (!spotDlLocked && !spotDlBusy) {
                                void downloadTrack(spotlightVideo);
                              }
                            }}
                            title={
                              spotDlBusy
                                ? 'Starting download...'
                                : spotDlLocked
                                ? 'Watch longer to unlock download'
                                : 'Download MP4'
                            }
                            className={`px-4 py-3 rounded-full border font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors ${
                              spotDlLocked || spotDlBusy
                                ? 'bg-[#242424] border-[#FFD000]/40 text-[#FFD000] opacity-85 cursor-not-allowed'
                                : 'bg-[#242424] hover:bg-[#2E2E2E] border-[#282828] text-white cursor-pointer'
                            }`}
                          >
                            {spotDlLocked ? (
                              <Lock className="w-4 h-4 text-[#FFD000]" />
                            ) : (
                              <Download className="w-4 h-4 text-[#1DB954]" />
                            )}
                            <span>
                              {spotDlBusy
                                ? 'Starting...'
                                : spotDlLocked
                                ? 'Watch to Unlock'
                                : spotlightVideo.isPremium
                                ? isAdmin
                                  ? 'Download MP4 (Admin Free)'
                                  : `Download MP4 (🪙 ${coinEconomy.videoDownloadChargeCoins})`
                                : 'Download MP4 (Free)'}
                            </span>
                          </button>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() => void toggleFavorite(spotlightVideo)}
                        aria-label={isSpotlightFav ? 'Remove from saved' : 'Save video'}
                        title={isSpotlightFav ? 'Saved' : 'Save'}
                        className={`p-3 rounded-full bg-[#242424] hover:bg-[#2E2E2E] border border-[#282828] cursor-pointer ${
                          isSpotlightFav ? 'text-[#1DB954]' : 'text-white hover:text-[#1ED760]'
                        }`}
                      >
                        <KamweflexSaveIcon saved={isSpotlightFav} className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div
                      onClick={() => {
                        if (isSpotlightPlaying) setVideoExpanded(true);
                        else playVideo(spotlightVideo);
                      }}
                      className="relative aspect-video rounded-2xl overflow-hidden border border-[#282828] bg-[#121212] shadow-2xl group cursor-pointer"
                    >
                      <ResilientImage
                        src={spotlightVideo.coverUrl || BRAND_LOGO_URL}
                        fallbackSrc={spotlightVideo.originalCoverUrl}
                        storagePath={spotlightVideo.coverStoragePath}
                        kind="video"
                        alt={spotlightVideo.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-16 h-16 rounded-full bg-[#1DB954] group-hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shadow-2xl group-hover:scale-110 transition-transform">
                          {isSpotlightPlaying ? (
                            <Pause className="w-7 h-7 fill-current" />
                          ) : (
                            <Play className="w-7 h-7 fill-current ml-0.5" />
                          )}
                        </div>
                      </div>
                      <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/75 border border-[#282828] text-[11px] font-bold text-white">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#1DB954]" />
                        <span>Kamweflex Verified HD Video</span>
                      </div>
                      <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/80 text-white text-xs font-mono-num font-bold">
                        {spotlightVideo.duration}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>
        )}

        {/* Categorized Video Sections (Displayed in Unfiltered Browse Mode) */}
        {!isFilteredView && approvedVideos.length > 0 && (
          <div className="space-y-7 sm:space-y-8">
            {renderVideoSectionCarousel(
              'Videos from Artists You Follow',
              <UserCheck className="w-4 h-4" />,
              followedArtistVideos,
              followedScrollRef,
              { badgeLabel: 'Following', showRank: false }
            )}

            {renderVideoSectionCarousel(
              'Recently Watched',
              <Clock className="w-4 h-4" />,
              recentlyWatchedVideos,
              recentScrollRef,
              { badgeLabel: 'Watched', showRank: false }
            )}

            {renderVideoSectionCarousel(
              'Trending Videos',
              <Flame className="w-4 h-4" />,
              trendingVideos,
              trendingScrollRef,
              {
                onSeeAll: () => jumpToAllVideos('trending'),
              }
            )}

            {renderVideoSectionCarousel(
              'New Videos',
              <Disc3 className="w-4 h-4" />,
              newVideos,
              newScrollRef,
              {
                badgeLabel: 'NEW',
                onSeeAll: () => jumpToAllVideos('newest'),
              }
            )}

            {renderVideoSectionCarousel(
              'Popular Music Videos',
              <TrendingUp className="w-4 h-4" />,
              popularVideos,
              popularScrollRef,
              {
                onSeeAll: () => jumpToAllVideos('most_downloaded'),
              }
            )}

            {renderVideoSectionCarousel(
              'Recommended Videos',
              <Film className="w-4 h-4" />,
              recommendedVideos,
              recommendedScrollRef,
              {
                badgeLabel: 'For You',
                onSeeAll: () => jumpToAllVideos(),
              }
            )}
          </div>
        )}

        {/* Complete Filterable Video Catalog */}
        <section ref={catalogSectionRef} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Video className="w-5 h-5 text-[#15803D] dark:text-[#1ED760]" />
              <h2 className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
                {selectedStyle === 'All' ? 'All Music Videos' : `${selectedStyle} Videos`}
              </h2>
              <span className="text-xs font-mono-num tabular-nums font-bold px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-600 dark:text-[#B3B3B3]">
                {visibleCatalogVideos.length}
              </span>
            </div>

            {isFilteredView && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStyle('All');
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-xs font-bold text-zinc-700 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-[#1ED760] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear Filters</span>
              </button>
            )}
          </div>

          {/* Sort Control */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-zinc-100 dark:bg-[#181818] border border-zinc-200/70 dark:border-[#282828]">
            <button
              type="button"
              onClick={() => setSortMode('trending')}
              className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                sortMode === 'trending'
                  ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] shadow-sm'
                  : 'text-zinc-600 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Trending</span>
            </button>
            <button
              type="button"
              onClick={() => setSortMode('most_downloaded')}
              className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                sortMode === 'most_downloaded'
                  ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] shadow-sm'
                  : 'text-zinc-600 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span className="truncate">Most Downloaded</span>
            </button>
            <button
              type="button"
              onClick={() => setSortMode('newest')}
              className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                sortMode === 'newest'
                  ? 'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] shadow-sm'
                  : 'text-zinc-600 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Newest</span>
            </button>
          </div>

          {/* Videos Grid / Empty State */}
          {visibleCatalogVideos.length === 0 ? (
            <div className="rounded-3xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-10 text-center space-y-3">
              <Video className="w-10 h-10 text-[#15803D] dark:text-[#1ED760] mx-auto" />
              <p className="font-bold text-zinc-900 dark:text-white">
                {allRealVideos.length === 0
                  ? 'No videos have been published yet.'
                  : 'No videos matched your current filter.'}
              </p>
              <p className="text-xs text-zinc-500 dark:text-[#7A7A7A] max-w-md mx-auto">
                {allRealVideos.length === 0
                  ? 'Real MP4 and WebM music videos uploaded by artists will appear here automatically.'
                  : 'Try selecting All Videos above, clearing your search, or uploading a new HD music video.'}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                {isFilteredView && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStyle('All');
                      setSearchQuery('');
                    }}
                    className="px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-xs font-bold text-zinc-800 dark:text-white cursor-pointer"
                  >
                    Show All Videos
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => (firebaseUser ? setShowUploadModal(true) : setShowAuthModal(true))}
                  style={{ backgroundColor: themeSettings.primaryAccent || '#1DB954' }}
                  className="px-4 py-2 rounded-full text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Video</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {visibleCatalogVideos.map((video, idx) => renderVideoCard(video, idx))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

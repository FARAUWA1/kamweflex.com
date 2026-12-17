import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crown,
  Disc3,
  Download,
  Eye,
  Flag,
  Flame,
  Headphones,
  HeartHandshake,
  LayoutGrid,
  ListMusic,
  ListPlus,
  Lock,
  Mic2,
  Music,
  Music2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Sliders,
  TrendingUp,
  Upload,
  Users,
  Video,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { ResilientImage } from './ResilientImage';
import { KamweflexSaveIcon } from './KamweflexSaveIcon';
import { filterActiveLiveBroadcasts } from '../utils/liveBroadcastFilter';
import { MUSIC_STYLES_LIST } from '../constants/seedData';
import { extractItemEpochMs, usePlatform } from '../context/PlatformContext';
import { ActivePageView, Track } from '../types';
import {
  compareByWebsiteRanking,
  compareTracksByRating,
  computePopulatedStyleSections,
  computeRankedArtists,
  getStyleIconForLabel,
  matchesMusicStyleSection,
  rankTracksForQuery,
  useDebouncedValue,
} from '../utils/searchAndStyles';
import {
  InfiniteMusicCarousel,
  InfiniteMusicCarouselHandle,
} from './InfiniteMusicCarousel';

const CAROUSEL_MAX_CARDS = 4;
const SECTION_LIST_MAX_TRACKS = 6;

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
        'bg-[#1DB954]/15 text-[#15803D] dark:text-[#1DB954] border border-[#1DB954]/35',
    };
  }
  if (key.includes('hit music') || key.includes('naija')) {
    return {
      Icon: Flame,
      medallionIdleClass:
        'bg-[#FFA42B]/15 text-orange-600 dark:text-[#FFD000] border border-[#FFA42B]/35',
    };
  }
  if (key.includes('afrobeat')) {
    return {
      Icon: Disc3,
      medallionIdleClass:
        'bg-[#1DB954]/15 text-[#15803D] dark:text-[#1DB954] border border-[#1DB954]/35',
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
        'bg-[#1ED760]/15 text-emerald-600 dark:text-[#1ED760] border border-[#1ED760]/35',
    };
  }
  if (key.includes('michika') || key.includes('traditional') || key.includes('highlife') || key.includes('folk')) {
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
      'bg-[#1DB954]/15 text-[#15803D] dark:text-[#1DB954] border border-[#1DB954]/35',
  };
}

interface HomeViewProps {
  isStylePage?: boolean;
  onOpenQuickModal?: (kind: 'playlists' | 'artists' | 'albums') => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  isStylePage = false,
  onOpenQuickModal,
}) => {
  const scrollRevealRootRef = useRef<HTMLDivElement>(null);

  const {
    tracks,
    users,
    selectedStyle,
    setSelectedStyle,
    searchQuery,
    setSearchQuery,
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    addToQueue,
    playQueueNext,
    recentlyPlayedIds,
    followingIds,
    currentVideo,
    isVideoPlaying,
    playVideo,
    toggleVideoPlayPause,
    downloadTrack,
    downloadingTrackIds,
    getPremiumDownloadUnlockStatus,
    favoriteIds,
    playlists,
    playPlaylist,
    openAlbum,
    toggleFavorite,
    flagTrack,
    setSelectedLyricsTrack,
    openArtistProfilePage,
    setShowUploadModal,
    setShowAuthModal,
    setActivePage,
    firebaseUser,
    isAdmin,
    themeSettings,
    liveBroadcasts,
    openLiveBroadcastPage,
    coinEconomy,
    pushToast,
    catalogLoading,
    catalogError,
    dataSyncError,
    dismissSyncNotice,
    retryFirestoreSync,
    hasMoreTracks,
    loadingMoreTracks,
    loadMoreTracks,
  } = usePlatform();

  const [styleSortBy, setStyleSortBy] = useState<'ranked' | 'newest' | 'downloads' | 'az'>('ranked');
  const [visibleStylePageCount, setVisibleStylePageCount] = useState<number>(24);
  const [homeSelectedGenre, setHomeSelectedGenre] = useState<string>(() => {
    if (typeof window === 'undefined') return 'All';
    try {
      return window.sessionStorage.getItem('kfx_home_selected_genre_v1') || 'All';
    } catch {
      return 'All';
    }
  });
  const carouselRefs = useRef<Record<string, InfiniteMusicCarouselHandle | null>>({});
  const genreNavScrollRef = useRef<HTMLDivElement | null>(null);
  const trendingScrollRef = useRef<HTMLDivElement | null>(null);
  const latestScrollRef = useRef<HTMLDivElement | null>(null);
  const continueScrollRef = useRef<HTMLDivElement | null>(null);
  const followingScrollRef = useRef<HTMLDivElement | null>(null);
  const liveScrollRef = useRef<HTMLDivElement | null>(null);
  const styleLoadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem('kfx_home_selected_genre_v1', homeSelectedGenre);
    } catch {
      // ignore storage quota errors
    }
  }, [homeSelectedGenre]);

  const scrollHorizontalRow = (rowKey: string, dir: -1 | 1) => {
    carouselRefs.current[rowKey]?.scrollStep(dir);
  };

  const scrollGenreNavBar = (dir: -1 | 1) => {
    const el = genreNavScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(200, Math.round(el.clientWidth * 0.65)), behavior: 'smooth' });
  };

  const scrollStrip = (el: HTMLDivElement | null, dir: -1 | 1) => {
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(220, Math.round(el.clientWidth * 0.72)), behavior: 'smooth' });
  };

  const openStylePage = (styleId: string) => {
    setSelectedStyle(styleId);
    setVisibleStylePageCount(24);
    setActivePage(ActivePageView.STYLE_PAGE);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const returnToAllHome = () => {
    setSelectedStyle('All');
    setActivePage(ActivePageView.HOME);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openArtistForTrack = (track: Track) => {
    const matched = users.find(
      (u) =>
        (track.uploaderId && u.uid === track.uploaderId) ||
        (u.stageName || u.displayName || '').trim().toLowerCase() ===
          (track.artistName || '').trim().toLowerCase()
    );
    if (matched) {
      openArtistProfilePage(matched);
      return;
    }
    openArtistProfilePage({
      artistName: track.artistName,
      uid: track.uploaderId,
      avatarUrl: track.coverUrl,
      genre: track.genre,
      verified: false,
    });
  };

  const handleShareTrack = async (track: Track) => {
    const shareUrl = `${window.location.origin}/?trackId=${encodeURIComponent(track.id)}`;
    const shareText =
      track.mediaType === 'video'
        ? `Watch & download "${track.title}" HD Music Video by ${track.artistName} on kamweflex.com!`
        : `Stream & download "${track.title}" by ${track.artistName} (320kbps) on kamweflex.com!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: track.title, text: shareText, url: shareUrl });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(`${shareText} ${shareUrl}`).catch(() => {});
    pushToast(`Copied share link for "${track.title}"!`, 'success');
  };

  // Debounced search query (220ms) for smooth real-time suggestions & relevance-ranked catalog filtering
  const debouncedQuery = useDebouncedValue(searchQuery, 220);
  const [homeSearchFocused, setHomeSearchFocused] = useState(false);
  const homeSearchContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleStylePageCount(24);
  }, [selectedStyle, debouncedQuery, styleSortBy]);

  useEffect(() => {
    const onDocDown = (ev: MouseEvent) => {
      if (
        homeSearchContainerRef.current &&
        !homeSearchContainerRef.current.contains(ev.target as Node)
      ) {
        setHomeSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  // Multi-signal relevance-ranked tracks & videos for debounced query
  const searchableCatalog = useMemo(() => {
    return rankTracksForQuery(tracks, debouncedQuery);
  }, [tracks, debouncedQuery]);

  // Ranked artist matches for active search query + top trending creators for Homepage Pulse
  const matchingSearchArtists = useMemo(() => {
    if (!debouncedQuery.trim()) return [];
    return computeRankedArtists(tracks, users, debouncedQuery).slice(0, 6);
  }, [tracks, users, debouncedQuery]);

  const trendingCreators = useMemo(() => {
    return computeRankedArtists(tracks, users, '').slice(0, 4);
  }, [tracks, users]);

  // All populated styles across the entire catalog (used for genre badges, real-time suggestions & dynamic style pages)
  const allPopulatedStyles = useMemo(() => computePopulatedStyleSections(tracks), [tracks]);

  const totalVisibleCatalogTracksCount = useMemo(
    () => tracks.filter((t) => t.status === 'approved' || t.status === 'suspended').length,
    [tracks]
  );

  // Genre navigation badges displayed in HomeView
  const homeGenreBadges = useMemo(() => {
    return [
      {
        id: 'All',
        label: 'All Genres',
        icon: '🎵',
        count: totalVisibleCatalogTracksCount,
      },
      ...allPopulatedStyles.map((sec) => ({
        id: sec.id,
        label: sec.label,
        icon: sec.icon,
        count: sec.items.length,
      })),
    ];
  }, [allPopulatedStyles, totalVisibleCatalogTracksCount]);

  // Reset inline genre selection to 'All' if the selected genre no longer exists in the catalog
  useEffect(() => {
    if (homeSelectedGenre === 'All') return;
    const stillExists = allPopulatedStyles.some(
      (sec) =>
        sec.id.toLowerCase() === homeSelectedGenre.toLowerCase() ||
        sec.label.toLowerCase() === homeSelectedGenre.toLowerCase()
    );
    if (!stillExists && allPopulatedStyles.length > 0) {
      setHomeSelectedGenre('All');
    }
  }, [allPopulatedStyles, homeSelectedGenre]);

  const activeHomeGenreMeta = useMemo(() => {
    if (homeSelectedGenre === 'All') {
      return { id: 'All', label: 'All Genres', icon: '🎵' };
    }
    const matched = allPopulatedStyles.find(
      (sec) =>
        sec.id.toLowerCase() === homeSelectedGenre.toLowerCase() ||
        sec.label.toLowerCase() === homeSelectedGenre.toLowerCase()
    );
    if (matched) return { id: matched.id, label: matched.label, icon: matched.icon };
    const builtIn = MUSIC_STYLES_LIST.find(
      (s) => s.id.toLowerCase() === homeSelectedGenre.toLowerCase()
    );
    if (builtIn) return builtIn;
    return {
      id: homeSelectedGenre,
      label: homeSelectedGenre,
      icon: getStyleIconForLabel(homeSelectedGenre),
    };
  }, [allPopulatedStyles, homeSelectedGenre]);

  const handleSelectHomeGenre = (genreId: string) => {
    setShowMoreFeaturedList(false);
    if (genreId === 'All') {
      setHomeSelectedGenre('All');
      return;
    }
    setHomeSelectedGenre((prev) =>
      prev.toLowerCase() === genreId.toLowerCase() ? 'All' : genreId
    );
  };

  // Search catalog filtered by active inline genre badge on HomeView
  const homeGenreFilteredSearchCatalog = useMemo(() => {
    if (isStylePage || homeSelectedGenre === 'All') {
      return searchableCatalog;
    }
    const normGenre = activeHomeGenreMeta.id.trim().toLowerCase();
    if (normGenre === 'hit music' || normGenre === 'naija hits') {
      return [...searchableCatalog].sort(compareByWebsiteRanking);
    }
    return searchableCatalog.filter((item) =>
      matchesMusicStyleSection(item, activeHomeGenreMeta.id, activeHomeGenreMeta.label)
    );
  }, [searchableCatalog, isStylePage, homeSelectedGenre, activeHomeGenreMeta]);

  const suggestedStylesForQuery = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return [];
    return allPopulatedStyles
      .filter((s) => s.label.toLowerCase().includes(q) || s.id.toLowerCase().includes(q))
      .slice(0, 4);
  }, [allPopulatedStyles, debouncedQuery]);

  const effectiveStyleForPage = useMemo(() => {
    if (isStylePage) {
      if (selectedStyle && selectedStyle !== 'All') return selectedStyle;
      return 'All';
    }
    return 'All';
  }, [isStylePage, selectedStyle]);

  const activeStyleMeta = useMemo(() => {
    if (effectiveStyleForPage === 'All') {
      return {
        id: 'All',
        label: 'Featured & All Music',
        icon: '🎵',
      };
    }
    const builtIn = MUSIC_STYLES_LIST.find(
      (s) => s.id.toLowerCase() === effectiveStyleForPage.toLowerCase()
    );
    if (builtIn) return builtIn;
    return {
      id: effectiveStyleForPage,
      label: effectiveStyleForPage,
      icon: getStyleIconForLabel(effectiveStyleForPage),
    };
  }, [effectiveStyleForPage]);

  const sortDedicatedStyleItems = useMemo(() => {
    return (items: Track[]): Track[] => {
      const copy = [...items];
      if (styleSortBy === 'newest') {
        return copy.sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a));
      }
      if (styleSortBy === 'downloads') {
        return copy.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
      }
      if (styleSortBy === 'az') {
        return copy.sort((a, b) => a.title.localeCompare(b.title));
      }
      return copy.sort(compareByWebsiteRanking);
    };
  }, [styleSortBy]);

  // Dynamic style sections:
  // - On Homepage (`!isStylePage`):
  //   - When `homeSelectedGenre === 'All'`: ONLY styles that actually have content (`items.length > 0`) are displayed.
  //   - When a genre badge is selected (`homeSelectedGenre !== 'All'`): filters displayed music lists strictly to that genre.
  // - On Dedicated Style / View All Page (`isStylePage`): renders all matching items in a responsive grid.
  const rankedStyleSections = useMemo(() => {
    const populatedFromSearch = computePopulatedStyleSections(searchableCatalog);

    if (!isStylePage) {
      if (homeSelectedGenre !== 'All') {
        const exactHomeGenre = populatedFromSearch.find(
          (sec) =>
            sec.id.toLowerCase() === homeSelectedGenre.toLowerCase() ||
            sec.label.toLowerCase() === homeSelectedGenre.toLowerCase()
        );
        if (exactHomeGenre) {
          return [exactHomeGenre];
        }
        const fallbackGenreTracks = homeGenreFilteredSearchCatalog
          .filter((t) => t.status === 'approved' || t.status === 'suspended')
          .sort(compareByWebsiteRanking);
        return fallbackGenreTracks.length > 0
          ? [
              {
                id: activeHomeGenreMeta.id,
                label: activeHomeGenreMeta.label,
                icon: activeHomeGenreMeta.icon,
                items: fallbackGenreTracks,
              },
            ]
          : [];
      }
      return populatedFromSearch.filter((sec) => sec.items.length > 0);
    }

    if (effectiveStyleForPage === 'All') {
      const allApprovedOrSearch = searchableCatalog.filter(
        (t) => t.status === 'approved' || t.status === 'suspended'
      );
      return [
        {
          id: 'All',
          label: 'Featured & All Music',
          icon: '🎵',
          items: sortDedicatedStyleItems(allApprovedOrSearch),
        },
      ];
    }

    const exactSection = populatedFromSearch.find(
      (sec) =>
        sec.id.toLowerCase() === effectiveStyleForPage.toLowerCase() ||
        sec.label.toLowerCase() === effectiveStyleForPage.toLowerCase()
    );
    if (exactSection) {
      return [
        {
          ...exactSection,
          items: sortDedicatedStyleItems(exactSection.items),
        },
      ];
    }

    const fallbackItems = sortDedicatedStyleItems(
      searchableCatalog.filter((item) =>
        matchesMusicStyleSection(item, effectiveStyleForPage, activeStyleMeta.label)
      )
    );

    return [
      {
        id: activeStyleMeta.id,
        label: activeStyleMeta.label,
        icon: activeStyleMeta.icon,
        items: fallbackItems,
      },
    ];
  }, [
    searchableCatalog,
    isStylePage,
    homeSelectedGenre,
    homeGenreFilteredSearchCatalog,
    activeHomeGenreMeta,
    effectiveStyleForPage,
    activeStyleMeta,
    sortDedicatedStyleItems,
  ]);

  // Filtered Video Section Showcase on Home (respects active genre badge selection)
  const visibleVideos = useMemo(() => {
    const vids = homeGenreFilteredSearchCatalog.filter((t) => t.mediaType === 'video');
    if (!debouncedQuery.trim()) {
      return [...vids].sort(compareByWebsiteRanking);
    }
    return vids;
  }, [homeGenreFilteredSearchCatalog, debouncedQuery]);

  const [showMoreFeaturedList, setShowMoreFeaturedList] = useState(false);

  // Dynamically ranked Featured Music based on actual ratings & ranking metrics in Firestore
  const orderedPulseReleases = useMemo(() => {
    const approvedAudio = tracks
      .filter((t) => t.status === 'approved' && (t.mediaType || 'audio') !== 'video')
      .sort(compareTracksByRating);
    if (approvedAudio.length > 0) return approvedAudio;
    return tracks.filter((t) => t.status === 'approved').sort(compareTracksByRating);
  }, [tracks]);

  // Selects up to 4 highest-rated tracks for the horizontal carousel and fills the vertical list underneath
  // with the next highest-rated eligible tracks, strictly excluding all tracks currently selected for the carousel.
  const splitMixedSectionItems = (items: Track[], maxHorizontal = CAROUSEL_MAX_CARDS) => {
    if (items.length === 0) {
      return { horizontalItems: [] as Track[], verticalItems: [] as Track[] };
    }
    // 1. Strict deduplication by unique track ID to guard against any duplicate catalog records
    const seenIds = new Set<string>();
    const uniqueItems: Track[] = [];
    for (const track of items) {
      if (track && track.id && !seenIds.has(track.id)) {
        seenIds.add(track.id);
        uniqueItems.push(track);
      }
    }

    // 2. Sort tracks by their actual rating, from highest to lowest
    const rankedItems = [...uniqueItems].sort(compareTracksByRating);

    // 3. Display the highest-rated eligible music tracks in the large Featured Music carousel
    const hCount = Math.min(maxHorizontal, rankedItems.length);
    const horizontalItems = rankedItems.slice(0, hCount);
    const carouselTrackIds = new Set(horizontalItems.map((t) => t.id));

    // 4. Fill the list below with the next highest-rated eligible tracks not already displayed in the carousel
    const verticalItems = rankedItems.filter((t) => !carouselTrackIds.has(t.id));

    return {
      horizontalItems,
      verticalItems,
    };
  };

  const featuredSectionSplit = useMemo(() => {
    return splitMixedSectionItems(orderedPulseReleases, CAROUSEL_MAX_CARDS);
  }, [orderedPulseReleases]);

  // Top 3 Swipeable Hero Tracks
  const heroTracks = useMemo(() => {
    const approved = tracks.filter(
      (t) => t.status === 'approved' && (t.mediaType || 'audio') !== 'video'
    );
    return [...approved].sort(compareByWebsiteRanking).slice(0, 3);
  }, [tracks]);

  // Canvas Music: approved audio releases that include an uploaded looping Canvas video.
  // Keep this separate from the standard music rows so Canvas releases are easy to discover.
  const canvasMusicTracks = useMemo(() => {
    return tracks
      .filter(
        (t) =>
          t.status === 'approved' &&
          (t.mediaType || 'audio') !== 'video' &&
          Boolean((t.canvasVideoUrl || '').trim())
      )
      .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a))
      .slice(0, 8);
  }, [tracks]);

  // Trending Now Horizontal Row (immediately below Hero — Screen 1)
  const trendingMusicTracks = useMemo(() => {
    const pool = homeGenreFilteredSearchCatalog.filter(
      (t) => t.status === 'approved' && (t.mediaType || 'audio') !== 'video'
    );
    return [...pool].sort(compareByWebsiteRanking).slice(0, 10);
  }, [homeGenreFilteredSearchCatalog]);

  // Curated "Made For You" Mix Cards backed by real catalog tracks
  const madeForYouCards = useMemo(() => {
    const approvedAudio = tracks
      .filter((t) => t.status === 'approved' && (t.mediaType || 'audio') !== 'video')
      .sort(compareByWebsiteRanking);
    if (approvedAudio.length === 0) return [];

    const specs = [
      {
        id: 'afrobeats',
        title: 'Afro Vibes',
        subtitle: 'For You',
        gradient: 'from-[#0D5A28] via-[#148A3D] to-[#1DB954]',
        matchFn: (g: string) => g.includes('afro') || g.includes('naija'),
      },
      {
        id: 'gospel',
        title: 'Gospel Hits',
        subtitle: 'For You',
        gradient: 'from-[#8A4100] via-[#C96B10] to-[#FFA42B]',
        matchFn: (g: string) => g.includes('gospel') || g.includes('worship'),
      },
      {
        id: 'amapiano',
        title: 'Amapiano Mix',
        subtitle: 'For You',
        gradient: 'from-[#0F3F36] via-[#127359] to-[#1ED760]',
        matchFn: (g: string) => g.includes('amapiano') || g.includes('party') || g.includes('dj'),
      },
    ];

    const built = specs
      .map((spec) => {
        const matching = approvedAudio.filter((t) =>
          spec.matchFn((t.genre || '').toLowerCase())
        );
        if (matching.length === 0) return null;
        return {
          ...spec,
          coverUrl: matching[0].coverUrl,
          topTrack: matching[0],
          count: matching.length,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (built.length > 0) return built;
    return [
      {
        id: 'All',
        title: 'Kamweflex Mix',
        subtitle: 'For You',
        gradient: 'from-[#0D5A28] via-[#148A3D] to-[#1DB954]',
        coverUrl: approvedAudio[0].coverUrl,
        topTrack: approvedAudio[0],
        count: approvedAudio.length,
      },
    ];
  }, [tracks]);

  // Latest Releases (newest approved uploads)
  const latestReleaseTracks = useMemo(() => {
    const approved = tracks.filter(
      (t) => t.status === 'approved' && (t.mediaType || 'audio') !== 'video'
    );
    return [...approved]
      .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a))
      .slice(0, 10);
  }, [tracks]);

  // Active Live Broadcasters (strictly active + fresh heartbeat only, sorted by viewer count)
  const activeLiveBroadcasts = useMemo(() => {
    return filterActiveLiveBroadcasts(liveBroadcasts).sort(
      (a, b) => (b.viewerCount || 0) - (a.viewerCount || 0)
    );
  }, [liveBroadcasts]);

  // Recently Played / Continue Listening (strictly mapped to real approved catalog tracks)
  const recentlyPlayedTracks = useMemo(() => {
    if (!recentlyPlayedIds || recentlyPlayedIds.length === 0) return [];
    const byId = new Map(tracks.map((t) => [t.id, t]));
    const resolved: Track[] = [];
    for (const id of recentlyPlayedIds) {
      const tr = byId.get(id);
      if (tr && tr.status === 'approved' && (tr.mediaType || 'audio') !== 'video') {
        resolved.push(tr);
      }
      if (resolved.length >= 8) break;
    }
    return resolved;
  }, [recentlyPlayedIds, tracks]);

  // Releases from Artists the Signed-In User Follows
  const followingReleaseTracks = useMemo(() => {
    if (!firebaseUser || followingIds.size === 0) return [];
    return tracks
      .filter(
        (t) =>
          t.status === 'approved' &&
          (t.mediaType || 'audio') !== 'video' &&
          Boolean(t.uploaderId) &&
          followingIds.has(t.uploaderId)
      )
      .sort((a, b) => extractItemEpochMs(b) - extractItemEpochMs(a))
      .slice(0, 10);
  }, [firebaseUser, followingIds, tracks]);

  // Real Albums / Artist Collections grouped from catalog
  const homeAlbumCollections = useMemo(() => {
    const audio = tracks
      .filter((t) => t.status === 'approved' && (t.mediaType || 'audio') !== 'video')
      .sort(compareByWebsiteRanking);
    const tagged = new Map<
      string,
      { key: string; title: string; subtitle: string; coverUrl: string; trackCount: number; firstTrack: Track }
    >();
    for (const tr of audio) {
      const alb = (tr.album || '').trim();
      if (!alb) continue;
      const k = `${alb.toLowerCase()}::${tr.artistName.toLowerCase()}`;
      const cur = tagged.get(k);
      if (cur) {
        cur.trackCount += 1;
      } else {
        tagged.set(k, {
          key: k,
          title: alb,
          subtitle: tr.artistName,
          coverUrl: tr.coverUrl || '',
          trackCount: 1,
          firstTrack: tr,
        });
      }
    }
    if (tagged.size > 0) {
      return Array.from(tagged.values()).slice(0, 6);
    }
    const artistCollections = new Map<
      string,
      { key: string; title: string; subtitle: string; coverUrl: string; trackCount: number; firstTrack: Track }
    >();
    for (const tr of audio) {
      const k = tr.artistName.trim().toLowerCase();
      if (!k) continue;
      const cur = artistCollections.get(k);
      if (cur) {
        cur.trackCount += 1;
      } else {
        artistCollections.set(k, {
          key: k,
          title: `${tr.artistName} Mix`,
          subtitle: tr.genre || 'Singles Collection',
          coverUrl: tr.coverUrl || '',
          trackCount: 1,
          firstTrack: tr,
        });
      }
    }
    return Array.from(artistCollections.values()).slice(0, 6);
  }, [tracks]);

  const [heroIndex, setHeroIndex] = useState(0);
  const [heroAutoplayTick, setHeroAutoplayTick] = useState(0);
  const heroTouchStart = useRef<{ x: number; y: number } | null>(null);
  const heroPointerStart = useRef<{ x: number; y: number } | null>(null);

  const safeHeroIndex = heroTracks.length > 0 ? heroIndex % heroTracks.length : 0;
  const heroTrack = heroTracks[safeHeroIndex] || null;

  const stepHeroSlide = (dir: -1 | 1) => {
    if (heroTracks.length <= 1) return;
    setHeroIndex((prev) => (prev + dir + heroTracks.length) % heroTracks.length);
    setHeroAutoplayTick((t) => t + 1);
  };

  const handleSelectHeroIndex = (idx: number) => {
    setHeroIndex(idx);
    setHeroAutoplayTick((t) => t + 1);
  };

  // Automatic hero carousel rotation every 10 seconds, cleanly resetting on manual navigation
  useEffect(() => {
    if (heroTracks.length <= 1) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroTracks.length);
    }, 10000);
    return () => clearInterval(timer);
  }, [heroTracks.length, heroAutoplayTick]);

  // Reveal homepage sections as they enter the viewport while scrolling.
  useEffect(() => {
    const root = scrollRevealRootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const sections = Array.from(root.querySelectorAll<HTMLElement>('section'));
    if (sections.length === 0) return;

    sections.forEach((section) => section.classList.add('kfx-scroll-reveal'));
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('kfx-scroll-reveal-visible');
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px 140px 0px', threshold: 0.04 }
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [isStylePage, tracks.length, selectedStyle, debouncedQuery]);

  // Smoothly auto-expand long vertical music grids on Dedicated Genre / View All pages as user scrolls down
  useEffect(() => {
    if (!isStylePage || typeof IntersectionObserver === 'undefined') return;
    const sentinel = styleLoadMoreSentinelRef.current;
    if (!sentinel) return;
    const totalInActiveStyle = rankedStyleSections[0]?.items.length || 0;
    if (visibleStylePageCount >= totalInActiveStyle) return;

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleStylePageCount((prev) => Math.min(totalInActiveStyle, prev + 24));
        }
      },
      { rootMargin: '320px 0px' }
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [isStylePage, rankedStyleSections, visibleStylePageCount]);

  const handleShuffleVibe = () => {
    const approved = tracks.filter((t) => t.status === 'approved');
    if (approved.length === 0) return;
    const pool =
      approved.length > 1 && currentTrack
        ? approved.filter((t) => t.id !== currentTrack.id)
        : approved;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick.mediaType === 'video') {
      playVideo(pick);
    } else {
      playTrack(pick);
    }
    pushToast(`Shuffling vibe: "${pick.title}" by ${pick.artistName}`, 'info');
  };

  const isHeroPlaying = Boolean(heroTrack && currentTrack?.id === heroTrack.id && isPlaying);
  const totalVisibleInStyleSections = rankedStyleSections.reduce(
    (sum, sec) => sum + sec.items.length,
    0
  );

  const renderTrackCard = (track: Track, rankIdx: number, extraClassName = '') => {
    const isVid = track.mediaType === 'video';
    const activePlaying = isVid
      ? currentVideo?.id === track.id && isVideoPlaying
      : currentTrack?.id === track.id && isPlaying;
    const isFav = favoriteIds.has(track.id);
    const isSuspended = track.status === 'suspended';
    const dlCharge = isVid
      ? coinEconomy.videoDownloadChargeCoins
      : coinEconomy.downloadChargeCoins;
    const dlUnlock = getPremiumDownloadUnlockStatus(track);
    const dlLocked = Boolean(track.isPremium && dlUnlock.requiresUnlock && !dlUnlock.unlocked);
    const dlBusy = Boolean(downloadingTrackIds[track.id]);
    const displayRank =
      typeof track.rank === 'number' && track.rank > 0 ? track.rank : rankIdx + 1;

    return (
      <article
        key={track.id}
        draggable={false}
        onClick={() => setSelectedLyricsTrack(track)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedLyricsTrack(track);
          }
        }}
        className={`${themeSettings.cardCornerRadius} ${extraClassName} min-w-0 max-w-full overflow-hidden bg-white dark:bg-[#181818] border border-zinc-200/90 dark:border-[#282828] p-2.5 sm:p-3 flex flex-col justify-between shadow-sm hover:border-[#1DB954]/65 transition-colors cursor-pointer`}
      >
        <div className="min-w-0 w-full">
          <div className="relative aspect-square rounded-2xl overflow-hidden bg-[#121212] mb-2.5">
            <ResilientImage
              src={track.originalCoverUrl || track.coverUrl}
              fallbackSrc={track.coverUrl}
              storagePath={track.coverStoragePath}
              kind={isVid ? 'video' : 'cover'}
              alt={track.title}
              draggable={false}
              className="w-full h-full object-cover"
            />

          </div>

          <h3 className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-white truncate hover:text-[#15803D] dark:hover:text-[#1DB954]">
            {track.title}
          </h3>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openArtistForTrack(track);
            }}
            className="text-[11px] sm:text-xs text-zinc-600 dark:text-[#B3B3B3] hover:text-[#15803D] dark:hover:text-[#1DB954] truncate mt-0.5 text-left max-w-full cursor-pointer"
          >
            <span className="font-semibold text-zinc-800 dark:text-zinc-200 hover:underline">
              {track.artistName}
            </span>
            {track.featuring ? ` ft. ${track.featuring}` : ''}
          </button>

          <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-mono-num min-w-0">
            <div className="flex items-center gap-2 min-w-0 overflow-hidden">
              <span className="inline-flex items-center gap-0.5 text-[#15803D] dark:text-[#1DB954] font-semibold truncate">
                <Headphones className="w-3 h-3 shrink-0" />
                {formatCompactCount(track.streams)}
              </span>
              <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-[#1ED760] font-semibold truncate">
                <Download className="w-3 h-3 shrink-0" />
                {formatCompactCount(track.downloads)}
              </span>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              {!isVid && !isSuspended && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    addToQueue(track);
                  }}
                  title="Add to Queue"
                  aria-label={`Add ${track.title} to queue`}
                  className="p-1 text-zinc-400 hover:text-[#1DB954] cursor-pointer"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleShareTrack(track);
                }}
                title="Share Release"
                className="p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-white cursor-pointer"
              >
                <Share2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void flagTrack(track);
                }}
                title="Report Release"
                className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
              >
                <Flag className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-1.5 sm:gap-2 min-w-0 w-full">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isVid) {
                if (activePlaying) toggleVideoPlayPause();
                else playVideo(track);
              } else {
                if (activePlaying) togglePlayPause();
                else playTrack(track);
              }
            }}
            aria-label={activePlaying ? 'Pause' : 'Play'}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              activePlaying
                ? 'bg-[#1DB954] text-[#050505] shadow-sm shadow-[#1DB954]/30'
                : 'bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] text-zinc-900 dark:text-white'
            }`}
          >
            {activePlaying ? (
              <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            disabled={isSuspended || dlLocked || dlBusy}
            onClick={(e) => {
              e.stopPropagation();
              void downloadTrack(track);
            }}
            style={
              !isSuspended && !dlLocked
                ? { backgroundColor: themeSettings.primaryAccent || '#1DB954' }
                : undefined
            }
            title={
              isSuspended
                ? 'Suspended'
                : dlLocked
                ? 'Listen longer to unlock download'
                : track.isPremium && !isAdmin
                ? `Download (${dlCharge} KM Coins)`
                : 'Download'
            }
            className={`flex-1 min-w-0 max-w-full overflow-hidden py-2 px-1.5 sm:px-2.5 rounded-full font-extrabold text-[10px] sm:text-xs flex items-center justify-center gap-1 transition-opacity ${
              isSuspended
                ? 'bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 cursor-not-allowed'
                : dlLocked
                ? 'bg-zinc-200 dark:bg-[#242424] border border-zinc-300 dark:border-[#383838] text-zinc-600 dark:text-zinc-300 cursor-not-allowed opacity-85'
                : dlBusy
                ? 'text-[#050505] opacity-70 cursor-wait'
                : 'text-[#050505] hover:opacity-90 cursor-pointer'
            }`}
          >
            {dlLocked ? (
              <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-[#FFD000]" />
            ) : (
              <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            )}
            {isSuspended ? (
              <span className="truncate">Suspended</span>
            ) : dlLocked ? (
              <>
                <span className="sm:hidden truncate">Preview</span>
                <span className="hidden sm:inline truncate">
                  Preview First
                </span>
              </>
            ) : dlBusy ? (
              <span className="truncate">Starting...</span>
            ) : track.isPremium ? (
              isAdmin ? (
                <span className="truncate">Free DL</span>
              ) : (
                <>
                  <span className="sm:hidden truncate">DL · 🪙{dlCharge}</span>
                  <span className="hidden sm:inline truncate">Download (🪙 {dlCharge})</span>
                </>
              )
            ) : (
              <span className="truncate">Download</span>
            )}
          </button>
        </div>
      </article>
    );
  };

  const renderDedicatedGrid = (items: Track[]) => (
    <div className="grid grid-cols-2 max-[320px]:grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
      {items.map((track, idx) => renderTrackCard(track, idx))}
    </div>
  );

  const renderInfiniteCarouselRow = (
    rowKey: string,
    items: Track[],
    label: string,
    featuredSizing = false,
    speedPxPerSec = 34
  ) => (
    <InfiniteMusicCarousel
      ref={(handle) => {
        carouselRefs.current[rowKey] = handle;
      }}
      carouselId={rowKey}
      items={items}
      renderCard={renderTrackCard}
      autoScroll
      speedPxPerSec={speedPxPerSec}
      featuredSizing={featuredSizing}
      ariaLabel={label}
    />
  );

  const genreSectionContainerClass = `${themeSettings.cardCornerRadius} p-4 sm:p-5 lg:p-6 bg-white/95 dark:bg-[#181818] border border-zinc-200/90 dark:border-[#282828] shadow-sm space-y-4 sm:space-y-5 min-w-0 max-w-full overflow-hidden`;

  const renderCompactVerticalList = (items: Track[], listHeading = 'More Top Rated Tracks') => (
    <div
      className={`${themeSettings.cardCornerRadius} p-4 sm:p-5 md:p-6 bg-zinc-50/95 dark:bg-[#121212] border border-zinc-200/90 dark:border-[#282828] shadow-xs space-y-3.5 sm:space-y-4`}
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 sm:pb-3 border-b border-zinc-200/80 dark:border-[#282828]">
        <span className="text-xs sm:text-sm font-extrabold tracking-tight text-zinc-800 dark:text-zinc-200 truncate">
          {listHeading}
        </span>
        <span className="text-[11px] font-mono-num tabular-nums font-semibold text-zinc-500 dark:text-[#B3B3B3] shrink-0">
          {items.length} {items.length === 1 ? 'track' : 'tracks'}
        </span>
      </div>

      <div className="space-y-3 sm:space-y-3.5">
        {items.map((track, idx) => {
          const isVid = track.mediaType === 'video';
          const activePlaying = isVid
            ? currentVideo?.id === track.id && isVideoPlaying
            : currentTrack?.id === track.id && isPlaying;
          const isFav = favoriteIds.has(track.id);
          const isSuspended = track.status === 'suspended';
          const isRecentUpload = !track.id.startsWith('seed-');
          const dlCharge = isVid
            ? coinEconomy.videoDownloadChargeCoins
            : coinEconomy.downloadChargeCoins;
          const dlUnlock = getPremiumDownloadUnlockStatus(track);
          const dlLocked = Boolean(track.isPremium && dlUnlock.requiresUnlock && !dlUnlock.unlocked);
          const dlBusy = Boolean(downloadingTrackIds[track.id]);
          const listNumber = String(idx + 1).padStart(2, '0');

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
              className="rounded-2xl p-3 sm:p-4 bg-white dark:bg-[#181818] border border-zinc-200/85 dark:border-[#282828] hover:border-[#1DB954]/60 dark:hover:border-[#1DB954]/55 hover:bg-emerald-50/30 dark:hover:bg-[#242424] flex items-center justify-between gap-3.5 sm:gap-4 shadow-2xs transition-all cursor-pointer"
            >
              <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                <span className="hidden sm:inline-block w-5 text-center text-xs font-mono-num tabular-nums font-extrabold text-zinc-400 dark:text-[#B3B3B3] shrink-0">
                  {listNumber}
                </span>

                <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden bg-[#121212] shrink-0 border border-zinc-200/75 dark:border-[#282828] shadow-xs">
                  <ResilientImage
                    src={track.originalCoverUrl || track.coverUrl}
                    fallbackSrc={track.coverUrl}
                    storagePath={track.coverStoragePath}
                    kind={isVid ? 'video' : 'cover'}
                    alt={track.title}
                    draggable={false}
                    className="w-full h-full object-cover"
                  />

                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <h4 className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-white truncate hover:text-[#15803D] dark:hover:text-[#1DB954]">
                      {track.title}
                    </h4>
                    {isRecentUpload && !isSuspended && (
                      <span className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-600 dark:text-[#1DB954] shrink-0">
                        · New
                      </span>
                    )}
                    {track.isPremium && !isSuspended && (
                      <span className="text-[10px] font-extrabold uppercase tracking-wide text-amber-600 dark:text-[#FFD000] shrink-0">
                        · Premium
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] sm:text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                      {track.artistName}
                    </span>
                    {track.featuring ? ` ft. ${track.featuring}` : ''}
                    <span aria-hidden="true"> · </span>
                    <span>{track.genre}</span>
                  </p>

                  <div className="flex items-center gap-3 text-[10px] sm:text-[11px] font-mono-num tabular-nums text-zinc-500 dark:text-[#B3B3B3]">
                    <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-[#1DB954] font-semibold">
                      <Headphones className="w-3 h-3 shrink-0" />
                      {formatCompactCount(track.streams)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-[#1ED760] font-semibold">
                      <Download className="w-3 h-3 shrink-0" />
                      {formatCompactCount(track.downloads)}
                    </span>
                    {track.duration && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{track.duration}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 pl-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isVid) {
                      if (activePlaying) toggleVideoPlayPause();
                      else playVideo(track);
                    } else {
                      if (activePlaying) togglePlayPause();
                      else playTrack(track);
                    }
                  }}
                  aria-label={activePlaying ? 'Pause' : 'Play'}
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    activePlaying
                      ? 'bg-[#1DB954] text-[#050505] shadow-xs shadow-[#1DB954]/30'
                      : 'bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] text-zinc-900 dark:text-white'
                  }`}
                >
                  {activePlaying ? (
                    <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={isSuspended || dlLocked || dlBusy}
                  onClick={(e) => {
                    e.stopPropagation();
                    void downloadTrack(track);
                  }}
                  style={
                    !isSuspended && !dlLocked
                      ? { backgroundColor: themeSettings.primaryAccent || '#1DB954' }
                      : undefined
                  }
                  title={
                    dlLocked
                      ? 'Listen longer to unlock download'
                      : track.isPremium && !isAdmin
                      ? `Download (${dlCharge} KFX)`
                      : 'Download'
                  }
                  className={`h-9 sm:h-10 px-3 sm:px-4 rounded-full font-extrabold text-[11px] sm:text-xs inline-flex items-center justify-center gap-1.5 transition-opacity ${
                    isSuspended
                      ? 'bg-red-100 dark:bg-red-950/50 text-red-600 dark:text-red-400 cursor-not-allowed'
                      : dlLocked
                      ? 'bg-zinc-200 dark:bg-[#242424] border border-zinc-300 dark:border-[#383838] text-zinc-600 dark:text-zinc-300 cursor-not-allowed opacity-85'
                      : dlBusy
                      ? 'text-[#050505] opacity-70 cursor-wait'
                      : 'text-[#050505] hover:opacity-90 cursor-pointer'
                  }`}
                >
                  {dlLocked ? (
                    <Lock className="w-3.5 h-3.5 shrink-0 text-[#FFD000]" />
                  ) : (
                    <Download className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="hidden sm:inline">
                    {isSuspended
                      ? 'Suspended'
                      : dlLocked
                      ? 'Preview First'
                      : dlBusy
                      ? 'Starting...'
                      : track.isPremium && !isAdmin
                      ? `DL · 🪙${dlCharge}`
                      : 'Download'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void toggleFavorite(track);
                  }}
                  aria-label={isFav ? 'Remove from saved' : 'Save track'}
                  title={isFav ? 'Saved' : 'Save'}
                  className={`hidden xs:flex sm:flex w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] items-center justify-center cursor-pointer ${
                    isFav ? 'text-[#1DB954]' : 'text-zinc-600 dark:text-zinc-300 hover:text-[#1DB954]'
                  }`}
                >
                  <KamweflexSaveIcon saved={isFav} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>

                {!isVid && !isSuspended && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      playQueueNext(track);
                    }}
                    title="Play Next in Queue"
                    aria-label={`Play ${track.title} next`}
                    className="hidden sm:flex w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] text-zinc-600 dark:text-zinc-300 hover:text-[#1DB954] items-center justify-center cursor-pointer"
                  >
                    <ListPlus className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleShareTrack(track);
                  }}
                  aria-label="Share"
                  className="hidden md:flex w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] text-zinc-500 hover:text-zinc-900 dark:hover:text-white items-center justify-center cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div ref={scrollRevealRootRef} className="min-w-0">
      {/* 1. HORIZONTAL MUSIC GENRE FILTER BAR (Above Latest New Releases — Sticky on md+ desktop, natural scroll on mobile) */}
      {homeGenreBadges.length > 1 && (
        <div
          role="region"
          aria-label="Music Genre Filter Bar"
          className="md:sticky md:top-[var(--kfx-header-h,64px)] z-30 w-full bg-white/95 dark:bg-[#121212]/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-[#282828]"
        >
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollGenreNavBar(-1)}
              aria-label="Scroll genres left"
              className="hidden sm:flex w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#181818] hover:bg-zinc-200 dark:hover:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-200 items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div
              ref={genreNavScrollRef}
              role="group"
              aria-label="Filter music by genre"
              className="flex-1 flex items-center gap-1.5 sm:gap-2 kfx-carousel-scroll py-0.5"
            >
              {homeGenreBadges.map((badge) => {
                const isSelected = isStylePage
                  ? badge.id === 'All'
                    ? effectiveStyleForPage === 'All'
                    : effectiveStyleForPage.toLowerCase() === badge.id.toLowerCase()
                  : badge.id === 'All'
                  ? homeSelectedGenre === 'All'
                  : homeSelectedGenre.toLowerCase() === badge.id.toLowerCase();
                const { Icon, medallionIdleClass } = getGenreBadgeVisualSpec(badge.id, badge.label);

                return (
                  <button
                    key={`sticky_genre_${badge.id}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      if (isStylePage) {
                        if (badge.id === 'All') {
                          openStylePage('All');
                        } else {
                          openStylePage(badge.id);
                        }
                      } else {
                        handleSelectHomeGenre(badge.id);
                      }
                    }}
                    className={`min-h-[38px] pl-1.5 pr-3 py-1 rounded-full border inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1DB954] ${
                      isSelected
                        ? 'bg-[#1DB954] hover:bg-[#1ED760] border-[#1DB954] text-[#050505] shadow-sm shadow-[#1DB954]/20'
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

            {!isStylePage && homeSelectedGenre !== 'All' && (
              <button
                type="button"
                onClick={() => handleSelectHomeGenre('All')}
                className="min-h-[36px] px-2.5 py-1 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/35 text-[11px] font-extrabold text-[#15803D] dark:text-[#1DB954] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => scrollGenreNavBar(1)}
              aria-label="Scroll genres right"
              className="hidden sm:flex w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#181818] hover:bg-zinc-200 dark:hover:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-200 items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 2. LATEST NEW RELEASES (Immediately Below Genre Bar — Sorted Strictly Newest to Oldest) */}
      {!isStylePage && !debouncedQuery.trim() && (
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-2 space-y-4">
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

          {catalogLoading && latestReleaseTracks.length === 0 ? (
            <section aria-label="Loading latest new releases" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="h-6 sm:h-7 w-44 rounded-lg bg-zinc-200 dark:bg-[#242424] animate-pulse" />
                <div className="h-5 w-16 rounded-lg bg-zinc-200 dark:bg-[#242424] animate-pulse" />
              </div>
              <div className="flex gap-3 sm:gap-4 overflow-hidden pb-1">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={`latest_skel_${idx}`}
                    className={`w-[44%] min-[460px]:w-[36%] sm:w-[30%] md:w-[23.5%] shrink-0 ${themeSettings.cardCornerRadius} bg-white dark:bg-[#181818] border border-zinc-200/90 dark:border-[#282828] p-2.5 space-y-2 animate-pulse`}
                  >
                    <div className="aspect-square rounded-2xl bg-zinc-200 dark:bg-[#242424]" />
                    <div className="h-3.5 w-3/4 rounded bg-zinc-200 dark:bg-[#242424]" />
                    <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-[#242424]" />
                  </div>
                ))}
              </div>
            </section>
          ) : latestReleaseTracks.length > 0 ? (
            <section id="kfx-latest-section" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Disc3 className="w-5 h-5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
                  <h2 className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight truncate">
                    Latest New Releases
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="hidden sm:inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => scrollStrip(latestScrollRef.current, -1)}
                      aria-label="Scroll Latest New Releases left"
                      className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#181818] hover:bg-zinc-200 dark:hover:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollStrip(latestScrollRef.current, 1)}
                      aria-label="Scroll Latest New Releases right"
                      className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#181818] hover:bg-zinc-200 dark:hover:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStyleSortBy('newest');
                      openStylePage('All');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold text-[#15803D] dark:text-[#1DB954] hover:bg-[#1DB954]/10 transition-colors cursor-pointer"
                  >
                    <span>See All</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                ref={latestScrollRef}
                role="region"
                aria-label="Latest New Releases Carousel"
                className="flex gap-3 sm:gap-4 kfx-carousel-scroll pb-1"
              >
                {latestReleaseTracks.map((tr) => {
                  const activePlaying = currentTrack?.id === tr.id && isPlaying;
                  const isFav = favoriteIds.has(tr.id);
                  return (
                    <article
                      key={`latest_${tr.id}`}
                      onClick={() => setSelectedLyricsTrack(tr)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedLyricsTrack(tr);
                        }
                      }}
                      className={`w-[44%] min-[460px]:w-[36%] sm:w-[30%] md:w-[23.5%] shrink-0 ${themeSettings.cardCornerRadius} bg-white dark:bg-[#181818] border border-zinc-200/90 dark:border-[#282828] p-2.5 flex flex-col justify-between shadow-sm hover:border-[#1DB954]/65 transition-colors cursor-pointer`}
                    >
                      <div className="min-w-0">
                        <div className="relative aspect-square rounded-2xl overflow-hidden bg-[#121212] mb-2">
                          <ResilientImage
                            src={tr.originalCoverUrl || tr.coverUrl}
                            fallbackSrc={tr.coverUrl}
                            storagePath={tr.coverStoragePath}
                            kind="cover"
                            alt={tr.title}
                            draggable={false}
                            className="w-full h-full object-cover"
                          />

                        </div>
                        <h3 className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-white truncate">
                          {tr.title}
                        </h3>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openArtistForTrack(tr);
                          }}
                          className="text-[11px] sm:text-xs text-zinc-500 dark:text-[#B3B3B3] hover:text-[#15803D] dark:hover:text-[#1DB954] hover:underline truncate text-left max-w-full cursor-pointer"
                        >
                          {tr.artistName}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
      )}

      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-7 sm:space-y-8 min-w-0">
      {(isStylePage || Boolean(debouncedQuery.trim())) && (catalogError || dataSyncError) && (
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

      {/* DEDICATED GENRE / VIEW ALL PAGE HEADER */}
      {isStylePage && (
        <section
          className={`${themeSettings.cardCornerRadius} border border-[#282828] bg-gradient-to-br from-[#181818] via-[#122218] to-[#121212] text-white p-5 sm:p-7 shadow-lg space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={returnToAllHome}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-extrabold text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#1DB954]" />
              <span>Back to Home</span>
            </button>

            <button
              type="button"
              onClick={() => (firebaseUser ? setShowUploadModal(true) : setShowAuthModal(true))}
              style={{ backgroundColor: themeSettings.primaryAccent || '#1DB954' }}
              className={`px-3.5 py-2 ${themeSettings.buttonCornerRadius} text-[#050505] font-extrabold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>
                {effectiveStyleForPage === 'All'
                  ? 'Upload Music'
                  : `Upload to ${activeStyleMeta.label}`}
              </span>
            </button>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1DB954]">
                {effectiveStyleForPage === 'All'
                  ? 'Kamweflex Full Music Catalog'
                  : 'Kamweflex Dedicated Genre Catalog'}
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white flex items-center gap-2.5">
                <span>{activeStyleMeta.icon}</span>
                <span>{activeStyleMeta.label}</span>
              </h1>
              <p className="text-xs sm:text-sm text-[#B3B3B3]">
                {totalVisibleInStyleSections} song
                {totalVisibleInStyleSections === 1 ? '' : 's'} available in{' '}
                {activeStyleMeta.label}.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-[#1DB954] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleStylePageCount(24);
                  }}
                  placeholder={`Search in ${activeStyleMeta.label}...`}
                  className="w-full pl-9 pr-8 py-2 rounded-xl bg-black/55 border border-[#282828] text-xs text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#1DB954]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear genre search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={styleSortBy}
                onChange={(e) => {
                  setStyleSortBy(e.target.value as 'ranked' | 'newest' | 'downloads' | 'az');
                  setVisibleStylePageCount(24);
                }}
                aria-label="Sort songs"
                className="px-3 py-2 rounded-xl bg-black/55 border border-[#282828] text-xs font-bold text-white focus:outline-none focus:border-[#1DB954] cursor-pointer"
              >
                <option value="ranked">Sort: Top Ranked</option>
                <option value="newest">Sort: Newest Uploads</option>
                <option value="downloads">Sort: Most Downloaded</option>
                <option value="az">Sort: Title (A–Z)</option>
              </select>
            </div>
          </div>
        </section>
      )}

      {/* 3. FEATURED MUSIC CARD RIGHT ABOVE TRENDING (Full-Bleed Cover Art Background + Contrast Overlay) */}
      {!isStylePage && catalogLoading && heroTracks.length === 0 && (
        <section
          aria-label="Loading featured spotlight"
          className={`hero-banner relative overflow-hidden ${themeSettings.cardCornerRadius} border border-zinc-200 dark:border-[#282828] bg-zinc-100 dark:bg-[#181818] px-4 sm:px-7 py-5 sm:py-7 shadow-2xl animate-pulse`}
        >
          <div className="grid grid-cols-12 gap-3 sm:gap-6 items-center">
            <div className="col-span-7 space-y-3">
              <div className="space-y-2">
                <div className="h-7 sm:h-10 w-36 sm:w-56 rounded-xl bg-zinc-200 dark:bg-[#242424]" />
                <div className="h-7 sm:h-10 w-44 sm:w-64 rounded-xl bg-zinc-200 dark:bg-[#242424]" />
                <div className="h-7 sm:h-10 w-40 sm:w-52 rounded-xl bg-emerald-200/60 dark:bg-[#1DB954]/20" />
              </div>
              <div className="h-4 w-40 sm:w-48 rounded-lg bg-zinc-200 dark:bg-[#242424]" />
              <div className="flex items-center gap-2 pt-1">
                <div className="h-10 sm:h-11 w-28 sm:w-36 rounded-full bg-emerald-200/70 dark:bg-[#1DB954]/25" />
                <div className="hidden sm:block h-10 w-28 rounded-full bg-zinc-200 dark:bg-[#242424]" />
              </div>
              <div className="h-3.5 w-44 rounded bg-zinc-200 dark:bg-[#242424]" />
            </div>
            <div className="col-span-5 flex items-center justify-end">
              <div className="w-full max-w-[155px] sm:max-w-[230px] lg:max-w-[260px] aspect-square rounded-2xl sm:rounded-3xl bg-zinc-200 dark:bg-[#242424] border border-zinc-300/60 dark:border-[#282828]" />
            </div>
          </div>
        </section>
      )}

      {!isStylePage && heroTracks.length > 0 && (
        <section
          onTouchStart={(e) => {
            heroTouchStart.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
            };
          }}
          onTouchEnd={(e) => {
            if (!heroTouchStart.current) return;
            const dx = e.changedTouches[0].clientX - heroTouchStart.current.x;
            const dy = e.changedTouches[0].clientY - heroTouchStart.current.y;
            if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) {
              stepHeroSlide(dx < 0 ? 1 : -1);
            }
            heroTouchStart.current = null;
          }}
          onTouchCancel={() => {
            heroTouchStart.current = null;
          }}
          onPointerDown={(e) => {
            if (e.pointerType !== 'mouse') return;
            heroPointerStart.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            if (e.pointerType !== 'mouse' || !heroPointerStart.current) return;
            const dx = e.clientX - heroPointerStart.current.x;
            const dy = e.clientY - heroPointerStart.current.y;
            if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) {
              stepHeroSlide(dx < 0 ? 1 : -1);
            }
            heroPointerStart.current = null;
          }}
          className={`hero-banner relative overflow-hidden ${themeSettings.cardCornerRadius} border border-[#282828] bg-[#121212] text-white shadow-2xl touch-pan-y select-none group`}
        >
          {/* Smooth Sliding Featured Track Slides with Full-Bleed Cover Art Background */}
          <div
            className="flex w-full transition-transform duration-700 ease-in-out"
            style={{ transform: `translateX(-${safeHeroIndex * 100}%)` }}
          >
            {heroTracks.map((ht) => {
              const isPlayingCurrent = Boolean(currentTrack?.id === ht.id && isPlaying);
              const isFavHero = favoriteIds.has(ht.id);
              const heroDlUnlock = getPremiumDownloadUnlockStatus(ht);
              const heroDlLocked = Boolean(
                ht.isPremium && heroDlUnlock.requiresUnlock && !heroDlUnlock.unlocked
              );
              const heroDlBusy = Boolean(downloadingTrackIds[ht.id]);
              const matchedUploader = users.find(
                (u) =>
                  (ht.uploaderId && u.uid === ht.uploaderId) ||
                  (u.stageName || u.displayName || '').trim().toLowerCase() ===
                    (ht.artistName || '').trim().toLowerCase()
              );
              const isVerifiedArtist = Boolean(matchedUploader?.artistVerified);

              const heroCoverSrc = ht.originalCoverUrl || ht.processedCoverUrl || ht.coverUrl;

              return (
                <div
                  key={ht.id}
                  id={ht.id === heroTracks[0]?.id ? 'kfx-featured-section' : undefined}
                  onClick={() => setSelectedLyricsTrack(ht)}
                  className="w-full min-w-full shrink-0 relative overflow-hidden bg-gradient-to-br from-[#181818] via-[#121212] to-[#122218] px-4 sm:px-7 py-5 sm:py-7 cursor-pointer"
                >
                  <div className="relative z-10 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-4 sm:gap-7">
                    <div className="space-y-2.5 sm:space-y-3.5 min-w-0 flex-1 max-w-2xl">
                      <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-[#1DB954]">
                        <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FFD000] shrink-0" />
                        <span className="truncate">
                          Featured Release · {ht.genre || "Africa's Best Music Hub"}
                        </span>
                        {ht.isPremium && (
                          <span className="ml-1 px-2 py-0.5 rounded bg-[#FFA42B] text-[#050505] text-[9px] font-black">
                            PREMIUM
                          </span>
                        )}
                      </div>

                      <h1 className="font-display text-2xl min-[390px]:text-[28px] sm:text-4xl lg:text-[42px] font-black tracking-tight leading-[1.05] text-white truncate">
                        {ht.title}
                      </h1>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-zinc-200"
                      >
                        <button
                          type="button"
                          onClick={() => openArtistForTrack(ht)}
                          className="inline-flex items-center gap-1 text-[#1DB954] hover:text-[#1ED760] hover:underline font-extrabold truncate cursor-pointer"
                        >
                          <span className="truncate">{ht.artistName}</span>
                          {isVerifiedArtist && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                        {ht.featuring && (
                          <span className="text-zinc-300 truncate">ft. {ht.featuring}</span>
                        )}
                        <span className="text-zinc-400">·</span>
                        <span className="font-mono-num text-[11px] sm:text-xs text-zinc-200 inline-flex items-center gap-1">
                          <Headphones className="w-3.5 h-3.5 text-[#1DB954]" />
                          {formatCompactCount(ht.streams)} streams
                        </span>
                      </div>

                      {/* Primary Controls: Play/Pause, Save, Preview-Gated Download, Live TV */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex flex-wrap items-center gap-2 pt-1"
                      >
                        <button
                          type="button"
                          onClick={() => (isPlayingCurrent ? togglePlayPause() : playTrack(ht))}
                          className="px-4 sm:px-6 py-2.5 sm:py-3 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-black text-xs sm:text-sm inline-flex items-center gap-2 shadow-lg shadow-[#1DB954]/20 transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                        >
                          {isPlayingCurrent ? (
                            <Pause className="w-4 h-4 fill-current" />
                          ) : (
                            <Play className="w-4 h-4 fill-current" />
                          )}
                          <span>{isPlayingCurrent ? 'Pause Now' : 'Play Now'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={heroDlLocked || heroDlBusy}
                          onClick={() => void downloadTrack(ht)}
                          title={
                            heroDlLocked
                              ? 'Play a preview of this release to unlock download'
                              : 'Download Track'
                          }
                          className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-full border font-bold text-xs whitespace-nowrap transition-colors ${
                            heroDlLocked
                              ? 'bg-black/75 border-white/20 text-zinc-300 cursor-not-allowed opacity-85'
                              : heroDlBusy
                              ? 'bg-[#242424]/90 border-[#282828] text-white opacity-75 cursor-wait'
                              : 'bg-[#242424]/90 hover:bg-[#2E2E2E] border-white/20 text-white cursor-pointer'
                          }`}
                        >
                          {heroDlLocked ? (
                            <Lock className="w-3.5 h-3.5 text-[#FFD000]" />
                          ) : (
                            <Download className="w-3.5 h-3.5 text-[#1DB954]" />
                          )}
                          <span>
                            {heroDlLocked
                              ? 'Preview to Unlock'
                              : heroDlBusy
                              ? 'Starting...'
                              : ht.isPremium
                              ? isAdmin
                                ? 'Free DL'
                                : `DL (🪙${coinEconomy.downloadChargeCoins})`
                              : 'Download'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void toggleFavorite(ht)}
                          aria-label={isFavHero ? 'Remove from saved' : 'Save featured release'}
                          title={isFavHero ? 'Saved' : 'Save'}
                          className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/70 hover:bg-black/90 border border-white/20 flex items-center justify-center transition-colors cursor-pointer ${
                            isFavHero ? 'text-[#1DB954]' : 'text-white hover:text-[#1DB954]'
                          }`}
                        >
                          <KamweflexSaveIcon saved={isFavHero} className="w-4 h-4" />
                        </button>

                        {activeLiveBroadcasts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => openLiveBroadcastPage(activeLiveBroadcasts[0].id)}
                            className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-rose-600/30 hover:bg-rose-600/45 border border-rose-500/55 text-rose-100 font-bold text-xs cursor-pointer whitespace-nowrap"
                          >
                            <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                            <span>Live TV ({activeLiveBroadcasts.length})</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Clean Uncropped High-Res Artwork Frame (Natural Fit, Zero Distortion/Blur) */}
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isPlayingCurrent) togglePlayPause();
                        else playTrack(ht);
                      }}
                      role="button"
                      tabIndex={0}
                      aria-label={isPlayingCurrent ? `Pause ${ht.title}` : `Play ${ht.title}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          if (isPlayingCurrent) togglePlayPause();
                          else playTrack(ht);
                        }
                      }}
                      className="relative w-full sm:w-52 md:w-64 lg:w-72 h-52 sm:h-52 md:h-64 rounded-2xl overflow-hidden border border-white/15 bg-[#121212] shadow-2xl shrink-0 flex items-center justify-center p-1.5 cursor-pointer group/art"
                    >
                      <ResilientImage
                        src={heroCoverSrc}
                        fallbackSrc={ht.processedCoverUrl || ht.coverUrl}
                        storagePath={ht.coverStoragePath}
                        kind={ht.mediaType === 'video' ? 'video' : 'cover'}
                        alt={ht.title}
                        loading="eager"
                        className="w-full h-full object-contain object-center rounded-xl transition-transform duration-300 group-hover/art:scale-[1.02]"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Carousel Dots Centered at Bottom */}
          {heroTracks.length > 1 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-20 flex items-center justify-center gap-1.5 pb-3 pt-1 bg-gradient-to-t from-black/80 to-transparent"
            >
              {heroTracks.map((ht, idx) => (
                <button
                  key={ht.id}
                  type="button"
                  onClick={() => handleSelectHeroIndex(idx)}
                  aria-label={`View Featured Song ${idx + 1}: ${ht.title}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === safeHeroIndex ? 'w-5 bg-[#1DB954]' : 'w-1.5 bg-white/40 hover:bg-white/75'
                  }`}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Visual music: looping muted previews for releases with an accompanying video. */}
      {!isStylePage && canvasMusicTracks.length > 0 && (
        <section id="kfx-canvas-music-section" className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight">Visual Music</h2>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">Music paired with looping visuals. Tap a song to listen.</p>
            </div>
          </div>
          <div className="flex gap-3 sm:gap-4 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-hide">
            {canvasMusicTracks.map((tr) => {
              const isActiveCanvasTrack = currentTrack?.id === tr.id;
              const isActiveCanvasPlaying = isActiveCanvasTrack && isPlaying;
              return (
                <article key={'canvas_music_' + tr.id} className="group relative w-[72%] min-[430px]:w-[58%] sm:w-[38%] lg:w-[30%] shrink-0 snap-start overflow-hidden rounded-2xl border border-zinc-200 dark:border-[#303030] bg-white dark:bg-[#151515] shadow-lg">
                  <div className="relative aspect-[9/12] overflow-hidden bg-zinc-950">
                    {tr.coverUrl && <img src={tr.coverUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-45 blur-xl scale-110" />}
                    <video src={tr.canvasVideoUrl} autoPlay muted loop playsInline preload="auto" poster={tr.coverUrl || undefined} aria-label={'Muted looping visual preview for ' + tr.title} className="absolute inset-0 h-full w-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/15 to-black/5" />
                    <button type="button" onClick={() => isActiveCanvasPlaying ? togglePlayPause() : playTrack(tr)} aria-label={(isActiveCanvasPlaying ? 'Pause ' : 'Play ') + tr.title} className="absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#1DB954] text-black shadow-xl transition-transform hover:scale-105 active:scale-95">
                      {isActiveCanvasPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
                    </button>
                    <div className="absolute inset-x-3 bottom-4 pr-14 text-left text-white pointer-events-none">
                      <p className="truncate text-sm sm:text-base font-extrabold drop-shadow">{tr.title}</p>
                      <p className="truncate text-xs text-white/80 drop-shadow">{tr.artistName}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <p className="min-w-0 truncate text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">{tr.genre || 'Music'}</p>
                    <button type="button" onClick={() => playTrack(tr)} className="shrink-0 text-[10px] font-bold text-[#15803D] dark:text-[#1DB954] hover:underline">Listen now</button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. TRENDING MUSIC ROW (Immediately Below Featured Card) */}
      {!isStylePage && catalogLoading && trendingMusicTracks.length === 0 && (
        <section aria-label="Loading trending tracks" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="h-6 sm:h-7 w-40 rounded-lg bg-zinc-200 dark:bg-[#1A1A1A] animate-pulse" />
            <div className="h-5 w-16 rounded-lg bg-zinc-200 dark:bg-[#1A1A1A] animate-pulse" />
          </div>
          <div className="flex gap-3 sm:gap-4 overflow-hidden pb-1">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={`trend_skel_${idx}`}
                className="w-[33%] min-[430px]:w-[31%] sm:w-[27%] md:w-[21%] shrink-0 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200/90 dark:border-[#282828] p-2 space-y-2 animate-pulse"
              >
                <div className="aspect-square rounded-xl bg-zinc-200 dark:bg-[#242424]" />
                <div className="h-3.5 w-3/4 rounded bg-zinc-200 dark:bg-[#242424]" />
                <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-[#242424]" />
              </div>
            ))}
          </div>
        </section>
      )}

      {!isStylePage && trendingMusicTracks.length > 0 && (
        <section id="kfx-trending-section" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight truncate">
              Trending Now
            </h2>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="hidden sm:inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => scrollStrip(trendingScrollRef.current, -1)}
                  aria-label="Scroll Trending Now left"
                  className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollStrip(trendingScrollRef.current, 1)}
                  aria-label="Scroll Trending Now right"
                  className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => openStylePage('All')}
                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-xl text-xs sm:text-sm font-bold text-zinc-600 dark:text-[#B3B3B3] hover:text-[#15803D] dark:hover:text-[#1ED760] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>See All</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={trendingScrollRef}
            role="region"
            aria-label="Trending Now Carousel"
            className="flex gap-3 sm:gap-4 kfx-carousel-scroll pb-1"
          >
            {trendingMusicTracks.map((tr) => {
              const activePlaying = currentTrack?.id === tr.id && isPlaying;
              const isFav = favoriteIds.has(tr.id);
              const isSuspended = tr.status === 'suspended';

              return (
                <article
                  key={`trend_${tr.id}`}
                  onClick={() => setSelectedLyricsTrack(tr)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedLyricsTrack(tr);
                    }
                  }}
                  className="w-[33%] min-[430px]:w-[31%] sm:w-[27%] md:w-[21%] shrink-0 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200/90 dark:border-[#282828] p-2 flex flex-col justify-between shadow-sm hover:border-[#1DB954]/65 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-[#121212] mb-2">
                      <ResilientImage
                        src={tr.originalCoverUrl || tr.coverUrl}
                        fallbackSrc={tr.coverUrl}
                        storagePath={tr.coverStoragePath}
                        kind="cover"
                        alt={tr.title}
                        draggable={false}
                        className="w-full h-full object-cover"
                      />


                    </div>

                    <h3 className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-white truncate">
                      {tr.title}
                    </h3>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openArtistForTrack(tr);
                      }}
                      className="text-[11px] sm:text-xs text-zinc-500 dark:text-[#B3B3B3] hover:text-[#15803D] dark:hover:text-[#1ED760] hover:underline truncate text-left max-w-full cursor-pointer"
                    >
                      {tr.artistName}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. PROMINENT LIVE TV SECTION (Shown Only When Active Artists Are Live) */}
      {!isStylePage && !debouncedQuery.trim() && activeLiveBroadcasts.length > 0 && (
        <section id="kfx-livetv-section" aria-label="Kamweflex Live TV" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-rose-500 animate-pulse" />
              <h2 className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight truncate">
                Live TV on Kamweflex
              </h2>
              <span className="text-xs font-mono-num font-bold text-rose-600 dark:text-rose-400 shrink-0">
                {activeLiveBroadcasts.length} live
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {activeLiveBroadcasts.length > 2 && (
                <div className="hidden sm:inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => scrollStrip(liveScrollRef.current, -1)}
                    aria-label="Scroll Live Broadcasters left"
                    className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollStrip(liveScrollRef.current, 1)}
                    aria-label="Scroll Live Broadcasters right"
                    className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => openLiveBroadcastPage()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-600/10 dark:bg-rose-500/15 hover:bg-rose-500/20 border border-rose-500/35 text-xs sm:text-sm font-extrabold text-rose-600 dark:text-rose-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Watch Live TV</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={liveScrollRef}
            className="flex gap-3 sm:gap-4 kfx-carousel-scroll pb-1"
          >
              {activeLiveBroadcasts.map((bc) => (
                <button
                  key={`live_card_${bc.id}`}
                  type="button"
                  onClick={() => openLiveBroadcastPage(bc.id)}
                  className={`w-[68%] sm:w-[44%] md:w-[31%] shrink-0 ${themeSettings.cardCornerRadius} bg-white dark:bg-[#181818] border border-rose-500/40 hover:border-rose-500 p-3 flex items-center gap-3 text-left shadow-sm transition-colors cursor-pointer`}
                >
                  <div className="relative shrink-0">
                    <div className="w-14 h-14 rounded-full p-0.5 bg-gradient-to-tr from-rose-600 via-[#1DB954] to-[#FFD000]">
                      <ResilientImage
                        src={bc.artistAvatarUrl || ''}
                        kind="avatar"
                        alt={bc.artistName}
                        className="w-full h-full rounded-full object-cover bg-[#121212] border-2 border-white dark:border-[#121212]"
                      />
                    </div>
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider">
                      LIVE
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-xs sm:text-sm text-zinc-900 dark:text-white truncate">
                      {bc.title || `${bc.artistName} Live`}
                    </div>
                    <div className="text-[11px] font-semibold text-zinc-500 dark:text-[#B3B3B3] truncate mt-0.5">
                      {bc.artistName}
                      {bc.category ? ` · ${bc.category}` : ''}
                    </div>
                    <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-mono-num font-bold text-rose-600 dark:text-rose-400">
                      <Eye className="w-3 h-3 shrink-0" />
                      <span>{(bc.viewerCount || 0).toLocaleString()} watching</span>
                    </div>
                    {Boolean((bc as typeof bc & { activeChallengeId?: string }).activeChallengeId) && (
                      <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#FFD000]/15 border border-[#FFD000]/45 px-2 py-1 text-[10px] font-extrabold text-[#B88600] dark:text-[#FFD000]">
                        <span aria-hidden="true">⚔️</span>
                        <span>LIVE BATTLE IN PROGRESS</span>
                      </div>
                    )}
                  </div>
                </button>
              ))}
          </div>
        </section>
      )}

      {/* 6. PROMINENT VIDEO SECTION (Directly Below Live TV — No Autoplay on Scroll) */}
      {!isStylePage && visibleVideos.length > 0 && (
        <section id="kfx-video-section" className="space-y-4 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/35 flex items-center justify-center text-[#15803D] dark:text-[#1DB954]">
                <Video className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white leading-tight">
                  Watch &amp; Download HD Music Videos
                </h2>
                <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                  Stream Free &amp; Premium African Music Videos ranked by popularity
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActivePage(ActivePageView.VIDEOS)}
              className="px-4 py-2 rounded-full bg-zinc-900 dark:bg-[#242424] hover:bg-zinc-800 dark:hover:bg-[#2E2E2E] border border-zinc-800 dark:border-[#383838] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Open Full Video Page ({visibleVideos.length})</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#1DB954]" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {visibleVideos.slice(0, 6).map((video) => {
              const activeVid = currentVideo?.id === video.id && isVideoPlaying;
              const isFav = favoriteIds.has(video.id);
              const vidUnlock = getPremiumDownloadUnlockStatus(video);
              const vidDlLocked = Boolean(
                video.isPremium && vidUnlock.requiresUnlock && !vidUnlock.unlocked
              );
              const vidDlBusy = Boolean(downloadingTrackIds[video.id]);

              return (
                <article
                  key={video.id}
                  onClick={() => setSelectedLyricsTrack(video)}
                  className={`${themeSettings.cardCornerRadius} min-w-0 max-w-full overflow-hidden bg-white dark:bg-[#181818] border border-zinc-200/90 dark:border-[#282828] p-3 flex flex-col justify-between shadow-sm hover:border-[#1DB954]/65 transition-colors cursor-pointer`}
                >
                  <div className="min-w-0">
                    <div className="relative aspect-video rounded-2xl overflow-hidden bg-[#121212] mb-3 group">
                      <ResilientImage
                        src={video.coverUrl}
                        fallbackSrc={video.originalCoverUrl}
                        storagePath={video.coverStoragePath}
                        kind="video"
                        alt={video.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

                      <div className="absolute top-2.5 left-2.5">
                        {video.isPremium ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#FFD000] to-[#FFA42B] text-[#050505] text-[10px] font-extrabold uppercase shadow">
                            💎 PREMIUM · 🪙 {coinEconomy.premiumVideoStreamTotalCoins}
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-black/80 text-[#1DB954] text-[10px] font-extrabold uppercase border border-[#1DB954]/35">
                            🎬 HD VIDEO
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleFavorite(video);
                        }}
                        aria-label={isFav ? 'Remove saved video' : 'Save Video'}
                        title={isFav ? 'Saved Video' : 'Save Video'}
                        className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/60 hover:bg-black/85 flex items-center justify-center cursor-pointer ${
                          isFav ? 'text-[#1DB954]' : 'text-white hover:text-[#1DB954]'
                        }`}
                      >
                        <KamweflexSaveIcon saved={isFav} className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (activeVid) toggleVideoPlayPause();
                          else playVideo(video);
                        }}
                        aria-label="Play Video"
                        className="absolute inset-0 flex items-center justify-center cursor-pointer"
                      >
                        <span className="w-12 h-12 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform">
                          {activeVid ? (
                            <Pause className="w-5 h-5 fill-current" />
                          ) : (
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          )}
                        </span>
                      </button>

                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/80 text-white text-[11px] font-mono-num font-bold pointer-events-none">
                        {video.duration}
                      </span>
                    </div>

                    <h3 className="font-bold text-sm text-zinc-900 dark:text-white truncate hover:text-[#15803D] dark:hover:text-[#1ED760]">
                      {video.title}
                    </h3>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openArtistForTrack(video);
                      }}
                      className="text-xs text-zinc-600 dark:text-[#B3B3B3] hover:text-[#15803D] dark:hover:text-[#1ED760] hover:underline truncate mt-0.5 text-left max-w-full cursor-pointer"
                    >
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                        {video.artistName}
                      </span>
                      {video.featuring ? ` ft. ${video.featuring}` : ''}
                    </button>
                    <div className="mt-1 flex items-center justify-between text-[11px] font-mono-num text-zinc-500 dark:text-[#B3B3B3]">
                      <span className="text-[#15803D] dark:text-[#1DB954] font-semibold">
                        {video.genre} · {formatCompactCount(video.streams)} views
                      </span>
                      <span>{formatCompactCount(video.downloads)} DLs</span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (activeVid) toggleVideoPlayPause();
                        else playVideo(video);
                      }}
                      className="px-3.5 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] text-zinc-900 dark:text-white font-bold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {activeVid ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      <span>{activeVid ? 'Pause' : 'Watch'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={vidDlLocked || vidDlBusy}
                      onClick={(e) => {
                        e.stopPropagation();
                        void downloadTrack(video);
                      }}
                      style={
                        !vidDlLocked
                          ? { backgroundColor: themeSettings.primaryAccent || '#1DB954' }
                          : undefined
                      }
                      title={
                        vidDlLocked
                          ? 'Watch a preview of this release to unlock download'
                          : 'Download Video'
                      }
                      className={`flex-1 min-w-0 max-w-full overflow-hidden py-2 px-3 rounded-full font-extrabold text-xs flex items-center justify-center gap-1.5 ${
                        vidDlLocked
                          ? 'bg-zinc-200 dark:bg-[#242424] border border-zinc-300 dark:border-[#383838] text-zinc-600 dark:text-zinc-300 cursor-not-allowed opacity-85'
                          : vidDlBusy
                          ? 'text-[#050505] opacity-70 cursor-wait'
                          : 'text-[#050505] hover:opacity-90 cursor-pointer'
                      }`}
                    >
                      {vidDlLocked ? (
                        <Lock className="w-3.5 h-3.5 shrink-0 text-[#FFD000]" />
                      ) : (
                        <Download className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">
                        {vidDlLocked
                          ? 'Watch to Unlock'
                          : vidDlBusy
                          ? 'Starting...'
                          : video.isPremium
                          ? isAdmin
                            ? 'Download MP4 (Free)'
                            : `Download (🪙 ${coinEconomy.videoDownloadChargeCoins})`
                          : 'Download MP4'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 7. MADE FOR YOU GRADIENT MIX CARDS */}
      {!isStylePage && !debouncedQuery.trim() && catalogLoading && madeForYouCards.length === 0 && (
        <section aria-label="Loading Made For You mixes" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="h-6 sm:h-7 w-36 rounded-lg bg-zinc-200 dark:bg-[#1A1A1A] animate-pulse" />
            <div className="h-5 w-16 rounded-lg bg-zinc-200 dark:bg-[#1A1A1A] animate-pulse" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={`mfy_skel_${idx}`}
                className="rounded-2xl bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-3.5 sm:p-4 flex items-center justify-between gap-2.5 min-h-[86px] sm:min-h-[104px] animate-pulse"
              >
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="h-4 w-24 sm:w-28 rounded bg-zinc-200 dark:bg-[#242424]" />
                  <div className="h-3 w-16 sm:w-20 rounded bg-zinc-200 dark:bg-[#242424]" />
                </div>
                <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl bg-zinc-200 dark:bg-[#242424] shrink-0" />
              </div>
            ))}
          </div>
        </section>
      )}

      {!isStylePage && !debouncedQuery.trim() && madeForYouCards.length > 0 && (
        <section aria-label="Made For You" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight truncate">
              Made For You
            </h2>
            <button
              type="button"
              onClick={() => setActivePage(ActivePageView.SEARCH)}
              className="inline-flex items-center gap-0.5 px-2 py-1 rounded-xl text-xs sm:text-sm font-bold text-zinc-600 dark:text-[#B3B3B3] hover:text-[#15803D] dark:hover:text-[#1ED760] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>See All</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {madeForYouCards.map((card) => (
              <button
                key={`made_for_you_${card.id}`}
                type="button"
                onClick={() => playTrack(card.topTrack)}
                className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${card.gradient} p-3.5 sm:p-4 text-left flex items-center justify-between gap-2.5 min-h-[86px] sm:min-h-[104px] shadow-lg hover:brightness-105 active:scale-[0.98] transition cursor-pointer`}
              >
                <div className="min-w-0 z-10">
                  <div className="font-display text-sm sm:text-lg font-black text-white leading-tight truncate drop-shadow">
                    {card.title}
                  </div>
                  <div className="text-[11px] sm:text-xs font-bold text-white/90 mt-0.5">
                    {card.subtitle} · {card.count}
                  </div>
                </div>
                <ResilientImage
                  src={card.coverUrl}
                  kind="cover"
                  alt={card.title}
                  className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl object-cover border border-white/25 shadow-lg rotate-3 shrink-0"
                />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 8. EXPLORE & CONTINUE LISTENING (Strictly Shown Only When User Has Real Listening History) */}
      {!isStylePage &&
        homeSelectedGenre === 'All' &&
        !debouncedQuery.trim() &&
        recentlyPlayedTracks.length > 0 && (
          <section aria-label="Continue Listening" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Headphones className="w-5 h-5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
                <h2 className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight truncate">
                  Continue Listening
                </h2>
              </div>

              {recentlyPlayedTracks.length >= 3 && (
                <div className="hidden sm:inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => scrollStrip(continueScrollRef.current, -1)}
                    aria-label="Scroll Continue Listening left"
                    className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollStrip(continueScrollRef.current, 1)}
                    aria-label="Scroll Continue Listening right"
                    className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div
              ref={continueScrollRef}
              className="flex gap-3 kfx-carousel-scroll pb-1"
            >
              {recentlyPlayedTracks.map((tr) => {
                const activePlaying = currentTrack?.id === tr.id && isPlaying;
                return (
                  <div
                    key={`cont_${tr.id}`}
                    onClick={() => setSelectedLyricsTrack(tr)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedLyricsTrack(tr);
                      }
                    }}
                    className="w-[74%] sm:w-[44%] md:w-[31%] shrink-0 rounded-2xl p-2.5 bg-white dark:bg-[#181818] border border-zinc-200/90 dark:border-[#282828] hover:border-[#1DB954]/65 flex items-center gap-3 shadow-xs transition-colors cursor-pointer"
                  >
                    <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-[#121212] shrink-0">
                      <ResilientImage
                        src={tr.originalCoverUrl || tr.coverUrl}
                        fallbackSrc={tr.coverUrl}
                        storagePath={tr.coverStoragePath}
                        kind="cover"
                        alt={tr.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-white truncate">
                        {tr.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate mt-0.5">
                        {tr.artistName}
                        {tr.genre ? ` · ${tr.genre}` : ''}
                        {tr.duration ? ` · ${tr.duration}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (activePlaying) togglePlayPause();
                        else playTrack(tr);
                      }}
                      aria-label={activePlaying ? `Pause ${tr.title}` : `Play ${tr.title}`}
                      className="w-9 h-9 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {activePlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

      {/* 9. FOLLOWING ARTISTS' RELEASES (Strictly Shown When Signed-In User Follows Creators With Releases) */}
      {!isStylePage &&
        homeSelectedGenre === 'All' &&
        !debouncedQuery.trim() &&
        followingReleaseTracks.length > 0 && (
          <section aria-label="Following Artists Releases" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-5 h-5 text-[#15803D] dark:text-[#1DB954] shrink-0" />
                <h2 className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight truncate">
                  From Artists You Follow
                </h2>
              </div>
              {followingReleaseTracks.length >= 3 && (
                <div className="hidden sm:inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => scrollStrip(followingScrollRef.current, -1)}
                    aria-label="Scroll Following Releases left"
                    className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollStrip(followingScrollRef.current, 1)}
                    aria-label="Scroll Following Releases right"
                    className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div
              ref={followingScrollRef}
              className="flex gap-3 sm:gap-4 kfx-carousel-scroll pb-1"
            >
              {followingReleaseTracks.map((tr) => {
                const activePlaying = currentTrack?.id === tr.id && isPlaying;
                return (
                  <article
                    key={`follow_${tr.id}`}
                    onClick={() => setSelectedLyricsTrack(tr)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedLyricsTrack(tr);
                      }
                    }}
                    className={`w-[44%] min-[460px]:w-[36%] sm:w-[30%] md:w-[23.5%] shrink-0 ${themeSettings.cardCornerRadius} bg-white dark:bg-[#181818] border border-zinc-200/90 dark:border-[#282828] p-2.5 flex flex-col justify-between shadow-sm hover:border-[#1DB954]/65 transition-colors cursor-pointer`}
                  >
                    <div className="min-w-0">
                      <div className="relative aspect-square rounded-2xl overflow-hidden bg-[#121212] mb-2">
                        <ResilientImage
                          src={tr.originalCoverUrl || tr.coverUrl}
                          fallbackSrc={tr.coverUrl}
                          storagePath={tr.coverStoragePath}
                          kind="cover"
                          alt={tr.title}
                          draggable={false}
                          className="w-full h-full object-cover"
                        />

                      </div>
                      <h3 className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-white truncate">
                        {tr.title}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                        {tr.artistName}
                        {tr.genre ? ` · ${tr.genre}` : ''}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

      {/* 10. FEATURED MUSIC: 4 HIGHEST-RATED TRACKS HORIZONTAL CAROUSEL + COMPACT VERTICAL SONG LIST UNDERNEATH */}
      {!isStylePage &&
        homeSelectedGenre === 'All' &&
        !debouncedQuery.trim() &&
        orderedPulseReleases.length > 0 && (
        <section id="kfx-featured-section" className={genreSectionContainerClass}>
          <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-[#282828] pb-3">
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954] inline-flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Kamweflex Spotlight</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
                Featured Music
              </h2>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {featuredSectionSplit.horizontalItems.length >= 2 && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => scrollHorizontalRow('featured', -1)}
                    aria-label="Scroll Featured Music left"
                    className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollHorizontalRow('featured', 1)}
                    aria-label="Scroll Featured Music right"
                    className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => openStylePage('All')}
                className="px-3.5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>View All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 4 Highest-Rated Tracks Horizontally Scrollable Featured Music Carousel */}
          {renderInfiniteCarouselRow(
            'featured',
            featuredSectionSplit.horizontalItems,
            'Featured Music Carousel',
            true,
            34
          )}

          {/* Well-Padded 6-Track Ranked Song List Directly Underneath the Cards */}
          {featuredSectionSplit.verticalItems.length > 0 && (
            <div className="space-y-3 pt-1">
              {renderCompactVerticalList(
                showMoreFeaturedList
                  ? featuredSectionSplit.verticalItems.slice(0, 16)
                  : featuredSectionSplit.verticalItems.slice(0, SECTION_LIST_MAX_TRACKS),
                'Top Rated Featured Music'
              )}

              {featuredSectionSplit.verticalItems.length > SECTION_LIST_MAX_TRACKS && (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setShowMoreFeaturedList((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-xs font-extrabold text-zinc-900 dark:text-white transition-colors cursor-pointer"
                  >
                    {showMoreFeaturedList ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5 text-[#1DB954]" />
                        <span>Show 6 Featured Songs</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5 text-[#1DB954]" />
                        <span>
                          More Featured Songs (+
                          {Math.min(
                            10,
                            featuredSectionSplit.verticalItems.length - SECTION_LIST_MAX_TRACKS
                          )}
                          )
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openStylePage('All')}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
                  >
                    <span>Open Full Music Grid</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 1.6 CREATORS SPOTLIGHT & INSTANT VIBE DISCOVERY */}
      {!isStylePage &&
        homeSelectedGenre === 'All' &&
        !debouncedQuery.trim() &&
        trendingCreators.length > 0 && (
        <section
          className={`${themeSettings.cardCornerRadius} bg-gradient-to-br from-[#181818] via-[#1B221D] to-[#121212] text-white border border-[#282828] p-4 sm:p-6 shadow-sm space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#282828] pb-3">
            <div className="space-y-0.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#1DB954] inline-flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[#FFD000]" />
                <span>Creators Spotlight</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                Top Kamweflex Artists
              </h2>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {onOpenQuickModal && (
                <button
                  type="button"
                  onClick={() => onOpenQuickModal('artists')}
                  className="px-3.5 py-2 rounded-full bg-[#242424] hover:bg-[#2E2E2E] border border-[#383838] text-xs font-extrabold text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>All Artists</span>
                  <ChevronRight className="w-3.5 h-3.5 text-[#1DB954]" />
                </button>
              )}
              <button
                type="button"
                onClick={handleShuffleVibe}
                title="Play a surprise track from the catalog"
                className="px-3.5 py-2 rounded-full bg-[#242424] hover:bg-[#2E2E2E] border border-[#383838] text-xs font-extrabold text-[#FFD000] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Shuffle Vibe</span>
              </button>
              <button
                type="button"
                onClick={() => (firebaseUser ? setShowUploadModal(true) : setShowAuthModal(true))}
                className="px-3.5 py-2 rounded-full bg-[#FFA42B] hover:bg-[#FFB54D] text-xs font-extrabold text-[#050505] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Publish Release</span>
                <span className="sm:hidden">Upload</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {trendingCreators.map((creator) => (
              <div
                key={creator.key}
                onClick={() => {
                  if (creator.matchedProfile) {
                    openArtistProfilePage(creator.matchedProfile);
                  } else {
                    openArtistProfilePage({
                      artistName: creator.artistName,
                      avatarUrl: creator.avatarUrl,
                      genre: creator.genre,
                      verified: creator.verified,
                    });
                  }
                }}
                className="p-2.5 rounded-2xl bg-[#121212] hover:bg-[#242424] border border-[#282828] flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ResilientImage
                    src={creator.avatarUrl}
                    kind="avatar"
                    alt={creator.artistName}
                    className="w-11 h-11 rounded-full object-cover border-2 border-[#1DB954]/70 shrink-0 bg-[#121212]"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-xs sm:text-sm text-white truncate inline-flex items-center gap-1">
                      <span className="truncate">{creator.artistName}</span>
                      {creator.verified && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#1DB954] shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] text-[#B3B3B3] truncate">
                      {creator.genre} · {creator.releaseCount} release
                      {creator.releaseCount === 1 ? '' : 's'} ·{' '}
                      <span className="font-mono-num text-[#1DB954]">
                        {formatCompactCount(creator.totalStreams)} streams
                      </span>
                    </div>
                  </div>
                </div>

                {creator.topTrack && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (creator.topTrack?.mediaType === 'video') {
                        playVideo(creator.topTrack);
                      } else if (creator.topTrack) {
                        playTrack(creator.topTrack);
                      }
                    }}
                    title={`Play ${creator.topTrack.title}`}
                    className="px-2.5 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Hit</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 1.7 ALBUMS & PLAYLISTS REAL CATALOG SHOWCASE */}
      {!isStylePage &&
        homeSelectedGenre === 'All' &&
        !debouncedQuery.trim() &&
        (homeAlbumCollections.length > 0 || playlists.length > 0) && (
          <section
            className={`${themeSettings.cardCornerRadius} p-4 sm:p-5 bg-white/95 dark:bg-[#181818] border border-zinc-200/90 dark:border-[#282828] shadow-sm space-y-4`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-[#282828] pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#15803D] dark:text-[#1DB954] flex items-center justify-center shrink-0">
                  <Disc3 className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-xl font-extrabold text-zinc-900 dark:text-white truncate">
                    Albums &amp; Playlists
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-[#B3B3B3] truncate">
                    Your saved playlists and curated artist collections
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActivePage(ActivePageView.PLAYLISTS)}
                  className="px-3.5 py-1.5 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-xs font-extrabold text-zinc-900 dark:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ListMusic className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
                  <span>Playlists ({playlists.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAlbum(null)}
                  className="px-3.5 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Albums</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {playlists.slice(0, 2).map((pl) => (
                <button
                  key={`home_pl_${pl.id}`}
                  type="button"
                  onClick={() => playPlaylist(pl)}
                  className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212] hover:bg-zinc-100 dark:hover:bg-[#242424] border border-zinc-200 dark:border-[#282828] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#15803D] dark:text-[#1DB954] flex items-center justify-center shrink-0 overflow-hidden">
                      {pl.coverUrl ? (
                        <ResilientImage
                          src={pl.coverUrl}
                          kind="cover"
                          alt={pl.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ListMusic className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs sm:text-sm text-zinc-900 dark:text-white truncate">
                        {pl.name}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">
                        Playlist · {pl.trackIds.length} track{pl.trackIds.length === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                  <span className="w-8 h-8 rounded-full bg-[#1DB954] text-[#050505] flex items-center justify-center shrink-0">
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </span>
                </button>
              ))}

              {homeAlbumCollections.slice(0, Math.max(3, 6 - Math.min(2, playlists.length))).map((alb) => (
                <button
                  key={`home_alb_${alb.key}`}
                  type="button"
                  onClick={() => openAlbum(alb.key)}
                  className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212] hover:bg-zinc-100 dark:hover:bg-[#242424] border border-zinc-200 dark:border-[#282828] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ResilientImage
                      src={alb.coverUrl}
                      kind="cover"
                      alt={alb.title}
                      className="w-11 h-11 rounded-xl object-cover shrink-0 bg-[#121212] border border-zinc-200 dark:border-[#282828]"
                    />
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs sm:text-sm text-zinc-900 dark:text-white truncate">
                        {alb.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                        {alb.subtitle} · {alb.trackCount} track{alb.trackCount === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                  <span className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-[#242424] text-zinc-900 dark:text-white flex items-center justify-center shrink-0">
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

      {/* HOMEPAGE QUICK FILTER + DEBOUNCED SUGGESTIONS & GRID / LIST VIEW SWITCHER BAR */}
      {!isStylePage && (
        <div id="kfx-home-catalog-sections" className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div ref={homeSearchContainerRef} className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setHomeSearchFocused(true)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setHomeSearchFocused(false);
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setHomeSearchFocused(true);
              }}
              placeholder="Quick filter homepage by artist, song title, or active style..."
              className="w-full pl-10 pr-9 py-2 rounded-xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#1DB954]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setHomeSearchFocused(false);
                }}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-800 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {/* Real-Time Debounced HomeView Suggestions Popover */}
            {homeSearchFocused &&
              debouncedQuery.trim().length > 0 &&
              (matchingSearchArtists.length > 0 ||
                searchableCatalog.length > 0 ||
                suggestedStylesForQuery.length > 0) && (
                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] shadow-2xl overflow-hidden max-h-80 overflow-y-auto divide-y divide-zinc-100 dark:divide-[#282828]">
                  {suggestedStylesForQuery.length > 0 && (
                    <div className="p-2.5 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 px-1">
                        Styles:
                      </span>
                      {suggestedStylesForQuery.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setHomeSearchFocused(false);
                            openStylePage(st.id);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#1DB954]/15 hover:bg-[#1DB954]/25 text-[11px] font-bold text-[#15803D] dark:text-[#1DB954] cursor-pointer"
                        >
                          {st.icon} {st.label} ({st.items.length})
                        </button>
                      ))}
                    </div>
                  )}

                  {matchingSearchArtists.slice(0, 3).map((art) => (
                    <button
                      key={art.key}
                      type="button"
                      onClick={() => {
                        setHomeSearchFocused(false);
                        if (art.matchedProfile) {
                          openArtistProfilePage(art.matchedProfile);
                        } else {
                          openArtistProfilePage({
                            artistName: art.artistName,
                            avatarUrl: art.avatarUrl,
                            genre: art.genre,
                            verified: art.verified,
                          });
                        }
                      }}
                      className="w-full px-3 py-2 hover:bg-zinc-100 dark:hover:bg-[#242424] flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ResilientImage
                          src={art.avatarUrl}
                          kind="avatar"
                          alt={art.artistName}
                          className="w-8 h-8 rounded-full object-cover border border-[#1DB954]/60 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-zinc-900 dark:text-white truncate">
                            {art.artistName}
                          </div>
                          <div className="text-[10px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                            Artist · {art.releaseCount} release{art.releaseCount === 1 ? '' : 's'}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-[#15803D] dark:text-[#1DB954] shrink-0">Artist</span>
                    </button>
                  ))}

                  {searchableCatalog.slice(0, 5).map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => {
                        setHomeSearchFocused(false);
                        setSelectedLyricsTrack(tr);
                      }}
                      className="w-full px-3 py-2 hover:bg-zinc-100 dark:hover:bg-[#242424] flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ResilientImage
                          src={tr.originalCoverUrl || tr.coverUrl}
                          fallbackSrc={tr.coverUrl}
                          storagePath={tr.coverStoragePath}
                          kind={tr.mediaType === 'video' ? 'video' : 'cover'}
                          alt={tr.title}
                          className="w-8 h-8 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                            {tr.title}
                          </div>
                          <div className="text-[10px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                            {tr.artistName} · {tr.genre}
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono-num text-zinc-400 shrink-0">
                        {tr.mediaType === 'video' ? 'Video' : 'Song'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
          </div>

          <div className="flex items-center justify-between md:justify-end gap-3">
            <span className="text-[11px] sm:text-xs font-semibold text-zinc-500 dark:text-[#B3B3B3]">
              {homeSelectedGenre === 'All'
                ? `${rankedStyleSections.length} active genre${rankedStyleSections.length === 1 ? '' : 's'}`
                : `Filtered: ${activeHomeGenreMeta.label} (${totalVisibleInStyleSections} ${
                    totalVisibleInStyleSections === 1 ? 'track' : 'tracks'
                  })`}
            </span>
            <button
              type="button"
              onClick={() =>
                openStylePage(homeSelectedGenre === 'All' ? 'All' : activeHomeGenreMeta.id)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-xs font-extrabold text-zinc-900 dark:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>
                {homeSelectedGenre === 'All'
                  ? 'View All Music'
                  : `Open ${activeHomeGenreMeta.label} Page`}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
            </button>
          </div>
        </div>
      )}

      {/* RANKED ARTIST & TRACK SEARCH RESULTS SPOTLIGHT (When user searches) */}
      {debouncedQuery.trim().length > 0 &&
        ((homeSelectedGenre === 'All' && matchingSearchArtists.length > 0) ||
          homeGenreFilteredSearchCatalog.length > 0) && (
          <section className="space-y-5 rounded-3xl border border-[#1DB954]/35 bg-[#1DB954]/[0.04] dark:bg-[#181818] p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
                  Relevance-Ranked Search Results
                  {homeSelectedGenre !== 'All' ? ` · ${activeHomeGenreMeta.label}` : ''}
                </div>
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
                  Top Matches for &ldquo;{debouncedQuery.trim()}&rdquo;
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-3.5 py-1.5 rounded-full bg-zinc-200/80 dark:bg-[#242424] text-xs font-bold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-300 dark:hover:bg-[#2E2E2E] cursor-pointer"
              >
                Clear Search
              </button>
            </div>

            {homeSelectedGenre === 'All' && matchingSearchArtists.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                  Matching Artists
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {matchingSearchArtists.map((art) => (
                    <div
                      key={art.key}
                      onClick={() => {
                        if (art.matchedProfile) {
                          openArtistProfilePage(art.matchedProfile);
                        } else {
                          openArtistProfilePage({
                            artistName: art.artistName,
                            avatarUrl: art.avatarUrl,
                            genre: art.genre,
                            verified: art.verified,
                          });
                        }
                      }}
                      className="p-3 rounded-2xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/65 flex items-center justify-between gap-3 cursor-pointer transition-colors"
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
                            {art.genre} · {art.releaseCount} release
                            {art.releaseCount === 1 ? '' : 's'} ·{' '}
                            {formatCompactCount(art.totalStreams)} streams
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
                          className="w-9 h-9 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {homeGenreFilteredSearchCatalog.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
                  Best Matching Songs &amp; Videos ({homeGenreFilteredSearchCatalog.length})
                </div>
                {renderDedicatedGrid(homeGenreFilteredSearchCatalog.slice(0, 8))}
              </div>
            )}
          </section>
        )}

      {/* 2. MUSIC STYLES SECTION-BY-SECTION (ONLY Non-Empty Styles Displayed on Homepage; Dynamic Custom Styles Auto-Appear) */}
      {catalogLoading && totalVisibleInStyleSections === 0 ? (
        <section className={genreSectionContainerClass}>
          <div className="flex items-center justify-between border-b border-zinc-200/80 dark:border-[#282828] pb-3">
            <div className="h-5 w-44 rounded-lg bg-zinc-200 dark:bg-[#242424] animate-pulse" />
            <div className="h-8 w-24 rounded-xl bg-zinc-200 dark:bg-[#242424] animate-pulse" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`${themeSettings.cardCornerRadius} bg-zinc-50 dark:bg-[#121212] border border-zinc-200/90 dark:border-[#282828] p-3.5 space-y-3 animate-pulse`}
              >
                <div className="aspect-square rounded-2xl bg-zinc-200 dark:bg-[#242424]" />
                <div className="h-3.5 w-3/4 rounded bg-zinc-200 dark:bg-[#242424]" />
                <div className="h-3 w-1/2 rounded bg-zinc-200 dark:bg-[#242424]" />
                <div className="h-9 rounded-xl bg-zinc-200 dark:bg-[#242424]" />
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-7 sm:space-y-8">
          {rankedStyleSections.map((styleSection) => {
            if (!isStylePage && styleSection.items.length === 0) {
              return null;
            }

            if (isStylePage) {
              const pagedItems = styleSection.items.slice(0, visibleStylePageCount);
              const hasMore = styleSection.items.length > visibleStylePageCount;
              return (
                <section key={styleSection.id} className={genreSectionContainerClass}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-[#282828] pb-3">
                    <div className="inline-flex items-center gap-2 min-w-0">
                      <span className="text-lg sm:text-xl shrink-0">{styleSection.icon}</span>
                      <h2 className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight truncate">
                        {styleSection.label}
                      </h2>
                      <span className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-[#242424] text-xs font-mono-num tabular-nums font-bold text-zinc-600 dark:text-[#B3B3B3] shrink-0">
                        {styleSection.items.length} {styleSection.items.length === 1 ? 'song' : 'songs'}
                      </span>
                    </div>
                  </div>

                  {styleSection.items.length === 0 ? (
                    <div className="rounded-2xl border border-zinc-200/80 dark:border-[#282828] bg-zinc-50/80 dark:bg-[#121212] p-8 text-center space-y-2">
                      <p className="text-sm font-bold text-zinc-900 dark:text-white">
                        No songs found in {styleSection.label} yet.
                      </p>
                      <p className="text-xs text-zinc-500">
                        Try clearing your search filter or upload a new release to this genre.
                      </p>
                    </div>
                  ) : (
                    <>
                      {renderDedicatedGrid(pagedItems)}
                      {(hasMore || hasMoreTracks) && (
                        <div
                          ref={styleLoadMoreSentinelRef}
                          className="flex justify-center pt-2"
                        >
                          <button
                            type="button"
                            disabled={loadingMoreTracks}
                            onClick={() => {
                              if (hasMore) {
                                setVisibleStylePageCount((prev) => prev + 24);
                              } else if (hasMoreTracks) {
                                void loadMoreTracks();
                              }
                            }}
                            className="px-5 py-2.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <span>
                              {loadingMoreTracks
                                ? 'Loading More Releases...'
                                : hasMore
                                ? `Load More Songs (${styleSection.items.length - visibleStylePageCount} remaining)`
                                : 'Load More Catalog Releases'}
                            </span>
                            <ChevronDown className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </section>
              );
            }

            const rowKey = `genre_${styleSection.id}`;
            const isFilteredSingleGenre = !isStylePage && homeSelectedGenre !== 'All';
            const { horizontalItems, verticalItems } = splitMixedSectionItems(
              styleSection.items,
              CAROUSEL_MAX_CARDS
            );

            return (
              <section key={styleSection.id} className={genreSectionContainerClass}>
                <div className="flex items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-[#282828] pb-3">
                  <button
                    type="button"
                    onClick={() => openStylePage(styleSection.id)}
                    title={`Open ${styleSection.label} catalog`}
                    className="group inline-flex items-center gap-2.5 text-left cursor-pointer focus:outline-none min-w-0"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#1DB954]/10 dark:bg-[#1DB954]/15 border border-[#1DB954]/30 flex items-center justify-center text-base sm:text-lg shrink-0">
                      {styleSection.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <h2 className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 dark:text-white group-hover:text-[#15803D] dark:group-hover:text-[#1ED760] tracking-tight truncate transition-colors">
                          {styleSection.label}
                        </h2>
                        <span className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-[#242424] text-[11px] font-mono-num tabular-nums font-bold text-zinc-600 dark:text-[#B3B3B3] shrink-0">
                          {styleSection.items.length}
                        </span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {isFilteredSingleGenre && (
                      <button
                        type="button"
                        onClick={() => handleSelectHomeGenre('All')}
                        className="px-3.5 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-xs font-extrabold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>All Genres</span>
                      </button>
                    )}

                    {horizontalItems.length >= 2 && (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => scrollHorizontalRow(rowKey, -1)}
                          aria-label={`Scroll ${styleSection.label} left`}
                          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => scrollHorizontalRow(rowKey, 1)}
                          aria-label={`Scroll ${styleSection.label} right`}
                          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => openStylePage(styleSection.id)}
                      className="px-3.5 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] hover:bg-[#1DB954] dark:hover:bg-[#1DB954] border border-zinc-200 dark:border-[#383838] text-xs font-extrabold text-zinc-900 dark:text-white hover:text-[#050505] dark:hover:text-[#050505] inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>View All</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 4 Highest-Rated Tracks Horizontally Scrollable Genre Music Carousel */}
                {renderInfiniteCarouselRow(
                  rowKey,
                  horizontalItems,
                  `${styleSection.label} Music Carousel`,
                  false,
                  31
                )}

                {/* Well-Padded 6-Track Ranked Song List Directly Underneath the Genre Cards */}
                {verticalItems.length > 0 && (
                  <div className="space-y-3 pt-1">
                    {renderCompactVerticalList(
                      verticalItems.slice(0, SECTION_LIST_MAX_TRACKS),
                      `Top Rated in ${styleSection.label}`
                    )}
                    {verticalItems.length > SECTION_LIST_MAX_TRACKS && (
                      <div className="flex justify-end pt-0.5">
                        <button
                          type="button"
                          onClick={() => openStylePage(styleSection.id)}
                          className="inline-flex items-center gap-1 text-xs font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
                        >
                          <span>
                            See All {styleSection.items.length} Songs in {styleSection.label}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}

          {!isStylePage && rankedStyleSections.length === 0 && (
            <div className="rounded-3xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-10 text-center space-y-3">
              <p className="font-bold text-zinc-900 dark:text-white">
                {debouncedQuery.trim()
                  ? homeSelectedGenre !== 'All'
                    ? `No tracks in ${activeHomeGenreMeta.label} matched "${debouncedQuery.trim()}".`
                    : `No artists, music, or video releases matched "${debouncedQuery.trim()}".`
                  : `No tracks available in ${activeHomeGenreMeta.label} yet.`}
              </p>
              <p className="text-xs text-zinc-500">
                Try another genre badge or clear your active filter.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {homeSelectedGenre !== 'All' && (
                  <button
                    type="button"
                    onClick={() => handleSelectHomeGenre('All')}
                    className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer"
                  >
                    Show All Genres
                  </button>
                )}
                {debouncedQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-4 py-2 rounded-full bg-zinc-200 dark:bg-[#242424] text-zinc-900 dark:text-white text-xs font-bold cursor-pointer"
                  >
                    Clear Search
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. WHY MILLIONS DOWNLOAD MUSIC & VIDEOS ON KAMWEFLEX */}
      {!isStylePage && (
        <section
          className={`${themeSettings.cardCornerRadius} border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-6 sm:p-8 space-y-3.5 shadow-sm`}
        >
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#15803D] dark:text-[#1DB954]">
            <ShieldCheck className="w-4 h-4 text-[#1DB954]" />
            <span>KAMWEFLEX AUDIO &amp; VIDEO INTEGRITY</span>
          </div>

          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white">
            Why Millions Stream &amp; Download on Kamweflex
          </h2>

          <p className="text-xs sm:text-sm text-zinc-600 dark:text-[#B3B3B3] leading-relaxed max-w-3xl">
            Kamweflex is the trusted home for high-fidelity 320kbps MP3 African music and HD MP4 Music Videos. Artists and verified creators earn KM Coins on every verified stream and download across Nigeria, Ghana, South Africa, and the global diaspora.
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => (firebaseUser ? setShowUploadModal(true) : setShowAuthModal(true))}
              style={{ backgroundColor: themeSettings.primaryAccent || '#1DB954' }}
              className={`px-5 py-3 ${themeSettings.buttonCornerRadius} text-[#050505] font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer`}
            >
              <Upload className="w-4 h-4" />
              <span>Upload Music or Video</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePage(ActivePageView.VIDEOS)}
              className={`px-5 py-3 ${themeSettings.buttonCornerRadius} bg-zinc-100 dark:bg-[#242424] hover:bg-zinc-200 dark:hover:bg-[#2E2E2E] border border-zinc-200 dark:border-[#383838] text-zinc-900 dark:text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer`}
            >
              <Video className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
              <span>Browse Video Catalog</span>
            </button>
          </div>
        </section>
      )}
      </div>
    </div>
  );
};

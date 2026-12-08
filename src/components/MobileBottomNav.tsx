import React, { useMemo } from 'react';
import { Home, Library, Pause, Play, Search, User } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { ActivePageView } from '../types';
import { compareByWebsiteRanking } from '../utils/searchAndStyles';

export const MobileBottomNav: React.FC = () => {
  const {
    activePage,
    setActivePage,
    playerExpanded,
    setPlayerExpanded,
    currentTrack,
    isPlaying,
    tracks,
    playTrack,
    togglePlayPause,
    setShowAuthModal,
    firebaseUser,
  } = usePlatform();

  const topCatalogTrack = useMemo(() => {
    const audio = tracks
      .filter((t) => t.status === 'approved' && (t.mediaType || 'audio') !== 'video')
      .sort(compareByWebsiteRanking);
    return audio[0] || null;
  }, [tracks]);

  // Hide bottom bar only inside immersive Live TV broadcasts (Full-Screen Music Player layers cleanly above z-40)
  if (activePage === ActivePageView.LIVE_BROADCAST) {
    return null;
  }

  const isHomeActive =
    activePage === ActivePageView.HOME || activePage === ActivePageView.STYLE_PAGE;
  const isSearchActive = activePage === ActivePageView.SEARCH;
  const isLibraryActive =
    activePage === ActivePageView.LIBRARY ||
    activePage === ActivePageView.PLAYLISTS ||
    activePage === ActivePageView.ALBUMS;
  const isProfileActive = activePage === ActivePageView.USER_PROFILE;

  const handleCenterPlayPress = () => {
    if (currentTrack) {
      togglePlayPause();
      return;
    }
    if (topCatalogTrack) {
      playTrack(topCatalogTrack);
      return;
    }
    setActivePage(ActivePageView.SEARCH);
  };

  return (
    <nav
      aria-label="Mobile Primary Bottom Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-zinc-200 dark:border-[#282828] bg-white/95 dark:bg-[#000000]/95 backdrop-blur-xl pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_rgba(0,0,0,0.45)]"
    >
      <div className="grid grid-cols-5 items-center h-16 px-1.5">
        {/* 1. Home */}
        <button
          type="button"
          onClick={() => setActivePage(ActivePageView.HOME)}
          aria-current={isHomeActive ? 'page' : undefined}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
            isHomeActive
              ? 'text-[#15803D] dark:text-[#1DB954]'
              : 'text-zinc-500 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          <Home className={`w-5 h-5 ${isHomeActive ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px] font-bold leading-none whitespace-nowrap">Home</span>
        </button>

        {/* 2. Search */}
        <button
          type="button"
          onClick={() => setActivePage(ActivePageView.SEARCH)}
          aria-current={isSearchActive ? 'page' : undefined}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
            isSearchActive
              ? 'text-[#15803D] dark:text-[#1DB954]'
              : 'text-zinc-500 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          <Search className={`w-5 h-5 ${isSearchActive ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px] font-bold leading-none whitespace-nowrap">Search</span>
        </button>

        {/* 3. Center Floating Prominent Spotify Green Play / Player Button */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={handleCenterPlayPress}
            aria-label={
              currentTrack
                ? isPlaying
                  ? `Open music player for ${currentTrack.title}`
                  : `Play and open player for ${currentTrack.title}`
                : 'Play top track'
            }
            className="kfx-neon-btn w-13 h-13 -mt-3 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#000000] flex items-center justify-center shadow-[0_6px_22px_rgba(29,185,84,0.4)] border-2 border-white dark:border-[#000000] transition-transform active:scale-95 cursor-pointer"
          >
            {isPlaying && currentTrack ? (
              <Pause className="w-6 h-6 fill-current" />
            ) : (
              <Play className="w-6 h-6 fill-current ml-0.5" />
            )}
          </button>
        </div>

        {/* 4. Library */}
        <button
          type="button"
          onClick={() => setActivePage(ActivePageView.LIBRARY)}
          aria-current={isLibraryActive ? 'page' : undefined}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
            isLibraryActive
              ? 'text-[#15803D] dark:text-[#1DB954]'
              : 'text-zinc-500 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          <Library className={`w-5 h-5 ${isLibraryActive ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px] font-bold leading-none whitespace-nowrap">Library</span>
        </button>

        {/* 5. Profile */}
        <button
          type="button"
          onClick={() => {
            if (!firebaseUser) {
              setActivePage(ActivePageView.USER_PROFILE);
            } else {
              setActivePage(ActivePageView.USER_PROFILE);
            }
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            if (!firebaseUser) setShowAuthModal(true);
          }}
          aria-current={isProfileActive ? 'page' : undefined}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors cursor-pointer ${
            isProfileActive
              ? 'text-[#15803D] dark:text-[#1DB954]'
              : 'text-zinc-500 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          <User className={`w-5 h-5 ${isProfileActive ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px] font-bold leading-none whitespace-nowrap">Profile</span>
        </button>
      </div>
    </nav>
  );
};

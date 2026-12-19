import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart2,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Crown,
  Disc3,
  Download,
  Flame,
  Home,
  Info,
  ListMusic,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  MoreHorizontal,
  Music,
  Pencil,
  PhoneCall,
  PhoneOff,
  Play,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sun,
  TrendingUp,
  Upload,
  User,
  Users,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../firebase';
import { ResilientImage } from './ResilientImage';
import { usePlatform } from '../context/PlatformContext';
import { filterActiveLiveBroadcasts } from '../utils/liveBroadcastFilter';
import {
  ActivePageView,
  AdminSectionTab,
  ArtistSectionTab,
  formatNairaFromCoins,
} from '../types';
import {
  computePopulatedStyleSections,
  computeRankedArtists,
  rankTracksForQuery,
  useDebouncedValue,
} from '../utils/searchAndStyles';
import { QuickBrowseModalKind } from './QuickBrowseModals';
import { useRegisterBackOverlay } from '../utils/backNavigation';

export interface NavbarAndStylesProps {
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onOpenQuickModal: (kind: Exclude<QuickBrowseModalKind, null>) => void;
}

export interface KamweflexSideMenuProps {
  menuOpen: boolean;
  onCloseMenu: () => void;
  onOpenQuickModal: (kind: Exclude<QuickBrowseModalKind, null>) => void;
}

export const KamweflexSideMenu: React.FC<KamweflexSideMenuProps> = ({
  menuOpen,
  onCloseMenu,
  onOpenQuickModal,
}) => {
  const {
    firebaseUser,
    currentProfile,
    isAdmin,
    activePage,
    setActivePage,
    openHelpDoc,
    openArtistDashboard,
    openAdminDashboard,
    setShowAuthModal,
    setShowProfileModal,
    setShowUploadModal,
    setShowWalletModal,
    logoutAccount,
    selectedStyle,
    setSelectedStyle,
    themeSettings,
    openAlbum,
    openLiveBroadcastPage,
    liveBroadcasts,
    coinEconomy,
    messages,
    unreadUserNotificationsCount,
    refreshCurrentPage,
  } = usePlatform();

  const liveBroadcastCount = useMemo(
    () => filterActiveLiveBroadcasts(liveBroadcasts).length,
    [liveBroadcasts]
  );

  const [moreExpanded, setMoreExpanded] = useState(false);
  const [refreshingPage, setRefreshingPage] = useState(false);
  const [activeAnchorSection, setActiveAnchorSection] = useState<string | null>(null);

  useEffect(() => {
    if (activePage !== ActivePageView.HOME) {
      setActiveAnchorSection(null);
    }
  }, [activePage]);

  const unreadAdminDmCount = currentProfile
    ? messages.filter(
        (m) => m.artistId === currentProfile.uid && m.senderId !== currentProfile.uid && !m.read
      ).length
    : 0;

  const handleRefreshCurrentPage = async () => {
    if (refreshingPage) return;
    setRefreshingPage(true);
    try {
      await refreshCurrentPage();
    } finally {
      window.setTimeout(() => setRefreshingPage(false), 500);
    }
  };

  const navigateHomeAnchor = (anchorId: string, keyName: string) => {
    setSelectedStyle('All');
    setActivePage(ActivePageView.HOME);
    setActiveAnchorSection(keyName);
    window.setTimeout(() => {
      const el = document.getElementById(anchorId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 80);
  };

  const brandWordLeft = themeSettings.brandTitle || 'kamwe';
  const isDefaultKamwe = brandWordLeft.toLowerCase().startsWith('kamwe');

  const isHomeActive =
    activePage === ActivePageView.HOME && selectedStyle === 'All' && !activeAnchorSection;
  const isExploreActive =
    activePage === ActivePageView.STYLE_PAGE && selectedStyle === 'All';

  const navItemBase =
    'w-full px-3.5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-3 transition-all text-left cursor-pointer';
  const navIdleClass =
    'text-zinc-700 dark:text-[#B3B3B3] hover:bg-zinc-100 dark:hover:bg-[#181818] hover:text-zinc-950 dark:hover:text-white border border-transparent dark:hover:border-[#282828]';
  const navActiveClass =
    'bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] shadow-sm font-extrabold';

  const renderMenuBody = (isMobileDrawer: boolean) => {
    const closeAfterAction = () => {
      if (isMobileDrawer) {
        onCloseMenu();
      }
    };

    return (
      <div className="flex flex-col h-full">
        {/* Mobile Drawer Header with Logo & Explicit Close */}
        {isMobileDrawer && (
          <div className="px-4 py-3.5 border-b border-zinc-200/80 dark:border-[#282828] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveAnchorSection(null);
                setSelectedStyle('All');
                setActivePage(ActivePageView.HOME);
                onCloseMenu();
              }}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl overflow-hidden border border-[#1DB954]/80 shrink-0 bg-black">
                <ResilientImage
                  src={BRAND_LOGO_URL}
                  kind="logo"
                  alt="Kamweflex"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="font-display text-base font-extrabold tracking-tight leading-none truncate">
                {isDefaultKamwe ? (
                  <>
                    <span className="text-zinc-900 dark:text-white">Kamwe</span>
                    <span className="text-[#15803D] dark:text-[#1DB954]">flex</span>
                  </>
                ) : (
                  <span className="text-zinc-900 dark:text-white">
                    {themeSettings.logoDisplayText}
                  </span>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={onCloseMenu}
              aria-label="Close navigation menu"
              className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-[#181818] hover:bg-zinc-200 dark:hover:bg-[#282828] border border-zinc-200 dark:border-[#282828] text-zinc-700 dark:text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Scrollable Vertical Navigation Items */}
        <nav
          aria-label="Primary Sidebar Navigation"
          className={`flex-1 overflow-y-auto p-3 space-y-1.5 ${
            isMobileDrawer ? 'pb-28' : 'pb-4'
          }`}
        >
          {!isMobileDrawer && (
            <div className="px-2 pt-0.5 pb-1 flex items-center justify-between gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 dark:text-[#B3B3B3]/70">
                Menu
              </span>
              <button
                type="button"
                onClick={onCloseMenu}
                aria-label="Collapse sidebar menu"
                title="Collapse menu"
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-[#1DB954] hover:bg-zinc-100 dark:hover:bg-[#181818] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Primary Menu Links Matching Reference Architecture */}
          <button
            type="button"
            onClick={() => {
              setActiveAnchorSection(null);
              setSelectedStyle('All');
              setActivePage(ActivePageView.HOME);
              closeAfterAction();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`${navItemBase} ${isHomeActive ? navActiveClass : navIdleClass}`}
          >
            <Home
              className={`w-4 h-4 shrink-0 ${
                isHomeActive ? 'text-[#050505]' : 'text-[#15803D] dark:text-[#1DB954]'
              }`}
            />
            <span className="truncate">Home</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveAnchorSection(null);
              setActivePage(ActivePageView.SEARCH);
              closeAfterAction();
            }}
            className={`${navItemBase} ${
              activePage === ActivePageView.SEARCH ? navActiveClass : navIdleClass
            }`}
          >
            <Search
              className={`w-4 h-4 shrink-0 ${
                activePage === ActivePageView.SEARCH
                  ? 'text-[#050505]'
                  : 'text-[#15803D] dark:text-[#1DB954]'
              }`}
            />
            <span className="truncate">Search &amp; Categories</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveAnchorSection(null);
              setSelectedStyle('All');
              setActivePage(ActivePageView.STYLE_PAGE);
              closeAfterAction();
            }}
            className={`${navItemBase} ${isExploreActive ? navActiveClass : navIdleClass}`}
          >
            <Compass
              className={`w-4 h-4 shrink-0 ${
                isExploreActive ? 'text-[#050505]' : 'text-[#15803D] dark:text-[#1DB954]'
              }`}
            />
            <span className="truncate">Explore</span>
          </button>

          <button
            type="button"
            onClick={() => {
              navigateHomeAnchor('kfx-trending-section', 'trending');
              closeAfterAction();
            }}
            className={`${navItemBase} ${
              activeAnchorSection === 'trending' && activePage === ActivePageView.HOME
                ? navActiveClass
                : navIdleClass
            }`}
          >
            <TrendingUp
              className={`w-4 h-4 shrink-0 ${
                activeAnchorSection === 'trending' && activePage === ActivePageView.HOME
                  ? 'text-[#050505]'
                  : 'text-[#15803D] dark:text-[#1DB954]'
              }`}
            />
            <span className="truncate">Trending</span>
          </button>

          <button
            type="button"
            onClick={() => {
              navigateHomeAnchor('kfx-latest-section', 'new-releases');
              closeAfterAction();
            }}
            className={`${navItemBase} ${
              activeAnchorSection === 'new-releases' && activePage === ActivePageView.HOME
                ? navActiveClass
                : navIdleClass
            }`}
          >
            <Disc3
              className={`w-4 h-4 shrink-0 ${
                activeAnchorSection === 'new-releases' && activePage === ActivePageView.HOME
                  ? 'text-[#050505]'
                  : 'text-[#15803D] dark:text-[#1DB954]'
              }`}
            />
            <span className="truncate">New Releases</span>
          </button>

          <button
            type="button"
            onClick={() => {
              navigateHomeAnchor('kfx-featured-section', 'top-charts');
              closeAfterAction();
            }}
            className={`${navItemBase} ${
              activeAnchorSection === 'top-charts' && activePage === ActivePageView.HOME
                ? navActiveClass
                : navIdleClass
            }`}
          >
            <Flame
              className={`w-4 h-4 shrink-0 ${
                activeAnchorSection === 'top-charts' && activePage === ActivePageView.HOME
                  ? 'text-[#050505]'
                  : 'text-[#FFD000]'
              }`}
            />
            <span className="truncate">Top Charts</span>
          </button>

          <button
            type="button"
            onClick={() => {
              closeAfterAction();
              onOpenQuickModal('artists');
            }}
            className={`${navItemBase} ${navIdleClass}`}
          >
            <Users className="w-4 h-4 shrink-0 text-[#15803D] dark:text-[#1DB954]" />
            <span className="truncate">Artists</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveAnchorSection(null);
              openAlbum(null);
              closeAfterAction();
            }}
            className={`${navItemBase} ${
              activePage === ActivePageView.ALBUMS ? navActiveClass : navIdleClass
            }`}
          >
            <Disc3
              className={`w-4 h-4 shrink-0 ${
                activePage === ActivePageView.ALBUMS
                  ? 'text-[#050505]'
                  : 'text-[#15803D] dark:text-[#1DB954]'
              }`}
            />
            <span className="truncate">Albums</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveAnchorSection(null);
              setActivePage(ActivePageView.LIBRARY);
              closeAfterAction();
            }}
            className={`${navItemBase} ${
              activePage === ActivePageView.LIBRARY ? navActiveClass : navIdleClass
            }`}
          >
            <ListMusic
              className={`w-4 h-4 shrink-0 ${
                activePage === ActivePageView.LIBRARY
                  ? 'text-[#050505]'
                  : 'text-[#15803D] dark:text-[#1DB954]'
              }`}
            />
            <span className="truncate">Library</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveAnchorSection(null);
              setActivePage(ActivePageView.PLAYLISTS);
              closeAfterAction();
            }}
            className={`${navItemBase} ${
              activePage === ActivePageView.PLAYLISTS ? navActiveClass : navIdleClass
            }`}
          >
            <ListMusic
              className={`w-4 h-4 shrink-0 ${
                activePage === ActivePageView.PLAYLISTS
                  ? 'text-[#050505]'
                  : 'text-[#15803D] dark:text-[#1DB954]'
              }`}
            />
            <span className="truncate">Playlists</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveAnchorSection(null);
              setActivePage(ActivePageView.USER_PROFILE);
              closeAfterAction();
            }}
            className={`${navItemBase} ${
              activePage === ActivePageView.USER_PROFILE ? navActiveClass : navIdleClass
            }`}
          >
            <User
              className={`w-4 h-4 shrink-0 ${
                activePage === ActivePageView.USER_PROFILE
                  ? 'text-[#050505]'
                  : 'text-[#15803D] dark:text-[#1DB954]'
              }`}
            />
            <span className="truncate">My Profile</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveAnchorSection(null);
              openLiveBroadcastPage();
              closeAfterAction();
            }}
            className={`${navItemBase} justify-between ${
              activePage === ActivePageView.LIVE_BROADCAST
                ? 'bg-rose-600 text-white shadow-sm font-extrabold'
                : navIdleClass
            }`}
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <Video
                className={`w-4 h-4 shrink-0 ${
                  activePage === ActivePageView.LIVE_BROADCAST
                    ? 'text-white'
                    : 'text-rose-500'
                }`}
              />
              <span className="truncate">Live TV</span>
            </span>
            {liveBroadcastCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono-num font-black shrink-0 border border-white/25">
                {liveBroadcastCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveAnchorSection(null);
              setActivePage(ActivePageView.SPOTIFY);
              closeAfterAction();
            }}
            className={`${navItemBase} ${
              activePage === ActivePageView.SPOTIFY ? navActiveClass : navIdleClass
            }`}
          >
            <Radio
              className={`w-4 h-4 shrink-0 ${
                activePage === ActivePageView.SPOTIFY
                  ? 'text-[#050505]'
                  : 'text-[#15803D] dark:text-[#1DB954]'
              }`}
            />
            <span className="truncate">Radio &amp; Spotify</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveAnchorSection(null);
              setActivePage(ActivePageView.VIDEOS);
              closeAfterAction();
            }}
            className={`${navItemBase} ${
              activePage === ActivePageView.VIDEOS ? navActiveClass : navIdleClass
            }`}
          >
            <Download
              className={`w-4 h-4 shrink-0 ${
                activePage === ActivePageView.VIDEOS
                  ? 'text-[#050505]'
                  : 'text-[#15803D] dark:text-[#1DB954]'
              }`}
            />
            <span className="truncate">HD Videos</span>
          </button>

          <button
            type="button"
            onClick={() => {
              closeAfterAction();
              if (firebaseUser) {
                setShowProfileModal(true);
              } else {
                setShowAuthModal(true);
              }
            }}
            className={`${navItemBase} justify-between ${navIdleClass}`}
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <Settings className="w-4 h-4 shrink-0 text-[#15803D] dark:text-[#1DB954]" />
              <span className="truncate">Settings</span>
            </span>
            {unreadUserNotificationsCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[9px] font-mono-num font-black">
                {unreadUserNotificationsCount > 99 ? '99+' : unreadUserNotificationsCount}
              </span>
            )}
          </button>

          {/* More Expandable Group */}
          <button
            type="button"
            onClick={() => setMoreExpanded((prev) => !prev)}
            aria-expanded={moreExpanded}
            className={`${navItemBase} ${navIdleClass} justify-between`}
          >
            <span className="inline-flex items-center gap-3 min-w-0">
              <MoreHorizontal className="w-4 h-4 shrink-0 text-zinc-400" />
              <span className="truncate">More</span>
            </span>
            {moreExpanded ? (
              <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
            )}
          </button>

          {moreExpanded && (
            <div className="pl-3 space-y-1 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setActivePage(ActivePageView.SOCIAL_FEED);
                  closeAfterAction();
                }}
                className={`${navItemBase} text-xs py-2 ${
                  activePage === ActivePageView.SOCIAL_FEED ? navActiveClass : navIdleClass
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0 text-[#1DB954]" />
                <span className="truncate">Social Feed</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedStyle('Michika Traditional Music');
                  setActivePage(ActivePageView.STYLE_PAGE);
                  closeAfterAction();
                }}
                className={`${navItemBase} text-xs py-2 ${
                  activePage === ActivePageView.STYLE_PAGE &&
                  selectedStyle === 'Michika Traditional Music'
                    ? navActiveClass
                    : navIdleClass
                }`}
              >
                <Music className="w-3.5 h-3.5 shrink-0 text-[#1DB954]" />
                <span className="truncate">Michika Folk</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedStyle('Gospel');
                  setActivePage(ActivePageView.STYLE_PAGE);
                  closeAfterAction();
                }}
                className={`${navItemBase} text-xs py-2 ${
                  activePage === ActivePageView.STYLE_PAGE && selectedStyle === 'Gospel'
                    ? navActiveClass
                    : navIdleClass
                }`}
              >
                <Music className="w-3.5 h-3.5 shrink-0 text-[#1DB954]" />
                <span className="truncate">Gospel Music</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  openHelpDoc('getting-started');
                  closeAfterAction();
                }}
                className={`${navItemBase} text-xs py-2 ${
                  activePage === ActivePageView.HELP_DOCS ? navActiveClass : navIdleClass
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#1DB954]" />
                <span className="truncate">Help &amp; Docs</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActivePage(ActivePageView.ABOUT);
                  closeAfterAction();
                }}
                className={`${navItemBase} text-xs py-2 ${
                  activePage === ActivePageView.ABOUT ? navActiveClass : navIdleClass
                }`}
              >
                <Info className="w-3.5 h-3.5 shrink-0 text-[#1DB954]" />
                <span className="truncate">About Kamweflex</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  closeAfterAction();
                  void handleRefreshCurrentPage();
                }}
                className={`${navItemBase} text-xs py-2 ${navIdleClass}`}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 text-[#1DB954] ${
                    refreshingPage ? 'animate-spin' : ''
                  }`}
                />
                <span className="truncate">Refresh This Page</span>
              </button>
            </div>
          )}

          {/* Creator / Admin & Account Controls */}
          <div className="pt-2 mt-2 border-t border-zinc-200/80 dark:border-[#282828] space-y-1.5">
            {!firebaseUser ? (
              <button
                type="button"
                onClick={() => {
                  closeAfterAction();
                  setShowAuthModal(true);
                }}
                className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-[#1DB954] to-[#15803D] hover:brightness-105 text-[#050505] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-sm"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In / Register</span>
              </button>
            ) : (
              <div className="space-y-1.5">
                <div className="px-3 py-2 rounded-xl bg-zinc-100/90 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828]">
                  <div className="text-xs font-extrabold text-zinc-900 dark:text-white truncate">
                    {currentProfile?.displayName || 'Kamweflex User'}
                  </div>
                  <div className="text-[10px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                    {isAdmin
                      ? 'Admin Account'
                      : currentProfile?.role === 'artist'
                      ? 'Artist Account'
                      : 'Listener Account'}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    closeAfterAction();
                    setShowUploadModal(true);
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-zinc-100 dark:bg-[#181818] hover:bg-emerald-50 dark:hover:bg-[#282828]/40 border border-zinc-200 dark:border-[#282828] text-zinc-900 dark:text-white font-extrabold text-xs flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#FFD000] shrink-0" />
                  <span className="truncate">Upload Release</span>
                </button>

                {(isAdmin || currentProfile?.role === 'artist') && (
                  <button
                    type="button"
                    onClick={() => {
                      closeAfterAction();
                      openArtistDashboard(
                        currentProfile?.uid,
                        unreadAdminDmCount > 0
                          ? ArtistSectionTab.MESSAGES_NOTICES
                          : ArtistSectionTab.ANALYTICS
                      );
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-emerald-50 dark:bg-[#282828]/40 hover:bg-emerald-100 dark:hover:bg-[#282828]/70 border border-emerald-200 dark:border-[#1DB954]/35 text-emerald-800 dark:text-[#1DB954] font-extrabold text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <BarChart2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Artist Dashboard</span>
                    </span>
                    {unreadAdminDmCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono-num font-black shrink-0">
                        {unreadAdminDmCount}
                      </span>
                    )}
                  </button>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      closeAfterAction();
                      openAdminDashboard();
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-amber-50 dark:bg-[#181818] border border-amber-300 dark:border-[#FFD000]/45 text-amber-800 dark:text-[#FFD000] font-extrabold text-xs flex items-center gap-2 hover:brightness-110 transition cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Admin Control</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    closeAfterAction();
                    void logoutAccount();
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Log Out</span>
                </button>
              </div>
            )}
          </div>

          {/* Bottom Go Premium / KFX Wallet Promo Card Matching Reference Screenshot */}
          <div className="pt-2">
            <div className="rounded-2xl bg-gradient-to-b from-[#181818] to-[#000000] border border-[#282828] p-3.5 text-center space-y-2 shadow-sm">
              <div className="w-8 h-8 mx-auto rounded-full bg-[#FFD000]/15 border border-[#FFD000]/40 flex items-center justify-center text-[#FFD000]">
                <Crown className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-extrabold text-white">
                  {firebaseUser ? 'KFX Wallet & Premium' : 'Go Premium'}
                </div>
                <p className="text-[10px] text-[#B3B3B3] leading-snug mt-0.5">
                  {firebaseUser
                    ? `Balance: 🪙 ${(currentProfile?.kmCoins ?? 0).toLocaleString()} (${formatNairaFromCoins(
                        currentProfile?.kmCoins ?? 0,
                        coinEconomy.nairaPerCoin
                      )})`
                    : 'Enjoy ad-free streaming, Paystack & Google Pay downloads'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  closeAfterAction();
                  if (firebaseUser) {
                    setShowWalletModal(true);
                  } else {
                    setShowAuthModal(true);
                  }
                }}
                className="w-full py-2 px-3 rounded-full bg-gradient-to-r from-[#FFD000] to-[#FFA42B] hover:brightness-105 text-[#050505] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 shadow-md shadow-[#FFD000]/20 transition cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>{firebaseUser ? 'Fund Wallet' : 'Upgrade Now'}</span>
              </button>
            </div>
          </div>
        </nav>
      </div>
    );
  };

  if (!menuOpen) return null;

  return (
    <>
      {/* Desktop: Persistent Left Vertical Navigation Panel */}
      <aside
        aria-label="Kamweflex Left Sidebar Navigation"
        style={{
          top: 'var(--kfx-header-h, 72px)',
          maxHeight: 'calc(100vh - var(--kfx-header-h, 72px))',
        }}
        className="hidden md:flex flex-col w-56 lg:w-64 shrink-0 sticky self-start border-r border-zinc-200/90 dark:border-[#282828] bg-white dark:bg-[#000000] z-30"
      >
        {renderMenuBody(false)}
      </aside>

      {/* Mobile: Responsive Left Slide-Over Drawer with Tap-Outside Backdrop */}
      <div
        className="md:hidden fixed inset-0 z-[75] flex"
        role="dialog"
        aria-modal="true"
        aria-label="Kamweflex Navigation Menu"
      >
        <div
          onClick={onCloseMenu}
          className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
          aria-hidden="true"
        />
        <aside className="relative z-10 w-[290px] max-w-[85vw] h-full bg-white dark:bg-[#000000] border-r border-zinc-200 dark:border-[#282828] shadow-2xl flex flex-col overflow-hidden">
          {renderMenuBody(true)}
        </aside>
      </div>
    </>
  );
};

export const NavbarAndStyles: React.FC<NavbarAndStylesProps> = ({
  menuOpen,
  onToggleMenu,
  onCloseMenu,
}) => {
  const {
    firebaseUser,
    currentProfile,
    isAdmin,
    activePage,
    setActivePage,
    openArtistDashboard,
    openAdminDashboard,
    setShowAuthModal,
    setShowProfileModal,
    setSelectedStyle,
    searchQuery,
    setSearchQuery,
    themeSettings,
    effectiveColorMode,
    toggleQuickColorMode,
    openAlbum,
    messages,
    tracks,
    users,
    playTrack,
    playVideo,
    setSelectedLyricsTrack,
    openArtistProfilePage,
    userNotifications,
    unreadUserNotificationsCount,
    markUserNotificationRead,
    respondToPrivateLiveInvitation,
    markAllUserNotificationsRead,
    privateCallSession,
    acceptPrivateSyncCall,
    declinePrivateSyncCall,
    openPrivateChatPage,
    saveThemeSettings,
    pushToast,
  } = usePlatform();

  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [announcementDraft, setAnnouncementDraft] = useState(
    themeSettings.announcementText ||
      'Download Naija & African MP3s (320kbps) & HD Videos • Live Broadcasts & Official Releases • Stream & Download Free on KAMWEFLEX.COM'
  );
  const [announcementSpeedDraft, setAnnouncementSpeedDraft] = useState<'slow' | 'normal' | 'fast'>(
    themeSettings.announcementSpeed || 'normal'
  );
  const [announcementEnabledDraft, setAnnouncementEnabledDraft] = useState(
    themeSettings.announcementEnabled !== false
  );
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);

  const openAnnouncementEditor = () => {
    setAnnouncementDraft(
      themeSettings.announcementText ||
        'Download Naija & African MP3s (320kbps) & HD Videos • Live Broadcasts & Official Releases • Stream & Download Free on KAMWEFLEX.COM'
    );
    setAnnouncementSpeedDraft(themeSettings.announcementSpeed || 'normal');
    setAnnouncementEnabledDraft(themeSettings.announcementEnabled !== false);
    setShowAnnouncementModal(true);
  };

  const handleSaveAnnouncement = async () => {
    if (!isAdmin) return;
    setSavingAnnouncement(true);
    try {
      const updatedTheme = {
        ...themeSettings,
        announcementText:
          announcementDraft.trim() ||
          'Download Naija & African MP3s (320kbps) & HD Videos • Live Broadcasts & Official Releases • Stream & Download Free on KAMWEFLEX.COM',
        announcementSpeed: announcementSpeedDraft,
        announcementEnabled: announcementEnabledDraft,
      };
      await saveThemeSettings(updatedTheme, true);
      pushToast('Top header announcement updated and broadcast live!', 'success');
      setShowAnnouncementModal(false);
    } catch (err) {
      console.error('Failed to save announcement:', err);
      pushToast('Announcement saved to current session.', 'info');
      setShowAnnouncementModal(false);
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const unreadAdminDmCount = currentProfile
    ? messages.filter(
        (m) => m.artistId === currentProfile.uid && m.senderId !== currentProfile.uid && !m.read
      ).length
    : 0;
  const profileCombinedUnreadBadge = unreadAdminDmCount + unreadUserNotificationsCount;

  const [searchBarOpen, setSearchBarOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);

  const headerRootRef = useRef<HTMLDivElement | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);
  const notifBoxRef = useRef<HTMLDivElement | null>(null);

  const debouncedNavQuery = useDebouncedValue(searchQuery, 200);
  const showMobileSearchRow = searchBarOpen || searchQuery.trim().length > 0;

  useRegisterBackOverlay(
    'header_announcement_modal',
    showAnnouncementModal && isAdmin,
    () => setShowAnnouncementModal(false),
    72
  );

  useRegisterBackOverlay(
    'header_notif_popover',
    notifPopoverOpen,
    () => setNotifPopoverOpen(false),
    52
  );

  useRegisterBackOverlay(
    'header_search_overlay',
    searchFocused || searchBarOpen,
    () => {
      setSearchFocused(false);
      setSearchBarOpen(false);
    },
    50
  );

  // Keep sticky sub-bars aligned directly below the sticky header height
  useEffect(() => {
    const el = headerRootRef.current;
    if (!el || typeof document === 'undefined') return;
    const syncHeight = () => {
      document.documentElement.style.setProperty('--kfx-header-h', `${el.offsetHeight}px`);
    };
    syncHeight();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const populatedStyles = useMemo(() => computePopulatedStyleSections(tracks), [tracks]);

  const navSuggestedArtists = useMemo(() => {
    if (!debouncedNavQuery.trim()) return [];
    return computeRankedArtists(tracks, users, debouncedNavQuery).slice(0, 3);
  }, [tracks, users, debouncedNavQuery]);

  const navSuggestedTracks = useMemo(() => {
    if (!debouncedNavQuery.trim()) return [];
    return rankTracksForQuery(tracks, debouncedNavQuery).slice(0, 5);
  }, [tracks, debouncedNavQuery]);

  const navSuggestedStyles = useMemo(() => {
    const q = debouncedNavQuery.trim().toLowerCase();
    if (!q) return [];
    return populatedStyles
      .filter((s) => s.label.toLowerCase().includes(q) || s.id.toLowerCase().includes(q))
      .slice(0, 3);
  }, [populatedStyles, debouncedNavQuery]);

  useEffect(() => {
    const onDocPointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (notifBoxRef.current && !notifBoxRef.current.contains(e.target as Node)) {
        setNotifPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifPopoverOpen(false);
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const brandWordLeft = themeSettings.brandTitle || 'kamwe';
  const isDefaultKamwe = brandWordLeft.toLowerCase().startsWith('kamwe');

  const renderSearchSuggestionsDropdown = () => {
    if (
      !searchFocused ||
      debouncedNavQuery.trim().length === 0 ||
      (navSuggestedArtists.length === 0 &&
        navSuggestedTracks.length === 0 &&
        navSuggestedStyles.length === 0)
    ) {
      return null;
    }

    return (
      <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] shadow-2xl overflow-hidden max-h-[72vh] overflow-y-auto divide-y divide-zinc-100 dark:divide-[#282828]">
        {navSuggestedStyles.length > 0 && (
          <div className="p-2.5 flex flex-wrap items-center gap-1.5 bg-zinc-50/70 dark:bg-[#121212]">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 px-1.5">
              Styles:
            </span>
            {navSuggestedStyles.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setSelectedStyle(st.id);
                  setActivePage(ActivePageView.STYLE_PAGE);
                  setSearchFocused(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-2.5 py-1 rounded-full bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/35 text-[11px] font-bold text-[#15803D] dark:text-[#1DB954] inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{st.icon}</span>
                <span>{st.label}</span>
                <span className="text-[10px] opacity-75">({st.items.length})</span>
              </button>
            ))}
          </div>
        )}

        {navSuggestedArtists.length > 0 && (
          <div className="p-2.5 space-y-1">
            <div className="px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
              Matching Artists
            </div>
            {navSuggestedArtists.map((art) => (
              <button
                key={art.key}
                type="button"
                onClick={() => {
                  setSearchFocused(false);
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
                className="w-full px-2.5 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#242424] flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ResilientImage
                    src={art.avatarUrl}
                    kind="avatar"
                    alt={art.artistName}
                    className="w-9 h-9 rounded-full object-cover border border-[#1DB954]/60 shrink-0 bg-zinc-900"
                  />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white truncate inline-flex items-center gap-1">
                      <span className="truncate">{art.artistName}</span>
                      {art.verified && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#1DB954] shrink-0" />
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                      {art.genre} · {art.releaseCount} release
                      {art.releaseCount === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-[#15803D] dark:text-[#1DB954] shrink-0">
                  {art.matchedProfile ? 'View Artist' : 'Filter'}
                </span>
              </button>
            ))}
          </div>
        )}

        {navSuggestedTracks.length > 0 && (
          <div className="p-2.5 space-y-1">
            <div className="px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
              Top Ranked Songs &amp; Videos
            </div>
            {navSuggestedTracks.map((tr) => {
              const isVid = tr.mediaType === 'video';
              return (
                <div
                  key={tr.id}
                  onClick={() => {
                    setSearchFocused(false);
                    setSelectedLyricsTrack(tr);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-zinc-100 dark:hover:bg-[#242424] flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ResilientImage
                      src={tr.coverUrl}
                      fallbackSrc={tr.originalCoverUrl}
                      storagePath={tr.coverStoragePath}
                      kind={isVid ? 'video' : 'cover'}
                      alt={tr.title}
                      className="w-9 h-9 rounded-lg object-cover border border-zinc-200 dark:border-[#282828] shrink-0 bg-zinc-900"
                    />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white truncate">
                        {tr.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                        {tr.artistName} · {tr.genre} · {isVid ? 'HD Video' : 'MP3'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSearchFocused(false);
                      if (isVid) playVideo(tr);
                      else playTrack(tr);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{isVid ? 'Watch' : 'Play'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
    <div
      ref={headerRootRef}
      className="fixed top-0 left-0 right-0 z-[100] w-full bg-white/95 dark:bg-[#000000]/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-[#282828]"
    >
      {/* Top Announcement Strip (Right-to-Left Sliding Ticker) */}
      {(themeSettings.announcementEnabled !== false || isAdmin) && (
        <div
          className={`w-full ${
            themeSettings.announcementTheme === 'sunset'
              ? 'bg-gradient-to-r from-amber-900 via-amber-600 to-yellow-500 text-white'
              : themeSettings.announcementTheme === 'midnight'
              ? 'bg-gradient-to-r from-zinc-950 via-zinc-900 to-cyan-950 border-b border-cyan-500/40 text-cyan-100'
              : themeSettings.announcementTheme === 'flame'
              ? 'bg-gradient-to-r from-[#9A3412] via-[#EA580C] to-[#F97316] text-white'
              : 'bg-gradient-to-r from-[#000000] via-[#121212] to-[#181818] border-b border-[#282828] text-white'
          } px-2.5 sm:px-4 py-1 flex items-center justify-between gap-2 overflow-hidden shadow-sm relative select-none`}
        >
          <div className="flex-1 overflow-hidden relative marquee-pause-hover min-w-0">
            <div
              className={
                (themeSettings.announcementSpeed || 'normal') === 'fast'
                  ? 'animate-announcement-marquee-fast'
                  : (themeSettings.announcementSpeed || 'normal') === 'slow'
                  ? 'animate-announcement-marquee-slow'
                  : 'animate-announcement-marquee'
              }
            >
              <div className="flex items-center gap-8 pr-8 text-[11px] sm:text-xs font-bold tracking-wide">
                <span>
                  {themeSettings.announcementText ||
                    'Download Naija & African MP3s (320kbps) & HD Videos • Live Broadcasts & Official Releases • Stream & Download Free on KAMWEFLEX.COM'}
                </span>
                <span className="text-[#1DB954] font-extrabold">•</span>
                <span>
                  {themeSettings.announcementText ||
                    'Download Naija & African MP3s (320kbps) & HD Videos • Live Broadcasts & Official Releases • Stream & Download Free on KAMWEFLEX.COM'}
                </span>
                <span className="text-[#FFD000] font-extrabold">•</span>
              </div>
              <div
                className="flex items-center gap-8 pr-8 text-[11px] sm:text-xs font-bold tracking-wide"
                aria-hidden="true"
              >
                <span>
                  {themeSettings.announcementText ||
                    'Download Naija & African MP3s (320kbps) & HD Videos • Live Broadcasts & Official Releases • Stream & Download Free on KAMWEFLEX.COM'}
                </span>
                <span className="text-[#1DB954] font-extrabold">•</span>
                <span>
                  {themeSettings.announcementText ||
                    'Download Naija & African MP3s (320kbps) & HD Videos • Live Broadcasts & Official Releases • Stream & Download Free on KAMWEFLEX.COM'}
                </span>
                <span className="text-[#FFD000] font-extrabold">•</span>
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className="flex items-center gap-1.5 shrink-0 z-10 pl-1">
              {themeSettings.announcementEnabled === false && (
                <span className="hidden sm:inline-flex items-center gap-1 bg-zinc-900/80 text-zinc-300 text-[9px] font-bold px-1.5 py-0.5 rounded-full border border-white/10">
                  Hidden
                </span>
              )}
              <button
                type="button"
                onClick={openAnnouncementEditor}
                title="Admin: Edit Header Announcement"
                className="inline-flex items-center gap-1 bg-black/55 hover:bg-black/75 text-white text-[10px] sm:text-[11px] font-black px-2 sm:px-2.5 py-0.5 rounded-full shrink-0 tracking-wide border border-[#1DB954]/40 transition active:scale-95 cursor-pointer shadow-sm"
              >
                <Pencil className="w-3 h-3 text-[#1DB954]" />
                <span className="hidden sm:inline">Edit Announcement</span>
                <span className="sm:hidden">Edit</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Header Row: [Hamburger + Untouched Logo + Wordmark] [Centered Pill Search on md+] [Theme Toggle + Bell + Avatar] */}
      <div className="w-full px-3 sm:px-5 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Menu Button + Untouched BRAND_LOGO_URL + Wordmark */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNotifPopoverOpen(false);
              onToggleMenu();
            }}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              menuOpen
                ? 'bg-[#1DB954]/15 border-[#1DB954] text-[#15803D] dark:text-[#1DB954] shadow-sm'
                : 'bg-zinc-100/90 dark:bg-[#181818] border-zinc-200 dark:border-[#282828] text-zinc-800 dark:text-white hover:border-[#1DB954]/60'
            }`}
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedStyle('All');
              setActivePage(ActivePageView.HOME);
              if (typeof window !== 'undefined' && window.innerWidth < 768) {
                onCloseMenu();
              }
            }}
            aria-label="Kamweflex Home"
            title="kamweflex.com"
            className="flex items-center gap-2 shrink-0 group cursor-pointer"
          >
            <span className="font-display text-base sm:text-lg font-extrabold tracking-tight leading-none">
              {isDefaultKamwe ? (
                <>
                  <span className="text-zinc-900 dark:text-white">Kamwe</span>
                  <span className="text-[#15803D] dark:text-[#1DB954]">flex</span>
                </>
              ) : (
                <span className="text-zinc-900 dark:text-white">
                  {themeSettings.logoDisplayText}
                </span>
              )}
            </span>
          </button>
        </div>

        {/* Center (Desktop md+): Pill Search Input with Debounced Suggestions */}
        <div ref={searchBoxRef} className="hidden md:block flex-1 max-w-xl mx-auto relative">
          <Search className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearchFocused(false);
              } else if (e.key === 'Enter') {
                setSearchFocused(false);
                if (
                  activePage !== ActivePageView.HOME &&
                  activePage !== ActivePageView.STYLE_PAGE &&
                  activePage !== ActivePageView.VIDEOS &&
                  activePage !== ActivePageView.SEARCH
                ) {
                  setActivePage(ActivePageView.SEARCH);
                }
              }
            }}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchFocused(true);
            }}
            placeholder="Search songs, artists, albums..."
            className="w-full pl-10 pr-9 py-2 rounded-full bg-zinc-100/90 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-xs sm:text-sm text-zinc-900 dark:text-white placeholder:text-zinc-500 dark:placeholder:text-[#B3B3B3]/70 focus:outline-none focus:border-[#1DB954] focus:ring-1 focus:ring-[#1DB954]/35 transition"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-800 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          {renderSearchSuggestionsDropdown()}
        </div>

        {/* Right: Theme Mode Toggle + Notifications Bell + Profile Avatar / Sign In */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Theme Mode Switcher (Dark / Light Mode) */}
          <button
            type="button"
            onClick={toggleQuickColorMode}
            aria-label={
              effectiveColorMode === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'
            }
            title={
              effectiveColorMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'
            }
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-zinc-200 dark:border-[#282828] bg-zinc-100/90 dark:bg-[#181818] hover:border-[#1DB954]/60 text-zinc-800 dark:text-[#1DB954] flex items-center justify-center transition-colors cursor-pointer"
          >
            {effectiveColorMode === 'dark' ? (
              <Moon className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            ) : (
              <Sun className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#FFA42B]" />
            )}
          </button>

          {/* Notifications Bell + Quick Popover */}
          <div ref={notifBoxRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifPopoverOpen((prev) => !prev)}
              aria-label={
                profileCombinedUnreadBadge > 0
                  ? `${profileCombinedUnreadBadge} unread notifications`
                  : 'Notifications'
              }
              aria-expanded={notifPopoverOpen}
              className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                notifPopoverOpen
                  ? 'bg-[#1DB954]/20 border-[#1DB954] text-[#15803D] dark:text-[#1DB954]'
                  : 'bg-zinc-100/90 dark:bg-[#181818] border-zinc-200 dark:border-[#282828] text-zinc-800 dark:text-white hover:border-[#1DB954]/60'
              }`}
            >
              <Bell className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              {profileCombinedUnreadBadge > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono-num font-black flex items-center justify-center border-2 border-white dark:border-[#000000] shadow-sm">
                  {profileCombinedUnreadBadge > 99 ? '99+' : profileCombinedUnreadBadge}
                </span>
              )}
            </button>

            {notifPopoverOpen && (
              <div className="absolute right-0 top-[calc(100%+8px)] w-[min(92vw,360px)] z-50 rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] shadow-2xl overflow-hidden text-zinc-900 dark:text-white">
                <div className="px-4 py-3 border-b border-zinc-200/80 dark:border-[#282828] flex items-center justify-between gap-2 bg-zinc-50/80 dark:bg-[#121212]">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                    <span className="font-extrabold text-xs sm:text-sm">Notifications</span>
                    {profileCombinedUnreadBadge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono-num font-black">
                        {profileCombinedUnreadBadge}
                      </span>
                    )}
                  </div>
                  {firebaseUser && unreadUserNotificationsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAllUserNotificationsRead()}
                      className="text-[11px] font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                {!firebaseUser ? (
                  <div className="p-5 text-center space-y-3">
                    <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                      Sign in to receive real-time release alerts, admin updates, and direct messages.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifPopoverOpen(false);
                        setShowAuthModal(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer"
                    >
                      Sign In / Create Account
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="max-h-72 overflow-y-auto divide-y divide-zinc-100 dark:divide-[#282828]/60">
                      {unreadAdminDmCount > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setNotifPopoverOpen(false);
                            openArtistDashboard(
                              currentProfile?.uid,
                              ArtistSectionTab.MESSAGES_NOTICES
                            );
                          }}
                          className="w-full px-4 py-2.5 bg-[#1DB954]/10 hover:bg-[#1DB954]/15 flex items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-[#15803D] dark:text-[#1DB954]">
                              {unreadAdminDmCount} Unread Artist Message
                              {unreadAdminDmCount === 1 ? '' : 's'}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">
                              Tap to open Artist Messages &amp; Notices
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#1DB954] shrink-0" />
                        </button>
                      )}

                      {userNotifications.length === 0 ? (
                        <div className="py-8 px-4 text-center text-xs text-zinc-500 dark:text-[#B3B3B3]">
                          No notifications yet. You are all caught up!
                        </div>
                      ) : (
                        userNotifications.slice(0, 6).map((item) => {
                          const isPrivateLiveInvite = item.deepLinkPage === 'live_invite' && Boolean(item.relatedTrackId);
                          const isAcceptedLiveInvite = item.title === 'Private Live invitation accepted';
                          const notificationContent = (
                            <>
                              <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                                item.read ? 'bg-zinc-400/50' : 'bg-[#1DB954]'
                              }`} />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-extrabold truncate">{item.title}</div>
                                <div className="text-[11px] text-zinc-600 dark:text-[#B3B3B3] line-clamp-2">
                                  {item.body}
                                </div>
                              </div>
                            </>
                          );
                          if (isPrivateLiveInvite && !item.read) {
                            return (
                              <div key={item.id} className="w-full px-4 py-2.5 bg-[#1DB954]/[0.06] space-y-2">
                                <div className="flex items-start gap-2.5">{notificationContent}</div>
                                <div className="flex gap-2 pl-4">
                                  {!isAcceptedLiveInvite && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void respondToPrivateLiveInvitation(String(item.relatedTrackId), item.id, false);
                                      }}
                                      className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-[10px] font-extrabold hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                    >
                                      Decline
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNotifPopoverOpen(false);
                                      void respondToPrivateLiveInvitation(String(item.relatedTrackId), item.id, true);
                                    }}
                                    className="flex-1 rounded-lg bg-[#1DB954] text-black px-3 py-1.5 text-[10px] font-extrabold hover:bg-[#1ED760]"
                                  >
                                    {isAcceptedLiveInvite ? 'Retry Join' : 'Accept & Join'}
                                  </button>
                                </div>
                              </div>
                            );
                          }
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setNotifPopoverOpen(false);
                                if (!item.read) void markUserNotificationRead(item.id);
                                if (item.relatedTrackId) {
                                  const tr = tracks.find((t) => t.id === item.relatedTrackId);
                                  if (tr) {
                                    if (tr.mediaType === 'video') playVideo(tr);
                                    else playTrack(tr);
                                  }
                                }
                                if (item.deepLinkPage) {
                                  const validPages = Object.values(ActivePageView) as string[];
                                  if (validPages.includes(item.deepLinkPage)) {
                                    setActivePage(item.deepLinkPage as ActivePageView);
                                  }
                                }
                              }}
                              className={`w-full px-4 py-2.5 hover:bg-zinc-100/80 dark:hover:bg-[#242424] flex items-start gap-2.5 text-left transition-colors cursor-pointer ${
                                item.read ? 'opacity-75' : 'bg-[#1DB954]/[0.06]'
                              }`}
                            >
                              {notificationContent}
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="p-2.5 border-t border-zinc-200/80 dark:border-[#282828] bg-zinc-50/70 dark:bg-[#121212]">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifPopoverOpen(false);
                          setShowProfileModal(true);
                        }}
                        className="w-full py-2 rounded-xl bg-zinc-200/80 dark:bg-[#242424] hover:bg-zinc-300/80 dark:hover:bg-[#282828] text-xs font-extrabold cursor-pointer"
                      >
                        Open Profile &amp; Alert Settings
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Profile Avatar / Sign In */}
          {!firebaseUser ? (
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-full text-xs sm:text-sm font-extrabold bg-[#1DB954] hover:bg-[#1ED760] hover:brightness-105 text-[#050505] transition whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <User className="w-4 h-4" />
              <span>Sign In</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActivePage(ActivePageView.USER_PROFILE)}
              title={
                profileCombinedUnreadBadge > 0
                  ? `${profileCombinedUnreadBadge} Unread Notification${
                      profileCombinedUnreadBadge === 1 ? '' : 's'
                    } — Click to View Profile`
                  : 'My Profile & Account'
              }
              className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 border-[#1DB954] bg-zinc-900 shrink-0 cursor-pointer hover:scale-105 transition-transform"
            >
              <div className="w-full h-full rounded-full overflow-hidden">
                {currentProfile?.avatarUrl || firebaseUser.photoURL ? (
                  <ResilientImage
                    src={currentProfile?.avatarUrl || firebaseUser.photoURL || ''}
                    kind="avatar"
                    alt={currentProfile?.displayName || firebaseUser.displayName || 'Profile'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1DB954] to-[#1ED760] text-[#050505] font-extrabold text-sm">
                    {(
                      currentProfile?.displayName ||
                      firebaseUser.displayName ||
                      firebaseUser.email ||
                      'K'
                    )
                      .charAt(0)
                      .toUpperCase()}
                  </div>
                )}
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Expandable Search Input Row (< md) */}
      {showMobileSearchRow && (
        <div className="md:hidden px-3 pb-2.5 pt-0.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={mobileSearchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchFocused(false);
                  if (!searchQuery.trim()) setSearchBarOpen(false);
                } else if (e.key === 'Enter') {
                  setSearchFocused(false);
                  if (
                    activePage !== ActivePageView.HOME &&
                    activePage !== ActivePageView.STYLE_PAGE &&
                    activePage !== ActivePageView.VIDEOS
                  ) {
                    setActivePage(ActivePageView.HOME);
                  }
                }
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Search songs, artists, albums..."
              className="w-full pl-10 pr-10 py-2 rounded-full bg-zinc-100/90 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] text-xs text-zinc-900 dark:text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1DB954]"
            />
            <button
              type="button"
              aria-label={searchQuery ? 'Clear search' : 'Close search bar'}
              onClick={() => {
                if (searchQuery) {
                  setSearchQuery('');
                  mobileSearchInputRef.current?.focus();
                } else {
                  setSearchFocused(false);
                  setSearchBarOpen(false);
                }
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSearchSuggestionsDropdown()}
          </div>
        </div>
      )}

      {/* Global Incoming 1-on-1 Private Call Banner */}
      {privateCallSession.status === 'incoming' &&
        activePage !== ActivePageView.PRIVATE_CHAT && (
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 pb-2">
            <div className="rounded-2xl bg-gradient-to-r from-[#181818] via-[#121212] to-[#000000] border border-[#1DB954]/50 px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-3 shadow-lg">
              <div className="flex items-center gap-2.5 min-w-0">
                <ResilientImage
                  src={privateCallSession.peerAvatar}
                  kind="avatar"
                  alt={privateCallSession.peerName}
                  className="w-9 h-9 rounded-full object-cover border border-[#1DB954] shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold truncate">
                    Incoming 1-on-1 Private{' '}
                    {privateCallSession.mode === 'video' ? 'Video' : 'Voice'} Call from{' '}
                    {privateCallSession.peerName}
                  </div>
                  <div className="text-[11px] text-[#1DB954]">
                    Answer to open the dedicated Private Chat &amp; Call Room
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    openPrivateChatPage({
                      userId: privateCallSession.peerUserId,
                      userName: privateCallSession.peerName,
                      clientId: privateCallSession.peerClientId,
                      avatarUrl: privateCallSession.peerAvatar,
                      roomId: privateCallSession.roomId,
                    });
                    await acceptPrivateSyncCall();
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Answer</span>
                </button>
                <button
                  type="button"
                  onClick={() => declinePrivateSyncCall()}
                  className="px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>Decline</span>
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Return to Active 1-on-1 Private Call Strip */}
      {privateCallSession.status === 'active' &&
        activePage !== ActivePageView.PRIVATE_CHAT && (
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 pb-2">
            <button
              type="button"
              onClick={() =>
                openPrivateChatPage({
                  userId: privateCallSession.peerUserId,
                  userName: privateCallSession.peerName,
                  clientId: privateCallSession.peerClientId,
                  avatarUrl: privateCallSession.peerAvatar,
                  roomId: privateCallSession.roomId,
                })
              }
              className="w-full rounded-xl bg-[#1DB954]/15 hover:bg-[#1DB954]/25 border border-[#1DB954]/40 px-3.5 py-1.5 text-xs font-extrabold text-[#15803D] dark:text-[#1DB954] flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <span className="w-2 h-2 rounded-full bg-[#1DB954] animate-pulse" />
                <span>
                  1-on-1 Private {privateCallSession.mode === 'video' ? 'Video' : 'Voice'} Call active with{' '}
                  {privateCallSession.peerName}
                </span>
              </span>
              <span className="underline shrink-0">Return to Private Room →</span>
            </button>
          </div>
        )}

      {/* Admin Announcement Editor Modal */}
      {showAnnouncementModal && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
          onClick={() => setShowAnnouncementModal(false)}
        >
          <div
            className="w-full max-w-lg bg-[#181818] border border-[#282828] rounded-3xl p-5 sm:p-6 shadow-2xl text-white space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#282828]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-[#1DB954]/15 text-[#1DB954] flex items-center justify-center border border-[#1DB954]/35">
                  <Megaphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-white">
                    Header Announcement Ticker
                  </h3>
                  <p className="text-[11px] text-[#B3B3B3]">
                    Broadcast sliding updates across the top of KAMWEFLEX.COM
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAnnouncementModal(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-[#282828] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-bold text-[#B3B3B3]">Announcement Message</label>
                <span className="text-[11px] text-zinc-500">{announcementDraft.length} chars</span>
              </div>
              <textarea
                rows={3}
                value={announcementDraft}
                onChange={(e) => setAnnouncementDraft(e.target.value)}
                placeholder="Write your announcement message here..."
                className="w-full px-3 py-2.5 rounded-xl border border-[#282828] bg-[#121212] text-white text-xs leading-relaxed focus:border-[#1DB954] focus:outline-none transition resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-[#B3B3B3]">Quick Presets:</span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  '🔥 Download Naija & African MP3s (320kbps) & HD Videos • Live Broadcasts & Official Releases • Stream Free on KAMWEFLEX.COM',
                  '🎉 New Music Premiere: Stream & Download This Week’s Official Releases Now!',
                  '⚡ Artist Verification Open: Submit your songs for 100% verified badges and studio syncing!',
                  '🎤 Karaoke Lyrics Studio: Experience real-time smooth scrolling lyrics live!',
                ].map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAnnouncementDraft(preset)}
                    className="text-[10px] px-2 py-1 rounded-lg bg-[#121212] hover:bg-[#282828] text-[#B3B3B3] hover:text-white border border-[#282828] transition truncate max-w-full text-left cursor-pointer"
                  >
                    {preset.slice(0, 48)}...
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#282828]">
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-[#B3B3B3]">Sliding Speed</label>
                <div className="flex items-center gap-1.5">
                  {(['slow', 'normal', 'fast'] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setAnnouncementSpeedDraft(spd)}
                      className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-extrabold capitalize border transition cursor-pointer ${
                        announcementSpeedDraft === spd
                          ? 'bg-[#1DB954] text-[#050505] border-[#1DB954] shadow-sm'
                          : 'bg-[#121212] text-[#B3B3B3] border-[#282828] hover:border-[#1DB954]/50'
                      }`}
                    >
                      {spd}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-[#B3B3B3]">
                  Banner Visibility
                </label>
                <button
                  type="button"
                  onClick={() => setAnnouncementEnabledDraft((prev) => !prev)}
                  className={`w-full py-1.5 px-3 rounded-xl text-[11px] font-extrabold border flex items-center justify-center gap-2 transition cursor-pointer ${
                    announcementEnabledDraft
                      ? 'bg-[#1DB954]/15 text-[#1DB954] border-[#1DB954]/45'
                      : 'bg-[#121212] text-[#B3B3B3] border-[#282828]'
                  }`}
                >
                  <Check
                    className={`w-3.5 h-3.5 ${announcementEnabledDraft ? 'opacity-100' : 'opacity-30'}`}
                  />
                  <span>{announcementEnabledDraft ? 'Visible to Everyone' : 'Hidden from View'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-[#282828]">
              <button
                type="button"
                onClick={() => {
                  setShowAnnouncementModal(false);
                  openAdminDashboard(AdminSectionTab.TOP_ANNOUNCEMENT_BANNER);
                }}
                className="text-[11px] font-extrabold text-[#1DB954] hover:underline inline-flex items-center gap-1 transition cursor-pointer self-start sm:self-center"
              >
                <span>Open in Full Dashboard Panel →</span>
              </button>
              <div className="flex items-center gap-2 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => setShowAnnouncementModal(false)}
                  className="px-3.5 py-2 rounded-full bg-[#242424] hover:bg-[#282828] text-white text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingAnnouncement}
                  onClick={handleSaveAnnouncement}
                  className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] disabled:opacity-60 text-[#050505] text-xs font-extrabold transition shadow-lg shadow-[#1DB954]/20 flex items-center gap-1.5 cursor-pointer"
                >
                  {savingAnnouncement ? (
                    <span>Broadcasting...</span>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Save &amp; Broadcast Live</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
    <div aria-hidden="true" className="w-full shrink-0" style={{ height: 'var(--kfx-header-h, 128px)' }} />
    </>
  );
};

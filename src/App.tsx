/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { AdvancedMusicPlayer } from './components/AdvancedMusicPlayer';
import { AuthAndProfileModals } from './components/AuthAndProfileModals';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { KamweflexSideMenu, NavbarAndStyles } from './components/NavbarAndStyles';
import { MobileBottomNav } from './components/MobileBottomNav';
import { QuickBrowseModalKind, QuickBrowseModals } from './components/QuickBrowseModals';
import { RightInfoSidebar } from './components/RightInfoSidebar';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { sanitizeKamweflexText } from './firebase';
import { ActivePageView } from './types';
import { dismissTopBackOverlayViaEscape, useRegisterBackOverlay } from './utils/backNavigation';

const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const AlbumsView = lazy(() =>
  import('./components/AlbumsView').then((m) => ({ default: m.AlbumsView }))
);
const ArtistDashboard = lazy(() =>
  import('./components/ArtistDashboard').then((m) => ({ default: m.ArtistDashboard }))
);
const LiveBroadcastView = lazy(() =>
  import('./components/LiveBroadcastView').then((m) => ({ default: m.LiveBroadcastView }))
);
const PlaylistsView = lazy(() =>
  import('./components/PlaylistsView').then((m) => ({ default: m.PlaylistsView }))
);
const PrivateChatRoomView = lazy(() =>
  import('./components/PrivateChatRoomView').then((m) => ({ default: m.PrivateChatRoomView }))
);
const SocialFeedView = lazy(() =>
  import('./components/SocialFeedView').then((m) => ({ default: m.SocialFeedView }))
);
const SpotifyView = lazy(() =>
  import('./components/SpotifyView').then((m) => ({ default: m.SpotifyView }))
);
const VideoPlayerModal = lazy(() =>
  import('./components/VideoPlayerModal').then((m) => ({ default: m.VideoPlayerModal }))
);
const VideosView = lazy(() =>
  import('./components/VideosView').then((m) => ({ default: m.VideosView }))
);
const KamweflexAiAgent = lazy(() =>
  import('./components/KamweflexAiAgent').then((m) => ({ default: m.KamweflexAiAgent }))
);
const HelpDocumentationCentre = lazy(() =>
  import('./components/HelpDocumentationCentre').then((m) => ({
    default: m.HelpDocumentationCentre,
  }))
);
const KaraokeLyricsStudio = lazy(() =>
  import('./components/KaraokeLyricsStudio').then((m) => ({ default: m.KaraokeLyricsStudio }))
);
const SearchCategoriesView = lazy(() =>
  import('./components/SearchCategoriesView').then((m) => ({ default: m.SearchCategoriesView }))
);
const ArtistProfileView = lazy(() =>
  import('./components/ArtistProfileView').then((m) => ({ default: m.ArtistProfileView }))
);
const LibraryView = lazy(() =>
  import('./components/LibraryView').then((m) => ({ default: m.LibraryView }))
);
const UserProfileView = lazy(() =>
  import('./components/UserProfileView').then((m) => ({ default: m.UserProfileView }))
);
const AboutView = lazy(() =>
  import('./components/AboutView').then((m) => ({ default: m.AboutView }))
);

const RouteLoadingFallback: React.FC = () => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 flex items-center justify-center">
    <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] text-xs font-bold text-zinc-700 dark:text-[#B3B3B3]">
      <span className="w-4 h-4 rounded-full border-2 border-[#1DB954] border-t-transparent animate-spin" />
      <span>Loading view...</span>
    </div>
  </div>
);

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    return { hasError: true, message: raw };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-3xl bg-zinc-900 border border-red-500/30 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-red-400 font-extrabold text-base">
              <AlertCircle className="w-5 h-5" />
              <span>Application Recovery Notice</span>
            </div>
            <p className="text-xs text-zinc-300 break-words font-mono bg-black/40 p-3 rounded-xl">
              {sanitizeKamweflexText(this.state.message)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-xs font-extrabold text-white cursor-pointer"
            >
              Reload Kamweflex
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const KamweflexShell: React.FC = () => {
  const {
    activePage,
    setActivePage,
    selectedStyle,
    openArtistProfilePage,
    privateChatPeer,
    effectiveColorMode,
    themeSettings,
    toastPopupSettings,
    currentTrack,
    currentVideo,
    tracks,
    playTrack,
    playVideo,
    confirmDialog,
    resolveConfirmation,
    toasts,
    dismissToast,
    karaokeStudioSongId,
    refreshCurrentPage,
  } = usePlatform();

  const [menuOpen, setMenuOpen] = React.useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [quickModalKind, setQuickModalKind] = React.useState<QuickBrowseModalKind>(null);
  const [isMobileViewport, setIsMobileViewport] = React.useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Safe pull-to-refresh: observe touch start/end only. Never cancel touchmove or
  // preventDefault, so Android WebView retains full native scrolling behaviour.
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    let startX = 0;
    let startY = 0;
    let startedAtTop = false;
    let startedOnControl = false;
    let refreshing = false;

    const isAtTop = () =>
      Math.max(window.scrollY, document.documentElement.scrollTop || 0, document.body.scrollTop || 0) <= 2;

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1 || refreshing) {
        startedAtTop = false;
        return;
      }
      const target = event.target as HTMLElement | null;
      startedOnControl = Boolean(
        target?.closest('input, textarea, select, button, a, [contenteditable="true"], [data-no-pull-refresh]')
      );
      startedAtTop = isAtTop() && !startedOnControl;
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (!startedAtTop || startedOnControl || refreshing) return;
      startedAtTop = false;
      const touch = event.changedTouches[0];
      if (!touch || !isAtTop()) return;
      const deltaY = touch.clientY - startY;
      const deltaX = Math.abs(touch.clientX - startX);
      if (deltaY < 110 || deltaX > deltaY * 0.65) return;

      refreshing = true;
      void refreshCurrentPage()
        .catch(() => undefined)
        .finally(() => {
          refreshing = false;
        });
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true });
    document.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [refreshCurrentPage]);

  // Disable browser scroll restoration and smoothly reset scroll position to top on page/section navigation
  React.useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  React.useEffect(() => {
    const resetToTop = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    };
    resetToTop();
    const rafId = window.requestAnimationFrame(resetToTop);
    return () => window.cancelAnimationFrame(rafId);
  }, [activePage, selectedStyle, privateChatPeer?.userId]);

  // Unified Hardware Back & Escape Topmost Overlay Dismissal
  useRegisterBackOverlay(
    'global_confirm_dialog',
    Boolean(confirmDialog),
    () => resolveConfirmation(false),
    100
  );

  useRegisterBackOverlay(
    'quick_browse_modal',
    Boolean(quickModalKind),
    () => setQuickModalKind(null),
    55
  );

  useRegisterBackOverlay(
    'mobile_side_menu_drawer',
    menuOpen && isMobileViewport,
    () => setMenuOpen(false),
    45
  );

  React.useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (dismissTopBackOverlayViaEscape()) {
          ev.preventDefault();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleCloseQuickModal = React.useCallback(() => {
    setQuickModalKind(null);
  }, []);

  const handleCloseMenu = React.useCallback(() => {
    setMenuOpen(false);
  }, []);

  const textScaleClass =
    themeSettings.globalTextScale === 'compact'
      ? 'text-[13px]'
      : themeSettings.globalTextScale === 'large'
      ? 'text-[16px]'
      : 'text-[14px]';

  const isDarkHexColor = (hex?: string): boolean | null => {
    if (!hex || typeof hex !== 'string') return null;
    const clean = hex.trim().replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance < 0.35;
  };

  const customBgIsDark = isDarkHexColor(themeSettings.customBgColor);
  const canUseCustomBg =
    Boolean(themeSettings.customBgColor) &&
    themeSettings.customBgColor.toLowerCase() !== '#09090b' &&
    customBgIsDark !== null &&
    ((effectiveColorMode === 'dark' && customBgIsDark) ||
      (effectiveColorMode === 'light' && !customBgIsDark));

  const bgOverride = canUseCustomBg
    ? themeSettings.customBgColor
    : effectiveColorMode === 'dark'
    ? themeSettings.darkBgColor
    : themeSettings.lightBgColor;

  const safeCustomCss = React.useMemo(() => {
    if (!themeSettings.customCssRules) return '';
    return String(themeSettings.customCssRules)
      .replace(/<\/style/gi, '')
      .replace(/<script/gi, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/expression\s*\(/gi, '')
      .slice(0, 12000);
  }, [themeSettings.customCssRules]);

  const hasBottomFloatingBar = Boolean(
    currentTrack ||
      currentVideo ||
      karaokeStudioSongId
  );

  return (
    <div
      style={{
        backgroundColor: bgOverride,
        fontFamily: `'${themeSettings.primaryFontFamily}', sans-serif`,
      }}
      className={`min-h-screen w-full max-w-full overflow-x-clip flex flex-col transition-colors duration-200 ${
        effectiveColorMode === 'dark' ? 'dark text-white' : 'text-zinc-900'
      } ${textScaleClass} ${
        activePage === ActivePageView.LIVE_BROADCAST
          ? 'pb-0'
          : hasBottomFloatingBar
          ? 'pb-40 md:pb-32'
          : 'pb-24 md:pb-6'
      }`}
    >
      {/* Dynamic Admin Custom CSS Rules (Sanitized against tag breakout & script expressions) */}
      {safeCustomCss ? <style>{safeCustomCss}</style> : null}

      {/* Top Announcement Strip, Header, Primary Tabs & Ping-Pong Styles Bar */}
      <NavbarAndStyles
        menuOpen={menuOpen}
        onToggleMenu={() => setMenuOpen((prev) => !prev)}
        onCloseMenu={handleCloseMenu}
        onOpenQuickModal={(kind) => setQuickModalKind(kind)}
      />

      {/* Responsive Workspace Shell: Design 2 Sidebar (left on desktop when open, drawer on mobile) + Main Route View */}
      <div className="flex-1 flex items-start min-w-0 w-full">
        <KamweflexSideMenu
          menuOpen={menuOpen}
          onCloseMenu={handleCloseMenu}
          onOpenQuickModal={(kind) => setQuickModalKind(kind)}
        />

        <main className="flex-1 min-w-0">
          {activePage === ActivePageView.HOME && (
            <HomeView onOpenQuickModal={(kind) => setQuickModalKind(kind)} />
          )}
          {activePage === ActivePageView.STYLE_PAGE && (
            <HomeView isStylePage onOpenQuickModal={(kind) => setQuickModalKind(kind)} />
          )}
          <Suspense fallback={<RouteLoadingFallback />}>
            {activePage === ActivePageView.SEARCH && <SearchCategoriesView />}
            {activePage === ActivePageView.ARTIST_PROFILE && <ArtistProfileView />}
            {activePage === ActivePageView.LIBRARY && <LibraryView />}
            {activePage === ActivePageView.USER_PROFILE && <UserProfileView />}
            {activePage === ActivePageView.VIDEOS && <VideosView />}
            {activePage === ActivePageView.ALBUMS && <AlbumsView />}
            {activePage === ActivePageView.PLAYLISTS && <PlaylistsView />}
            {activePage === ActivePageView.LIVE_BROADCAST && <LiveBroadcastView />}
            {activePage === ActivePageView.SOCIAL_FEED && <SocialFeedView />}
            {activePage === ActivePageView.SPOTIFY && <SpotifyView />}
            {activePage === ActivePageView.PRIVATE_CHAT && <PrivateChatRoomView />}
            {activePage === ActivePageView.ARTIST_DASHBOARD && <ArtistDashboard />}
            {activePage === ActivePageView.ADMIN_DASHBOARD && <AdminDashboard />}
            {activePage === ActivePageView.HELP_DOCS && <HelpDocumentationCentre />}
            {activePage === ActivePageView.ABOUT && <AboutView />}
          </Suspense>
        </main>

        {activePage !== ActivePageView.LIVE_BROADCAST && <RightInfoSidebar />}
      </div>

      {/* Conditional Footer: Rendered exclusively on the About page */}
      {activePage === ActivePageView.ABOUT && <Footer />}

      {/* Fixed 5-Button Mobile Bottom Navigation (Home, Search, Center Play, Library, Profile) */}
      <MobileBottomNav />

      {/* Quick Browse Modals: Playlists, Artists Directory & Albums */}
      <QuickBrowseModals
        activeModal={quickModalKind}
        onClose={handleCloseQuickModal}
        onBrowseArtistCatalog={(artistName) => {
          openArtistProfilePage(artistName);
        }}
      />

      {/* Modals: Sign In / Create Account, My Artist Profile, Quick Upload, Lyrics, Public Artist Card */}
      <AuthAndProfileModals />

      {/* Slide & Full-Screen Music Player with Playlists (shrinks to bottom when paused) */}
      <AdvancedMusicPlayer />

      {/* Advanced Theater & Minimizable HD Video Player */}
      {currentVideo && (
        <Suspense fallback={null}>
          <VideoPlayerModal />
        </Suspense>
      )}

      {/* Persistent Full-Screen & Minimizable Karaoke Studio Workspace Host */}
      {karaokeStudioSongId && (
        <Suspense fallback={null}>
          <KaraokeLyricsStudio mode="fullscreen_host" />
        </Suspense>
      )}

      {/* Dynamic Kamweflex AI Agent Guide */}
      <Suspense fallback={null}>
        <KamweflexAiAgent />
      </Suspense>

      {/* Global Confirmation Modal Before Deleting / Destructive Actions */}
      {confirmDialog && (
        <div
          onClick={() => resolveConfirmation(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="kfx-confirm-modal-title"
          className="fixed inset-0 z-[130] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181818] border border-red-500/40 p-6 shadow-2xl space-y-4 text-zinc-900 dark:text-white"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                    confirmDialog.tone === 'warning'
                      ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                      : 'bg-red-500/15 text-red-500 border border-red-500/30'
                  }`}
                >
                  <AlertCircle className="w-5 h-5" />
                </div>
                <h3
                  id="kfx-confirm-modal-title"
                  className="font-display text-base sm:text-lg font-extrabold leading-snug"
                >
                  {confirmDialog.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => resolveConfirmation(false)}
                aria-label="Cancel action"
                className="p-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed whitespace-pre-wrap break-words">
              {confirmDialog.message}
            </p>

            <div className="pt-1 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => resolveConfirmation(false)}
                className="py-2.5 px-4 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
              >
                {confirmDialog.cancelLabel || 'No'}
              </button>
              <button
                type="button"
                onClick={() => resolveConfirmation(true)}
                className={`py-2.5 px-4 rounded-xl text-white font-extrabold text-xs sm:text-sm shadow-md transition-colors cursor-pointer ${
                  confirmDialog.tone === 'warning'
                    ? 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-red-600 hover:bg-red-500'
                }`}
              >
                {confirmDialog.confirmLabel || 'Yes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Temporary Floating Toast Pop-up Notification Container (Strictly Isolated from Profile Notifications) */}
      {toasts.length > 0 && (() => {
        const isLight = effectiveColorMode === 'light';
        const activeAppearance = isLight
          ? toastPopupSettings.lightModeAppearance
          : toastPopupSettings.darkModeAppearance;
        const posClass =
          toastPopupSettings.position === 'bottom'
            ? currentTrack
              ? 'bottom-[6.5rem] sm:bottom-[6.75rem]'
              : 'bottom-4 sm:bottom-5'
            : 'top-3 sm:top-4';
        const animClass = toastPopupSettings.animationEnabled
          ? 'transition-all duration-300 ease-out'
          : '';

        const shellClass = isLight
          ? activeAppearance === 'high_contrast'
            ? 'bg-white border-zinc-900 shadow-2xl text-zinc-950'
            : activeAppearance === 'adaptive'
            ? 'bg-white/95 border-zinc-300 shadow-xl text-zinc-900'
            : 'bg-white/95 border-[#1DB954]/40 shadow-2xl backdrop-blur-xl text-zinc-900'
          : activeAppearance === 'high_contrast'
          ? 'bg-[#000000] border-[#1DB954] shadow-2xl text-white'
          : activeAppearance === 'adaptive'
          ? 'bg-[#181818]/95 border-[#282828] shadow-xl text-zinc-100'
          : 'bg-[#181818]/95 border-[#1DB954]/40 shadow-2xl backdrop-blur-xl text-zinc-100';

        const headerClass = isLight
          ? 'bg-emerald-50/90 border-emerald-200 text-emerald-700'
          : 'bg-[#000000]/90 border-[#282828] text-[#1DB954]';

        return (
          <div
            role="region"
            aria-label="Toast Pop-up Notifications"
            className={`fixed ${posClass} left-3 right-3 sm:left-auto sm:right-5 sm:w-full sm:max-w-md z-[140] pointer-events-none ${animClass}`}
          >
            <div
              className={`pointer-events-auto rounded-2xl border overflow-hidden flex flex-col max-h-[60vh] ${shellClass}`}
            >
              <div className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${headerClass}`}>
                <span className="text-[11px] font-extrabold uppercase tracking-wider">
                  Quick Alert{toasts.length > 1 ? `s (${toasts.length})` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => toasts.forEach((t) => dismissToast(t.id))}
                  className={`text-[11px] font-bold transition cursor-pointer ${
                    isLight ? 'text-zinc-600 hover:text-zinc-950' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {toasts.length > 1 ? 'Clear All' : 'Close'}
                </button>
              </div>

              <div className="p-2.5 space-y-2 overflow-y-auto">
                {toasts.map((toast) => {
                  const toneClasses = isLight
                    ? toast.tone === 'success'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : toast.tone === 'error'
                      ? 'bg-red-50 border-red-300 text-red-950'
                      : toast.tone === 'warning'
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-zinc-50 border-zinc-300 text-zinc-900'
                    : toast.tone === 'success'
                    ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
                    : toast.tone === 'error'
                    ? 'bg-red-950/90 border-red-500/40 text-red-100'
                    : toast.tone === 'warning'
                    ? 'bg-amber-950/90 border-amber-500/40 text-amber-100'
                    : 'bg-zinc-900/95 border-zinc-700 text-zinc-100';

                  const isClickable = Boolean(toast.targetPage || toast.targetTrackId);

                  return (
                    <div
                      key={toast.id}
                      onClick={() => {
                        if (!isClickable) return;
                        if (toast.targetTrackId) {
                          const found = tracks.find((tr) => tr.id === toast.targetTrackId);
                          if (found) {
                            if (found.mediaType === 'video') playVideo(found);
                            else playTrack(found);
                          }
                        }
                        if (toast.targetPage) {
                          setActivePage(toast.targetPage);
                        }
                        dismissToast(toast.id);
                      }}
                      className={`flex items-start justify-between gap-2.5 px-3.5 py-3 rounded-xl border text-xs font-semibold leading-relaxed ${toneClasses} ${animClass} ${
                        isClickable ? 'cursor-pointer hover:brightness-105' : ''
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        {toast.tone === 'success' ? (
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isLight ? 'text-emerald-600' : 'text-emerald-400'
                            }`}
                          />
                        ) : toast.tone === 'error' || toast.tone === 'warning' ? (
                          <AlertCircle
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isLight ? 'text-amber-600' : 'text-amber-400'
                            }`}
                          />
                        ) : (
                          <Info
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isLight ? 'text-cyan-600' : 'text-cyan-400'
                            }`}
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          {toast.priority && toast.priority !== 'normal' && (
                            <span
                              className={`inline-block text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                toast.priority === 'critical'
                                  ? 'bg-red-600 text-white'
                                  : 'bg-amber-500 text-zinc-950'
                              }`}
                            >
                              {toast.priority}
                            </span>
                          )}
                          <p className="whitespace-pre-wrap break-words">{toast.message}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          dismissToast(toast.id);
                        }}
                        aria-label="Dismiss notification"
                        className={`p-1 rounded-lg shrink-0 cursor-pointer ${
                          isLight
                            ? 'hover:bg-zinc-200 text-zinc-500 hover:text-zinc-900'
                            : 'hover:bg-white/10 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default function App() {
  return (
    <AppErrorBoundary>
      <PlatformProvider>
        <KamweflexShell />
      </PlatformProvider>
    </AppErrorBoundary>
  );
}

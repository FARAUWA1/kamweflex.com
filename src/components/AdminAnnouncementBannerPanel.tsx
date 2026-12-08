import React, { useState, useEffect, useMemo } from 'react';
import {
  Megaphone,
  Flame,
  Zap,
  Clock,
  Check,
  CheckCircle2,
  RotateCcw,
  Eye,
  EyeOff,
  Smartphone,
  Monitor,
  AlertCircle,
  Save,
  Palette,
  Layers,
  Send,
  HelpCircle,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { ThemeSettings } from '../types';

interface PresetItem {
  id: string;
  category: string;
  text: string;
  speed: 'slow' | 'normal' | 'fast';
  theme: 'flame' | 'sunset' | 'emerald' | 'midnight';
}

const ANNOUNCEMENT_PRESETS: PresetItem[] = [
  {
    id: 'official-hub',
    category: 'Core Branding',
    text: '🔥 Download Naija & African MP3s (320kbps) & HD Videos • Live Sync Room & Official Releases • Stream & Download Free on KAMWEFLEX.COM',
    speed: 'normal',
    theme: 'flame',
  },
  {
    id: 'new-release',
    category: 'Music Premiere',
    text: '🎉 New Music Premiere: Stream & Download This Week’s Official Verified Naija & African Hits Now on KAMWEFLEX.COM!',
    speed: 'normal',
    theme: 'flame',
  },
  {
    id: 'artist-verify',
    category: 'Artist Onboarding',
    text: '⚡ Artist Verification Open: Submit your songs for 100% verified badges, Paystack payouts, and studio syncing!',
    speed: 'slow',
    theme: 'sunset',
  },
  {
    id: 'karaoke-studio',
    category: 'Studio Features',
    text: '🎤 Karaoke Live Sync Studio: Experience real-time sliding synchronized lyrics with AI assistance live on KAMWEFLEX.COM!',
    speed: 'normal',
    theme: 'midnight',
  },
  {
    id: 'weekend-playlist',
    category: 'Playlists',
    text: '🎧 Afrobeat & Amapiano Weekend Playlist is LIVE: Stream 320kbps high-definition sound on KAMWEFLEX.COM!',
    speed: 'fast',
    theme: 'flame',
  },
  {
    id: 'system-notice',
    category: 'Platform Notice',
    text: '📢 Official Notice: Scheduled system upgrades completed. Enjoy ultra-fast streaming & unlimited downloads!',
    speed: 'slow',
    theme: 'emerald',
  },
];

const QUICK_INSERTS = [
  { label: '🔥 Flame', value: '🔥 ' },
  { label: '🎉 Party', value: '🎉 ' },
  { label: '⚡ Bolt', value: '⚡ ' },
  { label: '📢 Notice', value: '📢 ' },
  { label: '🎤 Mic', value: '🎤 ' },
  { label: '🎧 Audio', value: '🎧 ' },
  { label: '• Bullet', value: ' • ' },
  { label: '• Separator', value: ' • ' },
  { label: '320kbps', value: '(320kbps) ' },
  { label: 'KAMWEFLEX.COM', value: 'KAMWEFLEX.COM ' },
];

export const AdminAnnouncementBannerPanel: React.FC = () => {
  const {
    isAdmin,
    themeSettings,
    settingsLoaded,
    saveThemeSettings,
    pushToast,
    effectiveColorMode,
  } = usePlatform();

  const isLight = effectiveColorMode === 'light';

  // Local draft state
  const [announcementText, setAnnouncementText] = useState<string>(
    themeSettings.announcementText ||
      'Download Naija & African MP3s (320kbps) & HD Videos • Live Sync Room & Official Releases • Stream & Download Free on KAMWEFLEX.COM'
  );
  const [announcementSpeed, setAnnouncementSpeed] = useState<'slow' | 'normal' | 'fast'>(
    themeSettings.announcementSpeed || 'normal'
  );
  const [announcementEnabled, setAnnouncementEnabled] = useState<boolean>(
    themeSettings.announcementEnabled !== false
  );
  const [announcementTheme, setAnnouncementTheme] = useState<
    'flame' | 'sunset' | 'emerald' | 'midnight'
  >(themeSettings.announcementTheme || 'flame');

  // Preview options
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [isSaving, setIsSaving] = useState(false);

  // Sync with incoming platform theme changes if not dirty
  useEffect(() => {
    if (themeSettings.announcementText) {
      setAnnouncementText(themeSettings.announcementText);
    }
    if (themeSettings.announcementSpeed) {
      setAnnouncementSpeed(themeSettings.announcementSpeed);
    }
    setAnnouncementEnabled(themeSettings.announcementEnabled !== false);
    if (themeSettings.announcementTheme) {
      setAnnouncementTheme(themeSettings.announcementTheme);
    }
  }, [
    themeSettings.announcementText,
    themeSettings.announcementSpeed,
    themeSettings.announcementEnabled,
    themeSettings.announcementTheme,
  ]);

  // Dirty state detection
  const hasUnsavedChanges = useMemo(() => {
    const origText =
      themeSettings.announcementText ||
      'Download Naija & African MP3s (320kbps) & HD Videos • Live Sync Room & Official Releases • Stream & Download Free on KAMWEFLEX.COM';
    const origSpeed = themeSettings.announcementSpeed || 'normal';
    const origEnabled = themeSettings.announcementEnabled !== false;
    const origTheme = themeSettings.announcementTheme || 'flame';

    return (
      announcementText.trim() !== origText.trim() ||
      announcementSpeed !== origSpeed ||
      announcementEnabled !== origEnabled ||
      announcementTheme !== origTheme
    );
  }, [announcementText, announcementSpeed, announcementEnabled, announcementTheme, themeSettings]);

  if (!isAdmin) {
    return (
      <div className="rounded-3xl border border-red-500/30 bg-red-950/20 p-8 text-center space-y-3">
        <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
        <h3 className="text-lg font-black text-white">Access Restricted</h3>
        <p className="text-sm text-zinc-400 max-w-md mx-auto">
          The Top Header Announcement Panel is strictly reserved for verified administrators of
          KAMWEFLEX.COM.
        </p>
      </div>
    );
  }

  const handleInsertQuick = (snippet: string) => {
    setAnnouncementText((prev) => (prev ? `${prev}${snippet}` : snippet));
  };

  const handleApplyPreset = (preset: PresetItem) => {
    setAnnouncementText(preset.text);
    setAnnouncementSpeed(preset.speed);
    setAnnouncementTheme(preset.theme);
    pushToast(`Loaded preset: "${preset.category}"`, 'info');
  };

  const handleResetToDefault = () => {
    setAnnouncementText(
      'Download Naija & African MP3s (320kbps) & HD Videos • Live Sync Room & Official Releases • Stream & Download Free on KAMWEFLEX.COM'
    );
    setAnnouncementSpeed('normal');
    setAnnouncementEnabled(true);
    setAnnouncementTheme('flame');
  };

  const handleDiscardChanges = () => {
    setAnnouncementText(
      themeSettings.announcementText ||
        'Download Naija & African MP3s (320kbps) & HD Videos • Live Sync Room & Official Releases • Stream & Download Free on KAMWEFLEX.COM'
    );
    setAnnouncementSpeed(themeSettings.announcementSpeed || 'normal');
    setAnnouncementEnabled(themeSettings.announcementEnabled !== false);
    setAnnouncementTheme(themeSettings.announcementTheme || 'flame');
    pushToast('Discarded unsaved announcement changes.', 'info');
  };

  const handleSaveAndBroadcast = async () => {
    if (!settingsLoaded) {
      pushToast('Settings are still loading. Please try again in a second.', 'warning');
      return;
    }

    const cleanText = announcementText.trim();
    if (!cleanText && announcementEnabled) {
      pushToast('Please enter announcement text or disable the banner.', 'warning');
      return;
    }

    setIsSaving(true);
    try {
      const updatedTheme: ThemeSettings = {
        ...themeSettings,
        announcementText: cleanText,
        announcementSpeed,
        announcementEnabled,
        announcementTheme,
      };

      await saveThemeSettings(updatedTheme, true);
      pushToast('Top header announcement broadcast live across KAMWEFLEX.COM!', 'success');
    } catch (err) {
      console.error('Failed to broadcast announcement:', err);
      pushToast('Failed to save announcement. Please check your network.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Preview styling class helper
  const getBannerThemeClasses = (t: 'flame' | 'sunset' | 'emerald' | 'midnight') => {
    switch (t) {
      case 'sunset':
        return 'bg-gradient-to-r from-amber-900 via-amber-600 to-yellow-500 text-white';
      case 'emerald':
        return 'bg-gradient-to-r from-emerald-950 via-emerald-700 to-teal-500 text-white';
      case 'midnight':
        return 'bg-gradient-to-r from-zinc-950 via-zinc-900 to-cyan-950 text-cyan-100 border-b border-cyan-500/40';
      case 'flame':
      default:
        return 'bg-gradient-to-r from-[#9A3412] via-[#EA580C] to-[#F97316] text-white';
    }
  };

  const getSpeedAnimationClass = (s: 'slow' | 'normal' | 'fast') => {
    switch (s) {
      case 'fast':
        return 'animate-announcement-marquee-fast';
      case 'slow':
        return 'animate-announcement-marquee-slow';
      case 'normal':
      default:
        return 'animate-announcement-marquee';
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Panel Header & Broadcast Status */}
      <div
        className={`rounded-3xl border p-5 sm:p-6 transition-colors ${
          isLight
            ? 'bg-white border-zinc-200 shadow-sm'
            : 'bg-zinc-900/90 border-zinc-800 text-white shadow-xl'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 text-white flex items-center justify-center shadow-md shadow-orange-500/20 shrink-0">
              <Megaphone className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                  Top Announcement Banner
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-500/20 text-orange-400 border border-orange-500/30">
                  Admin Control
                </span>
                {announcementEnabled ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Live on Site
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-zinc-500/20 text-zinc-400 border border-zinc-500/30">
                    <EyeOff className="w-3 h-3" />
                    Hidden / Inactive
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-zinc-400 mt-1 leading-relaxed">
                Configure the sliding right-to-left marquee ticker broadcasted across the header of
                all Kamweflex visitors. Control text, marquee scrolling speed, and visual styling.
              </p>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            {hasUnsavedChanges && (
              <button
                type="button"
                onClick={handleDiscardChanges}
                disabled={isSaving}
                className="px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold transition cursor-pointer"
              >
                Discard
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSaveAndBroadcast()}
              disabled={isSaving}
              className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-lg transition active:scale-95 cursor-pointer ${
                hasUnsavedChanges
                  ? 'bg-gradient-to-r from-orange-500 via-amber-500 to-yellow-500 text-zinc-950 hover:brightness-110 shadow-orange-500/30 animate-pulse'
                  : 'bg-orange-500 hover:bg-orange-400 text-zinc-950'
              }`}
            >
              {isSaving ? (
                <>
                  <Save className="w-4 h-4 animate-spin" />
                  <span>Broadcasting...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Broadcast Live</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Unsaved Changes Banner */}
        {hasUnsavedChanges && (
          <div className="mt-4 pt-3 border-t border-amber-500/30 flex items-center justify-between text-xs text-amber-400">
            <span className="flex items-center gap-1.5 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              You have unsaved announcement changes. Click &quot;Broadcast Live&quot; to push updates
              to all visitors.
            </span>
          </div>
        )}
      </div>

      {/* 2. Interactive Real-Time Live Ticker Preview */}
      <div
        className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${
          isLight
            ? 'bg-white border-zinc-200 shadow-sm'
            : 'bg-zinc-900/90 border-zinc-800 text-white'
        }`}
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-orange-400" />
              <span>Real-Time Marquee Ticker Preview</span>
            </h3>
            <span className="text-[11px] text-zinc-500">(Updates instantly as you type)</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-zinc-400 mr-1 hidden sm:inline">
              Preview Mode:
            </span>
            <button
              type="button"
              onClick={() => setPreviewDevice('desktop')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 border transition cursor-pointer ${
                previewDevice === 'desktop'
                  ? 'bg-orange-500 text-white border-orange-600'
                  : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('mobile')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 border transition cursor-pointer ${
                previewDevice === 'mobile'
                  ? 'bg-orange-500 text-white border-orange-600'
                  : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile Simulation</span>
            </button>
          </div>
        </div>

        {/* Live Container Preview Simulation */}
        <div
          className={`mx-auto rounded-2xl overflow-hidden border border-zinc-700/80 shadow-2xl transition-all duration-300 ${
            previewDevice === 'mobile' ? 'max-w-[420px]' : 'w-full'
          }`}
        >
          {/* Simulated Browser Bar */}
          <div className="bg-zinc-950 px-3 py-1.5 border-b border-zinc-800 flex items-center justify-between text-[11px] text-zinc-500 font-mono">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500/80 inline-block" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 inline-block" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block" />
              <span className="ml-2 truncate">kamweflex.com/header-banner</span>
            </div>
            <span className="text-[10px] text-orange-400 font-bold">
              Speed:{' '}
              {announcementSpeed === 'fast'
                ? '15s (Fast)'
                : announcementSpeed === 'slow'
                ? '38s (Slow)'
                : '26s (Normal)'}
            </span>
          </div>

          {/* Actual Banner Ticker Component Markup */}
          <div
            className={`w-full ${getBannerThemeClasses(
              announcementTheme
            )} px-2.5 sm:px-4 py-2 flex items-center justify-between gap-2 overflow-hidden shadow-inner relative select-none`}
          >
            {/* Right-to-Left Infinite Scrolling Ticker Track (Unobstructed 100% Full Width) */}
            <div className="flex-1 overflow-hidden relative marquee-pause-hover min-w-0">
              <div className={getSpeedAnimationClass(announcementSpeed)}>
                <div className="flex items-center gap-8 pr-8 text-xs font-bold tracking-wide">
                  <span>{announcementText || 'Your announcement message will slide here...'}</span>
                  <span className="text-amber-300 font-extrabold">•</span>
                  <span>{announcementText || 'Your announcement message will slide here...'}</span>
                  <span className="text-amber-300 font-extrabold">•</span>
                </div>
                <div
                  className="flex items-center gap-8 pr-8 text-xs font-bold tracking-wide"
                  aria-hidden="true"
                >
                  <span>{announcementText || 'Your announcement message will slide here...'}</span>
                  <span className="text-amber-300 font-extrabold">•</span>
                  <span>{announcementText || 'Your announcement message will slide here...'}</span>
                  <span className="text-amber-300 font-extrabold">•</span>
                </div>
              </div>
            </div>

            {/* Status indicator right side */}
            <div className="shrink-0 z-10 hidden sm:flex items-center">
              <span className="text-[10px] font-bold bg-black/35 px-2 py-0.5 rounded-full border border-white/15">
                Hover to Pause
              </span>
            </div>
          </div>
        </div>

        <div className="text-[11px] text-zinc-400 flex items-center justify-between flex-wrap gap-2">
          <span>
            💡 Hover your cursor over the preview banner above to audition the interactive{' '}
            <strong>pause-on-hover</strong> behavior listeners experience.
          </span>
          <span>
            Current text length: <strong>{announcementText.length} characters</strong> (Recommended:{' '}
            60–250)
          </span>
        </div>
      </div>

      {/* 3. Text Input & Quick Tools */}
      <div
        className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${
          isLight
            ? 'bg-white border-zinc-200 shadow-sm'
            : 'bg-zinc-900/90 border-zinc-800 text-white'
        }`}
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <label className="text-sm font-black flex items-center gap-1.5">
            <Megaphone className="w-4 h-4 text-orange-500" />
            <span>Announcement Ticker Text</span>
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAnnouncementText('')}
              className="text-[11px] text-zinc-400 hover:text-red-400 transition cursor-pointer font-bold"
            >
              Clear Text
            </button>
            <span className="text-zinc-600">|</span>
            <button
              type="button"
              onClick={handleResetToDefault}
              className="text-[11px] text-orange-400 hover:text-orange-300 transition cursor-pointer font-bold"
            >
              Reset to Default
            </button>
          </div>
        </div>

        <textarea
          rows={3}
          value={announcementText}
          onChange={(e) => setAnnouncementText(e.target.value)}
          placeholder="e.g. Download Naija & African MP3s (320kbps) & HD Videos • Live Sync Room & Official Releases • Stream Free on KAMWEFLEX.COM"
          className={`w-full px-4 py-3 rounded-2xl border text-xs sm:text-sm font-medium leading-relaxed focus:outline-none focus:border-orange-500 transition resize-none ${
            isLight
              ? 'bg-zinc-50 border-zinc-300 text-zinc-900'
              : 'bg-zinc-950 border-zinc-800 text-white'
          }`}
        />

        {/* Quick Inserts Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-zinc-400">
              Quick Insert Emojis &amp; Separators:
            </span>
            <span className="text-[11px] text-zinc-500">Click to append to your message</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_INSERTS.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleInsertQuick(item.value)}
                className={`text-xs px-2.5 py-1 rounded-xl border font-bold transition active:scale-95 cursor-pointer ${
                  isLight
                    ? 'bg-zinc-100 hover:bg-zinc-200 border-zinc-300 text-zinc-800'
                    : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. Marquee Speed & Animation Controls */}
      <div
        className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${
          isLight
            ? 'bg-white border-zinc-200 shadow-sm'
            : 'bg-zinc-900/90 border-zinc-800 text-white'
        }`}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black flex items-center gap-2">
            <Clock className="w-4 h-4 text-orange-500" />
            <span>Marquee Scrolling Speed (Right-to-Left Ticker)</span>
          </h3>
          <span className="text-[11px] text-zinc-500">CSS Hardware-Accelerated Smooth Marquee</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Slow Option */}
          <div
            onClick={() => setAnnouncementSpeed('slow')}
            className={`p-4 rounded-2xl border-2 transition cursor-pointer relative ${
              announcementSpeed === 'slow'
                ? 'border-orange-500 bg-orange-500/10 shadow-md shadow-orange-500/10'
                : isLight
                ? 'border-zinc-200 bg-zinc-50 hover:border-zinc-300'
                : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
                <Clock className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">
                38s Duration
              </span>
            </div>
            <h4 className="font-black text-sm text-zinc-900 dark:text-white">Slow &amp; Relaxed</h4>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
              Extended 38-second cycle. Ideal for detailed, multi-sentence announcements, legal
              notices, or longer promotional announcements.
            </p>
            {announcementSpeed === 'slow' && (
              <div className="mt-3 inline-flex items-center gap-1 text-xs font-black text-orange-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Selected Speed</span>
              </div>
            )}
          </div>

          {/* Normal Option (Recommended) */}
          <div
            onClick={() => setAnnouncementSpeed('normal')}
            className={`p-4 rounded-2xl border-2 transition cursor-pointer relative ${
              announcementSpeed === 'normal'
                ? 'border-orange-500 bg-orange-500/10 shadow-md shadow-orange-500/10'
                : isLight
                ? 'border-zinc-200 bg-zinc-50 hover:border-zinc-300'
                : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-2 rounded-xl bg-orange-500/20 text-orange-400">
                <Flame className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30">
                26s (Default)
              </span>
            </div>
            <h4 className="font-black text-sm text-zinc-900 dark:text-white">
              Normal (Recommended)
            </h4>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
              Balanced 26-second cycle. Natural scrolling velocity that ensures visitors can easily
              read release titles and platform features at a glance.
            </p>
            {announcementSpeed === 'normal' && (
              <div className="mt-3 inline-flex items-center gap-1 text-xs font-black text-orange-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Selected Speed</span>
              </div>
            )}
          </div>

          {/* Fast Option */}
          <div
            onClick={() => setAnnouncementSpeed('fast')}
            className={`p-4 rounded-2xl border-2 transition cursor-pointer relative ${
              announcementSpeed === 'fast'
                ? 'border-orange-500 bg-orange-500/10 shadow-md shadow-orange-500/10'
                : isLight
                ? 'border-zinc-200 bg-zinc-50 hover:border-zinc-300'
                : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-2 rounded-xl bg-red-500/20 text-red-400">
                <Zap className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">
                15s Duration
              </span>
            </div>
            <h4 className="font-black text-sm text-zinc-900 dark:text-white">Fast &amp; Urgent</h4>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
              Rapid 15-second cycle. High-energy velocity suited for breaking music drops, live radio
              premiere countdowns, and flash notifications.
            </p>
            {announcementSpeed === 'fast' && (
              <div className="mt-3 inline-flex items-center gap-1 text-xs font-black text-orange-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Selected Speed</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 5. Banner Visibility & Color Theme */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Visibility Switch */}
        <div
          className={`rounded-3xl border p-5 sm:p-6 space-y-3 ${
            isLight
              ? 'bg-white border-zinc-200 shadow-sm'
              : 'bg-zinc-900/90 border-zinc-800 text-white'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black flex items-center gap-2">
              <Eye className="w-4 h-4 text-orange-500" />
              <span>Banner Visibility Switch</span>
            </h3>
            <span
              className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full border ${
                announcementEnabled
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  : 'bg-zinc-800 text-zinc-400 border-zinc-700'
              }`}
            >
              {announcementEnabled ? 'Active (Live)' : 'Paused (Hidden)'}
            </span>
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            When active, the announcement ticker appears permanently pinned to the top of
            KAMWEFLEX.COM on mobile and desktop. Turn off to hide without deleting your draft text.
          </p>

          <button
            type="button"
            onClick={() => setAnnouncementEnabled((prev) => !prev)}
            className={`w-full py-3 px-4 rounded-2xl text-xs sm:text-sm font-black border flex items-center justify-center gap-2.5 transition active:scale-98 cursor-pointer ${
              announcementEnabled
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                : 'bg-zinc-800 hover:bg-zinc-750 text-zinc-300 border-zinc-700'
            }`}
          >
            {announcementEnabled ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Banner Is Live on Site (Click to Pause / Hide)</span>
              </>
            ) : (
              <>
                <EyeOff className="w-4 h-4 text-zinc-400" />
                <span>Banner Is Hidden (Click to Turn On &amp; Broadcast)</span>
              </>
            )}
          </button>
        </div>

        {/* Color Theme Selector */}
        <div
          className={`rounded-3xl border p-5 sm:p-6 space-y-3 ${
            isLight
              ? 'bg-white border-zinc-200 shadow-sm'
              : 'bg-zinc-900/90 border-zinc-800 text-white'
          }`}
        >
          <h3 className="text-sm font-black flex items-center gap-2">
            <Palette className="w-4 h-4 text-orange-500" />
            <span>Banner Background Accent Theme</span>
          </h3>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Choose the visual gradient tone for the ticker background strip:
          </p>

          <div className="grid grid-cols-2 gap-2 pt-1">
            {[
              {
                id: 'flame',
                name: 'Kamweflex Flame',
                badge: 'Default',
                class: 'bg-gradient-to-r from-[#9A3412] to-[#F97316]',
              },
              {
                id: 'sunset',
                name: 'Golden Sunset',
                badge: 'Gold',
                class: 'bg-gradient-to-r from-amber-900 to-yellow-500',
              },
              {
                id: 'emerald',
                name: 'Emerald Verified',
                badge: 'Green',
                class: 'bg-gradient-to-r from-emerald-950 to-teal-500',
              },
              {
                id: 'midnight',
                name: 'Cyber Midnight',
                badge: 'Cyan',
                class: 'bg-gradient-to-r from-zinc-950 to-cyan-950',
              },
            ].map((th) => (
              <button
                key={th.id}
                type="button"
                onClick={() =>
                  setAnnouncementTheme(th.id as 'flame' | 'sunset' | 'emerald' | 'midnight')
                }
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                  announcementTheme === th.id
                    ? 'border-orange-500 ring-2 ring-orange-500/20 bg-orange-500/10'
                    : isLight
                    ? 'border-zinc-200 hover:border-zinc-300'
                    : 'border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-4 h-4 rounded-full ${th.class} shrink-0 shadow-sm`} />
                  <span className="text-xs font-bold truncate text-zinc-800 dark:text-zinc-200">
                    {th.name}
                  </span>
                </div>
                {announcementTheme === th.id && (
                  <Check className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 6. One-Click Announcement Presets */}
      <div
        className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${
          isLight
            ? 'bg-white border-zinc-200 shadow-sm'
            : 'bg-zinc-900/90 border-zinc-800 text-white'
        }`}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black flex items-center gap-2">
            <Layers className="w-4 h-4 text-orange-500" />
            <span>1-Click Official Platform Announcement Presets</span>
          </h3>
          <span className="text-[11px] text-zinc-500">Quickly load curated templates</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ANNOUNCEMENT_PRESETS.map((preset) => (
            <div
              key={preset.id}
              className={`p-3.5 rounded-2xl border transition flex flex-col justify-between gap-3 ${
                isLight
                  ? 'bg-zinc-50 border-zinc-200 hover:border-orange-300'
                  : 'bg-zinc-950/70 border-zinc-800/80 hover:border-orange-500/40'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-orange-400">
                    {preset.category}
                  </span>
                  <div className="flex items-center gap-1 text-[10px] font-mono text-zinc-500">
                    <span>Speed: {preset.speed}</span>
                    <span>•</span>
                    <span className="capitalize">{preset.theme}</span>
                  </div>
                </div>
                <p className="text-xs font-medium line-clamp-2 text-zinc-300">{preset.text}</p>
              </div>

              <div className="flex items-center justify-end pt-1">
                <button
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="px-3 py-1 rounded-xl text-xs font-black bg-orange-500/20 hover:bg-orange-500 text-orange-300 hover:text-zinc-950 border border-orange-500/30 transition active:scale-95 cursor-pointer"
                >
                  Load Template
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 7. Bottom Broadcast Call To Action Footer */}
      <div
        className={`rounded-3xl border p-5 flex flex-col sm:flex-row items-center justify-between gap-4 ${
          isLight
            ? 'bg-orange-50 border-orange-200 text-zinc-900'
            : 'bg-gradient-to-r from-orange-950/40 via-zinc-900 to-amber-950/40 border-orange-500/30 text-white'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-500 text-zinc-950 flex items-center justify-center font-black shrink-0">
            <Send className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-black text-sm">Ready to broadcast this announcement?</h4>
            <p className="text-xs text-zinc-400">
              Changes take effect immediately for all active listeners without requiring a page
              refresh.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          {hasUnsavedChanges && (
            <button
              type="button"
              onClick={handleDiscardChanges}
              disabled={isSaving}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-bold transition cursor-pointer"
            >
              Discard Changes
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSaveAndBroadcast()}
            disabled={isSaving}
            className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-zinc-950 font-black text-xs sm:text-sm shadow-lg shadow-orange-500/20 transition active:scale-95 cursor-pointer flex items-center justify-center gap-2"
          >
            {isSaving ? (
              <>
                <Save className="w-4 h-4 animate-spin" />
                <span>Broadcasting...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Save &amp; Broadcast Live</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

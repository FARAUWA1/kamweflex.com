import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  Coins,
  Compass,
  FileText,
  Headphones,
  Info,
  Mail,
  Music2,
  Radio,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../firebase';
import { usePlatform } from '../context/PlatformContext';
import { ActivePageView, ArtistSectionTab } from '../types';
import { ResilientImage } from './ResilientImage';

export const AboutView: React.FC = () => {
  const {
    firebaseUser,
    currentProfile,
    setActivePage,
    openHelpDoc,
    openLiveBroadcastPage,
    openArtistDashboard,
    themeSettings,
    wsConnected,
  } = usePlatform();

  const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;

  const platformPillars = [
    {
      icon: Headphones,
      title: 'High-Fidelity Music Streaming & Downloads',
      body: 'Stream and download Afrobeats, Gospel, Hip-Hop & Rap, Amapiano, Hit Music, DJ Mixtapes, and Michika Traditional Cultural Music at 320kbps studio clarity.',
      accent: 'text-[#15803D] dark:text-[#1DB954]',
      border: 'border-[#1DB954]/30',
    },
    {
      icon: Video,
      title: 'HD Music Videos & Visual Releases',
      body: 'Watch official music videos in an adaptive theater and mini-player experience built seamlessly alongside audio tracks and albums.',
      accent: 'text-[#D97706] dark:text-[#FFD000]',
      border: 'border-[#FFD000]/30',
    },
    {
      icon: Radio,
      title: 'Live TV & Real-Time Synchronization',
      body: 'Join artists live on Kamweflex Live TV in portrait discovery stages or tune into Live Synchronization sessions to listen and interact together in real time.',
      accent: 'text-rose-500 dark:text-rose-400',
      border: 'border-rose-500/30',
    },
    {
      icon: Coins,
      title: 'KM Coin Creator Economy',
      body: 'Artists retain ownership of their catalog while earning KM Coin royalties from streams, downloads, and live broadcast gifts with transparent wallet tracking.',
      accent: 'text-[#15803D] dark:text-[#1DB954]',
      border: 'border-[#1DB954]/30',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-6 pb-20 md:pb-8">
      {/* Top Navigation & Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setActivePage(ActivePageView.HOME)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-zinc-100 dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954] text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
          <span>Back to Home</span>
        </button>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-[#181818] border border-emerald-200 dark:border-[#282828] text-xs font-extrabold text-[#15803D] dark:text-[#1DB954]">
          <Info className="w-3.5 h-3.5" />
          <span>About Kamweflex</span>
        </div>
      </div>

      {/* Hero / Brand Overview Card */}
      <section className="relative overflow-hidden rounded-3xl border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-5 sm:p-8 shadow-xl space-y-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#1DB954]/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-64 h-64 rounded-full bg-[#FFD000]/10 blur-3xl"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-[#1DB954]/75 bg-black shadow-lg shrink-0">
            <ResilientImage
              src={BRAND_LOGO_URL}
              kind="logo"
              alt="Kamweflex"
              className="w-full h-full object-contain"
            />
          </div>

          <div className="space-y-1.5 min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-zinc-900 dark:text-white">
              <span>Kamwe</span>
              <span className="text-[#15803D] dark:text-[#1DB954]">flex</span>
              <span className="text-zinc-500 dark:text-[#B3B3B3] font-bold text-lg sm:text-xl ml-2">
                .com
              </span>
            </h1>
            <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-[#FFD000]">
              {themeSettings.brandTagline || 'MUSIC UPLOAD & DOWNLOAD HUB'}
            </p>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-[#B3B3B3] leading-relaxed max-w-2xl">
              Kamweflex.com is Africa&apos;s premier music platform for 320kbps MP3 audio downloads,
              Michika cultural heritage, Naija hits, HD music videos, real-time Live TV broadcasts,
              and independent artist uploads.
            </p>
          </div>
        </div>

        {/* Verified Trust & Platform Status Badges */}
        <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-[#242424] border border-emerald-200/80 dark:border-[#282828] text-[#15803D] dark:text-[#1DB954] text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>320kbps Certified</span>
          </span>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-[#242424] border border-emerald-200/80 dark:border-[#282828] text-[#15803D] dark:text-[#1ED760] text-xs font-bold">
            <span
              className={`w-2 h-2 rounded-full ${
                wsConnected || isOnline ? 'bg-[#1DB954]' : 'bg-zinc-400'
              }`}
            />
            <span>{wsConnected ? 'Live Sync' : 'Cloud Sync'}</span>
          </span>

          {themeSettings.michikaHeritageBadge && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 dark:bg-[#242424] border border-amber-200/80 dark:border-[#FFD000]/30 text-amber-800 dark:text-[#FFD000] text-xs font-bold">
              <Music2 className="w-3.5 h-3.5" />
              <span>Michika Cultural Heritage</span>
            </span>
          )}
        </div>
      </section>

      {/* Platform Features & Cultural Mission */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Music2 className="w-4.5 h-4.5 text-[#15803D] dark:text-[#1DB954]" />
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
            What Kamweflex Delivers
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {platformPillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className={`rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:${pillar.border} p-4 sm:p-5 space-y-2 shadow-sm`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] flex items-center justify-center shrink-0">
                    <Icon className={`w-4.5 h-4.5 ${pillar.accent}`} />
                  </div>
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-zinc-900 dark:text-white leading-snug">
                    {pillar.title}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-[#B3B3B3] leading-relaxed">
                  {pillar.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Helpful Resources & Quick Destinations */}
      <section className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
            Explore &amp; Resources
          </h2>
          <p className="text-xs text-zinc-500 dark:text-[#B3B3B3] mt-0.5">
            Learn how Kamweflex works, browse categories, or connect with platform support.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => openHelpDoc('getting-started')}
            className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <BookOpen className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                Documentation &amp; Help
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                Guides for listeners &amp; artists
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openHelpDoc('privacy-and-security')}
            className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <FileText className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                Copyright &amp; Security
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                Rights &amp; moderation policy
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (firebaseUser) {
                openArtistDashboard(currentProfile?.uid, ArtistSectionTab.MESSAGES_NOTICES);
              } else {
                openHelpDoc('contact-support');
              }
            }}
            className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <Mail className="w-4 h-4 text-[#D97706] dark:text-[#FFD000] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                Support &amp; Enquiries
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                Reach Kamweflex assistance
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.SEARCH)}
            className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <Compass className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                Browse Categories
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                Afrobeats, Gospel, Michika &amp; more
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => openLiveBroadcastPage()}
            className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#282828] hover:border-rose-500/60 flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <Radio className="w-4 h-4 text-rose-500 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                Kamweflex Live TV
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] truncate">
                Watch live artist sessions
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.HOME)}
            className="p-3.5 rounded-2xl bg-[#1DB954]/10 border border-[#1DB954]/45 hover:border-[#1DB954] flex items-center gap-2.5 text-left cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#15803D] dark:text-[#1DB954] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                Back to Home
              </div>
              <div className="text-[11px] text-zinc-600 dark:text-[#B3B3B3] truncate">
                Return to main music feed
              </div>
            </div>
          </button>
        </div>
      </section>
    </div>
  );
};

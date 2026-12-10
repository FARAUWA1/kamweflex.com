import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  FileText,
  Info,
  Mail,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../firebase';
import { ResilientImage } from './ResilientImage';
import { usePlatform } from '../context/PlatformContext';
import { ActivePageView, ArtistSectionTab } from '../types';
import {
  AndroidApkServerInfo,
  downloadAndroidApkFile,
  fetchAndroidApkInfo,
  isExplicitExternalApkUrl,
  isLocalApkPath,
  isRunningInsideIframe,
  resolveDashboardApkUrl,
} from '../utils/apkDownload';

export const Footer: React.FC = () => {
  const {
    firebaseUser,
    currentProfile,
    setActivePage,
    openArtistDashboard,
    openHelpDoc,
    themeSettings,
    masterControls,
    wsConnected,
    pushToast,
  } = usePlatform();

  const [apkInfo, setApkInfo] = useState<AndroidApkServerInfo | null>(null);
  useEffect(() => {
    let active = true;
    fetchAndroidApkInfo()
      .then((data) => {
        if (active && data) setApkInfo(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const footerApkUrl = resolveDashboardApkUrl(masterControls.androidApkUrl, apkInfo);
  const footerApkVersion = String(
    apkInfo?.versionName || masterControls.androidApkVersion || '2.5.1'
  ).trim();
  const footerApkReady =
    Boolean(footerApkUrl) &&
    (isExplicitExternalApkUrl(masterControls.androidApkUrl) || apkInfo?.available !== false);
  const isOnyx = themeSettings.footerStyle === 'deep_onyx';

  return (
    <footer
      className={`mt-12 border-t border-zinc-200 dark:border-[#282828] pb-28 ${
        isOnyx
          ? 'bg-[#000000] text-zinc-200'
          : 'bg-white dark:bg-[#181818] text-zinc-700 dark:text-[#B3B3B3]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-6 space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Concise Brand Summary */}
          <div className="md:col-span-7 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl overflow-hidden border border-[#1DB954]/80 bg-black shrink-0">
                <ResilientImage
                  src={BRAND_LOGO_URL}
                  kind="logo"
                  alt="Kamweflex"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <div className="font-display text-lg font-extrabold leading-none">
                  <span className={isOnyx ? 'text-white' : 'text-zinc-900 dark:text-white'}>Kamwe</span>
                  <span className="text-[#15803D] dark:text-[#1DB954]">flex</span>
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]/75 mt-0.5">
                  {themeSettings.brandTagline || 'MUSIC UPLOAD & DOWNLOAD HUB'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-[#242424] border border-emerald-200/80 dark:border-[#282828] text-[#15803D] dark:text-[#1DB954] text-xs font-bold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>320kbps Certified</span>
              </span>

              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-[#242424] border border-emerald-200/80 dark:border-[#282828] text-[#15803D] dark:text-[#1ED760] text-xs font-bold">
                <span
                  className={`w-2 h-2 rounded-full ${
                    wsConnected || typeof navigator === 'undefined' || navigator.onLine
                      ? 'bg-[#1DB954]'
                      : 'bg-zinc-400'
                  }`}
                />
                <span>{wsConnected ? 'Live Sync' : 'Cloud Sync'}</span>
              </span>
            </div>
          </div>

          {/* LEGAL & SUPPORT Column */}
          <div className="md:col-span-5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-zinc-900 dark:text-white">
              <Info className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
              <span>LEGAL &amp; SUPPORT</span>
            </div>
            <ul className="space-y-2.5 text-xs sm:text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => openHelpDoc('getting-started')}
                  className="inline-flex items-center gap-2 font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>Documentation &amp; Help Centre</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openHelpDoc('privacy-and-security')}
                  className="inline-flex items-center gap-2 hover:text-[#1DB954] cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                  <span>DMCA &amp; Copyright Policy</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setActivePage(ActivePageView.ABOUT);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 hover:text-[#1DB954] cursor-pointer"
                >
                  <Info className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                  <span>About Kamweflex.com</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    if (firebaseUser) {
                      openArtistDashboard(currentProfile?.uid, ArtistSectionTab.MESSAGES_NOTICES);
                    } else {
                      openHelpDoc('contact-support');
                    }
                  }}
                  className="inline-flex items-center gap-2 hover:text-[#1DB954] cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
                  <span>Contact Support &amp; Enquiries</span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="inline-flex items-center gap-1.5 font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
                >
                  <ArrowUp className="w-4 h-4" />
                  <span>Back to Top of Page</span>
                </button>
              </li>
              <li>
                <a
                  href={footerApkReady ? footerApkUrl : '#apk-unavailable'}
                  download={footerApkReady ? 'Kamweflex-Android.apk' : undefined}
                  onClick={async (e) => {
                    if (!footerApkReady) {
                      e.preventDefault();
                      pushToast(
                        'APK package is hosted separately from Firebase Hosting. Configure an external release link in Admin Master Controls or download from the backend server.',
                        'warning'
                      );
                      return;
                    }
                    if (isRunningInsideIframe() || isLocalApkPath(footerApkUrl)) {
                      e.preventDefault();
                      const res = await downloadAndroidApkFile(footerApkUrl, 'Kamweflex-Android.apk');
                      if (res === 'unavailable') {
                        pushToast('APK binary is not hosted on this static domain yet.', 'warning');
                      }
                    }
                  }}
                  className="inline-flex items-center gap-2 font-extrabold text-[#15803D] dark:text-[#1DB954] hover:underline cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>Download Android App (APK v{footerApkVersion})</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="pt-6 border-t border-zinc-200/80 dark:border-[#282828] text-center space-y-1.5">
          <div className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
            © 2026 Kamweflex.com. All Rights Reserved.
          </div>
          <div className="text-[11px] font-mono-num text-zinc-400 dark:text-[#7A7A7A]">
            {themeSettings.customFooterTagline ||
              'Empowering African Musicians & Michika Cultural Sound • High Fidelity MP3 Server'}
          </div>
        </div>
      </div>
    </footer>
  );
};

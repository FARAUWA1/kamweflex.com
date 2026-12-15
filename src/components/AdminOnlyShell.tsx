import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Lock,
  LogOut,
  Mail,
  Pause,
  Play,
  ShieldCheck,
  X,
} from 'lucide-react';
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { AdminDashboard } from './AdminDashboard';
import { ResilientImage } from './ResilientImage';
import { PlatformProvider, usePlatform } from '../context/PlatformContext';
import { auth, resolvePlayableMediaUrl, sanitizeKamweflexText } from '../firebase';
import { formatNairaFromCoins } from '../types';

interface KamweflexAdminNativeBridge {
  requestGoogleSignIn?: () => void;
  saveBase64Download?: (base64Data: string, fileName: string, mimeType: string) => void;
}

declare global {
  interface Window {
    KamweflexAdminNative?: KamweflexAdminNativeBridge;
    __onKamweflexNativeGoogleToken?: (idToken: string) => void;
    __KAMWEFLEX_ADMIN_ONLY__?: boolean;
  }
}

class AdminOnlyErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    const raw = error instanceof Error ? error.message : String(error);
    return { hasError: true, message: raw };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#121212] text-white flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-3xl bg-[#181818] border border-red-500/40 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-red-400 font-extrabold text-base">
              <AlertCircle className="w-5 h-5" />
              <span>Kamweflex Admin Recovery</span>
            </div>
            <p className="text-xs text-zinc-300 break-words font-mono bg-black/40 p-3 rounded-xl">
              {sanitizeKamweflexText(this.state.message)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-xs font-extrabold text-black cursor-pointer"
            >
              Reload Admin Panel
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const AdminSignInCard: React.FC = () => {
  const { signInWithEmail, signInWithGoogle, requestPasswordReset, pushToast } = usePlatform();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetMode, setResetMode] = useState(false);

  useEffect(() => {
    window.__onKamweflexNativeGoogleToken = async (idToken: string) => {
      if (!idToken) return;
      setBusy(true);
      try {
        const cred = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, cred);
        pushToast('Signed in with Kamweflex Google Admin account', 'success');
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Google sign-in failed.';
        pushToast(sanitizeKamweflexText(raw), 'error');
      } finally {
        setBusy(false);
      }
    };
    return () => {
      delete window.__onKamweflexNativeGoogleToken;
    };
  }, [pushToast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      pushToast('Enter your administrator email.', 'warning');
      return;
    }
    setBusy(true);
    try {
      if (resetMode) {
        await requestPasswordReset(email.trim());
        setResetMode(false);
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleClick = async () => {
    if (window.KamweflexAdminNative?.requestGoogleSignIn) {
      setBusy(true);
      window.KamweflexAdminNative.requestGoogleSignIn();
      window.setTimeout(() => setBusy(false), 6000);
      return;
    }
    setBusy(true);
    try {
      await signInWithGoogle();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#121212] text-white flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-3xl bg-[#181818] border border-zinc-800 p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex flex-col items-center text-center space-y-2.5">
          <ResilientImage
            kind="logo"
            alt="Kamweflex Admin"
            loading="eager"
            className="w-16 h-16 rounded-2xl object-cover border border-orange-500/40 shadow-lg"
          />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-orange-600/20 border border-orange-500/40 text-orange-400 text-[10px] font-black uppercase tracking-wider">
            <ShieldCheck className="w-3 h-3" />
            <span>Kamweflex Admin Panel Only</span>
          </span>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight">Kamweflex Control Center</h1>
          <p className="text-xs text-zinc-400">
            Sign in with your verified administrator account to access live platform controls.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1">Administrator Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@kamweflex.com"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#121212] border border-zinc-700 focus:border-[#1DB954] text-sm text-white outline-none"
              />
            </div>
          </div>

          {!resetMode && (
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#121212] border border-zinc-700 focus:border-[#1DB954] text-sm text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl kfx-neon-btn text-black font-extrabold text-sm shadow-lg transition cursor-pointer disabled:opacity-60"
          >
            {busy
              ? 'Verifying Credentials...'
              : resetMode
              ? 'Send Password Reset Email'
              : 'Sign In to Admin Panel'}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => setResetMode((prev) => !prev)}
            className="text-zinc-400 hover:text-white font-semibold cursor-pointer"
          >
            {resetMode ? 'Back to Sign In' : 'Forgot Password?'}
          </button>
          <span className="text-[11px] text-zinc-500">Admins Only</span>
        </div>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-zinc-800" />
          <span className="text-[11px] text-zinc-500 font-bold">OR</span>
          <div className="h-px flex-1 bg-zinc-800" />
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGoogleClick()}
          className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white text-xs font-extrabold transition cursor-pointer disabled:opacity-60"
        >
          Continue with Google Admin Account
        </button>
      </div>
    </div>
  );
};

const AdminOnlyInner: React.FC = () => {
  const {
    authReady,
    firebaseUser,
    isAdmin,
    isSuperAdmin,
    currentProfile,
    effectiveColorMode,
    themeSettings,
    toastPopupSettings,
    confirmDialog,
    resolveConfirmation,
    toasts,
    dismissToast,
    logoutAccount,
    currentTrack,
    isPlaying,
    togglePlayPause,
    exitPlayer,
    currentVideo,
    exitVideoPlayer,
    publicArtistModalProfile,
    setPublicArtistModalProfile,
    coinEconomy,
  } = usePlatform();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [previewAudioUrl, setPreviewAudioUrl] = useState('');
  const [previewVideoUrl, setPreviewVideoUrl] = useState('');

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (effectiveColorMode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [effectiveColorMode]);

  useEffect(() => {
    let active = true;
    if (!currentTrack) {
      setPreviewAudioUrl('');
      return;
    }
    void resolvePlayableMediaUrl(currentTrack.audioUrl, currentTrack.storagePath)
      .then((url) => {
        if (active) setPreviewAudioUrl(url || currentTrack.audioUrl || '');
      })
      .catch(() => {
        if (active) setPreviewAudioUrl(currentTrack.audioUrl || '');
      });
    return () => {
      active = false;
    };
  }, [currentTrack]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !previewAudioUrl) return;
    if (isPlaying) {
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, [previewAudioUrl, isPlaying]);

  useEffect(() => {
    let active = true;
    if (!currentVideo) {
      setPreviewVideoUrl('');
      return;
    }
    const raw = currentVideo.videoUrl || currentVideo.audioUrl;
    void resolvePlayableMediaUrl(raw, currentVideo.storagePath)
      .then((url) => {
        if (active) setPreviewVideoUrl(url || raw || '');
      })
      .catch(() => {
        if (active) setPreviewVideoUrl(raw || '');
      });
    return () => {
      active = false;
    };
  }, [currentVideo]);

  const bgColor =
    effectiveColorMode === 'dark'
      ? themeSettings.darkBgColor || '#121212'
      : themeSettings.lightBgColor || '#F5F6F5';

  return (
    <div
      style={{
        backgroundColor: bgColor,
        fontFamily: `'${themeSettings.primaryFontFamily}', sans-serif`,
      }}
      className={`min-h-screen w-full max-w-full overflow-x-clip flex flex-col transition-colors duration-200 ${
        effectiveColorMode === 'dark' ? 'dark text-white' : 'text-zinc-900'
      }`}
    >
      {/* Hidden Moderation Audio Preview Element */}
      {previewAudioUrl ? <audio ref={audioRef} src={previewAudioUrl} className="hidden" /> : null}

      <main className="flex-1 min-w-0 pb-10">
        {!authReady || (firebaseUser && !currentProfile && !isSuperAdmin) ? (
          <div className="min-h-screen flex items-center justify-center p-6">
            <div className="max-w-md w-full kf-surface rounded-3xl p-8 border border-[#1DB954]/30 text-center space-y-4 shadow-xl">
              <div className="w-10 h-10 rounded-full border-2 border-[#1DB954]/30 border-t-[#1DB954] animate-spin mx-auto" />
              <h2 className="text-lg font-extrabold">Restoring Admin Control Center...</h2>
              <p className="text-xs text-zinc-500">
                Verifying your administrator permissions on Firebase.
              </p>
            </div>
          </div>
        ) : !firebaseUser ? (
          <AdminSignInCard />
        ) : !isAdmin ? (
          <div className="min-h-screen flex items-center justify-center p-6">
            <div className="max-w-md w-full kf-surface rounded-3xl p-8 border border-red-500/35 text-center space-y-4 shadow-2xl">
              <div className="w-14 h-14 rounded-2xl bg-red-500/15 text-red-500 flex items-center justify-center mx-auto">
                <Lock className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-extrabold">Administrator Access Only</h2>
              <p className="text-xs text-zinc-500 break-words">
                Signed in as <strong>{firebaseUser.email || firebaseUser.uid}</strong>. This dedicated APK unlocks only for verified Kamweflex Administrators.
              </p>
              <button
                type="button"
                onClick={() => void logoutAccount()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out &amp; Switch Account</span>
              </button>
            </div>
          </div>
        ) : (
          <AdminDashboard adminOnlyMode onAdminSignOut={() => void logoutAccount()} />
        )}
      </main>

      {/* Lightweight Admin Audio Moderation Bar (Shown only when auditioning a track inside Admin Panel) */}
      {isAdmin && currentTrack && (
        <div className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:w-96 z-[115] rounded-2xl bg-zinc-950/95 border border-[#1DB954]/40 text-white px-3.5 py-2.5 shadow-2xl flex items-center gap-3">
          <button
            type="button"
            onClick={togglePlayPause}
            className="w-9 h-9 rounded-xl bg-[#1DB954] text-black flex items-center justify-center shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold truncate">{currentTrack.title}</div>
            <div className="text-[11px] text-zinc-400 truncate">
              Admin Preview · {currentTrack.artistName}
            </div>
          </div>
          <button
            type="button"
            onClick={exitPlayer}
            aria-label="Close preview"
            className="p-1.5 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Lightweight Admin Video Moderation Modal (Shown only when auditioning a video inside Admin Panel) */}
      {isAdmin && currentVideo && previewVideoUrl && (
        <div
          onClick={exitVideoPlayer}
          className="fixed inset-0 z-[125] bg-black/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl bg-zinc-950 border border-zinc-800 p-4 space-y-3 shadow-2xl text-white"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-extrabold truncate">{currentVideo.title}</div>
                <div className="text-xs text-zinc-400 truncate">
                  Admin Video Review · {currentVideo.artistName}
                </div>
              </div>
              <button
                type="button"
                onClick={exitVideoPlayer}
                className="p-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <video src={previewVideoUrl} controls autoPlay playsInline className="w-full max-h-[65vh] rounded-2xl bg-black" />
          </div>
        </div>
      )}

      {/* Admin User Inspection Modal (when Admin clicks Profile & Wallet in Users table) */}
      {isAdmin && publicArtistModalProfile && (
        <div
          onClick={() => setPublicArtistModalProfile(null)}
          className="fixed inset-0 z-[125] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <ResilientImage
                  src={publicArtistModalProfile.avatarUrl}
                  kind="avatar"
                  alt={publicArtistModalProfile.displayName}
                  className="w-11 h-11 rounded-2xl object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-extrabold text-sm truncate">
                    {publicArtistModalProfile.stageName || publicArtistModalProfile.displayName}
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate">
                    {publicArtistModalProfile.role.toUpperCase()} · {publicArtistModalProfile.uid}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPublicArtistModalProfile(null)}
                className="p-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] uppercase font-bold text-zinc-500">KM Coins</div>
                <div className="font-mono-num font-black text-amber-500 text-sm">
                  {(publicArtistModalProfile.kmCoins || 0).toLocaleString()}
                </div>
                <div className="text-[10px] text-zinc-500">
                  {formatNairaFromCoins(publicArtistModalProfile.kmCoins || 0, coinEconomy.nairaPerCoin)}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                <div className="text-[10px] uppercase font-bold text-zinc-500">Status</div>
                <div className="font-black text-sm uppercase">{publicArtistModalProfile.status}</div>
                <div className="text-[10px] text-zinc-500">
                  {publicArtistModalProfile.country || 'Global'} · {publicArtistModalProfile.tracksCount || 0} tracks
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Admin Confirmation Dialog */}
      {confirmDialog && (
        <div
          onClick={() => resolveConfirmation(false)}
          role="dialog"
          aria-modal="true"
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
                <h3 className="font-display text-base sm:text-lg font-extrabold leading-snug">
                  {confirmDialog.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => resolveConfirmation(false)}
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

      {/* Toast Pop-ups */}
      {toasts.length > 0 && (() => {
        const isLight = effectiveColorMode === 'light';
        const posClass =
          toastPopupSettings.position === 'bottom' ? 'bottom-4 sm:bottom-5' : 'top-3 sm:top-4';
        return (
          <div
            role="region"
            aria-label="Admin Toast Notifications"
            className={`fixed ${posClass} left-3 right-3 sm:left-auto sm:right-5 sm:w-full sm:max-w-md z-[140] pointer-events-none`}
          >
            <div
              className={`pointer-events-auto rounded-2xl border overflow-hidden flex flex-col max-h-[60vh] ${
                isLight
                  ? 'bg-white/95 border-zinc-300 shadow-xl text-zinc-900'
                  : 'bg-[#181818]/95 border-[#1DB954]/40 shadow-2xl backdrop-blur-xl text-zinc-100'
              }`}
            >
              <div className="p-2.5 space-y-2 overflow-y-auto">
                {toasts.map((toast) => (
                  <div
                    key={toast.id}
                    className={`flex items-start justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
                      isLight
                        ? 'bg-zinc-50 border-zinc-300 text-zinc-900'
                        : 'bg-zinc-900/95 border-zinc-700 text-zinc-100'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      {toast.tone === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                      ) : toast.tone === 'error' || toast.tone === 'warning' ? (
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                      ) : (
                        <Info className="w-4 h-4 shrink-0 mt-0.5 text-cyan-500" />
                      )}
                      <p className="whitespace-pre-wrap break-words">{toast.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => dismissToast(toast.id)}
                      className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export const AdminOnlyShell: React.FC = () => {
  return (
    <AdminOnlyErrorBoundary>
      <PlatformProvider>
        <AdminOnlyInner />
      </PlatformProvider>
    </AdminOnlyErrorBoundary>
  );
};

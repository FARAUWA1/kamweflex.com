import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Disc3,
  Download,
  ExternalLink,
  Heart,
  Info,
  Laptop,
  Link2,
  ListMusic,
  LogOut,
  Music,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Search,
  ShieldCheck,
  SkipBack,
  SkipForward,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../firebase';
import { ResilientImage } from './ResilientImage';
import { usePlatform } from '../context/PlatformContext';
import { resolveApiUrl } from '../utils/apiUrl';
import {
  ActivePageView,
  SpotifyDevice,
  SpotifyPlaylist,
  SpotifyUserAccount,
} from '../types';

interface CuratedSpotifyChannel {
  id: string;
  spotifyType: string;
  title: string;
  subtitle: string;
  genreTag: string;
  thumbnailUrl: string;
  canonicalUrl: string;
  embedUrl: string;
}

interface ActiveSpotifyEmbed {
  id: string;
  spotifyType: string;
  title: string;
  subtitle: string;
  embedUrl: string;
  canonicalUrl: string;
  thumbnailUrl?: string;
}

interface SpotifyBrowseCardItem {
  id: string;
  spotifyId: string;
  spotifyUri: string;
  spotifyType: 'track' | 'playlist' | 'album' | 'artist';
  title: string;
  subtitle: string;
  imageUrl: string;
  externalUrl: string;
  embedUrl: string;
  previewUrl?: string;
  durationSec?: number;
  albumName?: string;
  albumId?: string;
  artistId?: string;
  followers?: number;
}

interface SpotifyResolvedTrackItem {
  id: string;
  spotifyId: string;
  spotifyUri: string;
  embedUrl: string;
  externalUrl: string;
  title: string;
  artistName: string;
  coverUrl: string;
  durationLabel: string;
  previewUrl?: string;
  durationSec?: number;
  albumName?: string;
  albumId?: string;
  artistId?: string;
}

interface SpotifyArtistProfileResult {
  artist: {
    id: string;
    name: string;
    imageUrl: string;
    genres: string[];
    followers: number;
    externalUrl: string;
  } | null;
  topTracks: SpotifyResolvedTrackItem[];
  albums: SpotifyBrowseCardItem[];
}

interface SpotifyEmbedPlaybackUpdateEvent {
  data?: {
    isPaused?: boolean;
    isBuffering?: boolean;
    duration?: number;
    position?: number;
  };
}

interface SpotifyEmbedController {
  loadUri: (spotifyUri: string) => void;
  play: () => void;
  pause: () => void;
  resume: () => void;
  togglePlay: () => void;
  seek: (seconds: number) => void;
  destroy?: () => void;
  addListener: (
    event: string,
    cb: (payload: SpotifyEmbedPlaybackUpdateEvent) => void
  ) => void;
}

interface SpotifyIframeApi {
  createController: (
    element: HTMLElement,
    options: { uri: string; width?: string | number; height?: string | number; theme?: number },
    callback: (controller: SpotifyEmbedController) => void
  ) => void;
}

interface SpotifySdkPlaybackState {
  paused: boolean;
  position: number;
  duration: number;
  track_window?: {
    current_track?: {
      id?: string;
      uri?: string;
      name?: string;
      artists?: Array<{ name?: string }>;
      album?: { images?: Array<{ url?: string }> };
    };
  };
}

interface SpotifyWebPlaybackPlayer {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  addListener: (event: string, cb: (payload: Record<string, unknown>) => void) => boolean;
  togglePlay: () => Promise<void>;
  seek: (positionMs: number) => Promise<void>;
  setVolume: (volume: number) => Promise<void>;
  nextTrack: () => Promise<void>;
  previousTrack: () => Promise<void>;
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIframeApi) => void;
    __kfxSpotifyIframeApi?: SpotifyIframeApi;
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (options: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifyWebPlaybackPlayer;
    };
  }
}

type SpotifyBrowseTab = 'all' | 'track' | 'album' | 'artist' | 'playlist' | 'library';

const DEFAULT_FALLBACK_CHANNELS: CuratedSpotifyChannel[] = [
  {
    id: '37i9dQZF1DWYkaDif7Ztbp',
    spotifyType: 'playlist',
    title: 'African Heat — Afrobeats & Continental Hits',
    subtitle: 'Hottest Naija & pan-African anthems streaming right now',
    genreTag: 'Afrobeats',
    thumbnailUrl: '',
    canonicalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DWYkaDif7Ztbp',
    embedUrl:
      'https://open.spotify.com/embed/playlist/37i9dQZF1DWYkaDif7Ztbp?utm_source=generator&theme=0',
  },
  {
    id: '4DPKub7yw21lNy1B6FTBx4',
    spotifyType: 'playlist',
    title: 'Top 100 Nigeria Afrobeats & Gospel Hits',
    subtitle: 'Chart-topping Nigerian Afrobeats, street-hop & praise fusion',
    genreTag: 'Hit Music',
    thumbnailUrl: '',
    canonicalUrl: 'https://open.spotify.com/playlist/4DPKub7yw21lNy1B6FTBx4',
    embedUrl:
      'https://open.spotify.com/embed/playlist/4DPKub7yw21lNy1B6FTBx4?utm_source=generator&theme=0',
  },
  {
    id: '46sDnZqzV6XQxJYoNH8R6I',
    spotifyType: 'playlist',
    title: 'Amapiano & Afrobeats Grooves',
    subtitle: 'Deep log drums, Pretoria-to-Lagos club shakers & uplifting rhythms',
    genreTag: 'Amapiano',
    thumbnailUrl: '',
    canonicalUrl: 'https://open.spotify.com/playlist/46sDnZqzV6XQxJYoNH8R6I',
    embedUrl:
      'https://open.spotify.com/embed/playlist/46sDnZqzV6XQxJYoNH8R6I?utm_source=generator&theme=0',
  },
  {
    id: '5R0Qah0gy7AGkubagUZe7f',
    spotifyType: 'playlist',
    title: 'AfroGospel — Naija, Ghana & South Africa',
    subtitle: 'High-energy African gospel, praise & contemporary worship',
    genreTag: 'Gospel',
    thumbnailUrl: '',
    canonicalUrl: 'https://open.spotify.com/playlist/5R0Qah0gy7AGkubagUZe7f',
    embedUrl:
      'https://open.spotify.com/embed/playlist/5R0Qah0gy7AGkubagUZe7f?utm_source=generator&theme=0',
  },
  {
    id: '37i9dQZF1DX0XUsuxWHRQd',
    spotifyType: 'playlist',
    title: 'Hip-Hop & Bars Central (RapCaviar)',
    subtitle: 'Heavyweight rap, drill & street-hop bangers',
    genreTag: 'Hip-Hop',
    thumbnailUrl: '',
    canonicalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX0XUsuxWHRQd',
    embedUrl:
      'https://open.spotify.com/embed/playlist/37i9dQZF1DX0XUsuxWHRQd?utm_source=generator&theme=0',
  },
  {
    id: '37i9dQZF1DX4SBhb3fqCJd',
    spotifyType: 'playlist',
    title: 'RNB X — Smooth R&B & Afro-Soul',
    subtitle: 'Late-night R&B vocals, soulful melodies & slow jams',
    genreTag: 'R&B / Soul',
    thumbnailUrl: '',
    canonicalUrl: 'https://open.spotify.com/playlist/37i9dQZF1DX4SBhb3fqCJd',
    embedUrl:
      'https://open.spotify.com/embed/playlist/37i9dQZF1DX4SBhb3fqCJd?utm_source=generator&theme=0',
  },
];

const SESSION_SPOTIFY_KEY = 'kfx_spotify_session_v2';
const LEGACY_SESSION_KEY = 'kfx_spotify_session_v1';
const RECENT_LINKS_KEY = 'kfx_spotify_recent_embeds_v1';

function formatPlayerClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const whole = Math.floor(sec);
  const m = Math.floor(whole / 60);
  const s = String(whole % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function buildSpotifyUri(spotifyType: string, id: string): string {
  const cleanType = ['track', 'playlist', 'album', 'artist', 'episode', 'show'].includes(
    spotifyType
  )
    ? spotifyType
    : 'playlist';
  return `spotify:${cleanType}:${id}`;
}

interface StoredSpotifySession {
  accessToken: string;
  refreshToken?: string;
  expiresAtMs?: number;
  profileName?: string;
  account?: SpotifyUserAccount | null;
  playlists?: SpotifyPlaylist[];
  developerQuotaNote?: string;
}

export const SpotifyView: React.FC = () => {
  const {
    setActivePage,
    themeSettings,
    pushToast,
    isAdmin,
    exitPlayer,
    exitVideoPlayer,
    pendingSpotifyTarget,
    clearPendingSpotifyTarget,
  } = usePlatform();

  // OAuth Token Lifecycle State (Access Token + Refresh Token + Expiry + User Account Tier)
  const [spotifyPlaylists, setSpotifyPlaylists] = useState<SpotifyPlaylist[]>([]);
  const [spotifyConnected, setSpotifyConnected] = useState(false);
  const [spotifyAccessToken, setSpotifyAccessToken] = useState<string>('');
  const [spotifyRefreshToken, setSpotifyRefreshToken] = useState<string>('');
  const [spotifyExpiresAtMs, setSpotifyExpiresAtMs] = useState<number>(0);
  const [spotifyAccount, setSpotifyAccount] = useState<SpotifyUserAccount | null>(null);
  const [spotifyProfileName, setSpotifyProfileName] = useState<string>('');
  const [spotifyDevices, setSpotifyDevices] = useState<SpotifyDevice[]>([]);
  const [selectedConnectDeviceId, setSelectedConnectDeviceId] = useState<string>('');
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [spotifyConfigured, setSpotifyConfigured] = useState<boolean>(false);
  const [spotifyRedirectUri, setSpotifyRedirectUri] = useState<string>(
    `${window.location.origin}/auth/spotify/callback`
  );
  const [showRedirectHint, setShowRedirectHint] = useState(false);
  const [loadingSpotify, setLoadingSpotify] = useState(false);
  const [playlistFilter, setPlaylistFilter] = useState('');

  // Live Curated Channels + Active Embed Player State
  const [curatedChannels, setCuratedChannels] =
    useState<CuratedSpotifyChannel[]>(DEFAULT_FALLBACK_CHANNELS);
  const [activeEmbed, setActiveEmbed] = useState<ActiveSpotifyEmbed>({
    id: DEFAULT_FALLBACK_CHANNELS[0].id,
    spotifyType: 'playlist',
    title: DEFAULT_FALLBACK_CHANNELS[0].title,
    subtitle: DEFAULT_FALLBACK_CHANNELS[0].subtitle,
    embedUrl: DEFAULT_FALLBACK_CHANNELS[0].embedUrl,
    canonicalUrl: DEFAULT_FALLBACK_CHANNELS[0].canonicalUrl,
  });

  // Paste-Any-Spotify-Link State
  const [customLinkInput, setCustomLinkInput] = useState('');
  const [loadingCustomLink, setLoadingCustomLink] = useState(false);
  const [recentEmbeds, setRecentEmbeds] = useState<ActiveSpotifyEmbed[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_LINKS_KEY);
      return saved ? (JSON.parse(saved) as ActiveSpotifyEmbed[]) : [];
    } catch {
      return [];
    }
  });

  // Multi-Tab Spotify Catalog Browser State
  const [searchQuery, setSearchQuery] = useState('afrobeats');
  const [browseTab, setBrowseTab] = useState<SpotifyBrowseTab>('all');
  const [browseTracks, setBrowseTracks] = useState<SpotifyBrowseCardItem[]>([]);
  const [browseAlbums, setBrowseAlbums] = useState<SpotifyBrowseCardItem[]>([]);
  const [browseArtists, setBrowseArtists] = useState<SpotifyBrowseCardItem[]>([]);
  const [browsePlaylists, setBrowsePlaylists] = useState<SpotifyBrowseCardItem[]>([]);
  const [searchingSpotify, setSearchingSpotify] = useState(false);
  const [developerQuotaNote, setDeveloperQuotaNote] = useState<string>('');

  // Selected Artist Detail Panel State
  const [inspectedArtistData, setInspectedArtistData] =
    useState<SpotifyArtistProfileResult | null>(null);
  const [loadingArtistProfile, setLoadingArtistProfile] = useState(false);

  // Official Spotify Track Queue & Playback Mode State
  const [spotifyQueue, setSpotifyQueue] = useState<SpotifyResolvedTrackItem[]>([]);
  const [activeQueueIndex, setActiveQueueIndex] = useState<number>(0);
  const [resolvingSpotifyTracks, setResolvingSpotifyTracks] = useState<boolean>(false);
  const [spotifyIsPlaying, setSpotifyIsPlaying] = useState<boolean>(false);
  const [spotifyPosSec, setSpotifyPosSec] = useState<number>(0);
  const [spotifyDurSec, setSpotifyDurSec] = useState<number>(0);
  const [repeatCurrentSong, setRepeatCurrentSong] = useState<boolean>(false);
  const [controllerReady, setControllerReady] = useState<boolean>(false);
  const [fallbackIframeSrc, setFallbackIframeSrc] = useState<string>(
    DEFAULT_FALLBACK_CHANNELS[0].embedUrl
  );
  // Explicit authentic playback mode indicator (NEVER plays unrelated Audius/SoundHelix MP3s)
  const [playbackMode, setPlaybackMode] = useState<'sdk' | 'preview' | 'embed'>('embed');
  const [playbackNotice, setPlaybackNotice] = useState<string>('');
  const [usingPreviewAudio, setUsingPreviewAudio] = useState<boolean>(false);
  const [loadingPlayback, setLoadingPlayback] = useState<boolean>(false);

  // Web Playback SDK State
  const [sdkPlayerReady, setSdkPlayerReady] = useState<boolean>(false);
  const [sdkDeviceId, setSdkDeviceId] = useState<string>('');
  const [sdkVolume, setSdkVolume] = useState<number>(0.85);
  const [sdkMuted, setSdkMuted] = useState<boolean>(false);
  const [savingSpotifyTrackId, setSavingSpotifyTrackId] = useState<string>('');
  const [savedSpotifyTrackIds, setSavedSpotifyTrackIds] = useState<Record<string, boolean>>({});
  const [offlineModalTrack, setOfflineModalTrack] = useState<SpotifyResolvedTrackItem | null>(null);

  const embedMountRef = useRef<HTMLDivElement | null>(null);
  const embedControllerRef = useRef<SpotifyEmbedController | null>(null);
  const sdkPlayerRef = useRef<SpotifyWebPlaybackPlayer | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const usingPreviewRef = useRef<boolean>(false);
  const playbackRequestIdRef = useRef<number>(0);
  const pendingSpotifyUriRef = useRef<{ uri: string; autoPlay: boolean } | null>(null);
  const repeatRef = useRef<boolean>(false);
  const queueRef = useRef<SpotifyResolvedTrackItem[]>([]);
  const activeIdxRef = useRef<number>(0);
  const advanceLockRef = useRef<string>('');
  const accessTokenRef = useRef<string>('');
  const refreshTokenRef = useRef<string>('');
  const expiresAtRef = useRef<number>(0);

  const isPremiumAccount = useMemo(
    () => Boolean(spotifyConnected && spotifyAccount?.product?.toLowerCase() === 'premium'),
    [spotifyAccount?.product, spotifyConnected]
  );

  useEffect(() => {
    repeatRef.current = repeatCurrentSong;
  }, [repeatCurrentSong]);

  useEffect(() => {
    queueRef.current = spotifyQueue;
  }, [spotifyQueue]);

  useEffect(() => {
    activeIdxRef.current = activeQueueIndex;
  }, [activeQueueIndex]);

  useEffect(() => {
    accessTokenRef.current = spotifyAccessToken;
    refreshTokenRef.current = spotifyRefreshToken;
    expiresAtRef.current = spotifyExpiresAtMs;
  }, [spotifyAccessToken, spotifyExpiresAtMs, spotifyRefreshToken]);

  const stopWebsitePlayersForSpotify = useCallback(() => {
    exitPlayer();
    exitVideoPlayer();
  }, [exitPlayer, exitVideoPlayer]);

  const persistSession = useCallback((patch: Partial<StoredSpotifySession>) => {
    try {
      const existingRaw = sessionStorage.getItem(SESSION_SPOTIFY_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Partial<StoredSpotifySession>) : {};
      const next = { ...existing, ...patch };
      sessionStorage.setItem(SESSION_SPOTIFY_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  // Auto-refresh Spotify access token securely via /api/spotify/refresh
  const ensureFreshSpotifyToken = useCallback(async (): Promise<string> => {
    const curToken = accessTokenRef.current;
    const curRefresh = refreshTokenRef.current;
    const curExp = expiresAtRef.current;

    if (!curToken) return '';
    if (!curRefresh || curExp === 0 || curExp - Date.now() > 90_000) {
      return curToken;
    }

    try {
      const resp = await fetch(resolveApiUrl('/api/spotify/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: curRefresh }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.accessToken) {
        const nextAccess = String(data.accessToken);
        const nextRefresh = String(data.refreshToken || curRefresh);
        const nextExp = Date.now() + Math.max(60, Number(data.expiresIn || 3600)) * 1000;
        accessTokenRef.current = nextAccess;
        refreshTokenRef.current = nextRefresh;
        expiresAtRef.current = nextExp;
        setSpotifyAccessToken(nextAccess);
        setSpotifyRefreshToken(nextRefresh);
        setSpotifyExpiresAtMs(nextExp);
        persistSession({
          accessToken: nextAccess,
          refreshToken: nextRefresh,
          expiresAtMs: nextExp,
        });
        return nextAccess;
      }
    } catch {
      // Fall back to existing token until expired
    }
    return curToken;
  }, [persistSession]);

  // Proactive background refresh timer before Spotify token expires
  useEffect(() => {
    if (!spotifyConnected || !spotifyRefreshToken || !spotifyExpiresAtMs) return;
    const msUntilRefresh = Math.max(15_000, spotifyExpiresAtMs - Date.now() - 120_000);
    const timer = window.setTimeout(() => {
      void ensureFreshSpotifyToken();
    }, msUntilRefresh);
    return () => window.clearTimeout(timer);
  }, [ensureFreshSpotifyToken, spotifyConnected, spotifyExpiresAtMs, spotifyRefreshToken]);

  const fetchSpotifyAccountAndDevices = useCallback(
    async (explicitToken?: string) => {
      const token = explicitToken || (await ensureFreshSpotifyToken());
      if (!token) return;
      setLoadingDevices(true);
      try {
        const [meResp, devResp] = await Promise.all([
          fetch(resolveApiUrl('/api/spotify/me'), { headers: { Authorization: `Bearer ${token}` } }),
          fetch(resolveApiUrl('/api/spotify/devices'), { headers: { Authorization: `Bearer ${token}` } }),
        ]);

        if (meResp.ok) {
          const meData = await meResp.json().catch(() => ({}));
          if (meData?.account) {
            const acct = meData.account as SpotifyUserAccount;
            setSpotifyAccount(acct);
            setSpotifyProfileName(acct.display_name || 'Spotify Listener');
            persistSession({ account: acct, profileName: acct.display_name });
          }
        }
        if (devResp.ok) {
          const devData = await devResp.json().catch(() => ({}));
          const devs = Array.isArray(devData?.devices) ? (devData.devices as SpotifyDevice[]) : [];
          setSpotifyDevices(devs);
          const activeDev = devs.find((d) => d.is_active);
          if (activeDev?.id && !selectedConnectDeviceId) {
            setSelectedConnectDeviceId(activeDev.id);
          }
        }
      } catch {
        // non-fatal
      } finally {
        setLoadingDevices(false);
      }
    },
    [ensureFreshSpotifyToken, persistSession, selectedConnectDeviceId]
  );

  // Initialize Official Spotify Web Playback SDK (`https://sdk.scdn.co/spotify-player.js`)
  useEffect(() => {
    if (typeof window === 'undefined' || !spotifyConnected || !spotifyAccessToken) {
      if (sdkPlayerRef.current) {
        try {
          sdkPlayerRef.current.disconnect();
        } catch {
          // ignore
        }
        sdkPlayerRef.current = null;
      }
      setSdkPlayerReady(false);
      setSdkDeviceId('');
      return;
    }

    let cancelled = false;

    const mountWebPlaybackSdk = () => {
      if (cancelled || !window.Spotify || sdkPlayerRef.current) return;
      try {
        const player = new window.Spotify.Player({
          name: 'Kamweflex Official Web Player',
          getOAuthToken: (cb) => {
            void ensureFreshSpotifyToken().then((fresh) => {
              cb(fresh || accessTokenRef.current);
            });
          },
          volume: 0.85,
        });
        sdkPlayerRef.current = player;

        player.addListener('ready', (payload) => {
          if (cancelled) return;
          const devId = String(payload?.device_id || '');
          if (devId) {
            setSdkDeviceId(devId);
            setSdkPlayerReady(true);
            void fetchSpotifyAccountAndDevices();
          }
        });

        player.addListener('not_ready', () => {
          if (!cancelled) setSdkPlayerReady(false);
        });

        player.addListener('authentication_error', () => {
          if (!cancelled) {
            setSdkPlayerReady(false);
            void ensureFreshSpotifyToken();
          }
        });

        player.addListener('account_error', () => {
          // Non-Premium Spotify accounts gracefully fall back to Official 30s Preview / Embed Player
          if (!cancelled) {
            setSdkPlayerReady(false);
            setPlaybackNotice(
              'Spotify Web Playback SDK requires Spotify Premium. Playing via Official Spotify Embed / 30s Preview.'
            );
          }
        });

        player.addListener('player_state_changed', (rawState) => {
          if (cancelled || !rawState) return;
          const st = rawState as unknown as SpotifySdkPlaybackState;
          setSpotifyIsPlaying(!st.paused);
          setSpotifyPosSec(Math.max(0, Number(st.position || 0)) / 1000);
          if (Number(st.duration || 0) > 0) {
            setSpotifyDurSec(Number(st.duration) / 1000);
          }
          if (!st.paused) {
            setPlaybackMode('sdk');
            stopWebsitePlayersForSpotify();
          }
        });

        void player.connect();
      } catch {
        setSdkPlayerReady(false);
      }
    };

    if (window.Spotify) {
      mountWebPlaybackSdk();
    } else {
      const prevSdkReady = window.onSpotifyWebPlaybackSDKReady;
      window.onSpotifyWebPlaybackSDKReady = () => {
        if (typeof prevSdkReady === 'function') prevSdkReady();
        mountWebPlaybackSdk();
      };
      if (!document.getElementById('kfx-spotify-web-playback-sdk')) {
        const script = document.createElement('script');
        script.id = 'kfx-spotify-web-playback-sdk';
        script.src = 'https://sdk.scdn.co/spotify-player.js';
        script.async = true;
        document.body.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (sdkPlayerRef.current) {
        try {
          sdkPlayerRef.current.disconnect();
        } catch {
          // ignore
        }
        sdkPlayerRef.current = null;
      }
    };
  }, [
    ensureFreshSpotifyToken,
    fetchSpotifyAccountAndDevices,
    spotifyAccessToken,
    spotifyConnected,
    stopWebsitePlayersForSpotify,
  ]);

  const handleVolumeChange = useCallback((nextVolume: number) => {
    const clamped = Math.max(0, Math.min(1, nextVolume));
    setSdkVolume(clamped);
    setSdkMuted(clamped === 0);
    if (previewAudioRef.current) {
      previewAudioRef.current.volume = clamped;
      previewAudioRef.current.muted = clamped === 0;
    }
    if (sdkPlayerRef.current) {
      void sdkPlayerRef.current.setVolume(clamped).catch(() => {});
    }
  }, []);

  const toggleMuteVolume = useCallback(() => {
    if (sdkMuted) {
      const restored = sdkVolume > 0.05 ? sdkVolume : 0.8;
      setSdkMuted(false);
      setSdkVolume(restored);
      if (previewAudioRef.current) {
        previewAudioRef.current.muted = false;
        previewAudioRef.current.volume = restored;
      }
      if (sdkPlayerRef.current) {
        void sdkPlayerRef.current.setVolume(restored).catch(() => {});
      }
    } else {
      setSdkMuted(true);
      if (previewAudioRef.current) {
        previewAudioRef.current.muted = true;
      }
      if (sdkPlayerRef.current) {
        void sdkPlayerRef.current.setVolume(0).catch(() => {});
      }
    }
  }, [sdkMuted, sdkVolume]);

  const handleTransferConnectDevice = async (deviceId: string) => {
    if (!deviceId) return;
    const token = await ensureFreshSpotifyToken();
    if (!token) {
      pushToast('Connect your Spotify account to transfer playback devices.', 'info');
      return;
    }
    try {
      const resp = await fetch(resolveApiUrl('/api/spotify/transfer'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ deviceId, play: true }),
      });
      if (resp.ok) {
        setSelectedConnectDeviceId(deviceId);
        pushToast('Spotify playback transferred to selected device!', 'success');
        void fetchSpotifyAccountAndDevices(token);
      } else {
        const d = await resp.json().catch(() => ({}));
        pushToast(d?.error || 'Could not transfer Spotify playback (Premium required).', 'info');
      }
    } catch {
      pushToast('Network error transferring Spotify Connect device.', 'error');
    }
  };

  const handleSaveTrackToSpotify = useCallback(
    async (trackSpotifyId: string) => {
      if (!trackSpotifyId) return;
      const token = await ensureFreshSpotifyToken();
      if (!spotifyConnected || !token) {
        pushToast(
          'Connect your Spotify account above to save songs directly to your Spotify Library.',
          'info'
        );
        return;
      }
      setSavingSpotifyTrackId(trackSpotifyId);
      try {
        const resp = await fetch(resolveApiUrl('/api/spotify/save-track'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ trackId: trackSpotifyId }),
        });
        if (resp.ok) {
          setSavedSpotifyTrackIds((prev) => ({ ...prev, [trackSpotifyId]: true }));
          pushToast('Saved to your Spotify Liked Songs Library!', 'success');
        } else {
          const data = await resp.json().catch(() => ({}));
          pushToast(data?.error || 'Reconnect Spotify to grant Library save access.', 'info');
        }
      } catch {
        pushToast('Could not reach Spotify Library right now.', 'error');
      } finally {
        setSavingSpotifyTrackId('');
      }
    },
    [ensureFreshSpotifyToken, pushToast, spotifyConnected]
  );

  const loadSpotifyUriInController = useCallback(
    (spotifyUri: string, fallbackEmbedUrl: string, autoPlay: boolean) => {
      if (autoPlay) {
        stopWebsitePlayersForSpotify();
      }

      const targetDeviceId = selectedConnectDeviceId || sdkDeviceId;

      // 1. If Spotify Premium + SDK/Connect device is active, trigger official SDK playback
      if (autoPlay && targetDeviceId && spotifyAccessToken && (sdkPlayerReady || isPremiumAccount)) {
        void (async () => {
          try {
            const freshToken = await ensureFreshSpotifyToken();
            const sdkResp = await fetch(resolveApiUrl('/api/spotify/play-sdk'), {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${freshToken}`,
              },
              body: JSON.stringify({
                deviceId: targetDeviceId,
                spotifyUri,
                offsetUri: spotifyUri.startsWith('spotify:track:') ? spotifyUri : undefined,
                uris: spotifyUri.startsWith('spotify:track:')
                  ? queueRef.current
                      .map((item) => item.spotifyUri)
                      .filter((u) => u.startsWith('spotify:track:'))
                  : undefined,
              }),
            });
            if (sdkResp.ok) {
              embedControllerRef.current?.pause();
              setPlaybackMode('sdk');
              setPlaybackNotice('');
              setFallbackIframeSrc(fallbackEmbedUrl);
              return;
            }
          } catch {
            // Fall through to Official Spotify Embed Controller
          }

          setPlaybackMode('embed');
          setFallbackIframeSrc(
            !fallbackEmbedUrl.includes('autoplay=1')
              ? `${fallbackEmbedUrl}${fallbackEmbedUrl.includes('?') ? '&' : '?'}autoplay=1`
              : fallbackEmbedUrl
          );
          const ctrl = embedControllerRef.current;
          if (ctrl) {
            try {
              ctrl.loadUri(spotifyUri);
              setSpotifyPosSec(0);
              window.setTimeout(() => {
                try {
                  ctrl.play();
                } catch {
                  // ignore
                }
              }, 120);
            } catch {
              // ignore
            }
          }
        })();
        return;
      }

      setPlaybackMode('embed');
      setFallbackIframeSrc(
        autoPlay && !fallbackEmbedUrl.includes('autoplay=1')
          ? `${fallbackEmbedUrl}${fallbackEmbedUrl.includes('?') ? '&' : '?'}autoplay=1`
          : fallbackEmbedUrl
      );
      const ctrl = embedControllerRef.current;
      if (ctrl) {
        try {
          ctrl.loadUri(spotifyUri);
          setSpotifyPosSec(0);
          if (autoPlay) {
            window.setTimeout(() => {
              try {
                ctrl.play();
              } catch {
                // ignore
              }
            }, 120);
          }
          return;
        } catch {
          // fallback to iframe src state
        }
      }
      pendingSpotifyUriRef.current = { uri: spotifyUri, autoPlay };
    },
    [
      ensureFreshSpotifyToken,
      isPremiumAccount,
      sdkDeviceId,
      sdkPlayerReady,
      selectedConnectDeviceId,
      spotifyAccessToken,
      stopWebsitePlayersForSpotify,
    ]
  );

  // Load Official Spotify Embed IFrame API (`https://open.spotify.com/embed/iframe-api/v1`)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const initController = (IFrameAPI: SpotifyIframeApi) => {
      window.__kfxSpotifyIframeApi = IFrameAPI;
      if (!embedMountRef.current || embedControllerRef.current) return;

      const initialUri =
        pendingSpotifyUriRef.current?.uri ||
        buildSpotifyUri(activeEmbed.spotifyType, activeEmbed.id);

      IFrameAPI.createController(
        embedMountRef.current,
        {
          uri: initialUri,
          width: '100%',
          height: 352,
          theme: 0,
        },
        (controller) => {
          embedControllerRef.current = controller;
          setControllerReady(true);

          controller.addListener('playback_update', (ev) => {
            const d = ev?.data;
            if (!d) return;
            const paused = Boolean(d.isPaused);
            if (usingPreviewRef.current) {
              if (!paused && previewAudioRef.current && !previewAudioRef.current.paused) {
                try {
                  controller.pause();
                } catch {
                  // ignore
                }
                return;
              }
              if (paused) return;
              usingPreviewRef.current = false;
              setUsingPreviewAudio(false);
            }
            const posMs = Number(d.position || 0);
            const durMs = Number(d.duration || 0);
            setSpotifyIsPlaying(!paused);
            setSpotifyPosSec(posMs / 1000);
            if (durMs > 0) {
              setSpotifyDurSec(durMs / 1000);
            }

            if (!paused) {
              setPlaybackMode('embed');
              stopWebsitePlayersForSpotify();
            }

            if (durMs > 5000 && posMs >= durMs - 650 && !d.isBuffering) {
              const q = queueRef.current;
              const curIdx = activeIdxRef.current;
              const lockKey = `${curIdx}_${Math.floor(durMs / 1000)}`;
              if (advanceLockRef.current === lockKey) return;
              advanceLockRef.current = lockKey;

              if (repeatRef.current) {
                try {
                  controller.seek(0);
                  controller.play();
                } catch {
                  // ignore
                }
                window.setTimeout(() => {
                  advanceLockRef.current = '';
                }, 1200);
              } else if (q.length > 1) {
                const nextIdx = (curIdx + 1) % q.length;
                const nextTrack = q[nextIdx];
                if (nextTrack?.spotifyUri) {
                  setActiveQueueIndex(nextIdx);
                  try {
                    controller.loadUri(nextTrack.spotifyUri);
                    window.setTimeout(() => controller.play(), 120);
                  } catch {
                    // ignore
                  }
                }
                window.setTimeout(() => {
                  advanceLockRef.current = '';
                }, 1200);
              }
            }
          });

          if (pendingSpotifyUriRef.current) {
            const pending = pendingSpotifyUriRef.current;
            pendingSpotifyUriRef.current = null;
            try {
              controller.loadUri(pending.uri);
              if (pending.autoPlay) {
                window.setTimeout(() => controller.play(), 150);
              }
            } catch {
              // ignore
            }
          }
        }
      );
    };

    if (window.__kfxSpotifyIframeApi) {
      initController(window.__kfxSpotifyIframeApi);
      return;
    }

    const prevReady = window.onSpotifyIframeApiReady;
    window.onSpotifyIframeApiReady = (IFrameAPI: SpotifyIframeApi) => {
      if (typeof prevReady === 'function') {
        prevReady(IFrameAPI);
      }
      initController(IFrameAPI);
    };

    const existingScript = document.getElementById('spotify-iframe-api-script');
    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'spotify-iframe-api-script';
      script.src = 'https://open.spotify.com/embed/iframe-api/v1';
      script.async = true;
      document.body.appendChild(script);
    }

    return () => {
      if (embedControllerRef.current?.destroy) {
        try {
          embedControllerRef.current.destroy();
        } catch {
          // ignore
        }
        embedControllerRef.current = null;
      }
    };
  }, [activeEmbed.id, activeEmbed.spotifyType, stopWebsitePlayersForSpotify]);

  // Authentic Spotify Playback Engine:
  // 1. Premium + SDK/Connect -> Official Web Playback SDK (full length)
  // 2. Otherwise -> Inspect EXACT Spotify track ID (/api/spotify/full-stream?id=...)
  //    for verified 30s official Spotify preview_url OR Official Spotify Embed Player.
  //    NEVER substitutes unrelated Audius or SoundHelix MP3s!
  const playSpotifyTrackItem = useCallback(
    async (chosen: SpotifyResolvedTrackItem, queueIdx?: number) => {
      stopWebsitePlayersForSpotify();
      if (typeof queueIdx === 'number') {
        setActiveQueueIndex(queueIdx);
      }

      const activeDeviceId = selectedConnectDeviceId || sdkDeviceId;

      // 1. Full-length official playback via Spotify Web Playback SDK (Premium only)
      if (activeDeviceId && spotifyAccessToken && (sdkPlayerReady || isPremiumAccount)) {
        if (previewAudioRef.current) {
          previewAudioRef.current.pause();
        }
        usingPreviewRef.current = false;
        setUsingPreviewAudio(false);
        setPlaybackNotice('');
        loadSpotifyUriInController(chosen.spotifyUri, chosen.embedUrl, true);
        return;
      }

      // 2. Sync visual Spotify artwork/card cleanly
      setFallbackIframeSrc(chosen.embedUrl);
      try {
        embedControllerRef.current?.loadUri(chosen.spotifyUri);
        embedControllerRef.current?.pause();
      } catch {
        // ignore
      }

      const reqId = ++playbackRequestIdRef.current;
      setLoadingPlayback(true);
      try {
        let verifiedPreviewUrl = String(chosen.previewUrl || '').trim();
        let previewDuration = 30;

        if (!verifiedPreviewUrl && chosen.spotifyId) {
          const freshToken = await ensureFreshSpotifyToken();
          const headers: Record<string, string> = {};
          if (freshToken) {
            headers.Authorization = `Bearer ${freshToken}`;
          }
          const qs = new URLSearchParams({
            id: chosen.spotifyId,
            title: chosen.title,
            artist: chosen.artistName,
          });
          const resp = await fetch(resolveApiUrl(`/api/spotify/full-stream?${qs.toString()}`), { headers });
          const data = await resp.json().catch(() => ({}));

          if (
            resp.ok &&
            data?.ok &&
            data?.matchedSource === 'spotify_official_preview' &&
            typeof data.previewUrl === 'string' &&
            data.previewUrl.startsWith('https://')
          ) {
            verifiedPreviewUrl = data.previewUrl;
            previewDuration = Number(data.previewDurationSec || 30);
            setSpotifyQueue((prev) =>
              prev.map((item) =>
                item.spotifyId === chosen.spotifyId
                  ? { ...item, previewUrl: verifiedPreviewUrl }
                  : item
              )
            );
          }
        }

        if (reqId !== playbackRequestIdRef.current) return;

        const audioEl = previewAudioRef.current;
        if (verifiedPreviewUrl && audioEl) {
          try {
            embedControllerRef.current?.pause();
          } catch {
            // ignore
          }
          usingPreviewRef.current = true;
          setUsingPreviewAudio(true);
          setPlaybackMode('preview');
          setPlaybackNotice(
            spotifyConnected && !isPremiumAccount
              ? 'Playing 30s Official Spotify Preview (Spotify Premium account required for full-length SDK playback).'
              : 'Playing 30s Official Spotify Preview. Connect a Spotify Premium account above for full-length playback.'
          );
          audioEl.volume = sdkMuted ? 0 : sdkVolume;
          audioEl.muted = sdkMuted;
          if (audioEl.src !== verifiedPreviewUrl) {
            audioEl.src = verifiedPreviewUrl;
          }
          audioEl.currentTime = 0;
          setSpotifyPosSec(0);
          setSpotifyDurSec(previewDuration);
          await audioEl.play();
          setSpotifyIsPlaying(true);
          return;
        }
      } catch {
        // Fall through cleanly to Official Spotify Embed controller
      } finally {
        if (reqId === playbackRequestIdRef.current) {
          setLoadingPlayback(false);
        }
      }

      // 3. No 30s CDN preview URL available for this track -> Use Official Spotify Embed Player matching exact track URI
      usingPreviewRef.current = false;
      setUsingPreviewAudio(false);
      setPlaybackMode('embed');
      setPlaybackNotice(
        spotifyConnected && !isPremiumAccount
          ? 'Loaded in Official Spotify Embed Player. Full SDK control inside Kamweflex requires a Spotify Premium subscription.'
          : 'Loaded exact track in Official Spotify Embed Player. Connect Spotify Premium above for full SDK streaming.'
      );
      loadSpotifyUriInController(chosen.spotifyUri, chosen.embedUrl, true);
    },
    [
      ensureFreshSpotifyToken,
      isPremiumAccount,
      loadSpotifyUriInController,
      sdkDeviceId,
      sdkMuted,
      sdkPlayerReady,
      sdkVolume,
      selectedConnectDeviceId,
      spotifyAccessToken,
      spotifyConnected,
      stopWebsitePlayersForSpotify,
    ]
  );

  const resolveSpotifyTrackList = useCallback(
    async (target: ActiveSpotifyEmbed, autoStartPlayback: boolean) => {
      setResolvingSpotifyTracks(true);
      try {
        const freshToken = await ensureFreshSpotifyToken();
        const headers: Record<string, string> = {};
        if (freshToken) {
          headers.Authorization = `Bearer ${freshToken}`;
        }
        const params = new URLSearchParams({
          type: target.spotifyType || 'playlist',
          id: target.id,
          title: target.title || 'Spotify Stream',
          subtitle: target.subtitle || 'Spotify Official',
          imageUrl: target.thumbnailUrl || '',
        });
        const resp = await fetch(resolveApiUrl(`/api/spotify/resolve-playable?${params.toString()}`), {
          headers,
        });
        const data = await resp.json().catch(() => ({}));
        const rawList = Array.isArray(data?.tracks) ? data.tracks : [];

        const mappedSpotifyTracks: SpotifyResolvedTrackItem[] = rawList
          .map(
            (
              item: {
                id?: string;
                spotifyId?: string;
                spotifyUri?: string;
                embedUrl?: string;
                externalUrl?: string;
                title?: string;
                artistName?: string;
                coverUrl?: string;
                durationLabel?: string;
                previewUrl?: string;
                durationSec?: number;
                albumName?: string;
                albumId?: string;
                artistId?: string;
              },
              idx: number
            ) => {
              const rawSpotifyId = String(
                item.spotifyId ||
                  (typeof item.id === 'string' && item.id.startsWith('spotify-track-')
                    ? item.id.replace('spotify-track-', '')
                    : '')
              ).trim();
              const isTrackLevel = Boolean(rawSpotifyId);
              const spotifyUri =
                item.spotifyUri ||
                (isTrackLevel
                  ? `spotify:track:${rawSpotifyId}`
                  : buildSpotifyUri(target.spotifyType, target.id));
              const embedUrl =
                item.embedUrl ||
                (isTrackLevel
                  ? `https://open.spotify.com/embed/track/${rawSpotifyId}?utm_source=generator&theme=0`
                  : target.embedUrl);
              const externalUrl =
                item.externalUrl ||
                (isTrackLevel
                  ? `https://open.spotify.com/track/${rawSpotifyId}`
                  : target.canonicalUrl);
              const durSec = Number(item.durationSec || 0);

              return {
                id: String(item.id || `spotify-item-${target.id}-${idx}`),
                spotifyId: rawSpotifyId || target.id,
                spotifyUri,
                embedUrl,
                externalUrl,
                title: String(item.title || target.title || `Spotify Track ${idx + 1}`).trim(),
                artistName: String(item.artistName || target.subtitle || 'Spotify Artist').trim(),
                coverUrl: String(item.coverUrl || target.thumbnailUrl || BRAND_LOGO_URL),
                durationLabel: String(
                  item.durationLabel || (durSec > 0 ? formatPlayerClock(durSec) : '3:30')
                ),
                previewUrl:
                  typeof item.previewUrl === 'string' && item.previewUrl.startsWith('https://')
                    ? item.previewUrl
                    : undefined,
                durationSec: durSec > 0 ? durSec : undefined,
                albumName: item.albumName,
                albumId: item.albumId,
                artistId: item.artistId,
              };
            }
          )
          .filter((item: SpotifyResolvedTrackItem) => Boolean(item.spotifyUri));

        setSpotifyQueue(mappedSpotifyTracks);
        setActiveQueueIndex(0);

        if (autoStartPlayback) {
          if (mappedSpotifyTracks[0]) {
            void playSpotifyTrackItem(mappedSpotifyTracks[0], 0);
          } else {
            loadSpotifyUriInController(
              buildSpotifyUri(target.spotifyType, target.id),
              target.embedUrl,
              true
            );
          }
        }
      } catch {
        setSpotifyQueue([]);
        if (autoStartPlayback) {
          loadSpotifyUriInController(
            buildSpotifyUri(target.spotifyType, target.id),
            target.embedUrl,
            true
          );
        }
      } finally {
        setResolvingSpotifyTracks(false);
      }
    },
    [ensureFreshSpotifyToken, loadSpotifyUriInController, playSpotifyTrackItem]
  );

  const playSpotifyQueueTrackAtIndex = useCallback(
    (idx: number) => {
      if (spotifyQueue.length === 0) {
        loadSpotifyUriInController(
          buildSpotifyUri(activeEmbed.spotifyType, activeEmbed.id),
          activeEmbed.embedUrl,
          true
        );
        return;
      }
      const wrappedIdx = ((idx % spotifyQueue.length) + spotifyQueue.length) % spotifyQueue.length;
      const chosen = spotifyQueue[wrappedIdx];
      if (!chosen) return;
      void playSpotifyTrackItem(chosen, wrappedIdx);
    },
    [
      activeEmbed.embedUrl,
      activeEmbed.id,
      activeEmbed.spotifyType,
      loadSpotifyUriInController,
      playSpotifyTrackItem,
      spotifyQueue,
    ]
  );

  // Load initial curated playlist silently on mount
  const initializedDefaultQueueRef = useRef(false);
  useEffect(() => {
    if (initializedDefaultQueueRef.current) return;
    initializedDefaultQueueRef.current = true;
    void resolveSpotifyTrackList(activeEmbed, false);
  }, [activeEmbed, resolveSpotifyTrackList]);

  useEffect(() => {
    return () => {
      if (previewAudioRef.current) {
        try {
          previewAudioRef.current.pause();
          previewAudioRef.current.removeAttribute('src');
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const loadIntoPlayer = useCallback(
    (nextItem: ActiveSpotifyEmbed) => {
      stopWebsitePlayersForSpotify();
      setActiveEmbed(nextItem);
      void resolveSpotifyTrackList(nextItem, true);
      const el = document.getElementById('kfx-spotify-live-player');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    },
    [resolveSpotifyTrackList, stopWebsitePlayersForSpotify]
  );

  // Load any shared Spotify playlist opened from the Social Feed
  useEffect(() => {
    if (!pendingSpotifyTarget) return;
    const targetEmbed: ActiveSpotifyEmbed = {
      id: pendingSpotifyTarget.id,
      spotifyType: pendingSpotifyTarget.spotifyType || 'playlist',
      title: pendingSpotifyTarget.title,
      subtitle: pendingSpotifyTarget.subtitle,
      embedUrl: pendingSpotifyTarget.embedUrl,
      canonicalUrl: pendingSpotifyTarget.canonicalUrl,
      thumbnailUrl: pendingSpotifyTarget.thumbnailUrl,
    };
    clearPendingSpotifyTarget();
    loadIntoPlayer(targetEmbed);
  }, [pendingSpotifyTarget, clearPendingSpotifyTarget, loadIntoPlayer]);

  const fetchUserPlaylistsWithToken = useCallback(
    async (
      token: string,
      notifySuccess = true,
      refreshTokenArg?: string,
      expiresInSec?: number
    ) => {
      if (!token) return;
      setLoadingSpotify(true);
      try {
        const resp = await fetch(resolveApiUrl('/api/spotify/playlists'), {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await resp.json();
        if (resp.ok) {
          const pls: SpotifyPlaylist[] = data.playlists || [];
          const displayName = data.profile?.displayName || 'Spotify Listener';
          const quotaNote = typeof data.developerQuotaNote === 'string' ? data.developerQuotaNote : '';
          const nextExp =
            typeof expiresInSec === 'number' && expiresInSec > 0
              ? Date.now() + expiresInSec * 1000
              : expiresAtRef.current || Date.now() + 3600 * 1000;
          const nextRefresh = refreshTokenArg || refreshTokenRef.current || '';

          setSpotifyPlaylists(pls);
          setSpotifyProfileName(displayName);
          setSpotifyAccessToken(token);
          if (nextRefresh) setSpotifyRefreshToken(nextRefresh);
          setSpotifyExpiresAtMs(nextExp);
          setSpotifyConnected(true);
          setDeveloperQuotaNote(quotaNote);

          persistSession({
            accessToken: token,
            refreshToken: nextRefresh,
            expiresAtMs: nextExp,
            profileName: displayName,
            playlists: pls,
            developerQuotaNote: quotaNote,
          });

          void fetchSpotifyAccountAndDevices(token);

          if (pls.length > 0 && pls[0].embedUrl) {
            const firstPlEmbed: ActiveSpotifyEmbed = {
              id: pls[0].id,
              spotifyType: 'playlist',
              title: pls[0].name,
              subtitle: `Your Spotify Playlist • ${pls[0].tracksTotal} tracks`,
              embedUrl: pls[0].embedUrl,
              canonicalUrl:
                pls[0].externalUrl || `https://open.spotify.com/playlist/${pls[0].id}`,
              thumbnailUrl: pls[0].imageUrl,
            };
            setActiveEmbed(firstPlEmbed);
            void resolveSpotifyTrackList(firstPlEmbed, false);
          }
          if (notifySuccess) {
            pushToast(
              quotaNote
                ? 'Spotify account connected! Search or paste any Spotify link below.'
                : 'Spotify account & playlists synced with Kamweflex!',
              'success'
            );
          }
        } else {
          sessionStorage.removeItem(SESSION_SPOTIFY_KEY);
          sessionStorage.removeItem(LEGACY_SESSION_KEY);
          setSpotifyConnected(false);
          setSpotifyAccessToken('');
          setSpotifyRefreshToken('');
          setSpotifyAccount(null);
          if (notifySuccess) {
            pushToast(data?.error || 'Spotify session expired. Please reconnect.', 'info');
          }
        }
      } catch {
        if (notifySuccess) {
          pushToast('Could not fetch Spotify playlists right now.', 'error');
        }
      } finally {
        setLoadingSpotify(false);
      }
    },
    [fetchSpotifyAccountAndDevices, persistSession, pushToast, resolveSpotifyTrackList]
  );

  // Run multi-tab browse search
  const runSpotifyBrowse = useCallback(
    async (queryText: string, typeFilter: SpotifyBrowseTab = browseTab) => {
      const q = queryText.trim();
      if (!q) return;
      if (typeFilter === 'library') {
        setBrowseTab('library');
        return;
      }
      setSearchingSpotify(true);
      try {
        const freshToken = await ensureFreshSpotifyToken();
        const headers: Record<string, string> = {};
        if (freshToken) {
          headers.Authorization = `Bearer ${freshToken}`;
        }
        const params = new URLSearchParams({
          q,
          type: typeFilter === 'all' ? 'all' : typeFilter,
        });
        const resp = await fetch(resolveApiUrl(`/api/spotify/browse?${params.toString()}`), { headers });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data?.ok) {
          setBrowseTracks(Array.isArray(data.tracks) ? data.tracks : []);
          setBrowseAlbums(Array.isArray(data.albums) ? data.albums : []);
          setBrowseArtists(Array.isArray(data.artists) ? data.artists : []);
          setBrowsePlaylists(Array.isArray(data.playlists) ? data.playlists : []);
        } else {
          setBrowseTracks([]);
          setBrowseAlbums([]);
          setBrowseArtists([]);
          setBrowsePlaylists([]);
        }
      } catch {
        pushToast('Unable to browse Spotify catalog right now.', 'error');
      } finally {
        setSearchingSpotify(false);
      }
    },
    [browseTab, ensureFreshSpotifyToken, pushToast]
  );

  // Inspect Artist Top Tracks & Albums
  const handleInspectArtist = async (artistId: string) => {
    if (!artistId) return;
    setLoadingArtistProfile(true);
    try {
      const freshToken = await ensureFreshSpotifyToken();
      const headers: Record<string, string> = {};
      if (freshToken) {
        headers.Authorization = `Bearer ${freshToken}`;
      }
      const resp = await fetch(resolveApiUrl(`/api/spotify/artist/${encodeURIComponent(artistId)}`), { headers });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data?.ok) {
        setInspectedArtistData({
          artist: data.artist || null,
          topTracks: Array.isArray(data.topTracks) ? data.topTracks : [],
          albums: Array.isArray(data.albums) ? data.albums : [],
        });
      } else {
        pushToast(data?.error || 'Could not load Spotify artist profile.', 'info');
      }
    } catch {
      pushToast('Network error loading Spotify artist catalog.', 'error');
    } finally {
      setLoadingArtistProfile(false);
    }
  };

  // Restore saved session + load status + curated thumbnails + initial browse
  useEffect(() => {
    try {
      const rawSession =
        sessionStorage.getItem(SESSION_SPOTIFY_KEY) || sessionStorage.getItem(LEGACY_SESSION_KEY);
      if (rawSession) {
        const parsed = JSON.parse(rawSession) as StoredSpotifySession;
        if (parsed.accessToken) {
          setSpotifyAccessToken(parsed.accessToken);
          setSpotifyRefreshToken(parsed.refreshToken || '');
          setSpotifyExpiresAtMs(parsed.expiresAtMs || 0);
          setSpotifyProfileName(parsed.profileName || parsed.account?.display_name || 'Spotify Listener');
          if (parsed.account) setSpotifyAccount(parsed.account);
          setSpotifyPlaylists(Array.isArray(parsed.playlists) ? parsed.playlists : []);
          if (parsed.developerQuotaNote) setDeveloperQuotaNote(parsed.developerQuotaNote);
          setSpotifyConnected(true);
          void fetchSpotifyAccountAndDevices(parsed.accessToken);
        }
      }
    } catch {
      // Ignore corrupt session
    }

    fetch(resolveApiUrl(`/api/spotify/status?origin=${encodeURIComponent(window.location.origin)}`))
      .then((r) =>
        r.ok && r.headers.get('content-type')?.includes('application/json') ? r.json() : null
      )
      .then((d) => {
        if (d) {
          setSpotifyConfigured(Boolean(d.configured));
          if (d.redirectUri) setSpotifyRedirectUri(d.redirectUri);
        }
      })
      .catch(() => {});

    fetch(resolveApiUrl('/api/spotify/curated'))
      .then((r) =>
        r.ok && r.headers.get('content-type')?.includes('application/json') ? r.json() : null
      )
      .then((d) => {
        if (Array.isArray(d?.items) && d.items.length > 0) {
          setCuratedChannels(d.items);
          setActiveEmbed((prev) => {
            const match = d.items.find((it: CuratedSpotifyChannel) => it.id === prev.id);
            if (!match) return prev;
            return {
              ...prev,
              title: match.title || prev.title,
              thumbnailUrl: match.thumbnailUrl || prev.thumbnailUrl,
            };
          });
        }
      })
      .catch(() => {});

    void runSpotifyBrowse('afrobeats', 'all');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Listen for OAuth popup messages (success & error)
  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.data?.provider !== 'spotify') return;

      if (
        event.data?.type === 'OAUTH_AUTH_SUCCESS' ||
        event.data?.type === 'SPOTIFY_AUTH_SUCCESS'
      ) {
        const token = String(event.data.accessToken || '').trim();
        const refresh = String(event.data.refreshToken || '').trim();
        const expiresIn = Number(event.data.expiresIn || 3600);
        if (!token) return;
        await fetchUserPlaylistsWithToken(token, true, refresh, expiresIn);
      } else if (event.data?.type === 'SPOTIFY_AUTH_ERROR') {
        const errText = String(
          event.data.error || 'Spotify authorization could not be completed.'
        );
        setShowRedirectHint(true);
        pushToast(errText, 'error');
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [fetchUserPlaylistsWithToken, pushToast]);

  const handleConnectSpotify = async () => {
    if (spotifyConnected && spotifyAccessToken) {
      const fresh = await ensureFreshSpotifyToken();
      await fetchUserPlaylistsWithToken(fresh, true);
      return;
    }

    try {
      const resp = await fetch(
        resolveApiUrl(`/api/spotify/auth-url?origin=${encodeURIComponent(window.location.origin)}`)
      );
      const data = await resp.json();
      if (!resp.ok || !data.url) {
        setShowRedirectHint(true);
        pushToast(
          'Personal Spotify OAuth keys are not added yet — use Official Spotify Embed & Search below!',
          'info'
        );
        return;
      }
      const popup = window.open(data.url, 'spotify_oauth_popup', 'width=560,height=700');
      if (!popup) {
        pushToast('Please allow popups in your browser to sign in to Spotify.', 'info');
      }
    } catch {
      pushToast('Unable to initiate Spotify OAuth connection.', 'error');
    }
  };

  const handleDisconnectSpotify = () => {
    sessionStorage.removeItem(SESSION_SPOTIFY_KEY);
    sessionStorage.removeItem(LEGACY_SESSION_KEY);
    setSpotifyConnected(false);
    setSpotifyAccessToken('');
    setSpotifyRefreshToken('');
    setSpotifyExpiresAtMs(0);
    setSpotifyAccount(null);
    setSpotifyProfileName('');
    setSpotifyPlaylists([]);
    setSpotifyDevices([]);
    setSelectedConnectDeviceId('');
    setPlaybackMode('embed');
    setPlaybackNotice('');
    pushToast('Disconnected personal Spotify account.', 'info');
  };

  const handleLoadCustomSpotifyLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = customLinkInput.trim();
    if (!raw) {
      pushToast('Paste a Spotify song, playlist, album, or artist link first.', 'info');
      return;
    }

    setLoadingCustomLink(true);
    try {
      const resp = await fetch(resolveApiUrl(`/api/spotify/oembed?url=${encodeURIComponent(raw)}`));
      const data = await resp.json();
      if (!resp.ok || !data?.ok || !data?.embedUrl) {
        pushToast(
          data?.error ||
            'Invalid link. Paste a Spotify URL like https://open.spotify.com/track/... or playlist/...',
          'error'
        );
        return;
      }

      const nextEmbed: ActiveSpotifyEmbed = {
        id: data.spotifyId,
        spotifyType: data.spotifyType,
        title: data.title || 'Spotify Stream',
        subtitle: `Verified Spotify ${String(data.spotifyType).toUpperCase()}`,
        embedUrl: data.embedUrl,
        canonicalUrl: data.canonicalUrl,
        thumbnailUrl: data.thumbnailUrl,
      };

      loadIntoPlayer(nextEmbed);
      setCustomLinkInput('');
      setRecentEmbeds((prev) => {
        const deduped = [nextEmbed, ...prev.filter((item) => item.embedUrl !== nextEmbed.embedUrl)].slice(
          0,
          6
        );
        try {
          localStorage.setItem(RECENT_LINKS_KEY, JSON.stringify(deduped));
        } catch {
          // Ignore storage errors
        }
        return deduped;
      });
      pushToast(`Now loading "${nextEmbed.title}" directly from Spotify!`, 'success');
    } catch {
      pushToast('Could not load Spotify link. Check the URL and try again.', 'error');
    } finally {
      setLoadingCustomLink(false);
    }
  };

  const handleSearchSpotify = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    if (q.includes('spotify.com/') || q.toLowerCase().startsWith('spotify:')) {
      setCustomLinkInput(q);
      setSearchingSpotify(true);
      try {
        const resp = await fetch(resolveApiUrl(`/api/spotify/oembed?url=${encodeURIComponent(q)}`));
        const data = await resp.json();
        if (resp.ok && data?.ok && data?.embedUrl) {
          loadIntoPlayer({
            id: data.spotifyId,
            spotifyType: data.spotifyType,
            title: data.title || 'Spotify Stream',
            subtitle: `Spotify ${String(data.spotifyType).toUpperCase()}`,
            embedUrl: data.embedUrl,
            canonicalUrl: data.canonicalUrl,
            thumbnailUrl: data.thumbnailUrl,
          });
          pushToast(`Loaded "${data.title || 'Spotify Stream'}" from Spotify!`, 'success');
          return;
        }
      } finally {
        setSearchingSpotify(false);
      }
    }

    await runSpotifyBrowse(q, browseTab === 'library' ? 'all' : browseTab);
  };

  const handleCopyRedirectUri = async () => {
    try {
      await navigator.clipboard.writeText(spotifyRedirectUri);
      pushToast('Spotify Callback URI copied to clipboard!', 'success');
    } catch {
      pushToast(spotifyRedirectUri, 'info');
    }
  };

  const filteredPlaylists = useMemo(() => {
    if (!playlistFilter.trim()) return spotifyPlaylists;
    const q = playlistFilter.toLowerCase();
    return spotifyPlaylists.filter((pl) => pl.name.toLowerCase().includes(q));
  }, [spotifyPlaylists, playlistFilter]);

  const activeSpotifyTrack = spotifyQueue[activeQueueIndex] || null;
  const activeVerifiedId = activeSpotifyTrack?.spotifyId || activeEmbed.id;

  const visibleBrowseItems = useMemo(() => {
    if (browseTab === 'track') return browseTracks;
    if (browseTab === 'album') return browseAlbums;
    if (browseTab === 'artist') return browseArtists;
    if (browseTab === 'playlist') return browsePlaylists;
    return [
      ...browseTracks.slice(0, 6),
      ...browseAlbums.slice(0, 4),
      ...browseArtists.slice(0, 4),
      ...browsePlaylists.slice(0, 4),
    ];
  }, [browseAlbums, browseArtists, browsePlaylists, browseTab, browseTracks]);

  const handleBrowseCardClick = (item: SpotifyBrowseCardItem) => {
    if (item.spotifyType === 'artist') {
      void handleInspectArtist(item.spotifyId || item.id);
      return;
    }
    if (item.spotifyType === 'track') {
      const resolvedTrack: SpotifyResolvedTrackItem = {
        id: `spotify-track-${item.spotifyId || item.id}`,
        spotifyId: item.spotifyId || item.id,
        spotifyUri: item.spotifyUri || `spotify:track:${item.id}`,
        embedUrl: item.embedUrl,
        externalUrl: item.externalUrl,
        title: item.title,
        artistName: item.subtitle.replace(/^Song\s*•\s*/i, ''),
        coverUrl: item.imageUrl || BRAND_LOGO_URL,
        durationLabel: item.durationSec ? formatPlayerClock(item.durationSec) : '3:30',
        previewUrl: item.previewUrl || undefined,
        durationSec: item.durationSec,
        albumName: item.albumName,
        albumId: item.albumId,
        artistId: item.artistId,
      };
      setActiveEmbed({
        id: resolvedTrack.spotifyId,
        spotifyType: 'track',
        title: resolvedTrack.title,
        subtitle: resolvedTrack.artistName,
        embedUrl: resolvedTrack.embedUrl,
        canonicalUrl: resolvedTrack.externalUrl,
        thumbnailUrl: resolvedTrack.coverUrl,
      });
      setSpotifyQueue((prev) => {
        const existsIdx = prev.findIndex((t) => t.spotifyId === resolvedTrack.spotifyId);
        if (existsIdx >= 0) {
          void playSpotifyTrackItem(prev[existsIdx], existsIdx);
          return prev;
        }
        const next = [resolvedTrack, ...prev];
        void playSpotifyTrackItem(resolvedTrack, 0);
        return next;
      });
      const el = document.getElementById('kfx-spotify-live-player');
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    loadIntoPlayer({
      id: item.spotifyId || item.id,
      spotifyType: item.spotifyType,
      title: item.title,
      subtitle: item.subtitle,
      embedUrl: item.embedUrl,
      canonicalUrl: item.externalUrl,
      thumbnailUrl: item.imageUrl,
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-6">
      {/* Top Navigation & Account Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setActivePage(ActivePageView.HOME)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {spotifyConnected && (
            <>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold ${
                  isPremiumAccount
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {spotifyProfileName} •{' '}
                  {isPremiumAccount ? 'Spotify Premium (Web SDK)' : 'Spotify Free (Preview / Embed)'}
                </span>
              </span>
              <button
                type="button"
                onClick={handleDisconnectSpotify}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:text-rose-500 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Hero Banner */}
      <section
        className={`${themeSettings.cardCornerRadius} border border-zinc-200 dark:border-[#282828] bg-gradient-to-br from-[#1DB954]/20 via-[#181818] to-[#121212] text-white p-5 sm:p-8 space-y-4 shadow-xl`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-extrabold uppercase tracking-wider">
            <ListMusic className="w-4 h-4" />
            <span>Kamweflex × Official Spotify Streaming Hub</span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Exact-ID Verified Spotify Audio Only</span>
          </span>
        </div>

        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          Stream Official Spotify Tracks, Albums, Artists &amp; Playlists
        </h1>

        <p className="text-xs sm:text-sm text-[#B3B3B3] max-w-3xl leading-relaxed">
          Every track ID is matched directly to Spotify Web API, Spotify Web Playback SDK (for Premium accounts), official 30-second Spotify previews, or Spotify&apos;s official Embed player — never substituted with third-party MP3s.
        </p>

        <div className="pt-1 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleConnectSpotify}
            disabled={loadingSpotify}
            className="kfx-neon-btn px-5 py-2.5 rounded-full bg-gradient-to-r from-[#1DB954] to-[#1ED760] hover:brightness-105 text-[#050505] font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 shadow-lg transition-all cursor-pointer"
          >
            {loadingSpotify ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <ListMusic className="w-4 h-4" />
            )}
            <span>
              {loadingSpotify
                ? 'Syncing Spotify Account...'
                : spotifyConnected
                ? 'Refresh My Spotify Account'
                : 'Connect Personal Spotify Account'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActivePage(ActivePageView.VIDEOS)}
            className="px-4 py-2.5 rounded-full bg-[#242424] hover:bg-[#282828] border border-[#282828] text-zinc-100 font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Music className="w-4 h-4 text-[#1DB954]" />
            <span>Explore Music Videos</span>
          </button>

          {(isAdmin || showRedirectHint || !spotifyConfigured) && (
            <button
              type="button"
              onClick={() => setShowRedirectHint((prev) => !prev)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-zinc-200 transition-colors cursor-pointer"
            >
              {spotifyConfigured ? 'OAuth Callback Info' : 'Personal OAuth Setup Info'}
            </button>
          )}
        </div>

        {/* Spotify Connect Devices & Account Tier Selector (Shown when signed in) */}
        {spotifyConnected && (
          <div className="p-3.5 rounded-2xl bg-black/45 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Laptop className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <div className="font-extrabold text-white">
                  Spotify Connect Devices {isPremiumAccount ? '(Full SDK Ready)' : '(Premium Required for Remote Control)'}
                </div>
                <div className="text-[11px] text-zinc-400">
                  {sdkPlayerReady && sdkDeviceId
                    ? 'Kamweflex Browser Web Playback SDK connected.'
                    : 'Use Spotify Connect below or Official Embed Player.'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedConnectDeviceId || sdkDeviceId}
                onChange={(e) => void handleTransferConnectDevice(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs text-white font-bold max-w-[220px]"
              >
                {sdkDeviceId && (
                  <option value={sdkDeviceId}>Kamweflex Web Player (This Browser)</option>
                )}
                {spotifyDevices
                  .filter((d) => d.id && d.id !== sdkDeviceId)
                  .map((dev) => (
                    <option key={dev.id} value={dev.id}>
                      {dev.name} ({dev.type}) {dev.is_active ? '• Active' : ''}
                    </option>
                  ))}
                {!sdkDeviceId && spotifyDevices.length === 0 && (
                  <option value="">No active Connect devices</option>
                )}
              </select>
              <button
                type="button"
                disabled={loadingDevices}
                onClick={() => void fetchSpotifyAccountAndDevices()}
                title="Refresh Spotify Connect Devices"
                className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingDevices ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        )}

        {showRedirectHint && (
          <div className="mt-2 p-3.5 rounded-2xl bg-black/50 border border-emerald-500/30 space-y-2 text-xs text-zinc-200">
            <div className="font-bold text-emerald-400">
              {spotifyConfigured
                ? 'Spotify OAuth2 Credentials Detected — Whitelist Callback URI:'
                : 'Personal OAuth Setup (Official Embed & Catalog Preview Work Without Login!):'}
            </div>
            <p className="text-[11px] text-zinc-300 leading-relaxed">
              Configure your Spotify App Client ID and Client Secret in your server Functions environment variables and whitelist this Redirect URI in your Spotify Developer Dashboard:
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-[11px] text-emerald-300 break-all">
                {spotifyRedirectUri}
              </code>
              <button
                type="button"
                onClick={handleCopyRedirectUri}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy URI</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Official Spotify Player Controller + Track Queue */}
      <section
        id="kfx-spotify-live-player"
        className={`${themeSettings.cardCornerRadius} border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-4 sm:p-6 space-y-4 shadow-md`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden bg-zinc-900 border border-emerald-500/40 shrink-0 shadow-md">
              <ResilientImage
                src={activeSpotifyTrack?.coverUrl || activeEmbed.thumbnailUrl}
                fallbackSrc={activeEmbed.thumbnailUrl}
                kind="cover"
                alt={activeSpotifyTrack?.title || activeEmbed.title}
                loading="eager"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-600 dark:text-emerald-400">
                  <Disc3 className={`w-3 h-3 ${spotifyIsPlaying ? 'animate-spin' : ''}`} />
                  <span>
                    {loadingPlayback
                      ? 'Verifying Spotify Stream...'
                      : playbackMode === 'sdk'
                      ? 'Full Playback • Spotify Web Playback SDK'
                      : playbackMode === 'preview' || usingPreviewAudio
                      ? '30s Official Spotify Preview'
                      : resolvingSpotifyTracks
                      ? 'Loading Tracklist...'
                      : 'Official Spotify Embed Player'}
                  </span>
                </span>
                {activeVerifiedId && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono-num font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300">
                    <ShieldCheck className="w-3 h-3 text-emerald-500" />
                    <span>Verified Spotify Track ID: {activeVerifiedId}</span>
                  </span>
                )}
              </div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white truncate mt-1">
                {activeSpotifyTrack?.title || activeEmbed.title}
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 truncate">
                {activeSpotifyTrack?.artistName || activeEmbed.subtitle}
                {activeSpotifyTrack?.albumName ? ` • ${activeSpotifyTrack.albumName}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(activeSpotifyTrack?.spotifyId ||
              (activeEmbed.spotifyType === 'track' ? activeEmbed.id : '')) && (
              <>
                <button
                  type="button"
                  disabled={Boolean(savingSpotifyTrackId)}
                  onClick={() => {
                    const tid =
                      activeSpotifyTrack?.spotifyId ||
                      (activeEmbed.spotifyType === 'track' ? activeEmbed.id : '');
                    if (tid) void handleSaveTrackToSpotify(tid);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                    savedSpotifyTrackIds[
                      activeSpotifyTrack?.spotifyId ||
                        (activeEmbed.spotifyType === 'track' ? activeEmbed.id : '')
                    ]
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white hover:border-emerald-500/60'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      savedSpotifyTrackIds[
                        activeSpotifyTrack?.spotifyId ||
                          (activeEmbed.spotifyType === 'track' ? activeEmbed.id : '')
                      ]
                        ? 'fill-emerald-500 text-emerald-500'
                        : 'text-emerald-500'
                    }`}
                  />
                  <span>
                    {savedSpotifyTrackIds[
                      activeSpotifyTrack?.spotifyId ||
                        (activeEmbed.spotifyType === 'track' ? activeEmbed.id : '')
                    ]
                      ? 'Saved in Spotify'
                      : 'Save to Spotify'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setOfflineModalTrack(
                      activeSpotifyTrack || {
                        id: activeEmbed.id,
                        spotifyId: activeEmbed.id,
                        spotifyUri: buildSpotifyUri(activeEmbed.spotifyType, activeEmbed.id),
                        embedUrl: activeEmbed.embedUrl,
                        externalUrl: activeEmbed.canonicalUrl,
                        title: activeEmbed.title,
                        artistName: activeEmbed.subtitle,
                        coverUrl: activeEmbed.thumbnailUrl || BRAND_LOGO_URL,
                        durationLabel: '3:30',
                      }
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-900 dark:text-white hover:border-emerald-500/60 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Offline Access</span>
                </button>
              </>
            )}

            <a
              href={activeSpotifyTrack?.externalUrl || activeEmbed.canonicalUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-bold text-zinc-900 dark:text-white hover:border-emerald-500/60 transition-colors"
            >
              <span>Open in Spotify App</span>
              <ExternalLink className="w-3.5 h-3.5 text-emerald-500" />
            </a>
          </div>
        </div>

        {/* Honest Playback Tier Notice when Free / Unauthenticated */}
        {playbackNotice && (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div className="flex-1">{playbackNotice}</div>
          </div>
        )}

        <div className="rounded-2xl bg-gradient-to-br from-zinc-950 via-[#0B1711] to-zinc-950 border border-emerald-500/30 p-4 sm:p-5 text-white space-y-4">
          {/* Official 30-Second Spotify Preview Audio Element (ONLY receives verified p.scdn.co URLs) */}
          <audio
            ref={previewAudioRef}
            preload="none"
            className="hidden"
            onPlay={() => {
              stopWebsitePlayersForSpotify();
              setSpotifyIsPlaying(true);
            }}
            onPause={() => {
              if (usingPreviewRef.current) {
                setSpotifyIsPlaying(false);
              }
            }}
            onLoadedMetadata={(e) => {
              const dur = Number(e.currentTarget.duration || 0);
              if (Number.isFinite(dur) && dur > 0) {
                setSpotifyDurSec(dur);
              }
            }}
            onTimeUpdate={(e) => {
              if (!usingPreviewRef.current) return;
              const cur = Number(e.currentTarget.currentTime || 0);
              const dur = Number(e.currentTarget.duration || 0);
              setSpotifyPosSec(cur);
              if (Number.isFinite(dur) && dur > 0) {
                setSpotifyDurSec(dur);
              }
            }}
            onEnded={() => {
              if (!usingPreviewRef.current) return;
              if (repeatRef.current && previewAudioRef.current) {
                previewAudioRef.current.currentTime = 0;
                void previewAudioRef.current.play().catch(() => {});
                return;
              }
              const q = queueRef.current;
              if (q.length > 1) {
                const nextIdx = (activeIdxRef.current + 1) % q.length;
                playSpotifyQueueTrackAtIndex(nextIdx);
              } else {
                setSpotifyIsPlaying(false);
              }
            }}
          />

          {/* Official Spotify Embed IFrame API Stage */}
          <div className="rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-800">
            <div ref={embedMountRef} className={controllerReady ? 'w-full block' : 'hidden'} />
            {!controllerReady && fallbackIframeSrc && (
              <iframe
                key={fallbackIframeSrc}
                title={`Spotify Official Player - ${activeEmbed.title}`}
                src={fallbackIframeSrc}
                width="100%"
                height={352}
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
                className="w-full border-0 block"
              />
            )}
          </div>

          {/* Synchronized Transport Controls */}
          <div className="space-y-3 pt-1">
            <div className="space-y-1">
              <input
                type="range"
                min={0}
                max={Math.max(1, spotifyDurSec || 30)}
                step={0.5}
                value={Math.min(spotifyPosSec, Math.max(1, spotifyDurSec || 30))}
                onChange={(e) => {
                  const sec = Number(e.target.value);
                  setSpotifyPosSec(sec);
                  if (usingPreviewRef.current && previewAudioRef.current) {
                    previewAudioRef.current.currentTime = sec;
                  } else if (sdkPlayerReady && sdkPlayerRef.current && playbackMode === 'sdk') {
                    void sdkPlayerRef.current.seek(Math.round(sec * 1000)).catch(() => {});
                  } else {
                    embedControllerRef.current?.seek(sec);
                  }
                }}
                aria-label="Seek Spotify track position"
                className="w-full h-2 rounded-lg accent-emerald-500 bg-zinc-800 cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11px] font-mono-num text-zinc-400">
                <span>{formatPlayerClock(spotifyPosSec)}</span>
                <span className="text-emerald-400 font-bold">
                  {playbackMode === 'sdk'
                    ? 'Spotify Web Playback SDK (Full Length)'
                    : usingPreviewAudio
                    ? '30s Official Spotify Preview'
                    : 'Official Spotify Embed Stream'}
                  {spotifyQueue.length > 0
                    ? ` (${activeQueueIndex + 1}/${spotifyQueue.length})`
                    : ''}
                </span>
                <span>{formatPlayerClock(spotifyDurSec)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800/90">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => playSpotifyQueueTrackAtIndex(activeQueueIndex - 1)}
                  disabled={spotifyQueue.length === 0}
                  title="Previous Spotify Track"
                  className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition cursor-pointer disabled:opacity-40"
                >
                  <SkipBack className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopWebsitePlayersForSpotify();
                    if (usingPreviewRef.current && previewAudioRef.current?.src) {
                      if (previewAudioRef.current.paused) {
                        void previewAudioRef.current.play().catch(() => {});
                      } else {
                        previewAudioRef.current.pause();
                      }
                    } else if (sdkPlayerReady && sdkPlayerRef.current && playbackMode === 'sdk') {
                      void sdkPlayerRef.current.togglePlay().catch(() => {});
                    } else if (activeSpotifyTrack) {
                      void playSpotifyTrackItem(activeSpotifyTrack, activeQueueIndex);
                    } else if (embedControllerRef.current) {
                      embedControllerRef.current.togglePlay();
                    } else {
                      loadSpotifyUriInController(
                        buildSpotifyUri(activeEmbed.spotifyType, activeEmbed.id),
                        activeEmbed.embedUrl,
                        true
                      );
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs inline-flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition cursor-pointer"
                >
                  {loadingPlayback ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verifying Track...</span>
                    </>
                  ) : spotifyIsPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>
                        {isPremiumAccount && sdkPlayerReady ? 'Play Full Track (SDK)' : 'Play Spotify Track'}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => playSpotifyQueueTrackAtIndex(activeQueueIndex + 1)}
                  disabled={spotifyQueue.length === 0}
                  title="Next Spotify Track"
                  className="p-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition cursor-pointer disabled:opacity-40"
                >
                  <SkipForward className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setRepeatCurrentSong((prev) => !prev)}
                  title="Repeat Current Spotify Song"
                  className={`p-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    repeatCurrentSong
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  <Repeat className="w-4 h-4" />
                </button>
              </div>

              {/* Volume Control */}
              <div className="flex items-center gap-2 bg-zinc-900/90 border border-zinc-800 rounded-xl px-3 py-1.5">
                <button
                  type="button"
                  onClick={toggleMuteVolume}
                  title={sdkMuted ? 'Unmute Volume' : 'Mute Volume'}
                  className="text-zinc-300 hover:text-emerald-400 cursor-pointer"
                >
                  {sdkMuted ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={sdkMuted ? 0 : sdkVolume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Spotify Player Volume"
                  className="w-20 sm:w-24 h-1.5 rounded-lg accent-emerald-500 bg-zinc-700 cursor-pointer"
                />
                <span className="text-[10px] font-mono-num text-zinc-400 w-8 text-right">
                  {Math.round((sdkMuted ? 0 : sdkVolume) * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Verified Spotify Tracklist */}
          {spotifyQueue.length > 0 && (
            <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 px-1">
                Verified Spotify Tracklist ({spotifyQueue.length} Songs)
              </div>
              {spotifyQueue.map((qt, idx) => {
                const isRowSelected = idx === activeQueueIndex;
                const isRowPlaying = isRowSelected && spotifyIsPlaying;
                return (
                  <div
                    key={`${qt.spotifyUri}-${idx}`}
                    className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition ${
                      isRowSelected
                        ? 'bg-emerald-500/20 border border-emerald-500/40 text-white'
                        : 'bg-zinc-900/70 hover:bg-zinc-900 border border-zinc-800/70 text-zinc-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        stopWebsitePlayersForSpotify();
                        if (isRowSelected && usingPreviewRef.current && previewAudioRef.current?.src) {
                          if (previewAudioRef.current.paused) {
                            void previewAudioRef.current.play().catch(() => {});
                          } else {
                            previewAudioRef.current.pause();
                          }
                        } else if (
                          isRowSelected &&
                          sdkPlayerReady &&
                          sdkPlayerRef.current &&
                          playbackMode === 'sdk'
                        ) {
                          void sdkPlayerRef.current.togglePlay().catch(() => {});
                        } else {
                          playSpotifyQueueTrackAtIndex(idx);
                        }
                      }}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="w-5 text-[11px] font-mono-num font-extrabold text-emerald-400 shrink-0">
                        {idx + 1}
                      </span>
                      <ResilientImage
                        src={qt.coverUrl}
                        fallbackSrc={activeEmbed.thumbnailUrl}
                        kind="cover"
                        alt={qt.title}
                        className="w-9 h-9 rounded-lg object-cover shrink-0 bg-zinc-800"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{qt.title}</div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {qt.artistName}
                          {qt.albumName ? ` • ${qt.albumName}` : ''}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {qt.artistId && (
                        <button
                          type="button"
                          onClick={() => void handleInspectArtist(qt.artistId!)}
                          title="View Artist Top Tracks & Albums"
                          className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-cyan-400 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {qt.spotifyId && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleSaveTrackToSpotify(qt.spotifyId)}
                            title="Save song to your Spotify Library"
                            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-emerald-400 cursor-pointer"
                          >
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                savedSpotifyTrackIds[qt.spotifyId]
                                  ? 'fill-emerald-500 text-emerald-500'
                                  : ''
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => setOfflineModalTrack(qt)}
                            title="Offline / Spotify Library options"
                            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-emerald-400 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <span className="text-[11px] font-mono-num text-zinc-400">
                        {qt.durationLabel || '3:30'}
                      </span>
                      <button
                        type="button"
                        onClick={() => playSpotifyQueueTrackAtIndex(idx)}
                        className="cursor-pointer"
                      >
                        {isRowPlaying ? (
                          <Pause className="w-4 h-4 text-emerald-400 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 text-emerald-400 fill-current" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Licensing Compliance Note */}
          <div className="p-3 rounded-xl bg-zinc-900/90 border border-zinc-800 flex items-start gap-2.5 text-[11px] text-zinc-300 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <strong className="text-white">Official Spotify API &amp; DRM Compliance:</strong>{' '}
              Spotify DRM prevents exporting raw MP3 files from Spotify streams. Full-track playback inside Kamweflex requires a connected Spotify Premium account via the Web Playback SDK; Free/guest users enjoy verified 30s Official Spotify Previews or the Official Spotify Embed Player.
            </div>
          </div>
        </div>

        {/* Paste Any Spotify Link */}
        <form
          onSubmit={handleLoadCustomSpotifyLink}
          className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <div className="relative flex-1">
            <Link2 className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={customLinkInput}
              onChange={(e) => setCustomLinkInput(e.target.value)}
              placeholder="Paste any Spotify track, playlist, album, or artist link (https://open.spotify.com/...)..."
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            disabled={loadingCustomLink}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            {loadingCustomLink ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{loadingCustomLink ? 'Loading...' : 'Play Spotify Link'}</span>
          </button>
        </form>

        {recentEmbeds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
              Recent Links:
            </span>
            {recentEmbeds.map((item) => (
              <button
                key={item.embedUrl}
                type="button"
                onClick={() => loadIntoPlayer(item)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer truncate max-w-[220px] ${
                  activeEmbed.embedUrl === item.embedUrl
                    ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                    : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-emerald-500/50'
                }`}
              >
                {item.title}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Multi-Tab Spotify Catalog Browser (Tracks / Albums / Artists / Playlists / My Library) */}
      <section
        className={`${themeSettings.cardCornerRadius} border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-4 sm:p-5 space-y-4 shadow-sm`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
              <Disc3 className="w-4 h-4 text-emerald-500" />
              <span>Browse Spotify Catalog</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Search Tracks, Albums, Artists &amp; Playlists directly via Spotify Web API.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'track', label: `Tracks (${browseTracks.length})` },
                { id: 'album', label: `Albums (${browseAlbums.length})` },
                { id: 'artist', label: `Artists (${browseArtists.length})` },
                { id: 'playlist', label: `Playlists (${browsePlaylists.length})` },
                { id: 'library', label: `My Library (${spotifyPlaylists.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setBrowseTab(tab.id);
                  if (tab.id !== 'library' && searchQuery.trim()) {
                    void runSpotifyBrowse(searchQuery, tab.id);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  browseTab === tab.id
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSearchSpotify} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Spotify songs, artists, albums, Afrobeats, Amapiano, or paste a Spotify URI..."
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            disabled={searchingSpotify}
            className="px-5 py-2.5 rounded-xl bg-zinc-900 dark:bg-emerald-600 hover:bg-zinc-800 dark:hover:bg-emerald-500 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            {searchingSpotify ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            <span>{searchingSpotify ? 'Searching...' : 'Search Spotify'}</span>
          </button>
        </form>

        {/* Artist Profile & Top Tracks Inspector Drawer */}
        {(loadingArtistProfile || inspectedArtistData) && (
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-emerald-500/35 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                {inspectedArtistData?.artist?.imageUrl && (
                  <ResilientImage
                    src={inspectedArtistData.artist.imageUrl}
                    kind="avatar"
                    alt={inspectedArtistData.artist.name}
                    className="w-12 h-12 rounded-xl object-cover shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase text-emerald-500">
                    Spotify Artist Catalog
                  </div>
                  <div className="text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                    {loadingArtistProfile
                      ? 'Loading Artist Catalog...'
                      : inspectedArtistData?.artist?.name || 'Spotify Artist'}
                  </div>
                  {inspectedArtistData?.artist && (
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {inspectedArtistData.artist.followers.toLocaleString()} Followers
                      {inspectedArtistData.artist.genres.length > 0
                        ? ` • ${inspectedArtistData.artist.genres.slice(0, 3).join(', ')}`
                        : ''}
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedArtistData(null)}
                className="p-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!loadingArtistProfile && inspectedArtistData && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase text-zinc-500">
                    Top Tracks
                  </div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {inspectedArtistData.topTracks.map((tr) => (
                      <button
                        key={tr.spotifyId}
                        type="button"
                        onClick={() => {
                          setSpotifyQueue(inspectedArtistData.topTracks);
                          const idx = inspectedArtistData.topTracks.findIndex(
                            (x) => x.spotifyId === tr.spotifyId
                          );
                          void playSpotifyTrackItem(tr, Math.max(0, idx));
                        }}
                        className="w-full p-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/60 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ResilientImage
                            src={tr.coverUrl}
                            kind="cover"
                            alt={tr.title}
                            className="w-8 h-8 rounded-lg object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate text-zinc-900 dark:text-white">
                              {tr.title}
                            </div>
                            <div className="text-[10px] text-zinc-500 truncate">{tr.albumName}</div>
                          </div>
                        </div>
                        <Play className="w-3.5 h-3.5 text-emerald-500 fill-current shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase text-zinc-500">
                    Albums &amp; Singles
                  </div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {inspectedArtistData.albums.map((al) => (
                      <button
                        key={al.id}
                        type="button"
                        onClick={() => handleBrowseCardClick(al)}
                        className="w-full p-2 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/60 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ResilientImage
                            src={al.imageUrl}
                            kind="cover"
                            alt={al.title}
                            className="w-8 h-8 rounded-lg object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate text-zinc-900 dark:text-white">
                              {al.title}
                            </div>
                            <div className="text-[10px] text-zinc-500 truncate">{al.subtitle}</div>
                          </div>
                        </div>
                        <ListMusic className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Browse Grid */}
        {browseTab !== 'library' && visibleBrowseItems.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
            {visibleBrowseItems.map((res) => {
              const isCurrent = activeEmbed.id === (res.spotifyId || res.id);
              return (
                <button
                  key={`${res.spotifyType}-${res.id}`}
                  type="button"
                  onClick={() => handleBrowseCardClick(res)}
                  className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                    isCurrent
                      ? 'border-emerald-500 bg-emerald-500/10'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 hover:border-emerald-500/60'
                  }`}
                >
                  {res.imageUrl ? (
                    <ResilientImage
                      src={res.imageUrl}
                      kind={res.spotifyType === 'artist' ? 'avatar' : 'cover'}
                      alt={res.title}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 bg-zinc-800"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-500 shrink-0">
                      <Music className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[9px] font-black uppercase shrink-0">
                        {res.spotifyType}
                      </span>
                      <div className="font-bold text-xs text-zinc-900 dark:text-white truncate">
                        {res.title}
                      </div>
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-300 truncate mt-0.5">
                      {res.subtitle}
                    </div>
                  </div>
                  <Play className="w-4 h-4 text-emerald-500 shrink-0 fill-current" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Curated Naija & African Official Spotify Channels */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
              Featured Naija &amp; African Spotify Playlists
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-300">
              Tap any playlist card below to inspect and stream its verified Spotify tracks above.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {curatedChannels.map((ch) => {
            const isSelected = activeEmbed.id === ch.id;
            return (
              <div
                key={ch.id}
                onClick={() =>
                  loadIntoPlayer({
                    id: ch.id,
                    spotifyType: ch.spotifyType,
                    title: ch.title,
                    subtitle: ch.subtitle,
                    embedUrl: ch.embedUrl,
                    canonicalUrl: ch.canonicalUrl,
                    thumbnailUrl: ch.thumbnailUrl,
                  })
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    loadIntoPlayer({
                      id: ch.id,
                      spotifyType: ch.spotifyType,
                      title: ch.title,
                      subtitle: ch.subtitle,
                      embedUrl: ch.embedUrl,
                      canonicalUrl: ch.canonicalUrl,
                      thumbnailUrl: ch.thumbnailUrl,
                    });
                  }
                }}
                className={`${themeSettings.cardCornerRadius} p-4 border transition-all cursor-pointer flex flex-col justify-between gap-3 shadow-sm ${
                  isSelected
                    ? 'bg-[#1DB954]/10 border-[#1DB954] ring-1 ring-[#1DB954]/40'
                    : 'bg-white dark:bg-[#181818] border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  {ch.thumbnailUrl ? (
                    <ResilientImage
                      src={ch.thumbnailUrl}
                      kind="cover"
                      alt={ch.title}
                      className="w-16 h-16 rounded-2xl object-cover shrink-0 bg-zinc-800 shadow"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-900 flex items-center justify-center text-white shrink-0 shadow">
                      <ListMusic className="w-7 h-7" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold uppercase tracking-wide">
                      {ch.genreTag}
                    </span>
                    <h3 className="font-bold text-sm text-zinc-900 dark:text-white line-clamp-2 leading-snug">
                      {ch.title}
                    </h3>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-300 line-clamp-2">
                      {ch.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isSelected ? 'Loaded in Spotify Player' : 'Play from Spotify'}</span>
                  </span>

                  <a
                    href={ch.canonicalUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-emerald-500 transition-colors"
                    title="Open on Spotify"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Personal Synced Spotify Library */}
      {spotifyConnected ? (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
              Your Synced Personal Playlists ({filteredPlaylists.length})
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={playlistFilter}
                onChange={(e) => setPlaylistFilter(e.target.value)}
                placeholder="Filter synced playlists..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {developerQuotaNote && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-zinc-800 dark:text-zinc-200 leading-relaxed">
              {developerQuotaNote}
            </div>
          )}

          {filteredPlaylists.length === 0 ? (
            <div className="rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-xs text-zinc-600 dark:text-zinc-300">
              {developerQuotaNote
                ? 'Paste any of your Spotify playlist or song links in the player bar above to load them right here on Kamweflex.'
                : 'No personal Spotify playlists found matching your filter.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPlaylists.map((pl) => {
                const embedUrl =
                  pl.embedUrl ||
                  `https://open.spotify.com/embed/playlist/${pl.id}?utm_source=generator&theme=0`;
                const isSelected = activeEmbed.id === pl.id;
                return (
                  <div
                    key={pl.id}
                    onClick={() =>
                      loadIntoPlayer({
                        id: pl.id,
                        spotifyType: 'playlist',
                        title: pl.name,
                        subtitle: `Your Spotify Playlist • ${pl.tracksTotal} tracks`,
                        embedUrl,
                        canonicalUrl:
                          pl.externalUrl || `https://open.spotify.com/playlist/${pl.id}`,
                        thumbnailUrl: pl.imageUrl,
                      })
                    }
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        loadIntoPlayer({
                          id: pl.id,
                          spotifyType: 'playlist',
                          title: pl.name,
                          subtitle: `Your Spotify Playlist • ${pl.tracksTotal} tracks`,
                          embedUrl,
                          canonicalUrl:
                            pl.externalUrl || `https://open.spotify.com/playlist/${pl.id}`,
                          thumbnailUrl: pl.imageUrl,
                        });
                      }
                    }}
                    className={`${themeSettings.cardCornerRadius} p-4 border flex items-center justify-between gap-3 transition-all shadow-sm cursor-pointer ${
                      isSelected
                        ? 'bg-[#1DB954]/10 border-[#1DB954]'
                        : 'bg-white dark:bg-[#181818] border-zinc-200 dark:border-[#282828] hover:border-[#1DB954]/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {pl.imageUrl ? (
                        <ResilientImage
                          src={pl.imageUrl}
                          kind="cover"
                          alt={pl.name}
                          className="w-14 h-14 rounded-xl object-cover shrink-0 bg-[#242424]"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500 shrink-0">
                          <ListMusic className="w-6 h-6" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-zinc-900 dark:text-white truncate">
                          {pl.name}
                        </div>
                        <div className="text-xs text-zinc-600 dark:text-zinc-300 font-mono-num mt-0.5">
                          {pl.tracksTotal} tracks • {isSelected ? 'Loaded' : 'Tap to Play'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Play className="w-4 h-4 text-emerald-500 fill-current" />
                      {pl.externalUrl && (
                        <a
                          href={pl.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-500"
                          title="Open in Spotify"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section
          className={`${themeSettings.cardCornerRadius} border border-zinc-200 dark:border-[#282828] bg-white dark:bg-[#181818] p-6 sm:p-8 text-center space-y-2`}
        >
          <ListMusic className="w-9 h-9 text-[#16A34A] mx-auto" />
          <h3 className="font-bold text-base text-zinc-900 dark:text-white">
            Want Your Private Spotify Library &amp; Premium Web SDK Here?
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-300 max-w-lg mx-auto">
            All featured playlists and pasted Spotify links stream directly via Spotify with zero login required. Connect your personal Spotify account anytime to sync your library or stream full tracks with Spotify Premium.
          </p>
        </section>
      )}

      {/* Honest Offline / Library Save Modal */}
      {offlineModalTrack && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <ResilientImage
                  src={offlineModalTrack.coverUrl}
                  kind="cover"
                  alt={offlineModalTrack.title}
                  className="w-12 h-12 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase text-emerald-500">
                    Spotify Library &amp; Offline Sync
                  </div>
                  <h3 className="font-extrabold text-sm text-zinc-900 dark:text-white truncate">
                    {offlineModalTrack.title}
                  </h3>
                  <div className="text-xs text-zinc-500 truncate">
                    {offlineModalTrack.artistName}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOfflineModalTrack(null)}
                className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300 space-y-2 leading-relaxed">
              <div className="font-mono-num text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                Verified Spotify Track ID: {offlineModalTrack.spotifyId}
              </div>
              <p>
                Spotify&apos;s DRM protects copyrighted audio from being exported as raw MP3 files to browser storage. To listen offline legitimately, save this track to your Spotify Library and toggle Download inside your official Spotify App (requires Spotify Premium).
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={Boolean(savingSpotifyTrackId)}
                onClick={() => void handleSaveTrackToSpotify(offlineModalTrack.spotifyId)}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Heart className="w-4 h-4" />
                <span>
                  {savedSpotifyTrackIds[offlineModalTrack.spotifyId]
                    ? 'Saved to Your Spotify Library'
                    : 'Save to Spotify Library'}
                </span>
              </button>

              <a
                href={offlineModalTrack.externalUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white text-xs font-extrabold flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4 text-emerald-400" />
                <span>Open in Spotify App for Premium Offline Sync</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

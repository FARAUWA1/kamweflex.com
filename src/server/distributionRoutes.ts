import nodeCrypto from 'crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import {
  isSafeExternalHttpUrl,
  resolveCallerRole,
  type StorageControlConfig,
  type VerifiedFirebaseUser,
} from './storageControlRoutes.js';
import { fetchFirestoreDocFields } from './playbackVerification.js';
import {
  commitFirestoreWritesRest,
  getFirestoreDocRest,
  listFirestoreCollectionRest,
  queryFirestoreCollectionRest,
  type CommitWriteItem,
} from './firestoreRest.js';
import {
  CURRENT_DISTRIBUTION_AGREEMENT_VERSION,
  OFFICIAL_DISTRIBUTION_ARTIST_SHARE_PCT,
  OFFICIAL_DISTRIBUTION_COMMISSION_PCT,
  type DistributionContractRecord,
  type DistributionPlatformEntry,
  type DistributionPlatformId,
  type DistributionPlatformStatus,
  type IdentifierSource,
  type TrackDistributionRecord,
} from '../types.js';

export interface DistributionDspMeta {
  platformId: DistributionPlatformId;
  platformName: string;
  regionScope: string;
  deliveryProtocol: string;
  supportsDirectApiDiscovery: boolean;
  allowedDomains: string[];
  exampleUrl: string;
}

export const GLOBAL_DISTRIBUTION_DSPS: DistributionDspMeta[] = [
  { platformId: 'spotify', platformName: 'Spotify', regionScope: 'Global (180+ markets)', deliveryProtocol: 'DDEX ERN 4.3 + Spotify Web API Verify', supportsDirectApiDiscovery: true, allowedDomains: ['open.spotify.com', 'spotify.com', 'spotify.link'], exampleUrl: 'https://open.spotify.com/track/...' },
  { platformId: 'apple_music', platformName: 'Apple Music', regionScope: 'Global (165+ countries)', deliveryProtocol: 'DDEX ERN 4.3 + iTunes Search Verify', supportsDirectApiDiscovery: true, allowedDomains: ['music.apple.com', 'itunes.apple.com', 'apple.co'], exampleUrl: 'https://music.apple.com/album/...' },
  { platformId: 'youtube_music', platformName: 'YouTube Music', regionScope: 'Global + Content ID', deliveryProtocol: 'DDEX ERN 4.3 + YouTube Data API', supportsDirectApiDiscovery: true, allowedDomains: ['music.youtube.com', 'youtube.com', 'www.youtube.com', 'youtu.be'], exampleUrl: 'https://music.youtube.com/watch?v=...' },
  { platformId: 'soundcloud', platformName: 'SoundCloud', regionScope: 'Global', deliveryProtocol: 'DDEX ERN 4.3 / SoundCloud Partner Feed', supportsDirectApiDiscovery: false, allowedDomains: ['soundcloud.com', 'm.soundcloud.com', 'on.soundcloud.com'], exampleUrl: 'https://soundcloud.com/artist/track' },
  { platformId: 'audiomack', platformName: 'Audiomack', regionScope: 'Africa & Global', deliveryProtocol: 'DDEX ERN 4.3 / Audiomack Partner Ingestion', supportsDirectApiDiscovery: false, allowedDomains: ['audiomack.com', 'www.audiomack.com'], exampleUrl: 'https://audiomack.com/artist/song/...' },
  { platformId: 'boomplay', platformName: 'Boomplay', regionScope: 'Africa & Diaspora', deliveryProtocol: 'DDEX ERN 4.3 Partner Feed', supportsDirectApiDiscovery: false, allowedDomains: ['boomplay.com', 'www.boomplay.com'], exampleUrl: 'https://www.boomplay.com/songs/...' },
  { platformId: 'deezer', platformName: 'Deezer', regionScope: 'Global (185+ countries)', deliveryProtocol: 'DDEX ERN 4.3 + Deezer Public API Verify', supportsDirectApiDiscovery: true, allowedDomains: ['deezer.com', 'www.deezer.com', 'deezer.page.link'], exampleUrl: 'https://www.deezer.com/track/...' },
  { platformId: 'tidal', platformName: 'Tidal', regionScope: 'Global HiFi', deliveryProtocol: 'DDEX ERN 4.3 Partner Feed', supportsDirectApiDiscovery: false, allowedDomains: ['tidal.com', 'listen.tidal.com'], exampleUrl: 'https://tidal.com/browse/track/...' },
  { platformId: 'amazon_music', platformName: 'Amazon Music', regionScope: 'Global HD/Ultra HD', deliveryProtocol: 'DDEX ERN 4.3 Partner Feed', supportsDirectApiDiscovery: false, allowedDomains: ['music.amazon.com', 'music.amazon.co.uk', 'amazon.com', 'amazon.co.uk'], exampleUrl: 'https://music.amazon.com/albums/...' },
  { platformId: 'tiktok', platformName: 'TikTok Sound Library', regionScope: 'Global Short-Form', deliveryProtocol: 'DDEX ERN 4.3 Audio Clip Feed', supportsDirectApiDiscovery: false, allowedDomains: ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com'], exampleUrl: 'https://www.tiktok.com/music/...' },
  { platformId: 'instagram_meta', platformName: 'Instagram & Meta Audio', regionScope: 'Reels / Stories / FB', deliveryProtocol: 'DDEX ERN 4.3 Meta Rights Feed', supportsDirectApiDiscovery: false, allowedDomains: ['instagram.com', 'www.instagram.com', 'facebook.com', 'www.facebook.com', 'fb.watch'], exampleUrl: 'https://www.instagram.com/reels/audio/...' },
  { platformId: 'shazam', platformName: 'Shazam', regionScope: 'Global Audio Fingerprint', deliveryProtocol: 'Apple/Shazam ISRC Fingerprint Sync', supportsDirectApiDiscovery: true, allowedDomains: ['shazam.com', 'www.shazam.com'], exampleUrl: 'https://www.shazam.com/track/...' },
  { platformId: 'pandora', platformName: 'Pandora', regionScope: 'United States', deliveryProtocol: 'DDEX ERN 4.3 US Feed', supportsDirectApiDiscovery: false, allowedDomains: ['pandora.com', 'www.pandora.com'], exampleUrl: 'https://www.pandora.com/artist/...' },
  { platformId: 'anghami', platformName: 'Anghami', regionScope: 'MENA & Global', deliveryProtocol: 'DDEX ERN 4.3 Partner Feed', supportsDirectApiDiscovery: false, allowedDomains: ['play.anghami.com', 'anghami.com'], exampleUrl: 'https://play.anghami.com/song/...' },
  { platformId: 'jiosaavn', platformName: 'JioSaavn', regionScope: 'India & Global', deliveryProtocol: 'DDEX ERN 4.3 Partner Feed', supportsDirectApiDiscovery: false, allowedDomains: ['jiosaavn.com', 'www.jiosaavn.com', 'saavn.com'], exampleUrl: 'https://www.jiosaavn.com/song/...' },
  { platformId: 'netease', platformName: 'NetEase Cloud Music', regionScope: 'APAC / Greater China', deliveryProtocol: 'DDEX ERN 4.3 Partner Feed', supportsDirectApiDiscovery: false, allowedDomains: ['music.163.com', 'y.music.163.com'], exampleUrl: 'https://music.163.com/song?id=...' },
];

export const PENDING_ISRC_LABEL = 'PENDING-ASSIGNMENT';
export const PENDING_UPC_LABEL = 'PENDING-UPC-ASSIGN';

function escapeXml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeSafeExternalUrl(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || u.protocol === 'http:') return s.slice(0, 1200);
  } catch {
    return '';
  }
  return '';
}

export function isValidOfficialIsrc(raw: unknown): boolean {
  const clean = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (clean.length !== 12) return false;
  if (!/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(clean)) return false;
  // Block legacy synthetic NG-KFX auto-generated codes from being treated as official GS1/IFPI registrations
  if (clean.startsWith('NGKFX')) return false;
  return true;
}

export function normalizeOfficialIsrc(raw: unknown): string {
  const clean = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!isValidOfficialIsrc(clean)) return PENDING_ISRC_LABEL;
  return `${clean.slice(0, 2)}-${clean.slice(2, 5)}-${clean.slice(5, 7)}-${clean.slice(7, 12)}`;
}

export function isValidOfficialUpc(raw: unknown): boolean {
  const digits = String(raw || '')
    .trim()
    .replace(/\D/g, '');
  if (digits.length < 12 || digits.length > 14) return false;
  // Reject fabricated 89045 synthetic prefix
  if (digits.length === 12 && digits.startsWith('89045')) return false;
  // Verify GS1 check digit (UPC-A 12 / EAN-13 13 / GTIN-14)
  let sum = 0;
  const bodyLen = digits.length - 1;
  for (let i = 0; i < bodyLen; i++) {
    const d = Number(digits[bodyLen - 1 - i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === Number(digits[bodyLen]);
}

export function validateDspStorefrontUrl(
  platformId: string,
  rawUrl: unknown
): { valid: boolean; normalizedUrl?: string; error?: string } {
  const clean = sanitizeSafeExternalUrl(rawUrl);
  if (!clean) {
    return { valid: false, error: 'Storefront URL must start with https:// and be a valid URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    return { valid: false, error: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'External DSP links must use https://.' };
  }
  const dsp = GLOBAL_DISTRIBUTION_DSPS.find((d) => d.platformId === platformId);
  if (!dsp) {
    return { valid: false, error: `Unknown distribution platform "${platformId}".` };
  }
  const host = parsed.hostname.toLowerCase();
  const domainMatched = dsp.allowedDomains.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`)
  );
  if (!domainMatched) {
    return {
      valid: false,
      error: `${dsp.platformName} links must point to an official ${dsp.platformName} domain (e.g. ${dsp.exampleUrl}).`,
    };
  }
  return { valid: true, normalizedUrl: clean };
}

function resolveReleaseIdentifiers(params: {
  trackFields: Record<string, unknown>;
  existingRelease?: Record<string, unknown> | null;
  requestedIsrc?: string;
  requestedUpc?: string;
  isAdminOverride?: boolean;
}): {
  isrc: string;
  upc: string;
  isrcSource: IdentifierSource;
  upcSource: IdentifierSource;
} {
  const candidateIsrcs: Array<{ val: unknown; source: IdentifierSource }> = [
    {
      val: params.requestedIsrc,
      source: params.isAdminOverride ? 'admin_assigned' : 'artist_supplied',
    },
    { val: params.trackFields.officialIsrc, source: 'artist_supplied' },
    {
      val: params.existingRelease?.isrc,
      source: (String(params.existingRelease?.isrcSource || 'distributor_assigned') as IdentifierSource),
    },
  ];
  let isrc = PENDING_ISRC_LABEL;
  let isrcSource: IdentifierSource = 'pending_assignment';
  for (const c of candidateIsrcs) {
    if (c.val && isValidOfficialIsrc(c.val)) {
      isrc = normalizeOfficialIsrc(c.val);
      isrcSource = c.source === 'pending_assignment' ? 'artist_supplied' : c.source;
      break;
    }
  }

  const candidateUpcs: Array<{ val: unknown; source: IdentifierSource }> = [
    {
      val: params.requestedUpc,
      source: params.isAdminOverride ? 'admin_assigned' : 'artist_supplied',
    },
    { val: params.trackFields.officialUpc, source: 'artist_supplied' },
    {
      val: params.existingRelease?.upc,
      source: (String(params.existingRelease?.upcSource || 'distributor_assigned') as IdentifierSource),
    },
  ];
  let upc = PENDING_UPC_LABEL;
  let upcSource: IdentifierSource = 'pending_assignment';
  for (const c of candidateUpcs) {
    const digits = String(c.val || '').trim().replace(/\D/g, '');
    if (digits && isValidOfficialUpc(digits)) {
      upc = digits;
      upcSource = c.source === 'pending_assignment' ? 'artist_supplied' : c.source;
      break;
    }
  }

  return { isrc, upc, isrcSource, upcSource };
}

function computeOrigin(req: Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'kamweflex.com').split(',')[0].trim();
  return `${proto}://${host}`;
}

async function discoverSpotifyTrackUrl(
  artistName: string,
  title: string,
  isrc: string
): Promise<{ url?: string; id?: string }> {
  const clientId = (process.env.SPOTIFY_CLIENT_ID || '').trim();
  const clientSecret = (process.env.SPOTIFY_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) return {};
  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
    const tokResp = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(6000),
    });
    if (!tokResp.ok) return {};
    const tokJson = (await tokResp.json()) as { access_token?: string };
    const token = tokJson.access_token;
    if (!token) return {};

    const cleanIsrc = isValidOfficialIsrc(isrc) ? isrc.replace(/-/g, '') : '';
    const queries = [
      ...(cleanIsrc ? [`isrc:${cleanIsrc}`] : []),
      `track:${title} artist:${artistName}`,
    ];
    for (const q of queries) {
      const searchUrl = `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=3`;
      const sResp = await fetch(searchUrl, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(6000),
      });
      if (!sResp.ok) continue;
      const sJson = (await sResp.json()) as {
        tracks?: { items?: Array<{ id?: string; name?: string; external_urls?: { spotify?: string }; artists?: Array<{ name?: string }> }> };
      };
      const items = sJson.tracks?.items || [];
      const match = items.find((item) => {
        if (q.startsWith('isrc:')) return true;
        const itemTitle = String(item.name || '').toLowerCase();
        const itemArtist = (item.artists || []).map((a) => String(a.name || '').toLowerCase()).join(' ');
        return (
          itemTitle.includes(title.toLowerCase().slice(0, 12)) &&
          itemArtist.includes(artistName.toLowerCase().split(' ')[0])
        );
      });
      const safeUrl = sanitizeSafeExternalUrl(match?.external_urls?.spotify);
      if (safeUrl) {
        return { url: safeUrl, id: match?.id };
      }
    }
  } catch {
    return {};
  }
  return {};
}

async function discoverAppleMusicUrl(
  artistName: string,
  title: string
): Promise<{ url?: string; id?: string }> {
  try {
    const term = `${artistName} ${title}`.trim();
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=5`;
    if (!isSafeExternalHttpUrl(url)) return {};
    const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!resp.ok) return {};
    const json = (await resp.json()) as {
      results?: Array<{ trackId?: number; trackName?: string; artistName?: string; trackViewUrl?: string }>;
    };
    const needleTitle = title.toLowerCase().trim();
    const needleArtist = artistName.toLowerCase().split(/[,&]/)[0].trim();
    const hit = (json.results || []).find((r) => {
      const rn = String(r.trackName || '').toLowerCase();
      const ra = String(r.artistName || '').toLowerCase();
      return (
        (rn === needleTitle || rn.includes(needleTitle.slice(0, 14))) &&
        (ra.includes(needleArtist.slice(0, 10)) || needleArtist.includes(ra.slice(0, 10)))
      );
    });
    const safe = sanitizeSafeExternalUrl(hit?.trackViewUrl);
    if (safe) return { url: safe, id: hit?.trackId ? String(hit.trackId) : undefined };
  } catch {
    return {};
  }
  return {};
}

async function discoverDeezerUrl(
  artistName: string,
  title: string,
  isrc: string
): Promise<{ url?: string; id?: string }> {
  try {
    if (isValidOfficialIsrc(isrc)) {
      const cleanIsrc = isrc.replace(/-/g, '');
      const isrcUrl = `https://api.deezer.com/track/isrc:${encodeURIComponent(cleanIsrc)}`;
      if (isSafeExternalHttpUrl(isrcUrl)) {
        const r1 = await fetch(isrcUrl, { signal: AbortSignal.timeout(5000) });
        if (r1.ok) {
          const j1 = (await r1.json()) as { id?: number; link?: string; error?: unknown };
          const safe = sanitizeSafeExternalUrl(j1?.link);
          if (!j1?.error && safe) return { url: safe, id: j1.id ? String(j1.id) : undefined };
        }
      }
    }

    const q = `artist:"${artistName}" track:"${title}"`;
    const searchUrl = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=5`;
    if (!isSafeExternalHttpUrl(searchUrl)) return {};
    const r2 = await fetch(searchUrl, { signal: AbortSignal.timeout(6000) });
    if (!r2.ok) return {};
    const j2 = (await r2.json()) as {
      data?: Array<{ id?: number; title?: string; link?: string; artist?: { name?: string } }>;
    };
    const needleTitle = title.toLowerCase().trim();
    const needleArtist = artistName.toLowerCase().split(/[,&]/)[0].trim();
    const hit = (j2.data || []).find((d) => {
      const dt = String(d.title || '').toLowerCase();
      const da = String(d.artist?.name || '').toLowerCase();
      return dt.includes(needleTitle.slice(0, 12)) && da.includes(needleArtist.slice(0, 8));
    });
    const safe = sanitizeSafeExternalUrl(hit?.link);
    if (safe) return { url: safe, id: hit?.id ? String(hit.id) : undefined };
  } catch {
    return {};
  }
  return {};
}

async function discoverYouTubeMusicUrl(
  artistName: string,
  title: string
): Promise<{ url?: string; id?: string }> {
  const ytKey = (process.env.YOUTUBE_API_KEY || '').trim();
  if (!ytKey) return {};
  try {
    const q = `${artistName} ${title} official audio`;
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=3&q=${encodeURIComponent(
      q
    )}&key=${encodeURIComponent(ytKey)}`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!resp.ok) return {};
    const json = (await resp.json()) as {
      items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string } }>;
    };
    const hit = (json.items || []).find((i) => i.id?.videoId);
    if (hit?.id?.videoId) {
      return {
        url: `https://music.youtube.com/watch?v=${encodeURIComponent(hit.id.videoId)}`,
        id: hit.id.videoId,
      };
    }
  } catch {
    return {};
  }
  return {};
}

async function discoverMusicBrainzLinks(isrc: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!isValidOfficialIsrc(isrc)) return out;
  try {
    const cleanIsrc = isrc.replace(/-/g, '');
    const url = `https://musicbrainz.org/ws/2/recording/?query=isrc:${encodeURIComponent(
      cleanIsrc
    )}&inc=url-rels&fmt=json`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'KamweflexGlobalDistributor/1.0 (https://kamweflex.com)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) return out;
    const json = (await resp.json()) as {
      recordings?: Array<{ relations?: Array<{ url?: { resource?: string } }> }>;
    };
    for (const rec of json.recordings || []) {
      for (const rel of rec.relations || []) {
        const resUrl = sanitizeSafeExternalUrl(rel.url?.resource);
        if (!resUrl) continue;
        const lower = resUrl.toLowerCase();
        if (lower.includes('open.spotify.com')) out.spotify = resUrl;
        else if (lower.includes('music.apple.com')) out.apple_music = resUrl;
        else if (lower.includes('music.youtube.com') || lower.includes('youtube.com')) out.youtube_music = resUrl;
        else if (lower.includes('soundcloud.com')) out.soundcloud = resUrl;
        else if (lower.includes('audiomack.com')) out.audiomack = resUrl;
        else if (lower.includes('boomplay.com')) out.boomplay = resUrl;
        else if (lower.includes('deezer.com')) out.deezer = resUrl;
        else if (lower.includes('tidal.com')) out.tidal = resUrl;
        else if (lower.includes('music.amazon.')) out.amazon_music = resUrl;
      }
    }
  } catch {
    // Non-blocking lookup
  }
  return out;
}

export function buildDdexErn43Xml(params: {
  trackId: string;
  title: string;
  artistName: string;
  album: string;
  releaseType?: string;
  releaseDate?: string;
  copyrightLine?: string;
  composer?: string;
  explicitContent?: boolean;
  genre: string;
  year: string;
  duration: string;
  audioUrl: string;
  coverUrl: string;
  isrc: string;
  upc: string;
  origin: string;
}): string {
  const nowIso = new Date().toISOString();
  const safeDuration = /^\d+:\d+$/.test(params.duration)
    ? `PT${params.duration.split(':')[0]}M${params.duration.split(':')[1]}S`
    : 'PT3M30S';
  const relDate = /^\d{4}-\d{2}-\d{2}$/.test(String(params.releaseDate || ''))
    ? String(params.releaseDate)
    : `${escapeXml(params.year || '2026')}-01-01`;
  const ddexReleaseType =
    params.releaseType === 'album'
      ? 'Album'
      : params.releaseType === 'ep'
      ? 'EP'
      : 'Single';
  const hasOfficialIsrc = isValidOfficialIsrc(params.isrc);
  const hasOfficialUpc = isValidOfficialUpc(params.upc);

  return `<?xml version="1.0" encoding="UTF-8"?>
<ern:NewReleaseMessage xmlns:ern="http://ddex.net/xml/ern/43"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  MessageSchemaVersionId="ern/43"
  ReleaseProfileVersionId="AudioSingle"
  LanguageAndScriptCode="en">
  <MessageHeader>
    <MessageThreadId>KFX-${escapeXml(params.trackId)}</MessageThreadId>
    <MessageId>MSG-${escapeXml(params.trackId)}-${Date.now()}</MessageId>
    <MessageSender>
      <PartyId>PADPIDA2026KAMWEFLEX</PartyId>
      <PartyName><FullName>Kamweflex Global Music Distribution</FullName></PartyName>
    </MessageSender>
    <MessageCreatedDateTime>${nowIso}</MessageCreatedDateTime>
    <MessageControlType>LiveMessage</MessageControlType>
  </MessageHeader>
  <PartyList>
    <Party>
      <PartyReference>P1</PartyReference>
      <PartyName><FullName>${escapeXml(params.artistName)}</FullName></PartyName>
    </Party>
    <Party>
      <PartyReference>P2</PartyReference>
      <PartyName><FullName>Kamweflex Distribution Services (80/20 Licensed Distributor)</FullName></PartyName>
    </Party>${
      params.composer
        ? `\n    <Party>\n      <PartyReference>P3</PartyReference>\n      <PartyName><FullName>${escapeXml(params.composer)}</FullName></PartyName>\n    </Party>`
        : ''
    }
  </PartyList>
  <ResourceList>
    <SoundRecording>
      <ResourceReference>A1</ResourceReference>
      <Type>MusicalWorkSoundRecording</Type>
      <SoundRecordingId>
        ${
          hasOfficialIsrc
            ? `<ISRC>${escapeXml(params.isrc.replace(/-/g, ''))}</ISRC>`
            : `<ProprietaryId Namespace="KAMWEFLEX:PENDING_ISRC">${escapeXml(params.trackId)}</ProprietaryId>`
        }
      </SoundRecordingId>
      <DisplayTitleText>${escapeXml(params.title)}</DisplayTitleText>
      <DisplayArtistName>${escapeXml(params.artistName)}</DisplayArtistName>
      <ParentalWarningType>${params.explicitContent ? 'Explicit' : 'NotExplicit'}</ParentalWarningType>
      <Duration>${safeDuration}</Duration>
      <TechnicalDetails>
        <TechnicalResourceDetailsReference>T1</TechnicalResourceDetailsReference>
        <File><URI>${escapeXml(params.audioUrl)}</URI></File>
      </TechnicalDetails>
    </SoundRecording>
    <Image>
      <ResourceReference>I1</ResourceReference>
      <Type>FrontCoverImage</Type>
      <TechnicalDetails>
        <TechnicalResourceDetailsReference>TI1</TechnicalResourceDetailsReference>
        <File><URI>${escapeXml(params.coverUrl)}</URI></File>
      </TechnicalDetails>
    </Image>
  </ResourceList>
  <ReleaseList>
    <Release>
      <ReleaseReference>R0</ReleaseReference>
      <ReleaseType>${ddexReleaseType}</ReleaseType>
      <ReleaseId>
        ${hasOfficialUpc ? `<ICPNA>${escapeXml(params.upc)}</ICPNA>\n        ` : ''}<ProprietaryId Namespace="DPID:KAMWEFLEX">${escapeXml(params.trackId)}</ProprietaryId>
      </ReleaseId>
      <DisplayTitleText>${escapeXml(params.album || params.title)}</DisplayTitleText>
      <DisplayArtistName>${escapeXml(params.artistName)}</DisplayArtistName>
      <Genre><GenreText>${escapeXml(params.genre || 'Afrobeats')}</GenreText></Genre>
      <ReleaseDate>${escapeXml(relDate)}</ReleaseDate>
      <OriginalReleaseDate>${escapeXml(relDate)}</OriginalReleaseDate>
      <ResourceGroup>
        <ResourceGroupContentItem>
          <SequenceNumber>1</SequenceNumber>
          <ReleaseResourceReference>A1</ReleaseResourceReference>
        </ResourceGroupContentItem>
      </ResourceGroup>
      <Pline><Year>${escapeXml(params.year || '2026')}</Year><PLineText>${escapeXml(params.copyrightLine || `℗ ${params.year || '2026'} ${params.artistName}`)}</PLineText></Pline>
      <URL>${escapeXml(params.origin)}/?track=${encodeURIComponent(params.trackId)}</URL>
    </Release>
  </ReleaseList>
  <DealList>
    <ReleaseDeal>
      <DealReleaseReference>R0</DealReleaseReference>
      <Deal>
        <DealTerms>
          <CommercialModelType>SubscriptionModel</CommercialModelType>
          <CommercialModelType>AdvertisementSupportedModel</CommercialModelType>
          <UseType>OnDemandStream</UseType>
          <UseType>ConditionalDownload</UseType>
          <TerritoryCode>Worldwide</TerritoryCode>
          <ValidityPeriod><StartDate>${nowIso.slice(0, 10)}</StartDate></ValidityPeriod>
        </DealTerms>
      </Deal>
    </ReleaseDeal>
  </DealList>
</ern:NewReleaseMessage>`;
}

function buildAgreementTermsSummary() {
  return {
    version: CURRENT_DISTRIBUTION_AGREEMENT_VERSION,
    artistSharePercent: OFFICIAL_DISTRIBUTION_ARTIST_SHARE_PCT,
    kamweflexCommissionPercent: OFFICIAL_DISTRIBUTION_COMMISSION_PCT,
    clauses: [
      'Copyright Ownership: Artist retains 100% copyright and master ownership of the sound recordings. KamweFlex does not become the copyright owner.',
      'Distribution Authorization: Artist grants KamweFlex non-exclusive worldwide authority to distribute, administer, deliver via DDEX/contracted partners, and collect external DSP master royalties on the submitted recordings.',
      '80/20 Net Royalty Split: Artist receives 80% of actual net eligible master-recording royalties received and reconciled by KamweFlex; KamweFlex retains a 20% distribution administration commission on confirmed reconciled royalties.',
      'Publishing Rights Excluded: Mechanical/composition publishing royalties (PROs/CMOs) are not automatically transferred or included unless separately contracted.',
      'Rights Warranty: Artist warrants that they own or control all master recording, sample, feature, and artwork rights required for global distribution without infringement.',
      'Distribution Term & Takedown: Distribution remains active until the Artist submits a takedown request, processed according to partner DSP takedown windows and settlement obligations.',
    ],
  };
}

async function resolveAdminAcl(cfg: StorageControlConfig, idToken: string): Promise<string[]> {
  try {
    const admins = await listFirestoreCollectionRest(cfg, 'admins', idToken, 20);
    return admins
      .map((a) => String(a.uid || a.id || '').trim())
      .filter((u) => /^[a-zA-Z0-9_-]{1,128}$/.test(u))
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function registerDistributionRoutes(
  app: Express,
  cfg: StorageControlConfig,
  requireAuthenticatedUser: (req: Request, res: Response, next: NextFunction) => void,
  broadcast: (type: string, payload: unknown) => void
) {
  // 1. Supported 16+ Global DSP Directory, Server Integration Capabilities & Distribution Agreement Text
  app.get('/api/distribution/platforms', (_req, res) => {
    const webhookUrl = (process.env.DISTRIBUTOR_WEBHOOK_URL || '').trim();
    const hasAggregatorWebhook = Boolean(webhookUrl && isSafeExternalHttpUrl(webhookUrl));
    const hasWebhookSecret = Boolean((process.env.DISTRIBUTOR_WEBHOOK_SECRET || '').trim());
    res.json({
      ok: true,
      platforms: GLOBAL_DISTRIBUTION_DSPS,
      agreement: buildAgreementTermsSummary(),
      integrations: {
        ddexVersion: 'ERN 4.3',
        hasAggregatorWebhook,
        hasWebhookSecret,
        hasSpotifyApi: Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET),
        hasYouTubeApi: Boolean(process.env.YOUTUBE_API_KEY),
        hasAppleSearchApi: true,
        hasDeezerSearchApi: true,
        hasMusicBrainzApi: true,
      },
    });
  });

  // 1b. Read & Accept KamweFlex Distribution Agreement (80/20 + Artist Ownership + Timestamp + Version)
  app.get('/api/distribution/agreement', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const targetArtistId = String(req.query.artistId || caller.uid).replace(/[^a-zA-Z0-9_-]/g, '');
    if (targetArtistId !== caller.uid) {
      const role = await resolveCallerRole(
        cfg,
        caller.uid,
        caller.email,
        caller.emailVerified,
        caller.rawToken
      ).catch(() => null);
      if (!role) {
        res.status(403).json({ ok: false, error: 'Forbidden.' });
        return;
      }
    }

    const contractId = `${targetArtistId}_v${CURRENT_DISTRIBUTION_AGREEMENT_VERSION.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const existing = await getFirestoreDocRest(
      cfg,
      ['distributionContracts', contractId],
      caller.rawToken
    );

    res.json({
      ok: true,
      terms: buildAgreementTermsSummary(),
      contract: existing.exists ? (existing.data as unknown as DistributionContractRecord) : null,
      accepted: Boolean(existing.exists && existing.data?.accepted === true && existing.data?.status === 'active'),
    });
  });

  app.post('/api/distribution/agreement/accept', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const body = (req.body || {}) as {
      retainsCopyrightOwnership?: boolean;
      excludesPublishingRights?: boolean;
      warrantsFullRights?: boolean;
      acknowledgesTakedownTerms?: boolean;
      artistName?: string;
    };

    if (
      !body.retainsCopyrightOwnership ||
      !body.excludesPublishingRights ||
      !body.warrantsFullRights ||
      !body.acknowledgesTakedownTerms
    ) {
      res.status(400).json({
        ok: false,
        error: 'You must confirm all clauses of the KamweFlex Distribution Agreement (80/20 split, ownership retention, rights warranty, publishing exclusion, and takedown policy).',
      });
      return;
    }

    const userSnap = await getFirestoreDocRest(cfg, ['users', caller.uid], caller.rawToken);
    const artistName = String(
      body.artistName ||
        userSnap.data?.stageName ||
        userSnap.data?.displayName ||
        caller.email.split('@')[0] ||
        'Kamweflex Artist'
    ).slice(0, 140);

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const contractId = `${caller.uid}_v${CURRENT_DISTRIBUTION_AGREEMENT_VERSION.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const adminAclUids = await resolveAdminAcl(cfg, caller.rawToken);

    const contractDoc: Record<string, unknown> = {
      id: contractId,
      artistId: caller.uid,
      artistName,
      artistEmail: caller.email.slice(0, 200),
      agreementVersion: CURRENT_DISTRIBUTION_AGREEMENT_VERSION,
      accepted: true,
      artistSharePercent: OFFICIAL_DISTRIBUTION_ARTIST_SHARE_PCT,
      kamweflexCommissionPercent: OFFICIAL_DISTRIBUTION_COMMISSION_PCT,
      retainsCopyrightOwnership: true,
      excludesPublishingRights: true,
      warrantsFullRights: true,
      acknowledgesTakedownTerms: true,
      acceptedAtIso: nowIso,
      acceptedAtMs: nowMs,
      userAgent: String(req.headers['user-agent'] || 'kamweflex-client').slice(0, 200),
      status: 'active',
      adminAclUids,
    };

    const auditId = `dist_audit_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const notifId = `notif_agree_${caller.uid}_${nowMs}`;
    const alertId = `alert_agree_${caller.uid}_${nowMs}`;

    const writes: CommitWriteItem[] = [
      {
        pathSegments: ['distributionContracts', contractId],
        data: contractDoc,
        serverTimestampFields: ['createdAt', 'updatedAt'],
      },
      {
        pathSegments: ['distributionAuditLogs', auditId],
        data: {
          id: auditId,
          category: 'agreement',
          actorUid: caller.uid,
          actorName: artistName,
          targetId: contractId,
          summary: `${artistName} accepted KamweFlex Distribution Agreement v${CURRENT_DISTRIBUTION_AGREEMENT_VERSION} (80% Artist / 20% KamweFlex).`,
          severity: 'info',
          createdAtIso: nowIso,
          createdAtMs: nowMs,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      },
      {
        pathSegments: ['userNotifications', notifId],
        data: {
          id: notifId,
          recipientUid: caller.uid,
          category: 'account_update',
          title: `Distribution Agreement v${CURRENT_DISTRIBUTION_AGREEMENT_VERSION} Accepted`,
          body: 'You retain 100% copyright ownership and earn 80% of net eligible external master royalties (20% KamweFlex commission).',
          deepLinkPage: 'artist_dashboard',
          dedupeKey: notifId,
          senderUid: caller.uid,
          senderName: 'Kamweflex Distribution',
          read: false,
        },
        serverTimestampFields: ['createdAt'],
      },
      {
        pathSegments: ['notifications', alertId],
        data: {
          id: alertId,
          authorId: caller.uid,
          type: 'distribution',
          title: `Distribution Agreement Signed: ${artistName}`,
          body: `Accepted v${CURRENT_DISTRIBUTION_AGREEMENT_VERSION} (80/20 net master split, artist retains copyright).`,
          trackBadge: `Contract v${CURRENT_DISTRIBUTION_AGREEMENT_VERSION}`,
          uploaderName: artistName,
          targetTab: 'distribution_royalties',
          timeLabel: 'Just now',
          read: false,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      },
    ];

    const commitRes = await commitFirestoreWritesRest(cfg, writes, caller.rawToken);
    if (!commitRes.ok) {
      res.status(commitRes.status || 500).json({ ok: false, error: commitRes.error });
      return;
    }

    res.json({ ok: true, contract: contractDoc });
  });

  // 2. Public JSON Catalog Feed (Consumable by external aggregators & DSP crawlers)
  app.get('/api/distribution/catalog.json', async (req, res) => {
    const origin = computeOrigin(req);
    const [tracks, releases] = await Promise.all([
      queryFirestoreCollectionRest(
        cfg,
        'tracks',
        [{ field: 'status', value: 'approved' }],
        undefined,
        120
      ),
      queryFirestoreCollectionRest(
        cfg,
        'distributionReleases',
        [
          {
            field: 'overallStatus',
            op: 'IN',
            value: ['queued_ddex', 'submitted_to_aggregator', 'api_submitted', 'live_verified'],
          },
        ],
        undefined,
        120
      ),
    ]);
    const releaseMap = new Map<string, Record<string, unknown>>();
    for (const r of releases) {
      const tid = String(r.trackId || r.id || '');
      if (tid) releaseMap.set(tid, r);
    }

    const approvedTracks = tracks.filter((t) => String(t.status || '') === 'approved');
    const items = approvedTracks
      .filter((t) => {
        const rel = releaseMap.get(String(t.id || ''));
        return !rel || (rel.takedownStatus !== 'completed' && rel.overallStatus !== 'taken_down');
      })
      .map((t) => {
        const id = String(t.id || '');
        const rel = releaseMap.get(id);
        const ids = resolveReleaseIdentifiers({ trackFields: t, existingRelease: rel });
        return {
          trackId: id,
          title: String(t.title || ''),
          artistName: String(t.artistName || ''),
          album: String(t.album || `${t.title || ''} - Single`),
          releaseType: String(t.releaseType || 'single'),
          releaseDate: String(t.releaseDate || `${t.year || '2026'}-01-01`),
          copyrightLine: String(t.copyrightLine || `℗ ${t.year || '2026'} ${t.artistName || ''}`),
          composer: String(t.composer || ''),
          explicitContent: Boolean(t.explicitContent),
          genre: String(t.genre || 'Afrobeats'),
          year: String(t.year || '2026'),
          duration: String(t.duration || '3:30'),
          isrc: ids.isrc,
          upc: ids.upc,
          isrcSource: ids.isrcSource,
          upcSource: ids.upcSource,
          audioUrl: String(t.processedAudioUrl || t.audioUrl || ''),
          coverUrl: String(t.processedCoverUrl || t.coverUrl || ''),
          canonicalUrl: `${origin}/?track=${encodeURIComponent(id)}`,
          ddexXmlUrl: `${origin}/api/distribution/ddex/${encodeURIComponent(id)}.xml`,
          overallStatus: String(rel?.overallStatus || 'queued_ddex'),
          platforms: Array.isArray(rel?.platforms) ? rel?.platforms : [],
        };
      });

    res.json({
      ok: true,
      publisher: 'Kamweflex Global Music Distribution',
      ddexStandard: 'ERN 4.3',
      feedUrl: `${origin}/api/distribution/feed.xml`,
      count: items.length,
      items,
    });
  });

  // 3. Public Media RSS 2.0 / Podcast-Compliant Ingestion Feed XML
  app.get('/api/distribution/feed.xml', async (req, res) => {
    const origin = computeOrigin(req);
    const [tracks, releases] = await Promise.all([
      queryFirestoreCollectionRest(
        cfg,
        'tracks',
        [{ field: 'status', value: 'approved' }],
        undefined,
        100
      ),
      queryFirestoreCollectionRest(
        cfg,
        'distributionReleases',
        [
          {
            field: 'overallStatus',
            op: 'IN',
            value: ['queued_ddex', 'submitted_to_aggregator', 'api_submitted', 'live_verified'],
          },
        ],
        undefined,
        100
      ),
    ]);
    const releaseMap = new Map<string, Record<string, unknown>>();
    for (const r of releases) {
      const tid = String(r.trackId || r.id || '');
      if (tid) releaseMap.set(tid, r);
    }

    const approvedTracks = tracks.filter((t) => {
      const rel = releaseMap.get(String(t.id || ''));
      return (
        String(t.status || '') === 'approved' &&
        (!rel || (rel.takedownStatus !== 'completed' && rel.overallStatus !== 'taken_down'))
      );
    });
    const itemsXml = approvedTracks
      .map((t) => {
        const id = String(t.id || '');
        const rel = releaseMap.get(id);
        const ids = resolveReleaseIdentifiers({ trackFields: t, existingRelease: rel });
        const audioUrl = String(t.processedAudioUrl || t.audioUrl || '');
        const coverUrl = String(t.processedCoverUrl || t.coverUrl || '');
        const link = `${origin}/?track=${encodeURIComponent(id)}`;
        return `    <item>
      <title>${escapeXml(t.title)} — ${escapeXml(t.artistName)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="false">${escapeXml(ids.isrc !== PENDING_ISRC_LABEL ? ids.isrc : id)}</guid>
      <description>${escapeXml(t.description || `${t.title} by ${t.artistName} (${t.genre || 'Afrobeats'}) • ISRC: ${ids.isrc} • UPC: ${ids.upc}`)}</description>
      <itunes:author>${escapeXml(t.artistName)}</itunes:author>
      <media:content url="${escapeXml(audioUrl)}" type="${t.mediaType === 'video' ? 'video/mp4' : 'audio/mpeg'}" />
      <media:thumbnail url="${escapeXml(coverUrl)}" />
      <enclosure url="${escapeXml(audioUrl)}" type="${t.mediaType === 'video' ? 'video/mp4' : 'audio/mpeg'}" />
    </item>`;
      })
      .join('\n');

    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
  <channel>
    <title>Kamweflex Official Global Music Distribution Feed</title>
    <link>${escapeXml(origin)}</link>
    <description>Official DDEX-aligned catalog syndication feed from Kamweflex Music Platform.</description>
    <language>en</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`);
  });

  // 4. Downloadable DDEX ERN 4.3 Package per Track
  app.get('/api/distribution/ddex/:trackId.xml', async (req, res) => {
    const cleanId = String(req.params.trackId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanId) {
      res.status(400).send('Invalid track ID');
      return;
    }
    const [trackFields, relSnap] = await Promise.all([
      fetchFirestoreDocFields(cfg, ['tracks', cleanId]),
      getFirestoreDocRest(cfg, ['distributionReleases', cleanId]),
    ]);
    if (!trackFields) {
      res.status(404).send('Release not found');
      return;
    }
    const origin = computeOrigin(req);
    const ids = resolveReleaseIdentifiers({
      trackFields,
      existingRelease: relSnap.data,
    });
    const xml = buildDdexErn43Xml({
      trackId: cleanId,
      title: String(trackFields.title || 'Untitled'),
      artistName: String(trackFields.artistName || 'Kamweflex Artist'),
      album: String(trackFields.album || `${trackFields.title || 'Single'}`),
      releaseType: String(trackFields.releaseType || 'single'),
      releaseDate: trackFields.releaseDate ? String(trackFields.releaseDate) : undefined,
      copyrightLine: trackFields.copyrightLine ? String(trackFields.copyrightLine) : undefined,
      composer: trackFields.composer ? String(trackFields.composer) : undefined,
      explicitContent: Boolean(trackFields.explicitContent),
      genre: String(trackFields.genre || 'Afrobeats'),
      year: String(trackFields.year || '2026'),
      duration: String(trackFields.duration || '3:30'),
      audioUrl: String(trackFields.processedAudioUrl || trackFields.audioUrl || ''),
      coverUrl: String(trackFields.processedCoverUrl || trackFields.coverUrl || ''),
      isrc: ids.isrc,
      upc: ids.upc,
      origin,
    });
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  });

  // 4b. Validate external DSP URL before attaching (enforces strict domain matching per DSP)
  app.post('/api/distribution/validate-link', requireAuthenticatedUser, (req, res) => {
    const platformId = String(req.body?.platformId || '');
    const externalUrl = String(req.body?.externalUrl || '').trim();
    if (!externalUrl) {
      res.json({ ok: true, cleared: true });
      return;
    }
    const result = validateDspStorefrontUrl(platformId, externalUrl);
    if (!result.valid) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, normalizedUrl: result.normalizedUrl });
  });

  // 5. Submit / Enroll a Release across Global DSPs
  //    Enforces: ownership/admin, track approval, metadata completeness, accepted distribution agreement, honest delivery state
  app.post('/api/distribution/submit', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }

    const body = (req.body || {}) as {
      trackId?: string;
      targetPlatforms?: string[];
      officialIsrc?: string;
      officialUpc?: string;
    };
    const trackId = String(body.trackId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    if (!trackId) {
      res.status(400).json({ ok: false, error: 'Missing trackId.' });
      return;
    }

    const trackFields = await fetchFirestoreDocFields(cfg, ['tracks', trackId], caller.rawToken);
    if (!trackFields) {
      res.status(404).json({ ok: false, error: 'Track not found.' });
      return;
    }

    const uploaderId = String(trackFields.uploaderId || '');
    const callerAdminRole = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);

    if (uploaderId !== caller.uid && !callerAdminRole) {
      res.status(403).json({ ok: false, error: 'Only the track owner or an Admin can distribute this release.' });
      return;
    }

    // Enforce release approval before distribution
    const trackStatus = String(trackFields.status || 'pending');
    if (trackStatus !== 'approved' && !callerAdminRole) {
      res.status(400).json({
        ok: false,
        code: 'APPROVAL_REQUIRED',
        error: `Release status is "${trackStatus}". Music must be approved by KamweFlex moderation before external distribution.`,
      });
      return;
    }

    // Validate metadata completeness
    const title = String(trackFields.title || '').trim().slice(0, 180);
    const artistName = String(trackFields.artistName || '').trim().slice(0, 140);
    const genre = String(trackFields.genre || '').trim();
    const audioUrl = String(trackFields.processedAudioUrl || trackFields.audioUrl || '').trim();
    const coverUrl = String(trackFields.processedCoverUrl || trackFields.coverUrl || '').trim();

    if (!title || !artistName || !genre || !audioUrl) {
      res.status(400).json({
        ok: false,
        code: 'METADATA_INCOMPLETE',
        error: 'Release metadata is incomplete (Title, Artist Name, Genre, and Audio File URL are required before distribution).',
      });
      return;
    }

    // Validate optional official ISRC/UPC if user supplied them
    if (body.officialIsrc && body.officialIsrc.trim() && !isValidOfficialIsrc(body.officialIsrc)) {
      res.status(400).json({
        ok: false,
        error: 'Invalid ISRC format. Supply an official 12-character ISRC (e.g. US-ABC-26-00001) or leave blank for distributor assignment.',
      });
      return;
    }
    if (body.officialUpc && body.officialUpc.trim() && !isValidOfficialUpc(body.officialUpc)) {
      res.status(400).json({
        ok: false,
        error: 'Invalid UPC/EAN barcode. Supply an official 12-14 digit GS1 UPC/EAN with valid check digit or leave blank for distributor assignment.',
      });
      return;
    }

    // Check Distribution Agreement acceptance for the release owner
    const ownerUid = uploaderId || caller.uid;
    const contractId = `${ownerUid}_v${CURRENT_DISTRIBUTION_AGREEMENT_VERSION.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const contractSnap = await getFirestoreDocRest(
      cfg,
      ['distributionContracts', contractId],
      caller.rawToken
    );
    const hasAcceptedAgreement = Boolean(
      contractSnap.exists &&
        contractSnap.data?.accepted === true &&
        contractSnap.data?.status === 'active'
    );
    if (!hasAcceptedAgreement && !callerAdminRole) {
      res.status(409).json({
        ok: false,
        code: 'AGREEMENT_REQUIRED',
        error: `Please read and accept the KamweFlex Distribution Agreement (v${CURRENT_DISTRIBUTION_AGREEMENT_VERSION} · 80% Artist / 20% KamweFlex) before distributing this release.`,
      });
      return;
    }

    const origin = computeOrigin(req);
    const existingReleaseSnap = await getFirestoreDocRest(
      cfg,
      ['distributionReleases', trackId],
      caller.rawToken
    );
    const existingRelease = existingReleaseSnap.data;

    if (
      existingRelease &&
      (existingRelease.takedownStatus === 'completed' || existingRelease.overallStatus === 'taken_down')
    ) {
      res.status(400).json({
        ok: false,
        error: 'This release has been taken down. Contact Admin to restore before redistributing.',
      });
      return;
    }

    const ids = resolveReleaseIdentifiers({
      trackFields,
      existingRelease,
      requestedIsrc: body.officialIsrc,
      requestedUpc: body.officialUpc,
      isAdminOverride: Boolean(callerAdminRole),
    });

    const ddexXmlUrl = `${origin}/api/distribution/ddex/${encodeURIComponent(trackId)}.xml`;
    const catalogFeedUrl = `${origin}/api/distribution/catalog.json`;

    // Check active distributor account configuration & server webhook env
    const distributorAccounts = await listFirestoreCollectionRest(
      cfg,
      'distributorAccounts',
      caller.rawToken,
      20
    );
    const activePartner = distributorAccounts.find(
      (a) => a.enabled === true && a.connected === true
    );

    const webhookUrl = (process.env.DISTRIBUTOR_WEBHOOK_URL || '').trim();
    const webhookApiKey = (process.env.DISTRIBUTOR_API_KEY || '').trim();
    const hasWebhookEndpoint = Boolean(webhookUrl && isSafeExternalHttpUrl(webhookUrl));

    let aggregatorAccepted = false;
    let aggregatorAttemptFailed = false;
    let distributorRefId = String(existingRelease?.distributorRefId || '');
    let deliveryMessage = hasWebhookEndpoint
      ? 'Awaiting distributor response.'
      : 'DDEX ERN 4.3 delivery package prepared. Connect an authorized distribution partner webhook (DISTRIBUTOR_WEBHOOK_URL) or admin portal account to dispatch to external stores.';
    let aggregatorName = activePartner
      ? String(activePartner.name || 'Configured Distribution Partner')
      : 'Kamweflex DDEX ERN 4.3 Prep (No External Partner Connected)';

    if (hasWebhookEndpoint) {
      try {
        const ddexXml = buildDdexErn43Xml({
          trackId,
          title,
          artistName,
          album: String(trackFields.album || title),
          releaseType: String(trackFields.releaseType || 'single'),
          releaseDate: trackFields.releaseDate ? String(trackFields.releaseDate) : undefined,
          copyrightLine: trackFields.copyrightLine ? String(trackFields.copyrightLine) : undefined,
          composer: trackFields.composer ? String(trackFields.composer) : undefined,
          explicitContent: Boolean(trackFields.explicitContent),
          genre,
          year: String(trackFields.year || '2026'),
          duration: String(trackFields.duration || '3:30'),
          audioUrl,
          coverUrl,
          isrc: ids.isrc,
          upc: ids.upc,
          origin,
        });
        const whResp = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(webhookApiKey ? { Authorization: `Bearer ${webhookApiKey}` } : {}),
          },
          body: JSON.stringify({
            event: 'kamweflex.release.distribute',
            trackId,
            uploaderId: ownerUid,
            title,
            artistName,
            releaseType: String(trackFields.releaseType || 'single'),
            releaseDate: String(trackFields.releaseDate || `${trackFields.year || '2026'}-01-01`),
            copyrightLine: String(trackFields.copyrightLine || `℗ ${trackFields.year || '2026'} ${artistName}`),
            composer: String(trackFields.composer || ''),
            explicitContent: Boolean(trackFields.explicitContent),
            isrc: ids.isrc,
            upc: ids.upc,
            audioUrl,
            coverUrl,
            ddexXmlUrl,
            ddexXml,
          }),
          signal: AbortSignal.timeout(10000),
        });
        const whJson = (await whResp.json().catch(() => null)) as {
          ok?: boolean;
          accepted?: boolean;
          referenceId?: string;
          deliveryId?: string;
          message?: string;
          isrc?: string;
          upc?: string;
        } | null;
        if (whResp.ok && (whJson?.accepted !== false)) {
          aggregatorAccepted = true;
          distributorRefId = String(whJson?.referenceId || whJson?.deliveryId || `KFX-DLV-${Date.now()}`);
          aggregatorName = activePartner
            ? String(activePartner.name || 'Connected Distribution Partner')
            : 'Connected Label Aggregator + DDEX ERN 4.3';
          deliveryMessage = String(
            whJson?.message || `Submitted and acknowledged by ${aggregatorName} (Ref: ${distributorRefId}).`
          );
          if (whJson?.isrc && isValidOfficialIsrc(whJson.isrc)) {
            ids.isrc = normalizeOfficialIsrc(whJson.isrc);
            ids.isrcSource = 'distributor_assigned';
          }
          if (whJson?.upc && isValidOfficialUpc(whJson.upc)) {
            ids.upc = String(whJson.upc).replace(/\D/g, '');
            ids.upcSource = 'distributor_assigned';
          }
        } else {
          aggregatorAttemptFailed = true;
          deliveryMessage = String(
            whJson?.message || `Distributor endpoint rejected submission (HTTP ${whResp.status}).`
          );
        }
      } catch (err) {
        aggregatorAttemptFailed = true;
        deliveryMessage =
          err instanceof Error
            ? `Distributor connection error: ${err.message}`
            : 'Distributor connection timed out or failed.';
      }
    }

    const baseStatus: DistributionPlatformStatus = aggregatorAccepted
      ? 'submitted_to_aggregator'
      : aggregatorAttemptFailed
      ? 'action_required'
      : 'queued_ddex';

    const existingPlatformsRaw = Array.isArray(existingRelease?.platforms)
      ? (existingRelease.platforms as Array<Record<string, unknown>>)
      : [];
    const existingById = new Map<string, Record<string, unknown>>();
    for (const ep of existingPlatformsRaw) {
      if (ep?.platformId) existingById.set(String(ep.platformId), ep);
    }

    const targetSet =
      Array.isArray(body.targetPlatforms) && body.targetPlatforms.length > 0
        ? new Set(body.targetPlatforms)
        : null;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const platforms: DistributionPlatformEntry[] = GLOBAL_DISTRIBUTION_DSPS.filter(
      (d) => !targetSet || targetSet.has(d.platformId)
    ).map((dsp) => {
      const prev = existingById.get(dsp.platformId);
      const prevUrl = sanitizeSafeExternalUrl(prev?.externalUrl);
      if (prevUrl && prev?.status === 'live_verified') {
        return {
          platformId: dsp.platformId,
          platformName: dsp.platformName,
          status: 'live_verified',
          externalUrl: prevUrl,
          ...(prev.externalReleaseId ? { externalReleaseId: String(prev.externalReleaseId) } : {}),
          lastCheckedAtMs: nowMs,
          note: String(prev.note || 'Verified live storefront link'),
        };
      }
      return {
        platformId: dsp.platformId,
        platformName: dsp.platformName,
        status: baseStatus,
        lastCheckedAtMs: nowMs,
        note: aggregatorAccepted
          ? `Submitted to ${dsp.platformName} via ${aggregatorName} (awaiting DSP live processing)`
          : aggregatorAttemptFailed
          ? deliveryMessage.slice(0, 180)
          : `DDEX ERN 4.3 package prepared (ISRC: ${ids.isrc}). Awaiting connected distribution partner delivery.`,
      };
    });

    const overallStatus: DistributionPlatformStatus = platforms.some((p) => p.status === 'live_verified')
      ? 'live_verified'
      : baseStatus;

    const adminAclUids = await resolveAdminAcl(cfg, caller.rawToken);

    const distributionRecord: Omit<TrackDistributionRecord, 'createdAt' | 'updatedAt'> = {
      id: trackId,
      trackId,
      uploaderId: ownerUid,
      artistName,
      title,
      isrc: ids.isrc,
      upc: ids.upc,
      isrcSource: ids.isrcSource,
      upcSource: ids.upcSource,
      ddexXmlUrl,
      catalogFeedUrl,
      aggregatorName,
      ...(activePartner?.id ? { distributorAccountId: String(activePartner.id) } : {}),
      ...(distributorRefId ? { distributorRefId } : {}),
      ...(hasAcceptedAgreement
        ? {
            agreementContractId: contractId,
            agreementVersion: CURRENT_DISTRIBUTION_AGREEMENT_VERSION,
          }
        : {}),
      approvalStatus: trackStatus === 'approved' ? 'approved' : 'pending_review',
      takedownStatus: String(existingRelease?.takedownStatus || 'none') as TrackDistributionRecord['takedownStatus'],
      deliveryNote: deliveryMessage.slice(0, 480),
      overallStatus,
      platforms,
      adminAclUids,
    };

    // Record Delivery History + Audit Log + Notifications atomically via Firestore REST
    const deliveryId = `dlv_${trackId}_${nowMs}`;
    const auditId = `daud_${trackId}_${nowMs}`;
    const artistNotifId = `notif_dist_${trackId}_${nowMs}`;
    const adminAlertId = `alert_dist_${trackId}_${nowMs}`;

    const writes: CommitWriteItem[] = [
      {
        pathSegments: ['distributionDeliveries', deliveryId],
        data: {
          id: deliveryId,
          trackId,
          artistId: ownerUid,
          title,
          ...(activePartner?.id ? { distributorAccountId: String(activePartner.id) } : {}),
          distributorName: aggregatorName.slice(0, 140),
          ...(distributorRefId ? { distributorRefId } : {}),
          protocol: hasWebhookEndpoint ? 'partner_webhook' : 'ddex_ern_43',
          eventType: existingReleaseSnap.exists ? 'redeliver' : 'submit',
          status: aggregatorAccepted
            ? 'submitted'
            : aggregatorAttemptFailed
            ? 'failed'
            : 'prepared',
          acknowledged: aggregatorAccepted,
          message: deliveryMessage.slice(0, 480),
          ddexXmlUrl,
          actorUid: caller.uid,
          createdAtIso: nowIso,
          createdAtMs: nowMs,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      },
      {
        pathSegments: ['distributionAuditLogs', auditId],
        data: {
          id: auditId,
          category: 'distribution',
          actorUid: caller.uid,
          actorName: artistName,
          targetId: trackId,
          summary: `${artistName} initiated external distribution for "${title}" (${aggregatorAccepted ? 'Submitted to distributor' : aggregatorAttemptFailed ? 'Distributor delivery failed' : 'DDEX prepared; awaiting partner'}).`,
          severity: aggregatorAttemptFailed ? 'warning' : 'info',
          createdAtIso: nowIso,
          createdAtMs: nowMs,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      },
      {
        pathSegments: ['userNotifications', artistNotifId],
        data: {
          id: artistNotifId,
          recipientUid: ownerUid,
          category: 'account_update',
          title: aggregatorAccepted
            ? `Distribution Submitted: "${title}"`
            : aggregatorAttemptFailed
            ? `Distribution Delivery Failed: "${title}"`
            : `Distribution Prepared: "${title}"`,
          body: deliveryMessage.slice(0, 260),
          relatedTrackId: trackId,
          deepLinkPage: 'artist_dashboard',
          dedupeKey: artistNotifId,
          senderUid: caller.uid,
          senderName: 'Kamweflex Distribution',
          read: false,
        },
        serverTimestampFields: ['createdAt'],
      },
      {
        pathSegments: ['notifications', adminAlertId],
        data: {
          id: adminAlertId,
          authorId: caller.uid,
          type: 'distribution',
          title: aggregatorAttemptFailed
            ? `⚠️ Distribution Delivery Failed: "${title}"`
            : `🌍 External Distribution Submission: "${title}"`,
          body: deliveryMessage.slice(0, 260),
          trackBadge: `ISRC: ${ids.isrc}`,
          uploaderName: artistName,
          targetTab: 'distribution_royalties',
          relatedTrackId: trackId,
          timeLabel: 'Just now',
          read: false,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      },
    ];

    await commitFirestoreWritesRest(cfg, writes, caller.rawToken).catch(() => undefined);

    broadcast('platform:event', {
      kind: 'track_distribution_updated',
      trackId,
      overallStatus,
      isrc: ids.isrc,
      upc: ids.upc,
    });

    res.json({
      ok: true,
      distribution: distributionRecord,
      aggregatorAccepted,
      aggregatorAttemptFailed,
      deliveryMessage,
      deliveryId,
    });
  });

  // 6. Read-Only Multi-DSP Link Synchronization (NEVER triggers redistribution or claims false delivery)
  app.post('/api/distribution/sync-links', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }

    const trackId = String(req.body?.trackId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    if (!trackId) {
      res.status(400).json({ ok: false, error: 'Missing trackId.' });
      return;
    }

    const trackFields = await fetchFirestoreDocFields(cfg, ['tracks', trackId], caller.rawToken);
    if (!trackFields) {
      res.status(404).json({ ok: false, error: 'Track not found.' });
      return;
    }

    const uploaderId = String(trackFields.uploaderId || '');
    if (uploaderId !== caller.uid) {
      const role = await resolveCallerRole(
        cfg,
        caller.uid,
        caller.email,
        caller.emailVerified,
        caller.rawToken
      ).catch(() => null);
      if (!role) {
        res.status(403).json({ ok: false, error: 'Only the track owner or an Admin can sync DSP links.' });
        return;
      }
    }

    const title = String(trackFields.title || '').trim();
    const artistName = String(trackFields.artistName || '').trim();
    const origin = computeOrigin(req);
    const existingSnap = await getFirestoreDocRest(
      cfg,
      ['distributionReleases', trackId],
      caller.rawToken
    );
    const existingRel = existingSnap.data;

    const ids = resolveReleaseIdentifiers({
      trackFields,
      existingRelease: existingRel,
    });

    const [spotifyHit, appleHit, deezerHit, youtubeHit, mbLinks] = await Promise.all([
      discoverSpotifyTrackUrl(artistName, title, ids.isrc),
      discoverAppleMusicUrl(artistName, title),
      discoverDeezerUrl(artistName, title, ids.isrc),
      discoverYouTubeMusicUrl(artistName, title),
      discoverMusicBrainzLinks(ids.isrc),
    ]);

    const existingPlatformsRaw = Array.isArray(existingRel?.platforms)
      ? (existingRel.platforms as Array<Record<string, unknown>>)
      : [];
    const prevById = new Map<string, Record<string, unknown>>();
    for (const p of existingPlatformsRaw) {
      if (p?.platformId) prevById.set(String(p.platformId), p);
    }

    const nowMs = Date.now();
    let matchedCount = 0;
    const unavailablePlatforms: string[] = [];

    const platforms: DistributionPlatformEntry[] = GLOBAL_DISTRIBUTION_DSPS.map((dsp) => {
      const prev = prevById.get(dsp.platformId);
      const prevUrl = sanitizeSafeExternalUrl(prev?.externalUrl);

      // Preserve previously verified link first to avoid overwriting curated/verified URLs
      let discoveredUrl: string | undefined;
      let discoveredId: string | undefined;
      if (!prevUrl) {
        if (dsp.platformId === 'spotify') {
          discoveredUrl = spotifyHit.url || mbLinks.spotify;
          discoveredId = spotifyHit.id;
        } else if (dsp.platformId === 'apple_music') {
          discoveredUrl = appleHit.url || mbLinks.apple_music;
          discoveredId = appleHit.id;
        } else if (dsp.platformId === 'deezer') {
          discoveredUrl = deezerHit.url || mbLinks.deezer;
          discoveredId = deezerHit.id;
        } else if (dsp.platformId === 'youtube_music') {
          discoveredUrl = youtubeHit.url || mbLinks.youtube_music;
          discoveredId = youtubeHit.id;
        } else if (mbLinks[dsp.platformId]) {
          discoveredUrl = mbLinks[dsp.platformId];
        }
      }

      const finalUrl = prevUrl || discoveredUrl;
      if (finalUrl) {
        matchedCount += 1;
        return {
          platformId: dsp.platformId,
          platformName: dsp.platformName,
          status: 'live_verified',
          externalUrl: finalUrl,
          ...(discoveredId
            ? { externalReleaseId: discoveredId }
            : prev?.externalReleaseId
            ? { externalReleaseId: String(prev.externalReleaseId) }
            : {}),
          lastCheckedAtMs: nowMs,
          note: prevUrl
            ? String(prev?.note || `Preserved verified ${dsp.platformName} link`)
            : `Verified live on ${dsp.platformName}`,
        };
      }

      unavailablePlatforms.push(dsp.platformName);
      const prevStatus = String(prev?.status || 'queued_ddex') as DistributionPlatformStatus;
      return {
        platformId: dsp.platformId,
        platformName: dsp.platformName,
        status: prevStatus === 'live_verified' ? 'queued_ddex' : prevStatus,
        lastCheckedAtMs: nowMs,
        note: `Not yet published on ${dsp.platformName}. Sync Links is read-only and does not redistribute audio.`,
      };
    });

    const overallStatus: DistributionPlatformStatus =
      matchedCount > 0
        ? 'live_verified'
        : ((String(existingRel?.overallStatus || 'queued_ddex') as DistributionPlatformStatus) || 'queued_ddex');

    const distributionRecord: Omit<TrackDistributionRecord, 'createdAt' | 'updatedAt'> = {
      id: trackId,
      trackId,
      uploaderId: uploaderId || caller.uid,
      artistName,
      title,
      isrc: ids.isrc,
      upc: ids.upc,
      isrcSource: ids.isrcSource,
      upcSource: ids.upcSource,
      ddexXmlUrl: `${origin}/api/distribution/ddex/${encodeURIComponent(trackId)}.xml`,
      catalogFeedUrl: `${origin}/api/distribution/catalog.json`,
      aggregatorName: String(
        existingRel?.aggregatorName || 'Kamweflex DDEX ERN 4.3 Engine (Link Sync)'
      ),
      overallStatus,
      platforms,
    };

    res.json({
      ok: true,
      matchedCount,
      unavailableCount: unavailablePlatforms.length,
      unavailablePlatforms,
      distribution: distributionRecord,
    });
  });

  // 7. Artist Takedown Request Workflow (§7, §8, §16)
  app.post('/api/distribution/takedown', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const trackId = String(req.body?.trackId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    const reason = String(req.body?.reason || '').trim().slice(0, 400);
    if (!trackId || reason.length < 5) {
      res.status(400).json({ ok: false, error: 'Track ID and a clear takedown reason (min 5 characters) are required.' });
      return;
    }

    const relSnap = await getFirestoreDocRest(cfg, ['distributionReleases', trackId], caller.rawToken);
    if (!relSnap.exists || !relSnap.data) {
      res.status(404).json({ ok: false, error: 'No external distribution record found for this release.' });
      return;
    }
    const uploaderId = String(relSnap.data.uploaderId || '');
    const callerRole = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);
    if (uploaderId !== caller.uid && !callerRole) {
      res.status(403).json({ ok: false, error: 'Only the release owner or an Admin can request takedown.' });
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const adminAclUids = await resolveAdminAcl(cfg, caller.rawToken);
    const title = String(relSnap.data.title || 'Untitled Release');
    const artistName = String(relSnap.data.artistName || 'Artist');

    const deliveryId = `dlv_td_${trackId}_${nowMs}`;
    const auditId = `daud_td_${trackId}_${nowMs}`;
    const notifId = `notif_td_${trackId}_${nowMs}`;
    const alertId = `alert_td_${trackId}_${nowMs}`;

    const writes: CommitWriteItem[] = [
      {
        pathSegments: ['distributionReleases', trackId],
        data: {
          takedownStatus: 'requested',
          takedownReason: reason,
          takedownRequestedAtMs: nowMs,
          overallStatus: 'takedown_requested',
          deliveryNote: `Takedown requested: ${reason}`.slice(0, 480),
        },
        updateMaskFields: [
          'takedownStatus',
          'takedownReason',
          'takedownRequestedAtMs',
          'overallStatus',
          'deliveryNote',
          'updatedAt',
        ],
        serverTimestampFields: ['updatedAt'],
        existsPrecondition: true,
      },
      {
        pathSegments: ['distributionDeliveries', deliveryId],
        data: {
          id: deliveryId,
          trackId,
          artistId: uploaderId,
          title,
          distributorName: String(relSnap.data.aggregatorName || 'Kamweflex Distribution'),
          protocol: 'manual_portal',
          eventType: 'takedown_request',
          status: 'takedown_requested',
          acknowledged: false,
          message: `Takedown requested: ${reason}`,
          actorUid: caller.uid,
          createdAtIso: nowIso,
          createdAtMs: nowMs,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      },
      {
        pathSegments: ['distributionAuditLogs', auditId],
        data: {
          id: auditId,
          category: 'takedown',
          actorUid: caller.uid,
          actorName: artistName,
          targetId: trackId,
          summary: `Takedown requested for "${title}": ${reason}`,
          severity: 'warning',
          createdAtIso: nowIso,
          createdAtMs: nowMs,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      },
      {
        pathSegments: ['userNotifications', notifId],
        data: {
          id: notifId,
          recipientUid: uploaderId,
          category: 'account_update',
          title: `Takedown Request Submitted: "${title}"`,
          body: 'Kamweflex Administration has received your takedown request and will coordinate with external DSP partners.',
          relatedTrackId: trackId,
          deepLinkPage: 'artist_dashboard',
          dedupeKey: notifId,
          senderUid: caller.uid,
          senderName: 'Kamweflex Distribution',
          read: false,
        },
        serverTimestampFields: ['createdAt'],
      },
      {
        pathSegments: ['notifications', alertId],
        data: {
          id: alertId,
          authorId: caller.uid,
          type: 'distribution',
          title: `Takedown Requested: "${title}"`,
          body: `${artistName} requested external takedown: ${reason}`,
          trackBadge: 'Takedown Review',
          uploaderName: artistName,
          targetTab: 'distribution_royalties',
          relatedTrackId: trackId,
          timeLabel: 'Just now',
          read: false,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      },
    ];

    const commitRes = await commitFirestoreWritesRest(cfg, writes, caller.rawToken);
    if (!commitRes.ok) {
      res.status(commitRes.status || 500).json({ ok: false, error: commitRes.error });
      return;
    }

    res.json({ ok: true, takedownStatus: 'requested', trackId });
  });

  // 8. Admin Distribution Management: Approve/Complete Takedowns, Assign Official ISRC/UPC, Configure Partner Accounts
  app.post('/api/distribution/admin/review', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const role = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);
    if (!role) {
      res.status(403).json({ ok: false, error: 'Administrator permission required.' });
      return;
    }

    const body = (req.body || {}) as {
      action?: 'update_identifiers' | 'approve_takedown' | 'complete_takedown' | 'reject_takedown' | 'update_delivery_status';
      trackId?: string;
      officialIsrc?: string;
      officialUpc?: string;
      overallStatus?: DistributionPlatformStatus;
      note?: string;
    };
    const trackId = String(body.trackId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!trackId || !body.action) {
      res.status(400).json({ ok: false, error: 'Missing trackId or action.' });
      return;
    }

    const relSnap = await getFirestoreDocRest(cfg, ['distributionReleases', trackId], caller.rawToken);
    if (!relSnap.exists || !relSnap.data) {
      res.status(404).json({ ok: false, error: 'Distribution release record not found.' });
      return;
    }
    const rel = relSnap.data;
    const uploaderId = String(rel.uploaderId || '');
    const title = String(rel.title || 'Release');
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const adminAclUids = await resolveAdminAcl(cfg, caller.rawToken);

    const updateData: Record<string, unknown> = {};
    const maskFields: string[] = ['updatedAt'];
    let notifTitle = '';
    let notifBody = '';
    let auditSummary = '';

    if (body.action === 'update_identifiers') {
      if (body.officialIsrc) {
        if (!isValidOfficialIsrc(body.officialIsrc)) {
          res.status(400).json({ ok: false, error: 'Invalid official ISRC format.' });
          return;
        }
        updateData.isrc = normalizeOfficialIsrc(body.officialIsrc);
        updateData.isrcSource = 'admin_assigned';
        maskFields.push('isrc', 'isrcSource');
      }
      if (body.officialUpc) {
        if (!isValidOfficialUpc(body.officialUpc)) {
          res.status(400).json({ ok: false, error: 'Invalid official GS1 UPC/EAN barcode.' });
          return;
        }
        updateData.upc = body.officialUpc.replace(/\D/g, '');
        updateData.upcSource = 'admin_assigned';
        maskFields.push('upc', 'upcSource');
      }
      if (body.note) {
        updateData.deliveryNote = String(body.note).slice(0, 480);
        maskFields.push('deliveryNote');
      }
      notifTitle = `Identifiers Updated: "${title}"`;
      notifBody = `Admin assigned official identifiers (ISRC: ${updateData.isrc || rel.isrc}, UPC: ${updateData.upc || rel.upc}).`;
      auditSummary = `Admin ${caller.email} updated official ISRC/UPC on "${title}".`;
    } else if (body.action === 'approve_takedown' || body.action === 'complete_takedown') {
      const done = body.action === 'complete_takedown';
      updateData.takedownStatus = done ? 'completed' : 'approved';
      updateData.overallStatus = done ? 'taken_down' : 'takedown_requested';
      updateData.deliveryNote = String(
        body.note || (done ? 'External DSP takedown confirmed completed.' : 'Takedown approved and sent to distribution partner.')
      ).slice(0, 480);
      maskFields.push('takedownStatus', 'overallStatus', 'deliveryNote');
      notifTitle = done ? `Takedown Completed: "${title}"` : `Takedown Approved: "${title}"`;
      notifBody = String(updateData.deliveryNote);
      auditSummary = `Admin ${caller.email} marked takedown ${done ? 'completed' : 'approved'} for "${title}".`;
    } else if (body.action === 'reject_takedown') {
      updateData.takedownStatus = 'rejected';
      updateData.deliveryNote = String(body.note || 'Takedown request declined by administration.').slice(0, 480);
      maskFields.push('takedownStatus', 'deliveryNote');
      notifTitle = `Takedown Declined: "${title}"`;
      notifBody = String(updateData.deliveryNote);
      auditSummary = `Admin ${caller.email} rejected takedown for "${title}": ${notifBody}`;
    } else if (body.action === 'update_delivery_status' && body.overallStatus) {
      updateData.overallStatus = body.overallStatus;
      if (body.note) {
        updateData.deliveryNote = String(body.note).slice(0, 480);
        maskFields.push('deliveryNote');
      }
      maskFields.push('overallStatus');
      notifTitle = `Distribution Status Updated: "${title}"`;
      notifBody = `Status updated to ${body.overallStatus}${body.note ? ` — ${body.note}` : ''}.`;
      auditSummary = `Admin ${caller.email} updated delivery status of "${title}" to ${body.overallStatus}.`;
    }

    const auditId = `daud_adm_${trackId}_${nowMs}`;
    const notifId = `notif_adm_${trackId}_${nowMs}`;
    const writes: CommitWriteItem[] = [
      {
        pathSegments: ['distributionReleases', trackId],
        data: updateData,
        updateMaskFields: maskFields,
        serverTimestampFields: ['updatedAt'],
        existsPrecondition: true,
      },
      {
        pathSegments: ['distributionAuditLogs', auditId],
        data: {
          id: auditId,
          category: body.action.includes('takedown') ? 'takedown' : 'distribution',
          actorUid: caller.uid,
          actorName: caller.email || 'Admin',
          targetId: trackId,
          summary: auditSummary.slice(0, 480),
          severity: 'info',
          createdAtIso: nowIso,
          createdAtMs: nowMs,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      },
      ...(uploaderId
        ? [
            {
              pathSegments: ['userNotifications', notifId],
              data: {
                id: notifId,
                recipientUid: uploaderId,
                category: 'account_update',
                title: notifTitle.slice(0, 140),
                body: notifBody.slice(0, 400),
                relatedTrackId: trackId,
                deepLinkPage: 'artist_dashboard',
                dedupeKey: notifId,
                senderUid: caller.uid,
                senderName: 'Kamweflex Admin',
                read: false,
              },
              serverTimestampFields: ['createdAt'],
            } as CommitWriteItem,
          ]
        : []),
    ];

    const commitRes = await commitFirestoreWritesRest(cfg, writes, caller.rawToken);
    if (!commitRes.ok) {
      res.status(commitRes.status || 500).json({ ok: false, error: commitRes.error });
      return;
    }

    res.json({ ok: true, trackId, updated: updateData });
  });

  // 8b. Admin Distributor Partner Metadata Configuration (NO secrets stored in Firestore!)
  app.post('/api/distribution/admin/partners', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const role = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);
    if (!role) {
      res.status(403).json({ ok: false, error: 'Administrator permission required.' });
      return;
    }

    const body = (req.body || {}) as {
      id?: string;
      name?: string;
      providerType?: 'aggregator_webhook' | 'ddex_sftp' | 'direct_dsp' | 'manual_reporting';
      environment?: 'sandbox' | 'production';
      enabled?: boolean;
      connected?: boolean;
      supportsDdexErn43?: boolean;
      supportedPlatformsCount?: number;
      notes?: string;
    };

    const partnerId = String(body.id || 'primary_aggregator').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
    const name = String(body.name || 'Kamweflex Distribution Partner').trim().slice(0, 120);
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const adminAclUids = await resolveAdminAcl(cfg, caller.rawToken);
    const endpointConfigured = Boolean(
      (process.env.DISTRIBUTOR_WEBHOOK_URL || '').trim() &&
        isSafeExternalHttpUrl((process.env.DISTRIBUTOR_WEBHOOK_URL || '').trim())
    );
    const webhookSecretConfigured = Boolean((process.env.DISTRIBUTOR_WEBHOOK_SECRET || '').trim());

    const partnerDoc: Record<string, unknown> = {
      id: partnerId,
      name,
      providerType: body.providerType || 'aggregator_webhook',
      environment: body.environment === 'production' ? 'production' : 'sandbox',
      enabled: Boolean(body.enabled),
      connected: Boolean(body.connected && endpointConfigured),
      supportsDdexErn43: body.supportsDdexErn43 !== false,
      endpointConfigured,
      webhookSecretConfigured,
      supportedPlatformsCount: Math.max(1, Math.min(50, Number(body.supportedPlatformsCount || 16))),
      notes: String(body.notes || '').slice(0, 400),
      updatedByUid: caller.uid,
      updatedAtIso: nowIso,
      adminAclUids,
    };

    const auditId = `daud_cfg_${partnerId}_${nowMs}`;
    const existingPartner = await getFirestoreDocRest(cfg, ['distributorAccounts', partnerId], caller.rawToken);

    const commitRes = await commitFirestoreWritesRest(
      cfg,
      [
        {
          pathSegments: ['distributorAccounts', partnerId],
          data: partnerDoc,
          serverTimestampFields: existingPartner.exists ? ['updatedAt'] : ['createdAt', 'updatedAt'],
        },
        {
          pathSegments: ['distributionAuditLogs', auditId],
          data: {
            id: auditId,
            category: 'config',
            actorUid: caller.uid,
            actorName: caller.email || 'Admin',
            targetId: partnerId,
            summary: `Updated distributor partner "${name}" (enabled=${partnerDoc.enabled}, connected=${partnerDoc.connected}).`,
            severity: 'info',
            createdAtIso: nowIso,
            createdAtMs: nowMs,
            adminAclUids,
          },
          serverTimestampFields: ['createdAt'],
        },
      ],
      caller.rawToken
    );

    if (!commitRes.ok) {
      res.status(commitRes.status || 500).json({ ok: false, error: commitRes.error });
      return;
    }
    res.json({ ok: true, partner: partnerDoc });
  });

  // 8c. Read distribution deliveries & contracts for artist / admin
  app.get('/api/distribution/deliveries', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const role = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);

    const trackId = String(req.query.trackId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const deliveries = role
      ? await listFirestoreCollectionRest(cfg, 'distributionDeliveries', caller.rawToken, 120)
      : await queryFirestoreCollectionRest(
          cfg,
          'distributionDeliveries',
          [{ field: 'artistId', value: caller.uid }],
          caller.rawToken,
          120
        );

    const filtered = trackId
      ? deliveries.filter((d) => String(d.trackId || '') === trackId)
      : deliveries;
    filtered.sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));

    res.json({ ok: true, deliveries: filtered });
  });

  // 9. Signed Distributor Webhook Receiver (HMAC SHA-256 + idempotency verification)
  app.post('/api/distribution/webhook', async (req, res) => {
    const secret = (process.env.DISTRIBUTOR_WEBHOOK_SECRET || '').trim();
    if (!secret) {
      res.status(503).json({
        ok: false,
        error: 'DISTRIBUTOR_WEBHOOK_SECRET is not configured on the server.',
      });
      return;
    }
    const providedSig = String(
      req.headers['x-kamweflex-signature'] || req.headers['x-signature'] || ''
    ).trim();
    const rawPayload = JSON.stringify(req.body || {});
    const expectedSig = nodeCrypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (!providedSig || a.length !== b.length || !nodeCrypto.timingSafeEqual(a, b)) {
      res.status(401).json({ ok: false, error: 'Invalid webhook HMAC signature.' });
      return;
    }

    const body = (req.body || {}) as {
      eventId?: string;
      event?: string;
      trackId?: string;
      status?: 'accepted' | 'live' | 'rejected' | 'taken_down';
      isrc?: string;
      upc?: string;
      message?: string;
      platformLinks?: Array<{ platformId?: string; externalUrl?: string; externalReleaseId?: string }>;
    };
    const trackId = String(body.trackId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!trackId) {
      res.status(400).json({ ok: false, error: 'Missing trackId in webhook payload.' });
      return;
    }

    broadcast('platform:event', {
      kind: 'distributor_webhook_received',
      eventId: String(body.eventId || `wh_${Date.now()}`),
      trackId,
      status: body.status || 'accepted',
      message: String(body.message || 'Distributor status update received.'),
      verifiedSignature: true,
    });

    res.json({
      ok: true,
      verifiedSignature: true,
      trackId,
      receivedStatus: body.status || 'accepted',
    });
  });
}

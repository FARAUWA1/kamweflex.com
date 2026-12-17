import nodeCrypto from 'crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import type { WebSocket } from 'ws';
import type {
  GiftAnimationStyle,
  GiftCatalogItem,
  GiftCategory,
  LiveBroadcastComment,
  LiveBroadcastQualityMetrics,
  LiveBroadcastReactionEvent,
  LiveBroadcastSession,
  LiveBroadcastViewer,
} from '../types.js';
import {
  resolveCallerRole,
  verifyFirebaseIdToken,
  type StorageControlConfig,
} from './storageControlRoutes.js';
import { commitFirestoreWritesRest, queryFirestoreCollectionRest } from './firestoreRest.js';

const WS_READY_OPEN = 1;

export interface LiveSyncClientMeta {
  ws: WebSocket;
  clientId: string;
  userId?: string;
  userName?: string;
  avatarUrl?: string;
  role?: string;
}

export interface LiveSyncRouteDeps {
  clients: Map<WebSocket, LiveSyncClientMeta>;
  broadcast: (type: string, payload: unknown, excludeWs?: WebSocket) => void;
  sendToClientId: (targetClientId: string, type: string, payload: unknown) => boolean;
  sendToClientOrUser: (
    targetClientId: string,
    targetUserId: string,
    type: string,
    payload: unknown,
    excludeWs?: WebSocket
  ) => boolean;
}

interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  rawToken: string;
}

const VALID_GIFT_CATEGORIES: GiftCategory[] = ['Popular', 'Music', 'Luxury', 'Royal'];

const DEFAULT_GIFT_CATALOG: GiftCatalogItem[] = [
  {
    id: 'gift_heart',
    name: 'Heart',
    iconEmoji: '❤️',
    svgKey: 'heart',
    category: 'Popular',
    priceCoins: 10,
    animationStyle: 'floating_hearts',
    enabled: true,
    description: 'Send pure fan love to the live performer',
    sortOrder: 1,
  },
  {
    id: 'gift_rose',
    name: 'Rose',
    iconEmoji: '🌹',
    svgKey: 'rose',
    category: 'Popular',
    priceCoins: 20,
    animationStyle: 'floating_hearts',
    enabled: true,
    description: 'Fresh stage rose for a soulful vibe',
    sortOrder: 2,
  },
  {
    id: 'gift_star',
    name: 'Star',
    iconEmoji: '⭐',
    svgKey: 'star',
    category: 'Popular',
    priceCoins: 35,
    animationStyle: 'sparkle',
    enabled: true,
    description: 'Spotlight the artist with golden stardust',
    sortOrder: 3,
  },
  {
    id: 'gift_music_note',
    name: 'Music Note',
    iconEmoji: '🎵',
    svgKey: 'music_note',
    category: 'Music',
    priceCoins: 50,
    animationStyle: 'sparkle',
    enabled: true,
    description: 'Hype the melody and rhythm live on stage',
    sortOrder: 4,
  },
  {
    id: 'gift_microphone',
    name: 'Microphone',
    iconEmoji: '🎤',
    svgKey: 'microphone',
    category: 'Music',
    priceCoins: 75,
    animationStyle: 'confetti',
    enabled: true,
    description: 'Gold studio condenser mic salute',
    sortOrder: 5,
  },
  {
    id: 'gift_crown',
    name: 'Crown',
    iconEmoji: '👑',
    svgKey: 'crown',
    category: 'Royal',
    priceCoins: 150,
    animationStyle: 'confetti',
    enabled: true,
    description: 'Crown the performer as royalty on stage',
    sortOrder: 6,
  },
  {
    id: 'gift_diamond',
    name: 'Diamond',
    iconEmoji: '💎',
    svgKey: 'diamond',
    category: 'Luxury',
    priceCoins: 250,
    animationStyle: 'fireworks',
    enabled: true,
    description: 'Crystal clarity diamond spotlight burst',
    sortOrder: 7,
  },
  {
    id: 'gift_golden_trophy',
    name: 'Golden Trophy',
    iconEmoji: '🏆',
    svgKey: 'golden_trophy',
    category: 'Royal',
    priceCoins: 400,
    animationStyle: 'confetti',
    enabled: true,
    description: 'Award the #1 champion cup on Kamweflex Live',
    sortOrder: 8,
  },
  {
    id: 'gift_luxury_car',
    name: 'Luxury Car',
    iconEmoji: '🏎️',
    svgKey: 'luxury_car',
    category: 'Luxury',
    priceCoins: 750,
    animationStyle: 'fireworks',
    enabled: true,
    description: 'Midnight emerald & gold grand tourer arrival',
    sortOrder: 9,
  },
  {
    id: 'gift_rocket',
    name: 'Rocket',
    iconEmoji: '🚀',
    svgKey: 'rocket',
    category: 'Luxury',
    priceCoins: 1200,
    animationStyle: 'fireworks',
    enabled: true,
    description: 'Launch the live stream to orbit with fireworks',
    sortOrder: 10,
  },
  {
    id: 'gift_superstar',
    name: 'Superstar',
    iconEmoji: '🌟',
    svgKey: 'superstar',
    category: 'Royal',
    priceCoins: 2000,
    animationStyle: 'fireworks',
    enabled: true,
    description: 'Mega headliner supernova celebration',
    sortOrder: 11,
  },
  {
    id: 'gift_royal_throne',
    name: 'Royal Throne',
    iconEmoji: '🪑',
    svgKey: 'royal_throne',
    category: 'Royal',
    priceCoins: 3500,
    animationStyle: 'fireworks',
    enabled: true,
    description: 'Supreme Kamweflex Sovereign Gold Throne',
    sortOrder: 12,
  },
];

// Parse Firestore REST Typed Value cleanly into JS values
function fromFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as { values?: unknown[] })?.values;
    return Array.isArray(arr) ? arr.map(fromFirestoreValue) : [];
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as { fields?: Record<string, unknown> })?.fields;
    if (!fields || typeof fields !== 'object') return {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(fv);
    }
    return out;
  }
  return undefined;
}

async function fetchFirestoreDocument(
  cfg: StorageControlConfig,
  docPathSegments: string[],
  idToken?: string
): Promise<Record<string, unknown> | null> {
  if (!cfg.projectId || docPathSegments.length === 0) return null;
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const encodedPath = docPathSegments.map((s) => encodeURIComponent(s)).join('/');
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/${encodedPath}`;
  const url = idToken
    ? baseUrl
    : cfg.apiKey
    ? `${baseUrl}?key=${encodeURIComponent(cfg.apiKey)}`
    : baseUrl;

  try {
    const resp = await fetch(url, {
      headers: idToken ? { Authorization: `Bearer ${idToken}` } : undefined,
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { fields?: Record<string, unknown> };
    if (!json?.fields) return null;
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(json.fields)) {
      out[k] = fromFirestoreValue(fv);
    }
    return out;
  } catch {
    return null;
  }
}

function sanitizeSafeId(raw: unknown, fallbackPrefix = 'id'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

function normalizeLiveKitUrl(raw: string | undefined): string {
  let trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('https://')) trimmed = 'wss://' + trimmed.slice('https://'.length);
  else if (trimmed.startsWith('http://')) trimmed = 'ws://' + trimmed.slice('http://'.length);
  if (!trimmed.startsWith('wss://') && !trimmed.startsWith('ws://')) return '';
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname || (parsed.protocol !== 'wss:' && parsed.protocol !== 'ws:')) return '';
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function toBase64UrlString(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function signLiveKitAccessTokenNode(params: {
  apiKey: string;
  apiSecret: string;
  identity: string;
  name: string;
  roomName: string;
  canPublish: boolean;
  canSubscribe: boolean;
  role: string;
  ttlSeconds?: number;
}): { token: string; expiresAtMs: number } {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = Math.max(300, Math.min(21600, params.ttlSeconds ?? 14400));
  const expSec = nowSec + ttl;
  const header = toBase64UrlString(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = toBase64UrlString(
    JSON.stringify({
      iss: params.apiKey,
      sub: params.identity,
      name: params.name,
      nbf: nowSec - 10,
      exp: expSec,
      metadata: JSON.stringify({
        uid: params.identity,
        role: params.role,
      }),
      video: {
        roomJoin: true,
        room: params.roomName,
        canPublish: params.canPublish,
        canSubscribe: params.canSubscribe,
        canPublishData: true,
        canUpdateOwnMetadata: true,
      },
    })
  );
  const unsigned = `${header}.${payload}`;
  const signature = nodeCrypto.createHmac('sha256', params.apiSecret).update(unsigned).digest();
  return {
    token: `${unsigned}.${toBase64UrlString(signature)}`,
    expiresAtMs: expSec * 1000,
  };
}

export function registerLiveSyncRoutes(
  app: Express,
  cfg: StorageControlConfig,
  deps: LiveSyncRouteDeps
) {
  const activeBroadcasts = new Map<string, LiveBroadcastSession>();
  // Tombstone maps of ended broadcast IDs -> endedAtMs & reason (prevents stale Firestore docs from resurrecting ended streams)
  const recentlyEndedBroadcasts = new Map<string, number>();
  const recentlyEndedReasons = new Map<string, string>();
  // broadcastId -> Map<uid, { viewer: LiveBroadcastViewer; clientIds: Set<string>; lastSeenMs: number }>
  interface BroadcastViewerSessionEntry {
    viewer: LiveBroadcastViewer;
    clientIds: Set<string>;
    lastSeenMs: number;
  }
  const VIEWER_STALE_TIMEOUT_MS = 45_000;
  const broadcastViewerSessions = new Map<string, Map<string, BroadcastViewerSessionEntry>>();
  // broadcastId -> recent live comments
  const broadcastCommentsCache = new Map<string, LiveBroadcastComment[]>();
  // Bounded archive of recently ended broadcasts + their activity feed so Recent Lives shows full activity immediately
  const endedBroadcastArchive = new Map<string, { session: LiveBroadcastSession; comments: LiveBroadcastComment[] }>();
  // idempotency keys for gifts (prevents duplicate rapid tap charges)
  const giftIdempotencyCache = new Map<string, number>();
  // broadcastId -> disconnect grace timer
  const broadcasterGraceTimers = new Map<string, ReturnType<typeof setTimeout>>();

  function archiveEndedBroadcastSnapshot(session: LiveBroadcastSession, endedAtMs = Date.now(), reason = 'ended') {
    const cachedComments = (broadcastCommentsCache.get(session.id) || []).slice(-120);
    const activeViewerCount = Math.max(
      Number(session.viewerCount || 0),
      getActiveBroadcastViewerCount(session.id)
    );
    const durationSec = Math.max(
      Number(session.durationSec || 0),
      Math.max(0, Math.round((endedAtMs - Number(session.startedAtMs || endedAtMs)) / 1000))
    );
    const archivedSession: LiveBroadcastSession = {
      ...session,
      status: 'ended',
      endedAtMs,
      endedReason: reason,
      durationSec,
      peakViewerCount: Math.max(Number(session.peakViewerCount || 0), activeViewerCount),
      commentsCount: Math.max(Number(session.commentsCount || 0), cachedComments.length),
    };
    endedBroadcastArchive.set(session.id, {
      session: archivedSession,
      comments: cachedComments,
    });
    if (endedBroadcastArchive.size > 30) {
      const oldest = endedBroadcastArchive.keys().next().value;
      if (oldest) endedBroadcastArchive.delete(oldest);
    }
  }

  function recordEndedBroadcast(broadcastId: string, endedAtMs = Date.now(), reason = 'ended') {
    if (!broadcastId) return;
    recentlyEndedBroadcasts.set(broadcastId, endedAtMs);
    recentlyEndedReasons.set(broadcastId, reason);
    if (recentlyEndedBroadcasts.size > 200) {
      const cutoff = Date.now() - 30 * 60_000;
      for (const [id, ts] of recentlyEndedBroadcasts.entries()) {
        if (ts < cutoff) {
          recentlyEndedBroadcasts.delete(id);
          recentlyEndedReasons.delete(id);
        }
      }
    }
  }
  // Cross-device HTTP fallback WebRTC signal mailbox: recipientClientId -> queued signal events
  interface QueuedBroadcastSignal {
    seq: number;
    broadcastId: string;
    type: string;
    payload: Record<string, unknown>;
    createdAtMs: number;
  }
  const signalMailboxes = new Map<string, QueuedBroadcastSignal[]>();
  // Cross-device HTTP fallback broadcast-wide events (comments, reactions, gifts, moderation): broadcastId -> queued events
  const broadcastSignalEvents = new Map<string, QueuedBroadcastSignal[]>();
  let signalSeqCounter = 0;

  function pushSignalMailbox(
    targetRecipientId: string,
    broadcastId: string,
    type: string,
    payload: Record<string, unknown>
  ) {
    if (!targetRecipientId) return;
    signalSeqCounter += 1;
    const list = signalMailboxes.get(targetRecipientId) || [];
    const now = Date.now();
    const fresh = list.filter((item) => now - item.createdAtMs < 60_000).slice(-79);
    fresh.push({
      seq: signalSeqCounter,
      broadcastId,
      type,
      payload,
      createdAtMs: now,
    });
    signalMailboxes.set(targetRecipientId, fresh);
  }

  function pushBroadcastSignalEvent(
    broadcastId: string,
    type: string,
    payload: Record<string, unknown>
  ) {
    if (!broadcastId) return;
    signalSeqCounter += 1;
    const list = broadcastSignalEvents.get(broadcastId) || [];
    const now = Date.now();
    const fresh = list.filter((item) => now - item.createdAtMs < 60_000).slice(-119);
    fresh.push({
      seq: signalSeqCounter,
      broadcastId,
      type,
      payload,
      createdAtMs: now,
    });
    broadcastSignalEvents.set(broadcastId, fresh);
  }

  // Admin-configurable Gift Catalog cache (seeded with 12 Kamweflex defaults, synced dynamically)
  const giftCatalogMap = new Map<string, GiftCatalogItem>(
    DEFAULT_GIFT_CATALOG.map((g) => [g.id, { ...g }])
  );

  async function extractVerifiedCaller(req: Request): Promise<VerifiedCaller | null> {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return null;
    try {
      const verified = await verifyFirebaseIdToken(token, cfg.projectId);
      return { ...verified, rawToken: token };
    } catch {
      return null;
    }
  }

  async function requireAuth(req: Request, res: Response, next: NextFunction) {
    const caller = await extractVerifiedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required. Please sign in with your Kamweflex account.' });
      return;
    }
    (req as Request & { verifiedCaller?: VerifiedCaller }).verifiedCaller = caller;
    next();
  }

  async function requireAdmin(req: Request, res: Response, next: NextFunction) {
    const caller = await extractVerifiedCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required for Admin controls.' });
      return;
    }
    const role = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    );
    if (!role) {
      res.status(403).json({ error: 'Forbidden: Only authorized Kamweflex Admins can access this control.' });
      return;
    }
    (req as Request & { verifiedCaller?: VerifiedCaller; adminRole?: string }).verifiedCaller = caller;
    (req as Request & { verifiedCaller?: VerifiedCaller; adminRole?: string }).adminRole = role;
    next();
  }

  function getActiveBroadcastViewersList(broadcastId: string): LiveBroadcastViewer[] {
    const map = broadcastViewerSessions.get(broadcastId);
    if (!map) return [];
    return Array.from(map.values())
      .map((entry) => entry.viewer)
      .sort((a, b) => b.joinedAtMs - a.joinedAtMs);
  }

  function getActiveBroadcastViewerCount(broadcastId: string): number {
    return broadcastViewerSessions.get(broadcastId)?.size ?? 0;
  }

  function emitBroadcastViewersSync(broadcastId: string) {
    const viewers = getActiveBroadcastViewersList(broadcastId);
    const viewerCount = viewers.length;
    const syncPayload = { broadcastId, viewers, viewerCount };
    deps.broadcast('live:broadcast-viewers-sync', syncPayload);
    pushBroadcastSignalEvent(broadcastId, 'live:broadcast-viewers-sync', syncPayload);
  }

  function clearBroadcastViewerMaps(broadcastId: string) {
    broadcastViewerSessions.delete(broadcastId);
  }

  function syncBroadcastViewerCount(broadcastId: string) {
    const session = activeBroadcasts.get(broadcastId);
    if (!session) return;
    const count = getActiveBroadcastViewerCount(broadcastId);
    session.viewerCount = count;
    session.peakViewerCount = Math.max(session.peakViewerCount || 0, count);
    deps.broadcast('live:broadcast-updated', {
      ...session,
      viewerCount: count,
    });
  }

  function upsertBroadcastViewer(
    broadcastId: string,
    session: LiveBroadcastSession,
    uid: string,
    clientId: string,
    info: {
      displayName: string;
      avatarUrl?: string;
      role?: LiveBroadcastViewer['role'];
    }
  ): { addedUser: boolean; addedClient: boolean; ignored: boolean } {
    if (!uid || uid === session.artistId || (clientId && clientId === session.broadcasterClientId)) {
      return { addedUser: false, addedClient: false, ignored: true };
    }
    let map = broadcastViewerSessions.get(broadcastId);
    if (!map) {
      map = new Map();
      broadcastViewerSessions.set(broadcastId, map);
    }
    const now = Date.now();
    const existing = map.get(uid);
    if (existing) {
      const addedClient = Boolean(clientId && !existing.clientIds.has(clientId));
      if (clientId) existing.clientIds.add(clientId);
      existing.lastSeenMs = now;
      existing.viewer = {
        ...existing.viewer,
        displayName: info.displayName || existing.viewer.displayName,
        ...(info.avatarUrl ? { avatarUrl: info.avatarUrl } : {}),
        ...(info.role ? { role: info.role } : {}),
        lastSeenMs: now,
      };
      return { addedUser: false, addedClient, ignored: false };
    }
    const clientIds = new Set<string>();
    if (clientId) clientIds.add(clientId);
    map.set(uid, {
      viewer: {
        uid,
        broadcastId,
        displayName: info.displayName || 'Listener',
        ...(info.avatarUrl ? { avatarUrl: info.avatarUrl } : {}),
        role: info.role || 'listener',
        joinedAtMs: now,
        lastSeenMs: now,
      },
      clientIds,
      lastSeenMs: now,
    });
    return { addedUser: true, addedClient: Boolean(clientId), ignored: false };
  }

  function removeBroadcastViewerByClientOrUid(
    broadcastId: string,
    opts: { clientId?: string; uid?: string }
  ): { userRemoved: boolean; clientRemoved: boolean; removedClientIds: string[]; uid?: string } {
    const map = broadcastViewerSessions.get(broadcastId);
    if (!map) return { userRemoved: false, clientRemoved: false, removedClientIds: [] };

    if (opts.uid) {
      const entry = map.get(opts.uid);
      if (!entry) return { userRemoved: false, clientRemoved: false, removedClientIds: [] };
      if (opts.clientId) {
        const had = entry.clientIds.delete(opts.clientId);
        if (entry.clientIds.size === 0) {
          map.delete(opts.uid);
          return {
            userRemoved: true,
            clientRemoved: had,
            removedClientIds: had ? [opts.clientId] : [],
            uid: opts.uid,
          };
        }
        return {
          userRemoved: false,
          clientRemoved: had,
          removedClientIds: had ? [opts.clientId] : [],
          uid: opts.uid,
        };
      }
      const allCids = Array.from(entry.clientIds);
      map.delete(opts.uid);
      return { userRemoved: true, clientRemoved: allCids.length > 0, removedClientIds: allCids, uid: opts.uid };
    }

    if (opts.clientId) {
      for (const [entryUid, entry] of map.entries()) {
        if (entry.clientIds.delete(opts.clientId)) {
          if (entry.clientIds.size === 0) {
            map.delete(entryUid);
            return {
              userRemoved: true,
              clientRemoved: true,
              removedClientIds: [opts.clientId],
              uid: entryUid,
            };
          }
          return {
            userRemoved: false,
            clientRemoved: true,
            removedClientIds: [opts.clientId],
            uid: entryUid,
          };
        }
      }
    }

    return { userRemoved: false, clientRemoved: false, removedClientIds: [] };
  }

  function pruneStaleBroadcastViewersForId(broadcastId: string, now = Date.now()): boolean {
    const map = broadcastViewerSessions.get(broadcastId);
    if (!map || map.size === 0) return false;
    let changed = false;
    const session = activeBroadcasts.get(broadcastId);
    for (const [uid, entry] of map.entries()) {
      if (now - entry.lastSeenMs > VIEWER_STALE_TIMEOUT_MS) {
        const cids = Array.from(entry.clientIds);
        map.delete(uid);
        changed = true;
        if (session?.broadcasterClientId) {
          for (const cid of cids) {
            const leftPayload = { broadcastId, viewerClientId: cid, viewerUserId: uid };
            pushSignalMailbox(session.broadcasterClientId, broadcastId, 'live:broadcast-viewer-left', leftPayload);
            deps.sendToClientId(session.broadcasterClientId, 'live:broadcast-viewer-left', leftPayload);
          }
        }
      }
    }
    if (changed) {
      syncBroadcastViewerCount(broadcastId);
      emitBroadcastViewersSync(broadcastId);
    }
    return changed;
  }

  function pruneStaleBroadcasts() {
    const now = Date.now();
    for (const [id, b] of activeBroadcasts.entries()) {
      if (b.status === 'live' && now - b.lastHeartbeatMs > 95_000) {
        b.status = 'ended';
        b.endedAtMs = now;
        b.endedReason = 'heartbeat_timeout';
        archiveEndedBroadcastSnapshot(b, now, 'heartbeat_timeout');
        recordEndedBroadcast(id, now, 'heartbeat_timeout');
        activeBroadcasts.delete(id);
        clearBroadcastViewerMaps(id);
        broadcastCommentsCache.delete(id);
        broadcastSignalEvents.delete(id);
        deps.broadcast('live:broadcast-ended', {
          broadcastId: id,
          roomId: b.roomId,
          artistId: b.artistId,
          endedAtMs: now,
          reason: 'heartbeat_timeout',
        });
      } else if (b.status === 'live') {
        pruneStaleBroadcastViewersForId(id, now);
      }
    }
    const tombstoneCutoff = now - 30 * 60_000;
    for (const [id, ts] of recentlyEndedBroadcasts.entries()) {
      if (ts < tombstoneCutoff) {
        recentlyEndedBroadcasts.delete(id);
        recentlyEndedReasons.delete(id);
      }
    }
  }

  const pruneTimer = setInterval(() => {
    pruneStaleBroadcasts();
  }, 15_000);
  pruneTimer.unref?.();

  function getActiveBroadcastsSnapshot(): LiveBroadcastSession[] {
    pruneStaleBroadcasts();
    return Array.from(activeBroadcasts.values())
      .filter((b) => b.status === 'live')
      .map((b) => ({
        ...b,
        viewerCount: broadcastViewerSessions.has(b.id)
          ? getActiveBroadcastViewerCount(b.id)
          : b.viewerCount ?? 0,
      }))
      .sort((a, b) => b.startedAtMs - a.startedAtMs);
  }

  function clearGraceTimer(broadcastId: string) {
    const t = broadcasterGraceTimers.get(broadcastId);
    if (t) {
      clearTimeout(t);
      broadcasterGraceTimers.delete(broadcastId);
    }
  }

  function normalizeGiftDoc(item: Record<string, unknown>): GiftCatalogItem {
    const rawCat = String(item.category || '');
    const category: GiftCategory = VALID_GIFT_CATEGORIES.includes(rawCat as GiftCategory)
      ? (rawCat as GiftCategory)
      : 'Popular';
    return {
      id: String(item.id),
      name: String(item.name).slice(0, 60),
      iconEmoji: String(item.iconEmoji || '🎁').slice(0, 24),
      ...(typeof item.svgKey === 'string' && item.svgKey ? { svgKey: item.svgKey.slice(0, 40) } : {}),
      category,
      priceCoins: Math.max(1, Number(item.priceCoins || 10)),
      animationStyle: (['sparkle', 'confetti', 'fireworks', 'floating_hearts'].includes(
        String(item.animationStyle)
      )
        ? item.animationStyle
        : 'sparkle') as GiftAnimationStyle,
      enabled: Boolean(item.enabled ?? true),
      description: typeof item.description === 'string' ? item.description : '',
      sortOrder: Number(item.sortOrder || 99),
    };
  }

  function buildBroadcastSessionFromFirestore(
    broadcastId: string,
    docItem: Record<string, unknown>,
    now = Date.now()
  ): LiveBroadcastSession {
    return {
      id: String(docItem.id || broadcastId),
      roomId: String(docItem.roomId || 'global'),
      artistId: String(docItem.artistId || ''),
      artistName: String(docItem.artistName || 'Kamweflex Artist'),
      ...(typeof docItem.artistAvatarUrl === 'string'
        ? { artistAvatarUrl: docItem.artistAvatarUrl }
        : {}),
      broadcasterClientId: String(docItem.broadcasterClientId || ''),
      title: String(docItem.title || 'Live Artist Session'),
      ...(typeof docItem.category === 'string' ? { category: docItem.category } : {}),
      ...(typeof docItem.description === 'string' ? { description: docItem.description } : {}),
      status: 'live',
      visibility: docItem.visibility === 'private' ? 'private' : 'public',
      viewerCount: Math.max(0, Number(docItem.viewerCount || 0)),
      peakViewerCount: Math.max(0, Number(docItem.peakViewerCount || 0)),
      totalGiftsCoins: Math.max(0, Number(docItem.totalGiftsCoins || 0)),
      platformCommissionCoins: Math.max(0, Number(docItem.platformCommissionCoins || 0)),
      creatorEarnedCoins: Math.max(0, Number(docItem.creatorEarnedCoins || 0)),
      giftsCount: Math.max(0, Number(docItem.giftsCount || 0)),
      totalLikes: Math.max(0, Number(docItem.totalLikes || 0)),
      mutedUserIds: Array.isArray(docItem.mutedUserIds) ? (docItem.mutedUserIds as string[]) : [],
      blockedUserIds: Array.isArray(docItem.blockedUserIds)
        ? (docItem.blockedUserIds as string[])
        : [],
      startedAtMs: Number(docItem.startedAtMs || now),
      ...(typeof docItem.endedAtMs === 'number' && docItem.endedAtMs > 0 ? { endedAtMs: Number(docItem.endedAtMs) } : {}),
      lastHeartbeatMs: Number(docItem.lastHeartbeatMs || now),
      hasVideo: docItem.hasVideo !== false,
      hasAudio: docItem.hasAudio !== false,
      ...(typeof docItem.endedReason === 'string' && docItem.endedReason ? { endedReason: docItem.endedReason } : {}),
      ...(typeof docItem.durationSec === 'number' ? { durationSec: Math.max(0, Number(docItem.durationSec)) } : {}),
      ...(typeof docItem.commentsCount === 'number' ? { commentsCount: Math.max(0, Number(docItem.commentsCount)) } : {}),
      ...(typeof docItem.challengesCount === 'number' ? { challengesCount: Math.max(0, Number(docItem.challengesCount)) } : {}),
      ...(typeof docItem.guestsCount === 'number' ? { guestsCount: Math.max(0, Number(docItem.guestsCount)) } : {}),
      ...(typeof docItem.songRequestsCount === 'number' ? { songRequestsCount: Math.max(0, Number(docItem.songRequestsCount)) } : {}),
      ...(docItem.cameraFacing === 'back' || docItem.cameraFacing === 'front' ? { cameraFacing: docItem.cameraFacing } : {}),
      ...(typeof docItem.nowPlayingTrackId === 'string' && docItem.nowPlayingTrackId ? { nowPlayingTrackId: docItem.nowPlayingTrackId } : {}),
      ...(typeof docItem.nowPlayingTrackTitle === 'string' && docItem.nowPlayingTrackTitle ? { nowPlayingTrackTitle: docItem.nowPlayingTrackTitle } : {}),
      ...(typeof docItem.nowPlayingArtistName === 'string' && docItem.nowPlayingArtistName ? { nowPlayingArtistName: docItem.nowPlayingArtistName } : {}),
      ...(typeof docItem.nowPlayingCoverUrl === 'string' && docItem.nowPlayingCoverUrl ? { nowPlayingCoverUrl: docItem.nowPlayingCoverUrl } : {}),
      ...(typeof docItem.nowPlayingStartedAtMs === 'number' ? { nowPlayingStartedAtMs: Number(docItem.nowPlayingStartedAtMs) } : {}),
      ...(typeof docItem.nowPlayingPaused === 'boolean' ? { nowPlayingPaused: docItem.nowPlayingPaused } : {}),
      ...(typeof docItem.activeChallengeId === 'string' && docItem.activeChallengeId ? { activeChallengeId: docItem.activeChallengeId } : {}),
    };
  }

  async function rehydrateBroadcastFromFirestore(
    broadcastId: string,
    idToken?: string,
    expectedArtistId?: string
  ): Promise<{ session: LiveBroadcastSession | null; ended: boolean; endedReason?: string }> {
    const existing = activeBroadcasts.get(broadcastId);
    if (existing && existing.status === 'live') {
      return { session: existing, ended: false };
    }

    const docItem = await fetchFirestoreDocument(cfg, ['liveBroadcasts', broadcastId], idToken);
    if (!docItem) {
      if (recentlyEndedBroadcasts.has(broadcastId)) {
        return {
          session: null,
          ended: true,
          endedReason: recentlyEndedReasons.get(broadcastId) || 'ended',
        };
      }
      return { session: null, ended: false };
    }

    const endedReasonRaw =
      typeof docItem.endedReason === 'string' ? docItem.endedReason.trim() : '';
    if (
      docItem.status === 'ended' ||
      (typeof docItem.endedAtMs === 'number' && docItem.endedAtMs > 0) ||
      endedReasonRaw.length > 0
    ) {
      const reason = endedReasonRaw || 'ended';
      recordEndedBroadcast(broadcastId, Number(docItem.endedAtMs || Date.now()), reason);
      return { session: null, ended: true, endedReason: reason };
    }

    if (docItem.status === 'live') {
      const now = Date.now();
      const docArtistId = String(docItem.artistId || '');
      const lastAct = Number(docItem.lastHeartbeatMs || docItem.startedAtMs || 0);
      const hostMatches = Boolean(expectedArtistId && docArtistId === expectedArtistId);
      // If Firestore clearly reflects an actively resumed 'live' session with no ended fields,
      // clear any local recentlyEnded tombstones so Android/Web cross-platform resume works seamlessly.
      if (recentlyEndedBroadcasts.has(broadcastId)) {
        if (!hostMatches && now - lastAct > 180_000) {
          return {
            session: null,
            ended: true,
            endedReason: recentlyEndedReasons.get(broadcastId) || 'ended',
          };
        }
        recentlyEndedBroadcasts.delete(broadcastId);
        recentlyEndedReasons.delete(broadcastId);
        endedBroadcastArchive.delete(broadcastId);
      }
      if (hostMatches || now - lastAct <= 180_000) {
        const restored = buildBroadcastSessionFromFirestore(broadcastId, docItem, now);
        if (hostMatches) {
          restored.lastHeartbeatMs = now;
        }
        activeBroadcasts.set(broadcastId, restored);
        if (!broadcastViewerSessions.has(broadcastId)) {
          broadcastViewerSessions.set(broadcastId, new Map());
        }
        if (!broadcastCommentsCache.has(broadcastId)) broadcastCommentsCache.set(broadcastId, []);
        return { session: restored, ended: false };
      }
    }

    if (recentlyEndedBroadcasts.has(broadcastId)) {
      return {
        session: null,
        ended: true,
        endedReason: recentlyEndedReasons.get(broadcastId) || 'ended',
      };
    }

    return { session: null, ended: false };
  }

  async function getHybridLiveBroadcasts(idToken?: string): Promise<LiveBroadcastSession[]> {
    const local = getActiveBroadcastsSnapshot();
    const map = new Map<string, LiveBroadcastSession>(local.map((b) => [b.id, b]));
    const now = Date.now();
    try {
      const firestoreLive = await queryFirestoreCollectionRest(
        cfg,
        'liveBroadcasts',
        [
          { field: 'status', op: 'IN', value: ['live', 'ended'] },
          { field: 'visibility', value: 'public' },
        ],
        idToken,
        40
      );
      for (const docItem of firestoreLive) {
        if (
          typeof docItem.id === 'string' &&
          docItem.status === 'live' &&
          !docItem.endedAtMs &&
          !docItem.endedReason &&
          now - Number(docItem.lastHeartbeatMs || docItem.startedAtMs || 0) <= 95_000
        ) {
          recentlyEndedBroadcasts.delete(docItem.id);
          recentlyEndedReasons.delete(docItem.id);
          endedBroadcastArchive.delete(docItem.id);
          if (!map.has(docItem.id)) {
            map.set(docItem.id, buildBroadcastSessionFromFirestore(docItem.id, docItem, now));
          }
        }
      }
    } catch {
      // fallback to local in-memory snapshot
    }
    return Array.from(map.values())
      .filter((b) => b.status === 'live' && !recentlyEndedBroadcasts.has(b.id) && !b.endedAtMs)
      .sort((a, b) => b.startedAtMs - a.startedAtMs);
  }

  async function getHybridInactiveLiveBroadcasts(idToken?: string): Promise<LiveBroadcastSession[]> {
    const now = Date.now();
    const map = new Map<string, LiveBroadcastSession>();
    for (const [id, entry] of endedBroadcastArchive.entries()) {
      map.set(id, { ...entry.session });
    }
    try {
      const [endedDocs, mixedDocs] = await Promise.all([
        queryFirestoreCollectionRest(
          cfg,
          'liveBroadcasts',
          [{ field: 'status', value: 'ended' }],
          idToken,
          30
        ),
        queryFirestoreCollectionRest(
          cfg,
          'liveBroadcasts',
          [{ field: 'status', op: 'IN', value: ['live', 'ended'] }],
          idToken,
          40
        ),
      ]);
      for (const docItem of [...endedDocs, ...mixedDocs]) {
        if (typeof docItem.id !== 'string') continue;
        const lastHb = Number(docItem.lastHeartbeatMs || docItem.startedAtMs || 0);
        const activelyResumedInFs =
          docItem.status === 'live' &&
          !docItem.endedAtMs &&
          !docItem.endedReason &&
          now - lastHb <= 95_000;
        if (activelyResumedInFs) {
          recentlyEndedBroadcasts.delete(docItem.id);
          recentlyEndedReasons.delete(docItem.id);
          endedBroadcastArchive.delete(docItem.id);
          map.delete(docItem.id);
          continue;
        }
        const isInactive =
          docItem.status === 'ended' ||
          Boolean(docItem.endedAtMs) ||
          Boolean(docItem.endedReason) ||
          recentlyEndedBroadcasts.has(docItem.id) ||
          (docItem.status === 'live' && now - lastHb > 95_000);
        if (isInactive) {
          const built = buildBroadcastSessionFromFirestore(docItem.id, docItem, now);
          built.status = 'ended';
          built.endedAtMs = Number(docItem.endedAtMs || lastHb || now);
          if (!built.durationSec && built.startedAtMs > 0) {
            built.durationSec = Math.max(0, Math.round((built.endedAtMs - built.startedAtMs) / 1000));
          }
          if (typeof docItem.endedReason === 'string' && docItem.endedReason) {
            built.endedReason = docItem.endedReason;
          }
          const prev = map.get(docItem.id);
          if (!prev || (built.endedAtMs || 0) >= (prev.endedAtMs || 0)) {
            map.set(docItem.id, built);
          }
        }
      }
    } catch {
      // non-fatal
    }
    return Array.from(map.values())
      .sort((a, b) => (b.endedAtMs || b.startedAtMs) - (a.endedAtMs || a.startedAtMs))
      .slice(0, 30);
  }

  // -----------------------------------------------------------------------
  // 1. Live Broadcast, ICE/TURN Config & Room Discovery Endpoints
  // -----------------------------------------------------------------------
  app.get('/api/live-rooms/ice-servers', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ];
    const rawTurnUrls = String(process.env.TURN_URLS || '')
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    const turnUser = String(process.env.TURN_USERNAME || '').trim();
    const turnCred = String(process.env.TURN_CREDENTIAL || '').trim();
    if (rawTurnUrls.length > 0 && turnUser && turnCred) {
      iceServers.push({
        urls: rawTurnUrls.length === 1 ? rawTurnUrls[0] : rawTurnUrls,
        username: turnUser,
        credential: turnCred,
      });
    }
    res.json({
      ok: true,
      iceServers,
      turnConfigured: rawTurnUrls.length > 0 && Boolean(turnUser && turnCred),
    });
  });

  app.get(['/api/livekit/config', '/api/livekit/status'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const lkUrl = normalizeLiveKitUrl(process.env.LIVEKIT_URL);
    const hasKey = Boolean(String(process.env.LIVEKIT_API_KEY || '').trim());
    const hasSecret = Boolean(String(process.env.LIVEKIT_API_SECRET || '').trim());
    const enabled = Boolean(lkUrl && hasKey && hasSecret);
    res.json({
      ok: true,
      enabled,
      configured: enabled,
      url: enabled ? lkUrl : null,
      hasUrl: Boolean(lkUrl),
      hasApiKey: hasKey,
      hasApiSecret: hasSecret,
      provider: 'livekit',
    });
  });

  app.post('/api/livekit/token', requireAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const lkUrl = normalizeLiveKitUrl(process.env.LIVEKIT_URL);
    const lkKey = String(process.env.LIVEKIT_API_KEY || '').trim();
    const lkSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
    if (!lkUrl || !lkKey || !lkSecret) {
      res.json({
        ok: true,
        enabled: false,
        configured: false,
        url: null,
        token: null,
        message: 'LiveKit environment variables are not configured; using peer-to-peer WebRTC fallback.',
      });
      return;
    }

    const broadcastId = String(req.body?.broadcastId || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(broadcastId)) {
      res.status(400).json({ ok: false, error: 'Valid broadcastId is required.' });
      return;
    }

    const memSession = activeBroadcasts.get(broadcastId);
    const [adminRole, fsBroadcast, fsGuest, fsUser] = await Promise.all([
      resolveCallerRole(cfg, caller.uid, caller.email, caller.emailVerified, caller.rawToken),
      fetchFirestoreDocument(cfg, ['liveBroadcasts', broadcastId], caller.rawToken),
      fetchFirestoreDocument(cfg, ['liveBroadcasts', broadcastId, 'guests', caller.uid], caller.rawToken),
      fetchFirestoreDocument(cfg, ['users', caller.uid], caller.rawToken),
    ]);

    const broadcastVisibility = String(fsBroadcast?.visibility || memSession?.visibility || 'public').toLowerCase();
    const broadcastStatus = String(fsBroadcast?.status || memSession?.status || '').toLowerCase();
    const artistIdForAccess = String(memSession?.artistId || fsBroadcast?.artistId || '');
    const isBroadcastHost = artistIdForAccess === caller.uid;
    if (!fsBroadcast && !memSession) {
      res.status(404).json({ ok: false, error: 'Live broadcast was not found.' });
      return;
    }
    if (broadcastStatus !== 'live') {
      res.status(410).json({ ok: false, error: 'Live broadcast is no longer active.' });
      return;
    }
    if (broadcastVisibility === 'private' && !isBroadcastHost && !adminRole) {
      const invite = await fetchFirestoreDocument(
        cfg,
        ['liveBroadcasts', broadcastId, 'invites', caller.uid],
        caller.rawToken
      );
      if (String(invite?.status || '').toLowerCase() !== 'accepted') {
        res.status(403).json({ ok: false, error: 'This is a private Live room. An accepted invitation is required.' });
        return;
      }
    }

    const blockedIds = [
      ...(Array.isArray(memSession?.blockedUserIds) ? memSession.blockedUserIds : []),
      ...(Array.isArray(fsBroadcast?.blockedUserIds) ? fsBroadcast.blockedUserIds.map(String) : []),
    ];
    if (blockedIds.includes(caller.uid)) {
      res.status(403).json({ ok: false, error: 'You are blocked from this live broadcast.' });
      return;
    }

    const userStatus = String(fsUser?.status || 'active').toLowerCase();
    if (!adminRole && userStatus !== 'active') {
      res.status(403).json({ ok: false, error: 'Account is not active.' });
      return;
    }

    const artistId = artistIdForAccess;
    const isHost = isBroadcastHost;
    const isOnStageGuest = String(fsGuest?.status || '').toLowerCase() === 'on_stage';
    const isAdminUser = Boolean(adminRole);
    const canPublish = Boolean(isHost || isOnStageGuest);
    const roleLabel = isHost ? 'host' : isOnStageGuest ? 'guest' : isAdminUser ? 'admin' : 'viewer';
    const displayName =
      String(
        req.body?.participantName ||
          fsUser?.stageName ||
          fsUser?.displayName ||
          caller.email.split('@')[0] ||
          'Kamweflex User'
      )
        .trim()
        .slice(0, 100) || 'Kamweflex User';

    const roomName = `kamweflex_${broadcastId}`;
    const signed = signLiveKitAccessTokenNode({
      apiKey: lkKey,
      apiSecret: lkSecret,
      identity: caller.uid,
      name: displayName,
      roomName,
      canPublish,
      canSubscribe: true,
      role: roleLabel,
    });

    res.json({
      ok: true,
      enabled: true,
      configured: true,
      url: lkUrl,
      token: signed.token,
      roomName,
      identity: caller.uid,
      canPublish,
      role: roleLabel,
      expiresAtMs: signed.expiresAtMs,
    });
  });

  // Privileged inspection of an active Live room. Audit is committed before
  // any private-room details are returned; failed audit writes deny inspection.
  app.get('/api/live-rooms/broadcasts/:id/admin-inspect', requireAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const adminRole = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    );
    if (!adminRole) {
      res.status(403).json({ ok: false, error: 'Administrator access is required.' });
      return;
    }

    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    const fsBroadcast = await fetchFirestoreDocument(cfg, ['liveBroadcasts', broadcastId], caller.rawToken);
    let session = activeBroadcasts.get(broadcastId);
    if (!session && fsBroadcast) {
      const restored = await rehydrateBroadcastFromFirestore(broadcastId, caller.rawToken);
      session = restored.session || undefined;
    }
    if (!session && !fsBroadcast) {
      res.status(404).json({ ok: false, error: 'Live broadcast was not found.' });
      return;
    }

    const auditId = `liveaudit_${Date.now()}_${nodeCrypto.randomBytes(4).toString('hex')}`;
    const audit = await commitFirestoreWritesRest(
      cfg,
      [{
        pathSegments: ['liveRoomAdminAudit', auditId],
        data: {
          id: auditId,
          adminUid: caller.uid,
          adminEmail: caller.email,
          broadcastId,
          broadcastTitle: String(fsBroadcast?.title || session?.title || 'Live room').slice(0, 140),
          visibility: String(fsBroadcast?.visibility || session?.visibility || 'public'),
          action: 'inspect',
        },
        serverTimestampFields: ['createdAt'],
        existsPrecondition: false,
      }],
      caller.rawToken
    );
    if (!audit.ok) {
      res.status(503).json({ ok: false, error: 'The admin access audit could not be saved; inspection was blocked.' });
      return;
    }

    const parentPath = ['liveBroadcasts', broadcastId];
    const [storedViewers, storedComments, invitations, stageGuests] = await Promise.all([
      queryFirestoreCollectionRest(cfg, 'viewers', [], caller.rawToken, 100, parentPath),
      queryFirestoreCollectionRest(cfg, 'comments', [], caller.rawToken, 100, parentPath),
      queryFirestoreCollectionRest(cfg, 'invites', [], caller.rawToken, 100, parentPath),
      queryFirestoreCollectionRest(cfg, 'guests', [], caller.rawToken, 100, parentPath),
    ]);
    const viewerMap = new Map<string, Record<string, unknown>>();
    for (const viewer of storedViewers) {
      const uid = String(viewer.uid || viewer.id || '');
      if (uid) viewerMap.set(uid, viewer);
    }
    for (const viewer of getActiveBroadcastViewersList(broadcastId)) {
      const uid = String(viewer.uid || viewer.clientId || '');
      if (uid) viewerMap.set(uid, { ...(viewer as unknown as Record<string, unknown>), ...viewerMap.get(uid) });
    }
    const viewers = Array.from(viewerMap.values()).slice(0, 100);
    const commentMap = new Map<string, Record<string, unknown>>();
    for (const comment of storedComments) {
      const id = String(comment.id || '');
      if (id) commentMap.set(id, comment);
    }
    for (const comment of broadcastCommentsCache.get(broadcastId) || []) {
      commentMap.set(comment.id, comment as unknown as Record<string, unknown>);
    }
    const recentComments = Array.from(commentMap.values())
      .sort((a, b) => Number(a.createdAtMs || 0) - Number(b.createdAtMs || 0))
      .slice(-60);
    const lastHeartbeatMs = Number(fsBroadcast?.lastHeartbeatMs || session?.lastHeartbeatMs || 0);
    const heartbeatAgeMs = lastHeartbeatMs > 0 ? Math.max(0, Date.now() - lastHeartbeatMs) : null;
    res.json({
      ok: true,
      auditId,
      broadcast: session || buildBroadcastSessionFromFirestore(broadcastId, fsBroadcast || {}),
      viewers,
      recentComments,
      invitations: invitations.slice(0, 100),
      stageGuests: stageGuests.slice(0, 100),
      connectionHealth: {
        heartbeatAgeMs,
        broadcasterOnline: heartbeatAgeMs !== null && heartbeatAgeMs <= 45_000,
        viewerCount: viewers.length,
        status: heartbeatAgeMs === null ? 'unknown' : heartbeatAgeMs <= 45_000 ? 'healthy' : heartbeatAgeMs <= 95_000 ? 'degraded' : 'stale',
      },
    });
  });

  app.get('/api/live-rooms/broadcasts', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = await extractVerifiedCaller(req);
    const [broadcasts, inactiveBroadcasts] = await Promise.all([
      getHybridLiveBroadcasts(caller?.rawToken),
      getHybridInactiveLiveBroadcasts(caller?.rawToken),
    ]);
    // Public discovery never returns private rooms. Private access is granted only
    // by the authenticated join/token endpoints after host/invite/admin checks.
    res.json({
      ok: true,
      serverNowMs: Date.now(),
      broadcasts: broadcasts.filter((b) => b.visibility !== 'private'),
      inactiveBroadcasts: inactiveBroadcasts.filter((b) => b.visibility !== 'private'),
    });
  });

  app.get('/api/live-rooms/sessions', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = await extractVerifiedCaller(req);
    const [firestoreGiftDocs, broadcasts, inactiveBroadcasts] = await Promise.all([
      queryFirestoreCollectionRest(
        cfg,
        'giftCatalog',
        [{ field: 'enabled', value: true }],
        caller?.rawToken,
        60
      ),
      getHybridLiveBroadcasts(caller?.rawToken),
      getHybridInactiveLiveBroadcasts(caller?.rawToken),
    ]);

    if (firestoreGiftDocs.length > 0) {
      for (const item of firestoreGiftDocs) {
        if (typeof item.id === 'string' && typeof item.name === 'string') {
          giftCatalogMap.set(item.id, normalizeGiftDoc(item));
        }
      }
    }

    res.json({
      ok: true,
      serverNowMs: Date.now(),
      broadcasts: broadcasts.filter((b) => b.visibility !== 'private'),
      inactiveBroadcasts: inactiveBroadcasts.filter((b) => b.visibility !== 'private'),
      gifts: Array.from(giftCatalogMap.values())
        .filter((g) => g.enabled)
        .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99) || a.priceCoins - b.priceCoins),
    });
  });

  // Start Live Broadcast (Verified Artist or Admin only)
  app.post('/api/live-rooms/broadcasts/start', requireAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const body = req.body || {};
    const title = String(body.title || '').trim().slice(0, 140);
    const category = String(body.category || 'Music Showcase').trim().slice(0, 40) || 'Music Showcase';
    const description = String(body.description || '').trim().slice(0, 500);
    const roomId = sanitizeSafeId(body.roomId || 'global', 'room');
    const broadcasterClientId = String(body.clientId || '').trim().slice(0, 128);
    const artistAvatarUrl = String(body.artistAvatarUrl || '').trim().slice(0, 5000);
    const hasVideo = body.hasVideo !== false;
    const hasAudio = body.hasAudio !== false;
    const visibility = String(body.visibility || 'public').toLowerCase() === 'private' ? 'private' : 'public';

    if (!title) {
      res.status(400).json({ error: 'Please enter a live broadcast title before going live.' });
      return;
    }

    const [adminRole, userDoc] = await Promise.all([
      resolveCallerRole(cfg, caller.uid, caller.email, caller.emailVerified, caller.rawToken),
      fetchFirestoreDocument(cfg, ['users', caller.uid], caller.rawToken),
    ]);

    const userRole = String(userDoc?.role || '').toLowerCase();
    const userStatus = String(userDoc?.status || 'active').toLowerCase();
    if (!adminRole && userStatus !== 'active') {
      res.status(403).json({ error: 'Your account is not active and cannot start a broadcast.' });
      return;
    }
    if (!adminRole && userRole !== 'artist' && userRole !== 'admin') {
      res.status(403).json({
        error: 'Only verified Kamweflex Artists or Administrators can start a live video broadcast.',
      });
      return;
    }

    const artistName = String(
      body.artistName ||
        userDoc?.stageName ||
        userDoc?.displayName ||
        caller.email.split('@')[0] ||
        'Kamweflex Artist'
    )
      .trim()
      .slice(0, 120);

    const nowMs = Date.now();
    for (const [prevId, prevB] of activeBroadcasts.entries()) {
      if (prevB.artistId === caller.uid && prevB.status === 'live') {
        clearGraceTimer(prevId);
        prevB.status = 'ended';
        prevB.endedAtMs = nowMs;
        prevB.endedReason = 'superseded_by_new_session';
        recordEndedBroadcast(prevId, nowMs, 'superseded_by_new_session');
        activeBroadcasts.delete(prevId);
        clearBroadcastViewerMaps(prevId);
        broadcastCommentsCache.delete(prevId);
        deps.broadcast('live:broadcast-ended', {
          broadcastId: prevId,
          roomId: prevB.roomId,
          artistId: prevB.artistId,
          endedAtMs: nowMs,
          reason: 'superseded_by_new_session',
        });
      }
    }

    const broadcastId = sanitizeSafeId(
      body.broadcastId || `live_${caller.uid.slice(0, 10)}_${nowMs}`,
      'live'
    );
    recentlyEndedBroadcasts.delete(broadcastId);
    recentlyEndedReasons.delete(broadcastId);

    const session: LiveBroadcastSession = {
      id: broadcastId,
      roomId,
      artistId: caller.uid,
      artistName,
      ...(artistAvatarUrl ? { artistAvatarUrl } : {}),
      broadcasterClientId,
      title,
      category,
      ...(description ? { description } : {}),
      status: 'live',
      visibility,
      viewerCount: 0,
      peakViewerCount: 0,
      totalGiftsCoins: 0,
      platformCommissionCoins: 0,
      creatorEarnedCoins: 0,
      giftsCount: 0,
      mutedUserIds: [],
      blockedUserIds: [],
      startedAtMs: nowMs,
      lastHeartbeatMs: nowMs,
      hasVideo,
      hasAudio,
    };

    activeBroadcasts.set(broadcastId, session);
    broadcastViewerSessions.set(broadcastId, new Map());
    broadcastCommentsCache.set(broadcastId, []);
    deps.broadcast('live:broadcast-started', session);

    res.json({
      ok: true,
      broadcast: session,
      serverNowMs: nowMs,
    });
  });

  app.post('/api/live-rooms/broadcasts/:id/resume', requireAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    const body = req.body || {};

    const [adminRole, userDoc, fsDoc, activeMem] = await Promise.all([
      resolveCallerRole(cfg, caller.uid, caller.email, caller.emailVerified, caller.rawToken),
      fetchFirestoreDocument(cfg, ['users', caller.uid], caller.rawToken),
      fetchFirestoreDocument(cfg, ['liveBroadcasts', broadcastId], caller.rawToken),
      Promise.resolve(activeBroadcasts.get(broadcastId)),
    ]);

    const archived = endedBroadcastArchive.get(broadcastId)?.session;
    const ownerId = String(activeMem?.artistId || fsDoc?.artistId || archived?.artistId || body.artistId || caller.uid);
    const userRole = String(userDoc?.role || '').toLowerCase();
    const userStatus = String(userDoc?.status || 'active').toLowerCase();

    if (!adminRole && userStatus !== 'active') {
      res.status(403).json({ error: 'Your account is not active and cannot resume a broadcast.' });
      return;
    }
    if (!adminRole && ownerId !== caller.uid) {
      res.status(403).json({ error: 'Only the original host artist or Admin can resume this live.' });
      return;
    }
    if (!adminRole && userRole !== 'artist' && userRole !== 'admin') {
      res.status(403).json({ error: 'Only verified Kamweflex Artists or Administrators can go live.' });
      return;
    }

    const nowMs = Date.now();
    // End any other currently-live session owned by this artist
    for (const [prevId, prevB] of activeBroadcasts.entries()) {
      if (prevId !== broadcastId && prevB.artistId === ownerId && prevB.status === 'live') {
        clearGraceTimer(prevId);
        prevB.status = 'ended';
        prevB.endedAtMs = nowMs;
        prevB.endedReason = 'superseded_by_new_session';
        recordEndedBroadcast(prevId, nowMs, 'superseded_by_new_session');
        activeBroadcasts.delete(prevId);
        clearBroadcastViewerMaps(prevId);
        broadcastCommentsCache.delete(prevId);
        deps.broadcast('live:broadcast-ended', {
          broadcastId: prevId,
          roomId: prevB.roomId,
          artistId: prevB.artistId,
          endedAtMs: nowMs,
          reason: 'superseded_by_new_session',
        });
      }
    }

    recentlyEndedBroadcasts.delete(broadcastId);
    recentlyEndedReasons.delete(broadcastId);
    endedBroadcastArchive.delete(broadcastId);

    const baseSession: LiveBroadcastSession = activeMem
      ? activeMem
      : fsDoc
      ? buildBroadcastSessionFromFirestore(broadcastId, fsDoc, nowMs)
      : archived
      ? { ...archived }
      : {
          id: broadcastId,
          roomId: sanitizeSafeId(body.roomId || 'global', 'room'),
          artistId: ownerId,
          artistName: String(body.artistName || userDoc?.stageName || userDoc?.displayName || 'Kamweflex Artist')
            .trim()
            .slice(0, 120),
          title: String(body.title || 'Resumed Live Session').trim().slice(0, 140),
          category: String(body.category || 'Music Showcase').trim().slice(0, 40),
          status: 'live',
          broadcasterClientId: String(body.clientId || '').trim().slice(0, 128),
          viewerCount: 0,
          startedAtMs: Number(body.startedAtMs || nowMs),
          lastHeartbeatMs: nowMs,
        };

    const resumed: LiveBroadcastSession = {
      ...baseSession,
      id: broadcastId,
      artistId: ownerId,
      status: 'live',
      endedAtMs: undefined,
      endedReason: undefined,
      durationSec: undefined,
      broadcasterClientId: String(body.clientId || baseSession.broadcasterClientId || '').trim().slice(0, 128),
      ...(typeof body.title === 'string' && body.title.trim()
        ? { title: body.title.trim().slice(0, 140) }
        : {}),
      ...(typeof body.category === 'string' && body.category.trim()
        ? { category: body.category.trim().slice(0, 40) }
        : {}),
      ...(typeof body.artistAvatarUrl === 'string' && body.artistAvatarUrl.trim()
        ? { artistAvatarUrl: body.artistAvatarUrl.trim().slice(0, 5000) }
        : {}),
      hasVideo: body.hasVideo !== false,
      hasAudio: body.hasAudio !== false,
      lastHeartbeatMs: nowMs,
    };

    activeBroadcasts.set(broadcastId, resumed);
    if (!broadcastViewerSessions.has(broadcastId)) {
      broadcastViewerSessions.set(broadcastId, new Map());
    }
    if (!broadcastCommentsCache.has(broadcastId)) broadcastCommentsCache.set(broadcastId, []);
    clearGraceTimer(broadcastId);
    deps.broadcast('live:broadcast-started', resumed);

    res.json({
      ok: true,
      broadcast: resumed,
      serverNowMs: nowMs,
    });
  });

  app.post('/api/live-rooms/broadcasts/:id/heartbeat', requireAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    let session = activeBroadcasts.get(broadcastId);

    if (!session) {
      const wantExplicitResume = Boolean(req.body?.recover?.resume);
      const endedReasonPrev = recentlyEndedReasons.get(broadcastId);
      const rehydrated = await rehydrateBroadcastFromFirestore(broadcastId, caller.rawToken, caller.uid);
      if (rehydrated.ended && !(wantExplicitResume && endedReasonPrev !== 'ended_by_admin')) {
        const reason = rehydrated.endedReason || 'ended';
        res.status(404).json({
          ok: false,
          ended: true,
          endedByAdmin: reason === 'ended_by_admin',
          endedReason: reason,
          error: 'Live broadcast session has ended.',
        });
        return;
      }
      if (rehydrated.session) {
        session = rehydrated.session;
      } else if (
        req.body?.recover &&
        typeof req.body.recover === 'object' &&
        (!recentlyEndedBroadcasts.has(broadcastId) ||
          (wantExplicitResume && endedReasonPrev !== 'ended_by_admin'))
      ) {
        const [adminRole, userDoc] = await Promise.all([
          resolveCallerRole(cfg, caller.uid, caller.email, caller.emailVerified, caller.rawToken),
          fetchFirestoreDocument(cfg, ['users', caller.uid], caller.rawToken),
        ]);
        const userRole = String(userDoc?.role || '').toLowerCase();
        const recoverArtistId = String(req.body.recover.artistId || caller.uid);
        if ((adminRole || userRole === 'artist' || userRole === 'admin') && recoverArtistId === caller.uid) {
          recentlyEndedBroadcasts.delete(broadcastId);
          recentlyEndedReasons.delete(broadcastId);
          endedBroadcastArchive.delete(broadcastId);
          const nowMs = Date.now();
          const recoveredSession: LiveBroadcastSession = {
            id: broadcastId,
            roomId: sanitizeSafeId(req.body.recover.roomId || 'global', 'room'),
            artistId: caller.uid,
            artistName: String(
              req.body.recover.artistName || userDoc?.stageName || userDoc?.displayName || 'Kamweflex Artist'
            )
              .trim()
              .slice(0, 120),
            ...(typeof req.body.recover.artistAvatarUrl === 'string' && req.body.recover.artistAvatarUrl
              ? { artistAvatarUrl: String(req.body.recover.artistAvatarUrl).trim().slice(0, 5000) }
              : {}),
            broadcasterClientId: String(req.body?.clientId || '').trim().slice(0, 128),
            title: String(req.body.recover.title || 'Live Artist Session').trim().slice(0, 140),
            category: String(req.body.recover.category || 'Music Showcase').trim().slice(0, 40),
            ...(typeof req.body.recover.description === 'string' && req.body.recover.description
              ? { description: String(req.body.recover.description).trim().slice(0, 500) }
              : {}),
            status: 'live',
            viewerCount: 0,
            peakViewerCount: 0,
            totalGiftsCoins: 0,
            platformCommissionCoins: 0,
            creatorEarnedCoins: 0,
            giftsCount: 0,
            mutedUserIds: [],
            blockedUserIds: [],
            startedAtMs: Number(req.body.recover.startedAtMs || nowMs),
            lastHeartbeatMs: nowMs,
            hasVideo: req.body?.hasVideo !== false,
            hasAudio: req.body?.hasAudio !== false,
          };
          activeBroadcasts.set(broadcastId, recoveredSession);
          if (!broadcastViewerSessions.has(broadcastId)) {
            broadcastViewerSessions.set(broadcastId, new Map());
          }
          if (!broadcastCommentsCache.has(broadcastId)) broadcastCommentsCache.set(broadcastId, []);
          deps.broadcast('live:broadcast-started', recoveredSession);
          session = recoveredSession;
        }
      }
    }

    if (!session || session.status !== 'live') {
      const ended = recentlyEndedBroadcasts.has(broadcastId);
      const reason = recentlyEndedReasons.get(broadcastId) || 'ended';
      res.status(404).json({
        ok: false,
        ended,
        endedByAdmin: ended && reason === 'ended_by_admin',
        endedReason: ended ? reason : 'unavailable',
        error: 'Live broadcast session has ended.',
      });
      return;
    }
    if (session.artistId !== caller.uid) {
      res.status(403).json({ ok: false, error: 'Not authorized to heartbeat this broadcast.' });
      return;
    }
    clearGraceTimer(broadcastId);
    session.lastHeartbeatMs = Date.now();
    if (typeof req.body?.clientId === 'string' && req.body.clientId.trim()) {
      session.broadcasterClientId = req.body.clientId.trim().slice(0, 128);
    }
    if (typeof req.body?.hasVideo === 'boolean') session.hasVideo = req.body.hasVideo;
    if (typeof req.body?.hasAudio === 'boolean') session.hasAudio = req.body.hasAudio;
    if (typeof req.body?.activeChallengeId === 'string') {
      const nextChallengeId = req.body.activeChallengeId.trim().slice(0, 128);
      if ((session.activeChallengeId || '') !== nextChallengeId) {
        if (nextChallengeId) session.activeChallengeId = nextChallengeId;
        else delete session.activeChallengeId;
        deps.broadcast('live:broadcast-updated', { ...session });
      }
    }
    res.json({
      ok: true,
      broadcastId,
      viewerCount: getActiveBroadcastViewerCount(broadcastId),
      viewers: getActiveBroadcastViewersList(broadcastId),
      serverNowMs: session.lastHeartbeatMs,
    });
  });

  app.post('/api/live-rooms/broadcasts/:id/end', requireAuth, async (req, res) => {
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    const session = activeBroadcasts.get(broadcastId);
    const adminRole = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    );

    if (!session) {
      recordEndedBroadcast(
        broadcastId,
        Date.now(),
        adminRole ? 'ended_by_admin' : 'artist_ended'
      );
      res.json({ ok: true, alreadyEnded: true, broadcastId });
      return;
    }
    if (session.artistId !== caller.uid && !adminRole) {
      res.status(403).json({ error: 'Only the broadcasting artist or Kamweflex Admin can end this live stream.' });
      return;
    }

    clearGraceTimer(broadcastId);
    const endedAtMs = Date.now();
    session.status = 'ended';
    session.endedAtMs = endedAtMs;
    session.endedReason = adminRole && session.artistId !== caller.uid ? 'ended_by_admin' : 'artist_ended';
    if (Number.isFinite(Number(req.body?.durationSec))) {
      session.durationSec = Math.max(0, Number(req.body.durationSec));
    }
    if (Number.isFinite(Number(req.body?.commentsCount))) {
      session.commentsCount = Math.max(0, Number(req.body.commentsCount));
    }
    if (Number.isFinite(Number(req.body?.challengesCount))) {
      session.challengesCount = Math.max(0, Number(req.body.challengesCount));
    }
    if (Number.isFinite(Number(req.body?.guestsCount))) {
      session.guestsCount = Math.max(0, Number(req.body.guestsCount));
    }
    if (Number.isFinite(Number(req.body?.songRequestsCount))) {
      session.songRequestsCount = Math.max(0, Number(req.body.songRequestsCount));
    }
    if (Number.isFinite(Number(req.body?.totalLikes))) {
      session.totalLikes = Math.max(Number(session.totalLikes || 0), Number(req.body.totalLikes));
    }
    archiveEndedBroadcastSnapshot(session, endedAtMs, session.endedReason);
    recordEndedBroadcast(broadcastId, endedAtMs, session.endedReason);
    activeBroadcasts.delete(broadcastId);
    clearBroadcastViewerMaps(broadcastId);
    broadcastCommentsCache.delete(broadcastId);
    broadcastSignalEvents.delete(broadcastId);

    deps.broadcast('live:broadcast-ended', {
      broadcastId,
      roomId: session.roomId,
      artistId: session.artistId,
      endedAtMs,
      reason: session.endedReason,
    });

    res.json({ ok: true, broadcastId, endedAtMs });
  });

  app.post('/api/live-rooms/broadcasts/:id/join-stream', requireAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    let session = activeBroadcasts.get(broadcastId);
    if (!session) {
      const rehydrated = await rehydrateBroadcastFromFirestore(broadcastId, caller.rawToken);
      if (rehydrated.session) {
        session = rehydrated.session;
      }
    }
    if (!session || session.status !== 'live') {
      res.status(404).json({ ok: false, error: 'Live broadcast is unavailable or has ended.' });
      return;
    }

    const [adminRole, fsBroadcast] = await Promise.all([
      resolveCallerRole(cfg, caller.uid, caller.email, caller.emailVerified, caller.rawToken),
      fetchFirestoreDocument(cfg, ['liveBroadcasts', broadcastId], caller.rawToken),
    ]);
    const visibility = String(fsBroadcast?.visibility || session.visibility || 'public').toLowerCase();
    const hostUid = String(fsBroadcast?.artistId || session.artistId || '');
    if (visibility === 'private' && caller.uid !== hostUid && !adminRole) {
      const invite = await fetchFirestoreDocument(
        cfg,
        ['liveBroadcasts', broadcastId, 'invites', caller.uid],
        caller.rawToken
      );
      if (String(invite?.status || '').toLowerCase() !== 'accepted') {
        res.status(403).json({ ok: false, error: 'This is a private Live room. An accepted invitation is required.' });
        return;
      }
    }

    const blocked = new Set([
      ...(Array.isArray(session.blockedUserIds) ? session.blockedUserIds : []),
      ...(Array.isArray(fsBroadcast?.blockedUserIds) ? fsBroadcast.blockedUserIds.map(String) : []),
    ]);
    if (blocked.has(caller.uid)) {
      res.status(403).json({ ok: false, error: 'You have been blocked from joining this live broadcast.' });
      return;
    }

    const viewerClientId = String(req.body?.clientId || caller.uid).trim().slice(0, 128);
    const viewerName = String(req.body?.viewerName || caller.email.split('@')[0] || 'Listener').slice(0, 120);
    const viewerAvatarUrl = String(req.body?.viewerAvatarUrl || '').trim().slice(0, 4800);
    const viewerRole = String(req.body?.viewerRole || 'listener').trim().slice(0, 20);
    const normalizedRole = (['listener', 'artist', 'admin'].includes(viewerRole)
      ? viewerRole
      : 'listener') as LiveBroadcastViewer['role'];

    pruneStaleBroadcastViewersForId(broadcastId);
    const upsertRes = upsertBroadcastViewer(broadcastId, session, caller.uid, viewerClientId, {
      displayName: viewerName,
      avatarUrl: viewerAvatarUrl || undefined,
      role: normalizedRole,
    });

    if (!upsertRes.ignored) {
      syncBroadcastViewerCount(broadcastId);
      emitBroadcastViewersSync(broadcastId);

      const joinPayload = {
        broadcastId,
        viewerClientId,
        viewerUserId: caller.uid,
        viewerName,
      };
      if (session.broadcasterClientId) {
        pushSignalMailbox(
          session.broadcasterClientId,
          broadcastId,
          'live:broadcast-viewer-joined',
          joinPayload
        );
        deps.sendToClientId(session.broadcasterClientId, 'live:broadcast-viewer-joined', joinPayload);
      }
      pushSignalMailbox(session.artistId, broadcastId, 'live:broadcast-viewer-joined', joinPayload);
    }

    const activeViewers = getActiveBroadcastViewersList(broadcastId);
    res.json({
      ok: true,
      broadcast: {
        ...session,
        viewerCount: activeViewers.length,
      },
      viewers: activeViewers,
      recentComments: (broadcastCommentsCache.get(broadcastId) || []).slice(-60),
    });
  });

  app.post('/api/live-rooms/broadcasts/:id/viewer-heartbeat', requireAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    let session = activeBroadcasts.get(broadcastId);
    if (!session) {
      const rehydrated = await rehydrateBroadcastFromFirestore(broadcastId, caller.rawToken);
      if (rehydrated.ended) {
        res.status(404).json({ ok: false, ended: true, endedReason: rehydrated.endedReason || 'ended' });
        return;
      }
      if (rehydrated.session) {
        session = rehydrated.session;
      }
    }
    if (!session || session.status !== 'live') {
      res.status(404).json({ ok: false, ended: recentlyEndedBroadcasts.has(broadcastId), error: 'Live broadcast unavailable.' });
      return;
    }
    if (Array.isArray(session.blockedUserIds) && session.blockedUserIds.includes(caller.uid)) {
      res.status(403).json({ ok: false, error: 'You have been blocked from this live broadcast.' });
      return;
    }

    const viewerClientId = String(req.body?.clientId || caller.uid).trim().slice(0, 128);
    const viewerName = String(req.body?.viewerName || caller.email.split('@')[0] || 'Listener').slice(0, 120);
    const viewerAvatarUrl = String(req.body?.viewerAvatarUrl || '').trim().slice(0, 4800);
    const viewerRole = String(req.body?.viewerRole || 'listener').trim().slice(0, 20);
    const normalizedRole = (['listener', 'artist', 'admin'].includes(viewerRole)
      ? viewerRole
      : 'listener') as LiveBroadcastViewer['role'];

    pruneStaleBroadcastViewersForId(broadcastId);
    const upsertRes = upsertBroadcastViewer(broadcastId, session, caller.uid, viewerClientId, {
      displayName: viewerName,
      avatarUrl: viewerAvatarUrl || undefined,
      role: normalizedRole,
    });
    if (upsertRes.addedUser || upsertRes.addedClient) {
      syncBroadcastViewerCount(broadcastId);
      emitBroadcastViewersSync(broadcastId);
      if (upsertRes.addedClient && session.broadcasterClientId) {
        const joinPayload = {
          broadcastId,
          viewerClientId,
          viewerUserId: caller.uid,
          viewerName,
        };
        pushSignalMailbox(session.broadcasterClientId, broadcastId, 'live:broadcast-viewer-joined', joinPayload);
        deps.sendToClientId(session.broadcasterClientId, 'live:broadcast-viewer-joined', joinPayload);
      }
    }

    const viewers = getActiveBroadcastViewersList(broadcastId);
    res.json({
      ok: true,
      broadcastId,
      viewerCount: viewers.length,
      viewers,
      serverNowMs: Date.now(),
    });
  });

  app.get('/api/live-rooms/broadcasts/:id/viewers', requireAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    pruneStaleBroadcastViewersForId(broadcastId);
    const viewers = getActiveBroadcastViewersList(broadcastId);
    res.json({ ok: true, viewers, viewerCount: viewers.length });
  });

  app.post('/api/live-rooms/broadcasts/:id/leave-stream', requireAuth, (req, res) => {
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    const viewerClientId = String(req.body?.clientId || '').trim().slice(0, 128);
    const removal = removeBroadcastViewerByClientOrUid(broadcastId, {
      uid: caller.uid,
      clientId: viewerClientId || undefined,
    });
    if (removal.userRemoved) {
      syncBroadcastViewerCount(broadcastId);
      emitBroadcastViewersSync(broadcastId);
    }
    const session = activeBroadcasts.get(broadcastId);
    if (session?.broadcasterClientId && removal.clientRemoved) {
      for (const cid of removal.removedClientIds) {
        const leftPayload = { broadcastId, viewerClientId: cid, viewerUserId: caller.uid };
        pushSignalMailbox(session.broadcasterClientId, broadcastId, 'live:broadcast-viewer-left', leftPayload);
        deps.sendToClientId(session.broadcasterClientId, 'live:broadcast-viewer-left', leftPayload);
      }
    }
    res.json({ ok: true, viewerCount: getActiveBroadcastViewerCount(broadcastId) });
  });

  app.post('/api/live-rooms/broadcasts/:id/moderate', requireAuth, async (req, res) => {
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    const [adminRole, fsBroadcast] = await Promise.all([
      resolveCallerRole(cfg, caller.uid, caller.email, caller.emailVerified, caller.rawToken),
      fetchFirestoreDocument(cfg, ['liveBroadcasts', broadcastId], caller.rawToken),
    ]);
    let session = activeBroadcasts.get(broadcastId);
    if ((!session || session.status !== 'live') && fsBroadcast?.status === 'live') {
      const restored = await rehydrateBroadcastFromFirestore(broadcastId, caller.rawToken);
      session = restored.session || session;
    }
    const hostUid = String(fsBroadcast?.artistId || session?.artistId || '');
    if ((!session || session.status !== 'live') && fsBroadcast?.status !== 'live') {
      res.status(404).json({ ok: false, error: 'Live broadcast not found or already ended.' });
      return;
    }
    if (hostUid !== caller.uid && !adminRole) {
      res.status(403).json({ ok: false, error: 'Only the host artist or Admin can moderate viewers.' });
      return;
    }

    const action = String(req.body?.action || '').trim().toLowerCase();
    if (action === 'pin' || action === 'unpin') {
      if (!session) {
        res.status(409).json({ ok: false, error: 'This room is not active on the moderation server.' });
        return;
      }
      const pinnedCommentId = action === 'pin' ? String(req.body?.commentId || '').trim().slice(0, 128) : '';
      const pinnedCommentText = action === 'pin' ? String(req.body?.commentText || '').trim().slice(0, 480) : '';
      const pinnedCommentAuthor = action === 'pin' ? String(req.body?.commentAuthor || '').trim().slice(0, 115) : '';
      session.pinnedCommentId = pinnedCommentId;
      session.pinnedCommentText = pinnedCommentText;
      session.pinnedCommentAuthor = pinnedCommentAuthor;
      const pinPayload = { broadcastId, action, pinnedCommentId, pinnedCommentText, pinnedCommentAuthor };
      deps.broadcast('live:broadcast-moderation', pinPayload);
      pushBroadcastSignalEvent(broadcastId, 'live:broadcast-moderation', pinPayload);
      res.json({ ok: true, ...pinPayload });
      return;
    }

    const targetUid = String(req.body?.targetUserId || req.body?.targetUid || '').trim().slice(0, 128);
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(targetUid) || targetUid === hostUid) {
      res.status(400).json({ ok: false, error: 'Invalid moderation target.' });
      return;
    }
    if (!['mute', 'unmute', 'block', 'unblock'].includes(action)) {
      res.status(400).json({ ok: false, error: 'Unsupported moderation action.' });
      return;
    }

    const mutedSet = new Set<string>([
      ...(Array.isArray(fsBroadcast?.mutedUserIds) ? fsBroadcast.mutedUserIds.map(String) : []),
      ...(Array.isArray(session?.mutedUserIds) ? session.mutedUserIds : []),
    ]);
    const blockedSet = new Set<string>([
      ...(Array.isArray(fsBroadcast?.blockedUserIds) ? fsBroadcast.blockedUserIds.map(String) : []),
      ...(Array.isArray(session?.blockedUserIds) ? session.blockedUserIds : []),
    ]);
    if (action === 'mute') mutedSet.add(targetUid);
    else if (action === 'unmute') mutedSet.delete(targetUid);
    else if (action === 'block') {
      blockedSet.add(targetUid);
      mutedSet.add(targetUid);
    } else if (action === 'unblock') {
      blockedSet.delete(targetUid);
    }

    const mutedUserIds = Array.from(mutedSet).slice(0, 200);
    const blockedUserIds = Array.from(blockedSet).slice(0, 200);
    if (adminRole) {
      const auditId = `liveaudit_${Date.now()}_${nodeCrypto.randomBytes(4).toString('hex')}`;
      const audit = await commitFirestoreWritesRest(cfg, [{
        pathSegments: ['liveRoomAdminAudit', auditId],
        data: {
          id: auditId,
          adminUid: caller.uid,
          adminEmail: caller.email,
          broadcastId,
          broadcastTitle: String(fsBroadcast?.title || session?.title || 'Live room').slice(0, 140),
          visibility: String(fsBroadcast?.visibility || session?.visibility || 'public'),
          action,
          targetUid,
        },
        serverTimestampFields: ['createdAt'],
        existsPrecondition: false,
      }], caller.rawToken);
      if (!audit.ok) {
        res.status(503).json({ ok: false, error: 'The moderation audit could not be saved; no action was taken.' });
        return;
      }
      const persisted = await commitFirestoreWritesRest(cfg, [{
        pathSegments: ['liveBroadcasts', broadcastId],
        data: { mutedUserIds, blockedUserIds },
        updateMaskFields: ['mutedUserIds', 'blockedUserIds'],
        serverTimestampFields: ['updatedAt'],
        existsPrecondition: true,
      }], caller.rawToken);
      if (!persisted.ok) {
        res.status(503).json({ ok: false, error: 'The moderation action could not be saved to the room.' });
        return;
      }
    }

    if (session) {
      session.mutedUserIds = mutedUserIds;
      session.blockedUserIds = blockedUserIds;
    }
    if (action === 'block') {
      const removal = removeBroadcastViewerByClientOrUid(broadcastId, { uid: targetUid });
      if (removal.userRemoved) {
        syncBroadcastViewerCount(broadcastId);
        emitBroadcastViewersSync(broadcastId);
      }
    }

    const modPayload = { broadcastId, targetUserId: targetUid, action, mutedUserIds, blockedUserIds };
    deps.broadcast('live:broadcast-moderation', modPayload);
    pushBroadcastSignalEvent(broadcastId, 'live:broadcast-moderation', modPayload);
    res.json({ ok: true, ...modPayload });
  });

  const handlePostBroadcastComment = (req: Request, res: Response) => {
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    const session = activeBroadcasts.get(broadcastId);
    if (session && (session.blockedUserIds?.includes(caller.uid) || session.mutedUserIds?.includes(caller.uid))) {
      res.status(403).json({ ok: false, error: 'You are muted or blocked from commenting in this broadcast.' });
      return;
    }
    const bodyText = String(req.body?.body ?? req.body?.text ?? '').trim().slice(0, 500);
    if (!bodyText) {
      res.status(400).json({ ok: false, error: 'Comment text cannot be empty.' });
      return;
    }
    const rawKind = String(req.body?.kind ?? req.body?.type ?? 'chat').trim().toLowerCase();
    const kind: LiveBroadcastComment['kind'] =
      rawKind === 'gift' || rawKind === 'system' ? rawKind : 'chat';
    const rawRole = String(req.body?.senderRole ?? req.body?.role ?? '').trim().toLowerCase();
    const senderRole =
      rawRole === 'listener' || rawRole === 'artist' || rawRole === 'admin'
        ? (rawRole as LiveBroadcastComment['senderRole'])
        : undefined;
    const senderName = String(
      req.body?.senderName ?? req.body?.userName ?? caller.email.split('@')[0] ?? 'Listener'
    )
      .trim()
      .slice(0, 120) || 'Listener';
    const senderAvatarUrl = String(req.body?.senderAvatarUrl ?? req.body?.avatarUrl ?? '')
      .trim()
      .slice(0, 4800);

    const comment: LiveBroadcastComment = {
      id: sanitizeSafeId(req.body?.id || `bcm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, 'bcm'),
      broadcastId,
      senderId: caller.uid,
      senderName,
      ...(senderAvatarUrl ? { senderAvatarUrl } : {}),
      ...(senderRole ? { senderRole } : {}),
      kind,
      body: bodyText,
      createdAtMs: Date.now(),
    };
    const list = broadcastCommentsCache.get(broadcastId) || [];
    if (!list.some((item) => item.id === comment.id)) {
      list.push(comment);
      broadcastCommentsCache.set(broadcastId, list.slice(-120));
    }
    if (session) {
      session.commentsCount = Math.max(Number(session.commentsCount || 0) + 1, list.length);
    }
    deps.broadcast('live:broadcast-comment', comment);
    pushBroadcastSignalEvent(broadcastId, 'live:broadcast-comment', comment as unknown as Record<string, unknown>);
    res.json({ ok: true, comment });
  };

  app.post('/api/live-rooms/broadcasts/:id/comment', requireAuth, handlePostBroadcastComment);
  app.post('/api/live-rooms/broadcasts/:id/comments', requireAuth, handlePostBroadcastComment);

  app.get('/api/live-rooms/broadcasts/:id/activity', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    const archived = endedBroadcastArchive.get(broadcastId);
    const active = activeBroadcasts.get(broadcastId);
    const comments = archived?.comments || broadcastCommentsCache.get(broadcastId) || [];
    res.json({
      ok: true,
      broadcastId,
      session: archived?.session || active || null,
      comments,
    });
  });

  app.post('/api/live-rooms/broadcasts/:id/reaction', requireAuth, (req, res) => {
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    const emoji = String(req.body?.emoji || '❤️').trim().slice(0, 12) || '❤️';
    const session = activeBroadcasts.get(broadcastId);
    if (session && emoji === '❤️') {
      session.totalLikes = Math.max(0, Number(session.totalLikes || 0)) + 1;
    }
    const event: LiveBroadcastReactionEvent = {
      id: sanitizeSafeId(req.body?.id || `brx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, 'brx'),
      broadcastId,
      emoji,
      senderId: caller.uid,
      senderName: String(req.body?.senderName || caller.email.split('@')[0] || 'Fan').slice(0, 80),
      createdAtMs: Date.now(),
    };
    deps.broadcast('live:broadcast-reaction', event);
    pushBroadcastSignalEvent(broadcastId, 'live:broadcast-reaction', event as unknown as Record<string, unknown>);
    res.json({ ok: true, reaction: event, totalLikes: session?.totalLikes || 0 });
  });

  app.post('/api/live-rooms/broadcasts/:id/gift', requireAuth, (req, res) => {
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    const session = activeBroadcasts.get(broadcastId);
    const coins = Number(req.body?.coins || 0);
    if (!Number.isFinite(coins) || coins <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid gift amount.' });
      return;
    }

    const commissionCoins = Number(req.body?.commissionCoins || 0);
    const netCreatorCoins = Number(req.body?.netCreatorCoins ?? coins);
    const giftId = typeof req.body?.giftId === 'string' ? req.body.giftId.slice(0, 80) : undefined;
    const giftName = String(req.body?.giftName || `${coins} KM Coins`).slice(0, 80);
    const iconEmoji = String(req.body?.iconEmoji || '🎁').slice(0, 24);
    const svgKey = typeof req.body?.svgKey === 'string' ? req.body.svgKey.slice(0, 40) : undefined;
    const senderName = String(req.body?.senderName || caller.email.split('@')[0] || 'Fan').slice(0, 100);
    const recipientName = String(req.body?.recipientName || session?.artistName || 'Artist').slice(0, 115);
    const animationStyle: GiftAnimationStyle = ['sparkle', 'confetti', 'fireworks', 'floating_hearts'].includes(
      String(req.body?.animationStyle)
    )
      ? (req.body.animationStyle as GiftAnimationStyle)
      : 'sparkle';

    const eventId = sanitizeSafeId(
      req.body?.id || `bgift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      'bgift'
    );

    if (session && session.status === 'live') {
      session.totalGiftsCoins = Number(((session.totalGiftsCoins || 0) + coins).toFixed(2));
      session.platformCommissionCoins = Number(((session.platformCommissionCoins || 0) + commissionCoins).toFixed(2));
      session.creatorEarnedCoins = Number(((session.creatorEarnedCoins || 0) + netCreatorCoins).toFixed(2));
      session.giftsCount = Number(session.giftsCount || 0) + 1;
      session.lastGiftAtMs = Date.now();
    }

    const bGiftPayload: Record<string, unknown> = {
      id: eventId,
      broadcastId,
      senderId: caller.uid,
      senderName,
      recipientName,
      ...(giftId ? { giftId } : {}),
      giftName,
      iconEmoji,
      ...(svgKey ? { svgKey } : {}),
      coins,
      commissionCoins,
      netCreatorCoins,
      animationStyle,
    };

    const giftComment: LiveBroadcastComment = {
      id: eventId,
      broadcastId,
      senderId: caller.uid,
      senderName,
      kind: 'gift',
      body: `${iconEmoji} Sent ${giftName} (${coins} KM Coins) to ${recipientName}!`.slice(0, 480),
      ...(giftId ? { giftId } : {}),
      giftName,
      giftEmoji: iconEmoji,
      ...(svgKey ? { giftSvgKey: svgKey } : {}),
      giftCoins: coins,
      createdAtMs: Date.now(),
    };
    const list = broadcastCommentsCache.get(broadcastId) || [];
    if (!list.some((item) => item.id === eventId)) {
      list.push(giftComment);
      broadcastCommentsCache.set(broadcastId, list.slice(-120));
    }

    deps.broadcast('live:broadcast-gift', bGiftPayload);
    pushBroadcastSignalEvent(broadcastId, 'live:broadcast-gift', bGiftPayload);
    res.json({ ok: true, gift: bGiftPayload });
  });

  app.post('/api/live-rooms/gifts/validate', requireAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const giftId = String(req.body?.giftId || '').trim();
    const idempotencyKey = String(req.body?.idempotencyKey || '').trim().slice(0, 120);
    const now = Date.now();

    if (idempotencyKey) {
      const fullKey = `${caller.uid}:${idempotencyKey}`;
      const prevAt = giftIdempotencyCache.get(fullKey);
      if (prevAt && now - prevAt < 25_000) {
        res.status(409).json({ ok: false, duplicate: true, error: 'Duplicate gift submission blocked.' });
        return;
      }
      giftIdempotencyCache.set(fullKey, now);
      if (giftIdempotencyCache.size > 400) {
        for (const [k, ts] of giftIdempotencyCache.entries()) {
          if (now - ts > 60_000) giftIdempotencyCache.delete(k);
        }
      }
    }

    const catalogItem = giftCatalogMap.get(giftId);
    if (!catalogItem || !catalogItem.enabled) {
      res.status(400).json({ ok: false, error: 'Selected gift is currently unavailable.' });
      return;
    }

    res.json({
      ok: true,
      gift: catalogItem,
      priceCoins: catalogItem.priceCoins,
    });
  });

  app.post('/api/live-rooms/broadcasts/:id/signal', requireAuth, (req, res) => {
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    const session = activeBroadcasts.get(broadcastId);
    if (!session || session.status !== 'live') {
      res.status(404).json({ ok: false, error: 'Live broadcast is not active.' });
      return;
    }

    const requestedFromClientId = String(req.body?.fromClientId || '').trim().slice(0, 128);
    const targetClientId = String(req.body?.targetClientId || '').trim().slice(0, 128);
    const targetUserId = String(req.body?.targetUserId || '').trim().slice(0, 128);
    const signal = req.body?.signal;
    if ((!targetClientId && !targetUserId) || !signal) {
      res.status(400).json({ ok: false, error: 'Missing targetClientId or WebRTC signal payload.' });
      return;
    }

    // Bind the sender identity to the verified Firebase account and an active
    // broadcast participant. Never trust a client-supplied sender or recipient ID.
    const viewerEntry = broadcastViewerSessions.get(broadcastId)?.get(caller.uid);
    const callerIsHost = session.artistId === caller.uid;
    if (!callerIsHost && !viewerEntry) {
      res.status(403).json({ ok: false, error: 'Only the host and active viewers may exchange live signals.' });
      return;
    }
    const allowedSenderIds = callerIsHost
      ? new Set([session.broadcasterClientId, caller.uid].filter(Boolean))
      : new Set([caller.uid, ...(viewerEntry ? Array.from(viewerEntry.clientIds) : [])]);
    const fromClientId = requestedFromClientId && allowedSenderIds.has(requestedFromClientId)
      ? requestedFromClientId
      : caller.uid;
    const targetViewerEntries = Array.from(broadcastViewerSessions.get(broadcastId)?.values() || []);
    const targetIsHost = targetClientId === session.broadcasterClientId ||
      targetUserId === session.artistId ||
      targetClientId === session.artistId;
    const targetIsActiveViewer = targetViewerEntries.some((entry) =>
      (targetClientId && entry.clientIds.has(targetClientId)) ||
      (targetUserId && entry.viewer.uid === targetUserId)
    );
    if (!targetIsHost && !targetIsActiveViewer) {
      res.status(403).json({ ok: false, error: 'Signal recipient is not an active participant in this broadcast.' });
      return;
    }

    const sigPayload = {
      broadcastId,
      fromClientId,
      fromUserId: caller.uid,
      signal,
    };
    if (targetClientId) {
      pushSignalMailbox(targetClientId, broadcastId, 'live:broadcast-webrtc-signal', sigPayload);
    }
    if (targetUserId && targetUserId !== targetClientId) {
      pushSignalMailbox(targetUserId, broadcastId, 'live:broadcast-webrtc-signal', sigPayload);
    }
    deps.sendToClientOrUser(
      targetClientId,
      targetUserId,
      'live:broadcast-webrtc-signal',
      sigPayload
    );
    res.json({ ok: true });
  });

  app.get('/api/live-rooms/broadcasts/:id/signals', requireAuth, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const caller = (req as Request & { verifiedCaller: VerifiedCaller }).verifiedCaller;
    const broadcastId = sanitizeSafeId(req.params.id, 'live');
    let session = activeBroadcasts.get(broadcastId);
    if (!session) {
      const rehydrated = await rehydrateBroadcastFromFirestore(broadcastId, caller.rawToken);
      if (rehydrated.session) session = rehydrated.session;
    }
    const requestedClientId = String(req.query.clientId || '').trim().slice(0, 128);
    const callerIsHost = session?.artistId === caller.uid;
    const callerViewer = broadcastViewerSessions.get(broadcastId)?.get(caller.uid);
    if (!callerIsHost && !callerViewer) {
      res.status(403).json({ ok: false, error: 'Only active broadcast participants may poll live signals.' });
      return;
    }
    const callerClientIds = callerIsHost
      ? new Set([session?.broadcasterClientId, caller.uid].filter(Boolean))
      : new Set([caller.uid, ...(callerViewer ? Array.from(callerViewer.clientIds) : [])]);
    if (requestedClientId && !callerClientIds.has(requestedClientId)) {
      res.status(403).json({ ok: false, error: 'You cannot read another participant’s signal mailbox.' });
      return;
    }
    const clientId = requestedClientId || caller.uid;
    const since = Math.max(0, Number(req.query.since || 0));

    const fromClientBox = signalMailboxes.get(clientId) || [];
    const fromUserBox = clientId !== caller.uid ? signalMailboxes.get(caller.uid) || [] : [];
    const fromBroadcastBox = broadcastSignalEvents.get(broadcastId) || [];
    const merged = [...fromClientBox, ...fromUserBox, ...fromBroadcastBox]
      .filter((s) => s.broadcastId === broadcastId && s.seq > since)
      .sort((a, b) => a.seq - b.seq);

    const nextSince = merged.length > 0 ? merged[merged.length - 1].seq : since;
    let resolvedStatus: 'live' | 'reconnecting' | 'ended' = 'live';
    let endedReason: string | undefined;

    if (!session) {
      if (recentlyEndedBroadcasts.has(broadcastId)) {
        resolvedStatus = 'ended';
        endedReason = recentlyEndedReasons.get(broadcastId) || 'ended';
      } else {
        const rehydrated = await rehydrateBroadcastFromFirestore(broadcastId, caller.rawToken);
        if (rehydrated.ended) {
          resolvedStatus = 'ended';
          endedReason = rehydrated.endedReason || 'ended';
        } else if (rehydrated.session) {
          session = rehydrated.session;
          resolvedStatus = 'live';
        } else {
          // Do not falsely terminate active host/viewer sessions during transient cold starts or RAM gaps
          resolvedStatus = 'reconnecting';
        }
      }
    } else {
      resolvedStatus = session.status === 'ended' ? 'ended' : 'live';
      endedReason = session.endedReason;
      pruneStaleBroadcastViewersForId(broadcastId);
    }

    const activeViewers = session ? getActiveBroadcastViewersList(broadcastId) : [];
    res.json({
      ok: true,
      events: merged,
      nextSince,
      viewerCount: session ? activeViewers.length : 0,
      viewers: activeViewers,
      status: resolvedStatus,
      ...(endedReason ? { endedReason } : {}),
    });
  });

  // -----------------------------------------------------------------------
  // 2. Gift Catalog Endpoints (Public Read + Admin CRUD)
  // -----------------------------------------------------------------------
  app.get('/api/gifts', async (_req, res) => {
    const docs = await queryFirestoreCollectionRest(
      cfg,
      'giftCatalog',
      [{ field: 'enabled', value: true }],
      undefined,
      60
    );
    for (const item of docs) {
      if (typeof item.id === 'string' && typeof item.name === 'string') {
        giftCatalogMap.set(item.id, normalizeGiftDoc(item));
      }
    }
    res.json({
      ok: true,
      gifts: Array.from(giftCatalogMap.values()).sort(
        (a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99) || a.priceCoins - b.priceCoins
      ),
    });
  });

  app.post('/api/admin/gifts', requireAdmin, (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim().slice(0, 60);
    const iconEmoji = String(body.iconEmoji || '🎁').trim().slice(0, 24);
    const svgKey = typeof body.svgKey === 'string' && body.svgKey.trim() ? body.svgKey.trim().slice(0, 40) : undefined;
    const rawCategory = String(body.category || 'Popular');
    const category: GiftCategory = VALID_GIFT_CATEGORIES.includes(rawCategory as GiftCategory)
      ? (rawCategory as GiftCategory)
      : 'Popular';
    const priceCoins = Math.floor(Number(body.priceCoins || 0));
    const animationStyle: GiftAnimationStyle = ['sparkle', 'confetti', 'fireworks', 'floating_hearts'].includes(
      String(body.animationStyle)
    )
      ? (body.animationStyle as GiftAnimationStyle)
      : 'sparkle';

    if (!name || !Number.isFinite(priceCoins) || priceCoins < 1) {
      res.status(400).json({ error: 'Gift name and valid coin price (>= 1 KM Coin) are required.' });
      return;
    }

    const id = sanitizeSafeId(body.id || `gift_${name.toLowerCase()}_${Date.now()}`, 'gift');
    const item: GiftCatalogItem = {
      id,
      name,
      iconEmoji: iconEmoji || '🎁',
      ...(svgKey ? { svgKey } : {}),
      category,
      priceCoins,
      animationStyle,
      enabled: body.enabled !== false,
      description: String(body.description || '').trim().slice(0, 200),
      sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : giftCatalogMap.size + 1,
      updatedAtIso: new Date().toISOString(),
    };
    giftCatalogMap.set(id, item);
    deps.broadcast('platform:event', { kind: 'gift_catalog_updated', gift: item });
    res.json({ ok: true, gift: item });
  });

  app.delete('/api/admin/gifts/:id', requireAdmin, (req, res) => {
    const id = sanitizeSafeId(req.params.id, 'gift');
    giftCatalogMap.delete(id);
    deps.broadcast('platform:event', { kind: 'gift_catalog_deleted', giftId: id });
    res.json({ ok: true, deletedId: id });
  });

  // -----------------------------------------------------------------------
  // 3. WebSocket Live Broadcast Signaling & Telemetry Handler
  // -----------------------------------------------------------------------
  function handleLiveBroadcastWsMessage(
    ws: WebSocket,
    meta: LiveSyncClientMeta,
    type: string,
    payload: Record<string, unknown> = {}
  ): boolean {
    if (type === 'live:broadcast-start') {
      const broadcastId = sanitizeSafeId(payload.id || `live_${Date.now()}`, 'live');
      const roomId = sanitizeSafeId(payload.roomId || 'global', 'room');
      const now = Date.now();
      clearGraceTimer(broadcastId);
      const session: LiveBroadcastSession = {
        id: broadcastId,
        roomId,
        artistId: String(payload.artistId || meta.userId || meta.clientId).slice(0, 128),
        artistName: String(payload.artistName || meta.userName || 'Kamweflex Artist').slice(0, 120),
        ...(payload.artistAvatarUrl || meta.avatarUrl
          ? { artistAvatarUrl: String(payload.artistAvatarUrl || meta.avatarUrl).slice(0, 5000) }
          : {}),
        broadcasterClientId: meta.clientId,
        title: String(payload.title || 'Live Artist Session').slice(0, 140),
        ...(payload.category ? { category: String(payload.category).slice(0, 40) } : { category: 'Music Showcase' }),
        ...(payload.description ? { description: String(payload.description).slice(0, 500) } : {}),
        status: 'live',
        viewerCount: getActiveBroadcastViewerCount(broadcastId),
        peakViewerCount: Number(payload.peakViewerCount || 0),
        totalGiftsCoins: Number(payload.totalGiftsCoins || 0),
        platformCommissionCoins: Number(payload.platformCommissionCoins || 0),
        creatorEarnedCoins: Number(payload.creatorEarnedCoins || 0),
        giftsCount: Number(payload.giftsCount || 0),
        startedAtMs: Number(payload.startedAtMs || now),
        lastHeartbeatMs: now,
        hasVideo: payload.hasVideo !== false,
        hasAudio: payload.hasAudio !== false,
      };
      activeBroadcasts.set(broadcastId, session);
      if (!broadcastViewerSessions.has(broadcastId)) {
        broadcastViewerSessions.set(broadcastId, new Map());
      }
      deps.broadcast('live:broadcast-started', session, ws);
      return true;
    }

    if (type === 'live:broadcast-end') {
      const broadcastId = sanitizeSafeId(payload.broadcastId || payload.id, 'live');
      const existing = activeBroadcasts.get(broadcastId);
      const endedAtMs = Date.now();
      recordEndedBroadcast(broadcastId, endedAtMs);
      clearGraceTimer(broadcastId);
      if (existing) {
        existing.status = 'ended';
        existing.endedAtMs = endedAtMs;
        activeBroadcasts.delete(broadcastId);
        clearBroadcastViewerMaps(broadcastId);
        broadcastCommentsCache.delete(broadcastId);
        deps.broadcast('live:broadcast-ended', {
          broadcastId,
          roomId: existing.roomId,
          artistId: existing.artistId,
          endedAtMs,
          reason: String(payload.reason || 'artist_ended'),
        });
      }
      return true;
    }

    if (type === 'live:broadcast-join') {
      const broadcastId = sanitizeSafeId(payload.broadcastId, 'live');
      const session = activeBroadcasts.get(broadcastId);
      if (!session || session.status !== 'live') {
        if (ws.readyState === WS_READY_OPEN) {
          ws.send(
            JSON.stringify({
              type: 'live:broadcast-error',
              payload: { broadcastId, message: 'Live broadcast is unavailable or has ended.' },
            })
          );
        }
        return true;
      }

      const viewerUid = String(payload.viewerUserId || meta.userId || meta.clientId);
      const viewerName = String(payload.viewerName || meta.userName || 'Listener');
      const upsertRes = upsertBroadcastViewer(broadcastId, session, viewerUid, meta.clientId, {
        displayName: viewerName,
        avatarUrl: meta.avatarUrl,
      });
      if (!upsertRes.ignored) {
        syncBroadcastViewerCount(broadcastId);
        emitBroadcastViewersSync(broadcastId);
      }

      if (session.broadcasterClientId && session.broadcasterClientId !== meta.clientId && !upsertRes.ignored) {
        deps.sendToClientId(session.broadcasterClientId, 'live:broadcast-viewer-joined', {
          broadcastId,
          viewerClientId: meta.clientId,
          viewerUserId: viewerUid,
          viewerName,
        });
      }
      return true;
    }

    if (type === 'live:broadcast-leave') {
      const broadcastId = sanitizeSafeId(payload.broadcastId, 'live');
      const removal = removeBroadcastViewerByClientOrUid(broadcastId, {
        clientId: meta.clientId,
        uid: meta.userId,
      });
      if (removal.userRemoved) {
        syncBroadcastViewerCount(broadcastId);
        emitBroadcastViewersSync(broadcastId);
      }
      const session = activeBroadcasts.get(broadcastId);
      if (session?.broadcasterClientId && session.broadcasterClientId !== meta.clientId && removal.clientRemoved) {
        deps.sendToClientId(session.broadcasterClientId, 'live:broadcast-viewer-left', {
          broadcastId,
          viewerClientId: meta.clientId,
          viewerUserId: removal.uid || meta.userId,
        });
      }
      return true;
    }

    if (type === 'live:broadcast-webrtc-signal') {
      const broadcastId = sanitizeSafeId(payload.broadcastId, 'live');
      const targetClientId = String(payload.targetClientId || '').trim();
      const targetUserId = String(payload.targetUserId || '').trim();
      if ((targetClientId || targetUserId) && payload.signal) {
        deps.sendToClientOrUser(
          targetClientId,
          targetUserId,
          'live:broadcast-webrtc-signal',
          {
            broadcastId,
            fromClientId: meta.clientId,
            fromUserId: String(payload.fromUserId || meta.userId || meta.clientId),
            signal: payload.signal,
          },
          ws
        );
      }
      return true;
    }

    if (type === 'live:broadcast-quality') {
      const broadcastId = sanitizeSafeId(payload.broadcastId, 'live');
      const session = activeBroadcasts.get(broadcastId);
      if (session && meta.clientId === session.broadcasterClientId && payload.metrics) {
        deps.broadcast(
          'live:broadcast-quality',
          {
            broadcastId,
            metrics: payload.metrics as LiveBroadcastQualityMetrics,
          },
          ws
        );
      }
      return true;
    }

    if (type === 'live:broadcast-comment' && payload?.broadcastId && payload?.body) {
      const broadcastId = sanitizeSafeId(payload.broadcastId, 'live');
      const session = activeBroadcasts.get(broadcastId);
      const senderUid = String(payload.senderId || meta.userId || '');
      if (session && senderUid && (session.blockedUserIds?.includes(senderUid) || session.mutedUserIds?.includes(senderUid))) {
        return true;
      }
      const list = broadcastCommentsCache.get(broadcastId) || [];
      list.push(payload as unknown as LiveBroadcastComment);
      broadcastCommentsCache.set(broadcastId, list.slice(-120));
      deps.broadcast('live:broadcast-comment', payload, ws);
      return true;
    }

    if (type === 'live:broadcast-reaction' && payload?.broadcastId && payload?.emoji) {
      deps.broadcast('live:broadcast-reaction', payload, ws);
      return true;
    }

    if (type === 'live:broadcast-gift' && payload?.broadcastId) {
      const broadcastId = sanitizeSafeId(payload.broadcastId, 'live');
      const session = activeBroadcasts.get(broadcastId);
      if (session) {
        const gross = Math.max(0, Number(payload.grossCoins || payload.coins || 0));
        const comm = Math.max(0, Number(payload.commissionCoins || 0));
        const net = Math.max(0, Number(payload.netRecipientCoins ?? Math.max(0, gross - comm)));
        session.totalGiftsCoins = Number(((session.totalGiftsCoins || 0) + gross).toFixed(2));
        session.platformCommissionCoins = Number(((session.platformCommissionCoins || 0) + comm).toFixed(2));
        session.creatorEarnedCoins = Number(((session.creatorEarnedCoins || 0) + net).toFixed(2));
        session.giftsCount = (session.giftsCount || 0) + 1;
        session.lastGiftAtMs = Date.now();
      }
      deps.broadcast('live:broadcast-gift', payload, ws);
      return true;
    }

    if (type === 'live:broadcast-moderation' && payload?.broadcastId) {
      deps.broadcast('live:broadcast-moderation', payload, ws);
      return true;
    }

    return false;
  }

  function handleLiveBroadcastWsDisconnect(meta: LiveSyncClientMeta) {
    // 1. Remove disconnecting viewer client from any broadcasts (preserving other open tabs of same user)
    for (const bId of Array.from(broadcastViewerSessions.keys())) {
      const removal = removeBroadcastViewerByClientOrUid(bId, { clientId: meta.clientId });
      if (removal.userRemoved) {
        syncBroadcastViewerCount(bId);
        emitBroadcastViewersSync(bId);
      }
      if (removal.clientRemoved) {
        const session = activeBroadcasts.get(bId);
        if (session?.broadcasterClientId) {
          deps.sendToClientId(session.broadcasterClientId, 'live:broadcast-viewer-left', {
            broadcastId: bId,
            viewerClientId: meta.clientId,
            viewerUserId: removal.uid || meta.userId,
          });
        }
      }
    }

    // 2. If broadcaster WS disconnected without ending stream, allow grace period — NEVER kill if HTTP heartbeats are active
    for (const [bId, session] of activeBroadcasts.entries()) {
      if (session.status === 'live' && session.broadcasterClientId === meta.clientId) {
        clearGraceTimer(bId);
        const timer = setTimeout(() => {
          broadcasterGraceTimers.delete(bId);
          const cur = activeBroadcasts.get(bId);
          if (cur && cur.status === 'live' && cur.broadcasterClientId === meta.clientId) {
            if (Date.now() - cur.lastHeartbeatMs < 45_000) {
              return;
            }
            const endedAtMs = Date.now();
            cur.status = 'ended';
            cur.endedAtMs = endedAtMs;
            cur.endedReason = 'broadcaster_disconnected';
            recordEndedBroadcast(bId, endedAtMs, 'broadcaster_disconnected');
            activeBroadcasts.delete(bId);
            clearBroadcastViewerMaps(bId);
            broadcastCommentsCache.delete(bId);
            deps.broadcast('live:broadcast-ended', {
              broadcastId: bId,
              roomId: cur.roomId,
              artistId: cur.artistId,
              endedAtMs,
              reason: 'broadcaster_disconnected',
            });
          }
        }, 30_000);
        broadcasterGraceTimers.set(bId, timer);
      }
    }
  }

  return {
    getActiveBroadcastsSnapshot,
    handleLiveBroadcastWsMessage,
    handleLiveBroadcastWsDisconnect,
    getGiftCatalogList: () => Array.from(giftCatalogMap.values()),
  };
}

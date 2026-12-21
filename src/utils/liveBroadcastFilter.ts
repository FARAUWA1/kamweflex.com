import type { LiveBroadcastSession, LiveBroadcastViewer } from '../types.js';

/**
 * Maximum age (ms) since a broadcaster's last verified heartbeat before
 * a session is considered stale/disconnected and excluded from Live TV discovery.
 * Hosts emit heartbeats every 12s (server) and 24s (Firestore).
 */
export const LIVE_BROADCAST_HEARTBEAT_STALE_MS = 95_000;

/**
 * Maximum age (ms) since a viewer's last heartbeat/join before they are pruned
 * from the active live viewer roster.
 */
export const LIVE_VIEWER_STALE_MS = 65_000;

/**
 * Returns true only when a live broadcast session is genuinely active right now:
 * - explicit status === 'live'
 * - not marked ended (endedAtMs / endedReason absent)
 * - not present in local/server ended tombstones
 * - has a recent valid heartbeat within LIVE_BROADCAST_HEARTBEAT_STALE_MS
 */
export function isLiveBroadcastSessionActive(
  session: LiveBroadcastSession | null | undefined,
  nowMs: number = Date.now(),
  endedTombstones?: ReadonlySet<string> | ReadonlyMap<string, number>
): boolean {
  if (!session || typeof session.id !== 'string' || !session.id.trim()) return false;
  if (endedTombstones && endedTombstones.has(session.id)) return false;
  if (session.status !== 'live') return false;
  if (typeof session.endedAtMs === 'number' && session.endedAtMs > 0) return false;
  if (typeof session.endedReason === 'string' && session.endedReason.trim().length > 0) return false;

  const lastActivityMs = Number(session.lastHeartbeatMs || session.startedAtMs || 0);
  if (!Number.isFinite(lastActivityMs) || lastActivityMs <= 0) return false;
  if (nowMs - lastActivityMs > LIVE_BROADCAST_HEARTBEAT_STALE_MS) return false;

  return true;
}

/**
 * Deduplicates and filters a raw broadcast list down to active live streams only.
 */
export function filterActiveLiveBroadcasts(
  sessions: ReadonlyArray<LiveBroadcastSession>,
  nowMs: number = Date.now(),
  endedTombstones?: ReadonlySet<string> | ReadonlyMap<string, number>
): LiveBroadcastSession[] {
  const seen = new Set<string>();
  const active: LiveBroadcastSession[] = [];
  for (const b of sessions) {
    // This utility feeds public discovery and cached live lists. Private rooms
    // are delivered only through the authorized invitation flow.
    if (b.visibility === 'private') continue;
    if (!isLiveBroadcastSessionActive(b, nowMs, endedTombstones)) continue;
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    active.push(b);
  }
  return active;
}

/**
 * Merges Firestore viewer docs and authoritative Express server viewer rosters:
 * - Deduplicates by uid
 * - Excludes the broadcasting artistId
 * - Prunes stale entries older than LIVE_VIEWER_STALE_MS (unless server-fresh)
 * - Sorts newest joiners first
 */
export function mergeDeduplicatedBroadcastViewers(
  firestoreViewers: ReadonlyArray<LiveBroadcastViewer>,
  serverViewers: ReadonlyArray<LiveBroadcastViewer>,
  hostArtistId?: string | null,
  nowMs: number = Date.now()
): LiveBroadcastViewer[] {
  const map = new Map<string, LiveBroadcastViewer>();

  const consider = (raw: LiveBroadcastViewer, fromServer: boolean) => {
    if (!raw || typeof raw.uid !== 'string' || !raw.uid.trim()) return;
    const uid = raw.uid.trim();
    if (hostArtistId && uid === hostArtistId) return;
    const lastSeen = Number(raw.lastSeenMs || raw.joinedAtMs || 0);
    // Firestore entries without a usable activity timestamp cannot be proven active.
    // Keep server roster entries authoritative, but never promote timestamp-less cached docs.
    if (!fromServer && (!Number.isFinite(lastSeen) || lastSeen <= 0 || nowMs - lastSeen > LIVE_VIEWER_STALE_MS)) return;

    const prev = map.get(uid);
    if (!prev) {
      map.set(uid, {
        ...raw,
        uid,
        joinedAtMs: Number(raw.joinedAtMs || lastSeen || nowMs),
        lastSeenMs: Number(lastSeen || nowMs),
      });
      return;
    }

    const prevSeen = Number(prev.lastSeenMs || prev.joinedAtMs || 0);
    const keepNew = fromServer || lastSeen >= prevSeen;
    map.set(uid, {
      ...(keepNew ? raw : prev),
      uid,
      displayName: (keepNew ? raw.displayName : prev.displayName) || raw.displayName || prev.displayName,
      avatarUrl: (keepNew ? raw.avatarUrl : prev.avatarUrl) || raw.avatarUrl || prev.avatarUrl,
      role: (keepNew ? raw.role : prev.role) || raw.role || prev.role,
      joinedAtMs: Math.min(
        Number(prev.joinedAtMs || nowMs),
        Number(raw.joinedAtMs || prev.joinedAtMs || nowMs)
      ),
      lastSeenMs: Math.max(prevSeen, lastSeen, fromServer ? nowMs : 0),
    });
  };

  for (const v of firestoreViewers) consider(v, false);
  for (const v of serverViewers) consider(v, true);

  return Array.from(map.values()).sort((a, b) => (b.joinedAtMs || 0) - (a.joinedAtMs || 0));
}

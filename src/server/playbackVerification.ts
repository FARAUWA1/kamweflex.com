import nodeCrypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { getWritableUploadsDir } from './runtimePaths.js';
import {
  resolveCallerRole,
  verifyFirebaseIdToken,
  type StorageControlConfig,
} from './storageControlRoutes.js';

export interface VerifiedPlaybackEntry {
  uid: string;
  trackId: string;
  verifiedPlayedSec: number;
  durationSec: number;
  unlocked25: boolean;
  lastBeatWallMs: number;
  activeSessionId: string;
  updatedAtMs: number;
}

const RUNTIME_HMAC_SECRET =
  (process.env.DOWNLOAD_TOKEN_SECRET || process.env.PAYSTACK_SECRET_KEY || '').trim() ||
  nodeCrypto.randomBytes(32).toString('hex');

function parseTypedFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  return undefined;
}

export async function fetchFirestoreDocFields(
  cfg: StorageControlConfig,
  pathSegments: string[],
  idToken?: string
): Promise<Record<string, unknown> | null> {
  if (!cfg.projectId || pathSegments.length === 0) return null;
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const encodedPath = pathSegments.map((s) => encodeURIComponent(s)).join('/');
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
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as { fields?: Record<string, unknown> };
    if (!json?.fields) return null;
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(json.fields)) {
      out[k] = parseTypedFirestoreValue(fv);
    }
    return out;
  } catch {
    return null;
  }
}

export function signDownloadAuthorizationToken(payload: {
  trackId: string;
  uid: string;
  expMs: number;
}): string {
  const bodyB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = nodeCrypto
    .createHmac('sha256', RUNTIME_HMAC_SECRET)
    .update(bodyB64)
    .digest('base64url');
  return `${bodyB64}.${sig}`;
}

export function verifyDownloadAuthorizationToken(
  token: string,
  expectedTrackId?: string
): { valid: boolean; uid?: string; trackId?: string } {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 2) return { valid: false };
    const [bodyB64, providedSig] = parts;
    const expectedSig = nodeCrypto
      .createHmac('sha256', RUNTIME_HMAC_SECRET)
      .update(bodyB64)
      .digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !nodeCrypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }
    const parsed = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8')) as {
      trackId?: string;
      uid?: string;
      expMs?: number;
    };
    if (!parsed.expMs || Date.now() > parsed.expMs) {
      return { valid: false };
    }
    if (expectedTrackId && parsed.trackId !== expectedTrackId) {
      return { valid: false };
    }
    return {
      valid: true,
      uid: parsed.uid,
      trackId: parsed.trackId,
    };
  } catch {
    return { valid: false };
  }
}

export function registerPlaybackVerificationRoutes(
  app: Express,
  cfg: StorageControlConfig
) {
  const ledgerPath = path.join(getWritableUploadsDir(), 'verified_playback_ledger.json');
  const ledger = new Map<string, VerifiedPlaybackEntry>();

  try {
    if (fs.existsSync(ledgerPath)) {
      const raw = JSON.parse(fs.readFileSync(ledgerPath, 'utf8')) as Record<
        string,
        VerifiedPlaybackEntry
      >;
      if (raw && typeof raw === 'object') {
        for (const [k, entry] of Object.entries(raw)) {
          if (entry && entry.uid && entry.trackId) {
            ledger.set(k, entry);
          }
        }
      }
    }
  } catch {
    // Non-fatal on fresh or ephemeral container
  }

  let flushTimer: NodeJS.Timeout | null = null;
  const scheduleLedgerFlush = () => {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      try {
        const serialized: Record<string, VerifiedPlaybackEntry> = {};
        // Cap persisted ledger entries gracefully
        const entries = Array.from(ledger.entries()).slice(-5000);
        for (const [k, v] of entries) {
          serialized[k] = v;
        }
        fs.writeFileSync(ledgerPath, JSON.stringify(serialized), 'utf8');
      } catch {
        // Ignore non-fatal disk flush errors on read-only/ephemeral FS
      }
    }, 1500);
  };

  async function extractVerifiedCaller(req: Request): Promise<{
    uid: string;
    email: string;
    emailVerified: boolean;
    rawToken: string;
  } | null> {
    const authHeader = String(req.headers.authorization || '').trim();
    if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
    const rawToken = authHeader.slice(7).trim();
    if (!rawToken) return null;
    try {
      const verified = await verifyFirebaseIdToken(rawToken, cfg.projectId);
      return { ...verified, rawToken };
    } catch {
      return null;
    }
  }

  function toProgressPayload(entry: VerifiedPlaybackEntry | undefined, trackId: string) {
    const durationSec = entry?.durationSec || 0;
    const playedSec = entry?.verifiedPlayedSec || 0;
    const rawPct = durationSec > 0 ? (playedSec / durationSec) * 100 : 0;
    const percentPlayed = entry?.unlocked25
      ? Math.max(25, Math.min(100, Number(rawPct.toFixed(1))))
      : Math.max(0, Math.min(24.9, Number(rawPct.toFixed(1))));
    return {
      trackId,
      verifiedPlayedSec: Number(playedSec.toFixed(2)),
      durationSec: Number(durationSec.toFixed(2)),
      percentPlayed,
      unlocked25: Boolean(entry?.unlocked25),
    };
  }

  // Read all verified playback progress entries for signed-in user
  app.get('/api/playback-progress', async (req: Request, res: Response) => {
    const caller = await extractVerifiedCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const items: Record<string, ReturnType<typeof toProgressPayload>> = {};
    for (const entry of ledger.values()) {
      if (entry.uid === caller.uid) {
        items[entry.trackId] = toProgressPayload(entry, entry.trackId);
      }
    }
    res.json({ ok: true, items });
  });

  // Read verified playback progress for a specific track
  app.get('/api/tracks/:trackId/playback-progress', async (req: Request, res: Response) => {
    const caller = await extractVerifiedCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const trackId = String(req.params.trackId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(trackId)) {
      res.status(400).json({ ok: false, error: 'Invalid track ID.' });
      return;
    }
    const key = `${caller.uid}::${trackId}`;
    let entry = ledger.get(key);

    if (!entry) {
      const chargeDoc = await fetchFirestoreDocFields(
        cfg,
        ['users', caller.uid, 'streamCharges', trackId],
        caller.rawToken
      );
      const paidMilestone = Number(chargeDoc?.highestMilestonePaid || 0);
      if (paidMilestone >= 25) {
        entry = {
          uid: caller.uid,
          trackId,
          verifiedPlayedSec: 30,
          durationSec: 120,
          unlocked25: true,
          lastBeatWallMs: Date.now(),
          activeSessionId: 'firestore_recovery',
          updatedAtMs: Date.now(),
        };
        ledger.set(key, entry);
      }
    }

    res.json({ ok: true, ...toProgressPayload(entry, trackId) });
  });

  // Record genuine active playback heartbeat with strict wall-clock clamping (ignores seeks/pauses/invalid durations)
  app.post('/api/tracks/:trackId/playback-progress', async (req: Request, res: Response) => {
    const caller = await extractVerifiedCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const trackId = String(req.params.trackId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(trackId)) {
      res.status(400).json({ ok: false, error: 'Invalid track ID.' });
      return;
    }

    const rawDelta = Number(req.body?.deltaSec);
    const rawDuration = Number(req.body?.durationSec);
    const rawRate = Number(req.body?.playbackRate ?? 1);
    const sessionId = String(req.body?.sessionId || '').trim().slice(0, 80);

    if (!Number.isFinite(rawDuration) || rawDuration < 3 || rawDuration > 86400) {
      res.status(400).json({ ok: false, error: 'INVALID_DURATION' });
      return;
    }
    if (!Number.isFinite(rawDelta) || rawDelta <= 0 || rawDelta > 12) {
      res.status(400).json({ ok: false, error: 'INVALID_PLAYBACK_DELTA' });
      return;
    }

    const playbackRate = Number.isFinite(rawRate) ? Math.max(0.5, Math.min(2, rawRate)) : 1;
    const key = `${caller.uid}::${trackId}`;
    const existing = ledger.get(key);
    const nowMs = Date.now();

    // Prevent shrinking duration below previously recorded positive duration to fake 25%
    const effectiveDuration =
      existing && existing.durationSec > 0
        ? Math.max(existing.durationSec, rawDuration)
        : rawDuration;

    // Wall-clock rate guard prevents accelerated API spoofing
    let maxAllowedDelta = 6;
    if (existing && existing.lastBeatWallMs > 0 && existing.activeSessionId === sessionId) {
      const wallElapsedSec = Math.max(0.25, (nowMs - existing.lastBeatWallMs) / 1000);
      maxAllowedDelta = Math.min(12, wallElapsedSec * playbackRate + 1.5);
    }

    const acceptedDelta = Math.max(0, Math.min(rawDelta, maxAllowedDelta));
    const prevPlayed = existing?.verifiedPlayedSec || 0;
    const nextPlayed = Number(Math.min(effectiveDuration, prevPlayed + acceptedDelta).toFixed(2));
    const thresholdSec = effectiveDuration * 0.25;
    const unlocked25 = Boolean(existing?.unlocked25 || nextPlayed >= thresholdSec);

    const updatedEntry: VerifiedPlaybackEntry = {
      uid: caller.uid,
      trackId,
      verifiedPlayedSec: nextPlayed,
      durationSec: Number(effectiveDuration.toFixed(2)),
      unlocked25,
      lastBeatWallMs: nowMs,
      activeSessionId: sessionId || existing?.activeSessionId || 'session',
      updatedAtMs: nowMs,
    };

    ledger.set(key, updatedEntry);
    scheduleLedgerFlush();

    res.json({ ok: true, ...toProgressPayload(updatedEntry, trackId) });
  });

  // Authorizes track/video download & verifies 25% genuine playback for gated Premium releases
  app.post('/api/tracks/:trackId/authorize-download', async (req: Request, res: Response) => {
    const trackId = String(req.params.trackId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(trackId)) {
      res.status(400).json({ ok: false, error: 'Invalid track ID.' });
      return;
    }

    const caller = await extractVerifiedCaller(req);
    const trackDoc = await fetchFirestoreDocFields(
      cfg,
      ['tracks', trackId],
      caller?.rawToken
    );

    if (trackDoc && String(trackDoc.status || '') === 'suspended') {
      res.status(403).json({ ok: false, error: 'TRACK_SUSPENDED' });
      return;
    }

    const isPremium = Boolean(
      trackDoc !== null ? trackDoc.isPremium : req.body?.isPremium
    );
    const uploaderId = String(trackDoc?.uploaderId || '');

    if (!isPremium) {
      const dlToken = signDownloadAuthorizationToken({
        trackId,
        uid: caller?.uid || 'guest',
        expMs: Date.now() + 10 * 60 * 1000,
      });
      res.json({ ok: true, authorized: true, dlToken, isPremium: false, percentPlayed: 100 });
      return;
    }

    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required for Premium download.' });
      return;
    }

    const callerRole = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    );
    const isCreatorOrAdmin = Boolean(callerRole || (uploaderId && caller.uid === uploaderId));

    if (!isCreatorOrAdmin) {
      const key = `${caller.uid}::${trackId}`;
      let entry = ledger.get(key);

      if (!entry) {
        const chargeDoc = await fetchFirestoreDocFields(
          cfg,
          ['users', caller.uid, 'streamCharges', trackId],
          caller.rawToken
        );
        if (Number(chargeDoc?.highestMilestonePaid || 0) >= 25) {
          entry = {
            uid: caller.uid,
            trackId,
            verifiedPlayedSec: 30,
            durationSec: 120,
            unlocked25: true,
            lastBeatWallMs: Date.now(),
            activeSessionId: 'firestore_recovery',
            updatedAtMs: Date.now(),
          };
          ledger.set(key, entry);
        }
      }

      const progress = toProgressPayload(entry, trackId);
      if (!progress.unlocked25) {
        res.status(403).json({
          ok: false,
          error: 'PLAYBACK_25_REQUIRED',
          percentPlayed: progress.percentPlayed,
          requiredPercent: 25,
          message: `Listen to or watch at least 25% of this premium release first (${Math.floor(
            progress.percentPlayed
          )}%/25%).`,
        });
        return;
      }
    }

    const dlToken = signDownloadAuthorizationToken({
      trackId,
      uid: caller.uid,
      expMs: Date.now() + 10 * 60 * 1000,
    });

    res.json({
      ok: true,
      authorized: true,
      dlToken,
      isPremium: true,
      percentPlayed: isCreatorOrAdmin
        ? 100
        : toProgressPayload(ledger.get(`${caller.uid}::${trackId}`), trackId).percentPlayed,
    });
  });
}

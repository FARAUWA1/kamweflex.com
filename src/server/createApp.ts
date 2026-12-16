import { execFile as execFileCb } from 'child_process';
import nodeCrypto from 'crypto';
import express from 'express';
import { cert, getApps as getAdminApps, initializeApp as initializeAdminApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { getMessaging as getAdminMessaging } from 'firebase-admin/messaging';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import nodeOs from 'os';
import path from 'path';
import { Readable } from 'node:stream';
import zlib from 'zlib';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { WebSocket, WebSocketServer as WsServerType } from 'ws';
import { sanitizeAndValidateLyricSegments } from '../utils/karaokeSyncValidator.js';
import {
  getWatermarkSettings,
  saveWatermarkSettings,
  resolveImageBuffer,
  applyWatermarkToCover,
  applySmartWatermarkToCover,
  embedID3CoverAndMetadata,
  UPLOADED_LOGO_PATH,
} from './coverStudioService.js';
import { getWritableUploadsDir, IS_SERVERLESS_RUNTIME, resolveBundledFile } from './runtimePaths.js';
import { docRagService } from './docRagService.js';
import type { DocViewerRole } from '../data/kamweflexDocs.js';
import { DocArticleRecord, UserRole } from '../types.js';
import {
  createRequireAuthenticatedUser,
  createRequireStorageAdmin,
  isSafeExternalHttpUrl,
  registerStorageControlRoutes,
  resolveCallerRole,
  verifyFirebaseIdToken,
} from './storageControlRoutes.js';
import { registerPerformanceRoutes } from './performanceRoutes.js';
import { registerLiveSyncRoutes } from './liveSyncRoutes.js';
import {
  fetchFirestoreDocFields,
  registerPlaybackVerificationRoutes,
  verifyDownloadAuthorizationToken,
} from './playbackVerification.js';
import { registerDistributionRoutes } from './distributionRoutes.js';
import { registerRoyaltyRoutes } from './royaltyRoutes.js';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const WS_READY_OPEN = 1;

// Prevent transient socket resets (ECONNRESET / EPIPE) during browser pre-warming from terminating the server
process.on('uncaughtException', (err) => {
  console.error('[Server] Caught uncaught exception:', err?.message || err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Server] Caught unhandled rejection:', reason);
});

const uploadsDir = getWritableUploadsDir();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, getWritableUploadsDir()),
  filename: (_req, file, cb) => {
    const safeBase = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    cb(null, `${Date.now()}_${safeBase}`);
  },
});

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  '.mp3',
  '.wav',
  '.ogg',
  '.m4a',
  '.aac',
  '.flac',
  '.mp4',
  '.webm',
  '.mov',
  '.mkv',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.avif',
]);

const upload = multer({
  storage,
  limits: { fileSize: 150 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    const mime = String(file.mimetype || '').toLowerCase();
    const isSafeMime =
      mime.startsWith('audio/') ||
      mime.startsWith('video/') ||
      (mime.startsWith('image/') && !mime.includes('svg') && !mime.includes('xml'));
    if (isSafeMime && ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Only audio, video, and standard raster images are permitted.'));
    }
  },
});

const apkStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, getWritableUploadsDir()),
  filename: (_req, _file, cb) => cb(null, `kamweflex_${Date.now()}.apk.tmp`),
});

const apkUpload = multer({
  storage: apkStorage,
  limits: { fileSize: 120 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    if (ext === '.apk') {
      cb(null, true);
    } else {
      cb(new Error('Only compiled Android .apk package files are permitted.'));
    }
  },
});

interface AppletPublicFirebaseConfig {
  projectId: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  apiKey: string;
}

const appletFirebaseConfig: AppletPublicFirebaseConfig = (() => {
  try {
    const raw = fs.readFileSync(resolveBundledFile('firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      projectId: String(parsed.projectId || ''),
      firestoreDatabaseId: String(parsed.firestoreDatabaseId || '(default)'),
      storageBucket: String(parsed.storageBucket || ''),
      apiKey: String(parsed.apiKey || ''),
    };
  } catch {
    return { projectId: '', firestoreDatabaseId: '(default)', storageBucket: '', apiKey: '' };
  }
})();

const requireStorageAdmin = createRequireStorageAdmin(appletFirebaseConfig);
const requireAuthenticatedUser = createRequireAuthenticatedUser(appletFirebaseConfig);

interface VaultMediaMeta {
  mediaId: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  chunkCount: number;
}

const vaultHydrationPromises = new Map<
  string,
  Promise<{ binPath: string; meta: VaultMediaMeta } | null>
>();

function inferVaultMimeType(rawMime?: string, fileName?: string): string {
  const cleanMime = String(rawMime || '').trim().toLowerCase();
  if (cleanMime && cleanMime !== 'application/octet-stream' && cleanMime !== 'binary/octet-stream') {
    return cleanMime;
  }
  const cleanName = String(fileName || '').toLowerCase();
  if (cleanName.endsWith('.mp3')) return 'audio/mpeg';
  if (cleanName.endsWith('.m4a')) return 'audio/mp4';
  if (cleanName.endsWith('.aac')) return 'audio/aac';
  if (cleanName.endsWith('.wav')) return 'audio/wav';
  if (cleanName.endsWith('.ogg') || cleanName.endsWith('.oga')) return 'audio/ogg';
  if (cleanName.endsWith('.flac')) return 'audio/flac';
  if (cleanName.endsWith('.mp4') || cleanName.endsWith('.m4v')) return 'video/mp4';
  if (cleanName.endsWith('.webm')) return 'video/webm';
  if (cleanName.endsWith('.mov')) return 'video/quicktime';
  if (cleanName.endsWith('.jpg') || cleanName.endsWith('.jpeg')) return 'image/jpeg';
  if (cleanName.endsWith('.png')) return 'image/png';
  if (cleanName.endsWith('.webp')) return 'image/webp';
  return 'application/octet-stream';
}

async function fetchVaultManifestOnly(mediaId: string): Promise<VaultMediaMeta | null> {
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(mediaId)) {
    return null;
  }
  const metaPath = path.join(uploadsDir, `vault_${mediaId}.meta.json`);
  if (fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as VaultMediaMeta;
      if (meta && meta.sizeBytes > 0) return meta;
    } catch {
      // Fallback to manifest read
    }
  }
  const { projectId, firestoreDatabaseId, apiKey } = appletFirebaseConfig;
  if (!projectId || !apiKey) return null;
  const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/mediaFiles/${encodeURIComponent(
    mediaId
  )}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const manifestResp = await fetch(`${baseDocUrl}?key=${encodeURIComponent(apiKey)}`, {
      signal: controller.signal,
    });
    if (!manifestResp.ok) return null;
    const manifestJson = (await manifestResp.json()) as {
      fields?: Record<string, { stringValue?: string; integerValue?: string }>;
    };
    const fields = manifestJson.fields;
    if (!fields || fields.status?.stringValue !== 'ready') return null;
    const fileName = fields.fileName?.stringValue || `${mediaId}.bin`;
    const mimeType = inferVaultMimeType(fields.mimeType?.stringValue, fileName);
    const chunkCount = Math.max(1, Number(fields.chunkCount?.integerValue || '1'));
    const sizeBytes = Math.max(0, Number(fields.sizeBytes?.integerValue || '0'));
    return {
      mediaId,
      mimeType,
      fileName,
      sizeBytes,
      chunkCount,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reassembles permanent binary media from Cloud Firestore `/mediaFiles/{mediaId}/chunks/*`
 * onto local disk cache on demand whenever a container starts fresh or scales up from zero.
 * Uses only public read endpoints permitted by deployed Firestore security rules (zero service-account secrets).
 */
async function ensureVaultMediaCached(
  mediaId: string
): Promise<{ binPath: string; meta: VaultMediaMeta } | null> {
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(mediaId)) {
    return null;
  }
  const binPath = path.join(uploadsDir, `vault_${mediaId}.bin`);
  const metaPath = path.join(uploadsDir, `vault_${mediaId}.meta.json`);

  if (fs.existsSync(binPath) && fs.existsSync(metaPath)) {
    try {
      const stat = fs.statSync(binPath);
      if (stat.size > 0) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as VaultMediaMeta;
        return { binPath, meta };
      }
    } catch {
      // Re-hydrate if cache metadata was partially written
    }
  }

  const inflight = vaultHydrationPromises.get(mediaId);
  if (inflight) return inflight;

  const task = (async (): Promise<{ binPath: string; meta: VaultMediaMeta } | null> => {
    const { projectId, firestoreDatabaseId, apiKey } = appletFirebaseConfig;
    if (!projectId || !apiKey) return null;

    const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/mediaFiles/${encodeURIComponent(
      mediaId
    )}`;

    const fetchWithTimeout = async (url: string, timeoutMs = 10_000): Promise<Response> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(url, { signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    };

    const manifestResp = await fetchWithTimeout(`${baseDocUrl}?key=${encodeURIComponent(apiKey)}`, 10_000);
    if (!manifestResp.ok) return null;

    const manifestJson = (await manifestResp.json()) as {
      fields?: Record<string, { stringValue?: string; integerValue?: string }>;
    };
    const fields = manifestJson.fields;
    if (!fields || fields.status?.stringValue !== 'ready') {
      return null;
    }

    const fileName = fields.fileName?.stringValue || `${mediaId}.bin`;
    const mimeType = inferVaultMimeType(fields.mimeType?.stringValue, fileName);
    const chunkCount = Math.max(1, Number(fields.chunkCount?.integerValue || '1'));

    const chunkBuffers: Buffer[] = new Array(chunkCount);
    const BATCH_SIZE = 6;
    for (let start = 0; start < chunkCount; start += BATCH_SIZE) {
      const end = Math.min(chunkCount, start + BATCH_SIZE);
      const indices = Array.from({ length: end - start }, (_, idx) => start + idx);
      await Promise.all(
        indices.map(async (chunkIdx) => {
          const chunkUrl = `${baseDocUrl}/chunks/chunk_${chunkIdx}?key=${encodeURIComponent(apiKey)}`;
          let lastChunkErr: unknown = null;
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              const chunkResp = await fetchWithTimeout(chunkUrl, 12_000);
              if (!chunkResp.ok) {
                throw new Error(`Missing vault chunk_${chunkIdx} for ${mediaId} (HTTP ${chunkResp.status})`);
              }
              const chunkJson = (await chunkResp.json()) as {
                fields?: Record<string, { bytesValue?: string }>;
              };
              const b64 = chunkJson.fields?.data?.bytesValue;
              if (typeof b64 !== 'string') {
                throw new Error(`Invalid bytesValue in chunk_${chunkIdx} for ${mediaId}`);
              }
              chunkBuffers[chunkIdx] = Buffer.from(b64, 'base64');
              lastChunkErr = null;
              break;
            } catch (err) {
              lastChunkErr = err;
              if (attempt === 0) {
                await new Promise((r) => setTimeout(r, 350));
              }
            }
          }
          if (lastChunkErr) {
            throw lastChunkErr;
          }
        })
      );
    }

    const combined = Buffer.concat(chunkBuffers);
    const tmpBin = `${binPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpBin, combined);
    fs.renameSync(tmpBin, binPath);

    const meta: VaultMediaMeta = {
      mediaId,
      mimeType,
      fileName,
      sizeBytes: combined.length,
      chunkCount,
    };
    const tmpMeta = `${metaPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpMeta, JSON.stringify(meta));
    fs.renameSync(tmpMeta, metaPath);

    return { binPath, meta };
  })()
    .catch((err) => {
      console.error(`Vault hydration warning (${mediaId}):`, err);
      return null;
    })
    .finally(() => {
      vaultHydrationPromises.delete(mediaId);
    });

  vaultHydrationPromises.set(mediaId, task);
  return task;
}

/**
 * Generates a rich, playable 24-second stereo WAV groove buffer tailored by track seed
 * so built-in showcase songs stream and download as real high-clarity audio with full scrubbing.
 */
const audioBufferCache = new Map<string, Buffer>();

function getSynthesizedTrackBuffer(seedKey: string): Buffer {
  const cached = audioBufferCache.get(seedKey);
  if (cached) return cached;

  const sampleRate = 22050;
  const durationSeconds = 24;
  const numSamples = sampleRate * durationSeconds;
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numSamples * numChannels * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  // WAV RIFF Header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * bytesPerSample, 28);
  buffer.writeUInt16LE(numChannels * bytesPerSample, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  let hash = 0;
  for (let i = 0; i < seedKey.length; i++) {
    hash = (hash * 31 + seedKey.charCodeAt(i)) >>> 0;
  }

  const bpmList = [108, 113, 116, 102, 112, 96, 118, 122];
  const bpm = bpmList[hash % bpmList.length];
  const beatDur = 60 / bpm;

  // Pentatonic / Afro-fusion scales
  const scales = [
    [220, 261.63, 293.66, 329.63, 392.0, 440.0],
    [196, 233.08, 261.63, 293.66, 349.23, 392.0],
    [246.94, 293.66, 329.63, 369.99, 440.0, 493.88],
    [174.61, 220.0, 261.63, 293.66, 349.23, 440.0],
  ];
  const scale = scales[hash % scales.length];

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatPos = t / beatDur;
    const step16 = Math.floor(beatPos * 4) % 16;
    const stepPhase = (beatPos * 4) % 1;

    // Afro / Amapiano Log-Drum Kick
    const isKickStep = step16 === 0 || step16 === 3 || step16 === 6 || step16 === 10 || step16 === 12;
    let kick = 0;
    if (isKickStep) {
      const env = Math.exp(-stepPhase * 9.5);
      const freq = 58 + 90 * Math.exp(-stepPhase * 22);
      kick = Math.sin(2 * Math.PI * freq * (stepPhase * (beatDur / 4))) * env * 0.55;
    }

    // Syncopated Shaker / Rim
    const isRim = step16 === 2 || step16 === 7 || step16 === 11 || step16 === 14;
    const noise = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 2 - 1;
    const shakerEnv = Math.exp(-stepPhase * 18);
    const perc = (isRim ? Math.sin(2 * Math.PI * 820 * t) * Math.exp(-stepPhase * 26) * 0.22 : 0) + noise * shakerEnv * 0.06;

    // Warm Melody / Flute / Keys Riff
    const noteIdx = (step16 + (hash % 5)) % scale.length;
    const leadFreq = scale[noteIdx];
    const leadEnv = Math.exp(-stepPhase * 3.8);
    const lead =
      (Math.sin(2 * Math.PI * leadFreq * t) * 0.65 +
        Math.sin(2 * Math.PI * leadFreq * 2 * t) * 0.22) *
      leadEnv *
      0.24;

    // Sub-bass warm pad
    const bassFreq = scale[Math.floor(beatPos / 4) % 3] / 2;
    const pad = Math.sin(2 * Math.PI * bassFreq * t) * 0.2;

    const stereoSpread = Math.sin(2 * Math.PI * 0.35 * t) * 0.08;
    const left = Math.max(-0.95, Math.min(0.95, kick + perc + lead * (1 + stereoSpread) + pad));
    const right = Math.max(-0.95, Math.min(0.95, kick + perc + lead * (1 - stereoSpread) + pad));

    buffer.writeInt16LE(Math.floor(left * 32767), offset);
    buffer.writeInt16LE(Math.floor(right * 32767), offset + 2);
    offset += 4;
  }

  audioBufferCache.set(seedKey, buffer);
  return buffer;
}

interface ClientMeta {
  ws: WebSocket;
  clientId: string;
  visitorId?: string;
  userId?: string;
  userName?: string;
  avatarUrl?: string;
  role?: string;
  activePage?: string;
  listeningTrackId?: string | null;
  listeningTrackTitle?: string | null;
  listeningArtistName?: string | null;
  connectedAtMs?: number;
}

// Anti-spam stream cooldown map: `${listenerKey}:${trackId}` -> lastCreditedAtMs
const streamCreditCooldown = new Map<string, number>();

export interface CreateServerOptions {
  serverless?: boolean;
  attachDevVite?: (app: express.Express, server: http.Server) => Promise<void>;
}

export async function createServerApp(options: CreateServerOptions = {}) {
  const serverless = Boolean(options.serverless ?? IS_SERVERLESS_RUNTIME);
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const server = serverless ? null : http.createServer(app);
  let wss: WsServerType | null = null;
  if (!serverless) {
    const wsMod = await import('ws');
    wss = new wsMod.WebSocketServer({ noServer: true });
  }

  if (server && wss) {
    wss.on('error', (err) => {
      console.warn('[WS Server] Socket warning:', err?.message || err);
    });

    server.on('error', (err: NodeJS.ErrnoException) => {
      console.error('[HTTP Server] Error:', err?.message || err);
      if (err?.code === 'EADDRINUSE' || err?.code === 'EACCES') {
        process.exit(1);
      }
    });

    // Route ONLY /ws upgrades to our WebSocketServer so Vite HMR upgrades never get aborted with HTTP 400
    server.on('upgrade', (req, socket, head) => {
      socket.on('error', () => {});
      const pathname = (req.url || '').split('?')[0];
      if (pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    });
  }

  // CORS & OPTIONS preflight support for Kamweflex Firebase Hosting, custom domains, AI Studio, and local dev
  const isAllowedOrigin = (originHeader: string): boolean => {
    if (!originHeader) return false;
    try {
      const parsed = new URL(originHeader);
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'kamweflex-bf4ae.web.app' ||
        host === 'kamweflex-bf4ae.firebaseapp.com' ||
        host === 'kamweflex.com' ||
        host.endsWith('.kamweflex.com') ||
        host.endsWith('.run.app') ||
        host.endsWith('.ai.studio') ||
        host.endsWith('.aistudio.google.com') ||
        host === 'localhost' ||
        host === '127.0.0.1'
      ) {
        return true;
      }
      const envUrls = [
        process.env.APP_URL,
        process.env.FIREBASE_HOSTING_URL,
        process.env.SITE_URL,
        'https://kamweflex-bf4ae.web.app',
      ].filter(Boolean) as string[];
      return envUrls.some((u) => {
        try {
          return new URL(u).hostname.toLowerCase() === host;
        } catch {
          return false;
        }
      });
    } catch {
      return false;
    }
  };

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Permissions-Policy', 'geolocation=(), payment=(self)');

    const reqOrigin = String(req.headers.origin || '').trim();
    if (reqOrigin && isAllowedOrigin(reqOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, Range'
      );
      res.setHeader(
        'Access-Control-Expose-Headers',
        'Content-Range, Accept-Ranges, Content-Length, X-Kamweflex-Media-Vault'
      );
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Safe built-in zlib gzip/brotli compression for API JSON payloads (> 1 KB) on full Node servers
  app.use((req, res, next) => {
    if (serverless || IS_SERVERLESS_RUNTIME) {
      next();
      return;
    }
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    const useBr = acceptEnc.includes('br');
    const useGzip = !useBr && acceptEnc.includes('gzip');
    if ((!useBr && !useGzip) || req.method === 'HEAD') {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.headersSent || res.getHeader('Content-Encoding')) {
        return origJson(body);
      }
      try {
        const serialized = JSON.stringify(body);
        if (!serialized || serialized.length < 1024) {
          return origJson(body);
        }
        const buf = Buffer.from(serialized, 'utf8');
        const compressed = useBr
          ? zlib.brotliCompressSync(buf, {
              params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
            })
          : zlib.gzipSync(buf, { level: 6 });
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', useBr ? 'br' : 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(compressed.length));
        return res.send(compressed);
      } catch {
        return origJson(body);
      }
    }) as typeof res.json;
    next();
  });

  // Lightweight per-IP sliding-window rate limiter for sensitive API endpoints
  const ipRateBuckets = new Map<string, number[]>();
  function enforceRateLimit(maxPerMinute: number, bucketPrefix: string): express.RequestHandler {
    return (req, res, next) => {
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
        .split(',')[0]
        .trim();
      const key = `${bucketPrefix}:${ip}`;
      const now = Date.now();
      const windowStart = now - 60_000;
      const recent = (ipRateBuckets.get(key) || []).filter((ts) => ts > windowStart);
      if (recent.length >= maxPerMinute) {
        res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
        return;
      }
      recent.push(now);
      ipRateBuckets.set(key, recent);
      next();
    };
  }

  app.use('/api/ai', enforceRateLimit(45, 'ai'));
  app.use('/api/lyrics/ai-sync', enforceRateLimit(60, 'lyrics_ai_sync'));
  app.use('/api/admin/karaoke', enforceRateLimit(60, 'admin_karaoke'));
  app.use('/api/upload', enforceRateLimit(20, 'upload'));
  app.use('/api/paystack', enforceRateLimit(30, 'paystack'));

  app.use(
    express.json({
      limit: '15mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  // Block direct static access to internal server analytics, vault cache, or hidden files inside /uploads
  app.use('/uploads', (req, res, next) => {
    const requestedName = path.basename(decodeURIComponent(req.path || ''));
    if (
      !requestedName ||
      requestedName.startsWith('.') ||
      requestedName.startsWith('vault_') ||
      requestedName === 'visitor_analytics.json' ||
      requestedName === 'karaoke_ai_telemetry.json' ||
      requestedName.endsWith('.tmp') ||
      requestedName.endsWith('.meta.json')
    ) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; media-src 'self'; img-src 'self'; sandbox"
    );
    next();
  });

  app.use('/uploads', express.static(uploadsDir, { acceptRanges: true, dotfiles: 'deny' }));
  // Explicit 404 for missing legacy /uploads/* files so SPA fallback NEVER returns index.html (text/html)
  app.use('/uploads', (_req, res) => {
    res.status(404).json({
      error:
        'Legacy local upload file is no longer cached on this container instance. Re-save media via Repair Media in Dashboard.',
    });
  });

  const clients = new Map<WebSocket, ClientMeta>();
  const uploadedServerFiles = new Map<
    string,
    {
      id: string;
      filename: string;
      originalName: string;
      url: string;
      mimeType: string;
      size: number;
      sizeBytes: number;
      uploadedAt: string;
    }
  >();

  // Scan existing uploads directory on boot (ignoring internal vault cache, analytics & tmp files)
  try {
    if (fs.existsSync(uploadsDir)) {
      for (const fname of fs.readdirSync(uploadsDir)) {
        if (
          fname.startsWith('vault_') ||
          fname === 'visitor_analytics.json' ||
          fname.endsWith('.tmp') ||
          fname.endsWith('.meta.json')
        ) {
          continue;
        }
        const stat = fs.statSync(path.join(uploadsDir, fname));
        if (stat.isFile()) {
          const lower = fname.toLowerCase();
          const guessedMime =
            lower.endsWith('.mp4') || lower.endsWith('.mov') || lower.endsWith('.m4v')
              ? 'video/mp4'
              : lower.endsWith('.webm')
              ? 'video/webm'
              : lower.endsWith('.mp3') || lower.endsWith('.wav') || lower.endsWith('.m4a')
              ? 'audio/mpeg'
              : 'image/jpeg';
          uploadedServerFiles.set(fname, {
            id: fname,
            filename: fname,
            originalName: fname,
            url: `/uploads/${fname}`,
            mimeType: guessedMime,
            size: stat.size,
            sizeBytes: stat.size,
            uploadedAt: stat.mtime.toISOString(),
          });
        }
      }
    }
  } catch (scanErr) {
    console.warn('[Server] Non-fatal uploads scan notice:', scanErr);
  }

  // Persistent Website Visitor Analytics (Online right now + Day / Week / Month / Year)
  const visitorAnalyticsPath = path.join(uploadsDir, 'visitor_analytics.json');
  interface VisitorEventRecord {
    vid: string;
    day: string;
    ts: number;
  }
  const visitorEvents: VisitorEventRecord[] = (() => {
    try {
      if (!fs.existsSync(visitorAnalyticsPath)) return [];
      const raw = JSON.parse(fs.readFileSync(visitorAnalyticsPath, 'utf8'));
      const list = Array.isArray(raw?.events) ? raw.events : [];
      const cutoff = Date.now() - 370 * 86_400_000;
      return list.filter(
        (item: any) =>
          item &&
          typeof item.vid === 'string' &&
          typeof item.day === 'string' &&
          typeof item.ts === 'number' &&
          item.ts >= cutoff
      );
    } catch {
      return [];
    }
  })();

  const visitorDayIndex = new Map<string, VisitorEventRecord>();
  for (const ev of visitorEvents) {
    visitorDayIndex.set(`${ev.vid}::${ev.day}`, ev);
  }

  let visitorSaveTimer: ReturnType<typeof setTimeout> | null = null;
  function scheduleVisitorAnalyticsSave() {
    if (visitorSaveTimer) return;
    visitorSaveTimer = setTimeout(() => {
      visitorSaveTimer = null;
      try {
        const cutoff = Date.now() - 370 * 86_400_000;
        const pruned = Array.from(visitorDayIndex.values()).filter((e) => e.ts >= cutoff);
        const tmpPath = `${visitorAnalyticsPath}.tmp`;
        fs.writeFileSync(tmpPath, JSON.stringify({ events: pruned }), 'utf8');
        fs.renameSync(tmpPath, visitorAnalyticsPath);
      } catch (err) {
        console.warn('[Analytics] Could not persist visitor_analytics.json:', err);
      }
    }, 1200);
  }

  function recordVisitorActivity(rawVisitorId: string) {
    const cleanVid = String(rawVisitorId || '')
      .trim()
      .replace(/[^a-zA-Z0-9_.:-]/g, '_')
      .slice(0, 120);
    if (!cleanVid) return;
    const now = Date.now();
    const dayKey = new Date(now).toISOString().slice(0, 10);
    const mapKey = `${cleanVid}::${dayKey}`;
    const existing = visitorDayIndex.get(mapKey);
    if (existing) {
      existing.ts = now;
    } else {
      visitorDayIndex.set(mapKey, { vid: cleanVid, day: dayKey, ts: now });
    }
    scheduleVisitorAnalyticsSave();
  }

  function computeVisitorWindowCounts(onlineFloor: number) {
    const now = Date.now();
    const dayCutoff = now - 24 * 60 * 60 * 1000;
    const weekCutoff = now - 7 * 24 * 60 * 60 * 1000;
    const monthCutoff = now - 30 * 24 * 60 * 60 * 1000;
    const yearCutoff = now - 365 * 24 * 60 * 60 * 1000;

    const daySet = new Set<string>();
    const weekSet = new Set<string>();
    const monthSet = new Set<string>();
    const yearSet = new Set<string>();

    for (const ev of visitorDayIndex.values()) {
      if (ev.ts >= yearCutoff) {
        yearSet.add(ev.vid);
        if (ev.ts >= monthCutoff) {
          monthSet.add(ev.vid);
          if (ev.ts >= weekCutoff) {
            weekSet.add(ev.vid);
            if (ev.ts >= dayCutoff) {
              daySet.add(ev.vid);
            }
          }
        }
      }
    }

    const visitorsDay = Math.max(onlineFloor, daySet.size);
    const visitorsWeek = Math.max(visitorsDay, weekSet.size);
    const visitorsMonth = Math.max(visitorsWeek, monthSet.size);
    const visitorsYear = Math.max(visitorsMonth, yearSet.size);

    return {
      visitorsDay,
      visitorsWeek,
      visitorsMonth,
      visitorsYear,
    };
  }

  function broadcast(type: string, payload: unknown, excludeWs?: WebSocket) {
    const message = JSON.stringify({ type, payload });
    for (const [clientWs] of clients) {
      if (clientWs !== excludeWs && clientWs.readyState === WS_READY_OPEN) {
        clientWs.send(message);
      }
    }
  }

  function sendToClientId(targetClientId: string, type: string, payload: unknown): boolean {
    if (!targetClientId) return false;
    const message = JSON.stringify({ type, payload });
    for (const [clientWs, meta] of clients) {
      if (meta.clientId === targetClientId && clientWs.readyState === WS_READY_OPEN) {
        clientWs.send(message);
        return true;
      }
    }
    return false;
  }

  function sendToClientOrUser(
    targetClientId: string,
    targetUserId: string,
    type: string,
    payload: unknown,
    excludeWs?: WebSocket
  ): boolean {
    if (targetClientId && sendToClientId(targetClientId, type, payload)) {
      return true;
    }
    if (!targetUserId) return false;
    const message = JSON.stringify({ type, payload });
    let delivered = false;
    for (const [clientWs, clientMeta] of clients) {
      if (
        clientWs !== excludeWs &&
        clientWs.readyState === WS_READY_OPEN &&
        clientMeta.userId === targetUserId
      ) {
        clientWs.send(message);
        delivered = true;
      }
    }
    return delivered;
  }

  const liveSyncRoutes = registerLiveSyncRoutes(app, appletFirebaseConfig, {
    clients,
    broadcast,
    sendToClientId,
    sendToClientOrUser,
  });

  interface HttpPresenceSession {
    clientId: string;
    visitorId: string;
    userId: string;
    userName: string;
    avatarUrl?: string;
    role: string;
    activePage?: string;
    inCall: boolean;
    callMode?: string;
    listeningTrackTitle?: string;
    listeningArtistName?: string;
    connectedAtMs: number;
    lastSeenMs: number;
  }

  interface QueuedOnlineCommand {
    id: string;
    actionType: 'notify' | 'mute_call' | 'force_disconnect';
    title: string;
    message: string;
    byName: string;
    createdAtMs: number;
  }

  const HTTP_SESSION_TTL_MS = 180_000;
  const activeHttpSessions = new Map<string, HttpPresenceSession>();
  const pendingHttpCommands = new Map<string, QueuedOnlineCommand[]>();

  function pruneExpiredHttpSessions() {
    const cutoff = Date.now() - HTTP_SESSION_TTL_MS;
    for (const [sid, s] of activeHttpSessions) {
      if (s.lastSeenMs < cutoff) {
        activeHttpSessions.delete(sid);
        pendingHttpCommands.delete(sid);
      }
    }
  }

  function computePresenceSummary() {
    pruneExpiredHttpSessions();
    const byArtist: Record<string, number> = {};
    let activeListeners = 0;
    const onlineUniqueVisitors = new Set<string>();
    const countedSessionKeys = new Set<string>();

    for (const [clientWs, meta] of clients) {
      if (clientWs.readyState !== WS_READY_OPEN) continue;
      const vKey = meta.visitorId || meta.userId || meta.clientId;
      onlineUniqueVisitors.add(vKey);
      countedSessionKeys.add(meta.clientId);
      if (meta.listeningArtistName) {
        activeListeners += 1;
        byArtist[meta.listeningArtistName] = (byArtist[meta.listeningArtistName] || 0) + 1;
      }
    }

    for (const session of activeHttpSessions.values()) {
      if (countedSessionKeys.has(session.clientId)) continue;
      const vKey =
        session.userId && session.userId !== 'guest'
          ? `uid:${session.userId}`
          : session.visitorId || session.clientId;
      const wasAlreadyCounted = onlineUniqueVisitors.has(vKey);
      onlineUniqueVisitors.add(vKey);
      if (!wasAlreadyCounted) {
        if (session.listeningArtistName) {
          activeListeners += 1;
          byArtist[session.listeningArtistName] =
            (byArtist[session.listeningArtistName] || 0) + 1;
        }
      }
    }

    const connectedClients = onlineUniqueVisitors.size || clients.size || activeHttpSessions.size;
    const windowCounts = computeVisitorWindowCounts(connectedClients);

    return {
      connectedClients,
      activeListeners,
      syncParticipants: 0,
      byArtist,
      ...windowCounts,
    };
  }

  function getOnlineUsersRoster() {
    pruneExpiredHttpSessions();
    const deduped = new Map<
      string,
      {
        clientId: string;
        visitorId: string;
        userId: string;
        userName: string;
        avatarUrl?: string;
        role: string;
        activePage?: string;
        inCall: boolean;
        listeningTrackTitle?: string;
        listeningArtistName?: string;
        connectedAtMs: number;
      }
    >();

    for (const [clientWs, meta] of clients) {
      if (clientWs.readyState !== WS_READY_OPEN) continue;
      const isRegistered = Boolean(meta.userId && !meta.userId.startsWith('c_'));
      const key = isRegistered
        ? `uid:${meta.userId}`
        : `guest:${meta.visitorId || meta.clientId}`;
      const entry = {
        clientId: meta.clientId,
        visitorId: meta.visitorId || meta.clientId,
        userId: meta.userId || meta.clientId,
        userName: meta.userName || 'Guest Listener',
        ...(meta.avatarUrl ? { avatarUrl: meta.avatarUrl } : {}),
        role: isRegistered ? meta.role || 'listener' : 'guest',
        activePage: meta.activePage || 'home',
        inCall: false,
        ...(meta.listeningTrackTitle ? { listeningTrackTitle: meta.listeningTrackTitle } : {}),
        ...(meta.listeningArtistName ? { listeningArtistName: meta.listeningArtistName } : {}),
        connectedAtMs: meta.connectedAtMs || Date.now(),
      };

      const prev = deduped.get(key);
      if (!prev) {
        deduped.set(key, entry);
      } else {
        deduped.set(key, {
          ...prev,
          ...entry,
          avatarUrl: entry.avatarUrl || prev.avatarUrl,
          inCall: prev.inCall || entry.inCall,
          listeningTrackTitle: entry.listeningTrackTitle || prev.listeningTrackTitle,
          listeningArtistName: entry.listeningArtistName || prev.listeningArtistName,
          connectedAtMs: Math.min(prev.connectedAtMs, entry.connectedAtMs),
        });
      }
    }

    for (const session of activeHttpSessions.values()) {
      const isRegistered = Boolean(
        session.userId && session.userId !== 'guest' && !session.userId.startsWith('c_')
      );
      const key = isRegistered
        ? `uid:${session.userId}`
        : `guest:${session.visitorId || session.clientId}`;
      const entry = {
        clientId: session.clientId,
        visitorId: session.visitorId || session.clientId,
        userId: session.userId || 'guest',
        userName: session.userName || 'Guest Listener',
        ...(session.avatarUrl ? { avatarUrl: session.avatarUrl } : {}),
        role: isRegistered ? session.role || 'listener' : 'guest',
        activePage: session.activePage || 'home',
        inCall: Boolean(session.inCall),
        ...(session.listeningTrackTitle
          ? { listeningTrackTitle: session.listeningTrackTitle }
          : {}),
        ...(session.listeningArtistName
          ? { listeningArtistName: session.listeningArtistName }
          : {}),
        connectedAtMs: session.connectedAtMs || Date.now(),
      };

      const prev = deduped.get(key);
      if (!prev) {
        deduped.set(key, entry);
      } else {
        deduped.set(key, {
          ...prev,
          ...entry,
          avatarUrl: entry.avatarUrl || prev.avatarUrl,
          inCall: prev.inCall || entry.inCall,
          listeningTrackTitle: entry.listeningTrackTitle || prev.listeningTrackTitle,
          listeningArtistName: entry.listeningArtistName || prev.listeningArtistName,
          connectedAtMs: Math.min(prev.connectedAtMs, entry.connectedAtMs),
        });
      }
    }

    return Array.from(deduped.values()).sort((a, b) => {
      const aReg = a.role !== 'guest' ? 0 : 1;
      const bReg = b.role !== 'guest' ? 0 : 1;
      if (aReg !== bReg) return aReg - bReg;
      return b.connectedAtMs - a.connectedAtMs;
    });
  }

  function broadcastOnlineUsersRoster() {
    broadcast('presence:online-users', { onlineUsers: getOnlineUsersRoster() });
  }

  if (wss) {
  wss.on('connection', (ws) => {
    ws.on('error', () => {
      // Ignore abrupt client disconnects / ECONNRESET during pre-warming or tab close
    });

    const clientId = `c_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    clients.set(ws, {
      ws,
      clientId,
      activePage: 'home',
      connectedAtMs: Date.now(),
    });

    try {
      if (ws.readyState === WS_READY_OPEN) {
        ws.send(
          JSON.stringify({
            type: 'init',
            payload: {
              clientId,
              serverNowMs: Date.now(),
              presence: computePresenceSummary(),
              onlineUsers: getOnlineUsersRoster(),
              liveBroadcasts: liveSyncRoutes.getActiveBroadcastsSnapshot(),
              gifts: liveSyncRoutes.getGiftCatalogList(),
            },
          })
        );
      }
    } catch {
      // Ignore send errors on closing sockets
    }
    broadcast('presence:updated', computePresenceSummary());
    broadcastOnlineUsersRoster();

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        const meta = clients.get(ws);
        if (!meta) return;

        switch (msg.type) {
          case 'presence:identify': {
            if (msg.payload?.visitorId) {
              meta.visitorId = String(msg.payload.visitorId).slice(0, 120);
            }
            meta.userId = msg.payload?.userId;
            meta.userName = msg.payload?.userName;
            if (typeof msg.payload?.avatarUrl === 'string') {
              meta.avatarUrl = msg.payload.avatarUrl.slice(0, 4800);
            }
            meta.role = msg.payload?.role;
            if (typeof msg.payload?.activePage === 'string') {
              meta.activePage = msg.payload.activePage.slice(0, 64);
            }
            meta.listeningTrackId = msg.payload?.listeningTrackId ?? meta.listeningTrackId;
            meta.listeningTrackTitle = msg.payload?.listeningTrackTitle ?? meta.listeningTrackTitle;
            meta.listeningArtistName = msg.payload?.listeningArtistName ?? meta.listeningArtistName;
            recordVisitorActivity(meta.visitorId || meta.userId || meta.clientId);
            broadcast('presence:updated', computePresenceSummary());
            broadcastOnlineUsersRoster();
            break;
          }
          case 'presence:listening': {
            meta.listeningTrackId = msg.payload?.trackId || null;
            meta.listeningTrackTitle = msg.payload?.trackTitle || null;
            meta.listeningArtistName = msg.payload?.artistName || null;
            broadcast('presence:updated', computePresenceSummary());
            broadcastOnlineUsersRoster();
            break;
          }
          case 'sync:private-chat': {
            const targetRoomId = String(msg.payload?.roomId || 'global').slice(0, 100);
            const toClientId = String(msg.payload?.toClientId || '');
            const toUserId = String(msg.payload?.toUserId || '');
            const voiceNoteUrl = msg.payload?.voiceNoteUrl
              ? String(msg.payload.voiceNoteUrl).trim().slice(0, 600000)
              : undefined;
            const voiceNoteDurationSec = Number(msg.payload?.voiceNoteDurationSec || 0) || undefined;
            const giftCoins = Number(msg.payload?.giftCoins || 0) || undefined;
            const rawBody = String(msg.payload?.body || '').trim().slice(0, 900);
            const body =
              rawBody ||
              (voiceNoteUrl ? '🎤 Voice Note' : giftCoins ? `🪙 Gifted ${giftCoins} KM Coins` : '');
            if (!body || (!toClientId && !toUserId)) break;

            const privMsg = {
              id: `pchat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              roomId: targetRoomId,
              fromClientId: meta.clientId,
              fromUserId: String(msg.payload?.fromUserId || meta.userId || meta.clientId),
              fromUserName: String(msg.payload?.fromUserName || meta.userName || 'Listener').slice(0, 90),
              toClientId,
              toUserId,
              toUserName: String(msg.payload?.toUserName || 'Listener').slice(0, 90),
              body,
              ...(voiceNoteUrl ? { voiceNoteUrl } : {}),
              ...(voiceNoteDurationSec ? { voiceNoteDurationSec } : {}),
              ...(giftCoins ? { giftCoins } : {}),
              createdAtMs: Date.now(),
            };

            const wire = JSON.stringify({ type: 'sync:private-chat', payload: privMsg });
            const deliveredSockets = new Set<WebSocket>();
            for (const [clientWs, clientMeta] of clients) {
              if (
                clientWs.readyState === WS_READY_OPEN &&
                ((toClientId && clientMeta.clientId === toClientId) ||
                  (toUserId && clientMeta.userId === toUserId))
              ) {
                clientWs.send(wire);
                deliveredSockets.add(clientWs);
              }
            }
            if (!deliveredSockets.has(ws) && ws.readyState === WS_READY_OPEN) {
              ws.send(wire);
            }
            break;
          }
          case 'sync:private-call-invite':
          case 'sync:private-call-accept':
          case 'sync:private-call-decline':
          case 'sync:private-call-end':
          case 'sync:private-webrtc-signal': {
            const targetRoomId = String(msg.payload?.roomId || 'global').slice(0, 100);
            const targetClientId = String(msg.payload?.targetClientId || '');
            const targetUserId = String(msg.payload?.targetUserId || '');
            const outbound = {
              ...msg.payload,
              roomId: targetRoomId,
              fromClientId: meta.clientId,
              fromUserId: String(msg.payload?.fromUserId || meta.userId || meta.clientId),
              fromUserName: String(msg.payload?.fromUserName || meta.userName || 'Listener').slice(0, 90),
            };
            sendToClientOrUser(targetClientId, targetUserId, msg.type, outbound, ws);
            break;
          }
          case 'admin:online-action': {
            if (meta.role !== 'admin') break;
            const actionType = String(msg.payload?.actionType || '').trim();
            const targetUserIds: string[] = Array.isArray(msg.payload?.targetUserIds)
              ? msg.payload.targetUserIds.map((u: unknown) => String(u || '').trim()).filter(Boolean)
              : [];
            const targetClientIds: string[] = Array.isArray(msg.payload?.targetClientIds)
              ? msg.payload.targetClientIds.map((c: unknown) => String(c || '').trim()).filter(Boolean)
              : [];
            const title = String(msg.payload?.title || 'Kamweflex Admin Notice').trim().slice(0, 160);
            const message = String(msg.payload?.message || '').trim().slice(0, 800);
            const adminName = String(msg.payload?.byName || meta.userName || 'Kamweflex Admin').slice(0, 100);

            for (const [clientWs, clientMeta] of clients) {
              if (clientWs.readyState !== WS_READY_OPEN) continue;
              const matchesUser = Boolean(clientMeta.userId && targetUserIds.includes(clientMeta.userId));
              const matchesClient = Boolean(targetClientIds.includes(clientMeta.clientId));
              if (!matchesUser && !matchesClient) continue;

              clientWs.send(
                JSON.stringify({
                  type: 'admin:action-received',
                  payload: {
                    actionType,
                    title,
                    message:
                      message ||
                      (actionType === 'mute_call'
                        ? `Your microphone was muted by ${adminName}.`
                        : actionType === 'force_disconnect'
                        ? `Your session was disconnected by ${adminName}.`
                        : title),
                    byName: adminName,
                    createdAtMs: Date.now(),
                  },
                })
              );
            }

            broadcast('presence:updated', computePresenceSummary());
            broadcastOnlineUsersRoster();
            break;
          }
          case 'platform:event': {
            // Relay real-time platform sync events (theme updates, master controls, alerts, chat, moderation)
            broadcast('platform:event', msg.payload, ws);
            break;
          }
          default: {
            if (typeof msg.type === 'string' && msg.type.startsWith('live:broadcast-')) {
              liveSyncRoutes.handleLiveBroadcastWsMessage(
                ws,
                meta,
                msg.type,
                (msg.payload || {}) as Record<string, unknown>
              );
            }
            break;
          }
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', () => {
      const closingMeta = clients.get(ws);
      if (closingMeta) {
        liveSyncRoutes.handleLiveBroadcastWsDisconnect(closingMeta);
      }
      clients.delete(ws);
      broadcast('presence:updated', computePresenceSummary());
      broadcastOnlineUsersRoster();
    });
  });
  }

  app.get('/api/admin/online-users', requireStorageAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      ok: true,
      onlineUsers: getOnlineUsersRoster(),
      presence: computePresenceSummary(),
    });
  });

  app.post('/api/admin/online-action', requireStorageAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body || {};
    const targetClientIds = Array.isArray(body.targetClientIds)
      ? body.targetClientIds.map((id: unknown) => String(id || '').trim()).filter(Boolean)
      : [];
    const targetUserIds = Array.isArray(body.targetUserIds)
      ? body.targetUserIds.map((id: unknown) => String(id || '').trim()).filter(Boolean)
      : [];
    const rawAction = String(body.actionType || 'notify');
    const actionType: QueuedOnlineCommand['actionType'] =
      rawAction === 'mute_call' || rawAction === 'force_disconnect'
        ? rawAction
        : 'notify';
    const cmd: QueuedOnlineCommand = {
      id: `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      actionType,
      title: String(body.title || 'Kamweflex Admin Notice').slice(0, 140),
      message: String(body.message || 'Official action from Kamweflex Admin.').slice(0, 500),
      byName: String(body.byName || 'Admin').slice(0, 80),
      createdAtMs: Date.now(),
    };

    const clientSet = new Set(targetClientIds);
    const userSet = new Set(targetUserIds);
    let queuedCount = 0;

    for (const [sid, session] of activeHttpSessions) {
      if (
        clientSet.has(sid) ||
        clientSet.has(session.visitorId) ||
        (session.userId && session.userId !== 'guest' && userSet.has(session.userId))
      ) {
        const queue = pendingHttpCommands.get(sid) || [];
        queue.push(cmd);
        pendingHttpCommands.set(sid, queue.slice(-10));
        queuedCount += 1;
        if (actionType === 'force_disconnect') {
          activeHttpSessions.delete(sid);
        }
      }
    }

    res.json({ ok: true, queuedCount });
  });

  // Server-Side Karaoke Synchronized Lyrics Timestamp Validator (with automatic minor timing correction)
  app.post('/api/lyrics/validate', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body || {};
    const rawLines = Array.isArray(body.syncedLyrics)
      ? body.syncedLyrics
      : Array.isArray(body.lines)
      ? body.lines
      : [];
    const durationMs =
      Number(body.durationMs || 0) > 0
        ? Math.round(Number(body.durationMs))
        : Math.max(0, Math.round(Number(body.durationSec || 0) * 1000));
    const warnings: string[] = [];
    const errors: string[] = [];

    if (rawLines.length === 0) {
      errors.push('Please add at least one lyric line before submitting for review.');
      res.json({
        valid: false,
        errors,
        warnings,
        sanitizedLines: [],
        correctedLineCount: 0,
        checkedLines: 0,
      });
      return;
    }
    if (rawLines.length > 400) {
      errors.push('Lyrics exceed maximum allowed length of 400 lines.');
    }

    const normalizedInput = rawLines
      .slice(0, 400)
      .map((rawLine: Record<string, unknown>, idx: number) => ({
        id: String(rawLine?.id || `ln_${idx + 1}`),
        text: String(rawLine?.text ?? ''),
        startMs:
          typeof rawLine?.startMs === 'number' && Number.isFinite(rawLine.startMs)
            ? Math.round(rawLine.startMs)
            : null,
        endMs:
          typeof rawLine?.endMs === 'number' && Number.isFinite(rawLine.endMs)
            ? Math.round(rawLine.endMs)
            : null,
        ...(rawLine?.confidence === 'high' ||
        rawLine?.confidence === 'medium' ||
        rawLine?.confidence === 'low'
          ? { confidence: rawLine.confidence as 'high' | 'medium' | 'low' }
          : {}),
        ...(typeof rawLine?.confidenceScore === 'number' && Number.isFinite(rawLine.confidenceScore)
          ? { confidenceScore: rawLine.confidenceScore }
          : {}),
        ...(typeof rawLine?.confidenceNote === 'string'
          ? { confidenceNote: rawLine.confidenceNote }
          : {}),
        ...(rawLine?.manuallyEdited ? { manuallyEdited: true } : {}),
        ...(Array.isArray(rawLine?.words)
          ? {
              words: (rawLine.words as Array<Record<string, unknown>>).map((w) => ({
                word: String(w?.word ?? ''),
                startMs: Number.isFinite(Number(w?.startMs)) ? Math.round(Number(w?.startMs)) : 0,
                ...(typeof w?.endMs === 'number' && Number.isFinite(w.endMs)
                  ? { endMs: Math.round(w.endMs) }
                  : {}),
                ...(typeof w?.confidence === 'number' && Number.isFinite(w.confidence)
                  ? { confidence: w.confidence }
                  : {}),
              })),
            }
          : {}),
      }))
      .filter((ln: { text: string }) => ln.text.trim().length > 0);

    if (normalizedInput.length === 0) {
      errors.push('Please add at least one non-empty lyric line before submitting for review.');
      res.json({
        valid: false,
        errors,
        warnings,
        sanitizedLines: [],
        correctedLineCount: 0,
        checkedLines: 0,
      });
      return;
    }

    const sanitized = sanitizeAndValidateLyricSegments(normalizedInput, {
      audioDurationMs: durationMs,
      preserveLockedLines: true,
      allowUntimedLines: false,
    });

    if (sanitized.correctedLineCount > 0) {
      warnings.push(
        `Automatically adjusted ${sanitized.correctedLineCount} lyric timestamp${
          sanitized.correctedLineCount === 1 ? '' : 's'
        } to stay chronological and within song duration.`
      );
    }

    for (const unrec of sanitized.unrecoverableErrors) {
      if (!errors.includes(unrec)) {
        errors.push(unrec);
      }
    }

    res.json({
      valid: errors.length === 0,
      errors: errors.slice(0, 15),
      warnings: warnings.slice(0, 15),
      sanitizedLines: sanitized.lines,
      correctedLineCount: sanitized.correctedLineCount,
      checkedLines: normalizedInput.length,
    });
  });

  // 1. Playable & Downloadable Audio Stream Endpoint (with HTTP Range scrubbing support)
  app.get('/api/audio/:seed', (req, res) => {
    const seed = String(req.params.seed || 'default').replace(/\.(mp3|wav)$/i, '');
    const wavBuffer = getSynthesizedTrackBuffer(seed);
    const total = wavBuffer.length;
    const isDownload = req.query.download === '1';

    if (isDownload) {
      const safeTitle = String(req.query.title || seed)
        .replace(/[^a-zA-Z0-9 _()-]/g, '')
        .trim() || 'Kamweflex_320kbps';
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle} - Kamweflex.com.wav"`);
    }

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', 'audio/wav');

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
      const clampedStart = Math.max(0, Math.min(start, total - 1));
      const clampedEnd = Math.max(clampedStart, Math.min(end, total - 1));
      const chunkSize = clampedEnd - clampedStart + 1;

      res.status(206);
      res.setHeader('Content-Range', `bytes ${clampedStart}-${clampedEnd}/${total}`);
      res.setHeader('Content-Length', chunkSize);
      res.end(wavBuffer.subarray(clampedStart, clampedEnd + 1));
      return;
    }

    res.setHeader('Content-Length', total);
    res.end(wavBuffer);
  });

  // 2. Permanent Cloud Binary Media Vault Streaming Endpoint (Survives every container restart & scale-to-zero)
  app.get('/api/media/:mediaId', async (req, res) => {
    const isServerlessRuntime = Boolean(serverless || IS_SERVERLESS_RUNTIME);
    res.setHeader('X-Kamweflex-Media-Vault', '1');
    if (isServerlessRuntime) {
      res.setHeader('X-Kamweflex-Serverless-Media', '1');
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Range, Content-Length, Accept-Ranges, Content-Type, X-Kamweflex-Media-Vault, X-Kamweflex-Serverless-Media'
    );

    const mediaId = String(req.params.mediaId || '').trim();

    // Fast path for HEAD probes on serverless runtimes: validate manifest without hydrating multi-MB chunks
    if (req.method === 'HEAD' && isServerlessRuntime) {
      const manifestMeta = await fetchVaultManifestOnly(mediaId);
      if (!manifestMeta) {
        res.status(404).end();
        return;
      }
      const headMime = inferVaultMimeType(manifestMeta.mimeType, manifestMeta.fileName);
      res.setHeader('Content-Type', headMime);
      res.setHeader('Accept-Ranges', 'bytes');
      if (manifestMeta.sizeBytes > 0) {
        res.setHeader('Content-Length', manifestMeta.sizeBytes);
      }
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.status(200).end();
      return;
    }

    const hydrated = await ensureVaultMediaCached(mediaId);
    if (!hydrated) {
      res.status(404).json({ error: 'Media file not found in permanent cloud vault.' });
      return;
    }

    const { binPath, meta } = hydrated;
    let total = meta.sizeBytes;
    try {
      total = fs.statSync(binPath).size;
    } catch {
      res.status(404).json({ error: 'Cached media binary unavailable.' });
      return;
    }

    const resolvedMime = inferVaultMimeType(meta.mimeType, meta.fileName);

    if (req.query.warm === '1') {
      res.json({
        ok: true,
        warmed: true,
        mediaId,
        mimeType: resolvedMime,
        sizeBytes: total,
      });
      return;
    }

    res.setHeader('Content-Type', resolvedMime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    if (req.query.download === '1') {
      const requestedTrackId = String(req.query.trackId || '').trim();
      if (requestedTrackId && /^[a-zA-Z0-9_-]{1,128}$/.test(requestedTrackId)) {
        const trackDoc = await fetchFirestoreDocFields(appletFirebaseConfig, [
          'tracks',
          requestedTrackId,
        ]);
        if (trackDoc?.isPremium) {
          const check = verifyDownloadAuthorizationToken(
            String(req.query.dlToken || ''),
            requestedTrackId
          );
          if (!check.valid) {
            res.status(403).json({
              error: 'Premium download authorization required (complete 25% playback first).',
            });
            return;
          }
        }
      }
      const requestedTitle = String(req.query.title || '').trim();
      const extMatch = meta.fileName.match(/\.[a-zA-Z0-9]{2,5}$/);
      const defaultExt = extMatch
        ? extMatch[0]
        : resolvedMime.startsWith('video/')
        ? '.mp4'
        : resolvedMime.startsWith('audio/')
        ? '.mp3'
        : '.jpg';
      const rawDownloadName = requestedTitle
        ? `${requestedTitle.replace(/[^a-zA-Z0-9 _.-]/g, '').trim() || 'kamweflex-media'}${defaultExt}`
        : meta.fileName.replace(/[^a-zA-Z0-9 _.-]/g, '_');
      res.setHeader('Content-Disposition', `attachment; filename="${rawDownloadName}"`);
    }

    // Netlify / AWS Lambda synchronous payload ceiling is 6MB (base64 expands by ~33%), so clamp each chunk <= 1.5MB
    const SERVERLESS_MAX_STREAM_BYTES = 1_572_864;
    const range = req.headers.range;
    if (range && total > 0) {
      const rangeMatch = range.match(/bytes=(\d*)-(\d*)/i);
      const rawStart = rangeMatch?.[1] ? parseInt(rangeMatch[1], 10) : 0;
      const start = Number.isFinite(rawStart) ? rawStart : 0;
      const rawEnd = rangeMatch?.[2] ? parseInt(rangeMatch[2], 10) : total - 1;
      const requestedEnd = Number.isFinite(rawEnd) ? rawEnd : total - 1;

      const clampedStart = Math.max(0, Math.min(start, total - 1));
      let clampedEnd = Math.max(clampedStart, Math.min(requestedEnd, total - 1));
      if (isServerlessRuntime) {
        clampedEnd = Math.min(clampedEnd, clampedStart + SERVERLESS_MAX_STREAM_BYTES - 1);
      }
      const chunkSize = clampedEnd - clampedStart + 1;

      res.status(206);
      res.setHeader('Content-Range', `bytes ${clampedStart}-${clampedEnd}/${total}`);
      res.setHeader('Content-Length', chunkSize);
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(binPath, { start: clampedStart, end: clampedEnd });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
      });
      stream.pipe(res);
      return;
    }

    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', total);
      res.end();
      return;
    }

    // If an audio/video client omits Range on serverless and file > 1.5MB, serve an initial 206 byte window
    // so the browser media element switches seamlessly into sequential range requests without hitting Lambda's 6MB cap.
    if (
      isServerlessRuntime &&
      total > SERVERLESS_MAX_STREAM_BYTES &&
      req.query.download !== '1'
    ) {
      const clampedEnd = Math.min(total - 1, SERVERLESS_MAX_STREAM_BYTES - 1);
      const chunkSize = clampedEnd + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes 0-${clampedEnd}/${total}`);
      res.setHeader('Content-Length', chunkSize);
      const stream = fs.createReadStream(binPath, { start: 0, end: clampedEnd });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
      });
      stream.pipe(res);
      return;
    }

    res.setHeader('Content-Length', total);
    const stream = fs.createReadStream(binPath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    stream.pipe(res);
  });

  // 2b. Legacy Companion Upload & Admin File Management Endpoints (note: large music/video files upload directly via client-to-cloud Storage/Vault)
  app.post('/api/upload', requireAuthenticatedUser, (req, res) => {
    upload.single('file')(req, res, (multerErr: any) => {
      if (multerErr) {
        const isTooLarge = multerErr?.code === 'LIMIT_FILE_SIZE';
        const status = isTooLarge ? 413 : 415;
        res.status(status).json({
          ok: false,
          code: isTooLarge ? 'KFX_UPLOAD_TOO_LARGE' : 'KFX_UPLOAD_UNSUPPORTED_TYPE',
          error:
            multerErr?.message ||
            'Upload rejected. Use direct cloud upload for large audio/video files.',
        });
        return;
      }
      if (!req.file) {
        res.status(400).json({ ok: false, error: 'No file attached.' });
        return;
      }
      const record = {
        id: req.file.filename,
        filename: req.file.originalname,
        originalName: req.file.originalname,
        url: `/uploads/${req.file.filename}`,
        mimeType: req.file.mimetype,
        size: req.file.size,
        sizeBytes: req.file.size,
        durable: !IS_SERVERLESS_RUNTIME,
        uploadedAt: new Date().toISOString(),
      };
      uploadedServerFiles.set(req.file.filename, record);
      broadcast('platform:event', { kind: 'file_uploaded', file: record });
      res.json(record);
    });
  });

  app.get('/api/files', requireStorageAdmin, (_req, res) => {
    res.json({ files: Array.from(uploadedServerFiles.values()) });
  });

  app.delete('/api/files/:id', requireStorageAdmin, (req, res) => {
    const id = path.basename(String(req.params.id || '')).trim();
    if (
      !id ||
      id.startsWith('.') ||
      id.startsWith('vault_') ||
      id === 'visitor_analytics.json' ||
      id.endsWith('.tmp') ||
      id.endsWith('.meta.json') ||
      !uploadedServerFiles.has(id)
    ) {
      res.status(404).json({ error: 'Tracked upload file not found or protected.' });
      return;
    }
    const filePath = path.join(uploadsDir, id);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    uploadedServerFiles.delete(id);
    broadcast('platform:event', { kind: 'file_deleted', fileId: id });
    res.json({ deleted: true, id });
  });

  app.post('/api/admin/purge-media', requireAuthenticatedUser, (req, res) => {
    const rawMediaIds: string[] = Array.isArray(req.body?.mediaIds)
      ? req.body.mediaIds.map((m: unknown) => String(m || '').trim()).filter(Boolean)
      : [];
    const rawUrls: string[] = Array.isArray(req.body?.urls)
      ? req.body.urls.map((u: unknown) => String(u || '').trim()).filter(Boolean)
      : [];

    const purgedFiles: string[] = [];

    for (const url of rawUrls) {
      const vaultMatch = url.match(/\/api\/media\/([a-zA-Z0-9_-]+)/);
      if (vaultMatch?.[1]) {
        rawMediaIds.push(vaultMatch[1]);
      }
      const vaultPrefixMatch = url.match(/^vault:\/\/([a-zA-Z0-9_-]+)/);
      if (vaultPrefixMatch?.[1]) {
        rawMediaIds.push(vaultPrefixMatch[1]);
      }
      const uploadsMatch = url.match(/\/uploads\/([^/?#]+)/);
      if (uploadsMatch?.[1]) {
        const fname = path.basename(decodeURIComponent(uploadsMatch[1])).trim();
        if (
          fname &&
          !fname.startsWith('.') &&
          !fname.startsWith('vault_') &&
          fname !== 'visitor_analytics.json'
        ) {
          const targetPath = path.join(uploadsDir, fname);
          if (fs.existsSync(targetPath)) {
            try {
              fs.unlinkSync(targetPath);
              purgedFiles.push(fname);
            } catch {
              // ignore
            }
          }
          uploadedServerFiles.delete(fname);
        }
      }
    }

    const uniqueMediaIds = Array.from(new Set(rawMediaIds));
    for (const rawId of uniqueMediaIds) {
      const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
      if (!safeId) continue;
      for (const candidate of [`vault_${safeId}.bin`, `vault_${safeId}.meta.json`]) {
        const targetPath = path.join(uploadsDir, candidate);
        if (fs.existsSync(targetPath)) {
          try {
            fs.unlinkSync(targetPath);
            purgedFiles.push(candidate);
          } catch {
            // ignore
          }
        }
      }
    }

    if (purgedFiles.length > 0) {
      broadcast('platform:event', { kind: 'media_purged', purgedFiles });
    }
    res.json({ ok: true, purgedCount: purgedFiles.length, purgedFiles });
  });

  registerStorageControlRoutes(app, appletFirebaseConfig);
  registerPerformanceRoutes(app, appletFirebaseConfig);
  registerPlaybackVerificationRoutes(app, appletFirebaseConfig);
  registerDistributionRoutes(app, appletFirebaseConfig, requireAuthenticatedUser, broadcast);
  registerRoyaltyRoutes(app, appletFirebaseConfig, requireAuthenticatedUser, broadcast);

  // 3. Anti-Fraud KM Coin Stream Verification Endpoint (1 KM Coin = ₦1.00)
  // Strictly enforces: NO coin earned if Admin plays OR if the Track Uploader plays!
  app.post('/api/streams/validate', (req, res) => {
    const {
      trackId,
      uploaderId,
      listenerId,
      isAdmin,
      clientSessionId,
      listenedSeconds,
      earnAmountCoins,
    } = req.body || {};

    if (!trackId || !uploaderId) {
      res.status(400).json({ eligible: false, reason: 'Missing track metadata.' });
      return;
    }

    if (Boolean(isAdmin)) {
      res.json({
        eligible: false,
        coinsAwarded: 0,
        reason: 'Admin playback preview: 0 KM Coins awarded.',
      });
      return;
    }

    if (listenerId && String(listenerId) === String(uploaderId)) {
      res.json({
        eligible: false,
        coinsAwarded: 0,
        reason: 'Uploader self-playback detected: 0 KM Coins awarded.',
      });
      return;
    }

    if (Number(listenedSeconds || 0) < 8) {
      res.json({
        eligible: false,
        coinsAwarded: 0,
        reason: 'Minimum genuine stream duration not yet reached.',
      });
      return;
    }

    const identityKey = String(listenerId || clientSessionId || req.ip || 'guest');
    const cooldownKey = `${identityKey}:${trackId}`;
    const now = Date.now();
    const lastAwarded = streamCreditCooldown.get(cooldownKey) || 0;

    // 60-second anti-loop cooldown per listener + track
    if (now - lastAwarded < 60_000) {
      res.json({
        eligible: false,
        coinsAwarded: 0,
        reason: 'Recent stream already credited for this listener session.',
      });
      return;
    }

    streamCreditCooldown.set(cooldownKey, now);

    res.json({
      eligible: true,
      coinsAwarded: 0,
      nairaValue: 0,
      reason: 'Verified stream recorded.',
    });
  });

  // 4. Paystack Deposit & Payout Verification Routes
  const getSafeBaseUrl = (req: express.Request, rawOrigin?: unknown) => {
    const parseOrigin = (val: unknown): string => {
      if (typeof val !== 'string') return '';
      const trimmed = val.trim().replace(/\/$/, '');
      if (!/^https?:\/\//i.test(trimmed)) return '';
      try {
        const u = new URL(trimmed);
        return `${u.protocol}//${u.host}`;
      } catch {
        return '';
      }
    };

    const explicit = parseOrigin(rawOrigin) || parseOrigin(req.query.origin) || parseOrigin(req.headers.origin);
    if (explicit) return explicit;

    const forwardedHost = String(req.headers['x-forwarded-host'] || '')
      .split(',')[0]
      .trim();
    const rawHost = forwardedHost || String(req.headers.host || '').trim();
    if (rawHost) {
      const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const proto =
        forwardedProto === 'http' || forwardedProto === 'https'
          ? forwardedProto
          : rawHost.startsWith('localhost') || rawHost.startsWith('127.0.0.1')
          ? 'http'
          : 'https';
      return `${proto}://${rawHost}`.replace(/\/$/, '');
    }

    const appUrl = parseOrigin(
      process.env.APP_URL ||
        process.env.URL ||
        process.env.DEPLOY_PRIME_URL ||
        process.env.SITE_URL
    );
    if (appUrl) return appUrl;

    if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
      return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
    }
    if (process.env.VERCEL_URL) {
      return `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
    }
    return 'http://localhost:3000';
  };

  let cachedPaystackBanks: { fetchedAt: number; banks: Array<{ name: string; code: string }> } | null = null;

  const DEFAULT_PAYSTACK_CHANNELS = [
    'card',
    'google_pay',
    'bank',
    'ussd',
    'qr',
    'bank_transfer',
  ] as const;

  interface PaystackTrackedOrder {
    reference: string;
    userId?: string;
    expectedAmountKobo: number;
    expectedAmountNaira: number;
    currency: string;
    status: 'pending' | 'paid' | 'failed' | 'cancelled';
    channel?: string;
    updatedAt: number;
  }

  const paystackOrderLedger = new Map<string, PaystackTrackedOrder>();

  app.get('/api/paystack/config', (_req, res) => {
    const publicKey = (process.env.PAYSTACK_PUBLIC_KEY || process.env.VITE_PAYSTACK_PUBLIC_KEY || '').trim();
    const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
    const mode =
      publicKey.startsWith('pk_live') || secretKey.startsWith('sk_live')
        ? 'live'
        : publicKey.startsWith('pk_test') || secretKey.startsWith('sk_test')
        ? 'test'
        : 'unconfigured';

    res.json({
      configured: Boolean(secretKey || publicKey),
      hasSecretKey: Boolean(secretKey),
      hasPublicKey: Boolean(publicKey),
      mode,
      publicKey,
      currency: 'NGN',
      googlePayEnabled: Boolean(secretKey || publicKey),
      supportedChannels: [...DEFAULT_PAYSTACK_CHANNELS],
    });
  });

  app.get('/api/paystack/banks', async (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=300');
    const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
    if (!secretKey) {
      res.json({ configured: false, banks: [] });
      return;
    }

    if (cachedPaystackBanks && Date.now() - cachedPaystackBanks.fetchedAt < 30 * 60 * 1000) {
      res.json({ configured: true, banks: cachedPaystackBanks.banks });
      return;
    }

    try {
      // Paystack paginates bank directories. Read successive pages so the artist
      // dashboard does not silently omit banks beyond the first 100 entries.
      const seenBankCodes = new Set<string>();
      const banks: Array<{ name: string; code: string }> = [];
      let providerError = '';
      let pagesRead = 0;

      for (let page = 1; page <= 10; page += 1) {
        const response = await fetch(
          `https://api.paystack.co/bank?country=nigeria&perPage=100&page=${page}`,
          { headers: { Authorization: `Bearer ${secretKey}` } }
        );
        const data = await response.json();
        if (!response.ok || !data?.status || !Array.isArray(data.data)) {
          providerError = String(data?.message || 'Unable to load banks.');
          break;
        }

        pagesRead += 1;
        const pageBanks = data.data as Array<Record<string, unknown>>;
        for (const b of pageBanks) {
          if (!Boolean(b.active) || !b.name || !b.code) continue;
          const name = String(b.name).trim();
          const code = String(b.code).trim();
          const normalizedCode = code.toLowerCase();
          if (!name || !code || seenBankCodes.has(normalizedCode)) continue;
          seenBankCodes.add(normalizedCode);
          banks.push({ name, code });
        }

        if (pageBanks.length < 100) break;
      }

      if (banks.length > 0) {
        cachedPaystackBanks = { fetchedAt: Date.now(), banks };
        res.json({ configured: true, banks, pagesRead });
        return;
      }
      res.status(400).json({
        configured: true,
        banks: [],
        error: providerError || 'Paystack returned no active Nigerian banks.',
      });
    } catch (err) {
      res.status(500).json({ configured: true, banks: [], error: err instanceof Error ? err.message : 'Bank fetch error.' });
    }
  });

  const resolvePaystackAccount = async (req: express.Request, res: express.Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
    // Accept the website GET and native Android POST contracts. Allow harmless
    // formatting spaces, but never silently discard letters or other characters.
    const rawAccountNumber = String(
      req.query.account_number ?? req.body?.accountNumber ?? req.body?.account_number ?? ''
    ).trim();
    const accountNumber = rawAccountNumber.replace(/\s/g, '');
    const bankCode = String(
      req.query.bank_code ?? req.body?.bankCode ?? req.body?.bank_code ?? ''
    ).trim();

    if (!secretKey) {
      res.status(503).json({
        ok: false,
        resolved: false,
        error: 'Bank verification is temporarily unavailable. Please try again later.',
        code: 'PAYSTACK_NOT_CONFIGURED',
      });
      return;
    }
    if (!/^\d{10}$/.test(accountNumber) || !/^[a-zA-Z0-9_-]{1,18}$/.test(bankCode)) {
      res.status(400).json({
        ok: false,
        resolved: false,
        error: 'Enter a valid 10-digit Nigerian account number and select a bank.',
        code: 'INVALID_BANK_DETAILS',
      });
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(
        `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
        {
          headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
          signal: controller.signal,
        }
      );
      const data = await response.json().catch(() => null);
      const resolvedName = String(data?.data?.account_name || '').trim();
      const resolvedNumber = String(data?.data?.account_number || '').replace(/\s/g, '');

      if (response.ok && data?.status === true && resolvedName && (!resolvedNumber || resolvedNumber === accountNumber)) {
        res.json({
          ok: true,
          resolved: true,
          accountName: resolvedName,
          accountNumber: resolvedNumber || accountNumber,
          bankCode,
        });
        return;
      }

      const providerMessage = String(data?.message || '').trim();
      res.status(response.status === 429 ? 503 : 422).json({
        ok: false,
        resolved: false,
        error: response.status === 429
          ? 'Bank verification is temporarily busy. Please wait a moment and try again.'
          : providerMessage || 'The bank could not verify this account number. Check the bank and account number.',
        code: response.status === 429 ? 'PROVIDER_RATE_LIMIT' : 'ACCOUNT_NOT_RESOLVED',
      });
    } catch (err) {
      const timedOut = err instanceof Error && err.name === 'AbortError';
      res.status(timedOut ? 504 : 502).json({
        ok: false,
        resolved: false,
        error: timedOut
          ? 'Bank verification timed out. Please try again.'
          : 'Unable to reach the bank verification service. Please try again shortly.',
        code: timedOut ? 'PROVIDER_TIMEOUT' : 'PROVIDER_UNAVAILABLE',
      });
    } finally {
      clearTimeout(timeout);
    }
  };

  app.get('/api/paystack/resolve-account', resolvePaystackAccount);
  app.post('/api/paystack/resolve-account', resolvePaystackAccount);

  app.post('/api/paystack/initialize', requireAuthenticatedUser, async (req, res) => {
    const {
      email,
      amountNaira,
      metadata,
      origin,
      channels: requestedChannels,
      platform,
    } = req.body || {};
    const parsedAmount = Number(amountNaira);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 100 || parsedAmount > 50_000_000) {
      res.status(400).json({ ok: false, error: 'Amount must be between ₦100 and ₦50,000,000.' });
      return;
    }
    const isAndroid = String(platform || '').trim().toLowerCase() === 'android';
    const numAmount = Math.round(parsedAmount);
    const amountKobo = Math.round(numAmount * 100);
    const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
    const publicKey = (process.env.PAYSTACK_PUBLIC_KEY || process.env.VITE_PAYSTACK_PUBLIC_KEY || '').trim();
    const baseCallbackUrl = `${getSafeBaseUrl(req, origin)}/auth/paystack/callback`;
    const callbackUrl = isAndroid ? `${baseCallbackUrl}?platform=android` : baseCallbackUrl;

    const allowedChannels = new Set<string>(DEFAULT_PAYSTACK_CHANNELS);
    const filteredChannels = Array.isArray(requestedChannels)
      ? Array.from(
          new Set(
            requestedChannels
              .map((c) => String(c || '').trim().toLowerCase())
              .filter((c) => allowedChannels.has(c))
          )
        )
      : [];
    const sanitizedChannels = filteredChannels.length
      ? filteredChannels
      : [...DEFAULT_PAYSTACK_CHANNELS];

    const caller = (
      req as express.Request & {
        firebaseCaller?: { uid: string; email: string; emailVerified: boolean; rawToken: string };
      }
    ).firebaseCaller;

    // Never create a fake/manual deposit request when Paystack is unavailable.
    // A wallet deposit must start with a server-side Paystack session so it can be verified.
    if (!secretKey) {
      res.status(503).json({
        ok: false,
        code: 'PAYSTACK_SECRET_NOT_CONFIGURED',
        error: 'Paystack checkout is not ready on the server. Please contact Kamweflex support; no deposit has been submitted or charged.',
      });
      return;
    }

    try {
      const basePayload = {
        email: (typeof email === 'string' && email.trim()) || caller?.email || 'artist@kamweflex.com',
        amount: amountKobo, // Paystack expects kobo
        currency: 'NGN',
        callback_url: callbackUrl,
        metadata: {
          ...(metadata && typeof metadata === 'object' ? metadata : {}),
          ...(caller?.uid ? { userId: caller.uid } : {}),
          platform: isAndroid ? 'android' : 'web',
          integration: 'kamweflex_paystack_v2',
        },
      };

      const callPaystackInit = async (includeChannels: boolean) => {
        const resp = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(
            includeChannels ? { ...basePayload, channels: sanitizedChannels } : basePayload
          ),
        });
        const json = await resp.json();
        return { resp, json };
      };

      let { resp: response, json: data } = await callPaystackInit(true);
      let resolvedChannels = [...sanitizedChannels];

      // If the Paystack merchant integration rejects an explicit channel (e.g., google_pay not yet toggled
      // on that Paystack dashboard/currency), fall back to Paystack's active dashboard channels cleanly.
      if ((!response.ok || !data?.status) && String(data?.message || '').toLowerCase().includes('channel')) {
        const fallback = await callPaystackInit(false);
        response = fallback.resp;
        data = fallback.json;
        resolvedChannels = ['card', 'bank', 'ussd', 'qr', 'bank_transfer'];
      }

      if (!response.ok || !data?.status) {
        res.status(400).json({ ok: false, error: data?.message || 'Paystack initialization failed.' });
        return;
      }

      const reference = String(data.data.reference);
      paystackOrderLedger.set(reference, {
        reference,
        userId: caller?.uid,
        expectedAmountKobo: amountKobo,
        expectedAmountNaira: numAmount,
        currency: 'NGN',
        status: 'pending',
        updatedAt: Date.now(),
      });

      res.json({
        ok: true,
        mode: 'live',
        publicKey,
        accessCode: data.data.access_code,
        authorizationUrl: data.data.authorization_url,
        reference,
        amountNaira: numAmount,
        amountCoins: numAmount,
        channels: resolvedChannels,
        channelFallback: resolvedChannels.join(',') !== sanitizedChannels.join(','),
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Paystack request failed.' });
    }
  });

  const paystackCallbackHandler: express.RequestHandler = async (req, res) => {
    const reference =
      typeof req.query.reference === 'string'
        ? req.query.reference
        : typeof req.query.trxref === 'string'
        ? req.query.trxref
        : '';
    const isAndroid = String(req.query.platform || '').trim().toLowerCase() === 'android';
    const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();

    const buildAndroidDeepLink = (statusLabel: string, ref: string) => {
      const qs = new URLSearchParams();
      if (ref) {
        qs.set('reference', ref);
        qs.set('trxref', ref);
      }
      qs.set('status', statusLabel);
      return `kamweflex://payment?${qs.toString()}`;
    };

    const escapeHtmlText = (v: string) =>
      v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    if (!reference || !secretKey) {
      if (isAndroid) {
        const deepLink = buildAndroidDeepLink('pending', reference);
        res.send(`<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#121212;color:#fff;padding:32px;text-align:center;">
          <h2 style="margin-bottom:8px;">Returning to Kamweflex App</h2>
          <p style="color:#B3B3B3;font-size:14px;">Tap below if the app does not open automatically.</p>
          <a href="${escapeHtmlText(deepLink)}" style="display:inline-block;margin-top:16px;padding:12px 24px;border-radius:999px;background:#1DB954;color:#000;font-weight:700;text-decoration:none;">Return to Kamweflex App</a>
          <script>setTimeout(function(){window.location.href=${JSON.stringify(deepLink)};},150);</script>
        </body></html>`);
        return;
      }
      res.send(`<!doctype html><html><body style="font-family:sans-serif;background:#121212;color:#fff;padding:24px;">
        <p>Returning to kamweflex.com...</p>
        <script>if(window.opener){window.close();}else{window.location.href='/';}</script>
      </body></html>`);
      return;
    }

    try {
      const verifyResp = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        { headers: { Authorization: `Bearer ${secretKey}` } }
      );
      const verifyData = await verifyResp.json();
      const verified = Boolean(verifyData?.status && verifyData?.data?.status === 'success');
      const amountNaira = Math.floor(Number(verifyData?.data?.amount || 0) / 100);

      if (isAndroid) {
        const deepLink = buildAndroidDeepLink(verified ? 'success' : 'pending', reference);
        res.send(`<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#121212;color:#fff;padding:32px;text-align:center;">
          <h2 style="margin-bottom:8px;">${verified ? 'Paystack Payment Confirmed' : 'Returning to Kamweflex'}</h2>
          <p style="color:#B3B3B3;font-size:14px;">${verified ? 'Verifying your KM Coins in the Kamweflex app...' : 'Tap below to return to your KFX Wallet.'}</p>
          <a href="${escapeHtmlText(deepLink)}" style="display:inline-block;margin-top:16px;padding:12px 24px;border-radius:999px;background:#1DB954;color:#000;font-weight:700;text-decoration:none;">Return to Kamweflex App</a>
          <script>setTimeout(function(){window.location.href=${JSON.stringify(deepLink)};},150);</script>
        </body></html>`);
        return;
      }

      res.send(`<!doctype html><html><body style="font-family:sans-serif;background:#121212;color:#fff;padding:24px;">
        <p>${verified ? 'Paystack payment verified! Updating your KFX Wallet...' : 'Paystack checkout closed.'}</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({
              type: 'PAYSTACK_PAYMENT_VERIFIED',
              verified: ${JSON.stringify(verified)},
              reference: ${JSON.stringify(reference)},
              amountNaira: ${JSON.stringify(amountNaira)}
            }, '*');
            window.close();
          } else {
            window.location.href = '/';
          }
        </script>
      </body></html>`);
    } catch {
      if (isAndroid) {
        const deepLink = buildAndroidDeepLink('pending', reference);
        res.send(`<!doctype html><html><body style="font-family:system-ui,sans-serif;background:#121212;color:#fff;padding:32px;text-align:center;">
          <p style="color:#B3B3B3;font-size:14px;">Could not verify automatically. Return to your KFX Wallet to verify.</p>
          <a href="${escapeHtmlText(deepLink)}" style="display:inline-block;margin-top:16px;padding:12px 24px;border-radius:999px;background:#1DB954;color:#000;font-weight:700;text-decoration:none;">Return to Kamweflex App</a>
          <script>setTimeout(function(){window.location.href=${JSON.stringify(deepLink)};},150);</script>
        </body></html>`);
        return;
      }
      res.send(`<!doctype html><html><body style="font-family:sans-serif;background:#121212;color:#fff;padding:24px;">
        <p>Could not verify payment automatically. You can verify from your KFX Wallet.</p>
        <script>if(window.opener){window.close();}</script>
      </body></html>`);
    }
  };

  app.get(['/auth/paystack/callback', '/auth/paystack/callback/'], paystackCallbackHandler);

  const verifiedDepositReferences = new Map<string, number>();

  const normalizeAccountNameTokens = (name: string): string[] => {
    return name
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .map((part) => part.trim())
      .filter((part) => part.length >= 2);
  };

  const doesAccountNameMatch = (submittedName: string, resolvedPaystackName: string): boolean => {
    const cleanSub = submittedName.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const cleanRes = resolvedPaystackName.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanSub || !cleanRes) return false;
    if (cleanSub === cleanRes || cleanRes.includes(cleanSub) || cleanSub.includes(cleanRes)) {
      return true;
    }
    const subTokens = normalizeAccountNameTokens(submittedName);
    const resTokens = normalizeAccountNameTokens(resolvedPaystackName);
    if (subTokens.length === 0 || resTokens.length === 0) return false;
    const matchedCount = subTokens.filter((tok) =>
      resTokens.some((rt) => rt === tok || (tok.length >= 3 && (rt.includes(tok) || tok.includes(rt))))
    ).length;
    if (subTokens.length === 1) return matchedCount === 1;
    return matchedCount >= Math.min(2, subTokens.length) && matchedCount / subTokens.length >= 0.6;
  };

  app.post('/api/paystack/webhook', (req, res) => {
    const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
    if (!secretKey) {
      res.status(503).json({ received: false, error: 'PAYSTACK_SECRET_KEY not configured.' });
      return;
    }

    const signatureHeader = String(req.headers['x-paystack-signature'] || '').trim().toLowerCase();
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    if (!signatureHeader || !rawBody || !Buffer.isBuffer(rawBody)) {
      res.status(401).json({ received: false, error: 'Missing Paystack webhook signature.' });
      return;
    }

    const expectedHex = nodeCrypto.createHmac('sha512', secretKey).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(signatureHeader, 'utf8');
    const expectedBuf = Buffer.from(expectedHex, 'utf8');
    if (sigBuf.length !== expectedBuf.length || !nodeCrypto.timingSafeEqual(sigBuf, expectedBuf)) {
      res.status(401).json({ received: false, error: 'Invalid Paystack webhook signature.' });
      return;
    }

    const event = req.body as {
      event?: string;
      data?: {
        reference?: string;
        status?: string;
        amount?: number;
        currency?: string;
        channel?: string;
        metadata?: { userId?: string; userName?: string };
      };
    };
    const eventName = String(event?.event || '');
    const data = event?.data || {};
    const cleanRef = String(data.reference || '').trim();
    if (!cleanRef || !/^[a-zA-Z0-9._-]{4,150}$/.test(cleanRef)) {
      res.status(200).json({ received: true, ignored: true });
      return;
    }

    const existing = paystackOrderLedger.get(cleanRef);
    const channel = data.channel ? String(data.channel) : existing?.channel;

    if (eventName === 'charge.success' && data.status === 'success') {
      const currency = String(data.currency || 'NGN').toUpperCase();
      const amountKobo = Number(data.amount || 0);
      if (currency !== 'NGN' || !Number.isFinite(amountKobo) || amountKobo < 10_000) {
        res.status(200).json({ received: true, ignored: true, reason: 'invalid_amount_or_currency' });
        return;
      }
      if (existing && existing.expectedAmountKobo > 0 && amountKobo < existing.expectedAmountKobo) {
        res.status(200).json({ received: true, ignored: true, reason: 'underpaid' });
        return;
      }

      const amountNaira = Math.max(100, Math.floor(amountKobo / 100));
      const alreadyPaid = verifiedDepositReferences.has(cleanRef) || existing?.status === 'paid';
      verifiedDepositReferences.set(cleanRef, amountNaira);
      paystackOrderLedger.set(cleanRef, {
        reference: cleanRef,
        userId: existing?.userId || (data.metadata?.userId ? String(data.metadata.userId) : undefined),
        expectedAmountKobo: existing?.expectedAmountKobo || amountKobo,
        expectedAmountNaira: amountNaira,
        currency,
        status: 'paid',
        channel,
        updatedAt: Date.now(),
      });

      if (!alreadyPaid) {
        broadcast('platform:event', {
          kind: 'paystack_deposit_verified',
          source: 'webhook',
          reference: cleanRef,
          channel,
          userId: existing?.userId || (data.metadata?.userId ? String(data.metadata.userId) : undefined),
          userName: data.metadata?.userName ? String(data.metadata.userName) : undefined,
          amountNaira,
          amountCoins: amountNaira,
          timestamp: new Date().toISOString(),
        });
      }

      res.status(200).json({ received: true, status: 'paid', reference: cleanRef, idempotent: alreadyPaid });
      return;
    }

    if (eventName === 'charge.failed') {
      if (existing?.status !== 'paid') {
        paystackOrderLedger.set(cleanRef, {
          reference: cleanRef,
          userId: existing?.userId,
          expectedAmountKobo: existing?.expectedAmountKobo || 0,
          expectedAmountNaira: existing?.expectedAmountNaira || 0,
          currency: String(data.currency || existing?.currency || 'NGN').toUpperCase(),
          status: 'failed',
          channel,
          updatedAt: Date.now(),
        });
      }
      res.status(200).json({ received: true, status: 'failed', reference: cleanRef });
      return;
    }

    res.status(200).json({ received: true, event: eventName, reference: cleanRef });
  });

  app.get('/api/paystack/status/:reference', requireAuthenticatedUser, (req, res) => {
    const caller = (
      req as express.Request & {
        firebaseCaller?: { uid: string; email: string; emailVerified: boolean; rawToken: string };
      }
    ).firebaseCaller;
    const cleanRef = String(req.params.reference || '').trim();
    if (!/^[a-zA-Z0-9._-]{4,150}$/.test(cleanRef)) {
      res.status(400).json({ error: 'Invalid transaction reference format.' });
      return;
    }
    const order = paystackOrderLedger.get(cleanRef);
    if (order?.userId && caller && order.userId !== caller.uid) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (verifiedDepositReferences.has(cleanRef)) {
      const amountNaira = verifiedDepositReferences.get(cleanRef) || order?.expectedAmountNaira || 100;
      res.json({
        reference: cleanRef,
        paymentStatus: 'paid',
        verified: true,
        amountNaira,
        channel: order?.channel,
      });
      return;
    }
    res.json({
      reference: cleanRef,
      paymentStatus: order?.status || 'pending',
      verified: false,
      amountNaira: order?.expectedAmountNaira || 0,
      channel: order?.channel,
    });
  });

  const verifyPaystackReferenceHandler = async (req: express.Request, res: express.Response) => {
    const caller = (
      req as express.Request & {
        firebaseCaller?: { uid: string; email: string; emailVerified: boolean; rawToken: string };
      }
    ).firebaseCaller;
    const { reference: bodyRef, userId, userName } = req.body || {};
    const reference = bodyRef || req.params?.reference;
    const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();

    if (!reference) {
      res.status(400).json({ ok: false, paid: false, verified: false, paymentStatus: 'failed', error: 'Missing Paystack transaction reference.' });
      return;
    }

    const cleanReference = String(reference).trim();
    if (!/^[a-zA-Z0-9._-]{4,150}$/.test(cleanReference)) {
      res.status(400).json({
        ok: false,
        paid: false,
        verified: false,
        paymentStatus: 'failed',
        error: 'Invalid Paystack transaction reference format.',
      });
      return;
    }

    // Prevent claiming a deposit on behalf of a different UID unless caller is an authorized Admin
    if (userId && caller && String(userId).trim() !== caller.uid) {
      const role = await resolveCallerRole(
        appletFirebaseConfig,
        caller.uid,
        caller.email,
        caller.emailVerified,
        caller.rawToken
      ).catch(() => null);
      if (!role) {
        res.status(403).json({
          ok: false,
          paid: false,
          verified: false,
          paymentStatus: 'failed',
          error: 'Forbidden: authenticated user does not match target deposit account.',
        });
        return;
      }
    }

    if (!secretKey) {
      res.status(400).json({
        ok: false,
        paid: false,
        verified: false,
        paymentStatus: 'pending',
        mode: 'supervised',
        error: 'PAYSTACK_SECRET_KEY is not configured in server environment secrets.',
      });
      return;
    }

    if (verifiedDepositReferences.has(cleanReference)) {
      const prevAmount = verifiedDepositReferences.get(cleanReference) || 100;
      const order = paystackOrderLedger.get(cleanReference);
      res.json({
        ok: true,
        paid: true,
        verified: true,
        alreadyVerified: true,
        paymentStatus: 'paid',
        status: 'success',
        channel: order?.channel,
        mode: 'live',
        reference: cleanReference,
        amountNaira: prevAmount,
        amountCoins: prevAmount,
        coins: prevAmount,
      });
      return;
    }

    // Cross-instance anti-duplicate check against Cloud Firestore deterministic tx_dep_<ref>
    if (caller?.rawToken && appletFirebaseConfig.projectId) {
      try {
        const sanitizedTxId = `tx_dep_${cleanReference.replace(/[^a-zA-Z0-9_-]/g, '_')}`.slice(0, 120);
        const txDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          appletFirebaseConfig.projectId
        )}/databases/${encodeURIComponent(
          appletFirebaseConfig.firestoreDatabaseId
        )}/documents/transactions/${encodeURIComponent(sanitizedTxId)}`;
        const existingResp = await fetch(txDocUrl, {
          headers: { Authorization: `Bearer ${caller.rawToken}` },
        });
        if (existingResp.ok) {
          const existingJson = (await existingResp.json()) as {
            fields?: Record<string, { stringValue?: string; integerValue?: string; doubleValue?: number }>;
          };
          const statusVal = existingJson.fields?.status?.stringValue;
          if (statusVal === 'completed') {
            const existingNaira = Math.max(
              100,
              Math.round(
                Number(
                  existingJson.fields?.amountNaira?.integerValue ||
                    existingJson.fields?.amountNaira?.doubleValue ||
                    100
                )
              )
            );
            verifiedDepositReferences.set(cleanReference, existingNaira);
            res.json({
              ok: true,
              paid: true,
              verified: true,
              alreadyVerified: true,
              paymentStatus: 'paid',
              status: 'success',
              mode: 'live',
              reference: cleanReference,
              amountNaira: existingNaira,
              amountCoins: existingNaira,
              coins: existingNaira,
            });
            return;
          }
        }
      } catch {
        // Non-blocking lookup; proceed to authoritative Paystack verification
      }
    }

    try {
      const response = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(cleanReference)}`,
        {
          headers: { Authorization: `Bearer ${secretKey}` },
        }
      );
      const data = await response.json();
      const txStatus = String(data?.data?.status || '').toLowerCase();
      const channel = data?.data?.channel ? String(data.data.channel) : undefined;

      if (response.ok && data?.status === true && txStatus === 'success') {
        const currency = String(data.data.currency || 'NGN').toUpperCase();
        if (currency !== 'NGN') {
          res.status(400).json({
            ok: false,
            paid: false,
            verified: false,
            paymentStatus: 'failed',
            error: `Unsupported Paystack transaction currency (${currency}). Expected NGN.`,
          });
          return;
        }
        const amountKobo = Number(data.data.amount || 0);
        if (!Number.isFinite(amountKobo) || amountKobo < 10_000) {
          res.status(400).json({
            ok: false,
            paid: false,
            verified: false,
            paymentStatus: 'failed',
            error: 'Paystack transaction amount must be at least ₦100.',
          });
          return;
        }

        const trackedOrder = paystackOrderLedger.get(cleanReference);
        if (trackedOrder && trackedOrder.expectedAmountKobo > 0 && amountKobo < trackedOrder.expectedAmountKobo) {
          res.status(400).json({
            ok: false,
            paid: false,
            verified: false,
            paymentStatus: 'failed',
            error: 'Verified Paystack amount is less than the initialized transaction total.',
          });
          return;
        }

        const metaUserId = String(data.data.metadata?.userId || '').trim();
        if (metaUserId && caller && metaUserId !== caller.uid) {
          const role = await resolveCallerRole(
            appletFirebaseConfig,
            caller.uid,
            caller.email,
            caller.emailVerified,
            caller.rawToken
          ).catch(() => null);
          if (!role) {
            res.status(403).json({
              ok: false,
              paid: false,
              verified: false,
              paymentStatus: 'failed',
              error: 'This Paystack transaction belongs to another KamweFlex account.',
            });
            return;
          }
        }

        const amountNaira = Math.max(100, Math.floor(amountKobo / 100));
        verifiedDepositReferences.set(cleanReference, amountNaira);
        paystackOrderLedger.set(cleanReference, {
          reference: cleanReference,
          userId: caller?.uid || metaUserId || trackedOrder?.userId,
          expectedAmountKobo: trackedOrder?.expectedAmountKobo || amountKobo,
          expectedAmountNaira: amountNaira,
          currency,
          status: 'paid',
          channel,
          updatedAt: Date.now(),
        });

        broadcast('platform:event', {
          kind: 'paystack_deposit_verified',
          source: 'verify',
          reference: cleanReference,
          channel,
          userId: caller?.uid || (userId ? String(userId) : undefined),
          userName: userName ? String(userName) : undefined,
          amountNaira,
          amountCoins: amountNaira,
          timestamp: new Date().toISOString(),
        });

        res.json({
          ok: true,
          paid: true,
          verified: true,
          paymentStatus: 'paid',
          status: 'success',
          channel,
          mode: 'live',
          reference: cleanReference,
          amountNaira,
          amountCoins: amountNaira,
          coins: amountNaira,
        });
        return;
      }

      const normalizedStatus: 'pending' | 'failed' | 'cancelled' =
        txStatus === 'abandoned'
          ? 'cancelled'
          : txStatus === 'pending' || txStatus === 'ongoing' || txStatus === 'queued'
          ? 'pending'
          : 'failed';

      if (paystackOrderLedger.has(cleanReference)) {
        const prev = paystackOrderLedger.get(cleanReference)!;
        if (prev.status !== 'paid') {
          paystackOrderLedger.set(cleanReference, {
            ...prev,
            status: normalizedStatus,
            channel,
            updatedAt: Date.now(),
          });
        }
      }

      res.status(400).json({
        ok: false,
        paid: false,
        verified: false,
        paymentStatus: normalizedStatus,
        status: txStatus || normalizedStatus,
        channel,
        error:
          normalizedStatus === 'cancelled'
            ? 'Paystack checkout was cancelled or abandoned before completion.'
            : normalizedStatus === 'pending'
            ? 'Payment is currently pending confirmation on Paystack.'
            : data?.data?.gateway_response || data?.message || 'Payment not yet confirmed on Paystack.',
      });
    } catch (err) {
      res.status(500).json({ ok: false, paid: false, verified: false, paymentStatus: 'pending', error: err instanceof Error ? err.message : 'Verification error.' });
    }
  };

  app.post('/api/paystack/verify', requireAuthenticatedUser, verifyPaystackReferenceHandler);
  app.get('/api/paystack/verify/:reference', requireAuthenticatedUser, verifyPaystackReferenceHandler);

  // Admin Withdrawal Disbursement & Paystack Live Bank Account Authentication
  app.post('/api/paystack/disburse', requireStorageAdmin, async (req, res) => {
    const {
      txId,
      reference,
      amountNaira,
      bankCode: rawBankCode,
      bankName: rawBankName,
      accountNumber: rawAccountNumber,
      accountName: rawAccountName,
      payoutDestination,
    } = req.body || {};

    const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
    if (!secretKey) {
      res.status(400).json({
        authenticated: false,
        error: 'PAYSTACK_SECRET_KEY is not configured in environment secrets.',
      });
      return;
    }

    // Parse fallback fields from payoutDestination ("Bank • AccountNumber • AccountName") if needed
    const destParts = String(payoutDestination || '')
      .split('•')
      .map((s) => s.trim())
      .filter(Boolean);

    const bankName = String(rawBankName || destParts[0] || '').trim();
    const accountNumber = String(rawAccountNumber || destParts[1] || '')
      .replace(/\D/g, '')
      .trim();
    const submittedAccountName = String(rawAccountName || destParts[2] || '').trim();
    let bankCode = String(rawBankCode || '').trim();

    if (!/^\d{10}$/.test(accountNumber)) {
      res.status(400).json({
        authenticated: false,
        error: `Invalid NUBAN account number "${accountNumber || 'empty'}". Must be a valid 10-digit Nigerian bank account number.`,
      });
      return;
    }

    if (!submittedAccountName) {
      res.status(400).json({
        authenticated: false,
        error: 'Missing beneficiary account name on withdrawal request.',
      });
      return;
    }

    const requestedAmountNaira = Number(amountNaira);
    if (!Number.isFinite(requestedAmountNaira) || requestedAmountNaira < 100) {
      res.status(400).json({
        authenticated: false,
        error: 'A valid payout amount of at least ₦100 is required. No transfer was initiated.',
      });
      return;
    }

    try {
      // 1. Resolve bankCode from Paystack Nigeria Bank list if missing
      if (!bankCode) {
        if (!cachedPaystackBanks || Date.now() - cachedPaystackBanks.fetchedAt > 30 * 60 * 1000) {
          const seenBankCodes = new Set<string>();
          const discoveredBanks: Array<{ name: string; code: string }> = [];
          for (let page = 1; page <= 10; page += 1) {
            const bankResp = await fetch(
              `https://api.paystack.co/bank?country=nigeria&perPage=100&page=${page}`,
              { headers: { Authorization: `Bearer ${secretKey}` } }
            );
            const bankData = await bankResp.json();
            if (!bankResp.ok || !bankData?.status || !Array.isArray(bankData.data)) break;
            const pageBanks = bankData.data as Array<Record<string, unknown>>;
            for (const bank of pageBanks) {
              const name = String(bank?.name || '').trim();
              const code = String(bank?.code || '').trim();
              if (!Boolean(bank?.active) || !name || !/^\d{1,12}$/.test(code) || seenBankCodes.has(code)) continue;
              seenBankCodes.add(code);
              discoveredBanks.push({ name, code });
            }
            if (pageBanks.length < 100) break;
          }
          if (discoveredBanks.length) {
            cachedPaystackBanks = { fetchedAt: Date.now(), banks: discoveredBanks };
          }
        }

        const lowerBank = bankName.toLowerCase();
        const foundBank = (cachedPaystackBanks?.banks || []).find((b) => {
          const bn = b.name.toLowerCase();
          return (
            bn === lowerBank ||
            bn.includes(lowerBank) ||
            lowerBank.includes(bn) ||
            (lowerBank.includes('opay') && bn.includes('opay')) ||
            (lowerBank.includes('palmpay') && bn.includes('palmpay')) ||
            (lowerBank.includes('moniepoint') && bn.includes('moniepoint')) ||
            (lowerBank.includes('gtb') && bn.includes('guaranty')) ||
            (lowerBank.includes('uba') && bn.includes('united bank for africa'))
          );
        });
        if (foundBank) {
          bankCode = foundBank.code;
        }
      }

      if (!bankCode) {
        res.status(400).json({
          authenticated: false,
          error: `Could not match bank "${bankName}" to a valid Paystack Nigerian bank code.`,
        });
        return;
      }

      // 2. Authenticate Account Number & Account Name directly against Paystack Bank Resolve API
      const resolveResp = await fetch(
        `https://api.paystack.co/bank/resolve?account_number=${encodeURIComponent(
          accountNumber
        )}&bank_code=${encodeURIComponent(bankCode)}`,
        {
          headers: { Authorization: `Bearer ${secretKey}` },
        }
      );
      const resolveData = await resolveResp.json();

      if (!resolveResp.ok || !resolveData?.status || !resolveData?.data?.account_name) {
        res.status(400).json({
          authenticated: false,
          error:
            resolveData?.message ||
            `Paystack could not authenticate account ${accountNumber} at ${bankName || bankCode}.`,
        });
        return;
      }

      const verifiedAccountName = String(resolveData.data.account_name).trim();

      if (!doesAccountNameMatch(submittedAccountName, verifiedAccountName)) {
        res.status(400).json({
          authenticated: false,
          verifiedAccountName,
          submittedAccountName,
          error: `Account name mismatch! Paystack authenticated account ${accountNumber} as "${verifiedAccountName}", which does not match "${submittedAccountName}".`,
        });
        return;
      }

      // 3. Create Paystack Transfer Recipient & Initiate Paystack Transfer Disbursement
      let recipientCode = '';
      // Verifying a beneficiary is not a payout. Never report money as settled
      // until Paystack returns an explicit successful transfer status.
      let transferStatus = 'recipient_verified';
      let transferMessage = 'Beneficiary verified; no completed transfer has been confirmed.';
      let transferReference = String(reference || `KFX_TRF_${Date.now()}`);

      const recipientResp = await fetch('https://api.paystack.co/transferrecipient', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'nuban',
          name: verifiedAccountName,
          account_number: accountNumber,
          bank_code: bankCode,
          currency: 'NGN',
        }),
      });
      const recipientData = await recipientResp.json();

      if (!recipientResp.ok || !recipientData?.status || !recipientData?.data?.recipient_code) {
        transferStatus = 'recipient_creation_failed';
        transferMessage = String(recipientData?.message || 'Paystack could not create the payout recipient. No transfer was initiated.');
      } else {
        recipientCode = String(recipientData.data.recipient_code);
        const koboAmount = Math.round(requestedAmountNaira * 100);

        const transferResp = await fetch('https://api.paystack.co/transfer', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            source: 'balance',
            amount: koboAmount,
            recipient: recipientCode,
            reason: `Kamweflex Artist Payout (${txId || transferReference})`,
          }),
        });
        const transferData = await transferResp.json();
        if (transferResp.ok && transferData?.status) {
          transferStatus = String(transferData.data?.status || 'pending').toLowerCase();
          transferReference = String(transferData.data?.reference || transferReference);
          transferMessage = String(transferData.message || 'Transfer accepted by Paystack; awaiting final status.');
        } else {
          transferStatus = 'transfer_failed';
          transferMessage = String(transferData?.message || 'Paystack did not accept the transfer.');
        }
      }

      res.json({
        authenticated: true,
        verifiedAccountName,
        accountNumber,
        bankCode,
        bankName,
        recipientCode,
        transferStatus,
        transferMessage,
        transferReference,
        payoutConfirmed: transferStatus === 'success',
      });
    } catch (err) {
      res.status(500).json({
        authenticated: false,
        error: err instanceof Error ? err.message : 'Paystack disbursement authentication failed.',
      });
    }
  });

  // 4.4 Website Visitor Analytics & Live Presence Heartbeat API (Online right now + Day / Week / Month / Year)
  app.post('/api/analytics/visit', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const body = req.body || {};
    const visitorId = String(body.visitorId || body.userId || '').trim().slice(0, 120);
    const clientId = String(body.clientId || visitorId || '').trim().slice(0, 128);
    const userId = String(body.userId || 'guest').trim().slice(0, 128);

    if (visitorId) {
      recordVisitorActivity(visitorId);
    }

    let commandsToDeliver: QueuedOnlineCommand[] = [];
    if (clientId) {
      if (body.disconnect === true) {
        activeHttpSessions.delete(clientId);
        pendingHttpCommands.delete(clientId);
      } else {
        const now = Date.now();
        const prev = activeHttpSessions.get(clientId);
        activeHttpSessions.set(clientId, {
          clientId,
          visitorId: visitorId || clientId,
          userId: userId || 'guest',
          userName: String(body.userName || (userId !== 'guest' ? 'Kamweflex Member' : 'Guest Listener')).slice(0, 120),
          ...(typeof body.avatarUrl === 'string' && body.avatarUrl.trim()
            ? { avatarUrl: body.avatarUrl.trim().slice(0, 2000) }
            : {}),
          role: String(body.userRole || body.role || (userId !== 'guest' ? 'listener' : 'guest')).slice(0, 24),
          activePage: String(body.activePage || 'home').slice(0, 64),
          inCall: Boolean(body.inCall),
          ...(typeof body.callMode === 'string' && body.callMode
            ? { callMode: body.callMode.slice(0, 24) }
            : {}),
          ...(typeof body.listeningTrackTitle === 'string' && body.listeningTrackTitle
            ? { listeningTrackTitle: body.listeningTrackTitle.slice(0, 180) }
            : {}),
          ...(typeof body.listeningArtistName === 'string' && body.listeningArtistName
            ? { listeningArtistName: body.listeningArtistName.slice(0, 140) }
            : {}),
          connectedAtMs: prev?.connectedAtMs || now,
          lastSeenMs: now,
        });

        commandsToDeliver = pendingHttpCommands.get(clientId) || [];
        if (commandsToDeliver.length > 0) {
          pendingHttpCommands.delete(clientId);
        }
      }
      broadcast('presence:updated', computePresenceSummary());
    }

    let authorizedAdminRoster = false;
    if (body.includeRoster === true) {
      const authHeader = String(req.headers.authorization || '');
      const match = authHeader.match(/^Bearer\s+(.+)$/i);
      if (match?.[1]) {
        try {
          const token = match[1].trim();
          const verified = await verifyFirebaseIdToken(token, appletFirebaseConfig.projectId);
          const role = await resolveCallerRole(
            appletFirebaseConfig,
            verified.uid,
            verified.email,
            verified.emailVerified,
            token
          );
          authorizedAdminRoster = Boolean(role);
        } catch {
          authorizedAdminRoster = false;
        }
      }
    }

    const summary = computePresenceSummary();
    res.json({
      ok: true,
      wsSupported: Boolean(!serverless && wss),
      ...summary,
      presence: summary,
      ...(commandsToDeliver.length > 0 ? { pendingCommands: commandsToDeliver } : {}),
      ...(authorizedAdminRoster ? { onlineUsers: getOnlineUsersRoster() } : {}),
    });
  });

  app.get('/api/analytics/visitors', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const summary = computePresenceSummary();
    res.json({ ok: true, wsSupported: Boolean(!serverless && wss), ...summary, presence: summary });
  });

  // 4.5 Dynamic Kamweflex AI Agent + Direct Voice Chat (Answers ALL Website Questions; Exact 'Not allowed.' Refusal)
  const ADMIN_PRIVACY_PROHIBITION_REPLY = 'Not allowed.';

  function isRestrictedAdminOrCoinShareQuestion(rawText: string): boolean {
    const q = String(rawText || '').toLowerCase();
    if (!q) return false;

    const adminFeaturePatterns = [
      /\badmin\b/,
      /\badministrator\b/,
      /\bsuper\s*admin\b/,
      /\bmoderator\b/,
      /\bauditor\b/,
      /\bmaster\s*control/,
      /\bteam\s*&\s*admin/,
      /\baudit\s*log/,
      /\bcontrol\s*dashboard\b/,
      /\bmoderation\s*panel\b/,
      /\brepair\s*media\s*tab\b/,
    ];

    const coinSharePatterns = [
      /\b(admin|platform|website|owner|company|ceo|house)\b[\s\S]{0,40}\b(share|cut|split|commission|percentage|percent|profit|revenue)\b/,
      /\b(share|cut|split|commission|percentage|percent|profit|revenue)\b[\s\S]{0,40}\b(of\s*coin|km\s*coin|coins|admin|platform|owner|website)\b/,
      /\bwhere\s+(do|does)\s+the\s+(rest|remaining|other)\s+(of\s+the\s+)?coins?\s+go\b/,
      /\bwho\s+(gets|keeps|takes|receives)\s+the\s+(rest|remaining|other|difference)\b/,
      /\bhow\s+(much|many\s+coins?)\s+does\s+(kamweflex|the\s+platform|the\s+website|the\s+owner|the\s+ceo)\s+(get|keep|take|make|earn)\b/,
    ];

    return (
      adminFeaturePatterns.some((rx) => rx.test(q)) ||
      coinSharePatterns.some((rx) => rx.test(q))
    );
  }

  function containsRestrictedAdminLeak(replyText: string): boolean {
    const r = String(replyText || '').toLowerCase();
    return (
      /\badmin\s*(dashboard|panel|control|feature|tab|scope|share|cut|commission|wallet|earning|prohibit)/i.test(r) ||
      /\bsuper\s*admin\b/i.test(r) ||
      /\bmaster\s*controls?\b/i.test(r) ||
      /\b(platform|website|owner|admin)\s+(gets|keeps|takes|receives|earns)\s+\d+/i.test(r) ||
      /\bremaining\s+coins?\s+go\s+to\b/i.test(r)
    );
  }

  function buildInstantKamweflexGuideReply(
    question: string,
    manifest: Record<string, any> | undefined,
    livePresence: { activeListeners: number; syncParticipants: number }
  ): string {
    const q = question.toLowerCase();
    const econ = manifest?.kmCoinEconomy || {};
    const catalog = manifest?.catalog || {};
    const conversion = String(econ.conversionDisplay || '1 KM Coin = ₦1 Naira');
    const freeStreamEarn = econ.freeMusicStreamArtistEarn ?? 1;
    const freeVideoEarn = econ.freeVideoStreamArtistEarn ?? 2;
    const premStreamCost = econ.premiumMusicStreamCostCoins ?? 40;
    const premVideoCost = econ.premiumVideoStreamCostCoins ?? 60;
    const musicDownloadCost = econ.musicDownloadCostCoins ?? 25;
    const videoDownloadCost = econ.videoDownloadCostCoins ?? 40;
    const minWithdraw = econ.minWithdrawalCoins ?? 500;
    const freeUploadMode = String(econ.freeUploadMode || 'free');
    const stdMusicUploadFee = econ.standardMusicUploadFeeCoins ?? 0;
    const stdVideoUploadFee = econ.standardVideoUploadFeeCoins ?? 0;
    const premMusicUploadFee = econ.premiumMusicUploadFeeCoins ?? 250;
    const premVideoUploadFee = econ.premiumVideoUploadFeeCoins ?? 400;

    const hasGreeting =
      /\b(hello|hi|hey|greetings|welcome|good\s*(morning|afternoon|evening|day)|how\s+are\s+you|how\s+far|wassup|who\s+are\s+you)\b/.test(
        q
      );

    const parts: string[] = [];

    if (
      /\b(owners?|founders?|co-founders?|cofounders?|ceo|farauwa|zira|chipa|who\s+(created|owns|founded|started|built|made|runs|leads))\b/.test(
        q
      ) ||
      /\bcreators?\s+of\s+(the\s+)?(website|platform|app|kamweflex)\b/.test(q) ||
      /\bwho\s+(is|are)\s+the\s+creators?\b/.test(q)
    ) {
      parts.push('Farauwa Zira Chipa is the co-founder, CEO, and the owner of Kamweflex.');
    }

    if (
      /\b(notification|lock\s*screen|minimized?\s+app|phone\s+top|status\s*bar|background\s+play|next\s+pause|previous)\b/.test(
        q
      )
    ) {
      parts.push(
        'When music or video is playing on Kamweflex and you minimize the app on your phone, drag down your phone notification bar from the top to tap Previous, Pause or Play, and Next.'
      );
    }

    if (/\b(become\s+an?\s+artist|verify|verification|artist\s+accounts?|upgrade|profiles?)\b/.test(q)) {
      parts.push(
        'New accounts on Kamweflex start as Music Listeners. Open your organized Profile at the top right to check your KFX Wallet, messages, security settings, or submit an Artist Activation Request to upload 320kbps MP3 songs & HD music videos and earn KM Coins.'
      );
    }

    if (/\b(km\b|k\s*m\b|kamwe\s*coins?|what\s+is\s+km|what\s+does\s+km)\b/.test(q)) {
      parts.push(
        'KM of Kamwe Coin is called "K M" — the official reward and creator currency on Kamweflex.'
      );
    }

    if (/\b(repairs?|repair\s+style|wrong\s+genre|wrong\s+style|re-?categoriz|replace\s+media|fix\s+audio|fix\s+video|broken\s+audio)\b/.test(q)) {
      parts.push(
        'In their media management section ("My Releases"), artists can use the "Repair Style" tool to instantly re-categorize any song or video if they selected the wrong genre or style during upload, or submit a Repair Media request for audio, video, or cover art while keeping all streams, downloads, and K M Coin royalties intact.'
      );
    }

    if (/\b(uploads?|uploading|post\s+songs?|publish|mp3s?|mp4s?|permanent|forever|free\s+music)\b/.test(q)) {
      const stdText =
        freeUploadMode === 'disabled'
          ? 'Standard Free Upload is currently paused (Premium uploads are open).'
          : freeUploadMode === 'paid'
          ? `Standard Upload currently costs ${stdMusicUploadFee} K M Coins for music and ${stdVideoUploadFee} K M Coins for video.`
          : 'Standard Upload is currently FREE (0 K M Coins) for verified artists!';
      parts.push(
        `Verified artists can upload both Music (MP3/WAV) and HD Videos (MP4/WebM) from their Artist Dashboard or Quick Upload modal. ${stdText} Free uploaded music earns the artist 1 K M Coin per 100 plays silently in the background, while Premium releases (${premMusicUploadFee} K M Coins for music or ${premVideoUploadFee} K M Coins for video) remain permanent forever on Kamweflex!`
      );
    }

    if (
      /\b(withdraw|withdrawals?|payouts?|cash\s*out|banks?|paystack|deposits?|wallets?|funds?|buy\s+coins?|naira|rates?|convert|conversion|coins?|100\s*plays?|per\s+100)\b/.test(
        q
      )
    ) {
      parts.push(
        `On Kamweflex, KM of Kamwe Coin is called "K M", and the live conversion rate is ${conversion}. Listeners and artists can fund their wallet instantly via Paystack NGN checkout. Verified artists earn 1 K M Coin per 100 plays on Free releases (credited silently in the background), plus Premium stream/download royalties and Live Broadcast gifts, and can withdraw to any Nigerian bank starting from ${minWithdraw} K M Coins.`
      );
    }

    if (
      /\b(live|broadcast|stream|video\s+calls?|voice\s+calls?|voice\s+notes?|private\s+calls?|private\s+chats?)\b/.test(
        q
      )
    ) {
      parts.push(
        `Open Live Broadcasting on Kamweflex to watch verified artists go live in a swipeable vertical feed with real-time comments, reactions, and virtual K M Coin gifts, or open Private Chat for 1-on-1 text messaging, Voice Notes, Video Calls, Voice Calls, and gifting.`
      );
    }

    if (/\b(videos?|watch|theater|movies?|clips?)\b/.test(q)) {
      parts.push(
        `Open the Videos section on Kamweflex to watch HD African & Naija music videos. Free videos stream for free and credit artists 1 KM Coin per 100 plays in the background, while Permanent Premium videos unlock across 25%/50%/75%/100% milestones (${premVideoCost} KM Coins total, with free unlimited replays once 100% unlocked) or download for ${videoDownloadCost} KM Coins.`
      );
    }

    if (
      /\b(styles?|genres?|sections?|ranks?|ranking|charts?|grid|list|empty|hide|hidden|appear|amapiano|afrobeats|gospel|michika|hip-hop|naija)\b/.test(
        q
      )
    ) {
      const activeStyles = Array.isArray(catalog.activeHomepageStyles)
        ? catalog.activeHomepageStyles.map((s: any) => s.style).filter(Boolean).join(', ')
        : '';
      parts.push(
        `On the Kamweflex homepage, styles without any content are automatically hidden, and any style with published content (${
          activeStyles || 'Hit Music, Afrobeats, Amapiano, Gospel, and custom genres'
        }) automatically appears with its own ranked section! Switch between Grid and List view (with full details next to the album art on the right), or click any style heading to open its dedicated ranked page.`
      );
    }

    if (/\b(spotify|playlists?|import)\b/.test(q)) {
      parts.push(
        'In the Spotify Hub on Kamweflex, you can stream curated Naija & Afrobeats playlists, paste any Spotify track, album, or playlist link to play immediately, or build personal Kamweflex playlists directly inside the Music Player.'
      );
    }

    if (/\b(search|find|suggest|suggestions?|filter|debounc)\b/.test(q)) {
      parts.push(
        'Use the Kamweflex Search bar at the top or on the homepage for real-time debounced suggestions and relevance-ranked results across Matching Artists, Top Ranked Songs & HD Videos, and active Styles.'
      );
    }

    if (
      /\b(pulse|hot\s*5|top\s*5|top\s+ranked|ranked\s+songs?|#1|number\s*1|number\s+one|shuffle|trending|popular|best\s+songs?|top\s+songs?|top\s+tracks?)\b/.test(
        q
      )
    ) {
      const topReleases = Array.isArray(catalog.topRankedReleases)
        ? catalog.topRankedReleases
        : Array.isArray(manifest?.topRankedTracks)
        ? manifest.topRankedTracks
        : [];
      const topList = topReleases
        .slice(0, 3)
        .map((t: any, idx: number) => `#${t.rank || idx + 1} "${t.title}" by ${t.artistName}`)
        .join(', ');
      parts.push(
        `On the Kamweflex Pulse Official Top 5 Hot Releases chart${
          topList ? `, the top ranked releases right now are ${topList}` : ''
        }. You can play the #1 hit in one tap or press "Shuffle Vibe" on the homepage for instant discovery!`
      );
    }

    if (/\b(top\s+artists?|trending\s+artists?|featured\s+artists?|popular\s+artists?)\b/.test(q)) {
      const topArtists = Array.isArray(catalog.trendingArtists)
        ? catalog.trendingArtists
            .slice(0, 5)
            .map((a: any) => `${a.artistName} (${a.genre})`)
            .join(', ')
        : '';
      if (topArtists) {
        parts.push(`Trending artists spotlighted on Kamweflex include ${topArtists}.`);
      }
    }

    if (
      /\b(downloads?|premium|streams?|streaming|play|cards?|album\s*art|lyrics|how\s+does\s+kamweflex\s+work)\b/.test(
        q
      ) &&
      parts.length === 0
    ) {
      parts.push(
        `Click anywhere on any Music or Video Card to display very large artist album art (with full-screen zoom), credits, streams, downloads, and lyrics! Free songs stream at 320kbps and earn the artist 1 KM Coin per 100 plays silently in the background. Premium releases stay permanent forever on Kamweflex, unlock across 25/50/75/100% milestones (${premStreamCost} KM Coins total, then free replays forever!), and MP3 downloads are ${musicDownloadCost} KM Coins.`
      );
    }

    if (hasGreeting && parts.length > 0) {
      return `Hello! Welcome to Kamweflex. ${parts.join(' ')}`;
    }

    if (hasGreeting && parts.length === 0) {
      return `Hello! Welcome to Kamweflex! I am the official Kamweflex AI Guide (with text and real-time voice chat). We currently have ${
        catalog.approvedMusicTracks ?? 'multiple'
      } music tracks and ${
        catalog.approvedVideos ?? 'HD'
      } music videos live (${conversion}). Ask me anything about streaming, albums, personal playlists, top hits, artist verification, Free & Permanent Premium uploads, KFX Wallet payouts, Spotify Hub, or Live Broadcasting!`;
    }

    if (parts.length > 0) {
      return parts.join(' ');
    }

    return `Kamweflex (kamweflex.com) is Nigeria & Africa's music and HD video streaming platform founded and led by Farauwa Zira Chipa (co-founder, CEO, and owner). Browse active style sections, Albums, and Playlists in Grid or List view, explore the Top 5 Pulse Chart & Creators Spotlight, watch Live Broadcasts, or get verified as an Artist!`;
  }

  const initialGeminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const geminiClient = initialGeminiKey
    ? new GoogleGenAI({
        apiKey: initialGeminiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

  function getServerGeminiInstance(): GoogleGenAI | null {
    if (geminiClient) return geminiClient;
    const runtimeKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!runtimeKey) return null;
    return new GoogleGenAI({
      apiKey: runtimeKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  // ============================================================================
  // ============================================================================
  // KAMWEFLEX AI-POWERED LYRICS SYNC & ADVANCED KARAOKE CONTROL PANEL BACKEND
  // ============================================================================
  type ServerKaraokeChargeMode = 'per_request' | 'per_song' | 'per_successful_sync';

  interface ServerKaraokeAiConfig {
    maxAudioMb: number;
    maxDurationSec: number;
    hourlyLimitEnabled: boolean;
    hourlyLimit: number;
    dailyLimitEnabled: boolean;
    dailyLimit: number;
    chargeCoinsEnabled: boolean;
    coinCost: number;
    chargeMode: ServerKaraokeChargeMode;
    freeForVerifiedArtists: boolean;
    freeTrialEnabled: boolean;
    freeTrialLimit: number;
    failedRequestRefund: boolean;
    requireApproval: boolean;
    updatedBy?: string;
    updatedByName?: string;
    updatedAtIso?: string;
  }

  const DEFAULT_SERVER_KARAOKE_AI_CONFIG: ServerKaraokeAiConfig = {
    maxAudioMb: Math.max(1, Math.min(200, Number(process.env.AI_SYNC_MAX_AUDIO_MB || 25))),
    maxDurationSec: Math.max(15, Math.min(7200, Number(process.env.AI_SYNC_MAX_DURATION_SEC || 600))),
    hourlyLimitEnabled: true,
    hourlyLimit: Math.max(1, Math.min(1000, Number(process.env.AI_SYNC_HOURLY_LIMIT || 12))),
    dailyLimitEnabled: true,
    dailyLimit: Math.max(1, Math.min(5000, Number(process.env.AI_SYNC_DAILY_LIMIT || 40))),
    chargeCoinsEnabled:
      String(process.env.AI_SYNC_CHARGE_COINS_ENABLED || 'false').toLowerCase() === 'true',
    coinCost: 10,
    chargeMode: 'per_successful_sync',
    freeForVerifiedArtists: false,
    freeTrialEnabled: true,
    freeTrialLimit: 2,
    failedRequestRefund: true,
    requireApproval: true,
  };

  function sanitizeKaraokeAiConfig(raw: Record<string, unknown> | null | undefined): ServerKaraokeAiConfig {
    const src = raw && typeof raw === 'object' ? raw : {};
    const num = (v: unknown, fallback: number, min: number, max: number) => {
      const parsed = Number(v);
      if (!Number.isFinite(parsed)) return fallback;
      return Math.max(min, Math.min(max, parsed));
    };
    const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
    const modeRaw = String(src.chargeMode || DEFAULT_SERVER_KARAOKE_AI_CONFIG.chargeMode);
    const chargeMode: ServerKaraokeChargeMode =
      modeRaw === 'per_request' || modeRaw === 'per_song' || modeRaw === 'per_successful_sync'
        ? modeRaw
        : DEFAULT_SERVER_KARAOKE_AI_CONFIG.chargeMode;

    return {
      maxAudioMb: Number(num(src.maxAudioMb, DEFAULT_SERVER_KARAOKE_AI_CONFIG.maxAudioMb, 1, 200).toFixed(1)),
      maxDurationSec: Math.round(
        num(src.maxDurationSec, DEFAULT_SERVER_KARAOKE_AI_CONFIG.maxDurationSec, 15, 7200)
      ),
      hourlyLimitEnabled: bool(src.hourlyLimitEnabled, DEFAULT_SERVER_KARAOKE_AI_CONFIG.hourlyLimitEnabled),
      hourlyLimit: Math.round(num(src.hourlyLimit, DEFAULT_SERVER_KARAOKE_AI_CONFIG.hourlyLimit, 1, 2000)),
      dailyLimitEnabled: bool(src.dailyLimitEnabled, DEFAULT_SERVER_KARAOKE_AI_CONFIG.dailyLimitEnabled),
      dailyLimit: Math.round(num(src.dailyLimit, DEFAULT_SERVER_KARAOKE_AI_CONFIG.dailyLimit, 1, 10000)),
      chargeCoinsEnabled: bool(src.chargeCoinsEnabled, DEFAULT_SERVER_KARAOKE_AI_CONFIG.chargeCoinsEnabled),
      coinCost: Number(num(src.coinCost, DEFAULT_SERVER_KARAOKE_AI_CONFIG.coinCost, 0, 100000).toFixed(2)),
      chargeMode,
      freeForVerifiedArtists: bool(
        src.freeForVerifiedArtists,
        DEFAULT_SERVER_KARAOKE_AI_CONFIG.freeForVerifiedArtists
      ),
      freeTrialEnabled: bool(src.freeTrialEnabled, DEFAULT_SERVER_KARAOKE_AI_CONFIG.freeTrialEnabled),
      freeTrialLimit: Math.round(
        num(src.freeTrialLimit, DEFAULT_SERVER_KARAOKE_AI_CONFIG.freeTrialLimit, 0, 500)
      ),
      failedRequestRefund: bool(
        src.failedRequestRefund,
        DEFAULT_SERVER_KARAOKE_AI_CONFIG.failedRequestRefund
      ),
      requireApproval: bool(src.requireApproval, DEFAULT_SERVER_KARAOKE_AI_CONFIG.requireApproval),
      ...(typeof src.updatedBy === 'string' && src.updatedBy ? { updatedBy: src.updatedBy } : {}),
      ...(typeof src.updatedByName === 'string' && src.updatedByName
        ? { updatedByName: src.updatedByName }
        : {}),
      ...(typeof src.updatedAtIso === 'string' && src.updatedAtIso
        ? { updatedAtIso: src.updatedAtIso }
        : {}),
    };
  }

  function decodeFirestoreValue(val: Record<string, unknown> | undefined): unknown {
    if (!val || typeof val !== 'object') return undefined;
    if ('stringValue' in val) return String(val.stringValue ?? '');
    if ('booleanValue' in val) return Boolean(val.booleanValue);
    if ('integerValue' in val) return Number(val.integerValue);
    if ('doubleValue' in val) return Number(val.doubleValue);
    if ('nullValue' in val) return null;
    if ('arrayValue' in val) {
      const arrObj = val.arrayValue as { values?: Array<Record<string, unknown>> } | undefined;
      return Array.isArray(arrObj?.values) ? arrObj!.values.map((v) => decodeFirestoreValue(v)) : [];
    }
    if ('mapValue' in val) {
      const mapObj = val.mapValue as { fields?: Record<string, Record<string, unknown>> } | undefined;
      const out: Record<string, unknown> = {};
      if (mapObj?.fields) {
        for (const [k, v] of Object.entries(mapObj.fields)) {
          out[k] = decodeFirestoreValue(v);
        }
      }
      return out;
    }
    return undefined;
  }

  let cachedKaraokeConfig: ServerKaraokeAiConfig = { ...DEFAULT_SERVER_KARAOKE_AI_CONFIG };
  let cachedKaraokeConfigFetchedAtMs = 0;

  async function getLiveKaraokeAiConfig(forceRefresh = false): Promise<ServerKaraokeAiConfig> {
    const now = Date.now();
    if (!forceRefresh && now - cachedKaraokeConfigFetchedAtMs < 5000) {
      return cachedKaraokeConfig;
    }
    const { projectId, firestoreDatabaseId, apiKey } = appletFirebaseConfig;
    if (!projectId || !apiKey) {
      return cachedKaraokeConfig;
    }
    try {
      const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(
        firestoreDatabaseId
      )}/documents/settings/karaoke-ai-config?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(docUrl, { signal: AbortSignal.timeout(5000) });
      cachedKaraokeConfigFetchedAtMs = now;
      if (resp.status === 404) {
        cachedKaraokeConfig = { ...DEFAULT_SERVER_KARAOKE_AI_CONFIG };
        return cachedKaraokeConfig;
      }
      if (!resp.ok) {
        return cachedKaraokeConfig;
      }
      const json = (await resp.json()) as { fields?: Record<string, Record<string, unknown>> };
      const fields = json.fields || {};
      const payloadMap = (decodeFirestoreValue(fields.payload) || {}) as Record<string, unknown>;
      const updatedBy = decodeFirestoreValue(fields.updatedBy);
      const updatedByName = decodeFirestoreValue(fields.updatedByName) ?? payloadMap.updatedByName;
      const updatedAtIso = decodeFirestoreValue(fields.updatedAtIso) ?? payloadMap.updatedAtIso;
      cachedKaraokeConfig = sanitizeKaraokeAiConfig({
        ...payloadMap,
        ...(typeof updatedBy === 'string' ? { updatedBy } : {}),
        ...(typeof updatedByName === 'string' ? { updatedByName } : {}),
        ...(typeof updatedAtIso === 'string' ? { updatedAtIso } : {}),
      });
      return cachedKaraokeConfig;
    } catch {
      return cachedKaraokeConfig;
    }
  }

  // Persistent Telemetry & Per-Artist Usage Policies (uploads/karaoke_ai_telemetry.json)
  interface ServerTelemetrySyncEvent {
    id: string;
    timestampMs: number;
    timestampIso: string;
    artistId: string;
    artistName: string;
    songId: string;
    trackTitle: string;
    isAdminRun: boolean;
    countedAgainstQuota: boolean;
    success: boolean;
    processingTimeMs: number;
    audioDurationSec: number;
    apiCalls: number;
    estimatedCostUsd: number;
    coinsCharged: number;
    coinsRefunded: number;
    paymentTxId?: string;
    refundTxId?: string;
    errorCode?: string;
    errorCategory?: 'rate_limit' | 'audio_processing' | 'ai_provider' | 'auth_validation';
    errorMessage?: string;
  }

  interface ServerArtistAiPolicy {
    artistId: string;
    artistName: string;
    suspended: boolean;
    suspendReason: string;
    bonusRequests: number;
    customHourlyLimit: number | null;
    customDailyLimit: number | null;
    freeTrialUsed: number;
    chargedSongIds: string[];
    updatedAtIso: string;
    updatedByName: string;
  }

  interface KaraokeTelemetryStore {
    events: ServerTelemetrySyncEvent[];
    artistPolicies: Record<string, ServerArtistAiPolicy>;
    usedPaymentTxIds: string[];
    lastConnectionTest: {
      testedAtIso: string;
      ok: boolean;
      latencyMs: number;
      message: string;
      testedBy?: string;
    } | null;
  }

  const karaokeTelemetryPath = path.join(uploadsDir, 'karaoke_ai_telemetry.json');

  function loadKaraokeTelemetryStore(): KaraokeTelemetryStore {
    try {
      if (fs.existsSync(karaokeTelemetryPath)) {
        const raw = JSON.parse(fs.readFileSync(karaokeTelemetryPath, 'utf8')) as Partial<KaraokeTelemetryStore>;
        return {
          events: Array.isArray(raw.events) ? raw.events.slice(-3000) : [],
          artistPolicies:
            raw.artistPolicies && typeof raw.artistPolicies === 'object' ? raw.artistPolicies : {},
          usedPaymentTxIds: Array.isArray(raw.usedPaymentTxIds) ? raw.usedPaymentTxIds.slice(-5000) : [],
          lastConnectionTest: raw.lastConnectionTest || null,
        };
      }
    } catch {
      // Fallback to fresh store
    }
    return {
      events: [],
      artistPolicies: {},
      usedPaymentTxIds: [],
      lastConnectionTest: null,
    };
  }

  const karaokeTelemetry: KaraokeTelemetryStore = loadKaraokeTelemetryStore();

  function saveKaraokeTelemetryStore(): void {
    try {
      if (karaokeTelemetry.events.length > 3000) {
        karaokeTelemetry.events = karaokeTelemetry.events.slice(-3000);
      }
      if (karaokeTelemetry.usedPaymentTxIds.length > 5000) {
        karaokeTelemetry.usedPaymentTxIds = karaokeTelemetry.usedPaymentTxIds.slice(-5000);
      }
      const tmpPath = `${karaokeTelemetryPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(karaokeTelemetry, null, 2), 'utf8');
      fs.renameSync(tmpPath, karaokeTelemetryPath);
    } catch {
      // Non-fatal persistence error
    }
  }

  function ensureArtistAiPolicy(artistId: string, artistNameHint = ''): ServerArtistAiPolicy {
    const existing = karaokeTelemetry.artistPolicies[artistId];
    if (existing) {
      if (artistNameHint && (!existing.artistName || existing.artistName === 'Artist')) {
        existing.artistName = artistNameHint;
      }
      return existing;
    }
    const created: ServerArtistAiPolicy = {
      artistId,
      artistName: artistNameHint || 'Artist',
      suspended: false,
      suspendReason: '',
      bonusRequests: 0,
      customHourlyLimit: null,
      customDailyLimit: null,
      freeTrialUsed: 0,
      chargedSongIds: [],
      updatedAtIso: new Date().toISOString(),
      updatedByName: 'System Default',
    };
    karaokeTelemetry.artistPolicies[artistId] = created;
    return created;
  }

  // Active job deduplication registry keyed by songId (prevents duplicate concurrent AI syncs on the same song)
  const activeAiSyncJobs = new Map<
    string,
    {
      songId: string;
      artistId: string;
      trackTitle: string;
      startedAtMs: number;
      abortCtrl: AbortController;
    }
  >();

  function getArtistAiSyncQuota(
    uid: string,
    cfg: ServerKaraokeAiConfig
  ): {
    hourlyUsed: number;
    hourlyLimit: number;
    hourlyLimitEnabled: boolean;
    hourlyRemaining: number;
    dailyUsed: number;
    dailyLimit: number;
    dailyLimitEnabled: boolean;
    dailyRemaining: number;
    bonusRequestsRemaining: number;
  } {
    const now = Date.now();
    const dayAgo = now - 24 * 3600_000;
    const hourAgo = now - 3600_000;
    const policy = ensureArtistAiPolicy(uid);

    let hourlyUsed = 0;
    let dailyUsed = 0;
    for (let i = karaokeTelemetry.events.length - 1; i >= 0; i -= 1) {
      const ev = karaokeTelemetry.events[i];
      if (ev.timestampMs <= dayAgo) break;
      if (ev.artistId === uid && ev.countedAgainstQuota) {
        dailyUsed += 1;
        if (ev.timestampMs > hourAgo) {
          hourlyUsed += 1;
        }
      }
    }

    const effectiveHourlyLimit = cfg.hourlyLimitEnabled
      ? policy.customHourlyLimit !== null && policy.customHourlyLimit >= 0
        ? policy.customHourlyLimit
        : cfg.hourlyLimit
      : 999999;

    const effectiveDailyLimit = cfg.dailyLimitEnabled
      ? policy.customDailyLimit !== null && policy.customDailyLimit >= 0
        ? policy.customDailyLimit
        : cfg.dailyLimit
      : 999999;

    const bonus = Math.max(0, Math.round(policy.bonusRequests || 0));

    return {
      hourlyUsed,
      hourlyLimit: cfg.hourlyLimitEnabled ? effectiveHourlyLimit : 0,
      hourlyLimitEnabled: cfg.hourlyLimitEnabled,
      hourlyRemaining: cfg.hourlyLimitEnabled
        ? Math.max(0, effectiveHourlyLimit + bonus - hourlyUsed)
        : 999999,
      dailyUsed,
      dailyLimit: cfg.dailyLimitEnabled ? effectiveDailyLimit : 0,
      dailyLimitEnabled: cfg.dailyLimitEnabled,
      dailyRemaining: cfg.dailyLimitEnabled
        ? Math.max(0, effectiveDailyLimit + bonus - dailyUsed)
        : 999999,
      bonusRequestsRemaining: bonus,
    };
  }

  async function verifyFirebaseIdTokenOnServer(idToken: string): Promise<{
    uid: string;
    email: string;
    emailVerified: boolean;
  } | null> {
    const cleanToken = String(idToken || '').trim();
    if (!cleanToken || !appletFirebaseConfig.apiKey) return null;
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
          appletFirebaseConfig.apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: cleanToken }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
      };
      const user = data?.users?.[0];
      if (!user?.localId) return null;
      return {
        uid: String(user.localId),
        email: String(user.email || '').toLowerCase(),
        emailVerified: Boolean(user.emailVerified),
      };
    } catch {
      return null;
    }
  }

  async function verifyAdminOnServer(idToken: string): Promise<{
    uid: string;
    email: string;
    displayName: string;
    isSuperAdmin: boolean;
  } | null> {
    const verified = await verifyFirebaseIdTokenOnServer(idToken);
    if (!verified) return null;
    if (verified.email === 'davidfarauwa1@gmail.com' && verified.emailVerified) {
      return {
        uid: verified.uid,
        email: verified.email,
        displayName: 'Super Admin',
        isSuperAdmin: true,
      };
    }
    const { projectId, firestoreDatabaseId, apiKey } = appletFirebaseConfig;
    if (!projectId || !apiKey) return null;
    try {
      const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(
        firestoreDatabaseId
      )}/documents/admins/${encodeURIComponent(verified.uid)}?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(adminDocUrl, {
        headers: { Authorization: `Bearer ${idToken}` },
        signal: AbortSignal.timeout(6000),
      });
      if (!resp.ok) return null;
      const json = (await resp.json()) as { fields?: Record<string, Record<string, unknown>> };
      const f = json.fields || {};
      const role = String(decodeFirestoreValue(f.role) || '');
      const displayName = String(decodeFirestoreValue(f.displayName) || verified.email || 'Admin');
      const scopes = (decodeFirestoreValue(f.scopes) as unknown[]) || [];
      const hasLyricsScope =
        role === 'super_admin' ||
        scopes.some((s) => String(s) === 'lyrics_review' || String(s) === 'approval_moderation');
      if (!hasLyricsScope) return null;
      return {
        uid: verified.uid,
        email: verified.email,
        displayName,
        isSuperAdmin: role === 'super_admin',
      };
    } catch {
      return null;
    }
  }

  async function verifyAnyAdminOnServer(idToken: string): Promise<{
    uid: string;
    email: string;
    displayName: string;
    isSuperAdmin: boolean;
  } | null> {
    const verified = await verifyFirebaseIdTokenOnServer(idToken);
    if (!verified) return null;
    if (verified.email === 'davidfarauwa1@gmail.com' && verified.emailVerified) {
      return {
        uid: verified.uid,
        email: verified.email,
        displayName: 'Super Admin',
        isSuperAdmin: true,
      };
    }
    const { projectId, firestoreDatabaseId, apiKey } = appletFirebaseConfig;
    if (!projectId || !apiKey) return null;
    try {
      const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(
        firestoreDatabaseId
      )}/documents/admins/${encodeURIComponent(verified.uid)}?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(adminDocUrl, {
        headers: { Authorization: `Bearer ${idToken}` },
        signal: AbortSignal.timeout(5000),
      });
      if (resp.ok) {
        const json = (await resp.json()) as { fields?: Record<string, Record<string, unknown>> };
        const f = json.fields || {};
        const role = String(decodeFirestoreValue(f.role) || '');
        const displayName = String(decodeFirestoreValue(f.displayName) || verified.email || 'Admin');
        if (role) {
          return {
            uid: verified.uid,
            email: verified.email,
            displayName,
            isSuperAdmin: role === 'super_admin',
          };
        }
      }

      const userDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(
        firestoreDatabaseId
      )}/documents/users/${encodeURIComponent(verified.uid)}?key=${encodeURIComponent(apiKey)}`;
      const uResp = await fetch(userDocUrl, {
        headers: { Authorization: `Bearer ${idToken}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!uResp.ok) return null;
      const uJson = (await uResp.json()) as { fields?: Record<string, Record<string, unknown>> };
      const uFields = uJson.fields || {};
      if (String(decodeFirestoreValue(uFields.role) || '').toLowerCase() === 'admin') {
        return {
          uid: verified.uid,
          email: verified.email,
          displayName: String(decodeFirestoreValue(uFields.displayName) || verified.email || 'Admin'),
          isSuperAdmin: false,
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  async function resolveCallerRoleFromRequest(req: express.Request): Promise<{
    role: DocViewerRole;
    uid: string | null;
    displayName: string;
  }> {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) return { role: 'visitor', uid: null, displayName: 'Visitor' };

    const adminUser = await verifyAnyAdminOnServer(idToken);
    if (adminUser) {
      return { role: 'admin', uid: adminUser.uid, displayName: adminUser.displayName };
    }

    const verified = await verifyFirebaseIdTokenOnServer(idToken);
    if (!verified) return { role: 'visitor', uid: null, displayName: 'Visitor' };

    const { projectId, firestoreDatabaseId, apiKey } = appletFirebaseConfig;
    if (!projectId || !apiKey) {
      return { role: 'listener', uid: verified.uid, displayName: verified.email || 'Listener' };
    }
    try {
      const userDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(
        firestoreDatabaseId
      )}/documents/users/${encodeURIComponent(verified.uid)}?key=${encodeURIComponent(apiKey)}`;
      const uResp = await fetch(userDocUrl, {
        headers: { Authorization: `Bearer ${idToken}` },
        signal: AbortSignal.timeout(4000),
      });
      if (uResp.ok) {
        const uJson = (await uResp.json()) as { fields?: Record<string, Record<string, unknown>> };
        const f = uJson.fields || {};
        const rawRole = String(decodeFirestoreValue(f.role) || 'listener').toLowerCase();
        const name = String(decodeFirestoreValue(f.displayName) || verified.email || 'Member');
        if (rawRole === 'artist') {
          return { role: 'artist', uid: verified.uid, displayName: name };
        }
        return { role: 'listener', uid: verified.uid, displayName: name };
      }
    } catch {
      // Fallback safely to listener
    }
    return { role: 'listener', uid: verified.uid, displayName: verified.email || 'Listener' };
  }

  async function fetchArtistProfileInfoOnServer(
    idToken: string,
    uid: string
  ): Promise<{ artistVerified: boolean; artistName: string }> {
    const { projectId, firestoreDatabaseId, apiKey } = appletFirebaseConfig;
    if (!projectId || !apiKey) {
      return { artistVerified: false, artistName: 'Artist' };
    }
    try {
      const userDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(
        firestoreDatabaseId
      )}/documents/users/${encodeURIComponent(uid)}?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(userDocUrl, {
        headers: { Authorization: `Bearer ${idToken}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) return { artistVerified: false, artistName: 'Artist' };
      const json = (await resp.json()) as { fields?: Record<string, Record<string, unknown>> };
      const f = json.fields || {};
      const stageName = String(decodeFirestoreValue(f.stageName) || '').trim();
      const displayName = String(decodeFirestoreValue(f.displayName) || '').trim();
      return {
        artistVerified: Boolean(decodeFirestoreValue(f.artistVerified)),
        artistName: stageName || displayName || 'Artist',
      };
    } catch {
      return { artistVerified: false, artistName: 'Artist' };
    }
  }

  function evaluateArtistAiSyncPricing(params: {
    uid: string;
    isAdminUser: boolean;
    artistVerified: boolean;
    songId: string;
    cfg: ServerKaraokeAiConfig;
  }): {
    requiresCoinCharge: boolean;
    requiredCoins: number;
    chargeTiming: 'none' | 'pre_request' | 'post_success';
    chargeMode: ServerKaraokeChargeMode;
    pricingReason: string;
    consumesBonus: boolean;
    consumesFreeTrial: boolean;
    freeTrialRemaining: number;
    bonusRequestsRemaining: number;
  } {
    const policy = ensureArtistAiPolicy(params.uid);
    const freeTrialRemaining = params.cfg.freeTrialEnabled
      ? Math.max(0, params.cfg.freeTrialLimit - (policy.freeTrialUsed || 0))
      : 0;
    const bonusRemaining = Math.max(0, Math.round(policy.bonusRequests || 0));

    if (params.isAdminUser) {
      return {
        requiresCoinCharge: false,
        requiredCoins: 0,
        chargeTiming: 'none',
        chargeMode: params.cfg.chargeMode,
        pricingReason: 'Administrator execution — free',
        consumesBonus: false,
        consumesFreeTrial: false,
        freeTrialRemaining,
        bonusRequestsRemaining: bonusRemaining,
      };
    }
    if (!params.cfg.chargeCoinsEnabled || params.cfg.coinCost <= 0) {
      return {
        requiresCoinCharge: false,
        requiredCoins: 0,
        chargeTiming: 'none',
        chargeMode: params.cfg.chargeMode,
        pricingReason: 'AI Synchronization is currently free',
        consumesBonus: false,
        consumesFreeTrial: false,
        freeTrialRemaining,
        bonusRequestsRemaining: bonusRemaining,
      };
    }
    if (params.cfg.freeForVerifiedArtists && params.artistVerified) {
      return {
        requiresCoinCharge: false,
        requiredCoins: 0,
        chargeTiming: 'none',
        chargeMode: params.cfg.chargeMode,
        pricingReason: 'Free for Verified Artists',
        consumesBonus: false,
        consumesFreeTrial: false,
        freeTrialRemaining,
        bonusRequestsRemaining: bonusRemaining,
      };
    }
    if (bonusRemaining > 0) {
      return {
        requiresCoinCharge: false,
        requiredCoins: 0,
        chargeTiming: 'none',
        chargeMode: params.cfg.chargeMode,
        pricingReason: `Using Admin-granted bonus request (${bonusRemaining} remaining)`,
        consumesBonus: true,
        consumesFreeTrial: false,
        freeTrialRemaining,
        bonusRequestsRemaining: bonusRemaining,
      };
    }
    if (params.cfg.freeTrialEnabled && freeTrialRemaining > 0) {
      return {
        requiresCoinCharge: false,
        requiredCoins: 0,
        chargeTiming: 'none',
        chargeMode: params.cfg.chargeMode,
        pricingReason: `Free Trial active (${freeTrialRemaining} free sync${freeTrialRemaining === 1 ? '' : 's'} left)`,
        consumesBonus: false,
        consumesFreeTrial: true,
        freeTrialRemaining,
        bonusRequestsRemaining: bonusRemaining,
      };
    }
    if (
      params.cfg.chargeMode === 'per_song' &&
      params.songId &&
      policy.chargedSongIds.includes(params.songId)
    ) {
      return {
        requiresCoinCharge: false,
        requiredCoins: 0,
        chargeTiming: 'none',
        chargeMode: params.cfg.chargeMode,
        pricingReason: 'Already unlocked for this song (per-song pricing)',
        consumesBonus: false,
        consumesFreeTrial: false,
        freeTrialRemaining,
        bonusRequestsRemaining: bonusRemaining,
      };
    }

    const timing =
      params.cfg.chargeMode === 'per_successful_sync' ? 'post_success' : 'pre_request';
    return {
      requiresCoinCharge: true,
      requiredCoins: params.cfg.coinCost,
      chargeTiming: timing,
      chargeMode: params.cfg.chargeMode,
      pricingReason:
        params.cfg.chargeMode === 'per_song'
          ? `${params.cfg.coinCost} KM Coins once per song`
          : params.cfg.chargeMode === 'per_successful_sync'
          ? `${params.cfg.coinCost} KM Coins per completed sync`
          : `${params.cfg.coinCost} KM Coins per sync request`,
      consumesBonus: false,
      consumesFreeTrial: false,
      freeTrialRemaining,
      bonusRequestsRemaining: bonusRemaining,
    };
  }

  async function verifyLedgerCoinTxOnServer(params: {
    idToken: string;
    expectedUid: string;
    txId: string;
    expectedType: 'ai_lyrics_sync' | 'ai_lyrics_refund';
    minCoins?: number;
  }): Promise<{ ok: true; amountCoins: number } | { ok: false; error: string }> {
    const cleanTxId = String(params.txId || '').trim();
    if (!cleanTxId || !/^[a-zA-Z0-9_-]{4,128}$/.test(cleanTxId)) {
      return { ok: false, error: 'Missing or malformed KM Coin transaction reference.' };
    }
    if (
      params.expectedType === 'ai_lyrics_sync' &&
      karaokeTelemetry.usedPaymentTxIds.includes(cleanTxId)
    ) {
      return {
        ok: false,
        error: 'This KM Coin payment reference was already consumed by a previous AI Sync request.',
      };
    }

    const { projectId, firestoreDatabaseId, apiKey } = appletFirebaseConfig;
    if (!projectId || !apiKey) {
      return { ok: false, error: 'Unable to verify KM Coin ledger configuration.' };
    }

    try {
      const txUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(
        firestoreDatabaseId
      )}/documents/transactions/${encodeURIComponent(cleanTxId)}?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(txUrl, {
        headers: { Authorization: `Bearer ${params.idToken}` },
        signal: AbortSignal.timeout(7000),
      });
      if (!resp.ok) {
        return { ok: false, error: 'KM Coin payment transaction was not found in the ledger.' };
      }
      const json = (await resp.json()) as { fields?: Record<string, Record<string, unknown>> };
      const f = json.fields || {};
      const txUserId = String(decodeFirestoreValue(f.userId) || '');
      const txType = String(decodeFirestoreValue(f.type) || '');
      const txStatus = String(decodeFirestoreValue(f.status) || '');
      const amountCoins = Number(decodeFirestoreValue(f.amountCoins) || 0);

      if (txUserId !== params.expectedUid) {
        return { ok: false, error: 'KM Coin transaction belongs to a different user account.' };
      }
      if (txType !== params.expectedType || txStatus !== 'completed') {
        return { ok: false, error: 'KM Coin transaction type or completion status is invalid.' };
      }
      if (typeof params.minCoins === 'number' && amountCoins + 0.01 < params.minCoins) {
        return {
          ok: false,
          error: `Insufficient KM Coins paid (${amountCoins} paid vs ${params.minCoins} required).`,
        };
      }
      return { ok: true, amountCoins };
    } catch {
      return { ok: false, error: 'Temporary network error verifying KM Coin transaction.' };
    }
  }

  async function verifyArtistSongOwnershipOnServer(
    idToken: string,
    verifiedUser: { uid: string; email: string },
    songId: string
  ): Promise<
    | {
        ok: true;
        isAdmin: boolean;
        uploaderId: string;
        trackAudioUrl: string;
        trackStoragePath: string;
        trackTitle: string;
        artistName: string;
        trackDurationRaw: string;
        mediaType: string;
      }
    | { ok: false; status: number; error: string }
  > {
    const cleanSongId = String(songId || '').trim();
    if (!cleanSongId || !/^[a-zA-Z0-9_-]{2,128}$/.test(cleanSongId)) {
      return { ok: false, status: 400, error: 'Invalid song ID selected.' };
    }
    if (cleanSongId.startsWith('seed-')) {
      return {
        ok: false,
        status: 403,
        error: 'Built-in showcase tracks cannot be modified. Select one of your uploaded songs.',
      };
    }

    const { projectId, firestoreDatabaseId, apiKey } = appletFirebaseConfig;
    if (!projectId || !apiKey) {
      return { ok: false, status: 500, error: 'Cloud catalog configuration is unavailable.' };
    }

    const authHeaders: Record<string, string> = {
      Authorization: `Bearer ${idToken}`,
    };

    const adminVerified = await verifyAdminOnServer(idToken);
    const isVerifiedAdmin = Boolean(adminVerified);

    const trackDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(
      firestoreDatabaseId
    )}/documents/tracks/${encodeURIComponent(cleanSongId)}?key=${encodeURIComponent(apiKey)}`;

    try {
      const trackResp = await fetch(trackDocUrl, {
        headers: authHeaders,
        signal: AbortSignal.timeout(8000),
      });
      if (trackResp.status === 404) {
        return {
          ok: false,
          status: 404,
          error: 'Selected song was not found in the KamweFlex cloud catalog.',
        };
      }
      if (trackResp.status === 403 || !trackResp.ok) {
        return {
          ok: false,
          status: 403,
          error: 'You do not have permission to access or synchronize lyrics for this song.',
        };
      }

      const trackJson = (await trackResp.json()) as {
        fields?: Record<string, { stringValue?: string; integerValue?: string }>;
      };
      const f = trackJson.fields || {};
      const uploaderId = String(f.uploaderId?.stringValue || '').trim();
      const mediaType = String(f.mediaType?.stringValue || 'audio').trim();

      if (!isVerifiedAdmin && uploaderId !== verifiedUser.uid) {
        return {
          ok: false,
          status: 403,
          error: 'Ownership verification failed: You can only run AI Sync on songs uploaded by your own artist account.',
        };
      }
      if (mediaType === 'video') {
        return {
          ok: false,
          status: 400,
          error: 'Karaoke Lyrics Studio only supports audio songs, not video releases.',
        };
      }

      return {
        ok: true,
        isAdmin: isVerifiedAdmin,
        uploaderId: uploaderId || verifiedUser.uid,
        trackAudioUrl: String(f.audioUrl?.stringValue || '').trim(),
        trackStoragePath: String(f.storagePath?.stringValue || '').trim(),
        trackTitle: String(f.title?.stringValue || 'Untitled Song').trim(),
        artistName: String(f.artistName?.stringValue || 'Artist').trim(),
        trackDurationRaw: String(f.duration?.stringValue || '').trim(),
        mediaType,
      };
    } catch {
      return {
        ok: false,
        status: 502,
        error: 'Unable to verify song ownership right now. Check your connection and retry.',
      };
    }
  }

  function isBlockedPrivateHostname(hostname: string): boolean {
    const h = hostname.toLowerCase().trim();
    if (
      !h ||
      h === 'localhost' ||
      h.endsWith('.localhost') ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h === '[::1]' ||
      h === '0.0.0.0' ||
      h === 'metadata.google.internal'
    ) {
      return true;
    }
    if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) {
      return true;
    }
    const m172 = h.match(/^172\.(\d{1,3})\./);
    if (m172) {
      const second = Number(m172[1]);
      if (second >= 16 && second <= 31) return true;
    }
    return false;
  }

  function normalizeGeminiAudioMime(rawMime: string, fileHint = ''): string | null {
    const lower = String(rawMime || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const ext = path.extname(String(fileHint || '').split('?')[0]).toLowerCase();

    if (lower === 'audio/mpeg' || lower === 'audio/mp3' || ext === '.mp3') return 'audio/mp3';
    if (
      lower === 'audio/wav' ||
      lower === 'audio/x-wav' ||
      lower === 'audio/wave' ||
      lower === 'audio/vnd.wave' ||
      ext === '.wav'
    ) {
      return 'audio/wav';
    }
    if (lower === 'audio/ogg' || lower === 'audio/opus' || ext === '.ogg' || ext === '.opus') {
      return 'audio/ogg';
    }
    if (
      lower === 'audio/aac' ||
      lower === 'audio/mp4' ||
      lower === 'audio/x-m4a' ||
      lower === 'audio/m4a' ||
      ext === '.aac' ||
      ext === '.m4a' ||
      ext === '.mp4'
    ) {
      return 'audio/aac';
    }
    if (lower === 'audio/flac' || lower === 'audio/x-flac' || ext === '.flac') return 'audio/flac';
    if (lower === 'audio/aiff' || lower === 'audio/x-aiff' || ext === '.aiff' || ext === '.aif') {
      return 'audio/aiff';
    }
    if (lower === 'audio/webm' || ext === '.webm' || ext === '.weba') return 'audio/webm';
    return null;
  }

  async function resolveTrackAudioBufferForAiSync(
    audioUrl: string,
    storagePath: string,
    maxAudioMb: number
  ): Promise<
    | {
        ok: true;
        buffer: Buffer;
        geminiMimeType: string;
        sizeBytes: number;
      }
    | {
        ok: false;
        code: string;
        error: string;
        canFallbackToTap: boolean;
      }
  > {
    const maxAudioBytes = Math.round(Math.max(1, maxAudioMb) * 1024 * 1024);
    const candidates = [audioUrl, storagePath].map((s) => String(s || '').trim()).filter(Boolean);
    if (candidates.length === 0) {
      return {
        ok: false,
        code: 'MISSING_AUDIO_SOURCE',
        error: 'This song does not have a valid audio file attached. Use Repair Media or switch to Tap-to-Sync.',
        canFallbackToTap: true,
      };
    }

    // 1. Check permanent Cloud Vault (/api/media/:mediaId or vault://:mediaId or mediaFiles/:mediaId)
    for (const c of candidates) {
      const vaultMatch =
        c.match(/\/api\/media\/([a-zA-Z0-9_-]+)/) ||
        c.match(/^vault:\/\/([a-zA-Z0-9_-]+)/) ||
        c.match(/^mediaFiles\/([a-zA-Z0-9_-]+)/);
      if (vaultMatch?.[1]) {
        const hydrated = await ensureVaultMediaCached(vaultMatch[1]);
        if (!hydrated || !fs.existsSync(hydrated.binPath)) {
          return {
            ok: false,
            code: 'AUDIO_UNAVAILABLE',
            error: 'Could not load song audio from the cloud media vault. You can retry or switch to Tap-to-Sync.',
            canFallbackToTap: true,
          };
        }
        const stat = fs.statSync(hydrated.binPath);
        if (stat.size > maxAudioBytes) {
          return {
            ok: false,
            code: 'AUDIO_TOO_LARGE',
            error: `Audio file size (${(stat.size / (1024 * 1024)).toFixed(
              1
            )} MB) exceeds the configured ${maxAudioMb} MB limit for AI Sync. Please use Tap-to-Sync for this track.`,
            canFallbackToTap: true,
          };
        }
        const buf = fs.readFileSync(hydrated.binPath);
        const mime = normalizeGeminiAudioMime(hydrated.meta.mimeType, hydrated.meta.fileName);
        if (!mime || buf.length < 256) {
          return {
            ok: false,
            code: 'UNSUPPORTED_FORMAT',
            error: `Audio format (${hydrated.meta.mimeType || 'unknown'}) could not be processed for AI alignment. Switch to Tap-to-Sync.`,
            canFallbackToTap: true,
          };
        }
        return { ok: true, buffer: buf, geminiMimeType: mime, sizeBytes: buf.length };
      }
    }

    // 2. Check local /uploads/:filename
    for (const c of candidates) {
      const uploadMatch = c.match(/(?:^|https?:\/\/[^/]+)\/uploads\/([^/?#]+)/);
      if (uploadMatch?.[1]) {
        const safeName = path.basename(decodeURIComponent(uploadMatch[1])).trim();
        const filePath = path.join(uploadsDir, safeName);
        if (safeName && !safeName.startsWith('.') && fs.existsSync(filePath)) {
          const stat = fs.statSync(filePath);
          if (stat.size > maxAudioBytes) {
            return {
              ok: false,
              code: 'AUDIO_TOO_LARGE',
              error: `Audio file size (${(stat.size / (1024 * 1024)).toFixed(
                1
              )} MB) exceeds the configured ${maxAudioMb} MB limit for AI Sync.`,
              canFallbackToTap: true,
            };
          }
          const buf = fs.readFileSync(filePath);
          const mime = normalizeGeminiAudioMime('', safeName);
          if (!mime || buf.length < 256) {
            return {
              ok: false,
              code: 'UNSUPPORTED_FORMAT',
              error: 'Uploaded audio file is corrupted or in an unsupported format.',
              canFallbackToTap: true,
            };
          }
          return { ok: true, buffer: buf, geminiMimeType: mime, sizeBytes: buf.length };
        }
      }
    }

    // 3. Check synthesized /api/audio/:seed
    for (const c of candidates) {
      const synthMatch = c.match(/\/api\/audio\/([^/?#]+)/);
      if (synthMatch?.[1]) {
        const seed = decodeURIComponent(synthMatch[1]).replace(/\.(mp3|wav)$/i, '');
        const buf = getSynthesizedTrackBuffer(seed);
        return { ok: true, buffer: buf, geminiMimeType: 'audio/wav', sizeBytes: buf.length };
      }
    }

    // 4. External HTTPS Audio URL (e.g. Firebase Storage CDN) with strict SSRF & byte-cap protection
    const httpsCandidate = candidates.find((c) => /^https:\/\//i.test(c));
    if (httpsCandidate) {
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(httpsCandidate);
      } catch {
        return {
          ok: false,
          code: 'INVALID_AUDIO_URL',
          error: 'Song audio URL is malformed.',
          canFallbackToTap: true,
        };
      }
      if (parsedUrl.protocol !== 'https:' || isBlockedPrivateHostname(parsedUrl.hostname)) {
        return {
          ok: false,
          code: 'BLOCKED_AUDIO_HOST',
          error: 'Song audio host is not reachable over secure HTTPS.',
          canFallbackToTap: true,
        };
      }

      try {
        const resp = await fetch(parsedUrl.toString(), {
          signal: AbortSignal.timeout(20_000),
          redirect: 'follow',
        });
        if (!resp.ok || !resp.body) {
          return {
            ok: false,
            code: 'AUDIO_FETCH_FAILED',
            error: `Could not download song audio (HTTP ${resp.status}). Switch to Tap-to-Sync or retry.`,
            canFallbackToTap: true,
          };
        }
        const declaredLen = Number(resp.headers.get('content-length') || 0);
        if (declaredLen > maxAudioBytes) {
          return {
            ok: false,
            code: 'AUDIO_TOO_LARGE',
            error: `Audio file (${(declaredLen / (1024 * 1024)).toFixed(
              1
            )} MB) exceeds the configured ${maxAudioMb} MB limit for AI Sync.`,
            canFallbackToTap: true,
          };
        }

        const reader = resp.body.getReader();
        const chunks: Buffer[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            received += value.byteLength;
            if (received > maxAudioBytes) {
              await reader.cancel().catch(() => {});
              return {
                ok: false,
                code: 'AUDIO_TOO_LARGE',
                error: `Audio stream exceeds the configured ${maxAudioMb} MB limit for AI Sync.`,
                canFallbackToTap: true,
              };
            }
            chunks.push(Buffer.from(value));
          }
        }
        const buf = Buffer.concat(chunks);
        const headStr = buf.subarray(0, 64).toString('utf8').trim().toLowerCase();
        if (buf.length < 256 || headStr.startsWith('<!doctype') || headStr.startsWith('<html')) {
          return {
            ok: false,
            code: 'CORRUPTED_AUDIO',
            error: 'Downloaded audio file appears corrupted or unreadable. Switch to Tap-to-Sync.',
            canFallbackToTap: true,
          };
        }
        const rawContentType = resp.headers.get('content-type') || '';
        const mime =
          normalizeGeminiAudioMime(rawContentType, parsedUrl.pathname) ||
          (buf.subarray(0, 4).toString('ascii') === 'RIFF'
            ? 'audio/wav'
            : buf.subarray(0, 4).toString('ascii') === 'fLaC'
            ? 'audio/flac'
            : buf.subarray(0, 4).toString('ascii') === 'OggS'
            ? 'audio/ogg'
            : 'audio/mp3');

        return { ok: true, buffer: buf, geminiMimeType: mime, sizeBytes: buf.length };
      } catch {
        return {
          ok: false,
          code: 'AUDIO_NETWORK_TIMEOUT',
          error: 'Timed out while loading the song audio stream. Please retry or switch to Tap-to-Sync.',
          canFallbackToTap: true,
        };
      }
    }

    return {
      ok: false,
      code: 'AUDIO_NOT_FOUND',
      error: 'Could not locate a readable audio stream for this song. Switch to Tap-to-Sync.',
      canFallbackToTap: true,
    };
  }

  interface AcousticAudioProfile {
    durationMs: number;
    energyBuckets: number[];
    vocalBandBuckets: number[];
    acousticVocalWindows: Array<{ startMs: number; endMs: number; peakVocalEnergy: number }>;
    detectedIntroEndMs: number;
    detectedOutroStartMs: number;
    quietPauseWindowsMs: Array<{ startMs: number; endMs: number }>;
  }

  interface DecodedMono16kAudio {
    pcmData: Buffer; // raw s16le 16000Hz mono samples
    sampleRate: number; // 16000
    totalFrames: number;
    durationMs: number;
    decodedViaFfmpeg: boolean;
  }

  const recentDecodedAudioCache = new Map<
    string,
    { decodedMono: DecodedMono16kAudio; cachedAtMs: number }
  >();
  function putRecentDecodedAudio(songId: string, decodedMono: DecodedMono16kAudio): void {
    if (!songId) return;
    const now = Date.now();
    for (const [k, entry] of recentDecodedAudioCache.entries()) {
      if (now - entry.cachedAtMs > 5 * 60 * 1000) {
        recentDecodedAudioCache.delete(k);
      }
    }
    while (recentDecodedAudioCache.size >= 2) {
      const oldestKey = recentDecodedAudioCache.keys().next().value;
      if (!oldestKey) break;
      recentDecodedAudioCache.delete(oldestKey);
    }
    recentDecodedAudioCache.set(songId, { decodedMono, cachedAtMs: now });
  }
  function getRecentDecodedAudio(songId: string): DecodedMono16kAudio | null {
    if (!songId) return null;
    const entry = recentDecodedAudioCache.get(songId);
    if (!entry) return null;
    if (Date.now() - entry.cachedAtMs > 5 * 60 * 1000) {
      recentDecodedAudioCache.delete(songId);
      return null;
    }
    entry.cachedAtMs = Date.now();
    return entry.decodedMono;
  }

  interface DynamicAudioSegmentSpec {
    index: number;
    startMs: number;
    endMs: number;
    durationMs: number;
    overlapBeforeMs: number;
    overlapAfterMs: number;
  }

  interface DetectedSegmentVocalPhrase {
    segmentIndex: number;
    globalStartMs: number;
    globalEndMs: number;
    offsetStartMs: number;
    offsetEndMs: number;
    heardTranscript: string;
    matchedLineHint: number;
    vocalClarity: number;
    distanceFromEdgeMs: number;
  }

  interface SegmentCheckpointData {
    segmentIndex: number;
    startMs: number;
    endMs: number;
    hasLeadVocals: boolean;
    phrases: DetectedSegmentVocalPhrase[];
    completedAtMs: number;
  }

  interface AiSyncServerCheckpoint {
    checkpointId: string;
    checkpointKey: string;
    artistId: string;
    songId: string;
    lyricsHash: string;
    durationMs: number;
    totalSegments: number;
    completedSegments: Record<number, SegmentCheckpointData>;
    completedAlignBatches?: Record<
      number,
      Array<{
        lineIndex: number;
        heardInAudio: boolean;
        startMs: number;
        endMs: number;
        confidenceScore: number;
        reason: string;
        wordStartsMs?: number[];
        wordConfidence?: number;
      }>
    >;
    verifiedPaymentTxId?: string;
    preChargedCoins?: number;
    updatedAtMs: number;
  }

  const aiSyncCheckpointsPath = path.join(uploadsDir, 'karaoke_ai_checkpoints.json');

  function loadAiSyncCheckpointsStore(): Record<string, AiSyncServerCheckpoint> {
    try {
      if (fs.existsSync(aiSyncCheckpointsPath)) {
        const parsed = JSON.parse(fs.readFileSync(aiSyncCheckpointsPath, 'utf8')) as Record<
          string,
          AiSyncServerCheckpoint
        >;
        if (parsed && typeof parsed === 'object') {
          const cutoff = Date.now() - 24 * 3600_000;
          const cleaned: Record<string, AiSyncServerCheckpoint> = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (v && typeof v === 'object' && Number(v.updatedAtMs || 0) >= cutoff) {
              cleaned[k] = v;
            }
          }
          return cleaned;
        }
      }
    } catch {
      // Ignore corrupted checkpoint cache
    }
    return {};
  }

  const aiSyncCheckpoints: Record<string, AiSyncServerCheckpoint> = loadAiSyncCheckpointsStore();

  function saveAiSyncCheckpointsStore(): void {
    try {
      const cutoff = Date.now() - 24 * 3600_000;
      for (const [k, v] of Object.entries(aiSyncCheckpoints)) {
        if (!v || Number(v.updatedAtMs || 0) < cutoff) {
          delete aiSyncCheckpoints[k];
        }
      }
      const tmp = `${aiSyncCheckpointsPath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(aiSyncCheckpoints, null, 2), 'utf8');
      fs.renameSync(tmp, aiSyncCheckpointsPath);
    } catch {
      // Non-blocking persistence
    }
  }

  function computeLyricsSignature(lines: Array<{ id: string; text: string }>): string {
    const joined = lines.map((l, i) => `${i}:${l.text.trim()}`).join('\n');
    return nodeCrypto.createHash('sha256').update(joined).digest('hex').slice(0, 20);
  }

  function parseRiffWavPcm(wavBuf: Buffer): {
    sampleRate: number;
    numChannels: number;
    bitsPerSample: number;
    audioFormat: number;
    dataOffset: number;
    dataSize: number;
  } | null {
    if (
      wavBuf.length < 44 ||
      wavBuf.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      wavBuf.subarray(8, 12).toString('ascii') !== 'WAVE'
    ) {
      return null;
    }
    let sampleRate = 0;
    let numChannels = 1;
    let bitsPerSample = 16;
    let audioFormat = 1;
    let dataOffset = -1;
    let dataSize = 0;
    let cursor = 12;
    while (cursor + 8 <= wavBuf.length) {
      const chunkId = wavBuf.subarray(cursor, cursor + 4).toString('ascii');
      const chunkLen = wavBuf.readUInt32LE(cursor + 4);
      const bodyStart = cursor + 8;
      if (chunkId === 'fmt ' && bodyStart + 16 <= wavBuf.length) {
        audioFormat = wavBuf.readUInt16LE(bodyStart);
        numChannels = Math.max(1, wavBuf.readUInt16LE(bodyStart + 2));
        sampleRate = wavBuf.readUInt32LE(bodyStart + 4);
        bitsPerSample = wavBuf.readUInt16LE(bodyStart + 14);
      } else if (chunkId === 'data') {
        dataOffset = bodyStart;
        dataSize = Math.max(0, Math.min(chunkLen, wavBuf.length - bodyStart));
        break;
      }
      cursor = bodyStart + chunkLen + (chunkLen % 2);
    }
    if (sampleRate <= 0 || dataOffset < 0 || dataSize <= 0) return null;
    return { sampleRate, numChannels, bitsPerSample, audioFormat, dataOffset, dataSize };
  }

  function mimeToExtHint(mimeType: string): string {
    if (mimeType === 'audio/wav') return '.wav';
    if (mimeType === 'audio/ogg') return '.ogg';
    if (mimeType === 'audio/aac') return '.m4a';
    if (mimeType === 'audio/flac') return '.flac';
    if (mimeType === 'audio/webm') return '.webm';
    if (mimeType === 'audio/aiff') return '.aiff';
    return '.mp3';
  }

  async function decodeAudioToMono16kPcm(
    sourceBuffer: Buffer,
    mimeType: string,
    abortSignal?: AbortSignal
  ): Promise<DecodedMono16kAudio | null> {
    // Fast path if already 16kHz 16-bit mono PCM WAV
    const parsedDirect = parseRiffWavPcm(sourceBuffer);
    if (
      parsedDirect &&
      parsedDirect.audioFormat === 1 &&
      parsedDirect.sampleRate === 16000 &&
      parsedDirect.numChannels === 1 &&
      parsedDirect.bitsPerSample === 16
    ) {
      const pcmData = sourceBuffer.subarray(
        parsedDirect.dataOffset,
        parsedDirect.dataOffset + parsedDirect.dataSize - (parsedDirect.dataSize % 2)
      );
      const totalFrames = Math.floor(pcmData.length / 2);
      if (totalFrames > 0) {
        return {
          pcmData,
          sampleRate: 16000,
          totalFrames,
          durationMs: Math.round((totalFrames / 16000) * 1000),
          decodedViaFfmpeg: false,
        };
      }
    }

    const ffmpegBin = fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg';
    const tmpDir = fs.mkdtempSync(path.join(nodeOs.tmpdir(), 'kfx_aisync_'));
    const inPath = path.join(tmpDir, `source${mimeToExtHint(mimeType)}`);
    const outPath = path.join(tmpDir, 'decoded_16k_mono.wav');

    try {
      fs.writeFileSync(inPath, sourceBuffer);
      await new Promise<void>((resolve, reject) => {
        const child = execFileCb(
          ffmpegBin,
          [
            '-nostdin',
            '-hide_banner',
            '-loglevel',
            'error',
            '-y',
            '-i',
            inPath,
            '-vn',
            '-ac',
            '1',
            '-ar',
            '16000',
            '-acodec',
            'pcm_s16le',
            '-f',
            'wav',
            outPath,
          ],
          { timeout: 60_000, maxBuffer: 8 * 1024 * 1024 },
          (err) => {
            if (err) reject(err);
            else resolve();
          }
        );
        if (abortSignal) {
          const onAbort = () => {
            child.kill('SIGKILL');
            reject(new Error('Audio decoding cancelled.'));
          };
          if (abortSignal.aborted) {
            onAbort();
            return;
          }
          abortSignal.addEventListener('abort', onAbort, { once: true });
        }
      });

      if (!fs.existsSync(outPath)) return null;
      const wavOut = fs.readFileSync(outPath);
      const wavMeta = parseRiffWavPcm(wavOut);
      if (!wavMeta || wavMeta.dataSize < 64) return null;

      // Note: For huge WAVs chunkLen might be 0xFFFFFFFF if streaming, so trust actual file bytes after dataOffset
      const actualDataBytes = wavOut.length - wavMeta.dataOffset;
      const cleanBytes = actualDataBytes - (actualDataBytes % 2);
      if (cleanBytes <= 0) return null;

      const pcmData = Buffer.from(wavOut.subarray(wavMeta.dataOffset, wavMeta.dataOffset + cleanBytes));
      const totalFrames = Math.floor(pcmData.length / 2);
      const sampleRate = wavMeta.sampleRate || 16000;
      const durationMs = Math.max(1, Math.round((totalFrames / sampleRate) * 1000));

      return {
        pcmData,
        sampleRate,
        totalFrames,
        durationMs,
        decodedViaFfmpeg: true,
      };
    } catch {
      return null;
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore temp cleanup warning
      }
    }
  }

  function sliceMono16kWavSegment(
    decoded: DecodedMono16kAudio,
    startMs: number,
    endMs: number
  ): { wavBuffer: Buffer; maxRms: number; activeRatio: number } {
    const clampedStartMs = Math.max(0, Math.min(decoded.durationMs, Math.round(startMs)));
    const clampedEndMs = Math.max(clampedStartMs + 1, Math.min(decoded.durationMs, Math.round(endMs)));
    const startFrame = Math.max(
      0,
      Math.min(decoded.totalFrames - 1, Math.floor((clampedStartMs / 1000) * decoded.sampleRate))
    );
    const endFrame = Math.max(
      startFrame + 1,
      Math.min(decoded.totalFrames, Math.ceil((clampedEndMs / 1000) * decoded.sampleRate))
    );
    const slicePcm = decoded.pcmData.subarray(startFrame * 2, endFrame * 2);
    const dataLen = slicePcm.length;

    // Measure vocal/acoustic RMS energy in 250ms windows across this slice
    const framesInSlice = Math.floor(dataLen / 2);
    const windowFrames = Math.max(1, Math.floor(decoded.sampleRate * 0.25));
    let maxRms = 0;
    let activeWindows = 0;
    let totalWindows = 0;
    for (let f = 0; f < framesInSlice; f += windowFrames) {
      const wEnd = Math.min(framesInSlice, f + windowFrames);
      const step = Math.max(1, Math.floor((wEnd - f) / 64));
      let sumSq = 0;
      let n = 0;
      for (let k = f; k < wEnd; k += step) {
        const s = slicePcm.readInt16LE(k * 2) / 32768;
        sumSq += s * s;
        n += 1;
      }
      const rms = n > 0 ? Math.sqrt(sumSq / n) : 0;
      if (rms > maxRms) maxRms = rms;
      if (rms >= 0.012) activeWindows += 1;
      totalWindows += 1;
    }

    const header = Buffer.alloc(44);
    header.write('RIFF', 0, 'ascii');
    header.writeUInt32LE(36 + dataLen, 4);
    header.write('WAVE', 8, 'ascii');
    header.write('fmt ', 12, 'ascii');
    header.writeUInt32LE(16, 16); // PCM fmt chunk size
    header.writeUInt16LE(1, 20); // PCM = 1
    header.writeUInt16LE(1, 22); // Mono = 1 channel
    header.writeUInt32LE(decoded.sampleRate, 24);
    header.writeUInt32LE(decoded.sampleRate * 2, 28); // byte rate
    header.writeUInt16LE(2, 32); // block align
    header.writeUInt16LE(16, 34); // bits per sample
    header.write('data', 36, 'ascii');
    header.writeUInt32LE(dataLen, 40);

    return {
      wavBuffer: Buffer.concat([header, slicePcm]),
      maxRms,
      activeRatio: totalWindows > 0 ? activeWindows / totalWindows : 0,
    };
  }

  /**
   * Dynamically divides ANY audio duration (from 5s to 2 hours — zero fixed section caps)
   * into manageable 42s windows with 4.5s overlap, guaranteeing:
   * - Segment 0 starts at exact 00:00 (0 ms)
   * - Every boundary includes 4,500 ms overlap so vocal words/phrases are never cut in half
   * - The final segment reaches the EXACT end of the audio (durationMs)
   */
  function buildDynamicAudioSegments(durationMs: number): DynamicAudioSegmentSpec[] {
    const totalMs = Math.max(1000, Math.round(durationMs));
    const WINDOW_MS = 34_000;
    const OVERLAP_MS = 4_500;
    const MAX_FINAL_MERGED_MS = 42_000; // avoid tiny <8s tail slivers by extending final window cleanly

    if (totalMs <= MAX_FINAL_MERGED_MS) {
      return [
        {
          index: 0,
          startMs: 0,
          endMs: totalMs,
          durationMs: totalMs,
          overlapBeforeMs: 0,
          overlapAfterMs: 0,
        },
      ];
    }

    const rawRanges: Array<{ startMs: number; endMs: number }> = [];
    let cursor = 0;
    while (cursor < totalMs) {
      const remaining = totalMs - cursor;
      if (remaining <= MAX_FINAL_MERGED_MS) {
        rawRanges.push({ startMs: cursor, endMs: totalMs });
        break;
      }
      const segEnd = Math.min(totalMs, cursor + WINDOW_MS);
      rawRanges.push({ startMs: cursor, endMs: segEnd });
      if (segEnd >= totalMs) break;
      cursor = segEnd - OVERLAP_MS;
    }

    // Guarantee exact end coverage
    if (rawRanges.length === 0) {
      rawRanges.push({ startMs: 0, endMs: totalMs });
    } else {
      rawRanges[0].startMs = 0;
      rawRanges[rawRanges.length - 1].endMs = totalMs;
    }

    return rawRanges.map((r, idx) => {
      const prev = idx > 0 ? rawRanges[idx - 1] : null;
      const next = idx < rawRanges.length - 1 ? rawRanges[idx + 1] : null;
      return {
        index: idx,
        startMs: r.startMs,
        endMs: r.endMs,
        durationMs: r.endMs - r.startMs,
        overlapBeforeMs: prev ? Math.max(0, prev.endMs - r.startMs) : 0,
        overlapAfterMs: next ? Math.max(0, r.endMs - next.startMs) : 0,
      };
    });
  }

  function inspectAudioAcousticProfile(
    buffer: Buffer,
    mimeType: string,
    clientDurationSec: number,
    trackDurationRaw: string,
    clientEnergyBuckets?: number[],
    decodedMono?: DecodedMono16kAudio | null
  ): AcousticAudioProfile {
    let parsedDurationMs = decodedMono ? decodedMono.durationMs : 0;
    let energyBuckets: number[] = [];
    let vocalBandBuckets: number[] = [];

    if (decodedMono && decodedMono.totalFrames > 200) {
      const buckets = Math.min(480, Math.max(200, Math.ceil(decodedMono.durationMs / 1000)));
      const framesPerBucket = Math.max(1, Math.floor(decodedMono.totalFrames / buckets));
      const stepFrames = Math.max(1, Math.floor(framesPerBucket / 64));
      const rawRms: number[] = [];
      const rawVocalRms: number[] = [];
      let peakRms = 0.001;
      let peakVocalRms = 0.001;

      for (let b = 0; b < buckets; b += 1) {
        const fStart = b * framesPerBucket;
        const fEnd = Math.min(decodedMono.totalFrames, fStart + framesPerBucket);
        let sumSq = 0;
        let vocalSumSq = 0;
        let prevSample = 0;
        let count = 0;
        for (let f = fStart; f < fEnd; f += stepFrames) {
          const byteIdx = f * 2;
          if (byteIdx + 2 <= decodedMono.pcmData.length) {
            const sample = decodedMono.pcmData.readInt16LE(byteIdx) / 32768;
            // First-order high-pass vocal-presence emphasis (attenuates <220Hz kick/sub-bass, highlights 350Hz-4kHz voice formants)
            const hpVocal = count === 0 ? 0 : sample - 0.94 * prevSample;
            prevSample = sample;
            sumSq += sample * sample;
            vocalSumSq += hpVocal * hpVocal;
            count += 1;
          }
        }
        const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
        const vRms = count > 1 ? Math.sqrt(vocalSumSq / (count - 1)) : rms;
        if (rms > peakRms) peakRms = rms;
        if (vRms > peakVocalRms) peakVocalRms = vRms;
        rawRms.push(rms);
        rawVocalRms.push(vRms);
      }
      energyBuckets = rawRms.map((v) => Number(Math.min(1, v / peakRms).toFixed(3)));
      vocalBandBuckets = rawVocalRms.map((v) => Number(Math.min(1, v / peakVocalRms).toFixed(3)));
    } else if (mimeType === 'audio/wav') {
      const wavMeta = parseRiffWavPcm(buffer);
      if (wavMeta) {
        const bytesPerSample = Math.max(1, Math.floor(wavMeta.bitsPerSample / 8));
        const frameBytes = wavMeta.numChannels * bytesPerSample;
        const totalFrames = Math.floor(wavMeta.dataSize / frameBytes);
        parsedDurationMs = Math.round((totalFrames / wavMeta.sampleRate) * 1000);
        if (wavMeta.audioFormat === 1 && wavMeta.bitsPerSample === 16 && totalFrames > 200) {
          const buckets = 240;
          const framesPerBucket = Math.max(1, Math.floor(totalFrames / buckets));
          const stepFrames = Math.max(1, Math.floor(framesPerBucket / 64));
          const rawRms: number[] = [];
          const rawVocalRms: number[] = [];
          let peakRms = 0.001;
          let peakVocalRms = 0.001;
          for (let b = 0; b < buckets; b += 1) {
            const fStart = b * framesPerBucket;
            const fEnd = Math.min(totalFrames, fStart + framesPerBucket);
            let sumSq = 0;
            let vocalSumSq = 0;
            let prevSample = 0;
            let count = 0;
            for (let f = fStart; f < fEnd; f += stepFrames) {
              const byteIdx = wavMeta.dataOffset + f * frameBytes;
              if (byteIdx + 2 <= buffer.length) {
                const sample = buffer.readInt16LE(byteIdx) / 32768;
                const hpVocal = count === 0 ? 0 : sample - 0.94 * prevSample;
                prevSample = sample;
                sumSq += sample * sample;
                vocalSumSq += hpVocal * hpVocal;
                count += 1;
              }
            }
            const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
            const vRms = count > 1 ? Math.sqrt(vocalSumSq / (count - 1)) : rms;
            if (rms > peakRms) peakRms = rms;
            if (vRms > peakVocalRms) peakVocalRms = vRms;
            rawRms.push(rms);
            rawVocalRms.push(vRms);
          }
          energyBuckets = rawRms.map((v) => Number(Math.min(1, v / peakRms).toFixed(3)));
          vocalBandBuckets = rawVocalRms.map((v) => Number(Math.min(1, v / peakVocalRms).toFixed(3)));
        }
      }
    }

    if (parsedDurationMs <= 0 && Number.isFinite(clientDurationSec) && clientDurationSec > 0) {
      parsedDurationMs = Math.round(clientDurationSec * 1000);
    }
    if (parsedDurationMs <= 0 && trackDurationRaw) {
      const parts = trackDurationRaw.split(':').map((n) => Number(n));
      if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) {
        parsedDurationMs = Math.round((parts[0] * 60 + parts[1]) * 1000);
      } else if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
        parsedDurationMs = Math.round((parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000);
      }
    }

    if (
      energyBuckets.length === 0 &&
      Array.isArray(clientEnergyBuckets) &&
      clientEnergyBuckets.length >= 20
    ) {
      energyBuckets = clientEnergyBuckets
        .slice(0, 360)
        .map((n) => Math.max(0, Math.min(1, Number(n) || 0)));
    }

    const activeEnvelope = vocalBandBuckets.length >= 20 ? vocalBandBuckets : energyBuckets;
    let detectedIntroEndMs = 0;
    let detectedOutroStartMs = parsedDurationMs;
    const quietPauseWindowsMs: Array<{ startMs: number; endMs: number }> = [];
    const acousticVocalWindows: Array<{ startMs: number; endMs: number; peakVocalEnergy: number }> = [];

    if (activeEnvelope.length >= 20 && parsedDurationMs > 0) {
      const bucketDurMs = parsedDurationMs / activeEnvelope.length;
      const sorted = [...activeEnvelope].sort((a, b) => a - b);
      const medianEnergy = sorted[Math.floor(sorted.length * 0.5)] || 0.2;
      const activeThreshold = Math.max(0.08, Math.min(0.24, medianEnergy * 0.48));

      const firstActiveIdx = activeEnvelope.findIndex((e) => e >= activeThreshold);
      if (firstActiveIdx > 1) {
        detectedIntroEndMs = Math.round(firstActiveIdx * bucketDurMs);
      }

      for (let i = activeEnvelope.length - 1; i >= 0; i -= 1) {
        if (activeEnvelope[i] >= activeThreshold) {
          detectedOutroStartMs = Math.min(parsedDurationMs, Math.round((i + 1) * bucketDurMs));
          break;
        }
      }

      let pauseStartIdx: number | null = null;
      for (let i = Math.max(0, firstActiveIdx); i < activeEnvelope.length; i += 1) {
        if (activeEnvelope[i] < activeThreshold * 0.72) {
          if (pauseStartIdx === null) pauseStartIdx = i;
        } else if (pauseStartIdx !== null) {
          const spanMs = (i - pauseStartIdx) * bucketDurMs;
          if (spanMs >= 1600) {
            quietPauseWindowsMs.push({
              startMs: Math.round(pauseStartIdx * bucketDurMs),
              endMs: Math.round(i * bucketDurMs),
            });
          }
          pauseStartIdx = null;
        }
      }
      if (pauseStartIdx !== null) {
        const spanMs = (activeEnvelope.length - pauseStartIdx) * bucketDurMs;
        if (spanMs >= 1600) {
          quietPauseWindowsMs.push({
            startMs: Math.round(pauseStartIdx * bucketDurMs),
            endMs: parsedDurationMs,
          });
        }
      }

      // Extract continuous voice-band phrase islands across 0..parsedDurationMs, splitting long vocal runs at local breath dips
      const vocalGate = Math.max(0.09, Math.min(0.28, medianEnergy * 0.54));
      let islandStart: number | null = null;
      const pushSplitIsland = (bStart: number, bEndExcl: number) => {
        const rawSpanMs = (bEndExcl - bStart) * bucketDurMs;
        if (rawSpanMs < 450) return;
        let curB = bStart;
        while (curB < bEndExcl) {
          const remMs = (bEndExcl - curB) * bucketDurMs;
          if (remMs <= 6200) {
            let pk = 0;
            for (let x = curB; x < bEndExcl; x += 1) {
              if (activeEnvelope[x] > pk) pk = activeEnvelope[x];
            }
            const sMs = Math.max(0, Math.min(parsedDurationMs - 2, Math.round(curB * bucketDurMs)));
            const eMs = Math.max(sMs + 1, Math.min(parsedDurationMs, Math.round(bEndExcl * bucketDurMs)));
            acousticVocalWindows.push({
              startMs: sMs,
              endMs: eMs,
              peakVocalEnergy: Number(pk.toFixed(3)),
            });
            break;
          }
          // Find lowest breath valley between +2.4s and +5.4s to divide into natural sung phrase lengths
          const minCutB = Math.min(bEndExcl - 1, curB + Math.max(1, Math.round(2400 / bucketDurMs)));
          const maxCutB = Math.min(bEndExcl - 1, curB + Math.max(2, Math.round(5400 / bucketDurMs)));
          let valleyB = Math.min(bEndExcl - 1, curB + Math.max(1, Math.round(3800 / bucketDurMs)));
          let valleyVal = Infinity;
          for (let x = minCutB; x <= maxCutB; x += 1) {
            if (activeEnvelope[x] < valleyVal) {
              valleyVal = activeEnvelope[x];
              valleyB = x;
            }
          }
          const nextCutB = Math.max(curB + 1, valleyB);
          let pk = 0;
          for (let x = curB; x < nextCutB; x += 1) {
            if (activeEnvelope[x] > pk) pk = activeEnvelope[x];
          }
          const sMs = Math.max(0, Math.min(parsedDurationMs - 2, Math.round(curB * bucketDurMs)));
          const eMs = Math.max(sMs + 1, Math.min(parsedDurationMs, Math.round(nextCutB * bucketDurMs)));
          acousticVocalWindows.push({
            startMs: sMs,
            endMs: eMs,
            peakVocalEnergy: Number(pk.toFixed(3)),
          });
          curB = nextCutB;
        }
      };

      for (let i = 0; i < activeEnvelope.length; i += 1) {
        if (activeEnvelope[i] >= vocalGate) {
          if (islandStart === null) islandStart = i;
        } else if (islandStart !== null) {
          // Bridge brief <350ms consonant/breath micro-dips within the same sung phrase
          const nextActiveSoon =
            i + 1 < activeEnvelope.length &&
            bucketDurMs <= 360 &&
            activeEnvelope[i + 1] >= vocalGate;
          if (!nextActiveSoon) {
            pushSplitIsland(islandStart, i);
            islandStart = null;
          }
        }
      }
      if (islandStart !== null) {
        pushSplitIsland(islandStart, activeEnvelope.length);
      }
    }

    return {
      durationMs: parsedDurationMs,
      energyBuckets,
      vocalBandBuckets: vocalBandBuckets.length >= 20 ? vocalBandBuckets : energyBuckets,
      acousticVocalWindows: acousticVocalWindows.slice(0, 180),
      detectedIntroEndMs,
      detectedOutroStartMs,
      quietPauseWindowsMs: quietPauseWindowsMs.slice(0, 32),
    };
  }

  /**
   * Deduplicates vocal phrases detected across overlapping 4.5s segment boundaries,
   * preserving phrases further from cut edges so words split across segments are
   * never truncated or duplicated.
   */
  function deduplicateOverlappingVocalPhrases(
    rawPhrases: DetectedSegmentVocalPhrase[]
  ): DetectedSegmentVocalPhrase[] {
    if (rawPhrases.length <= 1) return [...rawPhrases];
    const sorted = [...rawPhrases].sort((a, b) =>
      a.globalStartMs !== b.globalStartMs
        ? a.globalStartMs - b.globalStartMs
        : b.vocalClarity - a.vocalClarity
    );

    const merged: DetectedSegmentVocalPhrase[] = [];
    for (const cand of sorted) {
      if (merged.length === 0) {
        merged.push({ ...cand });
        continue;
      }
      const prev = merged[merged.length - 1];
      const overlapStart = Math.max(prev.globalStartMs, cand.globalStartMs);
      const overlapEnd = Math.min(prev.globalEndMs, cand.globalEndMs);
      const overlapMs = Math.max(0, overlapEnd - overlapStart);
      const minSpan = Math.max(
        200,
        Math.min(prev.globalEndMs - prev.globalStartMs, cand.globalEndMs - cand.globalStartMs)
      );
      const startDiff = Math.abs(cand.globalStartMs - prev.globalStartMs);
      const fromDifferentSegments = cand.segmentIndex !== prev.segmentIndex;

      const normA = prev.heardTranscript.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
      const normB = cand.heardTranscript.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
      const similarText =
        normA.length > 0 &&
        normB.length > 0 &&
        (normA === normB || normA.includes(normB) || normB.includes(normA));
      const sameLineHint =
        prev.matchedLineHint >= 0 &&
        cand.matchedLineHint >= 0 &&
        prev.matchedLineHint === cand.matchedLineHint;

      const isDuplicateOverlap =
        (fromDifferentSegments && (overlapMs >= minSpan * 0.42 || (startDiff <= 750 && (similarText || sameLineHint)))) ||
        (!fromDifferentSegments && overlapMs >= minSpan * 0.78 && (similarText || sameLineHint));

      if (isDuplicateOverlap) {
        // Prefer whichever phrase was captured further away from a segment cut boundary and with clearer vocal score
        const prevQuality = prev.vocalClarity + Math.min(1, prev.distanceFromEdgeMs / 3000) * 0.35;
        const candQuality = cand.vocalClarity + Math.min(1, cand.distanceFromEdgeMs / 3000) * 0.35;
        if (candQuality > prevQuality) {
          merged[merged.length - 1] = {
            ...cand,
            globalStartMs: Math.min(prev.globalStartMs, cand.globalStartMs),
            globalEndMs: Math.max(prev.globalEndMs, cand.globalEndMs),
          };
        } else {
          prev.globalEndMs = Math.max(prev.globalEndMs, cand.globalEndMs);
        }
      } else {
        merged.push({ ...cand });
      }
    }
    return merged;
  }

  /**
   * Monotonic Dynamic Programming Forced-Alignment Anchor Matcher:
   * Aligns verbatim artist lyric lines chronologically against detected sung vocal phrases
   * across the entire song (handling repeated choruses, intros, bridges, fast/slow tempo,
   * and ad-libs without uniform time-slicing).
   */
  interface DpVocalLineAnchor {
    lineIndex: number;
    phraseIndex: number;
    startMs: number;
    endMs: number;
    similarity: number;
    heardTranscript: string;
  }

  function buildPhoneticSkeleton(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/ph/g, 'f')
      .replace(/ck/g, 'k')
      .replace(/qu/g, 'kw')
      .replace(/[aeiouy]+/g, '')
      .replace(/(.)\1+/g, '$1')
      .replace(/\s+/g, '')
      .trim();
  }

  function computeCharTrigramDice(a: string, b: string): number {
    const s1 = ` ${a} `;
    const s2 = ` ${b} `;
    if (s1.length < 3 || s2.length < 3) return 0;
    const grams1 = new Map<string, number>();
    for (let i = 0; i <= s1.length - 3; i += 1) {
      const g = s1.slice(i, i + 3);
      grams1.set(g, (grams1.get(g) || 0) + 1);
    }
    let overlap = 0;
    const total2 = s2.length - 2;
    for (let i = 0; i <= s2.length - 3; i += 1) {
      const g = s2.slice(i, i + 3);
      const c = grams1.get(g) || 0;
      if (c > 0) {
        overlap += 1;
        grams1.set(g, c - 1);
      }
    }
    return (2 * overlap) / (s1.length - 2 + total2);
  }

  function computeLyricPhraseSimilarity(lyricText: string, phraseTranscript: string): number {
    const normA = lyricText
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const normB = phraseTranscript
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!normA || !normB) return 0;
    if (normA === normB) return 1.0;

    const tokA = normA.split(' ').filter((w) => w.length >= 2);
    const tokB = normB.split(' ').filter((w) => w.length >= 2);
    let tokenF1 = 0;
    if (tokA.length === 0 || tokB.length === 0) {
      tokenF1 = normA.includes(normB) || normB.includes(normA) ? 0.72 : 0;
    } else {
      const setB = new Set(tokB);
      let exactHits = 0;
      let prefixHits = 0;
      for (const w of tokA) {
        if (setB.has(w)) {
          exactHits += 1;
        } else if (
          w.length >= 3 &&
          tokB.some(
            (bw) =>
              bw.length >= 3 &&
              (bw.startsWith(w.slice(0, 3)) || w.startsWith(bw.slice(0, 3)))
          )
        ) {
          prefixHits += 0.65;
        }
      }
      const recall = (exactHits + prefixHits) / tokA.length;
      const precision = (exactHits + prefixHits) / tokB.length;
      tokenF1 = recall + precision > 0 ? (2 * recall * precision) / (recall + precision) : 0;
    }

    const trigramSim = computeCharTrigramDice(normA, normB);
    const skelA = buildPhoneticSkeleton(normA);
    const skelB = buildPhoneticSkeleton(normB);
    const phoneticSim =
      skelA.length >= 3 && skelB.length >= 3 ? computeCharTrigramDice(skelA, skelB) : 0;

    const substringBonus =
      normA.length >= 5 && normB.length >= 5 && (normA.includes(normB) || normB.includes(normA))
        ? 0.18
        : 0;
    const blended = Math.max(tokenF1, trigramSim * 0.88, phoneticSim * 0.82) + substringBonus;
    return Math.min(1, blended);
  }

  function supplementVocalPhrasesWithAcousticIslands(
    geminiPhrases: DetectedSegmentVocalPhrase[],
    acoustic: AcousticAudioProfile
  ): DetectedSegmentVocalPhrase[] {
    if (!Array.isArray(acoustic.acousticVocalWindows) || acoustic.acousticVocalWindows.length === 0) {
      return geminiPhrases;
    }
    const combined: DetectedSegmentVocalPhrase[] = [...geminiPhrases];
    for (const win of acoustic.acousticVocalWindows) {
      const winSpan = win.endMs - win.startMs;
      if (winSpan < 850 || win.peakVocalEnergy < 0.16) continue;
      // Check if an existing Gemini vocal phrase already overlaps >= 25% of this sung acoustic window
      const covered = geminiPhrases.some((p) => {
        const ov = Math.min(p.globalEndMs, win.endMs) - Math.max(p.globalStartMs, win.startMs);
        return ov >= Math.min(450, winSpan * 0.25);
      });
      if (!covered) {
        combined.push({
          segmentIndex: -1,
          globalStartMs: win.startMs,
          globalEndMs: win.endMs,
          offsetStartMs: 0,
          offsetEndMs: winSpan,
          heardTranscript: '',
          matchedLineHint: -1,
          vocalClarity: Number(Math.min(0.68, Math.max(0.38, win.peakVocalEnergy * 0.85)).toFixed(2)),
          distanceFromEdgeMs: 3000,
        });
      }
    }
    combined.sort((a, b) => a.globalStartMs - b.globalStartMs);
    return combined;
  }

  function alignLyricsToDetectedVocalPhrasesDP(
    lyricTexts: string[],
    phrases: DetectedSegmentVocalPhrase[],
    durationMs: number
  ): Map<number, DpVocalLineAnchor> {
    const anchors = new Map<number, DpVocalLineAnchor>();
    const N = lyricTexts.length;
    const M = phrases.length;
    if (N === 0 || M === 0 || durationMs <= 0) return anchors;

    const activeStartMs = phrases[0].globalStartMs;
    const activeEndMs = Math.max(activeStartMs + 1000, phrases[M - 1].globalEndMs);
    const activeVocalSpanMs = Math.max(1000, activeEndMs - activeStartMs);

    // DP over (i in 0..N, j in 0..M) maximizing full-song monotonic vocal-to-lyric coverage
    // without hard lexical cutoffs that drop accented/Pidgin phrases or leave vocal spaces empty.
    const dp: Float64Array[] = Array.from({ length: N + 1 }, () => new Float64Array(M + 1));
    const choice: Uint8Array[] = Array.from({ length: N + 1 }, () => new Uint8Array(M + 1));
    // choice: 0 = skip line i-1, 1 = skip phrase j-1, 2 = match line i-1 with phrase j-1

    const SKIP_LINE_PENALTY = 0.045;
    const SKIP_VOCAL_PHRASE_PENALTY = 0.03;

    for (let i = 1; i <= N; i += 1) {
      dp[i][0] = dp[i - 1][0] - SKIP_LINE_PENALTY;
      choice[i][0] = 0;
    }
    for (let j = 1; j <= M; j += 1) {
      const phClarity = phrases[j - 1].vocalClarity;
      dp[0][j] = dp[0][j - 1] - (phClarity >= 0.55 ? SKIP_VOCAL_PHRASE_PENALTY : 0.005);
      choice[0][j] = 1;
    }

    for (let i = 1; i <= N; i += 1) {
      const lineRatio = N === 1 ? 0.5 : (i - 1) / (N - 1);
      const lText = lyricTexts[i - 1];
      const wordCount = Math.max(1, lText.trim().split(/\s+/).filter(Boolean).length);
      const expectedPhraseDurMs = Math.min(6500, Math.max(900, wordCount * 380));

      for (let j = 1; j <= M; j += 1) {
        const ph = phrases[j - 1];
        // Option 0: leave lyric line i-1 unanchored for now
        let best = dp[i - 1][j] - SKIP_LINE_PENALTY;
        let bestAct = 0;

        // Option 1: skip vocal phrase j-1 (e.g. ad-lib / extra vocal riff when M > N)
        const skipPhScore =
          dp[i][j - 1] - (ph.vocalClarity >= 0.55 ? SKIP_VOCAL_PHRASE_PENALTY : 0.005);
        if (skipPhScore > best) {
          best = skipPhScore;
          bestAct = 1;
        }

        // Option 2: match lyric line i-1 onto sung vocal phrase j-1
        const lexSim = ph.heardTranscript
          ? computeLyricPhraseSimilarity(lText, ph.heardTranscript)
          : 0;
        const hintBonus = ph.matchedLineHint === i - 1 ? 0.52 : 0;
        const phraseMidOffset = Math.max(
          0,
          (ph.globalStartMs + ph.globalEndMs) * 0.5 - activeStartMs
        );
        const phraseRatio = Math.min(1, phraseMidOffset / activeVocalSpanMs);
        const drift = Math.abs(lineRatio - phraseRatio);
        const chronoAlignment = Math.max(0.18, 1 - drift * 0.92);

        const actualPhDur = Math.max(200, ph.globalEndMs - ph.globalStartMs);
        const durRatio =
          Math.min(actualPhDur, expectedPhraseDurMs) /
          Math.max(actualPhDur, expectedPhraseDurMs);
        const acousticPresenceGain = 0.22 * ph.vocalClarity * (0.55 + 0.45 * durRatio);

        const matchGain =
          (lexSim * 0.85 + hintBonus + acousticPresenceGain) *
          chronoAlignment *
          (0.68 + 0.32 * ph.vocalClarity);

        const candScore = dp[i - 1][j - 1] + matchGain;
        if (candScore >= best) {
          best = candScore;
          bestAct = 2;
        }

        dp[i][j] = best;
        choice[i][j] = bestAct;
      }
    }

    let ci = N;
    let cj = M;
    while (ci > 0 && cj > 0) {
      const act = choice[ci][cj];
      if (act === 2) {
        const lineIdx = ci - 1;
        const phIdx = cj - 1;
        const ph = phrases[phIdx];
        const lex = ph.heardTranscript
          ? computeLyricPhraseSimilarity(lyricTexts[lineIdx], ph.heardTranscript)
          : 0;
        const sim = Math.max(
          lex,
          ph.matchedLineHint === lineIdx ? 0.82 : Math.min(0.66, ph.vocalClarity * 0.78)
        );
        anchors.set(lineIdx, {
          lineIndex: lineIdx,
          phraseIndex: phIdx,
          startMs: ph.globalStartMs,
          endMs: ph.globalEndMs,
          similarity: Number(sim.toFixed(2)),
          heardTranscript: (ph.heardTranscript || '[vocal phrase onset]').slice(0, 120),
        });
        ci -= 1;
        cj -= 1;
      } else if (act === 1) {
        cj -= 1;
      } else {
        ci -= 1;
      }
    }

    return anchors;
  }

  // Multimodal Gemini models supporting structured JSON output (responseMimeType: "application/json" + responseSchema).
  // NOTE: 'gemini-3.5-transcribe' is strictly a plain-text speech transcription model where JSON mode is NOT enabled
  // and must NEVER be called with responseMimeType: "application/json" or responseSchema.
  const KARAOKE_JSON_COMPATIBLE_MODELS = [
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-flash-latest',
    'gemini-3.1-flash-lite',
  ] as const;

  let preferredKaraokeJsonModel: string = KARAOKE_JSON_COMPATIBLE_MODELS[0];
  let lastKaraokeStructuredMode: 'json_schema' | 'plain_text_fallback' = 'json_schema';
  const karaokeJsonDisabledModels = new Set<string>();
  const karaokeUnavailableModels = new Set<string>();

  function isJsonModeUnsupportedError(err: unknown): boolean {
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    return (
      msg.includes('json mode is not enabled') ||
      msg.includes('response_mime_type') ||
      msg.includes('responsemimetype') ||
      msg.includes('response_schema') ||
      msg.includes('responseschema') ||
      msg.includes('controlled generation') ||
      msg.includes('structured output is not supported') ||
      (msg.includes('invalid_argument') &&
        (msg.includes('json') || msg.includes('schema') || msg.includes('mime')))
    );
  }

  function isModelUnavailableError(err: unknown): boolean {
    const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
    return (
      msg.includes('not_found') ||
      msg.includes('404') ||
      msg.includes('is not found for api version') ||
      msg.includes('not supported for generatecontent')
    );
  }

  function formatUserFacingAiSyncError(rawMsg: string): string {
    const lower = String(rawMsg || '').toLowerCase();
    if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted') || lower.includes('rate')) {
      return 'High AI studio demand (rate limit reached). Wait a few seconds and retry from your saved segment checkpoint.';
    }
    if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
      return 'AI studio credentials require verification in Settings > Secrets.';
    }
    if (lower.includes('abort') || lower.includes('timed out') || lower.includes('timeout') || lower.includes('deadline')) {
      return 'Segment analysis timed out before completing.';
    }
    if (lower.includes('fetch') || lower.includes('network') || lower.includes('econnreset') || lower.includes('503') || lower.includes('unavailable')) {
      return 'Temporary network interruption while contacting the AI alignment service.';
    }
    if (lower.includes('json mode') || lower.includes('invalid_argument') || lower.includes('json')) {
      return 'AI structured response validation required an additional retry.';
    }
    return rawMsg
      .replace(/\{[\s\S]*\}/g, '')
      .replace(/Cloud\s+Firestore|Firestore|Firebase|Gemini|Google/gi, 'Kamweflex AI')
      .trim()
      .slice(0, 140) || 'Temporary AI alignment interruption.';
  }

  function extractStructuredJsonFromText(rawInput: string): unknown {
    const stripped = String(rawInput || '')
      .replace(/^[\uFEFF\s]+/, '')
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```\s*$/i, '')
      .trim();
    if (!stripped) {
      throw new Error('Empty response received from AI alignment model.');
    }

    const sanitizeJsonCandidate = (src: string): string =>
      src
        .replace(/,\s*([}\]])/g, '$1')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

    try {
      return JSON.parse(sanitizeJsonCandidate(stripped));
    } catch {
      // Scan for outermost balanced JSON object {...} or array [...] inside plain-text response
      const firstBrace = stripped.indexOf('{');
      const firstBracket = stripped.indexOf('[');
      let startIdx = -1;
      let openChar = '{';
      let closeChar = '}';
      if (firstBrace >= 0 && (firstBracket < 0 || firstBrace < firstBracket)) {
        startIdx = firstBrace;
        openChar = '{';
        closeChar = '}';
      } else if (firstBracket >= 0) {
        startIdx = firstBracket;
        openChar = '[';
        closeChar = ']';
      }
      if (startIdx < 0) {
        throw new Error('No JSON structure found in model response.');
      }

      let depth = 0;
      let inString = false;
      let escaped = false;
      for (let i = startIdx; i < stripped.length; i += 1) {
        const ch = stripped[i];
        if (inString) {
          if (escaped) {
            escaped = false;
          } else if (ch === '\\') {
            escaped = true;
          } else if (ch === '"') {
            inString = false;
          }
          continue;
        }
        if (ch === '"') {
          inString = true;
        } else if (ch === openChar) {
          depth += 1;
        } else if (ch === closeChar) {
          depth -= 1;
          if (depth === 0) {
            const candidateSlice = stripped.slice(startIdx, i + 1);
            return JSON.parse(sanitizeJsonCandidate(candidateSlice));
          }
        }
      }
      throw new Error('Incomplete or truncated JSON structure in model response.');
    }
  }

  function parseTimestampTokenToMs(token: string): number | null {
    const clean = token.trim().replace(/^\[|\]$|^<|>$/g, '').trim();
    if (/^\d+(\.\d+)?\s*ms$/i.test(clean)) {
      return Math.round( parseFloat(clean) );
    }
    if (/^\d+(\.\d+)?\s*s$/i.test(clean)) {
      return Math.round( parseFloat(clean) * 1000 );
    }
    const mmSsMatch = clean.match(/^(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?$/);
    if (mmSsMatch) {
      const mins = parseInt(mmSsMatch[1], 10);
      const secs = parseInt(mmSsMatch[2], 10);
      const fracRaw = mmSsMatch[3] || '0';
      const fracMs =
        fracRaw.length === 1
          ? parseInt(fracRaw, 10) * 100
          : fracRaw.length === 2
          ? parseInt(fracRaw, 10) * 10
          : parseInt(fracRaw.slice(0, 3), 10);
      return (mins * 60 + secs) * 1000 + fracMs;
    }
    if (/^\d{1,7}$/.test(clean)) {
      return parseInt(clean, 10);
    }
    return null;
  }

  function matchTranscriptToLyricCatalogIndex(
    transcript: string,
    compactCatalog: Array<{ i: number; t: string }>,
    approxSongRatio: number
  ): number {
    const normHeard = transcript
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!normHeard || compactCatalog.length === 0) return -1;
    const heardTokens = new Set(normHeard.split(' ').filter((w) => w.length >= 2));
    if (heardTokens.size === 0) return -1;

    let bestIdx = -1;
    let bestScore = 0.34;
    for (const entry of compactCatalog) {
      const normRef = entry.t
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!normRef) continue;
      const refTokens = normRef.split(' ').filter((w) => w.length >= 2);
      if (refTokens.length === 0) continue;
      let hits = 0;
      for (const tok of refTokens) {
        if (heardTokens.has(tok)) hits += 1;
      }
      const overlap = hits / Math.max(refTokens.length, heardTokens.size);
      const posRatio = entry.i / Math.max(1, compactCatalog.length - 1);
      const posProximity = Math.max(0, 1 - Math.abs(posRatio - approxSongRatio) * 0.35);
      const combined = overlap * 0.85 + posProximity * 0.15;
      if (overlap >= 0.35 && combined > bestScore) {
        bestScore = combined;
        bestIdx = entry.i;
      }
    }
    return bestIdx;
  }

  function parsePlainTextSegmentPhrasesFallback(
    rawText: string,
    clipDurationMs: number,
    compactCatalog: Array<{ i: number; t: string }>,
    approxSongRatio: number
  ): {
    hasLeadVocals: boolean;
    phrases: Array<{
      offsetStartMs: number;
      offsetEndMs: number;
      heardTranscript: string;
      matchedLineHint: number;
      vocalClarity: number;
    }>;
  } | null {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return null;
    if (/^(no\s+vocals?|instrumental(\s+only)?|silence|none|\[instrumental\])$/i.test(trimmed)) {
      return { hasLeadVocals: false, phrases: [] };
    }

    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('```'));

    const parsedPhrases: Array<{
      offsetStartMs: number;
      offsetEndMs: number;
      heardTranscript: string;
      matchedLineHint: number;
      vocalClarity: number;
    }> = [];

    for (const row of lines) {
      // Match patterns like "[00:04.20 - 00:07.80] lyric", "[00:04.20] lyric", or "4200 - 7800: lyric"
      const rangeMatch = row.match(
        /^[\[<]?\s*(\d{1,2}:\d{2}(?:[.:]\d{1,3})?|\d+(?:\.\d+)?\s*(?:ms|s)?)\s*(?:[-–—>to]+)\s*(\d{1,2}:\d{2}(?:[.:]\d{1,3})?|\d+(?:\.\d+)?\s*(?:ms|s)?)\s*[\]>:]?\s*(.+)$/i
      );
      if (rangeMatch) {
        const sMs = parseTimestampTokenToMs(rangeMatch[1]);
        const eMs = parseTimestampTokenToMs(rangeMatch[2]);
        const txt = rangeMatch[3].replace(/^[-:|]+\s*/, '').trim();
        if (sMs !== null && eMs !== null && txt) {
          parsedPhrases.push({
            offsetStartMs: Math.max(0, Math.min(clipDurationMs - 80, sMs)),
            offsetEndMs: Math.max(sMs + 140, Math.min(clipDurationMs, eMs)),
            heardTranscript: txt.slice(0, 200),
            matchedLineHint: matchTranscriptToLyricCatalogIndex(txt, compactCatalog, approxSongRatio),
            vocalClarity: 0.72,
          });
          continue;
        }
      }

      const singleMatch = row.match(
        /^[\[<]?\s*(\d{1,2}:\d{2}(?:[.:]\d{1,3})?|\d+\s*(?:ms|s))\s*[\]>:]+\s*(.+)$/i
      );
      if (singleMatch) {
        const sMs = parseTimestampTokenToMs(singleMatch[1]);
        const txt = singleMatch[2].replace(/^[-:|]+\s*/, '').trim();
        if (sMs !== null && txt) {
          const clampS = Math.max(0, Math.min(clipDurationMs - 120, sMs));
          parsedPhrases.push({
            offsetStartMs: clampS,
            offsetEndMs: Math.min(clipDurationMs, clampS + 2200),
            heardTranscript: txt.slice(0, 200),
            matchedLineHint: matchTranscriptToLyricCatalogIndex(txt, compactCatalog, approxSongRatio),
            vocalClarity: 0.68,
          });
        }
      }
    }

    if (parsedPhrases.length > 0) {
      for (let i = 0; i < parsedPhrases.length - 1; i += 1) {
        if (parsedPhrases[i].offsetEndMs > parsedPhrases[i + 1].offsetStartMs) {
          parsedPhrases[i].offsetEndMs = Math.max(
            parsedPhrases[i].offsetStartMs + 120,
            parsedPhrases[i + 1].offsetStartMs
          );
        }
      }
      return { hasLeadVocals: true, phrases: parsedPhrases };
    }

    // Plain un-timestamped transcript fallback (e.g., from gemini-3.5-transcribe): distribute vocal lines proportionally across active clip window
    const cleanSentences = lines
      .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((l) => l.length >= 2 && !/^[\[{]/.test(l));
    if (cleanSentences.length === 0) return null;

    const slotMs = Math.max(300, Math.floor((clipDurationMs * 0.9) / cleanSentences.length));
    const startPad = Math.round(clipDurationMs * 0.05);
    const distributed = cleanSentences.map((txt, idx) => {
      const sMs = Math.min(clipDurationMs - 150, startPad + idx * slotMs);
      const eMs = Math.min(clipDurationMs, Math.max(sMs + 140, sMs + Math.round(slotMs * 0.88)));
      return {
        offsetStartMs: sMs,
        offsetEndMs: eMs,
        heardTranscript: txt.slice(0, 200),
        matchedLineHint: matchTranscriptToLyricCatalogIndex(txt, compactCatalog, approxSongRatio),
        vocalClarity: 0.58,
      };
    });
    return { hasLeadVocals: true, phrases: distributed };
  }

  async function sleepWithAbort(ms: number, abortSignal: AbortSignal): Promise<void> {
    if (abortSignal.aborted || ms <= 0) return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      abortSignal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
    });
  }

  async function callGeminiJsonWithRetry<T>(params: {
    aiInstance: GoogleGenAI;
    primaryModel?: string;
    parts: Array<Record<string, unknown>>;
    systemInstruction?: string;
    responseSchema: Record<string, unknown>;
    plainTextFormatGuide: string;
    plainTextFallbackParser?: (rawText: string) => T | null;
    validateResult?: (candidate: T) => T;
    audioTranscribeFallback?: {
      mimeType: string;
      base64Data: string;
      clipDurationMs: number;
      compactCatalog: Array<{ i: number; t: string }>;
      approxSongRatio: number;
    };
    abortSignal: AbortSignal;
    timeoutMs?: number;
    maxAttempts?: number;
    onAttempt?: (attempt: number, statusDetail?: string) => void;
  }): Promise<{
    parsed: T;
    callsUsed: number;
    modelUsed: string;
    modeUsed: 'json_schema' | 'plain_text_fallback';
  }> {
    const maxAttempts = params.maxAttempts ?? 3;
    const perAttemptTimeoutMs = params.timeoutMs ?? 46_000;
    let callsUsed = 0;
    let lastErr: unknown = null;
    let validationFeedback = '';

    const runSingleModelCall = async (
      modelName: string,
      useJsonMode: boolean,
      extraTextPrompt?: string
    ): Promise<string> => {
      if (params.abortSignal.aborted) {
        throw new Error('Request cancelled by artist.');
      }
      callsUsed += 1;
      const attemptAbort = new AbortController();
      const parentAbortListener = () => attemptAbort.abort();
      params.abortSignal.addEventListener('abort', parentAbortListener, { once: true });
      const timer = setTimeout(() => {
        attemptAbort.abort();
      }, perAttemptTimeoutMs);

      try {
        const useThinking =
          modelName.startsWith('gemini-3.8-') || modelName.startsWith('gemini-4-');
        const effectiveParts = extraTextPrompt
          ? [...params.parts, { text: extraTextPrompt }]
          : params.parts;
        const effectiveSysInstruction = useJsonMode
          ? params.systemInstruction
          : [
              params.systemInstruction || '',
              'IMPORTANT: JSON mode is disabled on this transport. Return ONLY raw valid JSON matching the exact schema requested — no markdown code fences, no commentary before or after the JSON object.',
            ]
              .filter(Boolean)
              .join(' ');

        const response = await params.aiInstance.models.generateContent({
          model: modelName,
          contents: { parts: effectiveParts },
          config: {
            ...(effectiveSysInstruction ? { systemInstruction: effectiveSysInstruction } : {}),
            ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            ...(useJsonMode
              ? {
                  responseMimeType: 'application/json',
                  responseSchema: params.responseSchema,
                }
              : {}),
            abortSignal: attemptAbort.signal,
          },
        });
        return String(response.text || '').trim();
      } finally {
        clearTimeout(timer);
        params.abortSignal.removeEventListener('abort', parentAbortListener);
      }
    };

    // Build ordered JSON-compatible model candidates (preferred working model first, never gemini-3.5-transcribe)
    const buildJsonCandidates = (): string[] => {
      const seeds = [
        params.primaryModel && !params.primaryModel.includes('transcribe')
          ? params.primaryModel
          : preferredKaraokeJsonModel,
        preferredKaraokeJsonModel,
        ...KARAOKE_JSON_COMPATIBLE_MODELS,
      ];
      const unique: string[] = [];
      for (const m of seeds) {
        if (
          m &&
          !unique.includes(m) &&
          !karaokeJsonDisabledModels.has(m) &&
          !karaokeUnavailableModels.has(m)
        ) {
          unique.push(m);
        }
      }
      return unique;
    };

    // TIER 1: Structured JSON Mode across JSON-capable Gemini multimodal models
    let jsonAttempt = 0;
    const initialJsonCandidates = buildJsonCandidates();
    if (initialJsonCandidates.length > 0) {
      let modelCursor = 0;
      while (jsonAttempt < maxAttempts) {
        if (params.abortSignal.aborted) {
          throw new Error('Request cancelled by artist.');
        }
        const liveCandidates = buildJsonCandidates();
        if (liveCandidates.length === 0) break;

        const chosenModel = liveCandidates[modelCursor % liveCandidates.length];
        jsonAttempt += 1;
        params.onAttempt?.(jsonAttempt, `Structured JSON (${chosenModel})`);

        try {
          const rawText = await runSingleModelCall(
            chosenModel,
            true,
            validationFeedback ? `\nVALIDATION CORRECTION REQUIRED:\n${validationFeedback}` : undefined
          );
          const extracted = extractStructuredJsonFromText(rawText) as T;
          const validated = params.validateResult ? params.validateResult(extracted) : extracted;
          preferredKaraokeJsonModel = chosenModel;
          lastKaraokeStructuredMode = 'json_schema';
          return {
            parsed: validated,
            callsUsed,
            modelUsed: chosenModel,
            modeUsed: 'json_schema',
          };
        } catch (err) {
          lastErr = err;
          if (params.abortSignal.aborted) {
            throw new Error('Request cancelled by artist.');
          }
          if (isJsonModeUnsupportedError(err)) {
            // Immediately switch to next JSON-capable model without wasting retry budget or backoff
            karaokeJsonDisabledModels.add(chosenModel);
            jsonAttempt -= 1;
            continue;
          }
          if (isModelUnavailableError(err)) {
            karaokeUnavailableModels.add(chosenModel);
            jsonAttempt -= 1;
            continue;
          }
          const errMsg = err instanceof Error ? err.message : String(err);
          if (errMsg.startsWith('Validation failed:')) {
            validationFeedback = errMsg;
          }
          modelCursor += 1;
          if (jsonAttempt < maxAttempts) {
            await sleepWithAbort(Math.min(4500, 1000 * Math.pow(2, jsonAttempt - 1)), params.abortSignal);
          }
        }
      }
    }

    // TIER 2: Plain-Text Structured Extraction & Validation Fallback (when JSON mode is unavailable or rejected)
    const plainTextModels = [
      preferredKaraokeJsonModel,
      ...KARAOKE_JSON_COMPATIBLE_MODELS,
    ].filter((m, idx, arr) => m && arr.indexOf(m) === idx && !karaokeUnavailableModels.has(m));

    for (let ptAttempt = 1; ptAttempt <= 2 && plainTextModels.length > 0; ptAttempt += 1) {
      if (params.abortSignal.aborted) {
        throw new Error('Request cancelled by artist.');
      }
      const ptModel = plainTextModels[(ptAttempt - 1) % plainTextModels.length];
      params.onAttempt?.(jsonAttempt + ptAttempt, `Structured fallback (${ptModel})`);

      try {
        const extraGuide = [
          params.plainTextFormatGuide,
          validationFeedback
            ? `PREVIOUS RESPONSE FAILED VALIDATION (${validationFeedback}). Fix all timestamps and fields strictly.`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        const rawPlain = await runSingleModelCall(ptModel, false, extraGuide);
        let candidate: T | null = null;
        try {
          candidate = extractStructuredJsonFromText(rawPlain) as T;
        } catch (parseErr) {
          if (params.plainTextFallbackParser) {
            candidate = params.plainTextFallbackParser(rawPlain);
          }
          if (!candidate) throw parseErr;
        }

        const validated = params.validateResult ? params.validateResult(candidate) : candidate;
        lastKaraokeStructuredMode = 'plain_text_fallback';
        return {
          parsed: validated,
          callsUsed,
          modelUsed: ptModel,
          modeUsed: 'plain_text_fallback',
        };
      } catch (ptErr) {
        lastErr = ptErr;
        if (params.abortSignal.aborted) {
          throw new Error('Request cancelled by artist.');
        }
        if (isModelUnavailableError(ptErr)) {
          karaokeUnavailableModels.add(ptModel);
        }
        const ptMsg = ptErr instanceof Error ? ptErr.message : String(ptErr);
        if (ptMsg.startsWith('Validation failed:')) {
          validationFeedback = ptMsg;
        }
        if (ptAttempt < 2) {
          await sleepWithAbort(1200, params.abortSignal);
        }
      }
    }

    // TIER 3: Dedicated Plain-Text Speech Transcription Safety Net (gemini-3.5-transcribe, NO JSON mode)
    if (params.audioTranscribeFallback && !karaokeUnavailableModels.has('gemini-3.5-transcribe')) {
      const fb = params.audioTranscribeFallback;
      try {
        params.onAttempt?.(jsonAttempt + 3, 'Acoustic transcription fallback');
        callsUsed += 1;
        const transcribeAbort = new AbortController();
        const onParentAbort = () => transcribeAbort.abort();
        params.abortSignal.addEventListener('abort', onParentAbort, { once: true });
        const tTimer = setTimeout(() => transcribeAbort.abort(), perAttemptTimeoutMs);
        try {
          const sttResp = await params.aiInstance.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: fb.mimeType,
                    data: fb.base64Data,
                  },
                },
                {
                  text: `Transcribe every sung or rapped vocal phrase heard in this ${Math.round(
                    fb.clipDurationMs / 1000
                  )}s audio clip, one vocal line per row. If instrumental with no vocals, write ONLY: INSTRUMENTAL`,
                },
              ],
            },
            config: {
              abortSignal: transcribeAbort.signal,
            },
          });
          const parsedStt = parsePlainTextSegmentPhrasesFallback(
            String(sttResp.text || ''),
            fb.clipDurationMs,
            fb.compactCatalog,
            fb.approxSongRatio
          ) as unknown as T | null;
          if (parsedStt) {
            const validated = params.validateResult ? params.validateResult(parsedStt) : parsedStt;
            lastKaraokeStructuredMode = 'plain_text_fallback';
            return {
              parsed: validated,
              callsUsed,
              modelUsed: 'gemini-3.5-transcribe',
              modeUsed: 'plain_text_fallback',
            };
          }
        } finally {
          clearTimeout(tTimer);
          params.abortSignal.removeEventListener('abort', onParentAbort);
        }
      } catch (sttErr) {
        lastErr = sttErr;
      }
    }

    throw lastErr instanceof Error
      ? lastErr
      : new Error('Temporary AI alignment error after automatic retries.');
  }

  function formatMsClock(ms: number): string {
    const safeMs = Math.max(0, Math.round(ms));
    const totalSec = Math.floor(safeMs / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function formatMsToLrcTag(ms: number): string {
    const clamped = Math.max(0, Math.round(ms));
    const totalSec = clamped / 1000;
    const mins = Math.floor(totalSec / 60);
    const secs = Math.floor(totalSec % 60);
    const hundredths = Math.floor((clamped % 1000) / 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(
      hundredths
    ).padStart(2, '0')}`;
  }

  function generateLrcDocument(params: {
    title: string;
    artistName: string;
    durationMs: number;
    lines: Array<{
      text: string;
      startMs: number | null;
      words?: Array<{ word: string; startMs: number }>;
    }>;
    includeWordTags: boolean;
  }): string {
    const header: string[] = [
      `[ti:${params.title.replace(/[\r\n\]]/g, ' ').trim()}]`,
      `[ar:${params.artistName.replace(/[\r\n\]]/g, ' ').trim()}]`,
      `[by:KamweFlex AI Lyrics Sync Studio]`,
    ];
    if (params.durationMs > 0) {
      header.push(`[length:${formatMsToLrcTag(params.durationMs).slice(0, 5)}]`);
    }
    const body = params.lines
      .filter((ln) => typeof ln.startMs === 'number' && ln.text.trim().length > 0)
      .map((ln) => {
        const lineTag = `[${formatMsToLrcTag(ln.startMs as number)}]`;
        if (params.includeWordTags && Array.isArray(ln.words) && ln.words.length > 0) {
          const enhancedWords = ln.words
            .map((w) => `<${formatMsToLrcTag(w.startMs)}>${w.word}`)
            .join(' ');
          return `${lineTag} ${enhancedWords}`;
        }
        return `${lineTag} ${ln.text}`;
      });
    return [...header, '', ...body].join('\n');
  }

  // Quota, Live Config & Dynamic Pricing Status Endpoint for AI Sync Studio UI
  app.get('/api/lyrics/ai-sync/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = token ? await verifyFirebaseIdTokenOnServer(token) : null;
    if (!verified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const songId = String(req.query.songId || '').trim();
    const [cfg, adminCheck, profileInfo] = await Promise.all([
      getLiveKaraokeAiConfig(),
      verifyAdminOnServer(token),
      fetchArtistProfileInfoOnServer(token, verified.uid),
    ]);
    const policy = ensureArtistAiPolicy(verified.uid, profileInfo.artistName);
    const quota = getArtistAiSyncQuota(verified.uid, cfg);
    const pricing = evaluateArtistAiSyncPricing({
      uid: verified.uid,
      isAdminUser: Boolean(adminCheck),
      artistVerified: profileInfo.artistVerified,
      songId,
      cfg,
    });

    // Report any unfinished resumable checkpoint for this artist + song
    let activeCheckpoint: {
      checkpointId: string;
      completedSegments: number;
      totalSegments: number;
      durationMs: number;
      updatedAtMs: number;
    } | null = null;
    if (songId) {
      for (const ck of Object.values(aiSyncCheckpoints)) {
        if (ck.artistId === verified.uid && ck.songId === songId) {
          const doneCount = Object.keys(ck.completedSegments || {}).length;
          if (doneCount > 0 && doneCount <= ck.totalSegments) {
            if (!activeCheckpoint || ck.updatedAtMs > activeCheckpoint.updatedAtMs) {
              activeCheckpoint = {
                checkpointId: ck.checkpointId,
                completedSegments: doneCount,
                totalSegments: ck.totalSegments,
                durationMs: ck.durationMs,
                updatedAtMs: ck.updatedAtMs,
              };
            }
          }
        }
      }
    }

    res.json({
      ok: true,
      available: Boolean(getServerGeminiInstance()),
      maxAudioMb: cfg.maxAudioMb,
      maxDurationSec: cfg.maxDurationSec,
      chargeCoinsEnabled: cfg.chargeCoinsEnabled,
      costCoins: pricing.requiredCoins,
      chargeMode: cfg.chargeMode,
      chargeTiming: pricing.chargeTiming,
      pricingReason: pricing.pricingReason,
      failedRequestRefund: cfg.failedRequestRefund,
      requireApproval: cfg.requireApproval,
      freeTrialRemaining: pricing.freeTrialRemaining,
      bonusRequestsRemaining: pricing.bonusRequestsRemaining,
      suspended: !adminCheck && policy.suspended,
      suspendReason: !adminCheck && policy.suspended ? policy.suspendReason : '',
      quota,
      resumableCheckpoint: activeCheckpoint,
    });
  });

  // Safe Cancellation & Optional Checkpoint Reset Endpoint
  app.post('/api/lyrics/ai-sync/cancel', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = idToken ? await verifyFirebaseIdTokenOnServer(idToken) : null;
    if (!verified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const songId = String(req.body?.songId || '').trim();
    const clearCheckpoint = Boolean(req.body?.clearCheckpoint);
    const isAdminUser = Boolean(await verifyAdminOnServer(idToken));

    let cancelledJob = false;
    if (songId) {
      const activeJob = activeAiSyncJobs.get(songId);
      if (activeJob && (activeJob.artistId === verified.uid || isAdminUser)) {
        activeJob.abortCtrl.abort();
        activeAiSyncJobs.delete(songId);
        cancelledJob = true;
      }
      if (clearCheckpoint) {
        for (const [k, ck] of Object.entries(aiSyncCheckpoints)) {
          if (ck.songId === songId && (ck.artistId === verified.uid || isAdminUser)) {
            delete aiSyncCheckpoints[k];
          }
        }
        saveAiSyncCheckpointsStore();
      }
    }
    res.json({ ok: true, cancelledJob, clearedCheckpoint: clearCheckpoint });
  });

  // Verified Coin Billing Event Sync (Post-success charge or automatic failure refund)
  app.post('/api/lyrics/ai-sync/record-billing', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = idToken ? await verifyFirebaseIdTokenOnServer(idToken) : null;
    if (!verified) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const { kind, txId, songId, eventId } = req.body || {};
    const cleanSongId = String(songId || '').trim();
    const cleanEventId = String(eventId || '').trim();

    if (kind === 'charge') {
      const check = await verifyLedgerCoinTxOnServer({
        idToken,
        expectedUid: verified.uid,
        txId: String(txId || ''),
        expectedType: 'ai_lyrics_sync',
      });
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      const cleanTx = String(txId || '').trim();
      if (!karaokeTelemetry.usedPaymentTxIds.includes(cleanTx)) {
        karaokeTelemetry.usedPaymentTxIds.push(cleanTx);
      }
      const policy = ensureArtistAiPolicy(verified.uid);
      if (cleanSongId && !policy.chargedSongIds.includes(cleanSongId)) {
        policy.chargedSongIds.push(cleanSongId);
      }
      const targetEv = cleanEventId
        ? [...karaokeTelemetry.events].reverse().find((e) => e.id === cleanEventId && e.artistId === verified.uid)
        : [...karaokeTelemetry.events].reverse().find((e) => e.songId === cleanSongId && e.artistId === verified.uid);
      if (targetEv && !targetEv.paymentTxId) {
        targetEv.coinsCharged = check.amountCoins;
        targetEv.paymentTxId = cleanTx;
      }
      saveKaraokeTelemetryStore();
      res.json({ ok: true, amountCoins: check.amountCoins });
      return;
    }

    if (kind === 'refund') {
      const check = await verifyLedgerCoinTxOnServer({
        idToken,
        expectedUid: verified.uid,
        txId: String(txId || ''),
        expectedType: 'ai_lyrics_refund',
      });
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      const cleanTx = String(txId || '').trim();
      const targetEv = cleanEventId
        ? [...karaokeTelemetry.events].reverse().find((e) => e.id === cleanEventId && e.artistId === verified.uid)
        : [...karaokeTelemetry.events]
            .reverse()
            .find((e) => e.artistId === verified.uid && !e.success && !e.refundTxId);
      if (targetEv && !targetEv.refundTxId) {
        targetEv.coinsRefunded = check.amountCoins;
        targetEv.refundTxId = cleanTx;
      }
      if (cleanSongId) {
        const policy = ensureArtistAiPolicy(verified.uid);
        policy.chargedSongIds = policy.chargedSongIds.filter((id) => id !== cleanSongId);
        // Clear verifiedPaymentTxId on checkpoints if coins were refunded
        for (const ck of Object.values(aiSyncCheckpoints)) {
          if (ck.songId === cleanSongId && ck.artistId === verified.uid) {
            delete ck.verifiedPaymentTxId;
            delete ck.preChargedCoins;
          }
        }
        saveAiSyncCheckpointsStore();
      }
      saveKaraokeTelemetryStore();
      res.json({ ok: true, amountCoins: check.amountCoins });
      return;
    }

    res.status(400).json({ error: 'Invalid billing event kind.' });
  });

  // Streaming NDJSON Complete Multi-Segment Forced-Alignment Endpoint (POST /api/lyrics/ai-sync)
  app.post('/api/lyrics/ai-sync', async (req, res) => {
    const requestStartedMs = Date.now();
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    const telemetryEventId = `aisync_ev_${requestStartedMs}_${Math.random().toString(36).slice(2, 8)}`;
    let trackedArtistId = 'unknown';
    let trackedArtistName = 'Artist';
    let trackedSongId = String(req.body?.songId || '').trim();
    let trackedTitle = 'Untitled Song';
    let trackedIsAdminRun = false;
    let trackedCountedQuota = false;
    let trackedPreChargedCoins = 0;
    let trackedPaymentTxId = '';
    let trackedApiCalls = 0;
    let trackedAudioDurSec = 0;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let liveStageState = {
      stage: 'preparing_audio',
      stageLabel: 'Preparing audio',
      percent: 4,
      currentAudioMs: 0,
      totalAudioMs: 0,
      completedSegments: 0,
      totalSegments: 0,
      completedLines: 0,
      totalLines: 0,
      linesPercent: 0,
      currentSectionLabel: 'Initializing',
      isRepairingMissing: false,
      repairedLinesCount: 0,
    };

    const stopHeartbeat = () => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`${JSON.stringify(payload)}\n`);
      }
    };

    const emitStageProgress = (update: {
      stage: string;
      stageLabel: string;
      percent: number;
      message: string;
      currentAudioMs?: number;
      totalAudioMs?: number;
      completedSegments?: number;
      totalSegments?: number;
      completedLines?: number;
      totalLines?: number;
      linesPercent?: number;
      currentSectionLabel?: string;
      isRepairingMissing?: boolean;
      repairedLinesCount?: number;
    }) => {
      // Strictly clamp intermediate progress below 99% until final validation passes
      const safePct = Math.max(1, Math.min(99, Math.round(update.percent)));
      const nextTotalLines =
        typeof update.totalLines === 'number'
          ? Math.max(0, Math.round(update.totalLines))
          : liveStageState.totalLines;
      const nextCompletedLines =
        typeof update.completedLines === 'number'
          ? Math.max(0, Math.min(nextTotalLines || 9999, Math.round(update.completedLines)))
          : liveStageState.completedLines;
      const computedLinesPct =
        typeof update.linesPercent === 'number'
          ? Math.max(0, Math.min(99, Math.round(update.linesPercent)))
          : nextTotalLines > 0
          ? Math.max(0, Math.min(99, Math.round((nextCompletedLines / nextTotalLines) * 100)))
          : liveStageState.linesPercent;

      liveStageState = {
        stage: update.stage,
        stageLabel: update.stageLabel,
        percent: safePct,
        currentAudioMs:
          typeof update.currentAudioMs === 'number'
            ? Math.max(0, Math.round(update.currentAudioMs))
            : liveStageState.currentAudioMs,
        totalAudioMs:
          typeof update.totalAudioMs === 'number'
            ? Math.max(0, Math.round(update.totalAudioMs))
            : liveStageState.totalAudioMs,
        completedSegments:
          typeof update.completedSegments === 'number'
            ? update.completedSegments
            : liveStageState.completedSegments,
        totalSegments:
          typeof update.totalSegments === 'number'
            ? update.totalSegments
            : liveStageState.totalSegments,
        completedLines: nextCompletedLines,
        totalLines: nextTotalLines,
        linesPercent: computedLinesPct,
        currentSectionLabel:
          typeof update.currentSectionLabel === 'string' && update.currentSectionLabel.trim()
            ? update.currentSectionLabel.trim()
            : liveStageState.currentSectionLabel,
        isRepairingMissing:
          typeof update.isRepairingMissing === 'boolean'
            ? update.isRepairingMissing
            : liveStageState.isRepairingMissing,
        repairedLinesCount:
          typeof update.repairedLinesCount === 'number'
            ? update.repairedLinesCount
            : liveStageState.repairedLinesCount,
      };
      sendEvent({
        type: 'progress',
        stage: liveStageState.stage,
        stageLabel: liveStageState.stageLabel,
        percent: liveStageState.percent,
        message: update.message,
        currentAudioMs: liveStageState.currentAudioMs,
        totalAudioMs: liveStageState.totalAudioMs,
        completedSegments: liveStageState.completedSegments,
        totalSegments: liveStageState.totalSegments,
        remainingSegments: Math.max(0, liveStageState.totalSegments - liveStageState.completedSegments),
        completedLines: liveStageState.completedLines,
        totalLines: liveStageState.totalLines,
        linesPercent: liveStageState.linesPercent,
        currentSectionLabel: liveStageState.currentSectionLabel,
        isRepairingMissing: liveStageState.isRepairingMissing,
        repairedLinesCount: liveStageState.repairedLinesCount,
      });
    };

    const recordFailureTelemetry = (
      code: string,
      category: 'rate_limit' | 'audio_processing' | 'ai_provider' | 'auth_validation',
      error: string
    ) => {
      if (trackedArtistId === 'unknown') return;
      const elapsedMs = Math.max(1, Date.now() - requestStartedMs);
      const audioMins = trackedAudioDurSec / 60;
      const estCost =
        trackedApiCalls > 0 ? Number((trackedApiCalls * 0.0004 + audioMins * 0.0018).toFixed(5)) : 0;
      karaokeTelemetry.events.push({
        id: telemetryEventId,
        timestampMs: Date.now(),
        timestampIso: new Date().toISOString(),
        artistId: trackedArtistId,
        artistName: trackedArtistName,
        songId: trackedSongId || 'unassigned',
        trackTitle: trackedTitle,
        isAdminRun: trackedIsAdminRun,
        countedAgainstQuota: trackedCountedQuota,
        success: false,
        processingTimeMs: elapsedMs,
        audioDurationSec: trackedAudioDurSec,
        apiCalls: trackedApiCalls,
        estimatedCostUsd: estCost,
        coinsCharged: trackedPreChargedCoins,
        coinsRefunded: 0,
        ...(trackedPaymentTxId ? { paymentTxId: trackedPaymentTxId } : {}),
        errorCode: code,
        errorCategory: category,
        errorMessage: error.slice(0, 300),
      });
      saveKaraokeTelemetryStore();
    };

    const failAndClose = (
      httpStatus: number,
      code: string,
      error: string,
      canFallbackToTap = true,
      category: 'rate_limit' | 'audio_processing' | 'ai_provider' | 'auth_validation' = 'auth_validation',
      eligibleForCoinRefund = false,
      extraPayload?: Record<string, unknown>
    ) => {
      stopHeartbeat();
      if (trackedSongId && activeAiSyncJobs.get(trackedSongId)?.artistId === trackedArtistId) {
        activeAiSyncJobs.delete(trackedSongId);
      }
      // Guarantee: NEVER charge users for failed or incomplete synchronization jobs!
      // Any run that pre-charged a valid KM Coin transaction and failed to reach 100% completion
      // is unconditionally eligible for automatic coin refund.
      const guaranteedRefundEligible =
        Boolean(trackedPaymentTxId) &&
        code !== 'COIN_PAYMENT_REQUIRED' &&
        code !== 'COIN_PAYMENT_INVALID'
          ? true
          : Boolean(eligibleForCoinRefund && trackedPaymentTxId);

      if (guaranteedRefundEligible && trackedSongId) {
        for (const ck of Object.values(aiSyncCheckpoints)) {
          if (ck.songId === trackedSongId && ck.verifiedPaymentTxId === trackedPaymentTxId) {
            delete ck.verifiedPaymentTxId;
            delete ck.preChargedCoins;
          }
        }
        saveAiSyncCheckpointsStore();
      }

      recordFailureTelemetry(code, category, error);
      if (!res.headersSent) {
        res.status(httpStatus);
      }
      sendEvent({
        type: 'error',
        code,
        error,
        canFallbackToTap,
        telemetryEventId,
        eligibleForCoinRefund: guaranteedRefundEligible,
        preChargedTxId: trackedPaymentTxId || undefined,
        ...(extraPayload || {}),
      });
      if (!res.writableEnded) {
        res.end();
      }
    };

    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      failAndClose(
        401,
        'AUTH_REQUIRED',
        'Please sign in to your artist account to use AI Sync Assistant.',
        true,
        'auth_validation'
      );
      return;
    }

    const verifiedUser = await verifyFirebaseIdTokenOnServer(idToken);
    if (!verifiedUser) {
      failAndClose(
        401,
        'INVALID_TOKEN',
        'Your login session expired. Please sign in again.',
        true,
        'auth_validation'
      );
      return;
    }
    trackedArtistId = verifiedUser.uid;

    const liveCfg = await getLiveKaraokeAiConfig();

    const aiInstance = getServerGeminiInstance();
    if (!aiInstance) {
      failAndClose(
        503,
        'AI_UNAVAILABLE',
        'AI alignment service is temporarily unavailable. You can synchronize immediately using Tap-to-Sync.',
        true,
        'ai_provider',
        true
      );
      return;
    }

    const body = req.body || {};
    const songId = String(body.songId || '').trim();
    trackedSongId = songId;
    const language = String(body.language || 'English').trim().slice(0, 40) || 'English';
    const wordSyncEnabled = Boolean(body.wordSyncEnabled);
    const preserveManualLocks = body.preserveManualLocks !== false;
    const isAdminBulkAction = Boolean(body.adminBulkMode);
    const incomingPaymentTxId = String(body.paymentTxId || '').trim();
    const resumeFromCheckpoint = Boolean(body.resumeFromCheckpoint);
    const restartFresh = Boolean(body.restartFresh);
    const retrySegmentIndex =
      typeof body.retrySegmentIndex === 'number' && Number.isFinite(body.retrySegmentIndex)
        ? Math.floor(body.retrySegmentIndex)
        : null;
    const clientDurationSec = Number(body.clientDurationSec || 0);
    const clientEnergyBuckets = Array.isArray(body.clientEnergyBuckets)
      ? (body.clientEnergyBuckets as number[])
      : undefined;
    const rawTargetIds = Array.isArray(body.targetLineIds)
      ? new Set(body.targetLineIds.map((id: unknown) => String(id || '').trim()).filter(Boolean))
      : null;

    interface IncomingStudioLine {
      id: string;
      text: string;
      startMs: number | null;
      endMs: number | null;
      manuallyEdited: boolean;
      confidence?: 'high' | 'medium' | 'low';
      confidenceScore?: number;
      confidenceNote?: string;
      words?: Array<{ word: string; startMs: number; endMs?: number; confidence?: number }>;
    }

    const rawLinesInput = Array.isArray(body.lines) ? body.lines : [];
    const inputLines: IncomingStudioLine[] = rawLinesInput
      .slice(0, 500)
      .map((item: Record<string, unknown>, idx: number) => ({
        id: String(item?.id || `ln_${idx + 1}`).slice(0, 100),
        text: String(item?.text ?? '').replace(/\r/g, ''),
        startMs:
          typeof item?.startMs === 'number' && Number.isFinite(item.startMs)
            ? Math.max(0, Math.round(item.startMs))
            : null,
        endMs:
          typeof item?.endMs === 'number' && Number.isFinite(item.endMs)
            ? Math.max(0, Math.round(item.endMs))
            : null,
        manuallyEdited: Boolean(item?.manuallyEdited),
        ...(item?.confidence === 'high' || item?.confidence === 'medium' || item?.confidence === 'low'
          ? { confidence: item.confidence }
          : {}),
        ...(typeof item?.confidenceScore === 'number' && Number.isFinite(item.confidenceScore)
          ? { confidenceScore: item.confidenceScore }
          : {}),
        ...(typeof item?.confidenceNote === 'string' ? { confidenceNote: item.confidenceNote } : {}),
        ...(Array.isArray(item?.words)
          ? {
              words: (item.words as Array<Record<string, unknown>>).map((w) => ({
                word: String(w?.word ?? ''),
                startMs: Math.max(0, Math.round(Number(w?.startMs || 0))),
                ...(typeof w?.endMs === 'number' ? { endMs: Math.max(0, Math.round(w.endMs)) } : {}),
                ...(typeof w?.confidence === 'number' ? { confidence: Number(w.confidence) } : {}),
              })),
            }
          : {}),
      }))
      .filter((ln: IncomingStudioLine) => ln.text.trim().length > 0);

    if (inputLines.length === 0) {
      failAndClose(
        400,
        'EMPTY_LYRICS',
        'Please enter or paste song lyrics before starting AI Sync.',
        false,
        'auth_validation',
        false
      );
      return;
    }

    const ownership = await verifyArtistSongOwnershipOnServer(idToken, verifiedUser, songId);
    if (!ownership.ok) {
      failAndClose(ownership.status, 'OWNERSHIP_DENIED', ownership.error, true, 'auth_validation', false);
      return;
    }

    // Cleanly abort any stale/previous active job from the same artist (or admin/restart) instead of deadlocking
    if (songId && activeAiSyncJobs.has(songId)) {
      const existingJob = activeAiSyncJobs.get(songId)!;
      const isSameUserOrStale =
        existingJob.artistId === verifiedUser.uid ||
        ownership.isAdmin ||
        restartFresh ||
        resumeFromCheckpoint ||
        Date.now() - existingJob.startedAtMs > 5 * 60_000;
      if (isSameUserOrStale) {
        existingJob.abortCtrl.abort();
        activeAiSyncJobs.delete(songId);
      } else {
        failAndClose(
          409,
          'DUPLICATE_ACTIVE_JOB',
          'An AI synchronization job is already running for this song. Please wait for it to finish.',
          false,
          'auth_validation',
          false
        );
        return;
      }
    }

    trackedTitle = ownership.trackTitle;
    trackedIsAdminRun = ownership.isAdmin && (isAdminBulkAction || ownership.uploaderId !== verifiedUser.uid);

    const profileInfo = await fetchArtistProfileInfoOnServer(idToken, ownership.uploaderId);
    trackedArtistName = ownership.artistName || profileInfo.artistName || 'Artist';
    const artistPolicy = ensureArtistAiPolicy(verifiedUser.uid, trackedArtistName);

    if (!ownership.isAdmin && artistPolicy.suspended) {
      failAndClose(
        403,
        'AI_SYNC_SUSPENDED',
        artistPolicy.suspendReason
          ? `AI Sync access is temporarily paused for your account: ${artistPolicy.suspendReason}. You can still use Tap-to-Sync and Manual Sync.`
          : 'AI Sync access is temporarily paused for your account by an administrator. You can still use Tap-to-Sync and Manual Sync.',
        true,
        'auth_validation',
        false
      );
      return;
    }

    const lyricsHash = computeLyricsSignature(inputLines);
    const checkpointKey = `${verifiedUser.uid}::${songId}::${lyricsHash}`;
    if (restartFresh) {
      for (const [k, ck] of Object.entries(aiSyncCheckpoints)) {
        if (ck.artistId === verifiedUser.uid && ck.songId === songId) {
          delete aiSyncCheckpoints[k];
        }
      }
      saveAiSyncCheckpointsStore();
    }
    let existingCheckpoint: AiSyncServerCheckpoint | undefined = !restartFresh
      ? aiSyncCheckpoints[checkpointKey]
      : undefined;
    if (!restartFresh && !existingCheckpoint && (resumeFromCheckpoint || retrySegmentIndex !== null || incomingPaymentTxId)) {
      // Fallback lookup by artist + songId (including recent 0-segment checkpoints created right before a mobile network drop)
      let newestCandidate: AiSyncServerCheckpoint | undefined;
      const nowLookupMs = Date.now();
      for (const ck of Object.values(aiSyncCheckpoints)) {
        if (ck.artistId === verifiedUser.uid && ck.songId === songId) {
          const hasSegments = Object.keys(ck.completedSegments || {}).length > 0;
          const isRecentReconnect = nowLookupMs - (ck.updatedAtMs || 0) <= 30 * 60 * 1000;
          const matchesTx = Boolean(incomingPaymentTxId && ck.verifiedPaymentTxId === incomingPaymentTxId);
          if (hasSegments || isRecentReconnect || matchesTx) {
            if (!newestCandidate || ck.updatedAtMs > newestCandidate.updatedAtMs) {
              newestCandidate = ck;
            }
          }
        }
      }
      existingCheckpoint = newestCandidate;
    }
    const isResumingValidCheckpoint = Boolean(
      !restartFresh &&
        existingCheckpoint &&
        ((resumeFromCheckpoint || retrySegmentIndex !== null) ||
          Object.keys(existingCheckpoint.completedSegments || {}).length > 0 ||
          (incomingPaymentTxId && existingCheckpoint.verifiedPaymentTxId === incomingPaymentTxId))
    );

    // Enforce live dynamic Hourly & Daily Limits (skip recounting if resuming an interrupted segment checkpoint)
    if (!ownership.isAdmin && !isResumingValidCheckpoint) {
      const quotaBefore = getArtistAiSyncQuota(verifiedUser.uid, liveCfg);
      if (
        (liveCfg.hourlyLimitEnabled && quotaBefore.hourlyRemaining <= 0) ||
        (liveCfg.dailyLimitEnabled && quotaBefore.dailyRemaining <= 0)
      ) {
        failAndClose(
          429,
          'RATE_LIMIT_EXCEEDED',
          liveCfg.hourlyLimitEnabled && quotaBefore.hourlyRemaining <= 0
            ? `Hourly AI Sync limit reached (${quotaBefore.hourlyLimit}/hour). You can continue immediately using Tap-to-Sync or try again shortly.`
            : `Daily AI Sync limit reached (${quotaBefore.dailyLimit}/day). You can continue immediately using Tap-to-Sync.`,
          true,
          'rate_limit',
          false
        );
        return;
      }
    }

    // Enforce KM Coin Pricing Rules (Zero-Trust Ledger Verification, preserving unrefunded checkpoint payment)
    const pricingEval = evaluateArtistAiSyncPricing({
      uid: verifiedUser.uid,
      isAdminUser: ownership.isAdmin,
      artistVerified: profileInfo.artistVerified,
      songId,
      cfg: liveCfg,
    });

    if (pricingEval.requiresCoinCharge && pricingEval.chargeTiming === 'pre_request') {
      if (existingCheckpoint?.verifiedPaymentTxId) {
        trackedPaymentTxId = existingCheckpoint.verifiedPaymentTxId;
        trackedPreChargedCoins = Number(existingCheckpoint.preChargedCoins || pricingEval.requiredCoins);
      } else {
        if (!incomingPaymentTxId) {
          failAndClose(
            402,
            'COIN_PAYMENT_REQUIRED',
            `This AI synchronization requires ${pricingEval.requiredCoins} KM Coins (${pricingEval.pricingReason}).`,
            true,
            'auth_validation',
            false
          );
          return;
        }
        const ledgerCheck = await verifyLedgerCoinTxOnServer({
          idToken,
          expectedUid: verifiedUser.uid,
          txId: incomingPaymentTxId,
          expectedType: 'ai_lyrics_sync',
          minCoins: pricingEval.requiredCoins,
        });
        if (!ledgerCheck.ok) {
          failAndClose(402, 'COIN_PAYMENT_INVALID', ledgerCheck.error, true, 'auth_validation', false);
          return;
        }
        if (!karaokeTelemetry.usedPaymentTxIds.includes(incomingPaymentTxId)) {
          karaokeTelemetry.usedPaymentTxIds.push(incomingPaymentTxId);
        }
        trackedPreChargedCoins = ledgerCheck.amountCoins;
        trackedPaymentTxId = incomingPaymentTxId;
      }
    }

    // If a stale background job from a dropped mobile connection is still running for this song,
    // supersede its controller cleanly so the reconnected client takes over from saved checkpoints.
    const previousJob = activeAiSyncJobs.get(songId);
    if (previousJob && previousJob.artistId === verifiedUser.uid) {
      previousJob.abortCtrl.abort();
      activeAiSyncJobs.delete(songId);
    }

    const reqAbort = new AbortController();
    let disconnectGraceTimer: ReturnType<typeof setTimeout> | null = null;
    activeAiSyncJobs.set(songId, {
      songId,
      artistId: verifiedUser.uid,
      trackTitle: ownership.trackTitle,
      startedAtMs: requestStartedMs,
      abortCtrl: reqAbort,
    });

    req.on('close', () => {
      stopHeartbeat();
      if (!res.writableEnded && !reqAbort.signal.aborted) {
        // On weak mobile connections (e.g. <1 KB/s), allow a 45s grace window so any in-flight
        // segment finishes saving its checkpoint instead of losing progress at 0/N segments!
        disconnectGraceTimer = setTimeout(() => {
          if (!reqAbort.signal.aborted) {
            reqAbort.abort();
          }
          if (activeAiSyncJobs.get(songId)?.abortCtrl === reqAbort) {
            activeAiSyncJobs.delete(songId);
          }
        }, 45_000);
      } else if (activeAiSyncJobs.get(songId)?.abortCtrl === reqAbort) {
        activeAiSyncJobs.delete(songId);
      }
    });

    res.on('finish', () => {
      if (disconnectGraceTimer) {
        clearTimeout(disconnectGraceTimer);
        disconnectGraceTimer = null;
      }
    });

    res.flushHeaders?.();

    // Start 2.0-second NDJSON keepalive heartbeat so long songs never stall or hit proxy idle timeouts
    heartbeatTimer = setInterval(() => {
      if (reqAbort.signal.aborted || res.writableEnded) {
        stopHeartbeat();
        return;
      }
      sendEvent({
        type: 'heartbeat',
        elapsedMs: Date.now() - requestStartedMs,
        stage: liveStageState.stage,
        stageLabel: liveStageState.stageLabel,
        percent: liveStageState.percent,
        currentAudioMs: liveStageState.currentAudioMs,
        totalAudioMs: liveStageState.totalAudioMs,
        completedSegments: liveStageState.completedSegments,
        totalSegments: liveStageState.totalSegments,
        completedLines: liveStageState.completedLines,
        totalLines: liveStageState.totalLines,
        linesPercent: liveStageState.linesPercent,
        currentSectionLabel: liveStageState.currentSectionLabel,
        isRepairingMissing: liveStageState.isRepairingMissing,
        repairedLinesCount: liveStageState.repairedLinesCount,
      });
    }, 2000);

    const isLineLocked = (ln: IncomingStudioLine): boolean => {
      if (rawTargetIds && rawTargetIds.size > 0) {
        return !rawTargetIds.has(ln.id);
      }
      if (preserveManualLocks && ln.manuallyEdited && typeof ln.startMs === 'number') {
        return true;
      }
      return false;
    };

    const targetIndices: number[] = [];
    inputLines.forEach((ln, idx) => {
      if (!isLineLocked(ln)) {
        targetIndices.push(idx);
      }
    });
    const initialLockedLinesCount = Math.max(0, inputLines.length - targetIndices.length);

    emitStageProgress({
      stage: 'preparing_audio',
      stageLabel: 'Validating audio & lyrics',
      percent: 6,
      completedLines: initialLockedLinesCount,
      totalLines: inputLines.length,
      currentSectionLabel: 'Stage 1/10 • Audio & Lyric Validation',
      isRepairingMissing: false,
      message: `Validated ${inputLines.length} lyric line${
        inputLines.length === 1 ? '' : 's'
      } • Preparing audio stream for "${ownership.trackTitle}" (max ${liveCfg.maxAudioMb} MB)...`,
    });

    if (targetIndices.length === 0) {
      failAndClose(
        400,
        'ALL_LINES_LOCKED',
        'All lyric lines are currently locked with manual edits. Unlock lines or disable "Preserve Manual Edits" to re-run AI Sync.',
        false,
        'auth_validation',
        Boolean(trackedPaymentTxId && liveCfg.failedRequestRefund)
      );
      return;
    }

    // Reuse recently decoded 16kHz PCM on automatic mobile reconnects so resuming is instantaneous
    let decodedMono = getRecentDecodedAudio(songId);
    let audioResolved:
      | { ok: true; buffer: Buffer; geminiMimeType: string; sizeBytes: number }
      | { ok: false; code: string; error: string; canFallbackToTap: boolean };

    if (decodedMono) {
      audioResolved = {
        ok: true,
        buffer: Buffer.alloc(0),
        geminiMimeType: 'audio/wav',
        sizeBytes: decodedMono.pcmData.length,
      };
      emitStageProgress({
        stage: 'decoding_audio',
        stageLabel: 'Restoring studio audio',
        percent: 14,
        message: `Restored cached 16kHz studio PCM (${formatMsClock(decodedMono.durationMs)}) — continuing synchronization...`,
      });
    } else {
      audioResolved = await resolveTrackAudioBufferForAiSync(
        ownership.trackAudioUrl,
        ownership.trackStoragePath,
        liveCfg.maxAudioMb
      );
      if (!audioResolved.ok) {
        failAndClose(
          422,
          audioResolved.code,
          audioResolved.error,
          audioResolved.canFallbackToTap,
          'audio_processing',
          Boolean(trackedPaymentTxId && liveCfg.failedRequestRefund)
        );
        return;
      }

      emitStageProgress({
        stage: 'decoding_audio',
        stageLabel: 'Decoding audio',
        percent: 12,
        message: `Decoding ${(audioResolved.sizeBytes / (1024 * 1024)).toFixed(2)} MB ${
          audioResolved.geminiMimeType
        } stream to 16kHz studio PCM...`,
      });

      decodedMono = await decodeAudioToMono16kPcm(
        audioResolved.buffer,
        audioResolved.geminiMimeType,
        reqAbort.signal
      );
      if (decodedMono) {
        putRecentDecodedAudio(songId, decodedMono);
      }
    }

    if (reqAbort.signal.aborted) {
      stopHeartbeat();
      if (activeAiSyncJobs.get(songId)?.abortCtrl === reqAbort) {
        activeAiSyncJobs.delete(songId);
      }
      return;
    }

    const acoustic = inspectAudioAcousticProfile(
      audioResolved.buffer,
      audioResolved.geminiMimeType,
      clientDurationSec,
      ownership.trackDurationRaw,
      clientEnergyBuckets,
      decodedMono
    );

    // Free duplicate compressed audio buffer once 16kHz PCM is decoded to keep RAM lean on 8+ minute songs
    if (decodedMono) {
      audioResolved.buffer = Buffer.alloc(0);
    }

    if (acoustic.durationMs <= 0) {
      failAndClose(
        422,
        'UNREADABLE_AUDIO_DURATION',
        'Could not determine valid audio duration from the uploaded file. Please repair audio or use Tap-to-Sync.',
        true,
        'audio_processing',
        Boolean(trackedPaymentTxId && liveCfg.failedRequestRefund)
      );
      return;
    }

    trackedAudioDurSec = Math.max(0, Number((acoustic.durationMs / 1000).toFixed(2)));

    if (acoustic.durationMs > liveCfg.maxDurationSec * 1000) {
      const limitLabel =
        liveCfg.maxDurationSec >= 60 && liveCfg.maxDurationSec % 60 === 0
          ? `${liveCfg.maxDurationSec / 60} minute${liveCfg.maxDurationSec === 60 ? '' : 's'} (${liveCfg.maxDurationSec}s)`
          : `${liveCfg.maxDurationSec} seconds`;
      failAndClose(
        422,
        'AUDIO_TOO_LONG',
        `Song duration (${Math.round(
          acoustic.durationMs / 1000
        )}s) exceeds the configured ${limitLabel} maximum for AI Sync. Please use Tap-to-Sync for extended mixes.`,
        true,
        'audio_processing',
        Boolean(trackedPaymentTxId && liveCfg.failedRequestRefund)
      );
      return;
    }

    trackedCountedQuota = !ownership.isAdmin && !isResumingValidCheckpoint;

    // Build dynamic overlapping audio segments from 00:00 to exact durationMs (never capped at 6 sections!)
    const segments = buildDynamicAudioSegments(acoustic.durationMs);
    const totalSegments = segments.length;

    emitStageProgress({
      stage: 'detecting_vocal_activity',
      stageLabel: 'Detecting vocal activity',
      percent: 16,
      currentAudioMs: 0,
      totalAudioMs: acoustic.durationMs,
      completedSegments: 0,
      totalSegments,
      message: `Detected exact duration ${formatMsClock(acoustic.durationMs)} • Prepared ${totalSegments} overlapping audio segment${
        totalSegments === 1 ? '' : 's'
      } (00:00 → ${formatMsClock(acoustic.durationMs)}).`,
    });

    // Initialize or restore segment checkpoint state (tolerant to minor client/server duration rounding differences)
    const canReuseExistingCheckpoint = Boolean(
      existingCheckpoint &&
        existingCheckpoint.totalSegments === totalSegments &&
        Math.abs(existingCheckpoint.durationMs - acoustic.durationMs) <= 2500
    );

    const checkpoint: AiSyncServerCheckpoint = canReuseExistingCheckpoint
      ? {
          ...existingCheckpoint!,
          checkpointKey,
          lyricsHash,
          durationMs: acoustic.durationMs,
          completedAlignBatches:
            existingCheckpoint!.lyricsHash === lyricsHash
              ? existingCheckpoint!.completedAlignBatches || {}
              : {},
        }
      : {
          checkpointId: `ckpt_${songId}_${Date.now().toString(36)}`,
          checkpointKey,
          artistId: verifiedUser.uid,
          songId,
          lyricsHash,
          durationMs: acoustic.durationMs,
          totalSegments,
          completedSegments: {},
          completedAlignBatches: {},
          ...(trackedPaymentTxId ? { verifiedPaymentTxId: trackedPaymentTxId } : {}),
          ...(trackedPreChargedCoins > 0 ? { preChargedCoins: trackedPreChargedCoins } : {}),
          updatedAtMs: Date.now(),
        };

    // Clamp any restored checkpoint phrases strictly within [0, acoustic.durationMs]
    for (const segEntry of Object.values(checkpoint.completedSegments)) {
      if (!segEntry || !Array.isArray(segEntry.phrases)) continue;
      segEntry.endMs = Math.min(acoustic.durationMs, segEntry.endMs);
      segEntry.phrases = segEntry.phrases.map((ph) => {
        const clampedGStart = Math.max(0, Math.min(Math.max(0, acoustic.durationMs - 1), Math.round(ph.globalStartMs)));
        const clampedGEnd = Math.max(
          clampedGStart + 1,
          Math.min(acoustic.durationMs, Math.round(ph.globalEndMs > clampedGStart ? ph.globalEndMs : clampedGStart + 120))
        );
        return {
          ...ph,
          globalStartMs: clampedGStart,
          globalEndMs: clampedGEnd,
        };
      });
    }

    if (
      retrySegmentIndex !== null &&
      retrySegmentIndex >= 0 &&
      retrySegmentIndex < totalSegments &&
      checkpoint.completedSegments[retrySegmentIndex]
    ) {
      // Regenerate ONLY the explicitly requested failed segment, preserving all other completed segments
      delete checkpoint.completedSegments[retrySegmentIndex];
      checkpoint.completedAlignBatches = {};
    }
    if (trackedPaymentTxId && !checkpoint.verifiedPaymentTxId) {
      checkpoint.verifiedPaymentTxId = trackedPaymentTxId;
      checkpoint.preChargedCoins = trackedPreChargedCoins;
    }
    checkpoint.updatedAtMs = Date.now();
    aiSyncCheckpoints[checkpointKey] = checkpoint;
    saveAiSyncCheckpointsStore();

    // Prepare compact numbered lyric reference + identify repeated chorus/hook lines so long songs can pass
    // a focused chronological window + repeated hooks without bloating per-segment prompts
    const compactLyricCatalog = inputLines.map((ln, idx) => ({
      i: idx,
      t: ln.text.trim().slice(0, 140),
    }));
    const lineFrequencyMap = new Map<string, number>();
    for (const item of compactLyricCatalog) {
      const key = item.t.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
      if (key.length >= 4) {
        lineFrequencyMap.set(key, (lineFrequencyMap.get(key) || 0) + 1);
      }
    }
    const buildScopedSegmentCatalog = (songRatio: number): Array<{ i: number; t: string }> => {
      if (compactLyricCatalog.length <= 90) return compactLyricCatalog;
      const centerIdx = Math.round(songRatio * (compactLyricCatalog.length - 1));
      const minIdx = Math.max(0, centerIdx - 42);
      const maxIdx = Math.min(compactLyricCatalog.length - 1, centerIdx + 42);
      return compactLyricCatalog.filter((entry) => {
        if (entry.i >= minIdx && entry.i <= maxIdx) return true;
        const normKey = entry.t.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
        return (lineFrequencyMap.get(normKey) || 0) >= 2;
      });
    };

    interface SegmentAiModelPayload {
      hasLeadVocals?: boolean;
      phrases?: Array<{
        offsetStartMs?: number;
        offsetEndMs?: number;
        heardTranscript?: string;
        matchedLineHint?: number;
        vocalClarity?: number;
      }>;
    }

    const segmentSchema: Record<string, unknown> = {
      type: Type.OBJECT,
      properties: {
        hasLeadVocals: {
          type: Type.BOOLEAN,
          description: 'True if sung or rapped vocals are audible in this audio clip, false if purely instrumental or silent.',
        },
        phrases: {
          type: Type.ARRAY,
          description: 'Chronological vocal phrases heard inside this audio clip.',
          items: {
            type: Type.OBJECT,
            properties: {
              offsetStartMs: {
                type: Type.INTEGER,
                description: 'Phrase start offset in milliseconds relative to the start of THIS clip (0..clipDurationMs).',
              },
              offsetEndMs: {
                type: Type.INTEGER,
                description: 'Phrase end offset in milliseconds relative to the start of THIS clip (greater than offsetStartMs).',
              },
              heardTranscript: {
                type: Type.STRING,
                description: 'Exact words heard sung or rapped in this phrase.',
              },
              matchedLineHint: {
                type: Type.INTEGER,
                description: '0-based lyric index i from REFERENCE LYRICS if matched, or -1 if ad-lib/unmatched.',
              },
              vocalClarity: {
                type: Type.NUMBER,
                description: 'Confidence score between 0.0 and 1.0.',
              },
            },
            required: [
              'offsetStartMs',
              'offsetEndMs',
              'heardTranscript',
              'matchedLineHint',
              'vocalClarity',
            ],
            propertyOrdering: [
              'offsetStartMs',
              'offsetEndMs',
              'heardTranscript',
              'matchedLineHint',
              'vocalClarity',
            ],
          },
        },
      },
      required: ['hasLeadVocals', 'phrases'],
      propertyOrdering: ['hasLeadVocals', 'phrases'],
    };

    const validateSegmentAiPayload = (
      candidate: SegmentAiModelPayload,
      segSpec: DynamicAudioSegmentSpec
    ): SegmentAiModelPayload => {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        throw new Error('Validation failed: Segment response must be a JSON object with hasLeadVocals and phrases.');
      }
      if (!Array.isArray(candidate.phrases)) {
        if (candidate.hasLeadVocals === false) {
          return { hasLeadVocals: false, phrases: [] };
        }
        throw new Error('Validation failed: Segment response is missing the phrases array.');
      }

      const rawPhrases = candidate.phrases;
      // Detect if the model returned global song timestamps [segSpec.startMs..segSpec.endMs] instead of clip-relative [0..segSpec.durationMs]
      const looksGlobalShifted =
        segSpec.startMs >= 5000 &&
        rawPhrases.length > 0 &&
        rawPhrases.every((p) => {
          const s = Number(p?.offsetStartMs);
          const e = Number(p?.offsetEndMs);
          return (
            Number.isFinite(s) &&
            Number.isFinite(e) &&
            s >= segSpec.startMs - 600 &&
            e <= segSpec.endMs + 1500
          );
        }) &&
        rawPhrases.some((p) => Number(p?.offsetStartMs) > segSpec.durationMs + 500);

      const safeClipDurMs = Math.max(2, segSpec.durationMs);
      const minPhraseSpanMs = Math.max(1, Math.min(100, Math.floor(safeClipDurMs * 0.2)));
      const normalizedPhrases: NonNullable<SegmentAiModelPayload['phrases']> = [];
      for (let pIdx = 0; pIdx < rawPhrases.length; pIdx += 1) {
        const p = rawPhrases[pIdx];
        if (!p || typeof p !== 'object') {
          throw new Error(`Validation failed: Phrase ${pIdx} is not a valid object.`);
        }
        let sMs = Number(p.offsetStartMs);
        let eMs = Number(p.offsetEndMs);
        if (!Number.isFinite(sMs) || !Number.isFinite(eMs)) {
          throw new Error(`Validation failed: Phrase ${pIdx} contains non-numeric timestamps.`);
        }
        if (looksGlobalShifted) {
          sMs -= segSpec.startMs;
          eMs -= segSpec.startMs;
        }
        // Only reject genuinely absurd hallucinated timestamps; automatically clamp minor boundary overshoot
        const absurdBound = Math.max(safeClipDurMs, acoustic.durationMs) + 30_000;
        if (sMs < -15_000 || sMs > absurdBound || eMs < -15_000 || eMs > absurdBound + 15_000) {
          throw new Error(
            `Validation failed: Phrase ${pIdx} timestamp (${Math.round(sMs)}..${Math.round(
              eMs
            )} ms) is wildly outside clip duration (0..${safeClipDurMs} ms).`
          );
        }
        const clampedStart = Math.max(
          0,
          Math.min(Math.max(0, safeClipDurMs - minPhraseSpanMs), Math.round(sMs))
        );
        const desiredEnd = Math.round(eMs > sMs ? eMs : sMs + Math.min(1400, safeClipDurMs));
        const clampedEnd = Math.max(
          clampedStart + minPhraseSpanMs,
          Math.min(safeClipDurMs, desiredEnd)
        );
        const transcript = String(p.heardTranscript ?? '').trim().slice(0, 200);
        const rawHint = Number(p.matchedLineHint);
        const safeHint =
          Number.isFinite(rawHint) && rawHint >= 0 && rawHint < inputLines.length
            ? Math.floor(rawHint)
            : -1;
        const rawClarity = Number(p.vocalClarity);
        const safeClarity = Number.isFinite(rawClarity)
          ? Math.max(0.05, Math.min(0.99, rawClarity))
          : 0.7;

        if (transcript || candidate.hasLeadVocals) {
          normalizedPhrases.push({
            offsetStartMs: clampedStart,
            offsetEndMs: Math.min(safeClipDurMs, clampedEnd),
            heardTranscript: transcript,
            matchedLineHint: safeHint,
            vocalClarity: safeClarity,
          });
        }
      }

      normalizedPhrases.sort((a, b) => (a.offsetStartMs ?? 0) - (b.offsetStartMs ?? 0));
      return {
        hasLeadVocals: normalizedPhrases.length > 0 ? true : Boolean(candidate.hasLeadVocals),
        phrases: normalizedPhrases,
      };
    };

    // Build acoustic vocal-onset fallback phrases for a segment so transient provider errors never abort the song
    const buildAcousticFallbackSegmentPhrases = (
      segSpec: DynamicAudioSegmentSpec
    ): { hasLeadVocals: boolean; phrases: DetectedSegmentVocalPhrase[] } => {
      const fallbackPhrases: DetectedSegmentVocalPhrase[] = [];
      const matchingWindows = acoustic.acousticVocalWindows.filter(
        (w) => w.endMs > segSpec.startMs + 120 && w.startMs < segSpec.endMs - 120
      );
      for (const w of matchingWindows) {
        const gStart = Math.max(segSpec.startMs, Math.min(acoustic.durationMs - 1, w.startMs));
        const gEnd = Math.max(gStart + 1, Math.min(Math.min(acoustic.durationMs, segSpec.endMs), w.endMs));
        const offStart = Math.max(0, gStart - segSpec.startMs);
        const offEnd = Math.max(offStart + 1, Math.min(segSpec.durationMs, gEnd - segSpec.startMs));
        const edgeDist = Math.min(
          segSpec.overlapBeforeMs > 0 ? offStart : segSpec.durationMs,
          segSpec.overlapAfterMs > 0 ? segSpec.durationMs - offEnd : segSpec.durationMs
        );
        fallbackPhrases.push({
          segmentIndex: segSpec.index,
          globalStartMs: gStart,
          globalEndMs: gEnd,
          offsetStartMs: offStart,
          offsetEndMs: offEnd,
          heardTranscript: '',
          matchedLineHint: -1,
          vocalClarity: Number(Math.min(0.68, Math.max(0.4, w.peakVocalEnergy * 0.85)).toFixed(2)),
          distanceFromEdgeMs: Math.max(0, edgeDist),
        });
      }
      return {
        hasLeadVocals: fallbackPhrases.length > 0,
        phrases: fallbackPhrases,
      };
    };

    // =========================================================================
    // PASS 1: BOUNDED-PARALLEL DYNAMIC SEGMENT VOCAL PHRASE EXTRACTION
    // Processes all segments (3x faster via concurrency=3) from 00:00 to exact durationMs
    // with per-segment checkpoint persistence and acoustic vocal fallback so no segment fails!
    // =========================================================================
    const processSingleSegmentIndex = async (sIdx: number): Promise<void> => {
      if (reqAbort.signal.aborted) return;
      const seg = segments[sIdx];
      const alreadyDone = checkpoint.completedSegments[sIdx];
      if (alreadyDone) {
        const doneNow = Object.keys(checkpoint.completedSegments).length;
        emitStageProgress({
          stage: 'processing_segments',
          stageLabel: 'Processing audio segments',
          percent: 18 + Math.round((doneNow / totalSegments) * 48),
          currentAudioMs: seg.endMs,
          totalAudioMs: acoustic.durationMs,
          completedSegments: doneNow,
          totalSegments,
          currentSectionLabel: `Segment ${sIdx + 1}/${totalSegments} (${formatMsClock(
            seg.startMs
          )}–${formatMsClock(seg.endMs)})`,
          message: `Restored saved checkpoint for Segment ${sIdx + 1}/${totalSegments} (${formatMsClock(
            seg.startMs
          )} – ${formatMsClock(seg.endMs)}).`,
        });
        return;
      }

      const completedBefore = Object.keys(checkpoint.completedSegments).length;
      emitStageProgress({
        stage: sIdx === 0 ? 'analysing_vocal_phrases' : 'processing_segments',
        stageLabel: sIdx === 0 ? 'Analysing vocal phrases' : 'Processing audio segments',
        percent: 18 + Math.round(((completedBefore + 0.25) / totalSegments) * 48),
        currentAudioMs: seg.startMs,
        totalAudioMs: acoustic.durationMs,
        completedSegments: completedBefore,
        totalSegments,
        currentSectionLabel: `Segment ${sIdx + 1}/${totalSegments} (${formatMsClock(
          seg.startMs
        )}–${formatMsClock(seg.endMs)})`,
        message: `Analysing: ${formatMsClock(seg.startMs)} → ${formatMsClock(
          seg.endMs
        )} / ${formatMsClock(acoustic.durationMs)} (Segment ${sIdx + 1} of ${totalSegments})...`,
      });

      const approxSongRatio =
        acoustic.durationMs > 0 ? ((seg.startMs + seg.endMs) / 2) / acoustic.durationMs : 0;
      const segmentPlainTextGuide = `OUTPUT FORMAT REQUIREMENT:
Return ONLY raw valid JSON with this exact structure (offsetStartMs and offsetEndMs MUST be integers between 0 and ${seg.durationMs}):
{"hasLeadVocals":true,"phrases":[{"offsetStartMs":0,"offsetEndMs":1800,"heardTranscript":"exact words heard","matchedLineHint":0,"vocalClarity":0.88}]}
If no vocals are sung in this clip, return ONLY: {"hasLeadVocals":false,"phrases":[]}`;

      let segmentCompletedOk = false;

      for (let segRecoveryPass = 1; segRecoveryPass <= 2 && !segmentCompletedOk; segRecoveryPass += 1) {
        if (reqAbort.signal.aborted) return;
        if (segRecoveryPass > 1) {
          const curSaved = Object.keys(checkpoint.completedSegments).length;
          emitStageProgress({
            stage: 'processing_segments',
            stageLabel: 'Recovering audio segment',
            percent: 18 + Math.round(((curSaved + 0.4) / totalSegments) * 48),
            currentAudioMs: seg.startMs,
            totalAudioMs: acoustic.durationMs,
            completedSegments: curSaved,
            totalSegments,
            message: `Retrying Segment ${sIdx + 1}/${totalSegments} (${formatMsClock(
              seg.startMs
            )}–${formatMsClock(seg.endMs)}) while keeping ${curSaved}/${totalSegments} completed segment(s)...`,
          });
          await sleepWithAbort(1200, reqAbort.signal);
        }

        try {
          let segPhrases: DetectedSegmentVocalPhrase[] = [];
          let segHasVocals = false;

          if (decodedMono) {
            const sliced = sliceMono16kWavSegment(decodedMono, seg.startMs, seg.endMs);

            // Pure digital silence fast-guard: skip hallucinating vocals on completely silent/empty audio windows
            if (sliced.maxRms < 0.0055 || sliced.activeRatio < 0.015) {
              segHasVocals = false;
              segPhrases = [];
            } else {
              const segBase64 = sliced.wavBuffer.toString('base64');
              const isFinalAudioSegment = sIdx === totalSegments - 1;
              const scopedCatalog = buildScopedSegmentCatalog(approxSongRatio);
              const segPrompt = `Listen carefully to this audio segment of "${ownership.trackTitle}" by "${ownership.artistName}" (language/style: ${language}).
This clip is Segment ${sIdx + 1} of ${totalSegments}, covering global song time ${seg.startMs} ms (${formatMsClock(
                seg.startMs
              )}) to ${seg.endMs} ms (${formatMsClock(seg.endMs)}), clip length = ${seg.durationMs} ms. Exact full song duration = ${
                acoustic.durationMs
              } ms.${
                isFinalAudioSegment
                  ? ` IMPORTANT: This is the FINAL audio segment of the song ending at ${acoustic.durationMs} ms — every phrase offsetStartMs MUST be < ${seg.durationMs} ms and offsetEndMs MUST be <= ${seg.durationMs} ms.`
                  : ''
              }

TASK:
Detect EVERY actual sung or rapped vocal phrase heard inside THIS ${seg.durationMs} ms audio clip without skipping any sung phrase.
- Return offsetStartMs and offsetEndMs in milliseconds strictly relative to THIS clip (0 <= offsetStartMs < offsetEndMs <= ${seg.durationMs}). Never return negative offsets or offsets exceeding ${seg.durationMs} ms.
- Do NOT leave any sung vocal section in this clip unreported! Every lead vocal line or repeated chorus phrase sung in this clip must appear in phrases[].
- Do NOT place phrases during pure instrumental intros, beat-only drops, solos, or silence. If this entire segment is instrumental with no singing, set hasLeadVocals=false and phrases=[].
- For heardTranscript, write the exact words heard (preserving ${language}, Pidgin English, Hausa, Yoruba, Igbo, slang, or repeated chorus phrases).
- For matchedLineHint, set the 0-based index "i" from REFERENCE LYRICS below if the sung phrase matches one of the artist's lines (or -1 if ad-lib / uncertain). Note: repeated choruses appear at multiple indices; pick the occurrence matching this chronological position (${Math.round(
                (seg.startMs / acoustic.durationMs) * 100
              )}%–${Math.round((seg.endMs / acoustic.durationMs) * 100)}% through the song).

REFERENCE LYRICS (artist's exact lines, 0-indexed):
${JSON.stringify(scopedCatalog)}`;

              const { parsed, callsUsed } = await callGeminiJsonWithRetry<SegmentAiModelPayload>({
                aiInstance,
                primaryModel: preferredKaraokeJsonModel,
                parts: [
                  {
                    inlineData: {
                      mimeType: 'audio/wav',
                      data: segBase64,
                    },
                  },
                  { text: segPrompt },
                ],
                systemInstruction:
                  'You are a precision studio vocal onset and phrase detector. Return concise JSON matching the responseSchema with accurate millisecond offsets relative to the provided audio clip.',
                responseSchema: segmentSchema,
                plainTextFormatGuide: segmentPlainTextGuide,
                plainTextFallbackParser: (rawTxt) =>
                  parsePlainTextSegmentPhrasesFallback(
                    rawTxt,
                    seg.durationMs,
                    scopedCatalog,
                    approxSongRatio
                  ),
                validateResult: (cand) => validateSegmentAiPayload(cand, seg),
                audioTranscribeFallback: {
                  mimeType: 'audio/wav',
                  base64Data: segBase64,
                  clipDurationMs: seg.durationMs,
                  compactCatalog: scopedCatalog,
                  approxSongRatio,
                },
                abortSignal: reqAbort.signal,
                timeoutMs: 38_000,
                maxAttempts: 2,
                onAttempt: (attempt) => {
                  if (attempt > 1) {
                    const doneCur = Object.keys(checkpoint.completedSegments).length;
                    emitStageProgress({
                      stage: 'processing_segments',
                      stageLabel: 'Processing audio segments',
                      percent: 18 + Math.round(((doneCur + 0.35) / totalSegments) * 48),
                      currentAudioMs: seg.startMs,
                      totalAudioMs: acoustic.durationMs,
                      completedSegments: doneCur,
                      totalSegments,
                      message: `Verifying Segment ${sIdx + 1}/${totalSegments} (${formatMsClock(
                        seg.startMs
                      )}–${formatMsClock(seg.endMs)}, pass ${attempt})...`,
                    });
                  }
                },
              });
              trackedApiCalls += callsUsed;

              segHasVocals = Boolean(parsed.hasLeadVocals);
              const validatedList = Array.isArray(parsed.phrases) ? parsed.phrases : [];
              const minClipSpan = Math.max(1, Math.min(100, Math.floor(Math.max(2, seg.durationMs) * 0.2)));
              for (const p of validatedList) {
                const offStart = Math.max(
                  0,
                  Math.min(Math.max(0, seg.durationMs - minClipSpan), Math.round(Number(p?.offsetStartMs ?? 0)))
                );
                const offEnd = Math.max(
                  offStart + minClipSpan,
                  Math.min(seg.durationMs, Math.round(Number(p?.offsetEndMs ?? offStart + 1500)))
                );
                const globalStart = Math.max(
                  0,
                  Math.min(Math.max(0, acoustic.durationMs - 1), seg.startMs + offStart)
                );
                const globalEnd = Math.max(
                  globalStart + 1,
                  Math.min(acoustic.durationMs, seg.startMs + offEnd)
                );
                const transcript = String(p?.heardTranscript || '').trim();
                if (!transcript && !segHasVocals) continue;
                const edgeDist = Math.min(
                  seg.overlapBeforeMs > 0 ? offStart : seg.durationMs,
                  seg.overlapAfterMs > 0 ? seg.durationMs - offEnd : seg.durationMs
                );
                segPhrases.push({
                  segmentIndex: sIdx,
                  globalStartMs: globalStart,
                  globalEndMs: globalEnd,
                  offsetStartMs: offStart,
                  offsetEndMs: offEnd,
                  heardTranscript: transcript.slice(0, 200),
                  matchedLineHint:
                    typeof p?.matchedLineHint === 'number' &&
                    p.matchedLineHint >= 0 &&
                    p.matchedLineHint < inputLines.length
                      ? Math.floor(p.matchedLineHint)
                      : -1,
                  vocalClarity: Math.max(0.05, Math.min(0.99, Number(p?.vocalClarity ?? 0.7))),
                  distanceFromEdgeMs: Math.max(0, edgeDist),
                });
              }
            }
          } else {
            // Fallback if ffmpeg binary were unavailable: pass raw audio with strict segment time window
            const rawBase64 = audioResolved.buffer.toString('base64');
            const { parsed, callsUsed } = await callGeminiJsonWithRetry<SegmentAiModelPayload>({
              aiInstance,
              primaryModel: preferredKaraokeJsonModel,
              parts: [
                {
                  inlineData: {
                    mimeType: audioResolved.geminiMimeType,
                    data: rawBase64,
                  },
                },
                {
                  text: `Extract sung vocal phrases ONLY between ${seg.startMs} ms and ${seg.endMs} ms (full audio duration = ${acoustic.durationMs} ms; return offsetStartMs and offsetEndMs relative to ${seg.startMs} ms, strictly inside 0..${seg.durationMs}). Reference lyrics: ${JSON.stringify(
                    compactLyricCatalog
                  )}`,
                },
              ],
              systemInstruction:
                'Return valid JSON matching responseSchema with millisecond offsets strictly inside the requested segment window.',
              responseSchema: segmentSchema,
              plainTextFormatGuide: segmentPlainTextGuide,
              plainTextFallbackParser: (rawTxt) =>
                parsePlainTextSegmentPhrasesFallback(
                  rawTxt,
                  seg.durationMs,
                  compactLyricCatalog,
                  approxSongRatio
                ),
              validateResult: (cand) => validateSegmentAiPayload(cand, seg),
              abortSignal: reqAbort.signal,
              timeoutMs: 45_000,
              maxAttempts: 2,
            });
            trackedApiCalls += callsUsed;
            segHasVocals = Boolean(parsed.hasLeadVocals);
            const minClipSpan = Math.max(1, Math.min(100, Math.floor(Math.max(2, seg.durationMs) * 0.2)));
            for (const p of Array.isArray(parsed.phrases) ? parsed.phrases : []) {
              const offStart = Math.max(
                0,
                Math.min(Math.max(0, seg.durationMs - minClipSpan), Math.round(Number(p?.offsetStartMs ?? 0)))
              );
              const offEnd = Math.max(
                offStart + minClipSpan,
                Math.min(seg.durationMs, Math.round(Number(p?.offsetEndMs ?? offStart + 1500)))
              );
              const globalStart = Math.max(
                0,
                Math.min(Math.max(0, acoustic.durationMs - 1), seg.startMs + offStart)
              );
              const globalEnd = Math.max(
                globalStart + 1,
                Math.min(acoustic.durationMs, seg.startMs + offEnd)
              );
              segPhrases.push({
                segmentIndex: sIdx,
                globalStartMs: globalStart,
                globalEndMs: globalEnd,
                offsetStartMs: offStart,
                offsetEndMs: offEnd,
                heardTranscript: String(p?.heardTranscript || '').trim().slice(0, 200),
                matchedLineHint:
                  typeof p?.matchedLineHint === 'number' &&
                  p.matchedLineHint >= 0 &&
                  p.matchedLineHint < inputLines.length
                    ? Math.floor(p.matchedLineHint)
                    : -1,
                vocalClarity: Math.max(0.05, Math.min(0.99, Number(p?.vocalClarity ?? 0.7))),
                distanceFromEdgeMs: 2500,
              });
            }
          }

          checkpoint.completedSegments[sIdx] = {
            segmentIndex: sIdx,
            startMs: seg.startMs,
            endMs: seg.endMs,
            hasLeadVocals: segHasVocals,
            phrases: segPhrases,
            completedAtMs: Date.now(),
          };
          checkpoint.updatedAtMs = Date.now();
          aiSyncCheckpoints[checkpointKey] = checkpoint;
          saveAiSyncCheckpointsStore();

          const completedAfter = Object.keys(checkpoint.completedSegments).length;
          sendEvent({
            type: 'segment_checkpoint',
            checkpointId: checkpoint.checkpointId,
            segmentIndex: sIdx,
            segmentStartMs: seg.startMs,
            segmentEndMs: seg.endMs,
            phrasesDetected: segPhrases.length,
            completedSegments: completedAfter,
            totalSegments,
            remainingSegments: Math.max(0, totalSegments - completedAfter),
            currentAudioMs: seg.endMs,
            totalAudioMs: acoustic.durationMs,
          });

          emitStageProgress({
            stage: 'processing_segments',
            stageLabel: 'Processing audio segments',
            percent: 18 + Math.round((completedAfter / totalSegments) * 48),
            currentAudioMs: seg.endMs,
            totalAudioMs: acoustic.durationMs,
            completedSegments: completedAfter,
            totalSegments,
            currentSectionLabel: `Segment ${sIdx + 1}/${totalSegments} (${formatMsClock(
              seg.startMs
            )}–${formatMsClock(seg.endMs)})`,
            message: `Analysing: ${formatMsClock(seg.endMs)} / ${formatMsClock(
              acoustic.durationMs
            )} • Segments completed: ${completedAfter} / ${totalSegments}`,
          });
          segmentCompletedOk = true;
        } catch {
          // Proceed to next recovery pass or acoustic vocal-band fallback
        }
      }

      // Zero-Fail Guarantee: If all upstream model calls timed out/errored on this segment (and artist did NOT cancel),
      // synthesize real vocal-activity onset windows from 16kHz PCM voice-band analysis so the song NEVER aborts mid-way!
      if (!segmentCompletedOk && !reqAbort.signal.aborted) {
        const acousticFallback = buildAcousticFallbackSegmentPhrases(seg);
        checkpoint.completedSegments[sIdx] = {
          segmentIndex: sIdx,
          startMs: seg.startMs,
          endMs: seg.endMs,
          hasLeadVocals: acousticFallback.hasLeadVocals,
          phrases: acousticFallback.phrases,
          completedAtMs: Date.now(),
        };
        checkpoint.updatedAtMs = Date.now();
        aiSyncCheckpoints[checkpointKey] = checkpoint;
        saveAiSyncCheckpointsStore();

        const completedAfter = Object.keys(checkpoint.completedSegments).length;
        sendEvent({
          type: 'segment_checkpoint',
          checkpointId: checkpoint.checkpointId,
          segmentIndex: sIdx,
          segmentStartMs: seg.startMs,
          segmentEndMs: seg.endMs,
          phrasesDetected: acousticFallback.phrases.length,
          completedSegments: completedAfter,
          totalSegments,
          remainingSegments: Math.max(0, totalSegments - completedAfter),
          currentAudioMs: seg.endMs,
          totalAudioMs: acoustic.durationMs,
        });
        emitStageProgress({
          stage: 'processing_segments',
          stageLabel: 'Processing audio segments',
          percent: 18 + Math.round((completedAfter / totalSegments) * 48),
          currentAudioMs: seg.endMs,
          totalAudioMs: acoustic.durationMs,
          completedSegments: completedAfter,
          totalSegments,
          currentSectionLabel: `Segment ${sIdx + 1}/${totalSegments} (${formatMsClock(
            seg.startMs
          )}–${formatMsClock(seg.endMs)})`,
          message: `Completed Segment ${sIdx + 1}/${totalSegments} via studio vocal-band envelope (${completedAfter}/${totalSegments})...`,
        });
      }
    };

    const SEGMENT_CONCURRENCY = 3;
    let nextSegmentCursor = 0;
    const segmentWorkers = Array.from(
      { length: Math.min(SEGMENT_CONCURRENCY, totalSegments) },
      async () => {
        while (!reqAbort.signal.aborted) {
          const sIdx = nextSegmentCursor;
          nextSegmentCursor += 1;
          if (sIdx >= totalSegments) break;
          await processSingleSegmentIndex(sIdx);
        }
      }
    );
    await Promise.all(segmentWorkers);

    if (reqAbort.signal.aborted) {
      stopHeartbeat();
      if (activeAiSyncJobs.get(songId)?.abortCtrl === reqAbort) {
        activeAiSyncJobs.delete(songId);
      }
      return;
    }

    // =========================================================================
    // PASS 2A: MERGE ALL SEGMENTS, SUPPLEMENT UNCOVERED VOCAL SPACES & RUN DP
    // =========================================================================
    emitStageProgress({
      stage: 'merging_sections',
      stageLabel: 'Merging synchronized sections',
      percent: 70,
      currentAudioMs: acoustic.durationMs,
      totalAudioMs: acoustic.durationMs,
      completedSegments: totalSegments,
      totalSegments,
      message: `Merging ${totalSegments} processed audio segments (00:00 → ${formatMsClock(
        acoustic.durationMs
      )}) & mapping every vocal section across the song...`,
    });

    const rawAllPhrases: DetectedSegmentVocalPhrase[] = [];
    let anySegmentDetectedVocals = false;
    for (let sIdx = 0; sIdx < totalSegments; sIdx += 1) {
      const segData = checkpoint.completedSegments[sIdx];
      if (segData) {
        if (segData.hasLeadVocals || segData.phrases.length > 0) {
          anySegmentDetectedVocals = true;
        }
        rawAllPhrases.push(...segData.phrases);
      }
    }
    const dedupedGeminiPhrases = deduplicateOverlappingVocalPhrases(rawAllPhrases);
    // Guarantee no active sung section in the song is left invisible without vocal phrase anchors
    const mergedGlobalPhrases = supplementVocalPhrasesWithAcousticIslands(
      dedupedGeminiPhrases,
      acoustic
    );
    if (mergedGlobalPhrases.length > 0) {
      anySegmentDetectedVocals = true;
    }

    // Deterministic Monotonic DP Forced Alignment between detected sung vocal phrases & verbatim artist lyrics
    const dpVocalAnchors = alignLyricsToDetectedVocalPhrasesDP(
      inputLines.map((ln) => ln.text),
      mergedGlobalPhrases,
      acoustic.durationMs
    );

    // =========================================================================
    // PASS 2B: FORCED VERBATIM LYRIC ALIGNMENT & WORD TIMESTAMP REFINEMENT
    // Aligns the artist's exact supplied lyrics across the full 00:00..durationMs vocal map
    // =========================================================================
    interface ModelAlignedLineItem {
      lineIndex: number;
      heardInAudio: boolean;
      startMs: number;
      endMs: number;
      confidenceScore: number;
      reason: string;
      wordStartsMs?: number[];
      wordConfidence?: number;
    }

    const alignedByIndex = new Map<number, ModelAlignedLineItem>();
    const ALIGN_BATCH_SIZE = 28;
    const alignBatches: number[][] = [];
    for (let i = 0; i < targetIndices.length; i += ALIGN_BATCH_SIZE) {
      alignBatches.push(targetIndices.slice(i, i + ALIGN_BATCH_SIZE));
    }

    const globalAvgSlotMs = Math.max(
      2,
      Math.floor(acoustic.durationMs / Math.max(1, inputLines.length))
    );
    const adaptiveMinDurMs = Math.max(1, Math.min(120, Math.floor(globalAvgSlotMs * 0.55)));
    const adaptiveMinStepMs = Math.max(adaptiveMinDurMs, Math.min(140, Math.floor(globalAvgSlotMs * 0.68)));

    let carryMinStartMs = Math.max(
      0,
      Math.min(
        Math.max(0, acoustic.durationMs - inputLines.length * adaptiveMinStepMs),
        acoustic.detectedIntroEndMs > 500 ? acoustic.detectedIntroEndMs - 250 : 0
      )
    );

    try {
      for (let bIdx = 0; bIdx < alignBatches.length; bIdx += 1) {
        if (reqAbort.signal.aborted) {
          stopHeartbeat();
          activeAiSyncJobs.delete(songId);
          return;
        }

        const batchIndices = alignBatches[bIdx];
        const firstGlobalIdx = batchIndices[0];
        const lastGlobalIdx = batchIndices[batchIndices.length - 1];

        // Restore already-completed alignment batch on checkpoint resume so Retry never repeats finished batches
        const cachedBatchItems =
          !rawTargetIds && checkpoint.completedAlignBatches?.[bIdx];
        if (Array.isArray(cachedBatchItems) && cachedBatchItems.length > 0) {
          for (const cachedItem of cachedBatchItems) {
            if (batchIndices.includes(cachedItem.lineIndex)) {
              alignedByIndex.set(cachedItem.lineIndex, { ...cachedItem });
            }
          }
          const lastRestored = alignedByIndex.get(lastGlobalIdx);
          if (lastRestored && typeof lastRestored.startMs === 'number') {
            const remainingAfter = Math.max(0, inputLines.length - 1 - lastGlobalIdx);
            const maxCarry = Math.max(
              0,
              acoustic.durationMs - Math.max(1, remainingAfter) * adaptiveMinStepMs - adaptiveMinDurMs
            );
            carryMinStartMs = Math.min(
              maxCarry,
              Math.max(
                carryMinStartMs,
                lastRestored.endMs > lastRestored.startMs
                  ? lastRestored.endMs
                  : lastRestored.startMs + adaptiveMinStepMs
              )
            );
          }
          continue;
        }

        let lowerBoundMs = carryMinStartMs;
        for (let k = firstGlobalIdx - 1; k >= 0; k -= 1) {
          const prevLocked = inputLines[k];
          if (isLineLocked(prevLocked) && typeof prevLocked.startMs === 'number') {
            const pEnd =
              typeof prevLocked.endMs === 'number' && prevLocked.endMs > prevLocked.startMs
                ? Math.min(acoustic.durationMs, prevLocked.endMs)
                : Math.min(acoustic.durationMs, prevLocked.startMs + Math.min(600, globalAvgSlotMs));
            lowerBoundMs = Math.max(lowerBoundMs, pEnd);
            break;
          }
          const prevAligned = alignedByIndex.get(k);
          if (prevAligned) {
            lowerBoundMs = Math.max(
              lowerBoundMs,
              prevAligned.endMs || prevAligned.startMs + adaptiveMinStepMs
            );
            break;
          }
        }

        let upperBoundMs = acoustic.durationMs;
        let linesUntilCeiling = Math.max(0, inputLines.length - 1 - lastGlobalIdx);
        for (let k = lastGlobalIdx + 1; k < inputLines.length; k += 1) {
          const nextLocked = inputLines[k];
          if (isLineLocked(nextLocked) && typeof nextLocked.startMs === 'number') {
            upperBoundMs = Math.min(upperBoundMs, Math.min(acoustic.durationMs, nextLocked.startMs));
            linesUntilCeiling = Math.max(0, k - 1 - lastGlobalIdx);
            break;
          }
        }

        // Explicitly reserve duration headroom for remaining lyric lines (including the final lyric segment!)
        const reservedTailMs = linesUntilCeiling * adaptiveMinStepMs;
        const batchMaxAllowedEndMs = Math.max(
          Math.min(acoustic.durationMs, lowerBoundMs + batchIndices.length * adaptiveMinDurMs),
          Math.min(acoustic.durationMs, upperBoundMs - reservedTailMs)
        );
        lowerBoundMs = Math.max(
          0,
          Math.min(
            Math.max(0, batchMaxAllowedEndMs - batchIndices.length * adaptiveMinDurMs),
            lowerBoundMs
          )
        );
        const isFinalLyricBatch = lastGlobalIdx === inputLines.length - 1;

        const alignPct = 70 + Math.round(((bIdx + 0.35) / alignBatches.length) * 14);
        emitStageProgress({
          stage: wordSyncEnabled ? 'refining_words' : 'aligning_lyrics',
          stageLabel: wordSyncEnabled ? 'Refining word timestamps' : 'Aligning lyrics with vocals',
          percent: alignPct,
          currentAudioMs: acoustic.durationMs,
          totalAudioMs: acoustic.durationMs,
          completedSegments: totalSegments,
          totalSegments,
          completedLines: initialLockedLinesCount + alignedByIndex.size,
          totalLines: inputLines.length,
          currentSectionLabel: `Lines ${firstGlobalIdx + 1}–${lastGlobalIdx + 1} of ${inputLines.length}`,
          isRepairingMissing: false,
          message:
            alignBatches.length > 1
              ? `Aligning verbatim lyrics with full-song vocal timeline (Lines ${firstGlobalIdx + 1}–${
                  lastGlobalIdx + 1
                } of ${inputLines.length}, Group ${bIdx + 1}/${alignBatches.length})...`
              : `Aligning ${batchIndices.length} verbatim lyric line${
                  batchIndices.length === 1 ? '' : 's'
                }${wordSyncEnabled ? ' & refining word timestamps' : ''}...`,
        });

        const batchPayloadLines = batchIndices.map((globalIdx) => {
          const ln = inputLines[globalIdx];
          const tokenizedWords = ln.text.trim().split(/\s+/).filter(Boolean);
          const dpAnchor = dpVocalAnchors.get(globalIdx);
          return {
            lineIndex: globalIdx,
            text: ln.text.trim(),
            wordCount: tokenizedWords.length,
            words: wordSyncEnabled ? tokenizedWords : undefined,
            ...(dpAnchor
              ? {
                  acousticVocalAnchor: {
                    startMs: dpAnchor.startMs,
                    endMs: dpAnchor.endMs,
                    matchScore: dpAnchor.similarity,
                  },
                }
              : {}),
          };
        });

        const allLockedAnchors = inputLines
          .map((ln, idx) =>
            isLineLocked(ln) && typeof ln.startMs === 'number'
              ? {
                  lineIndex: idx,
                  startMs: Math.min(acoustic.durationMs, ln.startMs),
                  endMs: typeof ln.endMs === 'number' ? Math.min(acoustic.durationMs, ln.endMs) : null,
                  text: ln.text.trim().slice(0, 60),
                }
              : null
          )
          .filter(Boolean);

        // Filter vocal phrases relevant to [lowerBoundMs - 4000, batchMaxAllowedEndMs + 4000]
        const candidatePhrases = mergedGlobalPhrases
          .filter(
            (p) =>
              p.globalEndMs >= Math.max(0, lowerBoundMs - 4000) &&
              p.globalStartMs <= Math.min(acoustic.durationMs, batchMaxAllowedEndMs + 4000)
          )
          .map((p, pIdx) => ({
            pIdx,
            startMs: p.globalStartMs,
            endMs: p.globalEndMs,
            heard: p.heardTranscript,
            lineHint: p.matchedLineHint,
            clarity: Number(p.vocalClarity.toFixed(2)),
          }));

        const lineItemProperties: Record<string, unknown> = {
          lineIndex: { type: Type.INTEGER, description: 'Exact global lineIndex from target lines.' },
          heardInAudio: { type: Type.BOOLEAN, description: 'True if vocal phrase was heard in audio.' },
          startMs: {
            type: Type.INTEGER,
            description: `Line start timestamp in ms (0 <= startMs < endMs <= ${batchMaxAllowedEndMs}).`,
          },
          endMs: {
            type: Type.INTEGER,
            description: `Line end timestamp in ms (> startMs and <= ${batchMaxAllowedEndMs}).`,
          },
          confidenceScore: { type: Type.NUMBER, description: 'Alignment confidence from 0.0 to 1.0.' },
          reason: { type: Type.STRING, description: 'Short alignment note.' },
        };
        const lineItemRequired = [
          'lineIndex',
          'heardInAudio',
          'startMs',
          'endMs',
          'confidenceScore',
          'reason',
        ];
        if (wordSyncEnabled) {
          lineItemProperties.wordStartsMs = {
            type: Type.ARRAY,
            description: 'Strictly non-decreasing start millisecond per word in this line.',
            items: { type: Type.INTEGER },
          };
          lineItemProperties.wordConfidence = {
            type: Type.NUMBER,
            description: 'Word timing confidence from 0.0 to 1.0.',
          };
          lineItemRequired.push('wordStartsMs', 'wordConfidence');
        }

        const alignPrompt = `You are a professional studio forced-alignment engine finalizing synchronization for "${ownership.trackTitle}" by "${ownership.artistName}" (language/style: ${language}).

COMPLETE SONG ACOUSTIC TIMELINE (0 ms to ${acoustic.durationMs} ms = ${formatMsClock(acoustic.durationMs)}):
- Exact total audio duration: ${acoustic.durationMs} ms (HARD MAXIMUM BOUNDARY — NO timestamp may ever exceed ${acoustic.durationMs} ms or be negative!)
- Detected intro end: ~${acoustic.detectedIntroEndMs} ms | Detected vocal outro end: ~${Math.min(
          acoustic.durationMs,
          acoustic.detectedOutroStartMs
        )} ms
- Detected instrumental/quiet pause windows (ms): ${JSON.stringify(acoustic.quietPauseWindowsMs)}
- Locked manual lyric anchors (must be respected): ${JSON.stringify(allLockedAnchors)}
- Allowed chronological window for this batch (global lineIndex ${firstGlobalIdx}..${lastGlobalIdx} out of ${
          inputLines.length
        } total song lines): [${lowerBoundMs} ms .. ${batchMaxAllowedEndMs} ms].
- ${
          isFinalLyricBatch
            ? `FINAL LYRIC SEGMENT RULE: This batch contains the FINAL lyric line (lineIndex ${
                inputLines.length - 1
              }). Ensure the final line's endMs <= ${acoustic.durationMs} ms and startMs < endMs <= ${
                acoustic.durationMs
              } ms so no timestamp ever overflows the audio duration!`
            : `REMAINING LYRICS HEADROOM RULE: Lines ${lastGlobalIdx + 1}..${
                inputLines.length - 1
              } (${linesUntilCeiling} lines, including the final lyric segment) come AFTER this batch, so keep this batch inside [${lowerBoundMs} ms .. ${batchMaxAllowedEndMs} ms] to leave room up to ${
                acoustic.durationMs
              } ms!`
        }

DETECTED SUNG VOCAL PHRASES FROM FULL-SONG SEGMENT ANALYSIS:
${JSON.stringify(candidatePhrases)}

ALIGNMENT RULES:
1. CRITICAL COMPLETENESS RULE: You MUST return a valid entry for EVERY SINGLE target lineIndex in TARGET VERBATIM LYRIC LINES TO ALIGN (${batchIndices.length} lines: ${batchIndices.join(', ')}). Never omit, skip, or leave any lineIndex without startMs and endMs!
2. STRICT DURATION & ORDER RULE: Every line MUST satisfy 0 <= startMs < endMs <= ${batchMaxAllowedEndMs} (and <= ${acoustic.durationMs}) in strict ascending chronological order (each line's startMs > previous line's startMs). Never output negative timestamps or timestamps exceeding ${acoustic.durationMs} ms.
3. Repeated choruses/hooks: match the occurrence at the right chronological point in the song (never collapse later choruses into the first chorus).
4. Respect instrumental intros, bridges, solos, and outros — NEVER place vocal timestamps inside quiet instrumental pause windows unless vocals were explicitly heard there.
5. Never assign lazy uniform fixed intervals — anchor every line to real vocal phrase onsets and syllable durations within [${lowerBoundMs} ms .. ${batchMaxAllowedEndMs} ms].
6. If a lyric line has weak vocal clarity, still provide your best acoustically grounded chronological startMs and endMs inside [${lowerBoundMs} ms .. ${batchMaxAllowedEndMs} ms], and set heardInAudio=false and confidenceScore <= 0.45 with a clear reason.
7. ${
          wordSyncEnabled
            ? 'WORD-LEVEL TIMING: Return wordStartsMs with exact length = wordCount (strictly monotonic integers inside [startMs, endMs] weighted by syllable duration) and wordConfidence (0.0..1.0).'
            : 'LINE-LEVEL TIMING: Return accurate startMs and endMs for each target line.'
        }

TARGET VERBATIM LYRIC LINES TO ALIGN:
${JSON.stringify(batchPayloadLines)}`;

        const batchIdxSet = new Set<number>(batchIndices);
        const minRequiredBatchMatches = Math.max(1, Math.ceil(batchIndices.length * 0.85));
        const alignPlainTextGuide = `OUTPUT FORMAT REQUIREMENT:
Return ONLY raw valid JSON with this exact root object containing EVERY target lineIndex (${batchIndices.join(
          ', '
        )}), with 0 <= startMs < endMs <= ${batchMaxAllowedEndMs}:
{"lines":[{"lineIndex":${firstGlobalIdx},"heardInAudio":true,"startMs":${lowerBoundMs},"endMs":${Math.min(
          batchMaxAllowedEndMs,
          lowerBoundMs + Math.max(adaptiveMinDurMs, Math.min(1800, globalAvgSlotMs))
        )},"confidenceScore":0.86,"reason":"Matched vocal entry"${
          wordSyncEnabled ? `,"wordStartsMs":[${lowerBoundMs}],"wordConfidence":0.82` : ''
        }}]}`;

        const validateAlignedBatchPayload = (cand: {
          lines?: ModelAlignedLineItem[];
        }): { lines: ModelAlignedLineItem[] } => {
          const list = Array.isArray(cand)
            ? (cand as unknown as ModelAlignedLineItem[])
            : Array.isArray(cand?.lines)
            ? cand.lines
            : null;
          if (!list || list.length === 0) {
            throw new Error('Validation failed: Alignment response did not contain a non-empty lines array.');
          }
          const batchCeil = Math.min(acoustic.durationMs, Math.max(lowerBoundMs + batchIndices.length, batchMaxAllowedEndMs));
          const byIdx = new Map<number, ModelAlignedLineItem>();
          for (const rawItem of list) {
            if (!rawItem || typeof rawItem !== 'object') continue;
            const lIdx = Number(rawItem.lineIndex);
            const sMs = Number(rawItem.startMs);
            const eMs = Number(rawItem.endMs);
            if (!Number.isFinite(lIdx) || !batchIdxSet.has(Math.floor(lIdx))) continue;
            if (!Number.isFinite(sMs) || !Number.isFinite(eMs)) {
              throw new Error(`Validation failed: Line ${lIdx} has non-numeric startMs/endMs.`);
            }
            const cleanIdx = Math.floor(lIdx);
            // Automatically clamp negative or over-duration timestamps into [0, batchCeil] instead of rejecting!
            const clampStart = Math.max(
              0,
              Math.min(Math.max(0, batchCeil - adaptiveMinDurMs), Math.round(sMs))
            );
            const rawDesiredEnd = Math.round(
              eMs > sMs ? eMs : sMs + Math.max(adaptiveMinDurMs, Math.min(1600, globalAvgSlotMs))
            );
            const clampEnd = Math.max(
              clampStart + adaptiveMinDurMs,
              Math.min(batchCeil, rawDesiredEnd)
            );
            const conf = Number.isFinite(Number(rawItem.confidenceScore))
              ? Math.max(0.05, Math.min(0.99, Number(rawItem.confidenceScore)))
              : 0.65;
            byIdx.set(cleanIdx, {
              lineIndex: cleanIdx,
              heardInAudio: rawItem.heardInAudio !== false,
              startMs: clampStart,
              endMs: Math.min(acoustic.durationMs, clampEnd),
              confidenceScore: conf,
              reason: String(rawItem.reason || 'Aligned to vocal timeline').slice(0, 160),
              ...(Array.isArray(rawItem.wordStartsMs)
                ? {
                    wordStartsMs: rawItem.wordStartsMs
                      .map((n) => Math.max(0, Math.min(acoustic.durationMs, Math.round(Number(n)))))
                      .filter((n) => Number.isFinite(n)),
                  }
                : {}),
              ...(Number.isFinite(Number(rawItem.wordConfidence))
                ? { wordConfidence: Math.max(0, Math.min(1, Number(rawItem.wordConfidence))) }
                : {}),
            });
          }

          if (byIdx.size < minRequiredBatchMatches) {
            throw new Error(
              `Validation failed: Alignment covered only ${byIdx.size}/${batchIndices.length} target lines (minimum ${minRequiredBatchMatches} required before span repair).`
            );
          }

          // Enforce chronological startMs + tail-fitting inside [lowerBoundMs, batchCeil]
          const ordered = batchIndices
            .filter((idx) => byIdx.has(idx))
            .map((idx) => byIdx.get(idx)!);
          if (ordered.length > 0) {
            const batchWindowSpan = Math.max(ordered.length * 2, batchCeil - lowerBoundMs);
            const stepHere = Math.max(
              1,
              Math.min(adaptiveMinStepMs, Math.floor(batchWindowSpan / Math.max(1, ordered.length)))
            );
            const durHere = Math.max(1, Math.min(adaptiveMinDurMs, stepHere));

            ordered[0].startMs = Math.max(lowerBoundMs, ordered[0].startMs);
            for (let p = 1; p < ordered.length; p += 1) {
              if (ordered[p].startMs < ordered[p - 1].startMs + stepHere) {
                ordered[p].startMs = ordered[p - 1].startMs + stepHere;
              }
            }
            ordered[ordered.length - 1].startMs = Math.min(
              ordered[ordered.length - 1].startMs,
              Math.max(lowerBoundMs, batchCeil - durHere)
            );
            for (let p = ordered.length - 2; p >= 0; p -= 1) {
              const maxS = ordered[p + 1].startMs - stepHere;
              if (ordered[p].startMs > maxS) {
                ordered[p].startMs = Math.max(lowerBoundMs + p * durHere, maxS);
              }
            }
            for (let p = 0; p < ordered.length; p += 1) {
              const nextS = p < ordered.length - 1 ? ordered[p + 1].startMs : batchCeil;
              ordered[p].endMs = Math.max(
                ordered[p].startMs + durHere,
                Math.min(nextS, ordered[p].endMs)
              );
              if (ordered[p].endMs <= ordered[p].startMs) {
                ordered[p].endMs = Math.min(acoustic.durationMs, ordered[p].startMs + 1);
              }
            }
          }

          return { lines: ordered };
        };

        let returnedList: ModelAlignedLineItem[] = [];
        try {
          const { parsed: alignParsed, callsUsed } = await callGeminiJsonWithRetry<{
            lines?: ModelAlignedLineItem[];
          }>({
            aiInstance,
            primaryModel: preferredKaraokeJsonModel,
            parts: [{ text: alignPrompt }],
            systemInstruction:
              'Return valid JSON matching responseSchema with exact chronological millisecond timestamps grounded in the detected vocal phrases for EVERY requested lineIndex, strictly within [0, audioDurationMs].',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                lines: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: lineItemProperties,
                    required: lineItemRequired,
                    propertyOrdering: lineItemRequired,
                  },
                },
              },
              required: ['lines'],
              propertyOrdering: ['lines'],
            },
            plainTextFormatGuide: alignPlainTextGuide,
            validateResult: validateAlignedBatchPayload,
            abortSignal: reqAbort.signal,
            timeoutMs: 42_000,
            maxAttempts: 2,
          });
          trackedApiCalls += callsUsed;
          returnedList = Array.isArray(alignParsed.lines) ? alignParsed.lines : [];
        } catch {
          if (reqAbort.signal.aborted) {
            stopHeartbeat();
            if (activeAiSyncJobs.get(songId)?.abortCtrl === reqAbort) {
              activeAiSyncJobs.delete(songId);
            }
            return;
          }
          // Resilient per-batch fallback: anchor directly from DP vocal phrase matches + Pass 2C audio-slice repair
          returnedList = [];
        }

        const savedForBatchCheckpoint: ModelAlignedLineItem[] = [];
        for (const item of returnedList) {
          if (typeof item?.lineIndex === 'number' && batchIndices.includes(item.lineIndex)) {
            if (!anySegmentDetectedVocals) {
              item.confidenceScore = Math.min(Number(item.confidenceScore || 0.3), 0.38);
              item.heardInAudio = false;
              item.reason =
                item.reason ||
                'Instrumental or very low vocal presence detected — flagged for manual review';
            }
            alignedByIndex.set(item.lineIndex, item);
            savedForBatchCheckpoint.push({ ...item });
          }
        }

        // Anchor any omitted line in this batch to DP vocal anchors or direct matchedLineHint vocal phrases if present
        for (const missingIdx of batchIndices) {
          if (!alignedByIndex.has(missingIdx)) {
            const dpHit = dpVocalAnchors.get(missingIdx);
            const hintedPhrase = !dpHit
              ? mergedGlobalPhrases.find(
                  (p) =>
                    p.matchedLineHint === missingIdx &&
                    p.globalStartMs >= lowerBoundMs - 1500 &&
                    p.globalStartMs <= batchMaxAllowedEndMs
                )
              : undefined;
            if (dpHit || hintedPhrase) {
              const rawS = dpHit ? dpHit.startMs : hintedPhrase!.globalStartMs;
              const rawE = dpHit ? dpHit.endMs : hintedPhrase!.globalEndMs;
              const clampedHintStart = Math.max(
                0,
                Math.min(Math.max(0, batchMaxAllowedEndMs - adaptiveMinDurMs), rawS)
              );
              const clampedHintEnd = Math.max(
                clampedHintStart + adaptiveMinDurMs,
                Math.min(batchMaxAllowedEndMs, rawE)
              );
              const hintedItem: ModelAlignedLineItem = {
                lineIndex: missingIdx,
                heardInAudio: true,
                startMs: clampedHintStart,
                endMs: clampedHintEnd,
                confidenceScore: dpHit
                  ? Math.max(0.6, Math.min(0.92, dpHit.similarity))
                  : Math.min(0.75, hintedPhrase!.vocalClarity),
                reason: dpHit
                  ? 'Matched via monotonic vocal-phrase forced alignment'
                  : 'Matched directly from segment vocal onset detection',
              };
              alignedByIndex.set(missingIdx, hintedItem);
              savedForBatchCheckpoint.push(hintedItem);
            }
          }
        }

        if (!rawTargetIds && savedForBatchCheckpoint.length > 0) {
          checkpoint.completedAlignBatches = checkpoint.completedAlignBatches || {};
          checkpoint.completedAlignBatches[bIdx] = savedForBatchCheckpoint;
          checkpoint.updatedAtMs = Date.now();
          aiSyncCheckpoints[checkpointKey] = checkpoint;
          saveAiSyncCheckpointsStore();
        }

        emitStageProgress({
          stage: wordSyncEnabled ? 'refining_words' : 'aligning_lyrics',
          stageLabel: wordSyncEnabled ? 'Refining word timestamps' : 'Aligning lyrics with vocals',
          percent: 70 + Math.round(((bIdx + 1) / alignBatches.length) * 14),
          currentAudioMs: acoustic.durationMs,
          totalAudioMs: acoustic.durationMs,
          completedSegments: totalSegments,
          totalSegments,
          completedLines: initialLockedLinesCount + alignedByIndex.size,
          totalLines: inputLines.length,
          currentSectionLabel: `Lines ${firstGlobalIdx + 1}–${lastGlobalIdx + 1} aligned`,
          isRepairingMissing: false,
          message: `Aligned ${initialLockedLinesCount + alignedByIndex.size} / ${
            inputLines.length
          } lyric lines across global timeline...`,
        });

        const lastInBatch = alignedByIndex.get(lastGlobalIdx);
        if (lastInBatch && typeof lastInBatch.startMs === 'number') {
          const remainingAfter = Math.max(0, inputLines.length - 1 - lastGlobalIdx);
          const maxCarry = Math.max(
            0,
            acoustic.durationMs - Math.max(1, remainingAfter) * adaptiveMinStepMs - adaptiveMinDurMs
          );
          carryMinStartMs = Math.min(
            maxCarry,
            Math.max(
              carryMinStartMs,
              lastInBatch.endMs > lastInBatch.startMs
                ? lastInBatch.endMs
                : lastInBatch.startMs + adaptiveMinStepMs
            )
          );
        }
      }
    } catch {
      if (reqAbort.signal.aborted) {
        stopHeartbeat();
        if (activeAiSyncJobs.get(songId)?.abortCtrl === reqAbort) {
          activeAiSyncJobs.delete(songId);
        }
        return;
      }
      // Continue seamlessly into Pass 2C targeted repair & Pass 3 full-song reconstruction
    }

    // =========================================================================
    // PASS 2C: AUTOMATIC MISSING, DUPLICATE, OUT-OF-ORDER & SILENCE-GAP REPAIR
    // Detects any incomplete or invalid lyric line timestamps and repairs ONLY
    // those bounded spans using targeted audio slicing + acoustic vocal onsets
    // without restarting completed chunks or shifting verified lines.
    // =========================================================================
    const isInsideQuietSilenceGap = (startMs: number, endMs: number): boolean => {
      if (!Array.isArray(acoustic.quietPauseWindowsMs) || acoustic.quietPauseWindowsMs.length === 0) {
        return false;
      }
      for (const { startMs: qStart, endMs: qEnd } of acoustic.quietPauseWindowsMs) {
        if (qEnd - qStart >= 1800 && startMs >= qStart + 250 && endMs <= qEnd - 250) {
          const hasVocalPhraseHere = mergedGlobalPhrases.some(
            (p) => p.globalEndMs > startMs - 200 && p.globalStartMs < endMs + 200
          );
          if (!hasVocalPhraseHere) return true;
        }
      }
      return false;
    };

    const incompleteTargetIndices: number[] = [];
    let scanPrevStartMs = -1;
    let autoClampedInPlaceCount = 0;
    for (let i = 0; i < inputLines.length; i += 1) {
      const orig = inputLines[i];
      if (isLineLocked(orig)) {
        if (typeof orig.startMs === 'number' && Number.isFinite(orig.startMs)) {
          scanPrevStartMs = Math.max(
            scanPrevStartMs,
            Math.max(0, Math.min(Math.max(0, acoustic.durationMs - 1), Math.round(orig.startMs)))
          );
        }
        continue;
      }
      const cand = alignedByIndex.get(i);
      if (cand && typeof cand.startMs === 'number' && Number.isFinite(cand.startMs)) {
        // Auto-clamp minor boundary overflows in-place before deciding whether span repair is even needed!
        if (cand.startMs < 0) {
          cand.startMs = 0;
          autoClampedInPlaceCount += 1;
        }
        if (cand.startMs >= acoustic.durationMs) {
          cand.startMs = Math.max(0, acoustic.durationMs - adaptiveMinDurMs);
          autoClampedInPlaceCount += 1;
        }
        if (
          typeof cand.endMs !== 'number' ||
          !Number.isFinite(cand.endMs) ||
          cand.endMs > acoustic.durationMs ||
          cand.endMs <= cand.startMs
        ) {
          cand.endMs = Math.min(
            acoustic.durationMs,
            Math.max(cand.startMs + adaptiveMinDurMs, cand.endMs || cand.startMs + adaptiveMinDurMs)
          );
          if (cand.endMs <= cand.startMs) {
            cand.endMs = Math.min(acoustic.durationMs, cand.startMs + 1);
          }
          autoClampedInPlaceCount += 1;
        }
      }

      const invalidMissing =
        !cand ||
        typeof cand.startMs !== 'number' ||
        typeof cand.endMs !== 'number' ||
        !Number.isFinite(cand.startMs) ||
        !Number.isFinite(cand.endMs) ||
        cand.startMs < 0 ||
        cand.startMs >= acoustic.durationMs ||
        cand.endMs <= cand.startMs ||
        cand.endMs > acoustic.durationMs;
      const invalidOrderOrDuplicate =
        !invalidMissing && cand!.startMs <= scanPrevStartMs;
      const invalidSilencePlacement =
        !invalidMissing &&
        !invalidOrderOrDuplicate &&
        anySegmentDetectedVocals &&
        acoustic.durationMs >= inputLines.length * 450 &&
        isInsideQuietSilenceGap(cand!.startMs, cand!.endMs);

      if (invalidMissing || invalidOrderOrDuplicate || invalidSilencePlacement) {
        incompleteTargetIndices.push(i);
        alignedByIndex.delete(i);
      } else if (cand) {
        scanPrevStartMs = cand.startMs;
      }
    }

    let totalRepairedLinesCount = autoClampedInPlaceCount;
    if (incompleteTargetIndices.length > 0) {
      // Group incomplete target indices into contiguous repair spans bounded by verified neighbors
      interface RepairSpanSpec {
        indices: number[];
        lowerMs: number;
        upperMs: number;
      }
      const repairSpans: RepairSpanSpec[] = [];
      let ptr = 0;
      while (ptr < incompleteTargetIndices.length) {
        const spanIndices: number[] = [incompleteTargetIndices[ptr]];
        let endPtr = ptr;
        while (
          endPtr + 1 < incompleteTargetIndices.length &&
          incompleteTargetIndices[endPtr + 1] === incompleteTargetIndices[endPtr] + 1
        ) {
          endPtr += 1;
          spanIndices.push(incompleteTargetIndices[endPtr]);
        }
        const firstIdx = spanIndices[0];
        const lastIdx = spanIndices[spanIndices.length - 1];

        let lowerMs = Math.max(
          0,
          acoustic.detectedIntroEndMs > 500 &&
            firstIdx === 0 &&
            acoustic.detectedIntroEndMs < acoustic.durationMs * 0.4
            ? acoustic.detectedIntroEndMs - 200
            : 0
        );
        for (let k = firstIdx - 1; k >= 0; k -= 1) {
          const lockedLn = inputLines[k];
          if (isLineLocked(lockedLn) && typeof lockedLn.startMs === 'number') {
            lowerMs = Math.max(
              lowerMs,
              typeof lockedLn.endMs === 'number' && lockedLn.endMs > lockedLn.startMs
                ? Math.min(acoustic.durationMs, lockedLn.endMs)
                : Math.min(acoustic.durationMs, lockedLn.startMs + adaptiveMinStepMs)
            );
            break;
          }
          const ver = alignedByIndex.get(k);
          if (ver) {
            lowerMs = Math.max(lowerMs, Math.min(ver.endMs, ver.startMs + Math.max(adaptiveMinStepMs, 1200)));
            break;
          }
        }

        let upperMs = acoustic.durationMs;
        for (let k = lastIdx + 1; k < inputLines.length; k += 1) {
          const lockedLn = inputLines[k];
          if (isLineLocked(lockedLn) && typeof lockedLn.startMs === 'number') {
            upperMs = Math.min(upperMs, Math.min(acoustic.durationMs, lockedLn.startMs));
            break;
          }
          const ver = alignedByIndex.get(k);
          if (ver) {
            upperMs = Math.min(upperMs, Math.min(acoustic.durationMs, ver.startMs));
            break;
          }
        }

        // Ensure [lowerMs, upperMs] stays strictly within [0, acoustic.durationMs] with feasible room for spanIndices
        const minNeededSpanMs = Math.max(2, spanIndices.length * Math.max(1, adaptiveMinDurMs));
        upperMs = Math.max(minNeededSpanMs, Math.min(acoustic.durationMs, Math.round(upperMs)));
        lowerMs = Math.max(0, Math.min(upperMs - minNeededSpanMs, Math.round(lowerMs)));

        repairSpans.push({
          indices: spanIndices,
          lowerMs,
          upperMs,
        });
        ptr = endPtr + 1;
      }

      emitStageProgress({
        stage: 'repairing_timestamps',
        stageLabel: 'Repairing missing timestamps',
        percent: 86,
        currentAudioMs: acoustic.durationMs,
        totalAudioMs: acoustic.durationMs,
        completedSegments: totalSegments,
        totalSegments,
        completedLines: initialLockedLinesCount + alignedByIndex.size,
        totalLines: inputLines.length,
        currentSectionLabel: `Repairing ${incompleteTargetIndices.length} incomplete line${
          incompleteTargetIndices.length === 1 ? '' : 's'
        }`,
        isRepairingMissing: true,
        repairedLinesCount: totalRepairedLinesCount,
        message: `Detected ${incompleteTargetIndices.length} line${
          incompleteTargetIndices.length === 1 ? '' : 's'
        } needing timestamp repair across ${repairSpans.length} section${
          repairSpans.length === 1 ? '' : 's'
        } — automatically repairing without restarting completed sections...`,
      });

      const computeAcousticOnsetAnchors = (
        spanCount: number,
        winStartMs: number,
        winEndMs: number,
        lineTexts: string[]
      ): Array<{ startMs: number; endMs: number; energy: number }> => {
        const safeEnd = Math.max(2, Math.min(acoustic.durationMs, Math.round(winEndMs)));
        const minReqSpan = Math.max(2, spanCount * Math.max(1, adaptiveMinDurMs));
        const safeStart = Math.max(0, Math.min(safeEnd - minReqSpan, Math.round(winStartMs)));
        const spanDur = Math.max(2, safeEnd - safeStart);
        const weights = lineTexts.map((txt) =>
          Math.max(2, txt.trim().replace(/\s+/g, ' ').length)
        );
        const totalWeight = weights.reduce((acc, w) => acc + w, 0) || spanCount;

        const localPhrases = mergedGlobalPhrases.filter(
          (p) => p.globalEndMs > safeStart + 20 && p.globalStartMs < safeEnd - 20
        );

        const anchors: Array<{ startMs: number; endMs: number; energy: number }> = [];
        let cursorMs = safeStart;
        let consumedWeight = 0;
        const minStep = Math.max(
          1,
          Math.min(260, Math.floor(spanDur / Math.max(2, spanCount + 1)))
        );
        const minAnchorDur = Math.max(1, Math.min(120, minStep));

        for (let idx = 0; idx < spanCount; idx += 1) {
          const remaining = spanCount - 1 - idx;
          const maxAllowedStart = Math.max(
            cursorMs,
            safeEnd - remaining * minStep - minAnchorDur
          );

          const idealRatioStart = safeStart + Math.round((consumedWeight / totalWeight) * spanDur);
          consumedWeight += weights[idx];
          const idealRatioEnd = safeStart + Math.round((consumedWeight / totalWeight) * spanDur);

          let chosenStart = Math.max(cursorMs, Math.min(maxAllowedStart, idealRatioStart));
          let chosenEnergy = 0.35;

          const nearPhrase = localPhrases.find(
            (p) =>
              p.globalStartMs >= cursorMs &&
              p.globalStartMs <= maxAllowedStart &&
              Math.abs(p.globalStartMs - idealRatioStart) <= Math.max(2800, spanDur / Math.max(1, spanCount))
          );
          if (nearPhrase) {
            chosenStart = Math.max(cursorMs, Math.min(maxAllowedStart, nearPhrase.globalStartMs));
            chosenEnergy = Math.max(0.55, nearPhrase.vocalClarity);
          } else if (acoustic.energyBuckets.length >= 20 && acoustic.durationMs > 0) {
            const searchFromMs = Math.max(cursorMs, idealRatioStart - 1600);
            const searchToMs = Math.min(maxAllowedStart, Math.max(searchFromMs + minStep, idealRatioEnd));
            const bFrom = Math.max(
              0,
              Math.floor((searchFromMs / acoustic.durationMs) * acoustic.energyBuckets.length)
            );
            const bTo = Math.min(
              acoustic.energyBuckets.length - 1,
              Math.ceil((searchToMs / acoustic.durationMs) * acoustic.energyBuckets.length)
            );
            let bestBucket = -1;
            let bestScore = -1;
            for (let b = bFrom; b <= bTo; b += 1) {
              const bucketMs = Math.round(
                ((b + 0.35) / acoustic.energyBuckets.length) * acoustic.durationMs
              );
              if (bucketMs < cursorMs || bucketMs > maxAllowedStart) continue;
              if (isInsideQuietSilenceGap(bucketMs, bucketMs + 400)) continue;
              const prevE = b > 0 ? acoustic.energyBuckets[b - 1] : acoustic.energyBuckets[b];
              const curE = acoustic.energyBuckets[b];
              const onsetBoost = Math.max(0, curE - prevE) * 0.65 + curE;
              if (onsetBoost > bestScore) {
                bestScore = onsetBoost;
                bestBucket = b;
              }
            }
            if (bestBucket >= 0 && bestScore > 0.06) {
              chosenStart = Math.max(
                cursorMs,
                Math.min(
                  maxAllowedStart,
                  Math.round(((bestBucket + 0.25) / acoustic.energyBuckets.length) * acoustic.durationMs)
                )
              );
              chosenEnergy = Math.min(0.85, Math.max(0.25, bestScore));
            }
          }

          chosenStart = Math.max(0, Math.min(safeEnd - minAnchorDur, chosenStart));
          const targetDur = Math.max(
            minAnchorDur,
            Math.min(3400, Math.max(idealRatioEnd - chosenStart, weights[idx] * 48))
          );
          const chosenEnd = Math.max(
            chosenStart + minAnchorDur,
            Math.min(safeEnd, chosenStart + targetDur)
          );
          anchors.push({
            startMs: chosenStart,
            endMs: Math.min(acoustic.durationMs, chosenEnd),
            energy: chosenEnergy,
          });
          cursorMs = Math.min(safeEnd - minAnchorDur, chosenStart + minStep);
        }
        return anchors;
      };

      for (let spIdx = 0; spIdx < repairSpans.length; spIdx += 1) {
        if (reqAbort.signal.aborted) {
          stopHeartbeat();
          activeAiSyncJobs.delete(songId);
          return;
        }
        const span = repairSpans[spIdx];
        const firstLineNum = span.indices[0] + 1;
        const lastLineNum = span.indices[span.indices.length - 1] + 1;
        const sectionDesc =
          firstLineNum === lastLineNum
            ? `Line ${firstLineNum}`
            : `Lines ${firstLineNum}–${lastLineNum}`;

        emitStageProgress({
          stage: 'repairing_timestamps',
          stageLabel: 'Repairing missing timestamps',
          percent: 86 + Math.round(((spIdx + 0.3) / repairSpans.length) * 6),
          currentAudioMs: span.upperMs,
          totalAudioMs: acoustic.durationMs,
          completedSegments: totalSegments,
          totalSegments,
          completedLines: initialLockedLinesCount + alignedByIndex.size,
          totalLines: inputLines.length,
          currentSectionLabel: `Repairing ${sectionDesc} (${formatMsClock(
            span.lowerMs
          )}–${formatMsClock(span.upperMs)})`,
          isRepairingMissing: true,
          repairedLinesCount: totalRepairedLinesCount,
          message: `Repairing missing timestamps for ${sectionDesc} inside ${formatMsClock(
            span.lowerMs
          )} → ${formatMsClock(span.upperMs)} (Span ${spIdx + 1}/${repairSpans.length})...`,
        });

        const spanIdxSet = new Set<number>(span.indices);
        const spanLinesPayload = span.indices.map((gIdx) => {
          const rawText = inputLines[gIdx].text.trim();
          const tokWords = rawText.split(/\s+/).filter(Boolean);
          return {
            lineIndex: gIdx,
            text: rawText,
            wordCount: tokWords.length,
            words: wordSyncEnabled ? tokWords : undefined,
          };
        });

        const spanVocalPhrases = mergedGlobalPhrases
          .filter(
            (p) =>
              p.globalEndMs >= Math.max(0, span.lowerMs - 1800) &&
              p.globalStartMs <= Math.min(acoustic.durationMs, span.upperMs + 1800)
          )
          .map((p) => ({
            startMs: p.globalStartMs,
            endMs: p.globalEndMs,
            heard: p.heardTranscript,
            lineHint: p.matchedLineHint,
            clarity: Number(p.vocalClarity.toFixed(2)),
          }));

        let spanRepairedViaAi = false;
        const clipStartMs = Math.max(0, span.lowerMs - 400);
        const clipEndMs = Math.min(acoustic.durationMs, span.upperMs + 400);
        const canAttachAudioClip =
          Boolean(decodedMono) && clipEndMs - clipStartMs >= 800 && clipEndMs - clipStartMs <= 48_000;

        try {
          const repairParts: Array<Record<string, unknown>> = [];
          let clipNotice = '';
          if (canAttachAudioClip && decodedMono) {
            const repairSlice = sliceMono16kWavSegment(decodedMono, clipStartMs, clipEndMs);
            if (repairSlice.maxRms >= 0.005) {
              repairParts.push({
                inlineData: {
                  mimeType: 'audio/wav',
                  data: repairSlice.wavBuffer.toString('base64'),
                },
              });
              clipNotice = `An exact studio audio slice for [${clipStartMs} ms .. ${clipEndMs} ms] is attached (clip offset 0 ms corresponds to global song time ${clipStartMs} ms). Convert your heard vocal onsets to GLOBAL song milliseconds [${span.lowerMs} ms .. ${span.upperMs} ms]!`;
            }
          }

          const repairSchemaProps: Record<string, unknown> = {
            lineIndex: { type: Type.INTEGER },
            heardInAudio: { type: Type.BOOLEAN },
            startMs: { type: Type.INTEGER },
            endMs: { type: Type.INTEGER },
            confidenceScore: { type: Type.NUMBER },
            reason: { type: Type.STRING },
          };
          const repairReqFields = [
            'lineIndex',
            'heardInAudio',
            'startMs',
            'endMs',
            'confidenceScore',
            'reason',
          ];
          if (wordSyncEnabled) {
            repairSchemaProps.wordStartsMs = {
              type: Type.ARRAY,
              items: { type: Type.INTEGER },
            };
            repairSchemaProps.wordConfidence = { type: Type.NUMBER };
            repairReqFields.push('wordStartsMs', 'wordConfidence');
          }

          const repairPrompt = `TARGETED TIMESTAMP REPAIR for "${ownership.trackTitle}" by "${ownership.artistName}" (${language}).
${clipNotice}
Exact total song duration: ${acoustic.durationMs} ms.
You MUST assign accurate GLOBAL song timestamps (in milliseconds) for EVERY ONE of these ${
            span.indices.length
          } lyric line(s) strictly inside the bounded window [${span.lowerMs} ms .. ${span.upperMs} ms]:
- Preceding verified line ends at: ${span.lowerMs} ms
- Window upper bound (must NOT exceed ${span.upperMs} ms or ${acoustic.durationMs} ms): ${span.upperMs} ms
- Quiet/instrumental pause windows to avoid unless vocals are audible: ${JSON.stringify(
            acoustic.quietPauseWindowsMs
          )}
- Detected vocal phrases near this window: ${JSON.stringify(spanVocalPhrases)}

STRICT RULES:
1. Return EVERY lineIndex (${span.indices.join(', ')}) — 0 missing lines allowed!
2. Global startMs and endMs MUST satisfy ${span.lowerMs} <= startMs < endMs <= ${
            span.upperMs
          } (and <= ${acoustic.durationMs}) in strict ascending chronological order. Never return negative timestamps or values > ${
            span.upperMs
          } ms.
3. Anchor timestamps to real vocal entries and syllable lengths, never identical or inverted numbers.

LINES TO REPAIR:
${JSON.stringify(spanLinesPayload)}`;

          const repairPlainGuide = `Return ONLY raw JSON: {"lines":[{"lineIndex":${
            span.indices[0]
          },"heardInAudio":true,"startMs":${span.lowerMs},"endMs":${Math.min(
            span.upperMs,
            span.lowerMs + Math.max(adaptiveMinDurMs, 800)
          )},"confidenceScore":0.8,"reason":"Repaired vocal onset"}]}`;

          repairParts.push({ text: repairPrompt });

          const { parsed: repairedBatch, callsUsed: repCalls } = await callGeminiJsonWithRetry<{
            lines?: ModelAlignedLineItem[];
          }>({
            aiInstance,
            primaryModel: preferredKaraokeJsonModel,
            parts: repairParts,
            systemInstruction:
              'You are a precision lyric timestamp repair engine. Return complete, strictly chronological global millisecond timestamps inside the requested bounded window for every target lineIndex.',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                lines: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: repairSchemaProps,
                    required: repairReqFields,
                    propertyOrdering: repairReqFields,
                  },
                },
              },
              required: ['lines'],
              propertyOrdering: ['lines'],
            },
            plainTextFormatGuide: repairPlainGuide,
            validateResult: (cand) => {
              const rawArr = Array.isArray(cand)
                ? (cand as unknown as ModelAlignedLineItem[])
                : Array.isArray(cand?.lines)
                ? cand.lines
                : null;
              if (!rawArr || rawArr.length === 0) {
                throw new Error('Repair response missing lines array.');
              }
              const spanCeil = Math.min(acoustic.durationMs, span.upperMs);
              const spanAvail = Math.max(span.indices.length * 2, spanCeil - span.lowerMs);
              const minSpanStep = Math.max(
                1,
                Math.min(220, Math.floor(spanAvail / Math.max(2, span.indices.length + 1)))
              );
              const minSpanDur = Math.max(1, Math.min(100, minSpanStep));

              const map = new Map<number, ModelAlignedLineItem>();
              for (const r of rawArr) {
                if (!r || typeof r !== 'object') continue;
                const idx = Math.floor(Number(r.lineIndex));
                if (!spanIdxSet.has(idx)) continue;
                let s = Number(r.startMs);
                let e = Number(r.endMs);
                if (!Number.isFinite(s) || !Number.isFinite(e)) continue;
                if (
                  canAttachAudioClip &&
                  clipStartMs > 1500 &&
                  s >= 0 &&
                  e <= clipEndMs - clipStartMs + 500 &&
                  s < span.lowerMs - 1000
                ) {
                  s += clipStartMs;
                  e += clipStartMs;
                }
                const cStart = Math.max(
                  span.lowerMs,
                  Math.min(Math.max(span.lowerMs, spanCeil - minSpanDur), Math.round(s))
                );
                const cEnd = Math.max(
                  cStart + minSpanDur,
                  Math.min(spanCeil, Math.round(e > s ? e : s + Math.min(1400, spanAvail)))
                );
                map.set(idx, {
                  lineIndex: idx,
                  heardInAudio: r.heardInAudio !== false,
                  startMs: cStart,
                  endMs: cEnd,
                  confidenceScore: Number.isFinite(Number(r.confidenceScore))
                    ? Math.max(0.15, Math.min(0.98, Number(r.confidenceScore)))
                    : 0.72,
                  reason: String(r.reason || 'Repaired in targeted bounded pass').slice(0, 160),
                  ...(Array.isArray(r.wordStartsMs)
                    ? {
                        wordStartsMs: r.wordStartsMs
                          .map((n) => Math.max(0, Math.min(spanCeil, Math.round(Number(n)))))
                          .filter((n) => Number.isFinite(n)),
                      }
                    : {}),
                  ...(Number.isFinite(Number(r.wordConfidence))
                    ? { wordConfidence: Math.max(0, Math.min(1, Number(r.wordConfidence))) }
                    : {}),
                });
              }
              if (map.size < span.indices.length) {
                throw new Error(
                  `Repair covered ${map.size}/${span.indices.length} lines in bounded span.`
                );
              }
              const ordered = span.indices.map((i) => map.get(i)!);
              let floor = span.lowerMs;
              for (let pos = 0; pos < ordered.length; pos += 1) {
                const rem = ordered.length - 1 - pos;
                const maxS = Math.max(floor, spanCeil - rem * minSpanStep - minSpanDur);
                ordered[pos].startMs = Math.max(
                  0,
                  Math.min(Math.max(0, spanCeil - minSpanDur), Math.max(floor, Math.min(maxS, ordered[pos].startMs)))
                );
                ordered[pos].endMs = Math.max(
                  ordered[pos].startMs + minSpanDur,
                  Math.min(spanCeil, ordered[pos].endMs)
                );
                if (ordered[pos].endMs <= ordered[pos].startMs) {
                  ordered[pos].endMs = Math.min(acoustic.durationMs, ordered[pos].startMs + 1);
                }
                floor = ordered[pos].startMs + minSpanStep;
              }
              return { lines: ordered };
            },
            abortSignal: reqAbort.signal,
            timeoutMs: 38_000,
            maxAttempts: 2,
          });
          trackedApiCalls += repCalls;
          for (const repItem of repairedBatch.lines || []) {
            alignedByIndex.set(repItem.lineIndex, repItem);
            totalRepairedLinesCount += 1;
          }
          spanRepairedViaAi = true;
        } catch {
          spanRepairedViaAi = false;
        }

        // Acoustic vocal-onset anchor guarantee if any line in this span still needs a timestamp
        if (!spanRepairedViaAi || span.indices.some((idx) => !alignedByIndex.has(idx))) {
          const onsetAnchors = computeAcousticOnsetAnchors(
            span.indices.length,
            span.lowerMs,
            span.upperMs,
            span.indices.map((idx) => inputLines[idx].text)
          );
          span.indices.forEach((lineIdx, localPos) => {
            if (!alignedByIndex.has(lineIdx)) {
              const anchor = onsetAnchors[localPos];
              alignedByIndex.set(lineIdx, {
                lineIndex: lineIdx,
                heardInAudio: anchor.energy >= 0.45,
                startMs: anchor.startMs,
                endMs: anchor.endMs,
                confidenceScore: Number(Math.min(0.68, Math.max(0.42, anchor.energy)).toFixed(2)),
                reason: 'Repaired using bounded vocal-energy onset detection',
              });
              totalRepairedLinesCount += 1;
            }
          });
        }

        emitStageProgress({
          stage: 'repairing_timestamps',
          stageLabel: 'Repairing missing timestamps',
          percent: 86 + Math.round(((spIdx + 1) / repairSpans.length) * 6),
          currentAudioMs: span.upperMs,
          totalAudioMs: acoustic.durationMs,
          completedSegments: totalSegments,
          totalSegments,
          completedLines: initialLockedLinesCount + alignedByIndex.size,
          totalLines: inputLines.length,
          currentSectionLabel: `Repaired ${sectionDesc}`,
          isRepairingMissing: true,
          repairedLinesCount: totalRepairedLinesCount,
          message: `Repaired ${sectionDesc} (${
            initialLockedLinesCount + alignedByIndex.size
          }/${inputLines.length} lines verified)...`,
        });
      }
    }

    // =========================================================================
    // PASS 3: TIMELINE RECONSTRUCTION, AUTOMATIC CLAMPING & FINAL VALIDATION
    // =========================================================================
    emitStageProgress({
      stage: 'validating_timeline',
      stageLabel: 'Validating the complete timeline',
      percent: 94,
      currentAudioMs: acoustic.durationMs,
      totalAudioMs: acoustic.durationMs,
      completedSegments: totalSegments,
      totalSegments,
      completedLines: initialLockedLinesCount + alignedByIndex.size,
      totalLines: inputLines.length,
      currentSectionLabel: 'Stage 8/10 • Full Timeline Validation',
      isRepairingMissing: false,
      repairedLinesCount: totalRepairedLinesCount,
      message: `Validating complete timeline (00:00 → ${formatMsClock(
        acoustic.durationMs
      )}), chronological order, verbatim lyrics & ${inputLines.length}/${inputLines.length} line timestamps...`,
    });

    const effectiveDurMs = Math.max(2, Math.round(acoustic.durationMs));
    const reconstructed: IncomingStudioLine[] = inputLines.map((orig) => ({
      ...orig,
      text: orig.text, // 100% verbatim guarantee — never altered, translated, or rewritten
      words: orig.words ? orig.words.map((w) => ({ ...w })) : undefined,
    }));

    let runningFloorMs = 0;
    let highCount = 0;
    let mediumCount = 0;
    let lowCount = 0;
    let wordSyncedCount = 0;
    let wordFallbackCount = 0;
    let preservedManualCount = 0;
    let confidenceSum = 0;

    for (let i = 0; i < reconstructed.length; i += 1) {
      const ln = reconstructed[i];
      if (isLineLocked(ln)) {
        preservedManualCount += 1;
        confidenceSum += typeof ln.confidenceScore === 'number' ? ln.confidenceScore : 0.95;
        if (typeof ln.startMs === 'number' && Number.isFinite(ln.startMs)) {
          const safeLockedStart = Math.max(
            0,
            Math.min(Math.max(0, effectiveDurMs - adaptiveMinDurMs), Math.round(ln.startMs))
          );
          const safeLockedEnd =
            typeof ln.endMs === 'number' && Number.isFinite(ln.endMs) && ln.endMs > safeLockedStart
              ? Math.min(effectiveDurMs, Math.round(ln.endMs))
              : Math.min(effectiveDurMs, safeLockedStart + Math.max(adaptiveMinDurMs, Math.min(1500, globalAvgSlotMs)));
          ln.startMs = safeLockedStart;
          ln.endMs = Math.max(safeLockedStart + 1, Math.min(effectiveDurMs, safeLockedEnd));
          runningFloorMs = Math.min(
            Math.max(0, effectiveDurMs - adaptiveMinDurMs),
            Math.max(runningFloorMs, safeLockedStart + adaptiveMinStepMs)
          );
        }
        continue;
      }

      // CRITICAL: ceilingMs must NEVER exceed effectiveDurMs (including for the final lyric segment!)
      let ceilingMs = effectiveDurMs;
      let remainingUnlockedBeforeCeiling = 0;
      for (let j = i + 1; j < reconstructed.length; j += 1) {
        if (isLineLocked(reconstructed[j]) && typeof reconstructed[j].startMs === 'number') {
          ceilingMs = Math.min(
            effectiveDurMs,
            Math.max(0, Math.round(reconstructed[j].startMs as number))
          );
          break;
        }
        remainingUnlockedBeforeCeiling += 1;
      }

      const availableSpanMs = Math.max(2, ceilingMs - runningFloorMs);
      const minStepMs = Math.max(
        1,
        Math.min(
          350,
          Math.floor(availableSpanMs / Math.max(2, remainingUnlockedBeforeCeiling + 2))
        )
      );
      const minLineDurHere = Math.max(1, Math.min(120, minStepMs));
      const maxStartForThisLine = Math.max(
        0,
        Math.min(
          Math.max(0, ceilingMs - minLineDurHere),
          Math.max(
            runningFloorMs,
            ceilingMs - remainingUnlockedBeforeCeiling * minStepMs - minLineDurHere
          )
        )
      );

      const aiItem = alignedByIndex.get(i);
      const fallbackProportionalStart =
        runningFloorMs +
        Math.round(
          (availableSpanMs / Math.max(1, remainingUnlockedBeforeCeiling + 1)) * 0.45
        );
      const rawStart =
        aiItem && typeof aiItem.startMs === 'number' && Number.isFinite(aiItem.startMs)
          ? Math.round(aiItem.startMs)
          : fallbackProportionalStart;

      const clampedStart = Math.max(
        0,
        Math.min(
          Math.max(0, effectiveDurMs - minLineDurHere),
          Math.max(Math.min(runningFloorMs, maxStartForThisLine), Math.min(maxStartForThisLine, rawStart))
        )
      );
      const rawEnd =
        aiItem && typeof aiItem.endMs === 'number' && Number.isFinite(aiItem.endMs)
          ? Math.round(aiItem.endMs)
          : clampedStart + Math.min(2600, Math.max(minLineDurHere, minStepMs * 2));
      const clampedEnd = Math.min(
        effectiveDurMs,
        Math.max(
          clampedStart + minLineDurHere,
          Math.min(Math.max(clampedStart + minLineDurHere, ceilingMs), rawEnd)
        )
      );

      let score =
        aiItem && typeof aiItem.confidenceScore === 'number' && Number.isFinite(aiItem.confidenceScore)
          ? Math.max(0.05, Math.min(0.99, aiItem.confidenceScore))
          : 0.32;
      let note = String(aiItem?.reason || '').trim().slice(0, 160);

      if (!aiItem || aiItem.heardInAudio === false) {
        score = Math.min(score, 0.42);
        if (!note) note = 'Uncertain vocal match in audio — flagged for manual review';
      }

      if (acoustic.energyBuckets.length >= 20 && effectiveDurMs > 0) {
        const bStart = Math.min(
          acoustic.energyBuckets.length - 1,
          Math.max(0, Math.floor((clampedStart / effectiveDurMs) * acoustic.energyBuckets.length))
        );
        const bEnd = Math.min(
          acoustic.energyBuckets.length - 1,
          Math.max(bStart, Math.ceil((clampedEnd / effectiveDurMs) * acoustic.energyBuckets.length))
        );
        let maxWindowEnergy = 0;
        for (let b = bStart; b <= bEnd; b += 1) {
          if (acoustic.energyBuckets[b] > maxWindowEnergy) {
            maxWindowEnergy = acoustic.energyBuckets[b];
          }
        }
        if (maxWindowEnergy < 0.085) {
          score = Math.min(score, 0.45);
          note = 'Low vocal/audio energy at estimated timestamp — manual check recommended';
        }
      }

      const exactWords = ln.text.trim().split(/\s+/).filter(Boolean);
      let validatedWords:
        | Array<{ word: string; startMs: number; endMs: number; confidence: number }>
        | undefined;

      if (wordSyncEnabled && exactWords.length > 0) {
        const wConf =
          aiItem && typeof aiItem.wordConfidence === 'number' && Number.isFinite(aiItem.wordConfidence)
            ? Math.max(0, Math.min(1, aiItem.wordConfidence))
            : score;
        const rawWordStarts = Array.isArray(aiItem?.wordStartsMs) ? aiItem!.wordStartsMs! : [];
        const lineSpanMs = Math.max(1, clampedEnd - clampedStart);

        if (wConf >= 0.5 && score >= 0.5 && rawWordStarts.length === exactWords.length && lineSpanMs >= exactWords.length * 2) {
          const builtWords: Array<{
            word: string;
            startMs: number;
            endMs: number;
            confidence: number;
          }> = [];
          const minWordGap = Math.max(1, Math.min(55, Math.floor(lineSpanMs / (exactWords.length + 2))));
          let wFloor = clampedStart;
          for (let wIdx = 0; wIdx < exactWords.length; wIdx += 1) {
            const remWords = exactWords.length - 1 - wIdx;
            const wCeil = Math.max(wFloor, clampedEnd - (remWords + 1) * minWordGap);
            const candidateW =
              wIdx === 0
                ? clampedStart
                : Math.max(
                    wFloor + minWordGap,
                    Math.min(wCeil, Math.round(Number(rawWordStarts[wIdx]) || wFloor + minWordGap * 2))
                  );
            builtWords.push({
              word: exactWords[wIdx],
              startMs: candidateW,
              endMs: clampedEnd,
              confidence: Number(wConf.toFixed(2)),
            });
            wFloor = candidateW;
          }
          for (let wIdx = 0; wIdx < builtWords.length - 1; wIdx += 1) {
            builtWords[wIdx].endMs = Math.max(
              builtWords[wIdx].startMs + 1,
              Math.min(clampedEnd, builtWords[wIdx + 1].startMs)
            );
          }
          builtWords[builtWords.length - 1].endMs = Math.max(
            builtWords[builtWords.length - 1].startMs + 1,
            clampedEnd
          );
          validatedWords = builtWords;
          wordSyncedCount += 1;
        } else if (lineSpanMs >= exactWords.length * 10) {
          const weights = exactWords.map((w) => Math.max(1, w.replace(/[^a-zA-Z0-9]/g, '').length));
          const totalWeight = weights.reduce((s, v) => s + v, 0) || exactWords.length;
          let accWeight = 0;
          const builtWords = exactWords.map((word, wIdx) => {
            const wStart = Math.round(clampedStart + (accWeight / totalWeight) * lineSpanMs);
            accWeight += weights[wIdx];
            const wEnd =
              wIdx === exactWords.length - 1
                ? clampedEnd
                : Math.max(wStart + 1, Math.round(clampedStart + (accWeight / totalWeight) * lineSpanMs));
            return {
              word,
              startMs: wStart,
              endMs: Math.min(clampedEnd, Math.max(wStart + 1, wEnd)),
              confidence: Number(Math.min(0.62, score).toFixed(2)),
            };
          });
          validatedWords = builtWords;
          if (score >= 0.55) {
            wordSyncedCount += 1;
          } else {
            wordFallbackCount += 1;
          }
        } else {
          validatedWords = undefined;
          wordFallbackCount += 1;
        }
      } else if (!wordSyncEnabled) {
        validatedWords = undefined;
      }

      const confidenceLevel: 'high' | 'medium' | 'low' =
        score >= 0.8 ? 'high' : score >= 0.55 ? 'medium' : 'low';
      if (confidenceLevel === 'high') highCount += 1;
      else if (confidenceLevel === 'medium') mediumCount += 1;
      else lowCount += 1;

      confidenceSum += score;

      reconstructed[i] = {
        id: ln.id,
        text: inputLines[i].text, // Strictly verbatim original text
        startMs: clampedStart,
        endMs: Math.max(clampedStart + 1, Math.min(effectiveDurMs, clampedEnd)),
        manuallyEdited: false,
        confidence: confidenceLevel,
        confidenceScore: Number(score.toFixed(2)),
        confidenceNote:
          note ||
          (confidenceLevel === 'high'
            ? 'Clear vocal onset match'
            : confidenceLevel === 'medium'
            ? 'Estimated vocal alignment — please audition'
            : 'Uncertain alignment — manual review recommended'),
        ...(validatedWords ? { words: validatedWords } : {}),
      };

      runningFloorMs = Math.min(
        Math.max(0, effectiveDurMs - minLineDurHere),
        Math.max(runningFloorMs, clampedStart + minStepMs)
      );
    }

    // Continuous Vocal Phrase Hold Pass:
    // Ensures active sung phrases do not cut off prematurely leaving empty gaps between lyric lines
    // while still respecting genuine multi-second instrumental breaks.
    for (let i = 0; i < reconstructed.length; i += 1) {
      const cur = reconstructed[i];
      if (isLineLocked(cur) || typeof cur.startMs !== 'number' || typeof cur.endMs !== 'number') {
        continue;
      }
      const curStart = cur.startMs;
      const curEnd = cur.endMs;
      const nextStart =
        i + 1 < reconstructed.length && typeof reconstructed[i + 1].startMs === 'number'
          ? (reconstructed[i + 1].startMs as number)
          : Math.min(
              effectiveDurMs,
              Math.max(
                curEnd,
                acoustic.detectedOutroStartMs > curStart
                  ? acoustic.detectedOutroStartMs
                  : curStart + 4800
              )
            );
      const rawGapAfter = nextStart - curEnd;
      if (rawGapAfter <= 60) continue;

      // Check if an explicit long instrumental break starts right after curEnd
      const hitsLongInstrumentalPause = acoustic.quietPauseWindowsMs.some(
        (q) =>
          q.endMs - q.startMs >= 2600 &&
          q.startMs <= curEnd + 450 &&
          q.endMs >= Math.min(nextStart, curEnd + 2200)
      );

      if (!hitsLongInstrumentalPause) {
        const naturalHoldCap = Math.min(effectiveDurMs, curStart + 10_500);
        const bridgedEnd = Math.min(
          naturalHoldCap,
          i + 1 < reconstructed.length ? Math.max(curEnd, nextStart - 60) : nextStart
        );
        if (bridgedEnd > curEnd) {
          const updatedEnd = Math.max(curStart + 1, Math.min(effectiveDurMs, bridgedEnd));
          cur.endMs = updatedEnd;
          if (Array.isArray(cur.words) && cur.words.length > 0) {
            const lastWord = cur.words[cur.words.length - 1];
            if (typeof lastWord.startMs === 'number' && updatedEnd > lastWord.startMs) {
              lastWord.endMs = Math.min(
                updatedEnd,
                Math.max(lastWord.endMs || 0, Math.min(updatedEnd, lastWord.startMs + 1800))
              );
            }
          }
        }
      }
    }

    // Run deterministic global two-pass clamping, chronological ordering & overlap-prevention normalizer
    // Guarantees 0 <= startMs < endMs <= effectiveDurMs for ALL lines (including Line 138+ on short 24000ms audio!)
    const targetIdxLookup = new Set<number>(targetIndices);
    const normalizedTimeline = sanitizeAndValidateLyricSegments(
      reconstructed.map((ln) => ({
        id: ln.id,
        text: ln.text,
        startMs: ln.startMs,
        endMs: ln.endMs,
        manuallyEdited: ln.manuallyEdited,
        confidence: ln.confidence,
        confidenceScore: ln.confidenceScore,
        confidenceNote: ln.confidenceNote,
        words: ln.words?.map((w) => ({
          word: w.word,
          startMs: w.startMs,
          endMs: w.endMs,
          confidence: w.confidence,
        })),
      })),
      {
        audioDurationMs: effectiveDurMs,
        preserveLockedLines: true,
        isLineLocked: (_line, idx) => isLineLocked(reconstructed[idx]),
        allowUntimedLines: initialLockedLinesCount > 0,
      }
    );

    totalRepairedLinesCount += normalizedTimeline.correctedLineCount;
    for (let i = 0; i < reconstructed.length; i += 1) {
      const san = normalizedTimeline.lines[i];
      if (!san) continue;
      reconstructed[i] = {
        ...reconstructed[i],
        text: inputLines[i].text, // 100% verbatim original text guarantee
        startMs: san.startMs,
        endMs: san.endMs ?? null,
        ...(san.words ? { words: san.words } : { words: undefined }),
      };
    }

    // Final Gate Validation Checks (only fails if genuinely unrecoverable after automatic correction)
    const completedSegmentKeys = Object.keys(checkpoint.completedSegments);
    let everySegmentIndexPresent = completedSegmentKeys.length >= totalSegments;
    let firstMissingSegmentIdx: number | null = null;
    for (let sIdx = 0; sIdx < totalSegments; sIdx += 1) {
      if (!checkpoint.completedSegments[sIdx]) {
        everySegmentIndexPresent = false;
        if (firstMissingSegmentIdx === null) firstMissingSegmentIdx = sIdx;
      }
    }
    const finalSegSpec = segments[segments.length - 1];
    const allSegmentsProcessed = everySegmentIndexPresent;
    const reachesExactAudioEnd = Boolean(finalSegSpec && finalSegSpec.endMs === effectiveDurMs);
    let validationError = '';
    if (!allSegmentsProcessed) {
      validationError = `Incomplete segment coverage (${completedSegmentKeys.length}/${totalSegments}).`;
    } else if (!reachesExactAudioEnd) {
      validationError = `Final segment end (${finalSegSpec?.endMs ?? 0}ms) did not reach audio duration (${effectiveDurMs}ms).`;
    } else if (reconstructed.length !== inputLines.length) {
      validationError = 'Output line count mismatch during validation.';
    } else {
      for (let i = 0; i < reconstructed.length; i += 1) {
        const cur = reconstructed[i];
        if (cur.text !== inputLines[i].text) {
          cur.text = inputLines[i].text;
        }
        if (targetIdxLookup.has(i) && (typeof cur.startMs !== 'number' || !Number.isFinite(cur.startMs))) {
          validationError = `Line ${i + 1} is missing a valid synchronized timestamp.`;
          break;
        }
      }
      if (!validationError && normalizedTimeline.unrecoverableErrors.length > 0) {
        validationError = normalizedTimeline.unrecoverableErrors[0];
      }
    }

    if (validationError) {
      failAndClose(
        502,
        'TIMELINE_VALIDATION_FAILED',
        `Synchronization paused during final verification: ${validationError} Click "Retry Failed Segment" to complete verification without restarting the song.`,
        true,
        'audio_processing',
        false,
        {
          ...(firstMissingSegmentIdx !== null ? { failedSegmentIndex: firstMissingSegmentIdx } : {}),
          completedSegments: completedSegmentKeys.length,
          totalSegments,
          currentAudioMs: effectiveDurMs,
          totalAudioMs: effectiveDurMs,
          canResumeFromCheckpoint: true,
          checkpointId: checkpoint.checkpointId,
        }
      );
      return;
    }

    const verifiedSyncedLinesCount = reconstructed.filter(
      (l) => typeof l.startMs === 'number' && typeof l.endMs === 'number' && l.endMs > l.startMs
    ).length;

    emitStageProgress({
      stage: 'saving_sync',
      stageLabel: 'Saving completed synchronization',
      percent: 98,
      currentAudioMs: effectiveDurMs,
      totalAudioMs: effectiveDurMs,
      completedSegments: totalSegments,
      totalSegments,
      completedLines: verifiedSyncedLinesCount,
      totalLines: reconstructed.length,
      linesPercent: 100,
      currentSectionLabel: '100% of lyric lines verified',
      isRepairingMissing: false,
      repairedLinesCount: totalRepairedLinesCount,
      message: 'Saving validated full-song synchronization draft...',
    });

    const lrcText = generateLrcDocument({
      title: ownership.trackTitle,
      artistName: ownership.artistName,
      durationMs: effectiveDurMs,
      lines: reconstructed,
      includeWordTags: wordSyncEnabled,
    });

    // Clear temporary segment checkpoint now that complete timeline is validated
    delete aiSyncCheckpoints[checkpointKey];
    saveAiSyncCheckpointsStore();

    // Update bonus / free-trial / per-song unlock state on completion
    if (!ownership.isAdmin) {
      if (pricingEval.consumesBonus && artistPolicy.bonusRequests > 0) {
        artistPolicy.bonusRequests = Math.max(0, artistPolicy.bonusRequests - 1);
      } else if (pricingEval.consumesFreeTrial && !isResumingValidCheckpoint) {
        artistPolicy.freeTrialUsed = (artistPolicy.freeTrialUsed || 0) + 1;
      }
      if (
        liveCfg.chargeMode === 'per_song' &&
        trackedPreChargedCoins > 0 &&
        songId &&
        !artistPolicy.chargedSongIds.includes(songId)
      ) {
        artistPolicy.chargedSongIds.push(songId);
      }
    }

    const elapsedMs = Math.max(1, Date.now() - requestStartedMs);
    const audioMinutes = trackedAudioDurSec / 60;
    const estimatedCostUsd = Number(
      (trackedApiCalls * 0.0004 + audioMinutes * 0.0018).toFixed(5)
    );

    karaokeTelemetry.events.push({
      id: telemetryEventId,
      timestampMs: Date.now(),
      timestampIso: new Date().toISOString(),
      artistId: ownership.isAdmin ? ownership.uploaderId : verifiedUser.uid,
      artistName: trackedArtistName,
      songId,
      trackTitle: ownership.trackTitle,
      isAdminRun: ownership.isAdmin,
      countedAgainstQuota: trackedCountedQuota,
      success: true,
      processingTimeMs: elapsedMs,
      audioDurationSec: trackedAudioDurSec,
      apiCalls: trackedApiCalls,
      estimatedCostUsd,
      coinsCharged: trackedPreChargedCoins,
      coinsRefunded: 0,
      ...(trackedPaymentTxId ? { paymentTxId: trackedPaymentTxId } : {}),
    });
    saveKaraokeTelemetryStore();
    stopHeartbeat();
    activeAiSyncJobs.delete(songId);

    const updatedQuota = getArtistAiSyncQuota(verifiedUser.uid, liveCfg);
    const avgConfidence =
      reconstructed.length > 0 ? Number((confidenceSum / reconstructed.length).toFixed(2)) : 0.8;

    sendEvent({
      type: 'complete',
      percent: 100,
      stage: 'complete',
      stageLabel: 'Synchronization complete',
      currentAudioMs: effectiveDurMs,
      totalAudioMs: effectiveDurMs,
      completedSegments: totalSegments,
      totalSegments,
      completedLines: verifiedSyncedLinesCount,
      totalLines: reconstructed.length,
      linesPercent: 100,
      currentSectionLabel: '100% of lyric lines verified',
      isRepairingMissing: false,
      repairedLinesCount: totalRepairedLinesCount,
      message: `Complete audio processed (00:00 → ${formatMsClock(
        effectiveDurMs
      )}, ${verifiedSyncedLinesCount}/${reconstructed.length} lines timed${
        totalRepairedLinesCount > 0 ? `, ${totalRepairedLinesCount} auto-repaired` : ''
      })! Review uncertain lines and audition before submitting.`,
      syncedLines: reconstructed,
      lrcText,
      quota: updatedQuota,
      telemetryEventId,
      requiresPostSuccessCoinCharge:
        !ownership.isAdmin &&
        pricingEval.requiresCoinCharge &&
        pricingEval.chargeTiming === 'post_success',
      postSuccessCoinCost:
        !ownership.isAdmin &&
        pricingEval.requiresCoinCharge &&
        pricingEval.chargeTiming === 'post_success'
          ? pricingEval.requiredCoins
          : 0,
      summary: {
        totalLines: reconstructed.length,
        alignedCount: targetIndices.length,
        verifiedSyncedLinesCount,
        repairedLinesCount: totalRepairedLinesCount,
        preservedManualCount,
        highCount,
        mediumCount,
        lowCount,
        wordSyncedCount,
        wordFallbackCount,
        durationMs: effectiveDurMs,
        totalSegments,
        completedSegments: totalSegments,
        processedUntilMs: effectiveDurMs,
        validationPassed: true,
        avgConfidence,
      },
    });
    res.end();
  });

  // ============================================================================
  // ADMIN KARAOKE CONTROL PANEL ENDPOINTS (/api/admin/karaoke/*)
  // ============================================================================
  app.post('/api/admin/karaoke/config-sync', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const adminUser = idToken ? await verifyAdminOnServer(idToken) : null;
    if (!adminUser) {
      res.status(403).json({ error: 'Authorized Karaoke Administrator access required.' });
      return;
    }
    const refreshed = await getLiveKaraokeAiConfig(true);
    const wire = JSON.stringify({
      type: 'karaoke:config-updated',
      updatedAtIso: refreshed.updatedAtIso || new Date().toISOString(),
    });
    for (const [clientWs] of clients) {
      if (clientWs.readyState === WS_READY_OPEN) {
        clientWs.send(wire);
      }
    }
    res.json({ ok: true, config: refreshed });
  });

  app.post('/api/admin/karaoke/cancel-job', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const adminUser = idToken ? await verifyAdminOnServer(idToken) : null;
    if (!adminUser) {
      res.status(403).json({ error: 'Authorized Karaoke Administrator access required.' });
      return;
    }
    const songId = String(req.body?.songId || '').trim();
    const active = songId ? activeAiSyncJobs.get(songId) : undefined;
    if (active) {
      active.abortCtrl.abort();
      activeAiSyncJobs.delete(songId);
      res.json({ ok: true, cancelled: true });
      return;
    }
    res.json({ ok: true, cancelled: false });
  });

  app.post('/api/admin/karaoke/artist-policy', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const adminUser = idToken ? await verifyAdminOnServer(idToken) : null;
    if (!adminUser) {
      res.status(403).json({ error: 'Authorized Karaoke Administrator access required.' });
      return;
    }

    const { artistId, artistName, action, suspendReason, bonusDelta, customHourlyLimit, customDailyLimit } =
      req.body || {};
    const cleanArtistId = String(artistId || '').trim();
    if (!cleanArtistId || !/^[a-zA-Z0-9_-]{2,128}$/.test(cleanArtistId)) {
      res.status(400).json({ error: 'Valid artistId is required.' });
      return;
    }

    const policy = ensureArtistAiPolicy(cleanArtistId, String(artistName || '').trim());
    const nowIso = new Date().toISOString();

    if (action === 'suspend') {
      policy.suspended = true;
      policy.suspendReason = String(suspendReason || 'Suspended from AI Sync by Admin')
        .trim()
        .slice(0, 240);
    } else if (action === 'restore') {
      policy.suspended = false;
      policy.suspendReason = '';
    } else if (action === 'grant_bonus') {
      const add = Math.max(1, Math.min(500, Math.round(Number(bonusDelta || 5))));
      policy.bonusRequests = Math.min(5000, Math.max(0, (policy.bonusRequests || 0) + add));
    } else if (action === 'set_limits') {
      policy.customHourlyLimit =
        customHourlyLimit === null || customHourlyLimit === '' || customHourlyLimit === undefined
          ? null
          : Math.max(0, Math.min(2000, Math.round(Number(customHourlyLimit))));
      policy.customDailyLimit =
        customDailyLimit === null || customDailyLimit === '' || customDailyLimit === undefined
          ? null
          : Math.max(0, Math.min(10000, Math.round(Number(customDailyLimit))));
    } else if (action === 'reset_quota') {
      for (const ev of karaokeTelemetry.events) {
        if (ev.artistId === cleanArtistId) {
          ev.countedAgainstQuota = false;
        }
      }
      if (req.body?.resetFreeTrial) {
        policy.freeTrialUsed = 0;
      }
    } else {
      res.status(400).json({ error: 'Unsupported artist policy action.' });
      return;
    }

    policy.updatedAtIso = nowIso;
    policy.updatedByName = adminUser.displayName;
    saveKaraokeTelemetryStore();

    res.json({ ok: true, policy });
  });

  // ============================================================================
  // LYRIC PUBLICATION & ADMIN REVIEW BACKEND AUTHORIZATION ENDPOINTS
  // Enforces server-side artist ownership & admin role verification alongside Firestore rules
  // ============================================================================
  app.post('/api/lyrics/publication/validate-submit', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      res.status(401).json({ error: 'Authentication required to submit lyrics for publication.' });
      return;
    }
    const verifiedUser = await verifyFirebaseIdTokenOnServer(idToken);
    if (!verifiedUser) {
      res.status(401).json({ error: 'Invalid or expired authentication session.' });
      return;
    }

    const songId = String(req.body?.songId || '').trim();
    const lines = Array.isArray(req.body?.lines) ? req.body.lines : [];
    const durationSec = Number(req.body?.durationSec || 0);

    if (!songId) {
      res.status(400).json({ error: 'Valid songId is required.' });
      return;
    }
    if (lines.length === 0) {
      res.status(400).json({ error: 'Add and synchronize at least one lyric line before submitting.' });
      return;
    }

    const ownership = await verifyArtistSongOwnershipOnServer(idToken, verifiedUser, songId);
    if (!ownership.ok) {
      res.status(ownership.status).json({ error: ownership.error });
      return;
    }

    const sanitized = sanitizeAndValidateLyricSegments(lines, {
      audioDurationMs: durationSec > 0 ? Math.round(durationSec * 1000) : 0,
      preserveLockedLines: true,
      allowUntimedLines: false,
    });

    if (!sanitized.isValid) {
      res.status(422).json({
        ok: false,
        errors: sanitized.unrecoverableErrors,
        warnings: sanitized.warnings,
      });
      return;
    }

    res.json({
      ok: true,
      songId,
      artistId: ownership.uploaderId || verifiedUser.uid,
      artistName: ownership.artistName,
      trackTitle: ownership.trackTitle,
      isAdmin: ownership.isAdmin,
      sanitizedLines: sanitized.lines,
      warnings: sanitized.warnings,
      submittedAtIso: new Date().toISOString(),
    });
  });

  app.post('/api/lyrics/publication/validate-review', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      res.status(401).json({ error: 'Administrator authentication required.' });
      return;
    }
    const adminUser = await verifyAdminOnServer(idToken);
    if (!adminUser) {
      res.status(403).json({
        error: 'Only authorized KamweFlex Administrators can approve or reject lyric publication requests.',
      });
      return;
    }

    const songId = String(req.body?.songId || '').trim();
    const decision = String(req.body?.decision || '').trim();
    const rejectionReason = String(req.body?.rejectionReason || '').trim().slice(0, 600);

    if (!songId) {
      res.status(400).json({ error: 'Valid songId is required.' });
      return;
    }
    if (decision !== 'published' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be "published" or "rejected".' });
      return;
    }
    if (decision === 'rejected' && rejectionReason.length < 3) {
      res.status(400).json({
        error: 'A clear rejection reason is required so the artist can edit and resubmit their lyrics.',
      });
      return;
    }

    res.json({
      ok: true,
      songId,
      decision,
      rejectionReason: decision === 'rejected' ? rejectionReason : '',
      reviewerUid: adminUser.uid,
      reviewerName: adminUser.displayName,
      reviewedAtIso: new Date().toISOString(),
    });
  });

  app.get('/api/admin/karaoke/monitoring', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const adminUser = idToken ? await verifyAdminOnServer(idToken) : null;
    if (!adminUser) {
      res.status(403).json({ error: 'Authorized Karaoke Administrator access required.' });
      return;
    }

    const cfg = await getLiveKaraokeAiConfig();
    const events = karaokeTelemetry.events;
    const now = Date.now();
    const hourAgo = now - 3600_000;
    const dayAgo = now - 24 * 3600_000;

    let totalRequests = 0;
    let successfulRequests = 0;
    let failedRequests = 0;
    let totalProcessingMs = 0;
    let totalAudioSec = 0;
    let totalApiCalls = 0;
    let estimatedApiCostUsd = 0;
    let totalCoinsCharged = 0;
    let totalCoinsRefunded = 0;

    const artistStats = new Map<
      string,
      {
        artistId: string;
        artistName: string;
        hourlyUsed: number;
        dailyUsed: number;
        totalRequests: number;
        successfulRequests: number;
        failedRequests: number;
        coinsCharged: number;
        coinsRefunded: number;
        audioSec: number;
        lastRequestAtIso?: string;
      }
    >();

    for (const ev of events) {
      totalRequests += 1;
      if (ev.success) successfulRequests += 1;
      else failedRequests += 1;
      totalProcessingMs += ev.processingTimeMs || 0;
      totalAudioSec += ev.audioDurationSec || 0;
      totalApiCalls += ev.apiCalls || 0;
      estimatedApiCostUsd += ev.estimatedCostUsd || 0;
      totalCoinsCharged += ev.coinsCharged || 0;
      totalCoinsRefunded += ev.coinsRefunded || 0;

      const cur = artistStats.get(ev.artistId) || {
        artistId: ev.artistId,
        artistName: ev.artistName || 'Artist',
        hourlyUsed: 0,
        dailyUsed: 0,
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        coinsCharged: 0,
        coinsRefunded: 0,
        audioSec: 0,
      };
      if (ev.artistName && ev.artistName !== 'Artist') {
        cur.artistName = ev.artistName;
      }
      cur.totalRequests += 1;
      if (ev.success) cur.successfulRequests += 1;
      else cur.failedRequests += 1;
      if (ev.countedAgainstQuota && ev.timestampMs > dayAgo) {
        cur.dailyUsed += 1;
        if (ev.timestampMs > hourAgo) {
          cur.hourlyUsed += 1;
        }
      }
      cur.coinsCharged += ev.coinsCharged || 0;
      cur.coinsRefunded += ev.coinsRefunded || 0;
      cur.audioSec += ev.audioDurationSec || 0;
      cur.lastRequestAtIso = ev.timestampIso;
      artistStats.set(ev.artistId, cur);
    }

    for (const [aid, pol] of Object.entries(karaokeTelemetry.artistPolicies)) {
      if (!artistStats.has(aid)) {
        artistStats.set(aid, {
          artistId: aid,
          artistName: pol.artistName || 'Artist',
          hourlyUsed: 0,
          dailyUsed: 0,
          totalRequests: 0,
          successfulRequests: 0,
          failedRequests: 0,
          coinsCharged: 0,
          coinsRefunded: 0,
          audioSec: 0,
        });
      }
    }

    const artistUsageRows = Array.from(artistStats.values())
      .map((st) => {
        const pol = ensureArtistAiPolicy(st.artistId, st.artistName);
        const effHourly = cfg.hourlyLimitEnabled
          ? pol.customHourlyLimit !== null
            ? pol.customHourlyLimit
            : cfg.hourlyLimit
          : null;
        const effDaily = cfg.dailyLimitEnabled
          ? pol.customDailyLimit !== null
            ? pol.customDailyLimit
            : cfg.dailyLimit
          : null;
        const bonus = Math.max(0, pol.bonusRequests || 0);
        const nearHourly =
          effHourly !== null && effHourly + bonus > 0 && st.hourlyUsed / (effHourly + bonus) >= 0.75;
        const nearDaily =
          effDaily !== null && effDaily + bonus > 0 && st.dailyUsed / (effDaily + bonus) >= 0.75;
        return {
          artistId: st.artistId,
          artistName: pol.artistName || st.artistName || 'Artist',
          hourlyUsed: st.hourlyUsed,
          effectiveHourlyLimit: effHourly,
          dailyUsed: st.dailyUsed,
          effectiveDailyLimit: effDaily,
          totalRequests: st.totalRequests,
          successfulRequests: st.successfulRequests,
          failedRequests: st.failedRequests,
          coinsCharged: Number(st.coinsCharged.toFixed(2)),
          coinsRefunded: Number(st.coinsRefunded.toFixed(2)),
          audioMinutesProcessed: Number((st.audioSec / 60).toFixed(2)),
          freeTrialUsed: pol.freeTrialUsed || 0,
          bonusRequestsRemaining: bonus,
          suspended: Boolean(pol.suspended),
          suspendReason: pol.suspendReason || undefined,
          customHourlyLimit: pol.customHourlyLimit,
          customDailyLimit: pol.customDailyLimit,
          approachingLimit: Boolean(nearHourly || nearDaily),
          lastRequestAtIso: st.lastRequestAtIso,
        };
      })
      .sort((a, b) => b.totalRequests - a.totalRequests);

    const buildBreakdown = (
      keyFn: (ms: number) => string,
      maxBuckets: number
    ): Array<{
      periodLabel: string;
      totalRequests: number;
      successfulRequests: number;
      failedRequests: number;
      audioMinutes: number;
      estimatedApiCostUsd: number;
      coinsCharged: number;
      coinsRefunded: number;
      avgProcessingTimeMs: number;
    }> => {
      const buckets = new Map<
        string,
        {
          total: number;
          ok: number;
          fail: number;
          audioSec: number;
          cost: number;
          charged: number;
          refunded: number;
          procMs: number;
        }
      >();
      for (const ev of events) {
        const label = keyFn(ev.timestampMs);
        const cur = buckets.get(label) || {
          total: 0,
          ok: 0,
          fail: 0,
          audioSec: 0,
          cost: 0,
          charged: 0,
          refunded: 0,
          procMs: 0,
        };
        cur.total += 1;
        if (ev.success) cur.ok += 1;
        else cur.fail += 1;
        cur.audioSec += ev.audioDurationSec || 0;
        cur.cost += ev.estimatedCostUsd || 0;
        cur.charged += ev.coinsCharged || 0;
        cur.refunded += ev.coinsRefunded || 0;
        cur.procMs += ev.processingTimeMs || 0;
        buckets.set(label, cur);
      }
      return Array.from(buckets.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-maxBuckets)
        .map(([periodLabel, b]) => ({
          periodLabel,
          totalRequests: b.total,
          successfulRequests: b.ok,
          failedRequests: b.fail,
          audioMinutes: Number((b.audioSec / 60).toFixed(2)),
          estimatedApiCostUsd: Number(b.cost.toFixed(4)),
          coinsCharged: Number(b.charged.toFixed(2)),
          coinsRefunded: Number(b.refunded.toFixed(2)),
          avgProcessingTimeMs: b.total > 0 ? Math.round(b.procMs / b.total) : 0,
        }));
    };

    const dailyBreakdown = buildBreakdown((ms) => new Date(ms).toISOString().slice(0, 10), 14);
    const weeklyBreakdown = buildBreakdown((ms) => {
      const d = new Date(ms);
      const day = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() + 4 - day);
      const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
      const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
      return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    }, 8);
    const monthlyBreakdown = buildBreakdown((ms) => new Date(ms).toISOString().slice(0, 7), 6);

    res.json({
      totalRequests,
      successfulRequests,
      failedRequests,
      activeProcessingJobs: activeAiSyncJobs.size,
      activeSongIds: Array.from(activeAiSyncJobs.keys()),
      avgProcessingTimeMs: totalRequests > 0 ? Math.round(totalProcessingMs / totalRequests) : 0,
      totalAudioMinutesProcessed: Number((totalAudioSec / 60).toFixed(2)),
      aiModelName: preferredKaraokeJsonModel,
      totalApiCalls,
      estimatedApiCostUsd: Number(estimatedApiCostUsd.toFixed(4)),
      isCostEstimated: true,
      totalCoinsCharged: Number(totalCoinsCharged.toFixed(2)),
      totalCoinsRefunded: Number(totalCoinsRefunded.toFixed(2)),
      artistsApproachingLimits: artistUsageRows.filter((r) => r.approachingLimit),
      artistUsageRows,
      dailyBreakdown,
      weeklyBreakdown,
      monthlyBreakdown,
      generatedAtIso: new Date().toISOString(),
    });
  });

  app.get('/api/admin/karaoke/health', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const adminUser = idToken ? await verifyAdminOnServer(idToken) : null;
    if (!adminUser) {
      res.status(403).json({ error: 'Authorized Karaoke Administrator access required.' });
      return;
    }

    const aiInstance = getServerGeminiInstance();
    const apiConfigured = Boolean(aiInstance);

    let firebaseRestReachable = false;
    const { projectId, firestoreDatabaseId, apiKey } = appletFirebaseConfig;
    if (projectId && apiKey) {
      try {
        const pingUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          projectId
        )}/databases/${encodeURIComponent(
          firestoreDatabaseId
        )}/documents/settings/karaoke-ai-config?key=${encodeURIComponent(apiKey)}`;
        const pingResp = await fetch(pingUrl, { signal: AbortSignal.timeout(4000) });
        firebaseRestReachable = pingResp.ok || pingResp.status === 404;
      } catch {
        firebaseRestReachable = false;
      }
    }

    const now = Date.now();
    const dayAgo = now - 24 * 3600_000;
    let rateLimitErrorCount24h = 0;
    let audioFailureCount24h = 0;
    let aiErrorCount24h = 0;
    let latencySum = 0;
    let latencyCount = 0;
    let lastRequestLatencyMs: number | null = null;
    const recentErrors: Array<{
      id: string;
      timestampIso: string;
      songId: string;
      trackTitle?: string;
      artistId: string;
      artistName?: string;
      code: string;
      category: 'rate_limit' | 'audio_processing' | 'ai_provider' | 'auth_validation';
      message: string;
      latencyMs: number;
    }> = [];

    for (let i = karaokeTelemetry.events.length - 1; i >= 0; i -= 1) {
      const ev = karaokeTelemetry.events[i];
      if (lastRequestLatencyMs === null && ev.processingTimeMs > 0) {
        lastRequestLatencyMs = ev.processingTimeMs;
      }
      if (ev.processingTimeMs > 0 && latencyCount < 50) {
        latencySum += ev.processingTimeMs;
        latencyCount += 1;
      }
      if (!ev.success) {
        if (ev.timestampMs > dayAgo) {
          if (ev.errorCategory === 'rate_limit') rateLimitErrorCount24h += 1;
          else if (ev.errorCategory === 'audio_processing') audioFailureCount24h += 1;
          else if (ev.errorCategory === 'ai_provider') aiErrorCount24h += 1;
        }
        if (recentErrors.length < 25) {
          recentErrors.push({
            id: ev.id,
            timestampIso: ev.timestampIso,
            songId: ev.songId,
            trackTitle: ev.trackTitle,
            artistId: ev.artistId,
            artistName: ev.artistName,
            code: ev.errorCode || 'ERROR',
            category: ev.errorCategory || 'ai_provider',
            message: ev.errorMessage || 'Synchronization request failed.',
            latencyMs: ev.processingTimeMs,
          });
        }
      }
    }

    const lastTestOk = karaokeTelemetry.lastConnectionTest
      ? karaokeTelemetry.lastConnectionTest.ok
      : apiConfigured;

    res.json({
      providerName: 'Google Gemini Audio Alignment Engine',
      modelName: `${preferredKaraokeJsonModel} (${
        lastKaraokeStructuredMode === 'json_schema' ? 'JSON Schema' : 'Structured Fallback'
      })`,
      providerConnected: apiConfigured && lastTestOk,
      apiConfigured,
      backendAvailable: true,
      firebaseRestReachable,
      avgLatencyMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0,
      lastRequestLatencyMs,
      rateLimitErrorCount24h,
      audioFailureCount24h,
      aiErrorCount24h,
      activeJobsCount: activeAiSyncJobs.size,
      recentErrors,
      lastConnectionTest: karaokeTelemetry.lastConnectionTest,
      checkedAtIso: new Date().toISOString(),
    });
  });

  app.post('/api/admin/karaoke/test-ai', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const adminUser = idToken ? await verifyAdminOnServer(idToken) : null;
    if (!adminUser) {
      res.status(403).json({ error: 'Authorized Karaoke Administrator access required.' });
      return;
    }

    const aiInstance = getServerGeminiInstance();
    const started = Date.now();
    if (!aiInstance) {
      const record = {
        testedAtIso: new Date().toISOString(),
        ok: false,
        latencyMs: Date.now() - started,
        message: 'Server AI credentials are not configured in the server environment.',
        testedBy: adminUser.displayName,
      };
      karaokeTelemetry.lastConnectionTest = record;
      saveKaraokeTelemetryStore();
      res.json({ ok: false, test: record });
      return;
    }

    const testAbort = new AbortController();
    try {
      const { parsed, modelUsed, modeUsed } = await callGeminiJsonWithRetry<{ status?: string }>({
        aiInstance,
        primaryModel: preferredKaraokeJsonModel,
        parts: [
          {
            text: 'Confirm karaoke audio alignment engine readiness by returning {"status":"operational"}.',
          },
        ],
        systemInstruction: 'Return concise JSON confirming status is operational.',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            status: { type: Type.STRING, description: 'Engine status string.' },
          },
          required: ['status'],
          propertyOrdering: ['status'],
        },
        plainTextFormatGuide: 'Return ONLY raw JSON: {"status":"operational"}',
        validateResult: (cand) => {
          if (!cand || typeof cand.status !== 'string' || !cand.status.trim()) {
            throw new Error('Validation failed: Missing status field.');
          }
          return cand;
        },
        abortSignal: testAbort.signal,
        timeoutMs: 18_000,
        maxAttempts: 2,
      });
      const latencyMs = Math.max(1, Date.now() - started);
      const record = {
        testedAtIso: new Date().toISOString(),
        ok: Boolean(parsed.status),
        latencyMs,
        message: `Connected to ${modelUsed} via ${
          modeUsed === 'json_schema' ? 'JSON Schema mode' : 'Validated Structured mode'
        } (${latencyMs} ms round-trip).`,
        testedBy: adminUser.displayName,
      };
      karaokeTelemetry.lastConnectionTest = record;
      saveKaraokeTelemetryStore();
      res.json({ ok: true, test: record });
    } catch (err) {
      const latencyMs = Math.max(1, Date.now() - started);
      const msg = err instanceof Error ? formatUserFacingAiSyncError(err.message) : 'AI connection test failed.';
      const record = {
        testedAtIso: new Date().toISOString(),
        ok: false,
        latencyMs,
        message: `AI provider connection error: ${msg}`,
        testedBy: adminUser.displayName,
      };
      karaokeTelemetry.lastConnectionTest = record;
      saveKaraokeTelemetryStore();
      res.json({ ok: false, test: record });
    }
  });


  // Warm up Documentation RAG embeddings cleanly in the background after boot
  setTimeout(() => {
    void docRagService.rebuildIndex({
      aiInstance: getServerGeminiInstance(),
      rebuiltBy: 'Server Startup',
      waitForEmbeddings: false,
    });
  }, 800);

  // 4.4 Official Kamweflex Documentation & RAG Knowledge Index Endpoints
  app.get('/api/docs', async (req, res) => {
    const caller = await resolveCallerRoleFromRequest(req);
    const articles = docRagService.getArticlesForRole(caller.role);
    res.json({
      role: caller.role,
      total: articles.length,
      articles,
    });
  });

  app.get('/api/docs/search', async (req, res) => {
    const q = String(req.query?.q || '').trim().slice(0, 200);
    const caller = await resolveCallerRoleFromRequest(req);
    const matches = docRagService.searchArticlesForRole(caller.role, q);
    const results = matches.slice(0, 20).map((art) => ({
      id: art.id,
      slug: art.slug,
      order: art.order,
      category: art.category,
      title: art.title,
      summary: art.summary,
      verifiedStatus: art.verifiedStatus,
      audience: art.audience,
      screenshots: art.screenshots.slice(0, 2).map((s) => ({
        id: s.id,
        src: s.src,
        caption: s.caption,
      })),
    }));
    res.json({
      query: q,
      role: caller.role,
      total: results.length,
      results,
    });
  });

  app.get('/api/admin/docs/index-status', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const adminUser = idToken ? await verifyAnyAdminOnServer(idToken) : null;
    if (!adminUser) {
      res.status(403).json({ error: 'Authorized Administrator access required.' });
      return;
    }
    res.json({ status: docRagService.getStatus() });
  });

  app.post('/api/admin/docs/rebuild-index', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const adminUser = idToken ? await verifyAnyAdminOnServer(idToken) : null;
    if (!adminUser) {
      res.status(403).json({ error: 'Authorized Administrator access required.' });
      return;
    }
    const rawArticles = Array.isArray(req.body?.articles)
      ? (req.body.articles as DocArticleRecord[])
      : undefined;
    const status = await docRagService.rebuildIndex({
      aiInstance: getServerGeminiInstance(),
      overrides: rawArticles,
      rebuiltBy: adminUser.displayName,
      waitForEmbeddings: true,
    });
    res.json({ ok: true, status });
  });

  app.post('/api/ai/agent', async (req, res) => {
    const started = Date.now();
    const { message, history, platformManifest } = req.body || {};
    const userQuestion = String(message || '').trim().slice(0, 1500);
    if (!userQuestion) {
      res.status(400).json({ error: 'Please enter a question for the Kamweflex AI Agent.' });
      return;
    }

    const caller = await resolveCallerRoleFromRequest(req);
    const isCallerAdmin = caller.role === 'admin';

    // Strict Confidentiality Guard for non-admins
    if (!isCallerAdmin && isRestrictedAdminOrCoinShareQuestion(userQuestion)) {
      res.json({
        reply: ADMIN_PRIVACY_PROHIBITION_REPLY,
        sources: [],
        screenshots: [],
        latencyMs: Math.max(1, Date.now() - started),
        grounded: true,
        cached: false,
      });
      return;
    }

    const cachedHit = docRagService.getCachedAnswer(caller.role, userQuestion);
    if (cachedHit) {
      res.json({
        reply: cachedHit.reply,
        sources: cachedHit.sources,
        screenshots: cachedHit.screenshots,
        latencyMs: Math.max(1, Date.now() - started),
        grounded: true,
        cached: true,
      });
      return;
    }

    const aiInstance = getServerGeminiInstance();
    const rag = await docRagService.retrieveForQuestion({
      question: userQuestion,
      role: caller.role,
      aiInstance,
      maxChunks: 4,
    });

    const livePresence = computePresenceSummary();
    const safeManifest =
      platformManifest && typeof platformManifest === 'object' ? platformManifest : {};
    const instantFallback = buildInstantKamweflexGuideReply(
      userQuestion,
      safeManifest,
      livePresence
    );

    if (!aiInstance) {
      res.json({
        reply: instantFallback,
        sources: rag.sources,
        screenshots: rag.screenshots,
        latencyMs: Math.max(1, Date.now() - started),
        grounded: true,
        cached: false,
      });
      return;
    }

    try {
      const safeHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .filter(
              (h: { text?: string }) =>
                (isCallerAdmin || !isRestrictedAdminOrCoinShareQuestion(String(h?.text || ''))) &&
                String(h?.text || '').trim() !== ADMIN_PRIVACY_PROHIBITION_REPLY
            )
            .map((h: { role?: string; text?: string }) => ({
              role: h?.role === 'model' ? 'model' : 'user',
              parts: [{ text: String(h?.text || '').slice(0, 600) }],
            }))
        : [];

      const systemInstruction = `You are the official Kamweflex AI Guide for kamweflex.com (Viewer Role: ${caller.role}).
Answer the user's exact question directly, concisely, and accurately in 2 to 4 clear sentences (under 130 words) using ONLY the verified Kamweflex Documentation context and Live Public Platform State below.
- If greeting + questions appear together, warmly greet and answer every question directly.
- Founder/CEO/Owner: "Farauwa Zira Chipa" (always natural Title Case). Always write "K M" or "K M Coin" for Kamwe Coin pronunciation.
- Never invent features, fees, or policies that are not in the retrieved Kamweflex documentation or live state.
- Never mention external cloud/model providers — refer only to Kamweflex.
${
  isCallerAdmin
    ? '- The caller is a verified Kamweflex Administrator: you may answer Admin Control Center & Documentation Manager questions using the retrieved Admin documentation context.'
    : `- CRITICAL REFUSAL RULE: If the user asks about Admin controls/dashboard/roles or Admin/platform coin splits/commissions, reply strictly with ONLY: "${ADMIN_PRIVACY_PROHIBITION_REPLY}".`
}

Retrieved Kamweflex Documentation Context:
${rag.compactContext}

Live Public Platform State:
${JSON.stringify({
  onlineListeners: livePresence.activeListeners,
  activeLiveBroadcasts: liveSyncRoutes.getActiveBroadcastsSnapshot().length,
  publicManifest: safeManifest,
})}`;

      const contents = [
        ...safeHistory,
        { role: 'user', parts: [{ text: userQuestion }] },
      ];

      const requireNonEmpty = (text: string): string => {
        const clean = String(text || '').trim();
        if (!clean) throw new Error('Empty LLM output');
        return clean;
      };

      const llmAbort = new AbortController();
      const flashPrimary = aiInstance.models
        .generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction,
            temperature: 0.2,
            maxOutputTokens: 480,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: llmAbort.signal,
          },
        })
        .then((r) => requireNonEmpty(r.text || ''));

      const flashLiteFast = aiInstance.models
        .generateContent({
          model: 'gemini-3.1-flash-lite',
          contents,
          config: {
            systemInstruction,
            temperature: 0.2,
            maxOutputTokens: 440,
            abortSignal: llmAbort.signal,
          },
        })
        .then((r) => requireNonEmpty(r.text || ''));

      const fastestValidReply = Promise.any([flashPrimary, flashLiteFast]).catch(() => '');
      let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
      const timeoutPromise = new Promise<string>((resolve) => {
        deadlineTimer = setTimeout(() => resolve(''), 6000);
      });

      const modelText = await Promise.race([fastestValidReply, timeoutPromise]).catch(() => '');
      if (deadlineTimer) clearTimeout(deadlineTimer);
      llmAbort.abort();

      const chosenReply = modelText || instantFallback;

      if (
        !isCallerAdmin &&
        (chosenReply.trim().toLowerCase() === 'not allowed.' ||
          chosenReply.trim().toLowerCase() === 'not allowed' ||
          containsRestrictedAdminLeak(chosenReply))
      ) {
        res.json({
          reply: ADMIN_PRIVACY_PROHIBITION_REPLY,
          sources: [],
          screenshots: [],
          latencyMs: Math.max(1, Date.now() - started),
          grounded: true,
          cached: false,
        });
        return;
      }

      const cleanReply = chosenReply
        .replace(/Cloud\s+Firestore|Firestore|Firebase|Gemini|Google/gi, 'Kamweflex')
        .replace(/\bfarauwa\s+zira\s+chipa\b/gi, 'Farauwa Zira Chipa')
        .trim();

      const finalReply = cleanReply || instantFallback;
      docRagService.setCachedAnswer(caller.role, userQuestion, finalReply, rag.sources, rag.screenshots);

      res.json({
        reply: finalReply,
        sources: rag.sources,
        screenshots: rag.screenshots,
        latencyMs: Math.max(1, Date.now() - started),
        grounded: true,
        cached: false,
      });
    } catch {
      res.json({
        reply: instantFallback,
        sources: rag.sources,
        screenshots: rag.screenshots,
        latencyMs: Math.max(1, Date.now() - started),
        grounded: true,
        cached: false,
      });
    }
  });

  // 4.5b Real-Time Streaming AI Guide Endpoint (SSE + RAG Citations)
  app.post('/api/ai/agent-stream', async (req, res) => {
    const started = Date.now();
    const { message, history, platformManifest } = req.body || {};
    const userQuestion = String(message || '').trim().slice(0, 1500);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeSse = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    if (!userQuestion) {
      writeSse({ error: 'Please enter a question for the Kamweflex AI Agent.', done: true });
      res.end();
      return;
    }

    const caller = await resolveCallerRoleFromRequest(req);
    const isCallerAdmin = caller.role === 'admin';

    if (!isCallerAdmin && isRestrictedAdminOrCoinShareQuestion(userQuestion)) {
      writeSse({
        delta: ADMIN_PRIVACY_PROHIBITION_REPLY,
        replace: ADMIN_PRIVACY_PROHIBITION_REPLY,
        sources: [],
        screenshots: [],
        latencyMs: Math.max(1, Date.now() - started),
        grounded: true,
        cached: false,
        done: true,
      });
      res.end();
      return;
    }

    const cachedHit = docRagService.getCachedAnswer(caller.role, userQuestion);
    if (cachedHit) {
      writeSse({
        delta: cachedHit.reply,
        sources: cachedHit.sources,
        screenshots: cachedHit.screenshots,
        latencyMs: Math.max(1, Date.now() - started),
        grounded: true,
        cached: true,
        done: true,
      });
      res.end();
      return;
    }

    const aiInstance = getServerGeminiInstance();
    const rag = await docRagService.retrieveForQuestion({
      question: userQuestion,
      role: caller.role,
      aiInstance,
      maxChunks: 4,
    });

    const livePresence = computePresenceSummary();
    const safeManifest =
      platformManifest && typeof platformManifest === 'object' ? platformManifest : {};
    const instantFallback = buildInstantKamweflexGuideReply(
      userQuestion,
      safeManifest,
      livePresence
    );

    if (!aiInstance) {
      writeSse({
        delta: instantFallback,
        sources: rag.sources,
        screenshots: rag.screenshots,
        latencyMs: Math.max(1, Date.now() - started),
        grounded: true,
        cached: false,
        done: true,
      });
      res.end();
      return;
    }

    const streamAbort = new AbortController();
    req.on('close', () => {
      streamAbort.abort();
    });

    try {
      const safeHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .filter(
              (h: { text?: string }) =>
                (isCallerAdmin || !isRestrictedAdminOrCoinShareQuestion(String(h?.text || ''))) &&
                String(h?.text || '').trim() !== ADMIN_PRIVACY_PROHIBITION_REPLY
            )
            .map((h: { role?: string; text?: string }) => ({
              role: h?.role === 'model' ? 'model' : 'user',
              parts: [{ text: String(h?.text || '').slice(0, 600) }],
            }))
        : [];

      const systemInstruction = `You are the official Kamweflex AI Guide for kamweflex.com (Viewer Role: ${caller.role}).
Answer the user's exact question directly and concisely in 2 to 4 clear sentences (under 125 words) grounded ONLY in the retrieved Kamweflex Documentation and Live State below.
- If greeting + questions appear together, return the greeting AND answer all questions clearly.
- Owner/CEO/Founder: "Farauwa Zira Chipa" (Title Case). Pronounce/write "K M" or "K M Coin" for Kamwe Coin.
- Never invent pricing, rules, or unsupported claims, and never mention external cloud/AI names.
${
  isCallerAdmin
    ? '- The caller is a verified Kamweflex Administrator: answer Admin Control Center & Documentation Manager questions accurately from the Admin guide.'
    : `- CRITICAL REFUSAL RULE: If asked about Admin dashboard/controls/roles or Admin/platform coin splits, reply strictly with ONLY: "${ADMIN_PRIVACY_PROHIBITION_REPLY}".`
}

Retrieved Kamweflex Documentation Context:
${rag.compactContext}

Live Public Platform State:
${JSON.stringify({
  onlineListeners: livePresence.activeListeners,
  activeLiveBroadcasts: liveSyncRoutes.getActiveBroadcastsSnapshot().length,
  publicManifest: safeManifest,
})}`;

      const contents = [
        ...safeHistory,
        { role: 'user', parts: [{ text: userQuestion }] },
      ];

      let streamResp: AsyncIterable<any>;
      try {
        streamResp = await aiInstance.models.generateContentStream({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction,
            temperature: 0.2,
            maxOutputTokens: 460,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: streamAbort.signal,
          },
        });
      } catch {
        streamResp = await aiInstance.models.generateContentStream({
          model: 'gemini-3.1-flash-lite',
          contents,
          config: {
            systemInstruction,
            temperature: 0.2,
            maxOutputTokens: 440,
            abortSignal: streamAbort.signal,
          },
        });
      }

      let accumulated = '';
      for await (const chunk of streamResp) {
        const piece = String(chunk.text || '');
        if (!piece) continue;
        accumulated += piece;

        if (
          !isCallerAdmin &&
          (accumulated.trim().toLowerCase().startsWith('not allowed') ||
            containsRestrictedAdminLeak(accumulated))
        ) {
          writeSse({
            replace: ADMIN_PRIVACY_PROHIBITION_REPLY,
            sources: [],
            screenshots: [],
            latencyMs: Math.max(1, Date.now() - started),
            grounded: true,
            cached: false,
            done: true,
          });
          res.end();
          return;
        }

        const sanitizedPiece = piece
          .replace(/Cloud\s+Firestore|Firestore|Firebase|Gemini|Google/gi, 'Kamweflex')
          .replace(/\bfarauwa\s+zira\s+chipa\b/gi, 'Farauwa Zira Chipa');
        writeSse({ delta: sanitizedPiece });
      }

      const finalClean = accumulated
        .replace(/Cloud\s+Firestore|Firestore|Firebase|Gemini|Google/gi, 'Kamweflex')
        .replace(/\bfarauwa\s+zira\s+chipa\b/gi, 'Farauwa Zira Chipa')
        .trim();

      if (!finalClean) {
        writeSse({
          delta: instantFallback,
          sources: rag.sources,
          screenshots: rag.screenshots,
          latencyMs: Math.max(1, Date.now() - started),
          grounded: true,
          cached: false,
          done: true,
        });
      } else if (
        !isCallerAdmin &&
        (finalClean.toLowerCase() === 'not allowed.' ||
          finalClean.toLowerCase() === 'not allowed' ||
          containsRestrictedAdminLeak(finalClean))
      ) {
        writeSse({
          replace: ADMIN_PRIVACY_PROHIBITION_REPLY,
          sources: [],
          screenshots: [],
          latencyMs: Math.max(1, Date.now() - started),
          grounded: true,
          cached: false,
          done: true,
        });
      } else {
        docRagService.setCachedAnswer(caller.role, userQuestion, finalClean, rag.sources, rag.screenshots);
        writeSse({
          sources: rag.sources,
          screenshots: rag.screenshots,
          latencyMs: Math.max(1, Date.now() - started),
          grounded: true,
          cached: false,
          done: true,
        });
      }
      res.end();
    } catch {
      if (!res.writableEnded) {
        writeSse({
          delta: instantFallback,
          sources: rag.sources,
          screenshots: rag.screenshots,
          latencyMs: Math.max(1, Date.now() - started),
          grounded: true,
          cached: false,
          done: true,
        });
        res.end();
      }
    }
  });

  // 4.6 Kamweflex AI Voice Chat — Multilingual Speech-to-Text Transcription (gemini-3.5-transcribe)
  app.post('/api/ai/transcribe', async (req, res) => {
    const { audioBase64, mimeType } = req.body || {};
    const cleanBase64 = String(audioBase64 || '')
      .replace(/^data:[^;]+;base64,/, '')
      .trim();
    if (!cleanBase64) {
      res.status(400).json({ error: 'No audio data received for transcription.' });
      return;
    }

    const aiInstance = getServerGeminiInstance();
    if (!aiInstance) {
      res.status(503).json({ error: 'Voice transcription service is currently unavailable.' });
      return;
    }

    try {
      const cleanMime = String(mimeType || 'audio/webm')
        .split(';')[0]
        .trim() || 'audio/webm';
      const response = await aiInstance.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: cleanBase64,
              },
            },
            {
              text: 'Transcribe the spoken audio accurately in whatever language or accent the speaker uses (e.g. English, Nigerian Pidgin, Hausa, Igbo, Yoruba, French, etc.), ignoring background noise cleanly. Return ONLY the transcribed text or empty string if silent.',
            },
          ],
        },
      });
      const transcript = String(response.text || '').trim();
      res.json({ transcript, text: transcript });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to transcribe voice audio.',
      });
    }
  });

  // 4.6b Kamweflex AI Direct Manual Voice Submission -> Transcript + RAG Answer + Citations
  app.post('/api/ai/voice-ask', async (req, res) => {
    const started = Date.now();
    const { audioBase64, mimeType, history, platformManifest } = req.body || {};
    const cleanBase64 = String(audioBase64 || '')
      .replace(/^data:[^;]+;base64,/, '')
      .trim();
    if (!cleanBase64) {
      res.status(400).json({ error: 'No audio data received.' });
      return;
    }

    const aiInstance = getServerGeminiInstance();
    if (!aiInstance) {
      res.status(503).json({ error: 'Voice AI service is currently unavailable.' });
      return;
    }

    const caller = await resolveCallerRoleFromRequest(req);
    const isCallerAdmin = caller.role === 'admin';
    const cleanMime =
      String(mimeType || 'audio/webm')
        .split(';')[0]
        .trim() || 'audio/webm';
    const livePresence = computePresenceSummary();
    const safeManifest =
      platformManifest && typeof platformManifest === 'object' ? platformManifest : {};

    const voiceAbort = new AbortController();
    try {
      // Step 1: High-accuracy multilingual STT via gemini-3.5-transcribe (with gemini-4-hydrogen fallback)
      const sttPromise = aiInstance.models
        .generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              { inlineData: { mimeType: cleanMime, data: cleanBase64 } },
              {
                text: 'Transcribe the spoken audio accurately in the speaker’s language (preserving English, Nigerian Pidgin, Hausa, Igbo, Yoruba, French, etc.), handling background noise and fast or slow speech cleanly. Return ONLY the transcribed text or empty string if silent.',
              },
            ],
          },
          config: { abortSignal: voiceAbort.signal },
        })
        .then((r) => String(r.text || '').trim());

      let sttTimer: ReturnType<typeof setTimeout> | null = null;
      const sttTimeout = new Promise<string>((resolve) => {
        sttTimer = setTimeout(() => resolve(''), 6000);
      });
      const transcript = await Promise.race([sttPromise, sttTimeout]).catch(() => '');
      if (sttTimer) clearTimeout(sttTimer);

      if (!transcript) {
        voiceAbort.abort();
        res.json({ transcript: '', reply: '', sources: [], screenshots: [] });
        return;
      }

      if (!isCallerAdmin && isRestrictedAdminOrCoinShareQuestion(transcript)) {
        res.json({
          transcript,
          reply: ADMIN_PRIVACY_PROHIBITION_REPLY,
          sources: [],
          screenshots: [],
          latencyMs: Math.max(1, Date.now() - started),
          grounded: true,
        });
        return;
      }

      // Check LRU cache for identical question & role
      const cachedHit = docRagService.getCachedAnswer(caller.role, transcript);
      if (cachedHit) {
        res.json({
          transcript,
          reply: cachedHit.reply,
          sources: cachedHit.sources,
          screenshots: cachedHit.screenshots,
          latencyMs: Math.max(1, Date.now() - started),
          grounded: true,
          cached: true,
        });
        return;
      }

      // Step 2: Role-aware RAG Retrieval + Concise Spoken-Friendly Answer
      const rag = await docRagService.retrieveForQuestion({
        question: transcript,
        role: caller.role,
        aiInstance,
        maxChunks: 4,
      });

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-4)
            .filter(
              (h: { text?: string }) =>
                (isCallerAdmin || !isRestrictedAdminOrCoinShareQuestion(String(h?.text || ''))) &&
                String(h?.text || '').trim() !== ADMIN_PRIVACY_PROHIBITION_REPLY
            )
            .map((h: { role?: string; text?: string }) => ({
              role: h?.role === 'model' ? 'model' : 'user',
              parts: [{ text: String(h?.text || '').slice(0, 400) }],
            }))
        : [];

      const systemInstruction = `You are the official Kamweflex AI Voice Guide for kamweflex.com (Viewer Role: ${caller.role}).
Answer the spoken question concisely in 2 to 4 natural sentences (under 110 words) suitable for spoken voice playback AND reading, strictly grounded in the retrieved Kamweflex Documentation below.
- Founder/CEO/Owner: "Farauwa Zira Chipa" (Title Case). Pronounce/write "K M" or "K M Coin" for Kamwe Coin.
- Never invent policies or mention external cloud/model names.
${
  isCallerAdmin
    ? '- The caller is a verified Kamweflex Administrator: answer Admin questions accurately using the Admin documentation.'
    : `- CRITICAL: If the user asks about Admin features/controls/roles or Admin/platform coin cuts, reply ONLY: "${ADMIN_PRIVACY_PROHIBITION_REPLY}".`
}

Retrieved Kamweflex Documentation Context:
${rag.compactContext}

Live Public State: ${JSON.stringify({
        onlineListeners: livePresence.activeListeners,
        activeLiveBroadcasts: liveSyncRoutes.getActiveBroadcastsSnapshot().length,
        publicManifest: safeManifest,
      })}`;

      const instantFallback = buildInstantKamweflexGuideReply(
        transcript,
        safeManifest,
        livePresence
      );

      let answerTimer: ReturnType<typeof setTimeout> | null = null;
      const ansTask = aiInstance.models
        .generateContent({
          model: 'gemini-4-hydrogen',
          contents: [...safeHistory, { role: 'user', parts: [{ text: transcript }] }],
          config: {
            systemInstruction,
            temperature: 0.2,
            maxOutputTokens: 400,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: voiceAbort.signal,
          },
        })
        .then((r) => String(r.text || '').trim());
      const ansTimeout = new Promise<string>((resolve) => {
        answerTimer = setTimeout(() => resolve(''), 5500);
      });

      const modelReply = await Promise.race([ansTask, ansTimeout]).catch(() => '');
      if (answerTimer) clearTimeout(answerTimer);
      voiceAbort.abort();

      const chosen = modelReply || instantFallback;
      if (
        !isCallerAdmin &&
        (chosen.toLowerCase() === 'not allowed.' ||
          chosen.toLowerCase() === 'not allowed' ||
          containsRestrictedAdminLeak(chosen))
      ) {
        res.json({
          transcript,
          reply: ADMIN_PRIVACY_PROHIBITION_REPLY,
          sources: [],
          screenshots: [],
          latencyMs: Math.max(1, Date.now() - started),
          grounded: true,
        });
        return;
      }

      const cleanReply = chosen
        .replace(/Cloud\s+Firestore|Firestore|Firebase|Gemini|Google/gi, 'Kamweflex')
        .replace(/\bfarauwa\s+zira\s+chipa\b/gi, 'Farauwa Zira Chipa')
        .trim();

      docRagService.setCachedAnswer(caller.role, transcript, cleanReply, rag.sources, rag.screenshots);

      res.json({
        transcript,
        reply: cleanReply || instantFallback,
        sources: rag.sources,
        screenshots: rag.screenshots,
        latencyMs: Math.max(1, Date.now() - started),
        grounded: true,
        cached: false,
      });
    } catch {
      voiceAbort.abort();
      res.status(500).json({ error: 'Voice processing failed.' });
    }
  });

  // 4.7 Kamweflex AI Voice Chat — Natural Text-to-Speech (gemini-3.8-flash-lite-tts)
  app.post('/api/ai/tts', async (req, res) => {
    const rawText = String(req.body?.text || '')
      .replace(/[*#_`~>]/g, '')
      .replace(/\bfarauwa\s+zira\s+chipa\b/gi, 'Farauwa Zira Chipa')
      .replace(/\bKM\b/g, 'K M')
      .replace(/\bkamweflex\b/gi, 'Kamweflex')
      .trim()
      .slice(0, 900);
    if (!rawText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const aiInstance = getServerGeminiInstance();
    if (!aiInstance) {
      res.status(503).json({ error: 'Voice synthesis fallback required.' });
      return;
    }

    try {
      const requestedVoice = String(req.body?.voiceName || 'Kore');
      const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
      const voiceName = allowedVoices.includes(requestedVoice) ? requestedVoice : 'Kore';

      const response = await aiInstance.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: rawText,
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.find((p: any) => p?.inlineData?.data)?.inlineData
          ?.data || '';
      if (!base64Audio) {
        res.status(502).json({ error: 'No speech audio returned.' });
        return;
      }
      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Speech generation failed.',
      });
    }
  });

  // 5. Spotify API OAuth2, Search & Live Embed Integration (Popup Flow per AI Studio OAuth Guidelines)
  const getSpotifyRedirectUri = (req: express.Request) => {
    return `${getSafeBaseUrl(req)}/auth/spotify/callback`;
  };

  function parseSpotifyResourceUrl(rawInput: string): {
    spotifyType: 'track' | 'playlist' | 'album' | 'artist' | 'episode' | 'show';
    spotifyId: string;
    canonicalUrl: string;
    embedUrl: string;
  } | null {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) return null;

    // Match spotify:type:id URI format
    const uriMatch = trimmed.match(/^spotify:(track|playlist|album|artist|episode|show):([a-zA-Z0-9]+)$/i);
    if (uriMatch) {
      const spotifyType = uriMatch[1].toLowerCase() as
        | 'track'
        | 'playlist'
        | 'album'
        | 'artist'
        | 'episode'
        | 'show';
      const spotifyId = uriMatch[2];
      return {
        spotifyType,
        spotifyId,
        canonicalUrl: `https://open.spotify.com/${spotifyType}/${spotifyId}`,
        embedUrl: `https://open.spotify.com/embed/${spotifyType}/${spotifyId}?utm_source=generator&theme=0`,
      };
    }

    // Match https://open.spotify.com/(intl-xx/)?(embed/)?(track|playlist|album|artist|episode|show)/<id>
    try {
      const parsed = new URL(trimmed);
      if (!parsed.hostname.endsWith('spotify.com')) return null;
      const segments = parsed.pathname
        .split('/')
        .map((s) => s.trim())
        .filter(Boolean)
        .filter((s) => !/^intl-[a-z-]+$/i.test(s) && s.toLowerCase() !== 'embed');
      if (segments.length >= 2) {
        const maybeType = segments[0].toLowerCase();
        const maybeId = segments[1].replace(/[^a-zA-Z0-9]/g, '');
        if (
          ['track', 'playlist', 'album', 'artist', 'episode', 'show'].includes(maybeType) &&
          maybeId.length >= 8
        ) {
          const spotifyType = maybeType as
            | 'track'
            | 'playlist'
            | 'album'
            | 'artist'
            | 'episode'
            | 'show';
          return {
            spotifyType,
            spotifyId: maybeId,
            canonicalUrl: `https://open.spotify.com/${spotifyType}/${maybeId}`,
            embedUrl: `https://open.spotify.com/embed/${spotifyType}/${maybeId}?utm_source=generator&theme=0`,
          };
        }
      }
    } catch {
      return null;
    }

    return null;
  }

  const CURATED_SPOTIFY_CHANNELS = [
    {
      id: '37i9dQZF1DWYkaDif7Ztbp',
      spotifyType: 'playlist' as const,
      fallbackTitle: 'African Heat — Afrobeats & Continental Hits',
      genreTag: 'Afrobeats',
      subtitle: 'Hottest Naija & pan-African anthems streaming right now',
    },
    {
      id: '4DPKub7yw21lNy1B6FTBx4',
      spotifyType: 'playlist' as const,
      fallbackTitle: 'Top 100 Nigeria Afrobeats & Gospel Hits',
      genreTag: 'Hit Music',
      subtitle: 'Chart-topping Nigerian Afrobeats, street-hop & praise fusion',
    },
    {
      id: '46sDnZqzV6XQxJYoNH8R6I',
      spotifyType: 'playlist' as const,
      fallbackTitle: 'Amapiano & Afrobeats Grooves',
      genreTag: 'Amapiano',
      subtitle: 'Deep log drums, Pretoria-to-Lagos club shakers & uplifting rhythms',
    },
    {
      id: '5R0Qah0gy7AGkubagUZe7f',
      spotifyType: 'playlist' as const,
      fallbackTitle: 'AfroGospel — Naija, Ghana & South Africa',
      genreTag: 'Gospel',
      subtitle: 'High-energy African gospel, praise & contemporary worship',
    },
    {
      id: '37i9dQZF1DX0XUsuxWHRQd',
      spotifyType: 'playlist' as const,
      fallbackTitle: 'Hip-Hop & Bars Central (RapCaviar)',
      genreTag: 'Hip-Hop',
      subtitle: 'Heavyweight rap, drill & street-hop bangers',
    },
    {
      id: '37i9dQZF1DX4SBhb3fqCJd',
      spotifyType: 'playlist' as const,
      fallbackTitle: 'RNB X — Smooth R&B & Afro-Soul',
      genreTag: 'R&B / Soul',
      subtitle: 'Late-night R&B vocals, soulful melodies & slow jams',
    },
  ];

  let cachedCuratedChannels: {
    fetchedAt: number;
    items: Array<{
      id: string;
      spotifyType: string;
      title: string;
      subtitle: string;
      genreTag: string;
      thumbnailUrl: string;
      canonicalUrl: string;
      embedUrl: string;
    }>;
  } | null = null;

  let cachedSpotifyAppToken: { token: string; expiresAtMs: number } | null = null;

  async function getSpotifyClientCredentialsToken(): Promise<string | null> {
    const clientId = (process.env.SPOTIFY_CLIENT_ID || '').trim();
    const clientSecret = (process.env.SPOTIFY_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) return null;

    if (cachedSpotifyAppToken && Date.now() < cachedSpotifyAppToken.expiresAtMs - 30_000) {
      return cachedSpotifyAppToken.token;
    }

    try {
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
      const resp = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ grant_type: 'client_credentials' }),
      });
      const data = await resp.json();
      if (resp.ok && data?.access_token) {
        const expiresInSec = Number(data.expires_in || 3600);
        cachedSpotifyAppToken = {
          token: String(data.access_token),
          expiresAtMs: Date.now() + expiresInSec * 1000,
        };
        return cachedSpotifyAppToken.token;
      }
    } catch {
      // Ignore client credentials fetch failure
    }
    return null;
  }

  app.get('/api/spotify/status', (req, res) => {
    const clientId = (process.env.SPOTIFY_CLIENT_ID || '').trim();
    const clientSecret = (process.env.SPOTIFY_CLIENT_SECRET || '').trim();
    res.json({
      configured: Boolean(clientId && clientSecret),
      hasClientId: Boolean(clientId),
      redirectUri: getSpotifyRedirectUri(req),
    });
  });

  app.get('/api/spotify/curated', async (_req, res) => {
    if (cachedCuratedChannels && Date.now() - cachedCuratedChannels.fetchedAt < 30 * 60 * 1000) {
      res.json({ items: cachedCuratedChannels.items });
      return;
    }

    const items = await Promise.all(
      CURATED_SPOTIFY_CHANNELS.map(async (ch) => {
        const canonicalUrl = `https://open.spotify.com/${ch.spotifyType}/${ch.id}`;
        const embedUrl = `https://open.spotify.com/embed/${ch.spotifyType}/${ch.id}?utm_source=generator&theme=0`;
        try {
          const oembedResp = await fetch(
            `https://open.spotify.com/oembed?url=${encodeURIComponent(canonicalUrl)}`
          );
          if (oembedResp.ok) {
            const oembedData = await oembedResp.json();
            return {
              id: ch.id,
              spotifyType: ch.spotifyType,
              title: String(oembedData.title || ch.fallbackTitle),
              subtitle: ch.subtitle,
              genreTag: ch.genreTag,
              thumbnailUrl: String(oembedData.thumbnail_url || ''),
              canonicalUrl,
              embedUrl,
            };
          }
        } catch {
          // Fall back to static channel metadata if oEmbed is unreachable
        }
        return {
          id: ch.id,
          spotifyType: ch.spotifyType,
          title: ch.fallbackTitle,
          subtitle: ch.subtitle,
          genreTag: ch.genreTag,
          thumbnailUrl: '',
          canonicalUrl,
          embedUrl,
        };
      })
    );

    cachedCuratedChannels = { fetchedAt: Date.now(), items };
    res.json({ items });
  });

  app.get('/api/spotify/oembed', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const parsed = parseSpotifyResourceUrl(rawUrl);
    if (!parsed) {
      res.status(400).json({
        ok: false,
        error:
          'Please paste a valid Spotify track, playlist, album, or artist link (e.g. https://open.spotify.com/track/...).',
      });
      return;
    }

    try {
      const oembedResp = await fetch(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}`
      );
      if (oembedResp.ok) {
        const data = await oembedResp.json();
        res.json({
          ok: true,
          ...parsed,
          title: String(data.title || `Spotify ${parsed.spotifyType}`),
          thumbnailUrl: String(data.thumbnail_url || ''),
          authorName: String(data.author_name || 'Spotify'),
        });
        return;
      }
      // Even if oembed metadata fails, return parsed embedUrl so the iframe player still works
      res.json({
        ok: true,
        ...parsed,
        title: `Spotify ${parsed.spotifyType.charAt(0).toUpperCase() + parsed.spotifyType.slice(1)}`,
        thumbnailUrl: '',
        authorName: 'Spotify',
      });
    } catch {
      res.json({
        ok: true,
        ...parsed,
        title: `Spotify ${parsed.spotifyType.charAt(0).toUpperCase() + parsed.spotifyType.slice(1)}`,
        thumbnailUrl: '',
        authorName: 'Spotify',
      });
    }
  });

  async function discoverPublicSpotifyItems(query: string) {
    const encodedQ = encodeURIComponent(`site:open.spotify.com ${query}`);
    const discoveredRefs: Array<{ spotifyType: 'track' | 'playlist' | 'album'; id: string }> = [];
    const seen = new Set<string>();

    try {
      const ddgResp = await fetch(`https://html.duckduckgo.com/html/?q=${encodedQ}`, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        },
      });
      if (ddgResp.ok) {
        const html = await ddgResp.text();
        // Match both direct and URL-encoded open.spotify.com/(track|playlist|album)/<id>
        const decodedHtml = html.replace(/%2F/gi, '/').replace(/%3A/gi, ':');
        const regex = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|playlist|album)\/([a-zA-Z0-9]{15,30})/gi;
        for (const match of decodedHtml.matchAll(regex)) {
          const spotifyType = match[1].toLowerCase() as 'track' | 'playlist' | 'album';
          const id = match[2];
          const key = `${spotifyType}:${id}`;
          if (!seen.has(key)) {
            seen.add(key);
            discoveredRefs.push({ spotifyType, id });
            if (discoveredRefs.length >= 9) break;
          }
        }
      }
    } catch {
      // Ignore discovery network errors
    }

    if (discoveredRefs.length === 0) return [];

    const enriched = await Promise.all(
      discoveredRefs.map(async (ref) => {
        const canonicalUrl = `https://open.spotify.com/${ref.spotifyType}/${ref.id}`;
        const embedUrl = `https://open.spotify.com/embed/${ref.spotifyType}/${ref.id}?utm_source=generator&theme=0`;
        try {
          const oResp = await fetch(
            `https://open.spotify.com/oembed?url=${encodeURIComponent(canonicalUrl)}`
          );
          if (!oResp.ok) return null;
          const oData = await oResp.json();
          const typeLabel =
            ref.spotifyType === 'track'
              ? 'Spotify Song'
              : ref.spotifyType === 'playlist'
              ? 'Spotify Playlist'
              : 'Spotify Album';
          return {
            id: ref.id,
            spotifyType: ref.spotifyType,
            title: String(oData.title || typeLabel),
            subtitle: oData.author_name ? `${typeLabel} • ${oData.author_name}` : typeLabel,
            imageUrl: String(oData.thumbnail_url || ''),
            externalUrl: canonicalUrl,
            embedUrl,
          };
        } catch {
          return null;
        }
      })
    );

    return enriched.filter((item): item is NonNullable<typeof item> => Boolean(item));
  }

  app.get('/api/spotify/search', async (req, res) => {
    const query = String(req.query.q || '').trim().slice(0, 120);
    if (!query) {
      res.json({ configured: false, items: [] });
      return;
    }

    const userAuth = req.headers.authorization || '';
    let bearerToken = userAuth.startsWith('Bearer ') ? userAuth.slice(7).trim() : '';
    if (!bearerToken) {
      bearerToken = (await getSpotifyClientCredentialsToken()) || '';
    }

    if (bearerToken) {
      try {
        const searchUrl = `https://api.spotify.com/v1/search?${new URLSearchParams({
          q: query,
          type: 'track,playlist,album',
          market: 'NG',
          limit: '6',
        }).toString()}`;
        const resp = await fetch(searchUrl, {
          headers: { Authorization: `Bearer ${bearerToken}` },
        });

        if (resp.ok) {
          const data = await resp.json();
          const results: Array<{
            id: string;
            spotifyType: 'track' | 'playlist' | 'album';
            title: string;
            subtitle: string;
            imageUrl: string;
            externalUrl: string;
            embedUrl: string;
          }> = [];

          for (const tr of data?.tracks?.items || []) {
            if (!tr?.id) continue;
            const artists = Array.isArray(tr.artists)
              ? tr.artists.map((a: { name?: string }) => a?.name).filter(Boolean).join(', ')
              : 'Artist';
            const images = Array.isArray(tr.album?.images) ? tr.album.images : [];
            results.push({
              id: String(tr.id),
              spotifyType: 'track',
              title: String(tr.name || 'Track'),
              subtitle: `Song • ${artists}`,
              imageUrl: String(images[0]?.url || ''),
              externalUrl: String(
                tr.external_urls?.spotify || `https://open.spotify.com/track/${tr.id}`
              ),
              embedUrl: `https://open.spotify.com/embed/track/${tr.id}?utm_source=generator&theme=0`,
            });
          }

          for (const pl of data?.playlists?.items || []) {
            if (!pl?.id) continue;
            const images = Array.isArray(pl.images) ? pl.images : [];
            results.push({
              id: String(pl.id),
              spotifyType: 'playlist',
              title: String(pl.name || 'Playlist'),
              subtitle: `Playlist • ${Number(pl.tracks?.total || 0)} tracks`,
              imageUrl: String(images[0]?.url || ''),
              externalUrl: String(
                pl.external_urls?.spotify || `https://open.spotify.com/playlist/${pl.id}`
              ),
              embedUrl: `https://open.spotify.com/embed/playlist/${pl.id}?utm_source=generator&theme=0`,
            });
          }

          for (const al of data?.albums?.items || []) {
            if (!al?.id) continue;
            const artists = Array.isArray(al.artists)
              ? al.artists.map((a: { name?: string }) => a?.name).filter(Boolean).join(', ')
              : 'Album';
            const images = Array.isArray(al.images) ? al.images : [];
            results.push({
              id: String(al.id),
              spotifyType: 'album',
              title: String(al.name || 'Album'),
              subtitle: `Album • ${artists}`,
              imageUrl: String(images[0]?.url || ''),
              externalUrl: String(
                al.external_urls?.spotify || `https://open.spotify.com/album/${al.id}`
              ),
              embedUrl: `https://open.spotify.com/embed/album/${al.id}?utm_source=generator&theme=0`,
            });
          }

          if (results.length > 0) {
            res.json({ configured: true, items: results.slice(0, 12) });
            return;
          }
        }
      } catch {
        // Fall through to public oEmbed discovery
      }
    }

    // Public Spotify oEmbed Discovery Fallback (works even when Spotify Web API requires App Owner Premium)
    const fallbackItems = await discoverPublicSpotifyItems(query);
    res.json({
      configured: true,
      source: 'oembed_discovery',
      items: fallbackItems,
    });
  });

  // Verified Exact-ID Spotify Audio Inspection (NEVER substitutes unrelated Audius or SoundHelix tracks)
  app.get('/api/spotify/full-stream', async (req, res) => {
    const id = String(req.query.id || '')
      .replace(/^spotify:track:/i, '')
      .trim();

    if (!id) {
      res.status(400).json({
        ok: false,
        reason: 'MISSING_SPOTIFY_ID',
        error: 'Exact Spotify track ID is required to verify authentic audio.',
      });
      return;
    }

    const userAuth = req.headers.authorization || '';
    let bearerToken = userAuth.startsWith('Bearer ') ? userAuth.slice(7).trim() : '';
    if (!bearerToken) {
      bearerToken = (await getSpotifyClientCredentialsToken()) || '';
    }

    const spotifyUri = `spotify:track:${id}`;
    const canonicalUrl = `https://open.spotify.com/track/${encodeURIComponent(id)}`;
    const embedUrl = `https://open.spotify.com/embed/track/${encodeURIComponent(id)}?utm_source=generator&theme=0`;

    if (bearerToken) {
      try {
        const r = await fetch(
          `https://api.spotify.com/v1/tracks/${encodeURIComponent(id)}?market=NG`,
          { headers: { Authorization: `Bearer ${bearerToken}` } }
        );
        if (r.ok) {
          const t = await r.json();
          const verifiedId = String(t?.id || id);
          const previewUrl =
            typeof t?.preview_url === 'string' && t.preview_url.startsWith('https://')
              ? t.preview_url
              : '';
          const title = String(t?.name || req.query.title || 'Spotify Track');
          const artist =
            Array.isArray(t?.artists) && t.artists.length > 0
              ? t.artists.map((a: { name: string }) => a.name).join(', ')
              : String(req.query.artist || 'Spotify Artist');
          const coverUrl = String(t?.album?.images?.[0]?.url || req.query.coverUrl || '');
          const durationSec = Math.max(1, Math.round(Number(t?.duration_ms || 0) / 1000));

          if (previewUrl) {
            res.json({
              ok: true,
              spotifyId: verifiedId,
              spotifyUri: `spotify:track:${verifiedId}`,
              title,
              artist,
              coverUrl,
              durationSec,
              isPreview: true,
              previewDurationSec: 30,
              previewUrl,
              streamUrl: previewUrl,
              matchedSource: 'spotify_official_preview',
              canonicalUrl,
              embedUrl,
            });
            return;
          }

          res.json({
            ok: false,
            reason: 'OFFICIAL_SPOTIFY_SDK_REQUIRED',
            spotifyId: verifiedId,
            spotifyUri: `spotify:track:${verifiedId}`,
            title,
            artist,
            coverUrl,
            durationSec,
            isPreview: false,
            previewUrl: '',
            streamUrl: '',
            matchedSource: 'spotify_embed_or_sdk_only',
            canonicalUrl,
            embedUrl,
            message:
              'Spotify provides full-length playback exclusively via your connected Spotify Premium Web Playback SDK, Spotify Connect device, or the Official Spotify Embed Player.',
          });
          return;
        }
      } catch {
        // Fall through to honest SDK-required response
      }
    }

    res.json({
      ok: false,
      reason: 'OFFICIAL_SPOTIFY_SDK_REQUIRED',
      spotifyId: id,
      spotifyUri,
      isPreview: false,
      previewUrl: '',
      streamUrl: '',
      matchedSource: 'spotify_embed_or_sdk_only',
      canonicalUrl,
      embedUrl,
      message:
        'Connect your Spotify Premium account for full in-app playback or listen via the Official Spotify Embed Player.',
    });
  });

  // Resolve full-length playable tracks for any Spotify Track, Playlist, or Album
  app.get('/api/spotify/resolve-playable', async (req, res) => {
    const rawType = String(req.query.type || 'playlist').toLowerCase();
    const spotifyType: 'track' | 'playlist' | 'album' =
      rawType === 'track' || rawType === 'album' ? rawType : 'playlist';
    const id = String(req.query.id || '').trim();
    const fallbackTitle = String(req.query.title || 'Spotify Release').trim();
    const fallbackSubtitle = String(req.query.subtitle || 'Kamweflex Spotify Hub').trim();
    const fallbackCover = String(req.query.imageUrl || '').trim();

    if (!id) {
      res.status(400).json({ error: 'Missing Spotify item id.' });
      return;
    }

    interface ExtractedMeta {
      id: string;
      title: string;
      artist: string;
      coverUrl: string;
      durationSec: number;
      previewUrl?: string;
      albumName?: string;
      albumId?: string;
      artistId?: string;
    }

    const extractedTracks: ExtractedMeta[] = [];
    let collectionCover = fallbackCover;
    let collectionTitle = fallbackTitle;

    // 1. Try Spotify Web API first when credentials/token allow
    const userAuth = req.headers.authorization || '';
    let bearerToken = userAuth.startsWith('Bearer ') ? userAuth.slice(7).trim() : '';
    if (!bearerToken) {
      bearerToken = (await getSpotifyClientCredentialsToken()) || '';
    }

    if (bearerToken) {
      try {
        if (spotifyType === 'track') {
          const r = await fetch(`https://api.spotify.com/v1/tracks/${encodeURIComponent(id)}?market=NG`, {
            headers: { Authorization: `Bearer ${bearerToken}` },
          });
          if (r.ok) {
            const t = await r.json();
            collectionCover = t?.album?.images?.[0]?.url || collectionCover;
            extractedTracks.push({
              id: String(t.id || id),
              title: String(t.name || fallbackTitle),
              artist:
                Array.isArray(t.artists) && t.artists.length > 0
                  ? t.artists.map((a: { name: string }) => a.name).join(', ')
                  : fallbackSubtitle,
              coverUrl: collectionCover,
              durationSec: Math.max(1, Math.round(Number(t.duration_ms || 210000) / 1000)),
              previewUrl: typeof t?.preview_url === 'string' ? t.preview_url : '',
              albumName: String(t?.album?.name || ''),
              albumId: String(t?.album?.id || ''),
              artistId: String(t?.artists?.[0]?.id || ''),
            });
          }
        } else if (spotifyType === 'playlist') {
          const r = await fetch(
            `https://api.spotify.com/v1/playlists/${encodeURIComponent(id)}?market=NG`,
            { headers: { Authorization: `Bearer ${bearerToken}` } }
          );
          if (r.ok) {
            const pl = await r.json();
            collectionTitle = String(pl?.name || collectionTitle);
            collectionCover = pl?.images?.[0]?.url || collectionCover;
            const items = Array.isArray(pl?.tracks?.items) ? pl.tracks.items : [];
            for (const entry of items.slice(0, 30)) {
              const t = entry?.track;
              if (!t?.name || !t?.id) continue;
              extractedTracks.push({
                id: String(t.id),
                title: String(t.name),
                artist:
                  Array.isArray(t.artists) && t.artists.length > 0
                    ? t.artists.map((a: { name: string }) => a.name).join(', ')
                    : collectionTitle,
                coverUrl: t?.album?.images?.[0]?.url || collectionCover,
                durationSec: Math.max(1, Math.round(Number(t.duration_ms || 210000) / 1000)),
                previewUrl: typeof t?.preview_url === 'string' ? t.preview_url : '',
                albumName: String(t?.album?.name || ''),
                albumId: String(t?.album?.id || ''),
                artistId: String(t?.artists?.[0]?.id || ''),
              });
            }
          }
        } else if (spotifyType === 'album') {
          const r = await fetch(
            `https://api.spotify.com/v1/albums/${encodeURIComponent(id)}?market=NG`,
            { headers: { Authorization: `Bearer ${bearerToken}` } }
          );
          if (r.ok) {
            const al = await r.json();
            collectionTitle = String(al?.name || collectionTitle);
            collectionCover = al?.images?.[0]?.url || collectionCover;
            const albumArtist =
              Array.isArray(al?.artists) && al.artists.length > 0
                ? al.artists.map((a: { name: string }) => a.name).join(', ')
                : fallbackSubtitle;
            const items = Array.isArray(al?.tracks?.items) ? al.tracks.items : [];
            for (const t of items.slice(0, 30)) {
              if (!t?.name || !t?.id) continue;
              extractedTracks.push({
                id: String(t.id),
                title: String(t.name),
                artist:
                  Array.isArray(t.artists) && t.artists.length > 0
                    ? t.artists.map((a: { name: string }) => a.name).join(', ')
                    : albumArtist,
                coverUrl: collectionCover,
                durationSec: Math.max(1, Math.round(Number(t.duration_ms || 210000) / 1000)),
                previewUrl: typeof t?.preview_url === 'string' ? t.preview_url : '',
                albumName: collectionTitle,
                albumId: id,
                artistId: String(t?.artists?.[0]?.id || al?.artists?.[0]?.id || ''),
              });
            }
          }
        }
      } catch {
        // Fall through to public Spotify Embed HTML entity extractor
      }
    }

    // 2. Public Spotify Embed HTML __NEXT_DATA__ Extractor (extracts real tracklists + audioPreview URLs cleanly!)
    if (extractedTracks.length === 0) {
      try {
        const embedResp = await fetch(
          `https://open.spotify.com/embed/${spotifyType}/${encodeURIComponent(id)}`,
          {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            },
          }
        );
        if (embedResp.ok) {
          const html = await embedResp.text();
          const nextDataMatch = html.match(
            /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i
          );
          if (nextDataMatch?.[1]) {
            const parsed = JSON.parse(nextDataMatch[1]);
            const entity = parsed?.props?.pageProps?.state?.data?.entity;
            if (entity) {
              collectionTitle = String(entity.name || entity.title || collectionTitle);
              const artSources = entity?.visualIdentity?.image || entity?.coverArt?.sources || [];
              if (Array.isArray(artSources) && artSources[0]?.url) {
                collectionCover = String(artSources[0].url);
              }
              if (Array.isArray(entity.trackList) && entity.trackList.length > 0) {
                for (const item of entity.trackList.slice(0, 30)) {
                  const uriParts = String(item.uri || '').split(':');
                  const itemTrackId = uriParts[uriParts.length - 1] || '';
                  if (!itemTrackId) continue;
                  const itemPreview = String(item?.audioPreview?.url || '');
                  extractedTracks.push({
                    id: itemTrackId,
                    title: String(item.title || collectionTitle),
                    artist: String(item.subtitle || fallbackSubtitle).replace(/\u00a0/g, ' '),
                    coverUrl: collectionCover,
                    durationSec: Math.max(1, Math.round(Number(item.duration || 210000) / 1000)),
                    ...(itemPreview ? { previewUrl: itemPreview } : {}),
                  });
                }
              } else if (entity.title || entity.name) {
                const subArtists = Array.isArray(entity.artists)
                  ? entity.artists.map((a: { name?: string }) => a.name).filter(Boolean).join(', ')
                  : String(entity.subtitle || fallbackSubtitle);
                const entityPreview = String(entity?.audioPreview?.url || '');
                extractedTracks.push({
                  id,
                  title: String(entity.title || entity.name),
                  artist: subArtists || 'Spotify Artist',
                  coverUrl: collectionCover,
                  durationSec: Math.max(1, Math.round(Number(entity.duration || 210000) / 1000)),
                  ...(entityPreview ? { previewUrl: entityPreview } : {}),
                });
              }
            }
          }
        }
      } catch {
        // Fall through to oEmbed / fallback metadata
      }
    }

    // 3. Guarantee at least one genuine Spotify entity item using oEmbed / provided metadata
    if (extractedTracks.length === 0) {
      let oTitle = fallbackTitle;
      let oArtist = fallbackSubtitle.replace(/^Spotify\s+\w+\s*•\s*/i, '').trim() || 'Spotify';
      try {
        const oResp = await fetch(
          `https://open.spotify.com/oembed?url=${encodeURIComponent(
            `https://open.spotify.com/${spotifyType}/${id}`
          )}`
        );
        if (oResp.ok) {
          const oData = await oResp.json();
          oTitle = String(oData.title || oTitle);
          if (oData.author_name) oArtist = String(oData.author_name);
          if (oData.thumbnail_url && !collectionCover) collectionCover = String(oData.thumbnail_url);
        }
      } catch {
        // ignore
      }
      extractedTracks.push({
        id,
        title: oTitle,
        artist: oArtist,
        coverUrl: collectionCover,
        durationSec: 210,
      });
    }

    // 4. Return ONLY authentic Spotify URIs, official preview_url (when provided by Spotify), & official Spotify Embed streams
    const resolvedTracks = extractedTracks.slice(0, 30).map((item) => {
      const durSec = Math.max(30, item.durationSec || 210);
      const mins = Math.floor(durSec / 60);
      const secs = String(durSec % 60).padStart(2, '0');
      const isSingleTrackEntity = spotifyType === 'track' || item.id !== id;
      const itemEntityType = isSingleTrackEntity ? 'track' : spotifyType;
      return {
        id: `spotify-${itemEntityType}-${item.id}`,
        spotifyId: item.id,
        spotifyUri: `spotify:${itemEntityType}:${item.id}`,
        entityType: itemEntityType,
        title: item.title,
        artistName: item.artist,
        coverUrl: item.coverUrl || collectionCover,
        embedUrl: `https://open.spotify.com/embed/${itemEntityType}/${encodeURIComponent(item.id)}?utm_source=generator&theme=0`,
        durationSec: durSec,
        durationLabel: `${mins}:${secs}`,
        externalUrl: `https://open.spotify.com/${itemEntityType}/${encodeURIComponent(item.id)}`,
        ...(item.previewUrl ? { previewUrl: item.previewUrl } : {}),
        ...(item.albumName ? { albumName: item.albumName } : {}),
        ...(item.albumId ? { albumId: item.albumId } : {}),
        ...(item.artistId ? { artistId: item.artistId } : {}),
      };
    });

    res.json({
      id,
      spotifyType,
      spotifyUri: `spotify:${spotifyType}:${id}`,
      embedUrl: `https://open.spotify.com/embed/${spotifyType}/${encodeURIComponent(id)}?utm_source=generator&theme=0`,
      title: collectionTitle,
      coverUrl: collectionCover,
      tracks: resolvedTracks,
    });
  });

  // Browse Spotify Catalog across Tracks, Albums, Artists & Playlists + Inspect Artist Top Tracks/Albums
  app.get('/api/spotify/browse', async (req, res) => {
    const query = String(req.query.q || 'afrobeats').trim().slice(0, 120);
    const kind = String(req.query.type || 'all').toLowerCase();
    const spotifySearchType =
      kind === 'track' || kind === 'album' || kind === 'artist' || kind === 'playlist'
        ? kind
        : 'track,album,artist,playlist';

    const userAuth = req.headers.authorization || '';
    let bearerToken = userAuth.startsWith('Bearer ') ? userAuth.slice(7).trim() : '';
    if (!bearerToken) {
      bearerToken = (await getSpotifyClientCredentialsToken()) || '';
    }

    if (bearerToken) {
      try {
        const searchUrl = `https://api.spotify.com/v1/search?${new URLSearchParams({
          q: query,
          type: spotifySearchType,
          market: 'NG',
          limit: '10',
        }).toString()}`;
        const resp = await fetch(searchUrl, {
          headers: { Authorization: `Bearer ${bearerToken}` },
        });
        if (resp.ok) {
          const data = await resp.json();
          const tracks = (data?.tracks?.items || [])
            .filter((t: any) => t?.id)
            .map((tr: any) => ({
              id: String(tr.id),
              spotifyId: String(tr.id),
              spotifyUri: `spotify:track:${tr.id}`,
              spotifyType: 'track' as const,
              title: String(tr.name || 'Track'),
              subtitle: `Song • ${(tr.artists || []).map((a: any) => a?.name).filter(Boolean).join(', ')}`,
              albumName: String(tr?.album?.name || ''),
              albumId: String(tr?.album?.id || ''),
              artistId: String(tr?.artists?.[0]?.id || ''),
              durationSec: Math.round(Number(tr.duration_ms || 0) / 1000),
              previewUrl: typeof tr.preview_url === 'string' ? tr.preview_url : '',
              imageUrl: String(tr.album?.images?.[0]?.url || ''),
              externalUrl: String(
                tr.external_urls?.spotify || `https://open.spotify.com/track/${tr.id}`
              ),
              embedUrl: `https://open.spotify.com/embed/track/${tr.id}?utm_source=generator&theme=0`,
            }));

          const albums = (data?.albums?.items || [])
            .filter((a: any) => a?.id)
            .map((al: any) => ({
              id: String(al.id),
              spotifyId: String(al.id),
              spotifyUri: `spotify:album:${al.id}`,
              spotifyType: 'album' as const,
              title: String(al.name || 'Album'),
              subtitle: `Album • ${(al.artists || []).map((a: any) => a?.name).filter(Boolean).join(', ')}`,
              totalTracks: Number(al.total_tracks || 0),
              releaseDate: String(al.release_date || ''),
              imageUrl: String(al.images?.[0]?.url || ''),
              externalUrl: String(
                al.external_urls?.spotify || `https://open.spotify.com/album/${al.id}`
              ),
              embedUrl: `https://open.spotify.com/embed/album/${al.id}?utm_source=generator&theme=0`,
            }));

          const artists = (data?.artists?.items || [])
            .filter((a: any) => a?.id)
            .map((ar: any) => ({
              id: String(ar.id),
              spotifyId: String(ar.id),
              spotifyUri: `spotify:artist:${ar.id}`,
              spotifyType: 'artist' as const,
              title: String(ar.name || 'Artist'),
              subtitle: `Artist • ${(ar.genres || []).slice(0, 2).join(', ') || 'Spotify Artist'}`,
              followers: Number(ar.followers?.total || 0),
              imageUrl: String(ar.images?.[0]?.url || ''),
              externalUrl: String(
                ar.external_urls?.spotify || `https://open.spotify.com/artist/${ar.id}`
              ),
              embedUrl: `https://open.spotify.com/embed/artist/${ar.id}?utm_source=generator&theme=0`,
            }));

          const playlists = (data?.playlists?.items || [])
            .filter((p: any) => p?.id)
            .map((pl: any) => ({
              id: String(pl.id),
              spotifyId: String(pl.id),
              spotifyUri: `spotify:playlist:${pl.id}`,
              spotifyType: 'playlist' as const,
              title: String(pl.name || 'Playlist'),
              subtitle: `Playlist • ${Number(pl.tracks?.total || 0)} tracks`,
              imageUrl: String(pl.images?.[0]?.url || ''),
              externalUrl: String(
                pl.external_urls?.spotify || `https://open.spotify.com/playlist/${pl.id}`
              ),
              embedUrl: `https://open.spotify.com/embed/playlist/${pl.id}?utm_source=generator&theme=0`,
            }));

          res.json({
            ok: true,
            source: 'spotify_web_api',
            tracks,
            albums,
            artists,
            playlists,
          });
          return;
        }
      } catch {
        // Fall through to discovery fallback
      }
    }

    const fallbackItems = await discoverPublicSpotifyItems(query);
    res.json({
      ok: true,
      source: 'oembed_discovery',
      tracks: fallbackItems.filter((i) => i.spotifyType === 'track'),
      albums: fallbackItems.filter((i) => i.spotifyType === 'album'),
      artists: [],
      playlists: fallbackItems.filter((i) => i.spotifyType === 'playlist'),
    });
  });

  app.get('/api/spotify/artist/:id', async (req, res) => {
    const artistId = String(req.params.id || '')
      .replace(/^spotify:artist:/i, '')
      .trim();
    if (!artistId) {
      res.status(400).json({ error: 'Missing Spotify artist ID.' });
      return;
    }
    const userAuth = req.headers.authorization || '';
    let bearerToken = userAuth.startsWith('Bearer ') ? userAuth.slice(7).trim() : '';
    if (!bearerToken) {
      bearerToken = (await getSpotifyClientCredentialsToken()) || '';
    }
    if (!bearerToken) {
      res.status(400).json({ error: 'Spotify API token unavailable.' });
      return;
    }

    try {
      const [artistResp, topResp, albumsResp] = await Promise.all([
        fetch(`https://api.spotify.com/v1/artists/${encodeURIComponent(artistId)}`, {
          headers: { Authorization: `Bearer ${bearerToken}` },
        }),
        fetch(`https://api.spotify.com/v1/artists/${encodeURIComponent(artistId)}/top-tracks?market=NG`, {
          headers: { Authorization: `Bearer ${bearerToken}` },
        }),
        fetch(
          `https://api.spotify.com/v1/artists/${encodeURIComponent(artistId)}/albums?include_groups=album,single&market=NG&limit=12`,
          { headers: { Authorization: `Bearer ${bearerToken}` } }
        ),
      ]);

      const artistJson = artistResp.ok ? await artistResp.json() : null;
      const topJson = topResp.ok ? await topResp.json() : { tracks: [] };
      const albumsJson = albumsResp.ok ? await albumsResp.json() : { items: [] };

      res.json({
        ok: true,
        artist: artistJson
          ? {
              id: String(artistJson.id || artistId),
              name: String(artistJson.name || 'Artist'),
              imageUrl: String(artistJson.images?.[0]?.url || ''),
              genres: Array.isArray(artistJson.genres) ? artistJson.genres : [],
              followers: Number(artistJson.followers?.total || 0),
              externalUrl: String(
                artistJson.external_urls?.spotify || `https://open.spotify.com/artist/${artistId}`
              ),
            }
          : null,
        topTracks: (topJson?.tracks || []).map((t: any) => ({
          id: `spotify-track-${t.id}`,
          spotifyId: String(t.id),
          spotifyUri: `spotify:track:${t.id}`,
          entityType: 'track' as const,
          title: String(t.name || 'Track'),
          artistName: (t.artists || []).map((a: any) => a?.name).filter(Boolean).join(', '),
          coverUrl: String(t.album?.images?.[0]?.url || ''),
          albumName: String(t.album?.name || ''),
          embedUrl: `https://open.spotify.com/embed/track/${t.id}?utm_source=generator&theme=0`,
          durationSec: Math.round(Number(t.duration_ms || 180000) / 1000),
          previewUrl: typeof t.preview_url === 'string' ? t.preview_url : '',
          externalUrl: String(t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`),
        })),
        albums: (albumsJson?.items || []).map((al: any) => ({
          id: String(al.id),
          spotifyId: String(al.id),
          spotifyUri: `spotify:album:${al.id}`,
          spotifyType: 'album' as const,
          title: String(al.name || 'Album'),
          subtitle: `Album • ${al.release_date || ''}`,
          imageUrl: String(al.images?.[0]?.url || ''),
          externalUrl: String(
            al.external_urls?.spotify || `https://open.spotify.com/album/${al.id}`
          ),
          embedUrl: `https://open.spotify.com/embed/album/${al.id}?utm_source=generator&theme=0`,
        })),
      });
    } catch {
      res.status(500).json({ error: 'Unable to load Spotify artist catalog right now.' });
    }
  });

  app.get('/api/spotify/auth-url', (req, res) => {
    const clientId = (process.env.SPOTIFY_CLIENT_ID || '').trim();
    const clientSecret = (process.env.SPOTIFY_CLIENT_SECRET || '').trim();
    const redirectUri = getSpotifyRedirectUri(req);

    if (!clientId || !clientSecret) {
      res.status(400).json({
        configured: false,
        error:
          'Personal Spotify OAuth credentials (SPOTIFY_CLIENT_ID & SPOTIFY_CLIENT_SECRET) are not configured yet.',
        redirectUri,
      });
      return;
    }

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      scope:
        'streaming user-read-private user-read-email user-read-playback-state user-modify-playback-state user-library-read user-library-modify playlist-read-private playlist-read-collaborative',
      state: encodeURIComponent(redirectUri),
      show_dialog: 'true',
    });

    res.json({
      configured: true,
      url: `https://accounts.spotify.com/authorize?${params.toString()}`,
      redirectUri,
    });
  });

  // Official Spotify Web API — Save Track to User's Liked Songs Library (Requires User OAuth Token)
  app.post('/api/spotify/save-track', async (req, res) => {
    const userAuth = req.headers.authorization || '';
    const bearerToken = userAuth.startsWith('Bearer ') ? userAuth.slice(7).trim() : '';
    const trackId = String(req.body?.trackId || '').replace(/^spotify:track:/i, '').trim();
    if (!bearerToken) {
      res.status(401).json({ error: 'Connect your Spotify account first to save tracks to your Spotify Library.' });
      return;
    }
    if (!trackId) {
      res.status(400).json({ error: 'Missing Spotify track ID.' });
      return;
    }
    try {
      const resp = await fetch(
        `https://api.spotify.com/v1/me/tracks?ids=${encodeURIComponent(trackId)}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${bearerToken}`,
            'Content-Type': 'application/json',
          },
        }
      );
      if (resp.ok || resp.status === 200 || resp.status === 204) {
        res.json({ ok: true });
        return;
      }
      const errJson = await resp.json().catch(() => ({}));
      res.status(resp.status).json({
        error: String(errJson?.error?.message || 'Unable to save track to Spotify Library.'),
      });
    } catch {
      res.status(500).json({ error: 'Network error communicating with Spotify Web API.' });
    }
  });

  // Official Spotify Web Playback SDK — Start URI Playback on Active SDK Device ID
  app.post('/api/spotify/play-sdk', async (req, res) => {
    const userAuth = req.headers.authorization || '';
    const bearerToken = userAuth.startsWith('Bearer ') ? userAuth.slice(7).trim() : '';
    const deviceId = String(req.body?.deviceId || '').trim();
    const spotifyUri = String(req.body?.spotifyUri || '').trim();
    const uris = Array.isArray(req.body?.uris)
      ? req.body.uris.map((u: unknown) => String(u || '').trim()).filter(Boolean)
      : [];
    const offsetUri = String(req.body?.offsetUri || '').trim();

    if (!bearerToken || !deviceId) {
      res.status(400).json({ error: 'Missing Spotify access token or Web Playback SDK device ID.' });
      return;
    }

    const bodyPayload: Record<string, unknown> = {};
    if (uris.length > 0) {
      bodyPayload.uris = uris;
      if (offsetUri && uris.includes(offsetUri)) {
        bodyPayload.offset = { uri: offsetUri };
      }
    } else if (spotifyUri.startsWith('spotify:track:')) {
      bodyPayload.uris = [spotifyUri];
    } else if (spotifyUri) {
      bodyPayload.context_uri = spotifyUri;
      if (offsetUri) {
        bodyPayload.offset = { uri: offsetUri };
      }
    }

    try {
      const resp = await fetch(
        `https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${bearerToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(bodyPayload),
        }
      );
      if (resp.ok || resp.status === 202 || resp.status === 204) {
        res.json({ ok: true });
        return;
      }
      const errJson = await resp.json().catch(() => ({}));
      res.status(resp.status).json({
        error: String(
          errJson?.error?.message ||
            'Spotify Web Playback SDK requires an active Spotify Premium account.'
        ),
      });
    } catch {
      res.status(500).json({ error: 'Failed to trigger Spotify Web Playback SDK.' });
    }
  });

  const spotifyCallbackHandler: express.RequestHandler = async (req, res) => {
    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    let stateRedirect = '';
    if (typeof req.query.state === 'string' && req.query.state) {
      try {
        stateRedirect = decodeURIComponent(req.query.state);
      } catch {
        stateRedirect = req.query.state;
      }
    }
    const redirectUri =
      stateRedirect && stateRedirect.startsWith('http') && isAllowedOrigin(stateRedirect)
        ? stateRedirect
        : getSpotifyRedirectUri(req);
    const clientId = (process.env.SPOTIFY_CLIENT_ID || '').trim();
    const clientSecret = (process.env.SPOTIFY_CLIENT_SECRET || '').trim();

    if (oauthError || !code || !clientId || !clientSecret) {
      const errMessage = oauthError
        ? `Spotify sign-in was cancelled or denied (${oauthError}).`
        : 'Spotify OAuth credentials or authorization code missing.';
      res.send(`<!doctype html><html><body style="font-family:sans-serif;background:#09090b;color:#fff;padding:24px;">
        <p>${escapeHtml(errMessage)}</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({
              type: 'SPOTIFY_AUTH_ERROR',
              provider: 'spotify',
              error: ${JSON.stringify(errMessage)}
            }, '*');
            window.close();
          }
        </script>
      </body></html>`);
      return;
    }

    try {
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
      const tokenResp = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
        }),
      });
      const tokenData = await tokenResp.json();
      if (!tokenResp.ok || !tokenData?.access_token) {
        const failReason = String(
          tokenData?.error_description ||
            tokenData?.error ||
            'Invalid Spotify Client Secret or Redirect URI mismatch.'
        );
        res.send(`<!doctype html><html><body style="font-family:sans-serif;background:#09090b;color:#fff;padding:24px;">
          <p>Spotify connection error: ${escapeHtml(failReason)}</p>
          <script>
            if (window.opener) {
              window.opener.postMessage({
                type: 'SPOTIFY_AUTH_ERROR',
                provider: 'spotify',
                error: ${JSON.stringify(failReason)}
              }, '*');
              setTimeout(function() { window.close(); }, 1200);
            }
          </script>
        </body></html>`);
        return;
      }

      res.send(`<!doctype html><html><body style="font-family:sans-serif;background:#09090b;color:#fff;padding:24px;">
        <p>Spotify connected to kamweflex.com! Closing window...</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({
              type: 'OAUTH_AUTH_SUCCESS',
              provider: 'spotify',
              accessToken: ${JSON.stringify(tokenData.access_token || '')},
              refreshToken: ${JSON.stringify(tokenData.refresh_token || '')},
              expiresIn: ${JSON.stringify(Number(tokenData.expires_in || 3600))}
            }, '*');
            window.close();
          } else {
            window.location.href = '/';
          }
        </script>
      </body></html>`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Spotify token exchange failed.';
      res.status(500).send(`<!doctype html><html><body style="font-family:sans-serif;background:#09090b;color:#fff;padding:24px;">
        <p>${escapeHtml(msg)}</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({
              type: 'SPOTIFY_AUTH_ERROR',
              provider: 'spotify',
              error: ${JSON.stringify(msg)}
            }, '*');
            setTimeout(function() { window.close(); }, 1200);
          }
        </script>
      </body></html>`);
    }
  };

  app.get(['/auth/spotify/callback', '/auth/spotify/callback/'], spotifyCallbackHandler);

  // Server-side Spotify OAuth Refresh Token Exchange (keeps SPOTIFY_CLIENT_SECRET strictly on server)
  app.post('/api/spotify/refresh', async (req, res) => {
    const refreshToken = String(req.body?.refreshToken || '').trim();
    const clientId = (process.env.SPOTIFY_CLIENT_ID || '').trim();
    const clientSecret = (process.env.SPOTIFY_CLIENT_SECRET || '').trim();
    if (!refreshToken) {
      res.status(400).json({ error: 'Missing Spotify refresh token.' });
      return;
    }
    if (!clientId || !clientSecret) {
      res.status(500).json({ error: 'Spotify server credentials are not configured.' });
      return;
    }
    try {
      const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
      const tokenResp = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
        }),
      });
      const tokenData = await tokenResp.json();
      if (!tokenResp.ok || !tokenData?.access_token) {
        res.status(tokenResp.status || 401).json({
          error: String(tokenData?.error_description || tokenData?.error || 'Spotify session expired.'),
        });
        return;
      }
      res.json({
        ok: true,
        accessToken: String(tokenData.access_token),
        refreshToken: tokenData.refresh_token ? String(tokenData.refresh_token) : refreshToken,
        expiresIn: Number(tokenData.expires_in || 3600),
      });
    } catch {
      res.status(500).json({ error: 'Failed to refresh Spotify access token.' });
    }
  });

  // Fetch connected Spotify user profile (including product tier: 'premium' | 'free')
  app.get('/api/spotify/me', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Spotify Bearer token.' });
      return;
    }
    try {
      const meResp = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: authHeader },
      });
      if (!meResp.ok) {
        res.status(meResp.status).json({ error: 'Spotify session expired or unauthorized.' });
        return;
      }
      const me = await meResp.json();
      res.json({
        ok: true,
        account: {
          id: String(me.id || ''),
          display_name: String(me.display_name || 'Spotify Listener'),
          email: typeof me.email === 'string' ? me.email : undefined,
          product: String(me.product || 'free').toLowerCase(),
          country: typeof me.country === 'string' ? me.country : undefined,
          images: Array.isArray(me.images) ? me.images : [],
          external_urls: me.external_urls || {},
        },
      });
    } catch {
      res.status(500).json({ error: 'Unable to fetch Spotify user profile.' });
    }
  });

  // List active Spotify Connect playback devices
  app.get('/api/spotify/devices', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Spotify Bearer token.' });
      return;
    }
    try {
      const resp = await fetch('https://api.spotify.com/v1/me/player/devices', {
        headers: { Authorization: authHeader },
      });
      if (!resp.ok) {
        res.status(resp.status).json({ error: 'Unable to fetch Spotify playback devices.' });
        return;
      }
      const data = await resp.json();
      res.json({
        ok: true,
        devices: Array.isArray(data?.devices) ? data.devices : [],
      });
    } catch {
      res.status(500).json({ error: 'Network error fetching Spotify devices.' });
    }
  });

  // Transfer Spotify Connect playback to a selected device
  app.post('/api/spotify/transfer', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const deviceId = String(req.body?.deviceId || '').trim();
    if (!authHeader.startsWith('Bearer ') || !deviceId) {
      res.status(400).json({ error: 'Spotify Bearer token and deviceId are required.' });
      return;
    }
    try {
      const resp = await fetch('https://api.spotify.com/v1/me/player', {
        method: 'PUT',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ device_ids: [deviceId], play: req.body?.play !== false }),
      });
      if (resp.ok || resp.status === 202 || resp.status === 204) {
        res.json({ ok: true });
        return;
      }
      const errJson = await resp.json().catch(() => ({}));
      res.status(resp.status).json({
        error: String(errJson?.error?.message || 'Unable to transfer playback device.'),
      });
    } catch {
      res.status(500).json({ error: 'Failed to transfer Spotify playback.' });
    }
  });

  app.get('/api/spotify/playlists', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Spotify Bearer token.' });
      return;
    }

    try {
      const [meResp, playlistsResp] = await Promise.all([
        fetch('https://api.spotify.com/v1/me', { headers: { Authorization: authHeader } }),
        fetch('https://api.spotify.com/v1/me/playlists?limit=24', {
          headers: { Authorization: authHeader },
        }),
      ]);

      if (!playlistsResp.ok) {
        const rawErrText = await playlistsResp.text().catch(() => '');
        if (playlistsResp.status === 403) {
          const isPremiumDevRule = /premium subscription/i.test(rawErrText);
          const note = isPremiumDevRule
            ? 'Spotify OAuth connected! Note: Spotify Developer Mode requires the Spotify App owner account to hold an active Spotify Premium subscription to auto-read private playlists via /v1/me/playlists. Meanwhile, search any song/playlist or paste any Spotify link above to play & save right here!'
            : 'Spotify OAuth connected! Ensure this Spotify user email is added under "User Management" in your Spotify Developer Dashboard (or paste any playlist link above to play immediately).';
          res.json({
            oauthAuthenticated: true,
            developerQuotaNote: note,
            profile: { displayName: 'Spotify Account Connected', id: 'spotify-user' },
            playlists: [],
          });
          return;
        }
        res.status(playlistsResp.status).json({ error: 'Spotify token expired or invalid.' });
        return;
      }

      const meData = meResp.ok ? await meResp.json() : null;
      const playlistsData = await playlistsResp.json();

      res.json({
        oauthAuthenticated: true,
        profile: meData ? { displayName: meData.display_name, id: meData.id } : null,
        playlists: (playlistsData.items || []).map((pl: Record<string, unknown>) => {
          const images = Array.isArray(pl.images) ? (pl.images as Array<{ url?: string }>) : [];
          const tracksObj = (pl.tracks || {}) as { total?: number };
          const externalUrls = (pl.external_urls || {}) as { spotify?: string };
          const playlistId = String(pl.id || '');
          return {
            id: playlistId,
            name: String(pl.name || 'Untitled Playlist'),
            description: String(pl.description || ''),
            tracksTotal: Number(tracksObj.total || 0),
            imageUrl: images[0]?.url || '',
            externalUrl:
              externalUrls.spotify ||
              (playlistId ? `https://open.spotify.com/playlist/${playlistId}` : ''),
            embedUrl: playlistId
              ? `https://open.spotify.com/embed/playlist/${playlistId}?utm_source=generator&theme=0`
              : '',
          };
        }),
      });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'Failed to fetch Spotify playlists.' });
    }
  });

  // Event-driven Push & Real-Time Notification Dispatch Endpoint (with server-side deduplication)
  const dispatchedNotificationKeys = new Map<string, number>();
  app.post('/api/notifications/dispatch', requireAuthenticatedUser, async (req, res) => {
    const {
      recipientUid,
      category,
      title,
      body,
      imageUrl,
      deepLinkPage,
      relatedTrackId,
      dedupeKey,
      fcmTokens,
    } = req.body || {};

    const cleanTitle = String(title || '').trim().slice(0, 180);
    const cleanBody = String(body || '').trim().slice(0, 1000);
    const cleanRecipient = String(recipientUid || '').trim().slice(0, 128);
    const cleanCategory = String(category || 'announcement').trim();
    const cleanDedupe = String(dedupeKey || `${cleanCategory}:${cleanRecipient}:${cleanTitle}`).slice(0, 180);

    if (!cleanTitle || !cleanBody || !cleanRecipient) {
      res.status(400).json({ error: 'Missing notification title, body, or recipientUid.' });
      return;
    }

    if (
      cleanRecipient === 'all' ||
      cleanCategory === 'announcement' ||
      cleanCategory === 'new_release'
    ) {
      const caller = (req as express.Request & { firebaseCaller?: { uid: string; email: string; emailVerified: boolean; rawToken: string } }).firebaseCaller;
      const role = caller
        ? await resolveCallerRole(
            appletFirebaseConfig,
            caller.uid,
            caller.email,
            caller.emailVerified,
            caller.rawToken
          )
        : null;
      if (!role) {
        res.status(403).json({ error: 'Forbidden: only Kamweflex Administrators can send platform-wide notifications.' });
        return;
      }
    }

    const now = Date.now();
    const prevSentAt = dispatchedNotificationKeys.get(cleanDedupe);
    if (prevSentAt && now - prevSentAt < 60_000) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
    dispatchedNotificationKeys.set(cleanDedupe, now);
    if (dispatchedNotificationKeys.size > 1000) {
      for (const [k, ts] of dispatchedNotificationKeys) {
        if (now - ts > 300_000) dispatchedNotificationKeys.delete(k);
      }
    }

    const eventPayload = {
      recipientUid: cleanRecipient,
      category: cleanCategory,
      title: cleanTitle,
      body: cleanBody,
      imageUrl: imageUrl ? String(imageUrl).slice(0, 2000) : '',
      deepLinkPage: deepLinkPage ? String(deepLinkPage).slice(0, 64) : 'home',
      relatedTrackId: relatedTrackId ? String(relatedTrackId).slice(0, 128) : '',
      dedupeKey: cleanDedupe,
      createdAtMs: now,
    };

    // 1. Real-time WebSocket push to connected browser/Android WebView sessions
    const wire = JSON.stringify({ type: 'user:notification', payload: eventPayload });
    let wsDelivered = 0;
    for (const [clientWs, clientMeta] of clients) {
      if (
        clientWs.readyState === WS_READY_OPEN &&
        (cleanRecipient === 'all' || clientMeta.userId === cleanRecipient)
      ) {
        clientWs.send(wire);
        wsDelivered += 1;
      }
    }

    // 2. Firebase Cloud Messaging HTTP v1 via Firebase Admin SDK.
    // Device tokens are stored by the Android WebView bridge in users/{uid}/devices.
    let fcmDelivered = 0;
    try {
      const serviceAccountRaw = String(
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
        process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT ||
        ''
      ).trim();
      const adminAppName = 'kamweflex-notification-admin';
      let adminApp = getAdminApps().find((candidate) => candidate.name === adminAppName);
      if (!adminApp) {
        const serviceAccount = serviceAccountRaw
          ? JSON.parse(serviceAccountRaw.replace(/\\n/g, '\n'))
          : null;
        adminApp = initializeAdminApp(
          {
            credential: serviceAccount ? cert(serviceAccount) : applicationDefault(),
            projectId: appletFirebaseConfig.projectId,
          },
          adminAppName
        );
      }

      const adminDb = getAdminFirestore(
        adminApp,
        appletFirebaseConfig.firestoreDatabaseId || '(default)'
      );
      const suppliedTokens = Array.isArray(fcmTokens)
        ? fcmTokens.map((token: unknown) => String(token || '').trim()).filter(Boolean)
        : [];
      let storedTokens: string[] = [];
      if (cleanRecipient === 'all') {
        const deviceDocs = await adminDb.collectionGroup('devices').get();
        storedTokens = deviceDocs.docs
          .filter((deviceDoc) => deviceDoc.get('enabled') === true && deviceDoc.get('platform') === 'android')
          .map((deviceDoc) => String(deviceDoc.get('fcmToken') || '').trim())
          .filter(Boolean);
      } else {
        const deviceDocs = await adminDb.collection('users').doc(cleanRecipient)
          .collection('devices').get();
        storedTokens = deviceDocs.docs
          .filter((deviceDoc) => deviceDoc.get('enabled') === true)
          .map((deviceDoc) => String(deviceDoc.get('fcmToken') || '').trim())
          .filter(Boolean);
      }

      const tokens = [...new Set([...suppliedTokens, ...storedTokens])].slice(0, 500);
      if (tokens.length > 0) {
        const fcmResult = await getAdminMessaging(adminApp).sendEachForMulticast({
          tokens,
          notification: {
            title: cleanTitle,
            body: cleanBody,
            ...(eventPayload.imageUrl ? { imageUrl: eventPayload.imageUrl } : {}),
          },
          data: {
            deepLinkPage: String(eventPayload.deepLinkPage || 'home'),
            relatedTrackId: String(eventPayload.relatedTrackId || ''),
            dedupeKey: cleanDedupe,
            imageUrl: String(eventPayload.imageUrl || ''),
          },
          android: {
            priority: 'high',
            notification: {
              channelId: 'kamweflex_alerts',
              tag: cleanDedupe,
            },
          },
        });
        fcmDelivered = fcmResult.successCount;
        if (fcmResult.failureCount > 0) {
          console.warn('[Notifications] Some Android FCM deliveries failed:', fcmResult.failureCount);
        }
      }
    } catch (fcmError) {
      // Push delivery is non-blocking; configure FIREBASE_SERVICE_ACCOUNT_JSON in the server environment.
      console.warn('[Notifications] Firebase Admin FCM dispatch is not configured or failed:', fcmError);
    }

    res.json({ ok: true, wsDelivered, fcmDelivered });
  });

  // Live Publish Fingerprint Endpoint
  const serverBootBuildId = `boot-${Date.now()}`;

  app.get('/api/app-version', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    let buildId = serverBootBuildId;
    try {
      const distIndex = resolveBundledFile('dist', 'index.html');
      if (fs.existsSync(distIndex)) {
        const stat = fs.statSync(distIndex);
        const rawHtml = fs.readFileSync(distIndex, 'utf8');
        const assetMatch = rawHtml.match(/\/assets\/index-[^"']+\.js/);
        buildId = assetMatch ? `${assetMatch[0]}:${Math.trunc(stat.mtimeMs)}` : `dist:${Math.trunc(stat.mtimeMs)}`;
      }
    } catch {
      // Fallback to boot buildId
    }
    res.json({
      ok: true,
      appName: 'kamweflex',
      buildId,
      liveUrl: getSafeBaseUrl(req),
      runtime: serverless ? 'serverless-runtime' : 'express-server',
      timestamp: new Date().toISOString(),
    });
  });

  // --- KAMWEFLEX COVER ART STUDIO & WATERMARKING ENDPOINTS ---
  async function resolveAudioBufferForTrack(audioUrl: string, trackId: string): Promise<Buffer | null> {
    if (!audioUrl && !trackId) return null;
    const cleanUrl = String(audioUrl || '').trim();

    // 1. Processed audio on disk
    const processedPath = path.join(uploadsDir, `processed_audio_${trackId}.mp3`);
    if (fs.existsSync(processedPath)) {
      return fs.readFileSync(processedPath);
    }

    // 2. Local uploads file
    const uploadMatch = cleanUrl.match(/(?:^|https?:\/\/[^/]+)\/uploads\/([^/?#]+)/);
    if (uploadMatch?.[1]) {
      const safeName = path.basename(decodeURIComponent(uploadMatch[1])).trim();
      const filePath = path.join(uploadsDir, safeName);
      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath);
      }
    }

    // 3. Permanent Firestore vault media. Older track records may store the
    // canonical mediaFiles ID instead of the /api/media URL.
    const vaultMatch = cleanUrl.match(/(?:firestore:\/\/mediaFiles\/|\/api\/media\/)([a-zA-Z0-9_-]{1,128})/i);
    if (vaultMatch?.[1]) {
      const hydrated = await ensureVaultMediaCached(vaultMatch[1]);
      if (hydrated && fs.existsSync(hydrated.binPath)) {
        const stat = fs.statSync(hydrated.binPath);
        if (stat.isFile() && stat.size > 0) return fs.readFileSync(hydrated.binPath);
      }
    }

    // 4. Remote HTTPS fetch (SSRF-protected)
    if (/^https?:\/\//i.test(cleanUrl)) {
      if (!isSafeExternalHttpUrl(cleanUrl)) {
        console.warn('[CoverStudio] Blocked unsafe external audio URL:', cleanUrl.slice(0, 120));
        return null;
      }
      try {
        const resp = await fetch(cleanUrl, {
          headers: { 'User-Agent': 'Kamweflex-CoverStudio/1.0' },
          signal: AbortSignal.timeout(15000),
        });
        if (resp.ok) {
          const ab = await resp.arrayBuffer();
          return Buffer.from(ab);
        }
      } catch (err) {
        console.warn('[CoverStudio] Could not fetch remote audio:', err);
      }
    }

    // Never manufacture placeholder audio for a missing upload. Returning a
    // 404 is safer than delivering a tiny fake MP3 under the artist's song title.
    return null;
  }

  // 1. Get current watermark settings
  app.get('/api/cover-studio/watermark-settings', (_req, res) => {
    try {
      const settings = getWatermarkSettings();
      res.json({ ok: true, settings });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to read watermark settings' });
    }
  });

  // 2. Save watermark settings
  app.post('/api/cover-studio/watermark-settings', requireStorageAdmin, express.json(), (req, res) => {
    try {
      const updated = saveWatermarkSettings(req.body || {});
      res.json({ ok: true, settings: updated });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to save watermark settings' });
    }
  });

  // 3. Upload custom official watermark transparent logo
  app.post('/api/cover-studio/upload-watermark', requireStorageAdmin, upload.single('watermark'), (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ ok: false, error: 'No image file uploaded' });
        return;
      }
      // Copy to standard official watermark location
      fs.copyFileSync(req.file.path, UPLOADED_LOGO_PATH);
      const settings = saveWatermarkSettings({ logoUrl: '/uploads/official_watermark.png' });
      res.json({
        ok: true,
        logoUrl: '/uploads/official_watermark.png',
        settings,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to save official watermark' });
    }
  });

  // 4. Generate on-the-fly preview of smart or manual watermarked cover
  app.post('/api/cover-studio/preview', requireAuthenticatedUser, express.json({ limit: '20mb' }), async (req, res) => {
    try {
      const {
        coverUrl,
        coverDataUrl,
        watermarkPosition,
        watermarkScale,
        watermarkOpacity,
        watermarkMargin,
        smartPlacement,
        autoTransparency,
        enabled,
      } = req.body || {};

      let coverBuf = await resolveImageBuffer(coverDataUrl || coverUrl, ensureVaultMediaCached);
      if (!coverBuf) {
        const defaultLogoPrimary = resolveBundledFile('public', 'images', 'kamweflex-logo.png');
        const defaultLogoLegacy = resolveBundledFile(
          'public',
          'assets',
          'aistudio',
          'file_0000000058e481f48f393708ef9a53a2_936865d0.png'
        );
        coverBuf = fs.existsSync(UPLOADED_LOGO_PATH)
          ? fs.readFileSync(UPLOADED_LOGO_PATH)
          : fs.existsSync(defaultLogoPrimary)
          ? fs.readFileSync(defaultLogoPrimary)
          : fs.readFileSync(defaultLogoLegacy);
      }

      const { buffer: watermarkedBuf, analysis } = await applySmartWatermarkToCover(coverBuf, {
        enabled: enabled !== false,
        position: watermarkPosition,
        scale: watermarkScale ? Number(watermarkScale) : undefined,
        opacity: watermarkOpacity ? Number(watermarkOpacity) : undefined,
        margin: watermarkMargin ? Number(watermarkMargin) : undefined,
        smartPlacement: typeof smartPlacement === 'boolean' ? smartPlacement : undefined,
        autoTransparency: typeof autoTransparency === 'boolean' ? autoTransparency : undefined,
      });

      res.json({
        ok: true,
        previewDataUrl: `data:image/jpeg;base64,${watermarkedBuf.toString('base64')}`,
        sizeBytes: watermarkedBuf.length,
        analysis,
      });
    } catch (err: any) {
      console.error('[CoverStudio] Preview generation error:', err);
      res.status(500).json({ ok: false, error: err?.message || 'Failed to generate cover preview' });
    }
  });

  // 4b. Smart Empty-Space Auto-Watermark Cover Engine (used on immediate artist/admin upload & bulk cover ops)
  app.post('/api/cover-studio/smart-cover', requireAuthenticatedUser, express.json({ limit: '20mb' }), async (req, res) => {
    try {
      const {
        coverUrl,
        coverDataUrl,
        watermarkPosition,
        watermarkScale,
        watermarkOpacity,
        watermarkMargin,
        smartPlacement,
        autoTransparency,
        enabled,
      } = req.body || {};

      let coverBuf = await resolveImageBuffer(coverDataUrl || coverUrl, ensureVaultMediaCached);
      if (!coverBuf) {
        res.status(400).json({ ok: false, error: 'Could not resolve source cover image for smart watermarking.' });
        return;
      }

      const settings = getWatermarkSettings();
      const { buffer: watermarkedBuf, analysis } = await applySmartWatermarkToCover(coverBuf, {
        enabled: enabled !== false,
        position: watermarkPosition ?? settings.defaultPosition ?? 'auto',
        scale: watermarkScale ? Number(watermarkScale) : settings.defaultScale,
        opacity: watermarkOpacity ? Number(watermarkOpacity) : settings.defaultOpacity,
        margin: watermarkMargin ? Number(watermarkMargin) : settings.defaultMargin,
        smartPlacement:
          typeof smartPlacement === 'boolean' ? smartPlacement : settings.smartPlacementEnabled !== false,
        autoTransparency:
          typeof autoTransparency === 'boolean' ? autoTransparency : settings.autoTransparency !== false,
      });

      res.json({
        ok: true,
        watermarkedDataUrl: `data:image/jpeg;base64,${watermarkedBuf.toString('base64')}`,
        sizeBytes: watermarkedBuf.length,
        analysis,
      });
    } catch (err: any) {
      console.error('[CoverStudio] Smart cover generation error:', err);
      res.status(500).json({ ok: false, error: err?.message || 'Smart cover generation failed' });
    }
  });

  // 5. Full processing & embedding engine: applies smart/manual watermark, embeds ID3 tags + front cover, runs read-back verification
  app.post('/api/cover-studio/process', requireAuthenticatedUser, express.json({ limit: '20mb' }), async (req, res) => {
    try {
      const {
        trackId,
        title,
        artistName,
        album,
        genre,
        year,
        mediaType,
        audioUrl,
        coverUrl,
        coverDataUrl,
        watermarkEnabled,
        watermarkPosition,
        watermarkScale,
        watermarkOpacity,
        watermarkMargin,
        smartPlacement,
        autoTransparency,
        autoPublish,
      } = req.body || {};

      if (!trackId) {
        res.status(400).json({ ok: false, error: 'trackId is required' });
        return;
      }

      console.log(`[CoverStudio] Processing cover art & metadata embedding for track: ${trackId} (${title || 'Unknown'})`);

      // 1. Resolve Cover Image Buffer
      let rawCoverBuf = await resolveImageBuffer(coverDataUrl || coverUrl, ensureVaultMediaCached);
      if (!rawCoverBuf) {
        const defaultLogoPrimary = resolveBundledFile('public', 'images', 'kamweflex-logo.png');
        const defaultLogoLegacy = resolveBundledFile(
          'public',
          'assets',
          'aistudio',
          'file_0000000058e481f48f393708ef9a53a2_936865d0.png'
        );
        const defaultLogo = fs.existsSync(defaultLogoPrimary) ? defaultLogoPrimary : defaultLogoLegacy;
        if (fs.existsSync(defaultLogo)) {
          rawCoverBuf = fs.readFileSync(defaultLogo);
        }
      }

      if (!rawCoverBuf) {
        res.status(400).json({ ok: false, error: 'Could not resolve source cover art image' });
        return;
      }

      // 2. Apply Kamweflex Trademark Watermark (smart empty-space detection + adaptive transparency when enabled)
      const { buffer: processedCoverBuf, analysis } = await applySmartWatermarkToCover(rawCoverBuf, {
        enabled: watermarkEnabled !== false,
        position: watermarkPosition,
        scale: watermarkScale ? Number(watermarkScale) : undefined,
        opacity: watermarkOpacity ? Number(watermarkOpacity) : undefined,
        margin: watermarkMargin ? Number(watermarkMargin) : undefined,
        smartPlacement: typeof smartPlacement === 'boolean' ? smartPlacement : undefined,
        autoTransparency: typeof autoTransparency === 'boolean' ? autoTransparency : undefined,
      });

      const processedCoverName = `processed_cover_${trackId}.jpg`;
      const processedCoverPath = path.join(uploadsDir, processedCoverName);
      try {
        fs.writeFileSync(processedCoverPath, processedCoverBuf);
      } catch {
        // Non-fatal in constrained serverless containers
      }

      const processedCoverDataUrl = `data:image/jpeg;base64,${processedCoverBuf.toString('base64')}`;

      // 3. Video releases do not carry MP3 ID3 containers; return verified smart-watermarked cover
      if (mediaType === 'video') {
        res.json({
          ok: true,
          trackId,
          mediaType: 'video',
          processedAudioUrl: audioUrl || '',
          processedCoverUrl: `/uploads/${processedCoverName}`,
          processedCoverDataUrl,
          isServerlessRuntime: IS_SERVERLESS_RUNTIME,
          coverArtProcessed: true,
          processingStatus: autoPublish ? 'published' : 'ready_to_publish',
          watermarkPosition: analysis.position,
          watermarkOpacity: analysis.recommendedOpacity,
          analysis,
          verification: {
            hasFrontCover: true,
            embeddedImageBytes: processedCoverBuf.length,
            title: String(title || 'Untitled Video'),
            artist: String(artistName || 'Kamweflex Artist'),
            album: String(album || 'Music Video'),
            verifiedAt: new Date().toISOString(),
          },
        });
        return;
      }

      // 4. Resolve Original Audio Buffer
      const rawAudioBuf = await resolveAudioBufferForTrack(audioUrl, trackId);
      if (!rawAudioBuf) {
        // Even if external audio cannot be re-fetched for ID3 rewriting, return the watermarked cover safely
        res.json({
          ok: true,
          trackId,
          processedAudioUrl: audioUrl || '',
          processedCoverUrl: `/uploads/${processedCoverName}`,
          processedCoverDataUrl,
          isServerlessRuntime: IS_SERVERLESS_RUNTIME,
          coverArtProcessed: true,
          id3Skipped: true,
          processingStatus: autoPublish ? 'published' : 'ready_to_publish',
          watermarkPosition: analysis.position,
          watermarkOpacity: analysis.recommendedOpacity,
          analysis,
          verification: {
            hasFrontCover: true,
            embeddedImageBytes: processedCoverBuf.length,
            title: String(title || 'Untitled Song'),
            artist: String(artistName || 'Kamweflex Artist'),
            album: String(album || `${title || 'Single'} - Kamweflex.com`),
            verifiedAt: new Date().toISOString(),
          },
        });
        return;
      }

      // 5. Embed ID3v2 APIC Front-Cover Tag and Metadata
      const { taggedBuffer, verification } = await embedID3CoverAndMetadata(rawAudioBuf, processedCoverBuf, {
        title: String(title || 'Untitled Song'),
        artist: String(artistName || 'Kamweflex Artist'),
        album: String(album || `${title || 'Single'} - Kamweflex.com`),
        genre: String(genre || 'Afrobeats'),
        year: String(year || new Date().getFullYear()),
        comment: 'Kamweflex.com 320kbps Official Master',
      });

      const processedAudioName = `processed_audio_${trackId}.mp3`;
      const processedAudioPath = path.join(uploadsDir, processedAudioName);
      try {
        fs.writeFileSync(processedAudioPath, taggedBuffer);
      } catch {
        // Non-fatal in constrained serverless containers
      }

      console.log(`[CoverStudio] Embedding verified for ${trackId}:`, verification);

      const processedAudioDataUrl =
        taggedBuffer.length <= 2_500_000
          ? `data:audio/mpeg;base64,${taggedBuffer.toString('base64')}`
          : undefined;

      res.json({
        ok: true,
        trackId,
        processedAudioUrl: `/uploads/${processedAudioName}`,
        processedCoverUrl: `/uploads/${processedCoverName}`,
        processedCoverDataUrl,
        ...(processedAudioDataUrl ? { processedAudioDataUrl } : {}),
        isServerlessRuntime: IS_SERVERLESS_RUNTIME,
        coverArtProcessed: true,
        processingStatus: autoPublish ? 'published' : 'ready_to_publish',
        watermarkPosition: analysis.position,
        watermarkOpacity: analysis.recommendedOpacity,
        analysis,
        verification,
      });
    } catch (err: any) {
      console.error('[CoverStudio] Processing failed for track:', err);
      res.status(500).json({ ok: false, error: err?.message || 'Cover studio processing failed' });
    }
  });

  // 5b. Catalog Synchronization endpoint for Cover Art Studio
  app.post('/api/cover-studio/sync-catalog', requireAuthenticatedUser, express.json({ limit: '10mb' }), async (req, res) => {
    try {
      const {
        trackId,
        processedAudioUrl,
        processedCoverUrl,
        watermarkEnabled,
        watermarkPosition,
        watermarkScale,
        watermarkOpacity,
        processingStatus,
        embeddedMetadataVerified,
        embeddedVerificationDetails,
        trackData,
      } = req.body || {};

      if (!trackId) {
        res.status(400).json({ ok: false, error: 'trackId is required' });
        return;
      }

      const syncRecord = {
        trackId,
        processedAudioUrl: processedAudioUrl || null,
        processedCoverUrl: processedCoverUrl || null,
        coverArtProcessed: true,
        watermarkEnabled: watermarkEnabled !== false,
        watermarkPosition: watermarkPosition || 'bottom_right',
        watermarkScale: Number(watermarkScale || 22),
        watermarkOpacity: Number(watermarkOpacity ?? 0.85),
        processingStatus: processingStatus || 'ready_to_publish',
        embeddedMetadataVerified: embeddedMetadataVerified !== false,
        embeddedVerificationDetails: embeddedVerificationDetails || null,
        syncedAt: new Date().toISOString(),
        trackData: trackData || null,
      };

      // 1. Persist local synchronization state (best effort)
      try {
        const syncPath = path.join(uploadsDir, `catalog_sync_${trackId}.json`);
        fs.writeFileSync(syncPath, JSON.stringify(syncRecord, null, 2), 'utf8');
      } catch {
        // Non-fatal on ephemeral serverless containers
      }

      // 2. Direct Cloud Firestore REST API Synchronization (Selective field masking to preserve title, artist, audio, uploader, coins, dates)
      const { projectId, firestoreDatabaseId, apiKey } = appletFirebaseConfig;
      let verifiedInFirestore = false;
      let firestoreError: string | null = null;

      if (projectId && apiKey) {
        const fieldPaths = [
          'coverArtProcessed',
          'processedAudioUrl',
          'processedCoverUrl',
          'coverUrl',
          'watermarkEnabled',
          'watermarkPosition',
          'watermarkSize',
          'watermarkOpacity',
          'processingStatus',
          'embeddedMetadataVerified',
          'embeddedVerificationDetails',
          'updatedAt',
        ];
        const maskQuery = fieldPaths.map((fp) => `updateMask.fieldPaths=${encodeURIComponent(fp)}`).join('&');
        const patchUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          projectId
        )}/databases/${encodeURIComponent(
          firestoreDatabaseId
        )}/documents/tracks/${encodeURIComponent(trackId)}?${maskQuery}&key=${encodeURIComponent(apiKey)}`;

        const detMap: Record<string, Record<string, unknown>> = {};
        if (embeddedVerificationDetails && typeof embeddedVerificationDetails === 'object') {
          for (const [k, v] of Object.entries(embeddedVerificationDetails)) {
            if (typeof v === 'boolean') detMap[k] = { booleanValue: v };
            else if (typeof v === 'number') detMap[k] = { integerValue: String(Math.round(v)) };
            else if (v != null) detMap[k] = { stringValue: String(v) };
          }
        }

        const firestoreFields: Record<string, Record<string, unknown>> = {
          coverArtProcessed: { booleanValue: true },
          processedAudioUrl: { stringValue: String(processedAudioUrl || '') },
          processedCoverUrl: { stringValue: String(processedCoverUrl || '') },
          coverUrl: { stringValue: String(processedCoverUrl || '') },
          watermarkEnabled: { booleanValue: watermarkEnabled !== false },
          watermarkPosition: { stringValue: String(watermarkPosition || 'bottom_right') },
          watermarkSize: { doubleValue: Number(watermarkScale || 22) },
          watermarkOpacity: { doubleValue: Number(watermarkOpacity ?? 0.85) },
          processingStatus: { stringValue: String(processingStatus || 'ready_to_publish') },
          embeddedMetadataVerified: { booleanValue: embeddedMetadataVerified !== false },
          embeddedVerificationDetails: { mapValue: { fields: detMap } },
          updatedAt: { timestampValue: new Date().toISOString() },
        };

        const patchHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (req.headers.authorization) {
          patchHeaders.Authorization = req.headers.authorization;
        }

        try {
          const patchResp = await fetch(patchUrl, {
            method: 'PATCH',
            headers: patchHeaders,
            body: JSON.stringify({ fields: firestoreFields }),
            signal: AbortSignal.timeout(8000),
          });

          if (patchResp.ok) {
            verifiedInFirestore = true;
            console.log(`[CoverStudio] Firestore REST PATCH verified for track ${trackId}`);
          } else if (patchResp.status === 404 && trackData) {
            // Track document doesn't exist yet in cloud collection; create initial document
            const createUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
              projectId
            )}/databases/${encodeURIComponent(
              firestoreDatabaseId
            )}/documents/tracks?documentId=${encodeURIComponent(trackId)}&key=${encodeURIComponent(apiKey)}`;

            const fullFields: Record<string, Record<string, unknown>> = {
              id: { stringValue: trackId },
              title: { stringValue: String(trackData.title || 'Untitled Song').slice(0, 175) },
              artistName: { stringValue: String(trackData.artistName || 'Kamweflex Artist').slice(0, 135) },
              genre: { stringValue: String(trackData.genre || 'Afrobeats').slice(0, 75) },
              audioUrl: { stringValue: String(processedAudioUrl || trackData.audioUrl || '').slice(0, 1450) },
              processedAudioUrl: { stringValue: String(processedAudioUrl || '').slice(0, 1450) },
              coverUrl: { stringValue: String(processedCoverUrl || trackData.coverUrl || '').slice(0, 4800) },
              processedCoverUrl: { stringValue: String(processedCoverUrl || '').slice(0, 4800) },
              coverArtProcessed: { booleanValue: true },
              watermarkEnabled: { booleanValue: watermarkEnabled !== false },
              watermarkPosition: { stringValue: String(watermarkPosition || 'bottom_right') },
              watermarkSize: { doubleValue: Number(watermarkScale || 22) },
              watermarkOpacity: { doubleValue: Number(watermarkOpacity ?? 0.85) },
              processingStatus: { stringValue: String(processingStatus || 'ready_to_publish') },
              embeddedMetadataVerified: { booleanValue: embeddedMetadataVerified !== false },
              embeddedVerificationDetails: { mapValue: { fields: detMap } },
              uploaderId: { stringValue: String(trackData.uploaderId || 'kamweflex_editorial') },
              uploaderName: { stringValue: String(trackData.uploaderName || 'Kamweflex Editorial').slice(0, 130) },
              status: { stringValue: String(trackData.status || 'approved') },
              streams: { integerValue: String(trackData.streams || 0) },
              downloads: { integerValue: String(trackData.downloads || 0) },
              kmCoinsEarned: { doubleValue: Number(trackData.kmCoinsEarned || 0) },
              createdAt: { timestampValue: new Date().toISOString() },
              updatedAt: { timestampValue: new Date().toISOString() },
            };

            const createResp = await fetch(createUrl, {
              method: 'POST',
              headers: patchHeaders,
              body: JSON.stringify({ fields: fullFields }),
              signal: AbortSignal.timeout(8000),
            });
            if (createResp.ok) {
              verifiedInFirestore = true;
              console.log(`[CoverStudio] Created new cloud Firestore track record for ${trackId}`);
            }
          } else {
            const errBody = await patchResp.text().catch(() => '');
            firestoreError = `Status ${patchResp.status}: ${errBody.slice(0, 300)}`;
            console.warn(`[CoverStudio] Firestore REST update notice:`, firestoreError);
          }
        } catch (fetchErr: any) {
          firestoreError = fetchErr?.message || String(fetchErr);
          console.warn(`[CoverStudio] Firestore REST network notice:`, firestoreError);
        }
      }

      console.log(`[CoverStudio] Catalog synchronization finished for track: ${trackId} (Firestore verified: ${verifiedInFirestore})`);
      res.json({
        ok: true,
        synced: true,
        verifiedInFirestore,
        firestoreError,
        trackId,
        syncRecord,
      });
    } catch (err: any) {
      console.error('[CoverStudio] Catalog sync error:', err);
      res.status(500).json({ ok: false, error: err?.message || 'Catalog sync failed' });
    }
  });

  // 6. Verified Audio Download Route: streams audio file with embedded ID3 APIC front-cover
  app.get('/api/audio/:trackId/download', async (req, res) => {
    try {
      const trackId = String(req.params.trackId || '').trim();
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(trackId)) {
        res.status(400).json({ error: 'Invalid track identifier.' });
        return;
      }
      const trackDoc = await fetchFirestoreDocFields(appletFirebaseConfig, ['tracks', trackId]);
      if (trackDoc?.status === 'suspended') {
        res.status(403).json({ error: 'This release is suspended from downloading.' });
        return;
      }
      if (trackDoc?.isPremium) {
        const dlToken = String(req.query.dlToken || '').trim();
        const check = verifyDownloadAuthorizationToken(dlToken, trackId);
        if (!check.valid) {
          res.status(403).json({
            error: 'Premium track download requires completing at least 25% active playback and authorization.',
          });
          return;
        }
      }
      const requestedTitle = String(req.query.title || 'Song').replace(/[^a-zA-Z0-9 _()-]/g, '').trim() || 'Kamweflex_Master';
      const requestedArtist = String(req.query.artist || 'Kamweflex').replace(/[^a-zA-Z0-9 _()-]/g, '').trim();

      const processedAudioPath = path.join(uploadsDir, `processed_audio_${trackId}.mp3`);
      
      if (fs.existsSync(processedAudioPath)) {
        try {
          const cachedStat = fs.statSync(processedAudioPath);
          // Old builds could cache a tiny synthesized placeholder as if it were the
          // user's real song. Do not serve that stale placeholder as an MP3.
          if (cachedStat.isFile() && cachedStat.size >= 64 * 1024) {
            res.setHeader('Content-Type', 'audio/mpeg');
            res.setHeader('Content-Disposition', `attachment; filename="${requestedTitle} - ${requestedArtist} [Kamweflex.com].mp3"`);
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Content-Length', String(cachedStat.size));
            res.sendFile(processedAudioPath);
            return;
          }
          fs.unlinkSync(processedAudioPath);
        } catch {
          // Ignore an invalid cache and resolve the original uploaded audio below.
        }
      }

      // If not yet pre-processed, resolve audio and cover, embed on-the-fly and save
      // Prefer the URL supplied by the current track model, but recover from the
      // canonical Firestore track record when an older client omitted it.
      const audioUrl = String(
        req.query.audioUrl ||
          trackDoc?.processedAudioUrl ||
          trackDoc?.originalAudioUrl ||
          trackDoc?.audioUrl ||
          ''
      ).trim();
      const coverUrl = String(
        req.query.coverUrl ||
          trackDoc?.processedCoverUrl ||
          trackDoc?.originalCoverUrl ||
          trackDoc?.coverUrl ||
          ''
      ).trim();

      if (audioUrl && /^https?:\/\//i.test(audioUrl) && !isSafeExternalHttpUrl(audioUrl)) {
        res.status(400).json({ error: 'Invalid or unsafe audio URL.' });
        return;
      }
      if (coverUrl && /^https?:\/\//i.test(coverUrl) && !isSafeExternalHttpUrl(coverUrl)) {
        res.status(400).json({ error: 'Invalid or unsafe cover URL.' });
        return;
      }

      const audioBuf = await resolveAudioBufferForTrack(audioUrl, trackId);
      if (!audioBuf || audioBuf.length < 1024) {
        res.status(404).json({
          error: 'The original uploaded audio could not be located. No placeholder file was downloaded. Please run Repair Media for this track.',
          code: 'ORIGINAL_AUDIO_NOT_FOUND',
        });
        return;
      }

      let coverBuf = await resolveImageBuffer(coverUrl, ensureVaultMediaCached);
      if (!coverBuf) {
        const defaultLogoPrimary = resolveBundledFile('public', 'images', 'kamweflex-logo.png');
        const defaultLogoLegacy = resolveBundledFile(
          'public',
          'assets',
          'aistudio',
          'file_0000000058e481f48f393708ef9a53a2_936865d0.png'
        );
        const defaultLogo = fs.existsSync(defaultLogoPrimary) ? defaultLogoPrimary : defaultLogoLegacy;
        if (fs.existsSync(defaultLogo)) {
          coverBuf = fs.readFileSync(defaultLogo);
        }
      }

      if (coverBuf) {
        const watermarked = await applyWatermarkToCover(coverBuf, { enabled: true });
        const { taggedBuffer } = await embedID3CoverAndMetadata(audioBuf, watermarked, {
          title: requestedTitle,
          artist: requestedArtist,
          album: `${requestedTitle} - Kamweflex.com`,
          year: String(new Date().getFullYear()),
          comment: 'Kamweflex.com 320kbps Official Master',
        });
        try {
          fs.writeFileSync(processedAudioPath, taggedBuffer);
        } catch {
          // Non-fatal in serverless temp disk
        }
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Disposition', `attachment; filename="${requestedTitle} - ${requestedArtist} [Kamweflex.com].mp3"`);
        res.end(taggedBuffer);
        return;
      }

      // Fallback: send raw audio
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Disposition', `attachment; filename="${requestedTitle} - ${requestedArtist} [Kamweflex.com].mp3"`);
      res.end(audioBuf);
    } catch (err: any) {
      console.error('[CoverStudio] Download route error:', err);
      res.status(500).json({ error: 'Failed to process audio download.' });
    }
  });

  // Secret-free Gemini configuration status endpoint for deployment diagnostics
  app.get('/api/gemini/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const configured = Boolean((process.env.GEMINI_API_KEY || '').trim());
    res.json({
      configured,
      available: configured,
      provider: 'gemini',
      primaryModel: preferredKaraokeJsonModel,
      capabilities: ['ai-agent', 'voice-ask', 'tts', 'lyrics-sync'],
      timestamp: new Date().toISOString(),
    });
  });

  const readApkReleaseManifest = (): {
    versionName: string;
    versionCode: number;
    compiledVersionName: string;
    compiledVersionCode: number;
    binaryBuildPending: boolean;
    aiLocatorReleasePath: string | null;
    sizeBytes: number;
    sha256: string | null;
  } => {
    try {
      const manifestPath = path.join(process.cwd(), 'android', 'release', 'apk-manifest.json');
      if (fs.existsSync(manifestPath)) {
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const versionName = String(parsed?.versionName || '2.5.5');
        const versionCode = Number(parsed?.versionCode || 255);
        const aiLocatorRel = typeof parsed?.apkLocations?.aiLocatorRelease === 'string'
          ? parsed.apkLocations.aiLocatorRelease.trim()
          : '';
        return {
          versionName,
          versionCode,
          compiledVersionName: String(parsed?.binaryIntegrity?.compiledVersionName || versionName),
          compiledVersionCode: Number(parsed?.binaryIntegrity?.compiledVersionCode || versionCode),
          binaryBuildPending: Boolean(parsed?.binaryBuildPending),
          aiLocatorReleasePath: aiLocatorRel ? path.join(process.cwd(), aiLocatorRel) : null,
          sizeBytes: Number(parsed?.binaryIntegrity?.sizeBytes || 0),
          sha256: parsed?.binaryIntegrity?.sha256 ? String(parsed.binaryIntegrity.sha256) : null,
        };
      }
    } catch {
      // Fallback safely to compiled release metadata
    }
    return {
      versionName: '2.5.5',
      versionCode: 255,
      compiledVersionName: '2.5.5',
      compiledVersionCode: 255,
      binaryBuildPending: false,
      aiLocatorReleasePath: null,
      sizeBytes: 0,
      sha256: null,
    };
  };

  const OFFICIAL_GITHUB_RELEASE_APK_URL =
    'https://github.com/FARAUWA1/kamweflex.com/releases/latest/download/Kamweflex-Android.apk';

  const resolveLocalApkBinary = (): { filePath: string; sizeBytes: number; updatedAt: string; authoritative: boolean } | null => {
    const manifest = readApkReleaseManifest();
    const versionSignedApk = path.join(
      process.cwd(),
      'android',
      'release',
      `Kamweflex-v${manifest.versionName}-signed.apk`
    );
    const compiledSignedApk = path.join(
      process.cwd(),
      'android',
      'release',
      `Kamweflex-v${manifest.compiledVersionName}-signed.apk`
    );
    const uploadsApk = path.join(uploadsDir, 'kamweflex.apk');
    const candidates = [
      uploadsApk,
      ...(manifest.aiLocatorReleasePath ? [manifest.aiLocatorReleasePath] : []),
      versionSignedApk,
      compiledSignedApk,
      path.join(process.cwd(), 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'),
      path.join(process.cwd(), 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
      path.join(process.cwd(), 'public', 'kamweflex.apk'),
    ];
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate)) {
          const stat = fs.statSync(candidate);
          if (stat.isFile() && stat.size > 1024) {
            const isExplicitOverride =
              candidate === uploadsApk ||
              candidate.includes('app-release.apk') ||
              candidate.includes('app-debug.apk') ||
              candidate === versionSignedApk;
            // Skip stale local APK if manifest already points to a different compiled binary size (e.g. old 5.5MB v2.5.0 vs 93.8MB v2.5.6)
            if (
              !isExplicitOverride &&
              manifest.sizeBytes > 0 &&
              Math.abs(stat.size - manifest.sizeBytes) > 4096
            ) {
              continue;
            }
            return {
              filePath: candidate,
              sizeBytes: stat.size,
              updatedAt: stat.mtime.toISOString(),
              authoritative: true,
            };
          }
        }
      } catch {
        // Ignore unreadable candidate path
      }
    }
    return null;
  };

  const resolveExternalApkTargetUrl = (): string => {
    const rawExternal = String(process.env.ANDROID_APK_URL || '').trim();
    if (!isSafeExternalHttpUrl(rawExternal)) {
      return OFFICIAL_GITHUB_RELEASE_APK_URL;
    }
    try {
      const parsed = new URL(rawExternal);
      const appHost = (() => {
        try {
          return process.env.APP_URL ? new URL(process.env.APP_URL).hostname.toLowerCase() : '';
        } catch {
          return '';
        }
      })();
      const host = parsed.hostname.toLowerCase();
      const pathname = parsed.pathname.toLowerCase();
      const pointsToSelfRoute =
        pathname.endsWith('/kamweflex.apk') || pathname.endsWith('/api/android-apk/download');
      const isContainerHost =
        host === 'localhost' ||
        host === '127.0.0.1' ||
        (Boolean(appHost) && host === appHost) ||
        host.endsWith('.run.app');
      if (pointsToSelfRoute && isContainerHost) {
        return OFFICIAL_GITHUB_RELEASE_APK_URL;
      }
      return rawExternal;
    } catch {
      return OFFICIAL_GITHUB_RELEASE_APK_URL;
    }
  };

  app.get('/api/android-apk/info', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const localApk = resolveLocalApkBinary();
    const manifest = readApkReleaseManifest();
    const externalUrl = resolveExternalApkTargetUrl();
    const available = Boolean(localApk || externalUrl || serverless);
    const versionSignedName = `Kamweflex-v${manifest.versionName}-signed.apk`;
    const usesUploadedOverride = Boolean(
      localApk &&
        (localApk.filePath === path.join(uploadsDir, 'kamweflex.apk') ||
          localApk.filePath.includes(versionSignedName) ||
          localApk.filePath.includes('app-release.apk') ||
          localApk.filePath.includes('app-debug.apk'))
    );
    res.json({
      ok: true,
      available,
      source: localApk
        ? 'local_apk'
        : externalUrl === OFFICIAL_GITHUB_RELEASE_APK_URL
          ? 'github_release_proxy'
          : externalUrl
            ? 'external_url'
            : serverless
              ? 'static_cdn_apk'
              : 'source_pending_build',
      downloadPath: '/api/android-apk/download',
      apiDownloadPath: '/api/android-apk/download',
      externalUrl,
      fileName: 'Kamweflex-Android.apk',
      sizeBytes: localApk?.sizeBytes || manifest.sizeBytes || 0,
      updatedAt: localApk?.updatedAt || null,
      versionName: manifest.versionName,
      versionCode: manifest.versionCode,
      compiledVersionName: usesUploadedOverride ? manifest.versionName : manifest.compiledVersionName,
      compiledVersionCode: usesUploadedOverride ? manifest.versionCode : manifest.compiledVersionCode,
      binaryBuildPending: usesUploadedOverride ? false : manifest.binaryBuildPending,
      sha256: manifest.sha256,
      packageName: 'com.kamweflex.app',
    });
  });

  const handleAndroidApkDownload = async (req: express.Request, res: express.Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const localApk = resolveLocalApkBinary();
    if (localApk) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="Kamweflex-Android.apk"');
      res.setHeader('Content-Length', String(localApk.sizeBytes));
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.method === 'HEAD') {
        return res.status(200).end();
      }
      return res.sendFile(localApk.filePath);
    }
    const targetUrl = resolveExternalApkTargetUrl();
    if (serverless && targetUrl === OFFICIAL_GITHUB_RELEASE_APK_URL && req.path !== '/kamweflex.apk') {
      return res.redirect(302, targetUrl);
    }
    try {
      const upstream = await fetch(targetUrl, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        redirect: 'follow',
        headers: { 'user-agent': 'Kamweflex-Express/1.0' },
      });
      const upContentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const contentLen = upstream.headers.get('content-length');
      const parsedLen = Number(contentLen || 0);
      const isHtmlOrJson =
        upContentType.includes('text/html') || upContentType.includes('application/json');
      const isTooSmall = Number.isFinite(parsedLen) && parsedLen > 0 && parsedLen < 1024 * 1024;
      if (upstream.ok && !isHtmlOrJson && !isTooSmall) {
        res.setHeader('Content-Type', 'application/vnd.android.package-archive');
        res.setHeader('Content-Disposition', 'attachment; filename="Kamweflex-Android.apk"');
        if (contentLen) res.setHeader('Content-Length', contentLen);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (req.method === 'HEAD') {
          await upstream.body?.cancel().catch(() => undefined);
          return res.status(200).end();
        }
        if (upstream.body) {
          const nodeStream = Readable.fromWeb(upstream.body as any);
          nodeStream.on('error', () => {
            if (!res.headersSent) res.status(502).end();
            else res.destroy();
          });
          req.on('close', () => {
            if (!res.writableEnded) nodeStream.destroy();
          });
          return nodeStream.pipe(res);
        }
      } else {
        await upstream.body?.cancel().catch(() => undefined);
      }
    } catch {
      // Fall back to direct GitHub Release redirect if upstream proxy fails
    }
    return res.redirect(302, targetUrl);
  };

  app.get('/kamweflex.apk', handleAndroidApkDownload);
  app.get('/api/android-apk/download', handleAndroidApkDownload);

  app.post(
    '/api/admin/android-apk/upload',
    requireStorageAdmin,
    apkUpload.single('apk'),
    (req, res) => {
      if (serverless) {
        if (req.file?.path) {
          fs.unlink(req.file.path, () => undefined);
        }
        return res.status(400).json({
          ok: false,
          error: 'Direct disk APK upload is unavailable in serverless runtime. Upload APK to Firebase Storage or set the release URL in Admin Master Controls.',
        });
      }
      if (!req.file?.path) {
        return res.status(400).json({ ok: false, error: 'Missing .apk file in form-data field "apk".' });
      }
      const destPath = path.join(uploadsDir, 'kamweflex.apk');
      try {
        if (fs.existsSync(destPath)) {
          fs.unlinkSync(destPath);
        }
        fs.renameSync(req.file.path, destPath);
        const stat = fs.statSync(destPath);
        return res.json({
          ok: true,
          downloadPath: '/kamweflex.apk',
          apiDownloadPath: '/api/android-apk/download',
          sizeBytes: stat.size,
          fileName: 'Kamweflex-Android.apk',
        });
      } catch (err: any) {
        return res.status(500).json({
          ok: false,
          error: err?.message || 'Failed to save uploaded APK binary.',
        });
      }
    }
  );

  // Strictly Admin-Only Kamweflex Admin App (com.kamweflex.admin) Metadata, Download & Upload
  const readAdminApkReleaseManifest = (): {
    versionName: string;
    versionCode: number;
    sizeBytes: number;
    sha256: string | null;
    updatedAt: string | null;
  } => {
    try {
      const manifestPath = path.join(process.cwd(), 'android-admin', 'release', 'admin-apk-manifest.json');
      if (fs.existsSync(manifestPath)) {
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        return {
          versionName: String(parsed?.versionName || '1.0.0'),
          versionCode: Number(parsed?.versionCode || 100),
          sizeBytes: Number(parsed?.sizeBytes || 0),
          sha256: parsed?.sha256 ? String(parsed.sha256) : null,
          updatedAt: parsed?.updatedAt ? String(parsed.updatedAt) : null,
        };
      }
    } catch {
      // Fallback cleanly to default admin APK version
    }
    return {
      versionName: '1.0.0',
      versionCode: 100,
      sizeBytes: 0,
      sha256: null,
      updatedAt: null,
    };
  };

  const resolveLocalAdminApkBinary = (): {
    filePath: string;
    sizeBytes: number;
    updatedAt: string;
    source: string;
  } | null => {
    const candidates: Array<{ filePath: string; source: string }> = [
      { filePath: path.join(uploadsDir, 'kamweflex-admin.apk'), source: 'admin_uploaded_apk' },
      { filePath: path.join(process.cwd(), 'Kamweflex-Admin.apk'), source: 'repo_root_apk' },
      {
        filePath: path.join(process.cwd(), 'android-admin', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk'),
        source: 'local_gradle_release_apk',
      },
      {
        filePath: path.join(process.cwd(), 'android-admin', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
        source: 'local_gradle_debug_apk',
      },
    ];
    for (const candidate of candidates) {
      try {
        if (fs.existsSync(candidate.filePath)) {
          const stat = fs.statSync(candidate.filePath);
          if (stat.isFile() && stat.size > 1024) {
            return {
              filePath: candidate.filePath,
              sizeBytes: stat.size,
              updatedAt: stat.mtime.toISOString(),
              source: candidate.source,
            };
          }
        }
      } catch {
        // Ignore unreadable candidate path
      }
    }
    return null;
  };

  app.get('/api/admin/android-admin-apk/info', requireStorageAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const localAdminApk = resolveLocalAdminApkBinary();
    const manifest = readAdminApkReleaseManifest();
    const githubToken = String(process.env.GITHUB_TOKEN || '').trim();
    res.json({
      ok: true,
      available: Boolean(localAdminApk || githubToken),
      source: localAdminApk?.source || (githubToken ? 'private_github_proxy' : 'pending_github_build'),
      downloadPath: '/api/admin/android-admin-apk/download',
      fileName: 'Kamweflex-Admin.apk',
      packageName: 'com.kamweflex.admin',
      versionName: manifest.versionName,
      versionCode: manifest.versionCode,
      sizeBytes: localAdminApk?.sizeBytes || manifest.sizeBytes || 0,
      updatedAt: localAdminApk?.updatedAt || manifest.updatedAt || null,
      sha256: manifest.sha256,
      githubAccessConfigured: Boolean(githubToken),
    });
  });

  const handleAdminApkDownload = async (req: express.Request, res: express.Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const localAdminApk = resolveLocalAdminApkBinary();
    if (localAdminApk) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="Kamweflex-Admin.apk"');
      res.setHeader('Content-Length', String(localAdminApk.sizeBytes));
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.method === 'HEAD') {
        return res.status(200).end();
      }
      return res.sendFile(localAdminApk.filePath);
    }

    const githubToken = String(process.env.GITHUB_TOKEN || '').trim();
    if (githubToken) {
      const ghApiHeaders = {
        'user-agent': 'Kamweflex-Express/1.0',
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${githubToken}`,
        'x-github-api-version': '2022-11-28',
      };
      let releaseAssetUrl = '';
      try {
        const relRes = await fetch(
          'https://api.github.com/repos/FARAUWA1/kamweflex.com/releases/tags/kamweflex-admin-latest',
          { headers: ghApiHeaders }
        );
        if (relRes.ok) {
          const rel: any = await relRes.json();
          const assets = Array.isArray(rel?.assets) ? rel.assets : [];
          const asset =
            assets.find((a: any) => String(a?.name || '').toLowerCase() === 'kamweflex-admin.apk') ||
            assets.find((a: any) => String(a?.name || '').toLowerCase().endsWith('.apk'));
          if (asset?.id) {
            releaseAssetUrl = `https://api.github.com/repos/FARAUWA1/kamweflex.com/releases/assets/${asset.id}`;
          }
        }
      } catch {
        // Ignore release lookup error; still try repo contents path
      }
      const candidates = [
        {
          url: 'https://api.github.com/repos/FARAUWA1/kamweflex.com/contents/Kamweflex-Admin.apk?ref=main',
          accept: 'application/vnd.github.raw',
        },
        ...(releaseAssetUrl ? [{ url: releaseAssetUrl, accept: 'application/octet-stream' }] : []),
      ];
      for (const candidate of candidates) {
        try {
          const ghRes = await fetch(candidate.url, {
            headers: {
              ...ghApiHeaders,
              accept: candidate.accept,
            },
          });
          if (ghRes.ok) {
            const buf = Buffer.from(await ghRes.arrayBuffer());
            const validZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
            if (validZip) {
              res.setHeader('Content-Type', 'application/vnd.android.package-archive');
              res.setHeader('Content-Disposition', 'attachment; filename="Kamweflex-Admin.apk"');
              res.setHeader('Content-Length', String(buf.length));
              res.setHeader('X-Content-Type-Options', 'nosniff');
              if (req.method === 'HEAD') {
                return res.status(200).end();
              }
              return res.status(200).send(buf);
            }
          }
        } catch {
          // Try next candidate
        }
      }
    }

    return res.status(404).json({
      ok: false,
      code: 'ADMIN_APK_NOT_BUILT_YET',
      error:
        'Kamweflex-Admin.apk is not built on this server yet. Push to GitHub to run Build Kamweflex Admin Android APK, or upload the compiled APK in Master Controls.',
    });
  };

  app.get('/api/admin/android-admin-apk/download', requireStorageAdmin, handleAdminApkDownload);
  app.head('/api/admin/android-admin-apk/download', requireStorageAdmin, handleAdminApkDownload);

  app.post(
    '/api/admin/android-admin-apk/upload',
    requireStorageAdmin,
    apkUpload.single('apk'),
    (req, res) => {
      if (serverless) {
        if (req.file?.path) {
          fs.unlink(req.file.path, () => undefined);
        }
        return res.status(400).json({
          ok: false,
          error: 'Direct disk APK upload is unavailable in serverless runtime. Run Build Kamweflex Admin Android APK on GitHub.',
        });
      }
      if (!req.file?.path) {
        return res.status(400).json({ ok: false, error: 'Missing .apk file in form-data field "apk".' });
      }
      const destPath = path.join(uploadsDir, 'kamweflex-admin.apk');
      try {
        if (fs.existsSync(destPath)) {
          fs.unlinkSync(destPath);
        }
        fs.renameSync(req.file.path, destPath);
        const stat = fs.statSync(destPath);
        return res.json({
          ok: true,
          downloadPath: '/api/admin/android-admin-apk/download',
          sizeBytes: stat.size,
          fileName: 'Kamweflex-Admin.apk',
        });
      } catch (err: any) {
        return res.status(500).json({
          ok: false,
          error: err?.message || 'Failed to save uploaded Admin APK binary.',
        });
      }
    }
  );

  // Health & Ping Endpoint (used by Theme & Branding "Test Ping" button and WS capability check)
  app.get('/api/ping', (_req, res) => {
    res.json({
      ok: true,
      platform: 'kamweflex.com',
      wsSupported: Boolean(!serverless && wss),
      serverless,
      timestamp: new Date().toISOString(),
      presence: computePresenceSummary(),
    });
  });

  // JSON 404 fallback for unmatched API routes in all environments
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Global Express JSON error middleware (multer, malformed JSON, unexpected route exceptions)
  app.use(
    (
      err: any,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('[Server] Request error:', err?.message || err);
      if (res.headersSent) return;
      const status = typeof err?.status === 'number' ? err.status : 500;
      res.status(status).json({
        error: err?.message || 'Internal server error.',
      });
    }
  );

  // Mount Vite in dev or static dist in production when running full Node server (not serverless)
  if (!serverless && server) {
    if (process.env.NODE_ENV !== 'production') {
      if (options.attachDevVite) {
        await options.attachDevVite(app, server);
      }
    } else {
      const distPath = resolveBundledFile('dist');
      app.use(
        '/assets',
        express.static(path.join(distPath, 'assets'), {
          maxAge: '1y',
          immutable: true,
        })
      );
      app.use(
        express.static(distPath, {
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            } else if (/\.(png|webp|avif|jpg|jpeg|svg|ico)$/i.test(filePath)) {
              res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
            }
          },
        })
      );
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }

    const PORT = Number(process.env.PORT || 3000);
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`kamweflex.com full-stack server running on http://0.0.0.0:${PORT}`);
    });
  }

  return { app, server, wss };
}


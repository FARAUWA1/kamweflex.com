import nodeCrypto from 'crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import { Storage as GoogleCloudStorage } from '@google-cloud/storage';

const SUPER_ADMIN_EMAIL = 'davidfarauwa1@gmail.com';
const SECURE_TOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export type StorageControlRole = 'super_admin' | 'storage_manager' | 'read_only_admin';

export interface VerifiedStorageCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: StorageControlRole;
  rawToken: string;
}

export interface StorageControlConfig {
  projectId: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  apiKey: string;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCache | null = null;

function decodeBase64Url(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && now < certCache.expiresAtMs) {
    return certCache.certs;
  }
  const resp = await fetch(SECURE_TOKEN_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Unable to fetch Google public X.509 certificates (HTTP ${resp.status}).`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch?.[1] ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
  certCache = {
    certs,
    expiresAtMs: now + maxAgeSec * 1000,
  };
  return certs;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  rawToken: string;
}

export function isSafeExternalHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal' ||
      host === '::1' ||
      host.startsWith('fe80:') ||
      host.startsWith('fc00:') ||
      host.startsWith('fd') ||
      host.startsWith('::ffff:')
    ) {
      return false;
    }
    const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4Match) {
      const a = Number(ipv4Match[1]);
      const b = Number(ipv4Match[2]);
      if (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168) ||
        (a === 100 && b >= 64 && b <= 127) ||
        a >= 224
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export async function verifyFirebaseIdToken(
  idToken: string,
  expectedProjectId: string
): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
}> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    user_id?: string;
    email?: string;
    email_verified?: boolean;
    exp?: number;
    iat?: number;
    auth_time?: number;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase token signing algorithm.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec - 30) {
    throw new Error('Firebase ID token has expired. Please refresh your session.');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Invalid Firebase ID token issued-at timestamp.');
  }
  if (expectedProjectId && payload.aud !== expectedProjectId) {
    throw new Error('Firebase ID token audience does not match this project.');
  }
  if (
    expectedProjectId &&
    payload.iss !== `https://securetoken.google.com/${expectedProjectId}`
  ) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  const uid = String(payload.sub || payload.user_id || '').trim();
  if (!uid || uid.length > 128) {
    throw new Error('Firebase ID token missing valid user UID.');
  }

  const certs = await fetchGooglePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    certCache = null;
    const refreshedCerts = await fetchGooglePublicCerts();
    certPem = refreshedCerts[header.kid];
  }
  if (!certPem) {
    throw new Error('Signing certificate not found for Firebase ID token.');
  }

  const verifier = nodeCrypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureValid = verifier.verify(certPem, decodeBase64Url(signatureB64));
  if (!signatureValid) {
    throw new Error('Cryptographic signature verification failed for Firebase ID token.');
  }

  return {
    uid,
    email: String(payload.email || '').trim().toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
  };
}

async function fetchFirestoreDocWithToken(
  cfg: StorageControlConfig,
  collectionName: string,
  docId: string,
  idToken: string
): Promise<Record<string, unknown> | null> {
  if (!cfg.projectId || !docId) return null;
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/${encodeURIComponent(
    collectionName
  )}/${encodeURIComponent(docId)}`;

  try {
    const resp = await fetch(url, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      fields?: Record<string, { stringValue?: string; arrayValue?: { values?: Array<{ stringValue?: string }> } }>;
    };
    const fields = json.fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      if (typeof v?.stringValue === 'string') out[k] = v.stringValue;
      if (Array.isArray(v?.arrayValue?.values)) {
        out[k] = v.arrayValue.values
          .map((item) => item.stringValue)
          .filter((s): s is string => typeof s === 'string');
      }
    }
    return out;
  } catch {
    return null;
  }
}

export async function resolveCallerRole(
  cfg: StorageControlConfig,
  uid: string,
  email: string,
  emailVerified: boolean,
  idToken: string
): Promise<StorageControlRole | null> {
  if (emailVerified && email === SUPER_ADMIN_EMAIL.toLowerCase()) {
    return 'super_admin';
  }

  const rbacDoc = await fetchFirestoreDocWithToken(cfg, 'storageRbacRoles', uid, idToken);
  const rbacRole = String(rbacDoc?.storageRole || '');
  if (
    rbacRole === 'super_admin' ||
    rbacRole === 'storage_manager' ||
    rbacRole === 'read_only_admin'
  ) {
    // Only SUPER_ADMIN_EMAIL can actually hold super_admin authority
    if (rbacRole === 'super_admin') {
      return emailVerified && email === SUPER_ADMIN_EMAIL.toLowerCase()
        ? 'super_admin'
        : 'storage_manager';
    }
    return rbacRole;
  }

  const adminDoc = await fetchFirestoreDocWithToken(cfg, 'admins', uid, idToken);
  if (adminDoc) {
    const role = String(adminDoc.role || '');
    if (role === 'auditor') return 'read_only_admin';
    if (role === 'moderator' || role === 'super_admin') return 'storage_manager';
  }

  const userDoc = await fetchFirestoreDocWithToken(cfg, 'users', uid, idToken);
  if (userDoc && String(userDoc.status || '') === 'active') {
    const scopes = Array.isArray(userDoc.assignedAdminScopes)
      ? userDoc.assignedAdminScopes.map(String)
      : [];
    if (String(userDoc.role || '') === 'admin' || scopes.includes('search_delete_file')) {
      return 'storage_manager';
    }
  }

  return null;
}

export function sanitizeAndValidateBucketPath(rawPath: unknown): string | null {
  if (typeof rawPath !== 'string') return null;
  let clean = rawPath.trim();
  if (!clean) return null;

  if (clean.startsWith('gs://')) {
    const rest = clean.slice('gs://'.length);
    const slash = rest.indexOf('/');
    if (slash <= 0) return null;
    clean = rest.slice(slash + 1);
  }

  clean = clean.replace(/^\/+/, '');
  if (!clean || clean.length > 1024) return null;
  if (clean.includes('\0') || clean.includes('\\') || /[\x00-\x1F\x7F]/.test(clean)) {
    return null;
  }
  const segments = clean.split('/');
  if (segments.some((s) => !s || s === '.' || s === '..')) {
    return null;
  }
  return clean;
}

interface HttpProbeDetail {
  endpoint: string;
  ok: boolean;
  status: number | null;
  detail: string;
}

async function probeEndpoint(url: string, timeoutMs = 5000): Promise<HttpProbeDetail> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { method: 'GET', signal: controller.signal });
    clearTimeout(timer);
    // 200, 401, 403 mean the bucket exists in GCS / Firebase Storage infrastructure; 404 means bucket not provisioned yet.
    const exists = resp.status !== 404 && resp.status < 500;
    return {
      endpoint: url,
      ok: exists,
      status: resp.status,
      detail:
        resp.status === 404
          ? 'Bucket returned HTTP 404 (not provisioned in Firebase Console -> Storage -> Get Started yet).'
          : `HTTP ${resp.status} reachable.`,
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      endpoint: url,
      ok: false,
      status: null,
      detail: err instanceof Error ? err.message : 'Network error reaching endpoint.',
    };
  }
}

async function inspectBucketMetadataViaGcsSdk(bucketName: string): Promise<{
  available: boolean;
  unavailableReason?: string;
  metadata?: {
    name: string;
    location: string | null;
    storageClass: string | null;
    timeCreated: string | null;
    versioningEnabled: boolean | null;
    uniformBucketLevelAccess: boolean | null;
    publicAccessPrevention: string | null;
    corsConfigured: boolean;
    corsRules: unknown[];
    lifecycleRuleCount: number;
    lifecycleRules: unknown[];
  };
}> {
  if (!bucketName) {
    return {
      available: false,
      unavailableReason: 'No storageBucket configured.',
    };
  }
  try {
    const gcs = new GoogleCloudStorage();
    const [meta] = await gcs.bucket(bucketName).getMetadata();
    const iamCfg = (meta.iamConfiguration || {}) as {
      uniformBucketLevelAccess?: { enabled?: boolean };
      publicAccessPrevention?: string;
    };
    const versioning = meta.versioning as { enabled?: boolean } | undefined;
    const cors = Array.isArray(meta.cors) ? meta.cors : [];
    const lifecycleRules = Array.isArray((meta.lifecycle as { rule?: unknown[] } | undefined)?.rule)
      ? ((meta.lifecycle as { rule: unknown[] }).rule)
      : [];

    return {
      available: true,
      metadata: {
        name: String(meta.name || bucketName),
        location: meta.location ? String(meta.location) : null,
        storageClass: meta.storageClass ? String(meta.storageClass) : null,
        timeCreated: meta.timeCreated ? String(meta.timeCreated) : null,
        versioningEnabled:
          typeof versioning?.enabled === 'boolean' ? versioning.enabled : null,
        uniformBucketLevelAccess:
          typeof iamCfg.uniformBucketLevelAccess?.enabled === 'boolean'
            ? iamCfg.uniformBucketLevelAccess.enabled
            : null,
        publicAccessPrevention: iamCfg.publicAccessPrevention
          ? String(iamCfg.publicAccessPrevention)
          : null,
        corsConfigured: cors.length > 0,
        corsRules: cors,
        lifecycleRuleCount: lifecycleRules.length,
        lifecycleRules,
      },
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isNotFound = /does not exist|not found|404/i.test(rawMsg);
    const isNoCreds =
      /Could not load the default credentials|Permission .* denied|caller does not have permission|403|401/i.test(
        rawMsg
      );
    return {
      available: false,
      unavailableReason: isNotFound
        ? `Bucket "${bucketName}" returned 404 (not activated in Firebase Console -> Storage -> Get Started yet).`
        : isNoCreds
        ? 'Server runtime does not hold Google Cloud IAM Storage Admin credentials for this project (client Firebase SDK handles user-authenticated browser operations safely without storing service account keys in code).'
        : rawMsg,
    };
  }
}

export function createRequireStorageAdmin(cfg: StorageControlConfig) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const authHeader = String(req.headers.authorization || '');
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match?.[1]) {
      res.status(401).json({
        error: 'Authentication required. Include your Firebase ID token as a Bearer header.',
      });
      return;
    }

    try {
      const verified = await verifyFirebaseIdToken(match[1].trim(), cfg.projectId);
      const role = await resolveCallerRole(
        cfg,
        verified.uid,
        verified.email,
        verified.emailVerified,
        match[1].trim()
      );
      if (!role) {
        res.status(403).json({
          error:
            'Forbidden: only authorized KamweFlex administrators can access Control Center endpoints.',
        });
        return;
      }
      (req as Request & { storageCaller?: VerifiedStorageCaller }).storageCaller = {
        ...verified,
        role,
        rawToken: match[1].trim(),
      };
      next();
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid Firebase authentication token.',
      });
    }
  };
}

export function createRequireAuthenticatedUser(cfg: StorageControlConfig) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const authHeader = String(req.headers.authorization || '');
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match?.[1]) {
      res.status(401).json({
        error: 'Authentication required. Include your Firebase ID token as a Bearer header.',
      });
      return;
    }

    try {
      const token = match[1].trim();
      const verified = await verifyFirebaseIdToken(token, cfg.projectId);
      (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller = {
        ...verified,
        rawToken: token,
      };
      next();
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid Firebase authentication token.',
      });
    }
  };
}

export function registerStorageControlRoutes(
  app: Express,
  cfg: StorageControlConfig
): void {
  const requireStorageAdmin = createRequireStorageAdmin(cfg);

  app.get('/api/admin/storage/diagnostics', requireStorageAdmin, async (req, res) => {
    const caller = (req as Request & { storageCaller: VerifiedStorageCaller }).storageCaller;
    const primaryBucket = cfg.storageBucket;
    const legacyBucket = cfg.projectId ? `${cfg.projectId}.appspot.com` : '';

    const [firebaseEndpointProbe, gcsJsonProbe, legacyAppspotProbe, sdkMeta] = await Promise.all([
      primaryBucket
        ? probeEndpoint(
            `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(primaryBucket)}/o?maxResults=1`
          )
        : Promise.resolve({
            endpoint: '',
            ok: false,
            status: null,
            detail: 'No primary storageBucket configured.',
          }),
      primaryBucket
        ? probeEndpoint(
            `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(primaryBucket)}/o?maxResults=1`
          )
        : Promise.resolve({
            endpoint: '',
            ok: false,
            status: null,
            detail: 'No primary storageBucket configured.',
          }),
      legacyBucket && legacyBucket !== primaryBucket
        ? probeEndpoint(
            `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(legacyBucket)}/o?maxResults=1`
          )
        : Promise.resolve(null),
      inspectBucketMetadataViaGcsSdk(primaryBucket),
    ]);

    const bucketProvisioned = firebaseEndpointProbe.ok || gcsJsonProbe.ok || sdkMeta.available;
    const corsConfiguredExplicitly = sdkMeta.available ? sdkMeta.metadata?.corsConfigured : null;

    res.json({
      checkedAt: new Date().toISOString(),
      caller: {
        uid: caller.uid,
        email: caller.email,
        role: caller.role,
        soleSuperAdminEmail: SUPER_ADMIN_EMAIL,
      },
      config: {
        projectId: cfg.projectId,
        firestoreDatabaseId: cfg.firestoreDatabaseId,
        storageBucket: primaryBucket,
        legacyAppspotBucket: legacyBucket || null,
        bucketAlignedWithProject:
          Boolean(primaryBucket) && Boolean(cfg.projectId) && primaryBucket.includes(cfg.projectId),
      },
      probes: {
        firebaseStorageApi: firebaseEndpointProbe,
        gcsJsonApi: gcsJsonProbe,
        legacyAppspotBucket: legacyAppspotProbe,
      },
      bucketProvisioned,
      corsConfigured: corsConfiguredExplicitly,
      bucketMetadata: sdkMeta.metadata || null,
      bucketMetadataUnavailableReason: sdkMeta.unavailableReason || null,
      signedUrlCapability: {
        available: false,
        reason:
          'Server-side V4 Signed URL generation requires a service account signing key or IAM SignBlob permission on the server runtime. Firebase tokenized Download URLs remain available via authenticated client SDK calls.',
      },
    });
  });

  app.post('/api/admin/storage/health-check', requireStorageAdmin, async (req, res) => {
    const caller = (req as Request & { storageCaller: VerifiedStorageCaller }).storageCaller;
    const primaryBucket = cfg.storageBucket;

    const [firebaseProbe, gcsProbe, sdkMeta] = await Promise.all([
      probeEndpoint(
        `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(primaryBucket)}/o?maxResults=1`
      ),
      probeEndpoint(
        `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(primaryBucket)}/o?maxResults=1`
      ),
      inspectBucketMetadataViaGcsSdk(primaryBucket),
    ]);

    const checks = [
      {
        id: 'backend_connectivity',
        label: 'Backend Storage Control API & Auth Verification',
        status: 'pass' as const,
        summary: `Authenticated as ${caller.email || caller.uid} (${caller.role}).`,
      },
      {
        id: 'bucket_config_alignment',
        label: 'Project & Bucket Name Alignment',
        status:
          primaryBucket && cfg.projectId && primaryBucket.startsWith(cfg.projectId)
            ? ('pass' as const)
            : ('fail' as const),
        summary: `Project "${cfg.projectId}" -> Primary bucket "${primaryBucket}".`,
      },
      {
        id: 'bucket_existence',
        label: 'Google Cloud Storage Bucket Initialization',
        status: firebaseProbe.ok || gcsProbe.ok ? ('pass' as const) : ('fail' as const),
        summary:
          firebaseProbe.ok || gcsProbe.ok
            ? `Bucket "${primaryBucket}" is active and reachable.`
            : firebaseProbe.detail,
      },
      {
        id: 'server_iam_config',
        label: 'Bucket Metadata, Versioning & CORS Inspection',
        status: sdkMeta.available ? ('pass' as const) : ('unavailable' as const),
        summary: sdkMeta.available
          ? `Location: ${sdkMeta.metadata?.location || 'Unknown'}, Class: ${
              sdkMeta.metadata?.storageClass || 'Standard'
            }, Versioning: ${
              sdkMeta.metadata?.versioningEnabled === null
                ? 'Unavailable'
                : sdkMeta.metadata?.versioningEnabled
                ? 'Enabled'
                : 'Disabled'
            }.`
          : sdkMeta.unavailableReason || 'Unavailable from sandbox server credentials.',
      },
    ];

    res.json({
      checkedAt: new Date().toISOString(),
      bucketProvisioned: firebaseProbe.ok || gcsProbe.ok,
      checks,
      bucketMetadata: sdkMeta.metadata || null,
    });
  });

  app.post('/api/admin/storage/signed-url', requireStorageAdmin, async (req, res) => {
    const cleanPath = sanitizeAndValidateBucketPath(req.body?.objectPath);
    if (!cleanPath) {
      res.status(400).json({
        error: 'Invalid or unsafe object path supplied.',
      });
      return;
    }

    const expiresMinutesRaw = Number(req.body?.expiresMinutes || 15);
    const expiresMinutes = Math.min(10080, Math.max(1, Math.round(expiresMinutesRaw)));
    const expiresAtMs = Date.now() + expiresMinutes * 60_000;

    try {
      const gcs = new GoogleCloudStorage();
      const file = gcs.bucket(cfg.storageBucket).file(cleanPath);
      const [exists] = await file.exists();
      if (!exists) {
        res.status(404).json({
          signedUrlSupported: false,
          error: `Object "${cleanPath}" does not exist in bucket "${cfg.storageBucket}".`,
        });
        return;
      }
      const [signedUrl] = await file.getSignedUrl({
        version: 'v4',
        action: 'read',
        expires: expiresAtMs,
      });
      res.json({
        signedUrlSupported: true,
        objectPath: cleanPath,
        signedUrl,
        expiresAtIso: new Date(expiresAtMs).toISOString(),
      });
    } catch (err) {
      res.json({
        signedUrlSupported: false,
        objectPath: cleanPath,
        reason:
          'Server-side GCS V4 Signed URLs require a Google Cloud service account key or IAM Service Account Token Creator permissions in the hosting runtime. Use the Firebase Storage tokenized Download URL from the Bucket File Manager instead.',
        technicalDetail: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

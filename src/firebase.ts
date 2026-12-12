import { initializeApp, onLog } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  initializeAuth,
  signOut,
} from 'firebase/auth';
import {
  Bytes,
  Firestore,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  memoryLruGarbageCollector,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  setDoc,
  setLogLevel as setFirestoreLogLevel,
  updateDoc,
} from 'firebase/firestore';
import {
  deleteObject,
  getBytes,
  getDownloadURL,
  getMetadata,
  getStorage,
  listAll,
  ref,
  updateMetadata,
  uploadBytes,
  uploadBytesResumable,
} from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';
import { OperationType } from './types';
import {
  clearFirestoreQuotaCooldown,
  dedupeInFlight,
  isFirestoreQuotaCooldownActive,
  isQuotaExceededError,
  trackFirestoreRead,
  tripFirestoreQuotaCooldown,
} from './utils/firestoreDiagnostics';
import {
  UploadError,
  UploadFileOptions,
  UploadFileResult,
  UploadFolder,
  UploadProgressDetail,
  UploadStage,
  MAX_VAULT_UPLOAD_BYTES,
  TransferSpeedTracker,
  buildDeterministicUploadId,
  formatBytes,
  inferMediaMimeType,
  mapFolderToCloudStorageDirectory,
  validateUploadFile,
} from './utils/uploadHelpers';
import { isFirebaseHostingRuntime, resolveApiUrl } from './utils/apiUrl';

export type { UploadErrorCode, UploadFileOptions, UploadFileResult, UploadFolder, UploadProgressDetail, UploadStage } from './utils/uploadHelpers';
export {
  UploadError,
  formatBytes,
  formatUploadSpeed,
  formatEta,
  getFileSignature,
  buildDeterministicUploadId,
  mapFolderToCloudStorageDirectory,
} from './utils/uploadHelpers';

export const app = initializeApp(firebaseConfig);

function createResilientAuth(): Auth {
  try {
    return initializeAuth(app, {
      persistence: browserLocalPersistence,
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export function isAndroidWebViewRuntime(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const hasNativeBridge =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { KamweflexNative?: { postMessage?: unknown } }).KamweflexNative?.postMessage);
  // Android System WebView normally includes "; wv)" in its user agent.
  // Keep this scoped to the native wrapper; Chrome and desktop browsers retain
  // their existing persistent IndexedDB cache configuration.
  return hasNativeBridge || (/Android/i.test(ua) && ua.includes('KamweFlexAndroidWebView/1'));
}

function createResilientFirestore(): Firestore {
  if (typeof window !== 'undefined') {
    if (isAndroidWebViewRuntime()) {
      // WebView-safe mode: avoid IndexedDB multi-tab persistence, which can fail
      // or remain unavailable in embedded Android browser contexts. Force HTTP
      // long-polling for a more reliable Firestore transport inside WebView.
      try {
        return initializeFirestore(
          app,
          {
            experimentalForceLongPolling: true,
            localCache: memoryLocalCache({
              garbageCollector: memoryLruGarbageCollector(),
            }),
            ignoreUndefinedProperties: true,
          },
          firebaseConfig.firestoreDatabaseId
        );
      } catch {
        return getFirestore(app, firebaseConfig.firestoreDatabaseId);
      }
    }

    try {
      return initializeFirestore(
        app,
        {
          // Multi-tab IndexedDB persistence reduces repeat Firestore reads dramatically across
          // page reloads and tabs while safely sharing cached snapshots across active listeners.
          experimentalAutoDetectLongPolling: true,
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
          ignoreUndefinedProperties: true,
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      try {
        return initializeFirestore(
          app,
          {
            experimentalAutoDetectLongPolling: true,
            localCache: memoryLocalCache({
              garbageCollector: memoryLruGarbageCollector(),
            }),
            ignoreUndefinedProperties: true,
          },
          firebaseConfig.firestoreDatabaseId
        );
      } catch {
        return getFirestore(app, firebaseConfig.firestoreDatabaseId);
      }
    }
  }
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const auth = createResilientAuth();
export const db = createResilientFirestore();
export const storage = getStorage(
  app,
  firebaseConfig.storageBucket ? `gs://${firebaseConfig.storageBucket}` : undefined
);
storage.maxUploadRetryTime = 120_000;
storage.maxOperationRetryTime = 120_000;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_DB_ID = firebaseConfig.firestoreDatabaseId;
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_STORAGE_BUCKET = firebaseConfig.storageBucket;
export const SUPER_ADMIN_EMAIL = 'davidfarauwa1@gmail.com';
export const BRAND_LOGO_URL = '/images/kamweflex-logo.png';
export const OFFICIAL_WATERMARK_URL = '/assets/aistudio/kamweflex_logo_transparent_under200kb_3ba1cb22.webp';
export const DEFAULT_COVER_URL = '/covers/default-cover.svg';
export const DEFAULT_AVATAR_URL = '/artists/default-avatar.svg';
export const DEFAULT_VIDEO_POSTER_URL = '/videos/default-poster.svg';

export interface AuthTokenHealthStatus {
  ready: boolean;
  tokenServiceDisabled: boolean;
}

export function isTokenServiceDisabledError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string })?.code || '';
  return (
    msg.includes('token-service-api') ||
    msg.includes('securetoken.googleapis.com') ||
    code.includes('token-service-api')
  );
}

export function isUnrecoverableAuthTokenError(err: unknown): boolean {
  if (isTokenServiceDisabledError(err)) return true;
  const code = (err as { code?: string })?.code || '';
  return (
    code === 'auth/user-token-expired' ||
    code === 'auth/invalid-user-token' ||
    code === 'auth/user-disabled' ||
    code === 'auth/user-not-found'
  );
}

/**
 * Ensures NO server/provider terms ("Firebase", "Google", "Firestore", "Cloud Storage", "WebSocket")
 * ever appear in user-facing popups, toasts, banners, or notifications — always branded as Kamweflex.
 */
export function sanitizeKamweflexText(raw: string): string {
  if (!raw) return '';
  let text = raw;
  // Convert raw SDK auth error strings into clean Kamweflex notices
  if (/auth\/invalid-credential|auth\/wrong-password|auth\/invalid-login-credentials/i.test(text)) {
    return 'Kamweflex Account Notice: Incorrect email or password. Use "Forgot Password?" to reset your password.';
  }
  if (/auth\/user-not-found/i.test(text)) {
    return 'Kamweflex Account Notice: No account was found with that email address.';
  }
  if (/auth\/email-already-in-use/i.test(text)) {
    return 'Kamweflex Account Notice: This email is already registered on Kamweflex. Please Sign In or reset your password.';
  }
  if (/auth\/weak-password/i.test(text)) {
    return 'Kamweflex Account Notice: Password must be at least 6 characters long.';
  }
  if (/auth\/requires-recent-login/i.test(text)) {
    return 'Kamweflex Security Notice: For your protection, please sign out and sign back in (or use Send Reset Link) to change your password.';
  }
  if (/auth\/popup-closed-by-user|auth\/cancelled-popup-request/i.test(text)) {
    return 'Kamweflex fast sign-in window was closed before completing.';
  }
  if (/auth\/too-many-requests/i.test(text)) {
    return 'Kamweflex Security Notice: Too many attempts. Please wait a moment or reset your password.';
  }
  if (/auth\/network-request-failed/i.test(text)) {
    return 'Kamweflex Network Notice: Please check your internet connection and try again.';
  }

  text = text
    .replace(/Firebase:\s*Error\s*\(([^)]+)\)\.?/gi, 'Kamweflex Notice ($1).')
    .replace(/Firebase\s+Cloud\s+Storage/gi, 'Kamweflex Media Server')
    .replace(/Firebase\s+Storage/gi, 'Kamweflex Media Server')
    .replace(/Cloud\s+Firestore/gi, 'Kamweflex')
    .replace(/\bFirestore\b/gi, 'Kamweflex')
    .replace(/\bFirebase\b/gi, 'Kamweflex')
    .replace(/Google\s+Sign-In/gi, 'Kamweflex Fast Sign-In')
    .replace(/\bGoogle\b/gi, 'Kamweflex')
    .replace(/\bWebSocket\b/gi, 'Kamweflex Live');

  return text;
}

let authHealthPromise: Promise<AuthTokenHealthStatus> | null = null;
let connectionTestPromise: Promise<boolean> | null = null;

function withBoundedTimeout<T>(promise: Promise<T>, timeoutMs: number, fallbackValue: T): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallbackValue);
      }
    }, timeoutMs);

    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      })
      .catch((err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
  });
}

function withRejectingTimeout<T>(promise: Promise<T>, timeoutMs: number, timeoutMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(timeoutMessage));
      }
    }, timeoutMs);

    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      })
      .catch((err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
  });
}

// Forward genuine @firebase/firestore errors to console.error while logging transient
// 10s offline pauses as warnings. Never call enableNetwork(db) without a prior disableNetwork(db),
// as Firestore's internal BrowserConnectivityMonitor already manages stream restarts safely on its AsyncQueue.
if (typeof window !== 'undefined') {
  try {
    setFirestoreLogLevel('silent');
    onLog(
      (entry) => {
        if (entry.type !== '@firebase/firestore') return;
        if (
          entry.message.includes('Could not reach Cloud Firestore backend') ||
          entry.message.includes('client will operate in offline mode')
        ) {
          console.warn(
            `[${new Date().toISOString()}]  ${entry.type}: Transient connectivity pause — operating with local cache until network responds.`
          );
          return;
        }
        console.error(`[${new Date().toISOString()}]  ${entry.type}:`, ...entry.args);
      },
      { level: 'error' }
    );
  } catch {
    // Keep default logger if custom log routing is unavailable
  }
}

/**
 * Ensures Firebase Auth has finished restoring state and verifies any cached user token
 * BEFORE Firestore opens its first network stream. If a cached >1h token is expired and
 * cannot be refreshed (e.g. Token Service API disabled in GCP), cleanly signs out the stale
 * session so Firestore never fails with "Fetching auth token failed" or drops offline.
 * Valid (<1h or refreshable) sessions are preserved untouched.
 */
export function ensureAuthReadyForFirestore(
  forceRecheck = false
): Promise<AuthTokenHealthStatus> {
  if (authHealthPromise && !forceRecheck) {
    return authHealthPromise;
  }

  authHealthPromise = (async (): Promise<AuthTokenHealthStatus> => {
    try {
      await withBoundedTimeout(auth.authStateReady(), 4000, undefined);
      const user = auth.currentUser;
      if (!user) {
        return { ready: true, tokenServiceDisabled: false };
      }

      try {
        await withBoundedTimeout(user.getIdToken(false), 4500, '');
        return { ready: true, tokenServiceDisabled: false };
      } catch (tokenErr) {
        if (isUnrecoverableAuthTokenError(tokenErr)) {
          const disabled = isTokenServiceDisabledError(tokenErr);
          try {
            await signOut(auth);
          } catch {
            // Ignore signOut cleanup error
          }
          return { ready: true, tokenServiceDisabled: disabled };
        }
        return { ready: true, tokenServiceDisabled: false };
      }
    } catch {
      return { ready: true, tokenServiceDisabled: false };
    }
  })();

  return authHealthPromise;
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: boolean | string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isTransientTargetCollisionError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.includes('Target ID already exists');
}

export function logFirestoreListenerWarning(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  if (isQuotaExceededError(error)) {
    tripFirestoreQuotaCooldown(path || operationType, errInfo.error);
    console.warn('Firestore Quota Notice (using cached data until cooldown expires): ', JSON.stringify(errInfo));
    return errInfo;
  }
  if (
    isTransientTargetCollisionError(error) ||
    errInfo.error.includes('the client is offline') ||
    errInfo.error.includes('unavailable')
  ) {
    console.warn('Firestore Stream Notice (offline fallback active): ', JSON.stringify(errInfo));
    return errInfo;
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

function hasValidFirebaseStaticConfig(): boolean {
  return Boolean(
    firebaseConfig.projectId &&
      firebaseConfig.projectId !== 'remixed-project-id' &&
      firebaseConfig.apiKey &&
      firebaseConfig.firestoreDatabaseId
  );
}

async function diagnoseFirestoreRestConfigHealth(): Promise<'healthy' | 'misconfigured' | 'network_unreachable'> {
  if (!hasValidFirebaseStaticConfig() || typeof fetch !== 'function') {
    return hasValidFirebaseStaticConfig() ? 'network_unreachable' : 'misconfigured';
  }
  const dbSegment = encodeURIComponent(FIREBASE_DB_ID || '(default)');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${dbSegment}/documents/settings/global-settings?key=${encodeURIComponent(
    firebaseConfig.apiKey
  )}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const resp = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (resp.status === 400) {
        return 'misconfigured';
      }
      if (resp.status === 404) {
        const bodyText = await resp.text().catch(() => '');
        // Document not found inside an existing database is healthy; database itself missing is misconfigured
        if (/database\s+.*\s+does\s+not\s+exist/i.test(bodyText)) {
          return 'misconfigured';
        }
        return 'healthy';
      }
      if (resp.status === 429) {
        tripFirestoreQuotaCooldown('rest-health-check', 'HTTP 429');
        return 'healthy';
      }
      return 'healthy';
    } catch {
      clearTimeout(timer);
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  return 'network_unreachable';
}

type FirestoreRestValue = {
  nullValue?: null;
  booleanValue?: boolean;
  integerValue?: string | number;
  doubleValue?: number;
  timestampValue?: string;
  stringValue?: string;
  bytesValue?: string;
  referenceValue?: string;
  geoPointValue?: { latitude?: number; longitude?: number };
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
};

function decodeFirestoreRestValue(val: FirestoreRestValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) {
    const n = Number(val.integerValue);
    return Number.isFinite(n) ? n : 0;
  }
  if ('doubleValue' in val) {
    const n = Number(val.doubleValue);
    return Number.isFinite(n) ? n : 0;
  }
  if ('stringValue' in val) return String(val.stringValue ?? '');
  if ('timestampValue' in val) return String(val.timestampValue ?? '');
  if ('referenceValue' in val) return String(val.referenceValue ?? '');
  if ('bytesValue' in val) return String(val.bytesValue ?? '');
  if ('geoPointValue' in val) return val.geoPointValue ?? null;
  if ('arrayValue' in val) {
    const rawArr = val.arrayValue?.values;
    if (!Array.isArray(rawArr)) return [];
    return rawArr.map((item) => decodeFirestoreRestValue(item));
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields;
    if (!fields || typeof fields !== 'object') return {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreRestValue(v);
    }
    return out;
  }
  return undefined;
}

export type FirestoreRestDocResult<T> =
  | { status: 'found'; data: T }
  | { status: 'not_found' }
  | { status: 'auth_error'; message: string }
  | { status: 'quota_error'; message: string }
  | { status: 'network_error'; message: string };

/**
 * Direct authenticated HTTPS GET fallback against Firestore REST API.
 * Used when the Firestore SDK's WebChannel / long-polling stream stalls or times out on
 * slow/congested mobile networks (where `getDocFromServer` throws "client is offline").
 * Respects the exact same Firebase Auth JWT and Firestore Security Rules.
 */
export async function fetchFirestoreDocumentViaRest<T = Record<string, unknown>>(
  pathSegments: string[],
  user?: { getIdToken: (forceRefresh?: boolean) => Promise<string> } | null,
  timeoutMs = 12_000
): Promise<FirestoreRestDocResult<T>> {
  if (!hasValidFirebaseStaticConfig() || typeof fetch !== 'function') {
    return { status: 'network_error', message: 'Firebase configuration or fetch unavailable.' };
  }

  if (isFirestoreQuotaCooldownActive()) {
    return {
      status: 'quota_error',
      message: 'Cloud service temporarily cooling down after quota limit (HTTP 429).',
    };
  }

  const docPathKey = pathSegments.join('/');
  return dedupeInFlight(`rest:${docPathKey}`, async () => {
    let idToken = '';
    if (user) {
      try {
        idToken = await withBoundedTimeout(user.getIdToken(false), 4500, '');
      } catch (err) {
        if (isUnrecoverableAuthTokenError(err)) {
          return {
            status: 'auth_error',
            message: err instanceof Error ? err.message : 'Authentication session expired.',
          };
        }
      }
    }

    const dbSegment = encodeURIComponent(FIREBASE_DB_ID || '(default)');
    const docPath = pathSegments.map((seg) => encodeURIComponent(seg)).join('/');
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${dbSegment}/documents/${docPath}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = {};
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
      trackFirestoreRead(`rest:${docPathKey}`, 1);
      const resp = await fetch(url, {
        method: 'GET',
        headers,
        cache: 'no-store',
        signal: controller.signal,
      });
      globalThis.clearTimeout(timer);

      if (resp.status === 404) {
        const bodyText = await resp.text().catch(() => '');
        if (/database\s+.*\s+does\s+not\s+exist/i.test(bodyText)) {
          return { status: 'network_error', message: 'Firestore database configuration mismatch.' };
        }
        return { status: 'not_found' };
      }

      if (resp.status === 429) {
        tripFirestoreQuotaCooldown(`rest:${docPathKey}`, 'HTTP 429');
        return {
          status: 'quota_error',
          message: 'Quota limit exceeded (HTTP 429). Using local cached data temporarily.',
        };
      }

      if (resp.status === 401 || resp.status === 403) {
        const errText = await resp.text().catch(() => `HTTP ${resp.status}`);
        return { status: 'auth_error', message: errText };
      }

      if (!resp.ok) {
        return { status: 'network_error', message: `HTTP ${resp.status}` };
      }

      const json = (await resp.json().catch(() => null)) as {
        fields?: Record<string, FirestoreRestValue>;
      } | null;

      if (!json || !json.fields || typeof json.fields !== 'object') {
        return { status: 'network_error', message: 'Invalid document payload from server.' };
      }

      const decoded: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(json.fields)) {
        decoded[k] = decodeFirestoreRestValue(v);
      }

      return { status: 'found', data: decoded as T };
    } catch (err) {
      globalThis.clearTimeout(timer);
      return {
        status: 'network_error',
        message: err instanceof Error ? err.message : 'Network timeout contacting server.',
      };
    }
  });
}

let lastHealthyProbeAtMs = 0;

export function testFirestoreConnection(forceRecheck = false): Promise<boolean> {
  if (!forceRecheck && lastHealthyProbeAtMs > 0 && Date.now() - lastHealthyProbeAtMs < 60_000) {
    return Promise.resolve(true);
  }
  if (!forceRecheck && isFirestoreQuotaCooldownActive()) {
    return Promise.resolve(true);
  }
  if (connectionTestPromise && !forceRecheck) {
    return connectionTestPromise;
  }

  const runProbe = async (): Promise<boolean> => {
    if (!hasValidFirebaseStaticConfig()) {
      console.error('Please check your Firebase configuration.');
      return false;
    }

    if (forceRecheck) {
      clearFirestoreQuotaCooldown();
    } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return false;
    }

    await ensureAuthReadyForFirestore(forceRecheck);

    try {
      trackFirestoreRead('probe:global-settings', 1);
      await withRejectingTimeout(
        getDocFromServer(doc(db, 'settings', 'global-settings')),
        5500,
        'the client is offline (server probe timeout)'
      );
      lastHealthyProbeAtMs = Date.now();
      return true;
    } catch (firstError) {
      if (isQuotaExceededError(firstError)) {
        tripFirestoreQuotaCooldown('probe:global-settings', String(firstError));
        return true;
      }

      const firstMsg = firstError instanceof Error ? firstError.message : String(firstError);
      if (isTokenServiceDisabledError(firstError) || firstMsg.includes('Fetching auth token failed')) {
        try {
          await signOut(auth);
        } catch {
          // Ignore cleanup error
        }
        return false;
      }

      const isOfflineOrUnavailable =
        firstMsg.includes('the client is offline') ||
        firstMsg.includes('unavailable') ||
        firstMsg.includes('timeout') ||
        (firstError as { code?: string })?.code === 'unavailable';

      if (!isOfflineOrUnavailable) {
        lastHealthyProbeAtMs = Date.now();
        return true;
      }

      const quickRestHealth = await diagnoseFirestoreRestConfigHealth();
      if (quickRestHealth === 'healthy') {
        lastHealthyProbeAtMs = Date.now();
        return true;
      }
      if (quickRestHealth === 'misconfigured') {
        console.error('Please check your Firebase configuration.');
        return false;
      }
      return false;
    }
  };

  const activePromise = runProbe().finally(() => {
    if (connectionTestPromise === activePromise) {
      connectionTestPromise = null;
    }
  });
  connectionTestPromise = activePromise;
  return activePromise;
}

const VAULT_STANDARD_CHUNK_SIZE_BYTES = 450_000; // 450 KB raw binary (~600 KB base64 wire payload)
const VAULT_LARGE_CHUNK_SIZE_BYTES = 590_000; // 590 KB raw binary (~786 KB base64, safely under 800 KB rule & 1 MiB REST limit)

let cachedServerMediaEndpointStatus: {
  active: boolean;
  serverless: boolean;
  checkedAtMs: number;
} | null = null;
const resolvedMediaBlobUrlCache = new Map<string, string>();

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const SLICE = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += SLICE) {
    const chunk = bytes.subarray(i, Math.min(bytes.length, i + SLICE));
    parts.push(String.fromCharCode.apply(null, Array.from(chunk)));
  }
  return btoa(parts.join(''));
}

function throwIfUploadCanceled(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new UploadError(
      'UPLOAD_CANCELED',
      'Upload canceled by user.',
      'canceled',
      true
    );
  }
}

async function sleepWithAbortMs(ms: number, signal?: AbortSignal): Promise<void> {
  throwIfUploadCanceled(signal);
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new UploadError('UPLOAD_CANCELED', 'Upload canceled by user.', 'canceled', true));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function getFreshAuthTokenForUpload(forceRefresh = false): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new UploadError(
      'AUTH_REQUIRED',
      'Please sign in to your Kamweflex account before uploading media files.',
      'validating',
      false
    );
  }
  try {
    const token = await withRejectingTimeout(
      user.getIdToken(forceRefresh),
      6500,
      'Authentication token refresh timed out.'
    );
    if (!token) {
      throw new UploadError(
        'AUTH_EXPIRED',
        'Your Kamweflex session token could not be verified. Please sign in again.',
        'validating',
        false
      );
    }
    return token;
  } catch (err) {
    if (err instanceof UploadError) throw err;
    if (isUnrecoverableAuthTokenError(err)) {
      throw new UploadError(
        'AUTH_EXPIRED',
        'Your Kamweflex session expired. Please sign in again and retry your upload.',
        'validating',
        false
      );
    }
    if (!forceRefresh) {
      return getFreshAuthTokenForUpload(true);
    }
    throw new UploadError(
      'AUTH_EXPIRED',
      'Unable to verify your active Kamweflex session. Please check your connection and sign in again.',
      'validating',
      true
    );
  }
}

/**
 * Commits a Firestore document directly over authenticated HTTPS REST (`:commit`),
 * supporting server timestamps (`REQUEST_TIME`), binary `bytesValue`, and `updateMask`.
 * Eliminates SDK WebChannel indefinite hangs on slow or congested mobile connections.
 */
async function commitFirestoreDocumentViaRest(options: {
  pathSegments: string[];
  fields: Record<string, FirestoreRestValue>;
  serverTimestampFields?: string[];
  updateMaskFields?: string[];
  timeoutMs?: number;
  signal?: AbortSignal;
}): Promise<void> {
  const {
    pathSegments,
    fields,
    serverTimestampFields = [],
    updateMaskFields,
    timeoutMs = 15_000,
    signal,
  } = options;

  throwIfUploadCanceled(signal);
  const idToken = await getFreshAuthTokenForUpload(false);

  const dbSegment = encodeURIComponent(FIREBASE_DB_ID || '(default)');
  const docName = `projects/${FIREBASE_PROJECT_ID}/databases/${FIREBASE_DB_ID || '(default)'}/documents/${pathSegments.join('/')}`;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${dbSegment}/documents:commit?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

  const writeOp: Record<string, unknown> = {
    update: {
      name: docName,
      fields,
    },
  };
  if (updateMaskFields && updateMaskFields.length > 0) {
    writeOp.updateMask = { fieldPaths: updateMaskFields };
  }
  if (serverTimestampFields.length > 0) {
    writeOp.updateTransforms = serverTimestampFields.map((fieldPath) => ({
      fieldPath,
      setToServerValue: 'REQUEST_TIME',
    }));
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(new Error('REST commit timed out')), timeoutMs);
  const onParentAbort = () => controller.abort(new Error('Upload canceled'));
  signal?.addEventListener('abort', onParentAbort, { once: true });

  try {
    const resp = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ writes: [writeOp] }),
      signal: controller.signal,
    });

    if (resp.status === 401 || resp.status === 403) {
      const detail = await resp.text().catch(() => `HTTP ${resp.status}`);
      throw new UploadError(
        'STORAGE_UNAUTHORIZED',
        `Permission denied writing cloud media (${resp.status}): ${detail.slice(0, 140)}`,
        'uploading',
        false
      );
    }
    if (resp.status === 429) {
      tripFirestoreQuotaCooldown(`rest-commit:${pathSegments.join('/')}`, 'HTTP 429');
      throw new UploadError(
        'STORAGE_QUOTA',
        'Kamweflex cloud write quota is temporarily throttled (HTTP 429). Wait a few seconds and click Retry.',
        'uploading',
        true
      );
    }
    if (!resp.ok) {
      const errText = await resp.text().catch(() => `HTTP ${resp.status}`);
      throw new UploadError(
        'VAULT_TIMEOUT',
        `Cloud chunk upload returned HTTP ${resp.status}: ${errText.slice(0, 140)}`,
        'uploading',
        true
      );
    }
  } catch (err) {
    if (signal?.aborted) {
      throw new UploadError('UPLOAD_CANCELED', 'Upload canceled by user.', 'canceled', true);
    }
    if (err instanceof UploadError) throw err;
    throw new UploadError(
      'VAULT_TIMEOUT',
      err instanceof Error ? err.message : 'Network timeout writing cloud media.',
      'uploading',
      true
    );
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

async function listExistingVaultChunkIndicesViaRest(
  mediaId: string,
  signal?: AbortSignal
): Promise<Set<number>> {
  const existing = new Set<number>();
  if (!hasValidFirebaseStaticConfig() || !auth.currentUser) return existing;
  try {
    const idToken = await getFreshAuthTokenForUpload(false);
    const dbSegment = encodeURIComponent(FIREBASE_DB_ID || '(default)');
    const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${dbSegment}/documents/mediaFiles/${encodeURIComponent(
      mediaId
    )}:runQuery?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const resp = await fetch(runQueryUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'chunks' }],
            select: { fields: [{ fieldPath: 'index' }] },
            where: {
              fieldFilter: {
                field: { fieldPath: 'uploaderId' },
                op: 'EQUAL',
                value: { stringValue: auth.currentUser.uid },
              },
            },
            limit: 200,
          },
        }),
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!resp.ok) return existing;
      const rows = (await resp.json().catch(() => null)) as Array<{
        document?: { name?: string };
      }> | null;
      if (!Array.isArray(rows)) return existing;
      for (const row of rows) {
        const match = String(row.document?.name || '').match(/\/chunk_(\d+)$/);
        if (match?.[1]) {
          existing.add(Number(match[1]));
        }
      }
      return existing;
    } finally {
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  } catch {
    return existing;
  }
}

export type StorageHealthState = 'ready' | 'not_initialized' | 'cors_or_network' | 'misconfigured';

export interface StorageBucketHealthStatus {
  state: StorageHealthState;
  available: boolean;
  bucket: string;
  httpStatus?: number;
  checkedAtMs: number;
  message: string;
}

let cachedBucketProbe: StorageBucketHealthStatus | null = null;

export async function probeFirebaseStorageStatus(
  forceRecheck = false
): Promise<StorageBucketHealthStatus> {
  if (!FIREBASE_STORAGE_BUCKET) {
    return {
      state: 'misconfigured',
      available: false,
      bucket: '',
      checkedAtMs: Date.now(),
      message: 'No storageBucket is configured in firebase-applet-config.json.',
    };
  }
  if (!forceRecheck && cachedBucketProbe && Date.now() - cachedBucketProbe.checkedAtMs < 45_000) {
    return cachedBucketProbe;
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(
      `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
        FIREBASE_STORAGE_BUCKET
      )}/o?maxResults=1`,
      { method: 'GET', signal: controller.signal }
    );
    window.clearTimeout(timeoutId);
    const checkedAtMs = Date.now();
    if (resp.status === 404) {
      cachedBucketProbe = {
        state: 'not_initialized',
        available: false,
        bucket: FIREBASE_STORAGE_BUCKET,
        httpStatus: 404,
        checkedAtMs,
        message:
          `Cloud Storage bucket "${FIREBASE_STORAGE_BUCKET}" returned 404 (not enabled yet in Firebase Console -> Storage -> Get Started).`,
      };
      return cachedBucketProbe;
    }
    // 200, 401, or 403 means the GCS bucket is provisioned and active
    cachedBucketProbe = {
      state: 'ready',
      available: true,
      bucket: FIREBASE_STORAGE_BUCKET,
      httpStatus: resp.status,
      checkedAtMs,
      message: `Cloud Storage bucket "${FIREBASE_STORAGE_BUCKET}" is active and reachable (HTTP ${resp.status}).`,
    };
    return cachedBucketProbe;
  } catch (err) {
    window.clearTimeout(timeoutId);
    const status: StorageBucketHealthStatus = {
      state: 'cors_or_network',
      available: false,
      bucket: FIREBASE_STORAGE_BUCKET,
      checkedAtMs: Date.now(),
      message:
        err instanceof Error
          ? `Could not reach Cloud Storage bucket (${err.message}). Check internet connection or CORS policy.`
          : 'Could not reach Cloud Storage bucket due to network or CORS settings.',
    };
    cachedBucketProbe = status;
    return status;
  }
}

async function checkFirebaseBucketAvailable(forceRecheck = false): Promise<boolean> {
  const probe = await probeFirebaseStorageStatus(forceRecheck);
  return probe.available;
}

function normalizeUploadCallArgs(
  onProgressOrOptions?: ((percent: number) => void) | UploadFileOptions,
  extraOptions?: UploadFileOptions
): UploadFileOptions {
  if (typeof onProgressOrOptions === 'function') {
    return {
      ...extraOptions,
      onProgress: onProgressOrOptions,
    };
  }
  return {
    ...(onProgressOrOptions || {}),
    ...(extraOptions || {}),
  };
}

function emitUploadTelemetry(
  opts: UploadFileOptions,
  detail: UploadProgressDetail
): void {
  const clampedPct = Math.max(0, Math.min(100, Math.round(detail.percent)));
  opts.onProgress?.(clampedPct);
  opts.onDetailedProgress?.({
    ...detail,
    percent: clampedPct,
  });
}

async function uploadToPermanentMediaVault(
  file: File,
  folder: UploadFolder,
  ownerUid: string,
  opts: UploadFileOptions
): Promise<UploadFileResult> {
  const { mimeType } = validateUploadFile(file, folder, MAX_VAULT_UPLOAD_BYTES);
  const totalBytes = file.size;
  const chunkSizeBytes =
    totalBytes > 80 * 1024 * 1024 ? VAULT_LARGE_CHUNK_SIZE_BYTES : VAULT_STANDARD_CHUNK_SIZE_BYTES;
  const chunkCount = Math.max(1, Math.ceil(totalBytes / chunkSizeBytes));
  if (chunkCount > 200) {
    throw new UploadError(
      'FILE_TOO_LARGE',
      `"${file.name}" (${formatBytes(totalBytes)}) exceeds the maximum chunk limit (115 MB).`,
      'validating',
      false
    );
  }

  throwIfUploadCanceled(opts.signal);

  const safeFileName =
    (file.name || 'media_file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140) || 'media_file';
  let mediaId = buildDeterministicUploadId(folder, file, opts.uploadId);
  let storagePath = `firestore://mediaFiles/${mediaId}`;
  let manifestRef = doc(db, 'mediaFiles', mediaId);

  emitUploadTelemetry(opts, {
    uploadId: mediaId,
    fileName: file.name,
    fileSizeBytes: totalBytes,
    bytesTransferred: 0,
    totalBytes,
    percent: 0,
    speedBytesPerSec: 0,
    etaSeconds: null,
    stage: 'preparing',
    statusText: 'Checking upload session & cloud manifest...',
    storageKind: 'firestore_vault',
  });

  // Step A: Resume Check — avoid re-uploading if manifest/chunks already exist on server!
  let manifestAlreadyCreated = false;
  let existingChunkIndices = new Set<number>();

  if (opts.uploadId) {
    const existingManifest = await fetchFirestoreDocumentViaRest<{
      status?: string;
      sizeBytes?: number;
      uploaderId?: string;
      chunkCount?: number;
    }>(['mediaFiles', mediaId], auth.currentUser, 8000);

    if (existingManifest.status === 'found') {
      const mData = existingManifest.data;
      if (mData.uploaderId === ownerUid && Number(mData.sizeBytes) === totalBytes) {
        if (mData.status === 'ready') {
          emitUploadTelemetry(opts, {
            uploadId: mediaId,
            fileName: file.name,
            fileSizeBytes: totalBytes,
            bytesTransferred: totalBytes,
            totalBytes,
            percent: 100,
            speedBytesPerSec: 0,
            etaSeconds: 0,
            stage: 'completed',
            statusText: 'Media file verified on cloud (resumed cleanly).',
            storageKind: 'firestore_vault',
          });
          return {
            url: `/api/media/${mediaId}`,
            downloadUrl: `/api/media/${mediaId}`,
            storagePath,
            objectPath: mediaId,
            storageKind: 'firestore_vault',
            uploadId: mediaId,
            fileName: file.name,
            contentType: mimeType,
            sizeBytes: totalBytes,
            fileSizeBytes: totalBytes,
            mimeType,
            createdAt: new Date().toISOString(),
          };
        }
        if (mData.status === 'uploading' && Number(mData.chunkCount) === chunkCount) {
          manifestAlreadyCreated = true;
          existingChunkIndices = await listExistingVaultChunkIndicesViaRest(mediaId, opts.signal);
        }
      }
      // If an existing document occupies this ID with mismatched size/status/owner, allocate a fresh unique vault ID
      if (!manifestAlreadyCreated) {
        mediaId = buildDeterministicUploadId(folder, file);
        storagePath = `firestore://mediaFiles/${mediaId}`;
        manifestRef = doc(db, 'mediaFiles', mediaId);
      }
    }
  }

  // Step B: Create Master-Gated parent manifest in 'uploading' state (bounded SDK write + HTTPS REST fallback)
  if (!manifestAlreadyCreated) {
    throwIfUploadCanceled(opts.signal);
    const createdAtIso = new Date().toISOString();
    try {
      await withRejectingTimeout(
        setDoc(manifestRef, {
          id: mediaId,
          folder,
          fileName: safeFileName,
          mimeType,
          sizeBytes: totalBytes,
          chunkCount,
          status: 'uploading',
          uploaderId: ownerUid,
          storagePath,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        9000,
        'SDK manifest write timed out; switching to direct HTTPS transfer.'
      );
    } catch {
      const afterTimeout = await fetchFirestoreDocumentViaRest<{
        status?: string;
        sizeBytes?: number;
        uploaderId?: string;
        chunkCount?: number;
      }>(['mediaFiles', mediaId], auth.currentUser, 6000);

      let skipRestCreate = false;
      if (afterTimeout.status === 'found') {
        const mData = afterTimeout.data;
        if (mData.uploaderId === ownerUid && Number(mData.sizeBytes) === totalBytes) {
          if (mData.status === 'ready') {
            emitUploadTelemetry(opts, {
              uploadId: mediaId,
              fileName: file.name,
              fileSizeBytes: totalBytes,
              bytesTransferred: totalBytes,
              totalBytes,
              percent: 100,
              speedBytesPerSec: 0,
              etaSeconds: 0,
              stage: 'completed',
              statusText: 'Media file verified on cloud.',
              storageKind: 'firestore_vault',
            });
            return {
              url: `/api/media/${mediaId}`,
              downloadUrl: `/api/media/${mediaId}`,
              storagePath,
              objectPath: mediaId,
              storageKind: 'firestore_vault',
              uploadId: mediaId,
              fileName: file.name,
              contentType: mimeType,
              sizeBytes: totalBytes,
              fileSizeBytes: totalBytes,
              mimeType,
              createdAt: createdAtIso,
            };
          }
          if (mData.status === 'uploading' && Number(mData.chunkCount) === chunkCount) {
            skipRestCreate = true;
            existingChunkIndices = await listExistingVaultChunkIndicesViaRest(mediaId, opts.signal);
          }
        }
        if (!skipRestCreate) {
          mediaId = buildDeterministicUploadId(folder, file);
          storagePath = `firestore://mediaFiles/${mediaId}`;
          manifestRef = doc(db, 'mediaFiles', mediaId);
        }
      }

      if (!skipRestCreate) {
        await commitFirestoreDocumentViaRest({
          pathSegments: ['mediaFiles', mediaId],
          fields: {
            id: { stringValue: mediaId },
            folder: { stringValue: folder },
            fileName: { stringValue: safeFileName },
            mimeType: { stringValue: mimeType },
            sizeBytes: { integerValue: String(totalBytes) },
            chunkCount: { integerValue: String(chunkCount) },
            status: { stringValue: 'uploading' },
            uploaderId: { stringValue: ownerUid },
            storagePath: { stringValue: storagePath },
          },
          serverTimestampFields: ['createdAt', 'updatedAt'],
          timeoutMs: 12_000,
          signal: opts.signal,
        });
      }
    }
    void createdAtIso;
  }

  // Compute bytes already uploaded if resuming
  let bytesTransferred = 0;
  for (const idx of existingChunkIndices) {
    const s = idx * chunkSizeBytes;
    const e = Math.min(totalBytes, s + chunkSizeBytes);
    if (e > s) bytesTransferred += e - s;
  }

  const speedTracker = new TransferSpeedTracker(bytesTransferred);
  const initialPct = totalBytes > 0 ? Math.min(97, Math.round((bytesTransferred / totalBytes) * 98)) : 0;

  emitUploadTelemetry(opts, {
    uploadId: mediaId,
    fileName: file.name,
    fileSizeBytes: totalBytes,
    bytesTransferred,
    totalBytes,
    percent: initialPct,
    speedBytesPerSec: 0,
    etaSeconds: null,
    stage: 'uploading',
    statusText:
      existingChunkIndices.size > 0
        ? `Resuming from chunk ${existingChunkIndices.size}/${chunkCount}...`
        : `Uploading ${file.name} (${chunkCount} block${chunkCount === 1 ? '' : 's'})...`,
    storageKind: 'firestore_vault',
  });

  // Step C: Upload missing chunks lazily via direct HTTPS REST commit (fast, timeout-bounded, never hangs in IndexedDB queue!)
  const missingIndices: number[] = [];
  for (let idx = 0; idx < chunkCount; idx++) {
    if (!existingChunkIndices.has(idx)) {
      missingIndices.push(idx);
    }
  }

  const concurrency = totalBytes > 10 * 1024 * 1024 ? 3 : 2;
  for (let batchStart = 0; batchStart < missingIndices.length; batchStart += concurrency) {
    throwIfUploadCanceled(opts.signal);
    const batch = missingIndices.slice(batchStart, batchStart + concurrency);

    await Promise.all(
      batch.map(async (chunkIndex) => {
        throwIfUploadCanceled(opts.signal);
        const startByte = chunkIndex * chunkSizeBytes;
        const endByte = Math.min(totalBytes, startByte + chunkSizeBytes);
        const chunkBuf = await file.slice(startByte, endByte).arrayBuffer();
        const slice = new Uint8Array(chunkBuf);
        const b64 = uint8ArrayToBase64(slice);

        let lastErr: unknown = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          throwIfUploadCanceled(opts.signal);
          try {
            await commitFirestoreDocumentViaRest({
              pathSegments: ['mediaFiles', mediaId, 'chunks', `chunk_${chunkIndex}`],
              fields: {
                mediaId: { stringValue: mediaId },
                index: { integerValue: String(chunkIndex) },
                byteLength: { integerValue: String(slice.byteLength) },
                uploaderId: { stringValue: ownerUid },
                data: { bytesValue: b64 },
              },
              serverTimestampFields: ['createdAt'],
              timeoutMs: 18_000,
              signal: opts.signal,
            });
            lastErr = null;
            break;
          } catch (err) {
            if (err instanceof UploadError && !err.recoverable) {
              throw err;
            }
            if (err instanceof UploadError && err.code === 'UPLOAD_CANCELED') {
              throw err;
            }
            lastErr = err;
            if (attempt < 2) {
              await sleepWithAbortMs(600 * Math.pow(2, attempt), opts.signal);
            }
          }
        }

        if (lastErr) {
          throw lastErr;
        }

        bytesTransferred = Math.min(totalBytes, bytesTransferred + slice.byteLength);
        const { speedBytesPerSec, etaSeconds } = speedTracker.update(bytesTransferred, totalBytes);
        const pct = Math.min(98, Math.max(1, Math.round((bytesTransferred / totalBytes) * 98)));

        emitUploadTelemetry(opts, {
          uploadId: mediaId,
          fileName: file.name,
          fileSizeBytes: totalBytes,
          bytesTransferred,
          totalBytes,
          percent: pct,
          speedBytesPerSec,
          etaSeconds,
          stage: 'uploading',
          statusText: `Uploading ${file.name}... ${pct}%`,
          storageKind: 'firestore_vault',
        });
      })
    );
  }

  throwIfUploadCanceled(opts.signal);

  // Step D: Finalize manifest to 'ready' & verify directly from server
  emitUploadTelemetry(opts, {
    uploadId: mediaId,
    fileName: file.name,
    fileSizeBytes: totalBytes,
    bytesTransferred: totalBytes,
    totalBytes,
    percent: 99,
    speedBytesPerSec: 0,
    etaSeconds: 0,
    stage: 'verifying',
    statusText: 'Finalizing & verifying uploaded media integrity...',
    storageKind: 'firestore_vault',
  });

  await commitFirestoreDocumentViaRest({
    pathSegments: ['mediaFiles', mediaId],
    fields: {
      status: { stringValue: 'ready' },
    },
    updateMaskFields: ['status'],
    serverTimestampFields: ['updatedAt'],
    timeoutMs: 12_000,
    signal: opts.signal,
  });

  const restVerify = await fetchFirestoreDocumentViaRest<{ status?: string }>(
    ['mediaFiles', mediaId],
    auth.currentUser,
    10_000
  );
  if (restVerify.status !== 'found' || restVerify.data?.status !== 'ready') {
    throw new UploadError(
      'VERIFICATION_FAILED',
      'Media upload completed, but server verification did not confirm ready status. Click Retry to verify.',
      'verifying',
      true
    );
  }

  // Non-blocking warm-cache ping so byte-range streaming endpoint is primed
  void fetch(resolveApiUrl(`/api/media/${encodeURIComponent(mediaId)}?warm=1`), { method: 'GET' }).catch(() => {});

  emitUploadTelemetry(opts, {
    uploadId: mediaId,
    fileName: file.name,
    fileSizeBytes: totalBytes,
    bytesTransferred: totalBytes,
    totalBytes,
    percent: 100,
    speedBytesPerSec: 0,
    etaSeconds: 0,
    stage: 'completed',
    statusText: `${file.name} uploaded & verified.`,
    storageKind: 'firestore_vault',
  });

  return {
    url: `/api/media/${mediaId}`,
    downloadUrl: `/api/media/${mediaId}`,
    storagePath,
    objectPath: mediaId,
    storageKind: 'firestore_vault',
    uploadId: mediaId,
    fileName: file.name,
    contentType: mimeType,
    sizeBytes: totalBytes,
    fileSizeBytes: totalBytes,
    mimeType,
    createdAt: new Date().toISOString(),
  };
}

function classifyStorageSdkError(err: unknown): UploadError {
  const code = String((err as { code?: string })?.code || '');
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'storage/canceled') {
    return new UploadError('UPLOAD_CANCELED', 'Upload canceled by user.', 'canceled', true);
  }
  if (code === 'storage/unauthorized') {
    return new UploadError(
      'STORAGE_UNAUTHORIZED',
      'Upload blocked by cloud storage security permissions. Please verify your artist account permissions and try again.',
      'error',
      false
    );
  }
  if (code === 'storage/unauthenticated') {
    return new UploadError(
      'AUTH_EXPIRED',
      'Your Kamweflex session expired during upload. Please sign in again and retry.',
      'error',
      true
    );
  }
  if (
    code === 'storage/object-not-found' ||
    code === 'storage/bucket-not-found' ||
    code === 'storage/project-not-found' ||
    /object does not exist|could not find the uploaded object/i.test(msg)
  ) {
    return new UploadError(
      'STORAGE_BUCKET_UNAVAILABLE',
      'Direct cloud bucket verification is unavailable; routing transfer via Kamweflex Media Vault.',
      'uploading',
      true
    );
  }
  if (code === 'storage/quota-exceeded') {
    return new UploadError(
      'STORAGE_QUOTA',
      'Cloud storage quota limit reached. Please contact Kamweflex support.',
      'error',
      false
    );
  }
  if (code === 'storage/retry-limit-exceeded') {
    return new UploadError(
      'STORAGE_CORS_OR_NETWORK',
      'Upload timed out due to network interruption or storage CORS settings. Please retry on a stable connection.',
      'error',
      true
    );
  }
  return new UploadError(
    'STORAGE_CORS_OR_NETWORK',
    sanitizeKamweflexText(msg || 'Cloud media upload failed. Please retry.'),
    'error',
    true
  );
}

/**
 * Permanently uploads an audio MP3/WAV/FLAC/AAC, HD MP4/WebM/MOV video, cover art, or avatar image.
 * - Pre-validates file type & size, checks fresh auth token, tracks real speed/ETA, supports AbortSignal cancel.
 * - Tier 1: Direct resumable upload (`uploadBytesResumable`) to Firebase Storage bucket whenever provisioned & CORS-reachable.
 * - Tier 2: Resumable chunked upload over direct HTTPS REST into `/mediaFiles/{mediaId}` (zero WebChannel hangs at 3%).
 */
export async function uploadFileToStorageBucket(
  file: File,
  folder: UploadFolder,
  onProgressOrOptions?: ((percent: number) => void) | UploadFileOptions,
  extraOptions?: UploadFileOptions
): Promise<UploadFileResult> {
  const opts = normalizeUploadCallArgs(onProgressOrOptions, extraOptions);
  throwIfUploadCanceled(opts.signal);

  const uploadId = buildDeterministicUploadId(folder, file, opts.uploadId);

  emitUploadTelemetry(opts, {
    uploadId,
    fileName: file?.name || 'media_file',
    fileSizeBytes: file?.size || 0,
    bytesTransferred: 0,
    totalBytes: file?.size || 0,
    percent: 0,
    speedBytesPerSec: 0,
    etaSeconds: null,
    stage: 'validating',
    statusText: 'Validating file & account authorization...',
  });

  const { mimeType } = validateUploadFile(file, folder);
  await getFreshAuthTokenForUpload(false);
  throwIfUploadCanceled(opts.signal);

  const ownerUid = auth.currentUser!.uid.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeBaseName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'media_file';

  let activeFile: File = file;
  let activeMime = mimeType;
  let activeSafeName = safeBaseName;
  let originalFileToPreserve: File | null = null;

  if ((folder === 'covers' || folder === 'avatars') && mimeType.startsWith('image/')) {
    try {
      const perfMod = await import('./services/performanceOptimizationService');
      if (perfMod.shouldAutoOptimizeUpload(file, folder)) {
        emitUploadTelemetry(opts, {
          uploadId,
          fileName: file.name,
          fileSizeBytes: file.size,
          bytesTransferred: 0,
          totalBytes: file.size,
          percent: 1,
          speedBytesPerSec: 0,
          etaSeconds: null,
          stage: 'preparing',
          statusText: 'Optimizing image before upload...',
        });
        const opt = await perfMod.optimizeImageFileInBrowser(file);
        if (!opt.skippedBecauseSmallerOriginal && opt.optimizedFile.size < file.size) {
          const settings = perfMod.getCachedPerformanceSettings();
          if (settings.preserveOriginals) {
            originalFileToPreserve = file;
          }
          activeFile = opt.optimizedFile;
          activeMime = opt.mimeType;
          activeSafeName =
            activeFile.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || safeBaseName;
        }
      }
    } catch {
      // Non-blocking fallback to original untouched image
    }
  }

  // Tier 1: Direct upload to Firebase Cloud Storage bucket when enabled & reachable.
  // Tier 2: Automatic fallback to Firestore Media Vault (/mediaFiles/{mediaId}/chunks/...) when the bucket is unprovisioned or unreachable.
  const bucketReady = await checkFirebaseBucketAvailable();
  if (!bucketReady) {
    if (activeFile.size <= MAX_VAULT_UPLOAD_BYTES) {
      return uploadToPermanentMediaVault(activeFile, folder, ownerUid, opts);
    }
    throw new UploadError(
      'STORAGE_BUCKET_UNAVAILABLE',
      `File "${activeFile.name}" (${formatBytes(activeFile.size)}) exceeds the 115 MB fallback limit while Cloud Storage is offline. Confirm Cloud Storage is enabled or compress the file under 115 MB.`,
      'uploading',
      true
    );
  }
  if (bucketReady) {
    const cloudDir = mapFolderToCloudStorageDirectory(folder);
    const fileTag = folder === 'covers' ? 'cover_' : folder === 'avatars' ? 'avatar_' : '';
    const objectPath = `${cloudDir}/${ownerUid}/${fileTag}${uploadId}_${activeSafeName}`;
    const storageRef = ref(storage, objectPath);
    const maxAttempts = 2;

    if (originalFileToPreserve) {
      const origBackupPath = `media/images/${ownerUid}/orig_${uploadId}_${safeBaseName}`;
      void uploadBytes(ref(storage, origBackupPath), originalFileToPreserve, {
        contentType: mimeType,
        cacheControl: 'public, max-age=31536000, immutable',
        customMetadata: {
          copiedFrom: objectPath,
          originalFileName: originalFileToPreserve.name.slice(0, 180),
          uploadedBy: ownerUid,
        },
      }).catch(() => undefined);
    }

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      throwIfUploadCanceled(opts.signal);
      try {
        const snapshot = await new Promise<ReturnType<typeof uploadBytesResumable>['snapshot']>((resolve, reject) => {
          const uploadTask = uploadBytesResumable(storageRef, activeFile, {
            contentType: activeMime,
            cacheControl: 'public, max-age=31536000, immutable',
            customMetadata: {
              originalFileName: file.name.slice(0, 180),
              folder,
              uploadId,
              uploadedBy: ownerUid,
              ...(originalFileToPreserve ? { optimizedFromBytes: String(file.size) } : {}),
            },
          });

          const speedTracker = new TransferSpeedTracker(0);
          let lastProgressAt = Date.now();
          let lastBytesSeen = 0;

          const onAbort = () => {
            uploadTask.cancel();
          };
          opts.signal?.addEventListener('abort', onAbort, { once: true });

          // Stall Watchdog: prevents indefinite 0% / 3% / mid-stream silent hangs (e.g. missing CORS or dead mobile socket)
          const stallTimer = window.setInterval(() => {
            const idleMs = Date.now() - lastProgressAt;
            if (lastBytesSeen === 0 && idleMs > 18_000) {
              window.clearInterval(stallTimer);
              uploadTask.cancel();
              reject(
                new UploadError(
                  'STORAGE_CORS_OR_NETWORK',
                  'Direct cloud bucket did not respond within 18s (possible CORS or network block).',
                  'uploading',
                  true
                )
              );
            } else if (lastBytesSeen > 0 && idleMs > 40_000) {
              window.clearInterval(stallTimer);
              uploadTask.cancel();
              reject(
                new UploadError(
                  'NETWORK_STALLED',
                  'Upload stalled with no progress for 40 seconds. Check your internet connection and retry.',
                  'uploading',
                  true
                )
              );
            }
          }, 2500);

          uploadTask.on(
            'state_changed',
            (snap) => {
              if (snap.bytesTransferred > lastBytesSeen) {
                lastBytesSeen = snap.bytesTransferred;
                lastProgressAt = Date.now();
              }
              const total = snap.totalBytes || activeFile.size;
              const { speedBytesPerSec, etaSeconds } = speedTracker.update(snap.bytesTransferred, total);
              const pct =
                total > 0 ? Math.min(98, Math.round((snap.bytesTransferred / total) * 98)) : 0;

              emitUploadTelemetry(opts, {
                uploadId,
                fileName: activeFile.name,
                fileSizeBytes: activeFile.size,
                bytesTransferred: snap.bytesTransferred,
                totalBytes: total,
                percent: pct,
                speedBytesPerSec,
                etaSeconds,
                stage: snap.state === 'paused' ? 'preparing' : 'uploading',
                statusText:
                  snap.bytesTransferred === 0
                    ? 'Connecting to Kamweflex Media Server...'
                    : `Uploading ${activeFile.name}... ${pct}%`,
                storageKind: 'firebase_bucket',
                attempt,
              });
            },
            (err) => {
              window.clearInterval(stallTimer);
              opts.signal?.removeEventListener('abort', onAbort);
              reject(classifyStorageSdkError(err));
            },
            () => {
              window.clearInterval(stallTimer);
              opts.signal?.removeEventListener('abort', onAbort);
              resolve(uploadTask.snapshot);
            }
          );
        });

        emitUploadTelemetry(opts, {
          uploadId,
          fileName: activeFile.name,
          fileSizeBytes: activeFile.size,
          bytesTransferred: activeFile.size,
          totalBytes: activeFile.size,
          percent: 99,
          speedBytesPerSec: 0,
          etaSeconds: 0,
          stage: 'verifying',
          statusText: 'Generating verified download URL...',
          storageKind: 'firebase_bucket',
        });

        const downloadUrl = await getDownloadURL(snapshot.ref);
        const createdAt = new Date().toISOString();

        emitUploadTelemetry(opts, {
          uploadId,
          fileName: activeFile.name,
          fileSizeBytes: activeFile.size,
          bytesTransferred: activeFile.size,
          totalBytes: activeFile.size,
          percent: 100,
          speedBytesPerSec: 0,
          etaSeconds: 0,
          stage: 'completed',
          statusText: `${activeFile.name} uploaded & verified.`,
          storageKind: 'firebase_bucket',
        });

        return {
          url: downloadUrl,
          downloadUrl,
          storagePath: `gs://${FIREBASE_STORAGE_BUCKET}/${objectPath}`,
          objectPath,
          storageKind: 'firebase_bucket',
          uploadId,
          fileName: activeFile.name,
          contentType: activeMime,
          sizeBytes: activeFile.size,
          fileSizeBytes: activeFile.size,
          mimeType: activeMime,
          createdAt,
        };
      } catch (bucketErr) {
        if (opts.signal?.aborted || (bucketErr instanceof UploadError && bucketErr.code === 'UPLOAD_CANCELED')) {
          throw new UploadError('UPLOAD_CANCELED', 'Upload canceled by user.', 'canceled', true);
        }

        const classified =
          bucketErr instanceof UploadError ? bucketErr : classifyStorageSdkError(bucketErr);

        // If auth token was stale, force refresh once and retry
        if (classified.code === 'AUTH_EXPIRED' && attempt === 1) {
          await getFreshAuthTokenForUpload(true);
          continue;
        }

        // If quota exceeded or unauthorized on Cloud Storage bucket, fall back to Firestore Media Vault when eligible
        if (classified.code === 'STORAGE_QUOTA') {
          throw classified;
        }

        // Fall back to Firestore Media Vault when the Cloud Storage bucket rejects CORS/network/verification or rules aren't deployed yet.
        if (
          classified.code === 'STORAGE_UNAUTHORIZED' ||
          classified.code === 'STORAGE_CORS_OR_NETWORK' ||
          classified.code === 'NETWORK_STALLED' ||
          classified.code === 'STORAGE_BUCKET_UNAVAILABLE'
        ) {
          const bucketProbe = await probeFirebaseStorageStatus(true);
          cachedBucketProbe = { ...bucketProbe, available: false, checkedAtMs: Date.now() };
          if (activeFile.size <= MAX_VAULT_UPLOAD_BYTES) {
            return uploadToPermanentMediaVault(activeFile, folder, ownerUid, opts);
          }
          if (classified.code === 'STORAGE_UNAUTHORIZED') {
            throw classified;
          }
          throw new UploadError(
            'STORAGE_BUCKET_UNAVAILABLE',
            `Upload of "${activeFile.name}" could not reach Cloud Storage and exceeds the 115 MB fallback limit.`,
            'uploading',
            true
          );
        }

        if (attempt < maxAttempts && classified.recoverable) {
          await sleepWithAbortMs(1200 * attempt, opts.signal);
          continue;
        }
        throw classified;
      }
    }
  }

  if (activeFile.size <= MAX_VAULT_UPLOAD_BYTES) {
    return uploadToPermanentMediaVault(activeFile, folder, ownerUid, opts);
  }

  throw new UploadError(
    'STORAGE_BUCKET_UNAVAILABLE',
    'Upload could not be saved to the Cloud Storage bucket and exceeds the 115 MB fallback limit.',
    'uploading',
    true
  );
}

export function extractVaultMediaId(rawUrl?: string, storagePath?: string): string | null {
  const pathCandidate = (storagePath || '').trim();
  const urlCandidate = (rawUrl || '').trim();

  for (const val of [pathCandidate, urlCandidate]) {
    if (!val) continue;
    const firestoreMatch = val.match(/firestore:\/\/mediaFiles\/([a-zA-Z0-9_-]+)/);
    if (firestoreMatch?.[1]) return firestoreMatch[1];
    const apiMatch = val.match(/\/api\/media\/([a-zA-Z0-9_-]+)/);
    if (apiMatch?.[1]) return apiMatch[1];
  }
  return null;
}

export function isBrowserPlayableMediaUrl(url?: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (clean.startsWith('firestore://') || clean.startsWith('gs://')) return false;
  if (
    clean.startsWith('https://') ||
    clean.startsWith('http://') ||
    clean.startsWith('blob:') ||
    clean.startsWith('data:') ||
    clean.startsWith('/')
  ) {
    return true;
  }
  return false;
}

function inferPlayableBlobMimeType(rawMime?: string, fileName?: string): string {
  const cleanMime = String(rawMime || '').trim().toLowerCase();
  if (cleanMime && cleanMime !== 'application/octet-stream' && cleanMime !== 'binary/octet-stream') {
    return cleanMime;
  }
  const lower = String(fileName || '').toLowerCase();
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg') || lower.endsWith('.oga')) return 'audio/ogg';
  if (lower.endsWith('.flac')) return 'audio/flac';
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return cleanMime || 'application/octet-stream';
}

async function probeServerMediaEndpointStatus(
  sampleMediaId: string
): Promise<{ active: boolean; serverless: boolean }> {
  if (
    cachedServerMediaEndpointStatus &&
    Date.now() - cachedServerMediaEndpointStatus.checkedAtMs < 120_000
  ) {
    return {
      active: cachedServerMediaEndpointStatus.active,
      serverless: cachedServerMediaEndpointStatus.serverless,
    };
  }
  try {
    const resp = await fetch(resolveApiUrl(`/api/media/${encodeURIComponent(sampleMediaId)}`), {
      method: 'HEAD',
    });
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const isVaultHeader = resp.headers.get('x-kamweflex-media-vault') === '1';
    const isServerlessHeader = resp.headers.get('x-kamweflex-serverless-media') === '1';
    const active = !contentType.includes('text/html') && resp.ok;
    const serverless = isServerlessHeader || isFirebaseHostingRuntime();
    if (resp.ok || contentType.includes('text/html') || isVaultHeader) {
      cachedServerMediaEndpointStatus = { active, serverless, checkedAtMs: Date.now() };
    }
    return { active, serverless };
  } catch {
    return { active: false, serverless: isFirebaseHostingRuntime() };
  }
}

async function reconstructVaultBlobUrl(
  vaultMediaId: string,
  forceRefresh = false
): Promise<string> {
  if (!forceRefresh) {
    const cachedBlobUrl = resolvedMediaBlobUrlCache.get(vaultMediaId);
    if (cachedBlobUrl) return cachedBlobUrl;
  } else {
    const prev = resolvedMediaBlobUrlCache.get(vaultMediaId);
    if (prev && prev.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(prev);
      } catch {
        // ignore revoke error
      }
      resolvedMediaBlobUrlCache.delete(vaultMediaId);
    }
  }

  return dedupeInFlight(`vaultMedia:${vaultMediaId}`, async () => {
    const cachedAgain = resolvedMediaBlobUrlCache.get(vaultMediaId);
    if (cachedAgain) return cachedAgain;

    if (isFirestoreQuotaCooldownActive()) {
      return '';
    }

    try {
      trackFirestoreRead('vault:manifest', 1);
      const manifestSnap = await getDoc(doc(db, 'mediaFiles', vaultMediaId));
      if (!manifestSnap.exists()) {
        return '';
      }
      const manifest = manifestSnap.data() as {
        chunkCount?: number;
        mimeType?: string;
        fileName?: string;
        status?: string;
      };
      const chunkCount = Math.max(1, Number(manifest.chunkCount || 1));
      trackFirestoreRead('vault:chunks', chunkCount);

      // Fetch chunks in bounded batches of 8 to keep browser sockets healthy even for large MP4/MP3 files
      const parts: BlobPart[] = new Array(chunkCount);
      const BATCH_SIZE = 8;
      for (let start = 0; start < chunkCount; start += BATCH_SIZE) {
        const end = Math.min(chunkCount, start + BATCH_SIZE);
        const batchIndices = Array.from({ length: end - start }, (_, idx) => start + idx);
        const snaps = await Promise.all(
          batchIndices.map((idx) =>
            getDoc(doc(db, 'mediaFiles', vaultMediaId, 'chunks', `chunk_${idx}`))
          )
        );
        for (let i = 0; i < snaps.length; i++) {
          const snap = snaps[i];
          if (!snap.exists()) return '';
          const bytesField = snap.data()?.data as Bytes | undefined;
          if (!bytesField || typeof bytesField.toUint8Array !== 'function') return '';
          parts[start + i] = bytesField.toUint8Array() as unknown as BlobPart;
        }
      }

      const blobMime = inferPlayableBlobMimeType(manifest.mimeType, manifest.fileName);
      const blob = new Blob(parts, { type: blobMime });
      if (blob.size <= 0) return '';
      const objUrl = URL.createObjectURL(blob);
      resolvedMediaBlobUrlCache.set(vaultMediaId, objUrl);
      return objUrl;
    } catch {
      return '';
    }
  });
}

export interface ResolvePlayableMediaOptions {
  forceDirectVault?: boolean;
  forceRefresh?: boolean;
}

/**
 * Resolves a permanent playable URL for audio, video, covers, and downloads across:
 * 1) Stateful server (`/api/media/:mediaId` byte-range streaming),
 * 2) Firebase Hosting static CDN (prefers direct client-side Firestore vault blob assembly for 0ms seeking), and
 * 3) Firebase Cloud Storage (`gs://...` refresh).
 */
export async function resolvePlayableMediaUrl(
  rawUrl?: string,
  storagePath?: string,
  options?: ResolvePlayableMediaOptions
): Promise<string> {
  const cleanUrl = (rawUrl || '').trim();
  const cleanPath = (storagePath || '').trim();

  // Case 1: Vault-backed permanent media (/api/media/:id or firestore://mediaFiles/:id)
  const vaultMediaId = extractVaultMediaId(cleanUrl, cleanPath);
  if (vaultMediaId) {
    const cachedBlob = !options?.forceRefresh
      ? resolvedMediaBlobUrlCache.get(vaultMediaId)
      : undefined;
    if (cachedBlob) return cachedBlob;

    // On Firebase Hosting or explicit direct fallback,
    // assemble in-browser directly from Firestore first for 0ms seeking.
    if (options?.forceDirectVault || isFirebaseHostingRuntime()) {
      const directBlobUrl = await reconstructVaultBlobUrl(vaultMediaId, Boolean(options?.forceRefresh));
      if (directBlobUrl) return directBlobUrl;
      const endpoint = await probeServerMediaEndpointStatus(vaultMediaId);
      if (endpoint.active) return resolveApiUrl(`/api/media/${vaultMediaId}`);
    }

    const endpoint = await probeServerMediaEndpointStatus(vaultMediaId);
    if (endpoint.active && !endpoint.serverless) {
      return resolveApiUrl(`/api/media/${vaultMediaId}`);
    }

    // Serverless custom domain (detected via X-Kamweflex-Serverless-Media) or static fallback
    const directBlobUrl = await reconstructVaultBlobUrl(vaultMediaId, Boolean(options?.forceRefresh));
    if (directBlobUrl) return directBlobUrl;

    if (endpoint.active) return resolveApiUrl(`/api/media/${vaultMediaId}`);
  }

  // Case 2: Resolve Firebase Storage references using the configured bucket.
  // Refresh old Firebase download URLs instead of trusting expired download tokens.
  // Accept paths with or without a leading slash and try the independent storagePath
  // even when audioUrl is stale or points to an unavailable object.
  const storageCandidates = [cleanUrl, cleanPath].filter(Boolean);
  for (const candidate of storageCandidates) {
    const normalizedCandidate = candidate.replace(/^\/+/, '');
    const objectPath = extractStorageObjectPath(normalizedCandidate);
    if (!objectPath) continue;

    let explicitBucket = '';
    try {
      if (normalizedCandidate.startsWith('gs://')) {
        explicitBucket = normalizedCandidate.slice(5).split('/')[0];
      } else if (normalizedCandidate.startsWith('https://firebasestorage.googleapis.com/')) {
        explicitBucket = decodeURIComponent(new URL(normalizedCandidate).pathname.match(/^\/v0\/b\/([^/]+)/)?.[1] || '');
      } else if (normalizedCandidate.startsWith('https://storage.googleapis.com/')) {
        explicitBucket = new URL(normalizedCandidate).pathname.replace(/^\/+/, '').split('/')[0];
      }
    } catch {
      explicitBucket = '';
    }

    const candidateBuckets = [
      explicitBucket,
      FIREBASE_STORAGE_BUCKET,
      FIREBASE_PROJECT_ID ? `${FIREBASE_PROJECT_ID}.appspot.com` : '',
      FIREBASE_PROJECT_ID ? `${FIREBASE_PROJECT_ID}.firebasestorage.app` : '',
    ].filter((bucket, index, all) => Boolean(bucket) && all.indexOf(bucket) === index);

    for (const bucket of candidateBuckets) {
      try {
        const candidateStorage = bucket === FIREBASE_STORAGE_BUCKET
          ? storage
          : getStorage(app, `gs://${bucket}`);
        return await getDownloadURL(ref(candidateStorage, objectPath));
      } catch (error) {
        const code = String((error as { code?: unknown })?.code || 'unknown');
        console.warn('[Kamweflex media] Firebase Storage URL refresh failed:', { code, bucket });
        if (code.includes('quota-exceeded')) return '';
      }
    }
  }

  // Case 3: Firebase Storage gs:// path or refreshed download URL from storagePath
  const gsCandidate = cleanUrl.startsWith('gs://')
    ? cleanUrl
    : (!cleanUrl || options?.forceRefresh) && cleanPath.startsWith('gs://')
    ? cleanPath
    : '';
  if (gsCandidate) {
    const objectPath = extractStorageObjectPath(gsCandidate);
    if (objectPath) {
      try {
        return await getDownloadURL(ref(storage, objectPath));
      } catch {
        return isBrowserPlayableMediaUrl(cleanUrl) ? resolveApiUrl(cleanUrl) : '';
      }
    }
  }

  // Never emit non-browser schemes (firestore://, gs://) as media src
  if (!isBrowserPlayableMediaUrl(cleanUrl)) {
    return '';
  }
  return resolveApiUrl(cleanUrl);
}

/**
 * Resolves an absolute HTTPS media URL suitable for AndroidX Media3 / ExoPlayer
 * (which requires HTTP/HTTPS byte-range URLs rather than in-memory WebView blob: URLs).
 */
export async function resolveNativeAndroidStreamUrl(
  rawUrl?: string,
  storagePath?: string
): Promise<string> {
  const cleanUrl = (rawUrl || '').trim();
  const cleanPath = (storagePath || '').trim();
  const toAbsoluteHttps = (candidate: string): string => {
    if (!candidate || candidate.startsWith('blob:') || candidate.startsWith('data:')) return '';
    if (typeof window === 'undefined') return candidate;
    try {
      const resolved = new URL(candidate, window.location.origin).href;
      return resolved.startsWith('https://') ? resolved : '';
    } catch {
      return '';
    }
  };

  // Prefer the HTTP/HTTPS byte-range streaming endpoint for Cloud Vault media
  const vaultMediaId = extractVaultMediaId(cleanUrl, cleanPath);
  if (vaultMediaId) {
    const absVault = toAbsoluteHttps(resolveApiUrl(`/api/media/${vaultMediaId}`));
    if (absVault) return absVault;
  }

  // Otherwise resolve Storage / legacy paths without converting into a browser blob: URL
  const direct = await resolvePlayableMediaUrl(cleanUrl, cleanPath, { forceDirectVault: false });
  if (direct && !direct.startsWith('blob:') && !direct.startsWith('data:')) {
    const abs = toAbsoluteHttps(direct);
    if (abs) return abs;
  }

  return toAbsoluteHttps(resolveApiUrl(cleanUrl));
}

export function extractStorageObjectPath(urlOrPath?: string | null): string | null {
  const raw = (urlOrPath || '').trim();
  if (!raw || raw.startsWith('firestore://') || raw.startsWith('/api/') || raw.startsWith('data:')) {
    return null;
  }

  const allowedBuckets = new Set<string>(
    [
      FIREBASE_STORAGE_BUCKET,
      FIREBASE_PROJECT_ID ? `${FIREBASE_PROJECT_ID}.firebasestorage.app` : '',
      FIREBASE_PROJECT_ID ? `${FIREBASE_PROJECT_ID}.appspot.com` : '',
    ].filter(Boolean)
  );

  if (raw.startsWith('gs://')) {
    const withoutScheme = raw.slice('gs://'.length);
    const slashIdx = withoutScheme.indexOf('/');
    if (slashIdx <= 0) return null;
    const bucket = withoutScheme.slice(0, slashIdx);
    const objectPath = withoutScheme.slice(slashIdx + 1).replace(/^\/+/, '');
    if (!objectPath) return null;
    if (allowedBuckets.size > 0 && !allowedBuckets.has(bucket)) return null;
    return objectPath;
  }

  if (raw.startsWith('https://firebasestorage.googleapis.com/')) {
    try {
      const parsed = new URL(raw);
      const match = parsed.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
      if (!match?.[1] || !match?.[2]) return null;
      const bucket = decodeURIComponent(match[1]);
      if (allowedBuckets.size > 0 && !allowedBuckets.has(bucket)) return null;
      return decodeURIComponent(match[2]).replace(/^\/+/, '') || null;
    } catch {
      return null;
    }
  }

  if (raw.startsWith('https://storage.googleapis.com/')) {
    try {
      const parsed = new URL(raw);
      const segments = parsed.pathname.replace(/^\/+/, '').split('/');
      const bucket = segments.shift() || '';
      const objectPath = segments.join('/');
      if (!bucket || !objectPath) return null;
      if (allowedBuckets.size > 0 && !allowedBuckets.has(bucket)) return null;
      return decodeURIComponent(objectPath);
    } catch {
      return null;
    }
  }

  // Raw relative bucket path (e.g. media/audio/uid/file.mp3)
  if (/^(media|tracks|videos|covers|avatars)\/[^/]+/.test(raw)) {
    return raw.replace(/^\/+/, '');
  }

  return null;
}

export async function deleteStorageObjectByRef(
  urlOrPath?: string | null
): Promise<{ deleted: boolean; objectPath: string | null; reason?: string }> {
  const objectPath = extractStorageObjectPath(urlOrPath);
  if (!objectPath) {
    return { deleted: false, objectPath: null, reason: 'not_storage_ref' };
  }
  try {
    await deleteObject(ref(storage, objectPath));
    return { deleted: true, objectPath };
  } catch (err) {
    const code = String((err as { code?: string })?.code || '');
    if (code === 'storage/object-not-found') {
      return { deleted: false, objectPath, reason: 'object_not_found' };
    }
    return {
      deleted: false,
      objectPath,
      reason: err instanceof Error ? err.message : code || 'delete_failed',
    };
  }
}

export async function uploadBytesToCloudStorageWithVerify(options: {
  data: Uint8Array;
  objectPath: string;
  contentType: string;
  customMetadata?: Record<string, string>;
  onProgress?: (pct: number) => void;
}): Promise<{
  objectPath: string;
  storagePath: string;
  downloadUrl: string;
  sizeBytes: number;
  md5Hash?: string;
  contentType: string;
}> {
  const { data, objectPath, contentType, customMetadata, onProgress } = options;
  await getFreshAuthTokenForUpload(false);
  const storageRef = ref(storage, objectPath);

  await new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, data, {
      contentType,
      cacheControl: 'public, max-age=31536000, immutable',
      customMetadata,
    });
    task.on(
      'state_changed',
      (snap) => {
        if (snap.totalBytes > 0) {
          onProgress?.(Math.min(95, Math.round((snap.bytesTransferred / snap.totalBytes) * 95)));
        }
      },
      (err) => reject(classifyStorageSdkError(err)),
      () => resolve()
    );
  });

  const meta = await getMetadata(storageRef);
  if (Number(meta.size) !== data.byteLength) {
    throw new Error(
      `Uploaded size mismatch for ${objectPath}: expected ${data.byteLength} bytes, got ${meta.size} bytes.`
    );
  }
  const downloadUrl = await getDownloadURL(storageRef);
  onProgress?.(100);

  return {
    objectPath,
    storagePath: `gs://${FIREBASE_STORAGE_BUCKET}/${objectPath}`,
    downloadUrl,
    sizeBytes: Number(meta.size),
    md5Hash: meta.md5Hash,
    contentType: meta.contentType || contentType,
  };
}

export {
  deleteObject as storageDeleteObject,
  getBytes as storageGetBytes,
  getDownloadURL as storageGetDownloadURL,
  getMetadata as storageGetMetadata,
  listAll as storageListAll,
  ref as storageRef,
  updateMetadata as storageUpdateMetadata,
  uploadBytes as storageUploadBytes,
};

/**
 * Checks whether a legacy pre-fix `/uploads/...` URL still exists on the server, returning false
 * if the ephemeral container disk wiped it or if an SPA HTML fallback was returned.
 */
export async function probeLegacyUploadUrlReachable(rawUrl?: string): Promise<boolean> {
  const cleanUrl = (rawUrl || '').trim();
  if (!cleanUrl) return false;
  if (!cleanUrl.startsWith('/uploads/')) return true;
  try {
    const resp = await fetch(resolveApiUrl(cleanUrl), { method: 'HEAD' });
    if (!resp.ok) return false;
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) return false;
    return true;
  } catch {
    return false;
  }
}

export async function getFirebaseAuthHeaders(
  extraHeaders?: Record<string, string>
): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...(extraHeaders || {}) };
  try {
    if (typeof auth.authStateReady === 'function') {
      await withRejectingTimeout(auth.authStateReady(), 2500, 'Auth state ready timeout').catch(() => {});
    }
    const user = auth.currentUser;
    if (user) {
      const token = await withRejectingTimeout(
        user.getIdToken(false),
        5000,
        'Auth header token fetch timed out'
      ).catch(() => null);
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch {
    // Non-fatal fallback for unauthenticated public calls
  }
  return headers;
}



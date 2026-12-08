/**
 * Kamweflex Firestore Read Optimization, Quota Circuit Breaker,
 * Request Deduplication, TTL Cache & Dev Diagnostics Utility.
 *
 * Strictly zero extra Firestore reads and zero secrets/PII in logs.
 */

const QUOTA_COOLDOWN_DEFAULT_MS = 75_000;
const DIAGNOSTICS_MAX_RECENT_EVENTS = 40;

let quotaCooldownUntilMs = 0;
let totalReadsTracked = 0;
let activeListenersCount = 0;
const listenerLabels = new Map<string, number>();
const readBreakdown = new Map<string, number>();
const inFlightRequests = new Map<string, Promise<unknown>>();
const recentQuotaEvents: Array<{ atIso: string; source: string; message: string }> = [];

/**
 * Classifies Firestore SDK and REST HTTP 429 / quota-exceeded errors.
 */
export function isQuotaExceededError(err: unknown): boolean {
  if (!err) return false;
  const code = String((err as { code?: unknown })?.code || '').toLowerCase();
  const status = Number((err as { status?: unknown })?.status || 0);
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();

  return (
    status === 429 ||
    code === 'resource-exhausted' ||
    code.includes('resource-exhausted') ||
    code.includes('quota') ||
    msg.includes('resource-exhausted') ||
    msg.includes('quota exceeded') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('http 429') ||
    msg.includes('too many requests')
  );
}

export function tripFirestoreQuotaCooldown(
  source = 'firestore',
  message = 'Quota limit exceeded',
  cooldownMs = QUOTA_COOLDOWN_DEFAULT_MS
): void {
  const now = Date.now();
  const nextUntil = now + Math.max(15_000, cooldownMs);
  if (nextUntil > quotaCooldownUntilMs) {
    quotaCooldownUntilMs = nextUntil;
  }
  recentQuotaEvents.push({
    atIso: new Date(now).toISOString(),
    source,
    message: message.slice(0, 180),
  });
  if (recentQuotaEvents.length > DIAGNOSTICS_MAX_RECENT_EVENTS) {
    recentQuotaEvents.shift();
  }
}

export function clearFirestoreQuotaCooldown(): void {
  quotaCooldownUntilMs = 0;
}

export function isFirestoreQuotaCooldownActive(): boolean {
  return Date.now() < quotaCooldownUntilMs;
}

export function getFirestoreQuotaCooldownRemainingMs(): number {
  return Math.max(0, quotaCooldownUntilMs - Date.now());
}

/**
 * Controlled exponential backoff with full jitter for transient network errors.
 * Never call this for HTTP 429 / quota errors — pause until cooldown expires instead.
 */
export function computeBackoffWithJitterMs(
  attemptIndex: number,
  baseMs = 2000,
  capMs = 60_000
): number {
  const exp = Math.min(capMs, baseMs * Math.pow(2, Math.max(0, attemptIndex)));
  const jitter = Math.round(Math.random() * Math.min(1500, exp * 0.25));
  return Math.min(capMs, exp + jitter);
}

/**
 * Deduplicates simultaneous in-flight async calls sharing the exact same key
 * (e.g. concurrent profile / media manifest / settings fetches).
 */
export function dedupeInFlight<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const promise = loader().finally(() => {
    if (inFlightRequests.get(key) === promise) {
      inFlightRequests.delete(key);
    }
  });
  inFlightRequests.set(key, promise);
  return promise;
}

interface StoredTtlEnvelope<T> {
  savedAtMs: number;
  data: T;
}

export function readTtlCache<T>(storageKey: string, maxAgeMs: number): T | null {
  if (typeof window === 'undefined' || !storageKey) return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredTtlEnvelope<T>> | null;
    if (!parsed || typeof parsed.savedAtMs !== 'number' || !('data' in parsed)) {
      return null;
    }
    if (Date.now() - parsed.savedAtMs > maxAgeMs) {
      return null;
    }
    return parsed.data as T;
  } catch {
    return null;
  }
}

export function readStaleCacheFallback<T>(storageKey: string): T | null {
  if (typeof window === 'undefined' || !storageKey) return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredTtlEnvelope<T>> | null;
    if (!parsed || !('data' in parsed)) {
      return null;
    }
    return parsed.data as T;
  } catch {
    return null;
  }
}

export function writeTtlCache<T>(storageKey: string, data: T): void {
  if (typeof window === 'undefined' || !storageKey) return;
  try {
    const envelope: StoredTtlEnvelope<T> = {
      savedAtMs: Date.now(),
      data,
    };
    window.localStorage.setItem(storageKey, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function invalidateTtlCache(storageKeyOrPrefix: string, isPrefix = false): void {
  if (typeof window === 'undefined' || !storageKeyOrPrefix) return;
  try {
    if (!isPrefix) {
      window.localStorage.removeItem(storageKeyOrPrefix);
      return;
    }
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(storageKeyOrPrefix)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Dev-only lightweight Firestore read & listener counters.
 * Never triggers additional queries and never logs secrets/tokens.
 */
export function trackFirestoreRead(opName: string, docCount = 1): void {
  if (!import.meta.env.DEV) return;
  const safeCount = Math.max(0, Number(docCount) || 0);
  totalReadsTracked += safeCount;
  readBreakdown.set(opName, (readBreakdown.get(opName) || 0) + safeCount);
}

export function registerFirestoreListener(label: string): () => void {
  if (!import.meta.env.DEV) {
    return () => {};
  }
  activeListenersCount += 1;
  listenerLabels.set(label, (listenerLabels.get(label) || 0) + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeListenersCount = Math.max(0, activeListenersCount - 1);
    const cur = listenerLabels.get(label) || 0;
    if (cur <= 1) {
      listenerLabels.delete(label);
    } else {
      listenerLabels.set(label, cur - 1);
    }
  };
}

export interface FirestoreDevDiagnosticsSnapshot {
  totalReadsTracked: number;
  activeListenersCount: number;
  activeListenerLabels: Record<string, number>;
  readBreakdown: Record<string, number>;
  quotaCooldownActive: boolean;
  quotaCooldownRemainingMs: number;
  recentQuotaEvents: Array<{ atIso: string; source: string; message: string }>;
}

export function getFirestoreDevDiagnostics(): FirestoreDevDiagnosticsSnapshot {
  return {
    totalReadsTracked,
    activeListenersCount,
    activeListenerLabels: Object.fromEntries(listenerLabels.entries()),
    readBreakdown: Object.fromEntries(readBreakdown.entries()),
    quotaCooldownActive: isFirestoreQuotaCooldownActive(),
    quotaCooldownRemainingMs: getFirestoreQuotaCooldownRemainingMs(),
    recentQuotaEvents: [...recentQuotaEvents],
  };
}

declare global {
  interface Window {
    __KAMWEFLEX_FIRESTORE_DIAG__?: {
      getSnapshot: () => FirestoreDevDiagnosticsSnapshot;
      clearCooldown: () => void;
    };
  }
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  window.__KAMWEFLEX_FIRESTORE_DIAG__ = {
    getSnapshot: getFirestoreDevDiagnostics,
    clearCooldown: clearFirestoreQuotaCooldown,
  };
}

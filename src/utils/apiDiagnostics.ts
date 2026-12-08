import {
  FIREBASE_DB_ID,
  FIREBASE_PROJECT_ID,
  FIREBASE_STORAGE_BUCKET,
  auth,
  testFirestoreConnection,
} from '../firebase';
import {
  ExternalApiErrorRecord,
  getRecentExternalApiErrors,
  isProductionRuntime,
  redactSensitiveData,
} from './externalApiClient';
import { resolveApiUrl } from './apiUrl';

export type ApiDiagnosticService = 'firebase' | 'paystack' | 'spotify' | 'gemini';
export type ApiDiagnosticStatus = 'healthy' | 'unconfigured' | 'degraded' | 'error';

export interface ApiEndpointDiagnosticResult {
  service: ApiDiagnosticService;
  label: string;
  endpoint: string;
  status: ApiDiagnosticStatus;
  configured: boolean;
  reachable: boolean;
  httpStatus?: number;
  errorCode?: string;
  latencyMs: number;
  details: string;
  checkedAtIso: string;
}

export interface ApiDiagnosticsReport {
  overallStatus: 'healthy' | 'degraded' | 'error';
  environment: 'production' | 'development';
  origin: string;
  checkedAtIso: string;
  results: ApiEndpointDiagnosticResult[];
}

let lastDiagnosticsReport: ApiDiagnosticsReport | null = null;
let inFlightDiagnosticsPromise: Promise<ApiDiagnosticsReport> | null = null;

async function fetchJsonDiagnostic<T>(
  url: string,
  timeoutMs = 15_000,
  maxRetries = 2
): Promise<{
  ok: boolean;
  status: number;
  data: T | null;
  isHtmlFallback: boolean;
  latencyMs: number;
  errorText?: string;
}> {
  const startedAt = Date.now();
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    let didTimeout = false;
    const timer = globalThis.setTimeout(() => {
      didTimeout = true;
      try {
        controller.abort(
          new DOMException(`Diagnostic request timed out after ${timeoutMs}ms.`, 'TimeoutError')
        );
      } catch {
        controller.abort();
      }
    }, timeoutMs);

    try {
      const resp = await fetch(resolveApiUrl(url), {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      globalThis.clearTimeout(timer);
      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      const isHtmlFallback = contentType.includes('text/html');
      if (isHtmlFallback) {
        return {
          ok: false,
          status: resp.status,
          data: null,
          isHtmlFallback: true,
          latencyMs: Date.now() - startedAt,
          errorText: 'SPA HTML returned instead of API JSON.',
        };
      }

      let data: T | null = null;
      try {
        data = (await resp.json()) as T;
      } catch {
        data = null;
      }

      return {
        ok: resp.ok && data !== null,
        status: resp.status,
        data,
        isHtmlFallback: false,
        latencyMs: Date.now() - startedAt,
        ...(!resp.ok ? { errorText: `HTTP ${resp.status}` } : {}),
      };
    } catch (err) {
      globalThis.clearTimeout(timer);
      if (attempt < maxRetries) {
        await new Promise((resolve) =>
          globalThis.setTimeout(resolve, 600 * (attempt + 1) + Math.floor(Math.random() * 250))
        );
        continue;
      }
      const rawMsg = err instanceof Error ? err.message : String(err || 'Network error');
      const friendlyMsg =
        didTimeout || /aborted without reason/i.test(rawMsg)
          ? `Request timed out after ${timeoutMs}ms.`
          : rawMsg;
      return {
        ok: false,
        status: 0,
        data: null,
        isHtmlFallback: false,
        latencyMs: Date.now() - startedAt,
        errorText: redactSensitiveData(friendlyMsg),
      };
    }
  }

  return {
    ok: false,
    status: 0,
    data: null,
    isHtmlFallback: false,
    latencyMs: Date.now() - startedAt,
    errorText: 'Diagnostic request failed.',
  };
}

export async function checkFirebaseEndpointStatus(
  forceRecheck = false
): Promise<ApiEndpointDiagnosticResult> {
  const startedAt = Date.now();
  const checkedAtIso = new Date().toISOString();
  const hasProject = Boolean(FIREBASE_PROJECT_ID && FIREBASE_PROJECT_ID !== 'remixed-project-id');
  const hasDb = Boolean(FIREBASE_DB_ID);
  const hasBucket = Boolean(FIREBASE_STORAGE_BUCKET);
  const configured = hasProject && hasDb;

  if (!configured) {
    return {
      service: 'firebase',
      label: 'Firebase (Auth / Firestore / Storage)',
      endpoint: 'firestore.googleapis.com',
      status: 'unconfigured',
      configured: false,
      reachable: false,
      errorCode: 'KFX_FIREBASE_UNCONFIGURED',
      latencyMs: Date.now() - startedAt,
      details: 'Firebase project or database identifier is missing from client bundle.',
      checkedAtIso,
    };
  }

  try {
    const reachable = await testFirestoreConnection(forceRecheck);
    const authInitialized = Boolean(auth);
    const signedIn = Boolean(auth?.currentUser);

    return {
      service: 'firebase',
      label: 'Firebase (Auth / Firestore / Storage)',
      endpoint: `project:${FIREBASE_PROJECT_ID}`,
      status: reachable ? (authInitialized ? 'healthy' : 'degraded') : 'error',
      configured: true,
      reachable,
      errorCode: reachable ? undefined : 'KFX_FIREBASE_UNREACHABLE',
      latencyMs: Date.now() - startedAt,
      details: reachable
        ? `Firestore connected (bucket: ${hasBucket ? 'set' : 'none'}, authSession: ${
            signedIn ? 'authenticated' : 'guest'
          }).`
        : 'Firestore server probe could not reach backend or token service failed.',
      checkedAtIso,
    };
  } catch (err) {
    return {
      service: 'firebase',
      label: 'Firebase (Auth / Firestore / Storage)',
      endpoint: `project:${FIREBASE_PROJECT_ID}`,
      status: 'error',
      configured: true,
      reachable: false,
      errorCode: 'KFX_FIREBASE_DIAGNOSTIC_ERROR',
      latencyMs: Date.now() - startedAt,
      details: redactSensitiveData(err instanceof Error ? err.message : String(err)),
      checkedAtIso,
    };
  }
}

export async function checkPaystackEndpointStatus(): Promise<ApiEndpointDiagnosticResult> {
  const checkedAtIso = new Date().toISOString();
  const probe = await fetchJsonDiagnostic<{
    configured?: boolean;
    hasSecretKey?: boolean;
    hasPublicKey?: boolean;
    mode?: string;
  }>('/api/paystack/config');

  if (!probe.ok || !probe.data) {
    return {
      service: 'paystack',
      label: 'Paystack Payments API',
      endpoint: '/api/paystack/config',
      status: 'error',
      configured: false,
      reachable: false,
      httpStatus: probe.status || undefined,
      errorCode: probe.isHtmlFallback
        ? 'KFX_PAYSTACK_SPA_HTML_FALLBACK'
        : `KFX_PAYSTACK_HTTP_${probe.status || 'ERR'}`,
      latencyMs: probe.latencyMs,
      details: probe.errorText || 'Paystack config endpoint unreachable.',
      checkedAtIso,
    };
  }

  const hasSecret = Boolean(probe.data.hasSecretKey);
  const hasPublic = Boolean(probe.data.hasPublicKey);
  const mode = String(probe.data.mode || 'unconfigured');
  const fullyConfigured = hasSecret && hasPublic;
  const partiallyConfigured = Boolean(probe.data.configured) && !fullyConfigured;

  return {
    service: 'paystack',
    label: 'Paystack Payments API',
    endpoint: '/api/paystack/config',
    status: fullyConfigured ? 'healthy' : partiallyConfigured ? 'degraded' : 'unconfigured',
    configured: Boolean(probe.data.configured),
    reachable: true,
    httpStatus: probe.status,
    errorCode: fullyConfigured
      ? undefined
      : partiallyConfigured
      ? 'PAYSTACK_PARTIAL_CONFIG'
      : 'PAYSTACK_NOT_CONFIGURED',
    latencyMs: probe.latencyMs,
    details: fullyConfigured
      ? `Configured in ${mode} mode (secretKey: present, publicKey: present).`
      : partiallyConfigured
      ? `Partial config (${mode}): secretKey=${hasSecret ? 'present' : 'missing'}, publicKey=${
          hasPublic ? 'present' : 'missing'
        }.`
      : 'Paystack server credentials are not configured yet.',
    checkedAtIso,
  };
}

export async function checkSpotifyEndpointStatus(): Promise<ApiEndpointDiagnosticResult> {
  const checkedAtIso = new Date().toISOString();
  const originParam =
    typeof window !== 'undefined' && window.location?.origin
      ? `?origin=${encodeURIComponent(window.location.origin)}`
      : '';
  const probe = await fetchJsonDiagnostic<{
    configured?: boolean;
    hasClientId?: boolean;
    redirectUri?: string;
  }>(`/api/spotify/status${originParam}`);

  if (!probe.ok || !probe.data) {
    return {
      service: 'spotify',
      label: 'Spotify Web API',
      endpoint: '/api/spotify/status',
      status: 'error',
      configured: false,
      reachable: false,
      httpStatus: probe.status || undefined,
      errorCode: probe.isHtmlFallback
        ? 'KFX_SPOTIFY_SPA_HTML_FALLBACK'
        : `KFX_SPOTIFY_HTTP_${probe.status || 'ERR'}`,
      latencyMs: probe.latencyMs,
      details: probe.errorText || 'Spotify status endpoint unreachable.',
      checkedAtIso,
    };
  }

  const configured = Boolean(probe.data.configured);
  const hasClientId = Boolean(probe.data.hasClientId);

  return {
    service: 'spotify',
    label: 'Spotify Web API',
    endpoint: '/api/spotify/status',
    status: configured ? 'healthy' : hasClientId ? 'degraded' : 'unconfigured',
    configured,
    reachable: true,
    httpStatus: probe.status,
    errorCode: configured ? undefined : 'SPOTIFY_NOT_CONFIGURED',
    latencyMs: probe.latencyMs,
    details: configured
      ? `Configured (clientId: present, redirectUri: ${redactSensitiveData(
          probe.data.redirectUri || 'configured'
        )}).`
      : 'Spotify OAuth server credentials are not configured yet.',
    checkedAtIso,
  };
}

export async function checkGeminiEndpointStatus(): Promise<ApiEndpointDiagnosticResult> {
  const checkedAtIso = new Date().toISOString();
  const probe = await fetchJsonDiagnostic<{
    configured?: boolean;
    available?: boolean;
    primaryModel?: string;
  }>('/api/gemini/status');

  if (!probe.ok || !probe.data) {
    return {
      service: 'gemini',
      label: 'Gemini AI API',
      endpoint: '/api/gemini/status',
      status: 'error',
      configured: false,
      reachable: false,
      httpStatus: probe.status || undefined,
      errorCode: probe.isHtmlFallback
        ? 'KFX_GEMINI_SPA_HTML_FALLBACK'
        : `KFX_GEMINI_HTTP_${probe.status || 'ERR'}`,
      latencyMs: probe.latencyMs,
      details: probe.errorText || 'Gemini status endpoint unreachable.',
      checkedAtIso,
    };
  }

  const configured = Boolean(probe.data.configured);
  const model = String(probe.data.primaryModel || 'gemini');

  return {
    service: 'gemini',
    label: 'Gemini AI API',
    endpoint: '/api/gemini/status',
    status: configured ? 'healthy' : 'unconfigured',
    configured,
    reachable: true,
    httpStatus: probe.status,
    errorCode: configured ? undefined : 'GEMINI_NOT_CONFIGURED',
    latencyMs: probe.latencyMs,
    details: configured
      ? `Configured on server (model: ${redactSensitiveData(model)}).`
      : 'Server AI credentials are not configured in the server environment.',
    checkedAtIso,
  };
}

export function getLastApiDiagnosticsReport(): ApiDiagnosticsReport | null {
  return lastDiagnosticsReport;
}

function logDiagnosticsReportToConsole(report: ApiDiagnosticsReport): void {
  if (typeof console === 'undefined') return;
  const issueCount = report.results.filter((r) => r.status !== 'healthy').length;
  const headerBadge =
    report.overallStatus === 'healthy'
      ? 'OK'
      : report.overallStatus === 'degraded'
      ? 'DEGRADED'
      : 'ERROR';

  const title = `[Kamweflex API Diagnostics] ${headerBadge} (${report.environment}) — ${
    report.results.length - issueCount
  }/${report.results.length} healthy`;

  try {
    if (issueCount > 0 && typeof console.group === 'function') {
      console.group(title);
    } else if (typeof console.groupCollapsed === 'function') {
      console.groupCollapsed(title);
    } else {
      console.info(title);
    }

    if (typeof console.table === 'function') {
      console.table(
        report.results.map((r) => ({
          Service: r.label,
          Status: r.status.toUpperCase(),
          Configured: r.configured ? 'Yes' : 'No',
          Reachable: r.reachable ? 'Yes' : 'No',
          HTTP: r.httpStatus ?? '-',
          ErrorCode: r.errorCode || '-',
          LatencyMs: r.latencyMs,
          Details: r.details,
        }))
      );
    } else {
      for (const r of report.results) {
        console.info(`[${r.service}]`, {
          status: r.status,
          configured: r.configured,
          reachable: r.reachable,
          httpStatus: r.httpStatus,
          errorCode: r.errorCode,
          latencyMs: r.latencyMs,
          details: r.details,
        });
      }
    }

    for (const r of report.results) {
      if (r.status === 'error') {
        console.error(
          `[Kamweflex API Diagnostics] ${r.service.toUpperCase()} failure (${r.errorCode || 'ERR'}): ${r.details}`
        );
      } else if (r.status === 'unconfigured' || r.status === 'degraded') {
        console.warn(
          `[Kamweflex API Diagnostics] ${r.service.toUpperCase()} ${r.status} (${
            r.errorCode || 'WARN'
          }): ${r.details}`
        );
      }
    }

    if (typeof console.groupEnd === 'function') {
      console.groupEnd();
    }
  } catch {
    // Never throw from console diagnostics
  }
}

/**
 * Checks all configured API endpoints (Firebase, Paystack, Spotify, Gemini) and logs
 * a secret-free diagnostic summary to the browser console for deployment troubleshooting.
 */
export async function runApiDiagnostics(options?: {
  forceFirebaseRecheck?: boolean;
  quiet?: boolean;
}): Promise<ApiDiagnosticsReport> {
  if (inFlightDiagnosticsPromise && !options?.forceFirebaseRecheck) {
    return inFlightDiagnosticsPromise;
  }

  const task = (async (): Promise<ApiDiagnosticsReport> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const checkedAtIso = new Date().toISOString();
      const offlineReport: ApiDiagnosticsReport = {
        overallStatus: 'degraded',
        environment: isProductionRuntime() ? 'production' : 'development',
        origin:
          typeof window !== 'undefined' && window.location?.origin
            ? window.location.origin
            : 'server',
        checkedAtIso,
        results: [
          {
            service: 'firebase',
            label: 'Firebase (Auth / Firestore / Storage)',
            endpoint: `project:${FIREBASE_PROJECT_ID}`,
            status: 'degraded',
            configured: Boolean(FIREBASE_PROJECT_ID && FIREBASE_DB_ID),
            reachable: false,
            errorCode: 'KFX_OFFLINE',
            latencyMs: 0,
            details: 'Device is offline; using local Kamweflex cache.',
            checkedAtIso,
          },
          {
            service: 'paystack',
            label: 'Paystack Payments API',
            endpoint: '/api/paystack/config',
            status: 'degraded',
            configured: false,
            reachable: false,
            errorCode: 'KFX_OFFLINE',
            latencyMs: 0,
            details: 'Device is offline.',
            checkedAtIso,
          },
          {
            service: 'spotify',
            label: 'Spotify Web API',
            endpoint: '/api/spotify/status',
            status: 'degraded',
            configured: false,
            reachable: false,
            errorCode: 'KFX_OFFLINE',
            latencyMs: 0,
            details: 'Device is offline.',
            checkedAtIso,
          },
          {
            service: 'gemini',
            label: 'Gemini AI API',
            endpoint: '/api/gemini/status',
            status: 'degraded',
            configured: false,
            reachable: false,
            errorCode: 'KFX_OFFLINE',
            latencyMs: 0,
            details: 'Device is offline.',
            checkedAtIso,
          },
        ],
      };
      lastDiagnosticsReport = offlineReport;
      return offlineReport;
    }

    // Warm server connection before running endpoint probes so cold boots & Vite transforms do not contend on HTTP/1.1 slots
    await fetchJsonDiagnostic<{ ok?: boolean }>('/api/ping', 10_000, 1).catch(() => null);

    const firebasePromise = checkFirebaseEndpointStatus(Boolean(options?.forceFirebaseRecheck));
    const paystack = await checkPaystackEndpointStatus();
    const spotify = await checkSpotifyEndpointStatus();
    const gemini = await checkGeminiEndpointStatus();
    const firebase = await firebasePromise;

    const results: ApiEndpointDiagnosticResult[] = [firebase, paystack, spotify, gemini];
    const hasError = results.some((r) => r.status === 'error');
    const hasDegraded = results.some((r) => r.status === 'degraded' || r.status === 'unconfigured');

    const report: ApiDiagnosticsReport = {
      overallStatus: hasError ? 'error' : hasDegraded ? 'degraded' : 'healthy',
      environment: isProductionRuntime() ? 'production' : 'development',
      origin:
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : 'server',
      checkedAtIso: new Date().toISOString(),
      results,
    };

    lastDiagnosticsReport = report;
    if (!options?.quiet) {
      logDiagnosticsReportToConsole(report);
    }
    return report;
  })().finally(() => {
    inFlightDiagnosticsPromise = null;
  });

  inFlightDiagnosticsPromise = task;
  return task;
}

declare global {
  interface Window {
    __kamweflexDiagnostics?: {
      runApiDiagnostics: (opts?: {
        forceFirebaseRecheck?: boolean;
        quiet?: boolean;
      }) => Promise<ApiDiagnosticsReport>;
      getLastReport: () => ApiDiagnosticsReport | null;
      getRecentApiErrors: () => ExternalApiErrorRecord[];
    };
  }
}

if (typeof window !== 'undefined') {
  window.__kamweflexDiagnostics = {
    runApiDiagnostics,
    getLastReport: getLastApiDiagnosticsReport,
    getRecentApiErrors: getRecentExternalApiErrors,
  };
}

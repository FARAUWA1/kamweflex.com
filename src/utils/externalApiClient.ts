import { sanitizeKamweflexText } from '../firebase';
import { resolveApiUrl } from './apiUrl';

export type ExternalApiService =
  | 'firebase'
  | 'paystack'
  | 'spotify'
  | 'gemini'
  | 'sync_room'
  | 'analytics'
  | 'streams'
  | 'notifications'
  | 'lyrics'
  | 'admin'
  | 'media'
  | 'external';

export interface ExternalApiErrorRecord {
  id: string;
  timestampIso: string;
  service: ExternalApiService;
  endpoint: string;
  method: string;
  errorCode: string;
  httpStatus?: number;
  message: string;
  environment: 'production' | 'development';
}

export interface ExternalApiCallOptions {
  service: ExternalApiService;
  operationLabel?: string;
  fetchInit?: RequestInit;
  timeoutMs?: number;
  retries?: number;
  expectJson?: boolean;
  /**
   * Controls whether a non-intrusive toast notification is displayed when this call fails.
   * Defaults to true in production (`import.meta.env.PROD`).
   */
  notifyOnError?: boolean;
  /**
   * Optional override for user-facing toast text when a failure occurs.
   */
  userErrorMessage?: string;
  /**
   * Optional toast tone (defaults to 'warning' for non-blocking background/degraded calls, 'error' otherwise).
   */
  toastTone?: 'warning' | 'error';
  /**
   * Optional cooldown window in ms before showing another toast for the same service+errorCode.
   */
  toastCooldownMs?: number;
  /**
   * HTTP status codes that should still be returned cleanly to the caller without triggering
   * a generic API-failure toast (e.g., validation 400/401/403 handled inline by the caller).
   */
  handledHttpStatuses?: number[];
  /**
   * When true, non-blocking background telemetry/heartbeat failures log a warning
   * (`[Kamweflex API Notice]`) instead of `console.error('[Kamweflex API Boundary]', ...)`.
   */
  suppressConsoleError?: boolean;
}

export interface ExternalApiCallResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T | null;
  errorCode?: string;
  errorMessage?: string;
  isHtmlFallback?: boolean;
  isNetworkError?: boolean;
  isTimeout?: boolean;
  latencyMs: number;
}

export type ExternalApiErrorHandler = (
  record: ExternalApiErrorRecord,
  context: {
    operationLabel?: string;
    userErrorMessage?: string;
    toastTone: 'warning' | 'error';
    notifyUser: boolean;
    toastCooldownMs: number;
  }
) => void;

const MAX_RECENT_API_ERRORS = 50;
const recentApiErrors: ExternalApiErrorRecord[] = [];
const errorHandlers = new Set<ExternalApiErrorHandler>();

export function isProductionRuntime(): boolean {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env) {
      return Boolean(import.meta.env.PROD);
    }
  } catch {
    // ignore non-Vite environments
  }
  return typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
}

/**
 * Redacts API keys, bearer tokens, secrets, and credential query parameters before logging.
 */
export function redactSensitiveData(raw: string): string {
  if (!raw) return '';
  return String(raw)
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(new RegExp(`\\b(${['sk', 'pk'].map((p) => `${p}_live|${p}_test`).join('|')})_[A-Za-z0-9]{6,}`, 'g'), '$1_[REDACTED]')
    .replace(new RegExp(`\\b${['AI', 'za'].join('')}[0-9A-Za-z\\-_]{12,}`, 'g'), 'AIza[REDACTED]')
    .replace(
      /([?&](?:key|apiKey|api_key|token|access_token|secret|client_secret|authorization)=)[^&\s]+/gi,
      '$1[REDACTED]'
    )
    .replace(
      /("(?:apiKey|api_key|secret|secretKey|clientSecret|accessToken|refreshToken|token|authorization)"\s*:\s*")[^"]+(")/gi,
      '$1[REDACTED]$2'
    )
    .slice(0, 600);
}

export function sanitizeEndpointForLogs(url: string): string {
  if (!url) return 'unknown';
  try {
    const base =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://kamweflex.local';
    const parsed = new URL(url, base);
    return redactSensitiveData(`${parsed.pathname}${parsed.search ? '?[params]' : ''}`);
  } catch {
    return redactSensitiveData(url.split('?')[0] || url);
  }
}

export function deriveExternalApiErrorCode(
  service: ExternalApiService,
  details: {
    backendCode?: unknown;
    httpStatus?: number;
    isTimeout?: boolean;
    isNetworkError?: boolean;
    isOffline?: boolean;
    isHtmlFallback?: boolean;
    isJsonParseError?: boolean;
  }
): string {
  const svc = service.toUpperCase().replace(/[^A-Z0-9_]/g, '_');

  if (typeof details.backendCode === 'string' && details.backendCode.trim()) {
    const cleanBackendCode = details.backendCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_.-]/g, '_')
      .slice(0, 48);
    if (cleanBackendCode) return cleanBackendCode;
  }

  if (details.isOffline) return `KFX_${svc}_OFFLINE`;
  if (details.isTimeout) return `KFX_${svc}_TIMEOUT`;
  if (details.isHtmlFallback) return `KFX_${svc}_SPA_HTML_FALLBACK`;
  if (details.isJsonParseError) return `KFX_${svc}_INVALID_JSON`;
  if (details.isNetworkError) return `KFX_${svc}_NETWORK_ERROR`;

  const status = details.httpStatus;
  if (typeof status === 'number' && status > 0) {
    if (status === 401) return `KFX_${svc}_UNAUTHORIZED_401`;
    if (status === 403) return `KFX_${svc}_FORBIDDEN_403`;
    if (status === 404) return `KFX_${svc}_NOT_FOUND_404`;
    if (status === 429) return `KFX_${svc}_RATE_LIMIT_429`;
    if (status === 502) return `KFX_${svc}_BAD_GATEWAY_502`;
    if (status === 503) return `KFX_${svc}_UNAVAILABLE_503`;
    if (status === 504) return `KFX_${svc}_GATEWAY_TIMEOUT_504`;
    return `KFX_${svc}_HTTP_${status}`;
  }

  return `KFX_${svc}_UNKNOWN_ERROR`;
}

export function registerExternalApiErrorHandler(handler: ExternalApiErrorHandler): () => void {
  errorHandlers.add(handler);
  return () => {
    errorHandlers.delete(handler);
  };
}

export function getRecentExternalApiErrors(): ExternalApiErrorRecord[] {
  return [...recentApiErrors];
}

export function recordExternalApiError(
  input: Omit<ExternalApiErrorRecord, 'id' | 'timestampIso' | 'environment'>,
  notifyContext?: {
    operationLabel?: string;
    userErrorMessage?: string;
    toastTone?: 'warning' | 'error';
    notifyUser?: boolean;
    toastCooldownMs?: number;
    suppressConsoleError?: boolean;
  }
): ExternalApiErrorRecord {
  const env: 'production' | 'development' = isProductionRuntime() ? 'production' : 'development';
  const record: ExternalApiErrorRecord = {
    id: `apierr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestampIso: new Date().toISOString(),
    service: input.service,
    endpoint: sanitizeEndpointForLogs(input.endpoint),
    method: (input.method || 'GET').toUpperCase(),
    errorCode: input.errorCode,
    ...(typeof input.httpStatus === 'number' && input.httpStatus > 0
      ? { httpStatus: input.httpStatus }
      : {}),
    message: redactSensitiveData(input.message || 'External API request failed.'),
    environment: env,
  };

  recentApiErrors.push(record);
  if (recentApiErrors.length > MAX_RECENT_API_ERRORS) {
    recentApiErrors.splice(0, recentApiErrors.length - MAX_RECENT_API_ERRORS);
  }

  // Structured internal tracking log without exposing secrets or tokens
  const logPayload = {
    errorCode: record.errorCode,
    service: record.service,
    endpoint: record.endpoint,
    method: record.method,
    httpStatus: record.httpStatus ?? null,
    environment: record.environment,
    message: record.message,
    timestampIso: record.timestampIso,
  };
  if (notifyContext?.suppressConsoleError) {
    console.warn('[Kamweflex API Notice]', logPayload);
  } else {
    console.error('[Kamweflex API Boundary]', logPayload);
  }

  const shouldNotify =
    notifyContext?.notifyUser !== undefined ? notifyContext.notifyUser : env === 'production';

  for (const handler of errorHandlers) {
    try {
      handler(record, {
        operationLabel: notifyContext?.operationLabel,
        userErrorMessage: notifyContext?.userErrorMessage,
        toastTone: notifyContext?.toastTone || 'warning',
        notifyUser: shouldNotify,
        toastCooldownMs: notifyContext?.toastCooldownMs ?? 25_000,
      });
    } catch {
      // Never allow telemetry listeners to crash application state
    }
  }

  return record;
}

export function buildNonIntrusiveApiToastMessage(
  record: ExternalApiErrorRecord,
  operationLabel?: string,
  customMessage?: string
): string {
  if (customMessage) {
    return sanitizeKamweflexText(`${customMessage} (${record.errorCode})`);
  }
  const label = operationLabel || 'Service connection';
  return sanitizeKamweflexText(
    `${label} could not be completed right now (${record.errorCode}). Please try again shortly.`
  );
}

/**
 * Centralized resilient API boundary for external/backend calls.
 * Normalizes HTTP errors, timeouts, offline failures, and accidental SPA HTML fallbacks,
 * tracks internal error codes without exposing secrets, and triggers error boundary handlers.
 */
export async function executeExternalApiCall<T = unknown>(
  url: string,
  options: ExternalApiCallOptions
): Promise<ExternalApiCallResult<T>> {
  const startedAt = Date.now();
  const method = (options.fetchInit?.method || 'GET').toUpperCase();
  const timeoutMs = Math.max(1500, options.timeoutMs ?? 15_000);
  const expectJson = options.expectJson !== false;
  const prod = isProductionRuntime();
  const notifyUser = options.notifyOnError !== undefined ? options.notifyOnError : prod;
  const suppressConsoleError = Boolean(options.suppressConsoleError);

  const isOffline =
    typeof navigator !== 'undefined' && navigator.onLine === false;
  if (isOffline) {
    const errorCode = deriveExternalApiErrorCode(options.service, { isOffline: true });
    const message = 'Device appears offline; external API call skipped.';
    recordExternalApiError(
      {
        service: options.service,
        endpoint: url,
        method,
        errorCode,
        message,
      },
      {
        operationLabel: options.operationLabel,
        userErrorMessage: options.userErrorMessage,
        toastTone: options.toastTone || 'warning',
        notifyUser,
        toastCooldownMs: options.toastCooldownMs,
        suppressConsoleError,
      }
    );
    return {
      ok: false,
      status: 0,
      data: null,
      errorCode,
      errorMessage: message,
      isNetworkError: true,
      latencyMs: Date.now() - startedAt,
    };
  }

  const maxRetries = Math.max(
    0,
    Math.min(2, options.retries ?? (method === 'GET' ? 1 : 0))
  );

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const existingSignal = options.fetchInit?.signal;
    const onExternalAbort = () => {
      try {
        controller.abort((existingSignal as { reason?: unknown })?.reason);
      } catch {
        controller.abort();
      }
    };
    if (existingSignal) {
      if (existingSignal.aborted) {
        onExternalAbort();
      } else {
        existingSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    let didTimeout = false;
    const timerId = globalThis.setTimeout(() => {
      didTimeout = true;
      try {
        controller.abort(
          new DOMException(`Request timed out after ${timeoutMs}ms.`, 'TimeoutError')
        );
      } catch {
        controller.abort();
      }
    }, timeoutMs);

    try {
      const resp = await fetch(resolveApiUrl(url), {
        ...options.fetchInit,
        signal: controller.signal,
      });
      globalThis.clearTimeout(timerId);
      if (existingSignal) existingSignal.removeEventListener('abort', onExternalAbort);

      const contentType = (resp.headers.get('content-type') || '').toLowerCase();
      const isHtmlFallback = expectJson && contentType.includes('text/html');

      if (isHtmlFallback) {
        const errorCode = deriveExternalApiErrorCode(options.service, {
          httpStatus: resp.status,
          isHtmlFallback: true,
        });
        const message =
          'Received HTML instead of JSON API response (check Serverless /api/* rewrite configuration).';
        recordExternalApiError(
          {
            service: options.service,
            endpoint: url,
            method,
            httpStatus: resp.status,
            errorCode,
            message,
          },
          {
            operationLabel: options.operationLabel,
            userErrorMessage: options.userErrorMessage,
            toastTone: options.toastTone || 'warning',
            notifyUser,
            toastCooldownMs: options.toastCooldownMs,
            suppressConsoleError,
          }
        );
        return {
          ok: false,
          status: resp.status,
          data: null,
          errorCode,
          errorMessage: message,
          isHtmlFallback: true,
          latencyMs: Date.now() - startedAt,
        };
      }

      let parsedData: T | null = null;
      let jsonParseFailed = false;
      let rawText = '';
      if (expectJson) {
        rawText = await resp.text();
        if (rawText.trim()) {
          try {
            parsedData = JSON.parse(rawText) as T;
          } catch {
            if (resp.ok) {
              jsonParseFailed = true;
            }
          }
        }
      }

      if (jsonParseFailed) {
        if (method === 'GET' && attempt < maxRetries) {
          await new Promise((resolve) =>
            globalThis.setTimeout(resolve, 650 + Math.round(Math.random() * 350))
          );
          continue;
        }
        const errorCode = deriveExternalApiErrorCode(options.service, {
          httpStatus: resp.status,
          isJsonParseError: true,
        });
        const message = 'API returned malformed JSON response.';
        recordExternalApiError(
          {
            service: options.service,
            endpoint: url,
            method,
            httpStatus: resp.status,
            errorCode,
            message,
          },
          {
            operationLabel: options.operationLabel,
            userErrorMessage: options.userErrorMessage,
            toastTone: options.toastTone || 'warning',
            notifyUser,
            toastCooldownMs: options.toastCooldownMs,
            suppressConsoleError,
          }
        );
        return {
          ok: false,
          status: resp.status,
          data: null,
          errorCode,
          errorMessage: message,
          latencyMs: Date.now() - startedAt,
        };
      }

      if (!resp.ok) {
        const payloadRecord =
          parsedData && typeof parsedData === 'object'
            ? (parsedData as Record<string, unknown>)
            : {};
        const isVercelInvocationFailure = /FUNCTION_INVOCATION_FAILED/i.test(rawText);
        const svcPrefix = options.service.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
        const backendMsg =
          typeof payloadRecord.error === 'string'
            ? payloadRecord.error
            : typeof payloadRecord.message === 'string'
            ? payloadRecord.message
            : isVercelInvocationFailure
            ? `Serverless function invocation failed (HTTP ${resp.status}).`
            : rawText.trim()
            ? rawText.trim().slice(0, 220)
            : `HTTP ${resp.status} response from ${options.service} endpoint.`;
        const errorCode = deriveExternalApiErrorCode(options.service, {
          backendCode:
            payloadRecord.code ??
            payloadRecord.errorCode ??
            (isVercelInvocationFailure ? `KFX_${svcPrefix}_FUNCTION_FAILED` : undefined),
          httpStatus: resp.status,
        });

        const isHandledStatus = Boolean(
          options.handledHttpStatuses && options.handledHttpStatuses.includes(resp.status)
        );

        recordExternalApiError(
          {
            service: options.service,
            endpoint: url,
            method,
            httpStatus: resp.status,
            errorCode,
            message: backendMsg,
          },
          {
            operationLabel: options.operationLabel,
            userErrorMessage: options.userErrorMessage,
            toastTone: options.toastTone || (resp.status >= 500 ? 'error' : 'warning'),
            notifyUser: isHandledStatus ? false : notifyUser,
            toastCooldownMs: options.toastCooldownMs,
            suppressConsoleError: isHandledStatus ? true : suppressConsoleError,
          }
        );

        return {
          ok: false,
          status: resp.status,
          data: parsedData,
          errorCode,
          errorMessage: redactSensitiveData(backendMsg),
          latencyMs: Date.now() - startedAt,
        };
      }

      return {
        ok: true,
        status: resp.status,
        data: parsedData,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      globalThis.clearTimeout(timerId);
      if (existingSignal) existingSignal.removeEventListener('abort', onExternalAbort);

      const wasCallerAborted = Boolean(existingSignal?.aborted);
      if (wasCallerAborted) {
        return {
          ok: false,
          status: 0,
          data: null,
          errorCode: deriveExternalApiErrorCode(options.service, { isNetworkError: false }),
          errorMessage: 'Request cancelled.',
          latencyMs: Date.now() - startedAt,
        };
      }

      if (attempt < maxRetries) {
        await new Promise((resolve) =>
          globalThis.setTimeout(resolve, 900 + Math.round(Math.random() * 400))
        );
        continue;
      }

      const rawErrMsg = err instanceof Error ? err.message : String(err || 'Network request failed');
      const isTimeout =
        didTimeout ||
        (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError'));
      const errMsg = isTimeout ? `Request timed out after ${timeoutMs}ms.` : rawErrMsg;
      const errorCode = deriveExternalApiErrorCode(options.service, {
        isTimeout,
        isNetworkError: !isTimeout,
      });

      recordExternalApiError(
        {
          service: options.service,
          endpoint: url,
          method,
          errorCode,
          message: errMsg,
        },
        {
          operationLabel: options.operationLabel,
          userErrorMessage: options.userErrorMessage,
          toastTone: options.toastTone || 'warning',
          notifyUser,
          toastCooldownMs: options.toastCooldownMs,
          suppressConsoleError,
        }
      );

      return {
        ok: false,
        status: 0,
        data: null,
        errorCode,
        errorMessage: redactSensitiveData(errMsg),
        isNetworkError: !isTimeout,
        isTimeout,
        latencyMs: Date.now() - startedAt,
      };
    }
  }

  return {
    ok: false,
    status: 0,
    data: null,
    errorCode: deriveExternalApiErrorCode(options.service, { isNetworkError: true }),
    errorMessage: 'Request failed.',
    isNetworkError: true,
    latencyMs: Date.now() - startedAt,
  };
}

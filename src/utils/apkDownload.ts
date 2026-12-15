import { resolveApiUrl } from './apiUrl';

export interface AndroidApkServerInfo {
  ok?: boolean;
  available?: boolean;
  source?: string;
  downloadPath?: string;
  apiDownloadPath?: string;
  externalUrl?: string;
  fileName?: string;
  sizeBytes?: number;
  updatedAt?: string | null;
  versionName?: string;
  versionCode?: number;
  compiledVersionName?: string;
  compiledVersionCode?: number;
  binaryBuildPending?: boolean;
  sha256?: string | null;
}

export const OFFICIAL_GITHUB_RELEASE_APK_URL =
  'https://github.com/FARAUWA1/kamweflex.com/releases/latest/download/Kamweflex-Android.apk';

export function isExplicitExternalApkUrl(url?: string | null): boolean {
  const clean = String(url || '').trim();
  return /^https?:\/\//i.test(clean);
}

export function isLocalApkPath(url?: string | null): boolean {
  const clean = String(url || '').trim();
  return (
    clean.includes('/kamweflex.apk') ||
    clean.includes('/api/android-apk/download')
  );
}

/**
 * Verifies a URL actually serves a binary payload and not Firebase Hosting's SPA index.html fallback.
 */
export async function probeApkBinaryAvailable(url: string): Promise<boolean> {
  if (!url) return false;
  try {
    const resolved = url.startsWith('/') ? resolveApiUrl(url) : url;
    const response = await fetch(resolved, { method: 'HEAD', cache: 'no-store' });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    return (
      response.ok &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/json')
    );
  } catch {
    return false;
  }
}

/**
 * Resolves the active signed Android APK URL for all dashboard & footer buttons.
 * Honors explicit Admin external URL overrides in `masterControls.androidApkUrl` when set,
 * uses `serverInfo.externalUrl` when static hosting omits `/kamweflex.apk`,
 * and otherwise routes cleanly to local/Express `/kamweflex.apk`.
 */
export function resolveDashboardApkUrl(
  customMasterUrl?: string | null,
  serverInfo?: AndroidApkServerInfo | null
): string {
  const custom = String(customMasterUrl || '').trim();
  if (isExplicitExternalApkUrl(custom)) {
    return custom;
  }
  const hasExternalFallback = isExplicitExternalApkUrl(serverInfo?.externalUrl);
  if (serverInfo?.available === false) {
    return hasExternalFallback ? String(serverInfo?.externalUrl).trim() : '';
  }
  if (
    hasExternalFallback &&
    (!custom || isLocalApkPath(custom)) &&
    (serverInfo?.source === 'external_url' || Boolean(serverInfo?.binaryBuildPending))
  ) {
    return String(serverInfo?.externalUrl).trim();
  }
  if (custom && custom.startsWith('/')) {
    return resolveApiUrl(custom);
  }
  const preferredPath = serverInfo?.downloadPath?.trim();
  if (preferredPath) {
    return preferredPath.startsWith('/') ? resolveApiUrl(preferredPath) : preferredPath;
  }
  if (hasExternalFallback) {
    return String(serverInfo?.externalUrl).trim();
  }
  return serverInfo ? resolveApiUrl('/kamweflex.apk') : OFFICIAL_GITHUB_RELEASE_APK_URL;
}

export function formatApkSizeMb(sizeBytes?: number | null): string {
  if (!sizeBytes || !Number.isFinite(sizeBytes) || sizeBytes <= 0) return '';
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function fetchAndroidApkInfo(): Promise<AndroidApkServerInfo | null> {
  const apiEndpoint = resolveApiUrl('/api/android-apk/info');
  try {
    const response = await fetch(apiEndpoint, { cache: 'no-store' });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (response.ok && !contentType.includes('text/html')) {
      const data = (await response.json()) as AndroidApkServerInfo;
      if (data && (data.ok || data.available || data.versionName)) {
        return {
          ...data,
          ok: true,
          available: Boolean(data.available ?? true),
          downloadPath: data.downloadPath || '/kamweflex.apk',
        };
      }
    }
  } catch {
    // Fall back to static manifest when running on Firebase Hosting without Express API
  }

  try {
    const response = await fetch('/apk-info.json', { cache: 'no-store' });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (response.ok && !contentType.includes('text/html')) {
      const data = (await response.json()) as AndroidApkServerInfo;
      if (data && (data.ok || data.versionName)) {
        const downloadPath = data.downloadPath || '/kamweflex.apk';
        const localBinaryReachable = await probeApkBinaryAvailable(downloadPath);
        const externalUrl = String(data.externalUrl || '').trim();
        const available = localBinaryReachable || isExplicitExternalApkUrl(externalUrl);
        return {
          ...data,
          ok: true,
          available,
          source: localBinaryReachable ? 'local_apk' : externalUrl ? 'external_url' : 'excluded_from_static_hosting',
          downloadPath,
          externalUrl,
        };
      }
    }
  } catch {
    // No static apk-info.json available
  }

  return null;
}

export function isRunningInsideIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/**
 * Triggers a reliable APK download in both top-level browser tabs and embedded preview iframes,
 * while guarding against accidentally saving Firebase Hosting's SPA index.html as an .apk file.
 */
export async function downloadAndroidApkFile(
  apkUrl: string,
  fileName = 'Kamweflex-Android.apk'
): Promise<'blob' | 'anchor' | 'unavailable'> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return 'anchor';
  }
  if (!apkUrl || !apkUrl.trim()) {
    return 'unavailable';
  }

  const normalizedUrl = apkUrl.startsWith('/') ? resolveApiUrl(apkUrl) : apkUrl;
  const triggerAnchor = (href: string) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = fileName;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => {
      link.remove();
    }, 1500);
  };

  const canFetchSameOrigin =
    normalizedUrl.startsWith('/') ||
    normalizedUrl.startsWith(window.location.origin);

  const tryFetchApkBlob = async (candidateUrl: string): Promise<'blob' | 'unavailable'> => {
    const response = await fetch(candidateUrl, { cache: 'no-store' });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!response.ok || contentType.includes('text/html') || contentType.includes('application/json')) {
      return 'unavailable';
    }
    const rawBlob = await response.blob();
    if (rawBlob.size > 1024) {
      const apkBlob =
        rawBlob.type === 'application/vnd.android.package-archive'
          ? rawBlob
          : new Blob([rawBlob], { type: 'application/vnd.android.package-archive' });
      const blobUrl = URL.createObjectURL(apkBlob);
      triggerAnchor(blobUrl);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      return 'blob';
    }
    return 'unavailable';
  };

  if (canFetchSameOrigin) {
    try {
      const firstAttempt = await tryFetchApkBlob(normalizedUrl);
      if (firstAttempt === 'blob') {
        return 'blob';
      }
      const alternatePath = normalizedUrl.endsWith('/kamweflex.apk')
        ? resolveApiUrl('/api/android-apk/download')
        : normalizedUrl.endsWith('/api/android-apk/download')
          ? resolveApiUrl('/kamweflex.apk')
          : '';
      if (alternatePath && alternatePath !== normalizedUrl) {
        const fallbackAttempt = await tryFetchApkBlob(alternatePath);
        if (fallbackAttempt === 'blob') {
          return 'blob';
        }
      }
      triggerAnchor(OFFICIAL_GITHUB_RELEASE_APK_URL);
      return 'anchor';
    } catch {
      // Fall through to native anchor download
    }
  }

  triggerAnchor(normalizedUrl);
  return 'anchor';
}

export interface AdminApkServerInfo {
  ok?: boolean;
  available?: boolean;
  source?: string;
  downloadPath?: string;
  fileName?: string;
  packageName?: string;
  sizeBytes?: number;
  updatedAt?: string | null;
  versionName?: string;
  versionCode?: number;
  sha256?: string | null;
  releaseTag?: string | null;
  githubAccessConfigured?: boolean;
}

export type AdminApkDownloadOutcome =
  | 'downloaded'
  | 'unauthorized'
  | 'not_built'
  | 'error';

/**
 * Fetches metadata for the Admin-only Kamweflex-Admin.apk using the caller's Firebase ID token.
 * Returns null if the caller is unauthenticated or not a verified administrator.
 */
export async function fetchAdminApkInfo(
  getAuthHeaders: (extra?: Record<string, string>) => Promise<Record<string, string>>
): Promise<AdminApkServerInfo | null> {
  try {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) return null;
    const response = await fetch(resolveApiUrl('/api/admin/android-admin-apk/info'), {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!response.ok || contentType.includes('text/html')) {
      return null;
    }
    const data = (await response.json()) as AdminApkServerInfo;
    if (data && data.ok) {
      return {
        ...data,
        downloadPath: data.downloadPath || '/api/admin/android-admin-apk/download',
        fileName: data.fileName || 'Kamweflex-Admin.apk',
        packageName: data.packageName || 'com.kamweflex.admin',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export interface AdminApkDownloadResult {
  outcome: AdminApkDownloadOutcome;
  code?: string;
  message?: string;
  status?: number;
}

/**
 * Downloads Kamweflex-Admin.apk strictly with an authenticated Admin Firebase Bearer token
 * and returns granular diagnostic info if the download is unavailable.
 */
export async function downloadAdminOnlyApkDetailed(
  getAuthHeaders: (extra?: Record<string, string>) => Promise<Record<string, string>>,
  fileName = 'Kamweflex-Admin.apk'
): Promise<AdminApkDownloadResult> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { outcome: 'error', message: 'Browser environment required.' };
  }
  try {
    const headers = await getAuthHeaders();
    if (!headers.Authorization) {
      return { outcome: 'unauthorized', code: 'UNAUTHORIZED', message: 'Administrator sign-in required.' };
    }
    const endpoint = resolveApiUrl('/api/admin/android-admin-apk/download');
    const response = await fetch(endpoint, {
      method: 'GET',
      headers,
      cache: 'no-store',
    });
    if (response.status === 401 || response.status === 403) {
      const errBody = (await response.json().catch(() => null)) as { code?: string; error?: string } | null;
      return {
        outcome: 'unauthorized',
        status: response.status,
        code: errBody?.code,
        message: errBody?.error,
      };
    }
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      !response.ok ||
      contentType.includes('text/html') ||
      contentType.includes('application/json')
    ) {
      const errBody = contentType.includes('application/json')
        ? ((await response.json().catch(() => null)) as { code?: string; error?: string; message?: string } | null)
        : null;
      const errMsg = errBody?.error || errBody?.message;
      if (response.status === 501) {
        return {
          outcome: 'error',
          status: 501,
          code: errBody?.code || 'ROUTE_NOT_MIGRATED',
          message: 'Update server needs redeployment (Cloudflare Worker missing Admin APK route). Push to GitHub to run Deploy KamweFlex Cloudflare API Worker.',
        };
      }
      if (response.status === 404 || response.status === 502 || response.status === 503) {
        return {
          outcome: 'not_built',
          status: response.status,
          code: errBody?.code,
          message: errMsg,
        };
      }
      return { outcome: 'error', status: response.status, code: errBody?.code, message: errMsg };
    }
    const rawBlob = await response.blob();
    if (rawBlob.size <= 1024) {
      return { outcome: 'not_built', message: 'Empty Admin APK payload returned.' };
    }
    const apkBlob =
      rawBlob.type === 'application/vnd.android.package-archive'
        ? rawBlob
        : new Blob([rawBlob], { type: 'application/vnd.android.package-archive' });
    const blobUrl = URL.createObjectURL(apkBlob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    window.setTimeout(() => {
      link.remove();
      URL.revokeObjectURL(blobUrl);
    }, 60_000);
    return { outcome: 'downloaded' };
  } catch (err: any) {
    return { outcome: 'error', message: err?.message || 'Network request failed.' };
  }
}

/**
 * Downloads Kamweflex-Admin.apk strictly with an authenticated Admin Firebase Bearer token.
 * Never exposes or redirects to any unauthenticated public URL.
 */
export async function downloadAdminOnlyApkFile(
  getAuthHeaders: (extra?: Record<string, string>) => Promise<Record<string, string>>,
  fileName = 'Kamweflex-Admin.apk'
): Promise<AdminApkDownloadOutcome> {
  const result = await downloadAdminOnlyApkDetailed(getAuthHeaders, fileName);
  return result.outcome;
}


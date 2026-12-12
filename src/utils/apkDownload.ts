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
    serverInfo?.source === 'external_url' &&
    hasExternalFallback &&
    (!custom || isLocalApkPath(custom))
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

  if (canFetchSameOrigin || isRunningInsideIframe()) {
    try {
      const firstAttempt = await tryFetchApkBlob(normalizedUrl);
      if (firstAttempt === 'blob') {
        return 'blob';
      }
      if (canFetchSameOrigin) {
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
      }
    } catch {
      // Cross-origin custom URL: fall through to native browser anchor download
    }
  }

  triggerAnchor(normalizedUrl);
  return 'anchor';
}

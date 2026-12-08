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
  versionName?: string;
  versionCode?: number;
  sha256?: string | null;
}

/**
 * Resolves the active signed Android APK URL for all dashboard & footer buttons.
 * Honors explicit Admin overrides in `masterControls.androidApkUrl` when set,
 * otherwise routes cleanly to the compiled signed `/kamweflex.apk` binary.
 */
export function resolveDashboardApkUrl(
  customMasterUrl?: string | null,
  serverInfo?: AndroidApkServerInfo | null
): string {
  const custom = String(customMasterUrl || '').trim();
  if (custom && /^(https?:\/\/|\/)/i.test(custom)) {
    return custom.startsWith('/') ? resolveApiUrl(custom) : custom;
  }
  if (serverInfo?.available === false && serverInfo.externalUrl) {
    return serverInfo.externalUrl;
  }
  const preferredPath = serverInfo?.downloadPath?.trim() || '/kamweflex.apk';
  return preferredPath.startsWith('/') ? resolveApiUrl(preferredPath) : preferredPath;
}

export function formatApkSizeMb(sizeBytes?: number | null): string {
  if (!sizeBytes || !Number.isFinite(sizeBytes) || sizeBytes <= 0) return '';
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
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
 * Triggers a reliable APK download in both top-level browser tabs and embedded preview iframes.
 */
export async function downloadAndroidApkFile(
  apkUrl: string,
  fileName = 'Kamweflex-Android.apk'
): Promise<'blob' | 'anchor'> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return 'anchor';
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

  // Same-origin or CORS-enabled binary fetch creates a real blob URL so even sandboxed
  // preview iframes reliably download the `.apk` instead of getting blocked.
  const canFetchSameOrigin =
    normalizedUrl.startsWith('/') ||
    normalizedUrl.startsWith(window.location.origin);

  if (canFetchSameOrigin || isRunningInsideIframe()) {
    try {
      const response = await fetch(normalizedUrl, { cache: 'no-store' });
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (response.ok && !contentType.includes('text/html')) {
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
      }
    } catch {
      // Cross-origin custom URL or network notice: fall through to native anchor download
    }
  }

  triggerAnchor(normalizedUrl);
  return 'anchor';
}

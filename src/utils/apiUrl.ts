/**
 * Resolves backend API URLs across Firebase Hosting (https://kamweflex-bf4ae.web.app),
 * local Express dev, custom domains, and optional external API origins.
 */
export const FIREBASE_HOSTING_ORIGIN = 'https://kamweflex-bf4ae.web.app';

export function isFirebaseHostingRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host === 'kamweflex-bf4ae.web.app' ||
    host === 'kamweflex-bf4ae.firebaseapp.com' ||
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com')
  );
}

export function resolveApiUrl(rawPath: string): string {
  if (!rawPath || /^https?:\/\//i.test(rawPath)) return rawPath;
  const normalized = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;

  const configuredBase =
    typeof import.meta !== 'undefined'
      ? String(
          (import.meta as { env?: Record<string, unknown> }).env?.VITE_API_BASE_URL || ''
        )
          .trim()
          .replace(/\/+$/, '')
      : '';

  if (
    configuredBase &&
    (normalized.startsWith('/api/') ||
      normalized === '/api' ||
      normalized.startsWith('/auth/') ||
      normalized.startsWith('/uploads/'))
  ) {
    return `${configuredBase}${normalized}`;
  }

  return normalized;
}

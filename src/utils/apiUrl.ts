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

  const env =
    typeof import.meta !== 'undefined'
      ? (import.meta as { env?: Record<string, unknown> }).env || {}
      : {};

  // Keep the existing API origin for every service except Paystack. This allows
  // the Cloudflare Worker to receive migrated Paystack routes without sending
  // unrelated Firebase/media/Spotify/AI routes to endpoints it does not serve.
  const paystackBase = String(env.VITE_PAYSTACK_API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  if (paystackBase && normalized.startsWith('/api/paystack/')) {
    return `${paystackBase}${normalized}`;
  }

  const configuredBase = String(env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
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

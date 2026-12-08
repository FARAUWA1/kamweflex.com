/**
 * Resolves backend API URLs across local Express dev, Vercel (/api/*),
 * and Netlify Functions (/.netlify/functions/api/*).
 */
export function isNetlifyFunctionsRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  const explicitFlag =
    typeof import.meta !== 'undefined' &&
    String(
      (import.meta as { env?: Record<string, unknown> }).env?.VITE_USE_NETLIFY_FUNCTIONS || ''
    ).toLowerCase() === 'true';

  return explicitFlag || host.endsWith('.netlify.app') || host.endsWith('.netlify.live');
}

export function resolveApiUrl(rawPath: string): string {
  if (!rawPath || /^https?:\/\//i.test(rawPath)) return rawPath;
  const normalized = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  if (normalized.startsWith('/.netlify/functions/')) return normalized;

  if (
    isNetlifyFunctionsRuntime() &&
    (normalized.startsWith('/api/') ||
      normalized === '/api' ||
      normalized.startsWith('/auth/') ||
      normalized.startsWith('/uploads/'))
  ) {
    return `/.netlify/functions/api${normalized}`;
  }

  return normalized;
}

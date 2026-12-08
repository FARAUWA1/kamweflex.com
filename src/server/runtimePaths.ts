import fs from 'fs';
import nodeOs from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const MODULE_DIR = (() => {
  try {
    if (typeof import.meta !== 'undefined' && typeof import.meta.url === 'string' && import.meta.url) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    // Fallback for CJS bundles (e.g. Netlify Functions esbuild) where import.meta.url is undefined
  }
  try {
    if (typeof __dirname === 'string' && __dirname) {
      return __dirname;
    }
  } catch {
    // Fallback for strict ESM scopes without __dirname
  }
  return process.cwd();
})();

export const IS_SERVERLESS_RUNTIME = Boolean(
  process.env.VERCEL === '1' ||
    process.env.VERCEL_ENV ||
    process.env.NOW_REGION ||
    process.env.NETLIFY === 'true' ||
    process.env.NETLIFY_LOCAL === 'true' ||
    process.env.CONTEXT ||
    process.env.DEPLOY_ID ||
    process.env.SITE_ID ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.K_SERVICE
);

export function resolveProjectRoot(): string {
  const candidates = [
    process.cwd(),
    path.resolve(MODULE_DIR, '..', '..'),
    path.resolve(MODULE_DIR, '..'),
    MODULE_DIR,
  ];
  for (const dir of candidates) {
    if (
      fs.existsSync(path.join(dir, 'package.json')) ||
      fs.existsSync(path.join(dir, 'firebase-applet-config.json'))
    ) {
      return dir;
    }
  }
  return process.cwd();
}

export const PROJECT_ROOT = resolveProjectRoot();

export function resolveBundledFile(...segments: string[]): string {
  const candidates = [
    path.join(PROJECT_ROOT, ...segments),
    path.join(process.cwd(), ...segments),
    path.resolve(MODULE_DIR, '..', '..', ...segments),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0];
}

let cachedUploadsDir: string | null = null;

export function getWritableUploadsDir(): string {
  if (cachedUploadsDir) return cachedUploadsDir;

  const isReadOnlyServerlessRoot = Boolean(
    process.env.VERCEL === '1' ||
      process.env.VERCEL_ENV ||
      process.env.NOW_REGION ||
      process.env.NETLIFY === 'true' ||
      process.env.NETLIFY_LOCAL === 'true' ||
      process.env.CONTEXT ||
      process.env.DEPLOY_ID ||
      process.env.SITE_ID ||
      process.env.AWS_LAMBDA_FUNCTION_NAME
  );

  const primary = path.join(PROJECT_ROOT, 'uploads');
  const tmpFallback = path.join(nodeOs.tmpdir(), 'kamweflex_uploads');

  if (!isReadOnlyServerlessRoot) {
    try {
      if (!fs.existsSync(primary)) {
        fs.mkdirSync(primary, { recursive: true });
      }
      fs.accessSync(primary, fs.constants.W_OK);
      cachedUploadsDir = primary;
      return cachedUploadsDir;
    } catch {
      // Fall through to tmpdir when bundle root is read-only
    }
  }

  try {
    if (!fs.existsSync(tmpFallback)) {
      fs.mkdirSync(tmpFallback, { recursive: true });
    }
  } catch {
    // Best effort
  }
  cachedUploadsDir = tmpFallback;
  return cachedUploadsDir;
}

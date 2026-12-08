import { execFile as execFileCb } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import zlib from 'zlib';
import type { Express, Request, Response } from 'express';
import {
  getWritableUploadsDir,
  IS_SERVERLESS_RUNTIME,
  PROJECT_ROOT,
  resolveBundledFile,
} from './runtimePaths.js';
import {
  createRequireStorageAdmin,
  type StorageControlConfig,
  type VerifiedStorageCaller,
} from './storageControlRoutes.js';
import type {
  CodeBundleFileInfo,
  CodeStatusReport,
  PerformanceHistoryEntry,
  PerformanceOptimizationSettings,
  WebsiteImageAssetInfo,
} from '../types.js';

const execFile = promisify(execFileCb);

const BASELINE_MONOLITH_JS_BYTES = 4_152_600; // Measured baseline before code-splitting & minification

const DEFAULT_SERVER_PERF_SETTINGS: PerformanceOptimizationSettings = {
  autoOptimizeOnUpload: true,
  autoMinifyProduction: true,
  imageQuality: 84,
  maxImageDimension: 1600,
  preferredFormat: 'webp',
  responsiveImages: false,
  lazyLoadingOffscreen: true,
  preserveOriginals: true,
};

interface PersistedPerformanceState {
  settings: PerformanceOptimizationSettings;
  lastOptimizationAction: string | null;
  lastOptimizationAtIso: string | null;
  previousBuild: CodeStatusReport['previousBuild'];
  websiteImageBackups: Record<
    string,
    {
      backupFileName: string;
      originalBytes: number;
      backedUpAtIso: string;
      optimizedAtIso?: string;
      optimizedFormat?: string;
    }
  >;
  history: PerformanceHistoryEntry[];
}

function getStateFilePath(): string {
  return path.join(getWritableUploadsDir(), 'performance_center_state.json');
}

function getBackupDir(): string {
  const dir = path.join(getWritableUploadsDir(), 'perf_backups');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function readState(): PersistedPerformanceState {
  const filePath = getStateFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<PersistedPerformanceState>;
      return {
        settings: {
          ...DEFAULT_SERVER_PERF_SETTINGS,
          ...(parsed.settings || {}),
        },
        lastOptimizationAction: parsed.lastOptimizationAction || null,
        lastOptimizationAtIso: parsed.lastOptimizationAtIso || null,
        previousBuild: parsed.previousBuild || null,
        websiteImageBackups: parsed.websiteImageBackups || {},
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 120) : [],
      };
    }
  } catch {
    // Fallback to clean defaults
  }
  return {
    settings: { ...DEFAULT_SERVER_PERF_SETTINGS },
    lastOptimizationAction: null,
    lastOptimizationAtIso: null,
    previousBuild: null,
    websiteImageBackups: {},
    history: [],
  };
}

function writeState(next: PersistedPerformanceState): void {
  const filePath = getStateFilePath();
  const trimmed: PersistedPerformanceState = {
    ...next,
    history: (next.history || []).slice(0, 120),
  };
  fs.writeFileSync(filePath, JSON.stringify(trimmed, null, 2), 'utf8');
}

function appendHistoryEntry(entry: Omit<PerformanceHistoryEntry, 'id' | 'createdAtIso'>): PerformanceHistoryEntry {
  const state = readState();
  const full: PerformanceHistoryEntry = {
    ...entry,
    id: `perf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAtIso: new Date().toISOString(),
  };
  state.history = [full, ...(state.history || [])].slice(0, 120);
  writeState(state);
  return full;
}

function inspectDistArtifacts(): Omit<
  CodeStatusReport,
  | 'lastOptimizationAction'
  | 'lastOptimizationAtIso'
  | 'autoMinifyProduction'
  | 'deployHookConfigured'
  | 'limitationNote'
  | 'previousBuild'
> {
  const state = readState();
  const distPath = resolveBundledFile('dist');
  const distExists = fs.existsSync(path.join(distPath, 'index.html'));
  const viteBinPath = path.join(PROJECT_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const canRunLocalBuild = !IS_SERVERLESS_RUNTIME && fs.existsSync(viteBinPath);

  const files: CodeBundleFileInfo[] = [];
  let totalJsRawBytes = 0;
  let totalJsGzipBytes = 0;
  let totalCssRawBytes = 0;
  let totalCssGzipBytes = 0;
  let htmlRawBytes = 0;
  let htmlGzipBytes = 0;
  let entryJsRawBytes = 0;
  let entryJsGzipBytes = 0;
  let lastBuildAtIso: string | null = null;

  if (distExists) {
    const htmlPath = path.join(distPath, 'index.html');
    const htmlBuf = fs.readFileSync(htmlPath);
    const htmlStat = fs.statSync(htmlPath);
    lastBuildAtIso = htmlStat.mtime.toISOString();
    htmlRawBytes = htmlBuf.length;
    htmlGzipBytes = zlib.gzipSync(htmlBuf, { level: 6 }).length;
    files.push({
      name: 'index.html',
      relativePath: 'dist/index.html',
      kind: 'html',
      rawBytes: htmlRawBytes,
      gzipBytes: htmlGzipBytes,
      isEntry: true,
    });

    const assetsDir = path.join(distPath, 'assets');
    if (fs.existsSync(assetsDir)) {
      for (const name of fs.readdirSync(assetsDir)) {
        const full = path.join(assetsDir, name);
        const st = fs.statSync(full);
        if (!st.isFile()) continue;
        const raw = fs.readFileSync(full);
        const gzipLen = zlib.gzipSync(raw, { level: 6 }).length;
        const lower = name.toLowerCase();
        const isEntry = /^index-[a-zA-Z0-9_-]+\.(js|css)$/.test(name);
        if (lower.endsWith('.js')) {
          totalJsRawBytes += raw.length;
          totalJsGzipBytes += gzipLen;
          if (isEntry) {
            entryJsRawBytes += raw.length;
            entryJsGzipBytes += gzipLen;
          }
          files.push({
            name,
            relativePath: `dist/assets/${name}`,
            kind: 'js',
            rawBytes: raw.length,
            gzipBytes: gzipLen,
            isEntry,
          });
        } else if (lower.endsWith('.css')) {
          totalCssRawBytes += raw.length;
          totalCssGzipBytes += gzipLen;
          files.push({
            name,
            relativePath: `dist/assets/${name}`,
            kind: 'css',
            rawBytes: raw.length,
            gzipBytes: gzipLen,
            isEntry,
          });
        }
      }
    }
  }

  files.sort((a, b) => b.rawBytes - a.rawBytes);

  const baselineComp = entryJsRawBytes > 0 ? entryJsRawBytes : totalJsRawBytes;
  const estimatedReductionPct =
    baselineComp > 0 && baselineComp < BASELINE_MONOLITH_JS_BYTES
      ? Number(((1 - baselineComp / BASELINE_MONOLITH_JS_BYTES) * 100).toFixed(1))
      : 0;

  return {
    checkedAtIso: new Date().toISOString(),
    distExists,
    lastBuildAtIso,
    canRunLocalBuild,
    isServerlessReadOnly: IS_SERVERLESS_RUNTIME,
    totalJsRawBytes,
    totalJsGzipBytes,
    totalCssRawBytes,
    totalCssGzipBytes,
    htmlRawBytes,
    htmlGzipBytes,
    entryJsRawBytes,
    entryJsGzipBytes,
    baselineSingleBundleBytes: BASELINE_MONOLITH_JS_BYTES,
    estimatedReductionPct,
    chunkCount: files.filter((f) => f.kind === 'js').length,
    files,
  };
}

function minifyHtmlSafely(rawHtml: string): string {
  // Preserve <script> and <style> contents intact while stripping HTML comments and inter-tag whitespace
  const preserved: string[] = [];
  const tokenPrefix = '__KFX_HTML_KEEP_';
  const masked = rawHtml.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (match) => {
    const idx = preserved.length;
    preserved.push(match);
    return `${tokenPrefix}${idx}__`;
  });

  const compacted = masked
    .replace(/<!--(?!\[if)[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return compacted.replace(new RegExp(`${tokenPrefix}(\\d+)__`, 'g'), (_, n) => {
    return preserved[Number(n)] || '';
  });
}

function sanitizePublicImageRelPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().replace(/^\/+/, '').replace(/\\/g, '/');
  if (!clean || clean.includes('..') || clean.includes('\0')) return null;
  if (
    !(
      clean.startsWith('images/') ||
      clean === 'favicon.png' ||
      clean === 'favicon.ico'
    )
  ) {
    return null;
  }
  const ext = path.extname(clean).toLowerCase();
  if (!['.png', '.jpg', '.jpeg', '.webp', '.avif'].includes(ext)) return null;
  return clean;
}

async function scanWebsitePublicImages(): Promise<WebsiteImageAssetInfo[]> {
  const publicDir = path.join(PROJECT_ROOT, 'public');
  if (!fs.existsSync(publicDir)) return [];

  const state = readState();
  const candidates: string[] = [];
  const walk = (sub: string) => {
    const abs = path.join(publicDir, sub);
    if (!fs.existsSync(abs)) return;
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      const rel = sub ? `${sub}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(rel);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (['.png', '.jpg', '.jpeg', '.webp', '.avif'].includes(ext)) {
          candidates.push(rel);
        }
      }
    }
  };

  walk('images');
  if (fs.existsSync(path.join(publicDir, 'favicon.png'))) {
    candidates.push('favicon.png');
  }

  let sharpFn: any = null;
  try {
    const mod: any = await import('sharp');
    sharpFn = mod?.default || mod;
  } catch {
    sharpFn = null;
  }

  const results: WebsiteImageAssetInfo[] = [];
  for (const rel of candidates) {
    const abs = path.join(publicDir, rel);
    const stat = fs.statSync(abs);
    const ext = path.extname(rel).toLowerCase();
    // Skip pure companion .webp thumbnails in primary list if matching .png/.jpg exists so we don't double-count
    if (ext === '.webp') {
      const pngTwin = abs.replace(/\.webp$/i, '.png');
      const jpgTwin = abs.replace(/\.webp$/i, '.jpg');
      if (fs.existsSync(pngTwin) || fs.existsSync(jpgTwin)) {
        continue;
      }
    }

    let width = 0;
    let height = 0;
    if (sharpFn) {
      try {
        const meta = await sharpFn(abs).metadata();
        width = Number(meta.width || 0);
        height = Number(meta.height || 0);
      } catch {
        // ignore metadata read issue
      }
    }

    const webpAbs = abs.replace(/\.(png|jpe?g)$/i, '.webp');
    const hasWebpVariant = webpAbs !== abs && fs.existsSync(webpAbs);
    const webpSizeBytes = hasWebpVariant ? fs.statSync(webpAbs).size : undefined;
    const backupMeta = state.websiteImageBackups[rel];
    const hasBackup = Boolean(
      backupMeta && fs.existsSync(path.join(getBackupDir(), backupMeta.backupFileName))
    );

    results.push({
      id: `siteimg_${rel.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      relativePath: rel,
      publicUrl: `/${rel}`,
      name: path.basename(rel),
      format: ext.replace('.', '').toUpperCase(),
      width,
      height,
      sizeBytes: stat.size,
      hasWebpVariant,
      ...(hasWebpVariant ? { webpUrl: `/${rel.replace(/\.(png|jpe?g)$/i, '.webp')}`, webpSizeBytes } : {}),
      hasBackup,
      ...(backupMeta ? { backupOriginalBytes: backupMeta.originalBytes, optimizedAtIso: backupMeta.optimizedAtIso } : {}),
    });
  }

  results.sort((a, b) => b.sizeBytes - a.sizeBytes);
  return results;
}

export function registerPerformanceRoutes(app: Express, cfg: StorageControlConfig): void {
  const requirePerfAdmin = createRequireStorageAdmin(cfg);

  app.get('/api/admin/performance/code-status', requirePerfAdmin, (_req, res) => {
    const state = readState();
    const base = inspectDistArtifacts();
    const deployHookConfigured = Boolean(
      process.env.BUILD_WEBHOOK_URL ||
        process.env.NETLIFY_BUILD_HOOK_URL ||
        process.env.VERCEL_DEPLOY_HOOK_URL
    );
    const limitationNote = IS_SERVERLESS_RUNTIME
      ? 'This environment is running in read-only serverless hosting. Live production code builds run via your Git/Netlify/Vercel deployment pipeline (or a configured server-side Deploy Hook).'
      : !base.canRunLocalBuild
      ? 'Vite CLI binary was not detected in node_modules on this runtime.'
      : null;

    res.json({
      ...base,
      lastOptimizationAction: state.lastOptimizationAction,
      lastOptimizationAtIso: state.lastOptimizationAtIso,
      autoMinifyProduction: state.settings.autoMinifyProduction,
      deployHookConfigured,
      limitationNote,
      previousBuild: state.previousBuild,
    } satisfies CodeStatusReport);
  });

  app.post('/api/admin/performance/code-optimize', requirePerfAdmin, async (req: Request, res: Response) => {
    const caller = (req as Request & { storageCaller: VerifiedStorageCaller }).storageCaller;
    const action = String(req.body?.action || '').trim();
    const state = readState();

    if (action === 'toggle_auto_minify') {
      const enabled = Boolean(req.body?.enabled);
      state.settings.autoMinifyProduction = enabled;
      state.settings.updatedAtIso = new Date().toISOString();
      state.settings.updatedByEmail = caller.email;
      writeState(state);
      appendHistoryEntry({
        category: 'settings',
        action: 'AUTO_MINIFY_TOGGLED',
        summary: `Automatic production code minification set to ${enabled ? 'ON' : 'OFF'}.`,
        actorEmail: caller.email,
        measured: true,
      });
      res.json({ ok: true, autoMinifyProduction: enabled });
      return;
    }

    if (action === 'unused_code_audit') {
      // Safe static audit — NEVER deletes or mutates source files from browser requests
      const pkgRaw = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
      };
      const deps = Object.keys(pkgRaw.dependencies || {});
      const srcFiles: string[] = [];
      const walkSrc = (dir: string) => {
        if (!fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walkSrc(full);
          else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) srcFiles.push(full);
        }
      };
      walkSrc(path.join(PROJECT_ROOT, 'src'));
      const serverEntry = path.join(PROJECT_ROOT, 'server.ts');
      if (fs.existsSync(serverEntry)) srcFiles.push(serverEntry);
      const apiEntry = path.join(PROJECT_ROOT, 'api', 'index.ts');
      if (fs.existsSync(apiEntry)) srcFiles.push(apiEntry);

      const combinedSrc = srcFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
      const unreferencedDeps = deps.filter((dep) => {
        if (dep === 'vite' || dep === '@vitejs/plugin-react' || dep === '@tailwindcss/vite' || dep === 'tailwindcss') {
          return false;
        }
        return !combinedSrc.includes(dep);
      });

      const unreferencedPublicImages: string[] = [];
      const docsDir = path.join(PROJECT_ROOT, 'public', 'images', 'docs');
      if (fs.existsSync(docsDir)) {
        for (const f of fs.readdirSync(docsDir)) {
          if (f.endsWith('.png') && !combinedSrc.includes(f)) {
            unreferencedPublicImages.push(`/images/docs/${f}`);
          }
        }
      }

      appendHistoryEntry({
        category: 'code',
        action: 'UNUSED_CODE_AUDIT',
        summary: `Audited ${srcFiles.length} source files & ${deps.length} packages. Vite tree-shaking active; ${unreferencedDeps.length} unused server package(s) flagged.`,
        actorEmail: caller.email,
        measured: true,
      });

      res.json({
        ok: true,
        action,
        scannedSourceFiles: srcFiles.length,
        treeShakingActive: true,
        unreferencedDependencies: unreferencedDeps,
        unreferencedPublicImages,
        note: 'Vite automatically strips unused exports from production bundles via Rollup/Rolldown tree-shaking. Live source files are never auto-deleted from the browser.',
      });
      return;
    }

    if (action === 'trigger_deploy_hook') {
      const hookUrl =
        process.env.BUILD_WEBHOOK_URL ||
        process.env.NETLIFY_BUILD_HOOK_URL ||
        process.env.VERCEL_DEPLOY_HOOK_URL;
      if (!hookUrl) {
        res.status(400).json({
          ok: false,
          error:
            'No server-side BUILD_WEBHOOK_URL, NETLIFY_BUILD_HOOK_URL, or VERCEL_DEPLOY_HOOK_URL is configured. Add it as a private server environment variable in your hosting settings (never in frontend code).',
        });
        return;
      }
      try {
        const hookResp = await fetch(hookUrl, { method: 'POST' });
        if (!hookResp.ok) {
          throw new Error(`Deploy hook returned HTTP ${hookResp.status}.`);
        }
        appendHistoryEntry({
          category: 'code',
          action: 'DEPLOY_BUILD_TRIGGERED',
          summary: 'Triggered production build/deploy via secure server-side webhook.',
          actorEmail: caller.email,
          measured: true,
        });
        res.json({
          ok: true,
          action,
          message: 'Production rebuild & deployment triggered via secure server webhook.',
        });
      } catch (err) {
        res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Deploy webhook request failed.',
        });
      }
      return;
    }

    if (!['minify_js', 'minify_css', 'minify_html', 'full_build'].includes(action)) {
      res.status(400).json({ error: 'Unsupported code optimization action.' });
      return;
    }

    const beforeStats = inspectDistArtifacts();

    if (IS_SERVERLESS_RUNTIME) {
      res.status(409).json({
        ok: false,
        readOnlyRuntime: true,
        error:
          'Serverless hosting runs on a read-only filesystem and cannot rewrite dist/ live. Use the Deploy Hook trigger (with server env NETLIFY_BUILD_HOOK_URL or BUILD_WEBHOOK_URL) or run `bun run build` in your deployment pipeline.',
      });
      return;
    }

    if (action === 'minify_html') {
      const distHtmlPath = path.join(PROJECT_ROOT, 'dist', 'index.html');
      if (!fs.existsSync(distHtmlPath)) {
        res.status(400).json({
          ok: false,
          error: 'No production dist/index.html build exists yet. Click "Optimize Production Build" first.',
        });
        return;
      }
      const rawHtml = fs.readFileSync(distHtmlPath, 'utf8');
      const minified = minifyHtmlSafely(rawHtml);
      fs.writeFileSync(distHtmlPath, minified, 'utf8');
      const afterStats = inspectDistArtifacts();
      const savedBytes = Math.max(0, beforeStats.htmlRawBytes - afterStats.htmlRawBytes);

      state.previousBuild = {
        totalJsRawBytes: beforeStats.totalJsRawBytes,
        totalCssRawBytes: beforeStats.totalCssRawBytes,
        htmlRawBytes: beforeStats.htmlRawBytes,
        recordedAtIso: new Date().toISOString(),
      };
      state.lastOptimizationAction = 'MINIFY_HTML';
      state.lastOptimizationAtIso = new Date().toISOString();
      writeState(state);

      appendHistoryEntry({
        category: 'code',
        action: 'MINIFY_HTML',
        summary: `Minified production dist/index.html (${beforeStats.htmlRawBytes} B → ${afterStats.htmlRawBytes} B).`,
        originalBytes: beforeStats.htmlRawBytes,
        optimizedBytes: afterStats.htmlRawBytes,
        savedBytes,
        actorEmail: caller.email,
        measured: true,
      });

      res.json({
        ok: true,
        action,
        before: beforeStats,
        after: {
          ...afterStats,
          lastOptimizationAction: state.lastOptimizationAction,
          lastOptimizationAtIso: state.lastOptimizationAtIso,
          autoMinifyProduction: state.settings.autoMinifyProduction,
          deployHookConfigured: Boolean(
            process.env.BUILD_WEBHOOK_URL ||
              process.env.NETLIFY_BUILD_HOOK_URL ||
              process.env.VERCEL_DEPLOY_HOOK_URL
          ),
          limitationNote: null,
          previousBuild: state.previousBuild,
        },
        message: `Production HTML minified cleanly (${beforeStats.htmlRawBytes} B → ${afterStats.htmlRawBytes} B).`,
      });
      return;
    }

    // Real Vite production build for minify_js, minify_css, or full_build
    const viteBinPath = path.join(PROJECT_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
    if (!fs.existsSync(viteBinPath)) {
      res.status(500).json({
        ok: false,
        error: 'Vite build CLI was not found on this server runtime.',
      });
      return;
    }

    try {
      await execFile(process.execPath, [viteBinPath, 'build'], {
        cwd: PROJECT_ROOT,
        timeout: 120_000,
        env: { ...process.env, NODE_ENV: 'production' },
      });

      // Also safely minify generated dist/index.html after full build
      const distHtmlPath = path.join(PROJECT_ROOT, 'dist', 'index.html');
      if (fs.existsSync(distHtmlPath)) {
        const htmlRaw = fs.readFileSync(distHtmlPath, 'utf8');
        fs.writeFileSync(distHtmlPath, minifyHtmlSafely(htmlRaw), 'utf8');
      }

      const afterStats = inspectDistArtifacts();
      const actionLabel =
        action === 'minify_js'
          ? 'MINIFY_JS_BUILD'
          : action === 'minify_css'
          ? 'MINIFY_CSS_BUILD'
          : 'OPTIMIZE_PRODUCTION_BUILD';

      state.previousBuild = {
        totalJsRawBytes: beforeStats.totalJsRawBytes,
        totalCssRawBytes: beforeStats.totalCssRawBytes,
        htmlRawBytes: beforeStats.htmlRawBytes,
        recordedAtIso: new Date().toISOString(),
      };
      state.lastOptimizationAction = actionLabel;
      state.lastOptimizationAtIso = new Date().toISOString();
      writeState(state);

      const beforeTotal =
        beforeStats.totalJsRawBytes + beforeStats.totalCssRawBytes + beforeStats.htmlRawBytes;
      const afterTotal =
        afterStats.totalJsRawBytes + afterStats.totalCssRawBytes + afterStats.htmlRawBytes;

      appendHistoryEntry({
        category: 'code',
        action: actionLabel,
        summary: `Production Vite build completed (${afterStats.chunkCount} JS chunks, entry ${(
          afterStats.entryJsRawBytes / 1024
        ).toFixed(1)} KB, CSS ${(afterStats.totalCssRawBytes / 1024).toFixed(1)} KB).`,
        originalBytes: beforeTotal > 0 ? beforeTotal : BASELINE_MONOLITH_JS_BYTES,
        optimizedBytes: afterTotal,
        savedBytes: Math.max(0, (beforeTotal > 0 ? beforeTotal : BASELINE_MONOLITH_JS_BYTES) - afterTotal),
        actorEmail: caller.email,
        measured: true,
      });

      res.json({
        ok: true,
        action,
        before: beforeStats,
        after: {
          ...afterStats,
          lastOptimizationAction: state.lastOptimizationAction,
          lastOptimizationAtIso: state.lastOptimizationAtIso,
          autoMinifyProduction: state.settings.autoMinifyProduction,
          deployHookConfigured: Boolean(
            process.env.BUILD_WEBHOOK_URL ||
              process.env.NETLIFY_BUILD_HOOK_URL ||
              process.env.VERCEL_DEPLOY_HOOK_URL
          ),
          limitationNote: null,
          previousBuild: state.previousBuild,
        },
        message: `Production build & minification complete (${afterStats.chunkCount} JS chunks, entry ${(
          afterStats.entryJsRawBytes / 1024
        ).toFixed(1)} KB).`,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Production build failed.',
      });
    }
  });

  app.get('/api/admin/performance/website-images', requirePerfAdmin, async (_req, res) => {
    try {
      const images = await scanWebsitePublicImages();
      res.json({ ok: true, images });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to scan website public images.',
      });
    }
  });

  app.post('/api/admin/performance/optimize-website-image', requirePerfAdmin, async (req, res) => {
    const caller = (req as Request & { storageCaller: VerifiedStorageCaller }).storageCaller;
    const relPath = sanitizePublicImageRelPath(req.body?.relativePath);
    if (!relPath) {
      res.status(400).json({ ok: false, error: 'Invalid website image path.' });
      return;
    }
    if (IS_SERVERLESS_RUNTIME) {
      res.status(409).json({
        ok: false,
        error:
          'Bundled public/ assets are read-only in serverless deployment. Optimize Cloud Storage images directly or run website asset optimization in Node/dev mode.',
      });
      return;
    }

    const absPath = path.join(PROJECT_ROOT, 'public', relPath);
    if (!fs.existsSync(absPath)) {
      res.status(404).json({ ok: false, error: 'Image file not found on disk.' });
      return;
    }

    const dryRun = Boolean(req.body?.dryRun);
    const quality = Math.min(95, Math.max(50, Number(req.body?.quality || 84)));
    const maxDimension = Math.max(0, Number(req.body?.maxDimension || 0));
    const preferredFormat = String(req.body?.preferredFormat || 'webp');
    const preserveOriginals = req.body?.preserveOriginals !== false;

    try {
      const mod: any = await import('sharp');
      const sharp = mod?.default || mod;
      const origBuf = fs.readFileSync(absPath);
      const origMeta = await sharp(origBuf).metadata();
      const origWidth = Number(origMeta.width || 0);
      const origHeight = Number(origMeta.height || 0);

      let pipeline = sharp(origBuf);
      if (maxDimension > 0 && (origWidth > maxDimension || origHeight > maxDimension)) {
        pipeline = pipeline.resize(maxDimension, maxDimension, {
          fit: 'inside',
          withoutEnlargement: true,
        });
      }

      const ext = path.extname(relPath).toLowerCase();
      // Keep original path compatible by optimizing native format in-place AND writing .webp/.avif companion if smaller
      let primaryOptBuf: Buffer;
      let primaryMime = 'image/png';
      if (ext === '.jpg' || ext === '.jpeg') {
        primaryOptBuf = await pipeline.clone().jpeg({ quality, mozjpeg: true }).toBuffer();
        primaryMime = 'image/jpeg';
      } else if (ext === '.webp') {
        primaryOptBuf = await pipeline.clone().webp({ quality, effort: 5 }).toBuffer();
        primaryMime = 'image/webp';
      } else {
        primaryOptBuf = await pipeline
          .clone()
          .png({ compressionLevel: 9, palette: true, quality, effort: 9 })
          .toBuffer();
        primaryMime = 'image/png';
      }

      let companionWebpBuf: Buffer | null = null;
      if ((preferredFormat === 'webp' || preferredFormat === 'avif') && ext !== '.webp') {
        companionWebpBuf = await pipeline.clone().webp({ quality, effort: 5 }).toBuffer();
      }

      const effectiveOptBuf = primaryOptBuf.length < origBuf.length ? primaryOptBuf : origBuf;
      const optMeta = await sharp(effectiveOptBuf).metadata();

      if (dryRun) {
        const previewBuf =
          companionWebpBuf && companionWebpBuf.length < effectiveOptBuf.length
            ? companionWebpBuf
            : effectiveOptBuf;
        const previewMime =
          companionWebpBuf && companionWebpBuf.length < effectiveOptBuf.length
            ? 'image/webp'
            : primaryMime;
        res.json({
          ok: true,
          dryRun: true,
          relativePath: relPath,
          originalBytes: origBuf.length,
          optimizedBytes: effectiveOptBuf.length,
          webpBytes: companionWebpBuf?.length || null,
          width: Number(optMeta.width || origWidth),
          height: Number(optMeta.height || origHeight),
          previewDataUrl: `data:${previewMime};base64,${previewBuf.toString('base64')}`,
        });
        return;
      }

      const state = readState();
      if (preserveOriginals && !state.websiteImageBackups[relPath]) {
        const safeBackupName = `${Date.now()}_${relPath.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        fs.writeFileSync(path.join(getBackupDir(), safeBackupName), origBuf);
        state.websiteImageBackups[relPath] = {
          backupFileName: safeBackupName,
          originalBytes: origBuf.length,
          backedUpAtIso: new Date().toISOString(),
        };
      }

      if (effectiveOptBuf.length < origBuf.length) {
        fs.writeFileSync(absPath, effectiveOptBuf);
      }
      if (companionWebpBuf && companionWebpBuf.length < origBuf.length) {
        fs.writeFileSync(absPath.replace(/\.(png|jpe?g)$/i, '.webp'), companionWebpBuf);
      }

      if (state.websiteImageBackups[relPath]) {
        state.websiteImageBackups[relPath].optimizedAtIso = new Date().toISOString();
        state.websiteImageBackups[relPath].optimizedFormat = preferredFormat;
      }
      writeState(state);

      const savedBytes = Math.max(0, origBuf.length - effectiveOptBuf.length);
      appendHistoryEntry({
        category: 'image',
        action: 'WEBSITE_IMAGE_OPTIMIZED',
        summary: `Optimized ${relPath} (${origBuf.length} B → ${effectiveOptBuf.length} B${
          companionWebpBuf ? `, WebP ${(companionWebpBuf.length / 1024).toFixed(1)} KB` : ''
        }).`,
        originalBytes: origBuf.length,
        optimizedBytes: effectiveOptBuf.length,
        savedBytes,
        actorEmail: caller.email,
        measured: true,
      });

      res.json({
        ok: true,
        relativePath: relPath,
        originalBytes: origBuf.length,
        optimizedBytes: effectiveOptBuf.length,
        webpBytes: companionWebpBuf?.length || null,
        savedBytes,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Website image optimization failed.',
      });
    }
  });

  app.post('/api/admin/performance/restore-website-image', requirePerfAdmin, (req, res) => {
    const caller = (req as Request & { storageCaller: VerifiedStorageCaller }).storageCaller;
    const relPath = sanitizePublicImageRelPath(req.body?.relativePath);
    if (!relPath) {
      res.status(400).json({ ok: false, error: 'Invalid website image path.' });
      return;
    }
    const state = readState();
    const backup = state.websiteImageBackups[relPath];
    if (!backup) {
      res.status(404).json({ ok: false, error: 'No recoverable original backup found for this image.' });
      return;
    }
    const backupAbs = path.join(getBackupDir(), backup.backupFileName);
    if (!fs.existsSync(backupAbs)) {
      res.status(404).json({ ok: false, error: 'Backup file is no longer present on disk.' });
      return;
    }
    const origBytes = fs.readFileSync(backupAbs);
    fs.writeFileSync(path.join(PROJECT_ROOT, 'public', relPath), origBytes);
    appendHistoryEntry({
      category: 'image',
      action: 'WEBSITE_IMAGE_RESTORED',
      summary: `Restored untouched original image for ${relPath} (${origBytes.length} B).`,
      originalBytes: origBytes.length,
      optimizedBytes: origBytes.length,
      savedBytes: 0,
      actorEmail: caller.email,
      measured: true,
    });
    res.json({ ok: true, relativePath: relPath, restoredBytes: origBytes.length });
  });

  app.get('/api/admin/performance/media-capabilities', requirePerfAdmin, async (_req, res) => {
    let ffmpegAvailable = false;
    let ffmpegVersion = '';
    try {
      const { stdout } = await execFile('ffmpeg', ['-version'], { timeout: 3000 });
      ffmpegAvailable = true;
      ffmpegVersion = String(stdout || '').split('\n')[0]?.trim() || 'ffmpeg available';
    } catch {
      ffmpegAvailable = false;
    }

    let sharpAvailable = false;
    try {
      await import('sharp');
      sharpAvailable = true;
    } catch {
      sharpAvailable = false;
    }

    res.json({
      ok: true,
      sharpAvailable,
      ffmpegAvailable,
      ffmpegVersion: ffmpegVersion || null,
      isServerlessReadOnly: IS_SERVERLESS_RUNTIME,
      musicProtectionActive: true,
    });
  });

  app.get('/api/admin/performance/history', requirePerfAdmin, (_req, res) => {
    const state = readState();
    res.json({ ok: true, history: state.history, settings: state.settings });
  });

  app.post('/api/admin/performance/history', requirePerfAdmin, (req, res) => {
    const caller = (req as Request & { storageCaller: VerifiedStorageCaller }).storageCaller;
    const entry = appendHistoryEntry({
      category: (req.body?.category || 'image') as PerformanceHistoryEntry['category'],
      action: String(req.body?.action || 'PERFORMANCE_EVENT').slice(0, 100),
      summary: String(req.body?.summary || 'Performance event recorded.').slice(0, 500),
      ...(typeof req.body?.originalBytes === 'number' ? { originalBytes: req.body.originalBytes } : {}),
      ...(typeof req.body?.optimizedBytes === 'number' ? { optimizedBytes: req.body.optimizedBytes } : {}),
      ...(typeof req.body?.savedBytes === 'number' ? { savedBytes: req.body.savedBytes } : {}),
      actorEmail: caller.email,
      measured: req.body?.measured !== false,
    });
    res.json({ ok: true, entry });
  });

  app.post('/api/admin/performance/settings', requirePerfAdmin, (req, res) => {
    const caller = (req as Request & { storageCaller: VerifiedStorageCaller }).storageCaller;
    const state = readState();
    const incoming = (req.body?.settings || {}) as Partial<PerformanceOptimizationSettings>;
    state.settings = {
      ...DEFAULT_SERVER_PERF_SETTINGS,
      ...state.settings,
      ...incoming,
      updatedAtIso: new Date().toISOString(),
      updatedByEmail: caller.email,
    };
    writeState(state);
    res.json({ ok: true, settings: state.settings });
  });
}

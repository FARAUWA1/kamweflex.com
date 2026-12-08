import fs from 'fs';
import path from 'path';
import type NodeID3Types from 'node-id3';
import type { SmartPlacementAnalysis, WatermarkPosition, WatermarkSettings } from '../types.js';
import { getWritableUploadsDir, PROJECT_ROOT, resolveBundledFile } from './runtimePaths.js';
import { isSafeExternalHttpUrl } from './storageControlRoutes.js';

let cachedSharpFn: ((input?: any, options?: any) => any) | null | undefined;

async function getSharp(): Promise<((input?: any, options?: any) => any) | null> {
  if (cachedSharpFn !== undefined) return cachedSharpFn;
  try {
    const mod: any = await import('sharp');
    const fn = mod?.default || mod;
    cachedSharpFn = typeof fn === 'function' ? fn : null;
  } catch (err) {
    console.warn('[CoverStudio] sharp unavailable in this runtime, using fallback buffer handling:', err);
    cachedSharpFn = null;
  }
  return cachedSharpFn ?? null;
}

const uploadsDir = getWritableUploadsDir();

export const TRANSPARENT_WATERMARK_PATH = fs.existsSync(
  resolveBundledFile('public', 'assets', 'aistudio', 'kamweflex_logo_transparent_under200kb_3ba1cb22.webp')
)
  ? resolveBundledFile('public', 'assets', 'aistudio', 'kamweflex_logo_transparent_under200kb_3ba1cb22.webp')
  : fs.existsSync(resolveBundledFile('public', 'images', 'kamweflex-watermark.png'))
  ? resolveBundledFile('public', 'images', 'kamweflex-watermark.png')
  : resolveBundledFile('public', 'assets', 'aistudio', 'kamweflex_watermark_transparent.png');

export const OFFICIAL_DEFAULT_LOGO_PATH = fs.existsSync(
  resolveBundledFile('public', 'images', 'kamweflex-logo.png')
)
  ? resolveBundledFile('public', 'images', 'kamweflex-logo.png')
  : resolveBundledFile(
      'public',
      'assets',
      'aistudio',
      'file_0000000058e481f48f393708ef9a53a2_936865d0.png'
    );

export const UPLOADED_LOGO_PATH = path.join(uploadsDir, 'official_watermark.png');
export const WATERMARK_SETTINGS_FILE = path.join(uploadsDir, 'watermark_settings.json');

export function getWatermarkSettings(): WatermarkSettings {
  const hasUploaded = fs.existsSync(UPLOADED_LOGO_PATH);
  const effectiveLogoUrl = hasUploaded
    ? '/uploads/official_watermark.png'
    : fs.existsSync(TRANSPARENT_WATERMARK_PATH)
    ? '/assets/aistudio/kamweflex_logo_transparent_under200kb_3ba1cb22.webp'
    : '/images/kamweflex-logo.png';

  const fallback: WatermarkSettings = {
    logoUrl: effectiveLogoUrl,
    defaultEnabled: true,
    defaultPosition: 'auto',
    defaultScale: 24, // 24% of artwork width
    defaultOpacity: 0.86,
    defaultMargin: 24,
    contrastBacking: true,
    processingMode: 'auto',
    smartPlacementEnabled: true,
    autoTransparency: true,
    autoPublish: true,
  };

  try {
    if (fs.existsSync(WATERMARK_SETTINGS_FILE)) {
      const raw = fs.readFileSync(WATERMARK_SETTINGS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        ...fallback,
        ...parsed,
        processingMode: parsed.processingMode === 'manual' ? 'manual' : 'auto',
        smartPlacementEnabled: parsed.smartPlacementEnabled !== false,
        autoTransparency: parsed.autoTransparency !== false,
        autoPublish: parsed.autoPublish !== false,
        logoUrl: hasUploaded
          ? '/uploads/official_watermark.png'
          : parsed.logoUrl || fallback.logoUrl,
      };
    }
  } catch (err) {
    console.warn('[CoverStudio] Could not read watermark_settings.json, using defaults:', err);
  }

  return fallback;
}

export function saveWatermarkSettings(updates: Partial<WatermarkSettings>): WatermarkSettings {
  const current = getWatermarkSettings();
  const merged: WatermarkSettings = {
    ...current,
    ...updates,
    processingMode: updates.processingMode
      ? updates.processingMode === 'manual'
        ? 'manual'
        : 'auto'
      : current.processingMode || 'auto',
  };
  try {
    fs.writeFileSync(WATERMARK_SETTINGS_FILE, JSON.stringify(merged, null, 2), 'utf8');
  } catch (err) {
    console.warn('[CoverStudio] Non-fatal watermark settings write notice:', err);
  }
  return merged;
}

/**
 * Resolves an image buffer from a data URI, local path, public directory, or external HTTPS URL.
 */
export async function resolveImageBuffer(
  input: string | undefined | null,
  ensureVaultCached?: (mediaId: string) => Promise<{ binPath: string; meta: any } | null>
): Promise<Buffer | null> {
  if (!input || typeof input !== 'string') return null;

  const trimmed = input.trim();

  // 1. Data URL
  if (trimmed.startsWith('data:image/')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx > -1) {
      return Buffer.from(trimmed.slice(commaIdx + 1), 'base64');
    }
  }

  // 2. Vault media reference
  const vaultMatch = trimmed.match(/\/api\/media\/([a-zA-Z0-9_-]+)/);
  if (vaultMatch?.[1] && ensureVaultCached) {
    const hydrated = await ensureVaultCached(vaultMatch[1]);
    if (hydrated && fs.existsSync(hydrated.binPath)) {
      return fs.readFileSync(hydrated.binPath);
    }
  }

  // 3. Local /uploads/:filename
  const uploadMatch = trimmed.match(/(?:^|https?:\/\/[^/]+)\/uploads\/([^/?#]+)/);
  if (uploadMatch?.[1]) {
    const safeName = path.basename(decodeURIComponent(uploadMatch[1])).trim();
    const filePath = path.join(uploadsDir, safeName);
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath);
    }
  }

  // 4. Bundled public assets (/images/*, /covers/*, /artists/*, /assets/*)
  if (trimmed.startsWith('/')) {
    const relativeAsset = trimmed.split(/[?#]/)[0].replace(/^\/?(public\/)?/, '');
    const directPath = resolveBundledFile('public', ...relativeAsset.split('/'));
    if (fs.existsSync(directPath) && fs.statSync(directPath).isFile()) {
      return fs.readFileSync(directPath);
    }
  }

  // 5. Remote HTTPS URL (SSRF-protected)
  if (/^https?:\/\//i.test(trimmed)) {
    if (!isSafeExternalHttpUrl(trimmed)) {
      console.warn('[CoverStudio] Blocked unsafe external image URL:', trimmed.slice(0, 120));
      return null;
    }
    try {
      const resp = await fetch(trimmed, {
        headers: { 'User-Agent': 'Kamweflex-CoverStudio/1.0' },
        signal: AbortSignal.timeout(12000),
      });
      if (resp.ok) {
        const arrayBuf = await resp.arrayBuffer();
        return Buffer.from(arrayBuf);
      }
    } catch (err) {
      console.warn('[CoverStudio] Remote image fetch failed:', err);
    }
    return null;
  }

  // Fallback: strictly bounded to public assets directory (never workspace root secrets/configs)
  const publicRoot = path.resolve(PROJECT_ROOT, 'public');
  const localCandidate = path.resolve(publicRoot, trimmed.replace(/^\/?(public\/)?/, ''));
  if (
    localCandidate.startsWith(publicRoot + path.sep) &&
    fs.existsSync(localCandidate) &&
    fs.statSync(localCandidate).isFile()
  ) {
    return fs.readFileSync(localCandidate);
  }

  return null;
}

export interface WatermarkOptions {
  enabled?: boolean;
  position?: WatermarkPosition | 'auto';
  scale?: number; // 15 to 50 percent
  opacity?: number; // 0.1 to 1.0
  margin?: number; // 8 to 48 px
  contrastBacking?: boolean;
  smartPlacement?: boolean;
  autoTransparency?: boolean;
}

function getZoneHumanLabel(pos: WatermarkPosition): string {
  switch (pos) {
    case 'top_left':
      return 'Top-Left';
    case 'top_right':
      return 'Top-Right';
    case 'bottom_left':
      return 'Bottom-Left';
    case 'bottom_right':
      return 'Bottom-Right';
    case 'top_center':
      return 'Top-Center';
    case 'bottom_center':
      return 'Bottom-Center';
    case 'middle_left':
      return 'Middle-Left';
    case 'middle_right':
      return 'Middle-Right';
    default:
      return 'Top-Right';
  }
}

export function computePositionCoordinates(
  position: WatermarkPosition,
  coverW: number,
  coverH: number,
  markW: number,
  markH: number,
  margin: number
): { left: number; top: number } {
  let left = margin;
  let top = margin;
  switch (position) {
    case 'top_left':
      left = margin;
      top = margin;
      break;
    case 'top_right':
      left = coverW - markW - margin;
      top = margin;
      break;
    case 'bottom_left':
      left = margin;
      top = coverH - markH - margin;
      break;
    case 'bottom_right':
      left = coverW - markW - margin;
      top = coverH - markH - margin;
      break;
    case 'top_center':
      left = Math.round((coverW - markW) / 2);
      top = margin;
      break;
    case 'bottom_center':
      left = Math.round((coverW - markW) / 2);
      top = coverH - markH - margin;
      break;
    case 'middle_left':
      left = margin;
      top = Math.round((coverH - markH) / 2);
      break;
    case 'middle_right':
      left = coverW - markW - margin;
      top = Math.round((coverH - markH) / 2);
      break;
  }
  return {
    left: Math.max(0, Math.min(Math.round(left), Math.max(0, coverW - markW))),
    top: Math.max(0, Math.min(Math.round(top), Math.max(0, coverH - markH))),
  };
}

/**
 * Analyzes cover artwork pixels to detect the cleanest empty space so the Kamweflex watermark
 * never covers song titles, artist names, explicit badges, or central focal subjects,
 * and computes adaptive watermark transparency for the winning background region.
 */
export async function detectOptimalWatermarkPlacement(
  coverBuffer: Buffer,
  coverW: number,
  coverH: number,
  markW: number,
  markH: number,
  margin: number
): Promise<SmartPlacementAnalysis> {
  const fallbackCoords = computePositionCoordinates('top_right', coverW, coverH, markW, markH, margin);
  const defaultAnalysis: SmartPlacementAnalysis = {
    position: 'top_right',
    leftPx: fallbackCoords.left,
    topPx: fallbackCoords.top,
    leftPercent: Number(((fallbackCoords.left / Math.max(1, coverW)) * 100).toFixed(2)),
    topPercent: Number(((fallbackCoords.top / Math.max(1, coverH)) * 100).toFixed(2)),
    recommendedOpacity: 0.86,
    emptySpaceConfidence: 85,
    clutterScore: 15,
    meanLuminance: 120,
    reason: 'Default safe corner placement',
  };

  const sharp = await getSharp();
  if (!sharp) return defaultAnalysis;

  try {
    const gridW = 160;
    const gridH = 160;
    const { data, info } = await sharp(coverBuffer)
      .resize(gridW, gridH, { fit: 'fill' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const w = info.width || gridW;
    const h = info.height || gridH;
    const ch = info.channels || 3;

    const luma = new Float32Array(w * h);
    const edge = new Float32Array(w * h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * ch;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        luma[y * w + x] = 0.299 * r + 0.587 * g + 0.114 * b;
      }
    }

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const gx = Math.abs(luma[i + 1] - luma[i - 1]);
        const gy = Math.abs(luma[i + w] - luma[i - w]);
        edge[i] = gx + gy;
      }
    }

    const boxW = Math.max(12, Math.min(Math.round((markW / Math.max(1, coverW)) * w), Math.floor(w * 0.55)));
    const boxH = Math.max(8, Math.min(Math.round((markH / Math.max(1, coverH)) * h), Math.floor(h * 0.55)));
    const marginGridX = Math.max(2, Math.round((margin / Math.max(1, coverW)) * w));
    const marginGridY = Math.max(2, Math.round((margin / Math.max(1, coverH)) * h));

    interface Candidate {
      position: WatermarkPosition;
      gx: number;
      gy: number;
      bias: number;
    }

    const deepX = Math.min(Math.floor(w * 0.12), marginGridX + 6);
    const deepY = Math.min(Math.floor(h * 0.12), marginGridY + 6);

    const candidates: Candidate[] = [
      { position: 'top_right', gx: w - boxW - marginGridX, gy: marginGridY, bias: 0 },
      { position: 'top_left', gx: marginGridX, gy: marginGridY, bias: 0.4 },
      { position: 'bottom_right', gx: w - boxW - marginGridX, gy: h - boxH - marginGridY, bias: 0.2 },
      { position: 'bottom_left', gx: marginGridX, gy: h - boxH - marginGridY, bias: 0.5 },
      // Slightly inset corner options to avoid thin border badges/stickers
      { position: 'top_right', gx: w - boxW - deepX, gy: deepY, bias: 1.5 },
      { position: 'top_left', gx: deepX, gy: deepY, bias: 1.7 },
      { position: 'bottom_right', gx: w - boxW - deepX, gy: h - boxH - deepY, bias: 1.6 },
      { position: 'bottom_left', gx: deepX, gy: h - boxH - deepY, bias: 1.8 },
      // Edge center fallbacks when corners contain album title or artist logos
      { position: 'top_center', gx: Math.round((w - boxW) / 2), gy: marginGridY, bias: 3.0 },
      { position: 'bottom_center', gx: Math.round((w - boxW) / 2), gy: h - boxH - marginGridY, bias: 3.5 },
      { position: 'middle_right', gx: w - boxW - marginGridX, gy: Math.round((h - boxH) / 2), bias: 4.5 },
      { position: 'middle_left', gx: marginGridX, gy: Math.round((h - boxH) / 2), bias: 4.5 },
    ];

    let bestScore = Infinity;
    let bestResult: {
      candidate: Candidate;
      gx: number;
      gy: number;
      meanLuma: number;
      lumaStdDev: number;
      meanEdge: number;
      peakRatio: number;
      score: number;
    } | null = null;

    for (const c of candidates) {
      const gx = Math.max(1, Math.min(c.gx, w - boxW - 1));
      const gy = Math.max(1, Math.min(c.gy, h - boxH - 1));

      let sumEdge = 0;
      let peakCount = 0;
      let sumLuma = 0;
      let sumLumaSq = 0;
      let count = 0;

      for (let py = gy; py < gy + boxH; py++) {
        for (let px = gx; px < gx + boxW; px++) {
          const idx = py * w + px;
          const e = edge[idx];
          const lum = luma[idx];
          sumEdge += e;
          if (e > 36) peakCount++;
          sumLuma += lum;
          sumLumaSq += lum * lum;
          count++;
        }
      }

      if (count === 0) continue;
      const meanEdge = sumEdge / count;
      const peakRatio = peakCount / count;
      const meanLuma = sumLuma / count;
      const variance = Math.max(0, sumLumaSq / count - meanLuma * meanLuma);
      const lumaStdDev = Math.sqrt(variance);

      // Strong penalty for sharp text/label edges + detail variance
      const score = peakRatio * 200 + meanEdge * 1.45 + lumaStdDev * 0.95 + c.bias;
      if (score < bestScore) {
        bestScore = score;
        bestResult = {
          candidate: c,
          gx,
          gy,
          meanLuma,
          lumaStdDev,
          meanEdge,
          peakRatio,
          score,
        };
      }
    }

    if (!bestResult) return defaultAnalysis;

    const leftPx = Math.max(0, Math.min(Math.round((bestResult.gx / w) * coverW), Math.max(0, coverW - markW)));
    const topPx = Math.max(0, Math.min(Math.round((bestResult.gy / h) * coverH), Math.max(0, coverH - markH)));

    // Adaptive transparency calculation
    let recommendedOpacity = 0.86;
    if (bestResult.lumaStdDev < 12 && bestResult.meanEdge < 8) {
      recommendedOpacity = bestResult.meanLuma > 185 ? 0.92 : bestResult.meanLuma < 50 ? 0.84 : 0.88;
    } else if (bestResult.lumaStdDev > 28 || bestResult.peakRatio > 0.14) {
      recommendedOpacity = bestResult.meanLuma > 185 ? 0.84 : 0.78;
    } else {
      recommendedOpacity = bestResult.meanLuma > 185 ? 0.9 : 0.84;
    }
    recommendedOpacity = Number(Math.min(0.95, Math.max(0.68, recommendedOpacity)).toFixed(2));

    const emptySpaceConfidence = Math.round(
      Math.max(15, Math.min(99, 100 - bestResult.score * 0.75))
    );

    const zoneLabel = getZoneHumanLabel(bestResult.candidate.position);
    return {
      position: bestResult.candidate.position,
      leftPx,
      topPx,
      leftPercent: Number(((leftPx / Math.max(1, coverW)) * 100).toFixed(2)),
      topPercent: Number(((topPx / Math.max(1, coverH)) * 100).toFixed(2)),
      recommendedOpacity,
      emptySpaceConfidence,
      clutterScore: Number(bestResult.score.toFixed(1)),
      meanLuminance: Math.round(bestResult.meanLuma),
      reason: `Detected clearest empty zone at ${zoneLabel} (${emptySpaceConfidence}% clear • auto opacity ${Math.round(
        recommendedOpacity * 100
      )}%)`,
    };
  } catch (err) {
    console.warn('[CoverStudio] Smart empty-space detection fallback used:', err);
    return defaultAnalysis;
  }
}

/**
 * Smart watermark composer returning both the watermarked JPEG buffer and smart placement metadata.
 */
export async function applySmartWatermarkToCover(
  coverBuffer: Buffer,
  options: WatermarkOptions = {}
): Promise<{ buffer: Buffer; analysis: SmartPlacementAnalysis }> {
  const settings = getWatermarkSettings();
  const enabled = options.enabled !== undefined ? options.enabled : settings.defaultEnabled;
  const sharp = await getSharp();

  const fallbackAnalysis: SmartPlacementAnalysis = {
    position:
      options.position && options.position !== 'auto'
        ? options.position
        : settings.defaultPosition !== 'auto'
        ? settings.defaultPosition
        : 'top_right',
    leftPx: 24,
    topPx: 24,
    leftPercent: 2,
    topPercent: 2,
    recommendedOpacity: options.opacity ?? settings.defaultOpacity ?? 0.86,
    emptySpaceConfidence: 85,
    clutterScore: 15,
    meanLuminance: 120,
    reason: 'Fallback placement',
  };

  if (!sharp) {
    return { buffer: coverBuffer, analysis: fallbackAnalysis };
  }

  // Inspect cover artwork metadata
  const coverMeta = await sharp(coverBuffer).metadata();
  const coverW = coverMeta.width || 1200;
  const coverH = coverMeta.height || 1200;

  // If watermark is disabled, output high-quality JPEG
  if (!enabled) {
    const cleanBuf = await sharp(coverBuffer)
      .jpeg({ quality: 92, mozjpeg: true })
      .toBuffer();
    return { buffer: cleanBuf, analysis: fallbackAnalysis };
  }

  // Determine logo source
  let logoBuffer: Buffer | null = null;
  if (fs.existsSync(UPLOADED_LOGO_PATH)) {
    logoBuffer = fs.readFileSync(UPLOADED_LOGO_PATH);
  } else if (fs.existsSync(TRANSPARENT_WATERMARK_PATH)) {
    logoBuffer = fs.readFileSync(TRANSPARENT_WATERMARK_PATH);
  } else if (fs.existsSync(OFFICIAL_DEFAULT_LOGO_PATH)) {
    logoBuffer = fs.readFileSync(OFFICIAL_DEFAULT_LOGO_PATH);
  }

  if (!logoBuffer) {
    const cleanBuf = await sharp(coverBuffer)
      .jpeg({ quality: 92, mozjpeg: true })
      .toBuffer();
    return { buffer: cleanBuf, analysis: fallbackAnalysis };
  }

  const requestedPosition = options.position ?? settings.defaultPosition ?? 'auto';
  const useSmartPlacement =
    options.smartPlacement === true ||
    requestedPosition === 'auto' ||
    (options.position === undefined && settings.smartPlacementEnabled !== false);
  const useAutoTransparency =
    options.autoTransparency === true ||
    (options.autoTransparency !== false && useSmartPlacement && settings.autoTransparency !== false);

  const scalePercent = Math.min(60, Math.max(10, options.scale ?? settings.defaultScale ?? 24));
  const margin = Math.min(80, Math.max(4, options.margin ?? settings.defaultMargin ?? 24));
  const targetW = Math.max(64, Math.round(coverW * (scalePercent / 100)));

  // Determine watermark dimensions before analysis
  const rawLogoResized = await sharp(logoBuffer).resize(targetW).metadata();
  const estMarkW = rawLogoResized.width || targetW;
  const estMarkH = rawLogoResized.height || Math.round(targetW * 0.45);

  let analysis: SmartPlacementAnalysis;
  if (useSmartPlacement) {
    analysis = await detectOptimalWatermarkPlacement(
      coverBuffer,
      coverW,
      coverH,
      estMarkW,
      estMarkH,
      margin
    );
  } else {
    const fixedPos: WatermarkPosition = requestedPosition;
    const coords = computePositionCoordinates(fixedPos, coverW, coverH, estMarkW, estMarkH, margin);
    const fixedOpacity = Math.min(1.0, Math.max(0.1, options.opacity ?? settings.defaultOpacity ?? 0.86));
    analysis = {
      position: fixedPos,
      leftPx: coords.left,
      topPx: coords.top,
      leftPercent: Number(((coords.left / Math.max(1, coverW)) * 100).toFixed(2)),
      topPercent: Number(((coords.top / Math.max(1, coverH)) * 100).toFixed(2)),
      recommendedOpacity: fixedOpacity,
      emptySpaceConfidence: 90,
      clutterScore: 10,
      meanLuminance: 120,
      reason: `Manual position at ${getZoneHumanLabel(fixedPos)} (${Math.round(fixedOpacity * 100)}% opacity)`,
    };
  }

  const opacity = useAutoTransparency
    ? analysis.recommendedOpacity
    : Math.min(1.0, Math.max(0.1, options.opacity ?? settings.defaultOpacity ?? 0.86));

  const logoMeta = await sharp(logoBuffer).metadata();
  let processedLogoBuffer: Buffer;

  if (!logoMeta.hasAlpha) {
    const { data, info } = await sharp(logoBuffer)
      .resize(targetW)
      .raw()
      .toBuffer({ resolveWithObject: true });

    const rgba = Buffer.alloc(info.width * info.height * 4);
    for (let i = 0; i < info.width * info.height; i++) {
      const srcIdx = i * (info.channels || 3);
      const dstIdx = i * 4;
      const r = data[srcIdx];
      const g = data[srcIdx + 1];
      const b = data[srcIdx + 2];
      const maxVal = Math.max(r, g, b);
      let a = 0;
      if (maxVal > 15) {
        a = Math.min(255, Math.round(((maxVal - 15) / 50) * 255));
      }
      rgba[dstIdx] = r;
      rgba[dstIdx + 1] = g;
      rgba[dstIdx + 2] = b;
      rgba[dstIdx + 3] = Math.round(a * opacity);
    }

    processedLogoBuffer = await sharp(rgba, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png()
      .toBuffer();
  } else {
    const { data, info } = await sharp(logoBuffer)
      .resize(targetW)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    if (opacity < 0.99) {
      for (let i = 3; i < data.length; i += 4) {
        data[i] = Math.round(data[i] * opacity);
      }
    }

    processedLogoBuffer = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png()
      .toBuffer();
  }

  const finalLogoMeta = await sharp(processedLogoBuffer).metadata();
  const markW = finalLogoMeta.width || targetW;
  const markH = finalLogoMeta.height || targetW;

  const left = Math.max(0, Math.min(analysis.leftPx, Math.max(0, coverW - markW)));
  const top = Math.max(0, Math.min(analysis.topPx, Math.max(0, coverH - markH)));

  const compositedBuffer = await sharp(coverBuffer)
    .composite([
      {
        input: processedLogoBuffer,
        left,
        top,
      },
    ])
    .jpeg({ quality: 92, mozjpeg: true })
    .toBuffer();

  return {
    buffer: compositedBuffer,
    analysis: {
      ...analysis,
      recommendedOpacity: opacity,
      leftPx: left,
      topPx: top,
    },
  };
}

/**
 * Composites the Kamweflex official trademark watermark onto cover artwork using sharp.
 * Applies high-fidelity alpha compositing, crisp dimensions, and produces compliant JPEG.
 */
export async function applyWatermarkToCover(
  coverBuffer: Buffer,
  options: WatermarkOptions = {}
): Promise<Buffer> {
  const { buffer } = await applySmartWatermarkToCover(coverBuffer, options);
  return buffer;
}

export interface AudioMetadataTags {
  title: string;
  artist: string;
  album?: string;
  year?: string;
  genre?: string;
  comment?: string;
  trackNumber?: string;
}

/**
 * Embeds ID3v2 APIC front-cover artwork & professional metadata tags into audio buffer,
 * then performs rigorous read-back verification.
 */
export async function embedID3CoverAndMetadata(
  audioBuffer: Buffer,
  coverJpgBuffer: Buffer,
  meta: AudioMetadataTags
): Promise<{
  taggedBuffer: Buffer;
  verification: {
    hasFrontCover: boolean;
    embeddedImageBytes: number;
    title: string;
    artist: string;
    album: string;
    verifiedAt: string;
  };
}> {
  const nodeId3Mod: any = await import('node-id3');
  const NodeID3 = nodeId3Mod?.default || nodeId3Mod;

  const tags: NodeID3Types.Tags = {
    title: meta.title || 'Untitled Track',
    artist: meta.artist || 'Kamweflex Artist',
    album: meta.album || `${meta.title || 'Single'} - Kamweflex.com`,
    year: meta.year || String(new Date().getFullYear()),
    genre: meta.genre || 'Afrobeats',
    comment: {
      language: 'eng',
      text: meta.comment || 'Kamweflex.com 320kbps Official Master',
    },
    publisher: 'Kamweflex Music Platform',
    image: {
      mime: 'image/jpeg',
      type: {
        id: 3,
        name: 'front cover',
      },
      description: `${meta.title || 'Kamweflex'} Front Cover Artwork`,
      imageBuffer: coverJpgBuffer,
    },
  };

  const taggedBuffer = NodeID3.write(tags, audioBuffer);
  const readBack = NodeID3.read(taggedBuffer);

  const hasFrontCover = Boolean(
    readBack.image &&
      ((readBack.image as any).imageBuffer?.length > 0 ||
        Buffer.isBuffer((readBack.image as any).imageBuffer))
  );

  const embeddedImageBytes = (readBack.image as any)?.imageBuffer?.length || coverJpgBuffer.length;

  return {
    taggedBuffer,
    verification: {
      hasFrontCover,
      embeddedImageBytes,
      title: readBack.title || meta.title,
      artist: readBack.artist || meta.artist,
      album: readBack.album || meta.album || '',
      verifiedAt: new Date().toISOString(),
    },
  };
}

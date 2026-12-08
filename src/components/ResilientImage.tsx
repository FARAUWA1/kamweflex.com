import React, { useEffect, useMemo, useState } from 'react';
import {
  BRAND_LOGO_URL,
  DEFAULT_AVATAR_URL,
  DEFAULT_COVER_URL,
  DEFAULT_VIDEO_POSTER_URL,
  resolvePlayableMediaUrl,
} from '../firebase';

import { getCachedPerformanceSettings } from '../services/performanceOptimizationService';

export type ResilientImageKind = 'cover' | 'avatar' | 'video' | 'logo';

export function normalizeMediaAssetUrl(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  // Fix accidental /public/ prefixes that break Vite & Vercel deployments
  if (trimmed.startsWith('/public/')) {
    return trimmed.slice('/public'.length);
  }
  if (trimmed.startsWith('public/')) {
    return `/${trimmed.slice('public/'.length)}`;
  }

  // Fix relative paths to static public directories missing a leading slash
  if (
    /^(images|covers|artists|videos|assets|uploads|api\/media)\//i.test(trimmed)
  ) {
    return `/${trimmed}`;
  }

  return trimmed;
}

export interface ResilientImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallbackSrc?: string | null;
  storagePath?: string | null;
  kind?: ResilientImageKind;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  fallbackSrc,
  storagePath,
  kind = 'cover',
  onError,
  loading,
  decoding = 'async',
  referrerPolicy = 'no-referrer',
  ...rest
}) => {
  const effectiveLoading =
    loading ?? (getCachedPerformanceSettings().lazyLoadingOffscreen ? 'lazy' : 'eager');
  const [resolvedVaultUrl, setResolvedVaultUrl] = useState<string>('');
  const [failedUrls, setFailedUrls] = useState<string[]>([]);

  const terminalDefault = useMemo(() => {
    if (kind === 'avatar') return DEFAULT_AVATAR_URL;
    if (kind === 'video') return DEFAULT_VIDEO_POSTER_URL;
    if (kind === 'logo') return BRAND_LOGO_URL;
    return DEFAULT_COVER_URL;
  }, [kind]);

  // Reset fallback state whenever primary source changes
  useEffect(() => {
    setFailedUrls([]);
    setResolvedVaultUrl('');
  }, [src, fallbackSrc, storagePath]);

  // Build ordered unique candidate chain:
  // 1. Primary src (unless primary is an ephemeral /uploads/... URL while we already have a non-upload durable fallbackSrc)
  // 2. Async resolved cloud/vault URL from storagePath or /api/media/:id
  // 3. Explicit fallbackSrc (e.g. originalCoverUrl)
  // 4. Bundled Kamweflex logo (/images/kamweflex-logo.png)
  // 5. Guaranteed local SVG fallback (/covers/default-cover.svg, /artists/default-avatar.svg, /videos/default-poster.svg)
  const candidates = useMemo(() => {
    const primary = normalizeMediaAssetUrl(src);
    const secondary = normalizeMediaAssetUrl(fallbackSrc);
    const vaultResolved = normalizeMediaAssetUrl(resolvedVaultUrl);

    const list: string[] = [];
    const pushUnique = (u: string) => {
      if (u && !list.includes(u)) list.push(u);
    };

    const primaryIsEphemeralUpload = primary.startsWith('/uploads/');
    const secondaryIsDurable =
      Boolean(secondary) && !secondary.startsWith('/uploads/');

    if (kind === 'cover' && secondary) {
      // Prefer the original uploaded artwork over any processed/watermarked derivative.
      pushUnique(secondary);
      pushUnique(primary);
      pushUnique(vaultResolved);
    } else if (primaryIsEphemeralUpload && secondaryIsDurable) {
      pushUnique(secondary);
      pushUnique(vaultResolved);
      pushUnique(primary);
    } else {
      pushUnique(primary);
      pushUnique(vaultResolved);
      pushUnique(secondary);
    }

    if (kind !== 'avatar') {
      pushUnique(BRAND_LOGO_URL);
    }
    pushUnique(terminalDefault);
    return list;
  }, [src, fallbackSrc, resolvedVaultUrl, kind, terminalDefault]);

  // Proactively hydrate Firestore/Storage object URLs if primary/fallback fail or storagePath is provided for missing URLs
  useEffect(() => {
    const primary = normalizeMediaAssetUrl(src);
    const cleanPath = String(storagePath || '').trim();
    const isVaultOrGsPrimary =
      primary.startsWith('/api/media/') ||
      primary.startsWith('firestore://mediaFiles/') ||
      primary.startsWith('gs://');
    const needsLookup =
      !primary ||
      failedUrls.includes(primary) ||
      isVaultOrGsPrimary ||
      cleanPath.startsWith('gs://') ||
      cleanPath.startsWith('firestore://mediaFiles/');

    if (!needsLookup || (!cleanPath && !isVaultOrGsPrimary)) {
      return;
    }

    let cancelled = false;
    void resolvePlayableMediaUrl(primary, cleanPath || primary)
      .then((resolved) => {
        if (!cancelled && resolved && resolved !== primary) {
          setResolvedVaultUrl(resolved);
        }
      })
      .catch(() => {
        // Non-blocking fallback
      });

    return () => {
      cancelled = true;
    };
  }, [src, storagePath, failedUrls]);

  const activeSrc =
    candidates.find((url) => !failedUrls.includes(url)) || terminalDefault;

  return (
    <img
      {...rest}
      src={activeSrc}
      loading={effectiveLoading}
      decoding={decoding}
      referrerPolicy={referrerPolicy}
      onError={(e) => {
        const failed = activeSrc;
        if (failed && failed !== terminalDefault && !failedUrls.includes(failed)) {
          setFailedUrls((prev) => (prev.includes(failed) ? prev : [...prev, failed]));
        }
        onError?.(e);
      }}
    />
  );
};

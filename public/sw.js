/* Kamweflex Official Service Worker — Strict 2-Track LRU Audio Playback Cache & App Shell */
const CACHE_VERSION = 'kamweflex-v13';
const APP_SHELL_CACHE = `${CACHE_VERSION}-shell`;
const OFFLINE_TRACKS_CACHE = `${CACHE_VERSION}-offline-tracks`;
const MEDIA_COVER_CACHE = `${CACHE_VERSION}-covers`;
const FONT_STATIC_CACHE = `${CACHE_VERSION}-fonts`;
const API_DATA_CACHE = `${CACHE_VERSION}-api`;
const MAX_OFFLINE_TRACKS = 2;
const OFFLINE_INDEX_URL = '/api/offline/recent-tracks-index.json';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json?v=20261122',
  '/favicon.png?v=20261122',
  '/apple-touch-icon.png?v=20261122',
  '/pwa-192x192.png?v=20261122',
  '/pwa-512x512.png?v=20261122',
  '/assets/aistudio/kamweflex_logo_transparent_under200kb_3ba1cb22.webp',
  '/images/kamweflex-watermark.png',
  '/images/kamweflex-logo.png',
  '/covers/default-cover.svg',
  '/artists/default-avatar.svg',
  '/videos/default-poster.svg',
];

const seenPushTags = new Set();

function fetchWithTimeout(request, options = {}, timeoutMs = 4500) {
  return new Promise((resolve, reject) => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => {
      if (controller) controller.abort();
      reject(new Error('Network timeout'));
    }, timeoutMs);

    fetch(request, controller ? { ...options, signal: controller.signal } : options)
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Produces a canonical audio resource key so duplicate requests or volatile flags
 * (?download=1, ?_t=..., ?title=..., ?artist=...) never create duplicate LRU cache entries,
 * while preserving essential cloud token params (e.g. Firebase Storage alt & token).
 */
function normalizeAudioCacheKey(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    ['download', '_t', 't', 'cb', 'cachebust', 'title', 'artist', 'dlToken'].forEach((p) =>
      parsed.searchParams.delete(p)
    );
    return parsed.origin === self.location.origin
      ? `${parsed.pathname}${parsed.search}`
      : parsed.toString();
  } catch {
    return String(rawUrl).trim();
  }
}

async function broadcastOfflineIndex(trimmed) {
  const clients = await self.clients.matchAll();
  for (const client of clients) {
    client.postMessage({
      type: 'KAMWEFLEX_OFFLINE_TRACKS_SYNCED',
      count: trimmed.length,
      tracks: trimmed,
    });
  }
}

async function readOfflineIndex(cache) {
  let recentTracks = [];
  const indexRes = await cache.match(OFFLINE_INDEX_URL);
  if (indexRes) {
    try {
      const parsed = await indexRes.json();
      if (Array.isArray(parsed)) recentTracks = parsed;
    } catch {
      recentTracks = [];
    }
  }
  return recentTracks;
}

async function writeOfflineIndex(cache, tracksList) {
  const indexPayload = new Response(JSON.stringify(tracksList), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=31536000',
    },
  });
  await cache.put(OFFLINE_INDEX_URL, indexPayload);
}

/**
 * Updates LRU recency when a playback-cached audio resource is played again.
 */
async function touchOfflineTrackByUrl(requestUrl) {
  const canonical = normalizeAudioCacheKey(requestUrl);
  if (!canonical) return;
  try {
    const cache = await caches.open(OFFLINE_TRACKS_CACHE);
    const current = await readOfflineIndex(cache);
    const idx = current.findIndex(
      (t) =>
        normalizeAudioCacheKey(t.canonicalAudioUrl || t.audioUrl) === canonical ||
        t.audioUrl === requestUrl
    );
    if (idx <= 0) return;
    const hit = { ...current[idx], lastAccessedAt: Date.now() };
    const reordered = [hit, ...current.filter((_, i) => i !== idx)].slice(0, MAX_OFFLINE_TRACKS);
    await writeOfflineIndex(cache, reordered);
    await broadcastOfflineIndex(reordered);
  } catch {
    // non-fatal
  }
}

/**
 * Strict 2-track LRU offline playback cache:
 * - Only triggered after genuine active audio playback starts (never during browsing/search/scroll).
 * - Deduplicates by track ID and canonical audio URL, promoting existing hits to MRU.
 * - Rejects incomplete (206), HTML error pages, or empty audio payloads before modifying LRU.
 * - Evicts ONLY the least-recently-used playback audio past MAX_OFFLINE_TRACKS (2); never touches
 *   app shell, cover artwork (MEDIA_COVER_CACHE), auth, or separate explicit user downloads.
 */
async function cacheListenedTrack(track) {
  if (!track || !track.id || !track.audioUrl) return;
  const canonicalAudioUrl = normalizeAudioCacheKey(track.audioUrl);
  if (!canonicalAudioUrl) return;

  try {
    const cache = await caches.open(OFFLINE_TRACKS_CACHE);
    const existingList = await readOfflineIndex(cache);

    const existingMatch = existingList.find(
      (t) =>
        t.id === track.id ||
        normalizeAudioCacheKey(t.canonicalAudioUrl || t.audioUrl) === canonicalAudioUrl
    );

    let cachedAudioHit =
      (await cache.match(canonicalAudioUrl)) || (await cache.match(track.audioUrl));

    // Only fetch & store if not already cached cleanly; verify complete non-empty audio binary
    if (!cachedAudioHit) {
      try {
        const audioRes = await fetch(canonicalAudioUrl, {
          cache: 'no-cache',
          credentials: 'same-origin',
        });
        const audioCt = (audioRes.headers.get('content-type') || '').toLowerCase();
        const isComplete200 = audioRes.status === 200;
        if (!isComplete200 || audioCt.includes('text/html') || audioCt.includes('application/json')) {
          return;
        }
        const buf = await audioRes.arrayBuffer();
        if (!buf || buf.byteLength < 1024) {
          // Ignore empty, incomplete, or malformed audio writes
          return;
        }
        const normalizedResponse = new Response(buf, {
          status: 200,
          headers: {
            'Content-Type': audioRes.headers.get('content-type') || 'audio/mpeg',
            'Content-Length': String(buf.byteLength),
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'public, max-age=31536000',
          },
        });
        await cache.put(canonicalAudioUrl, normalizedResponse);
        cachedAudioHit = normalizedResponse;
      } catch (err) {
        console.warn('[SW] Could not cache audio stream for LRU slot:', err);
        return;
      }
    }

    if (!cachedAudioHit) return;

    const now = Date.now();
    const filtered = existingList.filter(
      (t) =>
        t.id !== track.id &&
        normalizeAudioCacheKey(t.canonicalAudioUrl || t.audioUrl) !== canonicalAudioUrl
    );

    const updated = [
      {
        id: track.id,
        title: track.title || existingMatch?.title || 'Untitled Track',
        artistName: track.artistName || existingMatch?.artistName || 'Kamweflex Artist',
        album: track.album || existingMatch?.album || '',
        genre: track.genre || existingMatch?.genre || 'Afrobeats',
        audioUrl: canonicalAudioUrl,
        canonicalAudioUrl,
        coverUrl: track.coverUrl || existingMatch?.coverUrl || '',
        cachedAt: existingMatch?.cachedAt || now,
        lastAccessedAt: now,
      },
      ...filtered,
    ];

    const trimmed = updated.slice(0, MAX_OFFLINE_TRACKS);
    const activeCanonicalSet = new Set(
      trimmed.map((item) => normalizeAudioCacheKey(item.canonicalAudioUrl || item.audioUrl))
    );

    if (updated.length > MAX_OFFLINE_TRACKS) {
      const toEvict = updated.slice(MAX_OFFLINE_TRACKS);
      for (const old of toEvict) {
        const oldCanonical = normalizeAudioCacheKey(old.canonicalAudioUrl || old.audioUrl);
        if (oldCanonical && !activeCanonicalSet.has(oldCanonical)) {
          await cache.delete(oldCanonical).catch(() => {});
        }
        if (old.audioUrl && !activeCanonicalSet.has(normalizeAudioCacheKey(old.audioUrl))) {
          await cache.delete(old.audioUrl).catch(() => {});
        }
      }
    }

    // Defensive cleanup: ensure no stale playback audio entries beyond the 2 active LRU keys remain
    const storedKeys = await cache.keys();
    for (const keyReq of storedKeys) {
      const keyPath = normalizeAudioCacheKey(keyReq.url);
      if (keyPath === OFFLINE_INDEX_URL) continue;
      if (!activeCanonicalSet.has(keyPath)) {
        await cache.delete(keyReq).catch(() => {});
      }
    }

    await writeOfflineIndex(cache, trimmed);
    await broadcastOfflineIndex(trimmed);
  } catch (err) {
    console.warn('[SW] cacheListenedTrack LRU error:', err);
  }
}

/**
 * Generates an HTTP 206 Partial Content Response from a cached full Audio buffer,
 * allowing HTML5 audio elements to seek and play offline seamlessly.
 */
function createRangeResponse(arrayBuffer, rangeHeader, mimeType = 'audio/mpeg') {
  const total = arrayBuffer.byteLength;
  const match = rangeHeader ? rangeHeader.match(/bytes=(\d+)-(\d*)/) : null;

  if (!match) {
    return new Response(arrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes',
      },
    });
  }

  const start = parseInt(match[1], 10);
  const end = match[2] ? parseInt(match[2], 10) : total - 1;
  const safeEnd = Math.min(end, total - 1);
  const safeStart = Math.min(start, safeEnd);
  const chunkLength = safeEnd - safeStart + 1;
  const sliced = arrayBuffer.slice(safeStart, safeEnd + 1);

  return new Response(sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Range': `bytes ${safeStart}-${safeEnd}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(chunkLength),
      'Content-Type': mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_SHELL_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => !k.startsWith(CACHE_VERSION))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data && event.data.type === 'CACHE_LISTENED_TRACK') {
    event.waitUntil(cacheListenedTrack(event.data.track));
  }
  if (event.data && event.data.type === 'CLEAR_OFFLINE_TRACKS') {
    event.waitUntil(
      caches.delete(OFFLINE_TRACKS_CACHE).then(() => broadcastOfflineIndex([]))
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept WebSocket, version checks, APK downloads, explicit download streams, or Firebase RPCs
  if (
    url.protocol === 'ws:' ||
    url.protocol === 'wss:' ||
    url.pathname === '/sw.js' ||
    url.pathname === '/api/app-version' ||
    url.pathname === '/apk-info.json' ||
    url.pathname.startsWith('/api/android-apk/') ||
    url.pathname === '/kamweflex.apk' ||
    url.pathname === '/kamwflex.apk' ||
    url.pathname === '/Kamweflex.apk' ||
    url.pathname.endsWith('/download') ||
    url.searchParams.get('download') === '1' ||
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('identitytoolkit.googleapis.com')
  ) {
    return;
  }

  // 1. Offline Index API request
  if (url.pathname === OFFLINE_INDEX_URL) {
    event.respondWith(
      caches.open(OFFLINE_TRACKS_CACHE).then(async (cache) => {
        const recent = await readOfflineIndex(cache);
        return new Response(JSON.stringify(recent.slice(0, MAX_OFFLINE_TRACKS)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      })
    );
    return;
  }

  // 2. Audio playback requests (/api/audio/*, /uploads/processed_audio_*, or audio destination):
  // Serve ONLY from the 2-track LRU cache if present (updating recency), otherwise stream cleanly from network
  // WITHOUT auto-downloading uncached audio files during browsing or initial loads.
  const isAudioUrl =
    url.pathname.startsWith('/api/audio/') ||
    url.pathname.includes('/uploads/processed_audio_') ||
    request.destination === 'audio' ||
    /\.(mp3|wav|m4a|aac)$/i.test(url.pathname);

  if (isAudioUrl) {
    const canonicalKey = normalizeAudioCacheKey(request.url);
    event.respondWith(
      (async () => {
        const cache = await caches.open(OFFLINE_TRACKS_CACHE);
        const cachedResponse =
          (canonicalKey ? await cache.match(canonicalKey) : null) ||
          (await cache.match(request.url)) ||
          (await cache.match(url.pathname));

        if (cachedResponse) {
          event.waitUntil(touchOfflineTrackByUrl(canonicalKey || request.url));
          const rangeHeader = request.headers.get('range');
          if (rangeHeader) {
            const buf = await cachedResponse.arrayBuffer();
            return createRangeResponse(
              buf,
              rangeHeader,
              cachedResponse.headers.get('content-type') || 'audio/mpeg'
            );
          }
          return cachedResponse;
        }

        // Not in 2-track playback LRU cache: stream directly from network without background caching
        return fetch(request);
      })()
    );
    return;
  }

  // 3. Navigation requests: STRICT Network-First with cache: 'no-store' + 4.5s low-coverage glitch fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetchWithTimeout(request, { cache: 'no-store' }, 4500)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(APP_SHELL_CACHE).then((cache) => cache.put('/index.html', clone)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match('/index.html');
          if (cached) return cached;
          return fetch(request);
        })
    );
    return;
  }

  // 4. Google Fonts & font files: Cache-First with background update for instant typography on weak signal
  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com' ||
    request.destination === 'font' ||
    /\.(woff2?|ttf|otf)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.open(FONT_STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((res) => {
            if (res && (res.status === 200 || res.type === 'opaque')) {
              cache.put(request, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
    return;
  }

  // 5. Cover images & brand assets: Stored independently in MEDIA_COVER_CACHE (never affected by audio LRU eviction)
  if (
    request.destination === 'image' ||
    url.pathname.startsWith('/images/') ||
    url.pathname.startsWith('/covers/') ||
    url.pathname.startsWith('/artists/') ||
    url.pathname.startsWith('/videos/') ||
    url.pathname.startsWith('/assets/aistudio/') ||
    url.pathname.startsWith('/uploads/') ||
    /\.(png|jpg|jpeg|webp|svg|gif)$/i.test(url.pathname)
  ) {
    event.respondWith(
      (async () => {
        const coverCache = await caches.open(MEDIA_COVER_CACHE);
        const cached = await coverCache.match(request);
        const cachedCt = cached ? (cached.headers.get('content-type') || '').toLowerCase() : '';
        const validCached = cached && !cachedCt.includes('text/html') ? cached : undefined;

        const networkPromise = fetch(request)
          .then((res) => {
            const ct = (res.headers.get('content-type') || '').toLowerCase();
            if (res && ((res.status === 200 && !ct.includes('text/html')) || res.type === 'opaque')) {
              coverCache.put(request, res.clone()).catch(() => {});
            }
            return res;
          })
          .catch(() => validCached);

        return validCached || networkPromise;
      })()
    );
    return;
  }

  // 6. Vite content-hashed bundles (/assets/index-<hash>.js & .css):
  if (
    url.origin === self.location.origin &&
    url.pathname.startsWith('/assets/') &&
    (request.destination === 'script' || request.destination === 'style')
  ) {
    event.respondWith(
      caches.open(APP_SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) {
          fetch(request)
            .then((fresh) => {
              if (fresh && fresh.status === 200) {
                cache.put(request, fresh.clone()).catch(() => {});
              }
            })
            .catch(() => {});
          return cached;
        }
        const res = await fetch(request);
        if (res && res.status === 200) {
          cache.put(request, res.clone()).catch(() => {});
        }
        return res;
      })
    );
    return;
  }

  // 7. Public catalog & live-sync API GET calls (safe network-first fallback)
  if (
    url.pathname === '/api/catalog/public' ||
    url.pathname === '/api/live-sync/state' ||
    url.pathname === '/api/watermark/settings'
  ) {
    event.respondWith(
      caches.open(API_DATA_CACHE).then(async (cache) => {
        try {
          const netRes = await fetchWithTimeout(request, {}, 5000);
          if (netRes && netRes.status === 200) {
            cache.put(request, netRes.clone()).catch(() => {});
          }
          return netRes;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return new Response(JSON.stringify({ ok: false, offline: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      })
    );
    return;
  }

  // 8. Manifest and static JSON
  if (url.pathname === '/manifest.json') {
    event.respondWith(
      caches.open(APP_SHELL_CACHE).then(async (cache) => {
        try {
          const res = await fetch(request);
          if (res && res.status === 200) {
            cache.put(request, res.clone()).catch(() => {});
          }
          return res;
        } catch {
          const cached = await cache.match(request);
          return cached || fetch(request);
        }
      })
    );
    return;
  }
});

// Listen for Web Push notifications (with strict notification deduplication)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Kamweflex Music & Video',
    body: 'New update from Kamweflex Platform',
    tag: `kfx_${Date.now()}`,
    url: '/',
    icon: '/pwa-192x192.png?v=20261122',
    badge: '/favicon.png?v=20261122',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  if (seenPushTags.has(payload.tag)) return;
  seenPushTags.add(payload.tag);
  if (seenPushTags.size > 80) {
    const first = seenPushTags.values().next().value;
    if (first) seenPushTags.delete(first);
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: payload.icon,
      badge: payload.badge,
      data: { url: payload.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

export interface Env {
  PAYSTACK_SECRET_KEY?: string;
  // Backward-compatible aliases for secrets already configured in the Cloudflare dashboard.
  PAYSTACK_SECRET_KEY_SECURE?: string;
  PAYSTACK_WEBHOOK_SECRET?: string;
  PAYSTACK_PUBLIC_KEY?: string;
  FIREBASE_API_KEY?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_DATABASE_ID?: string;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
  // Fine-grained GitHub token with read-only Contents access for the private APK release.
  GITHUB_TOKEN?: string;
  APP_ORIGIN?: string;
  GEMINI_API_KEY?: string;
  SPOTIFY_CLIENT_ID?: string;
  SPOTIFY_CLIENT_SECRET?: string;
  SPOTIFY_REDIRECT_URI?: string;
  LIVEKIT_URL?: string;
  LIVEKIT_API_KEY?: string;
  LIVEKIT_API_SECRET?: string;
}

const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

const cors = (origin: string, env: Env) => {
  const allowed = (env.APP_ORIGIN || "https://kamweflex-bf4ae.web.app").split(",").map(v => v.trim());
  return {
    "access-control-allow-origin": allowed.includes(origin) ? origin : allowed[0],
    "access-control-allow-methods": "GET,POST,HEAD,OPTIONS",
    "access-control-allow-headers": "Authorization,Content-Type,Range",
    "access-control-expose-headers": "Accept-Ranges,Content-Range,Content-Length,Content-Type,Content-Disposition",
    "access-control-max-age": "86400",
    "vary": "Origin",
  };
};

async function firebaseCaller(request: Request, env: Env) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token || !env.FIREBASE_API_KEY) return null;
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idToken: token }),
  });
  if (!response.ok) return null;
  const body = await response.json() as { users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }> };
  const user = body.users?.[0];
  return user?.localId
    ? { uid: user.localId, email: user.email || "", emailVerified: Boolean(user.emailVerified) }
    : null;
}

const SUPER_ADMIN_EMAIL = "davidfarauwa1@gmail.com";

async function requireWorkerAdmin(
  request: Request,
  env: Env
): Promise<{ ok: true; uid: string; email: string } | { ok: false; response: Response }> {
  const caller = await firebaseCaller(request, env);
  if (!caller) {
    return {
      ok: false,
      response: json({ ok: false, code: "UNAUTHORIZED", error: "Administrator sign-in required." }, 401),
    };
  }
  if (caller.emailVerified && caller.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL) {
    return { ok: true, uid: caller.uid, email: caller.email };
  }
  try {
    const { token } = await getGoogleAccessToken(env);
    const base = firestoreBase(env);
    const [adminDoc, userDoc, storageRoleDoc] = await Promise.all([
      firestoreRequest(`${base}/admins/${encodeURIComponent(caller.uid)}`, token).catch(() => null),
      firestoreRequest(`${base}/users/${encodeURIComponent(caller.uid)}`, token).catch(() => null),
      firestoreRequest(`${base}/storageRbacRoles/${encodeURIComponent(caller.uid)}`, token).catch(() => null),
    ]);
    if (adminDoc?.fields) {
      return { ok: true, uid: caller.uid, email: caller.email };
    }
    const userFields = readFirestoreDocFields(userDoc?.fields);
    if (
      userFields.status === "active" &&
      (userFields.role === "admin" ||
        (Array.isArray(userFields.assignedAdminScopes) && userFields.assignedAdminScopes.length > 0))
    ) {
      return { ok: true, uid: caller.uid, email: caller.email };
    }
    const storageFields = readFirestoreDocFields(storageRoleDoc?.fields);
    if (
      storageFields.storageRole === "super_admin" ||
      storageFields.storageRole === "storage_manager" ||
      storageFields.storageRole === "read_only_admin"
    ) {
      return { ok: true, uid: caller.uid, email: caller.email };
    }
  } catch {
    // Fall through to 403 below
  }
  return {
    ok: false,
    response: json({ ok: false, code: "ADMIN_REQUIRED", error: "Only verified administrators can access this resource." }, 403),
  };
}

async function requireLiveRoomAdmin(
  request: Request,
  env: Env
): Promise<{ ok: true; uid: string; email: string } | { ok: false; response: Response }> {
  const caller = await firebaseCaller(request, env);
  if (!caller) {
    return { ok: false, response: json({ ok: false, code: "UNAUTHORIZED", error: "Administrator sign-in required." }, 401) };
  }
  if (caller.emailVerified && caller.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL) {
    return { ok: true, uid: caller.uid, email: caller.email };
  }
  try {
    const { token } = await getGoogleAccessToken(env);
    const base = firestoreBase(env);
    const [adminDoc, userDoc] = await Promise.all([
      firestoreRequest(`${base}/admins/${encodeURIComponent(caller.uid)}`, token).catch(() => null),
      firestoreRequest(`${base}/users/${encodeURIComponent(caller.uid)}`, token).catch(() => null),
    ]);
    const adminFields = readFirestoreDocFields(adminDoc?.fields);
    const userFields = readFirestoreDocFields(userDoc?.fields);
    const adminScopes = Array.isArray(adminFields.scopes) ? adminFields.scopes.map(String) : [];
    const userScopes = Array.isArray(userFields.assignedAdminScopes) ? userFields.assignedAdminScopes.map(String) : [];
    const hasLiveScope = [...adminScopes, ...userScopes].some((scope) =>
      ["live", "live_rooms", "live_room_management", "live_moderation"].includes(scope.toLowerCase())
    );
    const registryRole = String(adminFields.role || "").toLowerCase();
    const activeUserAdmin = String(userFields.status || "").toLowerCase() === "active" &&
      (String(userFields.role || "").toLowerCase() === "admin" || hasLiveScope);
    const registryAdmin = Boolean(adminDoc?.fields) &&
      (registryRole === "super_admin" || registryRole === "admin" || (registryRole === "moderator" && hasLiveScope));
    if (activeUserAdmin || registryAdmin) return { ok: true, uid: caller.uid, email: caller.email };
  } catch {
    // Fail closed if administrator status cannot be verified.
  }
  return { ok: false, response: json({ ok: false, code: "LIVE_ROOM_ADMIN_REQUIRED", error: "Live Room administrator permission is required." }, 403) };
}

function getPaystackSecret(env: Env): string {
  return (env.PAYSTACK_SECRET_KEY || env.PAYSTACK_SECRET_KEY_SECURE || "").trim();
}

async function paystack(path: string, env: Env, init: RequestInit = {}) {
  const secret = getPaystackSecret(env);
  if (!secret) return json({ ok: false, code: "PAYSTACK_SECRET_NOT_CONFIGURED", error: "Paystack server key is not configured." }, 503);
  const response = await fetch(`https://api.paystack.co${path}`, {
    ...init,
    headers: { authorization: `Bearer ${secret}`, accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers },
  });
  const body = await response.json().catch(() => null);
  return { response, body };
}


function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function encodeBase64UrlText(value: string): string {
  return base64Url(new TextEncoder().encode(value));
}

function normalizeLiveKitUrl(raw: string | undefined): string {
  let trimmed = String(raw || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (trimmed.startsWith("https://")) trimmed = "wss://" + trimmed.slice("https://".length);
  else if (trimmed.startsWith("http://")) trimmed = "ws://" + trimmed.slice("http://".length);
  if (!trimmed.startsWith("wss://") && !trimmed.startsWith("ws://")) return "";
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname || (parsed.protocol !== "wss:" && parsed.protocol !== "ws:")) return "";
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

async function signLiveKitAccessToken(params: {
  apiKey: string;
  apiSecret: string;
  identity: string;
  name: string;
  roomName: string;
  canPublish: boolean;
  canSubscribe: boolean;
  role: string;
  roomAdmin?: boolean;
  ttlSeconds?: number;
}): Promise<{ token: string; expiresAtMs: number }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = Math.max(300, Math.min(21600, params.ttlSeconds ?? 14400));
  const expSec = nowSec + ttl;
  const header = encodeBase64UrlText(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64UrlText(
    JSON.stringify({
      iss: params.apiKey,
      sub: params.identity,
      name: params.name,
      nbf: nowSec - 10,
      exp: expSec,
      metadata: JSON.stringify({
        uid: params.identity,
        role: params.role,
      }),
      video: {
        roomJoin: true,
        room: params.roomName,
        canPublish: params.canPublish,
        canSubscribe: params.canSubscribe,
        canPublishData: true,
        canUpdateOwnMetadata: true,
        ...(params.roomAdmin ? { roomAdmin: true } : {}),
      },
    })
  );
  const unsigned = `${header}.${payload}`;
  const hmacKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(params.apiSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", hmacKey, new TextEncoder().encode(unsigned))
  );
  return {
    token: `${unsigned}.${base64Url(sig)}`,
    expiresAtMs: expSec * 1000,
  };
}

function firestoreValue(value: any): any {
  if (value === null) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(firestoreValue) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, firestoreValue(v)])) } };
}

function readFirestoreValue(value: any): any {
  if (!value || typeof value !== "object") return undefined;
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("bytesValue" in value) return value.bytesValue;
  if ("mapValue" in value) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([k, v]) => [k, readFirestoreValue(v)]));
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(readFirestoreValue);
  return undefined;
}

async function getGoogleAccessToken(env: Env): Promise<{ token: string; account: any }> {
  const raw = (env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (!raw) throw new Error("Firebase service account is not configured.");
  const account = JSON.parse(raw);
  const projectId = (env.FIREBASE_PROJECT_ID || "").trim();
  if (account.type !== "service_account" || !account.client_email || !account.private_key || account.project_id !== projectId) {
    throw new Error("Firebase service account does not match the configured project.");
  }
  const pem = String(account.private_key).replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const binary = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", binary, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const header = encodeBase64UrlText(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = encodeBase64UrlText(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claim;
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const assertion = unsigned + "." + base64Url(signature);
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
  });
  const tokenBody: any = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenBody.access_token) throw new Error("Google service authorization failed.");
  return { token: tokenBody.access_token, account };
}

function firestoreBase(env: Env): string {
  const project = encodeURIComponent(String(env.FIREBASE_PROJECT_ID || "").trim());
  const database = encodeURIComponent(String(env.FIREBASE_DATABASE_ID || "").trim());
  if (!project || !database) throw new Error("Firestore project or database is not configured.");
  return "https://firestore.googleapis.com/v1/projects/" + project + "/databases/" + database + "/documents";
}

async function firestoreRequest(url: string, token: string, init: RequestInit = {}): Promise<any> {
  const response = await fetch(url, {
    ...init,
    headers: { authorization: "Bearer " + token, "content-type": "application/json", ...(init.headers || {}) }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error: any = new Error("Firestore request failed.");
    error.status = response.status;
    error.body = body;
    throw error;
  }
  return body;
}

async function writeLiveRoomAdminAudit(
  base: string,
  token: string,
  actor: { uid: string; email: string },
  action: string,
  broadcastId: string,
  details: Record<string, unknown> = {}
): Promise<void> {
  const id = `live_admin_${actor.uid}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
  const fields: Record<string, unknown> = {
    id: firestoreValue(id),
    adminUid: firestoreValue(actor.uid),
    adminEmail: firestoreValue(actor.email),
    action: firestoreValue(action),
    broadcastId: firestoreValue(broadcastId),
    createdAt: { timestampValue: new Date().toISOString() },
    details: firestoreValue(details),
  };
  await firestoreRequest(`${base}/liveRoomAdminAudit?documentId=${encodeURIComponent(id)}`, token, {
    method: "POST",
    body: JSON.stringify({ fields }),
  });
}

function readFirestoreDocFields(fields: Record<string, any> | undefined): Record<string, any> {
  if (!fields || typeof fields !== "object") return {};
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    const parsed = readFirestoreValue(v);
    if (parsed !== undefined) out[k] = parsed;
  }
  return out;
}

function extractFirestoreDocId(name: unknown): string {
  const s = String(name || "");
  const idx = s.lastIndexOf("/");
  return idx >= 0 ? s.slice(idx + 1) : s;
}

function toEpochMs(raw: any, fallback = 0): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw > 1e12 ? raw : raw > 1e9 ? raw * 1000 : fallback;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    const asNum = Number(trimmed);
    if (Number.isFinite(asNum)) return asNum > 1e12 ? asNum : asNum > 1e9 ? asNum * 1000 : fallback;
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? ms : fallback;
  }
  return fallback;
}

function isQuarantinedCatalogTrack(id: string, title: string): boolean {
  const cleanTitle = String(title || "").toLowerCase().trim();
  return (
    id === "track_1793295524457_od19v" ||
    id.startsWith("seed-") ||
    id.startsWith("track-calm-down") ||
    cleanTitle === "test video"
  );
}

async function firestoreRunCollectionFilterQuery(
  base: string,
  token: string,
  collectionId: string,
  fieldPath: string,
  value: string | boolean,
  limitCount: number
): Promise<Array<{ id: string; fields: Record<string, any>; createTime?: string; updateTime?: string }>> {
  const rows = await firestoreRequest(`${base}:runQuery`, token, {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: "EQUAL",
            value: firestoreValue(value),
          },
        },
        limit: limitCount,
      },
    }),
  });
  if (!Array.isArray(rows)) return [];
  const out: Array<{ id: string; fields: Record<string, any>; createTime?: string; updateTime?: string }> = [];
  for (const row of rows) {
    const doc = row?.document;
    if (!doc?.name) continue;
    out.push({
      id: extractFirestoreDocId(doc.name),
      fields: readFirestoreDocFields(doc.fields),
      createTime: doc.createTime,
      updateTime: doc.updateTime,
    });
  }
  return out;
}

function isQuotaStatusOrError(err: any): boolean {
  const status = Number(err?.status || 0);
  if (status === 429) return true;
  const msg = JSON.stringify(err?.body || err?.message || "").toLowerCase();
  return msg.includes("resource_exhausted") || msg.includes("quota exceeded");
}

function getEdgeDefaultCache(): Cache | null {
  try {
    const c = (globalThis as any).caches;
    return c && c.default ? (c.default as Cache) : null;
  } catch {
    return null;
  }
}

const CATALOG_FRESH_CACHE_KEY = "https://kamweflex-cache.internal/api/public/catalog/fresh-v1";
const CATALOG_STALE_CACHE_KEY = "https://kamweflex-cache.internal/api/public/catalog/stale-v1";

function compactCoverString(val: any): string {
  const s = typeof val === "string" ? val : "";
  if (!s) return "";
  if (s.startsWith("data:") && s.length > 80_000) return "";
  return s;
}

async function buildPublicCatalogSnapshot(env: Env): Promise<Record<string, any>> {
  const { token } = await getGoogleAccessToken(env);
  const base = firestoreBase(env);

  const safeSetting = (docId: string) =>
    firestoreRequest(`${base}/settings/${encodeURIComponent(docId)}`, token)
      .then((doc) => {
        const f = readFirestoreDocFields(doc?.fields);
        return (f.payload && typeof f.payload === "object" ? f.payload : f) as Record<string, any>;
      })
      .catch(() => null);

  const rawTracks = await firestoreRunCollectionFilterQuery(base, token, "tracks", "status", "approved", 120);

  const [
    rawLiveNow,
    rawRecentLives,
    rawSocialPosts,
    rawActiveUsers,
    rawPublishedLyrics,
    themeDoc,
    globalSettingsDoc,
    masterControlsDoc,
    coinEconomyDoc,
    karaokeConfigDoc,
  ] = await Promise.all([
    firestoreRunCollectionFilterQuery(base, token, "liveBroadcasts", "status", "live", 40).catch(() => []),
    firestoreRunCollectionFilterQuery(base, token, "liveBroadcasts", "status", "ended", 40).catch(() => []),
    firestoreRunCollectionFilterQuery(base, token, "socialPosts", "status", "active", 40).catch(() => []),
    firestoreRunCollectionFilterQuery(base, token, "users", "status", "active", 80).catch(() => []),
    firestoreRunCollectionFilterQuery(base, token, "songLyrics", "status", "published", 80).catch(() => []),
    safeSetting("theme"),
    safeSetting("global-settings"),
    safeSetting("master-controls"),
    safeSetting("coin-economy"),
    safeSetting("karaoke-ai-config"),
  ]);

  const tracks = rawTracks
    .map(({ id, fields, createTime }) => {
      const title = String(fields.title || "").trim();
      if (!id || !title || isQuarantinedCatalogTrack(id, title)) return null;
      const createdAtMs = toEpochMs(fields.createdAtMs, 0) || toEpochMs(fields.createdAt, 0) || toEpochMs(createTime, Date.now());
      const rawVideo = String(fields.videoUrl || "");
      const rawMediaType = String(fields.mediaType || "").trim().toLowerCase();
      const mediaType = rawMediaType === "video" || rawMediaType === "audio" ? rawMediaType : rawVideo ? "video" : "audio";
      const origAudio = String(fields.originalAudioUrl || "");
      const procAudio = String(fields.processedAudioUrl || "");
      const audioUrl = String(fields.audioUrl || "") || procAudio || origAudio;
      return {
        id,
        title,
        artistName: String(fields.artistName || "Kamweflex Artist"),
        featuring: String(fields.featuring || ""),
        producer: String(fields.producer || ""),
        album: String(fields.album || ""),
        genre: String(fields.genre || "Afrobeats"),
        year: String(fields.year || "2025"),
        coverUrl: compactCoverString(fields.coverUrl),
        originalCoverUrl: compactCoverString(fields.originalCoverUrl),
        processedCoverUrl: compactCoverString(fields.processedCoverUrl),
        audioUrl,
        originalAudioUrl: origAudio,
        processedAudioUrl: procAudio,
        videoUrl: rawVideo,
        canvasVideoUrl: String(fields.canvasVideoUrl || ""),
        storagePath: String(fields.storagePath || ""),
        coverStoragePath: String(fields.coverStoragePath || ""),
        mediaType,
        duration: String(fields.duration || "3:00"),
        bitrate: String(fields.bitrate || "320kbps"),
        streams: Number(fields.streams || 0),
        downloads: Number(fields.downloads || 0),
        kmCoinsEarned: Number(fields.kmCoinsEarned || 0),
        isPremium: Boolean(fields.isPremium),
        featured: Boolean(fields.featured),
        rank: Number(fields.rank || 0),
        status: String(fields.status || "approved"),
        uploaderId: String(fields.uploaderId || ""),
        uploaderName: String(fields.uploaderName || "Kamweflex Artist"),
        lyrics: typeof fields.lyrics === "string" ? fields.lyrics.slice(0, 6000) : "",
        description: typeof fields.description === "string" ? fields.description.slice(0, 1000) : "",
        createdAtMs,
        createdAt: createdAtMs,
      };
    })
    .filter(Boolean)
    .sort((a: any, b: any) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

  const mapLive = ({ id, fields, createTime, updateTime }: { id: string; fields: Record<string, any>; createTime?: string; updateTime?: string }) => {
    const startedAtMs = toEpochMs(fields.startedAtMs, 0) || toEpochMs(fields.createdAt, 0) || toEpochMs(createTime, Date.now());
    const endedAtMs = toEpochMs(fields.endedAtMs, 0) || toEpochMs(fields.endedAt, 0);
    const lastHeartbeatMs = toEpochMs(fields.lastHeartbeatMs, 0) || startedAtMs || toEpochMs(updateTime, 0);
    const category = String(fields.category || "").trim() || "Music Showcase";
    return {
      id,
      roomId: String(fields.roomId || id),
      artistId: String(fields.artistId || ""),
      artistName: String(fields.artistName || "Kamweflex Artist"),
      artistAvatarUrl: compactCoverString(fields.artistAvatarUrl),
      title: String(fields.title || "Live Session"),
      description: String(fields.description || ""),
      category,
      hasVideo: fields.hasVideo !== false,
      hasAudio: fields.hasAudio !== false,
      status: String(fields.status || "live"),
      visibility: String(fields.visibility || "public").toLowerCase() === "private" ? "private" : "public",
      viewerCount: Number(fields.viewerCount || 0),
      peakViewerCount: Number(fields.peakViewerCount || fields.viewerCount || 0),
      totalLikes: Number(fields.totalLikes || 0),
      totalGiftsCoins: Number(fields.totalGiftsCoins || 0),
      startedAtMs,
      endedAtMs,
      lastHeartbeatMs,
      endedReason: String(fields.endedReason || ""),
      cameraFacing: String(fields.cameraFacing || "front"),
      nowPlayingTrackId: String(fields.nowPlayingTrackId || ""),
      nowPlayingTrackTitle: String(fields.nowPlayingTrackTitle || ""),
      nowPlayingArtistName: String(fields.nowPlayingArtistName || ""),
      nowPlayingCoverUrl: compactCoverString(fields.nowPlayingCoverUrl),
      nowPlayingStartedAtMs: toEpochMs(fields.nowPlayingStartedAtMs, 0),
      nowPlayingPaused: Boolean(fields.nowPlayingPaused),
      activeChallengeId: String(fields.activeChallengeId || ""),
      maxStageGuests: Number(fields.maxStageGuests || 3),
      durationSec: Number(fields.durationSec || 0),
      commentsCount: Number(fields.commentsCount || 0),
      challengesCount: Number(fields.challengesCount || 0),
      guestsCount: Number(fields.guestsCount || 0),
      songRequestsCount: Number(fields.songRequestsCount || 0),
    };
  };

  const nowMs = Date.now();
  const liveBroadcasts = rawLiveNow
    .map(mapLive)
    .filter((b) => b.visibility === "public" && b.status === "live" && b.endedAtMs <= 0 && !b.endedReason && nowMs - (b.lastHeartbeatMs || b.startedAtMs) <= 95_000)
    .sort((a, b) => b.viewerCount - a.viewerCount);

  const recentLiveBroadcasts = rawRecentLives
    .map(mapLive)
    .filter((broadcast: any) => {
      if (broadcast.visibility !== "public") return false;
      const endedAtMs = Number(broadcast.endedAtMs || broadcast.startedAtMs || 0);
      return endedAtMs > 0 && nowMs - endedAtMs <= 24 * 60 * 60 * 1000;
    })
    .sort((a, b) => (b.endedAtMs || b.startedAtMs) - (a.endedAtMs || a.startedAtMs))
    .slice(0, 40);

  const socialPosts = rawSocialPosts
    .map(({ id, fields, createTime }) => ({
      id,
      authorId: String(fields.authorId || ""),
      authorName: String(fields.authorName || "Kamweflex Artist"),
      authorAvatarUrl: compactCoverString(fields.authorAvatarUrl),
      authorRole: String(fields.authorRole || "artist"),
      authorVerified: Boolean(fields.authorVerified),
      type: String(fields.postType || fields.type || "post"),
      postType: String(fields.postType || fields.type || "post"),
      title: String(fields.title || ""),
      body: String(fields.caption || fields.body || fields.spotifyPlaylistDescription || ""),
      mediaUrl: compactCoverString(fields.mediaUrl || fields.trackCoverUrl || fields.spotifyPlaylistImageUrl),
      trackId: String(fields.trackId || ""),
      trackTitle: String(fields.trackTitle || fields.spotifyPlaylistName || ""),
      trackArtist: String(fields.trackArtist || ""),
      trackCoverUrl: compactCoverString(fields.trackCoverUrl),
      likesCount: Number(fields.likesCount || 0),
      commentsCount: Number(fields.commentsCount || 0),
      createdAtMs: toEpochMs(fields.createdAtMs, 0) || toEpochMs(fields.createdAt, 0) || toEpochMs(createTime, 0),
    }))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const artists = rawActiveUsers.map(({ id, fields, updateTime }) => ({
    uid: String(fields.uid || id),
    displayName: String(fields.displayName || "Kamweflex User"),
    stageName: String(fields.stageName || ""),
    avatarUrl: compactCoverString(fields.avatarUrl),
    bannerUrl: compactCoverString(fields.bannerUrl),
    bio: String(fields.bio || "").slice(0, 500),
    country: String(fields.country || "Nigeria"),
    genre: String(fields.genre || "Afrobeats"),
    role: String(fields.role || "listener") === "admin" ? "artist" : String(fields.role || "listener"),
    status: String(fields.status || "active"),
    artistVerified: Boolean(fields.artistVerified),
    artistActivationStatus: String(fields.artistActivationStatus || "none"),
    rank: Number(fields.rank || 0),
    favoritesCount: Number(fields.favoritesCount || 0),
    tracksCount: Number(fields.tracksCount || 0),
    updatedAtMs: toEpochMs(fields.updatedAt, 0) || toEpochMs(updateTime, 0),
  }));

  const songLyrics = rawPublishedLyrics.map(({ id, fields, updateTime }) => ({
    id,
    songId: String(fields.songId || id),
    artistId: String(fields.artistId || ""),
    songTitle: String(fields.trackTitle || fields.songTitle || ""),
    artistName: String(fields.artistName || ""),
    lyricsText: String(fields.lyricsText || "").slice(0, 8000),
    syncedLyrics: Array.isArray(fields.syncedLyrics) ? fields.syncedLyrics : [],
    status: String(fields.status || "published"),
    approvalState: String(fields.approvalState || "approved"),
    syncStatus: String(fields.lastAiSyncStatus || fields.syncStatus || "synced"),
    syncMode: String(fields.synchronizationMethod || fields.syncMode || "ai"),
    language: String(fields.language || "English"),
    updatedAtMs: toEpochMs(fields.updatedAt, 0) || toEpochMs(updateTime, 0),
  }));

  const mergedTheme = {
    ...(themeDoc || {}),
    ...(globalSettingsDoc || {}),
  };

  return {
    ok: true,
    source: "worker_catalog_cache",
    staleFallback: false,
    generatedAtMs: nowMs,
    generatedAt: new Date(nowMs).toISOString(),
    tracks,
    liveBroadcasts,
    recentLiveBroadcasts,
    socialPosts,
    artists,
    songLyrics,
    settings: {
      theme: Object.keys(mergedTheme).length > 0 ? mergedTheme : null,
      masterControls: masterControlsDoc || null,
      coinEconomy: coinEconomyDoc || null,
      karaokeRequireApproval: typeof karaokeConfigDoc?.requireApproval === "boolean" ? karaokeConfigDoc.requireApproval : true,
    },
  };
}

function firestoreFields(fields: Record<string, any>): Record<string, any> {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [
    key,
    key === "createdAt" || key === "updatedAt" ? { timestampValue: value } : firestoreValue(value)
  ]));
}

async function fulfillVerifiedPaystackDeposit(reference: string, userId: string, channel: string, amountKobo: number, env: Env): Promise<any> {
  const amountNaira = amountKobo / 100;
  if (!Number.isSafeInteger(amountKobo) || amountKobo < 10000 || amountKobo % 100 !== 0 || !Number.isSafeInteger(amountNaira)) {
    throw new Error("Verified payment amount is invalid.");
  }
  const { token } = await getGoogleAccessToken(env);
  const base = firestoreBase(env);
  const txId = ("tx_dep_" + reference.replace(/[^a-zA-Z0-9_-]/g, "_")).slice(0, 100);
  const userPath = base + "/users/" + encodeURIComponent(userId);
  const txPath = base + "/transactions/" + encodeURIComponent(txId);
  try {
    const existing = await firestoreRequest(txPath, token);
    if (
      existing?.fields?.reference &&
      readFirestoreValue(existing.fields.reference) === reference &&
      readFirestoreValue(existing.fields.userId) === userId &&
      readFirestoreValue(existing.fields.status) === "completed"
    ) {
      const user = await firestoreRequest(userPath, token);
      return {
        alreadyVerified: true,
        transactionId: txId,
        amountNaira,
        amountCoins: Number(readFirestoreValue(existing.fields.amountCoins) || 0),
        balance: Number(readFirestoreValue(user.fields?.kmCoins) || 0),
        channel
      };
    }
    throw new Error("Deposit reference is already recorded.");
  } catch (error: any) {
    if (error?.status !== 404) throw error;
  }

  const [user, settings] = await Promise.all([
    firestoreRequest(userPath, token),
    firestoreRequest(base + "/settings/coin-economy", token).catch((error: any) => error?.status === 404 ? null : Promise.reject(error))
  ]);
  if (readFirestoreValue(user.fields?.status) !== "active") {
    throw new Error("The KamweFlex account is not active and cannot receive wallet credit.");
  }
  if (readFirestoreValue(user.fields?.lastDepositTxId) === txId) {
    throw new Error("This deposit reference was previously processed; its ledger record needs administrator review.");
  }
  const currentBalance = Number(readFirestoreValue(user.fields?.kmCoins) || 0);
  const nairaPerCoinRaw = readFirestoreValue(settings?.fields?.payload?.mapValue?.fields?.nairaPerCoin);
  const nairaPerCoin = Number(nairaPerCoinRaw || 1);
  if (!Number.isFinite(currentBalance) || currentBalance < 0 || !Number.isFinite(nairaPerCoin) || nairaPerCoin <= 0) {
    throw new Error("Wallet balance or coin conversion setting is invalid.");
  }
  const amountCoins = Number((amountNaira / nairaPerCoin).toFixed(2));
  if (!Number.isFinite(amountCoins) || amountCoins <= 0) throw new Error("Calculated wallet credit is invalid.");
  const balance = Number((currentBalance + amountCoins).toFixed(2));
  const now = new Date().toISOString();
  const userName = String(readFirestoreValue(user.fields?.stageName) || readFirestoreValue(user.fields?.displayName) || "KamweFlex User").slice(0, 130);
  const txName = "projects/" + env.FIREBASE_PROJECT_ID + "/databases/" + env.FIREBASE_DATABASE_ID + "/documents/transactions/" + txId;
  const userNamePath = "projects/" + env.FIREBASE_PROJECT_ID + "/databases/" + env.FIREBASE_DATABASE_ID + "/documents/users/" + userId;
  const txFields = firestoreFields({
    id: txId, userId, userName, type: "deposit", amountCoins, amountNaira,
    status: "completed", reference, payoutDestination: "Paystack Verified (" + String(channel || "PAYSTACK").replace(/_/g, " ").toUpperCase() + ")",
    currencyCode: "NGN", amountLocal: amountNaira, exchangeRateToNgn: 1,
    createdAt: now, updatedAt: now
  });
  const userFields = firestoreFields({ kmCoins: balance, lastDepositTxId: txId, updatedAt: now });
  const commitUrl = base + ":commit";
  try {
    await firestoreRequest(commitUrl, token, {
      method: "POST",
      body: JSON.stringify({
        writes: [
          { update: { name: userNamePath, fields: userFields }, updateMask: { fieldPaths: ["kmCoins", "lastDepositTxId", "updatedAt"] }, currentDocument: { updateTime: user.updateTime } },
          { update: { name: txName, fields: txFields }, currentDocument: { exists: false } }
        ]
      })
    });
    return { alreadyVerified: false, transactionId: txId, amountNaira, amountCoins, balance, channel };
  } catch (error) {
    try {
      const duplicate = await firestoreRequest(txPath, token);
      if (readFirestoreValue(duplicate.fields?.reference) === reference) {
        const latestUser = await firestoreRequest(userPath, token);
        return {
          alreadyVerified: true, transactionId: txId, amountNaira,
          amountCoins: Number(readFirestoreValue(duplicate.fields?.amountCoins) || amountCoins),
          balance: Number(readFirestoreValue(latestUser.fields?.kmCoins) || balance), channel
        };
      }
    } catch {}
    throw error;
  }
}

async function verifyAndFulfillPaystack(reference: string, expectedUserId: string | null, env: Env): Promise<any> {
  const result = await paystack("/transaction/verify/" + encodeURIComponent(reference), env);
  if (result instanceof Response) throw new Error("Paystack server key is not configured.");
  const tx = result.body?.data;
  if (!result.response.ok || !result.body?.status || tx?.status !== "success") throw new Error("Paystack has not confirmed this payment.");
  if (String(tx.reference || "") !== reference || String(tx.currency || "").toUpperCase() !== "NGN") throw new Error("Paystack reference or currency does not match.");
  const metadataUserId = String(tx.metadata?.userId || "");
  if (!metadataUserId || (expectedUserId && metadataUserId !== expectedUserId)) throw new Error("Payment account mismatch.");
  const amountKobo = Number(tx.amount);
  if (!Number.isSafeInteger(amountKobo) || amountKobo < 10000 || amountKobo % 100 !== 0) throw new Error("Verified payment amount is invalid.");
  return await fulfillVerifiedPaystackDeposit(reference, metadataUserId, String(tx.channel || "paystack"), amountKobo, env);
}

async function verifyPaystackWebhookSignature(rawBody: string, signature: string, secret: string): Promise<boolean> {
  if (!signature || !secret) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody)));
  const expected = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.toLowerCase().charCodeAt(i);
  return diff === 0;
}

async function handle(request: Request, env: Env, ctx?: { waitUntil?: (p: Promise<any>) => void }): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === "GET" && (path === "/health" || path === "/api/ping")) {
    return json({
      ok: true,
      service: "kamweflex-backend",
      platform: "kamweflex.com",
      runtime: "cloudflare-workers",
      wsSupported: false,
      serverless: true,
      timestamp: new Date().toISOString(),
      ...(path === "/api/ping" ? { presence: { activeListeners: 0, syncParticipants: 0 } } : {}),
    });
  }
  if (request.method === "POST" && path === "/api/live/gifts/send") {
    const caller = await firebaseCaller(request, env);
    if (!caller) return json({ ok: false, code: "UNAUTHORIZED", error: "Sign in to send gifts." }, 401);
    const body = await request.json().catch(() => ({})) as Record<string, any>;
    const broadcastId = String(body.broadcastId || "").trim();
    const giftId = String(body.giftId || "").trim();
    const recipientUid = String(body.recipientUid || "").trim();
    const requestId = String(body.requestId || "").trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(broadcastId) ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(giftId) ||
        !/^[a-zA-Z0-9_-]{3,128}$/.test(recipientUid) ||
        !/^[a-zA-Z0-9_-]{8,80}$/.test(requestId)) {
      return json({ ok: false, code: "INVALID_GIFT_REQUEST", error: "Gift, room, recipient and request identifiers are required." }, 400);
    }
    if (recipientUid === caller.uid) {
      return json({ ok: false, code: "SELF_GIFT", error: "You cannot gift yourself." }, 400);
    }
    try {
      const { token } = await getGoogleAccessToken(env);
      const base = firestoreBase(env);
      const senderPath = `${base}/users/${encodeURIComponent(caller.uid)}`;
      const recipientPath = `${base}/users/${encodeURIComponent(recipientUid)}`;
      const roomPath = `${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}`;
      const giftPath = `${base}/giftCatalog/${encodeURIComponent(giftId)}`;
      const eventId = `gift_${caller.uid.slice(0, 10)}_${requestId}`.slice(0, 120);
      const txId = `tx_livegift_${caller.uid.slice(0, 10)}_${requestId}`.slice(0, 120);
      const txPath = `${base}/transactions/${encodeURIComponent(txId)}`;
      const commentPath = `${roomPath}/comments/${encodeURIComponent(eventId)}`;
      const earningPath = `${roomPath}/earnings/${encodeURIComponent(recipientUid)}`;
      const invitePath = `${roomPath}/invites/${encodeURIComponent(caller.uid)}`;
      const guestPath = `${roomPath}/guests/${encodeURIComponent(recipientUid)}`;
      const [senderDoc, recipientDoc, roomDoc, giftDoc, earningDoc, duplicateTx, inviteDoc, guestDoc] = await Promise.all([
        firestoreRequest(senderPath, token),
        firestoreRequest(recipientPath, token),
        firestoreRequest(roomPath, token),
        firestoreRequest(giftPath, token),
        firestoreRequest(earningPath, token).catch((error: any) => error?.status === 404 ? null : Promise.reject(error)),
        firestoreRequest(txPath, token).catch((error: any) => error?.status === 404 ? null : Promise.reject(error)),
        firestoreRequest(invitePath, token).catch((error: any) => error?.status === 404 ? null : Promise.reject(error)),
        firestoreRequest(guestPath, token).catch((error: any) => error?.status === 404 ? null : Promise.reject(error))
      ]);
      if (duplicateTx) {
        const previous = readFirestoreDocFields(duplicateTx.fields);
        if (previous.userId !== caller.uid ||
            previous.broadcastId !== broadcastId ||
            previous.giftId !== giftId ||
            previous.recipientId !== recipientUid) {
          return json({ ok: false, code: "IDEMPOTENCY_KEY_REUSED", error: "This gift request ID was already used for a different gift." }, 409);
        }
        return json({ ok: true, alreadyProcessed: true, transactionId: txId, commentId: eventId });
      }
      const sender = readFirestoreDocFields(senderDoc.fields);
      const recipient = readFirestoreDocFields(recipientDoc.fields);
      const room = readFirestoreDocFields(roomDoc.fields);
      const gift = readFirestoreDocFields(giftDoc.fields);
      const earning = readFirestoreDocFields(earningDoc?.fields);
      if (String(sender.status || "") !== "active" || String(recipient.status || "") !== "active") {
        return json({ ok: false, code: "ACCOUNT_INACTIVE", error: "The sender or gift recipient account is not active." }, 403);
      }
      if (String(room.status || "") !== "live") {
        return json({ ok: false, code: "ROOM_NOT_AVAILABLE", error: "This live room is not available for gifting." }, 409);
      }
      if (recipientUid !== String(room.artistId || "")) {
        const guest = readFirestoreDocFields(guestDoc?.fields);
        if (String(guest.uid || "") !== recipientUid || String(guest.status || "") !== "on_stage") {
          return json({ ok: false, code: "RECIPIENT_NOT_ON_STAGE", error: "You can only send a targeted gift to the host or an active stage guest." }, 403);
        }
      }
      if (Array.isArray(room.blockedUserIds) && room.blockedUserIds.includes(caller.uid)) {
        return json({ ok: false, code: "VIEWER_BLOCKED", error: "You cannot send gifts in this live room." }, 403);
      }
      if (String(room.visibility || "public").toLowerCase() === "private" &&
          String(room.artistId || "") !== caller.uid &&
          String(readFirestoreDocFields(inviteDoc?.fields).status || "") !== "accepted") {
        return json({ ok: false, code: "PRIVATE_ROOM_INVITE_REQUIRED", error: "You need an accepted invitation to gift in this private room." }, 403);
      }
      if (gift.enabled === false) {
        return json({ ok: false, code: "GIFT_DISABLED", error: "This gift is currently unavailable." }, 409);
      }
      const amount = Number(gift.priceCoins || 0);
      const balance = Number(sender.kmCoins || 0);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
        return json({ ok: false, code: "INVALID_GIFT_PRICE", error: "This gift has an invalid coin price." }, 409);
      }
      if (!Number.isFinite(balance) || balance < amount) {
        return json({ ok: false, code: "INSUFFICIENT_COINS", error: "You do not have enough KM Coins for this gift." }, 409);
      }
      const settingsDoc = await firestoreRequest(`${base}/settings/coin-economy`, token)
        .catch((error: any) => error?.status === 404 ? null : Promise.reject(error));
      const settingsFields = readFirestoreDocFields(settingsDoc?.fields);
      const economy = settingsFields.payload && typeof settingsFields.payload === "object"
        ? settingsFields.payload : settingsFields;
      const sharePercent = Math.max(0, Math.min(100, Number(economy.artistSharePercent || 80)));
      const isHostGift = recipientUid === String(room.artistId || "");
      const netCoins = isHostGift ? Number((amount * sharePercent / 100).toFixed(2)) : amount;
      const commissionCoins = Number((amount - netCoins).toFixed(2));
      const nairaPerCoin = Math.max(0, Number(economy.nairaPerCoin || 0.01));
      const now = new Date().toISOString();
      const senderName = String(sender.stageName || sender.displayName || caller.email || "KamweFlex User").slice(0, 120);
      const recipientName = String(recipient.stageName || recipient.displayName || "KamweFlex Creator").slice(0, 120);
      const giftName = String(gift.name || "Gift").slice(0, 120);
      const giftEmoji = String(gift.iconEmoji || "🎁").slice(0, 16);
      const bodyText = isHostGift
        ? `Sent ${giftEmoji} ${giftName} (${amount} KM Coins)`
        : `Gifted ${recipientName} ${giftEmoji} ${giftName} (${amount} KM)`;
      const previousEarned = Number(earning.earnedCoins || 0);
      const previousGross = Number(earning.grossGiftCoins || 0);
      const previousCount = Math.max(0, Math.floor(Number(earning.giftCount || 0)));
      const writes: any[] = [
        {
          update: { name: senderDoc.name, fields: firestoreFields({
            kmCoins: Number((balance - amount).toFixed(2)),
            lastWalletTxId: txId,
            updatedAt: now
          }) },
          updateMask: { fieldPaths: ["kmCoins", "lastWalletTxId", "updatedAt"] },
          currentDocument: { updateTime: senderDoc.updateTime }
        },
        {
          update: { name: roomDoc.name, fields: firestoreFields({
            totalGiftsCoins: Number((Number(room.totalGiftsCoins || 0) + amount).toFixed(2)),
            giftsCount: Number(room.giftsCount || 0) + 1,
            lastGiftAtMs: Date.now(),
            lastGiftTransactionId: txId,
            ...(isHostGift ? {
              creatorEarnedCoins: Number((Number(room.creatorEarnedCoins || 0) + netCoins).toFixed(2)),
              platformCommissionCoins: Number((Number(room.platformCommissionCoins || 0) + commissionCoins).toFixed(2))
            } : {}),
            updatedAt: now
          }) },
          updateMask: { fieldPaths: ["totalGiftsCoins", "giftsCount", "lastGiftAtMs", "lastGiftTransactionId", "updatedAt", ...(isHostGift ? ["creatorEarnedCoins", "platformCommissionCoins"] : [])] },
          currentDocument: { updateTime: roomDoc.updateTime }
        },
        {
          update: { name: txPath, fields: firestoreFields({
            id: txId, userId: caller.uid, userName: senderName, type: "tip",
            amountCoins: amount, amountNaira: amount * nairaPerCoin, status: "completed",
            reference: `GIFT-${giftId}-${broadcastId}`, recipientId: recipientUid,
            giftId, giftName, giftEventId: eventId, broadcastId,
            commissionCoins, netRecipientCoins: netCoins, createdAt: now, updatedAt: now
          }) },
          currentDocument: { exists: false }
        },
        {
          update: { name: commentPath, fields: firestoreFields({
            id: eventId, broadcastId, senderId: caller.uid, senderName,
            senderRole: String(sender.role || "listener"), kind: "gift", body: bodyText,
            giftId, giftName, giftEmoji, giftCoins: amount, recipientNetCoins: netCoins,
            transactionId: txId, recipientUid, recipientName, createdAtMs: Date.now(),
            createdAt: now, ...(sender.avatarUrl ? { senderAvatarUrl: String(sender.avatarUrl).slice(0, 500) } : {})
          }) },
          currentDocument: { exists: false }
        }
      ];
      const nextEarning = {
        id: recipientUid, broadcastId, recipientUid, recipientName,
        earnedCoins: Number((previousEarned + netCoins).toFixed(2)),
        grossGiftCoins: Number((previousGross + amount).toFixed(2)),
        giftCount: previousCount + 1, settled: false, lastGiftId: eventId,
        createdAt: earningDoc ? (earning.createdAt || now) : now, updatedAt: now
      };
      if (earningDoc) {
        writes.push({
          update: { name: earningDoc.name, fields: firestoreFields(nextEarning) },
          updateMask: { fieldPaths: Object.keys(nextEarning) },
          currentDocument: { updateTime: earningDoc.updateTime }
        });
      } else {
        writes.push({
          update: { name: earningPath, fields: firestoreFields(nextEarning) },
          currentDocument: { exists: false }
        });
      }
      await firestoreRequest(`${base}:commit`, token, {
        method: "POST",
        body: JSON.stringify({ writes })
      });
      return json({ ok: true, transactionId: txId, commentId: eventId, amountCoins: amount, recipientNetCoins: netCoins });
    } catch (error: any) {
      const status = Number(error?.status || 0);
      const firestoreStatus = String(error?.body?.error?.status || "").toUpperCase();
      const message = String(error?.body?.error?.message || error?.message || "").toLowerCase();
      const conflict = status === 409 || ["ABORTED", "FAILED_PRECONDITION", "ALREADY_EXISTS"].includes(firestoreStatus) ||
        message.includes("update time") || message.includes("already exists") || message.includes("precondition");
      return json({
        ok: false,
        code: conflict ? "GIFT_CONFLICT" : "LIVE_GIFT_FAILED",
        error: conflict ? "The gift state changed. Refresh and try again." : "The gift could not be completed. Please try again.",
        detail: String(error?.body?.error?.message || error?.message || "Unknown Firestore error").slice(0, 240)
      }, conflict ? 409 : 503);
    }
  }

  if (request.method === "POST" && path === "/api/live/settle-session-earnings") {
    const caller = await firebaseCaller(request, env);
    if (!caller) return json({ ok: false, code: "UNAUTHORIZED", error: "Authentication required." }, 401);
    const body = await request.json().catch(() => ({})) as Record<string, any>;
    const broadcastId = String(body.broadcastId || "").trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(broadcastId)) {
      return json({ ok: false, code: "INVALID_BROADCAST_ID", error: "Valid broadcastId is required." }, 400);
    }
    try {
      const { token } = await getGoogleAccessToken(env);
      const base = firestoreBase(env);
      const roomPath = `${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}`;
      const roomDoc = await firestoreRequest(roomPath, token);
      const room = readFirestoreDocFields(roomDoc.fields);
      if (String(room.artistId || "") !== caller.uid) {
        return json({ ok: false, code: "HOST_ONLY", error: "Only the live host can settle this session." }, 403);
      }
      if (String(room.status || "") !== "ended") {
        return json({ ok: false, code: "ROOM_NOT_ENDED", error: "Session earnings can only be settled after the live room has ended." }, 409);
      }

      const earnings: any[] = [];
      let nextPageToken = "";
      do {
        const pageUrl = `${roomPath}/earnings?pageSize=100${nextPageToken ? "&pageToken=" + encodeURIComponent(nextPageToken) : ""}`;
        const page = await firestoreRequest(pageUrl, token);
        if (Array.isArray(page.documents)) earnings.push(...page.documents);
        nextPageToken = String(page.nextPageToken || "");
      } while (nextPageToken);
      let settled = 0;
      let alreadySettled = 0;
      let skipped = 0;
      for (const earningDoc of earnings) {
        const earning = readFirestoreDocFields(earningDoc.fields);
        const recipientUid = String(earning.recipientUid || "").trim();
        const earningId = extractFirestoreDocId(earningDoc.name);
        const amount = Number(earning.earnedCoins || 0);
        if (!recipientUid || recipientUid !== earningId || !Number.isFinite(amount) || amount <= 0) {
          skipped += 1;
          continue;
        }
        if (earning.settled === true) {
          alreadySettled += 1;
          continue;
        }

        const userPath = `${base}/users/${encodeURIComponent(recipientUid)}`;
        const txId = (`live_settle_${broadcastId}_${recipientUid}`).slice(0, 100);
        const txPath = `${base}/transactions/${encodeURIComponent(txId)}`;
        const [userDoc, existingTx] = await Promise.all([
          firestoreRequest(userPath, token),
          firestoreRequest(txPath, token).catch((error: any) => error?.status === 404 ? null : Promise.reject(error))
        ]);
        const now = new Date().toISOString();
        if (existingTx) {
          // A prior atomic settlement already created the ledger. Repair only the
          // escrow marker; never credit the wallet twice.
          await firestoreRequest(`${roomPath}/earnings/${encodeURIComponent(recipientUid)}?updateMask.fieldPaths=settled&updateMask.fieldPaths=settledAt&updateMask.fieldPaths=updatedAt&currentDocument.updateTime=${encodeURIComponent(String(earningDoc.updateTime || ""))}`, token, {
            method: "PATCH",
            body: JSON.stringify({ fields: {
              settled: { booleanValue: true },
              settledAt: { timestampValue: now },
              updatedAt: { timestampValue: now }
            } })
          });
          alreadySettled += 1;
          continue;
        }
        const userFields = readFirestoreDocFields(userDoc.fields);
        if (String(userFields.status || "") !== "active") {
          skipped += 1;
          continue;
        }
        const currentBalance = Number(userFields.kmCoins || 0);
        if (!Number.isFinite(currentBalance) || currentBalance < 0) {
          skipped += 1;
          continue;
        }
        const nextBalance = Number((currentBalance + amount).toFixed(2));
        const grossGiftCoins = Math.max(amount, Number(earning.grossGiftCoins || amount));
        const giftCount = Math.max(0, Math.floor(Number(earning.giftCount || 0)));
        const userName = String(earning.recipientName || userFields.stageName || userFields.displayName || "KamweFlex Creator").slice(0, 120);
        const userUpdate: Record<string, any> = {
          kmCoins: nextBalance,
          lastWalletTxId: txId,
          totalGiftCoinsReceived: Number(userFields.totalGiftCoinsReceived || 0) + grossGiftCoins,
          totalGiftsReceivedCount: Number(userFields.totalGiftsReceivedCount || 0) + giftCount,
          updatedAt: now
        };
        if (recipientUid === String(room.artistId || "")) {
          userUpdate.creatorGiftEarningsCoins = Number(userFields.creatorGiftEarningsCoins || 0) + amount;
        }
        const transactionFields = firestoreFields({
          id: txId,
          userId: recipientUid,
          userName,
          type: "live_gift_settlement",
          amountCoins: amount,
          amountNaira: 0,
          status: "completed",
          reference: `LIVE-SETTLEMENT-${broadcastId}-${recipientUid}`,
          recipientId: recipientUid,
          broadcastId,
          giftCount,
          grossGiftCoins,
          createdAt: now,
          updatedAt: now
        });
        const commitUrl = base + ":commit";
        await firestoreRequest(commitUrl, token, {
          method: "POST",
          body: JSON.stringify({
            writes: [
              {
                update: {
                  name: userDoc.name,
                  fields: firestoreFields(userUpdate)
                },
                updateMask: { fieldPaths: Object.keys(userUpdate) },
                currentDocument: { updateTime: userDoc.updateTime }
              },
              {
                update: {
                  name: earningDoc.name,
                  fields: {
                    settled: { booleanValue: true },
                    settledAt: { timestampValue: now },
                    updatedAt: { timestampValue: now }
                  }
                },
                updateMask: { fieldPaths: ["settled", "settledAt", "updatedAt"] },
                currentDocument: { updateTime: earningDoc.updateTime }
              },
              {
                update: { name: txPath, fields: transactionFields },
                currentDocument: { exists: false }
              }
            ]
          })
        });
        settled += 1;
      }
      return json({ ok: true, broadcastId, settled, alreadySettled, skipped });
    } catch (error: any) {
      return json({
        ok: false,
        code: "LIVE_EARNINGS_SETTLEMENT_FAILED",
        error: "The live ended, but some session earnings could not yet be credited. Please retry settlement.",
        detail: String(error?.body?.error?.message || error?.message || "Unknown Firestore error").slice(0, 300)
      }, 503);
    }
  }

  if (request.method === "POST" && path === "/api/live-battle/notify-start") {
    const caller = await firebaseCaller(request, env);
    if (!caller) return json({ ok: false, code: "UNAUTHORIZED", error: "Authentication required." }, 401);
    const body = await request.json().catch(() => ({})) as Record<string, any>;
    const broadcastId = String(body.broadcastId || "").trim();
    const challengeId = String(body.challengeId || "").trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(broadcastId) || !/^[a-zA-Z0-9_-]{3,128}$/.test(challengeId)) {
      return json({ ok: false, error: "Valid broadcastId and challengeId are required." }, 400);
    }
    const { token: googleToken } = await getGoogleAccessToken(env);
    const base = firestoreBase(env);
    const broadcastPath = `${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}`;
    const challengePath = `${broadcastPath}/challenges/${encodeURIComponent(challengeId)}`;
    const [broadcastDoc, challengeDoc] = await Promise.all([
      firestoreRequest(broadcastPath, googleToken),
      firestoreRequest(challengePath, googleToken),
    ]);
    const broadcast = readFirestoreDocFields(broadcastDoc.fields);
    const challenge = readFirestoreDocFields(challengeDoc.fields);
    if (String(broadcast.artistId || "") !== caller.uid || String(challenge.creatorId || "") !== caller.uid) {
      return json({ ok: false, code: "HOST_ONLY", error: "Only the live host can announce this battle." }, 403);
    }
    if (String(challenge.status || "") !== "active" || String(broadcast.status || "") !== "live") {
      return json({ ok: false, code: "BATTLE_NOT_ACTIVE", error: "This live battle is no longer active." }, 409);
    }
    if (challenge.battlePushSentAt || challenge.battlePushClaimedAt) {
      return json({ ok: true, duplicate: true, sent: 0 });
    }
    // Claim the one-time notification; retry once if a vote updated the challenge concurrently.
    let claimDoc = challengeDoc;
    let claimAcquired = false;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const latestFields = readFirestoreDocFields(claimDoc.fields);
      if (latestFields.battlePushSentAt || latestFields.battlePushClaimedAt) {
        return json({ ok: true, duplicate: true, sent: 0 });
      }
      try {
        await firestoreRequest(
          `${challengePath}?updateMask.fieldPaths=battlePushClaimedAt&currentDocument.updateTime=${encodeURIComponent(String(claimDoc.updateTime || ""))}`,
          googleToken,
          { method: "PATCH", body: JSON.stringify({ fields: { battlePushClaimedAt: { timestampValue: new Date().toISOString() } } }) }
        );
        claimAcquired = true;
        break;
      } catch {
        if (attempt === 0) {
          claimDoc = await firestoreRequest(challengePath, googleToken).catch(() => null);
          if (!claimDoc) break;
        }
      }
    }
    if (!claimAcquired) {
      return json({ ok: false, error: "Could not safely claim this battle notification. Please retry." }, 409);
    }
    // Followers' Android apps subscribe to this host-specific FCM topic.
    // One FCM request keeps this notification path compatible with the Worker free tier.
    const topic = `live_battle_${caller.uid}`;
    const projectId = String(env.FIREBASE_PROJECT_ID || "").trim();
    const hostName = String(broadcast.artistName || challenge.creatorName || "A creator").slice(0, 100);
    const title = "⚔️ LIVE BATTLE STARTED!";
    const messageBody = `A battle is happening in ${hostName}'s live room. Join now and support your favourite contestant!`.slice(0, 180);
    let sent = 0;
    let failed = 0;
    for (let attempt = 0; attempt < 2 && sent === 0; attempt += 1) {
      try {
        const response = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`, {
          method: "POST",
          headers: { authorization: `Bearer ${googleToken}`, "content-type": "application/json" },
          body: JSON.stringify({
            message: {
              topic,
              notification: { title, body: messageBody },
              data: {
                title,
                body: messageBody,
                deepLinkPage: "live_broadcast",
                broadcastId,
                relatedBroadcastId: broadcastId,
                battleId: challengeId,
                notificationType: "live_battle",
              },
              android: { priority: "HIGH", notification: { channelId: "kamweflex_alerts", sound: "default" } },
            },
          }),
        });
        if (response.ok) sent = 1;
        else failed += 1;
      } catch {
        failed += 1;
      }
    }
    if (sent === 0) {
      await firestoreRequest(
        `${challengePath}?updateMask.fieldPaths=battlePushClaimedAt`,
        googleToken,
        { method: "PATCH", body: JSON.stringify({ fields: { battlePushClaimedAt: { nullValue: null } } }) }
      ).catch(() => null);
      return json({ ok: false, sent, failed, error: "Push notification delivery failed; the battle itself is still active." }, 502);
    }
    await firestoreRequest(
      `${challengePath}?updateMask.fieldPaths=battlePushSentAt&updateMask.fieldPaths=battlePushSentCount`,
      googleToken,
      {
        method: "PATCH",
        body: JSON.stringify({
          fields: {
            battlePushSentAt: { timestampValue: new Date().toISOString() },
            battlePushSentCount: { integerValue: String(sent) },
          },
        }),
      }
    );
    return json({ ok: true, sent, failed, topic });
  }
  if (request.method === "GET" && path === "/api/public/catalog") {
    const cache = getEdgeDefaultCache();
    if (cache) {
      const freshHit = await cache.match(CATALOG_FRESH_CACHE_KEY).catch(() => null);
      if (freshHit) {
        const bodyText = await freshHit.text();
        return new Response(bodyText, {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "public, max-age=60, stale-while-revalidate=180",
            "x-kamweflex-cache": "HIT",
          },
        });
      }
    }
    try {
      const snapshot = await buildPublicCatalogSnapshot(env);
      const serialized = JSON.stringify(snapshot);
      if (cache) {
        const saveFresh = cache.put(
          CATALOG_FRESH_CACHE_KEY,
          new Response(serialized, {
            headers: {
              "content-type": "application/json; charset=utf-8",
              "cache-control": "public, max-age=180",
            },
          })
        );
        const saveStale = cache.put(
          CATALOG_STALE_CACHE_KEY,
          new Response(JSON.stringify({ ...snapshot, staleFallback: true }), {
            headers: {
              "content-type": "application/json; charset=utf-8",
              "cache-control": "public, max-age=86400",
            },
          })
        );
        const persistPromise = Promise.allSettled([saveFresh, saveStale]);
        if (ctx?.waitUntil) ctx.waitUntil(persistPromise);
        else await persistPromise;
      }
      return new Response(serialized, {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "public, max-age=60, stale-while-revalidate=180",
          "x-kamweflex-cache": "MISS",
        },
      });
    } catch (error: any) {
      if (cache) {
        const staleHit = await cache.match(CATALOG_STALE_CACHE_KEY).catch(() => null);
        if (staleHit) {
          const staleText = await staleHit.text();
          return new Response(staleText, {
            status: 200,
            headers: {
              "content-type": "application/json; charset=utf-8",
              "cache-control": "public, max-age=30, stale-while-revalidate=120",
              "x-kamweflex-cache": "STALE",
            },
          });
        }
      }
      const quotaExceeded = isQuotaStatusOrError(error);
      const missingCreds = !(env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
      return json(
        {
          ok: false,
          quotaExceeded,
          code: quotaExceeded
            ? "FIRESTORE_QUOTA_EXCEEDED"
            : missingCreds
            ? "FIREBASE_NOT_CONFIGURED"
            : "CATALOG_UNAVAILABLE",
          error: quotaExceeded
            ? "Cloud catalog read limit is temporarily busy."
            : "Public catalog service could not load releases right now.",
        },
        quotaExceeded ? 429 : 503
      );
    }
  }
  const mediaMatch = path.match(/^\/api\/media\/([^/]+)$/);
  if ((request.method === "GET" || request.method === "HEAD") && mediaMatch) {
    const mediaId = decodeURIComponent(mediaMatch[1] || "").trim();
    if (!/^[a-zA-Z0-9._-]{3,160}$/.test(mediaId)) {
      return json({ ok: false, code: "INVALID_MEDIA_ID", error: "Invalid media ID." }, 400);
    }

    const serveBytesWithRange = (
      bytes: Uint8Array<ArrayBuffer>,
      contentType: string,
      cacheHeader: string
    ): Response => {
      const total = bytes.byteLength;
      const rangeHeader = (request.headers.get("range") || "").trim();
      const isHead = request.method === "HEAD";
      const baseHeaders: Record<string, string> = {
        "content-type": contentType,
        "accept-ranges": "bytes",
        "cache-control": "public, max-age=86400, immutable",
        "x-kamweflex-cache": cacheHeader,
      };
      if (rangeHeader.toLowerCase().startsWith("bytes=") && total > 0) {
        const spec = rangeHeader.slice("bytes=".length).split(",")[0].trim();
        const [startRaw, endRaw] = spec.split("-", 2);
        let start = 0;
        let end = total - 1;
        if (startRaw === "" && endRaw !== "") {
          const suffix = Number(endRaw);
          if (Number.isFinite(suffix) && suffix > 0) {
            start = Math.max(0, total - Math.floor(suffix));
          }
        } else {
          const parsedStart = Number(startRaw);
          start = Number.isFinite(parsedStart) && parsedStart >= 0 ? Math.floor(parsedStart) : 0;
          if (endRaw !== undefined && endRaw !== "") {
            const parsedEnd = Number(endRaw);
            if (Number.isFinite(parsedEnd)) {
              end = Math.min(total - 1, Math.floor(parsedEnd));
            }
          }
        }
        if (start < 0 || start >= total || end < start) {
          return new Response(null, {
            status: 416,
            headers: {
              ...baseHeaders,
              "content-range": `bytes */${total}`,
            },
          });
        }
        const slice = bytes.slice(start, end + 1);
        return new Response(isHead ? null : slice, {
          status: 206,
          headers: {
            ...baseHeaders,
            "content-range": `bytes ${start}-${end}/${total}`,
            "content-length": String(slice.byteLength),
          },
        });
      }
      return new Response(isHead ? null : bytes, {
        status: 200,
        headers: {
          ...baseHeaders,
          "content-length": String(total),
        },
      });
    };

    const cache = getEdgeDefaultCache();
    const mediaCacheKey = `https://kamweflex-cache.internal/api/media/${encodeURIComponent(mediaId)}`;
    if (cache) {
      const edgeHit = await cache.match(mediaCacheKey).catch(() => null);
      if (edgeHit) {
        const cachedContentType = edgeHit.headers.get("content-type") || "application/octet-stream";
        const cachedBytes = new Uint8Array(await edgeHit.arrayBuffer());
        return serveBytesWithRange(cachedBytes, cachedContentType, "HIT");
      }
    }

    try {
      const { token } = await getGoogleAccessToken(env);
      const base = firestoreBase(env);
      const docPrefix = `projects/${env.FIREBASE_PROJECT_ID}/databases/${env.FIREBASE_DATABASE_ID}/documents`;
      const manifestDoc = await firestoreRequest(`${base}/mediaFiles/${encodeURIComponent(mediaId)}`, token).catch((err: any) => {
        if (err?.status === 404) return null;
        throw err;
      });
      if (!manifestDoc?.fields) {
        return json({ ok: false, code: "MEDIA_NOT_FOUND", error: "Media file not found." }, 404);
      }
      const fields = readFirestoreDocFields(manifestDoc.fields);
      const mimeType = String(fields.mimeType || "application/octet-stream").trim() || "application/octet-stream";
      const migratedUrl = String(fields.migratedDownloadUrl || "").trim();
      if (migratedUrl.startsWith("https://") || migratedUrl.startsWith("http://")) {
        return new Response(null, {
          status: 302,
          headers: { location: migratedUrl, "cache-control": "public, max-age=3600" },
        });
      }

      const chunkCount = Math.min(200, Math.max(1, Number(fields.chunkCount || 1)));
      const sizeBytes = Math.max(0, Number(fields.sizeBytes || 0));
      const MAX_WORKER_MEDIA_BYTES = 24 * 1024 * 1024;
      if (sizeBytes > MAX_WORKER_MEDIA_BYTES) {
        return json({ ok: false, code: "MEDIA_TOO_LARGE_FOR_WORKER", error: "Media exceeds worker edge buffer limit." }, 413);
      }
      if (request.method === "HEAD" && sizeBytes > 0) {
        return new Response(null, {
          status: 200,
          headers: {
            "content-type": mimeType,
            "accept-ranges": "bytes",
            "content-length": String(sizeBytes),
            "cache-control": "public, max-age=86400",
          },
        });
      }

      const batches: string[][] = [];
      for (let start = 0; start < chunkCount; start += 15) {
        const docs: string[] = [];
        for (let idx = start; idx < Math.min(chunkCount, start + 15); idx++) {
          docs.push(`${docPrefix}/mediaFiles/${mediaId}/chunks/chunk_${idx}`);
        }
        batches.push(docs);
      }

      const batchResults = await Promise.all(
        batches.map((documents) =>
          firestoreRequest(`${base}:batchGet`, token, {
            method: "POST",
            body: JSON.stringify({ documents }),
          })
        )
      );

      const chunksByIdx = new Map<number, Uint8Array>();
      let totalLen = 0;
      for (const rows of batchResults) {
        if (!Array.isArray(rows)) continue;
        for (const row of rows) {
          const found = row?.found;
          if (!found?.name || !found?.fields?.data?.bytesValue) continue;
          const idxStr = String(found.name).split("chunk_").pop() || "";
          const idx = Number(idxStr);
          if (!Number.isInteger(idx)) continue;
          const rawB64 = String(found.fields.data.bytesValue).replace(/\s+/g, "");
          const bin = atob(rawB64);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          chunksByIdx.set(idx, arr);
          totalLen += arr.byteLength;
        }
      }

      if (chunksByIdx.size !== chunkCount || totalLen <= 0 || totalLen > MAX_WORKER_MEDIA_BYTES) {
        return json({ ok: false, code: "MEDIA_ASSEMBLY_INCOMPLETE", error: "Could not assemble media chunks." }, 404);
      }

      const assembled = new Uint8Array(totalLen);
      let offset = 0;
      for (let idx = 0; idx < chunkCount; idx++) {
        const part = chunksByIdx.get(idx);
        if (!part) return json({ ok: false, code: "MEDIA_CHUNK_MISSING", error: "Media chunk missing." }, 404);
        assembled.set(part, offset);
        offset += part.byteLength;
      }

      if (cache) {
        const saveEdge = cache.put(
          mediaCacheKey,
          new Response(assembled, {
            headers: {
              "content-type": mimeType,
              "cache-control": "public, max-age=86400",
            },
          })
        );
        if (ctx?.waitUntil) ctx.waitUntil(saveEdge);
        else await saveEdge;
      }

      return serveBytesWithRange(assembled, mimeType, "MISS");
    } catch (error: any) {
      if (isQuotaStatusOrError(error)) {
        return json({ ok: false, code: "FIRESTORE_QUOTA_EXCEEDED", error: "Media quota busy." }, 429);
      }
      return json({ ok: false, code: "MEDIA_FETCH_FAILED", error: "Could not fetch media." }, 502);
    }
  }
  if (request.method === "GET" && path === "/api/app-version") {
    return json({
      ok: true,
      appName: "kamweflex",
      buildId: "cloudflare-worker",
      liveUrl: env.APP_ORIGIN?.split(",")[0]?.trim() || "https://kamweflex-bf4ae.web.app",
      runtime: "cloudflare-workers",
      timestamp: new Date().toISOString(),
    });
  }
  if (request.method === "GET" && path === "/api/android-apk/info") {
    const githubContentsManifestUrl = "https://api.github.com/repos/FARAUWA1/kamweflex.com/contents/public/apk-info.json?ref=main";
    const githubRawManifestUrl = "https://raw.githubusercontent.com/FARAUWA1/kamweflex.com/main/public/apk-info.json";
    const githubReleaseApiUrl = "https://api.github.com/repos/FARAUWA1/kamweflex.com/releases/latest";
    const githubToken = (env.GITHUB_TOKEN || "").trim();
    const githubHeaders = {
      "user-agent": "Kamweflex-Worker/1.0",
      accept: "application/vnd.github+json",
      ...(githubToken ? { authorization: `Bearer ${githubToken}` } : {}),
      "x-github-api-version": "2022-11-28",
    };
    let manifest: any = null;
    let releaseSize = 0;
    let releaseTag = "";
    try {
      // Read the manifest through GitHub's authenticated Contents API. This avoids
      // stale/unauthenticated raw-host responses for a private repository.
      const mRes = await fetch(githubContentsManifestUrl, {
        headers: { ...githubHeaders, accept: "application/vnd.github.raw" },
      });
      if (mRes.ok) {
        manifest = await mRes.json();
      } else {
        const rawRes = await fetch(`${githubRawManifestUrl}?ts=${Date.now()}`, {
          headers: { "user-agent": "Kamweflex-Worker/1.0", accept: "application/json" },
        });
        if (rawRes.ok) manifest = await rawRes.json();
      }
    } catch {}
    try {
      const rRes = await fetch(githubReleaseApiUrl, { headers: githubHeaders });
      if (rRes.ok) {
        const rel: any = await rRes.json();
        releaseTag = String(rel?.tag_name || rel?.name || "");
        const assets = Array.isArray(rel?.assets) ? rel.assets : [];
        const apkAsset = assets.find((a: any) => String(a?.name || "").toLowerCase() === "kamweflex-android.apk")
          || assets.find((a: any) => String(a?.name || "").toLowerCase().endsWith(".apk"));
        if (apkAsset?.browser_download_url) releaseSize = Number(apkAsset.size || 0);
      }
    } catch {}
    const compiledVersionName = String(manifest?.compiledVersionName || manifest?.versionName || "2.5.5");
    const compiledVersionCode = Number(manifest?.compiledVersionCode || manifest?.versionCode || 255);
    return json({
      ok: true,
      available: Boolean(githubToken && manifest && releaseTag),
      source: "private_github_release_proxy",
      downloadPath: "/api/android-apk/download",
      apiDownloadPath: "/api/android-apk/download",
      externalUrl: `${url.origin}/api/android-apk/download`,
      fileName: "Kamweflex-Android.apk",
      versionName: String(manifest?.versionName || compiledVersionName),
      versionCode: Number(manifest?.versionCode || compiledVersionCode),
      compiledVersionName,
      compiledVersionCode,
      binaryBuildPending: Boolean(manifest?.binaryBuildPending),
      sizeBytes: releaseSize || Number(manifest?.sizeBytes || 0),
      sha256: manifest?.sha256 ? String(manifest.sha256) : null,
      releaseTag: releaseTag || null,
      packageName: "com.kamweflex.app",
      githubAccessConfigured: Boolean(githubToken),
      updatedAt: manifest?.updatedAt || new Date().toISOString(),
    });
  }
  if ((request.method === "GET" || request.method === "HEAD") && (path === "/api/android-apk/download" || path === "/kamweflex.apk")) {
    const githubToken = (env.GITHUB_TOKEN || "").trim();
    if (!githubToken) {
      return json({
        ok: false,
        code: "APK_DOWNLOAD_NOT_CONFIGURED",
        error: "Private GitHub APK download is not configured on the update server.",
      }, 503);
    }
    const apiHeaders = {
      "user-agent": "Kamweflex-Worker/1.0",
      accept: "application/vnd.github+json",
      authorization: `Bearer ${githubToken}`,
      "x-github-api-version": "2022-11-28",
    };
    let releaseSize = "";
    let releaseAssetUrl = "";
    try {
      const releaseResponse = await fetch(
        "https://api.github.com/repos/FARAUWA1/kamweflex.com/releases/latest",
        { headers: apiHeaders }
      );
      if (releaseResponse.ok) {
        const release: any = await releaseResponse.json();
        const assets = Array.isArray(release?.assets) ? release.assets : [];
        const apkAsset = assets.find((a: any) => String(a?.name || "").toLowerCase() === "kamweflex-android.apk")
          || assets.find((a: any) => String(a?.name || "").toLowerCase().endsWith(".apk"));
        if (apkAsset?.id) {
          releaseSize = String(apkAsset.size || "");
          releaseAssetUrl = `https://api.github.com/repos/FARAUWA1/kamweflex.com/releases/assets/${apkAsset.id}`;
        }
      }
    } catch {}
    // Prefer the exact APK committed by the successful build workflow via the
    // authenticated Contents API, and fall back to the release asset stream.
    const candidateSources = [
      {
        url: "https://api.github.com/repos/FARAUWA1/kamweflex.com/contents/public/kamweflex.apk?ref=main",
        accept: "application/vnd.github.raw",
      },
      ...(releaseAssetUrl ? [{ url: releaseAssetUrl, accept: "application/octet-stream" }] : []),
    ];
    let apkReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    let apkPrefixChunks: Uint8Array[] = [];
    let apkPrefixLength = 0;
    let apkFailureStatus = 0;
    let apkContentLength = releaseSize;
    for (const candidate of candidateSources) {
      apkPrefixChunks = [];
      apkPrefixLength = 0;
      try {
        const apkResponse = await fetch(candidate.url, {
          headers: { ...apiHeaders, accept: candidate.accept },
        });
        if (apkResponse.ok && apkResponse.body) {
          const headerLen = apkResponse.headers.get("content-length") || "";
          if (headerLen && !apkContentLength) apkContentLength = headerLen;
          const reader = apkResponse.body.getReader();
          while (apkPrefixLength < 4) {
            const part = await reader.read();
            if (part.done) break;
            apkPrefixChunks.push(part.value);
            apkPrefixLength += part.value.length;
          }
          const prefix = new Uint8Array(apkPrefixLength);
          let offset = 0;
          for (const chunk of apkPrefixChunks) {
            prefix.set(chunk, offset);
            offset += chunk.length;
          }
          // APK files are ZIP archives and must begin with the local-file signature.
          const validZip = prefix.length >= 4
            && prefix[0] === 0x50 && prefix[1] === 0x4b
            && prefix[2] === 0x03 && prefix[3] === 0x04;
          if (validZip) {
            apkReader = reader;
            break;
          }
          await reader.cancel();
          apkFailureStatus = 415;
        } else {
          apkFailureStatus = apkResponse.status;
          try { await apkResponse.body?.cancel(); } catch {}
        }
      } catch {
        apkFailureStatus = 0;
      }
    }
    if (!apkReader) {
      return json({
        ok: false,
        code: "APK_BINARY_INVALID",
        status: apkFailureStatus || null,
        message: "The repository did not return a valid APK binary. No file was sent to the app.",
      }, 502);
    }
    const apkStream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for (const chunk of apkPrefixChunks) controller.enqueue(chunk);
          while (true) {
            const part = await apkReader!.read();
            if (part.done) break;
            controller.enqueue(part.value);
          }
          controller.close();
        } catch (error) {
          controller.error(error);
        } finally {
          apkReader?.releaseLock();
        }
      },
      cancel() {
        return apkReader?.cancel();
      },
    });
    const headers = new Headers({
      "content-type": "application/vnd.android.package-archive",
      "content-disposition": 'attachment; filename="Kamweflex-Android.apk"',
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
    if (apkContentLength) headers.set("content-length", apkContentLength);
    if (request.method === "HEAD") {
      await apkReader.cancel();
      return new Response(null, { status: 200, headers });
    }
    return new Response(apkStream, { status: 200, headers });
  }
  if (request.method === "GET" && path === "/api/admin/android-admin-apk/info") {
    const auth = await requireWorkerAdmin(request, env);
    if (!auth.ok) return auth.response;
    const githubToken = (env.GITHUB_TOKEN || "").trim();
    const apiHeaders = {
      "user-agent": "Kamweflex-Worker/1.0",
      accept: "application/vnd.github+json",
      ...(githubToken ? { authorization: `Bearer ${githubToken}` } : {}),
      "x-github-api-version": "2022-11-28",
    };
    let manifest: any = null;
    let rootApkExists = false;
    let releaseSize = 0;
    let releaseTag = "";
    if (githubToken) {
      try {
        const mRes = await fetch(
          "https://api.github.com/repos/FARAUWA1/kamweflex.com/contents/android-admin/release/admin-apk-manifest.json?ref=main",
          { headers: { ...apiHeaders, accept: "application/vnd.github.raw" } }
        );
        if (mRes.ok) manifest = await mRes.json();
      } catch {}
      try {
        const rootRes = await fetch(
          "https://api.github.com/repos/FARAUWA1/kamweflex.com/contents/Kamweflex-Admin.apk?ref=main",
          { method: "HEAD", headers: apiHeaders }
        );
        rootApkExists = rootRes.ok;
      } catch {}
      try {
        const relRes = await fetch(
          "https://api.github.com/repos/FARAUWA1/kamweflex.com/releases/tags/kamweflex-admin-latest",
          { headers: apiHeaders }
        );
        if (relRes.ok) {
          const rel: any = await relRes.json();
          releaseTag = String(rel?.tag_name || rel?.name || "");
          const assets = Array.isArray(rel?.assets) ? rel.assets : [];
          const asset = assets.find((a: any) => String(a?.name || "").toLowerCase() === "kamweflex-admin.apk")
            || assets.find((a: any) => String(a?.name || "").toLowerCase().endsWith(".apk"));
          if (asset?.size) releaseSize = Number(asset.size || 0);
        }
      } catch {}
    }
    const available = Boolean(githubToken && (rootApkExists || releaseTag || (manifest && Number(manifest.sizeBytes || 0) > 0)));
    return json({
      ok: true,
      available,
      source: available ? "private_github_admin_proxy" : githubToken ? "pending_github_build" : "missing_github_token",
      downloadPath: "/api/admin/android-admin-apk/download",
      fileName: "Kamweflex-Admin.apk",
      packageName: "com.kamweflex.admin",
      versionName: String(manifest?.versionName || "1.0.0"),
      versionCode: Number(manifest?.versionCode || 100),
      sizeBytes: releaseSize || Number(manifest?.sizeBytes || 0),
      sha256: manifest?.sha256 ? String(manifest.sha256) : null,
      releaseTag: releaseTag || null,
      githubAccessConfigured: Boolean(githubToken),
      updatedAt: manifest?.updatedAt || null,
    });
  }
  if ((request.method === "GET" || request.method === "HEAD") && path === "/api/admin/android-admin-apk/download") {
    const auth = await requireWorkerAdmin(request, env);
    if (!auth.ok) return auth.response;
    const githubToken = (env.GITHUB_TOKEN || "").trim();
    if (!githubToken) {
      return json({
        ok: false,
        code: "ADMIN_APK_DOWNLOAD_NOT_CONFIGURED",
        error: "Private GitHub Admin APK download is not configured on the update server (GITHUB_TOKEN missing).",
      }, 503);
    }
    const apiHeaders = {
      "user-agent": "Kamweflex-Worker/1.0",
      accept: "application/vnd.github+json",
      authorization: `Bearer ${githubToken}`,
      "x-github-api-version": "2022-11-28",
    };
    let releaseSize = "";
    let releaseAssetUrl = "";
    try {
      const relRes = await fetch(
        "https://api.github.com/repos/FARAUWA1/kamweflex.com/releases/tags/kamweflex-admin-latest",
        { headers: apiHeaders }
      );
      if (relRes.ok) {
        const rel: any = await relRes.json();
        const assets = Array.isArray(rel?.assets) ? rel.assets : [];
        const asset = assets.find((a: any) => String(a?.name || "").toLowerCase() === "kamweflex-admin.apk")
          || assets.find((a: any) => String(a?.name || "").toLowerCase().endsWith(".apk"));
        if (asset?.id) {
          releaseSize = String(asset.size || "");
          releaseAssetUrl = `https://api.github.com/repos/FARAUWA1/kamweflex.com/releases/assets/${asset.id}`;
        }
      }
    } catch {}
    const candidates = [
      {
        url: "https://api.github.com/repos/FARAUWA1/kamweflex.com/contents/Kamweflex-Admin.apk?ref=main",
        accept: "application/vnd.github.raw",
      },
      ...(releaseAssetUrl ? [{ url: releaseAssetUrl, accept: "application/octet-stream" }] : []),
    ];
    let apkReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    let apkPrefixChunks: Uint8Array[] = [];
    let apkPrefixLength = 0;
    let apkFailureStatus = 0;
    let apkContentLength = releaseSize;
    for (const candidate of candidates) {
      apkPrefixChunks = [];
      apkPrefixLength = 0;
      try {
        const apkResponse = await fetch(candidate.url, {
          headers: { ...apiHeaders, accept: candidate.accept },
        });
        if (apkResponse.ok && apkResponse.body) {
          const headerLen = apkResponse.headers.get("content-length") || "";
          if (headerLen && !apkContentLength) apkContentLength = headerLen;
          const reader = apkResponse.body.getReader();
          while (apkPrefixLength < 4) {
            const part = await reader.read();
            if (part.done) break;
            apkPrefixChunks.push(part.value);
            apkPrefixLength += part.value.length;
          }
          const prefix = new Uint8Array(apkPrefixLength);
          let offset = 0;
          for (const chunk of apkPrefixChunks) {
            prefix.set(chunk, offset);
            offset += chunk.length;
          }
          const validZip = prefix.length >= 4
            && prefix[0] === 0x50 && prefix[1] === 0x4b
            && prefix[2] === 0x03 && prefix[3] === 0x04;
          if (validZip) {
            apkReader = reader;
            break;
          }
          await reader.cancel();
          apkFailureStatus = 415;
        } else {
          apkFailureStatus = apkResponse.status;
          try { await apkResponse.body?.cancel(); } catch {}
        }
      } catch {
        apkFailureStatus = 0;
      }
    }
    if (!apkReader) {
      return json({
        ok: false,
        code: "ADMIN_APK_NOT_BUILT_YET",
        status: apkFailureStatus || 404,
        error: "Kamweflex-Admin.apk has not been compiled to GitHub yet. Trigger the 'Build Kamweflex Admin Android APK' GitHub Action workflow on main, then retry.",
      }, apkFailureStatus === 404 || apkFailureStatus === 0 ? 404 : 502);
    }
    const apkStream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for (const chunk of apkPrefixChunks) controller.enqueue(chunk);
          while (true) {
            const part = await apkReader!.read();
            if (part.done) break;
            controller.enqueue(part.value);
          }
          controller.close();
        } catch (error) {
          controller.error(error);
        } finally {
          apkReader?.releaseLock();
        }
      },
      cancel() {
        return apkReader?.cancel();
      },
    });
    const headers = new Headers({
      "content-type": "application/vnd.android.package-archive",
      "content-disposition": 'attachment; filename="Kamweflex-Admin.apk"',
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
    if (apkContentLength) headers.set("content-length", apkContentLength);
    if (request.method === "HEAD") {
      await apkReader.cancel();
      return new Response(null, { status: 200, headers });
    }
    return new Response(apkStream, { status: 200, headers });
  }
  if (request.method === "GET" && path === "/api/gemini/status") {
    const configured = Boolean((env.GEMINI_API_KEY || "").trim());
    return json({
      configured,
      available: configured,
      provider: "gemini",
      primaryModel: "gemini",
      capabilities: ["ai-agent", "voice-ask", "tts", "lyrics-sync"],
      timestamp: new Date().toISOString(),
    });
  }
  if (request.method === "GET" && path === "/api/spotify/status") {
    const clientId = (env.SPOTIFY_CLIENT_ID || "").trim();
    const clientSecret = (env.SPOTIFY_CLIENT_SECRET || "").trim();
    return json({
      configured: Boolean(clientId && clientSecret),
      hasClientId: Boolean(clientId),
      redirectUri: (env.SPOTIFY_REDIRECT_URI || `${url.origin}/api/spotify/callback`).trim(),
    });
  }
  if (request.method === "GET" && (path === "/api/livekit/config" || path === "/api/livekit/status")) {
    const lkUrl = normalizeLiveKitUrl(env.LIVEKIT_URL);
    const hasKey = Boolean((env.LIVEKIT_API_KEY || "").trim());
    const hasSecret = Boolean((env.LIVEKIT_API_SECRET || "").trim());
    const enabled = Boolean(lkUrl && hasKey && hasSecret);
    return json({
      ok: true,
      enabled,
      configured: enabled,
      url: enabled ? lkUrl : null,
      hasUrl: Boolean(lkUrl),
      hasApiKey: hasKey,
      hasApiSecret: hasSecret,
      provider: "livekit",
    });
  }
  // Privileged Live Room management. This service-account path is deliberately
  // separate from ordinary Firestore client reads so private-room data is never
  // exposed by public discovery queries. Every admin view/action is audit logged.
  if (request.method === "GET" && path === "/api/admin/live/rooms") {
    const admin = await requireLiveRoomAdmin(request, env);
    if (!admin.ok) return admin.response;
    try {
      const { token } = await getGoogleAccessToken(env);
      const base = firestoreBase(env);
      const rows = await firestoreRunCollectionFilterQuery(base, token, "liveBroadcasts", "status", "live", 100);
      const nowMs = Date.now();
      const rooms = rows.map(({ id, fields }) => {
        const startedAtMs = toEpochMs(fields.startedAtMs, 0) || toEpochMs(fields.createdAt, 0);
        const lastHeartbeatMs = toEpochMs(fields.lastHeartbeatMs, 0) || startedAtMs;
        const visibility = String(fields.visibility || "public").toLowerCase() === "private" ? "private" : "public";
        return {
          id,
          title: String(fields.title || "Live Session").slice(0, 140),
          artistId: String(fields.artistId || ""),
          artistName: String(fields.artistName || "Kamweflex Artist").slice(0, 120),
          visibility,
          status: String(fields.status || "live"),
          viewerCount: Math.max(0, Number(fields.viewerCount || 0)),
          startedAtMs,
          lastHeartbeatMs,
          connectionHealth: nowMs - lastHeartbeatMs <= 30_000 ? "healthy" : nowMs - lastHeartbeatMs <= 95_000 ? "degraded" : "stale",
          totalGiftsCoins: Math.max(0, Number(fields.totalGiftsCoins || 0)),
          totalLikes: Math.max(0, Number(fields.totalLikes || 0)),
        };
      });
      await writeLiveRoomAdminAudit(base, token, admin, "live_room_inventory_view", "", {
        roomCount: rooms.length,
        privateBroadcastIds: rooms.filter((room) => room.visibility === "private").map((room) => room.id),
      });
      return json({ ok: true, rooms, generatedAt: new Date(nowMs).toISOString() });
    } catch {
      return json({ ok: false, code: "LIVE_ROOM_ADMIN_UNAVAILABLE", error: "Live Room administration is temporarily unavailable." }, 503);
    }
  }

  const adminLiveRoomDetailMatch = path.match(/^\/api\/admin\/live\/rooms\/([a-zA-Z0-9_-]{3,128})$/);
  if (request.method === "GET" && adminLiveRoomDetailMatch) {
    const admin = await requireLiveRoomAdmin(request, env);
    if (!admin.ok) return admin.response;
    const broadcastId = adminLiveRoomDetailMatch[1];
    try {
      const { token } = await getGoogleAccessToken(env);
      const base = firestoreBase(env);
      const roomDoc = await firestoreRequest(`${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}`, token);
      const room = readFirestoreDocFields(roomDoc?.fields);
      if (!roomDoc?.fields) return json({ ok: false, code: "BROADCAST_NOT_FOUND", error: "Live room was not found." }, 404);
      const listSubcollection = async (name: string) => {
        const result = await firestoreRequest(`${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}/${name}?pageSize=100`, token).catch(() => ({ documents: [] }));
        return (Array.isArray(result.documents) ? result.documents : []).map((doc: any) => ({
          id: extractFirestoreDocId(doc.name),
          ...readFirestoreDocFields(doc.fields),
        }));
      };
      const [comments, viewers, guests, invites, auditHistory] = await Promise.all([
        listSubcollection("comments"),
        listSubcollection("viewers"),
        listSubcollection("guests"),
        listSubcollection("invites"),
        firestoreRunCollectionFilterQuery(base, token, "liveRoomAdminAudit", "broadcastId", broadcastId, 100),
      ]);
      await writeLiveRoomAdminAudit(base, token, admin, "live_room_detail_inspect", broadcastId, {
        visibility: String(room.visibility || "public"),
        commentsRead: comments.length,
        viewersRead: viewers.length,
        guestsRead: guests.length,
        invitationsRead: invites.length,
      });
      return json({
        ok: true,
        room: {
          id: broadcastId,
          title: String(room.title || "Live Session"),
          artistId: String(room.artistId || ""),
          artistName: String(room.artistName || "Kamweflex Artist"),
          visibility: String(room.visibility || "public"),
          status: String(room.status || "unknown"),
          viewerCount: Math.max(0, Number(room.viewerCount || 0)),
          lastHeartbeatMs: toEpochMs(room.lastHeartbeatMs, 0),
          startedAtMs: toEpochMs(room.startedAtMs, 0),
          totalLikes: Math.max(0, Number(room.totalLikes || 0)),
          totalGiftsCoins: Math.max(0, Number(room.totalGiftsCoins || 0)),
          mutedUserIds: Array.isArray(room.mutedUserIds) ? room.mutedUserIds : [],
          blockedUserIds: Array.isArray(room.blockedUserIds) ? room.blockedUserIds : [],
        },
        comments: comments.slice(-100),
        viewers: viewers.slice(0, 100),
        guests: guests.slice(0, 60),
        invites: invites.slice(0, 100),
        auditHistory: auditHistory
          .map((entry): Record<string, any> => ({ id: entry.id, ...entry.fields }))
          .sort((a: Record<string, any>, b: Record<string, any>) =>
            String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
          )
          .slice(-50),
      });
    } catch {
      return json({ ok: false, code: "LIVE_ROOM_INSPECTION_UNAVAILABLE", error: "Could not inspect this Live Room." }, 503);
    }
  }

  const adminLiveRoomActionMatch = path.match(/^\/api\/admin\/live\/rooms\/([a-zA-Z0-9_-]{3,128})\/action$/);
  if (request.method === "POST" && adminLiveRoomActionMatch) {
    const admin = await requireLiveRoomAdmin(request, env);
    if (!admin.ok) return admin.response;
    const broadcastId = adminLiveRoomActionMatch[1];
    const body = await request.json().catch(() => ({})) as Record<string, any>;
    const action = String(body.action || "").trim().toLowerCase();
    const targetUid = String(body.targetUid || "").trim();
    if (!["mute", "unmute", "block", "unblock", "end"].includes(action)) {
      return json({ ok: false, code: "INVALID_LIVE_ROOM_ACTION", error: "Choose a supported moderation action." }, 400);
    }
    if (action !== "end" && !/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
      return json({ ok: false, code: "INVALID_TARGET", error: "A valid target user is required." }, 400);
    }
    try {
      const { token } = await getGoogleAccessToken(env);
      const base = firestoreBase(env);
      const roomPath = `${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}`;
      const doc = await firestoreRequest(roomPath, token);
      const room = readFirestoreDocFields(doc?.fields);
      if (!doc?.fields) return json({ ok: false, code: "BROADCAST_NOT_FOUND", error: "Live room was not found." }, 404);
      if (targetUid && targetUid === String(room.artistId || "")) {
        return json({ ok: false, code: "INVALID_TARGET", error: "The room host cannot be muted or blocked through audience moderation." }, 400);
      }
      // Record the privileged action before changing room state. If the audit
      // cannot be written, fail closed and leave the room untouched.
      await writeLiveRoomAdminAudit(base, token, admin, `live_room_${action}`, broadcastId, {
        targetUid: targetUid || "",
        visibility: String(room.visibility || "public"),
      });
      if (action === "block") {
        const lkUrl = normalizeLiveKitUrl(env.LIVEKIT_URL);
        const lkKey = (env.LIVEKIT_API_KEY || "").trim();
        const lkSecret = (env.LIVEKIT_API_SECRET || "").trim();
        if (lkUrl && lkKey && lkSecret) {
          const serviceToken = await signLiveKitAccessToken({
            apiKey: lkKey,
            apiSecret: lkSecret,
            identity: `kamweflex-admin-${admin.uid}`,
            name: "Kamweflex Admin Room Controller",
            roomName: broadcastId,
            canPublish: false,
            canSubscribe: false,
            role: "admin",
            roomAdmin: true,
            ttlSeconds: 300,
          });
          const removeResponse = await fetch(`${lkUrl}/twirp/livekit.RoomService/RemoveParticipant`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${serviceToken.token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ room: broadcastId, identity: targetUid }),
          });
          // A missing participant is already effectively removed; other failures
          // stop the action before the persistent restriction is written.
          if (!removeResponse.ok && removeResponse.status !== 404) {
            throw new Error(`LiveKit participant removal failed (${removeResponse.status}).`);
          }
        }
      }
      if (action === "end") {
        const lkUrl = normalizeLiveKitUrl(env.LIVEKIT_URL);
        const lkKey = (env.LIVEKIT_API_KEY || "").trim();
        const lkSecret = (env.LIVEKIT_API_SECRET || "").trim();
        if (lkUrl && lkKey && lkSecret) {
          const serviceToken = await signLiveKitAccessToken({
            apiKey: lkKey,
            apiSecret: lkSecret,
            identity: `kamweflex-admin-${admin.uid}`,
            name: "Kamweflex Admin Room Controller",
            roomName: broadcastId,
            canPublish: false,
            canSubscribe: false,
            role: "admin",
            roomAdmin: true,
            ttlSeconds: 300,
          });
          const deleteRoomResponse = await fetch(`${lkUrl}/twirp/livekit.RoomService/DeleteRoom`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${serviceToken.token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ room: broadcastId }),
          });
          if (!deleteRoomResponse.ok && deleteRoomResponse.status !== 404) {
            throw new Error(`LiveKit room termination failed (${deleteRoomResponse.status}).`);
          }
        }
      }
      const fields: Record<string, unknown> = {};
      if (action === "end") {
        fields.status = firestoreValue("ended");
        fields.endedAtMs = firestoreValue(Date.now());
        fields.endedReason = firestoreValue("ended_by_admin");
        fields.viewerCount = firestoreValue(0);
        fields.updatedAt = { timestampValue: new Date().toISOString() };
      } else {
        const key = action === "mute" || action === "unmute" ? "mutedUserIds" : "blockedUserIds";
        const current = Array.isArray(room[key]) ? room[key].map(String) : [];
        const next = action === "mute" || action === "block"
          ? Array.from(new Set([...current, targetUid]))
          : current.filter((uid: string) => uid !== targetUid);
        fields[key] = firestoreValue(next);
        fields.updatedAt = { timestampValue: new Date().toISOString() };
      }
      const updateMask = Object.keys(fields).map((key) => `updateMask.fieldPaths=${encodeURIComponent(key)}`).join("&");
      await firestoreRequest(`${roomPath}?${updateMask}`, token, {
        method: "PATCH",
        body: JSON.stringify({ fields }),
      });
      return json({ ok: true, broadcastId, action, targetUid: targetUid || null });
    } catch {
      return json({ ok: false, code: "LIVE_ROOM_ACTION_FAILED", error: "The Live Room action could not be completed." }, 503);
    }
  }

  if (request.method === "POST" && path === "/api/live/stage/approve") {
    const caller = await firebaseCaller(request, env);
    if (!caller) return json({ ok: false, code: "UNAUTHORIZED", error: "Authentication required." }, 401);
    const body = await request.json().catch(() => ({})) as Record<string, any>;
    const broadcastId = String(body.broadcastId || "").trim();
    const guestUid = String(body.guestUid || "").trim();
    const requestedSeatIndex = Math.max(1, Math.min(1000, Math.floor(Number(body.seatIndex || 1))));
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(broadcastId) || !/^[a-zA-Z0-9_-]{3,128}$/.test(guestUid)) {
      return json({ ok: false, code: "INVALID_REQUEST", error: "Valid broadcast and guest IDs are required." }, 400);
    }
    if (guestUid === caller.uid) {
      return json({ ok: false, code: "INVALID_GUEST", error: "The host cannot pay to join their own stage." }, 400);
    }
    const paymentId = `live_stage_${broadcastId}_${guestUid}`;
    try {
      const { token: fsToken } = await getGoogleAccessToken(env);
      const base = firestoreBase(env);
      const [broadcastDoc, guestDoc, guestUserDoc, hostUserDoc, existingPayment] = await Promise.all([
        firestoreRequest(`${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}`, fsToken).catch(() => null),
        firestoreRequest(`${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}/guests/${encodeURIComponent(guestUid)}`, fsToken).catch(() => null),
        firestoreRequest(`${base}/users/${encodeURIComponent(guestUid)}`, fsToken).catch(() => null),
        firestoreRequest(`${base}/users/${encodeURIComponent(caller.uid)}`, fsToken).catch(() => null),
        firestoreRequest(`${base}/transactions/${encodeURIComponent(paymentId)}`, fsToken).catch(() => null),
      ]);
      if (!broadcastDoc?.fields || !guestDoc?.fields || !guestUserDoc?.fields || !hostUserDoc?.fields) {
        return json({ ok: false, code: "STAGE_REQUEST_NOT_FOUND", error: "The live room, request, or wallet account could not be found." }, 404);
      }
      const broadcast = readFirestoreDocFields(broadcastDoc.fields);
      const guest = readFirestoreDocFields(guestDoc.fields);
      const guestUser = readFirestoreDocFields(guestUserDoc.fields);
      const hostUser = readFirestoreDocFields(hostUserDoc.fields);
      if (String(broadcast.artistId || "") !== caller.uid) {
        return json({ ok: false, code: "HOST_ONLY", error: "Only the live host can approve a stage request." }, 403);
      }
      // The paid approval endpoint is valid only when the live host explicitly
      // selected Paid to Join for the currently active battle. No active battle
      // or a Free setting must never result in a wallet deduction.
      const activeChallengeId = String(broadcast.activeChallengeId || "").trim();
      if (!activeChallengeId) {
        return json({ ok: false, code: "STAGE_ENTRY_FREE", error: "This live stage is free to join. No wallet charge is allowed." }, 409);
      }
      const activeChallengeDoc = await firestoreRequest(
        base + "/liveBroadcasts/" + encodeURIComponent(broadcastId) + "/challenges/" + encodeURIComponent(activeChallengeId),
        fsToken
      ).catch(() => null);
      const activeChallenge = activeChallengeDoc?.fields
        ? readFirestoreDocFields(activeChallengeDoc.fields)
        : null;
      if (!activeChallenge || String(activeChallenge.status || "") !== "active" || String(activeChallenge.entryMode || "free") !== "paid") {
        return json({ ok: false, code: "STAGE_ENTRY_FREE", error: "The host has selected Free to Join. No wallet charge is allowed." }, 409);
      }
      // Check idempotency only after verifying the caller is this broadcast's host.
      if (existingPayment?.fields) {
        return json({ ok: true, alreadyPaid: true, paymentId, feeCoins: 2, hostCoins: 1.4, platformCoins: 0.6 });
      }
      if (String(broadcast.status || "").toLowerCase() !== "live") {
        return json({ ok: false, code: "ROOM_NOT_LIVE", error: "This live broadcast has ended." }, 409);
      }
      const guestStageStatus = String(guest.status || "").toLowerCase();
      if (guestStageStatus === "invited") {
        return json({ ok: false, code: "INVITE_ACCEPTANCE_REQUIRED", error: "A host-initiated stage invitation is free. The guest must accept it in the Live Room; no wallet charge is allowed for this invitation." }, 409);
      }
      if (guestStageStatus !== "requested") {
        if (guestStageStatus === "on_stage" && guest.stageEntryPaid === true) {
          return json({ ok: true, alreadyPaid: true, paymentId, feeCoins: 2, hostCoins: 1.4, platformCoins: 0.6 });
        }
        return json({ ok: false, code: "REQUEST_NOT_PENDING", error: "Only a stage request sent by the guest can use the paid approval flow." }, 409);
      }
      if (String(guestUser.status || "active").toLowerCase() !== "active" || String(hostUser.status || "active").toLowerCase() !== "active") {
        return json({ ok: false, code: "ACCOUNT_INACTIVE", error: "An account involved in this stage request is not active." }, 403);
      }
      const balance = Number(guestUser.kmCoins || 0);
      if (!Number.isFinite(balance) || balance < 2) {
        return json({ ok: false, code: "INSUFFICIENT_KM_COINS", error: "The guest needs 2 KM Coins to join this stage." }, 402);
      }
      const hostBalance = Number(hostUser.kmCoins || 0);
      if (!Number.isFinite(hostBalance) || hostBalance < 0) {
        return json({ ok: false, code: "HOST_WALLET_INVALID", error: "The host wallet could not be verified. No coins were moved." }, 503);
      }
      const broadcastCommission = Number(broadcast.platformCommissionCoins || 0);
      const creatorEarnings = Number(broadcast.creatorEarnedCoins || 0);
      const now = new Date().toISOString();
      const seatIndex = Math.max(1, Math.min(1000, Number(guest.seatIndex || requestedSeatIndex)));
      const docName = (collection: string, id: string) => `${base}/${collection}/${encodeURIComponent(id)}`;
      const updateWrite = (name: string, fields: Record<string, any>, fieldPaths: string[], updateTime: string) => ({
        update: { name, fields },
        updateMask: { fieldPaths },
        currentDocument: { updateTime },
      });
      const transactionFields = {
        id: firestoreValue(paymentId),
        userId: firestoreValue(guestUid),
        userName: firestoreValue(String(guest.displayName || guestUser.displayName || "Live guest").slice(0, 120)),
        type: firestoreValue("live_stage_entry"),
        amountCoins: firestoreValue(2),
        amountNaira: firestoreValue(0),
        status: firestoreValue("completed"),
        reference: firestoreValue(paymentId),
        recipientId: firestoreValue(caller.uid),
        broadcastId: firestoreValue(broadcastId),
        commissionCoins: firestoreValue(0.6),
        netRecipientCoins: firestoreValue(1.4),
        createdAt: { timestampValue: now },
        updatedAt: { timestampValue: now },
      };
      const platformFields = {
        id: firestoreValue(paymentId),
        type: firestoreValue("live_stage_entry_commission"),
        broadcastId: firestoreValue(broadcastId),
        payerUid: firestoreValue(guestUid),
        hostUid: firestoreValue(caller.uid),
        amountCoins: firestoreValue(0.6),
        sourceTransactionId: firestoreValue(paymentId),
        createdAt: { timestampValue: now },
      };
      const writes = [
        updateWrite(docName("users", guestUid), {
          kmCoins: firestoreValue(balance - 2),
          lastWalletTxId: firestoreValue(paymentId),
          updatedAt: { timestampValue: now },
        }, ["kmCoins", "lastWalletTxId", "updatedAt"], guestUserDoc.updateTime),
        updateWrite(docName("users", caller.uid), {
          kmCoins: firestoreValue(hostBalance + 1.4),
          creatorStageEntryEarningsCoins: firestoreValue(Number(hostUser.creatorStageEntryEarningsCoins || 0) + 1.4),
          updatedAt: { timestampValue: now },
        }, ["kmCoins", "creatorStageEntryEarningsCoins", "updatedAt"], hostUserDoc.updateTime),
        updateWrite(docName("liveBroadcasts", broadcastId), {
          platformCommissionCoins: firestoreValue(broadcastCommission + 0.6),
          creatorEarnedCoins: firestoreValue(creatorEarnings + 1.4),
          updatedAt: { timestampValue: now },
        }, ["platformCommissionCoins", "creatorEarnedCoins", "updatedAt"], broadcastDoc.updateTime),
        updateWrite(`${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}/guests/${encodeURIComponent(guestUid)}`, {
          status: firestoreValue("on_stage"),
          stageEntryPaid: firestoreValue(true),
          stageEntryFeeCoins: firestoreValue(2),
          stageEntryPaymentId: firestoreValue(paymentId),
          stageEntryPaidAt: { timestampValue: now },
          seatIndex: firestoreValue(seatIndex),
          updatedAt: { timestampValue: now },
        }, ["status", "stageEntryPaid", "stageEntryFeeCoins", "stageEntryPaymentId", "stageEntryPaidAt", "seatIndex", "updatedAt"], guestDoc.updateTime),
        {
          update: { name: docName("transactions", paymentId), fields: transactionFields },
          currentDocument: { exists: false },
        },
        {
          update: { name: docName("platformRevenue", paymentId), fields: platformFields },
          currentDocument: { exists: false },
        },
      ];
      await firestoreRequest(`${base}:commit`, fsToken, {
        method: "POST",
        body: JSON.stringify({ writes }),
      });
      return json({ ok: true, alreadyPaid: false, paymentId, feeCoins: 2, hostCoins: 1.4, platformCoins: 0.6 });
    } catch (error: any) {
      const status = Number(error?.status || 0);
      if (status === 409 || status === 400 || status === 412) {
        return json({ ok: false, code: "STAGE_PAYMENT_CONFLICT", error: "The stage request or wallet changed. Refresh the live room and try again." }, 409);
      }
      return json({ ok: false, code: "STAGE_PAYMENT_FAILED", error: "The 2 KM Coin stage payment could not be completed. No stage admission was granted." }, 503);
    }
  }

  if (request.method === "POST" && path === "/api/livekit/token") {
    const caller = await firebaseCaller(request, env);
    if (!caller) {
      return json({ ok: false, code: "UNAUTHORIZED", error: "Authentication required." }, 401);
    }
    const lkUrl = normalizeLiveKitUrl(env.LIVEKIT_URL);
    const lkKey = (env.LIVEKIT_API_KEY || "").trim();
    const lkSecret = (env.LIVEKIT_API_SECRET || "").trim();
    if (!lkUrl || !lkKey || !lkSecret) {
      return json({
        ok: true,
        enabled: false,
        configured: false,
        url: null,
        token: null,
        message: "LiveKit environment variables are not configured; using peer-to-peer WebRTC fallback.",
      });
    }
    const body = await request.json().catch(() => ({})) as Record<string, any>;
    const broadcastId = String(body.broadcastId || "").trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(broadcastId)) {
      return json({ ok: false, code: "INVALID_BROADCAST_ID", error: "Valid broadcastId is required." }, 400);
    }
    let isHost = false;
    let isAdminUser = Boolean(
      caller.emailVerified && caller.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL
    );
    let isOnStageGuest = false;
    const adminInspectRequested = body.intent === "admin_inspect";
    let isLiveRoomAdmin = false;
    if (adminInspectRequested) {
      const liveRoomAdmin = await requireLiveRoomAdmin(request, env);
      if (!liveRoomAdmin.ok) return liveRoomAdmin.response;
      isLiveRoomAdmin = true;
    }
    let displayName = String(body.participantName || "").trim().slice(0, 100);
    try {
      const { token: fsToken } = await getGoogleAccessToken(env);
      const base = firestoreBase(env);
      const [bcastDoc, guestDoc, userDoc, adminDoc] = await Promise.all([
        firestoreRequest(`${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}`, fsToken).catch(() => null),
        firestoreRequest(`${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}/guests/${encodeURIComponent(caller.uid)}`, fsToken).catch(() => null),
        firestoreRequest(`${base}/users/${encodeURIComponent(caller.uid)}`, fsToken).catch(() => null),
        isAdminUser
          ? Promise.resolve(null)
          : firestoreRequest(`${base}/admins/${encodeURIComponent(caller.uid)}`, fsToken).catch(() => null),
        // Private-room membership is checked server-side before any LiveKit token is issued.
      ]);
      if (!bcastDoc?.fields || !userDoc?.fields) {
        return json({ ok: false, code: "BROADCAST_NOT_FOUND", error: "Live broadcast or account could not be verified." }, 404);
      }
      const bFields = readFirestoreDocFields(bcastDoc.fields);
      const gFields = readFirestoreDocFields(guestDoc?.fields);
      const uFields = readFirestoreDocFields(userDoc.fields);
      const blockedIds = Array.isArray(bFields.blockedUserIds) ? bFields.blockedUserIds.map(String) : [];
      if (blockedIds.includes(caller.uid)) {
        return json({ ok: false, code: "BLOCKED_FROM_BROADCAST", error: "You are blocked from this live broadcast." }, 403);
      }
      if (String(uFields.status || "active").toLowerCase() !== "active") {
        return json({ ok: false, code: "ACCOUNT_SUSPENDED", error: "Account is not active." }, 403);
      }
      if (adminDoc?.fields) isAdminUser = true;
      if (
        String(uFields.status || "").toLowerCase() === "active" &&
        (uFields.role === "admin" || (Array.isArray(uFields.assignedAdminScopes) && uFields.assignedAdminScopes.length > 0))
      ) {
        isAdminUser = true;
      }
      isHost = String(bFields.artistId || "") === caller.uid;
      const isPrivateRoom = String(bFields.visibility || "public").toLowerCase() === "private";
      if (adminInspectRequested && !isLiveRoomAdmin) {
        return json({ ok: false, code: "ADMIN_REQUIRED", error: "Privileged Live Room inspection is restricted to authorized administrators." }, 403);
      }
      if (isPrivateRoom && !isHost && !adminInspectRequested) {
        const inviteDoc = await firestoreRequest(
          `${base}/liveBroadcasts/${encodeURIComponent(broadcastId)}/invites/${encodeURIComponent(caller.uid)}`,
          fsToken
        ).catch(() => null);
        const inviteFields = readFirestoreDocFields(inviteDoc?.fields);
        if (String(inviteFields.status || "").toLowerCase() !== "accepted") {
          return json({ ok: false, code: "PRIVATE_ROOM_INVITE_REQUIRED", error: "Only the host and accepted invitees can enter this private live room." }, 403);
        }
      }
      if (isPrivateRoom && adminInspectRequested) {
        const auditId = `inspect_${caller.uid}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
        await firestoreRequest(`${base}/liveRoomAdminAudit?documentId=${encodeURIComponent(auditId)}`, fsToken, {
          method: "POST",
          body: JSON.stringify({
            fields: {
              id: firestoreValue(auditId),
              adminUid: firestoreValue(caller.uid),
              adminEmail: firestoreValue(caller.email),
              broadcastId: firestoreValue(broadcastId),
              action: firestoreValue("private_room_inspect"),
              visibility: firestoreValue("private"),
              createdAt: { timestampValue: new Date().toISOString() },
            },
          }),
        });
      }
      isOnStageGuest = String(gFields.status || "").toLowerCase() === "on_stage";
      if (!displayName) {
        displayName = String(uFields.stageName || uFields.displayName || caller.email.split("@")[0] || "Kamweflex User").trim().slice(0, 100);
      }
    } catch {
      // Never issue a LiveKit token when Firestore authorization could not be verified.
      return json({ ok: false, code: "BROADCAST_AUTHORIZATION_UNAVAILABLE", error: "We could not verify your access to this live room. Please try again." }, 503);
    }
    // Admin inspection tokens are explicitly subscribe-only. Admin status alone must
    // never grant publishing rights into another creator's live room.
    const canPublish = !adminInspectRequested && Boolean(isHost || isOnStageGuest);
    const roleLabel = adminInspectRequested ? "admin_observer" : isHost ? "host" : isOnStageGuest ? "guest" : isAdminUser ? "admin_viewer" : "viewer";
    const roomName = `kamweflex_${broadcastId}`;
    const signed = await signLiveKitAccessToken({
      apiKey: lkKey,
      apiSecret: lkSecret,
      identity: caller.uid,
      name: displayName || "Kamweflex User",
      roomName,
      canPublish,
      canSubscribe: true,
      role: roleLabel,
    });
    return json({
      ok: true,
      enabled: true,
      configured: true,
      url: lkUrl,
      token: signed.token,
      roomName,
      identity: caller.uid,
      canPublish,
      role: roleLabel,
      adminInspection: adminInspectRequested,
      expiresAtMs: signed.expiresAtMs,
    });
  }

  // Paystack redirects here after checkout. The callback never credits a wallet;
  // the signed-in app must independently verify the reference before fulfillment.
  if (request.method === "GET" && path === "/auth/paystack/callback") {
    const reference = String(url.searchParams.get("reference") || url.searchParams.get("trxref") || "").trim();
    const platform = String(url.searchParams.get("platform") || "").toLowerCase();
    const safeReference = /^[a-zA-Z0-9._-]{4,150}$/.test(reference) ? reference : "";
    const deepLink = `kamweflex://payment?reference=${encodeURIComponent(safeReference)}&trxref=${encodeURIComponent(safeReference)}&status=pending`;
    const html = platform === "android"
      ? `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="font-family:system-ui;background:#121212;color:#fff;padding:32px;text-align:center"><h2>Returning to KamweFlex</h2><p>Open your wallet to verify this payment.</p><a href="${deepLink}">Return to KamweFlex App</a><script>setTimeout(()=>location.href=${JSON.stringify(deepLink)},150)</script></body></html>`
      : `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="font-family:system-ui;background:#121212;color:#fff;padding:24px"><p>Returning to KamweFlex. Your wallet will verify the payment.</p><script>if(window.opener){window.opener.postMessage({type:"PAYSTACK_PAYMENT_RETURNED",reference:${JSON.stringify(safeReference)}},${JSON.stringify(env.APP_ORIGIN?.split(",")[0]?.trim() || "https://kamweflex-bf4ae.web.app")});window.close()}else{location.href="/"};</script></body></html>`;
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  }
  if (request.method === "GET" && path === "/api/firebase/status") {
    let serviceAccountConfigured = false;
    let serviceAccountProjectMatches = false;
    try {
      const raw = (env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
      if (raw) {
        const account = JSON.parse(raw) as { type?: string; project_id?: string; client_email?: string; private_key?: string };
        serviceAccountConfigured = account.type === "service_account" && Boolean(account.client_email && account.private_key);
        serviceAccountProjectMatches = serviceAccountConfigured && account.project_id === (env.FIREBASE_PROJECT_ID || "");
      }
    } catch {
      serviceAccountConfigured = false;
      serviceAccountProjectMatches = false;
    }
    return json({
      configured: serviceAccountConfigured && serviceAccountProjectMatches,
      hasServiceAccount: serviceAccountConfigured,
      projectMatches: serviceAccountProjectMatches,
      firestoreDatabaseConfigured: Boolean((env.FIREBASE_PROJECT_ID || "").trim() && (env.FIREBASE_DATABASE_ID || "").trim()),
    });
  }
  if (request.method === "GET" && path === "/api/paystack/config") {
    const secretConfigured = Boolean(getPaystackSecret(env));
    const publicKey = (env.PAYSTACK_PUBLIC_KEY || "").trim();
    const mode = publicKey.startsWith("pk_live") || getPaystackSecret(env).startsWith("sk_live")
      ? "live"
      : publicKey.startsWith("pk_test") || getPaystackSecret(env).startsWith("sk_test")
      ? "test"
      : "unconfigured";
    return json({
      configured: secretConfigured || Boolean(publicKey),
      hasSecretKey: secretConfigured,
      hasPublicKey: Boolean(publicKey),
      mode,
      publicKey,
      currency: "NGN",
      googlePayEnabled: secretConfigured || Boolean(publicKey),
      supportedChannels: ["card", "google_pay", "bank", "ussd", "qr", "bank_transfer"],
    });
  }
  if (request.method === "GET" && path === "/api/paystack/banks") {
    const banks: Array<{ name: string; code: string; slug?: string }> = [];
    const seen = new Set<string>();
    for (let page = 1; page <= 10; page++) {
      const result = await paystack(`/bank?country=nigeria&perPage=100&page=${page}`, env);
      if (result instanceof Response) return result;
      if (!result.response.ok || !result.body?.status || !Array.isArray(result.body.data)) {
        return json({ configured: true, banks: [], ok: false, error: result.body?.message || "Could not load banks." }, 502);
      }
      const rows = result.body.data as Array<any>;
      for (const bank of rows) {
        const name = String(bank?.name || "").trim();
        const code = String(bank?.code || "").trim();
        if (!bank?.active || !name || !/^[a-zA-Z0-9_-]{1,18}$/.test(code) || seen.has(code)) continue;
        seen.add(code);
        banks.push({ name, code, ...(bank.slug ? { slug: String(bank.slug) } : {}) });
      }
      if (rows.length < 100) break;
    }
    return json({ ok: true, configured: true, banks });
  }
  if (request.method === "POST" && path === "/api/paystack/resolve-account") {
    const caller = await firebaseCaller(request, env);
    if (!caller) return json({ ok: false, resolved: false, error: "Authentication required." }, 401);
    const body = await request.json().catch(() => ({})) as any;
    const account = String(body.accountNumber || "").replace(/\D/g, "");
    const bank = String(body.bankCode || "").trim();
    if (!/^\d{10}$/.test(account) || !/^[a-zA-Z0-9_-]{1,18}$/.test(bank)) return json({ ok: false, resolved: false, error: "Enter a valid 10-digit account number and bank." }, 400);
    const result = await paystack(`/bank/resolve?account_number=${encodeURIComponent(account)}&bank_code=${encodeURIComponent(bank)}`, env);
    if (result instanceof Response) return result;
    if (!result.response.ok || !result.body?.status || !result.body?.data?.account_name) return json({ ok: false, resolved: false, error: result.body?.message || "Account could not be verified." }, 422);
    return json({ ok: true, resolved: true, accountName: result.body.data.account_name, accountNumber: result.body.data.account_number || account, bankCode: bank });
  }
  if (request.method === "POST" && path === "/api/paystack/initialize") {
    const caller = await firebaseCaller(request, env);
    if (!caller) return json({ ok: false, error: "Authentication required." }, 401);
    const body = await request.json().catch(() => ({})) as any;
    const amount = Number(body.amountNaira);
    if (!Number.isSafeInteger(amount) || amount < 100 || amount > 50_000_000) return json({ ok: false, error: "Amount must be between ₦100 and ₦50,000,000." }, 400);
    const result = await paystack("/transaction/initialize", env, {
      method: "POST",
      body: JSON.stringify({
        email: caller.email || (typeof body.email === "string" ? body.email : ""),
        amount: amount * 100,
        currency: "NGN",
        callback_url: `${url.origin}/auth/paystack/callback${body.platform === "android" ? "?platform=android" : ""}`,
        channels: ["card", "bank", "ussd", "qr", "bank_transfer"],
        metadata: { ...(body.metadata && typeof body.metadata === "object" ? body.metadata : {}), userId: caller.uid, platform: body.platform === "android" ? "android" : "web", integration: "kamweflex_paystack_worker" },
      }),
    });
    if (result instanceof Response) return result;
    let resolvedChannels = ["card", "bank", "ussd", "qr", "bank_transfer"];
    if (!result.response.ok || !result.body?.status) {
      const providerMessage = String(result.body?.message || "Paystack initialization failed.");
      if (/channel/i.test(providerMessage)) {
        const fallback = await paystack("/transaction/initialize", env, {
          method: "POST",
          body: JSON.stringify({
            email: caller.email || (typeof body.email === "string" ? body.email : ""),
            amount: amount * 100,
            currency: "NGN",
            callback_url: `${url.origin}/auth/paystack/callback${body.platform === "android" ? "?platform=android" : ""}`,
            metadata: { ...(body.metadata && typeof body.metadata === "object" ? body.metadata : {}), userId: caller.uid, platform: body.platform === "android" ? "android" : "web", integration: "kamweflex_paystack_worker" },
          }),
        });
        if (fallback instanceof Response) return fallback;
        if (!fallback.response.ok || !fallback.body?.status) return json({ ok: false, error: fallback.body?.message || providerMessage }, 502);
        return json({ ok: true, mode: "live", publicKey: env.PAYSTACK_PUBLIC_KEY || "", accessCode: fallback.body.data.access_code, authorizationUrl: fallback.body.data.authorization_url, reference: fallback.body.data.reference, amountNaira: amount, amountCoins: amount, channels: resolvedChannels, channelFallback: true });
      }
      return json({ ok: false, error: providerMessage }, 502);
    }
    return json({ ok: true, mode: "live", publicKey: env.PAYSTACK_PUBLIC_KEY || "", accessCode: result.body.data.access_code, authorizationUrl: result.body.data.authorization_url, reference: result.body.data.reference, amountNaira: amount, amountCoins: amount, channels: resolvedChannels });
  }
  const statusMatch = path.match(/^\/api\/paystack\/status\/([^/]+)$/);
  if (request.method === "GET" && statusMatch) {
    const caller = await firebaseCaller(request, env);
    if (!caller) return json({ ok: false, verified: false, error: "Authentication required." }, 401);
    const reference = decodeURIComponent(statusMatch[1]);
    if (!/^[a-zA-Z0-9._-]{4,150}$/.test(reference)) return json({ ok: false, verified: false, error: "Invalid transaction reference." }, 400);
    const result = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`, env);
    if (result instanceof Response) return result;
    const tx = result.body?.data;
    if (!result.response.ok || !result.body?.status) return json({ reference, paymentStatus: "pending", verified: false, error: result.body?.message || "Unable to check payment status." }, 502);
    if (String(tx?.metadata?.userId || "") !== caller.uid) return json({ ok: false, verified: false, error: "Payment account mismatch." }, 403);
    const paid = tx?.status === "success" && String(tx.currency || "").toUpperCase() === "NGN";
    const amountNaira = paid ? Math.floor(Number(tx.amount) / 100) : 0;
    return json({ reference, paymentStatus: paid ? "paid" : tx?.status === "abandoned" ? "cancelled" : tx?.status || "pending", verified: paid, ...(paid ? { amountNaira, channel: tx.channel } : {}) });
  }
  const verifyMatch = path.match(/^\/api\/paystack\/verify\/([^/]+)$/);
  if ((request.method === "GET" && verifyMatch) || (request.method === "POST" && path === "/api/paystack/verify")) {
    const caller = await firebaseCaller(request, env);
    if (!caller) return json({ ok: false, paid: false, verified: false, error: "Authentication required." }, 401);
    const body = request.method === "POST" ? await request.json().catch(() => ({})) as any : {};
    const reference = String(verifyMatch ? decodeURIComponent(verifyMatch[1]) : body.reference || "").trim();
    if (!/^[a-zA-Z0-9._-]{4,150}$/.test(reference)) return json({ ok: false, paid: false, verified: false, error: "Invalid transaction reference." }, 400);
    try {
      const fulfilled = await verifyAndFulfillPaystack(reference, caller.uid, env);
      return json({
        ok: true, paid: true, verified: true, paymentStatus: "paid", status: "success",
        reference, amountNaira: fulfilled.amountNaira, amountCoins: fulfilled.amountCoins,
        coins: fulfilled.amountCoins, balance: fulfilled.balance, channel: fulfilled.channel,
        alreadyVerified: fulfilled.alreadyVerified, transactionId: fulfilled.transactionId
      });
    } catch (error: any) {
      const message = String(error?.message || "Payment verification failed.");
      const status = /not confirmed/i.test(message) ? 409 : /account mismatch/i.test(message) ? 403 : /invalid/i.test(message) ? 400 : 502;
      return json({ ok: false, paid: false, verified: false, paymentStatus: status === 409 ? "pending" : "failed", error: message }, status);
    }
  }
  if (path === "/api/paystack/webhook" && request.method === "POST") {
    const rawBody = await request.text();
    const signature = request.headers.get("x-paystack-signature") || "";
    const webhookSecret = (env.PAYSTACK_WEBHOOK_SECRET || getPaystackSecret(env)).trim();
    const validSignature = await verifyPaystackWebhookSignature(rawBody, signature, webhookSecret);
    if (!validSignature) return json({ received: false, error: "Invalid Paystack webhook signature." }, 401);
    let event: any;
    try { event = JSON.parse(rawBody); } catch { return json({ received: false, error: "Invalid webhook JSON." }, 400); }
    if (event?.event !== "charge.success") return json({ received: true, ignored: true });
    const reference = String(event?.data?.reference || "").trim();
    if (!/^[a-zA-Z0-9._-]{4,150}$/.test(reference)) return json({ received: false, error: "Invalid Paystack reference." }, 400);
    try {
      const fulfilled = await verifyAndFulfillPaystack(reference, null, env);
      return json({ received: true, verified: true, alreadyVerified: fulfilled.alreadyVerified, transactionId: fulfilled.transactionId });
    } catch (error: any) {
      return json({ received: false, error: String(error?.message || "Webhook fulfillment failed.") }, 502);
    }
  }
  return json({ ok: false, code: "ROUTE_NOT_MIGRATED", error: "This API route has not yet been migrated to the Cloudflare Worker." }, 501);
}

export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil?: (p: Promise<any>) => void }): Promise<Response> {
    const origin = request.headers.get("origin") || "";
    const headers = cors(origin, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    try {
      const response = await handle(request, env, ctx);
      const merged = new Headers(response.headers);
      for (const [key, value] of Object.entries(headers)) merged.set(key, value);
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers: merged });
    } catch {
      return json({ ok: false, error: "Backend request failed unexpectedly." }, 500, headers);
    }
  },
};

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
  APP_ORIGIN?: string;
  GEMINI_API_KEY?: string;
  SPOTIFY_CLIENT_ID?: string;
  SPOTIFY_CLIENT_SECRET?: string;
  SPOTIFY_REDIRECT_URI?: string;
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
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "Authorization,Content-Type",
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
  return user?.localId ? { uid: user.localId, email: user.email || "" } : null;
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
    scope: "https://www.googleapis.com/auth/datastore",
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

async function handle(request: Request, env: Env): Promise<Response> {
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
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("origin") || "";
    const headers = cors(origin, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    try {
      const response = await handle(request, env);
      const merged = new Headers(response.headers);
      for (const [key, value] of Object.entries(headers)) merged.set(key, value);
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers: merged });
    } catch {
      return json({ ok: false, error: "Backend request failed unexpectedly." }, 500, headers);
    }
  },
};

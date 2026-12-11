export interface Env {
  PAYSTACK_SECRET_KEY?: string;
  PAYSTACK_PUBLIC_KEY?: string;
  FIREBASE_API_KEY?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_DATABASE_ID?: string;
  APP_ORIGIN?: string;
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

async function paystack(path: string, env: Env, init: RequestInit = {}) {
  if (!env.PAYSTACK_SECRET_KEY) return json({ ok: false, code: "PAYSTACK_SECRET_NOT_CONFIGURED", error: "Paystack server key is not configured." }, 503);
  const response = await fetch(`https://api.paystack.co${path}`, {
    ...init,
    headers: { authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`, accept: "application/json", ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers },
  });
  const body = await response.json().catch(() => null);
  return { response, body };
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === "GET" && path === "/health") return json({ ok: true, service: "kamweflex-backend", runtime: "cloudflare-workers" });
  if (request.method === "GET" && path === "/api/paystack/banks") {
    const result = await paystack("/bank?country=nigeria&perPage=1000", env);
    if (result instanceof Response) return result;
    if (!result.response.ok || !result.body?.status) return json({ ok: false, error: result.body?.message || "Could not load banks." }, 502);
    return json({ ok: true, banks: (result.body.data || []).filter((b: any) => b.active).map((b: any) => ({ name: b.name, code: String(b.code), slug: b.slug })) });
  }
  if ((request.method === "GET" || request.method === "POST") && path === "/api/paystack/resolve-account") {
    const body = request.method === "POST" ? await request.json().catch(() => ({})) as any : {};
    const account = String(body.accountNumber || url.searchParams.get("account_number") || "").replace(/\D/g, "");
    const bank = String(body.bankCode || url.searchParams.get("bank_code") || "").trim();
    if (!/^\d{10}$/.test(account) || !/^\d{1,12}$/.test(bank)) return json({ ok: false, resolved: false, error: "Enter a valid 10-digit account number and bank." }, 400);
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
    const origin = env.APP_ORIGIN?.split(",")[0]?.trim() || "https://kamweflex-bf4ae.web.app";
    const result = await paystack("/transaction/initialize", env, {
      method: "POST",
      body: JSON.stringify({
        email: caller.email || (typeof body.email === "string" ? body.email : ""),
        amount: amount * 100,
        currency: "NGN",
        callback_url: `${origin}/auth/paystack/callback`,
        channels: ["card", "bank", "ussd", "qr", "bank_transfer"],
        metadata: { ...(body.metadata && typeof body.metadata === "object" ? body.metadata : {}), userId: caller.uid, platform: body.platform === "android" ? "android" : "web", integration: "kamweflex_paystack_worker" },
      }),
    });
    if (result instanceof Response) return result;
    if (!result.response.ok || !result.body?.status) return json({ ok: false, error: result.body?.message || "Paystack initialization failed." }, 502);
    return json({ ok: true, mode: "live", publicKey: env.PAYSTACK_PUBLIC_KEY || "", accessCode: result.body.data.access_code, authorizationUrl: result.body.data.authorization_url, reference: result.body.data.reference, amountNaira: amount, amountCoins: amount, channels: ["card", "bank", "ussd", "qr", "bank_transfer"] });
  }
  const verifyMatch = path.match(/^\/api\/paystack\/verify\/([^/]+)$/);
  if ((request.method === "GET" && verifyMatch) || (request.method === "POST" && path === "/api/paystack/verify")) {
    const caller = await firebaseCaller(request, env);
    if (!caller) return json({ ok: false, paid: false, verified: false, error: "Authentication required." }, 401);
    const body = request.method === "POST" ? await request.json().catch(() => ({})) as any : {};
    const reference = String(verifyMatch ? decodeURIComponent(verifyMatch[1]) : body.reference || "").trim();
    if (!/^[a-zA-Z0-9._-]{4,150}$/.test(reference)) return json({ ok: false, paid: false, verified: false, error: "Invalid transaction reference." }, 400);
    const result = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`, env);
    if (result instanceof Response) return result;
    const tx = result.body?.data;
    if (!result.response.ok || !result.body?.status || tx?.status !== "success") return json({ ok: false, paid: false, verified: false, paymentStatus: tx?.status || "pending", error: result.body?.message || "Payment is not confirmed." }, 409);
    if (String(tx.currency || "").toUpperCase() !== "NGN" || String(tx.metadata?.userId || "") !== caller.uid) return json({ ok: false, paid: false, verified: false, error: "Payment account or currency mismatch." }, 403);
    const amountNaira = Math.floor(Number(tx.amount) / 100);
    if (!Number.isSafeInteger(amountNaira) || amountNaira < 100) return json({ ok: false, paid: false, verified: false, error: "Invalid verified payment amount." }, 400);
    return json({ ok: true, paid: true, verified: true, paymentStatus: "paid", status: "success", reference, amountNaira, amountCoins: amountNaira, coins: amountNaira, channel: tx.channel });
  }
  if (path === "/api/paystack/webhook" && request.method === "POST") {
    // Deliberately fail closed until durable Firestore idempotency and wallet-credit processing are installed.
    return json({ received: false, code: "WEBHOOK_FULFILLMENT_NOT_CONFIGURED", error: "Webhook fulfillment is not enabled yet. Use authenticated transaction verification." }, 503);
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

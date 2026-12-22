const base = "http://127.0.0.1:8787";
const origin = "https://kamweflex-bf4ae.web.app";

async function waitForWorker() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(base + "/health");
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Cloudflare Worker did not start on port 8787.");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

await waitForWorker();

const health = await fetch(base + "/health");
const healthBody = await health.json();
assert(health.status === 200 && healthBody.ok === true, "Health endpoint failed.");

const firebaseStatus = await fetch(base + "/api/firebase/status");
const firebaseStatusBody = await firebaseStatus.json();
assert(firebaseStatus.status === 200 && firebaseStatusBody.hasServiceAccount === false, "Firebase service-account diagnostic must not claim a local secret exists.");

const unauthenticatedLiveGift = await fetch(base + "/api/live/gifts/send", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    broadcastId: "test_broadcast",
    giftId: "gift_heart",
    recipientUid: "test_recipient",
    requestId: "test_request_12345678"
  }),
});
const unauthenticatedLiveGiftBody = await unauthenticatedLiveGift.json();
assert(
  unauthenticatedLiveGift.status === 401 &&
    unauthenticatedLiveGiftBody.code === "UNAUTHORIZED",
  "Live gifting must reject unauthenticated callers before reading or writing Firestore."
);

const unauthenticatedLiveSettlement = await fetch(base + "/api/live/settle-session-earnings", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ broadcastId: "test_broadcast" }),
});
const unauthenticatedLiveSettlementBody = await unauthenticatedLiveSettlement.json();
assert(
  unauthenticatedLiveSettlement.status === 401 &&
    unauthenticatedLiveSettlementBody.code === "UNAUTHORIZED",
  "Live session earnings settlement must reject unauthenticated callers."
);

const unauthenticatedBattleNotification = await fetch(base + "/api/live-battle/notify-start", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ broadcastId: "test_broadcast", challengeId: "test_challenge" }),
});
const unauthenticatedBattleNotificationBody = await unauthenticatedBattleNotification.json();
assert(
  unauthenticatedBattleNotification.status === 401 &&
    unauthenticatedBattleNotificationBody.code === "UNAUTHORIZED",
  "Live battle push announcements must reject unauthenticated callers."
);

const unauthenticatedStageApproval = await fetch(base + "/api/live/stage/approve", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ broadcastId: "test_broadcast", guestUid: "test_guest", seatIndex: 1 }),
});
const unauthenticatedStageApprovalBody = await unauthenticatedStageApproval.json();
assert(
  unauthenticatedStageApproval.status === 401 &&
    unauthenticatedStageApprovalBody.code === "UNAUTHORIZED",
  "Paid live-stage approval must reject unauthenticated callers before any wallet or stage change."
);

const unauthenticatedBankResolve = await fetch(base + "/api/paystack/resolve-account", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ accountNumber: "1234567890", bankCode: "999992" }),
});
const unauthenticatedBankResolveBody = await unauthenticatedBankResolve.json();
assert(unauthenticatedBankResolve.status === 401 && unauthenticatedBankResolveBody.error === "Authentication required.", "Bank account resolution must require Firebase authentication.");

const config = await fetch(base + "/api/paystack/config");
const configBody = await config.json();
assert(config.status === 200 && configBody.hasSecretKey === false && configBody.hasPublicKey === false, "Paystack config must safely report missing local secrets.");

const ping = await fetch(base + "/api/ping");
const pingBody = await ping.json();
assert(ping.status === 200 && pingBody.ok === true && pingBody.wsSupported === false, "Ping endpoint failed.");

const version = await fetch(base + "/api/app-version");
const versionBody = await version.json();
assert(version.status === 200 && versionBody.appName === "kamweflex", "App version endpoint failed.");

const gemini = await fetch(base + "/api/gemini/status");
const geminiBody = await gemini.json();
assert(gemini.status === 200 && geminiBody.provider === "gemini", "Gemini status endpoint failed.");

const spotify = await fetch(base + "/api/spotify/status");
const spotifyBody = await spotify.json();
assert(spotify.status === 200 && spotifyBody.configured === false, "Spotify status endpoint failed when credentials are absent.");

const callback = await fetch(base + "/auth/paystack/callback?reference=TEST_REF_123");
assert(callback.status === 200 && (callback.headers.get("content-type") || "").includes("text/html"), "Paystack callback did not return HTML.");
assert((callback.headers.get("cache-control") || "").includes("no-store"), "Paystack callback must not be cached.");

const unauthenticatedVerify = await fetch(base + "/api/paystack/verify", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ reference: "TEST_REF_123" })
});
assert(unauthenticatedVerify.status === 401, "Paystack wallet verification must require Firebase authentication.");

const webhook = await fetch(base + "/api/paystack/webhook", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ event: "charge.success" })
});
const webhookBody = await webhook.json();
assert(webhook.status === 401 && webhookBody.error === "Invalid Paystack webhook signature.", "Webhook must reject unsigned requests.");

const missing = await fetch(base + "/api/not-yet-migrated");
const missingBody = await missing.json();
assert(missing.status === 501 && missingBody.code === "ROUTE_NOT_MIGRATED", "Unmigrated APIs must return an explicit 501 response.");

const publicCatalog = await fetch(base + "/api/public/catalog");
const publicCatalogBody = await publicCatalog.json();
assert(
  publicCatalog.status === 503 && publicCatalogBody.ok === false && publicCatalogBody.code === "FIREBASE_NOT_CONFIGURED",
  "Public catalog must safely report missing local Firebase service account."
);

const apkInfo = await fetch(base + "/api/android-apk/info");
const apkInfoBody = await apkInfo.json();
assert(
  apkInfo.status === 200 &&
    apkInfoBody.ok === true &&
    apkInfoBody.githubAccessConfigured === false &&
    apkInfoBody.available === false &&
    typeof apkInfoBody.externalUrl === "string",
  "Private APK info endpoint must report that authenticated GitHub access is not configured in local smoke tests."
);

const apkDownloadCheck = await fetch(base + "/api/android-apk/download", { method: "GET", redirect: "manual" });
const apkDownloadCheckBody = await apkDownloadCheck.json();
assert(
  apkDownloadCheck.status === 503 && apkDownloadCheckBody.code === "APK_DOWNLOAD_NOT_CONFIGURED",
  "Private APK download endpoint must fail closed when the GitHub token is not configured."
);

const unauthAdminApkInfo = await fetch(base + "/api/admin/android-admin-apk/info");
assert(
  unauthAdminApkInfo.status === 401,
  "Admin-only APK info endpoint must reject unauthenticated requests."
);

const unauthAdminApkDownload = await fetch(base + "/api/admin/android-admin-apk/download", { method: "GET", redirect: "manual" });
assert(
  unauthAdminApkDownload.status === 401,
  "Admin-only APK download endpoint must reject unauthenticated requests."
);

const options = await fetch(base + "/api/paystack/config", { method: "OPTIONS", headers: { origin, "access-control-request-method": "GET" } });
assert(options.status === 204 && options.headers.get("access-control-allow-origin") === origin, "CORS preflight failed.");

console.log("Worker smoke tests passed: health, ping, app version, APK info/download, admin-only APK auth guard, public catalog, Gemini/Spotify diagnostics, Paystack config/callback, signed webhook rejection, unauthenticated verification, unmigrated route, and CORS.");

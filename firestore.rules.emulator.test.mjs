import fs from "node:fs";
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  assertFails,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";

const PROJECT_ID = "demo-kamweflex-rules";
const testEnv = await initializeTestEnvironment({
  projectId: PROJECT_ID,
  firestore: {
    host: "127.0.0.1",
    port: 8080,
    rules: fs.readFileSync("firestore.rules", "utf8"),
  },
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

after(async () => {
  await testEnv.cleanup();
});

test("a user cannot register with admin privileges or a forged balance", async () => {
  const attacker = testEnv.authenticatedContext("attacker_1", {
    email: "attacker@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const profile = doc(attacker.firestore(), "users/attacker_1");
  await setDoc(profile, {
    uid: "attacker_1",
    displayName: "Attacker",
    role: "listener",
    status: "active",
    artistVerified: false,
    kmCoins: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await assertFails(updateDoc(profile, {
    role: "admin",
    artistVerified: true,
    kmCoins: 999999,
    updatedAt: serverTimestamp(),
  }));
});

test("a non-admin cannot create or alter the coin-economy setting", async () => {
  const artist = testEnv.authenticatedContext("artist_1", {
    email: "artist@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const setting = doc(artist.firestore(), "settings/coin-economy");
  const superAdmin = testEnv.authenticatedContext("super_admin_1", {
    email: "davidfarauwa1@gmail.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  await setDoc(doc(superAdmin.firestore(), "settings/coin-economy"), {
    kind: "coin_economy",
    payload: { nairaPerCoin: 0.01 },
    updatedBy: "super_admin_1",
    updatedAt: serverTimestamp(),
  });
  await assertFails(updateDoc(setting, {
    payload: { nairaPerCoin: 999999 },
    updatedBy: "artist_1",
    updatedAt: serverTimestamp(),
  }));
});

test("an unverified user cannot impersonate the Super Admin by email", async () => {
  const impostor = testEnv.authenticatedContext("spoof_1", {
    email: "davidfarauwa1@gmail.com",
    email_verified: false,
    firebase: { sign_in_provider: "password" },
  });
  await assertFails(setDoc(doc(impostor.firestore(), "settings/global-settings"), {
    kind: "global",
    payload: { maintenanceMode: true },
    updatedBy: "spoof_1",
    updatedAt: serverTimestamp(),
  }));
});

test("an artist cannot read another artist's transaction", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "transactions/tx_private_1"), {
      id: "tx_private_1",
      userId: "artist_1",
      status: "completed",
      amountCoins: 500,
    });
  });

  const otherArtist = testEnv.authenticatedContext("artist_2", {
    email: "artist2@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  await assertFails(getDoc(doc(otherArtist.firestore(), "transactions/tx_private_1")));
});

test("audit logs remain immutable, including for ordinary authenticated users", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "auditLogs/log_1"), {
      id: "log_1",
      actorId: "admin_1",
      action: "artist_approved",
    });
  });

  const user = testEnv.authenticatedContext("user_1", {
    email: "user@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  await assertFails(deleteDoc(doc(user.firestore(), "auditLogs/log_1")));
});

test("an artist cannot mint KM Coins by editing their own track counters", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "tracks/track_1"), {
      id: "track_1",
      title: "Test Track",
      artistName: "Artist One",
      genre: "Afrobeats",
      audioUrl: "https://example.invalid/track.mp3",
      uploaderId: "artist_1",
      uploaderName: "Artist One",
      status: "approved",
      streams: 0,
      downloads: 0,
      kmCoinsEarned: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  const artist = testEnv.authenticatedContext("artist_1", {
    email: "artist@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  await assertFails(updateDoc(doc(artist.firestore(), "tracks/track_1"), {
    streams: 50000,
    downloads: 50000,
    kmCoinsEarned: 50000,
    updatedAt: serverTimestamp(),
  }));
});

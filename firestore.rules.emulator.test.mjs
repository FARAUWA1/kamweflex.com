import fs from "node:fs";
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  Bytes,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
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

test("unauthenticated clients cannot create user profiles", async () => {
  const anonymous = testEnv.unauthenticatedContext();
  await assertFails(setDoc(doc(anonymous.firestore(), "users/anonymous_1"), {
    uid: "anonymous_1",
    displayName: "Anonymous",
    role: "listener",
    status: "active",
    artistVerified: false,
    kmCoins: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
});

test("unauthenticated clients cannot create platform settings", async () => {
  const anonymous = testEnv.unauthenticatedContext();
  await assertFails(setDoc(doc(anonymous.firestore(), "settings/coin-economy"), {
    kind: "coin_economy",
    payload: { nairaPerCoin: 0.01 },
    updatedBy: "anonymous_1",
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

test("unauthenticated clients cannot alter track counters or coin earnings", async () => {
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

  const anonymous = testEnv.unauthenticatedContext();
  await assertFails(updateDoc(doc(anonymous.firestore(), "tracks/track_1"), {
    streams: 50000,
    downloads: 50000,
    kmCoinsEarned: 50000,
    updatedAt: serverTimestamp(),
  }));
});


test("artists can clean up only their own partial Media Vault chunks before deleting an uploading manifest", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "mediaFiles/med_tracks_partial_1"), {
      id: "med_tracks_partial_1",
      folder: "tracks",
      fileName: "partial.mp3",
      mimeType: "audio/mpeg",
      sizeBytes: 1024,
      chunkCount: 2,
      status: "uploading",
      uploaderId: "artist_1",
      storagePath: "firestore://mediaFiles/med_tracks_partial_1",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    for (let index = 0; index < 2; index += 1) {
      await setDoc(doc(db, `mediaFiles/med_tracks_partial_1/chunks/chunk_${index}`), {
        mediaId: "med_tracks_partial_1",
        index,
        byteLength: 4,
        uploaderId: "artist_1",
        data: Bytes.fromUint8Array(Uint8Array.from([1, 2, 3, 4])),
        createdAt: new Date(),
      });
    }
  });

  const artist = testEnv.authenticatedContext("artist_1", {
    email: "artist1@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const db = artist.firestore();
  const manifestRef = doc(db, "mediaFiles/med_tracks_partial_1");
  const chunksQuery = query(
    collection(db, "mediaFiles/med_tracks_partial_1/chunks"),
    where("uploaderId", "==", "artist_1")
  );
  const chunksSnapshot = await assertSucceeds(getDocs(chunksQuery));
  assert.equal(chunksSnapshot.size, 2);

  const batch = writeBatch(db);
  chunksSnapshot.docs.forEach((chunk) => batch.delete(chunk.ref));
  await assertSucceeds(batch.commit());
  await assertSucceeds(deleteDoc(manifestRef));
});

test("another artist cannot list or delete someone else's partial Media Vault chunks", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "mediaFiles/med_tracks_partial_2"), {
      id: "med_tracks_partial_2",
      folder: "tracks",
      fileName: "partial.mp3",
      mimeType: "audio/mpeg",
      sizeBytes: 1024,
      chunkCount: 1,
      status: "uploading",
      uploaderId: "artist_1",
      storagePath: "firestore://mediaFiles/med_tracks_partial_2",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await setDoc(doc(db, "mediaFiles/med_tracks_partial_2/chunks/chunk_0"), {
      mediaId: "med_tracks_partial_2",
      index: 0,
      byteLength: 4,
      uploaderId: "artist_1",
      data: Bytes.fromUint8Array(Uint8Array.from([1, 2, 3, 4])),
      createdAt: new Date(),
    });
  });

  const otherArtist = testEnv.authenticatedContext("artist_2", {
    email: "artist2@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const db = otherArtist.firestore();
  const chunksQuery = query(
    collection(db, "mediaFiles/med_tracks_partial_2/chunks"),
    where("uploaderId", "==", "artist_1")
  );
  await assertFails(getDocs(chunksQuery));
  await assertFails(deleteDoc(doc(db, "mediaFiles/med_tracks_partial_2/chunks/chunk_0")));
});


test("private live rooms are readable only by the host and accepted invitees", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "liveBroadcasts/live_private_1"), {
      id: "live_private_1",
      artistId: "host_1",
      status: "live",
      visibility: "private",
      blockedUserIds: [],
    });
    await setDoc(doc(db, "liveBroadcasts/live_private_1/invites/invitee_1"), {
      id: "invitee_1",
      broadcastId: "live_private_1",
      hostUid: "host_1",
      inviteeUid: "invitee_1",
      status: "accepted",
    });
    await setDoc(doc(db, "liveBroadcasts/live_private_1/invites/pending_1"), {
      id: "pending_1",
      broadcastId: "live_private_1",
      hostUid: "host_1",
      inviteeUid: "pending_1",
      status: "pending",
    });
  });

  const host = testEnv.authenticatedContext("host_1", {
    email: "host@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const acceptedInvitee = testEnv.authenticatedContext("invitee_1", {
    email: "invitee@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const pendingInvitee = testEnv.authenticatedContext("pending_1", {
    email: "pending@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const outsider = testEnv.authenticatedContext("outsider_1", {
    email: "outsider@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });

  const roomPath = "liveBroadcasts/live_private_1";
  await assertSucceeds(getDoc(doc(host.firestore(), roomPath)));
  await assertSucceeds(getDoc(doc(acceptedInvitee.firestore(), roomPath)));
  await assertFails(getDoc(doc(pendingInvitee.firestore(), roomPath)));
  await assertFails(getDoc(doc(outsider.firestore(), roomPath)));
  await assertFails(getDoc(doc(outsider.firestore(), `${roomPath}/invites/invitee_1`)));
});

test("public live discovery queries cannot return private rooms", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "liveBroadcasts/live_private_2"), {
      id: "live_private_2",
      artistId: "host_2",
      status: "live",
      visibility: "private",
      blockedUserIds: [],
    });
    await setDoc(doc(db, "liveBroadcasts/live_public_2"), {
      id: "live_public_2",
      artistId: "host_public_2",
      status: "live",
      visibility: "public",
      blockedUserIds: [],
    });
  });

  const viewer = testEnv.authenticatedContext("viewer_1", {
    email: "viewer@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const db = viewer.firestore();
  const publicQuery = query(
    collection(db, "liveBroadcasts"),
    where("status", "==", "live"),
    where("visibility", "==", "public")
  );
  const publicSnapshot = await assertSucceeds(getDocs(publicQuery));
  assert.deepEqual(publicSnapshot.docs.map((snapshot) => snapshot.id), ["live_public_2"]);
  await assertFails(getDocs(query(
    collection(db, "liveBroadcasts"),
    where("status", "==", "live")
  )));
});

test("private live invitations can only be created by the host and answered by their recipient", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "liveBroadcasts/live_private_lifecycle"), {
      id: "live_private_lifecycle",
      artistId: "host_lifecycle",
      status: "live",
      visibility: "private",
      blockedUserIds: [],
    });
  });

  const host = testEnv.authenticatedContext("host_lifecycle", {
    email: "host@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const invitee = testEnv.authenticatedContext("invitee_lifecycle", {
    email: "invitee@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const outsider = testEnv.authenticatedContext("outsider_lifecycle", {
    email: "outsider@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });

  const hostInvite = doc(host.firestore(), "liveBroadcasts/live_private_lifecycle/invites/invitee_lifecycle");
  const inviteData = {
    id: "invitee_lifecycle",
    broadcastId: "live_private_lifecycle",
    hostUid: "host_lifecycle",
    inviteeUid: "invitee_lifecycle",
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await assertSucceeds(setDoc(hostInvite, inviteData));
  await assertFails(setDoc(doc(outsider.firestore(), "liveBroadcasts/live_private_lifecycle/invites/outsider_lifecycle"), {
    ...inviteData,
    id: "outsider_lifecycle",
    inviteeUid: "outsider_lifecycle",
    hostUid: "outsider_lifecycle",
  }));
  await assertFails(updateDoc(hostInvite, {
    status: "accepted",
    updatedAt: serverTimestamp(),
  }));

  const inviteeRef = doc(invitee.firestore(), "liveBroadcasts/live_private_lifecycle/invites/invitee_lifecycle");
  await assertSucceeds(updateDoc(inviteeRef, {
    status: "accepted",
    updatedAt: serverTimestamp(),
  }));
  await assertSucceeds(getDoc(doc(invitee.firestore(), "liveBroadcasts/live_private_lifecycle")));
  await assertSucceeds(updateDoc(hostInvite, {
    status: "revoked",
    updatedAt: serverTimestamp(),
  }));
  await assertFails(getDoc(doc(invitee.firestore(), "liveBroadcasts/live_private_lifecycle")));

  const declinedRef = doc(host.firestore(), "liveBroadcasts/live_private_lifecycle/invites/invitee_declined");
  await assertSucceeds(setDoc(declinedRef, {
    id: "invitee_declined",
    broadcastId: "live_private_lifecycle",
    hostUid: "host_lifecycle",
    inviteeUid: "invitee_declined",
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  const declinedInvitee = testEnv.authenticatedContext("invitee_declined", {
    email: "declined@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  await assertSucceeds(updateDoc(doc(declinedInvitee.firestore(), "liveBroadcasts/live_private_lifecycle/invites/invitee_declined"), {
    status: "declined",
    updatedAt: serverTimestamp(),
  }));
  await assertFails(getDoc(doc(declinedInvitee.firestore(), "liveBroadcasts/live_private_lifecycle")));
});

test("private live room tap events and RTC signals are hidden from outsiders", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "liveBroadcasts/live_private_subcollections"), {
      id: "live_private_subcollections",
      artistId: "host_subcollections",
      status: "live",
      visibility: "private",
      blockedUserIds: [],
    });
    await setDoc(doc(db, "liveBroadcasts/live_private_subcollections/tapEvents/outsider_subcollections"), {
      uid: "outsider_subcollections",
      broadcastId: "live_private_subcollections",
    });
    await setDoc(doc(db, "liveBroadcasts/live_private_subcollections/rtcSignals/signal_for_outsider"), {
      id: "signal_for_outsider",
      broadcastId: "live_private_subcollections",
      fromUid: "accepted_guest",
      toUid: "outsider_subcollections",
      kind: "offer",
    });
    await setDoc(doc(db, "liveBroadcasts/live_private_subcollections/invites/accepted_guest"), {
      id: "accepted_guest",
      broadcastId: "live_private_subcollections",
      hostUid: "host_subcollections",
      inviteeUid: "accepted_guest",
      status: "accepted",
    });
  });

  const outsider = testEnv.authenticatedContext("outsider_subcollections", {
    email: "outsider@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const acceptedGuest = testEnv.authenticatedContext("accepted_guest", {
    email: "guest@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });

  const base = "liveBroadcasts/live_private_subcollections";
  await assertFails(getDoc(doc(outsider.firestore(), `${base}/tapEvents/outsider_subcollections`)));
  await assertFails(getDoc(doc(outsider.firestore(), `${base}/rtcSignals/signal_for_outsider`)));
  await assertSucceeds(getDoc(doc(acceptedGuest.firestore(), `${base}/tapEvents/outsider_subcollections`)));
});


test("admin clients cannot bypass private-room Firestore rules; inspection must use the audited Worker", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/private_room_admin_1"), {
      uid: "private_room_admin_1",
      role: "admin",
      status: "active",
    });
    await setDoc(doc(db, "liveBroadcasts/live_private_admin_client"), {
      id: "live_private_admin_client",
      artistId: "private_host_client",
      status: "live",
      visibility: "private",
      blockedUserIds: [],
    });
    await setDoc(doc(db, "liveBroadcasts/live_private_admin_client/invites/invitee_client"), {
      id: "invitee_client",
      broadcastId: "live_private_admin_client",
      hostUid: "private_host_client",
      inviteeUid: "invitee_client",
      status: "pending",
    });
  });

  const adminClient = testEnv.authenticatedContext("private_room_admin_1", {
    email: "admin@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  });
  const db = adminClient.firestore();
  await assertFails(getDoc(doc(db, "liveBroadcasts/live_private_admin_client")));
  await assertFails(getDoc(doc(db, "liveBroadcasts/live_private_admin_client/invites/invitee_client")));
  await assertFails(getDocs(query(
    collection(db, "liveBroadcasts"),
    where("status", "==", "live")
  )));
  const auditRef = doc(db, "liveRoomAdminAudit/liveaudit_admin_test");
  await assertSucceeds(setDoc(auditRef, {
    id: "liveaudit_admin_test",
    adminUid: "private_room_admin_1",
    adminEmail: "admin@example.com",
    broadcastId: "live_private_admin_client",
    broadcastTitle: "Private Live",
    visibility: "private",
    action: "inspect",
    createdAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(auditRef, { action: "changed" }));
  await assertFails(deleteDoc(auditRef));
});


test("private Live invitation and recipient notification can be created atomically and accepted", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/live_host_notify"), {
      uid: "live_host_notify",
      role: "artist",
      status: "active",
    });
    await setDoc(doc(db, "users/live_invitee_notify"), {
      uid: "live_invitee_notify",
      role: "listener",
      status: "active",
    });
    await setDoc(doc(db, "users/live_invitee_decline"), {
      uid: "live_invitee_decline",
      role: "listener",
      status: "active",
    });
    await setDoc(doc(db, "users/live_invitee_revoke"), {
      uid: "live_invitee_revoke",
      role: "listener",
      status: "active",
    });
    await setDoc(doc(db, "liveBroadcasts/live_private_notify"), {
      id: "live_private_notify",
      artistId: "live_host_notify",
      status: "live",
      visibility: "private",
      blockedUserIds: [],
    });
  });

  const hostDb = testEnv.authenticatedContext("live_host_notify", {
    email: "host@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  }).firestore();
  const inviteeUid = "live_invitee_notify";
  const notificationId = "live_invite_live_private_notify_live_invitee_notify";
  await assertSucceeds(setDoc(
    doc(hostDb, "liveBroadcasts/live_private_notify/invites/live_invitee_notify"),
    {
      id: inviteeUid,
      broadcastId: "live_private_notify",
      hostUid: "live_host_notify",
      inviteeUid,
      status: "pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
  ));
  await assertSucceeds(setDoc(
    doc(hostDb, "liveBroadcasts/live_private_notify/invites/live_invitee_decline"),
    {
      id: "live_invitee_decline",
      broadcastId: "live_private_notify",
      hostUid: "live_host_notify",
      inviteeUid: "live_invitee_decline",
      status: "pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
  ));
  await assertSucceeds(setDoc(
    doc(hostDb, "liveBroadcasts/live_private_notify/invites/live_invitee_revoke"),
    {
      id: "live_invitee_revoke",
      broadcastId: "live_private_notify",
      hostUid: "live_host_notify",
      inviteeUid: "live_invitee_revoke",
      status: "pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
  ));
  await assertSucceeds(setDoc(doc(hostDb, "userNotifications", notificationId), {
    id: notificationId,
    recipientUid: inviteeUid,
    category: "account_update",
    title: "Private Live invitation",
    body: "A host invited you to a private live room.",
    deepLinkPage: "live_invite",
    relatedTrackId: "live_private_notify",
    dedupeKey: notificationId,
    senderUid: "live_host_notify",
    senderName: "Host",
    read: false,
    createdAt: serverTimestamp(),
  }));

  const inviteeDb = testEnv.authenticatedContext("live_invitee_notify", {
    email: "invitee@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  }).firestore();
  await assertSucceeds(updateDoc(
    doc(inviteeDb, "liveBroadcasts/live_private_notify/invites/live_invitee_notify"),
    { status: "accepted", updatedAt: serverTimestamp() }
  ));
  await assertSucceeds(updateDoc(
    doc(inviteeDb, "userNotifications", notificationId),
    { read: true }
  ));

  const declineDb = testEnv.authenticatedContext("live_invitee_decline", {
    email: "decline@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  }).firestore();
  await assertSucceeds(updateDoc(
    doc(declineDb, "liveBroadcasts/live_private_notify/invites/live_invitee_decline"),
    { status: "declined", updatedAt: serverTimestamp() }
  ));
  await assertSucceeds(updateDoc(
    doc(hostDb, "liveBroadcasts/live_private_notify/invites/live_invitee_revoke"),
    { status: "revoked", updatedAt: serverTimestamp() }
  ));
});


test("live battles reject zero or one contestant and require at least two contestants", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/live_battle_host"), {
      uid: "live_battle_host", displayName: "Battle Host", role: "artist",
      status: "active", artistVerified: false, kmCoins: 500,
      createdAt: new Date(), updatedAt: new Date(),
    });
    await setDoc(doc(db, "liveBroadcasts/live_battle_zero"), {
      id: "live_battle_zero",
      roomId: "room_battle_zero",
      artistId: "live_battle_host",
      artistName: "Battle Host",
      title: "Open Battle",
      category: "Freestyle",
      status: "live",
      visibility: "public",
      viewerCount: 1,
      startedAtMs: 1700000000000,
      lastHeartbeatMs: 1700000000000,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  const hostDb = testEnv.authenticatedContext("live_battle_host", {
    email: "host@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  }).firestore();

  const zeroBatch = writeBatch(hostDb);
  zeroBatch.set(doc(hostDb, "liveBroadcasts/live_battle_zero/challenges/chal_zero"), {
    id: "chal_zero", broadcastId: "live_battle_zero",
    creatorId: "live_battle_host", creatorName: "Battle Host",
    title: "Open Battle", category: "Freestyle", status: "active",
    giftId: "gift_heart", giftName: "Heart", giftEmoji: "❤️", prizeCoins: 10,
    contestantUids: [], contestantNames: [], contestantVotes: {}, voterSelections: {},
    durationSeconds: 180, endsAtMs: 1700000180000, entryMode: "free", entryFeeCoins: 2,
    createdAtMs: 1700000000000, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  zeroBatch.update(doc(hostDb, "liveBroadcasts/live_battle_zero"), {
    activeChallengeId: "chal_zero", updatedAt: serverTimestamp(),
  });
  await assertFails(zeroBatch.commit());

  const oneBatch = writeBatch(hostDb);
  oneBatch.set(doc(hostDb, "liveBroadcasts/live_battle_zero/challenges/chal_one"), {
    id: "chal_one", broadcastId: "live_battle_zero",
    creatorId: "live_battle_host", creatorName: "Battle Host",
    title: "Open Battle", category: "Freestyle", status: "active",
    giftId: "gift_heart", giftName: "Heart", giftEmoji: "❤️", prizeCoins: 10,
    contestantUids: ["contestant_one"], contestantNames: ["Contestant One"],
    contestantVotes: { contestant_one: 0 }, voterSelections: {},
    durationSeconds: 180, endsAtMs: 1700000180000, entryMode: "free", entryFeeCoins: 2,
    createdAtMs: 1700000000000, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  await assertFails(oneBatch.commit());

  const validBatch = writeBatch(hostDb);
  validBatch.set(doc(hostDb, "liveBroadcasts/live_battle_zero/challenges/chal_valid"), {
    id: "chal_valid", broadcastId: "live_battle_zero",
    creatorId: "live_battle_host", creatorName: "Battle Host",
    title: "Open Battle", category: "Freestyle", status: "active",
    giftId: "gift_heart", giftName: "Heart", giftEmoji: "❤️", prizeCoins: 10,
    contestantUids: ["contestant_one", "contestant_two"],
    contestantNames: ["Contestant One", "Contestant Two"],
    contestantVotes: { contestant_one: 0, contestant_two: 0 }, voterSelections: {},
    durationSeconds: 180, endsAtMs: 1700000180000, entryMode: "free", entryFeeCoins: 2,
    createdAtMs: 1700000000000, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  validBatch.update(doc(hostDb, "liveBroadcasts/live_battle_zero"), {
    activeChallengeId: "chal_valid", updatedAt: serverTimestamp(),
  });
  validBatch.set(doc(hostDb, "liveBroadcasts/live_battle_zero/comments/chmsg_valid"), {
    id: "chmsg_valid", broadcastId: "live_battle_zero",
    senderId: "live_battle_host", senderName: "Battle Host", senderRole: "artist",
    kind: "system", body: "Battle started with two contestants.",
    createdAtMs: 1700000000000, createdAt: serverTimestamp(),
  });
  await assertSucceeds(validBatch.commit());
});

test("viewer can privately message the host of a public live room", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/live_dm_host"), {
      uid: "live_dm_host", role: "artist", status: "active",
    });
    await setDoc(doc(db, "users/live_dm_viewer"), {
      uid: "live_dm_viewer", role: "listener", status: "active",
    });
    await setDoc(doc(db, "liveBroadcasts/live_dm_room"), {
      id: "live_dm_room",
      roomId: "room_live_dm",
      artistId: "live_dm_host",
      artistName: "Live Host",
      title: "Public Live",
      category: "Music",
      status: "live",
      visibility: "public",
      viewerCount: 2,
      startedAtMs: 1700000000000,
      lastHeartbeatMs: 1700000000000,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  const viewerDb = testEnv.authenticatedContext("live_dm_viewer", {
    email: "viewer@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  }).firestore();
  await assertSucceeds(setDoc(doc(viewerDb, "messages/live_dm_message"), {
    id: "live_dm_message",
    artistId: "live_dm_host",
    artistName: "Live Host",
    senderId: "live_dm_viewer",
    senderName: "Live Viewer",
    senderRole: "listener",
    body: "Hello host, I would like to speak with you.",
    read: false,
    broadcastId: "live_dm_room",
    createdAt: serverTimestamp(),
  }));
});



test("authenticated user can create the admin 10K follower milestone alert", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users/milestone_follower"), {
      uid: "milestone_follower", role: "listener", status: "active",
    });
  });
  const followerDb = testEnv.authenticatedContext("milestone_follower", {
    email: "follower@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" },
  }).firestore();
  await assertSucceeds(setDoc(doc(followerDb, "notifications/follower_10k_creator_1"), {
    id: "follower_10k_creator_1",
    authorId: "milestone_follower",
    type: "account",
    title: "Creator reached 10K followers",
    body: "Creator One has reached 10,000 active followers. Admin review is required.",
    trackBadge: "10K FOLLOWERS",
    uploaderName: "Creator One",
    targetTab: "users",
    timeLabel: "Milestone",
    read: false,
    createdAt: serverTimestamp(),
  }));
});



test("live gifts require an atomic wallet debit, matching transaction, gift comment and escrow earning", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/live_gift_sender"), {
      uid: "live_gift_sender", displayName: "Gift Sender", role: "listener",
      status: "active", artistVerified: false, kmCoins: 500,
      createdAt: new Date(), updatedAt: new Date(),
    });
    await setDoc(doc(db, "users/live_gift_recipient"), {
      uid: "live_gift_recipient", displayName: "Gift Recipient", role: "artist",
      status: "active", artistVerified: false, kmCoins: 0,
      createdAt: new Date(), updatedAt: new Date(),
    });
    await setDoc(doc(db, "giftCatalog/gift_heart"), {
      id: "gift_heart", name: "Heart", iconEmoji: "❤️", priceCoins: 10,
      animationStyle: "floating_hearts", enabled: true,
      createdAt: new Date(), updatedAt: new Date(),
    });
    await setDoc(doc(db, "liveBroadcasts/live_gift_room"), {
      id: "live_gift_room", roomId: "room_live_gift",
      artistId: "live_gift_recipient", artistName: "Gift Recipient",
      title: "Gift Session", category: "Music", status: "live",
      visibility: "public", viewerCount: 2, peakViewerCount: 2,
      totalGiftsCoins: 0, platformCommissionCoins: 0, creatorEarnedCoins: 0,
      giftsCount: 0, totalLikes: 0, startedAtMs: 1700000000000,
      lastHeartbeatMs: 1700000000000, createdAt: new Date(), updatedAt: new Date(),
    });
  });

  const senderDb = testEnv.authenticatedContext("live_gift_sender", {
    email: "sender@example.com", email_verified: true,
    firebase: { sign_in_provider: "password" },
  }).firestore();

  const batch = writeBatch(senderDb);
  const txId = "tx_gift_live_1";
  const giftEventId = "gift_live_1";
  batch.update(doc(senderDb, "users/live_gift_sender"), {
    kmCoins: 490, lastWalletTxId: txId, updatedAt: serverTimestamp(),
  });
  batch.update(doc(senderDb, "users/live_gift_recipient"), {
    totalGiftCoinsReceived: 10, totalGiftsReceivedCount: 1,
    creatorGiftEarningsCoins: 8, lastGiftTxId: txId, updatedAt: serverTimestamp(),
  });
  batch.update(doc(senderDb, "liveBroadcasts/live_gift_room"), {
    totalGiftsCoins: 10, giftsCount: 1, creatorEarnedCoins: 8,
    platformCommissionCoins: 2, lastGiftAtMs: 1700000000001,
    lastGiftTransactionId: txId, updatedAt: serverTimestamp(),
  });
  batch.set(doc(senderDb, "transactions", txId), {
    id: txId, userId: "live_gift_sender", userName: "Gift Sender",
    type: "tip", amountCoins: 10, amountNaira: 0.1,
    status: "pending_live_settlement", reference: "GIFT-gift_heart-live_gift_room",
    recipientId: "live_gift_recipient", giftId: "gift_heart",
    giftName: "Heart", giftEventId, broadcastId: "live_gift_room",
    commissionCoins: 2, netRecipientCoins: 8,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  batch.set(doc(senderDb, "liveBroadcasts/live_gift_room/comments", giftEventId), {
    id: giftEventId, broadcastId: "live_gift_room",
    senderId: "live_gift_sender", senderName: "Gift Sender", senderRole: "listener",
    kind: "gift", body: "Sent a Heart", giftId: "gift_heart",
    giftName: "Heart", giftEmoji: "❤️", giftCoins: 10,
    recipientNetCoins: 8, transactionId: txId,
    recipientUid: "live_gift_recipient", recipientName: "Gift Recipient",
    createdAtMs: 1700000000001, createdAt: serverTimestamp(),
  });
  batch.set(doc(senderDb, "liveBroadcasts/live_gift_room/earnings/live_gift_recipient"), {
    id: "live_gift_recipient", broadcastId: "live_gift_room",
    recipientUid: "live_gift_recipient", recipientName: "Gift Recipient",
    earnedCoins: 8, giftCount: 1, settled: false,
    lastGiftId: giftEventId, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  await assertSucceeds(batch.commit());

  const senderAfter = await getDoc(doc(senderDb, "users/live_gift_sender"));
  const recipientAfter = await getDoc(doc(senderDb, "users/live_gift_recipient"));
  assert.equal(senderAfter.data().kmCoins, 490);
  assert.equal(recipientAfter.data().totalGiftCoinsReceived, 10);

  await assertFails(setDoc(doc(senderDb, "liveBroadcasts/live_gift_room/comments/fake_gift"), {
    id: "fake_gift", broadcastId: "live_gift_room",
    senderId: "live_gift_sender", senderName: "Gift Sender", senderRole: "listener",
    kind: "gift", body: "Fake gift", giftId: "gift_heart",
    giftName: "Heart", giftEmoji: "❤️", giftCoins: 10,
    recipientNetCoins: 8, recipientUid: "live_gift_recipient",
    recipientName: "Gift Recipient", createdAtMs: 1700000000002,
    createdAt: serverTimestamp(),
  }));
});

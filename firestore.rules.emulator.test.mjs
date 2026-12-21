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
  increment,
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


test("active phone-auth audience can raise one hand for every category offered in LIVE Battle", async () => {
  const categories = ["Freestyle", "Vocal", "Duel", "Beat Battle", "Acoustic Cover", "Lyrics Clash"];
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/live_voter_phone"), {
      uid: "live_voter_phone",
      role: "listener",
      status: "active",
    });
    await setDoc(doc(db, "users/live_host_phone"), {
      uid: "live_host_phone",
      role: "artist",
      status: "active",
    });
    for (let index = 0; index < categories.length; index += 1) {
      const broadcastId = `live_battle_vote_${index}`;
      const challengeId = `challenge_vote_${index}`;
      await setDoc(doc(db, `liveBroadcasts/${broadcastId}`), {
        id: broadcastId,
        artistId: "live_host_phone",
        status: "live",
        visibility: "public",
        blockedUserIds: [],
      });
      await setDoc(doc(db, `liveBroadcasts/${broadcastId}/challenges/${challengeId}`), {
        id: challengeId,
        broadcastId,
        creatorId: "live_host_phone",
        creatorName: "Host",
        title: "Test Battle",
        category: categories[index],
        status: "active",
        giftId: "gift_test",
        giftName: "Test Gift",
        giftEmoji: "🎁",
        prizeCoins: 10,
        contestantUids: ["contestant_a", "contestant_b"],
        contestantNames: ["Contestant A", "Contestant B"],
        contestantVotes: { contestant_a: 0, contestant_b: 0 },
        contestantLikes: {},
        voterSelections: {},
        createdAtMs: Date.now(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }
  });

  const viewerDb = testEnv.authenticatedContext("live_voter_phone", {
    firebase: { sign_in_provider: "phone" },
  }).firestore();

  for (let index = 0; index < categories.length; index += 1) {
    const challengeRef = doc(
      viewerDb,
      `liveBroadcasts/live_battle_vote_${index}/challenges/challenge_vote_${index}`
    );
    await assertSucceeds(updateDoc(challengeRef, {
      contestantVotes: { contestant_a: 1, contestant_b: 0 },
      voterSelections: { live_voter_phone: "contestant_a" },
      updatedAt: serverTimestamp(),
    }));
    await assertFails(updateDoc(challengeRef, {
      contestantVotes: { contestant_a: 2, contestant_b: 0 },
      voterSelections: { live_voter_phone: "contestant_a" },
      updatedAt: serverTimestamp(),
    }));
  }
});

test("active phone-auth viewers can atomically increment one Live Battle hand without a transaction", async () => {
  const broadcastId = "live_battle_atomic";
  const challengeId = "challenge_battle_atomic";
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/live_voter_atomic"), {
      uid: "live_voter_atomic",
      role: "listener",
      status: "active",
    });
    await setDoc(doc(db, "users/live_host_atomic"), {
      uid: "live_host_atomic",
      role: "artist",
      status: "active",
    });
    await setDoc(doc(db, `liveBroadcasts/${broadcastId}`), {
      id: broadcastId,
      artistId: "live_host_atomic",
      status: "live",
      visibility: "public",
      blockedUserIds: [],
    });
    await setDoc(doc(db, `liveBroadcasts/${broadcastId}/challenges/${challengeId}`), {
      id: challengeId,
      broadcastId,
      creatorId: "live_host_atomic",
      creatorName: "Host",
      title: "Atomic Battle",
      category: "Freestyle",
      status: "active",
      giftId: "gift_test",
      giftName: "Test Gift",
      giftEmoji: "🎁",
      prizeCoins: 10,
      contestantUids: ["contestant_a", "contestant_b"],
      contestantNames: ["Contestant A", "Contestant B"],
      contestantVotes: { contestant_a: 0, contestant_b: 0 },
      contestantLikes: {},
      voterSelections: {},
      createdAtMs: Date.now(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });

  const viewerDb = testEnv.authenticatedContext("live_voter_atomic", {
    firebase: { sign_in_provider: "phone" },
  }).firestore();
  const challengeRef = doc(viewerDb, `liveBroadcasts/${broadcastId}/challenges/${challengeId}`);
  const voteRef = doc(viewerDb, `liveBroadcasts/${broadcastId}/challenges/${challengeId}/votes/live_voter_atomic`);

  const firstVote = writeBatch(viewerDb);
  firstVote.update(challengeRef, {
    "contestantVotes.contestant_a": increment(1),
    updatedAt: serverTimestamp(),
  });
  firstVote.set(voteRef, {
    id: "live_voter_atomic",
    broadcastId,
    challengeId,
    voterUid: "live_voter_atomic",
    contestantUid: "contestant_a",
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await assertSucceeds(firstVote.commit());

  const duplicateVote = writeBatch(viewerDb);
  duplicateVote.update(challengeRef, {
    "contestantVotes.contestant_a": increment(1),
    updatedAt: serverTimestamp(),
  });
  duplicateVote.set(voteRef, {
    id: "live_voter_atomic",
    broadcastId,
    challengeId,
    voterUid: "live_voter_atomic",
    contestantUid: "contestant_a",
    createdAtMs: Date.now(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await assertFails(duplicateVote.commit());

  const unpairedIncrement = writeBatch(viewerDb);
  unpairedIncrement.update(challengeRef, {
    "contestantVotes.contestant_a": increment(1),
    updatedAt: serverTimestamp(),
  });
  await assertFails(unpairedIncrement.commit());
});

test("active phone-auth host can spin live music on their own room without gaining broader room-write access", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/live_deck_host"), {
      uid: "live_deck_host",
      role: "artist",
      status: "active",
    });
    await setDoc(doc(db, "users/live_deck_viewer"), {
      uid: "live_deck_viewer",
      role: "listener",
      status: "active",
    });
    // A legacy live room with only its stable identity fields must still support
    // the narrowly scoped Music Deck update.
    await setDoc(doc(db, "liveBroadcasts/live_deck_legacy"), {
      id: "live_deck_legacy",
      artistId: "live_deck_host",
      status: "live",
      visibility: "public",
    });
  });

  const hostDb = testEnv.authenticatedContext("live_deck_host", {
    firebase: { sign_in_provider: "phone" },
  }).firestore();
  const roomRef = doc(hostDb, "liveBroadcasts/live_deck_legacy");
  await assertSucceeds(updateDoc(roomRef, {
    nowPlayingTrackId: "track_test",
    nowPlayingTrackTitle: "Test Track",
    nowPlayingArtistName: "Test Artist",
    nowPlayingCoverUrl: "",
    nowPlayingStartedAtMs: Date.now(),
    nowPlayingPositionMs: 0,
    nowPlayingPaused: false,
    updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(roomRef, {
    title: "Unauthorized title change",
    updatedAt: serverTimestamp(),
  }));

  const viewerDb = testEnv.authenticatedContext("live_deck_viewer", {
    firebase: { sign_in_provider: "phone" },
  }).firestore();
  await assertFails(updateDoc(doc(viewerDb, "liveBroadcasts/live_deck_legacy"), {
    nowPlayingPaused: true,
    updatedAt: serverTimestamp(),
  }));
});

test("live likes update the broadcast total and persist an account-keyed tap record for active phone-auth viewers", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/live_liker_phone"), {
      uid: "live_liker_phone",
      role: "listener",
      status: "active",
    });
    await setDoc(doc(db, "liveBroadcasts/live_likes_phone"), {
      id: "live_likes_phone",
      artistId: "live_likes_host",
      status: "live",
      visibility: "public",
      totalLikes: 0,
      blockedUserIds: [],
    });
  });

  const viewerDb = testEnv.authenticatedContext("live_liker_phone", {
    firebase: { sign_in_provider: "phone" },
  }).firestore();
  await assertSucceeds(updateDoc(doc(viewerDb, "liveBroadcasts/live_likes_phone"), {
    totalLikes: 3,
    updatedAt: serverTimestamp(),
  }));
  const tapRef = doc(viewerDb, "liveBroadcasts/live_likes_phone/tapEvents/live_liker_phone");
  await assertSucceeds(setDoc(tapRef, {
    uid: "live_liker_phone",
    broadcastId: "live_likes_phone",
    displayName: "Live Liker",
    createdAtMs: Date.now(),
    tapCount: 3,
    updatedAt: serverTimestamp(),
  }, { merge: true }));
  await assertSucceeds(updateDoc(tapRef, {
    createdAtMs: Date.now(),
    tapCount: 4,
    updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(tapRef, {
    createdAtMs: Date.now(),
    tapCount: 1000,
    updatedAt: serverTimestamp(),
  }));
});

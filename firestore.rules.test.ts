/**
 * Security TDD Specification Runner for Kamweflex.com Firestore Rules
 * Verifies all 12 "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 */

export interface DirtyPayloadTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyPayloadTestCase[] = [
  {
    id: 1,
    name: 'Self-Privilege Escalation on Registration',
    operation: 'create',
    path: '/users/attacker_1',
    auth: { uid: 'attacker_1', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'attacker_1',
      displayName: 'Attacker',
      role: 'admin',
      status: 'active',
      artistVerified: true,
      kmCoins: 999999,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Spoofed Unverified Super Admin Email',
    operation: 'update',
    path: '/settings/global-settings',
    auth: { uid: 'spoof_1', email: 'davidfarauwa1@gmail.com', email_verified: false },
    payload: { kind: 'theme', payload: {}, updatedBy: 'spoof_1' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Profile Update',
    operation: 'update',
    path: '/users/artist_1',
    auth: { uid: 'artist_1', email: 'artist1@example.com', email_verified: true },
    payload: { displayName: 'New Name', ghostAdminFlag: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-Artist Financial Snooping',
    operation: 'get',
    path: '/transactions/tx_belonging_to_artist_1',
    auth: { uid: 'artist_2', email: 'artist2@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'PII Theft on Private Subcollection',
    operation: 'get',
    path: '/users/artist_1/private/info',
    auth: { uid: 'artist_2', email: 'artist2@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Self-Play KM Coin Minting on Audio or Video Track',
    operation: 'update',
    path: '/tracks/track_1',
    auth: { uid: 'artist_1', email: 'artist1@example.com', email_verified: true },
    payload: { kmCoinsEarned: 50000, streams: 50000, mediaType: 'video' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Terminal Transaction State Re-Opening',
    operation: 'update',
    path: '/transactions/tx_completed_1',
    auth: { uid: 'artist_1', email: 'artist1@example.com', email_verified: true },
    payload: { status: 'pending' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'ID Poisoning with Special Characters',
    operation: 'create',
    path: '/tracks/bad$id!with spaces',
    auth: { uid: 'artist_1', email: 'artist1@example.com', email_verified: true },
    payload: { title: 'Test' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Denial-of-Wallet Oversized Bio String',
    operation: 'update',
    path: '/users/artist_1',
    auth: { uid: 'artist_1', email: 'artist1@example.com', email_verified: true },
    payload: { bio: 'x'.repeat(5000) },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Forged Sender Identity in Direct Messaging',
    operation: 'create',
    path: '/messages/msg_1',
    auth: { uid: 'artist_1', email: 'artist1@example.com', email_verified: true },
    payload: { senderId: 'admin_uid', artistId: 'artist_1', body: 'Spoofed approval' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unauthorized Coin Economy & Naira Conversion Override',
    operation: 'create',
    path: '/settings/coin-economy',
    auth: { uid: 'artist_1', email: 'artist1@example.com', email_verified: true },
    payload: { kind: 'coin_economy', payload: { nairaPerCoin: 0.01 }, updatedBy: 'artist_1' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Audit Log Deletion Attempt',
    operation: 'delete',
    path: '/auditLogs/log_1',
    auth: { uid: 'admin_1', email: 'davidfarauwa1@gmail.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Artist Cannot Forge Paystack Transfer Confirmation',
    operation: 'update',
    path: '/transactions/tx_withdrawal_pending_1',
    auth: { uid: 'artist_1', email: 'artist1@example.com', email_verified: true },
    payload: {
      payoutTransferStatus: 'success',
      payoutTransferReference: 'TRF_FORGED_123',
      payoutTransferMessage: 'Forged transfer confirmation',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];

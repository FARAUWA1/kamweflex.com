import assert from 'node:assert/strict';
import test from 'node:test';
import type { LiveBroadcastSession, LiveBroadcastViewer } from '../types.js';
import {
  filterActiveLiveBroadcasts,
  isLiveBroadcastSessionActive,
  mergeDeduplicatedBroadcastViewers,
  LIVE_BROADCAST_HEARTBEAT_STALE_MS,
} from './liveBroadcastFilter.js';

const NOW = 1_800_000_000_000;

function session(overrides: Partial<LiveBroadcastSession> = {}): LiveBroadcastSession {
  return {
    id: 'live-1',
    roomId: 'global',
    artistId: 'artist-1',
    artistName: 'Test Artist',
    broadcasterClientId: 'client-1',
    title: 'Test live',
    status: 'live',
    viewerCount: 3,
    startedAtMs: NOW - 60_000,
    lastHeartbeatMs: NOW - 5_000,
    ...overrides,
  };
}

function viewer(overrides: Partial<LiveBroadcastViewer> = {}): LiveBroadcastViewer {
  return {
    uid: 'viewer-1',
    broadcastId: 'live-1',
    displayName: 'Viewer One',
    joinedAtMs: NOW - 10_000,
    lastSeenMs: NOW - 1_000,
    ...overrides,
  };
}

test('accepts a live session with a recent heartbeat', () => {
  assert.equal(isLiveBroadcastSessionActive(session(), NOW), true);
});

test('rejects sessions that are ended, stale, or missing a valid identity', () => {
  assert.equal(isLiveBroadcastSessionActive(session({ status: 'ended' }), NOW), false);
  assert.equal(isLiveBroadcastSessionActive(session({ endedAtMs: NOW - 1 }), NOW), false);
  assert.equal(isLiveBroadcastSessionActive(session({ endedReason: 'host_left' }), NOW), false);
  assert.equal(
    isLiveBroadcastSessionActive(session({ lastHeartbeatMs: NOW - LIVE_BROADCAST_HEARTBEAT_STALE_MS - 1 }), NOW),
    false,
  );
  assert.equal(isLiveBroadcastSessionActive(session({ id: '  ' }), NOW), false);
});

test('rejects ended tombstones even if the heartbeat is recent', () => {
  assert.equal(isLiveBroadcastSessionActive(session(), NOW, new Set(['live-1'])), false);
  assert.equal(isLiveBroadcastSessionActive(session(), NOW, new Map([['live-1', NOW]])), false);
});

test('never exposes private sessions in public live discovery', () => {
  const publicRoom = session({ id: 'public-room', visibility: 'public' });
  const privateRoom = session({ id: 'private-room', visibility: 'private' });
  const legacyRoom = session({ id: 'legacy-room' });
  const result = filterActiveLiveBroadcasts([publicRoom, privateRoom, legacyRoom], NOW);
  assert.deepEqual(result.map((item) => item.id), ['public-room', 'legacy-room']);
});

test('filters stale sessions and deduplicates repeated session IDs', () => {
  const active = session();
  const stale = session({ id: 'live-stale', lastHeartbeatMs: NOW - LIVE_BROADCAST_HEARTBEAT_STALE_MS - 1 });
  const result = filterActiveLiveBroadcasts([active, { ...active, viewerCount: 99 }, stale], NOW);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'live-1');
  assert.equal(result[0].viewerCount, 3);
});

test('deduplicates viewers and excludes the host', () => {
  const firestore = [
    viewer(),
    viewer({ uid: 'host-1', displayName: 'Host', broadcastId: 'live-1' }),
    viewer({ uid: 'viewer-2', displayName: 'Viewer Two', joinedAtMs: NOW - 2_000, lastSeenMs: NOW - 500 }),
  ];
  const server = [viewer({ displayName: 'Viewer One (server)', lastSeenMs: NOW })];
  const result = mergeDeduplicatedBroadcastViewers(firestore, server, 'host-1', NOW);
  assert.equal(result.length, 2);
  assert.equal(result.filter((item) => item.uid === 'viewer-1').length, 1);
  assert.equal(result.some((item) => item.uid === 'host-1'), false);
  assert.equal(result.find((item) => item.uid === 'viewer-1')?.displayName, 'Viewer One (server)');
});

test('prunes stale or timestamp-less Firestore viewers but keeps authoritative server viewers', () => {
  const staleViewer = viewer({ uid: 'stale', lastSeenMs: NOW - 120_000, joinedAtMs: NOW - 130_000 });
  const missingTimestampViewer = viewer({ uid: 'missing-time', lastSeenMs: 0, joinedAtMs: 0 });
  const freshServerViewer = viewer({ uid: 'server-fresh', lastSeenMs: NOW - 120_000, joinedAtMs: NOW - 130_000 });
  const result = mergeDeduplicatedBroadcastViewers(
    [staleViewer, missingTimestampViewer],
    [freshServerViewer],
    undefined,
    NOW,
  );
  assert.deepEqual(result.map((item) => item.uid), ['server-fresh']);
});

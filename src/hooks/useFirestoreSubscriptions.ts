import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DocumentData,
  DocumentReference,
  DocumentSnapshot,
  Query,
  QuerySnapshot,
  onSnapshot,
} from 'firebase/firestore';
import {
  ensureAuthReadyForFirestore,
  isTransientTargetCollisionError,
  logFirestoreListenerWarning,
} from '../firebase';
import { OperationType } from '../types';
import {
  computeBackoffWithJitterMs,
  isFirestoreQuotaCooldownActive,
  isQuotaExceededError,
  registerFirestoreListener,
  trackFirestoreRead,
  tripFirestoreQuotaCooldown,
} from '../utils/firestoreDiagnostics';

export interface FirestoreSubscriptionDescriptor<T = DocumentData> {
  /** Deterministic key identifying this logical subscription */
  key: string;
  /** Revision / query-parameter signature; changing this cleanly re-subscribes only this entry */
  signature: string;
  /** Human-readable diagnostics label */
  label?: string;
  /** Firestore path and operation metadata for error reporting */
  operationType: OperationType;
  path: string;
  /** Subscription attaches only when enabled === true */
  enabled: boolean;
  /** Memoized DocumentReference or Query */
  target: DocumentReference<T> | Query<T> | null;
  /** Callback invoked on every snapshot (held in ref to prevent needless re-subscribes) */
  onData: (snap: DocumentSnapshot<T> | QuerySnapshot<T>) => void;
  /** Optional custom error callback (runs after unified quota/offline handling) */
  onError?: (error: Error) => void;
  /** Max retries on transient "Target ID already exists" collision (never retries quota errors) */
  maxCollisionRetries?: number;
}

export interface FirestoreSubscriptionsState {
  activeKeys: string[];
  activeCount: number;
  isSubscribing: boolean;
  errorsByKey: Record<string, string>;
  lastSnapshotAtByKey: Record<string, number>;
  quotaPaused: boolean;
}

interface ManagedSubscriptionEntry {
  key: string;
  signature: string;
  label: string;
  unsubscribe: (() => void) | null;
  releaseDiag: (() => void) | null;
  retryTimer: number | null;
  collisionRetryCount: number;
  onDataRef: { current: (snap: DocumentSnapshot<any> | QuerySnapshot<any>) => void };
  onErrorRef: { current?: (err: Error) => void };
}

function isDocumentRef(
  target: DocumentReference<any> | Query<any>
): target is DocumentReference<any> {
  return (target as DocumentReference<any>).type === 'document';
}

/**
 * Single memoized hook that centrally manages all Firestore `onSnapshot` subscriptions.
 * Guarantees:
 * - Zero duplicate listeners for the same `key`
 * - Zero unnecessary unsubscribe/resubscribe cycles when state callbacks change
 * - Automatic auth readiness & HTTP 429 quota circuit breaking
 * - Clean teardown on unmount or when descriptors become disabled
 */
export function useFirestoreSubscriptions(
  descriptors: FirestoreSubscriptionDescriptor<any>[],
  options?: { paused?: boolean }
): FirestoreSubscriptionsState {
  const paused = Boolean(options?.paused);
  const entriesRef = useRef<Map<string, ManagedSubscriptionEntry>>(new Map());
  const mountedRef = useRef<boolean>(true);
  const attachVersionRef = useRef<number>(0);

  const [state, setState] = useState<FirestoreSubscriptionsState>({
    activeKeys: [],
    activeCount: 0,
    isSubscribing: false,
    errorsByKey: {},
    lastSnapshotAtByKey: {},
    quotaPaused: isFirestoreQuotaCooldownActive(),
  });

  // Always keep latest callbacks in refs without forcing listener teardown
  const descriptorsByKey = useMemo(() => {
    const map = new Map<string, FirestoreSubscriptionDescriptor<any>>();
    for (const desc of descriptors) {
      if (desc && desc.key) {
        map.set(desc.key, desc);
      }
    }
    return map;
  }, [descriptors]);

  descriptorsByKey.forEach((desc, key) => {
    const existing = entriesRef.current.get(key);
    if (existing) {
      existing.onDataRef.current = desc.onData;
      existing.onErrorRef.current = desc.onError;
    }
  });

  // Structural fingerprint of enabled subscriptions (key + signature)
  const activeFingerprint = useMemo(() => {
    if (paused) return 'PAUSED';
    const parts: string[] = [];
    descriptorsByKey.forEach((desc) => {
      if (desc.enabled && desc.target) {
        parts.push(`${desc.key}::${desc.signature}`);
      }
    });
    parts.sort();
    return parts.join('|');
  }, [descriptorsByKey, paused]);

  useEffect(() => {
    mountedRef.current = true;
    const entriesSnapshot = entriesRef.current;
    return () => {
      mountedRef.current = false;
      entriesSnapshot.forEach((entry) => {
        if (entry.retryTimer !== null) {
          window.clearTimeout(entry.retryTimer);
          entry.retryTimer = null;
        }
        entry.unsubscribe?.();
        entry.unsubscribe = null;
        entry.releaseDiag?.();
        entry.releaseDiag = null;
      });
      entriesSnapshot.clear();
    };
  }, []);

  useEffect(() => {
    const currentAttachVersion = ++attachVersionRef.current;
    const entries = entriesRef.current;

    const cleanupEntry = (key: string) => {
      const entry = entries.get(key);
      if (!entry) return;
      if (entry.retryTimer !== null) {
        window.clearTimeout(entry.retryTimer);
        entry.retryTimer = null;
      }
      entry.unsubscribe?.();
      entry.unsubscribe = null;
      entry.releaseDiag?.();
      entry.releaseDiag = null;
      entries.delete(key);
    };

    const syncPublicState = (isSubscribing = false) => {
      if (!mountedRef.current) return;
      const activeKeys = Array.from(entries.keys()).sort();
      setState((prev) => ({
        ...prev,
        activeKeys,
        activeCount: activeKeys.length,
        isSubscribing,
        quotaPaused: isFirestoreQuotaCooldownActive(),
      }));
    };

    if (paused || isFirestoreQuotaCooldownActive()) {
      Array.from(entries.keys()).forEach(cleanupEntry);
      syncPublicState(false);
      return;
    }

    // 1. Unsubscribe entries that are no longer enabled or whose signature changed
    entries.forEach((entry, key) => {
      const nextDesc = descriptorsByKey.get(key);
      if (
        !nextDesc ||
        !nextDesc.enabled ||
        !nextDesc.target ||
        nextDesc.signature !== entry.signature
      ) {
        cleanupEntry(key);
      }
    });

    // 2. Identify new entries to attach
    const toAttach: FirestoreSubscriptionDescriptor<any>[] = [];
    descriptorsByKey.forEach((desc, key) => {
      if (desc.enabled && desc.target && !entries.has(key)) {
        toAttach.push(desc);
      }
    });

    if (toAttach.length === 0) {
      syncPublicState(false);
      return;
    }

    let cancelled = false;
    syncPublicState(true);

    const attachSingleEntry = (desc: FirestoreSubscriptionDescriptor<any>) => {
      if (
        cancelled ||
        !mountedRef.current ||
        attachVersionRef.current !== currentAttachVersion ||
        !desc.enabled ||
        !desc.target ||
        isFirestoreQuotaCooldownActive()
      ) {
        return;
      }

      // Guard against duplicate listener attachment
      if (entries.has(desc.key)) {
        cleanupEntry(desc.key);
      }

      const label = desc.label || desc.key;
      const entry: ManagedSubscriptionEntry = {
        key: desc.key,
        signature: desc.signature,
        label,
        unsubscribe: null,
        releaseDiag: registerFirestoreListener(label),
        retryTimer: null,
        collisionRetryCount: 0,
        onDataRef: { current: desc.onData },
        onErrorRef: { current: desc.onError },
      };
      entries.set(desc.key, entry);

      const subscribeNow = () => {
        if (
          cancelled ||
          !mountedRef.current ||
          entries.get(desc.key) !== entry ||
          !desc.target ||
          isFirestoreQuotaCooldownActive()
        ) {
          return;
        }

        const target = desc.target;
        const onSnap = (snap: DocumentSnapshot<any> | QuerySnapshot<any>) => {
          if (entries.get(desc.key) !== entry) return;
          entry.collisionRetryCount = 0;

          if (!snap.metadata.fromCache) {
            if (isDocumentRef(target)) {
              trackFirestoreRead(label, 1);
            } else {
              const qSnap = snap as QuerySnapshot<any>;
              trackFirestoreRead(label, Math.max(1, qSnap.docChanges().length || qSnap.size));
            }
          }

          setState((prev) => {
            const nextErrors = prev.errorsByKey[desc.key]
              ? Object.fromEntries(
                  Object.entries(prev.errorsByKey).filter(([k]) => k !== desc.key)
                )
              : prev.errorsByKey;
            return {
              ...prev,
              errorsByKey: nextErrors,
              lastSnapshotAtByKey: {
                ...prev.lastSnapshotAtByKey,
                [desc.key]: Date.now(),
              },
              quotaPaused: isFirestoreQuotaCooldownActive(),
            };
          });

          entry.onDataRef.current(snap);
        };

        const onErr = (err: Error) => {
          if (entries.get(desc.key) !== entry) return;
          logFirestoreListenerWarning(err, desc.operationType, desc.path);

          if (isQuotaExceededError(err)) {
            tripFirestoreQuotaCooldown(label, err.message);
            cleanupEntry(desc.key);
            syncPublicState(false);
            entry.onErrorRef.current?.(err);
            return;
          }

          setState((prev) => ({
            ...prev,
            errorsByKey: {
              ...prev.errorsByKey,
              [desc.key]: err.message || 'Listener error',
            },
          }));

          const maxRetries = desc.maxCollisionRetries ?? 2;
          if (
            !cancelled &&
            mountedRef.current &&
            isTransientTargetCollisionError(err) &&
            entry.collisionRetryCount < maxRetries
          ) {
            entry.collisionRetryCount += 1;
            entry.unsubscribe?.();
            entry.unsubscribe = null;
            entry.retryTimer = window.setTimeout(() => {
              if (
                !cancelled &&
                mountedRef.current &&
                entries.get(desc.key) === entry &&
                !isFirestoreQuotaCooldownActive()
              ) {
                subscribeNow();
              }
            }, computeBackoffWithJitterMs(entry.collisionRetryCount, 600, 5000));
            return;
          }

          entry.onErrorRef.current?.(err);
        };

        if (isDocumentRef(target)) {
          entry.unsubscribe = onSnapshot(target, onSnap, onErr);
        } else {
          entry.unsubscribe = onSnapshot(target, onSnap, onErr);
        }
      };

      subscribeNow();
    };

    void ensureAuthReadyForFirestore().then(() => {
      if (
        cancelled ||
        !mountedRef.current ||
        attachVersionRef.current !== currentAttachVersion ||
        isFirestoreQuotaCooldownActive()
      ) {
        syncPublicState(false);
        return;
      }
      for (const desc of toAttach) {
        // Re-check latest descriptor in case it updated during async auth readiness
        const latest = descriptorsByKey.get(desc.key);
        if (latest && latest.enabled && latest.target) {
          attachSingleEntry(latest);
        }
      }
      syncPublicState(false);
    });

    return () => {
      cancelled = true;
    };
    // Intentionally keyed on structural `activeFingerprint` + `paused` so callback reference churn
    // never tears down and re-subscribes active Firestore listeners.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFingerprint, paused]);

  return state;
}

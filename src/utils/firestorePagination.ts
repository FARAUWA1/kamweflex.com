import {
  CollectionReference,
  DocumentData,
  QueryConstraint,
  QueryDocumentSnapshot,
  getDocs,
  limit,
  query,
  startAfter,
} from 'firebase/firestore';
import {
  dedupeInFlight,
  isFirestoreQuotaCooldownActive,
  isQuotaExceededError,
  trackFirestoreRead,
  tripFirestoreQuotaCooldown,
} from './firestoreDiagnostics';

export interface CursorPageOptions<T = DocumentData> {
  colRef: CollectionReference<T>;
  constraints?: QueryConstraint[];
  cursor?: QueryDocumentSnapshot<T> | null;
  pageSize: number;
  label: string;
  dedupeKey?: string;
}

export interface CursorPageResult<T = DocumentData> {
  docs: QueryDocumentSnapshot<T>[];
  nextCursor: QueryDocumentSnapshot<T> | null;
  hasMore: boolean;
  quotaBlocked: boolean;
}

/**
 * Executes a single cursor-paginated Firestore collection query bounded by `limit(pageSize)`
 * and optional `startAfter(cursor)`. Respects quota circuit breakers and deduplicates concurrent calls.
 */
export async function fetchFirestoreCursorPage<T = DocumentData>(
  options: CursorPageOptions<T>
): Promise<CursorPageResult<T>> {
  const { colRef, constraints = [], cursor = null, pageSize, label, dedupeKey } = options;
  const safeLimit = Math.max(1, Math.min(200, Math.floor(pageSize)));

  if (isFirestoreQuotaCooldownActive()) {
    return { docs: [], nextCursor: cursor, hasMore: false, quotaBlocked: true };
  }

  const runFetch = async (): Promise<CursorPageResult<T>> => {
    try {
      const q = cursor
        ? query(colRef, ...constraints, startAfter(cursor), limit(safeLimit))
        : query(colRef, ...constraints, limit(safeLimit));
      const snap = await getDocs(q);
      trackFirestoreRead(label, Math.max(1, snap.size));
      const docs = snap.docs;
      const nextCursor = docs.length > 0 ? docs[docs.length - 1] : cursor;
      return {
        docs,
        nextCursor,
        hasMore: docs.length >= safeLimit,
        quotaBlocked: false,
      };
    } catch (err) {
      if (isQuotaExceededError(err)) {
        tripFirestoreQuotaCooldown(label, String(err));
        return { docs: [], nextCursor: cursor, hasMore: false, quotaBlocked: true };
      }
      throw err;
    }
  };

  if (dedupeKey) {
    return dedupeInFlight(dedupeKey, runFetch);
  }
  return runFetch();
}

export interface BoundedCursorScanOptions<T = DocumentData> {
  colRef: CollectionReference<T>;
  constraints?: QueryConstraint[];
  pageSize?: number;
  maxPages?: number;
  label: string;
}

/**
 * Safely iterates a bounded collection using cursor-based `limit()` + `startAfter(cursor)` pages
 * without performing unbounded `getDocs(collection(...))` bulk reads.
 */
export async function fetchAllWithCursorPagination<T = DocumentData>(
  options: BoundedCursorScanOptions<T>
): Promise<QueryDocumentSnapshot<T>[]> {
  const {
    colRef,
    constraints = [],
    pageSize = 100,
    maxPages = 5,
    label,
  } = options;

  const collected: QueryDocumentSnapshot<T>[] = [];
  let cursor: QueryDocumentSnapshot<T> | null = null;
  let page = 0;

  while (page < maxPages && !isFirestoreQuotaCooldownActive()) {
    const res: CursorPageResult<T> = await fetchFirestoreCursorPage<T>({
      colRef,
      constraints,
      cursor,
      pageSize,
      label: `${label}:page_${page + 1}`,
    });
    if (res.quotaBlocked || res.docs.length === 0) break;
    collected.push(...res.docs);
    cursor = res.nextCursor;
    page += 1;
    if (!res.hasMore) break;
  }

  return collected;
}

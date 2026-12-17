import type { StorageControlConfig } from './storageControlRoutes.js';

export function fromFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('arrayValue' in v) {
    const arr = (v.arrayValue as { values?: unknown[] })?.values;
    return Array.isArray(arr) ? arr.map(fromFirestoreValue) : [];
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as { fields?: Record<string, unknown> })?.fields;
    if (!fields || typeof fields !== 'object') return {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(fv);
    }
    return out;
  }
  return undefined;
}

export function toFirestoreValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { integerValue: '0' };
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v === undefined) continue;
      fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function buildFirestoreFields(
  obj: Record<string, unknown>,
  excludeKeys: string[] = []
): Record<string, Record<string, unknown>> {
  const skip = new Set(excludeKeys);
  const fields: Record<string, Record<string, unknown>> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (skip.has(k) || v === undefined) continue;
    fields[k] = toFirestoreValue(v);
  }
  return fields;
}

export function getFirestoreDocResourceName(
  cfg: StorageControlConfig,
  pathSegments: string[]
): string {
  const dbId = cfg.firestoreDatabaseId || '(default)';
  return `projects/${cfg.projectId}/databases/${dbId}/documents/${pathSegments.join('/')}`;
}

export async function getFirestoreDocRest(
  cfg: StorageControlConfig,
  pathSegments: string[],
  idToken?: string
): Promise<{ exists: boolean; data: Record<string, unknown> | null }> {
  if (!cfg.projectId || pathSegments.length === 0) return { exists: false, data: null };
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const encodedPath = pathSegments.map((s) => encodeURIComponent(s)).join('/');
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/${encodedPath}`;
  const url = idToken
    ? baseUrl
    : cfg.apiKey
    ? `${baseUrl}?key=${encodeURIComponent(cfg.apiKey)}`
    : baseUrl;

  try {
    const resp = await fetch(url, {
      headers: idToken ? { Authorization: `Bearer ${idToken}` } : undefined,
      signal: AbortSignal.timeout(8000),
    });
    if (resp.status === 404) return { exists: false, data: null };
    if (!resp.ok) return { exists: false, data: null };
    const json = (await resp.json()) as { name?: string; fields?: Record<string, unknown> };
    if (!json?.fields) return { exists: false, data: null };
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(json.fields)) {
      out[k] = fromFirestoreValue(fv);
    }
    if (!out.id && json.name) {
      out.id = json.name.split('/').pop() || '';
    }
    return { exists: true, data: out };
  } catch {
    return { exists: false, data: null };
  }
}

export async function listFirestoreCollectionRest(
  cfg: StorageControlConfig,
  collectionName: string,
  idToken?: string,
  pageSize = 150
): Promise<Array<Record<string, unknown>>> {
  if (!cfg.projectId) return [];
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/${encodeURIComponent(
    collectionName
  )}?pageSize=${pageSize}`;
  const url = idToken
    ? base
    : cfg.apiKey
    ? `${base}&key=${encodeURIComponent(cfg.apiKey)}`
    : base;
  try {
    const resp = await fetch(url, {
      headers: idToken ? { Authorization: `Bearer ${idToken}` } : undefined,
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      documents?: Array<{ name?: string; fields?: Record<string, unknown> }>;
    };
    return (json.documents || []).map((d) => {
      const parsed: Record<string, unknown> = {};
      if (d.fields) {
        for (const [k, fv] of Object.entries(d.fields)) {
          parsed[k] = fromFirestoreValue(fv);
        }
      }
      if (!parsed.id && d.name) {
        parsed.id = d.name.split('/').pop() || '';
      }
      return parsed;
    });
  } catch {
    return [];
  }
}

export async function queryFirestoreCollectionRest(
  cfg: StorageControlConfig,
  collectionId: string,
  filters: Array<{ field: string; op?: 'EQUAL' | 'IN'; value: unknown }>,
  idToken?: string,
  limit = 150,
  parentPathSegments: string[] = []
): Promise<Array<Record<string, unknown>>> {
  if (!cfg.projectId) return [];
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const parentPath = parentPathSegments.length
    ? `/${parentPathSegments.map((segment) => encodeURIComponent(segment)).join('/')}`
    : '';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents${parentPath}:runQuery${
    !idToken && cfg.apiKey ? `?key=${encodeURIComponent(cfg.apiKey)}` : ''
  }`;

  const fieldFilters = filters.map((f) => ({
    fieldFilter: {
      field: { fieldPath: f.field },
      op: f.op || 'EQUAL',
      value: toFirestoreValue(f.value),
    },
  }));

  const structuredQuery: Record<string, unknown> = {
    from: [{ collectionId }],
    limit,
  };
  if (fieldFilters.length === 1) {
    structuredQuery.where = fieldFilters[0];
  } else if (fieldFilters.length > 1) {
    structuredQuery.where = {
      compositeFilter: {
        op: 'AND',
        filters: fieldFilters,
      },
    };
  }

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({ structuredQuery }),
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) return [];
    const rows = (await resp.json()) as Array<{
      document?: { name?: string; fields?: Record<string, unknown> };
    }>;
    const out: Array<Record<string, unknown>> = [];
    for (const row of rows) {
      if (!row.document?.fields) continue;
      const parsed: Record<string, unknown> = {};
      for (const [k, fv] of Object.entries(row.document.fields)) {
        parsed[k] = fromFirestoreValue(fv);
      }
      if (!parsed.id && row.document.name) {
        parsed.id = row.document.name.split('/').pop() || '';
      }
      out.push(parsed);
    }
    return out;
  } catch {
    return [];
  }
}

export interface CommitWriteItem {
  pathSegments: string[];
  data: Record<string, unknown>;
  /** Keys set via server request.time transform (e.g. ['createdAt', 'updatedAt']) */
  serverTimestampFields?: string[];
  /** Optional partial update mask; omit when replacing/creating full document */
  updateMaskFields?: string[];
  /** Optional precondition ('exists: false' for create, 'exists: true' for update) */
  existsPrecondition?: boolean;
}

export async function commitFirestoreWritesRest(
  cfg: StorageControlConfig,
  writes: CommitWriteItem[],
  idToken: string
): Promise<{ ok: boolean; error?: string; status?: number }> {
  if (!cfg.projectId || writes.length === 0) {
    return { ok: false, error: 'Nothing to commit.' };
  }
  const dbId = cfg.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    cfg.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents:commit`;

  const restWrites = writes.map((w) => {
    const docName = getFirestoreDocResourceName(cfg, w.pathSegments);
    const tsFields = w.serverTimestampFields || [];
    const fields = buildFirestoreFields(w.data, tsFields);
    const writeObj: Record<string, unknown> = {
      update: {
        name: docName,
        fields,
      },
    };
    if (w.updateMaskFields && w.updateMaskFields.length > 0) {
      writeObj.updateMask = {
        fieldPaths: w.updateMaskFields,
      };
    }
    if (tsFields.length > 0) {
      writeObj.updateTransforms = tsFields.map((fp) => ({
        fieldPath: fp,
        setToServerValue: 'REQUEST_TIME',
      }));
    }
    if (typeof w.existsPrecondition === 'boolean') {
      writeObj.currentDocument = { exists: w.existsPrecondition };
    }
    return writeObj;
  });

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ writes: restWrites }),
      signal: AbortSignal.timeout(12000),
    });
    if (!resp.ok) {
      const errJson = (await resp.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      return {
        ok: false,
        status: resp.status,
        error: errJson?.error?.message || `Firestore commit failed (HTTP ${resp.status}).`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Firestore commit request failed.',
    };
  }
}

import nodeCrypto from 'crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import {
  resolveCallerRole,
  type StorageControlConfig,
  type VerifiedFirebaseUser,
} from './storageControlRoutes.js';
import {
  commitFirestoreWritesRest,
  getFirestoreDocRest,
  listFirestoreCollectionRest,
  queryFirestoreCollectionRest,
  type CommitWriteItem,
} from './firestoreRest.js';
import {
  CURRENT_DISTRIBUTION_AGREEMENT_VERSION,
  OFFICIAL_DISTRIBUTION_ARTIST_SHARE_PCT,
  OFFICIAL_DISTRIBUTION_COMMISSION_PCT,
  type RoyaltyEconomySettings,
  type RoyaltyRecognitionStatus,
} from '../types.js';

export const DEFAULT_ROYALTY_ECONOMY_SETTINGS: RoyaltyEconomySettings = {
  id: 'royaltyEconomy',
  artistSharePercent: OFFICIAL_DISTRIBUTION_ARTIST_SHARE_PCT,
  kamweflexCommissionPercent: OFFICIAL_DISTRIBUTION_COMMISSION_PCT,
  currentAgreementVersion: CURRENT_DISTRIBUTION_AGREEMENT_VERSION,
  minWithdrawalMinorByCurrency: {
    USD: 2000, // $20.00
    NGN: 1000000, // ₦10,000.00
    GBP: 1500, // £15.00
    EUR: 2000, // €20.00
  },
  requireAdminApprovalForPayouts: true,
  requireVerifiedAgreementBeforeDistribution: true,
  requireApprovedTrackBeforeDistribution: true,
  supportedPayoutCurrencies: ['USD', 'NGN', 'GBP', 'EUR'],
};

export interface CalculatedRoyaltySplit {
  grossAmountMinor: number;
  deductionsMinor: number;
  netEligibleMinor: number;
  artistShareMinor: number;
  kamweflexCommissionMinor: number;
}

/**
 * Exact integer minor-unit 80/20 calculation.
 * Ensures artistShareMinor + kamweflexCommissionMinor === netEligibleMinor with zero floating-point drift.
 */
export function calculateOfficial8020SplitMinor(
  grossAmountMinor: number,
  deductionsMinor = 0
): CalculatedRoyaltySplit {
  const safeGross = Math.max(0, Math.round(Number(grossAmountMinor) || 0));
  const safeDed = Math.max(0, Math.min(safeGross, Math.round(Number(deductionsMinor) || 0)));
  const net = Math.max(0, safeGross - safeDed);
  const commission = Math.floor((net * OFFICIAL_DISTRIBUTION_COMMISSION_PCT) / 100);
  const artistShare = net - commission;
  return {
    grossAmountMinor: safeGross,
    deductionsMinor: safeDed,
    netEligibleMinor: net,
    artistShareMinor: artistShare,
    kamweflexCommissionMinor: commission,
  };
}

export interface ParsedStatementInputRow {
  artistId: string;
  artistName: string;
  trackId: string;
  releaseTitle: string;
  isrc?: string;
  platformId: string;
  platformName: string;
  territory?: string;
  currency: string;
  streams: number;
  grossAmountMinor: number;
  deductionsMinor: number;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function parseStatementCsv(csvText: string, defaultCurrency = 'USD'): ParsedStatementInputRow[] {
  const lines = String(csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const rows: ParsedStatementInputRow[] = [];

  const getCol = (cols: string[], names: string[]): string => {
    for (const n of names) {
      const idx = headers.indexOf(n);
      if (idx >= 0 && cols[idx] !== undefined) return String(cols[idx]).trim();
    }
    return '';
  };

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.every((c) => !c)) continue;
    const currency = (getCol(cols, ['currency', 'curr']) || defaultCurrency).toUpperCase().slice(0, 6);
    const grossMinorStr = getCol(cols, ['grossamountminor', 'grossminor']);
    const grossMajorStr = getCol(cols, ['gross', 'grossamount', 'revenue', 'amount']);
    const dedMinorStr = getCol(cols, ['deductionsminor', 'feesminor']);
    const dedMajorStr = getCol(cols, ['deductions', 'fees', 'distributorfee']);

    const grossMinor = grossMinorStr
      ? Math.round(Number(grossMinorStr) || 0)
      : Math.round((Number(grossMajorStr) || 0) * 100);
    const dedMinor = dedMinorStr
      ? Math.round(Number(dedMinorStr) || 0)
      : Math.round((Number(dedMajorStr) || 0) * 100);

    const platformRaw = getCol(cols, ['platform', 'platformname', 'dsp', 'store']) || 'Spotify';
    const platformId =
      getCol(cols, ['platformid']) ||
      platformRaw.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') ||
      'other';

    rows.push({
      artistId: getCol(cols, ['artistid', 'uploaderid', 'userid']),
      artistName: getCol(cols, ['artistname', 'artist']) || 'Kamweflex Artist',
      trackId: getCol(cols, ['trackid', 'releaseid']),
      releaseTitle: getCol(cols, ['releasetitle', 'title', 'tracktitle', 'song']) || 'Untitled Release',
      isrc: getCol(cols, ['isrc']) || undefined,
      platformId,
      platformName: platformRaw,
      territory: getCol(cols, ['territory', 'country']) || 'GLOBAL',
      currency: currency || 'USD',
      streams: Math.max(0, Math.round(Number(getCol(cols, ['streams', 'units', 'plays'])) || 0)),
      grossAmountMinor: Math.max(0, grossMinor),
      deductionsMinor: Math.max(0, dedMinor),
    });
  }
  return rows;
}

export function formatMinorCurrency(minor: number, currency = 'USD'): string {
  const cur = (currency || 'USD').toUpperCase();
  const sym =
    cur === 'NGN' ? '₦' : cur === 'GBP' ? '£' : cur === 'EUR' ? '€' : cur === 'USD' ? '$' : `${cur} `;
  const val = (Number(minor || 0) / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sym}${val}`;
}

async function resolveAdminAcl(cfg: StorageControlConfig, idToken: string): Promise<string[]> {
  try {
    const admins = await listFirestoreCollectionRest(cfg, 'admins', idToken, 20);
    return admins
      .map((a) => String(a.uid || a.id || '').trim())
      .filter((u) => /^[a-zA-Z0-9_-]{1,128}$/.test(u))
      .slice(0, 20);
  } catch {
    return [];
  }
}

async function loadRoyaltySettings(
  cfg: StorageControlConfig,
  idToken?: string
): Promise<RoyaltyEconomySettings> {
  const snap = await getFirestoreDocRest(cfg, ['settings', 'royaltyEconomy'], idToken);
  if (!snap.exists || !snap.data) return { ...DEFAULT_ROYALTY_ECONOMY_SETTINGS };
  const raw = snap.data;
  const thresholds =
    raw.minWithdrawalMinorByCurrency && typeof raw.minWithdrawalMinorByCurrency === 'object'
      ? (raw.minWithdrawalMinorByCurrency as Record<string, number>)
      : DEFAULT_ROYALTY_ECONOMY_SETTINGS.minWithdrawalMinorByCurrency;
  return {
    id: 'royaltyEconomy',
    artistSharePercent: OFFICIAL_DISTRIBUTION_ARTIST_SHARE_PCT,
    kamweflexCommissionPercent: OFFICIAL_DISTRIBUTION_COMMISSION_PCT,
    currentAgreementVersion: String(
      raw.currentAgreementVersion || CURRENT_DISTRIBUTION_AGREEMENT_VERSION
    ),
    minWithdrawalMinorByCurrency: {
      ...DEFAULT_ROYALTY_ECONOMY_SETTINGS.minWithdrawalMinorByCurrency,
      ...thresholds,
    },
    requireAdminApprovalForPayouts: raw.requireAdminApprovalForPayouts !== false,
    requireVerifiedAgreementBeforeDistribution:
      raw.requireVerifiedAgreementBeforeDistribution !== false,
    requireApprovedTrackBeforeDistribution:
      raw.requireApprovedTrackBeforeDistribution !== false,
    supportedPayoutCurrencies: Array.isArray(raw.supportedPayoutCurrencies)
      ? (raw.supportedPayoutCurrencies as string[])
      : DEFAULT_ROYALTY_ECONOMY_SETTINGS.supportedPayoutCurrencies,
    updatedByUid: raw.updatedByUid ? String(raw.updatedByUid) : undefined,
    updatedAtIso: raw.updatedAtIso ? String(raw.updatedAtIso) : undefined,
  };
}

export function registerRoyaltyRoutes(
  app: Express,
  cfg: StorageControlConfig,
  requireAuthenticatedUser: (req: Request, res: Response, next: NextFunction) => void,
  broadcast: (type: string, payload: unknown) => void
) {
  // 1. Read Royalty Economy & Threshold Settings
  app.get('/api/royalties/settings', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    const settings = await loadRoyaltySettings(cfg, caller?.rawToken);
    res.json({ ok: true, settings });
  });

  // 2. Admin Update Royalty Thresholds & Policies (80/20 stays officially enforced)
  app.post('/api/royalties/settings', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const role = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);
    if (!role) {
      res.status(403).json({ ok: false, error: 'Administrator permission required.' });
      return;
    }

    const body = (req.body || {}) as {
      minWithdrawalMinorByCurrency?: Record<string, number>;
      requireAdminApprovalForPayouts?: boolean;
      requireVerifiedAgreementBeforeDistribution?: boolean;
      requireApprovedTrackBeforeDistribution?: boolean;
      supportedPayoutCurrencies?: string[];
    };

    const current = await loadRoyaltySettings(cfg, caller.rawToken);
    const nextThresholds: Record<string, number> = { ...current.minWithdrawalMinorByCurrency };
    if (body.minWithdrawalMinorByCurrency && typeof body.minWithdrawalMinorByCurrency === 'object') {
      for (const [cur, val] of Object.entries(body.minWithdrawalMinorByCurrency)) {
        const cleanCur = cur.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
        const safeMinor = Math.max(100, Math.min(100_000_000, Math.round(Number(val) || 0)));
        if (cleanCur) nextThresholds[cleanCur] = safeMinor;
      }
    }

    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const adminAclUids = await resolveAdminAcl(cfg, caller.rawToken);
    const updated: Record<string, unknown> = {
      id: 'royaltyEconomy',
      artistSharePercent: OFFICIAL_DISTRIBUTION_ARTIST_SHARE_PCT,
      kamweflexCommissionPercent: OFFICIAL_DISTRIBUTION_COMMISSION_PCT,
      currentAgreementVersion: CURRENT_DISTRIBUTION_AGREEMENT_VERSION,
      minWithdrawalMinorByCurrency: nextThresholds,
      requireAdminApprovalForPayouts:
        typeof body.requireAdminApprovalForPayouts === 'boolean'
          ? body.requireAdminApprovalForPayouts
          : current.requireAdminApprovalForPayouts,
      requireVerifiedAgreementBeforeDistribution:
        typeof body.requireVerifiedAgreementBeforeDistribution === 'boolean'
          ? body.requireVerifiedAgreementBeforeDistribution
          : current.requireVerifiedAgreementBeforeDistribution,
      requireApprovedTrackBeforeDistribution:
        typeof body.requireApprovedTrackBeforeDistribution === 'boolean'
          ? body.requireApprovedTrackBeforeDistribution
          : current.requireApprovedTrackBeforeDistribution,
      supportedPayoutCurrencies: Array.isArray(body.supportedPayoutCurrencies)
        ? body.supportedPayoutCurrencies
            .map((c) => String(c).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6))
            .filter(Boolean)
            .slice(0, 12)
        : current.supportedPayoutCurrencies,
      updatedByUid: caller.uid,
      updatedAtIso: nowIso,
      adminAclUids,
    };

    const existingSnap = await getFirestoreDocRest(cfg, ['settings', 'royaltyEconomy'], caller.rawToken);
    const auditId = `raud_cfg_${nowMs}`;

    const commitRes = await commitFirestoreWritesRest(
      cfg,
      [
        {
          pathSegments: ['settings', 'royaltyEconomy'],
          data: updated,
          serverTimestampFields: existingSnap.exists ? ['updatedAt'] : ['createdAt', 'updatedAt'],
        },
        {
          pathSegments: ['distributionAuditLogs', auditId],
          data: {
            id: auditId,
            category: 'config',
            actorUid: caller.uid,
            actorName: caller.email || 'Admin',
            targetId: 'royaltyEconomy',
            summary: `Updated royalty withdrawal thresholds: ${Object.entries(nextThresholds)
              .map(([c, v]) => `${c}=${formatMinorCurrency(v, c)}`)
              .join(', ')}`,
            severity: 'info',
            createdAtIso: nowIso,
            createdAtMs: nowMs,
            adminAclUids,
          },
          serverTimestampFields: ['createdAt'],
        },
      ],
      caller.rawToken
    );

    if (!commitRes.ok) {
      res.status(commitRes.status || 500).json({ ok: false, error: commitRes.error });
      return;
    }

    res.json({ ok: true, settings: updated });
  });

  // Helper to resolve track & artist match during statement preview / commit
  async function enrichStatementRows(
    inputRows: ParsedStatementInputRow[],
    idToken: string,
    statementCurrency: string
  ) {
    const [tracks, releases] = await Promise.all([
      listFirestoreCollectionRest(cfg, 'tracks', idToken, 200),
      listFirestoreCollectionRest(cfg, 'distributionReleases', idToken, 200),
    ]);
    const trackById = new Map<string, Record<string, unknown>>();
    for (const t of tracks) {
      if (t.id) trackById.set(String(t.id), t);
    }
    const relByIsrc = new Map<string, Record<string, unknown>>();
    for (const r of releases) {
      const cleanIsrc = String(r.isrc || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (cleanIsrc && cleanIsrc !== 'PENDINGASSIGNMENT') relByIsrc.set(cleanIsrc, r);
    }

    return inputRows.map((row) => {
      let resolvedTrack = row.trackId ? trackById.get(row.trackId) : undefined;
      if (!resolvedTrack && row.isrc) {
        const cleanIsrc = row.isrc.toUpperCase().replace(/[^A-Z0-9]/g, '');
        const rel = relByIsrc.get(cleanIsrc);
        if (rel?.trackId) resolvedTrack = trackById.get(String(rel.trackId));
      }
      const artistId =
        row.artistId ||
        String(resolvedTrack?.uploaderId || '').trim() ||
        'unassigned_artist';
      const artistName =
        (resolvedTrack?.artistName ? String(resolvedTrack.artistName) : row.artistName) ||
        'Kamweflex Artist';
      const trackId = row.trackId || String(resolvedTrack?.id || 'unmapped_track');
      const releaseTitle =
        (resolvedTrack?.title ? String(resolvedTrack.title) : row.releaseTitle) ||
        'Untitled Release';
      const split = calculateOfficial8020SplitMinor(row.grossAmountMinor, row.deductionsMinor);
      const currency = (row.currency || statementCurrency || 'USD').toUpperCase().slice(0, 6);

      return {
        ...row,
        artistId,
        artistName,
        trackId,
        releaseTitle,
        currency,
        ...split,
      };
    });
  }

  // 3. Admin Preview Royalty Statement Import (CSV or JSON)
  app.post('/api/royalties/statements/preview', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const role = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);
    if (!role) {
      res.status(403).json({ ok: false, error: 'Administrator permission required.' });
      return;
    }

    const body = (req.body || {}) as {
      csvText?: string;
      rows?: ParsedStatementInputRow[];
      currency?: string;
    };
    const defaultCurrency = String(body.currency || 'USD').toUpperCase().slice(0, 6);
    const parsedRows = body.csvText
      ? parseStatementCsv(body.csvText, defaultCurrency)
      : Array.isArray(body.rows)
      ? body.rows
      : [];

    if (parsedRows.length === 0) {
      res.status(400).json({ ok: false, error: 'No valid royalty statement lines found.' });
      return;
    }

    const enriched = await enrichStatementRows(parsedRows, caller.rawToken, defaultCurrency);
    const summary = enriched.reduce(
      (acc, r) => {
        acc.totalStreams += r.streams;
        acc.grossAmountMinor += r.grossAmountMinor;
        acc.deductionsMinor += r.deductionsMinor;
        acc.netEligibleMinor += r.netEligibleMinor;
        acc.artistShareMinor += r.artistShareMinor;
        acc.kamweflexCommissionMinor += r.kamweflexCommissionMinor;
        return acc;
      },
      {
        lineCount: enriched.length,
        totalStreams: 0,
        grossAmountMinor: 0,
        deductionsMinor: 0,
        netEligibleMinor: 0,
        artistShareMinor: 0,
        kamweflexCommissionMinor: 0,
      }
    );

    res.json({ ok: true, summary, lines: enriched });
  });

  // 4. Admin Commit Royalty Statement Import (Idempotent, Separates Estimated/Reported vs Confirmed)
  app.post('/api/royalties/statements/commit', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const role = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);
    if (!role) {
      res.status(403).json({ ok: false, error: 'Administrator permission required.' });
      return;
    }

    const body = (req.body || {}) as {
      distributorAccountId?: string;
      distributorName?: string;
      statementPeriod?: string;
      currency?: string;
      sourceFormat?: 'csv' | 'json' | 'manual';
      recognitionStatus?: RoyaltyRecognitionStatus;
      externalBatchRef?: string;
      paymentConfirmedRef?: string;
      providerFeeMinor?: number;
      taxWithholdingMinor?: number;
      notes?: string;
      csvText?: string;
      rows?: ParsedStatementInputRow[];
      idempotencyKey?: string;
    };

    const statementPeriod = String(body.statementPeriod || '').trim().slice(0, 40);
    const distributorName = String(body.distributorName || 'Connected Distributor').trim().slice(0, 120);
    const currency = String(body.currency || 'USD').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6) || 'USD';
    const initialStatus: RoyaltyRecognitionStatus =
      body.recognitionStatus === 'estimated' ||
      body.recognitionStatus === 'reported' ||
      body.recognitionStatus === 'confirmed'
        ? body.recognitionStatus
        : 'reported';

    if (!statementPeriod) {
      res.status(400).json({ ok: false, error: 'Statement period (e.g. 2026-09 or 2026-Q3) is required.' });
      return;
    }

    const rawRows = body.csvText
      ? parseStatementCsv(body.csvText, currency)
      : Array.isArray(body.rows)
      ? body.rows
      : [];
    if (rawRows.length === 0) {
      res.status(400).json({ ok: false, error: 'Statement contains no valid royalty lines.' });
      return;
    }

    const batchSeed =
      body.idempotencyKey ||
      `${distributorName}:${statementPeriod}:${currency}:${body.externalBatchRef || ''}:${rawRows.length}:${JSON.stringify(rawRows.slice(0, 3))}`;
    const statementId = `stmt_${nodeCrypto
      .createHash('sha256')
      .update(batchSeed)
      .digest('hex')
      .slice(0, 20)}`;

    // Duplicate statement import prevention
    const dupCheck = await getFirestoreDocRest(
      cfg,
      ['royaltyStatements', statementId],
      caller.rawToken
    );
    if (dupCheck.exists) {
      res.status(409).json({
        ok: false,
        code: 'DUPLICATE_STATEMENT',
        error: `This royalty statement (${statementId}) has already been imported. Duplicate statement credit blocked.`,
        existingStatement: dupCheck.data,
      });
      return;
    }

    const enriched = await enrichStatementRows(rawRows, caller.rawToken, currency);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const adminAclUids = await resolveAdminAcl(cfg, caller.rawToken);

    let totalGross = 0;
    let totalDistributorFees = 0;
    let totalNet = 0;
    let totalArtistShare = 0;
    let totalCommission = 0;

    // Group per artist+currency for atomic balance updates
    const balanceDeltaByArtist = new Map<
      string,
      {
        artistId: string;
        artistName: string;
        currency: string;
        grossMinor: number;
        artistShareMinor: number;
        commissionMinor: number;
      }
    >();

    const writes: CommitWriteItem[] = [];

    enriched.forEach((line, idx) => {
      totalGross += line.grossAmountMinor;
      totalDistributorFees += line.deductionsMinor;
      totalNet += line.netEligibleMinor;
      totalArtistShare += line.artistShareMinor;
      totalCommission += line.kamweflexCommissionMinor;

      const lineHash = nodeCrypto
        .createHash('sha256')
        .update(
          `${statementId}:${line.artistId}:${line.trackId}:${line.platformId}:${line.territory || 'GLOBAL'}:${line.currency}:${idx}`
        )
        .digest('hex')
        .slice(0, 24);
      const lineId = `sline_${lineHash}`;

      writes.push({
        pathSegments: ['royaltyStatementLines', lineId],
        data: {
          id: lineId,
          statementId,
          artistId: line.artistId,
          artistName: line.artistName.slice(0, 120),
          trackId: line.trackId,
          releaseTitle: line.releaseTitle.slice(0, 180),
          ...(line.isrc ? { isrc: line.isrc.slice(0, 40) } : {}),
          platformId: line.platformId.slice(0, 50),
          platformName: line.platformName.slice(0, 80),
          territory: (line.territory || 'GLOBAL').slice(0, 40),
          currency: line.currency,
          streams: line.streams,
          grossAmountMinor: line.grossAmountMinor,
          deductionsMinor: line.deductionsMinor,
          netEligibleMinor: line.netEligibleMinor,
          artistShareMinor: line.artistShareMinor,
          kamweflexCommissionMinor: line.kamweflexCommissionMinor,
          recognitionStatus: initialStatus,
          lineHash,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt', 'updatedAt'],
      });

      const key = `${line.artistId}_${line.currency}`;
      const prevAgg = balanceDeltaByArtist.get(key) || {
        artistId: line.artistId,
        artistName: line.artistName,
        currency: line.currency,
        grossMinor: 0,
        artistShareMinor: 0,
        commissionMinor: 0,
      };
      prevAgg.grossMinor += line.grossAmountMinor;
      prevAgg.artistShareMinor += line.artistShareMinor;
      prevAgg.commissionMinor += line.kamweflexCommissionMinor;
      balanceDeltaByArtist.set(key, prevAgg);
    });

    const providerFeeMinor = Math.max(0, Math.round(Number(body.providerFeeMinor) || 0));
    const taxWithholdingMinor = Math.max(0, Math.round(Number(body.taxWithholdingMinor) || 0));

    const statementDoc: Record<string, unknown> = {
      id: statementId,
      ...(body.distributorAccountId ? { distributorAccountId: body.distributorAccountId } : {}),
      distributorName,
      statementPeriod,
      currency,
      sourceFormat: body.sourceFormat || (body.csvText ? 'csv' : 'json'),
      grossAmountMinor: totalGross,
      distributorFeeMinor: totalDistributorFees,
      providerFeeMinor,
      taxWithholdingMinor,
      netEligibleMinor: totalNet,
      artistShareMinor: totalArtistShare,
      kamweflexCommissionMinor: totalCommission,
      lineCount: enriched.length,
      status: initialStatus,
      ...(body.externalBatchRef ? { externalBatchRef: String(body.externalBatchRef).slice(0, 120) } : {}),
      ...(body.paymentConfirmedRef ? { paymentConfirmedRef: String(body.paymentConfirmedRef).slice(0, 120) } : {}),
      importedByUid: caller.uid,
      importedByName: caller.email || 'Admin',
      idempotencyKey: batchSeed.slice(0, 120),
      ...(body.notes ? { notes: String(body.notes).slice(0, 400) } : {}),
      adminAclUids,
    };

    writes.unshift({
      pathSegments: ['royaltyStatements', statementId],
      data: statementDoc,
      serverTimestampFields: ['createdAt', 'updatedAt'],
      existsPrecondition: false,
    });

    // Update each artist's separate external royalty balance (NOT KM Coins!)
    for (const [balId, agg] of balanceDeltaByArtist.entries()) {
      const existingBal = await getFirestoreDocRest(
        cfg,
        ['royaltyBalances', balId],
        caller.rawToken
      );
      const cur = existingBal.data || {};
      const nextBal: Record<string, unknown> = {
        id: balId,
        artistId: agg.artistId,
        artistName: agg.artistName.slice(0, 120),
        currency: agg.currency,
        estimatedMinor:
          Number(cur.estimatedMinor || 0) +
          (initialStatus === 'estimated' ? agg.artistShareMinor : 0),
        reportedMinor:
          Number(cur.reportedMinor || 0) +
          (initialStatus === 'reported' ? agg.artistShareMinor : 0),
        confirmedMinor:
          Number(cur.confirmedMinor || 0) +
          (initialStatus === 'confirmed' ? agg.artistShareMinor : 0),
        availableMinor: Number(cur.availableMinor || 0), // Released only upon Reconciliation!
        reservedMinor: Number(cur.reservedMinor || 0),
        paidOutMinor: Number(cur.paidOutMinor || 0),
        totalGrossReportedMinor: Number(cur.totalGrossReportedMinor || 0) + agg.grossMinor,
        totalArtistEntitlementMinor: Number(cur.totalArtistEntitlementMinor || 0),
        totalKamweflexCommissionMinor: Number(cur.totalKamweflexCommissionMinor || 0),
        lastStatementId: statementId,
        ...(cur.lastPayoutId ? { lastPayoutId: String(cur.lastPayoutId) } : {}),
        updatedAtIso: nowIso,
        adminAclUids,
      };
      writes.push({
        pathSegments: ['royaltyBalances', balId],
        data: nextBal,
        serverTimestampFields: existingBal.exists ? ['updatedAt'] : ['createdAt', 'updatedAt'],
      });

      const txId = `rtx_imp_${statementId}_${agg.artistId}`.slice(0, 100);
      writes.push({
        pathSegments: ['royaltyTransactions', txId],
        data: {
          id: txId,
          artistId: agg.artistId,
          artistName: agg.artistName.slice(0, 120),
          currency: agg.currency,
          entryType: 'reported_accrual',
          recognitionStatus: initialStatus,
          amountMinor: agg.artistShareMinor,
          grossMinor: agg.grossMinor,
          commissionMinor: agg.commissionMinor,
          statementId,
          reference: `STMT-${statementPeriod}-${statementId.slice(-6)}`,
          idempotencyKey: txId,
          description: `${distributorName} statement (${statementPeriod}) — 80% Artist share (${initialStatus}, awaiting reconciliation before withdrawal).`,
          actorUid: caller.uid,
          createdAtIso: nowIso,
          createdAtMs: nowMs,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      });

      if (agg.artistId && agg.artistId !== 'unassigned_artist') {
        const notifId = `notif_stmt_${statementId}_${agg.artistId}`.slice(0, 100);
        writes.push({
          pathSegments: ['userNotifications', notifId],
          data: {
            id: notifId,
            recipientUid: agg.artistId,
            category: 'account_update',
            title: `New Royalty Statement (${statementPeriod})`,
            body: `${distributorName} reported ${formatMinorCurrency(agg.artistShareMinor, agg.currency)} (your 80% net share). Funds move to Available Balance once distributor payment is reconciled.`,
            deepLinkPage: 'artist_dashboard',
            dedupeKey: notifId,
            senderUid: caller.uid,
            senderName: 'Kamweflex Royalties',
            read: false,
          },
          serverTimestampFields: ['createdAt'],
        });
      }
    }

    const auditId = `raud_imp_${statementId}`;
    writes.push({
      pathSegments: ['distributionAuditLogs', auditId],
      data: {
        id: auditId,
        category: 'statement',
        actorUid: caller.uid,
        actorName: caller.email || 'Admin',
        targetId: statementId,
        summary: `Imported ${distributorName} royalty statement ${statementPeriod} (${enriched.length} lines, ${formatMinorCurrency(totalNet, currency)} net eligible -> 80% Artist ${formatMinorCurrency(totalArtistShare, currency)} / 20% KamweFlex ${formatMinorCurrency(totalCommission, currency)}).`,
        severity: 'info',
        createdAtIso: nowIso,
        createdAtMs: nowMs,
        adminAclUids,
      },
      serverTimestampFields: ['createdAt'],
    });

    const commitRes = await commitFirestoreWritesRest(cfg, writes, caller.rawToken);
    if (!commitRes.ok) {
      res.status(commitRes.status || 500).json({ ok: false, error: commitRes.error });
      return;
    }

    broadcast('platform:event', { kind: 'royalty_statement_imported', statementId, currency });
    res.json({ ok: true, statement: statementDoc });
  });

  // 5. Admin Reconcile Distributor Payment -> Releases Artist 80% Available Balance & Recognizes KamweFlex 20% Commission
  app.post('/api/royalties/reconcile', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const role = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);
    if (!role) {
      res.status(403).json({ ok: false, error: 'Administrator permission required.' });
      return;
    }

    const statementId = String(req.body?.statementId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const paymentConfirmedRef = String(req.body?.paymentConfirmedRef || '').trim().slice(0, 120);
    if (!statementId || !paymentConfirmedRef) {
      res.status(400).json({
        ok: false,
        error: 'Statement ID and verified distributor payment confirmation reference are required to reconcile royalties.',
      });
      return;
    }

    const stmtSnap = await getFirestoreDocRest(cfg, ['royaltyStatements', statementId], caller.rawToken);
    if (!stmtSnap.exists || !stmtSnap.data) {
      res.status(404).json({ ok: false, error: 'Royalty statement not found.' });
      return;
    }
    if (stmtSnap.data.status === 'reconciled') {
      res.status(409).json({
        ok: false,
        code: 'ALREADY_RECONCILED',
        error: 'This statement has already been reconciled. Duplicate balance release blocked.',
      });
      return;
    }

    const prevStatus = String(stmtSnap.data.status || 'reported');
    const lines = await queryFirestoreCollectionRest(
      cfg,
      'royaltyStatementLines',
      [{ field: 'statementId', value: statementId }],
      caller.rawToken,
      250
    );
    if (lines.length === 0) {
      res.status(400).json({ ok: false, error: 'No statement lines found to reconcile.' });
      return;
    }

    const settings = await loadRoyaltySettings(cfg, caller.rawToken);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const adminAclUids = await resolveAdminAcl(cfg, caller.rawToken);

    const aggByArtistCur = new Map<
      string,
      {
        artistId: string;
        artistName: string;
        currency: string;
        netEligibleMinor: number;
        artistShareMinor: number;
        commissionMinor: number;
      }
    >();

    const writes: CommitWriteItem[] = [
      {
        pathSegments: ['royaltyStatements', statementId],
        data: {
          status: 'reconciled',
          paymentConfirmedRef,
          reconciledByUid: caller.uid,
          reconciledAtIso: nowIso,
        },
        updateMaskFields: [
          'status',
          'paymentConfirmedRef',
          'reconciledByUid',
          'reconciledAtIso',
          'updatedAt',
        ],
        serverTimestampFields: ['updatedAt'],
        existsPrecondition: true,
      },
    ];

    for (const ln of lines) {
      const lineId = String(ln.id || '');
      const artistId = String(ln.artistId || 'unassigned_artist');
      const artistName = String(ln.artistName || 'Artist');
      const cur = String(ln.currency || stmtSnap.data.currency || 'USD').toUpperCase();
      const artistShare = Math.round(Number(ln.artistShareMinor || 0));
      const commission = Math.round(Number(ln.kamweflexCommissionMinor || 0));
      const netEligible = Math.round(Number(ln.netEligibleMinor || artistShare + commission));

      if (lineId) {
        writes.push({
          pathSegments: ['royaltyStatementLines', lineId],
          data: { recognitionStatus: 'reconciled' },
          updateMaskFields: ['recognitionStatus', 'updatedAt'],
          serverTimestampFields: ['updatedAt'],
          existsPrecondition: true,
        });
      }

      const key = `${artistId}_${cur}`;
      const agg = aggByArtistCur.get(key) || {
        artistId,
        artistName,
        currency: cur,
        netEligibleMinor: 0,
        artistShareMinor: 0,
        commissionMinor: 0,
      };
      agg.netEligibleMinor += netEligible;
      agg.artistShareMinor += artistShare;
      agg.commissionMinor += commission;
      aggByArtistCur.set(key, agg);
    }

    for (const [balId, agg] of aggByArtistCur.entries()) {
      const existingBal = await getFirestoreDocRest(cfg, ['royaltyBalances', balId], caller.rawToken);
      const cur = existingBal.data || {};
      const nextEstimated =
        prevStatus === 'estimated'
          ? Math.max(0, Number(cur.estimatedMinor || 0) - agg.artistShareMinor)
          : Number(cur.estimatedMinor || 0);
      const nextReported =
        prevStatus === 'reported'
          ? Math.max(0, Number(cur.reportedMinor || 0) - agg.artistShareMinor)
          : Number(cur.reportedMinor || 0);
      const nextConfirmed =
        prevStatus === 'confirmed'
          ? Math.max(0, Number(cur.confirmedMinor || 0) - agg.artistShareMinor)
          : Number(cur.confirmedMinor || 0);
      const nextAvailable = Number(cur.availableMinor || 0) + agg.artistShareMinor;

      writes.push({
        pathSegments: ['royaltyBalances', balId],
        data: {
          id: balId,
          artistId: agg.artistId,
          artistName: agg.artistName.slice(0, 120),
          currency: agg.currency,
          estimatedMinor: nextEstimated,
          reportedMinor: nextReported,
          confirmedMinor: nextConfirmed + agg.artistShareMinor,
          availableMinor: nextAvailable,
          reservedMinor: Number(cur.reservedMinor || 0),
          paidOutMinor: Number(cur.paidOutMinor || 0),
          totalGrossReportedMinor: Number(cur.totalGrossReportedMinor || 0),
          totalArtistEntitlementMinor:
            Number(cur.totalArtistEntitlementMinor || 0) + agg.artistShareMinor,
          totalKamweflexCommissionMinor:
            Number(cur.totalKamweflexCommissionMinor || 0) + agg.commissionMinor,
          lastStatementId: statementId,
          updatedAtIso: nowIso,
          adminAclUids,
        },
        serverTimestampFields: existingBal.exists ? ['updatedAt'] : ['createdAt', 'updatedAt'],
      });

      const txId = `rtx_rec_${statementId}_${agg.artistId}`.slice(0, 100);
      writes.push({
        pathSegments: ['royaltyTransactions', txId],
        data: {
          id: txId,
          artistId: agg.artistId,
          artistName: agg.artistName.slice(0, 120),
          currency: agg.currency,
          entryType: 'confirmed_reconciliation',
          recognitionStatus: 'reconciled',
          amountMinor: agg.artistShareMinor,
          grossMinor: agg.netEligibleMinor,
          commissionMinor: agg.commissionMinor,
          statementId,
          reference: paymentConfirmedRef,
          idempotencyKey: txId,
          description: `Reconciled statement ${stmtSnap.data.statementPeriod}: +${formatMinorCurrency(agg.artistShareMinor, agg.currency)} (80%) released to Available Balance; ${formatMinorCurrency(agg.commissionMinor, agg.currency)} (20%) KamweFlex commission.`,
          actorUid: caller.uid,
          createdAtIso: nowIso,
          createdAtMs: nowMs,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      });

      // Recognize KamweFlex 20% commission ONLY upon confirmed & reconciled royalties (§10, §15)
      const commId = `comm_${statementId}_${agg.artistId}`.slice(0, 100);
      writes.push({
        pathSegments: ['distributionCommissions', commId],
        data: {
          id: commId,
          statementId,
          artistId: agg.artistId,
          currency: agg.currency,
          netEligibleMinor: agg.netEligibleMinor,
          artistShareMinor: agg.artistShareMinor,
          commissionMinor: agg.commissionMinor,
          commissionPercent: OFFICIAL_DISTRIBUTION_COMMISSION_PCT,
          status: 'confirmed_reconciled',
          paymentConfirmedRef,
          idempotencyKey: commId,
          recordedAtIso: nowIso,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      });

      const minThresh = Number(settings.minWithdrawalMinorByCurrency?.[agg.currency] || 2000);
      const isEligible = nextAvailable >= minThresh;
      if (agg.artistId && agg.artistId !== 'unassigned_artist') {
        const notifId = `notif_rec_${statementId}_${agg.artistId}`.slice(0, 100);
        writes.push({
          pathSegments: ['userNotifications', notifId],
          data: {
            id: notifId,
            recipientUid: agg.artistId,
            category: 'account_update',
            title: isEligible
              ? `Royalties Reconciled & Ready to Withdraw!`
              : `Royalties Reconciled (${formatMinorCurrency(agg.artistShareMinor, agg.currency)})`,
            body: `Your 80% share (${formatMinorCurrency(agg.artistShareMinor, agg.currency)}) is now in your Available External Royalty Balance.${
              isEligible
                ? ` You have reached the minimum withdrawal threshold (${formatMinorCurrency(minThresh, agg.currency)})!`
                : ''
            }`,
            deepLinkPage: 'artist_dashboard',
            dedupeKey: notifId,
            senderUid: caller.uid,
            senderName: 'Kamweflex Royalties',
            read: false,
          },
          serverTimestampFields: ['createdAt'],
        });
      }
    }

    const auditId = `raud_rec_${statementId}_${nowMs}`;
    writes.push({
      pathSegments: ['distributionAuditLogs', auditId],
      data: {
        id: auditId,
        category: 'reconciliation',
        actorUid: caller.uid,
        actorName: caller.email || 'Admin',
        targetId: statementId,
        summary: `Reconciled statement ${statementId} (Ref: ${paymentConfirmedRef}). Released 80% artist balances & recognized 20% KamweFlex commission.`,
        severity: 'info',
        createdAtIso: nowIso,
        createdAtMs: nowMs,
        adminAclUids,
      },
      serverTimestampFields: ['createdAt'],
    });

    const commitRes = await commitFirestoreWritesRest(cfg, writes, caller.rawToken);
    if (!commitRes.ok) {
      res.status(commitRes.status || 500).json({ ok: false, error: commitRes.error });
      return;
    }

    broadcast('platform:event', { kind: 'royalty_statement_reconciled', statementId });
    res.json({ ok: true, statementId, status: 'reconciled', paymentConfirmedRef });
  });

  // 6. Artist Threshold-Based Royalty Withdrawal Request (§11)
  app.post('/api/royalties/payouts/request', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }

    const body = (req.body || {}) as {
      currency?: string;
      amountMinor?: number;
      payoutMethod?: 'paystack_bank' | 'international_wire' | 'manual_verified';
      bankName?: string;
      bankCode?: string;
      accountNumber?: string;
      accountName?: string;
      payoutDestination?: string;
      idempotencyKey?: string;
    };

    const currency = String(body.currency || 'USD').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
    const amountMinor = Math.round(Number(body.amountMinor) || 0);
    const payoutMethod = body.payoutMethod || (currency === 'NGN' ? 'paystack_bank' : 'international_wire');

    if (!currency || amountMinor <= 0) {
      res.status(400).json({ ok: false, error: 'Valid currency and positive withdrawal amount are required.' });
      return;
    }

    // §11: Never assume every currency/country is supported by a single payout provider
    if (payoutMethod === 'paystack_bank' && currency !== 'NGN') {
      res.status(400).json({
        ok: false,
        error: `Paystack Bank Transfer only supports NGN payouts. Choose International Wire / Manual Verified Settlement for ${currency} balances.`,
      });
      return;
    }

    const settings = await loadRoyaltySettings(cfg, caller.rawToken);
    if (
      settings.supportedPayoutCurrencies.length > 0 &&
      !settings.supportedPayoutCurrencies.includes(currency)
    ) {
      res.status(400).json({
        ok: false,
        error: `Currency ${currency} is not currently enabled for royalty payouts.`,
      });
      return;
    }

    const thresholdMinor = Number(settings.minWithdrawalMinorByCurrency?.[currency] ?? 2000);
    if (amountMinor < thresholdMinor) {
      res.status(400).json({
        ok: false,
        code: 'BELOW_THRESHOLD',
        error: `Minimum external royalty withdrawal for ${currency} is ${formatMinorCurrency(thresholdMinor, currency)}. Requested: ${formatMinorCurrency(amountMinor, currency)}.`,
      });
      return;
    }

    const balId = `${caller.uid}_${currency}`;
    const balSnap = await getFirestoreDocRest(cfg, ['royaltyBalances', balId], caller.rawToken);
    const availableMinor = Number(balSnap.data?.availableMinor || 0);
    if (!balSnap.exists || availableMinor < amountMinor) {
      res.status(400).json({
        ok: false,
        code: 'INSUFFICIENT_ROYALTY_BALANCE',
        error: `Insufficient verified available ${currency} royalty balance (${formatMinorCurrency(availableMinor, currency)} available). Pending/reported royalties cannot be withdrawn until reconciled.`,
      });
      return;
    }

    const destinationSummary =
      String(body.payoutDestination || '').trim() ||
      [body.bankName, body.accountNumber, body.accountName].filter(Boolean).join(' • ');
    if (!destinationSummary || destinationSummary.length < 5) {
      res.status(400).json({
        ok: false,
        error: 'Please provide complete payout destination / bank details.',
      });
      return;
    }

    const idemKey =
      String(body.idempotencyKey || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) ||
      `rpay_${caller.uid}_${currency}_${amountMinor}_${Math.floor(Date.now() / 15000)}`;
    const payoutId = `rpay_${nodeCrypto.createHash('sha256').update(idemKey).digest('hex').slice(0, 18)}`;

    const dupPayout = await getFirestoreDocRest(cfg, ['royaltyPayouts', payoutId], caller.rawToken);
    if (dupPayout.exists) {
      res.status(409).json({
        ok: false,
        code: 'DUPLICATE_PAYOUT',
        error: 'Duplicate royalty withdrawal request detected.',
        payout: dupPayout.data,
      });
      return;
    }

    const userSnap = await getFirestoreDocRest(cfg, ['users', caller.uid], caller.rawToken);
    const artistName = String(
      userSnap.data?.stageName || userSnap.data?.displayName || caller.email.split('@')[0] || 'Artist'
    ).slice(0, 120);

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const adminAclUids = await resolveAdminAcl(cfg, caller.rawToken);

    const payoutDoc: Record<string, unknown> = {
      id: payoutId,
      artistId: caller.uid,
      artistName,
      currency,
      amountMinor,
      thresholdUsedMinor: thresholdMinor,
      status: 'pending',
      payoutMethod,
      ...(body.bankName ? { bankName: String(body.bankName).slice(0, 120) } : {}),
      ...(body.bankCode ? { bankCode: String(body.bankCode).slice(0, 20) } : {}),
      ...(body.accountNumber ? { accountNumber: String(body.accountNumber).slice(0, 40) } : {}),
      ...(body.accountName ? { accountName: String(body.accountName).slice(0, 120) } : {}),
      payoutDestination: destinationSummary.slice(0, 240),
      idempotencyKey: idemKey,
      requestedAtIso: nowIso,
      requestedAtMs: nowMs,
      adminAclUids,
    };

    const txId = `rtx_res_${payoutId}`;
    const auditId = `raud_req_${payoutId}`;
    const notifId = `notif_preq_${payoutId}`;
    const alertId = `alert_preq_${payoutId}`;

    const commitRes = await commitFirestoreWritesRest(
      cfg,
      [
        {
          pathSegments: ['royaltyBalances', balId],
          data: {
            availableMinor: availableMinor - amountMinor,
            reservedMinor: Number(balSnap.data?.reservedMinor || 0) + amountMinor,
            lastPayoutId: payoutId,
            updatedAtIso: nowIso,
          },
          updateMaskFields: ['availableMinor', 'reservedMinor', 'lastPayoutId', 'updatedAtIso', 'updatedAt'],
          serverTimestampFields: ['updatedAt'],
          existsPrecondition: true,
        },
        {
          pathSegments: ['royaltyPayouts', payoutId],
          data: payoutDoc,
          serverTimestampFields: ['createdAt', 'updatedAt'],
          existsPrecondition: false,
        },
        {
          pathSegments: ['royaltyTransactions', txId],
          data: {
            id: txId,
            artistId: caller.uid,
            artistName,
            currency,
            entryType: 'payout_reserve',
            recognitionStatus: 'reconciled',
            amountMinor: -amountMinor,
            payoutId,
            reference: payoutId,
            idempotencyKey: txId,
            description: `Reserved ${formatMinorCurrency(amountMinor, currency)} for External Royalty Withdrawal (${payoutMethod}).`,
            actorUid: caller.uid,
            createdAtIso: nowIso,
            createdAtMs: nowMs,
            adminAclUids,
          },
          serverTimestampFields: ['createdAt'],
        },
        {
          pathSegments: ['distributionAuditLogs', auditId],
          data: {
            id: auditId,
            category: 'payout',
            actorUid: caller.uid,
            actorName: artistName,
            targetId: payoutId,
            summary: `${artistName} requested External Royalty Withdrawal of ${formatMinorCurrency(amountMinor, currency)} via ${payoutMethod}.`,
            severity: 'info',
            createdAtIso: nowIso,
            createdAtMs: nowMs,
            adminAclUids,
          },
          serverTimestampFields: ['createdAt'],
        },
        {
          pathSegments: ['userNotifications', notifId],
          data: {
            id: notifId,
            recipientUid: caller.uid,
            category: 'account_update',
            title: `Royalty Withdrawal Pending Review (${formatMinorCurrency(amountMinor, currency)})`,
            body: `Your ${currency} royalty payout request has been reserved from your Available Royalty Balance and queued for Admin review.`,
            deepLinkPage: 'artist_dashboard',
            dedupeKey: notifId,
            senderUid: caller.uid,
            senderName: 'Kamweflex Royalties',
            read: false,
          },
          serverTimestampFields: ['createdAt'],
        },
        {
          pathSegments: ['notifications', alertId],
          data: {
            id: alertId,
            authorId: caller.uid,
            type: 'royalty',
            title: `External Royalty Payout Request: ${formatMinorCurrency(amountMinor, currency)}`,
            body: `${artistName} requested ${formatMinorCurrency(amountMinor, currency)} external royalty payout (${payoutMethod}).`,
            trackBadge: `External ${currency}`,
            uploaderName: artistName,
            targetTab: 'distribution_royalties',
            timeLabel: 'Just now',
            read: false,
            adminAclUids,
          },
          serverTimestampFields: ['createdAt'],
        },
      ],
      caller.rawToken
    );

    if (!commitRes.ok) {
      res.status(commitRes.status || 500).json({ ok: false, error: commitRes.error });
      return;
    }

    broadcast('platform:event', { kind: 'royalty_payout_requested', payout: payoutDoc });
    res.json({ ok: true, payout: payoutDoc });
  });

  // 7. Admin Royalty Payout Review & Verification (pending -> approved -> processing -> paid | failed | reversed)
  app.post('/api/royalties/payouts/review', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const role = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);
    if (!role) {
      res.status(403).json({ ok: false, error: 'Administrator permission required.' });
      return;
    }

    const body = (req.body || {}) as {
      payoutId?: string;
      action?: 'approve' | 'mark_processing' | 'mark_paid' | 'mark_failed' | 'reverse' | 'disburse_paystack';
      providerReference?: string;
      failureReason?: string;
      providerFeeMinor?: number;
    };

    const payoutId = String(body.payoutId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!payoutId || !body.action) {
      res.status(400).json({ ok: false, error: 'Missing payoutId or action.' });
      return;
    }

    const payoutSnap = await getFirestoreDocRest(cfg, ['royaltyPayouts', payoutId], caller.rawToken);
    if (!payoutSnap.exists || !payoutSnap.data) {
      res.status(404).json({ ok: false, error: 'Royalty payout request not found.' });
      return;
    }
    const payout = payoutSnap.data;
    const prevStatus = String(payout.status || 'pending');
    const artistId = String(payout.artistId || '');
    const artistName = String(payout.artistName || 'Artist');
    const currency = String(payout.currency || 'USD');
    const amountMinor = Math.round(Number(payout.amountMinor || 0));
    const balId = `${artistId}_${currency}`;
    const balSnap = await getFirestoreDocRest(cfg, ['royaltyBalances', balId], caller.rawToken);
    const bal = balSnap.data || {};

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const adminAclUids = await resolveAdminAcl(cfg, caller.rawToken);

    // Optional live Paystack transfer initiation (NGN only, only marks paid if Paystack returns 'success')
    let targetStatus = prevStatus;
    let providerReference = String(body.providerReference || payout.providerReference || '').trim();
    let providerMessage = '';
    let failureReason = String(body.failureReason || '').trim();

    if (body.action === 'disburse_paystack') {
      if (currency !== 'NGN') {
        res.status(400).json({ ok: false, error: 'Paystack payout disbursement only supports NGN.' });
        return;
      }
      const secretKey = (process.env.PAYSTACK_SECRET_KEY || '').trim();
      if (!secretKey) {
        res.status(400).json({ ok: false, error: 'PAYSTACK_SECRET_KEY is not configured on the server.' });
        return;
      }
      const accountNumber = String(payout.accountNumber || '').replace(/\D/g, '');
      const bankCode = String(payout.bankCode || '').trim();
      const accountName = String(payout.accountName || artistName).trim();
      if (!/^\d{10}$/.test(accountNumber) || !bankCode) {
        res.status(400).json({
          ok: false,
          error: 'Valid 10-digit NUBAN account number and Paystack bank code are required on the payout.',
        });
        return;
      }

      const recipientResp = await fetch('https://api.paystack.co/transferrecipient', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'nuban',
          name: accountName,
          account_number: accountNumber,
          bank_code: bankCode,
          currency: 'NGN',
        }),
      });
      const recipientData = (await recipientResp.json().catch(() => null)) as {
        status?: boolean;
        message?: string;
        data?: { recipient_code?: string };
      } | null;
      if (!recipientResp.ok || !recipientData?.status || !recipientData?.data?.recipient_code) {
        targetStatus = 'failed';
        failureReason = recipientData?.message || 'Paystack recipient creation failed.';
      } else {
        const transferResp = await fetch('https://api.paystack.co/transfer', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            source: 'balance',
            amount: amountMinor,
            recipient: recipientData.data.recipient_code,
            reason: `Kamweflex External Royalty Payout (${payoutId})`,
          }),
        });
        const transferData = (await transferResp.json().catch(() => null)) as {
          status?: boolean;
          message?: string;
          data?: { status?: string; reference?: string };
        } | null;
        if (transferResp.ok && transferData?.status) {
          const ps = String(transferData.data?.status || 'pending').toLowerCase();
          providerReference = String(transferData.data?.reference || `KFX_RPAY_${nowMs}`);
          providerMessage = String(transferData.message || `Paystack transfer status: ${ps}`);
          targetStatus = ps === 'success' ? 'paid' : 'processing';
        } else {
          targetStatus = 'failed';
          failureReason = transferData?.message || 'Paystack transfer initiation declined.';
        }
      }
    } else if (body.action === 'approve') {
      if (prevStatus !== 'pending') {
        res.status(400).json({ ok: false, error: `Cannot approve payout from status "${prevStatus}".` });
        return;
      }
      targetStatus = 'approved';
    } else if (body.action === 'mark_processing') {
      if (prevStatus !== 'pending' && prevStatus !== 'approved') {
        res.status(400).json({ ok: false, error: `Cannot mark processing from status "${prevStatus}".` });
        return;
      }
      targetStatus = 'processing';
    } else if (body.action === 'mark_paid') {
      if (prevStatus === 'paid' || prevStatus === 'failed' || prevStatus === 'reversed') {
        res.status(409).json({ ok: false, error: `Payout is already in terminal state "${prevStatus}".` });
        return;
      }
      if (!providerReference) {
        res.status(400).json({
          ok: false,
          error: 'A verified payment provider reference is required before marking a royalty payout as Paid.',
        });
        return;
      }
      targetStatus = 'paid';
      providerMessage = providerMessage || `Verified settlement reference: ${providerReference}`;
    } else if (body.action === 'mark_failed' || body.action === 'reverse') {
      if (prevStatus === 'failed' || prevStatus === 'reversed') {
        res.status(409).json({ ok: false, error: `Payout is already "${prevStatus}".` });
        return;
      }
      targetStatus = body.action === 'reverse' ? 'reversed' : 'failed';
      failureReason = failureReason || (targetStatus === 'reversed' ? 'Payout reversed by admin.' : 'Payout provider reported failure.');
    }

    const payoutUpdate: Record<string, unknown> = {
      status: targetStatus,
      reviewedByUid: caller.uid,
      reviewedAtIso: nowIso,
      ...(providerReference ? { providerReference: providerReference.slice(0, 120) } : {}),
      ...(providerMessage ? { providerStatusMessage: providerMessage.slice(0, 300) } : {}),
      ...(failureReason ? { failureReason: failureReason.slice(0, 300) } : {}),
      ...(targetStatus === 'paid' ? { paidAtIso: nowIso } : {}),
      ...(typeof body.providerFeeMinor === 'number'
        ? {
            providerFeeMinor: Math.max(0, Math.round(body.providerFeeMinor)),
            netDisbursedMinor: Math.max(0, amountMinor - Math.max(0, Math.round(body.providerFeeMinor))),
          }
        : {}),
    };

    const writes: CommitWriteItem[] = [
      {
        pathSegments: ['royaltyPayouts', payoutId],
        data: payoutUpdate,
        updateMaskFields: [...Object.keys(payoutUpdate), 'updatedAt'],
        serverTimestampFields: ['updatedAt'],
        existsPrecondition: true,
      },
    ];

    // Update Balance & Ledger on terminal settlement / reversal
    if (targetStatus === 'paid' && prevStatus !== 'paid') {
      writes.push({
        pathSegments: ['royaltyBalances', balId],
        data: {
          reservedMinor: Math.max(0, Number(bal.reservedMinor || 0) - amountMinor),
          paidOutMinor: Number(bal.paidOutMinor || 0) + amountMinor,
          updatedAtIso: nowIso,
        },
        updateMaskFields: ['reservedMinor', 'paidOutMinor', 'updatedAtIso', 'updatedAt'],
        serverTimestampFields: ['updatedAt'],
        existsPrecondition: true,
      });
      const txId = `rtx_paid_${payoutId}`;
      writes.push({
        pathSegments: ['royaltyTransactions', txId],
        data: {
          id: txId,
          artistId,
          artistName,
          currency,
          entryType: 'payout_paid',
          recognitionStatus: 'reconciled',
          amountMinor: -amountMinor,
          payoutId,
          reference: providerReference,
          idempotencyKey: txId,
          description: `External royalty withdrawal paid (${formatMinorCurrency(amountMinor, currency)}) • Ref: ${providerReference}.`,
          actorUid: caller.uid,
          createdAtIso: nowIso,
          createdAtMs: nowMs,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      });
    } else if ((targetStatus === 'failed' || targetStatus === 'reversed') && prevStatus !== 'failed' && prevStatus !== 'reversed') {
      const wasPaid = prevStatus === 'paid';
      writes.push({
        pathSegments: ['royaltyBalances', balId],
        data: {
          availableMinor: Number(bal.availableMinor || 0) + amountMinor,
          reservedMinor: wasPaid
            ? Number(bal.reservedMinor || 0)
            : Math.max(0, Number(bal.reservedMinor || 0) - amountMinor),
          paidOutMinor: wasPaid
            ? Math.max(0, Number(bal.paidOutMinor || 0) - amountMinor)
            : Number(bal.paidOutMinor || 0),
          updatedAtIso: nowIso,
        },
        updateMaskFields: ['availableMinor', 'reservedMinor', 'paidOutMinor', 'updatedAtIso', 'updatedAt'],
        serverTimestampFields: ['updatedAt'],
        existsPrecondition: true,
      });
      const txId = `rtx_rev_${payoutId}_${nowMs}`;
      writes.push({
        pathSegments: ['royaltyTransactions', txId],
        data: {
          id: txId,
          artistId,
          artistName,
          currency,
          entryType: 'payout_reversed',
          recognitionStatus: 'reconciled',
          amountMinor: amountMinor,
          payoutId,
          reference: providerReference || payoutId,
          idempotencyKey: txId,
          description: `Payout ${targetStatus}: +${formatMinorCurrency(amountMinor, currency)} restored to Available Royalty Balance (${failureReason}).`,
          actorUid: caller.uid,
          createdAtIso: nowIso,
          createdAtMs: nowMs,
          adminAclUids,
        },
        serverTimestampFields: ['createdAt'],
      });
    }

    const auditId = `raud_rev_${payoutId}_${nowMs}`;
    writes.push({
      pathSegments: ['distributionAuditLogs', auditId],
      data: {
        id: auditId,
        category: 'payout',
        actorUid: caller.uid,
        actorName: caller.email || 'Admin',
        targetId: payoutId,
        summary: `Royalty payout ${payoutId} (${formatMinorCurrency(amountMinor, currency)}) transitioned ${prevStatus} -> ${targetStatus}.`,
        severity: targetStatus === 'failed' || targetStatus === 'reversed' ? 'warning' : 'info',
        createdAtIso: nowIso,
        createdAtMs: nowMs,
        adminAclUids,
      },
      serverTimestampFields: ['createdAt'],
    });

    if (artistId) {
      const notifId = `notif_prev_${payoutId}_${targetStatus}_${nowMs}`;
      writes.push({
        pathSegments: ['userNotifications', notifId],
        data: {
          id: notifId,
          recipientUid: artistId,
          category: 'account_update',
          title:
            targetStatus === 'paid'
              ? `Royalty Withdrawal Paid (${formatMinorCurrency(amountMinor, currency)})`
              : targetStatus === 'approved'
              ? `Royalty Withdrawal Approved (${formatMinorCurrency(amountMinor, currency)})`
              : targetStatus === 'processing'
              ? `Royalty Withdrawal Processing (${formatMinorCurrency(amountMinor, currency)})`
              : `Royalty Withdrawal ${targetStatus.toUpperCase()} (${formatMinorCurrency(amountMinor, currency)})`,
          body:
            targetStatus === 'paid'
              ? `Payment verified & completed (Ref: ${providerReference}).`
              : targetStatus === 'failed' || targetStatus === 'reversed'
              ? `${failureReason} Your ${formatMinorCurrency(amountMinor, currency)} balance has been restored to your Available Royalty Balance.`
              : `Your payout request status is now ${targetStatus}.`,
          deepLinkPage: 'artist_dashboard',
          dedupeKey: notifId,
          senderUid: caller.uid,
          senderName: 'Kamweflex Royalties',
          read: false,
        },
        serverTimestampFields: ['createdAt'],
      });
    }

    const commitRes = await commitFirestoreWritesRest(cfg, writes, caller.rawToken);
    if (!commitRes.ok) {
      res.status(commitRes.status || 500).json({ ok: false, error: commitRes.error });
      return;
    }

    broadcast('platform:event', { kind: 'royalty_payout_reviewed', payoutId, status: targetStatus });
    res.json({ ok: true, payoutId, status: targetStatus, providerReference, failureReason });
  });

  // 8. Admin Manual Royalty Adjustment (Audit-logged ledger entry)
  app.post('/api/royalties/adjustments', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const role = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);
    if (!role) {
      res.status(403).json({ ok: false, error: 'Administrator permission required.' });
      return;
    }

    const body = (req.body || {}) as {
      artistId?: string;
      currency?: string;
      amountMinor?: number;
      reason?: string;
    };
    const artistId = String(body.artistId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const currency = String(body.currency || 'USD').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
    const amountMinor = Math.round(Number(body.amountMinor) || 0);
    const reason = String(body.reason || '').trim().slice(0, 300);

    if (!artistId || !currency || amountMinor === 0 || reason.length < 4) {
      res.status(400).json({ ok: false, error: 'Artist ID, currency, non-zero amountMinor, and reason are required.' });
      return;
    }

    const userSnap = await getFirestoreDocRest(cfg, ['users', artistId], caller.rawToken);
    if (!userSnap.exists) {
      res.status(404).json({ ok: false, error: 'Target artist profile not found.' });
      return;
    }
    const artistName = String(userSnap.data?.stageName || userSnap.data?.displayName || 'Artist').slice(0, 120);
    const balId = `${artistId}_${currency}`;
    const balSnap = await getFirestoreDocRest(cfg, ['royaltyBalances', balId], caller.rawToken);
    const cur = balSnap.data || {};
    const nextAvailable = Number(cur.availableMinor || 0) + amountMinor;
    if (nextAvailable < 0) {
      res.status(400).json({ ok: false, error: 'Adjustment would result in negative Available Royalty Balance.' });
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const adjId = `radj_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
    const txId = `rtx_adj_${adjId}`;
    const auditId = `raud_adj_${adjId}`;
    const notifId = `notif_adj_${adjId}`;
    const adminAclUids = await resolveAdminAcl(cfg, caller.rawToken);

    const commitRes = await commitFirestoreWritesRest(
      cfg,
      [
        {
          pathSegments: ['royaltyBalances', balId],
          data: {
            id: balId,
            artistId,
            artistName,
            currency,
            estimatedMinor: Number(cur.estimatedMinor || 0),
            reportedMinor: Number(cur.reportedMinor || 0),
            confirmedMinor: Number(cur.confirmedMinor || 0) + Math.max(0, amountMinor),
            availableMinor: nextAvailable,
            reservedMinor: Number(cur.reservedMinor || 0),
            paidOutMinor: Number(cur.paidOutMinor || 0),
            totalGrossReportedMinor: Number(cur.totalGrossReportedMinor || 0),
            totalArtistEntitlementMinor:
              Number(cur.totalArtistEntitlementMinor || 0) + amountMinor,
            totalKamweflexCommissionMinor: Number(cur.totalKamweflexCommissionMinor || 0),
            updatedAtIso: nowIso,
            adminAclUids,
          },
          serverTimestampFields: balSnap.exists ? ['updatedAt'] : ['createdAt', 'updatedAt'],
        },
        {
          pathSegments: ['royaltyAdjustments', adjId],
          data: {
            id: adjId,
            artistId,
            artistName,
            currency,
            amountMinor,
            reason,
            reference: adjId,
            actorUid: caller.uid,
            actorName: caller.email || 'Admin',
            idempotencyKey: adjId,
            createdAtIso: nowIso,
            adminAclUids,
          },
          serverTimestampFields: ['createdAt'],
        },
        {
          pathSegments: ['royaltyTransactions', txId],
          data: {
            id: txId,
            artistId,
            artistName,
            currency,
            entryType: 'manual_adjustment',
            recognitionStatus: 'reconciled',
            amountMinor,
            reference: adjId,
            idempotencyKey: txId,
            description: `Admin adjustment: ${reason}`,
            actorUid: caller.uid,
            createdAtIso: nowIso,
            createdAtMs: nowMs,
            adminAclUids,
          },
          serverTimestampFields: ['createdAt'],
        },
        {
          pathSegments: ['distributionAuditLogs', auditId],
          data: {
            id: auditId,
            category: 'adjustment',
            actorUid: caller.uid,
            actorName: caller.email || 'Admin',
            targetId: artistId,
            summary: `Adjusted ${artistName} ${currency} external royalty balance by ${amountMinor >= 0 ? '+' : ''}${formatMinorCurrency(amountMinor, currency)}: ${reason}`,
            severity: 'warning',
            createdAtIso: nowIso,
            createdAtMs: nowMs,
            adminAclUids,
          },
          serverTimestampFields: ['createdAt'],
        },
        {
          pathSegments: ['userNotifications', notifId],
          data: {
            id: notifId,
            recipientUid: artistId,
            category: 'account_update',
            title: `Royalty Balance Updated (${currency})`,
            body: `Your external royalty balance was adjusted by ${amountMinor >= 0 ? '+' : ''}${formatMinorCurrency(amountMinor, currency)}: ${reason}`,
            deepLinkPage: 'artist_dashboard',
            dedupeKey: notifId,
            senderUid: caller.uid,
            senderName: 'Kamweflex Royalties',
            read: false,
          },
          serverTimestampFields: ['createdAt'],
        },
      ],
      caller.rawToken
    );

    if (!commitRes.ok) {
      res.status(commitRes.status || 500).json({ ok: false, error: commitRes.error });
      return;
    }

    res.json({ ok: true, adjustmentId: adjId, availableMinor: nextAvailable });
  });

  // 9. Scoped Summary & CSV Report Export (Artist sees own records; Admin sees all + Commissions)
  app.get('/api/royalties/summary', requireAuthenticatedUser, async (req, res) => {
    const caller = (req as Request & { firebaseCaller?: VerifiedFirebaseUser }).firebaseCaller;
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const role = await resolveCallerRole(
      cfg,
      caller.uid,
      caller.email,
      caller.emailVerified,
      caller.rawToken
    ).catch(() => null);
    const isAdmin = Boolean(role);
    const targetArtistId =
      isAdmin && req.query.artistId
        ? String(req.query.artistId).replace(/[^a-zA-Z0-9_-]/g, '')
        : caller.uid;

    const settings = await loadRoyaltySettings(cfg, caller.rawToken);

    const [balances, lines, txs, payouts, statements, commissions, auditLogs] = await Promise.all([
      isAdmin && !req.query.artistId
        ? listFirestoreCollectionRest(cfg, 'royaltyBalances', caller.rawToken, 150)
        : queryFirestoreCollectionRest(
            cfg,
            'royaltyBalances',
            [{ field: 'artistId', value: targetArtistId }],
            caller.rawToken,
            50
          ),
      isAdmin && !req.query.artistId
        ? listFirestoreCollectionRest(cfg, 'royaltyStatementLines', caller.rawToken, 200)
        : queryFirestoreCollectionRest(
            cfg,
            'royaltyStatementLines',
            [{ field: 'artistId', value: targetArtistId }],
            caller.rawToken,
            200
          ),
      isAdmin && !req.query.artistId
        ? listFirestoreCollectionRest(cfg, 'royaltyTransactions', caller.rawToken, 200)
        : queryFirestoreCollectionRest(
            cfg,
            'royaltyTransactions',
            [{ field: 'artistId', value: targetArtistId }],
            caller.rawToken,
            200
          ),
      isAdmin && !req.query.artistId
        ? listFirestoreCollectionRest(cfg, 'royaltyPayouts', caller.rawToken, 150)
        : queryFirestoreCollectionRest(
            cfg,
            'royaltyPayouts',
            [{ field: 'artistId', value: targetArtistId }],
            caller.rawToken,
            100
          ),
      isAdmin
        ? listFirestoreCollectionRest(cfg, 'royaltyStatements', caller.rawToken, 100)
        : Promise.resolve([]),
      isAdmin
        ? listFirestoreCollectionRest(cfg, 'distributionCommissions', caller.rawToken, 150)
        : Promise.resolve([]),
      isAdmin
        ? listFirestoreCollectionRest(cfg, 'distributionAuditLogs', caller.rawToken, 150)
        : Promise.resolve([]),
    ]);

    if (String(req.query.format || '').toLowerCase() === 'csv') {
      const csvEscape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = [
        'StatementID',
        'ArtistID',
        'ArtistName',
        'TrackID',
        'ReleaseTitle',
        'ISRC',
        'Platform',
        'Territory',
        'Currency',
        'Streams',
        'GrossMinor',
        'DeductionsMinor',
        'NetEligibleMinor',
        'ArtistShare80PctMinor',
        'KamweflexCommission20PctMinor',
        'Status',
      ].join(',');
      const csvRows = lines.map((l) =>
        [
          l.statementId,
          l.artistId,
          l.artistName,
          l.trackId,
          l.releaseTitle,
          l.isrc || '',
          l.platformName,
          l.territory || 'GLOBAL',
          l.currency,
          l.streams || 0,
          l.grossAmountMinor || 0,
          l.deductionsMinor || 0,
          l.netEligibleMinor || 0,
          l.artistShareMinor || 0,
          l.kamweflexCommissionMinor || 0,
          l.recognitionStatus,
        ]
          .map(csvEscape)
          .join(',')
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="kamweflex-external-royalties-${isAdmin ? 'platform' : targetArtistId}.csv"`
      );
      res.send([header, ...csvRows].join('\n'));
      return;
    }

    res.json({
      ok: true,
      settings,
      balances,
      lines,
      transactions: txs.sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0)),
      payouts: payouts.sort((a, b) => Number(b.requestedAtMs || 0) - Number(a.requestedAtMs || 0)),
      statements,
      commissions,
      auditLogs: auditLogs.sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0)),
    });
  });
}

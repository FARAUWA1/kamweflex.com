import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Globe,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import {
  DistributionAuditLogRecord,
  DistributionCommissionRecord,
  DistributionDeliveryRecord,
  DistributionPlatformStatus,
  OFFICIAL_DISTRIBUTION_ARTIST_SHARE_PCT,
  OFFICIAL_DISTRIBUTION_COMMISSION_PCT,
  RoyaltyBalanceRecord,
  RoyaltyEconomySettings,
  RoyaltyPayoutRecord,
  RoyaltyRecognitionStatus,
  RoyaltyStatementLineRecord,
  RoyaltyStatementRecord,
} from '../types';
import { resolveApiUrl } from '../utils/apiUrl';

function formatMinorMoney(minor: number, currency: string): string {
  const cur = (currency || 'USD').toUpperCase();
  const major = (Number(minor) || 0) / 100;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: cur,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    return `${cur} ${major.toFixed(2)}`;
  }
}

interface PreviewLineItem {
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
  netEligibleMinor: number;
  artistShareMinor: number;
  kamweflexCommissionMinor: number;
}

interface PreviewSummary {
  lineCount: number;
  totalStreams: number;
  grossAmountMinor: number;
  deductionsMinor: number;
  netEligibleMinor: number;
  artistShareMinor: number;
  kamweflexCommissionMinor: number;
}

export const AdminDistributionRoyaltyPanel: React.FC = () => {
  const { distributionReleases, users, getAuthHeadersForApi, pushToast } = usePlatform();

  const [sectionTab, setSectionTab] = useState<
    'overview' | 'releases' | 'statements' | 'payouts' | 'partners' | 'settings'
  >('overview');

  const [loading, setLoading] = useState(true);
  const [integrations, setIntegrations] = useState<{
    ddexVersion?: string;
    hasAggregatorWebhook?: boolean;
    hasWebhookSecret?: boolean;
    hasSpotifyApi?: boolean;
    hasYouTubeApi?: boolean;
    hasAppleSearchApi?: boolean;
    hasDeezerSearchApi?: boolean;
    hasMusicBrainzApi?: boolean;
  } | null>(null);

  const [settings, setSettings] = useState<RoyaltyEconomySettings | null>(null);
  const [balances, setBalances] = useState<RoyaltyBalanceRecord[]>([]);
  const [statements, setStatements] = useState<RoyaltyStatementRecord[]>([]);
  const [lines, setLines] = useState<RoyaltyStatementLineRecord[]>([]);
  const [payouts, setPayouts] = useState<RoyaltyPayoutRecord[]>([]);
  const [commissions, setCommissions] = useState<DistributionCommissionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<DistributionAuditLogRecord[]>([]);

  // Partner configuration state
  const [partnerName, setPartnerName] = useState('Kamweflex Distribution Partner');
  const [partnerType, setPartnerType] = useState<
    'aggregator_webhook' | 'ddex_sftp' | 'direct_dsp' | 'manual_reporting'
  >('aggregator_webhook');
  const [partnerEnv, setPartnerEnv] = useState<'sandbox' | 'production'>('sandbox');
  const [partnerEnabled, setPartnerEnabled] = useState(true);
  const [partnerConnected, setPartnerConnected] = useState(true);
  const [partnerNotes, setPartnerNotes] = useState('');
  const [savingPartner, setSavingPartner] = useState(false);

  // Release review state
  const [releaseSearch, setReleaseSearch] = useState('');
  const [selectedReviewTrackId, setSelectedReviewTrackId] = useState('');
  const [reviewIsrc, setReviewIsrc] = useState('');
  const [reviewUpc, setReviewUpc] = useState('');
  const [reviewStatus, setReviewStatus] = useState<DistributionPlatformStatus>('submitted_to_aggregator');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [deliveries, setDeliveries] = useState<DistributionDeliveryRecord[]>([]);
  const [loadingDeliveries, setLoadingDeliveries] = useState(false);

  // Statement import & preview state
  const [stmtDistributorName, setStmtDistributorName] = useState('Connected Distributor');
  const [stmtPeriod, setStmtPeriod] = useState('2026-Q3');
  const [stmtCurrency, setStmtCurrency] = useState('USD');
  const [stmtStatus, setStmtStatus] = useState<RoyaltyRecognitionStatus>('reported');
  const [stmtBatchRef, setStmtBatchRef] = useState('');
  const [stmtCsvText, setStmtCsvText] = useState(
    'trackId,isrc,platformId,platformName,territory,currency,streams,grossMinor,deductionsMinor\n'
  );
  const [previewResult, setPreviewResult] = useState<{
    summary: PreviewSummary;
    lines: PreviewLineItem[];
  } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [commitBusy, setCommitBusy] = useState(false);

  // Statement reconciliation input map
  const [reconcileRefs, setReconcileRefs] = useState<Record<string, string>>({});
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);

  // Payout review refs & busy state
  const [payoutRefs, setPayoutRefs] = useState<Record<string, string>>({});
  const [payoutBusyId, setPayoutBusyId] = useState<string | null>(null);

  // Manual Adjustment form state
  const [adjArtistId, setAdjArtistId] = useState('');
  const [adjCurrency, setAdjCurrency] = useState('USD');
  const [adjAmountMajor, setAdjAmountMajor] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [adjBusy, setAdjBusy] = useState(false);

  // Threshold settings state
  const [thresholdDrafts, setThresholdDrafts] = useState<Record<string, string>>({
    USD: '20.00',
    NGN: '10000.00',
    GBP: '15.00',
    EUR: '20.00',
  });
  const [requireAdminApproval, setRequireAdminApproval] = useState(true);
  const [requireAgreement, setRequireAgreement] = useState(true);
  const [requireApprovedTrack, setRequireApprovedTrack] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeadersForApi();
      const [platRes, sumRes] = await Promise.all([
        fetch(resolveApiUrl('/api/distribution/platforms')),
        fetch(resolveApiUrl('/api/royalties/summary'), { headers }),
      ]);
      const platJson = (await platRes.json().catch(() => null)) as {
        ok?: boolean;
        integrations?: typeof integrations;
      } | null;
      if (platJson?.ok && platJson.integrations) {
        setIntegrations(platJson.integrations);
      }

      const sumJson = (await sumRes.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        settings?: RoyaltyEconomySettings;
        balances?: RoyaltyBalanceRecord[];
        statements?: RoyaltyStatementRecord[];
        lines?: RoyaltyStatementLineRecord[];
        payouts?: RoyaltyPayoutRecord[];
        commissions?: DistributionCommissionRecord[];
        auditLogs?: DistributionAuditLogRecord[];
      } | null;

      if (!sumRes.ok || !sumJson?.ok) {
        pushToast(sumJson?.error || 'Could not load royalty summary.', 'error');
        return;
      }

      if (sumJson.settings) {
        setSettings(sumJson.settings);
        setRequireAdminApproval(sumJson.settings.requireAdminApprovalForPayouts);
        setRequireAgreement(sumJson.settings.requireVerifiedAgreementBeforeDistribution);
        setRequireApprovedTrack(sumJson.settings.requireApprovedTrackBeforeDistribution);
        const nextDrafts: Record<string, string> = {};
        for (const [cur, minor] of Object.entries(
          sumJson.settings.minWithdrawalMinorByCurrency || {}
        )) {
          nextDrafts[cur] = ((Number(minor) || 0) / 100).toFixed(2);
        }
        if (Object.keys(nextDrafts).length > 0) setThresholdDrafts(nextDrafts);
      }
      setBalances(Array.isArray(sumJson.balances) ? sumJson.balances : []);
      setStatements(Array.isArray(sumJson.statements) ? sumJson.statements : []);
      setLines(Array.isArray(sumJson.lines) ? sumJson.lines : []);
      setPayouts(Array.isArray(sumJson.payouts) ? sumJson.payouts : []);
      setCommissions(Array.isArray(sumJson.commissions) ? sumJson.commissions : []);
      setAuditLogs(Array.isArray(sumJson.auditLogs) ? sumJson.auditLogs : []);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to load admin royalty data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [getAuthHeadersForApi, pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Financial KPIs grouped by currency
  const financialByCurrency = useMemo(() => {
    const map = new Map<
      string,
      {
        currency: string;
        grossMinor: number;
        netEligibleMinor: number;
        artistAllocatedMinor: number;
        kamweflexConfirmedCommissionMinor: number;
        unreconciledMinor: number;
        availableMinor: number;
        paidOutMinor: number;
      }
    >();
    const ensure = (cur: string) => {
      const c = (cur || 'USD').toUpperCase();
      if (!map.has(c)) {
        map.set(c, {
          currency: c,
          grossMinor: 0,
          netEligibleMinor: 0,
          artistAllocatedMinor: 0,
          kamweflexConfirmedCommissionMinor: 0,
          unreconciledMinor: 0,
          availableMinor: 0,
          paidOutMinor: 0,
        });
      }
      return map.get(c)!;
    };

    for (const s of statements) {
      const row = ensure(s.currency);
      row.grossMinor += Number(s.grossAmountMinor || 0);
      row.netEligibleMinor += Number(s.netEligibleMinor || 0);
      row.artistAllocatedMinor += Number(s.artistShareMinor || 0);
      if (s.status !== 'reconciled') {
        row.unreconciledMinor += Number(s.netEligibleMinor || 0);
      }
    }
    for (const c of commissions) {
      if (c.status === 'confirmed_reconciled') {
        ensure(c.currency).kamweflexConfirmedCommissionMinor += Number(c.commissionMinor || 0);
      }
    }
    for (const b of balances) {
      const row = ensure(b.currency);
      row.availableMinor += Number(b.availableMinor || 0);
      row.paidOutMinor += Number(b.paidOutMinor || 0);
    }
    return Array.from(map.values());
  }, [statements, commissions, balances]);

  const filteredReleases = useMemo(() => {
    const q = releaseSearch.trim().toLowerCase();
    return distributionReleases
      .filter((r) => {
        if (!q) return true;
        return (
          r.title.toLowerCase().includes(q) ||
          r.artistName.toLowerCase().includes(q) ||
          r.isrc.toLowerCase().includes(q) ||
          r.trackId.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aTd = a.takedownStatus === 'requested' ? 0 : 1;
        const bTd = b.takedownStatus === 'requested' ? 0 : 1;
        if (aTd !== bTd) return aTd - bTd;
        return Number(b.takedownRequestedAtMs || 0) - Number(a.takedownRequestedAtMs || 0) || a.title.localeCompare(b.title);
      });
  }, [distributionReleases, releaseSearch]);

  const pendingTakedownsCount = useMemo(
    () => distributionReleases.filter((r) => r.takedownStatus === 'requested').length,
    [distributionReleases]
  );
  const pendingPayoutsCount = useMemo(
    () => payouts.filter((p) => p.status === 'pending' || p.status === 'approved').length,
    [payouts]
  );

  const loadDeliveriesForTrack = async (trackId: string) => {
    setLoadingDeliveries(true);
    try {
      const headers = await getAuthHeadersForApi();
      const resp = await fetch(
        resolveApiUrl(`/api/distribution/deliveries?trackId=${encodeURIComponent(trackId)}`),
        { headers }
      );
      const json = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        deliveries?: DistributionDeliveryRecord[];
      } | null;
      setDeliveries(Array.isArray(json?.deliveries) ? json.deliveries : []);
    } catch {
      setDeliveries([]);
    } finally {
      setLoadingDeliveries(false);
    }
  };

  const handleAdminReleaseAction = async (
    trackId: string,
    action:
      | 'update_identifiers'
      | 'approve_takedown'
      | 'complete_takedown'
      | 'reject_takedown'
      | 'update_delivery_status'
  ) => {
    setReviewBusy(true);
    try {
      const headers = await getAuthHeadersForApi();
      const resp = await fetch(resolveApiUrl('/api/distribution/admin/review'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          trackId,
          action,
          officialIsrc: reviewIsrc.trim() || undefined,
          officialUpc: reviewUpc.trim() || undefined,
          overallStatus: action === 'update_delivery_status' ? reviewStatus : undefined,
          note: reviewNote.trim() || undefined,
        }),
      });
      const json = (await resp.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!resp.ok || !json?.ok) {
        pushToast(json?.error || 'Admin release action failed.', 'error');
        return;
      }
      pushToast(`Release action "${action}" applied cleanly.`, 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Admin review failed.', 'error');
    } finally {
      setReviewBusy(false);
    }
  };

  const handlePreviewStatement = async () => {
    setPreviewBusy(true);
    try {
      const headers = await getAuthHeadersForApi();
      const resp = await fetch(resolveApiUrl('/api/royalties/statements/preview'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          csvText: stmtCsvText,
          currency: stmtCurrency,
        }),
      });
      const json = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        summary?: PreviewSummary;
        lines?: PreviewLineItem[];
      } | null;
      if (!resp.ok || !json?.ok || !json.summary || !json.lines) {
        pushToast(json?.error || 'Could not preview royalty statement CSV.', 'error');
        return;
      }
      setPreviewResult({ summary: json.summary, lines: json.lines });
      pushToast(`Preview ready: ${json.lines.length} statement lines parsed (80/20 verified).`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Preview request failed.', 'error');
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleCommitStatement = async () => {
    if (!stmtPeriod.trim()) {
      pushToast('Enter statement period (e.g. 2026-Q3).', 'error');
      return;
    }
    setCommitBusy(true);
    try {
      const headers = await getAuthHeadersForApi();
      const resp = await fetch(resolveApiUrl('/api/royalties/statements/commit'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          distributorName: stmtDistributorName.trim(),
          statementPeriod: stmtPeriod.trim(),
          currency: stmtCurrency,
          recognitionStatus: stmtStatus,
          externalBatchRef: stmtBatchRef.trim() || undefined,
          csvText: stmtCsvText,
        }),
      });
      const json = (await resp.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!resp.ok || !json?.ok) {
        pushToast(json?.error || 'Could not commit royalty statement.', 'error');
        return;
      }
      pushToast('Royalty statement committed atomically with 80/20 split.', 'success');
      setPreviewResult(null);
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Commit failed.', 'error');
    } finally {
      setCommitBusy(false);
    }
  };

  const handleReconcileStatement = async (statementId: string) => {
    const ref = (reconcileRefs[statementId] || '').trim();
    if (!ref) {
      pushToast('Enter verified distributor payment confirmation reference before reconciling.', 'error');
      return;
    }
    setReconcilingId(statementId);
    try {
      const headers = await getAuthHeadersForApi();
      const resp = await fetch(resolveApiUrl('/api/royalties/reconcile'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          statementId,
          paymentConfirmedRef: ref,
        }),
      });
      const json = (await resp.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!resp.ok || !json?.ok) {
        pushToast(json?.error || 'Reconciliation failed.', 'error');
        return;
      }
      pushToast('Statement reconciled: Artist 80% available & KamweFlex 20% commission recognized.', 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Reconciliation failed.', 'error');
    } finally {
      setReconcilingId(null);
    }
  };

  const handlePayoutReviewAction = async (
    payoutId: string,
    action: 'approve' | 'mark_processing' | 'mark_paid' | 'mark_failed' | 'reverse' | 'disburse_paystack'
  ) => {
    setPayoutBusyId(payoutId);
    try {
      const headers = await getAuthHeadersForApi();
      const refVal = (payoutRefs[payoutId] || '').trim();
      const resp = await fetch(resolveApiUrl('/api/royalties/payouts/review'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          payoutId,
          action,
          providerReference: refVal || undefined,
          failureReason: action === 'mark_failed' ? refVal || 'Marked failed by administration' : undefined,
        }),
      });
      const json = (await resp.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!resp.ok || !json?.ok) {
        pushToast(json?.error || `Payout action "${action}" failed.`, 'error');
        return;
      }
      pushToast(`Payout ${payoutId} updated (${action}).`, 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Payout review failed.', 'error');
    } finally {
      setPayoutBusyId(null);
    }
  };

  const handleSubmitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = Math.round((Number(adjAmountMajor) || 0) * 100);
    if (!adjArtistId || amountMinor === 0 || adjReason.trim().length < 4) {
      pushToast('Select an artist, non-zero amount, and clear reason (min 4 chars).', 'error');
      return;
    }
    setAdjBusy(true);
    try {
      const headers = await getAuthHeadersForApi();
      const resp = await fetch(resolveApiUrl('/api/royalties/adjustments'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          artistId: adjArtistId,
          currency: adjCurrency,
          amountMinor,
          reason: adjReason.trim(),
        }),
      });
      const json = (await resp.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!resp.ok || !json?.ok) {
        pushToast(json?.error || 'Adjustment failed.', 'error');
        return;
      }
      pushToast('Audit-logged royalty adjustment recorded.', 'success');
      setAdjAmountMajor('');
      setAdjReason('');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Adjustment failed.', 'error');
    } finally {
      setAdjBusy(false);
    }
  };

  const handleSavePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPartner(true);
    try {
      const headers = await getAuthHeadersForApi();
      const resp = await fetch(resolveApiUrl('/api/distribution/admin/partners'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: 'primary_aggregator',
          name: partnerName,
          providerType: partnerType,
          environment: partnerEnv,
          enabled: partnerEnabled,
          connected: partnerConnected,
          supportsDdexErn43: true,
          supportedPlatformsCount: 16,
          notes: partnerNotes,
        }),
      });
      const json = (await resp.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!resp.ok || !json?.ok) {
        pushToast(json?.error || 'Could not save distributor partner settings.', 'error');
        return;
      }
      pushToast('Distributor partner metadata updated cleanly.', 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Partner update failed.', 'error');
    } finally {
      setSavingPartner(false);
    }
  };

  const handleSaveThresholdSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const minWithdrawalMinorByCurrency: Record<string, number> = {};
      for (const [cur, strVal] of Object.entries(thresholdDrafts)) {
        minWithdrawalMinorByCurrency[cur] = Math.max(100, Math.round((Number(strVal) || 0) * 100));
      }
      const headers = await getAuthHeadersForApi();
      const resp = await fetch(resolveApiUrl('/api/royalties/settings'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          minWithdrawalMinorByCurrency,
          requireAdminApprovalForPayouts: requireAdminApproval,
          requireVerifiedAgreementBeforeDistribution: requireAgreement,
          requireApprovedTrackBeforeDistribution: requireApprovedTrack,
        }),
      });
      const json = (await resp.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!resp.ok || !json?.ok) {
        pushToast(json?.error || 'Could not update royalty settings.', 'error');
        return;
      }
      pushToast('Multi-currency payout thresholds & distribution policies updated.', 'success');
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Settings update failed.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExportAdminCsv = async () => {
    try {
      const headers = await getAuthHeadersForApi();
      const resp = await fetch(resolveApiUrl('/api/royalties/summary?format=csv'), { headers });
      if (!resp.ok) {
        pushToast('Failed to export platform royalty CSV.', 'error');
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kamweflex-platform-royalties-80-20.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast('Platform 80/20 royalty CSV report exported.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'CSV export failed.', 'error');
    }
  };

  return (
    <section className="space-y-5">
      {/* Top Banner */}
      <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1DB954]/15 border border-[#1DB954]/40 text-[#15803D] dark:text-[#1DB954] text-[11px] font-extrabold uppercase">
                <Globe className="w-3.5 h-3.5" />
                <span>External Distribution &amp; 80/20 Royalty Treasury</span>
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFD000]/15 border border-[#FFD000]/40 text-[#B45309] dark:text-[#FFD000] text-[11px] font-extrabold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  Enforced {OFFICIAL_DISTRIBUTION_ARTIST_SHARE_PCT}% Artist /{' '}
                  {OFFICIAL_DISTRIBUTION_COMMISSION_PCT}% KamweFlex
                </span>
              </span>
            </div>
            <h2 className="font-display text-xl font-extrabold text-zinc-900 dark:text-white">
              DSP Governance, Statements, Reconciliation &amp; Commissions
            </h2>
            <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
              Completely isolated from Internal KM Coin treasury. Only confirmed &amp; reconciled external statements unlock artist balances and recognize KamweFlex&apos;s 20% commission.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleExportAdminCsv()}
              className="px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#1DB954]" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Sync Treasury</span>
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-zinc-200 dark:border-[#282828]">
          {[
            { id: 'overview', label: '80/20 Financial Summary & Commissions' },
            {
              id: 'releases',
              label: `Releases & Takedowns (${distributionReleases.length})${
                pendingTakedownsCount > 0 ? ` • ${pendingTakedownsCount} Req` : ''
              }`,
            },
            { id: 'statements', label: `Statements & Reconciliation (${statements.length})` },
            {
              id: 'payouts',
              label: `External Payouts (${payouts.length})${
                pendingPayoutsCount > 0 ? ` • ${pendingPayoutsCount} Pend` : ''
              }`,
            },
            { id: 'partners', label: 'Partner Integration Status' },
            { id: 'settings', label: 'Thresholds & Adjustments' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSectionTab(t.id as typeof sectionTab)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition-colors ${
                sectionTab === t.id
                  ? 'bg-[#1DB954] text-[#050505]'
                  : 'bg-zinc-100 dark:bg-[#242424] text-zinc-700 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. OVERVIEW & COMMISSIONS */}
      {sectionTab === 'overview' && (
        <div className="space-y-5">
          {financialByCurrency.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-8 text-center text-xs text-zinc-500">
              No external distributor royalty statements imported yet. Import a CSV or JSON statement under the Statements tab to initialize multi-currency 80/20 balances.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {financialByCurrency.map((row) => (
                <div
                  key={row.currency}
                  className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="px-3 py-1 rounded-full bg-[#1DB954]/15 text-[#15803D] dark:text-[#1DB954] text-xs font-black">
                      {row.currency} Treasury
                    </span>
                    <span className="text-[11px] font-bold text-zinc-500">80% Artist / 20% KamweFlex</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212]">
                      <div className="text-[10px] uppercase text-zinc-500 font-bold">Gross Reported</div>
                      <div className="font-mono-num text-base font-black text-zinc-900 dark:text-white">
                        {formatMinorMoney(row.grossMinor, row.currency)}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212]">
                      <div className="text-[10px] uppercase text-zinc-500 font-bold">Net Eligible</div>
                      <div className="font-mono-num text-base font-black text-zinc-900 dark:text-white">
                        {formatMinorMoney(row.netEligibleMinor, row.currency)}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212]">
                      <div className="text-[10px] uppercase text-zinc-500 font-bold">80% Artist Share</div>
                      <div className="font-mono-num text-base font-black text-[#15803D] dark:text-[#1DB954]">
                        {formatMinorMoney(row.artistAllocatedMinor, row.currency)}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#FFD000]/10 border border-[#FFD000]/30">
                      <div className="text-[10px] uppercase text-[#B45309] dark:text-[#FFD000] font-bold">
                        20% KamweFlex Confirmed
                      </div>
                      <div className="font-mono-num text-base font-black text-[#B45309] dark:text-[#FFD000]">
                        {formatMinorMoney(row.kamweflexConfirmedCommissionMinor, row.currency)}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212]">
                      <div className="text-[10px] uppercase text-zinc-500 font-bold">Artist Available</div>
                      <div className="font-mono-num text-sm font-black text-[#15803D] dark:text-[#1DB954]">
                        {formatMinorMoney(row.availableMinor, row.currency)}
                      </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212]">
                      <div className="text-[10px] uppercase text-zinc-500 font-bold">Unreconciled Pending</div>
                      <div className="font-mono-num text-sm font-black text-amber-500">
                        {formatMinorMoney(row.unreconciledMinor, row.currency)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Commissions Ledger & Audit Logs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-3">
              <h3 className="font-display text-base font-extrabold text-zinc-900 dark:text-white">
                Confirmed 20% Commission Ledger ({commissions.length})
              </h3>
              {commissions.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No 20% commission recognized yet. Commissions are recognized exclusively upon statement reconciliation.
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {commissions.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-zinc-900 dark:text-white truncate">
                          Statement {c.statementId}
                        </div>
                        <div className="text-[10px] font-mono-num text-zinc-500">
                          Ref: {c.paymentConfirmedRef || '—'} • {c.recordedAtIso}
                        </div>
                      </div>
                      <div className="font-mono-num font-black text-[#B45309] dark:text-[#FFD000] shrink-0">
                        +{formatMinorMoney(c.commissionMinor, c.currency)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-3">
              <h3 className="font-display text-base font-extrabold text-zinc-900 dark:text-white">
                Distribution &amp; Royalty Audit Trail ({auditLogs.length})
              </h3>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-zinc-500">No distribution or royalty audit events yet.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {auditLogs.slice(0, 25).map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase text-[#15803D] dark:text-[#1DB954]">
                          {log.category}
                        </span>
                        <span className="text-[10px] font-mono-num text-zinc-400">
                          {log.createdAtIso}
                        </span>
                      </div>
                      <p className="text-zinc-800 dark:text-zinc-200">{log.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. RELEASES & TAKEDOWN QUEUE */}
      {sectionTab === 'releases' && (
        <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base sm:text-lg font-extrabold">
              External Release Governance &amp; Takedown Queue
            </h3>
            <input
              type="text"
              value={releaseSearch}
              onChange={(e) => setReleaseSearch(e.target.value)}
              placeholder="Search title, artist, ISRC, track ID..."
              className="px-3.5 py-2 rounded-full bg-zinc-100 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs w-64"
            />
          </div>

          <div className="space-y-3">
            {filteredReleases.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">
                No external distribution releases match your search.
              </p>
            ) : (
              filteredReleases.map((rel) => {
                const isSelected = selectedReviewTrackId === rel.trackId;
                return (
                  <div
                    key={rel.trackId}
                    className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-zinc-900 dark:text-white">
                            {rel.title}
                          </span>
                          <span className="text-xs text-zinc-500">— {rel.artistName}</span>
                          {rel.takedownStatus && rel.takedownStatus !== 'none' && (
                            <span className="px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-500 text-[10px] font-extrabold uppercase">
                              Takedown: {rel.takedownStatus}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono-num text-zinc-500">
                          ISRC: {rel.isrc} ({rel.isrcSource || 'pending'}) • UPC: {rel.upc} ({rel.upcSource || 'pending'}) • Overall: {rel.overallStatus}
                        </div>
                        {rel.takedownReason && (
                          <div className="text-[11px] text-rose-500">
                            Takedown Reason: {rel.takedownReason}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              setSelectedReviewTrackId('');
                            } else {
                              setSelectedReviewTrackId(rel.trackId);
                              setReviewIsrc(rel.isrc.startsWith('PENDING') ? '' : rel.isrc);
                              setReviewUpc(rel.upc.startsWith('PENDING') ? '' : rel.upc);
                              setReviewStatus(rel.overallStatus);
                              setReviewNote('');
                              void loadDeliveriesForTrack(rel.trackId);
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-full bg-[#1DB954] text-[#050505] text-xs font-extrabold cursor-pointer"
                        >
                          {isSelected ? 'Close Governance' : 'Manage / Review'}
                        </button>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="pt-3 border-t border-zinc-200 dark:border-[#282828] space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          <input
                            type="text"
                            value={reviewIsrc}
                            onChange={(e) => setReviewIsrc(e.target.value)}
                            placeholder="Official ISRC (e.g. NG-KFX-26-00001)"
                            className="px-3 py-2 rounded-xl bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-mono-num"
                          />
                          <input
                            type="text"
                            value={reviewUpc}
                            onChange={(e) => setReviewUpc(e.target.value)}
                            placeholder="Official GS1 UPC/EAN"
                            className="px-3 py-2 rounded-xl bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-mono-num"
                          />
                          <select
                            value={reviewStatus}
                            onChange={(e) =>
                              setReviewStatus(e.target.value as DistributionPlatformStatus)
                            }
                            className="px-3 py-2 rounded-xl bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
                          >
                            <option value="queued_ddex">queued_ddex</option>
                            <option value="submitted_to_aggregator">submitted_to_aggregator</option>
                            <option value="api_submitted">api_submitted</option>
                            <option value="live_verified">live_verified</option>
                            <option value="action_required">action_required</option>
                            <option value="takedown_requested">takedown_requested</option>
                            <option value="taken_down">taken_down</option>
                          </select>
                          <input
                            type="text"
                            value={reviewNote}
                            onChange={(e) => setReviewNote(e.target.value)}
                            placeholder="Admin review note..."
                            className="px-3 py-2 rounded-xl bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs"
                          />
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={reviewBusy}
                            onClick={() => void handleAdminReleaseAction(rel.trackId, 'update_identifiers')}
                            className="px-3.5 py-1.5 rounded-full bg-[#1DB954] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            Save Official ISRC/UPC
                          </button>
                          <button
                            type="button"
                            disabled={reviewBusy}
                            onClick={() => void handleAdminReleaseAction(rel.trackId, 'update_delivery_status')}
                            className="px-3.5 py-1.5 rounded-full bg-zinc-200 dark:bg-[#282828] text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Update Delivery Status
                          </button>
                          <button
                            type="button"
                            disabled={reviewBusy}
                            onClick={() => void handleAdminReleaseAction(rel.trackId, 'approve_takedown')}
                            className="px-3.5 py-1.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-[#FFD000] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            Approve Takedown
                          </button>
                          <button
                            type="button"
                            disabled={reviewBusy}
                            onClick={() => void handleAdminReleaseAction(rel.trackId, 'complete_takedown')}
                            className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            Mark Takedown Completed
                          </button>
                          <button
                            type="button"
                            disabled={reviewBusy}
                            onClick={() => void handleAdminReleaseAction(rel.trackId, 'reject_takedown')}
                            className="px-3.5 py-1.5 rounded-full bg-zinc-200 dark:bg-[#282828] text-rose-500 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Decline Takedown
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-[11px] font-extrabold uppercase text-zinc-500">
                            Delivery Logs ({loadingDeliveries ? 'Loading...' : deliveries.length})
                          </div>
                          {deliveries.slice(0, 5).map((d) => (
                            <div
                              key={d.id}
                              className="p-2 rounded-xl bg-white dark:bg-[#1E1E1E] text-[11px] flex flex-wrap justify-between gap-2"
                            >
                              <span>
                                <strong>{d.eventType}</strong> ({d.status}): {d.message}
                              </span>
                              <span className="font-mono-num text-zinc-400">{d.createdAtIso}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 3. STATEMENTS & RECONCILIATION */}
      {sectionTab === 'statements' && (
        <div className="space-y-5">
          <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="font-display text-base sm:text-lg font-extrabold">
                Import Distributor Royalty Statement (CSV) — Preview 80/20 Split
              </h3>
              <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                Preview computes integer minor-unit math (80% Artist / 20% KamweFlex). Duplicate statements are blocked by deterministic ID &amp; line hashes.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-bold mb-1">Distributor Name</label>
                <input
                  type="text"
                  value={stmtDistributorName}
                  onChange={(e) => setStmtDistributorName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Statement Period</label>
                <input
                  type="text"
                  value={stmtPeriod}
                  onChange={(e) => setStmtPeriod(e.target.value)}
                  placeholder="2026-Q3"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Currency</label>
                <select
                  value={stmtCurrency}
                  onChange={(e) => setStmtCurrency(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
                >
                  <option value="USD">USD</option>
                  <option value="NGN">NGN</option>
                  <option value="GBP">GBP</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Recognition Status</label>
                <select
                  value={stmtStatus}
                  onChange={(e) => setStmtStatus(e.target.value as RoyaltyRecognitionStatus)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
                >
                  <option value="estimated">estimated</option>
                  <option value="reported">reported (recommended)</option>
                  <option value="confirmed">confirmed</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">External Batch Ref</label>
                <input
                  type="text"
                  value={stmtBatchRef}
                  onChange={(e) => setStmtBatchRef(e.target.value)}
                  placeholder="Optional batch ref"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-mono-num"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[11px] font-bold">
                  CSV Statement Rows (grossMinor &amp; deductionsMinor in cents/kobo minor units)
                </label>
                <label className="px-3 py-1 rounded-full bg-zinc-100 dark:bg-[#242424] text-[11px] font-bold cursor-pointer">
                  Load .CSV File
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (!f) return;
                      const txt = await f.text();
                      setStmtCsvText(txt);
                    }}
                  />
                </label>
              </div>
              <textarea
                rows={5}
                value={stmtCsvText}
                onChange={(e) => setStmtCsvText(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#383838] text-xs font-mono-num"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={previewBusy}
                onClick={() => void handlePreviewStatement()}
                className="px-4 py-2 rounded-full bg-[#FFD000] hover:bg-[#FFE047] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {previewBusy ? 'Parsing...' : 'Preview 80/20 Split'}
              </button>
              <button
                type="button"
                disabled={commitBusy}
                onClick={() => void handleCommitStatement()}
                className="px-5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {commitBusy ? 'Committing...' : 'Commit Statement'}
              </button>
            </div>

            {previewResult && (
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-[#1DB954]/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-[#15803D] dark:text-[#1DB954]">
                    Preview Summary ({previewResult.summary.lineCount} lines,{' '}
                    {previewResult.summary.totalStreams.toLocaleString()} streams)
                  </span>
                  <div className="font-mono-num space-x-3">
                    <span>Net: {formatMinorMoney(previewResult.summary.netEligibleMinor, stmtCurrency)}</span>
                    <span className="text-[#15803D] dark:text-[#1DB954] font-bold">
                      80% Artist: {formatMinorMoney(previewResult.summary.artistShareMinor, stmtCurrency)}
                    </span>
                    <span className="text-[#B45309] dark:text-[#FFD000] font-bold">
                      20% KamweFlex: {formatMinorMoney(previewResult.summary.kamweflexCommissionMinor, stmtCurrency)}
                    </span>
                  </div>
                </div>
                <div className="max-h-48 overflow-y-auto text-[11px] space-y-1">
                  {previewResult.lines.map((l, idx) => (
                    <div key={idx} className="flex justify-between gap-2 py-1 border-b border-zinc-200/50 dark:border-[#282828]">
                      <span className="truncate">
                        {l.releaseTitle} ({l.artistName}) • {l.platformName}
                      </span>
                      <span className="font-mono-num shrink-0">
                        Artist {formatMinorMoney(l.artistShareMinor, l.currency)} / Fee{' '}
                        {formatMinorMoney(l.kamweflexCommissionMinor, l.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Statements & Reconciliation List */}
          <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-3">
            <h3 className="font-display text-base font-extrabold">
              Imported Statements &amp; Cash Reconciliation ({statements.length} batches • {lines.length} DSP lines)
            </h3>
            {statements.length === 0 ? (
              <p className="text-xs text-zinc-500">No royalty statements imported yet.</p>
            ) : (
              <div className="space-y-3">
                {statements.map((st) => (
                  <div
                    key={st.id}
                    className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-extrabold text-sm text-zinc-900 dark:text-white">
                          {st.distributorName} — {st.statementPeriod}
                        </span>
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-zinc-200 dark:bg-[#242424] text-[10px] font-extrabold uppercase">
                          {st.status}
                        </span>
                      </div>
                      <div className="font-mono-num space-x-3">
                        <span>Net: {formatMinorMoney(st.netEligibleMinor, st.currency)}</span>
                        <span className="text-[#15803D] dark:text-[#1DB954] font-bold">
                          80%: {formatMinorMoney(st.artistShareMinor, st.currency)}
                        </span>
                        <span className="text-[#B45309] dark:text-[#FFD000] font-bold">
                          20%: {formatMinorMoney(st.kamweflexCommissionMinor, st.currency)}
                        </span>
                      </div>
                    </div>

                    {st.status === 'reconciled' ? (
                      <div className="text-[11px] text-[#15803D] dark:text-[#1DB954] font-bold">
                        Reconciled • Payment Ref: {st.paymentConfirmedRef} • {st.reconciledAtIso}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={reconcileRefs[st.id] || ''}
                          onChange={(e) =>
                            setReconcileRefs((prev) => ({ ...prev, [st.id]: e.target.value }))
                          }
                          placeholder="Distributor wire / settlement confirmation reference..."
                          className="flex-1 min-w-[220px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-mono-num"
                        />
                        <button
                          type="button"
                          disabled={reconcilingId === st.id}
                          onClick={() => void handleReconcileStatement(st.id)}
                          className="px-4 py-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          {reconcilingId === st.id
                            ? 'Reconciling...'
                            : 'Confirm & Reconcile (Release 80% / Recognize 20%)'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. EXTERNAL PAYOUTS QUEUE */}
      {sectionTab === 'payouts' && (
        <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4">
          <h3 className="font-display text-base sm:text-lg font-extrabold">
            External Royalty Payout Queue ({payouts.length})
          </h3>
          {payouts.length === 0 ? (
            <p className="text-xs text-zinc-500 py-6 text-center">
              No external royalty payout requests queued.
            </p>
          ) : (
            <div className="space-y-3">
              {payouts.map((p) => {
                const busy = payoutBusyId === p.id;
                return (
                  <div
                    key={p.id}
                    className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-sm text-zinc-900 dark:text-white">
                            {p.artistName}
                          </span>
                          <span className="font-mono-num font-black text-sm text-[#15803D] dark:text-[#1DB954]">
                            {formatMinorMoney(p.amountMinor, p.currency)}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-zinc-200 dark:bg-[#242424] text-[10px] font-extrabold uppercase">
                            {p.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          Method: {p.payoutMethod} • Destination: {p.payoutDestination}
                        </div>
                        {p.providerReference && (
                          <div className="text-[11px] font-mono-num text-[#15803D] dark:text-[#1DB954]">
                            Provider Ref: {p.providerReference}
                          </div>
                        )}
                      </div>
                      <div className="text-[10px] font-mono-num text-zinc-400">
                        Requested: {p.requestedAtIso}
                      </div>
                    </div>

                    {p.status !== 'paid' && p.status !== 'reversed' && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200/70 dark:border-[#282828]">
                        <input
                          type="text"
                          value={payoutRefs[p.id] || ''}
                          onChange={(e) =>
                            setPayoutRefs((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          placeholder="Transfer ref / failure reason..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-mono-num"
                        />
                        {p.status === 'pending' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handlePayoutReviewAction(p.id, 'approve')}
                            className="px-3 py-1.5 rounded-full bg-sky-500 text-white font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            Approve
                          </button>
                        )}
                        {p.currency === 'NGN' && p.payoutMethod === 'paystack_bank' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handlePayoutReviewAction(p.id, 'disburse_paystack')}
                            className="px-3 py-1.5 rounded-full bg-[#1DB954] text-[#050505] font-extrabold cursor-pointer disabled:opacity-50"
                          >
                            Disburse via Paystack (NGN)
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePayoutReviewAction(p.id, 'mark_paid')}
                          className="px-3 py-1.5 rounded-full bg-[#1DB954]/20 text-[#15803D] dark:text-[#1DB954] font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          Mark Paid
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePayoutReviewAction(p.id, 'mark_failed')}
                          className="px-3 py-1.5 rounded-full bg-rose-500/15 text-rose-500 font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          Mark Failed
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePayoutReviewAction(p.id, 'reverse')}
                          className="px-3 py-1.5 rounded-full bg-zinc-200 dark:bg-[#282828] font-bold cursor-pointer disabled:opacity-50"
                        >
                          Reverse to Balance
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 5. PARTNER INTEGRATION STATUS */}
      {sectionTab === 'partners' && (
        <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-5">
          <div className="space-y-1">
            <h3 className="font-display text-base sm:text-lg font-extrabold">
              Connected Distribution Partner &amp; Server Integration Status
            </h3>
            <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
              Secrets remain strictly in server environment variables; only non-sensitive partner metadata and boolean capability flags appear here.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              { label: 'DDEX Standard', ok: true, val: integrations?.ddexVersion || 'ERN 4.3' },
              {
                label: 'Aggregator Webhook URL',
                ok: Boolean(integrations?.hasAggregatorWebhook),
                val: integrations?.hasAggregatorWebhook ? 'Configured' : 'Not Set',
              },
              {
                label: 'Webhook HMAC Secret',
                ok: Boolean(integrations?.hasWebhookSecret),
                val: integrations?.hasWebhookSecret ? 'Configured' : 'Not Set',
              },
              {
                label: 'Spotify / YouTube Discovery',
                ok: Boolean(integrations?.hasSpotifyApi || integrations?.hasYouTubeApi),
                val: `${integrations?.hasSpotifyApi ? 'Spotify ' : ''}${
                  integrations?.hasYouTubeApi ? 'YouTube' : ''
                }`.trim() || 'Public APIs',
              },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]"
              >
                <div className="text-[10px] uppercase text-zinc-500 font-bold">{item.label}</div>
                <div
                  className={`mt-1 font-extrabold ${
                    item.ok ? 'text-[#15803D] dark:text-[#1DB954]' : 'text-amber-500'
                  }`}
                >
                  {item.val}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleSavePartner} className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-200 dark:border-[#282828]">
            <div>
              <label className="block text-xs font-bold mb-1">Primary Distributor Name</label>
              <input
                type="text"
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Provider Protocol</label>
              <select
                value={partnerType}
                onChange={(e) => setPartnerType(e.target.value as typeof partnerType)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
              >
                <option value="aggregator_webhook">aggregator_webhook</option>
                <option value="ddex_sftp">ddex_sftp</option>
                <option value="direct_dsp">direct_dsp</option>
                <option value="manual_reporting">manual_reporting</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Environment</label>
              <select
                value={partnerEnv}
                onChange={(e) => setPartnerEnv(e.target.value as typeof partnerEnv)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
              >
                <option value="sandbox">sandbox</option>
                <option value="production">production</option>
              </select>
            </div>
            <div className="flex items-center gap-4 pt-4 text-xs font-bold">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={partnerEnabled}
                  onChange={(e) => setPartnerEnabled(e.target.checked)}
                  className="accent-[#1DB954]"
                />
                <span>Partner Enabled</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={partnerConnected}
                  onChange={(e) => setPartnerConnected(e.target.checked)}
                  className="accent-[#1DB954]"
                />
                <span>Connected</span>
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">Operational Notes</label>
              <input
                type="text"
                value={partnerNotes}
                onChange={(e) => setPartnerNotes(e.target.value)}
                placeholder="Notes regarding partner contract or SLA..."
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={savingPartner}
                className="px-5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {savingPartner ? 'Saving...' : 'Save Partner Metadata'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 6. THRESHOLDS & ADJUSTMENTS */}
      {sectionTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form
            onSubmit={handleSaveThresholdSettings}
            className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4"
          >
            <h3 className="font-display text-base font-extrabold">
              Multi-Currency Minimum Payout Thresholds &amp; Policies (Contract v{settings?.currentAgreementVersion || '2026.1'})
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {['USD', 'NGN', 'GBP', 'EUR'].map((cur) => (
                <div key={cur}>
                  <label className="block text-xs font-bold mb-1">
                    Min Threshold ({cur})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    value={thresholdDrafts[cur] ?? '20.00'}
                    onChange={(e) =>
                      setThresholdDrafts((prev) => ({ ...prev, [cur]: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-mono-num font-bold"
                  />
                </div>
              ))}
            </div>
            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireAdminApproval}
                  onChange={(e) => setRequireAdminApproval(e.target.checked)}
                  className="accent-[#1DB954]"
                />
                <span>Require Admin approval for external royalty payouts</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireAgreement}
                  onChange={(e) => setRequireAgreement(e.target.checked)}
                  className="accent-[#1DB954]"
                />
                <span>Require signed Distribution Agreement v2026.1 before dispatch</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireApprovedTrack}
                  onChange={(e) => setRequireApprovedTrack(e.target.checked)}
                  className="accent-[#1DB954]"
                />
                <span>Require track moderation approval before external distribution</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="px-5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {savingSettings ? 'Saving...' : 'Save Royalty Thresholds & Rules'}
            </button>
          </form>

          <form
            onSubmit={handleSubmitAdjustment}
            className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4"
          >
            <h3 className="font-display text-base font-extrabold">
              Manual External Royalty Balance Adjustment (Audit-Logged)
            </h3>
            <p className="text-xs text-zinc-500">
              Applies a signed audit entry to an artist&apos;s Available External Royalty balance (positive credit or negative clawback).
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">Select Artist</label>
                <select
                  value={adjArtistId}
                  onChange={(e) => setAdjArtistId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
                >
                  <option value="">Choose artist account...</option>
                  {users
                    .filter((u) => u.role === 'artist' || u.role === 'admin')
                    .map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.stageName || u.displayName} ({u.uid.slice(0, 8)})
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Currency</label>
                  <select
                    value={adjCurrency}
                    onChange={(e) => setAdjCurrency(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
                  >
                    <option value="USD">USD</option>
                    <option value="NGN">NGN</option>
                    <option value="GBP">GBP</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Amount (+/- Major)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={adjAmountMajor}
                    onChange={(e) => setAdjAmountMajor(e.target.value)}
                    placeholder="e.g. 25.00 or -10.00"
                    required
                    className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Audit Reason</label>
                <input
                  type="text"
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="Distributor retroactive adjustment / dispute resolution..."
                  required
                  className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={adjBusy}
                className="px-5 py-2 rounded-full bg-[#FFD000] hover:bg-[#FFE047] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {adjBusy ? 'Recording...' : 'Record Royalty Adjustment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};

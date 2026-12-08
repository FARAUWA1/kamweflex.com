import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  BadgeCheck,
  Banknote,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Globe,
  RefreshCw,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import {
  fetchPaystackBankDirectory,
  PaystackBankOption,
  resolveNigerianBankAccount,
} from '../services/paymentGateway';
import {
  OFFICIAL_DISTRIBUTION_ARTIST_SHARE_PCT,
  OFFICIAL_DISTRIBUTION_COMMISSION_PCT,
  RoyaltyBalanceRecord,
  RoyaltyEconomySettings,
  RoyaltyPayoutRecord,
  RoyaltyStatementLineRecord,
  RoyaltyTransactionRecord,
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

interface RoyaltySummaryApiResponse {
  ok: boolean;
  error?: string;
  settings?: RoyaltyEconomySettings;
  balances?: RoyaltyBalanceRecord[];
  lines?: RoyaltyStatementLineRecord[];
  transactions?: RoyaltyTransactionRecord[];
  payouts?: RoyaltyPayoutRecord[];
}

export const ArtistExternalRoyaltiesPanel: React.FC<{ artistId?: string }> = ({ artistId }) => {
  const { currentProfile, privateInfo, getAuthHeadersForApi, pushToast } = usePlatform();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<RoyaltyEconomySettings | null>(null);
  const [balances, setBalances] = useState<RoyaltyBalanceRecord[]>([]);
  const [lines, setLines] = useState<RoyaltyStatementLineRecord[]>([]);
  const [transactions, setTransactions] = useState<RoyaltyTransactionRecord[]>([]);
  const [payouts, setPayouts] = useState<RoyaltyPayoutRecord[]>([]);

  const [selectedCurrency, setSelectedCurrency] = useState<string>('USD');
  const [activeSubView, setActiveSubView] = useState<'statements' | 'ledger' | 'payouts'>('statements');
  const [exportingCsv, setExportingCsv] = useState(false);

  // Payout modal state
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawCurrency, setWithdrawCurrency] = useState<string>('USD');
  const [withdrawAmountMajor, setWithdrawAmountMajor] = useState<string>('');
  const [withdrawMethod, setWithdrawMethod] = useState<'paystack_bank' | 'international_wire' | 'manual_verified'>('international_wire');
  const [banks, setBanks] = useState<PaystackBankOption[]>([]);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [selectedBankCode, setSelectedBankCode] = useState('');
  const [selectedBankName, setSelectedBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [resolvingAccount, setResolvingAccount] = useState(false);
  const [wireDestination, setWireDestination] = useState('');
  const [submittingPayout, setSubmittingPayout] = useState(false);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers = await getAuthHeadersForApi();
      const qs = artistId ? `?artistId=${encodeURIComponent(artistId)}` : '';
      const resp = await fetch(resolveApiUrl(`/api/royalties/summary${qs}`), { headers });
      const json = (await resp.json().catch(() => null)) as RoyaltySummaryApiResponse | null;
      if (!resp.ok || !json?.ok) {
        throw new Error(json?.error || 'Could not load external royalties summary.');
      }
      setSettings(json.settings || null);
      const nextBalances = Array.isArray(json.balances) ? json.balances : [];
      setBalances(nextBalances);
      setLines(Array.isArray(json.lines) ? json.lines : []);
      setTransactions(Array.isArray(json.transactions) ? json.transactions : []);
      setPayouts(Array.isArray(json.payouts) ? json.payouts : []);

      if (nextBalances.length > 0 && !nextBalances.some((b) => b.currency === selectedCurrency)) {
        const preferred = nextBalances.find((b) => (b.availableMinor || 0) > 0) || nextBalances[0];
        if (preferred?.currency) setSelectedCurrency(preferred.currency);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load external royalties.');
    } finally {
      setLoading(false);
    }
  }, [artistId, getAuthHeadersForApi, selectedCurrency]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const currencyOptions = useMemo(() => {
    const set = new Set<string>(settings?.supportedPayoutCurrencies || ['USD', 'NGN', 'GBP', 'EUR']);
    balances.forEach((b) => {
      if (b.currency) set.add(b.currency.toUpperCase());
    });
    return Array.from(set);
  }, [settings, balances]);

  const activeBalance = useMemo<RoyaltyBalanceRecord>(() => {
    const found = balances.find((b) => b.currency.toUpperCase() === selectedCurrency.toUpperCase());
    if (found) return found;
    return {
      id: `${artistId || currentProfile?.uid || 'me'}_${selectedCurrency}`,
      artistId: artistId || currentProfile?.uid || '',
      currency: selectedCurrency,
      estimatedMinor: 0,
      reportedMinor: 0,
      confirmedMinor: 0,
      availableMinor: 0,
      reservedMinor: 0,
      paidOutMinor: 0,
      totalGrossReportedMinor: 0,
      totalArtistEntitlementMinor: 0,
      totalKamweflexCommissionMinor: 0,
      updatedAtIso: new Date().toISOString(),
    };
  }, [balances, selectedCurrency, artistId, currentProfile?.uid]);

  const minThresholdMinor = useMemo(() => {
    return Number(settings?.minWithdrawalMinorByCurrency?.[selectedCurrency] ?? (selectedCurrency === 'NGN' ? 1000000 : 2000));
  }, [settings, selectedCurrency]);

  const progressPct = useMemo(() => {
    if (minThresholdMinor <= 0) return 100;
    return Math.min(100, Math.round(((activeBalance.availableMinor || 0) / minThresholdMinor) * 100));
  }, [activeBalance.availableMinor, minThresholdMinor]);

  const canRequestWithdrawal = (activeBalance.availableMinor || 0) >= minThresholdMinor;

  const openWithdrawModalForCurrency = async (cur: string) => {
    const upper = cur.toUpperCase();
    const bal = balances.find((b) => b.currency.toUpperCase() === upper);
    const avail = Number(bal?.availableMinor || 0);
    setWithdrawCurrency(upper);
    setWithdrawAmountMajor(avail > 0 ? (avail / 100).toFixed(2) : '');
    if (upper === 'NGN') {
      setWithdrawMethod('paystack_bank');
      if (privateInfo?.bankName) setSelectedBankName(privateInfo.bankName);
      if (privateInfo?.accountNumber) setAccountNumber(privateInfo.accountNumber);
      if (privateInfo?.accountName) setAccountName(privateInfo.accountName);
      if (banks.length === 0) {
        setLoadingBanks(true);
        try {
          const dir = await fetchPaystackBankDirectory();
          setBanks(dir.banks);
          if (privateInfo?.bankName) {
            const matched = dir.banks.find(
              (b) => b.name.toLowerCase() === privateInfo.bankName?.toLowerCase()
            );
            if (matched) setSelectedBankCode(matched.code);
          }
        } catch {
          // ignore fallback
        } finally {
          setLoadingBanks(false);
        }
      } else if (privateInfo?.bankName) {
        const matched = banks.find(
          (b) => b.name.toLowerCase() === privateInfo.bankName?.toLowerCase()
        );
        if (matched) setSelectedBankCode(matched.code);
      }
    } else {
      setWithdrawMethod('international_wire');
    }
    setShowWithdrawModal(true);
  };

  const handleResolveNgnAccount = async () => {
    if (!/^\d{10}$/.test(accountNumber.replace(/\D/g, '')) || !selectedBankCode) {
      pushToast('Enter a 10-digit NUBAN account number and select a Nigerian bank.', 'error');
      return;
    }
    setResolvingAccount(true);
    try {
      const res = await resolveNigerianBankAccount(accountNumber, selectedBankCode);
      if (res.ok) {
        setAccountName(res.accountName);
        pushToast(`Verified account: ${res.accountName}`, 'success');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Account verification failed.', 'error');
    } finally {
      setResolvingAccount(false);
    }
  };

  const handleSubmitWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = Math.round((Number(withdrawAmountMajor) || 0) * 100);
    if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
      pushToast('Enter a valid withdrawal amount.', 'error');
      return;
    }
    if (withdrawMethod === 'paystack_bank' && withdrawCurrency !== 'NGN') {
      pushToast('Paystack Bank Transfer supports NGN only. Choose International Wire or Manual Verified for USD/GBP/EUR.', 'error');
      return;
    }

    setSubmittingPayout(true);
    try {
      const headers = await getAuthHeadersForApi();
      const bodyPayload =
        withdrawMethod === 'paystack_bank'
          ? {
              currency: withdrawCurrency,
              amountMinor,
              payoutMethod: withdrawMethod,
              bankName: selectedBankName,
              bankCode: selectedBankCode,
              accountNumber: accountNumber.replace(/\D/g, ''),
              accountName,
            }
          : {
              currency: withdrawCurrency,
              amountMinor,
              payoutMethod: withdrawMethod,
              payoutDestination: wireDestination.trim(),
            };

      const resp = await fetch(resolveApiUrl('/api/royalties/payouts/request'), {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyPayload),
      });
      const json = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!resp.ok || !json?.ok) {
        pushToast(json?.error || 'Could not submit external royalty payout request.', 'error');
        return;
      }
      pushToast('External royalty withdrawal submitted for verification.', 'success');
      setShowWithdrawModal(false);
      await loadSummary();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Withdrawal request failed.', 'error');
    } finally {
      setSubmittingPayout(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const headers = await getAuthHeadersForApi();
      const qs = new URLSearchParams({ format: 'csv' });
      if (artistId) qs.set('artistId', artistId);
      const resp = await fetch(resolveApiUrl(`/api/royalties/summary?${qs.toString()}`), { headers });
      if (!resp.ok) {
        pushToast('Failed to download CSV royalty statement.', 'error');
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kamweflex-external-royalties-${selectedCurrency.toLowerCase()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast('External royalty CSV report downloaded.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'CSV export failed.', 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  return (
    <section className="space-y-5">
      {/* Header Banner: Official 80/20 Split & Strict Separation Notice */}
      <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#15803D] dark:text-[#1DB954] text-[11px] font-extrabold uppercase tracking-wider">
                <Globe className="w-3.5 h-3.5" />
                <span>External Store Royalties</span>
              </span>
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFD000]/15 border border-[#FFD000]/40 text-[#B45309] dark:text-[#FFD000] text-[11px] font-extrabold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verified Store Settlements</span>
              </span>
            </div>
            <h3 className="font-display text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
              External Music Store Royalty Ledger
            </h3>
            <p className="text-xs text-zinc-500 dark:text-[#B3B3B3] max-w-2xl leading-relaxed">
              Tracks verified streaming royalties reported and settled from connected global platforms (Spotify, Apple Music, YouTube Music, Audiomack, Boomplay &amp; more).{' '}
              <strong className="text-zinc-800 dark:text-white">
                Tracked separately from your KM Coin wallet balance.
              </strong>{' '}
              Balances become available for payout once store settlements clear.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              disabled={exportingCsv}
              className="px-4 py-2 rounded-full bg-[#EAEAEA] hover:bg-[#E0E0E0] dark:bg-[#242424] dark:hover:bg-[#303030] border border-zinc-300 dark:border-[#383838] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#15803D] dark:text-[#1DB954]" />
              <span>{exportingCsv ? 'Exporting...' : 'Export CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadSummary()}
              disabled={loading}
              className="px-4 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Currency Switcher & Threshold Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-zinc-200 dark:border-[#282828]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase text-zinc-500 dark:text-[#B3B3B3] mr-1">
              Currency:
            </span>
            {currencyOptions.map((cur) => {
              const isSelected = cur === selectedCurrency;
              const bal = balances.find((b) => b.currency.toUpperCase() === cur);
              return (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setSelectedCurrency(cur)}
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#1DB954] text-[#050505]'
                      : 'bg-zinc-100 dark:bg-[#242424] text-zinc-700 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {cur}
                  {bal && (bal.availableMinor > 0 || bal.reportedMinor > 0)
                    ? ` (${formatMinorMoney(bal.availableMinor || 0, cur)})`
                    : ''}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!canRequestWithdrawal}
            onClick={() => void openWithdrawModalForCurrency(selectedCurrency)}
            className="px-4 py-2 rounded-full bg-[#FFD000] hover:bg-[#FFE047] disabled:bg-zinc-200 dark:disabled:bg-[#282828] text-[#050505] disabled:text-zinc-400 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            <Banknote className="w-4 h-4" />
            <span>Withdraw {selectedCurrency} Royalties</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Multi-State Recognition KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          {
            label: 'Estimated',
            value: formatMinorMoney(activeBalance.estimatedMinor || 0, selectedCurrency),
            sub: 'Awaiting statement',
            tone: 'text-zinc-700 dark:text-zinc-200',
          },
          {
            label: 'Reported',
            value: formatMinorMoney(activeBalance.reportedMinor || 0, selectedCurrency),
            sub: '80% share pending cash',
            tone: 'text-amber-600 dark:text-[#FFD000]',
          },
          {
            label: 'Confirmed',
            value: formatMinorMoney(activeBalance.confirmedMinor || 0, selectedCurrency),
            sub: 'Verified statement',
            tone: 'text-sky-600 dark:text-sky-400',
          },
          {
            label: 'Available',
            value: formatMinorMoney(activeBalance.availableMinor || 0, selectedCurrency),
            sub: 'Reconciled & withdrawable',
            tone: 'text-[#15803D] dark:text-[#1DB954]',
          },
          {
            label: 'Reserved',
            value: formatMinorMoney(activeBalance.reservedMinor || 0, selectedCurrency),
            sub: 'In payout review',
            tone: 'text-purple-600 dark:text-purple-400',
          },
          {
            label: 'Paid Out',
            value: formatMinorMoney(activeBalance.paidOutMinor || 0, selectedCurrency),
            sub: 'Settled to artist',
            tone: 'text-zinc-900 dark:text-white',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-3.5 space-y-1 shadow-sm"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-[#B3B3B3]">
              {card.label}
            </div>
            <div className={`font-mono-num text-base sm:text-lg font-black ${card.tone}`}>
              {card.value}
            </div>
            <div className="text-[10px] text-zinc-400 dark:text-[#8E8E8E]">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Payout Threshold Meter */}
      <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-4 sm:p-5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-bold text-zinc-800 dark:text-white inline-flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-[#1DB954]" />
            <span>
              {selectedCurrency} Minimum Payout Threshold:{' '}
              <span className="font-mono-num text-[#15803D] dark:text-[#1DB954]">
                {formatMinorMoney(minThresholdMinor, selectedCurrency)}
              </span>
            </span>
          </div>
          <span className="font-mono-num font-bold text-zinc-500 dark:text-[#B3B3B3]">
            {formatMinorMoney(activeBalance.availableMinor || 0, selectedCurrency)} /{' '}
            {formatMinorMoney(minThresholdMinor, selectedCurrency)} ({progressPct}%)
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-zinc-200 dark:bg-[#282828] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#1DB954] transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <p className="text-[11px] text-zinc-500 dark:text-[#B3B3B3]">
          {canRequestWithdrawal
            ? `Threshold met! You can withdraw up to ${formatMinorMoney(activeBalance.availableMinor || 0, selectedCurrency)} via ${
                selectedCurrency === 'NGN'
                  ? 'Paystack Bank Transfer (NGN) or Manual Verified Settlement'
                  : 'International Wire / Manual Verified Settlement'
              }.`
            : `Reported and Estimated royalties stay locked until KamweFlex reconciles actual payment from the distributor. Withdrawals unlock once your reconciled Available balance reaches ${formatMinorMoney(
                minThresholdMinor,
                selectedCurrency
              )}.`}
        </p>
      </div>

      {/* Sub-Navigation: Statement Lines | Ledger | Payout History */}
      <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 dark:border-[#282828] pb-3">
          {[
            { id: 'statements', label: `DSP Statement Lines (${lines.length})` },
            { id: 'ledger', label: `Immutable Ledger (${transactions.length})` },
            { id: 'payouts', label: `External Payouts (${payouts.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubView(tab.id as 'statements' | 'ledger' | 'payouts')}
              className={`px-4 py-1.5 rounded-full text-xs font-extrabold cursor-pointer transition-colors ${
                activeSubView === tab.id
                  ? 'bg-[#1DB954] text-[#050505]'
                  : 'bg-zinc-100 dark:bg-[#242424] text-zinc-700 dark:text-[#B3B3B3] hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeSubView === 'statements' && (
          <div className="overflow-x-auto">
            {lines.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <FileSpreadsheet className="w-8 h-8 text-zinc-400 mx-auto" />
                <p className="text-xs font-bold text-zinc-600 dark:text-[#B3B3B3]">
                  No external distributor royalty statements imported for your catalog yet.
                </p>
                <p className="text-[11px] text-zinc-400">
                  Once external DSPs report earnings via your distributor, every 80/20 line item appears here.
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-[#282828] text-[10px] uppercase text-zinc-500 dark:text-[#B3B3B3]">
                    <th className="py-2.5 pr-3">Release / ISRC</th>
                    <th className="py-2.5 px-2">DSP / Territory</th>
                    <th className="py-2.5 px-2 text-right">Streams</th>
                    <th className="py-2.5 px-2 text-right">Net Eligible</th>
                    <th className="py-2.5 px-2 text-right">Your 80%</th>
                    <th className="py-2.5 px-2 text-right">KamweFlex 20%</th>
                    <th className="py-2.5 pl-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-[#282828]">
                  {lines.map((line) => (
                    <tr key={line.id} className="hover:bg-zinc-50 dark:hover:bg-[#202020]">
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-zinc-900 dark:text-white truncate max-w-[200px]">
                          {line.releaseTitle}
                        </div>
                        <div className="text-[10px] font-mono-num text-zinc-500">
                          {line.isrc || line.trackId}
                        </div>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                          {line.platformName}
                        </div>
                        <div className="text-[10px] text-zinc-500">{line.territory || 'GLOBAL'}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num">
                        {Number(line.streams || 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num">
                        {formatMinorMoney(line.netEligibleMinor || 0, line.currency)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num font-extrabold text-[#15803D] dark:text-[#1DB954]">
                        {formatMinorMoney(line.artistShareMinor || 0, line.currency)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-zinc-500 dark:text-[#B3B3B3]">
                        {formatMinorMoney(line.kamweflexCommissionMinor || 0, line.currency)}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            line.recognitionStatus === 'reconciled'
                              ? 'bg-[#1DB954]/15 text-[#15803D] dark:text-[#1DB954]'
                              : line.recognitionStatus === 'confirmed'
                              ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                              : 'bg-amber-500/15 text-amber-700 dark:text-[#FFD000]'
                          }`}
                        >
                          {line.recognitionStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeSubView === 'ledger' && (
          <div className="space-y-2">
            {transactions.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500 dark:text-[#B3B3B3]">
                No external royalty ledger entries recorded yet.
              </p>
            ) : (
              transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-zinc-900 dark:text-white uppercase text-[11px]">
                        {tx.entryType.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[10px] font-mono-num text-zinc-500">{tx.reference}</span>
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-[#B3B3B3]">{tx.description}</p>
                    <p className="text-[10px] text-zinc-400 font-mono-num">{tx.createdAtIso}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono-num font-black text-sm ${
                        tx.amountMinor >= 0
                          ? 'text-[#15803D] dark:text-[#1DB954]'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.amountMinor >= 0 ? '+' : ''}
                      {formatMinorMoney(tx.amountMinor, tx.currency)}
                    </div>
                    <div className="text-[10px] uppercase font-bold text-zinc-400">
                      {tx.recognitionStatus}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeSubView === 'payouts' && (
          <div className="space-y-2.5">
            {payouts.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500 dark:text-[#B3B3B3]">
                No external royalty withdrawals requested yet.
              </p>
            ) : (
              payouts.map((p) => (
                <div
                  key={p.id}
                  className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num font-black text-sm text-zinc-900 dark:text-white">
                        {formatMinorMoney(p.amountMinor, p.currency)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          p.status === 'paid'
                            ? 'bg-[#1DB954]/15 text-[#15803D] dark:text-[#1DB954]'
                            : p.status === 'failed' || p.status === 'reversed'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : 'bg-amber-500/15 text-amber-700 dark:text-[#FFD000]'
                        }`}
                      >
                        {p.status}
                      </span>
                      <span className="text-[10px] font-bold uppercase text-zinc-500">
                        {p.payoutMethod.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-[#B3B3B3] truncate">
                      {p.payoutDestination}
                    </p>
                    {p.providerReference && (
                      <p className="text-[10px] font-mono-num text-[#15803D] dark:text-[#1DB954]">
                        Ref: {p.providerReference}
                      </p>
                    )}
                    {p.failureReason && (
                      <p className="text-[10px] text-rose-500">{p.failureReason}</p>
                    )}
                  </div>
                  <div className="text-right text-[10px] text-zinc-400 font-mono-num shrink-0">
                    <div>Requested: {p.requestedAtIso}</div>
                    {p.paidAtIso && <div>Paid: {p.paidAtIso}</div>}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Withdraw External Royalties Modal */}
      {showWithdrawModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !submittingPayout && setShowWithdrawModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-display text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white">
                  Withdraw External DSP Royalties ({withdrawCurrency})
                </h4>
                <p className="text-xs text-zinc-500 dark:text-[#B3B3B3]">
                  Available Reconciled Balance:{' '}
                  <strong className="text-[#15803D] dark:text-[#1DB954]">
                    {formatMinorMoney(activeBalance.availableMinor || 0, withdrawCurrency)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => !submittingPayout && setShowWithdrawModal(false)}
                className="p-1.5 rounded-full bg-zinc-100 dark:bg-[#282828] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitWithdrawal} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold mb-1">Amount ({withdrawCurrency})</label>
                <input
                  type="number"
                  step="0.01"
                  min={(minThresholdMinor / 100).toFixed(2)}
                  value={withdrawAmountMajor}
                  onChange={(e) => setWithdrawAmountMajor(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-sm font-mono-num font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Payout Method</label>
                <select
                  value={withdrawMethod}
                  onChange={(e) =>
                    setWithdrawMethod(
                      e.target.value as 'paystack_bank' | 'international_wire' | 'manual_verified'
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs sm:text-sm font-bold"
                >
                  {withdrawCurrency === 'NGN' && (
                    <option value="paystack_bank">Paystack Nigerian Bank Transfer (NGN Only)</option>
                  )}
                  <option value="international_wire">International Wire / Bank Settlement</option>
                  <option value="manual_verified">Manual Verified Settlement</option>
                </select>
                {withdrawCurrency !== 'NGN' && (
                  <p className="text-[11px] text-zinc-500 dark:text-[#B3B3B3] mt-1">
                    Paystack Bank Transfers support NGN only. {withdrawCurrency} balances settle via verified international wire or manual administration.
                  </p>
                )}
              </div>

              {withdrawMethod === 'paystack_bank' && withdrawCurrency === 'NGN' ? (
                <div className="space-y-3 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828]">
                  <div>
                    <label className="block text-xs font-bold mb-1">Nigerian Bank</label>
                    <select
                      value={selectedBankCode}
                      onChange={(e) => {
                        const code = e.target.value;
                        setSelectedBankCode(code);
                        const match = banks.find((b) => b.code === code);
                        setSelectedBankName(match?.name || '');
                      }}
                      required
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
                    >
                      <option value="">
                        {loadingBanks ? 'Loading Nigerian banks...' : 'Select Bank'}
                      </option>
                      {banks.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold mb-1">10-Digit NUBAN Account</label>
                      <input
                        type="text"
                        maxLength={10}
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                        placeholder="0123456789"
                        required
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-mono-num"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => void handleResolveNgnAccount()}
                        disabled={resolvingAccount}
                        className="w-full py-2 px-3 rounded-xl bg-[#1DB954] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {resolvingAccount ? 'Verifying...' : 'Verify Name'}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Verified Account Name</label>
                    <input
                      type="text"
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      placeholder="Account holder full name"
                      required
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs font-bold"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Verified Payout Destination (IBAN / SWIFT / Bank / Beneficiary Name)
                  </label>
                  <textarea
                    rows={3}
                    value={wireDestination}
                    onChange={(e) => setWireDestination(e.target.value)}
                    placeholder="Beneficiary Name, Bank Name, SWIFT/BIC, IBAN or Routing + Account Number"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#242424] border border-zinc-200 dark:border-[#383838] text-xs"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={submittingPayout}
                  onClick={() => setShowWithdrawModal(false)}
                  className="px-4 py-2 rounded-full bg-zinc-100 dark:bg-[#282828] text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPayout}
                  className="px-5 py-2 rounded-full bg-[#1DB954] hover:bg-[#1ED760] text-[#050505] text-xs font-extrabold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <BadgeCheck className="w-4 h-4" />
                  <span>{submittingPayout ? 'Submitting...' : 'Submit Royalty Payout'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};

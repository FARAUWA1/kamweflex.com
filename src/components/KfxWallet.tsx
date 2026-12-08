import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Database,
  ExternalLink,
  HelpCircle,
  Landmark,
  RefreshCw,
  Search,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db, logFirestoreListenerWarning } from '../firebase';
import { registerFirestoreListener, trackFirestoreRead } from '../utils/firestoreDiagnostics';
import { extractItemEpochMs, usePlatform } from '../context/PlatformContext';
import {
  FALLBACK_NIGERIAN_BANKS,
  fetchPaystackBankDirectory,
  findMatchingNigerianBank,
  pollPaystackTransactionStatus,
  resolveNigerianBankAccount,
} from '../services/paymentGateway';
import {
  OperationType,
  TransactionRecord,
  formatNairaFromCoins,
  nairaToCoins,
} from '../types';

interface KfxWalletProps {
  /** Optional target user UID (e.g. when Admin inspects an Artist's Hub). Defaults to signed-in user. */
  targetUserId?: string;
  targetUserName?: string;
  /** Compact mode when rendered inside a modal */
  compact?: boolean;
  /** Force opening either 'deposit' or 'withdraw' form when triggered by parent buttons */
  initialAction?: 'deposit' | 'withdraw';
  actionTrigger?: number;
}

function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'object' && ts !== null) {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

function formatTxTimestamp(ts: unknown): string {
  const ms = getTimestampMillis(ts);
  if (!ms) return 'Recent • Synced';
  return new Intl.DateTimeFormat('en-NG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export const KfxWallet: React.FC<KfxWalletProps> = ({
  targetUserId,
  targetUserName,
  compact = false,
  initialAction,
  actionTrigger,
}) => {
  const {
    firebaseUser,
    currentProfile,
    privateInfo,
    isAdmin,
    isSuperAdmin,
    users,
    transactions: contextTransactions,
    masterControls,
    coinEconomy,
    createPaystackDeposit,
    verifyAndRecordPaystackDeposit,
    requestBankWithdrawal,
    setShowAuthModal,
    openHelpDoc,
    pushToast,
  } = usePlatform();

  const resolvedUserId = targetUserId || currentProfile?.uid || firebaseUser?.uid || '';
  const fallbackUser = useMemo(
    () => users.find((u) => u.uid === resolvedUserId) || currentProfile,
    [users, resolvedUserId, currentProfile]
  );

  // Direct Firestore state for KFX Wallet balance & user-scoped transactions
  const [firestoreCoins, setFirestoreCoins] = useState<number | null>(null);
  const [firestoreNonWithdrawableCoins, setFirestoreNonWithdrawableCoins] = useState<number | null>(null);
  const [firestoreTransactions, setFirestoreTransactions] = useState<TransactionRecord[]>([]);
  const [syncingWallet, setSyncingWallet] = useState<boolean>(false);

  // Interactive Deposit / Withdrawal UI state
  const [activeActionPanel, setActiveActionPanel] = useState<'none' | 'deposit' | 'withdraw'>(
    initialAction || (compact ? 'deposit' : 'deposit')
  );
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | 'deposit' | 'withdrawal' | 'royalty'>('all');
  const [txSearch, setTxSearch] = useState('');
  const [copiedRef, setCopiedRef] = useState<string | null>(null);
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);

  // Paystack Live Checkout & Bank Directory state
  const [paystackBanks, setPaystackBanks] = useState<Array<{ name: string; code: string }>>(
    FALLBACK_NIGERIAN_BANKS
  );
  const [pendingCheckout, setPendingCheckout] = useState<{
    url: string;
    reference: string;
    amountNaira: number;
  } | null>(null);
  const [manualReference, setManualReference] = useState('');
  const [verifyingManualRef, setVerifyingManualRef] = useState(false);

  const [depositAmount, setDepositAmount] = useState('1000');
  const [withdrawCoins, setWithdrawCoins] = useState('500');
  const [selectedBankCode, setSelectedBankCode] = useState('999992');
  const [bankSearch, setBankSearch] = useState('');
  const [bankName, setBankName] = useState(
    privateInfo?.bankName || 'OPay Digital Services Limited (OPay)'
  );
  const [accountNumber, setAccountNumber] = useState(privateInfo?.accountNumber || '');
  const [accountName, setAccountName] = useState(
    privateInfo?.accountName || targetUserName || currentProfile?.displayName || ''
  );
  const [resolvingAccount, setResolvingAccount] = useState(false);
  const [accountVerifiedByPaystack, setAccountVerifiedByPaystack] = useState(false);
  const [accountVerificationError, setAccountVerificationError] = useState('');
  const [bankDirectoryError, setBankDirectoryError] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const filteredPaystackBanks = useMemo(() => {
    const needle = bankSearch.trim().toLowerCase();
    if (!needle) return paystackBanks;
    return paystackBanks.filter((bank) => bank.name.toLowerCase().includes(needle));
  }, [paystackBanks, bankSearch]);

  const depositSectionRef = useRef<HTMLDivElement | null>(null);
  const withdrawSectionRef = useRef<HTMLFormElement | null>(null);

  // Sync panel and smoothly jump directly to Deposit or Withdraw section when triggered by Artist Profile jump buttons
  useEffect(() => {
    if (!initialAction) return;
    setActiveActionPanel(initialAction);
    if (!actionTrigger || actionTrigger <= 0) return;

    const timer = window.setTimeout(() => {
      const targetEl =
        initialAction === 'withdraw' ? withdrawSectionRef.current : depositSectionRef.current;
      if (targetEl) {
        const y = targetEl.getBoundingClientRect().top + window.scrollY - 104;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      }
    }, 110);

    return () => window.clearTimeout(timer);
  }, [initialAction, actionTrigger]);

  useEffect(() => {
    if (privateInfo?.bankName) setBankName(privateInfo.bankName);
    if (privateInfo?.accountNumber) setAccountNumber(privateInfo.accountNumber);
    if (privateInfo?.accountName) setAccountName(privateInfo.accountName);
  }, [privateInfo]);

  // Fetch live Nigerian banks and preserve the user's saved/selected bank.
  // Delegated to isolated paymentGateway.ts so UI updates never break bank lookup.
  useEffect(() => {
    let active = true;
    const preferredBankName = privateInfo?.bankName || bankName;
    fetchPaystackBankDirectory()
      .then(({ banks: uniqueBanks }) => {
        if (!active || !uniqueBanks.length) return;
        setPaystackBanks(uniqueBanks);
        setBankDirectoryError('');
        const preferred =
          findMatchingNigerianBank(uniqueBanks, preferredBankName) ||
          findMatchingNigerianBank(uniqueBanks, 'OPay') ||
          uniqueBanks[0];
        setSelectedBankCode(preferred.code);
        setBankName(preferred.name);
      })
      .catch((error) => {
        if (active) {
          setBankDirectoryError(
            error instanceof Error
              ? error.message
              : 'Could not load the live bank directory. You can retry after checking your connection.'
          );
        }
      });
    return () => {
      active = false;
    };
  }, [privateInfo?.bankName]);

  // Resolve only the exact current bank/account pair. Ignore stale responses.
  useEffect(() => {
    const cleanAcct = accountNumber.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanAcct) || !selectedBankCode) {
      setResolvingAccount(false);
      setAccountVerifiedByPaystack(false);
      setAccountVerificationError('');
      return;
    }

    let cancelled = false;
    setResolvingAccount(true);
    setAccountVerifiedByPaystack(false);
    setAccountVerificationError('');
    resolveNigerianBankAccount(cleanAcct, selectedBankCode)
      .then((data) => {
        if (cancelled) return;
        if (!data.ok || !data.accountName) {
          setAccountVerifiedByPaystack(false);
          setAccountName('');
          setAccountVerificationError(data.error || 'The bank could not verify this account.');
          return;
        }
        setAccountName(data.accountName);
        setAccountVerifiedByPaystack(true);
      })
      .catch((error) => {
        if (!cancelled) {
          setAccountVerifiedByPaystack(false);
          setAccountName('');
          setAccountVerificationError(
            error instanceof Error ? error.message : 'Bank verification failed. Please try again.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setResolvingAccount(false);
      });

    return () => {
      cancelled = true;
    };
  }, [accountNumber, selectedBankCode]);

  // Real-time Firestore integration: reuse PlatformContext state for own wallet (0 extra reads);
  // attach bounded listener ONLY when an Admin inspects another user's wallet.
  useEffect(() => {
    if (!firebaseUser || !resolvedUserId) {
      setFirestoreCoins(null);
      setFirestoreNonWithdrawableCoins(null);
      setFirestoreTransactions([]);
      setSyncingWallet(false);
      return;
    }

    if (resolvedUserId === firebaseUser.uid) {
      setFirestoreCoins(
        typeof currentProfile?.kmCoins === 'number' ? currentProfile.kmCoins : null
      );
      setFirestoreNonWithdrawableCoins(
        typeof currentProfile?.nonWithdrawableCoins === 'number'
          ? currentProfile.nonWithdrawableCoins
          : 0
      );
      setFirestoreTransactions([]);
      setSyncingWallet(false);
      return;
    }

    const canQueryTargetTransactions = isSuperAdmin;
    setSyncingWallet(true);
    const unsubs: Array<() => void> = [];

    const releaseUserDiag = registerFirestoreListener(`kfxWallet:user:${resolvedUserId}`);
    const unsubUser = onSnapshot(
      doc(db, 'users', resolvedUserId),
      (snap) => {
        trackFirestoreRead('kfxWallet:user', 1);
        if (snap.exists()) {
          const data = snap.data();
          if (typeof data.kmCoins === 'number') {
            setFirestoreCoins(data.kmCoins);
          }
          setFirestoreNonWithdrawableCoins(
            typeof data.nonWithdrawableCoins === 'number' ? data.nonWithdrawableCoins : 0
          );
        }
        setSyncingWallet(false);
      },
      (err) => {
        setSyncingWallet(false);
        logFirestoreListenerWarning(err, OperationType.GET, `users/${resolvedUserId}`);
      }
    );
    unsubs.push(() => {
      unsubUser();
      releaseUserDiag();
    });

    if (canQueryTargetTransactions) {
      const txQuery = query(
        collection(db, 'transactions'),
        where('userId', '==', resolvedUserId),
        limit(60)
      );
      const releaseTxDiag = registerFirestoreListener(`kfxWallet:tx:${resolvedUserId}`);
      const unsubTx = onSnapshot(
        txQuery,
        (snap) => {
          trackFirestoreRead('kfxWallet:tx', snap.docChanges().length || 1);
          const list: TransactionRecord[] = [];
          snap.forEach((docSnap) => {
            list.push(docSnap.data() as TransactionRecord);
          });
          setFirestoreTransactions(list);
          setSyncingWallet(false);
        },
        (err) => {
          setSyncingWallet(false);
          logFirestoreListenerWarning(err, OperationType.LIST, 'transactions');
        }
      );
      unsubs.push(() => {
        unsubTx();
        releaseTxDiag();
      });
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [
    firebaseUser,
    resolvedUserId,
    isSuperAdmin,
    currentProfile?.kmCoins,
    currentProfile?.nonWithdrawableCoins,
  ]);

  // Effective KM Coin balance + Withdrawable vs Non-Withdrawable Gift Coins
  const kmCoinBalance =
    firestoreCoins !== null ? firestoreCoins : fallbackUser?.kmCoins ?? 0;
  const nonWithdrawableBalance = Math.min(
    kmCoinBalance,
    Math.max(
      0,
      firestoreNonWithdrawableCoins !== null
        ? firestoreNonWithdrawableCoins
        : fallbackUser?.nonWithdrawableCoins ?? 0
    )
  );
  const withdrawableBalance = Math.max(
    0,
    Number((kmCoinBalance - nonWithdrawableBalance).toFixed(2))
  );

  // Merge live Firestore transactions with any optimistic/seeded records for this user, sorted newest first
  const mergedUserTransactions = useMemo(() => {
    const map = new Map<string, TransactionRecord>();
    for (const tx of contextTransactions) {
      if (tx.userId === resolvedUserId || (tx.recipientId === resolvedUserId && tx.type === 'tip')) {
        map.set(tx.id, tx);
      }
    }
    for (const tx of firestoreTransactions) {
      map.set(tx.id, tx);
    }
    return Array.from(map.values()).sort(
      (a, b) => extractItemEpochMs(b) - extractItemEpochMs(a)
    );
  }, [contextTransactions, firestoreTransactions, resolvedUserId]);

  const filteredTransactions = useMemo(() => {
    return mergedUserTransactions.filter((tx) => {
      if (txTypeFilter !== 'all') {
        if (txTypeFilter === 'royalty') {
          if (tx.type !== 'royalty' && tx.type !== 'tip' && tx.type !== 'admin_gift') return false;
        } else if (tx.type !== txTypeFilter) {
          return false;
        }
      }
      if (txSearch.trim()) {
        const q = txSearch.toLowerCase();
        return (
          tx.reference.toLowerCase().includes(q) ||
          tx.type.toLowerCase().includes(q) ||
          (tx.payoutDestination || '').toLowerCase().includes(q) ||
          (tx.userName || '').toLowerCase().includes(q) ||
          (tx.giftName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [mergedUserTransactions, txTypeFilter, txSearch]);

  const walletStats = useMemo(() => {
    let totalDeposited = 0;
    let totalRoyalties = 0;
    let pendingAmount = 0;
    let computedGiftEarnings = 0;
    let computedGiftsReceivedCount = 0;
    for (const tx of mergedUserTransactions) {
      if (tx.status === 'pending') {
        pendingAmount += tx.amountCoins;
      } else if (tx.status === 'completed') {
        if (tx.type === 'deposit') totalDeposited += tx.amountCoins;
        if (tx.type === 'royalty' || tx.type === 'admin_gift') {
          totalRoyalties += tx.amountCoins;
        } else if (
          tx.type === 'tip' &&
          tx.recipientId === resolvedUserId &&
          tx.userId !== resolvedUserId
        ) {
          const netCoins = Number(tx.netRecipientCoins ?? tx.amountCoins ?? 0);
          totalRoyalties += netCoins;
          computedGiftEarnings += netCoins;
          computedGiftsReceivedCount += 1;
        }
      }
    }
    const giftEarnings = Math.max(
      Number(fallbackUser?.creatorGiftEarningsCoins || 0),
      computedGiftEarnings
    );
    const giftsReceivedCount = Math.max(
      Number(fallbackUser?.totalGiftsReceivedCount || 0),
      computedGiftsReceivedCount
    );
    return {
      totalDeposited,
      totalRoyalties,
      pendingAmount,
      giftEarnings,
      giftsReceivedCount,
    };
  }, [mergedUserTransactions, resolvedUserId, fallbackUser?.creatorGiftEarningsCoins, fallbackUser?.totalGiftsReceivedCount]);

  const handleCopyRef = async (refCode: string) => {
    try {
      await navigator.clipboard.writeText(refCode);
      setCopiedRef(refCode);
      pushToast(`Copied reference ${refCode}`, 'info');
      window.setTimeout(() => setCopiedRef(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleVerifyPaystackRef = async (tx: TransactionRecord) => {
    setVerifyingRef(tx.reference);
    try {
      await verifyAndRecordPaystackDeposit(tx.reference, tx.amountNaira);
    } finally {
      setVerifyingRef(null);
    }
  };

  const handleManualReferenceVerify = async () => {
    const clean = manualReference.trim();
    if (!clean) {
      pushToast('Enter your Paystack transaction reference first.', 'warning');
      return;
    }
    setVerifyingManualRef(true);
    try {
      const ok = await verifyAndRecordPaystackDeposit(clean);
      if (ok) {
        setManualReference('');
        setPendingCheckout(null);
      }
    } finally {
      setVerifyingManualRef(false);
    }
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'PAYSTACK_PAYMENT_VERIFIED') {
        const { verified, reference, amountNaira } = event.data;
        if (verified && reference) {
          void verifyAndRecordPaystackDeposit(String(reference), Number(amountNaira || 0));
          setPendingCheckout(null);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [verifyAndRecordPaystackDeposit]);

  // Automatically poll Paystack transaction status while pending checkout banner is active
  useEffect(() => {
    if (!pendingCheckout?.reference || !firebaseUser) return;
    let cancelled = false;
    const pollStatus = async () => {
      try {
        const data = await pollPaystackTransactionStatus(pendingCheckout.reference);
        if (cancelled) return;
        if (data.verified) {
          const ok = await verifyAndRecordPaystackDeposit(
            pendingCheckout.reference,
            Number(data.amountNaira || pendingCheckout.amountNaira)
          );
          if (ok && !cancelled) {
            setPendingCheckout(null);
          }
        }
      } catch {
        // non-blocking background status poll
      }
    };
    const timer = window.setInterval(() => {
      void pollStatus();
    }, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [pendingCheckout, firebaseUser, verifyAndRecordPaystackDeposit]);

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    setSubmittingAction(true);
    try {
      const cleanNaira = Number(depositAmount || 0);
      const outcome = await createPaystackDeposit(cleanNaira);
      if (
        (outcome.mode === 'redirect_ready' || outcome.mode === 'inline') &&
        outcome.reference
      ) {
        setPendingCheckout({
          url: outcome.authorizationUrl || '',
          reference: outcome.reference,
          amountNaira: outcome.amountNaira || cleanNaira,
        });
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    if (!accountVerifiedByPaystack || !/^\d{10}$/.test(accountNumber.replace(/\D/g, '')) || !accountName.trim()) {
      pushToast('Verify your selected bank account before requesting a payout.', 'warning');
      return;
    }
    setSubmittingAction(true);
    try {
      await requestBankWithdrawal({
        amountCoins: Number(withdrawCoins || 0),
        bankName,
        bankCode: selectedBankCode,
        accountNumber: accountNumber.trim(),
        accountName:
          accountName.trim() || targetUserName || currentProfile?.displayName || 'Kamweflex Creator',
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  if (!firebaseUser && !targetUserId) {
    return (
      <div className="kf-surface rounded-3xl p-6 border border-zinc-200 dark:border-zinc-800 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-[#F59E0B] flex items-center justify-center mx-auto">
          <Wallet className="w-6 h-6" />
        </div>
        <h3 className="font-display text-lg font-extrabold">Sign In to Access Your KFX Wallet</h3>
        <p className="text-xs text-zinc-500 max-w-md mx-auto">
          Track your real-time KM Coin balance (1 KM Coin = ₦1.00), stream royalties, Paystack deposits, and Nigerian bank payouts.
        </p>
        <button
          type="button"
          onClick={() => setShowAuthModal(true)}
          className="px-5 py-2.5 rounded-2xl bg-[#F59E0B] hover:bg-[#D97706] text-black font-extrabold text-xs cursor-pointer"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* 1. KFX Wallet Balance Hero Card */}
      <div className="rounded-3xl bg-gradient-to-br from-[#181818] via-[#121212] to-[#1DB954]/15 text-white p-5 sm:p-6 border border-[#282828] shadow-xl relative overflow-hidden">
        <div className="absolute -top-20 -right-16 w-56 h-56 rounded-full bg-[#1DB954]/12 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1DB954]/15 border border-[#1DB954]/35 text-[#1DB954] text-[11px] font-extrabold uppercase tracking-wider">
                <Wallet className="w-3.5 h-3.5" />
                <span>KFX WALLET • {targetUserName || fallbackUser?.displayName || 'ACCOUNT'}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1ED760]/15 border border-[#1ED760]/35 text-[#1DB954] text-[10px] font-bold">
                {syncingWallet ? (
                  <RefreshCw className="w-3 h-3 animate-spin" />
                ) : (
                  <Database className="w-3 h-3" />
                )}
                <span>Kamweflex Live</span>
              </span>
            </div>

            <div className="pt-1">
              <div className="text-[11px] uppercase tracking-wider text-zinc-400 font-bold">
                Available KM Coin Balance
              </div>
              <div className="flex flex-wrap items-baseline gap-2.5 mt-0.5">
                <span className="text-3xl sm:text-4xl font-black tracking-tight text-white font-mono-num">
                  🪙 {kmCoinBalance.toLocaleString()}
                </span>
                <span className="text-sm sm:text-base font-extrabold text-amber-400 font-mono-num">
                  ≈ {formatNairaFromCoins(kmCoinBalance, coinEconomy.nairaPerCoin)} NGN
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px] font-mono-num">
                <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold">
                  Withdrawable: 🪙 {withdrawableBalance.toLocaleString()} (
                  {formatNairaFromCoins(withdrawableBalance, coinEconomy.nairaPerCoin)})
                </span>
                {(walletStats.giftEarnings > 0 || walletStats.giftsReceivedCount > 0) && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-200 font-bold">
                    Creator Live Gift Earnings: 🪙 {walletStats.giftEarnings.toLocaleString()} (
                    {walletStats.giftsReceivedCount} gift{walletStats.giftsReceivedCount === 1 ? '' : 's'})
                  </span>
                )}
                {nonWithdrawableBalance > 0 && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 font-bold">
                    Gift Coins (In-App Spend Only): 🪙 {nonWithdrawableBalance.toLocaleString()}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-400 mt-1">
                Live Conversion Rate:{' '}
                <strong className="text-zinc-200">
                  1 KM Coin = {formatNairaFromCoins(1, coinEconomy.nairaPerCoin)}
                </strong>{' '}
                • Verified fan streams credit KM Coins automatically
              </p>
            </div>
          </div>

          {/* Quick Wallet Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveActionPanel('deposit')}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-extrabold transition cursor-pointer ${
                activeActionPanel === 'deposit'
                  ? 'bg-[#06B6D4] text-black shadow-lg shadow-cyan-500/25'
                  : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>Deposit (Paystack)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveActionPanel('withdraw')}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-extrabold transition cursor-pointer ${
                activeActionPanel === 'withdraw'
                  ? 'bg-[#F59E0B] text-black shadow-lg shadow-amber-500/25'
                  : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
              }`}
            >
              <Landmark className="w-4 h-4" />
              <span>Withdraw Payout</span>
            </button>

            <button
              type="button"
              onClick={() => openHelpDoc('coins-and-wallet')}
              title="Open KFX Wallet & Paystack Documentation Guide"
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-2xl text-xs font-bold bg-white/10 hover:bg-white/20 text-amber-200 border border-amber-400/30 transition cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
              <span>Wallet Guide</span>
            </button>
          </div>
        </div>

        {/* 3 Summary Metrics */}
        <div className="relative grid grid-cols-3 gap-2.5 mt-5 pt-4 border-t border-white/10">
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold flex items-center gap-1">
              <ArrowDownLeft className="w-3 h-3 text-cyan-400" />
              <span>Deposited</span>
            </div>
            <div className="text-sm sm:text-base font-extrabold font-mono-num mt-0.5 text-cyan-300">
              ₦{walletStats.totalDeposited.toLocaleString()}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold flex items-center gap-1">
              <TrendingUp className="w-3 h-3 text-emerald-400" />
              <span>Royalties &amp; Tips</span>
            </div>
            <div className="text-sm sm:text-base font-extrabold font-mono-num mt-0.5 text-emerald-300">
              🪙 {walletStats.totalRoyalties.toLocaleString()}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-400" />
              <span>Pending Audit</span>
            </div>
            <div className="text-sm sm:text-base font-extrabold font-mono-num mt-0.5 text-amber-300">
              ₦{walletStats.pendingAmount.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Paystack Deposit or Bank Payout Form */}
      {activeActionPanel === 'deposit' && (
        <div
          id="kfx-wallet-deposit-section"
          ref={depositSectionRef}
          className="scroll-mt-28 rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4 shadow-sm"
        >
          <form onSubmit={handleDepositSubmit} className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-sm sm:text-base font-extrabold flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#1DB954]" />
                <span>Fund KFX Wallet via Paystack</span>
              </h4>
              <span className="text-[11px] font-mono-num font-bold text-[#FFD000] bg-[#121212] px-2.5 py-0.5 rounded-lg border border-[#282828]">
                1 KM Coin = {formatNairaFromCoins(1, coinEconomy.nairaPerCoin)}
              </span>
            </div>
            <p className="text-[11px] text-emerald-700 dark:text-[#B3B3B3] font-medium leading-relaxed">
              Official Paystack Checkout automatically supports <strong className="text-zinc-900 dark:text-[#1DB954]">Google Pay</strong> (on eligible devices &amp; browsers), Cards, Bank Transfer, and USSD. KM Coins credit automatically after server verification.
            </p>

            {!masterControls.allowArtistPaystackDeposit && !isAdmin ? (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-500">
                Paystack Deposits are temporarily paused by Admin Master Controls.
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-bold mb-1">Amount to Deposit (NGN ₦)</label>
                  <input
                    type="number"
                    min={100}
                    step={100}
                    required
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-sm font-mono-num font-bold focus:outline-none focus:border-[#1DB954]"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[500, 1000, 2500, 5000, 10000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDepositAmount(String(preset))}
                        className={`px-3 py-1 rounded-full text-[11px] font-mono-num font-bold border transition cursor-pointer ${
                          Number(depositAmount) === preset
                            ? 'bg-[#1DB954]/15 border-[#1DB954] text-[#15803D] dark:text-[#1DB954]'
                            : 'bg-zinc-100 dark:bg-[#242424] border-transparent text-zinc-700 dark:text-[#B3B3B3]'
                        }`}
                      >
                        +₦{preset.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submittingAction}
                  className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#1DB954] to-[#1ED760] hover:brightness-105 text-[#050505] font-extrabold text-xs sm:text-sm transition cursor-pointer disabled:opacity-60 shadow-lg shadow-[#1DB954]/15"
                >
                  {submittingAction
                    ? 'Opening Official Paystack Checkout...'
                    : `Pay ₦${Number(depositAmount || 0).toLocaleString()} via Paystack (+${nairaToCoins(
                        Number(depositAmount || 0),
                        coinEconomy.nairaPerCoin
                      ).toLocaleString()} KM Coins)`}
                </button>
              </>
            )}
          </form>

          {/* Fallback Direct Checkout Link & Auto-Status Banner */}
          {pendingCheckout && (
            <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 space-y-2.5">
              <div className="text-xs font-bold text-cyan-700 dark:text-cyan-300">
                Paystack Checkout Active • ₦{pendingCheckout.amountNaira.toLocaleString()} (Ref: {pendingCheckout.reference})
              </div>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-300">
                {pendingCheckout.url
                  ? 'If the Paystack window did not appear, open checkout below. Your balance updates automatically once payment confirms.'
                  : 'Complete checkout in the Paystack window. Your balance will update automatically once confirmed.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {pendingCheckout.url && (
                  <a
                    href={pendingCheckout.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#06B6D4] text-black font-extrabold text-xs"
                  >
                    <span>Pay Now on Paystack</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void verifyAndRecordPaystackDeposit(
                      pendingCheckout.reference,
                      pendingCheckout.amountNaira
                    ).then((ok) => {
                      if (ok) setPendingCheckout(null);
                    })
                  }
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-black font-extrabold text-xs cursor-pointer"
                >
                  I&apos;ve Paid — Verify Now
                </button>
              </div>
            </div>
          )}

          {/* Verify Existing Paystack Reference */}
          <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              value={manualReference}
              onChange={(e) => setManualReference(e.target.value)}
              placeholder="Have a completed Paystack reference? Enter ref to verify..."
              className="flex-1 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-mono-num"
            />
            <button
              type="button"
              disabled={verifyingManualRef}
              onClick={() => void handleManualReferenceVerify()}
              className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-800 hover:bg-zinc-800 dark:hover:bg-zinc-700 text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
            >
              {verifyingManualRef ? 'Verifying...' : 'Verify Reference'}
            </button>
          </div>
        </div>
      )}

      {activeActionPanel === 'withdraw' && (
        <form
          id="kfx-wallet-withdraw-section"
          ref={withdrawSectionRef}
          onSubmit={handleWithdrawSubmit}
          className="scroll-mt-28 rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-3.5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-display text-sm sm:text-base font-extrabold flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#15803D] dark:text-[#1DB954]" />
              <span>Withdraw KM Coins to Bank Account</span>
            </h4>
            <span className="text-xs font-mono-num font-extrabold text-[#15803D] dark:text-[#1DB954]">
              Withdrawable: 🪙 {withdrawableBalance.toLocaleString()} (
              {formatNairaFromCoins(withdrawableBalance, coinEconomy.nairaPerCoin)})
            </span>
          </div>

          {nonWithdrawableBalance > 0 && (
            <div className="p-3 rounded-2xl bg-[#FFD000]/10 border border-[#FFD000]/30 text-[11px] font-semibold text-amber-700 dark:text-[#FFD000]">
              Note: 🪙 {nonWithdrawableBalance.toLocaleString()} KM Coins in this wallet are Admin-gifted coins (or received from Admin-gifted coins) — they can be spent across Kamweflex features, but cannot be withdrawn to a bank account.
            </div>
          )}

          {!masterControls.allowArtistBankWithdrawals && !isAdmin ? (
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-500">
              Bank Withdrawals are temporarily paused by Admin Master Controls.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Withdrawal Amount (KM Coins • Min {coinEconomy.minWithdrawalCoins || 100})
                  </label>
                  <input
                    type="number"
                    min={coinEconomy.minWithdrawalCoins || 100}
                    max={Math.max(coinEconomy.minWithdrawalCoins || 100, withdrawableBalance)}
                    required
                    value={withdrawCoins}
                    onChange={(e) => setWithdrawCoins(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs font-mono-num font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Find Nigerian Bank / Wallet</label>
                  <div className="relative mb-2">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                    <input
                      type="search"
                      value={bankSearch}
                      onChange={(e) => setBankSearch(e.target.value)}
                      placeholder="Search all available banks..."
                      aria-label="Search Nigerian banks"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs"
                    />
                  </div>
                  <select
                    value={selectedBankCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      const found = paystackBanks.find((b) => b.code === code);
                      setAccountVerifiedByPaystack(false);
                      setAccountName('');
                      setSelectedBankCode(code);
                      if (found) setBankName(found.name);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs font-semibold"
                  >
                    {filteredPaystackBanks.length ? filteredPaystackBanks.map((bank, idx) => (
                      <option key={`${bank.code}_${bank.name}_${idx}`} value={bank.code}>
                        {bank.name}
                      </option>
                    )) : <option value="">No matching banks found</option>}
                  </select>
                  <p className={`mt-1 text-[10px] ${bankDirectoryError ? 'text-rose-500' : 'text-zinc-500'}`}>
                    {bankDirectoryError || 'Choose your bank from the live Paystack directory before entering your account number.'}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">10-Digit NUBAN Account Number</label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={accountNumber}
                    onChange={(e) => {
                      setAccountVerifiedByPaystack(false);
                      setAccountName('');
                      setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10));
                    }}
                    placeholder="e.g. 8012345678"
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs font-mono-num"
                  />
                  <p className={`mt-1 text-[10px] font-medium ${accountVerificationError ? 'text-rose-500' : accountVerifiedByPaystack ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500'}`}>
                    {resolvingAccount
                      ? 'Checking this account with Paystack...'
                      : accountVerifiedByPaystack
                      ? 'Account name successfully verified.'
                      : accountVerificationError
                      ? accountVerificationError
                      : accountNumber.length === 10
                      ? 'Waiting for bank verification...'
                      : 'Enter all 10 digits to verify automatically.'}
                  </p>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold">Verified Account Name</label>
                    {resolvingAccount ? (
                      <span className="text-[10px] font-bold text-[#15803D] dark:text-[#1DB954]">Resolving via Paystack...</span>
                    ) : accountVerifiedByPaystack ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#15803D] dark:text-[#1DB954]">
                        <CheckCircle2 className="w-3 h-3" />
                        Paystack Verified
                      </span>
                    ) : null}
                  </div>
                  <input
                    type="text"
                    required
                    value={accountName}
                    readOnly
                    placeholder={resolvingAccount ? 'Verifying account...' : 'Account name appears after verification'}
                    className="w-full px-3 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#282828] text-xs font-semibold"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingAction || resolvingAccount || !accountVerifiedByPaystack}
                className="w-full py-3.5 rounded-full kfx-warm-btn text-[#050505] font-extrabold text-xs sm:text-sm transition cursor-pointer disabled:opacity-60"
              >
                {submittingAction
                  ? 'Submitting Payout Request...'
                  : `Request Bank Payout of 🪙 ${Number(withdrawCoins || 0).toLocaleString()} (${formatNairaFromCoins(
                      Number(withdrawCoins || 0),
                      coinEconomy.nairaPerCoin
                    )})`}
              </button>
            </>
          )}
        </form>
      )}

      {/* 3. Recent Transaction History Card */}
      <div className="rounded-3xl bg-white dark:bg-[#181818] border border-zinc-200 dark:border-[#282828] p-5 space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="font-display text-sm sm:text-base font-extrabold flex items-center gap-2">
              <Coins className="w-4 h-4 text-[#FF8C00] dark:text-[#FFD000]" />
              <span>Recent KFX Transaction History</span>
            </h4>
            <p className="text-[11px] text-zinc-500">
              Synced live with Kamweflex Ledger
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'all', label: 'All' },
              { id: 'deposit', label: 'Deposits' },
              { id: 'withdrawal', label: 'Withdrawals' },
              { id: 'royalty', label: 'Royalties' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTxTypeFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition cursor-pointer ${
                  txTypeFilter === tab.id
                    ? 'bg-[#F59E0B] text-black'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={txSearch}
            onChange={(e) => setTxSearch(e.target.value)}
            placeholder="Filter by Paystack reference, bank destination, or type..."
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
          />
        </div>

        {/* Transaction List */}
        {filteredTransactions.length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <Wallet className="w-6 h-6 text-zinc-400 mx-auto" />
            <p className="text-xs font-bold text-zinc-600 dark:text-zinc-300">
              No transactions match this view yet
            </p>
            <p className="text-[11px] text-zinc-500">
              Paystack deposits, stream royalties, and bank payouts will appear here in real time.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {filteredTransactions.map((tx) => {
              const isIncomingGift =
                tx.type === 'tip' &&
                tx.recipientId === resolvedUserId &&
                tx.userId !== resolvedUserId;
              const isOutflow =
                tx.type === 'withdrawal' ||
                tx.type === 'sync_entry' ||
                tx.type === 'standard_upload' ||
                tx.type === 'premium_upload' ||
                tx.type === 'stream_charge' ||
                tx.type === 'download_charge' ||
                (tx.type === 'tip' &&
                  tx.userId === resolvedUserId &&
                  tx.recipientId !== resolvedUserId);
              const displayCoins = isIncomingGift
                ? Number(tx.netRecipientCoins ?? tx.amountCoins ?? 0)
                : Number(tx.amountCoins || 0);
              // Historical transaction values must use the currency/rate snapshot
              // recorded when the transaction happened, never today's coin rate.
              const grossCoinsSnapshot = Math.max(0, Number(tx.amountCoins || 0));
              const grossLocalSnapshot = Number(tx.amountLocal ?? tx.amountNaira ?? 0);
              const displayLocalAmount = isIncomingGift && grossCoinsSnapshot > 0
                ? Math.round(
                    (displayCoins * grossLocalSnapshot / grossCoinsSnapshot) * 100
                  ) / 100
                : grossLocalSnapshot;
              const displayCurrencyCode = String(tx.currencyCode || 'NGN').toUpperCase();
              const displayLocalFormatted = new Intl.NumberFormat(undefined, {
                style: 'currency',
                currency: /^[A-Z]{3}$/.test(displayCurrencyCode) ? displayCurrencyCode : 'NGN',
                maximumFractionDigits: 2,
              }).format(Number.isFinite(displayLocalAmount) ? displayLocalAmount : 0);
              return (
                <div
                  key={tx.id}
                  className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isOutflow
                          ? 'bg-amber-500/15 text-amber-500'
                          : tx.type === 'deposit'
                          ? 'bg-cyan-500/15 text-cyan-500'
                          : 'bg-emerald-500/15 text-emerald-500'
                      }`}
                    >
                      {isOutflow ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <ArrowDownLeft className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold uppercase text-zinc-900 dark:text-white">
                          {tx.type === 'deposit'
                            ? 'Paystack Wallet Deposit'
                            : tx.type === 'withdrawal'
                            ? 'Bank Payout Request'
                            : tx.type === 'sync_entry'
                            ? 'Live Sync Room Access Pass'
                            : tx.type === 'standard_upload'
                            ? 'Standard Release Upload Fee'
                            : tx.type === 'premium_upload'
                            ? 'Premium Release Upload Fee'
                            : tx.type === 'stream_charge'
                            ? 'Premium Stream Milestone'
                            : tx.type === 'download_charge'
                            ? 'Premium Download'
                            : tx.type === 'admin_gift'
                            ? 'Kamweflex Admin Coin Gift'
                            : isIncomingGift
                            ? `Live Gift Received from ${tx.userName}${tx.giftName ? ` (${tx.giftName})` : ''}`
                            : tx.type === 'tip'
                            ? `Creator Fan Gift Sent${tx.giftName ? ` (${tx.giftName})` : ''}`
                            : 'Verified Stream Royalty'}
                        </span>
                        <span className="text-[11px] text-zinc-400">
                          {formatTxTimestamp(tx.createdAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-zinc-500 font-mono-num">
                        <button
                          type="button"
                          onClick={() => void handleCopyRef(tx.reference)}
                          className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                          title="Copy Reference"
                        >
                          <span>Ref: {tx.reference}</span>
                          {copiedRef === tx.reference ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3 opacity-60" />
                          )}
                        </button>
                        {tx.payoutDestination && (
                          <span className="truncate">• {tx.payoutDestination}</span>
                        )}
                      </div>

                      {tx.verifiedAccountName && (
                        <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Paystack Authenticated: {tx.verifiedAccountName}</span>
                        </div>
                      )}
                      {tx.payoutTransferStatus && tx.status === 'pending' && (
                        <div className="mt-1 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                          External payout status: {tx.payoutTransferStatus}
                          {tx.payoutTransferReference ? ` • Ref: ${tx.payoutTransferReference}` : ''}
                          {tx.payoutTransferMessage ? ` • ${tx.payoutTransferMessage}` : ''}
                        </div>
                      )}

                      {tx.status === 'rejected' && tx.rejectionReason && (
                        <div className="mt-1 text-[11px] font-semibold text-rose-500">
                          Reason: {tx.rejectionReason}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0">
                    <div
                      className={`text-xs sm:text-sm font-black font-mono-num ${
                        isOutflow ? 'text-amber-500' : 'text-emerald-500'
                      }`}
                    >
                      {isOutflow ? '-' : '+'}🪙 {displayCoins.toLocaleString()} ({displayLocalFormatted})
                    </div>
                    {isIncomingGift &&
                      typeof tx.commissionCoins === 'number' &&
                      tx.commissionCoins > 0 && (
                        <div className="text-[10px] font-mono-num text-zinc-500">
                          Gross 🪙 {tx.amountCoins.toLocaleString()} · Platform fee 🪙{' '}
                          {tx.commissionCoins.toLocaleString()}
                        </div>
                      )}

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        tx.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : tx.status === 'rejected'
                          ? 'bg-rose-500/15 text-rose-500'
                          : 'bg-amber-500/15 text-amber-500'
                      }`}
                    >
                      {tx.status === 'completed' ? (
                        <Check className="w-3 h-3" />
                      ) : tx.status === 'rejected' ? (
                        <XCircle className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      <span>{tx.status}</span>
                    </span>

                    {tx.type === 'deposit' && tx.status === 'pending' && (
                      <button
                        type="button"
                        disabled={verifyingRef === tx.reference}
                        onClick={() => void handleVerifyPaystackRef(tx)}
                        className="text-[10px] font-extrabold text-[#06B6D4] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {verifyingRef === tx.reference ? 'Verifying...' : 'Verify on Paystack'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

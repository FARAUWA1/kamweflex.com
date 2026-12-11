/**
 * ============================================================================
 * KAMWEFLEX ISOLATED PAYMENT GATEWAY (PAYSTACK + WITHDRAWAL INVARIANTS)
 * ============================================================================
 * DO NOT MODIFY PAYMENT INVARIANTS OR BYPASS SERVER VERIFICATION WHEN EDITING UI.
 *
 * This module decouples all Paystack checkout, reference verification, bank
 * directory loading, 10-digit NUBAN resolution, status polling, and withdrawal
 * preflight checks from React presentation components so UI restyles or design
 * handoffs cannot break wallet crediting or payouts.
 */
import PaystackPop from '@paystack/inline-js';
import { resolveApiUrl } from '../utils/apiUrl';
import { getFirebaseAuthHeaders } from '../firebase';
import {
  DEFAULT_PAYSTACK_CHECKOUT_CHANNELS,
  PaystackInitOutcome,
  formatNairaFromCoins,
  sanitizeId,
} from '../types';

export interface PaystackBankOption {
  name: string;
  code: string;
}

export const FALLBACK_NIGERIAN_BANKS: PaystackBankOption[] = [
  { name: 'OPay Digital Services Limited (OPay)', code: '999992' },
  { name: 'PalmPay', code: '999991' },
  { name: 'Moniepoint MFB', code: '50515' },
  { name: 'Access Bank', code: '044' },
  { name: 'Guaranty Trust Bank (GTBank)', code: '058' },
  { name: 'Zenith Bank', code: '057' },
  { name: 'United Bank For Africa (UBA)', code: '033' },
  { name: 'First Bank of Nigeria', code: '011' },
  { name: 'Kuda Bank', code: '50211' },
  { name: 'Fidelity Bank', code: '070' },
];

export interface PaystackVerifyServerResult {
  ok: boolean;
  status: number;
  verified: boolean;
  alreadyVerified?: boolean;
  paymentStatus?: 'paid' | 'pending' | 'failed' | 'cancelled';
  channel?: string;
  amountNaira?: number;
  amountCoins?: number;
  balance?: number;
  transactionId?: string;
  error?: string;
}

export interface WithdrawalPreflightResult {
  valid: boolean;
  reason?: string;
  cleanCoins: number;
  cleanAccountNumber: string;
  cleanAccountName: string;
  cleanBankName: string;
  cleanBankCode: string;
  withdrawableCoins: number;
}

export function normalizePaystackBankName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function findMatchingNigerianBank(
  banks: PaystackBankOption[],
  requestedName: string
): PaystackBankOption | undefined {
  const requested = normalizePaystackBankName(requestedName);
  if (!requested) return undefined;
  const aliases: Record<string, string[]> = {
    uba: ['unitedbankforafrica', 'uba'],
    unitedbankforafrica: ['unitedbankforafrica', 'uba'],
    gtb: ['guarantytrustbank', 'gtbank', 'gtb'],
    gtbank: ['guarantytrustbank', 'gtbank', 'gtb'],
    access: ['accessbank'],
    accessbank: ['accessbank'],
    firstbank: ['firstbankofnigeria', 'firstbank'],
    opay: ['opay'],
    palmpay: ['palmpay'],
    moniepoint: ['moniepoint'],
  };
  const candidates =
    aliases[requested] ||
    (requested.includes('unitedbankforafrica') || requested.startsWith('uba')
      ? aliases.uba
      : requested.includes('guarantytrust') || requested.startsWith('gtb')
      ? aliases.gtb
      : requested.includes('accessbank')
      ? aliases.access
      : requested.includes('firstbank')
      ? aliases.firstbank
      : [requested]);
  return banks.find((bank) => {
    const actual = normalizePaystackBankName(bank.name);
    return candidates.some((candidate) => actual === candidate || actual.includes(candidate));
  });
}

export function buildPaystackDepositTxId(reference: string): string {
  return sanitizeId(`tx_dep_${reference.trim()}`).slice(0, 120);
}

export async function fetchPaystackBankDirectory(): Promise<{
  banks: PaystackBankOption[];
  error: string;
}> {
  const response = await fetch(resolveApiUrl('/api/paystack/banks'), { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || 'Could not load Nigerian banks.');
  }
  const seenCodes = new Set<string>();
  const uniqueBanks: PaystackBankOption[] = [];
  for (const rawBank of (Array.isArray(data?.banks) ? data.banks : []) as Array<{
    name?: unknown;
    code?: unknown;
  }>) {
    const name = String(rawBank?.name || '').trim();
    const code = String(rawBank?.code || '').trim();
    if (!name || !/^[a-zA-Z0-9_-]{1,18}$/.test(code) || seenCodes.has(code.toLowerCase())) continue;
    seenCodes.add(code.toLowerCase());
    uniqueBanks.push({ name, code });
  }
  return {
    banks: uniqueBanks.length ? uniqueBanks : FALLBACK_NIGERIAN_BANKS,
    error: '',
  };
}

export async function resolveNigerianBankAccount(
  accountNumber: string,
  bankCode: string
): Promise<{ ok: boolean; accountName: string; accountNumber: string; error?: string }> {
  const cleanAcct = accountNumber.replace(/\D/g, '').slice(0, 10);
  const cleanBank = bankCode.trim();
  if (!/^\d{10}$/.test(cleanAcct) || !cleanBank) {
    return {
      ok: false,
      accountName: '',
      accountNumber: cleanAcct,
      error: 'Enter a valid 10-digit account number and select a bank.',
    };
  }
  const headers = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
  const response = await fetch(resolveApiUrl('/api/paystack/resolve-account'), {
    method: 'POST',
    headers,
    body: JSON.stringify({ accountNumber: cleanAcct, bankCode: cleanBank }),
    cache: 'no-store',
  });
  const data = await response.json();
  if (!response.ok || !data?.resolved || !data?.accountName) {
    throw new Error(data?.error || 'The bank could not verify this account.');
  }
  return {
    ok: true,
    accountName: String(data.accountName).trim(),
    accountNumber: String(data.accountNumber || cleanAcct),
  };
}

export async function verifyPaystackReferenceWithServer(params: {
  reference: string;
  userId: string;
  userName: string;
}): Promise<PaystackVerifyServerResult> {
  const cleanRef = params.reference.trim().slice(0, 150);
  if (!cleanRef) {
    return {
      ok: false,
      status: 400,
      verified: false,
      paymentStatus: 'failed',
      error: 'Missing Paystack reference.',
    };
  }
  const headers = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
  const response = await fetch(resolveApiUrl('/api/paystack/verify'), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      reference: cleanRef,
      userId: params.userId,
      userName: params.userName,
    }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    verified?: boolean;
    alreadyVerified?: boolean;
    paymentStatus?: 'paid' | 'pending' | 'failed' | 'cancelled';
    channel?: string;
    amountNaira?: number;
    amountCoins?: number;
    balance?: number;
    transactionId?: string;
    error?: string;
  };
  return {
    ok: response.ok,
    status: response.status,
    verified: Boolean(response.ok && data?.verified),
    alreadyVerified: data?.alreadyVerified,
    paymentStatus: data?.paymentStatus,
    channel: data?.channel,
    amountNaira: data?.amountNaira,
    amountCoins: data?.amountCoins,
    balance: data?.balance,
    transactionId: data?.transactionId,
    error: data?.error,
  };
}

export async function pollPaystackTransactionStatus(reference: string): Promise<{
  verified: boolean;
  paymentStatus?: string;
  amountNaira?: number;
}> {
  const headers = await getFirebaseAuthHeaders();
  const response = await fetch(
    resolveApiUrl(`/api/paystack/status/${encodeURIComponent(reference.trim())}`),
    { headers, cache: 'no-store' }
  );
  if (!response.ok) return { verified: false };
  const data = (await response.json()) as {
    verified?: boolean;
    paymentStatus?: string;
    amountNaira?: number;
  };
  return {
    verified: Boolean(data.verified || data.paymentStatus === 'paid' || data.paymentStatus === 'success'),
    paymentStatus: data.paymentStatus,
    amountNaira: data.amountNaira,
  };
}

export async function initializeAndLaunchPaystackCheckout(input: {
  amountNaira: number;
  email: string;
  userId: string;
  displayName: string;
  onSuccessRef: (reference: string, amountNaira: number) => void;
  onToast: (message: string, tone: 'info' | 'warning' | 'error') => void;
}): Promise<PaystackInitOutcome> {
  const cleanAmount = Math.max(100, Math.round(input.amountNaira));
  const initHeaders = await getFirebaseAuthHeaders({ 'Content-Type': 'application/json' });
  const response = await fetch(resolveApiUrl('/api/paystack/initialize'), {
    method: 'POST',
    headers: initHeaders,
    body: JSON.stringify({
      email: input.email || 'artist@kamweflex.com',
      amountNaira: cleanAmount,
      origin: window.location.origin,
      platform: 'web',
      channels: [...DEFAULT_PAYSTACK_CHECKOUT_CHANNELS],
      metadata: { userId: input.userId, userName: input.displayName },
    }),
  });
  const initData = (await response.json().catch(() => ({}))) as {
    mode?: string;
    publicKey?: string;
    accessCode?: string;
    authorizationUrl?: string;
    reference?: string;
    channels?: string[];
    error?: string;
  };

  if (!response.ok) {
    input.onToast(initData.error || 'Could not initialize Paystack checkout.', 'error');
    return { mode: 'error' };
  }

  if (initData.mode !== 'live') {
    input.onToast(
      initData.error ||
        'Paystack checkout is not configured on the server. No deposit was submitted or charged.',
      'error'
    );
    return { mode: 'error' };
  }

  const refCode = String(initData.reference || `KFX_PSK_${Date.now()}`).slice(0, 150);

  try {
    const paystack = new PaystackPop();
    if (initData.accessCode) {
      paystack.resumeTransaction(initData.accessCode, {
        onSuccess: (trx) => {
          const paidRef = trx?.reference || refCode;
          input.onSuccessRef(paidRef, cleanAmount);
        },
        onCancel: () => {
          input.onToast(
            'Paystack checkout closed. If you completed a payment, use "Verify Reference" in your wallet.',
            'info'
          );
        },
        onError: (err) => {
          input.onToast(
            err?.message ||
              'Paystack checkout could not complete. Try again or use "Pay Now on Paystack".',
            'error'
          );
        },
      });
      return {
        mode: 'inline',
        reference: refCode,
        amountNaira: cleanAmount,
        ...(initData.authorizationUrl ? { authorizationUrl: initData.authorizationUrl } : {}),
      };
    }

    if (initData.publicKey) {
      const checkoutChannels =
        Array.isArray(initData.channels) && initData.channels.length > 0
          ? initData.channels
          : [...DEFAULT_PAYSTACK_CHECKOUT_CHANNELS];
      paystack.checkout({
        key: initData.publicKey,
        email: input.email || 'artist@kamweflex.com',
        amount: cleanAmount * 100,
        currency: 'NGN',
        reference: refCode,
        channels: checkoutChannels,
        metadata: {
          custom_fields: [
            {
              display_name: 'Kamweflex Account',
              variable_name: 'kamweflex_user',
              value: input.displayName,
            },
          ],
        },
        onSuccess: (trx) => {
          const paidRef = trx?.reference || refCode;
          input.onSuccessRef(paidRef, cleanAmount);
        },
        onCancel: () => {
          input.onToast(
            'Paystack checkout closed. If you made a bank transfer, use "Verify Reference" in your wallet.',
            'info'
          );
        },
        onError: (err) => {
          input.onToast(err?.message || 'Paystack checkout failed.', 'error');
        },
      });
      return {
        mode: 'inline',
        reference: refCode,
        amountNaira: cleanAmount,
        ...(initData.authorizationUrl ? { authorizationUrl: initData.authorizationUrl } : {}),
      };
    }
  } catch (inlineErr) {
    console.warn('Paystack InlineJS v2 fallback notice:', inlineErr);
  }

  if (initData.authorizationUrl) {
    input.onToast('Paystack checkout session ready — click "Pay Now on Paystack" below.', 'info');
    return {
      mode: 'redirect_ready',
      reference: refCode,
      authorizationUrl: initData.authorizationUrl,
      amountNaira: cleanAmount,
    };
  }

  input.onToast('Paystack checkout session could not start. Please try again.', 'error');
  return { mode: 'error' };
}

export function validateWithdrawalPreflight(params: {
  amountCoins: number;
  minWithdrawalCoins: number;
  nairaPerCoin: number;
  liveTotalCoins: number;
  liveNonWithdrawableCoins: number;
  bankName: string;
  bankCode?: string;
  accountNumber: string;
  accountName: string;
}): WithdrawalPreflightResult {
  const minWithdraw = Math.max(10, Number(params.minWithdrawalCoins || 100));
  const cleanCoins = Math.floor(params.amountCoins);
  const withdrawableCoins = Math.max(
    0,
    Number((params.liveTotalCoins - Math.max(0, params.liveNonWithdrawableCoins)).toFixed(2))
  );
  const cleanAccountNumber = params.accountNumber.replace(/\D/g, '').slice(0, 10);
  const cleanAccountName = params.accountName.trim().slice(0, 130);
  const cleanBankName = params.bankName.trim().slice(0, 115) || 'Nigerian Bank';
  const cleanBankCode = (params.bankCode || '').trim().slice(0, 18);

  if (cleanCoins < minWithdraw) {
    return {
      valid: false,
      reason: `Minimum withdrawal is ${minWithdraw.toLocaleString()} KM Coins (${formatNairaFromCoins(
        minWithdraw,
        params.nairaPerCoin
      )}).`,
      cleanCoins,
      cleanAccountNumber,
      cleanAccountName,
      cleanBankName,
      cleanBankCode,
      withdrawableCoins,
    };
  }
  if (cleanCoins > withdrawableCoins) {
    return {
      valid: false,
      reason:
        params.liveNonWithdrawableCoins > 0
          ? `Admin-gifted KM Coins cannot be withdrawn. Withdrawable balance: ${withdrawableCoins.toLocaleString()} KM Coins • Non-withdrawable gift coins: ${params.liveNonWithdrawableCoins.toLocaleString()} KM Coins.`
          : `Insufficient withdrawable KM Coin balance (${withdrawableCoins.toLocaleString()} KM Coins available).`,
      cleanCoins,
      cleanAccountNumber,
      cleanAccountName,
      cleanBankName,
      cleanBankCode,
      withdrawableCoins,
    };
  }
  if (!/^\d{10}$/.test(cleanAccountNumber)) {
    return {
      valid: false,
      reason: 'Enter a valid 10-digit Nigerian NUBAN account number for Paystack payout.',
      cleanCoins,
      cleanAccountNumber,
      cleanAccountName,
      cleanBankName,
      cleanBankCode,
      withdrawableCoins,
    };
  }
  if (cleanAccountName.length < 2) {
    return {
      valid: false,
      reason: 'Enter your verified bank account holder name.',
      cleanCoins,
      cleanAccountNumber,
      cleanAccountName,
      cleanBankName,
      cleanBankCode,
      withdrawableCoins,
    };
  }

  return {
    valid: true,
    cleanCoins,
    cleanAccountNumber,
    cleanAccountName,
    cleanBankName,
    cleanBankCode,
    withdrawableCoins,
  };
}

import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronsRight,
  ClipboardList,
  Copy,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  LinkedWalletItem,
  PaymentMethodItem,
  TransactionItem,
} from '../../types';
import { apiRequest, formatMoney } from '../../lib/api';
import {
  addCloudWallet,
  deleteCloudWallet,
  isCloudPlayerToken,
  loadCloudWallets,
  refreshCloudPlayerBalance,
  submitCloudDeposit,
  submitCloudWithdraw,
} from '../../lib/firebasePlayer';
import {
  ProviderBadge,
  SubPageShell,
  formatShortDateTime,
  maskAccount,
  type MemberSubPage,
} from './MemberShell';

const WALLET_CARD_TINTS = [
  'from-[#fdf2e3] to-[#f8e7d3] border-[#eedbc4]',
  'from-[#ebf0ff] to-[#dde6fd] border-[#cdd8fa]',
  'from-[#e6f9ef] to-[#d6f4e4] border-[#c2ebd6]',
  'from-[#fdecea] to-[#fbe0dc] border-[#f6cfc9]',
];

const PROVIDER_OPTIONS: Array<{
  id: LinkedWalletItem['provider'];
  label: string;
}> = [
  { id: 'bkash', label: 'bKash' },
  { id: 'nagad', label: 'Nagad' },
  { id: 'rocket', label: 'Rocket' },
  { id: 'bank', label: 'Bank' },
  { id: 'usdt', label: 'USDT' },
];

interface BankAccountViewProps {
  token: string;
  user: AuthUser;
  onBack: () => void;
  onUserUpdate: (u: AuthUser) => void;
}

export function BankAccountView({ token, user, onBack, onUserUpdate }: BankAccountViewProps) {
  const [wallets, setWallets] = useState<LinkedWalletItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [provider, setProvider] = useState<LinkedWalletItem['provider']>('bkash');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState(user.realName || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loader = isCloudPlayerToken(token)
      ? loadCloudWallets().then((wallets) => ({ wallets }))
      : apiRequest<{ wallets: LinkedWalletItem[] }>('/api/player/wallets', { token });
    loader
      .then((res) => setWallets(res.wallets))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [token]);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = isCloudPlayerToken(token)
        ? await addCloudWallet({ provider, accountNumber, accountHolder, currentUser: user })
        : await apiRequest<{ wallets: LinkedWalletItem[]; user: AuthUser }>(
            '/api/player/wallets',
            {
              method: 'POST',
              token,
              body: { provider, accountNumber, accountHolder },
            }
          );
      setWallets(res.wallets);
      onUserUpdate(res.user);
      setAccountNumber('');
      setShowAdd(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to link wallet.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = isCloudPlayerToken(token)
        ? await deleteCloudWallet(id, user)
        : await apiRequest<{ wallets: LinkedWalletItem[]; user: AuthUser }>(
            `/api/player/wallets/${id}`,
            { method: 'DELETE', token }
          );
      setWallets(res.wallets);
      onUserUpdate(res.user);
    } catch {
      // ignore
    }
  }

  return (
    <SubPageShell title="Bank Account" onBack={onBack} bgClass="bg-white">
      <div className="relative min-h-full px-4 pt-4 pb-28">
        <div className="flex items-center gap-2 text-[14px] font-medium text-slate-700 mb-3.5">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          <span>E-wallet Linked: {wallets.length}</span>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <div key={i} className="h-24 rounded-xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : wallets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-5 py-12 text-center space-y-2">
            <Wallet className="mx-auto h-9 w-9 text-slate-300" />
            <p className="text-sm font-medium text-slate-600">No linked wallets yet</p>
            <p className="text-xs text-slate-400">Tap the + button below to link bKash, Nagad, Rocket or Bank.</p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {wallets.map((w, idx) => (
              <div
                key={w.id}
                className={`relative overflow-hidden rounded-xl border bg-gradient-to-br p-4 ${WALLET_CARD_TINTS[idx % WALLET_CARD_TINTS.length]}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProviderBadge provider={w.provider} label={w.providerLabel} />
                    <div className="min-w-0">
                      <p className="text-[15px] font-bold text-slate-800">{w.providerLabel}</p>
                      <p className="font-mono-num text-[14px] text-slate-600 tracking-wide">
                        {maskAccount(w.accountNumber)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove wallet"
                    onClick={() => handleDelete(w.id)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-white/60 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="truncate">{w.accountHolder}</span>
                  <span className="font-mono-num shrink-0">{formatShortDateTime(w.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Centered floating red + button matching screenshot */}
        <div className="fixed bottom-7 left-1/2 -translate-x-1/2 z-50">
          <button
            type="button"
            aria-label="Add wallet"
            onClick={() => {
              setError('');
              setShowAdd(true);
            }}
            className="flex h-13 w-13 items-center justify-center rounded-full bg-[#f43f5e] text-white shadow-[0_8px_22px_rgba(244,63,94,0.45)] active:scale-95 transition-transform cursor-pointer"
          >
            <Plus className="h-7 w-7 stroke-[2.2]" />
          </button>
        </div>

        {/* Add Wallet Modal Sheet */}
        {showAdd && (
          <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-5 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900">Link E-wallet / Bank</h2>
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {error && (
                <p className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-600">
                  {error}
                </p>
              )}

              <form onSubmit={handleAdd} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Select Provider</label>
                  <div className="flex flex-wrap gap-2">
                    {PROVIDER_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setProvider(opt.id)}
                        className={`h-9 rounded-lg px-3.5 text-xs font-bold border cursor-pointer transition-colors ${
                          provider === opt.id
                            ? 'bg-[#074748] border-[#074748] text-[#facc15]'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Account / Phone Number</label>
                  <input
                    type="text"
                    required
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="e.g. 017XXXXXXXX"
                    className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 font-mono-num focus:border-[#074748] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">Account Holder Name</label>
                  <input
                    type="text"
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    placeholder="Full name"
                    className="w-full h-11 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#074748] focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="h-11 w-full rounded-xl bg-[#f43f5e] text-sm font-bold text-white shadow-md hover:bg-[#e11d48] disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Linking...' : 'Save Account'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </SubPageShell>
  );
}

interface WithdrawalViewProps {
  token: string;
  user: AuthUser;
  currencySymbol: string;
  onBack: () => void;
  onNavigate: (page: MemberSubPage) => void;
  onUserUpdate: (u: AuthUser) => void;
  onTxCreated: (tx: TransactionItem) => void;
}

export function WithdrawalView({
  token,
  user,
  currencySymbol,
  onBack,
  onNavigate,
  onUserUpdate,
  onTxCreated,
}: WithdrawalViewProps) {
  const [wallets, setWallets] = useState<LinkedWalletItem[]>([]);
  const [activeProvider, setActiveProvider] = useState<LinkedWalletItem['provider']>('bkash');
  const [selectedWalletId, setSelectedWalletId] = useState('');
  const [amount, setAmount] = useState('');
  const [txPassword, setTxPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const loader = isCloudPlayerToken(token)
      ? loadCloudWallets().then((wallets) => ({ wallets }))
      : apiRequest<{ wallets: LinkedWalletItem[] }>('/api/player/wallets', { token });
    loader
      .then((res) => {
        setWallets(res.wallets);
        if (res.wallets.length > 0) {
          setActiveProvider(res.wallets[0].provider);
          setSelectedWalletId(res.wallets[0].id);
        }
      })
      .catch(() => {});
  }, [token]);

  const boundForProvider = wallets.filter((w) => w.provider === activeProvider);
  const selectedWallet =
    boundForProvider.find((w) => w.id === selectedWalletId) || boundForProvider[0] || null;

  async function handleRefreshBalance() {
    setRefreshing(true);
    try {
      const res = isCloudPlayerToken(token)
        ? await refreshCloudPlayerBalance()
        : await apiRequest<{ balance: number; rebateBalance: number }>('/api/player/balance', {
            token,
          });
      onUserUpdate({ ...user, balance: res.balance, rebateBalance: res.rebateBalance });
    } catch {
      // ignore
    } finally {
      window.setTimeout(() => setRefreshing(false), 350);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const num = Number(amount);
    if (!selectedWallet) {
      setFeedback({ kind: 'err', text: 'Link a receiving wallet first using the + button.' });
      return;
    }
    if (!num || num <= 0) {
      setFeedback({ kind: 'err', text: 'Enter a valid withdrawal amount.' });
      return;
    }
    if (!isCloudPlayerToken(token) && user.hasTransactionPassword && !txPassword) {
      setFeedback({ kind: 'err', text: 'Enter your transaction password.' });
      return;
    }
    setBusy(true);
    try {
      const res = isCloudPlayerToken(token)
        ? await submitCloudWithdraw({
            amount: num,
            methodName: selectedWallet.providerLabel,
            accountNumber: selectedWallet.accountNumber,
            currentUser: user,
          })
        : await apiRequest<{ transaction: TransactionItem; user: AuthUser }>(
            '/api/player/transactions',
            {
              method: 'POST',
              token,
              body: {
                type: 'withdraw',
                amount: num,
                methodName: selectedWallet.providerLabel,
                accountNumber: selectedWallet.accountNumber,
                transactionPassword: txPassword,
              },
            }
          );
      onUserUpdate(res.user);
      onTxCreated(res.transaction);
      setAmount('');
      setTxPassword('');
      setFeedback({ kind: 'ok', text: 'Withdrawal request submitted! Pending admin approval.' });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Withdrawal failed.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SubPageShell
      title="Withdrawal"
      onBack={onBack}
      bgClass="bg-white"
      rightAction={
        <button
          type="button"
          aria-label="Withdrawal Record"
          onClick={() => onNavigate('withdraw-record')}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
        >
          <ClipboardList className="h-5 w-5 text-[#facc15]" />
        </button>
      }
    >
      {/* Top horizontal provider tabs */}
      <div className="flex items-center border-b border-slate-100 bg-white overflow-x-auto no-scrollbar">
        {PROVIDER_OPTIONS.slice(0, 4).map((opt) => {
          const active = activeProvider === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setActiveProvider(opt.id);
                const first = wallets.find((w) => w.provider === opt.id);
                setSelectedWalletId(first?.id || '');
              }}
              className={`relative flex h-14 flex-1 min-w-[96px] items-center justify-center gap-1.5 px-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
                active ? 'text-[#e11d48]' : 'text-slate-600'
              }`}
            >
              <span>{opt.label}</span>
              {active && <span className="absolute bottom-0 inset-x-3 h-[2.5px] bg-[#e11d48] rounded-full" />}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onNavigate('bank')}
          aria-label="All linked wallets"
          className="px-2.5 text-sky-500 shrink-0 cursor-pointer"
        >
          <ChevronsRight className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 py-4 space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-[14px] font-medium text-slate-600">
            Bound {PROVIDER_OPTIONS.find((p) => p.id === activeProvider)?.label} ({boundForProvider.length}/5)
          </p>
          <button
            type="button"
            aria-label="Add wallet"
            onClick={() => onNavigate('bank')}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f43f5e] text-white shadow-md active:scale-95 cursor-pointer"
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>

        {/* Bound wallet carousel card */}
        {selectedWallet ? (
          <div className="space-y-2">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#8b5cf6] via-[#38bdf8] to-[#2dd4bf] p-5 text-white shadow-md">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/95 text-[#38bdf8]">
                  <Wallet className="h-4 w-4" />
                </span>
                <span className="text-[16px] font-bold">{selectedWallet.providerLabel}</span>
              </div>
              <p className="mt-4 font-mono-num text-[19px] font-semibold tracking-wider">
                {maskAccount(selectedWallet.accountNumber)}
              </p>
              <p className="mt-2 font-mono-num text-[11px] opacity-90">
                {formatShortDateTime(selectedWallet.createdAt)}
              </p>
            </div>
            {boundForProvider.length > 1 && (
              <div className="flex items-center justify-center gap-1.5 pt-1">
                {boundForProvider.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    aria-label={w.accountNumber}
                    onClick={() => setSelectedWalletId(w.id)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      selectedWallet.id === w.id ? 'w-4 bg-sky-500' : 'w-2 bg-slate-300'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('bank')}
            className="w-full rounded-2xl border border-dashed border-slate-300 bg-slate-50 py-7 text-center text-sm font-semibold text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            + Link a {PROVIDER_OPTIONS.find((p) => p.id === activeProvider)?.label} account to withdraw
          </button>
        )}

        <div className="space-y-1.5 text-xs text-slate-500 pt-1">
          <p>
            Withdrawal time: <span className="text-slate-700 font-medium">24 hours</span>
          </p>
          <p className="text-slate-700">
            Main Wallet: <span className="font-mono-num font-semibold">{formatMoney(user.balance, currencySymbol)}</span>
          </p>
          <p className="text-slate-700">
            Available Amount: <span className="font-mono-num font-semibold">{formatMoney(user.balance, currencySymbol)}</span>
          </p>
        </div>

        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleRefreshBalance}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#dbeafe] px-5 text-[13px] font-semibold text-[#2563eb] hover:bg-[#bfdbfe] cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh Balance
          </button>
        </div>

        {feedback && (
          <p
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              feedback.kind === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-600'
            }`}
          >
            {feedback.text}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
          <p className="text-[14px] font-semibold text-slate-800">Withdrawal Amount:</p>
          <div className="flex h-13 items-center rounded-xl border border-slate-200 bg-white px-4">
            <span className="w-24 shrink-0 text-[14px] font-medium text-slate-800">Amount</span>
            <input
              type="number"
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Enter amount"
              className="w-full bg-transparent text-[15px] font-mono-num text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex h-13 items-center rounded-xl border border-slate-200 bg-white px-4">
            <span className="w-24 shrink-0 text-[13px] font-medium text-slate-800 leading-tight">
              Transaction Password
            </span>
            <input
              type={showPwd ? 'text' : 'password'}
              value={txPassword}
              onChange={(e) => setTxPassword(e.target.value)}
              placeholder={user.hasTransactionPassword ? 'Enter password' : 'Optional (not set)'}
              className="w-full bg-transparent text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              {showPwd ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
            </button>
          </div>

          {!user.hasTransactionPassword && (
            <button
              type="button"
              onClick={() => onNavigate('tx-password')}
              className="text-xs font-medium text-sky-600 hover:underline cursor-pointer"
            >
              Set a Transaction Password in Security Center for extra protection
            </button>
          )}

          <button
            type="submit"
            disabled={busy || !selectedWallet || !amount}
            className={`h-12 w-full rounded-xl text-[15px] font-bold transition-colors cursor-pointer ${
              selectedWallet && amount
                ? 'bg-[#f43f5e] text-white shadow-md hover:bg-[#e11d48]'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            {busy ? 'Submitting...' : 'Submit'}
          </button>
        </form>
      </div>
    </SubPageShell>
  );
}

interface DepositViewProps {
  token: string;
  user: AuthUser;
  paymentMethods: PaymentMethodItem[];
  currencySymbol: string;
  onBack: () => void;
  onNavigate: (page: MemberSubPage) => void;
  onUserUpdate: (u: AuthUser) => void;
  onTxCreated: (tx: TransactionItem) => void;
}

export function DepositView({
  token,
  user,
  paymentMethods,
  currencySymbol,
  onBack,
  onNavigate,
  onUserUpdate,
  onTxCreated,
}: DepositViewProps) {
  const [selectedId, setSelectedId] = useState(paymentMethods[0]?.id || '');
  const [amount, setAmount] = useState('');
  const [trxId, setTrxId] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!selectedId && paymentMethods.length > 0) {
      setSelectedId(paymentMethods[0].id);
    }
  }, [paymentMethods, selectedId]);

  const selected = paymentMethods.find((m) => m.id === selectedId) || paymentMethods[0];

  async function copyNumber(val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!selected) return;
    const num = Number(amount);
    if (!num || num <= 0) {
      setFeedback({ kind: 'err', text: 'Enter a valid deposit amount.' });
      return;
    }
    if (num < selected.minAmount || num > selected.maxAmount) {
      setFeedback({
        kind: 'err',
        text: `Amount must be between ${formatMoney(selected.minAmount, currencySymbol)} and ${formatMoney(selected.maxAmount, currencySymbol)}.`,
      });
      return;
    }
    if (!trxId.trim()) {
      setFeedback({ kind: 'err', text: 'Transaction ID (TrxID) is required.' });
      return;
    }
    setBusy(true);
    try {
      const res = isCloudPlayerToken(token)
        ? await submitCloudDeposit({
            amount: num,
            methodName: selected.name,
            accountNumber: selected.accountNumber,
            trxId: trxId.trim(),
            currentUser: user,
          })
        : await apiRequest<{ transaction: TransactionItem; user: AuthUser }>(
            '/api/player/transactions',
            {
              method: 'POST',
              token,
              body: {
                type: 'deposit',
                amount: num,
                methodName: selected.name,
                accountNumber: selected.accountNumber,
                trxId: trxId.trim(),
              },
            }
          );
      onUserUpdate(res.user);
      onTxCreated(res.transaction);
      setAmount('');
      setTrxId('');
      setFeedback({ kind: 'ok', text: 'Deposit request submitted! Pending admin approval.' });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Deposit failed.' });
    } finally {
      setBusy(false);
    }
  }

  const quickAmounts = [300, 500, 1000, 2000, 5000, 10000];

  return (
    <SubPageShell
      title="Deposit"
      onBack={onBack}
      bgClass="bg-white"
      rightAction={
        <button
          type="button"
          aria-label="Deposit Record"
          onClick={() => onNavigate('deposit-record')}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
        >
          <ClipboardList className="h-5 w-5 text-[#facc15]" />
        </button>
      }
    >
      {paymentMethods.length === 0 ? (
        <div className="px-5 py-20 text-center space-y-2">
          <Wallet className="mx-auto h-10 w-10 text-slate-300" />
          <p className="text-sm font-medium text-slate-600">No payment methods configured yet.</p>
          <p className="text-xs text-slate-400">Add bKash, Nagad or Bank details from Admin Panel.</p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5 overflow-x-auto no-scrollbar">
            {paymentMethods.map((pm) => {
              const active = selected?.id === pm.id;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setSelectedId(pm.id)}
                  className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'border-[#e11d48] bg-rose-50 text-[#e11d48]'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {pm.name}
                </button>
              );
            })}
          </div>

          {selected && (
            <form onSubmit={handleSubmit} className="px-4 py-4 space-y-4">
              <div className="rounded-2xl bg-gradient-to-br from-[#074748] to-[#0b686a] p-4 text-white space-y-2 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <ProviderBadge provider={selected.type} label={selected.name} />
                  <button
                    type="button"
                    onClick={() => copyNumber(selected.accountNumber)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-white/15 px-3 text-xs font-semibold text-[#facc15] hover:bg-white/25 cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="font-mono-num text-xl font-bold tracking-wider text-[#facc15]">
                  {selected.accountNumber}
                </p>
                {selected.accountName && (
                  <p className="text-xs text-slate-100/90">{selected.accountName}</p>
                )}
                <p className="text-[11px] text-cyan-200">
                  Min {formatMoney(selected.minAmount, currencySymbol)} · Max{' '}
                  {formatMoney(selected.maxAmount, currencySymbol)}
                </p>
                {selected.instructions && (
                  <p className="text-xs text-white/90 pt-1 border-t border-white/15">
                    {selected.instructions}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">Quick Amount</p>
                <div className="grid grid-cols-3 gap-2">
                  {quickAmounts.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmount(String(val))}
                      className={`h-10 rounded-xl border text-xs font-bold font-mono-num cursor-pointer ${
                        Number(amount) === val
                          ? 'border-[#074748] bg-[#074748] text-[#facc15]'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {currencySymbol} {val.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              {feedback && (
                <p
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    feedback.kind === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-rose-50 border-rose-200 text-rose-600'
                  }`}
                >
                  {feedback.text}
                </p>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Deposit Amount</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={`${selected.minAmount} ~ ${selected.maxAmount}`}
                  className="w-full h-12 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-mono-num text-slate-900 focus:border-[#074748] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Transaction ID (TrxID)</label>
                <input
                  type="text"
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder="Paste TrxID from payment SMS"
                  className="w-full h-12 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-mono-num text-slate-900 focus:border-[#074748] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="h-12 w-full rounded-xl bg-[#f43f5e] text-[15px] font-bold text-white shadow-md hover:bg-[#e11d48] disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Submitting...' : 'Submit Deposit'}
              </button>
            </form>
          )}
        </>
      )}
    </SubPageShell>
  );
}

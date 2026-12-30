import { useEffect, useState } from 'react';
import {
  AtSign,
  Award,
  Check,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Copy,
  FileBarChart2,
  FileDown,
  FileUp,
  Gift,
  Headphones,
  LogOut,
  MessageSquarePlus,
  Pencil,
  RefreshCw,
  Repeat2,
  Shield,
  Sparkles,
  Trophy,
  User,
  UserPlus,
  Wallet,
} from 'lucide-react';
import type {
  AuthUser,
  GameItem,
  MemberSummary,
  MissionItem,
  PaymentMethodItem,
  TransactionItem,
  VipLevelItem,
} from '../../types';
import { apiRequest, formatMoney } from '../../lib/api';
import {
  isCloudPlayerToken,
  loadCloudMemberSummary,
  loadCloudPlayerTransactions,
  refreshCloudPlayerBalance,
} from '../../lib/firebasePlayer';
import { SubPageShell, type MemberSubPage } from './MemberShell';
import { BankAccountView, DepositView, WithdrawalView } from './MemberWalletViews';
import { GameStatsView, RecordListView, TransactionHistoryView } from './MemberRecordViews';
import { MyAccountView, PasswordView, SecurityCenterView } from './MemberAccountViews';
import {
  InternalMessageView,
  InviteFriendsView,
  MissionView,
  RebateView,
  SuggestionView,
} from './MemberExtrasViews';

interface MemberCenterProps {
  token: string;
  user: AuthUser;
  currencySymbol: string;
  paymentMethods: PaymentMethodItem[];
  missions: MissionItem[];
  vipLevels: VipLevelItem[];
  favoriteGames: GameItem[];
  initialSub?: MemberSubPage;
  onUserUpdate: (u: AuthUser) => void;
  onLogout: () => void;
  onLaunchGame: (game: GameItem) => void;
  onOpenSupport: () => void;
}

export function MemberCenter({
  token,
  user,
  currencySymbol,
  paymentMethods,
  missions,
  vipLevels,
  initialSub = 'overview',
  onUserUpdate,
  onLogout,
  onOpenSupport,
}: MemberCenterProps) {
  const [page, setPage] = useState<MemberSubPage>(initialSub);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [summary, setSummary] = useState<MemberSummary>({
    unreadMessages: user.unreadMessages ?? 0,
    linkedWalletsCount: user.linkedWalletsCount ?? 0,
    hasTransactionPassword: Boolean(user.hasTransactionPassword),
    claimableRebate: user.rebateBalance ?? 0,
  });
  const [copiedId, setCopiedId] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    setPage(initialSub);
  }, [initialSub]);

  useEffect(() => {
    let active = true;
    const txLoader = isCloudPlayerToken(token)
      ? loadCloudPlayerTransactions().then((transactions) => ({ transactions }))
      : apiRequest<{ transactions: TransactionItem[] }>('/api/player/transactions', { token });
    txLoader
      .then((res) => {
        if (active) setTransactions(res.transactions);
      })
      .catch(() => {});
    const summaryLoader = isCloudPlayerToken(token)
      ? loadCloudMemberSummary(user)
      : apiRequest<MemberSummary>('/api/player/member-summary', { token });
    summaryLoader
      .then((res) => {
        if (active) setSummary(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, page]);

  async function refreshBalance() {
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
      window.setTimeout(() => setRefreshing(false), 400);
    }
  }

  async function copyPhone() {
    try {
      await navigator.clipboard.writeText(user.phone);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1600);
    } catch {
      // ignore
    }
  }

  const handleTxCreated = (tx: TransactionItem) => {
    setTransactions((prev) => [tx, ...prev]);
  };

  // Sub-page router
  if (page === 'bank') {
    return (
      <BankAccountView
        token={token}
        user={user}
        onBack={() => setPage('overview')}
        onUserUpdate={onUserUpdate}
      />
    );
  }
  if (page === 'deposit') {
    return (
      <DepositView
        token={token}
        user={user}
        paymentMethods={paymentMethods}
        currencySymbol={currencySymbol}
        onBack={() => setPage('overview')}
        onNavigate={setPage}
        onUserUpdate={onUserUpdate}
        onTxCreated={handleTxCreated}
      />
    );
  }
  if (page === 'withdraw') {
    return (
      <WithdrawalView
        token={token}
        user={user}
        currencySymbol={currencySymbol}
        onBack={() => setPage('overview')}
        onNavigate={setPage}
        onUserUpdate={onUserUpdate}
        onTxCreated={handleTxCreated}
      />
    );
  }
  if (page === 'deposit-record') {
    return (
      <RecordListView
        kind="deposit"
        transactions={transactions}
        currencySymbol={currencySymbol}
        onBack={() => setPage('overview')}
        onNavigate={setPage}
      />
    );
  }
  if (page === 'withdraw-record') {
    return (
      <RecordListView
        kind="withdraw"
        transactions={transactions}
        currencySymbol={currencySymbol}
        onBack={() => setPage('overview')}
        onNavigate={setPage}
      />
    );
  }
  if (page === 'history') {
    return (
      <TransactionHistoryView
        transactions={transactions}
        currencySymbol={currencySymbol}
        onBack={() => setPage('overview')}
      />
    );
  }
  if (page === 'bet-history' || page === 'pnl') {
    return (
      <GameStatsView
        mode={page}
        transactions={transactions}
        currencySymbol={currencySymbol}
        onBack={() => setPage('overview')}
      />
    );
  }
  if (page === 'account') {
    return (
      <MyAccountView
        token={token}
        user={user}
        onBack={() => setPage('overview')}
        onUserUpdate={onUserUpdate}
      />
    );
  }
  if (page === 'security') {
    return (
      <SecurityCenterView
        user={user}
        onBack={() => setPage('overview')}
        onNavigate={setPage}
        onLogout={onLogout}
      />
    );
  }
  if (page === 'password') {
    return (
      <PasswordView
        token={token}
        user={user}
        kind="login"
        onBack={() => setPage('security')}
        onUserUpdate={onUserUpdate}
      />
    );
  }
  if (page === 'tx-password') {
    return (
      <PasswordView
        token={token}
        user={user}
        kind="transaction"
        onBack={() => setPage('security')}
        onUserUpdate={onUserUpdate}
      />
    );
  }
  if (page === 'invite') {
    return (
      <InviteFriendsView
        token={token}
        user={user}
        currencySymbol={currencySymbol}
        onBack={() => setPage('overview')}
      />
    );
  }
  if (page === 'mission') {
    return (
      <MissionView
        user={user}
        missions={missions}
        currencySymbol={currencySymbol}
        onBack={() => setPage('overview')}
      />
    );
  }
  if (page === 'rebate') {
    return (
      <RebateView
        token={token}
        user={user}
        transactions={transactions}
        currencySymbol={currencySymbol}
        onBack={() => setPage('overview')}
        onUserUpdate={onUserUpdate}
        onTxCreated={handleTxCreated}
      />
    );
  }
  if (page === 'messages') {
    return (
      <InternalMessageView
        token={token}
        onBack={() => setPage('overview')}
        onUnreadChange={(count) => setSummary((prev) => ({ ...prev, unreadMessages: count }))}
      />
    );
  }
  if (page === 'suggestion') {
    return <SuggestionView token={token} onBack={() => setPage('overview')} />;
  }
  if (page === 'rewards') {
    return (
      <SubPageShell title="My Rewards" onBack={() => setPage('overview')} bgClass="bg-[#f4f5f7]">
        <div className="p-4 space-y-3">
          <button
            type="button"
            onClick={() => setPage('rebate')}
            className="flex w-full items-center justify-between rounded-2xl bg-white p-4 shadow-xs text-left cursor-pointer"
          >
            <div>
              <p className="text-xs text-slate-500">Claimable Rebate</p>
              <p className="mt-0.5 font-mono-num text-xl font-bold text-emerald-600">
                {formatMoney(user.rebateBalance, currencySymbol)}
              </p>
            </div>
            <span className="rounded-full bg-rose-500 px-4 py-1.5 text-xs font-bold text-white">
              Open
            </span>
          </button>

          <button
            type="button"
            onClick={() => setPage('mission')}
            className="flex w-full items-center justify-between rounded-2xl bg-white p-4 shadow-xs text-left cursor-pointer"
          >
            <div>
              <p className="text-xs text-slate-500">Active Missions</p>
              <p className="mt-0.5 font-mono-num text-xl font-bold text-slate-800">
                {missions.filter((m) => m.active).length}
              </p>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-400" />
          </button>

          {vipLevels.length > 0 && (
            <div className="rounded-2xl bg-white p-4 shadow-xs space-y-2">
              <p className="text-sm font-bold text-slate-800">VIP Tiers</p>
              <div className="divide-y divide-slate-100">
                {vipLevels.map((v) => (
                  <div key={v.id} className="flex items-center justify-between py-2 text-xs">
                    <span className="font-bold text-amber-600">{v.levelName}</span>
                    <span className="text-slate-500">Rebate {v.rebatePercent}%</span>
                    <span className="font-mono-num font-semibold text-slate-800">
                      +{formatMoney(v.upgradeBonus, currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </SubPageShell>
    );
  }

  // Member Center Home matching screenshot 112953
  const activeMissionCount = missions.filter((m) => m.active).length;
  const gridItems: Array<{
    key: string;
    label: string;
    icon: typeof Trophy;
    badge?: number;
    onClick: () => void;
  }> = [
    {
      key: 'rewards',
      label: 'My Rewards',
      icon: Trophy,
      badge: user.rebateBalance > 0 ? 1 : 0,
      onClick: () => setPage('rewards'),
    },
    { key: 'bet-history', label: 'Bet History', icon: Sparkles, onClick: () => setPage('bet-history') },
    { key: 'pnl', label: 'Profit And Loss', icon: FileBarChart2, onClick: () => setPage('pnl') },
    { key: 'deposit-record', label: 'Deposit Record', icon: FileUp, onClick: () => setPage('deposit-record') },
    { key: 'withdraw-record', label: 'Withdrawal Record', icon: FileDown, onClick: () => setPage('withdraw-record') },
    { key: 'history', label: 'Transaction History', icon: ClipboardList, onClick: () => setPage('history') },
    { key: 'account', label: 'My Account', icon: User, onClick: () => setPage('account') },
    { key: 'security', label: 'Security Center', icon: Shield, onClick: () => setPage('security') },
    { key: 'invite', label: 'Invite Friends', icon: UserPlus, onClick: () => setPage('invite') },
    {
      key: 'mission',
      label: 'Mission',
      icon: Gift,
      badge: activeMissionCount,
      onClick: () => setPage('mission'),
    },
    { key: 'rebate', label: 'Rebate', icon: Repeat2, onClick: () => setPage('rebate') },
    {
      key: 'messages',
      label: 'Internal Message',
      icon: AtSign,
      badge: summary.unreadMessages,
      onClick: () => setPage('messages'),
    },
    { key: 'suggestion', label: 'Suggestion', icon: MessageSquarePlus, onClick: () => setPage('suggestion') },
    { key: 'support', label: 'Customer Service', icon: Headphones, onClick: onOpenSupport },
    { key: 'logout', label: 'Logout', icon: LogOut, onClick: onLogout },
  ];

  const joinedDate = user.createdAt ? user.createdAt.slice(0, 10) : '';

  return (
    <div className="mx-auto max-w-md overflow-hidden rounded-3xl bg-white shadow-xl">
      {/* Warm Peach / Champagne Hero Card matching screenshot 112953 */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#e7ccb0] via-[#e2c2a1] to-[#c99e78] px-5 pt-5 pb-6 text-[#2d241c]">
        {/* Subtle giant VIP crest watermark on right */}
        <Award className="pointer-events-none absolute -right-6 top-8 h-40 w-40 text-[#9c724c]/18 stroke-[1.2]" />

        {/* Top-right Sign In ribbon */}
        <button
          type="button"
          onClick={() => setPage('rewards')}
          className="absolute right-0 top-0 inline-flex h-8 items-center gap-1 rounded-bl-full bg-gradient-to-r from-[#b91c1c] to-[#ef4444] pl-4 pr-2.5 text-xs font-bold text-white shadow-sm cursor-pointer"
        >
          <ClipboardCheck className="h-3.5 w-3.5" />
          Sign In
          <ChevronRight className="h-3.5 w-3.5" />
        </button>

        <div className="relative z-10 flex items-center gap-4 pt-3">
          {/* Avatar */}
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4 border-white/90 bg-gradient-to-br from-[#0a4b4c] to-[#042c2d] text-[#facc15] shadow-md">
            <User className="h-10 w-10" />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            {/* VIP badge pill */}
            <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] font-bold text-[#fde68a]">
              <Award className="h-3 w-3 text-[#facc15]" />
              {user.vipLevel || 'VIP1'}
            </span>

            {/* Phone / Username + copy */}
            <div className="flex items-center gap-2">
              <p className="font-mono-num text-[17px] font-extrabold text-[#1f1812] truncate">
                {user.phone}
              </p>
              <button
                type="button"
                aria-label="Copy ID"
                onClick={copyPhone}
                className="text-[#3d2e20] hover:text-black cursor-pointer shrink-0"
              >
                {copiedId ? <Check className="h-4 w-4 text-emerald-700" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>

            {/* Nickname + edit */}
            <button
              type="button"
              onClick={() => setPage('account')}
              className="flex items-center gap-1.5 text-[12px] font-medium text-[#5a4636] hover:text-black cursor-pointer"
            >
              <span className="truncate">
                Nickname: {user.nickname || 'Set nickname'}
              </span>
              <Pencil className="h-3 w-3 shrink-0" />
            </button>

            <p className="text-[11px] font-mono-num text-[#68523f]">
              Joined: {joinedDate}
            </p>
          </div>
        </div>

        {/* Balance Row */}
        <div className="relative z-10 mt-5 flex items-center justify-between">
          <p className="font-mono-num text-[26px] font-extrabold tracking-tight text-[#2a221b]">
            {formatMoney(user.balance, currencySymbol)}
          </p>
          <button
            type="button"
            aria-label="Refresh balance"
            onClick={refreshBalance}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 text-[#5a4636] cursor-pointer"
          >
            <RefreshCw className={`h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* 3 Metallic Pill Action Buttons */}
        <div className="relative z-10 mt-4 grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => setPage('deposit')}
            className="h-10 rounded-full bg-gradient-to-b from-[#fffaf2] to-[#e7d4be] border border-[#d6b99a] text-[13px] font-bold text-[#3f2e1f] shadow-sm active:scale-[0.98] cursor-pointer"
          >
            Deposit
          </button>
          <button
            type="button"
            onClick={() => setPage('withdraw')}
            className="h-10 rounded-full bg-gradient-to-b from-[#fffaf2] to-[#e7d4be] border border-[#d6b99a] text-[13px] font-bold text-[#3f2e1f] shadow-sm active:scale-[0.98] cursor-pointer"
          >
            Withdrawal
          </button>
          <button
            type="button"
            onClick={() => setPage('bank')}
            className="flex h-10 items-center justify-center rounded-full bg-gradient-to-b from-[#fffaf2] to-[#e7d4be] border border-[#d6b99a] px-1 text-[11px] leading-tight font-bold text-[#3f2e1f] shadow-sm active:scale-[0.98] cursor-pointer"
          >
            Bank Account
          </button>
        </div>
      </div>

      {/* Member Center 4-Column Icon Grid matching screenshot 112953 */}
      <div className="bg-white px-4 pt-3 pb-7">
        <div className="mb-4">
          <span className="inline-block rounded-full bg-[#e5e7eb] px-3.5 py-1 text-[12px] font-semibold text-slate-600">
            Member Center
          </span>
        </div>

        <div className="grid grid-cols-4 gap-x-2 gap-y-5">
          {gridItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                className="flex flex-col items-center gap-2 text-center active:scale-95 transition-transform cursor-pointer"
              >
                <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[#fdf6e7] border border-[#f5e1b8] text-[#c9983a]">
                  <Icon className="h-6 w-6 stroke-[1.7]" />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -right-1 -top-1 flex min-w-[20px] h-5 items-center justify-center rounded-full bg-[#ef4444] px-1 text-[10px] font-bold text-white shadow-xs">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </span>
                <span className="text-[11.5px] font-medium leading-tight text-slate-700">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function MemberGuestPrompt({
  onRequireLogin,
  loginLabel,
}: {
  onRequireLogin: () => void;
  loginLabel: string;
}) {
  return (
    <div className="mx-auto max-w-md rounded-3xl bg-[#03292a] border border-[#0f5658]/60 p-10 text-center space-y-4">
      <Wallet className="mx-auto h-10 w-10 text-[#facc15]" />
      <p className="text-sm text-slate-200">
        Login or create an account to access your Member Center, wallet, and records.
      </p>
      <button
        type="button"
        onClick={onRequireLogin}
        className="dockplay-gold-btn h-11 px-8 rounded-xl text-sm font-bold cursor-pointer"
      >
        {loginLabel}
      </button>
    </div>
  );
}

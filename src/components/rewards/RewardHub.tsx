import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CalendarCheck,
  Check,
  ChevronRight,
  ClipboardCheck,
  Coins,
  Copy,
  Gift,
  Percent,
  RefreshCw,
  User,
  UserPlus,
} from 'lucide-react';
import type { AuthUser, RewardHubPayload, VipLevelItem } from '../../types';
import { apiRequest, formatMoney } from '../../lib/api';
import { isCloudPlayerToken, refreshCloudPlayerBalance } from '../../lib/firebasePlayer';
import { fetchRewardsConfigFromFirestore } from '../../lib/firebaseStore';
import { SubPageShell } from '../member/MemberShell';
import { InviteFriendsView } from '../member/MemberExtrasViews';
import { BonusView, PromoCodeView, RescueFundView, SignInView } from './RewardSubViews';

type RewardPage = 'hub' | 'bonus' | 'signin' | 'rescue' | 'invite' | 'promo' | 'vip';

interface RewardHubProps {
  token: string | null;
  user: AuthUser | null;
  currencySymbol: string;
  vipLevels: VipLevelItem[];
  initialSection?: 'all' | 'vip' | 'mission' | 'rebate';
  onRequireLogin: () => void;
  onUserUpdate: (u: AuthUser) => void;
}

const EMPTY_HUB: RewardHubPayload = {
  stats: {
    totalDeposited: 0,
    todayDeposit: 0,
    totalBet: 0,
    todayBet: 0,
    netLoss: 0,
    todayNetLoss: 0,
    validReferrals: 0,
    signInStreak: 0,
    signedInToday: false,
    signInTotalBonus: 0,
  },
  claimedBonusIds: [],
  claimedMilestoneIds: [],
  claimedRescueIdsToday: [],
  redeemedPromoCodes: [],
  bonusRules: [],
  signInPlan: { enabled: false, title: 'Daily Check-In', minDeposit: 0, minBet: 0, rules: '', days: [] },
  rescueRules: [],
  referralMilestones: [],
  publicPromoCodes: [],
};

export function RewardHub({
  token,
  user,
  currencySymbol,
  vipLevels,
  initialSection = 'all',
  onRequireLogin,
  onUserUpdate,
}: RewardHubProps) {
  const [page, setPage] = useState<RewardPage>(initialSection === 'vip' ? 'vip' : 'hub');
  const [hub, setHub] = useState<RewardHubPayload>(EMPTY_HUB);
  const [copied, setCopied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadHub = useCallback(async () => {
    const cloudRewards = await fetchRewardsConfigFromFirestore();
    if (!token || !user || user.role !== 'user' || isCloudPlayerToken(token)) {
      if (cloudRewards) {
        setHub((prev) => ({ ...prev, ...cloudRewards }));
      }
      return;
    }
    try {
      const res = await apiRequest<RewardHubPayload>('/api/player/rewards-hub', { token });
      setHub(res);
    } catch {
      if (cloudRewards) {
        setHub((prev) => ({ ...prev, ...cloudRewards }));
      }
    }
  }, [token, user]);

  useEffect(() => {
    loadHub();
  }, [loadHub]);

  if (!token || !user || user.role !== 'user') {
    return (
      <div className="mx-auto max-w-md rounded-3xl bg-[#03292a] border border-[#0f5658]/60 p-10 text-center space-y-4">
        <Gift className="mx-auto h-10 w-10 text-[#facc15]" />
        <p className="text-sm text-slate-200">
          Login to view your bonuses, daily check-in, rescue fund, and promo codes.
        </p>
        <button
          type="button"
          onClick={onRequireLogin}
          className="dockplay-gold-btn h-11 px-8 rounded-xl text-sm font-bold cursor-pointer"
        >
          Login
        </button>
      </div>
    );
  }

  const currentToken = token;
  const currentUser = user;

  async function refreshBalance() {
    setRefreshing(true);
    try {
      const res = isCloudPlayerToken(currentToken)
        ? await refreshCloudPlayerBalance()
        : await apiRequest<{ balance: number; rebateBalance: number }>('/api/player/balance', {
            token: currentToken,
          });
      onUserUpdate({ ...currentUser, balance: res.balance, rebateBalance: res.rebateBalance });
      await loadHub();
    } catch {
      // ignore
    } finally {
      window.setTimeout(() => setRefreshing(false), 350);
    }
  }

  async function copyPhone() {
    try {
      await navigator.clipboard.writeText(currentUser.phone);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  }

  // Sub-page routing
  if (page === 'bonus') {
    return (
      <BonusView
        token={token}
        user={user}
        hub={hub}
        currencySymbol={currencySymbol}
        onBack={() => setPage('hub')}
        onRefresh={loadHub}
        onUserUpdate={onUserUpdate}
      />
    );
  }
  if (page === 'signin') {
    return (
      <SignInView
        token={token}
        user={user}
        hub={hub}
        currencySymbol={currencySymbol}
        onBack={() => setPage('hub')}
        onRefresh={loadHub}
        onUserUpdate={onUserUpdate}
      />
    );
  }
  if (page === 'rescue') {
    return (
      <RescueFundView
        token={token}
        user={user}
        hub={hub}
        currencySymbol={currencySymbol}
        onBack={() => setPage('hub')}
        onRefresh={loadHub}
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
        milestones={hub.referralMilestones}
        claimedMilestoneIds={hub.claimedMilestoneIds}
        onRefreshHub={loadHub}
        onUserUpdate={onUserUpdate}
        onBack={() => setPage('hub')}
      />
    );
  }
  if (page === 'promo') {
    return (
      <PromoCodeView
        token={token}
        user={user}
        hub={hub}
        currencySymbol={currencySymbol}
        onBack={() => setPage('hub')}
        onRefresh={loadHub}
        onUserUpdate={onUserUpdate}
      />
    );
  }
  if (page === 'vip') {
    return (
      <SubPageShell title="VIP Benefits" onBack={() => setPage('hub')} bgClass="bg-[#f4f5f7]">
        <div className="p-4">
          {vipLevels.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">
              No VIP levels configured yet.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl bg-white shadow-xs">
              <table className="w-full text-xs">
                <thead className="bg-[#074748] text-[#facc15]">
                  <tr>
                    <th className="px-3 py-3 text-left">Level</th>
                    <th className="px-3 py-3 text-right">Turnover</th>
                    <th className="px-3 py-3 text-right">Rebate</th>
                    <th className="px-3 py-3 text-right">Bonus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vipLevels.map((v) => (
                    <tr key={v.id}>
                      <td className="px-3 py-3 font-bold text-amber-600">{v.levelName}</td>
                      <td className="px-3 py-3 text-right font-mono-num text-slate-600">
                        {formatMoney(v.minTurnover, currencySymbol)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num text-teal-600 font-bold">
                        {v.rebatePercent}%
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num text-slate-900 font-bold">
                        {formatMoney(v.upgradeBonus, currencySymbol)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </SubPageShell>
    );
  }

  const unclaimedBonusCount = hub.bonusRules.filter(
    (r) => !hub.claimedBonusIds.includes(r.id)
  ).length;
  const unclaimedMilestonesCount = hub.referralMilestones.filter(
    (m) => !hub.claimedMilestoneIds.includes(m.id) && hub.stats.validReferrals >= m.requiredReferrals
  ).length;

  const tiles: Array<{
    id: RewardPage;
    label: string;
    icon: typeof Gift;
    gradient: string;
    iconColor: string;
    badge?: number;
  }> = [
    {
      id: 'bonus',
      label: 'Bonus',
      icon: Gift,
      gradient: 'from-[#16d39a] to-[#00b894]',
      iconColor: 'text-[#00b894]',
      badge: unclaimedBonusCount,
    },
    {
      id: 'signin',
      label: 'Sign In',
      icon: CalendarCheck,
      gradient: 'from-[#38bdf8] to-[#3b82f6]',
      iconColor: 'text-[#3b82f6]',
      badge: hub.signInPlan.enabled && !hub.stats.signedInToday ? 1 : 0,
    },
    {
      id: 'rescue',
      label: 'Rescue fund',
      icon: Coins,
      gradient: 'from-[#fde047] to-[#f59e0b]',
      iconColor: 'text-[#f59e0b]',
    },
    {
      id: 'invite',
      label: 'Invite Friends',
      icon: UserPlus,
      gradient: 'from-[#fb7185] to-[#e11d48]',
      iconColor: 'text-[#e11d48]',
      badge: unclaimedMilestonesCount,
    },
    {
      id: 'promo',
      label: 'Promo Code',
      icon: Percent,
      gradient: 'from-[#22d3ee] to-[#06b6d4]',
      iconColor: 'text-[#06b6d4]',
      badge: hub.publicPromoCodes.length,
    },
  ];

  // Progress bar across real VIP levels (or total bet progress)
  const nextVip = vipLevels.find((v) => v.minTurnover > hub.stats.totalBet) || vipLevels[vipLevels.length - 1];
  const vipPct = nextVip && nextVip.minTurnover > 0
    ? Math.min(100, (hub.stats.totalBet / nextVip.minTurnover) * 100)
    : 0;

  return (
    <div className="mx-auto max-w-md overflow-hidden rounded-3xl bg-white shadow-xl">
      {/* Top warm orange-amber backdrop + VIP card matching screenshot 114343 */}
      <div className="relative bg-gradient-to-br from-[#ff8a3d] via-[#f97316] to-[#ef4444] p-4 pb-6">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#e7ccb0] via-[#dfc0a0] to-[#c89e78] p-4 text-[#2d241c] shadow-lg">
          <Award className="pointer-events-none absolute -right-6 top-5 h-32 w-32 text-[#9c724c]/20 stroke-[1.2]" />

          {/* Sign In ribbon */}
          <button
            type="button"
            onClick={() => setPage('signin')}
            className="absolute right-0 top-0 inline-flex h-7 items-center gap-1 rounded-bl-full bg-gradient-to-r from-[#b91c1c] to-[#ef4444] pl-3.5 pr-2 text-[11px] font-bold text-white cursor-pointer"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Sign In
            <ChevronRight className="h-3 w-3" />
          </button>

          <div className="relative z-10 flex items-center gap-3.5 pt-2">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-3 border-white/90 bg-gradient-to-br from-[#0a4b4c] to-[#042c2d] text-[#facc15]">
              <User className="h-8 w-8" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="font-mono-num text-[15px] font-extrabold text-[#1f1812] truncate">
                  {user.phone}
                </span>
                <button type="button" onClick={copyPhone} aria-label="Copy ID" className="text-[#4a3728] cursor-pointer">
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <p className="text-[11px] text-[#5a4636] truncate">
                Nickname: {user.nickname || 'Member'}
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <span className="font-mono-num text-xl font-extrabold text-[#2a221b]">
                  {formatMoney(user.balance, currencySymbol)}
                </span>
                <button
                  type="button"
                  onClick={refreshBalance}
                  aria-label="Refresh balance"
                  className="text-[#5a4636] hover:text-black cursor-pointer"
                >
                  <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>
          </div>

          {/* VIP progress line */}
          <div className="relative z-10 mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#4a3728]">
              <span className="inline-flex items-center gap-1">
                <Award className="h-3.5 w-3.5 text-[#7c5c3e]" />
                {user.vipLevel || 'VIP1'}
              </span>
              <button
                type="button"
                onClick={() => setPage('vip')}
                className="inline-flex items-center gap-0.5 text-[#3d2e20] hover:text-black cursor-pointer"
              >
                Benefits <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="h-1.5 w-full rounded-full bg-black/15 overflow-hidden">
              <div className="h-full rounded-full bg-white transition-all" style={{ width: `${vipPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* 2-Column Vibrant Reward Tiles matching screenshot 114343 */}
      <div className="bg-white p-4">
        <div className="grid grid-cols-2 gap-3.5">
          {tiles.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => setPage(tile.id)}
                className={`relative flex h-32 flex-col items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-gradient-to-br ${tile.gradient} p-3 text-white shadow-sm active:scale-[0.97] transition-transform cursor-pointer`}
              >
                <span className="pointer-events-none absolute -top-4 -right-4 h-16 w-16 rounded-full bg-white/15" />
                <span className="pointer-events-none absolute -bottom-5 -left-5 h-16 w-16 rounded-full bg-white/10" />
                <span className={`relative flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-sm ${tile.iconColor}`}>
                  <Icon className="h-6 w-6 stroke-[2.2]" />
                  {tile.badge !== undefined && tile.badge > 0 && (
                    <span className="absolute -right-2 -top-1.5 flex min-w-[20px] h-5 items-center justify-center rounded-full bg-[#ef4444] px-1 text-[10px] font-bold text-white shadow-xs">
                      {tile.badge}
                    </span>
                  )}
                </span>
                <span className="text-[14px] font-bold drop-shadow-xs">{tile.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

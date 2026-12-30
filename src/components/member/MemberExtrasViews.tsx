import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Award,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Gem,
  Hand,
  MailOpen,
  Rocket,
  Share2,
  Target,
  Trash2,
  UserCircle2,
  Users,
} from 'lucide-react';
import type {
  AuthUser,
  MemberMessageItem,
  MissionItem,
  ReferralMilestoneItem,
  ReferralSummary,
  TransactionItem,
} from '../../types';
import { apiRequest, formatMoney } from '../../lib/api';
import {
  isCloudPlayerToken,
  loadCloudPlayerTransactions,
  submitCloudSuggestion,
} from '../../lib/firebasePlayer';
import {
  NoDataView,
  SubPageShell,
  formatMonthDay,
  formatShortDateTime,
} from './MemberShell';

interface InviteFriendsViewProps {
  token: string;
  user: AuthUser;
  currencySymbol: string;
  milestones?: ReferralMilestoneItem[];
  claimedMilestoneIds?: string[];
  onRefreshHub?: () => void;
  onUserUpdate?: (u: AuthUser) => void;
  onBack: () => void;
}

export function InviteFriendsView({
  token,
  user,
  currencySymbol,
  milestones = [],
  claimedMilestoneIds = [],
  onRefreshHub,
  onUserUpdate,
  onBack,
}: InviteFriendsViewProps) {
  const [tab, setTab] = useState<'overview' | 'rewards' | 'earnings' | 'records' | 'invited'>('overview');
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [qrSvg, setQrSvg] = useState('');
  const [copied, setCopied] = useState(false);
  const [calcInvites, setCalcInvites] = useState(1);
  const [claimBusy, setClaimBusy] = useState<string | null>(null);
  const [claimMsg, setClaimMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [refTrx, setRefTrx] = useState<TransactionItem[]>([]);
  const [localMilestones, setLocalMilestones] = useState<ReferralMilestoneItem[]>(milestones);
  const [localClaimed, setLocalClaimed] = useState<string[]>(claimedMilestoneIds);

  useEffect(() => {
    setLocalMilestones(milestones);
    setLocalClaimed(claimedMilestoneIds);
  }, [milestones, claimedMilestoneIds]);

  useEffect(() => {
    if (isCloudPlayerToken(token)) {
      loadCloudPlayerTransactions()
        .then((txs) =>
          setRefTrx(
            txs.filter(
              (t) =>
                t.methodName === 'Referral Reward' ||
                t.note.toLowerCase().includes('referral')
            )
          )
        )
        .catch(() => {});
      return;
    }
    if (milestones.length === 0) {
      apiRequest<{ referralMilestones: ReferralMilestoneItem[]; claimedMilestoneIds: string[] }>(
        '/api/player/rewards-hub',
        { token }
      )
        .then((res) => {
          setLocalMilestones(res.referralMilestones);
          setLocalClaimed(res.claimedMilestoneIds);
        })
        .catch(() => {});
    }
    apiRequest<{ transactions: TransactionItem[] }>('/api/player/transactions', { token })
      .then((res) =>
        setRefTrx(
          res.transactions.filter(
            (t) =>
              t.methodName === 'Referral Reward' ||
              t.note.toLowerCase().includes('referral')
          )
        )
      )
      .catch(() => {});
  }, [token, milestones.length]);

  const code = summary?.referralCode || user.referralCode;
  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?r=${encodeURIComponent(code)}`
      : `https://dockplay/?r=${encodeURIComponent(code)}`;

  useEffect(() => {
    if (isCloudPlayerToken(token)) return;
    apiRequest<ReferralSummary>('/api/player/referrals', { token })
      .then(setSummary)
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    QRCode.toDataURL(inviteUrl, { width: 160, margin: 1, color: { dark: '#111827', light: '#ffffff' } })
      .then(setQrSvg)
      .catch(() => {});
  }, [inviteUrl]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleShare() {
    if (navigator.share) {
      await navigator.share({ title: 'dockplay Invite', text: `Join dockplay with my code: ${code}`, url: inviteUrl }).catch(() => {});
    } else {
      handleCopy();
    }
  }

  return (
    <SubPageShell title="Invite Friends" onBack={onBack} bgClass="bg-[#f4f5f7]">
      <div className="flex items-center border-b border-slate-200 bg-white overflow-x-auto no-scrollbar">
        {([
          ['overview', 'Overview'],
          ['rewards', 'Rewards'],
          ['earnings', 'Earnings'],
          ['records', 'Records'],
          ['invited', 'Invited'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`relative flex-1 min-w-[74px] h-11 text-[13px] font-medium whitespace-nowrap cursor-pointer ${
              tab === key ? 'text-[#1aa3e8] font-semibold' : 'text-slate-600'
            }`}
          >
            {label}
            {tab === key && <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#1aa3e8]" />}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="p-3.5 space-y-3.5">
          {/* Share with friends card matching screenshot */}
          <div className="rounded-2xl bg-[#eef2ff]/80 border border-indigo-100 p-4 space-y-3">
            <p className="text-[13px] font-bold text-indigo-800">Share with your friends</p>
            <div className="flex items-center gap-3">
              <div className="shrink-0 overflow-hidden rounded-lg bg-white p-1.5 border border-slate-200 text-center">
                {qrSvg ? (
                  <img src={qrSvg} alt="Referral QR code" className="h-[76px] w-[76px]" />
                ) : (
                  <div className="h-[76px] w-[76px] bg-slate-100 animate-pulse rounded" />
                )}
                <span className="mt-1 block rounded bg-indigo-900 px-1 py-0.5 text-[8px] font-semibold text-white">
                  {code}
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 border border-slate-200">
                  <span className="truncate text-[11px] font-mono-num text-slate-600 flex-1">
                    {inviteUrl}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    aria-label="Copy link"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-900 text-white cursor-pointer"
                  >
                    {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#074748] text-xs font-bold text-[#facc15] hover:bg-[#0b5c5d] cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  {copied ? 'Link Copied!' : 'Share Invite Link'}
                </button>
              </div>
            </div>
          </div>

          {/* 2x2 Gradient Stat Tiles matching screenshot */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-gradient-to-br from-[#38bdf8] to-[#0ea5e9] p-4 text-center text-white shadow-xs">
              <p className="text-[11px] opacity-90">Today&apos;s Income</p>
              <p className="mt-1 font-mono-num text-xl font-bold">
                {formatMoney(summary?.todayIncome ?? 0, currencySymbol)}
              </p>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-[#c084fc] to-[#a855f7] p-4 text-center text-white shadow-xs">
              <p className="text-[11px] opacity-90">Yesterday&apos;s Income</p>
              <p className="mt-1 font-mono-num text-xl font-bold">
                {formatMoney(summary?.yesterdayIncome ?? 0, currencySymbol)}
              </p>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-[#a78bfa] to-[#c084fc] p-4 text-center text-white shadow-xs">
              <p className="text-[11px] opacity-90">Registers</p>
              <p className="mt-1 font-mono-num text-xl font-bold">{summary?.referredCount ?? 0}</p>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-[#60a5fa] to-[#38bdf8] p-4 text-center text-white shadow-xs">
              <p className="text-[11px] opacity-90">Valid Referral</p>
              <p className="mt-1 font-mono-num text-xl font-bold">{summary?.validReferrals ?? 0}</p>
            </div>
          </div>

          {/* Tier card */}
          <div className="rounded-2xl bg-gradient-to-br from-[#dcebff] to-[#bfd9ff] p-4 space-y-3 border border-blue-200/70">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-600">My Tier</p>
                <p className="font-display text-2xl font-extrabold text-slate-800">
                  {user.vipLevel || 'L1'}
                </p>
              </div>
              <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-slate-700">
                Total Earned: {formatMoney(summary?.totalEarned ?? 0, currencySymbol)}
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-blue-600" />
                  Qualified Invitees
                </span>
                <span className="font-mono-num font-bold">
                  {summary?.validReferrals ?? 0} / 5
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/70 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2563eb] transition-all"
                  style={{ width: `${Math.min(100, ((summary?.validReferrals ?? 0) / 5) * 100)}%` }}
                />
              </div>
            </div>
          </div>
          {/* Real Income Calculator driven by admin milestones */}
          {localMilestones.length > 0 && (
            <div className="rounded-2xl bg-gradient-to-br from-[#ec4899] via-[#7c3aed] to-[#2563eb] p-4 text-white space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-display text-base font-bold">
                  <Coins className="h-5 w-5 text-[#facc15]" />
                  Income calculator
                </span>
                <span className="font-mono-num text-xl font-extrabold text-[#fde047]">
                  {formatMoney(
                    Math.round(
                      (localMilestones[0].bonusAmount / Math.max(1, localMilestones[0].requiredReferrals)) *
                        calcInvites *
                        100
                    ) / 100,
                    currencySymbol
                  )}
                </span>
              </div>
              <p className="text-xs opacity-95">
                Invite <span className="font-mono-num font-bold text-[#fde047]">{calcInvites}</span> valid friends, estimated reward
              </p>
              <input
                type="range"
                min={1}
                max={100}
                value={calcInvites}
                onChange={(e) => setCalcInvites(Number(e.target.value))}
                className="w-full accent-[#fde047] cursor-pointer"
              />
            </div>
          )}
        </div>
      )}

      {tab === 'rewards' && (
        <div className="p-3.5 space-y-3">
          {claimMsg && (
            <p
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                claimMsg.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-rose-50 border-rose-200 text-rose-600'
              }`}
            >
              {claimMsg.text}
            </p>
          )}
          {localMilestones.length === 0 ? (
            <div className="rounded-2xl bg-white">
              <NoDataView label="No referral milestones configured" />
            </div>
          ) : (
            localMilestones.map((m, idx) => {
              const current = summary?.validReferrals ?? 0;
              const claimed = localClaimed.includes(m.id);
              const unlocked = !claimed && current >= m.requiredReferrals;
              const medalColors = ['text-rose-500', 'text-emerald-500', 'text-blue-500', 'text-purple-500', 'text-amber-500'];
              return (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-[#eef2f6] p-3.5 border border-slate-200/70"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white shadow-xs ${medalColors[idx % medalColors.length]}`}>
                      <Award className="h-7 w-7" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-slate-700">
                        Over {m.requiredReferrals} valid referral in total.
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 font-mono-num text-xs font-bold text-slate-600">
                        <Coins className="h-3.5 w-3.5 text-amber-500" />
                        {formatMoney(m.bonusAmount, currencySymbol)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <p className="font-mono-num text-xs font-bold text-sky-600">
                      {current} <span className="text-slate-400">/ {m.requiredReferrals}</span>
                    </p>
                    <button
                      type="button"
                      disabled={claimed || !unlocked || claimBusy === m.id}
                      onClick={async () => {
                        setClaimMsg(null);
                        setClaimBusy(m.id);
                        try {
                          const res = await apiRequest<{ claimed: number; user: AuthUser }>(
                            `/api/player/rewards/milestone/${m.id}/claim`,
                            { method: 'POST', token }
                          );
                          setLocalClaimed((prev) => [...prev, m.id]);
                          onUserUpdate?.(res.user);
                          onRefreshHub?.();
                          setClaimMsg({
                            kind: 'ok',
                            text: `Claimed +${formatMoney(res.claimed, currencySymbol)}!`,
                          });
                        } catch (err) {
                          setClaimMsg({
                            kind: 'err',
                            text: err instanceof Error ? err.message : 'Claim failed.',
                          });
                        } finally {
                          setClaimBusy(null);
                        }
                      }}
                      className={`h-7 rounded-lg px-3.5 text-[11px] font-bold text-white cursor-pointer ${
                        claimed
                          ? 'bg-slate-400 cursor-default'
                          : unlocked
                            ? 'bg-gradient-to-r from-[#8b5cf6] to-[#6366f1] shadow-xs'
                            : 'bg-gradient-to-r from-[#a78bfa] to-[#818cf8] opacity-65 cursor-not-allowed'
                      }`}
                    >
                      {claimed ? 'Claimed' : claimBusy === m.id ? '...' : unlocked ? 'Claim' : 'Available'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'earnings' && (
        <div className="p-3.5 space-y-3.5">
          <div className="rounded-2xl bg-white p-4 shadow-xs space-y-3">
            <p className="text-center text-sm font-bold text-slate-800">
              Today&apos;s Income:{' '}
              <span className="font-mono-num text-indigo-700">
                {formatMoney(summary?.todayIncome ?? 0, currencySymbol)}
              </span>
            </p>
            <div className="rounded-xl bg-[#eef2f6] p-3.5 space-y-2 text-xs text-slate-600">
              <div className="flex justify-between"><span>Invitation Rewards</span><span className="font-mono-num font-bold text-indigo-800">{formatMoney(summary?.todayIncome ?? 0, currencySymbol)}</span></div>
              <div className="flex justify-between"><span>Valid Referral</span><span className="font-mono-num font-bold text-indigo-800">{summary?.validReferrals ?? 0}</span></div>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-xs space-y-3">
            <p className="text-center text-sm font-bold text-slate-800">
              Total Income:{' '}
              <span className="font-mono-num text-indigo-700">
                {formatMoney(summary?.totalEarned ?? 0, currencySymbol)}
              </span>
            </p>
            <div className="rounded-xl bg-[#eef2f6] p-3.5 space-y-2 text-xs text-slate-600">
              <div className="flex justify-between"><span>Invitation Rewards</span><span className="font-mono-num font-bold text-indigo-800">{formatMoney(summary?.totalEarned ?? 0, currencySymbol)}</span></div>
              <div className="flex justify-between"><span>Registers</span><span className="font-mono-num font-bold text-indigo-800">{summary?.referredCount ?? 0}</span></div>
              <div className="flex justify-between"><span>Valid Referral</span><span className="font-mono-num font-bold text-indigo-800">{summary?.validReferrals ?? 0}</span></div>
              <div className="flex justify-between"><span>Depositors</span><span className="font-mono-num font-bold text-indigo-800">{summary?.validReferrals ?? 0}</span></div>
            </div>
          </div>
        </div>
      )}

      {tab === 'records' && (
        <div className="flex min-h-[75vh] flex-col bg-white">
          <div className="grid grid-cols-3 bg-[#f3f4f6] px-4 py-2.5 text-[11px] font-semibold text-slate-500">
            <span>Date</span>
            <span className="text-center">Reward</span>
            <span className="text-right">Amount</span>
          </div>
          <div className="flex-1">
            {refTrx.length === 0 ? (
              <NoDataView />
            ) : (
              <div className="divide-y divide-slate-100">
                {refTrx.map((t) => (
                  <div key={t.id} className="grid grid-cols-3 items-center px-4 py-3 text-xs">
                    <span className="font-mono-num text-slate-500">{t.createdAt.slice(0, 10)}</span>
                    <span className="text-center font-medium text-slate-800 truncate">{t.note || 'Referral'}</span>
                    <span className="text-right font-mono-num font-bold text-emerald-600">
                      +{formatMoney(t.amount, currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm font-bold text-slate-800">
            <span>Total</span>
            <span className="font-mono-num">
              {formatMoney(refTrx.reduce((a, t) => a + t.amount, 0), currencySymbol)}
            </span>
          </div>
        </div>
      )}

      {tab === 'invited' && (
        <div className="bg-white min-h-[75vh]">
          {/* Diamond L1 summary strip matching screenshot */}
          <div className="grid grid-cols-5 gap-2.5 p-3 border-b border-slate-100">
            <div className="col-span-3 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-[#e0f2fe] to-[#eff6ff] p-3">
              <div className="text-center shrink-0">
                <Gem className="h-9 w-9 text-[#0ea5e9] mx-auto" />
                <span className="text-xs font-extrabold italic text-slate-700">{user.vipLevel || 'L1'}</span>
              </div>
              <div className="flex-1 space-y-1.5 text-center text-xs">
                <div className="rounded-lg bg-white/80 py-1 px-2">
                  <span className="text-[10px] text-slate-500 block">Registers</span>
                  <span className="font-mono-num font-bold text-sky-600">{summary?.referredCount ?? 0}</span>
                </div>
                <div className="rounded-lg bg-white/80 py-1 px-2">
                  <span className="text-[10px] text-slate-500 block">Valid Referral</span>
                  <span className="font-mono-num font-bold text-sky-600">{summary?.validReferrals ?? 0}</span>
                </div>
              </div>
            </div>
            <div className="col-span-2 flex flex-col justify-between gap-1.5">
              {([
                ['Today', (summary?.referredUsers || []).filter((r) => r.joinedAt.slice(0, 10) === new Date().toISOString().slice(0, 10)).length],
                ['Yesterday', (summary?.referredUsers || []).filter((r) => r.joinedAt.slice(0, 10) === new Date(Date.now() - 86400000).toISOString().slice(0, 10)).length],
                ['Month', (summary?.referredUsers || []).filter((r) => r.joinedAt.slice(0, 7) === new Date().toISOString().slice(0, 7)).length],
              ] as const).map(([label, cnt]) => (
                <div key={label} className="flex items-center justify-between rounded-lg bg-[#fef3c7]/60 px-2.5 py-1 text-[11px]">
                  <span className="text-amber-700 font-medium">{label}</span>
                  <span className="font-mono-num font-bold text-amber-800">+{cnt}</span>
                </div>
              ))}
            </div>
          </div>

          {summary && summary.referredUsers.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {summary.referredUsers.map((ref, idx) => (
                <div key={idx} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="font-mono-num text-sm font-semibold text-slate-800">{ref.phoneMasked}</p>
                    <p className="text-[11px] text-slate-400 font-mono-num">
                      {formatShortDateTime(ref.joinedAt)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      ref.qualified ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {ref.qualified ? 'Qualified' : 'Registered'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <NoDataView />
          )}
        </div>
      )}
    </SubPageShell>
  );
}

interface MissionViewProps {
  user: AuthUser;
  missions: MissionItem[];
  currencySymbol: string;
  onBack: () => void;
}

export function MissionView({ user, missions, currencySymbol, onBack }: MissionViewProps) {
  const [tab, setTab] = useState<'progress' | 'upcoming' | 'finished'>('progress');
  const activeMissions = tab === 'progress' ? missions.filter((m) => m.active) : [];

  return (
    <SubPageShell title="Mission" onBack={onBack} bgClass="bg-[#f4f5f7]">
      {/* Vivid gradient top player card matching screenshot */}
      <div className="relative overflow-hidden bg-gradient-to-r from-[#0ea5e9] via-[#6366f1] to-[#ec4899] px-5 pt-5 pb-12 text-white">
        <div className="flex items-center gap-3.5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-white/80 bg-white/20">
            <UserCircle2 className="h-10 w-10 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold truncate">{user.nickname || user.phone}</p>
            <p className="mt-0.5 font-mono-num text-2xl font-extrabold">
              {formatMoney(user.balance, currencySymbol)}
            </p>
          </div>
        </div>
      </div>

      {/* Floating 3-tab card */}
      <div className="px-3 -mt-6">
        <div className="grid grid-cols-3 rounded-2xl bg-white p-1.5 shadow-sm">
          {([
            ['progress', 'In Progress', Rocket],
            ['upcoming', 'Coming soon', Clock],
            ['finished', 'Finished', Hand],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex h-10 items-center justify-center gap-1 rounded-xl text-[12px] font-semibold whitespace-nowrap cursor-pointer ${
                tab === key ? 'text-[#f43f5e] bg-rose-50' : 'text-slate-600'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-3.5 space-y-3">
        {activeMissions.length === 0 ? (
          <div className="rounded-2xl bg-white">
            <NoDataView label={tab === 'progress' ? 'No active missions' : 'No data'} />
          </div>
        ) : (
          activeMissions.map((m) => (
            <div key={m.id} className="rounded-2xl bg-white p-4 shadow-xs space-y-2.5 border border-slate-100">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                    <Target className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-[14px] font-bold text-slate-900">{m.title}</h3>
                    {m.description && <p className="text-xs text-slate-500 mt-0.5">{m.description}</p>}
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-sky-50 px-2.5 py-1 font-mono-num text-xs font-bold text-sky-700">
                  +{formatMoney(m.rewardAmount, currencySymbol)}
                </span>
              </div>
              {m.requirement && (
                <p className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
                  {m.requirement}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </SubPageShell>
  );
}

interface RebateViewProps {
  token: string;
  user: AuthUser;
  transactions: TransactionItem[];
  currencySymbol: string;
  onBack: () => void;
  onUserUpdate: (u: AuthUser) => void;
  onTxCreated: (tx: TransactionItem) => void;
}

export function RebateView({
  token,
  user,
  transactions,
  currencySymbol,
  onBack,
  onUserUpdate,
}: RebateViewProps) {
  const [tab, setTab] = useState<'my' | 'history'>('my');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const today = new Date().toISOString().slice(0, 10);
  const rebateHistory = useMemo(
    () => transactions.filter((t) => t.methodName === 'Rebate' || t.note.toLowerCase().includes('rebate')),
    [transactions]
  );

  async function handleClaim() {
    setFeedback(null);
    if (isCloudPlayerToken(token)) {
      setFeedback({
        kind: 'err',
        text: 'Automatic rebate claims require a live backend server (VITE_API_BASE_URL). Admin can credit rebates manually.',
      });
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ claimed: number; user: AuthUser }>('/api/player/rebates/claim', {
        method: 'POST',
        token,
      });
      onUserUpdate(res.user);
      setFeedback({
        kind: 'ok',
        text: `Claimed ${formatMoney(res.claimed, currencySymbol)} to your main wallet.`,
      });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Claim failed.' });
    } finally {
      setBusy(false);
    }
  }

  const rows = [
    { label: 'Date', val: today, color: 'bg-[#f87171]', bar: 'bg-[#fb923c]' },
    { label: 'Slot', val: user.rebateBalance.toFixed(2), color: 'bg-[#6366f1]', bar: 'bg-[#38bdf8]' },
    { label: 'Live', val: '0.00', color: 'bg-[#c084fc]', bar: 'bg-[#a855f7]' },
    { label: 'Sports', val: '0.00', color: 'bg-[#10b981]', bar: 'bg-[#14b8a6]' },
    { label: 'Poker', val: '0.00', color: 'bg-[#f472b6]', bar: 'bg-[#ec4899]' },
    { label: 'Fish', val: '0.00', color: 'bg-[#818cf8]', bar: 'bg-[#60a5fa]' },
    { label: 'Total', val: user.rebateBalance.toFixed(2), color: 'bg-[#60a5fa]', bar: 'bg-[#3b82f6]' },
  ];

  return (
    <SubPageShell title="Rebate" onBack={onBack} bgClass="bg-[#f4f5f7]">
      <div className="flex min-h-full flex-col">
        <div className="grid grid-cols-2 border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setTab('my')}
            className={`relative h-12 text-[15px] font-medium cursor-pointer ${
              tab === 'my' ? 'text-[#1aa3e8]' : 'text-slate-700'
            }`}
          >
            My Rebates
            {tab === 'my' && <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#1aa3e8]" />}
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`relative h-12 text-[15px] font-medium cursor-pointer ${
              tab === 'history' ? 'text-[#1aa3e8]' : 'text-slate-700'
            }`}
          >
            Rebate History
            {tab === 'history' && <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#1aa3e8]" />}
          </button>
        </div>

        {tab === 'my' ? (
          <div className="flex-1 p-3.5 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              {rows.map((r) => (
                <div
                  key={r.label}
                  className="flex h-12 items-center overflow-hidden rounded-xl bg-white shadow-xs"
                >
                  <span
                    className={`flex h-full w-24 shrink-0 items-center justify-center text-[14px] font-semibold text-white ${r.color}`}
                  >
                    {r.label}
                  </span>
                  <span className="flex-1 px-4 text-right font-mono-num text-[17px] font-medium text-[#e07a5f]">
                    {r.val}
                  </span>
                  <span className={`h-full w-1.5 shrink-0 ${r.bar}`} />
                </div>
              ))}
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
            </div>

            <button
              type="button"
              disabled={busy || user.rebateBalance <= 0}
              onClick={handleClaim}
              className="h-12 w-full rounded-xl bg-[#f43f5e] text-[15px] font-bold text-white shadow-md hover:bg-[#e11d48] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Claiming...' : 'Claim'}
            </button>
          </div>
        ) : (
          <div className="flex-1 bg-white">
            <div className="flex items-center gap-2.5 bg-white px-3.5 py-2.5 border-b border-slate-100">
              <span className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#1aa3e8] px-3 text-xs font-semibold text-white">
                <Check className="h-3.5 w-3.5" /> All
              </span>
              <span className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#1aa3e8] px-2.5 text-xs font-medium text-[#1aa3e8] font-mono-num">
                <Calendar className="h-3.5 w-3.5" />
                {formatMonthDay(new Date())}
              </span>
            </div>
            {rebateHistory.length === 0 ? (
              <NoDataView />
            ) : (
              <div className="divide-y divide-slate-100">
                {rebateHistory.map((trx) => (
                  <div key={trx.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-800">{trx.note || 'Rebate'}</span>
                      <span className="font-mono-num text-xs text-slate-400">
                        {trx.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-xs text-slate-500">Order no.: {trx.id}</span>
                      <span className="font-mono-num text-sm font-bold text-emerald-600">
                        +{formatMoney(trx.amount, currencySymbol)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-center gap-1.5 border-t border-rose-200 bg-white px-3 py-2 text-xs text-rose-500">
          <AlertCircle className="h-4 w-4 shrink-0 fill-amber-500 text-white" />
          Reminder: The data above is based on GMT + 6
        </div>
      </div>
    </SubPageShell>
  );
}

interface InternalMessageViewProps {
  token: string;
  onBack: () => void;
  onUnreadChange: (count: number) => void;
}

export function InternalMessageView({ token, onBack, onUnreadChange }: InternalMessageViewProps) {
  const [tab, setTab] = useState<'inbox' | 'outbox'>('inbox');
  const [messages, setMessages] = useState<MemberMessageItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const syncUnread = (list: MemberMessageItem[]) => {
    onUnreadChange(list.filter((m) => m.direction === 'inbox' && !m.read).length);
  };

  useEffect(() => {
    if (isCloudPlayerToken(token)) {
      setMessages([]);
      syncUnread([]);
      return;
    }
    apiRequest<{ messages: MemberMessageItem[] }>('/api/player/messages', { token })
      .then((res) => {
        setMessages(res.messages);
        syncUnread(res.messages);
      })
      .catch(() => {});
  }, [token]);

  const list = messages.filter((m) => m.direction === tab);
  const allSelected = list.length > 0 && list.every((m) => selectedIds.includes(m.id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAll = () => {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(list.map((m) => m.id));
  };

  async function markRead(ids: string[]) {
    const res = await apiRequest<{ messages: MemberMessageItem[] }>('/api/player/messages/read', {
      method: 'POST',
      token,
      body: { ids },
    });
    setMessages(res.messages);
    syncUnread(res.messages);
  }

  async function deleteSelected() {
    if (selectedIds.length === 0) return;
    const res = await apiRequest<{ messages: MemberMessageItem[] }>('/api/player/messages/delete', {
      method: 'POST',
      token,
      body: { ids: selectedIds },
    });
    setMessages(res.messages);
    setSelectedIds([]);
    syncUnread(res.messages);
  }

  return (
    <SubPageShell title="Internal Message" onBack={onBack} bgClass="bg-white">
      <div className="grid grid-cols-2 border-b border-slate-200 bg-white">
        {(['inbox', 'outbox'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setSelectedIds([]);
            }}
            className={`relative h-12 text-[15px] font-medium capitalize cursor-pointer ${
              tab === key ? 'text-[#1aa3e8]' : 'text-slate-700'
            }`}
          >
            {key}
            {tab === key && <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#1aa3e8]" />}
          </button>
        ))}
      </div>

      {/* Action toolbar matching screenshot */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 bg-white">
        <button
          type="button"
          onClick={toggleAll}
          className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer"
        >
          <span
            className={`flex h-5 w-5 items-center justify-center rounded border ${
              allSelected ? 'border-[#1aa3e8] bg-[#1aa3e8] text-white' : 'border-slate-300'
            }`}
          >
            {allSelected && <Check className="h-3.5 w-3.5" />}
          </span>
          Select all
        </button>

        <div className="flex items-center gap-3 text-slate-500">
          <button
            type="button"
            aria-label="Mark read"
            onClick={() => markRead(selectedIds)}
            className="hover:text-[#1aa3e8] cursor-pointer"
          >
            <MailOpen className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Delete selected"
            onClick={deleteSelected}
            className="hover:text-rose-500 cursor-pointer"
          >
            <Trash2 className="h-5 w-5" />
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <NoDataView />
      ) : (
        <div className="divide-y divide-slate-100">
          {list.map((m) => {
            const checked = selectedIds.includes(m.id);
            const open = expandedId === m.id;
            return (
              <div key={m.id} className="px-4 py-3 hover:bg-slate-50">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    aria-label="Select message"
                    onClick={() => toggleSelect(m.id)}
                    className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded border cursor-pointer ${
                      checked ? 'border-[#1aa3e8] bg-[#1aa3e8] text-white' : 'border-slate-300'
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExpandedId(open ? null : m.id);
                      if (!m.read && m.direction === 'inbox') markRead([m.id]);
                    }}
                    className="min-w-0 flex-1 text-left space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        {!m.read && m.direction === 'inbox' && (
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        )}
                        Sender: {m.sender}
                      </span>
                      <span className="font-mono-num shrink-0">{formatShortDateTime(m.createdAt)}</span>
                    </div>
                    <p className="text-[13px] font-medium text-slate-800 truncate">
                      Title: {m.title}
                    </p>
                    {open && (
                      <p className="pt-1.5 text-xs leading-relaxed text-slate-600 whitespace-pre-wrap">
                        {m.body}
                      </p>
                    )}
                  </button>
                  <ChevronRight
                    className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                      open ? 'rotate-90' : ''
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SubPageShell>
  );
}

interface SuggestionViewProps {
  token: string;
  onBack: () => void;
}

const ISSUE_TYPES = [
  'Deposit Issue',
  'Withdrawal Issue',
  'Game Issue',
  'Account / Security',
  'Feature Suggestion',
  'Other',
];

function generateCode(): string {
  return String(Math.floor(10000 + Math.random() * 90000));
}

export function SuggestionView({ token, onBack }: SuggestionViewProps) {
  const [issueType, setIssueType] = useState('');
  const [content, setContent] = useState('');
  const [captcha, setCaptcha] = useState(() => generateCode());
  const [captchaInput, setCaptchaInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, '#eef2ff');
    grad.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Noise lines
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = i % 2 === 0 ? '#22d3ee' : '#a855f7';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, Math.random() * canvas.height);
      ctx.bezierCurveTo(
        35, Math.random() * canvas.height,
        75, Math.random() * canvas.height,
        canvas.width, Math.random() * canvas.height
      );
      ctx.stroke();
    }
    // Digits
    const colors = ['#0284c7', '#7e22ce', '#0f766e', '#be123c', '#334155'];
    ctx.font = 'italic bold 24px monospace';
    captcha.split('').forEach((ch, idx) => {
      ctx.save();
      ctx.translate(16 + idx * 20, 28 + (idx % 2 === 0 ? 2 : -2));
      ctx.rotate((Math.random() - 0.5) * 0.25);
      ctx.fillStyle = colors[idx % colors.length];
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
  }, [captcha]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!issueType) {
      setFeedback({ kind: 'err', text: 'Please select the type of issue.' });
      return;
    }
    if (captchaInput.trim() !== captcha) {
      setFeedback({ kind: 'err', text: 'Verification code does not match.' });
      setCaptcha(generateCode());
      setCaptchaInput('');
      return;
    }
    setBusy(true);
    try {
      if (isCloudPlayerToken(token)) {
        await submitCloudSuggestion(issueType, content);
      } else {
        await apiRequest('/api/player/suggestions', {
          method: 'POST',
          token,
          body: { issueType, content },
        });
      }
      setIssueType('');
      setContent('');
      setCaptchaInput('');
      setCaptcha(generateCode());
      setFeedback({ kind: 'ok', text: 'Thank you! Your message has been sent to our team.' });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Submit failed.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SubPageShell title="Complaint / suggestion" onBack={onBack} bgClass="bg-white">
      <form onSubmit={handleSubmit} className="p-4 space-y-4">
        <select
          value={issueType}
          onChange={(e) => setIssueType(e.target.value)}
          className="h-12 w-full rounded-xl bg-[#f1f3f5] px-4 text-[14px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400"
        >
          <option value="">* Please select the type of issue</option>
          {ISSUE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <div className="relative rounded-xl bg-[#f1f3f5] p-3.5">
          <p className="text-[13px] font-medium text-slate-600 mb-1.5">
            * Is there anything that can be improved?
          </p>
          <textarea
            rows={5}
            maxLength={500}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Please enter content"
            className="w-full resize-none bg-transparent text-[14px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
          <p className="text-right font-mono-num text-xs text-slate-500">
            ( {content.length} / 500 )
          </p>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="text"
            inputMode="numeric"
            maxLength={5}
            value={captchaInput}
            onChange={(e) => setCaptchaInput(e.target.value)}
            placeholder="* Verification Code"
            className="h-12 flex-1 rounded-xl bg-[#f1f3f5] px-4 text-[14px] font-mono-num text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCaptcha(generateCode())}
            title="Tap to refresh code"
            className="overflow-hidden rounded-xl border border-slate-200 shrink-0 cursor-pointer"
          >
            <canvas ref={canvasRef} width={116} height={44} className="block" />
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

        <button
          type="submit"
          disabled={busy || !issueType || content.length < 5 || captchaInput.length < 5}
          className={`h-12 w-full rounded-xl text-[15px] font-bold transition-colors cursor-pointer ${
            issueType && content.length >= 5 && captchaInput.length >= 5
              ? 'bg-[#f43f5e] text-white shadow-md hover:bg-[#e11d48]'
              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
          }`}
        >
          {busy ? 'Submitting...' : 'Submit'}
        </button>
      </form>
    </SubPageShell>
  );
}

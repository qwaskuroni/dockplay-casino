import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Banknote,
  Gift,
  HelpCircle,
  Lock,
  ShieldCheck,
  Sparkles,
  Ticket,
  User,
} from 'lucide-react';
import type { AuthUser, RescueFundRuleItem, RewardHubPayload } from '../../types';
import { apiRequest, formatMoney } from '../../lib/api';
import { NoDataView, SubPageShell } from '../member/MemberShell';

const VOUCHER_GRADIENTS = [
  'from-[#ff3cac] to-[#f43f8e]',
  'from-[#65c812] to-[#34b407]',
  'from-[#ff5858] to-[#f03232]',
  'from-[#ff7e29] to-[#f4511e]',
];

function WavePlayerHeader({
  user,
  currencySymbol,
  gradient,
}: {
  user: AuthUser;
  currencySymbol: string;
  gradient: string;
}) {
  return (
    <div className={`relative overflow-hidden ${gradient} px-5 pt-5 pb-9 text-white`}>
      <span className="pointer-events-none absolute -top-6 right-12 h-24 w-24 rounded-full bg-white/15 blur-sm" />
      <span className="pointer-events-none absolute -bottom-8 -right-4 h-28 w-28 rounded-full bg-white/15" />
      <span className="pointer-events-none absolute top-4 left-24 h-10 w-10 rounded-full bg-white/20" />
      <div className="relative z-10 flex items-center gap-3.5">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-4 border-white/80 bg-white/25">
          <User className="h-9 w-9 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold truncate">{user.nickname || user.phone}</p>
          <p className="mt-0.5 font-mono-num text-[24px] font-extrabold leading-tight">
            {formatMoney(user.balance, currencySymbol)}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ---------------- BONUS VOUCHERS (Deposit & Bet Bonus Rules) ---------------- */

interface BonusViewProps {
  token: string;
  user: AuthUser;
  hub: RewardHubPayload;
  currencySymbol: string;
  onBack: () => void;
  onRefresh: () => void;
  onUserUpdate: (u: AuthUser) => void;
}

export function BonusView({
  token,
  user,
  hub,
  currencySymbol,
  onBack,
  onRefresh,
  onUserUpdate,
}: BonusViewProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function handleClaim(id: string) {
    setFeedback(null);
    setBusyId(id);
    try {
      const res = await apiRequest<{ claimed: number; user: AuthUser }>(
        `/api/player/rewards/bonus/${id}/claim`,
        { method: 'POST', token }
      );
      onUserUpdate(res.user);
      setFeedback({
        kind: 'ok',
        text: `Bonus claimed! +${formatMoney(res.claimed, currencySymbol)} added to your balance.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Unable to claim.' });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <SubPageShell title="Bonus" onBack={onBack} bgClass="bg-[#f4f5f7]">
      <WavePlayerHeader
        user={user}
        currencySymbol={currencySymbol}
        gradient="bg-gradient-to-br from-[#06b6d4] via-[#0ea5e9] to-[#2563eb]"
      />

      <div className="p-3.5 -mt-4 space-y-3 relative z-10">
        {feedback && (
          <p
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold shadow-xs ${
              feedback.kind === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-600'
            }`}
          >
            {feedback.text}
          </p>
        )}

        {hub.bonusRules.length === 0 ? (
          <div className="rounded-2xl bg-white shadow-xs">
            <NoDataView label="No bonus offers available yet" />
          </div>
        ) : (
          hub.bonusRules.map((rule, idx) => {
            const claimed = hub.claimedBonusIds.includes(rule.id);
            const depMet = hub.stats.totalDeposited >= rule.minDeposit;
            const betMet = hub.stats.totalBet >= rule.minBet;
            const unlocked = !claimed && depMet && betMet;
            const depPct = rule.minDeposit > 0 ? Math.min(100, (hub.stats.totalDeposited / rule.minDeposit) * 100) : 100;
            const betPct = rule.minBet > 0 ? Math.min(100, (hub.stats.totalBet / rule.minBet) * 100) : 100;
            const grad = VOUCHER_GRADIENTS[idx % VOUCHER_GRADIENTS.length];

            return (
              <div
                key={rule.id}
                className="flex overflow-hidden rounded-2xl bg-white shadow-sm border border-slate-100"
              >
                {/* Left colored voucher ticket stub */}
                <div
                  className={`flex w-[112px] shrink-0 flex-col items-center justify-center bg-gradient-to-br ${grad} p-2.5 text-center text-white`}
                >
                  <span className="text-[9px] font-bold uppercase tracking-wider opacity-95">
                    {rule.badgeLabel || 'REWARD VOUCHER'}
                  </span>
                  <span className="mt-1 font-mono-num text-[17px] font-extrabold leading-tight">
                    +{formatMoney(rule.bonusAmount, currencySymbol)}
                  </span>
                  {rule.expiresAt && (
                    <span className="mt-1 font-mono-num text-[10px] opacity-90">
                      {rule.expiresAt}
                    </span>
                  )}
                </div>

                {/* Middle requirements */}
                <div className="flex-1 min-w-0 p-3 flex flex-col justify-between gap-2">
                  <div>
                    <h3 className="text-[13.5px] font-bold text-slate-800 leading-snug line-clamp-2">
                      {rule.title}
                    </h3>
                    {rule.description && (
                      <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                        {rule.description}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {rule.minDeposit > 0 && (
                      <div>
                        <div className="flex justify-between text-[10px] font-mono-num text-slate-500">
                          <span>Deposit</span>
                          <span className={depMet ? 'text-emerald-600 font-bold' : ''}>
                            {hub.stats.totalDeposited}/{rule.minDeposit}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${depMet ? 'bg-emerald-500' : 'bg-sky-500'}`}
                            style={{ width: `${depPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {rule.minBet > 0 && (
                      <div>
                        <div className="flex justify-between text-[10px] font-mono-num text-slate-500">
                          <span>Valid Bet</span>
                          <span className={betMet ? 'text-emerald-600 font-bold' : ''}>
                            {hub.stats.totalBet}/{rule.minBet}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${betMet ? 'bg-emerald-500' : 'bg-amber-500'}`}
                            style={{ width: `${betPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Claim column */}
                <div className="flex w-[86px] shrink-0 flex-col items-center justify-center border-l border-dashed border-slate-200 px-2 bg-slate-50/70">
                  <button
                    type="button"
                    disabled={claimed || !unlocked || busyId === rule.id}
                    onClick={() => handleClaim(rule.id)}
                    className={`h-9 w-full rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                      claimed
                        ? 'bg-slate-200 text-slate-500 cursor-default'
                        : unlocked
                          ? 'bg-[#38b000] text-white shadow-sm hover:bg-[#2d8c00]'
                          : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {claimed ? 'Claimed' : busyId === rule.id ? '...' : unlocked ? 'Claim' : 'Locked'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </SubPageShell>
  );
}

/* ---------------- DAILY 7-DAY SIGN IN ---------------- */

interface SignInViewProps {
  token: string;
  user: AuthUser;
  hub: RewardHubPayload;
  currencySymbol: string;
  onBack: () => void;
  onRefresh: () => void;
  onUserUpdate: (u: AuthUser) => void;
}

export function SignInView({
  token,
  user,
  hub,
  currencySymbol,
  onBack,
  onRefresh,
  onUserUpdate,
}: SignInViewProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const plan = hub.signInPlan;
  const nextDay = hub.stats.signedInToday ? hub.stats.signInStreak : hub.stats.signInStreak >= 7 ? 1 : hub.stats.signInStreak + 1;

  async function handleSignIn() {
    setFeedback(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ day: number; claimed: number; user: AuthUser }>(
        '/api/player/rewards/signin',
        { method: 'POST', token }
      );
      onUserUpdate(res.user);
      setFeedback({
        kind: 'ok',
        text: `Day ${res.day} checked in! +${formatMoney(res.claimed, currencySymbol)} bonus credited.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Check-in failed.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SubPageShell title="Sign In" onBack={onBack} bgClass="bg-[#f4f5f7]">
      <WavePlayerHeader
        user={user}
        currencySymbol={currencySymbol}
        gradient="bg-gradient-to-br from-[#fbbf24] via-[#f59e0b] to-[#ea580c]"
      />

      <div className="px-3.5 -mt-5 relative z-10 space-y-3.5 pb-6">
        {/* Streak & Total Bonus white card */}
        <div className="grid grid-cols-2 rounded-2xl bg-white py-3.5 shadow-sm divide-x divide-slate-100 text-center">
          <div>
            <p className="font-mono-num text-2xl font-extrabold text-[#2563eb]">
              {hub.stats.signInStreak}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Last sign in (Days)</p>
          </div>
          <div>
            <p className="font-mono-num text-2xl font-extrabold text-[#ef4444]">
              {formatMoney(hub.stats.signInTotalBonus, currencySymbol)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Sign in total bonus</p>
          </div>
        </div>

        {!plan.enabled ? (
          <div className="rounded-2xl bg-white shadow-xs">
            <NoDataView label="Daily Sign-In not enabled yet" />
          </div>
        ) : (
          <>
            {/* Conditions Card */}
            <div className="rounded-2xl bg-white p-4 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
                  <Gift className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-slate-800">{plan.title}</p>
                  <p className="text-xs font-medium text-rose-500">
                    {hub.stats.signedInToday ? 'Checked in today' : 'Not checked in today'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#fff7ed] p-3 border border-orange-100">
                <div>
                  <p className="text-[11px] text-slate-500">Minimum deposit today:</p>
                  <p className="font-mono-num text-sm font-bold text-rose-600 mt-0.5">
                    {formatMoney(hub.stats.todayDeposit, currencySymbol)} / {formatMoney(plan.minDeposit, currencySymbol)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Betting condition today:</p>
                  <p className="font-mono-num text-sm font-bold text-rose-600 mt-0.5">
                    {formatMoney(hub.stats.todayBet, currencySymbol)} / {formatMoney(plan.minBet, currencySymbol)}
                  </p>
                </div>
              </div>
            </div>

            {feedback && (
              <p
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                  feedback.kind === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border-rose-200 text-rose-600'
                }`}
              >
                {feedback.text}
              </p>
            )}

            {/* 7-Day Grid matching screenshot */}
            <div className="grid grid-cols-3 gap-2.5">
              {plan.days.map((d) => {
                const signed = d.day <= hub.stats.signInStreak;
                const isTodayTarget = !hub.stats.signedInToday && d.day === nextDay;
                return (
                  <div
                    key={d.day}
                    className={`overflow-hidden rounded-xl bg-white shadow-xs border flex flex-col ${
                      isTodayTarget ? 'border-orange-400 ring-2 ring-orange-200' : 'border-slate-100'
                    }`}
                  >
                    <div
                      className={`py-1 text-center text-[11px] font-bold text-white ${
                        signed ? 'bg-slate-400' : 'bg-[#2563eb]'
                      }`}
                    >
                      Day {d.day}
                    </div>
                    <div className="flex-1 flex flex-col items-center justify-center p-2 text-center gap-1">
                      <Banknote className={`h-8 w-8 ${signed ? 'text-slate-300' : 'text-emerald-500'}`} />
                      <p className="font-mono-num text-xs font-extrabold text-slate-800">
                        {formatMoney(d.bonusAmount, currencySymbol)}
                      </p>
                      {d.extraLabel && (
                        <p className="text-[9.5px] font-medium text-amber-600 leading-tight line-clamp-1">
                          {d.extraLabel}
                        </p>
                      )}
                    </div>
                    <div className="px-2 pb-2">
                      <button
                        type="button"
                        disabled={!isTodayTarget || busy}
                        onClick={handleSignIn}
                        className={`h-7 w-full rounded-full text-[10px] font-bold cursor-pointer ${
                          signed
                            ? 'bg-slate-200 text-slate-500 cursor-default'
                            : isTodayTarget
                              ? 'bg-[#ea580c] text-white hover:bg-[#c2410c]'
                              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {signed ? 'Signed in' : busy && isTodayTarget ? '...' : 'Sign In'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {plan.rules && (
              <div className="rounded-2xl bg-white p-4 shadow-xs space-y-1.5">
                <p className="text-xs font-bold text-rose-500">Sign-in rules</p>
                <p className="text-xs leading-relaxed text-slate-600 whitespace-pre-wrap">{plan.rules}</p>
              </div>
            )}
          </>
        )}
      </div>
    </SubPageShell>
  );
}

/* ---------------- RESCUE FUND (Loss Recovery Cashback) ---------------- */

interface RescueFundViewProps {
  token: string;
  user: AuthUser;
  hub: RewardHubPayload;
  currencySymbol: string;
  onBack: () => void;
  onRefresh: () => void;
  onUserUpdate: (u: AuthUser) => void;
}

export function RescueFundView({
  token,
  user,
  hub,
  currencySymbol,
  onBack,
  onRefresh,
  onUserUpdate,
}: RescueFundViewProps) {
  const [selected, setSelected] = useState<RescueFundRuleItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  if (selected) {
    const claimedToday = hub.claimedRescueIdsToday.includes(selected.id);
    const eligible = !claimedToday && hub.stats.todayNetLoss >= selected.minLoss;
    const claimable = eligible
      ? Math.round(((hub.stats.todayNetLoss * selected.cashbackPercent) / 100) * 100) / 100
      : 0;

    async function handleClaim() {
      if (!selected) return;
      setFeedback(null);
      setBusy(true);
      try {
        const res = await apiRequest<{ claimed: number; user: AuthUser }>(
          `/api/player/rewards/rescue/${selected.id}/claim`,
          { method: 'POST', token }
        );
        onUserUpdate(res.user);
        setFeedback({
          kind: 'ok',
          text: `Claimed ${formatMoney(res.claimed, currencySymbol)} rescue fund!`,
        });
        onRefresh();
      } catch (err) {
        setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Unable to claim.' });
      } finally {
        setBusy(false);
      }
    }

    return (
      <SubPageShell
        title="Rescue fund"
        onBack={() => {
          setFeedback(null);
          setSelected(null);
        }}
        bgClass="bg-[#f4f5f7]"
        rightAction={<HelpCircle className="h-5 w-5 text-[#facc15]" />}
      >
        <div className="bg-gradient-to-b from-[#60a5fa] via-[#93c5fd] to-[#f4f5f7] px-4 pt-6 pb-8 text-center space-y-5">
          <p className="text-xs font-bold uppercase tracking-wider text-white/95">Today</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/95 p-3.5 shadow-sm">
              <p className="text-[11px] font-semibold text-slate-500">Accumulated Negative Profit</p>
              <p className="mt-1.5 font-mono-num text-xl font-extrabold text-[#2563eb]">
                {formatMoney(hub.stats.todayNetLoss, currencySymbol)}
              </p>
            </div>
            <div className="rounded-2xl bg-white/95 p-3.5 shadow-sm">
              <p className="text-[11px] font-semibold text-slate-500">Claimable Amount</p>
              <p className="mt-1.5 font-mono-num text-xl font-extrabold text-[#2563eb]">
                {formatMoney(claimable, currencySymbol)}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center gap-4 pt-2">
            <div className="flex h-28 w-28 items-center justify-center rounded-3xl bg-gradient-to-br from-[#38bdf8] to-[#2563eb] text-white shadow-lg border-4 border-white/80">
              <ShieldCheck className="h-16 w-16" />
            </div>

            {feedback && (
              <p
                className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                  feedback.kind === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-rose-50 border-rose-200 text-rose-600'
                }`}
              >
                {feedback.text}
              </p>
            )}

            <button
              type="button"
              disabled={!eligible || claimable <= 0 || busy}
              onClick={handleClaim}
              className={`h-11 w-48 rounded-full text-sm font-bold shadow-md transition-all cursor-pointer ${
                eligible && claimable > 0
                  ? 'bg-[#2563eb] text-white hover:bg-[#1d4ed8]'
                  : 'bg-slate-300 text-slate-500 cursor-not-allowed'
              }`}
            >
              {claimedToday ? 'Claimed Today' : busy ? '...' : 'Claim'}
            </button>
          </div>
        </div>

        <div className="px-4 pb-6 space-y-3">
          <p className="text-center text-sm font-bold text-slate-800">
            Game type: {selected.gameType}
          </p>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="w-36 bg-[#60a5fa] px-3 py-2.5 font-semibold text-white">Net loss ≥</td>
                  <td className="px-3 py-2.5 font-mono-num font-bold text-slate-800">
                    {formatMoney(selected.minLoss, currencySymbol)}
                  </td>
                </tr>
                <tr>
                  <td className="bg-[#93c5fd] px-3 py-2.5 font-semibold text-slate-900">Bonus Giving Ratio %</td>
                  <td className="px-3 py-2.5 font-mono-num font-bold text-emerald-600">
                    {selected.cashbackPercent}%
                  </td>
                </tr>
                {selected.voucherLabel && (
                  <tr>
                    <td className="bg-slate-100 px-3 py-2.5 font-semibold text-slate-700">Extra Voucher</td>
                    <td className="px-3 py-2.5 font-medium text-slate-700">{selected.voucherLabel}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </SubPageShell>
    );
  }

  return (
    <SubPageShell title="Rescue fund" onBack={onBack} bgClass="bg-[#f4f5f7]">
      <WavePlayerHeader
        user={user}
        currencySymbol={currencySymbol}
        gradient="bg-gradient-to-br from-[#60a5fa] via-[#3b82f6] to-[#6366f1]"
      />
      <div className="p-3.5 -mt-5 relative z-10">
        {hub.rescueRules.length === 0 ? (
          <div className="rounded-2xl bg-white shadow-xs">
            <NoDataView label="No rescue fund offers configured" />
          </div>
        ) : (
          <div className="rounded-2xl bg-white shadow-sm divide-y divide-slate-100 overflow-hidden">
            {hub.rescueRules.map((rule) => (
              <button
                key={rule.id}
                type="button"
                onClick={() => setSelected(rule)}
                className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left hover:bg-slate-50 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Sparkles className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold text-slate-800 truncate">{rule.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {rule.gameType} · {rule.cashbackPercent}% cashback on loss ≥ {formatMoney(rule.minLoss, currencySymbol)}
                    </p>
                  </div>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </SubPageShell>
  );
}

/* ---------------- PROMO CODE ---------------- */

interface PromoCodeViewProps {
  token: string;
  user: AuthUser;
  hub: RewardHubPayload;
  currencySymbol: string;
  onBack: () => void;
  onRefresh: () => void;
  onUserUpdate: (u: AuthUser) => void;
}

export function PromoCodeView({
  token,
  user,
  hub,
  currencySymbol,
  onBack,
  onRefresh,
  onUserUpdate,
}: PromoCodeViewProps) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function redeem(targetCode: string) {
    setFeedback(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ claimed: number; user: AuthUser }>(
        '/api/player/promo-codes/redeem',
        { method: 'POST', token, body: { code: targetCode } }
      );
      onUserUpdate(res.user);
      setCode('');
      setFeedback({
        kind: 'ok',
        text: `Success! +${formatMoney(res.claimed, currencySymbol)} credited to your wallet.`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Redeem failed.' });
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    redeem(code.trim());
  }

  return (
    <SubPageShell title="Redeem Promo Code" onBack={onBack} bgClass="bg-white">
      <WavePlayerHeader
        user={user}
        currencySymbol={currencySymbol}
        gradient="bg-gradient-to-br from-[#06b6d4] via-[#22d3ee] to-[#0284c7]"
      />

      <div className="p-4 space-y-5">
        <form onSubmit={handleSubmit} className="flex overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Fill in your promo code"
            className="h-12 flex-1 px-4 text-sm font-mono-num text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !code.trim()}
            className={`w-24 text-sm font-bold transition-colors cursor-pointer ${
              code.trim()
                ? 'bg-[#06b6d4] text-white hover:bg-[#0891b2]'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            {busy ? '...' : 'Redeem'}
          </button>
        </form>

        {feedback && (
          <p
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              feedback.kind === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-600'
            }`}
          >
            {feedback.text}
          </p>
        )}

        <div className="space-y-3 pt-1">
          <h3 className="text-center text-[15px] font-bold text-slate-700">Promo Code List</h3>

          {hub.publicPromoCodes.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center space-y-3">
              <Ticket className="h-20 w-20 text-amber-300/80 stroke-[1.3]" />
              <p className="text-sm font-semibold text-slate-500">
                No promotion code is currently available.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {hub.publicPromoCodes.map((p) => {
                const used = hub.redeemedPromoCodes.includes(p.code);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-cyan-200 bg-cyan-50/50 p-3.5"
                  >
                    <div>
                      <p className="font-mono-num text-sm font-extrabold text-cyan-800">{p.code}</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Bonus <span className="font-bold text-emerald-600">{formatMoney(p.bonusAmount, currencySymbol)}</span>
                        {p.expiresAt ? ` · Ends ${p.expiresAt}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={used || busy}
                      onClick={() => redeem(p.code)}
                      className={`h-8 rounded-lg px-3.5 text-xs font-bold cursor-pointer ${
                        used
                          ? 'bg-slate-200 text-slate-500 cursor-default'
                          : 'bg-[#06b6d4] text-white hover:bg-[#0891b2]'
                      }`}
                    >
                      {used ? (
                        <span className="inline-flex items-center gap-1">
                          <Lock className="h-3 w-3" /> Used
                        </span>
                      ) : (
                        'Redeem'
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </SubPageShell>
  );
}

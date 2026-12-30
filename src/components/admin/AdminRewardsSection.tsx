import { useEffect, useState, type FormEvent } from 'react';
import {
  CalendarCheck,
  Gift,
  Plus,
  ShieldCheck,
  Ticket,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type { RewardConfig, SignInDayConfig } from '../../types';
import { apiRequest, formatMoney } from '../../lib/api';
import { loadCloudRewardsConfig, saveCloudRewardsConfig } from '../../lib/firebaseAdmin';

type RewardsTab = 'bonus' | 'signin' | 'rescue' | 'milestones' | 'promo';

interface AdminRewardsSectionProps {
  token: string;
  currencySymbol: string;
  isCloudMode?: boolean;
  onRefreshParent: () => void;
}

const EMPTY_CONFIG: RewardConfig = {
  bonusRules: [],
  signInPlan: {
    enabled: false,
    title: 'Daily Check-In',
    minDeposit: 0,
    minBet: 0,
    rules: '',
    days: [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, bonusAmount: 0, extraLabel: '' })),
  },
  rescueRules: [],
  referralMilestones: [],
  promoCodes: [],
};

export function AdminRewardsSection({ token, currencySymbol, isCloudMode = false, onRefreshParent }: AdminRewardsSectionProps) {
  const [tab, setTab] = useState<RewardsTab>('bonus');
  const [config, setConfig] = useState<RewardConfig>(EMPTY_CONFIG);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Bonus rule form
  const [bTitle, setBTitle] = useState('');
  const [bBadge, setBBadge] = useState('DEPOSIT BONUS');
  const [bDesc, setBDesc] = useState('');
  const [bMinDep, setBMinDep] = useState('');
  const [bMinBet, setBMinBet] = useState('');
  const [bAmount, setBAmount] = useState('');
  const [bExpiry, setBExpiry] = useState('');

  // Sign-In form
  const [siEnabled, setSiEnabled] = useState(false);
  const [siTitle, setSiTitle] = useState('Daily Check-In');
  const [siMinDep, setSiMinDep] = useState('0');
  const [siMinBet, setSiMinBet] = useState('0');
  const [siRules, setSiRules] = useState('');
  const [siDays, setSiDays] = useState<SignInDayConfig[]>(EMPTY_CONFIG.signInPlan.days);

  // Rescue fund form
  const [rTitle, setRTitle] = useState('');
  const [rGameType, setRGameType] = useState('Slots');
  const [rMinLoss, setRMinLoss] = useState('100');
  const [rPct, setRPct] = useState('5');
  const [rVoucher, setRVoucher] = useState('');

  // Milestone form
  const [mCount, setMCount] = useState('');
  const [mBonus, setMBonus] = useState('');

  // Promo code form
  const [pCode, setPCode] = useState('');
  const [pBonus, setPBonus] = useState('');
  const [pMax, setPMax] = useState('100');
  const [pExpiry, setPExpiry] = useState('');
  const [pPublic, setPPublic] = useState(true);

  const hydrate = (cfg: RewardConfig) => {
    setConfig(cfg);
    setSiEnabled(cfg.signInPlan.enabled);
    setSiTitle(cfg.signInPlan.title);
    setSiMinDep(String(cfg.signInPlan.minDeposit));
    setSiMinBet(String(cfg.signInPlan.minBet));
    setSiRules(cfg.signInPlan.rules);
    setSiDays(cfg.signInPlan.days);
  };

  useEffect(() => {
    if (isCloudMode) {
      loadCloudRewardsConfig().then(hydrate).catch(() => {});
      return;
    }
    apiRequest<{ rewards: RewardConfig }>('/api/admin/rewards', { token })
      .then((res) => hydrate(res.rewards))
      .catch(() => {});
  }, [token, isCloudMode]);

  async function runAction(fn: () => Promise<{ rewards: RewardConfig }>, okMsg: string) {
    setNotice(null);
    try {
      const res = await fn();
      hydrate(res.rewards);
      setNotice({ kind: 'ok', text: okMsg });
      onRefreshParent();
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  }

  async function updateCloud(mutator: (prev: RewardConfig) => RewardConfig): Promise<{ rewards: RewardConfig }> {
    const next = mutator(config);
    await saveCloudRewardsConfig(next);
    return { rewards: next };
  }

  function addBonusRule(e: FormEvent) {
    e.preventDefault();
    const payload = {
      title: bTitle,
      badgeLabel: bBadge,
      description: bDesc,
      minDeposit: Number(bMinDep || 0),
      minBet: Number(bMinBet || 0),
      bonusAmount: Number(bAmount || 0),
      expiresAt: bExpiry,
    };
    runAction(
      () =>
        isCloudMode
          ? updateCloud((prev) => ({
              ...prev,
              bonusRules: [
                ...prev.bonusRules,
                {
                  id: `bonus-${Date.now().toString(36)}`,
                  ...payload,
                  active: true,
                  createdAt: new Date().toISOString(),
                },
              ],
            }))
          : apiRequest('/api/admin/rewards/bonus', { method: 'POST', token, body: payload }),
      'Bonus offer published!'
    ).then(() => {
      setBTitle('');
      setBDesc('');
      setBMinDep('');
      setBMinBet('');
      setBAmount('');
      setBExpiry('');
    });
  }

  function saveSignIn(e: FormEvent) {
    e.preventDefault();
    const signInPlan = {
      enabled: siEnabled,
      title: siTitle,
      minDeposit: Number(siMinDep || 0),
      minBet: Number(siMinBet || 0),
      rules: siRules,
      days: siDays,
    };
    runAction(
      () =>
        isCloudMode
          ? updateCloud((prev) => ({ ...prev, signInPlan }))
          : apiRequest('/api/admin/rewards/signin', { method: 'PUT', token, body: signInPlan }),
      'Daily Check-In plan saved!'
    );
  }

  function addRescue(e: FormEvent) {
    e.preventDefault();
    const payload = {
      title: rTitle,
      gameType: rGameType,
      minLoss: Number(rMinLoss || 0),
      cashbackPercent: Number(rPct || 0),
      voucherLabel: rVoucher,
    };
    runAction(
      () =>
        isCloudMode
          ? updateCloud((prev) => ({
              ...prev,
              rescueRules: [
                ...prev.rescueRules,
                {
                  id: `rescue-${Date.now().toString(36)}`,
                  ...payload,
                  active: true,
                  createdAt: new Date().toISOString(),
                },
              ],
            }))
          : apiRequest('/api/admin/rewards/rescue', { method: 'POST', token, body: payload }),
      'Rescue fund rule added!'
    ).then(() => {
      setRTitle('');
      setRVoucher('');
    });
  }

  function addMilestone(e: FormEvent) {
    e.preventDefault();
    const payload = { requiredReferrals: Number(mCount), bonusAmount: Number(mBonus) };
    runAction(
      () =>
        isCloudMode
          ? updateCloud((prev) => ({
              ...prev,
              referralMilestones: [
                ...prev.referralMilestones,
                {
                  id: `ms-${Date.now().toString(36)}`,
                  ...payload,
                  active: true,
                  createdAt: new Date().toISOString(),
                },
              ],
            }))
          : apiRequest('/api/admin/rewards/milestones', { method: 'POST', token, body: payload }),
      'Referral milestone added!'
    ).then(() => {
      setMCount('');
      setMBonus('');
    });
  }

  function addPromoCode(e: FormEvent) {
    e.preventDefault();
    const payload = {
      code: pCode.trim().toUpperCase(),
      bonusAmount: Number(pBonus),
      maxUses: Number(pMax || 100),
      expiresAt: pExpiry,
      isPublic: pPublic,
    };
    runAction(
      () =>
        isCloudMode
          ? updateCloud((prev) => ({
              ...prev,
              promoCodes: [
                ...prev.promoCodes,
                {
                  id: `promo-${Date.now().toString(36)}`,
                  ...payload,
                  usedCount: 0,
                  active: true,
                  createdAt: new Date().toISOString(),
                },
              ],
            }))
          : apiRequest('/api/admin/rewards/promo-codes', { method: 'POST', token, body: payload }),
      'Promo code created!'
    ).then(() => {
      setPCode('');
      setPBonus('');
      setPExpiry('');
    });
  }

  const tabs: Array<{ id: RewardsTab; label: string; icon: typeof Gift }> = [
    { id: 'bonus', label: 'Bonus Rules', icon: Gift },
    { id: 'signin', label: 'Daily Sign In', icon: CalendarCheck },
    { id: 'rescue', label: 'Rescue Fund', icon: ShieldCheck },
    { id: 'milestones', label: 'Referral Rewards', icon: UserPlus },
    { id: 'promo', label: 'Promo Codes', icon: Ticket },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-white">Rewards & Bonus System</h2>
        <p className="text-sm text-slate-400">
          Set deposit bonuses, bet rewards, 7-day check-in, loss cashback, referral milestones, and promo codes.
        </p>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs text-slate-400">Bonus Rules</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-emerald-400">{config.bonusRules.length}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs text-slate-400">Daily Sign-In</p>
          <p className={`mt-1 text-sm font-bold ${config.signInPlan.enabled ? 'text-amber-300' : 'text-slate-500'}`}>
            {config.signInPlan.enabled ? 'Active' : 'Disabled'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs text-slate-400">Rescue Rules</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-cyan-400">{config.rescueRules.length}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="text-xs text-slate-400">Promo Codes</p>
          <p className="mt-1 font-mono-num text-xl font-bold text-white">{config.promoCodes.length}</p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setNotice(null);
              }}
              className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                active
                  ? 'border-amber-400/60 bg-amber-400/15 text-amber-300'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <p
          className={`rounded-xl border px-4 py-3 text-sm ${
            notice.kind === 'ok'
              ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
              : 'border-rose-500/40 bg-rose-950/50 text-rose-200'
          }`}
        >
          {notice.text}
        </p>
      )}

      {/* ---------------- BONUS RULES ---------------- */}
      {tab === 'bonus' && (
        <div className="space-y-4">
          <form onSubmit={addBonusRule} className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3.5">
            <h3 className="text-sm font-bold text-white">Create Deposit / Bet Bonus Offer</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Offer Title (e.g. First Deposit ৳500 Bonus)"
                value={bTitle}
                onChange={(e) => setBTitle(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Badge Label (e.g. DEPOSIT BONUS)"
                value={bBadge}
                onChange={(e) => setBBadge(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <input
                type="number"
                min="0"
                step="any"
                placeholder={`Min Deposit (${currencySymbol})`}
                value={bMinDep}
                onChange={(e) => setBMinDep(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
              />
              <input
                type="number"
                min="0"
                step="any"
                placeholder={`Min Valid Bet (${currencySymbol})`}
                value={bMinBet}
                onChange={(e) => setBMinBet(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
              />
              <input
                type="number"
                min="1"
                step="any"
                required
                placeholder={`Bonus Amount (${currencySymbol})`}
                value={bAmount}
                onChange={(e) => setBAmount(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
              />
              <input
                type="date"
                value={bExpiry}
                onChange={(e) => setBExpiry(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
              />
            </div>
            <input
              type="text"
              placeholder="Short description (optional)"
              value={bDesc}
              onChange={(e) => setBDesc(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            />
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-amber-400 px-5 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Publish Bonus Rule
            </button>
          </form>

          {config.bonusRules.length === 0 ? (
            <p className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 text-center text-sm text-slate-400">
              No bonus rules created yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {config.bonusRules.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-white">{r.title}</p>
                    <p className="text-xs text-slate-400 font-mono-num mt-0.5">
                      Deposit ≥ {formatMoney(r.minDeposit, currencySymbol)} · Bet ≥ {formatMoney(r.minBet, currencySymbol)} →{' '}
                      <span className="text-emerald-400 font-bold">+{formatMoney(r.bonusAmount, currencySymbol)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () =>
                            isCloudMode
                              ? updateCloud((prev) => ({
                                  ...prev,
                                  bonusRules: prev.bonusRules.map((x) =>
                                    x.id === r.id ? { ...x, active: !r.active } : x
                                  ),
                                }))
                              : apiRequest(`/api/admin/rewards/bonus/${r.id}`, { method: 'PATCH', token, body: { active: !r.active } }),
                          'Status updated.'
                        )
                      }
                      className={`h-8 rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                        r.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {r.active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () =>
                            isCloudMode
                              ? updateCloud((prev) => ({
                                  ...prev,
                                  bonusRules: prev.bonusRules.filter((x) => x.id !== r.id),
                                }))
                              : apiRequest(`/api/admin/rewards/bonus/${r.id}`, { method: 'DELETE', token }),
                          'Bonus rule deleted.'
                        )
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-950/60 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------------- DAILY SIGN IN ---------------- */}
      {tab === 'signin' && (
        <form onSubmit={saveSignIn} className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">7-Day Check-In Plan</h3>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={siEnabled}
                onChange={(e) => setSiEnabled(e.target.checked)}
                className="accent-amber-400 h-4 w-4"
              />
              Enable Daily Sign-In
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Event Title"
              value={siTitle}
              onChange={(e) => setSiTitle(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
            />
            <input
              type="number"
              min="0"
              placeholder={`Daily Min Deposit (${currencySymbol})`}
              value={siMinDep}
              onChange={(e) => setSiMinDep(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
            />
            <input
              type="number"
              min="0"
              placeholder={`Daily Min Bet (${currencySymbol})`}
              value={siMinBet}
              onChange={(e) => setSiMinBet(e.target.value)}
              className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {siDays.map((d, idx) => (
              <div key={d.day} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-2">
                <p className="text-xs font-bold text-amber-300">Day {d.day}</p>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={d.bonusAmount}
                  onChange={(e) => {
                    const copy = [...siDays];
                    copy[idx] = { ...d, bonusAmount: Number(e.target.value) };
                    setSiDays(copy);
                  }}
                  placeholder={`Bonus (${currencySymbol})`}
                  className="w-full h-9 rounded border border-slate-700 bg-slate-900 px-2.5 text-xs font-mono-num text-white"
                />
                <input
                  type="text"
                  value={d.extraLabel}
                  onChange={(e) => {
                    const copy = [...siDays];
                    copy[idx] = { ...d, extraLabel: e.target.value };
                    setSiDays(copy);
                  }}
                  placeholder="Extra note (optional)"
                  className="w-full h-8 rounded border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-200"
                />
              </div>
            ))}
          </div>

          <textarea
            rows={3}
            placeholder="Sign-in rules shown below the 7-day grid..."
            value={siRules}
            onChange={(e) => setSiRules(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs text-white"
          />

          <button
            type="submit"
            className="h-10 rounded-lg bg-amber-400 px-6 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
          >
            Save Check-In Plan
          </button>
        </form>
      )}

      {/* ---------------- RESCUE FUND ---------------- */}
      {tab === 'rescue' && (
        <div className="space-y-4">
          <form onSubmit={addRescue} className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Add Loss Recovery (Rescue Fund) Rule</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Rule Title (e.g. Slot Loss Recovery Bonus)"
                value={rTitle}
                onChange={(e) => setRTitle(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Game Type (e.g. Slots, Fish, Live)"
                value={rGameType}
                onChange={(e) => setRGameType(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="number"
                min="0"
                required
                placeholder={`Min Net Loss (${currencySymbol})`}
                value={rMinLoss}
                onChange={(e) => setRMinLoss(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
              />
              <input
                type="number"
                min="0.1"
                max="100"
                step="0.1"
                required
                placeholder="Cashback %"
                value={rPct}
                onChange={(e) => setRPct(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
              />
              <input
                type="text"
                placeholder="Extra voucher note (optional)"
                value={rVoucher}
                onChange={(e) => setRVoucher(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-amber-400 px-5 text-xs font-bold text-slate-950 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Rescue Rule
            </button>
          </form>

          <div className="space-y-2.5">
            {config.rescueRules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <div>
                  <p className="text-sm font-bold text-white">{r.title}</p>
                  <p className="text-xs text-slate-400 font-mono-num">
                    {r.gameType} · Loss ≥ {formatMoney(r.minLoss, currencySymbol)} → {r.cashbackPercent}% cashback
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      () =>
                        isCloudMode
                          ? updateCloud((prev) => ({
                              ...prev,
                              rescueRules: prev.rescueRules.filter((x) => x.id !== r.id),
                            }))
                          : apiRequest(`/api/admin/rewards/rescue/${r.id}`, { method: 'DELETE', token }),
                      'Rescue rule deleted.'
                    )
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- REFERRAL MILESTONES ---------------- */}
      {tab === 'milestones' && (
        <div className="space-y-4">
          <form onSubmit={addMilestone} className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 flex flex-wrap items-end gap-3">
            <div className="space-y-1 flex-1 min-w-[140px]">
              <label className="text-xs text-slate-400">Valid Referrals Needed</label>
              <input
                type="number"
                min="1"
                required
                placeholder="e.g. 3"
                value={mCount}
                onChange={(e) => setMCount(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
              />
            </div>
            <div className="space-y-1 flex-1 min-w-[140px]">
              <label className="text-xs text-slate-400">Reward Bonus ({currencySymbol})</label>
              <input
                type="number"
                min="1"
                step="any"
                required
                placeholder="e.g. 30"
                value={mBonus}
                onChange={(e) => setMBonus(e.target.value)}
                className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
              />
            </div>
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-amber-400 px-5 text-xs font-bold text-slate-950 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Milestone
            </button>
          </form>

          <div className="space-y-2.5">
            {config.referralMilestones.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <p className="text-sm font-semibold text-white">
                  Over <span className="font-mono-num text-amber-300">{m.requiredReferrals}</span> valid referrals →{' '}
                  <span className="font-mono-num text-emerald-400">+{formatMoney(m.bonusAmount, currencySymbol)}</span>
                </p>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      () =>
                        isCloudMode
                          ? updateCloud((prev) => ({
                              ...prev,
                              referralMilestones: prev.referralMilestones.filter((x) => x.id !== m.id),
                            }))
                          : apiRequest(`/api/admin/rewards/milestones/${m.id}`, { method: 'DELETE', token }),
                      'Milestone deleted.'
                    )
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- PROMO CODES ---------------- */}
      {tab === 'promo' && (
        <div className="space-y-4">
          <form onSubmit={addPromoCode} className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Create Promo Code</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="CODE (e.g. BONUS50)"
                value={pCode}
                onChange={(e) => setPCode(e.target.value.toUpperCase())}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
              />
              <input
                type="number"
                min="1"
                step="any"
                required
                placeholder={`Bonus (${currencySymbol})`}
                value={pBonus}
                onChange={(e) => setPBonus(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
              />
              <input
                type="number"
                min="1"
                placeholder="Max Uses"
                value={pMax}
                onChange={(e) => setPMax(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm font-mono-num text-white"
              />
              <input
                type="date"
                value={pExpiry}
                onChange={(e) => setPExpiry(e.target.value)}
                className="h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-white"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pPublic}
                  onChange={(e) => setPPublic(e.target.checked)}
                  className="accent-cyan-400"
                />
                Show publicly inside Promo Code list
              </label>
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-amber-400 px-5 text-xs font-bold text-slate-950 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Create Code
              </button>
            </div>
          </form>

          <div className="space-y-2.5">
            {config.promoCodes.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4"
              >
                <div>
                  <p className="font-mono-num text-sm font-extrabold text-cyan-300">{p.code}</p>
                  <p className="text-xs text-slate-400 font-mono-num mt-0.5">
                    +{formatMoney(p.bonusAmount, currencySymbol)} · Used {p.usedCount}/{p.maxUses}
                    {p.expiresAt ? ` · Ends ${p.expiresAt}` : ''}
                    {p.isPublic ? ' · Public' : ' · Hidden'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        () =>
                          isCloudMode
                            ? updateCloud((prev) => ({
                                ...prev,
                                promoCodes: prev.promoCodes.map((x) =>
                                  x.id === p.id ? { ...x, active: !p.active } : x
                                ),
                              }))
                            : apiRequest(`/api/admin/rewards/promo-codes/${p.id}`, { method: 'PATCH', token, body: { active: !p.active } }),
                        'Promo status updated.'
                      )
                    }
                    className={`h-8 rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                      p.active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {p.active ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        () =>
                          isCloudMode
                            ? updateCloud((prev) => ({
                                ...prev,
                                promoCodes: prev.promoCodes.filter((x) => x.id !== p.id),
                              }))
                            : apiRequest(`/api/admin/rewards/promo-codes/${p.id}`, { method: 'DELETE', token }),
                        'Promo code deleted.'
                      )
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

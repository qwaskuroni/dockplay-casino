import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Gem,
  Gift,
  Target,
  Users,
} from 'lucide-react';
import type {
  AuthUser,
  GameItem,
  MissionItem,
  PaymentMethodItem,
  PromotionItem,
  ReferralSummary,
  VipLevelItem,
} from '../types';
import type { Translations } from '../lib/i18n';
import { apiRequest, formatMoney } from '../lib/api';
import { MemberCenter, MemberGuestPrompt } from './member/MemberCenter';
import type { MemberSubPage } from './member/MemberShell';
import { RewardHub } from './rewards/RewardHub';

interface PromotionTabProps {
  promotions: PromotionItem[];
  t: Translations;
}

export function PromotionTab({ promotions, t }: PromotionTabProps) {
  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-[#22d3c5]">{t.promotion}</h2>
      {promotions.length === 0 ? (
        <div className="rounded-2xl bg-[#03292a] border border-[#0f5658]/60 p-10 text-center">
          <Gift className="mx-auto h-10 w-10 text-[#22d3c5]/50 mb-3" />
          <p className="text-sm text-slate-300">{t.noPromotionsYet}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {promotions.map((promo) => (
            <article
              key={promo.id}
              className="overflow-hidden rounded-2xl bg-[#03292a] border border-[#0f5658]/70 flex flex-col"
            >
              {promo.imageUrl ? (
                <div className="aspect-[16/7] w-full overflow-hidden bg-[#022021]">
                  <img
                    src={promo.imageUrl}
                    alt={promo.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : null}
              <div className="p-4 space-y-2 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-base font-bold text-white">{promo.title}</h3>
                  {promo.bonusLabel && (
                    <span className="shrink-0 text-xs font-semibold text-[#facc15] font-mono-num">
                      {promo.bonusLabel}
                    </span>
                  )}
                </div>
                {promo.description && (
                  <p className="text-sm text-slate-300 leading-relaxed">{promo.description}</p>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

interface InviteTabProps {
  token: string | null;
  user: AuthUser | null;
  currencySymbol: string;
  onRequireLogin: () => void;
  t: Translations;
}

export function InviteTab({ token, user, currencySymbol, onRequireLogin, t }: InviteTabProps) {
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!token || !user || user.role !== 'user') return;
    let active = true;
    apiRequest<ReferralSummary>('/api/player/referrals', { token })
      .then((res) => {
        if (active) setSummary(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, user]);

  if (!user || user.role !== 'user') {
    return (
      <div className="rounded-2xl bg-[#03292a] border border-[#0f5658]/60 p-10 text-center space-y-4">
        <Users className="mx-auto h-10 w-10 text-[#22d3c5]" />
        <p className="text-sm text-slate-200">Sign in to view your unique referral code and track invited friends.</p>
        <button
          type="button"
          onClick={onRequireLogin}
          className="dockplay-gold-btn h-11 px-8 rounded-xl text-sm font-bold cursor-pointer"
        >
          {t.login}
        </button>
      </div>
    );
  }

  const code = summary?.referralCode || user.referralCode;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored safely
    }
  }

  return (
    <div className="space-y-5">
      <h2 className="font-display text-xl font-bold text-[#22d3c5]">{t.inviteFriends}</h2>

      <div className="rounded-2xl bg-[#03292a] border border-[#0f5658]/70 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-400">{t.referralCode}</p>
            <p className="mt-1 font-mono-num text-2xl font-semibold tracking-wider text-[#facc15]">
              {code}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0a5253] border border-[#189496] px-5 text-sm font-semibold text-white hover:bg-[#0c6263] cursor-pointer"
          >
            {copied ? <Check className="h-4 w-4 text-[#facc15]" /> : <Copy className="h-4 w-4 text-[#22d3c5]" />}
            {copied ? t.copied : t.copyLink}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#0f5658]/60">
          <div>
            <p className="text-xs text-slate-400">{t.referredFriends}</p>
            <p className="mt-1 font-mono-num text-xl font-semibold text-white">
              {summary?.referredCount ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">{t.totalEarned}</p>
            <p className="mt-1 font-mono-num text-xl font-semibold text-[#22d3c5]">
              {formatMoney(summary?.totalEarned ?? 0, currencySymbol)}
            </p>
          </div>
        </div>
      </div>

      {summary && summary.referredUsers.length > 0 && (
        <div className="rounded-2xl bg-[#03292a] border border-[#0f5658]/70 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#0f5658]/60 text-sm font-semibold text-white">
            {t.referredFriends}
          </div>
          <div className="divide-y divide-[#0f5658]/40">
            {summary.referredUsers.map((ref, idx) => (
              <div key={idx} className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="font-mono-num text-slate-200">{ref.phoneMasked}</span>
                <span className="text-xs text-slate-400 font-mono-num">
                  {new Date(ref.joinedAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface RewardTabProps {
  section: 'all' | 'vip' | 'mission' | 'rebate';
  token: string | null;
  user: AuthUser | null;
  currencySymbol: string;
  missions: MissionItem[];
  vipLevels: VipLevelItem[];
  onRequireLogin: () => void;
  onUserUpdate: (u: AuthUser) => void;
  t: Translations;
}

export function RewardTab({
  section,
  token,
  user,
  currencySymbol,
  vipLevels,
  onRequireLogin,
  onUserUpdate,
}: RewardTabProps) {
  return (
    <RewardHub
      token={token}
      user={user}
      currencySymbol={currencySymbol}
      vipLevels={vipLevels}
      initialSection={section}
      onRequireLogin={onRequireLogin}
      onUserUpdate={onUserUpdate}
    />
  );
}

interface MemberTabProps {
  token: string | null;
  user: AuthUser | null;
  currencySymbol: string;
  paymentMethods: PaymentMethodItem[];
  missions: MissionItem[];
  vipLevels: VipLevelItem[];
  favoriteGames: GameItem[];
  onRequireLogin: () => void;
  onUserUpdate: (u: AuthUser) => void;
  onLogout: () => void;
  onLaunchGame: (game: GameItem) => void;
  onOpenSupport: () => void;
  initialSub?: MemberSubPage;
  t: Translations;
}

export function MemberTab({
  token,
  user,
  currencySymbol,
  paymentMethods,
  missions,
  vipLevels,
  favoriteGames,
  onRequireLogin,
  onUserUpdate,
  onLogout,
  onLaunchGame,
  onOpenSupport,
  initialSub = 'overview',
  t,
}: MemberTabProps) {
  if (!token || !user || user.role !== 'user') {
    return <MemberGuestPrompt onRequireLogin={onRequireLogin} loginLabel={t.login} />;
  }

  return (
    <MemberCenter
      token={token}
      user={user}
      currencySymbol={currencySymbol}
      paymentMethods={paymentMethods}
      missions={missions}
      vipLevels={vipLevels}
      favoriteGames={favoriteGames}
      initialSub={initialSub}
      onUserUpdate={onUserUpdate}
      onLogout={onLogout}
      onLaunchGame={onLaunchGame}
      onOpenSupport={onOpenSupport}
    />
  );
}

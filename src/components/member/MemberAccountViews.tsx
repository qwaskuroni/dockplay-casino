import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  Lock,
  Mail,
  MessageCircle,
  Pencil,
  Power,
  ShieldCheck,
  Smartphone,
  User,
  UserSquare2,
  Wallet,
  Zap,
} from 'lucide-react';
import type { AuthUser } from '../../types';
import { apiRequest } from '../../lib/api';
import {
  changeCloudLoginPassword,
  isCloudPlayerToken,
  updateCloudPlayerProfile,
} from '../../lib/firebasePlayer';
import { SubPageShell, type MemberSubPage } from './MemberShell';

interface MyAccountViewProps {
  token: string;
  user: AuthUser;
  onBack: () => void;
  onUserUpdate: (u: AuthUser) => void;
}

export function MyAccountView({ token, user, onBack, onUserUpdate }: MyAccountViewProps) {
  const [realName, setRealName] = useState(user.realName || '');
  const [nickname, setNickname] = useState(user.nickname || '');
  const [facebook, setFacebook] = useState(user.facebook || '');
  const [google, setGoogle] = useState(user.google || '');
  const [whatsapp, setWhatsapp] = useState(user.whatsapp || '');
  const [email, setEmail] = useState(user.email || '');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const nextUser = isCloudPlayerToken(token)
        ? await updateCloudPlayerProfile(user, {
            realName,
            nickname,
            facebook,
            google,
            whatsapp,
            email,
          })
        : (
            await apiRequest<{ user: AuthUser }>('/api/player/profile', {
              method: 'PUT',
              token,
              body: { realName, nickname, facebook, google, whatsapp, email },
            })
          ).user;
      onUserUpdate(nextUser);
      setFeedback({ kind: 'ok', text: 'Account information saved securely.' });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SubPageShell title="My Account" onBack={onBack} bgClass="bg-white">
      <form onSubmit={handleSubmit} className="px-5 py-5 space-y-3.5">
        <p className="text-[16px] font-semibold text-slate-900 pb-1">
          Username: <span className="font-mono-num">{user.phone}</span>
        </p>

        <div className="flex h-12 items-center gap-3 rounded-xl bg-[#eef0f3] px-3.5">
          <UserSquare2 className="h-5 w-5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={realName}
            onChange={(e) => setRealName(e.target.value)}
            placeholder="Full Name"
            className="w-full bg-transparent text-[14px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex h-12 items-center gap-3 rounded-xl bg-[#eef0f3] px-3.5">
          <Pencil className="h-4.5 w-4.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="Nickname"
            className="w-full bg-transparent text-[14px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex h-12 items-center gap-3 rounded-xl bg-[#eef0f3] px-3.5">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-400 text-[11px] font-bold text-slate-500">
            f
          </span>
          <input
            type="text"
            value={facebook}
            onChange={(e) => setFacebook(e.target.value)}
            placeholder="Facebook profile or username"
            className="w-full bg-transparent text-[14px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex h-12 items-center gap-3 rounded-xl bg-[#eef0f3] px-3.5">
          <User className="h-5 w-5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={google}
            onChange={(e) => setGoogle(e.target.value)}
            placeholder="Please fill in Google"
            className="w-full bg-transparent text-[14px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex h-12 items-center gap-3 rounded-xl bg-[#eef0f3] px-3.5">
          <MessageCircle className="h-5 w-5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="WhatsApp number"
            className="w-full bg-transparent text-[14px] font-mono-num text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex h-12 items-center gap-3 rounded-xl bg-[#eef0f3] px-3.5">
          <Mail className="h-5 w-5 text-slate-400 shrink-0" />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="w-full bg-transparent text-[14px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex h-12 items-center justify-between gap-3 rounded-xl bg-[#eef0f3] px-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <Smartphone className="h-5 w-5 text-slate-400 shrink-0" />
            <span className="font-mono-num text-[14px] text-slate-700 truncate">{user.phone}</span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 shrink-0">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white">
              <Check className="h-2.5 w-2.5 stroke-[3]" />
            </span>
            Verified
          </span>
        </div>

        <div className="pt-2 space-y-1">
          <p className="text-[14px] font-medium text-[#1aa3e8]">We care about your privacy</p>
          <p className="text-xs text-slate-500">All user data is encrypted to protect your privacy.</p>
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
          disabled={busy}
          className="mt-2 h-12 w-full rounded-xl bg-[#f43f5e] text-[15px] font-bold text-white shadow-md hover:bg-[#e11d48] disabled:opacity-60 cursor-pointer"
        >
          {busy ? 'Saving...' : 'Submit'}
        </button>
      </form>
    </SubPageShell>
  );
}

interface SecurityCenterViewProps {
  user: AuthUser;
  onBack: () => void;
  onNavigate: (page: MemberSubPage) => void;
  onLogout: () => void;
}

export function SecurityCenterView({ user, onBack, onNavigate, onLogout }: SecurityCenterViewProps) {
  const checks = {
    personal: Boolean(user.realName || user.nickname),
    wallet: (user.linkedWalletsCount ?? 0) > 0,
    loginPwd: true,
    txPwd: Boolean(user.hasTransactionPassword),
    phone: true,
    email: Boolean(user.email),
  };

  const completed = Object.values(checks).filter(Boolean).length;
  const percent = Math.round((completed / 6) * 100);
  const levelLabel = percent >= 80 ? 'High' : percent >= 50 ? 'Medium' : 'Basic';
  const bolts = Math.max(1, Math.min(5, Math.round((percent / 100) * 5)));

  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - percent / 100);

  const rows: Array<{
    title: string;
    subtitle: string;
    done: boolean;
    icon: typeof User;
    iconColor: string;
    onClick?: () => void;
  }> = [
    {
      title: 'Personal information',
      subtitle: 'Complete personal information.',
      done: checks.personal,
      icon: User,
      iconColor: 'text-violet-500',
      onClick: () => onNavigate('account'),
    },
    {
      title: 'Link E-wallet',
      subtitle: 'Link E-wallet for withdrawal.',
      done: checks.wallet,
      icon: Wallet,
      iconColor: 'text-sky-500',
      onClick: () => onNavigate('bank'),
    },
    {
      title: 'Change login password',
      subtitle: 'Recommended letter and number combination',
      done: true,
      icon: Lock,
      iconColor: 'text-indigo-500',
      onClick: () => onNavigate('password'),
    },
    {
      title: 'Transaction Password',
      subtitle: 'Set a fund password to improve fund security',
      done: checks.txPwd,
      icon: ShieldCheck,
      iconColor: 'text-blue-500',
      onClick: () => onNavigate('tx-password'),
    },
    {
      title: 'Phone verification',
      subtitle: 'Phone verification',
      done: true,
      icon: Smartphone,
      iconColor: 'text-slate-400',
    },
    {
      title: 'Email Verification',
      subtitle: checks.email ? user.email || 'Email saved' : 'Add your email address',
      done: checks.email,
      icon: Mail,
      iconColor: checks.email ? 'text-emerald-500' : 'text-slate-400',
      onClick: () => onNavigate('account'),
    },
    {
      title: 'Logout',
      subtitle: 'Logout safely',
      done: false,
      icon: Power,
      iconColor: 'text-sky-500',
      onClick: onLogout,
    },
  ];

  return (
    <SubPageShell title="Security Center" onBack={onBack} bgClass="bg-[#f4f5f7]">
      <div className="p-3.5 space-y-3.5">
        {/* Progress Ring Summary Card */}
        <div className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-xs">
          <div className="relative h-20 w-20 shrink-0">
            <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90">
              <defs>
                <linearGradient id="secRing" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#a855f7" />
                </linearGradient>
              </defs>
              <circle cx="40" cy="40" r={radius} stroke="#e2e8f0" strokeWidth="6" fill="none" />
              <circle
                cx="40"
                cy="40"
                r={radius}
                stroke="url(#secRing)"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-mono-num text-lg font-bold text-[#9370f8]">
              {percent}%
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[15px] font-bold text-slate-800">
                Security Level: {levelLabel}
              </span>
              <span className="inline-flex items-center">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Zap
                    key={i}
                    className={`h-4 w-4 ${
                      i < bolts ? 'fill-[#facc15] text-[#facc15]' : 'text-slate-200'
                    }`}
                  />
                ))}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {completed}/6 security checks completed
            </p>
          </div>
        </div>

        {/* Security Rows */}
        <div className="overflow-hidden rounded-2xl bg-white shadow-xs divide-y divide-slate-100">
          {rows.map((row) => {
            const Icon = row.icon;
            const isLogout = row.title === 'Logout';
            return (
              <button
                key={row.title}
                type="button"
                disabled={!row.onClick}
                onClick={row.onClick}
                className={`flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors ${
                  row.onClick ? 'hover:bg-slate-50 cursor-pointer' : 'cursor-default'
                }`}
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center ${row.iconColor}`}>
                  <Icon className="h-6 w-6 stroke-[1.7]" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[14px] font-bold text-slate-800 truncate">{row.title}</span>
                    {!isLogout && row.done && (
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    )}
                    {!isLogout && !row.done && (
                      <AlertCircle className="h-4 w-4 shrink-0 fill-rose-500 text-white" />
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400 truncate">{row.subtitle}</p>
                </div>
                {row.onClick && <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </SubPageShell>
  );
}

interface PasswordViewProps {
  token: string;
  user: AuthUser;
  kind: 'login' | 'transaction';
  onBack: () => void;
  onUserUpdate: (u: AuthUser) => void;
}

export function PasswordView({ token, user, kind, onBack, onUserUpdate }: PasswordViewProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const needsCurrent = kind === 'login' || Boolean(user.hasTransactionPassword);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (newPassword !== confirmPassword) {
      setFeedback({ kind: 'err', text: 'New passwords do not match.' });
      return;
    }
    setBusy(true);
    try {
      if (isCloudPlayerToken(token)) {
        if (kind === 'login') {
          await changeCloudLoginPassword(currentPassword, newPassword);
          setFeedback({ kind: 'ok', text: 'Login password updated successfully.' });
        } else {
          setFeedback({
            kind: 'err',
            text: 'Transaction password is not required for cloud withdrawals; admin verifies every request.',
          });
          return;
        }
      } else if (kind === 'login') {
        await apiRequest('/api/player/password', {
          method: 'POST',
          token,
          body: { currentPassword, newPassword },
        });
        setFeedback({ kind: 'ok', text: 'Login password updated successfully.' });
      } else {
        const res = await apiRequest<{ user: AuthUser }>('/api/player/transaction-password', {
          method: 'POST',
          token,
          body: { currentPassword, newPassword },
        });
        onUserUpdate(res.user);
        setFeedback({ kind: 'ok', text: 'Transaction password saved successfully.' });
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SubPageShell
      title={kind === 'login' ? 'Change Login Password' : 'Transaction Password'}
      onBack={onBack}
      bgClass="bg-white"
    >
      <form onSubmit={handleSubmit} className="p-5 space-y-4">
        {needsCurrent && (
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600">
              {kind === 'login' ? 'Current Password' : 'Current Transaction Password'}
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-12 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#074748] focus:bg-white focus:outline-none"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-600">
            {kind === 'login' ? 'New Password (min 6 chars)' : 'New Transaction Password (4–32 chars)'}
          </label>
          <input
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full h-12 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#074748] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-600">Confirm New Password</label>
          <input
            type="password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full h-12 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-[#074748] focus:bg-white focus:outline-none"
          />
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
          disabled={busy}
          className="h-12 w-full rounded-xl bg-[#f43f5e] text-[15px] font-bold text-white shadow-md hover:bg-[#e11d48] disabled:opacity-60 cursor-pointer"
        >
          {busy ? 'Saving...' : 'Save Password'}
        </button>
      </form>
    </SubPageShell>
  );
}

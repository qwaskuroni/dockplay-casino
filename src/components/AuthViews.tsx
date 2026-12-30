import { useState, type FormEvent } from 'react';
import { Check, ChevronLeft, Eye, EyeOff, Lock, Phone } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { Translations } from '../lib/i18n';
import { apiRequest, ApiError } from '../lib/api';
import {
  checkIsFirestoreAdmin,
  ensureFirestorePlayerProfile,
  loginWithPhoneNoOtp,
  registerWithPhoneNoOtp,
  signInWithGoogleFirebase,
} from '../lib/firebaseStore';
import type { AuthUser } from '../types';

interface LoginViewProps {
  siteName: string;
  onBack: () => void;
  onSwitchRegister: () => void;
  onAuthSuccess: (token: string, user: AuthUser, firebaseAuth?: boolean) => void;
  t: Translations;
}

export function LoginView({ siteName, onBack, onSwitchRegister, onAuthSuccess, t }: LoginViewProps) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [forgotNotice, setForgotNotice] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setForgotNotice(false);
    if (!phone.trim() || !password) {
      setError('Please enter your phone number and password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: { phone: phone.trim(), password },
      });
      onAuthSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        try {
          const fbRes = await loginWithPhoneNoOtp(phone.trim(), password);
          onAuthSuccess(fbRes.token, fbRes.user, true);
          return;
        } catch (fbErr) {
          setError(fbErr instanceof Error ? fbErr.message : 'Login failed.');
          return;
        }
      }
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setError('');
    setSubmitting(true);
    try {
      const fbUser = await signInWithGoogleFirebase();
      const isAdmin = await checkIsFirestoreAdmin();
      const idToken = await fbUser.getIdToken();
      if (isAdmin) {
        onAuthSuccess(
          idToken,
          {
            id: fbUser.uid,
            phone: fbUser.email || 'Admin',
            role: 'admin',
            balance: 0,
            rebateBalance: 0,
            referralCode: 'ADMIN',
            favorites: [],
            vipLevel: 'VIP1',
            status: 'active',
            createdAt: new Date().toISOString(),
            email: fbUser.email || '',
            nickname: fbUser.displayName || 'Admin',
          },
          true
        );
        return;
      }
      const profile = await ensureFirestorePlayerProfile(fbUser);
      onAuthSuccess(idToken, profile, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="dockplay-auth-bg min-h-screen w-full flex flex-col px-5 py-6">
      <div className="w-full max-w-md mx-auto flex flex-col flex-1">
        <div className="flex items-center">
          <button
            type="button"
            onClick={onBack}
            aria-label={t.backToLobby}
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-xl text-[#facc15] hover:bg-white/5 transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>
        </div>

        <div className="flex-1 flex flex-col justify-center pb-12">
          <div className="flex flex-col items-center mb-8">
            <BrandLogo size="lg" siteName={siteName} />
            <h1 className="mt-7 font-display text-[26px] font-bold text-[#facc15]">{t.login}</h1>
            <p className="mt-3 text-sm text-slate-200">
              {t.noAccount}{' '}
              <button
                type="button"
                onClick={onSwitchRegister}
                className="font-semibold text-[#18e3d0] underline underline-offset-4 hover:text-[#5eead4] cursor-pointer"
              >
                {t.register}
              </button>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative flex items-center rounded-xl bg-[#022526]/90 border border-[#0f5658] focus-within:border-[#22d3c5] transition-colors">
              <Phone className="ml-4 h-5 w-5 text-[#18e3d0] shrink-0" />
              <input
                type="tel"
                inputMode="tel"
                autoComplete="username"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t.phoneNumber}
                className="w-full h-[52px] bg-transparent px-3.5 text-[15px] text-white placeholder:text-slate-400 focus:outline-none font-mono-num"
              />
            </div>

            <div className="relative flex items-center rounded-xl bg-[#022526]/90 border border-[#0f5658] focus-within:border-[#22d3c5] transition-colors">
              <Lock className="ml-4 h-5 w-5 text-[#18e3d0] shrink-0" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.password}
                className="w-full h-[52px] bg-transparent px-3.5 text-[15px] text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="mr-3 flex h-9 w-9 items-center justify-center rounded-lg text-[#18e3d0] hover:bg-white/5 cursor-pointer"
              >
                {showPassword ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
              </button>
            </div>

            <div className="flex items-center justify-between pt-1 text-sm">
              <button
                type="button"
                onClick={() => setRemember((v) => !v)}
                className="flex items-center gap-2.5 text-slate-100 cursor-pointer"
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border transition-colors ${
                    remember
                      ? 'bg-[#facc15] border-[#facc15] text-[#451a03]'
                      : 'border-[#14b8a6] bg-transparent'
                  }`}
                >
                  {remember && <Check className="h-4 w-4 stroke-[3]" />}
                </span>
                <span className="font-medium">{t.remember}</span>
              </button>

              <button
                type="button"
                onClick={() => setForgotNotice((v) => !v)}
                className="font-semibold text-[#facc15] hover:underline cursor-pointer"
              >
                {t.forgotPassword}
              </button>
            </div>

            {forgotNotice && (
              <p className="rounded-xl bg-[#042d2e] border border-[#0f5658] px-4 py-3 text-xs text-slate-200 leading-relaxed">
                Please reach out via Customer Service to verify your phone number and reset your password.
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-xl bg-rose-950/60 border border-rose-500/40 px-4 py-3 text-sm text-rose-200"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="dockplay-gold-btn mt-2 w-full h-[50px] rounded-xl text-[16px] font-bold transition-transform active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? '...' : t.login}
            </button>

            <div className="relative flex items-center py-2">
              <div className="flex-1 border-t border-[#0f5658]" />
              <span className="px-3 text-xs text-slate-400">OR</span>
              <div className="flex-1 border-t border-[#0f5658]" />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleLogin}
              className="flex w-full h-[46px] items-center justify-center gap-2.5 rounded-xl bg-white text-slate-900 text-sm font-bold hover:bg-slate-100 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.3a7.18 7.18 0 0 1 0-4.6V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.1z" />
                <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75z" />
              </svg>
              Continue with Google
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

interface RegisterViewProps {
  siteName: string;
  registrationOpen: boolean;
  onBack: () => void;
  onSwitchLogin: () => void;
  onAuthSuccess: (token: string, user: AuthUser, firebaseAuth?: boolean) => void;
  t: Translations;
}

export function RegisterView({
  siteName,
  registrationOpen,
  onBack,
  onSwitchLogin,
  onAuthSuccess,
  t,
}: RegisterViewProps) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [promoOptIn, setPromoOptIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!registrationOpen) {
      setError('Registration is currently closed.');
      return;
    }
    if (!acceptedTerms) {
      setError('You must confirm you are over 18 and accept the Terms & Conditions.');
      return;
    }
    if (phone.trim().length < 7) {
      setError('Please enter a valid phone number.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: {
          phone: phone.trim(),
          password,
          referralCode: referralCode.trim() || undefined,
          promoOptIn,
        },
      });
      onAuthSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        try {
          const fbRes = await registerWithPhoneNoOtp(phone.trim(), password);
          onAuthSuccess(fbRes.token, fbRes.user, true);
          return;
        } catch (fbErr) {
          setError(fbErr instanceof Error ? fbErr.message : 'Registration failed.');
          return;
        }
      }
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleRegister() {
    setError('');
    if (!registrationOpen) {
      setError('Registration is currently closed.');
      return;
    }
    setSubmitting(true);
    try {
      const fbUser = await signInWithGoogleFirebase();
      const isAdmin = await checkIsFirestoreAdmin();
      const idToken = await fbUser.getIdToken();
      if (isAdmin) {
        onAuthSuccess(
          idToken,
          {
            id: fbUser.uid,
            phone: fbUser.email || 'Admin',
            role: 'admin',
            balance: 0,
            rebateBalance: 0,
            referralCode: 'ADMIN',
            favorites: [],
            vipLevel: 'VIP1',
            status: 'active',
            createdAt: new Date().toISOString(),
            email: fbUser.email || '',
            nickname: fbUser.displayName || 'Admin',
          },
          true
        );
        return;
      }
      const profile = await ensureFirestorePlayerProfile(fbUser);
      onAuthSuccess(idToken, profile, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-up failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="dockplay-auth-bg min-h-screen w-full flex flex-col px-5 py-6">
      <div className="w-full max-w-md mx-auto flex flex-col flex-1">
        <div className="flex items-center">
          <button
            type="button"
            onClick={onBack}
            aria-label={t.backToLobby}
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-xl text-[#facc15] hover:bg-white/5 transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>
        </div>

        <div className="flex-1 flex flex-col justify-center pb-10">
          <div className="flex flex-col items-center mb-7">
            <BrandLogo size="lg" siteName={siteName} />
            <h1 className="mt-7 font-display text-[26px] font-bold text-[#facc15]">{t.register}</h1>
            <p className="mt-3 text-sm text-slate-200">
              {t.haveAccount}{' '}
              <button
                type="button"
                onClick={onSwitchLogin}
                className="font-semibold text-[#18e3d0] underline underline-offset-4 hover:text-[#5eead4] cursor-pointer"
              >
                {t.login}
              </button>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="flex items-center rounded-xl bg-[#022526]/90 border border-[#0f5658] focus-within:border-[#22d3c5] transition-colors">
              <Phone className="ml-4 h-5 w-5 text-[#18e3d0] shrink-0" />
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t.phoneNumber}
                className="w-full h-[50px] bg-transparent px-3.5 text-[15px] text-white placeholder:text-slate-400 focus:outline-none font-mono-num"
              />
            </div>

            <div className="flex items-center rounded-xl bg-[#022526]/90 border border-[#0f5658] focus-within:border-[#22d3c5] transition-colors">
              <Lock className="ml-4 h-5 w-5 text-[#18e3d0] shrink-0" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.password}
                className="w-full h-[50px] bg-transparent px-3.5 text-[15px] text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="mr-3 flex h-9 w-9 items-center justify-center rounded-lg text-[#18e3d0] hover:bg-white/5 cursor-pointer"
              >
                {showPassword ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
              </button>
            </div>

            <div className="flex items-center rounded-xl bg-[#022526]/90 border border-[#0f5658] focus-within:border-[#22d3c5] transition-colors">
              <Lock className="ml-4 h-5 w-5 text-[#18e3d0] shrink-0" />
              <input
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t.confirmPassword}
                className="w-full h-[50px] bg-transparent px-3.5 text-[15px] text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                className="mr-3 flex h-9 w-9 items-center justify-center rounded-lg text-[#18e3d0] hover:bg-white/5 cursor-pointer"
              >
                {showConfirm ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
              </button>
            </div>

            <div className="flex items-center rounded-xl bg-[#022526]/90 border border-[#0f5658] focus-within:border-[#22d3c5] transition-colors">
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                placeholder={`${t.referralCode} (Optional)`}
                className="w-full h-[46px] bg-transparent px-4 text-[14px] text-white placeholder:text-slate-400 focus:outline-none font-mono-num"
              />
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={() => setAcceptedTerms((v) => !v)}
                className="flex w-full items-start gap-3 text-left cursor-pointer"
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    acceptedTerms
                      ? 'bg-[#facc15] border-[#facc15] text-[#451a03]'
                      : 'border-[#14b8a6] bg-transparent'
                  }`}
                >
                  {acceptedTerms && <Check className="h-4 w-4 stroke-[3]" />}
                </span>
                <span className="text-[12.5px] leading-snug text-slate-200">{t.termsAccept}</span>
              </button>

              <button
                type="button"
                onClick={() => setPromoOptIn((v) => !v)}
                className="flex w-full items-start gap-3 text-left cursor-pointer"
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    promoOptIn
                      ? 'bg-[#facc15] border-[#facc15] text-[#451a03]'
                      : 'border-[#14b8a6] bg-transparent'
                  }`}
                >
                  {promoOptIn && <Check className="h-4 w-4 stroke-[3]" />}
                </span>
                <span className="text-[12.5px] leading-snug text-slate-200">{t.promoOptIn}</span>
              </button>
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-xl bg-rose-950/60 border border-rose-500/40 px-4 py-3 text-sm text-rose-200"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !registrationOpen}
              className="dockplay-gold-btn mt-2 w-full h-[50px] rounded-xl text-[16px] font-bold transition-transform active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? '...' : t.register}
            </button>

            <div className="relative flex items-center py-2">
              <div className="flex-1 border-t border-[#0f5658]" />
              <span className="px-3 text-xs text-slate-400">OR</span>
              <div className="flex-1 border-t border-[#0f5658]" />
            </div>

            <button
              type="button"
              disabled={submitting || !registrationOpen}
              onClick={handleGoogleRegister}
              className="flex w-full h-[46px] items-center justify-center gap-2.5 rounded-xl bg-white text-slate-900 text-sm font-bold hover:bg-slate-100 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.3a7.18 7.18 0 0 1 0-4.6V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.1z" />
                <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75z" />
              </svg>
              Continue with Google
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';

export type MemberSubPage =
  | 'overview'
  | 'deposit'
  | 'withdraw'
  | 'bank'
  | 'rewards'
  | 'bet-history'
  | 'pnl'
  | 'deposit-record'
  | 'withdraw-record'
  | 'history'
  | 'account'
  | 'security'
  | 'invite'
  | 'mission'
  | 'rebate'
  | 'messages'
  | 'suggestion'
  | 'password'
  | 'tx-password';

interface SubPageShellProps {
  title: string;
  onBack: () => void;
  rightAction?: ReactNode;
  bgClass?: string;
  children: ReactNode;
}

export function SubPageShell({
  title,
  onBack,
  rightAction,
  bgClass = 'bg-[#f4f5f7]',
  children,
}: SubPageShellProps) {
  return (
    <div className={`fixed inset-0 z-50 flex flex-col ${bgClass} sm:bg-[#021d1e]/95`}>
      <div className="mx-auto flex h-full w-full max-w-md flex-col bg-[#f4f5f7] sm:shadow-2xl overflow-hidden">
        <header className="flex h-[52px] shrink-0 items-center justify-between bg-[#074748] px-2 text-[#facc15] shadow-sm">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10 active:scale-95 cursor-pointer"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <h1 className="font-display text-[17px] font-bold tracking-wide text-[#facc15] truncate px-2">
            {title}
          </h1>
          <div className="flex h-10 w-10 items-center justify-center shrink-0">
            {rightAction ?? null}
          </div>
        </header>
        <div className={`flex-1 overflow-y-auto ${bgClass}`}>{children}</div>
      </div>
    </div>
  );
}

export function NoDataView({ label = 'No data' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-6 text-center select-none">
      <svg
        viewBox="0 0 180 140"
        className="h-36 w-44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Sparkles and dots */}
        <circle cx="58" cy="40" r="2.5" fill="#1aa3e8" />
        <circle cx="116" cy="24" r="3" fill="#1aa3e8" />
        <path d="M74 22l1.8 4.2L80 28l-4.2 1.8L74 34l-1.8-4.2L68 28l4.2-1.8L74 22z" fill="#1aa3e8" />
        <path d="M138 54l1.6 3.8 3.8 1.6-3.8 1.6-1.6 3.8-1.6-3.8-3.8-1.6 3.8-1.6 1.6-3.8z" fill="#1aa3e8" />
        <path d="M36 60l1.1 2.4 2.4 1.1-2.4 1.1-1.1 2.4-1.1-2.4-2.4-1.1 2.4-1.1 1.1-2.4z" fill="#1aa3e8" />
        <circle cx="144" cy="42" r="1.8" fill="#1aa3e8" />
        {/* Dashed loop trail */}
        <path
          d="M84 92c4-14 20-16 18-26-2-8-14-4-12 5 2 8 18 2 24-12"
          stroke="#1aa3e8"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="4 4"
        />
        {/* Paper plane */}
        <path d="M106 46L134 34L118 62L114 50L106 46Z" fill="#1aa3e8" />
        <path d="M114 50L134 34" stroke="#ffffff" strokeWidth="1.2" />
        {/* Inbox box */}
        <path
          d="M66 78h48l12 20v20a4 4 0 0 1-4 4H58a4 4 0 0 1-4-4V98l12-20z"
          stroke="#1aa3e8"
          strokeWidth="2.4"
          strokeLinejoin="round"
          fill="#ffffff"
        />
        <path
          d="M54 98h25a11 11 0 0 0 22 0h25"
          stroke="#1aa3e8"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
      <p className="mt-2 text-[17px] font-medium text-[#1aa3e8]">{label}</p>
    </div>
  );
}

export function maskAccount(value: string): string {
  const clean = value.trim();
  if (clean.length <= 4) return clean;
  return `${'*'.repeat(Math.min(7, clean.length - 4))}${clean.slice(-4)}`;
}

export function formatShortDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatMonthDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
}

export function ProviderBadge({ provider, label }: { provider: string; label?: string }) {
  const key = provider.toLowerCase();
  if (key.includes('bkash')) {
    return (
      <span className="inline-flex h-10 min-w-[78px] items-center justify-center rounded-lg bg-white px-2.5 text-xs font-extrabold tracking-tight text-[#e2136e] shadow-xs">
        bKash
      </span>
    );
  }
  if (key.includes('nagad')) {
    return (
      <span className="inline-flex h-10 min-w-[78px] items-center justify-center rounded-lg bg-white px-2.5 text-xs font-extrabold tracking-tight text-[#f04e23] shadow-xs">
        Nagad
      </span>
    );
  }
  if (key.includes('rocket')) {
    return (
      <span className="inline-flex h-10 min-w-[78px] items-center justify-center rounded-lg bg-[#8c3494] px-2.5 text-xs font-extrabold tracking-tight text-white shadow-xs">
        Rocket
      </span>
    );
  }
  if (key.includes('usdt')) {
    return (
      <span className="inline-flex h-10 min-w-[78px] items-center justify-center rounded-lg bg-[#26a17b] px-2.5 text-xs font-extrabold tracking-tight text-white shadow-xs">
        USDT
      </span>
    );
  }
  return (
    <span className="inline-flex h-10 min-w-[78px] items-center justify-center rounded-lg bg-[#0a5253] px-2.5 text-xs font-bold text-[#facc15] shadow-xs">
      {label || 'Bank'}
    </span>
  );
}

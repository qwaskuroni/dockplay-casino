import { Gamepad2, Play, Sparkles, Wallet, X } from 'lucide-react';
import { useState } from 'react';
import type { AuthUser, GameItem } from '../types';
import { formatMoney } from '../lib/api';
import type { Translations } from '../lib/i18n';

interface GameLaunchSheetProps {
  game: GameItem | null;
  user: AuthUser | null;
  currencySymbol: string;
  busyMode: 'real' | 'demo' | null;
  errorMsg: string;
  onClose: () => void;
  onSelectMode: (game: GameItem, mode: 'real' | 'demo') => void;
  onGoDeposit: () => void;
  onGoLogin: () => void;
  t: Translations;
}

export function GameLaunchSheet({
  game,
  user,
  currencySymbol,
  busyMode,
  errorMsg,
  onClose,
  onSelectMode,
  onGoDeposit,
  onGoLogin,
  t,
}: GameLaunchSheetProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!game) return null;

  const isPlayer = user?.role === 'user';
  const hasBalance = isPlayer ? user.balance > 0 : false;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
      />

      <div className="relative z-10 w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#043233] border border-[#126668] p-5 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#022425] border border-[#0f5658]">
              {game.thumbnailUrl && !imgFailed ? (
                <img
                  src={game.thumbnailUrl}
                  alt={game.title}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Gamepad2 className="h-7 w-7 text-[#facc15]" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-lg font-bold text-white truncate">{game.title}</h3>
              <p className="text-xs text-[#22d3c5] truncate">{game.provider}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Live main balance bar */}
        <div className="flex items-center justify-between rounded-xl bg-[#022526] border border-[#0f5658]/80 px-4 py-3">
          <span className="inline-flex items-center gap-2 text-xs text-slate-300">
            <Wallet className="h-4 w-4 text-[#22d3c5]" />
            {t.balance}
          </span>
          {isPlayer ? (
            <span className="font-mono-num text-sm font-bold text-[#facc15]">
              {formatMoney(user.balance, currencySymbol)}
            </span>
          ) : (
            <button
              type="button"
              onClick={onGoLogin}
              className="text-xs font-semibold text-[#facc15] hover:underline cursor-pointer"
            >
              {t.login}
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-rose-950/60 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            {isPlayer && !hasBalance && (
              <button
                type="button"
                onClick={onGoDeposit}
                className="shrink-0 rounded-lg bg-[#facc15] px-2.5 py-1 text-[11px] font-bold text-[#451a03] cursor-pointer"
              >
                {t.deposit}
              </button>
            )}
          </div>
        )}

        {/* Two clear options: Play (Real Balance) & Free Play (Provider Demo) */}
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busyMode !== null}
            onClick={() => onSelectMode(game, 'real')}
            className="dockplay-gold-btn flex w-full items-center justify-between rounded-xl px-4 py-3.5 text-left transition-transform active:scale-[0.99] disabled:opacity-60 cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Play className="h-5 w-5 fill-current shrink-0" />
              <span>
                <span className="block text-[15px] font-extrabold leading-tight">
                  {busyMode === 'real' ? '...' : t.play}
                </span>
                <span className="block text-[11px] font-semibold opacity-80">
                  {t.playWithBalance}
                </span>
              </span>
            </span>
            {isPlayer && !hasBalance && (
              <span className="text-[11px] font-bold underline">{t.deposit}</span>
            )}
          </button>

          <button
            type="button"
            disabled={busyMode !== null}
            onClick={() => onSelectMode(game, 'demo')}
            className="flex w-full items-center justify-between rounded-xl bg-[#063f40] border border-[#1a7a7c] px-4 py-3.5 text-left text-white hover:bg-[#094e4f] transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Sparkles className="h-5 w-5 text-[#22d3c5] shrink-0" />
              <span>
                <span className="block text-[15px] font-bold leading-tight">
                  {busyMode === 'demo' ? '...' : t.freePlay}
                </span>
                <span className="block text-[11px] text-slate-300">
                  {t.playWithDemo}
                </span>
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

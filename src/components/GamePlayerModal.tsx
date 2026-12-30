import { ChevronLeft, ExternalLink, Maximize2, Minimize2, X } from 'lucide-react';
import { useState } from 'react';
import { formatMoney } from '../lib/api';

interface GamePlayerModalProps {
  launchUrl: string;
  gameTitle: string;
  provider: string;
  mode: 'real' | 'demo';
  balance: number;
  currencySymbol: string;
  onClose: () => void;
}

export function GamePlayerModal({
  launchUrl,
  gameTitle,
  provider,
  mode,
  balance,
  currencySymbol,
  onClose,
}: GamePlayerModalProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#021c1d]">
      <header className="flex h-13 shrink-0 items-center justify-between gap-4 border-b border-[#0f5658]/60 bg-[#042f30] px-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#084445] px-3 text-xs font-semibold text-[#facc15] hover:bg-[#0b5556] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            Lobby
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{gameTitle}</p>
            <p className="truncate text-[11px] text-slate-300">
              {provider} ·{' '}
              <span className={mode === 'real' ? 'text-[#facc15] font-semibold' : 'text-[#22d3c5] font-semibold'}>
                {mode === 'real' ? 'Play' : 'Free Play'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {mode === 'real' && (
            <span className="hidden sm:inline font-mono-num text-sm font-semibold text-[#facc15] mr-2">
              {formatMoney(balance, currencySymbol)}
            </span>
          )}
          <a
            href={launchUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open game in new tab"
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#084445] px-2.5 text-xs font-medium text-slate-200 hover:text-white"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Exit expanded view' : 'Expand view'}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#084445] text-slate-200 hover:text-white cursor-pointer"
          >
            {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close game"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#084445] text-slate-200 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className={`flex-1 w-full bg-black ${expanded ? 'p-0' : 'p-0 sm:p-2'}`}>
        <iframe
          src={launchUrl}
          title={gameTitle}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          className="h-full w-full border-0 bg-black"
          allow="fullscreen; autoplay"
        />
      </div>
    </div>
  );
}

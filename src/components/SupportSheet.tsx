import { ExternalLink, Headset, MessageCircle, Send, Share2, X } from 'lucide-react';
import type { SupportLinks } from '../types';

interface SupportSheetProps {
  open: boolean;
  onClose: () => void;
  links: SupportLinks;
}

export function SupportSheet({ open, onClose, links }: SupportSheetProps) {
  if (!open) return null;

  const entries = [
    { label: 'WhatsApp', href: links.whatsapp, icon: MessageCircle, color: 'text-[#22c55e]' },
    { label: 'Telegram', href: links.telegram, icon: Send, color: 'text-[#38bdf8]' },
    { label: 'Facebook', href: links.facebook, icon: Share2, color: 'text-[#60a5fa]' },
    { label: 'Live Chat', href: links.liveChat, icon: Headset, color: 'text-[#facc15]' },
  ].filter((item) => Boolean(item.href));

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close support panel"
        className="fixed inset-0 bg-black/60 backdrop-blur-sm"
      />
      <div className="relative z-10 w-full max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#043132] border border-[#0f5658] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-bold text-[#facc15]">Customer Service</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {entries.length === 0 ? (
          <p className="py-4 text-sm text-slate-300">
            No support channels have been configured yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {entries.map((entry) => {
              const Icon = entry.icon;
              return (
                <a
                  key={entry.label}
                  href={entry.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-12 items-center justify-between rounded-xl bg-[#022526] border border-[#0f5658]/80 px-4 text-sm font-semibold text-white hover:border-[#22d3c5] transition-colors"
                >
                  <span className="flex items-center gap-3">
                    <Icon className={`h-5 w-5 ${entry.color}`} />
                    {entry.label}
                  </span>
                  <ExternalLink className="h-4 w-4 text-slate-400" />
                </a>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

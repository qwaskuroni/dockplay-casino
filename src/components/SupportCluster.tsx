import { useState } from 'react';
import { ChevronUp, Headset, MessageCircle, Send, Share2, X } from 'lucide-react';
import type { SupportLinks } from '../types';

interface SupportClusterProps {
  links: SupportLinks;
  onOpenSupportSheet: () => void;
}

export function SupportCluster({ links, onOpenSupportSheet }: SupportClusterProps) {
  const [collapsed, setCollapsed] = useState(false);

  const items = [
    { key: 'whatsapp', label: 'WhatsApp', href: links.whatsapp, bg: 'bg-[#22c55e]', icon: MessageCircle },
    { key: 'facebook', label: 'Facebook', href: links.facebook, bg: 'bg-[#2563eb]', icon: Share2 },
    { key: 'telegram', label: 'Telegram', href: links.telegram, bg: 'bg-[#0ea5e9]', icon: Send },
  ].filter((item) => Boolean(item.href));

  return (
    <div className="fixed right-3 bottom-24 z-30 flex flex-col items-end gap-2">
      {!collapsed && (
        <div className="flex flex-col items-center gap-2">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.key}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={item.label}
                className={`flex h-11 w-11 items-center justify-center rounded-full ${item.bg} text-white shadow-lg ring-2 ring-white/25 transition-transform hover:scale-105`}
              >
                <Icon className="h-5 w-5" />
              </a>
            );
          })}
          <button
            type="button"
            onClick={onOpenSupportSheet}
            aria-label="Customer Service"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white shadow-lg ring-2 ring-white/25 transition-transform hover:scale-105 cursor-pointer"
          >
            <Headset className="h-5 w-5" />
          </button>
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? 'Expand quick actions' : 'Collapse quick actions'}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-600/80 text-white shadow backdrop-blur hover:bg-slate-500 cursor-pointer"
        >
          {collapsed ? <Headset className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll to top"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f97316] text-white shadow hover:bg-[#ea580c] cursor-pointer"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

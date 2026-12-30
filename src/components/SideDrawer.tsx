import {
  Dices,
  Fish,
  Flame,
  FolderHeart,
  Gamepad2,
  Gem,
  Gift,
  Globe,
  Headset,
  ReceiptText,
  Sparkles,
  Target,
  Ticket,
  Trophy,
  Users,
  WalletCards,
  X,
} from 'lucide-react';
import type { GameCategory, Language } from '../types';
import type { Translations } from '../lib/i18n';

interface SideDrawerProps {
  open: boolean;
  onClose: () => void;
  activeCategory: GameCategory;
  onSelectCategory: (cat: GameCategory) => void;
  onNavigateTab: (tab: 'promotion' | 'invite' | 'reward' | 'member') => void;
  onOpenVip: () => void;
  onOpenMission: () => void;
  onOpenRebates: () => void;
  onOpenSupport: () => void;
  language: Language;
  onToggleLanguage: () => void;
  t: Translations;
}

export function SideDrawer({
  open,
  onClose,
  activeCategory,
  onSelectCategory,
  onNavigateTab,
  onOpenVip,
  onOpenMission,
  onOpenRebates,
  onOpenSupport,
  language,
  onToggleLanguage,
  t,
}: SideDrawerProps) {
  if (!open) return null;

  const leftItems: Array<{ id: GameCategory; label: string; icon: typeof Flame }> = [
    { id: 'hot', label: t.hotGames, icon: Flame },
    { id: 'favorites', label: t.favorites, icon: FolderHeart },
    { id: 'slots', label: t.slots, icon: Sparkles },
    { id: 'live', label: t.liveCasino, icon: Dices },
    { id: 'sports', label: t.sports, icon: Trophy },
    { id: 'esports', label: t.esports, icon: Gamepad2 },
    { id: 'poker', label: t.poker, icon: WalletCards },
    { id: 'fish', label: t.fish, icon: Fish },
    { id: 'lottery', label: t.lottery, icon: Ticket },
  ];

  const rightItems: Array<{
    key: string;
    label: string;
    icon: typeof Users;
    iconClass: string;
    onClick: () => void;
  }> = [
    {
      key: 'invite',
      label: t.inviteFriends,
      icon: Users,
      iconClass: 'text-[#2dd4bf]',
      onClick: () => {
        onNavigateTab('invite');
        onClose();
      },
    },
    {
      key: 'promotion',
      label: t.promotion,
      icon: Gift,
      iconClass: 'text-[#e5a922]',
      onClick: () => {
        onNavigateTab('promotion');
        onClose();
      },
    },
    {
      key: 'rewards',
      label: t.myRewards,
      icon: Trophy,
      iconClass: 'text-[#e5a922]',
      onClick: () => {
        onNavigateTab('reward');
        onClose();
      },
    },
    {
      key: 'rebates',
      label: t.myRebates,
      icon: ReceiptText,
      iconClass: 'text-[#e5a922]',
      onClick: () => {
        onOpenRebates();
        onClose();
      },
    },
    {
      key: 'vip',
      label: t.vip,
      icon: Gem,
      iconClass: 'text-[#facc15]',
      onClick: () => {
        onOpenVip();
        onClose();
      },
    },
    {
      key: 'mission',
      label: t.mission,
      icon: Target,
      iconClass: 'text-[#e5a922]',
      onClick: () => {
        onOpenMission();
        onClose();
      },
    },
    {
      key: 'language',
      label: language === 'en' ? 'English' : 'বাংলা',
      icon: Globe,
      iconClass: 'text-[#2dd4bf]',
      onClick: () => {
        onToggleLanguage();
      },
    },
    {
      key: 'support',
      label: t.customerService,
      icon: Headset,
      iconClass: 'text-[#2dd4bf]',
      onClick: () => {
        onOpenSupport();
        onClose();
      },
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close menu"
        onClick={onClose}
        className="fixed inset-0 bg-black/55 backdrop-blur-sm transition-opacity"
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-[290px] max-w-[82vw] flex-col bg-[#053435] border-r border-[#0f5658]/60 shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#0f5658]/50">
          <span className="font-display text-lg font-bold text-[#facc15]">dockplay</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-[#084647] hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">
          <div className="grid grid-cols-2 gap-2.5">
            {/* Paired columns matching reference screenshot layout */}
            <div className="flex flex-col gap-2.5">
              {leftItems.map((item) => {
                const Icon = item.icon;
                const active = activeCategory === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectCategory(item.id);
                      onClose();
                    }}
                    className={`dockplay-drawer-tile flex min-h-[78px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-3 text-center transition-all cursor-pointer ${
                      active ? 'ring-1 ring-[#22d3c5] bg-[#0a4d4e]' : ''
                    }`}
                  >
                    <Icon className={`h-6 w-6 ${active ? 'text-[#facc15]' : 'text-[#e57b65]'}`} />
                    <span className="text-[12.5px] font-semibold text-white leading-tight">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2.5">
              {rightItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.onClick}
                    className="dockplay-drawer-tile flex min-h-[78px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-3 text-center transition-all cursor-pointer"
                  >
                    <Icon className={`h-6 w-6 ${item.iconClass}`} />
                    <span className="text-[12.5px] font-semibold text-white leading-tight">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

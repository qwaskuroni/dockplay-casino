import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Dices,
  Fish,
  Flame,
  FolderHeart,
  Gamepad2,
  Gem,
  Gift,
  Heart,
  Home,
  ListEnd,
  Megaphone,
  Network,
  Sparkles,
  Ticket,
  Trophy,
  WalletCards,
} from 'lucide-react';
import { apiRequest, formatMoney } from './lib/api';
import {
  checkIsFirestoreAdmin,
  ensureFirestorePlayerProfile,
  fetchPublicBootstrapFromFirestore,
  signOutFirebase,
  subscribePublicSiteVersion,
  toggleFavoriteInFirestore,
} from './lib/firebaseStore';
import { auth } from './lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { DICTIONARY, getCategoryLabel } from './lib/i18n';
import type {
  AuthUser,
  GameCategory,
  GameItem,
  Language,
  PublicBootstrapPayload,
} from './types';
import { BrandLogo } from './components/BrandLogo';
import { SideDrawer } from './components/SideDrawer';
import { LoginView, RegisterView } from './components/AuthViews';
import { SupportCluster } from './components/SupportCluster';
import { SupportSheet } from './components/SupportSheet';
import { InviteTab, MemberTab, PromotionTab, RewardTab } from './components/PlayerTabs';
import { GameLaunchSheet } from './components/GameLaunchSheet';
import { GamePlayerModal } from './components/GamePlayerModal';
import { AdminPanel } from './components/AdminPanel';

type ViewMode = 'lobby' | 'login' | 'register';
type LobbyTab = 'home' | 'promotion' | 'invite' | 'reward' | 'member';

const CATEGORIES: Array<{ id: GameCategory; icon: typeof Flame }> = [
  { id: 'hot', icon: Flame },
  { id: 'favorites', icon: FolderHeart },
  { id: 'slots', icon: Sparkles },
  { id: 'live', icon: Dices },
  { id: 'sports', icon: Trophy },
  { id: 'esports', icon: Gamepad2 },
  { id: 'poker', icon: WalletCards },
  { id: 'fish', icon: Fish },
  { id: 'lottery', icon: Ticket },
];

const EMPTY_BOOTSTRAP: PublicBootstrapPayload = {
  settings: {
    siteName: 'dockplay',
    currencySymbol: '৳',
    defaultLanguage: 'en',
    registrationOpen: true,
    maintenanceMode: false,
  },
  announcement: '',
  banners: [],
  games: [],
  promotions: [],
  missions: [],
  vipLevels: [],
  paymentMethods: [],
  supportLinks: {
    whatsapp: '',
    facebook: '',
    telegram: '',
    liveChat: '',
  },
  gameApiReady: false,
};

function GameCard({
  game,
  isFavorite,
  onPlay,
  onToggleFavorite,
}: {
  game: GameItem;
  isFavorite: boolean;
  onPlay: () => void;
  onToggleFavorite: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="group relative aspect-[3/4] overflow-hidden rounded-xl bg-[#032627] border border-[#0f5658]/60 hover:border-[#22d3c5]/80 transition-all">
      <button
        type="button"
        onClick={onPlay}
        className="h-full w-full flex flex-col cursor-pointer text-left"
      >
        {game.thumbnailUrl && !imgFailed ? (
          <img
            src={game.thumbnailUrl}
            alt={game.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-[#0a4b4c] via-[#042d2e] to-[#021d1e] flex flex-col items-center justify-center p-3 text-center">
            <Gamepad2 className="h-8 w-8 text-[#facc15]/80 mb-2" />
            <span className="text-[11px] font-medium text-[#22d3c5] truncate max-w-full">
              {game.provider}
            </span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2.5 pb-2.5 pt-8">
          <p className="text-xs font-bold text-white leading-tight truncate">{game.title}</p>
          <p className="text-[10px] font-medium text-slate-300 truncate">{game.provider}</p>
        </div>
      </button>

      <button
        type="button"
        aria-label={isFavorite ? 'Remove favorite' : 'Add to favorites'}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/45 backdrop-blur-sm text-white hover:bg-black/70 transition-colors cursor-pointer"
      >
        <Heart className={`h-3.5 w-3.5 ${isFavorite ? 'fill-[#facc15] text-[#facc15]' : 'text-white'}`} />
      </button>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState<PublicBootstrapPayload>(EMPTY_BOOTSTRAP);
  const [loading, setLoading] = useState(true);
  const [language, setLanguage] = useState<Language>('en');
  const [view, setView] = useState<ViewMode>('lobby');
  const [activeTab, setActiveTab] = useState<LobbyTab>('home');
  const [activeCategory, setActiveCategory] = useState<GameCategory>('hot');
  const [rewardSection, setRewardSection] = useState<'all' | 'vip' | 'mission' | 'rebate'>('all');
  const [memberInitialSub, setMemberInitialSub] = useState<'overview' | 'deposit' | 'withdraw' | 'history' | 'password'>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [showAllGames, setShowAllGames] = useState(false);
  const [bannerIdx, setBannerIdx] = useState(0);

  // Auth held strictly in memory (Bearer token)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isFirebaseSession, setIsFirebaseSession] = useState(false);
  const dataVersionRef = useRef<number>(0);

  // Game launch choice sheet & active player modal
  const [selectedGame, setSelectedGame] = useState<GameItem | null>(null);
  const [launchBusyMode, setLaunchBusyMode] = useState<'real' | 'demo' | null>(null);
  const [launchError, setLaunchError] = useState('');
  const [launchState, setLaunchState] = useState<{
    launchUrl: string;
    gameTitle: string;
    provider: string;
    mode: 'real' | 'demo';
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const categoryRailRef = useRef<HTMLDivElement | null>(null);

  const t = DICTIONARY[language];

  const loadBootstrap = useCallback(async () => {
    const normalize = (p: Partial<PublicBootstrapPayload> | null | undefined): PublicBootstrapPayload => ({
      settings: {
        siteName: p?.settings?.siteName || EMPTY_BOOTSTRAP.settings.siteName,
        currencySymbol: p?.settings?.currencySymbol || EMPTY_BOOTSTRAP.settings.currencySymbol,
        defaultLanguage: p?.settings?.defaultLanguage === 'bn' ? 'bn' : 'en',
        registrationOpen: p?.settings?.registrationOpen !== false,
        maintenanceMode: Boolean(p?.settings?.maintenanceMode),
      },
      announcement: typeof p?.announcement === 'string' ? p.announcement : '',
      banners: Array.isArray(p?.banners) ? p.banners : [],
      games: Array.isArray(p?.games) ? p.games : [],
      promotions: Array.isArray(p?.promotions) ? p.promotions : [],
      missions: Array.isArray(p?.missions) ? p.missions : [],
      vipLevels: Array.isArray(p?.vipLevels) ? p.vipLevels : [],
      paymentMethods: Array.isArray(p?.paymentMethods) ? p.paymentMethods : [],
      supportLinks: {
        whatsapp: p?.supportLinks?.whatsapp || '',
        facebook: p?.supportLinks?.facebook || '',
        telegram: p?.supportLinks?.telegram || '',
        liveChat: p?.supportLinks?.liveChat || '',
      },
      gameApiReady: Boolean(p?.gameApiReady),
    });

    try {
      // Load live site data directly from Firebase Firestore first (works on Netlify & AI Studio)
      const cloud = await fetchPublicBootstrapFromFirestore();
      if (cloud.payload) {
        dataVersionRef.current = cloud.dataVersion;
        setData(normalize(cloud.payload));
        setLoading(false);
        return;
      }
      // Fallback to local/hosted Express API if Firestore has not been published yet
      const payload = await apiRequest<PublicBootstrapPayload>('/api/bootstrap');
      if (payload && typeof payload === 'object' && payload.settings) {
        setData(normalize(payload));
      }
    } catch {
      // Keep clean empty defaults
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshPlayerBalance = useCallback(async () => {
    if (!token || !user || user.role !== 'user' || isFirebaseSession) return;
    try {
      const res = await apiRequest<{ balance: number; rebateBalance: number }>('/api/player/balance', {
        token,
      });
      setUser((prev) => (prev ? { ...prev, balance: res.balance, rebateBalance: res.rebateBalance } : prev));
    } catch {
      // Keep existing balance on transient error
    }
  }, [token, user, isFirebaseSession]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Real-time Firestore listener so admin updates immediately appear for customers on Netlify
  useEffect(() => {
    const unsub = subscribePublicSiteVersion((nextVersion) => {
      if (nextVersion > 0 && nextVersion !== dataVersionRef.current) {
        loadBootstrap();
      }
    });
    return () => unsub();
  }, [loadBootstrap]);

  // Restore Firebase Google session (Admin or Player)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && !token) {
        try {
          const isAdmin = await checkIsFirestoreAdmin();
          const idToken = await fbUser.getIdToken();
          if (isAdmin) {
            setToken(idToken);
            setUser({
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
            });
            setIsFirebaseSession(true);
            return;
          }
          const profile = await ensureFirestorePlayerProfile(fbUser);
          setToken(idToken);
          setUser((prev) => prev ?? profile);
          setIsFirebaseSession(true);
        } catch {
          // ignore uninitialized profile errors
        }
      }
    });
    return () => unsub();
  }, [token]);

  // Keep player balance synced while playing in real balance mode
  useEffect(() => {
    if (!launchState || launchState.mode !== 'real' || !token) return;
    const id = window.setInterval(() => {
      refreshPlayerBalance();
    }, 6000);
    return () => window.clearInterval(id);
  }, [launchState, token, refreshPlayerBalance]);

  // Auto-advance banner slides if multiple banners configured
  useEffect(() => {
    if (data.banners.length <= 1) return;
    const id = window.setInterval(() => {
      setBannerIdx((prev) => (prev + 1) % data.banners.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, [data.banners.length]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const handleAuthSuccess = (newToken: string, authUser: AuthUser, firebaseAuth = false) => {
    setToken(newToken);
    setUser(authUser);
    setIsFirebaseSession(firebaseAuth);
    setView('lobby');
    if (authUser.role === 'user') {
      setActiveTab('home');
    }
  };

  const handleLogout = async () => {
    if (token && !isFirebaseSession) {
      await apiRequest('/api/auth/logout', { method: 'POST', token }).catch(() => {});
    }
    if (auth.currentUser) {
      await signOutFirebase().catch(() => {});
    }
    setToken(null);
    setUser(null);
    setIsFirebaseSession(false);
    setLaunchState(null);
    setSelectedGame(null);
    setView('lobby');
    setActiveTab('home');
  };

  const handleToggleFavorite = async (gameId: string) => {
    if (!user || user.role !== 'user') {
      setView('login');
      return;
    }
    try {
      if (isFirebaseSession && auth.currentUser) {
        const nextFavs = await toggleFavoriteInFirestore(auth.currentUser.uid, user.favorites || [], gameId);
        setUser({ ...user, favorites: nextFavs });
        return;
      }
      if (!token) {
        setView('login');
        return;
      }
      const res = await apiRequest<{ favorites: string[] }>(`/api/player/favorites/${gameId}`, {
        method: 'POST',
        token,
      });
      setUser({ ...user, favorites: res.favorites });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update favorites.');
    }
  };

  const handleOpenGameSheet = (game: GameItem) => {
    setLaunchError('');
    setSelectedGame(game);
  };

  const handleLaunchMode = async (game: GameItem, mode: 'real' | 'demo') => {
    setLaunchError('');
    if (mode === 'real' && (!token || !user)) {
      setSelectedGame(null);
      setView('login');
      return;
    }
    if (isFirebaseSession && game.directLaunchUrl) {
      setSelectedGame(null);
      setLaunchState({
        launchUrl: game.directLaunchUrl,
        gameTitle: game.title,
        provider: game.provider,
        mode,
      });
      return;
    }
    setLaunchBusyMode(mode);
    try {
      const res = await apiRequest<{
        launchUrl: string;
        gameTitle: string;
        provider: string;
        mode: 'real' | 'demo';
      }>(`/api/games/${game.id}/launch`, {
        method: 'POST',
        token,
        body: { mode },
      });
      setSelectedGame(null);
      setLaunchState(res);
    } catch (err) {
      if (game.directLaunchUrl) {
        setSelectedGame(null);
        setLaunchState({
          launchUrl: game.directLaunchUrl,
          gameTitle: game.title,
          provider: game.provider,
          mode,
        });
        return;
      }
      setLaunchError(err instanceof Error ? err.message : 'Failed to launch game.');
    } finally {
      setLaunchBusyMode(null);
    }
  };

  const filteredGames = useMemo(() => {
    if (activeCategory === 'favorites') {
      const favSet = new Set(user?.favorites || []);
      return data.games.filter((g) => favSet.has(g.id));
    }
    if (activeCategory === 'hot') {
      const hot = data.games.filter((g) => g.isHot);
      return hot.length > 0 ? hot : data.games;
    }
    return data.games.filter((g) => g.category === activeCategory);
  }, [data.games, activeCategory, user?.favorites]);

  const favoriteGames = useMemo(() => {
    const favSet = new Set(user?.favorites || []);
    return data.games.filter((g) => favSet.has(g.id));
  }, [data.games, user?.favorites]);

  const displayedGames = showAllGames ? filteredGames : filteredGames.slice(0, 12);

  // Separate dedicated Admin Panel page unlocked ONLY after admin credentials login
  if (user?.role === 'admin' && token) {
    return (
      <AdminPanel
        token={token}
        adminPhone={user.phone}
        currencySymbol={data.settings.currencySymbol}
        isCloudMode={isFirebaseSession}
        onRefreshPublic={loadBootstrap}
        onLogout={handleLogout}
      />
    );
  }

  if (view === 'login') {
    return (
      <LoginView
        siteName={data.settings.siteName}
        onBack={() => setView('lobby')}
        onSwitchRegister={() => setView('register')}
        onAuthSuccess={handleAuthSuccess}
        t={t}
      />
    );
  }

  if (view === 'register') {
    return (
      <RegisterView
        siteName={data.settings.siteName}
        registrationOpen={data.settings.registrationOpen}
        onBack={() => setView('lobby')}
        onSwitchLogin={() => setView('login')}
        onAuthSuccess={handleAuthSuccess}
        t={t}
      />
    );
  }

  const scrollCategoryRail = (dir: -1 | 1) => {
    categoryRailRef.current?.scrollBy({ left: dir * 240, behavior: 'smooth' });
  };

  return (
    <div className="dockplay-lobby-bg min-h-screen w-full text-slate-100 pb-24">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 h-[60px] bg-[#063b3c]/95 backdrop-blur-md border-b border-[#0f5658]/60">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 px-3 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ListEnd className="h-6 w-6" />
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('home');
                setActiveCategory('hot');
              }}
              className="cursor-pointer"
            >
              <BrandLogo siteName={data.settings.siteName} />
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMemberInitialSub('deposit');
                    setActiveTab('member');
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#042a2b] border border-[#0f5658] px-3 text-xs font-mono-num font-semibold text-[#facc15] hover:border-[#22d3c5] cursor-pointer whitespace-nowrap"
                >
                  {formatMoney(user.balance, data.settings.currencySymbol)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMemberInitialSub('deposit');
                    setActiveTab('member');
                  }}
                  className="dockplay-gold-btn h-9 rounded-lg px-3.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {t.deposit}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setView('login')}
                  className="h-9 rounded-lg bg-[#074748] border border-[#116b6d] px-4 text-[13px] font-semibold text-[#facc15] hover:bg-[#0a5a5b] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t.login}
                </button>
                <button
                  type="button"
                  onClick={() => setView('register')}
                  className="dockplay-gold-btn h-9 rounded-lg px-4 text-[13px] font-bold transition-transform active:scale-[0.98] whitespace-nowrap cursor-pointer"
                >
                  {t.register}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-3 sm:px-6 pt-3 space-y-4">
        {data.settings.maintenanceMode && (
          <div className="rounded-2xl bg-amber-950/50 border border-amber-400/40 px-4 py-3 text-center">
            <p className="font-semibold text-sm text-amber-200">{t.maintenanceTitle}</p>
            <p className="text-xs text-amber-100/80 mt-0.5">{t.maintenanceSub}</p>
          </div>
        )}

        {activeTab === 'home' && (
          <>
            {/* Announcement Strip */}
            <div className="flex h-9 items-center gap-2.5 overflow-hidden rounded-full bg-[#022a2b]/90 border border-[#0f5658]/70 px-3.5">
              <Megaphone className="h-4 w-4 shrink-0 text-[#facc15]" />
              <div className="flex-1 overflow-hidden text-xs sm:text-[13px] font-medium text-[#facc15]">
                {data.announcement ? (
                  <div className="dockplay-marquee">
                    <span className="pr-16">{data.announcement}</span>
                    <span className="pr-16" aria-hidden="true">
                      {data.announcement}
                    </span>
                  </div>
                ) : (
                  <span className="text-slate-300 truncate block">{data.settings.siteName}</span>
                )}
              </div>
            </div>

            {/* Banner Carousel (zero demo banners!) */}
            <section className="relative overflow-hidden rounded-2xl bg-[#032627] border border-[#0f5658]/60 aspect-[16/7] sm:aspect-[21/7] max-h-[340px] w-full">
              {data.banners.length > 0 ? (
                <>
                  {data.banners.map((banner, idx) => {
                    const active = idx === bannerIdx % data.banners.length;
                    const content = (
                      <img
                        src={banner.imageUrl}
                        alt={banner.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    );
                    return (
                      <div
                        key={banner.id}
                        className={`absolute inset-0 transition-opacity duration-500 ${
                          active ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none'
                        }`}
                      >
                        {banner.targetUrl ? (
                          <a href={banner.targetUrl} target="_blank" rel="noopener noreferrer" className="block h-full w-full">
                            {content}
                          </a>
                        ) : (
                          content
                        )}
                      </div>
                    );
                  })}
                  {data.banners.length > 1 && (
                    <div className="absolute bottom-2.5 inset-x-0 z-20 flex items-center justify-center gap-1.5">
                      {data.banners.map((b, i) => (
                        <button
                          key={b.id}
                          type="button"
                          aria-label={`Slide ${i + 1}`}
                          onClick={() => setBannerIdx(i)}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            i === bannerIdx % data.banners.length
                              ? 'w-5 bg-[#facc15]'
                              : 'w-2 bg-white/50'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="h-full w-full dockplay-auth-bg flex flex-col items-center justify-center px-6 text-center">
                  <BrandLogo size="lg" siteName={data.settings.siteName} />
                  <p className="mt-3 text-xs sm:text-sm text-slate-300 max-w-md">
                    {t.noBannersYet}
                  </p>
                </div>
              )}
            </section>

            {/* Quick Category Rail */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5" ref={categoryRailRef}>
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCategory(cat.id);
                      setShowAllGames(false);
                    }}
                    className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-xs sm:text-[13px] font-bold tracking-wide transition-all whitespace-nowrap cursor-pointer border ${
                      active
                        ? 'bg-[#094e4f] border-[#22d3c5] text-[#facc15]'
                        : 'bg-[#03292a] border-[#0f5658]/65 text-slate-100 hover:bg-[#063839]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-[#facc15]' : 'text-[#22d3c5]'}`} />
                    <span className="uppercase">{getCategoryLabel(cat.id, t)}</span>
                  </button>
                );
              })}
            </div>

            {/* Games Section Header */}
            <section className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-wide text-[#22d3c5]">
                  {getCategoryLabel(activeCategory, t)}
                </h2>
                <div className="flex items-center gap-2">
                  {filteredGames.length > 12 && (
                    <button
                      type="button"
                      onClick={() => setShowAllGames((v) => !v)}
                      className="h-8 rounded-lg bg-[#053e3f] border border-[#0f5f61] px-3 text-xs font-semibold text-[#facc15] hover:bg-[#085051] cursor-pointer whitespace-nowrap"
                    >
                      {showAllGames ? 'Show Less' : t.seeAll}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="Scroll categories left"
                    onClick={() => scrollCategoryRail(-1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#053e3f] border border-[#0f5f61] text-white hover:bg-[#085051] cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll categories right"
                    onClick={() => scrollCategoryRail(1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#053e3f] border border-[#0f5f61] text-white hover:bg-[#085051] cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="aspect-[3/4] rounded-xl bg-[#03292a] border border-[#0f5658]/40 animate-pulse"
                    />
                  ))}
                </div>
              ) : displayedGames.length === 0 ? (
                <div className="rounded-2xl bg-[#03292a] border border-[#0f5658]/60 px-6 py-16 text-center space-y-2.5">
                  <Gamepad2 className="mx-auto h-10 w-10 text-[#22d3c5]/50" />
                  <p className="font-display text-base font-bold text-white">
                    {activeCategory === 'favorites' ? t.noFavoritesYet : t.noGamesYet}
                  </p>
                  {activeCategory !== 'favorites' && (
                    <p className="mx-auto max-w-md text-xs sm:text-sm text-slate-300">
                      {t.noGamesSub}
                    </p>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
                  {displayedGames.map((game) => (
                    <GameCard
                      key={game.id}
                      game={game}
                      isFavorite={Boolean(user?.favorites.includes(game.id))}
                      onPlay={() => handleOpenGameSheet(game)}
                      onToggleFavorite={() => handleToggleFavorite(game.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'promotion' && (
          <PromotionTab promotions={data.promotions} t={t} />
        )}

        {activeTab === 'invite' && (
          <InviteTab
            token={token}
            user={user}
            currencySymbol={data.settings.currencySymbol}
            onRequireLogin={() => setView('login')}
            t={t}
          />
        )}

        {activeTab === 'reward' && (
          <RewardTab
            section={rewardSection}
            token={token}
            user={user}
            currencySymbol={data.settings.currencySymbol}
            missions={data.missions}
            vipLevels={data.vipLevels}
            onRequireLogin={() => setView('login')}
            onUserUpdate={setUser}
            t={t}
          />
        )}

        {activeTab === 'member' && (
          <MemberTab
            token={token}
            user={user}
            currencySymbol={data.settings.currencySymbol}
            paymentMethods={data.paymentMethods}
            missions={data.missions}
            vipLevels={data.vipLevels}
            favoriteGames={favoriteGames}
            onRequireLogin={() => setView('login')}
            onUserUpdate={setUser}
            onLogout={handleLogout}
            onLaunchGame={handleOpenGameSheet}
            onOpenSupport={() => setSupportOpen(true)}
            initialSub={memberInitialSub}
            t={t}
          />
        )}
      </main>

      {/* Bottom Navigation Bar matching screenshot 1 */}
      <nav
        aria-label="Primary"
        className="fixed bottom-0 inset-x-0 z-40 h-[66px] bg-[#043738]/95 backdrop-blur-md border-t border-[#127274]/60 shadow-[0_-6px_24px_rgba(0,0,0,0.35)]"
      >
        <div className="mx-auto grid h-full max-w-2xl grid-cols-5 items-center px-1">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`relative flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
              activeTab === 'home' ? 'text-[#facc15]' : 'text-[#2dd4bf] hover:text-white'
            }`}
          >
            <Home className="h-5 w-5" />
            <span>{t.home}</span>
            {activeTab === 'home' && (
              <span className="h-[3px] w-10 rounded-full bg-[#facc15] mt-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('promotion')}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
              activeTab === 'promotion' ? 'text-[#facc15]' : 'text-[#2dd4bf] hover:text-white'
            }`}
          >
            <Gift className="h-5 w-5" />
            <span>{t.promotion}</span>
            {activeTab === 'promotion' && (
              <span className="h-[3px] w-10 rounded-full bg-[#facc15] mt-0.5" />
            )}
          </button>

          {/* Elevated center Invite action button */}
          <button
            type="button"
            onClick={() => setActiveTab('invite')}
            className="flex h-full flex-col items-center justify-center cursor-pointer"
          >
            <span
              className={`-mt-6 flex h-12 w-12 items-center justify-center rounded-full shadow-lg ring-4 ring-[#043738] transition-transform active:scale-95 ${
                activeTab === 'invite'
                  ? 'bg-[#facc15] text-[#451a03]'
                  : 'bg-gradient-to-b from-[#2ee8d8] to-[#0db9aa] text-[#032a2b]'
              }`}
            >
              <Network className="h-6 w-6" />
            </span>
            <span
              className={`mt-1 text-[11px] font-semibold ${
                activeTab === 'invite' ? 'text-[#facc15]' : 'text-[#2dd4bf]'
              }`}
            >
              {t.invite}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRewardSection('all');
              setActiveTab('reward');
            }}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
              activeTab === 'reward' ? 'text-[#facc15]' : 'text-[#2dd4bf] hover:text-white'
            }`}
          >
            <Trophy className="h-5 w-5" />
            <span>{t.reward}</span>
            {activeTab === 'reward' && (
              <span className="h-[3px] w-10 rounded-full bg-[#facc15] mt-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMemberInitialSub('overview');
              setActiveTab('member');
            }}
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
              activeTab === 'member' ? 'text-[#facc15]' : 'text-[#2dd4bf] hover:text-white'
            }`}
          >
            <Gem className="h-5 w-5" />
            <span>{t.member}</span>
            {activeTab === 'member' && (
              <span className="h-[3px] w-10 rounded-full bg-[#facc15] mt-0.5" />
            )}
          </button>
        </div>
      </nav>

      {/* Slide-out Navigation Drawer */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        activeCategory={activeCategory}
        onSelectCategory={(cat) => {
          setActiveCategory(cat);
          setActiveTab('home');
        }}
        onNavigateTab={(tab) => {
          if (tab === 'member') setMemberInitialSub('overview');
          setActiveTab(tab);
        }}
        onOpenVip={() => {
          setRewardSection('vip');
          setActiveTab('reward');
        }}
        onOpenMission={() => {
          setRewardSection('mission');
          setActiveTab('reward');
        }}
        onOpenRebates={() => {
          setRewardSection('rebate');
          setActiveTab('reward');
        }}
        onOpenSupport={() => setSupportOpen(true)}
        language={language}
        onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'bn' : 'en'))}
        t={t}
      />

      {/* Floating Quick Support Cluster */}
      {activeTab === 'home' && (
        <SupportCluster
          links={data.supportLinks}
          onOpenSupportSheet={() => setSupportOpen(true)}
        />
      )}

      {/* Customer Service Sheet */}
      <SupportSheet
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        links={data.supportLinks}
      />

      {/* Play vs Free Play Launch Choice Sheet */}
      <GameLaunchSheet
        game={selectedGame}
        user={user}
        currencySymbol={data.settings.currencySymbol}
        busyMode={launchBusyMode}
        errorMsg={launchError}
        onClose={() => {
          setSelectedGame(null);
          setLaunchError('');
        }}
        onSelectMode={handleLaunchMode}
        onGoDeposit={() => {
          setSelectedGame(null);
          setLaunchError('');
          if (!user) {
            setView('login');
          } else {
            setMemberInitialSub('deposit');
            setActiveTab('member');
          }
        }}
        onGoLogin={() => {
          setSelectedGame(null);
          setLaunchError('');
          setView('login');
        }}
        t={t}
      />

      {/* Fullscreen Live Game Launcher Modal */}
      {launchState && (
        <GamePlayerModal
          launchUrl={launchState.launchUrl}
          gameTitle={launchState.gameTitle}
          provider={launchState.provider}
          mode={launchState.mode}
          balance={user?.balance ?? 0}
          currencySymbol={data.settings.currencySymbol}
          onClose={() => {
            const wasReal = launchState.mode === 'real';
            setLaunchState(null);
            if (wasReal) refreshPlayerBalance();
          }}
        />
      )}

      {/* Lightweight Toast */}
      {toast && (
        <div
          role="status"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-[#022021] border border-[#facc15]/60 px-4 py-2.5 text-xs font-semibold text-[#facc15] shadow-xl max-w-[90vw] text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

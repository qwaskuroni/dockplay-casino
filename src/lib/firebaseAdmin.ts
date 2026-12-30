import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AdminOverviewPayload,
  AdminUserItem,
  BannerItem,
  GameApiConfigPublic,
  GameItem,
  MissionItem,
  PaymentMethodItem,
  PromotionItem,
  RewardConfig,
  SiteSettings,
  SupportLinks,
  TransactionItem,
  VipLevelItem,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';

const MAX_STR = (v: unknown, maxLen: number): string => String(v ?? '').trim().slice(0, maxLen);

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '-');
}

export async function bumpPublicDataVersion(partial?: {
  settings?: Partial<SiteSettings>;
  announcement?: string;
  supportLinks?: Partial<SupportLinks>;
  gameApiReady?: boolean;
}): Promise<void> {
  const ref = doc(db, 'public_site', 'config');
  const snap = await getDoc(ref);
  const existing = snap.exists() ? snap.data() : {};
  const nextVersion = Math.floor(Date.now() / 1000);
  await setDoc(ref, {
    siteName: MAX_STR(partial?.settings?.siteName ?? existing.siteName ?? 'dockplay', 64) || 'dockplay',
    currencySymbol: MAX_STR(partial?.settings?.currencySymbol ?? existing.currencySymbol ?? '৳', 8) || '৳',
    defaultLanguage: (partial?.settings?.defaultLanguage ?? existing.defaultLanguage) === 'bn' ? 'bn' : 'en',
    registrationOpen: (partial?.settings?.registrationOpen ?? existing.registrationOpen) !== false,
    maintenanceMode: Boolean(partial?.settings?.maintenanceMode ?? existing.maintenanceMode ?? false),
    announcement: MAX_STR(partial?.announcement ?? existing.announcement ?? '', 600),
    whatsapp: MAX_STR(partial?.supportLinks?.whatsapp ?? existing.whatsapp ?? '', 300),
    facebook: MAX_STR(partial?.supportLinks?.facebook ?? existing.facebook ?? '', 300),
    telegram: MAX_STR(partial?.supportLinks?.telegram ?? existing.telegram ?? '', 300),
    liveChat: MAX_STR(partial?.supportLinks?.liveChat ?? existing.liveChat ?? '', 300),
    gameApiReady: Boolean(partial?.gameApiReady ?? existing.gameApiReady ?? false),
    dataVersion: nextVersion,
    updatedAt: serverTimestamp(),
  });
}

export async function loadCloudAdminSnapshot(): Promise<{
  overview: AdminOverviewPayload;
  users: AdminUserItem[];
  transactions: TransactionItem[];
}> {
  try {
    const [usersSnap, gamesSnap, txSnap, apiSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(200))),
      getDocs(query(collection(db, 'games'), limit(300))),
      getDocs(query(collectionGroup(db, 'transactions'), limit(200))),
      getDoc(doc(db, 'admin_secrets', 'game_api')).catch(() => null),
    ]);

    const usersMap = new Map<string, string>();
    const users: AdminUserItem[] = usersSnap.docs.map((d) => {
      const data = d.data();
      const label = String(data.phone || data.email || d.id.slice(0, 10));
      usersMap.set(d.id, label);
      return {
        id: d.id,
        phone: label,
        balance: Number(data.balance || 0),
        rebateBalance: Number(data.rebateBalance || 0),
        referralCode: String(data.referralCode || ''),
        referredCount: 0,
        status: data.status === 'suspended' ? 'suspended' : 'active',
        createdAt:
          typeof data.createdAt?.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString(),
      };
    });

    const transactions: TransactionItem[] = txSnap.docs
      .map((d) => {
        const data = d.data();
        const ownerId = String(data.ownerId || d.ref.parent.parent?.id || '');
        const createdIso =
          typeof data.createdAt?.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
        return {
          id: d.id,
          userId: ownerId,
          userPhone: usersMap.get(ownerId) || ownerId.slice(0, 10),
          type: (['deposit', 'withdraw', 'adjustment', 'bonus'].includes(data.type)
            ? data.type
            : 'deposit') as TransactionItem['type'],
          amount: Number(data.amount || 0),
          methodName: String(data.methodName || ''),
          accountNumber: String(data.accountNumber || ''),
          trxId: String(data.trxId || ''),
          note: String(data.note || ''),
          status: (['pending', 'approved', 'rejected'].includes(data.status)
            ? data.status
            : 'pending') as TransactionItem['status'],
          createdAt: createdIso,
          updatedAt: createdIso,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const games = gamesSnap.docs.map((d) => d.data() as GameItem);
    const pendingDeposits = transactions.filter((t) => t.type === 'deposit' && t.status === 'pending');
    const pendingWithdrawals = transactions.filter((t) => t.type === 'withdraw' && t.status === 'pending');

    return {
      overview: {
        metrics: {
          totalPlayers: users.length,
          activePlayers: users.filter((u) => u.status === 'active').length,
          totalBalance: users.reduce((sum, u) => sum + u.balance, 0),
          totalGames: games.length,
          activeGames: games.filter((g) => g.active).length,
          pendingDeposits: pendingDeposits.length,
          pendingWithdrawals: pendingWithdrawals.length,
          pendingDepositVolume: pendingDeposits.reduce((s, t) => s + t.amount, 0),
          pendingWithdrawVolume: pendingWithdrawals.reduce((s, t) => s + t.amount, 0),
          gameApiConfigured:
            games.length > 0 ||
            Boolean(apiSnap?.exists() && (apiSnap.data().apiKey || apiSnap.data().embedUrl)),
        },
        recentTransactions: transactions.slice(0, 10),
        auditLogs: [],
      },
      users,
      transactions,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adjustCloudUserBalance(uid: string, delta: number, note: string): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) throw new Error('Player not found.');
    const cur = Number(snap.data().balance || 0);
    const next = Math.max(0, Math.round((cur + delta) * 100) / 100);
    const txId = makeId('tx');
    const batch = writeBatch(db);
    batch.update(userRef, { balance: next, updatedAt: serverTimestamp() });
    batch.set(doc(db, 'users', uid, 'transactions', txId), {
      id: txId,
      ownerId: uid,
      type: 'adjustment',
      amount: Math.max(0.01, Math.abs(delta)),
      methodName: delta >= 0 ? 'Admin Credit' : 'Admin Debit',
      note: MAX_STR(note || 'Balance adjustment', 500),
      status: 'approved',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function setCloudUserStatus(uid: string, status: 'active' | 'suspended'): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), { status, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function decideCloudTransaction(
  tx: TransactionItem,
  decision: 'approved' | 'rejected'
): Promise<void> {
  const txRef = doc(db, 'users', tx.userId, 'transactions', tx.id);
  const userRef = doc(db, 'users', tx.userId);
  try {
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) throw new Error('Player account not found.');
    const batch = writeBatch(db);
    batch.update(txRef, { status: decision, note: MAX_STR(tx.note || decision, 500) });
    if (decision === 'approved') {
      const curBal = Number(userSnap.data().balance || 0);
      if (tx.type === 'deposit') {
        batch.update(userRef, {
          balance: Math.round((curBal + tx.amount) * 100) / 100,
          updatedAt: serverTimestamp(),
        });
      } else if (tx.type === 'withdraw') {
        batch.update(userRef, {
          balance: Math.max(0, Math.round((curBal - tx.amount) * 100) / 100),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${tx.userId}/transactions/${tx.id}`);
  }
}

export async function saveCloudGame(game: Omit<GameItem, 'id' | 'createdAt'> & { id?: string }): Promise<void> {
  const id = game.id ? game.id.replace(/[^a-zA-Z0-9_\-]/g, '-') : makeId('game');
  try {
    await setDoc(doc(db, 'games', id), {
      id,
      gameCode: MAX_STR(game.gameCode || id, 128),
      title: MAX_STR(game.title, 160),
      provider: MAX_STR(game.provider || 'Provider', 120),
      category: ['slots', 'live', 'sports', 'esports', 'poker', 'fish', 'lottery'].includes(game.category)
        ? game.category
        : 'slots',
      thumbnailUrl: MAX_STR(game.thumbnailUrl, 1000),
      directLaunchUrl: MAX_STR(game.directLaunchUrl, 1000),
      isHot: Boolean(game.isHot),
      active: Boolean(game.active),
      source: game.source === 'api' ? 'api' : 'manual',
      createdAt: new Date().toISOString(),
    });
    await bumpPublicDataVersion({ gameApiReady: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `games/${id}`);
  }
}

export async function deleteCloudGame(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'games', id));
    await bumpPublicDataVersion();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `games/${id}`);
  }
}

export async function loadCloudGames(): Promise<GameItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'games'), limit(300)));
    return snap.docs.map((d) => d.data() as GameItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'games');
  }
}

export async function loadCloudContent(): Promise<{
  settings: SiteSettings;
  announcement: string;
  supportLinks: SupportLinks;
  banners: BannerItem[];
  promotions: PromotionItem[];
  missions: MissionItem[];
  vipLevels: VipLevelItem[];
  paymentMethods: PaymentMethodItem[];
}> {
  const safeRead = async <T>(label: string, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, label);
    }
  };
  const [cfgSnap, bSnap, pSnap, mSnap, vSnap, paySnap] = await Promise.all([
    safeRead('public_site/config', () => getDoc(doc(db, 'public_site', 'config'))),
    safeRead('banners', () => getDocs(query(collection(db, 'banners'), limit(50)))),
    safeRead('promotions', () => getDocs(query(collection(db, 'promotions'), limit(50)))),
    safeRead('missions', () => getDocs(query(collection(db, 'missions'), limit(50)))),
    safeRead('vipLevels', () => getDocs(query(collection(db, 'vipLevels'), where('minTurnover', '>=', 0), limit(50)))),
    safeRead('paymentMethods', () => getDocs(query(collection(db, 'paymentMethods'), limit(50)))),
  ]);
  const cfg = cfgSnap.exists() ? cfgSnap.data() : {};
  return {
    settings: {
      siteName: String(cfg.siteName || 'dockplay'),
      currencySymbol: String(cfg.currencySymbol || '৳'),
      defaultLanguage: cfg.defaultLanguage === 'bn' ? 'bn' : 'en',
      registrationOpen: cfg.registrationOpen !== false,
      maintenanceMode: Boolean(cfg.maintenanceMode),
    },
    announcement: String(cfg.announcement || ''),
    supportLinks: {
      whatsapp: String(cfg.whatsapp || ''),
      facebook: String(cfg.facebook || ''),
      telegram: String(cfg.telegram || ''),
      liveChat: String(cfg.liveChat || ''),
    },
    banners: bSnap.docs.map((d) => d.data() as BannerItem).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    promotions: pSnap.docs.map((d) => d.data() as PromotionItem),
    missions: mSnap.docs.map((d) => d.data() as MissionItem),
    vipLevels: vSnap.docs.map((d) => d.data() as VipLevelItem).sort((a, b) => (a.minTurnover ?? 0) - (b.minTurnover ?? 0)),
    paymentMethods: paySnap.docs.map((d) => d.data() as PaymentMethodItem),
  };
}

export async function deleteCloudDoc(colName: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, colName, id));
    await bumpPublicDataVersion();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${colName}/${id}`);
  }
}

export async function saveCloudBanner(b: Omit<BannerItem, 'id' | 'createdAt'>): Promise<void> {
  const id = makeId('banner');
  await setDoc(doc(db, 'banners', id), {
    id,
    title: MAX_STR(b.title || 'Banner', 160),
    imageUrl: MAX_STR(b.imageUrl, 1000),
    targetUrl: MAX_STR(b.targetUrl, 1000),
    order: Math.round(Number(b.order || 0)),
    active: Boolean(b.active),
    createdAt: new Date().toISOString(),
  });
  await bumpPublicDataVersion();
}

export async function saveCloudPromotion(p: Omit<PromotionItem, 'id' | 'createdAt'>): Promise<void> {
  const id = makeId('promo');
  await setDoc(doc(db, 'promotions', id), {
    id,
    title: MAX_STR(p.title, 160),
    description: MAX_STR(p.description, 2000),
    imageUrl: MAX_STR(p.imageUrl, 1000),
    bonusLabel: MAX_STR(p.bonusLabel, 120),
    active: Boolean(p.active),
    createdAt: new Date().toISOString(),
  });
  await bumpPublicDataVersion();
}

export async function saveCloudMission(m: Omit<MissionItem, 'id' | 'createdAt'>): Promise<void> {
  const id = makeId('mission');
  await setDoc(doc(db, 'missions', id), {
    id,
    title: MAX_STR(m.title, 160),
    description: MAX_STR(m.description, 1000),
    rewardAmount: Math.max(0, Number(m.rewardAmount || 0)),
    requirement: MAX_STR(m.requirement, 300),
    active: Boolean(m.active),
    createdAt: new Date().toISOString(),
  });
  await bumpPublicDataVersion();
}

export async function saveCloudVipLevel(v: Omit<VipLevelItem, 'id' | 'createdAt'>): Promise<void> {
  const id = makeId('vip');
  await setDoc(doc(db, 'vipLevels', id), {
    id,
    levelName: MAX_STR(v.levelName, 64),
    minTurnover: Math.max(0, Number(v.minTurnover || 0)),
    rebatePercent: Math.min(100, Math.max(0, Number(v.rebatePercent || 0))),
    upgradeBonus: Math.max(0, Number(v.upgradeBonus || 0)),
    createdAt: new Date().toISOString(),
  });
  await bumpPublicDataVersion();
}

export async function saveCloudPaymentMethod(pm: Omit<PaymentMethodItem, 'id' | 'createdAt'>): Promise<void> {
  const id = makeId('pay');
  await setDoc(doc(db, 'paymentMethods', id), {
    id,
    name: MAX_STR(pm.name, 80) || 'Payment Method',
    type: ['bkash', 'nagad', 'rocket', 'bank', 'usdt', 'other'].includes(pm.type) ? pm.type : 'other',
    accountNumber: MAX_STR(pm.accountNumber, 120),
    accountName: MAX_STR(pm.accountName, 120),
    minAmount: Math.max(0, Number(pm.minAmount || 0)),
    maxAmount: Math.max(Number(pm.minAmount || 0), Number(pm.maxAmount || 0)),
    instructions: MAX_STR(pm.instructions, 1000),
    active: Boolean(pm.active),
    createdAt: new Date().toISOString(),
  });
  await bumpPublicDataVersion();
}

export async function loadCloudRewardsConfig(): Promise<RewardConfig> {
  const empty: RewardConfig = {
    bonusRules: [],
    signInPlan: {
      enabled: false,
      title: 'Daily Check-In',
      minDeposit: 0,
      minBet: 0,
      rules: '',
      days: [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, bonusAmount: 0, extraLabel: '' })),
    },
    rescueRules: [],
    referralMilestones: [],
    promoCodes: [],
  };
  try {
    const snap = await getDoc(doc(db, 'rewards_config', 'main'));
    if (!snap.exists()) return empty;
    const d = snap.data();
    return {
      bonusRules: Array.isArray(d.bonusRules) ? d.bonusRules : [],
      signInPlan: d.signInPlan || empty.signInPlan,
      rescueRules: Array.isArray(d.rescueRules) ? d.rescueRules : [],
      referralMilestones: Array.isArray(d.referralMilestones) ? d.referralMilestones : [],
      promoCodes: Array.isArray(d.publicPromoCodes) ? d.publicPromoCodes.map((p: { id?: string; code?: string; bonusAmount?: number; remainingUses?: number; expiresAt?: string }) => ({
        id: p.id || makeId('promo'),
        code: p.code || '',
        bonusAmount: Number(p.bonusAmount || 0),
        maxUses: Number(p.remainingUses || 100),
        usedCount: 0,
        expiresAt: p.expiresAt || '',
        isPublic: true,
        active: true,
        createdAt: new Date().toISOString(),
      })) : [],
    };
  } catch {
    return empty;
  }
}

export async function saveCloudRewardsConfig(cfg: RewardConfig): Promise<void> {
  const publicPromoCodes = (cfg.promoCodes || [])
    .filter((c) => c.active && c.isPublic)
    .slice(0, 50)
    .map((c) => ({
      id: c.id,
      code: c.code,
      bonusAmount: c.bonusAmount,
      expiresAt: c.expiresAt,
      remainingUses: Math.max(0, c.maxUses - c.usedCount),
    }));
  await setDoc(doc(db, 'rewards_config', 'main'), {
    bonusRules: (cfg.bonusRules || []).slice(0, 50),
    signInPlan: cfg.signInPlan,
    rescueRules: (cfg.rescueRules || []).slice(0, 50),
    referralMilestones: (cfg.referralMilestones || []).slice(0, 50),
    publicPromoCodes,
    updatedAt: serverTimestamp(),
  });
  await bumpPublicDataVersion();
}

export async function getCloudCounts(): Promise<{
  gamesCount: number;
  bannersCount: number;
  promotionsCount: number;
  missionsCount: number;
  vipCount: number;
  paymentCount: number;
}> {
  const [g, b, p, m, v, pay] = await Promise.all([
    getDocs(query(collection(db, 'games'), limit(300))),
    getDocs(query(collection(db, 'banners'), limit(50))),
    getDocs(query(collection(db, 'promotions'), limit(50))),
    getDocs(query(collection(db, 'missions'), limit(50))),
    getDocs(query(collection(db, 'vipLevels'), where('minTurnover', '>=', 0), limit(50))),
    getDocs(query(collection(db, 'paymentMethods'), limit(50))),
  ]);
  await bumpPublicDataVersion();
  return {
    gamesCount: g.size,
    bannersCount: b.size,
    promotionsCount: p.size,
    missionsCount: m.size,
    vipCount: v.size,
    paymentCount: pay.size,
  };
}

function extractEmbedUrlAndOrigin(rawInput: string): { embedUrl: string; embedBaseOrigin: string } {
  const srcMatch = rawInput.match(/src\s*=\s*["']([^"']+)["']/i);
  const extracted = (srcMatch ? srcMatch[1] : rawInput).trim();
  if (!extracted) return { embedUrl: '', embedBaseOrigin: '' };
  let parsed: URL;
  try {
    parsed = new URL(extracted);
  } catch {
    throw new Error('Enter a valid https:// URL or full <iframe> embed snippet.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Embed URL must start with https:// or http://.');
  }
  const preservedUrl = parsed
    .toString()
    .replace(/%7B(game|code|key|lang)%7D/gi, '{$1}')
    .slice(0, 2000);
  return {
    embedUrl: preservedUrl,
    embedBaseOrigin: parsed.origin.slice(0, 300),
  };
}

function mapCloudGameApiPublic(d: Record<string, unknown>): GameApiConfigPublic {
  const apiKey = typeof d.apiKey === 'string' ? d.apiKey : '';
  const secretKey = typeof d.secretKey === 'string' ? d.secretKey : '';
  const embedUrl = typeof d.embedUrl === 'string' ? d.embedUrl : '';
  const embedBaseOrigin = typeof d.embedBaseOrigin === 'string' ? d.embedBaseOrigin : '';
  return {
    providerName: typeof d.providerName === 'string' ? d.providerName : '',
    baseUrl: typeof d.baseUrl === 'string' ? d.baseUrl : '',
    agentCode: typeof d.agentCode === 'string' ? d.agentCode : '',
    gameListEndpoint: typeof d.gameListEndpoint === 'string' && d.gameListEndpoint ? d.gameListEndpoint : '/games',
    launchEndpoint: typeof d.launchEndpoint === 'string' && d.launchEndpoint ? d.launchEndpoint : '/games/launch',
    currency: typeof d.currency === 'string' && d.currency ? d.currency : 'BDT',
    language: typeof d.language === 'string' && d.language ? d.language : 'en',
    apiKeyConfigured: apiKey.length > 0,
    apiKeyLast4: apiKey.length >= 4 ? apiKey.slice(-4) : apiKey,
    secretKeyConfigured: secretKey.length > 0,
    secretKeyLast4: secretKey.length >= 4 ? secretKey.slice(-4) : secretKey,
    embedConfigured: embedUrl.length > 0,
    embedBaseOrigin,
    lastSyncedAt: typeof d.lastSyncedAt === 'string' && d.lastSyncedAt ? d.lastSyncedAt : null,
    lastSyncCount: typeof d.lastSyncCount === 'number' ? d.lastSyncCount : 0,
    lastSyncError: null,
  };
}

export async function loadCloudGameApiConfig(): Promise<GameApiConfigPublic> {
  try {
    const snap = await getDoc(doc(db, 'admin_secrets', 'game_api'));
    return mapCloudGameApiPublic(snap.exists() ? (snap.data() as Record<string, unknown>) : {});
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'admin_secrets/game_api');
  }
}

export async function saveCloudGameApiConfig(patch: {
  providerName?: string;
  apiKey?: string;
  secretKey?: string;
  embedInput?: string;
  clearApiKey?: boolean;
  clearSecretKey?: boolean;
  clearEmbed?: boolean;
  baseUrl?: string;
  agentCode?: string;
  gameListEndpoint?: string;
  launchEndpoint?: string;
  currency?: string;
  language?: string;
}): Promise<GameApiConfigPublic> {
  const ref = doc(db, 'admin_secrets', 'game_api');
  const existingSnap = await getDoc(ref).catch((error) => {
    handleFirestoreError(error, OperationType.GET, 'admin_secrets/game_api');
  });
  const cur = existingSnap.exists() ? (existingSnap.data() as Record<string, unknown>) : {};

  let nextEmbedUrl = typeof cur.embedUrl === 'string' ? cur.embedUrl : '';
  let nextEmbedOrigin = typeof cur.embedBaseOrigin === 'string' ? cur.embedBaseOrigin : '';
  if (patch.clearEmbed) {
    nextEmbedUrl = '';
    nextEmbedOrigin = '';
  } else if (patch.embedInput && patch.embedInput.trim()) {
    const parsed = extractEmbedUrlAndOrigin(patch.embedInput);
    nextEmbedUrl = parsed.embedUrl;
    nextEmbedOrigin = parsed.embedBaseOrigin;
  }

  const nextApiKey = patch.clearApiKey
    ? ''
    : patch.apiKey && patch.apiKey.trim()
      ? MAX_STR(patch.apiKey, 512)
      : typeof cur.apiKey === 'string'
        ? cur.apiKey
        : '';

  const nextSecretKey = patch.clearSecretKey
    ? ''
    : patch.secretKey && patch.secretKey.trim()
      ? MAX_STR(patch.secretKey, 512)
      : typeof cur.secretKey === 'string'
        ? cur.secretKey
        : '';

  const payload = {
    providerName: MAX_STR(patch.providerName ?? cur.providerName ?? '', 120),
    apiKey: nextApiKey,
    secretKey: nextSecretKey,
    embedUrl: nextEmbedUrl,
    embedBaseOrigin: nextEmbedOrigin,
    baseUrl: MAX_STR(patch.baseUrl ?? cur.baseUrl ?? '', 500),
    agentCode: MAX_STR(patch.agentCode ?? cur.agentCode ?? '', 120),
    gameListEndpoint: MAX_STR(patch.gameListEndpoint ?? cur.gameListEndpoint ?? '/games', 200) || '/games',
    launchEndpoint: MAX_STR(patch.launchEndpoint ?? cur.launchEndpoint ?? '/games/launch', 200) || '/games/launch',
    currency: MAX_STR(patch.currency ?? cur.currency ?? 'BDT', 16) || 'BDT',
    language: MAX_STR(patch.language ?? cur.language ?? 'en', 16) || 'en',
    lastSyncedAt: typeof cur.lastSyncedAt === 'string' ? cur.lastSyncedAt : '',
    lastSyncCount: typeof cur.lastSyncCount === 'number' ? Math.max(0, Math.round(cur.lastSyncCount)) : 0,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    await bumpPublicDataVersion({ gameApiReady: Boolean(nextApiKey || nextEmbedUrl) });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'admin_secrets/game_api');
  }

  return mapCloudGameApiPublic(payload);
}

export async function testCloudGameApiConnection(): Promise<{ ok: boolean; message: string }> {
  const snap = await getDoc(doc(db, 'admin_secrets', 'game_api'));
  if (!snap.exists()) {
    throw new Error('Save your API Key or Embed URL first.');
  }
  const d = snap.data();
  const hasKey = Boolean(d.apiKey);
  const hasEmbed = Boolean(d.embedUrl);
  if (!hasKey && !hasEmbed) {
    throw new Error('Save your API Key or Embed URL first.');
  }
  const parts: string[] = [];
  if (hasKey) parts.push('API Key saved securely (admin-only)');
  if (hasEmbed) parts.push(`Embed origin ready (${String(d.embedBaseOrigin || 'configured')})`);
  return {
    ok: true,
    message: `${parts.join(' · ')}. Use "Quick Import Games" or "Games → Add Game" to publish games live to players.`,
  };
}

export async function quickImportCloudGames(input: {
  gameCodes: string;
  providerName: string;
  category: GameItem['category'];
}): Promise<{ added: number; skipped: number; total: number; config: GameApiConfigPublic }> {
  const codes = input.gameCodes
    .split(/[\n,]+/)
    .map((c) => c.trim())
    .filter(Boolean);
  if (codes.length === 0) {
    throw new Error('Enter at least one game code (e.g. super-ace).');
  }

  const [existingSnap, apiSnap] = await Promise.all([
    getDocs(query(collection(db, 'games'), limit(300))),
    getDoc(doc(db, 'admin_secrets', 'game_api')).catch(() => null),
  ]);

  const existingCodes = new Set(
    existingSnap.docs.map((d) => String(d.data().gameCode || '').toLowerCase())
  );
  const apiData = apiSnap?.exists() ? (apiSnap.data() as Record<string, unknown>) : {};
  const embedTemplate = typeof apiData.embedUrl === 'string' ? apiData.embedUrl : '';
  const provider = MAX_STR(input.providerName || apiData.providerName || 'Provider', 120) || 'Provider';
  const category = ['slots', 'live', 'sports', 'esports', 'poker', 'fish', 'lottery'].includes(input.category)
    ? input.category
    : 'slots';

  const batch = writeBatch(db);
  let added = 0;
  let skipped = 0;
  const nowIso = new Date().toISOString();

  for (const code of codes.slice(0, 100)) {
    if (existingCodes.has(code.toLowerCase())) {
      skipped += 1;
      continue;
    }
    const id = makeId('gm');
    const title = code
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .trim() || code;
    let directLaunchUrl = '';
    if (embedTemplate) {
      directLaunchUrl = embedTemplate
        .replace(/\{game\}/gi, encodeURIComponent(code))
        .replace(/\{code\}/gi, encodeURIComponent(code))
        .replace(/\{key\}/gi, encodeURIComponent(String(apiData.apiKey || '')))
        .replace(/\{lang\}/gi, encodeURIComponent(String(apiData.language || 'en')));
    }
    batch.set(doc(db, 'games', id), {
      id,
      gameCode: MAX_STR(code, 128),
      title: MAX_STR(title, 160),
      provider,
      category,
      thumbnailUrl: '',
      directLaunchUrl: MAX_STR(directLaunchUrl, 1000),
      isHot: true,
      active: true,
      source: 'api',
      createdAt: nowIso,
    });
    existingCodes.add(code.toLowerCase());
    added += 1;
  }

  if (added > 0) {
    await batch.commit();
  }

  const nextLastSyncedAt = nowIso;
  const updatedApiPayload = {
    providerName: MAX_STR(apiData.providerName ?? '', 120),
    apiKey: MAX_STR(apiData.apiKey ?? '', 512),
    secretKey: MAX_STR(apiData.secretKey ?? '', 512),
    embedUrl: MAX_STR(apiData.embedUrl ?? '', 2000),
    embedBaseOrigin: MAX_STR(apiData.embedBaseOrigin ?? '', 300),
    baseUrl: MAX_STR(apiData.baseUrl ?? '', 500),
    agentCode: MAX_STR(apiData.agentCode ?? '', 120),
    gameListEndpoint: MAX_STR(apiData.gameListEndpoint ?? '/games', 200) || '/games',
    launchEndpoint: MAX_STR(apiData.launchEndpoint ?? '/games/launch', 200) || '/games/launch',
    currency: MAX_STR(apiData.currency ?? 'BDT', 16) || 'BDT',
    language: MAX_STR(apiData.language ?? 'en', 16) || 'en',
    lastSyncedAt: nextLastSyncedAt,
    lastSyncCount: added,
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'admin_secrets', 'game_api'), updatedApiPayload);
  await bumpPublicDataVersion({ gameApiReady: true });

  return {
    added,
    skipped,
    total: existingSnap.size + added,
    config: mapCloudGameApiPublic(updatedApiPayload),
  };
}

const VERIFIED_DEMOSLOT_GAMES: Array<{
  slug: string;
  name: string;
  provider: string;
  thumb: string;
}> = [
  {
    slug: 'sweet-bonanza',
    name: 'Sweet Bonanza',
    provider: 'Pragmatic Play',
    thumb: 'https://www.demoslot.com/wp-content/uploads/demoslot-embed/thumbs/pragmatic-play/sweet-bonanza-8506cded-s.webp',
  },
  {
    slug: 'gates-of-olympus',
    name: 'Gates of Olympus',
    provider: 'Pragmatic Play',
    thumb: 'https://www.demoslot.com/wp-content/uploads/demoslot-embed/thumbs/pragmatic-play/gates-of-olympus-uaf0b1c8b-s.webp',
  },
  {
    slug: 'big-bass-bonanza',
    name: 'Big Bass Bonanza',
    provider: 'Pragmatic Play',
    thumb: 'https://www.demoslot.com/wp-content/uploads/demoslot-embed/thumbs/pragmatic-play/big-bass-bonanza-2bfa7da7-s.webp',
  },
  {
    slug: 'sugar-rush',
    name: 'Sugar Rush',
    provider: 'Pragmatic Play',
    thumb: 'https://www.demoslot.com/wp-content/uploads/demoslot-embed/thumbs/pragmatic-play/sugar-rush-b91d9d26-s.webp',
  },
  {
    slug: 'starlight-princess',
    name: 'Starlight Princess',
    provider: 'Pragmatic Play',
    thumb: 'https://www.demoslot.com/wp-content/uploads/demoslot-embed/thumbs/pragmatic-play/starlight-princess-u7fb91555-s.webp',
  },
  {
    slug: 'wanted-dead-or-a-wild',
    name: 'Wanted Dead Or a Wild',
    provider: 'Hacksaw Gaming',
    thumb: 'https://www.demoslot.com/wp-content/uploads/demoslot-embed/thumbs/hacksaw-gaming/wanted-dead-or-a-wild-uda682f36-s.webp',
  },
  {
    slug: 'the-dog-house',
    name: 'The Dog House',
    provider: 'Pragmatic Play',
    thumb: 'https://www.demoslot.com/wp-content/uploads/demoslot-embed/thumbs/pragmatic-play/the-dog-house-8d2eba79-s.webp',
  },
  {
    slug: 'book-of-dead',
    name: 'Book of Dead',
    provider: "Play'n GO",
    thumb: 'https://www.demoslot.com/wp-content/uploads/demoslot-embed/thumbs/playn-go/book-of-dead-uf211909b-s.webp',
  },
];

export async function setupDemoSlotInCloud(rawApiKey?: string): Promise<{
  added: number;
  updated: number;
  total: number;
  config: GameApiConfigPublic;
}> {
  const ref = doc(db, 'admin_secrets', 'game_api');
  const [apiSnap, existingSnap] = await Promise.all([
    getDoc(ref).catch(() => null),
    getDocs(query(collection(db, 'games'), limit(300))),
  ]);
  const cur = apiSnap?.exists() ? (apiSnap.data() as Record<string, unknown>) : {};
  const finalKey = MAX_STR(rawApiKey || cur.apiKey || '', 512);
  if (!finalKey) {
    throw new Error('Paste your DemoSlot Partner Key (dsk_...) in the API Key field first.');
  }

  const embedTemplate = 'https://www.demoslot.com/embed/{game}/?key={key}&lang={lang}';
  const bySlug = new Map<string, string>();
  for (const d of existingSnap.docs) {
    const code = String(d.data().gameCode || '').toLowerCase();
    if (code) bySlug.set(code, d.id);
  }

  const batch = writeBatch(db);
  const nowIso = new Date().toISOString();
  let added = 0;
  let updated = 0;

  for (const item of VERIFIED_DEMOSLOT_GAMES) {
    const launchUrl = embedTemplate
      .replace('{game}', encodeURIComponent(item.slug))
      .replace('{key}', encodeURIComponent(finalKey))
      .replace('{lang}', 'en');
    const existingId = bySlug.get(item.slug.toLowerCase());
    const id = existingId || makeId('gm');
    batch.set(doc(db, 'games', id), {
      id,
      gameCode: item.slug,
      title: item.name,
      provider: item.provider,
      category: 'slots',
      thumbnailUrl: item.thumb,
      directLaunchUrl: launchUrl,
      isHot: true,
      active: true,
      source: 'api',
      createdAt: nowIso,
    });
    if (existingId) updated += 1;
    else added += 1;
  }

  await batch.commit();

  const updatedApiPayload = {
    providerName: 'DemoSlot',
    apiKey: finalKey,
    secretKey: MAX_STR(cur.secretKey ?? '', 512),
    embedUrl: embedTemplate,
    embedBaseOrigin: 'https://www.demoslot.com',
    baseUrl: 'https://www.demoslot.com/api/v1',
    agentCode: MAX_STR(cur.agentCode ?? '', 120),
    gameListEndpoint: '/games',
    launchEndpoint: '/games/launch',
    currency: MAX_STR(cur.currency ?? 'BDT', 16) || 'BDT',
    language: 'en',
    lastSyncedAt: nowIso,
    lastSyncCount: added + updated,
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, updatedApiPayload);
  await bumpPublicDataVersion({ gameApiReady: true });

  return {
    added,
    updated,
    total: existingSnap.size + added,
    config: mapCloudGameApiPublic(updatedApiPayload),
  };
}

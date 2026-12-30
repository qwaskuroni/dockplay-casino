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
    const [usersSnap, gamesSnap, txSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(200))),
      getDocs(query(collection(db, 'games'), limit(300))),
      getDocs(query(collectionGroup(db, 'transactions'), limit(200))),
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
          gameApiConfigured: games.length > 0,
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

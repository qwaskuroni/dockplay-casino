import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AuthUser,
  BannerItem,
  BonusRuleItem,
  GameItem,
  MissionItem,
  PaymentMethodItem,
  PromotionItem,
  PublicBootstrapPayload,
  PublicPromoCodeItem,
  ReferralMilestoneItem,
  RescueFundRuleItem,
  SignInPlan,
  VipLevelItem,
} from '../types';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';

const MAX_STR = (v: unknown, maxLen: number): string => String(v ?? '').trim().slice(0, maxLen);

const SAFE_ID = (raw: string, fallbackPrefix: string): string => {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}-${Date.now()}`;
};

export interface FirestoreRewardsSnapshot {
  bonusRules: BonusRuleItem[];
  signInPlan: SignInPlan;
  rescueRules: RescueFundRuleItem[];
  referralMilestones: ReferralMilestoneItem[];
  publicPromoCodes: PublicPromoCodeItem[];
}

export interface CloudPublishBundle {
  bootstrap: PublicBootstrapPayload;
  rewards: FirestoreRewardsSnapshot;
}

export interface PublicSiteConfigDoc {
  siteName: string;
  currencySymbol: string;
  defaultLanguage: 'en' | 'bn';
  registrationOpen: boolean;
  maintenanceMode: boolean;
  announcement: string;
  whatsapp: string;
  facebook: string;
  telegram: string;
  liveChat: string;
  gameApiReady: boolean;
  dataVersion: number;
}

export async function fetchPublicBootstrapFromFirestore(): Promise<{
  payload: PublicBootstrapPayload | null;
  dataVersion: number;
}> {
  try {
    const configRef = doc(db, 'public_site', 'config');
    const configSnap = await getDoc(configRef);
    if (!configSnap.exists()) {
      return { payload: null, dataVersion: 0 };
    }
    const cfg = configSnap.data() as PublicSiteConfigDoc;

    const [gamesSnap, bannersSnap, promosSnap, missionsSnap, vipSnap, paySnap] = await Promise.all([
      getDocs(query(collection(db, 'games'), where('active', '==', true), limit(200))),
      getDocs(query(collection(db, 'banners'), where('active', '==', true), limit(30))),
      getDocs(query(collection(db, 'promotions'), where('active', '==', true), limit(50))),
      getDocs(query(collection(db, 'missions'), where('active', '==', true), limit(50))),
      getDocs(query(collection(db, 'vipLevels'), where('minTurnover', '>=', 0), limit(30))),
      getDocs(query(collection(db, 'paymentMethods'), where('active', '==', true), limit(30))),
    ]);

    const games = gamesSnap.docs.map((d) => d.data() as GameItem);
    const banners = bannersSnap.docs
      .map((d) => d.data() as BannerItem)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const promotions = promosSnap.docs.map((d) => d.data() as PromotionItem);
    const missions = missionsSnap.docs.map((d) => d.data() as MissionItem);
    const vipLevels = vipSnap.docs
      .map((d) => d.data() as VipLevelItem)
      .sort((a, b) => (a.minTurnover ?? 0) - (b.minTurnover ?? 0));
    const paymentMethods = paySnap.docs.map((d) => d.data() as PaymentMethodItem);

    return {
      dataVersion: typeof cfg.dataVersion === 'number' ? cfg.dataVersion : 1,
      payload: {
        settings: {
          siteName: cfg.siteName || 'dockplay',
          currencySymbol: cfg.currencySymbol || '৳',
          defaultLanguage: cfg.defaultLanguage === 'bn' ? 'bn' : 'en',
          registrationOpen: cfg.registrationOpen !== false,
          maintenanceMode: Boolean(cfg.maintenanceMode),
        },
        announcement: cfg.announcement || '',
        banners,
        games,
        promotions,
        missions,
        vipLevels,
        paymentMethods,
        supportLinks: {
          whatsapp: cfg.whatsapp || '',
          facebook: cfg.facebook || '',
          telegram: cfg.telegram || '',
          liveChat: cfg.liveChat || '',
        },
        gameApiReady: Boolean(cfg.gameApiReady),
      },
    };
  } catch (error) {
    console.warn('Firestore public load warning:', error instanceof Error ? error.message : String(error));
    return { payload: null, dataVersion: 0 };
  }
}

export async function fetchRewardsConfigFromFirestore(): Promise<FirestoreRewardsSnapshot | null> {
  try {
    const snap = await getDoc(doc(db, 'rewards_config', 'main'));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<FirestoreRewardsSnapshot>;
    return {
      bonusRules: Array.isArray(data.bonusRules) ? data.bonusRules : [],
      signInPlan: data.signInPlan ?? {
        enabled: false,
        title: 'Daily Check-In',
        minDeposit: 0,
        minBet: 0,
        rules: '',
        days: [],
      },
      rescueRules: Array.isArray(data.rescueRules) ? data.rescueRules : [],
      referralMilestones: Array.isArray(data.referralMilestones) ? data.referralMilestones : [],
      publicPromoCodes: Array.isArray(data.publicPromoCodes) ? data.publicPromoCodes : [],
    };
  } catch {
    return null;
  }
}

export function subscribePublicSiteVersion(onVersionChange: (version: number) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'public_site', 'config'),
    (snap) => {
      if (snap.exists()) {
        const v = snap.data()?.dataVersion;
        if (typeof v === 'number') onVersionChange(v);
      }
    },
    (error) => {
      console.warn('Firestore live listener warning:', error.message);
    }
  );
}

export async function signInWithGoogleFirebase(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await fbSignOut(auth);
}

export async function checkIsFirestoreAdmin(): Promise<boolean> {
  if (!auth.currentUser) return false;
  try {
    await getDoc(doc(db, 'admin_access', 'check'));
    return true;
  } catch {
    return false;
  }
}

function phoneToSyntheticEmail(phone: string): string {
  const cleaned = phone.replace(/[^\d]/g, '');
  if (cleaned.length < 7) {
    throw new Error('Please enter a valid phone number.');
  }
  return `${cleaned}@dockplay.app`;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/email-already-in-use') {
    return 'This phone number is already registered. Please login instead.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect phone number or password.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Enable "Email/Password" in Firebase Console → Authentication → Sign-in method (no OTP required).';
  }
  const msg = err instanceof Error ? err.message : '';
  if (code === 'auth/internal-error' && msg.includes('DB_TIMEOUT')) {
    return 'Your browser storage took too long to respond. Please refresh the page and try again.';
  }
  return msg || 'Authentication failed.';
}

export async function registerWithPhoneNoOtp(phone: string, password: string): Promise<{
  token: string;
  user: AuthUser;
}> {
  const email = phoneToSyntheticEmail(phone);
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const fbUser = cred.user;
    const cleanPhone = phone.replace(/[^\d+]/g, '').slice(0, 40);
    const shortCode = fbUser.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();
    const nowIso = new Date().toISOString();
    await setDoc(doc(db, 'users', fbUser.uid), {
      uid: fbUser.uid,
      email: MAX_STR(email, 200),
      phone: MAX_STR(cleanPhone, 40),
      nickname: MAX_STR(cleanPhone || 'Player', 80),
      role: 'user',
      balance: 0,
      rebateBalance: 0,
      referralCode: shortCode || 'MEMBER',
      vipLevel: 'VIP1',
      favorites: [],
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const token = await fbUser.getIdToken();
    return {
      token,
      user: {
        id: fbUser.uid,
        phone: cleanPhone,
        role: 'user',
        balance: 0,
        rebateBalance: 0,
        referralCode: shortCode || 'MEMBER',
        favorites: [],
        vipLevel: 'VIP1',
        status: 'active',
        createdAt: nowIso,
        nickname: cleanPhone,
        email,
      },
    };
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function loginWithPhoneNoOtp(phone: string, password: string): Promise<{
  token: string;
  user: AuthUser;
}> {
  const email = phoneToSyntheticEmail(phone);
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const profile = await ensureFirestorePlayerProfile(cred.user);
    const token = await cred.user.getIdToken();
    return { token, user: profile };
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function ensureFirestorePlayerProfile(fbUser: User): Promise<AuthUser> {
  const path = `users/${fbUser.uid}`;
  const ref = doc(db, 'users', fbUser.uid);
  const nowIso = new Date().toISOString();
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const shortCode = fbUser.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();
      const newProfile = {
        uid: fbUser.uid,
        email: MAX_STR(fbUser.email, 200),
        phone: MAX_STR(fbUser.phoneNumber || '', 40),
        nickname: MAX_STR(fbUser.displayName || 'Player', 80),
        role: 'user' as const,
        balance: 0,
        rebateBalance: 0,
        referralCode: shortCode || 'MEMBER',
        vipLevel: 'VIP1',
        favorites: [] as string[],
        status: 'active' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, newProfile);
      return {
        id: fbUser.uid,
        phone: fbUser.email || fbUser.uid.slice(0, 10),
        role: 'user',
        balance: 0,
        rebateBalance: 0,
        referralCode: newProfile.referralCode,
        favorites: [],
        vipLevel: 'VIP1',
        status: 'active',
        createdAt: nowIso,
        nickname: newProfile.nickname,
        email: newProfile.email,
      };
    }
    const data = snap.data();
    return {
      id: fbUser.uid,
      phone: String(data.phone || data.email || fbUser.uid.slice(0, 10)),
      role: 'user',
      balance: Number(data.balance || 0),
      rebateBalance: Number(data.rebateBalance || 0),
      referralCode: String(data.referralCode || ''),
      favorites: Array.isArray(data.favorites) ? data.favorites.slice(0, 200) : [],
      vipLevel: String(data.vipLevel || 'VIP1'),
      status: data.status === 'suspended' ? 'suspended' : 'active',
      createdAt:
        typeof data.createdAt?.toDate === 'function'
          ? data.createdAt.toDate().toISOString()
          : nowIso,
      nickname: String(data.nickname || fbUser.displayName || ''),
      email: String(data.email || fbUser.email || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishFullSiteToFirestore(bundle: CloudPublishBundle): Promise<{
  gamesCount: number;
  bannersCount: number;
  promotionsCount: number;
  missionsCount: number;
  vipCount: number;
  paymentCount: number;
  dataVersion: number;
}> {
  if (!auth.currentUser) {
    throw new Error('Please connect your Admin Google account first.');
  }
  const nowVersion = Math.floor(Date.now() / 1000);
  const b = bundle.bootstrap;

  try {
    // 1. Public site config
    await setDoc(doc(db, 'public_site', 'config'), {
      siteName: MAX_STR(b.settings.siteName || 'dockplay', 64),
      currencySymbol: MAX_STR(b.settings.currencySymbol || '৳', 8),
      defaultLanguage: b.settings.defaultLanguage === 'bn' ? 'bn' : 'en',
      registrationOpen: Boolean(b.settings.registrationOpen),
      maintenanceMode: Boolean(b.settings.maintenanceMode),
      announcement: MAX_STR(b.announcement, 600),
      whatsapp: MAX_STR(b.supportLinks.whatsapp, 300),
      facebook: MAX_STR(b.supportLinks.facebook, 300),
      telegram: MAX_STR(b.supportLinks.telegram, 300),
      liveChat: MAX_STR(b.supportLinks.liveChat, 300),
      gameApiReady: Boolean(b.gameApiReady),
      dataVersion: nowVersion,
      updatedAt: serverTimestamp(),
    });

    // 2. Rewards config
    await setDoc(doc(db, 'rewards_config', 'main'), {
      bonusRules: (bundle.rewards.bonusRules || []).slice(0, 50),
      signInPlan: bundle.rewards.signInPlan || {
        enabled: false,
        title: 'Daily Check-In',
        minDeposit: 0,
        minBet: 0,
        rules: '',
        days: [],
      },
      rescueRules: (bundle.rewards.rescueRules || []).slice(0, 50),
      referralMilestones: (bundle.rewards.referralMilestones || []).slice(0, 50),
      publicPromoCodes: (bundle.rewards.publicPromoCodes || []).slice(0, 50),
      updatedAt: serverTimestamp(),
    });

    // 3. Batch sync collections (clear deleted items & write current ones)
    const syncCollection = async <T extends { id: string }>(
      colName: string,
      items: T[],
      mapItem: (item: T) => Record<string, unknown>
    ) => {
      const existingSnap = await getDocs(query(collection(db, colName), limit(500)));
      const nextIds = new Set(items.map((it) => SAFE_ID(it.id, colName)));
      const batch = writeBatch(db);
      let ops = 0;

      for (const oldDoc of existingSnap.docs) {
        if (!nextIds.has(oldDoc.id)) {
          batch.delete(oldDoc.ref);
          ops++;
        }
      }
      for (const item of items.slice(0, 300)) {
        const cleanId = SAFE_ID(item.id, colName);
        batch.set(doc(db, colName, cleanId), { ...mapItem(item), id: cleanId });
        ops++;
      }
      if (ops > 0) {
        await batch.commit();
      }
    };

    const nowIso = new Date().toISOString();

    await syncCollection('games', b.games, (g) => ({
      gameCode: MAX_STR(g.gameCode || g.id, 128),
      title: MAX_STR(g.title || 'Game', 160),
      provider: MAX_STR(g.provider || 'Provider', 120),
      category: ['slots', 'live', 'sports', 'esports', 'poker', 'fish', 'lottery'].includes(g.category)
        ? g.category
        : 'slots',
      thumbnailUrl: MAX_STR(g.thumbnailUrl, 1000),
      directLaunchUrl: MAX_STR(g.directLaunchUrl, 1000),
      isHot: Boolean(g.isHot),
      active: Boolean(g.active),
      source: g.source === 'api' ? 'api' : 'manual',
      createdAt: MAX_STR(g.createdAt || nowIso, 64),
    }));

    await syncCollection('banners', b.banners, (bn) => ({
      title: MAX_STR(bn.title || 'Banner', 160),
      imageUrl: MAX_STR(bn.imageUrl || 'https://example.com', 1000),
      targetUrl: MAX_STR(bn.targetUrl, 1000),
      order: Math.round(Number(bn.order || 0)),
      active: Boolean(bn.active),
      createdAt: MAX_STR(bn.createdAt || nowIso, 64),
    }));

    await syncCollection('promotions', b.promotions, (p) => ({
      title: MAX_STR(p.title || 'Promotion', 160),
      description: MAX_STR(p.description, 2000),
      imageUrl: MAX_STR(p.imageUrl, 1000),
      bonusLabel: MAX_STR(p.bonusLabel, 120),
      active: Boolean(p.active),
      createdAt: MAX_STR(p.createdAt || nowIso, 64),
    }));

    await syncCollection('missions', b.missions, (m) => ({
      title: MAX_STR(m.title || 'Mission', 160),
      description: MAX_STR(m.description, 1000),
      rewardAmount: Math.max(0, Number(m.rewardAmount || 0)),
      requirement: MAX_STR(m.requirement, 300),
      active: Boolean(m.active),
      createdAt: MAX_STR(m.createdAt || nowIso, 64),
    }));

    await syncCollection('vipLevels', b.vipLevels, (v) => ({
      levelName: MAX_STR(v.levelName || 'VIP', 64),
      minTurnover: Math.max(0, Number(v.minTurnover || 0)),
      rebatePercent: Math.min(100, Math.max(0, Number(v.rebatePercent || 0))),
      upgradeBonus: Math.max(0, Number(v.upgradeBonus || 0)),
      createdAt: MAX_STR(v.createdAt || nowIso, 64),
    }));

    await syncCollection('paymentMethods', b.paymentMethods, (pm) => ({
      name: MAX_STR(pm.name || 'Method', 80),
      type: ['bkash', 'nagad', 'rocket', 'bank', 'usdt', 'other'].includes(pm.type) ? pm.type : 'other',
      accountNumber: MAX_STR(pm.accountNumber, 120),
      accountName: MAX_STR(pm.accountName, 120),
      minAmount: Math.max(0, Number(pm.minAmount || 0)),
      maxAmount: Math.max(Number(pm.minAmount || 0), Number(pm.maxAmount || 0)),
      instructions: MAX_STR(pm.instructions, 1000),
      active: Boolean(pm.active),
      createdAt: MAX_STR(pm.createdAt || nowIso, 64),
    }));

    return {
      gamesCount: b.games.length,
      bannersCount: b.banners.length,
      promotionsCount: b.promotions.length,
      missionsCount: b.missions.length,
      vipCount: b.vipLevels.length,
      paymentCount: b.paymentMethods.length,
      dataVersion: nowVersion,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'public_site/config');
  }
}

export async function toggleFavoriteInFirestore(uid: string, current: string[], gameId: string): Promise<string[]> {
  const path = `users/${uid}`;
  const set = new Set(current);
  if (set.has(gameId)) set.delete(gameId);
  else set.add(gameId);
  const next = Array.from(set).slice(0, 200);
  try {
    await setDoc(
      doc(db, 'users', uid),
      { favorites: next, updatedAt: serverTimestamp() },
      { merge: true }
    );
    return next;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

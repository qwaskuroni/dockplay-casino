import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditLogItem,
  BannerItem,
  GameApiConfigPublic,
  GameItem,
  LinkedWalletItem,
  MemberMessageItem,
  MissionItem,
  PaymentMethodItem,
  PromotionItem,
  RewardConfig,
  SiteSettings,
  SuggestionItem,
  SupportLinks,
  TransactionItem,
  VipLevelItem,
} from '../src/types.ts';
import { createId, hashPassword, maskSecret } from './security.ts';

export interface StoredUser {
  id: string;
  phone: string;
  passwordHash: string;
  balance: number;
  rebateBalance: number;
  referralCode: string;
  referredBy: string | null;
  favorites: string[];
  vipLevel: string;
  status: 'active' | 'suspended';
  createdAt: string;
  nickname?: string;
  realName?: string;
  facebook?: string;
  google?: string;
  whatsapp?: string;
  email?: string;
  transactionPasswordHash?: string;
  linkedWallets?: LinkedWalletItem[];
  claimedBonusIds?: string[];
  claimedMilestoneIds?: string[];
  claimedRescueKeys?: string[];
  redeemedPromoCodes?: string[];
  signInStreak?: number;
  lastSignInDate?: string;
  signInTotalBonus?: number;
}

export interface StoredAdmin {
  phone: string;
  passwordHash: string;
  updatedAt: string;
}

export interface StoredGameApiConfig {
  providerName: string;
  baseUrl: string;
  agentCode: string;
  apiKey: string;
  secretKey: string;
  gameListEndpoint: string;
  launchEndpoint: string;
  currency: string;
  language: string;
  embedUrlTemplate: string;
  lastSyncedAt: string | null;
  lastSyncCount: number;
  lastSyncError: string | null;
}

export interface StoreSchema {
  admin: StoredAdmin;
  settings: SiteSettings;
  announcement: string;
  supportLinks: SupportLinks;
  gameApi: StoredGameApiConfig;
  users: StoredUser[];
  games: GameItem[];
  banners: BannerItem[];
  promotions: PromotionItem[];
  missions: MissionItem[];
  vipLevels: VipLevelItem[];
  paymentMethods: PaymentMethodItem[];
  transactions: TransactionItem[];
  messages: MemberMessageItem[];
  suggestions: SuggestionItem[];
  rewards: RewardConfig;
  auditLogs: AuditLogItem[];
}

export function createDefaultRewards(): RewardConfig {
  return {
    bonusRules: [],
    signInPlan: {
      enabled: false,
      title: 'Daily Check-In',
      minDeposit: 0,
      minBet: 0,
      rules: '',
      days: [
        { day: 1, bonusAmount: 0, extraLabel: '' },
        { day: 2, bonusAmount: 0, extraLabel: '' },
        { day: 3, bonusAmount: 0, extraLabel: '' },
        { day: 4, bonusAmount: 0, extraLabel: '' },
        { day: 5, bonusAmount: 0, extraLabel: '' },
        { day: 6, bonusAmount: 0, extraLabel: '' },
        { day: 7, bonusAmount: 0, extraLabel: '' },
      ],
    },
    rescueRules: [],
    referralMilestones: [],
    promoCodes: [],
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'dockplay-store.json');

function createEmptyStore(): StoreSchema {
  const adminPhone = (process.env.ADMIN_PHONE || '018894116022').trim();
  const initialAdminSecret = process.env.ADMIN_PASSWORD || 'Waskuroni';
  return {
    admin: {
      phone: adminPhone,
      passwordHash: hashPassword(initialAdminSecret),
      updatedAt: new Date().toISOString(),
    },
    settings: {
      siteName: 'dockplay',
      currencySymbol: '৳',
      defaultLanguage: 'en',
      registrationOpen: true,
      maintenanceMode: false,
    },
    announcement: '',
    supportLinks: {
      whatsapp: '',
      facebook: '',
      telegram: '',
      liveChat: '',
    },
    gameApi: {
      providerName: '',
      baseUrl: '',
      agentCode: '',
      apiKey: '',
      secretKey: '',
      gameListEndpoint: '/games',
      launchEndpoint: '/games/launch',
      currency: 'BDT',
      language: 'en',
      embedUrlTemplate: '',
      lastSyncedAt: null,
      lastSyncCount: 0,
      lastSyncError: null,
    },
    users: [],
    games: [],
    banners: [],
    promotions: [],
    missions: [],
    vipLevels: [],
    paymentMethods: [],
    transactions: [],
    messages: [],
    suggestions: [],
    rewards: createDefaultRewards(),
    auditLogs: [],
  };
}

let cachedStore: StoreSchema | null = null;

export function loadStore(): StoreSchema {
  if (cachedStore) return cachedStore;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as StoreSchema;
      if (parsed && parsed.admin && Array.isArray(parsed.users) && Array.isArray(parsed.games)) {
        // Keep admin phone aligned with environment override or configured default
        const expectedAdminPhone = (process.env.ADMIN_PHONE || '018894116022').trim();
        if (parsed.admin.phone !== expectedAdminPhone) {
          parsed.admin.phone = expectedAdminPhone;
          saveStore(parsed);
        }
        if (typeof parsed.gameApi.embedUrlTemplate !== 'string') {
          parsed.gameApi.embedUrlTemplate = '';
        }
        if (!Array.isArray(parsed.messages)) {
          parsed.messages = [];
        }
        if (!Array.isArray(parsed.suggestions)) {
          parsed.suggestions = [];
        }
        if (!parsed.rewards || typeof parsed.rewards !== 'object') {
          parsed.rewards = createDefaultRewards();
        } else {
          if (!Array.isArray(parsed.rewards.bonusRules)) parsed.rewards.bonusRules = [];
          if (!Array.isArray(parsed.rewards.rescueRules)) parsed.rewards.rescueRules = [];
          if (!Array.isArray(parsed.rewards.referralMilestones)) parsed.rewards.referralMilestones = [];
          if (!Array.isArray(parsed.rewards.promoCodes)) parsed.rewards.promoCodes = [];
          if (!parsed.rewards.signInPlan) parsed.rewards.signInPlan = createDefaultRewards().signInPlan;
        }
        cachedStore = parsed;
        return cachedStore;
      }
    } catch {
      // Fall through to clean store
    }
  }
  cachedStore = createEmptyStore();
  saveStore(cachedStore);
  return cachedStore;
}

export function saveStore(store: StoreSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
  cachedStore = store;
}

export function appendAuditLog(store: StoreSchema, action: string, detail: string): void {
  store.auditLogs.unshift({
    id: createId('log'),
    action,
    detail,
    createdAt: new Date().toISOString(),
  });
  if (store.auditLogs.length > 200) {
    store.auditLogs.length = 200;
  }
}

export function toPublicGameApiConfig(config: StoredGameApiConfig): GameApiConfigPublic {
  return {
    providerName: config.providerName,
    baseUrl: config.baseUrl,
    agentCode: config.agentCode,
    gameListEndpoint: config.gameListEndpoint,
    launchEndpoint: config.launchEndpoint,
    currency: config.currency,
    language: config.language,
    apiKeyConfigured: Boolean(config.apiKey),
    apiKeyLast4: maskSecret(config.apiKey),
    secretKeyConfigured: Boolean(config.secretKey),
    secretKeyLast4: maskSecret(config.secretKey),
    embedConfigured: Boolean(config.embedUrlTemplate),
    embedBaseOrigin: (() => {
      if (!config.embedUrlTemplate) return '';
      try {
        return new URL(config.embedUrlTemplate).origin;
      } catch {
        return '';
      }
    })(),
    lastSyncedAt: config.lastSyncedAt,
    lastSyncCount: config.lastSyncCount,
    lastSyncError: config.lastSyncError,
  };
}

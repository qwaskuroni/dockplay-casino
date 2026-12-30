export type GameCategory =
  | 'hot'
  | 'favorites'
  | 'slots'
  | 'live'
  | 'sports'
  | 'esports'
  | 'poker'
  | 'fish'
  | 'lottery';

export type Language = 'en' | 'bn';

export interface SiteSettings {
  siteName: string;
  currencySymbol: string;
  defaultLanguage: Language;
  registrationOpen: boolean;
  maintenanceMode: boolean;
}

export interface SupportLinks {
  whatsapp: string;
  facebook: string;
  telegram: string;
  liveChat: string;
}

export interface BannerItem {
  id: string;
  title: string;
  imageUrl: string;
  targetUrl: string;
  order: number;
  active: boolean;
  createdAt: string;
}

export interface GameItem {
  id: string;
  gameCode: string;
  title: string;
  provider: string;
  category: Exclude<GameCategory, 'favorites' | 'hot'>;
  thumbnailUrl: string;
  directLaunchUrl: string;
  isHot: boolean;
  active: boolean;
  source: 'api' | 'manual';
  createdAt: string;
}

export interface PromotionItem {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  bonusLabel: string;
  active: boolean;
  createdAt: string;
}

export interface MissionItem {
  id: string;
  title: string;
  description: string;
  rewardAmount: number;
  requirement: string;
  active: boolean;
  createdAt: string;
}

export interface VipLevelItem {
  id: string;
  levelName: string;
  minTurnover: number;
  rebatePercent: number;
  upgradeBonus: number;
  createdAt: string;
}

export interface PaymentMethodItem {
  id: string;
  name: string;
  type: 'bkash' | 'nagad' | 'rocket' | 'bank' | 'usdt' | 'other';
  accountNumber: string;
  accountName: string;
  minAmount: number;
  maxAmount: number;
  instructions: string;
  active: boolean;
  createdAt: string;
}

export interface PublicBootstrapPayload {
  settings: SiteSettings;
  announcement: string;
  banners: BannerItem[];
  games: GameItem[];
  promotions: PromotionItem[];
  missions: MissionItem[];
  vipLevels: VipLevelItem[];
  paymentMethods: PaymentMethodItem[];
  supportLinks: SupportLinks;
  gameApiReady: boolean;
}

export interface LinkedWalletItem {
  id: string;
  provider: 'bkash' | 'nagad' | 'rocket' | 'bank' | 'usdt' | 'other';
  providerLabel: string;
  accountNumber: string;
  accountHolder: string;
  createdAt: string;
}

export interface MemberMessageItem {
  id: string;
  userId: string;
  direction: 'inbox' | 'outbox';
  sender: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface SuggestionItem {
  id: string;
  userId: string;
  userPhone: string;
  issueType: string;
  content: string;
  createdAt: string;
}

export interface MemberSummary {
  unreadMessages: number;
  linkedWalletsCount: number;
  hasTransactionPassword: boolean;
  claimableRebate: number;
}

export interface AuthUser {
  id: string;
  phone: string;
  role: 'user' | 'admin';
  balance: number;
  rebateBalance: number;
  referralCode: string;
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
  hasTransactionPassword?: boolean;
  linkedWalletsCount?: number;
  unreadMessages?: number;
}

export interface TransactionItem {
  id: string;
  userId: string;
  userPhone: string;
  type: 'deposit' | 'withdraw' | 'adjustment' | 'bonus';
  amount: number;
  methodName: string;
  accountNumber: string;
  trxId: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface ReferralSummary {
  referralCode: string;
  referredCount: number;
  validReferrals: number;
  todayIncome: number;
  yesterdayIncome: number;
  totalEarned: number;
  referredUsers: Array<{
    phoneMasked: string;
    joinedAt: string;
    qualified: boolean;
  }>;
}

export interface GameApiConfigPublic {
  providerName: string;
  baseUrl: string;
  agentCode: string;
  gameListEndpoint: string;
  launchEndpoint: string;
  currency: string;
  language: string;
  apiKeyConfigured: boolean;
  apiKeyLast4: string;
  secretKeyConfigured: boolean;
  secretKeyLast4: string;
  embedConfigured: boolean;
  embedBaseOrigin: string;
  lastSyncedAt: string | null;
  lastSyncCount: number;
  lastSyncError: string | null;
}

export interface AuditLogItem {
  id: string;
  action: string;
  detail: string;
  createdAt: string;
}

export interface AdminOverviewPayload {
  metrics: {
    totalPlayers: number;
    activePlayers: number;
    totalBalance: number;
    totalGames: number;
    activeGames: number;
    pendingDeposits: number;
    pendingWithdrawals: number;
    pendingDepositVolume: number;
    pendingWithdrawVolume: number;
    gameApiConfigured: boolean;
  };
  recentTransactions: TransactionItem[];
  auditLogs: AuditLogItem[];
}

export interface AdminUserItem {
  id: string;
  phone: string;
  balance: number;
  rebateBalance: number;
  referralCode: string;
  referredCount: number;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface BonusRuleItem {
  id: string;
  title: string;
  badgeLabel: string;
  description: string;
  minDeposit: number;
  minBet: number;
  bonusAmount: number;
  expiresAt: string;
  active: boolean;
  createdAt: string;
}

export interface SignInDayConfig {
  day: number;
  bonusAmount: number;
  extraLabel: string;
}

export interface SignInPlan {
  enabled: boolean;
  title: string;
  minDeposit: number;
  minBet: number;
  rules: string;
  days: SignInDayConfig[];
}

export interface RescueFundRuleItem {
  id: string;
  title: string;
  gameType: string;
  minLoss: number;
  cashbackPercent: number;
  voucherLabel: string;
  active: boolean;
  createdAt: string;
}

export interface ReferralMilestoneItem {
  id: string;
  requiredReferrals: number;
  bonusAmount: number;
  active: boolean;
  createdAt: string;
}

export interface PromoCodeItem {
  id: string;
  code: string;
  bonusAmount: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  isPublic: boolean;
  active: boolean;
  createdAt: string;
}

export interface RewardConfig {
  bonusRules: BonusRuleItem[];
  signInPlan: SignInPlan;
  rescueRules: RescueFundRuleItem[];
  referralMilestones: ReferralMilestoneItem[];
  promoCodes: PromoCodeItem[];
}

export interface PublicPromoCodeItem {
  id: string;
  code: string;
  bonusAmount: number;
  expiresAt: string;
  remainingUses: number;
}

export interface RewardHubPayload {
  stats: {
    totalDeposited: number;
    todayDeposit: number;
    totalBet: number;
    todayBet: number;
    netLoss: number;
    todayNetLoss: number;
    validReferrals: number;
    signInStreak: number;
    signedInToday: boolean;
    signInTotalBonus: number;
  };
  claimedBonusIds: string[];
  claimedMilestoneIds: string[];
  claimedRescueIdsToday: string[];
  redeemedPromoCodes: string[];
  bonusRules: BonusRuleItem[];
  signInPlan: SignInPlan;
  rescueRules: RescueFundRuleItem[];
  referralMilestones: ReferralMilestoneItem[];
  publicPromoCodes: PublicPromoCodeItem[];
}


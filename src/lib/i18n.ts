import type { GameCategory, Language } from '../types';

export interface Translations {
  login: string;
  register: string;
  logout: string;
  home: string;
  promotion: string;
  invite: string;
  reward: string;
  member: string;
  seeAll: string;
  hotGames: string;
  favorites: string;
  slots: string;
  liveCasino: string;
  sports: string;
  esports: string;
  poker: string;
  fish: string;
  lottery: string;
  inviteFriends: string;
  myRewards: string;
  myRebates: string;
  vip: string;
  mission: string;
  language: string;
  customerService: string;
  noAccount: string;
  haveAccount: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
  remember: string;
  forgotPassword: string;
  termsAccept: string;
  promoOptIn: string;
  noGamesYet: string;
  noGamesSub: string;
  noFavoritesYet: string;
  noBannersYet: string;
  noPromotionsYet: string;
  noMissionsYet: string;
  noVipYet: string;
  noTransactionsYet: string;
  noPaymentMethodsYet: string;
  deposit: string;
  withdraw: string;
  balance: string;
  rebateBalance: string;
  history: string;
  searchGames: string;
  backToLobby: string;
  allCategories: string;
  submitRequest: string;
  amount: string;
  trxId: string;
  accountNumber: string;
  paymentMethod: string;
  copied: string;
  copyLink: string;
  referralCode: string;
  referredFriends: string;
  totalEarned: string;
  changePassword: string;
  currentPassword: string;
  newPassword: string;
  saveChanges: string;
  maintenanceTitle: string;
  maintenanceSub: string;
  play: string;
  freePlay: string;
  playWithBalance: string;
  playWithDemo: string;
}

export const DICTIONARY: Record<Language, Translations> = {
  en: {
    login: 'Login',
    register: 'Register',
    logout: 'Logout',
    home: 'Home',
    promotion: 'Promotion',
    invite: 'Invite',
    reward: 'Reward',
    member: 'Member',
    seeAll: 'See All',
    hotGames: 'Hot Games',
    favorites: 'Favorites',
    slots: 'Slots',
    liveCasino: 'Live Casino',
    sports: 'Sports',
    esports: 'E-sports',
    poker: 'Poker',
    fish: 'Fish',
    lottery: 'Lottery',
    inviteFriends: 'Invite friends',
    myRewards: 'My Rewards',
    myRebates: 'My Rebates',
    vip: 'VIP',
    mission: 'Mission',
    language: 'Language',
    customerService: 'Customer Service',
    noAccount: 'No account yet?',
    haveAccount: 'Already have an account?',
    phoneNumber: 'Phone number',
    password: 'Password',
    confirmPassword: 'Confirm password',
    remember: 'Remember',
    forgotPassword: 'Forgot password?',
    termsAccept:
      'I am over 18 years of age and have read and accepted Terms & Conditions, Privacy Policy & Betting Rules as published on the site.',
    promoOptIn:
      'I would like to receive details of special offers, free bets and other promotions.',
    noGamesYet: 'No games available yet',
    noGamesSub: 'Games synced from the connected Game API will appear here automatically.',
    noFavoritesYet: 'No favorite games saved yet',
    noBannersYet: 'Official gaming lobby ready for live API games',
    noPromotionsYet: 'No active promotions right now.',
    noMissionsYet: 'No active missions right now.',
    noVipYet: 'No VIP tiers configured yet.',
    noTransactionsYet: 'No transactions recorded yet.',
    noPaymentMethodsYet: 'No payment methods have been configured yet.',
    deposit: 'Deposit',
    withdraw: 'Withdraw',
    balance: 'Balance',
    rebateBalance: 'Rebate',
    history: 'History',
    searchGames: 'Search games or provider',
    backToLobby: 'Back to Lobby',
    allCategories: 'All Categories',
    submitRequest: 'Submit Request',
    amount: 'Amount',
    trxId: 'Transaction ID',
    accountNumber: 'Account Number',
    paymentMethod: 'Payment Method',
    copied: 'Copied',
    copyLink: 'Copy Code',
    referralCode: 'Referral Code',
    referredFriends: 'Referred Friends',
    totalEarned: 'Total Earned',
    changePassword: 'Change Password',
    currentPassword: 'Current Password',
    newPassword: 'New Password',
    saveChanges: 'Save Changes',
    maintenanceTitle: 'Under Maintenance',
    maintenanceSub: 'dockplay is temporarily paused for maintenance. Please check back soon.',
    play: 'Play',
    freePlay: 'Free Play',
    playWithBalance: 'Use main site balance',
    playWithDemo: 'Try with provider demo money',
  },
  bn: {
    login: 'লগইন',
    register: 'রেজিস্টার',
    logout: 'লগআউট',
    home: 'হোম',
    promotion: 'প্রমোশন',
    invite: 'ইনভাইট',
    reward: 'রিওয়ার্ড',
    member: 'মেম্বার',
    seeAll: 'সব দেখুন',
    hotGames: 'হট গেমস',
    favorites: 'পছন্দের তালিকা',
    slots: 'স্লটস',
    liveCasino: 'লাইভ ক্যাসিনো',
    sports: 'স্পোর্টস',
    esports: 'ই-স্পোর্টস',
    poker: 'পোকার',
    fish: 'ফিশ',
    lottery: 'লটারি',
    inviteFriends: 'বন্ধু ইনভাইট',
    myRewards: 'আমার রিওয়ার্ড',
    myRebates: 'আমার রিবেট',
    vip: 'ভিআইপি',
    mission: 'মিশন',
    language: 'ভাষা (বাংলা)',
    customerService: 'কাস্টমার সার্ভিস',
    noAccount: 'একাউন্ট নেই?',
    haveAccount: 'আগে থেকেই একাউন্ট আছে?',
    phoneNumber: 'ফোন নম্বর',
    password: 'পাসওয়ার্ড',
    confirmPassword: 'পাসওয়ার্ড নিশ্চিত করুন',
    remember: 'মনে রাখুন',
    forgotPassword: 'পাসওয়ার্ড ভুলে গেছেন?',
    termsAccept:
      'আমার বয়স ১৮ বছরের বেশি এবং আমি সাইটের শর্তাবলী, প্রাইভেসি পলিসি ও বেটিং নিয়মাবলী মেনে নিয়েছি।',
    promoOptIn: 'আমি বিশেষ অফার, ফ্রি বেট ও প্রমোশনের তথ্য পেতে চাই।',
    noGamesYet: 'এখনো কোনো গেম যুক্ত করা হয়নি',
    noGamesSub: 'গেম API সংযোগ করে সিঙ্ক করলে গেমগুলো এখানে স্বয়ংক্রিয়ভাবে দেখা যাবে।',
    noFavoritesYet: 'কোনো পছন্দের গেম নেই',
    noBannersYet: 'লাইভ API গেমের জন্য অফিসিয়াল লবি প্রস্তুত',
    noPromotionsYet: 'এই মুহূর্তে কোনো প্রমোশন চালু নেই।',
    noMissionsYet: 'এই মুহূর্তে কোনো মিশন চালু নেই।',
    noVipYet: 'এখনো কোনো ভিআইপি লেভেল সেট করা হয়নি।',
    noTransactionsYet: 'কোনো লেনদেনের রেকর্ড নেই।',
    noPaymentMethodsYet: 'এখনো কোনো পেমেন্ট মেথড যুক্ত করা হয়নি।',
    deposit: 'ডিপোজিট',
    withdraw: 'উইথড্র',
    balance: 'ব্যালেন্স',
    rebateBalance: 'রিবেট',
    history: 'হিস্ট্রি',
    searchGames: 'গেম বা প্রোভাইডার খুঁজুন',
    backToLobby: 'লবিতে ফিরুন',
    allCategories: 'সব ক্যাটাগরি',
    submitRequest: 'অনুরোধ পাঠান',
    amount: 'পরিমাণ',
    trxId: 'ট্রানজেকশন আইডি',
    accountNumber: 'একাউন্ট নম্বর',
    paymentMethod: 'পেমেন্ট মেথড',
    copied: 'কপি হয়েছে',
    copyLink: 'কোড কপি',
    referralCode: 'রেফারেল কোড',
    referredFriends: 'রেফার্ড বন্ধু',
    totalEarned: 'মোট আয়',
    changePassword: 'পাসওয়ার্ড পরিবর্তন',
    currentPassword: 'বর্তমান পাসওয়ার্ড',
    newPassword: 'নতুন পাসওয়ার্ড',
    saveChanges: 'সংরক্ষণ করুন',
    maintenanceTitle: 'রক্ষণাবেক্ষণ চলছে',
    maintenanceSub: 'dockplay সাময়িকভাবে রক্ষণাবেক্ষণের জন্য বন্ধ রয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    play: 'Play',
    freePlay: 'Free Play',
    playWithBalance: 'সাইটের মূল ব্যালেন্স দিয়ে খেলুন',
    playWithDemo: 'প্রোভাইডারের ডেমো টাকা দিয়ে খেলুন',
  },
};

export function getCategoryLabel(cat: GameCategory, t: Translations): string {
  switch (cat) {
    case 'hot':
      return t.hotGames;
    case 'favorites':
      return t.favorites;
    case 'slots':
      return t.slots;
    case 'live':
      return t.liveCasino;
    case 'sports':
      return t.sports;
    case 'esports':
      return t.esports;
    case 'poker':
      return t.poker;
    case 'fish':
      return t.fish;
    case 'lottery':
      return t.lottery;
  }
}

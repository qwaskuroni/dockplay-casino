import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import type { AuthUser, GameItem, TransactionItem } from './src/types.ts';
import {
  buildApiEndpointUrl,
  cleanNumber,
  cleanText,
  createId,
  createReferralCode,
  createSessionToken,
  hashPassword,
  isSafeHttpUrl,
  maskPhone,
  validateExternalApiUrl,
  verifyPassword,
} from './server/security.ts';
import {
  appendAuditLog,
  loadStore,
  saveStore,
  toPublicGameApiConfig,
  type StoredUser,
} from './server/store.ts';

interface SessionRecord {
  token: string;
  role: 'admin' | 'user';
  userId: string;
  phone: string;
  expiresAt: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const sessions = new Map<string, SessionRecord>();

interface GameLaunchSession {
  token: string;
  userId: string;
  gameId: string;
  gameCode: string;
  expiresAt: number;
}
const gameLaunchSessions = new Map<string, GameLaunchSession>();
const processedWalletTrxIds = new Map<string, { balance: number; createdAt: number }>();

function safeSecretEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getRequestOrigin(req: Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && isSafeHttpUrl(configured)) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return host ? `${proto}://${host}` : '';
}

const VALID_CATEGORIES = new Set<GameItem['category']>([
  'slots',
  'live',
  'sports',
  'esports',
  'poker',
  'fish',
  'lottery',
]);

function normalizeCategory(raw: unknown): GameItem['category'] {
  const s = String(raw || '').toLowerCase().trim();
  if (s.includes('live') || s.includes('casino') || s.includes('table')) return 'live';
  if (s.includes('sport') && !s.includes('esport') && !s.includes('e-sport')) return 'sports';
  if (s.includes('esport') || s.includes('e-sport')) return 'esports';
  if (s.includes('poker') || s.includes('card')) return 'poker';
  if (s.includes('fish') || s.includes('arcade')) return 'fish';
  if (s.includes('lotter') || s.includes('keno') || s.includes('bingo')) return 'lottery';
  return 'slots';
}

function toAuthUser(user: StoredUser, s?: ReturnType<typeof loadStore>): AuthUser {
  const unreadMessages = s
    ? s.messages.filter((m) => m.userId === user.id && m.direction === 'inbox' && !m.read).length
    : 0;
  return {
    id: user.id,
    phone: user.phone,
    role: 'user',
    balance: user.balance,
    rebateBalance: user.rebateBalance,
    referralCode: user.referralCode,
    favorites: user.favorites,
    vipLevel: user.vipLevel,
    status: user.status,
    createdAt: user.createdAt,
    nickname: user.nickname || '',
    realName: user.realName || '',
    facebook: user.facebook || '',
    google: user.google || '',
    whatsapp: user.whatsapp || '',
    email: user.email || '',
    hasTransactionPassword: Boolean(user.transactionPasswordHash),
    linkedWalletsCount: Array.isArray(user.linkedWallets) ? user.linkedWallets.length : 0,
    unreadMessages,
  };
}

function pushMemberMessage(
  s: ReturnType<typeof loadStore>,
  userId: string,
  direction: 'inbox' | 'outbox',
  sender: string,
  title: string,
  body: string
): void {
  s.messages.unshift({
    id: createId('msg'),
    userId,
    direction,
    sender,
    title: cleanText(title, 120),
    body: cleanText(body, 600),
    read: direction === 'outbox',
    createdAt: new Date().toISOString(),
  });
  if (s.messages.length > 500) {
    s.messages.length = 500;
  }
}

function adminAuthUser(phone: string): AuthUser {
  return {
    id: 'admin',
    phone,
    role: 'admin',
    balance: 0,
    rebateBalance: 0,
    referralCode: '',
    favorites: [],
    vipLevel: '',
    status: 'active',
    createdAt: new Date().toISOString(),
  };
}

function extractBearer(req: Request): string {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

function getSession(req: Request): SessionRecord | null {
  const token = extractBearer(req);
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return session;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const session = getSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  (req as Request & { session?: SessionRecord }).session = session;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = getSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (session.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }
  (req as Request & { session?: SessionRecord }).session = session;
  next();
}

function normalizePhone(raw: unknown): string {
  return String(raw || '').replace(/[^\d+]/g, '').trim();
}

function buildAggregatorHeaders(apiKey: string, secretKey: string, agentCode: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': 'dockplay-server/1.0',
  };
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
    headers['X-API-Key'] = apiKey;
  }
  if (secretKey) {
    headers['X-API-Secret'] = secretKey;
  }
  if (agentCode) {
    headers['X-Agent-Code'] = agentCode;
  }
  return headers;
}

function extractGameArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    const candidates = [obj.games, obj.data, obj.items, obj.list, obj.results];
    for (const candidate of candidates) {
      if (Array.isArray(candidate)) {
        return candidate.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
      }
      if (candidate && typeof candidate === 'object') {
        const nested = candidate as Record<string, unknown>;
        if (Array.isArray(nested.games)) {
          return nested.games.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
        }
        if (Array.isArray(nested.items)) {
          return nested.items.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
        }
        if (Array.isArray(nested.list)) {
          return nested.list.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
        }
      }
    }
  }
  return [];
}

async function fetchExternalJson(url: URL, init: RequestInit): Promise<{ status: number; ok: boolean; body: unknown; text: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url.toString(), {
      ...init,
      redirect: 'error',
      signal: controller.signal,
    });
    const text = await response.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return { status: response.status, ok: response.ok, body, text };
  } finally {
    clearTimeout(timeout);
  }
}

async function bootstrap() {
  const store = loadStore();
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Public bootstrap payload (strictly zero secrets)
  app.get('/api/bootstrap', (_req, res) => {
    const s = loadStore();
    res.json({
      settings: s.settings,
      announcement: s.announcement,
      banners: s.banners.filter((b) => b.active).sort((a, b) => a.order - b.order),
      games: s.games.filter((g) => g.active),
      promotions: s.promotions.filter((p) => p.active),
      missions: s.missions.filter((m) => m.active),
      vipLevels: s.vipLevels.slice().sort((a, b) => a.minTurnover - b.minTurnover),
      paymentMethods: s.paymentMethods.filter((pm) => pm.active),
      supportLinks: s.supportLinks,
      gameApiReady: Boolean(s.gameApi.baseUrl && s.gameApi.apiKey),
    });
  });

  // Auth: Register player
  app.post('/api/auth/register', (req, res) => {
    const s = loadStore();
    if (!s.settings.registrationOpen) {
      res.status(403).json({ error: 'Registration is currently closed.' });
      return;
    }
    const phone = normalizePhone(req.body?.phone);
    const password = String(req.body?.password || '');
    const referralInput = cleanText(req.body?.referralCode, 32).toUpperCase();

    if (phone.length < 7 || phone.length > 18) {
      res.status(400).json({ error: 'Please enter a valid phone number.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (phone === s.admin.phone || s.users.some((u) => u.phone === phone)) {
      res.status(409).json({ error: 'This phone number is already registered.' });
      return;
    }

    let referredBy: string | null = null;
    if (referralInput) {
      const inviter = s.users.find((u) => u.referralCode === referralInput);
      if (inviter) referredBy = inviter.id;
    }

    const user: StoredUser = {
      id: createId('usr'),
      phone,
      passwordHash: hashPassword(password),
      balance: 0,
      rebateBalance: 0,
      referralCode: createReferralCode(),
      referredBy,
      favorites: [],
      vipLevel: '',
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    s.users.push(user);
    saveStore(s);

    const token = createSessionToken();
    sessions.set(token, {
      token,
      role: 'user',
      userId: user.id,
      phone: user.phone,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });

    res.status(201).json({ token, user: toAuthUser(user) });
  });

  // Auth: Unified Login (handles both players and admin transparently)
  app.post('/api/auth/login', (req, res) => {
    const s = loadStore();
    const phone = normalizePhone(req.body?.phone);
    const password = String(req.body?.password || '');

    if (!phone || !password) {
      res.status(400).json({ error: 'Phone number and password are required.' });
      return;
    }

    // Check env override admin password first if provided, otherwise hashed stored admin password
    if (phone === s.admin.phone) {
      const envAdminPass = process.env.ADMIN_PASSWORD;
      const matchesEnv = Boolean(envAdminPass && password === envAdminPass);
      const matchesStored = verifyPassword(password, s.admin.passwordHash);
      if (matchesEnv || matchesStored) {
        const token = createSessionToken();
        sessions.set(token, {
          token,
          role: 'admin',
          userId: 'admin',
          phone: s.admin.phone,
          expiresAt: Date.now() + SESSION_TTL_MS,
        });
        res.json({ token, user: adminAuthUser(s.admin.phone) });
        return;
      }
      res.status(401).json({ error: 'Invalid phone number or password.' });
      return;
    }

    const user = s.users.find((u) => u.phone === phone);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid phone number or password.' });
      return;
    }
    if (user.status === 'suspended') {
      res.status(403).json({ error: 'This account has been suspended.' });
      return;
    }

    const token = createSessionToken();
    sessions.set(token, {
      token,
      role: 'user',
      userId: user.id,
      phone: user.phone,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });

    res.json({ token, user: toAuthUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearer(req);
    if (token) sessions.delete(token);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    const s = loadStore();
    if (session.role === 'admin') {
      res.json({ user: adminAuthUser(s.admin.phone) });
      return;
    }
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: toAuthUser(user) });
  });

  // Player routes
  app.post('/api/player/favorites/:gameId', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const gameId = cleanText(req.params.gameId, 64);
    const exists = s.games.some((g) => g.id === gameId);
    if (!exists) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    const idx = user.favorites.indexOf(gameId);
    if (idx >= 0) user.favorites.splice(idx, 1);
    else user.favorites.push(gameId);
    saveStore(s);
    res.json({ favorites: user.favorites });
  });

  app.get('/api/player/transactions', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    const s = loadStore();
    const list = s.transactions.filter((t) => t.userId === session.userId);
    res.json({ transactions: list });
  });

  app.post('/api/player/transactions', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const type = req.body?.type === 'withdraw' ? 'withdraw' : 'deposit';
    const amount = Math.round(cleanNumber(req.body?.amount, 0) * 100) / 100;
    const methodName = cleanText(req.body?.methodName, 64);
    const accountNumber = cleanText(req.body?.accountNumber, 64);
    const trxId = cleanText(req.body?.trxId, 80);

    if (amount <= 0 || amount > 10000000) {
      res.status(400).json({ error: 'Enter a valid amount.' });
      return;
    }
    if (!methodName) {
      res.status(400).json({ error: 'Select a payment method.' });
      return;
    }
    if (type === 'deposit' && !trxId) {
      res.status(400).json({ error: 'Transaction ID is required for deposits.' });
      return;
    }
    const transactionPassword = String(req.body?.transactionPassword || '');
    if (type === 'withdraw') {
      if (!accountNumber) {
        res.status(400).json({ error: 'Receiving account number is required.' });
        return;
      }
      if (user.transactionPasswordHash) {
        if (!transactionPassword || !verifyPassword(transactionPassword, user.transactionPasswordHash)) {
          res.status(400).json({ error: 'Transaction password is incorrect.' });
          return;
        }
      }
      if (user.balance < amount) {
        res.status(400).json({ error: 'Insufficient balance.' });
        return;
      }
      // Reserve withdrawal amount immediately
      user.balance = Math.round((user.balance - amount) * 100) / 100;
    }

    const now = new Date().toISOString();
    const trx: TransactionItem = {
      id: createId('trx'),
      userId: user.id,
      userPhone: user.phone,
      type,
      amount,
      methodName,
      accountNumber,
      trxId,
      note: '',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    s.transactions.unshift(trx);
    pushMemberMessage(
      s,
      user.id,
      'inbox',
      'Platform',
      type === 'deposit' ? 'Deposit Request Submitted' : 'Withdrawal Request Submitted',
      `${type === 'deposit' ? 'Deposit' : 'Withdrawal'} of ${s.settings.currencySymbol}${amount.toFixed(2)} via ${methodName} is pending review.`
    );
    saveStore(s);

    res.status(201).json({ transaction: trx, user: toAuthUser(user, s) });
  });

  app.get('/api/player/referrals', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const referred = s.users.filter((u) => u.referredBy === user.id);
    const qualifiedIds = new Set(
      s.transactions
        .filter((t) => t.type === 'deposit' && t.status === 'approved')
        .map((t) => t.userId)
    );
    const todayKey = new Date().toISOString().slice(0, 10);
    const yesterdayKey = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const refBonuses = s.transactions.filter(
      (t) =>
        t.userId === user.id &&
        t.type === 'bonus' &&
        t.status === 'approved' &&
        t.note.toLowerCase().includes('referral')
    );
    const sumForDay = (day: string) =>
      Math.round(
        refBonuses
          .filter((t) => t.createdAt.slice(0, 10) === day)
          .reduce((acc, t) => acc + t.amount, 0) * 100
      ) / 100;
    const totalEarned = Math.round(refBonuses.reduce((acc, t) => acc + t.amount, 0) * 100) / 100;

    res.json({
      referralCode: user.referralCode,
      referredCount: referred.length,
      validReferrals: referred.filter((u) => qualifiedIds.has(u.id)).length,
      todayIncome: sumForDay(todayKey),
      yesterdayIncome: sumForDay(yesterdayKey),
      totalEarned,
      referredUsers: referred.map((u) => ({
        phoneMasked: maskPhone(u.phone),
        joinedAt: u.createdAt,
        qualified: qualifiedIds.has(u.id),
      })),
    });
  });

  app.post('/api/player/password', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    user.passwordHash = hashPassword(newPassword);
    saveStore(s);
    res.json({ ok: true });
  });

  // Live player balance endpoint
  app.get('/api/player/balance', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    const s = loadStore();
    if (session.role === 'admin') {
      res.json({ balance: 0, rebateBalance: 0 });
      return;
    }
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ balance: user.balance, rebateBalance: user.rebateBalance });
  });

  // Member Center summary badges
  app.get('/api/player/member-summary', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const unreadMessages = s.messages.filter(
      (m) => m.userId === user.id && m.direction === 'inbox' && !m.read
    ).length;
    res.json({
      unreadMessages,
      linkedWalletsCount: Array.isArray(user.linkedWallets) ? user.linkedWallets.length : 0,
      hasTransactionPassword: Boolean(user.transactionPasswordHash),
      claimableRebate: user.rebateBalance,
    });
  });

  // Update player profile fields
  app.put('/api/player/profile', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (req.body?.nickname !== undefined) user.nickname = cleanText(req.body.nickname, 40);
    if (req.body?.realName !== undefined) user.realName = cleanText(req.body.realName, 60);
    if (req.body?.facebook !== undefined) user.facebook = cleanText(req.body.facebook, 80);
    if (req.body?.google !== undefined) user.google = cleanText(req.body.google, 80);
    if (req.body?.whatsapp !== undefined) user.whatsapp = cleanText(req.body.whatsapp, 30);
    if (req.body?.email !== undefined) {
      const email = cleanText(req.body.email, 100);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      user.email = email;
    }
    saveStore(s);
    res.json({ user: toAuthUser(user, s) });
  });

  // Set or change player transaction password
  app.post('/api/player/transaction-password', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 4 || newPassword.length > 32) {
      res.status(400).json({ error: 'Transaction password must be 4 to 32 characters.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (user.transactionPasswordHash && !verifyPassword(currentPassword, user.transactionPasswordHash)) {
      res.status(400).json({ error: 'Current transaction password is incorrect.' });
      return;
    }
    user.transactionPasswordHash = hashPassword(newPassword);
    saveStore(s);
    res.json({ ok: true, user: toAuthUser(user, s) });
  });

  // Linked E-wallets / Bank Accounts
  app.get('/api/player/wallets', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({ wallets: Array.isArray(user.linkedWallets) ? user.linkedWallets : [] });
  });

  app.post('/api/player/wallets', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const allowedProviders = ['bkash', 'nagad', 'rocket', 'bank', 'usdt', 'other'] as const;
    const rawProvider = String(req.body?.provider || 'bkash').toLowerCase();
    const provider = allowedProviders.includes(rawProvider as (typeof allowedProviders)[number])
      ? (rawProvider as (typeof allowedProviders)[number])
      : 'other';
    const providerLabels: Record<string, string> = {
      bkash: 'bKash',
      nagad: 'Nagad',
      rocket: 'Rocket',
      bank: 'Bank',
      usdt: 'USDT',
      other: cleanText(req.body?.providerLabel, 32) || 'E-wallet',
    };
    const accountNumber = cleanText(req.body?.accountNumber, 48);
    const accountHolder = cleanText(req.body?.accountHolder, 60);
    if (accountNumber.length < 6) {
      res.status(400).json({ error: 'Enter a valid account number.' });
      return;
    }
    if (!Array.isArray(user.linkedWallets)) user.linkedWallets = [];
    const sameProviderCount = user.linkedWallets.filter((w) => w.provider === provider).length;
    if (sameProviderCount >= 5) {
      res.status(400).json({ error: `Maximum 5 ${providerLabels[provider]} accounts can be linked.` });
      return;
    }
    const wallet = {
      id: createId('wal'),
      provider,
      providerLabel: providerLabels[provider],
      accountNumber,
      accountHolder: accountHolder || user.realName || user.phone,
      createdAt: new Date().toISOString(),
    };
    user.linkedWallets.unshift(wallet);
    saveStore(s);
    res.status(201).json({ wallet, wallets: user.linkedWallets, user: toAuthUser(user, s) });
  });

  app.delete('/api/player/wallets/:id', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    user.linkedWallets = (user.linkedWallets || []).filter((w) => w.id !== req.params.id);
    saveStore(s);
    res.json({ wallets: user.linkedWallets, user: toAuthUser(user, s) });
  });

  // Internal Messages (Inbox / Outbox)
  app.get('/api/player/messages', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    const s = loadStore();
    const list = s.messages.filter((m) => m.userId === session.userId);
    res.json({ messages: list });
  });

  app.post('/api/player/messages/read', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    const s = loadStore();
    let changed = false;
    for (const m of s.messages) {
      if (m.userId === session.userId && (ids.length === 0 || ids.includes(m.id)) && !m.read) {
        m.read = true;
        changed = true;
      }
    }
    if (changed) saveStore(s);
    const list = s.messages.filter((m) => m.userId === session.userId);
    res.json({ messages: list });
  });

  app.post('/api/player/messages/delete', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    const ids = new Set(Array.isArray(req.body?.ids) ? req.body.ids.map(String) : []);
    const s = loadStore();
    s.messages = s.messages.filter((m) => !(m.userId === session.userId && ids.has(m.id)));
    saveStore(s);
    const list = s.messages.filter((m) => m.userId === session.userId);
    res.json({ messages: list });
  });

  // Complaint / Suggestion submission
  app.post('/api/player/suggestions', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const issueType = cleanText(req.body?.issueType, 60);
    const content = cleanText(req.body?.content, 500);
    if (!issueType) {
      res.status(400).json({ error: 'Please select an issue type.' });
      return;
    }
    if (content.length < 5) {
      res.status(400).json({ error: 'Please describe your complaint or suggestion.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const suggestion = {
      id: createId('sug'),
      userId: user.id,
      userPhone: user.phone,
      issueType,
      content,
      createdAt: new Date().toISOString(),
    };
    s.suggestions.unshift(suggestion);
    if (s.suggestions.length > 300) s.suggestions.length = 300;
    pushMemberMessage(s, user.id, 'outbox', user.phone, issueType, content);
    saveStore(s);
    res.status(201).json({ ok: true, suggestion });
  });

  // Claim available rebate balance into main wallet
  app.post('/api/player/rebates/claim', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (user.rebateBalance <= 0) {
      res.status(400).json({ error: 'No claimable rebate balance right now.' });
      return;
    }
    const amount = Math.round(user.rebateBalance * 100) / 100;
    user.balance = Math.round((user.balance + amount) * 100) / 100;
    user.rebateBalance = 0;
    const now = new Date().toISOString();
    s.transactions.unshift({
      id: createId('trx'),
      userId: user.id,
      userPhone: user.phone,
      type: 'bonus',
      amount,
      methodName: 'Rebate',
      accountNumber: '',
      trxId: '',
      note: 'Rebate claimed',
      status: 'approved',
      createdAt: now,
      updatedAt: now,
    });
    pushMemberMessage(
      s,
      user.id,
      'inbox',
      'Platform',
      'Rebate Claimed',
      `${s.settings.currencySymbol}${amount.toFixed(2)} rebate has been added to your main wallet.`
    );
    saveStore(s);
    res.json({ ok: true, claimed: amount, user: toAuthUser(user, s) });
  });

  // Helper: compute live player stats from real transactions & referrals
  function computePlayerRewardStats(s: ReturnType<typeof loadStore>, user: StoredUser) {
    const todayKey = new Date().toISOString().slice(0, 10);
    const yesterdayKey = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

    const myApprovedDeposits = s.transactions.filter(
      (t) => t.userId === user.id && t.type === 'deposit' && t.status === 'approved'
    );
    const totalDeposited = Math.round(myApprovedDeposits.reduce((a, t) => a + t.amount, 0) * 100) / 100;
    const todayDeposit =
      Math.round(
        myApprovedDeposits
          .filter((t) => t.createdAt.slice(0, 10) === todayKey)
          .reduce((a, t) => a + t.amount, 0) * 100
      ) / 100;

    const myGameTrx = s.transactions.filter(
      (t) => t.userId === user.id && t.methodName === 'Live Game'
    );
    const totalBet =
      Math.round(myGameTrx.filter((t) => t.amount < 0).reduce((a, t) => a + Math.abs(t.amount), 0) * 100) / 100;
    const totalWin =
      Math.round(myGameTrx.filter((t) => t.amount > 0).reduce((a, t) => a + t.amount, 0) * 100) / 100;
    const netLoss = Math.max(0, Math.round((totalBet - totalWin) * 100) / 100);

    const todayGame = myGameTrx.filter((t) => t.createdAt.slice(0, 10) === todayKey);
    const todayBet =
      Math.round(todayGame.filter((t) => t.amount < 0).reduce((a, t) => a + Math.abs(t.amount), 0) * 100) / 100;
    const todayWin =
      Math.round(todayGame.filter((t) => t.amount > 0).reduce((a, t) => a + t.amount, 0) * 100) / 100;
    const todayNetLoss = Math.max(0, Math.round((todayBet - todayWin) * 100) / 100);

    const qualifiedIds = new Set(
      s.transactions
        .filter((t) => t.type === 'deposit' && t.status === 'approved')
        .map((t) => t.userId)
    );
    const validReferrals = s.users.filter((u) => u.referredBy === user.id && qualifiedIds.has(u.id)).length;

    const signedInToday = user.lastSignInDate === todayKey;
    const streakAlive = signedInToday || user.lastSignInDate === yesterdayKey;
    const signInStreak = streakAlive ? Math.min(7, user.signInStreak || 0) : 0;

    return {
      todayKey,
      totalDeposited,
      todayDeposit,
      totalBet,
      todayBet,
      netLoss,
      todayNetLoss,
      validReferrals,
      signInStreak,
      signedInToday,
      signInTotalBonus: user.signInTotalBonus || 0,
    };
  }

  function isNotExpired(expiresAt: string): boolean {
    if (!expiresAt) return true;
    const ts = new Date(expiresAt).getTime();
    if (Number.isNaN(ts)) return true;
    return ts + 86399999 >= Date.now();
  }

  // Player: Reward Hub full payload
  app.get('/api/player/rewards-hub', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const { todayKey, ...stats } = computePlayerRewardStats(s, user);
    const claimedRescueIdsToday = (user.claimedRescueKeys || [])
      .filter((k) => k.endsWith(`:${todayKey}`))
      .map((k) => k.slice(0, k.lastIndexOf(':')));

    res.json({
      stats,
      claimedBonusIds: user.claimedBonusIds || [],
      claimedMilestoneIds: user.claimedMilestoneIds || [],
      claimedRescueIdsToday,
      redeemedPromoCodes: user.redeemedPromoCodes || [],
      bonusRules: s.rewards.bonusRules.filter((r) => r.active && isNotExpired(r.expiresAt)),
      signInPlan: s.rewards.signInPlan,
      rescueRules: s.rewards.rescueRules.filter((r) => r.active),
      referralMilestones: s.rewards.referralMilestones
        .filter((m) => m.active)
        .slice()
        .sort((a, b) => a.requiredReferrals - b.requiredReferrals),
      publicPromoCodes: s.rewards.promoCodes
        .filter((p) => p.active && p.isPublic && isNotExpired(p.expiresAt) && p.usedCount < p.maxUses)
        .map((p) => ({
          id: p.id,
          code: p.code,
          bonusAmount: p.bonusAmount,
          expiresAt: p.expiresAt,
          remainingUses: Math.max(0, p.maxUses - p.usedCount),
        })),
    });
  });

  // Player: Claim Deposit/Bet Bonus Voucher
  app.post('/api/player/rewards/bonus/:id/claim', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const rule = s.rewards.bonusRules.find((r) => r.id === req.params.id && r.active);
    if (!rule) {
      res.status(404).json({ error: 'Bonus offer not found.' });
      return;
    }
    if (!isNotExpired(rule.expiresAt)) {
      res.status(400).json({ error: 'This bonus offer has expired.' });
      return;
    }
    if (!Array.isArray(user.claimedBonusIds)) user.claimedBonusIds = [];
    if (user.claimedBonusIds.includes(rule.id)) {
      res.status(400).json({ error: 'You already claimed this bonus.' });
      return;
    }
    const stats = computePlayerRewardStats(s, user);
    if (stats.totalDeposited < rule.minDeposit) {
      res.status(400).json({
        error: `Deposit at least ${s.settings.currencySymbol}${rule.minDeposit} to unlock this bonus.`,
      });
      return;
    }
    if (stats.totalBet < rule.minBet) {
      res.status(400).json({
        error: `Place at least ${s.settings.currencySymbol}${rule.minBet} in valid bets to unlock this bonus.`,
      });
      return;
    }
    const bonus = Math.round(rule.bonusAmount * 100) / 100;
    user.claimedBonusIds.push(rule.id);
    user.balance = Math.round((user.balance + bonus) * 100) / 100;
    const now = new Date().toISOString();
    s.transactions.unshift({
      id: createId('trx'),
      userId: user.id,
      userPhone: user.phone,
      type: 'bonus',
      amount: bonus,
      methodName: 'Reward Bonus',
      accountNumber: '',
      trxId: '',
      note: rule.title,
      status: 'approved',
      createdAt: now,
      updatedAt: now,
    });
    pushMemberMessage(
      s,
      user.id,
      'inbox',
      'Platform',
      'Bonus Claimed!',
      `You received ${s.settings.currencySymbol}${bonus.toFixed(2)} from "${rule.title}".`
    );
    saveStore(s);
    res.json({ ok: true, claimed: bonus, user: toAuthUser(user, s) });
  });

  // Player: Daily 7-day Sign In claim
  app.post('/api/player/rewards/signin', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const plan = s.rewards.signInPlan;
    if (!plan.enabled) {
      res.status(400).json({ error: 'Daily Check-In is currently unavailable.' });
      return;
    }
    const stats = computePlayerRewardStats(s, user);
    if (stats.signedInToday) {
      res.status(400).json({ error: 'You have already checked in today.' });
      return;
    }
    if (stats.todayDeposit < plan.minDeposit) {
      res.status(400).json({
        error: `Deposit ${s.settings.currencySymbol}${plan.minDeposit} today to check in.`,
      });
      return;
    }
    if (stats.todayBet < plan.minBet) {
      res.status(400).json({
        error: `Bet ${s.settings.currencySymbol}${plan.minBet} today to check in.`,
      });
      return;
    }
    const nextDay = stats.signInStreak >= 7 ? 1 : stats.signInStreak + 1;
    const dayCfg = plan.days.find((d) => d.day === nextDay) || { day: nextDay, bonusAmount: 0, extraLabel: '' };
    const bonus = Math.round(Math.max(0, dayCfg.bonusAmount) * 100) / 100;

    user.signInStreak = nextDay;
    user.lastSignInDate = stats.todayKey;
    user.signInTotalBonus = Math.round(((user.signInTotalBonus || 0) + bonus) * 100) / 100;
    if (bonus > 0) {
      user.balance = Math.round((user.balance + bonus) * 100) / 100;
      const now = new Date().toISOString();
      s.transactions.unshift({
        id: createId('trx'),
        userId: user.id,
        userPhone: user.phone,
        type: 'bonus',
        amount: bonus,
        methodName: 'Daily Sign In',
        accountNumber: '',
        trxId: '',
        note: `Sign-In Day ${nextDay}${dayCfg.extraLabel ? ` · ${dayCfg.extraLabel}` : ''}`,
        status: 'approved',
        createdAt: now,
        updatedAt: now,
      });
      pushMemberMessage(
        s,
        user.id,
        'inbox',
        'Platform',
        `Day ${nextDay} Check-In Reward`,
        `You received ${s.settings.currencySymbol}${bonus.toFixed(2)} for checking in today!`
      );
    }
    saveStore(s);
    res.json({ ok: true, day: nextDay, claimed: bonus, user: toAuthUser(user, s) });
  });

  // Player: Rescue Fund (loss cashback) claim
  app.post('/api/player/rewards/rescue/:id/claim', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const rule = s.rewards.rescueRules.find((r) => r.id === req.params.id && r.active);
    if (!rule) {
      res.status(404).json({ error: 'Rescue fund rule not found.' });
      return;
    }
    const stats = computePlayerRewardStats(s, user);
    const key = `${rule.id}:${stats.todayKey}`;
    if (!Array.isArray(user.claimedRescueKeys)) user.claimedRescueKeys = [];
    if (user.claimedRescueKeys.includes(key)) {
      res.status(400).json({ error: 'You already claimed this rescue fund today.' });
      return;
    }
    if (stats.todayNetLoss < rule.minLoss) {
      res.status(400).json({
        error: `Minimum net loss of ${s.settings.currencySymbol}${rule.minLoss} required to claim.`,
      });
      return;
    }
    const bonus = Math.round(((stats.todayNetLoss * rule.cashbackPercent) / 100) * 100) / 100;
    if (bonus <= 0) {
      res.status(400).json({ error: 'No claimable rescue fund available.' });
      return;
    }
    user.claimedRescueKeys.push(key);
    user.balance = Math.round((user.balance + bonus) * 100) / 100;
    const now = new Date().toISOString();
    s.transactions.unshift({
      id: createId('trx'),
      userId: user.id,
      userPhone: user.phone,
      type: 'bonus',
      amount: bonus,
      methodName: 'Rescue Fund',
      accountNumber: '',
      trxId: '',
      note: `${rule.title} (${rule.cashbackPercent}%)`,
      status: 'approved',
      createdAt: now,
      updatedAt: now,
    });
    pushMemberMessage(
      s,
      user.id,
      'inbox',
      'Platform',
      'Rescue Fund Claimed',
      `${s.settings.currencySymbol}${bonus.toFixed(2)} cashback has been credited to your wallet.`
    );
    saveStore(s);
    res.json({ ok: true, claimed: bonus, user: toAuthUser(user, s) });
  });

  // Player: Referral Milestone claim
  app.post('/api/player/rewards/milestone/:id/claim', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const m = s.rewards.referralMilestones.find((x) => x.id === req.params.id && x.active);
    if (!m) {
      res.status(404).json({ error: 'Milestone not found.' });
      return;
    }
    if (!Array.isArray(user.claimedMilestoneIds)) user.claimedMilestoneIds = [];
    if (user.claimedMilestoneIds.includes(m.id)) {
      res.status(400).json({ error: 'Milestone reward already claimed.' });
      return;
    }
    const stats = computePlayerRewardStats(s, user);
    if (stats.validReferrals < m.requiredReferrals) {
      res.status(400).json({
        error: `Need ${m.requiredReferrals} valid referrals (${stats.validReferrals}/${m.requiredReferrals}).`,
      });
      return;
    }
    const bonus = Math.round(m.bonusAmount * 100) / 100;
    user.claimedMilestoneIds.push(m.id);
    user.balance = Math.round((user.balance + bonus) * 100) / 100;
    const now = new Date().toISOString();
    s.transactions.unshift({
      id: createId('trx'),
      userId: user.id,
      userPhone: user.phone,
      type: 'bonus',
      amount: bonus,
      methodName: 'Referral Reward',
      accountNumber: '',
      trxId: '',
      note: `Referral Milestone (${m.requiredReferrals} valid)`,
      status: 'approved',
      createdAt: now,
      updatedAt: now,
    });
    pushMemberMessage(
      s,
      user.id,
      'inbox',
      'Platform',
      'Referral Milestone Claimed!',
      `You earned ${s.settings.currencySymbol}${bonus.toFixed(2)} for inviting ${m.requiredReferrals} valid friends.`
    );
    saveStore(s);
    res.json({ ok: true, claimed: bonus, user: toAuthUser(user, s) });
  });

  // Player: Redeem Promo Code
  app.post('/api/player/promo-codes/redeem', requireAuth, (req, res) => {
    const session = (req as Request & { session: SessionRecord }).session;
    if (session.role !== 'user') {
      res.status(403).json({ error: 'Players only.' });
      return;
    }
    const code = cleanText(req.body?.code, 40).toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Enter a promo code.' });
      return;
    }
    const s = loadStore();
    const user = s.users.find((u) => u.id === session.userId);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const promo = s.rewards.promoCodes.find((p) => p.code.toUpperCase() === code && p.active);
    if (!promo) {
      res.status(404).json({ error: 'Invalid or inactive promo code.' });
      return;
    }
    if (!isNotExpired(promo.expiresAt)) {
      res.status(400).json({ error: 'This promo code has expired.' });
      return;
    }
    if (promo.usedCount >= promo.maxUses) {
      res.status(400).json({ error: 'This promo code has reached its redemption limit.' });
      return;
    }
    if (!Array.isArray(user.redeemedPromoCodes)) user.redeemedPromoCodes = [];
    if (user.redeemedPromoCodes.includes(promo.code)) {
      res.status(400).json({ error: 'You have already redeemed this promo code.' });
      return;
    }
    const bonus = Math.round(promo.bonusAmount * 100) / 100;
    promo.usedCount += 1;
    user.redeemedPromoCodes.push(promo.code);
    user.balance = Math.round((user.balance + bonus) * 100) / 100;
    const now = new Date().toISOString();
    s.transactions.unshift({
      id: createId('trx'),
      userId: user.id,
      userPhone: user.phone,
      type: 'bonus',
      amount: bonus,
      methodName: 'Promo Code',
      accountNumber: '',
      trxId: promo.code,
      note: `Promo Code: ${promo.code}`,
      status: 'approved',
      createdAt: now,
      updatedAt: now,
    });
    pushMemberMessage(
      s,
      user.id,
      'inbox',
      'Platform',
      'Promo Code Redeemed!',
      `Code ${promo.code} unlocked ${s.settings.currencySymbol}${bonus.toFixed(2)} in your main wallet.`
    );
    saveStore(s);
    res.json({ ok: true, claimed: bonus, user: toAuthUser(user, s) });
  });

  // Seamless Wallet Callback API (server-to-server from game provider)
  app.post('/api/wallet/callback', (req, res) => {
    const s = loadStore();
    const expectedApiKey = s.gameApi.apiKey;
    const expectedSecret = s.gameApi.secretKey;
    if (!expectedApiKey && !expectedSecret) {
      res.status(503).json({ error: 'Game API not configured.' });
      return;
    }

    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const provided = String(
      req.headers['x-api-key'] ||
      req.headers['x-api-secret'] ||
      bearer ||
      req.body?.apiKey ||
      req.body?.key ||
      ''
    ).trim();

    const okAuth =
      safeSecretEqual(provided, expectedApiKey) ||
      safeSecretEqual(provided, expectedSecret);
    if (!okAuth) {
      res.status(401).json({ error: 'Invalid API key.' });
      return;
    }

    const sessionToken = cleanText(req.body?.sessionToken ?? req.body?.session_token, 128);
    const launchSession = sessionToken ? gameLaunchSessions.get(sessionToken) : undefined;
    const playerId = cleanText(req.body?.playerId ?? req.body?.player_id ?? req.body?.player ?? req.body?.userId ?? req.body?.user_id, 80) || launchSession?.userId || '';
    const user = s.users.find((u) => u.id === playerId || u.phone === playerId);
    if (!user) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }

    const action = String(req.body?.action ?? req.body?.type ?? 'balance').toLowerCase().trim();
    const currency = s.gameApi.currency || 'BDT';
    if (action === 'balance' || action === 'get_balance') {
      res.json({ ok: true, playerId: user.id, balance: user.balance, currency });
      return;
    }

    const trxId = cleanText(req.body?.trxId ?? req.body?.trx_id ?? req.body?.transactionId ?? req.body?.transaction_id ?? req.body?.roundId, 120);
    if (trxId) {
      const existing = processedWalletTrxIds.get(trxId);
      if (existing) {
        res.json({ ok: true, duplicate: true, playerId: user.id, balance: existing.balance, currency });
        return;
      }
    }

    const gameCode = cleanText(req.body?.gameCode ?? req.body?.game_code ?? req.body?.game ?? launchSession?.gameCode ?? '', 80);
    const amount = Math.round(Math.abs(cleanNumber(req.body?.amount, 0)) * 100) / 100;
    let nextBalance = user.balance;
    let txNote = '';

    if (action === 'bet' || action === 'debit' || action === 'withdraw') {
      if (amount <= 0) {
        res.status(400).json({ error: 'Invalid bet amount.' });
        return;
      }
      if (user.balance < amount) {
        res.status(400).json({ ok: false, error: 'Insufficient balance.', balance: user.balance, currency });
        return;
      }
      nextBalance = Math.round((user.balance - amount) * 100) / 100;
      txNote = `Game bet${gameCode ? ` · ${gameCode}` : ''}`;
    } else if (action === 'win' || action === 'credit' || action === 'refund' || action === 'deposit') {
      if (amount < 0) {
        res.status(400).json({ error: 'Invalid win amount.' });
        return;
      }
      nextBalance = Math.round((user.balance + amount) * 100) / 100;
      txNote = `Game ${action === 'refund' ? 'refund' : 'win'}${gameCode ? ` · ${gameCode}` : ''}`;
    } else if (action === 'settle' || action === 'sync') {
      const delta = Math.round(cleanNumber(req.body?.delta, 0) * 100) / 100;
      if (user.balance + delta < 0) {
        res.status(400).json({ ok: false, error: 'Insufficient balance.', balance: user.balance, currency });
        return;
      }
      nextBalance = Math.round((user.balance + delta) * 100) / 100;
      txNote = `Game settle${gameCode ? ` · ${gameCode}` : ''}`;
    } else {
      res.status(400).json({ error: 'Unsupported wallet action.' });
      return;
    }

    user.balance = nextBalance;
    const now = new Date().toISOString();
    if (amount > 0 || action === 'settle' || action === 'sync') {
      s.transactions.unshift({
        id: createId('trx'),
        userId: user.id,
        userPhone: user.phone,
        type: 'adjustment',
        amount: action === 'bet' || action === 'debit' || action === 'withdraw' ? -amount : (action === 'settle' || action === 'sync' ? cleanNumber(req.body?.delta, 0) : amount),
        methodName: 'Live Game',
        accountNumber: '',
        trxId,
        note: txNote,
        status: 'approved',
        createdAt: now,
        updatedAt: now,
      });
      if (s.transactions.length > 500) s.transactions.length = 500;
    }
    if (trxId) {
      processedWalletTrxIds.set(trxId, { balance: user.balance, createdAt: Date.now() });
    }
    saveStore(s);
    res.json({ ok: true, playerId: user.id, balance: user.balance, currency });
  });

  // Game launch proxy (supports 'real' main balance mode and 'demo' free play mode)
  app.post('/api/games/:id/launch', async (req, res) => {
    const mode: 'real' | 'demo' = req.body?.mode === 'demo' ? 'demo' : 'real';
    const session = getSession(req);
    const s = loadStore();
    const game = s.games.find((g) => g.id === req.params.id && g.active);
    if (!game) {
      res.status(404).json({ error: 'Game not found or unavailable.' });
      return;
    }

    if (mode === 'real' && !session) {
      res.status(401).json({ error: 'Please log in to play with your main balance.' });
      return;
    }

    const user = session?.role === 'user' ? s.users.find((u) => u.id === session.userId) : null;
    if (mode === 'real' && session?.role === 'user') {
      if (!user) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }
      if (user.balance <= 0) {
        res.status(400).json({
          code: 'INSUFFICIENT_BALANCE',
          error: 'Your main balance is 0. Deposit first or choose Free Play.',
        });
        return;
      }
    }

    const launchToken = mode === 'real' && user ? createSessionToken() : '';
    if (launchToken && user) {
      gameLaunchSessions.set(launchToken, {
        token: launchToken,
        userId: user.id,
        gameId: game.id,
        gameCode: game.gameCode,
        expiresAt: Date.now() + 1000 * 60 * 60 * 24,
      });
    }

    const origin = getRequestOrigin(req);
    const callbackUrl = origin ? `${origin}/api/wallet/callback` : '';

    if (game.directLaunchUrl && isSafeHttpUrl(game.directLaunchUrl)) {
      const target = new URL(game.directLaunchUrl);
      target.searchParams.set('mode', mode);
      target.searchParams.set('demo', mode === 'demo' ? '1' : '0');
      if (mode === 'real' && user) {
        target.searchParams.set('player', user.id);
        target.searchParams.set('balance', String(user.balance));
        target.searchParams.set('currency', s.gameApi.currency || 'BDT');
        if (launchToken) target.searchParams.set('sessionToken', launchToken);
        if (callbackUrl) target.searchParams.set('callbackUrl', callbackUrl);
      }
      res.json({
        launchUrl: target.toString(),
        gameTitle: game.title,
        provider: game.provider,
        mode,
      });
      return;
    }

    // Simple Embed / Iframe mode (API key + provider iframe URL)
    if (s.gameApi.embedUrlTemplate && isSafeHttpUrl(s.gameApi.embedUrlTemplate)) {
      try {
        const launchUrl = new URL(s.gameApi.embedUrlTemplate);
        if (s.gameApi.apiKey && !launchUrl.searchParams.has('key') && !launchUrl.searchParams.has('apiKey') && !launchUrl.searchParams.has('api_key')) {
          launchUrl.searchParams.set('key', s.gameApi.apiKey);
        }
        launchUrl.searchParams.set('game', game.gameCode);
        launchUrl.searchParams.set('mode', mode);
        launchUrl.searchParams.set('demo', mode === 'demo' ? '1' : '0');
        launchUrl.searchParams.set('currency', s.gameApi.currency || 'BDT');
        launchUrl.searchParams.set('lang', s.gameApi.language || 'en');
        if (mode === 'real' && user) {
          launchUrl.searchParams.set('player', user.id);
          launchUrl.searchParams.set('playerId', user.id);
          launchUrl.searchParams.set('username', user.phone);
          launchUrl.searchParams.set('balance', String(user.balance));
          if (launchToken) launchUrl.searchParams.set('sessionToken', launchToken);
          if (callbackUrl) launchUrl.searchParams.set('callbackUrl', callbackUrl);
        } else {
          launchUrl.searchParams.delete('balance');
          launchUrl.searchParams.delete('sessionToken');
          launchUrl.searchParams.delete('callbackUrl');
          launchUrl.searchParams.set('player', user?.id || 'guest');
        }
        res.json({
          launchUrl: launchUrl.toString(),
          gameTitle: game.title,
          provider: game.provider,
          mode,
        });
        return;
      } catch {
        res.status(502).json({ error: 'Configured embed URL is invalid.' });
        return;
      }
    }

    if (!s.gameApi.baseUrl || !s.gameApi.apiKey) {
      res.status(503).json({ error: 'Game API is not configured yet. Please contact support.' });
      return;
    }
    try {
      const endpoint = buildApiEndpointUrl(s.gameApi.baseUrl, s.gameApi.launchEndpoint || '/games/launch');
      const headers = buildAggregatorHeaders(s.gameApi.apiKey, s.gameApi.secretKey, s.gameApi.agentCode);
      const response = await fetchExternalJson(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          gameCode: game.gameCode,
          game_code: game.gameCode,
          provider: game.provider,
          mode,
          demo: mode === 'demo',
          playerId: user?.id || 'guest',
          user_id: user?.id || 'guest',
          username: user?.phone || (mode === 'demo' ? 'guest' : s.admin.phone),
          balance: mode === 'real' ? (user?.balance ?? 0) : undefined,
          currency: s.gameApi.currency || 'BDT',
          language: s.gameApi.language || 'en',
          agentCode: s.gameApi.agentCode || undefined,
          sessionToken: launchToken || undefined,
          callbackUrl: mode === 'real' ? callbackUrl || undefined : undefined,
        }),
      });

      if (!response.ok) {
        res.status(502).json({ error: `Game provider returned status ${response.status}.` });
        return;
      }

      const payload = (response.body && typeof response.body === 'object') ? response.body as Record<string, unknown> : {};
      const nested = (payload.data && typeof payload.data === 'object') ? payload.data as Record<string, unknown> : {};
      const rawLaunch =
        payload.launchUrl ||
        payload.launch_url ||
        payload.gameUrl ||
        payload.game_url ||
        payload.url ||
        nested.launchUrl ||
        nested.launch_url ||
        nested.gameUrl ||
        nested.game_url ||
        nested.url;

      if (typeof rawLaunch !== 'string' || !isSafeHttpUrl(rawLaunch)) {
        res.status(502).json({ error: 'Game provider did not return a valid launch URL.' });
        return;
      }

      res.json({
        launchUrl: rawLaunch,
        gameTitle: game.title,
        provider: game.provider,
        mode,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to connect to Game API.';
      res.status(502).json({ error: message });
    }
  });

  // =========================================================================
  // ADMIN PANEL ROUTES (strictly protected by requireAdmin)
  // =========================================================================

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const s = loadStore();
    const pendingDeposits = s.transactions.filter((t) => t.type === 'deposit' && t.status === 'pending');
    const pendingWithdrawals = s.transactions.filter((t) => t.type === 'withdraw' && t.status === 'pending');
    const totalBalance = s.users.reduce((sum, u) => sum + u.balance, 0);

    res.json({
      metrics: {
        totalPlayers: s.users.length,
        activePlayers: s.users.filter((u) => u.status === 'active').length,
        totalBalance: Math.round(totalBalance * 100) / 100,
        totalGames: s.games.length,
        activeGames: s.games.filter((g) => g.active).length,
        pendingDeposits: pendingDeposits.length,
        pendingWithdrawals: pendingWithdrawals.length,
        pendingDepositVolume: Math.round(pendingDeposits.reduce((sum, t) => sum + t.amount, 0) * 100) / 100,
        pendingWithdrawVolume: Math.round(pendingWithdrawals.reduce((sum, t) => sum + t.amount, 0) * 100) / 100,
        gameApiConfigured: Boolean(s.gameApi.apiKey && (s.gameApi.baseUrl || s.gameApi.embedUrlTemplate)),
      },
      recentTransactions: s.transactions.slice(0, 10),
      auditLogs: s.auditLogs.slice(0, 20),
    });
  });

  app.get('/api/admin/game-api', requireAdmin, (_req, res) => {
    const s = loadStore();
    res.json({ config: toPublicGameApiConfig(s.gameApi) });
  });

  app.put('/api/admin/game-api', requireAdmin, (req, res) => {
    const s = loadStore();
    const rawBaseUrl = cleanText(req.body?.baseUrl, 500);
    if (rawBaseUrl) {
      try {
        validateExternalApiUrl(rawBaseUrl);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid API Base URL.' });
        return;
      }
    }

    // Allow pasting full <iframe> embed snippet OR plain embed URL
    const rawEmbedInput = cleanText(req.body?.embedInput, 2000);
    if (rawEmbedInput) {
      const srcMatch = rawEmbedInput.match(/src\s*=\s*["']([^"']+)["']/i);
      const extractedUrl = (srcMatch ? srcMatch[1] : rawEmbedInput).trim();
      try {
        const parsed = validateExternalApiUrl(extractedUrl);
        s.gameApi.embedUrlTemplate = parsed.toString();
        // Auto-extract key if embedded in iframe URL and no new key was pasted separately
        const urlKey = parsed.searchParams.get('key') || parsed.searchParams.get('apiKey') || parsed.searchParams.get('api_key');
        if (urlKey && !cleanText(req.body?.apiKey, 500)) {
          s.gameApi.apiKey = urlKey;
        }
        if (!rawBaseUrl && !s.gameApi.baseUrl) {
          s.gameApi.baseUrl = parsed.origin;
        }
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid iframe embed URL.' });
        return;
      }
    }
    if (req.body?.clearEmbed === true) {
      s.gameApi.embedUrlTemplate = '';
    }

    if (typeof req.body?.providerName === 'string') {
      s.gameApi.providerName = cleanText(req.body.providerName, 80);
    }
    if (typeof req.body?.baseUrl === 'string') {
      s.gameApi.baseUrl = rawBaseUrl;
    }
    if (typeof req.body?.agentCode === 'string') {
      s.gameApi.agentCode = cleanText(req.body.agentCode, 80);
    }
    if (typeof req.body?.gameListEndpoint === 'string') {
      s.gameApi.gameListEndpoint = cleanText(req.body.gameListEndpoint, 160) || '/games';
    }
    if (typeof req.body?.launchEndpoint === 'string') {
      s.gameApi.launchEndpoint = cleanText(req.body.launchEndpoint, 160) || '/games/launch';
    }
    if (typeof req.body?.currency === 'string') {
      s.gameApi.currency = cleanText(req.body.currency, 10).toUpperCase() || 'BDT';
    }
    if (typeof req.body?.language === 'string') {
      s.gameApi.language = cleanText(req.body.language, 10) || 'en';
    }

    // Write-only secret handling: only replace if admin entered a new value
    const newApiKey = cleanText(req.body?.apiKey, 500);
    if (newApiKey) s.gameApi.apiKey = newApiKey;
    if (req.body?.clearApiKey === true) s.gameApi.apiKey = '';

    const newSecretKey = cleanText(req.body?.secretKey, 500);
    if (newSecretKey) s.gameApi.secretKey = newSecretKey;
    if (req.body?.clearSecretKey === true) s.gameApi.secretKey = '';

    appendAuditLog(s, 'Updated Game API config', s.gameApi.providerName || s.gameApi.baseUrl || (s.gameApi.apiKey ? 'API key saved' : 'Cleared'));
    saveStore(s);
    res.json({ config: toPublicGameApiConfig(s.gameApi) });
  });

  app.post('/api/admin/game-api/quick-import', requireAdmin, (req, res) => {
    const s = loadStore();
    const rawCodes = cleanText(req.body?.gameCodes, 2000);
    const provider = cleanText(req.body?.providerName, 80) || s.gameApi.providerName || 'Provider';
    const rawCat = String(req.body?.category || 'slots') as GameItem['category'];
    const category = VALID_CATEGORIES.has(rawCat) ? rawCat : 'slots';

    const codes = rawCodes
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);

    if (codes.length === 0) {
      res.status(400).json({ error: 'Enter at least one game code (e.g. super-ace).' });
      return;
    }

    let added = 0;
    let skipped = 0;
    for (const code of codes.slice(0, 100)) {
      const exists = s.games.some((g) => g.gameCode.toLowerCase() === code.toLowerCase());
      if (exists) {
        skipped += 1;
        continue;
      }
      const title = code
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
        .trim();
      s.games.push({
        id: createId('gm'),
        gameCode: code,
        title,
        provider,
        category,
        thumbnailUrl: '',
        directLaunchUrl: '',
        isHot: true,
        active: true,
        source: 'api',
        createdAt: new Date().toISOString(),
      });
      added += 1;
    }

    s.gameApi.lastSyncedAt = new Date().toISOString();
    s.gameApi.lastSyncCount = added;
    s.gameApi.lastSyncError = null;
    appendAuditLog(s, 'Quick imported games', `Added ${added}, skipped ${skipped}`);
    saveStore(s);

    res.json({
      ok: true,
      added,
      skipped,
      total: s.games.length,
      config: toPublicGameApiConfig(s.gameApi),
    });
  });

  app.post('/api/admin/game-api/test', requireAdmin, async (_req, res) => {
    const s = loadStore();
    if (!s.gameApi.apiKey) {
      res.status(400).json({ error: 'Save your API Key first.' });
      return;
    }
    const targetUrl = s.gameApi.embedUrlTemplate || s.gameApi.baseUrl;
    if (!targetUrl) {
      res.status(400).json({ error: 'Add an iframe embed code or API Base URL first.' });
      return;
    }
    if (/^https?:\/\/ais-dev-/i.test(targetUrl)) {
      res.status(502).json({
        ok: false,
        error: 'This provider URL is a private AI Studio dev preview (ais-dev). It redirects to login and blocks external sites/iframes. Ask the provider to publish/deploy their app to a public URL.',
      });
      return;
    }
    if (!s.gameApi.baseUrl && s.gameApi.embedUrlTemplate) {
      res.json({
        ok: true,
        status: 200,
        detectedGames: s.games.length,
        message: 'API Key and iframe embed URL are saved and ready to launch games.',
      });
      return;
    }
    try {
      const url = buildApiEndpointUrl(s.gameApi.baseUrl, s.gameApi.gameListEndpoint || '/games');
      const headers = buildAggregatorHeaders(s.gameApi.apiKey, s.gameApi.secretKey, s.gameApi.agentCode);
      const response = await fetchExternalJson(url, { method: 'GET', headers });
      if (!response.ok) {
        s.gameApi.lastSyncError = `HTTP ${response.status} from provider`;
        saveStore(s);
        res.status(502).json({
          ok: false,
          status: response.status,
          error: `Provider responded with HTTP ${response.status}. Check your endpoint and API key.`,
        });
        return;
      }
      const items = extractGameArray(response.body);
      s.gameApi.lastSyncError = null;
      saveStore(s);
      res.json({
        ok: true,
        status: response.status,
        detectedGames: items.length,
        message: items.length > 0
          ? `Connected successfully. Detected ${items.length} games ready to sync.`
          : 'Connected successfully (HTTP 200), but no game list array was detected in the response.',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed.';
      s.gameApi.lastSyncError = msg;
      saveStore(s);
      res.status(502).json({ ok: false, error: msg });
    }
  });

  app.post('/api/admin/game-api/sync', requireAdmin, async (_req, res) => {
    const s = loadStore();
    if (!s.gameApi.baseUrl || !s.gameApi.apiKey) {
      res.status(400).json({ error: 'Configure and save your Game API Base URL and API Key first.' });
      return;
    }
    try {
      const url = buildApiEndpointUrl(s.gameApi.baseUrl, s.gameApi.gameListEndpoint || '/games');
      const headers = buildAggregatorHeaders(s.gameApi.apiKey, s.gameApi.secretKey, s.gameApi.agentCode);
      const response = await fetchExternalJson(url, { method: 'GET', headers });
      if (!response.ok) {
        s.gameApi.lastSyncError = `Sync failed (HTTP ${response.status})`;
        saveStore(s);
        res.status(502).json({ error: `Provider returned HTTP ${response.status}.` });
        return;
      }
      const rawGames = extractGameArray(response.body);
      let added = 0;
      let updated = 0;

      for (const raw of rawGames) {
        const gameCode = cleanText(
          String(raw.gameCode ?? raw.game_code ?? raw.code ?? raw.id ?? raw.slug ?? ''),
          100
        );
        const title = cleanText(
          String(raw.title ?? raw.name ?? raw.gameName ?? raw.game_name ?? gameCode),
          120
        );
        if (!gameCode || !title) continue;
        const provider = cleanText(
          String(raw.provider ?? raw.vendor ?? raw.studio ?? s.gameApi.providerName ?? 'Provider'),
          80
        );
        const category = normalizeCategory(raw.category ?? raw.type ?? raw.gameType ?? raw.game_type);
        const rawThumb = String(
          raw.thumbnailUrl ??
            raw.thumbnail ??
            raw.thumb ??
            raw.cover_portrait ??
            raw.cover_landscape ??
            raw.image ??
            raw.img ??
            raw.icon ??
            ''
        );
        const thumbnailUrl = isSafeHttpUrl(rawThumb) ? rawThumb : '';
        const rawLaunchTemplate = String(raw.launchUrl ?? raw.launch_url ?? raw.embed_url ?? raw.url ?? '');
        const resolvedLaunch = rawLaunchTemplate
          .replace(/\{key\}/g, encodeURIComponent(s.gameApi.apiKey || ''))
          .replace(/\{lang\}/g, encodeURIComponent(s.gameApi.language || 'en'));
        const directLaunchUrl = isSafeHttpUrl(resolvedLaunch) ? resolvedLaunch : '';
        const isHot = Boolean(raw.isHot ?? raw.hot ?? raw.featured ?? false);

        const existing = s.games.find((g) => g.gameCode === gameCode && g.provider === provider);
        if (existing) {
          existing.title = title;
          existing.category = category;
          if (thumbnailUrl) existing.thumbnailUrl = thumbnailUrl;
          if (directLaunchUrl) existing.directLaunchUrl = directLaunchUrl;
          updated += 1;
        } else {
          s.games.push({
            id: createId('gm'),
            gameCode,
            title,
            provider,
            category,
            thumbnailUrl,
            directLaunchUrl,
            isHot,
            active: true,
            source: 'api',
            createdAt: new Date().toISOString(),
          });
          added += 1;
        }
      }

      s.gameApi.lastSyncedAt = new Date().toISOString();
      s.gameApi.lastSyncCount = added + updated;
      s.gameApi.lastSyncError = null;
      appendAuditLog(s, 'Synced games from API', `Added ${added}, updated ${updated} games`);
      saveStore(s);

      res.json({
        ok: true,
        added,
        updated,
        total: s.games.length,
        config: toPublicGameApiConfig(s.gameApi),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed.';
      s.gameApi.lastSyncError = msg;
      saveStore(s);
      res.status(502).json({ error: msg });
    }
  });

  // Games CRUD
  app.get('/api/admin/games', requireAdmin, (_req, res) => {
    const s = loadStore();
    res.json({ games: s.games });
  });

  app.post('/api/admin/games', requireAdmin, (req, res) => {
    const s = loadStore();
    const title = cleanText(req.body?.title, 120);
    const gameCode = cleanText(req.body?.gameCode, 100);
    const provider = cleanText(req.body?.provider, 80);
    const rawCat = String(req.body?.category || 'slots') as GameItem['category'];
    const category = VALID_CATEGORIES.has(rawCat) ? rawCat : 'slots';
    const thumbnailUrl = cleanText(req.body?.thumbnailUrl, 500);
    const directLaunchUrl = cleanText(req.body?.directLaunchUrl, 500);
    const isHot = Boolean(req.body?.isHot);

    if (!title || !gameCode) {
      res.status(400).json({ error: 'Title and game code are required.' });
      return;
    }
    if (thumbnailUrl && !isSafeHttpUrl(thumbnailUrl)) {
      res.status(400).json({ error: 'Thumbnail URL must start with http:// or https://' });
      return;
    }
    if (directLaunchUrl && !isSafeHttpUrl(directLaunchUrl)) {
      res.status(400).json({ error: 'Direct launch URL must start with http:// or https://' });
      return;
    }

    const game: GameItem = {
      id: createId('gm'),
      gameCode,
      title,
      provider: provider || 'Custom',
      category,
      thumbnailUrl,
      directLaunchUrl,
      isHot,
      active: true,
      source: 'manual',
      createdAt: new Date().toISOString(),
    };
    s.games.unshift(game);
    appendAuditLog(s, 'Added game', `${game.title} (${game.gameCode})`);
    saveStore(s);
    res.status(201).json({ game });
  });

  app.patch('/api/admin/games/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    const game = s.games.find((g) => g.id === req.params.id);
    if (!game) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') game.active = req.body.active;
    if (typeof req.body?.isHot === 'boolean') game.isHot = req.body.isHot;
    if (typeof req.body?.title === 'string') game.title = cleanText(req.body.title, 120) || game.title;
    if (typeof req.body?.category === 'string' && VALID_CATEGORIES.has(req.body.category as GameItem['category'])) {
      game.category = req.body.category as GameItem['category'];
    }
    saveStore(s);
    res.json({ game });
  });

  app.delete('/api/admin/games/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    const idx = s.games.findIndex((g) => g.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Game not found.' });
      return;
    }
    const [removed] = s.games.splice(idx, 1);
    appendAuditLog(s, 'Deleted game', removed.title);
    saveStore(s);
    res.json({ ok: true });
  });

  // Players management
  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    const s = loadStore();
    const users = s.users.map((u) => ({
      id: u.id,
      phone: u.phone,
      balance: u.balance,
      rebateBalance: u.rebateBalance,
      referralCode: u.referralCode,
      referredCount: s.users.filter((other) => other.referredBy === u.id).length,
      status: u.status,
      createdAt: u.createdAt,
    }));
    res.json({ users });
  });

  app.post('/api/admin/users/:id/balance', requireAdmin, (req, res) => {
    const s = loadStore();
    const user = s.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    const delta = Math.round(cleanNumber(req.body?.amount, 0) * 100) / 100;
    const note = cleanText(req.body?.note, 160);
    if (!delta || Math.abs(delta) > 10000000) {
      res.status(400).json({ error: 'Enter a non-zero adjustment amount.' });
      return;
    }
    const nextBalance = Math.round((user.balance + delta) * 100) / 100;
    if (nextBalance < 0) {
      res.status(400).json({ error: 'Adjustment would result in a negative balance.' });
      return;
    }
    user.balance = nextBalance;
    const now = new Date().toISOString();
    s.transactions.unshift({
      id: createId('trx'),
      userId: user.id,
      userPhone: user.phone,
      type: 'adjustment',
      amount: delta,
      methodName: 'Admin Adjustment',
      accountNumber: '',
      trxId: '',
      note,
      status: 'approved',
      createdAt: now,
      updatedAt: now,
    });
    appendAuditLog(s, 'Adjusted player balance', `${user.phone}: ${delta > 0 ? '+' : ''}${delta}`);
    saveStore(s);
    res.json({ user: toAuthUser(user) });
  });

  app.patch('/api/admin/users/:id/status', requireAdmin, (req, res) => {
    const s = loadStore();
    const user = s.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'Player not found.' });
      return;
    }
    const nextStatus = req.body?.status === 'suspended' ? 'suspended' : 'active';
    user.status = nextStatus;
    if (nextStatus === 'suspended') {
      for (const [token, sess] of sessions.entries()) {
        if (sess.userId === user.id) sessions.delete(token);
      }
    }
    appendAuditLog(s, 'Updated player status', `${user.phone} -> ${nextStatus}`);
    saveStore(s);
    res.json({ status: user.status });
  });

  // Transactions management
  app.get('/api/admin/transactions', requireAdmin, (_req, res) => {
    const s = loadStore();
    res.json({ transactions: s.transactions });
  });

  app.post('/api/admin/transactions/:id/decide', requireAdmin, (req, res) => {
    const s = loadStore();
    const trx = s.transactions.find((t) => t.id === req.params.id);
    if (!trx) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    if (trx.status !== 'pending') {
      res.status(400).json({ error: 'Transaction has already been processed.' });
      return;
    }
    const decision = req.body?.decision === 'approved' ? 'approved' : 'rejected';
    const note = cleanText(req.body?.note, 160);
    const user = s.users.find((u) => u.id === trx.userId);

    if (trx.type === 'deposit' && decision === 'approved' && user) {
      user.balance = Math.round((user.balance + trx.amount) * 100) / 100;
    }
    if (trx.type === 'withdraw' && decision === 'rejected' && user) {
      user.balance = Math.round((user.balance + trx.amount) * 100) / 100;
    }
    trx.status = decision;
    if (note) trx.note = note;
    trx.updatedAt = new Date().toISOString();

    if (user) {
      pushMemberMessage(
        s,
        user.id,
        'inbox',
        'Platform',
        `${trx.type === 'deposit' ? 'Deposit' : 'Withdrawal'} ${decision === 'approved' ? 'Success' : 'Rejected'}`,
        `${trx.type === 'deposit' ? 'Deposit' : 'Withdrawal'} of ${s.settings.currencySymbol}${trx.amount.toFixed(2)} was ${decision}.${note ? ` Note: ${note}` : ''}`
      );
    }

    appendAuditLog(s, `${decision === 'approved' ? 'Approved' : 'Rejected'} ${trx.type}`, `${trx.userPhone} · ${trx.amount}`);
    saveStore(s);
    res.json({ transaction: trx });
  });

  // Admin: Rewards & Bonus Rules Management
  app.get('/api/admin/rewards', requireAdmin, (_req, res) => {
    const s = loadStore();
    res.json({ rewards: s.rewards });
  });

  app.post('/api/admin/rewards/bonus', requireAdmin, (req, res) => {
    const title = cleanText(req.body?.title, 100);
    if (!title) {
      res.status(400).json({ error: 'Bonus title is required.' });
      return;
    }
    const bonusAmount = Math.round(Math.max(0, cleanNumber(req.body?.bonusAmount, 0)) * 100) / 100;
    if (bonusAmount <= 0) {
      res.status(400).json({ error: 'Bonus amount must be greater than 0.' });
      return;
    }
    const s = loadStore();
    const rule = {
      id: createId('bns'),
      title,
      badgeLabel: cleanText(req.body?.badgeLabel, 40) || 'REWARD VOUCHER',
      description: cleanText(req.body?.description, 280),
      minDeposit: Math.max(0, cleanNumber(req.body?.minDeposit, 0)),
      minBet: Math.max(0, cleanNumber(req.body?.minBet, 0)),
      bonusAmount,
      expiresAt: cleanText(req.body?.expiresAt, 20),
      active: req.body?.active !== false,
      createdAt: new Date().toISOString(),
    };
    s.rewards.bonusRules.unshift(rule);
    appendAuditLog(s, 'Added bonus rule', `${rule.title} (+${bonusAmount})`);
    saveStore(s);
    res.status(201).json({ rule, rewards: s.rewards });
  });

  app.patch('/api/admin/rewards/bonus/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    const rule = s.rewards.bonusRules.find((r) => r.id === req.params.id);
    if (!rule) {
      res.status(404).json({ error: 'Bonus rule not found.' });
      return;
    }
    if (req.body?.active !== undefined) rule.active = Boolean(req.body.active);
    saveStore(s);
    res.json({ rule, rewards: s.rewards });
  });

  app.delete('/api/admin/rewards/bonus/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    s.rewards.bonusRules = s.rewards.bonusRules.filter((r) => r.id !== req.params.id);
    saveStore(s);
    res.json({ rewards: s.rewards });
  });

  app.put('/api/admin/rewards/signin', requireAdmin, (req, res) => {
    const s = loadStore();
    const rawDays = Array.isArray(req.body?.days) ? req.body.days : [];
    const days = [1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
      const found = rawDays.find((d: { day?: number }) => Number(d?.day) === dayNum);
      return {
        day: dayNum,
        bonusAmount: Math.max(0, Math.round(cleanNumber(found?.bonusAmount, 0) * 100) / 100),
        extraLabel: cleanText(found?.extraLabel, 40),
      };
    });
    s.rewards.signInPlan = {
      enabled: Boolean(req.body?.enabled),
      title: cleanText(req.body?.title, 80) || 'Daily Check-In',
      minDeposit: Math.max(0, cleanNumber(req.body?.minDeposit, 0)),
      minBet: Math.max(0, cleanNumber(req.body?.minBet, 0)),
      rules: cleanText(req.body?.rules, 600),
      days,
    };
    appendAuditLog(s, 'Updated Daily Sign-In plan', s.rewards.signInPlan.enabled ? 'Enabled' : 'Disabled');
    saveStore(s);
    res.json({ rewards: s.rewards });
  });

  app.post('/api/admin/rewards/rescue', requireAdmin, (req, res) => {
    const title = cleanText(req.body?.title, 100);
    if (!title) {
      res.status(400).json({ error: 'Title is required.' });
      return;
    }
    const cashbackPercent = Math.min(100, Math.max(0.1, cleanNumber(req.body?.cashbackPercent, 0)));
    const s = loadStore();
    const rule = {
      id: createId('rsc'),
      title,
      gameType: cleanText(req.body?.gameType, 40) || 'Slots',
      minLoss: Math.max(0, cleanNumber(req.body?.minLoss, 1)),
      cashbackPercent,
      voucherLabel: cleanText(req.body?.voucherLabel, 60),
      active: true,
      createdAt: new Date().toISOString(),
    };
    s.rewards.rescueRules.push(rule);
    appendAuditLog(s, 'Added rescue fund rule', `${rule.title} (${cashbackPercent}%)`);
    saveStore(s);
    res.status(201).json({ rule, rewards: s.rewards });
  });

  app.delete('/api/admin/rewards/rescue/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    s.rewards.rescueRules = s.rewards.rescueRules.filter((r) => r.id !== req.params.id);
    saveStore(s);
    res.json({ rewards: s.rewards });
  });

  app.post('/api/admin/rewards/milestones', requireAdmin, (req, res) => {
    const requiredReferrals = Math.max(1, Math.floor(cleanNumber(req.body?.requiredReferrals, 0)));
    const bonusAmount = Math.round(Math.max(0, cleanNumber(req.body?.bonusAmount, 0)) * 100) / 100;
    if (bonusAmount <= 0) {
      res.status(400).json({ error: 'Bonus amount must be greater than 0.' });
      return;
    }
    const s = loadStore();
    const milestone = {
      id: createId('rms'),
      requiredReferrals,
      bonusAmount,
      active: true,
      createdAt: new Date().toISOString(),
    };
    s.rewards.referralMilestones.push(milestone);
    s.rewards.referralMilestones.sort((a, b) => a.requiredReferrals - b.requiredReferrals);
    appendAuditLog(s, 'Added referral milestone', `${requiredReferrals} invites -> ${bonusAmount}`);
    saveStore(s);
    res.status(201).json({ milestone, rewards: s.rewards });
  });

  app.delete('/api/admin/rewards/milestones/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    s.rewards.referralMilestones = s.rewards.referralMilestones.filter((m) => m.id !== req.params.id);
    saveStore(s);
    res.json({ rewards: s.rewards });
  });

  app.post('/api/admin/rewards/promo-codes', requireAdmin, (req, res) => {
    const code = cleanText(req.body?.code, 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 3) {
      res.status(400).json({ error: 'Promo code must be at least 3 alphanumeric characters.' });
      return;
    }
    const bonusAmount = Math.round(Math.max(0, cleanNumber(req.body?.bonusAmount, 0)) * 100) / 100;
    if (bonusAmount <= 0) {
      res.status(400).json({ error: 'Bonus amount must be greater than 0.' });
      return;
    }
    const s = loadStore();
    if (s.rewards.promoCodes.some((p) => p.code === code)) {
      res.status(409).json({ error: 'This promo code already exists.' });
      return;
    }
    const promo = {
      id: createId('prm'),
      code,
      bonusAmount,
      maxUses: Math.max(1, Math.floor(cleanNumber(req.body?.maxUses, 100))),
      usedCount: 0,
      expiresAt: cleanText(req.body?.expiresAt, 20),
      isPublic: Boolean(req.body?.isPublic),
      active: true,
      createdAt: new Date().toISOString(),
    };
    s.rewards.promoCodes.unshift(promo);
    appendAuditLog(s, 'Created promo code', `${promo.code} (+${bonusAmount})`);
    saveStore(s);
    res.status(201).json({ promo, rewards: s.rewards });
  });

  app.patch('/api/admin/rewards/promo-codes/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    const promo = s.rewards.promoCodes.find((p) => p.id === req.params.id);
    if (!promo) {
      res.status(404).json({ error: 'Promo code not found.' });
      return;
    }
    if (req.body?.active !== undefined) promo.active = Boolean(req.body.active);
    if (req.body?.isPublic !== undefined) promo.isPublic = Boolean(req.body.isPublic);
    saveStore(s);
    res.json({ promo, rewards: s.rewards });
  });

  app.delete('/api/admin/rewards/promo-codes/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    s.rewards.promoCodes = s.rewards.promoCodes.filter((p) => p.id !== req.params.id);
    saveStore(s);
    res.json({ rewards: s.rewards });
  });

  // Content & Settings
  app.get('/api/admin/content', requireAdmin, (_req, res) => {
    const s = loadStore();
    res.json({
      settings: s.settings,
      announcement: s.announcement,
      supportLinks: s.supportLinks,
      banners: s.banners.slice().sort((a, b) => a.order - b.order),
      promotions: s.promotions,
      missions: s.missions,
      vipLevels: s.vipLevels.slice().sort((a, b) => a.minTurnover - b.minTurnover),
      paymentMethods: s.paymentMethods,
    });
  });

  app.put('/api/admin/announcement', requireAdmin, (req, res) => {
    const s = loadStore();
    s.announcement = cleanText(req.body?.announcement, 300);
    appendAuditLog(s, 'Updated announcement', s.announcement ? 'Published notice' : 'Cleared notice');
    saveStore(s);
    res.json({ announcement: s.announcement });
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const s = loadStore();
    s.settings.siteName = cleanText(req.body?.siteName, 40) || 'dockplay';
    s.settings.currencySymbol = cleanText(req.body?.currencySymbol, 6) || '৳';
    if (req.body?.defaultLanguage === 'en' || req.body?.defaultLanguage === 'bn') {
      s.settings.defaultLanguage = req.body.defaultLanguage;
    }
    if (typeof req.body?.registrationOpen === 'boolean') s.settings.registrationOpen = req.body.registrationOpen;
    if (typeof req.body?.maintenanceMode === 'boolean') s.settings.maintenanceMode = req.body.maintenanceMode;
    appendAuditLog(s, 'Updated site settings', s.settings.siteName);
    saveStore(s);
    res.json({ settings: s.settings });
  });

  app.put('/api/admin/support', requireAdmin, (req, res) => {
    const s = loadStore();
    const fields = ['whatsapp', 'facebook', 'telegram', 'liveChat'] as const;
    for (const key of fields) {
      const val = cleanText(req.body?.[key], 300);
      if (val && !isSafeHttpUrl(val)) {
        res.status(400).json({ error: `Invalid URL for ${key}. Must start with http:// or https://` });
        return;
      }
      s.supportLinks[key] = val;
    }
    appendAuditLog(s, 'Updated support links', 'Saved contact channels');
    saveStore(s);
    res.json({ supportLinks: s.supportLinks });
  });

  // Banners
  app.post('/api/admin/banners', requireAdmin, (req, res) => {
    const s = loadStore();
    const title = cleanText(req.body?.title, 100);
    const imageUrl = cleanText(req.body?.imageUrl, 500);
    const targetUrl = cleanText(req.body?.targetUrl, 500);
    if (!imageUrl || !isSafeHttpUrl(imageUrl)) {
      res.status(400).json({ error: 'A valid http/https banner image URL is required.' });
      return;
    }
    if (targetUrl && !isSafeHttpUrl(targetUrl)) {
      res.status(400).json({ error: 'Target link must start with http:// or https://' });
      return;
    }
    const item = {
      id: createId('bnr'),
      title: title || 'Banner',
      imageUrl,
      targetUrl,
      order: s.banners.length,
      active: true,
      createdAt: new Date().toISOString(),
    };
    s.banners.push(item);
    appendAuditLog(s, 'Added banner', item.title);
    saveStore(s);
    res.status(201).json({ banner: item });
  });

  app.delete('/api/admin/banners/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    s.banners = s.banners.filter((b) => b.id !== req.params.id);
    saveStore(s);
    res.json({ ok: true });
  });

  // Promotions
  app.post('/api/admin/promotions', requireAdmin, (req, res) => {
    const s = loadStore();
    const title = cleanText(req.body?.title, 120);
    const description = cleanText(req.body?.description, 600);
    const imageUrl = cleanText(req.body?.imageUrl, 500);
    const bonusLabel = cleanText(req.body?.bonusLabel, 40);
    if (!title) {
      res.status(400).json({ error: 'Promotion title is required.' });
      return;
    }
    if (imageUrl && !isSafeHttpUrl(imageUrl)) {
      res.status(400).json({ error: 'Image URL must start with http:// or https://' });
      return;
    }
    const item = {
      id: createId('prm'),
      title,
      description,
      imageUrl,
      bonusLabel,
      active: true,
      createdAt: new Date().toISOString(),
    };
    s.promotions.unshift(item);
    appendAuditLog(s, 'Added promotion', item.title);
    saveStore(s);
    res.status(201).json({ promotion: item });
  });

  app.delete('/api/admin/promotions/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    s.promotions = s.promotions.filter((p) => p.id !== req.params.id);
    saveStore(s);
    res.json({ ok: true });
  });

  // Missions
  app.post('/api/admin/missions', requireAdmin, (req, res) => {
    const s = loadStore();
    const title = cleanText(req.body?.title, 120);
    const description = cleanText(req.body?.description, 400);
    const requirement = cleanText(req.body?.requirement, 120);
    const rewardAmount = Math.max(0, cleanNumber(req.body?.rewardAmount, 0));
    if (!title) {
      res.status(400).json({ error: 'Mission title is required.' });
      return;
    }
    const item = {
      id: createId('msn'),
      title,
      description,
      rewardAmount,
      requirement,
      active: true,
      createdAt: new Date().toISOString(),
    };
    s.missions.unshift(item);
    appendAuditLog(s, 'Added mission', item.title);
    saveStore(s);
    res.status(201).json({ mission: item });
  });

  app.delete('/api/admin/missions/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    s.missions = s.missions.filter((m) => m.id !== req.params.id);
    saveStore(s);
    res.json({ ok: true });
  });

  // VIP Levels
  app.post('/api/admin/vip', requireAdmin, (req, res) => {
    const s = loadStore();
    const levelName = cleanText(req.body?.levelName, 60);
    const minTurnover = Math.max(0, cleanNumber(req.body?.minTurnover, 0));
    const rebatePercent = Math.max(0, Math.min(100, cleanNumber(req.body?.rebatePercent, 0)));
    const upgradeBonus = Math.max(0, cleanNumber(req.body?.upgradeBonus, 0));
    if (!levelName) {
      res.status(400).json({ error: 'VIP level name is required.' });
      return;
    }
    const item = {
      id: createId('vip'),
      levelName,
      minTurnover,
      rebatePercent,
      upgradeBonus,
      createdAt: new Date().toISOString(),
    };
    s.vipLevels.push(item);
    appendAuditLog(s, 'Added VIP tier', item.levelName);
    saveStore(s);
    res.status(201).json({ vipLevel: item });
  });

  app.delete('/api/admin/vip/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    s.vipLevels = s.vipLevels.filter((v) => v.id !== req.params.id);
    saveStore(s);
    res.json({ ok: true });
  });

  // Payment Methods
  app.post('/api/admin/payment-methods', requireAdmin, (req, res) => {
    const s = loadStore();
    const name = cleanText(req.body?.name, 80);
    const typeRaw = String(req.body?.type || 'bkash');
    const validTypes = new Set(['bkash', 'nagad', 'rocket', 'bank', 'usdt', 'other']);
    const type = (validTypes.has(typeRaw) ? typeRaw : 'other') as 'bkash' | 'nagad' | 'rocket' | 'bank' | 'usdt' | 'other';
    const accountNumber = cleanText(req.body?.accountNumber, 120);
    const accountName = cleanText(req.body?.accountName, 120);
    const minAmount = Math.max(0, cleanNumber(req.body?.minAmount, 100));
    const maxAmount = Math.max(minAmount, cleanNumber(req.body?.maxAmount, 50000));
    const instructions = cleanText(req.body?.instructions, 300);
    if (!name || !accountNumber) {
      res.status(400).json({ error: 'Method name and account number are required.' });
      return;
    }
    const item = {
      id: createId('pm'),
      name,
      type,
      accountNumber,
      accountName,
      minAmount,
      maxAmount,
      instructions,
      active: true,
      createdAt: new Date().toISOString(),
    };
    s.paymentMethods.push(item);
    appendAuditLog(s, 'Added payment method', `${item.name} (${item.accountNumber})`);
    saveStore(s);
    res.status(201).json({ paymentMethod: item });
  });

  app.delete('/api/admin/payment-methods/:id', requireAdmin, (req, res) => {
    const s = loadStore();
    s.paymentMethods = s.paymentMethods.filter((pm) => pm.id !== req.params.id);
    saveStore(s);
    res.json({ ok: true });
  });

  // Admin password change
  app.post('/api/admin/password', requireAdmin, (req, res) => {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    const s = loadStore();
    const envAdminPass = process.env.ADMIN_PASSWORD;
    const valid = Boolean(
      (envAdminPass && currentPassword === envAdminPass) ||
      verifyPassword(currentPassword, s.admin.passwordHash)
    );
    if (!valid) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    s.admin.passwordHash = hashPassword(newPassword);
    s.admin.updatedAt = new Date().toISOString();
    appendAuditLog(s, 'Changed admin password', 'Credentials updated');
    saveStore(s);
    res.json({ ok: true });
  });

  // Admin: safe export bundle for publishing directly to Firebase Firestore (zero secrets)
  app.get('/api/admin/cloud-export', requireAdmin, (_req, res) => {
    const s = loadStore();
    const publicPromoCodes = (s.rewards.promoCodes || [])
      .filter((c) => c.active && c.isPublic && isNotExpired(c.expiresAt) && c.usedCount < c.maxUses)
      .map((c) => ({
        id: c.id,
        code: c.code,
        bonusAmount: c.bonusAmount,
        expiresAt: c.expiresAt,
        remainingUses: Math.max(0, c.maxUses - c.usedCount),
      }));

    res.json({
      bootstrap: {
        settings: s.settings,
        announcement: s.announcement,
        banners: s.banners.filter((b) => b.active).sort((a, b) => a.order - b.order),
        games: s.games.filter((g) => g.active),
        promotions: s.promotions.filter((p) => p.active),
        missions: s.missions.filter((m) => m.active),
        vipLevels: s.vipLevels.slice().sort((a, b) => a.minTurnover - b.minTurnover),
        paymentMethods: s.paymentMethods.filter((pm) => pm.active),
        supportLinks: s.supportLinks,
        gameApiReady: Boolean(s.gameApi.baseUrl && s.gameApi.apiKey),
      },
      rewards: {
        bonusRules: (s.rewards.bonusRules || []).filter((r) => r.active && isNotExpired(r.expiresAt)),
        signInPlan: s.rewards.signInPlan,
        rescueRules: (s.rewards.rescueRules || []).filter((r) => r.active),
        referralMilestones: (s.rewards.referralMilestones || []).filter((m) => m.active),
        publicPromoCodes,
      },
    });
  });

  // Unknown API route returns JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Vite dev / static production serving
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`dockplay server running on http://0.0.0.0:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start dockplay server:', err);
  process.exit(1);
});

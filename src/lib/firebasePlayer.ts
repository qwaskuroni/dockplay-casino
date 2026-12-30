import {
  collection,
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
} from 'firebase/firestore';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import type {
  AuthUser,
  LinkedWalletItem,
  MemberSummary,
  TransactionItem,
} from '../types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { ensureFirestorePlayerProfile } from './firebaseStore';

const MAX_STR = (v: unknown, maxLen: number): string => String(v ?? '').trim().slice(0, maxLen);

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '-');
}

const PROVIDER_LABELS: Record<LinkedWalletItem['provider'], string> = {
  bkash: 'bKash',
  nagad: 'Nagad',
  rocket: 'Rocket',
  bank: 'Bank',
  usdt: 'USDT',
  other: 'Other',
};

export function isCloudPlayerToken(token: string | null | undefined): boolean {
  if (!token || !auth.currentUser) return false;
  return token.split('.').length === 3;
}

async function ensureUid(): Promise<string> {
  const fbUser = auth.currentUser;
  if (!fbUser) throw new Error('Please login first.');
  // Guarantee users/{uid} exists before creating subcollection records
  await ensureFirestorePlayerProfile(fbUser);
  return fbUser.uid;
}

export async function loadCloudPlayerTransactions(): Promise<TransactionItem[]> {
  const fbUser = auth.currentUser;
  if (!fbUser) return [];
  const uid = fbUser.uid;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'transactions'),
        where('ownerId', '==', uid),
        limit(100)
      )
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        const createdIso =
          typeof data.createdAt?.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
        return {
          id: String(data.id || d.id),
          userId: uid,
          userPhone: fbUser.email || fbUser.phoneNumber || uid.slice(0, 10),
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
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/transactions`);
  }
}

export async function submitCloudDeposit(input: {
  amount: number;
  methodName: string;
  accountNumber: string;
  trxId: string;
  currentUser: AuthUser;
}): Promise<{ transaction: TransactionItem; user: AuthUser }> {
  const uid = await ensureUid();
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Enter a valid deposit amount.');
  }
  const trxId = MAX_STR(input.trxId, 120);
  if (!trxId) {
    throw new Error('Transaction ID (TrxID) is required.');
  }
  const txId = makeId('dep');
  const nowIso = new Date().toISOString();
  const docData = {
    id: txId,
    ownerId: uid,
    type: 'deposit' as const,
    amount,
    methodName: MAX_STR(input.methodName || 'Deposit', 80) || 'Deposit',
    accountNumber: MAX_STR(input.accountNumber, 120),
    trxId,
    status: 'pending' as const,
    note: '',
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'transactions', txId), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/transactions/${txId}`);
  }
  const tx: TransactionItem = {
    id: txId,
    userId: uid,
    userPhone: input.currentUser.phone,
    type: 'deposit',
    amount,
    methodName: docData.methodName,
    accountNumber: docData.accountNumber,
    trxId,
    note: '',
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return { transaction: tx, user: input.currentUser };
}

export async function submitCloudWithdraw(input: {
  amount: number;
  methodName: string;
  accountNumber: string;
  currentUser: AuthUser;
}): Promise<{ transaction: TransactionItem; user: AuthUser }> {
  const uid = await ensureUid();
  const amount = Math.round(Number(input.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Enter a valid withdrawal amount.');
  }
  const userSnap = await getDoc(doc(db, 'users', uid));
  const liveBalance = userSnap.exists() ? Number(userSnap.data().balance || 0) : 0;
  if (amount > liveBalance) {
    throw new Error('Insufficient balance for this withdrawal.');
  }
  const txId = makeId('wdr');
  const nowIso = new Date().toISOString();
  const docData = {
    id: txId,
    ownerId: uid,
    type: 'withdraw' as const,
    amount,
    methodName: MAX_STR(input.methodName || 'Withdraw', 80) || 'Withdraw',
    accountNumber: MAX_STR(input.accountNumber, 120),
    trxId: '',
    status: 'pending' as const,
    note: '',
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'transactions', txId), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/transactions/${txId}`);
  }
  const tx: TransactionItem = {
    id: txId,
    userId: uid,
    userPhone: input.currentUser.phone,
    type: 'withdraw',
    amount,
    methodName: docData.methodName,
    accountNumber: docData.accountNumber,
    trxId: '',
    note: '',
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return {
    transaction: tx,
    user: { ...input.currentUser, balance: liveBalance },
  };
}

export async function refreshCloudPlayerBalance(): Promise<{
  balance: number;
  rebateBalance: number;
}> {
  const fbUser = auth.currentUser;
  if (!fbUser) return { balance: 0, rebateBalance: 0 };
  const snap = await getDoc(doc(db, 'users', fbUser.uid));
  if (!snap.exists()) return { balance: 0, rebateBalance: 0 };
  const d = snap.data();
  return {
    balance: Number(d.balance || 0),
    rebateBalance: Number(d.rebateBalance || 0),
  };
}

export async function loadCloudWallets(): Promise<LinkedWalletItem[]> {
  const fbUser = auth.currentUser;
  if (!fbUser) return [];
  const uid = fbUser.uid;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'wallets'),
        where('ownerId', '==', uid),
        limit(20)
      )
    );
    return snap.docs.map((d) => {
      const data = d.data();
      const createdIso =
        typeof data.createdAt?.toDate === 'function'
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();
      return {
        id: String(data.id || d.id),
        provider: (['bkash', 'nagad', 'rocket', 'bank', 'usdt', 'other'].includes(data.provider)
          ? data.provider
          : 'other') as LinkedWalletItem['provider'],
        providerLabel: String(data.providerLabel || 'Other'),
        accountNumber: String(data.accountNumber || ''),
        accountHolder: String(data.accountHolder || ''),
        createdAt: createdIso,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/wallets`);
  }
}

export async function addCloudWallet(input: {
  provider: LinkedWalletItem['provider'];
  accountNumber: string;
  accountHolder: string;
  currentUser: AuthUser;
}): Promise<{ wallets: LinkedWalletItem[]; user: AuthUser }> {
  const uid = await ensureUid();
  const accountNumber = MAX_STR(input.accountNumber, 120);
  if (!accountNumber) throw new Error('Enter a valid account number.');
  const id = makeId('wlt');
  const providerLabel = PROVIDER_LABELS[input.provider] || 'Other';
  try {
    await setDoc(doc(db, 'users', uid, 'wallets', id), {
      id,
      ownerId: uid,
      provider: input.provider,
      providerLabel: MAX_STR(providerLabel, 64),
      accountNumber,
      accountHolder: MAX_STR(input.accountHolder, 120),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/wallets/${id}`);
  }
  const wallets = await loadCloudWallets();
  return {
    wallets,
    user: { ...input.currentUser, linkedWalletsCount: wallets.length },
  };
}

export async function deleteCloudWallet(
  walletId: string,
  currentUser: AuthUser
): Promise<{ wallets: LinkedWalletItem[]; user: AuthUser }> {
  const uid = await ensureUid();
  try {
    await deleteDoc(doc(db, 'users', uid, 'wallets', walletId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/wallets/${walletId}`);
  }
  const wallets = await loadCloudWallets();
  return {
    wallets,
    user: { ...currentUser, linkedWalletsCount: wallets.length },
  };
}

export async function loadCloudMemberSummary(user: AuthUser): Promise<MemberSummary> {
  const [wallets, bal] = await Promise.all([
    loadCloudWallets().catch(() => [] as LinkedWalletItem[]),
    refreshCloudPlayerBalance().catch(() => ({
      balance: user.balance,
      rebateBalance: user.rebateBalance,
    })),
  ]);
  return {
    unreadMessages: 0,
    linkedWalletsCount: wallets.length,
    hasTransactionPassword: false,
    claimableRebate: bal.rebateBalance,
  };
}

export async function updateCloudPlayerProfile(
  currentUser: AuthUser,
  patch: {
    nickname?: string;
    phone?: string;
    realName?: string;
    facebook?: string;
    google?: string;
    whatsapp?: string;
    email?: string;
  }
): Promise<AuthUser> {
  const uid = await ensureUid();
  const nextNickname = MAX_STR(patch.nickname || patch.realName || currentUser.nickname || 'Player', 80) || 'Player';
  const nextPhone = MAX_STR(patch.phone ?? currentUser.phone, 40);
  try {
    await updateDoc(doc(db, 'users', uid), {
      nickname: nextNickname,
      phone: nextPhone,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
  return {
    ...currentUser,
    nickname: nextNickname,
    phone: nextPhone || currentUser.phone,
    realName: patch.realName ?? currentUser.realName,
    facebook: patch.facebook ?? currentUser.facebook,
    google: patch.google ?? currentUser.google,
    whatsapp: patch.whatsapp ?? currentUser.whatsapp,
    email: patch.email ?? currentUser.email,
  };
}

export async function changeCloudLoginPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) {
    throw new Error('Password change is only available for phone/password accounts.');
  }
  const hasPasswordProvider = fbUser.providerData.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    throw new Error('You signed in with Google. Manage your password in your Google Account settings.');
  }
  if (newPassword.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  const cred = EmailAuthProvider.credential(fbUser.email, currentPassword);
  await reauthenticateWithCredential(fbUser, cred);
  await updatePassword(fbUser, newPassword);
}

export async function submitCloudSuggestion(category: string, message: string): Promise<void> {
  const uid = await ensureUid();
  const cleanMsg = MAX_STR(message, 2000);
  if (!cleanMsg) throw new Error('Please enter your message.');
  const id = makeId('sug');
  try {
    await setDoc(doc(db, 'users', uid, 'suggestions', id), {
      id,
      ownerId: uid,
      category: MAX_STR(category || 'General', 64) || 'General',
      message: cleanMsg,
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/suggestions/${id}`);
  }
}

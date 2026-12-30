import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  Check,
  Cloud,
  CreditCard,
  Gamepad2,
  Gift,
  KeyRound,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, formatMoney } from '../lib/api';
import type {
  AdminOverviewPayload,
  AdminUserItem,
  TransactionItem,
} from '../types';
import { AdminApiSection, AdminGamesSection } from './admin/AdminApiAndGames';
import { AdminContentSection } from './admin/AdminContentSection';
import { AdminRewardsSection } from './admin/AdminRewardsSection';
import { AdminCloudSection } from './admin/AdminCloudSection';
import {
  adjustCloudUserBalance,
  decideCloudTransaction,
  loadCloudAdminSnapshot,
  setCloudUserStatus,
} from '../lib/firebaseAdmin';

type AdminSection =
  | 'overview'
  | 'api'
  | 'games'
  | 'players'
  | 'transactions'
  | 'payments'
  | 'rewards'
  | 'content'
  | 'cloud'
  | 'settings';

interface AdminPanelProps {
  token: string;
  adminPhone: string;
  currencySymbol: string;
  isCloudMode?: boolean;
  onRefreshPublic: () => void;
  onLogout: () => void;
}

export function AdminPanel({
  token,
  adminPhone,
  currencySymbol,
  isCloudMode = false,
  onRefreshPublic,
  onLogout,
}: AdminPanelProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [txFilter, setTxFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [adjustTarget, setAdjustTarget] = useState<AdminUserItem | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [notice, setNotice] = useState('');

  async function refreshAll() {
    if (isCloudMode) {
      const snap = await loadCloudAdminSnapshot();
      setOverview(snap.overview);
      setUsers(snap.users);
      setTransactions(snap.transactions);
      onRefreshPublic();
      return;
    }
    const [ov, us, tx] = await Promise.all([
      apiRequest<AdminOverviewPayload>('/api/admin/overview', { token }),
      apiRequest<{ users: AdminUserItem[] }>('/api/admin/users', { token }),
      apiRequest<{ transactions: TransactionItem[] }>('/api/admin/transactions', { token }),
    ]);
    setOverview(ov);
    setUsers(us.users);
    setTransactions(tx.transactions);
    onRefreshPublic();
  }

  useEffect(() => {
    refreshAll().catch(() => {});
  }, [token, isCloudMode]);

  async function handleBalanceAdjust(e: FormEvent) {
    e.preventDefault();
    if (!adjustTarget) return;
    setNotice('');
    try {
      if (isCloudMode) {
        await adjustCloudUserBalance(adjustTarget.id, Number(adjustAmount), adjustNote);
      } else {
        await apiRequest(`/api/admin/users/${adjustTarget.id}/balance`, {
          method: 'POST',
          token,
          body: { amount: Number(adjustAmount), note: adjustNote },
        });
      }
      setAdjustTarget(null);
      setAdjustAmount('');
      setAdjustNote('');
      await refreshAll();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Adjustment failed.');
    }
  }

  async function togglePlayerStatus(u: AdminUserItem) {
    const nextStatus = u.status === 'active' ? 'suspended' : 'active';
    if (isCloudMode) {
      await setCloudUserStatus(u.id, nextStatus);
    } else {
      await apiRequest(`/api/admin/users/${u.id}/status`, {
        method: 'PATCH',
        token,
        body: { status: nextStatus },
      });
    }
    await refreshAll();
  }

  async function decideTx(id: string, decision: 'approved' | 'rejected') {
    if (isCloudMode) {
      const target = transactions.find((t) => t.id === id);
      if (target) await decideCloudTransaction(target, decision);
    } else {
      await apiRequest(`/api/admin/transactions/${id}/decide`, {
        method: 'POST',
        token,
        body: { decision },
      });
    }
    await refreshAll();
  }

  const navItems: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'api', label: 'Game API', icon: KeyRound },
    { id: 'games', label: 'Games', icon: Gamepad2 },
    { id: 'players', label: 'Players', icon: Users },
    { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
    { id: 'payments', label: 'Payment Methods', icon: CreditCard },
    { id: 'rewards', label: 'Rewards & Bonus', icon: Gift },
    { id: 'content', label: 'Content & Promos', icon: Layers },
    { id: 'cloud', label: 'Firebase & Netlify', icon: Cloud },
    { id: 'settings', label: 'Site Settings', icon: Settings },
  ];

  const filteredTx = transactions.filter((t) => (txFilter === 'all' ? true : t.status === txFilter));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#08101c] border-r border-slate-800/80">
      <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800/80">
        <span className="font-display text-xl font-extrabold tracking-tight text-white">
          dock<span className="text-amber-400">play</span>
          <span className="ml-2 text-xs font-medium text-slate-400">Admin</span>
        </span>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                setSidebarOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-800 text-amber-300'
                  : 'text-slate-400 hover:bg-slate-800/50 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-4 space-y-3">
        <p className="font-mono-num text-xs text-slate-400 truncate">{adminPhone}</p>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full h-10 items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 text-xs font-semibold text-slate-200 hover:border-rose-500/50 hover:text-rose-300 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-[#0b1220] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/60"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-800/80 bg-[#0b1220]/90 backdrop-blur px-5 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-slate-200 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="font-display text-lg font-bold text-white capitalize">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => refreshAll()}
            className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-3.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            Refresh Data
          </button>
        </header>

        <main className="flex-1 p-5 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                  <p className="text-xs text-slate-400">Players</p>
                  <p className="mt-1.5 font-mono-num text-2xl font-bold text-white">
                    {overview?.metrics.totalPlayers ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                  <p className="text-xs text-slate-400">Total Balances</p>
                  <p className="mt-1.5 font-mono-num text-2xl font-bold text-amber-300">
                    {formatMoney(overview?.metrics.totalBalance ?? 0, currencySymbol)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                  <p className="text-xs text-slate-400">Active Games</p>
                  <p className="mt-1.5 font-mono-num text-2xl font-bold text-cyan-400">
                    {overview?.metrics.activeGames ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                  <p className="text-xs text-slate-400">Pending Requests</p>
                  <p className="mt-1.5 font-mono-num text-2xl font-bold text-white">
                    {(overview?.metrics.pendingDeposits ?? 0) + (overview?.metrics.pendingWithdrawals ?? 0)}
                  </p>
                </div>
              </div>

              {!overview?.metrics.gameApiConfigured && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-amber-400/35 bg-amber-950/25 p-5">
                  <div>
                    <p className="font-semibold text-amber-200 text-sm">Game API Not Configured</p>
                    <p className="text-xs text-amber-100/75 mt-0.5">
                      Connect your Game Aggregator API Key to sync and launch live games in dockplay.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('api')}
                    className="h-9 shrink-0 rounded-lg bg-amber-400 px-4 text-xs font-bold text-slate-950 cursor-pointer"
                  >
                    Configure API Key
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-800 text-sm font-semibold text-white">
                    Recent Transactions
                  </div>
                  {(overview?.recentTransactions || []).length === 0 ? (
                    <p className="p-6 text-sm text-slate-500">No transactions yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-800/60">
                      {overview?.recentTransactions.map((t) => (
                        <div key={t.id} className="flex items-center justify-between px-4 py-3 text-sm">
                          <div>
                            <p className="font-mono-num text-white">{t.userPhone}</p>
                            <p className="text-xs text-slate-400 capitalize">{t.type} · {t.status}</p>
                          </div>
                          <span className="font-mono-num font-semibold text-amber-300">
                            {formatMoney(t.amount, currencySymbol)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-800 text-sm font-semibold text-white">
                    Activity Log
                  </div>
                  {(overview?.auditLogs || []).length === 0 ? (
                    <p className="p-6 text-sm text-slate-500">No admin actions recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-800/60 max-h-80 overflow-y-auto">
                      {overview?.auditLogs.map((log) => (
                        <div key={log.id} className="px-4 py-2.5 text-xs">
                          <p className="font-medium text-slate-200">{log.action}</p>
                          <p className="text-slate-400 mt-0.5">
                            {log.detail} · {new Date(log.createdAt).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {section === 'api' && <AdminApiSection token={token} isCloudMode={isCloudMode} onRefreshParent={refreshAll} />}
          {section === 'games' && <AdminGamesSection token={token} isCloudMode={isCloudMode} onRefreshParent={refreshAll} />}

          {section === 'players' && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-bold text-white">Registered Players</h2>
              {notice && (
                <p className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-4 py-2.5 text-sm text-rose-200">
                  {notice}
                </p>
              )}
              {adjustTarget && (
                <form
                  onSubmit={handleBalanceAdjust}
                  className="rounded-xl border border-cyan-500/40 bg-slate-900 p-4 flex flex-col sm:flex-row gap-3 items-end"
                >
                  <div className="flex-1 w-full space-y-1">
                    <label className="text-xs text-slate-300">
                      Adjust balance for <span className="font-mono-num text-cyan-400">{adjustTarget.phone}</span> (negative to deduct)
                    </label>
                    <input
                      required
                      type="number"
                      step="any"
                      value={adjustAmount}
                      onChange={(e) => setAdjustAmount(e.target.value)}
                      className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white font-mono-num"
                    />
                  </div>
                  <div className="flex-1 w-full space-y-1">
                    <label className="text-xs text-slate-300">Note</label>
                    <input
                      value={adjustNote}
                      onChange={(e) => setAdjustNote(e.target.value)}
                      placeholder="Reason"
                      className="w-full h-10 rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="h-10 rounded-lg bg-amber-400 px-4 text-xs font-bold text-slate-950 cursor-pointer">
                      Apply
                    </button>
                    <button type="button" onClick={() => setAdjustTarget(null)} className="h-10 rounded-lg border border-slate-700 px-3 text-xs text-slate-300 cursor-pointer">
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {users.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
                  No registered players yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-800 text-xs text-slate-400">
                      <tr>
                        <th className="px-4 py-3 text-left font-medium">Phone</th>
                        <th className="px-4 py-3 text-right font-medium">Balance</th>
                        <th className="px-4 py-3 text-left font-medium">Referral</th>
                        <th className="px-4 py-3 text-left font-medium">Status</th>
                        <th className="px-4 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {users.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-800/40">
                          <td className="px-4 py-3 font-mono-num text-white">{u.phone}</td>
                          <td className="px-4 py-3 text-right font-mono-num text-amber-300">
                            {formatMoney(u.balance, currencySymbol)}
                          </td>
                          <td className="px-4 py-3 font-mono-num text-xs text-slate-400">
                            {u.referralCode} ({u.referredCount})
                          </td>
                          <td className={`px-4 py-3 text-xs font-semibold capitalize ${u.status === 'active' ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {u.status}
                          </td>
                          <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setAdjustTarget(u)}
                              className="text-xs font-semibold text-cyan-400 hover:underline cursor-pointer"
                            >
                              Balance
                            </button>
                            <button
                              type="button"
                              onClick={() => togglePlayerStatus(u)}
                              className="text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                            >
                              {u.status === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {section === 'transactions' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold text-white">Deposits & Withdrawals</h2>
                <div className="inline-flex rounded-lg bg-slate-900 border border-slate-800 p-1">
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setTxFilter(f)}
                      className={`px-3 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                        txFilter === f ? 'bg-slate-700 text-amber-300' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTx.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
                  No matching transactions.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-800 text-xs text-slate-400">
                      <tr>
                        <th className="px-4 py-3 text-left font-medium">Player</th>
                        <th className="px-4 py-3 text-left font-medium">Type</th>
                        <th className="px-4 py-3 text-left font-medium">Method / Ref</th>
                        <th className="px-4 py-3 text-right font-medium">Amount</th>
                        <th className="px-4 py-3 text-left font-medium">Status</th>
                        <th className="px-4 py-3 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {filteredTx.map((t) => (
                        <tr key={t.id}>
                          <td className="px-4 py-3 font-mono-num text-white">{t.userPhone}</td>
                          <td className="px-4 py-3 capitalize text-slate-300">{t.type}</td>
                          <td className="px-4 py-3 text-xs text-slate-300">
                            <p>{t.methodName}</p>
                            <p className="font-mono-num text-slate-500">{t.trxId || t.accountNumber || '-'}</p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono-num font-semibold text-amber-300">
                            {formatMoney(t.amount, currencySymbol)}
                          </td>
                          <td className={`px-4 py-3 text-xs font-semibold capitalize ${
                            t.status === 'approved' ? 'text-emerald-400' : t.status === 'rejected' ? 'text-rose-400' : 'text-amber-300'
                          }`}>
                            {t.status}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                            {t.status === 'pending' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => decideTx(t.id, 'approved')}
                                  className="inline-flex h-8 items-center gap-1 rounded bg-emerald-500/20 px-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => decideTx(t.id, 'rejected')}
                                  className="inline-flex h-8 items-center gap-1 rounded bg-rose-500/20 px-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            ) : (
                              <span className="text-xs text-slate-600">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {section === 'payments' && (
            <AdminContentSection token={token} mode="payments" isCloudMode={isCloudMode} onRefreshParent={refreshAll} />
          )}
          {section === 'rewards' && (
            <AdminRewardsSection
              token={token}
              currencySymbol={currencySymbol}
              isCloudMode={isCloudMode}
              onRefreshParent={refreshAll}
            />
          )}
          {section === 'content' && (
            <AdminContentSection token={token} mode="content" isCloudMode={isCloudMode} onRefreshParent={refreshAll} />
          )}
          {section === 'cloud' && (
            <AdminCloudSection token={token} isCloudMode={isCloudMode} onRefreshParent={refreshAll} />
          )}
          {section === 'settings' && (
            <AdminContentSection token={token} mode="settings" isCloudMode={isCloudMode} onRefreshParent={refreshAll} />
          )}
        </main>
      </div>
    </div>
  );
}

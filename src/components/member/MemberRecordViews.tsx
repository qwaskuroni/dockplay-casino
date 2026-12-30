import { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, ClipboardList, ReceiptText } from 'lucide-react';
import type { TransactionItem } from '../../types';
import { formatMoney } from '../../lib/api';
import {
  NoDataView,
  SubPageShell,
  formatMonthDay,
  formatShortDateTime,
  type MemberSubPage,
} from './MemberShell';

type RangeFilter = 'today' | 'yesterday' | '7d';

function matchesRange(iso: string, range: RangeFilter): boolean {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return false;
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (range === 'today') return ts >= startToday;
  if (range === 'yesterday') return ts >= startToday - 86400000 && ts < startToday;
  return ts >= startToday - 6 * 86400000;
}

function rangeDateLabel(range: RangeFilter): string {
  const now = new Date();
  if (range === 'today') {
    const s = formatMonthDay(now);
    return `${s}- ${s}`;
  }
  if (range === 'yesterday') {
    const y = new Date(now.getTime() - 86400000);
    const s = formatMonthDay(y);
    return `${s}- ${s}`;
  }
  const start = new Date(now.getTime() - 6 * 86400000);
  return `${formatMonthDay(start)}- ${formatMonthDay(now)}`;
}

interface RecordListViewProps {
  kind: 'deposit' | 'withdraw';
  transactions: TransactionItem[];
  currencySymbol: string;
  onBack: () => void;
  onNavigate: (page: MemberSubPage) => void;
}

export function RecordListView({
  kind,
  transactions,
  currencySymbol,
  onBack,
  onNavigate,
}: RecordListViewProps) {
  const [range, setRange] = useState<RangeFilter>('today');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');

  const items = useMemo(
    () =>
      transactions.filter(
        (t) =>
          t.type === kind &&
          matchesRange(t.createdAt, range) &&
          (statusFilter === 'all' || t.status === statusFilter)
      ),
    [transactions, kind, range, statusFilter]
  );

  const cycleStatus = () => {
    const order: Array<typeof statusFilter> = ['all', 'pending', 'approved', 'rejected'];
    setStatusFilter(order[(order.indexOf(statusFilter) + 1) % order.length]);
  };

  return (
    <SubPageShell
      title={kind === 'deposit' ? 'Deposit Record' : 'Withdrawal Record'}
      onBack={onBack}
      bgClass="bg-white"
      rightAction={
        <button
          type="button"
          onClick={() => onNavigate(kind)}
          aria-label={kind === 'deposit' ? 'New deposit' : 'New withdrawal'}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
        >
          <ClipboardList className="h-5 w-5 text-[#facc15]" />
        </button>
      }
    >
      {/* Today / Yesterday / 7-days tabs */}
      <div className="grid grid-cols-3 border-b border-slate-200 bg-white">
        {([
          ['today', 'Today'],
          ['yesterday', 'Yesterday'],
          ['7d', '7-days'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setRange(key)}
            className={`relative h-12 text-[15px] font-medium cursor-pointer ${
              range === key ? 'text-[#1aa3e8]' : 'text-slate-700'
            }`}
          >
            {label}
            {range === key && <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#1aa3e8]" />}
          </button>
        ))}
      </div>

      {/* Secondary filter strip */}
      <div className="flex items-center gap-3 bg-[#f3f4f6] px-4 py-2.5 border-b border-slate-200/70">
        <button
          type="button"
          onClick={cycleStatus}
          className="h-8 rounded-lg border border-[#1aa3e8] bg-white px-4 text-xs font-medium text-[#1aa3e8] capitalize cursor-pointer"
        >
          {statusFilter}
        </button>
        <div className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#1aa3e8] bg-white px-3 text-xs font-medium text-[#1aa3e8] font-mono-num">
          <Calendar className="h-3.5 w-3.5" />
          {rangeDateLabel(range)}
        </div>
      </div>

      {items.length === 0 ? (
        <NoDataView />
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map((trx) => (
            <div key={trx.id} className="px-4 py-3.5 space-y-1.5 bg-white">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal-500 text-white">
                    <ReceiptText className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-sm font-bold text-slate-800">{trx.methodName}</span>
                </div>
                <span className="font-mono-num text-xs text-slate-400">
                  {formatShortDateTime(trx.createdAt)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono-num truncate">
                  {trx.trxId ? `TrxID: ${trx.trxId}` : trx.accountNumber || trx.id}
                </span>
                <span
                  className={`font-semibold capitalize ${
                    trx.status === 'approved'
                      ? 'text-emerald-600'
                      : trx.status === 'rejected'
                        ? 'text-rose-500'
                        : 'text-amber-600'
                  }`}
                >
                  {trx.status}
                </span>
              </div>
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-xs text-slate-400">Amount</span>
                <span
                  className={`font-mono-num text-sm font-bold ${
                    kind === 'deposit' ? 'text-emerald-600' : 'text-rose-500'
                  }`}
                >
                  {kind === 'deposit' ? '+' : '-'}
                  {formatMoney(trx.amount, currencySymbol)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </SubPageShell>
  );
}

interface TransactionHistoryViewProps {
  transactions: TransactionItem[];
  currencySymbol: string;
  onBack: () => void;
}

export function TransactionHistoryView({
  transactions,
  currencySymbol,
  onBack,
}: TransactionHistoryViewProps) {
  const [range, setRange] = useState<RangeFilter>('today');
  const [typeFilter, setTypeFilter] = useState<'all' | 'deposit' | 'withdraw' | 'adjustment' | 'bonus'>('all');

  const items = useMemo(
    () =>
      transactions.filter(
        (t) => matchesRange(t.createdAt, range) && (typeFilter === 'all' || t.type === typeFilter)
      ),
    [transactions, range, typeFilter]
  );

  const cycleRange = () => {
    const order: RangeFilter[] = ['today', 'yesterday', '7d'];
    setRange(order[(order.indexOf(range) + 1) % order.length]);
  };

  return (
    <SubPageShell title="Transaction History" onBack={onBack} bgClass="bg-[#f4f5f7]">
      {/* Top filter bar matching screenshot */}
      <div className="flex items-center gap-2 bg-white px-3 py-2.5 border-b border-slate-200 overflow-x-auto no-scrollbar">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
          className="h-8 rounded-lg border border-slate-200 bg-slate-100 px-2.5 text-xs font-medium text-slate-700 focus:outline-none"
        >
          <option value="all">All</option>
          <option value="deposit">Deposit</option>
          <option value="withdraw">Withdraw</option>
          <option value="adjustment">Game / Adj</option>
          <option value="bonus">Bonus / Rebate</option>
        </select>

        <button
          type="button"
          onClick={cycleRange}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#1aa3e8] px-3 text-xs font-semibold text-white cursor-pointer"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {range === 'today' ? 'Today' : range === 'yesterday' ? 'Yesterday' : '7-days'}
        </button>

        <div className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 text-xs font-medium text-slate-600 font-mono-num">
          <Calendar className="h-3.5 w-3.5" />
          {rangeDateLabel(range)}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="bg-white min-h-[75vh]">
          <NoDataView />
        </div>
      ) : (
        <div className="space-y-2.5 py-2.5">
          {items.map((trx) => {
            const isPositive =
              trx.type === 'deposit' || trx.type === 'bonus' || (trx.type === 'adjustment' && trx.amount >= 0);
            const title = trx.note || `${trx.type.charAt(0).toUpperCase()}${trx.type.slice(1)}`;
            return (
              <div key={trx.id} className="bg-white px-4 py-3 border-y border-slate-100 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-cyan-600 text-white">
                      <ReceiptText className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[14px] font-bold text-slate-800 truncate">{title}</span>
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                    {formatShortDateTime(trx.createdAt)}
                  </span>
                </div>

                <div className="flex items-center justify-between border-y border-slate-100 py-2 text-xs text-slate-500">
                  <span className="font-mono-num truncate">Order no.: {trx.trxId || trx.id}</span>
                  <span className="font-medium text-slate-600 shrink-0 ml-2">{trx.methodName}</span>
                </div>

                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-[11px] text-slate-400">Status</p>
                    <p
                      className={`text-xs font-bold capitalize ${
                        trx.status === 'approved'
                          ? 'text-slate-800'
                          : trx.status === 'rejected'
                            ? 'text-rose-500'
                            : 'text-amber-600'
                      }`}
                    >
                      {trx.status}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-400">Transaction amount</p>
                    <p
                      className={`font-mono-num text-[14px] font-bold ${
                        isPositive ? 'text-[#16a34a]' : 'text-[#ef4444]'
                      }`}
                    >
                      {isPositive ? '' : '-'}
                      {formatMoney(Math.abs(trx.amount), currencySymbol)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SubPageShell>
  );
}

interface GameStatsViewProps {
  mode: 'bet-history' | 'pnl';
  transactions: TransactionItem[];
  currencySymbol: string;
  onBack: () => void;
}

export function GameStatsView({ mode, transactions, currencySymbol, onBack }: GameStatsViewProps) {
  const [range, setRange] = useState<RangeFilter>('today');

  const gameTrx = useMemo(
    () =>
      transactions.filter(
        (t) => t.methodName === 'Live Game' && matchesRange(t.createdAt, range)
      ),
    [transactions, range]
  );

  const totalBet = gameTrx
    .filter((t) => t.amount < 0)
    .reduce((acc, t) => acc + Math.abs(t.amount), 0);
  const totalWin = gameTrx
    .filter((t) => t.amount > 0)
    .reduce((acc, t) => acc + t.amount, 0);
  const net = totalWin - totalBet;

  return (
    <SubPageShell
      title={mode === 'bet-history' ? 'Bet History' : 'Profit And Loss'}
      onBack={onBack}
      bgClass="bg-white"
    >
      <div className="grid grid-cols-3 border-b border-slate-200 bg-white">
        {([
          ['today', 'Today'],
          ['yesterday', 'Yesterday'],
          ['7d', '7-days'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setRange(key)}
            className={`relative h-12 text-[15px] font-medium cursor-pointer ${
              range === key ? 'text-[#1aa3e8]' : 'text-slate-700'
            }`}
          >
            {label}
            {range === key && <span className="absolute bottom-0 inset-x-0 h-[2.5px] bg-[#1aa3e8]" />}
          </button>
        ))}
      </div>

      {mode === 'pnl' && (
        <div className="grid grid-cols-3 gap-2 bg-[#f3f4f6] p-3">
          <div className="rounded-xl bg-white p-3 text-center border border-slate-200/60">
            <p className="text-[11px] text-slate-400">Valid Bet</p>
            <p className="mt-1 font-mono-num text-sm font-bold text-slate-800">
              {formatMoney(totalBet, currencySymbol)}
            </p>
          </div>
          <div className="rounded-xl bg-white p-3 text-center border border-slate-200/60">
            <p className="text-[11px] text-slate-400">Total Win</p>
            <p className="mt-1 font-mono-num text-sm font-bold text-emerald-600">
              {formatMoney(totalWin, currencySymbol)}
            </p>
          </div>
          <div className="rounded-xl bg-white p-3 text-center border border-slate-200/60">
            <p className="text-[11px] text-slate-400">Net P/L</p>
            <p
              className={`mt-1 font-mono-num text-sm font-bold ${
                net >= 0 ? 'text-emerald-600' : 'text-rose-500'
              }`}
            >
              {net >= 0 ? '+' : ''}
              {formatMoney(net, currencySymbol)}
            </p>
          </div>
        </div>
      )}

      {gameTrx.length === 0 ? (
        <NoDataView />
      ) : (
        <div className="divide-y divide-slate-100">
          {gameTrx.map((t) => (
            <div key={t.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-slate-800">{t.note || 'Game Round'}</p>
                <p className="font-mono-num text-[11px] text-slate-400">
                  {formatShortDateTime(t.createdAt)}
                </p>
              </div>
              <span
                className={`font-mono-num text-sm font-bold ${
                  t.amount >= 0 ? 'text-emerald-600' : 'text-rose-500'
                }`}
              >
                {t.amount >= 0 ? '+' : ''}
                {formatMoney(t.amount, currencySymbol)}
              </span>
            </div>
          ))}
        </div>
      )}
    </SubPageShell>
  );
}

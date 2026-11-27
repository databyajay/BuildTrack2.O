import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Plus, Scale } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useBuildTrack } from '../context/BuildTrackContext';
import type { AccountType } from '../types/buildtrack';
import { formatDateIN, formatINR, formatINRCompact, formatMonthLabel, todayISO } from '../utils/format';
import { btnPrimary, btnSecondary, inputClass, labelClass, Modal } from '../components/ui/Modal';

const ACCOUNT_TYPES: AccountType[] = ['Project Cash', 'Bank Account', 'UPI Account', 'Partner Account'];
const TX_TYPES = [
  'Cash Received',
  'Customer Payment',
  'Owner Contribution',
  'Loan/Funding',
  'Project Expense',
  'Vendor Payment',
  'Partner Withdrawal',
  'Refund',
];

export function CashBankPage() {
  const { accounts, accountTransactions, metrics, createDocRecord, updateDocRecord } = useBuildTrack();

  const [accountFilter, setAccountFilter] = useState('All');
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [txModalMode, setTxModalMode] = useState<'entry' | 'transfer' | 'adjust' | null>(null);
  const [saving, setSaving] = useState(false);

  const [accForm, setAccForm] = useState({
    name: '',
    accountType: 'Bank Account' as AccountType,
    accountNumber: '',
    bankName: '',
    openingBalance: '0',
    notes: '',
  });

  const [txForm, setTxForm] = useState({
    date: todayISO(),
    txType: 'Cash Received',
    direction: 'Inflow' as 'Inflow' | 'Outflow' | 'Transfer',
    amount: '',
    accountId: accounts[0]?.id || '',
    toAccountId: accounts[1]?.id || '',
    description: '',
    notes: '',
  });

  const filteredTxs = useMemo(() => {
    if (accountFilter === 'All') return accountTransactions;
    return accountTransactions.filter(
      (t) => t.accountId === accountFilter || t.toAccountId === accountFilter
    );
  }, [accountTransactions, accountFilter]);

  // Strict rule: Transfers between accounts are NEVER counted as Inflow or Outflow!
  const totals = useMemo(() => {
    let inflows = 0;
    let outflows = 0;
    let transfers = 0;
    accountTransactions.forEach((tx) => {
      if (tx.direction === 'Inflow') inflows += tx.amount;
      else if (tx.direction === 'Outflow') outflows += tx.amount;
      else if (tx.direction === 'Transfer') transfers += tx.amount;
    });
    return { inflows, outflows, transfers, net: inflows - outflows };
  }, [accountTransactions]);

  const monthlyCashFlow = useMemo(() => {
    const map: Record<string, { Inflow: number; Outflow: number }> = {};
    accountTransactions.forEach((tx) => {
      if (tx.direction === 'Transfer') return;
      const ym = tx.date.slice(0, 7);
      if (!map[ym]) map[ym] = { Inflow: 0, Outflow: 0 };
      if (tx.direction === 'Inflow') map[ym].Inflow += tx.amount;
      if (tx.direction === 'Outflow') map[ym].Outflow += tx.amount;
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ym, v]) => ({ month: formatMonthLabel(ym), ...v }));
  }, [accountTransactions]);

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accForm.name.trim()) return;
    setSaving(true);
    try {
      await createDocRecord('accounts', 'acc', {
        name: accForm.name.trim().slice(0, 120),
        accountType: accForm.accountType,
        accountNumber: accForm.accountNumber.trim().slice(0, 60),
        bankName: accForm.bankName.trim().slice(0, 120),
        openingBalance: Number(accForm.openingBalance) || 0,
        notes: accForm.notes.trim().slice(0, 1000),
      });
      setAccModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(txForm.amount);
    if (!Number.isFinite(amt) || amt === 0 || !txForm.accountId) return;
    const src = accounts.find((a) => a.id === txForm.accountId);
    const dst = accounts.find((a) => a.id === txForm.toAccountId);
    if (txModalMode === 'transfer' && (!dst || dst.id === src?.id)) return;

    setSaving(true);
    try {
      const direction: 'Inflow' | 'Outflow' | 'Transfer' =
        txModalMode === 'transfer'
          ? 'Transfer'
          : txModalMode === 'adjust'
            ? amt > 0
              ? 'Inflow'
              : 'Outflow'
            : txForm.direction;

      const absAmount = Math.abs(amt);
      const txType =
        txModalMode === 'transfer'
          ? 'Account Transfer'
          : txModalMode === 'adjust'
            ? 'Balance Adjustment'
            : txForm.txType;

      await createDocRecord(
        'accountTransactions',
        'atx',
        {
          date: txForm.date,
          txType,
          direction,
          amount: absAmount,
          accountId: txForm.accountId,
          accountName: src?.name || '',
          toAccountId: txModalMode === 'transfer' ? dst?.id || '' : '',
          toAccountName: txModalMode === 'transfer' ? dst?.name || '' : '',
          description: txForm.description.trim().slice(0, 400) || txType,
          reconciled: false,
          notes: txForm.notes.trim().slice(0, 1000),
        },
        {
          audit:
            txModalMode === 'adjust'
              ? {
                  entityType: 'AccountBalance',
                  summary: `Balance adjustment of ${amt > 0 ? '+' : '-'}${formatINR(absAmount)} on ${src?.name || 'Account'}`,
                  afterSummary: txForm.description.trim() || txForm.notes.trim(),
                }
              : undefined,
        }
      );

      setTxModalMode(null);
    } finally {
      setSaving(false);
    }
  };

  const toggleReconciled = async (txId: string, current: boolean) => {
    await updateDocRecord('accountTransactions', txId, { reconciled: !current });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Cash & Bank</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track Cash, Bank, UPI, and Partner accounts. Inter-account transfers never inflate income or expenses.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTxForm({
                date: todayISO(),
                txType: 'Account Transfer',
                direction: 'Transfer',
                amount: '',
                accountId: accounts[0]?.id || '',
                toAccountId: accounts[1]?.id || accounts[0]?.id || '',
                description: 'Internal Transfer Between Accounts',
                notes: '',
              });
              setTxModalMode('transfer');
            }}
            className={btnSecondary}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Transfer
          </button>
          <button
            type="button"
            onClick={() => {
              setTxForm({
                date: todayISO(),
                txType: 'Balance Adjustment',
                direction: 'Inflow',
                amount: '',
                accountId: accounts[0]?.id || '',
                toAccountId: '',
                description: '',
                notes: '',
              });
              setTxModalMode('adjust');
            }}
            className={btnSecondary}
          >
            <Scale className="w-3.5 h-3.5" />
            Adjust Balance
          </button>
          <button
            type="button"
            onClick={() => {
              setTxForm({
                date: todayISO(),
                txType: 'Cash Received',
                direction: 'Inflow',
                amount: '',
                accountId: accounts[0]?.id || '',
                toAccountId: '',
                description: '',
                notes: '',
              });
              setTxModalMode('entry');
            }}
            className={btnPrimary}
          >
            <Plus className="w-4 h-4" />
            Record Cash/Bank Entry
          </button>
        </div>
      </div>

      {/* Account Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {accounts.map((acc) => {
          const bal = metrics.accountBalances[acc.id] ?? acc.openingBalance;
          return (
            <button
              key={acc.id}
              type="button"
              onClick={() => setAccountFilter((prev) => (prev === acc.id ? 'All' : acc.id))}
              className={`text-left bg-white border rounded-xl p-4 transition-colors ${
                accountFilter === acc.id ? 'border-amber-600 ring-1 ring-amber-600' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-500">{acc.accountType}</div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5 truncate">{acc.name}</div>
              <div className={`text-xl font-bold font-mono tabular-nums mt-2 ${bal < 0 ? 'text-red-700' : 'text-slate-900'}`}>
                {formatINR(bal)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 truncate">
                {acc.bankName || '—'} {acc.accountNumber ? `· ${acc.accountNumber}` : ''}
              </div>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setAccModalOpen(true)}
          className="border border-dashed border-slate-300 hover:border-amber-600 rounded-xl p-4 flex flex-col items-center justify-center text-xs font-medium text-slate-600 hover:text-amber-700 transition-colors min-h-[116px]"
        >
          <Plus className="w-4 h-4 mb-1" />
          Add New Account
        </button>
      </div>

      {/* Cash Flow Summary + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Cash Flow Summary</h2>
          <div className="space-y-3 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Combined Account Balance</span>
              <span className="font-mono font-bold text-slate-900">{formatINR(metrics.currentCashBankBalance)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Inflows (Excl. Transfers)</span>
              <span className="font-mono font-semibold text-emerald-700">+{formatINR(totals.inflows)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Outflows (Excl. Transfers)</span>
              <span className="font-mono font-semibold text-red-700">−{formatINR(totals.outflows)}</span>
            </div>
            <div className="flex justify-between pt-3 border-t border-slate-100">
              <span className="text-slate-600 font-medium">Net Cash Flow</span>
              <span className={`font-mono font-bold ${totals.net >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                {formatINR(totals.net)}
              </span>
            </div>
            <div className="flex justify-between pt-2 text-slate-500">
              <span>Internal Transfers (Neutral)</span>
              <span className="font-mono">{formatINR(totals.transfers)}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Monthly Cash Flow</h2>
          <p className="text-xs text-slate-500 mb-4">Inflows vs outflows excluding neutral inter-account transfers</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyCashFlow}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={72} />
                <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Inflow" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Bar dataKey="Outflow" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Transaction History & Reconciliation */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Account Transaction Ledger</h2>
          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="All">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Account Flow</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Reconciled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredTxs.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">{formatDateIN(tx.date)}</td>
                  <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">{tx.txType}</td>
                  <td className="py-3 px-4 text-slate-700">
                    {tx.direction === 'Transfer'
                      ? `${tx.accountName} → ${tx.toAccountName}`
                      : tx.accountName}
                  </td>
                  <td className="py-3 px-4 text-slate-700 max-w-[280px] truncate">{tx.description}</td>
                  <td
                    className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                      tx.direction === 'Inflow'
                        ? 'text-emerald-700'
                        : tx.direction === 'Outflow'
                          ? 'text-red-700'
                          : 'text-sky-700'
                    }`}
                  >
                    {tx.direction === 'Inflow' ? '+' : tx.direction === 'Outflow' ? '−' : '⇄ '}
                    {formatINR(tx.amount)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleReconciled(tx.id, tx.reconciled)}
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        tx.reconciled ? 'text-emerald-700' : 'text-slate-400 hover:text-slate-700'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {tx.reconciled ? 'Matched' : 'Pending'}
                    </button>
                  </td>
                </tr>
              ))}
              {filteredTxs.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">No cash or bank transactions found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Account Modal */}
      <Modal open={accModalOpen} onClose={() => setAccModalOpen(false)} title="Add Cash / Bank Account" size="md">
        <form onSubmit={handleAddAccount} className="space-y-4">
          <div>
            <label className={labelClass}>Account Name *</label>
            <input
              type="text"
              required
              value={accForm.name}
              onChange={(e) => setAccForm({ ...accForm, name: e.target.value })}
              placeholder="e.g. SBI Project Escrow Account"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Account Type *</label>
              <select
                value={accForm.accountType}
                onChange={(e) => setAccForm({ ...accForm, accountType: e.target.value as AccountType })}
                className={inputClass}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Opening Balance (₹)</label>
              <input
                type="number"
                step="any"
                value={accForm.openingBalance}
                onChange={(e) => setAccForm({ ...accForm, openingBalance: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Bank / Provider Name</label>
              <input
                type="text"
                value={accForm.bankName}
                onChange={(e) => setAccForm({ ...accForm, bankName: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Account / UPI ID</label>
              <input
                type="text"
                value={accForm.accountNumber}
                onChange={(e) => setAccForm({ ...accForm, accountNumber: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setAccModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Saving…' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Cash/Bank Entry, Transfer, or Audited Balance Adjustment Modal */}
      <Modal
        open={Boolean(txModalMode)}
        onClose={() => setTxModalMode(null)}
        title={
          txModalMode === 'transfer'
            ? 'Transfer Between Accounts'
            : txModalMode === 'adjust'
              ? 'Audited Balance Adjustment'
              : 'Record Cash / Bank Transaction'
        }
        subtitle={
          txModalMode === 'transfer'
            ? 'Internal transfers shift balances without adding new income or project expense'
            : txModalMode === 'adjust'
              ? 'Enter positive (+) or negative (−) adjustment. Reason is permanently logged in Audit Trail.'
              : undefined
        }
        size="md"
      >
        <form onSubmit={handleSaveTx} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Date *</label>
              <input
                type="date"
                required
                value={txForm.date}
                onChange={(e) => setTxForm({ ...txForm, date: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>
                {txModalMode === 'adjust' ? 'Adjustment Amount (+ or − ₹) *' : 'Amount (₹ INR) *'}
              </label>
              <input
                type="number"
                step="any"
                required
                value={txForm.amount}
                onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          {txModalMode === 'entry' && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Direction *</label>
                <select
                  value={txForm.direction}
                  onChange={(e) => setTxForm({ ...txForm, direction: e.target.value as 'Inflow' | 'Outflow' })}
                  className={inputClass}
                >
                  <option value="Inflow">Inflow (Money In)</option>
                  <option value="Outflow">Outflow (Money Out)</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Transaction Type *</label>
                <select
                  value={txForm.txType}
                  onChange={(e) => setTxForm({ ...txForm, txType: e.target.value })}
                  className={inputClass}
                >
                  {TX_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className={txModalMode === 'transfer' ? 'grid grid-cols-2 gap-4' : ''}>
            <div>
              <label className={labelClass}>{txModalMode === 'transfer' ? 'From Account *' : 'Account *'}</label>
              <select
                required
                value={txForm.accountId}
                onChange={(e) => setTxForm({ ...txForm, accountId: e.target.value })}
                className={inputClass}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
            {txModalMode === 'transfer' && (
              <div>
                <label className={labelClass}>To Account *</label>
                <select
                  required
                  value={txForm.toAccountId}
                  onChange={(e) => setTxForm({ ...txForm, toAccountId: e.target.value })}
                  className={inputClass}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className={labelClass}>
              {txModalMode === 'adjust' ? 'Audit Reason for Balance Adjustment *' : 'Description *'}
            </label>
            <input
              type="text"
              required
              value={txForm.description}
              onChange={(e) => setTxForm({ ...txForm, description: e.target.value })}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              rows={2}
              value={txForm.notes}
              onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setTxModalMode(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Recording…' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

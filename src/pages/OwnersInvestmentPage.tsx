import React, { useMemo, useState } from 'react';
import { Ban, Download, Plus, Upload } from 'lucide-react';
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
import {
  PAYMENT_METHODS,
  type InvestmentEntryKind,
  type InvestmentRecord,
  type PartnerKey,
} from '../types/buildtrack';
import {
  exportToCSV,
  fileToSafeDataUrl,
  formatDateIN,
  formatINR,
  formatINRCompact,
  formatMonthLabel,
  SAFE_DOCUMENT_ACCEPT,
  sanitizeAttachmentName,
  todayISO,
  validateUploadFile,
} from '../utils/format';
import {
  btnPrimary,
  btnSecondary,
  EmptyState,
  inputClass,
  labelClass,
  Modal,
  StatusText,
} from '../components/ui/Modal';

const ENTRY_KINDS: InvestmentEntryKind[] = [
  'Capital Contribution',
  'Personal Payment',
  'Reimbursement',
  'Withdrawal',
  'Partner Settlement',
];

const INVESTMENT_TYPES = [
  'Initial Investment',
  'Additional Investment',
  'Emergency Funding',
  'Other',
];

export function OwnersInvestmentPage() {
  const { project, investments, accounts, metrics, createDocRecord, updateDocRecord } = useBuildTrack();

  const [partnerFilter, setPartnerFilter] = useState<'All' | PartnerKey>('All');
  const [kindFilter, setKindFilter] = useState<'All' | InvestmentEntryKind>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [form, setForm] = useState({
    date: todayISO(),
    partner: 'Partner 1' as PartnerKey,
    entryKind: 'Capital Contribution' as InvestmentEntryKind,
    investmentType: 'Additional Investment',
    amount: '',
    paymentMethod: 'Bank Transfer',
    accountId: accounts[0]?.id || '',
    counterpartPartner: 'Partner 2' as PartnerKey,
    proofUrl: '',
    proofName: '',
    notes: '',
  });

  const p1Name = project?.partner1Name || 'Partner 1';
  const p2Name = project?.partner2Name || 'Partner 2';

  const filtered = useMemo(() => {
    return investments.filter((i) => {
      if (partnerFilter !== 'All' && i.partner !== partnerFilter) return false;
      if (kindFilter !== 'All' && i.entryKind !== kindFilter) return false;
      return true;
    });
  }, [investments, partnerFilter, kindFilter]);

  const monthlyChartData = useMemo(() => {
    const map: Record<string, { p1: number; p2: number }> = {};
    investments
      .filter((i) => i.status !== 'Voided' && (i.entryKind === 'Capital Contribution' || i.entryKind === 'Personal Payment'))
      .forEach((i) => {
        const ym = i.date.slice(0, 7);
        if (!map[ym]) map[ym] = { p1: 0, p2: 0 };
        if (i.partner === 'Partner 1') map[ym].p1 += i.amount;
        else map[ym].p2 += i.amount;
      });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ym, v]) => ({ month: formatMonthLabel(ym), [p1Name]: v.p1, [p2Name]: v.p2 }));
  }, [investments, p1Name, p2Name]);

  const comparisonData = useMemo(
    () => [
      {
        metric: 'Capital Contributions',
        [p1Name]: metrics.partner1.capitalContributions,
        [p2Name]: metrics.partner2.capitalContributions,
      },
      {
        metric: 'Personal Payments',
        [p1Name]: metrics.partner1.personalPayments,
        [p2Name]: metrics.partner2.personalPayments,
      },
      {
        metric: 'Reimbursements',
        [p1Name]: metrics.partner1.reimbursements,
        [p2Name]: metrics.partner2.reimbursements,
      },
      {
        metric: 'Net Invested Capital',
        [p1Name]: metrics.partner1.netCapitalInvested,
        [p2Name]: metrics.partner2.netCapitalInvested,
      },
    ],
    [metrics.partner1, metrics.partner2, p1Name, p2Name]
  );

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    const validation = validateUploadFile(file, { allowPdf: true });
    if (!validation.ok) {
      setUploadError(validation.error);
      e.target.value = '';
      return;
    }
    const safeName = sanitizeAttachmentName(file.name);
    const dataUrl = await fileToSafeDataUrl(file, 1800);
    setForm((prev) => ({
      ...prev,
      proofName: safeName,
      proofUrl: dataUrl || `attached://${safeName}`,
    }));
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(form.amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) return;

    setSaving(true);
    try {
      const selectedAcc = accounts.find((a) => a.id === form.accountId);
      const invId = await createDocRecord(
        'investments',
        'inv',
        {
          date: form.date,
          partner: form.partner,
          entryKind: form.entryKind,
          investmentType: form.investmentType,
          amount: amountNum,
          paymentMethod: form.paymentMethod,
          accountId: form.accountId,
          accountName: selectedAcc?.name || '',
          counterpartPartner:
            form.entryKind === 'Partner Settlement'
              ? form.partner === 'Partner 1'
                ? 'Partner 2'
                : 'Partner 1'
              : '',
          proofUrl: form.proofUrl.slice(0, 2000),
          proofName: form.proofName.slice(0, 200),
          notes: form.notes.trim().slice(0, 1500),
          status: 'Confirmed',
        },
        {
          audit: {
            entityType: 'Investment',
            summary: `${form.partner} — ${form.entryKind} of ${formatINR(amountNum)}`,
            afterSummary: `${form.entryKind} (${form.investmentType}) · ${formatINR(amountNum)}`,
          },
        }
      );

      // Sync project treasury account cashflow accurately:
      // Capital Contribution -> Inflow to project account
      // Reimbursement or Withdrawal -> Outflow from project account (NOT new capital!)
      if (form.accountId) {
        if (form.entryKind === 'Capital Contribution') {
          await createDocRecord('accountTransactions', 'atx', {
            date: form.date,
            txType: 'Owner Contribution',
            direction: 'Inflow',
            amount: amountNum,
            accountId: form.accountId,
            accountName: selectedAcc?.name || 'Project Account',
            referenceId: invId,
            description: `${form.partner === 'Partner 1' ? p1Name : p2Name} Capital Contribution (${form.investmentType})`,
            reconciled: false,
            notes: form.notes.trim().slice(0, 1000),
          });
        } else if (form.entryKind === 'Reimbursement' || form.entryKind === 'Withdrawal') {
          await createDocRecord('accountTransactions', 'atx', {
            date: form.date,
            txType: form.entryKind === 'Withdrawal' ? 'Partner Withdrawal' : 'Partner Reimbursement',
            direction: 'Outflow',
            amount: amountNum,
            accountId: form.accountId,
            accountName: selectedAcc?.name || 'Project Account',
            referenceId: invId,
            description: `${form.partner === 'Partner 1' ? p1Name : p2Name} ${form.entryKind}`,
            reconciled: false,
            notes: form.notes.trim().slice(0, 1000),
          });
        }
      }

      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (rec: InvestmentRecord) => {
    if (rec.status === 'Voided') return;
    await updateDocRecord(
      'investments',
      rec.id,
      {
        status: 'Voided',
        notes: `${rec.notes ? `${rec.notes} | ` : ''}Voided on ${formatDateIN(todayISO())}`.slice(0, 1500),
      },
      {
        audit: {
          entityType: 'Investment',
          action: 'Void',
          summary: `Voided ${rec.entryKind} entry for ${rec.partner} (${formatINR(rec.amount)})`,
        },
      }
    );
  };

  const handleExport = () => {
    exportToCSV(
      `buildtrack_owners_investment_${todayISO()}.csv`,
      ['Date', 'Partner', 'Entry Classification', 'Investment Type', 'Amount (INR)', 'Method', 'Account', 'Status', 'Notes'],
      filtered.map((i) => [
        formatDateIN(i.date),
        i.partner === 'Partner 1' ? p1Name : p2Name,
        i.entryKind,
        i.investmentType,
        i.amount,
        i.paymentMethod,
        i.accountName || '',
        i.status,
        i.notes || '',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Owners Investment</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Partner capital ledger clearly separating Capital Contributions, Personal Payments, Reimbursements, Withdrawals, and Partner Settlements
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleExport} className={btnSecondary}>
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setForm({
                date: todayISO(),
                partner: 'Partner 1',
                entryKind: 'Capital Contribution',
                investmentType: 'Additional Investment',
                amount: '',
                paymentMethod: 'Bank Transfer',
                accountId: accounts[0]?.id || '',
                counterpartPartner: 'Partner 2',
                proofUrl: '',
                proofName: '',
                notes: '',
              });
              setModalOpen(true);
            }}
            className={btnPrimary}
          >
            <Plus className="w-4 h-4" />
            Record Entry
          </button>
        </div>
      </div>

      {/* Partner Capital Comparison Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">{p1Name}</span>
            <span className="text-xs font-mono font-semibold text-amber-700">
              {metrics.partner1.sharePercent}% share
            </span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {formatINR(metrics.partner1.netCapitalInvested)}
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs">
            <Row label="Capital Contributions" value={formatINR(metrics.partner1.capitalContributions)} />
            <Row label="Personal Payments for Project" value={formatINR(metrics.partner1.personalPayments)} />
            <Row label="Reimbursements Received (Deducted)" value={`-${formatINR(metrics.partner1.reimbursements)}`} />
            <Row label="Unreimbursed Personal Outlay" value={formatINR(metrics.partner1.unreimbursedPersonal)} highlight />
            <Row label="Withdrawals" value={`-${formatINR(metrics.partner1.withdrawals)}`} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">{p2Name}</span>
            <span className="text-xs font-mono font-semibold text-slate-700">
              {metrics.partner2.sharePercent}% share
            </span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-2">
            {formatINR(metrics.partner2.netCapitalInvested)}
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 space-y-1.5 text-xs">
            <Row label="Capital Contributions" value={formatINR(metrics.partner2.capitalContributions)} />
            <Row label="Personal Payments for Project" value={formatINR(metrics.partner2.personalPayments)} />
            <Row label="Reimbursements Received (Deducted)" value={`-${formatINR(metrics.partner2.reimbursements)}`} />
            <Row label="Unreimbursed Personal Outlay" value={formatINR(metrics.partner2.unreimbursedPersonal)} highlight />
            <Row label="Withdrawals" value={`-${formatINR(metrics.partner2.withdrawals)}`} />
          </div>
        </div>

        <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-400">Combined Net Partners Capital</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-white mt-2">
              {formatINR(metrics.combinedOwnersInvestment)}
            </div>
            <div className="mt-4">
              <div className="flex justify-between text-[11px] text-slate-300 mb-1.5">
                <span>{p1Name} ({metrics.partner1.sharePercent}%)</span>
                <span>{p2Name} ({metrics.partner2.sharePercent}%)</span>
              </div>
              <div className="h-2.5 bg-slate-700 rounded-full overflow-hidden flex">
                <div className="bg-amber-500 h-full" style={{ width: `${metrics.partner1.sharePercent}%` }} />
                <div className="bg-sky-400 h-full" style={{ width: `${metrics.partner2.sharePercent}%` }} />
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-white/10 text-xs text-slate-300 leading-relaxed">
            <strong>Accounting Safeguard:</strong> Project reimbursements repay personal outlays and
            are never counted as new capital investment.
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Monthly Capital Contributions</h2>
          <p className="text-xs text-slate-500 mb-4">Partner capital & personal funding timeline</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={72} />
                <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey={p1Name} fill="#D97706" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Bar dataKey={p2Name} fill="#0F172A" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Partner Contribution Breakdown</h2>
          <p className="text-xs text-slate-500 mb-4">Side-by-side comparison across capital classifications</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={72} />
                <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey={p1Name} fill="#D97706" radius={[4, 4, 0, 0]} maxBarSize={32} />
                <Bar dataKey={p2Name} fill="#334155" radius={[4, 4, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Filters + Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Investment & Partner Capital Ledger</h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={partnerFilter}
              onChange={(e) => setPartnerFilter(e.target.value as 'All' | PartnerKey)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="All">Both Partners</option>
              <option value="Partner 1">{p1Name}</option>
              <option value="Partner 2">{p2Name}</option>
            </select>
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as 'All' | InvestmentEntryKind)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="All">All Classifications</option>
              {ENTRY_KINDS.map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No partner capital entries found"
              description="Record initial investments, additional tranches, personal payments, reimbursements, or partner settlements."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Partner</th>
                  <th className="py-3 px-4">Classification</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Method & Account</th>
                  <th className="py-3 px-4">Notes / Proof</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((item) => {
                  const isReduction = item.entryKind === 'Reimbursement' || item.entryKind === 'Withdrawal';
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50 ${item.status === 'Voided' ? 'opacity-55 line-through' : ''}`}
                    >
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateIN(item.date)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {item.partner === 'Partner 1' ? p1Name : p2Name}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            item.entryKind === 'Capital Contribution'
                              ? 'text-emerald-700'
                              : item.entryKind === 'Personal Payment'
                                ? 'text-amber-700'
                                : item.entryKind === 'Reimbursement'
                                  ? 'text-sky-700'
                                  : 'text-slate-700'
                          }`}
                        >
                          {item.entryKind}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{item.investmentType}</td>
                      <td className="py-3 px-4">
                        <div className="text-slate-700">{item.paymentMethod}</div>
                        <div className="text-[11px] text-slate-500">{item.accountName || '—'}</div>
                      </td>
                      <td className="py-3 px-4 max-w-[240px]">
                        <div className="text-slate-700 truncate">{item.notes || '—'}</div>
                        {item.proofName && (
                          <div className="text-[11px] text-amber-700 truncate">Proof: {item.proofName}</div>
                        )}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          isReduction ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {isReduction ? `-${formatINR(item.amount)}` : formatINR(item.amount)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={item.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        {item.status !== 'Voided' && (
                          <button
                            type="button"
                            onClick={() => handleVoid(item)}
                            title="Void entry"
                            className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Entry Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Partner Investment / Capital Entry"
        subtitle="Select the exact classification so reimbursements are never miscounted as new investment"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Date *</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Partner *</label>
              <select
                value={form.partner}
                onChange={(e) => setForm({ ...form, partner: e.target.value as PartnerKey })}
                className={inputClass}
              >
                <option value="Partner 1">{p1Name}</option>
                <option value="Partner 2">{p2Name}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Entry Classification *</label>
              <select
                value={form.entryKind}
                onChange={(e) => setForm({ ...form, entryKind: e.target.value as InvestmentEntryKind })}
                className={inputClass}
              >
                {ENTRY_KINDS.map((k) => (
                  <option key={k} value={k}>{k}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Investment Type *</label>
              <select
                value={form.investmentType}
                onChange={(e) => setForm({ ...form, investmentType: e.target.value })}
                className={inputClass}
              >
                {INVESTMENT_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
            {form.entryKind === 'Capital Contribution' &&
              'Adds to this partner’s invested capital and posts an Inflow to the selected project account.'}
            {form.entryKind === 'Personal Payment' &&
              'Logs an expense paid out-of-pocket by this partner on behalf of the project.'}
            {form.entryKind === 'Reimbursement' &&
              'Repays this partner’s personal outlay from project funds. Does NOT count as new capital investment.'}
            {form.entryKind === 'Withdrawal' &&
              'Reduces this partner’s net capital balance and posts an Outflow from the selected project account.'}
            {form.entryKind === 'Partner Settlement' &&
              `Records a direct balancing transfer paid by ${form.partner === 'Partner 1' ? p1Name : p2Name} to ${form.partner === 'Partner 1' ? p2Name : p1Name}.`}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Amount (₹ INR) *</label>
              <input
                type="number"
                min={1}
                step="any"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="e.g. 500000"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Payment Method *</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className={inputClass}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Project Account</label>
              <select
                value={form.accountId}
                onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                className={inputClass}
              >
                <option value="">— None / Direct —</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={labelClass}>Proof of Payment</label>
            <div className="flex items-center gap-3">
              <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg">
                <Upload className="w-3.5 h-3.5" />
                Attach Payment Proof
                <input type="file" accept={SAFE_DOCUMENT_ACCEPT} onChange={handleProofUpload} className="hidden" />
              </label>
              {form.proofName && <span className="text-xs text-slate-600 truncate">{form.proofName}</span>}
            </div>
            {uploadError && (
              <p role="alert" className="mt-1.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                {uploadError}
              </p>
            )}
          </div>

          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="UTR reference, tranche purpose, or settlement remarks…"
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Saving…' : 'Record Partner Entry'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-500">{label}</span>
      <span className={`font-mono tabular-nums font-medium ${highlight ? 'text-amber-700 font-semibold' : 'text-slate-800'}`}>
        {value}
      </span>
    </div>
  );
}

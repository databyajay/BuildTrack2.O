import React, { useMemo, useState } from 'react';
import {
  Ban,
  Download,
  Edit2,
  Eye,
  History,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import {
  EXPENSE_CATEGORIES,
  MAIN_PROJECT_ID,
  PAYMENT_METHODS,
  type ExpenseRecord,
  type ExpenseStatus,
} from '../types/buildtrack';
import {
  exportToCSV,
  fileToSafeDataUrl,
  formatDateIN,
  formatINR,
  SAFE_DOCUMENT_ACCEPT,
  sanitizeAttachmentName,
  todayISO,
  validateUploadFile,
} from '../utils/format';
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  EmptyState,
  inputClass,
  labelClass,
  Modal,
  StatusText,
} from '../components/ui/Modal';

export function ExpensesPage() {
  const {
    project,
    expenses,
    vendors,
    accounts,
    auditLogs,
    createDocRecord,
    updateDocRecord,
  } = useBuildTrack();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [partnerFilter, setPartnerFilter] = useState('All');
  const [vendorFilter, setVendorFilter] = useState('All');
  const [methodFilter, setMethodFilter] = useState('All');
  const [monthFilter, setMonthFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'>('date-desc');

  const [modalOpen, setModalOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<ExpenseRecord | null>(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [form, setForm] = useState({
    date: todayISO(),
    category: 'Cement',
    description: '',
    amount: '',
    vendorId: '',
    vendorName: '',
    paymentMethod: 'Bank Transfer',
    paidBy: 'Partner 1',
    paidPersonally: false,
    accountId: '',
    invoiceUrl: '',
    invoiceName: '',
    notes: '',
    status: 'Paid' as ExpenseStatus,
    editReason: '',
  });

  const filtered = useMemo(() => {
    const list = expenses.filter((e) => {
      if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
      if (partnerFilter !== 'All' && e.paidBy !== partnerFilter) return false;
      if (vendorFilter !== 'All' && (e.vendorName || '') !== vendorFilter) return false;
      if (methodFilter !== 'All' && e.paymentMethod !== methodFilter) return false;
      if (monthFilter && !(e.date || '').startsWith(monthFilter)) return false;
      if (dateFrom && e.date < dateFrom) return false;
      if (dateTo && e.date > dateTo) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.txCode.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          (e.vendorName || '').toLowerCase().includes(q) ||
          (e.notes || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'date-desc') return b.date.localeCompare(a.date);
      if (sortBy === 'date-asc') return a.date.localeCompare(b.date);
      if (sortBy === 'amount-desc') return b.amount - a.amount;
      return a.amount - b.amount;
    });
    return list;
  }, [expenses, categoryFilter, partnerFilter, vendorFilter, methodFilter, monthFilter, dateFrom, dateTo, search, sortBy]);

  const activeFilteredTotal = useMemo(
    () => filtered.filter((e) => e.status !== 'Voided').reduce((s, e) => s + e.amount, 0),
    [filtered]
  );

  const uniqueVendorNames = useMemo(() => {
    const set = new Set<string>();
    expenses.forEach((e) => {
      if (e.vendorName) set.add(e.vendorName);
    });
    return Array.from(set).sort();
  }, [expenses]);

  const expenseAudits = useMemo(
    () => auditLogs.filter((a) => a.entityType === 'Expense'),
    [auditLogs]
  );

  const openCreate = () => {
    setEditing(null);
    setForm({
      date: todayISO(),
      category: 'Cement',
      description: '',
      amount: '',
      vendorId: '',
      vendorName: '',
      paymentMethod: 'Bank Transfer',
      paidBy: 'Partner 1',
      paidPersonally: false,
      accountId: accounts[0]?.id || '',
      invoiceUrl: '',
      invoiceName: '',
      notes: '',
      status: 'Paid',
      editReason: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: ExpenseRecord) => {
    if (item.status === 'Voided') return;
    setEditing(item);
    setForm({
      date: item.date,
      category: item.category,
      description: item.description,
      amount: String(item.amount),
      vendorId: item.vendorId || '',
      vendorName: item.vendorName || '',
      paymentMethod: item.paymentMethod,
      paidBy: item.paidBy,
      paidPersonally: Boolean(item.paidPersonally),
      accountId: item.accountId || '',
      invoiceUrl: item.invoiceUrl || '',
      invoiceName: item.invoiceName || '',
      notes: item.notes || '',
      status: item.status,
      editReason: '',
    });
    setModalOpen(true);
  };

  const handleInvoiceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
      invoiceName: safeName,
      invoiceUrl: dataUrl || `attached://${safeName}`,
    }));
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(form.amount);
    if (!form.description.trim() || !Number.isFinite(amountNum) || amountNum <= 0) return;

    setSaving(true);
    try {
      const selectedVendor = vendors.find((v) => v.id === form.vendorId);
      const selectedAcc = accounts.find((a) => a.id === form.accountId);
      const resolvedVendorName = selectedVendor?.name || form.vendorName.trim();
      const resolvedAccName = selectedAcc?.name || '';

      if (editing) {
        const before = `${editing.txCode}: ₹${editing.amount} | ${editing.category} | ${editing.status} | ${editing.description}`;
        const after = `${editing.txCode}: ₹${amountNum} | ${form.category} | ${form.status} | ${form.description.trim()}`;
        await updateDocRecord(
          'expenses',
          editing.id,
          {
            date: form.date,
            category: form.category,
            description: form.description.trim().slice(0, 400),
            amount: amountNum,
            vendorId: form.vendorId,
            vendorName: resolvedVendorName.slice(0, 160),
            paymentMethod: form.paymentMethod,
            paidBy: form.paidBy,
            paidPersonally: form.paidPersonally,
            accountId: form.accountId,
            accountName: resolvedAccName.slice(0, 120),
            invoiceUrl: form.invoiceUrl.slice(0, 2000),
            invoiceName: form.invoiceName.slice(0, 200),
            notes: form.notes.trim().slice(0, 1500),
            status: form.status,
          },
          {
            audit: {
              entityType: 'Expense',
              action: 'Update',
              summary: `Edited ${editing.txCode}${form.editReason ? ` — Reason: ${form.editReason}` : ''}`,
              beforeSummary: before,
              afterSummary: after,
            },
          }
        );
      } else {
        const nextNum = project?.nextTransactionNumber ?? expenses.length + 1;
        const txCode = `EXP-${String(nextNum).padStart(4, '0')}`;

        const expId = await createDocRecord(
          'expenses',
          'exp',
          {
            txCode,
            date: form.date,
            category: form.category,
            description: form.description.trim().slice(0, 400),
            amount: amountNum,
            vendorId: form.vendorId,
            vendorName: resolvedVendorName.slice(0, 160),
            paymentMethod: form.paymentMethod,
            paidBy: form.paidBy,
            paidPersonally: form.paidPersonally,
            accountId: form.accountId,
            accountName: resolvedAccName.slice(0, 120),
            invoiceUrl: form.invoiceUrl.slice(0, 2000),
            invoiceName: form.invoiceName.slice(0, 200),
            notes: form.notes.trim().slice(0, 1500),
            status: form.status,
          },
          {
            audit: {
              entityType: 'Expense',
              summary: `Created expense ${txCode} for ${formatINR(amountNum)} (${form.category})`,
              afterSummary: `${txCode} · ${form.description.trim()} · ${formatINR(amountNum)}`,
            },
          }
        );

        await updateDocRecord('projects', MAIN_PROJECT_ID, {
          nextTransactionNumber: nextNum + 1,
        });

        // If paid from a project account and status is Paid, record corresponding Cash & Bank Outflow
        if (form.status === 'Paid' && form.accountId && !form.paidPersonally) {
          await createDocRecord('accountTransactions', 'atx', {
            date: form.date,
            txType: 'Project Expense',
            direction: 'Outflow',
            amount: amountNum,
            accountId: form.accountId,
            accountName: resolvedAccName || 'Project Account',
            referenceId: expId,
            description: `${txCode}: ${form.description.trim()}`.slice(0, 400),
            reconciled: false,
            notes: `Auto-posted from Expense Ledger (${form.category})`,
          });
        }

        // If paid personally by Partner 1 or Partner 2, log Personal Payment in Owners Investment
        if (form.paidPersonally && (form.paidBy === 'Partner 1' || form.paidBy === 'Partner 2')) {
          await createDocRecord('investments', 'inv', {
            date: form.date,
            partner: form.paidBy,
            entryKind: 'Personal Payment',
            investmentType: 'Other',
            amount: amountNum,
            paymentMethod: form.paymentMethod,
            accountId: form.accountId,
            accountName: resolvedAccName || `${form.paidBy} Personal`,
            notes: `Auto-linked from Expense ${txCode}: ${form.description.trim()}`.slice(0, 1500),
            status: 'Confirmed',
          });
        }
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (item: ExpenseRecord) => {
    if (item.status === 'Voided') return;
    await updateDocRecord(
      'expenses',
      item.id,
      {
        status: 'Voided',
        notes: `${item.notes ? `${item.notes} | ` : ''}Voided on ${formatDateIN(todayISO())}`.slice(0, 1500),
      },
      {
        audit: {
          entityType: 'Expense',
          action: 'Void',
          summary: `Voided financial transaction ${item.txCode} (${formatINR(item.amount)})`,
          beforeSummary: `Status: ${item.status} | Amount: ${formatINR(item.amount)}`,
          afterSummary: 'Status: Voided (Preserved in ledger for audit trail)',
        },
      }
    );
    setDetailItem(null);
  };

  const handleExport = () => {
    exportToCSV(
      `buildtrack_expenses_${todayISO()}.csv`,
      [
        'Transaction ID',
        'Date',
        'Category',
        'Description',
        'Vendor',
        'Amount (INR)',
        'Payment Method',
        'Paid By',
        'Paid Personally',
        'Account',
        'Status',
        'Notes',
      ],
      filtered.map((e) => [
        e.txCode,
        formatDateIN(e.date),
        e.category,
        e.description,
        e.vendorName || '',
        e.amount,
        e.paymentMethod,
        e.paidBy,
        e.paidPersonally ? 'Yes' : 'No',
        e.accountName || '',
        e.status,
        e.notes || '',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Expenses & Transactions</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Audited construction expense ledger. Live records are never silently deleted — edits and voids are tracked.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setAuditOpen(true)} className={btnSecondary}>
            <History className="w-3.5 h-3.5" />
            Audit Trail ({expenseAudits.length})
          </button>
          <button type="button" onClick={handleExport} className={btnSecondary}>
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button type="button" onClick={openCreate} className={btnPrimary}>
            <Plus className="w-4 h-4" />
            Add Expense
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Filtered Active Expenses</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatINR(activeFilteredTotal)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{filtered.length} matching records</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Paid by {project?.partner1Name || 'Partner 1'}</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatINR(
              filtered
                .filter((e) => e.status !== 'Voided' && e.paidBy === 'Partner 1')
                .reduce((s, e) => s + e.amount, 0)
            )}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Across filtered ledger</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Paid by {project?.partner2Name || 'Partner 2'}</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatINR(
              filtered
                .filter((e) => e.status !== 'Voided' && e.paidBy === 'Partner 2')
                .reduce((s, e) => s + e.amount, 0)
            )}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Across filtered ledger</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-2.5">
        <div className="relative xl:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, description, vendor…"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={partnerFilter}
          onChange={(e) => setPartnerFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Partners</option>
          <option value="Partner 1">{project?.partner1Name || 'Partner 1'}</option>
          <option value="Partner 2">{project?.partner2Name || 'Partner 2'}</option>
        </select>
        <select
          value={vendorFilter}
          onChange={(e) => setVendorFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Vendors</option>
          {uniqueVendorNames.map((v) => (
            <option key={v} value={v}>{v}</option>
          ))}
        </select>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Methods</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
        <input
          type="month"
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          aria-label="Filter by month"
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        />
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="date-desc">Newest First</option>
          <option value="date-asc">Oldest First</option>
          <option value="amount-desc">Highest Amount</option>
          <option value="amount-asc">Lowest Amount</option>
        </select>
      </div>

      {/* Optional Date Range Row */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <span>Date range:</span>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs"
        />
        <span>to</span>
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs"
        />
        {(dateFrom || dateTo || monthFilter || categoryFilter !== 'All' || partnerFilter !== 'All' || vendorFilter !== 'All' || methodFilter !== 'All' || search) && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('All');
              setPartnerFilter('All');
              setVendorFilter('All');
              setMethodFilter('All');
              setMonthFilter('');
              setDateFrom('');
              setDateTo('');
            }}
            className="text-amber-700 font-medium hover:underline"
          >
            Clear all filters
          </button>
        )}
      </div>

      {/* Ledger Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No expense transactions match your filters"
          description="Record project expenses across materials, contractors, labour, permissions, and finishing."
          actionLabel="Add Expense"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Tx ID</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description & Vendor</th>
                  <th className="py-3 px-4">Method & Account</th>
                  <th className="py-3 px-4">Paid By</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    className={`hover:bg-slate-50 ${item.status === 'Voided' ? 'opacity-55 line-through' : ''}`}
                  >
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                      {item.txCode}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateIN(item.date)}
                    </td>
                    <td className="py-3 px-4 text-slate-700 font-medium whitespace-nowrap">{item.category}</td>
                    <td className="py-3 px-4 max-w-[280px]">
                      <div className="text-slate-900 font-medium truncate">{item.description}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {item.vendorName || 'Direct Expense'}
                        {item.paidPersonally ? ' · Paid Personally' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-700 whitespace-nowrap">{item.paymentMethod}</div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[160px]">
                        {item.accountName || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {item.paidBy === 'Partner 1'
                        ? project?.partner1Name || 'Partner 1'
                        : project?.partner2Name || 'Partner 2'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatINR(item.amount)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={item.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          title="View Details"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {item.status !== 'Voided' && (
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            title="Edit Transaction"
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Transaction ${editing.txCode}` : 'Record Expense Transaction'}
        subtitle="All financial changes are logged in the immutable audit trail"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
              <label className={labelClass}>Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputClass}
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Amount (₹ INR) *</label>
              <input
                type="number"
                min={1}
                step="any"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="e.g. 125000"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Description *</label>
            <input
              type="text"
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="e.g. 250 Bags UltraTech OPC 53 Grade Cement"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Select Vendor / Supplier</label>
              <select
                value={form.vendorId}
                onChange={(e) => {
                  const v = vendors.find((x) => x.id === e.target.value);
                  setForm({ ...form, vendorId: e.target.value, vendorName: v?.name || form.vendorName });
                }}
                className={inputClass}
              >
                <option value="">— Custom / Direct Supplier —</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Or Enter Vendor Name</label>
              <input
                type="text"
                value={form.vendorName}
                onChange={(e) => setForm({ ...form, vendorName: e.target.value })}
                placeholder="Supplier or contractor name"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
              <label className={labelClass}>Paid By Partner *</label>
              <select
                value={form.paidBy}
                onChange={(e) => setForm({ ...form, paidBy: e.target.value })}
                className={inputClass}
              >
                <option value="Partner 1">{project?.partner1Name || 'Partner 1'}</option>
                <option value="Partner 2">{project?.partner2Name || 'Partner 2'}</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Status *</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ExpenseStatus })}
                className={inputClass}
              >
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
                <option value="Partially Paid">Partially Paid</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className={labelClass}>Account Paid From</label>
              <select
                value={form.accountId}
                onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                className={inputClass}
              >
                <option value="">— Select Account —</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
            <div className="pt-5">
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.paidPersonally}
                  onChange={(e) => setForm({ ...form, paidPersonally: e.target.checked })}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-600"
                />
                Paid personally by partner on behalf of project
              </label>
            </div>
          </div>

          <div>
            <label className={labelClass}>Attach Bill / Invoice</label>
            <div className="flex items-center gap-3">
              <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg">
                <Upload className="w-3.5 h-3.5" />
                Attach Receipt
                <input type="file" accept={SAFE_DOCUMENT_ACCEPT} onChange={handleInvoiceUpload} className="hidden" />
              </label>
              {form.invoiceName && <span className="text-xs text-slate-600 truncate">{form.invoiceName}</span>}
            </div>
            {uploadError && (
              <p role="alert" className="mt-1.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                {uploadError}
              </p>
            )}
          </div>

          {editing && (
            <div>
              <label className={labelClass}>Reason for Edit (Audit Trail)</label>
              <input
                type="text"
                value={form.editReason}
                onChange={(e) => setForm({ ...form, editReason: e.target.value })}
                placeholder="e.g. Corrected supplier invoice amount"
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Saving…' : editing ? 'Save Audited Changes' : 'Record Expense'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem ? `${detailItem.txCode} — Transaction Details` : 'Details'}
        size="md"
      >
        {detailItem && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="text-slate-500">Date</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">{formatDateIN(detailItem.date)}</div>
              </div>
              <div>
                <div className="text-slate-500">Amount</div>
                <div className="font-mono text-base font-bold text-slate-900 mt-0.5">{formatINR(detailItem.amount)}</div>
              </div>
              <div>
                <div className="text-slate-500">Category</div>
                <div className="font-medium text-slate-900 mt-0.5">{detailItem.category}</div>
              </div>
              <div>
                <div className="text-slate-500">Status</div>
                <div className="mt-0.5"><StatusText status={detailItem.status} /></div>
              </div>
              <div>
                <div className="text-slate-500">Vendor / Supplier</div>
                <div className="font-medium text-slate-900 mt-0.5">{detailItem.vendorName || '—'}</div>
              </div>
              <div>
                <div className="text-slate-500">Payment Method & Account</div>
                <div className="font-medium text-slate-900 mt-0.5">
                  {detailItem.paymentMethod} {detailItem.accountName ? `· ${detailItem.accountName}` : ''}
                </div>
              </div>
            </div>
            <div>
              <div className="text-slate-500">Description</div>
              <div className="text-slate-900 mt-1 text-sm">{detailItem.description}</div>
            </div>
            {detailItem.notes && (
              <div>
                <div className="text-slate-500">Notes</div>
                <div className="text-slate-700 mt-1">{detailItem.notes}</div>
              </div>
            )}
            {detailItem.invoiceName && (
              <div>
                <div className="text-slate-500">Attached Invoice</div>
                <div className="font-medium text-slate-900 mt-1">{detailItem.invoiceName}</div>
              </div>
            )}
            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              {detailItem.status !== 'Voided' ? (
                <button
                  type="button"
                  onClick={() => handleVoid(detailItem)}
                  className={btnDanger}
                >
                  <Ban className="w-3.5 h-3.5" />
                  Void Transaction (Audit Traceable)
                </button>
              ) : (
                <span className="text-red-700 font-medium">Voided — Permanently locked in ledger</span>
              )}
              <button type="button" onClick={() => setDetailItem(null)} className={btnSecondary}>
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Audit Trail Modal */}
      <Modal
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        title="Expense Ledger Audit Trail"
        subtitle="Immutable history of every expense creation, edit, and void"
        size="xl"
      >
        <div className="space-y-3">
          {expenseAudits.length === 0 ? (
            <div className="text-xs text-slate-500 text-center py-8">
              No expense edits or voids logged yet. Every future creation, modification, or void will appear here permanently.
            </div>
          ) : (
            expenseAudits.map((log) => (
              <div key={log.id} className="border border-slate-200 rounded-lg p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {log.action} · {log.summary}
                  </span>
                  <span className="font-mono text-slate-500">{log.actorEmail}</span>
                </div>
                {log.beforeSummary && (
                  <div className="mt-1.5 text-slate-500">
                    <strong>Before:</strong> {log.beforeSummary}
                  </div>
                )}
                {log.afterSummary && (
                  <div className="mt-0.5 text-slate-700">
                    <strong>After:</strong> {log.afterSummary}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}

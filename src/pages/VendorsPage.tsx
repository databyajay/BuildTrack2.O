import React, { useMemo, useState } from 'react';
import { Edit2, Eye, Phone, Plus, Search, Trash2 } from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import type { VendorRecord } from '../types/buildtrack';
import { formatDateIN, formatINR } from '../utils/format';
import { btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal, StatusText } from '../components/ui/Modal';

export function VendorsPage() {
  const { vendors, expenses, pendingPayments, createDocRecord, updateDocRecord, deleteDocRecord } = useBuildTrack();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VendorRecord | null>(null);
  const [viewing, setViewing] = useState<VendorRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    vendorType: 'Material Supplier',
    contactPerson: '',
    phone: '',
    address: '',
    servicesProvided: '',
    openingBalance: '0',
    notes: '',
  });

  const vendorStats = useMemo(() => {
    const activeExp = expenses.filter((e) => e.status !== 'Voided');
    return vendors.map((v) => {
      const linkedExpenses = activeExp.filter(
        (e) => e.vendorId === v.id || (e.vendorName || '').toLowerCase() === v.name.toLowerCase()
      );
      const linkedPending = pendingPayments.filter(
        (p) => p.partyName.toLowerCase() === v.name.toLowerCase()
      );
      const totalPurchases =
        linkedExpenses.reduce((s, e) => s + e.amount, 0) +
        linkedPending.reduce((s, p) => s + p.totalDue, 0);
      const totalPayments =
        linkedExpenses.filter((e) => e.status === 'Paid').reduce((s, e) => s + e.amount, 0) +
        linkedPending.reduce((s, p) => s + p.amountPaid, 0);
      const outstandingBalance = Math.max(0, (v.openingBalance || 0) + totalPurchases - totalPayments);
      return { ...v, totalPurchases, totalPayments, outstandingBalance, linkedExpenses, linkedPending };
    });
  }, [vendors, expenses, pendingPayments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vendorStats;
    return vendorStats.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        v.vendorType.toLowerCase().includes(q) ||
        v.contactPerson.toLowerCase().includes(q) ||
        v.servicesProvided.toLowerCase().includes(q)
    );
  }, [vendorStats, search]);

  const viewingData = viewing ? vendorStats.find((v) => v.id === viewing.id) || null : null;

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      vendorType: 'Material Supplier',
      contactPerson: '',
      phone: '',
      address: '',
      servicesProvided: '',
      openingBalance: '0',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (v: VendorRecord) => {
    setEditing(v);
    setForm({
      name: v.name,
      vendorType: v.vendorType,
      contactPerson: v.contactPerson,
      phone: v.phone,
      address: v.address || '',
      servicesProvided: v.servicesProvided,
      openingBalance: String(v.openingBalance || 0),
      notes: v.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.contactPerson.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim().slice(0, 160),
        vendorType: form.vendorType.trim().slice(0, 80),
        contactPerson: form.contactPerson.trim().slice(0, 120),
        phone: form.phone.trim().slice(0, 30),
        address: form.address.trim().slice(0, 400),
        servicesProvided: form.servicesProvided.trim().slice(0, 400),
        openingBalance: Number(form.openingBalance) || 0,
        notes: form.notes.trim().slice(0, 1000),
      };
      if (editing) {
        await updateDocRecord('vendors', editing.id, payload);
      } else {
        await createDocRecord('vendors', 'ven', payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const totalVendorOutstanding = vendorStats.reduce((s, v) => s + v.outstandingBalance, 0);
  const totalVendorPurchases = vendorStats.reduce((s, v) => s + v.totalPurchases, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Vendors & Contractors</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Supplier directory with live purchase totals, payment histories, and outstanding balances
          </p>
        </div>
        <button type="button" onClick={openCreate} className={btnPrimary}>
          <Plus className="w-4 h-4" />
          Add Vendor
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Registered Vendors & Contractors</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{vendors.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Billed / Purchases</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatINR(totalVendorPurchases)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Vendor Outstanding</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {formatINR(totalVendorOutstanding)}
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendor name, contact, material or service…"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No vendors or contractors found"
          description="Add material suppliers, RCC contractors, plumbers, electricians, and architects to track payables."
          actionLabel="Add Vendor"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Vendor & Type</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Materials / Services</th>
                  <th className="py-3 px-4 text-right">Total Purchases</th>
                  <th className="py-3 px-4 text-right">Total Paid</th>
                  <th className="py-3 px-4 text-right">Outstanding</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{v.name}</div>
                      <div className="text-[11px] text-slate-500">{v.vendorType}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-800">{v.contactPerson}</div>
                      <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                        <Phone className="w-3 h-3" />
                        {v.phone}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-[240px] truncate">{v.servicesProvided}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                      {formatINR(v.totalPurchases)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                      {formatINR(v.totalPayments)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                        v.outstandingBalance > 0 ? 'text-amber-700' : 'text-slate-500'
                      }`}
                    >
                      {formatINR(v.outstandingBalance)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setViewing(v)} title="View Ledger" className="p-1.5 text-slate-500 hover:text-slate-900 rounded">
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => openEdit(v)} title="Edit" className="p-1.5 text-slate-500 hover:text-slate-900 rounded">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => deleteDocRecord('vendors', v.id)} title="Delete" className="p-1.5 text-slate-400 hover:text-red-700 rounded">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Vendor Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Vendor / Contractor' : 'Add Vendor / Contractor'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Vendor / Firm Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Vendor Type *</label>
              <select
                value={form.vendorType}
                onChange={(e) => setForm({ ...form, vendorType: e.target.value })}
                className={inputClass}
              >
                <option value="Material Supplier">Material Supplier</option>
                <option value="Civil Contractor">Civil Contractor</option>
                <option value="MEP Contractor">MEP Contractor</option>
                <option value="Labour Contractor">Labour Contractor</option>
                <option value="Architect / Consultant">Architect / Consultant</option>
                <option value="Machinery / Transport">Machinery / Transport</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Contact Person *</label>
              <input
                type="text"
                required
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Phone Number *</label>
              <input
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Materials / Services Provided *</label>
            <input
              type="text"
              required
              value={form.servicesProvided}
              onChange={(e) => setForm({ ...form, servicesProvided: e.target.value })}
              placeholder="e.g. TMT Steel, OPC 53 Cement, RCC Formwork"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Opening Balance (₹)</label>
              <input
                type="number"
                step="any"
                value={form.openingBalance}
                onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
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
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Saving…' : editing ? 'Update Vendor' : 'Add Vendor'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Vendor Detail & Ledger Modal */}
      <Modal
        open={Boolean(viewingData)}
        onClose={() => setViewing(null)}
        title={viewingData?.name || 'Vendor Details'}
        subtitle={viewingData ? `${viewingData.vendorType} · ${viewingData.contactPerson} · ${viewingData.phone}` : undefined}
        size="xl"
      >
        {viewingData && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <div className="text-slate-500">Total Purchases</div>
                <div className="text-base font-bold font-mono text-slate-900 mt-0.5">{formatINR(viewingData.totalPurchases)}</div>
              </div>
              <div>
                <div className="text-slate-500">Total Paid</div>
                <div className="text-base font-bold font-mono text-emerald-700 mt-0.5">{formatINR(viewingData.totalPayments)}</div>
              </div>
              <div>
                <div className="text-slate-500">Outstanding Balance</div>
                <div className="text-base font-bold font-mono text-amber-700 mt-0.5">{formatINR(viewingData.outstandingBalance)}</div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-900 mb-2">Linked Expense & Purchase History</h3>
              {viewingData.linkedExpenses.length === 0 ? (
                <p className="text-slate-500">No direct expenses linked to this vendor yet.</p>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Tx ID</th>
                        <th className="py-2 px-3">Description</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewingData.linkedExpenses.map((e) => (
                        <tr key={e.id}>
                          <td className="py-2 px-3 font-mono">{formatDateIN(e.date)}</td>
                          <td className="py-2 px-3 font-mono">{e.txCode}</td>
                          <td className="py-2 px-3">{e.description}</td>
                          <td className="py-2 px-3"><StatusText status={e.status} /></td>
                          <td className="py-2 px-3 text-right font-mono font-semibold">{formatINR(e.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {viewingData.linkedPending.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-slate-900 mb-2">Pending Payment Schedule</h3>
                <div className="space-y-2">
                  {viewingData.linkedPending.map((p) => (
                    <div key={p.id} className="flex items-center justify-between p-3 border border-slate-200 rounded-lg">
                      <div>
                        <div className="font-semibold text-slate-900">Due {formatDateIN(p.dueDate)} · <StatusText status={p.status} /></div>
                        <div className="text-slate-500">{p.notes || 'Pending invoice balance'}</div>
                      </div>
                      <div className="text-right font-mono">
                        <div className="font-semibold text-amber-700">Bal: {formatINR(Math.max(0, p.totalDue - p.amountPaid))}</div>
                        <div className="text-[11px] text-slate-500">Paid {formatINR(p.amountPaid)} of {formatINR(p.totalDue)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

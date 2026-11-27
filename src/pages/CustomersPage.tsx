import React, { useMemo, useState } from 'react';
import { Edit2, Eye, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import type { CustomerRecord, NavSectionId } from '../types/buildtrack';
import { formatDateIN, formatINR, todayISO } from '../utils/format';
import { btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal, StatusText } from '../components/ui/Modal';

export function CustomersPage({ onNavigate }: { onNavigate: (s: NavSectionId) => void }) {
  const { customers, receipts, documents, createDocRecord, updateDocRecord, deleteDocRecord } = useBuildTrack();

  const [search, setSearch] = useState('');
  const [unitFilter, setUnitFilter] = useState('All');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<'All' | 'Paid' | 'Partial' | 'Unpaid'>('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [viewing, setViewing] = useState<CustomerRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    address: '',
    unitNumber: '',
    floor: '1st Floor',
    propertyType: '2 BHK — 1,080 sq ft',
    bookingDate: todayISO(),
    agreementDate: '',
    agreementValue: '',
    status: 'Booked' as CustomerRecord['status'],
    notes: '',
  });

  const customerRows = useMemo(() => {
    const activeReceipts = receipts.filter((r) => r.status !== 'Voided');
    return customers.map((c) => {
      const custReceipts = activeReceipts.filter((r) => r.customerId === c.id);
      const amountReceived = custReceipts.reduce((s, r) => s + r.amountReceived, 0);
      const outstanding = Math.max(0, c.agreementValue - amountReceived);
      const payStatus: 'Paid' | 'Partial' | 'Unpaid' =
        amountReceived >= c.agreementValue && c.agreementValue > 0
          ? 'Paid'
          : amountReceived > 0
            ? 'Partial'
            : 'Unpaid';
      const linkedDocs = documents.filter(
        (d) => d.relatedType === 'Customer' && (d.relatedName || '').toLowerCase().includes(c.fullName.toLowerCase())
      );
      return { ...c, amountReceived, outstanding, payStatus, custReceipts, linkedDocs };
    });
  }, [customers, receipts, documents]);

  const filtered = useMemo(() => {
    return customerRows.filter((c) => {
      if (unitFilter !== 'All' && c.unitNumber !== unitFilter) return false;
      if (paymentStatusFilter !== 'All' && c.payStatus !== paymentStatusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          c.fullName.toLowerCase().includes(q) ||
          c.unitNumber.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [customerRows, unitFilter, paymentStatusFilter, search]);

  const viewingRow = viewing ? customerRows.find((c) => c.id === viewing.id) || null : null;

  const openCreate = () => {
    setEditing(null);
    setForm({
      fullName: '',
      phone: '',
      email: '',
      address: '',
      unitNumber: '',
      floor: '1st Floor',
      propertyType: '2 BHK — 1,080 sq ft',
      bookingDate: todayISO(),
      agreementDate: '',
      agreementValue: '',
      status: 'Booked',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRecord) => {
    setEditing(c);
    setForm({
      fullName: c.fullName,
      phone: c.phone,
      email: c.email || '',
      address: c.address || '',
      unitNumber: c.unitNumber,
      floor: c.floor,
      propertyType: c.propertyType,
      bookingDate: c.bookingDate,
      agreementDate: c.agreementDate || '',
      agreementValue: String(c.agreementValue),
      status: c.status,
      notes: c.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(form.agreementValue);
    if (!form.fullName.trim() || !form.unitNumber.trim() || !Number.isFinite(val)) return;
    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName.trim().slice(0, 160),
        phone: form.phone.trim().slice(0, 30),
        email: form.email.trim().slice(0, 160),
        address: form.address.trim().slice(0, 400),
        unitNumber: form.unitNumber.trim().slice(0, 40),
        floor: form.floor.trim().slice(0, 40),
        propertyType: form.propertyType.trim().slice(0, 60),
        bookingDate: form.bookingDate,
        agreementDate: form.agreementDate,
        agreementValue: Math.max(0, val),
        status: form.status,
        notes: form.notes.trim().slice(0, 1500),
      };
      if (editing) {
        await updateDocRecord('customers', editing.id, payload);
      } else {
        await createDocRecord('customers', 'cust', payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const totalAgreement = customerRows.filter((c) => c.status !== 'Cancelled').reduce((s, c) => s + c.agreementValue, 0);
  const totalReceived = customerRows.reduce((s, c) => s + c.amountReceived, 0);
  const totalOutstanding = customerRows.filter((c) => c.status !== 'Cancelled').reduce((s, c) => s + c.outstanding, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Customers & Units</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage flat bookings, registered agreement values, received inflows, and customer-wise outstanding balances
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => onNavigate('receipts')} className={btnSecondary}>
            <Receipt className="w-3.5 h-3.5" />
            Issue Cash Receipt
          </button>
          <button type="button" onClick={openCreate} className={btnPrimary}>
            <Plus className="w-4 h-4" />
            Add Customer / Unit
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Booked / Sold Units</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{customers.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Agreement Value</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{formatINR(totalAgreement)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Amount Received</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">{formatINR(totalReceived)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Customer Outstanding</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">{formatINR(totalOutstanding)}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name, unit, phone, email…"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Units</option>
          {customers.map((c) => (
            <option key={c.id} value={c.unitNumber}>{c.unitNumber}</option>
          ))}
        </select>
        <select
          value={paymentStatusFilter}
          onChange={(e) => setPaymentStatusFilter(e.target.value as typeof paymentStatusFilter)}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Payment Statuses</option>
          <option value="Paid">Fully Paid</option>
          <option value="Partial">Partially Paid</option>
          <option value="Unpaid">Unpaid</option>
        </select>
      </div>

      {/* Customers Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No customers or units found"
          description="Register flat buyers, agreement dates, and agreement values to track customer collections and receipts."
          actionLabel="Add Customer / Unit"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Unit / Flat</th>
                  <th className="py-3 px-4">Customer & Contact</th>
                  <th className="py-3 px-4">Booking / Agreement</th>
                  <th className="py-3 px-4 text-right">Agreement Value</th>
                  <th className="py-3 px-4 text-right">Received</th>
                  <th className="py-3 px-4 text-right">Outstanding</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-900">{c.unitNumber}</div>
                      <div className="text-[11px] text-slate-500">{c.floor} · {c.propertyType}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{c.fullName}</div>
                      <div className="text-[11px] text-slate-500">{c.phone} {c.email ? `· ${c.email}` : ''}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      <div>Book: {formatDateIN(c.bookingDate)}</div>
                      <div className="text-[11px] text-slate-400">Agmt: {formatDateIN(c.agreementDate)}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatINR(c.agreementValue)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatINR(c.amountReceived)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-amber-700">
                      {formatINR(c.outstanding)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={c.payStatus} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setViewing(c)} title="Customer Profile" className="p-1.5 text-slate-500 hover:text-slate-900 rounded">
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => openEdit(c)} title="Edit" className="p-1.5 text-slate-500 hover:text-slate-900 rounded">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => deleteDocRecord('customers', c.id)} title="Delete" className="p-1.5 text-slate-400 hover:text-red-700 rounded">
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

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.unitNumber} — ${editing.fullName}` : 'Add Customer & Unit'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Customer Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Email Address</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Residential Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Flat / Unit Number *</label>
              <input
                type="text"
                required
                value={form.unitNumber}
                onChange={(e) => setForm({ ...form, unitNumber: e.target.value })}
                placeholder="e.g. Flat 201"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Floor *</label>
              <input
                type="text"
                required
                value={form.floor}
                onChange={(e) => setForm({ ...form, floor: e.target.value })}
                placeholder="e.g. 2nd Floor"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Property Type *</label>
              <input
                type="text"
                required
                value={form.propertyType}
                onChange={(e) => setForm({ ...form, propertyType: e.target.value })}
                placeholder="e.g. 2 BHK — 1,080 sq ft"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className={labelClass}>Booking Date *</label>
              <input
                type="date"
                required
                value={form.bookingDate}
                onChange={(e) => setForm({ ...form, bookingDate: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Agreement Date</label>
              <input
                type="date"
                value={form.agreementDate}
                onChange={(e) => setForm({ ...form, agreementDate: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Agreement Value (₹) *</label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={form.agreementValue}
                onChange={(e) => setForm({ ...form, agreementValue: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Status *</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as CustomerRecord['status'] })}
                className={inputClass}
              >
                <option value="Booked">Booked</option>
                <option value="Active">Active</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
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
              {saving ? 'Saving…' : editing ? 'Update Customer' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer Profile Modal */}
      <Modal
        open={Boolean(viewingRow)}
        onClose={() => setViewing(null)}
        title={viewingRow ? `${viewingRow.unitNumber} — ${viewingRow.fullName}` : 'Customer Profile'}
        subtitle={viewingRow ? `${viewingRow.floor} · ${viewingRow.propertyType} · ${viewingRow.phone}` : undefined}
        size="xl"
      >
        {viewingRow && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div>
                <div className="text-slate-500">Agreement Value</div>
                <div className="text-base font-bold font-mono text-slate-900 mt-0.5">{formatINR(viewingRow.agreementValue)}</div>
              </div>
              <div>
                <div className="text-slate-500">Amount Received</div>
                <div className="text-base font-bold font-mono text-emerald-700 mt-0.5">{formatINR(viewingRow.amountReceived)}</div>
              </div>
              <div>
                <div className="text-slate-500">Outstanding Balance</div>
                <div className="text-base font-bold font-mono text-amber-700 mt-0.5">{formatINR(viewingRow.outstanding)}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div><span className="text-slate-500">Email:</span> <span className="text-slate-900">{viewingRow.email || '—'}</span></div>
              <div><span className="text-slate-500">Address:</span> <span className="text-slate-900">{viewingRow.address || '—'}</span></div>
              <div><span className="text-slate-500">Booking Date:</span> <span className="font-mono">{formatDateIN(viewingRow.bookingDate)}</span></div>
              <div><span className="text-slate-500">Agreement Date:</span> <span className="font-mono">{formatDateIN(viewingRow.agreementDate)}</span></div>
            </div>

            <div>
              <h3 className="font-semibold text-slate-900 mb-2">Customer Payment & Receipt History</h3>
              {viewingRow.custReceipts.length === 0 ? (
                <p className="text-slate-500">No payments received from this customer yet.</p>
              ) : (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                        <th className="py-2 px-3">Receipt #</th>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Purpose</th>
                        <th className="py-2 px-3">Method</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewingRow.custReceipts.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2 px-3 font-mono font-semibold">{r.receiptNumber}</td>
                          <td className="py-2 px-3 font-mono">{formatDateIN(r.receiptDate)}</td>
                          <td className="py-2 px-3">{r.paymentPurpose}</td>
                          <td className="py-2 px-3">{r.paymentMethod}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700">{formatINR(r.amountReceived)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {viewingRow.linkedDocs.length > 0 && (
              <div>
                <h3 className="font-semibold text-slate-900 mb-2">Linked Customer Documents</h3>
                <ul className="space-y-1">
                  {viewingRow.linkedDocs.map((d) => (
                    <li key={d.id} className="text-slate-700">• {d.title} ({d.fileName})</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

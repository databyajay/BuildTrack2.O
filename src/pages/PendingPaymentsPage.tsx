import React, { useMemo, useState } from 'react';
import { IndianRupee, Plus, Trash2 } from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import type { PendingPaymentRecord } from '../types/buildtrack';
import { formatDateIN, formatINR, isDueWithinDays, isOverdue, todayISO } from '../utils/format';
import { btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal, StatusText } from '../components/ui/Modal';

export function PendingPaymentsPage() {
  const { pendingPayments, createDocRecord, updateDocRecord, deleteDocRecord } = useBuildTrack();

  const [tab, setTab] = useState<'all' | 'overdue' | 'week' | 'upcoming' | 'paid'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [payModal, setPayModal] = useState<PendingPaymentRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    partyType: 'Vendor' as PendingPaymentRecord['partyType'],
    partyName: '',
    totalDue: '',
    amountPaid: '0',
    dueDate: todayISO(),
    priority: 'High' as PendingPaymentRecord['priority'],
    notes: '',
  });

  const enriched = useMemo(() => {
    return pendingPayments.map((p) => {
      const remaining = Math.max(0, p.totalDue - p.amountPaid);
      const effectiveStatus: PendingPaymentRecord['status'] =
        remaining <= 0 ? 'Paid' : isOverdue(p.dueDate) ? 'Overdue' : p.amountPaid > 0 ? 'Partial' : 'Pending';
      return { ...p, remaining, effectiveStatus };
    });
  }, [pendingPayments]);

  const filtered = useMemo(() => {
    return enriched.filter((p) => {
      if (tab === 'overdue') return p.effectiveStatus === 'Overdue';
      if (tab === 'week') return p.remaining > 0 && isDueWithinDays(p.dueDate, 7);
      if (tab === 'upcoming') return p.remaining > 0 && !isOverdue(p.dueDate);
      if (tab === 'paid') return p.remaining <= 0;
      return true;
    });
  }, [enriched, tab]);

  const totalPending = enriched.filter((p) => p.remaining > 0).reduce((s, p) => s + p.remaining, 0);
  const totalOverdue = enriched.filter((p) => p.effectiveStatus === 'Overdue').reduce((s, p) => s + p.remaining, 0);
  const totalDueWeek = enriched
    .filter((p) => p.remaining > 0 && isDueWithinDays(p.dueDate, 7))
    .reduce((s, p) => s + p.remaining, 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const due = Number(form.totalDue);
    const paid = Math.max(0, Number(form.amountPaid) || 0);
    if (!form.partyName.trim() || !Number.isFinite(due) || due <= 0) return;

    setSaving(true);
    try {
      const status: PendingPaymentRecord['status'] =
        paid >= due ? 'Paid' : isOverdue(form.dueDate) ? 'Overdue' : paid > 0 ? 'Partial' : 'Pending';
      await createDocRecord('pendingPayments', 'pp', {
        partyType: form.partyType,
        partyName: form.partyName.trim().slice(0, 160),
        totalDue: due,
        amountPaid: Math.min(due, paid),
        dueDate: form.dueDate,
        priority: form.priority,
        status,
        notes: form.notes.trim().slice(0, 1000),
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    const add = Number(payAmount);
    if (!Number.isFinite(add) || add <= 0) return;
    setSaving(true);
    try {
      const nextPaid = Math.min(payModal.totalDue, payModal.amountPaid + add);
      const nextStatus: PendingPaymentRecord['status'] =
        nextPaid >= payModal.totalDue ? 'Paid' : isOverdue(payModal.dueDate) ? 'Overdue' : 'Partial';
      await updateDocRecord('pendingPayments', payModal.id, {
        amountPaid: nextPaid,
        status: nextStatus,
      });
      setPayModal(null);
      setPayAmount('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Pending Payments</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track overdue payables, partial vendor settlements, upcoming contractor dues, and customer milestones
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm({
              partyType: 'Vendor',
              partyName: '',
              totalDue: '',
              amountPaid: '0',
              dueDate: todayISO(),
              priority: 'High',
              notes: '',
            });
            setModalOpen(true);
          }}
          className={btnPrimary}
        >
          <Plus className="w-4 h-4" />
          Add Due / Payable
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Pending Balance</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{formatINR(totalPending)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Overdue Payments</div>
          <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${totalOverdue > 0 ? 'text-red-700' : 'text-slate-900'}`}>
            {formatINR(totalOverdue)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Due This Week (7 Days)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">{formatINR(totalDueWeek)}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {([
            ['all', 'All Entries'],
            ['overdue', 'Overdue'],
            ['week', 'Due This Week'],
            ['upcoming', 'Upcoming'],
            ['paid', 'Paid History'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No payment schedules in this view"
          description="Track upcoming vendor bills, contractor running bills, labour settlements, and customer milestone dues."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Party & Type</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Priority & Status</th>
                  <th className="py-3 px-4 text-right">Total Due</th>
                  <th className="py-3 px-4 text-right">Paid So Far</th>
                  <th className="py-3 px-4 text-right">Remaining Balance</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{p.partyName}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.partyType} {p.notes ? `· ${p.notes}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatDateIN(p.dueDate)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <StatusText status={p.effectiveStatus} />
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-600">{p.priority}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(p.totalDue)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">{formatINR(p.amountPaid)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-amber-700">
                      {formatINR(p.remaining)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {p.remaining > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayModal(p);
                              setPayAmount(String(p.remaining));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded"
                          >
                            <IndianRupee className="w-3 h-3" />
                            Pay / Partial
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteDocRecord('pendingPayments', p.id)}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                        >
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

      {/* Add Payable Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Pending Payment / Due" size="md">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Party Type *</label>
              <select
                value={form.partyType}
                onChange={(e) => setForm({ ...form, partyType: e.target.value as PendingPaymentRecord['partyType'] })}
                className={inputClass}
              >
                <option value="Vendor">Vendor</option>
                <option value="Contractor">Contractor</option>
                <option value="Labour">Labour</option>
                <option value="Supplier">Supplier</option>
                <option value="Customer Due">Customer Due</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Priority *</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as PendingPaymentRecord['priority'] })}
                className={inputClass}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass}>Party Name *</label>
            <input
              type="text"
              required
              value={form.partyName}
              onChange={(e) => setForm({ ...form, partyName: e.target.value })}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Total Due (₹) *</label>
              <input
                type="number"
                min={1}
                required
                value={form.totalDue}
                onChange={(e) => setForm({ ...form, totalDue: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Already Paid (₹)</label>
              <input
                type="number"
                min={0}
                value={form.amountPaid}
                onChange={(e) => setForm({ ...form, amountPaid: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Due Date *</label>
              <input
                type="date"
                required
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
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
              {saving ? 'Saving…' : 'Save Schedule'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Partial / Full Payment Modal */}
      <Modal
        open={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title={payModal ? `Record Payment — ${payModal.partyName}` : 'Record Payment'}
        subtitle={
          payModal
            ? `Remaining Balance: ${formatINR(Math.max(0, payModal.totalDue - payModal.amountPaid))}`
            : undefined
        }
        size="md"
      >
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className={labelClass}>Amount Paid Now (₹ INR) *</label>
            <input
              type="number"
              min={1}
              step="any"
              required
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setPayModal(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Updating…' : 'Update Payment Status'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

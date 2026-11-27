import React, { useMemo, useState } from 'react';
import { CalendarDays, Edit2, IndianRupee, Plus, Trash2 } from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import { PAYMENT_METHODS, type WorkerRecord } from '../types/buildtrack';
import { formatDateIN, formatINR, todayISO } from '../utils/format';
import { btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal, StatusText } from '../components/ui/Modal';

export function LabourPage() {
  const {
    workers,
    attendance,
    labourPayments,
    accounts,
    createDocRecord,
    updateDocRecord,
    deleteDocRecord,
  } = useBuildTrack();

  const [tab, setTab] = useState<'roster' | 'attendance' | 'payments' | 'contractors'>('roster');
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [editingWorker, setEditingWorker] = useState<WorkerRecord | null>(null);
  const [payModalWorker, setPayModalWorker] = useState<WorkerRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [workerForm, setWorkerForm] = useState({
    name: '',
    workerType: 'Skilled Mason',
    contractorName: '',
    phone: '',
    dailyWage: '850',
    workCategory: 'Brickwork & Plaster',
    notes: '',
  });

  const [payForm, setPayForm] = useState({
    date: todayISO(),
    amount: '',
    paymentType: 'Wage' as 'Wage' | 'Advance',
    paymentMethod: 'Cash',
    accountId: accounts[0]?.id || '',
    notes: '',
  });

  // Calculate earned wages, workdays, OT, and pending wages per worker
  const workerStats = useMemo(() => {
    return workers.map((w) => {
      const records = attendance.filter((a) => a.workerId === w.id);
      const workdays = records.reduce(
        (s, a) => s + (a.status === 'Present' ? 1 : a.status === 'Half Day' ? 0.5 : 0),
        0
      );
      const overtimeHours = records.reduce((s, a) => s + (a.overtimeHours || 0), 0);
      const totalEarned = records.reduce((s, a) => s + (a.earnedAmount || 0), 0);
      const paidRecords = labourPayments.filter((p) => p.workerId === w.id);
      const totalDisbursed =
        (w.totalPaid || 0) + paidRecords.reduce((s, p) => s + p.amount, 0);
      // Pending wages accounts for earned minus payments recorded after initial balance
      const recordedWagePaid = paidRecords.reduce((s, p) => s + p.amount, 0);
      const pendingWages = Math.max(0, totalEarned - recordedWagePaid);
      return {
        ...w,
        workdays,
        overtimeHours,
        totalEarned,
        recordedWagePaid,
        totalDisbursed,
        pendingWages,
      };
    });
  }, [workers, attendance, labourPayments]);

  const contractorSummary = useMemo(() => {
    const map: Record<string, { workers: number; workdays: number; earned: number; pending: number }> = {};
    workerStats.forEach((w) => {
      const key = w.contractorName || 'Direct Site Labour';
      if (!map[key]) map[key] = { workers: 0, workdays: 0, earned: 0, pending: 0 };
      map[key].workers += 1;
      map[key].workdays += w.workdays;
      map[key].earned += w.totalEarned;
      map[key].pending += w.pendingWages;
    });
    return Object.entries(map).map(([contractor, data]) => ({ contractor, ...data }));
  }, [workerStats]);

  const openAddWorker = () => {
    setEditingWorker(null);
    setWorkerForm({
      name: '',
      workerType: 'Skilled Mason',
      contractorName: '',
      phone: '',
      dailyWage: '850',
      workCategory: 'RCC & Masonry',
      notes: '',
    });
    setWorkerModalOpen(true);
  };

  const openEditWorker = (w: WorkerRecord) => {
    setEditingWorker(w);
    setWorkerForm({
      name: w.name,
      workerType: w.workerType,
      contractorName: w.contractorName || '',
      phone: w.phone || '',
      dailyWage: String(w.dailyWage),
      workCategory: w.workCategory,
      notes: w.notes || '',
    });
    setWorkerModalOpen(true);
  };

  const handleSaveWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerForm.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: workerForm.name.trim().slice(0, 120),
        workerType: workerForm.workerType.trim().slice(0, 80),
        contractorName: workerForm.contractorName.trim().slice(0, 160),
        phone: workerForm.phone.trim().slice(0, 30),
        dailyWage: Math.max(0, Number(workerForm.dailyWage) || 0),
        workCategory: workerForm.workCategory.trim().slice(0, 80),
        advancesPaid: editingWorker?.advancesPaid ?? 0,
        totalPaid: editingWorker?.totalPaid ?? 0,
        active: editingWorker?.active ?? true,
        notes: workerForm.notes.trim().slice(0, 1000),
      };
      if (editingWorker) {
        await updateDocRecord('workers', editingWorker.id, payload);
      } else {
        await createDocRecord('workers', 'wrk', payload);
      }
      setWorkerModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const markAttendance = async (
    worker: WorkerRecord,
    status: 'Present' | 'Half Day' | 'Absent',
    overtimeHours = 0
  ) => {
    const existing = attendance.find((a) => a.workerId === worker.id && a.date === selectedDate);
    const base = status === 'Present' ? worker.dailyWage : status === 'Half Day' ? worker.dailyWage / 2 : 0;
    const earnedAmount = Math.round(base + (overtimeHours * worker.dailyWage) / 8);

    if (existing) {
      await updateDocRecord('attendance', existing.id, {
        status,
        overtimeHours,
        dailyWageSnapshot: worker.dailyWage,
        earnedAmount,
      });
    } else {
      await createDocRecord('attendance', 'att', {
        workerId: worker.id,
        workerName: worker.name,
        date: selectedDate,
        status,
        overtimeHours,
        dailyWageSnapshot: worker.dailyWage,
        earnedAmount,
        notes: '',
      });
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalWorker) return;
    const amt = Number(payForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    setSaving(true);
    try {
      await createDocRecord(
        'labourPayments',
        'lpay',
        {
          workerId: payModalWorker.id,
          workerName: payModalWorker.name,
          date: payForm.date,
          amount: amt,
          paymentType: payForm.paymentType,
          paymentMethod: payForm.paymentMethod,
          accountId: payForm.accountId,
          notes: payForm.notes.trim().slice(0, 500),
        },
        { appendOnly: true }
      );

      await updateDocRecord('workers', payModalWorker.id, {
        advancesPaid:
          payForm.paymentType === 'Advance'
            ? (payModalWorker.advancesPaid || 0) + amt
            : payModalWorker.advancesPaid || 0,
        totalPaid: (payModalWorker.totalPaid || 0) + amt,
      });

      setPayModalWorker(null);
    } finally {
      setSaving(false);
    }
  };

  const totalLabourEarned = workerStats.reduce((s, w) => s + w.totalEarned, 0);
  const totalPendingWages = workerStats.reduce((s, w) => s + w.pendingWages, 0);
  const presentToday = attendance.filter((a) => a.date === selectedDate && a.status !== 'Absent').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Labour & Attendance</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Daily muster roll, overtime wage calculations, advances, pending payouts, and contractor labour tracking
          </p>
        </div>
        <button type="button" onClick={openAddWorker} className={btnPrimary}>
          <Plus className="w-4 h-4" />
          Add Worker
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Registered Workers</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{workers.length}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Active site roster</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Present ({formatDateIN(selectedDate)})</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">{presentToday}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Present or Half Day</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Logged Muster Wages</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatINR(totalLabourEarned)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Calculated from attendance & OT</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pending Muster Wages</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {formatINR(totalPendingWages)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Balance to disburse</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {([
            ['roster', 'Worker Roster'],
            ['attendance', 'Daily Attendance Sheet'],
            ['payments', `Wage History (${labourPayments.length})`],
            ['contractors', 'Contractor Summary'],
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

        {tab === 'attendance' && (
          <div className="flex items-center gap-2 text-xs">
            <CalendarDays className="w-4 h-4 text-slate-400" />
            <span className="text-slate-600">Muster Date:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
            />
          </div>
        )}
      </div>

      {/* Worker Roster */}
      {tab === 'roster' && (
        workerStats.length === 0 ? (
          <EmptyState
            title="No workers added yet"
            description="Register masons, bar benders, carpenters, electricians, and helpers to track attendance and wages."
            actionLabel="Add Worker"
            onAction={openAddWorker}
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                    <th className="py-3 px-4">Worker & Type</th>
                    <th className="py-3 px-4">Contractor & Category</th>
                    <th className="py-3 px-4 text-right">Daily Wage</th>
                    <th className="py-3 px-4 text-right">Workdays / OT</th>
                    <th className="py-3 px-4 text-right">Advances</th>
                    <th className="py-3 px-4 text-right">Total Paid</th>
                    <th className="py-3 px-4 text-right">Pending</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {workerStats.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{w.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {w.workerType} {w.phone ? `· ${w.phone}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-800">{w.contractorName || 'Direct Site Labour'}</div>
                        <div className="text-[11px] text-slate-500">{w.workCategory}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                        {formatINR(w.dailyWage)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {w.workdays}d {w.overtimeHours > 0 ? `+ ${w.overtimeHours}h` : ''}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {formatINR(w.advancesPaid)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                        {formatINR(w.totalPaid)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-amber-700">
                        {formatINR(w.pendingWages)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPayModalWorker(w);
                              setPayForm({
                                date: todayISO(),
                                amount: w.pendingWages > 0 ? String(w.pendingWages) : String(w.dailyWage),
                                paymentType: 'Wage',
                                paymentMethod: 'Cash',
                                accountId: accounts[0]?.id || '',
                                notes: '',
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded"
                          >
                            <IndianRupee className="w-3 h-3" />
                            Pay
                          </button>
                          <button type="button" onClick={() => openEditWorker(w)} className="p-1.5 text-slate-500 hover:text-slate-900 rounded">
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => deleteDocRecord('workers', w.id)} className="p-1.5 text-slate-400 hover:text-red-700 rounded">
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
        )
      )}

      {/* Daily Attendance Marking Sheet */}
      {tab === 'attendance' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900">
              Attendance Sheet — {formatDateIN(selectedDate)}
            </span>
            <span className="text-slate-500">Click status buttons to save directly to Firestore</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Worker</th>
                  <th className="py-3 px-4 text-right">Daily Rate</th>
                  <th className="py-3 px-4">Mark Status</th>
                  <th className="py-3 px-4 text-right">Overtime (hrs)</th>
                  <th className="py-3 px-4 text-right">Day&apos;s Wage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {workers.map((w) => {
                  const rec = attendance.find((a) => a.workerId === w.id && a.date === selectedDate);
                  return (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{w.name}</div>
                        <div className="text-[11px] text-slate-500">{w.workerType}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{formatINR(w.dailyWage)}</td>
                      <td className="py-3 px-4">
                        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                          {(['Present', 'Half Day', 'Absent'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => markAttendance(w, st, rec?.overtimeHours || 0)}
                              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                                rec?.status === st
                                  ? st === 'Present'
                                    ? 'bg-emerald-600 text-white'
                                    : st === 'Half Day'
                                      ? 'bg-amber-600 text-white'
                                      : 'bg-red-600 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <input
                          type="number"
                          min={0}
                          max={12}
                          value={rec?.overtimeHours ?? 0}
                          onChange={(e) =>
                            markAttendance(
                              w,
                              rec?.status || 'Present',
                              Math.max(0, Math.min(12, Number(e.target.value) || 0))
                            )
                          }
                          className="w-16 px-2 py-1 text-xs font-mono text-right border border-slate-300 rounded-md"
                        />
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(rec?.earnedAmount ?? 0)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Wage & Advance Payment History */}
      {tab === 'payments' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Worker</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {labourPayments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{formatDateIN(p.date)}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{p.workerName}</td>
                    <td className="py-3 px-4"><StatusText status={p.paymentType} tone={p.paymentType === 'Wage' ? 'success' : 'warning'} /></td>
                    <td className="py-3 px-4 text-slate-600">{p.paymentMethod}</td>
                    <td className="py-3 px-4 text-slate-600">{p.notes || '—'}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatINR(p.amount)}
                    </td>
                  </tr>
                ))}
                {labourPayments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">No wage payments recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Contractor Summary */}
      {tab === 'contractors' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Contractor / Group</th>
                  <th className="py-3 px-4 text-right">Workers</th>
                  <th className="py-3 px-4 text-right">Total Workdays</th>
                  <th className="py-3 px-4 text-right">Muster Wages Earned</th>
                  <th className="py-3 px-4 text-right">Pending Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {contractorSummary.map((c) => (
                  <tr key={c.contractor} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{c.contractor}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.workers}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.workdays}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">{formatINR(c.earned)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-amber-700">
                      {formatINR(c.pending)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Worker Modal */}
      <Modal
        open={workerModalOpen}
        onClose={() => setWorkerModalOpen(false)}
        title={editingWorker ? 'Edit Worker Record' : 'Add Site Worker'}
        size="md"
      >
        <form onSubmit={handleSaveWorker} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Worker Full Name *</label>
              <input
                type="text"
                required
                value={workerForm.name}
                onChange={(e) => setWorkerForm({ ...workerForm, name: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Worker Type *</label>
              <input
                type="text"
                required
                value={workerForm.workerType}
                onChange={(e) => setWorkerForm({ ...workerForm, workerType: e.target.value })}
                placeholder="Mason, Helper, Bar Bender, Plumber"
                className={inputClass}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Contractor Name</label>
              <input
                type="text"
                value={workerForm.contractorName}
                onChange={(e) => setWorkerForm({ ...workerForm, contractorName: e.target.value })}
                placeholder="Optional contractor"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Phone Number</label>
              <input
                type="text"
                value={workerForm.phone}
                onChange={(e) => setWorkerForm({ ...workerForm, phone: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Daily Wage (₹ INR) *</label>
              <input
                type="number"
                min={0}
                required
                value={workerForm.dailyWage}
                onChange={(e) => setWorkerForm({ ...workerForm, dailyWage: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Work Category *</label>
              <input
                type="text"
                required
                value={workerForm.workCategory}
                onChange={(e) => setWorkerForm({ ...workerForm, workCategory: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              rows={2}
              value={workerForm.notes}
              onChange={(e) => setWorkerForm({ ...workerForm, notes: e.target.value })}
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setWorkerModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Saving…' : editingWorker ? 'Update Worker' : 'Add Worker'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Pay Wage / Advance Modal */}
      <Modal
        open={Boolean(payModalWorker)}
        onClose={() => setPayModalWorker(null)}
        title={payModalWorker ? `Pay ${payModalWorker.name}` : 'Record Payment'}
        size="md"
      >
        <form onSubmit={handleSavePayment} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Date *</label>
              <input
                type="date"
                required
                value={payForm.date}
                onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Payment Type *</label>
              <select
                value={payForm.paymentType}
                onChange={(e) => setPayForm({ ...payForm, paymentType: e.target.value as 'Wage' | 'Advance' })}
                className={inputClass}
              >
                <option value="Wage">Wage Payout</option>
                <option value="Advance">Advance Payment</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Amount (₹ INR) *</label>
              <input
                type="number"
                min={1}
                required
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Method *</label>
              <select
                value={payForm.paymentMethod}
                onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
                className={inputClass}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass}>Notes</label>
            <input
              type="text"
              value={payForm.notes}
              onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              placeholder="Weekly muster settlement / advance reason"
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setPayModalWorker(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Recording…' : 'Record Payout'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

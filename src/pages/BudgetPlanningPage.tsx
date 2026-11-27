import React, { useMemo, useState } from 'react';
import { AlertTriangle, Edit2, Plus, Save, Trash2 } from 'lucide-react';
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
import { BUDGET_CATEGORIES, MAIN_PROJECT_ID, type BudgetItem } from '../types/buildtrack';
import { formatINR, formatINRCompact } from '../utils/format';
import { btnDanger, btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal } from '../components/ui/Modal';

export function BudgetPlanningPage() {
  const { project, budgets, expenses, metrics, createDocRecord, updateDocRecord, deleteDocRecord } = useBuildTrack();

  const [totalBudgetInput, setTotalBudgetInput] = useState(String(project?.totalBudget ?? 0));
  const [editingTotal, setEditingTotal] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetItem | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    scope: 'Category' as 'Phase' | 'Category',
    category: 'RCC',
    estimatedAmount: '',
    notes: '',
  });

  const activeExpenses = useMemo(() => expenses.filter((e) => e.status !== 'Voided'), [expenses]);

  const rows = useMemo(() => {
    return budgets.map((b) => {
      const actual = activeExpenses
        .filter((e) => {
          const cat = e.category.toLowerCase();
          const bCat = b.category.toLowerCase();
          if (bCat === 'rcc') return ['cement', 'sand', 'aggregate', 'contractor'].includes(cat);
          if (bCat === 'brickwork') return cat === 'bricks';
          if (bCat === 'labour') return ['labour', 'permissions', 'architect', 'engineer', 'safety'].includes(cat);
          return cat === bCat;
        })
        .reduce((s, e) => s + e.amount, 0);
      const remaining = b.estimatedAmount - actual;
      const pct = b.estimatedAmount > 0 ? Math.round((actual / b.estimatedAmount) * 1000) / 10 : 0;
      return { ...b, actual, remaining, pct, overBudget: actual > b.estimatedAmount };
    });
  }, [budgets, activeExpenses]);

  const totalAllocated = useMemo(() => budgets.reduce((s, b) => s + b.estimatedAmount, 0), [budgets]);
  const overBudgetRows = useMemo(() => rows.filter((r) => r.overBudget), [rows]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', scope: 'Category', category: 'RCC', estimatedAmount: '', notes: '' });
    setModalOpen(true);
  };

  const openEdit = (item: BudgetItem) => {
    setEditing(item);
    setForm({
      name: item.name,
      scope: item.scope,
      category: item.category,
      estimatedAmount: String(item.estimatedAmount),
      notes: item.notes || '',
    });
    setModalOpen(true);
  };

  const handleSaveTotalBudget = async () => {
    const val = Number(totalBudgetInput);
    if (!Number.isFinite(val) || val < 0) return;
    await updateDocRecord('projects', MAIN_PROJECT_ID, { totalBudget: val });
    setEditingTotal(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const est = Number(form.estimatedAmount);
    if (!form.name.trim() || !Number.isFinite(est) || est < 0) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim().slice(0, 120),
        scope: form.scope,
        category: form.category,
        estimatedAmount: est,
        notes: form.notes.trim().slice(0, 1000),
      };
      if (editing) {
        await updateDocRecord('budgets', editing.id, payload);
      } else {
        await createDocRecord('budgets', 'bdg', payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Budget Planning</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Allocate master project, construction phase, and category budgets against live actual spending
          </p>
        </div>
        <button type="button" onClick={openCreate} className={btnPrimary}>
          <Plus className="w-4 h-4" />
          Add Budget Line
        </button>
      </div>

      {/* Top Budget Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">Total Project Budget</span>
            {!editingTotal && (
              <button
                type="button"
                onClick={() => {
                  setTotalBudgetInput(String(metrics.totalProjectBudget));
                  setEditingTotal(true);
                }}
                className="text-xs text-amber-700 font-medium hover:underline"
              >
                Edit
              </button>
            )}
          </div>
          {editingTotal ? (
            <div className="flex items-center gap-2 mt-2">
              <input
                type="number"
                min={0}
                value={totalBudgetInput}
                onChange={(e) => setTotalBudgetInput(e.target.value)}
                className="w-full px-2.5 py-1 text-sm font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleSaveTotalBudget}
                className="p-1.5 bg-amber-600 text-white rounded-lg"
                title="Save"
              >
                <Save className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
              {formatINR(metrics.totalProjectBudget)}
            </div>
          )}
          <div className="text-[11px] text-slate-500 mt-1">
            Allocated across lines: {formatINRCompact(totalAllocated)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Actual Spending</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1.5">
            {formatINR(metrics.totalProjectExpenses)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {metrics.budgetConsumedPercent}% of total budget consumed
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Remaining Budget</div>
          <div
            className={`text-xl font-bold font-mono tabular-nums mt-1.5 ${
              metrics.remainingBudget < 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {formatINR(metrics.remainingBudget)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {metrics.remainingBudget < 0 ? 'Over total project estimate' : 'Available project balance'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Over-Budget Warnings</div>
          <div className={`text-xl font-bold font-mono tabular-nums mt-1.5 ${overBudgetRows.length > 0 ? 'text-red-700' : 'text-slate-900'}`}>
            {overBudgetRows.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {overBudgetRows.length > 0 ? overBudgetRows.map((r) => r.category).join(', ') : 'All categories within limit'}
          </div>
        </div>
      </div>

      {/* Over-budget warning banner */}
      {overBudgetRows.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-xs text-red-900">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <strong>Over-Budget Alert:</strong>{' '}
            {overBudgetRows.map((r) => `${r.name} (${r.pct}% used)`).join(', ')} have exceeded their estimated allocations.
          </div>
        </div>
      )}

      {/* Budget vs Actual Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-1">Budget vs Actual Chart</h2>
        <p className="text-xs text-slate-500 mb-4">Estimated allocation compared with live recorded expenditures</p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows.map((r) => ({ name: r.category, Estimated: r.estimatedAmount, Actual: r.actual }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => formatINRCompact(v)} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={74} />
              <Tooltip formatter={(val: unknown) => formatINR(Number(val))} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="Estimated" fill="#94A3B8" radius={[4, 4, 0, 0]} maxBarSize={32} />
              <Bar dataKey="Actual" fill="#D97706" radius={[4, 4, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Budget Breakdown Table */}
      {rows.length === 0 ? (
        <EmptyState
          title="No budget allocations configured"
          description="Set budgets for Foundation, RCC, Steel, Brickwork, Plumbing, Electrical, and Finishing to track overruns."
          actionLabel="Add Budget Line"
          onAction={openCreate}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Budget Line</th>
                  <th className="py-3 px-4">Scope · Category</th>
                  <th className="py-3 px-4 text-right">Estimated Budget</th>
                  <th className="py-3 px-4 text-right">Actual Spent</th>
                  <th className="py-3 px-4 text-right">Remaining</th>
                  <th className="py-3 px-4 w-44">Consumed</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{r.name}</div>
                      {r.notes && <div className="text-[11px] text-slate-500 truncate max-w-[260px]">{r.notes}</div>}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {r.scope} · {r.category}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatINR(r.estimatedAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatINR(r.actual)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                        r.overBudget ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatINR(r.remaining)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className={`font-mono tabular-nums font-semibold ${r.overBudget ? 'text-red-700' : 'text-slate-700'}`}>
                          {r.pct}%
                        </span>
                        {r.overBudget && <span className="text-red-700 font-semibold">Over Budget</span>}
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            r.overBudget ? 'bg-red-600' : r.pct > 80 ? 'bg-amber-600' : 'bg-emerald-600'
                          }`}
                          style={{ width: `${Math.min(100, r.pct)}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => openEdit(r)} className="p-1.5 text-slate-500 hover:text-slate-900 rounded">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteDocRecord('budgets', r.id)}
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

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Budget Allocation' : 'Add Budget Allocation'}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelClass}>Budget Line Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. RCC Structure & Concrete"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Scope *</label>
              <select
                value={form.scope}
                onChange={(e) => setForm({ ...form, scope: e.target.value as 'Phase' | 'Category' })}
                className={inputClass}
              >
                <option value="Phase">Phase</option>
                <option value="Category">Category</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputClass}
              >
                {BUDGET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass}>Estimated Budget (₹ INR) *</label>
            <input
              type="number"
              min={0}
              step="any"
              required
              value={form.estimatedAmount}
              onChange={(e) => setForm({ ...form, estimatedAmount: e.target.value })}
              className={inputClass}
            />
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
              {saving ? 'Saving…' : editing ? 'Update Budget' : 'Add Budget'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

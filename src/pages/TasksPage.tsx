import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import {
  CONSTRUCTION_PHASES,
  type PriorityLevel,
  type TaskRecord,
  type TaskStatus,
} from '../types/buildtrack';
import { formatDateIN, formatINR, isDueWithinDays, isOverdue, todayISO } from '../utils/format';
import { btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal, StatusText } from '../components/ui/Modal';

const STATUSES: TaskStatus[] = ['Not Started', 'In Progress', 'Completed', 'Delayed'];
const PRIORITIES: PriorityLevel[] = ['Low', 'Medium', 'High', 'Critical'];

export function TasksPage() {
  const { project, tasks, createDocRecord, updateDocRecord, deleteDocRecord } = useBuildTrack();

  const [view, setView] = useState<'list' | 'kanban' | 'gantt'>('list');
  const [search, setSearch] = useState('');
  const [phaseFilter, setPhaseFilter] = useState('All');
  const [quickFilter, setQuickFilter] = useState<'all' | 'overdue' | 'upcoming'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TaskRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    phase: 'RCC Structure',
    startDate: todayISO(),
    dueDate: todayISO(),
    assignedTo: project?.partner1Name || 'Partner 1',
    contractorName: '',
    status: 'Not Started' as TaskStatus,
    priority: 'Medium' as PriorityLevel,
    estimatedCost: '0',
    actualCost: '0',
    progressPercent: '0',
    notes: '',
  });

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      if (phaseFilter !== 'All' && t.phase !== phaseFilter) return false;
      if (quickFilter === 'overdue' && !(t.status !== 'Completed' && isOverdue(t.dueDate))) return false;
      if (quickFilter === 'upcoming' && !(t.status !== 'Completed' && isDueWithinDays(t.dueDate, 14))) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          t.name.toLowerCase().includes(q) ||
          t.phase.toLowerCase().includes(q) ||
          t.assignedTo.toLowerCase().includes(q) ||
          (t.contractorName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tasks, phaseFilter, quickFilter, search]);

  // Gantt timeline bounds
  const ganttBounds = useMemo(() => {
    if (filtered.length === 0) return { minMs: Date.now(), maxMs: Date.now() + 86400000 * 30 };
    const starts = filtered.map((t) => new Date(t.startDate).getTime()).filter(Number.isFinite);
    const ends = filtered.map((t) => new Date(t.dueDate).getTime()).filter(Number.isFinite);
    const minMs = Math.min(...starts);
    const maxMs = Math.max(...ends, minMs + 86400000 * 14);
    return { minMs, maxMs };
  }, [filtered]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      phase: 'RCC Structure',
      startDate: todayISO(),
      dueDate: todayISO(),
      assignedTo: project?.partner1Name || 'Partner 1',
      contractorName: '',
      status: 'Not Started',
      priority: 'Medium',
      estimatedCost: '0',
      actualCost: '0',
      progressPercent: '0',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (t: TaskRecord) => {
    setEditing(t);
    setForm({
      name: t.name,
      phase: t.phase,
      startDate: t.startDate,
      dueDate: t.dueDate,
      assignedTo: t.assignedTo,
      contractorName: t.contractorName || '',
      status: t.status,
      priority: t.priority,
      estimatedCost: String(t.estimatedCost),
      actualCost: String(t.actualCost),
      progressPercent: String(t.progressPercent),
      notes: t.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim().slice(0, 180),
        phase: form.phase,
        startDate: form.startDate,
        dueDate: form.dueDate,
        assignedTo: form.assignedTo.trim().slice(0, 120),
        contractorName: form.contractorName.trim().slice(0, 160),
        status: form.status,
        priority: form.priority,
        estimatedCost: Math.max(0, Number(form.estimatedCost) || 0),
        actualCost: Math.max(0, Number(form.actualCost) || 0),
        progressPercent:
          form.status === 'Completed'
            ? 100
            : Math.min(100, Math.max(0, Number(form.progressPercent) || 0)),
        notes: form.notes.trim().slice(0, 1500),
      };
      if (editing) {
        await updateDocRecord('tasks', editing.id, payload);
      } else {
        await createDocRecord('tasks', 'tsk', payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const quickMoveStatus = async (task: TaskRecord, status: TaskStatus) => {
    await updateDocRecord('tasks', task.id, {
      status,
      progressPercent: status === 'Completed' ? 100 : status === 'Not Started' ? 0 : Math.max(10, task.progressPercent),
    });
  };

  const overdueCount = tasks.filter((t) => t.status !== 'Completed' && isOverdue(t.dueDate)).length;
  const completedCount = tasks.filter((t) => t.status === 'Completed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Construction Tasks & Timeline</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Schedule milestones across all 15 construction phases with List, Kanban, and Gantt timeline views
          </p>
        </div>
        <button type="button" onClick={openCreate} className={btnPrimary}>
          <Plus className="w-4 h-4" />
          Add Task
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Tasks</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">{tasks.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Completed</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">{completedCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Overdue Tasks</div>
          <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${overdueCount > 0 ? 'text-red-700' : 'text-slate-900'}`}>
            {overdueCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Est. vs Actual Cost</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {formatINR(tasks.reduce((s, t) => s + t.actualCost, 0))} / {formatINR(tasks.reduce((s, t) => s + t.estimatedCost, 0))}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {([
            ['list', 'Task List'],
            ['kanban', 'Kanban Board'],
            ['gantt', 'Gantt Timeline'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setView(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                view === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search task, assignee…"
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="All">All 15 Phases</option>
            {CONSTRUCTION_PHASES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select
            value={quickFilter}
            onChange={(e) => setQuickFilter(e.target.value as typeof quickFilter)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="all">All Schedules</option>
            <option value="overdue">Overdue Only</option>
            <option value="upcoming">Due Next 14 Days</option>
          </select>
        </div>
      </div>

      {/* List View */}
      {view === 'list' && (
        filtered.length === 0 ? (
          <EmptyState
            title="No construction tasks match your filters"
            description="Create tasks across Excavation, Foundation, RCC Structure, Brickwork, MEP, and Handover phases."
            actionLabel="Add Task"
            onAction={openCreate}
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                    <th className="py-3 px-4">Task & Phase</th>
                    <th className="py-3 px-4">Schedule</th>
                    <th className="py-3 px-4">Assigned / Contractor</th>
                    <th className="py-3 px-4">Priority & Status</th>
                    <th className="py-3 px-4 w-36">Progress</th>
                    <th className="py-3 px-4 text-right">Est / Actual Cost</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((t) => {
                    const overdue = t.status !== 'Completed' && isOverdue(t.dueDate);
                    return (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{t.name}</div>
                          <div className="text-[11px] text-slate-500">{t.phase}</div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                          <div className="text-slate-700">{formatDateIN(t.startDate)} → {formatDateIN(t.dueDate)}</div>
                          {overdue && <div className="text-[11px] font-sans font-semibold text-red-700">Overdue</div>}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800">{t.assignedTo}</div>
                          <div className="text-[11px] text-slate-500">{t.contractorName || '—'}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <StatusText status={t.status} />
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-600">{t.priority}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                            <span>{t.progressPercent}%</span>
                          </div>
                          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                t.status === 'Completed'
                                  ? 'bg-emerald-600'
                                  : t.status === 'Delayed' || overdue
                                    ? 'bg-red-600'
                                    : 'bg-amber-600'
                              }`}
                              style={{ width: `${t.progressPercent}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="text-slate-900 font-medium">{formatINR(t.actualCost)}</div>
                          <div className="text-[11px] text-slate-400">Est {formatINR(t.estimatedCost)}</div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button type="button" onClick={() => openEdit(t)} className="p-1.5 text-slate-500 hover:text-slate-900 rounded">
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={() => deleteDocRecord('tasks', t.id)} className="p-1.5 text-slate-400 hover:text-red-700 rounded">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* Kanban Board */}
      {view === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {STATUSES.map((statusCol) => {
            const colTasks = filtered.filter((t) => t.status === statusCol);
            return (
              <div key={statusCol} className="bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex flex-col">
                <div className="flex items-center justify-between px-1 pb-3 mb-2 border-b border-slate-200">
                  <StatusText status={statusCol} />
                  <span className="text-xs font-mono text-slate-500">{colTasks.length}</span>
                </div>
                <div className="space-y-2.5 flex-1">
                  {colTasks.map((t) => (
                    <div key={t.id} className="bg-white border border-slate-200 rounded-lg p-3.5">
                      <div className="text-[11px] text-slate-500">
                        {t.phase} · {t.priority}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 mt-1">{t.name}</div>
                      <div className="text-[11px] text-slate-500 mt-1.5">
                        Due {formatDateIN(t.dueDate)} · {t.assignedTo}
                      </div>
                      <div className="mt-2.5 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-600 rounded-full" style={{ width: `${t.progressPercent}%` }} />
                      </div>
                      <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <select
                          value={t.status}
                          onChange={(e) => quickMoveStatus(t, e.target.value as TaskStatus)}
                          aria-label="Move task status"
                          className="text-[11px] bg-slate-50 border border-slate-200 rounded px-1.5 py-1 text-slate-700"
                        >
                          {STATUSES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                        <button type="button" onClick={() => openEdit(t)} className="text-[11px] text-amber-700 font-medium hover:underline">
                          Edit
                        </button>
                      </div>
                    </div>
                  ))}
                  {colTasks.length === 0 && (
                    <div className="text-xs text-slate-400 text-center py-6">No tasks</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Gantt-Style Visual Timeline */}
      {view === 'gantt' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
          <div className="flex items-center justify-between mb-4 text-xs text-slate-500">
            <span className="font-semibold text-slate-900">Construction Schedule Gantt Timeline</span>
            <span className="font-mono">
              {formatDateIN(new Date(ganttBounds.minMs).toISOString())} → {formatDateIN(new Date(ganttBounds.maxMs).toISOString())}
            </span>
          </div>
          <div className="min-w-[680px] space-y-3">
            {filtered.map((t) => {
              const span = Math.max(1, ganttBounds.maxMs - ganttBounds.minMs);
              const sMs = new Date(t.startDate).getTime();
              const eMs = Math.max(sMs + 86400000 * 2, new Date(t.dueDate).getTime());
              const leftPct = Math.max(0, Math.min(95, ((sMs - ganttBounds.minMs) / span) * 100));
              const widthPct = Math.max(4, Math.min(100 - leftPct, ((eMs - sMs) / span) * 100));
              const barColor =
                t.status === 'Completed'
                  ? 'bg-emerald-600'
                  : t.status === 'Delayed'
                    ? 'bg-red-600'
                    : t.status === 'In Progress'
                      ? 'bg-amber-600'
                      : 'bg-slate-400';

              return (
                <div key={t.id} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <div className="col-span-4 pr-2">
                    <div className="font-semibold text-slate-900 truncate">{t.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {t.phase} · {formatDateIN(t.startDate)} – {formatDateIN(t.dueDate)}
                    </div>
                  </div>
                  <div className="col-span-8 relative h-7 bg-slate-100 rounded-md overflow-hidden">
                    <div
                      className={`absolute top-1 bottom-1 rounded ${barColor} flex items-center px-2 text-[10px] font-mono font-semibold text-white truncate`}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      title={`${t.name}: ${t.progressPercent}%`}
                    >
                      {t.progressPercent}%
                    </div>
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="text-xs text-slate-500 text-center py-8">No tasks to plot on timeline.</div>
            )}
          </div>
        </div>
      )}

      {/* Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Construction Task' : 'Add Construction Task'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Task Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Phase *</label>
              <select
                value={form.phase}
                onChange={(e) => setForm({ ...form, phase: e.target.value })}
                className={inputClass}
              >
                {CONSTRUCTION_PHASES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className={labelClass}>Start Date *</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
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
            <div>
              <label className={labelClass}>Status *</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatus })}
                className={inputClass}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Priority *</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as PriorityLevel })}
                className={inputClass}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Assigned Person *</label>
              <input
                type="text"
                required
                value={form.assignedTo}
                onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Contractor</label>
              <input
                type="text"
                value={form.contractorName}
                onChange={(e) => setForm({ ...form, contractorName: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Estimated Cost (₹)</label>
              <input
                type="number"
                min={0}
                value={form.estimatedCost}
                onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Actual Cost (₹)</label>
              <input
                type="number"
                min={0}
                value={form.actualCost}
                onChange={(e) => setForm({ ...form, actualCost: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Progress ({form.progressPercent}%)</label>
              <input
                type="range"
                min={0}
                max={100}
                value={form.progressPercent}
                onChange={(e) => setForm({ ...form, progressPercent: e.target.value })}
                className="w-full accent-amber-600 mt-2"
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
              {saving ? 'Saving…' : editing ? 'Update Task' : 'Create Task'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

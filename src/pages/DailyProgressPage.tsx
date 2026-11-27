import React, { useMemo, useState } from 'react';
import { Calendar, Camera, Edit2, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import { CONSTRUCTION_PHASES, type DailyLog, type PhotoAttachment } from '../types/buildtrack';
import {
  fileToSafeDataUrl,
  formatDateIN,
  isSafeAssetUrl,
  SAFE_IMAGE_ACCEPT,
  todayISO,
  validateUploadFile,
} from '../utils/format';
import { btnDanger, btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal } from '../components/ui/Modal';

export function DailyProgressPage() {
  const { dailyLogs, createDocRecord, updateDocRecord, deleteDocRecord } = useBuildTrack();

  const [viewMode, setViewMode] = useState<'timeline' | 'gallery' | 'weekly'>('timeline');
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [phaseFilter, setPhaseFilter] = useState('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DailyLog | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; caption: string; date: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [form, setForm] = useState({
    date: todayISO(),
    phase: 'RCC Structure',
    workCompleted: '',
    workPlanned: '',
    supervisor: '',
    workersPresent: 0,
    materialsUsed: '',
    progressPercent: 0,
    issues: '',
    weather: 'Clear',
    notes: '',
    photos: [] as PhotoAttachment[],
  });

  const filtered = useMemo(() => {
    return dailyLogs.filter((log) => {
      if (dateFilter && log.date !== dateFilter) return false;
      if (phaseFilter !== 'All' && log.phase !== phaseFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          log.workCompleted.toLowerCase().includes(q) ||
          log.phase.toLowerCase().includes(q) ||
          log.supervisor.toLowerCase().includes(q) ||
          (log.materialsUsed || '').toLowerCase().includes(q) ||
          (log.issues || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [dailyLogs, dateFilter, phaseFilter, search]);

  const allPhotos = useMemo(() => {
    const items: { url: string; caption: string; date: string; phase: string }[] = [];
    filtered.forEach((log) => {
      (log.photos || []).forEach((p) => {
        if (isSafeAssetUrl(p.url)) items.push({ url: p.url, caption: p.caption || log.phase, date: log.date, phase: log.phase });
      });
    });
    return items;
  }, [filtered]);

  const weeklySummary = useMemo(() => {
    const weeks: Record<string, { logs: number; avgWorkers: number; maxProgress: number; phases: Set<string> }> = {};
    dailyLogs.forEach((log) => {
      const d = new Date(log.date);
      const startOfWeek = new Date(d);
      startOfWeek.setDate(d.getDate() - d.getDay());
      const key = startOfWeek.toISOString().slice(0, 10);
      if (!weeks[key]) weeks[key] = { logs: 0, avgWorkers: 0, maxProgress: 0, phases: new Set() };
      weeks[key].logs += 1;
      weeks[key].avgWorkers += log.workersPresent;
      weeks[key].maxProgress = Math.max(weeks[key].maxProgress, log.progressPercent);
      weeks[key].phases.add(log.phase);
    });
    return Object.entries(weeks)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([weekStart, data]) => ({
        weekStart,
        logs: data.logs,
        avgWorkers: Math.round(data.avgWorkers / data.logs),
        maxProgress: data.maxProgress,
        phases: Array.from(data.phases).join(', '),
      }));
  }, [dailyLogs]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      date: todayISO(),
      phase: dailyLogs[0]?.phase || 'RCC Structure',
      workCompleted: '',
      workPlanned: '',
      supervisor: dailyLogs[0]?.supervisor || '',
      workersPresent: dailyLogs[0]?.workersPresent || 15,
      materialsUsed: '',
      progressPercent: dailyLogs[0]?.progressPercent || 0,
      issues: '',
      weather: 'Clear / 30°C',
      notes: '',
      photos: [],
    });
    setModalOpen(true);
  };

  const openEdit = (log: DailyLog) => {
    setEditing(log);
    setForm({
      date: log.date,
      phase: log.phase,
      workCompleted: log.workCompleted,
      workPlanned: log.workPlanned || '',
      supervisor: log.supervisor,
      workersPresent: log.workersPresent,
      materialsUsed: log.materialsUsed || '',
      progressPercent: log.progressPercent,
      issues: log.issues || '',
      weather: log.weather || '',
      notes: log.notes || '',
      photos: log.photos || [],
    });
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const files = Array.from(e.target.files || []).slice(0, Math.max(0, 6 - form.photos.length));
    const uploaded: PhotoAttachment[] = [];
    const errors: string[] = [];
    for (const file of files) {
      const validation = validateUploadFile(file, { allowPdf: false });
      if (!validation.ok) {
        errors.push(validation.error);
        continue;
      }
      try {
        const dataUrl = await fileToSafeDataUrl(file, 95000);
        if (dataUrl) {
          uploaded.push({ url: dataUrl, caption: file.name.replace(/\.[^.]+$/, '').slice(0, 300) });
        } else {
          errors.push(`Could not compress "${file.name}" within size limits.`);
        }
      } catch {
        errors.push(`Failed to read image "${file.name}".`);
      }
    }
    if (errors.length > 0) setUploadError(errors[0]);
    setForm((prev) => ({ ...prev, photos: [...prev.photos, ...uploaded].slice(0, 6) }));
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.workCompleted.trim() || !form.supervisor.trim()) return;
    setSaving(true);
    try {
      const payload = {
        date: form.date,
        phase: form.phase,
        workCompleted: form.workCompleted.trim().slice(0, 2000),
        workPlanned: form.workPlanned.trim().slice(0, 2000),
        supervisor: form.supervisor.trim().slice(0, 120),
        workersPresent: Math.max(0, Number(form.workersPresent) || 0),
        materialsUsed: form.materialsUsed.trim().slice(0, 1000),
        progressPercent: Math.min(100, Math.max(0, Number(form.progressPercent) || 0)),
        issues: form.issues.trim().slice(0, 1000),
        weather: form.weather.trim().slice(0, 60),
        notes: form.notes.trim().slice(0, 1500),
        photos: form.photos.slice(0, 6),
      };
      if (editing) {
        await updateDocRecord('dailyLogs', editing.id, payload);
      } else {
        await createDocRecord('dailyLogs', 'log', payload);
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Daily Site Progress</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track daily site execution, manpower attendance, materials consumed, delays, and site photographs
          </p>
        </div>
        <button type="button" onClick={openCreate} className={btnPrimary}>
          <Plus className="w-4 h-4" />
          Add Daily Report
        </button>
      </div>

      {/* View Switcher + Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {(['timeline', 'gallery', 'weekly'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap ${
                viewMode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m === 'timeline' ? 'Progress Timeline' : m === 'gallery' ? `Photo Gallery (${allPhotos.length})` : 'Weekly Overview'}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search site logs…"
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
            />
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
          />
          <select
            value={phaseFilter}
            onChange={(e) => setPhaseFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-amber-600"
          >
            <option value="All">All Phases</option>
            {CONSTRUCTION_PHASES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          {(dateFilter || phaseFilter !== 'All' || search) && (
            <button
              type="button"
              onClick={() => {
                setDateFilter('');
                setPhaseFilter('All');
                setSearch('');
              }}
              className="text-xs text-amber-700 font-medium hover:underline"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Timeline View */}
      {viewMode === 'timeline' && (
        <div className="space-y-4">
          {filtered.length === 0 ? (
            <EmptyState
              title="No daily site reports found"
              description="Record today's site progress, workers present, materials consumed, and site photos."
              actionLabel="Add Daily Report"
              onAction={openCreate}
            />
          ) : (
            filtered.map((log) => (
              <article key={log.id} className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">{formatDateIN(log.date)}</span>
                      <span>·</span>
                      <span className="font-semibold text-amber-700">{log.phase}</span>
                      <span>·</span>
                      <span>Supervisor: {log.supervisor}</span>
                      {log.weather && (
                        <>
                          <span>·</span>
                          <span>{log.weather}</span>
                        </>
                      )}
                    </div>
                    <div className="mt-2 flex items-center gap-4 text-xs">
                      <span className="font-mono tabular-nums text-slate-700">
                        Workers Present: <strong>{log.workersPresent}</strong>
                      </span>
                      <span className="font-mono tabular-nums text-slate-700">
                        Overall Progress: <strong>{log.progressPercent}%</strong>
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button type="button" onClick={() => openEdit(log)} className={btnSecondary}>
                      <Edit2 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDocRecord('dailyLogs', log.id)}
                      className={btnDanger}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-4 text-sm">
                  <div>
                    <div className="text-xs font-semibold text-slate-500 mb-1">Work Completed Today</div>
                    <p className="text-slate-800 leading-relaxed">{log.workCompleted}</p>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-500 mb-1">Work Planned for Tomorrow</div>
                    <p className="text-slate-700 leading-relaxed">{log.workPlanned || '—'}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-4 pt-4 border-t border-slate-100 text-xs">
                  <div>
                    <span className="font-semibold text-slate-600">Materials Used: </span>
                    <span className="text-slate-700">{log.materialsUsed || 'None listed'}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-600">Issues / Delays: </span>
                    <span className={log.issues && log.issues !== 'None' ? 'text-amber-800 font-medium' : 'text-slate-600'}>
                      {log.issues || 'None reported'}
                    </span>
                  </div>
                </div>

                {log.photos && log.photos.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-slate-100">
                    <div className="text-xs font-semibold text-slate-600 mb-2.5 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5" />
                      Site Photographs ({log.photos.length})
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {log.photos.filter((photo) => isSafeAssetUrl(photo.url)).map((photo, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setLightbox({ url: photo.url, caption: photo.caption, date: log.date })}
                          className="group relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100 text-left"
                        >
                          <img
                            src={photo.url}
                            alt={photo.caption || 'Site progress photo'}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-2">
                            <div className="text-[11px] text-white truncate">{photo.caption || log.phase}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      )}

      {/* Photo Gallery View */}
      {viewMode === 'gallery' && (
        <div>
          {allPhotos.length === 0 ? (
            <EmptyState
              title="No site photographs uploaded"
              description="Attach progress photographs to any daily site log to build a visual construction archive."
              actionLabel="Add Daily Report"
              onAction={openCreate}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {allPhotos.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setLightbox({ url: p.url, caption: p.caption, date: p.date })}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden text-left hover:border-slate-300 transition-colors"
                >
                  <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                    <img
                      src={p.url}
                      alt={p.caption}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-3.5">
                    <div className="text-xs font-semibold text-slate-900 truncate">{p.caption}</div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {formatDateIN(p.date)} · {p.phase}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Weekly Progress Overview */}
      {viewMode === 'weekly' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Week Starting</th>
                  <th className="py-3 px-4">Phases Active</th>
                  <th className="py-3 px-4 text-right">Reports Logged</th>
                  <th className="py-3 px-4 text-right">Avg Workers / Day</th>
                  <th className="py-3 px-4 text-right">Peak Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {weeklySummary.map((w) => (
                  <tr key={w.weekStart} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono tabular-nums font-medium text-slate-900">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {formatDateIN(w.weekStart)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{w.phases}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{w.logs}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{w.avgWorkers}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-amber-700">
                      {w.maxProgress}%
                    </td>
                  </tr>
                ))}
                {weeklySummary.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No weekly summary available yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Daily Site Report' : 'Log Daily Site Progress'}
        subtitle="Record executed site work, manpower, materials used, and photos"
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
              <label className={labelClass}>Project Phase *</label>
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
            <div>
              <label className={labelClass}>Overall Progress (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                required
                value={form.progressPercent}
                onChange={(e) => setForm({ ...form, progressPercent: Number(e.target.value) })}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Site Supervisor *</label>
              <input
                type="text"
                required
                value={form.supervisor}
                onChange={(e) => setForm({ ...form, supervisor: e.target.value })}
                placeholder="e.g. Mahesh K."
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Workers Present *</label>
              <input
                type="number"
                min={0}
                required
                value={form.workersPresent}
                onChange={(e) => setForm({ ...form, workersPresent: Number(e.target.value) })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Weather</label>
              <input
                type="text"
                value={form.weather}
                onChange={(e) => setForm({ ...form, weather: e.target.value })}
                placeholder="e.g. Clear / 30°C"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Work Completed Today *</label>
            <textarea
              required
              rows={3}
              value={form.workCompleted}
              onChange={(e) => setForm({ ...form, workCompleted: e.target.value })}
              placeholder="Detail structural, masonry, MEP, or finishing work completed today…"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Work Planned for Tomorrow</label>
            <textarea
              rows={2}
              value={form.workPlanned}
              onChange={(e) => setForm({ ...form, workPlanned: e.target.value })}
              placeholder="Next shift plan and scheduled deliveries…"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Materials Used</label>
              <input
                type="text"
                value={form.materialsUsed}
                onChange={(e) => setForm({ ...form, materialsUsed: e.target.value })}
                placeholder="e.g. 45 bags cement, 1.2T steel"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Issues / Delays</label>
              <input
                type="text"
                value={form.issues}
                onChange={(e) => setForm({ ...form, issues: e.target.value })}
                placeholder="Any blockers, rain delays, shortages"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Site Photographs (up to 6)</label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg">
                <Upload className="w-3.5 h-3.5" />
                Attach Site Photos
                <input
                  type="file"
                  accept={SAFE_IMAGE_ACCEPT}
                  multiple
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              <span className="text-xs text-slate-500">{form.photos.length} / 6 attached</span>
            </div>
            {uploadError && (
              <p role="alert" className="mt-1.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                {uploadError}
              </p>
            )}
            {form.photos.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {form.photos.map((p, idx) => (
                  <div key={idx} className="relative rounded-lg overflow-hidden border border-slate-200 aspect-[4/3]">
                    <img src={p.url} alt={p.caption} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          photos: prev.photos.filter((_, i) => i !== idx),
                        }))
                      }
                      className="absolute top-1 right-1 bg-slate-900/80 text-white text-[10px] px-1.5 py-0.5 rounded"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className={labelClass}>Additional Notes</label>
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
              {saving ? 'Saving…' : editing ? 'Update Report' : 'Save Daily Report'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Lightbox Modal */}
      <Modal
        open={Boolean(lightbox)}
        onClose={() => setLightbox(null)}
        title={lightbox?.caption || 'Site Photograph'}
        subtitle={lightbox ? `Captured ${formatDateIN(lightbox.date)}` : undefined}
        size="xl"
      >
        {lightbox && (
          <img
            src={lightbox.url}
            alt={lightbox.caption}
            referrerPolicy="no-referrer"
            className="w-full max-h-[70vh] object-contain rounded-lg bg-slate-950"
          />
        )}
      </Modal>
    </div>
  );
}

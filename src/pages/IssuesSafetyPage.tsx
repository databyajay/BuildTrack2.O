import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import {
  ISSUE_CATEGORIES,
  type PhotoAttachment,
  type PriorityLevel,
  type SiteIssueRecord,
} from '../types/buildtrack';
import {
  fileToSafeDataUrl,
  formatDateIN,
  isSafeAssetUrl,
  SAFE_IMAGE_ACCEPT,
  todayISO,
  validateUploadFile,
} from '../utils/format';
import { btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal, StatusText } from '../components/ui/Modal';

export function IssuesSafetyPage() {
  const { issues, tasks, createDocRecord, updateDocRecord, deleteDocRecord } = useBuildTrack();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SiteIssueRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    dateReported: todayISO(),
    priority: 'High' as PriorityLevel,
    category: 'Safety Incident',
    assignedTo: '',
    status: 'Open' as SiteIssueRecord['status'],
    resolution: '',
    resolutionDate: '',
    relatedTaskName: '',
    photos: [] as PhotoAttachment[],
  });

  const filtered = useMemo(() => {
    return issues.filter((i) => {
      if (categoryFilter !== 'All' && i.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && i.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          i.title.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.assignedTo.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [issues, categoryFilter, statusFilter, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      dateReported: todayISO(),
      priority: 'High',
      category: 'Safety Incident',
      assignedTo: '',
      status: 'Open',
      resolution: '',
      resolutionDate: '',
      relatedTaskName: '',
      photos: [],
    });
    setModalOpen(true);
  };

  const openEdit = (item: SiteIssueRecord) => {
    setEditing(item);
    setForm({
      title: item.title,
      description: item.description,
      dateReported: item.dateReported,
      priority: item.priority,
      category: item.category,
      assignedTo: item.assignedTo,
      status: item.status,
      resolution: item.resolution || '',
      resolutionDate: item.resolutionDate || '',
      relatedTaskName: item.relatedTaskName || '',
      photos: item.photos || [],
    });
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const files = Array.from(e.target.files || []).slice(0, Math.max(0, 4 - form.photos.length));
    const added: PhotoAttachment[] = [];
    const errors: string[] = [];
    for (const file of files) {
      const validation = validateUploadFile(file, { allowPdf: false });
      if (!validation.ok) {
        errors.push(validation.error);
        continue;
      }
      try {
        const url = await fileToSafeDataUrl(file, 90000);
        if (url) {
          added.push({ url, caption: file.name.slice(0, 300) });
        } else {
          errors.push(`Could not compress "${file.name}" within size limits.`);
        }
      } catch {
        errors.push(`Failed to read image "${file.name}".`);
      }
    }
    if (errors.length > 0) setUploadError(errors[0]);
    setForm((prev) => ({ ...prev, photos: [...prev.photos, ...added].slice(0, 4) }));
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim() || !form.assignedTo.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim().slice(0, 180),
        description: form.description.trim().slice(0, 2000),
        dateReported: form.dateReported,
        priority: form.priority,
        category: form.category,
        assignedTo: form.assignedTo.trim().slice(0, 120),
        status: form.status,
        resolution: form.resolution.trim().slice(0, 1500),
        resolutionDate:
          (form.status === 'Resolved' || form.status === 'Closed') && !form.resolutionDate
            ? todayISO()
            : form.resolutionDate,
        relatedTaskName: form.relatedTaskName.trim().slice(0, 180),
        photos: form.photos.slice(0, 4),
      };
      if (editing) {
        const { dateReported: _omitDateReported, ...updatePayload } = payload;
        void _omitDateReported;
        await updateDocRecord('issues', editing.id, updatePayload);
      } else {
        await createDocRecord('issues', 'iss', payload);
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openCount = issues.filter((i) => i.status === 'Open' || i.status === 'In Progress').length;
  const criticalCount = issues.filter((i) => i.priority === 'Critical' && i.status !== 'Resolved' && i.status !== 'Closed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Issues & Safety</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Log safety incidents, quality defects, material rejections, and site delays through resolution
          </p>
        </div>
        <button type="button" onClick={openCreate} className={btnPrimary}>
          <Plus className="w-4 h-4" />
          Report Issue / Incident
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Open Issues</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">{openCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Critical / Urgent Safety</div>
          <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${criticalCount > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
            {criticalCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Resolved & Closed</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {issues.filter((i) => i.status === 'Resolved' || i.status === 'Closed').length}
          </div>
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
            placeholder="Search issue title, description, assignee…"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Categories</option>
          {ISSUE_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Statuses</option>
          <option value="Open">Open</option>
          <option value="In Progress">In Progress</option>
          <option value="Resolved">Resolved</option>
          <option value="Closed">Closed</option>
        </select>
      </div>

      {/* Issue Cards */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No site issues or safety incidents"
          description="Log safety observations, quality non-conformances, material issues, or schedule delays."
          actionLabel="Report Issue / Incident"
          onAction={openCreate}
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => (
            <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <StatusText status={item.priority} />
                    <span>·</span>
                    <span className="font-medium text-slate-700">{item.category}</span>
                    <span>·</span>
                    <StatusText status={item.status} />
                    <span>·</span>
                    <span className="font-mono">Reported {formatDateIN(item.dateReported)}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-1.5">{item.title}</h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.description}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => openEdit(item)} className={btnSecondary}>
                    <Edit2 className="w-3.5 h-3.5" />
                    Update
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteDocRecord('issues', item.id)}
                    className="p-2 text-slate-400 hover:text-red-700 rounded-lg border border-slate-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500">Assigned To: </span>
                  <span className="font-medium text-slate-900">{item.assignedTo}</span>
                </div>
                <div>
                  <span className="text-slate-500">Related Task: </span>
                  <span className="text-slate-700">{item.relatedTaskName || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Resolution Date: </span>
                  <span className="font-mono text-slate-700">{formatDateIN(item.resolutionDate)}</span>
                </div>
              </div>

              {item.resolution && (
                <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  <strong>Resolution / Action Taken:</strong> {item.resolution}
                </div>
              )}

              {item.photos && item.photos.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {item.photos.filter((p) => isSafeAssetUrl(p.url)).map((p, idx) => (
                    <img
                      key={idx}
                      src={p.url}
                      alt={p.caption}
                      referrerPolicy="no-referrer"
                      className="w-28 h-20 object-cover rounded-lg border border-slate-200"
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Update Issue / Safety Incident' : 'Report Site Issue / Safety Incident'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelClass}>Issue Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputClass}
              >
                {ISSUE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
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
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Status *</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as SiteIssueRecord['status'] })}
                className={inputClass}
              >
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Date Reported *</label>
              <input
                type="date"
                required
                value={form.dateReported}
                onChange={(e) => setForm({ ...form, dateReported: e.target.value })}
                className={inputClass}
              />
            </div>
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
              <label className={labelClass}>Related Task</label>
              <select
                value={form.relatedTaskName}
                onChange={(e) => setForm({ ...form, relatedTaskName: e.target.value })}
                className={inputClass}
              >
                <option value="">— None —</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.name}>{t.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={labelClass}>Description *</label>
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Resolution / Corrective Action</label>
              <textarea
                rows={2}
                value={form.resolution}
                onChange={(e) => setForm({ ...form, resolution: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Resolution Date</label>
              <input
                type="date"
                value={form.resolutionDate}
                onChange={(e) => setForm({ ...form, resolutionDate: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Site Photos (up to 4)</label>
            <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg">
              <Upload className="w-3.5 h-3.5" />
              Attach Photo Evidence
              <input type="file" accept={SAFE_IMAGE_ACCEPT} multiple onChange={handlePhotoUpload} className="hidden" />
            </label>
            <span className="ml-3 text-xs text-slate-500">{form.photos.length} / 4 attached</span>
            {uploadError && (
              <p role="alert" className="mt-1.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                {uploadError}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? 'Saving…' : editing ? 'Save Updates' : 'Log Issue'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

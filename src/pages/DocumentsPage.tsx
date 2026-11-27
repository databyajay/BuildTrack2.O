import React, { useMemo, useState } from 'react';
import { AlertCircle, Download, Eye, FileText, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import { DOCUMENT_CATEGORIES, type ProjectDocumentRecord } from '../types/buildtrack';
import {
  fileToSafeDataUrl,
  formatDateIN,
  formatFileSize,
  isSafeAssetUrl,
  SAFE_DOCUMENT_ACCEPT,
  todayISO,
  validateUploadFile,
} from '../utils/format';
import { btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal } from '../components/ui/Modal';

export function DocumentsPage() {
  const { documents, createDocRecord, deleteDocRecord } = useBuildTrack();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<ProjectDocumentRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    category: 'Bills',
    fileName: '',
    fileType: '',
    fileSize: 0,
    fileUrl: '',
    documentDate: todayISO(),
    relatedType: 'Project',
    relatedName: '',
    notes: '',
  });

  const filtered = useMemo(() => {
    return documents.filter((d) => {
      if (categoryFilter !== 'All' && d.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          d.title.toLowerCase().includes(q) ||
          d.fileName.toLowerCase().includes(q) ||
          d.category.toLowerCase().includes(q) ||
          (d.relatedName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [documents, categoryFilter, search]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const validation = validateUploadFile(file, { allowPdf: true, maxPdfBytes: Math.floor(220000 * 0.75) });
    if (!validation.ok) {
      setUploadError(validation.error);
      setForm((prev) => ({
        ...prev,
        fileName: '',
        fileType: '',
        fileSize: 0,
        fileUrl: '',
      }));
      e.target.value = '';
      return;
    }

    try {
      const dataUrl = await fileToSafeDataUrl(file, 220000);
      if (!dataUrl || !isSafeAssetUrl(dataUrl)) {
        setUploadError(
          `Could not securely process "${file.name}". Please ensure it is a valid PDF (max 160 KB) or JPG/PNG/WebP image.`
        );
        setForm((prev) => ({
          ...prev,
          fileName: '',
          fileType: '',
          fileSize: 0,
          fileUrl: '',
        }));
        e.target.value = '';
        return;
      }

      setForm((prev) => ({
        ...prev,
        title: prev.title || file.name.replace(/\.[^.]+$/, ''),
        fileName: file.name.slice(0, 240),
        fileType: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
        fileSize: file.size,
        fileUrl: dataUrl,
      }));
    } catch {
      setUploadError(`Failed to read "${file.name}". The file may be corrupted or unsupported.`);
    }
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.fileName.trim()) return;
    setSaving(true);
    try {
      await createDocRecord('documents', 'doc', {
        title: form.title.trim().slice(0, 180),
        category: form.category,
        fileName: form.fileName.trim().slice(0, 240),
        fileType: form.fileType.slice(0, 100),
        fileSize: form.fileSize,
        fileUrl: form.fileUrl.slice(0, 250000),
        documentDate: form.documentDate,
        relatedType: form.relatedType,
        relatedName: form.relatedName.trim().slice(0, 160),
        notes: form.notes.trim().slice(0, 1000),
      });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = (d: ProjectDocumentRecord) => {
    if (!isSafeAssetUrl(d.fileUrl)) return;
    const link = document.createElement('a');
    link.href = d.fileUrl!;
    link.download = d.fileName.replace(/[\\/]/g, '_');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Document Vault</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Private partner vault for bills, invoices, customer agreements, architectural drawings, and municipal permits
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setUploadError(null);
            setForm({
              title: '',
              category: 'Bills',
              fileName: '',
              fileType: '',
              fileSize: 0,
              fileUrl: '',
              documentDate: todayISO(),
              relatedType: 'Project',
              relatedName: '',
              notes: '',
            });
            setModalOpen(true);
          }}
          className={btnPrimary}
        >
          <Plus className="w-4 h-4" />
          Upload Document
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search documents, drawings, customers, vendors…"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="All">All Categories</option>
          {DOCUMENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* Document Grid / List */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No documents found"
          description="Upload structural drawings, sanction permits, material invoices, contracts, and customer agreements."
          actionLabel="Upload Document"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Document Title & File</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Related Record</th>
                  <th className="py-3 px-4 text-right">Size</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-amber-600 shrink-0" />
                        <div>
                          <div className="font-semibold text-slate-900">{d.title}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{d.fileName}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{d.category}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateIN(d.documentDate)}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {d.relatedType ? `${d.relatedType}: ` : ''}
                      {d.relatedName || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatFileSize(d.fileSize)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(d)}
                          title="Preview"
                          className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {isSafeAssetUrl(d.fileUrl) && (
                          <button
                            type="button"
                            onClick={() => handleDownload(d)}
                            title="Download"
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteDocRecord('documents', d.id)}
                          title="Delete"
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

      {/* Upload Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Upload Project Document" size="md">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelClass}>Select File *</label>
            <label className="cursor-pointer flex items-center justify-center gap-2 px-4 py-5 border border-dashed border-slate-300 hover:border-amber-600 rounded-lg bg-slate-50 text-xs text-slate-600">
              <Upload className="w-4 h-4 text-amber-600" />
              <span>{form.fileName || 'Choose PDF, JPG, PNG, or WebP document'}</span>
              <input type="file" accept={SAFE_DOCUMENT_ACCEPT} onChange={handleFileChange} className="hidden" />
            </label>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Accepted formats: PDF (up to 160 KB), JPG, PNG, WebP. Scripts, HTML, and SVG files are blocked.
            </p>
            {uploadError && (
              <div
                role="alert"
                className="mt-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}
          </div>
          <div>
            <label className={labelClass}>Document Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputClass}
              >
                {DOCUMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Document Date *</label>
              <input
                type="date"
                required
                value={form.documentDate}
                onChange={(e) => setForm({ ...form, documentDate: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Related Entity Type</label>
              <select
                value={form.relatedType}
                onChange={(e) => setForm({ ...form, relatedType: e.target.value })}
                className={inputClass}
              >
                <option value="Project">Project</option>
                <option value="Customer">Customer</option>
                <option value="Vendor">Vendor</option>
                <option value="Expense">Expense / Bill</option>
                <option value="Task">Task</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Related Name / Reference</label>
              <input
                type="text"
                value={form.relatedName}
                onChange={(e) => setForm({ ...form, relatedName: e.target.value })}
                placeholder="e.g. Flat 101 or EXP-0004"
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
            <button type="submit" disabled={saving || !form.fileName} className={btnPrimary}>
              {saving ? 'Uploading…' : 'Save to Vault'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title || 'Document Preview'}
        subtitle={previewDoc ? `${previewDoc.category} · ${previewDoc.fileName} · ${formatDateIN(previewDoc.documentDate)}` : undefined}
        size="xl"
      >
        {previewDoc && (
          <div className="space-y-4">
            {isSafeAssetUrl(previewDoc.fileUrl) &&
            (previewDoc.fileType?.startsWith('image/') || previewDoc.fileUrl!.endsWith('.jpg')) &&
            !previewDoc.fileType?.includes('svg') ? (
              <img
                src={previewDoc.fileUrl}
                alt={previewDoc.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-[60vh] object-contain rounded-lg bg-slate-950"
              />
            ) : (
              <div className="p-8 bg-slate-50 border border-slate-200 rounded-lg text-center text-xs text-slate-600">
                <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <div className="font-semibold text-slate-900">{previewDoc.fileName}</div>
                <p className="mt-1">
                  {isSafeAssetUrl(previewDoc.fileUrl)
                    ? 'Preview unavailable inline for this file format. Click Download below to open.'
                    : 'Document metadata record archived in vault.'}
                </p>
              </div>
            )}
            {previewDoc.notes && (
              <div className="text-xs text-slate-600">
                <strong>Notes:</strong> {previewDoc.notes}
              </div>
            )}
            <div className="flex justify-end gap-2">
              {isSafeAssetUrl(previewDoc.fileUrl) && (
                <button type="button" onClick={() => handleDownload(previewDoc)} className={btnPrimary}>
                  <Download className="w-3.5 h-3.5" />
                  Download File
                </button>
              )}
              <button type="button" onClick={() => setPreviewDoc(null)} className={btnSecondary}>
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

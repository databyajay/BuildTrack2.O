import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  History,
  Lock,
  Save,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import { AUTHORIZED_PARTNER_EMAILS, MAIN_PROJECT_ID } from '../types/buildtrack';
import { exportToCSV, formatDateIN } from '../utils/format';
import {
  btnDanger,
  btnPrimary,
  btnSecondary,
  inputClass,
  labelClass,
  StatusText,
} from '../components/ui/Modal';

export function SettingsPage() {
  const {
    project,
    metrics,
    auditLogs,
    seeding,
    updateDocRecord,
    clearAllDemoData,
  } = useBuildTrack();

  const [form, setForm] = useState({
    name: '',
    address: '',
    details: '',
    startDate: '',
    targetCompletionDate: '',
    totalBudget: 0,
    currency: 'INR',
    partner1Name: '',
    partner1Email: AUTHORIZED_PARTNER_EMAILS[0] as string,
    partner1Phone: '',
    partner2Name: '',
    partner2Email: AUTHORIZED_PARTNER_EMAILS[1] as string,
    partner2Phone: '',
    nextReceiptNumber: 1,
    nextTransactionNumber: 1,
  });

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [auditSearch, setAuditSearch] = useState('');

  useEffect(() => {
    if (!project) return;
    setForm({
      name: project.name || '',
      address: project.address || '',
      details: project.details || '',
      startDate: project.startDate || '',
      targetCompletionDate: project.targetCompletionDate || '',
      totalBudget: project.totalBudget ?? 0,
      currency: project.currency || 'INR',
      partner1Name: project.partner1Name || 'Partner 1',
      partner1Email: project.partner1Email || AUTHORIZED_PARTNER_EMAILS[0],
      partner1Phone: project.partner1Phone || '',
      partner2Name: project.partner2Name || 'Partner 2',
      partner2Email: project.partner2Email || AUTHORIZED_PARTNER_EMAILS[1],
      partner2Phone: project.partner2Phone || '',
      nextReceiptNumber: project.nextReceiptNumber ?? 1,
      nextTransactionNumber: project.nextTransactionNumber ?? 1,
    });
  }, [project]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await updateDocRecord(
        'projects',
        MAIN_PROJECT_ID,
        {
          name: form.name.trim() || 'BuildTrack Project',
          address: form.address.trim(),
          details: form.details.trim(),
          startDate: form.startDate,
          targetCompletionDate: form.targetCompletionDate,
          totalBudget: Math.max(0, Number(form.totalBudget) || 0),
          currency: form.currency || 'INR',
          partner1Name: form.partner1Name.trim() || 'Partner 1',
          partner1Email: form.partner1Email.trim() || AUTHORIZED_PARTNER_EMAILS[0],
          partner1Phone: form.partner1Phone.trim(),
          partner2Name: form.partner2Name.trim() || 'Partner 2',
          partner2Email: form.partner2Email.trim() || AUTHORIZED_PARTNER_EMAILS[1],
          partner2Phone: form.partner2Phone.trim(),
          nextReceiptNumber: Math.max(1, Math.floor(Number(form.nextReceiptNumber) || 1)),
          nextTransactionNumber: Math.max(1, Math.floor(Number(form.nextTransactionNumber) || 1)),
        },
        {
          audit: {
            entityType: 'ProjectSettings',
            action: 'Update',
            summary: `Updated project settings (${form.name.trim()})`,
            beforeSummary: `Budget ₹${project.totalBudget}`,
            afterSummary: `Budget ₹${Number(form.totalBudget) || 0}`,
          },
        }
      );
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } finally {
      setSaving(false);
    }
  };

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (a) =>
        a.summary.toLowerCase().includes(q) ||
        a.entityType.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        a.actorEmail.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const formatTimestamp = (ts: unknown): string => {
    if (!ts || typeof ts !== 'object') return 'Just now';
    const maybe = ts as { seconds?: number };
    if (typeof maybe.seconds !== 'number') return 'Just now';
    const d = new Date(maybe.seconds * 1000);
    return `${formatDateIN(d.toISOString().slice(0, 10))} ${d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Project Settings & Controls</h1>
          <p className="text-xs text-slate-500 mt-1">
            Configure project profile, partner details, document numbering, sample demo data, and review the financial audit trail.
          </p>
        </div>
        {savedNotice && (
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            <CheckCircle2 className="w-4 h-4" />
            Settings saved to database
          </div>
        )}
      </div>

      {/* Project & Partner Configuration Form */}
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Project Identity & Schedule</h2>
          <p className="text-xs text-slate-500 mt-0.5">Shown across headers, official customer receipts, and printable reports.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Project Name *</label>
            <input
              type="text"
              required
              maxLength={160}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClass}
              placeholder="e.g. Skyline Residency Tower A"
            />
          </div>
          <div>
            <label className={labelClass}>Total Project Budget (INR ₹) *</label>
            <input
              type="number"
              required
              min={0}
              step="1000"
              value={form.totalBudget}
              onChange={(e) => setForm({ ...form, totalBudget: Number(e.target.value) })}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Site Address</label>
            <input
              type="text"
              maxLength={400}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className={inputClass}
              placeholder="Full site address shown on customer receipts"
            />
          </div>
          <div className="md:col-span-2">
            <label className={labelClass}>Project Details / Scope Notes</label>
            <textarea
              rows={2}
              maxLength={1500}
              value={form.details}
              onChange={(e) => setForm({ ...form, details: e.target.value })}
              className={inputClass}
              placeholder="Floors, total units, RERA registration, structural specs..."
            />
          </div>
          <div>
            <label className={labelClass}>Start Date</label>
            <input
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Target Completion Date</label>
            <input
              type="date"
              value={form.targetCompletionDate}
              onChange={(e) => setForm({ ...form, targetCompletionDate: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        {/* Partner Details */}
        <div className="pt-5 border-t border-slate-200 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Joint Managing Partners</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Display names and contact details for Partner 1 and Partner 2 across ledgers and receipts.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-semibold text-slate-900">Partner 1</div>
              <div>
                <label className={labelClass}>Full Name *</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.partner1Name}
                  onChange={(e) => setForm({ ...form, partner1Name: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Authorized Email</label>
                <input
                  type="email"
                  value={form.partner1Email}
                  onChange={(e) => setForm({ ...form, partner1Email: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Phone</label>
                <input
                  type="text"
                  maxLength={30}
                  value={form.partner1Phone}
                  onChange={(e) => setForm({ ...form, partner1Phone: e.target.value })}
                  className={inputClass}
                  placeholder="+91 98XXXXXXXX"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-semibold text-slate-900">Partner 2</div>
              <div>
                <label className={labelClass}>Full Name *</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.partner2Name}
                  onChange={(e) => setForm({ ...form, partner2Name: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Authorized Email</label>
                <input
                  type="email"
                  value={form.partner2Email}
                  onChange={(e) => setForm({ ...form, partner2Email: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Phone</label>
                <input
                  type="text"
                  maxLength={30}
                  value={form.partner2Phone}
                  onChange={(e) => setForm({ ...form, partner2Phone: e.target.value })}
                  className={inputClass}
                  placeholder="+91 98XXXXXXXX"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Auto-Numbering & Currency */}
        <div className="pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Currency</label>
            <input
              type="text"
              readOnly
              value={form.currency}
              className={`${inputClass} bg-slate-50 text-slate-600`}
            />
          </div>
          <div>
            <label className={labelClass}>Next Customer Receipt #</label>
            <input
              type="number"
              min={1}
              value={form.nextReceiptNumber}
              onChange={(e) => setForm({ ...form, nextReceiptNumber: Number(e.target.value) })}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass}>Next Expense Transaction #</label>
            <input
              type="number"
              min={1}
              value={form.nextTransactionNumber}
              onChange={(e) => setForm({ ...form, nextTransactionNumber: Number(e.target.value) })}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={saving} className={btnPrimary}>
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving Settings…' : 'Save Project Settings'}
          </button>
        </div>
      </form>

      {/* Two-Column Controls: Demo Data Manager + Strict Security Access */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Demo Data Manager */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Database className="w-4 h-4 text-amber-600" />
                Workspace Data Status
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                <strong>Demo data seeding is permanently disabled.</strong> Future workspaces start completely empty.
                Any existing fictional records marked <span className="font-mono font-semibold">(DEMO)</span> can be
                removed here when you are ready without affecting real records.
              </p>
            </div>
            <StatusText
              status={metrics.hasDemoData ? 'Demo Active' : 'Clean Live Workspace'}
              tone={metrics.hasDemoData ? 'warning' : 'success'}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {metrics.hasDemoData ? (
              !confirmClearDemo ? (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => setConfirmClearDemo(true)}
                  className={btnDanger}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove All Demo Data
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs">
                  <span className="text-red-800 font-medium">Remove all (DEMO) records now?</span>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={async () => {
                      await clearAllDemoData();
                      setConfirmClearDemo(false);
                    }}
                    className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold hover:bg-red-700"
                  >
                    {seeding ? 'Clearing…' : 'Confirm Clear'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearDemo(false)}
                    className="px-2 py-1 text-slate-600 hover:text-slate-900"
                  >
                    Cancel
                  </button>
                </div>
              )
            ) : (
              <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Clean live workspace — automatic and manual demo seeding disabled.
              </div>
            )}
          </div>
        </div>

        {/* Strict Partner Access Control */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                Strict Partner Access Control
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Protected by both Google Authentication and server-side Firestore security rules. Public access and
                external accounts are strictly blocked.
              </p>
            </div>
            <Lock className="w-4 h-4 text-slate-400 shrink-0" />
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {AUTHORIZED_PARTNER_EMAILS.map((email, idx) => (
              <div key={email} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">
                    {idx === 0 ? form.partner1Name || 'Partner 1' : form.partner2Name || 'Partner 2'}
                  </div>
                  <div className="font-mono text-slate-500 mt-0.5">{email}</div>
                </div>
                <StatusText status="Full Equal Access" tone="success" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Master Financial Audit Trail */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-slate-600" />
              Immutable Financial Audit Trail ({auditLogs.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Append-only log of creations, edits, voids, and adjustments. Audit entries cannot be edited or deleted.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search audit log…"
                className={`${inputClass} !pl-8 !py-1.5 !text-xs w-52`}
              />
            </div>
            <button
              type="button"
              onClick={() =>
                exportToCSV(
                  `BuildTrack_Audit_Trail_${new Date().toISOString().slice(0, 10)}`,
                  ['Timestamp', 'Entity', 'Action', 'Summary', 'Before', 'After', 'Actor Email'],
                  filteredAuditLogs.map((a) => [
                    formatTimestamp(a.createdAt),
                    a.entityType,
                    a.action,
                    a.summary,
                    a.beforeSummary || '',
                    a.afterSummary || '',
                    a.actorEmail,
                  ])
                )
              }
              className={btnSecondary}
            >
              <Download className="w-3.5 h-3.5" />
              Export Log
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Module</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Change Summary</th>
                <th className="px-4 py-3">Performed By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAuditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No audit records match your search.
                  </td>
                </tr>
              ) : (
                filteredAuditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatTimestamp(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">{log.entityType}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <StatusText
                        status={log.action}
                        tone={
                          log.action === 'Void'
                            ? 'danger'
                            : log.action === 'Create'
                              ? 'success'
                              : log.action === 'DeleteDemo'
                                ? 'warning'
                                : 'info'
                        }
                      />
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      <div>{log.summary}</div>
                      {(log.beforeSummary || log.afterSummary) && (
                        <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          {log.beforeSummary ? `Before: ${log.beforeSummary}` : ''}
                          {log.beforeSummary && log.afterSummary ? ' → ' : ''}
                          {log.afterSummary ? `After: ${log.afterSummary}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{log.actorEmail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

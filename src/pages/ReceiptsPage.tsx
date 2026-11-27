import React, { useMemo, useState } from 'react';
import { Ban, Building2, Eye, Plus, Printer, Search } from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import {
  MAIN_PROJECT_ID,
  PAYMENT_METHODS,
  type PartnerKey,
  type ReceiptRecord,
} from '../types/buildtrack';
import { formatDateIN, formatINR, numberToIndianWords, todayISO } from '../utils/format';
import { btnDanger, btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal, StatusText } from '../components/ui/Modal';

export function ReceiptsPage() {
  const { project, customers, receipts, accounts, createDocRecord, updateDocRecord } = useBuildTrack();

  const [search, setSearch] = useState('');
  const [customerFilter, setCustomerFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState<ReceiptRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    receiptDate: todayISO(),
    customerId: customers[0]?.id || '',
    amountReceived: '',
    paymentMethod: 'Bank Transfer',
    referenceNumber: '',
    receivedBy: 'Partner 1' as PartnerKey,
    accountId: accounts[0]?.id || '',
    paymentPurpose: '',
    notes: '',
  });

  const p1Name = project?.partner1Name || 'Partner 1';
  const p2Name = project?.partner2Name || 'Partner 2';

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === form.customerId) || null,
    [customers, form.customerId]
  );

  const selectedCustomerBalance = useMemo(() => {
    if (!selectedCustomer) return { paid: 0, outstanding: 0 };
    const paid = receipts
      .filter((r) => r.status !== 'Voided' && r.customerId === selectedCustomer.id)
      .reduce((s, r) => s + r.amountReceived, 0);
    return {
      paid,
      outstanding: Math.max(0, selectedCustomer.agreementValue - paid),
    };
  }, [selectedCustomer, receipts]);

  const parsedAmount = Math.max(0, Number(form.amountReceived) || 0);
  const previewRemaining = Math.max(0, selectedCustomerBalance.outstanding - parsedAmount);
  const amountWords = numberToIndianWords(parsedAmount);

  const filtered = useMemo(() => {
    return receipts.filter((r) => {
      if (customerFilter !== 'All' && r.customerId !== customerFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          r.receiptNumber.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.unitNumber.toLowerCase().includes(q) ||
          (r.referenceNumber || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [receipts, customerFilter, search]);

  const totalCollected = useMemo(
    () => filtered.filter((r) => r.status !== 'Voided').reduce((s, r) => s + r.amountReceived, 0),
    [filtered]
  );

  const openCreate = () => {
    setForm({
      receiptDate: todayISO(),
      customerId: customers[0]?.id || '',
      amountReceived: '',
      paymentMethod: 'Bank Transfer',
      referenceNumber: '',
      receivedBy: 'Partner 1',
      accountId: accounts[0]?.id || '',
      paymentPurpose: 'Construction Milestone Payment',
      notes: '',
    });
    setModalOpen(true);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || parsedAmount <= 0 || !form.paymentPurpose.trim()) return;
    setSaving(true);
    try {
      const nextNum = project?.nextReceiptNumber ?? receipts.length + 1;
      const receiptNumber = `BT-RCP-${String(nextNum).padStart(4, '0')}`;
      const selectedAcc = accounts.find((a) => a.id === form.accountId);

      const newRecord = {
        receiptNumber,
        receiptDate: form.receiptDate,
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.fullName,
        unitNumber: selectedCustomer.unitNumber,
        amountReceived: parsedAmount,
        amountInWords: amountWords.slice(0, 400),
        paymentMethod: form.paymentMethod,
        referenceNumber: form.referenceNumber.trim().slice(0, 120),
        receivedBy: form.receivedBy,
        accountId: form.accountId,
        accountName: selectedAcc?.name || '',
        paymentPurpose: form.paymentPurpose.trim().slice(0, 240),
        agreementValueSnapshot: selectedCustomer.agreementValue,
        previousOutstanding: selectedCustomerBalance.outstanding,
        remainingOutstanding: previewRemaining,
        notes: form.notes.trim().slice(0, 1000),
        status: 'Issued' as const,
      };

      const receiptId = await createDocRecord('receipts', 'rcp', newRecord, {
        audit: {
          entityType: 'Receipt',
          summary: `Issued customer cash receipt ${receiptNumber} for ${formatINR(parsedAmount)} (${selectedCustomer.unitNumber})`,
          afterSummary: `${receiptNumber} · ${selectedCustomer.fullName} · ${formatINR(parsedAmount)}`,
        },
      });

      await updateDocRecord('projects', MAIN_PROJECT_ID, {
        nextReceiptNumber: nextNum + 1,
      });

      // Customer payments are ALWAYS recorded as Project Inflows (NEVER expenses!)
      if (form.accountId) {
        await createDocRecord('accountTransactions', 'atx', {
          date: form.receiptDate,
          txType: 'Customer Payment',
          direction: 'Inflow',
          amount: parsedAmount,
          accountId: form.accountId,
          accountName: selectedAcc?.name || 'Project Account',
          referenceId: receiptId,
          description: `Receipt ${receiptNumber} — ${selectedCustomer.unitNumber} ${selectedCustomer.fullName}`,
          reconciled: false,
          notes: form.referenceNumber ? `Ref: ${form.referenceNumber}` : '',
        });
      }

      setModalOpen(false);
      setPreviewReceipt({ id: receiptId, projectId: MAIN_PROJECT_ID, createdBy: '', ...newRecord });
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (r: ReceiptRecord) => {
    if (r.status === 'Voided') return;
    await updateDocRecord(
      'receipts',
      r.id,
      {
        status: 'Voided',
        notes: `${r.notes ? `${r.notes} | ` : ''}Voided on ${formatDateIN(todayISO())}`.slice(0, 1000),
      },
      {
        audit: {
          entityType: 'Receipt',
          action: 'Void',
          summary: `Voided customer receipt ${r.receiptNumber} (${formatINR(r.amountReceived)})`,
        },
      }
    );
    setPreviewReceipt(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Customer Receipts</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Generate numbered cash & bank receipts with Indian words conversion. Recorded strictly as project inflows.
          </p>
        </div>
        <button type="button" onClick={openCreate} disabled={customers.length === 0} className={btnPrimary}>
          <Plus className="w-4 h-4" />
          Generate Receipt
        </button>
      </div>

      {/* Filters & Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search receipt #, customer, flat, UTR…"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="All">All Customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.unitNumber} — {c.fullName}</option>
            ))}
          </select>
        </div>
        <div className="text-xs text-slate-600">
          Filtered Collections:{' '}
          <strong className="font-mono tabular-nums text-emerald-700 text-sm">{formatINR(totalCollected)}</strong>
        </div>
      </div>

      {/* Receipt History Table */}
      <div className="no-print">
        {filtered.length === 0 ? (
          <EmptyState
            title="No customer receipts generated yet"
            description="Issue numbered receipts whenever a customer makes a booking, milestone, or handover payment."
            actionLabel={customers.length > 0 ? 'Generate Receipt' : undefined}
            onAction={customers.length > 0 ? openCreate : undefined}
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 bg-slate-50">
                    <th className="py-3 px-4">Receipt #</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Customer & Unit</th>
                    <th className="py-3 px-4">Purpose & Reference</th>
                    <th className="py-3 px-4">Received By</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Balance After</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">View / Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.map((r) => (
                    <tr
                      key={r.id}
                      className={`hover:bg-slate-50 ${r.status === 'Voided' ? 'opacity-55 line-through' : ''}`}
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {r.receiptNumber}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateIN(r.receiptDate)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{r.customerName}</div>
                        <div className="text-[11px] text-slate-500">{r.unitNumber}</div>
                      </td>
                      <td className="py-3 px-4 max-w-[240px]">
                        <div className="text-slate-800 truncate">{r.paymentPurpose}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {r.paymentMethod} {r.referenceNumber ? `· ${r.referenceNumber}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {r.receivedBy === 'Partner 1' ? p1Name : p2Name}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                        {formatINR(r.amountReceived)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatINR(r.remainingOutstanding)}
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={r.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setPreviewReceipt(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Generate Receipt Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Generate Customer Payment Receipt"
        subtitle="Automatically calculates amount in Indian words and updates customer balance & cash inflow"
      >
        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Customer & Unit *</label>
              <select
                required
                value={form.customerId}
                onChange={(e) => setForm({ ...form, customerId: e.target.value })}
                className={inputClass}
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.unitNumber} — {c.fullName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Receipt Date *</label>
              <input
                type="date"
                required
                value={form.receiptDate}
                onChange={(e) => setForm({ ...form, receiptDate: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          {selectedCustomer && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-3 gap-3 text-xs">
              <div>
                <div className="text-slate-500">Agreement Value</div>
                <div className="font-mono font-semibold text-slate-900">{formatINR(selectedCustomer.agreementValue)}</div>
              </div>
              <div>
                <div className="text-slate-500">Previous Outstanding</div>
                <div className="font-mono font-semibold text-amber-700">{formatINR(selectedCustomerBalance.outstanding)}</div>
              </div>
              <div>
                <div className="text-slate-500">After This Payment</div>
                <div className="font-mono font-semibold text-emerald-700">{formatINR(previewRemaining)}</div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Amount Received (₹ INR) *</label>
              <input
                type="number"
                min={1}
                step="any"
                required
                value={form.amountReceived}
                onChange={(e) => setForm({ ...form, amountReceived: e.target.value })}
                placeholder="e.g. 500000"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Payment Method *</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className={inputClass}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>

          {parsedAmount > 0 && (
            <div className="text-xs text-slate-700 bg-amber-50/70 border border-amber-200/70 rounded-lg px-3 py-2">
              <strong>Amount in Words:</strong> {amountWords}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass}>Reference / UTR / Cheque #</label>
              <input
                type="text"
                value={form.referenceNumber}
                onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Received By *</label>
              <select
                value={form.receivedBy}
                onChange={(e) => setForm({ ...form, receivedBy: e.target.value as PartnerKey })}
                className={inputClass}
              >
                <option value="Partner 1">{p1Name}</option>
                <option value="Partner 2">{p2Name}</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Deposited Into Account</label>
              <select
                value={form.accountId}
                onChange={(e) => setForm({ ...form, accountId: e.target.value })}
                className={inputClass}
              >
                <option value="">— Select Account —</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={labelClass}>Payment Purpose *</label>
            <input
              type="text"
              required
              value={form.paymentPurpose}
              onChange={(e) => setForm({ ...form, paymentPurpose: e.target.value })}
              placeholder="e.g. 3rd Floor Slab Completion Installment"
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
              {saving ? 'Generating…' : 'Issue Official Receipt'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Official Receipt View */}
      {previewReceipt && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setPreviewReceipt(null)}
        >
          <div
            className="w-full max-w-3xl bg-white rounded-xl shadow-2xl overflow-hidden my-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Action Bar (hidden when printing) */}
            <div className="px-6 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 no-print">
              <span className="text-xs font-semibold">Official Customer Payment Receipt — {previewReceipt.receiptNumber}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / Save as PDF
                </button>
                {previewReceipt.status !== 'Voided' && (
                  <button
                    type="button"
                    onClick={() => handleVoid(previewReceipt)}
                    className={btnDanger}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Void
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewReceipt(null)}
                  className="px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Printable Receipt Document */}
            <div className="p-8 sm:p-10 bg-white text-slate-900">
              <div className="flex items-start justify-between pb-6 border-b-2 border-slate-900">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-amber-600" />
                    <span className="text-lg font-bold tracking-tight">{project?.name || 'BuildTrack Project'}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 max-w-md">{project?.address || 'Construction Site Office'}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Partners: {p1Name} &amp; {p2Name}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold tracking-wider text-amber-700 uppercase">Payment Receipt</div>
                  <div className="text-lg font-bold font-mono mt-0.5">{previewReceipt.receiptNumber}</div>
                  <div className="text-xs text-slate-600 font-mono mt-0.5">
                    Date: {formatDateIN(previewReceipt.receiptDate)}
                  </div>
                  {previewReceipt.status === 'Voided' && (
                    <div className="mt-1 text-xs font-bold text-red-700">VOIDED RECEIPT</div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 py-6 border-b border-slate-200 text-xs">
                <div>
                  <div className="text-slate-500">Received From</div>
                  <div className="text-sm font-bold text-slate-900 mt-1">{previewReceipt.customerName}</div>
                  <div className="text-slate-600 mt-0.5">Unit / Flat: <strong>{previewReceipt.unitNumber}</strong></div>
                </div>
                <div className="text-right">
                  <div className="text-slate-500">Payment Mode & Reference</div>
                  <div className="text-sm font-semibold text-slate-900 mt-1">{previewReceipt.paymentMethod}</div>
                  <div className="text-slate-600 font-mono mt-0.5">{previewReceipt.referenceNumber || 'Direct Receipt'}</div>
                </div>
              </div>

              <div className="py-6 border-b border-slate-200">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-xs text-slate-500">Amount Received (INR)</span>
                  <span className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {formatINR(previewReceipt.amountReceived)}
                  </span>
                </div>
                <div className="mt-2 text-xs text-slate-700">
                  <strong>In Words:</strong> {previewReceipt.amountInWords}
                </div>
                <div className="mt-2 text-xs text-slate-700">
                  <strong>Towards / Purpose:</strong> {previewReceipt.paymentPurpose}
                </div>
              </div>

              <div className="py-5 border-b border-slate-200 grid grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="text-slate-500">Total Agreement Value</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5">
                    {formatINR(previewReceipt.agreementValueSnapshot)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Previous Outstanding</div>
                  <div className="font-mono font-semibold text-slate-700 mt-0.5">
                    {formatINR(previewReceipt.previousOutstanding)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Balance Outstanding After Payment</div>
                  <div className="font-mono font-bold text-amber-800 mt-0.5">
                    {formatINR(previewReceipt.remainingOutstanding)}
                  </div>
                </div>
              </div>

              {previewReceipt.notes && (
                <div className="py-4 text-xs text-slate-600">
                  <strong>Remarks:</strong> {previewReceipt.notes}
                </div>
              )}

              <div className="pt-10 flex items-end justify-between text-xs">
                <div className="text-slate-500">
                  Subject to realization of cheque / electronic transfer.
                </div>
                <div className="text-right">
                  <div className="w-48 border-t border-slate-400 pt-2 font-semibold text-slate-900">
                    Received By: {previewReceipt.receivedBy === 'Partner 1' ? p1Name : p2Name}
                  </div>
                  <div className="text-[11px] text-slate-500">Authorized Signatory</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

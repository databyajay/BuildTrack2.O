import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, Ban, Building2, CheckCircle2, Download, ExternalLink, Eye, Loader2, Plus, Printer, Search } from 'lucide-react';
import { useBuildTrack } from '../context/BuildTrackContext';
import {
  MAIN_PROJECT_ID,
  PAYMENT_METHODS,
  type PartnerKey,
  type ReceiptRecord,
} from '../types/buildtrack';
import { formatDateIN, formatINR, numberToIndianWords, todayISO } from '../utils/format';
import {
  buildGmailComposeUrl,
  buildReceiptGmailBody,
  buildReceiptGmailSubject,
  buildReceiptWhatsAppMessage,
  buildWhatsAppUrl,
  canSharePdfNatively,
  downloadPdfBlob,
  generateReceiptPdf,
  openExternalShareUrl,
} from '../utils/receiptShare';
import { btnDanger, btnPrimary, btnSecondary, EmptyState, inputClass, labelClass, Modal, StatusText } from '../components/ui/Modal';

export function ReceiptsPage() {
  const { project, customers, receipts, accounts, createDocRecord, updateDocRecord } = useBuildTrack();

  const [search, setSearch] = useState('');
  const [customerFilter, setCustomerFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState<ReceiptRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const receiptDocRef = useRef<HTMLDivElement | null>(null);
  const [sharingChannel, setSharingChannel] = useState<'whatsapp' | 'gmail' | null>(null);
  const [shareFeedback, setShareFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    title: string;
    detail: string;
    actionUrl?: string;
    actionLabel?: string;
    fileName?: string;
    pdfBlob?: Blob;
  } | null>(null);

  const openReceiptPreview = (r: ReceiptRecord) => {
    setShareFeedback(null);
    setSharingChannel(null);
    setPreviewReceipt(r);
  };

  const closeReceiptPreview = () => {
    setShareFeedback(null);
    setSharingChannel(null);
    setPreviewReceipt(null);
  };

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
      openReceiptPreview({ id: receiptId, projectId: MAIN_PROJECT_ID, createdBy: '', ...newRecord });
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
    closeReceiptPreview();
  };

  const handleShareWhatsApp = async (receipt: ReceiptRecord) => {
    if (!receiptDocRef.current || sharingChannel) return;
    setSharingChannel('whatsapp');
    setShareFeedback(null);

    const message = buildReceiptWhatsAppMessage(receipt);
    const whatsappUrl = buildWhatsAppUrl(message);

    try {
      const { blob, file, fileName } = await generateReceiptPdf(receiptDocRef.current, receipt.receiptNumber);

      if (canSharePdfNatively(file)) {
        try {
          await navigator.share({
            files: [file],
            title: `Payment Receipt ${receipt.receiptNumber}`,
            text: message,
          });
          setShareFeedback({
            type: 'success',
            title: 'Receipt PDF ready in share sheet',
            detail:
              'Choose WhatsApp and select the intended recipient to review the message and send the PDF.',
            actionUrl: whatsappUrl,
            actionLabel: 'Open WhatsApp with Message',
            fileName,
            pdfBlob: blob,
          });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            setShareFeedback({
              type: 'info',
              title: 'Native sharing cancelled',
              detail:
                'You can still download the PDF below or open WhatsApp with the pre-filled message to choose a recipient manually.',
              actionUrl: whatsappUrl,
              actionLabel: 'Open WhatsApp',
              fileName,
              pdfBlob: blob,
            });
            return;
          }
          // Fall through to PDF download + WhatsApp web/app link if native share fails
        }
      }

      downloadPdfBlob(blob, fileName);
      openExternalShareUrl(whatsappUrl);
      setShareFeedback({
        type: 'success',
        title: `PDF downloaded (${fileName})`,
        detail:
          'Direct PDF attachment to WhatsApp is not supported by this browser. Select the intended recipient in WhatsApp, review the pre-filled message, and manually attach the downloaded PDF before sending.',
        actionUrl: whatsappUrl,
        actionLabel: 'Open WhatsApp',
        fileName,
        pdfBlob: blob,
      });
    } catch {
      setShareFeedback({
        type: 'error',
        title: 'Could not generate receipt PDF',
        detail:
          'Please try again, or use the "Print / Save as PDF" button at the top of the receipt.',
      });
    } finally {
      setSharingChannel(null);
    }
  };

  const handleShareGmail = async (receipt: ReceiptRecord) => {
    if (!receiptDocRef.current || sharingChannel) return;
    setSharingChannel('gmail');
    setShareFeedback(null);

    const subject = buildReceiptGmailSubject(receipt);
    const body = buildReceiptGmailBody(receipt);
    const gmailUrl = buildGmailComposeUrl(subject, body);

    try {
      const { blob, fileName } = await generateReceiptPdf(receiptDocRef.current, receipt.receiptNumber);

      downloadPdfBlob(blob, fileName);
      openExternalShareUrl(gmailUrl);
      setShareFeedback({
        type: 'success',
        title: `PDF downloaded (${fileName})`,
        detail:
          'Gmail compose opened with a pre-filled subject and message. Because browsers cannot auto-attach local files to Gmail, please choose the recipient, review the message, and manually attach the downloaded PDF before sending.',
        actionUrl: gmailUrl,
        actionLabel: 'Open Gmail Compose',
        fileName,
        pdfBlob: blob,
      });
    } catch {
      setShareFeedback({
        type: 'error',
        title: 'Could not generate receipt PDF',
        detail:
          'Please try again, or use the "Print / Save as PDF" button at the top of the receipt.',
      });
    } finally {
      setSharingChannel(null);
    }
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
                          onClick={() => openReceiptPreview(r)}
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
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-start sm:items-center justify-center p-4 overflow-y-auto"
          onClick={closeReceiptPreview}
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
                  onClick={closeReceiptPreview}
                  className="px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Printable Receipt Document */}
            <div ref={receiptDocRef} className="p-8 sm:p-10 bg-white text-slate-900">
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

            {/* Receipt Sharing Options (Bottom Footer — Hidden When Printing) */}
            <div className="px-6 sm:px-10 py-4 bg-slate-50 border-t border-slate-200 space-y-3 no-print">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-800">Share Receipt as PDF</div>
                  <div className="text-[11px] text-slate-500">
                    Choose recipient and review message before sending.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={sharingChannel !== null}
                    onClick={() => handleShareWhatsApp(previewReceipt)}
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-lg transition-colors disabled:opacity-60 cursor-pointer flex-1 sm:flex-none"
                  >
                    {sharingChannel === 'whatsapp' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.87 11.87 0 0 0 5.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42ZM12.06 21.8h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.73.98 1-3.64-.24-.37a9.86 9.86 0 0 1-1.52-5.26c0-5.46 4.44-9.9 9.91-9.9 2.65 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.45 9.88-9.91 9.88Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
                      </svg>
                    )}
                    <span>{sharingChannel === 'whatsapp' ? 'Preparing PDF…' : 'Share via WhatsApp'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={sharingChannel !== null}
                    onClick={() => handleShareGmail(previewReceipt)}
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors disabled:opacity-60 cursor-pointer flex-1 sm:flex-none"
                  >
                    {sharingChannel === 'gmail' ? (
                      <Loader2 className="w-4 h-4 animate-spin text-red-600" />
                    ) : (
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#EA4335"
                          d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2Zm0 4.25-8 5-8-5V6l8 5 8-5v2.25Z"
                        />
                      </svg>
                    )}
                    <span>{sharingChannel === 'gmail' ? 'Preparing PDF…' : 'Share via Gmail'}</span>
                  </button>
                </div>
              </div>

              {shareFeedback && (
                <div
                  role={shareFeedback.type === 'error' ? 'alert' : 'status'}
                  className={`rounded-lg border px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    shareFeedback.type === 'error'
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : shareFeedback.type === 'info'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {shareFeedback.type === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="font-semibold">{shareFeedback.title}</div>
                      <p className="mt-0.5 leading-relaxed opacity-90">{shareFeedback.detail}</p>
                    </div>
                  </div>
                  {(shareFeedback.actionUrl || shareFeedback.pdfBlob) && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0 pl-6 sm:pl-0">
                      {shareFeedback.pdfBlob && shareFeedback.fileName && (
                        <button
                          type="button"
                          onClick={() => downloadPdfBlob(shareFeedback.pdfBlob!, shareFeedback.fileName!)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download PDF
                        </button>
                      )}
                      {shareFeedback.actionUrl && shareFeedback.actionLabel && (
                        <a
                          href={shareFeedback.actionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-md"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {shareFeedback.actionLabel}
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import type { ReceiptRecord } from '../types/buildtrack';

export interface GeneratedReceiptPdf {
  blob: Blob;
  file: File;
  fileName: string;
}

function sanitizeReceiptFileSegment(receiptNumber: string): string {
  const cleaned = (receiptNumber || 'Receipt').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || 'Receipt';
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode captured receipt image.'));
    img.src = dataUrl;
  });
}

async function captureReceiptPng(element: HTMLElement): Promise<string> {
  const baseOptions = {
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    cacheBust: true,
    filter: (node: HTMLElement) => {
      if (node instanceof HTMLElement && node.classList?.contains('no-print')) {
        return false;
      }
      return true;
    },
  };

  try {
    return await toPng(element, baseOptions);
  } catch {
    // Fallback if external stylesheet font embedding fails due to cross-origin restrictions
    return await toPng(element, {
      ...baseOptions,
      skipFonts: true,
    });
  }
}

export async function generateReceiptPdf(
  element: HTMLElement,
  receiptNumber: string
): Promise<GeneratedReceiptPdf> {
  const pngDataUrl = await captureReceiptPng(element);
  const img = await loadImage(pngDataUrl);

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 12;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  let renderWidth = maxWidth;
  let renderHeight = renderWidth / imgRatio;

  if (renderHeight > maxHeight) {
    renderHeight = maxHeight;
    renderWidth = renderHeight * imgRatio;
  }

  const offsetX = (pageWidth - renderWidth) / 2;
  const offsetY = margin;

  pdf.addImage(pngDataUrl, 'PNG', offsetX, offsetY, renderWidth, renderHeight, undefined, 'FAST');

  const safeNumber = sanitizeReceiptFileSegment(receiptNumber);
  const fileName = `Payment_Receipt_${safeNumber}.pdf`;
  const blob = pdf.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });

  return { blob, file, fileName };
}

export function downloadPdfBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function canSharePdfNatively(file: File): boolean {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export function openExternalShareUrl(url: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function buildReceiptWhatsAppMessage(receipt: ReceiptRecord): string {
  const voidNote = receipt.status === 'Voided' ? ' (VOIDED)' : '';
  return `Dear Customer,\n\nPlease find your payment receipt (${receipt.receiptNumber}${voidNote}) attached for your reference.\n\nThank you.`;
}

export function buildReceiptGmailSubject(receipt: ReceiptRecord): string {
  const voidNote = receipt.status === 'Voided' ? ' (VOIDED)' : '';
  return `Customer Payment Receipt - ${receipt.receiptNumber}${voidNote}`;
}

export function buildReceiptGmailBody(receipt: ReceiptRecord): string {
  if (receipt.status === 'Voided') {
    return `Dear Customer,\n\nPlease find your payment receipt (${receipt.receiptNumber} - VOIDED) attached for your reference.\n\nThank you.`;
  }
  return 'Dear Customer,\n\nPlease find your payment receipt attached for your reference.\n\nThank you.';
}

export function buildWhatsAppUrl(message: string): string {
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
}

export function buildGmailComposeUrl(subject: string, body: string): string {
  return `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

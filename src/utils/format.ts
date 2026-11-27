export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatINRCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  if (abs >= 10000000) {
    return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
  }
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(2)} L`;
  }
  if (abs >= 1000) {
    return `${sign}₹${(abs / 1000).toFixed(1)}K`;
  }
  return formatINR(safe);
}

export function formatDateIN(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return isoDate;
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(): string {
  return todayISO().slice(0, 7);
}

export function formatMonthLabel(ym: string): string {
  if (!ym || ym.length < 7) return ym;
  const [y, m] = ym.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = Number(m) - 1;
  return `${months[idx] ?? m} ${y}`;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitWords(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h && rest) return `${ONES[h]} Hundred ${twoDigitWords(rest)}`;
  if (h) return `${ONES[h]} Hundred`;
  return twoDigitWords(rest);
}

export function numberToIndianWords(amount: number): string {
  const safe = Math.round(Math.max(0, Number.isFinite(amount) ? amount : 0));
  if (safe === 0) return 'Rupees Zero Only';

  const crore = Math.floor(safe / 10000000);
  const lakh = Math.floor((safe % 10000000) / 100000);
  const thousand = Math.floor((safe % 100000) / 1000);
  const remainder = safe % 1000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${crore >= 100 ? numberToIndianWordsCore(crore) : twoDigitWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitWords(thousand)} Thousand`);
  if (remainder > 0) parts.push(threeDigitWords(remainder));

  return `Rupees ${parts.join(' ').trim()} Only`;
}

function numberToIndianWordsCore(n: number): string {
  if (n < 100) return twoDigitWords(n);
  return threeDigitWords(n);
}

export function exportToCSV(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]): void {
  const escapeCell = (val: string | number | boolean | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const SAFE_RASTER_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const SAFE_RASTER_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const BLOCKED_DANGEROUS_EXTS = new Set([
  '.svg', '.svgz', '.html', '.htm', '.xhtml', '.xml', '.js', '.mjs', '.cjs',
  '.ts', '.jsx', '.tsx', '.php', '.exe', '.bat', '.cmd', '.sh', '.ps1', '.vbs',
]);

export const SAFE_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
export const SAFE_DOCUMENT_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf';

export function sanitizeAttachmentName(fileName: string): string {
  const base = (fileName || 'file')
    .replace(/\.\.+/g, '_')
    .replace(/[/\\<>"'`\r\n\t]+/g, '_')
    .trim();
  return (base || 'file').slice(0, 180);
}

export function validateUploadFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
  options: { allowPdf?: boolean; maxPdfBytes?: number } = {}
): { ok: true } | { ok: false; error: string } {
  const { allowPdf = true, maxPdfBytes } = options;
  const name = (file.name || '').trim();
  const lowerName = name.toLowerCase();
  const dotIdx = lowerName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : '';
  const mime = (file.type || '').toLowerCase().trim();

  if (ext && BLOCKED_DANGEROUS_EXTS.has(ext)) {
    return {
      ok: false,
      error: `File "${name}" was rejected. Executable, script, HTML, and SVG files are blocked for security. Please upload ${allowPdf ? 'a PDF, JPG, PNG, or WebP file' : 'a JPG, PNG, or WebP image'}.`,
    };
  }

  const isRasterMime = SAFE_RASTER_MIMES.has(mime);
  const isPdfMime = mime === 'application/pdf';
  const isRasterExt = SAFE_RASTER_EXTS.has(ext);
  const isPdfExt = ext === '.pdf';

  if (allowPdf) {
    const validImage = isRasterMime || (!mime && isRasterExt);
    const validPdf = isPdfMime || (!mime && isPdfExt);
    if (!validImage && !validPdf) {
      return {
        ok: false,
        error: `Unsupported file type "${name || 'unknown'}". Only PDF, JPG, PNG, and WebP files are allowed.`,
      };
    }
    if (validPdf && maxPdfBytes && file.size > maxPdfBytes) {
      const limitKb = Math.floor(maxPdfBytes / 1024);
      return {
        ok: false,
        error: `PDF "${name}" is too large for vault embedding (max ${limitKb} KB). Please compress the PDF and try again.`,
      };
    }
    return { ok: true };
  }

  const validImageOnly = isRasterMime || (!mime && isRasterExt);
  if (!validImageOnly) {
    return {
      ok: false,
      error: `Unsupported photo "${name || 'unknown'}". Only JPG, PNG, and WebP images are allowed.`,
    };
  }
  return { ok: true };
}

export function isSafeAssetUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(trimmed)) {
    return true;
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return true;
  }
  if (/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return true;
  }
  return false;
}

export async function fileToSafeDataUrl(file: File, maxBytes = 180000): Promise<string> {
  const mime = (file.type || '').toLowerCase();
  // Explicitly allow only safe raster image formats (blocks image/svg+xml XSS)
  if (SAFE_RASTER_MIMES.has(mime)) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxDim = 960;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve('');
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          let quality = 0.72;
          let dataUrl = canvas.toDataURL('image/jpeg', quality);
          while (dataUrl.length > maxBytes && quality > 0.25) {
            quality -= 0.12;
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }
          resolve(dataUrl.length <= maxBytes ? dataUrl : '');
        };
        img.onerror = () => reject(new Error('Could not process image file.'));
        img.src = String(reader.result);
      };
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    });
  }

  // Only embed PDF data URLs; reject HTML, SVG, JS, or unknown executable MIME types
  if (mime !== 'application/pdf') {
    return '';
  }

  return new Promise((resolve, reject) => {
    if (file.size > maxBytes * 0.75) {
      resolve('');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      resolve(isSafeAssetUrl(res) ? res : '');
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isOverdue(dueDate?: string): boolean {
  if (!dueDate) return false;
  return dueDate.slice(0, 10) < todayISO();
}

export function isDueWithinDays(dueDate?: string, days = 7): boolean {
  if (!dueDate) return false;
  const today = new Date(todayISO());
  const due = new Date(dueDate.slice(0, 10));
  const diff = (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
  return diff >= 0 && diff <= days;
}

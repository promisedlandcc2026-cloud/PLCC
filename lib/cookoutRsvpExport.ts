import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

import { formatCurrency } from '../utils/formatters';
import { formatPhoneForDisplay } from '../api/_utils/ugPhone.js';
// PLCC colours: forest green, gold, ivory (the name BURGUNDY is kept for the main ink colour).
const BURGUNDY: [number, number, number] = [29, 55, 44]; // #1d372c
const GOLD: [number, number, number] = [201, 163, 90]; // #C9A35A
const AMBER_TEXT: [number, number, number] = [255, 248, 231];
const ROW_ALT: [number, number, number] = [248, 245, 238];
const MUTED: [number, number, number] = [104, 112, 108];
const RULE: [number, number, number] = [226, 221, 208];
const PAID: [number, number, number] = [4, 120, 87];
const DUE: [number, number, number] = [166, 52, 40];

const CHURCH = 'Promised Land Christian Center';
const CHURCH_SUB = 'PLCC Canaan  ·  Events & Check-in';
/** PLCC mark (yellow sun, black ground, white road) served from the app. */
const LOGO_PATH = '/images/plcc-mark.png';

/** Header band, then title + event line, then the totals. */
const BAND_H = 58;
const SUMMARY_Y = 116;
const TABLE_START_Y = 166;
const NEXT_PAGE_TOP = 120;

let logoCache: string | null | undefined;

/** The PLCC logo as a data URL for jsPDF (null when it can't be loaded — the PDF still works). */
async function loadLogo(): Promise<string | null> {
  if (logoCache !== undefined) return logoCache;
  try {
    const res = await fetch(LOGO_PATH);
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    logoCache = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    logoCache = null;
  }
  return logoCache;
}

export type CookoutRsvpExportMeta = {
  title?: string;
  eventLine?: string;
  fileSlug?: string;
};

const DEFAULT_EXPORT_META: Required<CookoutRsvpExportMeta> = {
  title: 'Fellowship Cookout RSVP Roster',
  eventLine: 'September 20, 2026  |  2:00-6:00 PM',
  fileSlug: 'fellowship-cookout-rsvps',
};

function resolveExportMeta(meta?: CookoutRsvpExportMeta): Required<CookoutRsvpExportMeta> {
  return {
    title: meta?.title?.trim() || DEFAULT_EXPORT_META.title,
    eventLine: meta?.eventLine?.trim() || DEFAULT_EXPORT_META.eventLine,
    fileSlug: meta?.fileSlug?.trim() || DEFAULT_EXPORT_META.fileSlug,
  };
}

export type CookoutRsvpExportRow = {
  name: string;
  phone?: string | null;
  email?: string | null;
  household_size?: number | null;
  children_count?: number | null;
  guests_invited?: number | null;
  food_contribution_amount?: number | string | null;
  food_contribution_paid?: boolean | null;
  food_contribution_paid_at?: string | null;
  food_contribution_paid_by?: string | null;
  food_contribution_intent?: string | null;
  food_contribution_payment_method?: string | null;
  allergies?: string | null;
  tshirt_sizes?: string | null;
  food_allergy_acknowledged?: boolean | null;
  food_allergy_signed_name?: string | null;
  injury_acknowledged?: boolean | null;
  injury_signed_name?: string | null;
  created_at?: string;
};

function formatGiftIntent(intent: string | null | undefined): string {
  if (intent === 'pay_now') return 'Pay Now';
  if (intent === 'pledge') return 'Pledge';
  return intent?.trim() || '';
}

function formatGiftMethod(method: string | null | undefined): string {
  // Stored codes are kept for the database; PLCC shows them as its own providers.
  if (method === 'zelle') return 'MTN Mobile Money';
  if (method === 'cashapp') return 'Airtel Money';
  if (method === 'venmo') return 'Sendwave';
  return method?.trim() || '';
}

export type CookoutRsvpExportTotals = {
  adults: number;
  children: number;
  guests: number;
  funds: number;
  fundsPaid: number;
  /** Number of signups (shown as the first total). */
  registrations?: number;
};

function csvEscape(value: unknown): string {
  const s = value == null ? '' : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function formatPhone(phone: string | null | undefined, empty = ''): string {
  if (!phone?.trim()) return empty;
  return formatPhoneForDisplay(phone);
}

function formatFunds(amount: number | string | null | undefined, empty = ''): string {
  if (amount == null || amount === '') return empty;
  const n = Number(amount);
  if (!Number.isFinite(n)) return String(amount);
  return formatCurrency(n);
}

function adultsFor(row: CookoutRsvpExportRow): number {
  const household = Number(row.household_size) || 1;
  const children = Number(row.children_count) || 0;
  return Math.max(0, household - children);
}

function exportStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function generatedLabel(): string {
  return new Date().toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadCookoutRsvpCsv(
  rows: CookoutRsvpExportRow[],
  meta?: CookoutRsvpExportMeta
): void {
  const exportMeta = resolveExportMeta(meta);
  const header = [
    'Name',
    'Phone',
    'Email',
    'Household size',
    'Children',
    'Guests invited',
    'Food contribution',
    'Gift intent',
    'Payment method',
    'Gift paid',
    'Gift paid at',
    'Gift paid by',
    'T-shirt sizes',
    'Food allergies',
    'Food allergy consent signed',
    'Food allergy signed by',
    'Injury consent signed',
    'Injury consent signed by',
    'Signed up at',
  ];
  const lines = [
    header.join(','),
    ...rows.map((r) =>
      [
        csvEscape(r.name),
        csvEscape(formatPhone(r.phone)),
        csvEscape(r.email),
        csvEscape(r.household_size ?? 1),
        csvEscape(r.children_count ?? 0),
        csvEscape(r.guests_invited ?? 0),
        csvEscape(formatFunds(r.food_contribution_amount)),
        csvEscape(formatGiftIntent(r.food_contribution_intent)),
        csvEscape(formatGiftMethod(r.food_contribution_payment_method)),
        csvEscape(r.food_contribution_paid ? 'Paid' : 'Unpaid'),
        csvEscape(r.food_contribution_paid_at ? new Date(r.food_contribution_paid_at).toLocaleString() : ''),
        csvEscape(r.food_contribution_paid_by),
        csvEscape(r.tshirt_sizes),
        csvEscape(r.allergies),
        csvEscape(r.food_allergy_acknowledged ? 'Yes' : 'No'),
        csvEscape(r.food_allergy_signed_name),
        csvEscape(r.injury_acknowledged ? 'Yes' : 'No'),
        csvEscape(r.injury_signed_name),
        csvEscape(r.created_at ? new Date(r.created_at).toLocaleString() : ''),
      ].join(',')
    ),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, `${exportMeta.fileSlug}-${exportStamp()}.csv`);
}

function drawHeader(doc: jsPDF, meta: Required<CookoutRsvpExportMeta>, logo: string | null, firstPage: boolean) {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Church header band: green with a gold rule, logo and church name.
  doc.setFillColor(...BURGUNDY);
  doc.rect(0, 0, pageWidth, BAND_H, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, BAND_H, pageWidth, 2.5, 'F');

  let textX = 36;
  if (logo) {
    const size = 38;
    const y = (BAND_H - size) / 2;
    // Soft ivory ring so the black half of the mark reads on green.
    doc.setFillColor(...AMBER_TEXT);
    doc.circle(36 + size / 2, y + size / 2, size / 2 + 2, 'F');
    try {
      doc.addImage(logo, 'PNG', 36, y, size, size);
      textX = 36 + size + 12;
    } catch {
      /* draw without the logo */
    }
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...AMBER_TEXT);
  doc.text(CHURCH.toUpperCase(), textX, 27);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...GOLD);
  doc.text(CHURCH_SUB, textX, 41);

  doc.setFontSize(8);
  doc.setTextColor(...AMBER_TEXT);
  doc.text('Internal use', pageWidth - 36, 27, { align: 'right' });
  doc.setTextColor(...GOLD);
  doc.text(`Generated ${generatedLabel()}`, pageWidth - 36, 41, { align: 'right' });

  // Report title and event line.
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(firstPage ? 16 : 12);
  doc.setTextColor(...BURGUNDY);
  doc.text(meta.title, 36, BAND_H + 28);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(meta.eventLine, 36, BAND_H + 42);

  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.6);
  doc.line(36, BAND_H + 50, pageWidth - 36, BAND_H + 50);
}

function drawSummary(doc: jsPDF, totals: CookoutRsvpExportTotals) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const items = [
    ...(typeof totals.registrations === 'number' ? [{ label: 'REGISTRATIONS', value: String(totals.registrations) }] : []),
    { label: 'ADULTS', value: String(totals.adults) },
    { label: 'CHILDREN', value: String(totals.children) },
    { label: 'GUESTS', value: String(totals.guests) },
    { label: 'STILL DUE', value: formatFunds(totals.funds, formatCurrency(0)) },
    { label: 'PAID SO FAR', value: formatFunds(totals.fundsPaid, formatCurrency(0)) },
  ];
  const gap = 8;
  const left = 36;
  const usable = pageWidth - 72;
  const width = (usable - gap * (items.length - 1)) / items.length;
  const y = SUMMARY_Y;
  const h = 38;

  items.forEach((item, i) => {
    const x = left + i * (width + gap);
    doc.setFillColor(...ROW_ALT);
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.4);
    if (typeof doc.roundedRect === 'function') {
      doc.roundedRect(x, y, width, h, 3, 3, 'FD');
    } else {
      doc.rect(x, y, width, h, 'FD');
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED);
    doc.text(item.label, x + 8, y + 13);
    doc.setFontSize(13);
    doc.setTextColor(...BURGUNDY);
    doc.text(item.value, x + 8, y + 29);
  });
}

export async function downloadCookoutRsvpPdf(
  rows: CookoutRsvpExportRow[],
  totals: CookoutRsvpExportTotals,
  meta?: CookoutRsvpExportMeta
): Promise<void> {
  const exportMeta = resolveExportMeta(meta);
  const logo = await loadLogo();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
  const summary = { registrations: rows.length, ...totals };

  autoTable(doc, {
    startY: TABLE_START_Y,
    margin: { top: NEXT_PAGE_TOP, left: 36, right: 36, bottom: 40 },
    head: [['Name', 'Phone', 'Adults', 'Kids', 'Guests', 'Gift', 'Intent', 'Method', 'Paid', 'Allergies']],
    body: rows.map((r) => [
      r.name || '',
      formatPhone(r.phone, '-'),
      String(adultsFor(r)),
      String(r.children_count ?? 0),
      String(r.guests_invited ?? 0),
      formatFunds(r.food_contribution_amount, '-'),
      formatGiftIntent(r.food_contribution_intent) || '-',
      formatGiftMethod(r.food_contribution_payment_method) || '-',
      r.food_contribution_paid ? 'Paid' : 'Due',
      r.allergies?.trim() || '-',
    ]),
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 5, right: 4, bottom: 5, left: 4 },
      textColor: BURGUNDY,
      overflow: 'linebreak',
      valign: 'middle',
      lineColor: RULE,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: BURGUNDY,
      textColor: AMBER_TEXT,
      fontStyle: 'bold',
      fontSize: 7.5,
      cellPadding: { top: 6, right: 4, bottom: 6, left: 4 },
    },
    alternateRowStyles: {
      fillColor: ROW_ALT,
    },
    columnStyles: {
      0: { cellWidth: 122, fontStyle: 'bold' },
      1: { cellWidth: 72 },
      2: { cellWidth: 40, halign: 'center' },
      3: { cellWidth: 34, halign: 'center' },
      4: { cellWidth: 42, halign: 'center' },
      5: { cellWidth: 66, halign: 'right' },
      6: { cellWidth: 52, halign: 'center' },
      7: { cellWidth: 54, halign: 'center' },
      8: { cellWidth: 40, halign: 'center', fontStyle: 'bold' },
      9: { cellWidth: 'auto' },
    },
    didParseCell: (data) => {
      if (data.section !== 'body' || data.column.index !== 8) return;
      const raw = String(data.cell.raw ?? '');
      data.cell.styles.textColor = raw === 'Paid' ? PAID : DUE;
    },
    didDrawPage: (data) => {
      drawHeader(doc, exportMeta, logo, data.pageNumber === 1);
      if (data.pageNumber === 1) drawSummary(doc, summary);
    },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.4);
    doc.line(36, pageHeight - 26, pageWidth - 36, pageHeight - 26);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`${CHURCH}  |  ${exportMeta.title}`, 36, pageHeight - 14);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 36, pageHeight - 14, { align: 'right' });
  }

  doc.save(`${exportMeta.fileSlug}-${exportStamp()}.pdf`);
}

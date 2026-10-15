// Laboratory documents: tube labels and invoices, printed as HTML
// (src/lib/print-document.ts) so Arabic prints correctly; the print dialog
// offers "Save as PDF".
import QRCode from "qrcode";
import { formatDate, localeFor } from "./format";
import type { Lang } from "./i18n";
import { invoiceHtml, labelHtml, printDocument, type Labels } from "./print-document";

export type LabelField = {
  id: string;
  type: "text" | "qr";
  x: number;
  y: number;
  size?: number;
  fontSize?: number;
  source: string;
  label?: string;
};

export type LabelTemplate = {
  id: string;
  name: string;
  width_mm: number;
  height_mm: number;
  fields: LabelField[];
};

export type SampleData = {
  sample_code: string;
  patient_name: string;
  test_type: string;
  tube_color?: string | null;
  urgency?: string | null;
  collected_at: string;
};

export async function qrDataUrl(text: string, size = 300): Promise<string> {
  return QRCode.toDataURL(text, {
    errorCorrectionLevel: "H",
    margin: 1,
    width: size,
  });
}

export function labelValue(sample: SampleData, source: string, lang: Lang): string {
  switch (source) {
    case "sample_code":
      return sample.sample_code;
    case "patient_name":
      return sample.patient_name;
    case "test_type":
      return sample.test_type;
    case "tube_color":
      return sample.tube_color ?? "";
    case "urgency":
      return sample.urgency ?? "";
    case "collected_at":
      return new Date(sample.collected_at).toLocaleString(localeFor(lang), {
        dateStyle: "short",
        timeStyle: "short",
      });
    default:
      return "";
  }
}

export async function printLabel(template: LabelTemplate, sample: SampleData, lang: Lang) {
  const qr = await qrDataUrl(sample.sample_code, 400);
  await printDocument(labelHtml(template, (src) => labelValue(sample, src, lang), qr, lang));
}

export type InvoiceLine = {
  code: string;
  label: string;
  quantity: number;
  unit_price: number;
  line_total: number;
};

export type InvoiceData = {
  invoice_number: string;
  patient_name: string;
  patient_phone?: string | null;
  created_at: string;
  items: InvoiceLine[];
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  status: string;
  lab_name?: string;
};

/** Keys of the invoice labels, translated by the caller with t(). */
export const INVOICE_LABEL_KEYS = [
  "doc_invoice_title",
  "doc_lab_default",
  "doc_number",
  "doc_patient",
  "doc_phone",
  "doc_col_code",
  "doc_col_label",
  "doc_col_qty",
  "doc_col_unit",
  "doc_col_total",
  "doc_subtotal",
  "doc_tax",
  "doc_status",
  "doc_status_paid",
  "doc_status_cancelled",
  "doc_status_pending",
];

export async function printInvoice(invoice: InvoiceData, t: (key: string) => string, lang: Lang) {
  const labels: Labels = Object.fromEntries(INVOICE_LABEL_KEYS.map((k) => [k, t(k)]));
  await printDocument(invoiceHtml(invoice, labels, lang, formatDate(invoice.created_at, lang)));
}

export function newSampleCode(): string {
  // SMP-YYMMDD-XXXX (high-entropy suffix)
  const d = new Date();
  const stamp =
    String(d.getFullYear() % 100).padStart(2, "0") +
    String(d.getMonth() + 1).padStart(2, "0") +
    String(d.getDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SMP-${stamp}-${rand}`;
}

export function newInvoiceNumber(): string {
  const d = new Date();
  const stamp =
    d.getFullYear() +
    String(d.getMonth() + 1).padStart(2, "0") +
    String(d.getDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `INV-${stamp}-${rand}`;
}

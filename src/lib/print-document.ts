// Printable documents (É10): invoice, sample report, tube label, QR card.
// They used to be drawn with jsPDF, whose standard fonts have no Arabic
// glyphs and no Arabic shaping (Arabic came out as garbage). They are now
// HTML printed by the browser — Arabic, RTL and the reader's language are
// handled like on screen, and "Save as PDF" stays available in the print
// dialog. Templates are pure functions (tests/unit/print-document.test.mjs).

export type DocLang = "ar" | "fr" | "en" | "ber";

import { escapeHtml } from "./html-escape";
import { letterheadCss, letterheadFooter, letterheadHeader, type Letterhead } from "./letterhead";

export { escapeHtml };

const FONTS = `"Cairo", "Noto Sans Arabic", "DM Sans", Tahoma, Arial, sans-serif`;

/** A complete HTML document with the reader's language, direction and page size. */
export function buildDocument(opts: {
  title: string;
  lang: DocLang;
  body: string;
  /** CSS @page size, e.g. "A4" or "50mm 30mm" */
  page?: string;
  margin?: string;
  css?: string;
}): string {
  const dir = opts.lang === "ar" ? "rtl" : "ltr";
  return `<!doctype html>
<html lang="${opts.lang}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(opts.title)}</title>
<style>
@page { size: ${opts.page ?? "A4"}; margin: ${opts.margin ?? "15mm"}; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; color: #111; background: #fff; font-family: ${FONTS}; font-size: 10.5pt; }
.ltr { direction: ltr; unicode-bidi: isolate; }
table { width: 100%; border-collapse: collapse; }
th { background: #f0f0f0; text-align: start; padding: 2mm; }
td { padding: 1.5mm 2mm; border-bottom: 0.2mm solid #ddd; }
.num { text-align: end; white-space: nowrap; }
h1 { font-size: 16pt; margin: 0 0 2mm; }
@media screen { body { padding: ${opts.margin ?? "15mm"}; } }
${opts.css ?? ""}
</style>
</head>
<body>${opts.body}</body>
</html>`;
}

// ---------------- Invoice ----------------

export type InvoiceDoc = {
  invoice_number: string;
  patient_name: string;
  patient_phone?: string | null;
  created_at: string;
  items: {
    code: string;
    label: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }[];
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  status: string;
  lab_name?: string | null;
  /** Third-party payer (CNAS, CASNOS, mutual insurance) and the shares. */
  coverage?: {
    payer: string;
    percent: number;
    payer_amount: number;
    patient_amount: number;
  } | null;
};

/** Keys of the invoice labels (src/i18n/ui.ts). */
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
  "doc_payer_share",
  "doc_patient_share",
] as const;

/** Translated labels, from t(): doc_invoice_title, doc_col_code… */
export type Labels = Record<string, string>;

/** With the laboratory's letterhead (src/lib/letterhead.ts) when it designed one. */
export function invoiceHtml(
  inv: InvoiceDoc,
  L: Labels,
  lang: DocLang,
  date: string,
  letterhead?: Letterhead | null,
): string {
  const money = (n: number) =>
    `<span class="ltr">${n.toFixed(2)} ${escapeHtml(inv.currency)}</span>`;
  const rows = inv.items
    .map(
      (i) => `<tr>
  <td class="ltr">${escapeHtml(i.code)}</td><td>${escapeHtml(i.label)}</td>
  <td class="num">${i.quantity}</td><td class="num">${i.unit_price.toFixed(2)}</td><td class="num">${i.line_total.toFixed(2)}</td>
</tr>`,
    )
    .join("");
  const status =
    inv.status === "paid"
      ? L.doc_status_paid
      : inv.status === "cancelled"
        ? L.doc_status_cancelled
        : L.doc_status_pending;
  return buildDocument({
    title: `${L.doc_invoice_title} ${inv.invoice_number}`,
    lang,
    css: `${letterhead ? letterheadCss(letterhead) : ""}
.head { display: flex; justify-content: space-between; align-items: baseline; margin: 6mm 0 4mm; }
.totals { margin-top: 5mm; margin-inline-start: auto; width: 45%; }
.totals td { border: 0; } .grand td { font-weight: 700; font-size: 12pt; border-top: 0.3mm solid #999; }`,
    body: `${letterhead ? letterheadHeader(letterhead) : `<h1>${escapeHtml(inv.lab_name || L.doc_lab_default)}</h1>`}
<div${letterhead ? ` style="margin-top:4mm;font-weight:700"` : ""}>${escapeHtml(L.doc_invoice_title)}</div>
<div class="head"><strong>${escapeHtml(L.doc_number)} <span class="ltr">${escapeHtml(inv.invoice_number)}</span></strong><span>${escapeHtml(date)}</span></div>
<div>${escapeHtml(L.doc_patient)} ${escapeHtml(inv.patient_name)}</div>
${inv.patient_phone ? `<div>${escapeHtml(L.doc_phone)} <span class="ltr">${escapeHtml(inv.patient_phone)}</span></div>` : ""}
<table style="margin-top:6mm">
<thead><tr><th>${escapeHtml(L.doc_col_code)}</th><th>${escapeHtml(L.doc_col_label)}</th><th class="num">${escapeHtml(L.doc_col_qty)}</th><th class="num">${escapeHtml(L.doc_col_unit)}</th><th class="num">${escapeHtml(L.doc_col_total)}</th></tr></thead>
<tbody>${rows}</tbody>
</table>
<table class="totals">
<tr><td>${escapeHtml(L.doc_subtotal)}</td><td class="num">${money(inv.subtotal)}</td></tr>
<tr><td>${escapeHtml(L.doc_tax)}</td><td class="num">${money(inv.tax)}</td></tr>
<tr class="grand"><td>${escapeHtml(L.doc_col_total)}</td><td class="num">${money(inv.total)}</td></tr>
${
  inv.coverage
    ? `<tr><td>${escapeHtml(L.doc_payer_share)} ${escapeHtml(inv.coverage.payer)} (<span class="ltr">${inv.coverage.percent} %</span>)</td><td class="num">${money(inv.coverage.payer_amount)}</td></tr>
<tr class="grand"><td>${escapeHtml(L.doc_patient_share)}</td><td class="num">${money(inv.coverage.patient_amount)}</td></tr>`
    : ""
}
</table>
<p><em>${escapeHtml(L.doc_status)} ${escapeHtml(status)}</em></p>
${letterhead ? letterheadFooter(letterhead) : ""}`,
  });
}

// ---------------- Sample report ----------------

export function sampleReportHtml(
  title: string,
  rows: [label: string, value: string][],
  notes: { label: string; text: string } | null,
  lang: DocLang,
  letterhead?: Letterhead | null,
): string {
  return buildDocument({
    title,
    lang,
    css: `${letterhead ? letterheadCss(letterhead) : ""}
dl { display: grid; grid-template-columns: 55mm 1fr; gap: 2mm 4mm; margin-top: 6mm; }
dt { font-weight: 700; } dd { margin: 0; } .notes { margin-top: 6mm; white-space: pre-wrap; }`,
    body: `${letterhead ? `${letterheadHeader(letterhead)}<h2 style="margin-top:5mm">${escapeHtml(title)}</h2>` : `<h1>${escapeHtml(title)}</h1>`}
<dl>${rows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd><bdi>${escapeHtml(v)}</bdi></dd>`).join("")}</dl>
${notes ? `<div class="notes"><strong>${escapeHtml(notes.label)}</strong><br />${escapeHtml(notes.text)}</div>` : ""}
${letterhead ? letterheadFooter(letterhead) : ""}`,
  });
}

// ---------------- Tube label (label templates, positions in mm) ----------------

export type LabelTemplateDoc = {
  name: string;
  width_mm: number;
  height_mm: number;
  fields: {
    type: "text" | "qr";
    x: number;
    y: number;
    size?: number;
    fontSize?: number;
    source: string;
    label?: string;
  }[];
};

export function labelHtml(
  tpl: LabelTemplateDoc,
  valueOf: (source: string) => string,
  qrDataUrl: string,
  lang: DocLang,
): string {
  // Template values come from the database: numbers only in the CSS.
  const n = (v: unknown, fallback: number) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
  const w = n(tpl.width_mm, 50);
  const h = n(tpl.height_mm, 30);
  const fields = tpl.fields
    .map((f) => {
      const x = n(f.x, 0);
      const y = n(f.y, 0);
      if (f.type === "qr") {
        const s = n(f.size, 20);
        return `<img src="${qrDataUrl}" alt="" style="position:absolute;left:${x}mm;top:${y}mm;width:${s}mm;height:${s}mm" />`;
      }
      const value = valueOf(f.source);
      const text = f.label ? `${f.label}: ${value}` : value;
      // Positions are left/top whatever the language (they come from the template).
      return `<div style="position:absolute;left:${x}mm;top:${y}mm;font-size:${n(f.fontSize, 7)}pt;line-height:1.1;white-space:nowrap"><bdi>${escapeHtml(text)}</bdi></div>`;
    })
    .join("");
  return buildDocument({
    title: tpl.name,
    lang,
    page: `${w}mm ${h}mm`,
    margin: "0",
    css: `.label { position: relative; width: ${w}mm; height: ${h}mm; overflow: hidden; direction: ltr; }`,
    body: `<div class="label">${fields}</div>`,
  });
}

// ---------------- QR business card (85 × 55 mm) ----------------

export function qrCardHtml(
  name: string,
  subtitle: string | null | undefined,
  qrDataUrl: string,
  url: string,
  lang: DocLang,
): string {
  return buildDocument({
    title: name,
    lang,
    page: "85mm 55mm",
    margin: "0",
    css: `.card { width: 85mm; height: 55mm; padding: 5mm; display: grid; grid-template-columns: 1fr 30mm; gap: 3mm; }
.name { font-size: 11pt; font-weight: 700; } .sub { font-size: 8pt; color: #666; margin-top: 1mm; }
.url { grid-column: 1 / -1; font-size: 6pt; word-break: break-all; direction: ltr; unicode-bidi: isolate; }`,
    body: `<div class="card"><div><div class="name">${escapeHtml(name)}</div>${subtitle ? `<div class="sub">${escapeHtml(subtitle)}</div>` : ""}</div>
<img src="${qrDataUrl}" alt="" style="width:30mm;height:30mm" /><div class="url">${escapeHtml(url)}</div></div>`,
  });
}

// ---------------- Browser printing ----------------

/** Prints an HTML document from a hidden frame (the print dialog offers "Save as PDF"). */
export function printDocument(html: string): Promise<void> {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText =
      "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
    document.body.appendChild(frame);
    const win = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!win || !doc) {
      frame.remove();
      resolve();
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    const images = Array.from(doc.images);
    Promise.all(
      images.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((r) => img.addEventListener("load", r, { once: true })),
      ),
    ).then(() => {
      win.focus();
      win.print();
      // Some browsers return from print() before the dialog closes.
      setTimeout(() => {
        frame.remove();
        resolve();
      }, 1000);
    });
  });
}

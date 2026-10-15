// Printable documents (É10): HTML printed by the browser, so Arabic prints.
import { check, done, loadTs } from "./load-ts.mjs";
import { computePacks } from "../../scripts/vite-i18n-packs.mjs";

const d = await loadTs("src/lib/print-document.ts");
const packs = await computePacks();
const KEYS = [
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
const L = (lang) => Object.fromEntries(KEYS.map((k) => [k, packs[lang][k]]));

const inv = {
  invoice_number: "INV-1",
  patient_name: "<script>alert(1)</script> يوسف",
  created_at: "2026-10-15T10:00:00Z",
  items: [{ code: "GLY", label: "سكر الدم", quantity: 1, unit_price: 800, line_total: 800 }],
  subtotal: 800,
  tax: 0,
  total: 800,
  currency: "DZD",
  status: "paid",
};
const ar = d.invoiceHtml(inv, L("ar"), "ar", "15/10/2026");
check(
  "Arabic invoice is RTL with Arabic labels",
  ar.includes('dir="rtl"') && ar.includes("فاتورة") && ar.includes("مدفوعة"),
);
check("names are escaped", !ar.includes("<script>") && ar.includes("&lt;script&gt;"));
check("amounts isolated left-to-right", ar.includes('<span class="ltr">800.00 DZD</span>'));
const fr = d.invoiceHtml(inv, L("fr"), "fr", "15/10/2026");
check("French invoice", fr.includes('dir="ltr"') && fr.includes("Facture") && fr.includes("payée"));
check(
  "every invoice label translated",
  KEYS.every((k) => ["fr", "ar", "en"].every((l) => packs[l][k])),
);

const label = d.labelHtml(
  {
    name: "T",
    width_mm: "50",
    height_mm: 30,
    fields: [
      { type: "text", x: "4;background:url(x)", y: 3, source: "patient_name" },
      { type: "qr", x: 30, y: 2, size: 20, source: "qr" },
    ],
  },
  () => "مريم",
  "data:image/png;base64,AAA",
  "ar",
);
check("label page size from the template", label.includes("size: 50mm 30mm"));
check("template values cannot inject CSS", !label.includes("url(x)") && label.includes("left:0mm"));
check("label text isolated (Arabic name)", label.includes("<bdi>مريم</bdi>"));

const rep = d.sampleReportHtml(
  "تقرير العينة",
  [["الرمز", "SMP-1"]],
  { label: "ملاحظات", text: "a<b" },
  "ar",
);
check("sample report", rep.includes("<bdi>SMP-1</bdi>") && rep.includes("a&lt;b"));

done();

// jsPDF (~120 KB gzipped) is loaded only when a PDF is generated.
const loadJsPdf = () => import("jspdf").then((m) => m.default);
import QRCode from "qrcode";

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

function resolveSource(sample: SampleData, source: string): string {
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
      return new Date(sample.collected_at).toLocaleString("fr-FR", {
        dateStyle: "short",
        timeStyle: "short",
      });
    default:
      return "";
  }
}

export async function generateLabelPdf(template: LabelTemplate, sample: SampleData): Promise<Blob> {
  const w = template.width_mm;
  const h = template.height_mm;
  const jsPDF = await loadJsPdf();
  const doc = new jsPDF({
    orientation: w > h ? "landscape" : "portrait",
    unit: "mm",
    format: [w, h],
  });

  for (const field of template.fields) {
    const value = resolveSource(sample, field.source);
    if (field.type === "qr") {
      const data = await qrDataUrl(sample.sample_code, 400);
      const size = field.size ?? 20;
      doc.addImage(data, "PNG", field.x, field.y, size, size);
    } else {
      const fontSize = field.fontSize ?? 7;
      doc.setFontSize(fontSize);
      const text = field.label ? `${field.label}: ${value}` : value;
      doc.text(text, field.x, field.y + fontSize * 0.35);
    }
  }
  return doc.output("blob");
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

export async function generateInvoicePdf(invoice: InvoiceData): Promise<Blob> {
  const jsPDF = await loadJsPdf();
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const m = 15;
  let y = m;

  doc.setFontSize(18);
  doc.setFont("helvetica", "bold");
  doc.text(invoice.lab_name ?? "Laboratoire d'Analyses Médicales", m, y);
  y += 8;
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text("Facture / فاتورة", m, y);
  y += 10;

  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text(`N° ${invoice.invoice_number}`, m, y);
  doc.text(new Date(invoice.created_at).toLocaleDateString("fr-FR"), 210 - m, y, {
    align: "right",
  });
  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Patient : ${invoice.patient_name}`, m, y);
  y += 5;
  if (invoice.patient_phone) {
    doc.text(`Tél : ${invoice.patient_phone}`, m, y);
    y += 5;
  }
  y += 5;

  // Header row
  doc.setFillColor(240, 240, 240);
  doc.rect(m, y, 210 - 2 * m, 8, "F");
  doc.setFont("helvetica", "bold");
  doc.text("Code", m + 2, y + 5.5);
  doc.text("Désignation", m + 22, y + 5.5);
  doc.text("Qté", 130, y + 5.5);
  doc.text("PU", 150, y + 5.5);
  doc.text("Total", 210 - m - 2, y + 5.5, { align: "right" });
  y += 10;

  doc.setFont("helvetica", "normal");
  for (const item of invoice.items) {
    doc.text(item.code, m + 2, y);
    doc.text(item.label.slice(0, 55), m + 22, y);
    doc.text(String(item.quantity), 130, y);
    doc.text(item.unit_price.toFixed(2), 150, y);
    doc.text(item.line_total.toFixed(2), 210 - m - 2, y, { align: "right" });
    y += 6;
    if (y > 260) {
      doc.addPage();
      y = m;
    }
  }

  y += 5;
  doc.setDrawColor(180);
  doc.line(120, y, 210 - m, y);
  y += 6;
  doc.text(`Sous-total :`, 130, y);
  doc.text(`${invoice.subtotal.toFixed(2)} ${invoice.currency}`, 210 - m - 2, y, {
    align: "right",
  });
  y += 6;
  doc.text(`TVA :`, 130, y);
  doc.text(`${invoice.tax.toFixed(2)} ${invoice.currency}`, 210 - m - 2, y, { align: "right" });
  y += 7;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(`Total :`, 130, y);
  doc.text(`${invoice.total.toFixed(2)} ${invoice.currency}`, 210 - m - 2, y, { align: "right" });
  y += 10;

  doc.setFont("helvetica", "italic");
  doc.setFontSize(9);
  doc.text(
    `Statut : ${invoice.status === "paid" ? "Payée" : invoice.status === "cancelled" ? "Annulée" : "En attente"}`,
    m,
    y,
  );

  return doc.output("blob");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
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

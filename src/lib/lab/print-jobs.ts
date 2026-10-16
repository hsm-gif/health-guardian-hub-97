// Printing from a lab workstation (docs/LABORATOIRE-PLAN.md, L5): builds the
// document for the chosen printer and either queues it for the print agent of
// the computer that reaches the printer (shared printers), or opens the
// browser's print dialog (connection "browser"). Browser only.
import { supabase } from "@/integrations/supabase/client";
import { buildDocument, escapeHtml, printDocument, type DocLang } from "@/lib/print-document";
import { toBase64, ticketBytes, ticketWidthDots } from "./escpos";
import { renderTextBitmap, renderTicket, type TicketBlock } from "./render-text";
import { printableWithPrinterFont, testLabelZpl, tubeLabelZpl, type TubeLabel } from "./zpl";

export type LabPrinter = {
  id: string;
  clinic_id: string;
  name: string;
  kind: "label" | "ticket" | "card" | "document";
  language: "zpl" | "escpos" | "html";
  connection: "network" | "device" | "system" | "browser";
  host: string | null;
  port: number;
  device: string | null;
  system_name: string | null;
  agent_id: string | null;
  label_width_mm: number;
  label_height_mm: number;
  dpi: number;
  is_default: boolean;
  active: boolean;
};

export type JobKind = "tube_label" | "ticket" | "receipt" | "blood_card" | "document" | "test";

export type PrintOutcome = { queued: boolean; warnings: string[] };

/** Queues a job for the agent of the printer. */
export async function queuePrintJob(
  printer: LabPrinter,
  kind: JobKind,
  payload: string,
  copies = 1,
): Promise<void> {
  const { data: auth } = await supabase.auth.getUser();
  const { error } = await supabase.from("lab_print_jobs").insert({
    clinic_id: printer.clinic_id,
    printer_id: printer.id,
    kind,
    payload,
    copies: Math.min(Math.max(copies, 1), 20),
    created_by: auth.user?.id,
  });
  if (error) throw new Error("lis_print_queue_error");
}

/**
 * An HTML document: printed here through the browser, or queued for the
 * desktop agent of a driver printer (connection "system").
 */
export async function printHtml(
  printer: LabPrinter | null,
  kind: JobKind,
  html: string,
  copies = 1,
): Promise<PrintOutcome> {
  if (!printer || printer.connection === "browser") {
    for (let i = 0; i < copies; i++) await printDocument(html);
    return { queued: false, warnings: [] };
  }
  await queuePrintJob(printer, kind, html, copies);
  return { queued: true, warnings: [] };
}

/** Tube label: ZPL with a Code 128 barcode, or HTML for driver printers. */
export async function printTubeLabel(
  printer: LabPrinter | null,
  label: TubeLabel,
  lang: DocLang,
  copies = 1,
): Promise<PrintOutcome> {
  if (printer && printer.language === "zpl") {
    const nameBitmap = printableWithPrinterFont(label.patientName)
      ? null
      : renderTextBitmap(label.patientName, {
          heightDots: Math.round((3.4 * printer.dpi) / 25.4),
          maxWidthDots: Math.round(((printer.label_width_mm - 13) * printer.dpi) / 25.4),
          bold: true,
          rtl: /[֐-ࣿ]/.test(label.patientName),
        });
    const res = tubeLabelZpl(label, printer, nameBitmap);
    await queuePrintJob(printer, "tube_label", toBase64(res.zpl), copies);
    return { queued: true, warnings: res.warnings };
  }
  const w = printer?.label_width_mm ?? 50;
  const h = printer?.label_height_mm ?? 25;
  const html = buildDocument({
    title: label.sampleCode,
    lang,
    page: `${w}mm ${h}mm`,
    margin: "1.5mm",
    css: `body{font-size:7.5pt;line-height:1.15}.n{font-weight:700;font-size:9pt}.u{float:inline-end;border:0.3mm solid #000;padding:0 1mm;font-weight:700}`,
    body: `${label.urgent ? `<span class="u">${escapeHtml(label.urgentText)}</span>` : ""}<div class="n">${escapeHtml(label.patientName)}</div>
<div>${escapeHtml(label.identityLine)}</div>
<div class="ltr"><b>${escapeHtml(label.sampleCode)}</b> · ${escapeHtml(label.collectedLine)}</div>
<div>${escapeHtml([label.tubeLine, label.testsLine].filter(Boolean).join(" · "))}</div>`,
  });
  return printHtml(printer, "tube_label", html, copies);
}

/** A ticket (waiting number, sample receipt): raster ESC/POS, or HTML. */
export async function printTicket(
  printer: LabPrinter | null,
  kind: "ticket" | "receipt",
  blocks: TicketBlock[],
  lang: DocLang,
  title: string,
): Promise<PrintOutcome> {
  if (printer && printer.language === "escpos") {
    const width = ticketWidthDots(printer.label_width_mm <= 60 ? 58 : 80);
    const image = await renderTicket(blocks, width, lang === "ar");
    await queuePrintJob(printer, kind, toBase64(ticketBytes(image)));
    return { queued: true, warnings: [] };
  }
  const paper = printer?.label_width_mm ?? 80;
  const body = blocks
    .map((b) => {
      if (b.type === "rule") return "<hr/>";
      if (b.type === "space") return `<div style="height:${b.size ?? 12}px"></div>`;
      if (b.type === "qr") return "";
      if (b.type === "big") return `<div class="big">${escapeHtml(b.text)}</div>`;
      const align = b.align === "center" ? "center" : b.align === "end" ? "end" : "start";
      return `<div style="text-align:${align};${b.bold ? "font-weight:700;" : ""}">${escapeHtml(b.text)}</div>`;
    })
    .join("\n");
  const html = buildDocument({
    title,
    lang,
    page: `${paper}mm auto`,
    margin: "3mm",
    css: "body{font-size:10pt}hr{border:0;border-top:0.3mm dashed #000}.big{font-size:40pt;font-weight:700;text-align:center}",
    body,
  });
  return printHtml(printer, kind, html);
}

/** Test page of a printer. */
export async function printTest(
  printer: LabPrinter,
  title: string,
  when: string,
  lang: DocLang,
): Promise<PrintOutcome> {
  if (printer.language === "zpl") {
    await queuePrintJob(printer, "test", toBase64(testLabelZpl(printer, title, when)));
    return { queued: true, warnings: [] };
  }
  if (printer.language === "escpos") {
    return printTicket(
      printer,
      "ticket",
      [
        { type: "text", text: title, bold: true, align: "center" },
        { type: "rule" },
        { type: "text", text: when, align: "center" },
      ],
      lang,
      title,
    );
  }
  const html = buildDocument({
    title,
    lang,
    body: `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(when)}</p>`,
  });
  return printHtml(printer, "test", html);
}

/** The default active printer of a kind, else the first active one. */
export function pickPrinter(printers: LabPrinter[], kind: LabPrinter["kind"]): LabPrinter | null {
  const list = printers.filter((p) => p.active && p.kind === kind);
  return list.find((p) => p.is_default) ?? list[0] ?? null;
}

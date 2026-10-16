// Tube labels in ZPL II for Zebra-compatible thermal printers (docs/
// LABORATOIRE-PLAN.md, L5). The sample code is a native Code 128 barcode, as
// analyzers and their scanners expect; the narrowest bar is chosen as wide as
// the label allows. Text in Latin script uses the printer's font; any other
// script (Arabic) must come as a bitmap rendered by the browser.
import { toZplGraphic, type Bitmap } from "./raster";

export type LabelPrinter = { label_width_mm: number; label_height_mm: number; dpi: number };

export type TubeLabel = {
  sampleCode: string;
  patientName: string;
  /** "12/04/1985 · F" — already formatted for the reader. */
  identityLine: string;
  /** "GLU CREA TSH" */
  testsLine: string;
  /** "EDTA", "Sec"… */
  tubeLine: string;
  urgent: boolean;
  /** Short urgency mark in the printer's Latin font ("URG"). */
  urgentText: string;
  /** "16/10/2026 08:15" */
  collectedLine: string;
};

export type ZplResult = {
  zpl: string;
  /** Width of the narrowest bar in millimetres (0.19 mm or more reads well). */
  moduleMm: number;
  warnings: ("barcode_narrow" | "barcode_too_long")[];
};

const LATIN = /^[ -ɏ·–—’]*$/;

/** True when the printer's own font can print the text (Latin script only). */
export function printableWithPrinterFont(text: string): boolean {
  return LATIN.test(text);
}

/**
 * Text field: ^FH lets "_" introduce a hex byte, so that "^" and "~" in a
 * name cannot be read as ZPL commands.
 */
export function zplField(text: string): string {
  let out = "";
  for (const ch of text) {
    if (ch === "^" || ch === "~" || ch === "_" || ch === "\\") {
      out += `_${ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`;
    } else if (ch.charCodeAt(0) < 0x20) {
      out += " ";
    } else {
      out += ch;
    }
  }
  return `^FH_^FD${out}^FS`;
}

/** Number of modules of a Code 128 barcode (subset B, worst case) with quiet zones. */
export function code128Modules(text: string): number {
  return 11 * (text.length + 2) + 13 + 20;
}

/**
 * Tube label. `nameBitmap`: the patient's name rendered by the browser when
 * the printer font cannot print it (see printableWithPrinterFont).
 */
export function tubeLabelZpl(
  label: TubeLabel,
  printer: LabelPrinter,
  nameBitmap?: Bitmap | null,
): ZplResult {
  const dpmm = printer.dpi / 25.4;
  const W = Math.round(printer.label_width_mm * dpmm);
  const H = Math.round(printer.label_height_mm * dpmm);
  const mm = (v: number) => Math.round(v * dpmm);
  const margin = mm(2);
  const warnings: ZplResult["warnings"] = [];

  const font = (hMm: number) => `^A0N,${mm(hMm)},${mm(hMm * 0.85)}`;
  const lines: string[] = [
    "^XA",
    "^CI28", // UTF-8
    `^PW${W}`,
    `^LL${H}`,
    "^LH0,0",
  ];

  // Patient name (top), urgency flag on the right.
  if (nameBitmap) {
    lines.push(`^FO${margin},${mm(1.2)}${toZplGraphic(nameBitmap)}^FS`);
  } else {
    lines.push(
      `^FO${margin},${mm(1.5)}${font(3.2)}^FB${W - margin * 2 - mm(9)},1,0,L${zplField(label.patientName)}`,
    );
  }
  if (label.urgent) {
    lines.push(`^FO${W - margin - mm(8)},${mm(1.2)}^GB${mm(8)},${mm(3.8)},${mm(3.8)}^FS`);
    lines.push(`^FO${W - margin - mm(7.4)},${mm(1.6)}^FR${font(3)}${zplField(label.urgentText)}`);
  }
  lines.push(
    `^FO${margin},${mm(5.3)}${font(2.6)}^FB${W - margin * 2},1,0,L${zplField(label.identityLine)}`,
  );

  // Barcode: the widest module that fits, at least one dot.
  const available = W - margin * 2;
  const modules = code128Modules(label.sampleCode);
  const module = Math.max(1, Math.min(3, Math.floor(available / modules)));
  if (modules > available) warnings.push("barcode_too_long");
  const moduleMm = module / dpmm;
  if (moduleMm < 0.19) warnings.push("barcode_narrow");
  const barTop = mm(8.6);
  const barH = Math.max(mm(5), Math.min(mm(8), H - barTop - mm(7.5)));
  const barWidth = modules * module;
  const barX = margin + Math.max(0, Math.floor((available - barWidth) / 2)) + 10 * module;
  lines.push(`^BY${module},3,${barH}`);
  lines.push(`^FO${barX},${barTop}^BCN,${barH},N,N,N,A${zplField(label.sampleCode)}`);

  // Sample code in clear, collection time, tube and tests.
  const codeTop = barTop + barH + mm(0.8);
  lines.push(`^FO${margin},${codeTop}${font(2.6)}${zplField(label.sampleCode)}`);
  lines.push(
    `^FO${margin},${codeTop}${font(2.2)}^FB${W - margin * 2},1,0,R${zplField(label.collectedLine)}`,
  );
  const bottomTop = Math.min(H - mm(3), codeTop + mm(3.2));
  const bottom = [label.tubeLine, label.testsLine].filter(Boolean).join(" · ");
  lines.push(`^FO${margin},${bottomTop}${font(2.2)}^FB${W - margin * 2},1,0,L${zplField(bottom)}`);

  lines.push("^PQ1,0,1,Y", "^XZ");
  return { zpl: lines.join("\n"), moduleMm, warnings };
}

/** A small label to check that a printer answers (printer page « Essai »). */
export function testLabelZpl(printer: LabelPrinter, title: string, when: string): string {
  const dpmm = printer.dpi / 25.4;
  const W = Math.round(printer.label_width_mm * dpmm);
  const H = Math.round(printer.label_height_mm * dpmm);
  const m = Math.round(2 * dpmm);
  return [
    "^XA",
    "^CI28",
    `^PW${W}`,
    `^LL${H}`,
    `^FO${m},${m}^GB${W - 2 * m},${H - 2 * m},2^FS`,
    `^FO${m * 2},${m * 2}^A0N,${Math.round(3.5 * dpmm)},${Math.round(3 * dpmm)}${zplField(title)}`,
    `^FO${m * 2},${Math.round(H / 2)}^A0N,${Math.round(2.6 * dpmm)},${Math.round(2.2 * dpmm)}${zplField(when)}`,
    "^XZ",
  ].join("\n");
}

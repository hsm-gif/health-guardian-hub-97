// Tickets for ESC/POS printers (58 or 80 mm), docs/LABORATOIRE-PLAN.md L5.
// The whole ticket is drawn by the browser (render-text.ts), so Arabic,
// French and English print alike whatever the printer's code pages, then sent
// as a raster image followed by a paper cut.
import { toEscPosRaster, type Bitmap } from "./raster";

export const ESC = 0x1b;
export const GS = 0x1d;

/** Printable width in dots of a ticket printer (203 dpi heads). */
export function ticketWidthDots(paperMm: 58 | 80): number {
  return paperMm === 58 ? 384 : 576;
}

/**
 * Bytes of a ticket: reset, centred raster image, feed and partial cut.
 * `cashDrawer` also opens the drawer connected to the printer (receipts).
 */
export function ticketBytes(
  image: Bitmap,
  opts: { cut?: boolean; feedLines?: number; cashDrawer?: boolean } = {},
): Uint8Array {
  const parts: number[] = [ESC, 0x40, ESC, 0x61, 0x01]; // initialise, centre
  for (const v of toEscPosRaster(image)) parts.push(v);
  parts.push(ESC, 0x64, Math.max(0, Math.min(10, opts.feedLines ?? 4))); // feed n lines
  if (opts.cashDrawer) parts.push(ESC, 0x70, 0x00, 0x19, 0xfa);
  if (opts.cut !== false) parts.push(GS, 0x56, 0x42, 0x00); // partial cut after feeding
  return Uint8Array.from(parts);
}

/** Base64 of raw bytes, for lab_print_jobs.payload. */
export function toBase64(bytes: Uint8Array | string): string {
  const raw = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  let bin = "";
  for (const b of raw) bin += String.fromCharCode(b);
  return btoa(bin);
}

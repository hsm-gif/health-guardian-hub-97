// Browser rendering of what thermal printers cannot draw themselves: Arabic
// names on ZPL labels, and whole tickets for ESC/POS printers. The canvas
// shapes and orders Arabic correctly; the result becomes a 1-bit bitmap
// (raster.ts). Browser only.
import QRCode from "qrcode";
import { fromRgba, trim, type Bitmap } from "./raster";

const FONT_STACK = '"DM Sans", "Noto Sans Arabic", Tahoma, Arial, sans-serif';

function canvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}

function toBitmap(c: HTMLCanvasElement): Bitmap {
  const ctx = c.getContext("2d")!;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  return fromRgba(c.width, c.height, img.data);
}

/** One line of text, at most maxWidth dots wide (shrunk to fit), trimmed. */
export function renderTextBitmap(
  text: string,
  opts: { heightDots: number; maxWidthDots: number; bold?: boolean; rtl?: boolean },
): Bitmap {
  const c = canvas(opts.maxWidthDots, Math.ceil(opts.heightDots * 1.5));
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  let px = opts.heightDots;
  const font = () => `${opts.bold ? 700 : 400} ${px}px ${FONT_STACK}`;
  ctx.font = font();
  while (px > 8 && ctx.measureText(text).width > opts.maxWidthDots) {
    px -= 1;
    ctx.font = font();
  }
  ctx.fillStyle = "#000";
  ctx.textBaseline = "top";
  ctx.direction = opts.rtl ? "rtl" : "ltr";
  ctx.textAlign = opts.rtl ? "right" : "left";
  ctx.fillText(text, opts.rtl ? c.width : 0, Math.round(px * 0.1));
  return trim(toBitmap(c));
}

export type TicketBlock =
  | {
      type: "text";
      text: string;
      size?: number;
      bold?: boolean;
      align?: "start" | "center" | "end";
    }
  | { type: "big"; text: string }
  | { type: "rule" }
  | { type: "qr"; value: string; size?: number }
  | { type: "space"; size?: number };

/** A whole ticket, `width` dots wide (384 for 58 mm, 576 for 80 mm). */
export async function renderTicket(
  blocks: TicketBlock[],
  width: number,
  rtl: boolean,
): Promise<Bitmap> {
  const c = canvas(width, 3000);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#000";
  ctx.textBaseline = "top";
  ctx.direction = rtl ? "rtl" : "ltr";
  const margin = 8;
  let y = 4;

  const wrap = (text: string, maxWidth: number): string[] => {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = w;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };

  for (const b of blocks) {
    if (b.type === "space") {
      y += b.size ?? 12;
    } else if (b.type === "rule") {
      ctx.fillRect(margin, y + 6, width - margin * 2, 2);
      y += 16;
    } else if (b.type === "qr") {
      const size = b.size ?? 160;
      const q = canvas(size, size);
      await QRCode.toCanvas(q, b.value, { margin: 0, width: size, errorCorrectionLevel: "M" });
      ctx.drawImage(q, Math.round((width - size) / 2), y);
      y += size + 8;
    } else {
      const big = b.type === "big";
      const size = big ? 96 : (b.size ?? 26);
      ctx.font = `${big || (b.type === "text" && b.bold) ? 700 : 400} ${size}px ${FONT_STACK}`;
      const align = big ? "center" : (b.align ?? "start");
      ctx.textAlign = align === "center" ? "center" : align;
      const x =
        align === "center" ? width / 2 : (align === "start") !== rtl ? margin : width - margin;
      for (const line of wrap(b.text, width - margin * 2)) {
        ctx.fillText(line, x, y);
        y += Math.round(size * 1.25);
      }
    }
  }
  const out = canvas(width, Math.min(y + 8, c.height));
  out.getContext("2d")!.drawImage(c, 0, 0);
  return toBitmap(out);
}

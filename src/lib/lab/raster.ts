// One-bit bitmaps for thermal printers. Printer fonts (ZPL, ESC/POS) cannot
// shape or reverse Arabic, so text the printer cannot draw is rendered by the
// browser (render-text.ts) and sent as an image: ^GFA for ZPL, GS v 0 for
// ESC/POS. Pure functions, tested in tests/unit/lab.test.mjs.

/** Row-major, 1 bit per dot (1 = black), each row padded to whole bytes. */
export type Bitmap = { width: number; height: number; data: Uint8Array };

export function bytesPerRow(width: number): number {
  return Math.ceil(width / 8);
}

export function emptyBitmap(width: number, height: number): Bitmap {
  return { width, height, data: new Uint8Array(bytesPerRow(width) * height) };
}

export function setDot(b: Bitmap, x: number, y: number): void {
  if (x < 0 || y < 0 || x >= b.width || y >= b.height) return;
  b.data[y * bytesPerRow(b.width) + (x >> 3)] |= 0x80 >> (x & 7);
}

export function getDot(b: Bitmap, x: number, y: number): boolean {
  return (b.data[y * bytesPerRow(b.width) + (x >> 3)] & (0x80 >> (x & 7))) !== 0;
}

/**
 * Bitmap from RGBA pixels (canvas ImageData): a dot is black when the pixel
 * is darker than the threshold, transparent pixels count as white.
 */
export function fromRgba(
  width: number,
  height: number,
  rgba: Uint8ClampedArray | Uint8Array,
  threshold = 160,
): Bitmap {
  const b = emptyBitmap(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3] / 255;
      const lum = (0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]) * a + 255 * (1 - a);
      if (lum < threshold) setDot(b, x, y);
    }
  }
  return b;
}

/** Removes empty columns on both sides and empty rows at the bottom. */
export function trim(b: Bitmap): Bitmap {
  let left = b.width;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      if (getDot(b, x, y)) {
        if (x < left) left = x;
        if (x > right) right = x;
        bottom = y;
      }
    }
  }
  if (right < 0) return emptyBitmap(1, 1);
  const out = emptyBitmap(right - left + 1, bottom + 1);
  for (let y = 0; y <= bottom; y++) {
    for (let x = left; x <= right; x++) if (getDot(b, x, y)) setDot(out, x - left, y);
  }
  return out;
}

function hex(data: Uint8Array): string {
  let s = "";
  for (const v of data) s += v.toString(16).toUpperCase().padStart(2, "0");
  return s;
}

/** ZPL graphic field: "^GFA,total,total,bytesPerRow,HEX". */
export function toZplGraphic(b: Bitmap): string {
  const total = b.data.length;
  return `^GFA,${total},${total},${bytesPerRow(b.width)},${hex(b.data)}`;
}

/**
 * ESC/POS raster image (GS v 0), cut in bands of at most 255 rows so that
 * older printers accept it.
 */
export function toEscPosRaster(b: Bitmap): Uint8Array {
  const row = bytesPerRow(b.width);
  const parts: number[] = [];
  for (let y0 = 0; y0 < b.height; y0 += 255) {
    const h = Math.min(255, b.height - y0);
    parts.push(0x1d, 0x76, 0x30, 0x00, row & 0xff, (row >> 8) & 0xff, h & 0xff, (h >> 8) & 0xff);
    const band = b.data.subarray(y0 * row, (y0 + h) * row);
    for (const v of band) parts.push(v);
  }
  return Uint8Array.from(parts);
}

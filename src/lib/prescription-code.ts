// Code of a signed prescription line, as read by the pharmacist: either the
// raw code (typed, or sent by a USB scanner) or the verification link printed
// in the QR code (.../verify-prescription/<code>).
export function prescriptionCodeFrom(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const fromUrl = text.match(/verify-prescription\/([^/?#\s]+)/);
  const code = fromUrl ? decodeURIComponent(fromUrl[1]) : text;
  return /^[A-Za-z0-9_-]{6,128}$/.test(code) ? code : null;
}

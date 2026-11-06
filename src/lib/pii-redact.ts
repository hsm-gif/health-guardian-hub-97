// Removes direct identifiers from free text before it leaves the platform
// (e.g. to an external AI provider). Loi 18-07: health data sent abroad must be
// minimised; clinical meaning (doses, values, dates) is kept.
//
// Not a full de-identification: names written in free text are only removed
// when the caller passes them in `knownNames`.

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Algerian numbers: +213 / 00213 / 0 followed by a mobile (5,6,7) or landline
// (2,3,4) prefix and 8 digits, with optional spaces, dots or dashes.
const PHONE_DZ =
  /(?:\+|00)213[\s.-]?\(?0?\)?[\s.-]?[2-7](?:[\s.-]?\d){8}|\b0[2-7](?:[\s.-]?\d){8}\b/g;
// Other international numbers (+CC …), at least 8 digits.
const PHONE_INTL = /\+\d{1,3}(?:[\s.-]?\d){7,12}/g;
// National identification number (NIN, 18 digits) and long identifiers such as
// Chifa / social security numbers (12+ consecutive digits).
const LONG_ID = /\b\d{12,20}\b/g;

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function redactPII(
  text: string | null | undefined,
  knownNames: Array<string | null | undefined> = [],
): string {
  if (!text) return "";
  let out = text
    .replace(EMAIL, "[email]")
    .replace(PHONE_DZ, "[téléphone]")
    .replace(PHONE_INTL, "[téléphone]")
    .replace(LONG_ID, "[identifiant]");
  for (const name of knownNames) {
    for (const part of (name ?? "").split(/\s+/)) {
      if (part.length < 3) continue;
      out = out.replace(
        new RegExp(`(?<![\\p{L}])${escapeRegExp(part)}(?![\\p{L}])`, "giu"),
        "[nom]",
      );
    }
  }
  return out;
}

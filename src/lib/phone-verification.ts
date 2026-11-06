// Pure helpers of the phone verification (docs/PLAN-PERFECTIONNEMENT.md, P1 / S10),
// shared by the server functions and the unit tests.

export const CODE_TTL_MINUTES = 10;
export const MAX_CODE_ATTEMPTS = 5;

/** Six random digits, from the Web Crypto generator (never Math.random). */
export function newPhoneCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return n.toString().padStart(6, "0");
}

/** SHA-256 of the code bound to the account and the number: a stored hash is useless elsewhere. */
export async function hashPhoneCode(userId: string, phone: string, code: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${userId}:${phone}:${code}`),
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Spellings under which a verified number (E.164, +213…) may be stored on a
 * record typed by a clinic: +213661…, 213661…, 0661…, and the profile's own
 * spelling. Only exact spellings of the same number, never a partial match.
 */
export function phoneVariants(e164: string, asTyped?: string | null): string[] {
  const national = e164.replace(/^\+213/, "");
  const set = new Set([e164, e164.slice(1), `0${national}`, `00213${national}`]);
  const typed = asTyped?.trim();
  if (typed) set.add(typed);
  return [...set];
}

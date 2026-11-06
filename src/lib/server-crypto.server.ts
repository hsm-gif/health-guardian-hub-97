// Server-only AES-256-GCM helpers, shared across payment/calendar/etc. secrets.
async function getKey(): Promise<CryptoKey> {
  // Dedicated encryption key only. We used to fall back to SUPABASE_SERVICE_ROLE_KEY
  // for bootstrap; that coupled at-rest secret encryption to the DB admin key
  // (rotation of one broke the other). PAYMENT_ENCRYPTION_KEY must be set.
  const raw = process.env.PAYMENT_ENCRYPTION_KEY ?? process.env.APP_SECRETS_KEY ?? "";
  if (!raw) {
    throw new Error("Aucune clé de chiffrement disponible : configurer PAYMENT_ENCRYPTION_KEY.");
  }
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptSecret(plain: string): Promise<string> {
  const key = await getKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plain),
  );
  const out = new Uint8Array(iv.byteLength + enc.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(enc), iv.byteLength);
  return Buffer.from(out).toString("base64");
}

export async function decryptSecret(b64: string): Promise<string> {
  const key = await getKey();
  const all = Buffer.from(b64, "base64");
  const iv = all.subarray(0, 12);
  const data = all.subarray(12);
  const dec = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
  return new TextDecoder().decode(dec);
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

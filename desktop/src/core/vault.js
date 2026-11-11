// Local encryption vault.
// A random 256-bit data key encrypts every record stored on disk (AES-256-GCM).
// The data key itself is stored wrapped:
//   - by a key derived from the user's password (scrypt) → offline unlock;
//   - optionally by the OS keychain (Electron safeStorage / Windows DPAPI).
// The plaintext data key only lives in memory while the session is unlocked.
"use strict";

const crypto = require("node:crypto");

// Cost of the password derivation, by name (stored next to the vault so a
// vault made with an older cost still opens, then is wrapped again with the
// current one). "scrypt-n15" is the cost of the first versions; "scrypt-n17"
// follows the OWASP recommendation for scrypt (N = 2^17, r = 8, p = 1): a
// stolen disk costs four times more per password tried.
const KDFS = {
  "scrypt-n15": { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 },
  "scrypt-n17": { N: 1 << 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
};
const LEGACY_KDF = "scrypt-n15";
const CURRENT_KDF = "scrypt-n17";
const KEY_LEN = 32;

function deriveKey(password, salt, kdf = LEGACY_KDF) {
  const params = KDFS[kdf];
  if (!params) throw new Error("UNKNOWN_KDF");
  return crypto.scryptSync(String(password).normalize("NFKC"), salt, KEY_LEN, params);
}

/** AES-256-GCM: returns base64(iv | tag | ciphertext). */
function encrypt(key, plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(Buffer.from(plaintext, "utf8")), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

function decrypt(key, b64) {
  const all = Buffer.from(b64, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, all.subarray(0, 12));
  decipher.setAuthTag(all.subarray(12, 28));
  return Buffer.concat([decipher.update(all.subarray(28)), decipher.final()]).toString("utf8");
}

function wrap(dataKey, password, kdf) {
  const salt = crypto.randomBytes(16);
  return {
    salt: salt.toString("base64"),
    wrappedKey: encrypt(deriveKey(password, salt, kdf), dataKey.toString("base64")),
    kdf,
  };
}

/**
 * Creates a new vault for `password`. Returns the in-memory data key and the
 * material to persist (never contains the plaintext key or password).
 */
function createVault(password, kdf = CURRENT_KDF) {
  const dataKey = crypto.randomBytes(KEY_LEN);
  return { dataKey, persisted: wrap(dataKey, password, kdf) };
}

/** Unwraps the data key with the password. Throws on a wrong password. */
function openVault(password, persisted) {
  const kek = deriveKey(
    password,
    Buffer.from(persisted.salt, "base64"),
    persisted.kdf || LEGACY_KDF,
  );
  try {
    return Buffer.from(decrypt(kek, persisted.wrappedKey), "base64");
  } catch {
    throw new Error("INVALID_PASSWORD");
  }
}

/** Re-wraps an open data key with a password (password change, stronger derivation). */
function rewrapVault(dataKey, newPassword, kdf = CURRENT_KDF) {
  return wrap(dataKey, newPassword, kdf);
}

/** True when the vault was wrapped with an older, cheaper derivation. */
function needsRewrap(persisted) {
  return (persisted.kdf || LEGACY_KDF) !== CURRENT_KDF;
}

module.exports = {
  encrypt,
  decrypt,
  createVault,
  openVault,
  rewrapVault,
  needsRewrap,
  CURRENT_KDF,
  LEGACY_KDF,
};

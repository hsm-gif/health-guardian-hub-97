// Local encryption vault.
// A random 256-bit data key encrypts every record stored on disk (AES-256-GCM).
// The data key itself is stored wrapped:
//   - by a key derived from the user's password (scrypt) → offline unlock;
//   - optionally by the OS keychain (Electron safeStorage / Windows DPAPI).
// The plaintext data key only lives in memory while the session is unlocked.
"use strict";

const crypto = require("node:crypto");

const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LEN = 32;

function deriveKey(password, salt) {
  return crypto.scryptSync(String(password).normalize("NFKC"), salt, KEY_LEN, SCRYPT);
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

/**
 * Creates a new vault for `password`. Returns the in-memory data key and the
 * material to persist (never contains the plaintext key or password).
 */
function createVault(password) {
  const dataKey = crypto.randomBytes(KEY_LEN);
  const salt = crypto.randomBytes(16);
  const wrapped = encrypt(deriveKey(password, salt), dataKey.toString("base64"));
  return { dataKey, persisted: { salt: salt.toString("base64"), wrappedKey: wrapped } };
}

/** Unwraps the data key with the password. Throws on a wrong password. */
function openVault(password, persisted) {
  const kek = deriveKey(password, Buffer.from(persisted.salt, "base64"));
  try {
    return Buffer.from(decrypt(kek, persisted.wrappedKey), "base64");
  } catch {
    throw new Error("INVALID_PASSWORD");
  }
}

/** Re-wraps an open data key with a new password (password change). */
function rewrapVault(dataKey, newPassword) {
  const salt = crypto.randomBytes(16);
  return {
    salt: salt.toString("base64"),
    wrappedKey: encrypt(deriveKey(newPassword, salt), dataKey.toString("base64")),
  };
}

module.exports = { encrypt, decrypt, createVault, openVault, rewrapVault };

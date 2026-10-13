// Local database (PGlite = PostgreSQL compiled to WebAssembly, persisted on disk).
// Medical content is stored encrypted in `records.payload`; only technical
// metadata (table name, id, timestamps) is in clear text.
"use strict";

const { encrypt, decrypt } = require("./vault");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS device (
  id            text PRIMARY KEY DEFAULT 'this',
  device_id     text NOT NULL,
  user_id       text NOT NULL,
  email         text NOT NULL,
  roles         text[] NOT NULL DEFAULT '{}',
  full_name     text,
  vault_salt    text NOT NULL,
  vault_key     text NOT NULL,
  session_blob  text,
  verified_at   timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS records (
  tbl         text NOT NULL,
  id          text NOT NULL,
  updated_at  timestamptz,
  synced_at   timestamptz NOT NULL DEFAULT now(),
  payload     text NOT NULL,
  PRIMARY KEY (tbl, id)
);
CREATE TABLE IF NOT EXISTS outbox (
  seq         bigserial PRIMARY KEY,
  tbl         text NOT NULL,
  op          text NOT NULL CHECK (op IN ('insert', 'update')),
  record_id   text NOT NULL,
  payload     text NOT NULL,
  status      text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'error')),
  error       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sync_state (
  tbl         text PRIMARY KEY,
  last_sync   timestamptz,
  cursor      text,
  row_count   integer NOT NULL DEFAULT 0
);
`;

class LocalStore {
  /** @param {string|undefined} dataDir directory for the database; undefined = in-memory (tests) */
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.db = null;
    this.key = null; // data key, set by unlock()
  }

  async open() {
    const { PGlite } = await import("@electric-sql/pglite");
    this.db = this.dataDir ? new PGlite(this.dataDir) : new PGlite();
    await this.db.exec(SCHEMA);
    return this;
  }

  async close() {
    this.lock();
    if (this.db) await this.db.close();
    this.db = null;
  }

  unlock(dataKey) {
    this.key = dataKey;
  }

  lock() {
    if (this.key) this.key.fill(0);
    this.key = null;
  }

  get unlocked() {
    return this.key !== null;
  }

  #requireKey() {
    if (!this.key) throw new Error("LOCKED");
    return this.key;
  }

  // ---------- device ----------
  async getDevice() {
    const { rows } = await this.db.query("SELECT * FROM device WHERE id = 'this'");
    return rows[0] ?? null;
  }

  async saveDevice(d) {
    await this.db.query(
      `INSERT INTO device (id, device_id, user_id, email, roles, full_name, vault_salt, vault_key, session_blob, verified_at)
       VALUES ('this', $1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (id) DO UPDATE SET
         device_id = EXCLUDED.device_id, user_id = EXCLUDED.user_id, email = EXCLUDED.email,
         roles = EXCLUDED.roles, full_name = EXCLUDED.full_name, vault_salt = EXCLUDED.vault_salt,
         vault_key = EXCLUDED.vault_key, session_blob = EXCLUDED.session_blob, verified_at = EXCLUDED.verified_at`,
      [d.device_id, d.user_id, d.email, d.roles, d.full_name ?? null, d.vault_salt, d.vault_key, d.session_blob ?? null, d.verified_at],
    );
  }

  async updateDevice(patch) {
    const allowed = ["roles", "full_name", "session_blob", "verified_at", "vault_salt", "vault_key"];
    const keys = Object.keys(patch).filter((k) => allowed.includes(k));
    if (!keys.length) return;
    const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(", ");
    await this.db.query(`UPDATE device SET ${sets} WHERE id = 'this'`, keys.map((k) => patch[k]));
  }

  /** Removes every local trace (logout from this device, remote wipe). */
  async wipe() {
    this.lock();
    await this.db.exec("DELETE FROM records; DELETE FROM outbox; DELETE FROM sync_state; DELETE FROM device;");
  }

  // ---------- records ----------
  async upsertRecords(tbl, rows) {
    const key = this.#requireKey();
    for (const row of rows) {
      await this.db.query(
        `INSERT INTO records (tbl, id, updated_at, payload, synced_at) VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (tbl, id) DO UPDATE SET updated_at = EXCLUDED.updated_at, payload = EXCLUDED.payload, synced_at = now()`,
        [tbl, String(row.id), row.updated_at ?? row.created_at ?? null, encrypt(key, JSON.stringify(row))],
      );
    }
  }

  /** Replaces a whole table (full refresh for tables without updated_at). */
  async replaceTable(tbl, rows) {
    await this.db.query("DELETE FROM records WHERE tbl = $1", [tbl]);
    await this.upsertRecords(tbl, rows);
  }

  async listRecords(tbl) {
    const key = this.#requireKey();
    const { rows } = await this.db.query(
      "SELECT payload FROM records WHERE tbl = $1 ORDER BY updated_at DESC NULLS LAST",
      [tbl],
    );
    return rows.map((r) => JSON.parse(decrypt(key, r.payload)));
  }

  async getRecord(tbl, id) {
    const key = this.#requireKey();
    const { rows } = await this.db.query("SELECT payload FROM records WHERE tbl = $1 AND id = $2", [tbl, String(id)]);
    return rows[0] ? JSON.parse(decrypt(key, rows[0].payload)) : null;
  }

  async counts() {
    const { rows } = await this.db.query("SELECT tbl, count(*)::int AS n FROM records GROUP BY tbl");
    return Object.fromEntries(rows.map((r) => [r.tbl, r.n]));
  }

  // ---------- outbox ----------
  /** Saves a local change: visible immediately, sent to the server later. */
  async queueChange(tbl, op, row) {
    const key = this.#requireKey();
    await this.upsertRecords(tbl, [{ ...row, _pending: true }]);
    await this.db.query(
      "INSERT INTO outbox (tbl, op, record_id, payload) VALUES ($1, $2, $3, $4)",
      [tbl, op, String(row.id), encrypt(key, JSON.stringify(row))],
    );
  }

  async pendingChanges() {
    const key = this.#requireKey();
    const { rows } = await this.db.query("SELECT * FROM outbox ORDER BY seq");
    return rows.map((r) => ({ ...r, row: JSON.parse(decrypt(key, r.payload)) }));
  }

  async pendingCount() {
    const { rows } = await this.db.query("SELECT count(*)::int AS n FROM outbox");
    return rows[0].n;
  }

  async markChangeDone(seq) {
    await this.db.query("DELETE FROM outbox WHERE seq = $1", [seq]);
  }

  async markChangeError(seq, message) {
    await this.db.query("UPDATE outbox SET status = 'error', error = $2 WHERE seq = $1", [seq, String(message).slice(0, 500)]);
  }

  // ---------- sync state ----------
  async getSyncState(tbl) {
    const { rows } = await this.db.query("SELECT * FROM sync_state WHERE tbl = $1", [tbl]);
    return rows[0] ?? null;
  }

  async setSyncState(tbl, lastSync, rowCount) {
    await this.db.query(
      `INSERT INTO sync_state (tbl, last_sync, row_count) VALUES ($1, $2, $3)
       ON CONFLICT (tbl) DO UPDATE SET last_sync = EXCLUDED.last_sync, row_count = EXCLUDED.row_count`,
      [tbl, lastSync, rowCount],
    );
  }

  async allSyncStates() {
    const { rows } = await this.db.query("SELECT * FROM sync_state ORDER BY tbl");
    return rows;
  }
}

module.exports = { LocalStore };

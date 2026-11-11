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
-- Hardening (docs/PLAN-RENFORCEMENT.md, R10 to R12): cost of the password
-- derivation, wrong passwords in a row, and the latest date seen (a clock set
-- back must not extend the offline period).
ALTER TABLE device ADD COLUMN IF NOT EXISTS vault_kdf text;
ALTER TABLE device ADD COLUMN IF NOT EXISTS failed_unlocks integer NOT NULL DEFAULT 0;
ALTER TABLE device ADD COLUMN IF NOT EXISTS locked_until timestamptz;
ALTER TABLE device ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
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
-- D7: version of the server row an update was made on, and the server row
-- kept when a conflict is detected (encrypted).
ALTER TABLE outbox ADD COLUMN IF NOT EXISTS base_updated_at timestamptz;
ALTER TABLE outbox ADD COLUMN IF NOT EXISTS server_payload text;
ALTER TABLE outbox DROP CONSTRAINT IF EXISTS outbox_status_check;
ALTER TABLE outbox ADD CONSTRAINT outbox_status_check CHECK (status IN ('pending', 'error', 'conflict'));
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
      `INSERT INTO device (id, device_id, user_id, email, roles, full_name, vault_salt, vault_key, session_blob, verified_at, vault_kdf, last_seen_at)
       VALUES ('this', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $9)
       ON CONFLICT (id) DO UPDATE SET
         device_id = EXCLUDED.device_id, user_id = EXCLUDED.user_id, email = EXCLUDED.email,
         roles = EXCLUDED.roles, full_name = EXCLUDED.full_name, vault_salt = EXCLUDED.vault_salt,
         vault_key = EXCLUDED.vault_key, session_blob = EXCLUDED.session_blob, verified_at = EXCLUDED.verified_at,
         vault_kdf = EXCLUDED.vault_kdf, last_seen_at = EXCLUDED.last_seen_at,
         failed_unlocks = 0, locked_until = NULL`,
      [
        d.device_id,
        d.user_id,
        d.email,
        d.roles,
        d.full_name ?? null,
        d.vault_salt,
        d.vault_key,
        d.session_blob ?? null,
        d.verified_at,
        d.vault_kdf ?? null,
      ],
    );
  }

  async updateDevice(patch) {
    const allowed = [
      "roles",
      "full_name",
      "session_blob",
      "verified_at",
      "vault_salt",
      "vault_key",
      "vault_kdf",
      "failed_unlocks",
      "locked_until",
      "last_seen_at",
    ];
    const keys = Object.keys(patch).filter((k) => allowed.includes(k));
    if (!keys.length) return;
    const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(", ");
    await this.db.query(
      `UPDATE device SET ${sets} WHERE id = 'this'`,
      keys.map((k) => patch[k]),
    );
  }

  /** Removes every local trace (logout from this device, remote wipe). */
  async wipe() {
    this.lock();
    await this.db.exec(
      "DELETE FROM records; DELETE FROM outbox; DELETE FROM sync_state; DELETE FROM device;",
    );
  }

  // ---------- records ----------
  async upsertRecords(tbl, rows) {
    const key = this.#requireKey();
    for (const row of rows) {
      await this.db.query(
        `INSERT INTO records (tbl, id, updated_at, payload, synced_at) VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (tbl, id) DO UPDATE SET updated_at = EXCLUDED.updated_at, payload = EXCLUDED.payload, synced_at = now()`,
        [
          tbl,
          String(row.id),
          row.updated_at ?? row.created_at ?? null,
          encrypt(key, JSON.stringify(row)),
        ],
      );
    }
  }

  /** Replaces a whole table (full refresh for tables without updated_at), keeping the ids in `keep`. */
  async replaceTable(tbl, rows, keep = new Set()) {
    await this.db.query("DELETE FROM records WHERE tbl = $1 AND NOT (id = ANY($2::text[]))", [
      tbl,
      [...keep],
    ]);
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
    const { rows } = await this.db.query("SELECT payload FROM records WHERE tbl = $1 AND id = $2", [
      tbl,
      String(id),
    ]);
    return rows[0] ? JSON.parse(decrypt(key, rows[0].payload)) : null;
  }

  async counts() {
    const { rows } = await this.db.query(
      "SELECT tbl, count(*)::int AS n FROM records GROUP BY tbl",
    );
    return Object.fromEntries(rows.map((r) => [r.tbl, r.n]));
  }

  // ---------- outbox ----------
  /**
   * Saves a local change: visible immediately, sent to the server later.
   * An update keeps the updated_at of the version it was made on (conflict
   * detection); successive changes of a record not sent yet are merged.
   */
  async queueChange(tbl, op, row) {
    const key = this.#requireKey();
    const id = String(row.id);
    const existing = await this.getRecord(tbl, id);
    if (op === "update" && !existing)
      throw Object.assign(new Error("NOT_FOUND"), { code: "NOT_FOUND" });
    const local = op === "update" ? { ...existing, ...row } : row;
    await this.upsertRecords(tbl, [{ ...local, _pending: true }]);

    const { rows: open } = await this.db.query(
      "SELECT seq, payload FROM outbox WHERE tbl = $1 AND record_id = $2 AND status <> 'conflict' ORDER BY seq DESC LIMIT 1",
      [tbl, id],
    );
    if (open[0]) {
      const merged = { ...JSON.parse(decrypt(key, open[0].payload)), ...row };
      await this.db.query(
        "UPDATE outbox SET payload = $2, status = 'pending', error = NULL WHERE seq = $1",
        [open[0].seq, encrypt(key, JSON.stringify(merged))],
      );
      return;
    }
    const base = op === "update" ? (existing.updated_at ?? null) : null;
    await this.db.query(
      "INSERT INTO outbox (tbl, op, record_id, payload, base_updated_at) VALUES ($1, $2, $3, $4, $5)",
      [tbl, op, id, encrypt(key, JSON.stringify(row)), base],
    );
  }

  async pendingChanges() {
    const key = this.#requireKey();
    const { rows } = await this.db.query("SELECT * FROM outbox ORDER BY seq");
    return rows.map(({ payload, server_payload, ...r }) => ({
      ...r,
      base_updated_at: r.base_updated_at ? new Date(r.base_updated_at).toISOString() : null,
      row: JSON.parse(decrypt(key, payload)),
      server: server_payload ? JSON.parse(decrypt(key, server_payload)) : null,
    }));
  }

  /** Ids of the records of a table with a change not sent yet. */
  async pendingIds(tbl) {
    const { rows } = await this.db.query("SELECT DISTINCT record_id FROM outbox WHERE tbl = $1", [
      tbl,
    ]);
    return new Set(rows.map((r) => r.record_id));
  }

  /** D7: the server row changed since the local edit; keep both for the user. */
  async markConflict(seq, serverRow) {
    const key = this.#requireKey();
    await this.db.query(
      "UPDATE outbox SET status = 'conflict', error = NULL, server_payload = $2 WHERE seq = $1",
      [seq, encrypt(key, JSON.stringify(serverRow))],
    );
  }

  /** D7, "keep mine": send the local version on top of the server version seen. */
  async retryOnTopOf(seq, serverUpdatedAt) {
    await this.db.query(
      "UPDATE outbox SET status = 'pending', error = NULL, server_payload = NULL, base_updated_at = $2 WHERE seq = $1",
      [seq, serverUpdatedAt ?? null],
    );
  }

  async pendingCount() {
    const { rows } = await this.db.query("SELECT count(*)::int AS n FROM outbox");
    return rows[0].n;
  }

  async markChangeDone(seq) {
    await this.db.query("DELETE FROM outbox WHERE seq = $1", [seq]);
  }

  async markChangeError(seq, message) {
    await this.db.query("UPDATE outbox SET status = 'error', error = $2 WHERE seq = $1", [
      seq,
      String(message).slice(0, 500),
    ]);
  }

  // ---------- sync state ----------
  async getSyncState(tbl) {
    const { rows } = await this.db.query("SELECT * FROM sync_state WHERE tbl = $1", [tbl]);
    return rows[0] ?? null;
  }

  /** `fullAt`: date of the last complete download of the table (kept when omitted). */
  async setSyncState(tbl, lastSync, rowCount, fullAt = null) {
    await this.db.query(
      `INSERT INTO sync_state (tbl, last_sync, row_count, cursor) VALUES ($1, $2, $3, $4)
       ON CONFLICT (tbl) DO UPDATE SET last_sync = EXCLUDED.last_sync, row_count = EXCLUDED.row_count,
         cursor = COALESCE(EXCLUDED.cursor, sync_state.cursor)`,
      [tbl, lastSync, rowCount, fullAt],
    );
  }

  async allSyncStates() {
    const { rows } = await this.db.query("SELECT * FROM sync_state ORDER BY tbl");
    return rows;
  }
}

module.exports = { LocalStore };

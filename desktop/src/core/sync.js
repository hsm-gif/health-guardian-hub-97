// Role-scoped synchronisation between Supabase and the local store.
// Server-side Row Level Security decides which rows the user receives: the
// desktop app never gets more than the web platform would show.
"use strict";

// The API returns at most 1 000 rows per request: tables are read by pages.
const PAGE_SIZE = 1000;
const MAX_ROWS = 50000;
// A table read incrementally is downloaded in full once a day: a record the
// server no longer shows (deleted, sharing withdrawn) then leaves this computer.
const FULL_REFRESH_MS = 24 * 60 * 60 * 1000;

/** Tables available offline, per role. `incremental` = has an updated_at column. */
const DATASETS = {
  doctor: [
    { tbl: "patients", incremental: true },
    { tbl: "appointments", incremental: true },
    { tbl: "visits", incremental: false },
    { tbl: "prescriptions", incremental: false },
    { tbl: "medical_history", incremental: false },
    { tbl: "teleconsultations", incremental: true },
    { tbl: "invoices", incremental: true },
  ],
  clinic_admin: [{ tbl: "clinic_inventory", incremental: true }],
  lab_technician: [
    { tbl: "lab_samples", incremental: true },
    { tbl: "lab_results", incremental: false },
  ],
  // The biologist reads the same samples and results; validation and
  // signature are done online.
  lab_biologist: [
    { tbl: "lab_samples", incremental: true },
    { tbl: "lab_results", incremental: false },
  ],
  supplier: [
    { tbl: "supplier_products", incremental: true },
    { tbl: "supplier_orders", incremental: true },
  ],
  patient: [
    { tbl: "appointments", incremental: true },
    { tbl: "prescriptions", incremental: false },
    { tbl: "lab_results", incremental: false },
    { tbl: "notifications", incremental: false },
  ],
};

/**
 * What a role may write while offline (D5): operations per table and the
 * column filled with the user's id on creation (null: ownership comes from a
 * parent row, e.g. a lab result belongs to its sample). Updates only on tables
 * with updated_at, needed to detect conflicts (D7).
 */
const OFFLINE_WRITABLE = {
  doctor: {
    patients: { ops: ["insert", "update"], owner: "doctor_id" },
    appointments: { ops: ["insert", "update"], owner: "doctor_id" },
    visits: { ops: ["insert"], owner: "doctor_id" },
    // Unsigned: signing (QR code, pharmacy) needs the online platform.
    prescriptions: { ops: ["insert"], owner: "doctor_id" },
  },
  clinic_admin: {
    patients: { ops: ["insert", "update"], owner: "doctor_id" },
    appointments: { ops: ["insert", "update"], owner: "doctor_id" },
  },
  lab_technician: {
    lab_results: { ops: ["insert"], owner: null },
    lab_samples: { ops: ["update"], owner: null },
  },
};

function datasetsFor(roles) {
  const out = new Map();
  const add = (role) => (DATASETS[role] ?? []).forEach((d) => out.set(d.tbl, d));
  if (roles.includes("doctor") || roles.includes("clinic_admin")) add("doctor");
  if (roles.includes("clinic_admin")) add("clinic_admin");
  if (roles.includes("lab_technician")) add("lab_technician");
  if (roles.includes("lab_biologist")) add("lab_biologist");
  if (roles.includes("supplier")) add("supplier");
  // Patient datasets only when the user has no professional role.
  if (roles.includes("patient") && out.size === 0) add("patient");
  return [...out.values()];
}

/** Offline rules of a table for these roles, merged across roles; null if not writable. */
function writeRule(roles, tbl) {
  const rules = roles.map((r) => OFFLINE_WRITABLE[r]?.[tbl]).filter(Boolean);
  if (!rules.length) return null;
  return { ops: [...new Set(rules.flatMap((x) => x.ops))], owner: rules[0].owner };
}

function canWrite(roles, tbl, op) {
  return Boolean(writeRule(roles, tbl)?.ops.includes(op));
}

/** Tables where the role can create rows offline. */
function writableTables(roles) {
  return [...new Set(roles.flatMap((r) => Object.keys(OFFLINE_WRITABLE[r] ?? {})))].filter((t) =>
    canWrite(roles, t, "insert"),
  );
}

/** Tables where the role can modify rows offline. */
function editableTables(roles) {
  return [...new Set(roles.flatMap((r) => Object.keys(OFFLINE_WRITABLE[r] ?? {})))].filter((t) =>
    canWrite(roles, t, "update"),
  );
}

/** Reads every page of a query; `complete` is false when MAX_ROWS stopped it. */
async function fetchAll(build, pageSize = PAGE_SIZE, maxRows = MAX_ROWS) {
  const rows = [];
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await build().range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < pageSize) return { rows, complete: true };
  }
  return { rows, complete: false };
}

function readCursor(state) {
  try {
    return JSON.parse(state?.cursor ?? "") ?? {};
  } catch {
    return {};
  }
}

/** Latest updated_at of the rows (server clock), or the previous mark. */
function latestMark(rows, previous) {
  let mark = previous ?? null;
  for (const r of rows) {
    if (r.updated_at && (!mark || Date.parse(r.updated_at) > Date.parse(mark))) mark = r.updated_at;
  }
  return mark;
}

/**
 * Downloads every dataset of the user's roles.
 * Incremental tables are read from the latest change already received (a
 * mark taken from the server's rows, not from this computer's clock) and in
 * full once a day; the other tables are always read in full. A full read
 * removes the local records the server no longer returns.
 * @param {{now?: () => Date, pageSize?: number, maxRows?: number}} [opts]
 * @returns {Promise<Array<{tbl:string, ok:boolean, count?:number, full?:boolean, truncated?:boolean, error?:string}>>}
 */
async function pull(supabase, store, roles, opts = {}) {
  const now = opts.now ?? (() => new Date());
  const report = [];
  for (const ds of datasetsFor(roles)) {
    try {
      const state = await store.getSyncState(ds.tbl);
      const cursor = readCursor(state);
      const startedAt = now().toISOString();
      const fullAge = cursor.full ? now().getTime() - Date.parse(cursor.full) : Infinity;
      const incremental = Boolean(
        ds.incremental && cursor.mark && fullAge >= 0 && fullAge < FULL_REFRESH_MS,
      );
      const { rows: fetched, complete } = await fetchAll(
        () => {
          let q = supabase.from(ds.tbl).select("*");
          if (incremental) q = q.gt("updated_at", new Date(cursor.mark).toISOString());
          if (ds.incremental) q = q.order("updated_at", { ascending: true });
          return q.order("id", { ascending: true });
        },
        opts.pageSize,
        opts.maxRows,
      );
      // A record changed locally and not sent yet keeps its local version;
      // the push decides (sent, or conflict shown to the user).
      const waiting = await store.pendingIds(ds.tbl);
      const rows = fetched.filter((r) => !waiting.has(String(r.id)));
      // Nothing is removed on a partial read (more rows than MAX_ROWS).
      const full = !incremental && complete;
      if (full) await store.replaceTable(ds.tbl, rows, waiting);
      else await store.upsertRecords(ds.tbl, rows);
      const total = (await store.counts())[ds.tbl] ?? 0;
      await store.setSyncState(
        ds.tbl,
        startedAt,
        total,
        JSON.stringify({
          full: full ? startedAt : (cursor.full ?? null),
          mark: ds.incremental ? latestMark(fetched, cursor.mark) : null,
        }),
      );
      report.push({ tbl: ds.tbl, ok: true, count: rows.length, full, truncated: !complete });
    } catch (e) {
      report.push({ tbl: ds.tbl, ok: false, error: e.message });
    }
  }
  return report;
}

/**
 * Sends changes made offline. Client-generated UUIDs make insert retries
 * idempotent. An update is applied only if the server row has not changed
 * since it was read (same updated_at): otherwise it becomes a conflict that
 * the user resolves (D7), nothing is overwritten silently.
 */
async function push(supabase, store) {
  const report = { sent: 0, failed: 0, conflicts: 0 };
  for (const change of await store.pendingChanges()) {
    if (change.status === "conflict") {
      report.conflicts++;
      continue;
    }
    const { _pending, ...row } = change.row;
    void _pending;
    let res;
    if (change.op === "insert") {
      res = await supabase.from(change.tbl).upsert(row, { onConflict: "id" }).select().single();
    } else {
      let q = supabase.from(change.tbl).update(row).eq("id", row.id);
      if (change.base_updated_at) q = q.eq("updated_at", change.base_updated_at);
      res = await q.select().maybeSingle();
      if (!res.error && !res.data) {
        // Nothing updated: changed on the server meanwhile, or not allowed.
        const { data: server } = await supabase
          .from(change.tbl)
          .select("*")
          .eq("id", row.id)
          .maybeSingle();
        if (server && sameInstant(server.updated_at, change.base_updated_at) === false) {
          await store.markConflict(change.seq, server);
          report.conflicts++;
          continue;
        }
        res = { error: { message: server ? "update refused" : "record not found or not allowed" } };
      }
    }
    if (res.error) {
      await store.markChangeError(change.seq, res.error.message);
      report.failed++;
      continue;
    }
    await store.markChangeDone(change.seq);
    if (!(await store.pendingIds(change.tbl)).has(String(row.id))) {
      await store.upsertRecords(change.tbl, [res.data]);
    }
    report.sent++;
  }
  return report;
}

/** Compares two timestamps (formats differ between Postgres and JS). */
function sameInstant(a, b) {
  if (!a || !b) return a === b;
  return Date.parse(a) === Date.parse(b);
}

/**
 * Resolves a conflict: "mine" sends the local version over the server one
 * (on the next push), "theirs" keeps the server version and drops the change.
 */
async function resolveConflict(store, seq, choice) {
  const change = (await store.pendingChanges()).find(
    (c) => c.seq === seq && c.status === "conflict",
  );
  if (!change) throw Object.assign(new Error("NO_CONFLICT"), { code: "NO_CONFLICT" });
  if (choice === "theirs") {
    await store.markChangeDone(seq);
    if (!(await store.pendingIds(change.tbl)).has(String(change.record_id))) {
      await store.upsertRecords(change.tbl, [change.server]);
    }
  } else if (choice === "mine") {
    await store.retryOnTopOf(seq, change.server.updated_at);
  } else {
    throw Object.assign(new Error("BAD_CHOICE"), { code: "BAD_CHOICE" });
  }
}

module.exports = {
  DATASETS,
  OFFLINE_WRITABLE,
  datasetsFor,
  writeRule,
  canWrite,
  writableTables,
  editableTables,
  pull,
  push,
  resolveConflict,
  fetchAll,
  MAX_ROWS,
  PAGE_SIZE,
  FULL_REFRESH_MS,
};

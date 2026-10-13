// Role-scoped synchronisation between Supabase and the local store.
// Server-side Row Level Security decides which rows the user receives: the
// desktop app never gets more than the web platform would show.
"use strict";

const MAX_ROWS = 5000;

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

/** Tables a role may create rows in while offline. */
const OFFLINE_WRITABLE = {
  doctor: ["patients", "appointments"],
  clinic_admin: ["patients", "appointments"],
};

function datasetsFor(roles) {
  const out = new Map();
  const add = (role) => (DATASETS[role] ?? []).forEach((d) => out.set(d.tbl, d));
  if (roles.includes("doctor") || roles.includes("clinic_admin")) add("doctor");
  if (roles.includes("clinic_admin")) add("clinic_admin");
  if (roles.includes("lab_technician")) add("lab_technician");
  if (roles.includes("supplier")) add("supplier");
  // Patient datasets only when the user has no professional role.
  if (roles.includes("patient") && out.size === 0) add("patient");
  return [...out.values()];
}

function writableTables(roles) {
  return [...new Set(roles.flatMap((r) => OFFLINE_WRITABLE[r] ?? []))];
}

/**
 * Downloads every dataset of the user's roles.
 * @returns {Promise<Array<{tbl:string, ok:boolean, count?:number, error?:string}>>}
 */
async function pull(supabase, store, roles) {
  const report = [];
  for (const ds of datasetsFor(roles)) {
    try {
      const state = await store.getSyncState(ds.tbl);
      const startedAt = new Date().toISOString();
      let q = supabase.from(ds.tbl).select("*").limit(MAX_ROWS);
      const incremental = ds.incremental && state?.last_sync;
      if (incremental) q = q.gt("updated_at", new Date(state.last_sync).toISOString());
      if (ds.incremental) q = q.order("updated_at", { ascending: true });
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      if (incremental) await store.upsertRecords(ds.tbl, rows);
      else await store.replaceTable(ds.tbl, rows);
      const total = (await store.counts())[ds.tbl] ?? 0;
      await store.setSyncState(ds.tbl, startedAt, total);
      report.push({ tbl: ds.tbl, ok: true, count: rows.length });
    } catch (e) {
      report.push({ tbl: ds.tbl, ok: false, error: e.message });
    }
  }
  return report;
}

/** Sends changes made offline. Client-generated UUIDs make retries idempotent. */
async function push(supabase, store) {
  const report = { sent: 0, failed: 0 };
  for (const change of await store.pendingChanges()) {
    const { _pending, ...row } = change.row;
    void _pending;
    const res =
      change.op === "insert"
        ? await supabase.from(change.tbl).upsert(row, { onConflict: "id" }).select().single()
        : await supabase.from(change.tbl).update(row).eq("id", row.id).select().single();
    if (res.error) {
      await store.markChangeError(change.seq, res.error.message);
      report.failed++;
      continue;
    }
    await store.upsertRecords(change.tbl, [res.data]);
    await store.markChangeDone(change.seq);
    report.sent++;
  }
  return report;
}

module.exports = { DATASETS, datasetsFor, writableTables, pull, push, MAX_ROWS };

"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createVault, openVault, encrypt, decrypt } = require("../src/core/vault");
const { LocalStore } = require("../src/core/store");
const { DesktopSession } = require("../src/core/session");
const {
  DATASETS,
  OFFLINE_WRITABLE,
  pull,
  push,
  datasetsFor,
  writableTables,
  editableTables,
  canWrite,
  resolveConflict,
} = require("../src/core/sync");
const { createBackend, createClientFactory } = require("./fake-supabase");

const DEVICE = { name: "PC-CABINET", platform: "win32-x64", appVersion: "1.0.0" };

function setup({ roles = ["doctor"], totp = true } = {}) {
  const backend = createBackend();
  backend.users.set("dr@medilink.dz", {
    id: "u-doc",
    email: "dr@medilink.dz",
    password: "S3cret!pass",
    roles,
    totp: totp ? { id: "f1", code: "123456" } : undefined,
  });
  backend
    .table("patients")
    .set("p1", {
      id: "p1",
      doctor_id: "u-doc",
      full_name: "Amina B.",
      updated_at: "2026-10-01T10:00:00Z",
    });
  backend
    .table("patients")
    .set("p2", {
      id: "p2",
      doctor_id: "other",
      full_name: "Hidden",
      updated_at: "2026-10-01T10:00:00Z",
    });
  backend
    .table("appointments")
    .set("a1", {
      id: "a1",
      doctor_id: "u-doc",
      patient_name: "Amina B.",
      updated_at: "2026-10-02T09:00:00Z",
    });
  return { backend, createSupabase: createClientFactory(backend) };
}

async function newSession(env, now) {
  const store = await new LocalStore(undefined).open(); // in-memory PGlite
  const session = new DesktopSession({
    store,
    createSupabase: env.createSupabase,
    deviceInfo: DEVICE,
    now,
  });
  return { store, session };
}

// ------------------------------------------------------------------- vault
test("vault: data key opens only with the right password", () => {
  const { dataKey, persisted } = createVault("correct horse");
  assert.deepEqual(openVault("correct horse", persisted), dataKey);
  assert.throws(() => openVault("wrong", persisted), /INVALID_PASSWORD/);
  assert.ok(!JSON.stringify(persisted).includes(dataKey.toString("base64")));
});

test("vault: AES-GCM detects tampering", () => {
  const { dataKey } = createVault("pw");
  const c = encrypt(dataKey, "Allergie pénicilline");
  assert.equal(decrypt(dataKey, c), "Allergie pénicilline");
  const bad = Buffer.from(c, "base64");
  bad[bad.length - 1] ^= 1;
  assert.throws(() => decrypt(dataKey, bad.toString("base64")));
});

// ------------------------------------------------------------------- store
test("store: medical content is encrypted at rest", async () => {
  const store = await new LocalStore(undefined).open();
  const { dataKey } = createVault("pw");
  store.unlock(dataKey);
  await store.upsertRecords("patients", [
    { id: "p1", full_name: "Karim Benali", allergies: "pénicilline" },
  ]);
  const raw = await store.db.query("SELECT payload FROM records");
  assert.ok(!raw.rows[0].payload.includes("Benali"));
  assert.equal((await store.listRecords("patients"))[0].full_name, "Karim Benali");
  store.lock();
  await assert.rejects(store.listRecords("patients"), /LOCKED/);
  await store.close();
});

// ------------------------------------------------------------------- session
test("session: professional activation requires the TOTP code", async () => {
  const env = setup();
  const { store, session } = await newSession(env);
  await assert.rejects(session.activate("dr@medilink.dz", "nope"), { code: "INVALID_CREDENTIALS" });
  const first = await session.activate("dr@medilink.dz", "S3cret!pass");
  assert.equal(first.status, "mfa_required");
  await assert.rejects(session.verifyMfa("000000"), { code: "INVALID_MFA_CODE" });
  const done = await session.verifyMfa("123456");
  assert.equal(done.status, "ok");
  assert.deepEqual(done.profile.roles, ["doctor"]);
  assert.ok(store.unlocked);
  const devices = [...env.backend.table("user_devices").values()];
  assert.equal(devices.length, 1);
  assert.equal(devices[0].name, "PC-CABINET");
  await store.close();
});

test("session: professional without 2FA enrolled is refused", async () => {
  const env = setup({ totp: false });
  const { store, session } = await newSession(env);
  await assert.rejects(session.activate("dr@medilink.dz", "S3cret!pass"), {
    code: "MFA_ENROLLMENT_REQUIRED",
  });
  await store.close();
});

test("session: offline unlock with the password, expires after 30 days", async () => {
  const env = setup({ roles: ["patient"], totp: false });
  let now = new Date("2026-10-13T08:00:00Z");
  const { store, session } = await newSession(env, () => now);
  assert.equal((await session.activate("dr@medilink.dz", "S3cret!pass")).status, "ok");
  session.lock();
  assert.ok(!store.unlocked);

  await assert.rejects(session.unlock("bad"), { code: "INVALID_PASSWORD" });
  assert.equal((await session.unlock("S3cret!pass")).status, "ok"); // no network needed
  session.lock();

  now = new Date("2026-11-20T08:00:00Z"); // 38 days later
  await assert.rejects(session.unlock("S3cret!pass"), { code: "REVERIFY_REQUIRED" });
  await store.close();
});

test("session: reconnecting refreshes the session; a revoked device is wiped", async () => {
  const env = setup({ roles: ["patient"], totp: false });
  const { store, session } = await newSession(env);
  await session.activate("dr@medilink.dz", "S3cret!pass");
  session.lock();
  await session.unlock("S3cret!pass");
  assert.equal(await session.resumeOnline(), "online");

  const dev = [...env.backend.table("user_devices").values()][0];
  dev.revoked_at = new Date().toISOString(); // revoked from the web platform
  session.lock();
  await session.unlock("S3cret!pass");
  assert.equal(await session.resumeOnline(), "revoked");
  assert.equal(await store.getDevice(), null);
  await assert.rejects(session.unlock("S3cret!pass"), { code: "NOT_ACTIVATED" });
  await store.close();
});

// ------------------------------------------------------------------- sync
test("sync: datasets and offline-writable tables follow the roles", () => {
  assert.ok(datasetsFor(["doctor"]).some((d) => d.tbl === "patients"));
  assert.ok(!datasetsFor(["doctor"]).some((d) => d.tbl === "clinic_inventory"));
  assert.ok(datasetsFor(["clinic_admin"]).some((d) => d.tbl === "clinic_inventory"));
  assert.deepEqual(
    datasetsFor(["lab_technician"]).map((d) => d.tbl),
    ["lab_samples", "lab_results"],
  );
  assert.ok(!datasetsFor(["doctor", "patient"]).some((d) => d.tbl === "notifications"));
  assert.deepEqual(datasetsFor(["platform_admin"]), []);
  assert.deepEqual(writableTables(["patient"]), []);
  assert.deepEqual(writableTables(["doctor"]), [
    "patients",
    "appointments",
    "visits",
    "prescriptions",
  ]);
});

test("sync (D5): offline writes per role, updates only where conflicts can be detected", () => {
  assert.deepEqual(writableTables(["lab_technician"]), ["lab_results"]);
  assert.deepEqual(editableTables(["lab_technician"]), ["lab_samples"]);
  assert.ok(canWrite(["doctor"], "visits", "insert"));
  assert.ok(!canWrite(["doctor"], "visits", "update"));
  assert.ok(!canWrite(["doctor"], "lab_results", "insert"));
  assert.ok(!canWrite(["patient"], "patients", "insert"));
  // Every offline update targets a table synchronised with updated_at.
  for (const [role, tables] of Object.entries(OFFLINE_WRITABLE)) {
    for (const [tbl, rule] of Object.entries(tables)) {
      const ds = Object.values(DATASETS)
        .flat()
        .find((d) => d.tbl === tbl);
      assert.ok(ds, `${role}/${tbl} is not synchronised`);
      if (rule.ops.includes("update"))
        assert.ok(ds.incremental, `${role}/${tbl}: update without updated_at`);
    }
  }
});

async function doctorSession() {
  const env = setup();
  const { store, session } = await newSession(env);
  await session.activate("dr@medilink.dz", "S3cret!pass");
  await session.verifyMfa("123456");
  await pull(session.supabase, store, ["doctor"]);
  return { env, store, session };
}

test("sync (D5): offline edits are merged and sent once", async () => {
  const { env, store, session } = await doctorSession();
  await store.queueChange("patients", "update", { id: "p1", phone: "0550 00 00 01" });
  await store.queueChange("patients", "update", { id: "p1", allergies: "Pénicilline" });
  assert.equal((await store.pendingChanges()).length, 1);
  const local = await store.getRecord("patients", "p1");
  assert.equal(local.full_name, "Amina B.");
  assert.equal(local.allergies, "Pénicilline");

  // A pull before the push keeps the local version.
  await pull(session.supabase, store, ["doctor"]);
  assert.equal((await store.getRecord("patients", "p1")).allergies, "Pénicilline");

  assert.deepEqual(await push(session.supabase, store), { sent: 1, failed: 0, conflicts: 0 });
  const server = env.backend.table("patients").get("p1");
  assert.equal(server.phone, "0550 00 00 01");
  assert.equal(server.allergies, "Pénicilline");
  assert.ok(!(await store.getRecord("patients", "p1"))._pending);
  await assert.rejects(store.queueChange("patients", "update", { id: "nope", phone: "1" }), {
    code: "NOT_FOUND",
  });
  await store.close();
});

test("sync (D7): a newer server version is never overwritten silently", async () => {
  const { env, store, session } = await doctorSession();
  await store.queueChange("patients", "update", { id: "p1", allergies: "Aspirine" });
  // Meanwhile, the web platform changes the same patient.
  Object.assign(env.backend.table("patients").get("p1"), {
    allergies: "Iode",
    updated_at: "2026-10-05T12:00:00Z",
  });

  assert.deepEqual(await push(session.supabase, store), { sent: 0, failed: 0, conflicts: 1 });
  assert.equal(env.backend.table("patients").get("p1").allergies, "Iode");
  const [conflict] = (await store.pendingChanges()).filter((c) => c.status === "conflict");
  assert.equal(conflict.row.allergies, "Aspirine");
  assert.equal(conflict.server.allergies, "Iode");
  // Still a conflict on the next push, until the user decides.
  assert.equal((await push(session.supabase, store)).conflicts, 1);

  // "Keep mine": sent on top of the server version seen.
  await resolveConflict(store, conflict.seq, "mine");
  assert.deepEqual(await push(session.supabase, store), { sent: 1, failed: 0, conflicts: 0 });
  assert.equal(env.backend.table("patients").get("p1").allergies, "Aspirine");
  await store.close();
});

test("sync (D7): keeping the server version drops the local change", async () => {
  const { env, store, session } = await doctorSession();
  await store.queueChange("appointments", "update", { id: "a1", status: "cancelled" });
  Object.assign(env.backend.table("appointments").get("a1"), {
    status: "confirmed",
    updated_at: "2026-10-06T08:00:00Z",
  });
  await push(session.supabase, store);
  const [conflict] = await store.pendingChanges();
  await assert.rejects(resolveConflict(store, conflict.seq, "maybe"), { code: "BAD_CHOICE" });
  await resolveConflict(store, conflict.seq, "theirs");
  assert.equal((await store.pendingChanges()).length, 0);
  const local = await store.getRecord("appointments", "a1");
  assert.equal(local.status, "confirmed");
  assert.ok(!local._pending);
  assert.equal(env.backend.table("appointments").get("a1").status, "confirmed");
  await assert.rejects(resolveConflict(store, conflict.seq, "mine"), { code: "NO_CONFLICT" });
  await store.close();
});

test("sync (D5): a lab result entered offline reaches the server", async () => {
  const env = setup({ roles: ["lab_technician"] });
  env.backend.canSee = (tbl, row, uid) =>
    tbl === "user_roles" || row.technician_id === uid || tbl === "lab_results";
  env.backend
    .table("lab_samples")
    .set("s1", {
      id: "s1",
      technician_id: "u-doc",
      sample_code: "S-1",
      status: "collected",
      updated_at: "2026-10-01T08:00:00Z",
    });
  const { store, session } = await newSession(env);
  await session.activate("dr@medilink.dz", "S3cret!pass");
  await session.verifyMfa("123456");
  await pull(session.supabase, store, ["lab_technician"]);
  await store.queueChange("lab_results", "insert", {
    id: "r1",
    sample_id: "s1",
    analyte: "Glucose",
    value: "1.05",
    unit: "g/L",
  });
  await store.queueChange("lab_samples", "update", { id: "s1", status: "analyzed" });
  assert.deepEqual(await push(session.supabase, store), { sent: 2, failed: 0, conflicts: 0 });
  assert.equal(env.backend.table("lab_results").get("r1").value, "1.05");
  assert.equal(env.backend.table("lab_samples").get("s1").status, "analyzed");
  await store.close();
});

test("sync: pull keeps only the user's rows, push sends offline changes once", async () => {
  const env = setup();
  const { store, session } = await newSession(env);
  await session.activate("dr@medilink.dz", "S3cret!pass");
  await session.verifyMfa("123456");

  const report = await pull(session.supabase, store, ["doctor"]);
  assert.ok(report.find((r) => r.tbl === "patients").ok);
  const patients = await store.listRecords("patients");
  assert.deepEqual(
    patients.map((p) => p.id),
    ["p1"],
  ); // p2 belongs to another doctor

  // Offline creation, then push
  await store.queueChange("patients", "insert", {
    id: "p-new",
    doctor_id: "u-doc",
    full_name: "Nouveau patient",
  });
  assert.equal((await store.pendingChanges()).length, 1);
  assert.ok((await store.listRecords("patients")).find((p) => p.id === "p-new")._pending);
  assert.deepEqual(await push(session.supabase, store), { sent: 1, failed: 0, conflicts: 0 });
  assert.equal((await store.pendingChanges()).length, 0);
  assert.equal(env.backend.table("patients").get("p-new").full_name, "Nouveau patient");
  assert.ok(!(await store.listRecords("patients")).find((p) => p.id === "p-new")._pending);

  // A change the server refuses stays in the outbox, flagged as an error
  await store.queueChange("patients", "insert", {
    id: "p-bad",
    doctor_id: "someone-else",
    full_name: "X",
  });
  assert.deepEqual(await push(session.supabase, store), { sent: 0, failed: 1, conflicts: 0 });
  const [failed] = await store.pendingChanges();
  assert.equal(failed.status, "error");

  // Incremental pull only fetches rows changed since the last sync
  env.backend.table("patients").get("p1").full_name = "Amina Bensaid";
  env.backend.table("patients").get("p1").updated_at = new Date(Date.now() + 60_000).toISOString();
  await pull(session.supabase, store, ["doctor"]);
  assert.equal((await store.getRecord("patients", "p1")).full_name, "Amina Bensaid");
  await store.close();
});

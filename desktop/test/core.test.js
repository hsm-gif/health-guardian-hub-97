"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createVault, openVault, encrypt, decrypt } = require("../src/core/vault");
const { LocalStore } = require("../src/core/store");
const { DesktopSession } = require("../src/core/session");
const { pull, push, datasetsFor, writableTables } = require("../src/core/sync");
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
  backend.table("patients").set("p1", { id: "p1", doctor_id: "u-doc", full_name: "Amina B.", updated_at: "2026-10-01T10:00:00Z" });
  backend.table("patients").set("p2", { id: "p2", doctor_id: "other", full_name: "Hidden", updated_at: "2026-10-01T10:00:00Z" });
  backend.table("appointments").set("a1", { id: "a1", doctor_id: "u-doc", patient_name: "Amina B.", updated_at: "2026-10-02T09:00:00Z" });
  return { backend, createSupabase: createClientFactory(backend) };
}

async function newSession(env, now) {
  const store = await new LocalStore(undefined).open(); // in-memory PGlite
  const session = new DesktopSession({ store, createSupabase: env.createSupabase, deviceInfo: DEVICE, now });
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
  await store.upsertRecords("patients", [{ id: "p1", full_name: "Karim Benali", allergies: "pénicilline" }]);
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
  await assert.rejects(session.activate("dr@medilink.dz", "S3cret!pass"), { code: "MFA_ENROLLMENT_REQUIRED" });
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
  assert.deepEqual(datasetsFor(["lab_technician"]).map((d) => d.tbl), ["lab_samples", "lab_results"]);
  assert.ok(!datasetsFor(["doctor", "patient"]).some((d) => d.tbl === "notifications"));
  assert.deepEqual(datasetsFor(["platform_admin"]), []);
  assert.deepEqual(writableTables(["patient"]), []);
  assert.deepEqual(writableTables(["doctor"]), ["patients", "appointments"]);
});

test("sync: pull keeps only the user's rows, push sends offline changes once", async () => {
  const env = setup();
  const { store, session } = await newSession(env);
  await session.activate("dr@medilink.dz", "S3cret!pass");
  await session.verifyMfa("123456");

  const report = await pull(session.supabase, store, ["doctor"]);
  assert.ok(report.find((r) => r.tbl === "patients").ok);
  const patients = await store.listRecords("patients");
  assert.deepEqual(patients.map((p) => p.id), ["p1"]); // p2 belongs to another doctor

  // Offline creation, then push
  await store.queueChange("patients", "insert", { id: "p-new", doctor_id: "u-doc", full_name: "Nouveau patient" });
  assert.equal((await store.pendingChanges()).length, 1);
  assert.ok((await store.listRecords("patients")).find((p) => p.id === "p-new")._pending);
  assert.deepEqual(await push(session.supabase, store), { sent: 1, failed: 0 });
  assert.equal((await store.pendingChanges()).length, 0);
  assert.equal(env.backend.table("patients").get("p-new").full_name, "Nouveau patient");
  assert.ok(!(await store.listRecords("patients")).find((p) => p.id === "p-new")._pending);

  // A change the server refuses stays in the outbox, flagged as an error
  await store.queueChange("patients", "insert", { id: "p-bad", doctor_id: "someone-else", full_name: "X" });
  assert.deepEqual(await push(session.supabase, store), { sent: 0, failed: 1 });
  const [failed] = await store.pendingChanges();
  assert.equal(failed.status, "error");

  // Incremental pull only fetches rows changed since the last sync
  env.backend.table("patients").get("p1").full_name = "Amina Bensaid";
  env.backend.table("patients").get("p1").updated_at = new Date(Date.now() + 60_000).toISOString();
  await pull(session.supabase, store, ["doctor"]);
  assert.equal((await store.getRecord("patients", "p1")).full_name, "Amina Bensaid");
  await store.close();
});

// Hardening of 11 Nov. 2026 (docs/PLAN-RENFORCEMENT.md, R9 to R13): shell
// rules, password derivation, wrong passwords, clock set back, session
// refused by the server, tables of more than 1 000 rows, records the server
// no longer shows.
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createVault,
  openVault,
  rewrapVault,
  needsRewrap,
  CURRENT_KDF,
  LEGACY_KDF,
} = require("../src/core/vault");
const { LocalStore } = require("../src/core/store");
const { DesktopSession, isAuthRejection, PRO_ROLES } = require("../src/core/session");
const { pull, datasetsFor, writableTables, FULL_REFRESH_MS } = require("../src/core/sync");
const { isSafeExternalUrl, isPermissionAllowed, isTrustedSender } = require("../src/core/guard");
const { createBackend, createClientFactory } = require("./fake-supabase");

const DEVICE = { name: "PC-CABINET", platform: "win32-x64", appVersion: "1.0.0" };
const EMAIL = "user@medilink.dz";
const PASSWORD = "S3cret!pass";

function setup({ roles = ["patient"], totp = false } = {}) {
  const backend = createBackend();
  backend.users.set(EMAIL, {
    id: "u-1",
    email: EMAIL,
    password: PASSWORD,
    roles,
    totp: totp ? { id: "f1", code: "123456" } : undefined,
  });
  return { backend, createSupabase: createClientFactory(backend) };
}

async function newSession(env, now) {
  const store = await new LocalStore(undefined).open();
  const session = new DesktopSession({
    store,
    createSupabase: env.createSupabase,
    deviceInfo: DEVICE,
    now,
  });
  return { store, session };
}

// ------------------------------------------------------------------- shell
test("shell: only web, mail and phone links reach the operating system", () => {
  assert.ok(isSafeExternalUrl("https://medilink.dz/aide"));
  assert.ok(isSafeExternalUrl("mailto:contact@medilink.dz"));
  assert.ok(isSafeExternalUrl("tel:+213550000001"));
  for (const url of [
    "file:///C:/Windows/System32/calc.exe",
    "http://example.com/",
    "ms-msdt:/id PCWDiagnostic",
    "javascript:alert(1)",
    "smb://server/share",
    "not a url",
    "",
    null,
  ]) {
    assert.equal(isSafeExternalUrl(url), false, String(url));
  }
});

test("shell: camera and microphone only for the pages of the platform", () => {
  const platform = "https://medilink.dz";
  assert.ok(isPermissionAllowed(platform, "https://medilink.dz/teleconsultation/1", "media"));
  assert.ok(isPermissionAllowed(platform, "https://medilink.dz/", "notifications"));
  // Another site, even framed in the platform window.
  assert.equal(isPermissionAllowed(platform, "https://evil.example/", "media"), false);
  assert.equal(isPermissionAllowed(platform, "https://medilink.dz.evil.example/", "media"), false);
  // The local interface needs none.
  assert.equal(isPermissionAllowed(platform, "file:///C:/app/renderer/index.html", "media"), false);
  // Permissions the platform does not use.
  for (const p of ["openExternal", "serial", "usb", "hid", "midiSysex", "pointerLock"]) {
    assert.equal(isPermissionAllowed(platform, "https://medilink.dz/", p), false, p);
  }
  // Development server allowed; a plain HTTP site never.
  assert.ok(isPermissionAllowed("http://localhost:8080", "http://localhost:8080/x", "media"));
  assert.equal(isPermissionAllowed("http://medilink.dz", "http://medilink.dz/", "media"), false);
});

test("shell: only the local interface talks to the main process", () => {
  const dir = "C:\\Program Files\\MediLink\\resources\\app.asar\\renderer";
  assert.ok(
    isTrustedSender(
      "file:///C:/Program%20Files/MediLink/resources/app.asar/renderer/index.html",
      dir,
    ),
  );
  assert.ok(isTrustedSender("file:///opt/MediLink/renderer/index.html", "/opt/MediLink/renderer"));
  assert.equal(isTrustedSender("https://medilink.dz/dashboard", dir), false);
  assert.equal(isTrustedSender("file:///C:/Users/x/Downloads/page.html", dir), false);
  assert.equal(
    isTrustedSender(
      "file:///C:/Program%20Files/MediLink/resources/app.asar/renderer-evil/x.html",
      dir,
    ),
    false,
  );
  assert.equal(isTrustedSender(undefined, dir), false);
});

// ------------------------------------------------------------------- vault
test("vault: an older derivation still opens and is marked for a new wrap", () => {
  const old = createVault("pw", LEGACY_KDF);
  assert.ok(needsRewrap(old.persisted));
  // Vaults of the first versions carry no derivation name at all.
  const unnamed = { salt: old.persisted.salt, wrappedKey: old.persisted.wrappedKey };
  assert.deepEqual(openVault("pw", unnamed), old.dataKey);
  assert.ok(needsRewrap(unnamed));

  const next = rewrapVault(old.dataKey, "pw");
  assert.equal(next.kdf, CURRENT_KDF);
  assert.ok(!needsRewrap(next));
  assert.deepEqual(openVault("pw", next), old.dataKey);
  assert.throws(() => openVault("wrong", next), /INVALID_PASSWORD/);
  // The stronger cost is not interchangeable with the old one.
  assert.throws(() => openVault("pw", { ...next, kdf: LEGACY_KDF }), /INVALID_PASSWORD/);
});

test("session: a vault of an older version is wrapped again at the next unlock", async () => {
  const env = setup();
  const { store, session } = await newSession(env);
  await session.activate(EMAIL, PASSWORD);
  await store.upsertRecords("appointments", [{ id: "a1", patient_name: "Amina B." }]);
  // Put the device back to what version 1.0 stored.
  const old = rewrapVault(store.key, PASSWORD, LEGACY_KDF);
  await store.updateDevice({ vault_salt: old.salt, vault_key: old.wrappedKey, vault_kdf: null });
  session.lock();

  await session.unlock(PASSWORD);
  assert.equal((await store.getDevice()).vault_kdf, CURRENT_KDF);
  assert.equal((await store.listRecords("appointments"))[0].patient_name, "Amina B.");
  session.lock();
  await session.unlock(PASSWORD); // and it opens with the new wrap
  await store.close();
});

// ----------------------------------------------------------------- session
test("session: every professional role needs two-factor authentication", async () => {
  assert.deepEqual(
    [...PRO_ROLES].sort(),
    [
      "assistant",
      "clinic_admin",
      "doctor",
      "lab_biologist",
      "lab_technician",
      "nurse",
      "pharmacist",
      "platform_admin",
      "supplier",
    ].sort(),
  );
  for (const role of ["nurse", "pharmacist", "assistant", "lab_biologist"]) {
    const env = setup({ roles: [role], totp: false });
    const { store, session } = await newSession(env);
    await assert.rejects(session.activate(EMAIL, PASSWORD), { code: "MFA_ENROLLMENT_REQUIRED" });
    await store.close();
  }
});

test("session: wrong passwords are slowed down, then need an online verification", async () => {
  const env = setup();
  let now = new Date("2026-11-11T08:00:00Z");
  const { store, session } = await newSession(env, () => now);
  await session.activate(EMAIL, PASSWORD);
  await store.upsertRecords("appointments", [{ id: "a1", patient_name: "Amina B." }]);
  session.lock();

  for (let i = 0; i < 5; i++) {
    await assert.rejects(session.unlock("wrong"), { code: "INVALID_PASSWORD" });
  }
  // Fifth failure: even the right password waits.
  await assert.rejects(session.unlock(PASSWORD), { code: "TOO_MANY_ATTEMPTS" });
  now = new Date(now.getTime() + 31_000);
  assert.equal((await session.unlock(PASSWORD)).status, "ok");
  assert.equal((await store.getDevice()).failed_unlocks, 0);
  session.lock();

  // Ten failures in a row, waiting out each delay.
  for (let i = 0; i < 10; i++) {
    await assert.rejects(session.unlock("wrong"), { code: "INVALID_PASSWORD" });
    now = new Date(now.getTime() + 16 * 60_000);
  }
  await assert.rejects(session.unlock(PASSWORD), { code: "REVERIFY_REQUIRED" });
  assert.ok(await session.reverifyRequired());

  // The online verification reopens the same data.
  assert.equal((await session.activate(EMAIL, PASSWORD)).status, "ok");
  assert.equal(await session.reverifyRequired(), false);
  assert.equal((await store.listRecords("appointments"))[0].patient_name, "Amina B.");
  await store.close();
});

test("session: setting the clock back does not extend the offline period", async () => {
  const env = setup();
  let now = new Date("2026-11-11T08:00:00Z");
  const { store, session } = await newSession(env, () => now);
  await session.activate(EMAIL, PASSWORD);
  session.lock();
  now = new Date("2026-12-05T08:00:00Z"); // day 24: still valid
  await session.unlock(PASSWORD);
  session.lock();

  now = new Date("2026-11-12T08:00:00Z"); // clock set back three weeks
  await assert.rejects(session.unlock(PASSWORD), { code: "REVERIFY_REQUIRED" });
  // A small correction of the clock (summer time, time zone) is not one.
  now = new Date("2026-12-05T02:00:00Z");
  assert.equal((await session.unlock(PASSWORD)).status, "ok");
  await store.close();
});

test("session: a session refused by the server ends the offline use", async () => {
  assert.ok(isAuthRejection({ status: 400, message: "Invalid Refresh Token: Already Used" }));
  assert.ok(isAuthRejection({ message: "invalid refresh token" }));
  assert.equal(
    isAuthRejection({ name: "AuthRetryableFetchError", status: 0, message: "fetch failed" }),
    false,
  );
  assert.equal(isAuthRejection(null), false);

  const env = setup();
  const { store, session } = await newSession(env);
  await session.activate(EMAIL, PASSWORD);
  await store.upsertRecords("appointments", [{ id: "a1", patient_name: "Amina B." }]);
  session.lock();
  await session.unlock(PASSWORD);

  // Password changed online: every session of the account is closed.
  env.backend.users.get(EMAIL).revokedSessions = true;
  assert.equal(await session.resumeOnline(), "reauth");
  assert.ok(!store.unlocked);
  await assert.rejects(session.unlock(PASSWORD), { code: "REVERIFY_REQUIRED" });
  // Nothing was erased: the same account finds its data after signing in.
  env.backend.users.get(EMAIL).revokedSessions = false;
  await session.activate(EMAIL, PASSWORD);
  assert.equal((await store.listRecords("appointments"))[0].patient_name, "Amina B.");
  await store.close();
});

// -------------------------------------------------------------------- sync
async function doctorWithPatients(count) {
  const env = setup({ roles: ["doctor"], totp: true });
  for (let i = 0; i < count; i++) {
    const id = `p${String(i).padStart(3, "0")}`;
    env.backend.table("patients").set(id, {
      id,
      doctor_id: "u-1",
      full_name: `Patient ${i}`,
      updated_at: new Date(Date.UTC(2026, 9, 1, 10, 0, i)).toISOString(),
    });
  }
  let now = new Date("2026-11-11T08:00:00Z");
  const clock = { get: () => now, set: (d) => (now = d) };
  const { store, session } = await newSession(env, clock.get);
  await session.activate(EMAIL, PASSWORD);
  await session.verifyMfa("123456");
  return { env, store, session, clock };
}

test("sync: the biologist reads the lab data, without offline entry", () => {
  assert.deepEqual(
    datasetsFor(["lab_biologist"]).map((d) => d.tbl),
    ["lab_samples", "lab_results"],
  );
  assert.deepEqual(writableTables(["lab_biologist"]), []);
});

test("sync: a table larger than one page of the API is read in full", async () => {
  const { env, store, session, clock } = await doctorWithPatients(8);
  env.backend.maxRows = 3; // the API cap, scaled down
  const report = await pull(session.supabase, store, ["doctor"], { now: clock.get, pageSize: 3 });
  const patients = report.find((r) => r.tbl === "patients");
  assert.deepEqual(
    { count: patients.count, full: patients.full, truncated: patients.truncated },
    { count: 8, full: true, truncated: false },
  );
  assert.equal((await store.listRecords("patients")).length, 8);

  // Over the safety ceiling: flagged, and nothing is removed.
  const capped = await pull(session.supabase, store, ["doctor"], {
    now: () => new Date(clock.get().getTime() + FULL_REFRESH_MS + 1),
    pageSize: 3,
    maxRows: 6,
  });
  assert.equal(capped.find((r) => r.tbl === "patients").truncated, true);
  assert.equal((await store.listRecords("patients")).length, 8);
  await store.close();
});

test("sync: only the changes since the last one, by the server's clock", async () => {
  const { env, store, session, clock } = await doctorWithPatients(4);
  await pull(session.supabase, store, ["doctor"], { now: clock.get });
  // This computer's clock is one hour ahead of the server: it must not matter.
  clock.set(new Date(clock.get().getTime() + 3_600_000));
  const again = await pull(session.supabase, store, ["doctor"], { now: clock.get });
  assert.equal(again.find((r) => r.tbl === "patients").count, 0);

  const row = env.backend.table("patients").get("p002");
  row.full_name = "Patient modifié";
  row.updated_at = new Date(Date.UTC(2026, 9, 1, 10, 5, 0)).toISOString();
  const third = await pull(session.supabase, store, ["doctor"], { now: clock.get });
  assert.deepEqual(
    { count: third.find((r) => r.tbl === "patients").count, full: third[0].full },
    { count: 1, full: false },
  );
  assert.equal((await store.getRecord("patients", "p002")).full_name, "Patient modifié");
  await store.close();
});

test("sync: a record the server no longer shows leaves this computer within a day", async () => {
  const { env, store, session, clock } = await doctorWithPatients(3);
  await pull(session.supabase, store, ["doctor"], { now: clock.get });
  await store.queueChange("patients", "update", { id: "p001", phone: "0550 00 00 01" });

  // p000: deleted online. p001: no longer visible too, but changed here and not sent yet.
  env.backend.table("patients").delete("p000");
  env.backend.table("patients").get("p001").doctor_id = "someone-else";

  clock.set(new Date(clock.get().getTime() + 3_600_000));
  await pull(session.supabase, store, ["doctor"], { now: clock.get });
  assert.ok(await store.getRecord("patients", "p000"), "kept until the daily full read");

  clock.set(new Date(clock.get().getTime() + FULL_REFRESH_MS));
  const report = await pull(session.supabase, store, ["doctor"], { now: clock.get });
  assert.equal(report.find((r) => r.tbl === "patients").full, true);
  assert.equal(await store.getRecord("patients", "p000"), null);
  assert.ok(
    await store.getRecord("patients", "p001"),
    "a change waiting to be sent is never dropped",
  );
  assert.ok(await store.getRecord("patients", "p002"));
  await store.close();
});

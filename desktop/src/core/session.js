// Device activation (online, verified) and offline unlock.
//
//   activate(email, password)  → online sign-in against Supabase
//   verifyMfa(code)            → TOTP second factor (mandatory for professionals)
//   unlock(password)           → offline: opens the local vault, no network needed
//   resumeOnline()             → refreshes the stored session, re-checks the device,
//                                 wipes local data if the device was revoked
//
// Hardening (docs/PLAN-RENFORCEMENT.md, R10 to R12):
//   - wrong passwords: a growing delay after 5 in a row, online verification
//     required after 10 (the data stays encrypted on disk);
//   - a clock set back more than a day does not extend the 30 offline days;
//   - a session refused by the server (password changed, account disabled,
//     sessions closed) ends the offline use until a new online verification.
"use strict";

const crypto = require("node:crypto");
const { createVault, openVault, rewrapVault, needsRewrap, encrypt, decrypt } = require("./vault");

const OFFLINE_VALIDITY_DAYS = 30;
// Same list as isProRole of the web platform (src/lib/navigation.ts): these
// accounts must have two-factor authentication.
const PRO_ROLES = [
  "doctor",
  "clinic_admin",
  "lab_technician",
  "lab_biologist",
  "supplier",
  "assistant",
  "nurse",
  "pharmacist",
  "platform_admin",
];
const FAILS_BEFORE_DELAY = 5;
const FAILS_BEFORE_REVERIFY = 10;
const FIRST_DELAY_MS = 30 * 1000;
const MAX_DELAY_MS = 15 * 60 * 1000;
const CLOCK_TOLERANCE_MS = 24 * 60 * 60 * 1000;
const EPOCH = new Date(0).toISOString();

/** The server refused the stored session (not a network failure). */
function isAuthRejection(error) {
  if (!error) return false;
  if (error.name === "AuthRetryableFetchError") return false;
  if ([400, 401, 403].includes(error.status)) return true;
  return /refresh token|invalid_grant|session.?not.?found|user.*banned|jwt/i.test(
    `${error.code ?? ""} ${error.message ?? ""}`,
  );
}

class SessionError extends Error {
  constructor(code, message) {
    super(message ?? code);
    this.code = code;
  }
}

class DesktopSession {
  /**
   * @param {object} deps
   * @param {import('./store').LocalStore} deps.store
   * @param {() => any} deps.createSupabase  returns a supabase-js client (no persistence)
   * @param {{name:string, platform:string, appVersion:string}} deps.deviceInfo
   * @param {() => Date} [deps.now]
   */
  constructor({ store, createSupabase, deviceInfo, now = () => new Date() }) {
    this.store = store;
    this.createSupabase = createSupabase;
    this.deviceInfo = deviceInfo;
    this.now = now;
    this.supabase = null;
    this.pending = null; // { password, user } while waiting for the MFA code
    this.profile = null; // { user_id, email, roles, full_name }
  }

  get online() {
    return Boolean(this.supabase);
  }

  // ---------------------------------------------------------------- activation
  async activate(email, password) {
    const supabase = this.createSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data?.user) throw new SessionError("INVALID_CREDENTIALS", error?.message);

    const roles = await this.#fetchRoles(supabase, data.user.id);
    const isPro = roles.some((r) => PRO_ROLES.includes(r));
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const totp = (factors?.totp ?? []).find((f) => f.status === "verified");

    if (isPro && !totp) {
      await supabase.auth.signOut();
      throw new SessionError("MFA_ENROLLMENT_REQUIRED");
    }
    this.supabase = supabase;
    if (totp) {
      this.pending = { password, user: data.user, roles, factorId: totp.id };
      return { status: "mfa_required" };
    }
    return this.#finishActivation(password, data.user, roles);
  }

  async verifyMfa(code) {
    if (!this.pending || !this.supabase) throw new SessionError("NO_PENDING_LOGIN");
    const { error } = await this.supabase.auth.mfa.challengeAndVerify({
      factorId: this.pending.factorId,
      code: String(code).trim(),
    });
    if (error) throw new SessionError("INVALID_MFA_CODE", error.message);
    const { password, user, roles } = this.pending;
    this.pending = null;
    return this.#finishActivation(password, user, roles);
  }

  async #finishActivation(password, user, roles) {
    const supabase = this.supabase;
    const existing = await this.store.getDevice();
    let dataKey;
    let deviceId = crypto.randomUUID();
    let vault;

    if (existing && existing.user_id === user.id) {
      deviceId = existing.device_id;
      try {
        const stored = {
          salt: existing.vault_salt,
          wrappedKey: existing.vault_key,
          kdf: existing.vault_kdf,
        };
        dataKey = openVault(password, stored);
        vault = needsRewrap(stored) ? rewrapVault(dataKey, password) : stored;
      } catch {
        // Password changed online since last activation: the local vault can't
        // be opened. Re-create it unless unsent offline changes would be lost.
        if ((await this.store.pendingCount()) > 0)
          throw new SessionError("LOCAL_PASSWORD_MISMATCH");
        await this.store.wipe();
      }
    } else if (existing) {
      await this.store.wipe(); // another account used this computer before
    }

    if (!dataKey) {
      const created = createVault(password);
      dataKey = created.dataKey;
      vault = created.persisted;
    }

    await this.#registerDevice(supabase, user.id, deviceId);
    const session = (await supabase.auth.getSession()).data.session;
    const fullName = await this.#fetchFullName(supabase, user.id);

    await this.store.saveDevice({
      device_id: deviceId,
      user_id: user.id,
      email: user.email,
      roles,
      full_name: fullName,
      vault_salt: vault.salt,
      vault_key: vault.wrappedKey,
      vault_kdf: vault.kdf ?? null,
      session_blob: session ? encrypt(dataKey, JSON.stringify(session)) : null,
      verified_at: this.now().toISOString(),
    });
    this.store.unlock(dataKey);
    this.profile = { user_id: user.id, email: user.email, roles, full_name: fullName };
    this.#watchTokenRefresh(supabase);
    return { status: "ok", profile: this.profile };
  }

  // ------------------------------------------------------------ offline unlock
  /** Why this computer must be verified online again, or null. */
  #reverifyReason(device) {
    const now = this.now().getTime();
    const ageDays = (now - new Date(device.verified_at).getTime()) / 86_400_000;
    if (ageDays > OFFLINE_VALIDITY_DAYS) return "expired";
    if (device.last_seen_at && now < new Date(device.last_seen_at).getTime() - CLOCK_TOLERANCE_MS)
      return "clock";
    return null;
  }

  /** True when the offline unlock is closed until an online verification. */
  async reverifyRequired() {
    const device = await this.store.getDevice();
    return Boolean(device && this.#reverifyReason(device));
  }

  async unlock(password) {
    const device = await this.store.getDevice();
    if (!device) throw new SessionError("NOT_ACTIVATED");
    const now = this.now();
    if (this.#reverifyReason(device)) throw new SessionError("REVERIFY_REQUIRED");
    if (device.locked_until && new Date(device.locked_until).getTime() > now.getTime())
      throw new SessionError("TOO_MANY_ATTEMPTS");
    const stored = { salt: device.vault_salt, wrappedKey: device.vault_key, kdf: device.vault_kdf };
    let dataKey;
    try {
      dataKey = openVault(password, stored);
    } catch {
      const failed = (device.failed_unlocks ?? 0) + 1;
      const patch = { failed_unlocks: failed };
      if (failed >= FAILS_BEFORE_REVERIFY) {
        // Too many: only an online verification (password and second factor) reopens.
        patch.verified_at = EPOCH;
        patch.locked_until = null;
      } else if (failed >= FAILS_BEFORE_DELAY) {
        const delay = Math.min(MAX_DELAY_MS, FIRST_DELAY_MS * 2 ** (failed - FAILS_BEFORE_DELAY));
        patch.locked_until = new Date(now.getTime() + delay).toISOString();
      }
      await this.store.updateDevice(patch);
      throw new SessionError("INVALID_PASSWORD");
    }
    const patch = { failed_unlocks: 0, locked_until: null, last_seen_at: now.toISOString() };
    if (needsRewrap(stored)) {
      const next = rewrapVault(dataKey, password);
      Object.assign(patch, {
        vault_salt: next.salt,
        vault_key: next.wrappedKey,
        vault_kdf: next.kdf,
      });
    }
    await this.store.updateDevice(patch);
    this.store.unlock(dataKey);
    this.profile = {
      user_id: device.user_id,
      email: device.email,
      roles: device.roles,
      full_name: device.full_name,
    };
    return { status: "ok", profile: this.profile, verifiedAt: device.verified_at };
  }

  /**
   * Once unlocked, reconnects to the online account with the stored session.
   * @returns {Promise<"online"|"offline"|"revoked"|"reauth">}
   */
  async resumeOnline() {
    const device = await this.store.getDevice();
    if (!device?.session_blob || !this.store.unlocked) return "offline";
    let session;
    try {
      session = JSON.parse(decrypt(this.store.key, device.session_blob));
    } catch {
      return "offline";
    }
    const supabase = this.createSupabase();
    const { data, error } = await supabase.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    if (isAuthRejection(error)) {
      // Password changed, account disabled or sessions closed online: the
      // offline use stops here. The data stays, encrypted, for the next
      // online verification of the same account.
      await this.store.updateDevice({ verified_at: EPOCH, session_blob: null });
      this.lock();
      return "reauth";
    }
    if (error || !data?.session) return "offline";

    const { data: dev } = await supabase
      .from("user_devices")
      .select("revoked_at")
      .eq("id", device.device_id)
      .maybeSingle();
    if (dev?.revoked_at) {
      await supabase.auth.signOut();
      await this.store.wipe();
      this.profile = null;
      return "revoked";
    }

    const roles = await this.#fetchRoles(supabase, device.user_id);
    await this.store.updateDevice({
      roles,
      session_blob: encrypt(this.store.key, JSON.stringify(data.session)),
      verified_at: this.now().toISOString(),
      last_seen_at: this.now().toISOString(),
    });
    await supabase
      .from("user_devices")
      .update({ last_seen_at: this.now().toISOString(), app_version: this.deviceInfo.appVersion })
      .eq("id", device.device_id);
    this.supabase = supabase;
    this.profile = { ...this.profile, roles };
    this.#watchTokenRefresh(supabase);
    return "online";
  }

  lock() {
    this.store.lock();
    this.supabase = null;
    this.pending = null;
    this.profile = null;
  }

  /** Signs out and removes every local trace of the account from this computer. */
  async forget() {
    if (this.supabase) await this.supabase.auth.signOut().catch(() => {});
    await this.store.wipe();
    this.lock();
  }

  // ------------------------------------------------------------------ helpers
  async #fetchRoles(supabase, userId) {
    const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    return (data ?? []).map((r) => r.role);
  }

  async #fetchFullName(supabase, userId) {
    const { data } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", userId)
      .maybeSingle();
    return data?.full_name ?? null;
  }

  async #registerDevice(supabase, userId, deviceId) {
    const { data: dev } = await supabase
      .from("user_devices")
      .select("revoked_at")
      .eq("id", deviceId)
      .maybeSingle();
    if (dev?.revoked_at) throw new SessionError("DEVICE_REVOKED");
    const now = this.now().toISOString();
    const { error } = await supabase.from("user_devices").upsert(
      {
        id: deviceId,
        user_id: userId,
        name: this.deviceInfo.name,
        platform: this.deviceInfo.platform,
        app_version: this.deviceInfo.appVersion,
        last_seen_at: now,
      },
      { onConflict: "id" },
    );
    if (error) throw new SessionError("DEVICE_REGISTRATION_FAILED", error.message);
  }

  #watchTokenRefresh(supabase) {
    supabase.auth.onAuthStateChange(async (event, session) => {
      if (event !== "TOKEN_REFRESHED" || !session || !this.store.unlocked) return;
      await this.store.updateDevice({
        session_blob: encrypt(this.store.key, JSON.stringify(session)),
      });
    });
  }
}

module.exports = {
  DesktopSession,
  SessionError,
  isAuthRejection,
  OFFLINE_VALIDITY_DAYS,
  PRO_ROLES,
  FAILS_BEFORE_DELAY,
  FAILS_BEFORE_REVERIFY,
};

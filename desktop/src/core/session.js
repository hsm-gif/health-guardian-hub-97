// Device activation (online, verified) and offline unlock.
//
//   activate(email, password)  → online sign-in against Supabase
//   verifyMfa(code)            → TOTP second factor (mandatory for professionals)
//   unlock(password)           → offline: opens the local vault, no network needed
//   resumeOnline()             → refreshes the stored session, re-checks the device,
//                                 wipes local data if the device was revoked
"use strict";

const crypto = require("node:crypto");
const { createVault, openVault, encrypt, decrypt } = require("./vault");

const OFFLINE_VALIDITY_DAYS = 30;
const PRO_ROLES = ["doctor", "clinic_admin", "lab_technician", "supplier", "platform_admin"];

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
        dataKey = openVault(password, {
          salt: existing.vault_salt,
          wrappedKey: existing.vault_key,
        });
        vault = { salt: existing.vault_salt, wrappedKey: existing.vault_key };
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
      session_blob: session ? encrypt(dataKey, JSON.stringify(session)) : null,
      verified_at: this.now().toISOString(),
    });
    this.store.unlock(dataKey);
    this.profile = { user_id: user.id, email: user.email, roles, full_name: fullName };
    this.#watchTokenRefresh(supabase);
    return { status: "ok", profile: this.profile };
  }

  // ------------------------------------------------------------ offline unlock
  async unlock(password) {
    const device = await this.store.getDevice();
    if (!device) throw new SessionError("NOT_ACTIVATED");
    const ageDays = (this.now().getTime() - new Date(device.verified_at).getTime()) / 86_400_000;
    if (ageDays > OFFLINE_VALIDITY_DAYS) throw new SessionError("REVERIFY_REQUIRED");
    let dataKey;
    try {
      dataKey = openVault(password, { salt: device.vault_salt, wrappedKey: device.vault_key });
    } catch {
      throw new SessionError("INVALID_PASSWORD");
    }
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
   * @returns {Promise<"online"|"offline"|"revoked">}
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

module.exports = { DesktopSession, SessionError, OFFLINE_VALIDITY_DAYS };

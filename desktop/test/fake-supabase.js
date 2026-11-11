// Minimal in-memory stand-in for supabase-js, enough for the desktop core:
// auth (password, TOTP, sessions) and a chainable query builder with per-user
// row filtering that mimics Row Level Security.
"use strict";

const crypto = require("node:crypto");

function createBackend() {
  return {
    users: new Map(), // email -> { id, email, password, roles, totp?: { id, code } }
    maxRows: 1000, // like the API: never more rows than this in one response
    tables: new Map(), // name -> Map(id -> row)
    /** RLS-like visibility: (tbl, row, userId) => boolean */
    canSee: (tbl, row, userId) =>
      row.user_id === userId || row.doctor_id === userId || tbl === "user_roles",
    table(name) {
      if (!this.tables.has(name)) this.tables.set(name, new Map());
      return this.tables.get(name);
    },
  };
}

function createClientFactory(backend) {
  return function createClient() {
    let current = null; // { user, session, aal }
    const listeners = [];

    const sessionFor = (user) => ({
      access_token: `at-${user.id}-${crypto.randomUUID()}`,
      refresh_token: `rt-${user.id}`,
      user: { id: user.id, email: user.email },
    });

    const auth = {
      async signInWithPassword({ email, password }) {
        const u = backend.users.get(email);
        if (!u || u.password !== password)
          return { data: { user: null }, error: { message: "Invalid login credentials" } };
        current = { user: u, session: sessionFor(u), aal: "aal1" };
        return {
          data: { user: { id: u.id, email: u.email }, session: current.session },
          error: null,
        };
      },
      async signOut() {
        current = null;
        return { error: null };
      },
      async getSession() {
        return { data: { session: current?.session ?? null } };
      },
      async setSession({ refresh_token }) {
        const u = [...backend.users.values()].find((x) => `rt-${x.id}` === refresh_token);
        if (!u || u.revokedSessions)
          return { data: { session: null }, error: { message: "invalid refresh token" } };
        current = { user: u, session: sessionFor(u), aal: "aal2" };
        return { data: { session: current.session }, error: null };
      },
      onAuthStateChange(cb) {
        listeners.push(cb);
        return { data: { subscription: { unsubscribe() {} } } };
      },
      mfa: {
        async listFactors() {
          const u = current?.user;
          return { data: { totp: u?.totp ? [{ id: u.totp.id, status: "verified" }] : [] } };
        },
        async challengeAndVerify({ factorId, code }) {
          const u = current?.user;
          if (!u?.totp || u.totp.id !== factorId || u.totp.code !== code)
            return { error: { message: "Invalid TOTP code" } };
          current.aal = "aal2";
          return { data: {}, error: null };
        },
      },
    };

    function from(tbl) {
      const filters = [];
      let op = { kind: "select" };
      let single = null;
      let limit = Infinity;
      let offset = 0;
      const orders = [];
      const builder = {
        select() {
          return builder;
        },
        // Timestamps compare as instants, like Postgres timestamptz.
        eq(col, val) {
          filters.push((r) =>
            col.endsWith("_at") && r[col] && val
              ? Date.parse(r[col]) === Date.parse(val)
              : r[col] === val,
          );
          return builder;
        },
        gt(col, val) {
          filters.push((r) =>
            r[col] == null
              ? false
              : col.endsWith("_at")
                ? Date.parse(r[col]) > Date.parse(val)
                : r[col] > val,
          );
          return builder;
        },
        order(col, { ascending = true } = {}) {
          orders.push({ col, ascending });
          return builder;
        },
        range(from, to) {
          offset = from;
          limit = to - from + 1;
          return builder;
        },
        limit(n) {
          limit = n;
          return builder;
        },
        maybeSingle() {
          single = "maybe";
          return builder;
        },
        single() {
          single = "one";
          return builder;
        },
        upsert(row) {
          op = { kind: "upsert", row };
          return builder;
        },
        update(patch) {
          op = { kind: "update", patch };
          return builder;
        },
        then(resolve, reject) {
          return run().then(resolve, reject);
        },
      };

      async function run() {
        const uid = current?.user.id;
        if (!uid) return { data: null, error: { message: "not authenticated" } };
        const t = backend.table(tbl);
        if (tbl === "user_roles") {
          const roles = current.user.roles.map((role) => ({ role, user_id: uid }));
          return { data: roles.filter((r) => filters.every((f) => f(r))), error: null };
        }
        if (op.kind === "upsert") {
          const row = { ...op.row };
          if (row.user_id && row.user_id !== uid)
            return { data: null, error: { message: "RLS violation" } };
          if (row.doctor_id && row.doctor_id !== uid)
            return { data: null, error: { message: "RLS violation" } };
          const prev = t.get(row.id);
          if (prev?.revoked_at) return { data: null, error: { message: "RLS violation" } };
          const saved = { ...prev, ...row, updated_at: new Date().toISOString() };
          t.set(row.id, saved);
          return { data: single ? saved : [saved], error: null };
        }
        let rows = [...t.values()]
          .filter((r) => backend.canSee(tbl, r, uid))
          .filter((r) => filters.every((f) => f(r)));
        if (op.kind === "update") {
          rows = rows.filter((r) => !(tbl === "user_devices" && r.revoked_at));
          rows.forEach((r) => Object.assign(r, op.patch, { updated_at: new Date().toISOString() }));
        }
        for (const { col, ascending } of [...orders].reverse()) {
          rows.sort((x, y) => {
            const a = col.endsWith("_at") ? Date.parse(x[col] ?? 0) : String(x[col] ?? "");
            const b = col.endsWith("_at") ? Date.parse(y[col] ?? 0) : String(y[col] ?? "");
            return (a < b ? -1 : a > b ? 1 : 0) * (ascending ? 1 : -1);
          });
        }
        rows = rows.slice(offset, offset + Math.min(limit, backend.maxRows));
        if (single === "maybe") return { data: rows[0] ?? null, error: null };
        if (single === "one")
          return rows[0]
            ? { data: rows[0], error: null }
            : { data: null, error: { message: "no rows" } };
        return { data: rows, error: null };
      }
      return builder;
    }

    return { auth, from, _emit: (event, session) => listeners.forEach((l) => l(event, session)) };
  };
}

module.exports = { createBackend, createClientFactory };

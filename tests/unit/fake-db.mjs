// Minimal in-memory stand-in for the supabase-js query builder, enough for the
// server helpers that take the client as a parameter (subscription-billing,
// sms/send, my-data). Supports select/insert/update/upsert, eq/in/is filters, order, limit,
// single and maybeSingle. Each awaited step yields to the event loop, so
// concurrent callers interleave like real requests.
export function fakeDb(tables) {
  let seq = 0;
  return {
    tables,
    from(name) {
      const rows = (tables[name] ??= []);
      const filters = [];
      let op = { kind: "select" };
      let orderBy = null;
      let max = Infinity;
      const match = (r) => filters.every((test) => test(r));
      const run = () => {
        if (op.kind === "insert") {
          const added = [op.rows]
            .flat()
            .map((r) => ({ id: `row${++seq}`, created_at: new Date(seq).toISOString(), ...r }));
          rows.push(...added);
          return { data: added.map((r) => ({ ...r })), error: null };
        }
        if (op.kind === "update") {
          const hit = rows.filter(match);
          hit.forEach((r) => Object.assign(r, op.patch));
          return { data: hit.map((r) => ({ ...r })), error: null };
        }
        if (op.kind === "upsert") {
          const key = op.onConflict;
          const found = rows.find((r) => r[key] === op.row[key]);
          if (found) Object.assign(found, op.row);
          else rows.push({ ...op.row });
          return { data: null, error: null };
        }
        let out = rows.filter(match);
        if (orderBy)
          out = [...out].sort((a, b) => (a[orderBy.col] > b[orderBy.col] ? 1 : -1) * orderBy.dir);
        return { data: out.slice(0, max).map((r) => ({ ...r })), error: null };
      };
      const later = (fn) => new Promise((ok) => setTimeout(() => ok(fn()), 0));
      const q = {
        select: () => q,
        insert: (r) => ((op = { kind: "insert", rows: r }), q),
        update: (patch) => ((op = { kind: "update", patch }), q),
        upsert: (row, o) => ((op = { kind: "upsert", row, onConflict: o.onConflict }), later(run)),
        eq: (c, v) => (filters.push((r) => r[c] === v), q),
        in: (c, vs) => (filters.push((r) => vs.includes(r[c])), q),
        is: (c, v) => (filters.push((r) => (r[c] ?? null) === v), q),
        order: (col, o = {}) => ((orderBy = { col, dir: o.ascending === false ? -1 : 1 }), q),
        limit: (n) => ((max = n), q),
        single: () => later(() => ({ data: run().data[0] ?? null, error: null })),
        maybeSingle: () => later(() => ({ data: run().data[0] ?? null, error: null })),
        then: (ok, ko) => later(run).then(ok, ko),
      };
      return q;
    },
  };
}

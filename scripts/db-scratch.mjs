#!/usr/bin/env node
// Throwaway PostgreSQL for cloud sessions, where Docker and the Supabase stack
// are missing: replays every migration on a plain PostgreSQL (16 or later)
// with Supabase stand-ins (scripts/db-scratch/stubs.sql), then runs the
// self-contained RLS tests given on the command line. Never touches a hosted
// database: it only talks to 127.0.0.1 on SCRATCH_PG_PORT (54329 by default).
//
//   node scripts/db-scratch.mjs start                     create and start the cluster
//   node scripts/db-scratch.mjs test lab-security.sql …   replay migrations, run tests/rls files
//   node scripts/db-scratch.mjs test --self-contained     every self-contained test (CI)
//   node scripts/db-scratch.mjs stop
//
// The full suite (npm run test:rls) still needs the seeded local Supabase:
// only tests that create their own accounts run here.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = process.env.SCRATCH_PG_PORT ?? "54329";
const DIR = process.env.SCRATCH_PG_DIR ?? "/var/tmp/medilink-scratch-pg";
const BIN = ["/usr/lib/postgresql/17/bin", "/usr/lib/postgresql/16/bin"].find((d) => existsSync(d));
const PG = ["-h", "127.0.0.1", "-p", PORT, "-U", "supabase_admin", "-X", "-q"];
const asRoot = process.getuid?.() === 0;

function run(cmd, args, input) {
  const r = spawnSync(cmd, args, { input, encoding: "utf8" });
  return { ok: r.status === 0, out: `${r.stdout ?? ""}${r.stderr ?? ""}`, err: r.stderr ?? "" };
}
// PostgreSQL refuses to run as root: use the "postgres" system account then.
function pgCtl(args) {
  const cmd = `${BIN}/${args.join(" ")}`;
  return asRoot ? run("su", ["postgres", "-c", cmd]) : run("sh", ["-c", cmd]);
}

function start() {
  if (!BIN) throw new Error("PostgreSQL introuvable (/usr/lib/postgresql/16 ou 17).");
  if (!existsSync(join(DIR, "data", "PG_VERSION"))) {
    mkdirSync(DIR, { recursive: true });
    if (asRoot) run("chown", ["postgres", DIR]);
    const r = pgCtl(["initdb", "-D", `${DIR}/data`, "-U", "supabase_admin", "--auth=trust"]);
    if (!r.ok) throw new Error(r.out);
  }
  if (run("psql", [...PG, "-d", "postgres", "-c", "select 1"]).ok) return;
  const r = pgCtl([
    "pg_ctl",
    "-D",
    `${DIR}/data`,
    "-o",
    `"-p ${PORT} -k ${DIR}"`,
    "-l",
    `${DIR}/log`,
    "-w",
    "start",
  ]);
  if (!r.ok) throw new Error(r.out);
}

function migrate() {
  run("psql", [...PG, "-d", "postgres", "-c", "DROP DATABASE IF EXISTS medilink WITH (FORCE)"]);
  run("psql", [...PG, "-d", "postgres", "-c", "CREATE DATABASE medilink"]);
  const db = [...PG, "-v", "ON_ERROR_STOP=1", "-d", "medilink"];
  let r = run("psql", db, readFileSync(join(ROOT, "scripts/db-scratch/stubs.sql"), "utf8"));
  if (!r.ok) throw new Error(r.err);
  const dir = join(ROOT, "supabase/migrations");
  for (const f of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    // Extensions absent from a plain PostgreSQL: pg_cron, pg_net (stubbed) and
    // pgvector (embeddings become float8[] here; their functions are not run).
    const sql = readFileSync(join(dir, f), "utf8")
      .replace(/CREATE EXTENSION IF NOT EXISTS (pg_cron|pg_net|vector)[^;]*;/gi, "")
      .replace(/\bvector\((\d+)\)/g, "float8[]")
      .replace(/\bextensions\.vector\b/g, "float8[]");
    r = run(
      "psql",
      db,
      `SET search_path = public, extensions;\nSET check_function_bodies = off;\n${sql}`,
    );
    if (!r.ok) throw new Error(`${f}\n${r.err}`);
  }
  console.log("Migrations : toutes appliquées.");
}

function test(files) {
  let failed = false;
  for (const f of files) {
    console.log(`\n# ${f}`);
    const r = run(
      "psql",
      [...PG, "-d", "medilink"],
      readFileSync(join(ROOT, "tests/rls", f), "utf8"),
    );
    for (const l of r.err.split("\n")) {
      const m = l.match(/(PASS .*)$/);
      if (m) console.log(m[1]);
    }
    if (!r.ok || /ERROR/.test(r.err)) {
      failed = true;
      console.log(
        r.err
          .split("\n")
          .filter((l) => /ERROR|FAIL/.test(l))
          .join("\n"),
      );
    }
  }
  console.log(failed ? "\nRLS : échec(s)" : "\nRLS : toutes les vérifications passent");
  return !failed;
}

const [cmd, ...rest] = process.argv.slice(2);
try {
  if (cmd === "start") start();
  else if (cmd === "stop") pgCtl(["pg_ctl", "-D", `${DIR}/data`, "stop"]);
  else if (cmd === "test") {
    // --self-contained: every tests/rls file whose header says it creates its
    // own accounts ("Self-contained"); the others need npm run db:seed.
    const files =
      rest[0] === "--self-contained"
        ? readdirSync(join(ROOT, "tests/rls"))
            .filter((f) => f.endsWith(".sql"))
            .filter((f) => /self-contained/i.test(readFileSync(join(ROOT, "tests/rls", f), "utf8")))
            .sort()
        : rest;
    if (!files.length) throw new Error("Aucun fichier de test.");
    start();
    migrate();
    if (!test(files)) process.exit(1);
  } else {
    console.log("Usage : node scripts/db-scratch.mjs start | test <fichiers tests/rls> | stop");
    process.exit(1);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}

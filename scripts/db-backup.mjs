#!/usr/bin/env node
// Backups of the LOCAL database and restore exercise (docs/PLAN-PERFECTIONNEMENT.md,
// P3 / E2; procedure in docs/MISE-EN-PRODUCTION.md, § Sauvegardes):
//
//   npm run db:backup                     dump of the local base into backups/
//   npm run db:restore -- <file> [db]     restore into a SEPARATE database
//                                         (default medilink_restore), never over
//                                         the working base
//   npm run db:restore -- --verify [db]   compare the row counts of every table
//                                         of the working base and of the copy
//
// The dump holds the schemas public, auth and storage (data and structure,
// pg_dump custom format). Backups contain health data: backups/ is not tracked
// by Git; keep copies encrypted. Refuses to run on anything but the local
// Supabase container.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
if (process.platform === "win32") {
  const bin = "C:\\Program Files\\Docker\\Docker\\resources\\bin";
  if (existsSync(bin) && !(process.env.PATH ?? "").includes(bin))
    process.env.PATH = `${bin};${process.env.PATH}`;
}
const projectId = readFileSync(join(ROOT, "supabase/config.toml"), "utf8").match(
  /project_id\s*=\s*"([^"]+)"/,
)[1];
const CONTAINER = `supabase_db_${projectId}`;
const SCHEMAS = ["public", "auth", "storage"];
const DIR = join(ROOT, "backups");

function docker(args, input) {
  const r = spawnSync("docker", args, {
    input,
    encoding: input === undefined ? "buffer" : "utf8",
    maxBuffer: 2 * 1024 * 1024 * 1024,
  });
  if (r.error) throw new Error(`Docker introuvable : ${r.error.message}`);
  return r;
}
const psql = (db, sql) => {
  const r = spawnSync(
    "docker",
    ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-d", db, "-At", "-v", "ON_ERROR_STOP=1"],
    { input: sql, encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error((r.stderr || r.stdout).trim());
  return r.stdout.trim();
};

function ensureLocal() {
  const r = docker(["inspect", "-f", "{{.State.Running}}", CONTAINER]);
  if (r.status !== 0 || !String(r.stdout).includes("true")) {
    throw new Error(`Base locale ${CONTAINER} arrêtée : lancer npm run db:start.`);
  }
}

function backup() {
  ensureLocal();
  mkdirSync(DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const file = join(DIR, `medilink-local-${stamp}.dump`);
  const r = docker([
    "exec",
    CONTAINER,
    "pg_dump",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-Fc",
    "--no-owner",
    "--no-privileges",
    ...SCHEMAS.flatMap((s) => ["-n", s]),
  ]);
  if (r.status !== 0) throw new Error(String(r.stderr));
  writeFileSync(file, r.stdout);
  const mb = (statSync(file).size / 1048576).toFixed(1);
  console.log(`Sauvegarde : backups/${basename(file)} (${mb} Mo, schémas ${SCHEMAS.join(", ")}).`);
}

function restore(file, db) {
  ensureLocal();
  if (!/^[a-z_][a-z0-9_]*$/.test(db) || db === "postgres") {
    throw new Error("Base cible invalide : une base séparée, jamais « postgres ».");
  }
  const path = existsSync(file) ? file : join(DIR, file);
  if (!existsSync(path)) throw new Error(`Fichier introuvable : ${file}`);
  psql("postgres", `DROP DATABASE IF EXISTS ${db} WITH (FORCE); CREATE DATABASE ${db};`);
  // Roles and extensions the Supabase schemas expect, as in the working base.
  const ext = psql(
    "postgres",
    "SELECT string_agg(format('CREATE EXTENSION IF NOT EXISTS %I WITH SCHEMA %I;', e.extname, n.nspname), ' ') FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname NOT IN ('plpgsql','pg_cron','pg_net','pg_graphql','supabase_vault','pgsodium');",
  );
  psql(db, `CREATE SCHEMA IF NOT EXISTS extensions; ${ext}`);
  const tmp = `/tmp/${basename(path)}`;
  docker(["cp", path, `${CONTAINER}:${tmp}`]);
  const r = docker([
    "exec",
    CONTAINER,
    "pg_restore",
    "-U",
    "postgres",
    "-d",
    db,
    "--no-owner",
    "--no-privileges",
    tmp,
  ]);
  docker(["exec", CONTAINER, "rm", "-f", tmp]);
  // pg_restore exits 1 on warnings (objects of the platform it cannot recreate
  // here, such as cron jobs): the row-count check below is the real test.
  const errors = String(r.stderr)
    .split("\n")
    .filter((l) => /error/i.test(l));
  console.log(
    `Restauration dans « ${db} » terminée${errors.length ? ` (${errors.length} avertissement(s) de pg_restore)` : ""}.`,
  );
  for (const l of errors.slice(0, 8)) console.log(`  ${l.trim().slice(0, 160)}`);
  verify(db);
}

function counts(db) {
  const sql = `SELECT string_agg(format('SELECT %L AS t, count(*) AS n FROM %I.%I', schemaname || '.' || tablename, schemaname, tablename), ' UNION ALL ')
    FROM pg_tables WHERE schemaname IN (${SCHEMAS.map((s) => `'${s}'`).join(",")})`;
  const union = psql(db, sql);
  const rows = psql(db, `${union};`);
  return Object.fromEntries(
    rows
      .split("\n")
      .filter(Boolean)
      .map((l) => {
        const [t, n] = l.split("|");
        return [t, Number(n)];
      }),
  );
}

function verify(db) {
  ensureLocal();
  const source = counts("postgres");
  const copy = counts(db);
  const tables = Object.keys(source);
  const diff = tables.filter((t) => source[t] !== copy[t]);
  const rows = tables.reduce((n, t) => n + source[t], 0);
  if (diff.length) {
    console.log(`ÉCHEC : ${diff.length} table(s) différente(s) sur ${tables.length} :`);
    for (const t of diff.slice(0, 20))
      console.log(`  ${t} : ${source[t]} → ${copy[t] ?? "absente"}`);
    process.exit(1);
  }
  // The security rules too: a policy that cannot be recreated is a silent hole.
  const objects = (d) =>
    psql(
      d,
      `SELECT (SELECT count(*) FROM pg_policies WHERE schemaname IN ('public','storage'))
         || '|' || (SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace)
         || '|' || (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
                    WHERE NOT t.tgisinternal AND c.relnamespace = 'public'::regnamespace)`,
    );
  const [a, b] = [objects("postgres"), objects(db)];
  if (a !== b) {
    console.log(`ÉCHEC : règles d'accès | fonctions | déclencheurs : ${a} → ${b}`);
    process.exit(1);
  }
  const [policies, functions, triggers] = a.split("|");
  console.log(
    `Vérifié : ${tables.length} tables, ${rows} lignes, ${policies} règles d'accès, ${functions} fonctions, ${triggers} déclencheurs, identiques dans « ${db} ».`,
  );
}

const [cmd, ...rest] = process.argv.slice(2);
try {
  if (cmd === "backup") backup();
  else if (cmd === "restore" && rest[0] === "--verify") verify(rest[1] ?? "medilink_restore");
  else if (cmd === "restore" && rest[0]) restore(rest[0], rest[1] ?? "medilink_restore");
  else {
    console.log(
      "Usage : npm run db:backup | npm run db:restore -- <fichier> [base] | npm run db:restore -- --verify [base]",
    );
    process.exit(1);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}

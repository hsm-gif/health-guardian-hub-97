#!/usr/bin/env node
// Local Supabase for testing the whole platform on one machine (Docker needed).
//
//   node scripts/db-local.mjs start     start the stack, apply pending migrations, write .env.local
//   node scripts/db-local.mjs migrate   apply pending migrations only
//   node scripts/db-local.mjs stop      stop the stack (data kept)
//
// Why not plain `supabase start`: an early Lovable migration
// (20260525091448) adds policies on realtime.messages. On the hosted project
// the migration role owned that table; in the current local image the Realtime
// service owns it, so the CLI stops with "must be owner of table messages".
// Here each migration runs as `postgres` like the CLI does, and only a file
// refused for ownership of a Supabase-managed table is replayed as the local
// superuser. Applied versions are recorded in supabase_migrations.schema_migrations.
//
// Local only: the cron jobs that call the hosted app are pointed at the local
// dev server (http://host.docker.internal:8080) so a test database never
// triggers production.
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATIONS = join(ROOT, "supabase/migrations");
// Services the app does not use locally (no edge functions, no log analytics).
const EXCLUDE = ["-x", "edge-runtime,logflare,vector"];

// Docker Desktop on Windows: its CLI may not be on PATH in shells opened before install.
if (process.platform === "win32") {
  const bin = "C:\\Program Files\\Docker\\Docker\\resources\\bin";
  if (existsSync(bin) && !(process.env.PATH ?? "").includes(bin))
    process.env.PATH = `${bin};${process.env.PATH}`;
}
const projectId = readFileSync(join(ROOT, "supabase/config.toml"), "utf8").match(
  /project_id\s*=\s*"([^"]+)"/,
)?.[1];
if (!projectId) throw new Error("project_id introuvable dans supabase/config.toml");
const DB = `supabase_db_${projectId}`;

const sh = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: "inherit",
    shell: process.platform === "win32",
    ...opts,
  });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} : échec (${r.status})`);
};
const supabase = (args) => sh("npx", ["--yes", "supabase", ...args]);
const volumeExists = () => {
  const r = spawnSync("docker", ["volume", "ls", "-q", "--filter", `name=^${DB}$`], {
    encoding: "utf8",
  });
  return r.status === 0 && r.stdout.trim() === DB;
};

/** Runs SQL in the local database container as the given role. */
function psql(user, sql, { transaction = false } = {}) {
  const args = [
    "exec",
    "-i",
    "-e",
    "PGPASSWORD=postgres",
    DB,
    "psql",
    "-h",
    "127.0.0.1",
    "-U",
    user,
    "-d",
    "postgres",
    "-X",
    "-q",
    "-v",
    "ON_ERROR_STOP=1",
    "-At",
  ];
  if (transaction) args.push("--single-transaction");
  return spawnSync("docker", args, { input: sql, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}
const must = (r, what) => {
  if (r.status !== 0) throw new Error(`${what} :\n${r.stderr || r.stdout}`);
  return r.stdout.trim();
};

function migrate() {
  must(
    psql(
      "supabase_admin",
      `CREATE SCHEMA IF NOT EXISTS supabase_migrations;
       CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (version text PRIMARY KEY, statements text[], name text);`,
    ),
    "table des migrations",
  );
  const applied = new Set(
    must(psql("postgres", "SELECT version FROM supabase_migrations.schema_migrations;"), "versions")
      .split(/\s+/)
      .filter(Boolean),
  );
  const files = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  let done = 0;
  for (const file of files) {
    const version = file.split("_")[0];
    if (applied.has(version)) continue;
    const sql = readFileSync(join(MIGRATIONS, file), "utf8");
    let r = psql("postgres", sql, { transaction: true });
    let as = "postgres";
    if (r.status !== 0 && /must be owner|permission denied/i.test(r.stderr)) {
      // Rolled back as a whole (single transaction): replay as the local superuser.
      r = psql("supabase_admin", sql, { transaction: true });
      as = "supabase_admin";
    }
    must(r, `Migration ${file}`);
    const name = file.slice(version.length + 1, -4).replace(/'/g, "''");
    must(
      psql(
        "supabase_admin",
        `INSERT INTO supabase_migrations.schema_migrations (version, statements, name) VALUES ('${version}', '{}', '${name}') ON CONFLICT DO NOTHING;`,
      ),
      "enregistrement",
    );
    done++;
    console.log(`✓ ${file}${as === "postgres" ? "" : "  (rejouée en superutilisateur local)"}`);
  }
  // Local only: cron jobs call the local dev server instead of the hosted app.
  const retargeted = psql(
    "supabase_admin",
    `DO $$ BEGIN
       IF to_regclass('cron.job') IS NOT NULL THEN
         UPDATE cron.job SET command = regexp_replace(command, 'https://[a-z0-9.-]+\\.lovable\\.app', 'http://host.docker.internal:8080', 'g')
         WHERE command ~ 'lovable\\.app';
       END IF;
     END $$;`,
  );
  must(retargeted, "tâches cron locales");
  console.log(`${done} migration(s) appliquée(s), ${files.length} au total.`);
}

function writeEnvLocal() {
  const out = execFileSync("npx", ["--yes", "supabase", "status", "-o", "env"], {
    cwd: ROOT,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  const get = (k) => out.match(new RegExp(`^${k}="?([^"\\r\\n]+)"?`, "m"))?.[1];
  const url = get("API_URL");
  const anon = get("ANON_KEY");
  const service = get("SERVICE_ROLE_KEY");
  if (!url || !anon || !service)
    throw new Error("Clés locales introuvables dans `supabase status`.");
  const file = join(ROOT, ".env.local");
  // Keep the encryption key across restarts so saved payment secrets stay readable.
  const previous = existsSync(file) ? readFileSync(file, "utf8") : "";
  const encKey =
    previous.match(/^PAYMENT_ENCRYPTION_KEY=(.+)$/m)?.[1] ?? randomBytes(32).toString("base64");
  writeFileSync(
    file,
    [
      "# Local Supabase (scripts/db-local.mjs). Not committed: *.local is in .gitignore.",
      `SUPABASE_URL=${url}`,
      `SUPABASE_PUBLISHABLE_KEY=${anon}`,
      `SUPABASE_SERVICE_ROLE_KEY=${service}`,
      `VITE_SUPABASE_URL=${url}`,
      `VITE_SUPABASE_PUBLISHABLE_KEY=${anon}`,
      "VITE_SUPABASE_PROJECT_ID=local",
      "PUBLIC_SITE_URL=http://localhost:8080",
      `PAYMENT_ENCRYPTION_KEY=${encKey}`,
      "",
    ].join("\n"),
  );
  console.log(`.env.local écrit (${url}).`);
}

const cmd = process.argv[2] ?? "start";
if (cmd === "start") {
  if (volumeExists()) {
    supabase(["start", ...EXCLUDE]);
  } else {
    // Fresh database: start with an empty migration folder, then migrate here.
    const work = mkdtempSync(join(tmpdir(), "medilink-supabase-"));
    mkdirSync(join(work, "supabase"));
    copyFileSync(join(ROOT, "supabase/config.toml"), join(work, "supabase/config.toml"));
    // The e-mail templates named by config.toml (content_path), without which
    // the CLI refuses to start.
    cpSync(join(ROOT, "supabase/templates"), join(work, "supabase/templates"), { recursive: true });
    supabase(["--workdir", work, "start", ...EXCLUDE]);
  }
  migrate();
  writeEnvLocal();
  console.log("\nBase locale prête. Ensuite : npm run db:seed puis npm run dev:local");
} else if (cmd === "migrate") {
  migrate();
} else if (cmd === "stop") {
  supabase(["stop"]);
} else {
  console.error("Usage : node scripts/db-local.mjs start|migrate|stop");
  process.exit(1);
}

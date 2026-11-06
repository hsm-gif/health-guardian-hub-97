// Row-level security tests on the LOCAL Supabase (npm run db:start, then
// npm run db:seed). Each tests/rls/*.sql file runs in a rolled-back
// transaction and prints PASS lines; any FAIL or SQL error stops it.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(DIR, "..", "..");
if (process.platform === "win32") {
  const bin = "C:\\Program Files\\Docker\\Docker\\resources\\bin";
  if (existsSync(bin) && !(process.env.PATH ?? "").includes(bin))
    process.env.PATH = `${bin};${process.env.PATH}`;
}
const projectId = readFileSync(join(ROOT, "supabase/config.toml"), "utf8").match(
  /project_id\s*=\s*"([^"]+)"/,
)[1];
const DB = `supabase_db_${projectId}`;

let failed = false;
for (const file of readdirSync(DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort()) {
  console.log(`\n# ${file}`);
  const r = spawnSync(
    "docker",
    [
      "exec",
      "-i",
      "-e",
      "PGPASSWORD=postgres",
      DB,
      "psql",
      "-h",
      "127.0.0.1",
      "-U",
      "supabase_admin",
      "-d",
      "postgres",
      "-X",
      "-q",
    ],
    { input: readFileSync(join(DIR, file), "utf8"), encoding: "utf8" },
  );
  if (r.error || /No such container|is not running/.test(r.stderr ?? "")) {
    console.error("Base locale introuvable : lancez npm run db:start puis npm run db:seed.");
    process.exit(1);
  }
  const lines = (r.stderr ?? "").split(/\r?\n/);
  for (const l of lines) {
    const m = l.match(/(PASS .*)$/);
    if (m) console.log(m[1]);
  }
  if (r.status !== 0) {
    failed = true;
    console.log(lines.filter((l) => /ERROR|FAIL/.test(l)).join("\n"));
  }
}
console.log(failed ? "\nRLS: failure(s)" : "\nRLS: all checks passed");
process.exit(failed ? 1 : 0);

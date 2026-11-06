// Generates desktop/config.json from the web app's environment (../.env) and
// copies the brand icon. Only public values are used: the Supabase URL and the
// publishable (anon) key, which are designed to be shipped to clients.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const desktop = join(here, "..");
const root = join(desktop, "..");

function readEnv(file) {
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, "utf8")
      .split(/\r?\n/)
      .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2]]),
  );
}

const env = { ...readEnv(join(root, ".env")), ...process.env };
const config = {
  supabaseUrl: env.MEDILINK_SUPABASE_URL ?? env.VITE_SUPABASE_URL,
  supabaseAnonKey: env.MEDILINK_SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY,
  webUrl:
    env.MEDILINK_WEB_URL ?? "https://project--fd34352a-1199-443d-af26-c47f8e6f18e3.lovable.app",
  // Update channel built into this installer: "stable" (default) or "beta".
  updateChannel: env.MEDILINK_UPDATE_CHANNEL ?? "stable",
};
if (!["stable", "beta"].includes(config.updateChannel)) {
  console.error(`MEDILINK_UPDATE_CHANNEL invalide : ${config.updateChannel} (stable ou beta)`);
  process.exit(1);
}
const missing = Object.entries(config)
  .filter(([, v]) => !v)
  .map(([k]) => k);
if (missing.length) {
  console.error(`Configuration incomplète : ${missing.join(", ")} (voir desktop/README.md)`);
  process.exit(1);
}
writeFileSync(join(desktop, "config.json"), JSON.stringify(config, null, 2) + "\n");

mkdirSync(join(desktop, "build"), { recursive: true });
copyFileSync(join(root, "public", "icon-512.png"), join(desktop, "build", "icon.png"));
copyFileSync(join(root, "public", "favicon.svg"), join(desktop, "renderer", "logo.svg"));
console.log(`config.json prêt (web: ${config.webUrl})`);

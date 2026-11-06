// Builds, then publishes a MediLink Desktop release to the update server
// (docs/PLAN-V2.md, lot D1). The release is created in "beta" (or "draft");
// promote it to stable from /admin/desktop-releases.
//
//   SUPABASE_SERVICE_ROLE_KEY=... npm run release -- [--platform win] [--status beta|draft]
//       [--notes-fr "..."] [--notes-ar "..."] [--skip-build] [--allow-unsigned]
//
// The service role key is only used here, on the build machine or in CI, and
// never ends up in the installer.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

const desktop = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(desktop, "..");
const PLATFORM_KEYS = { win32: "win", darwin: "mac", linux: "linux" };
const EXT = { win: ".exe", mac: ".dmg", linux: ".AppImage" };

const { values: args } = parseArgs({
  options: {
    platform: { type: "string", default: PLATFORM_KEYS[process.platform] },
    status: { type: "string", default: "beta" },
    "notes-fr": { type: "string" },
    "notes-ar": { type: "string" },
    "skip-build": { type: "boolean", default: false },
    "allow-unsigned": { type: "boolean", default: false },
  },
});

function fail(msg) {
  console.error(`release : ${msg}`);
  process.exit(1);
}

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
const supabaseUrl = env.MEDILINK_SUPABASE_URL ?? env.VITE_SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
const platform = args.platform;

if (!EXT[platform]) fail(`plateforme inconnue « ${platform} » (win, mac ou linux)`);
if (!["beta", "draft"].includes(args.status)) fail("--status doit valoir beta ou draft");
if (!supabaseUrl || !serviceKey)
  fail("définir MEDILINK_SUPABASE_URL (ou VITE_SUPABASE_URL) et SUPABASE_SERVICE_ROLE_KEY");
// Unsigned Windows updates trigger SmartScreen and skip the publisher check.
if (platform === "win" && !args["allow-unsigned"] && !env.CSC_LINK && !env.WIN_CSC_LINK) {
  fail(
    "certificat de signature absent (CSC_LINK / CSC_KEY_PASSWORD). --allow-unsigned pour une bêta interne.",
  );
}

const { version } = JSON.parse(readFileSync(join(desktop, "package.json"), "utf8"));

if (!args["skip-build"]) {
  const r = spawnSync("npm", ["run", `dist:${platform}`], {
    cwd: desktop,
    stdio: "inherit",
    shell: true,
  });
  if (r.status !== 0) fail("la génération de l'installeur a échoué");
}

const dist = join(desktop, "dist");
const fileName = existsSync(dist)
  ? readdirSync(dist).find((f) => f.endsWith(EXT[platform]) && f.includes(version))
  : undefined;
if (!fileName) fail(`installeur ${EXT[platform]} de la version ${version} introuvable dans dist/`);

const installerPath = join(dist, fileName);
const blockmapPath = `${installerPath}.blockmap`;
const installer = readFileSync(installerPath);
const sha512 = createHash("sha512").update(installer).digest("base64");
const size = statSync(installerPath).size;

const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

const { data: existing } = await supabase
  .from("desktop_releases")
  .select("id")
  .eq("version", version)
  .eq("platform", platform)
  .maybeSingle();
if (existing)
  fail(
    `la version ${version} (${platform}) existe déjà : incrémenter "version" dans desktop/package.json`,
  );

const base = `${platform}/${version}/${fileName}`;
const bucket = supabase.storage.from("desktop-releases");
console.log(`Envoi de ${fileName} (${(size / 1024 / 1024).toFixed(1)} Mo)…`);
const up = await bucket.upload(base, installer, {
  upsert: true,
  contentType: "application/octet-stream",
});
if (up.error) fail(`envoi de l'installeur : ${up.error.message}`);

let blockmap = null;
if (existsSync(blockmapPath)) {
  const upB = await bucket.upload(`${base}.blockmap`, readFileSync(blockmapPath), {
    upsert: true,
    contentType: "application/octet-stream",
  });
  if (upB.error) fail(`envoi du block map : ${upB.error.message}`);
  blockmap = `${base}.blockmap`;
}

const { error } = await supabase.from("desktop_releases").insert({
  version,
  platform,
  status: args.status,
  file_name: fileName,
  storage_path: base,
  blockmap_path: blockmap,
  sha512,
  size,
  release_notes_fr: args["notes-fr"] ?? null,
  release_notes_ar: args["notes-ar"] ?? null,
  published_at: args.status === "draft" ? null : new Date().toISOString(),
});
if (error) fail(`enregistrement : ${error.message}`);

console.log(
  `Version ${version} (${platform}) publiée en ${args.status}. Passage en stable : /admin/desktop-releases`,
);

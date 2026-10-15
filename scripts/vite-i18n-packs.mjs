// Vite plugin (É10): `import pack from "virtual:i18n-pack/fr"` returns the
// French dictionary only, built at build time (and in dev) from src/i18n by
// src/i18n/core/packs.ts. The sources keep their format (one file per area,
// three languages side by side); only the shipped JavaScript is split.
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src", "i18n");
const PREFIX = "virtual:i18n-pack/";
const require = createRequire(join(ROOT, "package.json"));

function tsFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) tsFiles(p, out);
    else if (name.endsWith(".ts")) out.push(p);
  }
  return out;
}

/** Transpiles src/i18n to plain modules in a temporary folder; returns core/packs. */
async function loadPacksModule() {
  const ts = require("typescript");
  const out = mkdtempSync(join(tmpdir(), "medilink-i18n-"));
  for (const file of tsFiles(SRC)) {
    let js = ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    js = js.replace(/from "(\.{1,2}\/[^"]+)"/g, (_, spec) => `from "${spec}.mjs"`);
    const target = join(out, relative(SRC, file)).replace(/\.ts$/, ".mjs");
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, js);
  }
  return import(pathToFileURL(join(out, "core", "packs.mjs")).href);
}

/** The merged dictionaries of each language, before fallback (for tests). */
export async function computeDicts() {
  return (await loadPacksModule()).buildDicts();
}

/** One pack per language, as shipped to the browser. */
export async function computePacks() {
  const { buildDicts, buildPack, PACK_LANGS } = await loadPacksModule();
  const dicts = buildDicts();
  return Object.fromEntries(PACK_LANGS.map((l) => [l, buildPack(l, dicts)]));
}

export function i18nPacks() {
  let packs = null;
  return {
    name: "medilink-i18n-packs",
    resolveId(id) {
      if (id.startsWith(PREFIX)) return "\0" + id;
    },
    async load(id) {
      if (!id.startsWith("\0" + PREFIX)) return;
      const lang = id.slice(PREFIX.length + 1);
      for (const f of tsFiles(SRC)) this.addWatchFile(f);
      packs ??= await computePacks();
      if (!packs[lang]) throw new Error(`Langue inconnue : ${lang}`);
      return `export default ${JSON.stringify(packs[lang])};`;
    },
    // Dev server: a translation edit rebuilds the packs.
    watchChange(id) {
      if (id.startsWith(SRC)) packs = null;
    },
    handleHotUpdate({ file, server }) {
      if (!file.startsWith(SRC)) return;
      packs = null;
      for (const env of Object.values(server.environments ?? {})) {
        for (const lang of ["ar", "fr", "en", "ber"]) {
          const mod = env.moduleGraph?.getModuleById("\0" + PREFIX + lang);
          if (mod) env.moduleGraph.invalidateModule(mod);
        }
      }
    },
  };
}

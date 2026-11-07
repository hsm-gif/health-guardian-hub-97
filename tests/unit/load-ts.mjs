// Minimal TS loader for unit checks without a test framework: transpiles a
// source file with the project's TypeScript and imports it. Bare imports are
// resolved from the project's node_modules.
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(join(ROOT, "package.json"));
const ts = require("typescript");
const OUT = mkdtempSync(join(tmpdir(), "medilink-unit-"));
// Transpiled files, by source path without extension: each module once.
const transpiled = new Map();

// Relative entries ("./provider") are transpiled too, next to the importer;
// their own package imports ("libphonenumber-js") are resolved automatically.
function transpile(relPath, imports, auto = false) {
  let js = ts.transpileModule(readFileSync(join(ROOT, relPath), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  if (auto) {
    const bare = [...js.matchAll(/from "([^".][^"]*)"/g)].map((m) => m[1]);
    imports = [...new Set([...imports, ...bare.filter((b) => !b.startsWith("@/"))])];
  }
  // Relative imports are followed at any depth (print-document -> letterhead -> html-escape).
  // The "@/" alias (src/) is followed the same way (provider -> @/lib/log).
  const relative = [...js.matchAll(/from "((?:\.{1,2}|@)\/[^"]*)"/g)].map((m) => m[1]);
  imports = [...new Set([...imports, ...relative])];
  for (const name of imports) {
    const local = name.startsWith("@/")
      ? posix.join("src", name.slice(2))
      : name.startsWith(".")
        ? posix.join(posix.dirname(relPath), name)
        : null;
    const target = local
      ? (transpiled.get(local) ?? transpile(`${local}.ts`, [], true))
      : require.resolve(name);
    js = js.replaceAll(`from "${name}"`, `from ${JSON.stringify(pathToFileURL(target).href)}`);
  }
  const file = join(OUT, relPath.replace(/[\/]/g, "_") + ".mjs");
  writeFileSync(file, js);
  transpiled.set(relPath.replace(/\.ts$/, ""), file);
  return file;
}

export async function loadTs(relPath, bareImports = []) {
  return import(pathToFileURL(transpile(relPath, bareImports)).href);
}

let failures = 0;
export function check(name, ok) {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}
export function done() {
  console.log(failures ? `\n${failures} failure(s)` : "\nAll checks passed");
  process.exit(failures ? 1 : 0);
}
export { ROOT };

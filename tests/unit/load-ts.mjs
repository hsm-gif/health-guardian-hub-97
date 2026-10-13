// Minimal TS loader for unit checks without a test framework: transpiles a
// source file with the project's TypeScript and imports it. Bare imports are
// resolved from the project's node_modules.
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(join(ROOT, "package.json"));
const ts = require("typescript");
const OUT = mkdtempSync(join(tmpdir(), "medilink-unit-"));

export async function loadTs(relPath, bareImports = []) {
  let js = ts.transpileModule(readFileSync(join(ROOT, relPath), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const name of bareImports) {
    js = js.replaceAll(`from "${name}"`, `from ${JSON.stringify(pathToFileURL(require.resolve(name)).href)}`);
  }
  const file = join(OUT, relPath.replace(/[\/]/g, "_") + ".mjs");
  writeFileSync(file, js);
  return import(pathToFileURL(file).href);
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

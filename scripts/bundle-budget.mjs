// JavaScript budget per route (É7, performance), measured on the build:
//   npx vite build && npm run size
// Reads TanStack Start's build manifest (files preloaded by each route) and
// sums the gzip size of the files each page adds on top of the shared entry.
// - ROUTE_BUDGET: what one page adds (its code + its layouts) — 200 KB.
// - ENTRY_BUDGET: the shared entry loaded by every page (React, router,
//   Supabase, Arabic translations). Lowered as the entry shrinks; see
//   docs/PLAN-FINALISATION.md (É7).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

export const ROUTE_BUDGET = 200 * 1024;
export const ENTRY_BUDGET = 300 * 1024;
/** Pages whose purpose is a heavy library, with their own budget and the reason. */
export const EXCEPTIONS = {
  "/_authenticated/teleconsultation/$id": { budget: 300 * 1024, reason: "vidéo LiveKit" },
  "/_authenticated/live/$id": { budget: 300 * 1024, reason: "vidéo LiveKit" },
  "/g/$token": { budget: 300 * 1024, reason: "vidéo LiveKit" },
  "/_authenticated/admin/epidemiology": { budget: 230 * 1024, reason: "graphiques recharts" },
  "/_authenticated/clinic/analytics": { budget: 230 * 1024, reason: "graphiques recharts" },
};
export const budgetOf = (route) => EXCEPTIONS[route]?.budget ?? ROUTE_BUDGET;

/**
 * @param {{ routes: Record<string, { children?: string[], preloads?: string[] }>, clientEntry?: string }} manifest
 * @param {(file: string) => number} sizeOf gzip size of a preloaded file
 */
export function routeCosts(manifest, sizeOf) {
  const { routes, clientEntry } = manifest;
  const parent = {};
  for (const [id, r] of Object.entries(routes)) for (const c of r.children ?? []) parent[c] = id;

  // Since TanStack Start 1.168.60 the entry is only listed in the root preloads.
  const entryFiles = new Set(
    [clientEntry, ...(routes.__root__?.preloads ?? [])].filter((f) => typeof f === "string"),
  );
  const entry = [...entryFiles].reduce((n, f) => n + sizeOf(f), 0);

  const costs = [];
  for (const id of Object.keys(routes)) {
    if (id === "__root__" || id.startsWith("/api/") || routes[id].children?.length) continue;
    const files = new Set();
    for (let cur = id; cur && cur !== "__root__"; cur = parent[cur]) {
      for (const f of routes[cur]?.preloads ?? []) if (!entryFiles.has(f)) files.add(f);
    }
    costs.push({ route: id, bytes: [...files].reduce((n, f) => n + sizeOf(f), 0) });
  }
  costs.sort((a, b) => b.bytes - a.bytes);
  return { entry, costs };
}

const kb = (n) => `${(n / 1024).toFixed(0)} ko`;

async function main() {
  const root = process.cwd();
  const serverDir = join(root, ".output", "server");
  const name = readdirSync(serverDir).find((f) => f.startsWith("_tanstack-start-manifest"));
  if (!name) {
    console.error("Manifeste introuvable : lancer d'abord `npx vite build`.");
    process.exit(2);
  }
  const mod = await import(pathToFileURL(join(serverDir, name)).href);
  const manifest = mod.tsrStartManifest();
  const cache = new Map();
  const sizeOf = (href) => {
    if (!cache.has(href)) {
      const file = join(root, ".output", "public", href.replace(/^\//, ""));
      cache.set(href, gzipSync(readFileSync(file)).length);
    }
    return cache.get(href);
  };

  const { entry, costs } = routeCosts(manifest, sizeOf);
  const over = costs.filter((c) => c.bytes > budgetOf(c.route));
  console.log(`Entrée commune : ${kb(entry)} (budget ${kb(ENTRY_BUDGET)})`);
  console.log(`Pages : ${costs.length}, budget ${kb(ROUTE_BUDGET)} par page en plus de l'entrée`);
  console.log("Les 10 pages les plus lourdes :");
  for (const c of costs.slice(0, 10)) {
    const ex = EXCEPTIONS[c.route];
    const note = ex ? `  (exception ${kb(ex.budget)} : ${ex.reason})` : "";
    console.log(`  ${kb(c.bytes).padStart(7)}  ${c.route}${note}`);
  }
  for (const c of over) console.log(`HORS BUDGET ${c.route} : ${kb(c.bytes)}`);
  if (entry > ENTRY_BUDGET) console.log(`HORS BUDGET entrée commune : ${kb(entry)}`);
  process.exit(over.length || entry > ENTRY_BUDGET ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();

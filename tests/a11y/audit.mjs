// Accessibility audit (É7, WCAG 2.1 AA) of the public pages with axe-core,
// in Arabic, French and English, light and dark themes.
//
//   npm i --no-save axe-core          # once (kept out of the lockfile)
//   npm run dev                        # or any server on BASE_URL
//   node tests/a11y/audit.mjs          # BASE_URL=http://localhost:8080 by default
//
// Exits non-zero on any violation. ROUTES, LANGS or THEMES can be narrowed
// with comma-separated environment variables of the same name.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PUBLIC_ROUTES } from "../visual-rtl/routes.mjs";

const require = createRequire(import.meta.url);
const BASE_URL = process.env.BASE_URL ?? "http://localhost:8080";
const pick = (env, all) => (process.env[env] ? process.env[env].split(",") : all);

export const A11Y_ROUTES = [
  ...PUBLIC_ROUTES.map((r) => r.path),
  "/medecins",
  "/aide",
  "/pharmacist-signup",
  "/design",
];
const ROUTES = pick("ROUTES", A11Y_ROUTES);
const LANGS = pick("LANGS", ["ar", "fr", "en"]);
const THEMES = pick("THEMES", ["light", "dark"]);
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

let axeSource;
try {
  axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
} catch {
  console.error("axe-core manquant : lancer `npm i --no-save axe-core`.");
  process.exit(2);
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
const byRule = new Map();
let pages = 0;

for (const theme of THEMES) {
  for (const lang of LANGS) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme: theme,
      reducedMotion: "reduce",
    });
    await context.addInitScript(
      ([l, t]) => {
        localStorage.setItem("lang", l);
        localStorage.setItem("theme", t);
      },
      [lang, theme],
    );
    const page = await context.newPage();
    for (const path of ROUTES) {
      try {
        await page.goto(`${BASE_URL}${path}`, { waitUntil: "load", timeout: 30000 });
        // Hydrated and rendered in the requested language (SSR renders Arabic).
        await page.waitForFunction((l) => document.documentElement.dataset.i18nReady === l, lang, {
          timeout: 30000,
        });
        // Let entrance animations finish (opacity 0 would read as low contrast).
        await page.waitForTimeout(1500);
        await page.addScriptTag({ content: axeSource });
        const results = await page.evaluate(
          (tags) => window.axe.run(document, { runOnly: { type: "tag", values: tags } }),
          TAGS,
        );
        pages++;
        for (const v of results.violations) {
          const entry = byRule.get(v.id) ?? {
            impact: v.impact,
            help: v.help,
            url: v.helpUrl,
            where: new Map(),
          };
          for (const n of v.nodes) {
            const key = `${path} ${n.target.join(" ")}`;
            if (entry.where.has(key)) continue;
            const d = n.any?.[0]?.data;
            const contrast = d?.contrastRatio
              ? ` ${d.fgColor} sur ${d.bgColor} = ${d.contrastRatio}`
              : "";
            entry.where.set(
              key,
              `${lang}/${theme}${contrast} ${n.html.replace(/\s+/g, " ").slice(0, 160)}`,
            );
          }
          byRule.set(v.id, entry);
        }
      } catch (e) {
        console.log(`ERREUR ${lang}/${theme} ${path} : ${e.message.split("\n")[0]}`);
      }
    }
    await context.close();
  }
}
await browser.close();

console.log(`${pages} pages auditées (${LANGS.join(", ")} ; ${THEMES.join(", ")})`);
for (const [id, v] of [...byRule].sort((a, b) => b[1].where.size - a[1].where.size)) {
  console.log(`\n[${v.impact}] ${id} — ${v.help} (${v.where.size} éléments)\n  ${v.url}`);
  for (const [k, ctx] of [...v.where].slice(0, Number(process.env.SHOW ?? 6))) {
    console.log(`  - ${k}  (${ctx})`);
  }
}
if (!byRule.size) console.log("Aucune violation WCAG 2.1 AA détectée.");
process.exit(byRule.size ? 1 : 0);

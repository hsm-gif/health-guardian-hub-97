// Full translation (É10): no user-visible text written in the code, and no
// translation key defined twice (a later module would silently override it).
import { readFileSync, readdirSync } from "node:fs";
import { check, done } from "./load-ts.mjs";
import { findInSource, isHumanText, scan } from "../../scripts/find-hardcoded-text.mjs";

// Detector itself.
const sample = `export function A({ t, lang, ok }) {
  toast.error("Nom requis");
  const label = lang === "ar" ? "مرحبا" : "Bonjour";
  return (<div title="Fermer">Bonjour {ok ? "Oui" : "Non"} <span className="flex gap-2">{t("x")}</span> MediLink</div>);
}`;
const found = findInSource("a.tsx", sample).map((f) => f.text);
check(
  "finds JSX text, attributes, toasts and inline ternaries",
  ["Nom requis", "مرحبا", "Bonjour", "Fermer", "Oui", "Non"].every((x) => found.includes(x)),
);
check("ignores classes, keys and brand names", !found.some((x) => /flex|^x$|^MediLink$/.test(x)));
check(
  "technical tokens are not text",
  !isHumanText("user_id") && !isHumanText("JSON") && isHumanText("Fermer"),
);

// The code base.
const { results, debt } = scan();
const total = results.reduce((n, r) => n + r.found.length, 0);
check(
  `aucun texte d'interface en dur${
    total
      ? ` (${results
          .map((r) => r.file)
          .slice(0, 5)
          .join(", ")}… : node scripts/find-hardcoded-text.mjs)`
      : ""
  }`,
  total === 0,
);
// Server-side messages stored in French: the debt may only shrink.
const DEBT_MAX = 12;
check(`dette serveur ${debt.length} ≤ ${DEBT_MAX}`, debt.length <= DEBT_MAX);

// Keys defined in two places.
const dir = new URL("../../src/i18n/", import.meta.url);
const keysOf = (txt, indent) =>
  [...txt.matchAll(new RegExp(`^\\s{${indent}}([a-z][a-z0-9_]*):`, "gm"))].map((m) => m[1]);
const owner = new Map();
const dups = [];
const add = (k, where) => {
  if (owner.has(k) && owner.get(k) !== where) dups.push(`${k} (${owner.get(k)}, ${where})`);
  else owner.set(k, where);
};
for (const f of readdirSync(dir).filter(
  (f) => f.endsWith(".ts") && f !== "index.ts" && f !== "types.ts",
))
  for (const k of new Set(keysOf(readFileSync(new URL(f, dir), "utf8"), 4))) add(k, f);
check(
  `aucune clé définie dans deux modules${dups.length ? ` : ${dups.slice(0, 6).join(", ")}` : ""}`,
  dups.length === 0,
);

done();

// "Comment ça marche" and FAQ (É10): every dynamically built key exists in
// the three languages, and the FAQ page shows every question written.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { check, done, ROOT } from "./load-ts.mjs";
import { computePacks } from "../../scripts/vite-i18n-packs.mjs";

const packs = await computePacks();
const missingIn = (keys) =>
  keys.flatMap((k) => ["fr", "ar", "en"].filter((l) => !packs[l][k]).map((l) => `${l}.${k}`));

const audiences = ["patients", "doctors", "pharmacies", "labs", "clinics"];
const howKeys = audiences.flatMap((a) => [
  `how_tab_${a}`,
  `how_${a}_lead`,
  `how_${a}_cta`,
  ...[1, 2, 3, 4].flatMap((n) => [`how_${a}_${n}_t`, `how_${a}_${n}_d`]),
]);
const m1 = missingIn(howKeys);
check(
  `Comment ça marche : ${howKeys.length} clés${m1.length ? ` (manquantes : ${m1.slice(0, 5)})` : ""}`,
  !m1.length,
);

const page = readFileSync(join(ROOT, "src/routes/faq.tsx"), "utf8");
const sections = [...page.matchAll(/\{ cat: "(\w+)", count: (\d+) \}/g)].map((m) => [m[1], +m[2]]);
check("FAQ sections read from the page", sections.length >= 5);
for (const [cat, count] of sections) {
  const written = Object.keys(packs.fr).filter((k) =>
    new RegExp(`^faqx_${cat}_\\d+_q$`).test(k),
  ).length;
  check(`FAQ ${cat} : ${count} questions affichées sur ${written} écrites`, written === count);
  const keys = [
    `faqx_cat_${cat}`,
    ...Array.from({ length: count }, (_, i) => [
      `faqx_${cat}_${i + 1}_q`,
      `faqx_${cat}_${i + 1}_a`,
    ]).flat(),
  ];
  const m = missingIn(keys);
  check(`FAQ ${cat} traduite${m.length ? ` (manquantes : ${m})` : ""}`, !m.length);
}

done();

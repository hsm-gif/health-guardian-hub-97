// Tab titles in the reader's language (É10).
import { check, done, loadTs } from "./load-ts.mjs";
import { computePacks } from "../../scripts/vite-i18n-packs.mjs";

const { pageTitle, PUBLIC_TITLE_KEYS } = await loadTs("src/lib/page-titles.ts");
const packs = await computePacks();
const t = (lang) => (k) => packs[lang][k] ?? k;

check(
  "pricing in French",
  pageTitle("/pricing", t("fr")) === `${packs.fr.landing_nav_pricing} — MediLink`,
);
check("trailing slash", pageTitle("/pricing/", t("fr")) === pageTitle("/pricing", t("fr")));
check("home reads brand first", pageTitle("/", t("ar")).startsWith("MediLink — "));
check(
  "pages with their own document keep their title",
  pageTitle("/blog/mon-article", t("fr")) === null,
);
const missing = Object.entries(PUBLIC_TITLE_KEYS).flatMap(([p, k]) =>
  ["fr", "ar", "en"].filter((l) => !packs[l][k]).map((l) => `${p} (${l}: ${k})`),
);
check(
  `every public title is translated${missing.length ? ` (${missing.slice(0, 5)})` : ""}`,
  !missing.length,
);

done();

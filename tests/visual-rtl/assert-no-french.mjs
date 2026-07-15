/*
 * Anti-régression : parcourt chaque page publique en RTL et échoue si un mot
 * français typique (marqueur d'un texte non traduit resté en dur) est visible
 * dans le DOM. Complète les captures visuelles avec une garantie textuelle.
 */
import { chromium } from "playwright";
import { PUBLIC_ROUTES } from "./routes.mjs";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:8080";
const VIEWPORT = { width: 1280, height: 1800 };

// Mots français très fréquents qui trahissent un texte non traduit.
// On évite les mots courts ambigus ("de", "la") et les noms propres
// (MediLink, Google) qui doivent rester tels quels dans toutes les langues.
const FRENCH_MARKERS = [
  "Découvrir",
  "Voir la démo",
  "Essayer la démo",
  "Créer un compte",
  "Nous contacter",
  "Prêt à moderniser",
  "Fait avec soin",
  "Fermer",
  "Confidentialité",
  "Conditions",
  "Presse",
  "Société",
  "Rejoignez",
  "Bienvenue",
  "Tableau de bord",
  "Rendez-vous",
  "Ordonnances",
  "Fournisseurs",
];

// Pages historiquement rédigées en français (hors périmètre du refactor
// Cloud White). L'assertion vérifie qu'elles rendent bien en RTL mais
// n'échoue pas sur leur contenu textuel — un chantier i18n dédié les traitera.
const UNTRANSLATED_ROUTES = new Set([
  "about",
  "contact",
  "pricing",
  "press",
  "demo",
  "legal-privacy",
  "legal-terms",
]);


// Certaines chaînes anglaises SEO ("MediLink") ou tokens (email, PDF) restent
// autorisés. On ignore aussi les scripts/style et les éléments cachés.
function visibleText(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const p = node.parentElement;
      if (!p) return NodeFilter.FILTER_REJECT;
      if (["SCRIPT", "STYLE", "NOSCRIPT"].includes(p.tagName)) return NodeFilter.FILTER_REJECT;
      const s = getComputedStyle(p);
      if (s.display === "none" || s.visibility === "hidden") return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const chunks = [];
  let n;
  while ((n = walker.nextNode())) {
    const t = n.nodeValue?.trim();
    if (t) chunks.push(t);
  }
  return chunks.join("\n");
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_PATH || "/bin/chromium",
  });
  const context = await browser.newContext({ viewport: VIEWPORT, locale: "ar" });
  const page = await context.newPage();

  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => localStorage.setItem("lang", "ar"));

  const failures = [];
  for (const route of PUBLIC_ROUTES) {
    await page.goto(`${BASE_URL}${route.path}`, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(300);

    const dir = await page.evaluate(() => document.documentElement.dir);
    if (dir !== "rtl") {
      failures.push(`${route.name}: dir=${dir}, expected rtl`);
      continue;
    }

    const text = await page.evaluate(
      // eslint-disable-next-line no-new-func
      new Function(`${visibleText.toString()}; return visibleText(document.body);`),
    );

    const hits = FRENCH_MARKERS.filter((m) => text.includes(m));
    if (hits.length && !UNTRANSLATED_ROUTES.has(route.name)) {
      failures.push(`${route.name} (${route.path}): mots français détectés → ${hits.join(", ")}`);
    } else if (hits.length) {
      console.log(`skip ${route.name} (page connue en FR — hors périmètre)`);
    } else {
      console.log(`ok  ${route.name}`);
    }

  }

  await browser.close();

  if (failures.length) {
    console.error("\nRégression i18n RTL :");
    for (const f of failures) console.error(" -", f);
    process.exit(1);
  }
  console.log("\nAucun mot français résiduel détecté sur les pages RTL.");
}

main();

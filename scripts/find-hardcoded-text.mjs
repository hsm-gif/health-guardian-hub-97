#!/usr/bin/env node
// Finds user-visible text written in the code instead of going through the
// translation modules (É10, "traduction intégrale"). Uses the TypeScript AST:
// JSX text, visible attributes (placeholder, title, aria-label, alt, label…)
// and the first argument of toast(...) / toast.success(...) etc.
//
//   node scripts/find-hardcoded-text.mjs              summary per file
//   node scripts/find-hardcoded-text.mjs --list FILE  every finding of a file
//   node scripts/find-hardcoded-text.mjs --json       machine-readable
//
// tests/unit/hardcoded-text.test.mjs keeps the total from growing back.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(ROOT, "package.json"));
const ts = require("typescript");

const VISIBLE_ATTRS = new Set([
  "placeholder",
  "title",
  "aria-label",
  "alt",
  "label",
  "description",
  "emptyText",
]);
const TOAST = /^toast(\.(success|error|info|warning|message))?$/;
const VISIBLE_PROPS = new Set([
  "label",
  "title",
  "description",
  "placeholder",
  "message",
  "hint",
  "subtitle",
  "cta",
  "help",
]);

const unwrap = (n) => (ts.isParenthesizedExpression(n) ? unwrap(n.expression) : n);

/** { message: "…", message_key: "…" }: the text is the French fallback of a key. */
function hasKeySibling(prop, sf) {
  const name = prop.name.getText(sf).replace(/["']/g, "");
  const obj = prop.parent;
  return (
    !!obj &&
    ts.isObjectLiteralExpression(obj) &&
    obj.properties.some((p) => p.name && p.name.getText(sf).replace(/["']/g, "") === `${name}_key`)
  );
}

/**
 * A ternary that picks text: its condition looks at the language, or it sits
 * directly in JSX (not in className, style or a call such as cn()).
 */
function isTextBranching(node, sf) {
  if (/\blang\b/.test(node.condition.getText(sf))) return true;
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isCallExpression(p) || ts.isTemplateExpression(p)) return false;
    if (ts.isJsxAttribute(p)) return VISIBLE_ATTRS.has(p.name.getText(sf));
    if (ts.isJsxExpression(p))
      return !!p.parent && (ts.isJsxElement(p.parent) || ts.isJsxFragment(p.parent));
    if (
      ts.isConditionalExpression(p) ||
      ts.isParenthesizedExpression(p) ||
      ts.isBinaryExpression(p)
    )
      continue;
    return false;
  }
  return false;
}

// Not translatable: brand and product names, units, symbols, codes.
const ALLOWED = [
  /^MediLink$/i,
  /^Medi$/,
  /^Link$/,
  /^(DA|DZD|km|kg|cm|mg|ml|mmHg|g\/L|bpm|°C|%|h|min|s|ms)$/i,
  /^(FHIR|HL7|ASTM|DICOM|PDF|CSV|QR|SMS|API|URL|ID|IA|AI|RGPD|CNAS|CNOM|ANPDP|OMS|WHO|TOTP|2FA|MFA)$/,
  /^(Chargily|Chargily Pay|Edahabia|CIB|Stripe|SATIM|Google|Apple|LiveKit|Supabase|WhatsApp|Facebook|Instagram|LinkedIn|YouTube|X|Lovable|Telegram|Viber|Messenger|Gemini 2\.5 (Pro|Flash))$/,
  // Acronyms and codes: EUR, SKU, JSON, ON, PU, MRR, K, A/B…
  /^[A-Z0-9][A-Z0-9/+-]{0,5}$/,
  // Locale codes and font stacks
  /^[a-z]{2}(-[A-Z]{2})?$/,
  /^'[\w ]+', (sans-serif|serif|monospace)$/,
  // A language's own name, shown untranslated in language pickers
  /^(English|Français|العربية|Tamazight|ⵜⴰⵎⴰⵣⵉⵖⵜ)$/,
  // Example values in placeholders: certificates, IDs, codes
  /^-----BEGIN/,
  /^[A-Za-z]{3,}[A-Z][a-z]+[A-Z]?[a-z]*$/,
];

/**
 * Reviewed exceptions: [file pattern, text pattern, reason]. "dette" entries
 * are real text still to translate (server side); the unit test keeps their
 * number from growing.
 */
export const EXCEPTIONS = [
  [
    /storefronts_\.\$id\.marketing\.tsx$/,
    /./,
    "fournisseur : intitulés officiels Meta et Google, et exemples d'identifiants",
  ],
  [
    /admin\.payments\.(satim|stripe|edahabia|chargily)\.tsx$/,
    /./,
    "fournisseur : intitulés des clés et noms des passerelles",
  ],
  [/storefronts_\.\$id\.events\.tsx$/, /^UTM source$/, "terme technique du marketing (UTM)"],
  [/admin\.ai-settings\.tsx$/, /^(¢.*|Free|Pro|Max)$/, "unités de coût et noms des formules d'IA"],
  [/admin\.fhir-partners\.tsx$/, /^(GET|POST|Authorization)/, "exemple d'appel d'API"],
  [/(ShareProfileButton|SharePost)\.tsx$/, /^X \(?\/? ?Twitter\)?$/, "nom de réseau social"],
  [
    /SponsorPostDialog\.tsx$/,
    /^(Sahaty Plateforme SARL|CPA Algérie)$/,
    "raison sociale et nom de banque",
  ],
  [/AppShell\.tsx$|PublicLayout\.tsx$/, /^MediLink( v|\.)$/, "nom de marque"],
  [/CommandPalette\.tsx$/, /^Ctrl$/, "nom de touche du clavier"],
  [/DevicesCard\.tsx$|admin\.ads\.tsx$/, /^· [vw]$/, "abréviation technique (version, poids)"],
  [/admin\.ads\.tsx$/, /^doctor, patient$/, "exemple de codes de rôle"],
  [
    /CpsCardSection\.tsx$|cart\.tsx$|admin\.rag\.tsx$|admin\.aide\.tsx$/,
    /^(CPS3x+|WELCOME10|source_id \(UUID\)|a-z, 0-9, -)$/,
    "exemple de format attendu",
  ],
  [/storefronts_\.\$id\.edit\.tsx$|OrderDialog\.tsx$/, /^IBAN( \/ RIB| :)$/, "terme bancaire"],
  [
    /admin\.suppliers\.tsx$|LabelTemplates\.tsx$|LabResultsDialog\.tsx$/,
    /^\((DZD|JSON)\)$|^PIN:$/,
    "code ou acronyme",
  ],
  [/SmsManager\.tsx$/, /^\{patient\}/, "variables du modèle de SMS"],
  [
    /LabelTemplates\.tsx$/,
    /^(Patient|Test)$/,
    "valeurs par défaut d'un modèle d'étiquette, modifiables",
  ],
  [/design\.tsx$/, /^1,18 g\/L$/, "valeur d'exemple de la page interne /design"],
  [/ai-prescription\.functions\.ts$/, /./, "consigne donnée à l'IA, pas un texte d'interface"],
  [
    /(lib\/[\w-]+\.(functions|server)\.ts|routes\/api\/.+\.ts)$/,
    /./,
    "dette : notification ou message serveur enregistré en français, à migrer vers des clés",
  ],
];

export const isExempt = (file, text) =>
  EXCEPTIONS.find(([f, t]) => f.test(file) && t.test(text)) ?? null;

/** Text that a person reads: has a letter (any script) and is not a symbol-only token. */
export function isHumanText(raw) {
  const s = raw.replace(/\s+/g, " ").trim();
  if (!s) return false;
  if (!/\p{L}/u.test(s)) return false;
  if (ALLOWED.some((re) => re.test(s))) return false;
  // Technical tokens: identifiers, keys, paths, classes, e-mails, URLs.
  if (/^[a-z0-9_.:/#@-]+$/.test(s) && !/\s/.test(s)) return false;
  if (/^https?:\/\//.test(s) || /^[\w.+-]+@[\w-]+\.[\w.]+$/.test(s)) return false;
  return true;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === "ui" || name === "i18n") continue; // shadcn primitives, dictionaries
      walk(p, out);
    } else if (/\.tsx?$/.test(name) && !/\.(gen|data|d)\.ts$/.test(name) && name !== "i18n.tsx")
      out.push(p);
  }
  return out;
}

export function findInSource(file, source) {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = [];
  const add = (node, text) => {
    if (!isHumanText(text)) return;
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
    found.push({ line: line + 1, text: text.replace(/\s+/g, " ").trim().slice(0, 80) });
  };
  const visit = (node) => {
    // head(): server-rendered <title>/meta, before the language is known (separate task).
    if (ts.isPropertyAssignment(node) && node.name.getText(sf) === "head") return;
    if (ts.isJsxText(node)) add(node, node.text);
    else if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText(sf);
      const init = node.initializer;
      if (VISIBLE_ATTRS.has(name)) {
        if (ts.isStringLiteral(init)) add(init, init.text);
        else if (
          ts.isJsxExpression(init) &&
          init.expression &&
          ts.isStringLiteralLike(init.expression)
        )
          add(init.expression, init.expression.text);
      }
    } else if (
      ts.isJsxExpression(node) &&
      node.expression &&
      ts.isStringLiteralLike(node.expression)
    ) {
      // {"Texte"} inside JSX children
      if (node.parent && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent)))
        add(node.expression, node.expression.text);
    } else if (ts.isCallExpression(node) && TOAST.test(node.expression.getText(sf))) {
      const arg = node.arguments[0];
      if (arg && ts.isStringLiteralLike(arg)) add(arg, arg.text);
    } else if (
      ts.isPropertyAssignment(node) &&
      VISIBLE_PROPS.has(node.name.getText(sf).replace(/["']/g, "")) &&
      !hasKeySibling(node, sf)
    ) {
      // { label: "Consultation" } in menus, options, tabs, columns, and
      // { message: ok ? "…" : "…" } in server responses
      const init = unwrap(node.initializer);
      if (ts.isStringLiteralLike(init)) add(init, init.text);
      else if (ts.isConditionalExpression(init))
        for (const branch of [init.whenTrue, init.whenFalse]) {
          const b = unwrap(branch);
          if (ts.isStringLiteralLike(b)) add(b, b.text);
        }
    } else if (
      ts.isConditionalExpression(node) &&
      !(ts.isPropertyAssignment(node.parent) && VISIBLE_PROPS.has(node.parent.name.getText(sf))) &&
      isTextBranching(node, sf)
    ) {
      // lang === "ar" ? "…" : "…"  and  {ok ? "Oui" : "Non"} in JSX
      for (const branch of [node.whenTrue, node.whenFalse]) {
        const b = unwrap(branch);
        if (ts.isStringLiteralLike(b)) add(b, b.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

/** { results: untranslated text per file, debt: server-side text to migrate } */
export function scan() {
  const files = walk(join(ROOT, "src"));
  const results = [];
  const debt = [];
  for (const f of files) {
    const file = relative(ROOT, f);
    const found = [];
    for (const item of findInSource(f, readFileSync(f, "utf8"))) {
      const ex = isExempt(file, item.text);
      if (!ex) found.push(item);
      else if (ex[2].startsWith("dette")) debt.push({ file, ...item });
    }
    if (found.length) results.push({ file, found });
  }
  results.sort((a, b) => b.found.length - a.found.length);
  return { results, debt };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { results, debt } = scan();
  const total = results.reduce((n, r) => n + r.found.length, 0);
  const arg = process.argv[2];
  if (arg === "--json") {
    console.log(JSON.stringify({ total, results, debt }, null, 2));
  } else if (arg === "--list") {
    const r = results.find((x) => x.file === process.argv[3]);
    for (const f of r?.found ?? []) console.log(`${r.file}:${f.line}  ${f.text}`);
  } else {
    console.log(
      `${total} textes en dur dans ${results.length} fichiers ; dette serveur : ${debt.length}`,
    );
    for (const r of results.slice(0, Number(process.env.TOP ?? 40)))
      console.log(`${String(r.found.length).padStart(5)}  ${r.file}`);
  }
}

/**
 * One-shot i18n autofill script.
 *
 * - Parses src/lib/i18n.tsx, reads the FR + landingFr dicts.
 * - Asks Lovable AI Gateway to translate every key to English and Tamazight (Latin script).
 * - Writes back complete `en`/`ber` dicts inside autogen markers in src/lib/i18n.tsx.
 *
 * Run with:  bun scripts/translate-i18n.ts
 */
import { readFileSync, writeFileSync } from "node:fs";

const FILE = "src/lib/i18n.tsx";
const API_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-2.5-flash";
const BATCH = 20;

const apiKey = process.env.LOVABLE_API_KEY;
if (!apiKey) {
  console.error("LOVABLE_API_KEY missing");
  process.exit(1);
}

const src = readFileSync(FILE, "utf8");

function extractDict(name: string): Record<string, string> {
  // Match `const <name>: Dict = { ... };` including multi-line strings.
  const re = new RegExp(`const ${name}\\s*:\\s*Dict\\s*=\\s*\\{([\\s\\S]*?)\\n\\};`);
  const m = src.match(re);
  if (!m) throw new Error(`Could not find dict ${name}`);
  const body = m[1];
  const dict: Record<string, string> = {};
  // key: "value" with optional trailing comma; handles \" inside strings.
  const entryRe =
    /^\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')\s*,?\s*$/gm;
  let mm: RegExpExecArray | null;
  while ((mm = entryRe.exec(body)) !== null) {
    const k = mm[1];
    const raw = mm[2];
    const val = JSON.parse(
      raw.startsWith("'") ? `"${raw.slice(1, -1).replace(/"/g, '\\"')}"` : raw,
    );
    dict[k] = val;
  }
  return dict;
}

// Concatenated multi-line strings like  key:\n    "line1" +\n    "line2"  — handle them too.
function extractDictWithConcat(name: string): Record<string, string> {
  const re = new RegExp(`const ${name}\\s*:\\s*Dict\\s*=\\s*\\{([\\s\\S]*?)\\n\\};`);
  const m = src.match(re);
  if (!m) throw new Error(`Could not find dict ${name}`);
  const body = m[1];
  const dict: Record<string, string> = {};
  // Match: key: "string" (with optional + "more")
  const entryRe = /([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*((?:"(?:\\.|[^"\\])*"\s*(?:\+\s*)?)+)\s*,/g;
  let mm: RegExpExecArray | null;
  while ((mm = entryRe.exec(body)) !== null) {
    const k = mm[1];
    const parts = mm[2].match(/"(?:\\.|[^"\\])*"/g) ?? [];
    const val = parts.map((p) => JSON.parse(p)).join("");
    dict[k] = val;
  }
  return dict;
}

const fr = extractDictWithConcat("fr");
const landingFr = extractDictWithConcat("landingFr");
const allFr: Record<string, string> = { ...fr, ...landingFr };
function safeExtract(name: string): Record<string, string> {
  try {
    return extractDictWithConcat(name);
  } catch {
    return {};
  }
}
const existingEn = { ...safeExtract("en"), ...safeExtract("landingEn") };
const existingBer = { ...safeExtract("ber"), ...safeExtract("landingBer") };

console.log(
  `fr=${Object.keys(fr).length} landingFr=${Object.keys(landingFr).length} total=${Object.keys(allFr).length}`,
);
console.log(`existing en=${Object.keys(existingEn).length} ber=${Object.keys(existingBer).length}`);

const systemPrompts: Record<"en" | "ber", string> = {
  en: `You are a professional medical UI translator. Translate French interface strings to natural, concise English suitable for a healthcare SaaS. 
RULES:
- Keep the same tone (short, action-oriented).
- Preserve placeholders, punctuation, and trailing punctuation exactly.
- Do NOT translate the brand name "MediLink".
- Do NOT add explanations.
- Glossary: "Cabinet" -> "Practice"; "Médecin" -> "Doctor"; "Ordonnance" -> "Prescription"; "Rendez-vous" -> "Appointment"; "Téléconsultation" -> "Telemedicine"; "Cabinet médical" -> "Medical practice"; "Connexion" -> "Sign in"; "Inscription" -> "Sign up".
Return ONLY the JSON tool call.`,
  ber: `You are a professional translator translating French medical UI strings into Tamazight (Berber, Kabyle variant, Latin script — Tamaziɣt taqbaylit).
RULES:
- Use natural, concise Tamazight as spoken/written today, NOT word-for-word calques.
- Keep medical and tech loanwords (GDPR, SMS, PDF, QR, HL7, DICOM, MediLink, Google, IA, RAG) untouched.
- Preserve placeholders and punctuation exactly.
- Use Latin script with standard Berber characters: ɣ, ɛ, ḍ, ḥ, ṣ, ṭ, ẓ, č, ǧ.
- Do NOT translate the brand name "MediLink".
- Do NOT add explanations.
Return ONLY the JSON tool call.`,
};

async function translateBatch(
  lang: "en" | "ber",
  entries: [string, string][],
): Promise<Record<string, string>> {
  const userPayload = Object.fromEntries(entries);
  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompts[lang] },
        {
          role: "user",
          content: `Translate every value in this JSON from French to ${lang === "en" ? "English" : "Tamazight (Kabyle, Latin script)"}. Return an object with the SAME keys, only values translated.\n\n${JSON.stringify(userPayload, null, 2)}`,
        },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "submit_translations",
            description: "Submit translated strings",
            parameters: {
              type: "object",
              properties: {
                translations: {
                  type: "object",
                  description: "Map of original key -> translated value",
                  additionalProperties: { type: "string" },
                },
              },
              required: ["translations"],
            },
          },
        },
      ],
      tool_choice: { type: "function", function: { name: "submit_translations" } },
    }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`AI ${res.status}: ${t.slice(0, 500)}`);
  }
  const j = (await res.json()) as {
    choices?: { message?: { tool_calls?: { function?: { arguments?: string } }[] } }[];
  };
  const args = j.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
  if (!args) throw new Error("No tool call returned: " + JSON.stringify(j).slice(0, 500));
  const parsed = JSON.parse(args);
  return parsed.translations as Record<string, string>;
}

async function translateAll(
  lang: "en" | "ber",
  existing: Record<string, string>,
): Promise<Record<string, string>> {
  const out: Record<string, string> = { ...existing };
  const missing = Object.entries(allFr).filter(([k]) => !out[k] || out[k] === allFr[k]);
  console.log(`[${lang}] need ${missing.length} translations`);
  for (let i = 0; i < missing.length; i += BATCH) {
    const slice = missing.slice(i, i + BATCH);
    const idx = Math.floor(i / BATCH) + 1;
    const total = Math.ceil(missing.length / BATCH);
    process.stdout.write(`[${lang}] batch ${idx}/${total} (${slice.length}) ... `);
    try {
      const translations = await translateBatch(lang, slice);
      for (const [k, v] of slice) {
        const t = translations[k];
        if (t && typeof t === "string") out[k] = t;
        else console.warn(`\n  ! missing key ${k}`);
      }
      console.log("ok");
    } catch (e) {
      console.error("\n  ERR", (e as Error).message);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return out;
}

function serializeDict(name: string, dict: Record<string, string>): string {
  const lines = Object.entries(dict).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`);
  return `const ${name}: Dict = {\n${lines.join("\n")}\n};`;
}

(async () => {
  const en = await translateAll("en", existingEn);
  const ber = await translateAll("ber", existingBer);
  console.log(`final en=${Object.keys(en).length} ber=${Object.keys(ber).length}`);

  // Splice into i18n.tsx between AUTOGEN markers (create them if absent).
  let next = src;

  const startMark = "// === AUTOGEN-START: en+ber dicts ===";
  const endMark = "// === AUTOGEN-END ===";
  const block = `${startMark}\n${serializeDict("en", en)}\n\n${serializeDict("ber", ber)}\n${endMark}`;

  if (next.includes(startMark)) {
    next = next.replace(new RegExp(`${startMark}[\\s\\S]*?${endMark}`), block);
  } else {
    // Remove existing en, es, landingEn, landingBer dicts and replace with autogen block; remove the Object.assign(en, landingEn) line and the ber line.
    // Strip: const en: Dict = { ... };
    next = next.replace(/const en\s*:\s*Dict\s*=\s*\{[\s\S]*?\n\};\s*\n*/m, "");
    // Strip: const es: Dict = { ... };
    next = next.replace(/const es\s*:\s*Dict\s*=\s*\{[\s\S]*?\n\};\s*\n*/m, "");
    // Strip: const landingEn: Dict = { ... };
    next = next.replace(/const landingEn\s*:\s*Dict\s*=\s*\{[\s\S]*?\n\};\s*\n*/m, "");
    // Strip: const landingBer: Dict = { ... };
    next = next.replace(/const landingBer\s*:\s*Dict\s*=\s*\{[\s\S]*?\n\};\s*\n*/m, "");
    // Strip: Object.assign(en, landingEn);
    next = next.replace(/Object\.assign\(en, landingEn\);\s*\n?/, "");
    // Strip: const ber: Dict = ...landingBer... ;
    next = next.replace(/const ber\s*:\s*Dict\s*=\s*\{\s*\.\.\.landingBer[\s\S]*?\};\s*\n?/, "");

    // Insert block just before  `const dicts:`
    next = next.replace(/(const dicts:\s*Record<Lang, Dict>)/, `${block}\n\n$1`);

    // Fix dicts to drop es
    next = next.replace(
      /const dicts:\s*Record<Lang, Dict>\s*=\s*\{[^}]*\};/,
      "const dicts: Record<Lang, Dict> = { ar, fr, en, ber };",
    );
    // Fix resolveKey fallback (remove es branch)
    next = next.replace(
      /if \(lang === "en" \|\| lang === "es" \|\| lang === "ber"\)/,
      'if (lang === "en" || lang === "ber")',
    );
    // Fix SUPPORTED list
    next = next.replace(
      /const SUPPORTED:\s*readonly Lang\[\]\s*=\s*\[[^\]]*\];/,
      'const SUPPORTED: readonly Lang[] = ["ar", "fr", "en", "ber"];',
    );
    // Fix Lang type
    next = next.replace(
      /export type Lang = "ar" \| "fr" \| "en" \| "es" \| "ber";/,
      'export type Lang = "ar" | "fr" | "en" | "ber";',
    );
  }

  writeFileSync(FILE, next);
  console.log("wrote", FILE);
})();

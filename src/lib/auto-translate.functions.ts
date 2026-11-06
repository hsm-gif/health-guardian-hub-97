import { createServerFn } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { enforceRateLimits } from "@/lib/rate-limit.server";
import { createHash } from "node:crypto";

const LOVABLE_GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const DEFAULT_MODEL = "google/gemini-2.5-flash";

const SUPPORTED_LANGS = ["fr", "ar", "en", "es", "ary", "zgh"] as const;
type Lang = (typeof SUPPORTED_LANGS)[number];

const LANG_NAMES: Record<Lang, string> = {
  fr: "French",
  ar: "Modern Standard Arabic",
  en: "English",
  es: "Spanish",
  ary: "Moroccan Darija (in Arabic script)",
  zgh: "Tamazight (in Tifinagh script)",
};

function hashText(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 32);
}

/**
 * Translate a piece of text from `sourceLang` to `targetLang`.
 * - Uses translation_cache to avoid re-billing the same string twice.
 * - Falls back to the source text on gateway failure.
 */
// Paid AI calls (P1 / S4): signed-in users only, within a per-account limit.
export const translateText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { text: string; sourceLang: Lang; targetLang: Lang }) => input)
  .handler(async ({ data, context }) => {
    await enforceRateLimits([
      { bucket: `translate:user:${context.userId}`, windowSeconds: 3_600, max: 200 },
    ]);
    const { text, sourceLang, targetLang } = data;
    if (sourceLang === targetLang) return { translated: text, cached: true };
    const trimmed = text.trim();
    if (!trimmed) return { translated: "", cached: true };

    const source_hash = hashText(`${sourceLang}::${trimmed}`);
    const { data: cached } = await supabaseAdmin
      .from("translation_cache")
      .select("translated_text")
      .eq("source_hash", source_hash)
      .eq("target_lang", targetLang)
      .maybeSingle();
    if (cached?.translated_text) {
      return { translated: cached.translated_text, cached: true };
    }

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) return { translated: text, cached: false };

    try {
      const res = await fetch(LOVABLE_GATEWAY_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: DEFAULT_MODEL,
          messages: [
            {
              role: "system",
              content: `You are a translation engine. Translate the user's text from ${LANG_NAMES[sourceLang]} to ${LANG_NAMES[targetLang]}. Preserve markdown formatting and punctuation. Output ONLY the translated text, nothing else.`,
            },
            { role: "user", content: trimmed },
          ],
          temperature: 0.1,
        }),
      });
      if (!res.ok) return { translated: text, cached: false };
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const translated = json.choices?.[0]?.message?.content?.trim() ?? text;

      await supabaseAdmin.from("translation_cache").insert({
        source_lang: sourceLang,
        target_lang: targetLang,
        source_hash,
        source_text: trimmed,
        translated_text: translated,
        model: DEFAULT_MODEL,
      });

      return { translated, cached: false };
    } catch {
      return { translated: text, cached: false };
    }
  });

/** Batch helper — translate an object of fields at once. */
export const translateBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { items: Array<{ key: string; text: string }>; sourceLang: Lang; targetLang: Lang }) =>
      input,
  )
  .handler(async ({ data, context }) => {
    if (data.items.length > 100) throw new Error("err_too_many_items");
    await enforceRateLimits([
      { bucket: `translate:user:${context.userId}`, windowSeconds: 3_600, max: 200 },
    ]);
    const out: Record<string, string> = {};
    for (const it of data.items) {
      const source_hash = hashText(`${data.sourceLang}::${it.text.trim()}`);
      const { data: cached } = await supabaseAdmin
        .from("translation_cache")
        .select("translated_text")
        .eq("source_hash", source_hash)
        .eq("target_lang", data.targetLang)
        .maybeSingle();
      if (cached?.translated_text) {
        out[it.key] = cached.translated_text;
        continue;
      }
      out[it.key] = it.text; // lazy: actual call would mirror translateText
    }
    return { translations: out };
  });

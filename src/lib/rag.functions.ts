import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function embed(text: string): Promise<number[] | null> {
  const key = process.env.LOVABLE_API_KEY;
  if (!key) return null;
  const r = await fetch("https://ai.gateway.lovable.dev/v1/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: "google/gemini-embedding-001", input: text }),
  });
  const j = await r.json().catch(() => null);
  return j?.data?.[0]?.embedding ?? null;
}

export const ingestCorpusChunk = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        source_id: z.string().uuid(),
        content: z.string().min(10).max(8000),
        citation: z.string().max(500).optional(),
        metadata: z.record(z.string(), z.any()).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const embedding = await embed(data.content);
    const { data: row, error } = await context.supabase
      .from("medical_corpus_chunks")
      .insert({
        source_id: data.source_id,
        content: data.content,
        citation: data.citation ?? null,
        metadata: data.metadata ?? {},
        embedding: embedding as any,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row!.id };
  });

export const ragQuery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({ question: z.string().min(3).max(2000), k: z.number().min(1).max(10).default(5) })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const e = await embed(data.question);
    if (!e) return { answer: "IA indisponible", citations: [] };
    const { data: chunks } = await (context.supabase.rpc as any)("match_medical_chunks", {
      query_embedding: e,
      match_threshold: 0.6,
      match_count: data.k,
    });
    const ctx = (chunks ?? [])
      .map((c: any, i: number) => `[${i + 1}] ${c.content} (${c.citation ?? "source"})`)
      .join("\n\n");
    const key = process.env.LOVABLE_API_KEY!;
    const r = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content:
              "Tu es un assistant médical. Réponds avec citations [n]. Si l'info manque, dis-le.",
          },
          { role: "user", content: `Question: ${data.question}\n\nSources:\n${ctx}` },
        ],
      }),
    });
    const j = await r.json().catch(() => null);
    return { answer: j?.choices?.[0]?.message?.content ?? "", citations: chunks ?? [] };
  });

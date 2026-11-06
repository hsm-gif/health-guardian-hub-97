import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const reportPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        post_id: z.string().uuid(),
        reason: z.string().min(2).max(120),
        details: z.string().max(2000).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("post_reports").insert({
      post_id: data.post_id,
      reporter_id: context.userId,
      reason: data.reason,
      details: data.details ?? null,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const scoreToxicity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        target_type: z.string().min(1).max(40),
        target_id: z.string().uuid(),
        text: z.string().min(1).max(5000),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) return { score: 0, action: "none" as const };
    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content:
              "Tu notes la toxicité d'un texte. Réponds UNIQUEMENT en JSON {score:0..1, categories:{harassment,hate,sexual,violence,self_harm}}.",
          },
          { role: "user", content: data.text },
        ],
      }),
    });
    const j = await resp.json().catch(() => null);
    const content = j?.choices?.[0]?.message?.content ?? "{}";
    let parsed: { score?: number; categories?: Record<string, number> } = {};
    try {
      parsed = JSON.parse(content.replace(/```json|```/g, "").trim());
    } catch {
      /* ignore */
    }
    const score = Math.max(0, Math.min(1, Number(parsed.score ?? 0)));
    const action = score >= 0.85 ? "hide" : score >= 0.6 ? "flag" : "none";
    await context.supabase.from("moderation_decisions").insert({
      target_type: data.target_type,
      target_id: data.target_id,
      toxicity_score: score,
      categories: parsed.categories ?? {},
      action,
      automated: true,
    });
    return { score, action };
  });

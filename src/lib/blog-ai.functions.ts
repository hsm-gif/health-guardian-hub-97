import { createServerFn } from "@tanstack/react-start";
import { generateText, Output } from "ai";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway";
import { assertQuota, recordUsage, QuotaExceededError } from "@/lib/ai-quota";

async function assertCanAuthor(userId: string) {
  const { data: roles } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  const r = (roles ?? []).map((x) => x.role);
  if (
    !r.includes("doctor") &&
    !r.includes("supplier") &&
    !r.includes("platform_admin")
  ) {
    throw new Error("Réservé aux médecins, fournisseurs et administrateurs.");
  }
}

function quotaErr(e: unknown): never {
  if (e instanceof QuotaExceededError) {
    throw new Error(
      `Quota IA dépassé (${e.quota}). Mettez à niveau votre abonnement sur /pricing.`,
    );
  }
  throw e as Error;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 90);

const ArticleSchema = z.object({
  title: z.string().min(3).max(180),
  excerpt: z.string().max(400),
  content_md: z.string().min(50),
  tags: z.array(z.string().min(1).max(30)).max(8),
  seo_title: z.string().max(120),
  seo_description: z.string().max(200),
});

const GenerateArticleInput = z.object({
  topic: z.string().min(3).max(400),
  language: z.enum(["fr", "ar"]).default("fr"),
  tone: z.enum(["professional", "friendly", "educational", "promotional"]).default("professional"),
  length: z.enum(["short", "medium", "long"]).default("medium"),
});

export const generateBlogArticle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => GenerateArticleInput.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    await assertCanAuthor(userId);

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY manquant côté serveur.");

    const wordsTarget =
      data.length === "short" ? 400 : data.length === "long" ? 1200 : 750;
    // ~1.3 tokens / mot — réserve large pour la sortie
    const estimateTokens = Math.round(wordsTarget * 1.6) + 400;

    try {
      await assertQuota(userId, { tokens: estimateTokens });
    } catch (e) {
      quotaErr(e);
    }

    const langLabel = data.language === "ar" ? "arabe" : "français";
    const toneLabel = {
      professional: "professionnel et factuel",
      friendly: "chaleureux et accessible",
      educational: "pédagogique, vulgarisateur",
      promotional: "engageant et orienté valeur",
    }[data.tone];

    const system =
      "Tu es un rédacteur médical pour une plateforme santé. " +
      "Écris des articles fiables, sourcés implicitement, sans diagnostic personnel. " +
      "Structure : H2 et H3, paragraphes courts, listes quand pertinent. " +
      "Pas de promesses miraculeuses. Pas de marques sauf demande explicite. " +
      `Langue : ${langLabel}. Ton : ${toneLabel}. Vise ~${wordsTarget} mots.`;

    const prompt =
      `Sujet : ${data.topic}\n\n` +
      `Produis :\n` +
      `- title : titre accrocheur (max 80 caractères)\n` +
      `- excerpt : résumé de 1-2 phrases (max 280 caractères)\n` +
      `- content_md : article complet en HTML simple (balises p, h2, h3, ul, ol, li, strong, em, blockquote)\n` +
      `- tags : 3-6 mots-clés pertinents en minuscules\n` +
      `- seo_title : titre SEO (max 60 caractères)\n` +
      `- seo_description : meta description (max 160 caractères)`;

    const model = "google/gemini-3-flash-preview";
    const gateway = createLovableAiGatewayProvider(apiKey);

    const { experimental_output: output, usage } = await generateText({
      model: gateway(model),
      system,
      prompt,
      experimental_output: Output.object({ schema: ArticleSchema }),
    });

    const tokensIn = usage?.inputTokens ?? 0;
    const tokensOut = usage?.outputTokens ?? 0;
    await recordUsage(userId, {
      feature: "blog_article",
      model,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      metadata: { topic: data.topic, language: data.language, tone: data.tone },
    });

    return {
      ...output,
      slug: slugify(output.title),
      tokens_used: tokensIn + tokensOut,
    };
  });

const GenerateImageInput = z.object({
  prompt: z.string().min(3).max(800),
});

export const generateBlogImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => GenerateImageInput.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    await assertCanAuthor(userId);

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY manquant côté serveur.");

    try {
      await assertQuota(userId, { images: 1 });
    } catch (e) {
      quotaErr(e);
    }

    const model = "google/gemini-3.1-flash-image-preview";
    const fullPrompt =
      "Photo de couverture éditoriale pour article santé/médical, " +
      "haute qualité, éclairage doux, palette professionnelle, sans texte. " +
      `Sujet : ${data.prompt}`;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": apiKey,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: fullPrompt }],
        modalities: ["image", "text"],
      }),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      if (res.status === 429) throw new Error("Trop de requêtes IA, réessayez dans un instant.");
      if (res.status === 402) throw new Error("Crédits IA épuisés. Ajoutez des crédits ou changez d'abonnement.");
      throw new Error(`Génération image échouée (${res.status}): ${txt.slice(0, 200)}`);
    }

    const json = await res.json();
    // Find first image data URL in response
    let dataUrl: string | undefined;
    const choices = json?.choices ?? [];
    for (const c of choices) {
      const msg = c?.message ?? {};
      const imgs = msg.images;
      if (Array.isArray(imgs)) {
        for (const i of imgs) {
          const u = i?.image_url?.url ?? i?.url ?? i?.image_url;
          if (typeof u === "string" && u.startsWith("data:image")) {
            dataUrl = u;
            break;
          }
        }
      }
      if (dataUrl) break;
      const content = msg.content;
      if (Array.isArray(content)) {
        for (const part of content) {
          const u = part?.image_url?.url ?? part?.url;
          if (typeof u === "string" && u.startsWith("data:image")) {
            dataUrl = u;
            break;
          }
        }
      }
      if (dataUrl) break;
    }

    if (!dataUrl) {
      throw new Error("Le modèle n'a pas renvoyé d'image. Réessayez avec un autre prompt.");
    }

    // Parse data URL
    const m = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
    if (!m) throw new Error("Format image inattendu.");
    const mime = m[1];
    const ext = mime.split("/")[1].replace("jpeg", "jpg");
    const bytes = Uint8Array.from(atob(m[2]), (ch) => ch.charCodeAt(0));

    const filename = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error: upErr } = await supabaseAdmin.storage
      .from("blog-covers")
      .upload(filename, bytes, { contentType: mime, upsert: false });
    if (upErr) throw new Error(`Upload échoué : ${upErr.message}`);

    const { data: pub } = supabaseAdmin.storage.from("blog-covers").getPublicUrl(filename);

    await recordUsage(userId, {
      feature: "blog_image",
      model,
      image_count: 1,
      metadata: { prompt: data.prompt },
    });

    return { url: pub.publicUrl, alt: data.prompt.slice(0, 200) };
  });

export const getMyAiUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;

    const { data: sub } = await supabaseAdmin
      .from("user_subscriptions")
      .select("plan_code")
      .eq("user_id", userId)
      .maybeSingle();
    const planCode = sub?.plan_code ?? "free";

    const { data: plan } = await supabaseAdmin
      .from("subscription_plans")
      .select("code,name,text_tokens_monthly,image_count_monthly,video_seconds_monthly")
      .eq("code", planCode)
      .maybeSingle();

    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();

    const { data: counter } = await supabaseAdmin
      .from("ai_usage_counters")
      .select("text_tokens_used,image_count_used,video_seconds_used,period_end")
      .eq("user_id", userId)
      .eq("period_start", periodStart)
      .maybeSingle();

    return {
      plan_code: planCode,
      plan_name: plan?.name ?? planCode,
      text_tokens_used: Number(counter?.text_tokens_used ?? 0),
      text_tokens_monthly: plan?.text_tokens_monthly ?? 0,
      image_count_used: Number(counter?.image_count_used ?? 0),
      image_count_monthly: plan?.image_count_monthly ?? 0,
      video_seconds_used: Number(counter?.video_seconds_used ?? 0),
      video_seconds_monthly: plan?.video_seconds_monthly ?? 0,
      period_end: counter?.period_end ?? periodEnd,
    };
  });

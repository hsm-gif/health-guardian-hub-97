import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sanitizeHtml } from "@/lib/sanitize-html";
import {
  articleMatchesQuery,
  HELP_AUDIENCES,
  HELP_CATEGORIES,
  isValidHelpSlug,
  pickContextArticle,
  type HelpArticleSummary,
} from "@/lib/help";

// Help centre (docs/PLAN-FINALISATION.md, step É2). Public reads go through the
// service role with an explicit `status = published` filter, like listFaq.

const SUMMARY_COLUMNS =
  "id, slug, audience, category, route, position, updated_at, title_fr, title_ar, title_en, summary_fr, summary_ar, summary_en";
const FULL_COLUMNS = `${SUMMARY_COLUMNS}, body_fr, body_ar, body_en`;

// Built on use. The two public reads below validate without zod: the public
// help routes import this file for their loaders, and TanStack Start keeps
// the validators in the browser bundle (zod would weigh on every page).
const Audience = () => z.enum(HELP_AUDIENCES as [string, ...string[]]);
const Category = () => z.enum(HELP_CATEGORIES as [string, ...string[]]);

const invalid = () => new Error("err_invalid_request");
/** Optional string, at most max characters, among the allowed values when given. */
function optionalText(v: unknown, max: number, allowed?: readonly string[]): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string" || v.length > max || (allowed && !allowed.includes(v))) throw invalid();
  return v;
}

function toSummary<T extends HelpArticleSummary>(a: T): HelpArticleSummary {
  const { body_fr: _f, body_ar: _a, body_en: _e, ...rest } = a;
  return rest;
}

/** Published articles, optionally filtered by audience, category and a search query. */
export const listHelpArticles = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => {
    const o = (d ?? {}) as Record<string, unknown>;
    return {
      audience: optionalText(o.audience, 40, HELP_AUDIENCES),
      category: optionalText(o.category, 40, HELP_CATEGORIES),
      q: optionalText(o.q, 100),
    };
  })
  .handler(async ({ data }) => {
    let query = supabaseAdmin
      .from("help_articles")
      .select(data.q ? FULL_COLUMNS : SUMMARY_COLUMNS)
      .eq("status", "published")
      .order("position", { ascending: true })
      .order("title_fr", { ascending: true });
    // "all" articles concern every audience, so they stay in every filtered list.
    if (data.audience && data.audience !== "all")
      query = query.in("audience", [data.audience, "all"]);
    if (data.category) query = query.eq("category", data.category);
    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    let articles = (rows ?? []) as unknown as HelpArticleSummary[];
    // A few dozen articles: searching in memory handles Arabic and French
    // normalization without exposing a query language to the client.
    if (data.q?.trim()) articles = articles.filter((a) => articleMatchesQuery(a, data.q!));
    return { articles: articles.map(toSummary) };
  });

export const getHelpArticle = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => {
    const slug = optionalText((d as { slug?: unknown } | null)?.slug, 120);
    if (slug === undefined) throw invalid();
    return { slug };
  })
  .handler(async ({ data }) => {
    const { data: row, error } = await supabaseAdmin
      .from("help_articles")
      .select(FULL_COLUMNS)
      .eq("slug", data.slug)
      .eq("status", "published")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return { article: null, related: [] as HelpArticleSummary[] };
    const article = row as unknown as HelpArticleSummary & { body_fr: string };
    const { data: related } = await supabaseAdmin
      .from("help_articles")
      .select(SUMMARY_COLUMNS)
      .eq("status", "published")
      .in("audience", [article.audience, "all"])
      .neq("id", article.id)
      .order("position", { ascending: true })
      .limit(4);
    return {
      article: {
        ...article,
        body_fr: sanitizeHtml(article.body_fr ?? ""),
        body_ar: article.body_ar ? sanitizeHtml(article.body_ar) : null,
        body_en: article.body_en ? sanitizeHtml(article.body_en) : null,
      },
      related: (related ?? []) as unknown as HelpArticleSummary[],
    };
  });

/** Article documenting the page the user is on (for the "?" panel). */
export const getContextHelp = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ pathname: z.string().max(300) }).parse(d))
  .handler(async ({ data }) => {
    const { data: rows, error } = await supabaseAdmin
      .from("help_articles")
      .select(FULL_COLUMNS)
      .eq("status", "published")
      .not("route", "is", null);
    if (error) throw new Error(error.message);
    const found = pickContextArticle(
      (rows ?? []) as unknown as HelpArticleSummary[],
      data.pathname,
    );
    if (!found) return { article: null };
    return {
      article: {
        ...found,
        body_fr: sanitizeHtml(found.body_fr ?? ""),
        body_ar: found.body_ar ? sanitizeHtml(found.body_ar) : null,
        body_en: found.body_en ? sanitizeHtml(found.body_en) : null,
      },
    };
  });

/** Release notes of MediLink Desktop (stable builds) and platform news articles. */
export const listWhatsNew = createServerFn({ method: "GET" }).handler(async () => {
  const [{ data: releases }, { data: news }] = await Promise.all([
    supabaseAdmin
      .from("desktop_releases")
      .select("version, platform, release_notes_fr, release_notes_ar, published_at")
      .eq("status", "stable")
      .order("published_at", { ascending: false })
      .limit(20),
    supabaseAdmin
      .from("help_articles")
      .select(SUMMARY_COLUMNS)
      .eq("status", "published")
      .eq("category", "whats_new")
      .order("updated_at", { ascending: false })
      .limit(20),
  ]);
  return {
    releases: releases ?? [],
    news: (news ?? []) as unknown as HelpArticleSummary[],
  };
});

// ------------------------------------------------------------------- admin

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "platform_admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden");
}

export const adminListHelpArticles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("help_articles")
      .select(`${FULL_COLUMNS}, status`)
      .order("audience", { ascending: true })
      .order("position", { ascending: true });
    if (error) throw new Error(error.message);
    return { articles: data ?? [] };
  });

const OptionalText = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .transform((v) => (v && v.trim() ? v : null));

export const adminUpsertHelpArticle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        slug: z
          .string()
          .max(120)
          .refine(isValidHelpSlug, "Identifiant invalide (minuscules, chiffres, tirets)"),
        audience: Audience(),
        category: Category(),
        route: z
          .string()
          .max(200)
          .regex(/^\/[a-z0-9/_-]*$/, "Chemin attendu, ex. /appointments")
          .nullable(),
        position: z.number().int().min(0).max(10000),
        status: z.enum(["draft", "published"]),
        title_fr: z.string().min(1).max(200),
        title_ar: OptionalText(200),
        title_en: OptionalText(200),
        summary_fr: OptionalText(400),
        summary_ar: OptionalText(400),
        summary_en: OptionalText(400),
        body_fr: z.string().max(200_000),
        body_ar: OptionalText(200_000),
        body_en: OptionalText(200_000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { id, ...fields } = data;
    const row = {
      ...fields,
      body_fr: sanitizeHtml(fields.body_fr),
      body_ar: fields.body_ar ? sanitizeHtml(fields.body_ar) : null,
      body_en: fields.body_en ? sanitizeHtml(fields.body_en) : null,
      updated_by: context.userId,
    };
    const q = id
      ? supabaseAdmin.from("help_articles").update(row).eq("id", id).select("id").single()
      : supabaseAdmin.from("help_articles").insert(row).select("id").single();
    const { data: saved, error } = await q;
    if (error)
      throw new Error(error.code === "23505" ? "Cet identifiant est déjà utilisé" : error.message);
    return saved;
  });

export const adminDeleteHelpArticle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin.from("help_articles").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

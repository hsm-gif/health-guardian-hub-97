import { createServerFn } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type BlogPostSummary = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  cover_url: string | null;
  tags: string[];
  published_at: string | null;
  reading_minutes: number;
};

export type BlogPostFull = BlogPostSummary & {
  content_md: string;
  seo_title: string | null;
  seo_description: string | null;
  author_id: string | null;
  status: "draft" | "published" | "archived";
};

/** Public list of published posts (newest first). */
export const listPublishedPosts = createServerFn({ method: "GET" })
  .inputValidator((input: { limit?: number; tag?: string | null } | undefined) => input ?? {})
  .handler(async ({ data }) => {
    const limit = Math.min(data.limit ?? 20, 50);
    let q = supabaseAdmin
      .from("blog_posts")
      .select(
        "id,slug,title,excerpt,cover_url,tags,published_at,reading_minutes",
      )
      .eq("status", "published")
      .order("published_at", { ascending: false, nullsFirst: false })
      .limit(limit);
    if (data.tag) q = q.contains("tags", [data.tag]);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { posts: (rows ?? []) as BlogPostSummary[] };
  });

/** Public read of a single post by slug. */
export const getPostBySlug = createServerFn({ method: "GET" })
  .inputValidator((input: { slug: string }) => input)
  .handler(async ({ data }) => {
    const { data: row, error } = await supabaseAdmin
      .from("blog_posts")
      .select("*")
      .eq("slug", data.slug)
      .eq("status", "published")
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { post: (row ?? null) as BlogPostFull | null };
  });

/** Admin: list ALL posts (drafts + archived included). */
export const listAllPosts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("blog_posts")
      .select(
        "id,slug,title,status,published_at,tags,updated_at,reading_minutes",
      )
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { posts: data ?? [] };
  });

const UpsertSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9-]+$/),
  title: z.string().min(1).max(200),
  excerpt: z.string().max(500).nullable().optional(),
  cover_url: z.string().url().nullable().optional(),
  content_md: z.string().max(50000),
  tags: z.array(z.string().min(1).max(40)).max(10).optional().default([]),
  seo_title: z.string().max(120).nullable().optional(),
  seo_description: z.string().max(200).nullable().optional(),
  status: z.enum(["draft", "published", "archived"]),
  reading_minutes: z.number().int().min(1).max(60).optional(),
});

export const upsertPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => UpsertSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const payload = {
      ...data,
      author_id: userId,
      published_at:
        data.status === "published" ? new Date().toISOString() : null,
      reading_minutes:
        data.reading_minutes ??
        Math.max(1, Math.round(data.content_md.split(/\s+/).length / 200)),
    };
    const { data: row, error } = data.id
      ? await supabase
          .from("blog_posts")
          .update(payload)
          .eq("id", data.id)
          .select("id")
          .single()
      : await supabase.from("blog_posts").insert(payload).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const deletePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("blog_posts")
      .delete()
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Public list of FAQ entries grouped by category. */
export const listFaq = createServerFn({ method: "GET" }).handler(async () => {
  const { data, error } = await supabaseAdmin
    .from("faq_entries")
    .select("id,question,answer_md,category,position")
    .eq("published", true)
    .order("category", { ascending: true })
    .order("position", { ascending: true });
  if (error) throw new Error(error.message);
  return { faq: data ?? [] };
});

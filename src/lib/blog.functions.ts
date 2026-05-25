import { createServerFn } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import DOMPurify from "isomorphic-dompurify";

export type BlogPostSummary = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  cover_url: string | null;
  tags: string[];
  published_at: string | null;
  reading_minutes: number;
  view_count?: number;
  vote_score?: number;
  comment_count?: number;
  featured_rank?: number | null;
};

export type AuthorCard = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  is_doctor: boolean;
  clinic: { id: string; slug: string; name: string } | null;
};

export type BlogPostFull = BlogPostSummary & {
  content_md: string;
  cover_alt: string | null;
  seo_title: string | null;
  seo_description: string | null;
  author_id: string | null;
  author_role: string | null;
  clinic_id: string | null;
  status: "draft" | "published" | "archived";
  author?: AuthorCard | null;
};

const SANITIZE_OPTS = {
  ALLOWED_TAGS: [
    "p","br","strong","em","u","s","blockquote","code","pre","ul","ol","li",
    "h1","h2","h3","h4","a","img","figure","figcaption","hr","iframe","div","span",
  ],
  ALLOWED_ATTR: [
    "href","target","rel","src","alt","title","class","loading",
    "data-author-card","data-clinic-slug","data-doctor-id",
    "allow","allowfullscreen","frameborder","width","height",
  ],
  ALLOWED_URI_REGEXP: /^(https?:|mailto:|tel:|\/|#)/i,
  ADD_TAGS: ["iframe"],
};

function sanitizeHtml(input: string): string {
  return String(DOMPurify.sanitize(input, SANITIZE_OPTS as any));
}

/** Public list of published posts (newest first). */
export const listPublishedPosts = createServerFn({ method: "GET" })
  .inputValidator((input: { limit?: number; tag?: string | null } | undefined) => input ?? {})
  .handler(async ({ data }) => {
    const limit = Math.min(data.limit ?? 20, 50);
    let q = supabaseAdmin
      .from("blog_posts")
      .select(
        "id,slug,title,excerpt,cover_url,tags,published_at,reading_minutes,view_count,vote_score,comment_count,featured_rank",
      )
      .eq("status", "published")
      .order("published_at", { ascending: false, nullsFirst: false })
      .limit(limit);
    if (data.tag) q = q.contains("tags", [data.tag]);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { posts: (rows ?? []) as BlogPostSummary[] };
  });

/** Trending posts (featured_rank set, ascending rank). */
export const listTrendingPosts = createServerFn({ method: "GET" })
  .inputValidator((input: { limit?: number } | undefined) => input ?? {})
  .handler(async ({ data }) => {
    const limit = Math.min(data.limit ?? 6, 10);
    const { data: rows, error } = await supabaseAdmin
      .from("blog_posts")
      .select(
        "id,slug,title,excerpt,cover_url,tags,published_at,reading_minutes,view_count,vote_score,comment_count,featured_rank",
      )
      .eq("status", "published")
      .not("featured_rank", "is", null)
      .order("featured_rank", { ascending: true })
      .limit(limit);
    if (error) throw new Error(error.message);
    return { posts: (rows ?? []) as BlogPostSummary[] };
  });

async function loadAuthorCard(authorId: string | null, clinicId: string | null): Promise<AuthorCard | null> {
  if (!authorId) return null;
  const [{ data: profile }, { data: roles }, clinic] = await Promise.all([
    supabaseAdmin.from("profiles").select("id,full_name,avatar_url").eq("id", authorId).maybeSingle(),
    supabaseAdmin.from("user_roles").select("role").eq("user_id", authorId),
    clinicId
      ? supabaseAdmin.from("clinics").select("id,slug,name").eq("id", clinicId).maybeSingle()
      : Promise.resolve({ data: null } as any),
  ]);
  if (!profile) return null;
  const isDoctor = (roles ?? []).some((r) => r.role === "doctor");
  return {
    id: profile.id,
    full_name: profile.full_name,
    avatar_url: profile.avatar_url,
    is_doctor: isDoctor,
    clinic: clinic?.data ?? null,
  };
}

/** Public read of a single post by slug, with author card. */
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
    if (!row) return { post: null };
    const author = await loadAuthorCard(row.author_id, row.clinic_id);
    return { post: { ...row, author } as BlogPostFull };
  });

/** Admin: list ALL posts (drafts + archived included). */
export const listAllPosts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    const { data, error } = await supabase
      .from("blog_posts")
      .select(
        "id,slug,title,status,published_at,tags,updated_at,reading_minutes,view_count,vote_score,comment_count",
      )
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { posts: data ?? [] };
  });

/** Doctor: list MY posts only. */
export const listMyPosts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("blog_posts")
      .select(
        "id,slug,title,status,published_at,tags,updated_at,reading_minutes,view_count,vote_score,comment_count",
      )
      .eq("author_id", userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { posts: data ?? [] };
  });

/** Get a post by id for editing (own or admin). */
export const getPostById = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: row, error } = await supabase
      .from("blog_posts")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { post: row };
  });

const UpsertSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().min(1).max(120).regex(/^[a-z0-9-]+$/),
  title: z.string().min(1).max(200),
  excerpt: z.string().max(500).nullable().optional(),
  cover_url: z.string().url().nullable().optional(),
  cover_alt: z.string().max(200).nullable().optional(),
  content_md: z.string().max(200000),
  tags: z.array(z.string().min(1).max(40)).max(10).optional().default([]),
  seo_title: z.string().max(120).nullable().optional(),
  seo_description: z.string().max(200).nullable().optional(),
  status: z.enum(["draft", "published", "archived"]),
  reading_minutes: z.number().int().min(1).max(60).optional(),
  clinic_id: z.string().uuid().nullable().optional(),
});

export const upsertPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => UpsertSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Verify author can post (doctor, supplier or platform_admin)
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const r = (roles ?? []).map((x) => x.role);
    const isAdmin = r.includes("platform_admin");
    const isDoctor = r.includes("doctor");
    const isSupplier = r.includes("supplier");
    if (!isAdmin && !isDoctor && !isSupplier) {
      throw new Error("Réservé aux médecins, fournisseurs et administrateurs.");
    }
    const safeHtml = sanitizeHtml(data.content_md);
    const wordCount = safeHtml.replace(/<[^>]+>/g, " ").trim().split(/\s+/).length;
    const authorRole = isAdmin ? "platform_admin" : isDoctor ? "doctor" : "supplier";
    const payload: Record<string, unknown> = {
      ...data,
      content_md: safeHtml,
      author_id: userId,
      author_role: authorRole,
      published_at: data.status === "published" ? new Date().toISOString() : null,
      reading_minutes:
        data.reading_minutes ?? Math.max(1, Math.round(wordCount / 200)),
    };
    const { data: row, error } = data.id
      ? await supabase.from("blog_posts").update(payload as any).eq("id", data.id).select("id").single()
      : await supabase.from("blog_posts").insert(payload as any).select("id").single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const deletePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("blog_posts").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Record a view (dedup per day per viewer hash). Public — uses admin. */
export const recordView = createServerFn({ method: "POST" })
  .inputValidator((input: { slug: string; viewerHint?: string }) => input)
  .handler(async ({ data }) => {
    const { data: post } = await supabaseAdmin
      .from("blog_posts")
      .select("id")
      .eq("slug", data.slug)
      .eq("status", "published")
      .maybeSingle();
    if (!post) return { ok: false };
    const hint = data.viewerHint ?? "anon";
    // Hash to keep table small + no raw fingerprints.
    const enc = new TextEncoder().encode(hint);
    const buf = await crypto.subtle.digest("SHA-256", enc);
    const viewer_hash = Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 32);
    const { error: insErr } = await supabaseAdmin.from("blog_views").insert({
      post_id: post.id,
      viewer_hash,
    });
    if (insErr) {
      // unique violation = already counted today; not an error
      if (!insErr.message.toLowerCase().includes("duplicate")) {
        // swallow other errors silently to avoid breaking page render
      }
      return { ok: false };
    }
    // Increment counter
    const { data: cur } = await supabaseAdmin
      .from("blog_posts")
      .select("view_count")
      .eq("id", post.id)
      .single();
    const newCount = (cur?.view_count ?? 0) + 1;
    await supabaseAdmin.from("blog_posts").update({ view_count: newCount }).eq("id", post.id);
    // Refresh trending periodically (every 10 views)
    if (newCount % 10 === 0) {
      await supabaseAdmin.rpc("refresh_trending_posts");
    }
    return { ok: true };
  });

/** Toggle a vote (1 or -1). Same value = remove vote. */
export const togglePostVote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { post_id: string; value: 1 | -1 }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: existing } = await supabase
      .from("blog_votes")
      .select("value")
      .eq("post_id", data.post_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (existing && existing.value === data.value) {
      const { error } = await supabase
        .from("blog_votes")
        .delete()
        .eq("post_id", data.post_id)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
      return { value: 0 };
    }
    const { error } = await supabase
      .from("blog_votes")
      .upsert({ post_id: data.post_id, user_id: userId, value: data.value });
    if (error) throw new Error(error.message);
    return { value: data.value };
  });

/** Get current user's vote for a post (or 0). */
export const getMyVote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { post_id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row } = await supabase
      .from("blog_votes")
      .select("value")
      .eq("post_id", data.post_id)
      .eq("user_id", userId)
      .maybeSingle();
    return { value: (row?.value ?? 0) as 0 | 1 | -1 };
  });

export type BlogReactionKind = "like" | "love" | "haha" | "wow" | "sad" | "angry";

export type BlogComment = {
  id: string;
  post_id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  status: "pending" | "approved" | "hidden";
  created_at: string;
  author_name: string | null;
  author_avatar: string | null;
  author_verified: boolean;
  author_is_doctor: boolean;
  reactions: Record<BlogReactionKind, number>;
  my_reaction: BlogReactionKind | null;
};

const EMPTY_REACTIONS: Record<BlogReactionKind, number> = {
  like: 0, love: 0, haha: 0, wow: 0, sad: 0, angry: 0,
};

/** Public threaded comments for a post (approved only). */
export const listComments = createServerFn({ method: "GET" })
  .inputValidator((input: { post_id: string; viewer_id?: string | null }) => input)
  .handler(async ({ data }) => {
    const { data: rows, error } = await supabaseAdmin
      .from("blog_comments")
      .select("id,post_id,author_id,parent_id,body,status,created_at")
      .eq("post_id", data.post_id)
      .eq("status", "approved")
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    const list = rows ?? [];
    const authorIds = Array.from(new Set(list.map((r) => r.author_id)));
    const commentIds = list.map((r) => r.id);
    const [profsRes, rolesRes, reactionsRes] = await Promise.all([
      authorIds.length
        ? supabaseAdmin
            .from("profiles")
            .select("id,full_name,avatar_url,verified_badge")
            .in("id", authorIds)
        : Promise.resolve({ data: [] as any[] } as any),
      authorIds.length
        ? supabaseAdmin
            .from("user_roles")
            .select("user_id,role")
            .in("user_id", authorIds)
        : Promise.resolve({ data: [] as any[] } as any),
      commentIds.length
        ? supabaseAdmin
            .from("blog_comment_reactions")
            .select("comment_id,user_id,kind")
            .in("comment_id", commentIds)
        : Promise.resolve({ data: [] as any[] } as any),
    ]);
    const byId = new Map(((profsRes.data ?? []) as any[]).map((p: any) => [p.id, p]));
    const doctorSet = new Set(
      ((rolesRes.data ?? []) as any[])
        .filter((r: any) => r.role === "doctor")
        .map((r: any) => r.user_id),
    );
    const reactionMap = new Map<string, Record<BlogReactionKind, number>>();
    const myReactionMap = new Map<string, BlogReactionKind>();
    for (const r of (reactionsRes.data ?? []) as any[]) {
      const agg = reactionMap.get(r.comment_id) ?? { ...EMPTY_REACTIONS };
      agg[r.kind as BlogReactionKind] = (agg[r.kind as BlogReactionKind] ?? 0) + 1;
      reactionMap.set(r.comment_id, agg);
      if (data.viewer_id && r.user_id === data.viewer_id) {
        myReactionMap.set(r.comment_id, r.kind as BlogReactionKind);
      }
    }
    const comments: BlogComment[] = list.map((r) => ({
      ...r,
      author_name: byId.get(r.author_id)?.full_name ?? null,
      author_avatar: byId.get(r.author_id)?.avatar_url ?? null,
      author_verified: !!byId.get(r.author_id)?.verified_badge,
      author_is_doctor: doctorSet.has(r.author_id),
      reactions: reactionMap.get(r.id) ?? { ...EMPTY_REACTIONS },
      my_reaction: myReactionMap.get(r.id) ?? null,
    })) as BlogComment[];
    return { comments };
  });

/** Set/toggle a reaction on a comment. Same kind = remove. */
export const toggleCommentReaction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { comment_id: string; kind: BlogReactionKind }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: existing } = await supabase
      .from("blog_comment_reactions")
      .select("kind")
      .eq("comment_id", data.comment_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (existing && existing.kind === data.kind) {
      const { error } = await supabase
        .from("blog_comment_reactions")
        .delete()
        .eq("comment_id", data.comment_id)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
      return { kind: null as BlogReactionKind | null };
    }
    const { error } = await supabase
      .from("blog_comment_reactions")
      .upsert(
        { comment_id: data.comment_id, user_id: userId, kind: data.kind },
        { onConflict: "comment_id,user_id" },
      );
    if (error) throw new Error(error.message);
    return { kind: data.kind };
  });

const CommentSchema = z.object({
  post_id: z.string().uuid(),
  parent_id: z.string().uuid().nullable().optional(),
  body: z.string().trim().min(1).max(2000),
});

export const addComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CommentSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // basic 10s rate-limit
    const { data: recent } = await supabase
      .from("blog_comments")
      .select("created_at")
      .eq("author_id", userId)
      .order("created_at", { ascending: false })
      .limit(1);
    if (recent && recent[0]) {
      const ageMs = Date.now() - new Date(recent[0].created_at).getTime();
      if (ageMs < 10000) {
        throw new Error("Veuillez patienter quelques secondes avant de poster un autre commentaire.");
      }
    }
    const { data: row, error } = await supabase
      .from("blog_comments")
      .insert({
        post_id: data.post_id,
        parent_id: data.parent_id ?? null,
        body: data.body,
        author_id: userId,
        status: "approved",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

/** Moderate (author of post or admin). */
export const moderateComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string; status: "approved" | "hidden" }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("blog_comments")
      .update({ status: data.status })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Moderation queue: comments on posts the user authored, or all if platform_admin. */
export const listModerationComments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { status?: "pending" | "approved" | "hidden" } | undefined) => input ?? {})
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const status = data.status ?? "pending";
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const isAdmin = (roles ?? []).some((r) => r.role === "platform_admin");
    let q = supabaseAdmin
      .from("blog_comments")
      .select("id,post_id,author_id,parent_id,body,status,created_at")
      .eq("status", status)
      .order("created_at", { ascending: false })
      .limit(100);
    if (!isAdmin) {
      const { data: myPosts } = await supabaseAdmin
        .from("blog_posts")
        .select("id")
        .eq("author_id", userId);
      const ids = (myPosts ?? []).map((p) => p.id);
      if (ids.length === 0) return { comments: [] };
      q = q.in("post_id", ids);
    }
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    const authorIds = Array.from(new Set((rows ?? []).map((r) => r.author_id)));
    const postIds = Array.from(new Set((rows ?? []).map((r) => r.post_id)));
    const [{ data: profs }, { data: posts }] = await Promise.all([
      authorIds.length
        ? supabaseAdmin.from("profiles").select("id,full_name,avatar_url").in("id", authorIds)
        : Promise.resolve({ data: [] as any[] }),
      postIds.length
        ? supabaseAdmin.from("blog_posts").select("id,title,slug").in("id", postIds)
        : Promise.resolve({ data: [] as any[] }),
    ]);
    const byAuthor = new Map((profs ?? []).map((p) => [p.id, p]));
    const byPost = new Map((posts ?? []).map((p) => [p.id, p]));
    return {
      comments: (rows ?? []).map((r) => ({
        ...r,
        author_name: byAuthor.get(r.author_id)?.full_name ?? null,
        author_avatar: byAuthor.get(r.author_id)?.avatar_url ?? null,
        post_title: byPost.get(r.post_id)?.title ?? null,
        post_slug: byPost.get(r.post_id)?.slug ?? null,
      })),
    };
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

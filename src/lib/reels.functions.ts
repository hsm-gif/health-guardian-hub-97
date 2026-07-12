import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

function publicClient() {
  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

export const listReelsFeed = createServerFn({ method: "GET" })
  .inputValidator((i) =>
    z
      .object({
        cursor: z.string().nullish(),
        category: z.enum(["all", "social", "medical"]).default("all"),
        limit: z.number().int().min(1).max(20).default(10),
      })
      .parse(i ?? {}),
  )
  .handler(async ({ data }) => {
    const sb = publicClient();
    let q = sb
      .from("short_videos")
      .select(
        "id, author_id, video_url, thumbnail_url, duration_seconds, caption, category, source_type, views_count, likes_count, comments_count, shares_count, created_at",
      )
      .eq("visibility", "public")
      .eq("moderation_status", "approved")
      .order("created_at", { ascending: false })
      .limit(data.limit + 1);
    if (data.category !== "all") q = q.eq("category", data.category);
    if (data.cursor) q = q.lt("created_at", data.cursor);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    const list = rows ?? [];
    const hasMore = list.length > data.limit;
    const items = hasMore ? list.slice(0, data.limit) : list;
    return {
      items,
      nextCursor: hasMore ? items[items.length - 1].created_at : null,
    };
  });

const uploadSchema = z.object({
  storage_path: z.string().min(4).max(400),
  thumbnail_url: z.string().url().nullish(),
  duration_seconds: z.number().int().min(1).max(180),
  caption: z.string().max(500).optional(),
  category: z.enum(["social", "medical"]).default("social"),
  visibility: z.enum(["public", "followers", "private"]).default("public"),
});

export const createShortVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => uploadSchema.parse(i))
  .handler(async ({ data, context }) => {
    const { data: url } = context.supabase.storage
      .from("reels")
      .getPublicUrl(data.storage_path);
    const { data: row, error } = await context.supabase
      .from("short_videos")
      .insert({
        author_id: context.userId,
        video_url: url.publicUrl,
        thumbnail_url: data.thumbnail_url ?? null,
        duration_seconds: data.duration_seconds,
        caption: data.caption ?? null,
        category: data.category,
        visibility: data.visibility,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: row.id };
  });

export const deleteShortVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("short_videos")
      .delete()
      .eq("id", data.id)
      .eq("author_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const likeVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), liked: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    if (data.liked) {
      const { error } = await context.supabase
        .from("short_video_likes")
        .insert({ video_id: data.id, user_id: context.userId });
      if (error && !error.message.includes("duplicate")) throw new Error(error.message);
    } else {
      const { error } = await context.supabase
        .from("short_video_likes")
        .delete()
        .eq("video_id", data.id)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const recordVideoView = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("short_video_views")
      .insert({ video_id: data.id, viewer_id: context.userId });
    if (error && !error.message.includes("duplicate")) return { ok: false };
    return { ok: true };
  });

export const listVideoComments = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { data: rows, error } = await sb
      .from("short_video_comments")
      .select("id, author_id, content, created_at")
      .eq("video_id", data.id)
      .eq("is_hidden", false)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const addVideoComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ id: z.string().uuid(), content: z.string().trim().min(1).max(1000) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("short_video_comments")
      .insert({ video_id: data.id, author_id: context.userId, content: data.content })
      .select("id, author_id, content, created_at")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

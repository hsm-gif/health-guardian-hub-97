import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AccessToken } from "livekit-server-sdk";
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

function requireLiveKitEnv() {
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const wsUrl = process.env.LIVEKIT_URL;
  if (!apiKey || !apiSecret || !wsUrl) throw new Error("LiveKit non configuré");
  return { apiKey, apiSecret, wsUrl };
}

export const listLiveStreams = createServerFn({ method: "GET" })
  .inputValidator((i) =>
    z
      .object({
        category: z.enum(["all", "social", "medical"]).default("all"),
        status: z.enum(["live", "scheduled", "ended", "all"]).default("live"),
        limit: z.number().int().min(1).max(50).default(20),
      })
      .parse(i ?? {}),
  )
  .handler(async ({ data }) => {
    const sb = publicClient();
    let q = sb
      .from("live_streams")
      .select(
        "id, host_id, title, description, category, status, visibility, started_at, scheduled_at, viewer_count, viewer_count_peak, total_gifts_coins, cover_url, replay_video_id",
      )
      .eq("visibility", "public")
      .order("started_at", { ascending: false, nullsFirst: false })
      .limit(data.limit);
    if (data.status !== "all") q = q.eq("status", data.status);
    if (data.category !== "all") q = q.eq("category", data.category);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getLiveStream = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const sb = publicClient();
    const { data: row, error } = await sb
      .from("live_streams")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("Live introuvable");
    return row;
  });

export const createLiveStream = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        title: z.string().trim().min(1).max(200),
        description: z.string().max(2000).optional(),
        category: z.enum(["social", "medical"]).default("social"),
        visibility: z.enum(["public", "followers"]).default("public"),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const room = `${data.category}-${crypto.randomUUID()}`;
    const { data: row, error } = await context.supabase
      .from("live_streams")
      .insert({
        host_id: context.userId,
        title: data.title,
        description: data.description ?? null,
        category: data.category,
        visibility: data.visibility,
        livekit_room: room,
        status: "live",
        started_at: new Date().toISOString(),
      })
      .select("id, livekit_room, category, title")
      .single();
    if (error) throw new Error(error.message);

    const { apiKey, apiSecret, wsUrl } = requireLiveKitEnv();
    const at = new AccessToken(apiKey, apiSecret, {
      identity: context.userId,
      name: "Host",
      ttl: 60 * 60 * 4,
    });
    at.addGrant({
      room: row.livekit_room,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });
    const token = await at.toJwt();
    return { id: row.id, token, wsUrl, room: row.livekit_room };
  });

export const joinLiveStream = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: stream, error } = await context.supabase
      .from("live_streams")
      .select("id, host_id, livekit_room, status, visibility")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!stream) throw new Error("Live introuvable");
    if (stream.visibility !== "public")
      throw new Error("Live non accessible");
    if (stream.status !== "live") throw new Error("Ce live n'est pas actif");

    const { apiKey, apiSecret, wsUrl } = requireLiveKitEnv();
    const at = new AccessToken(apiKey, apiSecret, {
      identity: context.userId,
      name: "Viewer",
      ttl: 60 * 60,
    });
    at.addGrant({
      room: stream.livekit_room,
      roomJoin: true,
      canPublish: false,
      canSubscribe: true,
      canPublishData: true,
    });
    const token = await at.toJwt();

    await context.supabase
      .from("live_viewers")
      .insert({ stream_id: stream.id, user_id: context.userId });

    return { token, wsUrl, room: stream.livekit_room };
  });

export const endLiveStream = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("live_streams")
      .update({ status: "ended", ended_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("host_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const sendLiveChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        stream_id: z.string().uuid(),
        content: z.string().trim().min(1).max(300),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("live_chat_messages")
      .insert({
        stream_id: data.stream_id,
        user_id: context.userId,
        content: data.content,
      });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const sendLiveGift = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        stream_id: z.string().uuid(),
        gift_code: z.string().min(1).max(40),
        qty: z.number().int().min(1).max(100).default(1),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: res, error } = await context.supabase.rpc("send_live_gift", {
      _stream_id: data.stream_id,
      _gift_code: data.gift_code,
      _qty: data.qty,
    });
    if (error) throw new Error(error.message);
    return res as { balance: number; cost: number };
  });

export const getMyCoins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("user_coins")
      .select("balance, total_earned, total_spent, daily_last_reset")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (
      data ?? {
        balance: 0,
        total_earned: 0,
        total_spent: 0,
        daily_last_reset: null as string | null,
      }
    );
  });

export const claimDailyCoins = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("claim_daily_coins");
    if (error) throw new Error(error.message);
    return data as { claimed: boolean; balance: number; bonus?: number };
  });

export const listGiftCatalog = createServerFn({ method: "GET" }).handler(async () => {
  const sb = publicClient();
  const { data, error } = await sb
    .from("gift_catalog")
    .select("id, code, label_fr, label_ar, icon, coin_cost, animation_type, category")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
});

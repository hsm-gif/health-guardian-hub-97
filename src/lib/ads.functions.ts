import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { generateText, Output } from "ai";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway";

// ---------- pickAdsFor ----------
const PickSchema = z.object({
  surface: z.enum(["feed", "sidebar", "search", "waiting_room"]),
  count: z.number().int().min(1).max(10).default(3),
  keywords: z.array(z.string().max(60)).max(20).optional(),
  playlistId: z.string().uuid().optional(),
});

type AdItem = {
  id: string;
  kind: "platform" | "sponsored";
  title: string;
  description: string | null;
  media_url: string;
  media_type: string;
  link_url: string | null;
  display_seconds: number;
  sponsored_post_id?: string | null;
  reasons: string[];
};

export const pickAdsFor = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => PickSchema.parse(d))
  .handler(async ({ data }): Promise<{ ads: AdItem[] }> => {
    // Get current user (optional, anon allowed)
    let userId: string | null = null;
    let userRoles: string[] = [];
    let userCity: string | null = null;
    let interestScores: Record<string, number> = {};
    let personalizationEnabled = true;

    try {
      const { getRequestHeader } = await import("@tanstack/react-start/server");
      const auth = getRequestHeader("authorization");
      if (auth?.startsWith("Bearer ")) {
        const token = auth.slice(7);
        const { data: claims } = await supabaseAdmin.auth.getUser(token);
        if (claims?.user) {
          userId = claims.user.id;
          const [{ data: roles }, { data: profile }, { data: interest }] = await Promise.all([
            supabaseAdmin.from("user_roles").select("role").eq("user_id", userId),
            supabaseAdmin.from("profiles").select("city").eq("id", userId).maybeSingle(),
            supabaseAdmin
              .from("user_interest_profile")
              .select("interests, personalization_enabled")
              .eq("user_id", userId)
              .maybeSingle(),
          ]);
          userRoles = (roles ?? []).map((r) => r.role as string);
          userCity = (profile as { city?: string | null } | null)?.city ?? null;
          if (interest) {
            personalizationEnabled = interest.personalization_enabled ?? true;
            if (personalizationEnabled) {
              interestScores = (interest.interests as Record<string, number>) ?? {};
            }
          }
        }
      }
    } catch {
      // ignore; treat as anon
    }

    const now = new Date().toISOString();

    // 1. Platform ads (active, in window)
    const { data: platform } = await supabaseAdmin
      .from("platform_ads")
      .select(
        "id, title, description, media_url, media_type, link_url, weight, priority, display_seconds, target_roles, target_cities, target_keywords, sponsored_post_id, ad_type",
      )
      .eq("active", true)
      .eq("status", "active")
      .or(`starts_at.is.null,starts_at.lte.${now}`)
      .or(`ends_at.is.null,ends_at.gte.${now}`);

    type Candidate = AdItem & { score: number };
    const candidates: Candidate[] = [];

    for (const ad of platform ?? []) {
      const reasons: string[] = [];
      let score = (ad.weight ?? 1) + (ad.priority ?? 0);

      // Targeting filters (empty array = no filter)
      const tr = (ad.target_roles as string[]) ?? [];
      if (tr.length > 0) {
        if (!userId) continue;
        if (!tr.some((r) => userRoles.includes(r))) continue;
        reasons.push("rôle");
      }
      const tc = (ad.target_cities as string[]) ?? [];
      if (tc.length > 0) {
        if (!userCity || !tc.includes(userCity)) continue;
        reasons.push("ville");
      }
      const tk = (ad.target_keywords as string[]) ?? [];
      if (tk.length > 0 && personalizationEnabled) {
        let hit = 0;
        for (const kw of tk) {
          const s = interestScores[kw.toLowerCase()] ?? 0;
          if (s > 0) hit += s;
        }
        if (data.keywords?.length) {
          for (const kw of tk) {
            if (data.keywords.some((q) => q.toLowerCase().includes(kw.toLowerCase()))) hit += 1;
          }
        }
        if (hit > 0) {
          score += hit * 3;
          reasons.push("intérêts");
        }
      }

      candidates.push({
        id: ad.id as string,
        kind: "platform",
        title: ad.title as string,
        description: ad.description as string | null,
        media_url: ad.media_url as string,
        media_type: ad.media_type as string,
        link_url: ad.link_url as string | null,
        display_seconds: (ad.display_seconds as number) ?? 8,
        sponsored_post_id: (ad.sponsored_post_id as string | null) ?? null,
        reasons,
        score,
      });
    }

    // 2. Active sponsored posts (only for feed surface)
    if (data.surface === "feed" || data.surface === "sidebar") {
      const { data: sponsored } = await supabaseAdmin
        .from("sponsored_posts")
        .select(
          "id, post_id, target_roles, target_cities, target_keywords, impressions_paid, impressions_served, social_posts:post_id(id, content, image_url)",
        )
        .eq("status", "active")
        .or(`starts_at.is.null,starts_at.lte.${now}`)
        .or(`ends_at.is.null,ends_at.gte.${now}`);

      for (const sp of (sponsored ?? []) as Array<Record<string, unknown>>) {
        if ((sp.impressions_served as number) >= (sp.impressions_paid as number)) continue;
        const reasons: string[] = ["sponsorisé"];
        let score = 2;
        const tr = (sp.target_roles as string[]) ?? [];
        if (tr.length > 0) {
          if (!userId || !tr.some((r) => userRoles.includes(r))) continue;
        }
        const tc = (sp.target_cities as string[]) ?? [];
        if (tc.length > 0) {
          if (!userCity || !tc.includes(userCity)) continue;
        }
        const tk = (sp.target_keywords as string[]) ?? [];
        if (tk.length > 0 && personalizationEnabled) {
          for (const kw of tk) {
            const s = interestScores[kw.toLowerCase()] ?? 0;
            if (s > 0) score += s * 2;
          }
        }
        const post = sp.social_posts as {
          id: string;
          content: string;
          image_url: string | null;
        } | null;
        if (!post) continue;
        candidates.push({
          id: sp.id as string,
          kind: "sponsored",
          title: post.content.slice(0, 80),
          description: post.content,
          media_url: post.image_url ?? "",
          media_type: post.image_url ? "image" : "text",
          link_url: `/social?post=${post.id}`,
          display_seconds: 10,
          sponsored_post_id: sp.id as string,
          reasons,
          score,
        });
      }
    }

    // Sort + take N + add small random tie-breaker
    candidates.sort((a, b) => b.score - a.score || Math.random() - 0.5);
    const picked = candidates.slice(0, data.count);
    return { ads: picked.map(({ score: _s, ...rest }) => rest) };
  });

// ---------- recordSignal (search / view) ----------
const SignalSchema = z.object({
  kind: z.enum(["search", "view_post", "view_doctor", "view_clinic"]),
  value: z.string().min(1).max(200),
});

export const recordSignal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SignalSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: existing } = await supabaseAdmin
      .from("user_interest_profile")
      .select("last_searches, last_viewed_posts, interests")
      .eq("user_id", userId)
      .maybeSingle();

    const searches = (existing?.last_searches ?? []) as string[];
    const viewed = (existing?.last_viewed_posts ?? []) as string[];
    const interests = (existing?.interests ?? {}) as Record<string, number>;

    if (data.kind === "search") {
      searches.unshift(data.value);
      // bump tokens
      for (const tok of tokenize(data.value)) interests[tok] = (interests[tok] ?? 0) + 0.5;
    } else if (data.kind === "view_post") {
      viewed.unshift(data.value);
    } else {
      for (const tok of tokenize(data.value)) interests[tok] = (interests[tok] ?? 0) + 0.3;
    }

    await supabaseAdmin.from("user_interest_profile").upsert({
      user_id: userId,
      last_searches: searches.slice(0, 30),
      last_viewed_posts: viewed.slice(0, 50),
      interests: decay(interests),
    });
    return { ok: true };
  });

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && w.length <= 30)
    .slice(0, 8);
}
function decay(m: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(m)) {
    const nv = v * 0.98;
    if (nv > 0.05) out[k] = Number(nv.toFixed(3));
  }
  return out;
}

// ---------- recordImpression / recordClick ----------
const ImpSchema = z.object({
  ad_id: z.string().uuid(),
  ad_kind: z.enum(["platform", "sponsored"]),
  surface: z.enum(["feed", "sidebar", "search", "waiting_room"]),
  session_id: z.string().max(80).optional(),
});

export const recordImpression = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => ImpSchema.parse(d))
  .handler(async ({ data }) => {
    let userId: string | null = null;
    try {
      const { getRequestHeader } = await import("@tanstack/react-start/server");
      const auth = getRequestHeader("authorization");
      if (auth?.startsWith("Bearer ")) {
        const { data: claims } = await supabaseAdmin.auth.getUser(auth.slice(7));
        userId = claims?.user?.id ?? null;
      }
    } catch {
      // anon
    }

    const { data: imp } = await supabaseAdmin
      .from("ad_impressions")
      .insert({
        ad_id: data.ad_id,
        ad_kind: data.ad_kind,
        surface: data.surface,
        user_id: userId,
        session_id: data.session_id ?? null,
      })
      .select("id")
      .single();

    // Increment served count for sponsored
    if (data.ad_kind === "sponsored") {
      const { data: sp } = await supabaseAdmin
        .from("sponsored_posts")
        .select("impressions_served")
        .eq("id", data.ad_id)
        .single();
      if (sp) {
        await supabaseAdmin
          .from("sponsored_posts")
          .update({ impressions_served: (sp.impressions_served as number) + 1 })
          .eq("id", data.ad_id);
      }
    }

    return { impression_id: imp?.id ?? null };
  });

const ClickSchema = z.object({
  impression_id: z.string().uuid().optional(),
  ad_id: z.string().uuid(),
  link_url: z.string().max(500).optional(),
});

export const recordClick = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => ClickSchema.parse(d))
  .handler(async ({ data }) => {
    let userId: string | null = null;
    try {
      const { getRequestHeader } = await import("@tanstack/react-start/server");
      const auth = getRequestHeader("authorization");
      if (auth?.startsWith("Bearer ")) {
        const { data: claims } = await supabaseAdmin.auth.getUser(auth.slice(7));
        userId = claims?.user?.id ?? null;
      }
    } catch {
      // anon
    }
    await supabaseAdmin.from("ad_clicks").insert({
      impression_id: data.impression_id ?? null,
      ad_id: data.ad_id,
      user_id: userId,
      link_url: data.link_url ?? null,
    });
    if (data.impression_id) {
      await supabaseAdmin
        .from("ad_impressions")
        .update({ was_clicked: true, click_at: new Date().toISOString() })
        .eq("id", data.impression_id);
    }
    return { ok: true };
  });

// ---------- refreshInterests (IA batch) ----------
export const refreshInterests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const { data: profile } = await supabaseAdmin
      .from("user_interest_profile")
      .select("last_searches, last_viewed_posts, personalization_enabled")
      .eq("user_id", userId)
      .maybeSingle();
    if (!profile?.personalization_enabled) return { skipped: true };

    const searches = (profile.last_searches ?? []) as string[];
    const viewedIds = (profile.last_viewed_posts ?? []) as string[];
    if (searches.length === 0 && viewedIds.length === 0) return { skipped: true };

    const { data: posts } = await supabaseAdmin
      .from("social_posts")
      .select("content, tags")
      .in("id", viewedIds.slice(0, 20));

    const corpus = [
      ...searches.slice(0, 30),
      ...(posts ?? []).map((p) => `${p.content} ${(p.tags as string[])?.join(" ") ?? ""}`),
    ]
      .join("\n")
      .slice(0, 4000);

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) return { skipped: true };

    try {
      const provider = createLovableAiGatewayProvider(apiKey);
      const { experimental_output } = await generateText({
        model: provider("google/gemini-2.5-flash"),
        prompt: `Analyse ces recherches et publications médicales et extrais un profil d'intérêts. Mots-clés en minuscules. Score 1-5.\n\n${corpus}`,
        experimental_output: Output.object({
          schema: z.object({
            interests: z.record(z.string(), z.number().min(0).max(5)),
            top_specialties: z.array(z.string()).max(5),
          }),
        }),
      });
      await supabaseAdmin
        .from("user_interest_profile")
        .update({
          interests: experimental_output.interests,
          top_specialties: experimental_output.top_specialties,
        })
        .eq("user_id", userId);
      return { ok: true };
    } catch (e) {
      console.error("refreshInterests AI error", e);
      return { error: "ai_failed" };
    }
  });

// ---------- Sponsor a post ----------
const StartSponsorSchema = z.object({
  post_id: z.string().uuid(),
  package_id: z.string().uuid(),
  target_roles: z.array(z.string().max(40)).max(10).default([]),
  target_cities: z.array(z.string().max(60)).max(10).default([]),
  target_keywords: z.array(z.string().max(40)).max(15).default([]),
  payment_method: z.enum(["stripe", "manual"]).default("manual"),
});

export const startSponsorship = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => StartSponsorSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Verify post ownership
    const { data: post } = await supabase
      .from("social_posts")
      .select("id, author_id")
      .eq("id", data.post_id)
      .single();
    if (!post || post.author_id !== userId) {
      throw new Error("err_forbidden");
    }

    // Verify role eligibility
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const allowed = ["doctor", "clinic_admin", "lab_technician", "supplier", "platform_admin"];
    const ok = (roles ?? []).some((r) => allowed.includes(r.role as string));
    if (!ok) throw new Error("err_ineligible");

    const { data: pkg } = await supabaseAdmin
      .from("ad_packages")
      .select("*")
      .eq("id", data.package_id)
      .eq("active", true)
      .single();
    if (!pkg) throw new Error("err_invalid_package");

    const { data: sp, error } = await supabase
      .from("sponsored_posts")
      .insert({
        post_id: data.post_id,
        owner_id: userId,
        package_id: data.package_id,
        budget_amount: pkg.price as number,
        currency: pkg.currency as string,
        impressions_paid: pkg.impressions as number,
        target_roles: data.target_roles,
        target_cities: data.target_cities,
        target_keywords: data.target_keywords,
        status: "pending_payment",
      })
      .select("id")
      .single();
    if (error || !sp) throw new Error(error?.message ?? "err_action_failed");

    const { data: order } = await supabase
      .from("ad_orders")
      .insert({
        user_id: userId,
        sponsored_post_id: sp.id,
        package_id: data.package_id,
        amount: pkg.price as number,
        currency: pkg.currency as string,
        status: "pending",
        provider: data.payment_method,
      })
      .select("id")
      .single();

    return { sponsored_post_id: sp.id, order_id: order?.id ?? null };
  });

// ---------- Submit payment proof (manual) ----------
const ProofSchema = z.object({
  order_id: z.string().uuid(),
  payment_proof_path: z.string().min(1).max(500),
});

export const submitPaymentProof = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ProofSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: order } = await supabase
      .from("ad_orders")
      .select("id, sponsored_post_id, user_id, status")
      .eq("id", data.order_id)
      .single();
    if (!order || order.user_id !== userId) throw new Error("err_forbidden");
    if (order.status !== "pending") throw new Error("err_bad_status");

    await supabase
      .from("ad_orders")
      .update({ payment_proof_path: data.payment_proof_path })
      .eq("id", data.order_id);

    // Move sponsored post to pending review (admin will validate after seeing proof)
    if (order.sponsored_post_id) {
      await supabase
        .from("sponsored_posts")
        .update({ status: "pending_review" })
        .eq("id", order.sponsored_post_id);
    }
    return { ok: true };
  });

// ---------- Admin: list & decide ----------
export const adminListSponsored = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: role } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "platform_admin")
      .maybeSingle();
    if (!role) throw new Error("err_forbidden");

    const { data } = await supabaseAdmin
      .from("sponsored_posts")
      .select(
        "*, social_posts:post_id(content, image_url), ad_orders(id, status, payment_proof_path, provider, amount, currency)",
      )
      .order("created_at", { ascending: false });
    return { items: data ?? [] };
  });

const DecideSchema = z.object({
  sponsored_post_id: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
  rejection_reason: z.string().max(500).optional(),
});

export const adminDecideSponsored = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => DecideSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: role } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "platform_admin")
      .maybeSingle();
    if (!role) throw new Error("err_forbidden");

    const { data: sp } = await supabaseAdmin
      .from("sponsored_posts")
      .select("id, package_id, ad_packages:package_id(duration_days)")
      .eq("id", data.sponsored_post_id)
      .single();
    if (!sp) throw new Error("err_not_found");

    if (data.action === "approve") {
      const duration = (sp.ad_packages as { duration_days?: number } | null)?.duration_days ?? 7;
      const startsAt = new Date();
      const endsAt = new Date(Date.now() + duration * 86400000);
      await supabaseAdmin
        .from("sponsored_posts")
        .update({
          status: "active",
          starts_at: startsAt.toISOString(),
          ends_at: endsAt.toISOString(),
          reviewer_id: userId,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", data.sponsored_post_id);
      await supabaseAdmin
        .from("ad_orders")
        .update({ status: "paid", paid_at: new Date().toISOString() })
        .eq("sponsored_post_id", data.sponsored_post_id);
    } else {
      await supabaseAdmin
        .from("sponsored_posts")
        .update({
          status: "rejected",
          rejection_reason: data.rejection_reason ?? null,
          reviewer_id: userId,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", data.sponsored_post_id);
    }
    return { ok: true };
  });

// ---------- Signed URL for payment proof (admin) ----------
export const adminGetProofUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ path: z.string().min(1).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: role } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "platform_admin")
      .maybeSingle();
    if (!role) throw new Error("err_forbidden");
    const { data: signed } = await supabaseAdmin.storage
      .from("ads-payment-proofs")
      .createSignedUrl(data.path, 300);
    return { url: signed?.signedUrl ?? null };
  });

// ---------- Ad personalization preference ----------
export const getAdPersonalization = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    const { data } = await supabaseAdmin
      .from("user_interest_profile")
      .select("personalization_enabled, interests")
      .eq("user_id", userId)
      .maybeSingle();
    const interests = (data?.interests as Record<string, number>) ?? {};
    const top = Object.entries(interests)
      .sort((a, b) => (b[1] as number) - (a[1] as number))
      .slice(0, 8)
      .map(([k]) => k);
    return { enabled: data?.personalization_enabled !== false, topInterests: top };
  });

export const setAdPersonalization = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ enabled: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    await supabaseAdmin
      .from("user_interest_profile")
      .upsert(
        { user_id: userId, personalization_enabled: data.enabled },
        { onConflict: "user_id" },
      );
    return { ok: true };
  });

export const clearAdInterests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId } = context;
    await supabaseAdmin
      .from("user_interest_profile")
      .upsert(
        {
          user_id: userId,
          interests: {},
          last_searches: [],
          last_viewed_posts: [],
          top_specialties: [],
        },
        { onConflict: "user_id" },
      );
    return { ok: true };
  });

// ---------- Playlist fetch (public) ----------
export const getPlaylist = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({ slug: z.string().max(80).optional(), clinic_id: z.string().uuid().optional() })
      .parse(d),
  )
  .handler(async ({ data }) => {
    let q = supabaseAdmin
      .from("waiting_room_playlists")
      .select(
        "id, name, transition, loop, waiting_room_playlist_items(id, position, duration_seconds, ad_id, platform_ads:ad_id(id, title, description, media_url, media_type, link_url))",
      )
      .eq("active", true)
      .order("created_at", { ascending: false });
    if (data.slug) q = q.eq("slug", data.slug);
    else if (data.clinic_id) q = q.eq("clinic_id", data.clinic_id);
    else q = q.is("clinic_id", null);
    const { data: playlists } = await q.limit(1);
    const p = playlists?.[0];
    if (!p) return { playlist: null };
    const items = ((p.waiting_room_playlist_items as Array<Record<string, unknown>>) ?? []).sort(
      (a, b) => (a.position as number) - (b.position as number),
    );
    type AdRow = {
      id: string;
      title: string;
      description: string | null;
      media_url: string;
      media_type: string;
      link_url: string | null;
    };
    return {
      playlist: {
        id: p.id as string,
        name: p.name as string,
        transition: p.transition as string,
        loop: p.loop as boolean,
        items: items.map((it) => ({
          id: it.id as string,
          ad_id: it.ad_id as string,
          duration_seconds: it.duration_seconds as number,
          ad: (it.platform_ads as AdRow | null) ?? null,
        })),
      },
    };
  });

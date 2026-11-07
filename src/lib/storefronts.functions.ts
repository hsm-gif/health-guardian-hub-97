import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { aiAvailable, aiGateway, aiObjectWithUsage, gatewayFetch } from "@/lib/ai/provider.server";
import { assertQuota, recordUsage, pickModel } from "@/lib/ai-quota";
import { sendNotification } from "@/lib/notify.server";

const TEXT_MODEL = "google/gemini-3-flash-preview";
const IMAGE_MODEL = "google/gemini-3.1-flash-image-preview";

const PAYMENT_METHODS = [
  "on_site",
  "bank_transfer",
  "stripe",
  "chargily",
  "satim_cib",
  "edahabia",
] as const;
const KINDS = ["product", "service"] as const;
const STATUSES = ["draft", "published", "archived"] as const;

// ---------- helpers ----------
function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

async function logAi(args: {
  ownerId: string;
  storefrontId?: string;
  kind: string;
  prompt: unknown;
  response: unknown;
  model: string;
  duration_ms: number;
}) {
  try {
    await supabaseAdmin.from("storefront_ai_logs").insert({
      owner_id: args.ownerId,
      storefront_id: args.storefrontId ?? null,
      kind: args.kind,
      prompt: args.prompt as never,
      response: args.response as never,
      model: args.model,
      duration_ms: args.duration_ms,
    });
  } catch {
    // ignore logging errors
  }
}

// ---------- CRUD ----------
const StorefrontInputSchema = z.object({
  id: z.string().uuid().optional(),
  kind: z.enum(KINDS),
  title: z.string().min(2).max(120),
  subtitle: z.string().max(220).nullable().optional(),
  description_md: z.string().max(8000).nullable().optional(),
  benefits: z.array(z.string().max(200)).max(10).default([]),
  faq: z
    .array(z.object({ q: z.string().max(220), a: z.string().max(800) }))
    .max(10)
    .default([]),
  hero_image_url: z.string().url().nullable().optional(),
  gallery: z.array(z.string().url()).max(12).default([]),
  video_url: z.string().url().nullable().optional(),
  template: z.enum(["classic", "bold", "clinical", "pharma", "minimal"]).default("classic"),
  theme: z.record(z.string(), z.unknown()).default({}),
  price_cents: z.number().int().min(0).max(100_000_000),
  compare_at_cents: z.number().int().min(0).nullable().optional(),
  currency: z.string().length(3).default("DZD"),
  stock: z.number().int().min(0).nullable().optional(),
  availability: z.enum(["in_stock", "preorder", "out_of_stock"]).default("in_stock"),
  service_duration_minutes: z.number().int().min(5).max(600).nullable().optional(),
  service_location: z.enum(["in_clinic", "home_visit", "online"]).nullable().optional(),
  audience: z.array(z.enum(["patient", "doctor", "clinic", "lab"])).default([]),
  payment_methods: z.array(z.enum(PAYMENT_METHODS)).min(1),
  bank_details: z
    .object({
      bank: z.string().max(80).optional(),
      iban: z.string().max(40).optional(),
      account_name: z.string().max(120).optional(),
      notes: z.string().max(300).optional(),
    })
    .nullable()
    .optional(),
  seo: z
    .object({
      meta_title: z.string().max(120).optional(),
      meta_description: z.string().max(200).optional(),
    })
    .default({}),
  status: z.enum(STATUSES).default("draft"),
});

export const upsertStorefront = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => StorefrontInputSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context;

    // owner role: first non-patient role, fallback patient
    const { data: rolesRow } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    const roles = (rolesRow ?? []).map((r) => r.role as string);
    const owner_role =
      roles.find((r) => ["doctor", "clinic_owner", "lab_technician", "supplier"].includes(r)) ??
      roles[0] ??
      "patient";

    // slug
    let slug: string;
    if (data.id) {
      const { data: existing } = await supabaseAdmin
        .from("storefronts")
        .select("slug, owner_id")
        .eq("id", data.id)
        .maybeSingle();
      if (!existing || existing.owner_id !== userId) throw new Error("err_forbidden");
      slug = existing.slug;
    } else {
      const base = slugify(data.title) || "boutique";
      slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const row = {
      ...data,
      slug,
      owner_id: userId,
      owner_role,
    } as never;

    if (data.id) {
      const { data: updated, error } = await supabaseAdmin
        .from("storefronts")
        .update(row)
        .eq("id", data.id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return { storefront: updated };
    }

    const { data: created, error } = await supabaseAdmin
      .from("storefronts")
      .insert(row)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { storefront: created };
  });

export const listMyStorefronts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await supabaseAdmin
      .from("storefronts")
      .select("*")
      .eq("owner_id", context.userId)
      .order("updated_at", { ascending: false });
    return { storefronts: data ?? [] };
  });

export const getMyStorefront = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row } = await supabaseAdmin
      .from("storefronts")
      .select("*")
      .eq("id", data.id)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!row) throw new Error("err_not_found");
    return { storefront: row };
  });

export const deleteStorefront = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await supabaseAdmin
      .from("storefronts")
      .delete()
      .eq("id", data.id)
      .eq("owner_id", context.userId);
    return { ok: true };
  });

// ---------- Public read ----------
type StorefrontPublic = {
  id: string;
  owner_id: string;
  owner_role: string;
  kind: string;
  slug: string;
  title: string;
  subtitle: string | null;
  description_md: string | null;
  benefits: string[];
  faq: Array<{ q: string; a: string }>;
  hero_image_url: string | null;
  gallery: string[];
  video_url: string | null;
  template: string;
  theme: Record<string, string | number | boolean | null>;
  price_cents: number;
  compare_at_cents: number | null;
  currency: string;
  stock: number | null;
  availability: string;
  service_duration_minutes: number | null;
  service_location: string | null;
  audience: string[];
  payment_methods: string[];
  seo: { meta_title?: string; meta_description?: string };
  status: string;
  featured: boolean;
  meta_pixel_id?: string | null;
  google_ads_id?: string | null;
  google_ads_conversion_label?: string | null;
  ga4_measurement_id?: string | null;
  tracking_consent_mode?: "required" | "optional" | "disabled";
};
type StorefrontActiveExperiment = {
  id: string;
  name: string;
  variants: Array<{
    id: string;
    key: string;
    is_control: boolean;
    overrides: Record<string, string | number | boolean | null>;
    traffic_weight: number;
  }>;
};
type StorefrontOwner = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  specialty: string | null;
  verified_badge: boolean | null;
};
type StorefrontReview = {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  reviewer_id: string;
};

export const getStorefrontBySlug = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ slug: z.string().max(80) }).parse(d))
  .handler(
    async ({
      data,
    }): Promise<{
      storefront: StorefrontPublic | null;
      owner: StorefrontOwner | null;
      reviews: StorefrontReview[];
      experiment: StorefrontActiveExperiment | null;
    }> => {
      const { data: row } = await supabaseAdmin
        .from("storefronts")
        .select("*")
        .eq("slug", data.slug)
        .eq("status", "published")
        .maybeSingle();
      if (!row) return { storefront: null, owner: null, reviews: [], experiment: null };

      const [{ data: owner }, { data: reviews }] = await Promise.all([
        supabaseAdmin
          .from("profiles")
          .select("id, full_name, avatar_url, city, specialty, verified_badge")
          .eq("id", row.owner_id)
          .maybeSingle(),
        supabaseAdmin
          .from("storefront_reviews")
          .select("id, rating, comment, created_at, reviewer_id")
          .eq("storefront_id", row.id)
          .eq("approved", true)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      // Active experiment for client-side variant assignment
      const { data: expRow } = await supabaseAdmin
        .from("storefront_experiments")
        .select(
          "id, name, variants:storefront_experiment_variants(id, key, is_control, overrides, traffic_weight)",
        )
        .eq("storefront_id", row.id)
        .eq("status", "running")
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      await supabaseAdmin
        .from("storefronts")
        .update({ views_count: ((row as { views_count?: number }).views_count ?? 0) + 1 } as never)
        .eq("id", row.id)
        .then(
          () => undefined,
          () => undefined,
        );

      return {
        storefront: row as unknown as StorefrontPublic,
        owner: (owner ?? null) as StorefrontOwner | null,
        reviews: (reviews ?? []) as StorefrontReview[],
        experiment: (expRow ?? null) as StorefrontActiveExperiment | null,
      };
    },
  );

// ---------- AI: generate copy ----------
const GenerateCopySchema = z.object({
  kind: z.enum(KINDS),
  brief: z.string().min(3).max(2000),
  audience: z.array(z.enum(["patient", "doctor", "clinic", "lab"])).default([]),
  language: z.enum(["fr", "ar", "en"]).default("fr"),
  storefrontId: z.string().uuid().optional(),
});

export const generateCopy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => GenerateCopySchema.parse(d))
  .handler(async ({ data, context }) => {
    if (!aiAvailable()) throw new Error("err_ai_disabled");
    await assertQuota(context.userId, { tokens: 4000 });
    const gatewayModel = await pickModel(context.userId, "text", TEXT_MODEL);
    const t0 = Date.now();

    const langLabel = { fr: "français", ar: "arabe", en: "anglais" }[data.language];
    const audienceLabel = data.audience.length ? data.audience.join(", ") : "grand public médical";

    const system =
      "Tu rédiges des landing pages pour une plateforme médicale algérienne (DZD). " +
      "Reste factuel, évite les promesses thérapeutiques. " +
      "Adapte le ton au public cible. " +
      `Réponds en ${langLabel}.`;

    const prompt =
      `Type: ${data.kind === "product" ? "produit" : "service"}\n` +
      `Audience: ${audienceLabel}\n` +
      `Brief du créateur:\n${data.brief}\n\n` +
      `Produis un titre court (max 60 caractères), un sous-titre, ` +
      `une description en markdown (3-5 paragraphes), 4 à 6 bénéfices courts, ` +
      `4 questions/réponses FAQ pertinentes, un libellé de bouton CTA, ` +
      `un meta_title SEO (max 60) et meta_description (max 160).`;

    const { output, usage } = await aiObjectWithUsage(
      { system, user: prompt, gatewayModel },
      z.object({
        title: z.string(),
        subtitle: z.string(),
        description_md: z.string(),
        benefits: z.array(z.string()).min(3).max(8),
        faq: z
          .array(z.object({ q: z.string(), a: z.string() }))
          .min(2)
          .max(8),
        cta_label: z.string(),
        seo: z.object({
          meta_title: z.string(),
          meta_description: z.string(),
        }),
      }),
    );

    const model = usage.model;
    const tokensIn = usage.tokensIn;
    const tokensOut = usage.tokensOut;
    await recordUsage(context.userId, {
      feature: "storefront_copy",
      model,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
    });

    await logAi({
      ownerId: context.userId,
      storefrontId: data.storefrontId,
      kind: "generate_copy",
      prompt: { brief: data.brief, audience: data.audience, language: data.language },
      response: output,
      model,
      duration_ms: Date.now() - t0,
    });

    return { copy: output };
  });

// ---------- AI: enhance product image ----------
const EnhanceImageSchema = z.object({
  storefrontId: z.string().uuid().optional(),
  imageUrl: z.string().url(),
  instructions: z.string().max(500).optional(),
  variants: z.number().int().min(1).max(4).default(3),
});

export const enhanceProductImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => EnhanceImageSchema.parse(d))
  .handler(async ({ data, context }) => {
    // Image generation exists on the gateway only.
    aiGateway();
    // The server downloads the source image: only from the project's public
    // storefront media, never an arbitrary address (internal services).
    const source = new URL(data.imageUrl);
    const storage = new URL(process.env.SUPABASE_URL ?? "http://invalid");
    if (
      source.origin !== storage.origin ||
      !source.pathname.startsWith("/storage/v1/object/public/storefront-media/")
    ) {
      throw new Error("err_forbidden");
    }
    await assertQuota(context.userId, { images: data.variants });
    const imgModel = await pickModel(context.userId, "image", IMAGE_MODEL);
    const t0 = Date.now();

    // Fetch original
    const orig = await fetch(source, { redirect: "error" });
    if (!orig.ok) throw new Error("err_action_failed");
    const origBuf = new Uint8Array(await orig.arrayBuffer());
    const origMime = orig.headers.get("content-type") || "image/jpeg";

    // Call the AI gateway image endpoint (OpenAI-compatible chat-completions
    // with an image modality response) — Gemini image preview supports inline
    // base64 input and returns base64 inline image parts.
    const b64In = Buffer.from(origBuf).toString("base64");
    const variants: string[] = [];

    for (let i = 0; i < data.variants; i++) {
      const promptText =
        (data.instructions ||
          "Améliore la qualité, nettoie le fond, éclaire le produit pour un usage e-commerce médical professionnel.") +
        (i === 0
          ? " Hero produit centré, fond neutre clair, haute netteté."
          : i === 1
            ? " Mise en scène lifestyle clinique (cabinet médical lumineux)."
            : " Mockup d'ambiance avec accessoires médicaux discrets en arrière-plan.");

      const res = await gatewayFetch("chat/completions", {
        model: imgModel,
        modalities: ["image", "text"],
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: promptText },
              {
                type: "image_url",
                image_url: { url: `data:${origMime};base64,${b64In}` },
              },
            ],
          },
        ],
      });
      const j = (await res.json()) as {
        choices?: Array<{
          message?: {
            images?: Array<{ image_url?: { url?: string } }>;
            content?: unknown;
          };
        }>;
      };
      const url = j.choices?.[0]?.message?.images?.[0]?.image_url?.url;
      if (!url) continue;

      // url is data:image/png;base64,... — upload to storefront-media
      const m = url.match(/^data:(.+?);base64,(.+)$/);
      if (!m) continue;
      const mime = m[1];
      const ext = mime.includes("png") ? "png" : "jpg";
      const bytes = Buffer.from(m[2], "base64");
      const path = `${context.userId}/${Date.now()}-${i}.${ext}`;
      const { error: upErr } = await supabaseAdmin.storage
        .from("storefront-media")
        .upload(path, bytes, { contentType: mime, upsert: false });
      if (upErr) continue;
      const { data: pub } = supabaseAdmin.storage.from("storefront-media").getPublicUrl(path);
      variants.push(pub.publicUrl);
    }

    await recordUsage(context.userId, {
      feature: "storefront_image",
      model: imgModel,
      image_count: variants.length,
    });

    await logAi({
      ownerId: context.userId,
      storefrontId: data.storefrontId,
      kind: "enhance_image",
      prompt: { source: data.imageUrl, instructions: data.instructions, variants: data.variants },
      response: { variants },
      model: imgModel,
      duration_ms: Date.now() - t0,
    });

    if (variants.length === 0) throw new Error("Aucune variante générée");
    return { variants };
  });

// ---------- Orders ----------
const OrderSchema = z.object({
  storefront_id: z.string().uuid(),
  buyer_name: z.string().min(2).max(120),
  buyer_phone: z.string().min(6).max(30),
  buyer_email: z.string().email().optional().nullable(),
  delivery_address: z.string().max(400).optional().nullable(),
  quantity: z.number().int().min(1).max(50).default(1),
  scheduled_at: z.string().datetime().optional().nullable(),
  service_location: z.string().max(120).optional().nullable(),
  notes: z.string().max(600).optional().nullable(),
  payment_method: z.enum(PAYMENT_METHODS),
  payment_proof_path: z.string().max(300).optional().nullable(),
  promo_code: z.string().min(2).max(50).optional().nullable(),
});

export const createStorefrontOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => OrderSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: sf, error: sfErr } = await supabaseAdmin
      .from("storefronts")
      .select("id, owner_id, kind, price_cents, currency, stock, payment_methods, status")
      .eq("id", data.storefront_id)
      .maybeSingle();
    if (sfErr || !sf) throw new Error("err_not_found");
    if (sf.status !== "published") throw new Error("err_not_available");
    if (!(sf.payment_methods as string[]).includes(data.payment_method))
      throw new Error("err_payment_not_supported");
    if (sf.kind === "product" && sf.stock !== null && sf.stock !== undefined) {
      if ((sf.stock as number) < data.quantity) throw new Error("err_insufficient_stock");
    }

    const unit = sf.price_cents as number;
    const subtotal = unit * data.quantity;

    // Apply promo code (optional)
    let promoCodeId: string | null = null;
    let promoCode: string | null = null;
    let discountCents = 0;
    if (data.promo_code) {
      const { loadAndCheckPromo } = await import("./promo.functions");
      const res = await loadAndCheckPromo(data.promo_code, context.userId, sf.currency as string, [
        {
          storefront_id: sf.id,
          unit_price_cents: unit,
          quantity: data.quantity,
        },
      ]);
      if (!res.ok) throw new Error("err_promo_invalid");
      promoCodeId = res.promo.id;
      promoCode = res.promo.code;
      discountCents = res.discount;
    }
    const total = Math.max(0, subtotal - discountCents);

    // role of buyer
    const { data: buyerRoles } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    const role = (buyerRoles ?? []).map((r) => r.role as string)[0] ?? "patient";

    const status = data.payment_method === "on_site" ? "confirmed" : "pending";

    const { data: order, error } = await supabaseAdmin
      .from("storefront_orders")
      .insert({
        storefront_id: sf.id,
        owner_id: sf.owner_id,
        buyer_id: context.userId,
        buyer_role: role,
        buyer_name: data.buyer_name,
        buyer_phone: data.buyer_phone,
        buyer_email: data.buyer_email ?? null,
        delivery_address: data.delivery_address ?? null,
        quantity: data.quantity,
        unit_price_cents: unit,
        total_cents: total,
        subtotal_cents: subtotal,
        discount_cents: discountCents,
        promo_code_id: promoCodeId,
        promo_code: promoCode,
        currency: sf.currency as string,
        scheduled_at: data.scheduled_at ?? null,
        service_location: data.service_location ?? null,
        notes: data.notes ?? null,
        payment_method: data.payment_method,
        payment_proof_path: data.payment_proof_path ?? null,
        status,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    if (promoCodeId) {
      const { redeemPromo } = await import("./promo.functions");
      await redeemPromo({
        promoCodeId,
        userId: context.userId,
        orderId: order.id,
        orderKind: "storefront",
        discountCents,
      });
    }

    // decrement stock if product on_site (confirmed immediately)
    if (
      sf.kind === "product" &&
      sf.stock !== null &&
      sf.stock !== undefined &&
      status === "confirmed"
    ) {
      await supabaseAdmin
        .from("storefronts")
        .update({ stock: (sf.stock as number) - data.quantity, orders_count: undefined })
        .eq("id", sf.id);
    }

    // Notification to the owner
    await sendNotification({
      userId: sf.owner_id,
      kind: "storefront_order",
      titleKey: "notif_order_new_title",
      bodyKey: "notif_order_new_body",
      params: {
        buyer: data.buyer_name,
        qty: data.quantity,
        price: String(unit / 100),
        currency: sf.currency,
      },
      link: `/storefronts/orders`,
    });

    return { order };
  });

// Orders are read a page at a time (P5 / A3): the last 500 only, before.
const ORDERS_PAGE = 60;
const orderPage = (d: unknown): { page: number } => {
  const page = Number((d as { page?: unknown } | undefined)?.page ?? 0);
  if (!Number.isInteger(page) || page < 0 || page > 100_000) throw new Error("err_invalid_request");
  return { page };
};
const orderRange = (page: number): [number, number] => [
  page * ORDERS_PAGE,
  page * ORDERS_PAGE + ORDERS_PAGE - 1,
];

export const listOrdersForOwner = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(orderPage)
  .handler(async ({ data: input, context }) => {
    const { data, count } = await supabaseAdmin
      .from("storefront_orders")
      .select("*, storefronts:storefront_id(title, slug, kind)", { count: "exact" })
      .eq("owner_id", context.userId)
      .order("created_at", { ascending: false })
      .range(...orderRange(input.page));
    const orders = data ?? [];
    return { orders, total: count ?? orders.length, pageSize: ORDERS_PAGE };
  });

export const listOrdersForBuyer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(orderPage)
  .handler(async ({ data: input, context }) => {
    const { data, count } = await supabaseAdmin
      .from("storefront_orders")
      .select("*, storefronts:storefront_id(title, slug, kind, hero_image_url)", {
        count: "exact",
      })
      .eq("buyer_id", context.userId)
      .order("created_at", { ascending: false })
      .range(...orderRange(input.page));
    const orders = data ?? [];
    return { orders, total: count ?? orders.length, pageSize: ORDERS_PAGE };
  });

const DecideSchema = z.object({
  order_id: z.string().uuid(),
  decision: z.enum(["confirm", "mark_paid", "fulfill", "cancel", "refund"]),
  reason: z.string().max(300).optional(),
});

export const ownerDecideOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => DecideSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: order } = await supabaseAdmin
      .from("storefront_orders")
      .select("*")
      .eq("id", data.order_id)
      .maybeSingle();
    if (!order) throw new Error("err_not_found");
    if (order.owner_id !== context.userId) throw new Error("err_forbidden");

    const next = {
      confirm: "confirmed",
      mark_paid: "paid",
      fulfill: "fulfilled",
      cancel: "cancelled",
      refund: "refunded",
    } as const;
    const nextStatus = next[data.decision];

    const { data: updated, error } = await supabaseAdmin
      .from("storefront_orders")
      .update({ status: nextStatus, decision_reason: data.reason ?? null } as never)
      .eq("id", order.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    // notify buyer
    if (order.buyer_id) {
      await sendNotification({
        userId: order.buyer_id,
        kind: "storefront_order_update",
        titleKey: "notif_order_update_title",
        ...(data.reason ? { body: data.reason } : { bodyKey: "notif_order_update_body" }),
        params: { status: { $t: `st_${nextStatus}` } },
        link: "/my-orders",
      });
    }

    return { order: updated };
  });

// ---------- Payment proof signed URL (for owner) ----------
export const getProofSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ order_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: o } = await supabaseAdmin
      .from("storefront_orders")
      .select("owner_id, payment_proof_path")
      .eq("id", data.order_id)
      .maybeSingle();
    if (!o || o.owner_id !== context.userId || !o.payment_proof_path)
      throw new Error("err_forbidden");
    const { data: signed } = await supabaseAdmin.storage
      .from("storefront-proofs")
      .createSignedUrl(o.payment_proof_path, 300);
    return { url: signed?.signedUrl ?? null };
  });

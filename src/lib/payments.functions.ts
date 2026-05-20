import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// ---------- Encryption helpers (AES-256-GCM) ----------
async function getKey(): Promise<CryptoKey> {
  const raw = process.env.PAYMENT_ENCRYPTION_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!raw) throw new Error("PAYMENT_ENCRYPTION_KEY non configurée");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function encrypt(plain: string): Promise<string> {
  const key = await getKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plain),
  );
  const out = new Uint8Array(iv.byteLength + enc.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(enc), iv.byteLength);
  return Buffer.from(out).toString("base64");
}

async function decrypt(b64: string): Promise<string> {
  const key = await getKey();
  const all = Buffer.from(b64, "base64");
  const iv = all.subarray(0, 12);
  const data = all.subarray(12);
  const dec = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
  return new TextDecoder().decode(dec);
}

// ---------- Admin guard ----------
async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin.rpc("has_role", {
    _user_id: userId,
    _role: "platform_admin",
  });
  if (error || !data) throw new Error("Accès réservé aux administrateurs");
}

// ---------- Providers ----------
export const listPaymentProviders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin
      .from("payment_providers")
      .select("*")
      .order("code");
    if (error) throw new Error(error.message);

    // Compter les secrets définis par provider (sans valeur)
    const { data: secrets } = await supabaseAdmin
      .from("payment_provider_secrets")
      .select("provider_code, key_name");
    const byProvider = new Map<string, string[]>();
    (secrets ?? []).forEach((s) => {
      const arr = byProvider.get(s.provider_code) ?? [];
      arr.push(s.key_name);
      byProvider.set(s.provider_code, arr);
    });

    return {
      providers: (data ?? []).map((p) => ({
        ...p,
        configured_keys: byProvider.get(p.code) ?? [],
      })),
    };
  });

const UpdateProviderSchema = z.object({
  code: z.string().min(2).max(50),
  enabled: z.boolean().optional(),
  mode: z.enum(["test", "live"]).optional(),
  currency: z.string().length(3).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
});

export const updatePaymentProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => UpdateProviderSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const patch: {
      enabled?: boolean;
      mode?: string;
      currency?: string;
      config?: Record<string, unknown>;
    } = {};
    if (data.enabled !== undefined) patch.enabled = data.enabled;
    if (data.mode !== undefined) patch.mode = data.mode;
    if (data.currency !== undefined) patch.currency = data.currency;
    if (data.config !== undefined) patch.config = data.config as Record<string, unknown>;
    const { error } = await supabaseAdmin
      .from("payment_providers")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .update(patch as any)
      .eq("code", data.code);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------- Secrets ----------
const SetSecretSchema = z.object({
  provider_code: z.string().min(2).max(50),
  key_name: z.string().min(2).max(80).regex(/^[a-z0-9_]+$/),
  value: z.string().min(1).max(4000),
});

export const setProviderSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SetSecretSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const value_encrypted = await encrypt(data.value);
    const { error } = await supabaseAdmin
      .from("payment_provider_secrets")
      .upsert(
        {
          provider_code: data.provider_code,
          key_name: data.key_name,
          value_encrypted,
          last_rotated_at: new Date().toISOString(),
        },
        { onConflict: "provider_code,key_name" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteProviderSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ provider_code: z.string(), key_name: z.string() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { error } = await supabaseAdmin
      .from("payment_provider_secrets")
      .delete()
      .eq("provider_code", data.provider_code)
      .eq("key_name", data.key_name);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Internal helper for webhook routes — never expose to client
export async function getProviderSecret(provider_code: string, key_name: string): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("payment_provider_secrets")
    .select("value_encrypted")
    .eq("provider_code", provider_code)
    .eq("key_name", key_name)
    .maybeSingle();
  if (!data) return null;
  try {
    return await decrypt(data.value_encrypted);
  } catch {
    return null;
  }
}

// ---------- Payment intents (stubs) ----------
const CreateIntentSchema = z.object({
  provider_code: z.enum(["satim_cib", "edahabia", "stripe"]),
  amount_cents: z.number().int().min(1),
  currency: z.string().length(3),
  order_id: z.string().uuid().optional(),
});

export const createPaymentIntent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => CreateIntentSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: provider } = await supabaseAdmin
      .from("payment_providers")
      .select("*")
      .eq("code", data.provider_code)
      .maybeSingle();

    if (!provider || !provider.enabled) {
      return {
        status: "unavailable" as const,
        message: "Cette méthode de paiement n'est pas encore activée.",
      };
    }

    const { count: keyCount } = await supabaseAdmin
      .from("payment_provider_secrets")
      .select("id", { count: "exact", head: true })
      .eq("provider_code", data.provider_code);

    // Crée toujours une transaction "pending" pour traçabilité
    const { data: txn, error } = await supabaseAdmin
      .from("payment_transactions")
      .insert({
        user_id: context.userId,
        provider_code: data.provider_code,
        amount_cents: data.amount_cents,
        currency: data.currency,
        order_id: data.order_id ?? null,
        status: "pending",
        payment_method: data.provider_code,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    if (!keyCount) {
      return {
        status: "stub" as const,
        transaction_id: txn.id,
        message:
          "Provider configuré mais identifiants non saisis. La transaction est en attente.",
      };
    }

    // Quand les vraies clés seront en place : créer la session SATIM/Stripe et renvoyer redirect_url
    return {
      status: "ready" as const,
      transaction_id: txn.id,
      message: "Intégration passerelle à finaliser après réception des identifiants marchand.",
      redirect_url: null as string | null,
    };
  });

// ---------- Transactions ----------
export const listPaymentTransactions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        provider_code: z.string().optional(),
        status: z.string().optional(),
        limit: z.number().int().min(1).max(500).default(100),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    let q = supabaseAdmin
      .from("payment_transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.provider_code) q = q.eq("provider_code", data.provider_code);
    if (data.status) q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { transactions: rows ?? [] };
  });

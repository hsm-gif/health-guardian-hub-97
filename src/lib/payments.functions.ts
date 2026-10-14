import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { decryptSecret, encryptSecret } from "@/lib/server-crypto.server";
import { createChargilyCheckout } from "@/lib/chargily.server";

// ---------- Encryption ----------
// New secrets are encrypted with the dedicated PAYMENT_ENCRYPTION_KEY only
// (server-crypto). Secrets written before that change may have been encrypted
// with the service-role key fallback: they stay readable and are re-encrypted
// with the dedicated key on first read.
async function legacyDecrypt(b64: string): Promise<string | null> {
  const raw = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!raw) return null;
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const key = await crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, ["decrypt"]);
  const all = Buffer.from(b64, "base64");
  const dec = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: all.subarray(0, 12) },
    key,
    all.subarray(12),
  );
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
    const { data, error } = await supabaseAdmin.from("payment_providers").select("*").order("code");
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
  key_name: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9_]+$/),
  value: z.string().min(1).max(4000),
});

export const setProviderSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => SetSecretSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const value_encrypted = await encryptSecret(data.value);
    const { error } = await supabaseAdmin.from("payment_provider_secrets").upsert(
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
export async function getProviderSecret(
  provider_code: string,
  key_name: string,
): Promise<string | null> {
  const { data } = await supabaseAdmin
    .from("payment_provider_secrets")
    .select("value_encrypted")
    .eq("provider_code", provider_code)
    .eq("key_name", key_name)
    .maybeSingle();
  if (!data) return null;
  try {
    return await decryptSecret(data.value_encrypted);
  } catch {
    // Legacy ciphertext: decrypt with the old fallback key, then migrate it.
    let plain: string | null;
    try {
      plain = await legacyDecrypt(data.value_encrypted);
    } catch {
      return null;
    }
    if (plain === null) return null;
    try {
      await supabaseAdmin
        .from("payment_provider_secrets")
        .update({ value_encrypted: await encryptSecret(plain) })
        .eq("provider_code", provider_code)
        .eq("key_name", key_name);
    } catch {
      // PAYMENT_ENCRYPTION_KEY not configured yet — keep the legacy ciphertext.
    }
    return plain;
  }
}

// ---------- Payment intents ----------
export const PAYMENT_PROVIDER_CODES = ["chargily", "satim_cib", "edahabia", "stripe"] as const;

const CreateIntentSchema = z.object({
  provider_code: z.enum(PAYMENT_PROVIDER_CODES),
  amount_cents: z.number().int().min(1),
  currency: z.string().length(3),
  order_id: z.string().uuid().optional(),
  teleconsultation_id: z.string().uuid().optional(),
  /** Card network for Chargily: Edahabia (Algérie Poste) or CIB. */
  method: z.enum(["edahabia", "cib"]).optional(),
  /** Page the payer comes back to; must be on this site. */
  return_url: z.string().url().optional(),
  locale: z.enum(["ar", "fr", "en"]).optional(),
});

/** Absolute base URL of the site, for gateway redirects and webhooks. */
function siteOrigin(returnUrl: string | undefined): string | null {
  const configured = process.env.PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  if (!returnUrl) return null;
  const u = new URL(returnUrl);
  return u.protocol === "https:" || u.hostname === "localhost" ? u.origin : null;
}

/**
 * Opens a Chargily checkout for a pending payment_transactions row and stores
 * the gateway's checkout id on it. Shared by orders, teleconsultations and
 * subscription plans; the webhook settles the row.
 */
export async function openChargilyCheckout(opts: {
  txnId: string;
  amountCents: number;
  currency: string;
  live: boolean;
  method?: "edahabia" | "cib";
  returnUrl?: string;
  locale?: "ar" | "fr" | "en";
  description?: string;
}) {
  const { txnId } = opts;
  const secretKey = await getProviderSecret("chargily", "secret_key");
  const origin = siteOrigin(opts.returnUrl);
  if (!secretKey || !origin) {
    return {
      status: "stub" as const,
      transaction_id: txnId,
      message: !secretKey
        ? "Chargily est activé mais la clé secrète n'est pas saisie."
        : "URL du site inconnue : configurer PUBLIC_SITE_URL.",
      redirect_url: null as string | null,
    };
  }
  if (opts.currency.toUpperCase() !== "DZD")
    throw new Error("Chargily n'accepte que le dinar (DZD).");
  const back = opts.returnUrl ?? `${origin}/`;
  const sep = back.includes("?") ? "&" : "?";
  try {
    const checkout = await createChargilyCheckout({
      secretKey,
      mode: opts.live ? "live" : "test",
      amountDzd: opts.amountCents / 100,
      paymentMethod: opts.method,
      successUrl: `${back}${sep}payment=success&txn=${txnId}`,
      failureUrl: `${back}${sep}payment=failed&txn=${txnId}`,
      webhookUrl: `${origin}/api/public/payments/chargily/webhook`,
      locale: opts.locale,
      description: opts.description,
      metadata: { transaction_id: txnId },
    });
    await supabaseAdmin
      .from("payment_transactions")
      .update({ provider_txn_id: checkout.id, raw_response: checkout as never })
      .eq("id", txnId);
    return {
      status: "ready" as const,
      transaction_id: txnId,
      message: "Redirection vers Chargily Pay…",
      redirect_url: checkout.checkout_url as string | null,
    };
  } catch (e) {
    await supabaseAdmin
      .from("payment_transactions")
      .update({ status: "failed", raw_response: { error: (e as Error).message } as never })
      .eq("id", txnId);
    throw e;
  }
}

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
        redirect_url: null as string | null,
      };
    }

    // Always record a pending transaction for traceability.
    const { data: txn, error } = await supabaseAdmin
      .from("payment_transactions")
      .insert({
        user_id: context.userId,
        provider_code: data.provider_code,
        amount_cents: data.amount_cents,
        currency: data.currency,
        order_id: data.order_id ?? null,
        teleconsultation_id: data.teleconsultation_id ?? null,
        status: "pending",
        payment_method: data.method ?? data.provider_code,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    if (data.provider_code === "chargily") {
      return openChargilyCheckout({
        txnId: txn.id,
        amountCents: data.amount_cents,
        currency: data.currency,
        live: provider.mode === "live",
        method: data.method,
        returnUrl: data.return_url,
        locale: data.locale,
      });
    }

    const { count: keyCount } = await supabaseAdmin
      .from("payment_provider_secrets")
      .select("id", { count: "exact", head: true })
      .eq("provider_code", data.provider_code);

    return {
      status: keyCount ? ("ready" as const) : ("stub" as const),
      transaction_id: txn.id,
      message: keyCount
        ? "Intégration passerelle à finaliser après réception des identifiants marchand."
        : "Provider configuré mais identifiants non saisis. La transaction est en attente.",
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

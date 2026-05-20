import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sha256Hex } from "./server-crypto.server";

const ALLOWED_SCOPES = ["read", "write", "appointments:read", "appointments:write", "patients:read", "orders:read"] as const;

// ----- Create -----
export const createApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      name: z.string().min(1).max(100),
      scopes: z.array(z.enum(ALLOWED_SCOPES)).min(1).max(10),
      rateLimitPerMin: z.number().int().min(1).max(6000).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    // Generate token: pk_live_<32 random hex>
    const random = crypto.getRandomValues(new Uint8Array(24));
    const hex = Array.from(random).map((b) => b.toString(16).padStart(2, "0")).join("");
    const token = `pk_live_${hex}`;
    const hash = await sha256Hex(token);
    const prefix = token.slice(0, 12); // pk_live_xxxx

    const { data: row, error } = await supabaseAdmin
      .from("api_keys")
      .insert({
        owner_user_id: context.userId,
        name: data.name,
        key_prefix: prefix,
        key_hash: hash,
        scopes: data.scopes,
        rate_limit_per_min: data.rateLimitPerMin ?? 60,
      })
      .select("id, name, key_prefix, scopes, rate_limit_per_min, created_at")
      .single();
    if (error) throw new Error(error.message);
    // Token returned ONCE
    return { key: row, token };
  });

// ----- List -----
export const listApiKeys = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await supabaseAdmin
      .from("api_keys")
      .select("id, name, key_prefix, scopes, rate_limit_per_min, last_used_at, revoked_at, created_at")
      .eq("owner_user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { keys: data ?? [] };
  });

// ----- Revoke -----
export const revokeApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { error } = await supabaseAdmin
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("owner_user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ----- Authenticate (used by /api/public/v1/* routes) -----
export async function authenticateApiKey(
  bearer: string | null,
  requiredScope?: string,
): Promise<{ keyId: string; ownerId: string; scopes: string[] } | { error: string; status: number }> {
  if (!bearer) return { error: "Missing bearer token", status: 401 };
  const token = bearer.replace(/^Bearer\s+/i, "").trim();
  if (!token.startsWith("pk_")) return { error: "Invalid token format", status: 401 };
  const hash = await sha256Hex(token);
  const { data: key } = await supabaseAdmin
    .from("api_keys")
    .select("id, owner_user_id, scopes, rate_limit_per_min, revoked_at")
    .eq("key_hash", hash)
    .maybeSingle();
  if (!key || key.revoked_at) return { error: "Invalid or revoked key", status: 401 };
  const scopes = key.scopes as string[];
  if (requiredScope && !scopes.includes(requiredScope) && !scopes.includes("write") && !scopes.includes("read")) {
    return { error: `Missing scope: ${requiredScope}`, status: 403 };
  }
  // Rate-limit: increment current minute bucket
  const minuteBucket = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
  await supabaseAdmin.rpc("upsert_api_key_usage", { _key: key.id, _bucket: minuteBucket }).then(
    () => undefined,
    async () => {
      // Fallback: manual upsert (function may not exist yet)
      const { data: existing } = await supabaseAdmin
        .from("api_key_usage")
        .select("count")
        .eq("api_key_id", key.id)
        .eq("minute_bucket", minuteBucket)
        .maybeSingle();
      if (existing) {
        await supabaseAdmin
          .from("api_key_usage")
          .update({ count: existing.count + 1 })
          .eq("api_key_id", key.id)
          .eq("minute_bucket", minuteBucket);
      } else {
        await supabaseAdmin.from("api_key_usage").insert({ api_key_id: key.id, minute_bucket: minuteBucket, count: 1 });
      }
    },
  );
  const { data: usage } = await supabaseAdmin
    .from("api_key_usage")
    .select("count")
    .eq("api_key_id", key.id)
    .eq("minute_bucket", minuteBucket)
    .maybeSingle();
  if (usage && usage.count > key.rate_limit_per_min) {
    return { error: "Rate limit exceeded", status: 429 };
  }
  await supabaseAdmin.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", key.id);
  return { keyId: key.id, ownerId: key.owner_user_id, scopes };
}

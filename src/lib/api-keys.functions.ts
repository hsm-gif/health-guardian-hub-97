import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sha256Hex } from "./server-crypto.server";

const ALLOWED_SCOPES = [
  "read",
  "write",
  "appointments:read",
  "appointments:write",
  "patients:read",
  "orders:read",
] as const;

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
    const hex = Array.from(random)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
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
      .select(
        "id, name, key_prefix, scopes, rate_limit_per_min, last_used_at, revoked_at, created_at",
      )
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

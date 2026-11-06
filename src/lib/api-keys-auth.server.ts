// Server-only: validate API key from incoming Bearer header + rate-limit.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sha256Hex } from "./server-crypto.server";

export async function authenticateApiKey(
  bearer: string | null,
  requiredScope?: string,
): Promise<
  { keyId: string; ownerId: string; scopes: string[] } | { error: string; status: number }
> {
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
  if (
    requiredScope &&
    !scopes.includes(requiredScope) &&
    !scopes.includes("write") &&
    !scopes.includes("read")
  ) {
    return { error: `Missing scope: ${requiredScope}`, status: 403 };
  }
  const minuteBucket = new Date(Math.floor(Date.now() / 60000) * 60000).toISOString();
  const { data: existing } = await supabaseAdmin
    .from("api_key_usage")
    .select("count")
    .eq("api_key_id", key.id)
    .eq("minute_bucket", minuteBucket)
    .maybeSingle();
  const nextCount = (existing?.count ?? 0) + 1;
  if (existing) {
    await supabaseAdmin
      .from("api_key_usage")
      .update({ count: nextCount })
      .eq("api_key_id", key.id)
      .eq("minute_bucket", minuteBucket);
  } else {
    await supabaseAdmin.from("api_key_usage").insert({
      api_key_id: key.id,
      minute_bucket: minuteBucket,
      count: 1,
    });
  }
  if (nextCount > key.rate_limit_per_min) {
    return { error: "Rate limit exceeded", status: 429 };
  }
  await supabaseAdmin
    .from("api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", key.id);
  return { keyId: key.id, ownerId: key.owner_user_id, scopes };
}

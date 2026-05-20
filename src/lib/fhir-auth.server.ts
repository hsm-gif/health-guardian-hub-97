// Server-only helpers for FHIR partner verification.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyFhirPartnerKey(
  bearer: string | null,
): Promise<{ id: string; name: string; scopes: string[] } | null> {
  if (!bearer) return null;
  const token = bearer.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const hash = await sha256Hex(token);
  const { data } = await supabaseAdmin
    .from("fhir_partners")
    .select("id,name,scopes,active")
    .eq("api_key_hash", hash)
    .maybeSingle();
  if (!data || !data.active) return null;
  await supabaseAdmin
    .from("fhir_partners")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id);
  return { id: data.id, name: data.name, scopes: data.scopes as string[] };
}

// Server-only helper for authenticating lab analyzer API keys.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ipAllowed } from "./lab/net";
import { canonicalJson } from "./lab/canonical";

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export type AnalyzerIdentity = {
  id: string;
  name: string;
  clinic_id: string;
  protocol: string;
};

/**
 * Identifies the analyzer (or the lab connector speaking for it) by its API
 * key, and refuses it when the request comes from outside its allowed address.
 */
export async function verifyAnalyzerKey(
  bearer: string | null,
  ip?: string,
): Promise<AnalyzerIdentity | null> {
  if (!bearer) return null;
  const token = bearer.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const hash = await sha256Hex(token);
  const { data } = await supabaseAdmin
    .from("lab_analyzers")
    .select("id,name,clinic_id,protocol,active,allowed_ip")
    .eq("api_key_hash", hash)
    .maybeSingle();
  if (!data || !data.active) return null;
  if (!ipAllowed(ip ?? "", (data.allowed_ip as string | null) ?? null)) return null;
  await supabaseAdmin
    .from("lab_analyzers")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", data.id);
  return {
    id: data.id,
    name: data.name,
    clinic_id: data.clinic_id,
    protocol: data.protocol,
  };
}

// Hash of a signature payload: SHA-256 of its canonical JSON (every level).
export async function canonicalHash(payload: unknown): Promise<string> {
  return sha256Hex(canonicalJson(payload));
}

// 6-digit PIN
export function generatePin(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return n.toString().padStart(6, "0");
}

// Opaque URL-safe token (~22 chars)
export function generateAccessToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  return sha256Hex(`${salt}::${pin}`);
}

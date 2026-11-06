// Authorization for server functions that use the service key
// (docs/PLAN-PERFECTIONNEMENT.md, P2 / S6). The service key bypasses RLS:
// such a function must check the caller's role or ownership itself, since a
// server function is reachable over HTTP by any signed-in account.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

type AppRole = Database["public"]["Enums"]["app_role"];

export async function hasRole(userId: string, role: AppRole): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", role)
    .maybeSingle();
  return Boolean(data);
}

/** Throws err_forbidden unless the caller has one of the roles. */
export async function assertRole(userId: string, ...roles: AppRole[]): Promise<void> {
  for (const role of roles) if (await hasRole(userId, role)) return;
  throw new Error("err_forbidden");
}

export const assertPlatformAdmin = (userId: string) => assertRole(userId, "platform_admin");

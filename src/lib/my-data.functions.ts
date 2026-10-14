import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { CONSENT_PURPOSES, collectMyData } from "@/lib/my-data";

// "Mes données" (loi 18-07, step É4): consents, export and deletion status for
// the user; register of processing activities and deletion requests for admins.

export const getMyDataOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: consents }, { data: events }, { data: profile }] = await Promise.all([
      supabaseAdmin
        .from("user_consents")
        .select("purpose, granted, updated_at")
        .eq("user_id", context.userId),
      supabaseAdmin
        .from("consent_events")
        .select("purpose, granted, created_at")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(20),
      supabaseAdmin
        .from("profiles")
        .select("account_status, deletion_requested_at")
        .eq("id", context.userId)
        .maybeSingle(),
    ]);
    return {
      consents: consents ?? [],
      history: events ?? [],
      deletionRequestedAt:
        profile?.account_status === "pending_deletion" ? profile.deletion_requested_at : null,
    };
  });

export const setMyConsent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ purpose: z.enum(CONSENT_PURPOSES), granted: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const now = new Date().toISOString();
    const { error } = await supabaseAdmin
      .from("user_consents")
      .upsert(
        { user_id: context.userId, purpose: data.purpose, granted: data.granted, updated_at: now },
        { onConflict: "user_id,purpose" },
      );
    if (error) throw new Error(error.message);
    // Append-only proof of every change.
    await supabaseAdmin
      .from("consent_events")
      .insert({ user_id: context.userId, purpose: data.purpose, granted: data.granted });
    return { ok: true };
  });

/** Portability: everything the platform holds about the account, as a JSON document (string). */
export const exportMyData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const data = await collectMyData(supabaseAdmin, context.userId);
    await supabaseAdmin.from("audit_log").insert({
      user_id: context.userId,
      action: "personal_data_export",
      target_table: "profiles",
      target_id: context.userId,
    });
    return JSON.stringify(data, null, 2);
  });

// ---------- Admin ----------
async function assertAdmin(userId: string) {
  const { data, error } = await supabaseAdmin.rpc("has_role", {
    _user_id: userId,
    _role: "platform_admin",
  });
  if (error || !data) throw new Error("Accès réservé aux administrateurs");
}

export const listDeletionRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, deletion_requested_at")
      .eq("account_status", "pending_deletion")
      .order("deletion_requested_at", { ascending: true })
      .limit(200);
    return { requests: data ?? [] };
  });

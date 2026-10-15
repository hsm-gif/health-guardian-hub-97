// Calendar sync stubs (Google / Microsoft Outlook).
// Real OAuth handlers will activate once GOOGLE_CALENDAR_CLIENT_ID/SECRET
// and MS_GRAPH_CLIENT_ID/SECRET are provisioned via add_secret.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { encryptSecret } from "./server-crypto.server";

const PROVIDERS = ["google", "microsoft"] as const;

// Build OAuth authorize URL. If creds are missing, returns a stub URL with `?missing=1`.
export const startCalendarOAuth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ provider: z.enum(PROVIDERS), redirectTo: z.string().url() }).parse)
  .handler(async ({ data, context }) => {
    const state = `${context.userId}:${crypto.randomUUID()}`;
    if (data.provider === "google") {
      const clientId = process.env.GOOGLE_CALENDAR_CLIENT_ID;
      if (!clientId)
        return { url: `${data.redirectTo}?provider=google&missing=1`, configured: false };
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: `${new URL(data.redirectTo).origin}/api/public/calendar/google/callback`,
        response_type: "code",
        scope: "https://www.googleapis.com/auth/calendar.events openid email",
        access_type: "offline",
        prompt: "consent",
        state,
      });
      return {
        url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
        configured: true,
      };
    }
    const clientId = process.env.MS_GRAPH_CLIENT_ID;
    if (!clientId)
      return { url: `${data.redirectTo}?provider=microsoft&missing=1`, configured: false };
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: `${new URL(data.redirectTo).origin}/api/public/calendar/microsoft/callback`,
      response_type: "code",
      scope: "offline_access Calendars.ReadWrite User.Read",
      response_mode: "query",
      state,
    });
    return {
      url: `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`,
      configured: true,
    };
  });

// Persist tokens received from OAuth callback (called by /api/public/calendar/.../callback).
export const persistCalendarTokens = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      provider: z.enum(PROVIDERS),
      accountEmail: z.string().email().optional(),
      accessToken: z.string().min(10),
      refreshToken: z.string().optional(),
      expiresIn: z.number().int().positive().optional(),
      calendarId: z.string().optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const accessEnc = await encryptSecret(data.accessToken);
    const refreshEnc = data.refreshToken ? await encryptSecret(data.refreshToken) : null;
    const expiresAt = data.expiresIn
      ? new Date(Date.now() + data.expiresIn * 1000).toISOString()
      : null;
    const { error } = await supabaseAdmin.from("calendar_links").upsert(
      {
        user_id: context.userId,
        provider: data.provider,
        account_email: data.accountEmail ?? null,
        access_token_encrypted: accessEnc,
        refresh_token_encrypted: refreshEnc,
        expires_at: expiresAt,
        calendar_id: data.calendarId ?? "primary",
        active: true,
      },
      { onConflict: "user_id,provider" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listMyCalendarLinks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await supabaseAdmin
      .from("calendar_links")
      .select("id, provider, account_email, active, last_synced_at, expires_at, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const disconnectCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { error } = await supabaseAdmin
      .from("calendar_links")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Stubs for future push/pull sync (no-op until tokens are usable).
export const pushAppointmentToCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ appointmentId: z.string().uuid() }).parse)
  .handler(async () => {
    return {
      ok: true,
      stub: true,
      message: "Sync calendrier en attente d'activation OAuth.",
      message_key: "cal_msg_sync_pending",
    };
  });

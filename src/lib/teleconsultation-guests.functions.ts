import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AccessToken } from "livekit-server-sdk";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

function genGuestToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const createGuestInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      teleconsultationId: z.string().uuid(),
      guestName: z.string().min(1).max(120),
      guestRole: z.enum(["family", "translator", "second_opinion", "other"]).default("family"),
      ttlHours: z.number().int().min(1).max(48).default(2),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: tc } = await supabaseAdmin
      .from("teleconsultations")
      .select("id,doctor_id")
      .eq("id", data.teleconsultationId)
      .maybeSingle();
    if (!tc || tc.doctor_id !== userId) {
      throw new Error("Non autorisé");
    }
    const token = genGuestToken();
    const expiresAt = new Date(Date.now() + data.ttlHours * 60 * 60 * 1000).toISOString();
    const { data: inv, error } = await supabaseAdmin
      .from("teleconsultation_guest_invites")
      .insert({
        teleconsultation_id: tc.id,
        token,
        guest_name: data.guestName,
        guest_role: data.guestRole,
        created_by: userId,
        expires_at: expiresAt,
      })
      .select()
      .single();
    if (error || !inv) throw new Error(error?.message ?? "Création invitation impossible");
    return { invite: inv };
  });

export const listGuestInvites = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: tc } = await supabaseAdmin
      .from("teleconsultations")
      .select("doctor_id")
      .eq("id", data.teleconsultationId)
      .maybeSingle();
    if (!tc || tc.doctor_id !== userId) throw new Error("Non autorisé");
    const { data: invites } = await supabaseAdmin
      .from("teleconsultation_guest_invites")
      .select("*")
      .eq("teleconsultation_id", data.teleconsultationId)
      .order("created_at", { ascending: false });
    return { invites: invites ?? [] };
  });

export const revokeGuestInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ inviteId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: inv } = await supabaseAdmin
      .from("teleconsultation_guest_invites")
      .select("id,teleconsultation_id,teleconsultations!inner(doctor_id)")
      .eq("id", data.inviteId)
      .maybeSingle();
    const ownerId = (inv as { teleconsultations?: { doctor_id?: string } } | null)
      ?.teleconsultations?.doctor_id;
    if (!inv || ownerId !== userId) throw new Error("Non autorisé");
    await supabaseAdmin
      .from("teleconsultation_guest_invites")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.inviteId);
    return { ok: true };
  });

// PUBLIC — no auth: validate guest token and mint a LiveKit access token
export const joinAsGuest = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      token: z.string().min(10).max(128),
      displayName: z.string().min(1).max(120).optional(),
    }).parse,
  )
  .handler(async ({ data }) => {
    const { data: inv } = await supabaseAdmin
      .from("teleconsultation_guest_invites")
      .select("id,token,guest_name,guest_role,expires_at,revoked_at,used_at,teleconsultation_id")
      .eq("token", data.token)
      .maybeSingle();
    if (!inv) throw new Error("Lien invité invalide");
    if (inv.revoked_at) throw new Error("Lien révoqué");
    if (new Date(inv.expires_at).getTime() < Date.now()) {
      throw new Error("Lien expiré");
    }
    const { data: tc } = await supabaseAdmin
      .from("teleconsultations")
      .select("id,room_name,title,status,scheduled_at,patient_name")
      .eq("id", inv.teleconsultation_id)
      .maybeSingle();
    if (!tc) throw new Error("Téléconsultation introuvable");
    if (tc.status === "ended" || tc.status === "cancelled") {
      throw new Error("Séance terminée");
    }

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const wsUrl = process.env.LIVEKIT_URL;
    if (!apiKey || !apiSecret || !wsUrl) throw new Error("LiveKit non configuré");

    const displayName = (data.displayName ?? inv.guest_name).slice(0, 120);
    const identity = `guest-${inv.id}`;
    const at = new AccessToken(apiKey, apiSecret, {
      identity,
      name: `${displayName} (invité)`,
      ttl: 60 * 60,
    });
    at.addGrant({
      room: tc.room_name,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });
    const token = await at.toJwt();

    if (!inv.used_at) {
      await supabaseAdmin
        .from("teleconsultation_guest_invites")
        .update({ used_at: new Date().toISOString() })
        .eq("id", inv.id);
    }

    return {
      token,
      wsUrl,
      roomName: tc.room_name,
      displayName,
      guestRole: inv.guest_role,
      teleconsultation: {
        id: tc.id,
        title: tc.title,
        scheduledAt: tc.scheduled_at,
        patientName: tc.patient_name,
      },
    };
  });

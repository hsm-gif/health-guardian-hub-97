import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AccessToken } from "livekit-server-sdk";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendNotification } from "@/lib/notify.server";

function genShareToken() {
  // short URL-safe token (~10 chars)
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes)
    .map((b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 10);
}

// Create a teleconsultation (instant or scheduled, with optional patient email)
export const createTeleconsultation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      patientName: z.string().min(1).max(255),
      patientEmail: z.string().email().optional().nullable(),
      title: z.string().max(255).optional().nullable(),
      scheduledAt: z.string().datetime().optional().nullable(),
      durationMinutes: z.number().int().min(5).max(480).optional(),
      waitingRoom: z.boolean().optional(),
      appointmentId: z.string().uuid().optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    let patientId: string | null = null;
    if (data.patientEmail) {
      const { data: uid, error: rpcErr } = await supabaseAdmin.rpc("find_user_id_by_email", {
        _email: data.patientEmail,
      });
      if (rpcErr) throw new Error(rpcErr.message);
      if (!uid) {
        throw new Error(
          "Le patient doit être inscrit sur la plateforme pour pouvoir rejoindre la téléconsultation.",
        );
      }
      patientId = uid as string;
    }

    const roomName = `tc-${crypto.randomUUID()}`;
    const shareToken = genShareToken();
    const isScheduled = !!data.scheduledAt;

    const { data: row, error } = await supabase
      .from("teleconsultations")
      .insert({
        doctor_id: userId,
        appointment_id: data.appointmentId ?? null,
        patient_id: patientId,
        patient_name: data.patientName,
        patient_email: data.patientEmail ?? null,
        title: data.title ?? null,
        scheduled_at: data.scheduledAt ?? null,
        duration_minutes: data.durationMinutes ?? 30,
        waiting_room_enabled: data.waitingRoom ?? true,
        share_token: shareToken,
        room_name: roomName,
        status: isScheduled ? "scheduled" : "pending",
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    // Notify patient if registered
    if (patientId) {
      await sendNotification({
        userId: patientId,
        kind: "teleconsultation",
        titleKey: "notif_tc_new_title",
        bodyKey: isScheduled ? "notif_tc_new_scheduled_body" : "notif_tc_new_now_body",
        params: {
          subject: data.title ?? { $t: "notif_subject_tc" },
          date: isScheduled ? new Date(data.scheduledAt!).toISOString() : "",
        },
        link: `/teleconsultation/${row.id}`,
      });
    }

    return { teleconsultation: row };
  });

// Reschedule
export const rescheduleTeleconsultation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      teleconsultationId: z.string().uuid(),
      scheduledAt: z.string().datetime(),
      durationMinutes: z.number().int().min(5).max(480).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: row, error } = await supabase
      .from("teleconsultations")
      .update({
        scheduled_at: data.scheduledAt,
        duration_minutes: data.durationMinutes ?? undefined,
        status: "scheduled",
        reminder_sent_24h: false,
        reminder_sent_15m: false,
      })
      .eq("id", data.teleconsultationId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (row.patient_id) {
      await sendNotification({
        userId: row.patient_id,
        kind: "teleconsultation",
        titleKey: "notif_tc_rescheduled_title",
        bodyKey: "notif_tc_new_slot_body",
        params: { date: new Date(data.scheduledAt).toISOString() },
        link: `/teleconsultation/${row.id}`,
      });
    }
    return { teleconsultation: row };
  });

// Cancel
export const cancelTeleconsultation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: row, error } = await supabase
      .from("teleconsultations")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("id", data.teleconsultationId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    if (row.patient_id) {
      await sendNotification({
        userId: row.patient_id,
        kind: "teleconsultation",
        titleKey: "notif_tc_cancelled_title",
        // The session title, typed by the doctor, when there is one.
        ...(row.title ? { body: row.title } : { bodyKey: "notif_tc_cancelled_body" }),
        link: `/teleconsultations`,
      });
    }
    return { ok: true };
  });

// Public lookup by share token (returns minimal info)
export const getTeleconsultationByToken = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: z.string().min(4).max(64) }).parse)
  .handler(async ({ data }) => {
    const { data: tc, error } = await supabaseAdmin
      .from("teleconsultations")
      .select("id,title,scheduled_at,status,waiting_room_enabled,patient_id,doctor_id")
      .eq("share_token", data.token)
      .single();
    if (error || !tc) throw new Error("Lien invalide");
    return { teleconsultation: tc };
  });

// Patient requests to join (creates participant row)
export const requestJoinTeleconsultation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: tc, error: tcErr } = await supabaseAdmin
      .from("teleconsultations")
      .select("id,doctor_id,patient_id,waiting_room_enabled,title")
      .eq("id", data.teleconsultationId)
      .single();
    if (tcErr || !tc) throw new Error("Téléconsultation introuvable");

    const isDoctor = tc.doctor_id === userId;
    const isAssignedPatient = tc.patient_id === userId;
    const admitted = isDoctor || (!tc.waiting_room_enabled && isAssignedPatient);

    const { error } = await supabaseAdmin.from("teleconsultation_participants").upsert(
      {
        teleconsultation_id: tc.id,
        user_id: userId,
        role: isDoctor ? "doctor" : isAssignedPatient ? "patient" : "guest",
        admitted,
        admitted_at: admitted ? new Date().toISOString() : null,
      },
      { onConflict: "teleconsultation_id,user_id" },
    );
    if (error) throw new Error(error.message);

    // Notify doctor of pending request
    if (!isDoctor && !admitted) {
      await sendNotification({
        userId: tc.doctor_id,
        kind: "teleconsultation",
        titleKey: "notif_tc_join_request_title",
        bodyKey: "notif_tc_join_request_body",
        link: `/teleconsultation/${tc.id}`,
      });
    }

    return { admitted };
  });

// Doctor lists pending participants
export const listParticipants = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("teleconsultation_participants")
      .select("*")
      .eq("teleconsultation_id", data.teleconsultationId)
      .order("requested_at", { ascending: true });
    if (error) throw new Error(error.message);
    return { items: rows ?? [] };
  });

// Doctor admits a participant
export const admitParticipant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      teleconsultationId: z.string().uuid(),
      userId: z.string().uuid(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("teleconsultation_participants")
      .update({ admitted: true, admitted_at: new Date().toISOString() })
      .eq("teleconsultation_id", data.teleconsultationId)
      .eq("user_id", data.userId);
    if (error) throw new Error(error.message);
    await sendNotification({
      userId: data.userId,
      kind: "teleconsultation",
      titleKey: "notif_tc_admitted_title",
      bodyKey: "notif_tc_admitted_body",
      link: `/teleconsultation/${data.teleconsultationId}`,
    });
    return { ok: true };
  });

// Get a LiveKit access token for a teleconsultation
export const getTeleconsultationToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { userId } = context;

    const { data: tc, error } = await supabaseAdmin
      .from("teleconsultations")
      .select("*")
      .eq("id", data.teleconsultationId)
      .single();
    if (error || !tc) throw new Error("Téléconsultation introuvable");
    if (tc.status === "cancelled") throw new Error("Téléconsultation annulée");

    const isDoctor = tc.doctor_id === userId;

    if (!isDoctor) {
      // Check participant admitted
      const { data: part } = await supabaseAdmin
        .from("teleconsultation_participants")
        .select("admitted")
        .eq("teleconsultation_id", tc.id)
        .eq("user_id", userId)
        .maybeSingle();
      if (!part) throw new Error("Veuillez d'abord demander à rejoindre");
      if (tc.waiting_room_enabled && !part.admitted) {
        throw new Error("En attente d'admission par le médecin");
      }
    }

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const wsUrl = process.env.LIVEKIT_URL;
    if (!apiKey || !apiSecret || !wsUrl) {
      throw new Error("LiveKit non configuré");
    }

    const at = new AccessToken(apiKey, apiSecret, {
      identity: userId,
      name: isDoctor ? "Médecin" : (tc.patient_name ?? "Patient"),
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

    if (isDoctor && (tc.status === "pending" || tc.status === "scheduled")) {
      await supabaseAdmin
        .from("teleconsultations")
        .update({ status: "live", started_at: new Date().toISOString() })
        .eq("id", tc.id);
    }

    return {
      token,
      wsUrl,
      roomName: tc.room_name,
      role: isDoctor ? "doctor" : "patient",
      waitingRoom: tc.waiting_room_enabled,
    };
  });

// End a teleconsultation
export const endTeleconsultation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      teleconsultationId: z.string().uuid(),
      notes: z.string().max(5000).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("teleconsultations")
      .update({
        status: "ended",
        ended_at: new Date().toISOString(),
        notes: data.notes ?? null,
      })
      .eq("id", data.teleconsultationId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// List teleconsultations for the current user (as doctor or patient)
export const listMyTeleconsultations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("teleconsultations")
      .select("*")
      .or(`doctor_id.eq.${userId},patient_id.eq.${userId}`)
      .order("scheduled_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return { items: data ?? [] };
  });

// ===== Snapshots =====
const SNAPSHOT_BUCKET = "teleconsultation-snapshots";

export const saveSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      teleconsultationId: z.string().uuid(),
      dataUrl: z.string().max(8_000_000), // ~6MB jpeg b64
      caption: z.string().max(500).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: tc, error: tcErr } = await supabaseAdmin
      .from("teleconsultations")
      .select("id,doctor_id,patient_id")
      .eq("id", data.teleconsultationId)
      .single();
    if (tcErr || !tc) throw new Error("Téléconsultation introuvable");
    if (tc.doctor_id !== userId) throw new Error("Seul le médecin peut capturer");

    const match = data.dataUrl.match(/^data:image\/(\w+);base64,(.+)$/);
    if (!match) throw new Error("Format image invalide");
    const ext = match[1] === "jpeg" ? "jpg" : match[1];
    const bytes = Buffer.from(match[2], "base64");
    const path = `${tc.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;

    const { error: upErr } = await supabaseAdmin.storage.from(SNAPSHOT_BUCKET).upload(path, bytes, {
      contentType: `image/${match[1]}`,
      upsert: false,
    });
    if (upErr) throw new Error(upErr.message);

    const { data: row, error: insErr } = await supabaseAdmin
      .from("teleconsultation_snapshots")
      .insert({
        teleconsultation_id: tc.id,
        taken_by: userId,
        patient_id: tc.patient_id,
        storage_path: path,
        caption: data.caption ?? null,
      })
      .select()
      .single();
    if (insErr) {
      await supabaseAdmin.storage.from(SNAPSHOT_BUCKET).remove([path]);
      throw new Error(insErr.message);
    }
    return { snapshot: row };
  });

export const listSnapshots = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("teleconsultation_snapshots")
      .select("*")
      .eq("teleconsultation_id", data.teleconsultationId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const items = await Promise.all(
      (rows ?? []).map(async (r) => {
        const { data: signed } = await supabaseAdmin.storage
          .from(SNAPSHOT_BUCKET)
          .createSignedUrl(r.storage_path, 3600);
        return { ...r, url: signed?.signedUrl ?? null };
      }),
    );
    return { items };
  });

export const deleteSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ snapshotId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("teleconsultation_snapshots")
      .select("id,storage_path,teleconsultation_id")
      .eq("id", data.snapshotId)
      .single();
    if (error || !row) throw new Error("Introuvable");

    // verify doctor
    const { data: tc } = await supabaseAdmin
      .from("teleconsultations")
      .select("doctor_id")
      .eq("id", row.teleconsultation_id)
      .single();
    if (!tc || tc.doctor_id !== userId) throw new Error("Non autorisé");

    await supabaseAdmin.storage.from(SNAPSHOT_BUCKET).remove([row.storage_path]);
    await supabaseAdmin.from("teleconsultation_snapshots").delete().eq("id", data.snapshotId);
    return { ok: true };
  });

// ===== Live notes (doctor) =====
export const saveTeleconsultationNotes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      teleconsultationId: z.string().uuid(),
      notes: z.string().max(20000),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: tc, error: tcErr } = await supabaseAdmin
      .from("teleconsultations")
      .select("doctor_id")
      .eq("id", data.teleconsultationId)
      .single();
    if (tcErr || !tc) throw new Error("Téléconsultation introuvable");
    if (tc.doctor_id !== userId) throw new Error("Seul le médecin peut éditer les notes");
    const { error } = await supabaseAdmin
      .from("teleconsultations")
      .update({ notes_live: data.notes })
      .eq("id", data.teleconsultationId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getTeleconsultationDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: tc, error } = await supabase
      .from("teleconsultations")
      .select("*")
      .eq("id", data.teleconsultationId)
      .single();
    if (error || !tc) throw new Error("Introuvable");
    return { teleconsultation: tc };
  });

// ===== Consent (patient) =====
export const acceptTeleconsultationConsent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: tc, error: tcErr } = await supabaseAdmin
      .from("teleconsultations")
      .select("id,patient_id,consent_given_at")
      .eq("id", data.teleconsultationId)
      .single();
    if (tcErr || !tc) throw new Error("Téléconsultation introuvable");
    if (tc.patient_id && tc.patient_id !== userId) {
      // Only the assigned patient records consent; doctor / guest skip
      return { ok: true, skipped: true };
    }
    if (!tc.consent_given_at) {
      await supabaseAdmin
        .from("teleconsultations")
        .update({ consent_given_at: new Date().toISOString() })
        .eq("id", tc.id);
    }
    return { ok: true };
  });

// ============ Guest invites (Lot 4) ============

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

// ============ Payments (Lot 5) ============

export const setTeleconsultationPrice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      teleconsultationId: z.string().uuid(),
      price: z.number().min(0).max(1_000_000),
      currency: z.string().length(3).default("DZD"),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("teleconsultations")
      .update({ price: data.price, currency: data.currency })
      .eq("id", data.teleconsultationId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const requestTeleconsultationPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      teleconsultationId: z.string().uuid(),
      providerCode: z.enum(["chargily", "satim_cib", "edahabia", "stripe"]),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: tc, error: tcErr } = await supabaseAdmin
      .from("teleconsultations")
      .select("id, doctor_id, patient_id, patient_name, price, currency")
      .eq("id", data.teleconsultationId)
      .single();
    if (tcErr || !tc) throw new Error("Téléconsultation introuvable");
    if (tc.doctor_id !== userId) throw new Error("Non autorisé");
    if (!tc.price || tc.price <= 0) throw new Error("Définissez d'abord un tarif");

    const amountCents = Math.round(Number(tc.price) * 100);
    const currency = tc.currency ?? "DZD";

    const { data: txn, error: txErr } = await supabaseAdmin
      .from("payment_transactions")
      .insert({
        user_id: tc.patient_id ?? tc.doctor_id,
        provider_code: data.providerCode,
        amount_cents: amountCents,
        currency,
        status: "pending",
        payment_method: data.providerCode,
        teleconsultation_id: tc.id,
      })
      .select("id")
      .single();
    if (txErr) throw new Error(txErr.message);

    await supabaseAdmin
      .from("teleconsultations")
      .update({ payment_status: "pending" })
      .eq("id", tc.id);

    if (tc.patient_id) {
      await sendNotification({
        userId: tc.patient_id,
        kind: "teleconsultation",
        titleKey: "notif_tc_payment_requested_title",
        bodyKey: "notif_tc_payment_requested_body",
        params: { amount: String(tc.price), currency, provider: data.providerCode },
        link: `/teleconsultation/${tc.id}`,
      });
    }

    return { ok: true, transactionId: txn.id };
  });

export const markTeleconsultationPaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: tc, error: tcErr } = await supabaseAdmin
      .from("teleconsultations")
      .select("id, doctor_id, patient_id, price, currency")
      .eq("id", data.teleconsultationId)
      .single();
    if (tcErr || !tc) throw new Error("Introuvable");
    if (tc.doctor_id !== userId) throw new Error("Non autorisé");

    await supabaseAdmin
      .from("teleconsultations")
      .update({ payment_status: "paid" })
      .eq("id", tc.id);

    await supabaseAdmin
      .from("payment_transactions")
      .update({ status: "captured" })
      .eq("teleconsultation_id", tc.id)
      .eq("status", "pending");

    if (tc.patient_id) {
      await sendNotification({
        userId: tc.patient_id,
        kind: "teleconsultation",
        titleKey: "notif_tc_paid_title",
        bodyKey: "notif_tc_paid_body",
        link: `/teleconsultation/${tc.id}`,
      });
    }
    return { ok: true };
  });

export const listTeleconsultationPayments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("payment_transactions")
      .select("id, provider_code, amount_cents, currency, status, created_at")
      .eq("teleconsultation_id", data.teleconsultationId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { transactions: rows ?? [] };
  });

// ============ Appointment → TC (Lot 5) ============

export const startTeleconsultationFromAppointment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ appointmentId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Reuse existing TC if any
    const { data: existing } = await supabase
      .from("teleconsultations")
      .select("id")
      .eq("appointment_id", data.appointmentId)
      .eq("doctor_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing) return { teleconsultationId: existing.id, reused: true };

    const { data: appt, error: apptErr } = await supabase
      .from("appointments")
      .select("id, patient_id, patient_name, patient_email, requested_at, reason, doctor_id")
      .eq("id", data.appointmentId)
      .single();
    if (apptErr || !appt) throw new Error("Rendez-vous introuvable");
    if (appt.doctor_id !== userId) throw new Error("Non autorisé");

    let patientId = appt.patient_id;
    if (!patientId && appt.patient_email) {
      const { data: uid } = await supabaseAdmin.rpc("find_user_id_by_email", {
        _email: appt.patient_email,
      });
      if (uid) patientId = uid as string;
    }

    const roomName = `tc-${crypto.randomUUID()}`;
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const shareToken = Array.from(bytes)
      .map((b) => b.toString(36).padStart(2, "0"))
      .join("")
      .slice(0, 10);

    const { data: tc, error } = await supabase
      .from("teleconsultations")
      .insert({
        doctor_id: userId,
        appointment_id: appt.id,
        patient_id: patientId,
        patient_name: appt.patient_name,
        patient_email: appt.patient_email ?? null,
        title: appt.reason ?? "Téléconsultation",
        scheduled_at: appt.requested_at,
        duration_minutes: 30,
        waiting_room_enabled: true,
        share_token: shareToken,
        room_name: roomName,
        status: "scheduled",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    if (patientId) {
      await sendNotification({
        userId: patientId,
        kind: "teleconsultation",
        titleKey: "notif_tc_scheduled_title",
        bodyKey: "notif_tc_scheduled_body",
        params: {
          subject: appt.reason ?? { $t: "notif_subject_appointment" },
          date: new Date(appt.requested_at).toISOString(),
        },
        link: `/teleconsultation/${tc.id}`,
      });
    }

    return { teleconsultationId: tc.id, reused: false };
  });

// ============ Lot 6 — Patient reschedule requests ============

export const requestRescheduleByPatient = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      teleconsultationId: z.string().uuid(),
      proposedAt: z.string().datetime(),
      note: z.string().max(500).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { userId, supabase } = context;
    const { data: tc } = await supabaseAdmin
      .from("teleconsultations")
      .select("id, doctor_id, patient_id, title")
      .eq("id", data.teleconsultationId)
      .maybeSingle();
    if (!tc) throw new Error("Téléconsultation introuvable");
    if (tc.patient_id !== userId) throw new Error("Réservé au patient");

    const { data: row, error } = await supabase
      .from("teleconsultation_reschedule_requests")
      .insert({
        teleconsultation_id: tc.id,
        patient_id: userId,
        proposed_at: data.proposedAt,
        note: data.note ?? null,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    await sendNotification({
      userId: tc.doctor_id,
      kind: "teleconsultation",
      titleKey: "notif_tc_reschedule_request_title",
      bodyKey: "notif_tc_reschedule_request_body",
      params: { date: new Date(data.proposedAt).toISOString() },
      link: `/teleconsultation/${tc.id}`,
    });
    return { request: row };
  });

export const listRescheduleRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("teleconsultation_reschedule_requests")
      .select("*")
      .eq("teleconsultation_id", data.teleconsultationId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { items: rows ?? [] };
  });

export const respondToRescheduleRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      requestId: z.string().uuid(),
      accept: z.boolean(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { data: req } = await supabaseAdmin
      .from("teleconsultation_reschedule_requests")
      .select("id, teleconsultation_id, patient_id, proposed_at, status")
      .eq("id", data.requestId)
      .maybeSingle();
    if (!req) throw new Error("Demande introuvable");
    if (req.status !== "pending") throw new Error("Déjà traitée");

    const { data: tc } = await supabaseAdmin
      .from("teleconsultations")
      .select("id, doctor_id")
      .eq("id", req.teleconsultation_id)
      .maybeSingle();
    if (!tc || tc.doctor_id !== userId) throw new Error("Non autorisé");

    const newStatus = data.accept ? "accepted" : "rejected";
    await supabaseAdmin
      .from("teleconsultation_reschedule_requests")
      .update({
        status: newStatus,
        responded_at: new Date().toISOString(),
        responded_by: userId,
      })
      .eq("id", req.id);

    if (data.accept) {
      await supabaseAdmin
        .from("teleconsultations")
        .update({
          scheduled_at: req.proposed_at,
          status: "scheduled",
          reminder_sent_24h: false,
          reminder_sent_15m: false,
        })
        .eq("id", tc.id);
    }

    await sendNotification({
      userId: req.patient_id,
      kind: "teleconsultation",
      titleKey: data.accept
        ? "notif_tc_reschedule_accepted_title"
        : "notif_tc_reschedule_refused_title",
      bodyKey: data.accept ? "notif_tc_new_slot_body" : "notif_tc_reschedule_refused_body",
      params: { date: new Date(req.proposed_at).toISOString() },
      link: `/teleconsultation/${tc.id}`,
    });
    return { ok: true };
  });

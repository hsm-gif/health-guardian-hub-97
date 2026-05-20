import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AccessToken } from "livekit-server-sdk";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Create a teleconsultation (doctor side)
export const createTeleconsultation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      appointmentId: z.string().uuid().optional(),
      patientId: z.string().uuid().optional(),
      patientName: z.string().min(1).max(255),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const roomName = `tc-${crypto.randomUUID()}`;
    const { data: row, error } = await supabase
      .from("teleconsultations")
      .insert({
        doctor_id: userId,
        appointment_id: data.appointmentId ?? null,
        patient_id: data.patientId ?? null,
        patient_name: data.patientName,
        room_name: roomName,
        status: "pending",
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { teleconsultation: row };
  });

// Get a LiveKit access token for a teleconsultation
export const getTeleconsultationToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ teleconsultationId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { userId } = context;

    // Use admin client to fetch (RLS checked manually below)
    const { data: tc, error } = await supabaseAdmin
      .from("teleconsultations")
      .select("*")
      .eq("id", data.teleconsultationId)
      .single();
    if (error || !tc) throw new Error("Téléconsultation introuvable");

    const isDoctor = tc.doctor_id === userId;
    const isPatient = tc.patient_id === userId;
    if (!isDoctor && !isPatient) throw new Error("Accès refusé");

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const wsUrl = process.env.LIVEKIT_URL;
    if (!apiKey || !apiSecret || !wsUrl) {
      throw new Error("LiveKit non configuré");
    }

    const at = new AccessToken(apiKey, apiSecret, {
      identity: userId,
      name: isDoctor ? "Médecin" : tc.patient_name ?? "Patient",
      ttl: 60 * 60, // 1h
    });
    at.addGrant({
      room: tc.room_name,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });
    const token = await at.toJwt();

    // Mark as live when doctor joins
    if (isDoctor && tc.status === "pending") {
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
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return { items: data ?? [] };
  });

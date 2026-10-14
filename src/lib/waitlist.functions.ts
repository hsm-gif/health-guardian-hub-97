import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// Patient: join waitlist
export const joinWaitlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      doctorId: z.string().uuid(),
      patientName: z.string().min(1).max(255),
      patientPhone: z.string().min(4).max(40),
      patientEmail: z.string().email().optional().nullable(),
      reason: z.string().max(2000).optional().nullable(),
      diseaseId: z.string().uuid().optional().nullable(),
      preferredDays: z.array(z.string()).max(7).optional(),
      earliestDate: z.string().optional().nullable(),
      latestDate: z.string().optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("waitlist_entries")
      .insert({
        doctor_id: data.doctorId,
        patient_id: userId,
        patient_name: data.patientName,
        patient_phone: data.patientPhone,
        patient_email: data.patientEmail ?? null,
        reason: data.reason ?? null,
        disease_id: data.diseaseId ?? null,
        preferred_slots: { days: data.preferredDays ?? [] },
        earliest_date: data.earliestDate ?? null,
        latest_date: data.latestDate ?? null,
        status: "waiting",
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { entry: row };
  });

// Patient: list my waitlist entries
export const listMyWaitlist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("waitlist_entries")
      .select("*")
      .eq("patient_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return { entries: data ?? [] };
  });

// Patient: leave waitlist
export const leaveWaitlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ entryId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("waitlist_entries")
      .update({ status: "cancelled" })
      .eq("id", data.entryId)
      .eq("patient_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Doctor: list waitlist for their patients
export const listDoctorWaitlist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("waitlist_entries")
      .select("*")
      .eq("doctor_id", userId)
      .in("status", ["waiting", "notified"])
      .order("priority_score", { ascending: false });
    if (error) throw new Error(error.message);
    return { entries: data ?? [] };
  });

// Public: what the offer link shows before accepting (no patient data).
export const getWaitlistOffer = createServerFn({ method: "GET" })
  .inputValidator(z.object({ token: z.string().min(8).max(128) }).parse)
  .handler(async ({ data }) => {
    const { data: offer } = await supabaseAdmin
      .from("waitlist_offers")
      .select("slot_at, status, expires_at, doctor_id")
      .eq("token", data.token)
      .maybeSingle();
    if (!offer) return { offer: null };
    const { data: doctor } = await supabaseAdmin
      .from("profiles")
      .select("full_name, specialty, clinic_name, clinic_address")
      .eq("id", offer.doctor_id)
      .maybeSingle();
    const expired = offer.status === "sent" && Date.parse(offer.expires_at) < Date.now();
    return {
      offer: {
        slotAt: offer.slot_at,
        status: expired ? "expired" : offer.status,
        expiresAt: offer.expires_at,
        doctor,
      },
    };
  });

// Patient: accept an offer via magic-link token
export const acceptWaitlistOffer = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: z.string().min(8).max(128) }).parse)
  .handler(async ({ data }) => {
    // Use admin client because the magic link must work even if patient is logged out
    const { data: offer, error: offerErr } = await supabaseAdmin
      .from("waitlist_offers")
      .select("*, waitlist_entries(*)")
      .eq("token", data.token)
      .maybeSingle();
    if (offerErr) throw new Error(offerErr.message);
    if (!offer) throw new Error("offer_not_found");
    if (offer.status !== "sent") throw new Error("offer_" + offer.status);
    if (new Date(offer.expires_at).getTime() < Date.now()) throw new Error("offer_expired");

    const entry = offer.waitlist_entries as {
      doctor_id: string;
      patient_id: string | null;
      patient_name: string;
      patient_phone: string;
      patient_email: string | null;
      reason: string | null;
    };

    // Claim the offer first: it releases the slot it holds in booked_slots
    // (doctor_slots migration), and a second click on the link stops here.
    const { data: claimed } = await supabaseAdmin
      .from("waitlist_offers")
      .update({ status: "accepted" })
      .eq("id", offer.id)
      .eq("status", "sent")
      .select("id");
    if (!claimed?.length) throw new Error("offer_accepted");

    // The same freed slot is offered to up to 3 patients: the first to accept
    // takes it, the others go back to the waitlist.
    const { data: siblings } = await supabaseAdmin
      .from("waitlist_offers")
      .update({ status: "cancelled" })
      .eq("doctor_id", offer.doctor_id)
      .eq("slot_at", offer.slot_at)
      .eq("status", "sent")
      .neq("id", offer.id)
      .select("waitlist_entry_id");
    const siblingEntries = (siblings ?? []).map((s) => s.waitlist_entry_id);
    if (siblingEntries.length) {
      await supabaseAdmin
        .from("waitlist_entries")
        .update({ status: "waiting", expires_at: null })
        .in("id", siblingEntries)
        .eq("status", "notified");
    }

    // Create the appointment
    const { data: appt, error: apptErr } = await supabaseAdmin
      .from("appointments")
      .insert({
        doctor_id: entry.doctor_id,
        patient_id: entry.patient_id,
        patient_name: entry.patient_name,
        patient_phone: entry.patient_phone,
        patient_email: entry.patient_email,
        reason: entry.reason,
        requested_at: offer.slot_at,
        status: "confirmed",
        service_type: "clinic_visit",
      })
      .select()
      .single();
    if (apptErr) {
      // Slot taken meanwhile (e.g. booked by the doctor): this patient stays on the waitlist.
      await supabaseAdmin
        .from("waitlist_offers")
        .update({ status: "cancelled" })
        .eq("id", offer.id);
      await supabaseAdmin
        .from("waitlist_entries")
        .update({ status: "waiting", expires_at: null })
        .eq("id", offer.waitlist_entry_id);
      throw new Error(
        apptErr.message.includes("SLOT_TAKEN") ? "offer_slot_taken" : apptErr.message,
      );
    }

    // Link the appointment, mark the entry booked, expire sibling offers
    await supabaseAdmin
      .from("waitlist_offers")
      .update({ accepted_appointment_id: appt.id })
      .eq("id", offer.id);
    await supabaseAdmin
      .from("waitlist_entries")
      .update({ status: "booked" })
      .eq("id", offer.waitlist_entry_id);
    await supabaseAdmin
      .from("waitlist_offers")
      .update({ status: "expired" })
      .eq("waitlist_entry_id", offer.waitlist_entry_id)
      .neq("id", offer.id)
      .eq("status", "sent");

    return { appointmentId: appt.id };
  });

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listResources = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ clinicId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("clinic_resources")
      .select("*")
      .eq("clinic_id", data.clinicId)
      .order("kind")
      .order("name");
    if (error) throw new Error(error.message);
    return { resources: rows ?? [] };
  });

export const upsertResource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid().optional(),
      clinicId: z.string().uuid(),
      kind: z.enum(["room", "equipment"]),
      name: z.string().min(1).max(120),
      code: z.string().max(40).optional().nullable(),
      capacity: z.number().int().min(1).max(999).default(1),
      color: z.string().max(20).optional().nullable(),
      active: z.boolean().default(true),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const payload = {
      clinic_id: data.clinicId,
      kind: data.kind,
      name: data.name,
      code: data.code ?? null,
      capacity: data.capacity,
      color: data.color ?? null,
      active: data.active,
    };
    if (data.id) {
      const { data: row, error } = await supabase
        .from("clinic_resources")
        .update(payload)
        .eq("id", data.id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return { resource: row };
    }
    const { data: row, error } = await supabase
      .from("clinic_resources")
      .insert(payload)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { resource: row };
  });

export const archiveResource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("clinic_resources")
      .update({ active: false })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      clinicId: z.string().uuid(),
      from: z.string(),
      to: z.string(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("resource_bookings")
      .select("*")
      .eq("clinic_id", data.clinicId)
      .gte("starts_at", data.from)
      .lte("ends_at", data.to)
      .order("starts_at");
    if (error) throw new Error(error.message);
    return { bookings: rows ?? [] };
  });

export const createBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      clinicId: z.string().uuid(),
      resourceId: z.string().uuid(),
      appointmentId: z.string().uuid().optional().nullable(),
      doctorId: z.string().uuid().optional().nullable(),
      startsAt: z.string(),
      endsAt: z.string(),
      purpose: z.string().max(255).optional().nullable(),
      notes: z.string().max(2000).optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("resource_bookings")
      .insert({
        clinic_id: data.clinicId,
        resource_id: data.resourceId,
        appointment_id: data.appointmentId ?? null,
        doctor_id: data.doctorId ?? null,
        starts_at: data.startsAt,
        ends_at: data.endsAt,
        purpose: data.purpose ?? null,
        notes: data.notes ?? null,
        created_by: userId,
      })
      .select()
      .single();
    if (error) {
      if (error.message.includes("resource_bookings_no_overlap")) {
        throw new Error("Conflit: cette ressource est déjà réservée sur ce créneau.");
      }
      throw new Error(error.message);
    }
    return { booking: row };
  });

export const deleteBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("resource_bookings").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { computeFreeSlots, DEFAULT_AVAILABILITY, type Availability, type Busy } from "@/lib/slots";
import { SPOKEN_LANGUAGES, speaksLanguage } from "@/lib/directory";

// Public slot and directory queries (É5 / 3.1–3.2). No login needed: they only
// expose a doctor's public profile and free times, never appointment details.

const HORIZON_DAYS = 14;

/** Free text placed inside a PostgREST filter: letters, digits, spaces, - and ' only. */
const filterText = (v: string) => v.replace(/[^\p{L}\p{N} '-]/gu, " ").trim();

async function availabilityByDoctor(ids: string[]) {
  const { data } = await supabaseAdmin
    .from("doctor_availability")
    .select("doctor_id, weekday, start_time, end_time, slot_minutes")
    .in("doctor_id", ids)
    .eq("active", true);
  const map = new Map<string, Availability[]>();
  for (const a of data ?? []) {
    const list = map.get(a.doctor_id) ?? [];
    list.push(a);
    map.set(a.doctor_id, list);
  }
  return map;
}

async function busyByDoctor(ids: string[], from: Date, until: Date) {
  const [{ data: booked }, { data: off }] = await Promise.all([
    supabaseAdmin
      .from("booked_slots")
      .select("doctor_id, starts_at, ends_at")
      .in("doctor_id", ids)
      .lt("starts_at", until.toISOString())
      .gt("ends_at", from.toISOString()),
    supabaseAdmin
      .from("doctor_time_off")
      .select("doctor_id, starts_at, ends_at")
      .in("doctor_id", ids)
      .lt("starts_at", until.toISOString())
      .gt("ends_at", from.toISOString()),
  ]);
  const map = new Map<string, Busy[]>();
  for (const b of [...(booked ?? []), ...(off ?? [])]) {
    const list = map.get(b.doctor_id) ?? [];
    list.push(b);
    map.set(b.doctor_id, list);
  }
  return map;
}

export const getDoctorSlots = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) =>
    z
      .object({
        doctorId: z.string().uuid(),
        durationMinutes: z.number().int().min(5).max(240).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const now = new Date();
    const until = new Date(now.getTime() + (HORIZON_DAYS + 1) * 86_400_000);
    const [avail, busy, { data: reasons }] = await Promise.all([
      availabilityByDoctor([data.doctorId]),
      busyByDoctor([data.doctorId], now, until),
      supabaseAdmin
        .from("consultation_reasons")
        .select("id, label, label_ar, duration_minutes")
        .eq("doctor_id", data.doctorId)
        .eq("active", true)
        .order("sort_order"),
    ]);
    const own = avail.get(data.doctorId);
    return {
      configured: !!own?.length,
      slots: computeFreeSlots({
        availability: own?.length ? own : DEFAULT_AVAILABILITY,
        busy: busy.get(data.doctorId) ?? [],
        from: now,
        days: HORIZON_DAYS,
        now,
        durationMinutes: data.durationMinutes,
      }),
      reasons: reasons ?? [],
    };
  });

export const searchDoctors = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) =>
    z
      .object({
        wilaya: z
          .string()
          .regex(/^\d{2}$/)
          .optional(),
        communeId: z.number().int().positive().optional(),
        specialty: z.string().max(80).optional(),
        language: z.enum(SPOKEN_LANGUAGES).optional(),
        q: z.string().max(80).optional(),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data }) => {
    const { data: roles } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "doctor");
    const doctorIds = (roles ?? []).map((r) => r.user_id);
    if (!doctorIds.length) return { doctors: [] };

    let q = supabaseAdmin
      .from("profiles")
      .select(
        "id, full_name, avatar_url, specialty, specialties, languages, wilaya_code, commune_id, city, clinic_name, clinic_address, verified_badge",
      )
      .in("id", doctorIds)
      .in("account_status", ["active", "trialing"])
      .limit(200);
    if (data.wilaya) q = q.eq("wilaya_code", data.wilaya);
    if (data.communeId) q = q.eq("commune_id", data.communeId);
    if (data.specialty) {
      const s = filterText(data.specialty);
      q = q.or(`specialty.ilike.%${s}%,specialties.cs.{"${s}"}`);
    }
    if (data.q) {
      const s = filterText(data.q);
      q = q.or(`full_name.ilike.%${s}%,clinic_name.ilike.%${s}%`);
    }
    const { data: profiles, error } = await q;
    if (error) throw new Error(error.message);
    const list = (profiles ?? []).filter(
      (p) => !data.language || speaksLanguage(p.languages, data.language),
    );
    if (!list.length) return { doctors: [] };

    const ids = list.map((p) => p.id);
    const now = new Date();
    const until = new Date(now.getTime() + (HORIZON_DAYS + 1) * 86_400_000);
    const [avail, busy] = await Promise.all([
      availabilityByDoctor(ids),
      busyByDoctor(ids, now, until),
    ]);
    const doctors = list.map((p) => {
      const own = avail.get(p.id);
      const next = computeFreeSlots({
        availability: own?.length ? own : DEFAULT_AVAILABILITY,
        busy: busy.get(p.id) ?? [],
        from: now,
        days: HORIZON_DAYS,
        now,
      })[0];
      return { ...p, nextSlot: next ?? null, hoursConfigured: !!own?.length };
    });
    // Verified doctors with their own hours first, then by next free slot.
    doctors.sort(
      (a, b) =>
        Number(b.verified_badge) - Number(a.verified_badge) ||
        Number(b.hoursConfigured) - Number(a.hoursConfigured) ||
        (a.nextSlot ?? "9999").localeCompare(b.nextSlot ?? "9999") ||
        (a.full_name ?? "").localeCompare(b.full_name ?? ""),
    );
    return { doctors: doctors.slice(0, 60) };
  });

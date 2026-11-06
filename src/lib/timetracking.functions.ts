import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Clock in: create a new open entry (the unique index prevents duplicates)
export const clockIn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      clinicId: z.string().uuid(),
      note: z.string().max(500).optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("staff_time_entries")
      .insert({
        clinic_id: data.clinicId,
        user_id: userId,
        source: "web",
        note: data.note ?? null,
      })
      .select()
      .single();
    if (error) {
      if (error.message.includes("uniq_open_entry_per_user")) {
        throw new Error("Vous êtes déjà pointé. Cliquez sur Pointer la sortie d'abord.");
      }
      throw new Error(error.message);
    }
    return { entry: row };
  });

export const clockOut = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      breakMinutes: z.number().int().min(0).max(720).default(0),
      note: z.string().max(500).optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: open, error: e1 } = await supabase
      .from("staff_time_entries")
      .select("id")
      .eq("user_id", userId)
      .is("clock_out", null)
      .maybeSingle();
    if (e1) throw new Error(e1.message);
    if (!open) throw new Error("Aucun pointage ouvert.");
    const { data: row, error } = await supabase
      .from("staff_time_entries")
      .update({
        clock_out: new Date().toISOString(),
        break_minutes: data.breakMinutes,
        note: data.note ?? null,
      })
      .eq("id", open.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { entry: row };
  });

export const getOpenEntry = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("staff_time_entries")
      .select("*")
      .eq("user_id", context.userId)
      .is("clock_out", null)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { entry: data };
  });

export const listMyEntries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      from: z.string().optional(),
      to: z.string().optional(),
      limit: z.number().int().min(1).max(500).default(100),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("staff_time_entries")
      .select("*")
      .eq("user_id", context.userId)
      .order("clock_in", { ascending: false })
      .limit(data.limit);
    if (data.from) q = q.gte("clock_in", data.from);
    if (data.to) q = q.lte("clock_in", data.to);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { entries: rows ?? [] };
  });

export const listClinicEntries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      clinicId: z.string().uuid(),
      from: z.string().optional(),
      to: z.string().optional(),
      limit: z.number().int().min(1).max(1000).default(300),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("staff_time_entries")
      .select("*")
      .eq("clinic_id", data.clinicId)
      .order("clock_in", { ascending: false })
      .limit(data.limit);
    if (data.from) q = q.gte("clock_in", data.from);
    if (data.to) q = q.lte("clock_in", data.to);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);

    // Attach profile info
    const ids = Array.from(new Set((rows ?? []).map((r) => r.user_id)));
    let byId = new Map<string, { full_name: string | null }>();
    if (ids.length) {
      const { data: profs } = await context.supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", ids);
      byId = new Map((profs ?? []).map((p: any) => [p.id, p]));
    }
    return {
      entries: (rows ?? []).map((r) => ({
        ...r,
        user_name: byId.get(r.user_id)?.full_name ?? r.user_id.slice(0, 8),
      })),
    };
  });

export const monthlyHoursReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      clinicId: z.string().uuid(),
      year: z.number().int().min(2020).max(2100),
      month: z.number().int().min(1).max(12),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const start = new Date(Date.UTC(data.year, data.month - 1, 1));
    const end = new Date(Date.UTC(data.year, data.month, 1));
    const { data: rows, error } = await context.supabase
      .from("staff_time_entries")
      .select("user_id, clock_in, clock_out, break_minutes")
      .eq("clinic_id", data.clinicId)
      .gte("clock_in", start.toISOString())
      .lt("clock_in", end.toISOString())
      .not("clock_out", "is", null);
    if (error) throw new Error(error.message);
    const agg = new Map<string, { worked: number; breaks: number; entries: number }>();
    for (const r of rows ?? []) {
      const dur = (new Date(r.clock_out!).getTime() - new Date(r.clock_in).getTime()) / 3600000;
      const breaks = (r.break_minutes ?? 0) / 60;
      const cur = agg.get(r.user_id) ?? { worked: 0, breaks: 0, entries: 0 };
      cur.worked += dur - breaks;
      cur.breaks += breaks;
      cur.entries += 1;
      agg.set(r.user_id, cur);
    }
    const ids = Array.from(agg.keys());
    let byId = new Map<string, { full_name: string | null }>();
    if (ids.length) {
      const { data: profs } = await context.supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", ids);
      byId = new Map((profs ?? []).map((p: any) => [p.id, p]));
    }
    return {
      rows: Array.from(agg.entries()).map(([uid, v]) => ({
        user_id: uid,
        user_name: byId.get(uid)?.full_name ?? uid.slice(0, 8),
        hours_worked: Math.round(v.worked * 100) / 100,
        hours_break: Math.round(v.breaks * 100) / 100,
        entries: v.entries,
      })),
    };
  });

export const submitLeave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      clinicId: z.string().uuid(),
      kind: z.enum(["vacation", "sick", "unpaid", "other"]),
      startsAt: z.string(),
      endsAt: z.string(),
      reason: z.string().max(2000).optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("staff_leave_requests")
      .insert({
        clinic_id: data.clinicId,
        user_id: context.userId,
        kind: data.kind,
        starts_at: data.startsAt,
        ends_at: data.endsAt,
        reason: data.reason ?? null,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { leave: row };
  });

export const decideLeave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      status: z.enum(["approved", "rejected"]),
      note: z.string().max(2000).optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("staff_leave_requests")
      .update({
        status: data.status,
        decided_by: context.userId,
        decided_at: new Date().toISOString(),
        decision_note: data.note ?? null,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listLeaves = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      clinicId: z.string().uuid().optional(),
      onlyMine: z.boolean().default(false),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("staff_leave_requests")
      .select("*")
      .order("starts_at", { ascending: false });
    if (data.clinicId) q = q.eq("clinic_id", data.clinicId);
    if (data.onlyMine) q = q.eq("user_id", context.userId);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    const ids = Array.from(new Set((rows ?? []).map((r) => r.user_id)));
    let byId = new Map<string, { full_name: string | null }>();
    if (ids.length) {
      const { data: profs } = await context.supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", ids);
      byId = new Map((profs ?? []).map((p: any) => [p.id, p]));
    }
    return {
      leaves: (rows ?? []).map((r) => ({
        ...r,
        user_name: byId.get(r.user_id)?.full_name ?? r.user_id.slice(0, 8),
      })),
    };
  });

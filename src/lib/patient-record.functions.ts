import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  generateAccessToken,
  generatePin,
  hashPin,
  sha256Hex,
} from "@/lib/lab-analyzer-auth.server";
import { sendNotification } from "@/lib/notify.server";
import {
  RECORD_LINK_MAX_ATTEMPTS,
  RECORD_LINK_MAX_DAYS,
  RECORD_SECTIONS,
  collectPatientRecord,
  normalizeSections,
  recordLinkExpiry,
  recordLinkState,
} from "@/lib/patient-record";

// The patient's record (demande du porteur du projet, 16 oct. 2026): read by
// the patient, shared by the patient with anyone through a link and a code.
// The record is assembled on the server from the patient records linked to
// the account (src/lib/patient-record.ts), never from what the browser sends.

export const getMyRecord = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const record = await collectPatientRecord(supabaseAdmin, context.userId);
    return { record };
  });

export const listMyRecordLinks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Through RLS: the patient reads only their own links.
    const { data, error } = await context.supabase
      .from("patient_record_links")
      .select(
        "id, label, sections, expires_at, revoked_at, failed_attempts, view_count, last_viewed_at, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    const now = new Date();
    return {
      links: (data ?? []).map((l) => ({ ...l, state: recordLinkState(l, now) })),
    };
  });

const createSchema = z.object({
  label: z.string().trim().max(120).optional().nullable(),
  sections: z.array(z.enum(RECORD_SECTIONS)).min(1),
  days: z.number().int().min(1).max(RECORD_LINK_MAX_DAYS),
});

/** Returns the token and the code ONCE: only their hashes are stored. */
export const createRecordLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => createSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { count } = await supabaseAdmin
      .from("patients")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId);
    if (!count) throw new Error("rec_err_no_record");

    const token = generateAccessToken() + generateAccessToken();
    const pin = generatePin();
    const now = new Date();
    const expiresAt = recordLinkExpiry(data.days, now);
    const { data: row, error } = await supabaseAdmin
      .from("patient_record_links")
      .insert({
        user_id: context.userId,
        token_hash: await sha256Hex(token),
        pin_hash: await hashPin(pin, token),
        label: data.label?.trim() || null,
        sections: normalizeSections(data.sections),
        expires_at: expiresAt,
        created_at: now.toISOString(),
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("audit_log").insert({
      user_id: context.userId,
      action: "record_link_created",
      target_table: "patient_record_links",
      target_id: row.id,
      payload: { sections: normalizeSections(data.sections), expires_at: expiresAt },
    });
    return { id: row.id as string, token, pin, expiresAt };
  });

export const revokeRecordLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await supabaseAdmin
      .from("patient_record_links")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .is("revoked_at", null);
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("audit_log").insert({
      user_id: context.userId,
      action: "record_link_revoked",
      target_table: "patient_record_links",
      target_id: data.id,
    });
    return { ok: true };
  });

// ---------- Opened by the person the patient shared the link with ----------

const tokenSchema = z.string().min(20).max(100);

async function findLink(token: string) {
  const { data } = await supabaseAdmin
    .from("patient_record_links")
    .select(
      "id, user_id, pin_hash, label, sections, expires_at, revoked_at, failed_attempts, view_count",
    )
    .eq("token_hash", await sha256Hex(token))
    .maybeSingle();
  return data;
}

/** Before the code: is the link usable, and whose record is it (initials only). */
export const peekSharedRecord = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ token: tokenSchema }).parse(d))
  .handler(async ({ data }) => {
    const link = await findLink(data.token);
    if (!link) return { state: "not_found" as const };
    const state = recordLinkState(link);
    if (state !== "active") return { state };
    const { data: p } = await supabaseAdmin
      .from("patients")
      .select("full_name")
      .eq("user_id", link.user_id)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const initials = (p?.full_name ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map((w: string) => `${w[0]}.`)
      .join(" ");
    return { state, initials, expiresAt: link.expires_at };
  });

export const openSharedRecord = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ token: tokenSchema, pin: z.string().regex(/^\d{6}$/) }).parse(d),
  )
  .handler(async ({ data }) => {
    const link = await findLink(data.token);
    if (!link) return { state: "not_found" as const };
    const state = recordLinkState(link);
    if (state !== "active") return { state };

    // Each attempt is counted before the code is compared, and only if no
    // other attempt counted meanwhile: parallel requests cannot try more
    // than RECORD_LINK_MAX_ATTEMPTS codes.
    const failed = link.failed_attempts + 1;
    const { data: claimed } = await supabaseAdmin
      .from("patient_record_links")
      .update({ failed_attempts: failed })
      .eq("id", link.id)
      .eq("failed_attempts", link.failed_attempts)
      .select("id");
    if (!claimed?.length) return { state: "busy" as const };

    if ((await hashPin(data.pin, data.token)) !== link.pin_hash) {
      return {
        state: failed >= RECORD_LINK_MAX_ATTEMPTS ? ("locked" as const) : ("wrong_code" as const),
        attemptsLeft: Math.max(0, RECORD_LINK_MAX_ATTEMPTS - failed),
      };
    }

    const record = await collectPatientRecord(
      supabaseAdmin,
      link.user_id,
      normalizeSections(link.sections ?? []),
    );
    if (!record) return { state: "not_found" as const };

    const now = new Date().toISOString();
    await supabaseAdmin
      .from("patient_record_links")
      .update({ view_count: link.view_count + 1, last_viewed_at: now, failed_attempts: 0 })
      .eq("id", link.id);
    await supabaseAdmin.from("audit_log").insert({
      user_id: link.user_id,
      action: "record_link_viewed",
      target_table: "patient_record_links",
      target_id: link.id,
    });
    // The patient knows each time their record is opened.
    await sendNotification({
      userId: link.user_id,
      kind: "record_link_viewed",
      titleKey: "notif_record_viewed_title",
      bodyKey: link.label ? "notif_record_viewed_body_label" : "notif_record_viewed_body",
      params: { date: now, ...(link.label ? { label: link.label } : {}) },
      link: "/patient/record",
    });
    return { state: "ok" as const, record, label: link.label as string | null };
  });

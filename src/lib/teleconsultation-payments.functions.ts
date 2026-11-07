import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendNotification } from "@/lib/notify.server";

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

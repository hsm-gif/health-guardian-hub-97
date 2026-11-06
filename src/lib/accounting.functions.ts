import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const DEFAULTS = {
  journal_code_sales: "VT",
  journal_code_cash: "CA",
  account_sales: "7060000",
  account_vat: "4457100",
  account_cash: "5300000",
  account_bank: "5121000",
  account_customer: "4110000",
  vat_rate_default: 0,
  currency: "MAD",
  fiscal_year_start_month: 1,
};

type Settings = typeof DEFAULTS & { id?: string; clinic_id?: string; notes?: string | null };

export const getAccountingSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ clinicId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("accounting_settings")
      .select("*")
      .eq("clinic_id", data.clinicId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return { settings: row };
  });

export const upsertAccountingSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      clinicId: z.string().uuid(),
      journal_code_sales: z.string().min(1).max(10),
      journal_code_cash: z.string().min(1).max(10),
      account_sales: z.string().min(1).max(20),
      account_vat: z.string().min(1).max(20),
      account_cash: z.string().min(1).max(20),
      account_bank: z.string().min(1).max(20),
      account_customer: z.string().min(1).max(20),
      vat_rate_default: z.number().min(0).max(100),
      currency: z.string().min(3).max(8),
      fiscal_year_start_month: z.number().int().min(1).max(12),
      notes: z.string().max(2000).optional().nullable(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { clinicId, ...rest } = data;
    const { data: row, error } = await context.supabase
      .from("accounting_settings")
      .upsert({ clinic_id: clinicId, ...rest }, { onConflict: "clinic_id" })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { settings: row };
  });

type Entry = {
  date: string;
  journal: string;
  account: string;
  label: string;
  debit: number;
  credit: number;
  ref: string;
};

async function buildEntries(
  supabase: any,
  clinicId: string,
  from: string,
  to: string,
  s: Settings,
) {
  // Find doctor ids associated with this clinic
  const { data: cd } = await supabase
    .from("clinic_doctors")
    .select("doctor_id")
    .eq("clinic_id", clinicId);
  const doctorIds = (cd ?? []).map((r: any) => r.doctor_id);
  if (!doctorIds.length) return [];

  // Use completed appointments as billable events
  const { data: appts, error } = await supabase
    .from("appointments")
    .select("id, requested_at, estimated_price, patient_name, status, service_type")
    .in("doctor_id", doctorIds)
    .eq("status", "completed")
    .gte("requested_at", from + "T00:00:00")
    .lte("requested_at", to + "T23:59:59")
    .order("requested_at");
  if (error) throw new Error(error.message);

  const vatRate = Number(s.vat_rate_default ?? 0) / 100;
  const entries: Entry[] = [];
  for (const a of appts ?? []) {
    const total = Number(a.estimated_price ?? 0);
    if (!total) continue;
    const date = (a.requested_at as string).slice(0, 10);
    const tax = vatRate > 0 ? Math.round((total - total / (1 + vatRate)) * 100) / 100 : 0;
    const ht = total - tax;
    const ref = a.id.slice(0, 8).toUpperCase();
    const label = `CONS ${ref} ${a.patient_name ?? ""}`.trim();
    // Sale
    entries.push({
      date,
      journal: s.journal_code_sales,
      account: s.account_customer,
      label,
      debit: total,
      credit: 0,
      ref,
    });
    entries.push({
      date,
      journal: s.journal_code_sales,
      account: s.account_sales,
      label,
      debit: 0,
      credit: ht,
      ref,
    });
    if (tax > 0)
      entries.push({
        date,
        journal: s.journal_code_sales,
        account: s.account_vat,
        label,
        debit: 0,
        credit: tax,
        ref,
      });
    // Payment (assume cash settled same day for completed consultations)
    entries.push({
      date,
      journal: s.journal_code_cash,
      account: s.account_cash,
      label: `REGL ${ref}`,
      debit: total,
      credit: 0,
      ref,
    });
    entries.push({
      date,
      journal: s.journal_code_cash,
      account: s.account_customer,
      label: `REGL ${ref}`,
      debit: 0,
      credit: total,
      ref,
    });
  }
  return entries;
}

async function loadSettings(supabase: any, clinicId: string): Promise<Settings> {
  const { data: row } = await supabase
    .from("accounting_settings")
    .select("*")
    .eq("clinic_id", clinicId)
    .maybeSingle();
  return { ...DEFAULTS, ...(row || {}) } as Settings;
}

export const previewExport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      clinicId: z.string().uuid(),
      from: z.string(),
      to: z.string(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const s = await loadSettings(context.supabase, data.clinicId);
    const entries = await buildEntries(context.supabase, data.clinicId, data.from, data.to, s);
    const totalDebit = entries.reduce((a, e) => a + e.debit, 0);
    const totalCredit = entries.reduce((a, e) => a + e.credit, 0);
    return { entries: entries.slice(0, 500), totalDebit, totalCredit, count: entries.length };
  });

function fmtDateFR(d: string) {
  // yyyy-mm-dd -> ddmmyyyy
  const [y, m, dd] = d.split("-");
  return `${dd}${m}${y}`;
}
function pad(s: string, n: number, c = " ", right = true) {
  const v = (s ?? "").slice(0, n);
  return right ? v.padEnd(n, c) : v.padStart(n, c);
}
function num2(n: number) {
  return n.toFixed(2).replace(".", ",");
}

function generate(
  format: "csv_generic" | "sage_pnm" | "ciel_ximport" | "fec" | "json",
  entries: Entry[],
  s: Settings,
) {
  if (format === "csv_generic") {
    const header = "Date;Journal;Compte;Libelle;Debit;Credit;Reference";
    const lines = entries.map((e) =>
      [
        e.date,
        e.journal,
        e.account,
        `"${e.label.replace(/"/g, '""')}"`,
        num2(e.debit),
        num2(e.credit),
        e.ref,
      ].join(";"),
    );
    return [header, ...lines].join("\r\n");
  }
  if (format === "fec") {
    // Norme FEC simplifiée: tab delimited
    const header = [
      "JournalCode",
      "JournalLib",
      "EcritureNum",
      "EcritureDate",
      "CompteNum",
      "CompteLib",
      "CompAuxNum",
      "CompAuxLib",
      "PieceRef",
      "PieceDate",
      "EcritureLib",
      "Debit",
      "Credit",
      "EcritureLet",
      "DateLet",
      "ValidDate",
      "Montantdevise",
      "Idevise",
    ].join("\t");
    const lines = entries.map((e, i) =>
      [
        e.journal,
        e.journal === s.journal_code_sales ? "Ventes" : "Caisse",
        String(i + 1),
        e.date.replace(/-/g, ""),
        e.account,
        "",
        "",
        "",
        e.ref,
        e.date.replace(/-/g, ""),
        e.label,
        num2(e.debit),
        num2(e.credit),
        "",
        "",
        e.date.replace(/-/g, ""),
        "",
        s.currency,
      ].join("\t"),
    );
    return [header, ...lines].join("\r\n");
  }
  if (format === "ciel_ximport") {
    // CIEL XIMPORT tab-delimited simplifié
    const lines = entries.map((e) =>
      [
        e.journal,
        fmtDateFR(e.date),
        e.account,
        e.label.slice(0, 30),
        e.debit > 0 ? num2(e.debit) : "",
        e.credit > 0 ? num2(e.credit) : "",
        e.ref,
      ].join("\t"),
    );
    return lines.join("\r\n");
  }
  if (format === "sage_pnm") {
    // Sage PNM positionnel simplifié
    return entries
      .map((e) =>
        [
          pad(e.journal, 2),
          pad(fmtDateFR(e.date), 8, " ", false),
          pad(e.account, 8),
          pad(e.label, 30),
          pad(e.debit > 0 ? num2(e.debit) : "", 13, " ", false),
          pad(e.credit > 0 ? num2(e.credit) : "", 13, " ", false),
          pad(e.ref, 10),
        ].join(""),
      )
      .join("\r\n");
  }
  // json
  return JSON.stringify({ currency: s.currency, entries }, null, 2);
}

export const runExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      clinicId: z.string().uuid(),
      from: z.string(),
      to: z.string(),
      format: z.enum(["sage_pnm", "ciel_ximport", "fec", "csv_generic", "json"]),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const s = await loadSettings(context.supabase, data.clinicId);
    const entries = await buildEntries(context.supabase, data.clinicId, data.from, data.to, s);
    const content = generate(data.format, entries, s);
    const ext = data.format === "csv_generic" ? "csv" : data.format === "json" ? "json" : "txt";
    const fileName = `export-${data.format}-${data.from}_${data.to}.${ext}`;
    const total = entries.reduce((a, e) => a + e.debit, 0);
    const { data: row, error } = await context.supabase
      .from("accounting_exports")
      .insert({
        clinic_id: data.clinicId,
        period_start: data.from,
        period_end: data.to,
        format: data.format,
        file_name: fileName,
        content,
        rows_count: entries.length,
        total_amount: total,
        exported_by: context.userId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { export: row, content, fileName };
  });

export const listExports = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ clinicId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("accounting_exports")
      .select(
        "id, period_start, period_end, format, file_name, rows_count, total_amount, exported_at, status",
      )
      .eq("clinic_id", data.clinicId)
      .order("exported_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return { exports: rows ?? [] };
  });

export const getExportContent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("accounting_exports")
      .select("content, file_name")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);
    return { content: row.content, fileName: row.file_name };
  });

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Génère un export texte FEC / Sage PNM / Ciel XIMPORT à partir des factures. */
export const generateAccountingExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        clinic_id: z.string().uuid(),
        format: z.enum(["fec", "sage_pnm", "ciel_ximport"]),
        period_start: z.string(),
        period_end: z.string(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: invoices } = await context.supabase
      .from("invoices")
      .select("id, invoice_number, amount_total, created_at, customer_id")
      .gte("created_at", data.period_start)
      .lte("created_at", data.period_end);
    const rows = invoices ?? [];
    let content = "";
    if (data.format === "fec") {
      content =
        "JournalCode|JournalLib|EcritureNum|EcritureDate|CompteNum|CompteLib|CompAuxNum|CompAuxLib|PieceRef|PieceDate|EcritureLib|Debit|Credit|EcritureLet|DateLet|ValidDate|Montantdevise|Idevise\n";
      for (const r of rows as any[]) {
        const d = String(r.created_at).slice(0, 10).replace(/-/g, "");
        content += `VE|Ventes|${r.invoice_number ?? r.id}|${d}|411000|Client|${r.customer_id ?? ""}||${r.invoice_number ?? r.id}|${d}|Facture|${(r.amount_total / 100).toFixed(2)}|0.00||||EUR\n`;
      }
    } else if (data.format === "sage_pnm") {
      content = rows
        .map(
          (r: any) =>
            `M${(r.invoice_number ?? r.id).toString().padEnd(13)}${String(r.created_at).slice(0, 10)}${(r.amount_total / 100).toFixed(2).padStart(13)}`,
        )
        .join("\n");
    } else {
      content = rows
        .map(
          (r: any) =>
            `1${String(r.created_at).slice(0, 10).replace(/-/g, "")}VE 411000      ${(r.amount_total / 100).toFixed(2).padStart(13)} D${r.invoice_number ?? r.id}`,
        )
        .join("\n");
    }
    const { data: rec, error } = await context.supabase
      .from("accounting_exports")
      .insert({
        clinic_id: data.clinic_id,
        exported_by: context.userId,
        format: data.format,
        period_start: data.period_start,
        period_end: data.period_end,
        file_name: `export-${data.format}-${data.period_start}_${data.period_end}.txt`,
        content,
        rows_count: rows.length,
        total_amount: (rows as any[]).reduce((s, r) => s + (r.amount_total ?? 0), 0) / 100,
        status: "ready",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { id: rec!.id, content, rows: rows.length };
  });

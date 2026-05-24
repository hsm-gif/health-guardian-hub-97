import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Exporte les données médicales d'une clinique (patients, visites, ordonnances,
 * RDV, factures) au format JSON. Soumis à RLS : retourne uniquement ce que
 * l'utilisateur connecté a le droit de voir.
 */
export const exportClinicData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;

    const [
      { data: patients },
      { data: visits },
      { data: prescriptions },
      { data: appointments },
      { data: invoices },
    ] = await Promise.all([
      supabase.from("patients").select("*"),
      supabase.from("visits").select("*"),
      supabase.from("prescriptions").select("*"),
      supabase.from("appointments").select("*"),
      supabase.from("invoices").select("*"),
    ]);

    return {
      version: 1,
      exported_at: new Date().toISOString(),
      exported_by: userId,
      counts: {
        patients: patients?.length ?? 0,
        visits: visits?.length ?? 0,
        prescriptions: prescriptions?.length ?? 0,
        appointments: appointments?.length ?? 0,
        invoices: invoices?.length ?? 0,
      },
      data: {
        patients: patients ?? [],
        visits: visits ?? [],
        prescriptions: prescriptions ?? [],
        appointments: appointments ?? [],
        invoices: invoices ?? [],
      },
    };
  });

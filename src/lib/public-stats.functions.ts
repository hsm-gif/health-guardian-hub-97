import { createServerFn } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const getPublicStats = createServerFn({ method: "GET" }).handler(async () => {
  const [patients, doctors, clinics] = await Promise.all([
    supabaseAdmin
      .from("user_roles")
      .select("user_id", { count: "exact", head: true })
      .eq("role", "patient"),
    supabaseAdmin
      .from("user_roles")
      .select("user_id", { count: "exact", head: true })
      .eq("role", "doctor"),
    supabaseAdmin.from("clinics").select("id", { count: "exact", head: true }),
  ]);
  return {
    patients: patients.count ?? 0,
    doctors: doctors.count ?? 0,
    clinics: clinics.count ?? 0,
    uptime: 99.9,
  };
});

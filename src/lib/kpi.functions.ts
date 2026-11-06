import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getKpiSeries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("kpi_daily")
      .select("*")
      .order("day", { ascending: true })
      .limit(90);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Charge les valeurs distinctes d'une colonne texte d'une table,
 * en respectant les RLS courantes. Cache partagé entre pickers.
 */
export function useDistinctValues(
  table: string,
  column: string,
  scope?: { column: string; value: string | null | undefined } | null,
  extraDefaults: string[] = [],
) {
  return useQuery({
    queryKey: ["distinct", table, column, scope?.column ?? null, scope?.value ?? null],
    queryFn: async () => {
      let q = supabase
        .from(table as any)
        .select(column)
        .limit(2000);
      if (scope?.value) q = q.eq(scope.column, scope.value);
      const { data, error } = await q;
      if (error) throw error;
      const set = new Set<string>();
      for (const row of (data ?? []) as any[]) {
        const v = row?.[column];
        if (typeof v === "string" && v.trim()) set.add(v.trim());
      }
      for (const d of extraDefaults) set.add(d);
      return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
    },
    enabled: scope ? !!scope.value : true,
    staleTime: 60_000,
  });
}

export const CURRENCY_OPTIONS = ["DZD", "EUR", "USD", "MAD", "TND", "GBP"];
export const UNIT_DEFAULTS = [
  "unité",
  "boîte",
  "blister",
  "flacon",
  "ampoule",
  "comprimé",
  "mg",
  "g",
  "ml",
  "L",
];

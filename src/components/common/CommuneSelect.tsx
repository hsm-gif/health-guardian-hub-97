import { useQuery } from "@tanstack/react-query";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

/**
 * Communes of one wilaya (public.communes, data/communes/README.md); value is
 * the commune id. Disabled until a wilaya is chosen: the parent clears the
 * value when the wilaya changes.
 */
export function CommuneSelect({
  wilayaCode,
  value,
  onChange,
  id,
  className,
}: {
  wilayaCode: string | null | undefined;
  value: number | null | undefined;
  onChange: (id: number | null) => void;
  id?: string;
  className?: string;
}) {
  const { lang, t } = useI18n();
  const ar = lang === "ar";
  const { data: communes = [], isLoading } = useQuery({
    queryKey: ["communes", wilayaCode],
    enabled: !!wilayaCode,
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("communes")
        .select("id, name, name_ar, daira")
        .eq("wilaya_code", wilayaCode!)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const sorted = ar
    ? [...communes].sort((a, b) => a.name_ar.localeCompare(b.name_ar, "ar"))
    : communes;

  return (
    <Select
      value={value ? String(value) : undefined}
      onValueChange={(v) => onChange(v ? Number(v) : null)}
      disabled={!wilayaCode || isLoading}
    >
      <SelectTrigger id={id} className={className}>
        <SelectValue placeholder={wilayaCode ? t("commune_select") : t("commune_pick_wilaya")} />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {sorted.map((c) => (
          <SelectItem key={c.id} value={String(c.id)}>
            {ar ? c.name_ar : c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

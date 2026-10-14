import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { listStandardMedications } from "@/lib/epidemiology.functions";
import { useI18n } from "@/lib/i18n";

export function MedicationCombobox({
  value,
  onChange,
  onMetaChange,
}: {
  value: string;
  onChange: (id: string) => void;
  onMetaChange?: (meta: { generic: string; brand: string | null }) => void;
}) {
  const { t } = useI18n();
  const fetchMeds = useServerFn(listStandardMedications);
  const { data = [], isLoading } = useQuery({
    queryKey: ["std-medications"],
    queryFn: () => fetchMeds(),
    staleTime: 5 * 60_000,
  });

  const options = (data as any[]).map((m) => ({
    value: m.id,
    label: m.brand_name ? `${m.brand_name} (${m.generic_name})` : m.generic_name,
    hint: [m.form, m.strength].filter(Boolean).join(" · "),
  }));

  return (
    <SmartCombobox
      value={value}
      onChange={(id) => {
        onChange(id);
        const m = (data as any[]).find((x) => x.id === id);
        if (m) onMetaChange?.({ generic: m.generic_name, brand: m.brand_name });
      }}
      options={options}
      loading={isLoading}
      allowFreeText={false}
      placeholder={t("med_choose")}
      searchPlaceholder={t("med_search")}
    />
  );
}

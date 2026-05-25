import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { listStandardDiseases } from "@/lib/epidemiology.functions";

export function DiagnosisCombobox({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const fetchDiseases = useServerFn(listStandardDiseases);
  const { data = [], isLoading } = useQuery({
    queryKey: ["std-diseases"],
    queryFn: () => fetchDiseases(),
    staleTime: 5 * 60_000,
  });

  const options = (data as any[]).map((d) => ({
    value: d.id,
    label: `${d.icd10_code} — ${d.name_fr}`,
    hint: d.category,
  }));

  return (
    <SmartCombobox
      value={value}
      onChange={onChange}
      options={options}
      loading={isLoading}
      allowFreeText={false}
      placeholder="Choisir un diagnostic ICD-10..."
      searchPlaceholder="Rechercher (code ou nom)..."
    />
  );
}

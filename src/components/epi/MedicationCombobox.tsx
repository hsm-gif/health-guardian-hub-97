import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { fmt, useI18n } from "@/lib/i18n";

type Med = {
  id: string;
  generic_name: string;
  brand_name: string | null;
  form: string | null;
  strength: string | null;
  list_class: string | null;
};

const label = (m: Med) => (m.brand_name ? `${m.brand_name} (${m.generic_name})` : m.generic_name);

/**
 * Medicine of the reference (standard_medications), searched on the server
 * (search_medications: DCI, brand or registration number, accents ignored,
 * marketed only): the reference holds the whole national nomenclature.
 */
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
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setQuery(typed.trim()), 250);
    return () => window.clearTimeout(id);
  }, [typed]);

  const results = useQuery({
    queryKey: ["medication-search", query],
    enabled: query.length >= 2,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("search_medications", { _q: query, _limit: 30 });
      if (error) throw new Error(error.message);
      return (data ?? []) as Med[];
    },
  });
  // The chosen medicine stays displayed even when it is not in the results.
  const selected = useQuery({
    queryKey: ["medication", value],
    enabled: Boolean(value),
    staleTime: Infinity,
    queryFn: async () => {
      const { data } = await supabase
        .from("standard_medications")
        .select("id, generic_name, brand_name, form, strength, list_class")
        .eq("id", value)
        .maybeSingle();
      return data as Med | null;
    },
  });

  const meds = [...(results.data ?? [])];
  if (selected.data && !meds.some((m) => m.id === selected.data!.id)) meds.unshift(selected.data);
  const hint = (m: Med) =>
    [m.form, m.strength, m.list_class && fmt(t("med_list_class"), { list: m.list_class })]
      .filter(Boolean)
      .join(" · ");
  const options = meds.map((m) => ({ value: m.id, label: label(m), hint: hint(m) }));

  return (
    <SmartCombobox
      value={value}
      onChange={(id) => {
        onChange(id);
        const m = meds.find((x) => x.id === id);
        if (m) onMetaChange?.({ generic: m.generic_name, brand: m.brand_name });
      }}
      options={options}
      loading={results.isFetching}
      allowFreeText={false}
      filterOptions={false}
      onSearchChange={setTyped}
      placeholder={t("med_choose")}
      searchPlaceholder={t("med_search")}
    />
  );
}

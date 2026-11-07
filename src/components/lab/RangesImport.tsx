import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImportPanel } from "@/components/import/ImportPanel";
import { supabase } from "@/integrations/supabase/client";
import { fmt, useI18n } from "@/lib/i18n";
import { RANGES_TEMPLATE, parseRanges, type RangeImportRow } from "@/lib/lab/ranges-import";

type Test = { id: string; code: string; unit: string | null };

/**
 * Import of the laboratory's reference intervals (P4 / M4): for every test of
 * the file, its intervals by sex and age are replaced by the file's.
 * Written under the biologist's session (RLS: tests of their laboratory).
 */
export function RangesImport({ tests }: { tests: Test[] }) {
  const { t } = useI18n();
  const qc = useQueryClient();

  const importRows = async (rows: RangeImportRow[], progress: (n: number) => void) => {
    const byCode = new Map(tests.map((x) => [x.code.trim().toUpperCase(), x]));
    const unknown = new Set<string>();
    const unitMismatch = new Set<string>();
    const grouped = new Map<string, RangeImportRow[]>();
    for (const r of rows) {
      const test = byCode.get(r.code.toUpperCase());
      if (!test) {
        unknown.add(r.code);
        continue;
      }
      if (r.unit && test.unit && r.unit.trim().toLowerCase() !== test.unit.trim().toLowerCase())
        unitMismatch.add(`${r.code} (${r.unit} ≠ ${test.unit})`);
      grouped.set(test.id, [...(grouped.get(test.id) ?? []), r]);
    }
    let written = 0;
    for (const [testId, list] of grouped) {
      // New intervals first, then the old ones removed: a failed write never
      // leaves a test without intervals.
      const { data: old } = await supabase
        .from("lab_test_ranges")
        .select("id")
        .eq("test_id", testId);
      const { error } = await supabase
        .from("lab_test_ranges")
        .insert(list.map(({ code: _code, unit: _unit, ...r }) => ({ ...r, test_id: testId })));
      if (error) throw new Error(error.message);
      const oldIds = (old ?? []).map((o) => o.id);
      if (oldIds.length) {
        const { error: delErr } = await supabase.from("lab_test_ranges").delete().in("id", oldIds);
        if (delErr) throw new Error(delErr.message);
      }
      written += list.length;
      progress(written);
      await qc.invalidateQueries({ queryKey: ["lab-test-ranges", testId] });
    }
    if (unknown.size)
      toast.warning(fmt(t("ranges_unknown_codes"), { codes: [...unknown].join(", ") }), {
        duration: 15_000,
      });
    if (unitMismatch.size)
      toast.warning(fmt(t("ranges_unit_mismatch"), { codes: [...unitMismatch].join(", ") }), {
        duration: 15_000,
      });
    return written;
  };

  const age = (d: number | null) =>
    d == null
      ? "…"
      : d < 365
        ? fmt(t("ranges_days"), { n: d })
        : fmt(t("ranges_years"), { n: Math.round(d / 365.25) });
  return (
    <ImportPanel<RangeImportRow>
      title={t("ranges_import_title")}
      description={t("ranges_import_desc")}
      templateName="intervalles-modele.csv"
      template={RANGES_TEMPLATE}
      parse={parseRanges}
      preview={[
        { label: t("ranges_col_code"), value: (r) => r.code },
        { label: t("ranges_col_sex"), value: (r) => r.sex ?? t("ranges_both_sexes") },
        {
          label: t("ranges_col_age"),
          value: (r) => `${age(r.age_min_days)} – ${age(r.age_max_days)}`,
        },
        { label: t("ranges_col_ref"), value: (r) => `${r.ref_low ?? "…"} – ${r.ref_high ?? "…"}` },
        {
          label: t("ranges_col_critical"),
          value: (r) => `${r.critical_low ?? "…"} / ${r.critical_high ?? "…"}`,
        },
      ]}
      onImport={importRows}
    />
  );
}

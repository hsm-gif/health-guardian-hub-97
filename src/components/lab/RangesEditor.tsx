import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

type Range = {
  id: string;
  sex: "M" | "F" | null;
  age_min_days: number | null;
  age_max_days: number | null;
  ref_low: number | null;
  ref_high: number | null;
  critical_low: number | null;
  critical_high: number | null;
};

const EMPTY = { sex: "any", ageMin: "", ageMax: "", low: "", high: "", critLow: "", critHigh: "" };
const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));
/** Ages are typed in years (or days for newborns: "15d"), stored in days. */
function toDays(s: string): number | null {
  const v = s.trim().toLowerCase();
  if (!v) return null;
  const m = v.match(/^(\d+(?:[.,]\d+)?)\s*(d|j|ي)?$/);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  return m[2] ? Math.round(n) : Math.round(n * 365.25);
}
function ageText(days: number | null, dayUnit: string, yearUnit: string): string {
  if (days === null) return "…";
  return days < 365 ? `${days} ${dayUnit}` : `${Math.round(days / 365.25)} ${yearUnit}`;
}

/**
 * Reference and critical intervals of a test by sex and age band (L7); the
 * most specific matching row applies, the test's own interval otherwise.
 */
export function RangesEditor({ testId }: { testId: string }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [draft, setDraft] = useState(EMPTY);
  const { data: ranges = [] } = useQuery({
    queryKey: ["lab-test-ranges", testId],
    queryFn: async (): Promise<Range[]> => {
      const { data } = await supabase
        .from("lab_test_ranges")
        .select("*")
        .eq("test_id", testId)
        .order("created_at");
      return (data ?? []) as Range[];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["lab-test-ranges", testId] });

  const add = async () => {
    const row = {
      test_id: testId,
      sex: draft.sex === "any" ? null : draft.sex,
      age_min_days: toDays(draft.ageMin),
      age_max_days: toDays(draft.ageMax),
      ref_low: num(draft.low),
      ref_high: num(draft.high),
      critical_low: num(draft.critLow),
      critical_high: num(draft.critHigh),
    };
    if (
      row.ref_low === null &&
      row.ref_high === null &&
      row.critical_low === null &&
      row.critical_high === null
    ) {
      toast.error(t("lis_range_required"));
      return;
    }
    const { error } = await supabase.from("lab_test_ranges").insert(row);
    if (error) {
      toast.error(t("lis_test_save_error"));
      return;
    }
    setDraft(EMPTY);
    refresh();
  };

  const remove = async (id: string) => {
    await supabase.from("lab_test_ranges").delete().eq("id", id);
    refresh();
  };

  const input = (key: keyof typeof EMPTY, label: string) => (
    <div className="space-y-1">
      <Label htmlFor={`rg-${key}`} className="text-xs">
        {t(label)}
      </Label>
      <Input
        id={`rg-${key}`}
        dir="ltr"
        className="h-8"
        value={draft[key]}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
      />
    </div>
  );

  return (
    <fieldset className="space-y-2 rounded-md border p-3 sm:col-span-2">
      <legend className="px-1 text-sm font-medium">{t("lis_ranges_title")}</legend>
      <p className="text-xs text-muted-foreground">{t("lis_ranges_desc")}</p>
      {ranges.length > 0 && (
        <ul className="space-y-1 text-xs">
          {ranges.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-2 rounded bg-muted px-2 py-1"
            >
              <span>
                {r.sex ? t(`lis_sex_${r.sex}`) : t("lis_sex_any")} ·{" "}
                {ageText(r.age_min_days, t("lis_days"), t("lis_years"))} –{" "}
                {ageText(r.age_max_days, t("lis_days"), t("lis_years"))} ·{" "}
                <span dir="ltr">
                  {r.ref_low ?? ""} – {r.ref_high ?? ""}
                  {r.critical_low !== null || r.critical_high !== null
                    ? ` (${r.critical_low ?? ""} / ${r.critical_high ?? ""})`
                    : ""}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => remove(r.id)}
                aria-label={t("delete")}
              >
                <Trash2 className="size-3" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor="rg-sex" className="text-xs">
            {t("lis_sex")}
          </Label>
          <Select value={draft.sex} onValueChange={(v) => setDraft({ ...draft, sex: v })}>
            <SelectTrigger id="rg-sex" className="h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">{t("lis_sex_any")}</SelectItem>
              <SelectItem value="F">{t("lis_sex_F")}</SelectItem>
              <SelectItem value="M">{t("lis_sex_M")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {input("ageMin", "lis_age_min")}
        {input("ageMax", "lis_age_max")}
        {input("low", "lis_ref_low")}
        {input("high", "lis_ref_high")}
        {input("critLow", "lis_critical_low")}
        {input("critHigh", "lis_critical_high")}
        <div className="flex items-end">
          <Button size="sm" variant="outline" onClick={add}>
            <Plus className="size-4" /> {t("lis_add")}
          </Button>
        </div>
      </div>
    </fieldset>
  );
}

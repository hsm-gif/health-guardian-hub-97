import { createFileRoute, Link } from "@tanstack/react-router";
import { Fragment, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ListChecks, Loader2, Pencil, Plus, Download } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LabPicker } from "@/components/lab/LabPicker";
import { useMyLabs } from "@/hooks/use-my-labs";
import { supabase } from "@/integrations/supabase/client";
import { fmt, useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/format";
import {
  LAB_SECTIONS,
  TUBE_TYPES,
  type LabSection,
  type ResultType,
  type TubeType,
} from "@/lib/lab/catalog-defaults";
import { catalogOrder, importCatalog, missingCount } from "@/lib/lab/catalog-import";
import { PanelsEditor } from "@/components/lab/PanelsEditor";
import { testName } from "@/lib/lab/names";
import type { LabTest } from "@/lib/lab/types";
import { TubeDot } from "@/components/lab/TubeDot";
import { RangesEditor } from "@/components/lab/RangesEditor";
import { RangesImport } from "@/components/lab/RangesImport";
import { ContentValidation } from "@/components/common/ContentValidation";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/lab/tests")({
  component: LabTestsPage,
});

type Form = {
  id?: string;
  code: string;
  name_fr: string;
  name_ar: string;
  name_en: string;
  loinc_code: string;
  section: LabSection;
  tube_type: TubeType;
  unit: string;
  decimals: string;
  ref_low: string;
  ref_high: string;
  ref_text: string;
  critical_low: string;
  critical_high: string;
  price: string;
  turnaround_hours: string;
  delta_percent: string;
  delta_days: string;
  autoverify: boolean;
  active: boolean;
  result_type: ResultType;
  choices: string;
  normal_choices: string;
  position: string;
};

// Answers are typed separated by « ; » (Négatif ; Positif).
const list = (s: string) =>
  s
    .split(";")
    .map((v) => v.trim())
    .filter(Boolean);

const EMPTY: Form = {
  code: "",
  name_fr: "",
  name_ar: "",
  name_en: "",
  loinc_code: "",
  section: "biochemistry",
  tube_type: "dry",
  unit: "",
  decimals: "2",
  ref_low: "",
  ref_high: "",
  ref_text: "",
  critical_low: "",
  critical_high: "",
  price: "0",
  turnaround_hours: "",
  delta_percent: "",
  delta_days: "",
  autoverify: false,
  active: true,
  result_type: "numeric",
  choices: "",
  normal_choices: "",
  position: "0",
};

const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));
const str = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n));

function LabTestsPage() {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const { roles } = useAuth();
  const { labs, current, setCurrent, isLoading: labsLoading } = useMyLabs();
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("");
  const [family, setFamily] = useState<LabSection | "all">("all");

  const { data: tests = [], isLoading } = useQuery({
    queryKey: ["lab-tests", current?.id],
    enabled: !!current,
    queryFn: async (): Promise<LabTest[]> => {
      const { data, error } = await supabase
        .from("lab_tests")
        .select("*")
        .eq("clinic_id", current!.id)
        .order("section")
        .order("code");
      if (error) throw error;
      return (data ?? []) as LabTest[];
    },
  });

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return tests
      .filter((x) => family === "all" || x.section === family)
      .filter(
        (x) =>
          !f ||
          [x.code, x.name_fr, x.name_ar ?? "", x.name_en ?? "", x.loinc_code ?? ""].some((v) =>
            v.toLowerCase().includes(f),
          ),
      )
      .sort(catalogOrder<LabTest>(LAB_SECTIONS));
  }, [tests, filter, family]);

  const { data: panelCodes = [] } = useQuery({
    queryKey: ["lab-panel-codes", current?.id],
    enabled: !!current,
    queryFn: async (): Promise<string[]> => {
      const { data } = await supabase
        .from("lab_panels")
        .select("code")
        .eq("clinic_id", current!.id);
      return (data ?? []).map((p) => p.code);
    },
  });
  const missing = missingCount(
    tests.map((x) => x.code),
    panelCodes,
  );

  const refresh = () => qc.invalidateQueries({ queryKey: ["lab-tests", current?.id] });

  const importDefaults = async () => {
    if (!current || (!missing.tests && !missing.panels)) return;
    setSaving(true);
    const res = await importCatalog(supabase, current.id);
    setSaving(false);
    if (res.error) {
      toast.error(t("lab_err_not_allowed"));
      return;
    }
    toast.success(fmt(t("lis_catalog_imported"), { tests: res.tests, panels: res.panels }));
    refresh();
    qc.invalidateQueries({ queryKey: ["lab-panel-codes", current.id] });
    qc.invalidateQueries({ queryKey: ["lab-panels", current.id] });
  };

  const save = async () => {
    if (!current || !form) return;
    if (!/^[A-Za-z0-9_.-]{1,20}$/.test(form.code.trim()) || !form.name_fr.trim()) {
      toast.error(t("lis_test_required"));
      return;
    }
    if (form.loinc_code.trim() && !/^\d{1,7}-\d$/.test(form.loinc_code.trim())) {
      toast.error(t("lis_loinc_invalid"));
      return;
    }
    const choices = list(form.choices);
    const normal = list(form.normal_choices);
    if (
      form.result_type === "choice" &&
      (choices.length < 2 || normal.some((n) => !choices.includes(n)))
    ) {
      toast.error(t("lis_choices_invalid"));
      return;
    }
    const row = {
      clinic_id: current.id,
      code: form.code.trim().toUpperCase(),
      name_fr: form.name_fr.trim(),
      name_ar: form.name_ar.trim() || null,
      name_en: form.name_en.trim() || null,
      loinc_code: form.loinc_code.trim() || null,
      section: form.section,
      tube_type: form.tube_type,
      unit: form.unit.trim() || null,
      decimals: Math.min(6, Math.max(0, Number(form.decimals) || 0)),
      ref_low: num(form.ref_low),
      ref_high: num(form.ref_high),
      ref_text: form.ref_text.trim() || null,
      critical_low: num(form.critical_low),
      critical_high: num(form.critical_high),
      price: num(form.price) ?? 0,
      turnaround_hours: num(form.turnaround_hours),
      delta_percent: num(form.delta_percent),
      delta_days: num(form.delta_days),
      autoverify: form.autoverify,
      active: form.active,
      result_type: form.result_type,
      choices: form.result_type === "choice" ? choices : [],
      normal_choices: form.result_type === "choice" ? normal : [],
      position: Math.max(0, Math.min(32000, Number(form.position) || 0)),
    };
    setSaving(true);
    const { error } = form.id
      ? await supabase.from("lab_tests").update(row).eq("id", form.id)
      : await supabase.from("lab_tests").insert(row);
    setSaving(false);
    if (error) {
      toast.error(error.code === "23505" ? t("lis_code_taken") : t("lis_test_save_error"));
      return;
    }
    toast.success(t("lis_test_saved"));
    setForm(null);
    refresh();
  };

  const edit = (x: LabTest) =>
    setForm({
      id: x.id,
      code: x.code,
      name_fr: x.name_fr,
      name_ar: x.name_ar ?? "",
      name_en: x.name_en ?? "",
      loinc_code: x.loinc_code ?? "",
      section: x.section as LabSection,
      tube_type: x.tube_type as TubeType,
      unit: x.unit ?? "",
      decimals: String(x.decimals),
      ref_low: str(x.ref_low),
      ref_high: str(x.ref_high),
      ref_text: x.ref_text ?? "",
      critical_low: str(x.critical_low),
      critical_high: str(x.critical_high),
      price: str(x.price),
      turnaround_hours: str(x.turnaround_hours),
      delta_percent: str(x.delta_percent),
      delta_days: str(x.delta_days),
      autoverify: x.autoverify,
      active: x.active,
      result_type: x.result_type ?? "numeric",
      choices: (x.choices ?? []).join(" ; "),
      normal_choices: (x.normal_choices ?? []).join(" ; "),
      position: String(x.position ?? 0),
    });

  const field = (key: keyof Form, label: string, props: Record<string, unknown> = {}) => (
    <div className="space-y-1">
      <Label htmlFor={`lt-${key}`}>{t(label)}</Label>
      <Input
        id={`lt-${key}`}
        value={form?.[key] as string}
        onChange={(e) => setForm((f) => (f ? { ...f, [key]: e.target.value } : f))}
        {...props}
      />
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <ListChecks className="size-6 text-primary" /> {t("nav_lab_tests")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("lis_tests_desc")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {current && (missing.tests > 0 || missing.panels > 0) && (
            <Button variant="outline" onClick={importDefaults} disabled={saving}>
              <Download className="size-4" />{" "}
              {fmt(t("lis_catalog_import"), { tests: missing.tests, panels: missing.panels })}
            </Button>
          )}
          {current && (
            <Button onClick={() => setForm({ ...EMPTY })}>
              <Plus className="size-4" /> {t("lis_test_new")}
            </Button>
          )}
        </div>
      </div>

      <LabPicker labs={labs} current={current} onChange={setCurrent} />

      {labsLoading ? (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      ) : !current ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t("lis_no_lab")}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <CardTitle className="text-base">
              {t("lis_tests_count").replace("{n}", String(tests.length))}
            </CardTitle>
            <div className="flex flex-wrap gap-2">
              <Select value={family} onValueChange={(v) => setFamily(v as LabSection | "all")}>
                <SelectTrigger className="w-52" aria-label={t("lis_section")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("lis_all_families")}</SelectItem>
                  {LAB_SECTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(`lis_section_${s}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                className="max-w-xs"
                placeholder={t("lis_tests_search")}
                aria-label={t("lis_tests_search")}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
            ) : tests.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("lis_tests_empty")}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("lis_code")}</TableHead>
                      <TableHead>{t("lis_test_name")}</TableHead>
                      <TableHead>{t("lis_section")}</TableHead>
                      <TableHead>{t("lis_tube")}</TableHead>
                      <TableHead>{t("lis_reference")}</TableHead>
                      <TableHead>{t("lis_price")}</TableHead>
                      <TableHead className="text-end">{t("common_actions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((x, i) => (
                      <Fragment key={x.id}>
                        {(i === 0 || shown[i - 1].section !== x.section) && (
                          <TableRow className="bg-muted/50 hover:bg-muted/50">
                            <TableCell
                              colSpan={7}
                              className="py-1.5 text-xs font-semibold uppercase"
                            >
                              {t(`lis_section_${x.section}`)}
                            </TableCell>
                          </TableRow>
                        )}
                        <TableRow className={x.active ? "" : "opacity-60"}>
                          <TableCell className="font-mono text-xs" dir="ltr">
                            {x.code}
                          </TableCell>
                          <TableCell>
                            <div>{testName(x, lang)}</div>
                            {x.loinc_code && (
                              <div className="text-xs text-muted-foreground" dir="ltr">
                                LOINC {x.loinc_code}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>{t(`lis_section_${x.section}`)}</TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-2">
                              <TubeDot type={x.tube_type} /> {t(`lis_tube_${x.tube_type}`)}
                            </span>
                          </TableCell>
                          <TableCell dir="ltr" className="text-xs">
                            {x.result_type === "choice"
                              ? x.choices.join(" / ")
                              : x.result_type === "text"
                                ? t("lis_rt_text")
                                : x.ref_low !== null || x.ref_high !== null
                                  ? `${x.ref_low ?? ""} – ${x.ref_high ?? ""} ${x.unit ?? ""}`
                                  : (x.ref_text ?? (
                                      <Badge variant="outline">{t("lis_ref_missing")}</Badge>
                                    ))}
                          </TableCell>
                          <TableCell>{formatCurrency(x.price, lang)}</TableCell>
                          <TableCell className="text-end">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => edit(x)}
                              aria-label={t("edit")}
                            >
                              <Pencil className="size-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      </Fragment>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            <p className="mt-4 text-xs text-muted-foreground">
              {t("lis_tests_note")}{" "}
              <Link to="/lab/analyzers" className="underline">
                {t("nav_lab_analyzers")}
              </Link>
            </p>
          </CardContent>
        </Card>
      )}

      {current && <PanelsEditor clinicId={current.id} tests={tests} />}
      {current && <RangesImport tests={tests} />}
      {current && tests.length > 0 && (
        <ContentValidation
          contentKey={`lab_catalog:${current.id}`}
          // The catalogue as it stands: any later change needs a new validation.
          version={tests
            .reduce((m, x) => {
              const u = (x as { updated_at?: string }).updated_at ?? "";
              return u > m ? u : m;
            }, "")
            .slice(0, 16)}
          canValidate={roles.includes("lab_biologist")}
          validatorKey="biologist"
        />
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? t("lis_test_edit") : t("lis_test_new")}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="grid gap-3 sm:grid-cols-2">
              {field("code", "lis_code", { dir: "ltr", maxLength: 20 })}
              {field("loinc_code", "lis_loinc", { dir: "ltr", placeholder: "2345-7" })}
              {field("name_fr", "lis_name_fr")}
              {field("name_ar", "lis_name_ar", { dir: "rtl" })}
              {field("name_en", "lis_name_en", { dir: "ltr" })}
              <div className="space-y-1">
                <Label htmlFor="lt-section">{t("lis_section")}</Label>
                <Select
                  value={form.section}
                  onValueChange={(v) => setForm({ ...form, section: v as LabSection })}
                >
                  <SelectTrigger id="lt-section">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LAB_SECTIONS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {t(`lis_section_${s}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="lt-tube">{t("lis_tube")}</Label>
                <Select
                  value={form.tube_type}
                  onValueChange={(v) => setForm({ ...form, tube_type: v as TubeType })}
                >
                  <SelectTrigger id="lt-tube">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TUBE_TYPES.map((s) => (
                      <SelectItem key={s} value={s}>
                        <span className="inline-flex items-center gap-2">
                          <TubeDot type={s} /> {t(`lis_tube_${s}`)}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="lt-rtype">{t("lis_result_type")}</Label>
                <Select
                  value={form.result_type}
                  onValueChange={(v) => setForm({ ...form, result_type: v as ResultType })}
                >
                  <SelectTrigger id="lt-rtype">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["numeric", "choice", "text"] as const).map((rt) => (
                      <SelectItem key={rt} value={rt}>
                        {t(`lis_rt_${rt}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {field("position", "lis_position", { type: "number", min: 0 })}
              {form.result_type === "choice" && (
                <>
                  {field("choices", "lis_choices")}
                  {field("normal_choices", "lis_normal_choices")}
                  <p className="text-xs text-muted-foreground sm:col-span-2">
                    {t("lis_choices_hint")}
                  </p>
                </>
              )}
              {field("unit", "lis_unit", { dir: "ltr" })}
              {field("decimals", "lis_decimals", { type: "number", min: 0, max: 6 })}
              {field("ref_low", "lis_ref_low", { dir: "ltr", inputMode: "decimal" })}
              {field("ref_high", "lis_ref_high", { dir: "ltr", inputMode: "decimal" })}
              {field("ref_text", "lis_ref_text")}
              {field("critical_low", "lis_critical_low", { dir: "ltr", inputMode: "decimal" })}
              {field("critical_high", "lis_critical_high", { dir: "ltr", inputMode: "decimal" })}
              {field("price", "lis_price", { dir: "ltr", inputMode: "decimal" })}
              {field("turnaround_hours", "lis_turnaround", { type: "number", min: 1 })}
              {field("delta_percent", "lis_delta_percent", { dir: "ltr", inputMode: "decimal" })}
              {field("delta_days", "lis_delta_days", { type: "number", min: 1 })}
              <div className="flex items-center gap-3 pt-6">
                <Switch
                  id="lt-autoverify"
                  checked={form.autoverify}
                  onCheckedChange={(v) => setForm({ ...form, autoverify: v })}
                />
                <Label htmlFor="lt-autoverify">{t("lis_autoverify")}</Label>
              </div>
              <div className="flex items-center gap-3 pt-6">
                <Switch
                  id="lt-active"
                  checked={form.active}
                  onCheckedChange={(v) => setForm({ ...form, active: v })}
                />
                <Label htmlFor="lt-active">{t("lis_active")}</Label>
              </div>
              <p className="text-xs text-muted-foreground sm:col-span-2">{t("lis_ref_hint")}</p>
              {form.id && <RangesEditor testId={form.id} />}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />} {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

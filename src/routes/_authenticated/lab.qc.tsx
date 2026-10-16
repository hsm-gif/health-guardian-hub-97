import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Activity, Loader2, MessageSquarePlus, Pencil, Plus } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { LabPicker } from "@/components/lab/LabPicker";
import { LeveyJennings } from "@/components/lab/LeveyJennings";
import { useMyLabs } from "@/hooks/use-my-labs";
import { supabase } from "@/integrations/supabase/client";
import { fmt, useI18n } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import { recordQcResult } from "@/lib/lab-qc.functions";
import { stats } from "@/lib/lab/qc";
import { testName } from "@/lib/lab/names";
import type { LabTest } from "@/lib/lab/types";

export const Route = createFileRoute("/_authenticated/lab/qc")({
  component: QcPage,
});

type Material = {
  id: string;
  test_id: string;
  analyzer_id: string | null;
  name: string;
  level: string;
  lot: string;
  target_mean: number;
  target_sd: number;
  unit: string | null;
  expires_on: string | null;
  qc_code: string | null;
  active: boolean;
};

type QcResult = {
  id: string;
  value: number;
  z: number;
  status: "accepted" | "warning" | "rejected";
  rules: string[];
  source: string;
  measured_at: string;
  comment: string | null;
};

type Form = {
  id?: string;
  test_id: string;
  analyzer_id: string;
  name: string;
  level: string;
  lot: string;
  target_mean: string;
  target_sd: string;
  unit: string;
  expires_on: string;
  qc_code: string;
  active: boolean;
};

const EMPTY: Form = {
  test_id: "",
  analyzer_id: "none",
  name: "",
  level: "1",
  lot: "",
  target_mean: "",
  target_sd: "",
  unit: "",
  expires_on: "",
  qc_code: "",
  active: true,
};

const num = (s: string) => Number(s.replace(",", "."));

function QcPage() {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const recordFn = useServerFn(recordQcResult);
  const { labs, current, setCurrent, isLoading: labsLoading } = useMyLabs();
  const labId = current?.id;
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [value, setValue] = useState("");
  const [review, setReview] = useState<{ id: string; text: string } | null>(null);

  const { data: tests = [] } = useQuery({
    queryKey: ["lab-tests", labId],
    enabled: !!labId,
    queryFn: async (): Promise<LabTest[]> => {
      const { data } = await supabase
        .from("lab_tests")
        .select("*")
        .eq("clinic_id", labId!)
        .order("code");
      return (data ?? []) as LabTest[];
    },
  });
  const { data: analyzers = [] } = useQuery({
    queryKey: ["qc-analyzers", labId],
    enabled: !!labId,
    queryFn: async () => {
      const { data } = await supabase
        .from("lab_analyzers")
        .select("id,name")
        .eq("clinic_id", labId!)
        .order("name");
      return (data ?? []) as { id: string; name: string }[];
    },
  });
  const { data: materials = [], isLoading } = useQuery({
    queryKey: ["qc-materials", labId],
    enabled: !!labId,
    queryFn: async (): Promise<Material[]> => {
      const { data } = await supabase
        .from("lab_qc_materials")
        .select("*")
        .eq("clinic_id", labId!)
        .order("name");
      return (data ?? []) as Material[];
    },
  });
  const material = materials.find((m) => m.id === selected) ?? materials[0] ?? null;
  const { data: results = [] } = useQuery({
    queryKey: ["qc-results", material?.id],
    enabled: !!material,
    refetchInterval: 20_000,
    queryFn: async (): Promise<QcResult[]> => {
      const { data } = await supabase
        .from("lab_qc_results")
        .select("id,value,z,status,rules,source,measured_at,comment")
        .eq("material_id", material!.id)
        .order("measured_at", { ascending: false })
        .limit(60);
      return (data ?? []) as QcResult[];
    },
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["qc-materials", labId] });
    qc.invalidateQueries({ queryKey: ["qc-results", material?.id] });
  };

  const saveMaterial = async () => {
    if (!form || !current) return;
    const mean = num(form.target_mean);
    const sd = num(form.target_sd);
    if (
      !form.test_id ||
      !form.name.trim() ||
      !form.lot.trim() ||
      !Number.isFinite(mean) ||
      !(sd > 0)
    ) {
      toast.error(t("qc_material_required"));
      return;
    }
    const row = {
      clinic_id: current.id,
      test_id: form.test_id,
      analyzer_id: form.analyzer_id === "none" ? null : form.analyzer_id,
      name: form.name.trim(),
      level: form.level.trim() || "1",
      lot: form.lot.trim(),
      target_mean: mean,
      target_sd: sd,
      unit: form.unit.trim() || null,
      expires_on: form.expires_on || null,
      qc_code: form.qc_code.trim() || null,
      active: form.active,
    };
    const { error } = form.id
      ? await supabase.from("lab_qc_materials").update(row).eq("id", form.id)
      : await supabase.from("lab_qc_materials").insert(row);
    if (error) {
      toast.error(error.code === "23505" ? t("qc_code_taken") : t("lis_test_save_error"));
      return;
    }
    setForm(null);
    refresh();
  };

  const addValue = async () => {
    if (!material) return;
    const v = num(value);
    if (!Number.isFinite(v)) {
      toast.error(t("lis_entry_required"));
      return;
    }
    try {
      const res = await recordFn({ data: { materialId: material.id, value: v } });
      if (res.status === "rejected")
        toast.error(`${t("qc_st_rejected")} : ${res.rules.join(", ")}`);
      else if (res.status === "warning") toast.warning(`${t("qc_st_warning")} : 1-2s`);
      else toast.success(t("qc_st_accepted"));
      setValue("");
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? t(e.message) : t("error"));
    }
  };

  const saveReview = async () => {
    if (!review) return;
    const { error } = await supabase.rpc("review_qc_result", {
      _id: review.id,
      _comment: review.text,
    });
    if (error) {
      toast.error(t(/lab_err_\w+/.exec(error.message)?.[0] ?? "error"));
      return;
    }
    setReview(null);
    refresh();
  };

  const s = stats(results.slice(0, 20).map((r) => Number(r.value)));
  const test = material ? tests.find((x) => x.id === material.test_id) : null;
  const expired =
    material?.expires_on && material.expires_on < new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Activity className="size-6 text-primary" /> {t("nav_lab_qc")}
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{t("qc_page_desc")}</p>
        </div>
        {current && (
          <Button
            onClick={() => setForm({ ...EMPTY, test_id: tests[0]?.id ?? "" })}
            disabled={!tests.length}
          >
            <Plus className="size-4" /> {t("qc_material_new")}
          </Button>
        )}
      </div>

      <LabPicker labs={labs} current={current} onChange={setCurrent} />

      {labsLoading || isLoading ? (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      ) : !current ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t("lis_no_lab")}
          </CardContent>
        </Card>
      ) : materials.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t("qc_empty")}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
          <ul className="space-y-2" aria-label={t("qc_materials")}>
            {materials.map((m) => {
              const tm = tests.find((x) => x.id === m.test_id);
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(m.id)}
                    aria-current={material?.id === m.id}
                    className={`w-full rounded-lg border p-3 text-start ${material?.id === m.id ? "border-primary bg-primary/5" : "hover:bg-muted"} ${m.active ? "" : "opacity-60"}`}
                  >
                    <p className="font-medium">
                      {tm?.code ?? "—"} · {m.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("qc_level")} {m.level} · {t("qc_lot")} {m.lot}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
          {material && (
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
                <div>
                  <CardTitle>
                    {test ? `${test.code} — ${testName(test, lang)}` : material.name} ·{" "}
                    {material.name}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground" dir="ltr">
                    {material.target_mean} ± {material.target_sd} {material.unit ?? ""}
                    {material.qc_code ? ` · ${material.qc_code}` : ""}
                  </p>
                  {expired && <Badge variant="destructive">{t("qc_expired")}</Badge>}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setForm({
                      id: material.id,
                      test_id: material.test_id,
                      analyzer_id: material.analyzer_id ?? "none",
                      name: material.name,
                      level: material.level,
                      lot: material.lot,
                      target_mean: String(material.target_mean),
                      target_sd: String(material.target_sd),
                      unit: material.unit ?? "",
                      expires_on: material.expires_on ?? "",
                      qc_code: material.qc_code ?? "",
                      active: material.active,
                    })
                  }
                >
                  <Pencil className="size-4" /> {t("edit")}
                </Button>
              </CardHeader>
              <CardContent className="space-y-4">
                {results.length > 0 ? (
                  <LeveyJennings
                    points={results}
                    mean={Number(material.target_mean)}
                    sd={Number(material.target_sd)}
                    unit={material.unit}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">{t("qc_no_results")}</p>
                )}
                {s && (
                  <p className="text-xs text-muted-foreground">
                    {fmt(t("qc_stats"), {
                      n: Math.min(results.length, 20),
                      mean: s.mean.toFixed(3),
                      sd: s.sd.toFixed(3),
                      cv: s.cv.toFixed(1),
                    })}
                  </p>
                )}
                <div className="flex flex-wrap items-end gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="qc-value">{t("qc_new_value")}</Label>
                    <Input
                      id="qc-value"
                      dir="ltr"
                      inputMode="decimal"
                      className="w-40"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                    />
                  </div>
                  <Button onClick={addValue} disabled={!material.active || !!expired}>
                    {t("save")}
                  </Button>
                </div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("bg_date")}</TableHead>
                        <TableHead>{t("res_value")}</TableHead>
                        <TableHead>z</TableHead>
                        <TableHead>{t("dash_status")}</TableHead>
                        <TableHead>{t("qc_action")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {results.slice(0, 20).map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="text-xs">
                            {formatDateTime(r.measured_at, lang)}
                          </TableCell>
                          <TableCell dir="ltr">{r.value}</TableCell>
                          <TableCell dir="ltr">{r.z}</TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                r.status === "rejected"
                                  ? "destructive"
                                  : r.status === "warning"
                                    ? "secondary"
                                    : "outline"
                              }
                            >
                              {t(`qc_st_${r.status}`)}
                            </Badge>{" "}
                            <span className="text-xs" dir="ltr">
                              {r.rules.join(", ")}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs">
                            {r.comment ??
                              (r.status !== "accepted" && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setReview({ id: r.id, text: "" })}
                                >
                                  <MessageSquarePlus className="size-4" /> {t("qc_add_action")}
                                </Button>
                              ))}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? t("qc_material_edit") : t("qc_material_new")}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="qm-test">{t("lis_test_name")}</Label>
                <Select
                  value={form.test_id}
                  onValueChange={(v) => setForm({ ...form, test_id: v })}
                >
                  <SelectTrigger id="qm-test">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {tests.map((x) => (
                      <SelectItem key={x.id} value={x.id}>
                        {x.code} — {testName(x, lang)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="qm-name">{t("qc_material_name")}</Label>
                <Input
                  id="qm-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="qm-analyzer">{t("qc_analyzer")}</Label>
                <Select
                  value={form.analyzer_id}
                  onValueChange={(v) => setForm({ ...form, analyzer_id: v })}
                >
                  <SelectTrigger id="qm-analyzer">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("qc_any_analyzer")}</SelectItem>
                    {analyzers.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {(
                [
                  ["level", "qc_level"],
                  ["lot", "qc_lot"],
                  ["target_mean", "qc_target_mean"],
                  ["target_sd", "qc_target_sd"],
                  ["unit", "lis_unit"],
                  ["qc_code", "qc_code"],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <Label htmlFor={`qm-${key}`}>{t(label)}</Label>
                  <Input
                    id={`qm-${key}`}
                    dir="ltr"
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  />
                </div>
              ))}
              <div className="space-y-1">
                <Label htmlFor="qm-exp">{t("qc_expires")}</Label>
                <Input
                  id="qm-exp"
                  type="date"
                  value={form.expires_on}
                  onChange={(e) => setForm({ ...form, expires_on: e.target.value })}
                />
              </div>
              <div className="flex items-center gap-3 pt-6">
                <Switch
                  id="qm-active"
                  checked={form.active}
                  onCheckedChange={(v) => setForm({ ...form, active: v })}
                />
                <Label htmlFor="qm-active">{t("lis_active")}</Label>
              </div>
              <p className="text-xs text-muted-foreground sm:col-span-2">{t("qc_code_hint")}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={saveMaterial}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!review} onOpenChange={(o) => !o && setReview(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("qc_add_action")}</DialogTitle>
          </DialogHeader>
          <Label htmlFor="qc-review">{t("qc_action_desc")}</Label>
          <Textarea
            id="qc-review"
            value={review?.text ?? ""}
            onChange={(e) => setReview((r) => (r ? { ...r, text: e.target.value } : r))}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setReview(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={saveReview}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Microscope, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LabPicker } from "@/components/lab/LabPicker";
import { MicroDialog, type MicroSample } from "@/components/lab/MicroDialog";
import { useMyLabs } from "@/hooks/use-my-labs";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { ANTIBIOTIC_SUGGESTIONS, type AstMethod, type Breakpoint } from "@/lib/lab/micro";
import type { LabPrinter } from "@/lib/lab/print-jobs";

export const Route = createFileRoute("/_authenticated/lab/microbiology")({
  component: MicrobiologyPage,
});

type Row = Breakpoint & { id: string; source: string | null };
type Bench = { sample: MicroSample; culture_status: string; updated_at: string };

const EMPTY = {
  organism_group: "",
  antibiotic: "",
  method: "disk" as AstMethod,
  s: "",
  r: "",
  source: "",
};
const num = (s: string) => Number(s.replace(",", "."));

function MicrobiologyPage() {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const { labs, current, setCurrent, isLoading: labsLoading } = useMyLabs();
  const labId = current?.id;
  const [form, setForm] = useState(EMPTY);
  const [open, setOpen] = useState<MicroSample | null>(null);

  const { data: bench = [], isLoading } = useQuery({
    queryKey: ["micro-bench", labId],
    enabled: !!labId,
    queryFn: async (): Promise<Bench[]> => {
      const { data: samples } = await supabase
        .from("lab_samples")
        .select("id,sample_code,patient_name,clinic_id,collected_at,status")
        .eq("clinic_id", labId!)
        .neq("status", "validated")
        .order("created_at", { ascending: false })
        .limit(300);
      const ids = (samples ?? []).map((s) => s.id);
      if (!ids.length) return [];
      const { data: reports } = await supabase
        .from("lab_micro_reports")
        .select("sample_id,culture_status,updated_at")
        .in("sample_id", ids)
        .order("updated_at", { ascending: false });
      return (reports ?? []).flatMap((r) => {
        const sample = (samples ?? []).find((s) => s.id === r.sample_id);
        return sample
          ? [{ sample, culture_status: r.culture_status, updated_at: r.updated_at }]
          : [];
      });
    },
  });
  const { data: breakpoints = [] } = useQuery({
    queryKey: ["micro-breakpoints", labId],
    enabled: !!labId,
    queryFn: async (): Promise<Row[]> => {
      const { data } = await supabase
        .from("lab_micro_breakpoints")
        .select("id,organism_group,antibiotic,method,s_breakpoint,r_breakpoint,source")
        .eq("clinic_id", labId!)
        .order("organism_group")
        .order("antibiotic");
      return (data ?? []) as Row[];
    },
  });
  const { data: printers = [] } = useQuery({
    queryKey: ["lab-printers", labId],
    enabled: !!labId,
    queryFn: async (): Promise<LabPrinter[]> => {
      const { data } = await supabase
        .from("lab_printers")
        .select("*")
        .eq("clinic_id", labId!)
        .eq("active", true);
      return (data ?? []) as LabPrinter[];
    },
  });

  const addBreakpoint = async () => {
    const s = num(form.s);
    const r = num(form.r);
    const ok =
      form.organism_group.trim() &&
      form.antibiotic.trim() &&
      form.s.trim() &&
      form.r.trim() &&
      Number.isFinite(s) &&
      Number.isFinite(r) &&
      (form.method === "mic" ? s <= r : s >= r);
    if (!ok || !labId) {
      toast.error(t("micro_bp_invalid"));
      return;
    }
    const { error } = await supabase.from("lab_micro_breakpoints").insert({
      clinic_id: labId,
      organism_group: form.organism_group.trim(),
      antibiotic: form.antibiotic.trim(),
      method: form.method,
      s_breakpoint: s,
      r_breakpoint: r,
      source: form.source.trim() || null,
    });
    if (error) {
      toast.error(error.code === "23505" ? t("micro_bp_taken") : t("lis_test_save_error"));
      return;
    }
    setForm({
      ...EMPTY,
      organism_group: form.organism_group,
      method: form.method,
      source: form.source,
    });
    qc.invalidateQueries({ queryKey: ["micro-breakpoints", labId] });
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("lab_micro_breakpoints").delete().eq("id", id);
    if (error) toast.error(t("lis_test_save_error"));
    qc.invalidateQueries({ queryKey: ["micro-breakpoints", labId] });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Microscope className="size-6 text-primary" /> {t("nav_lab_micro")}
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("micro_page_desc")}</p>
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
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{t("micro_bench")}</CardTitle>
            </CardHeader>
            <CardContent>
              {bench.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("micro_bench_empty")}</p>
              ) : (
                <ul className="divide-y">
                  {bench.map((b) => (
                    <li
                      key={b.sample.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <div>
                        <span className="font-mono text-xs">{b.sample.sample_code}</span> —{" "}
                        {b.sample.patient_name}
                        <div className="text-xs text-muted-foreground">
                          {formatDate(b.sample.collected_at, lang)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={b.culture_status === "positive" ? "destructive" : "secondary"}
                        >
                          {t(`micro_cs_${b.culture_status}`)}
                        </Badge>
                        <Button size="sm" variant="outline" onClick={() => setOpen(b.sample)}>
                          {t("micro_open")}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{t("micro_breakpoints")}</CardTitle>
              <p className="text-sm text-muted-foreground">{t("micro_breakpoints_desc")}</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <datalist id="bp-antibiotics">
                {ANTIBIOTIC_SUGGESTIONS.map((o) => (
                  <option key={o} value={o} />
                ))}
              </datalist>
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_8rem_6rem_6rem_1fr_auto] sm:items-end">
                <div className="space-y-1">
                  <Label htmlFor="bp-org">{t("micro_bp_group")}</Label>
                  <Input
                    id="bp-org"
                    dir="ltr"
                    value={form.organism_group}
                    onChange={(e) => setForm({ ...form, organism_group: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bp-ab">{t("micro_antibiotic")}</Label>
                  <Input
                    id="bp-ab"
                    list="bp-antibiotics"
                    value={form.antibiotic}
                    onChange={(e) => setForm({ ...form, antibiotic: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bp-method">{t("micro_method")}</Label>
                  <Select
                    value={form.method}
                    onValueChange={(v) => setForm({ ...form, method: v as AstMethod })}
                  >
                    <SelectTrigger id="bp-method">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="disk">{t("micro_method_disk")}</SelectItem>
                      <SelectItem value="mic">{t("micro_method_mic")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bp-s">{t("micro_bp_s")}</Label>
                  <Input
                    id="bp-s"
                    dir="ltr"
                    inputMode="decimal"
                    value={form.s}
                    onChange={(e) => setForm({ ...form, s: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bp-r">{t("micro_bp_r")}</Label>
                  <Input
                    id="bp-r"
                    dir="ltr"
                    inputMode="decimal"
                    value={form.r}
                    onChange={(e) => setForm({ ...form, r: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bp-src">{t("micro_bp_source")}</Label>
                  <Input
                    id="bp-src"
                    value={form.source}
                    onChange={(e) => setForm({ ...form, source: e.target.value })}
                  />
                </div>
                <Button onClick={addBreakpoint}>
                  <Plus className="size-4" /> {t("micro_bp_add")}
                </Button>
              </div>
              {breakpoints.length > 0 && (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("micro_bp_group")}</TableHead>
                        <TableHead>{t("micro_antibiotic")}</TableHead>
                        <TableHead>{t("micro_method")}</TableHead>
                        <TableHead>{t("micro_bp_s")}</TableHead>
                        <TableHead>{t("micro_bp_r")}</TableHead>
                        <TableHead>{t("micro_bp_source")}</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {breakpoints.map((b) => (
                        <TableRow key={b.id}>
                          <TableCell dir="ltr" className="italic">
                            {b.organism_group}
                          </TableCell>
                          <TableCell>{b.antibiotic}</TableCell>
                          <TableCell>{t(`micro_method_${b.method}`)}</TableCell>
                          <TableCell dir="ltr">
                            {b.method === "mic" ? "≤ " : "≥ "}
                            {b.s_breakpoint}
                          </TableCell>
                          <TableCell dir="ltr">
                            {b.method === "mic" ? "> " : "< "}
                            {b.r_breakpoint}
                          </TableCell>
                          <TableCell className="text-xs">{b.source}</TableCell>
                          <TableCell className="text-end">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => remove(b.id)}
                              aria-label={t("micro_bp_delete")}
                              title={t("micro_bp_delete")}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
      {open && (
        <MicroDialog
          sample={open}
          printers={printers}
          onClose={() => {
            setOpen(null);
            qc.invalidateQueries({ queryKey: ["micro-bench", labId] });
          }}
        />
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { Loader2, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { fetchLabLetterhead } from "@/hooks/use-letterhead";
import { pickPrinter, printHtml, type LabPrinter } from "@/lib/lab/print-jobs";
import {
  ANTIBIOTIC_SUGGESTIONS,
  ORGANISM_SUGGESTIONS,
  findBreakpoint,
  interpret,
  loadMicroReport,
  microReportHtml,
  type AstMethod,
  type Breakpoint,
  type Interpretation,
  type MicroReport,
} from "@/lib/lab/micro";

export type MicroSample = {
  id: string;
  sample_code: string;
  patient_name: string;
  clinic_id: string | null;
  collected_at: string;
  status: string;
};

type AstRow = {
  antibiotic: string;
  method: AstMethod;
  measure: string;
  interpretation: Interpretation | "";
};
type IsolateForm = { organism: string; quantity: string; comment: string; ast: AstRow[] };

const CULTURE = ["pending", "negative", "positive", "contaminated"] as const;
const EMPTY: MicroReport = {
  specimen: "",
  macroscopy: "",
  microscopy: "",
  culture_status: "pending",
  culture: "",
  conclusion: "",
};

/**
 * Microbiology report of a sample (L9): examination, culture, isolated
 * organisms and their antibiogram. S / I / R is read from the lab's
 * breakpoints when one matches, otherwise chosen by hand. Read-only once the
 * sample is signed.
 */
export function MicroDialog({
  sample,
  printers,
  onClose,
}: {
  sample: MicroSample;
  printers: LabPrinter[];
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const locked = sample.status === "validated";
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [report, setReport] = useState<MicroReport>(EMPTY);
  const [isolates, setIsolates] = useState<IsolateForm[]>([]);
  const [breakpoints, setBreakpoints] = useState<Breakpoint[]>([]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [micro, { data: bps }] = await Promise.all([
        loadMicroReport(supabase, sample.id),
        sample.clinic_id
          ? supabase
              .from("lab_micro_breakpoints")
              .select("organism_group,antibiotic,method,s_breakpoint,r_breakpoint")
              .eq("clinic_id", sample.clinic_id)
          : Promise.resolve({ data: [] }),
      ]);
      if (!alive) return;
      setBreakpoints((bps ?? []) as Breakpoint[]);
      if (micro) {
        setReport(micro.report);
        setIsolates(
          micro.isolates.map((i) => ({
            organism: i.organism,
            quantity: i.quantity ?? "",
            comment: i.comment ?? "",
            ast: i.susceptibilities.map((s) => ({
              antibiotic: s.antibiotic,
              method: s.method,
              measure: s.measure === null ? "" : String(s.measure),
              interpretation: s.interpretation,
            })),
          })),
        );
      }
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [sample.id, sample.clinic_id]);

  const field = (key: keyof MicroReport) => (report[key] as string | null) ?? "";

  const setIsolate = (i: number, patch: Partial<IsolateForm>) =>
    setIsolates((list) => list.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  // Reads S / I / R from the breakpoints when the measure and a breakpoint are known.
  const setAst = (i: number, k: number, patch: Partial<AstRow>) =>
    setIsolates((list) =>
      list.map((x, j) => {
        if (j !== i) return x;
        const ast = x.ast.map((row, m) => {
          if (m !== k) return row;
          const next = { ...row, ...patch };
          const measure = Number(next.measure.replace(",", "."));
          if (!("interpretation" in patch) && next.measure.trim() && Number.isFinite(measure)) {
            const bp = findBreakpoint(breakpoints, x.organism, next.antibiotic, next.method);
            if (bp) next.interpretation = interpret(next.method, measure, bp);
          }
          return next;
        });
        return { ...x, ast };
      }),
    );

  const save = async () => {
    if (
      isolates.some(
        (i) => !i.organism.trim() || i.ast.some((a) => !a.antibiotic.trim() || !a.interpretation),
      )
    ) {
      toast.error(t("micro_incomplete"));
      return;
    }
    setSaving(true);
    try {
      const { data: saved, error } = await supabase
        .from("lab_micro_reports")
        .upsert(
          {
            sample_id: sample.id,
            specimen: field("specimen").trim() || null,
            macroscopy: field("macroscopy").trim() || null,
            microscopy: field("microscopy").trim() || null,
            culture_status: report.culture_status,
            culture: field("culture").trim() || null,
            conclusion: field("conclusion").trim() || null,
          },
          { onConflict: "sample_id" },
        )
        .select("id")
        .single();
      if (error || !saved) throw new Error(error?.message);
      // The isolates are rewritten as a whole (their antibiograms follow by cascade).
      const del = await supabase.from("lab_micro_isolates").delete().eq("report_id", saved.id);
      if (del.error) throw new Error(del.error.message);
      for (const [n, iso] of isolates.entries()) {
        const { data: row, error: e1 } = await supabase
          .from("lab_micro_isolates")
          .insert({
            report_id: saved.id,
            sample_id: sample.id,
            position: n + 1,
            organism: iso.organism.trim(),
            quantity: iso.quantity.trim() || null,
            comment: iso.comment.trim() || null,
          })
          .select("id")
          .single();
        if (e1 || !row) throw new Error(e1?.message);
        if (iso.ast.length) {
          const { error: e2 } = await supabase.from("lab_micro_susceptibilities").insert(
            iso.ast.map((a) => ({
              isolate_id: row.id,
              sample_id: sample.id,
              antibiotic: a.antibiotic.trim(),
              method: a.method,
              measure: a.measure.trim() ? Number(a.measure.replace(",", ".")) : null,
              interpretation: a.interpretation as Interpretation,
            })),
          );
          if (e2) throw new Error(e2.message);
        }
      }
      toast.success(t("micro_saved"));
    } catch (e) {
      const key = /lab_err_\w+/.exec(e instanceof Error ? e.message : "")?.[0];
      toast.error(key ? t(key) : t("micro_save_error"));
    } finally {
      setSaving(false);
    }
  };

  const print = async () => {
    const micro = await loadMicroReport(supabase, sample.id);
    if (!micro) {
      toast.error(t("micro_save_first"));
      return;
    }
    const html = microReportHtml(
      {
        patient: sample.patient_name,
        sampleCode: sample.sample_code,
        date: formatDate(sample.collected_at, lang),
        report: micro.report,
        isolates: micro.isolates,
        statusLabel: t(`micro_cs_${micro.report.culture_status}`),
      },
      {
        title: t("micro_report_title"),
        patient: t("patient_name"),
        sample: t("micro_sample"),
        date: t("bg_date"),
        specimen: t("micro_specimen"),
        macroscopy: t("micro_macroscopy"),
        microscopy: t("micro_microscopy"),
        culture: t("micro_culture"),
        culture_status: t("micro_culture_status"),
        conclusion: t("micro_conclusion"),
        isolate: t("micro_isolate"),
        quantity: t("micro_quantity"),
        antibiotic: t("micro_antibiotic"),
        legend: t("micro_legend"),
        validate_note: locked ? t("micro_signed_note") : t("micro_unsigned_note"),
      },
      lang,
      await fetchLabLetterhead(sample.clinic_id),
    );
    const printer = pickPrinter(printers, "document");
    const res = await printHtml(printer, "document", html);
    if (res.queued && printer)
      toast.success(t("lis_print_sent").replace("{printer}", printer.name));
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {t("micro_title")} — <span className="font-mono">{sample.sample_code}</span>
          </DialogTitle>
        </DialogHeader>
        {loading ? (
          <Loader2 className="mx-auto size-6 animate-spin" />
        ) : (
          <fieldset disabled={locked || saving} className="space-y-4">
            {locked && <Badge variant="outline">{t("micro_locked")}</Badge>}
            <datalist id="micro-organisms">
              {ORGANISM_SUGGESTIONS.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
            <datalist id="micro-antibiotics">
              {ANTIBIOTIC_SUGGESTIONS.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="mi-specimen">{t("micro_specimen")}</Label>
                <Input
                  id="mi-specimen"
                  value={field("specimen")}
                  onChange={(e) => setReport({ ...report, specimen: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mi-status">{t("micro_culture_status")}</Label>
                <Select
                  value={report.culture_status}
                  onValueChange={(v) =>
                    setReport({ ...report, culture_status: v as MicroReport["culture_status"] })
                  }
                >
                  <SelectTrigger id="mi-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CULTURE.map((c) => (
                      <SelectItem key={c} value={c}>
                        {t(`micro_cs_${c}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {(["macroscopy", "microscopy", "culture", "conclusion"] as const).map((k) => (
                <div key={k} className="space-y-1">
                  <Label htmlFor={`mi-${k}`}>{t(`micro_${k}`)}</Label>
                  <Textarea
                    id={`mi-${k}`}
                    rows={3}
                    value={field(k)}
                    onChange={(e) => setReport({ ...report, [k]: e.target.value })}
                  />
                </div>
              ))}
            </div>

            {isolates.map((iso, i) => (
              <section
                key={i}
                className="space-y-3 rounded-md border p-3"
                aria-label={`${t("micro_isolate")} ${i + 1}`}
              >
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-56 flex-1 space-y-1">
                    <Label htmlFor={`mi-org-${i}`}>
                      {t("micro_isolate")} {i + 1}
                    </Label>
                    <Input
                      id={`mi-org-${i}`}
                      dir="ltr"
                      list="micro-organisms"
                      value={iso.organism}
                      onChange={(e) => setIsolate(i, { organism: e.target.value })}
                    />
                  </div>
                  <div className="w-40 space-y-1">
                    <Label htmlFor={`mi-qty-${i}`}>{t("micro_quantity")}</Label>
                    <Input
                      id={`mi-qty-${i}`}
                      dir="ltr"
                      value={iso.quantity}
                      onChange={(e) => setIsolate(i, { quantity: e.target.value })}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("micro_remove_isolate")}
                    title={t("micro_remove_isolate")}
                    onClick={() => setIsolates((l) => l.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <Input
                  aria-label={t("micro_comment")}
                  placeholder={t("micro_comment")}
                  value={iso.comment}
                  onChange={(e) => setIsolate(i, { comment: e.target.value })}
                />
                <div className="space-y-2">
                  <p className="text-sm font-medium">{t("micro_antibiogram")}</p>
                  {iso.ast.map((a, k) => (
                    <div key={k} className="flex flex-wrap items-center gap-2">
                      <Input
                        className="min-w-48 flex-1"
                        list="micro-antibiotics"
                        aria-label={t("micro_antibiotic")}
                        placeholder={t("micro_antibiotic")}
                        value={a.antibiotic}
                        onChange={(e) => setAst(i, k, { antibiotic: e.target.value })}
                      />
                      <Select
                        value={a.method}
                        onValueChange={(v) => setAst(i, k, { method: v as AstMethod })}
                      >
                        <SelectTrigger className="w-36" aria-label={t("micro_method")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="disk">{t("micro_method_disk")}</SelectItem>
                          <SelectItem value="mic">{t("micro_method_mic")}</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input
                        className="w-24"
                        dir="ltr"
                        inputMode="decimal"
                        aria-label={a.method === "mic" ? t("micro_mic") : t("micro_zone")}
                        placeholder={a.method === "mic" ? "mg/L" : "mm"}
                        value={a.measure}
                        onChange={(e) => setAst(i, k, { measure: e.target.value })}
                      />
                      <Select
                        value={a.interpretation || "none"}
                        onValueChange={(v) =>
                          setAst(i, k, {
                            interpretation: v === "none" ? "" : (v as Interpretation),
                          })
                        }
                      >
                        <SelectTrigger className="w-24" aria-label={t("micro_interpretation")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">—</SelectItem>
                          <SelectItem value="S">S</SelectItem>
                          <SelectItem value="I">I</SelectItem>
                          <SelectItem value="R">R</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t("micro_remove_antibiotic")}
                        title={t("micro_remove_antibiotic")}
                        onClick={() => setIsolate(i, { ast: iso.ast.filter((_, m) => m !== k) })}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setIsolate(i, {
                        ast: [
                          ...iso.ast,
                          { antibiotic: "", method: "disk", measure: "", interpretation: "" },
                        ],
                      })
                    }
                  >
                    <Plus className="size-4" /> {t("micro_add_antibiotic")}
                  </Button>
                </div>
              </section>
            ))}
            {isolates.length < 9 && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setIsolates((l) => [...l, { organism: "", quantity: "", comment: "", ast: [] }])
                }
              >
                <Plus className="size-4" /> {t("micro_add_isolate")}
              </Button>
            )}
            <p className="text-xs text-muted-foreground">{t("micro_breakpoints_hint")}</p>
          </fieldset>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={print} disabled={loading}>
            <Printer className="size-4" /> {t("micro_print")}
          </Button>
          {!locked && (
            <Button onClick={save} disabled={saving || loading}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {t("save")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

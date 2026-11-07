import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Plus, Syringe, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import {
  VACCINE_CALENDAR_VERSION,
  vaccinationStatus,
  vaccinationSummary,
  type DoseStatus,
} from "@/lib/vaccination-schedule";
import { ContentValidation } from "@/components/common/ContentValidation";
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// É5 / 3.8 — Vaccination record against the Algerian national calendar
// (public.vaccine_calendar). Written by the treating doctor; read by doctors
// the record is shared with and by the patient (readOnly).

const STATUS_STYLE: Record<DoseStatus, string> = {
  // Text in the foreground colour: green text on its own tint stays under 4.5:1.
  done: "bg-success/15 text-foreground border-success/40",
  overdue: "bg-destructive/10 text-destructive border-destructive/30",
  due_soon: "bg-warning/15 text-warning-ink border-warning/30",
  upcoming: "bg-muted text-muted-foreground",
  not_recorded: "bg-muted text-muted-foreground",
};

type CalendarRow = {
  code: string;
  sort: number;
  age_months: number;
  vaccine: string;
  name_fr: string;
  name_ar: string;
  name_en: string;
  repeat_months: number | null;
  source: string;
};

const today = () => new Date().toISOString().slice(0, 10);

export function VaccinationsTab({
  patientId,
  birthDate,
  readOnly = false,
}: {
  patientId: string;
  birthDate: string | null;
  readOnly?: boolean;
}) {
  const { t, lang } = useI18n();
  const { isDoctor } = useAuth();
  const qc = useQueryClient();
  // Dose being recorded: a calendar dose, or "other" for a vaccine outside the calendar.
  const [recording, setRecording] = useState<CalendarRow | "other" | null>(null);
  const [form, setForm] = useState({ vaccine: "", date: today(), lot: "", notes: "" });

  const { data: calendar = [] } = useQuery({
    queryKey: ["vaccine-calendar"],
    staleTime: 60 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("vaccine_calendar").select("*").order("sort");
      if (error) throw error;
      return (data ?? []) as CalendarRow[];
    },
  });
  const { data: given = [] } = useQuery({
    queryKey: ["vaccinations", patientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vaccinations")
        .select("id, calendar_code, vaccine, administered_on, lot_number, notes")
        .eq("patient_id", patientId)
        .order("administered_on", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const nameOf = (c: CalendarRow) =>
    lang === "ar" ? c.name_ar : lang === "en" ? c.name_en : c.name_fr;
  const ageLabel = (months: number) =>
    months === 0
      ? t("vac_age_birth")
      : months < 24
        ? fmt(t("vac_age_months"), { n: months })
        : fmt(t("vac_age_years"), { n: Math.floor(months / 12) });

  const rows = birthDate ? vaccinationStatus(calendar, birthDate, given, today()) : [];
  const summary = vaccinationSummary(rows);
  const others = given.filter((g) => !g.calendar_code);

  const open = (target: CalendarRow | "other") => {
    setForm({
      vaccine: target === "other" ? "" : target.vaccine,
      date: today(),
      lot: "",
      notes: "",
    });
    setRecording(target);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recording || !form.vaccine.trim() || !form.date) return;
    const { error } = await supabase.from("vaccinations").insert({
      patient_id: patientId,
      calendar_code: recording === "other" ? null : recording.code,
      vaccine: form.vaccine.trim(),
      administered_on: form.date,
      lot_number: form.lot.trim() || null,
      notes: form.notes.trim() || null,
    });
    if (error) return toast.error(error.message);
    toast.success(t("saved"));
    setRecording(null);
    qc.invalidateQueries({ queryKey: ["vaccinations", patientId] });
  };

  const remove = async (id: string) => {
    if (!confirm(t("confirm_delete"))) return;
    const { error } = await supabase.from("vaccinations").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["vaccinations", patientId] });
  };

  const givenId = (code: string) => given.find((g) => g.calendar_code === code)?.id;

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2 text-sm">
          <Badge variant="outline" className={STATUS_STYLE.done}>
            {fmt(t("vac_sum_done"), { n: summary.done })}
          </Badge>
          {summary.overdue > 0 && (
            <Badge variant="outline" className={STATUS_STYLE.overdue}>
              {fmt(t("vac_sum_overdue"), { n: summary.overdue })}
            </Badge>
          )}
          {summary.dueSoon > 0 && (
            <Badge variant="outline" className={STATUS_STYLE.due_soon}>
              {fmt(t("vac_sum_due_soon"), { n: summary.dueSoon })}
            </Badge>
          )}
        </div>
        {!readOnly && (
          <Button size="sm" variant="outline" onClick={() => open("other")}>
            <Plus className="h-4 w-4" /> {t("vac_other")}
          </Button>
        )}
      </div>

      {!birthDate && (
        <p className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">
          {t("vac_no_birth_date")}
        </p>
      )}

      {rows.length > 0 && (
        <Card className="divide-y">
          {rows.map(({ dose, status, dueOn, givenOn }) => (
            <div key={dose.code} className="flex flex-wrap items-center gap-3 p-3 text-sm">
              <div className="w-20 shrink-0 font-medium text-muted-foreground">
                {ageLabel(dose.age_months)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{nameOf(dose)}</p>
                <p className="text-xs text-muted-foreground">
                  {dose.vaccine} ·{" "}
                  {givenOn
                    ? fmt(t("vac_given_on"), { date: formatDate(givenOn, lang) })
                    : fmt(t("vac_due_on"), { date: formatDate(dueOn, lang) })}
                  {dose.repeat_months && givenOn
                    ? ` · ${fmt(t("vac_next_on"), { date: formatDate(dueOn, lang) })}`
                    : ""}
                </p>
              </div>
              <Badge variant="outline" className={STATUS_STYLE[status]}>
                {t(`vac_status_${status}`)}
              </Badge>
              {!readOnly && (status !== "done" || dose.repeat_months) && (
                <Button size="sm" variant="ghost" onClick={() => open(dose)}>
                  <Syringe className="h-4 w-4" /> {t("vac_record")}
                </Button>
              )}
              {!readOnly && status === "done" && givenId(dose.code) && (
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => remove(givenId(dose.code)!)}
                  aria-label={t("delete")}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
          ))}
        </Card>
      )}

      {others.length > 0 && (
        <Card className="divide-y">
          <p className="p-3 text-sm font-semibold">{t("vac_other_list")}</p>
          {others.map((o) => (
            <div key={o.id} className="flex items-center gap-3 p-3 text-sm">
              <CheckCircle2 className="h-4 w-4 text-success" />
              <div className="flex-1">
                <p className="font-medium">{o.vaccine}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(o.administered_on, lang)}
                  {o.lot_number ? ` · ${t("vac_lot")} ${o.lot_number}` : ""}
                </p>
              </div>
              {!readOnly && (
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => remove(o.id)}
                  aria-label={t("delete")}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
          ))}
        </Card>
      )}

      <p className="text-xs text-muted-foreground">{t("vac_source")}</p>
      <ContentValidation
        contentKey="vaccine_calendar"
        version={VACCINE_CALENDAR_VERSION}
        canValidate={isDoctor && !readOnly}
        validatorKey="doctor"
      />

      <Dialog open={recording !== null} onOpenChange={(o) => !o && setRecording(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {recording && recording !== "other" ? nameOf(recording) : t("vac_other")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={save} className="space-y-3">
            <div>
              <Label htmlFor="vac-name">{t("vac_vaccine")}</Label>
              <Input
                id="vac-name"
                required
                value={form.vaccine}
                onChange={(e) => setForm({ ...form, vaccine: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="vac-date">{t("vac_date")}</Label>
              <Input
                id="vac-date"
                type="date"
                required
                max={today()}
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="vac-lot">{t("vac_lot")}</Label>
              <Input
                id="vac-lot"
                value={form.lot}
                onChange={(e) => setForm({ ...form, lot: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="vac-notes">{t("notes")}</Label>
              <Input
                id="vac-notes"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRecording(null)}>
                {t("cancel")}
              </Button>
              <Button type="submit">{t("save")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Plus, Trash2, Pill } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { Lock } from "lucide-react";
import { DiagnosisCombobox } from "@/components/epi/DiagnosisCombobox";
import { MedicationCombobox } from "@/components/epi/MedicationCombobox";
import { useInteractionCheck } from "@/components/patients/PrescriptionAlerts";
import { ConsultationTemplatePicker } from "@/components/patients/ConsultationTemplatePicker";
import { applyTemplate } from "@/lib/consultation-templates";

export function VisitsTab({
  patientId,
  doctorId,
  autoOpen,
  readOnly = false,
}: {
  patientId: string;
  doctorId: string;
  autoOpen?: boolean;
  /** Record shared by another doctor: read only. */
  readOnly?: boolean;
}) {
  const { t, lang } = useI18n();
  const { isDoctor } = useAuth();
  const qc = useQueryClient();
  const checkInteractions = useInteractionCheck(patientId);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (autoOpen) setOpen(true);
  }, [autoOpen]);
  const [symptoms, setSymptoms] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [diseaseId, setDiseaseId] = useState("");
  const [diseaseLabel, setDiseaseLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [confidentialNote, setConfidentialNote] = useState("");
  const [meds, setMeds] = useState<
    {
      medication: string;
      medication_id: string;
      dosage: string;
      frequency: string;
      duration: string;
    }[]
  >([]);

  const { data: diseaseList = [] } = useQuery({
    queryKey: ["std-diseases"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("standard_diseases")
        .select("id, icd10_code, name_fr")
        .order("name_fr");
      if (error) throw error;
      return data;
    },
    staleTime: 5 * 60_000,
  });

  const { data = [] } = useQuery({
    queryKey: ["visits", patientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("visits")
        .select("*, prescriptions(*)")
        .eq("patient_id", patientId)
        .order("visit_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Confidential notes live in visit_private_notes: the database returns only
  // the ones the signed-in doctor wrote (migration 20261016140000).
  const visitIds = (data as { id: string }[]).map((v) => v.id);
  const { data: privateNotes } = useQuery({
    queryKey: ["visit-private-notes", patientId, visitIds.join()],
    enabled: isDoctor && visitIds.length > 0,
    queryFn: async () => {
      const { data: rows } = await supabase
        .from("visit_private_notes")
        .select("visit_id, note")
        .in("visit_id", visitIds);
      // Plain object: the query cache is persisted as JSON (src/router.tsx).
      return Object.fromEntries((rows ?? []).map((r) => [r.visit_id, r.note])) as Record<
        string,
        string
      >;
    },
  });

  const reset = () => {
    setSymptoms("");
    setDiagnosis("");
    setDiseaseId("");
    setDiseaseLabel("");
    setNotes("");
    setConfidentialNote("");
    setMeds([]);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data: visit, error } = await supabase
      .from("visits")
      .insert({
        patient_id: patientId,
        doctor_id: doctorId,
        symptoms,
        diagnosis: diseaseLabel || diagnosis,
        notes,
        confidential_note: confidentialNote || null,
      })
      .select()
      .single();
    if (error || !visit) {
      toast.error(error?.message ?? t("error"));
      return;
    }
    if (diseaseId) {
      await supabase.from("diagnoses").insert({
        visit_id: visit.id,
        disease_id: diseaseId,
        doctor_id: doctorId,
        patient_id: patientId,
        is_primary: true,
        notes: diagnosis || null,
      });
    }
    if (meds.length > 0) {
      const valid = meds.filter((m) => m.medication.trim() || m.medication_id);
      if (valid.length > 0) {
        const { data: created } = await supabase
          .from("prescriptions")
          .insert(
            valid.map((m) => ({
              medication: m.medication,
              dosage: m.dosage,
              frequency: m.frequency,
              duration: m.duration,
              visit_id: visit.id,
              patient_id: patientId,
              doctor_id: doctorId,
            })),
          )
          .select();
        const items = valid
          .map((m, i) =>
            m.medication_id
              ? {
                  visit_id: visit.id,
                  prescription_id: created?.[i]?.id ?? null,
                  medication_id: m.medication_id,
                  doctor_id: doctorId,
                  patient_id: patientId,
                  dosage: m.dosage || null,
                  frequency: m.frequency || null,
                }
              : null,
          )
          .filter(Boolean) as any[];
        if (items.length > 0) {
          await supabase.from("prescription_items").insert(items);
        }
      }
    }
    toast.success(t("saved"));
    if (meds.some((m) => m.medication.trim() || m.medication_id)) await checkInteractions(visit.id);
    setOpen(false);
    reset();
    qc.invalidateQueries({ queryKey: ["visits", patientId] });
    qc.invalidateQueries({ queryKey: ["prescriptions", patientId] });
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("confirm_delete"))) return;
    const { error } = await supabase.from("visits").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["visits", patientId] });
  };

  return (
    <div className="space-y-3 mt-4">
      {!readOnly && (
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> {t("add_visit")}
        </Button>
      )}

      {data.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground py-8">{t("no_visits")}</p>
      ) : (
        data.map((v) => (
          <Card key={v.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-muted-foreground">
                  {formatDateTime(v.visit_date, lang)}
                </p>
                {v.diagnosis && <p className="mt-2 font-semibold">{v.diagnosis}</p>}
                {v.symptoms && (
                  <p className="mt-1 text-sm">
                    <span className="text-muted-foreground">{t("symptoms")}:</span> {v.symptoms}
                  </p>
                )}
                {v.notes && <p className="mt-1 text-sm">{v.notes}</p>}
                {privateNotes?.[v.id] && isDoctor && (
                  <div className="mt-2 flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 p-2 text-sm">
                    <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-warning-ink" />
                    <div>
                      <p className="text-xs font-medium text-warning-ink">
                        {t("confidential_note")}
                      </p>
                      <p className="text-sm">{privateNotes?.[v.id]}</p>
                    </div>
                  </div>
                )}
                {v.prescriptions?.length > 0 && (
                  <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                    <Pill className="h-3 w-3" />
                    {v.prescriptions.length} {t("prescriptions")}
                  </div>
                )}
              </div>
              {!readOnly && (
                <Button
                  aria-label={t("delete")}
                  variant="ghost"
                  size="icon"
                  onClick={() => handleDelete(v.id)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
          </Card>
        ))
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("add_visit")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAdd} className="space-y-3">
            {isDoctor && (
              <ConsultationTemplatePicker
                current={{ symptoms, notes }}
                onApply={(tpl) => {
                  const next = applyTemplate({ symptoms, notes }, tpl);
                  setSymptoms(next.symptoms);
                  setNotes(next.notes);
                }}
              />
            )}
            <div>
              <Label>{t("symptoms")}</Label>
              <Textarea
                aria-label={t("symptoms")}
                rows={3}
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
              />
            </div>
            <div>
              <Label>{t("diagnosis")}</Label>
              <DiagnosisCombobox
                value={diseaseId}
                onChange={(id) => {
                  setDiseaseId(id);
                  const d = (diseaseList as any[]).find((x) => x.id === id);
                  if (d) setDiseaseLabel(`${d.icd10_code} — ${d.name_fr}`);
                }}
              />
              <Textarea
                aria-label={t("diagnosis")}
                rows={2}
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder={t("visit_notes_placeholder")}
                className="mt-2"
              />
            </div>
            <div>
              <Label>{t("notes")}</Label>
              <Textarea
                aria-label={t("notes")}
                rows={5}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {isDoctor && (
              <div className="rounded-md border border-warning/30 bg-warning/5 p-3">
                <Label className="flex items-center gap-1.5 text-warning-ink">
                  <Lock className="h-3.5 w-3.5" />
                  {t("confidential_note")}
                </Label>
                <Textarea
                  rows={2}
                  value={confidentialNote}
                  onChange={(e) => setConfidentialNote(e.target.value)}
                  placeholder={t("confidential_note_hint")}
                  className="mt-1.5"
                />
              </div>
            )}

            <div className="space-y-2 border-t pt-3">
              <div className="flex items-center justify-between">
                <Label>{t("prescriptions")}</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setMeds([
                      ...meds,
                      {
                        medication: "",
                        medication_id: "",
                        dosage: "",
                        frequency: "",
                        duration: "",
                      },
                    ])
                  }
                >
                  <Plus className="h-3 w-3" /> {t("add_prescription")}
                </Button>
              </div>
              {meds.map((m, i) => (
                <div key={i} className="grid grid-cols-2 gap-2 rounded border p-2">
                  <div className="col-span-2">
                    <MedicationCombobox
                      value={m.medication_id}
                      onChange={(id) => {
                        const c = [...meds];
                        c[i].medication_id = id;
                        setMeds(c);
                      }}
                      onMetaChange={(meta) => {
                        const c = [...meds];
                        c[i].medication = meta.brand || meta.generic;
                        setMeds(c);
                      }}
                    />
                  </div>
                  <Input
                    placeholder={t("dosage")}
                    value={m.dosage}
                    onChange={(e) => {
                      const c = [...meds];
                      c[i].dosage = e.target.value;
                      setMeds(c);
                    }}
                  />
                  <Input
                    placeholder={t("frequency")}
                    value={m.frequency}
                    onChange={(e) => {
                      const c = [...meds];
                      c[i].frequency = e.target.value;
                      setMeds(c);
                    }}
                  />
                  <Input
                    placeholder={t("duration")}
                    value={m.duration}
                    onChange={(e) => {
                      const c = [...meds];
                      c[i].duration = e.target.value;
                      setMeds(c);
                    }}
                  />
                </div>
              ))}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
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

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Plus, Trash2, Printer, ShieldCheck, QrCode, Ban } from "lucide-react";
import { toast } from "sonner";
import QRCode from "qrcode";
import { useServerFn } from "@tanstack/react-start";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, errorText } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { PrescriptionPrintDialog } from "./PrescriptionPrintDialog";
import { AiAnalysisPanel } from "./AiAnalysisPanel";
import { CdsPanel } from "./CdsPanel";
import { MedicationCombobox } from "@/components/epi/MedicationCombobox";
import { PrescriptionAlerts, useInteractionCheck } from "@/components/patients/PrescriptionAlerts";
import { signPrescription, revokePrescription } from "@/lib/prescriptions.functions";

type Patient = {
  id: string;
  full_name: string;
  date_of_birth?: string | null;
  gender?: string | null;
};

export function PrescriptionsTab({
  patient,
  doctorId,
  autoOpen,
  readOnly = false,
}: {
  patient: Patient;
  doctorId: string;
  autoOpen?: boolean;
  /** Record shared by another doctor: read only. */
  readOnly?: boolean;
}) {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const checkInteractions = useInteractionCheck(patient.id);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (autoOpen) setOpen(true);
  }, [autoOpen]);
  const [printGroup, setPrintGroup] = useState<any[] | null>(null);
  const [qrDialog, setQrDialog] = useState<{
    presc: any;
    dataUrl: string;
    url: string;
  } | null>(null);
  const [revokeDialog, setRevokeDialog] = useState<any | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const signFn = useServerFn(signPrescription);
  const revokeFn = useServerFn(revokePrescription);
  const [form, setForm] = useState({
    medication: "",
    medication_id: "",
    dosage: "",
    frequency: "",
    duration: "",
    notes: "",
  });

  const openQrFromToken = async (presc: any, token: string) => {
    const url = `${window.location.origin}/verify-prescription/${token}`;
    const dataUrl = await QRCode.toDataURL(url, { width: 280, margin: 1 });
    setQrDialog({ presc, dataUrl, url });
  };

  const handleSign = async (presc: any) => {
    try {
      const res = await signFn({ data: { prescriptionId: presc.id } });
      toast.success(res.already_signed ? t("already_signed") : t("signed"));
      qc.invalidateQueries({ queryKey: ["prescriptions", patient.id] });
      await openQrFromToken(presc, res.qr_token);
    } catch (e) {
      toast.error(errorText(e, t, "error"));
    }
  };

  const handleShowQr = async (presc: any) => {
    if (!presc.qr_token) {
      await handleSign(presc);
      return;
    }
    await openQrFromToken(presc, presc.qr_token);
  };

  const handleRevoke = async () => {
    if (!revokeDialog) return;
    try {
      await revokeFn({
        data: { prescriptionId: revokeDialog.id, reason: revokeReason.trim() },
      });
      toast.success(t("revoked"));
      setRevokeDialog(null);
      setRevokeReason("");
      qc.invalidateQueries({ queryKey: ["prescriptions", patient.id] });
    } catch (e) {
      toast.error(errorText(e, t, "error"));
    }
  };

  const { data = [] } = useQuery({
    queryKey: ["prescriptions", patient.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("prescriptions")
        .select("*, visits(visit_date)")
        .eq("patient_id", patient.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Dispensing recorded by pharmacies (prescription_dispensations).
  const ids = data.map((p) => p.id as string);
  const { data: dispensed = {} } = useQuery({
    queryKey: ["prescription-dispensations", patient.id, ids.length],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data: rows } = await supabase
        .from("prescription_dispensations")
        .select("prescription_id, status, dispensed_at")
        .in("prescription_id", ids)
        .order("dispensed_at", { ascending: true });
      const last: Record<string, { status: string; dispensed_at: string }> = {};
      for (const r of rows ?? []) last[r.prescription_id] = r;
      return last;
    },
  });

  // Group prescriptions by visit_id
  const grouped = data.reduce<Record<string, any[]>>((acc, p: any) => {
    (acc[p.visit_id] = acc[p.visit_id] || []).push(p);
    return acc;
  }, {});

  const handleAddStandalone = async (e: React.FormEvent) => {
    e.preventDefault();
    // Create a quick visit + prescription
    const { data: visit, error: vErr } = await supabase
      .from("visits")
      .insert({ patient_id: patient.id, doctor_id: doctorId })
      .select()
      .single();
    if (vErr || !visit) {
      toast.error(vErr?.message ?? t("error"));
      return;
    }
    const { medication_id, ...rxPayload } = form;
    const { data: presc, error } = await supabase
      .from("prescriptions")
      .insert({
        ...rxPayload,
        visit_id: visit.id,
        patient_id: patient.id,
        doctor_id: doctorId,
      })
      .select()
      .single();
    if (error) {
      toast.error(error.message);
      return;
    }
    if (medication_id && presc) {
      await supabase.from("prescription_items").insert({
        visit_id: visit.id,
        prescription_id: presc.id,
        medication_id,
        doctor_id: doctorId,
        patient_id: patient.id,
        dosage: form.dosage || null,
        frequency: form.frequency || null,
        notes: form.notes || null,
      });
    }
    toast.success(t("saved"));
    await checkInteractions(visit.id);
    setOpen(false);
    setForm({
      medication: "",
      medication_id: "",
      dosage: "",
      frequency: "",
      duration: "",
      notes: "",
    });
    qc.invalidateQueries({ queryKey: ["prescriptions", patient.id] });
    qc.invalidateQueries({ queryKey: ["visits", patient.id] });
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("confirm_delete"))) return;
    const { error } = await supabase.from("prescriptions").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["prescriptions", patient.id] });
  };

  return (
    <div className="space-y-3 mt-4">
      <PrescriptionAlerts patientId={patient.id} readOnly={readOnly} />
      {!readOnly && (
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> {t("add_prescription")}
        </Button>
      )}

      {data.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground py-8">{t("no_prescriptions")}</p>
      ) : (
        Object.entries(grouped).map(([visitId, items]) => (
          <Card key={visitId} className="p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm text-muted-foreground">
                {formatDate(items[0].visits?.visit_date, lang)}
              </p>
              <Button size="sm" variant="outline" onClick={() => setPrintGroup(items)}>
                <Printer className="h-4 w-4" /> {t("print")}
              </Button>
            </div>
            <ul className="space-y-2">
              {items.map((p) => (
                <li
                  key={p.id}
                  className="flex items-start justify-between gap-2 border-s-4 border-primary ps-3 py-1"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium">{p.medication}</p>
                      {p.signed_at && !p.revoked_at && (
                        <Badge className="gap-1 bg-success hover:bg-success text-xs">
                          <ShieldCheck className="h-3 w-3" /> {t("signed")}
                        </Badge>
                      )}
                      {p.revoked_at && (
                        <Badge variant="destructive" className="text-xs">
                          {t("revoked")}
                        </Badge>
                      )}
                      {dispensed[p.id] && (
                        <Badge variant="secondary" className="text-xs">
                          {dispensed[p.id].status === "partial"
                            ? t("rx_partially_dispensed")
                            : t("rx_dispensed")}
                          {" · "}
                          {formatDate(dispensed[p.id].dispensed_at, lang)}
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {[p.dosage, p.frequency, p.duration].filter(Boolean).join(" · ")}
                    </p>
                    {p.notes && <p className="text-xs text-muted-foreground">{p.notes}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    {!readOnly && !p.signed_at && !p.revoked_at && (
                      <Button
                        variant="ghost"
                        size="icon"
                        title={t("rx_sign")}
                        onClick={() => handleSign(p)}
                      >
                        <ShieldCheck className="h-4 w-4 text-success" />
                      </Button>
                    )}
                    {p.signed_at && !p.revoked_at && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          title={t("rx_show_qr")}
                          onClick={() => handleShowQr(p)}
                        >
                          <QrCode className="h-4 w-4" />
                        </Button>
                        {!readOnly && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title={t("common_revoke")}
                            onClick={() => setRevokeDialog(p)}
                          >
                            <Ban className="h-4 w-4 text-warning-ink" />
                          </Button>
                        )}
                      </>
                    )}
                    {!readOnly && (
                      <Button
                        aria-label={t("delete")}
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(p.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("add_prescription")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddStandalone} className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <div>
                <Label>{t("medication")} *</Label>
                <MedicationCombobox
                  value={form.medication_id}
                  onChange={(id) => setForm((f) => ({ ...f, medication_id: id }))}
                  onMetaChange={(m) =>
                    setForm((f) => ({
                      ...f,
                      medication: m.brand || m.generic,
                    }))
                  }
                />
                {!form.medication_id && (
                  <p className="mt-1 text-xs text-muted-foreground">{t("rx_choose_standard")}</p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>{t("dosage")}</Label>
                  <Input
                    aria-label={t("dosage")}
                    value={form.dosage}
                    onChange={(e) => setForm({ ...form, dosage: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("frequency")}</Label>
                  <Input
                    aria-label={t("frequency")}
                    value={form.frequency}
                    onChange={(e) => setForm({ ...form, frequency: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("duration")}</Label>
                  <Input
                    aria-label={t("duration")}
                    value={form.duration}
                    onChange={(e) => setForm({ ...form, duration: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label>{t("notes")}</Label>
                <Textarea
                  aria-label={t("notes")}
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
              <DialogFooter className="md:hidden">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  {t("cancel")}
                </Button>
                <Button type="submit">{t("save")}</Button>
              </DialogFooter>
            </div>
            <div className="space-y-3">
              <AiAnalysisPanel
                patientId={patient.id}
                form={form}
                onApplyMedication={(m) =>
                  setForm((f) => ({
                    ...f,
                    medication: m.name,
                    dosage: m.dosage || f.dosage,
                    frequency: m.frequency || f.frequency,
                    duration: m.duration || f.duration,
                  }))
                }
              />
              <CdsPanel patientId={patient.id} draft={form} />
              <DialogFooter className="hidden md:flex">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  {t("cancel")}
                </Button>
                <Button type="submit">{t("save")}</Button>
              </DialogFooter>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <PrescriptionPrintDialog
        open={!!printGroup}
        onOpenChange={(v) => !v && setPrintGroup(null)}
        prescriptions={printGroup ?? []}
        patient={patient}
        qrToken={printGroup?.find((p) => p.signed_at && !p.revoked_at)?.qr_token ?? null}
      />

      <Dialog open={!!qrDialog} onOpenChange={(v) => !v && setQrDialog(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("rx_qr_title")}</DialogTitle>
            <DialogDescription>{t("rx_qr_desc")}</DialogDescription>
          </DialogHeader>
          {qrDialog && (
            <div className="flex flex-col items-center gap-3">
              <img src={qrDialog.dataUrl} alt={t("rx_qr_alt")} className="rounded-md border" />
              <p className="text-xs text-center text-muted-foreground break-all">{qrDialog.url}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(qrDialog.url);
                  toast.success(t("link_copied"));
                }}
              >
                {t("tc_copy_link")}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!revokeDialog}
        onOpenChange={(v) => {
          if (!v) {
            setRevokeDialog(null);
            setRevokeReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("rx_revoke_title")}</DialogTitle>
            <DialogDescription>{t("rx_revoke_desc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>{t("rx_reason_required")}</Label>
            <Textarea
              aria-label={t("rx_reason_required")}
              rows={3}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder={t("rx_reason_placeholder")}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeDialog(null)}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={revokeReason.trim().length < 3}
              onClick={handleRevoke}
            >
              {t("common_revoke")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

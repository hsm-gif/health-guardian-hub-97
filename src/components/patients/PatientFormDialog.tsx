import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

type Patient = {
  id?: string;
  full_name: string;
  date_of_birth?: string | null;
  gender?: string | null;
  phone?: string | null;
  address?: string | null;
  blood_type?: string | null;
  allergies?: string | null;
  notes?: string | null;
};

export function PatientFormDialog({
  open,
  onOpenChange,
  doctorId,
  patient,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  doctorId: string;
  patient?: Patient;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<Patient>({ full_name: "" });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) setForm(patient ?? { full_name: "" });
  }, [open, patient]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const payload = { ...form, doctor_id: doctorId };
    const { error } = patient?.id
      ? await supabase.from("patients").update(payload).eq("id", patient.id)
      : await supabase.from("patients").insert(payload);
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("saved"));
    onOpenChange(false);
    onSaved();
  };

  const set = <K extends keyof Patient>(k: K, v: Patient[K]) => setForm((p) => ({ ...p, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{patient ? t("edit") : t("add_patient")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <Label>{t("full_name")} *</Label>
            <Input
              aria-label={t("full_name")}
              required
              value={form.full_name}
              onChange={(e) => set("full_name", e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t("date_of_birth")}</Label>
              <Input
                aria-label={t("date_of_birth")}
                type="date"
                value={form.date_of_birth ?? ""}
                onChange={(e) => set("date_of_birth", e.target.value || null)}
              />
            </div>
            <div>
              <Label>{t("gender")}</Label>
              <Select value={form.gender ?? ""} onValueChange={(v) => set("gender", v)}>
                <SelectTrigger aria-label={t("gender")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">{t("male")}</SelectItem>
                  <SelectItem value="female">{t("female")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t("phone")}</Label>
              <Input
                aria-label={t("phone")}
                value={form.phone ?? ""}
                onChange={(e) => set("phone", e.target.value)}
              />
            </div>
            <div>
              <Label>{t("blood_type")}</Label>
              <Select value={form.blood_type ?? ""} onValueChange={(v) => set("blood_type", v)}>
                <SelectTrigger aria-label={t("blood_type")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => (
                    <SelectItem key={b} value={b}>
                      {b}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>{t("address")}</Label>
            <Input
              aria-label={t("address")}
              value={form.address ?? ""}
              onChange={(e) => set("address", e.target.value)}
            />
          </div>
          <div>
            <Label>{t("allergies")}</Label>
            <Textarea
              aria-label={t("allergies")}
              rows={2}
              value={form.allergies ?? ""}
              onChange={(e) => set("allergies", e.target.value)}
            />
          </div>
          <div>
            <Label>{t("notes")}</Label>
            <Textarea
              aria-label={t("notes")}
              rows={2}
              value={form.notes ?? ""}
              onChange={(e) => set("notes", e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={loading}>
              {t("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

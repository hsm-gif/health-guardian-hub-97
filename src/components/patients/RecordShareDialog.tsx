import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Share2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Treating doctor: share the record read-only with another doctor, revocable,
// optional end date (migration 20261015140000_record_sharing.sql).
const ERRORS: Record<string, string> = {
  not_treating_doctor: "share_err_not_treating",
  user_not_found: "share_err_not_found",
  self: "share_err_self",
  not_a_doctor: "share_err_not_doctor",
  expiry_in_past: "share_err_past",
};

export function RecordShareDialog({
  patientId,
  open,
  onOpenChange,
}: {
  patientId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const [form, setForm] = useState({ email: "", until: "", note: "" });
  const [busy, setBusy] = useState(false);

  const { data: shares, isLoading } = useQuery({
    queryKey: ["record-shares", patientId],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("patient_record_shares")
        .select("id, shared_with, expires_at, note, created_at")
        .eq("patient_id", patientId)
        .is("revoked_at", null)
        .order("created_at");
      if (error) throw error;
      const ids = (data ?? []).map((s) => s.shared_with);
      const { data: names } = ids.length
        ? await supabase.from("public_profiles").select("id, full_name, specialty").in("id", ids)
        : { data: [] };
      const byId = new Map((names ?? []).map((n) => [n.id, n]));
      return (data ?? []).map((s) => ({ ...s, doctor: byId.get(s.shared_with) }));
    },
  });

  const errorText = (message: string) => {
    const code = Object.keys(ERRORS).find((k) => message.includes(k));
    return code ? t(ERRORS[code]) : message;
  };

  const share = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email.trim()) return;
    setBusy(true);
    const { error } = await supabase.rpc("share_patient_record", {
      _patient_id: patientId,
      _email: form.email.trim(),
      // End of the chosen day, Algerian time.
      _expires_at: form.until ? new Date(`${form.until}T23:59:59+01:00`).toISOString() : undefined,
      _note: form.note.trim() || undefined,
    });
    setBusy(false);
    if (error) return toast.error(errorText(error.message));
    toast.success(t("share_done"));
    setForm({ email: "", until: "", note: "" });
    qc.invalidateQueries({ queryKey: ["record-shares", patientId] });
  };

  const revoke = async (id: string, name: string) => {
    if (!confirm(fmt(t("share_confirm_revoke"), { name }))) return;
    const { error } = await supabase.rpc("revoke_patient_record_share", { _share_id: id });
    if (error) return toast.error(errorText(error.message));
    toast.success(t("share_revoked"));
    qc.invalidateQueries({ queryKey: ["record-shares", patientId] });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="h-5 w-5 text-primary" /> {t("share_title")}
          </DialogTitle>
          <DialogDescription>{t("share_intro")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={share} className="space-y-3">
          <div>
            <Label htmlFor="share-email">{t("common_email")}</Label>
            <Input
              id="share-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder={t("share_email_ph")}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="share-until">{t("share_expires")}</Label>
              <Input
                id="share-until"
                type="date"
                value={form.until}
                onChange={(e) => setForm({ ...form, until: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="share-note">{t("common_reason")}</Label>
              <Input
                id="share-note"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder={t("share_note_ph")}
              />
            </div>
          </div>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
            {t("share_add")}
          </Button>
        </form>

        <div className="space-y-2 border-t pt-3">
          <p className="text-sm font-medium">{t("share_current")}</p>
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : !shares?.length ? (
            <p className="text-sm text-muted-foreground">{t("share_none")}</p>
          ) : (
            shares.map((s) => {
              const name = s.doctor?.full_name ?? "—";
              return (
                <div key={s.id} className="flex items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{name}</p>
                    <p className="text-xs text-muted-foreground">
                      {[
                        s.doctor?.specialty,
                        s.expires_at
                          ? fmt(t("share_until"), { date: formatDate(s.expires_at, lang) })
                          : t("share_no_expiry"),
                        s.note,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => revoke(s.id, name)}>
                    <Trash2 className="h-4 w-4" /> {t("share_revoke")}
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

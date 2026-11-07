import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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

export function HistoryTab({
  patientId,
  doctorId,
  readOnly = false,
}: {
  patientId: string;
  doctorId: string;
  /** Record shared by another doctor: read only. */
  readOnly?: boolean;
}) {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("chronic");
  const [description, setDescription] = useState("");
  const [occurredAt, setOccurredAt] = useState("");

  const { data = [] } = useQuery({
    queryKey: ["history", patientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("medical_history")
        .select("*")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from("medical_history").insert({
      patient_id: patientId,
      doctor_id: doctorId,
      type,
      description,
      occurred_at: occurredAt || null,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("saved"));
    setOpen(false);
    setDescription("");
    setOccurredAt("");
    qc.invalidateQueries({ queryKey: ["history", patientId] });
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("confirm_delete"))) return;
    const { error } = await supabase.from("medical_history").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["history", patientId] });
  };

  return (
    <div className="space-y-3 mt-4">
      {!readOnly && (
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> {t("add_history")}
        </Button>
      )}

      {data.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground py-8">{t("no_files")}</p>
      ) : (
        data.map((h) => (
          <Card key={h.id} className="p-4 flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <Badge>{t(h.type as "chronic" | "surgery" | "family" | "other")}</Badge>
                {h.occurred_at && (
                  <span className="text-xs text-muted-foreground">
                    {formatDate(h.occurred_at, lang)}
                  </span>
                )}
              </div>
              <p className="text-sm">{h.description}</p>
            </div>
            {!readOnly && (
              <Button
                aria-label={t("delete")}
                variant="ghost"
                size="icon"
                onClick={() => handleDelete(h.id)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            )}
          </Card>
        ))
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("add_history")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAdd} className="space-y-3">
            <div>
              <Label>{t("type")}</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger aria-label={t("type")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="chronic">{t("chronic")}</SelectItem>
                  <SelectItem value="surgery">{t("surgery")}</SelectItem>
                  <SelectItem value="family">{t("family")}</SelectItem>
                  <SelectItem value="other">{t("other")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("description")} *</Label>
              <Textarea
                aria-label={t("description")}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div>
              <Label>{t("occurred_at")}</Label>
              <Input
                aria-label={t("occurred_at")}
                type="date"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
              />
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

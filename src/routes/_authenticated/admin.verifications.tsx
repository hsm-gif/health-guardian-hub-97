import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  adminListVerifications,
  adminGetSignedUrl,
  adminDecision,
} from "@/lib/verification.functions";
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { codeLabel, statusLabel } from "@/lib/status-labels";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/verifications")({
  component: AdminVerificationsPage,
});

type Item = {
  id: string;
  user_id: string;
  user_full_name: string | null;
  status: string;
  role_at_submission: string;
  id_document_type: string;
  id_document_front_path: string | null;
  id_document_back_path: string | null;
  selfie_path: string | null;
  face_match_score: number | null;
  ai_recommendation: string | null;
  ai_reasoning: string | null;
  ocr_extracted: Record<string, unknown> | null;
  submitted_at: string;
};

function AdminVerificationsPage() {
  const { t, lang } = useI18n();
  const listFn = useServerFn(adminListVerifications);
  const signFn = useServerFn(adminGetSignedUrl);
  const decideFn = useServerFn(adminDecision);

  const [status, setStatus] = useState<
    "in_review" | "pending" | "approved" | "rejected" | "needs_more" | "all"
  >("in_review");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Item | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    setLoading(true);
    try {
      const r = await listFn({ data: { status } });
      setItems(r.items as Item[]);
    } catch (e) {
      toast.error(errorText(e, t));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const openItem = async (it: Item) => {
    setSelected(it);
    setNotes("");
    setReason("");
    const paths = [it.id_document_front_path, it.id_document_back_path, it.selfie_path].filter(
      Boolean,
    ) as string[];
    const next: Record<string, string> = {};
    for (const p of paths) {
      try {
        const { url } = await signFn({ data: { path: p } });
        next[p] = url;
      } catch {
        /* ignore */
      }
    }
    setUrls(next);
  };

  const decide = async (decision: "approve" | "reject" | "needs_more") => {
    if (!selected) return;
    if (decision === "reject" && !reason.trim()) {
      toast.error(t("vr_reason_required"));
      return;
    }
    setBusy(true);
    try {
      await decideFn({
        data: {
          verification_id: selected.id,
          decision,
          reviewer_notes: notes,
          rejection_reason: reason,
        },
      });
      toast.success(t("vr_decision_saved"));
      setSelected(null);
      await reload();
    } catch (e) {
      toast.error(errorText(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7 text-info" />
        <div>
          <h1 className="text-2xl font-bold">{t("vr_title")}</h1>
          <p className="text-sm text-muted-foreground">{t("vr_desc")}</p>
        </div>
        <div className="ms-auto flex items-center gap-2">
          <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
            <SelectTrigger aria-label={t("admin_help_status")} className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="in_review">{t("vr_ai_review")}</SelectItem>
              <SelectItem value="pending">{t("status_pending")}</SelectItem>
              <SelectItem value="needs_more">{t("st_needs_info")}</SelectItem>
              <SelectItem value="approved">{t("vr_approved")}</SelectItem>
              <SelectItem value="rejected">{t("vr_rejected")}</SelectItem>
              <SelectItem value="all">{t("all")}</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={reload} aria-label={t("common_refresh")}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-10 text-muted-foreground">
          <Loader2 className="me-2 h-4 w-4 animate-spin" /> {t("state_loading")}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">{t("vr_none")}</Card>
      ) : (
        <div className="grid gap-3">
          {items.map((it) => (
            <Card key={it.id} className="p-4 flex items-center gap-4">
              <div className="flex-1">
                <div className="font-medium">{it.user_full_name ?? it.user_id}</div>
                <div className="text-xs text-muted-foreground">
                  {it.role_at_submission} · {it.id_document_type} ·{" "}
                  {formatDateTime(it.submitted_at, lang)}
                </div>
              </div>
              {it.face_match_score !== null && (
                <Badge variant="outline">
                  {fmt(t("verif_match_pct"), { pct: Math.round(it.face_match_score * 100) })}
                </Badge>
              )}
              {it.ai_recommendation && (
                <Badge
                  className={
                    it.ai_recommendation === "approve"
                      ? "bg-success/10 text-success"
                      : it.ai_recommendation === "reject"
                        ? "bg-destructive/10 text-destructive"
                        : "bg-warning/10 text-warning-ink"
                  }
                >
                  {t("verif_ai")} {it.ai_recommendation}
                </Badge>
              )}
              <Badge>{statusLabel(t, it.status)}</Badge>
              <Button size="sm" onClick={() => openItem(it)}>
                {t("vr_review")}
              </Button>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selected?.user_full_name ?? selected?.user_id}</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>
                  {t("vr_role")} <b>{selected.role_at_submission}</b>
                </div>
                <div>
                  {t("vr_doc_type")} <b>{codeLabel(t, "verif_doc_", selected.id_document_type)}</b>
                </div>
                <div>
                  {t("common_status_label")} <b>{statusLabel(t, selected.status)}</b>
                </div>
                <div>
                  {t("vr_score")}{" "}
                  <b>
                    {selected.face_match_score !== null
                      ? Math.round(selected.face_match_score * 100) + "%"
                      : "—"}
                  </b>
                </div>
              </div>

              {selected.ai_reasoning && (
                <div className="rounded-md bg-muted p-3 text-xs">
                  <b>{t("vr_ai")}</b> {selected.ai_reasoning}
                </div>
              )}

              {selected.ocr_extracted && (
                <div className="rounded-md border p-3 text-xs">
                  <b>{t("vr_ocr")}</b>
                  <pre className="mt-1 whitespace-pre-wrap">
                    {JSON.stringify(selected.ocr_extracted, null, 2)}
                  </pre>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                {[
                  selected.id_document_front_path,
                  selected.id_document_back_path,
                  selected.selfie_path,
                ].map((p, idx) =>
                  p && urls[p] ? (
                    <div key={p} className="space-y-1">
                      <div className="text-xs text-muted-foreground">
                        {idx === 0 ? t("vr_front") : idx === 1 ? t("vr_back") : t("vr_selfie")}
                      </div>
                      <a href={urls[p]} target="_blank" rel="noreferrer">
                        <img src={urls[p]} alt="" className="w-full rounded-md border" />
                      </a>
                    </div>
                  ) : null,
                )}
              </div>

              <div className="space-y-2">
                <Textarea
                  placeholder={t("vr_note_placeholder")}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <Textarea
                  placeholder={t("vr_reason_placeholder")}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => decide("needs_more")} disabled={busy}>
              {t("vr_ask_more")}
            </Button>
            <Button variant="destructive" onClick={() => decide("reject")} disabled={busy}>
              <XCircle className="me-2 h-4 w-4" /> {t("reject")}
            </Button>
            <Button onClick={() => decide("approve")} disabled={busy}>
              <CheckCircle2 className="me-2 h-4 w-4" /> {t("approve")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

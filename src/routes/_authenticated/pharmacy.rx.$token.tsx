import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Pill,
  Printer,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, fmt } from "@/lib/i18n";
import { calcAge, formatDate, formatDateTime } from "@/lib/format";
import { openOrCreateDirectConversation } from "@/lib/messaging";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { dispenseSlipHtml } from "@/lib/branded-documents";
import { printDocument } from "@/lib/print-document";
import { usePharmacyLetterhead } from "@/hooks/use-letterhead";

// An ordonnance opened by a verified pharmacist (É5 / 3.5): the signed lines of
// the consultation, the dispensing, and a direct line to the treating doctor.
export const Route = createFileRoute("/_authenticated/pharmacy/rx/$token")({
  component: PharmacyPrescriptionPage,
});

const ERRORS: Record<string, string> = {
  not_verified_pharmacist: "pharma_err_not_verified",
  not_found: "pharma_err_not_found",
  nothing_to_dispense: "pharma_err_nothing",
};

function PharmacyPrescriptionPage() {
  const { token } = Route.useParams();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  // Letterhead designed by the pharmacist (/pharmacy/documents), if any.
  const { data: letterhead } = usePharmacyLetterhead();

  const errorText = (message: string) => {
    const code = Object.keys(ERRORS).find((k) => message.includes(k));
    return code ? t(ERRORS[code]) : message;
  };

  const {
    data: lines,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["pharmacy-rx", token],
    retry: false,
    queryFn: async () => {
      const { data, error: e } = await supabase.rpc("pharmacist_open_prescription", {
        _token: token,
      });
      if (e) throw new Error(e.message);
      return data ?? [];
    },
  });

  // Pre-select what can still be dispensed.
  useEffect(() => {
    if (lines)
      setSelected(lines.filter((l) => !l.revoked_at && !l.dispensed_status).map((l) => l.id));
  }, [lines]);

  const dispense = async (status: "dispensed" | "partial") => {
    if (!selected.length) return toast.error(t("pharma_err_nothing"));
    if (status === "partial" && !note.trim()) return toast.error(t("pharma_partial_note_required"));
    setBusy(true);
    const { error: e } = await supabase.rpc("pharmacist_dispense", {
      _token: token,
      _prescription_ids: selected,
      _status: status,
      _note: note.trim() || undefined,
    });
    setBusy(false);
    if (e) return toast.error(errorText(e.message));
    toast.success(status === "partial" ? t("rx_partially_dispensed") : t("rx_dispensed"));
    setNote("");
    qc.invalidateQueries({ queryKey: ["pharmacy-rx", token] });
    qc.invalidateQueries({ queryKey: ["my-dispensations"] });
  };

  const writeToDoctor = async (doctorId: string) => {
    try {
      const conversationId = await openOrCreateDirectConversation(doctorId);
      navigate({ to: "/messages", search: { c: conversationId } });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const back = (
    <Button asChild variant="ghost" size="sm">
      <Link to="/pharmacy">
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t("nav_pharmacy")}
      </Link>
    </Button>
  );

  if (isLoading) return <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin" />;
  if (error || !lines?.length) {
    return (
      <div className="container mx-auto max-w-2xl space-y-4 p-4">
        {back}
        <Card>
          <CardContent className="flex items-center gap-2 p-6 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            {errorText((error as Error | null)?.message ?? "not_found")}
          </CardContent>
        </Card>
      </div>
    );
  }

  const first = lines[0];
  const open = lines.filter((l) => !l.revoked_at);

  return (
    <div className="container mx-auto max-w-2xl space-y-4 p-4">
      {back}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Pill className="h-5 w-5 text-primary" /> {t("pharma_rx_title")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-1 text-sm sm:grid-cols-2">
            <p>
              <span className="text-muted-foreground">{t("patient_name")} : </span>
              <span className="font-medium">{first.patient_name}</span>
              {first.patient_date_of_birth && (
                <span className="text-muted-foreground">
                  {" "}
                  · {fmt(t("pharma_age"), { age: calcAge(first.patient_date_of_birth) ?? "—" })}
                </span>
              )}
            </p>
            <p>
              <span className="text-muted-foreground">{t("doctor")} : </span>
              <span className="font-medium">{first.doctor_name}</span>
            </p>
            {first.signed_at && (
              <p className="text-muted-foreground sm:col-span-2">
                {fmt(t("pharma_signed_on"), { date: formatDate(first.signed_at, lang) })}
              </p>
            )}
          </div>

          <ul className="space-y-2">
            {lines.map((l) => (
              <li key={l.id} className="flex items-start gap-3 rounded-md border p-3">
                <Checkbox
                  checked={selected.includes(l.id)}
                  disabled={!!l.revoked_at}
                  onCheckedChange={(v) =>
                    setSelected((s) => (v === true ? [...s, l.id] : s.filter((x) => x !== l.id)))
                  }
                  aria-label={l.medication}
                  className="mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={`font-medium ${l.revoked_at ? "line-through text-muted-foreground" : ""}`}
                  >
                    {l.medication}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {[l.dosage, l.frequency, l.duration].filter(Boolean).join(" · ")}
                  </p>
                  {l.notes && <p className="text-xs text-muted-foreground">{l.notes}</p>}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {l.revoked_at && (
                      <Badge variant="destructive" className="text-xs">
                        {t("revoked")}
                        {l.revoked_reason ? ` · ${l.revoked_reason}` : ""}
                      </Badge>
                    )}
                    {l.dispensed_status && (
                      <Badge variant="secondary" className="gap-1 text-xs">
                        <CheckCircle2 className="h-3 w-3" />
                        {l.dispensed_status === "partial"
                          ? t("rx_partially_dispensed")
                          : t("rx_dispensed")}
                        {l.dispensed_at ? ` · ${formatDateTime(l.dispensed_at, lang)}` : ""}
                      </Badge>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {lines.some((l) => l.dispensed_status) && (
            <Button
              variant="outline"
              onClick={() =>
                printDocument(
                  dispenseSlipHtml(
                    {
                      pharmacy: letterhead,
                      patient_name: first.patient_name,
                      doctor_name: first.doctor_name,
                      lines: lines
                        .filter((l) => l.dispensed_status)
                        .map((l) => ({ ...l, status: l.dispensed_status })),
                      date: new Date(),
                    },
                    t,
                    lang,
                  ),
                )
              }
            >
              <Printer className="h-4 w-4" /> {t("lh_print_slip")}
            </Button>
          )}

          {open.length > 0 && (
            <div className="space-y-2 border-t pt-3">
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("pharma_note_ph")}
                aria-label={t("pharma_note_ph")}
              />
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => dispense("dispensed")} disabled={busy}>
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  {t("pharma_dispense")}
                </Button>
                <Button variant="outline" onClick={() => dispense("partial")} disabled={busy}>
                  {t("pharma_dispense_partial")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
          <p className="text-sm text-muted-foreground">{t("pharma_contact_hint")}</p>
          <Button variant="outline" onClick={() => writeToDoctor(first.doctor_id)}>
            <MessageSquare className="h-4 w-4" /> {t("pharma_write_doctor")}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

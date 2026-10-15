import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Lock, Printer } from "lucide-react";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RecordView } from "@/components/record/RecordView";
import { openSharedRecord, peekSharedRecord } from "@/lib/patient-record.functions";
import type { PatientRecord } from "@/lib/patient-record";
import { recordHtml } from "@/lib/record-print";
import { printDocument } from "@/lib/print-document";

// A medical record shared by its patient (demande du porteur du projet,
// 16 oct. 2026): opened with the link and the 6-digit code the patient sent.
// Never indexed; the patient is notified of each opening.
export const Route = createFileRoute("/dossier/$token")({
  component: SharedRecordPage,
  head: () => ({ meta: [{ name: "robots", content: "noindex,nofollow" }] }),
});

const STATE_MESSAGE: Record<string, string> = {
  not_found: "rec_open_not_found",
  expired: "rec_open_expired",
  revoked: "rec_open_revoked",
  locked: "rec_open_locked",
  busy: "rec_open_busy",
};

function SharedRecordPage() {
  const { t, lang } = useI18n();
  const { token } = Route.useParams();
  const peek = useServerFn(peekSharedRecord);
  const open = useServerFn(openSharedRecord);
  const [meta, setMeta] = useState<{ initials: string; expiresAt: string } | null>(null);
  const [state, setState] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [record, setRecord] = useState<PatientRecord | null>(null);

  useEffect(() => {
    peek({ data: { token } })
      .then((r) => {
        setState(r.state);
        if (r.state === "active") setMeta({ initials: r.initials, expiresAt: r.expiresAt });
      })
      .catch(() => setState("not_found"));
  }, [token, peek]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await open({ data: { token, pin } });
      if (r.state === "ok") setRecord(r.record);
      else if (r.state === "wrong_code")
        setError(fmt(t("rec_open_wrong_code"), { n: r.attemptsLeft }));
      else if (r.state === "busy") setError(t(STATE_MESSAGE.busy));
      else setState(r.state);
    } catch {
      setError(t("common_network_error"));
    } finally {
      setBusy(false);
    }
  };

  if (record)
    return (
      <div className="min-h-screen bg-muted/40">
        <div className="container mx-auto max-w-4xl space-y-4 px-4 py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">{t("rec_title")}</h1>
              <p className="text-sm text-muted-foreground">{t("rec_shared_notice")}</p>
            </div>
            <Button
              onClick={() =>
                printDocument(recordHtml(record, t, lang, { sharedBy: t("rec_shared_by_patient") }))
              }
            >
              <Printer className="h-4 w-4" /> {t("rec_print")}
            </Button>
          </div>
          <RecordView record={record} />
        </div>
      </div>
    );

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-6">
      <Card className="w-full max-w-md">
        {state === null ? (
          <CardContent className="flex justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </CardContent>
        ) : state !== "active" || !meta ? (
          <>
            <CardHeader>
              <CardTitle>{t("rec_open_unavailable")}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {t(STATE_MESSAGE[state] ?? STATE_MESSAGE.not_found)}
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lock className="h-5 w-5" aria-hidden="true" />
                {t("rec_open_title")} — {meta.initials}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-4 text-sm text-muted-foreground">
                {t("rec_open_desc")}{" "}
                {fmt(t("rec_link_until"), { date: formatDate(meta.expiresAt, lang) })}
              </p>
              <form onSubmit={submit} className="space-y-3">
                <Label htmlFor="rec-open-pin">{t("rec_share_code")}</Label>
                <Input
                  id="rec-open-pin"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  dir="ltr"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  required
                />
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                <Button type="submit" className="w-full" disabled={busy || pin.length !== 6}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t("rec_open_submit")}
                </Button>
              </form>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}

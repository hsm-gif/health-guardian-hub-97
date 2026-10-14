import { useEffect, useState } from "react";
import { Loader2, FileCheck2, ShieldCheck, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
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
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { listResultsBySample } from "@/lib/lab-results.functions";
import {
  signSampleResults,
  revokeSignature,
  getSignature,
} from "@/lib/lab-signature.functions";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import { statusLabel } from "@/lib/status-labels";

type Result = {
  id: string;
  analyte: string;
  value: string;
  unit: string | null;
  ref_low: number | null;
  ref_high: number | null;
  ref_text: string | null;
  flag: string | null;
  status: string;
};

type Signature = {
  id: string;
  biologist_id: string;
  signed_at: string;
  signature_hash: string;
  revoked_at: string | null;
  revoke_reason: string | null;
} | null;

export function LabResultsDialog({
  sampleId,
  sampleCode,
  open,
  onClose,
}: {
  sampleId: string;
  sampleCode: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const listFn = useServerFn(listResultsBySample);
  const sigFn = useServerFn(getSignature);
  const signFn = useServerFn(signSampleResults);
  const revokeFn = useServerFn(revokeSignature);

  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<Result[]>([]);
  const [signature, setSignature] = useState<Signature>(null);
  const [password, setPassword] = useState("");
  const [signing, setSigning] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [smsInfo, setSmsInfo] = useState<{
    pin: string;
    token: string;
    smsQueued: boolean;
  } | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      const [r, s] = await Promise.all([
        listFn({ data: { sampleId } }),
        sigFn({ data: { sampleId } }),
      ]);
      setResults(r.results as Result[]);
      setSignature(s.signature as Signature);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("error"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) {
      setSmsInfo(null);
      refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sampleId]);

  const active = signature && !signature.revoked_at;

  async function handleSign() {
    if (!password) {
      toast.error(t("lab_password_required"));
      return;
    }
    setSigning(true);
    try {
      const res = await signFn({ data: { sampleId, password } });
      toast.success(t("lab_signature_saved"));
      setSmsInfo({ pin: res.pin, token: res.token, smsQueued: res.smsQueued });
      setPassword("");
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("error"));
    } finally {
      setSigning(false);
    }
  }

  async function handleRevoke() {
    if (reason.trim().length < 3) {
      toast.error(t("lab_reason_min"));
      return;
    }
    try {
      await revokeFn({ data: { sampleId, reason } });
      toast.success(t("lab_signature_revoked"));
      setReason("");
      setRevokeOpen(false);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("error"));
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileCheck2 className="size-5" /> Résultats — {sampleCode}
            </DialogTitle>
          </DialogHeader>

          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="max-h-72 overflow-auto rounded border">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/50 text-start">
                    <tr>
                      <th className="p-2">{t("res_analyte")}</th>
                      <th className="p-2">{t("res_value")}</th>
                      <th className="p-2">{t("res_ref")}</th>
                      <th className="p-2">{t("res_flag")}</th>
                      <th className="p-2">{t("dash_status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground">
                          {t("lab_no_device_results")}
                        </td>
                      </tr>
                    ) : (
                      results.map((r) => (
                        <tr key={r.id} className="border-b last:border-0">
                          <td className="p-2 font-medium">{r.analyte}</td>
                          <td className="p-2">
                            {r.value} {r.unit ?? ""}
                          </td>
                          <td className="p-2 text-muted-foreground">
                            {r.ref_text ??
                              (r.ref_low !== null && r.ref_high !== null
                                ? `${r.ref_low} – ${r.ref_high}`
                                : "—")}
                          </td>
                          <td className="p-2">
                            {r.flag && (
                              <Badge
                                variant={
                                  r.flag === "H" || r.flag === "L"
                                    ? "destructive"
                                    : "secondary"
                                }
                              >
                                {r.flag}
                              </Badge>
                            )}
                          </td>
                          <td className="p-2">
                            <Badge variant="outline">{statusLabel(t, r.status)}</Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {active ? (
                <div className="rounded border border-success/30 bg-success/5 p-3 text-sm">
                  <div className="flex items-center gap-2 font-medium">
                    <ShieldCheck className="size-4 text-success" />
                    Signé le{" "}
                    {formatDateTime(signature!.signed_at, lang)}
                  </div>
                  <div className="mt-1 break-all font-mono text-xs text-muted-foreground">
                    {signature!.signature_hash.slice(0, 32)}…
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => setRevokeOpen(true)}
                  >
                    <RotateCcw className="me-1 size-3" /> {t("common_revoke")}
                  </Button>
                </div>
              ) : (
                <div className="space-y-2 rounded border p-3">
                  <Label>{t("lab_biologist_password")}</Label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <Button
                    onClick={handleSign}
                    disabled={signing || results.length === 0}
                  >
                    {signing && <Loader2 className="me-2 size-4 animate-spin" />}
                    <ShieldCheck className="me-1 size-4" /> {t("lab_sign_release")}
                  </Button>
                  {results.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      {t("lab_nothing_to_sign")}
                    </p>
                  )}
                </div>
              )}

              {smsInfo && (
                <div className="rounded border border-info/30 bg-info/5 p-3 text-sm">
                  <p className="font-medium">{t("lab_patient_access_created")}</p>
                  <p className="mt-1">
                    PIN: <span className="font-mono">{smsInfo.pin}</span>
                    {" • "}
                    Lien:{" "}
                    <span className="font-mono break-all">/r/{smsInfo.token}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {smsInfo.smsQueued
                      ? t("lab_sms_queued")
                      : t("lab_no_phone_pin")}
                  </p>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              {t("common_close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={revokeOpen} onOpenChange={setRevokeOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("lab_revoke_signature")}</DialogTitle>
          </DialogHeader>
          <Label>{t("dash_reason")}</Label>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRevokeOpen(false)}>
              {t("cancel")}
            </Button>
            <Button variant="destructive" onClick={handleRevoke}>
              {t("common_confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

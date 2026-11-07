import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, fmt } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2, Shield, ShieldCheck, ShieldOff, KeyRound, Trash2 } from "lucide-react";
import { CpsCardSection } from "@/components/CpsCardSection";
import { DevicesCard } from "@/components/DevicesCard";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/security")({
  component: SecurityPage,
});

type Factor = {
  id: string;
  friendly_name?: string | null;
  factor_type: string;
  status: string;
  created_at: string;
};

function SecurityPage() {
  const { t, lang, dir } = useI18n();
  const [loading, setLoading] = useState(true);
  const [factors, setFactors] = useState<Factor[]>([]);
  const [enrolling, setEnrolling] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);

  const loadFactors = async () => {
    setLoading(true);
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      toast.error(error.message);
    } else {
      const all = [...(data?.totp ?? []), ...(data?.phone ?? [])] as Factor[];
      setFactors(all);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadFactors();
  }, []);

  const startEnroll = async () => {
    setEnrolling(true);
    setCode("");
    // An abandoned attempt (page closed before the code was entered) leaves an
    // unverified factor whose name blocks a new enrolment: remove it first.
    const { data: existing } = await supabase.auth.mfa.listFactors();
    for (const f of existing?.all ?? []) {
      if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `App ${new Date().toISOString().slice(0, 10)}`,
    });
    if (error) {
      toast.error(error.message);
      setEnrolling(false);
      return;
    }
    setFactorId(data.id);
    setSecret(data.totp.secret);
    try {
      const url = await QRCode.toDataURL(data.totp.uri, { width: 240, margin: 1 });
      setQrDataUrl(url);
    } catch {
      setQrDataUrl(null);
    }
    const ch = await supabase.auth.mfa.challenge({ factorId: data.id });
    if (ch.error) {
      toast.error(ch.error.message);
    } else {
      setChallengeId(ch.data.id);
    }
  };

  const verifyEnroll = async () => {
    if (!factorId || !challengeId || !code) return;
    setVerifying(true);
    const { error } = await supabase.auth.mfa.verify({
      factorId,
      challengeId,
      code: code.trim(),
    });
    setVerifying(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("sec_mfa_on"));
    setEnrolling(false);
    setQrDataUrl(null);
    setSecret(null);
    setFactorId(null);
    setChallengeId(null);
    setCode("");
    await loadFactors();
  };

  const cancelEnroll = async () => {
    if (factorId) {
      await supabase.auth.mfa.unenroll({ factorId });
    }
    setEnrolling(false);
    setQrDataUrl(null);
    setSecret(null);
    setFactorId(null);
    setChallengeId(null);
    setCode("");
  };

  const removeFactor = async (id: string) => {
    if (!confirm(t("sec_confirm_remove_factor"))) return;
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
    if (error) {
      toast.error(error.message);
    } else {
      toast.success(t("sec_factor_removed"));
      await loadFactors();
    }
  };

  const hasActiveMfa = factors.some((f) => f.status === "verified");

  return (
    <div className="container mx-auto max-w-3xl py-8 px-4 space-y-6" dir={dir}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Shield className="h-7 w-7 text-primary" />
            {t("sec_title")}
          </h1>
          <p className="text-muted-foreground mt-1">{t("sec_subtitle")}</p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/profile">{t("bill_back_profile")}</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {hasActiveMfa ? (
              <ShieldCheck className="h-5 w-5 text-success" />
            ) : (
              <ShieldOff className="h-5 w-5 text-warning-ink" />
            )}
            {t("sec_mfa_title")}
          </CardTitle>
          <CardDescription>{t("sec_app_hint")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> {t("state_loading")}
            </div>
          ) : (
            <>
              {factors.length === 0 && !enrolling && (
                <Alert variant="destructive">
                  <AlertTitle>{t("sec_required_title")}</AlertTitle>
                  <AlertDescription>{t("sec_required_desc")}</AlertDescription>
                </Alert>
              )}

              {factors.length > 0 && (
                <div className="space-y-2">
                  {factors.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between rounded-lg border p-3"
                    >
                      <div className="flex items-center gap-3">
                        <KeyRound className="h-5 w-5 text-muted-foreground" />
                        <div>
                          <div className="font-medium">
                            {f.friendly_name || f.factor_type.toUpperCase()}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {fmt(t("sec_created_on"), { date: formatDate(f.created_at, lang) })}
                          </div>
                        </div>
                        <Badge variant={f.status === "verified" ? "default" : "secondary"}>
                          {f.status === "verified" ? t("active") : t("status_pending")}
                        </Badge>
                      </div>
                      <Button
                        aria-label={t("delete")}
                        variant="ghost"
                        size="sm"
                        onClick={() => removeFactor(f.id)}
                        className="text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {!enrolling ? (
                <Button onClick={startEnroll}>
                  <Shield className="h-4 w-4 me-2" />
                  {t("sec_add_factor")}
                </Button>
              ) : (
                <div className="space-y-4 rounded-lg border p-4 bg-muted/30">
                  <div>
                    <h3 className="font-semibold mb-2">{t("sec_step1")}</h3>
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={t("sec_qr_alt")}
                        className="border rounded bg-white p-2"
                      />
                    ) : (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    )}
                    {secret && (
                      <p className="text-xs text-muted-foreground mt-2 font-mono break-all">
                        {t("sec_manual_key")} {secret}
                      </p>
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold mb-2">{t("sec_step2")}</h3>
                    <div className="flex gap-2">
                      <Input
                        value={code}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="123456"
                        inputMode="numeric"
                        maxLength={6}
                        className="font-mono tracking-widest text-center text-lg max-w-[160px]"
                      />
                      <Button onClick={verifyEnroll} disabled={code.length !== 6 || verifying}>
                        {verifying && <Loader2 className="h-4 w-4 me-2 animate-spin" />}
                        {t("sec_verify_activate")}
                      </Button>
                      <Button variant="ghost" onClick={cancelEnroll}>
                        {t("cancel")}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <CpsCardSection />

      <DevicesCard />

      <Card>
        <CardHeader>
          <CardTitle>{t("sec_activity")}</CardTitle>
          <CardDescription>{t("sec_activity_desc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link to="/audit-log">{t("sec_open_audit")}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

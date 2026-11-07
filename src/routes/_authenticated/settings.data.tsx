import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, Download, Loader2, ShieldCheck, Trash2, UserPen } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import { CONSENT_PURPOSES, type ConsentPurpose } from "@/lib/my-data";
import { exportMyData, getMyDataOverview, setMyConsent } from "@/lib/my-data.functions";
import { useAuth } from "@/lib/auth";
import { FhirConsents } from "@/components/patients/FhirConsents";

// "Mes données" — loi 18-07 : consentements, portabilité, suppression.
export const Route = createFileRoute("/_authenticated/settings/data")({
  component: MyDataPage,
});

/** Consents that the platform actually enforces today (see ai-policy.server, sms/send). */
const ENFORCED: ReadonlySet<ConsentPurpose> = new Set(["ai_assistance", "sms_reminders"]);
const DELETION_GRACE_DAYS = 30;

function saveJson(json: string, filename: string) {
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function MyDataPage() {
  const { t, lang } = useI18n();
  const { isPatient } = useAuth();
  const qc = useQueryClient();
  const overviewFn = useServerFn(getMyDataOverview);
  const consentFn = useServerFn(setMyConsent);
  const exportFn = useServerFn(exportMyData);

  const { data, isLoading } = useQuery({ queryKey: ["my-data"], queryFn: () => overviewFn() });
  const granted = (p: ConsentPurpose) =>
    data?.consents.find((c) => c.purpose === p)?.granted ?? true;

  const toggle = useMutation({
    mutationFn: (v: { purpose: ConsentPurpose; granted: boolean }) => consentFn({ data: v }),
    onSuccess: () => {
      toast.success(t("md_consent_saved"));
      qc.invalidateQueries({ queryKey: ["my-data"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const download = useMutation({
    mutationFn: () => exportFn(),
    onSuccess: (json) => {
      saveJson(json, `medilink-${t("md_file_name")}-${new Date().toISOString().slice(0, 10)}.json`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deletionAt = data?.deletionRequestedAt;
  const deletionEnd = deletionAt
    ? new Date(new Date(deletionAt).getTime() + DELETION_GRACE_DAYS * 86_400_000)
    : null;

  return (
    <div className="container mx-auto max-w-2xl space-y-4 p-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon">
          <Link to="/settings/account" aria-label={t("nav_back")}>
            <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
          </Link>
        </Button>
        <div>
          <h1 className="text-xl font-semibold">{t("md_title")}</h1>
          <p className="text-sm text-muted-foreground">{t("md_intro")}</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-5 w-5 text-primary" /> {t("md_consents")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            CONSENT_PURPOSES.map((p) => (
              <div key={p} className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 font-medium">
                    {t(`md_purpose_${p}`)}
                    {!ENFORCED.has(p) && <Badge variant="outline">{t("md_recorded_only")}</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">{t(`md_purpose_${p}_desc`)}</p>
                </div>
                <Switch
                  checked={granted(p)}
                  disabled={toggle.isPending}
                  onCheckedChange={(v) => toggle.mutate({ purpose: p, granted: v })}
                  aria-label={t(`md_purpose_${p}`)}
                />
              </div>
            ))
          )}
          {!!data?.history.length && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">{t("md_history")}</summary>
              <ul className="mt-2 space-y-1">
                {data.history.map((h, i) => (
                  <li key={i}>
                    {formatDateTime(h.created_at, lang)} · {t(`md_purpose_${h.purpose}`)} ·{" "}
                    {h.granted ? t("md_granted") : t("md_withdrawn")}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </CardContent>
      </Card>

      {isPatient && <FhirConsents />}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Download className="h-5 w-5 text-primary" /> {t("md_export")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("md_export_desc")}</p>
          <Button onClick={() => download.mutate()} disabled={download.isPending}>
            {download.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {t("md_export_button")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserPen className="h-5 w-5 text-primary" /> {t("md_rectify")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("md_rectify_desc")}</p>
          <Button asChild variant="outline">
            <Link to="/profile">{t("md_rectify_button")}</Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Trash2 className="h-5 w-5 text-destructive" /> {t("md_delete")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {deletionEnd ? (
            <p className="text-sm">
              {fmt(t("md_delete_pending"), { date: formatDate(deletionEnd, lang) })}
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{t("md_delete_desc")}</p>
              <Button asChild variant="outline">
                <Link to="/settings/account">{t("settings_delete_account")}</Link>
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

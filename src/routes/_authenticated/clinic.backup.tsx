import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Download, FileJson, ShieldCheck, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { exportClinicData } from "@/lib/clinic-backup.functions";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/clinic/backup")({
  component: ClinicBackupPage,
  head: () => ({
    meta: [
      { title: "Sauvegarde & portabilité des données" },
      {
        name: "description",
        content:
          "Exportez vos données cliniques en un clic — patients, visites, ordonnances, RDV, factures.",
      },
    ],
  }),
});

function ClinicBackupPage() {
  const { t, lang } = useI18n();
  const exportFn = useServerFn(exportClinicData);
  const [loading, setLoading] = useState(false);
  const [lastExport, setLastExport] = useState<{
    at: string;
    counts: Record<string, number>;
  } | null>(null);

  const handleExport = async () => {
    setLoading(true);
    try {
      const payload = await exportFn();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      a.download = `clinic-backup-${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setLastExport({ at: payload.exported_at, counts: payload.counts });
      toast.success(t("bk_downloaded"));
    } catch (e: any) {
      toast.error(e?.message ?? t("bk_export_failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto py-8 space-y-6 max-w-3xl">
      <div>
        <h1 className="text-3xl font-bold">{t("bk_title")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("bk_subtitle")}
          {t("bk_subtitle2")}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileJson className="h-5 w-5" />
            {t("bk_full_export")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-sm text-muted-foreground space-y-1">
            <p>{t("bk_contents")}</p>
            <ul className="list-disc list-inside space-y-0.5 ms-2">
              <li>{t("bk_patients")}</li>
              <li>{t("bk_visits")}</li>
              <li>{t("bk_prescriptions")}</li>
              <li>{t("appointments")}</li>
              <li>{t("lab_invoices")}</li>
            </ul>
          </div>

          <Button onClick={handleExport} disabled={loading} size="lg">
            <Download className="h-4 w-4" />
            {loading ? t("bk_preparing") : t("bk_download")}
          </Button>

          {lastExport && (
            <div className="rounded-md border bg-muted/50 p-3 text-sm space-y-1">
              <p className="font-medium">
                {t("bk_last_export")} {formatDateTime(lastExport.at, lang)}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(lastExport.counts).map(([k, v]) => (
                  <Badge key={k} variant="secondary">
                    {v} {k}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-success" />
            {t("bk_security_title")}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>
            {t("bk_rls_note")}
          </p>
          <p>
            {t("bk_audit_note")}
          </p>
          <p className="flex items-start gap-2 text-warning-ink">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>
              {t("bk_sensitive_note")}
            </span>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

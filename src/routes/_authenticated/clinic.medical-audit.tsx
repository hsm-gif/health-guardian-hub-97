import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listMedicalAudit } from "@/lib/medical-audit.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/clinic/medical-audit")({
  component: MedicalAuditPage,
  head: () => ({
    meta: [
      { title: "Journal d'accès médical" },
      { name: "description", content: "Audit log médical détaillé conforme RGPD." },
    ],
  }),
});

function MedicalAuditPage() {
  const { t, lang } = useI18n();
  const fetchAudit = useServerFn(listMedicalAudit);
  const { data, isLoading } = useQuery({
    queryKey: ["medical-audit"],
    queryFn: () => fetchAudit({ data: { limit: 200 } }),
  });

  return (
    <div className="container mx-auto py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t("ma_title")}</h1>
        <p className="text-muted-foreground mt-1">
          {t("ma_subtitle")}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("ma_last_200")}</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading && <p className="text-muted-foreground">{t("state_loading")}</p>}
          {!isLoading && (data?.items?.length ?? 0) === 0 && (
            <p className="text-muted-foreground">{t("ma_empty")}</p>
          )}
          <div className="space-y-2">
            {data?.items?.map((row: any) => (
              <div key={row.id} className="flex items-start justify-between border-b py-2 text-sm">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{row.action}</Badge>
                    {row.resource_type && (
                      <span className="text-xs text-muted-foreground">{row.resource_type}</span>
                    )}
                  </div>
                  {row.patient_id && (
                    <Link
                      to="/patients/$id"
                      params={{ id: row.patient_id }}
                      className="text-xs underline text-primary"
                    >
                      {t("dash_patient")} {row.patient_id.slice(0, 8)}…
                    </Link>
                  )}
                  {row.reason && <p className="text-xs">{row.reason}</p>}
                </div>
                <div className="text-xs text-muted-foreground whitespace-nowrap">
                  {formatDateTime(row.created_at, lang)}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

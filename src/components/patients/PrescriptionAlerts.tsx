import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { errorText, fmt, useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import {
  acknowledgePrescriptionAlert,
  checkVisitInteractions,
  listPatientAlerts,
} from "@/lib/interactions.functions";

const SEVERITY_VARIANT: Record<string, "destructive" | "default" | "secondary" | "outline"> = {
  contraindicated: "destructive",
  major: "destructive",
  moderate: "default",
  minor: "secondary",
};

/**
 * Drug interaction alerts of a patient (P4 / M2), most recent first: open
 * alerts can be overridden with a reason, kept with the alert.
 */
export function PrescriptionAlerts({
  patientId,
  readOnly,
}: {
  patientId: string;
  readOnly?: boolean;
}) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const list = useServerFn(listPatientAlerts);
  const ack = useServerFn(acknowledgePrescriptionAlert);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const { data } = useQuery({
    queryKey: ["prescription-alerts", patientId],
    queryFn: () => list({ data: { patientId } }),
  });
  const items = data?.items ?? [];
  if (!items.length) return null;
  const open = items.filter((a) => !a.acknowledged_at);

  const acknowledge = async (id: string) => {
    try {
      await ack({ data: { id, reason: (reasons[id] ?? "").trim() } });
      toast.success(t("rx_alert_acknowledged"));
      await qc.invalidateQueries({ queryKey: ["prescription-alerts", patientId] });
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };

  return (
    <Card className={open.length ? "border-destructive/50" : undefined}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertTriangle className="h-4 w-4" />
          {t("rx_alerts_title")}
        </CardTitle>
        <p className="text-xs text-muted-foreground">{t("rx_alerts_note")}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.map((a) => (
          <div key={a.id} className="rounded-lg border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={SEVERITY_VARIANT[a.severity] ?? "outline"}>
                {t(`rx_sev_${a.severity}`)}
              </Badge>
              <span className="font-medium">
                {a.drug_a} + {a.drug_b}
              </span>
              <span className="ms-auto text-xs text-muted-foreground">
                {formatDateTime(a.created_at)}
              </span>
            </div>
            <p className="mt-1">{a.message}</p>
            {a.acknowledged_at ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("rx_alert_overridden")} {a.override_reason}
              </p>
            ) : (
              !readOnly && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Input
                    className="max-w-sm"
                    placeholder={t("rx_alert_reason")}
                    value={reasons[a.id] ?? ""}
                    onChange={(e) => setReasons((r) => ({ ...r, [a.id]: e.target.value }))}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={(reasons[a.id] ?? "").trim().length < 3}
                    onClick={() => void acknowledge(a.id)}
                  >
                    {t("rx_alert_ack")}
                  </Button>
                </div>
              )
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/** Runs the interaction check of a visit after saving it, and warns the doctor. */
export function useInteractionCheck(patientId: string) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const check = useServerFn(checkVisitInteractions);
  return async (visitId: string) => {
    try {
      const { alerts } = await check({ data: { visitId } });
      if (alerts.length) {
        toast.warning(fmt(t("rx_interactions_found"), { n: alerts.length }), { duration: 10_000 });
        await qc.invalidateQueries({ queryKey: ["prescription-alerts", patientId] });
      }
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };
}

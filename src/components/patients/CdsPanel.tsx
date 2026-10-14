import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Shield,
  ShieldAlert,
  AlertTriangle,
  AlertCircle,
  Info,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { analyzePrescriptionSafety } from "@/lib/cds.functions";
import { aiErrorMessage } from "@/lib/ai-errors";
import { useI18n } from "@/lib/i18n";

type Severity = "info" | "warning" | "danger" | "critical";
type Risk = "low" | "moderate" | "high" | "critical";

type Alert = {
  type: string;
  severity: Severity;
  medications: string[];
  title: string;
  explanation: string;
  recommendation: string;
};

type Result = {
  overall_risk: Risk;
  summary: string;
  alerts: Alert[];
};

export function CdsPanel({
  patientId,
  draft,
}: {
  patientId: string;
  draft: { medication: string; dosage?: string; frequency?: string; duration?: string };
}) {
  const { t } = useI18n();
  const analyzeFn = useServerFn(analyzePrescriptionSafety);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const run = async () => {
    if (!draft.medication.trim()) {
      toast.error(t("cds_med_required"));
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const r = await analyzeFn({
        data: {
          patientId,
          drafts: [
            {
              medication: draft.medication.trim(),
              dosage: draft.dosage?.trim() || "",
              frequency: draft.frequency?.trim() || "",
              duration: draft.duration?.trim() || "",
            },
          ],
        },
      });
      setResult(r as Result);
    } catch (e: any) {
      toast.error(aiErrorMessage(t, e.message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-4 space-y-3 border-primary/30">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" />
          <h4 className="font-semibold text-sm">{t("cds_title")}</h4>
        </div>
        <Button size="sm" onClick={run} disabled={loading}>
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldAlert className="h-4 w-4" />
          )}
          {t("common_analyse")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t("cds_desc")}</p>

      {result && <RiskSummary risk={result.overall_risk} summary={result.summary} />}

      {result?.alerts.map((a, i) => (
        <AlertRow key={i} alert={a} />
      ))}

      {result && result.alerts.length === 0 && (
        <div className="flex items-center gap-2 rounded-md bg-success/10 p-3 text-sm text-success">
          <CheckCircle2 className="h-4 w-4" />
          {t("cds_no_risk")}
        </div>
      )}
    </Card>
  );
}

function RiskSummary({ risk, summary }: { risk: Risk; summary: string }) {
  const { t } = useI18n();
  const map: Record<Risk, { label: string; cls: string; icon: any }> = {
    low: {
      label: t("cds_risk_low"),
      cls: "bg-success/10 text-success border-success/30",
      icon: CheckCircle2,
    },
    moderate: {
      label: t("cds_risk_moderate"),
      cls: "bg-warning/10 text-warning-ink border-warning/30",
      icon: AlertTriangle,
    },
    high: {
      label: t("cds_risk_high"),
      cls: "bg-warning/10 text-warning-ink border-warning/30",
      icon: AlertTriangle,
    },
    critical: {
      label: t("cds_risk_critical"),
      cls: "bg-destructive/10 text-destructive border-destructive/30",
      icon: AlertCircle,
    },
  };
  const m = map[risk];
  const Icon = m.icon;
  return (
    <div className={`rounded-md border p-3 text-sm ${m.cls}`}>
      <div className="flex items-center gap-2 font-semibold">
        <Icon className="h-4 w-4" /> {m.label}
      </div>
      <p className="mt-1 text-xs">{summary}</p>
    </div>
  );
}

function AlertRow({ alert }: { alert: Alert }) {
  const { t } = useI18n();
  const sevMap: Record<Severity, { cls: string; icon: any }> = {
    info: { cls: "border-info/30 bg-info/5", icon: Info },
    warning: { cls: "border-warning/30 bg-warning/5", icon: AlertTriangle },
    danger: { cls: "border-destructive/30 bg-destructive/5", icon: AlertTriangle },
    critical: { cls: "border-destructive/40 bg-destructive/5", icon: AlertCircle },
  };
  const m = sevMap[alert.severity] ?? sevMap.warning;
  const Icon = m.icon;
  const typeLabel: Record<string, string> = {
    interaction: t("cds_interaction"),
    allergy: t("cds_allergy"),
    dosage: t("cds_dosage"),
    contraindication: t("cds_contraindication"),
    duplicate: t("cds_duplicate"),
  };
  return (
    <div className={`rounded-md border p-3 text-sm space-y-1.5 ${m.cls}`}>
      <div className="flex items-start gap-2">
        <Icon className="h-4 w-4 mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline" className="text-[10px] uppercase">
              {typeLabel[alert.type] ?? alert.type}
            </Badge>
            <span className="font-medium">{alert.title}</span>
          </div>
          {alert.medications?.length > 0 && (
            <p className="text-xs text-muted-foreground mt-0.5">{alert.medications.join(" + ")}</p>
          )}
          <p className="text-xs mt-1">{alert.explanation}</p>
          {alert.recommendation && (
            <p className="text-xs mt-1">
              <span className="font-semibold">{t("cds_recommendation")} </span>
              {alert.recommendation}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

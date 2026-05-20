import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Shield, ShieldAlert, AlertTriangle, AlertCircle, Info, Loader2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { analyzePrescriptionSafety } from "@/lib/cds.functions";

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
  const analyzeFn = useServerFn(analyzePrescriptionSafety);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const run = async () => {
    if (!draft.medication.trim()) {
      toast.error("Renseignez le médicament avant l'analyse");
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
      toast.error(e.message ?? "Erreur");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-4 space-y-3 border-primary/30">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" />
          <h4 className="font-semibold text-sm">Décision clinique assistée</h4>
        </div>
        <Button size="sm" onClick={run} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldAlert className="h-4 w-4" />}
          Analyser
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Vérifie interactions, allergies, posologie et contre-indications selon le dossier patient.
      </p>

      {result && <RiskSummary risk={result.overall_risk} summary={result.summary} />}

      {result?.alerts.map((a, i) => (
        <AlertRow key={i} alert={a} />
      ))}

      {result && result.alerts.length === 0 && (
        <div className="flex items-center gap-2 rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-4 w-4" />
          Aucun risque détecté.
        </div>
      )}
    </Card>
  );
}

function RiskSummary({ risk, summary }: { risk: Risk; summary: string }) {
  const map: Record<Risk, { label: string; cls: string; icon: any }> = {
    low: {
      label: "Risque faible",
      cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
      icon: CheckCircle2,
    },
    moderate: {
      label: "Risque modéré",
      cls: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30",
      icon: AlertTriangle,
    },
    high: {
      label: "Risque élevé",
      cls: "bg-orange-500/10 text-orange-700 dark:text-orange-400 border-orange-500/30",
      icon: AlertTriangle,
    },
    critical: {
      label: "Risque critique",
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
  const sevMap: Record<Severity, { cls: string; icon: any }> = {
    info: { cls: "border-blue-500/30 bg-blue-500/5", icon: Info },
    warning: { cls: "border-amber-500/30 bg-amber-500/5", icon: AlertTriangle },
    danger: { cls: "border-orange-500/30 bg-orange-500/5", icon: AlertTriangle },
    critical: { cls: "border-destructive/40 bg-destructive/5", icon: AlertCircle },
  };
  const m = sevMap[alert.severity] ?? sevMap.warning;
  const Icon = m.icon;
  const typeLabel: Record<string, string> = {
    interaction: "Interaction",
    allergy: "Allergie",
    dosage: "Posologie",
    contraindication: "Contre-indication",
    duplicate: "Doublon",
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
            <p className="text-xs text-muted-foreground mt-0.5">
              {alert.medications.join(" + ")}
            </p>
          )}
          <p className="text-xs mt-1">{alert.explanation}</p>
          {alert.recommendation && (
            <p className="text-xs mt-1">
              <span className="font-semibold">Recommandation : </span>
              {alert.recommendation}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

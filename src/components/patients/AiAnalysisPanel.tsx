import { useState } from "react";
import {
  Loader2,
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  Sparkles,
  Pill,
  Check,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useI18n } from "@/lib/i18n";
import { analyzePrescription } from "@/lib/ai-prescription.functions";
import { aiErrorMessage } from "@/lib/ai-errors";

type SuggestedMed = {
  name: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  rationale?: string;
};

type Result = {
  severity: "safe" | "warning" | "danger";
  summary: string;
  interactions: { drug: string; risk: string; explanation: string }[];
  allergy_alerts: string[];
  dosage_advice: string;
  recommendations: string;
  suggested_diagnoses?: string[];
  suggested_medications?: SuggestedMed[];
};

const severityMap = {
  safe: {
    icon: ShieldCheck,
    color: "bg-success/10 text-success border-success/30",
    key: "severity_safe" as const,
  },
  warning: {
    icon: AlertTriangle,
    color: "bg-warning/10 text-warning-ink border-warning/30",
    key: "severity_warning" as const,
  },
  danger: {
    icon: ShieldAlert,
    color: "bg-destructive/10 text-destructive border-destructive/30",
    key: "severity_danger" as const,
  },
};

type FormShape = {
  medication: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
};

export function AiAnalysisPanel({
  patientId,
  form,
  onApplyMedication,
}: {
  patientId: string;
  form: FormShape;
  onApplyMedication?: (m: SuggestedMed) => void;
}) {
  const { t, lang } = useI18n();
  const [symptoms, setSymptoms] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fn = useServerFn(analyzePrescription);

  const canRun = !!form.medication.trim() || !!symptoms.trim();

  const run = async () => {
    if (!canRun) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fn({
        data: {
          patient_id: patientId,
          medication: form.medication || undefined,
          dosage: form.dosage || undefined,
          frequency: form.frequency || undefined,
          duration: form.duration || undefined,
          symptoms: symptoms || undefined,
          language: lang,
        },
      });
      if (res.ok) setResult(res.result as Result);
      else setError(aiErrorMessage(t, res.error));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("ai_failed"));
    } finally {
      setLoading(false);
    }
  };

  const sev = result ? severityMap[result.severity] : null;
  const SevIcon = sev?.icon;

  return (
    <div className="rounded-lg border bg-muted/30 p-3 space-y-3">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" />
        <h4 className="font-medium text-sm">{t("ai_consult")}</h4>
      </div>

      <div>
        <Label className="text-xs">{t("symptoms_label")}</Label>
        <Textarea
          aria-label={t("symptoms_label")}
          rows={3}
          value={symptoms}
          onChange={(e) => setSymptoms(e.target.value)}
          placeholder={t("symptoms_hint")}
        />
      </div>

      <Button
        type="button"
        size="sm"
        onClick={run}
        disabled={loading || !canRun}
        className="w-full"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> {t("ai_analyzing")}
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4" /> {t("ai_analyze")}
          </>
        )}
      </Button>

      {error && (
        <Alert variant="destructive">
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      {result && sev && SevIcon && (
        <div className="space-y-2">
          <div className={`flex items-start gap-2 rounded-md border p-2 ${sev.color}`}>
            <SevIcon className="h-4 w-4 mt-0.5 shrink-0" />
            <div className="text-xs space-y-1">
              <Badge variant="outline" className={sev.color}>
                {t(sev.key)}
              </Badge>
              <p>{result.summary}</p>
            </div>
          </div>

          {result.suggested_medications && result.suggested_medications.length > 0 && (
            <div className="rounded-md border bg-background p-2 space-y-2">
              <p className="text-xs font-medium flex items-center gap-1">
                <Pill className="h-3.5 w-3.5 text-primary" /> {t("suggested_medications")}
              </p>
              {result.suggested_medications.map((m, i) => (
                <div
                  key={i}
                  className="rounded border-s-2 border-primary ps-2 py-1 text-xs space-y-0.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{m.name}</p>
                    {onApplyMedication && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2"
                        onClick={() => onApplyMedication(m)}
                      >
                        <Check className="h-3 w-3" /> {t("apply")}
                      </Button>
                    )}
                  </div>
                  <p className="text-muted-foreground">
                    {[m.dosage, m.frequency, m.duration].filter(Boolean).join(" · ")}
                  </p>
                  {m.rationale && <p className="text-muted-foreground italic">{m.rationale}</p>}
                </div>
              ))}
            </div>
          )}

          <Accordion type="multiple" className="text-xs">
            {result.suggested_diagnoses && result.suggested_diagnoses.length > 0 && (
              <AccordionItem value="dx">
                <AccordionTrigger className="py-2">{t("suggested_diagnoses")}</AccordionTrigger>
                <AccordionContent>
                  <ul className="list-disc ps-4 space-y-1">
                    {result.suggested_diagnoses.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </AccordionContent>
              </AccordionItem>
            )}
            {result.interactions.length > 0 && (
              <AccordionItem value="int">
                <AccordionTrigger className="py-2">
                  {t("drug_interactions")} ({result.interactions.length})
                </AccordionTrigger>
                <AccordionContent className="space-y-1">
                  {result.interactions.map((i, idx) => (
                    <div key={idx} className="border-s-2 border-warning ps-2">
                      <p className="font-medium">
                        {i.drug}{" "}
                        <Badge variant="outline" className="ms-1">
                          {i.risk}
                        </Badge>
                      </p>
                      <p className="text-muted-foreground">{i.explanation}</p>
                    </div>
                  ))}
                </AccordionContent>
              </AccordionItem>
            )}
            {result.allergy_alerts.length > 0 && (
              <AccordionItem value="all">
                <AccordionTrigger className="py-2">
                  {t("allergy_alerts")} ({result.allergy_alerts.length})
                </AccordionTrigger>
                <AccordionContent>
                  <ul className="list-disc ps-4 space-y-1">
                    {result.allergy_alerts.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </AccordionContent>
              </AccordionItem>
            )}
            {result.dosage_advice && (
              <AccordionItem value="dose">
                <AccordionTrigger className="py-2">{t("dosage_advice")}</AccordionTrigger>
                <AccordionContent>{result.dosage_advice}</AccordionContent>
              </AccordionItem>
            )}
            {result.recommendations && (
              <AccordionItem value="rec">
                <AccordionTrigger className="py-2">{t("recommendations")}</AccordionTrigger>
                <AccordionContent>{result.recommendations}</AccordionContent>
              </AccordionItem>
            )}
          </Accordion>
        </div>
      )}

      <p className="text-[10px] text-muted-foreground italic">{t("ai_disclaimer")}</p>
    </div>
  );
}

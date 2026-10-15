import { useQuery } from "@tanstack/react-query";
import {
  FileText,
  FlaskConical,
  History,
  Pill,
  ScanLine,
  Stethoscope,
  Syringe,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LoadingState } from "@/components/common/PageStates";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import {
  groupByYear,
  timelineEvents,
  type TimelineKind,
  type TimelineSources,
} from "@/lib/patient-timeline";
import { cn } from "@/lib/utils";

const KIND: Record<TimelineKind, { icon: LucideIcon; tone: string }> = {
  visit: { icon: Stethoscope, tone: "text-primary" },
  prescription: { icon: Pill, tone: "text-terracotta-ink" },
  vaccination: { icon: Syringe, tone: "text-emerald-ink" },
  history: { icon: History, tone: "text-muted-foreground" },
  file: { icon: FileText, tone: "text-muted-foreground" },
  lab: { icon: FlaskConical, tone: "text-gold-ink" },
  imaging: { icon: ScanLine, tone: "text-primary" },
};

const LIMIT = 200;

/**
 * Patient timeline (É8 "frise"): every event of the record in one
 * chronological view. Same tables and access rules as the record tabs; the
 * confidential note of a visit is never read. No ornament behind the data:
 * the frieze is only the vertical rule and the markers.
 */
export function PatientTimeline({
  patientId,
  onOpenTab,
}: {
  patientId: string;
  onOpenTab: (tab: string) => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["patient-timeline", patientId],
    queryFn: async (): Promise<TimelineSources> => {
      const [visits, prescriptions, vaccinations, history, files, labs, imaging] =
        await Promise.all([
          supabase
            .from("visits")
            .select("id, visit_date, diagnosis, symptoms")
            .eq("patient_id", patientId)
            .limit(LIMIT),
          supabase
            .from("prescriptions")
            .select("id, created_at, medication, dosage, revoked_at")
            .eq("patient_id", patientId)
            .limit(LIMIT),
          supabase
            .from("vaccinations")
            .select("id, administered_on, vaccine, lot_number")
            .eq("patient_id", patientId)
            .limit(LIMIT),
          supabase
            .from("medical_history")
            .select("id, occurred_at, created_at, type, description")
            .eq("patient_id", patientId)
            .limit(LIMIT),
          supabase
            .from("medical_files")
            .select("id, created_at, file_name, category")
            .eq("patient_id", patientId)
            .limit(LIMIT),
          supabase
            .from("lab_samples")
            .select("id, collected_at, test_type, status, validated_at")
            .eq("patient_id", patientId)
            .limit(LIMIT),
          supabase
            .from("dicom_studies")
            .select("id, study_date, created_at, modality, description")
            .eq("patient_id", patientId)
            .limit(LIMIT),
        ]);
      // A source the reader may not see (row-level security) is simply empty.
      return {
        visits: visits.data ?? [],
        prescriptions: prescriptions.data ?? [],
        vaccinations: vaccinations.data ?? [],
        history: history.data ?? [],
        files: files.data ?? [],
        labs: labs.data ?? [],
        imaging: imaging.data ?? [],
      };
    },
  });

  if (isLoading) return <LoadingState />;
  return <TimelineView sources={data ?? {}} onOpenTab={onOpenTab} />;
}

/** The frieze itself, from already loaded sources (also shown on /design). */
export function TimelineView({
  sources,
  onOpenTab,
}: {
  sources: TimelineSources;
  onOpenTab?: (tab: string) => void;
}) {
  const { t, lang } = useI18n();
  const years = groupByYear(timelineEvents(sources));

  return (
    <Card className="p-5">
      <p className="text-sm text-muted-foreground">{t("tl_intro")}</p>
      {years.length === 0 ? (
        <p className="mt-6 text-sm">{t("tl_empty")}</p>
      ) : (
        <div className="mt-6 space-y-8">
          {years.map(({ year, events }) => (
            <section key={year} aria-labelledby={`tl-${year}`}>
              <h3 id={`tl-${year}`} className="font-display text-lg font-semibold">
                {year}
              </h3>
              <ol className="relative mt-3 ms-3 border-s-2 border-border ps-6">
                {events.map((e) => {
                  const k = KIND[e.kind];
                  const Icon = k.icon;
                  const body = (
                    <>
                      <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className={cn("font-semibold", k.tone)}>
                          {t(`tl_kind_${e.kind}`)}
                        </span>
                        <span>{formatDate(e.date, lang)}</span>
                        {e.flag && (
                          <Badge variant="outline" className="text-[10px]">
                            {t(e.flag === "revoked" ? "tl_revoked" : "tl_pending")}
                          </Badge>
                        )}
                      </span>
                      {/* Typed data, in any script: its own direction (e.g. "5 mg" in Arabic). */}
                      {e.title && (
                        <span className="mt-0.5 block font-medium">
                          <bdi>{e.title}</bdi>
                        </span>
                      )}
                      {e.detail && (
                        <span className="mt-0.5 block text-sm text-muted-foreground">
                          <bdi>{e.detail}</bdi>
                        </span>
                      )}
                    </>
                  );
                  return (
                    <li key={`${e.kind}-${e.id}`} className="relative pb-5 last:pb-0">
                      <span
                        className="absolute -start-[37px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full border bg-card"
                        aria-hidden="true"
                      >
                        <Icon className={cn("h-3.5 w-3.5", k.tone)} />
                      </span>
                      {e.tab && onOpenTab ? (
                        <button
                          type="button"
                          onClick={() => onOpenTab(e.tab!)}
                          className="block w-full rounded-md text-start hover:bg-muted/50 focus-visible:bg-muted/50"
                        >
                          {body}
                        </button>
                      ) : (
                        <div>{body}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </Card>
  );
}

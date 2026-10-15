import {
  AlertTriangle,
  ClipboardList,
  FileText,
  FlaskConical,
  HeartPulse,
  ImageIcon,
  Pill,
  Stethoscope,
  Syringe,
  type LucideIcon,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { calcAge, formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PatientRecord, RecordSection } from "@/lib/patient-record";
import { SECTION_TITLE } from "@/lib/record-print";

// On-screen medical record of the patient (their own, or shared with a link).
// Same content and order as the printed document (src/lib/record-print.ts).

const ICON: Record<RecordSection, LucideIcon> = {
  history: ClipboardList,
  diagnoses: HeartPulse,
  visits: Stethoscope,
  treatments: Pill,
  vaccinations: Syringe,
  labs: FlaskConical,
  imaging: ImageIcon,
  documents: FileText,
};

function Row({ date, children }: { date: string | null; children: React.ReactNode }) {
  const { lang } = useI18n();
  return (
    <li className="flex gap-3 border-b py-2 last:border-0">
      <span className="w-24 shrink-0 text-sm text-muted-foreground">
        {formatDate(date, lang) || "—"}
      </span>
      <div className="min-w-0 flex-1 text-sm">{children}</div>
    </li>
  );
}

function Section({ record, section }: { record: PatientRecord; section: RecordSection }) {
  const { t, lang } = useI18n();
  const Icon = ICON[section];
  const empty = <p className="text-sm italic text-muted-foreground">{t("rec_empty")}</p>;
  const by = (doctor: string | null) =>
    doctor ? <span className="text-muted-foreground"> · {doctor}</span> : null;

  let body: React.ReactNode;
  switch (section) {
    case "history":
      body = record.history.length ? (
        <ul>
          {record.history.map((h, i) => (
            <Row key={i} date={h.date}>
              <Badge variant="secondary" className="me-2">
                {t(h.type)}
              </Badge>
              {h.description}
              {by(h.doctor)}
            </Row>
          ))}
        </ul>
      ) : (
        empty
      );
      break;
    case "diagnoses":
      body = record.diagnoses.length ? (
        <ul>
          {record.diagnoses.map((d, i) => (
            <Row key={i} date={d.date}>
              <span className="font-medium">
                {lang === "ar" ? (d.name_ar ?? d.name_fr) : (d.name_fr ?? d.name_ar)}
              </span>{" "}
              <Badge variant="outline">{t(`rec_cert_${d.certainty}`)}</Badge>
              {d.is_primary && <Badge className="ms-1">{t("rec_primary")}</Badge>}
              {by(d.doctor)}
              {d.notes && <p className="text-muted-foreground">{d.notes}</p>}
            </Row>
          ))}
        </ul>
      ) : (
        empty
      );
      break;
    case "visits":
      body = record.visits.length ? (
        <ul>
          {record.visits.map((v, i) => (
            <Row key={i} date={v.date}>
              <p className="font-medium">
                {v.doctor ?? t("doctor")}
                {v.specialty && (
                  <span className="font-normal text-muted-foreground"> · {v.specialty}</span>
                )}
              </p>
              {v.symptoms && (
                <p>
                  <span className="text-muted-foreground">{t("rec_symptoms")} : </span>
                  {v.symptoms}
                </p>
              )}
              {v.diagnosis && (
                <p>
                  <span className="text-muted-foreground">{t("rec_col_diagnosis")} : </span>
                  {v.diagnosis}
                </p>
              )}
              {v.notes && <p className="whitespace-pre-wrap text-muted-foreground">{v.notes}</p>}
            </Row>
          ))}
        </ul>
      ) : (
        empty
      );
      break;
    case "treatments":
      body = record.treatments.length ? (
        <ul>
          {record.treatments.map((p, i) => (
            <Row key={i} date={p.date}>
              <span className={p.revoked ? "font-medium line-through" : "font-medium"}>
                {p.medication}
              </span>{" "}
              {[p.dosage, p.frequency, p.duration].filter(Boolean).map((x, j) => (
                <bdi key={j} className="text-muted-foreground">
                  {j ? " · " : ""}
                  {x}
                </bdi>
              ))}
              {p.revoked && (
                <Badge variant="destructive" className="ms-2">
                  {t("rec_revoked")}
                </Badge>
              )}
              {by(p.doctor)}
              {p.notes && <p className="text-muted-foreground">{p.notes}</p>}
            </Row>
          ))}
        </ul>
      ) : (
        empty
      );
      break;
    case "vaccinations":
      body = record.vaccinations.length ? (
        <ul>
          {record.vaccinations.map((v, i) => (
            <Row key={i} date={v.date}>
              <span className="font-medium">{v.vaccine}</span>
              {v.lot_number && (
                <span className="text-muted-foreground">
                  {" "}
                  · {t("rec_col_lot")} <span className="num-ltr">{v.lot_number}</span>
                </span>
              )}
            </Row>
          ))}
        </ul>
      ) : (
        empty
      );
      break;
    case "labs":
      body = record.labs.length ? (
        <ul>
          {record.labs.map((l, i) => (
            <Row key={i} date={l.collected_at}>
              <p className="font-medium">
                {l.test_type}
                {l.lab && <span className="font-normal text-muted-foreground"> · {l.lab}</span>}
              </p>
              {l.results.length ? (
                <table className="mt-1 w-full text-sm">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th className="text-start font-normal">{t("rec_col_analyte")}</th>
                      <th className="text-start font-normal">{t("rec_col_result")}</th>
                      <th className="text-start font-normal">{t("rec_col_reference")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {l.results.map((r, j) => {
                      const abnormal = !!r.flag && r.flag !== "N";
                      return (
                        <tr key={j}>
                          <td>{r.analyte}</td>
                          <td className={abnormal ? "font-semibold text-destructive" : ""}>
                            <span className="num-ltr">
                              {r.value} {r.unit}
                              {abnormal ? ` (${r.flag})` : ""}
                            </span>
                          </td>
                          <td className="text-muted-foreground">
                            <span className="num-ltr">
                              {r.ref_text ??
                                (r.ref_low != null || r.ref_high != null
                                  ? `${r.ref_low ?? ""} – ${r.ref_high ?? ""}`
                                  : "—")}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <p className="text-muted-foreground">{t("rec_no_results")}</p>
              )}
            </Row>
          ))}
        </ul>
      ) : (
        empty
      );
      break;
    case "imaging":
      body = record.imaging.length ? (
        <ul>
          {record.imaging.map((s, i) => (
            <Row key={i} date={s.date}>
              {s.modality && (
                <Badge variant="secondary" className="me-2">
                  {s.modality}
                </Badge>
              )}
              {s.description ?? "—"}
            </Row>
          ))}
        </ul>
      ) : (
        empty
      );
      break;
    case "documents":
      body = record.documents.length ? (
        <>
          <ul>
            {record.documents.map((f, i) => (
              <Row key={i} date={f.date}>
                <bdi>{f.file_name}</bdi>
                {f.category && <span className="text-muted-foreground"> · {f.category}</span>}
              </Row>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">{t("rec_documents_note")}</p>
        </>
      ) : (
        empty
      );
      break;
  }

  return (
    <Card id={`rec-${section}`}>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
          {t(SECTION_TITLE[section])}
          <Badge variant="outline" className="ms-auto">
            {record[section].length}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}

export function RecordView({ record }: { record: PatientRecord }) {
  const { t, lang } = useI18n();
  const p = record.patient;
  const age = calcAge(p.date_of_birth);
  const fields: [string, React.ReactNode][] = [
    [
      t("rec_birth"),
      p.date_of_birth
        ? `${formatDate(p.date_of_birth, lang)}${age != null ? ` (${t("rec_age").replace("{age}", String(age))})` : ""}`
        : "—",
    ],
    [t("rec_sex"), p.gender ? t(p.gender) : "—"],
    [t("rec_blood"), p.blood_type ?? "—"],
    [t("rec_phone"), p.phone ? <span className="num-ltr">{p.phone}</span> : "—"],
  ];
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">{p.full_name}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {fields.map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <dt className="text-muted-foreground">{k} :</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="flex items-start gap-2 rounded-md border border-destructive/40 p-3 text-sm">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
              aria-hidden="true"
            />
            <p>
              <span className="font-semibold">{t("rec_allergies")} : </span>
              {p.allergies.length ? p.allergies.join(" · ") : t("rec_allergies_none")}
            </p>
          </div>
        </CardContent>
      </Card>
      {record.sections.map((s) => (
        <Section key={s} record={record} section={s} />
      ))}
    </div>
  );
}

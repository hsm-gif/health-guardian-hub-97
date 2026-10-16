import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, Lock, FileText } from "lucide-react";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import { antibiogramMatrix, type MicroIsolate, type MicroReport } from "@/lib/lab/micro";

export const Route = createFileRoute("/r/$token")({
  component: ResultsPortal,
  head: () => ({
    meta: [{ title: "Mes résultats" }, { name: "robots", content: "noindex,nofollow" }],
  }),
});

type Meta = { initials: string; collectedAt: string; status: string };
type LabResult = {
  analyte: string;
  value: string;
  unit: string | null;
  ref_low: number | null;
  ref_high: number | null;
  ref_text: string | null;
  flag: string | null;
  observed_at: string | null;
  performed_by: string | null;
  section: string | null;
};
type Micro = {
  report: MicroReport;
  isolates: Omit<MicroIsolate, "id">[];
} | null;
type Sample = {
  id: string;
  patient_name: string;
  collected_at: string;
  test_type: string;
  validated_at: string | null;
};

function ResultsPortal() {
  const { t, lang } = useI18n();
  const { token } = Route.useParams();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [data, setData] = useState<{ sample: Sample; results: LabResult[]; micro?: Micro } | null>(
    null,
  );
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/public/results/${token}`);
        if (!res.ok) {
          setError(res.status === 410 ? t("res_link_expired") : t("tc_join_invalid"));
        } else {
          setMeta(await res.json());
        }
      } catch {
        setError(t("common_network_error"));
      } finally {
        setLoadingMeta(false);
      }
    })();
  }, [token]);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setVerifying(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/results/${token}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (res.status === 429) {
        setError(t("res_too_many_attempts"));
      } else if (res.status === 410) {
        setError(t("res_link_expired"));
      } else if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setAttemptsLeft(body.attemptsLeft ?? null);
        setError(t("res_wrong_pin"));
      } else {
        const body = await res.json();
        setData(body);
      }
    } catch {
      setError(t("common_network_error"));
    } finally {
      setVerifying(false);
    }
  }

  if (loadingMeta)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );

  if (!meta)
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>{t("res_unavailable")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">{error ?? t("res_inactive")}</p>
          </CardContent>
        </Card>
      </div>
    );

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-6">
      <Card className="w-full max-w-2xl">
        {!data ? (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lock className="size-5" /> {t("res_access_title")} — {meta.initials}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-4 text-sm text-muted-foreground">
                {fmt(t("res_sample_of"), { date: formatDate(meta.collectedAt, lang) })}{" "}
                {t("res_enter_pin")}
              </p>
              <form onSubmit={verify} className="space-y-3">
                <Label htmlFor="pin">PIN</Label>
                <Input
                  id="pin"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  required
                />
                {error && (
                  <p className="text-sm text-destructive">
                    {error}
                    {attemptsLeft !== null &&
                      ` (${fmt(t("res_attempts_left"), { n: attemptsLeft })})`}
                  </p>
                )}
                <Button type="submit" disabled={verifying || pin.length !== 6} className="w-full">
                  {verifying && <Loader2 className="me-2 size-4 animate-spin" />}
                  {t("res_open")}
                </Button>
              </form>
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="size-5" /> {t("res_results")} — {data.sample.patient_name}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {data.sample.test_type} • {t("res_collected_on")}{" "}
                {formatDateTime(data.sample.collected_at, lang)}
                {data.sample.validated_at && (
                  <>
                    {" • "}
                    {t("res_validated_on")} {formatDateTime(data.sample.validated_at, lang)}
                  </>
                )}
              </p>
            </CardHeader>
            <CardContent>
              <table className="w-full text-sm">
                <thead className="border-b text-start">
                  <tr>
                    <th className="py-2">{t("res_analyte")}</th>
                    <th>{t("res_value")}</th>
                    <th>{t("res_ref")}</th>
                    <th>{t("res_flag")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((r, i) => (
                    <Fragment key={i}>
                      {r.section && (i === 0 || data.results[i - 1].section !== r.section) && (
                        <tr className="bg-muted/50">
                          <td colSpan={4} className="px-1 py-1.5 text-xs font-semibold uppercase">
                            {t(`lis_section_${r.section}`)}
                          </td>
                        </tr>
                      )}
                      <tr className="border-b last:border-0">
                        <td className="py-2 font-medium">
                          {r.analyte}
                          {r.performed_by && (
                            <p className="text-xs font-normal text-muted-foreground">
                              {t("ref_performed_by").replace("{lab}", r.performed_by)}
                            </p>
                          )}
                        </td>
                        <td>
                          {r.value} {r.unit ?? ""}
                        </td>
                        <td className="text-muted-foreground">
                          {r.ref_text ??
                            (r.ref_low !== null && r.ref_high !== null
                              ? `${r.ref_low} – ${r.ref_high}`
                              : "—")}
                        </td>
                        <td>
                          {r.flag && (
                            <Badge variant={r.flag && r.flag !== "N" ? "destructive" : "secondary"}>
                              {r.flag}
                            </Badge>
                          )}
                        </td>
                      </tr>
                    </Fragment>
                  ))}
                  {data.results.length === 0 && !data.micro && (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-muted-foreground">
                        {t("res_no_final")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {data.micro && <MicroSection micro={data.micro} />}
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}

/** Signed microbiology report: culture, organisms and antibiogram (L9). */
function MicroSection({ micro }: { micro: NonNullable<Micro> }) {
  const { t } = useI18n();
  const r = micro.report;
  const isolates = micro.isolates.map((i, n) => ({ ...i, id: String(n) }));
  const matrix = antibiogramMatrix(isolates);
  const text = (label: string, v: string | null) =>
    v ? (
      <div>
        <p className="font-medium">{label}</p>
        <p className="whitespace-pre-wrap text-muted-foreground">{v}</p>
      </div>
    ) : null;
  return (
    <section className="mt-6 space-y-3 border-t pt-4 text-sm" aria-label={t("micro_report_title")}>
      <h2 className="text-base font-semibold">{t("micro_report_title")}</h2>
      {text(t("micro_specimen"), r.specimen)}
      {text(t("micro_macroscopy"), r.macroscopy)}
      {text(t("micro_microscopy"), r.microscopy)}
      <div>
        <p className="font-medium">{t("micro_culture")}</p>
        <Badge variant={r.culture_status === "positive" ? "destructive" : "secondary"}>
          {t(`micro_cs_${r.culture_status}`)}
        </Badge>
        {r.culture && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{r.culture}</p>}
      </div>
      {micro.isolates.map((i) => (
        <p key={i.position}>
          <span className="font-medium">
            {t("micro_isolate")} {i.position}
          </span>{" "}
          : <em dir="ltr">{i.organism}</em>
          {i.quantity && <span dir="ltr"> — {i.quantity}</span>}
        </p>
      ))}
      {matrix.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b">
              <tr>
                <th className="py-1 text-start">{t("micro_antibiotic")}</th>
                {micro.isolates.map((i) => (
                  <th key={i.position} className="text-center">
                    {t("micro_isolate")} {i.position}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.map((m) => (
                <tr key={m.antibiotic} className="border-b last:border-0">
                  <td className="py-1">{m.antibiotic}</td>
                  {m.cells.map((c, k) => (
                    <td
                      key={k}
                      className={`text-center ${c === "R" ? "font-bold text-destructive" : ""}`}
                    >
                      {c ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-xs text-muted-foreground">{t("micro_legend")}</p>
        </div>
      )}
      {text(t("micro_conclusion"), r.conclusion)}
    </section>
  );
}

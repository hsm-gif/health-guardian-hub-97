import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText, Loader2, Printer, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PrescriptionPrintDialog } from "@/components/patients/PrescriptionPrintDialog";

// Receptionist and nurse (secret médical, step 3): the prescriptions of their
// doctors, to print. Only the ordonnance itself, never the rest of the record
// (view staff_prescriptions).
export const Route = createFileRoute("/_authenticated/ordonnances")({
  component: StaffPrescriptionsPage,
});

type Line = {
  id: string;
  visit_id: string | null;
  doctor_id: string;
  doctor_name: string | null;
  patient_id: string;
  patient_name: string;
  patient_date_of_birth: string | null;
  medication: string;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  notes: string | null;
  created_at: string;
  signed_at: string | null;
  revoked_at: string | null;
  qr_token: string | null;
};

function StaffPrescriptionsPage() {
  const { t, lang } = useI18n();
  const [doctor, setDoctor] = useState("all");
  const [q, setQ] = useState("");
  const [print, setPrint] = useState<Line[] | null>(null);

  const { data: lines = [], isLoading } = useQuery({
    queryKey: ["staff-prescriptions"],
    queryFn: async () => {
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from("staff_prescriptions")
        .select("*")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as Line[];
    },
  });

  const doctors = useMemo(
    () => [...new Map(lines.map((l) => [l.doctor_id, l.doctor_name ?? "—"])).entries()],
    [lines],
  );

  // One ordonnance = the lines of the same consultation.
  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const map = new Map<string, Line[]>();
    for (const l of lines) {
      if (doctor !== "all" && l.doctor_id !== doctor) continue;
      if (needle && !l.patient_name.toLowerCase().includes(needle)) continue;
      const key = l.visit_id ?? l.id;
      map.set(key, [...(map.get(key) ?? []), l]);
    }
    return [...map.values()];
  }, [lines, doctor, q]);

  return (
    <div className="container mx-auto max-w-4xl space-y-4 p-4">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <FileText className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t("nav_staff_prescriptions")}</h1>
          <p className="text-sm text-muted-foreground">{t("staff_rx_intro")}</p>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("staff_rx_search")}
          aria-label={t("staff_rx_search")}
        />
        {doctors.length > 1 && (
          <Select value={doctor} onValueChange={setDoctor}>
            <SelectTrigger className="sm:w-64" aria-label={t("doctor")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("staff_rx_all_doctors")}</SelectItem>
              {doctors.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {isLoading ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin" />
      ) : groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("no_prescriptions")}</p>
      ) : (
        <div className="grid gap-3">
          {groups.map((g) => {
            const first = g[0];
            const signed = g.some((l) => l.signed_at && !l.revoked_at);
            return (
              <Card key={first.visit_id ?? first.id}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{first.patient_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {first.doctor_name} · {formatDate(first.created_at, lang)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {signed && (
                        <Badge className="gap-1 bg-success text-xs hover:bg-success">
                          <ShieldCheck className="h-3 w-3" /> {t("signed")}
                        </Badge>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setPrint(g)}>
                        <Printer className="h-4 w-4" /> {t("print")}
                      </Button>
                    </div>
                  </div>
                  <ul className="space-y-1 text-sm">
                    {g.map((l) => (
                      <li
                        key={l.id}
                        className={l.revoked_at ? "text-muted-foreground line-through" : ""}
                      >
                        <span className="font-medium">{l.medication}</span>
                        {[l.dosage, l.frequency, l.duration].filter(Boolean).length > 0 && (
                          <span className="text-muted-foreground">
                            {" · "}
                            {[l.dosage, l.frequency, l.duration].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {print && (
        <PrescriptionPrintDialog
          open
          onOpenChange={(v) => !v && setPrint(null)}
          prescriptions={print.filter((l) => !l.revoked_at)}
          patient={{
            id: print[0].patient_id,
            full_name: print[0].patient_name,
            date_of_birth: print[0].patient_date_of_birth,
          }}
          doctorId={print[0].doctor_id}
          qrToken={print.find((l) => l.signed_at && !l.revoked_at)?.qr_token ?? null}
        />
      )}
    </div>
  );
}

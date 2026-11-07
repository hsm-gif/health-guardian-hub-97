import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, Trash2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import {
  searchMedicalCodes,
  listVisitCodes,
  addVisitCode,
  removeVisitCode,
} from "@/lib/medical-codes.functions";
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

const KIND_LABELS: Record<string, string> = {
  diagnosis_primary: "coding_primary",
  diagnosis_secondary: "coding_secondary",
  procedure: "coding_procedure",
};

export function CodingTab({ patientId }: { patientId: string }) {
  const { t } = useI18n();
  const { data: visits } = useQuery({
    queryKey: ["patient-visits", patientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("visits")
        .select("id,visit_date,diagnosis")
        .eq("patient_id", patientId)
        .order("visit_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  if (!visits?.length) {
    return <p className="text-muted-foreground p-4">{t("coding_no_visit")}</p>;
  }

  return (
    <div className="space-y-4 pt-2">
      {visits.map((v) => (
        <VisitCodeBlock key={v.id} visit={v} />
      ))}
    </div>
  );
}

function VisitCodeBlock({
  visit,
}: {
  visit: { id: string; visit_date: string; diagnosis: string | null };
}) {
  const { t, lang } = useI18n();
  const fetchCodes = useServerFn(listVisitCodes);
  const removeFn = useServerFn(removeVisitCode);
  const qc = useQueryClient();

  const { data } = useQuery({
    queryKey: ["visit-codes", visit.id],
    queryFn: () => fetchCodes({ data: { visitId: visit.id } }),
  });

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium">{formatDate(visit.visit_date, lang)}</p>
          {visit.diagnosis && <p className="text-sm text-muted-foreground">{visit.diagnosis}</p>}
        </div>
        <AddCodeButton visitId={visit.id} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {data?.items?.length ? (
          data.items.map((c) => (
            <Badge key={c.id} variant="secondary" className="gap-2">
              <span className="text-xs font-mono">
                {c.code_system.toUpperCase()} {c.code}
              </span>
              <span className="text-xs">{c.label ?? t(KIND_LABELS[c.kind] ?? c.kind)}</span>
              <button
                onClick={async () => {
                  await removeFn({ data: { id: c.id } });
                  qc.invalidateQueries({ queryKey: ["visit-codes", visit.id] });
                }}
                className="hover:text-destructive"
                aria-label={t("delete")}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </Badge>
          ))
        ) : (
          <span className="text-xs text-muted-foreground">{t("coding_no_code")}</span>
        )}
      </div>
    </Card>
  );
}

function AddCodeButton({ visitId }: { visitId: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [system, setSystem] = useState<"icd10" | "ccam">("icd10");
  const [kind, setKind] = useState<"diagnosis_primary" | "diagnosis_secondary" | "procedure">(
    "diagnosis_primary",
  );
  const [query, setQuery] = useState("");
  const searchFn = useServerFn(searchMedicalCodes);
  const addFn = useServerFn(addVisitCode);
  const qc = useQueryClient();

  const { data: results } = useQuery({
    queryKey: ["code-search", system, query],
    queryFn: () => searchFn({ data: { system, query } }),
    enabled: query.length >= 2 && open,
  });

  const handleAdd = async (code: any) => {
    try {
      await addFn({
        data: {
          visitId,
          codeSystem: system,
          code: code.code,
          label: code.label_fr,
          kind: system === "ccam" ? "procedure" : kind,
        },
      });
      toast.success(fmt(t("coding_added"), { code: code.code }));
      qc.invalidateQueries({ queryKey: ["visit-codes", visitId] });
      setOpen(false);
      setQuery("");
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };

  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> {t("coding_add")}
      </Button>
    );
  }

  return (
    <div className="w-full md:w-[480px] space-y-2 border rounded-md p-3 bg-muted/30">
      <div className="flex gap-2">
        <Select value={system} onValueChange={(v: any) => setSystem(v)}>
          <SelectTrigger aria-label={t("a11y_code_system")} className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="icd10">{t("coding_icd10")}</SelectItem>
            <SelectItem value="ccam">CCAM</SelectItem>
          </SelectContent>
        </Select>
        {system === "icd10" && (
          <Select value={kind} onValueChange={(v: any) => setKind(v)}>
            <SelectTrigger aria-label={t("a11y_code_kind")} className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="diagnosis_primary">{t("coding_primary")}</SelectItem>
              <SelectItem value="diagnosis_secondary">{t("coding_secondary")}</SelectItem>
            </SelectContent>
          </Select>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setOpen(false)}
          aria-label={t("a11y_close")}
        >
          ×
        </Button>
      </div>
      <div className="relative">
        <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          className="ps-8"
          autoFocus
          placeholder={t("coding_search")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="max-h-64 overflow-y-auto space-y-1">
        {results?.items?.map((r) => (
          <button
            key={r.id}
            onClick={() => handleAdd(r)}
            className="w-full text-start p-2 rounded hover:bg-accent text-sm flex justify-between gap-2"
          >
            <span className="font-mono text-xs whitespace-nowrap">{r.code}</span>
            <span className="flex-1">{r.label_fr}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

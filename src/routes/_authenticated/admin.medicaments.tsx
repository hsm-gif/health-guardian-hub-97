import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pill } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ImportPanel } from "@/components/import/ImportPanel";
import { fmt, useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import {
  NOMENCLATURE_TEMPLATE,
  parseNomenclature,
  type MedicationImportRow,
} from "@/lib/medications/nomenclature";
import {
  INTERACTION_TEMPLATE,
  parseInteractions,
  type InteractionImportRow,
} from "@/lib/medications/interaction-import";

// Reference of medicines (docs/PLAN-PERFECTIONNEMENT.md, P4 / M1): imported
// from the national nomenclature file (decision D5), never typed by hand.
// Writing goes through the admin's session (RLS: platform admin only).
export const Route = createFileRoute("/_authenticated/admin/medicaments")({
  component: AdminMedicationsPage,
});

const BATCH = 500;

function AdminMedicationsPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [version, setVersion] = useState("");
  const [rulesVersion, setRulesVersion] = useState("");

  const stats = useQuery({
    queryKey: ["medication-reference-stats"],
    queryFn: async () => {
      const [all, imported, last] = await Promise.all([
        supabase.from("standard_medications").select("id", { count: "exact", head: true }),
        supabase
          .from("standard_medications")
          .select("id", { count: "exact", head: true })
          .eq("source", "nomenclature"),
        supabase
          .from("standard_medications")
          .select("source_version, imported_at")
          .eq("source", "nomenclature")
          .order("imported_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      return {
        total: all.count ?? 0,
        imported: imported.count ?? 0,
        version: last.data?.source_version ?? null,
        at: last.data?.imported_at ?? null,
      };
    },
  });

  const importRows = async (rows: MedicationImportRow[], progress: (n: number) => void) => {
    const at = new Date().toISOString();
    let written = 0;
    for (let i = 0; i < rows.length; i += BATCH) {
      const batch = rows.slice(i, i + BATCH).map((r) => ({
        ...r,
        active: r.marketed,
        source: "nomenclature",
        source_version: version.trim() || null,
        imported_at: at,
      }));
      const { error } = await supabase
        .from("standard_medications")
        .upsert(batch, { onConflict: "code" });
      if (error) throw new Error(error.message);
      written += batch.length;
      progress(written);
    }
    await qc.invalidateQueries({ queryKey: ["medication-reference-stats"] });
    return written;
  };

  const importRules = async (rows: InteractionImportRow[], progress: (n: number) => void) => {
    const at = new Date().toISOString();
    let written = 0;
    for (let i = 0; i < rows.length; i += BATCH) {
      const batch = rows.slice(i, i + BATCH).map((r) => ({
        ...r,
        active: true,
        source_version: rulesVersion.trim() || null,
        imported_at: at,
      }));
      const { error } = await supabase
        .from("drug_interaction_rules")
        .upsert(batch, { onConflict: "drug_a,drug_b" });
      if (error) throw new Error(error.message);
      written += batch.length;
      progress(written);
    }
    return written;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <Pill className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t("nav_medications")}</h1>
          <p className="text-sm text-muted-foreground">{t("med_ref_desc")}</p>
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-2 pt-6 text-sm sm:grid-cols-3">
          <div>
            <div className="text-muted-foreground">{t("med_ref_total")}</div>
            <div className="text-xl font-semibold">{stats.data?.total ?? "—"}</div>
          </div>
          <div>
            <div className="text-muted-foreground">{t("med_ref_from_nomenclature")}</div>
            <div className="text-xl font-semibold">{stats.data?.imported ?? "—"}</div>
          </div>
          <div>
            <div className="text-muted-foreground">{t("med_ref_last_import")}</div>
            <div className="font-semibold">
              {stats.data?.at
                ? fmt(t("med_ref_version_at"), {
                    version: stats.data.version ?? "—",
                    at: formatDateTime(stats.data.at),
                  })
                : t("med_ref_never")}
            </div>
          </div>
        </CardContent>
      </Card>

      <ImportPanel<MedicationImportRow>
        title={t("med_ref_import_title")}
        description={t("med_ref_import_desc")}
        templateName="nomenclature-modele.csv"
        template={NOMENCLATURE_TEMPLATE}
        parse={parseNomenclature}
        preview={[
          { label: t("med_ref_col_registration"), value: (r) => r.registration_number },
          { label: t("med_ref_col_dci"), value: (r) => r.generic_name },
          { label: t("med_ref_col_brand"), value: (r) => r.brand_name },
          {
            label: t("med_ref_col_form"),
            value: (r) => [r.form, r.strength].filter(Boolean).join(" "),
          },
          { label: t("med_ref_col_list"), value: (r) => r.list_class },
          { label: t("med_ref_col_atc"), value: (r) => r.atc_class },
        ]}
        onImport={importRows}
        extra={
          <div className="max-w-xs space-y-1">
            <Label htmlFor="nomenclature-version">{t("med_ref_version_label")}</Label>
            <Input
              id="nomenclature-version"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder={t("med_ref_version_placeholder")}
            />
          </div>
        }
      />

      <ImportPanel<InteractionImportRow>
        title={t("int_import_title")}
        description={t("int_import_desc")}
        templateName="interactions-modele.csv"
        template={INTERACTION_TEMPLATE}
        parse={parseInteractions}
        preview={[
          { label: t("int_col_a"), value: (r) => r.drug_a },
          { label: t("int_col_b"), value: (r) => r.drug_b },
          { label: t("int_col_level"), value: (r) => t(`rx_sev_${r.severity}`) },
          { label: t("int_col_source"), value: (r) => r.source },
        ]}
        onImport={importRules}
        extra={
          <div className="max-w-xs space-y-1">
            <Label htmlFor="thesaurus-version">{t("med_ref_version_label")}</Label>
            <Input
              id="thesaurus-version"
              value={rulesVersion}
              onChange={(e) => setRulesVersion(e.target.value)}
            />
          </div>
        }
      />
    </div>
  );
}

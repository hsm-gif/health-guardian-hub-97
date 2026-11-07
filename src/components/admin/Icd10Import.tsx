import { ImportPanel } from "@/components/import/ImportPanel";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { ICD10_TEMPLATE, parseIcd10, type Icd10ImportRow } from "@/lib/medications/icd10-import";

const BATCH = 500;

/** Import of the ICD-10 into medical_codes (P4 / M3), under the admin's session (RLS). */
export function Icd10Import() {
  const { t } = useI18n();
  const importRows = async (rows: Icd10ImportRow[], progress: (n: number) => void) => {
    let written = 0;
    for (let i = 0; i < rows.length; i += BATCH) {
      const batch = rows.slice(i, i + BATCH).map((r) => ({ ...r, active: true }));
      const { error } = await supabase
        .from("medical_codes")
        .upsert(batch, { onConflict: "system,code" });
      if (error) throw new Error(error.message);
      written += batch.length;
      progress(written);
    }
    return written;
  };
  return (
    <ImportPanel<Icd10ImportRow>
      title={t("icd_import_title")}
      description={t("icd_import_desc")}
      templateName="cim10-modele.csv"
      template={ICD10_TEMPLATE}
      parse={parseIcd10}
      preview={[
        { label: t("icd_col_code"), value: (r) => r.code },
        { label: t("icd_col_label"), value: (r) => r.label_fr },
        { label: t("icd_col_label_ar"), value: (r) => r.label_ar },
        { label: t("icd_col_chapter"), value: (r) => r.chapter },
      ]}
      onImport={importRows}
    />
  );
}

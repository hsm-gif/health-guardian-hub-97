import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { errorText, fmt, useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

/**
 * Validation of a medical content (P4 / M5, table content_validations):
 * "validated by Dr X on …" for this version, or "to be validated". People
 * allowed to validate (a verified doctor, the laboratory's biologist; checked
 * by the database) get a button. A new version needs a new validation.
 */
export function ContentValidation({
  contentKey,
  version,
  canValidate,
  validatorKey,
}: {
  contentKey: string;
  version: string;
  canValidate: boolean;
  /** "doctor" or "biologist": who is expected to validate. */
  validatorKey: "doctor" | "biologist";
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data: rows = [] } = useQuery({
    queryKey: ["content-validations", contentKey],
    queryFn: async () => {
      const { data } = await supabase
        .from("content_validations")
        .select("version, validator_name, validated_at")
        .eq("content_key", contentKey)
        .order("validated_at", { ascending: false })
        .limit(10);
      return data ?? [];
    },
  });
  const current = rows.find((r) => r.version === version);
  const previous = rows.find((r) => r.version !== version);

  const validate = async () => {
    if (!user || !confirm(fmt(t("cv_confirm"), { version }))) return;
    const { error } = await supabase
      .from("content_validations")
      .insert({ content_key: contentKey, version, validated_by: user.id });
    if (error) {
      toast.error(
        errorText(new Error(error.code === "42501" ? "cv_not_allowed" : error.message), t),
      );
      return;
    }
    toast.success(t("cv_done"));
    await qc.invalidateQueries({ queryKey: ["content-validations", contentKey] });
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {current ? (
        <span className="inline-flex items-center gap-1 rounded-md bg-success/10 px-2 py-1 text-success">
          <BadgeCheck className="h-3.5 w-3.5" />
          {fmt(t("cv_validated_by"), {
            name: current.validator_name,
            date: formatDate(current.validated_at),
            version,
          })}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 rounded-md bg-warning/10 px-2 py-1 text-warning-ink">
          <ShieldAlert className="h-3.5 w-3.5" />
          {t(validatorKey === "doctor" ? "cv_to_validate_doctor" : "cv_to_validate_biologist")}
          {previous &&
            ` ${fmt(t("cv_previous"), {
              name: previous.validator_name,
              date: formatDate(previous.validated_at),
            })}`}
        </span>
      )}
      {canValidate && !current && (
        <Button size="sm" variant="outline" className="h-7" onClick={() => void validate()}>
          {t("cv_validate")}
        </Button>
      )}
    </div>
  );
}

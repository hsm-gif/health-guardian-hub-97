import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, PlugZap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { FHIR_SCOPES, normalizeGrantScopes, type FhirScope } from "@/lib/fhir-grants";

const SCOPE_KEY: Record<FhirScope, string> = {
  "Patient.read": "fhir_scope_patient",
  "Encounter.read": "fhir_scope_encounter",
  "MedicationRequest.read": "fhir_scope_medication",
};

type Partner = { id: string; name: string; scopes: string[] };
type Grant = {
  partner_id: string;
  scopes: string[];
  revoked_at: string | null;
  updated_at: string;
};

/**
 * FHIR partners the patient authorises (docs/PLAN-PERFECTIONNEMENT.md, P1 / S2):
 * without a live consent here, the FHIR endpoint answers "not found".
 */
export function FhirConsents() {
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["fhir-consents", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const [partners, grants] = await Promise.all([
        supabase.rpc("list_fhir_partners_for_consent"),
        supabase.from("fhir_patient_grants").select("partner_id,scopes,revoked_at,updated_at"),
      ]);
      if (partners.error) throw partners.error;
      if (grants.error) throw grants.error;
      return {
        partners: (partners.data ?? []) as Partner[],
        grants: (grants.data ?? []) as Grant[],
      };
    },
  });

  const save = useMutation({
    mutationFn: async (v: { partnerId: string; scopes: string[] | null }) => {
      const { error } = v.scopes
        ? await supabase.from("fhir_patient_grants").upsert(
            {
              patient_user_id: user!.id,
              partner_id: v.partnerId,
              scopes: normalizeGrantScopes(v.scopes),
              revoked_at: null,
            },
            { onConflict: "patient_user_id,partner_id" },
          )
        : await supabase
            .from("fhir_patient_grants")
            .update({ revoked_at: new Date().toISOString() })
            .eq("partner_id", v.partnerId);
      if (error) throw error;
      return !!v.scopes;
    },
    onSuccess: (granted) => {
      toast.success(granted ? t("fhir_saved") : t("fhir_revoked"));
      qc.invalidateQueries({ queryKey: ["fhir-consents"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <PlugZap className="h-5 w-5 text-primary" /> {t("fhir_apps_title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">{t("fhir_apps_desc")}</p>
        {isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : !data?.partners.length ? (
          <p className="text-sm text-muted-foreground">{t("fhir_apps_none")}</p>
        ) : (
          data.partners.map((p) => (
            <PartnerRow
              key={p.id}
              partner={p}
              grant={data.grants.find((g) => g.partner_id === p.id && !g.revoked_at)}
              busy={save.isPending}
              onSave={(scopes) => save.mutate({ partnerId: p.id, scopes })}
            />
          ))
        )}
      </CardContent>
    </Card>
  );
}

function PartnerRow({
  partner,
  grant,
  busy,
  onSave,
}: {
  partner: Partner;
  grant: Grant | undefined;
  busy: boolean;
  onSave: (scopes: string[] | null) => void;
}) {
  const { t, lang } = useI18n();
  const offered = FHIR_SCOPES.filter((s) => partner.scopes.includes(s));
  const [picked, setPicked] = useState<string[]>(grant?.scopes ?? ["Patient.read"]);

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{partner.name}</span>
        {grant && (
          <Badge variant="secondary">
            {fmt(t("fhir_granted_on"), { date: formatDate(grant.updated_at, lang) })}
          </Badge>
        )}
      </div>
      <div className="flex flex-wrap gap-4">
        {offered.map((s) => (
          <label key={s} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={s === "Patient.read" || picked.includes(s)}
              disabled={s === "Patient.read" || busy}
              onCheckedChange={(v) =>
                setPicked((cur) => (v ? [...cur, s] : cur.filter((x) => x !== s)))
              }
            />
            {t(SCOPE_KEY[s])}
          </label>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => onSave(picked)}>
          {grant ? t("fhir_update") : t("fhir_grant")}
        </Button>
        {grant && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => onSave(null)}>
            {t("fhir_revoke")}
          </Button>
        )}
      </div>
    </div>
  );
}

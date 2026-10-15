import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { clinicDefaults, useAdminClinics } from "@/hooks/use-letterhead";
import type { LetterheadKind } from "@/lib/letterhead";
import { LetterheadEditor } from "./LetterheadEditor";

const TAB_LABEL: Record<LetterheadKind, string> = {
  prescription: "lh_kind_prescription",
  lab: "lh_kind_lab",
  pharmacy: "lh_kind_pharmacy",
};

/**
 * Printed documents of a clinic or a laboratory: one tab per kind, for each
 * organisation the user administers (owner or admin).
 */
export function ClinicLetterheadPage({
  kinds,
  title,
  description,
}: {
  kinds: Exclude<LetterheadKind, "pharmacy">[];
  title: string;
  description: string;
}) {
  const { t } = useI18n();
  const { data: clinics, isLoading } = useAdminClinics();
  const [picked, setPicked] = useState<string | null>(null);
  const clinic = clinics?.find((c) => c.id === picked) ?? clinics?.[0];

  return (
    <div className="container mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <FileText className="h-6 w-6 text-primary" aria-hidden="true" />
          {t(title)}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t(description)}</p>
      </div>

      {isLoading ? (
        <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin" />
      ) : !clinic ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            {t("lh_no_admin")}
          </CardContent>
        </Card>
      ) : (
        <>
          {clinics && clinics.length > 1 && (
            <div className="max-w-sm space-y-1.5">
              <Label htmlFor="lh-clinic">{t("lh_organisation")}</Label>
              <Select value={clinic.id} onValueChange={setPicked}>
                <SelectTrigger id="lh-clinic">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {clinics.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {kinds.length > 1 ? (
            <Tabs defaultValue={kinds[0]}>
              <TabsList>
                {kinds.map((k) => (
                  <TabsTrigger key={k} value={k}>
                    {t(TAB_LABEL[k])}
                  </TabsTrigger>
                ))}
              </TabsList>
              {kinds.map((k) => (
                <TabsContent key={k} value={k} className="mt-4">
                  <LetterheadEditor
                    key={`${clinic.id}-${k}`}
                    kind={k}
                    target={{ clinicId: clinic.id }}
                    defaults={clinicDefaults(clinic)}
                  />
                </TabsContent>
              ))}
            </Tabs>
          ) : (
            <LetterheadEditor
              key={`${clinic.id}-${kinds[0]}`}
              kind={kinds[0]}
              target={{ clinicId: clinic.id }}
              defaults={clinicDefaults(clinic)}
            />
          )}
        </>
      )}
    </div>
  );
}

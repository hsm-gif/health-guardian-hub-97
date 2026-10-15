import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FileText, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { LetterheadEditor } from "@/components/letterhead/LetterheadEditor";

// The pharmacist designs the pharmacy's printed documents (dispensing slip):
// header, footer, logo, licence number and details.
export const Route = createFileRoute("/_authenticated/pharmacy/documents")({
  component: PharmacyDocumentsPage,
});

function PharmacyDocumentsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
      return data;
    },
  });

  return (
    <div className="container mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <FileText className="h-6 w-6 text-primary" aria-hidden="true" />
          {t("lh_pharmacy_title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("lh_pharmacy_desc")}</p>
      </div>
      {isLoading || !user ? (
        <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin" />
      ) : (
        <LetterheadEditor
          kind="pharmacy"
          target={{ userId: user.id }}
          defaults={{
            org_name: profile?.clinic_name ?? null,
            address: profile?.clinic_address ?? null,
            phone: profile?.phone ?? null,
          }}
        />
      )}
    </div>
  );
}

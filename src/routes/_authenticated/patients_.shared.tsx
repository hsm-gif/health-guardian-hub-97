import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Eye, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";

// Records other doctors shared with me, read only (secret médical, step 2).
export const Route = createFileRoute("/_authenticated/patients_/shared")({
  component: SharedRecordsPage,
});

function SharedRecordsPage() {
  const { t, lang } = useI18n();
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["shared-with-me", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const now = new Date().toISOString();
      const { data: shares, error } = await supabase
        .from("patient_record_shares")
        .select("id, patient_id, granted_by, expires_at, note, created_at")
        .eq("shared_with", user!.id)
        .is("revoked_at", null)
        .or(`expires_at.is.null,expires_at.gt.${now}`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const list = shares ?? [];
      const [{ data: patients }, { data: doctors }] = await Promise.all([
        list.length
          ? supabase
              .from("patients")
              .select("id, full_name, date_of_birth")
              .in(
                "id",
                list.map((s) => s.patient_id),
              )
          : Promise.resolve({
              data: [] as { id: string; full_name: string; date_of_birth: string | null }[],
            }),
        list.length
          ? supabase
              .from("public_profiles")
              .select("id, full_name, specialty")
              .in(
                "id",
                list.map((s) => s.granted_by),
              )
          : Promise.resolve({
              data: [] as {
                id: string | null;
                full_name: string | null;
                specialty: string | null;
              }[],
            }),
      ]);
      const p = new Map((patients ?? []).map((x) => [x.id, x]));
      const d = new Map((doctors ?? []).map((x) => [x.id, x]));
      return list.map((s) => ({ ...s, patient: p.get(s.patient_id), doctor: d.get(s.granted_by) }));
    },
  });

  return (
    <div className="container mx-auto max-w-3xl space-y-4 p-4">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <Eye className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t("nav_shared_records")}</h1>
          <p className="text-sm text-muted-foreground">{t("shared_list_intro")}</p>
        </div>
      </div>

      {isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : !data?.length ? (
        <p className="text-sm text-muted-foreground">{t("shared_list_none")}</p>
      ) : (
        <div className="grid gap-2">
          {data.map((s) => (
            <Card key={s.id}>
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium">{s.patient?.full_name ?? "—"}</p>
                  <p className="text-xs text-muted-foreground">
                    {[
                      fmt(t("shared_by"), { name: s.doctor?.full_name ?? "—" }),
                      s.expires_at
                        ? fmt(t("share_until"), { date: formatDate(s.expires_at, lang) })
                        : t("share_no_expiry"),
                      s.note,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <Link
                  to="/patients/$id"
                  params={{ id: s.patient_id }}
                  className="shrink-0 text-sm font-medium text-primary hover:underline"
                >
                  {t("open_file")}
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

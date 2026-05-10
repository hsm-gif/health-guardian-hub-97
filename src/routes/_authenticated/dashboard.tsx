import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Users, Activity } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const { t, lang } = useI18n();
  const { user } = useAuth();

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const [{ count: patientCount }, { data: visits }] = await Promise.all([
        supabase.from("patients").select("*", { count: "exact", head: true }),
        supabase
          .from("visits")
          .select("id, visit_date, diagnosis, patients(full_name, id)")
          .order("visit_date", { ascending: false })
          .limit(5),
      ]);
      return { patientCount: patientCount ?? 0, visits: visits ?? [] };
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">
          {t("welcome")}, {user?.user_metadata?.full_name || user?.email}
        </h1>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <div className="rounded-xl bg-primary-soft p-3 text-primary">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t("total_patients")}</p>
              <p className="text-3xl font-bold">{stats?.patientCount ?? 0}</p>
            </div>
          </div>
          <Button asChild variant="link" className="mt-2 px-0">
            <Link to="/patients">{t("view_all")} →</Link>
          </Button>
        </Card>

        <Card className="p-6">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            <h2 className="font-semibold">{t("recent_visits")}</h2>
          </div>
          {stats?.visits.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("no_visits")}</p>
          ) : (
            <ul className="space-y-2">
              {stats?.visits.map((v: any) => (
                <li key={v.id} className="flex items-center justify-between text-sm">
                  <Link
                    to="/patients/$id"
                    params={{ id: v.patients?.id }}
                    className="font-medium hover:underline"
                  >
                    {v.patients?.full_name}
                  </Link>
                  <span className="text-muted-foreground">
                    {formatDate(v.visit_date, lang)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

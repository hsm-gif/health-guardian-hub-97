import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  Users,
  ListOrdered,
  Pill,
  FlaskConical,
  Building2,
  BarChart3,
  Package,
  DollarSign,
  Wrench,
  MessagesSquare,
  Clock,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const { t } = useI18n();
  const { user, roles } = useAuth();
  const isAdmin = roles.includes("clinic_admin");

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  const { data: kpis } = useQuery({
    queryKey: ["doc-kpis", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const [{ count: todayAppt }, { count: pendingAppt }, { data: queueRows }, { count: alerts }] =
        await Promise.all([
          supabase
            .from("appointments")
            .select("id", { count: "exact", head: true })
            .eq("doctor_id", user!.id)
            .gte("requested_at", startOfDay.toISOString())
            .lte("requested_at", endOfDay.toISOString()),
          supabase
            .from("appointments")
            .select("id", { count: "exact", head: true })
            .eq("doctor_id", user!.id)
            .eq("status", "pending"),
          supabase
            .from("waiting_room_queue")
            .select("id, status")
            .gte("created_at", startOfDay.toISOString()),
          supabase
            .from("inventory_alerts")
            .select("id", { count: "exact", head: true })
            .eq("acknowledged", false),
        ]);
      const queueWaiting = (queueRows ?? []).filter(
        (q: any) => q.status === "waiting" || q.status === "called",
      ).length;
      return {
        todayAppt: todayAppt ?? 0,
        pendingAppt: pendingAppt ?? 0,
        queueWaiting,
        alerts: alerts ?? 0,
      };
    },
  });

  const { data: todayAppointments = [] } = useQuery({
    queryKey: ["doc-today-appts", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("appointments")
        .select("id, patient_name, requested_at, reason, status, service_type")
        .eq("doctor_id", user!.id)
        .gte("requested_at", startOfDay.toISOString())
        .lte("requested_at", endOfDay.toISOString())
        .order("requested_at", { ascending: true });
      return data ?? [];
    },
  });

  const { data: pendingServices = 0 } = useQuery({
    queryKey: ["doc-service-requests", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { count } = await supabase
        .from("service_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      return count ?? 0;
    },
  });

  const doctorTiles = [
    { to: "/appointments", label: "Rendez-vous", desc: "Calendrier & demandes", icon: CalendarDays, color: "from-primary/15 to-primary/5" },
    { to: "/patients", label: "Patients", desc: "Dossiers, consultations", icon: Users, color: "from-accent/15 to-accent/5" },
    { to: "/clinic/queue", label: "File d'attente", desc: "Tickets en temps réel", icon: ListOrdered, color: "from-secondary/30 to-secondary/10" },
    { to: "/lab/samples", label: "Analyses", desc: "Prélèvements & résultats", icon: FlaskConical, color: "from-muted to-muted/40" },
    { to: "/settings/prescription", label: "Ordonnances", desc: "Modèle & impression", icon: Pill, color: "from-primary/10 to-primary/5" },
    { to: "/clinic/manage", label: "Ma clinique", desc: "Mini-site, équipe", icon: Building2, color: "from-accent/10 to-accent/5" },
  ] as const;

  const adminTiles = [
    { to: "/clinic/inventory", label: "Inventaire", icon: Package },
    { to: "/clinic/analytics", label: "Analytics", icon: BarChart3 },
    { to: "/admin", label: "Admin plateforme", icon: ShieldCheck },
  ] as const;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">
          {t("welcome")}, {user?.user_metadata?.full_name || user?.email}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Voici votre activité d'aujourd'hui.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="RDV aujourd'hui" value={kpis?.todayAppt ?? 0} icon={CalendarDays} />
        <Kpi label="Demandes en attente" value={kpis?.pendingAppt ?? 0} icon={Clock} />
        <Kpi label="File d'attente" value={kpis?.queueWaiting ?? 0} icon={ListOrdered} />
        <Kpi
          label={isAdmin ? "Alertes stock" : "Services en attente"}
          value={isAdmin ? (kpis?.alerts ?? 0) : pendingServices}
          icon={AlertTriangle}
          accent={((isAdmin ? kpis?.alerts : pendingServices) ?? 0) > 0}
        />
      </div>

      {/* Today schedule */}
      <Card>
        <CardContent className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Programme du jour</h2>
            <Link to="/appointments" className="text-sm text-primary hover:underline">
              Tout voir →
            </Link>
          </div>
          {todayAppointments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun rendez-vous prévu aujourd'hui.</p>
          ) : (
            <ul className="divide-y">
              {todayAppointments.map((a: any) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs text-muted-foreground w-12 shrink-0">
                      {new Date(a.requested_at).toLocaleTimeString("fr-FR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{a.patient_name}</p>
                      {a.reason && (
                        <p className="truncate text-xs text-muted-foreground">{a.reason}</p>
                      )}
                    </div>
                  </div>
                  <Badge variant={a.status === "confirmed" ? "default" : "secondary"}>
                    {a.status}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Quick actions */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">Accès rapide</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {doctorTiles.map((tile) => (
            <Link key={tile.to} to={tile.to} className="group">
              <Card className="h-full transition-all hover:-translate-y-0.5 hover:shadow-lg">
                <CardContent className={`flex h-full flex-col gap-3 rounded-lg bg-gradient-to-br ${tile.color} p-6`}>
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-background/80 text-primary shadow-sm">
                    <tile.icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-semibold">{tile.label}</h3>
                  <p className="text-sm text-muted-foreground">{tile.desc}</p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </div>

      {/* Admin-only section */}
      {isAdmin && (
        <div>
          <h2 className="mb-3 text-lg font-semibold">Gestion clinique</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {adminTiles.map((tile) => (
              <Link key={tile.to} to={tile.to} className="group">
                <Card className="h-full transition hover:shadow-md">
                  <CardContent className="flex items-center gap-3 p-5">
                    <div className="rounded-lg bg-primary/10 p-2 text-primary">
                      <tile.icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-medium">{tile.label}</h3>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Kpi({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number;
  icon: any;
  accent?: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={`rounded-lg p-2 ${accent ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-bold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

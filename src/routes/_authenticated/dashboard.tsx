import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  CalendarDays,
  Users,
  ListOrdered,
  Pill,
  FlaskConical,
  Building2,
  BarChart3,
  Package,
  Clock,
  AlertTriangle,
  ShieldCheck,
  HeartPulse,
  Video,
  BadgeCheck,
  MessagesSquare,
  ChevronRight,
  Stethoscope,
  Settings,
  Home as HomeIcon,
  PenSquare,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { ZelligePattern } from "@/components/andalusia/ZelligePattern";
import { MoorishArch } from "@/components/andalusia/MoorishArch";
import { PlatformLogo, BrandWordmark } from "@/components/andalusia/PlatformLogo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const { user, roles, isClinicAdmin, isPlatformAdmin, isDoctor } = useAuth();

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

  const { data: profile } = useQuery({
    queryKey: ["dash-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, avatar_url, verified_badge, verification_status")
        .eq("id", user!.id)
        .maybeSingle();
      return data;
    },
  });

  const { data: todayAppointments = [] } = useQuery({
    queryKey: ["doc-today-appts", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("appointments")
        .select("id, patient_name, requested_at, reason, status")
        .eq("doctor_id", user!.id)
        .gte("requested_at", startOfDay.toISOString())
        .lte("requested_at", endOfDay.toISOString())
        .order("requested_at", { ascending: true });
      return data ?? [];
    },
  });

  const sideNav: { group: string; items: { to: string; label: string; icon: LucideIcon }[] }[] = [
    {
      group: "Activité",
      items: [
        { to: "/dashboard", label: "Tableau de bord", icon: HomeIcon },
        { to: "/appointments", label: "Rendez-vous", icon: CalendarDays },
        { to: "/patients", label: "Patients", icon: Users },
        { to: "/teleconsultations", label: "Téléconsultation", icon: Video },
      ],
    },
    {
      group: "Soin",
      items: [
        { to: "/clinic/queue", label: "File d'attente", icon: ListOrdered },
        { to: "/lab/samples", label: "Laboratoire", icon: FlaskConical },
        { to: "/settings/prescription", label: "Ordonnances", icon: Pill },
      ],
    },
    ...(isClinicAdmin
      ? [
          {
            group: "Clinique",
            items: [
              { to: "/clinic/manage", label: "Ma clinique", icon: Building2 },
              { to: "/clinic/inventory", label: "Stock", icon: Package },
              { to: "/clinic/analytics", label: "Analytics", icon: BarChart3 },
            ],
          },
        ]
      : []),
    ...(isPlatformAdmin
      ? [
          {
            group: "Plateforme",
            items: [{ to: "/admin", label: "Administration", icon: ShieldCheck }],
          },
        ]
      : []),
  ];

  const quickActions = [
    { to: "/appointments", label: "Nouveau RDV", icon: CalendarDays },
    { to: "/teleconsultations", label: "Téléconsultation", icon: Video },
    { to: "/patients", label: "Patient", icon: Users },
    ...(isDoctor || isPlatformAdmin
      ? [{ to: "/admin/blog", label: "Rédiger un article", icon: PenSquare }]
      : [{ to: "/settings/prescription", label: "Ordonnance", icon: Pill }]),
  ];

  const displayName =
    profile?.full_name || (user?.user_metadata as any)?.full_name || user?.email || "Praticien";
  const roleLabels: Record<string, string> = {
    platform_admin: "Admin plateforme",
    clinic_admin: "Admin clinique",
    doctor: "Médecin",
    lab_technician: "Laboratoire",
    supplier: "Fournisseur",
    patient: "Patient",
  };

  return (
    <div className="-mx-4 -my-6 grid min-h-[calc(100vh-3.5rem)] grid-cols-1 lg:grid-cols-[260px_1fr]">
      {/* SIDEBAR */}
      <aside className="relative hidden overflow-hidden bg-[color:var(--emerald-deep)] text-white lg:flex lg:flex-col">
        <ZelligePattern
          className="pointer-events-none absolute inset-0 text-[color:var(--brass)]"
          opacity={0.07}
          color="currentColor"
          size={56}
        />
        <div className="relative z-10 flex items-center gap-2.5 border-b border-white/10 px-5 py-5">
          <BrandWordmark size="md" invert />
        </div>
        <nav className="relative z-10 flex-1 overflow-y-auto px-3 py-5">
          {sideNav.map((g, gi) => (
            <div key={g.group} className={cn(gi > 0 && "mt-6")}>
              {gi > 0 && <GeometricDivider />}
              <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[color:var(--brass)]/80">
                {g.group}
              </p>
              <ul className="space-y-0.5">
                {g.items.map((it) => (
                  <li key={it.to}>
                    <Link
                      to={it.to}
                      className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-white/85 transition hover:bg-white/10 hover:text-white"
                      activeProps={{
                        className:
                          "bg-[color:var(--brass)]/15 text-white font-medium border-l-2 border-[color:var(--brass)]",
                      }}
                    >
                      <it.icon className="h-4 w-4" />
                      {it.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="relative z-10 border-t border-white/10 p-4 text-xs text-white/60">
          <Link
            to="/profile"
            className="flex items-center gap-2 hover:text-[color:var(--brass)]"
          >
            <Settings className="h-3.5 w-3.5" />
            Préférences
          </Link>
        </div>
      </aside>

      {/* MAIN */}
      <div className="bg-[var(--ivory)] px-4 py-6 md:px-8 md:py-8">
        {/* PROFILE CARD */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="relative overflow-hidden rounded-tl-3xl rounded-br-3xl rounded-tr-lg rounded-bl-lg border border-[color:var(--brass)]/25 bg-gradient-to-br from-[color:var(--lapis)] via-[color:var(--lapis-ink)] to-[color:var(--emerald-deep)] text-white shadow-lg"
        >
          <ZelligePattern
            className="absolute inset-0 text-[color:var(--brass)]"
            opacity={0.12}
            color="currentColor"
            size={60}
          />
          <div className="relative grid items-center gap-6 p-6 md:grid-cols-[auto_1fr_auto] md:p-8">
            <MoorishArch
              variant="horseshoe"
              className="h-28 w-24 bg-white/10 ring-2 ring-[color:var(--brass)]/60 backdrop-blur"
            >
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Stethoscope className="h-10 w-10 text-[color:var(--brass)]" />
                </div>
              )}
            </MoorishArch>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-kufic truncate text-2xl font-bold md:text-3xl">
                  {displayName}
                </h1>
                {profile?.verified_badge && (
                  <BadgeCheck className="h-6 w-6 text-[color:var(--brass)]" />
                )}
              </div>
              <p className="mt-1 text-sm text-white/75">{user?.email}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {roles.map((r) => (
                  <span
                    key={r}
                    className="rounded-full border border-[color:var(--brass)]/40 bg-[color:var(--brass)]/10 px-2.5 py-0.5 text-xs font-medium text-[color:var(--brass)]"
                  >
                    {roleLabels[r] ?? r}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 md:gap-5">
              <MiniStat label="RDV jour" value={kpis?.todayAppt ?? 0} />
              <MiniStat label="En attente" value={kpis?.pendingAppt ?? 0} />
              <MiniStat label="File" value={kpis?.queueWaiting ?? 0} />
            </div>
          </div>
        </motion.section>

        {/* QUICK ACTIONS */}
        <section className="mt-8">
          <SubHeader title="Accès rapide" />
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {quickActions.map((a, i) => (
              <motion.div
                key={a.to}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: i * 0.05 }}
              >
                <Link
                  to={a.to}
                  className="group flex items-center gap-3 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-[color:var(--brass)]/30 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-[color:var(--brass)] hover:shadow-md"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[color:var(--lapis)] text-[color:var(--brass)]">
                    <a.icon className="h-5 w-5" />
                  </div>
                  <span className="font-medium text-[color:var(--lapis-ink)]">{a.label}</span>
                  <ChevronRight className="ml-auto h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-[color:var(--brass-ink)]" />
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* CLINICAL DATA */}
        <section className="mt-8 grid gap-6 lg:grid-cols-3">
          <Card className="border-[color:var(--brass)]/20 lg:col-span-2">
            <CardContent className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-kufic text-lg font-semibold text-[color:var(--lapis-ink)]">
                  Programme du jour
                </h2>
                <Link
                  to="/appointments"
                  className="text-sm font-medium text-[color:var(--brass-ink)] hover:underline"
                >
                  Tout voir →
                </Link>
              </div>
              {todayAppointments.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="Aucun rendez-vous aujourd'hui"
                  desc="Profitez d'un moment de calme — ou consultez votre file d'attente."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-[color:var(--brass)]/20 text-left text-xs uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Heure</th>
                        <th className="py-2 pr-3 font-medium">Patient</th>
                        <th className="py-2 pr-3 font-medium">Motif</th>
                        <th className="py-2 pr-3 font-medium">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[color:var(--brass)]/10">
                      {todayAppointments.map((a: any) => (
                        <tr key={a.id} className="hover:bg-[color:var(--brass)]/5">
                          <td className="py-2.5 pr-3 font-mono text-xs text-[color:var(--lapis-ink)]">
                            {new Date(a.requested_at).toLocaleTimeString("fr-FR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-[color:var(--lapis-ink)]">
                            {a.patient_name}
                          </td>
                          <td className="py-2.5 pr-3 text-muted-foreground">
                            {a.reason ?? "—"}
                          </td>
                          <td className="py-2.5 pr-3">
                            <Badge
                              variant={a.status === "confirmed" ? "default" : "secondary"}
                              className={
                                a.status === "confirmed"
                                  ? "bg-[color:var(--emerald-deep)] text-white"
                                  : ""
                              }
                            >
                              {a.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-[color:var(--brass)]/20">
            <CardContent className="p-5">
              <h2 className="font-kufic mb-4 text-lg font-semibold text-[color:var(--lapis-ink)]">
                Indicateurs
              </h2>
              <ul className="space-y-3">
                <SignalRow
                  icon={Clock}
                  label="Demandes en attente"
                  value={kpis?.pendingAppt ?? 0}
                />
                <SignalRow
                  icon={ListOrdered}
                  label="File d'attente"
                  value={kpis?.queueWaiting ?? 0}
                />
                <SignalRow
                  icon={AlertTriangle}
                  label={isClinicAdmin ? "Alertes stock" : "Alertes"}
                  value={kpis?.alerts ?? 0}
                  accent={(kpis?.alerts ?? 0) > 0}
                />
                <SignalRow
                  icon={HeartPulse}
                  label="Statut compte"
                  text={
                    profile?.verification_status === "verified"
                      ? "Vérifié"
                      : profile?.verification_status ?? "En cours"
                  }
                />
              </ul>
              <div className="mt-5 border-t border-[color:var(--brass)]/15 pt-4">
                <Link
                  to="/messages"
                  className="flex items-center gap-2 text-sm font-medium text-[color:var(--brass-ink)] hover:underline"
                >
                  <MessagesSquare className="h-4 w-4" />
                  Voir mes messages
                </Link>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}

/* ============================ BITS ============================ */

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-white/15 bg-white/10 px-3 py-2.5 text-center backdrop-blur">
      <p className="font-kufic text-xl font-bold text-white">{value}</p>
      <p className="text-[10px] uppercase tracking-wider text-white/70">{label}</p>
    </div>
  );
}

function SubHeader({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-3">
      <h2 className="font-kufic text-lg font-semibold text-[color:var(--lapis-ink)]">{title}</h2>
      <div className="h-px flex-1 bg-gradient-to-r from-[color:var(--brass)]/40 to-transparent" />
    </div>
  );
}

function SignalRow({
  icon: Icon,
  label,
  value,
  text,
  accent,
}: {
  icon: LucideIcon;
  label: string;
  value?: number;
  text?: string;
  accent?: boolean;
}) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-md border border-[color:var(--brass)]/15 bg-[color:var(--ivory)] px-3 py-2.5">
      <span className="flex items-center gap-2.5 text-sm text-[color:var(--lapis-ink)]">
        <Icon
          className={cn(
            "h-4 w-4",
            accent ? "text-destructive" : "text-[color:var(--brass-ink)]",
          )}
        />
        {label}
      </span>
      <span
        className={cn(
          "font-kufic text-sm font-bold",
          accent ? "text-destructive" : "text-[color:var(--lapis-ink)]",
        )}
      >
        {text ?? value}
      </span>
    </li>
  );
}

function EmptyState({
  icon: Icon,
  title,
  desc,
}: {
  icon: LucideIcon;
  title: string;
  desc: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[color:var(--brass)]/10 text-[color:var(--brass-ink)]">
        <Icon className="h-6 w-6" />
      </div>
      <p className="font-medium text-[color:var(--lapis-ink)]">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{desc}</p>
    </div>
  );
}

function GeometricDivider() {
  return (
    <div className="mb-4 flex items-center gap-2 px-3">
      <span className="h-px flex-1 bg-[color:var(--brass)]/30" />
      <svg width="10" height="10" viewBox="0 0 10 10" className="text-[color:var(--brass)]">
        <polygon
          points="5,0 6.5,3.5 10,5 6.5,6.5 5,10 3.5,6.5 0,5 3.5,3.5"
          fill="currentColor"
        />
      </svg>
      <span className="h-px flex-1 bg-[color:var(--brass)]/30" />
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  CalendarDays,
  Users,
  ListOrdered,
  Pill,
  Clock,
  AlertTriangle,
  HeartPulse,
  Video,
  BadgeCheck,
  MessagesSquare,
  ChevronRight,
  Stethoscope,
  PenSquare,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState } from "@/components/common/PageStates";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const { user, roles, isClinicAdmin, isPlatformAdmin, isDoctor } = useAuth();
  const { t } = useI18n();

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

  const quickActions = [
    { to: "/appointments", label: t("dash_new_appt"), icon: CalendarDays },
    { to: "/teleconsultations", label: t("nav_teleconsultations"), icon: Video },
    { to: "/patients", label: t("dash_patient"), icon: Users },
    ...(isDoctor || isPlatformAdmin
      ? [{ to: "/admin/blog", label: t("nav_write_article"), icon: PenSquare }]
      : [{ to: "/settings/prescription", label: t("dash_prescription"), icon: Pill }]),
  ];

  const displayName =
    profile?.full_name || (user?.user_metadata as any)?.full_name || user?.email || t("dash_practitioner");
  const roleLabels: Record<string, string> = {
    platform_admin: t("role_platform_admin"),
    clinic_admin: t("role_clinic_admin"),
    doctor: t("role_doctor"),
    lab_technician: t("role_lab_technician"),
    supplier: t("role_supplier"),
    patient: t("role_patient"),
  };

  return (
    <div>
        {/* PROFILE CARD */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="relative overflow-hidden rounded-2xl border border-border text-white shadow-md"
          style={{ background: "var(--gradient-primary)" }}
        >
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/25" />
          <div className="relative grid items-center gap-6 p-6 md:grid-cols-[auto_1fr_auto] md:p-8">
            <div className="h-24 w-24 overflow-hidden rounded-2xl bg-white/15 ring-2 ring-white/30 backdrop-blur">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Stethoscope className="h-10 w-10 text-white/90" />
                </div>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-display text-2xl font-semibold md:text-3xl">
                  {displayName}
                </h1>
                {profile?.verified_badge && <BadgeCheck className="h-6 w-6 text-white" />}
              </div>
              <p className="mt-1 text-sm text-white/80">{user?.email}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {roles.map((r) => (
                  <span
                    key={r}
                    className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-xs font-medium text-white"
                  >
                    {roleLabels[r] ?? r}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 md:gap-5">
              <MiniStat label={t("dash_today_appts")} value={kpis?.todayAppt ?? 0} />
              <MiniStat label={t("dash_pending")} value={kpis?.pendingAppt ?? 0} />
              <MiniStat label={t("nav_queue")} value={kpis?.queueWaiting ?? 0} />
            </div>
          </div>
        </motion.section>

        {/* QUICK ACTIONS */}
        <section className="mt-8">
          <SubHeader title={t("dash_quick_access")} />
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
                  className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <a.icon className="h-5 w-5" />
                  </div>
                  <span className="font-medium text-foreground">{a.label}</span>
                  <ChevronRight className="ml-auto h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        {/* CLINICAL DATA */}
        <section className="mt-8 grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardContent className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">{t("dash_today_schedule")}</h2>
                <Link
                  to="/appointments"
                  className="text-sm font-medium text-primary hover:underline"
                >
                  {t("view_all")} →
                </Link>
              </div>
              {todayAppointments.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title={t("dash_no_appt_title")}
                  description={t("dash_no_appt_desc")}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3 font-medium">{t("dash_time")}</th>
                        <th className="py-2 pr-3 font-medium">{t("dash_patient")}</th>
                        <th className="py-2 pr-3 font-medium">{t("dash_reason")}</th>
                        <th className="py-2 pr-3 font-medium">{t("dash_status")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {todayAppointments.map((a: any) => (
                        <tr key={a.id} className="hover:bg-secondary/60">
                          <td className="py-2.5 pr-3 font-mono text-xs">
                            {new Date(a.requested_at).toLocaleTimeString("fr-FR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                          <td className="py-2.5 pr-3 font-medium">{a.patient_name}</td>
                          <td className="py-2.5 pr-3 text-muted-foreground">
                            {a.reason ?? "—"}
                          </td>
                          <td className="py-2.5 pr-3">
                            <Badge
                              variant={a.status === "confirmed" ? "default" : "secondary"}
                              className={
                                a.status === "confirmed"
                                  ? "bg-success text-success-foreground"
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

          <Card>
            <CardContent className="p-5">
              <h2 className="mb-4 font-display text-lg font-semibold">{t("dash_indicators")}</h2>
              <ul className="space-y-3">
                <SignalRow
                  icon={Clock}
                  label={t("dash_pending_requests")}
                  value={kpis?.pendingAppt ?? 0}
                />
                <SignalRow
                  icon={ListOrdered}
                  label={t("nav_queue")}
                  value={kpis?.queueWaiting ?? 0}
                />
                <SignalRow
                  icon={AlertTriangle}
                  label={isClinicAdmin ? t("dash_stock_alerts") : t("dash_alerts")}
                  value={kpis?.alerts ?? 0}
                  accent={(kpis?.alerts ?? 0) > 0}
                />
                <SignalRow
                  icon={HeartPulse}
                  label={t("dash_account_status")}
                  text={
                    profile?.verification_status === "verified"
                      ? t("dash_verified")
                      : t("dash_verification_pending")
                  }
                />
              </ul>
              <div className="mt-5 border-t border-border pt-4">
                <Link
                  to="/messages"
                  className="flex items-center gap-2 text-sm font-medium text-primary hover:underline"
                >
                  <MessagesSquare className="h-4 w-4" />
                  {t("dash_see_messages")}
                </Link>
              </div>
            </CardContent>
          </Card>
        </section>
    </div>
  );
}

/* ============================ BITS ============================ */

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-center backdrop-blur">
      <p className="font-display text-xl font-semibold text-white">{value}</p>
      <p className="text-[10px] uppercase tracking-wider text-white/75">{label}</p>
    </div>
  );
}

function SubHeader({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-3">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <div className="h-px flex-1 bg-border" />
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
    <li className="flex items-center justify-between gap-3 rounded-md border border-border bg-secondary/40 px-3 py-2.5">
      <span className="flex items-center gap-2.5 text-sm">
        <Icon className={cn("h-4 w-4", accent ? "text-destructive" : "text-primary")} />
        {label}
      </span>
      <span
        className={cn(
          "font-display text-sm font-semibold",
          accent ? "text-destructive" : "text-foreground",
        )}
      >
        {text ?? value}
      </span>
    </li>
  );
}
